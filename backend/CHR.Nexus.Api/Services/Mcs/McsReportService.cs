using System.Globalization;
using CHR.Nexus.Api.Web;
using Dapper;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// MCS reports + dashboard (PLAN-mcs.md "Slice 2 v2" API contract). Loads everything per family in a few set-based queries (IN lists chunked by 1000),
//   then McsEngine does the month math. Sources: MCS.Materials / MaterialUses, Nexus.ForecastOrderImports (FG forecast per PART A x month),
//   ERP copy MCS.Erp* (script 169) or CHR-Nexus stores (setting StockSource_<FAM>), MCS.Settings constants. Read only.
public sealed class McsReportService
{
    private static SqlConnection Db() => new(GlobalConfig.ConnStr);
    private static string M(DateTime d) => d.ToString("yyyy-MM", CultureInfo.InvariantCulture);
    private static string T(string s) => (s ?? "").Trim();

    public sealed record Cell(string Month, decimal? Need, decimal? Receive, decimal? Remain, decimal? Order, decimal? Value);
    public sealed record Fg(int? FgPartId, string FgCode, string FgName, decimal? Factor, decimal[] Qty);
    public sealed record Row(int Id, string Code, string Name, string Spec, string Unit, decimal? PriceThb, decimal? PriceUsd, string PriceSource, decimal? Stock, decimal? Lot,
                             decimal OpenPo, string Status, string OrderBy, string Note, List<Cell> Cells, List<Fg> Fgs);
    public sealed record Total(string Month, decimal NeedValue, decimal ReceiveValue, decimal OrderValue);
    public sealed record Report(string Family, string From, List<string> Months, DateTime AsOf, string StockSource, List<Row> Rows, List<Total> Totals, List<string> Coverage);

    private sealed class Mat { public int MaterialID; public string MaterialCode, MaterialName, Spec, Unit, PartUnit; public int? PartID; public decimal? OD, T, StickLengthMm, KgPerStick, PriceTHB, PriceUSD, LotSize, MinLotKg, StockDays, LeadDays; }
    private sealed class Use { public int MaterialID; public int? FgPartID; public string FgCode, PartA, PartNumber, FgName; public decimal QtyPerFg; public decimal? BlankKg, LengthMm, LifetimeQty; }
    private sealed class Price { public string PdCode, LastPoCurrency; public decimal? StdPrice, LastPoPrice, LastPoExRate, LeadDays; }
    private sealed class Bal { public string PdCode, Unit; public decimal OnHand; }
    private sealed class Move { public string PdCode; public DateTime MonthRef; public decimal RecQty, IssueQty, EndQty; }
    private sealed class PoLine { public string PdCode, Unit; public DateTime? DueDate; public decimal OpenQty; }

    // ---------------------------------------------------------------- report
    // data every family needs: loaded once per report / dashboard call
    private sealed record Shared(Dictionary<string, decimal> Settings, Dictionary<string, Dictionary<DateTime, decimal>> Fc, HashSet<DateTime> FcMonths, bool HasErp, DateTime? Synced);

    private static Shared LoadShared(SqlConnection c, DateTime from, int months)
    {
        var set = c.Query<(string K, decimal V)>("SELECT SettingKey, Value FROM MCS.Settings").ToDictionary(x => x.K, x => x.V, StringComparer.OrdinalIgnoreCase);
        // FG forecast per PART A x month (same table and keys as the Forecast pages / Production Plan)
        var fc = c.Query<(string K, DateTime Mo, decimal F)>(@"
                    SELECT LTRIM(RTRIM(PartACode)) AS K, DATEFROMPARTS(YEAR(TargetDate), MONTH(TargetDate), 1) AS Mo, SUM(ISNULL(ForecastQuantity, 0)) AS F
                    FROM Nexus.ForecastOrderImports WITH (NOLOCK)
                    WHERE TargetDate >= @a AND TargetDate < @b AND ISNULL(PartACode, '') <> ''
                    GROUP BY LTRIM(RTRIM(PartACode)), DATEFROMPARTS(YEAR(TargetDate), MONTH(TargetDate), 1)", new { a = from, b = from.AddMonths(months) })
                  .GroupBy(x => x.K, StringComparer.OrdinalIgnoreCase)
                  .ToDictionary(g => g.Key, g => g.GroupBy(x => x.Mo).ToDictionary(x => x.Key, x => x.Sum(y => y.F)), StringComparer.OrdinalIgnoreCase);
        var fcMonths = c.Query<DateTime>(@"SELECT DISTINCT DATEFROMPARTS(YEAR(TargetDate), MONTH(TargetDate), 1) FROM Nexus.ForecastOrderImports WITH (NOLOCK) WHERE TargetDate >= @a AND TargetDate < @b",
                                         new { a = from, b = from.AddMonths(months) }).ToHashSet();
        bool hasErp = c.ExecuteScalar<int>("SELECT CASE WHEN OBJECT_ID(N'MCS.ErpBalances', N'U') IS NULL THEN 0 ELSE 1 END") == 1;
        DateTime? synced = hasErp ? c.ExecuteScalar<DateTime?>("SELECT MAX(SyncedAt) FROM MCS.ErpBalances") : null;
        return new Shared(set, fc, fcMonths, hasErp, synced);
    }

    public Report Build(string family, DateTime from, int months)
    {
        from = new DateTime(from.Year, from.Month, 1);
        using var c = Db(); c.Open();
        return Build(c, LoadShared(c, from, months), family, from, months);
    }

    private static Report Build(SqlConnection c, Shared sh, string family, DateTime from, int months)
    {
        var monthList = Enumerable.Range(0, months).Select(i => from.AddMonths(i)).ToList();
        var thisMonth = new DateTime(DateTime.Today.Year, DateTime.Today.Month, 1);
        var cov = new List<string>();
        var set = sh.Settings; var fc = sh.Fc; var fcMonths = sh.FcMonths; bool hasErp = sh.HasErp; DateTime? synced = sh.Synced;
        decimal S(string k, decimal def) => set.TryGetValue(k, out var v) ? v : def;
        bool erp = S("StockSource_" + family, 1) != 0;
        decimal workDays = S("WorkDays", 25), stockDaysDef = S("StockDays", 20), usdRate = S("UsdRate", 35.5m), susRound = S("SusRound", 50);
        decimal density = family == "SUS" ? S("DensitySus", 0.02491m) : S("DensityPipe", 0.02466m);

        var mats = c.Query<Mat>(@"SELECT m.MaterialID, m.MaterialCode, m.MaterialName, m.Spec, m.Unit, p.Unit AS PartUnit, m.PartID, m.OD, m.T, m.StickLengthMm, m.KgPerStick,
                                         m.PriceTHB, m.PriceUSD, m.LotSize, m.MinLotKg, m.StockDays, m.LeadDays
                                  FROM MCS.Materials m LEFT JOIN Nexus.Parts p ON p.PartID = m.PartID
                                  WHERE m.Family = @family AND m.IsActive = 1 ORDER BY m.SortNo, m.MaterialCode", new { family }).ToList();
        if (mats.Count == 0) cov.Add("ยังไม่มีรายการวัสดุในกลุ่มนี้ - นำเข้าที่ MATERIALS & PART LIST");

        var ids = mats.Select(x => x.MaterialID).ToList();
        var codes = mats.Select(x => T(x.MaterialCode)).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var uses = ids.Chunk(1000).SelectMany(ch => c.Query<Use>(@"
                    SELECT u.MaterialID, u.FgPartID, u.FgCode, p.PartA, p.PartNumber, p.Description AS FgName, u.QtyPerFg, u.BlankKg, u.LengthMm, u.LifetimeQty
                    FROM MCS.MaterialUses u LEFT JOIN Nexus.Parts p ON p.PartID = u.FgPartID
                    WHERE u.IsActive = 1 AND u.MaterialID IN @ch ORDER BY u.SortNo, u.UseID", new { ch })).ToLookup(x => x.MaterialID);

        var noFc = monthList.Where(x => !fcMonths.Contains(x)).Select(M).ToList();
        if (noFc.Count > 0)
            cov.Add($"ไม่มี Forecast เดือน {string.Join(", ", noFc)} (ยังไม่นำเข้าไฟล์ FORECAST)" + (family == "CPN" ? " · ใช้ค่าเฉลี่ย 3 เดือนก่อนหน้าแบบ Excel" : " · นับเป็น 0 แบบ Excel"));

        // ERP copy (prices always; balances / moves when the stock source is ERP)
        var prices = new Dictionary<string, Price>(StringComparer.OrdinalIgnoreCase);
        var bals = new Dictionary<string, Bal>(StringComparer.OrdinalIgnoreCase);
        var moves = new Dictionary<(string, DateTime), Move>();
        var pos = new List<PoLine>();
        var movesFrom = (from < thisMonth ? from : thisMonth).AddMonths(-5);
        if (hasErp)
        {
            foreach (var ch in codes.Chunk(1000))
            {
                foreach (var p in c.Query<Price>("SELECT PdCode, StdPrice, LastPoPrice, LastPoCurrency, LastPoExRate, LeadDays FROM MCS.ErpPrices WHERE PdCode IN @ch", new { ch })) prices[p.PdCode] = p;
                foreach (var b in c.Query<Bal>("SELECT PdCode, OnHand, Unit FROM MCS.ErpBalances WHERE PdCode IN @ch", new { ch })) bals[b.PdCode] = b;
                foreach (var mv in c.Query<Move>("SELECT PdCode, MonthRef, RecQty, IssueQty, EndQty FROM MCS.ErpMoves WHERE PdCode IN @ch AND MonthRef >= @a",
                                                 new { ch, a = movesFrom })) moves[(mv.PdCode.ToUpperInvariant(), mv.MonthRef)] = mv;
                pos.AddRange(c.Query<PoLine>("SELECT PdCode, DueDate, OpenQty, Unit FROM MCS.ErpPoLines WHERE PdCode IN @ch AND OpenQty > 0", new { ch }));
            }
        }
        var poBy = pos.ToLookup(p => p.PdCode.ToUpperInvariant());

        Dictionary<int, decimal> nexusStock = new();
        if (!erp)
        {
            var parts = mats.Where(x => x.PartID.HasValue).Select(x => x.PartID.Value).Distinct().ToList();
            foreach (var ch in parts.Chunk(1000))
                foreach (var (p, q) in c.Query<(int P, decimal Q)>(@"SELECT ps.PartID, SUM(ps.Quantity) FROM Nexus.PartStocks ps JOIN Nexus.Stocks s ON s.StockID = ps.StockID
                                                                    WHERE ps.PartID IN @ch AND s.StockType IN ('MATERIAL', 'COMPONENT', 'CONSUMABLE', 'PIPE') GROUP BY ps.PartID", new { ch }))
                    nexusStock[p] = q;
            cov.Add("ยอด STOCK จากคลัง CHR-Nexus (ยอดปัจจุบัน ไม่ย้อนเป็นสิ้นเดือนก่อน)");
        }
        else if (!hasErp || synced == null) cov.Add("ยังไม่ได้ซิงก์ข้อมูล ERP - กด SYNC ERP (ADMIN) ยอด STOCK / PO จะว่าง");
        else
        {
            // must say exactly how `stock` below is taken
            string how = from > thisMonth ? "คงเหลือปัจจุบัน (เดือนเริ่มเป็นเดือนอนาคต)"
                       : from <= thisMonth.AddMonths(-12) ? $"คงเหลือปัจจุบัน (สำเนา ERP เก็บรายเดือนย้อนหลัง 13 เดือน ไม่ถึง {M(from.AddMonths(-1))})"
                       : $"คงเหลือสิ้นเดือน {M(from.AddMonths(-1))}";
            cov.Add($"ยอด STOCK = {how} จาก ERP .10 · PO ค้างรับจาก ERP: เดือนแรกรวม PO ที่เลยกำหนดทั้งหมด + รับแล้วในเดือน (ซิงก์ล่าสุด {synced:yyyy-MM-dd HH:mm})");
        }

        switch (family)
        {
            case "CPN": cov.Add("k = 1 (ยังไม่มียอด FG / WIP รายเดือนใน CHR-Nexus) · สั่งซื้อเดือนที่ 3 ขึ้นไป = CEILING(ใช้เดือนถัดไป + ใช้เดือนนี้ x Stock days / วันทำงาน - คงเหลือ, LOT)"); break;
            case "COIL": case "PIPE": case "SUS": case "FSUP":
                cov.Add("Excel คีย์ยอดรับเอง: ระบบใช้ PO ค้างรับจาก ERP และแนะนำยอดสั่ง (เดือนที่ 3 ขึ้นไป) ด้วยกฎ Stock days แบบ Component Part"); break;
            case "SUBCON": cov.Add("งานจ้างทำ: ไม่มีแหล่งข้อมูล Stock@Supplier / WIP รอประกอบ และไฟล์ไม่มีรหัส PART A ของ FG - ยังคำนวณไม่ได้ (NODATA)"); break;
            case "GSUP": cov.Add("วัสดุสิ้นเปลืองทั่วไป: ยอดต้องใช้ / ต้องซื้อ Excel คีย์เอง ไม่มีแหล่งข้อมูล (NODATA) · หมายเหตุแสดงเฉลี่ยจ่าย 4 เดือนจาก ERP"); break;
        }

        var rows = new List<Row>();
        foreach (var m in mats)
        {
            string code = T(m.MaterialCode), key = code.ToUpperInvariant();
            bool stick = family is "PIPE" or "SUS";
            decimal? kgStick = m.KgPerStick is > 0 ? m.KgPerStick
                             : stick && m.OD is > 0 && m.T is > 0 && m.StickLengthMm is > 0 ? McsEngine.KgPerPart(m.OD.Value, m.T.Value, m.StickLengthMm.Value, density) : null;
            var bal = bals.GetValueOrDefault(code);
            bool erpPieces = stick && bal != null && !(bal.Unit ?? "").StartsWith("K", StringComparison.OrdinalIgnoreCase);   // ERP keeps pipe in pieces (sticks)
            decimal toUnit = erpPieces && kgStick.HasValue ? kgStick.Value : 1m;
            var notes = new List<string>();

            // price: MANUAL (MCS.Materials) > last PO > ERP standard
            var pr = prices.GetValueOrDefault(code);
            decimal? thb = null, usd = m.PriceUSD; string src = null;
            if (m.PriceTHB is > 0) { thb = m.PriceTHB; src = "MANUAL"; }
            else if (m.PriceUSD is > 0) { thb = m.PriceUSD * usdRate; src = "MANUAL"; }
            else if (pr?.LastPoPrice is > 0)
            {
                string cur = T(pr.LastPoCurrency).ToUpperInvariant();
                decimal per = erpPieces && kgStick is > 0 ? kgStick.Value : 1m;
                if (cur == "USD") { usd = pr.LastPoPrice / per; thb = usd * usdRate; }
                else thb = pr.LastPoPrice * (cur is "" or "THB" or "BAHT" ? 1 : pr.LastPoExRate is > 0 ? pr.LastPoExRate.Value : 1) / per;
                src = "PO";
            }
            else if (pr?.StdPrice is > 0) { thb = pr.StdPrice / (erpPieces && kgStick is > 0 ? kgStick.Value : 1m); src = "STD"; }

            // stock at the start of `from`
            decimal? stock;
            if (!erp) stock = m.PartID.HasValue ? nexusStock.GetValueOrDefault(m.PartID.Value) : null;
            else if (bal == null) stock = null;
            else if (from > thisMonth) stock = bal.OnHand;
            else stock = moves.TryGetValue((key, from.AddMonths(-1)), out var end) ? end.EndQty : bal.OnHand;
            if (stock.HasValue) stock *= toUnit;
            if (erp && bal == null && hasErp && synced != null) notes.Add("ไม่พบรหัสนี้ใน ERP");
            if (erpPieces && !kgStick.HasValue) notes.Add("ERP เก็บเป็นหลอด แต่ไม่มีน้ำหนัก/หลอด - ยอด STOCK เป็นหลอด");

            // known receipts: month 1 = every open PO due up to the end of month 1 (all overdue + no due date; Excel AH4 only adds last month) + received this month;
            //   later months = open PO due in that month. POs due after the horizon count only in openPo.
            var lines = poBy[key].ToList();
            decimal PoUnit(PoLine l) => stick && !(l.Unit ?? "").StartsWith("K", StringComparison.OrdinalIgnoreCase) && kgStick.HasValue ? l.OpenQty * kgStick.Value : l.OpenQty;
            int Slot(PoLine l) => l.DueDate == null ? 0 : Math.Max(0, (l.DueDate.Value.Year - from.Year) * 12 + l.DueDate.Value.Month - from.Month);
            var po = new decimal[months];
            foreach (var l in lines) { int s = Slot(l); if (s < months) po[s] += PoUnit(l); }
            if (erp && from <= thisMonth && moves.TryGetValue((key, from), out var cur0)) po[0] += cur0.RecQty * toUnit;
            decimal openPo = lines.Sum(PoUnit);

            // FG rows -> need per month
            var fgs = new List<Fg>();
            var need = new decimal[months];
            bool noData = family is "SUBCON" or "GSUP";
            var us = uses[m.MaterialID].ToList();
            bool anyFc = false;
            foreach (var u in us)
            {
                var hit = new[] { T(u.FgCode), T(u.PartA), T(u.PartNumber) }.Where(k => k.Length > 0).Select(k => fc.GetValueOrDefault(k)).FirstOrDefault(x => x != null);
                anyFc |= hit != null;
                decimal?[] q = monthList.Select(mo => fcMonths.Contains(mo) ? hit?.GetValueOrDefault(mo) ?? 0m : (decimal?)null).ToArray();
                decimal[] qty = family == "CPN" ? McsEngine.FillAvg3(q) : q.Select(x => x ?? 0).ToArray();
                decimal? factor = family switch
                {
                    "CPN" => u.QtyPerFg,
                    "COIL" => u.BlankKg,
                    "PIPE" or "SUS" => m.OD is > 0 && m.T is > 0 && u.LengthMm is > 0 ? McsEngine.KgPerPart(m.OD.Value, m.T.Value, u.LengthMm.Value, density) : null,
                    "FSUP" => McsEngine.FsupUse(1, u.QtyPerFg, u.LifetimeQty),
                    _ => null
                };
                if (factor.HasValue) for (int i = 0; i < months; i++) need[i] += qty[i] * factor.Value;
                fgs.Add(new Fg(u.FgPartID, u.FgCode, u.FgName, factor.HasValue ? Math.Round(factor.Value, 6) : null, qty.Select(x => Math.Round(x, 3)).ToArray()));
            }
            if (!noData && us.Count == 0) { noData = true; notes.Add("ยังไม่มีรายการ FG ที่ใช้วัสดุนี้"); }
            else if (!noData && !anyFc && need.All(x => x == 0)) { noData = true; notes.Add("FG ที่ใช้วัสดุนี้ไม่มี Forecast ในช่วงนี้"); }
            if (us.Any() && fgs.Any(f => f.Factor == null) && family is "COIL" or "PIPE" or "SUS" or "FSUP") notes.Add("บาง FG ไม่มีน้ำหนัก / ความยาว / lifetime - ไม่นับ");

            List<Cell> cells; string status, orderBy = null;
            if (family is "SUBCON" or "GSUP")
            {
                // no need source: show only what is real (receipts), no invented use
                cells = monthList.Select((mo, i) => new Cell(M(mo), null, po[i], null, null, null)).ToList();
                status = "NODATA";
                if (family == "GSUP" && erp)
                {
                    var last4 = Enumerable.Range(1, 4).Select(i => moves.TryGetValue((key, thisMonth.AddMonths(-i)), out var x) ? x.IssueQty : 0m).ToArray();
                    if (last4.Any(x => x > 0)) notes.Add($"เฉลี่ยจ่าย 4 เดือน {last4.Average():N0} / เดือน · {McsEngine.GsupWeekly(last4):N1} / สัปดาห์");
                }
            }
            else
            {
                decimal? lot = m.LotSize is > 0 ? m.LotSize : m.MinLotKg is > 0 ? m.MinLotKg : null;
                Func<decimal, decimal> round = family == "SUS" && kgStick is > 0
                    ? x => McsEngine.SusSticks(x, kgStick.Value, susRound) * kgStick.Value
                    : x => McsEngine.Ceiling(x, lot);
                var plan = McsEngine.Run(stock ?? 0, need, po, 1m, m.StockDays ?? stockDaysDef, workDays, round);
                cells = monthList.Select((mo, i) => new Cell(M(mo), R(plan.Need[i]), R(plan.Receive[i]), R(plan.Remain[i]), R(plan.Order[i]), thb.HasValue ? R(plan.Need[i] * thb.Value) : null)).ToList();
                // status / orderBy from the values the cells show (rounded), so the badge never disagrees with the grid
                var shown = new McsEngine.Plan(plan.Need, plan.Receive, cells.Select(x => x.Order ?? 0).ToArray(), cells.Select(x => x.Remain ?? 0).ToArray());
                status = McsEngine.Status(shown, noData);
                decimal lead = m.LeadDays ?? pr?.LeadDays ?? 0;
                int first = Array.FindIndex(shown.Order, x => x > 0), shortAt = Array.FindIndex(shown.Remain, x => x < 0);
                int at = status == "SHORT" && shortAt >= 0 && (first < 0 || shortAt < first) ? shortAt : first;
                if (status is "SHORT" or "ORDER" && at >= 0) orderBy = monthList[at].AddDays(-(double)lead).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                if (family == "SUS" && kgStick is > 0 && first >= 0) notes.Add($"สั่ง {McsEngine.SusSticks(plan.Order[first], kgStick.Value, susRound):N0} หลอด ({kgStick:0.####} kg/หลอด)");
            }
            if (!stock.HasValue && !noData) notes.Add("ไม่มียอด STOCK");

            rows.Add(new Row(m.MaterialID, code, m.MaterialName, m.Spec, m.Unit ?? m.PartUnit ?? (family is "COIL" or "PIPE" or "SUS" ? "KG" : null),
                             R(thb), R(usd), src, R(stock), m.LotSize ?? m.MinLotKg, R(openPo) ?? 0, status, orderBy, notes.Count == 0 ? null : string.Join(" · ", notes), cells, fgs));
        }

        var totals = monthList.Select((mo, i) => new Total(M(mo),
            Rd(rows.Sum(r => (r.Cells[i].Need ?? 0) * (r.PriceThb ?? 0))),
            Rd(rows.Sum(r => (r.Cells[i].Receive ?? 0) * (r.PriceThb ?? 0))),
            Rd(rows.Sum(r => (r.Cells[i].Order ?? 0) * (r.PriceThb ?? 0))))).ToList();
        if (rows.Any(r => r.PriceThb == null)) cov.Add($"ไม่มีราคา {rows.Count(r => r.PriceThb == null):N0} รายการ - ไม่นับในมูลค่า");
        return new Report(family, M(from), monthList.Select(M).ToList(), DateTime.Now, erp ? "ERP" : "NEXUS", rows, totals, cov);
    }

    private static decimal? R(decimal? v) => v.HasValue ? Math.Round(v.Value, 4) : null;
    private static decimal Rd(decimal v) => Math.Round(v, 2);

    // ---------------------------------------------------------------- dashboard
    // cached ~30 s per (from, months); an "mcs" / "forecast" live event (sync done, MCS or forecast data changed) makes the entry stale at once
    private sealed record Cached(long Ver, object Data);
    private static readonly string[] CacheTopics = { "mcs", "forecast" };

    public object Dashboard(DateTime from, int months, IMemoryCache cache)
    {
        from = new DateTime(from.Year, from.Month, 1);
        string key = $"mcs:dash:{from:yyyy-MM}:{months}";
        if (cache != null && cache.TryGetValue(key, out Cached hit) && LiveBus.ChangedSince(hit.Ver, CacheTopics).Count == 0) return hit.Data;
        long ver = LiveBus.Version;   // taken before reading: a change during the build makes the entry stale, never hides it
        var data = BuildDashboard(from, months);
        cache?.Set(key, new Cached(ver, data), TimeSpan.FromSeconds(30));
        return data;
    }

    private static object BuildDashboard(DateTime from, int months)
    {
        List<Report> reps;
        using (var c = Db())
        {
            c.Open();
            var sh = LoadShared(c, from, months);
            reps = McsRules.Families.Select(f => Build(c, sh, f.Code, from, months)).ToList();
        }
        var all = reps.SelectMany(r => r.Rows.Select(x => (r.Family, Row: x))).ToList();
        decimal OrderQty(Row r)
        {
            var o = r.Cells.Select(x => x.Order ?? 0).FirstOrDefault(x => x > 0);
            if (o > 0) return o;
            var min = r.Cells.Select(x => x.Remain ?? 0).DefaultIfEmpty(0).Min();
            return min < 0 ? -min : 0;
        }
        string Reason(Row r, decimal qty)
        {
            var shortCell = r.Cells.FirstOrDefault(x => x.Remain < 0);
            string u = string.IsNullOrWhiteSpace(r.Unit) ? "" : " " + r.Unit;
            var orderCell = r.Cells.FirstOrDefault(x => x.Order > 0);
            string head = shortCell != null ? $"คงเหลือไม่พอใช้ถึง {shortCell.Month}"
                        : orderCell != null ? $"คงเหลือต่ำกว่า Stock days เดือน {orderCell.Month}" : "ควรตรวจยอดคงเหลือ";
            return $"{head} · ต้องสั่ง {qty:N0}{u}" + (r.OrderBy != null ? $" ก่อน {r.OrderBy}" : "");
        }
        var rec = all.Where(x => x.Row.Status is "SHORT" or "ORDER")
                     .Select(x =>
                     {
                         decimal q = OrderQty(x.Row);
                         return new
                         {
                             family = x.Family, id = x.Row.Id, code = x.Row.Code, name = x.Row.Name, unit = x.Row.Unit, stock = x.Row.Stock,
                             remain = x.Row.Cells.Select(c => c.Remain ?? 0).DefaultIfEmpty(0).Min(), orderQty = q, orderValue = x.Row.PriceThb.HasValue ? Rd(q * x.Row.PriceThb.Value) : (decimal?)null,
                             orderBy = x.Row.OrderBy, status = x.Row.Status, reason = Reason(x.Row, q)
                         };
                     })
                     .OrderBy(x => x.orderBy ?? "9999").ThenBy(x => x.status == "SHORT" ? 0 : 1).Take(100).ToList();
        decimal OrderValue(Row r) => r.Cells.Sum(c => (c.Order ?? 0) * (r.PriceThb ?? 0));
        if (McsErpSync.LastRun == null) try { McsErpSync.Seed(); } catch { /* no copy tables yet */ }
        DateTime? lastSync = McsErpSync.LastRun;   // seeded from the copy tables at startup (McsErpSync.Seed)
        return new
        {
            asOf = DateTime.Now,
            lastSync,
            kpis = new
            {
                materials = all.Count, @short = all.Count(x => x.Row.Status == "SHORT"), toOrder = all.Count(x => x.Row.Status is "SHORT" or "ORDER"),
                orderValue = Rd(all.Sum(x => OrderValue(x.Row))), openPoValue = Rd(all.Sum(x => x.Row.OpenPo * (x.Row.PriceThb ?? 0)))
            },
            families = reps.Select(r => new
            {
                family = r.Family, materials = r.Rows.Count, @short = r.Rows.Count(x => x.Status == "SHORT"), toOrder = r.Rows.Count(x => x.Status is "SHORT" or "ORDER"),
                needValue = r.Totals.Sum(t => t.NeedValue), orderValue = r.Totals.Sum(t => t.OrderValue)
            }).ToList(),
            byMonth = reps.SelectMany(r => r.Totals.Select(t => new { month = t.Month, family = r.Family, needValue = t.NeedValue, receiveValue = t.ReceiveValue, orderValue = t.OrderValue })).ToList(),
            recommend = rec,
            coverage = reps.SelectMany(r => r.Coverage.Select(x => x.StartsWith("ยอด STOCK") || x.StartsWith("ไม่มี Forecast") || x.StartsWith("ยังไม่ได้ซิงก์") ? x : $"{r.Family}: {x}")).Distinct().ToList()
        };
    }
}
