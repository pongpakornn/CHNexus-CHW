using Dapper;
using Nexus.Core;

namespace Nexus.Services;

// 🗂 KANBAN › KANBAN BOARD (PLAN-production-floor.md S8) - read-only view of the cards of one day, placed by flow step
//   column of a card = the point of its current step · a card inside a STORE step (buffer) sits in that STORE column, listed under the zone of the next work step
//   status: WAIT (รอผลิต) · RUN (กำลังผลิต) · HOLD (รอสั่งผลิต: box full, waits for the buffer / next point) · DONE
//           WAITING = every work step is finished, only STORE steps are left (e.g. STORE-FG): the box waits for the next owner to ปิดงาน / รับเข้า (Waiting rule)
//   card list of a day = planned start that day OR a box move / card update that day · today also keeps EVERY open (not DONE) card whatever its age: work carries over midnight, it never restarts at 00:00
public sealed partial class KanbanService
{
    private const int BoardMax = 1500;

    /// <summary>estimated finish of a setup / job: (started, else planned start) + STD setup minutes · null when either is unknown (pure, unit tested)</summary>
    public static DateTime? EstFinish(DateTime? startedAt, DateTime? plannedStart, decimal? setupMin)
    {
        var from = startedAt ?? plannedStart;
        return from == null || setupMin == null ? null : from.Value.AddMinutes((double)setupMin.Value);
    }

    /// <summary>type = optional KanbanType filter (e.g. SETUP) · null = every Kanban (the normal Kanban Board)
    /// days = 1 (default) = one day (old response) · 2..7 = the range day .. day+days-1 in ONE query (WEEK view of the board) · "today" = the range contains today</summary>
    public object Board(DateTime day, bool canAssign, string type = null, int days = 1)
    {
        if (!global::Nexus.Helpers.DbSchema.HasKanbanType) type = null;
        using var c = Conn();
        var now = c.ExecuteScalar<DateTime>("SELECT GETDATE()");
        DateTime from = day.Date, to = from.AddDays(Math.Clamp(days, 1, 7));
        bool today = from <= now.Date && now.Date < to;
        int cap = BoardMax * (to - from).Days;   // a week may hold more cards than a day (shortcut: flat 1500 x days, no paging)
        var rows = c.Query<BoardRow>($@"SELECT TOP ({cap}) cd.CardID AS CardId, cd.OrderID AS OrderId, cd.Seq AS No, o.Cards AS Total, cd.StepIndex, cd.Status, cd.Released, {(global::Nexus.Helpers.DbSchema.HasCardAssign ? "cd.AssignedPoint" : "CAST(NULL AS NVARCHAR(100)) AS AssignedPoint")},
                   o.PerBox, o.PlannedStart, k.KanbanCode, k.KanbanName AS Name, k.PartID AS PartId, k.PartA, k.PartNo, ISNULL(x.FgPcs, 0) AS Fg, ISNULL(x.NgPcs, 0) AS Ng, cd.UpdatedAt, {(global::Nexus.Helpers.DbSchema.HasKanbanType ? "k.KanbanType" : "N'PRODUCTION'")} AS KanbanType
            FROM Kanban.Cards cd
            JOIN Kanban.Orders o ON o.OrderID = cd.OrderID
            JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
            LEFT JOIN Kanban.CardStepPcs x ON x.CardID = cd.CardID AND x.StepSeq = CASE WHEN cd.Status = 'DONE' THEN cd.StepIndex ELSE cd.StepIndex + 1 END
            WHERE ((ISNULL(o.PlannedStart, o.CreatedAt) >= @from AND ISNULL(o.PlannedStart, o.CreatedAt) < @to)
               OR (cd.UpdatedAt >= @from AND cd.UpdatedAt < @to)
               OR EXISTS (SELECT 1 FROM Kanban.CardMoves m WHERE m.CardID = cd.CardID AND m.CreatedAt >= @from AND m.CreatedAt < @to)
               OR (@today = 1 AND cd.Status <> 'DONE'))
               {(type != null ? "AND k.KanbanType = @type" : "")}
            -- the cap cuts DONE cards first, then open cards not yet started (the board sorts on its own)
            ORDER BY CASE WHEN cd.Status = 'RUNNING' THEN 0 WHEN cd.Status <> 'DONE' THEN 1 ELSE 2 END, ISNULL(o.PlannedStart, o.CreatedAt), o.OrderID, cd.Seq", new { from, to, today, type }).ToList();

        var steps = rows.Count == 0
            ? new Dictionary<int, List<WsStep>>()
            // IN list in chunks of 1000: a week can hold more orders than SQL Server's 2100-parameter limit
            : rows.Select(r => r.OrderId).Distinct().Chunk(1000).SelectMany(ids =>
                  c.Query<(int Id, int Seq, string Zone, string Point)>("SELECT OrderID, Seq, Zone, Point FROM Kanban.OrderSteps WHERE OrderID IN @ids ORDER BY OrderID, Seq", new { ids }))
               .GroupBy(s => s.Id).ToDictionary(g => g.Key, g => g.Select(s => new WsStep(s.Seq, s.Zone, s.Point)).ToList());

        // who is working which card now: PointState (card + mode) + the open operator session of the point
        var ps = c.Query<(string Code, int CardId, DateTime Since)>("SELECT PointCode, CardID, ModeSince FROM Kanban.PointState WHERE Mode <> 'IDLE' AND CardID IS NOT NULL").ToList();
        var running = ps.ToDictionary(x => x.CardId, x => x.Code);
        var runSince = ps.ToDictionary(x => x.CardId, x => x.Since);   // startedAt = ModeSince of the point that is running this card now (null when not running)
        // machine of a point = its workstation's MachineCode (zone + station code) · STD setup minutes from Machine Information
        var machineOf = c.Query<(string Zone, string Station, string Machine)>("SELECT z.ZoneCode, w.StationCode, w.MachineCode FROM Master.Workstations w JOIN Master.ProductionZones z ON z.ZoneID = w.ZoneID WHERE w.MachineCode IS NOT NULL")
            .GroupBy(x => (x.Zone.ToUpperInvariant(), x.Station.ToUpperInvariant())).ToDictionary(g => g.Key, g => g.First().Machine);
        var setupOf = global::Nexus.Helpers.DbSchema.HasEquipment
            ? c.Query<(string Code, decimal? Min)>("SELECT MachineCode, SetupMin FROM Master.Machines").ToDictionary(x => x.Code, x => x.Min, StringComparer.OrdinalIgnoreCase)
            : new Dictionary<string, decimal?>();
        var operators = c.Query<(string Code, string Name)>($@"SELECT s.PointCode, ISNULL(u.FullName, s.OperatorUserID) FROM Kanban.StationSessions s LEFT JOIN Nexus.Users u ON u.UserID = s.OperatorUserID
            WHERE s.LogoutAt IS NULL AND s.LoginAt > DATEADD(HOUR, -{WorkstationService.SessionHours}, GETDATE()) ORDER BY s.SessionID")
            .GroupBy(x => x.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.Last().Name, StringComparer.OrdinalIgnoreCase);

        var calc = new List<(BoardRow R, string Zone, string Point, string Status, string Op, int Cur, bool Done, int? To2, bool Assignable, bool Recall, List<WsStep> St)>();
        foreach (var r in rows)
        {
            if (!steps.TryGetValue(r.OrderId, out var st) || st.Count == 0) continue;
            bool done = r.Status == "DONE";
            int cur = done ? st.Count : r.StepIndex + 1;
            if (cur < 1 || cur > st.Count) continue;
            var s = st[cur - 1];
            string zone = s.Zone, point = s.Point, status;
            int? to2 = null;
            bool assignable = false;
            bool started = r.Fg > 0 || r.Ng > 0 || running.ContainsKey(r.CardId);
            if (done) status = "DONE";
            else if (WsFlow.IsStore(s))
            {
                // buffer: waits for สั่งผลิต · listed under the zone of the next work step (else the zone it came from)
                int n = cur;
                while (n <= st.Count && WsFlow.IsStore(st[n - 1])) n++;
                zone = n <= st.Count ? st[n - 1].Zone : st.Take(cur - 1).LastOrDefault(x => !WsFlow.IsStore(x))?.Zone ?? s.Zone;
                status = Waiting(st, cur) ? "WAITING" : "HOLD";
                to2 = n;
            }
            else
            {
                // machine = supervisor's assignment / fixed point (null = zone QUEUE, waits for ASSIGN) · re-assign while not started
                point = WsFlow.Effective(s, r.AssignedPoint) ?? running.GetValueOrDefault(r.CardId);
                assignable = !started;
                if (!r.Released) { status = "HOLD"; to2 = cur; }
                else status = r.Fg > 0 || running.ContainsKey(r.CardId) ? "RUN" : "WAIT";
            }
            if (today && to2 is int t && WsFlow.DispatchError(st, r.StepIndex, r.Released, r.Status, t) != null) to2 = null;
            bool recall = !done && WsFlow.Recall(st, r.StepIndex, r.Released, r.Status, r.AssignedPoint, started).Error == null;
            if (!today || !canAssign) { to2 = null; assignable = false; recall = false; }
            string op = status == "RUN" && point != null ? operators.GetValueOrDefault(point) : null;
            calc.Add((r, zone, point, status, op, cur, done, to2, assignable, recall, st));
        }

        // next part = the next released, not-started card queued on the same point (by planned start, order, card no)
        var queue = calc.Where(x => x.Status == "WAIT" && x.Point != null).GroupBy(x => x.Point, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.OrderBy(x => x.R.PlannedStart ?? DateTime.MaxValue).ThenBy(x => x.R.OrderId).ThenBy(x => x.R.No).Select(x => x.R).ToList(), StringComparer.OrdinalIgnoreCase);
        // SETUP BOARD only: DIE ID = first DieNo of the BOM routing of the card's Kanban (Bom.Steps.DieNo, script 167) · one extra read, none for the normal board
        var dieOf = new Dictionary<int, string>();
        if (type == "SETUP" && calc.Count > 0 && global::Nexus.Helpers.DbSchema.HasBomPlan && global::Nexus.Helpers.DbSchema.HasBomStepKind)
            dieOf = calc.Select(x => x.R.OrderId).Distinct().Chunk(1000).SelectMany(ids => c.Query<(int OrderId, string Die)>(@"SELECT o.OrderID, (SELECT TOP 1 s.DieNo FROM Bom.Steps s WHERE s.BomID = k.BomID AND s.DieNo IS NOT NULL ORDER BY s.SeqNo)
                FROM Kanban.Orders o JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID WHERE o.OrderID IN @ids", new { ids }))
                .Where(x => x.Die != null).ToDictionary(x => x.OrderId, x => x.Die);
        var cards = new List<object>();
        foreach (var (r, zone, point, status, op, cur, done, to2, assignable, recall, st) in calc)
        {
            string machine = point == null ? null : machineOf.GetValueOrDefault((zone.ToUpperInvariant(), point.ToUpperInvariant())) ?? (setupOf.ContainsKey(point) ? point : null);
            decimal? setupMin = machine == null ? null : setupOf.GetValueOrDefault(machine);
            DateTime? startedAt = status == "RUN" && runSince.TryGetValue(r.CardId, out var since) ? since : null;
            string next = null, nextNo = null;
            if (point != null && queue.TryGetValue(point, out var q))
            {
                int i = q.FindIndex(x => x.CardId == r.CardId);
                var n = i >= 0 ? q.ElementAtOrDefault(i + 1) : q.FirstOrDefault();   // a running / other card sees the head of the queue
                if (n != null) { next = string.IsNullOrWhiteSpace(n.PartA) ? n.Name : n.PartA; nextNo = n.PartNo; }
            }
            cards.Add(new
            {
                r.CardId, r.OrderId, r.No, r.Total, r.KanbanCode, r.KanbanType, r.Name, r.PartId, r.PartA, r.PerBox, r.Fg, r.Ng,
                plannedStart = r.PlannedStart?.ToString("yyyy-MM-dd'T'HH:mm:ss"), status, zone, point, @operator = op,
                step = cur, doneAt = done ? r.UpdatedAt.ToString("yyyy-MM-dd'T'HH:mm:ss") : null, dispatchTo = to2, close = to2 > st.Count, assignable, recall, dispatchPoint = to2 is int d && d <= st.Count ? st[d - 1].Point : null,
                machineCode = machine, setupMin, startedAt = startedAt?.ToString("yyyy-MM-dd'T'HH:mm:ss"),
                estFinish = EstFinish(startedAt, r.PlannedStart, setupMin)?.ToString("yyyy-MM-dd'T'HH:mm:ss"), nextPart = next,
                partNo = r.PartNo, nextPartNo = nextNo, dieNo = dieOf.GetValueOrDefault(r.OrderId),
            });
        }

        var pts = new WorkstationService().Points();
        var names = c.Query<(string Code, string Name)>("SELECT ZoneCode, ZoneName FROM Master.ProductionZones WHERE Status = 'ACTIVE'").ToDictionary(x => x.Code, x => x.Name, StringComparer.OrdinalIgnoreCase);
        var zones = pts.Select(p => p.Zone).Union(names.Keys, StringComparer.OrdinalIgnoreCase).OrderBy(z => z).Select(z => new
        {
            code = z, name = names.GetValueOrDefault(z),
            points = pts.Where(p => string.Equals(p.Zone, z, StringComparison.OrdinalIgnoreCase)).Select(p => new { p.Code, p.Name, p.Kind }).ToList(),
        }).ToList();
        return new { date = from.ToString("yyyy-MM-dd"), today, can = new { assign = canAssign }, days = (to - from).Days, truncated = rows.Count >= cap, zones, cards };
    }

    /// <summary>WAITING: a not-DONE card whose steps from cur to the end are all STORE = production finished, waits for ปิดงาน (the next owner)</summary>
    public static bool Waiting(IReadOnlyList<WsStep> st, int cur) => cur >= 1 && cur <= st.Count && st.Skip(cur - 1).All(WsFlow.IsStore);

    private sealed class BoardRow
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
        public string PartNo { get; set; }
        public string AssignedPoint { get; set; }
        public int Fg { get; set; }
        public int Ng { get; set; }
        public DateTime UpdatedAt { get; set; }
        public string KanbanType { get; set; }
    }

    private sealed class CardHead
    {
        public int CardId { get; set; }
        public int OrderId { get; set; }
        public int No { get; set; }
        public int Total { get; set; }
        public string Status { get; set; }
        public int StepIndex { get; set; }
        public int PerBox { get; set; }
        public DateTime? PlannedStart { get; set; }
        public string KanbanCode { get; set; }
        public string Name { get; set; }
        public int? PartId { get; set; }
        public string PartA { get; set; }
        public string PartNo { get; set; }
        public DateTime UpdatedAt { get; set; }
    }

    // card detail (board click): part, card no, every flow step with its FG / NG / point / finish time, NG pieces by step + reason + point + operator
    public object BoardCard(int cardId)
    {
        using var c = Conn();
        // class, not a value tuple: Dapper maps tuples of at most 7 fields
        var h = c.QuerySingleOrDefault<CardHead>(
            @"SELECT cd.CardID AS CardId, cd.OrderID AS OrderId, cd.Seq AS No, o.Cards AS Total, cd.Status, cd.StepIndex, o.PerBox, o.PlannedStart, k.KanbanCode, k.KanbanName AS Name, k.PartID AS PartId, k.PartA, k.PartNo, cd.UpdatedAt
              FROM Kanban.Cards cd JOIN Kanban.Orders o ON o.OrderID = cd.OrderID JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID WHERE cd.CardID = @cardId", new { cardId });
        if (h == null) return null;
        var steps = c.Query<(int Seq, string Zone, string Point, string PointCode, int Fg, int Ng, DateTime? CompletedAt)>(
            @"SELECT s.Seq, s.Zone, s.Point, x.PointCode, ISNULL(x.FgPcs, 0), ISNULL(x.NgPcs, 0), x.CompletedAt
              FROM Kanban.OrderSteps s LEFT JOIN Kanban.CardStepPcs x ON x.CardID = @cardId AND x.StepSeq = s.Seq WHERE s.OrderID = @orderId ORDER BY s.Seq", new { cardId, h.OrderId })
            .Select(s => new { s.Seq, s.Zone, point = s.PointCode ?? s.Point, s.Fg, s.Ng, store = WsFlow.IsStore(new WsStep(s.Seq, s.Zone, s.Point)), completedAt = s.CompletedAt?.ToString("yyyy-MM-dd'T'HH:mm:ss") }).ToList();
        bool rs = c.ExecuteScalar<int>("SELECT CASE WHEN OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NOT NULL AND COL_LENGTH(N'Kanban.CardMoves', N'ReasonID') IS NOT NULL THEN 1 ELSE 0 END") == 1;
        var ng = c.Query<(int Step, string Point, string Grp, string Reason, string Operator, int N, DateTime At)>($@"SELECT m.StepSeq, m.PointCode, {(rs ? "pr.GroupCode, pr.Reason" : "CAST(NULL AS NVARCHAR(30)), CAST(NULL AS NVARCHAR(200))")},
                ISNULL(u.FullName, m.OperatorID), COUNT(1), MAX(m.CreatedAt)
              FROM Kanban.CardMoves m {(rs ? "LEFT JOIN Kanban.ProblemReasons pr ON pr.ReasonID = m.ReasonID" : "")} LEFT JOIN Nexus.Users u ON u.UserID = m.OperatorID
              WHERE m.CardID = @cardId AND m.Result = 'NG'
              GROUP BY m.StepSeq, m.PointCode, {(rs ? "pr.GroupCode, pr.Reason" : "m.CardID")}, ISNULL(u.FullName, m.OperatorID) ORDER BY m.StepSeq, MAX(m.CreatedAt)", new { cardId })
            .Select(x => new { step = x.Step, point = x.Point, group = x.Grp, reason = x.Reason, @operator = x.Operator, n = x.N, at = x.At.ToString("yyyy-MM-dd'T'HH:mm:ss") }).ToList();
        return new
        {
            h.CardId, h.OrderId, h.No, h.Total, h.KanbanCode, h.Name, h.PartId, h.PartA, h.PartNo, h.PerBox,
            plannedStart = h.PlannedStart?.ToString("yyyy-MM-dd'T'HH:mm:ss"), doneAt = h.Status == "DONE" ? h.UpdatedAt.ToString("yyyy-MM-dd'T'HH:mm:ss") : null,
            steps, ng,
        };
    }
}
