using CHR.Nexus.Api.Web;
using ClosedXML.Excel;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// PALLET CONTROL master (add / Excel import) + scan (IN / OUT / REPAIR) on Pallet.Pallets, history in Pallet.PalletMoves (database/nexus/157)
public sealed record PalletMasterRow(string PalletCode, string PalletType, string Customer, string CustomerName, string Status, string StatusText, string Origin, DateTime? CreatedAt, string CreatedBy);
public sealed record PalletMoveRow(long MoveId, string PalletCode, string PalletType, string Customer, string Action, string StatusBefore, string StatusAfter, string By, DateTime MovedAt);
public sealed record PalletScanResult(object Pallet, string Action, string StatusBefore, bool SameStatus, DateTime MovedAt);
public sealed class PalletInputException : Exception { public PalletInputException(string m) : base(m) { } }   // Thai message for the user

public static class PalletScanRules
{
    // QR may carry "CODE;TYPE;CUSTOMER": the pallet code is the text before the first ';'
    public static string ParseCode(string raw) { raw ??= ""; int i = raw.IndexOf(';'); return (i >= 0 ? raw[..i] : raw).Trim(); }

    public static string ActionOk(string a) { a = (a ?? "").Trim().ToUpperInvariant(); return a is "IN" or "OUT" or "REPAIR" ? a : null; }

    public static string StatusText(string status) => status switch { "IN" => "อยู่ในคลัง", "OUT" => "ไม่อยู่ในคลัง/ส่งออก", "REPAIR" => "ส่งซ่อม", _ => "" };

    // sync rule: the source row wins only when it is newer than the last edit made in CHR-Nexus (no local edit = source wins)
    public static bool SourceWins(DateTime? sourceUpdatedAt, DateTime? localUpdatedAt)
        => localUpdatedAt == null || (sourceUpdatedAt ?? new DateTime(1900, 1, 1)) > localUpdatedAt.Value;

    // returns Thai error or null
    public static string CheckNew(string code, string type, string customer, ISet<string> customers)
    {
        if (string.IsNullOrWhiteSpace(customer) || !customers.Contains(customer.Trim())) return $"ไม่พบลูกค้า '{(customer ?? "").Trim()}' ใน Master Data";
        if (string.IsNullOrWhiteSpace(code)) return "กรุณากรอกรหัสพาเลท";
        if (code.Trim().Length > 100) return "รหัสพาเลทยาวเกิน 100 ตัวอักษร";
        if (code.Contains(';')) return "รหัสพาเลทห้ามมี ; (เครื่องหมายนี้ใช้คั่นข้อมูลใน QR)";
        // the scan box turns text with a Thai letter back into the English keyboard layout: such a code could never be scanned
        if (code.Any(ch => ch is >= '\u0E00' and <= '\u0E7F')) return "รหัสพาเลทห้ามมีตัวอักษรไทย (สแกนไม่ได้) กรุณาใช้ภาษาอังกฤษ / ตัวเลข";
        if (string.IsNullOrWhiteSpace(type)) return "กรุณากรอกประเภทพาเลท (TYPE PALLET)";
        if (type.Trim().Length > 100) return "ประเภทพาเลทยาวเกิน 100 ตัวอักษร";
        return null;
    }
}

public sealed class PalletMasterService
{
    public sealed record Src(string Key, int Row, string Customer, string Type, string Code, string Error);
    public sealed record State(List<Src> Rows);
    private sealed record ScanRow(string PalletCode, string PalletType, string Cust, string Status);

    private static SqlConnection Main() => new(GlobalConfig.ConnStr);
    private static string T(string s) => (s ?? "").Trim();

    private static Dictionary<string, string> Customers(SqlConnection c) =>
        c.Query<string>("SELECT CustomerCode FROM Master.Customers WHERE IsActive = 1").Select(x => x.Trim()).GroupBy(x => x, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

    // add-picker source: all active customers
    public List<object> PickCustomers()
    {
        using var c = Main();
        return c.Query<(string Code, string Name)>(@"SELECT CustomerCode, NULLIF(ISNULL(NULLIF(CustomerNameThai, ''), CustomerName), '') FROM Master.Customers WHERE IsActive = 1 ORDER BY CustomerCode")
                .Select(x => (object)new { customer = x.Code, name = x.Name ?? x.Code }).ToList();
    }

    public List<PalletMasterRow> Master(string customer)
    {
        using var c = Main();
        var l = c.Query<PalletMasterRow>(
            @"SELECT p.PalletCode, ISNULL(p.PalletType, '') AS PalletType, ISNULL(NULLIF(p.CustomerShort, ''), '-') AS Customer,
                     ISNULL(NULLIF(ISNULL(NULLIF(mc.CustomerNameThai, ''), mc.CustomerName), ''), ISNULL(NULLIF(p.CustomerShort, ''), '-')) AS CustomerName,
                     p.Status, p.StatusText, p.Origin, p.CreatedAt, p.CreatedBy
              FROM Pallet.Pallets p LEFT JOIN Master.Customers mc ON mc.CustomerCode = p.CustomerCode
              WHERE (@c IS NULL OR ISNULL(NULLIF(p.CustomerShort, ''), '-') = @c)", new { c = string.IsNullOrWhiteSpace(customer) ? null : customer.Trim() }).ToList();
        l.Sort((a, b) => { int r = PalletRules.NaturalCompare(a.PalletType, b.PalletType); return r != 0 ? r : PalletRules.NaturalCompare(a.PalletCode, b.PalletCode); });
        return l;
    }

    // ---------------------------------------------------------------- ADD
    public void Add(string customer, string type, string code, string uid, string computer)
    {
        using var c = Main(); c.Open();
        var cust = Customers(c);
        string err = PalletScanRules.CheckNew(code, type, customer, cust.Keys.ToHashSet(StringComparer.OrdinalIgnoreCase));
        if (err != null) throw new PalletInputException(err);
        using var tx = c.BeginTransaction();
        if (!Insert(c, tx, cust[customer.Trim()], T(type), T(code), uid, computer))
            throw new PalletInputException($"รหัสพาเลท '{T(code)}' มีอยู่ในระบบแล้ว");
        tx.Commit();
        LiveBus.Publish("pallets");
    }

    private static bool Insert(SqlConnection c, SqlTransaction tx, string cust, string type, string code, string uid, string computer)
    {
        int n = c.Execute(@"IF NOT EXISTS (SELECT 1 FROM Pallet.Pallets WITH (UPDLOCK, HOLDLOCK) WHERE PalletCode = @code)
                            BEGIN
                                INSERT INTO Pallet.Pallets (PalletCode, PalletType, CustomerShort, CustomerCode, Status, StatusText, Origin, CreatedAt, CreatedBy, LocalUpdatedAt, LocalUpdatedBy, SyncedAt)
                                VALUES (@code, @type, @cust, @cust, 'IN', N'อยู่ในคลัง', 'NEXUS', SYSDATETIME(), @uid, SYSDATETIME(), @uid, SYSDATETIME());
                                INSERT INTO Pallet.PalletMoves (PalletCode, Action, StatusBefore, StatusAfter, UserID, Computer) VALUES (@code, 'REGISTER', NULL, 'IN', @uid, @pc);
                            END", new { code, type, cust, uid, pc = computer }, tx);
        return n > 0;   // 2 rows affected = inserted, 0 = existed
    }

    // ---------------------------------------------------------------- TEMPLATE
    public XLWorkbook Template()
    {
        var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("PALLET");
        var heads = new[] { "CUSTOMER", "TYPE PALLET", "PALLET CODE" };
        ImportTemplateService.Header(ws, heads, new double[] { 20, 24, 30 });
        ws.Cell(2, 1).Value = "EXAMPLE"; ws.Cell(2, 2).Value = "A NO."; ws.Cell(2, 3).Value = "EXAMPLE A NO.00001";
        ImportTemplateService.Body(ws, 2, heads.Length);
        ImportTemplateService.LeftAlign(ws, 2, 1, 2, 3);
        ws.Range(2, 1, 500, 3).Style.NumberFormat.Format = "@";
        ws.Range(2, 1, 500, 3).Style.Fill.BackgroundColor = XLColor.FromHtml("#FFF2CC");
        ws.SheetView.Freeze(1, 0);
        ImportTemplateService.Guide(wb, $"{Edition.AppName} - PALLET CONTROL > MASTER (IMPORT EXCEL)", new[]
        {
            ("CUSTOMER", "รหัสลูกค้าตาม MASTER DATA > CUSTOMER (CustomerCode) · ต้องมีอยู่ในระบบ"),
            ("TYPE PALLET", "ประเภทพาเลท · ไม่เกิน 100 ตัวอักษร"),
            ("PALLET CODE", "รหัสพาเลท (ตรงกับที่พิมพ์ใน QR) · ไม่เกิน 100 ตัว · ห้ามมี ; และตัวอักษรไทย · ห้ามซ้ำ"),
            ("รหัสที่มีอยู่แล้ว", "ข้ามเป็น SAME (ไม่แก้ไข) · เพิ่มได้เฉพาะรหัสใหม่ · สถานะเริ่มต้น = อยู่ในคลัง"),
            ("", "ลบตัวอย่าง (แถว EXAMPLE) ก่อนนำเข้า แล้วกรอกในชีท PALLET"),
        });
        wb.Worksheet(1).SetTabActive();
        return wb;
    }

    // ---------------------------------------------------------------- IMPORT (preview, nothing written)
    public (List<Src> Rows, List<ImportErrorDto> Errors) Parse(IXLWorksheet ws)
    {
        int hr = 0, cCust = 0, cType = 0, cCode = 0;
        int lastHead = Math.Min(10, ws.LastRowUsed()?.RowNumber() ?? 0);
        for (int r = 1; r <= lastHead && hr == 0; r++)
        {
            int a = 0, b = 0, d = 0;
            foreach (var c in ws.Row(r).CellsUsed())
            {
                string t = c.GetString().Trim().ToUpperInvariant();
                if (t == "CUSTOMER" && a == 0) a = c.Address.ColumnNumber;
                else if (t == "TYPE PALLET" && b == 0) b = c.Address.ColumnNumber;
                else if (t == "PALLET CODE" && d == 0) d = c.Address.ColumnNumber;
            }
            if (a > 0 && b > 0 && d > 0) { hr = r; cCust = a; cType = b; cCode = d; }
        }
        if (hr == 0) throw new InvalidOperationException("ไม่ใช่ไฟล์ Template พาเลท (ไม่พบหัวคอลัมน์ CUSTOMER / TYPE PALLET / PALLET CODE) · ดาวน์โหลด TEMPLATE จากหน้านี้");
        int last = ws.LastRowUsed()?.RowNumber() ?? hr;
        if (last - hr > 5000) throw new InvalidOperationException("ไฟล์มีเกิน 5,000 แถว กรุณาแบ่งไฟล์");
        var rows = new List<Src>();
        for (int r = hr + 1; r <= last; r++)
        {
            string cu = T(ws.Cell(r, cCust).GetString()), ty = cType > 0 ? T(ws.Cell(r, cType).GetString()) : "", co = T(ws.Cell(r, cCode).GetString());
            if (cu.Length == 0 && ty.Length == 0 && co.Length == 0) continue;
            rows.Add(new($"R{r}", r, cu, ty, co, null));
        }
        if (rows.Count == 0) throw new InvalidOperationException("ไม่พบแถวข้อมูลในไฟล์");
        return (rows, null);
    }

    // status per row: NEW | SAME (already exists) | INVALID (reason in Note; also duplicate code inside the file)
    public (List<ImportRowDto> Rows, List<ImportErrorDto> Errors) Preview(List<Src> src)
    {
        using var c = Main();
        var cust = Customers(c); var set = cust.Keys.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var have = c.Query<string>("SELECT PalletCode FROM Pallet.Pallets").ToHashSet(StringComparer.OrdinalIgnoreCase);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var rows = new List<ImportRowDto>(); var errs = new List<ImportErrorDto>();
        foreach (var s in src)
        {
            string err = PalletScanRules.CheckNew(s.Code, s.Type, s.Customer, set);
            if (err == null && !seen.Add(s.Code)) err = "รหัสซ้ำในไฟล์ (ใช้แถวบนสุด)";
            string st = err != null ? ImportReview.Invalid : have.Contains(s.Code) ? ImportReview.Same : ImportReview.New;
            if (err != null) errs.Add(new($"Row {s.Row}", err));
            rows.Add(new(s.Key, st, s.Code, $"{s.Customer} · {s.Type}", new() { new("CUSTOMER", "", s.Customer), new("TYPE PALLET", "", s.Type) }, err, null));
        }
        return (rows, errs);
    }

    public (int Added, int Same, int Skipped) Apply(State st, ImportApplyRequest req, string uid, string computer)
    {
        var ex = (req.Exclude ?? new()).ToHashSet();
        using var c = Main(); c.Open();
        var cust = Customers(c); var set = cust.Keys.ToHashSet(StringComparer.OrdinalIgnoreCase);
        int added = 0, same = 0, skipped = 0;
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using var tx = c.BeginTransaction();
        foreach (var s in st.Rows)
        {
            if (ex.Contains(s.Key) || PalletScanRules.CheckNew(s.Code, s.Type, s.Customer, set) != null || !seen.Add(s.Code)) { skipped++; continue; }
            if (Insert(c, tx, cust[s.Customer], s.Type, s.Code, uid, computer)) added++; else same++;
        }
        tx.Commit();
        if (added > 0) LiveBus.Publish("pallets");
        return (added, same, skipped);
    }

    // ---------------------------------------------------------------- SCAN
    public PalletScanResult Scan(string raw, string action, string uid, string computer)
    {
        string code = PalletScanRules.ParseCode(raw);
        string act = PalletScanRules.ActionOk(action);
        if (code.Length == 0) throw new PalletInputException("กรุณาสแกนหรือกรอกรหัสพาเลท");
        if (act == null) throw new PalletInputException("ACTION ต้องเป็น IN / OUT / REPAIR");
        using var c = Main(); c.Open();
        using var tx = c.BeginTransaction();
        var p = c.QuerySingleOrDefault<ScanRow>(
            @"SELECT PalletCode, ISNULL(PalletType, '') AS PalletType, ISNULL(NULLIF(CustomerShort, ''), '-') AS Cust, Status FROM Pallet.Pallets WITH (UPDLOCK, ROWLOCK) WHERE PalletCode = @code", new { code }, tx);
        if (p == null) throw new PalletInputException($"ไม่พบพาเลทรหัส {code} ในระบบ");
        var now = c.ExecuteScalar<DateTime>("SELECT SYSDATETIME()", transaction: tx);
        string text = PalletScanRules.StatusText(act);
        // same status = warning only: no move row, no status write, so FREQ counts real changes only
        if (p.Status == act) { tx.Commit(); return new PalletScanResult(new { palletCode = p.PalletCode, palletType = p.PalletType, customer = p.Cust, status = act, statusText = text }, act, p.Status, true, now); }
        c.Execute(@"UPDATE Pallet.Pallets SET Status = @act, StatusText = @text, LocalUpdatedAt = SYSDATETIME(), LocalUpdatedBy = @uid WHERE PalletCode = @pc;
                    INSERT INTO Pallet.PalletMoves (PalletCode, Action, StatusBefore, StatusAfter, UserID, Computer) VALUES (@pc, @act, @before, @act, @uid, @comp);",
                   new { act, text, uid, pc = p.PalletCode, before = p.Status, comp = computer }, tx);
        tx.Commit();
        LiveBus.Publish("pallets");
        return new PalletScanResult(new { palletCode = p.PalletCode, palletType = p.PalletType, customer = p.Cust, status = act, statusText = text }, act, p.Status, p.Status == act, now);
    }

    // ---------------------------------------------------------------- MOVES
    public (List<PalletMoveRow> Rows, bool Truncated) Moves(DateTime from, DateTime toExclusive, string code, string action, int limit)
    {
        using var c = Main();
        var l = c.Query<PalletMoveRow>(
            @"SELECT TOP (@top) m.MoveID AS MoveId, m.PalletCode, ISNULL(p.PalletType, '') AS PalletType, ISNULL(NULLIF(p.CustomerShort, ''), '-') AS Customer, m.Action, m.StatusBefore, m.StatusAfter,
                     ISNULL(NULLIF(u.FullName, ''), m.UserID) AS [By], m.MovedAt
              FROM Pallet.PalletMoves m LEFT JOIN Pallet.Pallets p ON p.PalletCode = m.PalletCode LEFT JOIN Nexus.Users u ON u.UserID = m.UserID
              WHERE m.MovedAt >= @from AND m.MovedAt < @to AND (@code IS NULL OR m.PalletCode LIKE '%' + @code + '%') AND (@action IS NULL OR m.Action = @action)
              ORDER BY m.MovedAt DESC, m.MoveID DESC",
            new { top = limit + 1, from, to = toExclusive, code = string.IsNullOrWhiteSpace(code) ? null : code.Trim().Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]"), action = PalletScanRules.ActionOk(action) ?? (T(action).ToUpperInvariant() == "REGISTER" ? "REGISTER" : null) }).ToList();
        bool cut = l.Count > limit;
        if (cut) l.RemoveAt(l.Count - 1);
        return (l, cut);
    }
}
