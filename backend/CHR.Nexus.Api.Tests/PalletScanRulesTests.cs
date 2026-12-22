using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class PalletScanRulesTests
{
    [Theory]
    [InlineData("A NO.1;TYPE;CUST", "A NO.1")]
    [InlineData("  ab-01  ;x", "ab-01")]
    [InlineData("abc", "abc")]
    [InlineData(";x", "")]
    [InlineData(null, "")]
    public void ParseCode(string raw, string want) => Assert.Equal(want, PalletScanRules.ParseCode(raw));

    [Theory]
    [InlineData("in", "IN")] [InlineData(" Out ", "OUT")] [InlineData("repair", "REPAIR")] [InlineData("REGISTER", null)] [InlineData(null, null)]
    public void ActionOk(string a, string want) => Assert.Equal(want, PalletScanRules.ActionOk(a));

    [Fact]
    public void StatusText_RoundTripsThroughMapStatus()
    {
        foreach (var s in new[] { "IN", "OUT", "REPAIR" }) Assert.Equal(s, PalletRules.MapStatus(PalletScanRules.StatusText(s)));
        Assert.Equal("", PalletScanRules.StatusText("OTHER"));
    }

    [Fact]
    public void SourceWins_OnlyWhenNewerThanLocalEdit()
    {
        var local = new DateTime(2026, 12, 10, 9, 0, 0);
        Assert.True(PalletScanRules.SourceWins(local.AddMinutes(1), local));
        Assert.False(PalletScanRules.SourceWins(local.AddMinutes(-1), local));
        Assert.False(PalletScanRules.SourceWins(local, local));
        Assert.False(PalletScanRules.SourceWins(null, local));
        Assert.True(PalletScanRules.SourceWins(null, null));
        Assert.True(PalletScanRules.SourceWins(local, null));
    }

    [Fact]
    public void CheckNew_Validates()
    {
        var c = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "ABC" };
        Assert.Null(PalletScanRules.CheckNew("P1", "A", "abc", c));
        Assert.NotNull(PalletScanRules.CheckNew("P1", "A", "zzz", c));
        Assert.NotNull(PalletScanRules.CheckNew("  ", "A", "ABC", c));
        Assert.NotNull(PalletScanRules.CheckNew("P1", " ", "ABC", c));
        Assert.NotNull(PalletScanRules.CheckNew("P;1", "A", "ABC", c));
        Assert.NotNull(PalletScanRules.CheckNew(new string('x', 101), "A", "ABC", c));
    }

    // ADD, import PREVIEW and import APPLY all go through CheckNew
    [Theory]
    [InlineData("พาเลท 1")]
    [InlineData("A NO.1ก")]
    [InlineData("A๑")]
    public void CheckNew_ThaiCode_IsRefused(string code)
        => Assert.Contains("ตัวอักษรไทย", PalletScanRules.CheckNew(code, "A", "ABC", new HashSet<string> { "ABC" }));

    [Fact]
    public void CheckNew_ThaiType_IsAccepted()
        => Assert.Null(PalletScanRules.CheckNew("A NO.1", "พาเลทเหล็ก", "ABC", new HashSet<string> { "ABC" }));
}
