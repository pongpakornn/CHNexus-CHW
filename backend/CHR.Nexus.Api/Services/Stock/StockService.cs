using ClosedXML.Excel;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Models;
using System;
using System.Collections.Generic;
using System.Data;
using System.Globalization;
using System.IO;
using System.Linq;

namespace Nexus.Services
{
    // คลังสินค้า (Nexus.Stocks), รูปแบบบาร์โค้ด Supplier (Nexus.BarcodeFormats), โอนย้าย และ Import Excel
    // ตาราง/SP ทั้งหมดอยู่ใน Database/MultiStock.sql
    public class StockService
    {
        private readonly string _connectionString = GlobalConfig.ConnStr;

        #region === [ Stocks ] ===

        // ฐานที่ยังไม่รัน Update_20261006.sql -> AllowDecimal = 0 (จำนวนเต็ม) แทนที่จะ Error
        private static string StockColumns => @"
            s.StockID, s.StockCode, s.StockName, s.Unit, s.IsMain, s.UseMaxMin,
            s.ShowColImage, s.ShowColCode, s.ShowColName, s.ShowColQuantity, s.ShowColRemark,
            s.InPickList, s.InSupplier, s.InSystemQR, s.InExcel,
            s.OutPickList, s.OutSupplier, s.OutSystemQR, s.SortNo,
            s.GroupBy, s.MaxMinBasis, s.ShowColCustomer, s.ShowColPartA, s.ShowColPartNumber, s.ShowColStockBox, s.ShowColStockPcs,
            s.ShowColNo, s.ShowColModel, s.OutExcel, "
            + (Nexus.Helpers.DbSchema.HasAllowDecimal ? "s.AllowDecimal" : "CAST(0 AS BIT) AS AllowDecimal")
            + (Nexus.Helpers.DbSchema.HasLiveSource ? ", s.LiveSource" : ", CAST(NULL AS NVARCHAR(30)) AS LiveSource")
            + (Nexus.Helpers.DbSchema.HasCountCoil ? ", s.CountCoil" : ", CAST(0 AS BIT) AS CountCoil")
            + (Nexus.Helpers.DbSchema.HasColumnOrder ? ", s.ColumnOrder" : ", CAST(NULL AS NVARCHAR(300)) AS ColumnOrder")
            + (Nexus.Helpers.DbSchema.HasCoilRows ? ", s.ShowCoilRows, s.CoilRowColumns" : ", CAST(NULL AS BIT) AS ShowCoilRows, CAST(NULL AS NVARCHAR(200)) AS CoilRowColumns")
            + (Nexus.Helpers.DbSchema.HasMaxMinDecimal ? ", s.MaxMinDecimal" : ", CAST(NULL AS BIT) AS MaxMinDecimal")
            + (Nexus.Helpers.DbSchema.HasCardStyle ? ", s.CardStyle" : ", CAST(NULL AS NVARCHAR(10)) AS CardStyle")
            + (Nexus.Helpers.DbSchema.HasPartB ? ", s.ShowColPartB" : ", CAST(0 AS BIT) AS ShowColPartB")
            + (Nexus.Helpers.DbSchema.HasNotSetButton ? ", s.NotSetButton" : ", CAST(0 AS BIT) AS NotSetButton")
            + (Nexus.Helpers.DbSchema.HasStockType ? ", s.StockType" : ", CAST(NULL AS NVARCHAR(20)) AS StockType")
            + (Nexus.Helpers.DbSchema.HasSupplierImport ? ", s.InSupplierImport" : ", CAST(0 AS BIT) AS InSupplierImport")
            + (Nexus.Helpers.DbSchema.HasShowManageStock ? ", s.ShowManageStock" : ", CAST(1 AS BIT) AS ShowManageStock")
            + (Nexus.Helpers.DbSchema.HasPentaPicking ? ", s.PentaPicking" : ", CAST(0 AS BIT) AS PentaPicking")
            + (Nexus.Helpers.DbSchema.HasCountUnit ? ", s.CountUnit" : ", CAST(NULL AS NVARCHAR(10)) AS CountUnit")
            + (Nexus.Helpers.DbSchema.HasStockGroup ? ", s.StockGroup" : ", CAST(NULL AS NVARCHAR(30)) AS StockGroup")
            + (Nexus.Helpers.DbSchema.HasSharePartsFrom ? ", s.SharePartsFrom" : ", CAST(NULL AS NVARCHAR(200)) AS SharePartsFrom")
            + (Nexus.Helpers.DbSchema.HasFlowTo ? ", s.FlowTo" : ", CAST(NULL AS NVARCHAR(50)) AS FlowTo")
            + (Nexus.Helpers.DbSchema.HasManageMenus ? ", s.ManageMenus" : ", CAST(NULL AS NVARCHAR(100)) AS ManageMenus");

        // คลังทั้งหมด (คลังหลักอยู่บนสุด) พร้อมจำนวนรายการสินค้าในแต่ละคลัง
        // ⚡ แคชรายการคลังร่วมกันทุกคน (อายุสูงสุด 5 วินาที) · ทุกจุดที่บันทึก / แก้ / ลบคลังเรียก InvalidateStocks() ทันที
        //    ส่งสำเนาให้ผู้เรียกเสมอ (ผู้เรียกแก้ค่าในรายการได้โดยไม่กระทบแคช) · _stkVer กันโหลดเก่าที่ค้างอยู่เขียนทับหลังล้างแคช
        private static readonly object _stkLock = new object();
        private static List<StockModel> _stkCache;
        private static DateTime _stkAt;
        private static int _stkVer;
        private static readonly TimeSpan StkMaxAge = TimeSpan.FromSeconds(5);

        public static void InvalidateStocks()
        {
            lock (_stkLock) { _stkVer++; _stkCache = null; }
        }

        public List<StockModel> GetStocks()
        {
            int ver;
            lock (_stkLock)
            {
                if (_stkCache != null && DateTime.UtcNow - _stkAt < StkMaxAge) return _stkCache.Select(s => s.Clone()).ToList();
                ver = _stkVer;
            }
            var list = LoadStocks();
            lock (_stkLock)
            {
                if (ver == _stkVer) { _stkCache = list.Select(s => s.Clone()).ToList(); _stkAt = DateTime.UtcNow; }
            }
            return list;
        }

        private List<StockModel> LoadStocks()
        {
            var list = new List<StockModel>();
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                string sql = $@"SELECT {StockColumns}, ISNULL(v.ItemCount, 0) AS ItemCount
                                FROM Nexus.Stocks s
                                LEFT JOIN Nexus.vw_StockSummary v ON v.StockID = s.StockID
                                ORDER BY s.SortNo, s.StockCode";
                using (var cmd = new SqlCommand(sql, conn))
                using (var rdr = cmd.ExecuteReader())
                {
                    while (rdr.Read())
                    {
                        var s = ReadStock(rdr);
                        s.ItemCount = Convert.ToInt32(rdr["ItemCount"]);
                        list.Add(s);
                    }
                }
                LoadFormatIds(conn, list);
            }
            foreach (var s in list) s.FlowFrom = list.FirstOrDefault(x => x.FlowTo != null && string.Equals(x.FlowTo, s.Code, StringComparison.OrdinalIgnoreCase))?.Code;
            return list;
        }

        // Stock order (Admin Level 1): ids in display order -> SortNo 1..n, one transaction
        public void SetOrder(IReadOnlyList<int> ids)
        {
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var tr = conn.BeginTransaction())
                {
                    for (int i = 0; i < ids.Count; i++)
                        using (var cmd = new SqlCommand("UPDATE Nexus.Stocks SET SortNo = @n WHERE StockID = @id", conn, tr))
                        {
                            cmd.Parameters.AddWithValue("@n", i + 1);
                            cmd.Parameters.AddWithValue("@id", ids[i]);
                            cmd.ExecuteNonQuery();
                        }
                    tr.Commit();
                }
            }
            InvalidateStocks();
        }

        public StockModel GetStock(int stkId) => GetStocks().FirstOrDefault(s => s.StkId == stkId);

        // 🧾 PR SETTINGS: คลังที่แสกนออกแล้วสร้าง PR อัตโนมัติ (Nexus.Stocks.AutoPR - Database/PRView.sql)
        public Dictionary<int, bool> GetPrAutoMap()
        {
            var map = new Dictionary<int, bool>();
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var chk = new SqlCommand("SELECT COL_LENGTH('Nexus.Stocks', 'AutoPR')", conn))
                    if (chk.ExecuteScalar() == DBNull.Value)
                        throw new InvalidOperationException("ฐานข้อมูลยังไม่รองรับการตั้งค่า PR อัตโนมัติ กรุณารัน Database/PRView.sql");

                using (var cmd = new SqlCommand("SELECT StockID, AutoPR FROM Nexus.Stocks", conn))
                using (var rdr = cmd.ExecuteReader())
                    while (rdr.Read()) map[Convert.ToInt32(rdr[0])] = Convert.ToBoolean(rdr[1]);
            }
            return map;
        }

        public void SetPrAuto(Dictionary<int, bool> map, string userId)
        {
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var trans = conn.BeginTransaction())
                {
                    foreach (var kv in map)
                    {
                        using (var cmd = new SqlCommand("UPDATE Nexus.Stocks SET AutoPR = @on, UpdatedBy = @u, UpdatedDate = GETDATE() WHERE StockID = @id", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@on", kv.Value);
                            cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@id", kv.Key);
                            cmd.ExecuteNonQuery();
                        }
                    }
                    trans.Commit();
                    InvalidateStocks();
                }
            }
        }

        // 📊 SETUP EXCEL PATH: ไฟล์ Excel + ช่องที่ลงข้อมูลของแต่ละคลัง (Nexus.Stocks.PRExportPath / PRExcelMap / PRExcelStartRow - Update_20261017.sql)
        public Dictionary<int, PRExcelLayout> GetPrExcelLayouts()
        {
            var map = new Dictionary<int, PRExcelLayout>();
            if (!Nexus.Helpers.DbSchema.HasPrStock) return map;
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT StockID, PRExportPath, PRExcelMap, PRExcelStartRow FROM Nexus.Stocks", conn))
            {
                conn.Open();
                using (var rdr = cmd.ExecuteReader())
                    while (rdr.Read())
                    {
                        string mapText = rdr[2] == DBNull.Value ? null : rdr[2].ToString();
                        map[Convert.ToInt32(rdr[0])] = new PRExcelLayout
                        {
                            StockId = Convert.ToInt32(rdr[0]),
                            Path = rdr[1] == DBNull.Value ? "" : rdr[1].ToString(),
                            StartRow = rdr[3] == DBNull.Value ? 4 : Math.Max(1, Convert.ToInt32(rdr[3])),
                            Entries = string.IsNullOrWhiteSpace(mapText) ? PRExcelLayout.DefaultEntries() : PRExcelLayout.Parse(mapText)
                        };
                    }
            }
            return map;
        }

        public void SavePrExcelLayout(PRExcelLayout l, string userId)
        {
            if (!Nexus.Helpers.DbSchema.HasPrStock)
                throw new InvalidOperationException("ฐานข้อมูลยังไม่รองรับ SETUP EXCEL PATH กรุณารัน Database/Update_20261017.sql");
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand(@"UPDATE Nexus.Stocks SET PRExportPath = @p, PRExcelMap = @m, PRExcelStartRow = @r, UpdatedBy = @u, UpdatedDate = GETDATE()
                                              WHERE StockID = @id", conn))
            {
                cmd.Parameters.AddWithValue("@p", string.IsNullOrWhiteSpace(l.Path) ? (object)DBNull.Value : l.Path.Trim());
                cmd.Parameters.AddWithValue("@m", l.MapText);
                cmd.Parameters.AddWithValue("@r", l.StartRow);
                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@id", l.StockId);
                conn.Open();
                cmd.ExecuteNonQuery();
                InvalidateStocks();
            }
        }

        // คลังที่เปิดเก็บ PR (PR SETTINGS) - ตัวเลือกคลังในหน้า PR
        public List<StockModel> GetPrStocks()
        {
            var auto = GetPrAutoMap();
            return GetStocks().Where(s => auto.TryGetValue(s.StkId, out bool on) && on).ToList();
        }

        public StockModel GetMainStock() => GetStocks().FirstOrDefault(s => s.IsMain);

        private static StockModel ReadStock(SqlDataReader rdr)
        {
            return new StockModel
            {
                StkId = Convert.ToInt32(rdr["StockID"]),
                Code = rdr["StockCode"].ToString(),
                Name = rdr["StockName"].ToString(),
                Unit = rdr["Unit"].ToString(),
                IsMain = Convert.ToBoolean(rdr["IsMain"]),
                UseMaxMin = Convert.ToBoolean(rdr["UseMaxMin"]),
                ColImage = Convert.ToBoolean(rdr["ShowColImage"]),
                ColCode = Convert.ToBoolean(rdr["ShowColCode"]),
                ColName = Convert.ToBoolean(rdr["ShowColName"]),
                ColQty = Convert.ToBoolean(rdr["ShowColQuantity"]),
                ColRemark = Convert.ToBoolean(rdr["ShowColRemark"]),
                InPickList = Convert.ToBoolean(rdr["InPickList"]),
                InSupplier = Convert.ToBoolean(rdr["InSupplier"]),
                InSysQr = Convert.ToBoolean(rdr["InSystemQR"]),
                InExcel = Convert.ToBoolean(rdr["InExcel"]),
                OutPickList = Convert.ToBoolean(rdr["OutPickList"]),
                OutSupplier = Convert.ToBoolean(rdr["OutSupplier"]),
                OutSysQr = Convert.ToBoolean(rdr["OutSystemQR"]),
                SortNo = Convert.ToInt32(rdr["SortNo"]),
                GroupBy = rdr["GroupBy"].ToString(),
                MaxMinBasis = rdr["MaxMinBasis"].ToString(),
                ColCustomer = Convert.ToBoolean(rdr["ShowColCustomer"]),
                ColPartA = Convert.ToBoolean(rdr["ShowColPartA"]),
                ColPartB = Convert.ToBoolean(rdr["ShowColPartB"]),
                ColPartNo = Convert.ToBoolean(rdr["ShowColPartNumber"]),
                ColStockBox = Convert.ToBoolean(rdr["ShowColStockBox"]),
                ColStockPcs = Convert.ToBoolean(rdr["ShowColStockPcs"]),
                ColNo = Convert.ToBoolean(rdr["ShowColNo"]),
                ColModel = Convert.ToBoolean(rdr["ShowColModel"]),
                OutExcel = Convert.ToBoolean(rdr["OutExcel"]),
                AllowDecimal = Convert.ToBoolean(rdr["AllowDecimal"]),
                LiveSource = rdr["LiveSource"] == DBNull.Value ? null : rdr["LiveSource"].ToString(),
                CountCoil = Convert.ToBoolean(rdr["CountCoil"]),
                ColumnOrder = rdr["ColumnOrder"] == DBNull.Value ? null : rdr["ColumnOrder"].ToString(),
                ShowCoilRowsSetting = rdr["ShowCoilRows"] == DBNull.Value ? (bool?)null : Convert.ToBoolean(rdr["ShowCoilRows"]),
                CoilRowColumns = rdr["CoilRowColumns"] == DBNull.Value ? null : rdr["CoilRowColumns"].ToString(),
                MaxMinDecimalSetting = rdr["MaxMinDecimal"] == DBNull.Value ? (bool?)null : Convert.ToBoolean(rdr["MaxMinDecimal"]),
                CardStyleSetting = rdr["CardStyle"] == DBNull.Value ? null : rdr["CardStyle"].ToString(),
                NotSetButton = Convert.ToBoolean(rdr["NotSetButton"]),
                StockType = rdr["StockType"] == DBNull.Value ? null : rdr["StockType"].ToString(),
                InSupplierImport = Convert.ToBoolean(rdr["InSupplierImport"]),
                ShowManageStock = Convert.ToBoolean(rdr["ShowManageStock"]),
                PentaPicking = Convert.ToBoolean(rdr["PentaPicking"]),
                CountUnit = rdr["CountUnit"] == DBNull.Value ? null : rdr["CountUnit"].ToString(),
                StockGroup = rdr["StockGroup"] == DBNull.Value ? null : rdr["StockGroup"].ToString(),
                SharePartsFrom = rdr["SharePartsFrom"] == DBNull.Value ? null : rdr["SharePartsFrom"].ToString(),
                FlowTo = rdr["FlowTo"] == DBNull.Value ? null : rdr["FlowTo"].ToString(),
                ManageMenus = rdr["ManageMenus"] == DBNull.Value ? null : rdr["ManageMenus"].ToString()
            };
        }

        private static void LoadFormatIds(SqlConnection conn, List<StockModel> stocks)
        {
            using (var cmd = new SqlCommand("SELECT StockID, FormatID FROM Nexus.StockBarcodeFormats", conn))
            using (var rdr = cmd.ExecuteReader())
            {
                var byId = stocks.ToDictionary(s => s.StkId);
                while (rdr.Read())
                {
                    if (byId.TryGetValue(Convert.ToInt32(rdr["StockID"]), out var s))
                        s.FormatIds.Add(Convert.ToInt32(rdr["FormatID"]));
                }
            }
        }

        public bool IsStockCodeTaken(string code, int exceptStkId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT COUNT(1) FROM Nexus.Stocks WHERE StockCode = @code AND StockID <> @id", conn))
            {
                cmd.Parameters.AddWithValue("@code", code.Trim());
                cmd.Parameters.AddWithValue("@id", exceptStkId);
                conn.Open();
                return Convert.ToInt32(cmd.ExecuteScalar()) > 0;
            }
        }

        // สร้างคลังใหม่ + ผูกรูปแบบบาร์โค้ด + ให้สิทธิ์ VIEW ผู้ใช้ทุกคน (Nexus.sp_Stock_GrantViewAll) ใน Transaction เดียว
        public int CreateStock(StockModel s, string userId)
        {
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var trans = conn.BeginTransaction())
                {
                    string sql = @"
                        INSERT INTO Nexus.Stocks (StockCode, StockName, Unit, IsMain, UseMaxMin,
                            ShowColImage, ShowColCode, ShowColName, ShowColQuantity, ShowColRemark,
                            InPickList, InSupplier, InSystemQR, InExcel, OutPickList, OutSupplier, OutSystemQR,
                            GroupBy, MaxMinBasis, ShowColCustomer, ShowColPartA, ShowColPartB, ShowColPartNumber, ShowColStockBox, ShowColStockPcs, ShowColNo, ShowColModel, OutExcel, AllowDecimal, CountCoil, ColumnOrder, ShowCoilRows, CoilRowColumns, MaxMinDecimal, CardStyle, NotSetButton, StockType, InSupplierImport, ShowManageStock, PentaPicking, CountUnit, StockGroup, SharePartsFrom, FlowTo, ManageMenus,
                            SortNo, CreatedBy)
                        VALUES (@code, @name, @unit, 0, @maxmin,
                            @cimg, @ccode, @cname, @cqty, @crmk,
                            @ipl, @isup, @isys, @ixls, @opl, @osup, @osys,
                            @grp, @mmb, @ccust, @cparta, @cpartb, @cpartno, @cbox, @cpcs, @cno, @cmodel, @oxls, @dec, @coil, @corder, @csub, @ccols, @mmdec, @card, @nset, @stype, @supimp, @showmng, @pentapk, @cunit, @sgrp, @share, @flowto, @mmenus,
                            (SELECT ISNULL(MAX(SortNo), 0) + 1 FROM Nexus.Stocks), @uid);
                        SELECT CAST(SCOPE_IDENTITY() AS INT);";
                    if (!Nexus.Helpers.DbSchema.HasAllowDecimal) sql = sql.Replace(" AllowDecimal,", "").Replace(" @dec,", "");
                    if (!Nexus.Helpers.DbSchema.HasCountCoil) sql = sql.Replace(" CountCoil,", "").Replace(" @coil,", "");
                    if (!Nexus.Helpers.DbSchema.HasColumnOrder) sql = sql.Replace(" ColumnOrder,", "").Replace(" @corder,", "");
                    if (!Nexus.Helpers.DbSchema.HasCoilRows) sql = sql.Replace(" ShowCoilRows, CoilRowColumns,", "").Replace(" @csub, @ccols,", "");
                    if (!Nexus.Helpers.DbSchema.HasMaxMinDecimal) sql = sql.Replace(" MaxMinDecimal,", "").Replace(" @mmdec,", "");
                    if (!Nexus.Helpers.DbSchema.HasCardStyle) sql = sql.Replace(" CardStyle,", "").Replace(" @card,", "");
                    if (!Nexus.Helpers.DbSchema.HasNotSetButton) sql = sql.Replace(" NotSetButton,", "").Replace(" @nset,", "");
                    if (!Nexus.Helpers.DbSchema.HasPartB) sql = sql.Replace(" ShowColPartB,", "").Replace(" @cpartb,", "");
                    if (!Nexus.Helpers.DbSchema.HasStockType) sql = sql.Replace(" StockType,", "").Replace(" @stype,", "");
                    if (!Nexus.Helpers.DbSchema.HasSupplierImport) sql = sql.Replace(" InSupplierImport,", "").Replace(" @supimp,", "");
                    if (!Nexus.Helpers.DbSchema.HasShowManageStock) sql = sql.Replace(" ShowManageStock,", "").Replace(" @showmng,", "");
                    if (!Nexus.Helpers.DbSchema.HasPentaPicking) sql = sql.Replace(" PentaPicking,", "").Replace(" @pentapk,", "");
                    if (!Nexus.Helpers.DbSchema.HasCountUnit) sql = sql.Replace(" CountUnit,", "").Replace(" @cunit,", "");
                    if (!Nexus.Helpers.DbSchema.HasStockGroup) sql = sql.Replace(" StockGroup,", "").Replace(" @sgrp,", "");
                    if (!Nexus.Helpers.DbSchema.HasSharePartsFrom) sql = sql.Replace(" SharePartsFrom,", "").Replace(" @share,", "");
                    if (!Nexus.Helpers.DbSchema.HasFlowTo) sql = sql.Replace(" FlowTo,", "").Replace(" @flowto,", "");
                    if (!Nexus.Helpers.DbSchema.HasManageMenus) sql = sql.Replace(" ManageMenus,", "").Replace(" @mmenus,", "");

                    int newId;
                    using (var cmd = new SqlCommand(sql, conn, trans))
                    {
                        AddStockParams(cmd, s);
                        cmd.Parameters.AddWithValue("@uid", userId);
                        newId = (int)cmd.ExecuteScalar();
                    }

                    SaveFormatLinks(conn, trans, newId, s.FormatIds);

                    using (var cmd = new SqlCommand("Nexus.sp_Stock_GrantViewAll", conn, trans) { CommandType = CommandType.StoredProcedure })
                    {
                        cmd.Parameters.AddWithValue("@StkId", newId);
                        cmd.ExecuteNonQuery();
                    }

                    trans.Commit();
                    InvalidateStocks();
                    s.StkId = newId;
                    // โฟลเดอร์รูปของคลังใหม่ (1. Image Stock\<รหัสคลัง>) - Network ไม่พร้อมก็ไม่กระทบการสร้างคลัง (สร้างอีกทีตอนอัปโหลดรูป)
                    try { Nexus.Helpers.ImagePaths.EnsureStockFolder(s.Code); }
                    catch (Exception ex) { System.Diagnostics.Debug.WriteLine($"EnsureStockFolder: {ex.Message}"); }
                    return newId;
                }
            }
        }

        public void UpdateStock(StockModel s, string userId)
        {
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var trans = conn.BeginTransaction())
                {
                    // รหัสคลังเดิม (ก่อนแก้) ใช้เปลี่ยนชื่อสิทธิ์
                    string oldCode;
                    using (var cmd = new SqlCommand("SELECT StockCode FROM Nexus.Stocks WHERE StockID = @id", conn, trans))
                    {
                        cmd.Parameters.AddWithValue("@id", s.StkId);
                        oldCode = cmd.ExecuteScalar()?.ToString();
                    }

                    string sql = @"
                        UPDATE Nexus.Stocks SET
                            StockCode = @code, StockName = @name, Unit = @unit, UseMaxMin = @maxmin,
                            ShowColImage = @cimg, ShowColCode = @ccode, ShowColName = @cname, ShowColQuantity = @cqty, ShowColRemark = @crmk,
                            InPickList = @ipl, InSupplier = @isup, InSystemQR = @isys, InExcel = @ixls,
                            OutPickList = @opl, OutSupplier = @osup, OutSystemQR = @osys,
                            GroupBy = @grp, MaxMinBasis = @mmb, ShowColCustomer = @ccust, ShowColPartA = @cparta, ShowColPartB = @cpartb,
                            ShowColPartNumber = @cpartno, ShowColStockBox = @cbox, ShowColStockPcs = @cpcs,
                                 ShowColNo = @cno, ShowColModel = @cmodel, OutExcel = @oxls, AllowDecimal = @dec, CountCoil = @coil, ColumnOrder = @corder, ShowCoilRows = @csub, CoilRowColumns = @ccols, MaxMinDecimal = @mmdec, CardStyle = @card, NotSetButton = @nset, StockType = @stype, InSupplierImport = @supimp, ShowManageStock = @showmng, PentaPicking = @pentapk, CountUnit = @cunit, StockGroup = @sgrp, SharePartsFrom = @share, FlowTo = @flowto, ManageMenus = @mmenus,
                            UpdatedBy = @uid, UpdatedDate = GETDATE()
                        WHERE StockID = @id";
                    if (!Nexus.Helpers.DbSchema.HasAllowDecimal) sql = sql.Replace(" AllowDecimal = @dec,", "");
                    if (!Nexus.Helpers.DbSchema.HasCountCoil) sql = sql.Replace(" CountCoil = @coil,", "");
                    if (!Nexus.Helpers.DbSchema.HasColumnOrder) sql = sql.Replace(" ColumnOrder = @corder,", "");
                    if (!Nexus.Helpers.DbSchema.HasCoilRows) sql = sql.Replace(" ShowCoilRows = @csub, CoilRowColumns = @ccols,", "");
                    if (!Nexus.Helpers.DbSchema.HasMaxMinDecimal) sql = sql.Replace(" MaxMinDecimal = @mmdec,", "");
                    if (!Nexus.Helpers.DbSchema.HasCardStyle) sql = sql.Replace(" CardStyle = @card,", "");
                    if (!Nexus.Helpers.DbSchema.HasNotSetButton) sql = sql.Replace(" NotSetButton = @nset,", "");
                    if (!Nexus.Helpers.DbSchema.HasPartB) sql = sql.Replace(" ShowColPartB = @cpartb,", "");
                    if (!Nexus.Helpers.DbSchema.HasStockType) sql = sql.Replace(" StockType = @stype,", "");
                    if (!Nexus.Helpers.DbSchema.HasSupplierImport) sql = sql.Replace(" InSupplierImport = @supimp,", "");
                    if (!Nexus.Helpers.DbSchema.HasShowManageStock) sql = sql.Replace(" ShowManageStock = @showmng,", "");
                    if (!Nexus.Helpers.DbSchema.HasPentaPicking) sql = sql.Replace(" PentaPicking = @pentapk,", "");
                    if (!Nexus.Helpers.DbSchema.HasCountUnit) sql = sql.Replace(" CountUnit = @cunit,", "");
                    if (!Nexus.Helpers.DbSchema.HasStockGroup) sql = sql.Replace(" StockGroup = @sgrp,", "");
                    if (!Nexus.Helpers.DbSchema.HasSharePartsFrom) sql = sql.Replace(" SharePartsFrom = @share,", "");
                    if (!Nexus.Helpers.DbSchema.HasFlowTo) sql = sql.Replace(" FlowTo = @flowto,", "");
                    if (!Nexus.Helpers.DbSchema.HasManageMenus) sql = sql.Replace(" ManageMenus = @mmenus,", "");

                    using (var cmd = new SqlCommand(sql, conn, trans))
                    {
                        AddStockParams(cmd, s);
                        cmd.Parameters.AddWithValue("@uid", userId);
                        cmd.Parameters.AddWithValue("@id", s.StkId);
                        cmd.ExecuteNonQuery();
                    }

                    // สิทธิ์ของคลังใช้รหัสคลังเป็น SystemID -> เปลี่ยนรหัสคลังแล้วต้องเปลี่ยนชื่อสิทธิ์ตามใน Transaction เดียวกัน
                    if (!string.IsNullOrEmpty(oldCode) && !string.Equals(oldCode, s.Code.Trim(), StringComparison.Ordinal))
                    {
                        using (var cmd = new SqlCommand("UPDATE Nexus.Permissions SET SystemID = @new WHERE SystemID = @old", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@new", s.Code.Trim());
                            cmd.Parameters.AddWithValue("@old", oldCode);
                            cmd.ExecuteNonQuery();
                        }
                    }

                    using (var cmd = new SqlCommand("DELETE FROM Nexus.StockBarcodeFormats WHERE StockID = @id", conn, trans))
                    {
                        cmd.Parameters.AddWithValue("@id", s.StkId);
                        cmd.ExecuteNonQuery();
                    }
                    SaveFormatLinks(conn, trans, s.StkId, s.FormatIds);

                    trans.Commit();
                    InvalidateStocks();
                }
            }
        }

        private static void AddStockParams(SqlCommand cmd, StockModel s)
        {
            cmd.Parameters.AddWithValue("@code", s.Code.Trim());
            cmd.Parameters.AddWithValue("@name", s.Name.Trim());
            cmd.Parameters.AddWithValue("@unit", string.IsNullOrWhiteSpace(s.Unit) ? "KG" : s.Unit.Trim());
            cmd.Parameters.AddWithValue("@maxmin", s.UseMaxMin);
            cmd.Parameters.AddWithValue("@cimg", s.ColImage);
            cmd.Parameters.AddWithValue("@ccode", s.ColCode);
            cmd.Parameters.AddWithValue("@cname", s.ColName);
            cmd.Parameters.AddWithValue("@cqty", s.ColQty);
            cmd.Parameters.AddWithValue("@crmk", s.ColRemark);
            cmd.Parameters.AddWithValue("@ipl", s.InPickList);
            cmd.Parameters.AddWithValue("@isup", s.InSupplier);
            cmd.Parameters.AddWithValue("@isys", s.InSysQr);
            cmd.Parameters.AddWithValue("@ixls", s.InExcel);
            cmd.Parameters.AddWithValue("@opl", s.OutPickList);
            cmd.Parameters.AddWithValue("@osup", s.OutSupplier);
            cmd.Parameters.AddWithValue("@osys", s.OutSysQr);
            cmd.Parameters.AddWithValue("@grp", s.GroupCode);
            cmd.Parameters.AddWithValue("@mmb", s.MaxMinInBox ? "BOX" : s.MaxMinInCoil ? "COIL" : "UNIT");
            cmd.Parameters.AddWithValue("@ccust", s.ColCustomer);
            cmd.Parameters.AddWithValue("@cparta", s.ColPartA);
            cmd.Parameters.AddWithValue("@cpartb", s.ColPartB);
            cmd.Parameters.AddWithValue("@cpartno", s.ColPartNo);
            cmd.Parameters.AddWithValue("@cbox", s.ColStockBox);
            cmd.Parameters.AddWithValue("@cpcs", s.ColStockPcs);
            cmd.Parameters.AddWithValue("@cno", s.ColNo);
            cmd.Parameters.AddWithValue("@cmodel", s.ColModel);
            cmd.Parameters.AddWithValue("@oxls", s.OutExcel);
            cmd.Parameters.AddWithValue("@dec", s.AllowDecimal);
            cmd.Parameters.AddWithValue("@coil", s.CountCoil);
            cmd.Parameters.AddWithValue("@corder", string.IsNullOrWhiteSpace(s.ColumnOrder) ? (object)DBNull.Value : s.ColumnOrder);
            cmd.Parameters.AddWithValue("@csub", (object)s.ShowCoilRowsSetting ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@mmdec", (object)s.MaxMinDecimalSetting ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@card", string.IsNullOrWhiteSpace(s.CardStyleSetting) ? (object)DBNull.Value : s.CardStyleSetting);
            cmd.Parameters.AddWithValue("@ccols", string.IsNullOrWhiteSpace(s.CoilRowColumns) ? (object)DBNull.Value : s.CoilRowColumns);
            cmd.Parameters.AddWithValue("@nset", s.NotSetButton);
            cmd.Parameters.AddWithValue("@stype", string.IsNullOrWhiteSpace(s.StockType) ? (object)DBNull.Value : s.StockType);
            cmd.Parameters.AddWithValue("@supimp", s.InSupplierImport);
            cmd.Parameters.AddWithValue("@showmng", s.ShowManageStock);
            cmd.Parameters.AddWithValue("@pentapk", s.PentaPicking);
            cmd.Parameters.AddWithValue("@cunit", s.CountUnit is "LOT" or "TAG" ? s.CountUnit : (object)DBNull.Value);
            cmd.Parameters.AddWithValue("@sgrp", s.StockGroup is "COATING" ? s.StockGroup : (object)DBNull.Value);
            cmd.Parameters.AddWithValue("@share", (object)StockModel.NormShare(s.SharePartsFrom, s.Code) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@flowto", string.IsNullOrWhiteSpace(s.FlowTo) ? (object)DBNull.Value : s.FlowTo);
            cmd.Parameters.AddWithValue("@mmenus", (object)StockModel.NormManageMenus(s.ManageMenus, s.CountCoil) ?? DBNull.Value);
        }

        private static void SaveFormatLinks(SqlConnection conn, SqlTransaction trans, int stkId, IEnumerable<int> fmtIds)
        {
            foreach (int fmtId in (fmtIds ?? Enumerable.Empty<int>()).Distinct())
            {
                using (var cmd = new SqlCommand("INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) VALUES (@s, @f)", conn, trans))
                {
                    cmd.Parameters.AddWithValue("@s", stkId);
                    cmd.Parameters.AddWithValue("@f", fmtId);
                    cmd.ExecuteNonQuery();
                }
            }
        }

        // ลบคลังและข้อมูลทั้งหมดของคลังนั้น (Nexus.sp_Stock_Delete บังคับเหตุผล + เก็บหลักฐานใน Nexus.StockDeleteLogs)
        public void DeleteStock(int stkId, string reason, string userId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("Nexus.sp_Stock_Delete", conn) { CommandType = CommandType.StoredProcedure })
            {
                cmd.Parameters.AddWithValue("@StkId", stkId);
                cmd.Parameters.AddWithValue("@Reason", reason ?? "");
                cmd.Parameters.AddWithValue("@UserId", userId);
                conn.Open();
                cmd.ExecuteNonQuery();
                InvalidateStocks();
            }
        }

        #endregion

        #region === [ Barcode Formats ] ===

        public List<BarcodeFormatModel> GetFormats(bool activeOnly = false)
        {
            var list = new List<BarcodeFormatModel>();
            using (var conn = new SqlConnection(_connectionString))
            {
                string sql = @"SELECT FormatID, FormatName, Delimiter, CodePosition, AltCodePosition, QuantityPosition, MinFields, SampleText, IsActive, SourceStockID,
                                      DelimiterMode, TrimChars, CodePrefix, CodeCut, MatchStart, MatchEnd, MatchBy, NameFields"
                               + (Nexus.Helpers.DbSchema.HasCoilRegister ? ", CoilNoPosition, MotherCoilPosition" : ", CAST(NULL AS INT) AS CoilNoPosition, CAST(NULL AS INT) AS MotherCoilPosition") + @"
                               FROM Nexus.BarcodeFormats" + (activeOnly ? " WHERE IsActive = 1" : "") + " ORDER BY FormatName";
                using (var cmd = new SqlCommand(sql, conn))
                {
                    conn.Open();
                    using (var rdr = cmd.ExecuteReader())
                    {
                        while (rdr.Read())
                        {
                            list.Add(new BarcodeFormatModel
                            {
                                FmtId = Convert.ToInt32(rdr["FormatID"]),
                                Name = rdr["FormatName"].ToString(),
                                Delimiter = rdr["Delimiter"].ToString(),
                                CodePos = Convert.ToInt32(rdr["CodePosition"]),
                                AltCodePos = rdr["AltCodePosition"] == DBNull.Value ? (int?)null : Convert.ToInt32(rdr["AltCodePosition"]),
                                QtyPos = rdr["QuantityPosition"] == DBNull.Value ? (int?)null : Convert.ToInt32(rdr["QuantityPosition"]),
                                MinFields = Convert.ToInt32(rdr["MinFields"]),
                                SampleText = rdr["SampleText"] == DBNull.Value ? "" : rdr["SampleText"].ToString(),
                                IsActive = Convert.ToBoolean(rdr["IsActive"]),
                                SourceStkId = rdr["SourceStockID"] == DBNull.Value ? (int?)null : Convert.ToInt32(rdr["SourceStockID"]),
                                DelimMode = rdr["DelimiterMode"].ToString(),
                                TrimChars = rdr["TrimChars"] == DBNull.Value ? null : rdr["TrimChars"].ToString(),
                                CodePrefix = rdr["CodePrefix"].ToString(),
                                CodeCut = rdr["CodeCut"] == DBNull.Value ? (int?)null : Convert.ToInt32(rdr["CodeCut"]),
                                MatchStart = rdr["MatchStart"] == DBNull.Value ? null : rdr["MatchStart"].ToString(),
                                MatchEnd = rdr["MatchEnd"] == DBNull.Value ? null : rdr["MatchEnd"].ToString(),
                                MatchBy = rdr["MatchBy"] == DBNull.Value ? "CODE" : rdr["MatchBy"].ToString(),
                                NameFields = rdr["NameFields"] == DBNull.Value ? null : rdr["NameFields"].ToString(),
                                CoilNoPos = rdr["CoilNoPosition"] == DBNull.Value ? (int?)null : Convert.ToInt32(rdr["CoilNoPosition"]),
                                MotherCoilPos = rdr["MotherCoilPosition"] == DBNull.Value ? (int?)null : Convert.ToInt32(rdr["MotherCoilPosition"])
                            });
                        }
                    }
                }
            }
            return list;
        }

        public List<BarcodeFormatModel> GetFormatsForStock(StockModel stock)
        {
            if (stock == null || stock.FormatIds.Count == 0) return new List<BarcodeFormatModel>();
            return GetFormats(activeOnly: true).Where(f => stock.FormatIds.Contains(f.FmtId)).ToList();
        }

        public int SaveFormat(BarcodeFormatModel f, string userId)
        {
            using (var conn = new SqlConnection(_connectionString))
            {
                string sql = f.FmtId == 0
                    ? @"INSERT INTO Nexus.BarcodeFormats (FormatName, Delimiter, CodePosition, AltCodePosition, QuantityPosition, MinFields, SampleText, IsActive, SourceStockID, CreatedBy,
                                                     DelimiterMode, TrimChars, CodePrefix, CodeCut, MatchStart, MatchEnd, MatchBy, NameFields, CoilNoPosition, MotherCoilPosition)
                        VALUES (@name, @delim, @code, @alt, @qty, @min, @sample, @active, @src, @uid, @dmode, @trim, @cpre, @ccut, @mstart, @mend, @mby, @nfld, @cpos, @mpos);
                        SELECT CAST(SCOPE_IDENTITY() AS INT);"
                    : @"UPDATE Nexus.BarcodeFormats SET FormatName = @name, Delimiter = @delim, CodePosition = @code, AltCodePosition = @alt,
                            QuantityPosition = @qty, MinFields = @min, SampleText = @sample, IsActive = @active, SourceStockID = @src,
                            DelimiterMode = @dmode, TrimChars = @trim, CodePrefix = @cpre, CodeCut = @ccut, MatchStart = @mstart, MatchEnd = @mend,
                            MatchBy = @mby, NameFields = @nfld, CoilNoPosition = @cpos, MotherCoilPosition = @mpos, UpdatedBy = @uid, UpdatedDate = GETDATE()
                        WHERE FormatID = @id;
                        SELECT @id;";

                using (var cmd = new SqlCommand(sql, conn))
                {
                    cmd.Parameters.AddWithValue("@id", f.FmtId);
                    cmd.Parameters.AddWithValue("@name", f.Name.Trim());
                    cmd.Parameters.AddWithValue("@delim", f.Delimiter);
                    cmd.Parameters.AddWithValue("@code", f.CodePos);
                    cmd.Parameters.AddWithValue("@alt", (object)f.AltCodePos ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@qty", (object)f.QtyPos ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@min", f.MinFields);
                    cmd.Parameters.AddWithValue("@sample", (object)f.SampleText ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@active", f.IsActive);
                    cmd.Parameters.AddWithValue("@src", (object)f.SourceStkId ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@dmode", string.IsNullOrEmpty(f.DelimMode) ? "CHAR" : f.DelimMode);
                    cmd.Parameters.AddWithValue("@trim", string.IsNullOrEmpty(f.TrimChars) ? (object)DBNull.Value : f.TrimChars);
                    cmd.Parameters.AddWithValue("@cpre", string.IsNullOrEmpty(f.CodePrefix) ? "NONE" : f.CodePrefix);
                    cmd.Parameters.AddWithValue("@ccut", (object)f.CodeCut ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@mstart", string.IsNullOrWhiteSpace(f.MatchStart) ? (object)DBNull.Value : f.MatchStart.Trim());
                    cmd.Parameters.AddWithValue("@mend", string.IsNullOrWhiteSpace(f.MatchEnd) ? (object)DBNull.Value : f.MatchEnd.Trim());
                    cmd.Parameters.AddWithValue("@mby", BarcodeFormatModel.CleanMatchBy(f.MatchBy));   // keep PARTA / PARTB / PCODE ... (was NAME / CODE only: a UI save reset StoreWIP PARTB)
                    cmd.Parameters.AddWithValue("@nfld", string.IsNullOrWhiteSpace(f.NameFields) ? (object)DBNull.Value : f.NameFields.Trim());
                    cmd.Parameters.AddWithValue("@uid", userId);
                    cmd.Parameters.AddWithValue("@cpos", (object)f.CoilNoPos ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@mpos", (object)f.MotherCoilPos ?? DBNull.Value);
                    if (!Nexus.Helpers.DbSchema.HasCoilRegister)
                        cmd.CommandText = cmd.CommandText.Replace(", CoilNoPosition, MotherCoilPosition)", ")").Replace(", @cpos, @mpos)", ")").Replace("CoilNoPosition = @cpos, MotherCoilPosition = @mpos, ", "");
                    conn.Open();
                    f.FmtId = Convert.ToInt32(cmd.ExecuteScalar());
                    return f.FmtId;
                }
            }
        }

        public void DeleteFormat(int fmtId)
        {
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("DELETE FROM Nexus.BarcodeFormats WHERE FormatID = @id", conn))
            {
                cmd.Parameters.AddWithValue("@id", fmtId);
                conn.Open();
                cmd.ExecuteNonQuery();
                InvalidateStocks();
            }
        }

        #endregion

        #region === [ Import Excel ] ===

        // หัวคอลัมน์ที่รองรับ (ไม่สนตัวพิมพ์เล็ก/ใหญ่ ช่องว่าง จุด วงเล็บ) - แบบฟอร์มจริงยังรอสรุป
        // จึงค้นหาหัวตารางเองจาก 10 แถวแรก แทนการล็อกตำแหน่งคอลัมน์ตายตัว
        private static readonly string[] CodeHeaders = { "PDCODE", "PARTCODE", "PRODUCTCODE", "CODE", "PTCODE", "ITEMCODE", "รหัสสินค้า", "รหัส" };
        private static readonly string[] QtyHeaders = { "QTY", "QUANTITY", "QTYKG", "QTYPCS", "STOCKKG", "STOCKPCS", "STOCKUNIT", "KG", "จำนวน", "ยอด", "น้ำหนัก" };

        private static string NormalizeHeader(string h) =>
            new string((h ?? "").Where(c => !char.IsWhiteSpace(c) && c != '.' && c != '(' && c != ')' && c != '_' && c != '-').ToArray()).ToUpperInvariant();

        public List<StockImportRow> ReadImportExcel(string filePath)
        {
            if (!File.Exists(filePath)) throw new FileNotFoundException("ไม่พบไฟล์ที่เลือก", filePath);

            var rows = new List<StockImportRow>();
            // เปิดแบบแชร์ได้ กันกรณีไฟล์ยังเปิดค้างอยู่ใน Excel
            using (var fs = new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            using (var wb = new XLWorkbook(fs))
            {
                var ws = wb.Worksheet(1);
                int codeCol = 0, qtyCol = 0, headerRow = 0;

                foreach (var row in ws.RowsUsed().Take(10))
                {
                    foreach (var cell in row.CellsUsed())
                    {
                        string h = NormalizeHeader(cell.GetString());
                        if (codeCol == 0 && CodeHeaders.Contains(h)) codeCol = cell.Address.ColumnNumber;
                        else if (qtyCol == 0 && QtyHeaders.Contains(h)) qtyCol = cell.Address.ColumnNumber;
                    }
                    if (codeCol > 0 && qtyCol > 0) { headerRow = row.RowNumber(); break; }
                    codeCol = qtyCol = 0;
                }

                if (headerRow == 0)
                    throw new InvalidDataException("ไม่พบหัวคอลัมน์ในไฟล์ Excel\nต้องมีคอลัมน์ \"PD CODE\" และ \"QTY\" (อยู่ใน 10 แถวแรกของชีทแรก)");

                int lastRow = ws.LastRowUsed()?.RowNumber() ?? headerRow;
                for (int r = headerRow + 1; r <= lastRow; r++)
                {
                    string code = ws.Cell(r, codeCol).GetString().Trim();
                    string qtyText = ws.Cell(r, qtyCol).GetString().Trim();
                    if (string.IsNullOrEmpty(code) && string.IsNullOrEmpty(qtyText)) continue;

                    var item = new StockImportRow { RowNumber = r, Code = code };
                    if (string.IsNullOrEmpty(code))
                        item.Error = "ไม่มีรหัสสินค้า";
                    else if (!decimal.TryParse(qtyText, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal q) &&
                             !decimal.TryParse(qtyText, NumberStyles.Number, CultureInfo.CurrentCulture, out q))
                        item.Error = $"จำนวนไม่ถูกต้อง ({qtyText})";
                    else if (q <= 0)
                        item.Error = "จำนวนต้องมากกว่า 0";
                    else
                        item.Qty = q;

                    rows.Add(item);
                }
            }

            ValidateImportRows(rows);
            return rows;
        }

        // จับคู่รหัสในไฟล์กับ Nexus.Parts (PartCode หรือช่อง QR Code ที่ลงทะเบียนไว้)
        private void ValidateImportRows(List<StockImportRow> rows)
        {
            var pending = rows.Where(r => string.IsNullOrEmpty(r.Error)).ToList();
            if (pending.Count == 0) return;

            var lookup = new Dictionary<string, (int Id, string Code)>(StringComparer.OrdinalIgnoreCase);
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT PartID, LTRIM(RTRIM(PartCode)) AS PartCode, LTRIM(RTRIM(ISNULL(QRCode, ''))) AS QRCode FROM Nexus.Parts WHERE IsActive = 1", conn))
            {
                conn.Open();
                using (var rdr = cmd.ExecuteReader())
                {
                    while (rdr.Read())
                    {
                        int id = Convert.ToInt32(rdr["PartID"]);
                        string code = rdr["PartCode"].ToString();
                        string qr = rdr["QRCode"].ToString();
                        lookup[code] = (id, code);
                        if (!string.IsNullOrEmpty(qr) && !lookup.ContainsKey(qr)) lookup[qr] = (id, code);
                    }
                }
            }

            foreach (var r in pending)
            {
                if (lookup.TryGetValue(r.Code, out var part)) { r.PartId = part.Id; r.PartCode = part.Code; }
                else r.Error = "ไม่พบรหัสสินค้านี้ในระบบ (ยังไม่ได้ลงทะเบียน)";
            }
        }

        // บวกจำนวนเพิ่มจากยอดเดิม (เดิม 100 + Import 100 = 200) ทุกแถวใน Transaction เดียว - พังแถวเดียวยกเลิกทั้งไฟล์
        // คลังที่เปิด DECIMAL QTY เก็บทศนิยม (3 ตำแหน่ง) / คลังอื่นปัดเป็นจำนวนเต็มที่ใกล้ที่สุดเหมือนเดิม
        public (int Items, decimal TotalQty) ApplyImport(int stkId, List<StockImportRow> rows, string fileName, string userId)
        {
            bool dec = IsDecimalStock(stkId);
            var valid = rows.Where(r => r.IsValid)
                            .GroupBy(r => r.PartId)
                            .Select(g => new { PartId = g.Key, PartCode = g.First().PartCode, Qty = Nexus.Helpers.Qty.Round(g.Sum(x => x.Qty), dec) })
                            .Where(x => x.Qty > 0)
                            .ToList();
            if (valid.Count == 0) return (0, 0);

            Guid batch = Guid.NewGuid();
            using (var conn = new SqlConnection(_connectionString))
            {
                conn.Open();
                using (var trans = conn.BeginTransaction())
                {
                    foreach (var v in valid)
                    {
                        decimal newBal;
                        using (var cmd = new SqlCommand("Nexus.sp_Stock_AddQty", conn, trans) { CommandType = CommandType.StoredProcedure })
                        {
                            cmd.Parameters.AddWithValue("@StkId", stkId);
                            cmd.Parameters.AddWithValue("@PtId", v.PartId);
                            cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@Qty", v.Qty));
                            var outBal = cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@NewBal", 0m));
                            outBal.Direction = ParameterDirection.Output;
                            cmd.ExecuteNonQuery();
                            newBal = Nexus.Helpers.Qty.Read(outBal.Value);
                        }

                        using (var cmd = new SqlCommand(@"INSERT INTO Nexus.StockImports (BatchID, StockID, PartID, PartCode, Quantity, BalanceAfter, FileName, UserID)
                                                          VALUES (@b, @s, @p, @c, @q, @bal, @f, @u)", conn, trans))
                        {
                            cmd.Parameters.AddWithValue("@b", batch);
                            cmd.Parameters.AddWithValue("@s", stkId);
                            cmd.Parameters.AddWithValue("@p", v.PartId);
                            cmd.Parameters.AddWithValue("@c", v.PartCode);
                            cmd.Parameters.AddWithValue("@q", v.Qty);
                            cmd.Parameters.AddWithValue("@bal", newBal);
                            cmd.Parameters.AddWithValue("@f", (object)fileName ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@u", userId);
                            cmd.ExecuteNonQuery();
                        }
                    }
                    trans.Commit();
                    InvalidateStocks();   // จำนวนรายการสินค้าในคลังเปลี่ยน
                }
            }
            return (valid.Count, valid.Sum(v => v.Qty));
        }

        // คลังนี้เปิด DECIMAL QTY ไหม
        public bool IsDecimalStock(int stkId)
        {
            if (!Nexus.Helpers.DbSchema.HasAllowDecimal) return false;
            using (var conn = new SqlConnection(_connectionString))
            using (var cmd = new SqlCommand("SELECT AllowDecimal FROM Nexus.Stocks WHERE StockID = @s", conn))
            {
                cmd.Parameters.AddWithValue("@s", stkId);
                conn.Open();
                object v = cmd.ExecuteScalar();
                return v != null && v != DBNull.Value && Convert.ToBoolean(v);
            }
        }

        #endregion
    }
}
