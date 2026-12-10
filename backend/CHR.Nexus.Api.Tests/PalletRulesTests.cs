using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class PalletRulesTests
{
    [Theory]
    [InlineData("อยู่ในคลัง", "IN")]
    [InlineData(" อยู่ในคลัง ", "IN")]
    [InlineData("ไม่อยู่ในคลัง/ส่งออก", "OUT")]
    [InlineData("ซ่อมแซม", "REPAIR")]
    [InlineData("สูญหาย", "OTHER")]
    [InlineData(null, "OTHER")]
    public void MapStatus(string text, string code) => Assert.Equal(code, PalletRules.MapStatus(text));

    [Fact]
    public void NaturalSort_NumbersByValue()
    {
        var l = new[] { "4P00 NO.00010", "4P00 NO.00002", "4P00 NO.00001", "A9", "A10" }.ToList();
        l.Sort(PalletRules.NaturalCompare);
        Assert.Equal(new[] { "4P00 NO.00001", "4P00 NO.00002", "4P00 NO.00010", "A9", "A10" }, l);
    }
}
