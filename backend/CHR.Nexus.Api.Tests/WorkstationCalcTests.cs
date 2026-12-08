using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class WorkstationCalcTests
{
    // PRESS1 PROG 300-02 -> STORE-WIP -> PRESS2 ZONE J -> legacy line-side store -> FINAL-EDP
    private static readonly WsStep[] Flow =
    {
        new(1, "PRESS1", "PROG 300-02"), new(2, "STORE", "STORE-WIP"), new(3, "PRESS2", "PRESS2-ZONE J"),
        new(4, "PAINTPART", "STORE-SL(EDP)"), new(5, "FINAL", "FINAL-EDP"),
    };
    private static readonly WsPoint Prog = new("PROG 300-02", "PRESS1", null, "WORKSTATION");
    private static readonly WsPoint ZoneJ = new("PRESS2-ZONE J", "PRESS2", null, "WORKSTATION");
    private static readonly WsPoint Final = new("FINAL-EDP", "FINAL", null, "FINAL");

    [Fact]
    public void Legacy_line_side_steps_count_as_store()
    {
        Assert.True(WsFlow.IsStore(new WsStep(1, "LINE-SIDE STORE", "X")));
        Assert.True(WsFlow.IsStore(Flow[3]));
        Assert.False(WsFlow.IsStore(Flow[4]));
    }

    [Fact]
    public void Card_is_worked_only_where_it_is_released()
    {
        Assert.Equal(("WORK", (int?)null), WsFlow.Place(Flow, 0, true, Prog));
        Assert.Equal(("WAIT", (int?)1), WsFlow.Place(Flow, 0, false, Prog));
        Assert.Equal(((string)null, (int?)null), WsFlow.Place(Flow, 0, true, ZoneJ));
    }

    [Fact]
    public void Full_box_waits_in_the_store_buffer_of_the_next_point()
    {
        // passed step 1 -> sits at STORE-WIP (step 2) -> shown on ZONE J as BUFFER, dispatch to step 3
        Assert.Equal(("BUFFER", (int?)3), WsFlow.Place(Flow, 1, false, ZoneJ));
        Assert.Equal(("BUFFER", (int?)5), WsFlow.Place(Flow, 3, false, Final));
    }

    [Fact]
    public void Unassigned_card_of_an_all_stations_step_cannot_start()
    {
        var flow = new[] { new WsStep(1, "PRESS2", WsFlow.AllStations) };
        var zoneK = new WsPoint("PRESS2-ZONE K", "PRESS2", null, "WORKSTATION");
        Assert.Equal("ASSIGN", WsFlow.Place(flow, 0, true, ZoneJ).State);              // waits for the supervisor
        Assert.Equal("WORK", WsFlow.Place(flow, 0, true, ZoneJ, "PRESS2-ZONE J").State);
        Assert.Null(WsFlow.Place(flow, 0, true, zoneK, "PRESS2-ZONE J").State);         // assigned to another machine: hidden
        Assert.Null(WsFlow.Place(flow, 0, true, Prog).State);                           // other zone
    }

    [Fact]
    public void Assign_only_inside_the_zone_of_the_current_step_and_before_start()
    {
        Assert.NotNull(WsFlow.AssignError(Flow, 0, "QUEUE", false, ZoneJ));             // step 1 = PRESS1, ZONE J is PRESS2
        Assert.Null(WsFlow.AssignError(Flow, 2, "RUNNING", false, ZoneJ));
        Assert.NotNull(WsFlow.AssignError(Flow, 2, "RUNNING", true, ZoneJ));            // already started
        Assert.NotNull(WsFlow.AssignError(Flow, 1, "RUNNING", false, ZoneJ));           // sits in STORE-WIP
        Assert.Equal("PRESS2-ZONE K", WsFlow.Effective(Flow[2], "PRESS2-ZONE K"));
        Assert.Equal("PRESS2-ZONE J", WsFlow.Effective(Flow[2], null));                 // fixed point = auto-assigned
    }

    [Fact]
    public void Dispatch_goes_through_store_steps_only()
    {
        Assert.Null(WsFlow.DispatchError(Flow, 1, false, "RUNNING", 3));        // STORE-WIP -> ZONE J
        Assert.Null(WsFlow.DispatchError(Flow, 0, false, "RUNNING", 1));        // waiting at its own point
        Assert.NotNull(WsFlow.DispatchError(Flow, 0, true, "QUEUE", 1));        // already released
        Assert.NotNull(WsFlow.DispatchError(Flow, 0, false, "QUEUE", 3));       // would skip PROG 300-02
        Assert.NotNull(WsFlow.DispatchError(Flow, 1, false, "RUNNING", 2));     // target is a store
        Assert.NotNull(WsFlow.DispatchError(Flow, 1, false, "DONE", 3));
        Assert.NotNull(WsFlow.DispatchError(Flow, 1, false, "RUNNING", 9));
    }

    [Fact]
    public void Typed_user_id_is_not_an_employee_card()
    {
        EmployeeCard.Init("unit-test-key-0123456789-abcdefghij");
        string qr = EmployeeCard.Sign("2124");
        Assert.Equal(("2124", 0), EmployeeCard.Parse(qr));
        Assert.Null(EmployeeCard.Parse("2124"));
        Assert.Null(EmployeeCard.Parse("CHR-EMP:2124:0000000000000000"));
        Assert.Null(EmployeeCard.Parse(qr.Replace("2124", "2125")));
    }

    [Fact]
    public void Only_the_current_card_version_logs_in()
    {
        EmployeeCard.Init("unit-test-key-0123456789-abcdefghij");
        Assert.Equal(("2124", 2), EmployeeCard.Parse(EmployeeCard.Sign("2124", 2)));
        // v1 signature cannot be relabelled as v2
        Assert.Null(EmployeeCard.Parse(EmployeeCard.Sign("2124", 1).Replace(":1:", ":2:")));
        Assert.True(EmployeeCard.IsCurrent(0, null, false));     // printed before script 121, never cancelled
        Assert.False(EmployeeCard.IsCurrent(0, 0, true));        // v0 cancelled
        Assert.False(EmployeeCard.IsCurrent(0, 1, false));       // old card after reissue
        Assert.False(EmployeeCard.IsCurrent(1, 1, true));        // revoked
        Assert.True(EmployeeCard.IsCurrent(1, 1, false));
        Assert.Equal(1, EmployeeCard.PrintVersion(new EmployeeCard.State("2124", 0, true)));
        Assert.Equal(0, EmployeeCard.PrintVersion(null));
    }
}
