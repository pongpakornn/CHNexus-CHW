using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// OEE CT alerts to the Admins: what to update in MASTER DATA › PRODUCTION PLAN, once per machine + W/O + case, with a go button
public class OeeCtAlertTests
{
    private static readonly DateTime Now = new(2026, 12, 18, 10, 0, 0);
    private static OeeCtJob J(string src = "NEXUS", bool warn = false, string part = "K3421P02601", string pp = "PROG 400-02", bool untouched = false, long pcs = 1212,
        bool seen = true, bool frac = false, double? p = 0.9, string code = "A917-00018") =>
        new("1-6", "Press 1 Prg 400-02", "26WO0112170020", part, pp, p, warn, 3, 2, src, untouched, pcs, seen, frac, 1,
            pp == null ? null : "PRESS1", pp == null ? 0 : 7, src == "NEXUS" ? 55 : 0, code);
    private static List<OeeEvent> D(int? lag, bool warm, params OeeCtJob[] j) => OeeAlertRules.DetectCt(new OeeLiveAlerts(Now, lag, new(), j.ToList()), warm);
    private static string KaseOf(OeeEvent e) => e.Key.Split('|')[3];
    private static string GoPath(OeeEvent e) => Uri.UnescapeDataString(e.Line.Split("[[OEE:go:")[1].Split("]]")[0]);

    [Fact]
    public void Good_master_row_raises_nothing() => Assert.Empty(D(1, true, J()));

    [Fact]
    public void Ct_warn_raises_with_edit_button()
    {
        var e = Assert.Single(D(1, true, J(warn: true, p: 1.29)));
        Assert.Equal(OeeAlertRules.PWarn, KaseOf(e));
        Assert.Contains("P 129%", e.Line);
        Assert.Contains("3.0 วิ / 2 ชิ้น, ที่มา MASTER", e.Line);
        Assert.Equal("/master/production-plan/products?dept=PRESS1&m=7&month=2026-12&edit=55&ct=3&pcs=2", GoPath(e));
    }

    [Fact]
    public void Fis_fallback_asks_to_add_the_part_by_its_nexus_code()
    {
        var e = Assert.Single(D(1, true, J(src: "FIS")));
        Assert.Equal(OeeAlertRules.NoRow, KaseOf(e));
        Assert.Contains("เพิ่ม PART K3421P02601 ให้เครื่อง PROG 400-02", e.Line);
        Assert.Equal("/master/production-plan/products?dept=PRESS1&m=7&month=2026-12&add=A917-00018&ct=3&pcs=2", GoPath(e));
    }

    [Fact]
    public void Part_not_in_master_data_says_so_and_sends_the_raw_part_no()
    {
        var e = Assert.Single(D(1, true, J(src: "FIS", code: null)));
        Assert.Contains("ไม่พบชิ้นงานนี้ใน Master Data · เพิ่มชิ้นงานก่อน", e.Line);
        Assert.Contains("&add=K3421P02601&", GoPath(e));
    }

    [Fact]
    public void Machine_not_in_plan_asks_to_add_the_machine()
    {
        var e = Assert.Single(D(1, true, J(src: "FIS", pp: null)));
        Assert.Equal(OeeAlertRules.NoPp, KaseOf(e));
        Assert.Equal("/master/production-plan?dept=PRESS1&add=Press%201%20Prg%20400-02", GoPath(e));
    }

    [Fact]
    public void Unknown_part_has_no_go_button_and_default_or_fraction_ask_to_fix_the_row()
    {
        var np = Assert.Single(D(1, true, J(src: "FIS", part: " ")));
        Assert.Equal(OeeAlertRules.NoPart, KaseOf(np));
        Assert.DoesNotContain("[[OEE:go:", np.Line);
        var df = Assert.Single(D(1, true, J(untouched: true)));
        Assert.Equal(OeeAlertRules.Default, KaseOf(df));
        Assert.Contains("&edit=55&", GoPath(df));
        Assert.Equal(OeeAlertRules.Fraction, KaseOf(Assert.Single(D(1, true, J(frac: true)))));
    }

    [Fact]
    public void Two_cases_on_one_job_give_two_keys() =>
        Assert.Equal(new[] { OeeAlertRules.NoRow, OeeAlertRules.PWarn }, D(1, true, J(src: "FIS", warn: true)).Select(KaseOf));

    [Fact]
    public void Idle_stale_and_cold_raise_nothing()
    {
        Assert.Empty(D(1, true, J(src: "FIS", pcs: 0)));
        Assert.Empty(D(301, true, J(src: "FIS")));
        Assert.Empty(D(1, false, J(src: "FIS", seen: false)));
        Assert.Single(D(1, false, J(src: "FIS", seen: true)));
    }

    [Fact]
    public void Same_job_later_keeps_its_key()
    {
        var k1 = OeeAlertRules.KeyOf(Assert.Single(D(1, true, J(src: "FIS"))));
        var k2 = OeeAlertRules.KeyOf(Assert.Single(OeeAlertRules.DetectCt(new OeeLiveAlerts(Now.AddHours(3), 1, new(), new() { J(src: "FIS") }))));
        Assert.Equal("CT|1-6|26WO0112170020|NOROW", k1);
        Assert.Equal(k1, k2);
    }

    [Fact]
    public void Batch_fits_the_chat_body_and_tokens_stay_whole()
    {
        var many = Enumerable.Range(1, 10).Select(i => J(src: "FIS", warn: true, part: new string('X', 40) + i, code: null) with { Key = $"1-{i}" }).ToList();
        var ev = OeeAlertRules.DetectCt(new OeeLiveAlerts(Now, 1, new(), many));
        var batch = OeeAlertRules.CtBatch(ev);
        Assert.InRange(batch.Count, 1, OeeAlertRules.MaxCtPerMessage);
        var body = OeeAlertRules.CtBody(batch, Now);
        Assert.True(body.Length < 2000, $"len {body.Length}");
        Assert.Equal(batch.Count, body.Split("[[OEE:m:").Length - 1);
        Assert.Equal(body.Split("[[OEE:").Length - 1, body.Split("]]").Length - 1);   // every token closed
        Assert.DoesNotContain("และอีก", body);
    }

    [Fact]
    public void Part_cannot_inject_a_token()
    {
        var e = Assert.Single(D(1, true, J(src: "FIS", part: "X]][[OEE:dash", code: null)));
        Assert.Equal(1, e.Line.Split("[[OEE:").Length - 1);   // only our go token
    }
}
