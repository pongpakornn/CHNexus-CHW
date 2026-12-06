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
    [Fact] public void Null_steps_rejected() => Assert.NotNull(BomService.CleanRouting(null, out _));
}
