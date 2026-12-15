using System.Globalization;
using ClosedXML.Excel;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// MCS foundation (database/nexus/168): material master, FG use lists, settings, Excel import (two-step). Rights are checked by the controller.
// Stock = CHR-Nexus stores only (StockType MATERIAL / COMPONENT / CONSUMABLE / PIPE: STORE-PANTA, STORE-MAT, STORE-CPN, STORE-PIPE, STORE-CONS ...), never ERP.
public sealed class McsService
{
    public sealed record ImportState(McsParsedFile File, string FileName);
    private sealed record PartHit(int PartID, string Key, string Name);

    private static SqlConnection Db() => new(GlobalConfig.ConnStr);
    private static string T(string s) => (s ?? "").Trim();
    private static string Nz(string s) { s = T(s); return s.Length == 0 ? null : s; }

    // ---------------------------------------------------------------- read
    public object Summary()
    {
        using var c = Db();
        var m = c.Query<(string Family, int N)>("SELECT Family, COUNT(1) FROM MCS.Materials GROUP BY Family").ToDictionary(x => x.Family, x => x.N);
        var u = c.Query<(string Family, int N)>("SELECT m.Family, COUNT(1) FROM MCS.MaterialUses u JOIN MCS.Materials m ON m.MaterialID = u.MaterialID WHERE u.IsActive = 1 GROUP BY m.Family").ToDictionary(x => x.Family, x => x.N);
        return McsRules.Families.Select(f => new { code = f.Code, name = f.Name, materials = m.GetValueOrDefault(f.Code), uses = u.GetValueOrDefault(f.Code) }).ToList();
    }

    private const string MaterialSelect = @"
        SELECT m.MaterialID AS id, m.Family AS family, m.PartID AS partId, m.MaterialCode AS code, m.MaterialName AS name, m.Spec AS spec, ISNULL(m.Unit, p.Unit) AS unit,
               CASE WHEN m.PartID IS NULL THEN NULL ELSE ISNULL(st.Qty, 0) END AS stockQty, st.Names AS stockName,
               m.PriceTHB AS priceThb, m.LotSize AS lotSize, m.BoxQty AS boxQty, m.StockDays AS stockDays, m.SupplierCode AS supplier, m.Category AS category, m.Origin AS origin, m.IsActive AS isActive,
               (SELECT COUNT(1) FROM MCS.MaterialUses u WHERE u.MaterialID = m.MaterialID AND u.IsActive = 1) AS uses
        FROM MCS.Materials m
        LEFT JOIN Nexus.Parts p ON p.PartID = m.PartID
        OUTER APPLY (SELECT SUM(ps.Quantity) AS Qty, STRING_AGG(CAST(s.StockCode AS NVARCHAR(30)), N', ') AS Names
                     FROM Nexus.PartStocks ps JOIN Nexus.Stocks s ON s.StockID = ps.StockID
                     WHERE ps.PartID = m.PartID AND ps.Quantity <> 0 AND s.StockType IN ('MATERIAL', 'COMPONENT', 'CONSUMABLE', 'PIPE')) st";

    public List<dynamic> Materials(string family, int? id = null)
    {
        using var c = Db();
        return c.Query(MaterialSelect + @" WHERE (@f IS NULL OR m.Family = @f) AND (@id IS NULL OR m.MaterialID = @id) ORDER BY m.SortNo, m.MaterialCode",
                       new { f = Nz(family), id }).ToList();
    }

    public object Detail(int id)
    {
        var m = Materials(null, id).FirstOrDefault();
        if (m == null) return null;
        using var c = Db();
        var uses = c.Query(@"SELECT u.UseID AS id, u.FgPartID AS fgPartId, u.FgCode AS fgCode, p.Description AS fgName, u.QtyPerFg AS qtyPerFg, u.BlankKg AS blankKg, u.LengthMm AS lengthMm, u.LifetimeQty AS lifetimeQty
                             FROM MCS.MaterialUses u LEFT JOIN Nexus.Parts p ON p.PartID = u.FgPartID
                             WHERE u.MaterialID = @id AND u.IsActive = 1 ORDER BY u.SortNo, u.UseID", new { id }).ToList();
        var d = (IDictionary<string, object>)new System.Dynamic.ExpandoObject();
        foreach (var kv in (IDictionary<string, object>)m) d[kv.Key] = kv.Value;
        d["uses"] = uses;
        return d;
    }

    // ---------------------------------------------------------------- materials
    private static int? FindPart(SqlConnection c, SqlTransaction tx, string code)
    {
        if (code.Length == 0 || code == "-") return null;
        var ids = c.Query<int>("SELECT PartID FROM Nexus.Parts WHERE PartCode = @code", new { code }, tx).ToList();
        return ids.Count == 1 ? ids[0] : null;   // several parts share a code: do not guess
    }

    // the Parts unit is not frozen into the material: stored only when it differs from the part's unit
    private static string StoreUnit(SqlConnection c, SqlTransaction tx, int? part, string unit)
    {
        unit = Nz(unit);
        if (unit == null || part == null) return unit;
        string pu = c.ExecuteScalar<string>("SELECT Unit FROM Nexus.Parts WHERE PartID = @part", new { part }, tx);
        return string.Equals(T(pu), unit, StringComparison.OrdinalIgnoreCase) ? null : unit;
    }

    public int Create(string family, McsMaterialIn m, string uid)
    {
        if (m == null) throw new InvalidOperationException("ไม่มีข้อมูล");
        m = m with { Family = T(family) };
        string err = McsRules.CheckMaterial(m, true);
        if (err != null) throw new InvalidOperationException(err);
        using var c = Db(); c.Open();
        using var tx = c.BeginTransaction();
        if (c.ExecuteScalar<int>("SELECT COUNT(1) FROM MCS.Materials WITH (UPDLOCK, HOLDLOCK) WHERE Family = @f AND MaterialCode = @code", new { f = m.Family, code = T(m.Code) }, tx) > 0)
            throw new InvalidOperationException($"รหัสวัสดุ '{T(m.Code)}' มีอยู่ในกลุ่มนี้แล้ว");
        int? part = FindPart(c, tx, T(m.Code));
        int id = c.ExecuteScalar<int>(@"INSERT MCS.Materials (Family, PartID, MaterialCode, MaterialName, Spec, Unit, Category, Origin, SupplierCode, PriceTHB, LotSize, BoxQty, StockDays, IsActive, CreatedBy)
            OUTPUT INSERTED.MaterialID VALUES (@f, @part, @code, @name, @spec, @unit, @cat, @origin, @sup, @price, @lot, @box, @sd, @act, @uid)",
            new { f = m.Family, part, code = T(m.Code), name = Nz(m.Name), spec = Nz(m.Spec), unit = StoreUnit(c, tx, part, m.Unit), cat = Nz(m.Category), origin = Nz(m.Origin), sup = Nz(m.Supplier),
                  price = m.PriceThb, lot = m.LotSize, box = m.BoxQty, sd = m.StockDays, act = m.IsActive ?? true, uid }, tx);
        tx.Commit();
        return id;
    }

    // returns the material code (for the log) or null when not found
    public string Update(int id, McsMaterialIn m, string uid)
    {
        string err = McsRules.CheckMaterial(m, false);
        if (err != null) throw new InvalidOperationException(err);
        using var c = Db(); c.Open();
        using var tx = c.BeginTransaction();
        var cur = c.QueryFirstOrDefault<(string Family, string Code, int? PartID)>("SELECT Family, MaterialCode, PartID FROM MCS.Materials WITH (UPDLOCK, HOLDLOCK) WHERE MaterialID = @id", new { id }, tx);
        if (cur.Family == null) return null;
        string code = T(m.Code);
        if (c.ExecuteScalar<int>("SELECT COUNT(1) FROM MCS.Materials WHERE Family = @f AND MaterialCode = @code AND MaterialID <> @id", new { f = cur.Family, code, id }, tx) > 0)
            throw new InvalidOperationException($"รหัสวัสดุ '{code}' มีอยู่ในกลุ่มนี้แล้ว");
        int? part = code == cur.Code ? cur.PartID : FindPart(c, tx, code);
        c.Execute(@"UPDATE MCS.Materials SET PartID = @part, MaterialCode = @code, MaterialName = @name, Spec = @spec, Unit = @unit, Category = @cat, Origin = @origin, SupplierCode = @sup,
                           PriceTHB = @price, LotSize = @lot, BoxQty = @box, StockDays = @sd, IsActive = @act, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE MaterialID = @id",
            new { id, part, code, name = Nz(m.Name), spec = Nz(m.Spec), unit = StoreUnit(c, tx, part, m.Unit), cat = Nz(m.Category), origin = Nz(m.Origin), sup = Nz(m.Supplier),
                  price = m.PriceThb, lot = m.LotSize, box = m.BoxQty, sd = m.StockDays, act = m.IsActive ?? true, uid }, tx);
        tx.Commit();
        return code;
    }

    // replaces the whole use list in one transaction; FG must exist in Nexus.Parts (PART A, else customer part no., else code)
    public (string Code, int Count)? ReplaceUses(int id, List<McsUseIn> uses, string uid)
    {
        uses ??= new();
        if (uses.Count > 2000) throw new InvalidOperationException("รายการ FG มากเกินไป (สูงสุด 2,000)");
        foreach (var u in uses) { string e = McsRules.CheckUse(u); if (e != null) throw new InvalidOperationException(e); }
        using var c = Db(); c.Open();
        using var tx = c.BeginTransaction();
        var mat = c.QueryFirstOrDefault<(string Code, string Family)>("SELECT MaterialCode, Family FROM MCS.Materials WITH (UPDLOCK, HOLDLOCK) WHERE MaterialID = @id", new { id }, tx);
        string code = mat.Code;
        if (code == null) return null;
        var ids = uses.Select(u => u.FgPartId).Distinct().ToList();
        if (ids.Count != uses.Count) throw new InvalidOperationException("เลือก FG ซ้ำกันในรายการ");
        var parts = new Dictionary<int, string>();
        // FgCode follows the import's match column: PartNumber for FSUP, else PartA, else PartNumber, else PartCode
        string pn = "NULLIF(LTRIM(RTRIM(PartNumber)), '')", pa = "NULLIF(LTRIM(RTRIM(PartA)), '')";
        string fgExpr = mat.Family == "FSUP" ? $"COALESCE({pn}, {pa}, PartCode)" : $"COALESCE({pa}, {pn}, PartCode)";
        foreach (var ch in ids.Chunk(1000))
            foreach (var p in c.Query<(int PartID, string Fg)>($"SELECT PartID, {fgExpr} FROM Nexus.Parts WHERE PartID IN @ch AND IsActive = 1", new { ch }, tx))
                parts[p.PartID] = p.Fg;
        var missing = ids.Where(i => !parts.ContainsKey(i)).ToList();
        if (missing.Count > 0) throw new InvalidOperationException($"ไม่พบ FG (หรือถูกปิดใช้งาน) PartID: {string.Join(", ", missing.Take(5))}");
        // a value the body omits (null) keeps the existing one of that FG
        var old = ExistingUses(c, new[] { id }, tx).GetValueOrDefault(id) ?? new();
        c.Execute("DELETE FROM MCS.MaterialUses WHERE MaterialID = @id", new { id }, tx);
        int n = 0;
        foreach (var u in uses)
        {
            old.TryGetValue(u.FgPartId, out var o);
            c.Execute(@"INSERT MCS.MaterialUses (MaterialID, FgPartID, FgCode, QtyPerFg, BlankKg, LengthMm, LifetimeQty, SortNo, CreatedBy) VALUES (@id, @p, @fg, @q, @b, @l, @lt, @s, @uid)",
                new { id, p = u.FgPartId, fg = parts[u.FgPartId], q = u.QtyPerFg ?? o?.QtyPerFg ?? 1m, b = u.BlankKg ?? o?.BlankKg, l = u.LengthMm ?? o?.LengthMm, lt = u.LifetimeQty ?? o?.LifetimeQty, s = n++, uid }, tx);
        }
        c.Execute("UPDATE MCS.Materials SET UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE MaterialID = @id", new { id, uid }, tx);
        tx.Commit();
        return (code, uses.Count);
    }

    // ---------------------------------------------------------------- settings (camelCase numbers)
    public Dictionary<string, decimal> Settings()
    {
        using var c = Db();
        var db = c.Query<(string K, decimal V)>("SELECT SettingKey, Value FROM MCS.Settings").ToDictionary(x => x.K, x => x.V, StringComparer.OrdinalIgnoreCase);
        return McsRules.SettingDefs.ToDictionary(d => d.Api, d => db.GetValueOrDefault(d.Key));
    }

    public string SaveSettings(Dictionary<string, decimal> v, string uid)
    {
        string err = McsRules.CheckSettings(v);
        if (err != null) throw new InvalidOperationException(err);
        using var c = Db(); c.Open();
        using var tx = c.BeginTransaction();
        var old = c.Query<(string K, decimal V)>("SELECT SettingKey, Value FROM MCS.Settings WITH (UPDLOCK, HOLDLOCK)", transaction: tx).ToDictionary(x => x.K, x => x.V, StringComparer.OrdinalIgnoreCase);
        var changes = new List<string>();
        foreach (var d in McsRules.SettingDefs)
        {
            decimal nv = v[d.Api];
            if (old.TryGetValue(d.Key, out var ov) && ov == nv) continue;
            changes.Add($"{d.Key}: {(old.TryGetValue(d.Key, out var o2) ? o2.ToString("0.######", CultureInfo.InvariantCulture) : "-")} -> {nv.ToString("0.######", CultureInfo.InvariantCulture)}");
            c.Execute(@"IF EXISTS (SELECT 1 FROM MCS.Settings WHERE SettingKey = @k) UPDATE MCS.Settings SET Value = @v, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE SettingKey = @k
                        ELSE INSERT MCS.Settings (SettingKey, Value, CreatedBy) VALUES (@k, @v, @uid)", new { k = d.Key, v = nv, uid }, tx);
        }
        tx.Commit();
        return changes.Count == 0 ? "no change" : string.Join(" | ", changes);
    }

    // ---------------------------------------------------------------- export (same columns as the page table)
    public byte[] Export(string family)
    {
        var rows = Materials(family);
        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet(string.IsNullOrWhiteSpace(family) ? "MATERIALS" : family);
        string[] h = { "FAMILY", "CODE", "NAME", "SPEC", "UNIT", "STOCK", "STORE", "PRICE (THB)", "LOT", "BOX", "STOCK DAYS", "SUPPLIER", "CATEGORY", "ORIGIN", "FG USES", "ACTIVE" };
        for (int i = 0; i < h.Length; i++) { var cell = ws.Cell(1, i + 1); cell.Value = h[i]; cell.Style.Font.Bold = true; cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#E0E7FF"); }
        int r = 2;
        foreach (IDictionary<string, object> m in rows)
        {
            object[] v = { m["family"], m["code"], m["name"], m["spec"], m["unit"], m["stockQty"], m["stockName"], m["priceThb"], m["lotSize"], m["boxQty"], m["stockDays"], m["supplier"], m["category"], m["origin"], m["uses"], (bool)m["isActive"] ? "YES" : "NO" };
            for (int i = 0; i < v.Length; i++)
            {
                var cell = ws.Cell(r, i + 1);
                if (v[i] is null or DBNull) continue;
                if (v[i] is decimal d) cell.Value = d; else if (v[i] is int n) cell.Value = n; else cell.Value = v[i].ToString();
            }
            r++;
        }
        ws.SheetView.FreezeRows(1);
        ws.Range(1, 1, Math.Max(r - 1, 1), h.Length).SetAutoFilter();
        ws.Columns().AdjustToContents(1, Math.Min(r, 200));
        using var ms = new MemoryStream(); wb.SaveAs(ms);
        return ms.ToArray();
    }


    // ---------------------------------------------------------------- import: preview (nothing written)
    public ImportPreviewDto Preview(string id, string fileName, ImportState st)
    {
        var f = st.File;
        using var c = Db();
        var ambiguous = ResolveFg(c, null, f, out var fgByCode);
        var existing = c.Query<(int MaterialID, string Code, string Name, string Spec)>("SELECT MaterialID, MaterialCode, MaterialName, Spec FROM MCS.Materials WHERE Family = @f", new { f = f.Family })
                        .ToDictionary(x => x.Code, x => x, StringComparer.OrdinalIgnoreCase);
        var oldUses = ExistingUses(c, existing.Values.Select(x => x.MaterialID));
        var rows = new List<ImportRowDto>(); var errors = new List<ImportErrorDto>(); var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var m in f.Materials)
        {
            string why = CheckParsed(f.Family, m) ?? (seen.Add(m.Code) ? null : $"รหัสวัสดุ '{m.Code}' ซ้ำในไฟล์");
            if (why != null)
            {
                string key = m.Code == "" || m.Problem != null ? "row " + m.Row : m.Code;
                rows.Add(new ImportRowDto(key, ImportReview.Invalid, m.Code == "" || m.Problem != null ? $"แถว {m.Row}" : m.Code, m.Name, new List<ImportField>(), why + " - ไม่นำเข้า", null));
                continue;
            }
            var (good, bad) = SplitUses(m, fgByCode, ambiguous);
            existing.TryGetValue(m.Code, out var ex);
            var ou = ex.Code != null && oldUses.TryGetValue(ex.MaterialID, out var o) ? o : new Dictionary<int, UseRow>();
            int nNew = good.Count(u => FindUse(ou, u) == null), nChg = good.Count(u => FindUse(ou, u) is { } x && !SameUse(x, u));
            string status = ex.Code == null ? ImportReview.New
                : ImportReview.Status(ex.Name + "|" + ex.Spec, m.Name + "|" + m.Spec) == ImportReview.Same && nNew + nChg == 0 ? ImportReview.Same : ImportReview.Changed;
            var fields = new List<ImportField>
            {
                new("NAME", ex.Code == null ? "" : ex.Name ?? "", m.Name), new("SPEC", ex.Code == null ? "" : ex.Spec ?? "", m.Spec),
                new("FG USES", ex.Code == null ? "" : $"{ou.Count}", $"{ou.Count + nNew}" + (nNew + nChg > 0 ? $" (+{nNew} new, {nChg} changed)" : ""))
            };
            rows.Add(new ImportRowDto(m.Code, status, m.Code, m.Name, fields, f.Family == "GSUP" ? null : $"{good.Count} FG OK" + (bad.Count > 0 ? $" • {bad.Count} FG error" : ""), null));
            foreach (var (u, reason) in bad)
                rows.Add(new ImportRowDto($"{m.Code}|{u.FgCode}", ImportReview.Invalid, $"FG {u.FgCode}", m.Code, new List<ImportField>(), reason, null));
        }
        if (f.SkippedFg > 0) errors.Add(new ImportErrorDto("-", $"ข้ามแถว FG ที่ไม่มีรหัส / รหัส 0 จำนวน {f.SkippedFg:N0} แถว"));
        return new ImportPreviewDto(id, fileName, $"MCS • {McsRules.Families.First(x => x.Code == f.Family).Name} • ชีต {f.Sheet}", rows, errors);
    }

    // ---------------------------------------------------------------- import: apply (one transaction; adds / updates, never deletes)
    public (int Added, int Updated, int Same, int Uses, int Skipped) Apply(ImportState st, ImportApplyRequest req, string uid)
    {
        var f = st.File;
        var exclude = new HashSet<string>(req?.Exclude ?? new(), StringComparer.OrdinalIgnoreCase);
        using var c = Db(); c.Open();
        using var tx = c.BeginTransaction();
        var ambiguous = ResolveFg(c, tx, f, out var fgByCode);
        var existing = c.Query<(int MaterialID, string Code, string Name, string Spec)>("SELECT MaterialID, MaterialCode, MaterialName, Spec FROM MCS.Materials WITH (UPDLOCK, HOLDLOCK) WHERE Family = @f", new { f = f.Family }, tx)
                        .ToDictionary(x => x.Code, x => x, StringComparer.OrdinalIgnoreCase);
        var oldUses = ExistingUses(c, existing.Values.Select(x => x.MaterialID), tx);
        int added = 0, updated = 0, same = 0, usesWritten = 0, skipped = 0; var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var m in f.Materials)
        {
            if (CheckParsed(f.Family, m) != null || !seen.Add(m.Code) || exclude.Contains(m.Code)) { skipped++; continue; }
            var (good, _) = SplitUses(m, fgByCode, ambiguous);
            int id; bool changed = false;
            if (existing.TryGetValue(m.Code, out var ex))
            {
                id = ex.MaterialID;
                if ((ex.Name ?? "") != m.Name || (ex.Spec ?? "") != m.Spec)
                {
                    c.Execute("UPDATE MCS.Materials SET MaterialName = @n, Spec = @s, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE MaterialID = @id", new { n = Nz(m.Name), s = Nz(m.Spec), uid, id }, tx);
                    changed = true;
                }
            }
            else
            {
                int? part = FindPart(c, tx, m.Code);
                id = c.ExecuteScalar<int>(@"INSERT MCS.Materials (Family, PartID, MaterialCode, MaterialName, Spec, Unit, OD, ID, T, StickLengthMm, MinLotKg, GroupName, SupplierCode, PriceTHB, PriceUSD, LotSize, StockDays, SortNo, CreatedBy)
                    OUTPUT INSERTED.MaterialID VALUES (@f, @part, @code, @n, @s, @unit, @od, @idd, @t, @stick, @minlot, @grp, @sup, @thb, @usd, @lot, @sd, @sort, @uid)",
                    new { f = f.Family, part, code = m.Code, n = Nz(m.Name), s = Nz(m.Spec), unit = StoreUnit(c, tx, part, m.Unit), od = m.OD, idd = m.ID, t = m.T, stick = m.StickLengthMm, minlot = m.MinLotKg,
                          grp = Nz(m.GroupName), sup = Nz(m.Supplier), thb = m.PriceThb, usd = m.PriceUsd, lot = m.LotSize, sd = m.StockDays, sort = m.Row, uid }, tx);
            }
            oldUses.TryGetValue(id, out var ou);
            foreach (var u in good)
            {
                if (FindUse(ou, u) is { } x)
                {
                    if (SameUse(x, u)) continue;
                    c.Execute("UPDATE MCS.MaterialUses SET FgPartID = @p, QtyPerFg = @q, BlankKg = @b, LengthMm = @l, LifetimeQty = @lt, IsActive = 1, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE UseID = @useId",
                        new { p = u.PartId, q = u.QtyPerFg ?? 1m, b = u.BlankKg, l = u.LengthMm, lt = u.LifetimeQty, uid, useId = x.UseID }, tx);
                }
                else
                    c.Execute("INSERT MCS.MaterialUses (MaterialID, FgPartID, FgCode, QtyPerFg, BlankKg, LengthMm, LifetimeQty, SortNo, CreatedBy) VALUES (@id, @p, @fg, @q, @b, @l, @lt, @s, @uid)",
                        new { id, p = u.PartId, fg = u.FgCode, q = u.QtyPerFg ?? 1m, b = u.BlankKg, l = u.LengthMm, lt = u.LifetimeQty, s = u.Row, uid }, tx);
                usesWritten++; changed = true;
            }
            if (!existing.ContainsKey(m.Code)) added++; else if (changed) updated++; else same++;
        }
        tx.Commit();
        return (added, updated, same, usesWritten, skipped);
    }

    // ---------------------------------------------------------------- helpers
    private sealed record UseRow(int UseID, int FgPartID, string FgCode, decimal QtyPerFg, decimal? BlankKg, decimal? LengthMm, decimal? LifetimeQty);
    private sealed record GoodUse(int Row, int PartId, string FgCode, decimal? QtyPerFg, decimal? BlankKg, decimal? LengthMm, decimal? LifetimeQty);

    private static bool SameUse(UseRow o, GoodUse u) => o.QtyPerFg == (u.QtyPerFg ?? 1m) && o.BlankKg == u.BlankKg && o.LengthMm == u.LengthMm && o.LifetimeQty == u.LifetimeQty;

    // existing uses per material, keyed by FG part (the UI save and the import may spell FgCode differently)
    private static Dictionary<int, Dictionary<int, UseRow>> ExistingUses(SqlConnection c, IEnumerable<int> ids, SqlTransaction tx = null)
    {
        var d = new Dictionary<int, Dictionary<int, UseRow>>();
        foreach (var ch in ids.Chunk(1000))
            foreach (var (mid, u) in c.Query<(int MaterialID, int UseID, int? FgPartID, string FgCode, decimal QtyPerFg, decimal? BlankKg, decimal? LengthMm, decimal? LifetimeQty)>(
                         "SELECT MaterialID, UseID, FgPartID, FgCode, QtyPerFg, BlankKg, LengthMm, LifetimeQty FROM MCS.MaterialUses WHERE MaterialID IN @ch AND FgPartID IS NOT NULL", new { ch }, tx)
                     .Select(x => (x.MaterialID, new UseRow(x.UseID, x.FgPartID.Value, x.FgCode, x.QtyPerFg, x.BlankKg, x.LengthMm, x.LifetimeQty))))
            {
                if (!d.TryGetValue(mid, out var m)) d[mid] = m = new Dictionary<int, UseRow>();
                m[u.FgPartID] = u;
            }
        return d;
    }

    // existing use of the same FG part, else (legacy row) of the same FgCode
    private static UseRow FindUse(Dictionary<int, UseRow> ou, GoodUse u) =>
        ou == null ? null : ou.TryGetValue(u.PartId, out var x) ? x : ou.Values.FirstOrDefault(y => string.Equals(y.FgCode, u.FgCode, StringComparison.OrdinalIgnoreCase));

    // FG code of the file -> Nexus.Parts (PART A or customer part no.): exactly one active match, otherwise error (never created)
    private static HashSet<string> ResolveFg(SqlConnection c, SqlTransaction tx, McsParsedFile f, out Dictionary<string, PartHit> byCode)
    {
        byCode = new Dictionary<string, PartHit>(StringComparer.OrdinalIgnoreCase);
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var codes = f.Materials.SelectMany(m => m.Uses).Select(u => u.FgCode).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        string col = f.FgBy == "PARTNUMBER" ? "PartNumber" : "PartA";
        var hits = new List<PartHit>();
        foreach (var ch in codes.Chunk(1000))
            hits.AddRange(c.Query<PartHit>($"SELECT PartID, LTRIM(RTRIM({col})) AS [Key], Description AS Name FROM Nexus.Parts WHERE IsActive = 1 AND LTRIM(RTRIM({col})) IN @ch", new { ch }, tx));
        foreach (var g in hits.GroupBy(h => h.Key, StringComparer.OrdinalIgnoreCase))
        {
            if (g.Count() == 1) byCode[g.Key] = g.First(); else set.Add(g.Key);
        }
        return set;
    }

    // same range / length rules as the edit forms, plus the column sizes of database/nexus/168 (Thai reason or null)
    public static string CheckParsed(string family, McsParsedMaterial m)
    {
        if (m.Problem != null) return m.Problem;
        if (m.Code == "") return "ไม่พบรหัสวัสดุ";
        string e = McsRules.CheckMaterial(new McsMaterialIn(family, m.Code, m.Name, m.Spec, m.Unit, m.PriceThb, m.LotSize, null, m.StockDays, m.Supplier, null, null, true), true);
        if (e != null) return e;
        if ((m.GroupName ?? "").Length > 100) return "ชื่อกลุ่มยาวเกิน 100 ตัวอักษร";
        foreach (var d in new[] { m.OD, m.ID, m.T }) if (d is > 999_999m or < -999_999m) return "ขนาด OD / ID / T เกินช่วงที่รองรับ";
        if (m.StickLengthMm is < 0 or > 9_999_999m) return "ความยาวหลอดเกินช่วงที่รองรับ";
        if (m.PriceUsd is < 0 or > 1_000_000_000m || m.MinLotKg is < 0 or > 1_000_000_000m) return "ราคา USD / MIN LOT เกินช่วงที่รองรับ";
        return null;
    }

    public static string CheckParsedUse(McsParsedUse u)
    {
        if (u.FgCode.Length > 60) return "รหัส FG ยาวเกิน 60 ตัวอักษร";
        if (u.QtyPerFg == null) return "ไม่มี QTY / FG ในไฟล์";
        return McsRules.CheckUse(new McsUseIn(1, u.QtyPerFg, u.BlankKg, u.LengthMm, u.LifetimeQty));
    }

    private static (List<GoodUse> Good, List<(McsParsedUse U, string Why)> Bad) SplitUses(McsParsedMaterial m, Dictionary<string, PartHit> by, HashSet<string> ambiguous)
    {
        var good = new List<GoodUse>(); var bad = new List<(McsParsedUse, string)>();
        foreach (var u in m.Uses)
        {
            string why = CheckParsedUse(u);
            if (why == null && ambiguous.Contains(u.FgCode)) why = "พบ FG หลายรายการใน Parts (ซ้ำ)";
            if (why == null && !by.ContainsKey(u.FgCode)) why = "ไม่พบ FG ใน Parts";
            // the Excel sums every child row, so several rows of one FG (BRACKET NO.1 / NO.2 ...) are added together
            int i = why == null ? good.FindIndex(g => string.Equals(g.FgCode, u.FgCode, StringComparison.OrdinalIgnoreCase)) : -1;
            if (i >= 0 && good[i].LifetimeQty != u.LifetimeQty) why = "FG ซ้ำในวัสดุเดียวกัน (อายุใช้งานไม่เท่ากัน)";
            if (why != null) { bad.Add((u, why + " - ไม่นำเข้า")); continue; }
            if (i >= 0) { var g = good[i]; good[i] = g with { QtyPerFg = Add(g.QtyPerFg, u.QtyPerFg), BlankKg = Add(g.BlankKg, u.BlankKg), LengthMm = Add(g.LengthMm, u.LengthMm) }; continue; }
            var p = by[u.FgCode];
            good.Add(new GoodUse(u.Row, p.PartID, u.FgCode, u.QtyPerFg, u.BlankKg, u.LengthMm, u.LifetimeQty));
        }
        return (good, bad);
        static decimal? Add(decimal? a, decimal? b) => a == null && b == null ? null : (a ?? 0) + (b ?? 0);
    }
}
