using System.Globalization;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Models;

namespace Nexus.Services;

// CIMS > STOCK INTELLIGENCE (read-only): part health / Min performance / movement / optimization (contract: PLAN-stock-intel.md section 6)
public sealed record StockIntelFilter(DateTime From, DateTime To, int[] StockIds, string Customer, string Q)
{
    public string Key => string.Join('\u001f', "stock-intel", From.ToString("yyyyMMdd"), To.ToString("yyyyMMdd"), string.Join(',', StockIds.OrderBy(x => x)), Customer, Q);
}

public sealed class StockIntelService
{
    private sealed class PartDb
    {
        public int StkId { get; set; }
        public string StockCode { get; set; }
        public int PartID { get; set; }
        public string PartCode { get; set; }
        public string PartA { get; set; }
        public string PartNo { get; set; }
        public string PartB { get; set; }
        public string PartName { get; set; }
        public string Customer { get; set; }
        public string ImageFileName { get; set; }
        public string StockStatus { get; set; }
        public string Basis { get; set; }
        public decimal? PackSize { get; set; }
        public decimal? Min { get; set; }
        public decimal? Max { get; set; }
        public decimal? QtyStkb { get; set; }
        public decimal? StockBox { get; set; }
    }
    private sealed record Mv(int StockID, int PartID, DateTime Day, decimal InQty, decimal OutQty, int InN, int OutN)
    {
        public string Mon => Day.ToString("yyyy-MM", CultureInfo.InvariantCulture);
    }
    private sealed record Heat(int StockID, int PartID, int Dow, int Hour, int N);
    private sealed record Sus(DateTime At, string StockCode, string PartCode, string PartName, string Type, decimal Qty, string By);
    private sealed record Watch(int WatchID, int StockID, int PartID, DateTime BelowSince, DateTime? ResolvedAt, string Reason);

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private static string Url(string f) => string.IsNullOrWhiteSpace(f) ? null : $"/api/images/file?name={Uri.EscapeDataString(f)}";
    private static string Iso(DateTime d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    public static (DateTime From, DateTime To) Range(string from, string to)
    {
        var today = DateTime.Today;
        DateTime t = DateTime.TryParseExact(to, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var td) ? td.Date : today;
        DateTime f = DateTime.TryParseExact(from, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var fd) ? fd.Date : new DateTime(today.Year, today.Month, 1).AddMonths(-2);
        if (f > t) (f, t) = (t, f);
        if ((t - f).TotalDays > 800) f = t.AddDays(-800);
        return (f, t);
    }

    public sealed class PartRow
    {
        public string Key { get; set; }
        public int StkId { get; set; }
        public string StockCode { get; set; }
        public int PartId { get; set; }
        public string PartCode { get; set; }
        public string PartA { get; set; }
        public string PartNo { get; set; }
        public string PartB { get; set; }
        public string PartName { get; set; }
        public string Customer { get; set; }
        public string ImageUrl { get; set; }
        public decimal Qty { get; set; }
        public decimal Min { get; set; }
        public decimal Max { get; set; }
        public decimal Box { get; set; }
        public string Status { get; set; }
        public decimal InQty { get; set; }
        public decimal OutQty { get; set; }
        public DateTime? LastMoveAt { get; set; }
        public int? DaysIdle { get; set; }
        public decimal AvgDailyOut { get; set; }
        public decimal? CoverageDays { get; set; }
        public string Move { get; set; }
        public int MinIncidents { get; set; }
        public double? MinOpenDays { get; set; }
        public string LastReason { get; set; }
        public string LastReasonBase { get; set; }
        public double? MinMaxDays { get; set; }
        public int MinRecovered { get; set; }
        public decimal ExcessQty { get; set; }
        public decimal ReorderQty { get; set; }
        public string Suggestion { get; set; }
    }

    public sealed class Result
    {
        public string Time { get; set; }
        public object Range { get; set; }
        public List<object> Stocks { get; set; }
        public List<string> Customers { get; set; }
        public string DataSince { get; set; }
        public List<PartRow> Rows { get; set; }
        public object Min { get; set; }
        public object Movement { get; set; }
        public object Suspect { get; set; }
    }

    // stocks = stocks the user may see (shared stocks already removed); f.StockIds is limited to them by the controller
    public Result Get(StockIntelFilter f, IReadOnlyList<StockModel> stocks)
    {
        var now = DateTime.Now;
        var ids = stocks.Where(s => f.StockIds.Contains(s.StkId)).ToList();
        var idArr = ids.Select(s => s.StkId).ToArray();
        DateTime to1 = f.To.AddDays(1);
        int days = Math.Max(1, (int)(f.To - f.From).TotalDays + 1);

        List<PartDb> parts; List<Mv> mv; List<Heat> heat; List<Sus> sus; Dictionary<(int, int), DateTime> last; DateTime? since; List<Watch> watches; List<string> reasons;
        Dictionary<int, DateTime> stockSince;
        using (var c = Conn())
        {
            c.Open();
            parts = c.Query<PartDb>(@"
                SELECT v.StkId, st.StockCode, v.PartID, v.PartCode, v.PartA, pt.PartB, v.PartNo, v.PartName, v.Customer, v.ImageFileName, v.StockStatus, v.PackSize,
                       v.[Min], v.[Max], v.QtyStkb, v.StockBox, st.MaxMinBasis AS Basis
                FROM Nexus.vw_StockMonitoring v WITH (NOLOCK) JOIN Nexus.Stocks st WITH (NOLOCK) ON st.StockID = v.StkId
                LEFT JOIN Nexus.Parts pt WITH (NOLOCK) ON pt.PartID = v.PartID
                WHERE v.StkId IN @idArr", new { idArr }).ToList();
            mv = c.Query<Mv>(@"
                SELECT StockID, PartID, CONVERT(date, TransactionDate) AS Day,
                       SUM(CASE WHEN TransactionType = 'IN' THEN Quantity ELSE 0 END) AS InQty,
                       SUM(CASE WHEN TransactionType = 'OUT' THEN Quantity ELSE 0 END) AS OutQty,
                       SUM(CASE WHEN TransactionType = 'IN' THEN 1 ELSE 0 END) AS InN, SUM(CASE WHEN TransactionType = 'OUT' THEN 1 ELSE 0 END) AS OutN
                FROM Nexus.ScanTransactions WITH (NOLOCK)
                WHERE ISNULL(IsCancelled, 0) = 0 AND TransactionType IN ('IN', 'OUT') AND StockID IN @idArr AND TransactionDate >= @from AND TransactionDate < @to1 AND Quantity < @sus
                GROUP BY StockID, PartID, CONVERT(date, TransactionDate)", new { idArr, from = f.From, to1, sus = StockIntelRules.SuspectQty }).ToList();
            // scan activity: weekday (0 = Monday, DATEFIRST-proof) x hour
            heat = c.Query<Heat>(@"
                SELECT StockID, PartID, DATEDIFF(day, '19000101', TransactionDate) % 7 AS Dow, DATEPART(hour, TransactionDate) AS Hour, COUNT(*) AS N
                FROM Nexus.ScanTransactions WITH (NOLOCK)
                WHERE ISNULL(IsCancelled, 0) = 0 AND TransactionType IN ('IN', 'OUT') AND StockID IN @idArr AND TransactionDate >= @from AND TransactionDate < @to1 AND Quantity < @sus
                GROUP BY StockID, PartID, DATEDIFF(day, '19000101', TransactionDate) % 7, DATEPART(hour, TransactionDate)", new { idArr, from = f.From, to1, sus = StockIntelRules.SuspectQty }).ToList();
            sus = c.Query<Sus>(@"
                SELECT TOP 50 t.TransactionDate AS At, st.StockCode, ISNULL(NULLIF(p.PartCode, ''), p.PartA) AS PartCode, p.Description AS PartName, t.TransactionType AS Type, t.Quantity AS Qty,
                       ISNULL(NULLIF(u.FullName, ''), t.UserID) AS [By]
                FROM Nexus.ScanTransactions t WITH (NOLOCK)
                JOIN Nexus.Stocks st WITH (NOLOCK) ON st.StockID = t.StockID
                LEFT JOIN Nexus.Parts p WITH (NOLOCK) ON p.PartID = t.PartID
                LEFT JOIN Nexus.Users u WITH (NOLOCK) ON u.UserID = t.UserID
                WHERE ISNULL(t.IsCancelled, 0) = 0 AND t.StockID IN @idArr AND t.TransactionDate >= @from AND t.TransactionDate < @to1 AND t.Quantity >= @sus
                ORDER BY t.TransactionDate DESC", new { idArr, from = f.From, to1, sus = StockIntelRules.SuspectQty }).ToList();
            last = c.Query<(int StockID, int PartID, DateTime At)>(@"
                SELECT StockID, PartID, MAX(TransactionDate) FROM Nexus.ScanTransactions WITH (NOLOCK)
                WHERE ISNULL(IsCancelled, 0) = 0 AND StockID IN @idArr GROUP BY StockID, PartID", new { idArr }).ToDictionary(x => (x.StockID, x.PartID), x => x.At);
            since = c.ExecuteScalar<DateTime?>("SELECT MIN(TransactionDate) FROM Nexus.ScanTransactions WITH (NOLOCK) WHERE ISNULL(IsCancelled, 0) = 0");
            stockSince = c.Query<(int StockID, DateTime At)>("SELECT StockID, MIN(TransactionDate) FROM Nexus.ScanTransactions WITH (NOLOCK) WHERE ISNULL(IsCancelled, 0) = 0 AND StockID IN @idArr GROUP BY StockID", new { idArr })
                .ToDictionary(x => x.StockID, x => x.At);
            watches = c.Query<Watch>(@"
                SELECT w.WatchID, w.StockID, w.PartID, w.BelowSince, w.ResolvedAt,
                       (SELECT TOP 1 r.Reason FROM Nexus.MinReports r WITH (NOLOCK) WHERE r.WatchID = w.WatchID ORDER BY r.ReportedAt DESC) AS Reason
                FROM Nexus.MinWatch w WITH (NOLOCK)
                WHERE w.StockID IN @idArr AND ISNULL(w.Source, '') <> 'TEST' AND w.BelowSince >= @from AND w.BelowSince < @to1", new { idArr, from = f.From, to1 }).ToList();
            reasons = c.Query<string>("SELECT ReasonText FROM Nexus.MinReportReasons WITH (NOLOCK)").ToList();
        }

        // per-stock OUT totals decide FAST / NON / NO_DATA
        var outBy = mv.GroupBy(m => (m.StockID, m.PartID)).ToDictionary(g => g.Key, g => (In: g.Sum(x => x.InQty), Out: g.Sum(x => x.OutQty)));
        var fastByStock = parts.GroupBy(p => p.StkId).ToDictionary(g => g.Key, g =>
            StockIntelRules.FastSet(g.Select(p => (p.PartID, outBy.TryGetValue((p.StkId, p.PartID), out var o) ? o.Out : 0m))));
        var hasOut = mv.GroupBy(m => m.StockID).ToDictionary(g => g.Key, g => g.Sum(x => x.OutQty) > 0);
        var wByPart = watches.ToLookup(w => (w.StockID, w.PartID));

        var all = new List<PartRow>(parts.Count);
        foreach (var p in parts)
        {
            bool unitBox = p.Basis is "BOX" or "COIL";
            decimal qty = (unitBox ? p.StockBox : p.QtyStkb) ?? 0, min = p.Min ?? 0, max = p.Max ?? 0, box = p.PackSize ?? 0;
            string status = StockIntelRules.Status(p.StockStatus, qty, min);
            outBy.TryGetValue((p.StkId, p.PartID), out var o);
            bool hasLast = last.TryGetValue((p.StkId, p.PartID), out var lm);
            int? idle = hasLast ? Math.Max(0, (int)(now - lm).TotalDays) : null;
            string move = StockIntelRules.Move(o.Out, fastByStock[p.StkId].Contains(p.PartID), hasOut.GetValueOrDefault(p.StkId));
            decimal avg = Math.Round(o.Out / days, 3);
            var ws = wByPart[(p.StkId, p.PartID)].ToList();
            var open = ws.Where(w => w.ResolvedAt == null).OrderBy(w => w.BelowSince).FirstOrDefault();
            decimal excess = status == "OVER" ? Math.Max(qty - max, 0) : 0;
            var lastReason = ws.Where(w => w.Reason != null).OrderByDescending(w => w.BelowSince).Select(w => w.Reason).FirstOrDefault();
            decimal reorder = status is "LOW" or "CRITICAL" ? StockIntelRules.Reorder(qty, min, max, unitBox ? 0 : box) : 0;
            all.Add(new PartRow
            {
                Key = $"{p.StkId}-{p.PartID}", StkId = p.StkId, StockCode = p.StockCode, PartId = p.PartID, PartCode = p.PartCode, PartA = p.PartA, PartB = p.PartB, PartNo = p.PartNo,
                PartName = p.PartName, Customer = p.Customer, ImageUrl = Url(p.ImageFileName), Qty = qty, Min = min, Max = max, Box = box, Status = status,
                InQty = o.In, OutQty = o.Out, LastMoveAt = hasLast ? lm : null, DaysIdle = idle, AvgDailyOut = avg,
                // coverage uses pieces (scan qty is pieces) even for BOX stocks
                CoverageDays = avg > 0 ? Math.Round((p.QtyStkb ?? 0) / avg, 1) : null, Move = move,
                MinIncidents = ws.Count, MinOpenDays = open == null ? null : Math.Round((now - open.BelowSince).TotalDays, 1),
                LastReason = lastReason, LastReasonBase = lastReason == null ? null : StockIntelRules.BaseReason(lastReason, reasons),
                MinMaxDays = ws.Count == 0 ? null : Math.Round(ws.Max(w => ((w.ResolvedAt ?? now) - w.BelowSince).TotalDays), 1),
                MinRecovered = ws.Count(w => w.ResolvedAt != null),
                ExcessQty = excess, ReorderQty = reorder,
                Suggestion = StockIntelRules.Suggestion(status, move, qty, excess, reorder, ws.Count, idle)
            });
        }

        var customers = all.Select(r => r.Customer).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().OrderBy(x => x).ToList();
        var words = (f.Q ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var rows = all.Where(r =>
            (string.IsNullOrEmpty(f.Customer) || string.Equals(r.Customer, f.Customer, StringComparison.OrdinalIgnoreCase)) &&
            words.All(w => new[] { r.PartCode, r.PartA, r.PartB, r.PartNo, r.PartName, r.StockCode, r.Customer }.Any(t => t != null && t.Contains(w, StringComparison.OrdinalIgnoreCase)))).ToList();
        var keys = rows.Select(r => (r.StkId, r.PartId)).ToHashSet();
        bool narrowed = rows.Count != all.Count;

        var stockInfo = ids.Select(s =>
        {
            var sp = all.Where(r => r.StkId == s.StkId).ToList();
            var sm = mv.Where(m => m.StockID == s.StkId).ToList();
            bool hasMm = sp.Any(r => r.Min > 0);
            decimal outS = sm.Sum(m => m.OutQty);
            return (object)new
            {
                stkId = s.StkId, code = s.Code, name = s.Name, hasMinMax = hasMm, parts = sp.Count,
                scanSince = stockSince.TryGetValue(s.StkId, out var ss) ? Iso(ss) : null,
                inScans = sm.Sum(m => m.InN), outScans = sm.Sum(m => m.OutN),   // scan counts, not qty
                coverage = !hasMm ? "NO_MINMAX" : sm.Count == 0 ? "NO_SCANS" : outS <= 0 ? "NO_OUT_SCANS" : "OK"
            };
        }).ToList();

        var wf = watches.Where(w => !narrowed || keys.Contains((w.StockID, w.PartID))).ToList();
        var rec = wf.Where(w => w.ResolvedAt != null).ToList();
        var minObj = new
        {
            total = wf.Count,
            ge3Days = wf.Count(w => ((w.ResolvedAt ?? now) - w.BelowSince).TotalDays >= 3),
            repeatedParts = wf.GroupBy(w => (w.StockID, w.PartID)).Count(g => g.Count() > 1),
            recovered = rec.Count, open = wf.Count - rec.Count,
            avgRecoveryHours = rec.Count == 0 ? (double?)null : Math.Round(rec.Average(w => (w.ResolvedAt.Value - w.BelowSince).TotalHours), 1),
            monthly = wf.GroupBy(w => w.BelowSince.ToString("yyyy-MM", CultureInfo.InvariantCulture)).OrderBy(g => g.Key)
                        .Select(g => new { month = g.Key, incidents = g.Count(), recovered = g.Count(w => w.ResolvedAt != null) }).ToList(),
            // per day: new incidents (BelowSince) and recoveries (ResolvedAt) inside the range
            daily = wf.Select(w => (Day: w.BelowSince.Date, Inc: 1, Rec: 0))
                      .Concat(rec.Where(w => w.ResolvedAt.Value.Date <= f.To).Select(w => (Day: w.ResolvedAt.Value.Date, Inc: 0, Rec: 1)))
                      .GroupBy(x => x.Day).OrderBy(g => g.Key)
                      .Select(g => new { day = Iso(g.Key), incidents = g.Sum(x => x.Inc), recovered = g.Sum(x => x.Rec) }).ToList(),
            reasons = wf.Where(w => !string.IsNullOrWhiteSpace(w.Reason)).GroupBy(w => StockIntelRules.BaseReason(w.Reason, reasons))
                        .Select(g => new { reason = g.Key, count = g.Count() }).OrderByDescending(x => x.count).ToList()
        };
        var mvf = mv.Where(m => !narrowed || keys.Contains((m.StockID, m.PartID))).ToList();
        var movObj = new
        {
            monthly = mvf.GroupBy(m => m.Mon).OrderBy(g => g.Key)
                        .Select(g => new { month = g.Key, inQty = g.Sum(x => x.InQty), outQty = g.Sum(x => x.OutQty) }).ToList(),
            daily = mvf.GroupBy(m => m.Day).OrderBy(g => g.Key)
                        .Select(g => new { day = Iso(g.Key), inQty = g.Sum(x => x.InQty), outQty = g.Sum(x => x.OutQty), scans = g.Sum(x => x.InN + x.OutN) }).ToList(),
            heat = heat.Where(h => !narrowed || keys.Contains((h.StockID, h.PartID))).GroupBy(h => (h.Dow, h.Hour))
                        .Select(g => new { dow = g.Key.Dow, hour = g.Key.Hour, n = g.Sum(x => x.N) }).ToList()
        };
        var susObj = new
        {
            minQty = StockIntelRules.SuspectQty,
            rows = sus.Select(x => new { at = x.At, stockCode = x.StockCode, partCode = x.PartCode, partName = x.PartName, type = x.Type, qty = x.Qty, by = x.By }).ToList()
        };

        return new Result
        {
            Time = now.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
            Range = new { from = Iso(f.From), to = Iso(f.To), days },
            Stocks = stockInfo, Customers = customers, DataSince = since.HasValue ? Iso(since.Value) : null,
            Rows = rows, Min = minObj, Movement = movObj, Suspect = susObj
        };
    }

    public object Part(StockIntelFilter f, IReadOnlyList<StockModel> stocks, int stkId, int partId)
    {
        var row = Get(f with { StockIds = new[] { stkId }, Customer = null, Q = null }, stocks).Rows.FirstOrDefault(r => r.PartId == partId);
        if (row == null) return null;
        using var c = Conn();
        c.Open();
        var moves = c.Query<(DateTime At, string Type, decimal Qty, decimal? Balance, string By)>(@"
            SELECT TOP 50 t.TransactionDate, t.TransactionType, t.Quantity, t.BalanceAfter, ISNULL(NULLIF(u.FullName, ''), t.UserID)
            FROM Nexus.ScanTransactions t WITH (NOLOCK) LEFT JOIN Nexus.Users u WITH (NOLOCK) ON u.UserID = t.UserID
            WHERE ISNULL(t.IsCancelled, 0) = 0 AND t.StockID = @stkId AND t.PartID = @partId ORDER BY t.TransactionDate DESC, t.TransactionID DESC", new { stkId, partId })
            .Select(m => new { at = m.At, type = m.Type, qty = m.Qty, balance = m.Balance, by = m.By, suspect = StockIntelRules.Suspect(m.Qty) }).ToList();
        var hist = c.Query<(DateTime BelowSince, DateTime? ResolvedAt, string Reason)>(@"
            SELECT TOP 50 w.BelowSince, w.ResolvedAt, (SELECT TOP 1 r.Reason FROM Nexus.MinReports r WITH (NOLOCK) WHERE r.WatchID = w.WatchID ORDER BY r.ReportedAt DESC)
            FROM Nexus.MinWatch w WITH (NOLOCK) WHERE w.StockID = @stkId AND w.PartID = @partId AND ISNULL(w.Source, '') <> 'TEST' ORDER BY w.BelowSince DESC", new { stkId, partId })
            .Select(h => new { belowSince = h.BelowSince, resolvedAt = h.ResolvedAt, days = Math.Round(((h.ResolvedAt ?? DateTime.Now) - h.BelowSince).TotalDays, 1), reason = h.Reason }).ToList();
        return new { row, moves, minHistory = hist };
    }

    // rows of one tab/bucket (bucket empty / ALL = everything the tab shows)
    public static IEnumerable<PartRow> Pick(IEnumerable<PartRow> rows, string tab, string bucket)
    {
        string b = (bucket ?? "").Trim().ToUpperInvariant();
        bool all = b is "" or "ALL";
        return (tab ?? "").ToLowerInvariant() switch
        {
            "health" => rows.Where(r => all || r.Status == b),
            "min" => rows.Where(r => b switch
            {
                "GE3" => r.MinMaxDays >= 3,
                "REPEATED" => r.MinIncidents >= 2,
                "RECOVERED" => r.MinRecovered > 0,
                "OPEN" => r.MinOpenDays != null,
                _ => r.MinIncidents > 0
            }),
            "movement" => rows.Where(r => b switch { "IN" => r.InQty > 0, "OUT" => r.OutQty > 0, _ => all || r.Move == b }),
            "optimization" => rows.Where(r => b switch
            {
                "OVER" => r.Status == "OVER",
                "REORDER" => r.ReorderQty > 0,
                "NO_CONFIG" => r.Status == "NO_CONFIG",
                "SUGGEST" => r.Suggestion != null,
                "EXCESS" => r.ExcessQty > 0,
                _ => true
            }),
            _ => rows
        };
    }

    public static byte[] Export(IEnumerable<PartRow> rows)
    {
        static string StatusLabel(string s) => s switch { "LOW" => "AT MIN", "CRITICAL" => "UNDER MIN", "OVER" => "OVER MAX", "NO_CONFIG" => "NO CONFIG", _ => s };
        string[] head = { "STOCK", "PART CODE", "PART A", "PART NO", "PART NAME", "CUSTOMER", "QTY", "MIN", "MAX", "BOX", "STATUS", "IN", "OUT", "LAST MOVE", "DAYS IDLE",
                          "AVG DAILY OUT", "COVERAGE DAYS", "MOVE", "MIN INCIDENTS", "OPEN DAYS", "LAST REASON", "EXCESS", "REORDER", "SUGGESTION" };
        using var wb = new ClosedXML.Excel.XLWorkbook();
        var ws = wb.AddWorksheet("STOCK INTELLIGENCE");
        for (int i = 0; i < head.Length; i++) ws.Cell(1, i + 1).Value = head[i];
        ws.Row(1).Style.Font.Bold = true;
        int r0 = 2;
        foreach (var r in rows)
        {
            object[] v = { r.StockCode, r.PartCode, r.PartA, r.PartNo, r.PartName, r.Customer, r.Qty, r.Min, r.Max, r.Box, StatusLabel(r.Status), r.InQty, r.OutQty,
                           r.LastMoveAt?.ToString("yyyy-MM-dd HH:mm"), r.DaysIdle, r.AvgDailyOut, r.CoverageDays, r.Move, r.MinIncidents, r.MinOpenDays, r.LastReason,
                           r.ExcessQty, r.ReorderQty, r.Suggestion };
            for (int i = 0; i < v.Length; i++)
                if (v[i] is string s) ws.Cell(r0, i + 1).SetValue(s.Length > 0 && "=+-@\t\r".Contains(s[0]) ? "'" + s : s);   // no formula injection from part names
                else if (v[i] != null) ws.Cell(r0, i + 1).Value = ClosedXML.Excel.XLCellValue.FromObject(v[i]);
            r0++;
        }
        ws.SheetView.FreezeRows(1);
        ws.Columns().AdjustToContents(1, Math.Min(r0, 300));
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }
}
