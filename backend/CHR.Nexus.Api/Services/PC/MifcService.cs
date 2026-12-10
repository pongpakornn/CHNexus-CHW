using System.Data;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// 🧭 PC › MIFC (schema Mifc, script 106) - port of the CHR-MIFC ChartService to Dapper, same JSON shapes (docs/API.md)
//   charts: optimistic concurrency on Version (UPDATE ... WHERE Version = @v, 0 rows = 409 / 404), soft delete, one history row per write
//   tools: override rows of built-in symbols / line types + custom rows (images in Storage.MifcTools as <id>.<ext>)
//   users are stored as UserID and shown as Nexus.Users.FullName

/// <summary>expected error with an HTTP status (400 / 404 / 409) and a Thai message</summary>
public sealed class MifcException(int status, string message) : InvalidOperationException(message)
{
    public int Status { get; } = status;
}

public class MifcChartSummary
{
    public int Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public string LineName { get; set; }
    public string PartNo { get; set; }
    public string PartName { get; set; }
    public string Customer { get; set; }       // script 107
    public string ChartType { get; set; } = "";
    public string Status { get; set; } = "";
    public string Description { get; set; }
    public int NodeCount { get; set; }
    public int EdgeCount { get; set; }
    public int Version { get; set; }
    public string CreatedBy { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public string UpdatedBy { get; set; } = "";
    public DateTime UpdatedAt { get; set; }
}

public sealed class MifcChartDetail : MifcChartSummary
{
    [JsonPropertyOrder(1)] public string FlowJson { get; set; }
}

public sealed class MifcChartHistory
{
    public int Id { get; set; }
    public int Version { get; set; }
    public string Action { get; set; } = "";
    public string ChangedBy { get; set; } = "";
    public DateTime ChangedAt { get; set; }
}

public class MifcChartRequest
{
    public string Code { get; set; }
    public string Name { get; set; }
    public string LineName { get; set; }
    public string PartNo { get; set; }
    public string PartName { get; set; }
    public string Customer { get; set; }
    public string ChartType { get; set; }
    public string Description { get; set; }
}

public sealed class MifcChartUpdateRequest : MifcChartRequest
{
    public int? Version { get; set; }
}

public sealed class MifcFlowRequest
{
    public string FlowJson { get; set; }
    public int? Version { get; set; }
}

public sealed class MifcToolRow
{
    public int Id { get; set; }
    public string Kind { get; set; }
    public string ToolKey { get; set; }
    public string Name { get; set; }
    public string Category { get; set; }
    public string ImageFile { get; set; }
    public string Props { get; set; }
    public bool IsBuiltIn { get; set; }
    public bool IsActive { get; set; }
    public int SortNo { get; set; }
    public string UpdatedBy { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public sealed class MifcToolRequest
{
    public string Kind { get; set; }
    public string Key { get; set; }
    public string Name { get; set; }
    public string Category { get; set; }
    public JsonElement? Props { get; set; }
    public bool? IsActive { get; set; }
    public int? SortNo { get; set; }
}

public sealed class MifcService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);

    private static MifcException Bad(string m) => new(400, m);
    private static MifcException NotFound(int id) => new(404, $"ไม่พบแผนภูมิ #{id} (อาจถูกลบไปแล้ว)");
    private static MifcException DupCode(string code) => new(409, $"รหัส {code} ถูกใช้กับแผนภูมิอื่นแล้ว");
    private static bool IsDup(SqlException e) => e.Number is 2601 or 2627;

    private const string Who = "COALESCE(NULLIF(LTRIM({0}.FullName), ''), {1})";
    private static string SummaryCols => $@"c.Id, c.Code, c.Name, c.LineName, c.PartNo, c.PartName, {(DbSchema.HasMifcCustomer ? "c.Customer" : "CAST(NULL AS NVARCHAR(50)) AS Customer")}, c.ChartType, c.Status, c.Description,
        c.NodeCount, c.EdgeCount, c.Version, {string.Format(Who, "cu", "c.CreatedBy")} AS CreatedBy, c.CreatedAt,
        {string.Format(Who, "uu", "c.UpdatedBy")} AS UpdatedBy, c.UpdatedAt";
    private const string ChartFrom = @" FROM Mifc.Charts c LEFT JOIN Nexus.Users cu ON cu.UserID = c.CreatedBy LEFT JOIN Nexus.Users uu ON uu.UserID = c.UpdatedBy";

    // ------------------------------------------------------------------ charts: queries

    public List<MifcChartSummary> List(string search, string status, string chartType)
    {
        string st = Filter(status, MifcRules.Statuses, "status");
        string ty = Filter(chartType, MifcRules.ChartTypes, "chartType");
        string term = (search ?? "").Trim();
        if (term.Length > 200) term = term[..200];
        string like = term.Length == 0 ? null : "%" + term.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_").Replace("[", "\\[") + "%";
        using var c = Conn();
        return c.Query<MifcChartSummary>("SELECT " + SummaryCols + ChartFrom + @"
            WHERE c.IsDeleted = 0 AND (@st IS NULL OR c.Status = @st) AND (@ty IS NULL OR c.ChartType = @ty)
              AND (@like IS NULL OR c.Code LIKE @like ESCAPE '\' OR c.Name LIKE @like ESCAPE '\' OR c.LineName LIKE @like ESCAPE '\'
                   OR c.PartNo LIKE @like ESCAPE '\' OR c.PartName LIKE @like ESCAPE '\')
            ORDER BY c.UpdatedAt DESC, c.Id DESC", new { st, ty, like }).ToList();
    }

    // "" / "all" = no filter · unknown value = 400
    private static string Filter(string v, string[] allowed, string field)
    {
        if (string.IsNullOrWhiteSpace(v) || v.Trim().Equals("all", StringComparison.OrdinalIgnoreCase)) return null;
        return MifcRules.Normalize(v, allowed) ?? throw Bad($"{field} ต้องเป็น {string.Join(" / ", allowed)}");
    }

    public MifcChartDetail Get(int id)
    {
        using var c = Conn();
        return c.QuerySingleOrDefault<MifcChartDetail>("SELECT " + SummaryCols + ", c.FlowJson" + ChartFrom + " WHERE c.Id = @id AND c.IsDeleted = 0", new { id })
            ?? throw NotFound(id);
    }

    public List<MifcChartHistory> History(int id)
    {
        using var c = Conn();
        if (c.ExecuteScalar<int?>("SELECT 1 FROM Mifc.Charts WHERE Id = @id AND IsDeleted = 0", new { id }) == null) throw NotFound(id);
        return c.Query<MifcChartHistory>($@"SELECT h.Id, h.Version, h.Action, {string.Format(Who, "u", "h.ChangedBy")} AS ChangedBy, h.ChangedAt
            FROM Mifc.ChartHistories h LEFT JOIN Nexus.Users u ON u.UserID = h.ChangedBy
            WHERE h.ChartId = @id ORDER BY h.Id DESC", new { id }).ToList();
    }

    // ------------------------------------------------------------------ charts: commands

    private sealed record Meta(string Code, string Name, string LineName, string PartNo, string PartName, string ChartType, string Description, string Customer);

    private static Meta Validate(MifcChartRequest r, string defaultType)
    {
        if (r == null) throw Bad("ไม่มีข้อมูลที่ส่งมา");
        string name = Clean(r.Name) ?? throw Bad("กรุณากรอกชื่อแผนภูมิ (NAME)");
        Max("NAME", name, 200);
        string code = Clean(r.Code), line = Clean(r.LineName), pno = Clean(r.PartNo), pname = Clean(r.PartName), desc = Clean(r.Description);
        string cust = Clean(r.Customer); Max("CUSTOMER", cust, 50);
        Max("CODE", code, 50); Max("LINE", line, 200); Max("PART NO", pno, 200); Max("PART NAME", pname, 200); Max("DESCRIPTION", desc, 1000);
        string type = defaultType;
        if (!string.IsNullOrWhiteSpace(r.ChartType))
            type = MifcRules.Normalize(r.ChartType, MifcRules.ChartTypes) ?? throw Bad($"CHART TYPE ต้องเป็น {string.Join(" / ", MifcRules.ChartTypes)}");
        return new Meta(code, name, line, pno, pname, type, desc, cust);
    }

    /// <summary>parts of STORE-FG + STORE-WIP for ADD / EDIT MIFC (customer -> part no / product name pick) · read only</summary>
    public List<dynamic> Parts()
    {
        using var c = Conn();
        return c.Query(@"SELECT p.PartID AS id, COALESCE(NULLIF(LTRIM(RTRIM(p.PartNumber)), ''), NULLIF(LTRIM(RTRIM(p.PartA)), ''), NULLIF(LTRIM(RTRIM(p.PartB)), ''), p.PartCode) AS partNo,
                                 ISNULL(LTRIM(RTRIM(p.Description)), '') AS name, ISNULL(LTRIM(RTRIM(p.Customer)), '') AS customer,
                                 STRING_AGG(CASE s.StockCode WHEN 'STORE-FG' THEN 'FG' ELSE 'WIP' END, '/') WITHIN GROUP (ORDER BY s.StockCode) AS stock
                          FROM Nexus.Parts p WITH (NOLOCK)
                          JOIN Nexus.PartStocks ps WITH (NOLOCK) ON ps.PartID = p.PartID
                          JOIN Nexus.Stocks s WITH (NOLOCK) ON s.StockID = ps.StockID AND s.StockCode IN ('STORE-FG', 'STORE-WIP')
                          WHERE p.IsActive = 1
                          GROUP BY p.PartID, p.PartNumber, p.PartA, p.PartB, p.PartCode, p.Description, p.Customer
                          ORDER BY customer, partNo").ToList();
    }

    private static string Clean(string v) { v = v?.Trim(); return string.IsNullOrEmpty(v) ? null : v; }
    private static void Max(string field, string v, int max) { if (v != null && v.Length > max) throw Bad($"{field} ยาวได้ไม่เกิน {max} ตัวอักษร"); }

    private static T InTx<T>(Func<SqlConnection, IDbTransaction, T> work)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var r = work(c, tx);
        tx.Commit();
        return r;
    }

    private static void AddHistory(SqlConnection c, IDbTransaction tx, int id, int version, string action, string uid, string flowJson = null)
        => c.Execute("INSERT INTO Mifc.ChartHistories (ChartId, Version, Action, FlowJson, ChangedBy) VALUES (@id, @version, @action, @flowJson, @uid)",
                     new { id, version, action, flowJson, uid }, tx);

    public MifcChartDetail Create(MifcChartRequest r, string uid)
    {
        var m = Validate(r, "Initial");
        int id;
        try
        {
            id = InTx((c, tx) =>
            {
                string code = m.Code ?? NextCode(c, tx);
                int newId = c.ExecuteScalar<int>(@"INSERT INTO Mifc.Charts (Code, Name, LineName, PartNo, PartName, ChartType, Status, Description, Version, CreatedBy, UpdatedBy)
                    OUTPUT INSERTED.Id VALUES (@code, @Name, @LineName, @PartNo, @PartName, @ChartType, N'Draft', @Description, 1, @uid, @uid)",
                    new { code, m.Name, m.LineName, m.PartNo, m.PartName, m.ChartType, m.Description, uid }, tx);
                if (DbSchema.HasMifcCustomer) c.Execute("UPDATE Mifc.Charts SET Customer = @cust WHERE Id = @newId", new { cust = m.Customer, newId }, tx);
                AddHistory(c, tx, newId, 1, "created", uid);
                return newId;
            });
        }
        catch (SqlException e) when (IsDup(e)) { throw m.Code != null ? DupCode(m.Code) : new MifcException(409, "สร้างรหัสแผนภูมิไม่สำเร็จ กรุณาลองใหม่"); }
        return Get(id);
    }

    // MIFC-{yyyy}-{0001}: next number after the highest code of this year (deleted rows included); range lock = no race between creates
    private static string NextCode(SqlConnection c, IDbTransaction tx)
    {
        string prefix = $"MIFC-{DateTime.Now.Year:D4}-";
        var codes = c.Query<string>("SELECT Code FROM Mifc.Charts WITH (UPDLOCK, HOLDLOCK) WHERE Code LIKE @p", new { p = prefix + "%" }, tx);
        int max = 0;
        foreach (var code in codes)
            if (int.TryParse(code.AsSpan(prefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out int n) && n > max) max = n;
        return prefix + (max + 1).ToString("D4", CultureInfo.InvariantCulture);
    }

    // 0 rows updated: deleted / missing = 404, else someone saved first = 409 with who + version
    private static MifcException Lost(SqlConnection c, IDbTransaction tx, int id)
    {
        var cur = c.QuerySingleOrDefault<(int Version, string By)>($@"SELECT c.Version, {string.Format(Who, "u", "c.UpdatedBy")}
            FROM Mifc.Charts c LEFT JOIN Nexus.Users u ON u.UserID = c.UpdatedBy WHERE c.Id = @id AND c.IsDeleted = 0", new { id }, tx);
        if (cur.By == null) return NotFound(id);
        return new MifcException(409, $"แผนภูมินี้ถูกแก้ไขโดย {cur.By} แล้ว (เวอร์ชัน {cur.Version}) กรุณาโหลดใหม่แล้วลองอีกครั้ง");
    }

    public MifcChartDetail Update(int id, MifcChartUpdateRequest r, string uid)
    {
        var m = Validate(r, null);
        int v = r.Version ?? throw Bad("ไม่มีเลขเวอร์ชัน (version)");
        try
        {
            InTx((c, tx) =>
            {
                int? nv = c.ExecuteScalar<int?>(@"UPDATE Mifc.Charts SET Code = ISNULL(@Code, Code), Name = @Name, LineName = @LineName, PartNo = @PartNo, PartName = @PartName,
                        ChartType = ISNULL(@ChartType, ChartType), Description = @Description, Version = Version + 1, UpdatedBy = @uid, UpdatedAt = GETDATE()
                    OUTPUT INSERTED.Version WHERE Id = @id AND IsDeleted = 0 AND Version = @v",
                    new { m.Code, m.Name, m.LineName, m.PartNo, m.PartName, m.ChartType, m.Description, uid, id, v }, tx);
                if (nv == null) throw Lost(c, tx, id);
                if (DbSchema.HasMifcCustomer) c.Execute("UPDATE Mifc.Charts SET Customer = @cust WHERE Id = @id", new { cust = m.Customer, id }, tx);
                AddHistory(c, tx, id, nv.Value, "updated", uid);
                return 0;
            });
        }
        catch (SqlException e) when (IsDup(e)) { throw DupCode(m.Code); }
        return Get(id);
    }

    public MifcChartDetail SaveFlow(int id, MifcFlowRequest r, string uid)
    {
        if (r == null) throw Bad("ไม่มีข้อมูลที่ส่งมา");
        if (MifcRules.CheckFlow(r.FlowJson, out var counts) is { } bad) throw Bad(bad);
        int v = r.Version ?? throw Bad("ไม่มีเลขเวอร์ชัน (version)");
        InTx((c, tx) =>
        {
            bool same = c.ExecuteScalar<int>("SELECT COUNT(1) FROM Mifc.Charts WHERE Id = @id AND FlowJson = @f", new { id, f = r.FlowJson }, tx) > 0;
            int? nv = c.ExecuteScalar<int?>(@"UPDATE Mifc.Charts SET FlowJson = @f, NodeCount = @n, EdgeCount = @e, Status = N'Active',
                    Version = Version + 1, UpdatedBy = @uid, UpdatedAt = GETDATE()
                OUTPUT INSERTED.Version WHERE Id = @id AND IsDeleted = 0 AND Version = @v",
                new { f = r.FlowJson, n = counts.NodeCount, e = counts.EdgeCount, uid, id, v }, tx);
            if (nv == null) throw Lost(c, tx, id);
            // history row always (who / when); the full flow copy only when it changed, and only the latest 20 copies per chart (DB growth cap)
            AddHistory(c, tx, id, nv.Value, "flowSaved", uid, same ? null : r.FlowJson);
            c.Execute(@"UPDATE Mifc.ChartHistories SET FlowJson = NULL WHERE ChartId = @id AND FlowJson IS NOT NULL
                        AND Id NOT IN (SELECT TOP 20 Id FROM Mifc.ChartHistories WHERE ChartId = @id AND FlowJson IS NOT NULL ORDER BY Id DESC)", new { id }, tx);
            return 0;
        });
        return Get(id);
    }

    /// <summary>soft delete (as the repo); returns the code for the Activity Log</summary>
    public string Delete(int id, string uid) => InTx((c, tx) =>
    {
        var row = c.QuerySingleOrDefault<(int Version, string Code)>(@"UPDATE Mifc.Charts SET IsDeleted = 1, Version = Version + 1, UpdatedBy = @uid, UpdatedAt = GETDATE()
            OUTPUT INSERTED.Version, INSERTED.Code WHERE Id = @id AND IsDeleted = 0", new { uid, id }, tx);
        if (row.Code == null) throw NotFound(id);
        AddHistory(c, tx, id, row.Version, "deleted", uid);
        return row.Code;
    });

    // ------------------------------------------------------------------ tools

    private static readonly string ToolCols = $@"t.Id, t.Kind, t.ToolKey, t.Name, t.Category, t.ImageFile, t.Props, t.IsBuiltIn, t.IsActive, t.SortNo,
        {string.Format(Who, "u", "t.UpdatedBy")} AS UpdatedBy, t.UpdatedAt FROM Mifc.Tools t LEFT JOIN Nexus.Users u ON u.UserID = t.UpdatedBy";

    public List<MifcToolRow> Tools()
    {
        using var c = Conn();
        return c.Query<MifcToolRow>("SELECT " + ToolCols + " ORDER BY t.Kind DESC, t.SortNo, t.Id").ToList();
    }

    public MifcToolRow Tool(int id)
    {
        using var c = Conn();
        return c.QuerySingleOrDefault<MifcToolRow>("SELECT " + ToolCols + " WHERE t.Id = @id", new { id })
            ?? throw new MifcException(404, "ไม่พบเครื่องมือนี้ (อาจถูกลบไปแล้ว)");
    }

    private static (string Name, string Category, string Props) CheckTool(MifcToolRequest r)
    {
        if (r == null) throw Bad("ไม่มีข้อมูลที่ส่งมา");
        string name = Clean(r.Name) ?? throw Bad("กรุณากรอกชื่อ (NAME)");
        Max("NAME", name, 100);
        string cat = Clean(r.Category);
        Max("CATEGORY", cat, 60);
        if (MifcRules.CheckProps(r.Props, out string props) is { } bad) throw Bad(bad);
        return (name, cat, props);
    }

    public MifcToolRow CreateTool(MifcToolRequest r, string uid)
    {
        var (name, cat, props) = CheckTool(r);
        string kind = MifcRules.Normalize(r.Kind, MifcRules.ToolKinds) ?? throw Bad("KIND ต้องเป็น SYMBOL หรือ LINE");
        if (MifcRules.CheckToolKey(r.Key, out string key, out bool builtIn) is { } bad) throw Bad(bad);
        int id;
        try
        {
            id = InTx((c, tx) =>
            {
                // custom row: temporary unique key, then "custom-<id>"
                int newId = c.ExecuteScalar<int>(@"INSERT INTO Mifc.Tools (Kind, ToolKey, Name, Category, Props, IsBuiltIn, IsActive, SortNo, CreatedBy, UpdatedBy)
                    OUTPUT INSERTED.Id VALUES (@kind, @k, @name, @cat, @props, @builtIn, @active, @sort, @uid, @uid)",
                    new { kind, k = builtIn ? key : "tmp-" + Guid.NewGuid().ToString("N"), name, cat, props, builtIn, active = r.IsActive ?? true, sort = r.SortNo ?? 0, uid }, tx);
                if (!builtIn) c.Execute("UPDATE Mifc.Tools SET ToolKey = CONCAT(N'custom-', Id) WHERE Id = @newId", new { newId }, tx);
                return newId;
            });
        }
        catch (SqlException e) when (IsDup(e)) { throw new MifcException(409, $"มีการปรับแต่ง {kind} \"{key}\" อยู่แล้ว กรุณาแก้ไขรายการเดิม"); }
        return Tool(id);
    }

    public MifcToolRow UpdateTool(int id, MifcToolRequest r, string uid)
    {
        var (name, cat, props) = CheckTool(r);
        using (var c = Conn())
            if (c.Execute(@"UPDATE Mifc.Tools SET Name = @name, Category = @cat, Props = @props, IsActive = ISNULL(@active, IsActive), SortNo = ISNULL(@sort, SortNo),
                    UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE Id = @id", new { name, cat, props, active = r.IsActive, sort = r.SortNo, uid, id }) == 0)
                throw new MifcException(404, "ไม่พบเครื่องมือนี้ (อาจถูกลบไปแล้ว)");
        return Tool(id);
    }

    /// <summary>removes the row (custom = gone, override = back to the built-in default) and its image file</summary>
    public MifcToolRow DeleteTool(int id)
    {
        var t = Tool(id);
        using (var c = Conn()) c.Execute("DELETE FROM Mifc.Tools WHERE Id = @id", new { id });
        DeleteImageFiles(id);
        return t;
    }

    public static readonly string[] ImageExts = { ".png", ".jpg", ".webp" };

    public static string ImagePath(int id, string imageFile)
    {
        string ext = Path.GetExtension(imageFile ?? "").ToLowerInvariant();
        return ImageExts.Contains(ext) ? Path.Combine(Storage.MifcTools, id.ToString(CultureInfo.InvariantCulture) + ext) : null;   // never a name from outside
    }

    private static void DeleteImageFiles(int id, string keep = null)
    {
        foreach (var ext in ImageExts.Where(e => e != keep))
        {
            string p = Path.Combine(Storage.MifcTools, id.ToString(CultureInfo.InvariantCulture) + ext);
            if (File.Exists(p)) File.Delete(p);
        }
    }

    /// <summary>bytes already checked by the caller (size + MifcRules.ImageExt); temp file + move = a reader never gets half a file</summary>
    public async Task<MifcToolRow> SaveImage(int id, byte[] data, string ext, string uid)
    {
        Tool(id);   // 404 before touching the disk
        Directory.CreateDirectory(Storage.MifcTools);
        string dest = Path.Combine(Storage.MifcTools, id.ToString(CultureInfo.InvariantCulture) + ext), tmp = dest + "." + Guid.NewGuid().ToString("N") + ".tmp";
        await File.WriteAllBytesAsync(tmp, data);
        File.Move(tmp, dest, overwrite: true);
        DeleteImageFiles(id, keep: ext);
        using (var c = Conn())
            c.Execute("UPDATE Mifc.Tools SET ImageFile = @f, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE Id = @id", new { f = id + ext, uid, id });
        return Tool(id);
    }

    public MifcToolRow DeleteImage(int id, string uid)
    {
        Tool(id);
        using (var c = Conn())
            c.Execute("UPDATE Mifc.Tools SET ImageFile = NULL, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE Id = @id", new { uid, id });
        DeleteImageFiles(id);
        return Tool(id);
    }
}
