using System.Globalization;
using ClosedXML.Excel;
using Nexus.Services;

namespace CHR.Nexus.Api.Web;

// PALLET CONTROL export: sheet SUMMARY (per customer, FREQ in the period + TOTAL rows) and sheet MOVES (every move in the period)
public static class PalletExcel
{
    private static readonly XLColor Navy = XLColor.FromHtml("#002060");

    private static void Heads(IXLWorksheet ws, int row, string[] heads, double[] widths)
    {
        for (int i = 0; i < heads.Length; i++) { ws.Cell(row, i + 1).Value = heads[i]; ws.Column(i + 1).Width = widths[i]; }
        var h = ws.Range(row, 1, row, heads.Length);
        h.Style.Fill.BackgroundColor = Navy; h.Style.Font.FontColor = XLColor.White; h.Style.Font.Bold = true;
        h.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center; h.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center; h.Style.Alignment.WrapText = true;
        ws.Row(row).Height = 34.5;
    }

    private static void Box(IXLRange r)
    {
        r.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center; r.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        r.Style.Border.OutsideBorder = XLBorderStyleValues.Thin; r.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
    }

    private static string Dt(DateTime? d) => d?.ToString("dd/MM/yyyy HH:mm", CultureInfo.InvariantCulture) ?? "-";

    private static void Total(IXLWorksheet ws, int row, string label, (int Count, int In, int Out, int Repair) t)
    {
        ws.Cell(row, 1).Value = label; ws.Range(row, 1, row, 3).Merge();
        ws.Cell(row, 4).Value = $"{t.Count:N0} PALLETS";
        ws.Cell(row, 5).Value = t.In; ws.Cell(row, 6).Value = t.Out; ws.Cell(row, 7).Value = t.Repair;
        var r = ws.Range(row, 1, row, 8);
        Box(r); r.Style.Font.Bold = true; r.Style.Fill.BackgroundColor = XLColor.FromHtml("#F2F2F2");
        ws.Row(row).Height = 20.25;
    }

    public static void Write(string path, IReadOnlyList<PalletBoardRow> rows, IReadOnlyList<PalletMoveRow> moves, string periodText)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("SUMMARY");
        ws.Cell(1, 1).Value = $"PALLET CONTROL · {periodText}"; ws.Range(1, 1, 1, 8).Merge();
        ws.Cell(1, 1).Style.Font.Bold = true; ws.Cell(1, 1).Style.Font.FontSize = 14; ws.Cell(1, 1).Style.Font.FontColor = Navy;
        ws.Cell(1, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center; ws.Row(1).Height = 26;
        Heads(ws, 2, new[] { "NO", "PALLET CODE", "TYPE", "STATUS", "IN (FREQ.)", "OUT (FREQ.)", "REPAIR (FREQ.)", "LAST MOVE" }, new double[] { 6.4, 22, 18, 14, 13, 13, 15, 19 });
        ws.SheetView.FreezeRows(2);
        int r = 3;
        var groups = rows.GroupBy(x => x.Customer, StringComparer.OrdinalIgnoreCase).ToList();
        foreach (var g in groups)
        {
            var gr = ws.Range(r, 1, r, 8); gr.Merge();
            gr.FirstCell().Value = $"{g.First().CustomerName} ({g.Key})   ({g.Count():N0} PALLETS)";
            gr.Style.Font.Bold = true; gr.Style.Font.FontColor = Navy; gr.Style.Fill.BackgroundColor = XLColor.FromHtml("#D9E1F2");
            gr.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Left; gr.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            r++;
            int no = 1, first = r;
            foreach (var p in g)
            {
                ws.Cell(r, 1).Value = no++; ws.Cell(r, 2).Value = p.PalletCode; ws.Cell(r, 3).Value = p.PalletType; ws.Cell(r, 4).Value = p.Status;
                ws.Cell(r, 5).Value = p.InFreq; ws.Cell(r, 6).Value = p.OutFreq; ws.Cell(r, 7).Value = p.RepairFreq; ws.Cell(r, 8).Value = Dt(p.LastMoveAt);
                r++;
            }
            Box(ws.Range(first, 1, r - 1, 8)); ws.Rows(first, r - 1).Height = 20.25;
            Total(ws, r++, "TOTAL", PalletBoardRules.Total(g));
        }
        if (groups.Count > 1) Total(ws, r, "GRAND TOTAL", PalletBoardRules.Total(rows));

        var ms = wb.Worksheets.Add("MOVES");
        Heads(ms, 1, new[] { "DATE TIME", "CUSTOMER", "PALLET CODE", "TYPE", "ACTION", "BEFORE", "AFTER", "BY" }, new double[] { 19, 16, 22, 18, 12, 12, 12, 24 });
        ms.SheetView.FreezeRows(1);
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
