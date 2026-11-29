using System.Text.Json;
using Nexus.Core;

namespace Nexus.Helpers;

// 3D part model files in "3D Part Model": <Part A>.<ext> + <Part A>.json call-outs (Part B / part code / id when Part A is empty).
// The name comes from the DB (never from the upload), cleaned by FileBase: no path chars, no "." / "..".
public static class PartModelFiles
{
    public const int MaxBytes = 50 * 1024 * 1024;
    public const int MaxSpecs = 40;
    // formats the web viewer (three.js) opens natively (นนท์ 2026-11-30: "รองรับหลายสกุล"); CAD (STEP / IGES) must be exported first
    public static readonly string[] Exts = { ".glb", ".gltf", ".stl", ".obj", ".fbx", ".ply", ".3mf", ".dae" };
    public static string ContentType(string path) => Path.GetExtension(path).ToLowerInvariant() switch
    {
        ".glb" => "model/gltf-binary",
        ".gltf" => "model/gltf+json",
        _ => "application/octet-stream",   // served as data only (nosniff is global)
    };

    /// <summary>file name base of a part: Part A, else Part B, else part code, else the id - invalid file-name chars become "-"</summary>
    public static string FileBase(int ptId, params string[] names)
    {
        foreach (var n in names)
        {
            string s = (n ?? "").Trim();
            foreach (char c in Path.GetInvalidFileNameChars()) s = s.Replace(c, '-');
            s = s.Trim('.', ' ');
            if (s.Length > 0) return s.Length > 100 ? s[..100] : s;
        }
        return ptId.ToString();
    }

    public static string Find(string name)
    {
        foreach (var ext in Exts)
        {
            string p = Path.Combine(Storage.PartModels, name + ext);
            if (File.Exists(p)) return p;
        }
        return null;
    }

    // null = valid, else Thai message. Checks extension, size and the file's own signature (a renamed file is rejected).
    public static string Validate(string ext, byte[] data)
    {
        if (!Exts.Contains(ext)) return "กรุณาเลือกไฟล์ 3D (" + string.Join(" / ", Exts) + ")";
        if (data == null || data.Length == 0) return "ไฟล์ว่างเปล่า";
        if (data.Length > MaxBytes) return "ไฟล์ใหญ่เกิน 50 MB";
        string bad = $"ไฟล์ {ext} ไม่ถูกต้อง";
        string head = System.Text.Encoding.ASCII.GetString(data, 0, Math.Min(data.Length, 512));
        switch (ext)
        {
            case ".stl":   // binary: 80-byte header + triangle count, 50 bytes each · ascii: "solid"
                if (data.Length >= 84 && 84L + 50L * BitConverter.ToUInt32(data, 80) == data.Length) return null;
                return head.TrimStart().StartsWith("solid", StringComparison.OrdinalIgnoreCase) && head.Contains("facet") ? null : bad;
            case ".ply":
                return head.StartsWith("ply") ? null : bad;
            case ".3mf":   // zip package
                return data.Length > 4 && data[0] == 'P' && data[1] == 'K' && data[2] == 3 && data[3] == 4 ? null : bad;
            case ".fbx":
                return head.StartsWith("Kaydara FBX Binary") || head.Contains("FBXHeaderExtension") ? null : bad;
            case ".dae":
                return head.Contains("<COLLADA", StringComparison.OrdinalIgnoreCase) ? null : bad;
            case ".obj":   // text with vertex lines, no binary bytes
                if (Array.IndexOf(data, (byte)0, 0, Math.Min(data.Length, 4096)) >= 0) return bad;
                var txt = System.Text.Encoding.UTF8.GetString(data, 0, Math.Min(data.Length, 65536));
                return txt.Contains("\nv ") || txt.StartsWith("v ") ? null : bad;
        }
        if (ext == ".glb")
        {
            if (data.Length < 20 || data[0] != 'g' || data[1] != 'l' || data[2] != 'T' || data[3] != 'F') return "ไฟล์ .glb ไม่ถูกต้อง";
            // first chunk = JSON (length at byte 12, type "JSON" at 16)
            int len = BitConverter.ToInt32(data, 12);
            if (len <= 0 || 20 + len > data.Length || data[16] != 'J' || data[17] != 'S' || data[18] != 'O' || data[19] != 'N') return "ไฟล์ .glb ไม่ถูกต้อง";
            return CheckJson(data.AsSpan(20, len).ToArray(), ".glb");
        }
        return CheckJson(data, ".gltf");
    }

    // glTF JSON must have "asset" and may not point at outside files / URLs (only embedded data: URIs):
    // the viewer loads one file in the user's browser, an outside uri would be fetched from there (security review 2026-11-30)
    private static string CheckJson(byte[] json, string ext)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("asset", out _)) return $"ไฟล์ {ext} ไม่ถูกต้อง";
            foreach (var key in new[] { "buffers", "images" })
                if (root.TryGetProperty(key, out var arr) && arr.ValueKind == JsonValueKind.Array)
                    foreach (var e in arr.EnumerateArray())
                        if (e.ValueKind == JsonValueKind.Object && e.TryGetProperty("uri", out var u) && !(u.GetString() ?? "").StartsWith("data:", StringComparison.OrdinalIgnoreCase))
                            return "ไฟล์ 3D อ้างอิงไฟล์ภายนอก กรุณา Export เป็น .glb ไฟล์เดียว (ฝังทุกอย่างไว้ในไฟล์)";
            return null;
        }
        catch (JsonException) { return $"ไฟล์ {ext} ไม่ถูกต้อง"; }
    }

    public static List<object> ReadSpecs(string name)
    {
        string p = Path.Combine(Storage.PartModels, name + ".json");
        var list = new List<object>();
        if (!File.Exists(p)) return list;
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllBytes(p));
            foreach (var e in doc.RootElement.EnumerateArray())
                list.Add(new { id = e.GetProperty("id").GetString(), label = e.GetProperty("label").GetString(),
                               x = e.GetProperty("x").GetDouble(), y = e.GetProperty("y").GetDouble(), z = e.GetProperty("z").GetDouble() });
        }
        catch (Exception) { list.Clear(); }   // corrupt sidecar = no call-outs
        return list;
    }

    // Returns the cleaned specs for storage; error = Thai message or null
    public static List<object> CleanSpecs(IEnumerable<(string Id, string Label, double X, double Y, double Z)> specs, out string error)
    {
        error = null;
        var list = (specs ?? Enumerable.Empty<(string, string, double, double, double)>()).ToList();
        var res = new List<object>();
        if (list.Count > MaxSpecs) { error = $"จุดสเปกมากสุด {MaxSpecs} จุด"; return res; }
        foreach (var s in list)
        {
            string label = (s.Label ?? "").Trim();
            if (label.Length is < 1 or > 80) { error = "ชื่อจุดสเปกต้องมี 1-80 ตัวอักษร"; return res; }
            if (!double.IsFinite(s.X) || !double.IsFinite(s.Y) || !double.IsFinite(s.Z)) { error = "ตำแหน่งจุดสเปกไม่ถูกต้อง"; return res; }
            string id = string.IsNullOrWhiteSpace(s.Id) || s.Id.Length > 40 ? Guid.NewGuid().ToString("N") : s.Id.Trim();
            res.Add(new { id, label, x = s.X, y = s.Y, z = s.Z });
        }
        return res;
    }
}
