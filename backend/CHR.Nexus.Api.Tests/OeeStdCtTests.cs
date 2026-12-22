using Nexus.Services;
using Xunit;

public class OeeStdCtTests
{
    private static readonly (string, string)[] Machines = { ("1-6", "Press 1 Prg 400-02"), ("1-3", "Press 1 Prg 200-31") };
    private static readonly DateTime Dec = new(2026, 12, 18, 9, 30, 0);

    private static OeeStdCt.Row R(string code, double ct, double col, string partB, string partA = "A-1", DateTime? from = null, DateTime? to = null) =>
        new("PRESS1", code, ct, col, from, to, new[] { partB }, new[] { partA });

    [Fact]
    public void Row_found_gives_our_ct_and_pcs_per_stroke()
    {
        var idx = OeeStdCt.Index(Machines, new[] { R("PROG 400-02", 1.5, 2, "K3421P02601") });
        Assert.Equal(new OeeStdCt.Std(1.5, 2), OeeStdCt.Pick(idx, "1-6", " k3421p02601 ", Dec));
    }

    [Fact]
    public void No_row_for_machine_or_part_falls_back()
    {
        var idx = OeeStdCt.Index(Machines, new[] { R("PROG 400-02", 1.5, 2, "K3421P02601") });
        Assert.Null(OeeStdCt.Pick(idx, "1-3", "K3421P02601", Dec));   // other machine
        Assert.Null(OeeStdCt.Pick(idx, "1-6", "OTHER", Dec));
        Assert.Null(OeeStdCt.Pick(idx, "1-6", null, Dec));
    }

    [Fact]
    public void Zero_ct_or_month_out_of_range_falls_back()
    {
        var idx = OeeStdCt.Index(Machines, new[] { R("PROG 400-02", 0, 2, "P0"), R("PROG 400-02", 3, 1, "P1", to: new DateTime(2026, 11, 1)) });
        Assert.Null(OeeStdCt.Pick(idx, "1-6", "P0", Dec));
        Assert.Null(OeeStdCt.Pick(idx, "1-6", "P1", Dec));
        Assert.Equal(3, OeeStdCt.Pick(idx, "1-6", "P1", new DateTime(2026, 11, 5))?.Ct);
    }

    [Fact]
    public void Part_b_beats_part_a()
    {
        var idx = OeeStdCt.Index(Machines, new[] { R("PROG 200-31", 3, 1, "17578-0E020-B-2"), R("PROG 200-31", 9, 1, "OTHER-B", partA: "17578-0E020-B-2") });
        Assert.Equal(3, OeeStdCt.Pick(idx, "1-3", "17578-0E020-B-2", Dec)?.Ct);
    }
}

public class OeeStdCtMoreTests
{
    private static readonly (string, string)[] Machines = { ("1-6", "Press 1 Prg 400-02"), ("2-3", "Press 2 Prg 150-12") };
    private static readonly DateTime Dec = new(2026, 12, 18);

    [Fact]
    public void Fraction_rounds_half_away_and_is_flagged()
    {
        Assert.Equal(3, OeeStdCt.Cav(2.5));   // banker's rounding would give 2
        Assert.Equal(1, OeeStdCt.Cav(0.4));
        var idx = OeeStdCt.Index(Machines, new[] { new OeeStdCt.Row("PRESS1", "PROG 400-02", 3, 2.5, null, null, new[] { "P" }, new[] { "A" }, ItemId: 7) });
        var s = OeeStdCt.Pick(idx, "1-6", "P", Dec);
        Assert.True(s.Fraction);
        Assert.Equal(3, s.Cav);
        Assert.Equal(7, s.ItemId);
    }

    [Fact]
    public void Untouched_default_and_pp_map_without_rows()
    {
        var idx = OeeStdCt.Index(Machines, new[] { new OeeStdCt.Row("PRESS1", "PROG 400-02", 3, 1, null, null, new[] { "P" }, new[] { "A" }, Untouched: true, MachineId: 7) },
            new[] { new OeeStdCt.PpRef("PRESS1", "PROG 400-02", 7), new OeeStdCt.PpRef("PRESS1", "PROG 200-19", 1) });
        Assert.True(OeeStdCt.Pick(idx, "1-6", "P", Dec).Untouched);
        Assert.Equal(new OeeStdCt.PpRef("PRESS1", "PROG 400-02", 7), idx.Pp["1-6"]);
        Assert.False(idx.Pp.ContainsKey("2-3"));   // no PP machine with 150-12
    }

    [Fact]
    public void Month_range_does_not_need_the_first_of_month()
    {
        var idx = OeeStdCt.Index(Machines, new[] { new OeeStdCt.Row("PRESS1", "PROG 400-02", 4, 1, new DateTime(2026, 12, 15), new DateTime(2026, 12, 15), new[] { "P" }, new[] { "A" }) });
        Assert.Equal(4, OeeStdCt.Pick(idx, "1-6", "P", new DateTime(2026, 12, 2))?.Ct);
        Assert.Null(OeeStdCt.Pick(idx, "1-6", "P", new DateTime(2027, 1, 2)));
    }

    [Fact]
    public void Part_no_resolves_to_the_code_the_products_form_takes()
    {
        var parts = OeeStdCt.PartIndex(new[]
        {
            ("K3421P02601", "A917-00018", "", "WP85-155R2"),     // PART A -> PartA
            ("17578-0E020-B-2", "", "B124-00076", "-"),         // PART B -> PartB
            ("17578-0E020-00", "A924-00083", "", "0O60"),
            ("17578-0E020-00", "A924-00091", "", "0P41"),       // same part no, two codes -> ambiguous
        });
        var idx = new OeeStdCt.Idx { Parts = parts };
        Assert.Equal("A917-00018", OeeStdCt.PartCode(idx, " k3421p02601"));
        Assert.Equal("B124-00076", OeeStdCt.PartCode(idx, "17578-0E020-B-2"));
        Assert.Null(OeeStdCt.PartCode(idx, "17578-0E020-00"));
        Assert.Null(OeeStdCt.PartCode(idx, "NOT-THERE"));
    }
}
