using System.Data;
using System.Globalization;
using ClosedXML.Excel;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// DELIVERY & LOGISTICS > DELIVERY SCHEDULE (schema LG, database/nexus/91_Lg_Delivery_Schedule.sql): sales monthly file, one sheet per customer
public sealed record DsRowDto(string Customer, string PartNo, string Po, decimal? Order, int SortNo,
    Dictionary<string, decimal> Plan, Dictionary<string, decimal> Actl, Dictionary<string, decimal> Bal, Dictionary<string, decimal> Stock);
public sealed record DsLastFile(string FileName, string ImportedBy, DateTime ImportedDate);
public sealed record DsHistoryRow(int FileId, string FileName, string Sheets, int Parts, int Cells, string ImportedBy, DateTime ImportedDate);

public sealed class DeliveryScheduleService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);

    public List<string> Months()
    {
        using var c = Conn();
        return c.Query<DateTime>("SELECT DISTINCT MonthRef FROM LG.DsRows ORDER BY MonthRef DESC").Select(d => d.ToString("yyyy-MM", CultureInfo.InvariantCulture)).ToList();
    }

    private sealed class Raw { public string Customer { get; set; } public string PartNo { get; set; } public string RowKind { get; set; } public byte Day { get; set; } public decimal Qty { get; set; } public string PO { get; set; } public decimal? OrderQty { get; set; } public int SortNo { get; set; } }

    public List<DsRowDto> Rows(DateTime month, string customer = null)
    {
        using var c = Conn();
        var raw = c.Query<Raw>("SELECT Customer, PartNo, RowKind, [Day], Qty, PO, OrderQty, SortNo FROM LG.DsRows WHERE MonthRef = @m AND (@cu IS NULL OR Customer = @cu) ORDER BY Customer, SortNo, PartNo",
            new { m = month, cu = string.IsNullOrWhiteSpace(customer) ? null : customer.Trim() }).ToList();
        var res = new List<DsRowDto>();
        foreach (var g in raw.GroupBy(r => (r.Customer, r.SortNo, r.PartNo)))
        {
            var f = g.First();
            Dictionary<string, decimal> K(string k) => g.Where(r => r.RowKind == k).ToDictionary(r => r.Day.ToString(CultureInfo.InvariantCulture), r => r.Qty);
            res.Add(new DsRowDto(f.Customer, f.PartNo, f.PO ?? "", f.OrderQty, f.SortNo, K("PLAN"), K("ACTL"), K("BAL"), K("STOCK")));
        }
        return res.OrderBy(r => r.Customer, StringComparer.OrdinalIgnoreCase).ThenBy(r => r.SortNo).ToList();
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

    public HashSet<string> ExistingCustomers(DateTime month)
    {
        using var c = Conn();
        return c.Query<string>("SELECT DISTINCT Customer FROM LG.DsRows WHERE MonthRef = @m", new { m = month }).ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    // one transaction: replace month + customer rows of every chosen sheet, bulk insert the new cells, log the file. Returns (parts, cells)
    public (int Parts, int Cells) Import(DateTime month, List<WorkOrderFollowExcel.DsPart> parts, string fileName, string uid)
    {
        var sheets = parts.Select(p => p.Sheet).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        using var c = Conn();
        c.Open();
        using var t = c.BeginTransaction();
        var tbl = new DataTable();
        foreach (var (n, ty) in new[] { ("MonthRef", typeof(DateTime)), ("Customer", typeof(string)), ("PartNo", typeof(string)), ("RowKind", typeof(string)), ("Day", typeof(byte)),
                                        ("Qty", typeof(decimal)), ("PO", typeof(string)), ("OrderQty", typeof(decimal)), ("SortNo", typeof(int)), ("FileID", typeof(int)) })
            tbl.Columns.Add(n, ty);
        int fileId = c.ExecuteScalar<int>("INSERT INTO LG.DsFiles (MonthRef, FileName, Sheets, Parts, Cells, ImportedBy) OUTPUT INSERTED.FileID VALUES (@m, @f, @s, 0, 0, @u)",
            new { m = month, f = fileName.Length > 260 ? fileName[^260..] : fileName, s = string.Join(", ", sheets), u = uid }, t);
        foreach (var sh in sheets) c.Execute("DELETE FROM LG.DsRows WHERE MonthRef = @m AND Customer = @cu", new { m = month, cu = sh }, t);
        foreach (var p in parts)
            foreach (var (kind, days) in p.Kinds)
                foreach (var (d, q) in days)
                    tbl.Rows.Add(month, p.Sheet, p.PartNo, kind, (byte)d, q, string.IsNullOrEmpty(p.Po) ? DBNull.Value : p.Po, p.Order is decimal o ? o : DBNull.Value, p.SortNo, fileId);
        using (var bc = new SqlBulkCopy(c, SqlBulkCopyOptions.Default, t) { DestinationTableName = "LG.DsRows", BatchSize = 5000, BulkCopyTimeout = 120 })
        {
            foreach (DataColumn col in tbl.Columns) bc.ColumnMappings.Add(col.ColumnName, col.ColumnName);
            bc.WriteToServer(tbl);
        }
        c.Execute("UPDATE LG.DsFiles SET Parts = @p, Cells = @n WHERE FileID = @id", new { p = parts.Count, n = tbl.Rows.Count, id = fileId }, t);
        t.Commit();
        return (parts.Count, tbl.Rows.Count);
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
