using Nexus.Services;
using Xunit;
using static Nexus.Services.MfgDashRules;

namespace CHR.Nexus.Api.Tests;

// PLAN-1205 T1: production dashboard OEE math, hour split of a live segment, order WHY line
public class MfgDashboardRulesTests
{
    private static readonly DateTime Day = new(2026, 12, 4);

    [Fact]
    public void Oee_leaves_break_out_of_planned_time_and_multiplies_a_p_q()
    {
        // RUN 6 h, REPAIR 1 h, IDLE 1 h (BREAK not passed in planned) · 90 FG + 10 NG of 125 ideal
        var r = Oee(runSec: 6 * 3600, plannedSec: 8 * 3600, fg: 90, ng: 10, idealPcs: 125);
        Assert.Equal(0.75, r.Availability);
        Assert.Equal(0.8, r.Performance);
        Assert.Equal(0.9, r.Quality);
        Assert.Equal(0.54, r.Oee);
    }

    [Fact]
    public void Oee_is_null_when_a_part_has_no_data_and_performance_is_capped()
    {
        var none = Oee(0, 0, 0, 0, 0);
        Assert.Null(none.Availability);
        Assert.Null(none.Quality);
        Assert.Null(none.Oee);
        Assert.Equal(1, Oee(3600, 3600, 200, 0, 100).Performance);
    }

    [Fact]
    public void Best_rate_ignores_short_hours()
    {
        // 300 s with 50 pcs is too short to judge; best real hour = 120 pcs / 3600 s
        Assert.Equal(120.0 / 3600, BestRate(new (long, long)[] { (3600, 100), (3600, 120), (300, 50) }), 6);
        Assert.Equal(0, BestRate(Array.Empty<(long, long)>()));
    }

    [Fact]
    public void Split_hours_spreads_a_segment_and_clips_to_the_day()
    {
        var s = SplitHours(Day.AddHours(8).AddMinutes(30), Day.AddHours(10).AddMinutes(15), Day).ToList();
        Assert.Equal(new[] { (8, 1800L), (9, 3600L), (10, 900L) }, s);
        var clipped = SplitHours(Day.AddMinutes(-10), Day.AddMinutes(5), Day).ToList();
        Assert.Equal(new[] { (0, 300L) }, clipped);
    }

    [Fact]
    public void Why_lists_late_start_top_losses_with_reason_and_ng()
    {
        var loss = new[]
        {
            new LossItem("REPAIR", "M/C BREAK DOWN", "มอเตอร์ไหม้", 2700),
            new LossItem("REPAIR", "M/C BREAK DOWN", "ไฟดับ", 600),
            new LossItem("BREAK", null, null, 1200),
            new LossItem("IDLE", null, null, 30), // < 1 min: skipped
        };
        var ng = new[] { new NgItem("QUALITY DOWNTIME", "รอยบุบ", 8), new NgItem(null, null, 4) };
        var w = Why(Day.AddHours(12), Day.AddHours(8), Day.AddHours(10), false, 100, loss, ng);
        Assert.Equal("เริ่มช้ากว่าแผน 2 ชม. · REPAIR 55 นาที (M/C BREAK DOWN: มอเตอร์ไหม้) · BREAK 20 นาที · NG 12 ชิ้น (QUALITY DOWNTIME: รอยบุบ)", w);
    }

    [Fact]
    public void Why_flags_not_started_and_says_ok_when_nothing_recorded()
    {
        Assert.Equal("ยังไม่เริ่ม · เลยเวลาแผน 1 ชม. 30 นาที", Why(Day.AddHours(9).AddMinutes(30), Day.AddHours(8), null, false, 50, [], []));
        Assert.Equal("ไม่มีปัญหาที่บันทึกไว้", Why(Day.AddHours(9), null, Day.AddHours(8), false, 50, [], []));
        Assert.Equal("ผลิตครบ ไม่มีปัญหาที่บันทึกไว้", Why(Day.AddHours(9), Day.AddHours(8), Day.AddHours(8).AddMinutes(5), true, 0, [], []));
    }

    [Fact]
    public void Reliability_averages_repair_and_run_time_per_breakdown_and_is_null_without_one()
    {
        // RUN 6 h, 3 repairs totalling 45 min -> MTTR 15 min, MTBF 2 h
        var r = Reliability(6 * 3600, 45 * 60, 3);
        Assert.Equal(15 * 60, r.MttrSec);
        Assert.Equal(2 * 3600, r.MtbfSec);
        Assert.Equal(3, r.Failures);
        var none = Reliability(6 * 3600, 0, 0);
        Assert.Null(none.MttrSec);
        Assert.Null(none.MtbfSec);
    }
}
