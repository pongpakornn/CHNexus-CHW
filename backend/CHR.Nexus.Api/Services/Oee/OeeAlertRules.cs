using System.Globalization;

namespace Nexus.Services;

/// <summary>state still open on a machine (not RUN): Code = stop code shown as the reason on the live card, Start = when it really began (not cut at shift start),
/// Seen = this process saw the machine's pieces move (its RUN / STOP guess is trustworthy before the warm-up)</summary>
public sealed record OeeOpenStop(string Key, string Name, int Code, string Reason, DateTime Start, bool Seen = true);
public sealed record OeeLiveAlerts(DateTime Now, int? LagSec, List<OeeOpenStop> Stops);
public sealed record OeeEvent(string Kind, string MachineKey, string Name, DateTime Start, string Line);

// 🔔 OEE alert rules (pure, unit-tested): which live states are worth a chat card to the Admins, and the once-only claim key
//   BREAKDOWN = machine open state is BREAK DOWN (code 1), at once · STOP = any other unplanned stop (not 15 / 17 / 18, IDLE has no open stop) >= 30 min
//   SYNC = OEE sync has no good tick for > 5 min (then SYNCOK once it is back) · nothing is raised from stale data
public static class OeeAlertRules
{
    public const int StopMinutes = 30, StaleSec = 300, MaxPerMessage = 12, WarmMinutes = 65;
    public const string Breakdown = "BREAKDOWN", Stop = "STOP", Sync = "SYNC", SyncOk = "SYNCOK", Release = "RELEASE";

    private static string Hm(DateTime t) => t.ToString("HH:mm", CultureInfo.InvariantCulture);
    private static string Safe(string s) => (s ?? "").Replace("[[", "[ [");   // a machine name never becomes a chat token

    /// <summary>Kind|Machine|start (invariant: a Thai culture must not turn 2026 into 2569 and split one event into two keys)</summary>
    public static string KeyOf(string kind, string machine, DateTime start) =>
        $"{kind}|{machine ?? "-"}|{start.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture)}";

    public static string ReleaseKey(string version) => $"{Release}|{version}";

    public static bool IsStale(int? lagSec) => lagSec > StaleSec;

    /// <summary>the stop began at the last completed row's end even when that was in an earlier shift -> one key per stop, not per shift</summary>
    public static DateTime RealStart(DateTime openStart, DateTime? lastEnd) => lastEnd is { } le && le < openStart ? le : openStart;

    /// <summary>after a restart the pcs-movement memory is empty: a running machine whose last row is an old stop looks STOP for up to 65 min
    /// -> alert only when the process is warm or this machine's movement was seen</summary>
    public static bool IsWarm(TimeSpan uptime) => uptime.TotalMinutes >= WarmMinutes;

    public static List<OeeEvent> Detect(OeeLiveAlerts a, bool warm = true)
    {
        var list = new List<OeeEvent>();
        if (a == null || IsStale(a.LagSec)) return list;   // stale mirror = states are guesses, the SYNC alert covers it
        foreach (var s in a.Stops.Where(s => warm || s.Seen))
        {
            int min = (int)Math.Max(0, (a.Now - s.Start).TotalMinutes);
            if (s.Code == 1)
                list.Add(new OeeEvent(Breakdown, s.Key, s.Name, s.Start, $"🔴 BREAK DOWN · {Safe(s.Name)} · ตั้งแต่ {Hm(s.Start)} ({min} นาที)"));
            else if (s.Code != 0 && !OeeMath.IsExcluded(s.Code) && min >= StopMinutes)
                list.Add(new OeeEvent(Stop, s.Key, s.Name, s.Start, $"⏱ หยุดนาน {min} นาที · {Safe(s.Name)} · {Safe(s.Reason)} · ตั้งแต่ {Hm(s.Start)}"));
        }
        return list.OrderBy(e => e.Kind == Breakdown ? 0 : 1).ThenBy(e => e.Start).ToList();
    }

    /// <summary>one chat message per batch: a line + [[OEE:m:key]] button per machine (max 12, the rest = one DASHBOARD button) · fits Body NVARCHAR(2000)</summary>
    public static string MachineBody(IReadOnlyList<OeeEvent> ev, DateTime now)
    {
        var sb = new System.Text.StringBuilder($"⚙️ OEE แจ้งเตือนเครื่องจักร {ev.Count} รายการ · {Hm(now)}");
        foreach (var e in ev.Take(MaxPerMessage)) sb.Append('\n').Append(e.Line).Append("\n[[OEE:m:").Append(e.MachineKey).Append("]]");
        if (ev.Count > MaxPerMessage) sb.Append($"\nและอีก {ev.Count - MaxPerMessage} รายการ\n[[OEE:dash]]");
        return sb.ToString();
    }

    public static string StaleBody(DateTime lastOk, int lagSec) =>
        $"⚠️ OEE SYNC ค้าง {lagSec / 60} นาที · ข้อมูลล่าสุด {Hm(lastOk)}\nตรวจเครื่อง SERVER_OEE (.158) / เครือข่าย · ตัวเลขบนจอ OEE ยังไม่อัพเดท\n[[OEE:dash]]";

    public static string RecoveredBody(DateTime since, DateTime now) =>
        $"✅ OEE SYNC กลับมาปกติแล้ว · ค้างตั้งแต่ {Hm(since)} ถึง {Hm(now)}\n[[OEE:dash]]";

    public static string ReleaseBody(string version, IEnumerable<string> lines) =>
        $"🆕 OEE อัพเดทรุ่น {version}\n" + string.Join("\n", lines.Select(l => "• " + Safe(l))) + $"\n[[OEE:release:{version}]]";
}
