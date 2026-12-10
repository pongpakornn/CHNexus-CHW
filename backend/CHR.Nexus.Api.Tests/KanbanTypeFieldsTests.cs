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
    [Fact] public void Withdrawal_defaults_to_std_and_drops_machine() { Assert.Null(KanbanService.CleanTypeFields("WITHDRAWAL", 5, F("wip", null, 9, "T", "PM-01"), Has, out var c)); Assert.Equal(F("WIP", "STD"), c); }
    [Fact] public void Withdrawal_custom_needs_positive_qty() { Assert.NotNull(KanbanService.CleanTypeFields("WITHDRAWAL", 5, F("FG", "CUSTOM", 0), Has, out _)); Assert.NotNull(KanbanService.CleanTypeFields("WITHDRAWAL", 5, F("FG", "CUSTOM"), Has, out _)); }
    [Fact] public void Withdrawal_custom_keeps_qty() { Assert.Null(KanbanService.CleanTypeFields("WITHDRAWAL", 5, F("MAT", "custom", 2.5m), Has, out var c)); Assert.Equal(F("MAT", "CUSTOM", 2.5m), c); }
    [Fact] public void Setup_needs_machine() => Assert.NotNull(KanbanService.CleanTypeFields("SETUP", null, F(), Has, out _));
    [Fact] public void Setup_machine_must_exist() => Assert.NotNull(KanbanService.CleanTypeFields("SETUP", null, F(mc: "ZZ"), Has, out _));
    [Fact] public void Setup_part_optional_and_drops_withdraw() { Assert.Null(KanbanService.CleanTypeFields("SETUP", null, F("MAT", "CUSTOM", 3, " Press ", " pm-01 "), Has, out var c)); Assert.Equal(F(null, null, null, "Press", "PM-01"), c); }
}
