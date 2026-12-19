using Dapper;

namespace Nexus.Services;

// NPI DASHBOARD (R9 KPIs). Whole-set queries (no per-project loop); symbols/NG/ready come from NpiPrepRules.
public sealed class NpiDashboardService
{
    sealed class ProjRow { public int ProjectId { get; set; } public string ProjectName { get; set; } public string CustomerCode { get; set; } public string CustomerName { get; set; } public string ModelCode { get; set; }
        public string Status { get; set; } public string LeaderUserId { get; set; } public DateTime? StartDate { get; set; } public DateTime? EndDate { get; set; }
        public decimal TargetSpttPct { get; set; } public int? TargetPrepPn { get; set; } public int TargetAccuracyNg { get; set; } }
    sealed class TaskAgg { public int ProjectId { get; set; } public int Stage { get; set; } public int Active { get; set; } public int Accepted { get; set; } public int Late { get; set; } public int Due7 { get; set; } public int Due14 { get; set; } }

    object Build(Microsoft.Data.SqlClient.SqlConnection c, int[] ids, List<ProjRow> projs)
    {
        var today = DateTime.Today; int risk = NpiPrepService.AtRiskDays(c);
        var tasks = c.Query<TaskAgg>(@"SELECT ProjectID ProjectId, Stage, COUNT(*) Active, SUM(CASE WHEN Status = 'ACCEPTED' THEN 1 ELSE 0 END) Accepted,
              SUM(CASE WHEN Status <> 'ACCEPTED' AND COALESCE(ReviseDate, FinishDate) < @today THEN 1 ELSE 0 END) Late,
              SUM(CASE WHEN Status <> 'ACCEPTED' AND COALESCE(ReviseDate, FinishDate) >= @today AND COALESCE(ReviseDate, FinishDate) <= DATEADD(DAY, 7, @today) THEN 1 ELSE 0 END) Due7,
              SUM(CASE WHEN Status <> 'ACCEPTED' AND COALESCE(ReviseDate, FinishDate) >= @today AND COALESCE(ReviseDate, FinishDate) <= DATEADD(DAY, 14, @today) THEN 1 ELSE 0 END) Due14
            FROM NPI.Tasks WHERE IsDeleted = 0 AND ProjectID IN @ids GROUP BY ProjectID, Stage", new { ids, today }).ToList();
        var parts = c.Query("SELECT NpiPartID, ProjectID, PartNo, PartName FROM NPI.Parts WHERE IsDeleted = 0 AND ProjectID IN @ids ORDER BY SortNo, NpiPartID", new { ids }).ToList();
        var items = c.Query<NpiPrepService.Row>(NpiPrepService.ItemSql + "IN @ids", new { ids }).ToList();
        var acc = c.Query(@"SELECT k.NpiPartID, k.Stage, k.TargetPct, k.ActualPct FROM NPI.AccuracyChecks k JOIN NPI.Parts p ON p.NpiPartID = k.NpiPartID WHERE p.IsDeleted = 0 AND p.ProjectID IN @ids", new { ids }).ToList();
        var top = c.Query("SELECT ProblemID, ProjectID, Title, DueDate FROM NPI.Problems WHERE ProjectID IN @ids AND IsDeleted = 0 AND IsTopIssue = 1 AND Status <> 'COMPLETED' ORDER BY DueDate, ProblemID", new { ids }).ToList();
        var shaped = NpiPrepService.Shape(parts, items, risk, today).Cast<dynamic>().ToDictionary(x => (int)x.npiPartId);
        var ng = acc.GroupBy(k => (int)k.NpiPartID).Where(g => NpiPrepRules.IsNg(g.Select(k => ((string)k.Stage, (decimal)k.TargetPct, (decimal?)k.ActualPct)))).Select(g => g.Key).ToHashSet();

        var list = projs.Select(p =>
        {
            var mine = parts.Where(x => (int)x.ProjectID == p.ProjectId).ToList();
            var sh = mine.Select(x => shaped[(int)x.NpiPartID]).ToList();
            var tk = tasks.Where(t => t.ProjectId == p.ProjectId).ToList();
            int active = tk.Sum(t => t.Active), accepted = tk.Sum(t => t.Accepted);
            var tp = top.Where(t => (int)t.ProjectID == p.ProjectId).ToList();
            return new
            {
                projectId = p.ProjectId, projectName = p.ProjectName, customerCode = p.CustomerCode, customerName = p.CustomerName, modelCode = p.ModelCode, status = p.Status, leaderUserId = p.LeaderUserId, p.StartDate, p.EndDate,
                targets = new { spttPct = p.TargetSpttPct, prepPn = p.TargetPrepPn, accuracyNg = p.TargetAccuracyNg },
                sptt = new[] { 1, 2, 3, 4 }.Select(s => { var t = tk.FirstOrDefault(x => x.Stage == s); int a = t?.Active ?? 0, d = t?.Accepted ?? 0; return new { stage = s, active = a, accepted = d, pct = a == 0 ? 0m : Math.Round(100m * d / a, 1) }; }),
                spttPct = active == 0 ? 0m : Math.Round(100m * accepted / active, 1), tasksActive = active, tasksAccepted = accepted,
                late = tk.Sum(t => t.Late), due7 = tk.Sum(t => t.Due7), due14 = tk.Sum(t => t.Due14),
                prep = new
                {
                    parts = mine.Count, ready = sh.Count(x => (bool)x.ready),
                    milestones = new[] { "TOOLING" }.Concat(NpiPrepRules.Milestones).Select(m => new { milestone = m,
                        symbol = NpiPrepRules.Worst(sh.SelectMany(x => (IEnumerable<dynamic>)x.milestones).Where(y => (string)y.milestone == m).Select(y => (string)y.symbol)) })
                },
                ngParts = mine.Count(x => ng.Contains((int)x.NpiPartID)),
                topIssueCount = tp.Count, topIssues = tp.Take(3).Select(t => new { problemId = (int)t.ProblemID, title = (string)t.Title, dueDate = (DateTime?)t.DueDate })
            };
        }).ToList();
        return new { asOf = today, atRiskDays = risk, projects = list };
    }

    const string ProjSql = @"SELECT p.ProjectID ProjectId, p.ProjectName, p.CustomerCode, ISNULL(NULLIF(LTRIM(RTRIM(c.CustomerName)), ''), p.CustomerCode) CustomerName, p.ModelCode, p.Status, p.LeaderUserID LeaderUserId,
        p.StartDate, p.EndDate, p.TargetSpttPct, p.TargetPrepPn, p.TargetAccuracyNg FROM NPI.Projects p LEFT JOIN Master.Customers c ON c.CustomerCode = p.CustomerCode WHERE p.IsDeleted = 0 ";

    // dashboard grouped by customer -> projects (the screen groups models itself)
    public object Customers(string customer)
    {
        using var c = NpiPartsService.Open();
        string cu = string.IsNullOrWhiteSpace(customer) ? null : customer.Trim();
        var projs = c.Query<ProjRow>(ProjSql + "AND (@cu IS NULL OR p.CustomerCode = @cu) ORDER BY p.CustomerCode, p.ModelCode, p.ProjectName", new { cu }).ToList();
        if (projs.Count == 0) return new { asOf = DateTime.Today, atRiskDays = NpiPrepService.AtRiskDays(c), customers = Array.Empty<object>() };
        dynamic all = Build(c, projs.Select(p => p.ProjectId).ToArray(), projs);
        var byCust = ((IEnumerable<dynamic>)all.projects).GroupBy(p => (string)p.customerCode).Select(g => new { customerCode = g.Key, customerName = (string)g.First().customerName,
            modelCount = g.Select(p => (string)p.modelCode).Distinct().Count(), projectCount = g.Count(), projects = g.ToList() });
        return new { asOf = (DateTime)all.asOf, atRiskDays = (int)all.atRiskDays, customers = byCust };
    }

    // project drill: the summary + parts with milestone symbols + NG parts + late tasks + top issues
    public object Project(int projectId)
    {
        using var c = NpiPartsService.Open();
        var projs = c.Query<ProjRow>(ProjSql + "AND p.ProjectID = @projectId", new { projectId }).ToList();
        if (projs.Count == 0) throw NpiPartsService.Bad("ไม่พบโครงการนี้");
        dynamic all = Build(c, new[] { projectId }, projs);
        var late = c.Query(@"SELECT TOP 30 t.TaskID, t.Stage, t.TaskTitle, t.ResponseUserID, COALESCE(t.ReviseDate, t.FinishDate) Deadline, t.Status FROM NPI.Tasks t
            WHERE t.ProjectID = @projectId AND t.IsDeleted = 0 AND t.Status <> 'ACCEPTED' AND COALESCE(t.ReviseDate, t.FinishDate) < @today ORDER BY Deadline", new { projectId, today = DateTime.Today });
        var issues = new NpiProblemsService().List(projectId, null, null).Where(x => ((dynamic)x).isTopIssue == true && ((dynamic)x).status != "COMPLETED");
        return new { summary = Enumerable.First((IEnumerable<dynamic>)all.projects), prep = new NpiPrepService().Get(projectId), accuracy = new NpiAccuracyService().Get(projectId), lateTasks = late, topIssues = issues };
    }
}
