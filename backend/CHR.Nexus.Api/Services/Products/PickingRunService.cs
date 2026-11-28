using Nexus.Core;
using Microsoft.Data.SqlClient;
using System;

namespace Nexus.Services
{
    // 🔢 เลขรันของการ์ด PICKING (EXPORT QR › PICKING): นับแยกต่อคลัง ต่อปี เก็บที่ Nexus.PickingRun (76_Picking_Run.sql)
    //    เก็บในฐาน ไม่ใช่ในเครื่อง -> ทุกเครื่อง/ทุกเบราว์เซอร์ใช้เลขชุดเดียวกัน ไม่ซ้ำ · ขึ้นปีใหม่เริ่ม 1 ใหม่
    //    ปีที่ใช้คือปีของนาฬิกา SQL Server (GETDATE()) ไม่ใช่ของเครื่องผู้ใช้
    public class PickingRunService
    {
        private readonly string _cs = GlobalConfig.ConnStr;
        private static bool? _hasTable;

        // ยังไม่ได้รันสคริปต์ 76 = ไม่มีตาราง (ถามฐานครั้งเดียวแล้วจำไว้ เหมือน UserSettings)
        public bool HasTable
        {
            get
            {
                if (_hasTable.HasValue) return _hasTable.Value;
                try
                {
                    using (var conn = new SqlConnection(_cs))
                    using (var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID('Nexus.PickingRun', 'U') IS NOT NULL THEN 1 ELSE 0 END", conn))
                    {
                        conn.Open();
                        _hasTable = Convert.ToInt32(cmd.ExecuteScalar()) == 1;
                    }
                }
                catch { return false; }
                return _hasTable.Value;
            }
        }

        // เลขถัดไปของปีนี้ (ยังไม่จอง) - ใช้โชว์ในหน้าต่างก่อนกดพิมพ์
        public (int Year, int Start) Peek(int stockId)
        {
            using (var conn = new SqlConnection(_cs))
            using (var cmd = new SqlCommand(@"SELECT CAST(YEAR(GETDATE()) AS int),
                                                     ISNULL((SELECT LastNo FROM Nexus.PickingRun WHERE StockID = @s AND RunYear = YEAR(GETDATE())), 0) + 1", conn))
            {
                cmd.Parameters.AddWithValue("@s", stockId);
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    return r.Read() ? (Convert.ToInt32(r[0]), Convert.ToInt32(r[1])) : (DateTime.Now.Year, 1);
            }
        }

        // จองเลข count ตัวในคราวเดียว คืนเลขตัวแรก · MERGE WITH (HOLDLOCK) = สองเครื่องกดพิมพ์พร้อมกันก็ได้คนละชุด
        public (int Year, int Start) Reserve(int stockId, int count, string userId)
        {
            using (var conn = new SqlConnection(_cs))
            using (var cmd = new SqlCommand(@"MERGE Nexus.PickingRun WITH (HOLDLOCK) AS t
                                              USING (SELECT @s AS StockID, CAST(YEAR(GETDATE()) AS smallint) AS RunYear) AS s
                                                 ON t.StockID = s.StockID AND t.RunYear = s.RunYear
                                              WHEN MATCHED THEN
                                                  UPDATE SET LastNo = t.LastNo + @n, UpdatedBy = @u, UpdatedDate = GETDATE()
                                              WHEN NOT MATCHED THEN
                                                  INSERT (StockID, RunYear, LastNo, UpdatedBy) VALUES (s.StockID, s.RunYear, @n, @u)
                                              OUTPUT CAST(inserted.RunYear AS int), inserted.LastNo - @n + 1;", conn))
            {
                cmd.Parameters.AddWithValue("@s", stockId);
                cmd.Parameters.AddWithValue("@n", count);
                cmd.Parameters.AddWithValue("@u", (object)userId ?? DBNull.Value);
                conn.Open();
                using (var r = cmd.ExecuteReader())
                    return r.Read() ? (Convert.ToInt32(r[0]), Convert.ToInt32(r[1])) : (DateTime.Now.Year, 1);
            }
        }
    }
}
