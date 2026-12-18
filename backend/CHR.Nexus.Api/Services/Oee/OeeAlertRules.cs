using System.Globalization;

namespace Nexus.Services;

/// <summary>state still open on a machine (not RUN): Code = stop code shown as the reason on the live card, Start = when it really began (not cut at shift start),
/// Seen = this process saw the machine's pieces move (its RUN / STOP guess is trustworthy before the warm-up)</summary>
public sealed record OeeOpenStop(string Key, string Name, int Code, string Reason, DateTime Start, bool Seen = true);
/// <summary>running job of a machine as the live build sees it (current shift) · P = shift P (capped 1.5) · Pp = Production Plan machine code (null = not mapped)
/// Src NEXUS / FIS · Untouched = master CT still the default 3 s · Fraction = master PCS/STROKE is not a whole number · Pcs = pieces this shift · Seen = pieces seen moving here
/// Group = OEE group (1 PRESS 1, 2 PRESS 2) · Dept / PpId = PP machine · ItemId = Machine Products row in use (0 = none)</summary>
public sealed record OeeCtJob(string Key, string Name, string Job, string PartNo, string Pp, double? P, bool CtWarn, double? Ct, int Cav, string Src,
    bool Untouched, long Pcs, bool Seen = true, bool Fraction = false, int Group = 0, string Dept = null, int PpId = 0, int ItemId = 0, string PartCode = null);
// PartCode = the Nexus part code (PartA / PartB / PartCode) of the FiSMaC part no, null = not in MASTER DATA (or ambiguous)
public sealed record OeeLiveAlerts(DateTime Now, int? LagSec, List<OeeOpenStop> Stops, List<OeeCtJob> Jobs = null);
/// <summary>Key = own claim key (CT alerts: one per machine + W/O + case, no start time) · null = KeyOf(Kind, MachineKey, Start)</summary>
public sealed record OeeEvent(string Kind, string MachineKey, string Name, DateTime Start, string Line, string Key = null);

// 🔔 OEE alert rules (pure, unit-tested): which live states are worth a chat card to the Admins, and the once-only claim key
//   BREAKDOWN = machine open state is BREAK DOWN (code 1), at once · STOP = any other unplanned stop (not 15 / 17 / 18, IDLE has no open stop) >= 30 min
//   SYNC = OEE sync has no good tick for > 5 min (then SYNCOK once it is back) · nothing is raised from stale data
//   CT = what an Admin must update in MASTER DATA › PRODUCTION PLAN so P uses a right CT (running jobs with pieces only, once per machine + W/O + case)
public static class OeeAlertRules
{
    public const int StopMinutes = 30, StaleSec = 300, MaxPerMessage = 12, WarmMinutes = 65;
    public const int MaxCtPerMessage = 4, MaxBody = 2000;   // CT line ~180 + go token ~200 + machine token: 4 per message under Body NVARCHAR(2000), the rest next round
    public const string Breakdown = "BREAKDOWN", Stop = "STOP", Sync = "SYNC", SyncOk = "SYNCOK", Release = "RELEASE", Ct = "CT";
    // CT cases: NOPART W/O has no part · NOPP machine not in Production Plan · NOROW no Machine Products row · FRACTION PCS/STROKE not whole
    //   DEFAULT row CT never set (3 s, never edited) · PWARN P > 100 %
    public const string NoPart = "NOPART", NoPp = "NOPP", NoRow = "NOROW", Fraction = "FRACTION", Default = "DEFAULT", PWarn = "PWARN";

    private static string Hm(DateTime t) => t.ToString("HH:mm", CultureInfo.InvariantCulture);
    private static string Safe(string s) => (s ?? "").Replace("[[", "[ [");   // a machine name never becomes a chat token

    /// <summary>Kind|Machine|start (invariant: a Thai culture must not turn 2026 into 2569 and split one event into two keys)</summary>
    public static string KeyOf(string kind, string machine, DateTime start) =>
        $"{kind}|{machine ?? "-"}|{start.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture)}";

    public static string KeyOf(OeeEvent e) => e.Key ?? KeyOf(e.Kind, e.MachineKey, e.Start);

    /// <summary>CT|machine|W/O|case (fits NoticeKey VARCHAR(100): W/O is 14 chars)</summary>
    public static string CtKey(string machine, string job, string kase) => $"{Ct}|{machine ?? "-"}|{job}|{kase}";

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
        return list.OrderBy(e => e.Kind == Breakdown ? 0 : 1).ThenBy(e => e.Start).ToList();   // CT problems: DetectCt (own message, Admins only)
    }

    private static string N1(double v) => v.ToString("0.0", CultureInfo.InvariantCulture);

    /// <summary>CT problems of RUNNING jobs with pieces this shift: one line per machine + W/O + case, saying WHAT to update and WHERE (+ a go button)</summary>
    public static List<OeeEvent> DetectCt(OeeLiveAlerts a, bool warm = true)
    {
        var list = new List<OeeEvent>();
        if (a?.Jobs == null || IsStale(a.LagSec)) return list;
        foreach (var j in a.Jobs.Where(j => (warm || j.Seen) && j.Pcs > 0 && !string.IsNullOrWhiteSpace(j.Job)))
        {
            string part = string.IsNullOrWhiteSpace(j.PartNo) ? null : Safe(j.PartNo.Trim()), name = Safe(j.Name), pp = Safe(j.Pp), wo = Safe(j.Job.Trim());
            string ct = j.Ct is { } c ? N1(c) : "-";
            string add = j.Pp != null && part != null ? GoProducts(j, a.Now, false) : null, edit = j.Pp != null && j.ItemId > 0 ? GoProducts(j, a.Now, true) : null;
            void Add(string kase, string line, string go) => list.Add(new OeeEvent(Ct, j.Key, j.Name, a.Now, go == null ? line : line + "\n" + go, CtKey(j.Key, j.Job.Trim(), kase)));

            if (part == null)
                Add(NoPart, $"❓ W/O {wo} ไม่มี PART NO ใน FiSMaC / ERP · ตรวจ W/O · {name}", null);
            else if (j.Pp == null)
                Add(NoPp, $"🏭 เพิ่มเครื่อง {name} ใน Master Data › Production Plan (Machine STD) แล้วใส่ CT / PCS/STROKE ของ PART {part} ที่ Machine Products · W/O {wo}", GoMachine(j));
            else if (j.Src != "NEXUS" && j.PartCode == null)
                Add(NoRow, $"➕ PART {part} ไม่พบชิ้นงานนี้ใน Master Data · เพิ่มชิ้นงานก่อน แล้วใส่ CT (วินาที/ครั้ง) และ PCS/STROKE ให้เครื่อง {pp} ที่ Machine Products · ตอนนี้ใช้ค่า FiSMaC CT {ct} วิ / {j.Cav} ชิ้น · W/O {wo}", add);
            else if (j.Src != "NEXUS")
                Add(NoRow, $"➕ เพิ่ม PART {part} ให้เครื่อง {pp} ที่ Machine Products: CT (วินาที/ครั้ง) และ PCS/STROKE · ตอนนี้ใช้ค่า FiSMaC CT {ct} วิ / {j.Cav} ชิ้น · W/O {wo}", add);
            else if (j.Fraction)
                Add(Fraction, $"🔢 PCS/STROKE ไม่ใช่จำนวนเต็ม · PART {part} เครื่อง {pp} ที่ Machine Products (ระบบปัดเป็น {j.Cav} ชิ้น) · W/O {wo}", edit ?? add);
            else if (j.Untouched)
                Add(Default, $"✏️ ยืนยัน CT ของ PART {part} เครื่อง {pp} (ยังเป็นค่าเริ่มต้น 3 วิ) · W/O {wo}", edit ?? add);

            if (j.CtWarn)
                Add(PWarn, $"⚠ CT ไม่ตรง: P {Math.Round((j.P ?? 0) * 100)}% · ตรวจ CT / PCS/STROKE ของ PART {part ?? "-"} เครื่อง {(j.Pp != null ? pp : name)} (ตอนนี้ {ct} วิ / {j.Cav} ชิ้น, ที่มา {(j.Src == "NEXUS" ? "MASTER" : "FISMAC")}) · W/O {wo}",
                    edit ?? add ?? (j.Pp == null && part != null ? GoMachine(j) : null));
        }
        return list;
    }

    /// <summary>[[OEE:go:&lt;path&gt;]] button · path escaped as a whole (values inside escaped too) so ':' / ']' never break the token</summary>
    public static string Go(string path) => $"[[OEE:go:{Uri.EscapeDataString(path)}]]";
    private static string E(string v) => Uri.EscapeDataString(v ?? "");

    /// <summary>MACHINE PRODUCTS of the PP machine: edit the row in use, else add the part with the CT / pcs per stroke used now</summary>
    public static string GoProducts(OeeCtJob j, DateTime now, bool edit) =>
        Go($"/master/production-plan/products?dept={E(j.Dept)}&m={j.PpId}&month={now.ToString("yyyy-MM", CultureInfo.InvariantCulture)}"
           + (edit ? $"&edit={j.ItemId}" : $"&add={E(j.PartCode ?? j.PartNo?.Trim())}")   // resolved Nexus code; raw FiSMaC part no only when not found
           + (j.Ct is { } c ? $"&ct={c.ToString("0.###", CultureInfo.InvariantCulture)}" : "") + $"&pcs={j.Cav}");

    /// <summary>machine not in Production Plan: add it (dept guessed from the OEE group)</summary>
    public static string GoMachine(OeeCtJob j) => Go($"/master/production-plan?dept={(j.Group == 2 ? "PRESS2" : "PRESS1")}&add={E(j.Name)}");

    /// <summary>one chat message per batch: a line + [[OEE:m:key]] button per machine (max 12, the rest = one DASHBOARD button) · fits Body NVARCHAR(2000)</summary>
    public static string MachineBody(IReadOnlyList<OeeEvent> ev, DateTime now)
    {
        var sb = new System.Text.StringBuilder($"⚙️ OEE แจ้งเตือนเครื่องจักร {ev.Count} รายการ · {Hm(now)}");
        foreach (var e in ev.Take(MaxPerMessage)) sb.Append('\n').Append(e.Line).Append("\n[[OEE:m:").Append(e.MachineKey).Append("]]");
        if (ev.Count > MaxPerMessage) sb.Append($"\nและอีก {ev.Count - MaxPerMessage} รายการ\n[[OEE:dash]]");
        return sb.ToString();
    }

    private static string CtItem(OeeEvent e) => "\n" + e.Line + "\n[[OEE:m:" + e.MachineKey + "]]";

    /// <summary>the events one CT message can hold (max 4, body under 2000 chars) · claim only these, the rest come next round (45 s)</summary>
    public static List<OeeEvent> CtBatch(IEnumerable<OeeEvent> ev)
    {
        var list = new List<OeeEvent>();
        int len = 60;   // header
        foreach (var e in ev)
        {
            int n = CtItem(e).Length;
            if (list.Count >= MaxCtPerMessage || len + n > MaxBody - 40) break;
            list.Add(e); len += n;
        }
        return list;
    }

    /// <summary>CT batch for the Admins: line (+ go button) + machine button each, max 4 and never over Body NVARCHAR(2000) (a token is never cut)</summary>
    public static string CtBody(IReadOnlyList<OeeEvent> ev, DateTime now)
    {
        var sb = new System.Text.StringBuilder($"📐 OEE ต้องอัพเดท CT {ev.Count} รายการ · {Hm(now)}");
        int shown = 0;
        foreach (var e in ev.Take(MaxCtPerMessage))
        {
            string one = CtItem(e);
            if (sb.Length + one.Length > MaxBody - 40) break;
            sb.Append(one); shown++;
        }
        if (ev.Count > shown) sb.Append($"\nและอีก {ev.Count - shown} รายการ\n[[OEE:dash]]");
        return sb.ToString();
    }

    public static string StaleBody(DateTime lastOk, int lagSec) =>
        $"⚠️ OEE SYNC ค้าง {lagSec / 60} นาที · ข้อมูลล่าสุด {Hm(lastOk)}\nตรวจเครื่อง SERVER_OEE (.158) / เครือข่าย · ตัวเลขบนจอ OEE ยังไม่อัพเดท\n[[OEE:dash]]";

    public static string RecoveredBody(DateTime since, DateTime now) =>
        $"✅ OEE SYNC กลับมาปกติแล้ว · ค้างตั้งแต่ {Hm(since)} ถึง {Hm(now)}\n[[OEE:dash]]";

    public static string ReleaseBody(string version, IEnumerable<string> lines) =>
        $"🆕 OEE อัพเดทรุ่น {version}\n" + string.Join("\n", lines.Select(l => "• " + Safe(l))) + $"\n[[OEE:release:{version}]]";
}
