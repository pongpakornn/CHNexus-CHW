using Dapper;

namespace Nexus.Services;

// PART ACCURACY (NPI.AccuracyChecks). Decision 4: each check row carries DIE / JIG value + image / GLB files (NPI.Files.CheckID).
public sealed class NpiAccuracyService
{
    public object Get(int projectId)
    {
        using var c = NpiPartsService.Open();
        NpiPartsService.RequireProject(c, projectId);
        var parts = c.Query("SELECT NpiPartID, PartNo, PartName FROM NPI.Parts WHERE ProjectID = @projectId AND IsDeleted = 0 ORDER BY SortNo, NpiPartID", new { projectId }).ToList();
        var checks = c.Query(@"SELECT k.CheckID, k.NpiPartID, k.Stage, k.PlanStart, k.PlanFinish, k.TargetPct, k.ActualPct, k.Remark, k.DieValue, k.JigValue
            FROM NPI.AccuracyChecks k JOIN NPI.Parts p ON p.NpiPartID = k.NpiPartID WHERE p.ProjectID = @projectId AND p.IsDeleted = 0", new { projectId }).ToList();
        var files = c.Query("SELECT FileID, CheckID, Kind, FileName FROM NPI.Files WHERE ProjectID = @projectId AND CheckID IS NOT NULL AND IsDeleted = 0 ORDER BY FileID DESC", new { projectId })
            .GroupBy(f => (int)f.CheckID).ToDictionary(g => g.Key, g => g.Select(f => new { fileId = (int)f.FileID, kind = (string)f.Kind, fileName = (string)f.FileName }).ToList());
        return new
        {
            parts = parts.Select(p =>
            {
                var mine = checks.Where(k => (int)k.NpiPartID == (int)p.NpiPartID).OrderBy(k => Array.IndexOf(NpiPrepRules.AccuracyStages, (string)k.Stage)).ToList();
                return new
                {
                    npiPartId = (int)p.NpiPartID, partNo = (string)p.PartNo, partName = (string)p.PartName,
                    isNg = NpiPrepRules.IsNg(mine.Select(k => ((string)k.Stage, (decimal)k.TargetPct, (decimal?)k.ActualPct))),
                    checks = mine.Select(k => new
                    {
                        checkId = (int)k.CheckID, stage = (string)k.Stage, planStart = (DateTime?)k.PlanStart, planFinish = (DateTime?)k.PlanFinish, targetPct = (decimal)k.TargetPct, actualPct = (decimal?)k.ActualPct,
                        result = NpiPrepRules.AccuracyResult((decimal?)k.ActualPct, (decimal)k.TargetPct), remark = (string)k.Remark, dieValue = (string)k.DieValue, jigValue = (string)k.JigValue,
                        files = files.TryGetValue((int)k.CheckID, out var f) ? f : null
                    })
                };
            })
        };
    }

    public void Update(int projectId, int checkId, NpiAccuracyIn a, string uid)
    {
        if (a == null) throw NpiPartsService.Bad("ไม่มีข้อมูล");
        decimal target = a.TargetPct ?? 90;
        if (target < 0 || target > 100 || (a.ActualPct is < 0 or > 100)) throw NpiPartsService.Bad("TARGET / ACTUAL ต้องอยู่ระหว่าง 0-100 %");
        if (a.PlanStart != null && a.PlanFinish != null && a.PlanFinish < a.PlanStart) throw NpiPartsService.Bad("PLAN FINISH ต้องไม่ก่อน PLAN START");
        string remark = string.IsNullOrWhiteSpace(a.Remark) ? null : a.Remark.Trim(), die = string.IsNullOrWhiteSpace(a.DieValue) ? null : a.DieValue.Trim(), jig = string.IsNullOrWhiteSpace(a.JigValue) ? null : a.JigValue.Trim();
        if (remark?.Length > 500) throw NpiPartsService.Bad("REMARK ยาวเกิน 500 ตัวอักษร");
        if (die?.Length > 10 || jig?.Length > 10) throw NpiPartsService.Bad("ค่า DIE / JIG ยาวเกิน 10 ตัวอักษร");
        using var c = NpiPartsService.Open();
        int n = c.Execute(@"UPDATE k SET PlanStart = @ps, PlanFinish = @pf, TargetPct = @target, ActualPct = @ap, Remark = @remark, DieValue = @die, JigValue = @jig, UpdatedBy = @uid, UpdatedAt = GETDATE()
            FROM NPI.AccuracyChecks k JOIN NPI.Parts p ON p.NpiPartID = k.NpiPartID WHERE k.CheckID = @checkId AND p.ProjectID = @projectId AND p.IsDeleted = 0",
            new { ps = a.PlanStart, pf = a.PlanFinish, target, ap = a.ActualPct, remark, die, jig, uid, checkId, projectId });
        if (n == 0) throw NpiPartsService.Bad("ไม่พบรายการตรวจความแม่นยำนี้");
    }
}
