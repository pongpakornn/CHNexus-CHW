using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// PLAN-oee-realtime slice 2: our own A / P / Q / OEE (never FiSMaC's), window clipping, shifts, colours, Thai decode, improve ranking
public class OeeMathTests
{
    // PM-300-07, 2026-12-16 14:00: FiSMaC PFM 58.2 % (2524 pcs, CT 3 s, 2 pcs per stroke, RUN 6517 s)
    [Theory]
    [InlineData(2524, 3, 2, 6517, 0.58)]
    [InlineData(1230, 3, 3, 1369, 0.90)]
    [InlineData(241, 14, 0, 6748, 0.50)]   // unknown pcs per stroke = 1
    public void Performance_divides_by_pieces_per_stroke(int pcs, double ct, int cav, int run, double p) =>
        Assert.Equal(p, OeeMath.Calc(run, run, pcs * OeeMath.PieceCt(ct, cav), pcs, 0).P!.Value, 2);

    // full-hour plans FiSMaC really wrote on 2026-12-16 + one slot holding several hours' plan
    [Theory]
    [InlineData(new[] { 1590, 2400, 2400, 2400 }, 3, 2)]
    [InlineData(new[] { 858, 3600, 3600 }, 3, 3)]
    [InlineData(new[] { 616, 900, 0 }, 4, 1)]
    [InlineData(new[] { 166, 211, 2400, 211 }, 17, 1)]
    [InlineData(new int[0], 3, 1)]
    public void Pieces_per_stroke_from_the_hour_plan(int[] plans, double ct, int cav) => Assert.Equal(cav, OeeMath.CavityFromPlan(plans, ct));

    [Fact]
    public void Calc_multiplies_a_p_q()
    {
        // run 6 h of 8 h planned · 900 pcs x 20 s = 5 h ideal · 45 NG
        var k = OeeMath.Calc(6 * 3600, 8 * 3600, 900 * 20, 900, 45);
        Assert.Equal(0.75, k.A);
        Assert.Equal(0.8333, k.P);
        Assert.Equal(0.95, k.Q);
        Assert.Equal(0.5938, k.Oee);
        Assert.False(k.CtWarn);
    }

    [Fact]
    public void Calc_caps_performance_and_flags_a_wrong_ct()
    {
        var k = OeeMath.Calc(3600, 3600, 3 * 3600, 100, 0);
        Assert.Equal(OeeMath.PerfCap, k.P);
        Assert.True(k.CtWarn);
    }

    [Fact]
    public void Calc_handles_no_data_no_run_and_unknown_ct()
    {
        var none = OeeMath.Calc(0, 0, 0, 0, 0);
        Assert.Null(none.A); Assert.Null(none.P); Assert.Null(none.Q); Assert.Null(none.Oee);
        Assert.Equal(0, OeeMath.Calc(0, 3600, 0, 0, 0).Oee);            // planned but never ran = 0 %, not unknown
        Assert.Equal(0, OeeMath.Calc(3600, 3600, 0, 0, 0).P);           // ran, made nothing
        Assert.Null(OeeMath.Calc(3600, 3600, null, 50, 0).Oee);         // pieces without any CT
    }

    [Fact]
    public void Overlap_clips_rows_to_the_window()
    {
        var f = new DateTime(2026, 12, 13, 8, 0, 0); var t = f.AddHours(12);
        Assert.Equal(600, OeeMath.Overlap(f.AddMinutes(-30), f.AddMinutes(10), f, t));
        Assert.Equal(0, OeeMath.Overlap(t, t.AddHours(1), f, t));
        Assert.Equal(0, OeeMath.Overlap(f.AddHours(2), f.AddHours(1), f, t));   // negative rows exist in status_data
    }

    [Fact]
    public void Night_shift_crosses_midnight()
    {
        var d = new DateTime(2026, 12, 13);
        Assert.Equal((d.AddHours(20), d.AddHours(32)), OeeMath.ShiftWindow(d, 2));
        Assert.Equal((d.AddDays(-1), 2), OeeMath.ShiftOf(d.AddHours(3)));
        Assert.Equal((d, 1), OeeMath.ShiftOf(d.AddHours(8)));
        Assert.Equal((d, 2), OeeMath.ShiftOf(d.AddHours(20)));
        Assert.Equal(d.AddDays(-1), OeeMath.ProdDay(d.AddHours(7)));
    }

    [Fact]
    public void Bgr_colour_becomes_rgb_hex()
    {
        Assert.Equal("#FF0000", OeeMath.BgrHex(255));          // M/C BREAK DOWN
        Assert.Equal("#00FF80", OeeMath.BgrHex(8453888));      // Run
        Assert.Equal("#FFFF00", OeeMath.BgrHex(65535));        // SET UP
    }

    [Fact]
    public void Thai_mojibake_is_decoded_and_unicode_passes()
    {
        Assert.Equal("ทดสอบ", OeeMath.FixThai("·´ÊÍº"));
        Assert.Equal("ทดสอบ", OeeMath.FixThai("ทดสอบ"));
        Assert.Equal("RUN", OeeMath.FixThai(" RUN "));
    }

    [Fact]
    public void Improve_ranks_big_machines_with_bad_oee_first()
    {
        Assert.True(OeeMath.LostHours(10 * 3600, 0.5) > OeeMath.LostHours(2 * 3600, 0.1));
        Assert.Equal("เสียเวลา SET UP 3.2 ชม. · NG 4.1%", OeeMath.Reason("SET UP", 11520, 0.041));
    }

    [Fact]
    public void Ng_share_is_a_fraction_clamped_to_one()
    {
        Assert.Equal(0.05, OeeMath.NgFrac(100, 5));
        Assert.Equal(1.0, OeeMath.NgFrac(12, 28));   // FiSMaC logged more NG than pieces
        Assert.Equal(0, OeeMath.NgFrac(0, 3));
    }

    [Fact]
    public void Why_not_producing_names_the_stop_or_no_input()
    {
        Assert.Null(OeeMath.WhyCode("RUN", 1));
        Assert.Equal(1, OeeMath.WhyCode("STOP", 1));      // M/C BREAK DOWN just recorded
        Assert.Equal(15, OeeMath.WhyCode("IDLE", 15));    // PLAN DOWNTIME
        Assert.Equal(16, OeeMath.WhyCode("STOP", 0));     // a RUN row closed, the stop is not recorded yet -> NO INPUT
        Assert.Null(OeeMath.WhyCode("IDLE", null));       // nothing known
    }

    [Fact]
    public void T13_and_next_shift_T1_collide_and_keep_the_larger_count()
    {
        Assert.Equal((158, 60), OeeMath.MergeSlot(null, 158, 60));
        Assert.Equal((158, 60), OeeMath.MergeSlot((158, 60), 0, 0));   // T13 of the day row read after T1 of the night row
        Assert.Equal((158, 60), OeeMath.MergeSlot((0, 0), 158, 60));
    }
    [Fact]
    public void Open_state_counts_up_to_now_in_the_current_shift()
    {
        var f = new DateTime(2026, 12, 13, 20, 0, 0); var t = f.AddHours(12); var now = f.AddHours(2).AddMinutes(41);
        var lastEnd = f.AddHours(2).AddMinutes(39).AddSeconds(11);   // Press 2 Zone M: NO INPUT row closed 22:39:11, running since
        Assert.Equal((lastEnd, now, 0), OeeMath.OpenSegment("RUN", lastEnd, 16, f, t, now));
        Assert.Equal((lastEnd, now, 1), OeeMath.OpenSegment("STOP", lastEnd, 1, f, t, now));     // stop still open
        Assert.Equal((lastEnd, now, 16), OeeMath.OpenSegment("STOP", lastEnd, 0, f, t, now));    // after a RUN row -> NO INPUT
        Assert.Equal((f, now, 0), OeeMath.OpenSegment("RUN", f.AddHours(-3), 16, f, t, now));    // last row in the previous shift -> from shift start
        Assert.Null(OeeMath.OpenSegment("IDLE", lastEnd, 15, f, t, now));
        Assert.Null(OeeMath.OpenSegment("RUN", lastEnd, 0, f, t, t.AddHours(1)));                // past shift: rows are complete
        Assert.Null(OeeMath.OpenSegment("STOP", null, null, f, t, now));                         // nothing known
    }

    [Fact]
    public void Long_run_after_a_stop_stays_RUN_until_a_whole_hour_has_no_pieces()
    {
        // Pipe Rb 053y 2026-12-21: SET UP row closed 08:28:04, RUN since (FiSMaC :7008 code 0), no new row -> the old 60 min rule said STOP at 09:28
        var d = new DateTime(2026, 12, 21); var stopEnd = d.AddHours(8).AddMinutes(28).AddSeconds(4);
        var h8 = (d.AddHours(8), 35);
        Assert.True(OeeMath.StillRunning(stopEnd, d.AddHours(9).AddMinutes(53), new[] { h8 }, d.AddHours(9)));                          // 85 min later, no whole hour yet
        Assert.True(OeeMath.StillRunning(stopEnd, d.AddHours(12).AddMinutes(5), new[] { h8, (d.AddHours(9), 68), (d.AddHours(10), 67), (d.AddHours(11), 65) }, d.AddHours(12)));
        Assert.True(OeeMath.StillRunning(stopEnd, d.AddHours(10).AddMinutes(5), new[] { h8 }, d.AddHours(10)));                          // 09-10 count not synced yet = unknown
        Assert.False(OeeMath.StillRunning(stopEnd, d.AddHours(10).AddMinutes(5), new[] { h8, (d.AddHours(9), 0) }, d.AddHours(10)));     // a whole hour without a piece = the source says stopped
        Assert.True(OeeMath.StillRunning(stopEnd, d.AddHours(11).AddMinutes(5), new[] { (d.AddHours(9), 0), (d.AddHours(10), 12) }, d.AddHours(11)));   // pieces again
        Assert.True(OeeMath.StillRunning(stopEnd, d.AddHours(11).AddMinutes(3), new[] { h8, (d.AddHours(9), 66), (d.AddHours(10), 0) }, d.AddHours(10)));   // 10-11 slot exists with Act 0 but FiSMaC wrote only up to 10:00 = not synced yet, stay RUN
        Assert.True(OeeMath.StillRunning(stopEnd, d.AddHours(9).AddMinutes(5), new[] { (d.AddHours(8), 0) }, d.AddHours(9)));           // hour 08-09 holds the stop itself: not a verdict
    }

    [Fact]
    public void Performance_uses_run_time_up_to_the_latest_pcs_only()
    {
        var f = new DateTime(2026, 12, 13, 20, 0, 0); var pcsAt = f.AddHours(2);
        var rows = new[] { (f, f.AddHours(1), 0), (f.AddHours(1), f.AddHours(1.5), 1), (f.AddHours(1.5), f.AddHours(2.5), 0) };
        Assert.Equal(5400, OeeMath.RunUntil(rows, f, pcsAt));     // 1 h + 0.5 h RUN before 22:00, the 0.5 h after waits for its pieces
        Assert.Equal(0, OeeMath.RunUntil(rows, f, null));
        // A grows with the open RUN (2 h of 2.5 h) while P stays 141 pcs x 20 s / 1.5 h
        var k = OeeMath.Calc(7200, 9000, 141 * 20, 141, 0, 5400);
        Assert.Equal(0.8, k.A);
        Assert.Equal(0.5222, k.P);
        Assert.Null(OeeMath.Calc(600, 600, 0, 0, 0, 0).P);         // first hour, no pieces reported yet -> unknown, not 0
    }
}

// break schedule (bk_data minutes after midnight) laid over a shift window
public class OeeBreaksTests
{
    [Fact]
    public void Night_shift_gets_breaks_of_both_days_clipped()
    {
        var sched = new[] { (0, 60), (300, 315), (480, 490), (720, 780), (1020, 1035), (3857, 12313) };   // last = junk row
        var b = OeeMath.Breaks(sched, new DateTime(2026, 12, 13, 20, 0, 0), new DateTime(2026, 12, 14, 8, 0, 0));
        Assert.Equal(new[] { (new DateTime(2026, 12, 14, 0, 0, 0), new DateTime(2026, 12, 14, 1, 0, 0)), (new DateTime(2026, 12, 14, 5, 0, 0), new DateTime(2026, 12, 14, 5, 15, 0)) }, b);
    }

    [Fact]
    public void Break_crossing_window_edge_is_clipped()
    {
        var b = OeeMath.Breaks(new[] { (480, 490) }, new DateTime(2026, 12, 14, 8, 5, 0), new DateTime(2026, 12, 14, 20, 0, 0));
        Assert.Equal(new[] { (new DateTime(2026, 12, 14, 8, 5, 0), new DateTime(2026, 12, 14, 8, 10, 0)) }, b);
    }
}
