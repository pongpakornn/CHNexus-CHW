using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Models;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace Nexus.Services
{
    public class StoreProductService
    {
        #region === [ Multi-Stock ] ===
        // อ่านข้อมูล: ทุกคลัง (รวมคลังหลัก) อ่านจาก Nexus.vw_StockMonitoring (WHERE StkId) ซึ่งมีคอลัมน์เสริม
        //   CUSTOMER / PART A / PART NO / STOCK BOX / STOCK PCS / GroupKey - แถวของคลังหลักเหมือน Nexus.vw_StoreMonitoring เดิม
        //   (ถ้ายังไม่ได้รัน Database/MultiStock.sql -> StkId = 0 -> ใช้ฟังก์ชันเดิมด้านล่าง)
        // แก้ไขข้อมูล: คลังหลัก = Nexus.Parts (ฟังก์ชันเดิม) / คลังอื่น = Nexus.PartStocks

        private static bool IsOtherStock(StockModel stock) => stock != null && !stock.IsMain;
        private static bool UseStockView(StockModel stock) => stock != null && stock.StkId > 0;

        // flowView (flow-first stocks only, นนท์ 2026-12-03): "SENT" = parts out at coating (sent > 0) · "WAIT" = still here (qty > 0) · "" = both
        public List<StoreProductModel> GetProducts(StockModel stock, string searchKeyword, string category, string filterType, int skip, int take, string flowView = "")
        {
            if (!UseStockView(stock)) return GetProducts(searchKeyword, category, filterType, skip, take);
            // hidden products are not listed here at all (show them again in Master Data > Product Control)
            return QueryProducts("Nexus.vw_StockMonitoring", stock.StkId, searchKeyword, category, filterType, skip, take, stock.AllowDecimal, stock.MaxMinDecimal, stock, flowView);
        }

        // ---- coating flow (script 89): per part OUT of the first stock / IN of the next stock (scans, not cancelled) ----
        // @fa = first stock id (OUT scans), @fb = next stock id (IN scans); one grouped query filtered by StockID + TransactionType
        //    IN at the next stock that was cut from ANOTHER stock (StockTransfers SCAN row, FromStockID <> first) is not a coating return -> not counted
        //    (SUM cannot hold a subquery -> OUTER APPLY sets os.o = 1 on such rows)
        private static string OtherSrcApply => Nexus.Helpers.DbSchema.HasTransferScanTx
            ? " OUTER APPLY (SELECT TOP 1 1 AS o FROM Nexus.StockTransfers st WHERE st.ScanTransactionID = t.TransactionID AND st.FromStockID <> @fa) os"
            : " OUTER APPLY (SELECT CAST(NULL AS INT) AS o) os";
        //    one-stock flow (script 131, @fa = @fb, e.g. STORE-OUTS): "done" = RETURN scans at the same stock instead of IN at the next one
        internal const string FlowDoneSql = "StockID = @fb AND ((@fa <> @fb AND TransactionType = 'IN' AND os.o IS NULL) OR (@fa = @fb AND TransactionType = 'RETURN'))";
        //    one-stock flow READY OUT (READYOUT scan at the same stock) takes the ready amount away: subtracted from BOTH sums
        //    -> ready (done) = RETURN - READYOUT, sent = OUT - RETURN unchanged
        internal const string FlowReadyOutSql = "@fa = @fb AND StockID = @fa AND TransactionType = 'READYOUT'";
        private static string FlowSumsSql => @"SELECT PartID,
                SUM(CASE WHEN StockID = @fa AND TransactionType = 'OUT' THEN Quantity WHEN " + FlowReadyOutSql + @" THEN -Quantity ELSE 0 END) AS OutFirst,
                SUM(CASE WHEN " + FlowDoneSql + @" THEN Quantity WHEN " + FlowReadyOutSql + @" THEN -Quantity ELSE 0 END) AS InNext
            FROM Nexus.ScanTransactions t" + OtherSrcApply + @"
            WHERE ISNULL(IsCancelled, 0) = 0 AND ((StockID = @fa AND TransactionType = 'OUT') OR (StockID = @fb AND TransactionType IN ('IN', 'RETURN')) OR (" + FlowReadyOutSql + @"))
            GROUP BY PartID";

        // stock id of the NEXT stock when this stock starts a flow (FlowTo), else 0
        internal static int FlowNextId(StockModel s)
        {
            if (s == null || string.IsNullOrEmpty(s.FlowTo)) return 0;
            return new StockService().GetStocks().FirstOrDefault(x => string.Equals(x.Code, s.FlowTo, StringComparison.OrdinalIgnoreCase))?.StkId ?? 0;
        }

        // hide completed parts of a flow-first stock: keep QtyStkb > 0 OR still out (OUT > IN at the next stock)
        // one-stock flow (self = FlowTo is its own code): never hide a product, every view shows its own quantity (STORE-OUTS)
        public static string FlowHideSql(int nextId, string view = "", bool self = false) => nextId == 0 || self ? ""
            : view == "SENT" ? $"AND PartID IN (SELECT PartID FROM ({FlowSumsSql}) f WHERE OutFirst > InNext) "
            : view == "WAIT" ? "AND ISNULL(QtyStkb, 0) > 0 "
            : $"AND (ISNULL(QtyStkb, 0) > 0 OR PartID IN (SELECT PartID FROM ({FlowSumsSql}) f WHERE OutFirst > InNext)) ";

        internal static Dictionary<int, (decimal Out, decimal In)> LoadFlowSums(SqlConnection conn, int firstId, int nextId)
        {
            var d = new Dictionary<int, (decimal, decimal)>();
            using (var cmd = new SqlCommand(FlowSumsSql, conn))
            {
                cmd.Parameters.AddWithValue("@fa", firstId);
                cmd.Parameters.AddWithValue("@fb", nextId);
                using (var r = cmd.ExecuteReader())
                    while (r.Read()) d[Convert.ToInt32(r[0])] = (Convert.ToDecimal(r[1]), Convert.ToDecimal(r[2]));
            }
            return d;
        }

        // detail of one part in a flow pair (null = part unknown): atFirst / sent / done / stage + last IN-first / OUT-first / IN-next dates
        public object GetFlowDetail(StockModel first, StockModel next, int partId)
        {
            using (var conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                conn.Open();
                string code = null, partB = null, name = null;
                using (var c = new SqlCommand("SELECT PartCode, " + (Nexus.Helpers.DbSchema.HasPartB ? "PartB" : "CAST(NULL AS NVARCHAR(100))") + ", Description FROM Nexus.Parts WHERE PartID = @p", conn))
                {
                    c.Parameters.AddWithValue("@p", partId);
                    using (var r = c.ExecuteReader())
                    {
                        if (!r.Read()) return null;
                        code = r[0]?.ToString(); partB = r[1] == DBNull.Value ? null : r[1].ToString(); name = r[2]?.ToString();
                    }
                }
                decimal atFirst = 0, outFirst = 0, inNext = 0;
                DateTime? lastIn = null, lastOut = null, lastDone = null;
                const string ret = FlowDoneSql;   // same rule as FlowSumsSql: IN cut from another stock is not a return · one-stock flow = RETURN
                using (var c = new SqlCommand(@"
                    SELECT ISNULL((SELECT SUM(Quantity) FROM Nexus.PartStocks WHERE StockID = @fa AND PartID = @p), 0),
                           ISNULL(SUM(CASE WHEN StockID = @fa AND TransactionType = 'OUT' THEN Quantity WHEN " + FlowReadyOutSql + @" THEN -Quantity END), 0),
                           ISNULL(SUM(CASE WHEN " + ret + @" THEN Quantity WHEN " + FlowReadyOutSql + @" THEN -Quantity END), 0),
                           MAX(CASE WHEN StockID = @fa AND TransactionType = 'IN' THEN TransactionDate END),
                           MAX(CASE WHEN StockID = @fa AND TransactionType = 'OUT' THEN TransactionDate END),
                           MAX(CASE WHEN " + ret + @" THEN TransactionDate END)
                    FROM Nexus.ScanTransactions t" + OtherSrcApply + @"
                    WHERE PartID = @p AND ISNULL(IsCancelled, 0) = 0 AND (StockID = @fa OR (StockID = @fb AND TransactionType = 'IN'))", conn))
                {
                    c.Parameters.AddWithValue("@p", partId);
                    c.Parameters.AddWithValue("@fa", first.StkId);
                    c.Parameters.AddWithValue("@fb", next.StkId);
                    using (var r = c.ExecuteReader())
                        if (r.Read())
                        {
                            atFirst = Convert.ToDecimal(r[0]); outFirst = Convert.ToDecimal(r[1]); inNext = Convert.ToDecimal(r[2]);
                            lastIn = r[3] as DateTime?; lastOut = r[4] as DateTime?; lastDone = r[5] as DateTime?;
                        }
                }
                var (stage, sent, done) = FlowOf(atFirst, outFirst, inNext);
                string iso(DateTime? d) => d?.ToString("s");
                return new
                {
                    first = new { code = first.Code, name = first.Name }, next = new { code = next.Code, name = next.Name },
                    part = new { partId, partCode = code, partB, partName = name },
                    atFirst, sent, done, stage, lastIn = iso(lastIn), lastOut = iso(lastOut), lastDone = iso(lastDone)
                };
            }
        }

        public static (int Stage, decimal Sent, decimal Done) FlowOf(decimal atFirst, decimal outFirst, decimal inNext)
        {
            decimal sent = Math.Max(0, outFirst - inNext);
            return (atFirst > 0 ? 1 : sent > 0 ? 2 : 3, sent, inNext);
        }

        // Search box suggestions: coils of this stock (NUMBER COIL / MASTER COIL, Status IN) + products by code / name. Max 10 rows.
        public List<(string Text, string Kind, string Sub)> SearchSuggest(StockModel stock, string q)
        {
            var list = new List<(string, string, string)>();
            if (!UseStockView(stock) || string.IsNullOrWhiteSpace(q)) return list;
            using (var conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                conn.Open();
                // read the (heavy) view once per keystroke; the coil query and every branch below run over #s on this same connection
                //   no parameters here: a parameterized batch runs in sp_executesql and #s would be dropped when it ends (bugs 18-20); StkId is an int
                using (var pre = new SqlCommand("DROP TABLE IF EXISTS #s; SELECT PartID, PartCode, PartName, PartA, PartNo, Customer, Model, Category, Supplier, Bin, Remark, PackSize INTO #s FROM Nexus.vw_StockMonitoring WITH (NOLOCK) WHERE StkId = " + stock.StkId.ToString(System.Globalization.CultureInfo.InvariantCulture), conn) { CommandTimeout = 10 })
                    pre.ExecuteNonQuery();
                if (Nexus.Helpers.DbSchema.HasCoilRegister)
                    using (var cmd = new SqlCommand(@"SELECT TOP 6 c.CoilNo, c.MotherCoil, p.PartCode
                        FROM Nexus.Coils c JOIN Nexus.Parts p ON p.PartID = c.PartID
                        WHERE c.StockID = @stk AND c.Status = 'IN' AND (c.CoilNo LIKE @k OR c.MotherCoil LIKE @k)
                          AND c.PartID IN (SELECT PartID FROM #s)
                        ORDER BY CASE WHEN c.CoilNo LIKE @p OR c.MotherCoil LIKE @p THEN 0 ELSE 1 END, c.CoilNo", conn))
                    {
                        cmd.Parameters.AddWithValue("@stk", stock.StkId);
                        cmd.Parameters.AddWithValue("@k", "%" + q + "%");
                        cmd.Parameters.AddWithValue("@p", q + "%");
                        using (var r = cmd.ExecuteReader())
                            while (r.Read())
                            {
                                string no = r["CoilNo"]?.ToString() ?? "", m = r["MotherCoil"]?.ToString() ?? "";
                                bool isMaster = m.IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0 && no.IndexOf(q, StringComparison.OrdinalIgnoreCase) < 0;
                                list.Add((isMaster ? m : no, isMaster ? "MASTER COIL" : "NUMBER COIL", r["PartCode"]?.ToString() ?? ""));
                            }
                    }
                // every visible text column of the Store table, prefix matches first
                const string V = "#s v";
                const string W = "1=1";
                var bs = new List<PartSuggest.Branch>
                {
                    new("'PRODUCT CODE'", "v.PartCode", "v.PartName", V, W), new("'PRODUCT NAME'", "v.PartName", "v.PartCode", V, W),
                    new("'PART A'", "v.PartA", "v.PartCode", V, W), new("'PART NO'", "v.PartNo", "v.PartCode", V, W),
                    new("'CUSTOMER'", "v.Customer", "v.PartCode", V, W), new("'MODEL'", "v.Model", "v.PartCode", V, W),
                    new("'CATEGORY'", "v.Category", "v.PartCode", V, W), new("'SUPPLIER'", "v.Supplier", "v.PartCode", V, W),
                    new("'BIN'", "v.Bin", "v.PartCode", V, W), new("'REMARK'", "v.Remark", "v.PartCode", V, W),
                    new("'PACKING'", "CAST(v.PackSize AS NVARCHAR(30))", "v.PartCode", V, W),
                };
                if (Nexus.Helpers.DbSchema.HasPartB) bs.Add(new("'PART B'", "p.PartB", "p.PartCode", "Nexus.Parts p", "p.PartID IN (SELECT PartID FROM #s)"));
                if (CustomFieldService.Ready) bs.Add(new("d.Label", "fv.Value", "p.PartCode", "Nexus.PartFieldValues fv JOIN Nexus.PartFieldDefs d ON d.FieldID = fv.FieldID JOIN Nexus.Parts p ON p.PartID = fv.PartID", "p.PartID IN (SELECT PartID FROM #s)"));
                foreach (var x in PartSuggest.Rank(PartSuggest.Query(conn, bs, q, c => c.Parameters.AddWithValue("@stk", stock.StkId)), 10 - list.Count))
                    list.Add((x.Text, x.Kind, x.Sub));
            }
            return list.Take(10).ToList();
        }

        // ตัวเลือกกรองด้านบน (CATEGORY หรือ CUSTOMER ตามที่คลังจัดกลุ่ม)
        public List<string> GetCategories(StockModel stock)
        {
            if (!UseStockView(stock)) return GetCategories();

            var categories = new List<string> { "ALL CATEGORIES" };
            int flowNext = FlowNextId(stock);
            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                string sql = $@"SELECT DISTINCT GroupKey FROM Nexus.vw_StockMonitoring
                               WHERE StkId = @stk AND GroupKey IS NOT NULL AND GroupKey <> '' {FlowHideSql(flowNext, "", stock.IsSelfFlow)}
                               ORDER BY GroupKey OPTION (MAX_GRANT_PERCENT = 5)";
                SqlCommand cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@stk", stock.StkId);
                if (flowNext > 0) { cmd.Parameters.AddWithValue("@fa", stock.StkId); cmd.Parameters.AddWithValue("@fb", flowNext); }
                conn.Open();
                using (SqlDataReader rdr = cmd.ExecuteReader())
                {
                    while (rdr.Read()) categories.Add(rdr["GroupKey"].ToString());
                }
            }
            return categories;
        }

        public List<StoreProductModel> GetMinimalStockUpdates(StockModel stock, List<string> partCodes)
        {
            if (!UseStockView(stock)) return GetMinimalStockUpdates(partCodes);
            return QueryMinimalUpdates("Nexus.vw_StockMonitoring", stock.StkId, partCodes, stock.AllowDecimal, stock.MaxMinDecimal);
        }

        // ⚡ เรียลไทม์แบบเบา: ค่าเดียวที่เปลี่ยนเมื่อยอด / MAX / MIN / REMARK / SHOW ของคลังนี้เปลี่ยน (นับแถว + CHECKSUM)
        //    ทุก 3 วินาทีถามแค่ค่านี้ (ไม่กี่ ms ไม่ส่งรหัสสินค้าไปเป็นพันตัว) - เปลี่ยนเมื่อไรค่อยดึงตัวเลขใหม่ทั้งคลังครั้งเดียว
        public string GetChangeToken(StockModel stock)
        {
            if (!UseStockView(stock)) return null;   // ระบบเก่า (ไม่มี vw_StockMonitoring) -> ใช้วิธีเดิม
            string sql = stock.IsMain
                ? @"SELECT COUNT(*), CHECKSUM_AGG(CHECKSUM(PartID, StockQuantity, MaxQuantity, MinQuantity, Remark, IsShowInMaster, MainHidden, IsActive, PackSize))
                    FROM Nexus.Parts"
                // ⏳ ชั่วคราว: คลังที่แสดงสดจาก StorePC -> ดูการเปลี่ยนแปลงในตารางของโปรแกรมเดิม
                : stock.IsLiveView
                ? @"SELECT COUNT(*), CHECKSUM_AGG(CHECKSUM(PT_ID, Quantity, BOXQ, QMAX, QMIN, RMK, PackSize, ImageFileName, Description))
                    FROM Nexus.vw_StorePcLive"
                : @"SELECT COUNT(*), CHECKSUM_AGG(CHECKSUM(ps.PartID, ps.Quantity, ps.BoxQuantity, ps.MaxQuantity, ps.MinQuantity, ps.Remark, ps.IsShow, p.PackSize, p.IsActive))
                    FROM Nexus.PartStocks ps JOIN Nexus.Parts p ON p.PartID = ps.PartID WHERE ps.StockID IN (@stk, @partner)";
            // one-stock flow: a RETURN / READYOUT scan does not change PartStocks -> watch those scans too (a 2nd token part)
            if (!stock.IsMain && !stock.IsLiveView && stock.IsSelfFlow)
                sql += @" UNION ALL SELECT COUNT(*), CHECKSUM_AGG(CHECKSUM(TransactionID, Quantity, IsCancelled))
                    FROM Nexus.ScanTransactions WHERE StockID = @stk AND TransactionType IN ('RETURN', 'READYOUT')";
            using (var conn = new SqlConnection(GlobalConfig.ConnStr))
            using (var cmd = new SqlCommand(sql, conn) { CommandTimeout = 10 })   // ช้าเกิน 10 วิ = ข้ามรอบ
            {
                cmd.Parameters.AddWithValue("@stk", stock.StkId);
                cmd.Parameters.AddWithValue("@partner", stock.IsMain || stock.IsLiveView ? 0 : FlowPartnerId(stock));   // 0 = no flow partner
                conn.Open();
                using (var r = cmd.ExecuteReader())
                {
                    var parts = new List<string>();
                    while (r.Read()) parts.Add($"{r.GetInt32(0)}|{(r.IsDBNull(1) ? 0 : r.GetInt32(1))}");
                    return string.Join("|", parts);   // one row = same token as before
                }
            }
        }

        // 🔢 จำนวนรายการทั้งคลัง / อยู่ในสถานะ MAX / MIN (เงื่อนไขเดียวกับปุ่ม MAX Stock / MIN Stock) - null = ระบบเก่า (ไม่มี view)
        public (int Total, int Max, int Min, int NoOrder)? GetStatusCounts(StockModel stock)
        {
            if (!UseStockView(stock)) return null;
            int flowNext = FlowNextId(stock);
            using (var conn = new SqlConnection(GlobalConfig.ConnStr))
            using (var cmd = new SqlCommand($@"
                SELECT COUNT(*),
                       ISNULL(SUM(CASE WHEN StockStatus IN ('OVER_MAX', 'NORMAL_GOOD') AND ISNULL([Max], 0) > 0 THEN 1 ELSE 0 END), 0),
                       ISNULL(SUM(CASE WHEN StockStatus IN ('UNDER_MIN', 'OUT_OF_STOCK') AND ISNULL([Min], 0) > 0 THEN 1 ELSE 0 END), 0)
                FROM Nexus.vw_StockMonitoring WHERE StkId = @stk {FlowHideSql(flowNext, "", stock.IsSelfFlow)}OPTION (MAX_GRANT_PERCENT = 5)", conn))
            {
                cmd.Parameters.AddWithValue("@stk", stock.StkId);
                if (flowNext > 0) { cmd.Parameters.AddWithValue("@fa", stock.StkId); cmd.Parameters.AddWithValue("@fb", flowNext); }
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    return r.Read() ? (r.GetInt32(0), r.GetInt32(1), r.GetInt32(2), r.GetInt32(0) - r.GetInt32(1) - r.GetInt32(2)) : (0, 0, 0, 0);
            }
        }

        // ตัวเลขล่าสุดของทั้งคลัง (เฉพาะคอลัมน์ที่เปลี่ยนได้) - ใช้ตอน GetChangeToken บอกว่ามีการเปลี่ยน
        //   flow stocks also get FlowStage / FlowSent / FlowDone (same rule as the table) so the chips follow every scan live
        public List<StoreProductModel> GetStockNumbers(StockModel stock)
        {
            var list = QueryMinimalUpdates("Nexus.vw_StockMonitoring", stock.StkId, null, stock.AllowDecimal, stock.MaxMinDecimal);
            int first = FlowNextId(stock) > 0 ? stock.StkId : FlowPartnerId(stock);
            int next = FlowNextId(stock) > 0 ? FlowNextId(stock) : stock.StkId;
            if (list.Count == 0 || first == 0 || next == 0) return list;   // first == next = one-stock flow (script 131)
            using (var conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                conn.Open();
                var sums = LoadFlowSums(conn, first, next);
                bool isFirst = first == stock.StkId;
                foreach (var x in list)
                {
                    sums.TryGetValue(x.PartId, out var sm);
                    if (!isFirst) { x.FlowStage = 3; x.FlowDone = sm.In; continue; }
                    var (stage, sent, done) = FlowOf(decimal.TryParse(x.Qty, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var q) ? q : 0, sm.Out, sm.In);
                    x.FlowStage = stage; x.FlowSent = sent; x.FlowDone = done;
                }
            }
            return list;
        }

        // the other stock of a flow pair (FlowTo or FlowFrom), else 0
        internal static int FlowPartnerId(StockModel s)
        {
            string code = !string.IsNullOrEmpty(s?.FlowTo) ? s.FlowTo : s?.FlowFrom;
            if (string.IsNullOrEmpty(code)) return 0;
            return new StockService().GetStocks().FirstOrDefault(x => string.Equals(x.Code, code, StringComparison.OrdinalIgnoreCase))?.StkId ?? 0;
        }

        // box: แก้ STOCK (BOX) -> คลังอื่นเก็บ BoxQuantity (Trigger คำนวณ QTY = BOX x Pack Size) / คลังหลักแปลงเป็นจำนวน x Pack Size
        // ptId: แถวที่แก้ (PRODUCT CODE ซ้ำได้ถ้า PART A ต่างกัน) - 0 = หาจากรหัสแบบเดิม
        public bool UpdateProductMaster(StockModel stock, string partCode, string remark, decimal? max, decimal? min, decimal? qty, int? box = null, int ptId = 0)
        {
            if (!IsOtherStock(stock))
            {
                // คลังหลักที่นับ Coil: แก้ QTY (COIL) = แก้จำนวน Coil อย่างเดียว (ไม่แปลงเป็น KG)
                if (box.HasValue && stock?.CountCoil == true && Nexus.Helpers.DbSchema.HasCountCoil)
                {
                    using (var conn = new SqlConnection(GlobalConfig.ConnStr))
                    using (var cmd = new SqlCommand("UPDATE Nexus.Parts SET CoilQuantity = @c, Remark = @remark WHERE (@pt > 0 AND PartID = @pt) OR (@pt = 0 AND PartCode = @code)", conn))
                    {
                        cmd.Parameters.AddWithValue("@c", Math.Max(0, box.Value));
                        cmd.Parameters.AddWithValue("@remark", (object)remark ?? "");
                        cmd.Parameters.AddWithValue("@pt", ptId);
                        cmd.Parameters.AddWithValue("@code", partCode ?? "");
                        conn.Open();
                        cmd.ExecuteNonQuery();
                    }
                    box = null;
                }
                if (box.HasValue) qty = box.Value * Math.Max(1, GetPackSize(partCode, ptId));
                if (qty.HasValue) qty = Nexus.Helpers.Qty.Round(Math.Max(0, qty.Value), stock?.AllowDecimal == true);
                return UpdateProductMaster(partCode, remark, max, min, qty, ptId);
            }

            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                StringBuilder sql = new StringBuilder("UPDATE ps SET ps.Remark = @remark, ps.UpdatedDate = GETDATE()");
                if (max.HasValue) sql.Append(", ps.MaxQuantity = @max");
                if (min.HasValue) sql.Append(", ps.MinQuantity = @min");
                // แก้กล่องอย่างเดียว ไม่ส่ง QTY ไปด้วย (ไม่งั้น Trigger ถือว่าแก้ทั้งคู่ จะไม่คำนวณชิ้นใหม่)
                if (box.HasValue) { sql.Append(", ps.BoxQuantity = @box"); qty = null; }
                if (qty.HasValue) sql.Append(", ps.Quantity = @qty");
                sql.Append(" FROM Nexus.PartStocks ps JOIN Nexus.Parts p ON p.PartID = ps.PartID WHERE ps.StockID = @stk AND ((@pt > 0 AND p.PartID = @pt) OR (@pt = 0 AND p.PartCode = @code))");

                SqlCommand cmd = new SqlCommand(sql.ToString(), conn);
                cmd.Parameters.AddWithValue("@remark", (object)remark ?? "");
                cmd.Parameters.AddWithValue("@code", partCode);
                cmd.Parameters.AddWithValue("@pt", ptId);
                cmd.Parameters.AddWithValue("@stk", stock.StkId);
                if (max.HasValue) cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@max", max.Value));
                if (min.HasValue) cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@min", min.Value));
                // ยอดคลัง: ทศนิยมตามการตั้งค่าคลัง (DECIMAL QTY) / ไม่ติดลบ (CHECK QTY >= 0 ในตาราง)
                if (qty.HasValue) cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@qty", Nexus.Helpers.Qty.Round(Math.Max(0, qty.Value), stock.AllowDecimal)));
                if (box.HasValue) cmd.Parameters.AddWithValue("@box", Math.Max(0, box.Value));

                conn.Open();
                cmd.ExecuteNonQuery();
                return true;
            }
        }

        private static int GetPackSize(string partCode, int ptId = 0)
        {
            using (var conn = new SqlConnection(GlobalConfig.ConnStr))
            using (var cmd = new SqlCommand("SELECT TOP 1 ISNULL(PackSize, 0) FROM Nexus.Parts WHERE (@pt > 0 AND PartID = @pt) OR (@pt = 0 AND PartCode = @c)", conn))
            {
                cmd.Parameters.AddWithValue("@c", partCode ?? "");
                cmd.Parameters.AddWithValue("@pt", ptId);
                conn.Open();
                object v = cmd.ExecuteScalar();
                return v == null || v == DBNull.Value ? 0 : Convert.ToInt32(v);
            }
        }

        public bool UpdateRemark(StockModel stock, string partCode, string remark, int ptId = 0)
        {
            if (!IsOtherStock(stock)) return UpdateRemark(partCode, remark, ptId);
            try
            {
                using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
                {
                    string sql = @"UPDATE ps SET ps.Remark = @remark, ps.UpdatedDate = GETDATE()
                                   FROM Nexus.PartStocks ps JOIN Nexus.Parts p ON p.PartID = ps.PartID
                                   WHERE ps.StockID = @stk AND ((@pt > 0 AND p.PartID = @pt) OR (@pt = 0 AND p.PartCode = @code))";
                    SqlCommand cmd = new SqlCommand(sql, conn);
                    cmd.Parameters.AddWithValue("@remark", (object)remark ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@code", partCode);
                    cmd.Parameters.AddWithValue("@pt", ptId);
                    cmd.Parameters.AddWithValue("@stk", stock.StkId);
                    conn.Open();
                    cmd.ExecuteNonQuery();
                    return true;
                }
            }
            catch (Exception ex)
            {
                System.Diagnostics.Debug.WriteLine($"DB Error in UpdateRemark(stock): {ex.Message}");
                return false;
            }
        }

        // search text -> words (spaces / tabs, max 6)
        internal static string[] SearchWords(string s) => (s ?? "").Split((char[])null, StringSplitOptions.RemoveEmptyEntries).Take(6).ToArray();

        private List<StoreProductModel> QueryProducts(string viewName, int stkId, string searchKeyword, string category, string filterType, int skip, int take, bool dec = false, bool? mmDec = null, StockModel flowStock = null, string flowView = "")
        {
            var list = new List<StoreProductModel>();
            var atFirst = new Dictionary<int, decimal>();
            int flowNext = FlowNextId(flowStock);
            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                StringBuilder sql = new StringBuilder($"SELECT * FROM {viewName} WHERE StkId = @stk ");
                sql.Append(FlowHideSql(flowNext, flowView, flowStock?.IsSelfFlow == true));

                // search = words (a double space in a part name or "SPCC 1.2" still matches): EVERY word must be in one of the columns
                var words = SearchWords(searchKeyword);
                for (int i = 0; i < words.Length; i++)
                    sql.Append($"AND (PartCode LIKE @k{i} OR PartName LIKE @k{i} OR Customer LIKE @k{i} OR PartA LIKE @k{i} OR PartNo LIKE @k{i} OR Model LIKE @k{i}" +
                               $" OR CAST(PackSize AS NVARCHAR(30)) LIKE @k{i} OR Bin LIKE @k{i} OR Supplier LIKE @k{i} OR Category LIKE @k{i} OR GroupKey LIKE @k{i} OR Remark LIKE @k{i}" +
                               (Nexus.Helpers.DbSchema.HasPartB ? $" OR PartID IN (SELECT PartID FROM Nexus.Parts WHERE PartB LIKE @k{i})" : "") +
                               (CustomFieldService.Ready ? $" OR PartID IN (SELECT PartID FROM Nexus.PartFieldValues WHERE Value LIKE @k{i})" : "") +
                               // MASTER COIL / NUMBER COIL of this stock (coils still IN) finds the product
                               (Nexus.Helpers.DbSchema.HasCoilRegister ? $" OR PartID IN (SELECT PartID FROM Nexus.Coils WHERE StockID = @stk AND Status = 'IN' AND (CoilNo LIKE @k{i} OR MotherCoil LIKE @k{i}))" : "") + ") ");
                if (!string.IsNullOrEmpty(category))
                    sql.Append("AND GroupKey = @category ");
                if (filterType == "OVER_MAX")
                    sql.Append("AND StockStatus IN ('OVER_MAX', 'NORMAL_GOOD') AND ISNULL([Max], 0) > 0 ");
                else if (filterType == "UNDER_MIN")
                    sql.Append("AND StockStatus IN ('UNDER_MIN', 'OUT_OF_STOCK') AND ISNULL([Min], 0) > 0 ");
                // NO ORDER = ไม่อยู่ทั้งกลุ่ม MAX และ MIN (ยังไม่ตั้ง MAX / MIN ฯลฯ) -> MAX + MIN + NO ORDER = ทั้งหมด
                else if (filterType == "NO_ORDER")
                    sql.Append("AND NOT ((ISNULL(StockStatus, '') IN ('OVER_MAX', 'NORMAL_GOOD') AND ISNULL([Max], 0) > 0) OR (ISNULL(StockStatus, '') IN ('UNDER_MIN', 'OUT_OF_STOCK') AND ISNULL([Min], 0) > 0)) ");

                sql.Append("ORDER BY GroupKey, PartCode OFFSET @Skip ROWS FETCH NEXT @Take ROWS ONLY OPTION (MAX_GRANT_PERCENT = 5)");

                SqlCommand cmd = new SqlCommand(sql.ToString(), conn);
                cmd.Parameters.AddWithValue("@stk", stkId);
                if (flowNext > 0) { cmd.Parameters.AddWithValue("@fa", stkId); cmd.Parameters.AddWithValue("@fb", flowNext); }
                for (int i = 0; i < words.Length; i++) cmd.Parameters.AddWithValue($"@k{i}", "%" + words[i] + "%");
                if (!string.IsNullOrEmpty(category)) cmd.Parameters.AddWithValue("@category", category);
                cmd.Parameters.AddWithValue("@Skip", skip);
                cmd.Parameters.AddWithValue("@Take", take);

                conn.Open();
                using (SqlDataReader rdr = cmd.ExecuteReader())
                {
                    int rowNumber = skip + 1;
                    while (rdr.Read())
                    {
                        if (flowNext > 0) atFirst[Convert.ToInt32(rdr["PartID"])] = rdr["QtyStkb"] == DBNull.Value ? 0 : Convert.ToDecimal(rdr["QtyStkb"]);
                        list.Add(new StoreProductModel
                        {
                            ID = (rowNumber++).ToString(),
                            PartId = Convert.ToInt32(rdr["PartID"]),
                            Category = rdr["Category"]?.ToString() ?? "",
                            Supplier = rdr["Supplier"]?.ToString() ?? "",
                            ImageFileName = rdr["ImageFileName"]?.ToString() ?? "",
                            PartCode = rdr["PartCode"]?.ToString() ?? "",
                            PartName = rdr["PartName"]?.ToString() ?? "",
                            PackSize = rdr["PackSize"]?.ToString() ?? "",
                            // ยอด / MAX / MIN ตามการตั้งค่าคลัง: DECIMAL QTY = 1234.50 / ปกติ = 1234
                            Max = rdr["Max"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Max"]), mmDec ?? dec),
                            Min = rdr["Min"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Min"]), mmDec ?? dec),
                            Qty = rdr["QtyStkb"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["QtyStkb"]), dec),
                            Remark = rdr["Remark"]?.ToString() ?? "",
                            Bin = rdr["Bin"]?.ToString() ?? "",
                            Priority = int.TryParse(rdr["Priority"]?.ToString(), out int pri) ? pri : 0,
                            StockStatus = rdr["StockStatus"]?.ToString() ?? "NORMAL",
                            Customer = rdr["Customer"]?.ToString() ?? "",
                            PartA = rdr["PartA"]?.ToString() ?? "",
                            PartNo = rdr["PartNo"]?.ToString() ?? "",
                            Model = rdr["Model"]?.ToString() ?? "",
                            StockBox = FormatNum(rdr["StockBox"]),
                            StockPcs = Nexus.Helpers.Qty.Text(rdr["StockPcs"], dec),
                            GroupKey = rdr["GroupKey"]?.ToString() ?? "",
                            Unit = Nexus.Helpers.DbSchema.HasPartUnit && rdr["Unit"] != DBNull.Value ? rdr["Unit"].ToString() : null
                        });
                    }
                }
                // coating flow (script 89): first stock (FlowTo) = stage 1/2/3 + sent / done, next stock (FlowFrom) = stage 3 + IN received
                if (list.Count > 0 && flowNext > 0)
                {
                    var sums = LoadFlowSums(conn, stkId, flowNext);
                    foreach (var x in list)
                    {
                        sums.TryGetValue(x.PartId, out var sm);
                        var (stage, sent, done) = FlowOf(atFirst.TryGetValue(x.PartId, out var q) ? q : 0, sm.Out, sm.In);
                        x.FlowStage = stage; x.FlowSent = sent; x.FlowDone = done;
                    }
                }
                else if (list.Count > 0 && !string.IsNullOrEmpty(flowStock?.FlowFrom))
                {
                    int fromId = new StockService().GetStocks().FirstOrDefault(s => string.Equals(s.Code, flowStock.FlowFrom, StringComparison.OrdinalIgnoreCase))?.StkId ?? 0;
                    var sums = LoadFlowSums(conn, fromId, stkId);   // real first id so IN cut from COAT still counts, other stocks do not
                    foreach (var x in list) { sums.TryGetValue(x.PartId, out var sm); x.FlowStage = 3; x.FlowDone = sm.In; }
                }
                // PART B is in Nexus.Parts.PartB (the Store view has no such column) -> read it for the loaded rows only
                if (Nexus.Helpers.DbSchema.HasPartB && list.Count > 0)
                {
                    var byId = list.GroupBy(x => x.PartId).ToDictionary(g => g.Key, g => g.ToList());
                    using (var cb = new SqlCommand($"SELECT PartID, PartB FROM Nexus.Parts WHERE PartB IS NOT NULL AND PartID IN ({string.Join(",", byId.Keys)})", conn))
                    using (var r = cb.ExecuteReader())
                        while (r.Read())
                            if (byId.TryGetValue(Convert.ToInt32(r[0]), out var rows))
                                foreach (var x in rows) x.PartB = r[1]?.ToString() ?? "";
                }
            }
            return list;
        }

        // ตัดทศนิยมที่เป็น 0 ออก (เช่น 12.50 -> 12.5, 3.000 -> 3) / ไม่มีค่า -> "-"
        private static string FormatNum(object v)
        {
            if (v == null || v == DBNull.Value) return "-";
            return Convert.ToDecimal(v).ToString("#,0.##", System.Globalization.CultureInfo.InvariantCulture);
        }

        private List<StoreProductModel> QueryMinimalUpdates(string viewName, int stkId, List<string> partCodes, bool dec = false, bool? mmDec = null)
        {
            var list = new List<StoreProductModel>();
            // partCodes = null -> ทั้งคลัง / มีรายการ -> เฉพาะรหัสนั้น (SQL Server รับพารามิเตอร์ได้ไม่เกิน ~2,100 ตัว -> เกินนั้นดึงทั้งคลังแทน)
            bool all = partCodes == null || partCodes.Count > 1000;
            if (!all && partCodes.Count == 0) return list;

            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                var paramNames = all ? new List<string>() : partCodes.Select((s, i) => $"@p{i}").ToList();
                string sql = $@"SELECT PartID, PartCode, ISNULL([Max], 0) AS [Max], ISNULL([Min], 0) AS [Min],
                                       ISNULL(QtyStkb, 0) AS QtyStkb, Remark, StockStatus, StockBox, StockPcs
                                FROM {viewName} WHERE StkId = @stk {(all ? "" : $"AND PartCode IN ({string.Join(",", paramNames)})")}
                                OPTION (MAX_GRANT_PERCENT = 5)";

                SqlCommand cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@stk", stkId);
                if (!all) for (int i = 0; i < partCodes.Count; i++) cmd.Parameters.AddWithValue($"@p{i}", partCodes[i]);

                conn.Open();
                using (SqlDataReader rdr = cmd.ExecuteReader())
                {
                    while (rdr.Read())
                    {
                        list.Add(new StoreProductModel
                        {
                            PartId = Convert.ToInt32(rdr["PartID"]),
                            PartCode = rdr["PartCode"]?.ToString() ?? "",
                            Max = Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Max"]), mmDec ?? dec),
                            Min = Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Min"]), mmDec ?? dec),
                            Qty = Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["QtyStkb"]), dec),
                            Remark = rdr["Remark"]?.ToString() ?? "",
                            StockStatus = rdr["StockStatus"]?.ToString() ?? "NORMAL",
                            StockBox = FormatNum(rdr["StockBox"]),
                            StockPcs = Nexus.Helpers.Qty.Text(rdr["StockPcs"], dec)
                        });
                    }
                }
            }
            return list;
        }

        #endregion

        public List<StoreProductModel> GetProducts(
            string searchKeyword = "",
            string category = "",
            string filterType = "",
            int skip = 0,
            int take = 300)
        {
            var list = new List<StoreProductModel>();

            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                StringBuilder sql = new StringBuilder(@"
                SELECT *
                FROM Nexus.vw_StoreMonitoring
                WHERE 1 = 1
                ");

                if (!string.IsNullOrEmpty(searchKeyword))
                    sql.Append("AND (PartCode LIKE @key OR PartName LIKE @key) ");

                if (!string.IsNullOrEmpty(category))
                    sql.Append(" AND Category = @category ");

                if (filterType == "OVER_MAX")
                {
                    sql.Append(@"
                    AND StockStatus IN ('OVER_MAX', 'NORMAL_GOOD')
                    AND ISNULL([Max], 0) > 0
                ");
                }
                else if (filterType == "UNDER_MIN")
                {
                    sql.Append(@"
                    AND StockStatus IN ('UNDER_MIN', 'OUT_OF_STOCK')
                    AND ISNULL([Min], 0) > 0
                ");
                }
                else if (filterType == "NO_ORDER")
                    sql.Append(" AND NOT ((ISNULL(StockStatus, '') IN ('OVER_MAX', 'NORMAL_GOOD') AND ISNULL([Max], 0) > 0) OR (ISNULL(StockStatus, '') IN ('UNDER_MIN', 'OUT_OF_STOCK') AND ISNULL([Min], 0) > 0)) ");

                sql.Append("ORDER BY PartCode OFFSET @Skip ROWS FETCH NEXT @Take ROWS ONLY");

                SqlCommand cmd = new SqlCommand(sql.ToString(), conn);

                if (!string.IsNullOrEmpty(searchKeyword))
                    cmd.Parameters.AddWithValue("@key", "%" + searchKeyword + "%");

                if (!string.IsNullOrEmpty(category))
                    cmd.Parameters.AddWithValue("@category", category);

                cmd.Parameters.AddWithValue("@Skip", skip);
                cmd.Parameters.AddWithValue("@Take", take);

                conn.Open();

                using (SqlDataReader rdr = cmd.ExecuteReader())
                {
                    int rowNumber = skip + 1;

                    while (rdr.Read())
                    {
                        list.Add(new StoreProductModel
                        {
                            ID = (rowNumber++).ToString(),
                            Category = rdr["Category"]?.ToString() ?? "",
                            Supplier = rdr["Supplier"]?.ToString() ?? "",
                            ImageFileName = rdr["ImageFileName"]?.ToString() ?? "",
                            PartCode = rdr["PartCode"]?.ToString() ?? "",
                            PartName = rdr["PartName"]?.ToString() ?? "",
                            PackSize = rdr["PackSize"]?.ToString() ?? "",
                            // ยอด / MAX / MIN ตามการตั้งค่าคลัง: DECIMAL QTY = 1234.50 / ปกติ = 1234
                            Max = rdr["Max"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Max"]), false),
                            Min = rdr["Min"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Min"]), false),
                            Qty = rdr["QtyStkb"] == DBNull.Value ? "" : Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["QtyStkb"]), false),
                            Remark = rdr["Remark"]?.ToString() ?? "",
                            Bin = rdr["Bin"]?.ToString() ?? "",

                            // 👑 ใช้ TryParse แทน Convert.ToInt32 กัน FormatException
                            //    กรณี Status เป็น string หรือ null ใน DB
                            Priority = int.TryParse(rdr["Priority"]?.ToString(), out int pri) ? pri : 0,

                            // 👑 StockStatus เป็น string เสมอ ไม่ Parse เป็น int
                            StockStatus = rdr["StockStatus"]?.ToString() ?? "NORMAL"
                        });
                    }
                }
            }

            return list;
        }

        #region === [ Update Product Master ] ===

        public bool UpdateProductMaster(string partCode, string remark, decimal? max, decimal? min, decimal? qty, int ptId = 0)
        {
            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                StringBuilder sql = new StringBuilder("UPDATE Nexus.Parts SET Remark = @remark");

                if (max.HasValue) sql.Append(", MaxQuantity = @max");
                if (min.HasValue) sql.Append(", MinQuantity = @min");
                if (qty.HasValue) sql.Append(", StockQuantity = @qty");

                // PRODUCT CODE ซ้ำได้ (PART A ต่างกัน) -> แก้แถวนี้ด้วย PartID
                sql.Append(" WHERE (@pt > 0 AND PartID = @pt) OR (@pt = 0 AND PartCode = @code)");

                SqlCommand cmd = new SqlCommand(sql.ToString(), conn);
                cmd.Parameters.AddWithValue("@remark", (object)remark ?? "");
                cmd.Parameters.AddWithValue("@code", partCode);
                cmd.Parameters.AddWithValue("@pt", ptId);

                if (max.HasValue) cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@max", max.Value));
                if (min.HasValue) cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@min", min.Value));
                if (qty.HasValue) cmd.Parameters.Add(Nexus.Helpers.QtyParam.Of("@qty", qty.Value));

                conn.Open();
                cmd.ExecuteNonQuery();
                return true;
            }
        }

        #endregion

        #region === [ Update Remark ] ===

        public bool UpdateRemark(string partCode, string remark, int ptId = 0)
        {
            try
            {
                using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
                {
                    string sql = "UPDATE Nexus.Parts SET Remark = @remark WHERE (@pt > 0 AND PartID = @pt) OR (@pt = 0 AND PartCode = @code)";
                    SqlCommand cmd = new SqlCommand(sql, conn);
                    cmd.Parameters.AddWithValue("@remark", (object)remark ?? DBNull.Value);
                    cmd.Parameters.AddWithValue("@code", partCode);
                    cmd.Parameters.AddWithValue("@pt", ptId);

                    conn.Open();
                    cmd.ExecuteNonQuery();
                    return true;
                }
            }
            catch (Exception ex)
            {
                System.Diagnostics.Debug.WriteLine($"DB Error in UpdateRemark: {ex.Message}");
                return false;
            }
        }

        #endregion

        #region === [ Get Categories ] ===

        // เดิมชื่อ GetCustomers() ดึง Customer - schema ใหม่จัดกลุ่ม/กรองด้วย Category (ประเภท) แทน
        public List<string> GetCategories()
        {
            var categories = new List<string> { "ALL CATEGORIES" };
            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                string sql = @"SELECT DISTINCT Category
                       FROM Nexus.Parts
                       WHERE IsActive = 1
                         AND IsShowInMaster = 1
                         AND Category IS NOT NULL
                         AND Category <> ''
                       ORDER BY Category";

                SqlCommand cmd = new SqlCommand(sql, conn);
                conn.Open();
                using (SqlDataReader rdr = cmd.ExecuteReader())
                {
                    while (rdr.Read())
                        categories.Add(rdr["Category"].ToString());
                }
            }
            return categories;
        }

        #endregion

        #region === [ Real-Time Stock Updates ] ===

        public List<StoreProductModel> GetMinimalStockUpdates(List<string> partCodes)
        {
            var list = new List<StoreProductModel>();
            if (partCodes == null || partCodes.Count == 0) return list;

            using (SqlConnection conn = new SqlConnection(GlobalConfig.ConnStr))
            {
                StringBuilder sql = new StringBuilder(@"
                SELECT
                    PartCode,
                    ISNULL([Max], 0)   AS [Max],
                    ISNULL([Min], 0)   AS [Min],
                    ISNULL(QtyStkb, 0) AS QtyStkb,
                    Remark,
                    StockStatus
                FROM Nexus.vw_StoreMonitoring
                WHERE PartCode IN (");

                var paramNames = partCodes.Select((s, i) => $"@p{i}").ToList();
                sql.Append(string.Join(",", paramNames));
                sql.Append(")");

                SqlCommand cmd = new SqlCommand(sql.ToString(), conn);

                for (int i = 0; i < partCodes.Count; i++)
                    cmd.Parameters.AddWithValue($"@p{i}", partCodes[i]);

                conn.Open();
                using (SqlDataReader rdr = cmd.ExecuteReader())
                {
                    while (rdr.Read())
                    {
                        list.Add(new StoreProductModel
                        {
                            PartCode = rdr["PartCode"]?.ToString() ?? "",
                            Max = Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Max"]), false),
                            Min = Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["Min"]), false),
                            Qty = Nexus.Helpers.Qty.Edit(Convert.ToDecimal(rdr["QtyStkb"]), false),
                            Remark = rdr["Remark"]?.ToString() ?? "",
                            StockStatus = rdr["StockStatus"]?.ToString() ?? "NORMAL"
                        });
                    }
                }
            }
            return list;
        }

        #endregion
    }
}
