using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// MD LINE - SYSTEM (script 172): server-side rules of /api/master/system-pins
public class SystemPinRulesTests
{
    private static SystemPinRequest Req() => new() { SystemKey = " Master ", X = -38.6, Y = 7, Z = -74 };
    private static string Err(Action<SystemPinRequest> change) { var r = Req(); change(r); return SystemPinRules.Clean(r); }

    [Fact]
    public void Valid_pin_is_normalized()
    {
        var r = Req();
        Assert.Null(SystemPinRules.Clean(r));
        Assert.Equal("master", r.SystemKey);
    }

    [Fact]
    public void Missing_or_bad_values_are_refused()
    {
        Assert.NotNull(SystemPinRules.Clean(null));
        Assert.NotNull(Err(r => r.X = null));
        Assert.NotNull(Err(r => r.Y = null));
        Assert.NotNull(Err(r => r.Z = null));
        Assert.NotNull(Err(r => r.X = double.NaN));
        Assert.NotNull(Err(r => r.Y = double.PositiveInfinity));
        Assert.NotNull(Err(r => r.X = -200.1));
        Assert.NotNull(Err(r => r.Z = 500.1));
        Assert.NotNull(Err(r => r.Y = -0.1));
        Assert.NotNull(Err(r => r.Y = 60.1));
        Assert.Null(Err(r => { r.X = -200; r.Z = 500; r.Y = 60; }));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("a b")]
    [InlineData("pc_wof")]
    [InlineData("cims/")]
    [InlineData("/cims")]
    [InlineData("cims//12")]
    [InlineData("1234567890123456789012345678901234567890x")]
    public void Bad_key_is_refused(string key) => Assert.NotNull(Err(r => r.SystemKey = key));

    [Theory]
    [InlineData("cims/store")]
    [InlineData("cims/store/12")]
    [InlineData("master/product-type-consumable")]
    public void Page_or_stock_inside_a_system_is_ok(string key) => Assert.Null(Err(r => r.SystemKey = key));

    [Fact]
    public void Key_of_40_chars_with_dash_is_ok() => Assert.Null(Err(r => r.SystemKey = new string('a', 39) + "-"));
}
