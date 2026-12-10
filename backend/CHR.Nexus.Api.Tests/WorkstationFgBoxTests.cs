using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// นนท์ 2026-12-04: FINAL counts FG 1 pc per press · an in-line point fills the rest of the Kanban box in one press
public class WorkstationFgBoxTests
{
    private static readonly WsPoint Line = new("PROG 300-02", "PRESS1", null, "WORKSTATION");
    private static readonly WsPoint Final = new("FINAL-EDP", "FINAL", null, "FINAL");

    [Theory]
    [InlineData(20, 0, 20)]
    [InlineData(20, 7, 13)]
    [InlineData(20, 20, 0)]
    public void Inline_fg_fills_the_rest_of_the_box(int perBox, int fg, int add) => Assert.Equal(add, WsFlow.FgAdd(Line, perBox, fg));

    [Theory]
    [InlineData(20, 0)]
    [InlineData(20, 19)]
    public void Final_fg_is_one_piece(int perBox, int fg) => Assert.Equal(1, WsFlow.FgAdd(Final, perBox, fg));
}
