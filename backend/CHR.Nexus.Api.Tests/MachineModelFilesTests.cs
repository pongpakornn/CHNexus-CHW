using System.Text;
using Nexus.Helpers;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// 3D machine models: bounds / triangle count / refusals of MachineModelFiles.Read (GLBs built in memory)
public class MachineModelFilesTests
{
    private const string Cube = "{\"componentType\":5126,\"count\":24,\"type\":\"VEC3\",\"min\":[-1,-1,-1],\"max\":[1,1,1]}";

    private static byte[] Glb(string json)
    {
        var j = Encoding.UTF8.GetBytes(json); int pad = (4 - j.Length % 4) % 4;
        var body = j.Concat(Enumerable.Repeat((byte)' ', pad)).ToArray();
        return Encoding.ASCII.GetBytes("glTF").Concat(BitConverter.GetBytes(2)).Concat(BitConverter.GetBytes(20 + body.Length))
            .Concat(BitConverter.GetBytes(body.Length)).Concat(Encoding.ASCII.GetBytes("JSON")).Concat(body).ToArray();
    }

    private static string Doc(string nodes, string accessor = Cube, string extra = "", string mesh = "{\"primitives\":[{\"attributes\":{\"POSITION\":0},\"indices\":1}]}") =>
        "{\"asset\":{\"version\":\"2.0\"}," + extra + "\"scene\":0,\"scenes\":[{\"nodes\":[0]}],\"nodes\":" + nodes + ",\"meshes\":[" + mesh + "],"
        + "\"accessors\":[" + accessor + ",{\"componentType\":5123,\"count\":36,\"type\":\"SCALAR\"}]}";

    [Fact]
    public void Bounds_follow_parent_translation_rotation_and_scale()
    {
        // parent: scale 2, rotate 90 deg about Z (x -> y), translate (10,0,0); child mesh cube 2 m -> 4 m
        var nodes = "[{\"children\":[1],\"scale\":[2,2,2],\"rotation\":[0,0,0.70710678,0.70710678],\"translation\":[10,0,0]},{\"mesh\":0,\"translation\":[1,0,0]}]";
        var (b, tris, err) = MachineModelFiles.Read(Glb(Doc(nodes)));
        Assert.Null(err);
        Assert.Equal(12, tris);
        // cube x 0..2 (child +1) -> scale 2 -> x 0..4, y +-2 -> rot90Z (x,y -> -y,x): x -2..2, y 0..4 -> +10 x
        Assert.Equal(new[] { 8.0, 0.0, -2.0, 12.0, 4.0, 2.0 }, b.Select(v => Math.Round(v, 2)).ToArray());
    }

    [Fact]
    public void Matrix_node_is_column_major()
    {
        var (b, _, err) = MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0,\"matrix\":[1,0,0,0,0,1,0,0,0,0,1,0,5,6,7,1]}]")));
        Assert.Null(err);
        Assert.Equal(new[] { 4.0, 5.0, 6.0, 6.0, 7.0, 8.0 }, b);
    }

    [Fact]
    public void Triangles_without_indices_use_position_count()
    {
        var (_, tris, err) = MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0}]", mesh: "{\"primitives\":[{\"attributes\":{\"POSITION\":0}}]}")));
        Assert.Null(err);
        Assert.Equal(8, tris);
    }

    [Fact]
    public void Many_nodes_times_one_big_mesh_is_refused_quickly()
    {
        var prims = string.Join(",", Enumerable.Repeat("{\"attributes\":{\"POSITION\":0}}", 1000));
        var kids = string.Join(",", Enumerable.Range(1, 1000));
        var nodes = "[{\"children\":[" + kids + "]}," + string.Join(",", Enumerable.Repeat("{\"mesh\":0}", 1000)) + "]";
        var (b, _, err) = MachineModelFiles.Read(Glb(Doc(nodes, mesh: "{\"primitives\":[" + prims + "]}")));
        Assert.Null(b);
        Assert.Contains("มากเกินไป", err);
    }

    [Fact]
    public void Cyclic_nodes_do_not_overflow()
    {
        var (b, _, err) = MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0,\"children\":[1]},{\"children\":[0]}]")));
        Assert.Null(err);
        Assert.Equal(-1, b[0]);
    }

    [Fact]
    public void Missing_min_max_or_bad_index_is_refused()
    {
        Assert.NotNull(MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0}]", "{\"componentType\":5126,\"count\":24,\"type\":\"VEC3\"}"))).Error);
        Assert.NotNull(MachineModelFiles.Read(Glb(Doc("[{\"mesh\":3}]"))).Error);
        Assert.NotNull(MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0,\"children\":[9]}]"))).Error);
    }

    [Fact]
    public void Wrong_size_is_refused_with_the_measured_size()
    {
        var big = MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0,\"scale\":[100,100,100]}]"))).Error;
        Assert.Contains("200", big); Assert.Contains("เมตร", big);
        Assert.Contains("เมตร", MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0,\"scale\":[0.001,0.001,0.001]}]"))).Error);
    }

    [Fact]
    public void Compression_extensions_are_refused()
    {
        foreach (var x in new[] { "EXT_meshopt_compression", "KHR_mesh_quantization", "KHR_texture_basisu" })
            Assert.Contains(x, MachineModelFiles.Read(Glb(Doc("[{\"mesh\":0}]", extra: "\"extensionsRequired\":[\"" + x + "\"],"))).Error);
    }

    [Fact]
    public void Not_a_glb_is_refused()
    {
        Assert.NotNull(MachineModelFiles.Read(Encoding.ASCII.GetBytes("hello world, not a model at all")).Error);
        Assert.NotNull(MachineModelFiles.Read(Array.Empty<byte>()).Error);
        Assert.NotNull(MachineModelFiles.Read(Glb("{\"asset\":{},\"scenes\":[{\"nodes\":[0]}],\"nodes\":[{\"mesh\":\"x\"}]}")).Error);
    }
}
