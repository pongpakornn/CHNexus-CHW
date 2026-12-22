using System.Text;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// FiSMaC :7008 snapshot (000201): header + 144 fields per machine, 0x1E separated, cp874, ends 0x03 0x04
public class OeeFeedParserTests
{
    private static byte[] Snap(params string[][] recs)
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        var fields = new List<string> { recs.Length.ToString(), "01194512142026" };
        foreach (var r in recs) fields.AddRange(r);
        var body = string.Join("\x1e", fields);
        var head = "\u0001000201\u0011000000\u0012000000\u0013000000\u0014\u0002";
        return Encoding.GetEncoding(874).GetBytes(head + body).Concat(new byte[] { 3, 4 }).ToArray();
    }

    private static string[] Rec(string name, string code, string main, string sub, string tech = "")
    {
        var f = Enumerable.Repeat("0", 144).ToArray();
        f[0] = "8"; f[1] = name; f[2] = "True"; f[3] = "False";
        f[5] = "01133212142026"; f[7] = code; f[8] = "4"; f[9] = main; f[10] = sub;
        f[12] = "26WO0110160025  "; f[13] = "08272310212026"; f[15] = "01133212142026"; f[16] = tech; f[17] = "*";
        f[18] = "VPPR 0203040"; f[19] = "BACK PLATE"; f[21] = "51817"; f[25] = "861"; f[29] = "1700"; f[30] = "1736"; f[31] = "3200";
        f[33] = "1"; f[34] = "395"; f[38] = "5694"; f[43] = "47";
        for (int i = 0; i < 24; i++) f[73 + i * 3] = $"{(9 + i) % 24:00}000012132026";
        f[123] = "24"; f[125] = "69";   // slot ending 02:00: actual 24, plan 69
        return f;
    }

    [Fact]
    public void Parses_live_job_stop_and_hourly()
    {
        var s = OeeFeedParser.Parse(Snap(Rec("Press 2 Zone M", "1", "M/C BREAK DOWN", "รอลม ลมตก", "สมชาย"), Rec("Pipe Rb 053y", "0", "Run", "-")));
        Assert.Equal(new DateTime(2026, 12, 14, 1, 19, 45), s.ServerTime);
        var m = s.Machines[0];
        Assert.Equal("Press 2 Zone M", m.Name);
        Assert.Equal(1, m.Code);
        Assert.Equal("M/C BREAK DOWN", m.MainStop);
        Assert.Equal("รอลม ลมตก", m.SubStop);
        Assert.Equal("สมชาย", m.Technician);
        Assert.Null(m.Operator);   // "*" = nobody logged in
        Assert.Equal(new DateTime(2026, 10, 21, 8, 27, 23), m.JobStart);
        Assert.Equal(new DateTime(2026, 12, 14, 1, 13, 32), m.Since);
        Assert.Equal(51817, m.JobActual);
        Assert.Equal(3200, m.Target);
        Assert.Equal(17.0, m.PlanCt);
        Assert.Equal(395, m.ShiftActual);
        Assert.Equal(47, m.StopCount);
        Assert.Equal(5694, m.TotalStopSec);
        Assert.Equal(24, m.Hourly.Count);
        Assert.Equal(new FeedSlot(2, 69, 24), m.Hourly.Single(h => h.EndHour == 2));
        Assert.Null(s.Machines[1].SubStop);   // "-" = none
    }

    [Fact]
    public void Disabled_and_silent_boxes_are_flagged()
    {
        var off = Rec("Pipe Rb 112y", "0", "", ""); off[2] = "False";
        var silent = Rec("Press 1 Prg 200-19", "15", "PLAN DOWNTIME", "-"); silent[4] = "01100012142026";   // 9 min before server time 01:19:45
        var live = Rec("Press 2 Zone M", "0", "Run", "-"); live[4] = "01194012142026";
        var s = OeeFeedParser.Parse(Snap(off, silent, live));
        Assert.False(s.Machines[0].Enabled);
        Assert.True(s.Machines[0].Offline);
        Assert.True(s.Machines[1].Offline);
        Assert.False(s.Machines[2].Offline);
    }

    [Fact]
    public void Missed_poll_keeps_the_last_record_until_it_is_offline()
    {
        string[] R(string up, bool ok, string code) { var r = Rec("Press 2 Zone C", code, code == "0" ? "Run" : "POWER OFF", "-"); r[2] = ok ? "True" : "False"; r[4] = up; return r; }
        var run = OeeFeedParser.Parse(Snap(R("01194012142026", true, "0")));
        var missed = OeeFeedParser.Hold(run, OeeFeedParser.Parse(Snap(R("01190012142026", false, "18"))));   // 45 s before server time
        Assert.False(missed.Machines[0].Offline);
        Assert.Equal(0, missed.Machines[0].Code);
        Assert.Equal(0, OeeFeedParser.Hold(missed, OeeFeedParser.Parse(Snap(R("01190012142026", false, "18")))).Machines[0].Code);   // missed twice
        var gone = OeeFeedParser.Hold(missed, OeeFeedParser.Parse(Snap(R("01110012142026", false, "18")))).Machines[0];   // > 2 min
        Assert.True(gone.Offline);
        Assert.Equal(18, gone.Code);
        Assert.Equal(51817, gone.JobActual);   // counts FiSMaC still has
        Assert.Equal(395, OeeFeedParser.ForShift(gone, new DateTime(2026, 12, 13, 20, 0, 0), new DateTime(2026, 12, 14, 1, 20, 0)).ShiftActual);
        Assert.Equal(0, OeeFeedParser.ForShift(gone, new DateTime(2026, 12, 14, 8, 0, 0), new DateTime(2026, 12, 14, 9, 0, 0)).ShiftActual);   // cut off before this shift
    }

    [Fact]
    public void Only_a_box_silent_since_the_fismac_restart_is_blank()
    {
        var m = OeeFeedParser.Parse(Snap(Rec("A", "0", "", ""))).Machines[0];
        Assert.True(OeeFeedParser.Blank(m with { Offline = true, LastUp = null }));
        Assert.False(OeeFeedParser.Blank(m with { Offline = true, LastUp = new DateTime(2026, 12, 16, 16, 23, 5) }));
        Assert.False(OeeFeedParser.Blank(m with { Offline = false, LastUp = null }));
        Assert.False(OeeFeedParser.Blank(null));
    }

    [Fact]
    public void Line_still_in_last_nights_shift_counts_only_this_shifts_hours()
    {
        var r = Rec("Press 2 Zone B", "0", "Run", "-"); r[4] = "01194012142026"; r[34] = "3410"; r[42] = "20150012132026";
        r[72] = "251"; r[75] = "9"; r[81] = "183";   // slots ending 09, 10, 12 · 02:00 slot (24) = night
        var m = OeeFeedParser.Parse(Snap(r)).Machines[0];
        var day = new DateTime(2026, 12, 14, 8, 0, 0);
        Assert.Equal(443, OeeFeedParser.ForShift(m, day, day.AddHours(3.5)).ShiftActual);
        Assert.Equal(260, OeeFeedParser.ForShift(m, day, day.AddHours(2)).ShiftActual);   // the 12:00 slot has not started yet
        Assert.Equal(3410, OeeFeedParser.ForShift(m, day.AddHours(-12), day.AddHours(-6)).ShiftActual);   // its own shift: FiSMaC's count
    }

    [Fact]
    public void Misaligned_layout_is_rejected()
    {
        var bad = Rec("X", "0", "Run", "-"); bad[2] = "17";
        Assert.Throws<FormatException>(() => OeeFeedParser.Parse(Snap(bad)));
    }

    [Fact]
    public void Request_is_the_exact_client_frame()
    {
        var req = (byte[])typeof(OeeLiveFeed).GetField("Request", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!.GetValue(null)!;
        Assert.Equal(32, req.Length);
        Assert.Equal(new byte[] { 1, (byte)'0', (byte)'0', (byte)'0', (byte)'2', (byte)'0', (byte)'0' }, req[..7]);
        Assert.Equal(new byte[] { 0x14, 2, 3, 4 }, req[^4..]);
    }

    [Fact]
    public void Empty_fismac_date_is_null() => Assert.Null(OeeFeedParser.Time("00000012301899"));
}

// STATUS DATA export columns (FiSMaC Machine Status - Data)
public class OeeStatusRulesTests
{
    private static readonly DateTime S = new(2026, 12, 11, 12, 0, 0);

    [Fact]
    public void Break_row_is_all_break() =>
        Assert.Equal((3600L, 0L, (long?)null, (long?)null), OeeStatusRules.Times(S, S.AddHours(1), 17, 0, null, false));

    [Fact]
    public void Repair_and_waiting_split_at_repair_start() =>
        Assert.Equal((0L, 600L, (long?)400, (long?)200), OeeStatusRules.Times(S, S.AddMinutes(10), 1, 0, S.AddSeconds(200), true));

    [Fact]
    public void No_technician_means_no_repair_time() =>
        Assert.Equal((0L, 600L, (long?)null, (long?)null), OeeStatusRules.Times(S, S.AddMinutes(10), 1, 0, S, false));

    [Fact]
    public void Hms_formats_like_fismac() { Assert.Equal("01:02:11", OeeStatusRules.Hms(3731)); Assert.Equal("-", OeeStatusRules.Hms(null)); }
}
