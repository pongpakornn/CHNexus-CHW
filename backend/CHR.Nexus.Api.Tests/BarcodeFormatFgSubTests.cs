using Nexus.Models;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// script 109: STORE-FG label (8 fields) and STORE-SUB label (7 fields) with the real format settings
public class BarcodeFormatFgSubTests
{
    private const string Fg = "|2A250-00017               0p37              26wo0106080062    zf02     00056    24.00          24.00       piece";
    private const string Sub = "|2B229-00003                                 26WO0111240001    ZK04     00027    60.00          60.00       Piece";

    private static BarcodeFormatModel Fmt(string name, int qtyPos, int minFields) => new()
    {
        FmtId = qtyPos, Name = name, DelimMode = "SPACES", Delimiter = " ", TrimChars = "|", CodePrefix = "DIGIT",
        MatchEnd = "piece", MatchBy = "CODE", CodePos = 1, QtyPos = qtyPos, MinFields = minFields,
    };

    [Fact]
    public void Fg_label_reads_qty_from_field_6()
    {
        Assert.True(Fmt("StoreFG", 6, 8).TryParse(Fg, out var codes, out var qty));
        Assert.Equal(24m, qty);
        Assert.Contains("A250-00017", codes);   // DIGIT prefix rule: 2A250 -> A250 (PART A)
    }

    [Fact]
    public void Sub_label_is_refused_by_fg_format_and_read_by_sub_format()
    {
        Assert.False(Fmt("StoreFG", 6, 8).TryParse(Sub, out _, out _));
        Assert.True(Fmt("StoreSUB", 5, 7).TryParse(Sub, out var codes, out var qty));
        Assert.Equal(60m, qty);
        Assert.Contains("B229-00003", codes);
    }

    // script 110: real STORE-SUB label (lower case) -> PART B code b229-00004, qty 60, looked up by PART B
    [Fact]
    public void Sub_label_lower_case_reads_part_b_code()
    {
        const string label = "|2b229-00004                                 26wo0111240002    zk04     00002    60.00          60.00       pIECE";
        var sub = Fmt("StoreSUB", 5, 7); sub.MatchBy = "PARTB";
        Assert.Equal("PARTB", sub.MatchField);
        Assert.False(Fmt("StoreFG", 6, 8).TryParse(label, out _, out _));
        Assert.True(sub.TryParse(label, out var codes, out var qty));
        Assert.Equal(60m, qty);
        Assert.Contains(codes, c => string.Equals(c, "B229-00004", System.StringComparison.OrdinalIgnoreCase));
    }
}
