using System.Collections.Concurrent;
using System.Globalization;
using System.Numerics;
using System.Text.Json;
using System.Text.RegularExpressions;
using Nexus.Core;

namespace Nexus.Helpers;

// 3D machine models in "3D Machine Model": MC_<MachineID>.glb + MC_<MachineID>.json { b:[minX,minY,minZ,maxX,maxY,maxZ], tris }.
// The id (not the code) names the file, so renaming a machine keeps its model. Files only, no DB.
public static class MachineModelFiles
{
    public sealed record Item(int Id, string Url, double[] B, int Tris);

    private static readonly string[] Unsupported = { "EXT_meshopt_compression", "KHR_mesh_quantization", "KHR_texture_basisu" };
    private static readonly Regex GlbName = new(@"^MC_(\d{1,9})\.glb$", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly ConcurrentDictionary<string, (long Ticks, double[] B, int Tris)> Cache = new(StringComparer.OrdinalIgnoreCase);

    public static string GlbPath(int id) => Path.Combine(Storage.MachineModels, $"MC_{id}.glb");
    public static string Url(int id, long ticks) => $"/api/master/machines/{id}/model/file?v={ticks}";

    /// <summary>validates the file and measures it (meters, glTF axes). error = Thai message or null. Never throws.</summary>
    public static (double[] B, int Tris, string Error) Read(byte[] data)
    {
        string bad = PartModelFiles.Validate(".glb", data);
        if (bad != null) return (null, 0, bad);
        const string broken = "ไฟล์ .glb ไม่ถูกต้อง (โครงสร้างโมเดลผิดปกติ)";
        try
        {
            int len = BitConverter.ToInt32(data, 12);
            using var doc = JsonDocument.Parse(data.AsMemory(20, len));
            var root = doc.RootElement;
            if (root.TryGetProperty("extensionsRequired", out var req) && req.ValueKind == JsonValueKind.Array)
                foreach (var e in req.EnumerateArray())
                    if (e.ValueKind == JsonValueKind.String && Unsupported.Contains(e.GetString()))
                        return (null, 0, $"ไฟล์ .glb ใช้การบีบอัดที่ยังไม่รองรับ ({e.GetString()}) กรุณา Export จาก Blender แบบปกติหรือแบบ Draco");

            var nodes = Arr(root, "nodes"); var meshes = Arr(root, "meshes"); var accessors = Arr(root, "accessors");
            var min = new Vector3(float.MaxValue); var max = new Vector3(float.MinValue);
            long tris = 0, drawn = 0; bool any = false;
            const string tooMany = "โมเดลมีชิ้นส่วนมากเกินไป กรุณารวมชิ้นส่วน (Join) ใน Blender แล้ว Export ใหม่";
            if (nodes.Length > 100_000) return (null, 0, tooMany);

            var start = new List<int>();
            var scenes = Arr(root, "scenes");
            if (scenes.Length > 0)
            {
                int si = root.TryGetProperty("scene", out var sp) && sp.TryGetInt32(out int sv) ? sv : 0;
                if (si < 0 || si >= scenes.Length) return (null, 0, broken);
                foreach (var n in Arr(scenes[si], "nodes")) { if (!n.TryGetInt32(out int ni)) return (null, 0, broken); start.Add(ni); }
            }
            else
            {
                var child = new HashSet<int>();
                foreach (var n in nodes) foreach (var c in Arr(n, "children")) if (c.TryGetInt32(out int ci)) child.Add(ci);
                for (int i = 0; i < nodes.Length; i++) if (!child.Contains(i)) start.Add(i);
            }

            var stack = new Stack<(int Node, Matrix4x4 Parent)>();
            foreach (int s in start) stack.Push((s, Matrix4x4.Identity));
            var seen = new HashSet<int>();   // a child cycle / shared node is walked once, never loops
            while (stack.Count > 0)
            {
                var (ni, parent) = stack.Pop();
                if (ni < 0 || ni >= nodes.Length) return (null, 0, broken);
                if (!seen.Add(ni)) continue;
                var node = nodes[ni];
                var world = Local(node) * parent;
                if (!Finite(world)) return (null, 0, broken);
                foreach (var c in Arr(node, "children")) { if (!c.TryGetInt32(out int ci)) return (null, 0, broken); stack.Push((ci, world)); }
                if (!node.TryGetProperty("mesh", out var mp)) continue;
                if (!mp.TryGetInt32(out int mi) || mi < 0 || mi >= meshes.Length) return (null, 0, broken);
                var prims = Arr(meshes[mi], "primitives");
                if ((drawn += prims.Length) > 100_000) return (null, 0, tooMany);   // many nodes x one big mesh would hold a CPU core for hours
                foreach (var prim in prims)
                {
                    if (!prim.TryGetProperty("attributes", out var at) || at.ValueKind != JsonValueKind.Object || !at.TryGetProperty("POSITION", out var pp) || !pp.TryGetInt32(out int pi)
                        || pi < 0 || pi >= accessors.Length) return (null, 0, broken);
                    var acc = accessors[pi];
                    if (!Vec3(acc, "min", out var lo) || !Vec3(acc, "max", out var hi)) return (null, 0, "ไฟล์ .glb ไม่มีขอบเขต (min / max) ของตำแหน่งจุด กรุณา Export ใหม่จาก Blender");
                    for (int k = 0; k < 8; k++)
                    {
                        var p = Vector3.Transform(new Vector3((k & 1) == 0 ? lo.X : hi.X, (k & 2) == 0 ? lo.Y : hi.Y, (k & 4) == 0 ? lo.Z : hi.Z), world);
                        min = Vector3.Min(min, p); max = Vector3.Max(max, p); any = true;
                    }
                    if (prim.TryGetProperty("mode", out var mo) && !(mo.TryGetInt32(out int m) && m == 4)) continue;
                    int count = acc.TryGetProperty("count", out var cp) && cp.TryGetInt32(out int cv) && cv > 0 ? cv : 0;
                    if (prim.TryGetProperty("indices", out var ip))
                    {
                        if (!ip.TryGetInt32(out int ii) || ii < 0 || ii >= accessors.Length) return (null, 0, broken);
                        count = accessors[ii].TryGetProperty("count", out var ic) && ic.TryGetInt32(out int icv) && icv > 0 ? icv : 0;
                    }
                    tris += count / 3;
                }
            }
            if (!any) return (null, 0, "ไม่พบรูปทรง 3D ในไฟล์ .glb");
            var b = new[] { min.X, min.Y, min.Z, max.X, max.Y, max.Z }.Select(v => Math.Round((double)v, 3)).ToArray();
            if (b.Any(v => !double.IsFinite(v))) return (null, 0, broken);
            double big = Math.Max(max.X - min.X, Math.Max(max.Y - min.Y, max.Z - min.Z));
            if (big < 0.05 || big > 60)
                return (null, 0, $"ขนาดโมเดลไม่เหมาะสม (ด้านที่ยาวที่สุด {big.ToString("0.###", CultureInfo.InvariantCulture)} ม.) ต้องอยู่ระหว่าง 0.05 - 60 ม. กรุณา Export หน่วยเป็นเมตร");
            return (b, (int)Math.Min(tris, int.MaxValue), null);
        }
        catch (Exception) { return (null, 0, broken); }   // hostile / odd JSON never escapes as an exception
    }

    private static JsonElement[] Arr(JsonElement e, string key) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(key, out var a) && a.ValueKind == JsonValueKind.Array ? a.EnumerateArray().ToArray() : Array.Empty<JsonElement>();

    private static bool Vec3(JsonElement e, string key, out Vector3 v)
    {
        v = default;
        if (!e.TryGetProperty(key, out var raw) || raw.ValueKind != JsonValueKind.Array || raw.GetArrayLength() != 3) return false;
        var a = Arr(e, key);
        if (a.Take(3).Any(x => x.ValueKind != JsonValueKind.Number)) return false;
        v = new Vector3((float)a[0].GetDouble(), (float)a[1].GetDouble(), (float)a[2].GetDouble());
        return float.IsFinite(v.X) && float.IsFinite(v.Y) && float.IsFinite(v.Z);
    }

    private static float[] Nums(JsonElement e, string key, int n)
    {
        var a = Arr(e, key);
        if (a.Length != n || a.Any(x => x.ValueKind != JsonValueKind.Number)) return null;
        return a.Select(x => (float)x.GetDouble()).ToArray();
    }

    // glTF matrices are column-major / column-vector; System.Numerics is row-vector, so the same 16 floats read in order are the right matrix here
    private static Matrix4x4 Local(JsonElement node)
    {
        var m = Nums(node, "matrix", 16);
        if (m != null) return new Matrix4x4(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], m[12], m[13], m[14], m[15]);
        var t = Nums(node, "translation", 3); var r = Nums(node, "rotation", 4); var s = Nums(node, "scale", 3);
        var q = r == null ? Quaternion.Identity : new Quaternion(r[0], r[1], r[2], r[3]);
        q = q.LengthSquared() > 1e-12f ? Quaternion.Normalize(q) : Quaternion.Identity;
        return Matrix4x4.CreateScale(s == null ? Vector3.One : new Vector3(s[0], s[1], s[2]))
             * Matrix4x4.CreateFromQuaternion(q)
             * Matrix4x4.CreateTranslation(t == null ? Vector3.Zero : new Vector3(t[0], t[1], t[2]));
    }

    private static bool Finite(Matrix4x4 m) =>
        new[] { m.M11, m.M12, m.M13, m.M14, m.M21, m.M22, m.M23, m.M24, m.M31, m.M32, m.M33, m.M34, m.M41, m.M42, m.M43, m.M44 }.All(float.IsFinite);

    /// <summary>validates and stores the model (sidecar first, then glb; temp + move so a reader never gets half a file). error = Thai message or null</summary>
    public static async Task<string> SaveAsync(int id, byte[] data)
    {
        var (b, tris, err) = Read(data);
        if (err != null) return err;
        Directory.CreateDirectory(Storage.MachineModels);
        string glb = GlbPath(id), json = Path.ChangeExtension(glb, ".json");
        string tj = json + "." + Guid.NewGuid().ToString("N") + ".tmp", tg = glb + "." + Guid.NewGuid().ToString("N") + ".tmp";
        await File.WriteAllTextAsync(tj, JsonSerializer.Serialize(new { b, tris }));
        await File.WriteAllBytesAsync(tg, data);
        lock (Cache)   // two uploads for one machine: the pair on disk always belongs together
        {
            File.Move(tj, json, overwrite: true);
            File.Move(tg, glb, overwrite: true);
        }
        return null;
    }

    // toolbox tools imported in MODEL LINE > LAYOUT (script 194): TL_<ToolID>.glb in the same folder (All() only lists MC_*), box / tris live in Master.ModelTools
    public const int MaxToolBytes = 25 * 1024 * 1024;
    public static string ToolPath(int id) => Path.Combine(Storage.MachineModels, $"TL_{id}.glb");
    /// <summary>data must have passed Read · temp + move so a reader never gets half a file</summary>
    public static async Task SaveToolAsync(int id, byte[] data)
    {
        Directory.CreateDirectory(Storage.MachineModels);
        string tmp = ToolPath(id) + "." + Guid.NewGuid().ToString("N") + ".tmp";
        await File.WriteAllBytesAsync(tmp, data);
        File.Move(tmp, ToolPath(id), overwrite: true);
    }

    // toolbox thumbnails (script 195 round): TL_<ToolID>.png beside the tool, data must have passed ModelItemRules.IsPng
    public static string ThumbPath(int id) => Path.Combine(Storage.MachineModels, $"TL_{id}.png");
    public static async Task SaveThumbAsync(int id, byte[] png)
    {
        Directory.CreateDirectory(Storage.MachineModels);
        string tmp = ThumbPath(id) + "." + Guid.NewGuid().ToString("N") + ".tmp";
        await File.WriteAllBytesAsync(tmp, png);
        File.Move(tmp, ThumbPath(id), overwrite: true);
    }

    public static void Delete(int id)
    {
        File.Delete(GlbPath(id));
        File.Delete(Path.ChangeExtension(GlbPath(id), ".json"));
    }

    /// <summary>every uploaded machine model (one directory scan; sidecars cached by glb write time). Missing folder = empty.</summary>
    public static List<Item> All()
    {
        var list = new List<Item>();
        if (!Directory.Exists(Storage.MachineModels)) return list;
        foreach (var f in new DirectoryInfo(Storage.MachineModels).EnumerateFiles("MC_*.glb"))
        {
            var m = GlbName.Match(f.Name);
            if (!m.Success) continue;
            long ticks = f.LastWriteTimeUtc.Ticks;
            if (!Cache.TryGetValue(f.Name, out var c) || c.Ticks != ticks)
            {
                c = (ticks, null, 0);
                try
                {
                    using var doc = JsonDocument.Parse(File.ReadAllBytes(Path.ChangeExtension(f.FullName, ".json")));
                    var b = doc.RootElement.GetProperty("b").EnumerateArray().Select(x => x.GetDouble()).ToArray();
                    if (b.Length == 6 && b.All(double.IsFinite)) c = (ticks, b, doc.RootElement.GetProperty("tris").GetInt32());
                }
                catch (Exception) { /* missing / corrupt sidecar: recompute below */ }
                if (c.B == null)
                {
                    try { var (b, t, err) = Read(File.ReadAllBytes(f.FullName)); if (err == null) c = (ticks, b, t); }
                    catch (Exception) { /* unreadable file: skipped, cached as failed until it changes */ }
                }
                Cache[f.Name] = c;
            }
            if (c.B != null) list.Add(new Item(int.Parse(m.Groups[1].Value), Url(int.Parse(m.Groups[1].Value), ticks), c.B, c.Tris));
        }
        return list;
    }
}
