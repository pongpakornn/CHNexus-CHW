using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Models;
using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;

namespace Nexus.Services
{
    public class ScanService
    {
        private readonly string _connectionString = GlobalConfig.ConnStr;

        // ขนาดคอลัมน์ Nexus.ScanTransactions.ReferenceNo (varchar 200) - บาร์โค้ด Panta ยาว ~115 ตัวอักษร ต้องเก็บได้ครบ
        private const int RefNoMaxLength = 200;

        // Thai reason of the last refused UpdateStockOut (balance too low / StorePC mismatch) · null = no known reason
        public string LastError { get; private set; }

        // a scan of a part that is hidden in that stock shows it again (same transaction) - HIDE still works afterwards
        //   main stock (or no stock) = Parts.MainHidden · other stock = PartStocks.IsShow · StoreLive / GetChangeToken checksum both columns
        private static void AutoShow(SqlConnection conn, SqlTransaction trans, StockModel stock, int ptId)
        {
            using var cmd = new SqlCommand(stock == null || stock.IsMain
                ? "UPDATE Nexus.Parts SET MainHidden = 0 WHERE PartID = @p AND MainHidden = 1"
                : "UPDATE Nexus.PartStocks SET IsShow = 1 WHERE StockID = @s AND PartID = @p AND ISNULL(IsShow, 0) = 0", conn, trans);
            cmd.Parameters.Add("@p", SqlDbType.Int).Value = ptId;
            cmd.Parameters.Add("@s", SqlDbType.Int).Value = stock?.StkId ?? 0;
            cmd.ExecuteNonQuery();
        }

        public ScanItemModel GetPartByScan(string barcode)
        {
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                using (SqlCommand cmd = new SqlCommand("Nexus.sp_GetPartByScan", conn))
                {
                    cmd.CommandType = CommandType.StoredProcedure;
                    cmd.Parameters.AddWithValue("@BarcodeInput", barcode.Trim());

                    conn.Open();
                    using (SqlDataReader rdr = cmd.ExecuteReader())
                    {
                        if (rdr.Read())
                        {
                            // schema ใหม่ตัด PartACode/PT_NO ออกจาก Nexus.Parts แล้ว - PartCode เป็นตัวระบุหลัก
                            // ตัวเดียว ใส่ PartACode = PartCode ไว้เพื่อความเข้ากันได้กับหน้าจอเดิมที่ยัง
                            // ผูก binding กับ PartACode อยู่
                            string code = rdr["PartCode"].ToString();
                            return new ScanItemModel
                            {
                                PartId = rdr["PartID"] != DBNull.Value ? Convert.ToInt32(rdr["PartID"]) : 0,
                                PartCode = code,
                                PartName = rdr["Description"].ToString(),
                                PartNo = string.Empty,
                                PartACode = code,
                                Qty = rdr["PackSize"] != DBNull.Value ? Convert.ToInt32(rdr["PackSize"]) : 1,
                                UpdateTime = DateTime.Now
                            };
                        }
                    }
                }
            }
            return null;
        }

        // 🔎 ค้นสินค้าจากป้าย Supplier ตามรูปแบบ: ค้นด้วยชื่อ (MATCH BY PRODUCT NAME) หรือรหัสทีละตัว
        // note = เหตุผลที่ไม่เจอ (เช่น ชื่อนี้ตรงกับสินค้าหลายรายการ) ไว้แจ้งผู้ใช้
        // preferStocks = คลังที่รับ: ชื่อตรงหลายรายการ -> เลือกสินค้าที่อยู่คลังนี้ก่อน
        public ScanItemModel FindPart(BarcodeFormatModel fmt, List<string> codes, out string note, ICollection<int> preferStocks = null)
        {
            note = null;
            if (codes == null || codes.Count == 0) return null;
            int start = 0;
            // ค้นด้วยช่องที่กำหนดเอง (เช่น PART NO): รหัสหลักก่อน แล้วรหัสสำรอง - ไม่ค้นช่องอื่น
            if (fmt?.MatchField is string field)
            {
                foreach (string c in codes)
                {
                    var byField = GetPartByField(field, c, out note, preferStocks);
                    if (byField != null) { note = null; return byField; }
                    if (note != null) return null;
                }
                return null;
            }
            if (fmt != null && fmt.MatchByName)
            {
                var byName = GetPartByName(codes[0], out note, preferStocks);
                if (byName != null) return byName;
                start = 1;   // ไม่เจอชื่อ -> ลองรหัสสำรอง (ALT CODE) ต่อ
            }
            for (int i = start; i < codes.Count; i++)
            {
                var part = GetPartByScan(codes[i]);
                if (part != null) { note = null; return part; }
            }
            return null;
        }

        // 🔎 รหัสจากป้าย -> สินค้าที่ช่องนั้นตรงกัน (ไม่สนตัวพิมพ์เล็ก/ใหญ่ / เว้นวรรคหัว-ท้าย)
        //   field = PCODE / PARTA / PARTB / PARTNO / MODEL / QRCODE / CF<n> (ช่องเพิ่มเอง - Nexus.PartFieldValues)
        //   เจอหลายรายการ -> เลือกตัวที่อยู่คลังที่รับ (preferStocks) / ยังซ้ำ = ไม่บันทึก (กันลงผิดสินค้า) + note แจ้งผู้ใช้
        public ScanItemModel GetPartByField(string field, string code, out string note, ICollection<int> preferStocks = null)
        {
            note = null;
            string key = (code ?? "").Trim();
            if (key.Length == 0) return null;

            string where;
            switch (field)
            {
                case "PCODE": where = "p.PartCode = @k"; break;
                case "PARTA": where = "LTRIM(RTRIM(p.PartA)) = @k"; break;
                case "PARTB": if (!Helpers.DbSchema.HasPartB) return null; where = "LTRIM(RTRIM(p.PartB)) = @k"; break;
                case "PARTNO": where = "LTRIM(RTRIM(p.PartNumber)) = @k"; break;
                case "MODEL": where = "LTRIM(RTRIM(p.Model)) = @k"; break;
                case "QRCODE": where = "LTRIM(RTRIM(p.QRCode)) = @k"; break;
                default:
                    int fid = CustomFields.IdOf(field);
                    if (fid <= 0 || !CustomFieldService.Ready) return null;
                    where = $"EXISTS (SELECT 1 FROM Nexus.PartFieldValues v WHERE v.FieldID = {fid} AND v.PartID = p.PartID AND LTRIM(RTRIM(v.Value)) = @k)";
                    break;
            }

            var rows = new List<NameRow>();
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand($@"SELECT p.PartID, p.PartCode, p.Description, p.PackSize,
                                                      InStocks = STUFF((SELECT ',' + CAST(ps.StockID AS VARCHAR(10)) FROM Nexus.PartStocks ps WHERE ps.PartID = p.PartID FOR XML PATH('')), 1, 1, ''),
                                                      ShownIn = STUFF((SELECT ',' + CAST(ps.StockID AS VARCHAR(10)) FROM Nexus.PartStocks ps WHERE ps.PartID = p.PartID AND ps.IsShow = 1 FOR XML PATH('')), 1, 1, ''),
                                                      InMain = CASE WHEN ISNULL(p.IsShowInMaster, 0) = 1 THEN 1 ELSE 0 END
                                               FROM Nexus.Parts p WITH (NOLOCK) WHERE p.IsActive = 1 AND {where}", conn))
            {
                cmd.Parameters.AddWithValue("@k", key);
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    while (r.Read())
                        rows.Add(new NameRow
                        {
                            Id = Convert.ToInt32(r["PartID"]), Code = r["PartCode"].ToString(), Name = r["Description"].ToString(),
                            Pack = r["PackSize"] == DBNull.Value ? 1 : Convert.ToInt32(r["PackSize"]),
                            Stocks = new HashSet<int>(r["InStocks"].ToString().Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(int.Parse)),
                            Shown = new HashSet<int>(r["ShownIn"].ToString().Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(int.Parse)),
                            InMain = Convert.ToInt32(r["InMain"]) == 1
                        });
            }
            if (rows.Count == 0) return null;

            var hit = rows.Count == 1 ? rows[0] : null;
            if (hit == null && preferStocks != null && preferStocks.Count > 0)
            {
                HashSet<int> mainIds = new HashSet<int>();
                using (var conn = new SqlConnection(_connectionString))
                using (var cmd = new SqlCommand("SELECT StockID FROM Nexus.Stocks WHERE IsMain = 1", conn))
                {
                    conn.Open();
                    using (var r = cmd.ExecuteReader()) while (r.Read()) mainIds.Add(r.GetInt32(0));
                }
                var mine = rows.Where(x => preferStocks.Any(s => x.Stocks.Contains(s) || (x.InMain && mainIds.Contains(s)))).ToList();
                if (mine.Count == 1) hit = mine[0];
                // still several in the receiving stock: the one SHOWN there wins (a hidden duplicate never does) · several shown = refuse as before
                else if (mine.Count > 1 && mine.Count(x => preferStocks.Any(x.Shown.Contains)) == 1) hit = mine.First(x => preferStocks.Any(x.Shown.Contains));
            }
            if (hit == null)
            {
                note = $"รหัส {key} ตรงกับสินค้าในระบบ {rows.Count} รายการ ({string.Join(", ", rows.Take(3).Select(x => x.Code))}{(rows.Count > 3 ? " ..." : "")}) กรุณาแก้ข้อมูลให้ไม่ซ้ำ";
                return null;
            }
            return new ScanItemModel { PartId = hit.Id, PartCode = hit.Code, PartName = hit.Name, PartNo = string.Empty, PartACode = hit.Code, Qty = hit.Pack, UpdateTime = DateTime.Now };
        }

        // ชื่อสินค้าจากป้าย -> สินค้าในระบบ (เทียบแบบ NormalizeName)
        //   1) ชื่อตรงกันทั้งหมด  2) ไม่มี -> ชื่อในระบบมีชื่อจากป้ายอยู่ข้างใน หรือกลับกัน
        //   ต้องเจอรายการเดียวเท่านั้น เจอหลายรายการ = ไม่บันทึก (กันลงผิดสินค้า)
        //   ใกล้เคียงที่สุด (ป้าย Panta: SPCC-SD + 1.000 X 22.00 X COIL):
        //   1) ชื่อเต็ม (เกรด + ขนาด) ตรงกัน  2) ชื่อในระบบมีชื่อเต็มอยู่ข้างใน  3) ขนาดตรงกัน (1X22XC) แล้วเกรดใกล้สุด
        //   แต่ละขั้นเจอหลายรายการ -> เลือกตัวที่อยู่คลังที่รับ (preferStocks) / ยังซ้ำ = ไม่บันทึก (กันลงผิดสินค้า)
        public ScanItemModel GetPartByName(string labelName, out string note, ICollection<int> preferStocks = null)
        {
            note = null;
            string key = BarcodeFormatModel.NormalizeName(labelName);
            if (key.Length == 0) return null;

            var rows = new List<NameRow>();
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"SELECT p.PartID, p.PartCode, p.Description, p.PackSize,
                                                     InStocks = STUFF((SELECT ',' + CAST(ps.StockID AS VARCHAR(10)) FROM Nexus.PartStocks ps WHERE ps.PartID = p.PartID FOR XML PATH('')), 1, 1, ''),
                                                     InMain = CASE WHEN ISNULL(p.IsShowInMaster, 0) = 1 THEN 1 ELSE 0 END
                                              FROM Nexus.Parts p WITH (NOLOCK) WHERE p.IsActive = 1 AND ISNULL(p.Description, '') <> ''", conn))
            {
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    while (r.Read())
                    {
                        string name = r["Description"].ToString();
                        var stocks = new HashSet<int>(r["InStocks"].ToString().Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(int.Parse));
                        rows.Add(new NameRow
                        {
                            Id = Convert.ToInt32(r["PartID"]), Code = r["PartCode"].ToString(), Name = name,
                            Pack = r["PackSize"] == DBNull.Value ? 1 : Convert.ToInt32(r["PackSize"]),
                            Norm = BarcodeFormatModel.NormalizeName(name), Stocks = stocks, InMain = Convert.ToInt32(r["InMain"]) == 1
                        });
                    }
            }
            HashSet<int> mainIds = null;
            if (preferStocks != null && preferStocks.Count > 0)
                using (var conn = new SqlConnection(_connectionString))
                using (var cmd = new SqlCommand("SELECT StockID FROM Nexus.Stocks WHERE IsMain = 1", conn))
                {
                    conn.Open();
                    mainIds = new HashSet<int>();
                    using (var r = cmd.ExecuteReader()) while (r.Read()) mainIds.Add(r.GetInt32(0));
                }
            bool InPrefer(NameRow x) => preferStocks != null && preferStocks.Any(s => x.Stocks.Contains(s) || (x.InMain && mainIds != null && mainIds.Contains(s)));

            // ขั้นที่เจอรายการเดียว (หรือเดียวในคลังที่รับ) = ใช้ / หลายรายการ = จำไว้แจ้งผู้ใช้แล้วลองขั้นถัดไป
            List<NameRow> ambiguous = null;
            NameRow Pick(List<NameRow> hits)
            {
                if (hits.Count == 1) return hits[0];
                if (hits.Count == 0) return null;
                var mine = hits.Where(InPrefer).ToList();
                if (mine.Count == 1) return mine[0];
                if (ambiguous == null) ambiguous = mine.Count > 1 ? mine : hits;
                return null;
            }

            var hit = Pick(rows.Where(x => x.Norm == key).ToList());
            if (hit == null && key.Length >= 4)
                hit = Pick(rows.Where(x => x.Norm.Length >= 4 && (ContainsWhole(x.Norm, key) || ContainsWhole(key, x.Norm))).ToList());

            // ขนาดเหล็กบนป้าย (หนา X กว้าง X ยาว/COIL) ตรงกัน -> เกรดที่เหมือนกันมากสุด
            string size = SizeKey(labelName);
            if (hit == null && size != null)
            {
                var bySize = rows.Where(x => ContainsWhole(x.Norm, size)).ToList();
                string grade = key.Replace(size, "");
                if (bySize.Count > 1 && grade.Length > 0)
                {
                    int best = bySize.Max(x => CommonPrefix(x.Norm.Replace(size, ""), grade));
                    if (best > 0) bySize = bySize.Where(x => CommonPrefix(x.Norm.Replace(size, ""), grade) == best).ToList();
                }
                hit = Pick(bySize);
            }

            if (hit != null)
                return new ScanItemModel { PartId = hit.Id, PartCode = hit.Code, PartName = hit.Name, PartNo = string.Empty, PartACode = hit.Code, Qty = hit.Pack, UpdateTime = DateTime.Now };
            if (ambiguous != null)
                note = $"ชื่อสินค้าบนป้ายตรงกับสินค้าในระบบ {ambiguous.Count} รายการ ({string.Join(", ", ambiguous.Take(3).Select(x => x.Code))}{(ambiguous.Count > 3 ? " ..." : "")}) กรุณาแก้ชื่อสินค้าให้ไม่ซ้ำ";
            return null;
        }

        private class NameRow
        {
            public int Id; public string Code; public string Name; public int Pack; public string Norm;
            public HashSet<int> Stocks; public HashSet<int> Shown = new(); public bool InMain;
        }

        // ขนาดเหล็ก "1.000 X 175.00 X COIL" / "2.800 X 1285.00 X 810" -> 1X175XC / 2.8X1285X810 (null = ป้ายไม่มีขนาด)
        internal static string SizeKey(string name)
        {
            var m = System.Text.RegularExpressions.Regex.Match(name ?? "", @"\d+(?:\.\d+)?\s*[Xx]\s*\d+(?:\.\d+)?\s*[Xx]\s*(?:COIL|C|\d+(?:\.\d+)?)\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            return m.Success ? BarcodeFormatModel.NormalizeName(m.Value) : null;
        }

        // มี part อยู่ใน s โดยตัวเลขไม่ติดกัน (1X175XC ไม่นับว่าอยู่ใน 11X175XC / 1X175XC0)
        internal static bool ContainsWhole(string s, string part)
        {
            if (string.IsNullOrEmpty(part)) return false;
            for (int i = s.IndexOf(part, StringComparison.Ordinal); i >= 0; i = s.IndexOf(part, i + 1, StringComparison.Ordinal))
            {
                bool okL = i == 0 || !(char.IsDigit(s[i - 1]) || s[i - 1] == '.') || !(char.IsDigit(part[0]) || part[0] == '.');
                int e = i + part.Length;
                bool okR = e == s.Length || !(char.IsDigit(s[e]) || s[e] == '.') || !(char.IsDigit(part[part.Length - 1]) || part[part.Length - 1] == '.');
                if (okL && okR) return true;
            }
            return false;
        }

        private static int CommonPrefix(string a, string b)
        {
            int n = 0;
            while (n < a.Length && n < b.Length && a[n] == b[n]) n++;
            return n;
        }

        // stock = null -> ทุกคลัง (พฤติกรรมเดิม), ระบุคลัง -> เฉพาะรายการของคลังนั้น
        // (แถวเก่าก่อนมีระบบหลายคลังมี StockID = NULL นับเป็นของ Stock-CHR)
        // 🏷️ ค่าที่แสดงแทนรหัสของแต่ละคลัง: ค่าของผู้ใช้ (Nexus.UserScanDisplays) > ค่าของคลัง (Nexus.Stocks.ScanDisplayField)
        //    userId = null -> ค่าของคลังอย่างเดียว / ยังไม่ตั้ง = ไม่มีในรายการ (แสดง PRODUCT CODE)
        public Dictionary<int, string> GetScanDisplayMap(string userId = null)
        {
            var map = new Dictionary<int, string>();
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var cmd = new SqlCommand("SELECT StockID, ScanDisplayField FROM Nexus.Stocks WHERE ISNULL(ScanDisplayField, '') <> ''", conn))
                using (var r = cmd.ExecuteReader()) while (r.Read()) map[r.GetInt32(0)] = r.GetString(1);
                if (!string.IsNullOrWhiteSpace(userId) && Helpers.DbSchema.HasUserScanDisplays)
                    using (var cmd = new SqlCommand("SELECT StockID, DisplayField FROM Nexus.UserScanDisplays WHERE UserID = @u", conn))
                    {
                        cmd.Parameters.AddWithValue("@u", userId);
                        using (var r = cmd.ExecuteReader()) while (r.Read()) map[r.GetInt32(0)] = r.GetString(1);
                    }
            }
            // stock table shows the PART A / B column (Store setting) -> the scanner shows "A / B" too, unless a user / stock picked another field
            foreach (var st in new Nexus.Services.StockService().GetStocks().Where(x => x.HasColumn("PARTAB")))
                if (!map.TryGetValue(st.StkId, out var cur) || cur == "PartA" || cur == "PartB") map[st.StkId] = Helpers.ScanDisplay.PartAB;
            // PRODUCT CODE (ค่าเริ่มต้น) ที่ผู้ใช้เลือกเอง = แสดงรหัสปกติ
            foreach (var k in map.Where(kv => kv.Value == Helpers.ScanDisplay.Default).Select(kv => kv.Key).ToList()) map.Remove(k);
            return map;
        }

        // บันทึก DISPLAY ของผู้ใช้คนนั้น (ไม่กระทบผู้ใช้อื่น) / ฐานยังไม่รัน Update_20261013.sql -> บันทึกที่คลังแบบเดิม
        public void SaveScanDisplayMap(Dictionary<int, string> map, string userId)
        {
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var tr = conn.BeginTransaction())
                {
                    if (!string.IsNullOrWhiteSpace(userId) && Helpers.DbSchema.HasUserScanDisplays)
                    {
                        foreach (var kv in map)
                            using (var cmd = new SqlCommand(@"IF EXISTS (SELECT 1 FROM Nexus.UserScanDisplays WHERE UserID = @u AND StockID = @s)
                                                                  UPDATE Nexus.UserScanDisplays SET DisplayField = @v, UpdatedDate = GETDATE() WHERE UserID = @u AND StockID = @s
                                                              ELSE
                                                                  INSERT INTO Nexus.UserScanDisplays (UserID, StockID, DisplayField) VALUES (@u, @s, @v)", conn, tr))
                            {
                                cmd.Parameters.AddWithValue("@u", userId);
                                cmd.Parameters.AddWithValue("@s", kv.Key);
                                cmd.Parameters.AddWithValue("@v", string.IsNullOrWhiteSpace(kv.Value) ? Helpers.ScanDisplay.Default : kv.Value);
                                cmd.ExecuteNonQuery();
                            }
                        tr.Commit();
                        return;
                    }
                    foreach (var kv in map)
                        using (var cmd = new SqlCommand("UPDATE Nexus.Stocks SET ScanDisplayField = @v, UpdatedBy = @u, UpdatedDate = GETDATE() WHERE StockID = @s", conn, tr))
                        {
                            cmd.Parameters.AddWithValue("@v", string.IsNullOrWhiteSpace(kv.Value) || kv.Value == Helpers.ScanDisplay.Default ? (object)DBNull.Value : kv.Value);
                            cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@s", kv.Key);
                            cmd.ExecuteNonQuery();
                        }
                    tr.Commit();
                    StockService.InvalidateStocks();
                }
            }
        }

        // ข้อมูลสินค้าสำหรับเลือกค่าที่แสดง (หลังสแกน 1 รายการ)
        public (string PartA, string PartNumber, string Model, string PartB) GetPartDisplayInfo(int ptId)
        {
            string b = Nexus.Helpers.DbSchema.HasPartB ? "ISNULL(PartB, '')" : "''";
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand($"SELECT ISNULL(PartA, ''), ISNULL(PartNumber, ''), ISNULL(Model, ''), {b} FROM Nexus.Parts WHERE PartID = @p", conn))
            {
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    return r.Read() ? (r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3)) : ("", "", "", "");
            }
        }

        // 📜 รายการสแกน + รายการที่ถูกตัดจากคลังต้นทางตอนสแกนรับเข้าคลังอื่น (เช่น รับเข้า STOCK-MAT -> ตัด Master Coil STOCK-PANTA)
        //    แถวตัดคลังต้นทาง = OUT ของคลังต้นทาง (StockID = คลังต้นทาง, สินค้าต้นทาง, จำนวนที่ตัด, คนสแกน, ป้ายเดิม)
        //    ยกเลิกรายการสแกนรับเข้า (ADJUST SCAN) = แถวตัดคลังต้นทางยกเลิกตามไปด้วย / TransactionID ติดลบ = แถวตัด (ไม่ใช่รายการสแกนจริง)
        //    ReferenceNo = บาร์โค้ดเดิมของป้าย (ไม่เติมข้อความ) เพื่อให้ DISPLAY ของคลังต้นทาง (เช่น Panta-2 #1 = Coil ลูก) อ่านช่องได้ถูก
        //    ฐานที่ยังไม่รัน Update_20261010c.sql (ไม่มี StockTransfers.ScanTransactionID) = รายการสแกนอย่างเดียว
        public static string ScanRowsSource => Nexus.Helpers.DbSchema.HasTransferScanTx ? @"(
                SELECT t.TransactionID, t.TransactionDate, t.StockID, t.TransactionType, t.PartID, t.PartACode, t.Quantity,
                       t.UserID, t.ReferenceNo, t.IsCancelled, t.BoxChange" + WhoCols("t") + @"
                FROM Nexus.ScanTransactions t
                UNION ALL
                SELECT -st.TransferID, st.TransferDate, st.FromStockID, 'OUT', ISNULL(st.SourcePartID, st.PartID), sc.PartACode, st.Quantity,
                       sc.UserID, sc.ReferenceNo, sc.IsCancelled, CAST(NULL AS int)" + WhoCols("sc") + @"
                FROM Nexus.StockTransfers st
                JOIN Nexus.ScanTransactions sc ON sc.TransactionID = st.ScanTransactionID
                WHERE st.TransferMode = 'SCAN')" : "Nexus.ScanTransactions";

        // EmployeeID / Department ของแถวสแกน (ฐานยังไม่รัน Update_20261020b.sql = ค่าว่าง)
        private static string WhoCols(string a) => (Nexus.Helpers.DbSchema.HasScanWho
            ? $", {a}.EmployeeID, {a}.Department" : ", CAST(NULL AS nvarchar(30)) AS EmployeeID, CAST(NULL AS nvarchar(100)) AS Department")
            + (Nexus.Helpers.DbSchema.HasLayout ? $", {a}.Layout" : ", CAST(NULL AS nvarchar(120)) AS Layout");

        public List<ScanItemModel> GetTodayTransactions(StockModel stock = null)
        {
            var list = new List<ScanItemModel>();
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                // schema ใหม่: Nexus.Parts ไม่มี PT_NO แล้ว - ตัดออกจาก SELECT (Nexus.ScanTransactions.PartACode เป็นคอลัมน์
                // ของตัวเองในตาราง log ไม่เกี่ยวกับ Nexus.Parts.PartACode ที่ถูกลบ เลยยังอ่านได้ตามเดิม)
                string sql = @"SELECT
                                    ISNULL(m.PartCode, '') AS PartCode,
                                    ISNULL(m.Description, 'Unknown Part') AS Description,
                                    ISNULL(t.PartACode, '') AS PartACode,
                                    t.PartID,
                                    t.Quantity,
                                    t.TransactionDate,
                                    t.TransactionType,
                                    ISNULL(m.PartA, '') AS PartA,
                                    " + (Nexus.Helpers.DbSchema.HasPartB ? "ISNULL(m.PartB, '')" : "''") + @" AS PartB,
                                    ISNULL(m.PartNumber, '') AS PartNumber,
                                    ISNULL(m.Model, '') AS Model,
                                    ISNULL(t.ReferenceNo, '') AS ReferenceNo,
                                    t.TransactionID, t.BoxChange, " + (Nexus.Helpers.DbSchema.HasTransferScanTx || Nexus.Helpers.DbSchema.HasLayout ? "t.Layout" : "CAST(NULL AS nvarchar(120)) AS Layout") + @"
                               FROM " + ScanRowsSource + @" t
                               LEFT JOIN Nexus.Parts m ON t.PartID = m.PartID
                               WHERE t.TransactionDate >= CAST(CAST(GETDATE() AS DATE) AS DATETIME)
                                 AND t.TransactionDate < DATEADD(DAY, 1, CAST(CAST(GETDATE() AS DATE) AS DATETIME))
                                 AND ISNULL(t.IsCancelled, 0) = 0
                                 AND (@stk IS NULL OR t.StockID = @stk OR (@isMain = 1 AND t.StockID IS NULL))
                               ORDER BY t.TransactionDate ASC";

                using (SqlCommand cmd = new SqlCommand(sql, conn))
                {
                    cmd.Parameters.Add("@stk", SqlDbType.Int).Value = (object)stock?.StkId ?? DBNull.Value;
                    cmd.Parameters.Add("@isMain", SqlDbType.Bit).Value = stock?.IsMain ?? false;
                    conn.Open();
                    using (SqlDataReader rdr = cmd.ExecuteReader())
                    {
                        while (rdr.Read())
                        {
                            list.Add(new ScanItemModel
                            {
                                PartId = rdr["PartID"] != DBNull.Value ? Convert.ToInt32(rdr["PartID"]) : 0,
                                PartCode = rdr["PartCode"].ToString(),
                                PartName = rdr["Description"].ToString(),
                                PartACode = rdr["PartACode"].ToString(),
                                PartNo = string.Empty,
                                Qty = Nexus.Helpers.Qty.Read(rdr["Quantity"]),
                                UpdateTime = Convert.ToDateTime(rdr["TransactionDate"]),
                                Status = rdr["TransactionType"].ToString(),
                                PartA = rdr["PartA"].ToString(),
                                PartB = rdr["PartB"].ToString(),
                                PartNumber = rdr["PartNumber"].ToString(),
                                Model = rdr["Model"].ToString(),
                                RefNo = rdr["ReferenceNo"].ToString(),
                                IsDeductOut = Convert.ToInt64(rdr["TransactionID"]) < 0,
                                Layout = rdr["Layout"] as string,
                                BoxChange = rdr["BoxChange"] == DBNull.Value ? (int?)null : Convert.ToInt32(rdr["BoxChange"])
                            });
                        }
                    }
                }
            }
            return list;
        }

        // ==========================================
        // 📥 ขาเข้า: UpdateStock
        // ==========================================
        // ✅ เพิ่มพารามิเตอร์ refNo = บาร์โค้ดดิบ "ทั้งชุด" ที่แสกนเนอร์ยิงเข้ามา เก็บลง ReferenceNo
        // schema ใหม่: Nexus.Parts เหลือ StockQuantity ตัวเดียว (ไม่มี QTY_STK แยกกล่อง/ชิ้นอีกต่อไป) - บวก/ลบ
        // ตรงๆ ด้วยจำนวนที่สแกนเข้ามาจริง (qty) แทนการ +1 กล่องแบบเดิม
        // txType: ปกติ "IN" (ค่า default คงพฤติกรรมเดิม) ใช้ "RETURN" สำหรับกรณีรับคืนเหล็กเหลือจากการผลิต
        // เพื่อแยกสถานะออกจากการรับเข้าปกติใน Nexus.ScanTransactions (คอลัมน์ TransactionType เป็น varchar(20) รองรับได้สบาย)
        // stock: คลังที่รับเข้า (null / Stock-CHR = Nexus.Parts.StockQuantity เหมือนเดิม, คลังอื่น = Nexus.PartStocks ผ่าน Nexus.sp_Stock_AddQty)
        // กล่อง / Coil ที่การสแกนรับเข้าขยับ (บันทึกลง ScanTransactions.BoxChange ด้วย)
        //   คลังนับ Coil (KG): สแกนเข้า / คืน = +1 Coil, สแกนเศษ = 0 (รวมคลังหลัก)
        //   คลังอื่น (กล่อง): สแกนป้าย = +1 / สแกนเศษ = 0 / คืนเหล็ก = คิดจากชิ้น (NULL)
        //   คลังหลักที่ไม่นับ Coil: ไม่มีจำนวนกล่องแยก (NULL)
        private static object BoxMove(StockModel stock, string txType, bool remainder)
        {
            if (stock != null && stock.CountCoil) return remainder ? 0 : 1;
            bool isOtherStock = stock != null && !stock.IsMain;
            return !isOtherStock || txType == "RETURN" || txType == "READYOUT" ? (object)DBNull.Value : (remainder ? 0 : 1);
        }

        // ==========================================
        // 🧲 ทะเบียน Coil (Nexus.Coils) - เลข Coil ลูก / แม่ จากป้าย (Barcode Format ที่ตั้ง NUMBER COIL FIELD #)
        // ==========================================
        public class CoilLabel
        {
            public string CoilNo { get; set; }       // Coil ลูก เช่น CWE0885B-006
            public string MotherCoil { get; set; }   // Master Coil เช่น CWE0885B
            public bool HasCoilNo => !string.IsNullOrWhiteSpace(CoilNo);
        }

        // Master Coil จากเลข Coil ลูก: ตัดส่วนท้าย -ตัวเลข (CWE1747C-006 -> CWE1747C · CXZ0722A-012-001 -> CXZ0722A-012) · ไม่มีรูปแบบนี้ = null
        public static string MotherFromCoilNo(string coilNo)
        {
            var m = System.Text.RegularExpressions.Regex.Match((coilNo ?? "").Trim(), @"^(.+)-\d+$");
            return m.Success ? m.Groups[1].Value : null;
        }

        // 🧾 PR จากการตัดคลังต้นทาง (KEEP PR ของคลังต้นทางเปิดอยู่) - เลข PR / แผนก / ผู้รับ แบบเดียวกับ trg_ScanTransactions_AutoPR
        //    พังเมื่อไร = ย้อนเฉพาะส่วน PR (savepoint) การสแกนยังบันทึกได้ + ลง SystemLogs
        private static void AutoPrForDeduct(SqlConnection conn, SqlTransaction trans, int stkId, int partId, decimal qty, int txId, string userId, string route)
        {
            using (var sp = new SqlCommand("SAVE TRANSACTION autopr_deduct", conn, trans)) sp.ExecuteNonQuery();
            try
            {
                using var cmd = new SqlCommand(@"
                    IF COL_LENGTH('Nexus.Stocks', 'AutoPR') IS NULL OR NOT EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockID = @s AND ISNULL(AutoPR, 0) = 1) RETURN;
                    DECLARE @prefix VARCHAR(4) = RIGHT(CAST(YEAR(GETDATE()) AS VARCHAR(4)), 2) + 'PR';
                    DECLARE @dept NVARCHAR(200) = ISNULL((SELECT TOP 1 LookupValue FROM Nexus.PRLookups WHERE FieldName = 'DEPT' ORDER BY LastUsed DESC), N'41304134-บำรุงรักษาแม่พิมพ์');" + (Nexus.Helpers.DbSchema.HasDepartmentUsers ? @"
                    SET @dept = ISNULL((SELECT DepartmentName FROM Nexus.DepartmentUsers WHERE UserID = @u), @dept);" : "") + @"
                    DECLARE @target NVARCHAR(200) = ISNULL((SELECT TOP 1 LookupValue FROM Nexus.PRLookups WHERE FieldName = 'TARGET' ORDER BY LastUsed DESC), N'ชนนิกานต์');
                    DECLARE @last INT = ISNULL((SELECT MAX(TRY_CAST(RIGHT(PRNumber, 8) AS INT)) FROM Nexus.PRHeaders WITH (UPDLOCK, HOLDLOCK)
                                                WHERE PRNumber LIKE @prefix + '%' AND LEN(PRNumber) = 12), 0);
                    DECLARE @no VARCHAR(12) = @prefix + RIGHT('00000000' + CAST(@last + 1 AS VARCHAR(8)), 8);
                    INSERT INTO Nexus.PRHeaders (PRNumber, PRDate, UserID, RequesterName, RequestDepartment, TargetDepartment, Status, Remark,
                                                 IsExported, Source, ScanTransactionID, CreatedAt, StockID)
                    SELECT @no, CAST(GETDATE() AS DATE), @u, u.FullName, @dept, @target, N'Waiting', N'AUTO: DEDUCT (' + @route + N')',
                           'N', 'DEDUCT', @tx, GETDATE(), @s
                    FROM (SELECT 1 AS x) z LEFT JOIN Nexus.Users u ON u.UserID = @u;
                    INSERT INTO Nexus.PRDetails (PRNumber, Description, RequestQuantity, Unit, PartID)
                    SELECT @no, p.Description, CAST(ROUND(@q, 0) AS INT), ISNULL(s.Unit, 'KG'), p.PartID
                    FROM Nexus.Parts p JOIN Nexus.Stocks s ON s.StockID = @s WHERE p.PartID = @p;", conn, trans);
                cmd.Parameters.AddWithValue("@s", stkId);
                cmd.Parameters.AddWithValue("@p", partId);
                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@q", qty));
                cmd.Parameters.AddWithValue("@tx", txId);
                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@route", route ?? "");
                cmd.ExecuteNonQuery();
            }
            catch (Exception ex)
            {
                using (var rb = new SqlCommand("ROLLBACK TRANSACTION autopr_deduct", conn, trans)) rb.ExecuteNonQuery();
                using var log = new SqlCommand("INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate) VALUES (@u, 'AUTO_PR_ERROR', @d, '', GETDATE())", conn, trans);
                log.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                log.Parameters.AddWithValue("@d", "Deduct -> PR failed: " + ex.Message);
                log.ExecuteNonQuery();
            }
        }

        // เลข Master Coil ของป้ายไม่มีในคลังต้นทาง แต่เลขจาก NUMBER COIL มี -> ใช้เลขจาก NUMBER COIL แทน (ป้ายเดิมที่มีอยู่จริงไม่เปลี่ยน)
        private static void ResolveMother(SqlConnection conn, SqlTransaction trans, CoilLabel coil, int stkId)
        {
            string fromNo = MotherFromCoilNo(coil.CoilNo);
            if (fromNo == null || string.Equals(fromNo, coil.MotherCoil?.Trim(), StringComparison.OrdinalIgnoreCase)) return;
            bool Has(string m)
            {
                if (string.IsNullOrWhiteSpace(m)) return false;
                using (var cmd = new SqlCommand("SELECT COUNT(*) FROM Nexus.Coils WHERE (CoilNo = @m OR MotherCoil = @m) AND StockID = @s AND Status = 'IN'", conn, trans))
                {
                    cmd.Parameters.AddWithValue("@m", m.Trim());
                    cmd.Parameters.AddWithValue("@s", stkId);
                    return Convert.ToInt32(cmd.ExecuteScalar()) > 0;
                }
            }
            if (!Has(coil.MotherCoil) && Has(fromNo)) coil.MotherCoil = fromNo;
        }

        public class CoilState
        {
            public int CoilId { get; set; }
            public int StockId { get; set; }
            public string StockCode { get; set; }
            public int PartId { get; set; }
            public string Status { get; set; }
        }

        // Packing (Nexus.Parts.PackSize) of one part - null = not set
        public decimal? PackSizeOf(int partId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT PackSize FROM Nexus.Parts WHERE PartID = @id", conn))
            {
                cmd.Parameters.AddWithValue("@id", partId);
                conn.Open();
                return cmd.ExecuteScalar() is object v && v != DBNull.Value && Convert.ToDecimal(v) > 0 ? Convert.ToDecimal(v) : (decimal?)null;
            }
        }

        public (string Code, string Name) PartLabel(int partId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT PartCode, Description FROM Nexus.Parts WHERE PartID = @id", conn))
            {
                cmd.Parameters.AddWithValue("@id", partId);
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    return r.Read() ? (r[0] as string, r[1] as string) : (null, null);
            }
        }

        // 📍 MOVE LOCATION: เปลี่ยนตำแหน่งจัดเก็บของ Coil ที่อยู่ในคลัง = เพิ่ม CoilMoves (MOVE_LAYOUT) 1 แถว · ไม่แตะยอดสินค้า / ScanTransactions (Layout 3D อ่านแถวล่าสุด)
        public void MoveCoilLayout(CoilState coil, string layout, string userId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"INSERT INTO Nexus.CoilMoves (CoilID, Action, FromStockID, FromPartID, FromStatus, FromWeightKG, ToStockID, ToPartID, ToStatus, WeightKG, UserID, Layout)
                                              SELECT CoilID, 'MOVE_LAYOUT', StockID, PartID, 'IN', WeightKG, StockID, PartID, 'IN', WeightKG, @u, @l FROM Nexus.Coils WHERE CoilID = @c AND Status = 'IN'", conn))
            {
                cmd.Parameters.AddWithValue("@c", coil.CoilId);
                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@l", layout);
                conn.Open();
                if (cmd.ExecuteNonQuery() != 1) throw new InvalidOperationException("Coil is no longer IN stock");
            }
        }

        // Coil ลูกนี้อยู่ที่ไหน (null = ยังไม่มีในทะเบียน)
        public CoilState FindCoil(string coilNo)
        {
            if (string.IsNullOrWhiteSpace(coilNo) || !Nexus.Helpers.DbSchema.HasCoilRegister) return null;
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"SELECT c.CoilID, c.StockID, s.StockCode, c.PartID, c.Status FROM Nexus.Coils c
                                              JOIN Nexus.Stocks s ON s.StockID = c.StockID WHERE c.CoilNo = @c", conn))
            {
                cmd.Parameters.AddWithValue("@c", coilNo.Trim());
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    return r.Read() ? new CoilState { CoilId = r.GetInt32(0), StockId = r.GetInt32(1), StockCode = r.GetString(2), PartId = r.GetInt32(3), Status = r.GetString(4) } : null;
            }
        }

        // รับ Coil ลูกเข้าคลัง (ใหม่ = สร้าง / มีอยู่แล้ว = ย้ายมา) - บันทึก CoilMoves ผูกกับรายการสแกน (ใช้ตอน ADJUST ยกเลิก)
        internal static void CoilReceive(SqlConnection conn, SqlTransaction trans, CoilLabel coil, int ptId, int stkId, decimal weight, int? txId, string userId, string action = null)
        {
            if (coil == null || !coil.HasCoilNo || !Nexus.Helpers.DbSchema.HasCoilRegister) return;
            // ป้าย Master Coil ทั้งม้วน (MASTER COIL = เลขตัวเอง) -> เก็บเป็น Master Coil (ไม่อ้างถึงตัวเอง)
            if (!string.IsNullOrWhiteSpace(coil.MotherCoil) && string.Equals(coil.MotherCoil.Trim(), coil.CoilNo.Trim(), StringComparison.OrdinalIgnoreCase))
                coil = new CoilLabel { CoilNo = coil.CoilNo, MotherCoil = null };
            int coilId = 0, fromStock = 0, fromPart = 0; string fromStatus = null; decimal fromWeight = 0;
            using (var cmd = new SqlCommand("SELECT CoilID, StockID, PartID, Status, WeightKG FROM Nexus.Coils WITH (UPDLOCK, HOLDLOCK) WHERE CoilNo = @c", conn, trans))
            {
                cmd.Parameters.AddWithValue("@c", coil.CoilNo.Trim());
                using (var r = cmd.ExecuteReader())
                    if (r.Read()) { coilId = r.GetInt32(0); fromStock = r.GetInt32(1); fromPart = r.GetInt32(2); fromStatus = r.GetString(3); fromWeight = r.GetDecimal(4); }
            }
            if (coilId == 0)
            {
                using (var cmd = new SqlCommand(@"INSERT INTO Nexus.Coils (CoilNo, MotherCoil, PartID, StockID, WeightKG, Status, ReceivedBy)
                                                  VALUES (@c, @m, @p, @s, @w, 'IN', @u); SELECT CAST(SCOPE_IDENTITY() AS INT);", conn, trans))
                {
                    cmd.Parameters.AddWithValue("@c", coil.CoilNo.Trim());
                    cmd.Parameters.AddWithValue("@m", string.IsNullOrWhiteSpace(coil.MotherCoil) ? (object)DBNull.Value : coil.MotherCoil.Trim());
                    cmd.Parameters.AddWithValue("@p", ptId);
                    cmd.Parameters.AddWithValue("@s", stkId);
                    cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@w", weight));
                    cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                    coilId = Convert.ToInt32(cmd.ExecuteScalar());
                }
                AddCoilMove(conn, trans, coilId, action ?? "CREATE", txId, null, null, null, null, stkId, ptId, "IN", weight, userId);
            }
            else
            {
                using (var cmd = new SqlCommand(@"UPDATE Nexus.Coils SET StockID = @s, PartID = @p, WeightKG = @w, Status = 'IN', OutDate = NULL,
                                                         MotherCoil = ISNULL(@m, MotherCoil), ReceivedDate = GETDATE(), ReceivedBy = @u, UpdatedDate = GETDATE()
                                                  WHERE CoilID = @id", conn, trans))
                {
                    cmd.Parameters.AddWithValue("@id", coilId);
                    cmd.Parameters.AddWithValue("@s", stkId);
                    cmd.Parameters.AddWithValue("@p", ptId);
                    cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@w", weight));
                    cmd.Parameters.AddWithValue("@m", string.IsNullOrWhiteSpace(coil.MotherCoil) ? (object)DBNull.Value : coil.MotherCoil.Trim());
                    cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                    cmd.ExecuteNonQuery();
                }
                AddCoilMove(conn, trans, coilId, action ?? "MOVE", txId, fromStock, fromPart, fromStatus, fromWeight, stkId, ptId, "IN", weight, userId);
            }
        }

        // Master Coil (NUMBER COIL = เลข Master Coil) ในคลังต้นทาง: หักน้ำหนักเท่าที่ตัด / เหลือ 0 = OUT (ใช้หมดแล้ว)
        private static void ConsumeMotherCoil(SqlConnection conn, SqlTransaction trans, string mother, int stkId, int partId, decimal used, int txId, string userId)
        {
            int coilId = 0; decimal w = 0;
            using (var cmd = new SqlCommand(@"SELECT TOP 1 CoilID, WeightKG FROM Nexus.Coils WITH (UPDLOCK, HOLDLOCK)
                                              WHERE CoilNo = @m AND StockID = @s AND PartID = @p AND Status = 'IN'", conn, trans))
            {
                cmd.Parameters.AddWithValue("@m", mother);
                cmd.Parameters.AddWithValue("@s", stkId);
                cmd.Parameters.AddWithValue("@p", partId);
                using (var r = cmd.ExecuteReader())
                    if (r.Read()) { coilId = r.GetInt32(0); w = r.GetDecimal(1); }
            }
            if (coilId == 0) return;   // ไม่มี Master Coilลงทะเบียนเอง (มีแค่ Coil ลูกที่อ้างถึง) -> ไม่ต้องหัก
            decimal left = Math.Max(0, w - used);
            string status = left <= 0 ? "OUT" : "IN";
            using (var cmd = new SqlCommand(@"UPDATE Nexus.Coils SET WeightKG = @w, Status = @st, OutDate = CASE WHEN @st = 'OUT' THEN GETDATE() ELSE OutDate END,
                                                     UpdatedDate = GETDATE() WHERE CoilID = @id", conn, trans))
            {
                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@w", left));
                cmd.Parameters.AddWithValue("@st", status);
                cmd.Parameters.AddWithValue("@id", coilId);
                cmd.ExecuteNonQuery();
            }
            AddCoilMove(conn, trans, coilId, "CONSUME", txId, stkId, partId, "IN", w, stkId, partId, status, left, userId);
        }

        // จ่าย Coil ลูกออกทั้งลูก (อยู่ในคลังนี้เท่านั้น)
        private static void CoilOut(SqlConnection conn, SqlTransaction trans, CoilLabel coil, int stkId, int? txId, string userId)
        {
            if (coil == null || !coil.HasCoilNo || !Nexus.Helpers.DbSchema.HasCoilRegister) return;
            int coilId = 0, part = 0; decimal w = 0;
            using (var cmd = new SqlCommand("SELECT CoilID, PartID, WeightKG FROM Nexus.Coils WITH (UPDLOCK, HOLDLOCK) WHERE CoilNo = @c AND StockID = @s AND Status = 'IN'", conn, trans))
            {
                cmd.Parameters.AddWithValue("@c", coil.CoilNo.Trim());
                cmd.Parameters.AddWithValue("@s", stkId);
                using (var r = cmd.ExecuteReader())
                    if (r.Read()) { coilId = r.GetInt32(0); part = r.GetInt32(1); w = r.GetDecimal(2); }
            }
            if (coilId == 0) return;
            using (var cmd = new SqlCommand("UPDATE Nexus.Coils SET Status = 'OUT', OutDate = GETDATE(), UpdatedDate = GETDATE() WHERE CoilID = @id", conn, trans))
            {
                cmd.Parameters.AddWithValue("@id", coilId);
                cmd.ExecuteNonQuery();
            }
            AddCoilMove(conn, trans, coilId, "OUT", txId, stkId, part, "IN", w, stkId, part, "OUT", w, userId);
        }

        private static void AddCoilMove(SqlConnection conn, SqlTransaction trans, int coilId, string action, int? txId, int? fromStock, int? fromPart, string fromStatus, decimal? fromWeight,
                                        int toStock, int toPart, string toStatus, decimal weight, string userId)
        {
            using (var cmd = new SqlCommand(@"INSERT INTO Nexus.CoilMoves (CoilID, Action, ScanTransactionID, FromStockID, FromPartID, FromStatus, FromWeightKG, ToStockID, ToPartID, ToStatus, WeightKG, UserID)
                                              VALUES (@c, @a, @tx, @fs, @fp, @fst, @fw, @ts, @tp, @tst, @w, @u)", conn, trans))
            {
                cmd.Parameters.AddWithValue("@c", coilId);
                cmd.Parameters.AddWithValue("@a", action);
                cmd.Parameters.AddWithValue("@tx", (object)txId ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@fs", (object)fromStock ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@fp", (object)fromPart ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@fst", (object)fromStatus ?? DBNull.Value);
                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@fw", fromWeight));
                cmd.Parameters.AddWithValue("@ts", toStock);
                cmd.Parameters.AddWithValue("@tp", toPart);
                cmd.Parameters.AddWithValue("@tst", toStatus);
                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@w", weight));
                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                cmd.ExecuteNonQuery();
            }
        }
        // 👷 EMPLOYEE ID / DEPARTMENT ที่กรอกในหน้า Multi-Scanner (เฉพาะคลังที่ Admin เปิดให้) -> Nexus.ScanTransactions.EmployeeID / Department
        public class ScanWho
        {
            public string EmployeeId { get; set; }
            public string Department { get; set; }
            public string Layout { get; set; }     // 📍 ตำแหน่งจัดเก็บ (QR LAYOUT) -> Nexus.ScanTransactions.Layout
            public bool IsEmpty => string.IsNullOrWhiteSpace(EmployeeId) && string.IsNullOrWhiteSpace(Department) && string.IsNullOrWhiteSpace(Layout);
            public string LogText => (string.IsNullOrWhiteSpace(EmployeeId) ? "" : $" | EMP {EmployeeId.Trim()}") + (string.IsNullOrWhiteSpace(Department) ? "" : $" | DEPT {Department.Trim()}")
                                   + (string.IsNullOrWhiteSpace(Layout) ? "" : $" | LAYOUT {Layout.Trim()}");
        }

        // INSERT ของ Nexus.ScanTransactions + ช่อง EmployeeID / Department (ฐานยังไม่รัน Update_20261020b.sql = แบบเดิม)
        private static string WithWho(string insertSql) => !Nexus.Helpers.DbSchema.HasScanWho ? insertSql
            : Nexus.Helpers.DbSchema.HasLayout
            ? insertSql.Replace("StockID, BoxChange)", "StockID, BoxChange, EmployeeID, Department, Layout)").Replace("@Box);", "@Box, @Emp, @Dept, @Layout);")
            : insertSql.Replace("StockID, BoxChange)", "StockID, BoxChange, EmployeeID, Department)").Replace("@Box);", "@Box, @Emp, @Dept);");

        private static void AddWho(SqlCommand cmd, ScanWho who)
        {
            if (!Nexus.Helpers.DbSchema.HasScanWho) return;
            string emp = who?.EmployeeId?.Trim(), dept = who?.Department?.Trim();
            cmd.Parameters.Add("@Emp", SqlDbType.NVarChar, 30).Value = string.IsNullOrEmpty(emp) ? DBNull.Value : (object)(emp.Length > 30 ? emp.Substring(0, 30) : emp);
            cmd.Parameters.Add("@Dept", SqlDbType.NVarChar, 100).Value = string.IsNullOrEmpty(dept) ? DBNull.Value : (object)(dept.Length > 100 ? dept.Substring(0, 100) : dept);
            if (Nexus.Helpers.DbSchema.HasLayout)
            {
                string lay = who?.Layout?.Trim();
                cmd.Parameters.Add("@Layout", SqlDbType.NVarChar, 120).Value = string.IsNullOrEmpty(lay) ? DBNull.Value : (object)(lay.Length > 120 ? lay.Substring(0, 120) : lay);
            }
        }

        // one-stock flow (script 131, STORE-OUTS): RETURN = back from the subcontractor = "พร้อมใช้งาน", the flow ends there
        //   -> the RETURN scan row is kept but the stock is NOT raised (else the part would show "รอส่ง" again); cancel / edit of it moves no stock either
        //   READYOUT (READY OUT = take the ready amount away) is the same: scan row only, ready = RETURN - READYOUT (StoreProductService.FlowSumsSql)
        public static bool ReturnKeepsStock(StockModel stock, string txType) =>
            (string.Equals(txType, "RETURN", StringComparison.OrdinalIgnoreCase) || string.Equals(txType, "READYOUT", StringComparison.OrdinalIgnoreCase))
            && stock != null && !stock.IsMain && stock.IsSelfFlow;

        public bool UpdateStock(int ptId, string partCode, string partACode, decimal qty, string userId, string refNo, string txType = "IN", StockModel stock = null, bool remainder = false, CoilLabel coil = null,
                                ScanWho who = null) =>
            UpdateStockRows(ptId, partACode, userId, new[] { new StockRow(qty, refNo, txType, stock) }, remainder, coil, who);

        // one row of a multi-row scan (RETURN / READY OUT by boxes / all): written exactly like one UpdateStock scan
        public sealed record StockRow(decimal Qty, string RefNo, string TxType, StockModel Stock);

        // all rows in ONE transaction: every row saved or none
        public bool UpdateStockRows(int ptId, string partACode, string userId, IReadOnlyList<StockRow> rows, bool remainder = false, CoilLabel coil = null, ScanWho who = null)
        {
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                SqlTransaction trans = conn.BeginTransaction();

                try
                {
                    foreach (var r in rows) WriteStockRow(conn, trans, ptId, partACode, r.Qty, userId, r.RefNo, r.TxType, r.Stock, remainder, coil, who);
                    trans.Commit();
                    return true;
                }
                catch (Exception ex)
                {
                    System.Diagnostics.Debug.WriteLine($"UpdateStock Error: {ex.Message}");
                    trans.Rollback();
                    return false;
                }
            }
        }

        private void WriteStockRow(SqlConnection conn, SqlTransaction trans, int ptId, string partACode, decimal qty, string userId, string refNo, string txType, StockModel stock, bool remainder, CoilLabel coil, ScanWho who)
        {
            // กันพลาด: ปัดตาม DECIMAL QTY ของคลัง (คลังที่ไม่เปิด = จำนวนเต็มเสมอ)
            if (stock != null) qty = Nexus.Helpers.Qty.Round(qty, stock.AllowDecimal);
            int pcPt = stock?.WritesStorePc == true ? StorePcWrite.Begin(conn, trans, stock.StkId, ptId) : 0;   // STORE-FG: StorePC changes in this transaction too
            // คลังหลักที่นับ Coil (STOCK-4C): Coil ของคลังหลักเก็บที่ Nexus.Parts.CoilQuantity
            string updateSql = @"UPDATE Nexus.Parts
                         SET StockQuantity = ISNULL(StockQuantity, 0) + @Qty, CoilQuantity = CoilQuantity + @Coil
                         WHERE PartID = @PtId";
            if (!Nexus.Helpers.DbSchema.HasCountCoil) updateSql = updateSql.Replace(", CoilQuantity = CoilQuantity + @Coil", "");

            // ✅ เพิ่มคอลัมน์ ReferenceNo + StockID (คลังที่แสกน)
            string insertLogSql = @"INSERT INTO Nexus.ScanTransactions (UserID, Quantity, TransactionType, TransactionDate, PartID, PartACode, ReferenceNo, StockID, BoxChange)
                            VALUES (@UserId, @Qty, @TxType, GETDATE(), @PtId, @PtACode, @RefNo, @StkId, @Box);
                            SELECT CAST(SCOPE_IDENTITY() AS INT);";

            // กล่อง / Coil ที่รายการนี้ขยับ: ดู BoxMove()
            object boxMove = BoxMove(stock, txType, remainder);

            if (ReturnKeepsStock(stock, txType)) { }   // one-stock flow: scan row only (see ReturnKeepsStock)
            else if (stock != null && !stock.IsMain)
            {
                using (SqlCommand cmdAdd = new SqlCommand("Nexus.sp_Stock_AddQty", conn, trans) { CommandType = CommandType.StoredProcedure })
                {
                    cmdAdd.Parameters.AddWithValue("@StkId", stock.StkId);
                    cmdAdd.Parameters.AddWithValue("@PtId", ptId);
                    cmdAdd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", qty));
                    cmdAdd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@NewBal", 0m)).Direction = ParameterDirection.Output;
                    // แบบ StorePC: สแกน 1 ป้าย = +1 กล่อง (ชิ้น = ตามป้าย) / คืนเหล็ก (กรอกจำนวนเอง) = กล่องคิดจากชิ้น
                    cmdAdd.Parameters.AddWithValue("@Box", boxMove);
                    cmdAdd.ExecuteNonQuery();
                }
            }
            else
            {
                using (SqlCommand cmdUpdate = new SqlCommand(updateSql, conn, trans))
                {
                    cmdUpdate.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", qty));
                    cmdUpdate.Parameters.AddWithValue("@PtId", ptId);
                    cmdUpdate.Parameters.AddWithValue("@Coil", boxMove is int c ? c : 0);
                    cmdUpdate.ExecuteNonQuery();
                }
            }

            using (SqlCommand cmdLog = new SqlCommand(WithWho(insertLogSql), conn, trans))
            {
                AddWho(cmdLog, who);
                cmdLog.Parameters.Add("@StkId", SqlDbType.Int).Value = (object)stock?.StkId ?? DBNull.Value;
                cmdLog.Parameters.AddWithValue("@UserId", userId);
                cmdLog.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", qty));
                cmdLog.Parameters.AddWithValue("@TxType", string.IsNullOrWhiteSpace(txType) ? "IN" : txType);
                cmdLog.Parameters.Add("@Box", SqlDbType.Int).Value = boxMove;
                cmdLog.Parameters.AddWithValue("@PtId", ptId);
                cmdLog.Parameters.AddWithValue("@PtACode", string.IsNullOrWhiteSpace(partACode) ? DBNull.Value : (object)partACode.Trim());

                // 🛡️ กัน Truncate Error เผื่อบาร์โค้ดยาวเกินขนาดคอลัมน์ ReferenceNo (varchar 200)
                string safeRefNo = string.IsNullOrWhiteSpace(refNo)
                    ? null
                    : (refNo.Length > RefNoMaxLength ? refNo.Substring(0, RefNoMaxLength) : refNo);
                cmdLog.Parameters.AddWithValue("@RefNo", (object)safeRefNo ?? DBNull.Value);

                int txId = Convert.ToInt32(cmdLog.ExecuteScalar());
                // 🧲 ป้ายที่มีเลข Coil ลูก: เก็บ / ย้าย Coil ลูกเข้าคลังนี้ (สแกนเศษไม่นับ Coil)
                if (stock != null && stock.CountCoil && !remainder)
                {
                    CoilReceive(conn, trans, coil, ptId, stock.StkId, qty, txId, userId);
                    CoilImportService.RecountCoils(conn, trans, ptId, stock.StkId, stock.IsMain);   // KG / COIL ตามทะเบียน
                }
            }

            AutoShow(conn, trans, stock, ptId);
            if (pcPt > 0) StorePcWrite.Apply(conn, trans, pcPt, qty, false, boxMove is int bm ? bm : 0, userId, partACode, refNo);
        }

        // ==========================================
        // 📥🔁 รับเข้าคลังหลัก + ตัดยอดคลังต้นทางอัตโนมัติ (เช่น แสกนป้าย Panta -> ตัด STOCK-PANTA)
        // ==========================================
        // Transaction เดียว: Nexus.Parts.StockQuantity + qty (รับเข้าเต็มจำนวนตามป้ายเสมอ เพราะของอยู่หน้างานแล้ว),
        // ตัด Nexus.PartStocks ของคลังต้นทาง "เท่าที่มี" (ไม่ติดลบ), บันทึก Nexus.ScanTransactions (IN) + Nexus.StockTransfers (TransferMode = SCAN)
        public class DeductResult
        {
            public bool Saved { get; set; }
            public decimal Deducted { get; set; }      // ตัดจากคลังต้นทางได้จริง
            public decimal SourceBefore { get; set; }  // ยอดคลังต้นทางก่อนตัด
            public decimal SourceAfter { get; set; }
            public string SourceCode { get; set; }
            public string SourcePartCode { get; set; } // สินค้าในคลังต้นทางที่ถูกตัด (BIN เดียวกัน / สินค้าเดียวกัน)
            public bool MatchedByBin { get; set; }
            public string MatchedHow { get; set; }      // COIL / MASTER COIL / BIN / SAME PRODUCT
            public bool Short => Saved && Deducted < RequestedQty;
            public decimal? MotherBefore { get; set; }  // น้ำหนัก Master Coilก่อนตัด (null = ไม่มี Master Coilลงทะเบียน)
            public string MotherCoil { get; set; }
            public decimal RequestedQty { get; set; }
            public bool Held { get; set; }              // ตัดต้นทางไม่ได้ -> ค้างไว้ที่ NOT DEDUCTED (ยังไม่รับเข้า)
            public decimal? TookOverKg { get; set; }    // Coil ถูกเพิ่มเข้าคลังเองไว้ก่อน -> ถอนยอดนั้นแล้วรับเข้าตามป้ายแทน (ไม่ซ้ำ)
            public int TxId { get; set; }
        }

        // 📋 NOT DEDUCTED แบบรอดำเนินการ (Update_20261016b.sql): ป้ายที่ยังไม่รับเข้าคลัง - รอผู้มีสิทธิ์ APPROVE ของ Multi-Scanner
        //    reason: NOT_FOUND (ไม่มี Master Coilในคลังต้นทาง) / SHORT (Master Coilเหลือไม่พอ) / NO_PRODUCT (สินค้ายังไม่ลงทะเบียน)
        public int AddPendingMiss(int stockId, int sourceStkId, int? partId, CoilLabel coil, decimal qty, decimal canCut, string reason,
                                  string barcode, string userId, int? formatId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"INSERT INTO Nexus.DeductMisses (TransactionID, StockID, SourceStockID, PartID, CoilNo, MotherCoil, LabelQty, Deducted, Reason, Barcode, UserID, Status, FormatID)
                                              VALUES (NULL, @s, @src, @p, @c, @m, @q, @d, @why, @b, @u, 'PENDING', @f);
                                              SELECT CAST(SCOPE_IDENTITY() AS INT);", conn))
            {
                cmd.Parameters.AddWithValue("@s", stockId);
                cmd.Parameters.AddWithValue("@src", sourceStkId);
                cmd.Parameters.AddWithValue("@p", (object)partId ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@c", coil?.HasCoilNo == true ? coil.CoilNo.Trim() : (object)DBNull.Value);
                cmd.Parameters.AddWithValue("@m", string.IsNullOrWhiteSpace(coil?.MotherCoil) ? (object)DBNull.Value : coil.MotherCoil.Trim());
                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@q", qty));
                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@d", canCut));
                cmd.Parameters.AddWithValue("@why", reason);
                string bc = barcode ?? "";
                cmd.Parameters.AddWithValue("@b", bc.Length > 300 ? bc.Substring(0, 300) : bc);
                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@f", (object)formatId ?? DBNull.Value);
                conn.Open();
                return Convert.ToInt32(cmd.ExecuteScalar());
            }
        }

        // ป้ายเดียวกันค้างอยู่ใน NOT DEDUCTED แล้ว (กันสแกนซ้ำ) - เทียบเลข Coil ลูก ไม่มีเลข Coil = เทียบป้ายทั้งชุด
        public bool HasPendingMiss(string coilNo, string barcode)
        {
            if (!Nexus.Helpers.DbSchema.HasMissStatus) return false;
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"SELECT COUNT(*) FROM Nexus.DeductMisses WHERE Status = 'PENDING'
                                                AND ((@c <> '' AND CoilNo = @c) OR (@c = '' AND Barcode = @b))", conn))
            {
                cmd.Parameters.AddWithValue("@c", (coilNo ?? "").Trim());
                string bc = barcode ?? "";
                cmd.Parameters.AddWithValue("@b", bc.Length > 300 ? bc.Substring(0, 300) : bc);
                conn.Open();
                return Convert.ToInt32(cmd.ExecuteScalar()) > 0;
            }
        }

        // BIN ที่ใช้จับคู่ได้ (ว่าง / N/A / - = ไม่มี BIN)
        private static string BinKey(object bin)
        {
            string b = (bin == null || bin == DBNull.Value ? "" : bin.ToString()).Trim().ToUpperInvariant();
            return b == "N/A" || b == "-" ? "" : b;
        }

        // 📥🔁 รับเข้าคลังที่สแกน (ทุกคลัง ไม่จำกัดคลังหลัก) + ตัดยอดคลังต้นทางของป้ายอัตโนมัติ (เช่น Panta -> STOCK-PANTA)
        //   สินค้าในคลังต้นทางที่ถูกตัด = สินค้าที่ BIN เดียวกับสินค้าที่สแกน (PRODUCT CODE 2 คลังต่างกันได้)
        //   ไม่มี BIN / ไม่เจอ BIN เดียวกัน = สินค้าตัวเดียวกัน (แบบเดิม) / BIN ซ้ำหลายตัว = ตัวเดียวกันก่อน แล้วตัวที่ยอดมากสุด
        //   รับเข้าเต็มจำนวนตามป้ายเสมอ (ของอยู่หน้างานแล้ว) ตัดต้นทาง "เท่าที่มี" (ไม่ติดลบ) / คลังนับ Coil: รับเข้า +1 Coil, ต้นทาง -1 Coil
        //   holdPending   = ตัดต้นทางตาม Master Coilไม่ได้ / ไม่ครบ -> ไม่รับเข้าเลย เก็บเป็น NOT DEDUCTED รอดำเนินการ (Held = true)
        //   approveMissId = APPROVE / ลงทะเบียนจาก NOT DEDUCTED: รับเข้า + ตัดเท่าที่ตัดได้ แล้วปิดรายการนั้น (approveStatus) ไม่สร้างรายการใหม่
        //   existingTxId  = รายการเดิมที่รับเข้าไปแล้ว (RECEIVED ก่อนอัพเดทนี้): ไม่รับเข้าซ้ำ ตัดต้นทางอย่างเดียว ผูกกับรายการสแกนเดิม
        public DeductResult UpdateStockWithDeduct(int ptId, string partCode, string partACode, decimal qty, string userId, string refNo,
                                                  StockModel stock, int sourceStkId, bool remainder = false, CoilLabel coil = null,
                                                  bool holdPending = false, int? approveMissId = null, string approveStatus = "APPROVED",
                                                  int? existingTxId = null, int? formatId = null, ScanWho who = null)
        {
            if (stock != null) qty = Nexus.Helpers.Qty.Round(qty, stock.AllowDecimal);
            var result = new DeductResult { RequestedQty = qty };
            object boxMove = BoxMove(stock, "IN", remainder);
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (SqlTransaction trans = conn.BeginTransaction())
                {
                    try
                    {
                        decimal toBalance = 0; int txId = existingTxId ?? 0;

                        // 2) คลังต้นทาง + สินค้าที่จะตัด: Coil ลูกเดียวกัน > Master Coilเดียวกัน > BIN เดียวกัน > สินค้าตัวเดียวกัน
                        bool sourceCoil = false;
                        using (var cmd = new SqlCommand("SELECT StockCode, " + (Nexus.Helpers.DbSchema.HasCountCoil ? "CountCoil" : "CAST(0 AS BIT)") + " FROM Nexus.Stocks WHERE StockID = @s", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@s", sourceStkId);
                            using (var r = cmd.ExecuteReader())
                                if (r.Read()) { result.SourceCode = r.GetString(0); sourceCoil = Convert.ToBoolean(r[1]); }
                        }
                        if (result.SourceCode == null) result.SourceCode = $"STK_{sourceStkId}";

                        // ไม่ใช้ BIN แล้ว (ต.ค. 2026): หาต้นทางจากทะเบียน Coil (Coil ลูก > Master Coil) ไม่เจอ = สินค้าตัวเดียวกัน

                        // 🧲 ทะเบียน Coil: Coil ลูกนี้อยู่ในคลังต้นทาง -> สินค้าของลูกนั้น / ไม่เจอลูก -> สินค้าที่มี Master Coilเดียวกันในคลังต้นทาง
                        int coilPart = 0; string how = null;
                        // 🔎 เลข Master Coil บนป้ายไม่มีในคลังต้นทาง (เช่นป้ายพิมพ์ขาดเหลือ "2635") -> ใช้เลขจาก NUMBER COIL ตัดท้าย -ตัวเลข (26355026302-024 -> 26355026302) ถ้ามีในคลังต้นทาง
                        if (coil != null && Nexus.Helpers.DbSchema.HasCoilRegister) ResolveMother(conn, trans, coil, sourceStkId);
                        if (coil != null && Nexus.Helpers.DbSchema.HasCoilRegister)
                        {
                            if (coil.HasCoilNo)
                                using (var cmd = new SqlCommand("SELECT PartID FROM Nexus.Coils WHERE CoilNo = @c AND StockID = @s AND Status = 'IN'", conn, trans))
                                {
                                    cmd.Parameters.AddWithValue("@c", coil.CoilNo.Trim());
                                    cmd.Parameters.AddWithValue("@s", sourceStkId);
                                    object v = cmd.ExecuteScalar();
                                    if (v != null && v != DBNull.Value) { coilPart = Convert.ToInt32(v); how = "COIL"; }
                                }
                            if (coilPart == 0 && !string.IsNullOrWhiteSpace(coil.MotherCoil))
                                // Master Coil = Coil ลูกที่มี MASTER COIL นี้ หรือ Master Coilที่ลงทะเบียนไว้เอง (NUMBER COIL = เลข Master Coil)
                                using (var cmd = new SqlCommand(@"SELECT TOP 1 PartID FROM Nexus.Coils WHERE (MotherCoil = @m OR CoilNo = @m) AND StockID = @s AND Status = 'IN'
                                                                  GROUP BY PartID ORDER BY COUNT(*) DESC, PartID", conn, trans))
                                {
                                    cmd.Parameters.AddWithValue("@m", coil.MotherCoil.Trim());
                                    cmd.Parameters.AddWithValue("@s", sourceStkId);
                                    object v = cmd.ExecuteScalar();
                                    if (v != null && v != DBNull.Value) { coilPart = Convert.ToInt32(v); how = "MASTER COIL"; }
                                }
                        }
                        // ป้ายมีเลข Master Coil = ตัดได้เฉพาะ Master Coilนั้นในคลังต้นทาง (ไม่ตัดสินค้าตัวเดียวกันแทน)
                        bool byMotherOnly = coil != null && !string.IsNullOrWhiteSpace(coil.MotherCoil) && Nexus.Helpers.DbSchema.HasCoilRegister;
                        result.MotherCoil = byMotherOnly ? coil.MotherCoil.Trim() : null;
                        int srcPart = 0; int srcCoil = 0;
                        if (!(byMotherOnly && coilPart == 0))
                        using (var cmd = new SqlCommand(@"
                            SELECT TOP 1 ps.PartID, ps.Quantity, ps.BoxQuantity, p.PartCode
                            FROM Nexus.PartStocks ps WITH (UPDLOCK, HOLDLOCK)
                            JOIN Nexus.Parts p ON p.PartID = ps.PartID
                            WHERE ps.StockID = @s AND ps.PartID = CASE WHEN @cp > 0 THEN @cp ELSE @p END", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@s", sourceStkId);
                            cmd.Parameters.AddWithValue("@p", ptId);
                            cmd.Parameters.AddWithValue("@cp", coilPart);
                            using (var r = cmd.ExecuteReader())
                                if (r.Read())
                                {
                                    srcPart = r.GetInt32(0);
                                    result.SourceBefore = Nexus.Helpers.Qty.Read(r[1]);
                                    srcCoil = Convert.ToInt32(r[2]);
                                    result.SourcePartCode = r.GetString(3);
                                    result.MatchedByBin = coilPart > 0 && srcPart != ptId;   // ตัดจากคนละรหัส (ผ่านทะเบียน Coil)
                                    result.MatchedHow = how ?? "SAME PRODUCT";
                                }
                        }

                        result.Deducted = srcPart == 0 ? 0 : Math.Max(0, Math.Min(qty, result.SourceBefore));
                        // Master Coilลงทะเบียนเป็นม้วนของตัวเอง -> ตัดได้ไม่เกินน้ำหนักที่ Master Coilเหลือ
                        if (how == "MASTER COIL" && result.Deducted > 0)
                            using (var cmd = new SqlCommand("SELECT TOP 1 WeightKG FROM Nexus.Coils WHERE CoilNo = @m AND StockID = @s AND PartID = @p AND Status = 'IN'", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@m", coil.MotherCoil.Trim());
                                cmd.Parameters.AddWithValue("@s", sourceStkId);
                                cmd.Parameters.AddWithValue("@p", srcPart);
                                object v = cmd.ExecuteScalar();
                                if (v != null && v != DBNull.Value) result.MotherBefore = Convert.ToDecimal(v);
                                if (result.MotherBefore.HasValue) result.Deducted = Math.Min(result.Deducted, result.MotherBefore.Value);
                            }
                        result.SourceAfter = result.SourceBefore - result.Deducted;

                        // ⏸ ตัด Master Coilไม่ได้ / ไม่ครบ -> ไม่รับเข้า เก็บเป็น NOT DEDUCTED รอผู้มีสิทธิ์ APPROVE (ไม่มีอะไรเปลี่ยนในคลัง)
                        if (holdPending && result.MotherCoil != null && result.Deducted < qty && !remainder && Nexus.Helpers.DbSchema.HasMissStatus)
                        {
                            trans.Rollback();
                            AddPendingMiss(stock.StkId, sourceStkId, ptId, coil, qty, result.Deducted, result.MatchedHow == null ? "NOT_FOUND" : "SHORT", refNo, userId, formatId);
                            result.Held = true;
                            return result;
                        }

                        // 🧲 APPROVE / ลงทะเบียนจาก NOT DEDUCTED แต่ Coil ลูกนี้ถูกเพิ่มเข้าคลังที่รับเองไปแล้ว (PRODUCT CONTROL / STORE ก่อน APPROVE)
                        //    = ถอนยอดที่เพิ่มเองออกก่อน แล้วรับเข้าตามป้ายแทน -> ยอดไม่ซ้ำ + มีรายการสแกน + ตัดคลังต้นทางได้ (Coil ที่เคยรับจากการสแกนแล้ว = ไม่แตะ)
                        int tookOverPart = 0;
                        if (approveMissId.HasValue && existingTxId == null && coil?.HasCoilNo == true && Nexus.Helpers.DbSchema.HasCoilRegister)
                        {
                            int cId = 0; decimal cW = 0;
                            using (var cmd = new SqlCommand(@"SELECT TOP 1 c.CoilID, c.PartID, c.WeightKG FROM Nexus.Coils c WITH (UPDLOCK, HOLDLOCK)
                                                              WHERE c.CoilNo = @c AND c.StockID = @s AND c.Status = 'IN'
                                                                AND NOT EXISTS (SELECT 1 FROM Nexus.CoilMoves m WHERE m.CoilID = c.CoilID AND m.ScanTransactionID IS NOT NULL)", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@c", coil.CoilNo.Trim());
                                cmd.Parameters.AddWithValue("@s", stock.StkId);
                                using (var r = cmd.ExecuteReader())
                                    if (r.Read()) { cId = r.GetInt32(0); tookOverPart = r.GetInt32(1); cW = r.GetDecimal(2); }
                            }
                            if (cId > 0 && cW > 0)
                                using (var cmd = new SqlCommand(stock.IsMain
                                    ? "UPDATE Nexus.Parts SET StockQuantity = ISNULL(StockQuantity, 0) - @w WHERE PartID = @p"
                                    : "UPDATE Nexus.PartStocks SET Quantity = ISNULL(Quantity, 0) - @w, UpdatedDate = GETDATE() WHERE StockID = @s AND PartID = @p", conn, trans))
                                {
                                    cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@w", cW));
                                    cmd.Parameters.AddWithValue("@p", tookOverPart);
                                    cmd.Parameters.AddWithValue("@s", stock.StkId);
                                    cmd.ExecuteNonQuery();
                                }
                            result.TookOverKg = cId > 0 ? cW : (decimal?)null;
                        }

                        // 1) รับเข้าคลังที่สแกน (Nexus.sp_Stock_AddQty: คลังหลัก = Nexus.Parts / คลังอื่น = Nexus.PartStocks) - รายการเดิมที่รับไปแล้ว = ข้าม
                        if (existingTxId == null)
                        {
                            using (var cmd = new SqlCommand("Nexus.sp_Stock_AddQty", conn, trans) { CommandType = CommandType.StoredProcedure })
                            {
                                cmd.Parameters.AddWithValue("@StkId", stock.StkId);
                                cmd.Parameters.AddWithValue("@PtId", ptId);
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", qty));
                                var nb = cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@NewBal", 0m)); nb.Direction = ParameterDirection.Output;
                                cmd.Parameters.AddWithValue("@Box", boxMove);
                                cmd.ExecuteNonQuery();
                                toBalance = Nexus.Helpers.Qty.Read(nb.Value);
                            }

                            using (var cmd = new SqlCommand(WithWho(@"INSERT INTO Nexus.ScanTransactions (UserID, Quantity, TransactionType, TransactionDate, PartID, PartACode, ReferenceNo, StockID, BoxChange)
                                                              VALUES (@UserId, @Qty, 'IN', GETDATE(), @PtId, @PtACode, @RefNo, @StkId, @Box);
                                                              SELECT CAST(SCOPE_IDENTITY() AS INT);"), conn, trans))
                            {
                                AddWho(cmd, who);
                                cmd.Parameters.AddWithValue("@UserId", userId);
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", qty));
                                cmd.Parameters.AddWithValue("@PtId", ptId);
                                cmd.Parameters.AddWithValue("@PtACode", string.IsNullOrWhiteSpace(partACode) ? DBNull.Value : (object)partACode.Trim());
                                string safeRefNo = string.IsNullOrWhiteSpace(refNo) ? null : (refNo.Length > RefNoMaxLength ? refNo.Substring(0, RefNoMaxLength) : refNo);
                                cmd.Parameters.AddWithValue("@RefNo", (object)safeRefNo ?? DBNull.Value);
                                cmd.Parameters.Add("@StkId", SqlDbType.Int).Value = stock.StkId;
                                cmd.Parameters.Add("@Box", SqlDbType.Int).Value = boxMove;
                                txId = Convert.ToInt32(cmd.ExecuteScalar());
                            }
                            AutoShow(conn, trans, stock, ptId);
                        }
                        else
                            using (var cmd = new SqlCommand(stock.IsMain ? "SELECT StockQuantity FROM Nexus.Parts WHERE PartID = @p"
                                                                         : "SELECT Quantity FROM Nexus.PartStocks WHERE PartID = @p AND StockID = @s", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@p", ptId);
                                cmd.Parameters.AddWithValue("@s", stock.StkId);
                                toBalance = Nexus.Helpers.Qty.Read(cmd.ExecuteScalar());
                            }
                        result.TxId = txId;

                        if (result.Deducted > 0)
                        {
                            // คลังต้นทางนับ Coil: -1 Coil (ไม่ต่ำกว่า 0) ใน Statement เดียวกับ KG (Trigger จึงไม่คำนวณกล่องใหม่)
                            //   เจอผ่านทะเบียน Coil -> ไม่ลบ 1 ตรงนี้ นับใหม่จากทะเบียนด้านล่างแทน (Master Coil 1 ม้วน = Coil ลูกหลายม้วน)
                            bool coilOut = sourceCoil && !remainder && srcCoil > 0 && how == null;
                            string sql = sourceCoil
                                ? "UPDATE Nexus.PartStocks SET Quantity = Quantity - @q, BoxQuantity = BoxQuantity - @c, UpdatedDate = GETDATE() WHERE StockID = @s AND PartID = @sp"
                                : "UPDATE Nexus.PartStocks SET Quantity = Quantity - @q, UpdatedDate = GETDATE() WHERE StockID = @s AND PartID = @sp";
                            using (var cmd = new SqlCommand(sql, conn, trans))
                            {
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@q", result.Deducted));
                                cmd.Parameters.AddWithValue("@c", coilOut ? 1 : 0);
                                cmd.Parameters.AddWithValue("@s", sourceStkId);
                                cmd.Parameters.AddWithValue("@sp", srcPart);
                                cmd.ExecuteNonQuery();
                            }

                            using (var cmd = new SqlCommand(@"INSERT INTO Nexus.StockTransfers (FromStockID, FromStockCode, ToStockID, ToStockCode, PartID, PartCode,
                                                                  Quantity, TransferMode, FromBalanceAfter, ToBalanceAfter, UserID, SourcePartID)
                                                              VALUES (@s, @sc, @m, @mc, @p, @pc, @q, 'SCAN', @fa, @ta, @u, @sp)", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@s", sourceStkId);
                                cmd.Parameters.AddWithValue("@sc", result.SourceCode);
                                cmd.Parameters.AddWithValue("@m", stock.StkId);
                                cmd.Parameters.AddWithValue("@mc", stock.Code ?? "MAIN");
                                cmd.Parameters.AddWithValue("@p", ptId);
                                // ตัดจากคนละรหัส (BIN เดียวกัน) -> เก็บรหัสต้นทางไว้ด้วย
                                string pc = result.MatchedByBin ? $"{partCode} <- {result.SourcePartCode}" : (partCode ?? "");
                                cmd.Parameters.AddWithValue("@pc", pc.Length > 50 ? pc.Substring(0, 50) : pc);
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@q", result.Deducted));
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@fa", result.SourceAfter));
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@ta", toBalance));
                                cmd.Parameters.AddWithValue("@u", userId);
                                cmd.Parameters.AddWithValue("@sp", srcPart);
                                if (!Nexus.Helpers.DbSchema.HasCountCoil) { cmd.CommandText = cmd.CommandText.Replace(", SourcePartID)", ")").Replace(", @sp)", ")"); }
                                // รายการ DEDUCTED: ผูกกับรายการแสกนนี้ (Update_20261010c.sql)
                                if (Nexus.Helpers.DbSchema.HasTransferScanTx)
                                {
                                    cmd.CommandText = cmd.CommandText.Replace("UserID, SourcePartID)", "UserID, SourcePartID, ScanTransactionID)").Replace("@u, @sp)", "@u, @sp, @stx)");
                                    cmd.Parameters.AddWithValue("@stx", txId);
                                }
                                cmd.ExecuteNonQuery();
                            }
                        }

                        // 🧲 Master Coilในคลังต้นทาง: หักน้ำหนักที่ตัดออก / เหลือ 0 = Master Coilหมด (OUT) - บันทึก CoilMoves ผูกรายการสแกน (ยกเลิกแล้วคืนได้)
                        if (how == "MASTER COIL" && result.Deducted > 0) ConsumeMotherCoil(conn, trans, coil.MotherCoil.Trim(), sourceStkId, srcPart, result.Deducted, txId, userId);

                        // 🧾 ตัดคลังต้นทางที่เปิด KEEP PR (เช่น STOCK-PANTA) = สร้าง PR "Waiting" ของคลังต้นทาง เหมือนสแกนออก
                        if (result.Deducted > 0 && srcPart > 0) AutoPrForDeduct(conn, trans, sourceStkId, srcPart, result.Deducted, txId, userId, $"{result.SourceCode} -> {stock?.Code}");

                        // 🧲 ย้าย Coil ลูก (มีอยู่ในคลังต้นทาง) / เพิ่มใหม่ เข้าคลังที่รับ - น้ำหนักตามป้าย (รายการเดิมที่รับไปแล้ว = ทำไปแล้ว)
                        if (stock.CountCoil && !remainder && existingTxId == null)
                        {
                            CoilReceive(conn, trans, coil, ptId, stock.StkId, qty, txId, userId);
                            CoilImportService.RecountCoils(conn, trans, ptId, stock.StkId, stock.IsMain);   // KG / COIL ตามทะเบียน
                        }

                        // Coil ที่เพิ่มเองไว้ก่อน: STOCK (COIL) ของคลังที่รับนับใหม่จากทะเบียน (สินค้าเดิมของ Coil + สินค้าที่รับเข้า)
                        if (tookOverPart > 0)
                        {
                            CoilImportService.RecountCoils(conn, trans, tookOverPart, stock.StkId, stock.IsMain);
                            if (tookOverPart != ptId) CoilImportService.RecountCoils(conn, trans, ptId, stock.StkId, stock.IsMain);
                        }

                        // STOCK (COIL) ของต้นทาง = จำนวน Coil ในทะเบียน (เมื่อหาเจอผ่านทะเบียน Coil)
                        if (how != null && sourceCoil && srcPart > 0) CoilImportService.RecountCoils(conn, trans, srcPart, sourceStkId, false);

                        // ✔ ปิดรายการ NOT DEDUCTED ที่ APPROVE / ลงทะเบียน -> ไปแสดงที่ DEDUCTED
                        if (approveMissId.HasValue)
                            using (var cmd = new SqlCommand(@"UPDATE Nexus.DeductMisses SET Status = @st, TransactionID = @tx, PartID = @p, Deducted = @d,
                                                                     ActionBy = @u, ActionDate = GETDATE() WHERE MissID = @id", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@st", approveStatus);
                                cmd.Parameters.AddWithValue("@tx", txId);
                                cmd.Parameters.AddWithValue("@p", ptId);
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@d", result.Deducted));
                                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                                cmd.Parameters.AddWithValue("@id", approveMissId.Value);
                                cmd.ExecuteNonQuery();
                            }

                        // 📋 ตัดตาม Master Coilไม่ได้ / ได้ไม่ครบ -> เก็บไว้ในรายการ NOT DEDUCTED (ปุ่มหน้า Multi-Scanner) - ฐานเดิมที่ยังไม่มีสถานะรอดำเนินการ
                        if (approveMissId == null && !holdPending && result.MotherCoil != null && result.Deducted < qty && !remainder && Nexus.Helpers.DbSchema.HasDeductMisses)
                            using (var cmd = new SqlCommand(@"INSERT INTO Nexus.DeductMisses (TransactionID, StockID, SourceStockID, PartID, CoilNo, MotherCoil, LabelQty, Deducted, Reason, Barcode, UserID)
                                                              VALUES (@tx, @s, @src, @p, @c, @m, @q, @d, @why, @b, @u)", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@tx", txId);
                                cmd.Parameters.AddWithValue("@s", stock.StkId);
                                cmd.Parameters.AddWithValue("@src", sourceStkId);
                                cmd.Parameters.AddWithValue("@p", ptId);
                                cmd.Parameters.AddWithValue("@c", coil?.HasCoilNo == true ? coil.CoilNo.Trim() : (object)DBNull.Value);
                                cmd.Parameters.AddWithValue("@m", result.MotherCoil);
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@q", qty));
                                cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@d", result.Deducted));
                                cmd.Parameters.AddWithValue("@why", result.MatchedHow == null ? "NOT_FOUND" : "SHORT");
                                string bc = refNo ?? "";
                                cmd.Parameters.AddWithValue("@b", bc.Length > 300 ? bc.Substring(0, 300) : bc);
                                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                                cmd.ExecuteNonQuery();
                            }

                        trans.Commit();
                        result.Saved = true;
                    }
                    catch (Exception ex)
                    {
                        System.Diagnostics.Debug.WriteLine($"UpdateStockWithDeduct Error: {ex.Message}");
                        trans.Rollback();
                        result.Saved = false;
                    }
                }
            }
            return result;
        }

        // ==========================================
        // 📤 ขาออก: UpdateStockOut
        // ==========================================
        // boxes: labels taken out in this one row (scanner = 1 · MANAGE STOCK > ADJUST BOX = n, refused when the stock has fewer boxes)
        public bool UpdateStockOut(int ptId, string partCode, string partACode, decimal qty, string userId, string refNo, StockModel stock = null, bool remainder = false, CoilLabel coil = null,
                                   ScanWho who = null, int boxes = 1, decimal loosePack = 0)
        {
            LastError = null;
            if (stock != null) qty = Nexus.Helpers.Qty.Round(qty, stock.AllowDecimal);
            bool isOther = stock != null && !stock.IsMain;

            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (SqlTransaction trans = conn.BeginTransaction())
                {
                    try
                    {
                        int txId = 0;
                        int pcPt = stock?.WritesStorePc == true ? StorePcWrite.Begin(conn, trans, stock.StkId, ptId) : 0;   // STORE-FG: balance check uses StorePC's balance
                        // คลังหลักที่นับ Coil: Coil อยู่ที่ Nexus.Parts.CoilQuantity
                        bool mainCoil = !isOther && stock != null && stock.CountCoil && Nexus.Helpers.DbSchema.HasCountCoil;
                        string checkSql = isOther
                            ? @"SELECT ISNULL(Quantity, 0), ISNULL(BoxQuantity, 0) FROM Nexus.PartStocks WITH (UPDLOCK, HOLDLOCK) WHERE StockID = @StkId AND PartID = @PtId"
                            : mainCoil
                            ? @"SELECT ISNULL(StockQuantity, 0), CoilQuantity FROM Nexus.Parts WITH (UPDLOCK, HOLDLOCK) WHERE PartID = @PtId"
                            : @"SELECT ISNULL(StockQuantity, 0), 0 FROM Nexus.Parts WHERE PartID = @PtId";
                        decimal currentStock = 0; int currentBox = 0;
                        using (SqlCommand cmdCheck = new SqlCommand(checkSql, conn, trans))
                        {
                            cmdCheck.Parameters.Add("@PtId", SqlDbType.Int).Value = ptId;
                            if (isOther) cmdCheck.Parameters.Add("@StkId", SqlDbType.Int).Value = stock.StkId;
                            using (var rd = cmdCheck.ExecuteReader())
                                if (rd.Read())
                                {
                                    currentStock = Nexus.Helpers.Qty.Read(rd[0]);
                                    currentBox = Convert.ToInt32(rd[1]);
                                }
                        }
                        // กล่อง / Coil ที่ลดจริง: สแกนป้าย = -1 (ถ้ายังเหลือ) / สแกนเศษ = 0
                        int boxOut = (isOther || mainCoil) && !remainder && currentBox > 0 ? -Math.Min(Math.Max(boxes, 1), currentBox) : 0;

                        // MANAGE ADJUST PCS (loosePack = pack size): only the loose pieces outside counted boxes, else box count and pieces drift apart
                        if (remainder && isOther && loosePack > 0 && qty > currentStock - currentBox * loosePack)
                        {
                            LastError = $"ตัดเศษได้ไม่เกิน {Nexus.Helpers.Qty.Text(Math.Max(0, currentStock - currentBox * loosePack), stock?.AllowDecimal == true)} ชิ้น (ที่เหลือ {currentBox:N0} กล่องเต็ม - ใช้โหมด PACKING)";
                            trans.Rollback();
                            return false;
                        }
                        if (currentStock < qty || (boxes > 1 && isOther && !remainder && currentBox < boxes))
                        {
                            LastError = $"ยอดคงเหลือไม่พอ (คงเหลือ {Nexus.Helpers.Qty.Text(currentStock, stock?.AllowDecimal == true)} ชิ้น"
                                        + (isOther ? $" / {currentBox:N0} กล่อง)" : ")");
                            trans.Rollback();
                            return false;
                        }

                        string updateSql = isOther
                            ? @"UPDATE Nexus.PartStocks SET Quantity = Quantity - @Qty, BoxQuantity = BoxQuantity + @BoxOut, UpdatedDate = GETDATE() WHERE StockID = @StkId AND PartID = @PtId"
                            : mainCoil
                            ? @"UPDATE Nexus.Parts SET StockQuantity = ISNULL(StockQuantity, 0) - @Qty, CoilQuantity = CoilQuantity + @BoxOut WHERE PartID = @PtId"
                            : @"UPDATE Nexus.Parts
                                     SET StockQuantity = ISNULL(StockQuantity, 0) - @Qty
                                     WHERE PartID = @PtId";

                        using (SqlCommand cmdUpdate = new SqlCommand(updateSql, conn, trans))
                        {
                            cmdUpdate.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", qty));
                            cmdUpdate.Parameters.Add("@PtId", SqlDbType.Int).Value = ptId;
                            if (isOther) cmdUpdate.Parameters.Add("@StkId", SqlDbType.Int).Value = stock.StkId;
                            if (isOther || mainCoil) cmdUpdate.Parameters.Add("@BoxOut", SqlDbType.Int).Value = boxOut;
                            cmdUpdate.ExecuteNonQuery();
                        }

                        // ✅ เพิ่มคอลัมน์ ReferenceNo
                        string insertLogSql = @"INSERT INTO Nexus.ScanTransactions (UserID, Quantity, TransactionType, TransactionDate, PartID, PartACode, ReferenceNo, StockID, BoxChange)
                                        VALUES (@UserId, @Qty, 'OUT', GETDATE(), @PtId, @PtACode, @RefNo, @StkId, @Box);
                                        SELECT CAST(SCOPE_IDENTITY() AS INT);";
                        using (SqlCommand cmdLog = new SqlCommand(WithWho(insertLogSql), conn, trans))
                        {
                            AddWho(cmdLog, who);
                            cmdLog.Parameters.Add("@Box", SqlDbType.Int).Value = isOther || mainCoil ? (object)boxOut : DBNull.Value;
                            cmdLog.Parameters.Add("@StkId", SqlDbType.Int).Value = (object)stock?.StkId ?? DBNull.Value;
                            cmdLog.Parameters.Add("@UserId", SqlDbType.NVarChar).Value = userId;
                            cmdLog.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", qty));
                            cmdLog.Parameters.Add("@PtId", SqlDbType.Int).Value = ptId;
                            cmdLog.Parameters.Add("@PtACode", SqlDbType.NVarChar).Value =
                                string.IsNullOrWhiteSpace(partACode) ? DBNull.Value : (object)partACode.Trim();

                            string safeRefNo = string.IsNullOrWhiteSpace(refNo)
                                ? null
                                : (refNo.Length > RefNoMaxLength ? refNo.Substring(0, RefNoMaxLength) : refNo);
                            cmdLog.Parameters.Add("@RefNo", SqlDbType.VarChar, RefNoMaxLength).Value = (object)safeRefNo ?? DBNull.Value;

                            txId = Convert.ToInt32(cmdLog.ExecuteScalar());
                            // 🧲 จ่ายออกทั้งลูก: Coil ลูกนี้ (อยู่ในคลังนี้) -> OUT / สแกนเศษไม่นับ Coil
                            if (stock != null && stock.CountCoil && !remainder)
                            {
                                CoilOut(conn, trans, coil, stock.StkId, txId, userId);
                                CoilImportService.RecountCoils(conn, trans, ptId, stock.StkId, stock.IsMain);   // KG / COIL ตามทะเบียน (ป้ายที่ไม่มีในทะเบียน ไม่ทำให้ KG เพี้ยน)
                            }
                        }

                        AutoShow(conn, trans, stock, ptId);
                        if (pcPt > 0) StorePcWrite.Apply(conn, trans, pcPt, qty, true, boxOut, userId, partACode, refNo);
                        trans.Commit();
                        if (stock?.WritesStorePc == true) KanbanAccumService.OnFgOut(txId);   // STORE-FG OUT -> KANBAN สะสมยอด (after commit, background, never fails the scan)
                        return true;
                    }
                    catch (Exception ex)
                    {
                        System.Diagnostics.Debug.WriteLine($"UpdateStockOut Error: {ex.Message}");
                        if (ex is InvalidOperationException) LastError = ex.Message;   // StorePcWrite.Begin: Thai reason (part not / twice in StorePC)
                        trans.Rollback();
                        return false;
                    }
                }
            }
        }

        // คลังที่สินค้านี้อยู่ (ใช้ตอนสแกนร่วมหลายคลัง / AUTO ให้ระบบเลือกคลังเอง)
        // คลังหลัก = แสดงในตารางคลังหลัก (IsShowInMaster) / คลังอื่น = มีแถวใน Nexus.PartStocks
        // (ตรงกับชิป STOCK ในหน้า Inventory Registration)
        public HashSet<int> GetPartStockIds(int ptId)
        {
            var ids = new HashSet<int>();
            using (SqlConnection conn = new SqlConnection(_connectionString))
            using (SqlCommand cmd = new SqlCommand(@"
                SELECT ps.StockID FROM Nexus.PartStocks ps WHERE ps.PartID = @PtId
                UNION
                SELECT s.StockID FROM Nexus.Stocks s
                WHERE s.IsMain = 1 AND EXISTS (SELECT 1 FROM Nexus.Parts p WHERE p.PartID = @PtId AND p.IsShowInMaster = 1)", conn))
            {
                cmd.Parameters.AddWithValue("@PtId", ptId);
                conn.Open();
                using (SqlDataReader rdr = cmd.ExecuteReader())
                    while (rdr.Read()) ids.Add(Convert.ToInt32(rdr[0]));
            }
            return ids;
        }

        // ยอดคงเหลือของหลายสินค้าในคลังเดียว (1 คำสั่งต่อ 500 สินค้า · ค่าเดียวกับ GetInventoryBalance) - ไม่มีแถว = 0 · ฐานข้อมูลผิดพลาด = โยน Exception (ไม่แสดง 0 หลอก)
        public Dictionary<int, decimal> GetInventoryBalances(IEnumerable<int> ptIds, StockModel stock)
        {
            var result = new Dictionary<int, decimal>();
            var ids = ptIds.Distinct().ToList();
            if (ids.Count == 0) return result;
            bool isOther = stock != null && !stock.IsMain;
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                for (int i = 0; i < ids.Count; i += 500)
                {
                    var chunk = ids.Skip(i).Take(500).ToList();
                    var names = chunk.Select((_, k) => "@p" + k).ToList();
                    string sql = isOther
                        ? $"SELECT PartID, ISNULL(Quantity, 0) FROM Nexus.PartStocks WHERE StockID = @StkId AND PartID IN ({string.Join(",", names)})"
                        : $"SELECT PartID, ISNULL(StockQuantity, 0) FROM Nexus.Parts WHERE PartID IN ({string.Join(",", names)})";
                    using (var cmd = new SqlCommand(sql, conn))
                    {
                        for (int k = 0; k < chunk.Count; k++) cmd.Parameters.AddWithValue(names[k], chunk[k]);
                        if (isOther) cmd.Parameters.AddWithValue("@StkId", stock.StkId);
                        using (var r = cmd.ExecuteReader())
                            while (r.Read()) result.TryAdd(Convert.ToInt32(r[0]), Nexus.Helpers.Qty.Read(r[1]));
                    }
                }
            }
            return result;
        }

        public decimal GetInventoryBalance(int ptId, StockModel stock = null)
        {
            bool isOther = stock != null && !stock.IsMain;
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                // คิวรีดึงยอดคงเหลือปัจจุบันจาก Master Table ตรงๆ (คลังอื่นดึงจาก Nexus.PartStocks)
                string sql = isOther
                    ? "SELECT ISNULL(Quantity, 0) FROM Nexus.PartStocks WHERE StockID = @StkId AND PartID = @PtId"
                    : "SELECT ISNULL(StockQuantity, 0) FROM Nexus.Parts WHERE PartID = @PtId";
                using (SqlCommand cmd = new SqlCommand(sql, conn))
                {
                    cmd.Parameters.AddWithValue("@PtId", ptId);
                    if (isOther) cmd.Parameters.AddWithValue("@StkId", stock.StkId);
                    try
                    {
                        conn.Open();
                        var res = cmd.ExecuteScalar();
                        return Nexus.Helpers.Qty.Read(res);
                    }
                    catch (Exception ex)
                    {
                        System.Diagnostics.Debug.WriteLine($"GetInventoryBalance Error: {ex.Message}");
                        return 0;
                    }
                }
            }
        }
    }
}
