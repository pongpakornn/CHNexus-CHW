using Dapper;

namespace Nexus.Services;

// Problem list + Top issues (NPI.Problems). DELAY is derived: DueDate < today and not COMPLETED.
public sealed class NpiProblemsService
{
    public List<object> List(int projectId, string area, string status)
    {
        using var c = NpiPartsService.Open();
        NpiPartsService.RequireProject(c, projectId);
        var today = DateTime.Today;
        return c.Query(@"SELECT p.ProblemID, p.Area, p.NpiPartID, pt.PartNo, p.TaskID, p.PrepItemID, p.Title, p.Action, p.OwnerUserID, u.FullName OwnerName, p.DueDate, p.Status, p.IsTopIssue
            FROM NPI.Problems p LEFT JOIN NPI.Parts pt ON pt.NpiPartID = p.NpiPartID LEFT JOIN Nexus.Users u ON u.UserID = p.OwnerUserID
            WHERE p.ProjectID = @projectId AND p.IsDeleted = 0 AND (@area IS NULL OR p.Area = @area) AND (@status IS NULL OR p.Status = @status)
            ORDER BY p.IsTopIssue DESC, CASE p.Status WHEN 'COMPLETED' THEN 1 ELSE 0 END, p.DueDate, p.ProblemID",
            new { projectId, area = Blank(area), status = Blank(status) })
            .Select(r => (object)new
            {
                problemId = (int)r.ProblemID, area = (string)r.Area, npiPartId = (int?)r.NpiPartID, partNo = (string)r.PartNo, taskId = (int?)r.TaskID, prepItemId = (int?)r.PrepItemID,
                title = (string)r.Title, action = (string)r.Action, ownerUserId = (string)r.OwnerUserID, ownerName = (string)r.OwnerName, dueDate = (DateTime?)r.DueDate,
                status = (string)r.Status, isTopIssue = (bool)r.IsTopIssue, isDelay = (string)r.Status != "COMPLETED" && (DateTime?)r.DueDate < today
            }).ToList();
    }
    static string Blank(string s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim().ToUpperInvariant();


    static (string Area, string Status, string Title) Clean(Microsoft.Data.SqlClient.SqlConnection c, int projectId, NpiProblemIn p)
    {
        if (p == null) throw NpiPartsService.Bad("ไม่มีข้อมูล");
        string area = Blank(p?.Area) ?? "SPTT", status = Blank(p.Status) ?? "WAITING", title = (p.Title ?? "").Trim();
        if (!NpiPrepRules.Areas.Contains(area)) throw NpiPartsService.Bad("AREA ต้องเป็น SPTT / PREP / ACCURACY");
        if (!NpiPrepRules.ProblemStatuses.Contains(status)) throw NpiPartsService.Bad("STATUS ต้องเป็น WAITING / IN_PROGRESS / COMPLETED");
        if (title.Length == 0 || title.Length > 500) throw NpiPartsService.Bad("กรุณาใส่หัวข้อปัญหา (ไม่เกิน 500 ตัวอักษร)");
        if ((p.Action ?? "").Length > 1000) throw NpiPartsService.Bad("ACTION ยาวเกิน 1000 ตัวอักษร");
        if ((p.OwnerUserId ?? "").Length > 50) throw NpiPartsService.Bad("OWNER ไม่ถูกต้อง");
        // the links must belong to this project
        if (p.NpiPartId != null && c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Parts WHERE NpiPartID = @i AND ProjectID = @projectId AND IsDeleted = 0", new { i = p.NpiPartId, projectId }) == null) throw NpiPartsService.Bad("ไม่พบชิ้นงานในโครงการนี้");
        if (p.TaskId != null && c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Tasks WHERE TaskID = @i AND ProjectID = @projectId AND IsDeleted = 0", new { i = p.TaskId, projectId }) == null) throw NpiPartsService.Bad("ไม่พบงานในโครงการนี้");
        if (p.PrepItemId != null && c.ExecuteScalar<int?>("SELECT 1 FROM NPI.PrepItems i JOIN NPI.Parts t ON t.NpiPartID = i.NpiPartID WHERE i.PrepItemID = @i AND t.ProjectID = @projectId", new { i = p.PrepItemId, projectId }) == null) throw NpiPartsService.Bad("ไม่พบรายการเตรียมการผลิตในโครงการนี้");
        return (area, status, title);
    }

    public int Create(int projectId, NpiProblemIn p, string uid)
    {
        using var c = NpiPartsService.Open();
        NpiPartsService.RequireProject(c, projectId);
        var (area, status, title) = Clean(c, projectId, p);
        return c.ExecuteScalar<int>(@"INSERT INTO NPI.Problems (ProjectID, NpiPartID, TaskID, PrepItemID, Area, Title, Action, OwnerUserID, DueDate, Status, IsTopIssue, CreatedBy, UpdatedBy)
            VALUES (@projectId, @part, @task, @prep, @area, @title, @action, @owner, @due, @status, @top, @uid, @uid); SELECT CAST(SCOPE_IDENTITY() AS INT)",
            new { projectId, part = p.NpiPartId, task = p.TaskId, prep = p.PrepItemId, area, title, action = Blank2(p.Action), owner = Blank2(p.OwnerUserId), due = p.DueDate, status, top = p.IsTopIssue, uid });
    }
    static string Blank2(string s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    public void Update(int projectId, int problemId, NpiProblemIn p, string uid)
    {
        using var c = NpiPartsService.Open();
        var (area, status, title) = Clean(c, projectId, p);
        int n = c.Execute(@"UPDATE NPI.Problems SET NpiPartID = @part, TaskID = @task, PrepItemID = @prep, Area = @area, Title = @title, Action = @action, OwnerUserID = @owner, DueDate = @due,
            Status = @status, IsTopIssue = @top, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE ProblemID = @problemId AND ProjectID = @projectId AND IsDeleted = 0",
            new { part = p.NpiPartId, task = p.TaskId, prep = p.PrepItemId, area, title, action = Blank2(p.Action), owner = Blank2(p.OwnerUserId), due = p.DueDate, status, top = p.IsTopIssue, uid, problemId, projectId });
        if (n == 0) throw NpiPartsService.Bad("ไม่พบปัญหานี้");
    }

    public void Delete(int projectId, int problemId, string uid)
    {
        using var c = NpiPartsService.Open();
        int n = c.Execute("UPDATE NPI.Problems SET IsDeleted = 1, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE ProblemID = @problemId AND ProjectID = @projectId AND IsDeleted = 0", new { uid, problemId, projectId });
        if (n == 0) throw NpiPartsService.Bad("ไม่พบปัญหานี้");
    }
}
