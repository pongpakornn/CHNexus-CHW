using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Nexus.Helpers;

// PC › MIFC pure rules (unit tested): flowJson check + counts (ported from CHR-MIFC FlowJsonAnalyzer), chart type / status, tool keys, tool images
public static class MifcRules
{
    public const int MaxFlowJsonBytes = 5 * 1024 * 1024;   // as the CHR-MIFC repo
    public const int MaxImageBytes = 2 * 1024 * 1024;
    public const int MaxPropsChars = 20_000;

    public static readonly string[] ChartTypes = { "Initial", "Before", "After", "Future" };
    public static readonly string[] Statuses = { "Draft", "Active" };
    public static readonly string[] ToolKinds = { "SYMBOL", "LINE" };

    /// <summary>canonical spelling (case-insensitive) or null when empty / unknown</summary>
    public static string Normalize(string value, string[] allowed)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var v = value.Trim();
        return allowed.FirstOrDefault(a => string.Equals(a, v, StringComparison.OrdinalIgnoreCase));
    }

    public readonly record struct FlowCounts(int NodeCount, int EdgeCount);

    private static readonly JsonDocumentOptions ParseOptions = new() { MaxDepth = 256, AllowTrailingCommas = false, CommentHandling = JsonCommentHandling.Disallow };

    /// <summary>null = valid (counts set), else Thai message: empty, over 5 MB or not JSON</summary>
    public static string CheckFlow(string json, out FlowCounts counts)
    {
        counts = default;
        if (string.IsNullOrWhiteSpace(json)) return "ไม่มีข้อมูล FLOW (flowJson)";
        if (Encoding.UTF8.GetByteCount(json) > MaxFlowJsonBytes) return "ข้อมูล FLOW ใหญ่เกิน 5 MB";
        try
        {
            using var doc = JsonDocument.Parse(json, ParseOptions);
            var root = doc.RootElement;
            if (root.ValueKind == JsonValueKind.Object) counts = new FlowCounts(Len(root, "nodes"), Len(root, "edges"));
            return null;
        }
        catch (JsonException) { return "ข้อมูล FLOW ไม่ใช่ JSON ที่ถูกต้อง"; }
    }

    private static int Len(JsonElement root, string name)
        => root.TryGetProperty(name, out var el) && el.ValueKind == JsonValueKind.Array ? el.GetArrayLength() : 0;

    private static readonly Regex KeyRx = new("^[a-z0-9][a-z0-9_-]{0,79}$", RegexOptions.CultureInvariant);

    /// <summary>
    /// key of a new tool row: empty = custom (server makes "custom-&lt;id&gt;"), else the built-in key it overrides.
    /// Returns null = ok, else Thai message. "custom-" is reserved for server keys.
    /// </summary>
    public static string CheckToolKey(string key, out string clean, out bool isBuiltIn)
    {
        clean = (key ?? "").Trim().ToLowerInvariant();
        isBuiltIn = clean.Length > 0;
        if (!isBuiltIn) return null;
        if (!KeyRx.IsMatch(clean)) return "KEY ต้องเป็น a-z 0-9 - _ ไม่เกิน 80 ตัวอักษร";
        if (clean.StartsWith("custom-")) return "KEY ที่ขึ้นต้นด้วย custom- ระบบสร้างให้เอง (เว้นว่างไว้เพื่อสร้างเครื่องมือใหม่)";
        return null;
    }

    /// <summary>props must be a JSON object (or null / empty); returns null = ok, else Thai message</summary>
    public static string CheckProps(JsonElement? props, out string json)
    {
        json = null;
        if (props is not { } p || p.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) return null;
        if (p.ValueKind != JsonValueKind.Object) return "PROPS ต้องเป็น JSON object";
        json = p.GetRawText();
        return json.Length > MaxPropsChars ? "PROPS ใหญ่เกินไป" : null;
    }

    /// <summary>image type from the file's own bytes (name / content-type of the upload are ignored): ".png" / ".jpg" / ".webp" or null</summary>
    public static string ImageExt(byte[] d)
    {
        if (d == null) return null;
        if (d.Length >= 8 && d[0] == 0x89 && d[1] == 'P' && d[2] == 'N' && d[3] == 'G' && d[4] == 0x0D && d[5] == 0x0A && d[6] == 0x1A && d[7] == 0x0A) return ".png";
        if (d.Length >= 3 && d[0] == 0xFF && d[1] == 0xD8 && d[2] == 0xFF) return ".jpg";
        if (d.Length >= 12 && d[0] == 'R' && d[1] == 'I' && d[2] == 'F' && d[3] == 'F' && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P') return ".webp";
        return null;
    }

    public static string ImageContentType(string file) => Path.GetExtension(file).ToLowerInvariant() switch
    {
        ".png" => "image/png",
        ".jpg" => "image/jpeg",
        ".webp" => "image/webp",
        _ => "application/octet-stream",
    };
}
