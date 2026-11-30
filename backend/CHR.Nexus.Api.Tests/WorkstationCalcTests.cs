using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class WorkstationCalcTests
{
    // 3 steps · card 1 passed step 1 and 2 · card 2 passed step 1 · card 3 waits at step 1 · card 4 DONE
    private static readonly WsCard[] Cards =
    {
        new(11, 1, 2, "RUNNING"), new(12, 2, 1, "RUNNING"), new(13, 3, 0, "QUEUE"), new(14, 4, 3, "DONE"),
    };

    [Fact]
    public void Step1_works_the_first_queued_card()
    {
        var c = WsCalc.Of(Cards, 1, 3);
        Assert.False(c.Locked);
        Assert.Equal(1, c.Queue);
        Assert.Equal(13, c.Current.CardId);
        Assert.Equal(new[] { 3, 2, 1 }, c.PassedPerStep);
        Assert.Equal(3, c.Passed);
        Assert.Equal(4, c.Total);
    }

    [Fact]
    public void Later_step_is_locked_until_every_card_passed_the_previous_one()
    {
        var c = WsCalc.Of(Cards, 3, 3);
        Assert.True(c.Locked);
        Assert.Equal(2, c.PendingBefore);   // cards 2 and 3 have not passed step 2
        Assert.Equal(11, c.Current.CardId);
    }
}
