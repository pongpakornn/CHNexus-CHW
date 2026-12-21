using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// KANBAN TYPE form rules (script 141): per-type validation, other types' fields nulled
public class KanbanTypeFieldsTests
{
    private static KanbanTypeFields F(string kind = null, string mode = null, decimal? qty = null, string mt = null, string mc = null) => new(kind, mode, qty, mt, mc);
    private static readonly Func<string, bool> Has = c => c == "PM-01";

    [Fact] public void Production_nulls_everything() { Assert.Null(KanbanService.CleanTypeFields("PRODUCTION", 1, F("MAT", "CUSTOM", 5, "X", "PM-01"), Has, out var c)); Assert.Equal(F(), c); }
    [Fact] public void Withdrawal_needs_kind() => Assert.NotNull(KanbanService.CleanTypeFields("WITHDRAWAL", 1, F(), Has, out _));
    [Fact] public void Withdrawal_bad_kind() => Assert.NotNull(KanbanService.CleanTypeFields("WITHDRAWAL", 1, F("XX"), Has, out _));
    [Fact] public void Withdrawal_needs_part() => Assert.NotNull(KanbanService.CleanTypeFields("WITHDRAWAL", null, F("WIP"), Has, out _));
    // 2026-12-21: WITHDRAWAL has no qty at all - mode / qty / machine are dropped
    [Fact] public void Withdrawal_drops_qty_and_machine() { Assert.Null(KanbanService.CleanTypeFields("WITHDRAWAL", 5, F("wip", "CUSTOM", 9, "T", "PM-01"), Has, out var c)); Assert.Equal(F("WIP"), c); }
    [Fact] public void Next_code_takes_smallest_free_number()
    {
        Assert.Equal("KBB-MAT-00001", KanbanService.NextFreeCode("KBB-MAT-", new string[0]));
        Assert.Equal("KBB-MAT-00003", KanbanService.NextFreeCode("KBB-MAT-", new[] { "KBB-MAT-00001", "kbb-mat-00002", "KBB-MAT-00004", "KBB-CONS-00003", "KBB-MAT-X" }));   // gap reused, other prefix / junk ignored
        Assert.Equal("KBPI-CHA-00002", KanbanService.NextFreeCode("KBPI-CHA-", new[] { "KBPI-CHA-00001" }));
    }
    [Fact] public void Code_prefix_per_type()
    {
        Assert.Equal("KBB-MAT-", KanbanService.CodePrefix("WITHDRAWAL", " store-mat ", null));
        Assert.Equal("KBB-LINE-1-", KanbanService.CodePrefix("WITHDRAWAL", "LINE 1", null));
        Assert.Equal("KBPI-CHA-", KanbanService.CodePrefix("PRODUCTION", null, "cha"));
        Assert.Null(KanbanService.CodePrefix("WITHDRAWAL", "", null));
        Assert.Null(KanbanService.CodePrefix("PRODUCTION", "X", ""));
        Assert.Null(KanbanService.CodePrefix("SETUP", "X", "Y"));
    }
    [Fact] public void Setup_needs_machine() => Assert.NotNull(KanbanService.CleanTypeFields("SETUP", null, F(), Has, out _));
    [Fact] public void Setup_machine_must_exist() => Assert.NotNull(KanbanService.CleanTypeFields("SETUP", null, F(mc: "ZZ"), Has, out _));
    [Fact] public void Setup_part_optional_and_drops_withdraw() { Assert.Null(KanbanService.CleanTypeFields("SETUP", null, F("MAT", "CUSTOM", 3, " Press ", " pm-01 "), Has, out var c)); Assert.Equal(F(null, null, null, "Press", "PM-01"), c); }
}
