using System.Text.RegularExpressions;
using Dapper;

namespace Nexus.Services;

public sealed class NpiToolingRow
{
    public int HeadingId { get; set; } public string Milestone { get; set; } public string ItemKey { get; set; } public string GroupName { get; set; } public string Label { get; set; }
    public int SortNo { get; set; } public bool HasResult { get; set; } public string HeadColor { get; set; } public bool IsActive { get; set; }
    public List<NpiToolingSymbol> Symbols { get; set; }
}
public sealed class NpiToolingSymbol { public string Code { get; set; } public string Shape { get; set; } public string Color { get; set; } }

// TOOLING SETUP (NPI.PrepHeadings + NPI.PrepHeadingSymbols, script 192): headings are never deleted, IsActive 0 hides them.
public sealed class NpiToolingService
{
    static readonly string[] Codes = { "NOT_STARTED", "ON_TIME", "AT_RISK", "DELAY", "COMPLETED" };
    static readonly string[] Shapes = { "CIRCLE", "TRIANGLE", "SQUARE", "DIAMOND", "CROSS", "PILL" };
    static readonly string[] Order = { "TOOLING", "CV", "SKK", "1A", "MPT", "QCS", "SOP" };
    static readonly Regex Hex = new("^#[0-9A-Fa-f]{6}$");

    public List<NpiToolingRow> Get()
    {
        using var c = NpiPartsService.Open();
        var eff = NpiPrepService.EffectiveSymbols(c);
        var rows = c.Query<NpiToolingRow>("SELECT HeadingID HeadingId, Milestone, ItemKey, GroupName, Label, SortNo, HasResult, HeadColor, IsActive FROM NPI.PrepHeadings").ToList();
        foreach (var r in rows) r.Symbols = ((IEnumerable<dynamic>)eff[r.HeadingId]).Select(s => new NpiToolingSymbol { Code = s.code, Shape = s.shape, Color = s.color }).ToList();
        return rows.OrderBy(r => Array.IndexOf(Order, r.Milestone)).ThenBy(r => r.SortNo).ThenBy(r => r.HeadingId).ToList();
    }

    static string AutoKey(string label, HashSet<string> used)
    {
        string k = Regex.Replace((label ?? "").ToUpperInvariant(), "[^A-Z0-9]+", "_").Trim('_');
        if (k.Length == 0) k = "ITEM";
        if (k.Length > 12) k = k[..12];
        string key = k; int n = 1;
        while (!used.Add(key)) { string suf = "_" + (++n); key = k[..Math.Min(k.Length, 12 - suf.Length)] + suf; }
        return key;
    }

    public void Save(List<NpiToolingRow> rows, string uid)
    {
        if (rows == null || rows.Count == 0) throw NpiPartsService.Bad("ไม่มีข้อมูล");
        foreach (var r in rows)
        {
            if (!Order.Contains(r.Milestone ?? "")) throw NpiPartsService.Bad("MILESTONE ไม่ถูกต้อง");
            if (string.IsNullOrWhiteSpace(r.Label) || r.Label.Trim().Length > 100) throw NpiPartsService.Bad("กรุณาใส่ LABEL (ไม่เกิน 100 ตัวอักษร)");
            if ((r.GroupName ?? "").Trim().Length > 100) throw NpiPartsService.Bad("GROUP ยาวเกิน 100 ตัวอักษร");
            if (!string.IsNullOrWhiteSpace(r.HeadColor) && !Hex.IsMatch(r.HeadColor.Trim())) throw NpiPartsService.Bad("สีหัวตารางต้องเป็น #RRGGBB");
            foreach (var s in r.Symbols ?? new())
                if (!Codes.Contains(s.Code ?? "") || !Shapes.Contains(s.Shape ?? "") || !Hex.IsMatch(s.Color ?? "")) throw NpiPartsService.Bad("สัญลักษณ์ไม่ถูกต้อง (CODE / SHAPE / สี #RRGGBB)");
        }
        using var c = NpiPartsService.Open(); c.Open();
        using var tx = c.BeginTransaction();
        var global = c.Query<NpiPrepService.Sym>("SELECT Code, Shape, Color FROM NPI.StatusSymbols", transaction: tx).ToDictionary(s => s.Code);
        var used = c.Query<(string m, string k)>("SELECT Milestone, ItemKey FROM NPI.PrepHeadings", transaction: tx).GroupBy(x => x.m).ToDictionary(g => g.Key, g => g.Select(x => x.k).ToHashSet());
        foreach (var r in rows)
        {
            string grp = string.IsNullOrWhiteSpace(r.GroupName) ? null : r.GroupName.Trim(), label = r.Label.Trim(), color = string.IsNullOrWhiteSpace(r.HeadColor) ? null : r.HeadColor.Trim();
            int id = r.HeadingId;
            if (id <= 0)
            {
                if (!used.TryGetValue(r.Milestone, out var set)) used[r.Milestone] = set = new();
                id = c.ExecuteScalar<int>(@"INSERT INTO NPI.PrepHeadings (Milestone, ItemKey, GroupName, Label, SortNo, HasResult, HeadColor, IsActive, CreatedBy, UpdatedBy)
                    VALUES (@m, @k, @grp, @label, @sort, @res, @color, @act, @uid, @uid); SELECT CAST(SCOPE_IDENTITY() AS INT)",
                    new { m = r.Milestone, k = AutoKey(label, set), grp, label, sort = r.SortNo, res = r.HasResult, color, act = r.IsActive, uid }, tx);
            }
            else if (c.Execute(@"UPDATE NPI.PrepHeadings SET GroupName = @grp, Label = @label, SortNo = @sort, HasResult = @res, HeadColor = @color, IsActive = @act, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE HeadingID = @id",
                new { grp, label, sort = r.SortNo, res = r.HasResult, color, act = r.IsActive, uid, id }, tx) == 0) throw NpiPartsService.Bad("ไม่พบหัวข้อ " + id);
            // store only overrides that differ from the global symbol, so a later global change still applies
            c.Execute("DELETE FROM NPI.PrepHeadingSymbols WHERE HeadingID = @id", new { id }, tx);
            var ov = (r.Symbols ?? new()).Where(s => !global.TryGetValue(s.Code, out var g) || !string.Equals(g.Shape, s.Shape) || !string.Equals(g.Color, s.Color, StringComparison.OrdinalIgnoreCase))
                .GroupBy(s => s.Code).Select(g => new { id, code = g.Key, shape = g.Last().Shape, color = g.Last().Color.ToUpperInvariant(), uid }).ToList();
            if (ov.Count > 0) c.Execute("INSERT INTO NPI.PrepHeadingSymbols (HeadingID, Code, Shape, Color, UpdatedBy) VALUES (@id, @code, @shape, @color, @uid)", ov, tx);
        }
        // insert-only backfill: every live part x active heading that has no row yet
        c.Execute(@"INSERT INTO NPI.PrepItems (NpiPartID, Milestone, ItemKey, SortNo, CreatedBy, UpdatedBy)
            SELECT p.NpiPartID, h.Milestone, h.ItemKey, h.SortNo, @uid, @uid FROM NPI.Parts p CROSS JOIN NPI.PrepHeadings h
            WHERE p.IsDeleted = 0 AND h.IsActive = 1 AND NOT EXISTS (SELECT 1 FROM NPI.PrepItems i WHERE i.NpiPartID = p.NpiPartID AND i.Milestone = h.Milestone AND i.ItemKey = h.ItemKey)", new { uid }, tx);
        tx.Commit();
    }
}
