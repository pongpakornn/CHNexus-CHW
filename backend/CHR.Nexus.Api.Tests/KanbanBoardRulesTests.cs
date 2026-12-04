using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// KANBAN BOARD: WAITING = only STORE steps left (work finished, waits for ปิดงาน by the next owner)
public class KanbanBoardRulesTests
{
    private static readonly WsStep[] Flow =
    {
        new(1, "PRESS", "PR-01"),
        new(2, "STORE", "STORE-SUB"),
        new(3, "WELD", "WD-01"),
        new(4, "STORE", "STORE-FG"),
    };

    [Theory]
    [InlineData(4, true)]   // at STORE-FG, nothing to produce any more
    [InlineData(2, false)]  // buffer in the middle: WELD still to do
    [InlineData(3, false)]  // at a work step
    [InlineData(1, false)]
    [InlineData(0, false)]  // out of range
    [InlineData(5, false)]
    public void Waiting(int cur, bool expected) => Assert.Equal(expected, KanbanService.Waiting(Flow, cur));

    [Fact]
    public void FlowEndingAtWorkStepNeverWaits() => Assert.False(KanbanService.Waiting(new[] { new WsStep(1, "PRESS", "PR-01") }, 1));
}
