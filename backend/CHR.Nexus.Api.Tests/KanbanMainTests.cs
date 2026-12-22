using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// MAIN kanban (script 203): KB-<customer>-00001 code + sub kanban ids bound to flow steps
public class KanbanMainTests
{
    private static string Check(string[] types, params KStep[] steps) => KanbanService.CleanSubs(steps, id => id >= 1 && id <= types.Length ? types[id - 1] : null);
    private static KStep S(params int[] subs) => new("P1", "M1", null, null, subs.ToList());

    [Fact] public void Main_code_is_KB_customer_running_number()
    {
        Assert.Equal("KB-CHA-", KanbanService.CodePrefix("MAIN", null, " cha "));
        Assert.Null(KanbanService.CodePrefix("MAIN", "STORE-WIP", ""));
        Assert.Equal("KB-CHA-00001", KanbanService.NextFreeCode("KB-CHA-", new[] { "KBPI-CHA-00001", "KB-TOY-00001" }));   // other prefixes ignored
        Assert.Equal("KB-CHA-00002", KanbanService.NextFreeCode("KB-CHA-", new[] { "KB-CHA-00001", "KB-CHA-00003" }));      // gap reused
    }
    [Fact] public void Steps_without_subs_pass() => Assert.Null(Check(new[] { "PRODUCTION" }, new KStep("P1", "M1"), S()));
    [Fact] public void Existing_sub_kanbans_pass() => Assert.Null(Check(new[] { "PRODUCTION", "WITHDRAWAL", "SETUP" }, S(1, 2), S(3)));
    [Fact] public void Missing_sub_fails_with_step_number() => Assert.Contains("จุดที่ 2", Check(new[] { "PRODUCTION" }, S(1), S(9)));
    [Fact] public void Zero_or_negative_id_fails() { Assert.NotNull(Check(new[] { "PRODUCTION" }, S(0))); Assert.NotNull(Check(new[] { "PRODUCTION" }, S(-1))); }
    [Fact] public void Main_as_sub_fails() => Assert.Contains("หลัก", Check(new[] { "MAIN" }, S(1)));
    [Fact] public void Duplicate_in_one_step_fails() => Assert.Contains("ซ้ำ", Check(new[] { "PRODUCTION" }, S(1, 1)));
    [Fact] public void Same_sub_in_two_steps_is_ok() => Assert.Null(Check(new[] { "PRODUCTION" }, S(1), S(1)));
    [Fact] public void More_than_50_per_step_fails() => Assert.NotNull(Check(Enumerable.Repeat("PRODUCTION", 60).ToArray(), S(Enumerable.Range(1, 51).ToArray())));
}
