using CHR.Nexus.Api.Web;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// NPI uploads: Storage.NpiFiles\<ProjectID>\<guid>.<ext> (name never from the upload). DB keeps the original name + the short path.
//   EVIDENCE = any file except the chat blocked list · EXAM = PDF only · IMAGE = picture (signature checked) · MODEL = 3D (PartModelFiles.Validate, 50 MB)
public static class NpiFiles
{
    public const long MaxBytes = 25L * 1024 * 1024;
    static readonly HashSet<string> ImageExt = new(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp" };

    public static long MaxFor(string kind) => kind == "MODEL" ? PartModelFiles.MaxBytes : MaxBytes;

    static bool StartsWith(byte[] d, params byte[] sig) => d.Length >= sig.Length && sig.Select((b, i) => d[i] == b).All(x => x);
    static bool IsImage(string ext, byte[] d) => ext switch
    {
        ".png" => StartsWith(d, 0x89, 0x50, 0x4E, 0x47),
        ".jpg" or ".jpeg" => StartsWith(d, 0xFF, 0xD8, 0xFF),
        ".gif" => StartsWith(d, (byte)'G', (byte)'I', (byte)'F', (byte)'8'),
        ".bmp" => StartsWith(d, (byte)'B', (byte)'M'),
        ".webp" => d.Length > 12 && StartsWith(d, (byte)'R', (byte)'I', (byte)'F', (byte)'F') && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P',
        _ => false
    };

    /// <summary>null = ok, else a Thai message. ext = lower-case extension of the original name.</summary>
    public static string Validate(string kind, string ext, byte[] data)
    {
        if (data == null || data.Length == 0) return "ไฟล์ว่างเปล่า";
        if (!IsSafeExt(ext)) return "นามสกุลไฟล์ไม่ถูกต้อง (a-z / 0-9 ไม่เกิน 10 ตัว)";
        if (ChatFiles.Blocked.Contains(ext)) return $"ไม่อนุญาตให้อัปโหลดไฟล์ {ext}";
        if (kind != "MODEL" && data.Length > MaxBytes) return "ไฟล์ใหญ่เกิน 25 MB";
        return kind switch
        {
            "EVIDENCE" => null,
            "EXAM" => ext == ".pdf" && StartsWith(data, (byte)'%', (byte)'P', (byte)'D', (byte)'F', (byte)'-') ? null : "เอกสารผลตรวจ (EXAM) ต้องเป็นไฟล์ PDF",
            "IMAGE" => ImageExt.Contains(ext) && IsImage(ext, data) ? null : "รูปต้องเป็นไฟล์ JPG / PNG / GIF / WEBP / BMP",
            "MODEL" => PartModelFiles.Validate(ext, data),
            _ => "ชนิดไฟล์ไม่ถูกต้อง"
        };
    }

    /// <summary>writes the bytes (temp + move) and returns the short path "<projectId>\<guid><ext>"</summary>
    public static async Task<string> SaveAsync(int projectId, string ext, byte[] data)
    {
        string rel = Path.Combine(projectId.ToString(), Guid.NewGuid().ToString("N") + ext);
        string full = Path.Combine(Storage.NpiFiles, rel);
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        string tmp = full + ".tmp";
        await File.WriteAllBytesAsync(tmp, data);
        File.Move(tmp, full);
        return rel;
    }

    /// <summary>real path of a stored file, null when missing or outside the NPI folder</summary>
    public static string FullPath(string rel)
    {
        if (string.IsNullOrWhiteSpace(rel)) return null;
        string root = Path.GetFullPath(Storage.NpiFiles);
        string full = Path.GetFullPath(Path.Combine(root, rel));
        return full.StartsWith(root.TrimEnd('\\', '/') + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) && File.Exists(full) ? full : null;
    }

    static readonly System.Text.RegularExpressions.Regex ExtRx = new(@"^\.[a-z0-9]{1,10}$");
    public static bool IsSafeExt(string ext) => ext != null && ExtRx.IsMatch(ext);

    // served inline (as blob in the page) only when kind AND extension agree: IMAGE = picture, EXAM = pdf, MODEL = glb; null = download
    public static string InlineType(string kind, string name) => (kind, Path.GetExtension(name ?? "").ToLowerInvariant()) switch
    {
        ("IMAGE", ".jpg" or ".jpeg") => "image/jpeg",
        ("IMAGE", ".png") => "image/png",
        ("IMAGE", ".gif") => "image/gif",
        ("IMAGE", ".webp") => "image/webp",
        ("IMAGE", ".bmp") => "image/bmp",
        ("EXAM", ".pdf") => "application/pdf",
        ("MODEL", ".glb") => "model/gltf-binary",
        _ => null
    };
}
