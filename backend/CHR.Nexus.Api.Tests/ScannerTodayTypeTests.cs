using CHR.Nexus.Api.Web.Scanner;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class ScannerTodayTypeTests
{
    [Theory]
    [InlineData("IN", 1, "IN")]
    [InlineData("IN", null, "IN")]
    [InlineData("IN", 0, "REMAINDER")]
    [InlineData("RETURN", 0, "RETURN")]
    [InlineData("READYOUT", null, "READYOUT")]
    public void TypeKey_Maps(string status, int? box, string expected) => Assert.Equal(expected, ScannerToday.TypeKey(status, box));

    [Fact]
    public void AddType_Accumulates()
    {
        var row = new SummaryRowDto();
        ScannerToday.AddType(row, "IN", 5); ScannerToday.AddType(row, "IN", 2.5m); ScannerToday.AddType(row, "OUT", 1);
        Assert.Equal(2, row.Types["IN"].Count); Assert.Equal(7.5m, row.Types["IN"].Qty); Assert.Equal(1, row.Types["OUT"].Count);
    }
}
