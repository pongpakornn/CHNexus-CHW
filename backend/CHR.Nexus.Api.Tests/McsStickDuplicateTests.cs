using ClosedXML.Excel;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// PIPE / SUS: the same code twice = one material when SPEC and size match, an INVALID row when they differ (no "(row N)" renaming)
public class McsStickDuplicateTests
{
    private static void Block(IXLWorksheet w, int r, string spec, int od, string fg)
    {
        w.Cell(r, 1).Value = r; w.Cell(r, 2).Value = spec; w.Cell(r, 4).Value = od; w.Cell(r, 6).Value = 1;
        w.Cell(r + 1, 22).Value = fg; w.Cell(r + 1, 26).Value = 50;
        w.Cell(r + 1, C("EC")).Value = "DK01-1000-0019";
    }
    private static int C(string col) => XLHelper.GetColumnNumberFromLetter(col);

    [Fact]
    public void Same_Spec_Merges_Different_Spec_Is_Invalid()
    {
        using var wb = new XLWorkbook(); var w = wb.AddWorksheet("STEEL-PIPE ");
        Block(w, 4, "STKM11A", 8, "A224-00048"); Block(w, 7, "STKM11A", 8, "A224-00049"); Block(w, 10, "OTHER", 9, "A224-00050");
        var f = McsImportParser.Parse("PIPE", wb);
        Assert.Equal(2, f.Materials.Count);
        var first = f.Materials[0];
        Assert.Equal("DK01-1000-0019", first.Code); Assert.Equal(2, first.Uses.Count); Assert.Null(first.Problem);
        Assert.NotNull(f.Materials[1].Problem);
        Assert.NotNull(McsService.CheckParsed("PIPE", f.Materials[1]));
    }
}
