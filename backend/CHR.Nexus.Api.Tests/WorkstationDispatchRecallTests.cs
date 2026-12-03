using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// PLAN-1205 T3/T4: bulk สั่งผลิต uses the one-card rule per card · a second press never moves a card twice · เรียกกลับ only before work starts
public class WorkstationDispatchRecallTests
{
    // PRESS (fixed machine) -> STORE-SUB buffer -> EDP zone J (any machine, ASSIGN) -> FINAL
    private static readonly WsStep[] Flow =
    {
        new(1, "PRESS1", "PROG 300-02"),
        new(2, "STORE", "STORE-SUB"),
        new(3, "J", WsFlow.AllStations),
        new(4, "FINAL", "FINAL-EDP"),
    };

    [Theory]
    [InlineData(1, false, true)]    // full box waiting in STORE-SUB -> goes
    [InlineData(2, true, false)]    // already sent to EDP -> skipped
    [InlineData(0, true, false)]    // still at the press -> skipped (cannot jump a work step)
    public void Bulk_dispatch_takes_only_cards_waiting_in_the_buffer(int stepIndex, bool released, bool ok) =>
        Assert.Equal(ok, WsFlow.DispatchError(Flow, stepIndex, released, "RUNNING", 3) == null);

    [Fact]
    public void Second_dispatch_press_is_refused_so_the_card_moves_once()
    {
        Assert.Null(WsFlow.DispatchError(Flow, 1, false, "RUNNING", 3));
        // after the first press the card is at step 3, released
        Assert.NotNull(WsFlow.DispatchError(Flow, 2, true, "RUNNING", 3));
    }

    [Fact]
    public void Recall_is_refused_after_work_started() =>
        Assert.NotNull(WsFlow.Recall(Flow, 2, true, "RUNNING", "EDP-01", started: true).Error);

    [Fact]
    public void Recall_sends_a_dispatched_card_back_to_its_buffer_once()
    {
        var (err, idx, assigned) = WsFlow.Recall(Flow, 2, true, "RUNNING", "EDP-01", started: false);
        Assert.Null(err);
        Assert.Equal(1, idx);                 // STORE-SUB
        Assert.Null(assigned);
        Assert.NotNull(WsFlow.Recall(Flow, idx, false, "RUNNING", assigned, false).Error);   // double press: nothing left to recall
    }

    [Fact]
    public void Recall_of_an_assignment_goes_back_to_the_zone_queue_once()
    {
        var (err, idx, assigned) = WsFlow.Recall(Flow, 2, false, "RUNNING", "EDP-01", false);
        Assert.Null(err);
        Assert.Equal(2, idx);
        Assert.Null(assigned);                // ALL stations = QUEUE
        Assert.NotNull(WsFlow.Recall(Flow, idx, false, "RUNNING", assigned, false).Error);
    }

    [Fact]
    public void Recall_without_a_buffer_before_unreleases_at_the_same_step()
    {
        var (err, idx, assigned) = WsFlow.Recall(Flow, 0, true, "WAITING", "PROG 300-02", false);
        Assert.Null(err);
        Assert.Equal(0, idx);
        Assert.Equal("PROG 300-02", assigned);
        Assert.NotNull(WsFlow.Recall(Flow, idx, false, "WAITING", assigned, false).Error);
    }
}
