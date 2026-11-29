using System.Text;
using Nexus.Helpers;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class PartModelFilesTests
{
    private static byte[] B(string s) => Encoding.ASCII.GetBytes(s);

    // minimal GLB: 12-byte header + JSON chunk (length, "JSON", json)
    private static byte[] Glb(string json)
    {
        var j = System.Text.Encoding.UTF8.GetBytes(json);
        var b = new List<byte>(System.Text.Encoding.ASCII.GetBytes("glTF"));
        b.AddRange(BitConverter.GetBytes(2)); b.AddRange(BitConverter.GetBytes(20 + j.Length));
        b.AddRange(BitConverter.GetBytes(j.Length)); b.AddRange(System.Text.Encoding.ASCII.GetBytes("JSON")); b.AddRange(j);
        return b.ToArray();
    }
    [Fact] public void Stl_binary_ok()
    {
        var d = new byte[84 + 50]; BitConverter.GetBytes(1u).CopyTo(d, 80);   // 1 triangle
        Assert.Null(PartModelFiles.Validate(".stl", d));
    }
    [Fact] public void Stl_ascii_ok() => Assert.Null(PartModelFiles.Validate(".stl", B("solid part\n facet normal 0 0 1\n endsolid")));
    [Fact] public void Obj_ok() => Assert.Null(PartModelFiles.Validate(".obj", B("# part\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n")));
    [Fact] public void Renamed_file_rejected() => Assert.NotNull(PartModelFiles.Validate(".fbx", B("just some text")));
    [Fact] public void FileBase_uses_part_a_then_b() { Assert.Equal("A12-3", PartModelFiles.FileBase(5, "A12/3", "B9")); Assert.Equal("B9", PartModelFiles.FileBase(5, " ", "B9")); Assert.Equal("5", PartModelFiles.FileBase(5, "..", null)); }
    [Fact] public void Glb_magic_ok() => Assert.Null(PartModelFiles.Validate(".glb", Glb("{\"asset\":{\"version\":\"2.0\"}}")));
    [Fact] public void Glb_external_uri_rejected() => Assert.NotNull(PartModelFiles.Validate(".glb", Glb("{\"asset\":{},\"buffers\":[{\"uri\":\"http://x/y.bin\"}]}")));
    [Fact] public void Gltf_external_uri_rejected() => Assert.NotNull(PartModelFiles.Validate(".gltf", B("{\"asset\":{},\"images\":[{\"uri\":\"tex.png\"}]}")));
    [Fact] public void Gltf_data_uri_ok() => Assert.Null(PartModelFiles.Validate(".gltf", B("{\"asset\":{},\"buffers\":[{\"uri\":\"data:application/octet-stream;base64,AAAA\"}]}")));
    [Fact] public void Glb_wrong_magic_rejected() => Assert.NotNull(PartModelFiles.Validate(".glb", B("PK\u0003\u0004 not a glb")));
    [Fact] public void Gltf_json_with_asset_ok() => Assert.Null(PartModelFiles.Validate(".gltf", B("{\"asset\":{\"version\":\"2.0\"}}")));
    [Fact] public void Gltf_without_asset_or_bad_json_rejected()
    {
        Assert.NotNull(PartModelFiles.Validate(".gltf", B("{\"x\":1}")));
        Assert.NotNull(PartModelFiles.Validate(".gltf", B("not json")));
    }
    [Fact] public void Bad_extension_empty_and_oversize_rejected()
    {
        Assert.NotNull(PartModelFiles.Validate(".obj", B("glTF....")));
        Assert.NotNull(PartModelFiles.Validate(".glb", Array.Empty<byte>()));
        Assert.NotNull(PartModelFiles.Validate(".glb", new byte[PartModelFiles.MaxBytes + 1]));
    }
    [Fact] public void Specs_validated()
    {
        PartModelFiles.CleanSpecs(new[] { ((string)null, " A ", 1.0, 2.0, 3.0) }, out string ok);
        Assert.Null(ok);
        PartModelFiles.CleanSpecs(new[] { ("1", "", 0.0, 0.0, 0.0) }, out string e1); Assert.NotNull(e1);
        PartModelFiles.CleanSpecs(new[] { ("1", "x", double.NaN, 0.0, 0.0) }, out string e2); Assert.NotNull(e2);
    }
}
