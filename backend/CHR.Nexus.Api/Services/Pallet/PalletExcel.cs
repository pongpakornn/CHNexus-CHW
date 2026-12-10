using System.Globalization;
using ClosedXML.Excel;
using Nexus.Services;

namespace CHR.Nexus.Api.Web;

// PALLET CONTROL export: sheet SUMMARY (per customer, FREQ in the period + TOTAL rows) and sheet MOVES (every move in the period)
public static class PalletExcel
{
    private static string StatusLabel(string s) => s switch { "IN" => "IN STOCK", "OUT" => "OUT", "REPAIR" => "REPAIR", _ => string.IsNullOrWhiteSpace(s) ? "-" : s };

    private static void Box(IXLRange r)
    {
        r.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center; r.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        r.Style.Border.OutsideBorder = XLBorderStyleValues.Thin; r.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
    }

    private static string Dt(DateTime? d) => d?.ToString("dd/MM/yyyy HH:mm", CultureInfo.InvariantCulture) ?? "-";

    private static void Total(IXLWorksheet ws, int row, string label, (int Count, int In, int Out, int Repair) t)
    {
        ws.Cell(row, 1).Value = label; ws.Range(row, 1, row, 3).Merge();
        ws.Cell(row, 4).Value = t.In; ws.Cell(row, 5).Value = t.Out; ws.Cell(row, 6).Value = t.Repair;
        ws.Cell(row, 8).Value = $"{t.Count:N0} PALLETS";
        var r = ws.Range(row, 1, row, 8);
        Box(r); r.Style.Font.Bold = true; r.Style.Fill.BackgroundColor = XLColor.FromHtml("#F2F2F2");
        ws.Row(row).Height = 20.25;
    }

    // PALLET HISTORY export: one sheet, every move matching the HISTORY filters
    public static void WriteHistory(string path, IReadOnlyList<PalletMoveRow> moves)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("HISTORY");
        ImportTemplateService.Header(ws, new[] { "DATE TIME", "CUSTOMER", "PALLET CODE", "TYPE", "ACTION", "BEFORE", "AFTER", "BY" }, new double[] { 19, 16, 22, 18, 12, 12, 12, 24 });
        int r = 2;
        foreach (var x in moves)
        {
            ws.Cell(r, 1).Value = Dt(x.MovedAt); ws.Cell(r, 2).Value = x.Customer; ws.Cell(r, 3).Value = x.PalletCode; ws.Cell(r, 4).Value = x.PalletType;
            ws.Cell(r, 5).Value = x.Action; ws.Cell(r, 6).Value = x.StatusBefore ?? "-"; ws.Cell(r, 7).Value = x.StatusAfter ?? "-"; ws.Cell(r, 8).Value = x.By ?? "-";
            r++;
        }
        ImportTemplateService.Body(ws, r - 1, 8);
        wb.SaveAs(path);
    }

    public static void Write(string path, IReadOnlyList<PalletBoardRow> rows, IReadOnlyList<PalletMoveRow> moves, string periodText)
    {
        using var wb = new XLWorkbook();
        // same look as the Store (Max-Min) export: header on row 1, customer group rows, thin borders, NO bold
        var ws = wb.Worksheets.Add("SUMMARY");
        ImportTemplateService.Header(ws, new[] { "NO", "PALLET CODE", "TYPE", "IN (FREQ.)", "OUT (FREQ.)", "REPAIR (FREQ.)", "LAST MOVE", "STATUS" }, new double[] { 6.4, 22, 18, 13, 13, 15, 19, 14 });
        int r = 2;
        var groups = rows.GroupBy(x => x.Customer, StringComparer.OrdinalIgnoreCase).ToList();
        foreach (var g in groups)
        {
            string name = g.First().CustomerName;
            ImportTemplateService.GroupRow(ws, r, 8, $"CUSTOMER : {g.Key}{(string.Equals(name, g.Key, StringComparison.OrdinalIgnoreCase) ? "" : " - " + name)}   ({g.Count():N0} PALLETS)   •   {periodText}");
            r++;
            int no = 1, first = r;
            foreach (var p in g)
            {
                ws.Cell(r, 1).Value = no++; ws.Cell(r, 2).Value = p.PalletCode; ws.Cell(r, 3).Value = p.PalletType; 
                ws.Cell(r, 4).Value = p.InFreq; ws.Cell(r, 5).Value = p.OutFreq; ws.Cell(r, 6).Value = p.RepairFreq; ws.Cell(r, 7).Value = Dt(p.LastMoveAt); ws.Cell(r, 8).Value = StatusLabel(p.Status);
                r++;
            }
            Box(ws.Range(first, 1, r - 1, 8)); ws.Rows(first, r - 1).Height = 20.25; ws.Range(first, 1, r - 1, 1).Style.Font.Bold = true;
            Total(ws, r++, "TOTAL", PalletBoardRules.Total(g));
        }
        if (groups.Count > 1) Total(ws, r, "GRAND TOTAL", PalletBoardRules.Total(rows));

        var ms = wb.Worksheets.Add("MOVES");
        ImportTemplateService.Header(ms, new[] { "DATE TIME", "CUSTOMER", "PALLET CODE", "TYPE", "ACTION", "BEFORE", "AFTER", "BY" }, new double[] { 19, 16, 22, 18, 12, 12, 12, 24 });
        int m = 2;
        foreach (var x in moves)
        {
            ms.Cell(m, 1).Value = Dt(x.MovedAt); ms.Cell(m, 2).Value = x.Customer; ms.Cell(m, 3).Value = x.PalletCode; ms.Cell(m, 4).Value = x.PalletType;
            ms.Cell(m, 5).Value = x.Action; ms.Cell(m, 6).Value = x.StatusBefore ?? "-"; ms.Cell(m, 7).Value = x.StatusAfter ?? "-"; ms.Cell(m, 8).Value = x.By ?? "-";
            m++;
        }
        if (m > 2) { Box(ms.Range(2, 1, m - 1, 8)); ms.Rows(2, m - 1).Height = 20.25; }
        wb.SaveAs(path);
    }
}
