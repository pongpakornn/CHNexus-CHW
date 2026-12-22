using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// KANBAN FLOW SubZone / MapPoint rule (script 198)
public class KanbanFlowPlacesTests
{
    private static readonly Func<string, string, bool> Sub = (z, n) => z == "P1" && n == "LINE A";
    private static readonly Func<string, bool> Pt = p => p == "P1/STORE-WIP";
    private static string Check(params KStep[] s) => KanbanService.CleanFlowPlaces(s, Sub, Pt);

    [Fact] public void Old_steps_without_places_pass() => Assert.Null(Check(new KStep("P1", "M1"), new KStep("STORE", "STORE-FG")));
    [Fact] public void Known_sub_zone_and_point_pass() => Assert.Null(Check(new KStep("P1", "M1", "LINE A"), new KStep("STORE", "STORE-WIP", null, "P1/STORE-WIP")));
    [Fact] public void Unknown_sub_zone_fails_with_step_number() => Assert.Contains("จุดที่ 2", Check(new KStep("P1", "M1"), new KStep("P1", "M2", "NOPE")));
    [Fact] public void Sub_zone_of_other_zone_fails() => Assert.NotNull(Check(new KStep("P2", "M1", "LINE A")));
    [Fact] public void Sub_zone_on_store_step_fails() => Assert.NotNull(Check(new KStep("STORE", "STORE-WIP", "LINE A")));
    [Fact] public void Unknown_point_fails() => Assert.NotNull(Check(new KStep("P1", "M1", null, "P9/X")));
}
