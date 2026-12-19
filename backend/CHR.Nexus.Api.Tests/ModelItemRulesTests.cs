using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// MD LINE - MODEL (script 174): server-side rules of /api/master/model-items
public class ModelItemRulesTests
{
    private static ModelItemIn Added() => new() { ModelId = "ADD-1", FileName = "Press (1).glb", Name = " Press ", X = 10, Z = -5, RotY = 450 };
    private static ModelItemIn Moved() => new() { ModelId = "CNC-01", X = 1, Z = 2, RotY = 0, Revision = 3 };
    private static ModelItemsRequest Req(params ModelItemIn[] i) => new() { Items = i.ToList(), Removed = new() };
    private static string Err(Action<ModelItemIn> change) { var i = Added(); change(i); return ModelItemRules.Clean(Req(i)); }

    [Fact]
    public void Valid_items_are_normalized()
    {
        var r = Req(Added(), Moved());
        r.Items[1].Name = "ignored"; r.Items[1].RotY = -90;
        Assert.Null(ModelItemRules.Clean(r));
        Assert.Equal("Press", r.Items[0].Name);
        Assert.Equal(90, r.Items[0].RotY);
        Assert.Null(r.Items[1].Name);
        Assert.Equal(270, r.Items[1].RotY);
    }

    [Fact]
    public void Missing_lists_or_values_are_refused()
    {
        Assert.NotNull(ModelItemRules.Clean(null));
        Assert.NotNull(ModelItemRules.Clean(new ModelItemsRequest { Items = new(), Removed = null }));
        Assert.NotNull(ModelItemRules.Clean(new ModelItemsRequest { Items = null, Removed = new() }));
        Assert.NotNull(Err(i => i.X = null));
        Assert.NotNull(Err(i => i.Z = null));
        Assert.NotNull(Err(i => i.RotY = null));
        Assert.NotNull(Err(i => i.ModelId = ""));
        Assert.NotNull(Err(i => i.ModelId = new string('a', 81)));
        Assert.NotNull(Err(i => i.Revision = -1));
    }

    [Fact]
    public void Position_and_angle_must_be_finite_and_inside_the_plant()
    {
        Assert.NotNull(Err(i => i.X = double.NaN));
        Assert.NotNull(Err(i => i.Z = double.PositiveInfinity));
        Assert.NotNull(Err(i => i.RotY = double.NaN));
        Assert.NotNull(Err(i => i.X = -200.1));
        Assert.NotNull(Err(i => i.Z = 500.1));
        Assert.Null(Err(i => { i.X = -200; i.Z = 500; }));
    }

    [Fact]
    public void Height_is_optional_and_inside_the_building()
    {
        Assert.Null(Err(i => i.Y = null));
        Assert.Null(Err(i => i.Y = 0));
        Assert.Null(Err(i => i.Y = 20));
        Assert.NotNull(Err(i => i.Y = -0.1));
        Assert.NotNull(Err(i => i.Y = 20.1));
        Assert.NotNull(Err(i => i.Y = double.NaN));
    }

    [Theory]
    [InlineData("a/b.glb")] [InlineData("..\\x.glb")] [InlineData("a..b.glb")] [InlineData("x.png")] [InlineData("x.glb?y=1")] [InlineData(".glb")] [InlineData("")]
    public void Bad_file_names_are_refused(string f) => Assert.NotNull(Err(i => i.FileName = f));

    [Fact]
    public void Added_item_needs_a_name_and_cannot_be_hidden()
    {
        Assert.NotNull(Err(i => i.Name = "  "));
        Assert.NotNull(Err(i => i.Name = null));
        Assert.NotNull(Err(i => i.Name = new string('n', 101)));
        Assert.Null(Err(i => i.Name = new string('n', 100)));
        Assert.NotNull(Err(i => i.Hidden = true));
        var m = Moved(); m.Hidden = true;
        Assert.Null(ModelItemRules.Clean(Req(m)));
    }

    [Fact]
    public void Same_id_twice_or_too_many_entries_is_refused()
    {
        Assert.NotNull(ModelItemRules.Clean(Req(Added(), Added())));
        var r = Req(Moved()); r.Removed.Add(new() { ModelId = "cnc-01", Revision = 1 });
        Assert.NotNull(ModelItemRules.Clean(r));
        var big = new ModelItemsRequest { Items = Enumerable.Range(0, 1001).Select(n => new ModelItemIn { ModelId = "M" + n, X = 0, Z = 0, RotY = 0 }).ToList(), Removed = new() };
        Assert.NotNull(ModelItemRules.Clean(big));
        big.Items.RemoveAt(0);
        Assert.Null(ModelItemRules.Clean(big));
    }

    [Fact]
    public void Removed_needs_a_revision()
    {
        var r = Req(); r.Removed.Add(new() { ModelId = "ADD-1", Revision = 0 });
        Assert.NotNull(ModelItemRules.Clean(r));
        r.Removed[0].Revision = 2;
        Assert.Null(ModelItemRules.Clean(r));
    }

    // script 194: floor frames / lines + names of own tools
    private static ModelItemIn Frame() => new() { ModelId = "NEW-1", FileName = ModelItemRules.FloorFrame, Name = "FLOOR FRAME #1", X = 1, Z = 2, RotY = 0, W = 2.5, D = 4, LineW = 0.1, Color = "YELLOW" };
    private static string FloorErr(Action<ModelItemIn> change) { var i = Frame(); change(i); return ModelItemRules.Clean(Req(i)); }

    [Fact]
    public void Floor_items_need_a_size_and_a_known_colour()
    {
        Assert.Null(ModelItemRules.Clean(Req(Frame())));
        Assert.NotNull(FloorErr(i => i.W = null));
        Assert.NotNull(FloorErr(i => i.W = 61));
        Assert.NotNull(FloorErr(i => i.D = 0.1));
        Assert.NotNull(FloorErr(i => i.D = null));
        Assert.NotNull(FloorErr(i => i.LineW = 2));
        Assert.NotNull(FloorErr(i => i.LineW = double.NaN));
        Assert.NotNull(FloorErr(i => i.Color = "PINK"));
        Assert.NotNull(FloorErr(i => i.Color = null));
        Assert.Null(FloorErr(i => { i.FileName = ModelItemRules.FloorLine; i.D = null; i.Color = "HAZARD"; }));
        Assert.NotNull(FloorErr(i => i.FileName = ModelItemRules.FloorLine));   // a line has no depth
    }

    [Fact]
    public void Only_floor_items_keep_a_size()
    {
        var r = Req(Added());
        r.Items[0].W = 3; r.Items[0].D = 3; r.Items[0].LineW = 0.1; r.Items[0].Color = "<script>";
        Assert.Null(ModelItemRules.Clean(r));
        Assert.Null(r.Items[0].W); Assert.Null(r.Items[0].D); Assert.Null(r.Items[0].LineW); Assert.Null(r.Items[0].Color);
    }

    [Fact]
    public void Tool_names_are_upper_case_english_and_props_are_ids_of_the_plant()
    {
        Assert.Equal("PALLET CHR-B (200)", ModelItemRules.ToolName("  pallet   chr-b (200) "));
        Assert.Null(ModelItemRules.ToolName(""));
        Assert.Null(ModelItemRules.ToolName("พาเลท"));
        Assert.Null(ModelItemRules.ToolName("A<B>"));
        Assert.Null(ModelItemRules.ToolName("../X"));
        Assert.Null(ModelItemRules.ToolName(new string('A', 41)));
        Assert.Equal("พาเลท", ModelItemRules.ToolNameTh(" พาเลท "));
        Assert.Null(ModelItemRules.ToolNameTh(" "));
        Assert.Null(ModelItemRules.ToolNameTh("a\nb"));
        Assert.Null(ModelItemRules.ToolNameTh(new string('ก', 101)));
        Assert.True(ModelItemRules.IsProp("FX-WIP-ROLLER-A-1"));
        Assert.False(ModelItemRules.IsProp("PM-200-19"));
        Assert.False(ModelItemRules.IsProp("FX-../../x"));
        Assert.False(ModelItemRules.IsProp(null));
    }
}
