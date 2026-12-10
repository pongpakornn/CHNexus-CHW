using Dapper;
using DocumentFormat.OpenXml.Spreadsheet;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Models;
using System;
using System.Collections.Generic;
using System.Data;
using System.Threading.Tasks;

namespace Nexus.Services
{
    public class ProductControlService
    {
        private readonly string _connectionString = GlobalConfig.ConnStr;

        // ดึงข้อมูลผ่าน Stored Procedure
        // schema ใหม่ตัด PartACode/Model/PT_NO ออกจาก Nexus.Parts แล้ว PartCode เป็นตัวระบุหลักตัวเดียว
        // PartACode ในหน้าจอนี้เลยแมปมาจาก PartCode เหมือนกัน (คงโครงสร้าง ProductControlModel/View เดิมไว้
        // เพราะไม่ได้อยู่ในสโคปที่ขอให้แก้รอบนี้) ส่วน ModelCode/PartNo ไม่มีคอลัมน์รองรับแล้วจึงเป็นค่าว่าง
        // stkId: แสดงเฉพาะสินค้าในคลังนั้น (null = ทุกคลัง)
        public List<ProductControlModel> GetInventoryForQR(string searchText, int? stkId = null)
        {
            var items = new List<ProductControlModel>();
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                using (SqlCommand cmd = new SqlCommand("Nexus.sp_GetPartForQR", conn))
                {
                    cmd.CommandType = CommandType.StoredProcedure;
                    cmd.Parameters.AddWithValue("@SearchText", searchText ?? "");
                    if (stkId.HasValue) cmd.Parameters.AddWithValue("@StkId", stkId.Value);
                    conn.Open();
                    using (SqlDataReader rdr = cmd.ExecuteReader())
                    {
                        while (rdr.Read())
                        {
                            string code = rdr["PartCode"].ToString();
                            items.Add(new ProductControlModel
                            {
                                PtId = Convert.ToInt32(rdr["PartID"]),
                                PartCode = code,
                                PartName = rdr["Description"].ToString(),
                                PackSize = rdr["PackSize"].ToString(),
                                Category = rdr["Category"].ToString(),
                                Location = rdr["Bin"].ToString(),
                                QRCodeData = rdr["PT_QR_DISPLAY"].ToString(),
                                // ยอดเป็นทศนิยมได้ (DECIMAL 18,3) - ตัดศูนย์ท้ายออก (613.000 -> 613)
                                Max = rdr["MaxQuantity"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Plain(Convert.ToDecimal(rdr["MaxQuantity"])),
                                Min = rdr["MinQuantity"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Plain(Convert.ToDecimal(rdr["MinQuantity"])),
                                Stock = rdr["StockQuantity"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Plain(Convert.ToDecimal(rdr["StockQuantity"])),

                                CustomerCode = rdr["Supplier"].ToString(),
                                ModelCode = "",
                                PartACode = code, // 🎯 ตัวระบุหลักไม่ซ้ำ (มิเรอร์จาก PartCode)
                                PartNo = rdr["PartNumber"]?.ToString() ?? "",
                                Customer = rdr["Customer"]?.ToString() ?? "",
                                PartA = rdr["PartA"]?.ToString() ?? "",
                                Model = rdr["Model"]?.ToString() ?? "",
                                PartB = HasColumn(rdr, "PartB") ? rdr["PartB"]?.ToString() ?? "" : "",

                                ImageFileName = rdr["ImageFileName"] != DBNull.Value ? rdr["ImageFileName"].ToString() : null,
                                // เลือกคลังอื่นในช่องกรอง = SHOW/HIDE ของคลังนั้น / ทุกคลัง หรือคลังหลัก = แสดงในคลังหลัก
                                IsShow = Convert.ToBoolean(HasColumn(rdr, "IS_SHOW_VIEW") ? rdr["IS_SHOW_VIEW"] : rdr["IsShowInMaster"]),
                                IsShowMain = Convert.ToBoolean(rdr["IsShowInMaster"]),
                                IsActive = Convert.ToBoolean(rdr["IsActive"])
                            });
                        }
                    }
                }
            }
            return items;
        }

        // 🎯 ✅ แก้ไขระบบ UPDATE: เพิ่มคอลัมน์ CustomerCode, ModelCode, PartNo ให้แก้ไขค่าลงฐานข้อมูลได้ครบถ้วน
        //public async Task<bool> UpdateExistingPartAsync(
        //    string oldACode,
        //    string newACode,
        //    string code,
        //    string name,
        //    int psz,
        //    string qrData,
        //    int max,
        //    int min,
        //    string category,
        //    string uid,
        //    string imageFileName,
        //    string customerCode, // 👈 เพิ่มพารามิเตอร์รองรับ 1
        //    string modelCode,    // 👈 เพิ่มพารามิเตอร์รองรับ 2
        //    string partNo        // 👈 เพิ่มพารามิเตอร์รองรับ 3
        //)
        //{
        //    using (SqlConnection conn = new SqlConnection(_connectionString))
        //    {
        //        await conn.OpenAsync().ConfigureAwait(false);
        //        using (SqlTransaction trans = conn.BeginTransaction())
        //        {
        //            try
        //            {
        //                // 🎯 เพิ่มการ SET ค่าฟิลด์ Customer, Model, PT_NO ลงใน SQL Script
        //                string updateSql = @"UPDATE Nexus.Parts SET 
        //                                     PartACode = @NewACode,
        //                                     PartCode = @Code, 
        //                                     Description = @Name, 
        //                                     PackSize = @Psz, 
        //                                     QRCode = @QR,
        //                                     MaxQuantity = @Max, 
        //                                     MinQuantity = @Min, 
        //                                     Category = @Cat,
        //                                     ImageFileName = @ImageFileName,
        //                                     Customer = @CustomerCode,
        //                                     Model = @ModelCode,
        //                                     PT_NO = @PartNo
        //                                     WHERE PartACode = @OldACode";

        //                using (SqlCommand cmd = new SqlCommand(updateSql, conn, trans))
        //                {
        //                    cmd.Parameters.AddWithValue("@NewACode", newACode);
        //                    cmd.Parameters.AddWithValue("@Code", code ?? "");
        //                    cmd.Parameters.AddWithValue("@Name", name ?? "");
        //                    cmd.Parameters.AddWithValue("@Psz", psz);
        //                    cmd.Parameters.AddWithValue("@QR", qrData ?? "");
        //                    cmd.Parameters.AddWithValue("@Max", max);
        //                    cmd.Parameters.AddWithValue("@Min", min);
        //                    cmd.Parameters.AddWithValue("@Cat", category ?? "GENERAL");
        //                    cmd.Parameters.AddWithValue("@OldACode", oldACode);
        //                    cmd.Parameters.AddWithValue("@ImageFileName", (object)imageFileName ?? DBNull.Value);

        //                    // 👈 ผูก Parameter ข้อมูลกลุ่มใหม่เพิ่มเติม
        //                    cmd.Parameters.AddWithValue("@CustomerCode", (object)customerCode ?? DBNull.Value);
        //                    cmd.Parameters.AddWithValue("@ModelCode", (object)modelCode ?? DBNull.Value);
        //                    cmd.Parameters.AddWithValue("@PartNo", (object)partNo ?? DBNull.Value);

        //                    await cmd.ExecuteNonQueryAsync().ConfigureAwait(false);
        //                }

        //                trans.Commit();
        //                return true;
        //            }
        //            catch (Exception ex)
        //            {
        //                trans.Rollback();
        //                System.Diagnostics.Debug.WriteLine($"Update Error: {ex.Message}");
        //                throw;
        //            }
        //        }
        //    }
        //}
        public async Task<bool> UpdateExistingPartAsync(
    string oldACode,
    string newACode,
    string code,
    string name,
    int psz,
    string qrData,
    string category,        // 👈 แก้ลำดับให้ถูกถ้าจำเป็น
    string uid,
    string imageFileName,
    string customerCode,
    string location,
    string customer = null,
    string partA = null,
    string partNo = null,
    string model = null,
    int ptId = 0,
    string partB = null          // แถวที่แก้ (PRODUCT CODE ซ้ำได้ถ้า PART A ต่างกัน) - 0 = หาจากรหัสเดิมแบบเดิม
)
        {
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                await conn.OpenAsync().ConfigureAwait(false);
                using (SqlTransaction trans = conn.BeginTransaction())
                {
                    try
                    {
                        // schema ใหม่ตัด PartACode/Model/PT_NO ออกจาก Nexus.Parts แล้ว PartCode เป็นตัวระบุหลัก
                        // ตัวเดียว (ค่าที่ ViewModel ส่งมาเป็น "newACode"/"oldACode" คือค่า PartACode ซึ่งมิเรอร์
                        // มาจาก PartCode ตอนโหลดข้อมูล จึงยังคงอ้างอิง/แก้ไข PartCode ผ่านค่านี้ได้ถูกต้อง)
                        string updateSql = $@"UPDATE Nexus.Parts SET
                                     PartCode = @NewACode,
                                     Description = @Name,
                                     PackSize = @Psz,
                                     QRCode = @QR,
                                     Category = @Cat,
                                     ImageFileName = @ImageFileName,
                                     Supplier = @CustomerCode,
                                     Bin = @Location,
                                     Customer = @Cust,
                                     PartA = @PartA,
                                     PartNumber = @PartNo,
                                     Model = @Model{(Nexus.Helpers.DbSchema.HasPartB ? ", PartB = @PartB" : "")}
                                     WHERE (@PtId > 0 AND PartID = @PtId) OR (@PtId = 0 AND PartCode = @OldACode)";

                        using (SqlCommand cmd = new SqlCommand(updateSql, conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@NewACode", newACode);
                            cmd.Parameters.AddWithValue("@Name", name ?? "");
                            cmd.Parameters.AddWithValue("@Psz", psz);
                            cmd.Parameters.AddWithValue("@QR", qrData ?? "");
                            cmd.Parameters.AddWithValue("@Cat", category ?? "GENERAL");
                            cmd.Parameters.AddWithValue("@OldACode", oldACode);
                            cmd.Parameters.AddWithValue("@PtId", ptId);
                            cmd.Parameters.AddWithValue("@ImageFileName", (object)imageFileName ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@CustomerCode", (object)customerCode ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@Location", (object)location ?? DBNull.Value);
                            AddOptional(cmd, "@Cust", customer);
                            AddOptional(cmd, "@PartA", partA);
                            AddOptional(cmd, "@PartNo", partNo);
                            AddOptional(cmd, "@Model", model);
                            AddOptional(cmd, "@PartB", partB);

                            await cmd.ExecuteNonQueryAsync().ConfigureAwait(false);
                        }

                        trans.Commit();
                        return true;
                    }
                    catch (Exception ex)
                    {
                        trans.Rollback();
                        System.Diagnostics.Debug.WriteLine($"Update Error: {ex.Message}");
                        throw;
                    }
                }
            }
        }

        // เพิ่มข้อมูลใหม่ (INSERT)
        // คืน PartID ของสินค้าใหม่ (0 = ไม่สำเร็จ)
        public async Task<int> InsertNewPartAsync(string code, string name, int psz, string qrContent, decimal max, decimal min, string category, string imageFileName, string customerCode, string location,
                                                   string customer = null, string partA = null, string partNo = null, string model = null, string partB = null)
        {
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                await conn.OpenAsync().ConfigureAwait(false);
                using (SqlTransaction trans = conn.BeginTransaction())
                {
                    try
                    {
                        // schema ใหม่ตัด Model/PartACode/PT_NO ออกจาก Nexus.Parts แล้ว - ใช้ค่า @Code (model.PartCode)
                        // เป็นค่า PartCode เพียงตัวเดียว, PT_LOC เปลี่ยนชื่อเป็น Bin, QTY_STK เปลี่ยนเป็น StockQuantity
                        bool hasB = Nexus.Helpers.DbSchema.HasPartB;
                        string insertSql = $@"INSERT INTO Nexus.Parts (
                                        PartCode, Description, PackSize, QRCode, MaxQuantity, MinQuantity, Category,
                                        Bin, StockQuantity, IsActive, IsShowInMaster, ImageFileName,
                                        Supplier, Customer, PartA, PartNumber, Model{(hasB ? ", PartB" : "")}
                                     )
                                     VALUES (
                                        @Code, @Name, @Psz, @QR, @Max, @Min, @Cat,
                                        @Location, 0, 1, 1, @ImageFileName,
                                        @CustomerCode, @Cust, @PartA, @PartNo, @Model{(hasB ? ", @PartB" : "")}
                                     ); SELECT CAST(SCOPE_IDENTITY() AS INT);";

                        using (SqlCommand cmd = new SqlCommand(insertSql, conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@Code", code ?? "");
                            cmd.Parameters.AddWithValue("@Name", name ?? "");
                            cmd.Parameters.AddWithValue("@Psz", psz);
                            cmd.Parameters.AddWithValue("@QR", qrContent ?? "");
                            cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Max", max));
                            cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Min", min));
                            cmd.Parameters.AddWithValue("@Cat", category ?? "GENERAL");
                            cmd.Parameters.AddWithValue("@ImageFileName", (object)imageFileName ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@CustomerCode", (object)customerCode ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@Location", string.IsNullOrWhiteSpace(location) ? "N/A" : location);
                            AddOptional(cmd, "@Cust", customer);
                            AddOptional(cmd, "@PartA", partA);
                            AddOptional(cmd, "@PartNo", partNo);
                            AddOptional(cmd, "@Model", model);
                            AddOptional(cmd, "@PartB", partB);

                            int newId = Convert.ToInt32(await cmd.ExecuteScalarAsync().ConfigureAwait(false));
                            trans.Commit();
                            return newId;
                        }
                    }
                    catch (Exception ex)
                    {
                        trans.Rollback();
                        System.Diagnostics.Debug.WriteLine($"Insert Error: {ex.Message}");
                        return 0;
                    }
                }
            }
        }

        // ช่องว่าง -> NULL
        private static void AddOptional(SqlCommand cmd, string name, string value) =>
            cmd.Parameters.Add(name, SqlDbType.NVarChar, 100).Value = string.IsNullOrWhiteSpace(value) ? (object)DBNull.Value : value.Trim();

        #region === [ Multi-Stock : สินค้านี้อยู่คลังไหนบ้าง ] ===
        // Stock-CHR = IsShowInMaster (แสดงในตารางคลังหลัก - ปุ่ม SHOW/HIDE เดิม) / คลังอื่น = มีแถวใน Nexus.PartStocks

        // 🧲 Coil นี้อยู่ในคลังไหน (Status IN) - null = ไม่อยู่ในคลังใด
        public string CoilInStock(string coilNo)
        {
            if (!Nexus.Helpers.DbSchema.HasCoilRegister || string.IsNullOrWhiteSpace(coilNo)) return null;
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"SELECT TOP 1 s.StockCode FROM Nexus.Coils c JOIN Nexus.Stocks s ON s.StockID = c.StockID
                                              WHERE c.CoilNo = @c AND c.Status = 'IN'", conn))
            {
                cmd.Parameters.AddWithValue("@c", coilNo.Trim());
                conn.Open();
                return cmd.ExecuteScalar() as string;
            }
        }

        // 🧲 เพิ่ม Coil จากหน้า Inventory Registration (MASTER COIL / NUMBER COIL / COIL WEIGHT): Coil เข้าทะเบียนของคลัง
        //    + ยอดคลังของสินค้า + น้ำหนัก Coil / STOCK (COIL) นับใหม่จากทะเบียน (บันทึก CoilMoves "REGISTER")
        public void AddCoil(int ptId, StockModel stock, string coilNo, string master, decimal kg, string userId)
        {
            if (!Nexus.Helpers.DbSchema.HasCoilRegister) throw new InvalidOperationException("ฐานข้อมูลยังไม่มีทะเบียน Coil");
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var trans = conn.BeginTransaction())
                {
                    // สินค้าต้องอยู่ในคลังนั้น (คลังอื่น = มีแถว PartStocks)
                    if (!stock.IsMain)
                        using (var cmd = new SqlCommand(@"IF NOT EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @s AND PartID = @p)
                                                              INSERT INTO Nexus.PartStocks (StockID, PartID, Quantity) VALUES (@s, @p, 0)", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@s", stock.StkId);
                            cmd.Parameters.AddWithValue("@p", ptId);
                            cmd.ExecuteNonQuery();
                        }
                    ScanService.CoilReceive(conn, trans, new ScanService.CoilLabel { CoilNo = coilNo.Trim(), MotherCoil = master }, ptId, stock.StkId, kg, null, userId, "REGISTER");
                    using (var cmd = new SqlCommand(stock.IsMain
                        ? "UPDATE Nexus.Parts SET StockQuantity = ISNULL(StockQuantity, 0) + @q WHERE PartID = @p"
                        : "UPDATE Nexus.PartStocks SET Quantity = ISNULL(Quantity, 0) + @q, UpdatedDate = GETDATE() WHERE StockID = @s AND PartID = @p", conn, trans))
                    {
                        cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@q", kg));
                        cmd.Parameters.AddWithValue("@s", stock.StkId);
                        cmd.Parameters.AddWithValue("@p", ptId);
                        cmd.ExecuteNonQuery();
                    }
                    CoilImportService.RecountCoils(conn, trans, ptId, stock.StkId, stock.IsMain);
                    trans.Commit();
                }
            }
        }

        // ⚖️ น้ำหนักสินค้า (KG) ของคลังที่ไม่นับ Coil (Nexus.Parts.WeightKG) - null = ไม่ได้ใส่
        /// <summary>Stroke / StrokePcs of the given parts (only parts that have a value)</summary>
        public Dictionary<int, (int? Stroke, int? Pcs)> GetStrokes(IEnumerable<int> ids)
        {
            var r = new Dictionary<int, (int?, int?)>();
            if (!Nexus.Helpers.DbSchema.HasPartStroke) return r;
            var list = ids.Distinct().ToList();
            if (list.Count == 0) return r;
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT PartID, Stroke, StrokePcs FROM Nexus.Parts WHERE PartID IN (SELECT CAST(value AS INT) FROM STRING_SPLIT(@ids, ',')) AND (Stroke IS NOT NULL OR StrokePcs IS NOT NULL)", conn))
            {
                cmd.Parameters.AddWithValue("@ids", string.Join(",", list));
                conn.Open();
                using (var rd = cmd.ExecuteReader())
                    while (rd.Read()) r[rd.GetInt32(0)] = (rd.IsDBNull(1) ? (int?)null : rd.GetInt32(1), rd.IsDBNull(2) ? (int?)null : rd.GetInt32(2));
            }
            return r;
        }

        /// <summary>sets Stroke / StrokePcs (null = clear)</summary>
        public void SetStroke(int ptId, int? stroke, int? pcs)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("UPDATE Nexus.Parts SET Stroke = @s, StrokePcs = @c WHERE PartID = @p", conn))
            {
                cmd.Parameters.AddWithValue("@s", (object)stroke ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@c", (object)pcs ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                cmd.ExecuteNonQuery();
            }
        }

        public decimal? GetPartWeight(int ptId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT WeightKG FROM Nexus.Parts WHERE PartID = @p", conn))
            {
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                var v = cmd.ExecuteScalar();
                return v == null || v == DBNull.Value ? (decimal?)null : Convert.ToDecimal(v);
            }
        }

        // 🧲 steel form of STORE-MAT / PANTA parts (Nexus.Parts.SteelForm, script 77): M = COIL · S = SLIT · C = SHEET
        public static readonly IReadOnlyDictionary<string, string> SteelForms = new Dictionary<string, string> { ["M"] = "COIL (M)", ["S"] = "SLIT (S)", ["C"] = "SHEET (C)" };

        public Dictionary<int, string> GetSteelForms()
        {
            var map = new Dictionary<int, string>();
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT PartID, SteelForm FROM Nexus.Parts WHERE SteelForm IS NOT NULL", conn))
            {
                conn.Open();
                using (var r = cmd.ExecuteReader()) while (r.Read()) map[r.GetInt32(0)] = r.GetString(1);
            }
            return map;
        }

        /// <summary>sets the steel form; "" / null = clear · returns the old value (null = was not set)</summary>
        public string SetSteelForm(int ptId, string form)
        {
            form = string.IsNullOrWhiteSpace(form) ? null : form.Trim().ToUpperInvariant();
            if (form != null && !SteelForms.ContainsKey(form)) throw new ArgumentException("STEEL TYPE ต้องเป็น M / S / C");
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("UPDATE Nexus.Parts SET SteelForm = @f OUTPUT deleted.SteelForm WHERE PartID = @p", conn))
            {
                cmd.Parameters.Add(new SqlParameter("@f", SqlDbType.Char, 1) { Value = (object)form ?? DBNull.Value });
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                var old = cmd.ExecuteScalar();
                return old == null || old == DBNull.Value ? null : old.ToString();
            }
        }

        // PartCode of a part (null = no such part)
        /// <summary>(PartCode, PartA, PartB) of a part, null when it does not exist</summary>
        public (string Code, string PartA, string PartB)? GetPartNames(int ptId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT PartCode, PartA, " + (Nexus.Helpers.DbSchema.HasPartB ? "PartB" : "CAST(NULL AS NVARCHAR(50))") + " FROM Nexus.Parts WHERE PartID = @p", conn))
            {
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    return r.Read() ? (r.IsDBNull(0) ? null : r.GetString(0), r.IsDBNull(1) ? null : r.GetString(1), r.IsDBNull(2) ? null : r.GetString(2)) : null;
            }
        }

        public string GetPartCode(int ptId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT PartCode FROM Nexus.Parts WHERE PartID = @p", conn))
            {
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                return cmd.ExecuteScalar() as string;
            }
        }

        // unit of the part (Nexus.Parts.Unit, script 101)
        public static readonly string[] PartUnits = { "KG", "TON", "SHEET", "PCS" };

        public string GetPartUnit(int ptId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT Unit FROM Nexus.Parts WHERE PartID = @p", conn))
            {
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                var v = cmd.ExecuteScalar();
                return v == null || v == DBNull.Value ? null : v.ToString();
            }
        }

        /// <summary>sets the unit; "" / null = clear · returns the old value (null = was not set)</summary>
        public string SetPartUnit(int ptId, string unit)
        {
            unit = string.IsNullOrWhiteSpace(unit) ? null : unit.Trim().ToUpperInvariant();
            if (unit != null && !PartUnits.Contains(unit)) throw new ArgumentException("UNIT ต้องเป็น KG / TON / SHEET / PCS");
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("UPDATE Nexus.Parts SET Unit = @u OUTPUT deleted.Unit WHERE PartID = @p", conn))
            {
                cmd.Parameters.Add(new SqlParameter("@u", SqlDbType.NVarChar, 20) { Value = (object)unit ?? DBNull.Value });
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                var old = cmd.ExecuteScalar();
                return old == null || old == DBNull.Value ? null : old.ToString();
            }
        }

        public void SetPartWeight(int ptId, decimal? kg)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("UPDATE Nexus.Parts SET WeightKG = @w WHERE PartID = @p", conn))
            {
                cmd.Parameters.Add(kg.HasValue ? Nexus.Helpers.QtyParam.Of("@w", kg.Value) : new SqlParameter("@w", DBNull.Value));
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                cmd.ExecuteNonQuery();
            }
        }

        public List<int> GetPartStockIds(string partCode, int ptId = 0)
        {
            var ids = new List<int>();
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"SELECT ps.StockID FROM Nexus.PartStocks ps JOIN Nexus.Parts p ON p.PartID = ps.PartID
                                              WHERE (@pt > 0 AND p.PartID = @pt) OR (@pt = 0 AND p.PartCode = @code)", conn))
            {
                cmd.Parameters.AddWithValue("@code", partCode ?? "");
                cmd.Parameters.AddWithValue("@pt", ptId);
                conn.Open();
                using (var rdr = cmd.ExecuteReader())
                    while (rdr.Read()) ids.Add(Convert.ToInt32(rdr[0]));
            }
            return ids;
        }

        // ตั้งคลังของสินค้า: เพิ่มคลังที่ติ๊ก (ยอดเริ่ม 0) / เอาคลังที่เลิกติ๊กออก เฉพาะที่ยอดเป็น 0
        // คืนรายชื่อคลังที่เอาออกไม่ได้เพราะยังมียอดคงเหลืออยู่ (กันยอดหายเงียบๆ)
        public List<string> SyncPartStocks(string partCode, bool showInMain, IEnumerable<int> otherStkIds, int ptIdKnown = 0)
        {
            var keep = new HashSet<int>(otherStkIds ?? Array.Empty<int>());
            var blocked = new List<string>();

            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var trans = conn.BeginTransaction())
                {
                    int ptId;
                    using (var cmd = new SqlCommand("SELECT TOP 1 PartID FROM Nexus.Parts WHERE (@pt > 0 AND PartID = @pt) OR (@pt = 0 AND PartCode = @code)", conn, trans))
                    {
                        cmd.Parameters.AddWithValue("@code", partCode ?? "");
                        cmd.Parameters.AddWithValue("@pt", ptIdKnown);
                        object r = cmd.ExecuteScalar();
                        if (r == null) { trans.Rollback(); return blocked; }
                        ptId = Convert.ToInt32(r);
                    }

                    using (var cmd = new SqlCommand("UPDATE Nexus.Parts SET MainHidden = CASE WHEN IsShowInMaster = 0 THEN 0 ELSE MainHidden END, IsShowInMaster = @show WHERE PartID = @pt", conn, trans))
                    {
                        cmd.Parameters.AddWithValue("@show", showInMain ? 1 : 0);
                        cmd.Parameters.AddWithValue("@pt", ptId);
                        cmd.ExecuteNonQuery();
                    }

                    // คลังที่มีอยู่ตอนนี้
                    var current = new List<(int StkId, string Code, int Qty)>();
                    using (var cmd = new SqlCommand(@"SELECT ps.StockID, s.StockCode, ps.Quantity FROM Nexus.PartStocks ps
                                                      JOIN Nexus.Stocks s ON s.StockID = ps.StockID WHERE ps.PartID = @pt", conn, trans))
                    {
                        cmd.Parameters.AddWithValue("@pt", ptId);
                        using (var rdr = cmd.ExecuteReader())
                            while (rdr.Read()) current.Add((Convert.ToInt32(rdr[0]), rdr[1].ToString(), Convert.ToInt32(rdr[2])));
                    }

                    foreach (var c in current.Where(c => !keep.Contains(c.StkId)))
                    {
                        if (c.Qty > 0) { blocked.Add($"{c.Code} (คงเหลือ {c.Qty:N0})"); continue; }
                        using (var cmd = new SqlCommand("DELETE FROM Nexus.PartStocks WHERE StockID = @s AND PartID = @pt", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@s", c.StkId);
                            cmd.Parameters.AddWithValue("@pt", ptId);
                            cmd.ExecuteNonQuery();
                        }
                    }

                    foreach (int stkId in keep.Where(id => !current.Any(c => c.StkId == id)))
                    {
                        using (var cmd = new SqlCommand(@"INSERT INTO Nexus.PartStocks (StockID, PartID, Quantity)
                                                          SELECT @s, @pt, 0 WHERE EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockID = @s AND IsMain = 0)", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@s", stkId);
                            cmd.Parameters.AddWithValue("@pt", ptId);
                            cmd.ExecuteNonQuery();
                        }
                    }

                    trans.Commit();
                }
            }
            return blocked;
        }

        #endregion

        // schema ใหม่ตัดคอลัมน์ LAST_GEN_QR ออกจาก Nexus.Parts แล้ว (ไม่ได้ track เวลาที่ generate QR อีกต่อไป)
        // คงฟังก์ชันนี้ไว้เป็น no-op คืนค่า true เพื่อไม่ให้ ViewModel/View ที่เรียกอยู่พัง
        public bool UpdateQRCodeStatus(string partACode)
        {
            return true;
        }

        // 🎯 [แก้ไขจุดบั๊กหลัก] อัปเดต Show/Hide เฉพาะแถวโดยระบุเงื่อนไขด้วย PartCode
        // (schema ใหม่ตัด PartACode ออกแล้ว - partACode ที่รับเข้ามาเป็นค่ามิเรอร์จาก PartCode)
        private static bool HasColumn(SqlDataReader r, string name)
        {
            for (int i = 0; i < r.FieldCount; i++) if (string.Equals(r.GetName(i), name, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        // stkId = คลังที่เลือกในช่องกรอง: คลังอื่น -> SHOW/HIDE ในตารางคลังนั้น / null หรือคลังหลัก -> แสดงในคลังหลัก (เดิม)
        public bool UpdateShowStatus(string partACode, bool isShow, string uid, int? stkId = null, int ptId = 0)
        {
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (SqlTransaction trans = conn.BeginTransaction())
                {
                    try
                    {
                        string sql = @"IF @stk IS NOT NULL AND EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockID = @stk AND IsMain = 0)
                                           UPDATE ps SET IsShow = @IsShow, UpdatedDate = GETDATE() FROM Nexus.PartStocks ps JOIN Nexus.Parts p ON p.PartID = ps.PartID
                                           WHERE ps.StockID = @stk AND ((@PtId > 0 AND p.PartID = @PtId) OR (@PtId = 0 AND p.PartCode = @PartACode))
                                       ELSE
                                           UPDATE Nexus.Parts SET MainHidden = 1 - @IsShow,
                                                  IsShowInMaster = CASE WHEN @IsShow = 1 AND @stk IS NULL THEN 1 ELSE IsShowInMaster END
                                           WHERE (@PtId > 0 AND PartID = @PtId) OR (@PtId = 0 AND PartCode = @PartACode)";
                        using (SqlCommand cmd = new SqlCommand(sql, conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@IsShow", isShow ? 1 : 0);
                            cmd.Parameters.AddWithValue("@PartACode", partACode);
                            cmd.Parameters.AddWithValue("@stk", (object)stkId ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@PtId", ptId);
                            cmd.ExecuteNonQuery();
                        }
                        trans.Commit();
                        return true;
                    }
                    catch (Exception ex)
                    {
                        System.Diagnostics.Debug.WriteLine($"UpdateShowStatus Error: {ex.Message}");
                        trans.Rollback();
                        return false;
                    }
                }
            }
        }

        // 🎯 ลบข้อมูลโดยอ้างอิงผ่าน PartCode (partACode มิเรอร์จาก PartCode)
        public bool DeletePart(string partACode, string uid) => DeletePart(partACode, uid, out _);
        public bool DeletePart(string partACode, string uid, out string error) => DeletePart(partACode, uid, out error, 0);

        // ลบสินค้า: ถ้ายังอยู่ในคลังอื่น (Nexus.PartStocks) และยอดเป็น 0 -> เอาออกจากคลังนั้นให้ในรายการเดียวกัน
        // ถ้าคลังไหนยังมียอดคงเหลือ -> ไม่ลบ และคืนข้อความบอกว่าติดคลังไหน (กันยอดหายเงียบๆ)
        // (ประวัติแสกน Nexus.ScanTransactions / Nexus.MaxMinPartConfigs ฐานข้อมูลลบตามให้เองอยู่แล้ว - FK แบบ CASCADE)
        // ptId > 0 = ลบเฉพาะแถวนั้น (PRODUCT CODE ซ้ำได้) / 0 = ตามรหัสแบบเดิม
        public bool DeletePart(string partACode, string uid, out string error, int ptId)
        {
            error = null;
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (SqlTransaction trans = conn.BeginTransaction())
                {
                    try
                    {
                        var withBalance = new List<string>();
                        using (SqlCommand cmd = new SqlCommand(@"SELECT s.StockCode, ps.Quantity FROM Nexus.PartStocks ps
                                                                 JOIN Nexus.Stocks s ON s.StockID = ps.StockID
                                                                 JOIN Nexus.Parts p ON p.PartID = ps.PartID
                                                                 WHERE ((@PtId > 0 AND p.PartID = @PtId) OR (@PtId = 0 AND p.PartCode = @PartACode)) AND ps.Quantity > 0", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@PartACode", partACode);
                            cmd.Parameters.AddWithValue("@PtId", ptId);
                            using (SqlDataReader rdr = cmd.ExecuteReader())
                                while (rdr.Read()) withBalance.Add($"{rdr[0]} (คงเหลือ {Convert.ToInt32(rdr[1]):N0})");
                        }

                        if (withBalance.Count > 0)
                        {
                            trans.Rollback();
                            error = "สินค้านี้ยังมียอดคงเหลืออยู่ในคลังต่อไปนี้\n\n• " + string.Join("\n• ", withBalance) +
                                    "\n\nกรุณาโอนย้ายหรือตัดยอดให้เป็น 0 ก่อนลบ";
                            return false;
                        }

                        // 🧲 Coil ในทะเบียนของสินค้า: ลงผิดและยังไม่เคยสแกน (มีแค่ REGISTER / IMPORT / EDIT) = ลบไปพร้อมสินค้า
                        //    มี Coil ที่เคยสแกน / ใช้ไปแล้ว = ลบสินค้าไม่ได้ (เก็บประวัติไว้) -> แนะนำให้ซ่อนแทน
                        if (Nexus.Helpers.DbSchema.HasCoilRegister)
                        {
                            var used = new List<string>();
                            using (SqlCommand cmd = new SqlCommand(@"SELECT c.CoilNo, c.Status FROM Nexus.Coils c JOIN Nexus.Parts p ON p.PartID = c.PartID
                                                                     WHERE ((@PtId > 0 AND p.PartID = @PtId) OR (@PtId = 0 AND p.PartCode = @PartACode))
                                                                       AND (c.Status <> 'IN' OR EXISTS (SELECT 1 FROM Nexus.CoilMoves m WHERE m.CoilID = c.CoilID AND m.Action NOT IN ('REGISTER', 'IMPORT', 'EDIT', 'MOVE_LAYOUT')))", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@PartACode", partACode);
                                cmd.Parameters.AddWithValue("@PtId", ptId);
                                using (SqlDataReader rdr = cmd.ExecuteReader())
                                    while (rdr.Read()) used.Add($"{rdr[0]} ({(rdr[1].ToString() == "IN" ? "เคยสแกน" : "ใช้ไปแล้ว")})");
                            }
                            if (used.Count > 0)
                            {
                                trans.Rollback();
                                error = $"สินค้านี้มี Coil ที่มีประวัติการสแกน / ใช้งานแล้ว {used.Count:N0} ม้วน\n\n• " + string.Join("\n• ", used.Take(8)) + (used.Count > 8 ? "\n• ..." : "") +
                                        "\n\nลบสินค้าไม่ได้ (ต้องเก็บประวัติไว้) - กด 👁 ซ่อนรายการแทน";
                                return false;
                            }
                            using (SqlCommand cmd = new SqlCommand(@"DELETE m FROM Nexus.CoilMoves m JOIN Nexus.Coils c ON c.CoilID = m.CoilID JOIN Nexus.Parts p ON p.PartID = c.PartID
                                                                     WHERE (@PtId > 0 AND p.PartID = @PtId) OR (@PtId = 0 AND p.PartCode = @PartACode);
                                                                     DELETE c FROM Nexus.Coils c JOIN Nexus.Parts p ON p.PartID = c.PartID
                                                                     WHERE (@PtId > 0 AND p.PartID = @PtId) OR (@PtId = 0 AND p.PartCode = @PartACode);", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@PartACode", partACode);
                                cmd.Parameters.AddWithValue("@PtId", ptId);
                                cmd.ExecuteNonQuery();
                            }
                        }

                        string sql = @"DELETE ps FROM Nexus.PartStocks ps JOIN Nexus.Parts p ON p.PartID = ps.PartID
                                       WHERE (@PtId > 0 AND p.PartID = @PtId) OR (@PtId = 0 AND p.PartCode = @PartACode);
                                       DELETE FROM Nexus.Parts WHERE (@PtId > 0 AND PartID = @PtId) OR (@PtId = 0 AND PartCode = @PartACode);";
                        using (SqlCommand cmd = new SqlCommand(sql, conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@PartACode", partACode);
                            cmd.Parameters.AddWithValue("@PtId", ptId);
                            cmd.ExecuteNonQuery();
                        }
                        trans.Commit();
                        return true;
                    }
                    catch (Exception ex)
                    {
                        trans.Rollback();
                        error = ex.Message;
                        return false;
                    }
                }
            }
        }

        // 🗑 ADMIN DELETE (Level 1): จำนวนสินค้าในแต่ละคลัง (คลังหลัก = แสดงในคลังหลัก IsShowInMaster)
        public Dictionary<int, int> GetStockPartCounts(IEnumerable<StockModel> stocks)
        {
            var map = new Dictionary<int, int>();
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                foreach (var s in stocks)
                {
                    using (var cmd = new SqlCommand(s.IsMain
                        ? "SELECT COUNT(*) FROM Nexus.Parts WHERE IsShowInMaster = 1"
                        : "SELECT COUNT(*) FROM Nexus.PartStocks WHERE StockID = @s", conn))
                    {
                        cmd.Parameters.AddWithValue("@s", s.StkId);
                        map[s.StkId] = Convert.ToInt32(cmd.ExecuteScalar());
                    }
                }
            }
            return map;
        }

        // 🗑 ADMIN DELETE: ลบสินค้าออกจากระบบทั้งตัว (ทุกคลัง + ประวัติสแกน / Max-Min ของสินค้านั้น) แม้ยังมียอดคงเหลือ
        //   stocks = คลังที่เลือก / ptIds = รายการที่ติ๊ก (null = ทุกสินค้าในคลังที่เลือก)
        //   ลบเฉพาะสินค้าที่อยู่ในคลังที่เลือกเท่านั้น - ทั้งหมดอยู่ใน Transaction เดียว คืนรายการที่ลบ (รหัส | PART A)
        public List<string> AdminDeleteParts(IEnumerable<StockModel> stocks, IEnumerable<int> ptIds) => DeleteInStocks(stocks, ptIds, true).Deleted;

        public class StockDeleteResult
        {
            public List<string> Deleted { get; } = new List<string>();   // ลบออกจากระบบทั้งตัว
            public List<string> Removed { get; } = new List<string>();   // เอาออกเฉพาะคลังที่เลือก (ยังอยู่ในคลังอื่น)
        }

        // 🗑 ลบสินค้าในคลังที่เลือก
        //   admin (Level 1) = ลบออกจากระบบทั้งตัวเสมอ (แบบเดิม)
        //   ผู้ใช้ที่มีสิทธิ์ DEL ของคลัง = สินค้าที่อยู่แค่ในคลังที่เลือก -> ลบทั้งตัว / ยังอยู่คลังอื่น -> เอาออกเฉพาะคลังที่เลือก (ไม่แตะข้อมูลคลังอื่น)
        //   Coil ในทะเบียนของสินค้า / คลังที่ลบ ถูกลบไปด้วย - ทั้งหมดใน Transaction เดียว
        public StockDeleteResult DeleteInStocks(IEnumerable<StockModel> stocks, IEnumerable<int> ptIds, bool admin)
        {
            var stockList = stocks.ToList();
            var res = new StockDeleteResult();
            var deleted = res.Deleted;
            if (stockList.Count == 0) return res;
            bool coilReg = Nexus.Helpers.DbSchema.HasCoilRegister;
            bool mainChosen = stockList.Any(s => s.IsMain);
            string otherIds = string.Join(",", stockList.Where(s => !s.IsMain).Select(s => s.StkId).DefaultIfEmpty(0));

            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var trans = conn.BeginTransaction())
                {
                    try
                    {
                        // สินค้าที่อยู่ในคลังที่เลือก
                        var inStocks = new HashSet<int>();
                        foreach (var s in stockList)
                        {
                            using (var cmd = new SqlCommand(s.IsMain
                                ? "SELECT PartID FROM Nexus.Parts WHERE IsShowInMaster = 1"
                                : "SELECT PartID FROM Nexus.PartStocks WHERE StockID = @s", conn, trans))
                            {
                                cmd.Parameters.AddWithValue("@s", s.StkId);
                                using (var r = cmd.ExecuteReader()) while (r.Read()) inStocks.Add(r.GetInt32(0));
                            }
                        }
                        var targets = ptIds == null ? inStocks.ToList() : ptIds.Where(inStocks.Contains).Distinct().ToList();
                        if (targets.Count == 0) { trans.Rollback(); return res; }

                        using (var cmd = new SqlCommand("CREATE TABLE #del (PartID INT PRIMARY KEY, KeepElsewhere BIT NOT NULL DEFAULT 0)", conn, trans)) cmd.ExecuteNonQuery();
                        foreach (var chunk in targets.Select((id, i) => new { id, i }).GroupBy(x => x.i / 900))
                        {
                            using (var cmd = new SqlCommand("INSERT INTO #del (PartID) VALUES " + string.Join(",", chunk.Select(x => $"({x.id})")), conn, trans))
                                cmd.ExecuteNonQuery();
                        }
                        // ผู้ใช้ทั่วไป: สินค้าที่ยังอยู่คลังอื่น (คลังอื่นที่ไม่ได้เลือก / คลังหลักที่ไม่ได้เลือก) = เอาออกเฉพาะคลังที่เลือก
                        if (!admin)
                            using (var cmd = new SqlCommand($@"
                                UPDATE d SET KeepElsewhere = 1 FROM #del d
                                WHERE EXISTS (SELECT 1 FROM Nexus.PartStocks ps WHERE ps.PartID = d.PartID AND ps.StockID NOT IN ({otherIds}))
                                   OR ({(mainChosen ? "0" : "1")} = 1 AND EXISTS (SELECT 1 FROM Nexus.Parts p WHERE p.PartID = d.PartID AND p.IsShowInMaster = 1))", conn, trans))
                                cmd.ExecuteNonQuery();

                        using (var cmd = new SqlCommand("SELECT p.PartCode, ISNULL(p.PartA, ''), d.KeepElsewhere FROM Nexus.Parts p JOIN #del d ON d.PartID = p.PartID ORDER BY p.PartCode", conn, trans))
                        using (var r = cmd.ExecuteReader())
                            while (r.Read())
                            {
                                string name = r.GetString(1).Length > 0 ? $"{r.GetString(0)} | {r.GetString(1)}" : r.GetString(0);
                                if (r.GetBoolean(2)) res.Removed.Add(name); else deleted.Add(name);
                            }

                        string coilAll = coilReg ? @"
                            DELETE m FROM Nexus.CoilMoves m JOIN Nexus.Coils c ON c.CoilID = m.CoilID JOIN #del d ON d.PartID = c.PartID AND d.KeepElsewhere = 0;
                            DELETE c FROM Nexus.Coils c JOIN #del d ON d.PartID = c.PartID AND d.KeepElsewhere = 0;" : "";
                        string mainStk = string.Join(",", stockList.Where(s => s.IsMain).Select(s => s.StkId).DefaultIfEmpty(0));
                        string coilHere = coilReg ? $@"
                            DELETE m FROM Nexus.CoilMoves m JOIN Nexus.Coils c ON c.CoilID = m.CoilID JOIN #del d ON d.PartID = c.PartID AND d.KeepElsewhere = 1 WHERE c.StockID IN ({otherIds},{mainStk});
                            DELETE c FROM Nexus.Coils c JOIN #del d ON d.PartID = c.PartID AND d.KeepElsewhere = 1 WHERE c.StockID IN ({otherIds},{mainStk});" : "";
                        using (var cmd = new SqlCommand(coilAll + coilHere + $@"
                            DELETE ps FROM Nexus.PartStocks ps JOIN #del d ON d.PartID = ps.PartID AND d.KeepElsewhere = 0;
                            DELETE p FROM Nexus.Parts p JOIN #del d ON d.PartID = p.PartID AND d.KeepElsewhere = 0;
                            DELETE ps FROM Nexus.PartStocks ps JOIN #del d ON d.PartID = ps.PartID AND d.KeepElsewhere = 1 WHERE ps.StockID IN ({otherIds});
                            {(mainChosen ? "UPDATE p SET IsShowInMaster = 0, MainHidden = 0 FROM Nexus.Parts p JOIN #del d ON d.PartID = p.PartID AND d.KeepElsewhere = 1;" : "")}
                            DROP TABLE #del;", conn, trans) { CommandTimeout = 300 })
                            cmd.ExecuteNonQuery();

                        trans.Commit();
                    }
                    catch
                    {
                        trans.Rollback();
                        throw;
                    }
                }
            }
            return res;
        }

        // 🎯 ตรวจสอบค่าซ้ำในระบบผ่าน PartCode (partACode มิเรอร์จาก PartCode)
        // ซ้ำจริง = PRODUCT CODE + PART A + PART B เหมือนกัน (ตรงกับ UX_MST_PART_CODE_PARTA · STORE-WIP ใช้ '-' แยกกันด้วย PART B · 53_StoreSub_PartB_From_ERP.sql)
        // PartID of the row CheckDuplicateCodeAsync matched (same PRODUCT CODE + PART A + PART B)
        public int FindPartId(string partACode, string partA, string partB, string partNo = null)
        {
            using (IDbConnection db = new SqlConnection(_connectionString))
                return db.ExecuteScalar<int?>("SELECT TOP 1 PartID FROM Nexus.Parts WHERE " + SamePartSql + " ORDER BY PartID", SameParams(partACode, partA, partB, partNo)) ?? 0;
        }

        // Part is in (and visible in) this stock: main = IsShowInMaster, other = PartStocks row with IsShow = 1
        public void ShowInStock(int ptId, StockModel stock)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(stock.IsMain
                ? "UPDATE Nexus.Parts SET IsShowInMaster = 1, MainHidden = 0 WHERE PartID = @p"
                : @"IF EXISTS (SELECT 1 FROM Nexus.PartStocks WHERE StockID = @s AND PartID = @p)
                        UPDATE Nexus.PartStocks SET IsShow = 1, UpdatedDate = GETDATE() WHERE StockID = @s AND PartID = @p AND ISNULL(IsShow, 1) = 0
                    ELSE INSERT INTO Nexus.PartStocks (StockID, PartID, Quantity) VALUES (@s, @p, 0)", conn))
            {
                cmd.Parameters.AddWithValue("@s", stock.StkId);
                cmd.Parameters.AddWithValue("@p", ptId);
                conn.Open();
                cmd.ExecuteNonQuery();
            }
        }

        // same part = same PRODUCT CODE + PART A + PART B ("-" counts as empty) · PRODUCT CODE "-" with no PART A / B also compares PART NO
        private static string SamePartSql => @"PartCode = @PartACode AND ISNULL(NULLIF(LTRIM(RTRIM(PartA)), '-'), '') = @PartA"
            + (Nexus.Helpers.DbSchema.HasPartB ? " AND ISNULL(NULLIF(LTRIM(RTRIM(PartB)), '-'), '') = @PartB" : "")
            + " AND (@PartACode <> '-' OR @PartA <> '' OR @PartB <> '' OR ISNULL(NULLIF(LTRIM(RTRIM(PartNumber)), '-'), '') = @PartNo)";
        private static Dapper.DynamicParameters SameParams(string code, string a, string b, string no)
        {
            static string N(string v) { v = (v ?? "").Trim(); return v == "-" ? "" : v; }
            var p = new Dapper.DynamicParameters();
            p.Add("PartACode", (code ?? "").Trim()); p.Add("PartA", N(a)); p.Add("PartB", N(b)); p.Add("PartNo", N(no));
            return p;
        }

        public async Task<bool> CheckDuplicateCodeAsync(string partACode, string partA = null, int exceptPtId = 0, string partB = null, string partNo = null)
        {
            using (IDbConnection db = new SqlConnection(_connectionString))
            {
                var p = SameParams(partACode, partA, partB, partNo);
                p.Add("Except", exceptPtId);
                int count = await db.ExecuteScalarAsync<int>("SELECT COUNT(1) FROM Nexus.Parts WHERE " + SamePartSql + " AND PartID <> @Except", p).ConfigureAwait(false);
                return count > 0;
            }
        }
    }
}