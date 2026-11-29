using System.Text.Json;
using Nexus.Core;

namespace Nexus.Helpers;

// 3D part model files (storage/models/<ptId>.glb|.gltf + <ptId>.json call-outs). Paths use only the numeric ptId.
public static class PartModelFiles
{
    public const int MaxBytes = 50 * 1024 * 1024;
    public const int MaxSpecs = 40;

    public static string Find(int ptId)
    {
        foreach (var ext in new[] { ".glb", ".gltf" })
        {
            string p = Path.Combine(Storage.PartModels, ptId + ext);
            if (File.Exists(p)) return p;
        }
        return null;
    }

    // null = valid, else Thai message. Checks extension, size, GLB magic "glTF" / .gltf JSON with "asset".
    public static string Validate(string ext, byte[] data)
    {
        if (ext is not (".glb" or ".gltf")) return "กรุณาเลือกไฟล์ 3D (.glb / .gltf)";
        if (data == null || data.Length == 0) return "ไฟล์ว่างเปล่า";
        if (data.Length > MaxBytes) return "ไฟล์ใหญ่เกิน 50 MB";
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

    public static List<object> ReadSpecs(int ptId)
    {
        string p = Path.Combine(Storage.PartModels, ptId + ".json");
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
