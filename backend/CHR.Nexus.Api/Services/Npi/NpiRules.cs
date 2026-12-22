namespace Nexus.Services;

// NPI status + approval rules (PLAN-npi section 3 R1-R9 + section 9 decisions). Pure functions, unit tested in NpiRulesTests.
public static class NpiRules
{
    public static readonly string[] Depts = { "RD", "MKT", "PE", "DIE", "ENG", "PRESS", "QC", "QA", "PD", "ASSY", "PC", "MT" };
    public static readonly string[] ProjectTypes = { "NEW_MODEL", "EOP_CHANGE" };
    public static readonly int[] ProgressSteps = { 0, 25, 50, 75, 100 };
    public static readonly string[] FileKinds = { "EVIDENCE", "EXAM", "IMAGE", "MODEL" };

    /// <summary>comma dept codes -> clean "PE,ENG" (null = empty); throws Thai message on an unknown code</summary>
    public static string CleanDepts(string s)
    {
        var list = (s ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                            .Select(x => x.ToUpperInvariant()).Distinct().ToList();
        var bad = list.Where(x => !Depts.Contains(x)).ToList();
        if (bad.Count > 0) throw new InvalidOperationException("ไม่รู้จักแผนก " + string.Join(", ", bad) + " (ใช้ได้: " + string.Join(" ", Depts) + ")");
        return list.Count == 0 ? null : string.Join(",", list);
    }

    // R1: PLANNING = no task left NOT_STARTED · COMPLETED = every active task ACCEPTED · else IN_PROGRESS
    public static string ProjectStatus(IReadOnlyCollection<string> taskStatuses)
    {
        if (taskStatuses.Count == 0 || taskStatuses.All(s => s == "NOT_STARTED")) return "PLANNING";
        return taskStatuses.All(s => s == "ACCEPTED") ? "COMPLETED" : "IN_PROGRESS";
    }

    // R8: SUBMITTED / ACCEPTED rows are read-only
    public static bool IsLocked(string status) => status is "SUBMITTED" or "ACCEPTED";

    // R2: the first save of progress / dates / evidence moves NOT_STARTED -> IN_PROGRESS; other statuses keep theirs
    public static string StatusAfterEdit(string status) => status == "NOT_STARTED" ? "IN_PROGRESS" : status;

    // R2 transitions: null = not allowed from this status
    public static string Next(string status, string action) => (action, status) switch
    {
        ("SEND", "NOT_STARTED" or "IN_PROGRESS" or "REJECTED") => "SUBMITTED",
        ("ACCEPT", "SUBMITTED") => "ACCEPTED",
        ("REJECT", "SUBMITTED") => "REJECTED",
        ("REOPEN", "ACCEPTED") => "IN_PROGRESS",
        _ => null
    };

    // R3: what is still missing before SEND (Thai, empty = ready)
    public static List<string> SendMissing(DateTime? start, DateTime? finish, string responseUserId, int progress, int evidenceCount, int examCount)
    {
        var m = new List<string>();
        if (start == null) m.Add("วันเริ่ม (START)");
        if (finish == null) m.Add("กำหนดเสร็จ (FINISH)");
        if (string.IsNullOrWhiteSpace(responseUserId)) m.Add("ผู้รับผิดชอบ (RESPONSE)");
        if (progress != 100) m.Add("ความคืบหน้า 100%");
        if (evidenceCount < 1) m.Add("ไฟล์หลักฐาน (EVIDENCE) อย่างน้อย 1 ไฟล์");
        if (examCount < 1) m.Add("เอกสารผลตรวจ PDF (EXAM) อย่างน้อย 1 ไฟล์");
        return m;
    }

    static bool Same(string a, string b) => !string.IsNullOrWhiteSpace(a) && string.Equals(a.Trim(), b?.Trim(), StringComparison.OrdinalIgnoreCase);

    // R4: project members, the Leader or the Response user, with right NpiProject EDIT (NpiAdmin always)
    public static bool CanWork(string uid, bool canEdit, bool isAdmin, string leader, string response, IEnumerable<string> members) =>
        isAdmin || canEdit && (Same(uid, leader) || Same(uid, response) || (members ?? Enumerable.Empty<string>()).Any(m => Same(uid, m)));

    // R5 + decision 1: the project Leader or the task's Response head, with right NpiApprove (NpiAdmin may also act)
    public static bool IsApprover(string uid, bool canApprove, bool isAdmin, string leader, string response) =>
        isAdmin || canApprove && (Same(uid, leader) || Same(uid, response));

    // R5: never the person who sent this revision (applies to NpiAdmin too)
    public static bool IsSelfApproval(string uid, string submittedBy) => Same(uid, submittedBy);
    // ACCEPT: also never someone who uploaded EVIDENCE of the current revision
    public static bool IsSelfApproval(string uid, string submittedBy, IEnumerable<string> evidenceUploaders) =>
        Same(uid, submittedBy) || (evidenceUploaders ?? Enumerable.Empty<string>()).Any(u => Same(uid, u));

    // RESPONSE is the approving head: only the project Leader or NpiAdmin may set / change it (members cannot make themselves approver)
    public static bool CanSetResponse(string uid, bool isAdmin, string leader, string oldResponse, string newResponse) =>
        isAdmin || Same(uid, leader) || string.Equals((oldResponse ?? "").Trim(), (newResponse ?? "").Trim(), StringComparison.OrdinalIgnoreCase);

    // decision 6: the leader must be in the candidate set (same rule for everyone)
    public static bool IsAllowedLeader(string leader, IEnumerable<string> candidates) =>
        (candidates ?? Enumerable.Empty<string>()).Any(c => Same(leader, c));

    // R7: LATE = not ACCEPTED and today > (ReviseDate ?? FinishDate)
    public static DateTime? Deadline(DateTime? finish, DateTime? revise) => revise ?? finish;
    public static bool IsLate(string status, DateTime? finish, DateTime? revise, DateTime today) =>
        status != "ACCEPTED" && Deadline(finish, revise) is { } d && today.Date > d.Date;

    // not late yet, not accepted, deadline within atRiskDays (StatusSymbols AT_RISK)
    public static bool IsAtRisk(string status, DateTime? finish, DateTime? revise, DateTime today, int atRiskDays) =>
        status != "ACCEPTED" && Deadline(finish, revise) is { } d && today.Date <= d.Date && (d.Date - today.Date).TotalDays <= atRiskDays;

    // R9: on time = ACCEPTED with the first SUBMIT on or before the deadline
    public static bool IsOnTime(string status, DateTime? firstSubmit, DateTime? finish, DateTime? revise) =>
        status == "ACCEPTED" && firstSubmit != null && Deadline(finish, revise) is { } d && firstSubmit.Value.Date <= d.Date;

    // R9: stage % = ACCEPTED / active tasks (1 decimal, 0 when no task)
    public static decimal Pct(int accepted, int active) => active <= 0 ? 0 : Math.Round(accepted * 100m / active, 1);

    // the users table mixes "เเ" (two sara e) with "แ" and stray spaces
    // free text going into a chat body must not carry card tokens like [[NPISIGN:1]] (they would render as a fake card)
    public static string StripTokens(string s)
    {
        s = System.Text.RegularExpressions.Regex.Replace(s ?? "", @"\[\[[^\]]*\]\]", "");
        for (string prev = null; prev != s;) { prev = s; s = s.Replace("[[", "[").Replace("]]", "]"); }
        return s.Trim();
    }

    public static string NormThai(string s) => (s ?? "").Replace("เเ", "แ").Replace(" ", "").Trim();
    // PLAN-npi-2 A (นนท์ 2026-12-19): LEADER = every manager / head in any department (หัวหน้า*, *ผู้จัดการ* incl. ผู้ช่วยผู้จัดการ); ประธาน is not
    public static bool IsHeadPosition(string position)
    {
        string p = NormThai(position);
        return p.Contains("หัวหน้า") || p.Contains("ผู้จัดการ");
    }
    public static bool IsLeaderCandidate(string position) => IsHeadPosition(position);

    // RESPONSE POOL (script 193): org = division / section / unit in the pool (no org rows = any org) AND position in the pool (no position rows = any head)
    public static bool IsResponder(string division, string section, string department, string position, IReadOnlyCollection<(string Kind, string Value)> pool)
    {
        pool ??= Array.Empty<(string, string)>();
        bool Has(string kind, string v) { string n = NormThai(v); return n.Length > 0 && pool.Any(r => r.Kind == kind && string.Equals(NormThai(r.Value), n, StringComparison.OrdinalIgnoreCase)); }
        bool orgFree = !pool.Any(r => r.Kind is "DIVISION" or "SECTION" or "UNIT");
        bool org = orgFree || Has("DIVISION", division) || Has("SECTION", section) || Has("UNIT", department);
        bool pos = pool.Any(r => r.Kind == "POSITION") ? Has("POSITION", position) : IsHeadPosition(position);
        return org && pos;
    }

    // SEND notice goes to the project Leader and the task Response head, never back to the sender
    public static List<string> SignRecipients(string leader, string response, string sender) =>
        new[] { leader, response }.Where(u => !string.IsNullOrWhiteSpace(u) && !Same(u, sender))
                                  .Select(u => u.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

    // ACCEPT / REJECT result goes to whoever SENT this revision (not to the judge himself); REOPEN = no message
    public static string ResultRecipient(string action, string submittedBy, string judge) =>
        action is "ACCEPT" or "REJECT" && !string.IsNullOrWhiteSpace(submittedBy) && !Same(submittedBy, judge) ? submittedBy.Trim() : null;
}
