namespace Nexus.Services;

// NPI core DTOs (projects / tasks / files / setup). JSON is camelCase via the default API options; ids keep their DB casing (TaskID -> taskID).
// Shared by NpiController (backend-1) and the prep / dashboard services (backend-2).

public sealed class NpiProjectIn
{
    public string ProjectName { get; set; }
    public string Description { get; set; }
    public string ProjectType { get; set; }
    public string CustomerCode { get; set; }
    public string ModelCode { get; set; }
    public string LeaderUserID { get; set; }
    public List<string> MemberUserIDs { get; set; }
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public decimal? TargetSpttPct { get; set; }
    public int? TargetPrepPn { get; set; }
    public int? TargetAccuracyNg { get; set; }
}

public sealed class NpiProjectRow
{
    public int ProjectID { get; set; }
    public string ProjectName { get; set; }
    public string Description { get; set; }
    public string ProjectType { get; set; }
    public string CustomerCode { get; set; }
    public string CustomerName { get; set; }
    public string ModelCode { get; set; }
    public string LeaderUserID { get; set; }
    public string LeaderName { get; set; }
    public List<string> MemberUserIDs { get; set; } = new();
    public List<string> MemberNames { get; set; } = new();
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public string Status { get; set; }
    public decimal TargetSpttPct { get; set; }
    public int? TargetPrepPn { get; set; }
    public int TargetAccuracyNg { get; set; }
    public string ImageFileName { get; set; }
    public decimal SpttPct { get; set; }
    public DateTime UpdatedAt { get; set; }
    public string UpdatedBy { get; set; }
    public string UpdatedByName { get; set; }
}

public sealed class NpiTaskRow
{
    public int TaskID { get; set; }
    public int ProjectID { get; set; }
    public int? TemplateID { get; set; }
    public int Stage { get; set; }
    public string SectionName { get; set; }
    public int SortNo { get; set; }
    public string TaskTitle { get; set; }
    public string Depts { get; set; }
    public int? NpiPartID { get; set; }
    public DateTime? StartDate { get; set; }
    public DateTime? FinishDate { get; set; }
    public DateTime? ReviseDate { get; set; }
    public string ResponseUserID { get; set; }
    public string ResponseName { get; set; }
    public int Progress { get; set; }
    public string Status { get; set; }
    public int RevisionNo { get; set; }
    public int EvidenceCount { get; set; }
    public int ExamCount { get; set; }
    public DateTime? LastStatusAt { get; set; }
    public string LastStatusBy { get; set; }
    public string LastStatusByName { get; set; }
    public string LastRemark { get; set; }      // newest history remark (reject reason) - null once a later action has none
    public string SubmittedBy { get; set; }     // sender of the current revision (self-approval check)
    public DateTime? FirstSubmitAt { get; set; } // on-time KPI
    public byte[] Ver { get; set; }              // rowversion -> base64 in JSON
}

// PUT tasks/{id}: full replace of the editable fields
public sealed class NpiTaskIn
{
    public string Ver { get; set; }
    public DateTime? StartDate { get; set; }
    public DateTime? FinishDate { get; set; }
    public DateTime? ReviseDate { get; set; }
    public string ResponseUserID { get; set; }
    public int Progress { get; set; }
    public int? NpiPartID { get; set; }
}

// POST projects/{id}/tasks: extra task outside the template
public sealed class NpiNewTaskIn
{
    public int Stage { get; set; }
    public string SectionName { get; set; }
    public string TaskTitle { get; set; }
    public string Depts { get; set; }
    public int? SortNo { get; set; }
}

// POST tasks/{id}/send|accept|reject|reopen
public sealed class NpiActionIn
{
    public string Ver { get; set; }
    public string Remark { get; set; }
}

public sealed class NpiHistoryRow
{
    public int HistoryID { get; set; }
    public int TaskID { get; set; }
    public int RevisionNo { get; set; }
    public string Action { get; set; }
    public string Remark { get; set; }
    public int Progress { get; set; }
    public string ByUserID { get; set; }
    public string ByName { get; set; }
    public DateTime At { get; set; }
}

public sealed class NpiFileRow
{
    public int FileID { get; set; }
    public int ProjectID { get; set; }
    public int? TaskID { get; set; }
    public int? NpiPartID { get; set; }
    public int? ProblemID { get; set; }
    public int? CheckID { get; set; }
    public string Kind { get; set; }
    public int RevisionNo { get; set; }
    public string FileName { get; set; }
    public long SizeBytes { get; set; }
    public string UploadedBy { get; set; }
    public string UploadedByName { get; set; }
    public DateTime UploadedAt { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public string StoredPath { get; set; }
}

public sealed class NpiTemplateRow
{
    public int TemplateID { get; set; }
    public int Stage { get; set; }
    public string SectionName { get; set; }
    public int SortNo { get; set; }
    public string TaskTitle { get; set; }
    public string Depts { get; set; }
    public bool IsActive { get; set; }
}

public sealed class NpiSymbolRow
{
    public string Code { get; set; }
    public string Label { get; set; }
    public string LabelTh { get; set; }
    public string Shape { get; set; }
    public string Color { get; set; }
    public int SortNo { get; set; }
    public int? AtRiskDays { get; set; }
}

public sealed class NpiUserOpt
{
    public string UserID { get; set; }
    public string FullName { get; set; }
    public string Position { get; set; }
    public string Department { get; set; }
    public string Division { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public string Section { get; set; }
}

public sealed class NpiStageStat { public int Stage { get; set; } public int Total { get; set; } public int Accepted { get; set; } public decimal Pct { get; set; } public int Late { get; set; } }

public sealed class NpiProjectKpi
{
    public NpiProjectRow Project { get; set; }
    public List<NpiStageStat> Stages { get; set; }
    public int TasksTotal { get; set; }
    public int TasksAccepted { get; set; }
    public int OnTime { get; set; }
    public int Late { get; set; }
    public int AtRisk { get; set; }
    public int NotStarted { get; set; }
    public int PrepPnDone { get; set; }
    public int PrepPnTotal { get; set; }
    public int AccuracyOk { get; set; }
    public int AccuracyNg { get; set; }
    public int AccuracyWaiting { get; set; }
}

// review queue / bell NPISIGN row
public sealed record NpiReviewItem(NpiTaskRow Task, string ProjectName, string CustomerCode, string CustomerName, string SubmittedByName, DateTime? SubmittedAt,
                                   string LeaderUserID, string LeaderName);

// GET sign/results + bell NPIDONE row: a decision on one of my SENDs
public sealed class NpiSignResult
{
    public int HistoryID { get; set; }
    public int TaskID { get; set; }
    public int ProjectID { get; set; }
    public string ProjectName { get; set; }
    public int Stage { get; set; }
    public string TaskTitle { get; set; }
    public int RevisionNo { get; set; }
    public string Action { get; set; }
    public string Remark { get; set; }
    public string ByUserID { get; set; }
    public string ByName { get; set; }
    public DateTime At { get; set; }
}

// 409 = the row changed since the client read it (Ver mismatch): ask the user to RELOAD
public sealed class NpiConflictException : Exception
{
    public NpiConflictException() : base("มีผู้อื่นแก้ไขรายการนี้แล้ว — โหลดใหม่") { }
}
