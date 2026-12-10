using Nexus.Helpers;
using Xunit;

public class ScanDisplayPartABTests
{
    [Theory]
    [InlineData("A1", "B2", "A1 / B2")]
    [InlineData("-", "B2", "B2")]
    [InlineData("A1", null, "A1")]
    public void PartAB_joins_both_codes(string a, string b, string expected) =>
        Assert.Equal(expected, ScanDisplay.Resolve(ScanDisplay.PartAB, "PC", a, null, null, null, null, null, b));

    [Fact]
    public void PartAB_falls_back_to_part_code_when_both_blank() =>
        Assert.Equal("PC", ScanDisplay.Resolve(ScanDisplay.PartAB, "PC", "-", null, null, null, null, null, ""));
}
