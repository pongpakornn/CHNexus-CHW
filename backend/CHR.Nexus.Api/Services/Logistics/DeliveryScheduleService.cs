using System.Data;
using System.Globalization;
using ClosedXML.Excel;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Kinds = System.Collections.Generic.Dictionary<string, System.Collections.Generic.Dictionary<int, decimal>>;

namespace Nexus.Services;

// DELIVERY & LOGISTICS > DELIVERY SCHEDULE (schema LG, database/nexus/91 + 96): sales monthly file, one sheet per customer.
//   LG.DsItems = parts the user selected per customer (persist across months) · LG.DsCells = quantities (ItemID, month, kind, day)
public sealed record DsRowDto(string Customer, string PartNo, string Po, decimal? Order, int SortNo,
    Dictionary<string, decimal> Plan, Dictionary<string, decimal> Actl, Dictionary<string, decimal> Bal, Dictionary<string, decimal> Stock);
public sealed record DsLastFile(string FileName, string ImportedBy, DateTime ImportedDate);
public sealed record DsHistoryRow(int FileId, string FileName, string Sheets, int Parts, int Cells, string ImportedBy, DateTime ImportedDate);
public sealed record DsCard(string Customer, string Name, int Parts, decimal Plan, decimal Actl, DateTime? UpdatedAt);
public sealed class DsItem
{
    public int ItemId { get; set; } public string Customer { get; set; } public int? PartId { get; set; } public string PartNo { get; set; } public int SortNo { get; set; }
    public string Po { get; set; } public decimal? OrderQty { get; set; } public bool IsDeleted { get; set; }
    public string PartCode { get; set; } public string PartA { get; set; } public string PartB { get; set; } public string PartName { get; set; } public string PackSize { get; set; } public string ImageFileName { get; set; }
}
public sealed record DsPartKey(int PartId, string PartNumber, string PartCode, string PartA);
// one file block after matching: Old = what the DB holds now for that item + month (empty for a new item)
public sealed record DsPlanRow(string Key, string Customer, string PartNo, string Po, decimal? Order, int? PartId, int? ItemId, bool Revive, bool Duplicate, Kinds Cells, Kinds Old);

// pure rules (unit tested): part matching, sheet -> customer, diff, totals, cell validation
public static class DeliveryScheduleRules
{
    public static readonly string[] KindNames = { "PLAN", "ACTL", "BAL", "STOCK" };
    public static string Norm(string s) => ImportReview.NormKey(s);

    // Part Number first, then Part Code, then Part A (same priority as WOF); first part wins a key
    public static Dictionary<string, int> PartIndex(IEnumerable<DsPartKey> parts)
    {
        var l = parts.ToList(); var d = new Dictionary<string, int>();
        foreach (var sel in new Func<DsPartKey, string>[] { p => p.PartNumber, p => p.PartCode, p => p.PartA })
            foreach (var p in l) { var k = Norm(sel(p)); if (k.Length > 0) d.TryAdd(k, p.PartId); }
        return d;
    }

    // sheet name -> customer: existing customer (same normalised key) > Master code > Master name > the sheet name itself
    public static string ResolveCustomer(string sheet, IEnumerable<string> existing, IEnumerable<(string Code, string Name)> master)
    {
        string s = (sheet ?? "").Trim(), k = Norm(s);
        var m = master.ToList();
        var hit = existing.FirstOrDefault(e => Norm(e) == k) ?? m.FirstOrDefault(c => Norm(c.Code) == k).Code ?? m.FirstOrDefault(c => Norm(c.Name) == k).Code;
        s = hit ?? s;
        return s.Length > 100 ? s[..100] : s;
    }

    public static bool SameCells(Kinds a, Kinds b) =>
        KindNames.All(k =>
        {
            var x = a.GetValueOrDefault(k) ?? new(); var y = b.GetValueOrDefault(k) ?? new();
            return x.Count == y.Count && x.All(e => y.TryGetValue(e.Key, out var v) && v == e.Value);
        });

    /// PLAN / ACTL = sum of days; BAL / STOCK = last filled day (same as the grid TOTAL column)
    public static decimal Total(string kind, Dictionary<int, decimal> d) => d == null || d.Count == 0 ? 0 : kind is "PLAN" or "ACTL" ? d.Values.Sum() : d[d.Keys.Max()];

    // null = ok
    public static string CheckCell(string kind, int day, decimal? qty, int daysInMonth)
    {
        if (!KindNames.Contains(kind)) return "ชนิดแถวไม่ถูกต้อง";
        if (day < 1 || day > daysInMonth) return "วันที่ไม่ถูกต้อง";
        if (qty is not decimal q) return null;
        if (Math.Abs(q) > 999_999_999m) return "จำนวนมากเกินไป";
        if (q < 0 && kind is "PLAN" or "ACTL") return "PLAN / ACTL ต้องเป็นตัวเลข 0 ขึ้นไป";   // BAL / STOCK may go negative
        return null;
    }

    /// Match file blocks to the customer's items (by part, else normalised Part No); the 2nd block of the same part in one sheet is a DUPLICATE and never written.
    public static List<DsPlanRow> Plan(IEnumerable<WorkOrderFollowExcel.DsPart> file, List<DsItem> items, Dictionary<string, int> partIdx, IEnumerable<string> existingCustomers, IEnumerable<(string Code, string Name)> master,
                                       Func<IEnumerable<int>, Dictionary<int, Kinds>> oldCells)
    {
        var cu = existingCustomers.ToList(); var mm = master.ToList();
        var seen = new HashSet<string>(); var drafts = new List<(WorkOrderFollowExcel.DsPart P, string Cust, int? PartId, DsItem It, bool Dup)>();
        foreach (var p in file)
        {
            string cust = ResolveCustomer(p.Sheet, cu, mm), nk = Norm(p.PartNo);
            int? pid = partIdx.TryGetValue(nk, out var pi) ? pi : null;
            var own = items.Where(i => i.Customer == cust).ToList();
            bool Hit(DsItem i) => (pid != null && i.PartId == pid) || Norm(i.PartNo) == nk;
            var it = own.FirstOrDefault(i => !i.IsDeleted && Hit(i)) ?? own.FirstOrDefault(i => i.IsDeleted && Hit(i));
            drafts.Add((p, cust, pid, it, !seen.Add(cust + "|" + (pid?.ToString() ?? "N" + nk))));
        }
        var old = oldCells(drafts.Where(d => d.It != null).Select(d => d.It.ItemId).Distinct());
        var keys = new Dictionary<string, int>(); var res = new List<DsPlanRow>();
        foreach (var d in drafts)
        {
            string key = d.Cust + "|" + d.P.PartNo.Trim();
            keys[key] = keys.GetValueOrDefault(key) + 1;
            if (keys[key] > 1) key += "#" + keys[key];
            Kinds oc = d.It != null && !d.Dup && old.TryGetValue(d.It.ItemId, out var o) ? o : new();
            res.Add(new DsPlanRow(key, d.Cust, d.P.PartNo.Trim(), d.P.Po, d.P.Order, d.PartId, d.It?.ItemId, d.It?.IsDeleted == true, d.Dup, d.P.Kinds, oc));
        }
        return res;
    }
}

public sealed class DeliveryScheduleService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private const string ItemSql = @"SELECT i.ItemID AS ItemId, i.Customer, i.PartID AS PartId, i.PartNo, i.SortNo, i.PO AS Po, i.OrderQty, i.IsDeleted,
        p.PartCode, ISNULL(p.PartA, '') AS PartA, ISNULL(p.PartB, '') AS PartB, p.Description AS PartName, CONVERT(NVARCHAR(50), p.PackSize) AS PackSize, p.ImageFileName
        FROM LG.DsItems i LEFT JOIN Nexus.Parts p ON p.PartID = i.PartID";

    private static bool _items;
    // script 96 installed (LG.DsItems + LG.DsCells)
    public static bool HasItems()
    {
        if (_items) return true;
        using var c = Conn();
        return _items = c.ExecuteScalar<int>("SELECT CASE WHEN OBJECT_ID(N'LG.DsItems', N'U') IS NOT NULL AND OBJECT_ID(N'LG.DsCells', N'U') IS NOT NULL THEN 1 ELSE 0 END") == 1;
    }

    public List<string> Months()
    {
        using var c = Conn();
        return c.Query<DateTime>("SELECT DISTINCT MonthRef FROM LG.DsCells ORDER BY MonthRef DESC").Select(d => d.ToString("yyyy-MM", CultureInfo.InvariantCulture)).ToList();
    }

    // one card per customer (active items): parts, month PLAN / ACTL totals, last change
    public List<DsCard> Cards(DateTime month)
    {
        using var c = Conn();
        var parts = c.Query<(string Customer, int Parts, DateTime? AddedAt)>("SELECT Customer, COUNT(*), MAX(CreatedAt) FROM LG.DsItems WHERE IsDeleted = 0 GROUP BY Customer").ToList();
        var sums = c.Query<(string Customer, decimal Plan, decimal Actl, DateTime? Upd)>(@"SELECT i.Customer, SUM(CASE WHEN c.RowKind = 'PLAN' THEN c.Qty ELSE 0 END), SUM(CASE WHEN c.RowKind = 'ACTL' THEN c.Qty ELSE 0 END), MAX(c.UpdatedAt)
            FROM LG.DsCells c JOIN LG.DsItems i ON i.ItemID = c.ItemID WHERE c.MonthRef = @m AND i.IsDeleted = 0 GROUP BY i.Customer", new { m = month }).ToDictionary(x => x.Customer, StringComparer.OrdinalIgnoreCase);
        var names = parts.Count == 0 ? new Dictionary<string, string>() : c.Query<(string Code, string Name)>("SELECT CustomerCode, ISNULL(NULLIF(LTRIM(RTRIM(CustomerName)), ''), CustomerCode) FROM Master.Customers WHERE CustomerCode IN @l", new { l = parts.Select(p => p.Customer).ToList() })
            .ToDictionary(x => x.Code, x => x.Name, StringComparer.OrdinalIgnoreCase);
        return parts.Select(p =>
        {
            sums.TryGetValue(p.Customer, out var s);
            var upd = new[] { s.Upd, p.AddedAt }.Max();
            return new DsCard(p.Customer, names.GetValueOrDefault(p.Customer, p.Customer), p.Parts, s.Plan, s.Actl, upd);
        }).OrderBy(x => x.Customer, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public bool CustomerKnown(string customer)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT CASE WHEN EXISTS (SELECT 1 FROM LG.DsItems WHERE Customer = @cu) OR EXISTS (SELECT 1 FROM Master.Customers WHERE CustomerCode = @cu AND IsActive = 1) THEN 1 ELSE 0 END", new { cu = customer }) == 1;
    }

    public string CustomerName(string customer)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<string>("SELECT ISNULL(NULLIF(LTRIM(RTRIM(CustomerName)), ''), CustomerCode) FROM Master.Customers WHERE CustomerCode = @cu", new { cu = customer }) ?? customer;
    }

    // active items of one customer (null = every customer), file order
    public List<DsItem> Items(string customer = null)
    {
        using var c = Conn();
        return c.Query<DsItem>(ItemSql + " WHERE i.IsDeleted = 0 AND (@cu IS NULL OR i.Customer = @cu) ORDER BY i.Customer, i.SortNo, i.ItemID", new { cu = customer }).ToList();
    }

    public sealed class CellRow { public int ItemId { get; set; } public string RowKind { get; set; } public byte Day { get; set; } public decimal Qty { get; set; } }

    // itemIds given = those items (any state); else every active item (optionally one customer)
    public Dictionary<int, Kinds> CellsOf(DateTime month, string customer = null, IEnumerable<int> itemIds = null)
    {
        using var c = Conn();
        var ids = itemIds?.ToList();
        var rows = ids != null
            ? (ids.Count == 0 ? new List<CellRow>() : c.Query<CellRow>("SELECT ItemID AS ItemId, RowKind, [Day], Qty FROM LG.DsCells WHERE MonthRef = @m AND ItemID IN @ids", new { m = month, ids }).ToList())
            : c.Query<CellRow>("SELECT c.ItemID AS ItemId, c.RowKind, c.[Day], c.Qty FROM LG.DsCells c JOIN LG.DsItems i ON i.ItemID = c.ItemID WHERE c.MonthRef = @m AND i.IsDeleted = 0 AND (@cu IS NULL OR i.Customer = @cu)", new { m = month, cu = customer }).ToList();
        var res = new Dictionary<int, Kinds>();
        foreach (var r in rows)
        {
            if (!res.TryGetValue(r.ItemId, out var k)) res[r.ItemId] = k = new();
            if (!k.TryGetValue(r.RowKind, out var d)) k[r.RowKind] = d = new();
            d[r.Day] = r.Qty;
        }
        return res;
    }

    // rows for EXPORT (customer sheet name = customer name)
    public List<DsRowDto> Rows(DateTime month, string customer = null)
    {
        string cu = string.IsNullOrWhiteSpace(customer) ? null : customer.Trim();
        var items = Items(cu);
        var cells = CellsOf(month, cu);
        var names = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string Nm(string x) => names.TryGetValue(x, out var n) ? n : names[x] = CustomerName(x);
        Dictionary<string, decimal> K(int id, string k) => cells.GetValueOrDefault(id)?.GetValueOrDefault(k)?.ToDictionary(e => e.Key.ToString(CultureInfo.InvariantCulture), e => e.Value) ?? new();
        return items.Select(i => new DsRowDto(Nm(i.Customer), i.PartNo, i.Po ?? "", i.OrderQty, i.SortNo, K(i.ItemId, "PLAN"), K(i.ItemId, "ACTL"), K(i.ItemId, "BAL"), K(i.ItemId, "STOCK"))).ToList();
    }

    public DsLastFile LastFile(DateTime month)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<DsLastFile>("SELECT TOP 1 FileName, ImportedBy, ImportedDate FROM LG.DsFiles WHERE MonthRef = @m ORDER BY FileID DESC", new { m = month });
    }

    public List<DsHistoryRow> History(DateTime? month)
    {
        using var c = Conn();
        return c.Query<DsHistoryRow>("SELECT TOP 200 FileID AS FileId, FileName, ISNULL(Sheets, '') AS Sheets, Parts, Cells, ImportedBy, ImportedDate FROM LG.DsFiles WHERE (@m IS NULL OR MonthRef = @m) ORDER BY FileID DESC", new { m = month }).ToList();
    }

    // ---- item / cell writes
    // null = the part is already selected for this customer
    public int? AddItem(string customer, WorkOrderFollowService.PartRow part, string uid)
    {
        using var c = Conn(); c.Open();
        using var t = c.BeginTransaction();
        var cur = c.QueryFirstOrDefault<(int ItemId, bool Deleted)?>("SELECT TOP 1 ItemID, IsDeleted FROM LG.DsItems WITH (UPDLOCK, HOLDLOCK) WHERE Customer = @customer AND PartID = @pid ORDER BY IsDeleted", new { customer, pid = part.PartId }, t);
        if (cur is { Deleted: false }) return null;
        int next = c.ExecuteScalar<int>("SELECT ISNULL(MAX(SortNo), 0) + 1 FROM LG.DsItems WHERE Customer = @customer AND IsDeleted = 0", new { customer }, t);
        int id;
        if (cur is { } d) { id = d.ItemId; c.Execute("UPDATE LG.DsItems SET IsDeleted = 0, SortNo = @next WHERE ItemID = @id", new { id, next }, t); }
        else id = c.ExecuteScalar<int>("INSERT INTO LG.DsItems (Customer, PartID, PartNo, SortNo, CreatedBy) OUTPUT INSERTED.ItemID VALUES (@customer, @pid, @no, @next, @uid)", new { customer, pid = part.PartId, no = Clip(part.PartNo, 60), next, uid }, t);
        t.Commit();
        return id;
    }

    private static string Clip(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }

    public Dictionary<int, string> ItemCustomers(IEnumerable<int> ids)
    {
        using var c = Conn();
        return c.Query<(int Id, string Customer)>("SELECT ItemID, Customer FROM LG.DsItems WHERE IsDeleted = 0 AND ItemID IN @ids", new { ids = ids.ToList() }).ToDictionary(x => x.Id, x => x.Customer);
    }

    // soft delete: cells stay (re-adding the part brings them back)
    public bool DeleteItem(int itemId)
    {
        using var c = Conn();
        return c.Execute("UPDATE LG.DsItems SET IsDeleted = 1 WHERE ItemID = @itemId AND IsDeleted = 0", new { itemId }) > 0;
    }

    public void SaveCells(DateTime month, IEnumerable<(int ItemId, string Kind, int Day, decimal? Qty)> cells, string uid)
    {
        var all = cells.ToList();
        using var c = Conn(); c.Open();
        using var t = c.BeginTransaction();
        var del = all.Where(x => x.Qty == null).Select(x => new { x.ItemId, x.Kind, x.Day, m = month }).ToList();
        var put = all.Where(x => x.Qty != null).Select(x => new { x.ItemId, x.Kind, x.Day, m = month, q = decimal.Round(x.Qty.Value, 2), uid }).ToList();
        if (del.Count > 0) c.Execute("DELETE FROM LG.DsCells WHERE ItemID = @ItemId AND MonthRef = @m AND RowKind = @Kind AND [Day] = @Day", del, t);
        if (put.Count > 0)
            c.Execute(@"UPDATE LG.DsCells SET Qty = @q, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE ItemID = @ItemId AND MonthRef = @m AND RowKind = @Kind AND [Day] = @Day;
                IF @@ROWCOUNT = 0 INSERT INTO LG.DsCells (ItemID, MonthRef, RowKind, [Day], Qty, UpdatedBy) VALUES (@ItemId, @m, @Kind, @Day, @q, @uid)", put, t);
        t.Commit();
    }

    // ---- IMPORT: plan = match the file to items (used by preview AND apply, so apply re-checks against the current DB)
    public List<DsPlanRow> Plan(DateTime month, List<WorkOrderFollowExcel.DsPart> file)
    {
        using var c = Conn();
        var items = c.Query<DsItem>(ItemSql).ToList();
        var parts = c.Query<DsPartKey>("SELECT PartID AS PartId, ISNULL(PartNumber, '') AS PartNumber, ISNULL(PartCode, '') AS PartCode, ISNULL(PartA, '') AS PartA FROM Nexus.Parts WITH (NOLOCK) WHERE IsActive = 1").ToList();
        var master = new WorkOrderFollowService().Customers();
        return DeliveryScheduleRules.Plan(file, items, DeliveryScheduleRules.PartIndex(parts), items.Where(i => !i.IsDeleted).Select(i => i.Customer).Distinct(), master, ids => CellsOf(month, null, ids));
    }

    // one transaction: new items, replace the month cells of every written item, log the file. Returns (parts, new items, cells)
    public (int Parts, int NewItems, int Cells) Apply(DateTime month, List<DsPlanRow> rows, string fileName, string uid)
    {
        using var c = Conn(); c.Open();
        using var t = c.BeginTransaction();
        var tbl = new DataTable();
        foreach (var (n, ty) in new[] { ("ItemID", typeof(int)), ("MonthRef", typeof(DateTime)), ("RowKind", typeof(string)), ("Day", typeof(byte)), ("Qty", typeof(decimal)), ("UpdatedBy", typeof(string)) }) tbl.Columns.Add(n, ty);
        var next = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase); int created = 0;
        foreach (var r in rows)
        {
            int? id = r.ItemId;
            string po = string.IsNullOrEmpty(r.Po) ? null : Clip(r.Po, 60);
            if (id == null || r.Revive)
            {
                if (!next.TryGetValue(r.Customer, out int n)) n = c.ExecuteScalar<int>("SELECT ISNULL(MAX(SortNo), 0) FROM LG.DsItems WHERE Customer = @cu AND IsDeleted = 0", new { cu = r.Customer }, t);
                next[r.Customer] = ++n;
                if (id == null) id = c.ExecuteScalar<int>("INSERT INTO LG.DsItems (Customer, PartID, PartNo, SortNo, PO, OrderQty, CreatedBy) OUTPUT INSERTED.ItemID VALUES (@cu, @pid, @no, @n, @po, @oq, @uid)",
                    new { cu = r.Customer, pid = r.PartId, no = Clip(r.PartNo, 60), n, po, oq = r.Order, uid }, t);
                else c.Execute("UPDATE LG.DsItems SET IsDeleted = 0, SortNo = @n WHERE ItemID = @id", new { id, n }, t);
                created++;
            }
            if (po != null || r.Order != null)
                c.Execute("UPDATE LG.DsItems SET PO = ISNULL(@po, PO), OrderQty = ISNULL(@oq, OrderQty) WHERE ItemID = @id", new { id, po, oq = r.Order }, t);
            c.Execute("DELETE FROM LG.DsCells WHERE ItemID = @id AND MonthRef = @m", new { id, m = month }, t);
            foreach (var (kind, days) in r.Cells) foreach (var (d, q) in days) tbl.Rows.Add(id, month, kind, (byte)d, q, uid);
        }
        using (var bc = new SqlBulkCopy(c, SqlBulkCopyOptions.Default, t) { DestinationTableName = "LG.DsCells", BatchSize = 5000, BulkCopyTimeout = 120 })
        {
            foreach (DataColumn col in tbl.Columns) bc.ColumnMappings.Add(col.ColumnName, col.ColumnName);
            bc.WriteToServer(tbl);
        }
        string sheets = string.Join(", ", rows.Select(r => r.Customer).Distinct(StringComparer.OrdinalIgnoreCase));
        c.Execute("INSERT INTO LG.DsFiles (MonthRef, FileName, Sheets, Parts, Cells, ImportedBy) VALUES (@m, @f, @s, @p, @n, @u)",
            new { m = month, f = fileName.Length > 260 ? fileName[^260..] : fileName, s = sheets, p = rows.Count, n = tbl.Rows.Count, u = uid }, t);
        t.Commit();
        return (rows.Count, created, tbl.Rows.Count);
    }

    // xlsx like the source: one sheet per customer, header row 3, 4 rows per part (PLAN / ACTL / BAL / STOCK), days 1..N
    public static byte[] Export(DateTime month, List<DsRowDto> rows)
    {
        int days = DateTime.DaysInMonth(month.Year, month.Month);
        using var wb = new XLWorkbook();
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var g in rows.GroupBy(r => r.Customer))
        {
            string nm = new string(g.Key.Where(ch => !"[]:*?/\\".Contains(ch)).ToArray()); nm = nm.Length == 0 ? "SHEET" : nm.Length > 31 ? nm[..31] : nm;
            for (int i = 2; !used.Add(nm); i++) nm = (nm.Length > 28 ? nm[..28] : nm) + "~" + i;
            var ws = wb.Worksheets.Add(nm);
            string[] heads = { "NO.", "PART NO.", "P/O", "ORDER", "STEP", "DATE" };
            for (int i = 0; i < heads.Length; i++) ws.Cell(3, i + 1).Value = heads[i];
            for (int d = 1; d <= days; d++) ws.Cell(3, 6 + d).Value = d;
            ws.Cell(1, 1).Value = $"{g.Key} · {month:MMMM yyyy}";
            var head = ws.Range(3, 1, 3, 6 + days);
            head.Style.Fill.BackgroundColor = XLColor.FromHtml("#002060"); head.Style.Font.FontColor = XLColor.White; head.Style.Font.Bold = true;
            head.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            int r = 4, no = 0;
            foreach (var p in g.OrderBy(x => x.SortNo))
            {
                no++;
                var kinds = new[] { ("PLAN", p.Plan), ("ACTL", p.Actl), ("BAL", p.Bal), ("STOCK", p.Stock) };
                ws.Cell(r, 1).Value = no; ws.Cell(r, 2).Value = p.PartNo; ws.Cell(r, 3).Value = p.Po;
                if (p.Order != null) ws.Cell(r, 4).Value = p.Order.Value;
                foreach (var (k, dict) in kinds)
                {
                    ws.Cell(r, 6).Value = k;
                    foreach (var (ds, q) in dict) if (int.TryParse(ds, out int d) && d >= 1 && d <= days) ws.Cell(r, 6 + d).Value = q;
                    r++;
                }
                ws.Range(r - 4, 1, r - 4, 6 + days).Style.Border.TopBorder = XLBorderStyleValues.Medium;
            }
            ws.Range(4, 7, Math.Max(r - 1, 4), 6 + days).Style.NumberFormat.Format = "#,##0.##";
            ws.Column(1).Width = 6; ws.Column(2).Width = 20; ws.Column(3).Width = 16; ws.Column(4).Width = 9; ws.Column(5).Width = 6; ws.Column(6).Width = 8;
            for (int d = 1; d <= days; d++) ws.Column(6 + d).Width = 6;
            ws.SheetView.Freeze(3, 6);
        }
        if (!wb.Worksheets.Any()) wb.Worksheets.Add("EMPTY");
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }
}
