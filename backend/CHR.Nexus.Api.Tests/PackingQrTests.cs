using Nexus.Models;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// script 151: PRINT PACKING card QR (PackingQr) + Barcode Formats StorePacking / StorePackingB, next to the real StoreFG / StoreWIP settings
public class PackingQrTests
{
    private const string Fg = "|2A250-00017               0p37              26wo0106080062    zf02     00056    24.00          24.00       piece";
    private const string Wip = "|2B229-00003                                 26WO0111240001    ZK04     00027    60.00          60.00       Piece";

    private static BarcodeFormatModel Box(string name, int qtyPos, int minFields, string matchBy = "CODE") => new()
    {
        Name = name, DelimMode = "SPACES", Delimiter = " ", TrimChars = "|", CodePrefix = "DIGIT",
        MatchEnd = "piece", MatchBy = matchBy, CodePos = 1, QtyPos = qtyPos, MinFields = minFields,
    };

    // same values as database/nexus/151_Packing_Barcode_Format.sql
    private static BarcodeFormatModel Packing(bool byB = false) => new()
    {
        Name = byB ? "StorePackingB" : "StorePacking", DelimMode = "SPACES", Delimiter = " ", TrimChars = "|", CodePrefix = "CUT", CodeCut = 3,
        MatchStart = byB ? PackingQr.MarkB : PackingQr.MarkA, MatchBy = byB ? "PARTB" : "PARTA", CodePos = 1, QtyPos = 4, MinFields = 6,
    };

    private static BarcodeFormatModel[] All => new[] { Box("StoreFG", 6, 8), Packing(), Packing(true), Box("StoreWIP", 5, 7, "PARTB") };

    [Fact]
    public void Text_keeps_box_tag_columns()
    {
        Assert.Equal("PK:A250-00017             0P37              TOYOTA_MOTOR      24.00          24.00       piece",
            PackingQr.Text("A250-00017", "0P37", "TOYOTA MOTOR", "24"));
    }

    [Fact]
    public void Part_a_card_is_read_only_by_store_packing_with_part_a_and_pack_size()
    {
        string qr = PackingQr.Text("A250-00017", "0P37", "TOYOTA MOTOR", "24");
        var hits = All.Where(f => f.TryParse(qr, out _, out _)).Select(f => f.Name).ToList();
        Assert.Equal(new[] { "StorePacking" }, hits);
        Packing().TryParse(qr, out var codes, out var qty);
        Assert.Equal(new[] { "A250-00017" }, codes);
        Assert.Equal("PARTA", Packing().MatchField);
        Assert.Equal(24m, qty);
    }

    // STORE-WIP part (PART A "-") -> PART B card, read only by StorePackingB (looked up by PART B like StoreWIP)
    [Fact]
    public void Part_b_card_when_part_a_is_blank()
    {
        string qr = PackingQr.Text("-", "B229-00003", null, "");
        Assert.StartsWith("PB:B229-00003 ", qr);
        var hits = All.Where(f => f.TryParse(qr, out _, out _)).Select(f => f.Name).ToList();
        Assert.Equal(new[] { "StorePackingB" }, hits);
        Packing(true).TryParse(qr, out var codes, out var qty);
        Assert.Equal(new[] { "B229-00003" }, codes);
        Assert.Equal("PARTB", Packing(true).MatchField);
        Assert.Equal(1m, qty);   // no pack size = 1 (the format refuses 0)
    }

    [Fact]
    public void No_part_a_or_b_gives_no_qr() => Assert.Null(PackingQr.Text("-", " ", "X", "5"));

    // spaces / delimiters inside values never move the columns: always 6 fields
    [Fact]
    public void Values_with_spaces_keep_six_fields()
    {
        string qr = PackingQr.Text("A1", "B;2|x", "SIAM  TOYOTA, CO", "12.5");
        Assert.Equal(6, Packing().SplitFields(qr).Length);
        Assert.True(Packing().TryParse(qr, out var codes, out var qty));
        Assert.Equal("A1", codes[0]);
        Assert.Equal(12.5m, qty);
    }

    // existing labels resolve exactly as before: the new formats never read them
    [Fact]
    public void Store_fg_and_wip_labels_are_not_captured()
    {
        Assert.Equal(new[] { "StoreFG", "StoreWIP" }, All.Where(f => f.TryParse(Fg, out _, out _)).Select(f => f.Name));   // FG 8 fields also fits WIP 7, as before (MinFields decides)
        Assert.Equal(new[] { "StoreWIP" }, All.Where(f => f.TryParse(Wip, out _, out _)).Select(f => f.Name));
        Box("StoreFG", 6, 8).TryParse(Fg, out var fg, out var fq);
        Assert.Contains("A250-00017", fg); Assert.Equal(24m, fq);
    }

    // PART A with an inner space can never be found by the scanner -> use PART B, or no QR (skipped) when neither works
    [Fact]
    public void Part_code_with_space_falls_back_to_part_b_or_none()
    {
        Assert.StartsWith("PB:0P37 ", PackingQr.Text("A 250-1", "0P37", "X", "5"));
        Assert.Null(PackingQr.Text("A 250-1", "0P 37", "X", "5"));
    }
}
