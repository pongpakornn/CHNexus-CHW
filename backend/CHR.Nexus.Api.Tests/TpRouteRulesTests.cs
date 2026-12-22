using Nexus.Helpers;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class TpRouteRulesTests
{
    private static List<TpStopIn> Stops(int n) => Enumerable.Range(0, n).Select(i => new TpStopIn { StopName = "S" + i, X = i, Z = 0 }).ToList();
    private static string Check(string name = "R", string v = "FORKLIFT", string col = "#2563eb", int? cy = 30, List<TpStopIn> s = null)
        => TpRouteRules.Check(name, v, col, cy, null, s ?? Stops(2));

    [Fact] public void Valid_route_passes() => Assert.Null(Check());
    [Theory] [InlineData("")] [InlineData("  ")] public void Blank_name_fails(string n) => Assert.NotNull(Check(name: n));
    [Fact] public void Name_over_100_fails() => Assert.NotNull(Check(name: new string('a', 101)));
    [Fact] public void Unknown_vehicle_fails() => Assert.NotNull(Check(v: "TRUCK"));
    [Theory] [InlineData("red")] [InlineData("#12345")] [InlineData("#gggggg")] public void Bad_colour_fails(string c) => Assert.NotNull(Check(col: c));
    [Theory] [InlineData(0)] [InlineData(481)] public void Cycle_out_of_range_fails(int cy) => Assert.NotNull(Check(cy: cy));
    [Fact] public void Null_cycle_ok() => Assert.Null(Check(cy: null));
    [Theory] [InlineData(1)] [InlineData(61)] public void Stop_count_out_of_range_fails(int n) => Assert.NotNull(Check(s: Stops(n)));
    [Fact] public void Sixty_stops_ok() => Assert.Null(Check(s: Stops(60)));
    [Fact] public void Stop_outside_site_fails() { var s = Stops(2); s[1].X = 401; Assert.NotNull(Check(s: s)); }
    [Fact] public void Stop_nan_fails() { var s = Stops(2); s[0].Z = double.NaN; Assert.NotNull(Check(s: s)); }
    [Fact] public void Stop_name_blank_or_long_fails() { var s = Stops(2); s[0].StopName = new string('a', 61); Assert.NotNull(Check(s: s)); s[0].StopName = " "; Assert.NotNull(Check(s: s)); }
    [Fact] public void Dwell_out_of_range_fails() { var s = Stops(2); s[0].DwellSec = 3601; Assert.NotNull(Check(s: s)); }
}
