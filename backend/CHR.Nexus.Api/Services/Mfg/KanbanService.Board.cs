using Dapper;
using Nexus.Core;

namespace Nexus.Services;

// 🗂 KANBAN › KANBAN BOARD (PLAN-production-floor.md S8) - read-only view of the cards of one day, placed by flow step
//   column of a card = the point of its current step · a card inside a STORE step (buffer) sits in that STORE column, listed under the zone of the next work step
//   status: WAIT (รอผลิต) · RUN (กำลังผลิต) · HOLD (รอสั่งผลิต: box full, waits for the buffer / next point) · DONE
//   card list of a day = planned start that day OR a box move / card update that day · today also keeps EVERY open (not DONE) card whatever its age: work carries over midnight, it never restarts at 00:00
public sealed partial class KanbanService
{
    private const int BoardMax = 1500;

    public object Board(DateTime day, bool canAssign)
    {
        using var c = Conn();
        var now = c.ExecuteScalar<DateTime>("SELECT GETDATE()");
        DateTime from = day.Date, to = from.AddDays(1);
        bool today = from == now.Date;
        var rows = c.Query<WsCardRow>($@"SELECT TOP ({BoardMax}) cd.CardID AS CardId, cd.OrderID AS OrderId, cd.Seq AS No, o.Cards AS Total, cd.StepIndex, cd.Status, cd.Released, {(global::Nexus.Helpers.DbSchema.HasCardAssign ? "cd.AssignedPoint" : "CAST(NULL AS NVARCHAR(100)) AS AssignedPoint")},
                   o.PerBox, o.PlannedStart, k.KanbanCode, k.KanbanName AS Name, k.PartID AS PartId, k.PartA, ISNULL(x.FgPcs, 0) AS Fg, ISNULL(x.NgPcs, 0) AS Ng
            FROM Kanban.Cards cd
            JOIN Kanban.Orders o ON o.OrderID = cd.OrderID
            JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
            LEFT JOIN Kanban.CardStepPcs x ON x.CardID = cd.CardID AND x.StepSeq = CASE WHEN cd.Status = 'DONE' THEN cd.StepIndex ELSE cd.StepIndex + 1 END
            WHERE (ISNULL(o.PlannedStart, o.CreatedAt) >= @from AND ISNULL(o.PlannedStart, o.CreatedAt) < @to)
               OR (cd.UpdatedAt >= @from AND cd.UpdatedAt < @to)
               OR EXISTS (SELECT 1 FROM Kanban.CardMoves m WHERE m.CardID = cd.CardID AND m.CreatedAt >= @from AND m.CreatedAt < @to)
               OR (@today = 1 AND cd.Status <> 'DONE')
            -- the cap cuts DONE cards first, then open cards not yet started (the board sorts on its own)
            ORDER BY CASE WHEN cd.Status = 'RUNNING' THEN 0 WHEN cd.Status <> 'DONE' THEN 1 ELSE 2 END, ISNULL(o.PlannedStart, o.CreatedAt), o.OrderID, cd.Seq", new { from, to, today }).ToList();

        var steps = rows.Count == 0
            ? new Dictionary<int, List<WsStep>>()
            : c.Query<(int Id, int Seq, string Zone, string Point)>("SELECT OrderID, Seq, Zone, Point FROM Kanban.OrderSteps WHERE OrderID IN @ids ORDER BY OrderID, Seq",
                                                                    new { ids = rows.Select(r => r.OrderId).Distinct().ToArray() })
               .GroupBy(s => s.Id).ToDictionary(g => g.Key, g => g.Select(s => new WsStep(s.Seq, s.Zone, s.Point)).ToList());

        // who is working which card now: PointState (card + mode) + the open operator session of the point
        var running = c.Query<(string Code, int CardId)>("SELECT PointCode, CardID FROM Kanban.PointState WHERE Mode <> 'IDLE' AND CardID IS NOT NULL").ToDictionary(x => x.CardId, x => x.Code);
        var operators = c.Query<(string Code, string Name)>($@"SELECT s.PointCode, ISNULL(u.FullName, s.OperatorUserID) FROM Kanban.StationSessions s LEFT JOIN Nexus.Users u ON u.UserID = s.OperatorUserID
            WHERE s.LogoutAt IS NULL AND s.LoginAt > DATEADD(HOUR, -{WorkstationService.SessionHours}, GETDATE()) ORDER BY s.SessionID")
            .GroupBy(x => x.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.Last().Name, StringComparer.OrdinalIgnoreCase);

        var cards = new List<object>();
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
                status = "HOLD";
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
            cards.Add(new
            {
                r.CardId, r.OrderId, r.No, r.Total, r.KanbanCode, r.Name, r.PartId, r.PartA, r.PerBox, r.Fg, r.Ng,
                plannedStart = r.PlannedStart?.ToString("yyyy-MM-dd'T'HH:mm:ss"), status, zone, point, @operator = op,
                step = cur, dispatchTo = to2, close = to2 > st.Count, assignable, recall, dispatchPoint = to2 is int d && d <= st.Count ? st[d - 1].Point : null,
            });
        }

        var pts = new WorkstationService().Points();
        var names = c.Query<(string Code, string Name)>("SELECT ZoneCode, ZoneName FROM Master.ProductionZones WHERE Status = 'ACTIVE'").ToDictionary(x => x.Code, x => x.Name, StringComparer.OrdinalIgnoreCase);
        var zones = pts.Select(p => p.Zone).Union(names.Keys, StringComparer.OrdinalIgnoreCase).OrderBy(z => z).Select(z => new
        {
            code = z, name = names.GetValueOrDefault(z),
            points = pts.Where(p => string.Equals(p.Zone, z, StringComparison.OrdinalIgnoreCase)).Select(p => new { p.Code, p.Name, p.Kind }).ToList(),
        }).ToList();
        return new { date = from.ToString("yyyy-MM-dd"), today, can = new { assign = canAssign }, truncated = rows.Count >= BoardMax, zones, cards };
    }
}
