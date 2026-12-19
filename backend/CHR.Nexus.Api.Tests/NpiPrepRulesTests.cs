using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// NPI prep symbols / accuracy NG (PLAN-npi R9)
public class NpiPrepRulesTests
{
    static readonly DateTime T = new(2026, 12, 18);

    [Theory]
    [InlineData("2026-12-01", "2026-12-30", "2026-12-17", null, 0, "COMPLETED")]   // ActualFinish wins even when late
    [InlineData(null, "2026-12-01", null, "PASS", 25, "COMPLETED")]                 // PASS wins
    [InlineData(null, "2026-12-17", null, null, 50, "DELAY")]                       // past PlanFinish
    [InlineData(null, "2026-12-18", null, null, 0, "AT_RISK")]                      // due today = not late yet
    [InlineData(null, "2026-12-25", null, null, 0, "AT_RISK")]                      // exactly 7 days
    [InlineData("2026-12-01", "2026-12-26", null, null, 0, "ON_TIME")]              // started by date, 8 days left
    [InlineData(null, "2027-02-01", null, null, 25, "ON_TIME")]                     // started by progress
    [InlineData("2027-01-01", "2027-02-01", null, null, 0, "NOT_STARTED")]
    [InlineData(null, null, null, null, 0, "NOT_STARTED")]
    public void Symbol(string ps, string pf, string af, string res, int prog, string expected)
    {
        static DateTime? D(string s) => s == null ? null : DateTime.Parse(s);
        Assert.Equal(expected, NpiPrepRules.Symbol(T, D(ps), D(pf), D(af), res, prog));
    }

    [Fact]
    public void WorstAndReady()
    {
        Assert.Equal("DELAY", NpiPrepRules.Worst(new[] { "COMPLETED", "DELAY", "AT_RISK" }));
        Assert.Equal("NOT_STARTED", NpiPrepRules.Worst(new[] { "COMPLETED", "NOT_STARTED", "ON_TIME" }));
        Assert.Equal("NOT_STARTED", NpiPrepRules.Worst(Array.Empty<string>()));
        Assert.True(NpiPrepRules.PartReady(new[] { "COMPLETED", "ON_TIME" }));
        Assert.False(NpiPrepRules.PartReady(new[] { "COMPLETED", "AT_RISK" }));
        Assert.False(NpiPrepRules.PartReady(Array.Empty<string>()));
    }

    [Fact]
    public void AccuracyNg()
    {
        Assert.Equal("PASS", NpiPrepRules.AccuracyResult(90, 90));
        Assert.Equal("NOT_PASS", NpiPrepRules.AccuracyResult(89.9m, 90));
        Assert.Null(NpiPrepRules.AccuracyResult(null, 90));
        // latest stage with a value decides: SKK failed but 1A passed -> not NG; 1A failed after SKK passed -> NG
        Assert.False(NpiPrepRules.IsNg(new[] { ("CV", 90m, (decimal?)95), ("SKK", 90m, (decimal?)50), ("1A", 90m, (decimal?)92), ("MPT", 90m, (decimal?)null) }));
        Assert.True(NpiPrepRules.IsNg(new[] { ("SKK", 90m, (decimal?)95), ("1A", 90m, (decimal?)50) }));
        Assert.False(NpiPrepRules.IsNg(new[] { ("CV", 90m, (decimal?)null) }));
    }
}
