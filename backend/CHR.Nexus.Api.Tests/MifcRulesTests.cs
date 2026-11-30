using System.Text.Json;
using Nexus.Helpers;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class MifcRulesTests
{
    [Fact]
    public void Flow_counts_nodes_and_edges()
    {
        Assert.Null(MifcRules.CheckFlow("{\"nodes\":[{},{},{}],\"edges\":[{}],\"meta\":{}}", out var c));
        Assert.Equal(3, c.NodeCount);
        Assert.Equal(1, c.EdgeCount);
    }

    [Theory]
    [InlineData("[]")]
    [InlineData("{\"nodes\":\"x\"}")]
    [InlineData("{}")]
    public void Valid_json_without_arrays_counts_zero(string json)
    {
        Assert.Null(MifcRules.CheckFlow(json, out var c));
        Assert.Equal(0, c.NodeCount);
        Assert.Equal(0, c.EdgeCount);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData("{nodes:[]}")]
    [InlineData("{\"nodes\":[],}")]
    public void Empty_or_invalid_flow_is_rejected(string json) => Assert.NotNull(MifcRules.CheckFlow(json, out _));

    [Fact]
    public void Flow_over_5_mb_is_rejected()
        => Assert.NotNull(MifcRules.CheckFlow("\"" + new string('a', MifcRules.MaxFlowJsonBytes) + "\"", out _));

    [Fact]
    public void Chart_type_is_normalized() => Assert.Equal("Future", MifcRules.Normalize(" future ", MifcRules.ChartTypes));

    [Fact]
    public void Unknown_chart_type_is_null() => Assert.Null(MifcRules.Normalize("Later", MifcRules.ChartTypes));

    [Fact]
    public void Empty_key_makes_a_custom_tool()
    {
        Assert.Null(MifcRules.CheckToolKey("  ", out _, out bool builtIn));
        Assert.False(builtIn);
    }

    [Fact]
    public void Built_in_key_is_lowercased_override()
    {
        Assert.Null(MifcRules.CheckToolKey(" Kanban-Box ", out string key, out bool builtIn));
        Assert.True(builtIn);
        Assert.Equal("kanban-box", key);
    }

    [Theory]
    [InlineData("custom-5")]
    [InlineData("../x")]
    [InlineData("a b")]
    [InlineData("-lead")]
    public void Bad_or_reserved_keys_are_rejected(string key) => Assert.NotNull(MifcRules.CheckToolKey(key, out _, out _));

    [Fact]
    public void Props_must_be_an_object()
    {
        Assert.Null(MifcRules.CheckProps(null, out string none));
        Assert.Null(none);
        Assert.Null(MifcRules.CheckProps(JsonDocument.Parse("{\"color\":\"#f00\"}").RootElement, out string json));
        Assert.Equal("{\"color\":\"#f00\"}", json);
        Assert.NotNull(MifcRules.CheckProps(JsonDocument.Parse("[1]").RootElement, out _));
    }

    [Fact]
    public void Image_type_comes_from_the_signature()
    {
        Assert.Equal(".png", MifcRules.ImageExt(new byte[] { 0x89, (byte)'P', (byte)'N', (byte)'G', 0x0D, 0x0A, 0x1A, 0x0A, 0 }));
        Assert.Equal(".jpg", MifcRules.ImageExt(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 }));
        Assert.Equal(".webp", MifcRules.ImageExt("RIFF\0\0\0\0WEBPVP8 "u8.ToArray()));
        Assert.Null(MifcRules.ImageExt("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"u8.ToArray()));
        Assert.Null(MifcRules.ImageExt("GIF89a"u8.ToArray()));
    }
}
