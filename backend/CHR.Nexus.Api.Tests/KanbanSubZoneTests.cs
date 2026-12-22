using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// sub kanban SUB ZONE rule (script 204)
public class KanbanSubZoneTests
{
    private static readonly Func<string, string, bool> Sub = (z, n) => z == "P1" && n == "LINE A";

    [Fact] public void Blank_is_whole_zone() { Assert.Null(KanbanService.CleanSubZone("P1", "  ", Sub, out var c)); Assert.Null(c); }
    [Fact] public void Known_sub_zone_is_trimmed() { Assert.Null(KanbanService.CleanSubZone("P1", " LINE A ", Sub, out var c)); Assert.Equal("LINE A", c); }
    [Fact] public void Unknown_sub_zone_fails() => Assert.NotNull(KanbanService.CleanSubZone("P1", "NOPE", Sub, out _));
    [Fact] public void Sub_zone_of_other_zone_fails() => Assert.NotNull(KanbanService.CleanSubZone("P2", "LINE A", Sub, out _));
    [Fact] public void Sub_zone_without_zone_fails() => Assert.NotNull(KanbanService.CleanSubZone(null, "LINE A", Sub, out _));
    [Fact] public void Too_long_fails() => Assert.NotNull(KanbanService.CleanSubZone("P1", new string('x', 101), Sub, out _));
}
