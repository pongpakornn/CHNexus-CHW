using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;

namespace Nexus.Helpers
{
    // 🖼 ที่เก็บรูปสินค้า
    //   ใหม่: \\192.168.10.56\ProgramCHR\2. Store Only\1. CIMS - Inventory Management\1. Image Stock\<STOCK CODE>\<STOCK CODE>-01.png
    //         ImageFileName เก็บเป็น "<STOCK CODE>\<STOCK CODE>-01.png"
    //   เดิม: ...\2. Store Only\StoreSteels\Image\<ชื่อไฟล์>  (ImageFileName ไม่มี "\" = รูปเก่า ยังเปิดได้เหมือนเดิม)
    public static class ImagePaths
    {
        // Web (CHR-Nexus): รูปอยู่ใน storage ของตัวเอง ไม่แตะ Share ของ Server จริง
        public static string StockRoot => Nexus.Core.Storage.StockImages;
        public static string LegacyRoot => Nexus.Core.Storage.LegacyImages;
        // ⏳ ชั่วคราว: รูปของโปรแกรมเดิม StorePC (คลังที่แสดงข้อมูลสดจาก StorePC - Nexus.vw_StorePcLive ส่งมาเป็น "STOREPC:<ไฟล์>")
        public static string StorePcRoot => Nexus.Core.Storage.StorePcImages;
        private const string StorePcPrefix = "STOREPC:";

        // ImageFileName -> path เต็ม (ไม่เช็กว่ามีไฟล์จริง)
        public static string Resolve(string imageFileName)
        {
            if (string.IsNullOrWhiteSpace(imageFileName)) return null;
            string f = imageFileName.Trim();
            if (f.StartsWith(StorePcPrefix, StringComparison.OrdinalIgnoreCase)) return Path.Combine(StorePcRoot, Nexus.Core.Storage.Norm(f.Substring(StorePcPrefix.Length).Trim()));
            if (Path.IsPathRooted(f)) return f;
            return f.Contains('\\') || f.Contains('/') ? Path.Combine(StockRoot, Nexus.Core.Storage.Norm(f)) : Path.Combine(LegacyRoot, f);
        }

        // ชื่อโฟลเดอร์ของคลัง (ตัดตัวอักษรที่ใช้ตั้งชื่อโฟลเดอร์ไม่ได้)
        public static string SafeCode(string stockCode)
        {
            string s = (stockCode ?? "STOCK").Trim();
            foreach (char c in Path.GetInvalidFileNameChars()) s = s.Replace(c, '-');
            s = s.Replace('\\', '-');   // Linux: '\' is not "invalid" but would break the stored form
            return s.Length == 0 ? "STOCK" : s;
        }

        // โฟลเดอร์ของคลัง - หายหรือยังไม่มีก็สร้างใหม่ / มีอยู่แล้วใช้ของเดิม
        public static string EnsureStockFolder(string stockCode)
        {
            string dir = Path.Combine(StockRoot, SafeCode(stockCode));
            if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
            return dir;
        }

        // ชื่อรูปถัดไปของคลัง: STORE-PC-01, STORE-PC-02 ... (เลขต่อจากเลขที่มากที่สุดในโฟลเดอร์)
        // สินค้าที่มีรูปในคลังนี้อยู่แล้ว -> ใช้เลขเดิม (รูปใหม่แทนที่รูปเก่า)
        public static string NextImageName(string stockCode, string currentImageFileName, string extension)
        {
            string code = SafeCode(stockCode);
            string dir = EnsureStockFolder(stockCode);
            extension = string.IsNullOrWhiteSpace(extension) ? ".png" : extension.ToLowerInvariant();

            var rx = new Regex("^" + Regex.Escape(code) + @"-(\d+)$", RegexOptions.IgnoreCase);
            if (!string.IsNullOrWhiteSpace(currentImageFileName))
            {
                string cur = Nexus.Core.Storage.Norm(currentImageFileName);
                string curDir = Path.GetDirectoryName(cur) ?? "";
                if (string.Equals(curDir, code, StringComparison.OrdinalIgnoreCase) && rx.IsMatch(Path.GetFileNameWithoutExtension(cur)))
                    return code + "\\" + Path.GetFileNameWithoutExtension(cur) + extension;   // stored form is always '\'
            }

            int max = Directory.EnumerateFiles(dir)
                .Select(p => rx.Match(Path.GetFileNameWithoutExtension(p)))
                .Where(m => m.Success)
                .Select(m => int.TryParse(m.Groups[1].Value, out int n) ? n : 0)
                .DefaultIfEmpty(0).Max();
            return $"{code}\\{code}-{(max + 1):00}{extension}";   // stored form is always '\'
        }
    }
}
