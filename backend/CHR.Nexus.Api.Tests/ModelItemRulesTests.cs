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
        r.Items[0].W = 3; r.Items[0].D = 3; r.Items[0].LineW = 0.1; r.Items[0].Color = "";
        Assert.Null(ModelItemRules.Clean(r));
        Assert.Null(r.Items[0].W); Assert.Null(r.Items[0].D); Assert.Null(r.Items[0].LineW); Assert.Null(r.Items[0].Color);
    }

    // script 196: floor fill = W x D area, optional edge, WALKWAY colour on floor items only
    [Fact]
    public void Floor_fill_needs_size_and_colour_but_edge_is_optional()
    {
        Assert.Null(FloorErr(i => { i.FileName = ModelItemRules.FloorFill; i.LineW = null; i.Color = "WALKWAY"; }));
        Assert.Null(FloorErr(i => { i.FileName = ModelItemRules.FloorFill; i.LineW = 0.3; i.Color = "GREY"; }));
        Assert.NotNull(FloorErr(i => { i.FileName = ModelItemRules.FloorFill; i.D = null; }));
        Assert.NotNull(FloorErr(i => { i.FileName = ModelItemRules.FloorFill; i.W = 61; }));
        Assert.NotNull(FloorErr(i => { i.FileName = ModelItemRules.FloorFill; i.LineW = 0.01; }));
        Assert.NotNull(FloorErr(i => { i.FileName = ModelItemRules.FloorFill; i.Color = null; }));
        Assert.True(ModelItemRules.IsFloor(ModelItemRules.FloorFill));
    }

    [Fact]
    public void Walkway_colour_is_for_floor_items_only()
    {
        Assert.Null(FloorErr(i => i.Color = "WALKWAY"));
        Assert.NotNull(Err(i => i.Color = "WALKWAY"));
        Assert.True(ModelItemRules.NeedsWalkway(new ModelItemIn { Color = "WALKWAY" }));
        Assert.False(ModelItemRules.NeedsWalkway(new ModelItemIn { Color = "GREY" }));
    }

    // script 195: any item may be coloured, grouped, locked and labelled
    [Fact]
    public void Any_item_takes_a_known_colour_only()
    {
        Assert.Null(Err(i => i.Color = "BLACK"));
        Assert.Null(Err(i => i.Color = "GREY"));
        Assert.Null(FloorErr(i => i.Color = "GREY"));
        Assert.NotNull(Err(i => i.Color = "<script>"));
        Assert.NotNull(Err(i => i.Color = "black"));
        Assert.True(ModelItemRules.NeedsGroup(new ModelItemIn { Color = "BLACK" }));
        Assert.False(ModelItemRules.NeedsGroup(new ModelItemIn { Color = "YELLOW", Locked = false }));
        Assert.True(ModelItemRules.NeedsGroup(new ModelItemIn { Locked = true }));
        Assert.True(ModelItemRules.NeedsGroup(new ModelItemIn { GroupId = "" }));
    }

    [Fact]
    public void Missing_group_and_label_mean_keep_explicit_null_means_clear()
    {
        var web = new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web);
        var old = System.Text.Json.JsonSerializer.Deserialize<ModelItemIn>("""{"modelId":"A","x":1,"z":1,"rotY":0}""", web);
        Assert.False(old.GroupIdSent); Assert.False(old.LabelSent); Assert.False(old.ColorSent);
        Assert.Null(ModelItemRules.Clean(Req(old)));
        Assert.False(old.LabelSent); Assert.False(old.ColorSent);   // Clean does not mark them as sent
        var clear = System.Text.Json.JsonSerializer.Deserialize<ModelItemIn>("""{"modelId":"A","x":1,"z":1,"rotY":0,"groupId":null,"label":null,"color":""}""", web);
        Assert.True(clear.GroupIdSent); Assert.True(clear.LabelSent); Assert.True(clear.ColorSent);
        Assert.Null(ModelItemRules.Clean(Req(clear)));
        Assert.Null(clear.Color);
        var ungroup = System.Text.Json.JsonSerializer.Deserialize<ModelItemIn>("""{"modelId":"A","x":1,"z":1,"rotY":0,"groupId":""}""", web);
        Assert.Null(ModelItemRules.Clean(Req(ungroup)));
        Assert.Equal("", ungroup.GroupId);
    }

    [Fact]
    public void Group_and_label_are_checked()
    {
        Assert.Null(Err(i => i.GroupId = ""));
        Assert.Null(Err(i => i.GroupId = "G-1734_a.b"));
        Assert.NotNull(Err(i => i.GroupId = "a b"));
        Assert.NotNull(Err(i => i.GroupId = "<x>"));
        Assert.NotNull(Err(i => i.GroupId = new string('a', 41)));
        var r = Req(Added()); r.Items[0].Label = "  chr-cha  ";
        Assert.Null(ModelItemRules.Clean(r));
        Assert.Equal("CHR-CHA", r.Items[0].Label);
        r = Req(Added()); r.Items[0].Label = "   ";
        Assert.Null(ModelItemRules.Clean(r));
        Assert.Null(r.Items[0].Label);
        Assert.Null(Err(i => i.Label = "No.136"));
        Assert.NotNull(Err(i => i.Label = "<b>"));
        Assert.NotNull(Err(i => i.Label = "ลูกค้า"));
        Assert.NotNull(Err(i => i.Label = "-X"));
        Assert.NotNull(Err(i => i.Label = new string('A', 41)));
    }

    [Fact]
    public void Thumbnail_must_be_a_small_png()
    {
        // signature + IHDR chunk header + width 256 + height 256
        byte[] png = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 0, 0, 0, 1, 0 };
        Assert.True(ModelItemRules.IsPng(png));
        var huge = (byte[])png.Clone(); huge[17] = 0x40;   // width 16640 px
        Assert.False(ModelItemRules.IsPng(huge));
        Assert.False(ModelItemRules.IsPng(null));
        Assert.False(ModelItemRules.IsPng(png[..8]));
        Assert.False(ModelItemRules.IsPng(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0 }));   // JPEG
        Assert.False(ModelItemRules.IsPng(System.Text.Encoding.ASCII.GetBytes("<svg onload=x>")));
        var big = new byte[ModelItemRules.MaxThumbBytes + 1]; png.CopyTo(big, 0);
        Assert.False(ModelItemRules.IsPng(big));
        Assert.True(ModelItemRules.IsPng(big[..ModelItemRules.MaxThumbBytes]));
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

    // script 197: line style / scale / layer / structures
    private static string St(string file, Action<ModelItemIn> change)
    {
        var i = new ModelItemIn { ModelId = "FL-1", FileName = file, Name = "X", X = 1, Z = 1, RotY = 0, W = 5, D = 5, H = 3, Color = "GREY", LineW = file == ModelItemRules.FloorLine ? 0.1 : null };
        if (file == ModelItemRules.FloorLine) i.D = null;
        change(i); return ModelItemRules.Clean(Req(i));
    }

    [Fact]
    public void Line_style_layer_scale_rules()
    {
        string fl = ModelItemRules.FloorFill;
        Assert.Null(St(fl, i => { i.LineStyle = "HAZARD"; i.Layer = -5; i.Scale = 2; }));
        Assert.Null(St(fl, i => i.LineStyle = ""));
        Assert.NotNull(St(fl, i => i.LineStyle = "WAVY"));
        Assert.NotNull(St(fl, i => i.Layer = 51));
        Assert.NotNull(St(fl, i => i.Scale = 0.2));
        Assert.NotNull(St(fl, i => i.Scale = 4.1));
        Assert.NotNull(Err(i => i.LineStyle = "DASH"));   // not a floor item
        Assert.NotNull(Err(i => i.Layer = 1));
        Assert.Null(Err(i => i.Scale = 1.5));             // any item may scale
        var a = Added(); a.H = 3; Assert.Null(ModelItemRules.Clean(Req(a))); Assert.Null(a.H);   // H only on structures
        Assert.True(ModelItemRules.NeedsStructures(new ModelItemIn { Scale = 1 }));
        Assert.False(ModelItemRules.NeedsStructures(new ModelItemIn { Color = "GREY" }));
    }

    [Fact]
    public void Mezzanine_and_stairs_rules()
    {
        string mz = ModelItemRules.Mezzanine, st = ModelItemRules.Stairs;
        Assert.Null(St(mz, i => { i.W = 40; i.D = 1; i.H = 6; }));
        Assert.NotNull(St(mz, i => i.W = 41));
        Assert.NotNull(St(mz, i => i.D = 0.9));
        Assert.NotNull(St(mz, i => i.H = 1.4));
        Assert.NotNull(St(mz, i => i.H = null));
        Assert.NotNull(St(mz, i => i.Color = null));            // new item: colour required
        Assert.NotNull(St(mz, i => i.Color = "WALKWAY"));
        { var k = new ModelItemIn { ModelId = "FL-1", FileName = mz, Name = "X", X = 1, Z = 1, RotY = 0, W = 5, D = 5, H = 3, Revision = 2 }; Assert.Null(ModelItemRules.Clean(Req(k))); }   // an old item not sending Color keeps the saved one
        Assert.Null(St(st, i => { i.W = 0.6; i.D = 12; i.H = 0.5; i.Color = null; }));
        Assert.NotNull(St(st, i => i.W = 3.1));
        Assert.NotNull(St(st, i => i.D = 0.5));
        Assert.NotNull(St(st, i => i.H = 6.1));
        Assert.True(ModelItemRules.NeedsStructures(new ModelItemIn { FileName = st }));
        Assert.Null(St(ModelItemRules.FloorFill, i => i.ModelId = "FL-ZONE-A-1"));   // base floor ids are ordinary ids
    }

    [Fact]
    public void Script_197_fields_keep_when_absent()
    {
        var i = System.Text.Json.JsonSerializer.Deserialize<ModelItemIn>("{\"modelId\":\"A\"}", new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
        Assert.False(i.LineStyleSent || i.ScaleSent || i.LayerSent || i.HSent);
        i = System.Text.Json.JsonSerializer.Deserialize<ModelItemIn>("{\"modelId\":\"A\",\"scale\":null,\"layer\":null}", new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
        Assert.True(i.ScaleSent && i.LayerSent);
    }

    [Fact]
    public void Base_floor_items_may_be_hidden()
    {
        Assert.Null(St(ModelItemRules.FloorFill, i => { i.ModelId = "FL-ZONE-1"; i.Hidden = true; }));
        Assert.NotNull(St(ModelItemRules.FloorFill, i => { i.ModelId = "fl-zone-1"; i.Hidden = true; }));
        Assert.NotNull(St(ModelItemRules.FloorFill, i => { i.ModelId = "ADD-1"; i.Hidden = true; }));
        Assert.NotNull(St(ModelItemRules.Mezzanine, i => { i.ModelId = "FL-1"; i.Hidden = true; }));
    }
}
