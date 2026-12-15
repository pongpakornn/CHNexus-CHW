using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// MCS engine (slice 2): every expected number is a cell of the purchasing team's Dec'26 Excel files (WorkMe\15. Costing Al Product).
// Where our value differs from the file on purpose (hand edit / Excel bug) the test says which cell and why.
public class McsEngineTests
{
    private static void Near(decimal expected, decimal actual, decimal tol = 0.0001m) => Assert.True(Math.Abs(expected - actual) <= tol, $"expected {expected}, got {actual}");

    // ---------------------------------------------------------------- COMPONENT PART: H222-00004 Bolt M5X16 (Dec'26-New, sheet "Component  Part" rows 4-8)
    private static readonly decimal?[][] H222Children =
    {
        new decimal?[] { 200, 100, 100, null, null, null },          // row 5 AF5 / AJ5 / AN5
        new decimal?[] { 8000, 8000, 6000, null, null, null },       // row 6
        new decimal?[] { 640, 320, 640, null, null, null },          // row 7
        new decimal?[] { 230400, 211200, 211200, null, null, null }, // row 8
    };

    private static decimal[] H222Need() =>
        Enumerable.Range(0, 6).Select(i => H222Children.Select(McsEngine.FillAvg3).Sum(c => c[i])).ToArray();

    [Fact]
    public void Cpn_avg_of_3_matches_child_row_5()
    {
        var r = McsEngine.FillAvg3(H222Children[0]);
        Near(133.333333m, r[3]);   // AR5
        Near(111.111111m, r[4]);   // AV5
        Near(114.814815m, r[5]);   // AZ5
    }

    [Fact]
    public void Cpn_need_and_next_avg_match_H222()
    {
        var need = H222Need();
        Assert.Equal(new[] { 239240m, 219620m, 217940m, 225600m }, need.Take(4).Select(x => Math.Round(x, 4)));   // AF4 AJ4 AN4 AR4
        Near(221053.3333m, need[4]);   // AV4
        Near(221531.1111m, need[5]);   // AZ4
        Near(221531.1111m, McsEngine.NextAvg(need));   // BD4
    }

    [Fact]
    public void Cpn_plan_matches_H222_AP4()
    {
        var p = McsEngine.Run(148000m, H222Need(), new[] { 268000m, 160000m, 0, 0, 0, 0 }, k: 1m, stockDays: 20, workDays: 25, round: x => McsEngine.Ceiling(x, 4000));
        Assert.Equal(176760m, Math.Round(p.Remain[0], 2));   // AI4
        Assert.Equal(117140m, Math.Round(p.Remain[1], 2));   // AM4
        Assert.Equal(284000m, p.Order[2]);                    // AP4
        Assert.Equal(183200m, Math.Round(p.Remain[2], 2));   // AQ4
        Assert.Equal(220000m, p.Order[3]);                    // AT4
        Assert.Equal(177600m, Math.Round(p.Remain[3], 2));   // AU4
        // AX4 = 272000 in the file = CEILING(...) + 48000 typed by hand; the rule alone gives 224000 (not copied, PLAN-mcs.md section 9)
        Assert.Equal(224000m, p.Order[4]);
        Assert.Equal(0m, p.Order[0] + p.Order[1]);            // months 1-2 = POs only
        Assert.Equal("ORDER", McsEngine.Status(p, false));
    }

    [Fact]
    public void Cpn_month3_order_ignores_a_po_due_that_month_like_excel()
    {
        var po = new[] { 268000m, 160000m, 0, 0, 0, 0 };
        var withPo = (decimal[])po.Clone(); withPo[2] = 100000;
        var a = McsEngine.Run(148000m, H222Need(), po, 1m, 20, 25, x => McsEngine.Ceiling(x, 4000));
        var b = McsEngine.Run(148000m, H222Need(), withPo, 1m, 20, 25, x => McsEngine.Ceiling(x, 4000));
        Assert.Equal(a.Order[2], b.Order[2]);           // AP4 formula has no PO term
        Assert.Equal(384000m, b.Receive[2]);           // PO stays in the chain: 100000 + 284000
    }

    [Fact]
    public void Ceiling_is_roundup_then_lot()
    {
        Assert.Equal(284000m, McsEngine.Ceiling(282812m, 4000));
        Assert.Equal(220000m, McsEngine.Ceiling(218333.33m, 4000));
        Assert.Equal(5m, McsEngine.Ceiling(4.01m, null));
        Assert.Equal(0m, McsEngine.Ceiling(-5m, 4000));
    }

    // ---------------------------------------------------------------- STEEL COIL: CC01-8000-0002 S50C 8 (Coil Dec'26, rows 4-8)
    [Fact]
    public void Coil_need_is_forecast_x_blank_kg()
    {
        decimal[] blank = { 0.141m, 0.141m, 0.14m, 0.14m };   // S5..S8
        decimal Need(params decimal[] q) => q.Select((x, i) => x * blank[i]).Sum();
        decimal dec = Need(20, 20, 15360, 15360), mar = Need(0, 0, 16320, 15840);
        Assert.Equal(4306.44m, dec);   // AF4
        Assert.Equal(4502.4m, mar);    // AR4
        var p = McsEngine.Run(13309m, new[] { dec }, new[] { 0m }, 1, 20, 25, x => x);
        Assert.Equal(9002.56m, p.Remain[0]);   // AJ4
        // AL4 (Jan) = 4300.8 in the file because AL7 = AF7 / AL8 = AF8 copy December; forecast x blank gives 13920 x 0.14 + 14400 x 0.14 = 3964.8
        Assert.Equal(3964.8m, Need(0, 0, 13920, 14400));
    }

    // ---------------------------------------------------------------- STEEL PIPE: STKM11A-ERW 8 x 1 (pipe Dec'26 rows 4-9)
    [Fact]
    public void Pipe_kg_formula_matches_O5_AA5_AA9()
    {
        Near(1.03572m, McsEngine.KgPerPart(8, 1, 6000, 0.02466m));       // O5 kg per stick
        Near(0.51786m, McsEngine.KgPerPart(8, 1, 3000, 0.02466m));       // O6
        Near(0.008631m, McsEngine.KgPerPart(8, 1, 50, 0.02466m));        // AA5
        Near(0.02710134m, McsEngine.KgPerPart(8, 1, 157, 0.02466m));     // AA9
        Near(220.60836m, 213m * McsEngine.KgPerPart(8, 1, 6000, 0.02466m));   // T4 = 213 sticks (ERP DK01-1000-0019 on hand) x kg/stick
    }

    // ---------------------------------------------------------------- STAINLESS: SUS304TKC 8 x 0.5 (stainless Dec'26 rows 4-6)
    [Fact]
    public void Sus_kg_and_remain_match_row_4()
    {
        Near(0.37365m, McsEngine.KgPerPart(8, 0.5m, 4000, 0.02491m));        // L5
        Near(0.0040167375m, McsEngine.KgPerPart(8, 0.5m, 43, 0.02491m));     // U6
        var p = McsEngine.Run(200.65005m, new[] { 58.087096725m }, new[] { 50m }, 1, 20, 25, x => x);
        Near(192.562953275m, p.Remain[0]);   // AC4
        // AP4 = CEILING.MATH(AN4 / $L$6, 50) is #DIV/0! in the file ($L$6 blank, should be L5); the rule itself:
        Assert.Equal(300m, McsEngine.SusSticks(100m, 0.37365m, 50));   // 267.6 sticks -> 300
        Assert.Equal(0m, McsEngine.SusSticks(0m, 0.37365m, 50));
    }

    // ---------------------------------------------------------------- FACTORY SUPPLIES (A3 DEC'26): LZ-03001 Spot Cap Tip rows 5-8
    [Fact]
    public void Fsup_use_and_remain_match()
    {
        Assert.Equal(245.76m, McsEngine.FsupUse(15360, 4, 250));   // M8
        Assert.Equal(37.2m, McsEngine.FsupUse(1860, 4, 200));      // M9
        Assert.Null(McsEngine.FsupUse(100, 4, null));
        var p = McsEngine.Run(200m, new[] { 590.96m }, new[] { 0m }, 1, 20, 25, x => x);
        Assert.Equal(-390.96m, p.Remain[0]);   // O5
        Assert.Equal("SHORT", McsEngine.Status(p, false));
    }

    // ---------------------------------------------------------------- GENERAL SUPPLIES (A4 Dec'26): LW33-52002 row 7
    [Fact]
    public void Gsup_weekly_matches_N7() => Assert.Equal(242.875m, McsEngine.GsupWeekly(new[] { 1198m, 1282m, 643m, 763m }));

    [Fact]
    public void Status_order_of_precedence()
    {
        var ok = McsEngine.Run(1000, new[] { 10m, 10m, 10m }, null, 1, 0, 25, x => x);
        Assert.Equal("OK", McsEngine.Status(ok, false));
        Assert.Equal("NODATA", McsEngine.Status(ok, true));
    }

    // ---------------------------------------------------------------- background ERP sync interval: floor 15 min, 0 = off, backoff x2 per failure up to x8
    [Theory]
    [InlineData(60, 0, 60)]
    [InlineData(5, 0, 15)]
    [InlineData(0, 0, 0)]
    [InlineData(60, 1, 120)]
    [InlineData(60, 9, 480)]
    public void Sync_interval(int setting, int failures, double expected) =>
        Assert.Equal(expected, McsErpSyncService.IntervalMinutes(setting, failures));

    // ---------------------------------------------------------------- period guard of the report / dashboard endpoints
    [Theory]
    [InlineData(null, null, true, 6)]
    [InlineData("2026-12", 12, true, 12)]
    [InlineData("2026-12", 0, false, 0)]
    [InlineData("2026-12", 13, false, 0)]
    [InlineData("12/2026", 6, false, 0)]
    [InlineData("2026-13", 6, false, 0)]
    public void Period_is_checked(string from, int? months, bool ok, int n)
    {
        string err = McsRules.CheckPeriod(from, months, out var start, out int got);
        Assert.Equal(ok, err == null);
        if (!ok) return;
        Assert.Equal(n, got);
        Assert.Equal(1, start.Day);
        if (from == null) Assert.Equal(new DateTime(DateTime.Today.Year, DateTime.Today.Month, 1), start);
    }
}
