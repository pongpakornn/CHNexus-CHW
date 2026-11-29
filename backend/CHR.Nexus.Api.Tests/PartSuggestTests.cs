using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class PartSuggestTests
{
    [Fact] public void Prefix_before_contains_then_dedupes_and_caps()
    {
        var rows = new[]
        {
            ("XAB", 1, 0, "PRODUCT CODE", "n"), ("AB1", 0, 5, "CUSTOMER", "c"), ("ab1", 0, 5, "CUSTOMER", "d"),
            ("-", 0, 0, "BIN", ""), ("", 0, 0, "BIN", ""), ("AB2", 0, 1, "PART NO", "p"),
        };
        var r = PartSuggest.Rank(rows, 10);
        Assert.Equal(new[] { "AB2", "AB1", "XAB" }, r.Select(x => x.Text));
        Assert.Single(PartSuggest.Rank(rows, 1));
    }

    [Fact] public void Like_escapes_wildcards() => Assert.Equal("a[%]b[_]c[[]", PartSuggest.Like("a%b_c["));
}
