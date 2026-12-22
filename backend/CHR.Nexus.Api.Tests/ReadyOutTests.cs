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
    [InlineData("STORE-FG", null)]   // removed destination 2026-12-12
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

    // RETURN / READY OUT quantity modes: 1 box = 1 row
    [Fact]
    public void Boxes_mode_writes_one_row_per_box()
    {
        var (rows, ask, warn) = ScanProcessor.QtyRows("BOXES", 50m, 3m, 0, false);
        Assert.Null(ask); Assert.Null(warn);
        Assert.Equal(new[] { 50m, 50m, 50m }, rows);
    }
    [Fact] public void Boxes_mode_asks_box_count() => Assert.Equal("BOX", ScanProcessor.QtyRows("BOXES", 50m, null, 0, false).Ask);
    [Fact] public void Boxes_mode_needs_pack_size() => Assert.NotNull(ScanProcessor.QtyRows("BOXES", null, 3m, 0, false).Warn);
    [Fact] public void Boxes_mode_whole_number_only() => Assert.NotNull(ScanProcessor.QtyRows("BOXES", 50m, 2.5m, 0, false).Warn);
    [Fact] public void Boxes_mode_capped() => Assert.NotNull(ScanProcessor.QtyRows("BOXES", 50m, ScanProcessor.MaxRowsPerScan + 1, 0, false).Warn);
    [Fact] public void All_mode_full_packs_plus_remainder() => Assert.Equal(new[] { 50m, 50m, 20m }, ScanProcessor.QtyRows("ALL", 50m, null, 120m, false).Rows);
    [Fact] public void All_mode_without_pack_one_row() => Assert.Equal(new[] { 120m }, ScanProcessor.QtyRows("ALL", null, null, 120m, false).Rows);
    [Fact] public void All_mode_nothing_warns() => Assert.NotNull(ScanProcessor.QtyRows("ALL", 50m, null, 0m, false).Warn);
    [Fact] public void All_mode_capped() => Assert.NotNull(ScanProcessor.QtyRows("ALL", 1m, null, ScanProcessor.MaxRowsPerScan + 1, false).Warn);
    [Fact] public void Pack_mode_one_row() => Assert.Equal(new[] { 50m }, ScanProcessor.QtyRows("PACK", 50m, null, 0, false).Rows);
    [Fact] public void Type_mode_asks_pieces() => Assert.Equal("PCS", ScanProcessor.QtyRows("", 50m, null, 0, false).Ask);
    [Fact] public void Type_mode_typed_row() => Assert.Equal(new[] { 7m }, ScanProcessor.QtyRows("TYPE", 50m, 7m, 0, false).Rows);
}
