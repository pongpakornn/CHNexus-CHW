using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class WorkOrderFollowExcelTests
{
    [Fact]
    public void TemplateRoundTrip_ReadsBackOnlyFilledDataCells()
    {
        var month = new DateTime(2026, 11, 1);
        var cells = new Dictionary<string, Dictionary<string, decimal>> { ["ORDER"] = new() { ["3"] = 120m }, ["DEL"] = new() { ["5"] = 40m }, ["ST"] = new() { ["2"] = 77m } };
        var items = new List<WorkOrderFollowExcel.TplItem> { new(7, "PN-1", "Part one", "B-1", 20, cells), new(8, "PN-2", "Part two", "", null, new()) };
        var bytes = WorkOrderFollowExcel.Template(9, "HMC Honda", "Somchai", "WO-1", month, items);
        string path = Path.Combine(Path.GetTempPath(), $"wof_{Guid.NewGuid():N}.xlsx");
        try
        {
            File.WriteAllBytes(path, bytes);
            var p = WorkOrderFollowExcel.Read(path);
            Assert.Equal(9, p.PlanId);
            Assert.Equal(month, p.Month);
            Assert.Empty(p.Errors);
            Assert.Equal(1, p.Seq);
            Assert.Equal(2, p.Cells.Count);                                   // Stock row (stored ST values) and blank cells are never imported
            Assert.Contains(p.Cells, c => c.ItemId == 7 && c.RowKey == "ORDER" && c.Day == 3 && c.Qty == 120m);
            Assert.Contains(p.Cells, c => c.RowKey == "DEL" && c.Day == 5 && c.Qty == 40m);
        }
        finally { File.Delete(path); }
    }

    [Fact]
    public void TemplateRoundTrip_KeepsWoSeq()
    {
        var month = new DateTime(2026, 11, 1);
        var bytes = WorkOrderFollowExcel.Template(9, "HMC", "Somchai", "WO-2", month, new() { new(7, "PN-1", "Part one", "B-1", 20, new()) }, 3);
        string path = Path.Combine(Path.GetTempPath(), $"wof_{Guid.NewGuid():N}.xlsx");
        try
        {
            File.WriteAllBytes(path, bytes);
            var p = WorkOrderFollowExcel.Read(path);
            Assert.Equal(month, p.Month);
            Assert.Equal(3, p.Seq);
        }
        finally { File.Delete(path); }
    }

    [Theory]
    [InlineData("AB-12 3", "AB123")]
    [InlineData(" a_b.c ", "abc")]
    public void NormQ_IgnoresSeparators(string input, string expected) => Assert.Equal(expected, WorkOrderFollowExcel.NormQ(input));
}

public class DeliveryScheduleParserTests
{
    [Fact]
    public void ReadsFourKindsPoOrderAndSkipsFormAndHidden()
    {
        string path = Path.Combine(Path.GetTempPath(), $"ds_{Guid.NewGuid():N}.xlsx");
        try
        {
            using (var wb = new ClosedXML.Excel.XLWorkbook())
            {
                wb.Worksheets.Add("FORM").Cell(3, 2).Value = "PART NO.";
                wb.Worksheets.Add("OLD").Hide();
                var ws = wb.Worksheets.Add("ACME ");
                string[] h = { "NO.", "PART NO.", "P/O", "ORDER", "STEP", "DATE" };
                for (int i = 0; i < h.Length; i++) ws.Cell(3, i + 1).Value = h[i];
                for (int d = 1; d <= 31; d++) ws.Cell(3, 6 + d).Value = d;
                string[] k = { "PLAN", "ACTL", "BAL", "STOCK" };
                for (int p = 0; p < 2; p++)
                    for (int i = 0; i < 4; i++)
                    {
                        int r = 4 + p * 4 + i;
                        ws.Cell(r, 6).Value = k[i];
                        if (i == 0) { ws.Cell(r, 2).Value = "P" + p; ws.Cell(r, 3).Value = "PO-" + p; ws.Cell(r, 4).Value = 100; }
                        ws.Cell(r, 7).Value = 10 * (i + 1);
                        if (i == 2) ws.Cell(r, 8).Value = -5;
                    }
                ws.Cell(12, 2).Value = "P0"; ws.Cell(12, 6).Value = "PLAN"; ws.Cell(12, 7).Value = 999; // repeated part (another P/O line) -> own block
                ws.Cell(16, 2).Value = "TOTAL"; ws.Cell(16, 6).Value = "PLAN"; ws.Cell(16, 7).Value = 5000; // sheet total -> skipped
                wb.SaveAs(path);
            }
            var res = WorkOrderFollowExcel.ReadDeliverySchedule(path, 30);
            Assert.Equal(3, res.Count);
            Assert.Equal(999m, res[2].Kinds["PLAN"][1]); Assert.Equal(new[] { 0, 1, 2 }, res.Select(x => x.SortNo));
            Assert.All(res, x => Assert.Equal("ACME", x.Sheet));
            var a = res[0];
            Assert.Equal("P0", a.PartNo); Assert.Equal("PO-0", a.Po); Assert.Equal(100m, a.Order);
            Assert.Equal(4, a.Kinds.Count);
            Assert.Equal(10m, a.Kinds["PLAN"][1]); Assert.Equal(40m, a.Kinds["STOCK"][1]); Assert.Equal(-5m, a.Kinds["BAL"][2]);
        }
        finally { File.Delete(path); }
    }
}
