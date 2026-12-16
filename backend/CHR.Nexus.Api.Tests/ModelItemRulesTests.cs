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
}
