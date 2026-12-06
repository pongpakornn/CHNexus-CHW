using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// PRODUCTION ORDER pure rules (script 139): order number, flow from BOM steps, withdrawal qty, BOM step new fields, order validation
public class ProdOrderRulesTests
{
    private static readonly DateTime D = new(2026, 12, 9);

    // ---- order number
    [Fact] public void OrderNo_format() => Assert.Equal("PO261209-001", ProdOrderRules.OrderNo(D, 1));
    [Fact] public void OrderNo_seq_is_3_digits() => Assert.Equal("PO261209-042", ProdOrderRules.OrderNo(D, 42));
    [Fact] public void NextSeq_starts_at_1() => Assert.Equal(1, ProdOrderRules.NextSeq(new string[0], D));
    [Fact] public void NextSeq_uses_max_of_the_day_only() => Assert.Equal(8, ProdOrderRules.NextSeq(new[] { "PO261209-001", "PO261209-007", "PO261208-050", "BAD" }, D));

    // ---- flow
    private static ProdOrderRules.RStep S(int seq, string zone, string st, string next = null, string fin = null) => new(seq, zone, st, next, fin);

    [Fact]
    public void Flow_follows_seq_order_and_ends_with_bom_final()
    {
        var f = ProdOrderRules.BuildFlow(new[] { S(2, "PRESS", "PM-02"), S(1, "BLANK", "BL-01") }, "FINAL-A", "FINAL");
        Assert.Equal(new[] { new KStep("BLANK", "BL-01"), new KStep("PRESS", "PM-02"), new KStep("FINAL", "FINAL-A") }, f);
    }

    [Fact]
    public void Flow_drops_consecutive_duplicate_points()
    {
        var f = ProdOrderRules.BuildFlow(new[] { S(1, "PRESS", "PM-01"), S(2, "PRESS", "PM-01") }, null, null);
        Assert.Single(f);
    }

    [Fact]
    public void Flow_adds_next_zone_as_ALL_before_final()
    {
        var f = ProdOrderRules.BuildFlow(new[] { S(1, "PRESS", "PM-01", next: "WELD", fin: "FINAL-X") }, null, null);
        Assert.Equal(new[] { new KStep("PRESS", "PM-01"), new KStep("WELD", "ALL"), new KStep("FINAL", "FINAL-X") }, f);
    }

    [Fact]
    public void Flow_bom_final_beats_station_final_and_fg_store_is_a_STORE_step()
    {
        var f = ProdOrderRules.BuildFlow(new[] { S(1, "PRESS", "PM-01", fin: "FINAL-X") }, "FG-1", "FG");
        Assert.Equal(new KStep("STORE", "STORE-FG"), f[^1]);
        Assert.Equal(2, f.Count);
    }

    [Fact] public void Flow_without_any_final_ends_at_last_station() => Assert.Single(ProdOrderRules.BuildFlow(new[] { S(1, "PRESS", "PM-01") }, null, null));
    [Fact] public void Flow_empty_for_no_steps() => Assert.Empty(ProdOrderRules.BuildFlow(new ProdOrderRules.RStep[0], "F", "FINAL"));

    // ---- withdrawal qty
    [Fact] public void Mat_qty_is_coil_weight_rounded_up() => Assert.Equal(1235, ProdOrderRules.WithdrawQty("MAT", null, null, 0, 1234.2m));
    [Fact] public void Mat_without_weight_is_null() => Assert.Null(ProdOrderRules.WithdrawQty("MAT", null, null, 50, null));
    [Fact] public void Std_qty_is_pack_size() => Assert.Equal(50, ProdOrderRules.WithdrawQty("SUB", "STD", 999, 50, null));
    [Fact] public void Custom_qty_wins_and_rounds_up() => Assert.Equal(13, ProdOrderRules.WithdrawQty("COMPONENT", "CUSTOM", 12.1m, 50, null));
    [Fact] public void Custom_without_qty_is_null() => Assert.Null(ProdOrderRules.WithdrawQty("FG", "CUSTOM", null, 50, null));
    [Fact] public void Std_without_pack_size_is_null() => Assert.Null(ProdOrderRules.WithdrawQty("FG", "STD", null, 0, null));

    // ---- BOM step new fields (CleanRouting)
    private static BomService.StepIn W(string kind = "MAT", int? item = 5, string coil = "C1", string mother = null, decimal? qty = null, string mode = null, string type = "WITHDRAWAL") =>
        new(type, null, null, null, null, "WIP", null, null, new(), kind, item, mother, coil, qty, mode);

    [Fact]
    public void Withdrawal_mat_keeps_coil_and_drops_qty()
    {
        Assert.Null(BomService.CleanRouting(new() { W(qty: 9, mode: "CUSTOM") }, out var c));
        Assert.Equal("MAT", c[0].WithdrawKind); Assert.Equal("C1", c[0].CoilNo); Assert.Null(c[0].Qty); Assert.Null(c[0].QtyMode);
    }

    [Fact]
    public void Withdrawal_non_mat_defaults_to_std_and_drops_coil()
    {
        Assert.Null(BomService.CleanRouting(new() { W("sub", 7, "C1", "M1") }, out var c));
        Assert.Equal("SUB", c[0].WithdrawKind); Assert.Equal("STD", c[0].QtyMode); Assert.Null(c[0].CoilNo); Assert.Null(c[0].MotherCoil); Assert.Null(c[0].Qty);
    }

    [Fact] public void Custom_needs_positive_qty() => Assert.NotNull(BomService.CleanRouting(new() { W("FG", 7, null, null, 0, "CUSTOM") }, out _));
    [Fact] public void Custom_qty_kept() { Assert.Null(BomService.CleanRouting(new() { W("FG", 7, null, null, 2.5m, "custom") }, out var c)); Assert.Equal(2.5m, c[0].Qty); }
    [Fact] public void Bad_withdraw_kind_rejected() => Assert.NotNull(BomService.CleanRouting(new() { W("XX") }, out _));
    [Fact] public void Withdraw_needs_item() => Assert.NotNull(BomService.CleanRouting(new() { W("MAT", null) }, out _));
    [Fact] public void Withdraw_fields_dropped_on_non_withdrawal_step() { Assert.Null(BomService.CleanRouting(new() { W(type: "PRODUCTION") }, out var c)); Assert.Null(c[0].WithdrawKind); Assert.Null(c[0].ItemPartId); }
    [Fact] public void Bad_zone_id_rejected() => Assert.NotNull(BomService.CleanRouting(new() { new("PRODUCTION", null, null, null, null, "WIP", null, null, new(), ZoneId: 0) }, out _));
    [Fact] public void Machine_type_too_long_rejected() => Assert.NotNull(BomService.CleanRouting(new() { new("PRODUCTION", null, null, null, null, "WIP", null, null, new(), MachineType: new string('a', 51)) }, out _));
    [Fact]
    public void Production_step_keeps_zone_station_type()
    {
        Assert.Null(BomService.CleanRouting(new() { new("PRODUCTION", "PM-01", null, null, null, "WIP", null, null, new(), MachineType: " Press ", ZoneId: 3, StationId: 9) }, out var c));
        Assert.Equal("Press", c[0].MachineType); Assert.Equal(3, c[0].ZoneId); Assert.Equal(9, c[0].StationId);
    }

    [Fact] public void Search_words_split_and_capped() => Assert.Equal(5, BomService.Words("a b  c d e f g").Count);

    // ---- order validation
    private static ProdOrderService.OrderIn O(int bom = 1, int qty = 100, int box = 10, string shift = "day", string mc = " pm-01 ", string remark = null, int year = 2026) =>
        new(bom, mc, new DateTime(year, 12, 9, 15, 0, 0), shift, qty, box, remark);

    [Fact]
    public void Order_is_normalised()
    {
        Assert.Null(ProdOrderService.CleanOrder(O(), out var o));
        Assert.Equal("PM-01", o.MachineCode); Assert.Equal("DAY", o.Shift); Assert.Equal(new DateTime(2026, 12, 9), o.PlanDate);
    }

    [Fact] public void Order_without_bom_rejected() => Assert.NotNull(ProdOrderService.CleanOrder(O(bom: 0), out _));
    [Fact] public void Order_zero_qty_rejected() => Assert.NotNull(ProdOrderService.CleanOrder(O(qty: 0), out _));
    [Fact] public void Order_zero_per_box_rejected() => Assert.NotNull(ProdOrderService.CleanOrder(O(box: 0), out _));
    [Fact] public void Order_bad_shift_rejected() => Assert.NotNull(ProdOrderService.CleanOrder(O(shift: "X"), out _));
    [Fact] public void Order_blank_shift_ok() => Assert.Null(ProdOrderService.CleanOrder(O(shift: " "), out _));
    [Fact] public void Order_long_remark_rejected() => Assert.NotNull(ProdOrderService.CleanOrder(O(remark: new string('a', 301)), out _));
    [Fact] public void Order_absurd_date_rejected() => Assert.NotNull(ProdOrderService.CleanOrder(O(year: 1999), out _));
}
