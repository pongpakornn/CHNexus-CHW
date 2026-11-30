using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 🏭 KANBAN › WORKSTATION (หน้างาน, script 105) - one station = one step (OrderSteps.Seq, 1-based) of a production order
//   step S works the cards not DONE with StepIndex = S-1 (by Cards.Seq) · locked while any card not DONE has StepIndex < S-1
//   mode time lives in StationState (ModeSince) and is written to WorkLogs when the mode is left · UPDATE FG / NG -> CardMoves
//   every write locks the station row first (UPDLOCK, HOLDLOCK) so two tablets on one station run one after the other
public sealed record WsStep(int Seq, string Zone, string Point);

public sealed class WsOrder
{
    public int OrderId { get; set; }
    public string KanbanCode { get; set; }
    public string Name { get; set; }
    public int? PartId { get; set; }
    public string PartA { get; set; }
    public int PerBox { get; set; }
    public int Cards { get; set; }
    public DateTime? PlannedStart { get; set; }
    public List<WsStep> Steps { get; set; } = new();
}

public sealed record WsCard(int CardId, int Seq, int StepIndex, string Status);

/// <summary>queue / lock state of one step, computed from the order's cards (pure, unit tested)</summary>
public sealed record WsCalc(int Total, int Passed, int Queue, int PendingBefore, WsCard Current, int[] PassedPerStep)
{
    public bool Locked => PendingBefore > 0;

    public static WsCalc Of(IReadOnlyList<WsCard> cards, int seq, int steps)
    {
        var open = cards.Where(c => c.Status != "DONE").ToList();
        var queue = open.Where(c => c.StepIndex == seq - 1).OrderBy(c => c.Seq).ToList();
        var per = Enumerable.Range(0, steps).Select(i => cards.Count(c => c.Status == "DONE" || c.StepIndex > i)).ToArray();
        return new WsCalc(cards.Count, per[seq - 1], queue.Count, open.Count(c => c.StepIndex < seq - 1), queue.FirstOrDefault(), per);
    }
}

public sealed class WorkstationService
{
    public static readonly string[] SwitchModes = { "BREAK", "REPAIR", "CHANGEOVER" };
    public const int MaxPlannedIdle = 24 * 3600;   // step 1 waiting since PlannedStart counts at most 24h

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private sealed class State { public string Mode { get; set; } public DateTime? ModeSince { get; set; } public string Reason { get; set; } public DateTime Now { get; set; } }
    private static int Sec(DateTime from, DateTime to) => (int)Math.Clamp((to - from).TotalSeconds, 0, int.MaxValue);

    /// <summary>orders that still have cards not DONE (id = null) · or one order (any status)</summary>
    public List<WsOrder> Orders(int? id = null)
    {
        using var c = Conn();
        var rows = c.Query<WsOrder>(@"SELECT o.OrderID AS OrderId, k.KanbanCode, k.KanbanName AS Name, k.PartID AS PartId, k.PartA, o.PerBox, o.Cards, o.PlannedStart
            FROM Kanban.Orders o JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
            WHERE (@id IS NULL AND EXISTS (SELECT 1 FROM Kanban.Cards cd WHERE cd.OrderID = o.OrderID AND cd.Status <> 'DONE')) OR o.OrderID = @id
            ORDER BY ISNULL(o.PlannedStart, o.CreatedAt), o.OrderID", new { id }).ToList();
        if (rows.Count == 0) return rows;
        var steps = c.Query<(int Id, int Seq, string Zone, string Point)>("SELECT OrderID, Seq, Zone, Point FROM Kanban.OrderSteps WHERE OrderID IN @ids ORDER BY OrderID, Seq",
                                                                         new { ids = rows.Select(r => r.OrderId).ToArray() }).ToLookup(s => s.Id);
        foreach (var r in rows) r.Steps = steps[r.OrderId].Select(s => new WsStep(s.Seq, s.Zone, s.Point)).ToList();
        return rows;
    }

    public WsOrder Order(int id) => Orders(id).FirstOrDefault();

    private static List<WsCard> Cards(SqlConnection c, int orderId, IDbTransaction tx = null, bool lockRows = false) =>
        c.Query<WsCard>($"SELECT CardID AS CardId, Seq, StepIndex, Status FROM Kanban.Cards{(lockRows ? " WITH (UPDLOCK, HOLDLOCK)" : "")} WHERE OrderID = @orderId ORDER BY Seq",
                        new { orderId }, tx).ToList();

    private static State ReadState(SqlConnection c, int orderId, int seq, IDbTransaction tx = null) =>
        c.QuerySingle<State>($@"SELECT s.Mode, s.ModeSince, s.Reason, GETDATE() AS Now FROM (SELECT 1 AS x) d
            LEFT JOIN Kanban.StationState s{(tx != null ? " WITH (UPDLOCK, HOLDLOCK)" : "")} ON s.OrderID = @orderId AND s.StepSeq = @seq", new { orderId, seq }, tx);

    // step 1 never started: waiting counts from PlannedStart (past only, capped)
    private static DateTime? PlannedIdleSince(WsOrder o, int seq, DateTime now) =>
        seq == 1 && o.PlannedStart is DateTime p && p < now ? (now - p).TotalSeconds > MaxPlannedIdle ? now.AddSeconds(-MaxPlannedIdle) : p : null;

    private static string Iso(DateTime? d) => d?.ToString("yyyy-MM-dd'T'HH:mm:ss");

    public object Detail(WsOrder o, int seq)
    {
        using var c = Conn();
        var calc = WsCalc.Of(Cards(c, o.OrderId), seq, o.Steps.Count);
        var st = ReadState(c, o.OrderId, seq);
        string mode = st.Mode ?? "IDLE";
        DateTime? since = st.Mode != null ? st.ModeSince : PlannedIdleSince(o, seq, st.Now);
        var sums = c.Query<(string Kind, long Sec)>("SELECT Kind, SUM(CAST(Seconds AS BIGINT)) FROM Kanban.WorkLogs WHERE OrderID = @id AND StepSeq = @seq GROUP BY Kind",
                                                    new { id = o.OrderId, seq }).ToDictionary(x => x.Kind, x => x.Sec);
        var moves = c.Query<(string Result, int N)>("SELECT Result, COUNT(1) FROM Kanban.CardMoves WHERE OrderID = @id AND StepSeq = @seq GROUP BY Result",
                                                    new { id = o.OrderId, seq }).ToDictionary(x => x.Result, x => x.N);
        // the mode running now counts too (an IDLE station whose step is finished stops counting)
        if (since is DateTime s && !(mode == "IDLE" && calc.Passed >= calc.Total)) sums[mode] = sums.GetValueOrDefault(mode) + Sec(s, st.Now);
        return new
        {
            order = o,
            seq,
            total = calc.Total,
            passed = calc.Passed,
            queue = calc.Queue,
            pendingBefore = calc.PendingBefore,
            locked = calc.Locked,
            current = calc.Current == null ? null : new { cardId = calc.Current.CardId, no = calc.Current.Seq },
            state = new { mode, since = Iso(since), reason = st.Reason },
            serverNow = Iso(st.Now),
            stats = new
            {
                run = sums.GetValueOrDefault("RUN"), brk = sums.GetValueOrDefault("BREAK"), repair = sums.GetValueOrDefault("REPAIR"),
                changeover = sums.GetValueOrDefault("CHANGEOVER"), idle = sums.GetValueOrDefault("IDLE"),
                fg = moves.GetValueOrDefault("FG"), ng = moves.GetValueOrDefault("NG"),
            },
            passedPerStep = calc.PassedPerStep,
        };
    }

    private static T InTx<T>(Func<SqlConnection, IDbTransaction, T> work)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var r = work(c, tx);
        tx.Commit();
        return r;
    }

    private static void CheckWorkable(WsCalc calc)
    {
        if (calc.Locked) throw new InvalidOperationException($"รอจุดก่อนหน้า · ค้าง {calc.PendingBefore} ใบ");
        if (calc.Current == null) throw new InvalidOperationException("จุดนี้ทำครบทุกใบแล้ว ไม่มีการ์ดรอ");
    }

    private static void SetState(SqlConnection c, IDbTransaction tx, bool exists, int orderId, int seq, string mode, DateTime now, string reason, string uid) =>
        c.Execute(exists
            ? "UPDATE Kanban.StationState SET Mode = @mode, ModeSince = @now, Reason = @reason, UpdatedBy = @uid WHERE OrderID = @orderId AND StepSeq = @seq"
            : "INSERT INTO Kanban.StationState (OrderID, StepSeq, Mode, ModeSince, Reason, UpdatedBy) VALUES (@orderId, @seq, @mode, @now, @reason, @uid)",
            new { orderId, seq, mode, now, reason, uid }, tx);

    private static void Log(SqlConnection c, IDbTransaction tx, int orderId, int seq, string kind, int seconds, int? cardId, string reason, string uid) =>
        c.Execute(@"INSERT INTO Kanban.WorkLogs (OrderID, StepSeq, Kind, Seconds, CardID, Reason, CreatedBy) VALUES (@orderId, @seq, @kind, @seconds, @cardId, @reason, @uid)",
                  new { orderId, seq, kind, seconds, cardId, reason, uid }, tx);

    /// <summary>IDLE (or never started) -> RUN · returns the IDLE seconds logged</summary>
    public int Start(WsOrder o, int seq, string uid) => InTx((c, tx) =>
    {
        var st = ReadState(c, o.OrderId, seq, tx);
        if (st.Mode != null && st.Mode != "IDLE") throw new InvalidOperationException($"จุดนี้เริ่มงานแล้ว (สถานะ {st.Mode})");
        CheckWorkable(WsCalc.Of(Cards(c, o.OrderId, tx), seq, o.Steps.Count));
        DateTime? since = st.Mode != null ? st.ModeSince : PlannedIdleSince(o, seq, st.Now);
        int idle = since is DateTime s ? Sec(s, st.Now) : 0;
        if (idle > 0) Log(c, tx, o.OrderId, seq, "IDLE", idle, null, null, uid);
        SetState(c, tx, st.Mode != null, o.OrderId, seq, "RUN", st.Now, null, uid);
        return idle;
    });

    /// <summary>UPDATE FG / NG: the first queued card of this step moves on (last step = DONE) · returns (card no, RUN seconds, step finished)</summary>
    public (int No, int Seconds, bool Finished) Update(WsOrder o, int seq, string result, string uid) => InTx((c, tx) =>
    {
        var st = ReadState(c, o.OrderId, seq, tx);
        if (st.Mode != "RUN") throw new InvalidOperationException("กรุณากด START ก่อน (หรือจบพัก / ซ่อม / เปลี่ยนรุ่นก่อน)");
        var calc = WsCalc.Of(Cards(c, o.OrderId, tx, lockRows: true), seq, o.Steps.Count);
        CheckWorkable(calc);
        var card = calc.Current;
        bool last = seq == o.Steps.Count;
        int n = c.Execute("UPDATE Kanban.Cards SET StepIndex = @seq, Status = @status, UpdatedAt = @now WHERE CardID = @id AND StepIndex = @prev AND Status <> 'DONE'",
                          new { seq, status = last ? "DONE" : "RUNNING", now = st.Now, id = card.CardId, prev = seq - 1 }, tx);
        if (n != 1) throw new InvalidOperationException("การ์ดใบนี้ถูกอัพเดทไปแล้ว กรุณาลองใหม่");
        c.Execute("INSERT INTO Kanban.CardMoves (CardID, OrderID, StepSeq, Result, CreatedBy) VALUES (@id, @orderId, @seq, @result, @uid)",
                  new { id = card.CardId, orderId = o.OrderId, seq, result, uid }, tx);
        int sec = Sec(st.ModeSince ?? st.Now, st.Now);
        Log(c, tx, o.OrderId, seq, "RUN", sec, card.CardId, null, uid);
        bool finished = calc.Queue == 1;
        SetState(c, tx, true, o.OrderId, seq, finished ? "IDLE" : "RUN", st.Now, null, uid);
        return (card.Seq, sec, finished);
    });

    /// <summary>RUN -> BREAK / REPAIR / CHANGEOVER and back to RUN · logs the time of the mode left · returns (mode left, seconds)</summary>
    public (string From, int Seconds) Mode(WsOrder o, int seq, string mode, string reason, string uid) => InTx((c, tx) =>
    {
        var st = ReadState(c, o.OrderId, seq, tx);
        string from = st.Mode ?? "IDLE";
        bool ok = from == "RUN" ? SwitchModes.Contains(mode) : SwitchModes.Contains(from) && mode == "RUN";
        if (!ok) throw new InvalidOperationException(from == "IDLE" ? "กรุณากด START ก่อน" : $"เปลี่ยนสถานะจาก {from} เป็น {mode} ไม่ได้");
        int sec = Sec(st.ModeSince ?? st.Now, st.Now);
        Log(c, tx, o.OrderId, seq, from, sec, null, from == "REPAIR" ? st.Reason : null, uid);
        SetState(c, tx, true, o.OrderId, seq, mode, st.Now, mode == "REPAIR" ? reason : null, uid);
        return (from, sec);
    });
}
