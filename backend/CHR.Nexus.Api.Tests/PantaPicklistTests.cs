using System.Collections.Generic;
using Nexus.Models;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// script 147: PICKLIST PANTA card QR + Barcode Format "Picklist-Panta" (real settings)
public class PantaPicklistTests
{
    private static BarcodeFormatModel Fmt() => new()
    {
        FmtId = 11, Name = "Picklist-Panta", Delimiter = ";", DelimMode = "CHAR", CodePrefix = "NONE",
        CodePos = 1, QtyPos = 7, MinFields = 7, MatchBy = "NAME", NameFields = "2", CoilNoPos = 4, MotherCoilPos = 3,
    };

    private static Dictionary<string, string> Card(string coilNo) => new()
    {
        ["CODE"] = "CE02-1000-0056", ["NAME"] = "SCGA270C-45 1.000 X 1320.00 X COIL", ["MOTHER"] = "26355891501",
        ["COILNO"] = coilNo, ["DATE"] = "08/12/2026", ["COIL"] = "1", ["WEIGHT"] = "729",
    };

    [Fact]
    public void Default_layout_builds_text_in_order()
    {
        string qr = PantaQr.Text(Card("26355891501-010"), PantaQr.DefaultFields, null);
        Assert.Equal("CE02-1000-0056;SCGA270C-45 1.000 X 1320.00 X COIL;26355891501;26355891501-010;08/12/2026;1;729", qr);
    }

    [Fact]
    public void Separator_and_line_breaks_inside_values_become_spaces()
    {
        var v = Card("");
        v["NAME"] = "A|B\r\nC";
        Assert.Equal("CE02-1000-0056|A B  C", PantaQr.Text(v, new[] { "CODE", "NAME" }, "|"));
    }

    [Fact]
    public void Parse_keeps_code_and_drops_unknown_keys()
    {
        Assert.Equal(new[] { "CODE", "NAME", "WEIGHT" }, PantaQr.Parse(new[] { "name", "BOGUS", "WEIGHT", "NAME" }));
        Assert.Equal(PantaQr.DefaultFields, PantaQr.Parse(null));
    }

    [Fact]
    public void Card_is_read_by_the_format_name_and_weight()
    {
        string qr = PantaQr.Text(Card("26355891501-010"), PantaQr.DefaultFields, ";");
        var f = Fmt();
        Assert.True(f.TryParse(qr, out var codes, out var qty));
        Assert.Equal("SCGA270C-45 1.000 X 1320.00 X COIL", codes[0]);
        Assert.Single(codes);   // no ALT CODE: the STORE-PANTA code is never used to find the STORE-MAT part
        Assert.Equal(729m, qty);
        f.ReadCoil(qr, out var coilNo, out var mother);
        Assert.Equal("26355891501-010", coilNo);
        Assert.Equal("26355891501", mother);
    }

    [Fact]
    public void Master_only_card_reads_master_as_the_coil()
    {
        string qr = PantaQr.Text(Card(""), PantaQr.DefaultFields, ";");
        Fmt().ReadCoil(qr, out var coilNo, out var mother);
        Assert.Equal("26355891501", coilNo);
        Assert.Equal("26355891501", mother);
    }

    [Fact]
    public void Panta2_label_with_coil_number_is_unchanged()
    {
        var p2 = new BarcodeFormatModel { Delimiter = ";", CodePos = 7, AltCodePos = 1, QtyPos = 9, MinFields = 11, MatchBy = "NAME", NameFields = "6,7", CoilNoPos = 1, MotherCoilPos = 11 };
        p2.ReadCoil("DCAE9031B-006;CHR; 26071606; -; DCAE9031B-006;SGACE 45/45; 1.000 X 175.00 X COIL; 1; 613.00; 21/08/2026; DCAE9031B;", out var coilNo, out var mother);
        Assert.Equal("DCAE9031B-006", coilNo);
        Assert.Equal("DCAE9031B", mother);
    }
}
