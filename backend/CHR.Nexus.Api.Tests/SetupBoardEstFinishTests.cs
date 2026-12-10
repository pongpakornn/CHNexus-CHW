using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// SETUP board: estimated finish = (started, else planned start) + STD setup minutes
public class SetupBoardEstFinishTests
{
    private static readonly DateTime A = new(2026, 12, 10, 8, 0, 0), B = new(2026, 12, 10, 9, 0, 0);

    [Fact] public void Started_wins_over_planned() => Assert.Equal(A.AddMinutes(45), KanbanService.EstFinish(A, B, 45));
    [Fact] public void Falls_back_to_planned() => Assert.Equal(B.AddMinutes(30.5), KanbanService.EstFinish(null, B, 30.5m));
    [Fact] public void No_setup_minutes_is_null() => Assert.Null(KanbanService.EstFinish(A, B, null));
    [Fact] public void No_start_and_no_plan_is_null() => Assert.Null(KanbanService.EstFinish(null, null, 30));
}
