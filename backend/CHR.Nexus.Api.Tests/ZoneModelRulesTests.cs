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

    private static double[][] Slant() => new[] { new[] { 0d, -20, 0 }, new[] { 10d, -18, 0 }, new[] { 10d, -5, 0 }, new[] { 0d, -5, 0 } };

    [Fact]
    public void Slanted_and_bent_shape_is_valid_and_the_box_is_recomputed()
    {
        var r = Req();
        r.Areas[0].Shape = Slant(); r.Areas[0].Shape[2][2] = -1;   // bend on the right edge
        r.Areas[0].X0 = 99; r.Areas[0].X1 = 100;                    // client box is ignored
        Assert.Null(ZoneModelRules.Clean(r));
        Assert.Equal((0d, -20d, -5d), (r.Areas[0].X0, r.Areas[0].Z0, r.Areas[0].Z1));
        Assert.InRange(r.Areas[0].X1.Value, 10, 11.01);
    }

    [Fact]
    public void Shape_rules_are_enforced()
    {
        Assert.Contains("ตัดกัน", Err(r => r.Areas[0].Shape = new[] { new[] { 0d, 0, 0 }, new[] { 10d, 10, 0 }, new[] { 10d, 0, 0 }, new[] { 0d, 10, 0 } }));
        Assert.NotNull(Err(r => r.Areas[0].Shape = new[] { new[] { 0d, 0, 0 }, new[] { 1d, 0, 0 } }));                   // < 3 corners
        Assert.NotNull(Err(r => r.Areas[0].Shape = new[] { new[] { 0d, 0 }, new[] { 4d, 0 }, new[] { 4d, 4 } }));         // not 3 numbers
        Assert.NotNull(Err(r => { r.Areas[0].Shape = Slant(); r.Areas[0].Shape[0][2] = 9; }));                          // bend > half edge
        Assert.NotNull(Err(r => r.Areas[0].Shape = new[] { new[] { 0d, 0, 0 }, new[] { 0.5, 0, 0 }, new[] { 0d, 0.5, 0 } }));   // 0.125 m2
        Assert.NotNull(Err(r => r.Areas[0].Shape = new[] { new[] { 0d, 0, 0 }, new[] { 900d, 0, 0 }, new[] { 0d, 4, 0 } }));    // outside the plant
        Assert.NotNull(Err(r => r.Areas[0].Shape = new[] { new[] { 0d, 0, 0 }, new[] { double.NaN, 0, 0 }, new[] { 0d, 4, 0 } }));
    }

    [Fact]
    public void Sub_zone_must_lie_inside_a_slanted_parent()
    {
        Assert.Null(Err(r => { r.Areas[0].Shape = Slant(); r.Areas.Add(Sub("A", 1, 4, -15, -6)); }));
        Assert.NotNull(Err(r => { r.Areas[0].Shape = Slant(); r.Areas.Add(Sub("A", 6, 10, -20, -6)); }));   // corner sticks out over the slanted edge
    }

    [Fact]
    public void Shape_json_contract_is_an_array_of_x_z_bend()
    {
        var a = JsonSerializer.Deserialize<ZoneModelArea>("{\"x0\":0,\"x1\":1,\"z0\":0,\"z1\":1,\"shape\":[[0,0,0],[4,0,0.5],[4,4,0]]}", new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.Equal(3, a.Shape.Length);
        Assert.Equal(0.5, a.Shape[1][2]);
        Assert.Contains("\"shape\":[[0,0,0],[4,0,0.5],[4,4,0]]", JsonSerializer.Serialize(a, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
        Assert.DoesNotContain("shapeJson", JsonSerializer.Serialize(a, new JsonSerializerOptions(JsonSerializerDefaults.Web)), StringComparison.OrdinalIgnoreCase);
    }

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

    private static ZoneModelArea Sub(string name, double x0 = 1, double x1 = 5, double z0 = -19, double z1 = -6) => new() { Name = name, X0 = x0, X1 = x1, Z0 = z0, Z1 = z1 };

    [Fact]
    public void Sub_zone_name_is_trimmed_limited_and_unique_any_case()
    {
        var r = Req();
        r.Areas[0].Name = "  ";
        r.Areas.Add(Sub("  SUB   A "));
        Assert.Null(ZoneModelRules.Clean(r));
        Assert.Equal((null, "SUB A"), (r.Areas[0].Name, r.Areas[1].Name));
        Assert.Null(Err(q => q.Areas.Add(Sub(new string('x', 100)))));
        Assert.NotNull(Err(q => q.Areas.Add(Sub(new string('x', 101)))));
        Assert.Contains("sub a", Err(q => q.Areas.AddRange(new[] { Sub("SUB A"), Sub("sub a") })));
    }

    [Fact]
    public void Sub_zone_must_be_inside_one_unnamed_area()
    {
        Assert.Null(Err(r => r.Areas.Add(Sub("A", -0.05, 10.05, -20.05, -4.95))));   // 5 cm tolerance
        Assert.NotNull(Err(r => r.Areas.Add(Sub("A", -0.06))));
        Assert.NotNull(Err(r => r.Areas.Add(Sub("A", z1: -4.9))));
        Assert.NotNull(Err(r => r.Areas[0].Name = "A"));                              // no unnamed area around it
        Assert.NotNull(Err(r => r.Areas.AddRange(new[] { Sub("A", 8, 12), Sub("B", 8.5, 11) })));   // a sub zone is not a parent
        Assert.Null(Err(r => r.Areas.Insert(0, Sub("A"))));                           // order does not matter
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
        Assert.Contains("\"areas\":[{\"stationId\":null,\"x0\":1,\"x1\":2,\"z0\":3,\"z1\":4,\"name\":null}]", j);
        Assert.DoesNotContain("flowId", j);
        Assert.Matches("\"color\":\"#[0-9a-f]{6}\"", j);
        Assert.Contains("\"revision\":0", j);
    }
}
