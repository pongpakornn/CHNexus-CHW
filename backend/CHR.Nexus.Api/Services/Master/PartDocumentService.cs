using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 📄 MASTER DATA › DOCUMENT CONTROL (script 119): 5 production documents per part, versioned (new upload = new Version, old = IsActive 0)
//    files live under Storage:DocumentsRoot (default <Storage root>\documents), disk name = GUID + extension, never the user file name
public sealed class PartDocumentService
{
    public static readonly string[] Types = { "QPOINT", "WI_OP", "WI_ABN", "SKILL", "PACKING" };
    public const long MaxBytes = 20L * 1024 * 1024;
    private static readonly string[] Exts = { ".pdf", ".png", ".jpg", ".jpeg", ".webp" };

    private readonly string _root;
    public PartDocumentService(IConfiguration cfg) =>
        _root = Path.GetFullPath(string.IsNullOrWhiteSpace(cfg["Storage:DocumentsRoot"]) ? Path.Combine(Storage.Root, "documents") : cfg["Storage:DocumentsRoot"].Trim());

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);

    public sealed class DocRow
    {
        public int DocId { get; set; }
        public int PartId { get; set; }
        public string DocType { get; set; }
        public string FileName { get; set; }
        public string ContentType { get; set; }
        public long SizeBytes { get; set; }
        public int Version { get; set; }
        public bool IsActive { get; set; }
        public string UploadedBy { get; set; }
        public DateTime UploadedAt { get; set; }
    }

    private const string DocSql = @"SELECT d.DocID AS DocId, d.PartID AS PartId, d.DocType, d.FileName, d.ContentType, d.SizeBytes, d.Version, d.IsActive,
                                           ISNULL(NULLIF(u.FullName, ''), d.UploadedBy) AS UploadedBy, d.UploadedAt
                                    FROM Nexus.PartDocuments d LEFT JOIN Nexus.Users u ON u.UserID = d.UploadedBy ";

    public List<object> Customers()
    {
        using var c = Conn();
        return c.Query(@"SELECT p.Customer AS code, ISNULL(NULLIF(LTRIM(RTRIM(mc.CustomerName)), ''), p.Customer) AS name, COUNT(1) AS parts
                         FROM Nexus.Parts p LEFT JOIN Master.Customers mc ON mc.CustomerCode = p.Customer
                         WHERE p.IsActive = 1 AND ISNULL(p.Customer, '') <> ''
                         GROUP BY p.Customer, mc.CustomerName ORDER BY p.Customer").Select(r => (object)r).ToList();
    }

    public List<object> Parts(string customer)
    {
        using var c = Conn();
        return c.Query(@"SELECT p.PartID AS partId, p.PartA AS partA, p.PartB AS partB, p.PartNumber AS partNumber, p.Description AS name, p.Customer AS customer
                         FROM Nexus.Parts p WHERE p.IsActive = 1 AND p.Customer = @cu ORDER BY p.PartA, p.PartB", new { cu = customer }).Select(r => (object)r).ToList();
    }

    public bool PartExists(int partId)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Nexus.Parts WHERE PartID = @p", new { p = partId }) > 0;
    }

    // 5 slots: current (IsActive) doc or null + number of versions
    public List<object> Slots(int partId)
    {
        using var c = Conn();
        var cur = c.Query<DocRow>(DocSql + "WHERE d.PartID = @p AND d.IsActive = 1", new { p = partId }).ToDictionary(d => d.DocType);
        var cnt = c.Query<(string T, int N)>("SELECT DocType, COUNT(1) FROM Nexus.PartDocuments WHERE PartID = @p GROUP BY DocType", new { p = partId }).ToDictionary(x => x.T, x => x.N);
        return Types.Select(t => (object)new { docType = t, current = cur.GetValueOrDefault(t), versions = cnt.GetValueOrDefault(t) }).ToList();
    }

    public List<DocRow> History(int partId, string type)
    {
        using var c = Conn();
        return c.Query<DocRow>(DocSql + "WHERE d.PartID = @p AND d.DocType = @t ORDER BY d.Version DESC", new { p = partId, t = type }).ToList();
    }

    public (string Path, string ContentType, string FileName)? File(int docId)
    {
        using var c = Conn();
        var r = c.QueryFirstOrDefault<(string S, string C, string F)?>("SELECT StoredName, ContentType, FileName FROM Nexus.PartDocuments WHERE DocID = @d", new { d = docId });
        if (r == null) return null;
        string full = Path.GetFullPath(Path.Combine(_root, r.Value.S));
        return full.StartsWith(_root.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase) && System.IO.File.Exists(full) ? (full, r.Value.C, r.Value.F) : null;
    }

    // pdf = %PDF- · png = 89 50 4E 47 · jpg = FF D8 FF · webp = RIFF....WEBP ; the extension must match the real content
    private static string Sniff(byte[] h) =>
        h.Length >= 5 && h[0] == 0x25 && h[1] == 0x50 && h[2] == 0x44 && h[3] == 0x46 && h[4] == 0x2D ? ".pdf" :
        h.Length >= 8 && h[0] == 0x89 && h[1] == 0x50 && h[2] == 0x4E && h[3] == 0x47 ? ".png" :
        h.Length >= 3 && h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF ? ".jpg" :
        h.Length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F' && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P' ? ".webp" : null;

    private static string ContentTypeOf(string ext) => ext switch { ".pdf" => "application/pdf", ".png" => "image/png", ".webp" => "image/webp", _ => "image/jpeg" };

    public async Task<(DocRow Doc, string Error)> SaveAsync(int partId, string type, IFormFile file, string userId)
    {
        if (file == null || file.Length == 0) return (null, "ไม่พบไฟล์ที่แนบ");
        if (file.Length > MaxBytes) return (null, "ไฟล์ใหญ่เกิน 20 MB");
        string name = Path.GetFileName(file.FileName ?? "file");
        string ext = Path.GetExtension(name).ToLowerInvariant();
        if (!Exts.Contains(ext)) return (null, "รองรับเฉพาะไฟล์ PDF / PNG / JPG / WEBP");
        var head = new byte[12];
        await using (var s = file.OpenReadStream()) { int n = await s.ReadAsync(head, 0, 12); Array.Resize(ref head, n); }
        string real = Sniff(head);
        if (real == null || (ext == ".jpeg" ? ".jpg" : ext) != real) return (null, "เนื้อไฟล์ไม่ตรงกับนามสกุล (รองรับ PDF / PNG / JPG / WEBP จริงเท่านั้น)");

        Directory.CreateDirectory(_root);
        string stored = Guid.NewGuid().ToString("N") + real;
        string full = Path.Combine(_root, stored);
        await using (var fs = new FileStream(full, FileMode.CreateNew, FileAccess.Write)) await file.CopyToAsync(fs);

        try
        {
            using var c = Conn();
            await c.OpenAsync();
            using var tx = c.BeginTransaction();
            int ver = await c.ExecuteScalarAsync<int>("SELECT ISNULL(MAX(Version), 0) + 1 FROM Nexus.PartDocuments WITH (UPDLOCK, HOLDLOCK) WHERE PartID = @p AND DocType = @t", new { p = partId, t = type }, tx);
            await c.ExecuteAsync("UPDATE Nexus.PartDocuments SET IsActive = 0 WHERE PartID = @p AND DocType = @t AND IsActive = 1", new { p = partId, t = type }, tx);
            int id = await c.ExecuteScalarAsync<int>(@"INSERT INTO Nexus.PartDocuments (PartID, DocType, FileName, StoredName, ContentType, SizeBytes, Version, IsActive, UploadedBy)
                                                       VALUES (@p, @t, @f, @s, @c, @z, @v, 1, @u); SELECT CAST(SCOPE_IDENTITY() AS INT)",
                new { p = partId, t = type, f = name.Length > 260 ? name[..260] : name, s = stored, c = ContentTypeOf(real), z = file.Length, v = ver, u = userId }, tx);
            tx.Commit();
            var doc = await c.QueryFirstAsync<DocRow>(DocSql + "WHERE d.DocID = @d", new { d = id });
            return (doc, null);
        }
        catch { try { System.IO.File.Delete(full); } catch { } throw; }
    }
}
