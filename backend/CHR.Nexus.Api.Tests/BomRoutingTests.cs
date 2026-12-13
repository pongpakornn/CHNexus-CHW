using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// BOM routing validation (pure, no DB)
public class BomRoutingTests
{
    private static BomService.StepIn Step(string output = "WIP", string process = "PRESS", int lines = 0, string machine = null) =>
        new("PRODUCTION", machine, null, null, process, output, null, null, Enumerable.Range(0, lines).Select(i => new BomService.LineIn("d" + i)).ToList());

    [Fact]
    public void Valid_routing_is_trimmed_and_blank_lines_dropped()
    {
        var s = new BomService.StepIn(" production ", "  PM-01 ", "", null, "  A   B ", "fg", null, null, new() { new("  x  "), new("   "), null });
        Assert.Null(BomService.CleanRouting(new() { s }, out var c));
        Assert.Equal("PRODUCTION", c[0].KanbanType);
        Assert.Equal("PM-01", c[0].Machine);
        Assert.Null(c[0].Material);
        Assert.Equal("A B", c[0].Process);
        Assert.Equal("FG", c[0].Output);
        Assert.Single(c[0].Lines);
    }

    [Fact] public void Bad_output_is_rejected() => Assert.NotNull(BomService.CleanRouting(new() { Step("XX") }, out _));
    [Fact] public void Over_100_steps_rejected() => Assert.NotNull(BomService.CleanRouting(Enumerable.Range(0, 101).Select(_ => Step()).ToList(), out _));
    [Fact] public void Exactly_100_steps_ok() => Assert.Null(BomService.CleanRouting(Enumerable.Range(0, 100).Select(_ => Step()).ToList(), out _));
    [Fact] public void Over_50_lines_rejected() => Assert.NotNull(BomService.CleanRouting(new() { Step(lines: 51) }, out _));
    [Fact] public void Too_long_text_rejected() => Assert.NotNull(BomService.CleanRouting(new() { Step(machine: new string('a', 101)) }, out _));
    private static BomService.StepIn Kind(string kind = null, decimal? dist = null) =>
        new("PRODUCTION", null, null, null, "PRESS", "WIP", null, null, new(), StepKind: kind, DistanceM: dist);

    [Fact] public void Bad_step_kind_rejected() => Assert.NotNull(BomService.CleanRouting(new() { Kind("NOPE") }, out _));
    [Fact] public void Negative_distance_rejected() => Assert.NotNull(BomService.CleanRouting(new() { Kind("STORE", -1) }, out _));
    [Fact] public void Step_kind_is_upper_cased()
    {
        Assert.Null(BomService.CleanRouting(new() { Kind(" partb ", 12.345m) }, out var c));
        Assert.Equal("PARTB", c[0].StepKind);
        Assert.Equal(12.35m, c[0].DistanceM);
    }
    [Fact] public void Old_caller_without_new_params_still_passes()
    {
        Assert.Null(BomService.CleanRouting(new() { Step() }, out var c));
        Assert.Null(c[0].StepKind);
    }
    [Fact] public void Box_qty_zero_rejected() => Assert.NotNull(BomService.CleanRouting(new() { new("PRODUCTION", null, null, null, "P", "WIP", null, null, new(), BoxQty: 0) }, out _));
    [Fact] public void Null_steps_rejected() => Assert.NotNull(BomService.CleanRouting(null, out _));
}
