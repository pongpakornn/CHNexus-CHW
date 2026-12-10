using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// STORE-FG OUT scan -> every Kanban with the same PART A (script 129)
public class KanbanAccumRulesTests
{
    [Theory]
    [InlineData("A902-00036", "A902-00036", true)]
    [InlineData(" a902-00036 ", "A902-00036", true)]   // trim + any case
    [InlineData("A902-00036", "A902-00037", false)]
    [InlineData("", "", false)]                        // blank never matches
    [InlineData(null, null, false)]
    [InlineData("-", "-", false)]                      // "-" = no PART A (SUB parts)
    public void SamePartA(string kanban, string scanned, bool expected) => Assert.Equal(expected, KanbanAccumService.SamePartA(kanban, scanned));
}
