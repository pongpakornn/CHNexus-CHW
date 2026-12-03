using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 📊 PRODUCTION › DASHBOARD (PLAN-production-floor.md S9) - read-only, real data from the หน้างาน tables (scripts 105 + 120)
//   efficiency % = RUN seconds / all logged seconds (RUN + BREAK + REPAIR + CHANGEOVER + IDLE) of the day · today adds the running mode up to now
//   shortcut: a point that is IDLE right now does not add its running idle segment (the หน้างาน screen adds it only when work is waiting), upgrade if both must match exactly
//   online point = open operator session (StationSessions, not older than WorkstationService.SessionHours) · a past date lists the points that had a session that day
public sealed class MfgDashboardService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private static string Iso(DateTime? d) => d?.ToString("yyyy-MM-dd'T'HH:mm:ss");
    private static DateTime Max(DateTime a, DateTime b) => a > b ? a : b;
    private static readonly string[] Kinds = { "RUN", "BREAK", "REPAIR", "CHANGEOVER", "IDLE" };
    private static double Eff(Dictionary<string, long> m) { long t = m.Values.Sum(); return t == 0 ? 0 : Math.Round(100.0 * m.GetValueOrDefault("RUN") / t, 1); }

    private sealed class PState
    {
        public string Code { get; set; }
        public string Mode { get; set; }
        public DateTime ModeSince { get; set; }
        public string Reason { get; set; }
        public int? CardId { get; set; }
    }

    private sealed record Op(string UserId, string Name, string Position, DateTime Since);

    private sealed class CardInfo
    {
        public int CardId { get; set; }
        public string KanbanCode { get; set; }
        public string PartA { get; set; }
        public string Name { get; set; }
        public int PerBox { get; set; }
        public int No { get; set; }
        public int Total { get; set; }
        public int Fg { get; set; }
        public int Ng { get; set; }
    }

    public object Overview(DateTime day, string zone)
    {
        using var c = Conn();
        var now = c.ExecuteScalar<DateTime>("SELECT GETDATE()");
        DateTime from = day.Date, to = from.AddDays(1);
        bool today = from == now.Date;
        var pts = new WorkstationService().Points();
        var zoneOf = pts.ToDictionary(p => p.Code, p => p.Zone, StringComparer.OrdinalIgnoreCase);

        // seconds per point + kind (logged) · the running mode counts up to now
        var sec = new Dictionary<string, Dictionary<string, long>>(StringComparer.OrdinalIgnoreCase);
        void Add(string p, string k, long s) { if (!sec.TryGetValue(p, out var m)) sec[p] = m = new(); m[k] = m.GetValueOrDefault(k) + s; }
        foreach (var (p, k, s) in c.Query<(string, string, long)>(@"SELECT PointCode, Kind, SUM(CAST(Seconds AS BIGINT)) FROM Kanban.WorkLogs
                WHERE PointCode IS NOT NULL AND CreatedAt >= @from AND CreatedAt < @to GROUP BY PointCode, Kind", new { from, to })) Add(p, k, s);
        var states = c.Query<PState>("SELECT PointCode AS Code, Mode, ModeSince, Reason, CardID AS CardId FROM Kanban.PointState").ToDictionary(x => x.Code, StringComparer.OrdinalIgnoreCase);
        if (today)
            foreach (var s in states.Values.Where(x => x.Mode != "IDLE"))
                Add(s.Code, s.Mode, (long)Math.Max(0, (now - Max(s.ModeSince, from)).TotalSeconds));

        var moves = c.Query<(string Code, string Result, int N)>("SELECT PointCode, Result, COUNT(1) FROM Kanban.CardMoves WHERE CreatedAt >= @from AND CreatedAt < @to GROUP BY PointCode, Result", new { from, to }).ToList();
        int fg = moves.Where(m => m.Result == "FG").Sum(m => m.N), ng = moves.Where(m => m.Result == "NG").Sum(m => m.N);
        int cardsDone = c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.Cards WHERE Status = 'DONE' AND UpdatedAt >= @from AND UpdatedAt < @to", new { from, to });
        var hours = c.Query<(int H, int N)>("SELECT DATEPART(HOUR, CreatedAt), COUNT(1) FROM Kanban.CardMoves WHERE Result = 'FG' AND CreatedAt >= @from AND CreatedAt < @to GROUP BY DATEPART(HOUR, CreatedAt)", new { from, to })
                     .ToDictionary(x => x.H, x => x.N);

        // online points (today: open session · past day: session started that day)
        var sessions = c.Query<(string Code, string Op, string Name, DateTime Login)>($@"SELECT s.PointCode, s.OperatorUserID, ISNULL(u.FullName, s.OperatorUserID), s.LoginAt
                FROM Kanban.StationSessions s LEFT JOIN Nexus.Users u ON u.UserID = s.OperatorUserID
                WHERE " + (today ? $"s.LogoutAt IS NULL AND s.LoginAt > DATEADD(HOUR, -{WorkstationService.SessionHours}, GETDATE())" : "s.LoginAt >= @from AND s.LoginAt < @to") + " ORDER BY s.SessionID", new { from, to })
            .GroupBy(s => s.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.Last(), StringComparer.OrdinalIgnoreCase);

        var cardIds = sessions.Keys.Select(k => states.GetValueOrDefault(k)?.CardId).Where(i => i != null).Select(i => i!.Value).Distinct().ToArray();
        var cardOf = cardIds.Length == 0 ? new Dictionary<int, CardInfo>()
            : c.Query<CardInfo>(@"SELECT cd.CardID AS CardId, k.KanbanCode, k.PartA, k.KanbanName AS Name, o.PerBox, cd.Seq AS No, o.Cards AS Total, ISNULL(x.FgPcs, 0) AS Fg, ISNULL(x.NgPcs, 0) AS Ng
                FROM Kanban.Cards cd JOIN Kanban.Orders o ON o.OrderID = cd.OrderID JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
                LEFT JOIN Kanban.CardStepPcs x ON x.CardID = cd.CardID AND x.StepSeq = cd.StepIndex + 1 WHERE cd.CardID IN @cardIds", new { cardIds }).ToDictionary(x => x.CardId);

        var online = pts.Where(p => sessions.ContainsKey(p.Code) && (string.IsNullOrEmpty(zone) || string.Equals(p.Zone, zone, StringComparison.OrdinalIgnoreCase))).Select(p =>
        {
            var s = sessions[p.Code];
            var st = states.GetValueOrDefault(p.Code);
            var m = sec.GetValueOrDefault(p.Code) ?? new();
            var card = today && st?.CardId is int id ? cardOf.GetValueOrDefault(id) : null;
            return new
            {
                code = p.Code, name = p.Name, zone = p.Zone, kind = p.Kind,
                @operator = new { userId = s.Op, name = s.Name }, loginAt = Iso(s.Login),
                mode = today ? st?.Mode ?? "IDLE" : null, since = today ? Iso(Max(st?.ModeSince ?? now, from)) : null, reason = today ? st?.Reason : null,
                card = card == null ? null : new { card.KanbanCode, card.PartA, card.Name, card.No, card.Total, card.PerBox, card.Fg, card.Ng },
                fg = moves.Where(x => string.Equals(x.Code, p.Code, StringComparison.OrdinalIgnoreCase) && x.Result == "FG").Sum(x => x.N),
                ng = moves.Where(x => string.Equals(x.Code, p.Code, StringComparison.OrdinalIgnoreCase) && x.Result == "NG").Sum(x => x.N),
                run = m.GetValueOrDefault("RUN"), total = m.Values.Sum(), eff = Eff(m),
            };
        }).OrderBy(x => x.zone).ThenBy(x => x.code).ToList();

        var byZone = sec.GroupBy(kv => zoneOf.GetValueOrDefault(kv.Key) ?? "-", StringComparer.OrdinalIgnoreCase).Select(g =>
        {
            var m = new Dictionary<string, long>();
            foreach (var d in g) foreach (var (k, v) in d.Value) m[k] = m.GetValueOrDefault(k) + v;
            return new { zone = g.Key, eff = Eff(m), run = m.GetValueOrDefault("RUN"), total = m.Values.Sum() };
        }).Where(x => x.total > 0 && x.zone != "-").OrderBy(x => x.zone).ToList();

        var split = Kinds.ToDictionary(k => k, k => sec.Values.Sum(m => m.GetValueOrDefault(k)));
        long all = split.Values.Sum();
        return new
        {
            date = from.ToString("yyyy-MM-dd"), today, serverNow = Iso(now),
            kpi = new
            {
                pointsOnline = sessions.Keys.Count(k => zoneOf.ContainsKey(k)), pointsTotal = pts.Count, cardsDone, fg, ng,
                yield = fg + ng == 0 ? (double?)null : Math.Round(100.0 * fg / (fg + ng), 1),
                efficiency = all == 0 ? (double?)null : Math.Round(100.0 * split["RUN"] / all, 1),
            },
            zones = pts.Select(p => p.Zone).Distinct().OrderBy(z => z).ToList(),
            byZone,
            hours = Enumerable.Range(0, 24).Select(h => hours.GetValueOrDefault(h)).ToList(),
            split = new { run = split["RUN"], brk = split["BREAK"], repair = split["REPAIR"], changeover = split["CHANGEOVER"], idle = split["IDLE"] },
            points = online,
        };
    }

    /// <summary>read-only live view of one point (same detail as the หน้างาน right panel) + the operator + today's logs</summary>
    public object Point(string code)
    {
        var ws = new WorkstationService();
        var p = ws.Point(code);
        if (p == null) return null;
        using var c = Conn();
        var op = c.QueryFirstOrDefault<Op>($@"SELECT TOP 1 s.OperatorUserID AS UserId, ISNULL(u.FullName, s.OperatorUserID) AS Name, u.Position, s.LoginAt AS Since
                FROM Kanban.StationSessions s LEFT JOIN Nexus.Users u ON u.UserID = s.OperatorUserID
                WHERE s.PointCode = @code AND s.LogoutAt IS NULL AND s.LoginAt > DATEADD(HOUR, -{WorkstationService.SessionHours}, GETDATE()) ORDER BY s.SessionID DESC", new { code = p.Code });
        var logs = c.Query($@"SELECT TOP 40 l.LogID AS id, l.Kind AS kind, l.Seconds AS seconds, l.Reason AS reason, l.CreatedAt AS at, k.KanbanCode AS kanbanCode, cd.Seq AS no,
                    ISNULL(u.FullName, l.OperatorID) AS operatorName
                FROM Kanban.WorkLogs l
                JOIN Kanban.Orders o ON o.OrderID = l.OrderID JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
                LEFT JOIN Kanban.Cards cd ON cd.CardID = l.CardID LEFT JOIN Nexus.Users u ON u.UserID = l.OperatorID
                WHERE l.PointCode = @code AND l.CreatedAt >= CAST(GETDATE() AS DATE) ORDER BY l.LogID DESC", new { code = p.Code }).ToList();
        return new
        {
            detail = ws.Detail(p),
            @operator = op == null ? null : new { userId = op.UserId, name = op.Name, position = op.Position, since = Iso(op.Since) },
            logs,
        };
    }
}
