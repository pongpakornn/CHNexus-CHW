using System.Collections.Generic;
using System.IO;
using ClosedXML.Excel;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// IMPORT MAX-MIN review: which stock a template came from (wrong-stock guard) + rows skipped in the review are not applied
public class StoreMaxMinImportStockTests
{
    private static string Book(string prop)
    {
        string path = Path.Combine(Path.GetTempPath(), $"mm-{System.Guid.NewGuid():N}.xlsx");
        using var wb = new XLWorkbook();
        wb.AddWorksheet("MAX-MIN").Cell(1, 1).Value = "NO";
        if (prop != null) wb.CustomProperties.Add(StoreMasterImportService.StockProp, prop);
        wb.SaveAs(path);
        return path;
    }

    [Fact]
    public void Property_wins_over_file_name()
    {
        string p = Book("STORE-FG");
        try { Assert.Equal("STORE-FG", StoreMasterImportService.FileStock(p, "STORE-WIP_Template_Max-Min_08-12-2026.xlsx")); }
        finally { File.Delete(p); }
    }

    [Fact]
    public void Old_file_uses_the_file_name()
    {
        string p = Book(null);
        try
        {
            Assert.Equal("STORE-WIP", StoreMasterImportService.FileStock(p, "store-wip_Template_Max-Min_01-12-2026-10.00.00.xlsx"));
            Assert.Null(StoreMasterImportService.FileStock(p, "my max min.xlsx"));
        }
        finally { File.Delete(p); }
    }

    [Fact]
    public void Excluded_rows_and_their_coil_rows_are_not_applied()
    {
        var owner = new StoreMasterRow { RowNumber = 2, Code = "A" };
        var coil = new StoreMasterRow { RowNumber = 3, Code = "A", CoilOwner = owner, IsCoilExtra = true };
        var keep = new StoreMasterRow { RowNumber = 4, Code = "B" };
        var rows = new List<StoreMasterRow> { owner, coil, keep };
        StoreMasterImportService.Exclude(rows, new[] { "2" });
        Assert.False(owner.IsValid);
        Assert.False(coil.IsValid);
        Assert.True(keep.IsValid);
    }
}
