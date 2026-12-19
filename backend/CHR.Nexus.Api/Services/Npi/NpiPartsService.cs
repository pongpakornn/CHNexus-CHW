using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// NPI parts (NPI.Parts) + the PrepItems / AccuracyChecks rows each part needs (PLAN-npi section 2). Soft delete only.
public sealed class NpiPartsService
{
    internal static SqlConnection Open() => new(GlobalConfig.ConnStr);
    internal static InvalidOperationException Bad(string thai) => new(thai);

    internal static void RequireProject(SqlConnection c, int projectId, SqlTransaction tx = null)
    {
        if (c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Projects WHERE ProjectID = @projectId AND IsDeleted = 0", new { projectId }, tx) == null) throw Bad("ไม่พบโครงการนี้");
    }

    // write guard: project exists (not soft-deleted) and caller is Leader / member with EDIT (or NpiAdmin) - same rule as AddTask
    public bool CanWork(int projectId, string uid, bool canEdit, bool isAdmin)
    {
        using var c = Open();
        RequireProject(c, projectId);
        string leader = c.ExecuteScalar<string>("SELECT LeaderUserID FROM NPI.Projects WHERE ProjectID = @projectId", new { projectId });
        var members = c.Query<string>("SELECT UserID FROM NPI.ProjectMembers WHERE ProjectID = @projectId", new { projectId });
        return NpiRules.CanWork(uid, canEdit, isAdmin, leader, null, members);
    }

    static (string No, string Name, string Type) Clean(NpiPartIn p)
    {
        string no = (p?.PartNo ?? "").Trim(), name = (p?.PartName ?? "").Trim(), type = (p?.PartType ?? "OTHER").Trim().ToUpperInvariant();
        if (no.Length == 0 || no.Length > 100) throw Bad("กรุณาใส่ PART NO (ไม่เกิน 100 ตัวอักษร)");
        if (name.Length > 200) throw Bad("PART NAME ยาวเกิน 200 ตัวอักษร");
        if (!NpiPrepRules.PartTypes.Contains(type)) throw Bad("PART TYPE ต้องเป็น PIPE / BKT / OTHER");
        if (p.VolumePerMonth is < 0) throw Bad("VOLUME / MONTH ต้องไม่ติดลบ");
        return (no, name, type);
    }

    public List<dynamic> List(int projectId)
    {
        using var c = Open();
        RequireProject(c, projectId);
        return c.Query("SELECT NpiPartID, ProjectID, SortNo, PartNo, PartName, PartType, PartID, VolumePerMonth, ImageFileName, ModelFileName FROM NPI.Parts WHERE ProjectID = @projectId AND IsDeleted = 0 ORDER BY SortNo, NpiPartID", new { projectId }).ToList();
    }

    public int Create(int projectId, NpiPartIn p, string uid)
    {
        if (p == null) throw Bad("ไม่มีข้อมูล");
        var (no, name, type) = Clean(p);
        using var c = Open(); c.Open();
        using var tx = c.BeginTransaction();
        RequireProject(c, projectId, tx);
        if (c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Parts WHERE ProjectID = @projectId AND PartNo = @no AND IsDeleted = 0", new { projectId, no }, tx) != null) throw Bad("PART NO นี้มีในโครงการแล้ว");
        int id = c.ExecuteScalar<int>(@"INSERT INTO NPI.Parts (ProjectID, SortNo, PartNo, PartName, PartType, PartID, VolumePerMonth, CreatedBy, UpdatedBy)
            VALUES (@projectId, COALESCE(@sortNo, (SELECT ISNULL(MAX(SortNo), 0) + 1 FROM NPI.Parts WHERE ProjectID = @projectId)), @no, @name, @type, @partId, @vol, @uid, @uid);
            SELECT CAST(SCOPE_IDENTITY() AS INT)", new { projectId, p.SortNo, no, name, type, p.PartId, vol = p.VolumePerMonth, uid }, tx);
        // one PrepItem per ACTIVE heading (NPI.PrepHeadings, TOOLING SETUP); ACCURACY: 5 stages (rows start empty, NOT_STARTED)
        var items = c.Query<(string m, string k, int s)>("SELECT Milestone, ItemKey, SortNo FROM NPI.PrepHeadings WHERE IsActive = 1", transaction: tx).Select(h => new { id, h.m, h.k, h.s, uid }).ToList();
        c.Execute("INSERT INTO NPI.PrepItems (NpiPartID, Milestone, ItemKey, SortNo, CreatedBy, UpdatedBy) VALUES (@id, @m, @k, @s, @uid, @uid)", items, tx);
        c.Execute("INSERT INTO NPI.AccuracyChecks (NpiPartID, Stage, CreatedBy, UpdatedBy) VALUES (@id, @stage, @uid, @uid)", NpiPrepRules.AccuracyStages.Select(stage => new { id, stage, uid }), tx);
        tx.Commit();
        return id;
    }

    public void Update(int projectId, int partId, NpiPartIn p, string uid)
    {
        if (p == null) throw Bad("ไม่มีข้อมูล");
        var (no, name, type) = Clean(p);
        using var c = Open();
        if (c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Parts WHERE ProjectID = @projectId AND PartNo = @no AND NpiPartID <> @partId AND IsDeleted = 0", new { projectId, no, partId }) != null) throw Bad("PART NO นี้มีในโครงการแล้ว");
        int n = c.Execute(@"UPDATE NPI.Parts SET PartNo = @no, PartName = @name, PartType = @type, PartID = COALESCE(@pid, PartID), VolumePerMonth = @vol, SortNo = COALESCE(@sortNo, SortNo), UpdatedBy = @uid, UpdatedAt = GETDATE()
            WHERE NpiPartID = @partId AND ProjectID = @projectId AND IsDeleted = 0", new { no, name, type, pid = p.PartId, vol = p.VolumePerMonth, p.SortNo, uid, partId, projectId });
        if (n == 0) throw Bad("ไม่พบชิ้นงานนี้");
    }

    public void Delete(int projectId, int partId, string uid)
    {
        using var c = Open();
        int n = c.Execute("UPDATE NPI.Parts SET IsDeleted = 1, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE NpiPartID = @partId AND ProjectID = @projectId AND IsDeleted = 0", new { uid, partId, projectId });
        if (n == 0) throw Bad("ไม่พบชิ้นงานนี้");
    }
}
