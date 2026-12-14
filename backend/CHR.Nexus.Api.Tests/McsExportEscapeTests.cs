using ClosedXML.Excel;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// Export writes plain text cells: a text starting with = + - @ must stay text (no formula) and must not show a leading apostrophe
public class McsExportEscapeTests
{
    [Fact]
    public void Text_Cell_Stays_Text_Without_Apostrophe()
    {
        using var wb = new XLWorkbook(); var ws = wb.AddWorksheet("T");
        ws.Cell(1, 1).Value = "=1+1"; ws.Cell(2, 1).Value = "@SUM(A1)"; ws.Cell(3, 1).Value = "-x"; ws.Cell(4, 1).Value = "'=1";
        using var ms = new MemoryStream(); wb.SaveAs(ms); ms.Position = 0;
        using var back = new XLWorkbook(ms); var b = back.Worksheet(1);
        Assert.False(b.Cell(1, 1).HasFormula);
        Assert.Equal("=1+1", b.Cell(1, 1).GetString()); Assert.Equal("@SUM(A1)", b.Cell(2, 1).GetString()); Assert.Equal("-x", b.Cell(3, 1).GetString());
    }
}
