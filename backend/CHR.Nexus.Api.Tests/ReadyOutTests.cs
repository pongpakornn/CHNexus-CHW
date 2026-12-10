using CHR.Nexus.Api.Web.Scanner;
using Nexus.Models;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// Multi-Scanner READY OUT at the one-stock flow STORE-OUTS (READYOUT scan row, no stock change)
public class ReadyOutTests
{
    private static readonly StockModel Outs = new() { Code = "STORE-OUTS", FlowTo = "STORE-OUTS" };

    [Theory]
    [InlineData("STORE-FG", "STORE-FG")]
    [InlineData(" store-wip ", "STORE-WIP")]
    [InlineData("production", "PRODUCTION")]
    [InlineData("STORE-OUTS", null)]
    [InlineData("STORE-MAT", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void Dest_only_from_fixed_list(string input, string expected) => Assert.Equal(expected, ScanProcessor.NormReadyDest(input));

    [Fact] public void Pack_mode_uses_pack_size() => Assert.Equal(50m, ScanProcessor.ReadyOutQty("PACK", 50m, null));
    [Fact] public void Pack_mode_without_pack_asks() => Assert.Null(ScanProcessor.ReadyOutQty("PACK", null, null));
    [Fact] public void Type_mode_without_qty_asks() => Assert.Null(ScanProcessor.ReadyOutQty("TYPE", 50m, null));
    [Fact] public void Typed_qty_wins() => Assert.Equal(7m, ScanProcessor.ReadyOutQty("PACK", 50m, 7m));

    // READYOUT keeps stock at the self-flow stock only (cancel / edit move no stock either)
    [Fact]
    public void ReadyOut_keeps_stock_only_on_self_flow()
    {
        Assert.True(ScanService.ReturnKeepsStock(Outs, "READYOUT"));
        Assert.False(ScanService.ReturnKeepsStock(new StockModel { Code = "STORE-FG" }, "READYOUT"));
        Assert.False(ScanService.ReturnKeepsStock(Outs, "OUT"));
    }

    // SQL subtracts READYOUT from both sums: OUT 100, RETURN 60, READYOUT 25 -> out 75, in 35 -> sent 40, ready 35
    [Fact]
    public void Flow_sums_after_ready_out()
    {
        var (_, sent, ready) = StoreProductService.FlowOf(0, 100 - 25, 60 - 25);
        Assert.Equal(40m, sent);
        Assert.Equal(35m, ready);
    }
}
