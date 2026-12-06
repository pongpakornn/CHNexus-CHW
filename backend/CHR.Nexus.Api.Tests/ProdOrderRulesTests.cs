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

    // ---- production Kanbans of a routing
    [Fact]
    public void PiKanbans_distinct_in_seq_order_skip_no_kanban_and_withdrawals()
    {
        var r = ProdOrderRules.PiKanbans(new (int, string, int?)[] { (3, "PRODUCTION", 7), (1, "SETUP", 5), (2, "PRODUCTION", null), (4, "WITHDRAWAL", 9), (5, "PRODUCTION", 5) });
        Assert.Equal(new[] { (5, 1), (7, 3) }, r);
    }

    [Fact] public void PiKanbans_empty_when_nothing_picked() => Assert.Empty(ProdOrderRules.PiKanbans(new (int, string, int?)[] { (1, "PRODUCTION", null) }));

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
    [Fact] public void Machine_type_too_long_rejected() => Assert.NotNull(BomService.CleanRouting(new() { new("PRODUCTION", null, null, null, null, "WIP", null, null, new(), MachineType: new string('a', 51)) }, out _));
    [Fact]
    public void Production_step_keeps_type_and_kanban_but_drops_zone_station()
    {
        Assert.Null(BomService.CleanRouting(new() { new("PRODUCTION", "PM-01", null, null, null, "WIP", null, null, new(), MachineType: " Press ", ZoneId: 3, StationId: 9, KanbanId: 12) }, out var c));
        Assert.Equal("Press", c[0].MachineType); Assert.Null(c[0].ZoneId); Assert.Null(c[0].StationId); Assert.Equal(12, c[0].KanbanId);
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
