namespace Nexus.Services;

// 📊 PRODUCTION DASHBOARD pure rules (unit-tested in MfgDashboardRulesTests): OEE math, hour split of a live segment, the order "WHY" text
public static class MfgDashRules
{
    public sealed record OeeResult(double? Availability, double? Performance, double? Quality, double? Oee);

    /// <summary>
    /// OEE-style score, every part 0..1 (null = no data):
    ///   availability = RUN / planned time (RUN + REPAIR + CHANGEOVER + IDLE; BREAK is a planned stop and is left out)
    ///   performance  = pieces made / ideal pieces (best demonstrated rate x RUN time, there is no standard cycle time yet) - capped at 1
    ///   quality      = FG / (FG + NG) · OEE = A x P x Q (only when all three are known)
    /// </summary>
    public static OeeResult Oee(long runSec, long plannedSec, long fg, long ng, double idealPcs)
    {
        double? a = plannedSec > 0 ? Math.Min(1, (double)runSec / plannedSec) : null;
        double? p = idealPcs > 0 ? Math.Min(1, (fg + ng) / idealPcs) : null;
        double? q = fg + ng > 0 ? (double)fg / (fg + ng) : null;
        double? o = a.HasValue && p.HasValue && q.HasValue ? a * p * q : null;
        return new OeeResult(R(a), R(p), R(q), R(o));
    }
    private static double? R(double? v) => v.HasValue ? Math.Round(v.Value, 4) : null;

    /// <summary>best pieces per RUN-second of one point over its hours (hours with less than minRunSec of RUN are ignored as too short to judge)</summary>
    public static double BestRate(IEnumerable<(long RunSec, long Pcs)> hours, long minRunSec = 600) =>
        hours.Where(h => h.RunSec >= minRunSec && h.Pcs > 0).Select(h => (double)h.Pcs / h.RunSec).DefaultIfEmpty(0).Max();

    /// <summary>seconds of [start, end) that fall in each clock hour of `day` (segment clipped to the day)</summary>
    public static IEnumerable<(int Hour, long Sec)> SplitHours(DateTime start, DateTime end, DateTime day)
    {
        DateTime from = day.Date, to = from.AddDays(1);
        if (start < from) start = from;
        if (end > to) end = to;
        for (var t = start; t < end;)
        {
            var next = t.Date.AddHours(t.Hour + 1);
            var stop = next < end ? next : end;
            yield return (t.Hour, (long)(stop - t).TotalSeconds);
            t = stop;
        }
    }

    public sealed record Reliab(long? MttrSec, long? MtbfSec, int Failures);

    /// <summary>MTTR = REPAIR time / repairs · MTBF = RUN time / repairs (both null with no repair: no breakdown = nothing to average)</summary>
    public static Reliab Reliability(long runSec, long repairSec, int repairs) =>
        repairs <= 0 ? new(null, null, 0) : new(repairSec / repairs, runSec / repairs, repairs);

    public sealed record LossItem(string Kind, string Group, string Reason, long Sec);
    public sealed record NgItem(string Group, string Reason, long Pcs);

    private static readonly string[] LossKinds = { "REPAIR", "CHANGEOVER", "BREAK", "IDLE" };

    /// <summary>
    /// short Thai "why" line for one Kanban order, built only from recorded facts (no guessing):
    ///   late start vs PlannedStart (> 15 min) · not started although the plan time passed · top 2 loss kinds with their main reason · NG pcs with the main reason
    /// </summary>
    public static string Why(DateTime now, DateTime? plannedStart, DateTime? firstAt, bool done, long remaining, IEnumerable<LossItem> loss, IEnumerable<NgItem> ng)
    {
        var parts = new List<string>();
        if (plannedStart is DateTime ps)
        {
            if (firstAt is DateTime fa && (fa - ps).TotalMinutes > 15) parts.Add($"เริ่มช้ากว่าแผน {Dur((long)(fa - ps).TotalSeconds)}");
            else if (firstAt == null && !done && (now - ps).TotalMinutes > 15) parts.Add($"ยังไม่เริ่ม · เลยเวลาแผน {Dur((long)(now - ps).TotalSeconds)}");
        }
        var l = loss.ToList();
        foreach (var k in LossKinds.Select(k => (k, sec: l.Where(x => x.Kind == k).Sum(x => x.Sec))).Where(x => x.sec >= 60).OrderByDescending(x => x.sec).Take(2))
        {
            var top = l.Where(x => x.Kind == k.k && !string.IsNullOrWhiteSpace(x.Reason)).GroupBy(x => (x.Group, x.Reason)).OrderByDescending(g => g.Sum(x => x.Sec)).FirstOrDefault()?.Key;
            parts.Add($"{k.k} {Dur(k.sec)}" + (top is { } t ? $" ({Label(t.Group, t.Reason)})" : ""));
        }
        var n = ng.ToList();
        long ngPcs = n.Sum(x => x.Pcs);
        if (ngPcs > 0)
        {
            var top = n.Where(x => !string.IsNullOrWhiteSpace(x.Reason) || !string.IsNullOrWhiteSpace(x.Group)).GroupBy(x => (x.Group, x.Reason)).OrderByDescending(g => g.Sum(x => x.Pcs)).FirstOrDefault()?.Key;
            parts.Add($"NG {ngPcs:N0} ชิ้น" + (top is { } t ? $" ({Label(t.Group, t.Reason)})" : ""));
        }
        if (parts.Count == 0) return done ? "ผลิตครบ ไม่มีปัญหาที่บันทึกไว้" : remaining > 0 ? "ไม่มีปัญหาที่บันทึกไว้" : "ผลิตครบ";
        return string.Join(" · ", parts);
    }

    private static string Label(string g, string r) => string.IsNullOrWhiteSpace(g) ? r : string.IsNullOrWhiteSpace(r) ? g : $"{g}: {r}";

    /// <summary>"45 นาที" · "2 ชม." · "2 ชม. 5 นาที"</summary>
    public static string Dur(long sec)
    {
        long m = (long)Math.Round(sec / 60.0), h = m / 60;
        m %= 60;
        return h == 0 ? $"{m} นาที" : m == 0 ? $"{h} ชม." : $"{h} ชม. {m} นาที";
    }
}
