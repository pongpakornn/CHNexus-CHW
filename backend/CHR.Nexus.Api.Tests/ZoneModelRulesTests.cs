using System.Text.Json;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// MASTER DATA › MODEL LINE (script 171): server-side rules of PUT /api/master/zones/{id}/model
public class ZoneModelRulesTests
{
    private static ZoneModelRequest Req() => new()
    {
        Revision = 0,
        Areas = new() { new() { X0 = 0, X1 = 10, Z0 = -20, Z1 = -5 } },
        Machines = new() { new() { ModelId = " PM-1 ", MachineCode = "PM-1", Source = "area" }, new() { ModelId = "PM-2", Source = "REMOVE" } },
        Points = new() { new() { Name = "  STORE   IN ", Type = "in", X = 1, Z = -6 } },
        Flows = new() { new() { Name = "MAIN", Style = "solid", Color = "#AABBCC", Points = new() { new() { X = 1, Z = -6, Label = " " }, new() { ModelId = "PM-1", X = 5, Z = -10 } } } },
    };

    private static string Err(Action<ZoneModelRequest> change) { var r = Req(); change(r); return ZoneModelRules.Clean(r); }

    [Fact]
    public void Valid_set_is_normalized()
    {
        var r = Req();
        Assert.Null(ZoneModelRules.Clean(r));
        Assert.Equal(("PM-1", "AREA"), (r.Machines[0].ModelId, r.Machines[0].Source));
        Assert.Equal(("STORE IN", "IN"), (r.Points[0].Name, r.Points[0].Type));
        Assert.Equal(("SOLID", "#aabbcc"), (r.Flows[0].Style, r.Flows[0].Color));
        Assert.Null(r.Flows[0].Points[0].Label);
        Assert.Empty(r.Moves);
    }

    [Fact]
    public void Missing_list_or_revision_is_refused_but_empty_lists_clear_the_zone()
    {
        Assert.NotNull(ZoneModelRules.Clean(null));
        Assert.NotNull(Err(r => r.Revision = null));
        Assert.NotNull(Err(r => r.Areas = null));
        Assert.NotNull(Err(r => r.Machines = null));
        Assert.NotNull(Err(r => r.Points = null));
        Assert.NotNull(Err(r => r.Flows = null));
        Assert.NotNull(Err(r => r.Machines.Add(null)));
        Assert.Null(ZoneModelRules.Clean(new() { Revision = 3, Areas = new(), Machines = new(), Points = new(), Flows = new() }));
    }

    [Theory]
    [InlineData(double.NaN)]
    [InlineData(double.PositiveInfinity)]
    [InlineData(-200.1)]
    [InlineData(500.1)]
    [InlineData(null)]
    public void Coordinates_must_be_on_the_plant(double? bad)
    {
        Assert.NotNull(Err(r => r.Areas[0].X0 = bad));
        Assert.NotNull(Err(r => r.Areas[0].Z1 = bad));
        Assert.NotNull(Err(r => r.Points[0].X = bad));
        Assert.NotNull(Err(r => r.Flows[0].Points[1].Z = bad));
    }

    [Fact]
    public void Box_needs_a_size_and_limits_are_inclusive()
    {
        Assert.NotNull(Err(r => r.Areas[0].X1 = 0));
        Assert.NotNull(Err(r => r.Areas[0].Z0 = 0));
        Assert.Null(Err(r => r.Areas[0] = new() { X0 = -200, X1 = 500, Z0 = -200, Z1 = 500 }));
    }

    [Fact]
    public void Counts_are_limited()
    {
        static List<T> N<T>(int n, Func<int, T> f) => Enumerable.Range(0, n).Select(f).ToList();
        ZoneModelArea A(int i) => new() { X0 = i, X1 = i + 1, Z0 = 0, Z1 = 1 };
        ZoneModelMachine M(int i) => new() { ModelId = "M" + i, Source = "ADD" };
        ZoneModelPoint P(int i) => new() { Name = "P" + i, Type = "WORK", X = 0, Z = 0 };
        ZoneModelFlowPoint FP(int i) => new() { X = i, Z = 0 };
        ZoneModelFlow F(int i) => new() { Name = "F" + i, Style = "DASH", Color = "#000000", Points = N(2, FP) };
        Assert.Null(Err(r => { r.Areas = N(20, A); r.Machines = N(400, M); r.Points = N(100, P); r.Flows = N(20, F); r.Flows[0].Points = N(200, FP); }));
        Assert.NotNull(Err(r => r.Areas = N(21, A)));
        Assert.NotNull(Err(r => r.Machines = N(401, M)));
        Assert.NotNull(Err(r => r.Points = N(101, P)));
        Assert.NotNull(Err(r => r.Flows = N(21, F)));
        Assert.NotNull(Err(r => r.Flows[0].Points = N(201, FP)));
        Assert.NotNull(Err(r => r.Flows[0].Points = N(1, FP)));
    }

    [Fact]
    public void Types_names_and_colours_are_checked()
    {
        Assert.NotNull(Err(r => r.Machines[0].Source = "X"));
        Assert.NotNull(Err(r => r.Machines[0].ModelId = " "));
        Assert.NotNull(Err(r => r.Machines[0].ModelId = new string('M', 81)));
        Assert.NotNull(Err(r => r.Points[0].Type = "DOOR"));
        Assert.NotNull(Err(r => r.Points[0].Name = new string('x', 101)));
        Assert.Null(Err(r => r.Points[0].Name = new string('x', 100)));
        Assert.NotNull(Err(r => r.Flows[0].Style = "DOT"));
        Assert.NotNull(Err(r => r.Flows[0].Color = "red"));
        Assert.NotNull(Err(r => r.Flows[0].Color = "#12345"));
        Assert.NotNull(Err(r => r.Flows[0].Points[0].Label = new string('x', 101)));
    }

    [Fact]
    public void Same_machine_twice_is_refused_any_case()
        => Assert.Contains("pm-1", Err(r => r.Machines.Add(new() { ModelId = "pm-1", Source = "ADD" })));

    [Fact]
    public void Group_must_belong_to_the_zone()
    {
        var r = Req();
        r.Machines[0].StationId = 7;
        Assert.Null(ZoneModelRules.StationErr(r, new[] { 7 }));
        Assert.NotNull(ZoneModelRules.StationErr(r, new[] { 8 }));
        r.Points[0].StationId = 9;
        Assert.NotNull(ZoneModelRules.StationErr(r, new[] { 7 }));
    }

    [Fact]
    public void Machine_of_another_zone_needs_a_confirmed_move()
    {
        var r = Req();
        r.Machines.Add(new() { ModelId = "PM-3", Source = "ADD" });
        var owners = new ZoneModelOwner[] { new() { ModelId = "pm-1", ZoneId = 2, Zone = "PRESS2" }, new() { ModelId = "PM-2", ZoneId = 2, Zone = "PRESS2" }, new() { ModelId = "PM-3", ZoneId = 3, Zone = "PRESS3" }, new() { ModelId = "PM-9", ZoneId = 3, Zone = "PRESS3" } };
        r.Moves = new() { "PM-1", "PM-9", null };       // PM-9 is not in this save: never touched
        Assert.Null(ZoneModelRules.Clean(r));
        var (take, blocked) = ZoneModelRules.Split(r, owners);
        Assert.Equal("pm-1", Assert.Single(take).ModelId);
        Assert.Equal("PM-3", Assert.Single(blocked).ModelId);   // PM-2 is REMOVE here = stays in PRESS2
        Assert.Contains("PM-3 · ZONE PRESS3", ZoneModelRules.BlockedMessage(blocked));
    }

    [Fact]
    public void Json_matches_the_contract()
    {
        var z = new ZoneModel { ZoneId = 1, Code = "PRESS1", Stations = new(), Areas = new() { new() { ZoneId = 1, X0 = 1, X1 = 2, Z0 = 3, Z1 = 4 } }, Machines = new(), Points = new(), Flows = new() { new() { ZoneId = 1, FlowId = 5, Name = "A", Points = new() } } };
        string j = JsonSerializer.Serialize(z, JsonSerializerOptions.Web);
        Assert.Contains("\"areas\":[{\"stationId\":null,\"x0\":1,\"x1\":2,\"z0\":3,\"z1\":4}]", j);
        Assert.DoesNotContain("flowId", j);
        Assert.Matches("\"color\":\"#[0-9a-f]{6}\"", j);
        Assert.Contains("\"revision\":0", j);
    }
}
