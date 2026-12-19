namespace Nexus.Services;

// NPI prep / accuracy / parts / problems DTOs (PLAN-npi section 2 + 9). JSON is camelCase via the default API options.
public sealed class NpiPartIn { public string PartNo { get; set; } public string PartName { get; set; } public string PartType { get; set; } public int? PartId { get; set; } public int? VolumePerMonth { get; set; } public int? SortNo { get; set; } }
public sealed class NpiPrepIn { public DateTime? PlanStart { get; set; } public DateTime? PlanFinish { get; set; } public DateTime? ActualFinish { get; set; } public int Progress { get; set; } public string Result { get; set; } }
public sealed class NpiAccuracyIn { public DateTime? PlanStart { get; set; } public DateTime? PlanFinish { get; set; } public decimal? TargetPct { get; set; } public decimal? ActualPct { get; set; } public string Remark { get; set; } public string DieValue { get; set; } public string JigValue { get; set; } }
public sealed class NpiProblemIn
{
    public string Area { get; set; } public int? NpiPartId { get; set; } public int? TaskId { get; set; } public int? PrepItemId { get; set; }
    public string Title { get; set; } public string Action { get; set; } public string OwnerUserId { get; set; } public DateTime? DueDate { get; set; }
    public string Status { get; set; } public bool IsTopIssue { get; set; }
}

// pure rules (unit tested in NpiPrepRulesTests) - PLAN-npi R9
public static class NpiPrepRules
{
    public static readonly string[] ToolingKeys = { "DIE", "JIG", "CF", "LAYOUT", "MAT" };
    public static readonly string[] Milestones = { "CV", "SKK", "1A", "MPT", "QCS", "SOP" };
    public static readonly string[] MilestoneKeys = { "PLAN", "COCHECK", "DELIVERY", "AUDIT" };   // items of CV..SOP (sheet columns)
    public static readonly string[] AccuracyStages = { "CV", "SKK", "1A", "MPT", "QCS" };
    public static readonly string[] PartTypes = { "PIPE", "BKT", "OTHER" };
    public static readonly string[] Areas = { "SPTT", "PREP", "ACCURACY" };
    public static readonly string[] ProblemStatuses = { "WAITING", "IN_PROGRESS", "COMPLETED" };
    public static readonly int[] ProgressSteps = { 0, 25, 50, 75, 100 };
    public const int DefaultAtRiskDays = 7;

    // COMPLETED (ActualFinish or PASS) > DELAY (past PlanFinish) > AT_RISK (within atRiskDays of PlanFinish) > ON_TIME (started) > NOT_STARTED
    public static string Symbol(DateTime today, DateTime? planStart, DateTime? planFinish, DateTime? actualFinish, string result, int progress, int atRiskDays = DefaultAtRiskDays)
    {
        if (actualFinish != null || result == "PASS") return "COMPLETED";
        if (planFinish != null && today.Date > planFinish.Value.Date) return "DELAY";
        if (planFinish != null && (planFinish.Value.Date - today.Date).TotalDays <= atRiskDays) return "AT_RISK";
        if (progress > 0 || (planStart != null && today.Date >= planStart.Value.Date)) return "ON_TIME";
        return "NOT_STARTED";
    }

    static int Rank(string s) => s switch { "DELAY" => 4, "AT_RISK" => 3, "NOT_STARTED" => 2, "ON_TIME" => 1, _ => 0 };
    // worst symbol of a set of items (empty = NOT_STARTED)
    public static string Worst(IEnumerable<string> symbols)
    {
        string w = null;
        foreach (var s in symbols) if (w == null || Rank(s) > Rank(w)) w = s;
        return w ?? "NOT_STARTED";
    }

    // a part counts in prep P/N when every milestone is COMPLETED or ON_TIME
    public static bool PartReady(IEnumerable<string> milestoneSymbols)
    {
        int n = 0;
        foreach (var s in milestoneSymbols) { n++; if (s != "COMPLETED" && s != "ON_TIME") return false; }
        return n > 0;
    }

    public static string AccuracyResult(decimal? actual, decimal target) => actual == null ? null : actual >= target ? "PASS" : "NOT_PASS";

    // NG part = the latest stage (CV..QCS order) that has an ActualPct is NOT_PASS
    public static bool IsNg(IEnumerable<(string Stage, decimal Target, decimal? Actual)> checks)
    {
        string res = null; int best = -1;
        foreach (var c in checks)
        {
            int i = Array.IndexOf(AccuracyStages, c.Stage);
            if (c.Actual != null && i > best) { best = i; res = AccuracyResult(c.Actual, c.Target); }
        }
        return res == "NOT_PASS";
    }
}
