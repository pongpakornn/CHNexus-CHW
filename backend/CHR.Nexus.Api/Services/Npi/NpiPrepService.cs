using Dapper;

namespace Nexus.Services;

// PRODUCTION PREPARATION (NPI.PrepItems). Symbols are computed here (R9) so the screens and the dashboard agree.
public sealed class NpiPrepService
{
    internal static int AtRiskDays(Microsoft.Data.SqlClient.SqlConnection c) =>
        c.ExecuteScalar<int?>("SELECT AtRiskDays FROM NPI.StatusSymbols WHERE Code = 'AT_RISK'") ?? NpiPrepRules.DefaultAtRiskDays;

    internal sealed class Row { public int HeadingId { get; set; } public string Label { get; set; } public string GroupName { get; set; } public bool HasResult { get; set; } public string HeadColor { get; set; }
        public int PrepItemId { get; set; } public int NpiPartId { get; set; } public string Milestone { get; set; } public string ItemKey { get; set; } public int SortNo { get; set; }
        public DateTime? PlanStart { get; set; } public DateTime? PlanFinish { get; set; } public DateTime? ActualFinish { get; set; } public int Progress { get; set; } public string Result { get; set; } }

    internal const string ItemSql = "SELECT h.HeadingID HeadingId, h.Label, h.GroupName, h.HasResult, h.HeadColor, i.PrepItemID PrepItemId, i.NpiPartID NpiPartId, i.Milestone, i.ItemKey, h.SortNo, i.PlanStart, i.PlanFinish, i.ActualFinish, i.Progress, i.Result FROM NPI.PrepItems i JOIN NPI.Parts p ON p.NpiPartID = i.NpiPartID JOIN NPI.PrepHeadings h ON h.Milestone = i.Milestone AND h.ItemKey = i.ItemKey AND h.IsActive = 1 WHERE p.IsDeleted = 0 AND p.ProjectID ";

    // symbol per item + worst per milestone + ready flag, per part
    internal static List<object> Shape(IEnumerable<dynamic> parts, IEnumerable<Row> items, int atRisk, DateTime today, Dictionary<int, List<object>> sym = null)
    {
        var byPart = items.GroupBy(i => i.NpiPartId).ToDictionary(g => g.Key, g => g.ToList());
        return parts.Select(p =>
        {
            int pid = (int)p.NpiPartID;
            var rows = byPart.TryGetValue(pid, out var l) ? l : new List<Row>();
            var ms = rows.GroupBy(r => r.Milestone).Select(g =>
            {
                var its = g.OrderBy(r => r.SortNo).Select(r => new { r.PrepItemId, r.ItemKey, r.SortNo, r.Label, r.GroupName, r.HasResult, r.HeadColor, symbols = sym != null && sym.TryGetValue(r.HeadingId, out var sy) ? sy : null, r.PlanStart, r.PlanFinish, r.ActualFinish, r.Progress, r.Result,
                    symbol = NpiPrepRules.Symbol(today, r.PlanStart, r.PlanFinish, r.ActualFinish, r.Result, r.Progress, atRisk) }).ToList();
                return new { milestone = g.Key, symbol = NpiPrepRules.Worst(its.Select(x => x.symbol)), items = its, order = rows.Where(r => r.Milestone == g.Key).Min(r => r.SortNo) };
            }).OrderBy(m => m.order).ToList();
            return (object)new { npiPartId = pid, partNo = (string)p.PartNo, partName = (string)p.PartName, ready = NpiPrepRules.PartReady(ms.Select(m => m.symbol)), milestones = ms.Select(m => new { m.milestone, m.symbol, m.items }) };
        }).ToList();
    }

    internal sealed record Sym(string Code, string Shape, string Color);
    internal static List<Sym> Global(Microsoft.Data.SqlClient.SqlConnection c) => c.Query<Sym>("SELECT Code, Shape, Color FROM NPI.StatusSymbols ORDER BY SortNo").ToList();

    // per heading: its own override per status code, else the global symbol
    internal static Dictionary<int, List<object>> EffectiveSymbols(Microsoft.Data.SqlClient.SqlConnection c)
    {
        var g = Global(c);
        var ov = c.Query<(int HeadingId, string Code, string Shape, string Color)>("SELECT HeadingID, Code, Shape, Color FROM NPI.PrepHeadingSymbols").ToLookup(x => x.HeadingId);
        return c.Query<int>("SELECT HeadingID FROM NPI.PrepHeadings").ToDictionary(h => h, h => g.Select(s => { var o = ov[h].FirstOrDefault(x => x.Code == s.Code); return (object)(o.Code == null ? new { code = s.Code, shape = s.Shape, color = s.Color } : new { code = o.Code, shape = o.Shape, color = o.Color }); }).ToList());
    }

    public object Get(int projectId)
    {
        using var c = NpiPartsService.Open();
        NpiPartsService.RequireProject(c, projectId);
        var parts = c.Query("SELECT NpiPartID, PartNo, PartName FROM NPI.Parts WHERE ProjectID = @projectId AND IsDeleted = 0 ORDER BY SortNo, NpiPartID", new { projectId }).ToList();
        var items = c.Query<Row>(ItemSql + "= @projectId", new { projectId }).ToList();
        int risk = AtRiskDays(c);
        return new { atRiskDays = risk, symbols = Global(c), parts = Shape(parts, items, risk, DateTime.Today, EffectiveSymbols(c)) };
    }

    public void Update(int projectId, int itemId, NpiPrepIn p, string uid)
    {
        if (p == null) throw NpiPartsService.Bad("ไม่มีข้อมูล");
        string res = string.IsNullOrWhiteSpace(p.Result) ? null : p.Result.Trim().ToUpperInvariant();
        if (!NpiPrepRules.ProgressSteps.Contains(p.Progress)) throw NpiPartsService.Bad("PROGRESS ต้องเป็น 0 / 25 / 50 / 75 / 100");
        if (res != null && res != "PASS" && res != "NOT_PASS") throw NpiPartsService.Bad("RESULT ต้องเป็น PASS หรือ NOT_PASS");
        if (p.PlanStart != null && p.PlanFinish != null && p.PlanFinish < p.PlanStart) throw NpiPartsService.Bad("PLAN FINISH ต้องไม่ก่อน PLAN START");
        using var c = NpiPartsService.Open();
        int n = c.Execute(@"UPDATE i SET PlanStart = @ps, PlanFinish = @pf, ActualFinish = @af, Progress = @pr, Result = @res, UpdatedBy = @uid, UpdatedAt = GETDATE()
            FROM NPI.PrepItems i JOIN NPI.Parts p ON p.NpiPartID = i.NpiPartID WHERE i.PrepItemID = @itemId AND p.ProjectID = @projectId AND p.IsDeleted = 0",
            new { ps = p.PlanStart, pf = p.PlanFinish, af = p.ActualFinish, pr = p.Progress, res, uid, itemId, projectId });
        if (n == 0) throw NpiPartsService.Bad("ไม่พบรายการเตรียมการผลิตนี้");
    }
}
