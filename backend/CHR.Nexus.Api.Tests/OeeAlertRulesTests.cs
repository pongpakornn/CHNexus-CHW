using System.Globalization;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// OEE -> Admin alerts: which open states raise a chat card, and the once-only claim key
public class OeeAlertRulesTests
{
    private static readonly DateTime Now = new(2026, 12, 13, 10, 0, 0);
    private static OeeOpenStop S(string key, int code, int minAgo) => new(key, "M-" + key, code, "R" + code, Now.AddMinutes(-minAgo));
    private static OeeLiveAlerts A(int? lag, params OeeOpenStop[] s) => new(Now, lag, s.ToList());

    [Fact]
    public void Breakdown_alerts_at_once()
    {
        var e = Assert.Single(OeeAlertRules.Detect(A(5, S("1-1", 1, 1))));
        Assert.Equal(OeeAlertRules.Breakdown, e.Kind);
        Assert.Equal("1-1", e.MachineKey);
    }

    [Fact]
    public void Unplanned_stop_alerts_only_from_30_min()
    {
        Assert.Empty(OeeAlertRules.Detect(A(5, S("1-2", 16, 29))));
        Assert.Equal(OeeAlertRules.Stop, Assert.Single(OeeAlertRules.Detect(A(5, S("1-2", 16, 30)))).Kind);
    }

    [Theory]
    [InlineData(15)]
    [InlineData(17)]
    [InlineData(18)]
    public void Planned_codes_never_alert(int code) => Assert.Empty(OeeAlertRules.Detect(A(5, S("1-3", code, 300))));

    [Fact]
    public void Stale_data_raises_no_machine_alert()
    {
        Assert.Empty(OeeAlertRules.Detect(A(301, S("1-1", 1, 60))));
        Assert.Single(OeeAlertRules.Detect(A(300, S("1-1", 1, 60))));
        Assert.Empty(OeeAlertRules.Detect(null));
    }

    [Fact]
    public void Breakdowns_come_first()
    {
        var ev = OeeAlertRules.Detect(A(null, S("a", 16, 90), S("b", 1, 2)));
        Assert.Equal(new[] { "b", "a" }, ev.Select(e => e.MachineKey));
    }

    [Fact]
    public void Key_is_stable_and_culture_free()
    {
        var old = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = new CultureInfo("th-TH");   // Buddhist calendar would write 2569
            Assert.Equal("STOP|1-2|20261213093000", OeeAlertRules.KeyOf("STOP", "1-2", new DateTime(2026, 12, 13, 9, 30, 0)));
            Assert.Equal("SYNC|-|20261213093000", OeeAlertRules.KeyOf("SYNC", null, new DateTime(2026, 12, 13, 9, 30, 0)));
        }
        finally { CultureInfo.CurrentCulture = old; }
        Assert.Equal("RELEASE|2026-12-13.2", OeeAlertRules.ReleaseKey("2026-12-13.2"));
    }

    [Fact]
    public void Same_open_stop_on_a_later_check_keeps_its_key()
    {
        var s = S("1-2", 16, 40);
        var k1 = OeeAlertRules.Detect(new OeeLiveAlerts(Now, 1, new() { s })).Select(e => OeeAlertRules.KeyOf(e.Kind, e.MachineKey, e.Start)).Single();
        var k2 = OeeAlertRules.Detect(new OeeLiveAlerts(Now.AddMinutes(5), 1, new() { s })).Select(e => OeeAlertRules.KeyOf(e.Kind, e.MachineKey, e.Start)).Single();
        Assert.Equal(k1, k2);
    }

    [Fact]
    public void Stop_crossing_a_shift_keeps_one_key()
    {
        var realStart = new DateTime(2026, 12, 13, 19, 10, 0);                        // stopped in the DAY shift
        var dayOpen = OeeAlertRules.RealStart(realStart, realStart);                   // DAY: open segment starts at the row end
        var nightOpen = OeeAlertRules.RealStart(new DateTime(2026, 12, 13, 20, 0, 0), realStart);   // NIGHT: OpenSegment is cut at 20:00
        Assert.Equal(realStart, nightOpen);
        Assert.Equal(OeeAlertRules.KeyOf("STOP", "1-2", dayOpen), OeeAlertRules.KeyOf("STOP", "1-2", nightOpen));
        Assert.Equal(new DateTime(2026, 12, 13, 20, 0, 0), OeeAlertRules.RealStart(new DateTime(2026, 12, 13, 20, 0, 0), null));   // nothing known: open start
    }

    [Fact]
    public void Warm_up_blocks_unseen_machines_only()
    {
        var unseen = new OeeOpenStop("1-1", "A", 1, "BD", Now.AddMinutes(-90), Seen: false);
        var seen = new OeeOpenStop("1-2", "B", 1, "BD", Now.AddMinutes(-5), Seen: true);
        Assert.Equal(new[] { "1-2" }, OeeAlertRules.Detect(A(1, unseen, seen), warm: false).Select(e => e.MachineKey));
        Assert.Equal(2, OeeAlertRules.Detect(A(1, unseen, seen), warm: true).Count);
        Assert.False(OeeAlertRules.IsWarm(TimeSpan.FromMinutes(64)));
        Assert.True(OeeAlertRules.IsWarm(TimeSpan.FromMinutes(65)));
    }

    [Fact]
    public void Body_has_a_button_per_machine_and_caps_long_batches()
    {
        var ev = Enumerable.Range(1, 15).Select(i => new OeeEvent("STOP", $"1-{i}", $"M{i}", Now, $"line {i}")).ToList();
        string b = OeeAlertRules.MachineBody(ev, Now);
        Assert.Equal(OeeAlertRules.MaxPerMessage, b.Split("[[OEE:m:").Length - 1);
        Assert.Contains("และอีก 3 รายการ", b);
        Assert.Contains("[[OEE:dash]]", b);
        Assert.True(b.Length < 2000);
    }

    [Fact]
    public void Machine_name_cannot_inject_a_token()
    {
        var ev = OeeAlertRules.Detect(A(1, new OeeOpenStop("1-1", "X[[OEE:m:9-9]]", 1, "BD", Now)));
        string b = OeeAlertRules.MachineBody(ev, Now);
        Assert.Equal(1, b.Split("[[OEE:", StringSplitOptions.None).Length - 1);   // ordinal: only our own token, like the frontend regex
        Assert.Contains("[[OEE:m:1-1]]", b);
    }

    [Fact]
    public void Release_body_lists_lines_and_token()
    {
        string b = OeeAlertRules.ReleaseBody("v1", new[] { "a", "b" });
        Assert.Contains("• a\n• b", b);
        Assert.EndsWith("[[OEE:release:v1]]", b);
    }
}
