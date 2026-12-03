using System.Collections.Concurrent;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 📊 PRODUCTION › DASHBOARD (PLAN-production-floor.md S9 + PLAN-1205 T1) - read-only, real data from the หน้างาน tables (scripts 105 + 120 + 128)
//   efficiency % = RUN seconds / all logged seconds (RUN + BREAK + REPAIR + CHANGEOVER + IDLE) of the day · today adds the running mode up to now
//   shortcut: a point that is IDLE right now does not add its running idle segment (the หน้างาน screen adds it only when work is waiting), upgrade if both must match exactly
//   online point = open operator session (StationSessions, not older than WorkstationService.SessionHours) · a past date lists the points that had a session that day
//   facts = small pre-grouped rows (point x hour x kind/result x reason x order x operator) - the page filters every section with ONE predicate over them
//     WorkLogs seconds are split over the clock hours they cover (segment = CreatedAt - Seconds .. CreatedAt) in SQL, so a 2-hour repair lands in both hours
//   OEE / WHY math = MfgDashRules (unit-tested)
public sealed class MfgDashboardService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private static string Iso(DateTime? d) => d?.ToString("yyyy-MM-dd'T'HH:mm:ss");
    private static DateTime Max(DateTime a, DateTime b) => a > b ? a : b;
    private static readonly string[] Kinds = { "RUN", "BREAK", "REPAIR", "CHANGEOVER", "IDLE" };
    private static double Eff(Dictionary<string, long> m) { long t = m.Values.Sum(); return t == 0 ? 0 : Math.Round(100.0 * m.GetValueOrDefault("RUN") / t, 1); }

    // every open dashboard reloads on each "kanban" signal: answer repeats from memory for 1 s (past days 60 s) so N screens cost one query set
    // shortcut: per-process dictionary (one API instance under pm2), upgrade to IMemoryCache / distributed cache if the API is scaled out
    private static readonly ConcurrentDictionary<string, (DateTime At, object Value)> Cache = new();
    private static readonly SemaphoreSlim BuildGate = new(1, 1);
    private static bool _reasons;

    private sealed class PState
    {
        public string Code { get; set; }
        public string Mode { get; set; }
        public DateTime ModeSince { get; set; }
        public string Reason { get; set; }
        public string Grp { get; set; }
        public int? CardId { get; set; }
        public int? OrderId { get; set; }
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

    /// <summary>time fact: seconds of one kind at a point in one clock hour (g / r = OEE group / reason, o = order, op = operator name)</summary>
    public sealed class TimeFact
    {
        public string P { get; set; }
        public string Z { get; set; }
        public int H { get; set; }
        public string K { get; set; }
        public string G { get; set; }
        public string R { get; set; }
        public int O { get; set; }
        public string Op { get; set; }
        public long S { get; set; }
    }

    /// <summary>move fact: FG / NG pieces at a point in one clock hour (g / r = NG reason)</summary>
    public sealed class MoveFact
    {
        public string P { get; set; }
        public string Z { get; set; }
        public int H { get; set; }
        public string Res { get; set; }
        public string G { get; set; }
        public string R { get; set; }
        public int O { get; set; }
        public string Op { get; set; }
        public long N { get; set; }
    }

    private sealed class OrderRow
    {
        public int Id { get; set; }
        public string KanbanCode { get; set; }
        public string Name { get; set; }
        public string PartA { get; set; }
        public int? PartId { get; set; }
        public int Cards { get; set; }
        public int PerBox { get; set; }
        public DateTime? PlannedStart { get; set; }
        public DateTime CreatedAt { get; set; }
        public int CardsDone { get; set; }
        public int CardsRunning { get; set; }
        public int Steps { get; set; }
        public long Fg { get; set; }
        public long Ng { get; set; }
        public DateTime? FirstAt { get; set; }
        public DateTime? LastAt { get; set; }
    }

    private static bool HasReasons(SqlConnection c) => _reasons || (_reasons = c.ExecuteScalar<int>(
        "SELECT CASE WHEN OBJECT_ID(N'Kanban.ProblemReasons', N'U') IS NOT NULL AND COL_LENGTH(N'Kanban.WorkLogs', N'ReasonID') IS NOT NULL AND COL_LENGTH(N'Kanban.CardMoves', N'ReasonID') IS NOT NULL THEN 1 ELSE 0 END") == 1);

    public object Overview(DateTime day, string zone)
    {
        bool isToday = day.Date == DateTime.Today;
        string key = $"{day:yyyyMMdd}|{zone}";
        bool Fresh(out object v) { v = null; if (Cache.TryGetValue(key, out var hit) && (DateTime.Now - hit.At).TotalSeconds < (isToday ? 1 : 60)) v = hit.Value; return v != null; } // 1 s < the page's 1.5 s burst delay: a reload after a signal never gets an answer built before it
        if (Fresh(out var v)) return v;
        // single flight: every open screen reloads together after a "kanban" signal -> one Build, the others wait and take its result
        BuildGate.Wait();
        try
        {
            if (Fresh(out v)) return v;
            v = Build(day, zone);
            Cache[key] = (DateTime.Now, v);
            if (Cache.Count > 200) foreach (var k in Cache.Keys.Where(k => k != key).ToList()) Cache.TryRemove(k, out _);
            return v;
        }
        finally { BuildGate.Release(); }
    }

    private object Build(DateTime day, string zone)
    {
        using var c = Conn();
        var now = c.ExecuteScalar<DateTime>("SELECT GETDATE()");
        DateTime from = day.Date, to = from.AddDays(1);
        bool today = from == now.Date;
        var pts = new WorkstationService().Points();
        var zoneOf = pts.ToDictionary(p => p.Code, p => p.Zone, StringComparer.OrdinalIgnoreCase);
        string Z(string p) => p == null ? "-" : zoneOf.GetValueOrDefault(p) ?? "-";
        bool rs = HasReasons(c);
        string pr = rs ? "LEFT JOIN Kanban.ProblemReasons pr ON pr.ReasonID = x.ReasonID" : "";
        string g = rs ? "pr.GroupCode" : "CAST(NULL AS NVARCHAR(30))";

        // time facts: each log segment split over the clock hours it covers (CROSS APPLY 24 hour slots, keep the overlapping ones)
        var time = c.Query<TimeFact>($@"SELECT x.PointCode AS P, v.h AS H, x.Kind AS K, {g} AS G, {(rs ? "ISNULL(pr.Reason, x.Reason)" : "x.Reason")} AS R, x.OrderID AS O,
                    ISNULL(u.FullName, x.OperatorID) AS Op,
                    SUM(CAST(DATEDIFF(SECOND, CASE WHEN a.st > v.hs THEN a.st ELSE v.hs END, CASE WHEN x.CreatedAt < v.he THEN x.CreatedAt ELSE v.he END) AS BIGINT)) AS S
                FROM Kanban.WorkLogs x {pr}
                LEFT JOIN Nexus.Users u ON u.UserID = x.OperatorID
                CROSS APPLY (SELECT DATEADD(SECOND, -x.Seconds, x.CreatedAt) AS st) a
                CROSS APPLY (SELECT h.h, DATEADD(HOUR, h.h, @from) AS hs, DATEADD(HOUR, h.h + 1, @from) AS he
                             FROM (VALUES (0),(1),(2),(3),(4),(5),(6),(7),(8),(9),(10),(11),(12),(13),(14),(15),(16),(17),(18),(19),(20),(21),(22),(23)) h(h)) v
                WHERE x.PointCode IS NOT NULL AND x.Seconds > 0 AND x.CreatedAt >= @from AND x.CreatedAt < @to AND v.hs < x.CreatedAt AND v.he > a.st
                GROUP BY x.PointCode, v.h, x.Kind, {g}, {(rs ? "ISNULL(pr.Reason, x.Reason)" : "x.Reason")}, x.OrderID, ISNULL(u.FullName, x.OperatorID)", new { from, to }).ToList();

        var moves = c.Query<MoveFact>($@"SELECT x.PointCode AS P, DATEPART(HOUR, x.CreatedAt) AS H, x.Result AS Res, {g} AS G, {(rs ? "pr.Reason" : "CAST(NULL AS NVARCHAR(200))")} AS R,
                    x.OrderID AS O, ISNULL(u.FullName, x.OperatorID) AS Op, COUNT(1) AS N
                FROM Kanban.CardMoves x {pr}
                LEFT JOIN Nexus.Users u ON u.UserID = x.OperatorID
                WHERE x.CreatedAt >= @from AND x.CreatedAt < @to
                GROUP BY x.PointCode, DATEPART(HOUR, x.CreatedAt), x.Result, {g}, {(rs ? "pr.Reason" : "CAST(NULL AS NVARCHAR(200))")}, x.OrderID, ISNULL(u.FullName, x.OperatorID)", new { from, to }).ToList();

        var states = c.Query<PState>($@"SELECT s.PointCode AS Code, s.Mode, s.ModeSince, {(rs ? "ISNULL(pr.Reason, s.Reason)" : "s.Reason")} AS Reason, {(rs ? "pr.GroupCode" : "NULL")} AS Grp, s.CardID AS CardId, s.OrderID AS OrderId
                FROM Kanban.PointState s {(rs ? "LEFT JOIN Kanban.ProblemReasons pr ON pr.ReasonID = s.ReasonID" : "")}").ToDictionary(x => x.Code, StringComparer.OrdinalIgnoreCase);

        // online points (today: open session · past day: session started that day)
        var sessions = c.Query<(string Code, string Op, string Name, DateTime Login)>($@"SELECT s.PointCode, s.OperatorUserID, ISNULL(u.FullName, s.OperatorUserID), s.LoginAt
                FROM Kanban.StationSessions s LEFT JOIN Nexus.Users u ON u.UserID = s.OperatorUserID
                WHERE " + (today ? $"s.LogoutAt IS NULL AND s.LoginAt > DATEADD(HOUR, -{WorkstationService.SessionHours}, GETDATE())" : "s.LoginAt >= @from AND s.LoginAt < @to") + " ORDER BY s.SessionID", new { from, to })
            .GroupBy(s => s.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(x => x.Key, x => x.Last(), StringComparer.OrdinalIgnoreCase);

        // today: the running (non-IDLE) mode counts up to now, split over its hours like the logs
        if (today)
            foreach (var s in states.Values.Where(x => x.Mode != "IDLE"))
                foreach (var (h, secs) in MfgDashRules.SplitHours(Max(s.ModeSince, from), now, from))
                    time.Add(new TimeFact { P = s.Code, H = h, K = s.Mode, G = s.Grp, R = s.Reason, O = s.OrderId ?? 0, Op = sessions.GetValueOrDefault(s.Code).Name, S = secs });
        foreach (var t in time) t.Z = Z(t.P);
        foreach (var m in moves) m.Z = Z(m.P);

        var sec = new Dictionary<string, Dictionary<string, long>>(StringComparer.OrdinalIgnoreCase);
        foreach (var t in time) { if (!sec.TryGetValue(t.P, out var m)) sec[t.P] = m = new(); m[t.K] = m.GetValueOrDefault(t.K) + t.S; }
        long Pcs(string p, string res) => moves.Where(x => x.Res == res && string.Equals(x.P, p, StringComparison.OrdinalIgnoreCase)).Sum(x => x.N);
        long fg = moves.Where(m => m.Res == "FG").Sum(m => m.N), ng = moves.Where(m => m.Res == "NG").Sum(m => m.N);
        int cardsDone = c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.Cards WHERE Status = 'DONE' AND UpdatedAt >= @from AND UpdatedAt < @to", new { from, to });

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
                fg = Pcs(p.Code, "FG"), ng = Pcs(p.Code, "NG"),
                run = m.GetValueOrDefault("RUN"), total = m.Values.Sum(), eff = Eff(m),
            };
        }).OrderBy(x => x.zone).ThenBy(x => x.code).ToList();

        var byZone = sec.GroupBy(kv => Z(kv.Key), StringComparer.OrdinalIgnoreCase).Select(gz =>
        {
            var m = new Dictionary<string, long>();
            foreach (var d in gz) foreach (var (k, v) in d.Value) m[k] = m.GetValueOrDefault(k) + v;
            return new { zone = gz.Key, eff = Eff(m), run = m.GetValueOrDefault("RUN"), total = m.Values.Sum() };
        }).Where(x => x.total > 0 && x.zone != "-").OrderBy(x => x.zone).ToList();

        var split = Kinds.ToDictionary(k => k, k => sec.Values.Sum(m => m.GetValueOrDefault(k)));
        long all = split.Values.Sum();

        return new
        {
            date = from.ToString("yyyy-MM-dd"), today, serverNow = Iso(now), reasons = rs,
            kpi = new
            {
                pointsOnline = sessions.Keys.Count(k => zoneOf.ContainsKey(k)), pointsTotal = pts.Count, cardsDone, fg, ng,
                yield = fg + ng == 0 ? (double?)null : Math.Round(100.0 * fg / (fg + ng), 1),
                efficiency = all == 0 ? (double?)null : Math.Round(100.0 * split["RUN"] / all, 1),
            },
            zones = pts.Select(p => p.Zone).Distinct().OrderBy(z => z).ToList(),
            byZone,
            hours = Enumerable.Range(0, 24).Select(h => (int)moves.Where(m => m.Res == "FG" && m.H == h).Sum(m => m.N)).ToList(),
            split = new { run = split["RUN"], brk = split["BREAK"], repair = split["REPAIR"], changeover = split["CHANGEOVER"], idle = split["IDLE"] },
            points = online,
            oee = OeeBlock(time, moves),
            orders = Orders(c, now, from, to, today, time, moves),
            facts = new { time, moves },
        };
    }

    /// <summary>OEE per point, per zone and for the whole floor · performance uses each point's best demonstrated hourly rate (MfgDashRules.Oee)</summary>
    private static object OeeBlock(List<TimeFact> time, List<MoveFact> moves)
    {
        var rows = time.Where(t => t.P != null).GroupBy(t => t.P, StringComparer.OrdinalIgnoreCase).Select(gp =>
        {
            string p = gp.Key;
            long run = gp.Where(t => t.K == "RUN").Sum(t => t.S), planned = gp.Where(t => t.K != "BREAK").Sum(t => t.S);
            var mv = moves.Where(m => string.Equals(m.P, p, StringComparison.OrdinalIgnoreCase)).ToList();
            long fg = mv.Where(m => m.Res == "FG").Sum(m => m.N), ng = mv.Where(m => m.Res == "NG").Sum(m => m.N);
            var hourly = gp.Where(t => t.K == "RUN").GroupBy(t => t.H).Select(h => (h.Sum(t => t.S), mv.Where(m => m.H == h.Key).Sum(m => m.N)));
            double ideal = MfgDashRules.BestRate(hourly) * run;
            return (p, zone: gp.First().Z, run, planned, fg, ng, ideal);
        }).ToList();
        object Out(string key, IEnumerable<(string p, string zone, long run, long planned, long fg, long ng, double ideal)> xs)
        {
            var l = xs.ToList();
            var r = MfgDashRules.Oee(l.Sum(x => x.run), l.Sum(x => x.planned), l.Sum(x => x.fg), l.Sum(x => x.ng), l.Sum(x => x.ideal));
            return new { key, zone = l.FirstOrDefault().zone, a = r.Availability, p = r.Performance, q = r.Quality, oee = r.Oee, run = l.Sum(x => x.run), planned = l.Sum(x => x.planned) };
        }
        return new
        {
            all = Out("ALL", rows),
            zones = rows.Where(r => r.zone != "-").GroupBy(r => r.zone).OrderBy(x => x.Key).Select(x => Out(x.Key, x)).ToList(),
            points = rows.OrderBy(r => r.zone).ThenBy(r => r.p).Select(r => Out(r.p, new[] { r })).ToList(),
        };
    }

    /// <summary>Kanban orders worked that day (+ open orders planned up to today): ordered (cards x perBox) vs FG at the last step vs NG, with the WHY line</summary>
    private static List<object> Orders(SqlConnection c, DateTime now, DateTime from, DateTime to, bool today, List<TimeFact> time, List<MoveFact> moves)
    {
        // shortcut: ids go as one IN list (SQL caps parameters at 2100), fine for a day of orders; upgrade to a TVP if a day ever has thousands
        var ids = time.Select(t => t.O).Concat(moves.Select(m => m.O)).Where(i => i > 0).Distinct().Take(1500).ToArray();
        var rows = c.Query<OrderRow>(@"SELECT o.OrderID AS Id, k.KanbanCode, k.KanbanName AS Name, k.PartA, k.PartID AS PartId, o.Cards, o.PerBox, o.PlannedStart, o.CreatedAt,
                    ISNULL(cs.Done, 0) AS CardsDone, ISNULL(cs.Running, 0) AS CardsRunning, st.N AS Steps, ISNULL(pf.Fg, 0) AS Fg, ISNULL(px.Ng, 0) AS Ng,
                    (SELECT CreatedAt FROM Kanban.CardMoves WHERE MoveID = mm.FirstId) AS FirstAt, (SELECT CreatedAt FROM Kanban.CardMoves WHERE MoveID = mm.LastId) AS LastAt
                FROM Kanban.Orders o JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
                OUTER APPLY (SELECT SUM(CASE WHEN Status = 'DONE' THEN 1 ELSE 0 END) AS Done, SUM(CASE WHEN Status = 'RUNNING' THEN 1 ELSE 0 END) AS Running FROM Kanban.Cards WHERE OrderID = o.OrderID) cs
                OUTER APPLY (SELECT COUNT(1) AS N FROM Kanban.OrderSteps WHERE OrderID = o.OrderID) st
                OUTER APPLY (SELECT SUM(x.FgPcs) AS Fg FROM Kanban.Cards cd JOIN Kanban.CardStepPcs x ON x.CardID = cd.CardID WHERE cd.OrderID = o.OrderID AND x.StepSeq = st.N) pf
                OUTER APPLY (SELECT SUM(x.NgPcs) AS Ng
                             FROM Kanban.Cards cd JOIN Kanban.CardStepPcs x ON x.CardID = cd.CardID WHERE cd.OrderID = o.OrderID) px
                OUTER APPLY (SELECT MIN(MoveID) AS FirstId, MAX(MoveID) AS LastId FROM Kanban.CardMoves WHERE OrderID = o.OrderID) mm
                WHERE o.OrderID IN @ids
                   OR (@today = 1 AND o.CreatedAt < @to AND (o.PlannedStart IS NULL OR o.PlannedStart < @to)
                       AND EXISTS (SELECT 1 FROM Kanban.Cards q WHERE q.OrderID = o.OrderID AND q.Status <> 'DONE'))
                ORDER BY o.OrderID", new { ids, today = today ? 1 : 0, to }).ToList();
        return rows.Select(o =>
        {
            long ordered = (long)o.Cards * o.PerBox, remaining = Math.Max(0, ordered - o.Fg);
            bool done = o.Cards > 0 && o.CardsDone >= o.Cards;
            var loss = time.Where(t => t.O == o.Id && t.K != "RUN").Select(t => new MfgDashRules.LossItem(t.K, t.G, t.R, t.S));
            var ng = moves.Where(m => m.O == o.Id && m.Res == "NG").Select(m => new MfgDashRules.NgItem(m.G, m.R, m.N));
            return (object)new
            {
                id = o.Id, o.KanbanCode, o.Name, o.PartA, o.PartId, o.Cards, o.PerBox, ordered, fg = o.Fg, ng = o.Ng, remaining, o.CardsDone, o.CardsRunning,
                status = done ? "DONE" : o.CardsRunning > 0 || o.FirstAt != null ? "RUNNING" : "WAIT",
                plannedStart = Iso(o.PlannedStart), firstAt = Iso(o.FirstAt), lastAt = Iso(o.LastAt),
                why = MfgDashRules.Why(now, o.PlannedStart, o.FirstAt, done, remaining, loss, ng),
            };
        }).ToList();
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
