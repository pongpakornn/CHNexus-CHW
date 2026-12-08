using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 🏭 PRODUCTION › หน้างาน (scripts 105 + 120, PLAN-production-floor.md S5 / S7) - one screen = one flow POINT (zone workstation or FINAL)
//   1 Kanban card = 1 box = Orders.PerBox pcs · UPDATE FG: FINAL +1 pc, in-line point = whole box in one press (CardStepPcs) · NG +1 with a reason (script 128), never fills the box
//   box full -> card passes the step (StepIndex + 1) with Released = 0: it waits in the next STORE buffer (STORE-WIP / FG) or for สั่งผลิต
//   (dispatch, MFG_KANBAN_ASSIGN) - it never jumps to the next workstation by itself
//   mode time per point (PointState) -> WorkLogs when the mode is left · every write locks the point row first (UPDLOCK, HOLDLOCK)
//   operator = employee card scan (StationSessions) · every log row carries OperatorID + StationUserID
public sealed record WsStep(int Seq, string Zone, string Point);
public sealed record WsPoint(string Code, string Zone, string Name, string Kind);
public sealed record WsActor(string Uid, string Operator);

/// <summary>pure flow rules (unit tested)</summary>
public static class WsFlow
{
    public const string AllStations = "ALL";

    // STORE-WIP / STORE-FG buffers · legacy 'LINE-SIDE STORE' / STORE-SL(...) steps of orders made before script 116 count as STORE too
    public static bool IsStore(WsStep s) =>
        s.Zone is "STORE" or "LINE-SIDE STORE" || (s.Point ?? "").StartsWith("STORE-", StringComparison.OrdinalIgnoreCase);

    private static bool Eq(string a, string b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);

    /// <summary>fixed point of a work step · null = STORE or ALL stations (a supervisor assigns the machine, script 122)</summary>
    public static string Fixed(WsStep s) => IsStore(s) || s.Point == AllStations ? null : s.Point;

    /// <summary>machine a card works on at step s: the supervisor's assignment, else the step's fixed point</summary>
    public static string Effective(WsStep s, string assigned) => IsStore(s) ? null : assigned ?? Fixed(s);

    /// <summary>pcs one FG press adds (นนท์ 2026-12-04): FINAL = 1 pc · in-line point = the rest of the box in one press</summary>
    public static int FgAdd(WsPoint p, int perBox, int fg) => p.Kind == "FINAL" ? 1 : Math.Max(perBox - fg, 0);

    /// <summary>Kanban type SETUP (script 135, สั่ง Setup เครื่องจักร)</summary>
    public const string Setup = "SETUP";

    /// <summary>WorkLogs kind of a mode: RUN on a SETUP card = CHANGEOVER (setup loss, not production time) · others unchanged</summary>
    public static string LogKind(string mode, string kanbanType) => mode == "RUN" && kanbanType == Setup ? "CHANGEOVER" : mode;

    /// <summary>where a not-DONE card stands for point p: WORK (assigned here, released) · WAIT (assigned here, waits for สั่งผลิต) ·
    /// ASSIGN (step of p's zone, no machine yet - not workable) · BUFFER (in a STORE step whose next fixed point is p) · null = elsewhere</summary>
    public static (string State, int? DispatchTo) Place(IReadOnlyList<WsStep> steps, int stepIndex, bool released, WsPoint p, string assigned = null)
    {
        int cur = stepIndex + 1;
        if (cur < 1 || cur > steps.Count) return (null, null);
        var s = steps[cur - 1];
        if (!IsStore(s))
        {
            string eff = Effective(s, assigned);
            if (eff == null) return Eq(s.Zone, p.Zone) ? ("ASSIGN", null) : (null, null);
            return !Eq(eff, p.Code) ? (null, null) : released ? ("WORK", null) : ("WAIT", cur);
        }
        int n = cur;
        while (n <= steps.Count && IsStore(steps[n - 1])) n++;
        return n <= steps.Count && Eq(Fixed(steps[n - 1]), p.Code) ? ("BUFFER", n) : (null, null);
    }

    /// <summary>Thai error, or null when the card may be assigned to point p (started = pcs counted or a point is running it)</summary>
    public static string AssignError(IReadOnlyList<WsStep> steps, int stepIndex, string status, bool started, WsPoint p)
    {
        int cur = stepIndex + 1;
        if (status == "DONE" || cur > steps.Count) return "การ์ดใบนี้ผลิตครบทุกจุดแล้ว";
        var s = steps[cur - 1];
        if (IsStore(s)) return $"การ์ดอยู่ที่ {s.Point} (BUFFER) · สั่งผลิตไปจุดถัดไปก่อน แล้วค่อยมอบหมายเครื่อง";
        if (!Eq(s.Zone, p.Zone)) return $"เครื่อง {p.Code} ไม่ได้อยู่ใน ZONE {s.Zone} ของจุดที่การ์ดอยู่";
        return started ? "การ์ดใบนี้เริ่มผลิตแล้ว ย้ายเครื่องไม่ได้" : null;
    }

    /// <summary>Thai error, or null when the card may be sent to toStep (Steps.Count + 1 = DONE when only STORE steps are left)</summary>
    public static string DispatchError(IReadOnlyList<WsStep> steps, int stepIndex, bool released, string status, int toStep)
    {
        if (status == "DONE") return "การ์ดใบนี้ผลิตครบทุกจุดแล้ว";
        int cur = stepIndex + 1;
        if (toStep < cur || toStep > steps.Count + 1) return $"จุดปลายทางไม่ถูกต้อง (การ์ดอยู่ที่จุด {cur})";
        if (toStep == cur && released) return "การ์ดใบนี้สั่งผลิตที่จุดนี้แล้ว";
        if (toStep <= steps.Count && IsStore(steps[toStep - 1])) return "สั่งผลิตได้เฉพาะไปที่สถานีงาน / FINAL";
        for (int i = cur; i < toStep; i++)
            if (!IsStore(steps[i - 1])) return $"ข้ามจุดที่ {i} ({steps[i - 1].Point}) ไม่ได้ ต้องผลิตให้ครบก่อน";
        return null;
    }

    /// <summary>เรียกกลับ: undo the last สั่งผลิต / ASSIGN of a card that has not started (started = pcs counted or a point is running it)
    ///   released -> back to the STORE buffer it came from (no buffer before it: unreleased at the same step, machine cleared) ·
    ///   unreleased with the supervisor's machine -> back to the zone QUEUE / fixed point · the result is never recallable again (double press = one move)
    ///   returns (Thai error, StepIndex, AssignedPoint) after the recall</summary>
    public static (string Error, int StepIndex, string Assigned) Recall(IReadOnlyList<WsStep> steps, int stepIndex, bool released, string status, string assigned, bool started)
    {
        int cur = stepIndex + 1;
        if (status == "DONE" || cur < 1 || cur > steps.Count) return ("การ์ดใบนี้ผลิตครบทุกจุดแล้ว", stepIndex, assigned);
        var s = steps[cur - 1];
        if (IsStore(s)) return ($"การ์ดอยู่ที่ {s.Point} (BUFFER) แล้ว ไม่มีอะไรให้เรียกกลับ", stepIndex, assigned);
        if (started) return ("การ์ดใบนี้เริ่มผลิตแล้ว เรียกกลับไม่ได้", stepIndex, assigned);
        if (released)
        {
            int idx = stepIndex;
            while (idx > 0 && IsStore(steps[idx - 1])) idx--;
            return (null, idx, Fixed(steps[idx]));
        }
        return assigned != null && !Eq(assigned, Fixed(s)) ? (null, stepIndex, Fixed(s))
             : ("การ์ดใบนี้ยังไม่ได้สั่งผลิต / มอบหมายเครื่อง ไม่มีอะไรให้เรียกกลับ", stepIndex, assigned);
    }
}

public sealed class WsCardRow
{
    public int CardId { get; set; }
    public int OrderId { get; set; }
    public int No { get; set; }
    public int Total { get; set; }
    public int StepIndex { get; set; }
    public string Status { get; set; }
    public bool Released { get; set; }
    public int PerBox { get; set; }
    public DateTime? PlannedStart { get; set; }
    public string KanbanCode { get; set; }
    public string Name { get; set; }
    public int? PartId { get; set; }
    public string PartA { get; set; }
    public string AssignedPoint { get; set; }
    public int Fg { get; set; }
    public int Ng { get; set; }
    public string KanbanType { get; set; }   // script 117 / 135: PRODUCTION / WITHDRAWAL / SETUP
}

public sealed class WorkstationService
{
    public static readonly string[] SwitchModes = { "BREAK", "REPAIR", "CHANGEOVER" };
    // shortcut: an operator session older than 12 h counts as ended (no shift table yet), upgrade when shifts are master data
    public const int SessionHours = 12;

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private sealed class State
    {
        public string Mode { get; set; }
        public DateTime ModeSince { get; set; }
        public string Reason { get; set; }
        public int? ReasonId { get; set; }
        public int? CardId { get; set; }
        public int? OrderId { get; set; }
        public int? StepSeq { get; set; }
        public DateTime Now { get; set; }
    }
    private static int Sec(DateTime from, DateTime to) => (int)Math.Clamp((to - from).TotalSeconds, 0, int.MaxValue);
    private static string Iso(DateTime? d) => d?.ToString("yyyy-MM-dd'T'HH:mm:ss");
    private static DateTime Max(DateTime a, DateTime b) => a > b ? a : b;

    private static T InTx<T>(Func<SqlConnection, IDbTransaction, T> work)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var r = work(c, tx);
        tx.Commit();
        return r;
    }

    // ---------------------------------------------------------------- points / station accounts
    private const string PointsSql = @"SELECT w.StationCode AS Code, z.ZoneCode AS Zone, w.StationName AS Name, 'WORKSTATION' AS Kind
            FROM Master.Workstations w JOIN Master.ProductionZones z ON z.ZoneID = w.ZoneID WHERE w.Status = 'ACTIVE' AND z.Status = 'ACTIVE'
            UNION ALL
            SELECT s.StoreCode, 'FINAL', s.StoreName, 'FINAL' FROM Master.LineSideStores s WHERE s.StoreType = 'FINAL' AND s.Status = 'ACTIVE'";

    public List<WsPoint> Points()
    {
        using var c = Conn();
        return c.Query<WsPoint>($"SELECT * FROM ({PointsSql}) p ORDER BY CASE Kind WHEN 'FINAL' THEN 1 ELSE 0 END, Zone, Code").ToList();
    }

    public WsPoint Point(string code)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<WsPoint>($"SELECT * FROM ({PointsSql}) p WHERE Code = @code", new { code });
    }

    /// <summary>the point a station account is bound to (null = normal user)</summary>
    public (string Point, string Zone)? StationOf(string uid)
    {
        using var c = Conn();
        var r = c.Query<(string Point, string Zone)>("SELECT PointCode, Zone FROM Kanban.StationAccounts WHERE UserID = @uid", new { uid }).ToList();
        return r.Count == 0 ? null : r[0];
    }

    public List<(string UserId, string Point)> Bindings()
    {
        using var c = Conn();
        return c.Query<(string, string)>("SELECT UserID, PointCode FROM Kanban.StationAccounts ORDER BY PointCode").ToList();
    }

    /// <summary>bind / unbind the STATION LOGIN of a point (oldCode = code before a workstation rename) · one account per point, one point per account</summary>
    public void SetBinding(string oldCode, string code, string zone, string userId, string by)
    {
        using var c = Conn();
        c.Execute(@"DELETE FROM Kanban.StationAccounts WHERE PointCode IN (@oldCode, @code) OR UserID = @userId;
                    IF @userId IS NOT NULL INSERT INTO Kanban.StationAccounts (UserID, PointCode, Zone, UpdatedBy) VALUES (@userId, @code, @zone, @by);",
                  new { oldCode = oldCode ?? code, code, zone, userId, by });
    }

    public void Unbind(string code)
    {
        using var c = Conn();
        c.Execute("DELETE FROM Kanban.StationAccounts WHERE PointCode = @code", new { code });
    }

    // ---------------------------------------------------------------- operator sessions (employee card scan)
    public sealed record Person(string UserId, string FullName, string Position, bool IsLocked);
    public sealed record Session(int SessionId, string OperatorUserId, DateTime LoginAt);

    public Person User(string userId)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<Person>("SELECT UserID AS UserId, FullName, Position, CAST(ISNULL(IsLocked, 0) AS BIT) AS IsLocked FROM Nexus.Users WHERE UserID = @userId AND LTRIM(RTRIM(ISNULL(Department, ''))) <> N'STATION'", new { userId }); // a station PC id is not an operator
    }

    public Session OpenSession(string point, string uid)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<Session>($@"SELECT TOP 1 SessionID AS SessionId, OperatorUserID AS OperatorUserId, LoginAt FROM Kanban.StationSessions
            WHERE PointCode = @point AND StationUserID = @uid AND LogoutAt IS NULL AND LoginAt > DATEADD(HOUR, -{SessionHours}, GETDATE()) ORDER BY SessionID DESC", new { point, uid });
    }

    /// <summary>new operator on the point: ends the open session of this device user · an IDLE point starts counting lost time now</summary>
    public void StartSession(WsPoint p, string op, string uid) => InTx((c, tx) =>
    {
        c.Execute(@"UPDATE Kanban.StationSessions SET LogoutAt = GETDATE() WHERE PointCode = @code AND StationUserID = @uid AND LogoutAt IS NULL;
                    INSERT INTO Kanban.StationSessions (PointCode, Zone, OperatorUserID, StationUserID) VALUES (@code, @zone, @op, @uid);
                    UPDATE Kanban.PointState SET ModeSince = GETDATE() WHERE PointCode = @code AND Mode = 'IDLE';",
                  new { code = p.Code, zone = p.Zone, op, uid }, tx);
        return 0;
    });

    public int EndSession(string point, string uid)
    {
        using var c = Conn();
        return c.Execute("UPDATE Kanban.StationSessions SET LogoutAt = GETDATE() WHERE PointCode = @point AND StationUserID = @uid AND LogoutAt IS NULL", new { point, uid });
    }

    // ---------------------------------------------------------------- cards of a point
    private static string CardSql => @"SELECT cd.CardID AS CardId, cd.OrderID AS OrderId, cd.Seq AS No, o.Cards AS Total, cd.StepIndex, cd.Status, cd.Released, cd.AssignedPoint,
               o.PerBox, o.PlannedStart, k.KanbanCode, k.KanbanName AS Name, k.PartID AS PartId, k.PartA, ISNULL(x.FgPcs, 0) AS Fg, ISNULL(x.NgPcs, 0) AS Ng, "
        + (global::Nexus.Helpers.DbSchema.HasKanbanType ? "k.KanbanType" : "N'PRODUCTION' AS KanbanType") + @"
        FROM Kanban.Cards cd{0}
        JOIN Kanban.Orders o ON o.OrderID = cd.OrderID
        JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
        LEFT JOIN Kanban.CardStepPcs x ON x.CardID = cd.CardID AND x.StepSeq = cd.StepIndex + 1 ";

    private static ILookup<int, WsStep> Steps(SqlConnection c, IEnumerable<int> orderIds, IDbTransaction tx = null) =>
        c.Query<(int Id, int Seq, string Zone, string Point)>("SELECT OrderID, Seq, Zone, Point FROM Kanban.OrderSteps WHERE OrderID IN @ids ORDER BY OrderID, Seq",
                                                              new { ids = orderIds.Distinct().ToArray() }, tx)
         .ToLookup(s => s.Id, s => new WsStep(s.Seq, s.Zone, s.Point));

    private static object Dto(WsCardRow r, List<WsStep> steps, string state, int? dispatchTo, bool running)
    {
        bool recall = WsFlow.Recall(steps, r.StepIndex, r.Released, r.Status, r.AssignedPoint, running || r.Fg > 0 || r.Ng > 0).Error == null;
        int cur = r.StepIndex + 1;
        var at = cur <= steps.Count ? steps[cur - 1] : null;
        var next = cur < steps.Count ? steps[cur] : null;
        var to = dispatchTo is int d && d <= steps.Count ? steps[d - 1] : null;
        return new
        {
            r.CardId, r.OrderId, r.No, r.Total, r.KanbanCode, r.Name, r.PartId, r.PartA, r.PerBox, plannedStart = Iso(r.PlannedStart), r.KanbanType,
            stepSeq = cur, steps = steps.Count, at = at?.Point, atStore = at != null && WsFlow.IsStore(at), next = next?.Point,
            r.Fg, r.Ng, state, dispatchTo, dispatchPoint = to?.Point, zone = at?.Zone, started = running || r.Fg > 0 || r.Ng > 0, recall,
        };
    }

    /// <summary>strip of the point: cards worked here (WORK) + waiting for สั่งผลิต here (WAIT) or in the STORE buffer before it (BUFFER)</summary>
    //   hint " WITH (READPAST)" inside a write transaction: skip cards another point holds locked (no deadlock between two tablets)
    private static List<(WsCardRow Row, List<WsStep> Steps, string State, int? To)> Strip(SqlConnection c, WsPoint p, IDbTransaction tx = null, string hint = "")
    {
        var rows = c.Query<WsCardRow>(string.Format(CardSql, hint) + @"WHERE cd.Status <> 'DONE'
              AND EXISTS (SELECT 1 FROM Kanban.OrderSteps s WHERE s.OrderID = cd.OrderID AND (s.Point = @code OR s.Zone = @zone))
            ORDER BY ISNULL(o.PlannedStart, o.CreatedAt), o.OrderID, cd.Seq", new { code = p.Code, zone = p.Zone }, tx).ToList();
        if (rows.Count == 0) return new();
        var steps = Steps(c, rows.Select(r => r.OrderId), tx);
        return rows.Select(r => { var s = steps[r.OrderId].ToList(); var (st, to) = WsFlow.Place(s, r.StepIndex, r.Released, p, r.AssignedPoint); return (r, s, st, to); })
                   .Where(x => x.Item3 != null).ToList();
    }

    private static State ReadState(SqlConnection c, string code, IDbTransaction tx = null) =>
        c.QuerySingle<State>($@"SELECT ISNULL(s.Mode, 'IDLE') AS Mode, ISNULL(s.ModeSince, GETDATE()) AS ModeSince, s.Reason, s.ReasonID AS ReasonId, s.CardID AS CardId, s.OrderID AS OrderId, s.StepSeq,
                GETDATE() AS Now
            FROM (SELECT 1 AS x) d LEFT JOIN Kanban.PointState s{(tx != null ? " WITH (UPDLOCK, HOLDLOCK)" : "")} ON s.PointCode = @code", new { code }, tx);

    // write path: create the point row when missing, then hold it locked for the whole transaction
    private static State Lock(SqlConnection c, IDbTransaction tx, string code)
    {
        c.Execute("IF NOT EXISTS (SELECT 1 FROM Kanban.PointState WITH (UPDLOCK, HOLDLOCK) WHERE PointCode = @code) INSERT INTO Kanban.PointState (PointCode) VALUES (@code)", new { code }, tx);
        return ReadState(c, code, tx);
    }

    public object Detail(WsPoint p)
    {
        using var c = Conn();
        var strip = Strip(c, p);
        var st = ReadState(c, p.Code);
        DateTime today = st.Now.Date;
        var sums = c.Query<(string Kind, long Sec)>("SELECT Kind, SUM(CAST(Seconds AS BIGINT)) FROM Kanban.WorkLogs WHERE PointCode = @code AND CreatedAt >= @today GROUP BY Kind",
                                                    new { code = p.Code, today }).ToDictionary(x => x.Kind, x => x.Sec);
        var moves = c.Query<(string Result, int N)>("SELECT Result, COUNT(1) FROM Kanban.CardMoves WHERE PointCode = @code AND CreatedAt >= @today GROUP BY Result",
                                                    new { code = p.Code, today }).ToDictionary(x => x.Result, x => x.N);
        var boxes = c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.CardStepPcs WHERE PointCode = @code AND CompletedAt >= @today", new { code = p.Code, today });
        // the running mode counts too (from midnight at most) · an IDLE point with nothing to work does not lose time
        bool hasWork = strip.Any(x => x.State == "WORK");
        string kind = WsFlow.LogKind(st.Mode, TypeOf(c, st.OrderId));
        if (!(st.Mode == "IDLE" && !hasWork)) sums[kind] = sums.GetValueOrDefault(kind) + Sec(Max(st.ModeSince, today), st.Now);
        return new
        {
            point = p,
            cards = strip.Select(x => Dto(x.Row, x.Steps, x.State, x.To, st.Mode != "IDLE" && st.CardId == x.Row.CardId)).ToList(),
            // real start of the mode: the RUN / BREAK timer runs on over midnight (stats above stay per day)
            // kind = what the running time is logged as (RUN on a SETUP card = CHANGEOVER) -> the client ticks that timer
            state = new { mode = st.Mode, since = Iso(st.ModeSince), reason = st.Reason, cardId = st.CardId, kind },
            serverNow = Iso(st.Now),
            stats = new
            {
                run = sums.GetValueOrDefault("RUN"), brk = sums.GetValueOrDefault("BREAK"), repair = sums.GetValueOrDefault("REPAIR"),
                changeover = sums.GetValueOrDefault("CHANGEOVER"), idle = sums.GetValueOrDefault("IDLE"),
                fg = moves.GetValueOrDefault("FG"), ng = moves.GetValueOrDefault("NG"), boxes,
            },
        };
    }

    // Kanban type of an order (SETUP time logs as CHANGEOVER) · null = no order / before script 117
    private static string TypeOf(SqlConnection c, int? orderId, IDbTransaction tx = null) =>
        orderId == null || !global::Nexus.Helpers.DbSchema.HasKanbanType ? null
            : c.ExecuteScalar<string>("SELECT k.KanbanType FROM Kanban.Orders o JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID WHERE o.OrderID = @orderId", new { orderId }, tx);

    // ---------------------------------------------------------------- writes
    private static void SetState(SqlConnection c, IDbTransaction tx, string code, string mode, DateTime now, string reason, int? cardId, int? orderId, int? seq, string uid, int? reasonId = null) =>
        c.Execute(@"UPDATE Kanban.PointState SET Mode = @mode, ModeSince = @now, Reason = @reason, ReasonID = @reasonId, CardID = @cardId,
                        OrderID = ISNULL(@orderId, OrderID), StepSeq = ISNULL(@seq, StepSeq), UpdatedBy = @uid WHERE PointCode = @code",
                  new { code, mode, now, reason, reasonId, cardId, orderId, seq, uid }, tx);

    private static void Log(SqlConnection c, IDbTransaction tx, string code, int orderId, int seq, string kind, int seconds, int? cardId, string reason, WsActor a, int? reasonId = null, DateTime? at = null) =>
        c.Execute(@"INSERT INTO Kanban.WorkLogs (OrderID, StepSeq, Kind, Seconds, CardID, Reason, ReasonID, CreatedBy, PointCode, OperatorID, StationUserID, CreatedAt)
                    VALUES (@orderId, @seq, @kind, @seconds, @cardId, @reason, @reasonId, @uid, @code, @op, @uid, ISNULL(@at, GETDATE()))",
                  new { orderId, seq, kind, seconds, cardId, reason, reasonId, uid = a.Uid, code, op = a.Operator, at }, tx);

    /// <summary>logs the mode time ModeSince -> now · a mode that ran over midnight is split so the time before 00:00 lands on the day before (nothing lost, daily totals right)
    ///   RUN / BREAK / REPAIR...: one row per earlier day (last 7 days max) · IDLE: today only (a point idle over a night / weekend / holiday is not a loss of those days) · returns all seconds</summary>
    private static int Span(SqlConnection c, IDbTransaction tx, string code, int orderId, int seq, string kind, State st, int? cardId, string reason, WsActor a, int? reasonId = null)
    {
        DateTime day = st.Now.Date;
        if (kind != "IDLE")
            for (DateTime d = Max(st.ModeSince.Date, day.AddDays(-7)); d < day; d = d.AddDays(1))
            {
                int s = Sec(Max(st.ModeSince, d), d.AddDays(1));
                if (s > 0) Log(c, tx, code, orderId, seq, kind, s, cardId, reason, a, reasonId, d.AddDays(1).AddSeconds(-1));
            }
        Log(c, tx, code, orderId, seq, kind, Sec(Max(st.ModeSince, day), st.Now), cardId, reason, a, reasonId);
        return Sec(st.ModeSince, st.Now);
    }

    // ---------------------------------------------------------------- problem reasons (script 128, OEE "DOWN TIME" groups)
    // Kind (script 136): which action may use it - NG / REPAIR / BREAK / CHANGEOVER / ALL · NULL = ALL
    public sealed record WsReason(int Id, string Group, string Reason, string Kind);
    private static bool? _kind;
    public static bool HasReasonKind()
    {
        if (_kind == true) return true;
        using var c = new SqlConnection(GlobalConfig.ConnStr);
        return (_kind = c.ExecuteScalar<int>("SELECT CASE WHEN COL_LENGTH(N'Kanban.ProblemReasons', N'Kind') IS NOT NULL THEN 1 ELSE 0 END") == 1).Value;
    }
    private static string ReasonSql => $"SELECT ReasonID AS Id, GroupCode AS [Group], Reason, {(HasReasonKind() ? "Kind" : "CAST(NULL AS NVARCHAR(20)) AS Kind")} FROM Kanban.ProblemReasons WHERE IsActive = 1 ";
    /// <summary>reason may be picked for this action (NG / REPAIR / BREAK / CHANGEOVER)</summary>
    public static bool ReasonFits(WsReason r, string use) => r != null && (string.IsNullOrEmpty(r.Kind) || r.Kind == "ALL" || string.Equals(r.Kind, use, StringComparison.OrdinalIgnoreCase));
    private static bool _reasons;
    public bool HasReasons()
    {
        if (_reasons) return true;
        using var c = Conn();
        return _reasons = c.ExecuteScalar<int>("SELECT CASE WHEN OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NOT NULL AND COL_LENGTH(N'Kanban.PointState', N'ReasonID') IS NOT NULL THEN 1 ELSE 0 END") == 1;
    }
    public List<WsReason> Reasons() { using var c = Conn(); return c.Query<WsReason>(ReasonSql + "ORDER BY GroupSort, SortOrder").ToList(); }
    /// <summary>active reason that fits the action, else null</summary>
    public WsReason Reason(int id, string use) { using var c = Conn(); var r = c.QueryFirstOrDefault<WsReason>(ReasonSql + "AND ReasonID = @id", new { id }); return ReasonFits(r, use) ? r : null; }

    private static (WsCardRow Row, List<WsStep> Steps) LockCard(SqlConnection c, IDbTransaction tx, int cardId)
    {
        var r = c.QueryFirstOrDefault<WsCardRow>(string.Format(CardSql, " WITH (UPDLOCK, HOLDLOCK)") + "WHERE cd.CardID = @cardId", new { cardId }, tx)
                ?? throw new InvalidOperationException("ไม่พบการ์ดใบนี้ (อาจถูกลบไปแล้ว)");
        return (r, Steps(c, new[] { r.OrderId }, tx)[r.OrderId].ToList());
    }

    private static (WsCardRow Row, List<WsStep> Steps) Workable(SqlConnection c, IDbTransaction tx, WsPoint p, int cardId)
    {
        var (r, steps) = LockCard(c, tx, cardId);
        var (state, _) = r.Status == "DONE" ? (null, null) : WsFlow.Place(steps, r.StepIndex, r.Released, p, r.AssignedPoint);
        if (state == "ASSIGN") throw new InvalidOperationException($"การ์ด {r.KanbanCode} ใบที่ {r.No} รอหัวหน้ามอบหมายเครื่อง");
        if (state == "WAIT" || state == "BUFFER") throw new InvalidOperationException($"การ์ด {r.KanbanCode} ใบที่ {r.No} ยังรอสั่งผลิต · ให้หัวหน้าสั่งผลิตก่อน");
        if (state != "WORK") throw new InvalidOperationException($"การ์ด {r.KanbanCode} ใบที่ {r.No} ไม่ได้อยู่ที่จุด {p.Code} แล้ว");
        return (r, steps);
    }

    /// <summary>IDLE -> RUN on the chosen card · returns the IDLE seconds logged</summary>
    public int Start(WsPoint p, int cardId, WsActor a) => InTx((c, tx) =>
    {
        var st = Lock(c, tx, p.Code);
        if (st.Mode != "IDLE") throw new InvalidOperationException($"จุดนี้เริ่มงานแล้ว (สถานะ {st.Mode})");
        var (r, _) = Workable(c, tx, p, cardId);
        int seq = r.StepIndex + 1, idle = Sec(st.ModeSince, st.Now);
        if (idle > 0) Span(c, tx, p.Code, r.OrderId, seq, "IDLE", st, null, null, a);
        SetState(c, tx, p.Code, "RUN", st.Now, null, r.CardId, r.OrderId, seq, a.Uid);
        return idle;
    });

    public sealed record UpdateResult(WsCardRow Card, int Seq, int Fg, int Ng, bool Complete, string Next, bool Duplicate, int Pcs = 1);

    /// <summary>UPDATE FG (FINAL +1 pc · in-line point = rest of the box, WsFlow.FgAdd) / NG (+1 apart, with a reason) · same reqKey twice = counted once</summary>
    public UpdateResult Update(WsPoint p, int cardId, string result, Guid? reqKey, WsActor a, int? reasonId = null) => InTx((c, tx) =>
    {
        var st = Lock(c, tx, p.Code);
        if (reqKey != null && c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.CardMoves WHERE ReqKey = @reqKey", new { reqKey }, tx) > 0)
            return new UpdateResult(null, 0, 0, 0, false, null, true);
        if (st.Mode != "RUN") throw new InvalidOperationException("กรุณากด START ก่อน (หรือจบพัก / ซ่อม / เปลี่ยนรุ่นก่อน)");
        // RUN time belongs to the card being worked: switch only after its box is complete (or it left this point)
        if (st.CardId is int busy && busy != cardId && Strip(c, p, tx, " WITH (READPAST)").Any(x => x.Row.CardId == busy && x.State == "WORK"))
            throw new InvalidOperationException("จุดนี้กำลังผลิตการ์ดใบอื่นอยู่ · อัพเดทการ์ดใบนั้นให้ครบกล่องก่อน แล้วค่อยเลือกใบใหม่");
        var (r, steps) = Workable(c, tx, p, cardId);
        int seq = r.StepIndex + 1;
        c.Execute(@"IF NOT EXISTS (SELECT 1 FROM Kanban.CardStepPcs WITH (UPDLOCK, HOLDLOCK) WHERE CardID = @cardId AND StepSeq = @seq)
                        INSERT INTO Kanban.CardStepPcs (CardID, StepSeq, OrderID, PointCode) VALUES (@cardId, @seq, @orderId, @code)",
                  new { cardId, seq, orderId = r.OrderId, code = p.Code }, tx);
        var (fg, ng) = c.QuerySingle<(int, int)>("SELECT FgPcs, NgPcs FROM Kanban.CardStepPcs WITH (UPDLOCK) WHERE CardID = @cardId AND StepSeq = @seq", new { cardId, seq }, tx);
        bool isFg = result == "FG";
        if (isFg && fg >= r.PerBox) throw new InvalidOperationException($"กล่องนี้ครบ {r.PerBox} ชิ้นแล้ว");
        int pcs = isFg ? WsFlow.FgAdd(p, r.PerBox, fg) : 1;
        if (isFg) fg += pcs; else ng++;
        bool complete = isFg && fg >= r.PerBox;
        c.Execute(@"UPDATE Kanban.CardStepPcs SET FgPcs = @fg, NgPcs = @ng, PointCode = @code, UpdatedAt = @now,
                        CompletedAt = CASE WHEN @complete = 1 THEN @now ELSE CompletedAt END WHERE CardID = @cardId AND StepSeq = @seq",
                  new { fg, ng, code = p.Code, now = st.Now, complete, cardId, seq }, tx);
        // one CardMoves row per piece: dashboard / board readers COUNT rows as pcs
        c.Execute(@"INSERT INTO Kanban.CardMoves (CardID, OrderID, StepSeq, Result, CreatedBy, PointCode, OperatorID, StationUserID, ReqKey, ReasonID)
                    SELECT TOP (@pcs) @cardId, @orderId, @seq, @result, @uid, @code, @op, @uid, @reqKey, @reasonId FROM sys.all_columns x CROSS JOIN sys.all_columns y",
                  new { pcs, cardId, orderId = r.OrderId, seq, result, uid = a.Uid, code = p.Code, op = a.Operator, reqKey, reasonId = isFg ? null : reasonId }, tx);
        Span(c, tx, p.Code, r.OrderId, seq, WsFlow.LogKind("RUN", r.KanbanType), st, cardId, null, a);
        string next = null;
        if (complete)
        {
            bool last = seq == steps.Count;
            // next step: its fixed point (or no machine yet) - never the machine of this step
            int n = c.Execute(@"UPDATE Kanban.Cards SET StepIndex = @seq, Released = 0, Status = @status, UpdatedAt = @now,
                                    AssignedPoint = @assigned, AssignedBy = NULL, AssignedAt = NULL
                                WHERE CardID = @cardId AND StepIndex = @prev AND Status <> 'DONE'",
                              new { seq, status = last ? "DONE" : "RUNNING", now = st.Now, cardId, prev = seq - 1, assigned = last ? null : WsFlow.Fixed(steps[seq]) }, tx);
            if (n != 1) throw new InvalidOperationException("การ์ดใบนี้ถูกอัพเดทไปแล้ว กรุณาลองใหม่");
            next = last ? null : steps[seq].Point;
            // nothing else to work here -> IDLE (lost time counts again until the next START)
            bool more = Strip(c, p, tx, " WITH (READPAST)").Any(x => x.State == "WORK");
            SetState(c, tx, p.Code, more ? "RUN" : "IDLE", st.Now, null, null, r.OrderId, seq, a.Uid);
        }
        else
        {
            c.Execute("UPDATE Kanban.Cards SET Status = 'RUNNING', UpdatedAt = @now WHERE CardID = @cardId", new { now = st.Now, cardId }, tx);
            SetState(c, tx, p.Code, "RUN", st.Now, null, cardId, r.OrderId, seq, a.Uid);
        }
        return new UpdateResult(r, seq, fg, ng, complete, next, false, pcs);
    });

    /// <summary>RUN -> BREAK / REPAIR / CHANGEOVER and back to RUN · logs the time of the mode left · returns (mode left, seconds)</summary>
    //   reason (script 128) kept on the point while the mode runs, written to WorkLogs when the mode is left
    public (string From, int Seconds) Mode(WsPoint p, string mode, string reason, WsActor a, int? reasonId = null) => InTx((c, tx) =>
    {
        var st = Lock(c, tx, p.Code);
        bool ok = st.Mode == "RUN" ? SwitchModes.Contains(mode) : SwitchModes.Contains(st.Mode) && mode == "RUN";
        if (!ok) throw new InvalidOperationException(st.Mode == "IDLE" ? "กรุณากด START ก่อน" : $"เปลี่ยนสถานะจาก {st.Mode} เป็น {mode} ไม่ได้");
        if (st.OrderId is not int orderId || st.StepSeq is not int seq) throw new InvalidOperationException("กรุณากด START ก่อน");
        int sec = Span(c, tx, p.Code, orderId, seq, WsFlow.LogKind(st.Mode, TypeOf(c, orderId, tx)), st, null, st.Reason, a, st.ReasonId);
        bool keep = mode != "RUN";
        SetState(c, tx, p.Code, mode, st.Now, keep ? reason : null, st.CardId, null, null, a.Uid, keep ? reasonId : null);
        return (st.Mode, sec);
    });

    /// <summary>สั่งผลิต: send a waiting card to step toStep (through STORE buffers only) · returns (card, from point, to point)</summary>
    public (WsCardRow Card, string From, string To) Dispatch(int cardId, int toStep) => InTx((c, tx) =>
    {
        var (r, steps) = LockCard(c, tx, cardId);
        if (DispatchOne(c, tx, r, steps, toStep) is { } err) throw new InvalidOperationException(err);
        return (r, PointAt(steps, r.StepIndex + 1), PointAt(steps, toStep));
    });

    private static string PointAt(List<WsStep> steps, int seq) => seq > steps.Count ? "DONE" : seq >= 1 ? steps[seq - 1].Point : "-";

    // cards of one order, locked for the transaction (a second press / another supervisor waits here, then sees the new state)
    private static List<WsCardRow> LockCards(SqlConnection c, IDbTransaction tx, int orderId, int[] cardIds) =>
        c.Query<WsCardRow>(string.Format(CardSql, " WITH (UPDLOCK, HOLDLOCK)") + "WHERE cd.OrderID = @orderId AND cd.CardID IN @cardIds ORDER BY cd.CardID",
                           new { orderId, cardIds }, tx).ToList();

    public sealed record BulkResult(int Moved, int Asked, string KanbanCode, string From, string To);

    /// <summary>สั่งผลิตทั้งกอง: every card of the stack that still sits at fromStep and may go to toStep (same rules as one card) · one transaction · returns how many moved</summary>
    public BulkResult DispatchMany(int orderId, int fromStep, int toStep, int[] cardIds) => InTx((c, tx) =>
    {
        var rows = LockCards(c, tx, orderId, cardIds);
        if (rows.Count == 0) throw new InvalidOperationException("ไม่พบการ์ดของ Kanban นี้ (อาจถูกลบไปแล้ว)");
        var steps = Steps(c, new[] { orderId }, tx)[orderId].ToList();
        int moved = 0;
        foreach (var r in rows)
            if (r.StepIndex + 1 == fromStep && DispatchOne(c, tx, r, steps, toStep) == null) moved++;
        return new BulkResult(moved, cardIds.Length, rows[0].KanbanCode, PointAt(steps, fromStep), PointAt(steps, toStep));
    });

    // one card inside the caller's transaction (row already locked): Thai error = nothing written
    private static string DispatchOne(SqlConnection c, IDbTransaction tx, WsCardRow r, List<WsStep> steps, int toStep)
    {
        if (WsFlow.DispatchError(steps, r.StepIndex, r.Released, r.Status, toStep) is { } err) return err;
        bool done = toStep > steps.Count;
        bool same = toStep == r.StepIndex + 1;   // released at its own step: keep the supervisor's machine
        c.Execute(@"UPDATE Kanban.Cards SET StepIndex = @idx, Released = 1, Status = @status, UpdatedAt = GETDATE(),
                        AssignedPoint = CASE WHEN @same = 1 THEN AssignedPoint ELSE @assigned END,
                        AssignedBy = CASE WHEN @same = 1 THEN AssignedBy END, AssignedAt = CASE WHEN @same = 1 THEN AssignedAt END
                    WHERE CardID = @cardId",
                  new { idx = toStep - 1, status = done ? "DONE" : toStep > 1 ? "RUNNING" : r.Status, cardId = r.CardId, same, assigned = done ? null : WsFlow.Fixed(steps[toStep - 1]) }, tx);
        return null;
    }

    // ---------------------------------------------------------------- เรียกกลับ (recall a สั่งผลิต / ASSIGN that has not started)
    // running = a point holds the card in a non-IDLE mode · read after the card lock: START / UPDATE lock the card too, so they wait for us or we see them
    private static HashSet<int> Running(SqlConnection c, IDbTransaction tx, IEnumerable<int> ids) =>
        c.Query<int>("SELECT CardID FROM Kanban.PointState WHERE Mode <> 'IDLE' AND CardID IN @ids", new { ids = ids.ToArray() }, tx).ToHashSet();

    // one card inside the caller's transaction: (Thai error, where it went back to)
    private static (string Error, string To) RecallOne(SqlConnection c, IDbTransaction tx, WsCardRow r, List<WsStep> steps, bool running)
    {
        var (err, idx, assigned) = WsFlow.Recall(steps, r.StepIndex, r.Released, r.Status, r.AssignedPoint, running || r.Fg > 0 || r.Ng > 0);
        if (err != null) return (err, null);
        // back at the first step with no work logged anywhere = waiting again (QUEUE), so DeleteOrder / counts / Stuck() treat it as not started
        c.Execute(@"UPDATE Kanban.Cards SET StepIndex = @idx, Released = 0, AssignedPoint = @assigned, AssignedBy = NULL, AssignedAt = NULL, UpdatedAt = GETDATE(),
                           Status = CASE WHEN @idx = 0 AND Status = 'RUNNING'
                                          AND NOT EXISTS (SELECT 1 FROM Kanban.CardStepPcs p WHERE p.CardID = @cardId AND (p.FgPcs > 0 OR p.NgPcs > 0))
                                          AND NOT EXISTS (SELECT 1 FROM Kanban.WorkLogs w WHERE w.CardID = @cardId) THEN 'QUEUE' ELSE Status END
                    WHERE CardID = @cardId", new { idx, assigned, cardId = r.CardId }, tx);
        return (null, idx < r.StepIndex ? steps[idx].Point : assigned ?? "QUEUE");
    }

    /// <summary>เรียกกลับ 1 ใบ · returns (card, point it was at, where it went back to)</summary>
    public (WsCardRow Card, string From, string To) Recall(int cardId) => InTx((c, tx) =>
    {
        var (r, steps) = LockCard(c, tx, cardId);
        var (err, to) = RecallOne(c, tx, r, steps, Running(c, tx, new[] { cardId }).Count > 0);
        if (err != null) throw new InvalidOperationException(err);
        return (r, r.AssignedPoint ?? PointAt(steps, r.StepIndex + 1), to);
    });

    /// <summary>เรียกกลับทั้งกอง: every card of the stack still at step and not started · one transaction</summary>
    public BulkResult RecallMany(int orderId, int step, int[] cardIds) => InTx((c, tx) =>
    {
        var rows = LockCards(c, tx, orderId, cardIds);
        if (rows.Count == 0) throw new InvalidOperationException("ไม่พบการ์ดของ Kanban นี้ (อาจถูกลบไปแล้ว)");
        var steps = Steps(c, new[] { orderId }, tx)[orderId].ToList();
        var running = Running(c, tx, rows.Select(r => r.CardId));
        int moved = 0;
        string to = null;
        foreach (var r in rows)
        {
            if (r.StepIndex + 1 != step) continue;
            var (err, back) = RecallOne(c, tx, r, steps, running.Contains(r.CardId));
            if (err == null) { moved++; to ??= back; }
        }
        return new BulkResult(moved, cardIds.Length, rows[0].KanbanCode, PointAt(steps, step), to ?? "-");
    });

    /// <summary>หัวหน้ามอบหมายเครื่อง: the card's current step works on point p (same zone, not started) · returns (card, machine before)</summary>
    public (WsCardRow Card, string From) Assign(int cardId, WsPoint p, string by) => InTx((c, tx) =>
    {
        var (r, steps) = LockCard(c, tx, cardId);
        bool running = c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.PointState WITH (UPDLOCK, HOLDLOCK) WHERE CardID = @cardId AND Mode <> 'IDLE'", new { cardId }, tx) > 0;
        if (WsFlow.AssignError(steps, r.StepIndex, r.Status, running || r.Fg > 0 || r.Ng > 0, p) is { } err) throw new InvalidOperationException(err);
        string from = WsFlow.Effective(steps[r.StepIndex], r.AssignedPoint);
        // already on this machine (double press / two supervisors): nothing to write
        if (string.Equals(from, p.Code, StringComparison.OrdinalIgnoreCase)) return (r, from);
        c.Execute("UPDATE Kanban.Cards SET AssignedPoint = @code, AssignedBy = @by, AssignedAt = GETDATE(), UpdatedAt = GETDATE() WHERE CardID = @cardId",
                  new { code = p.Code, by, cardId }, tx);
        return (r, from);
    });
}
