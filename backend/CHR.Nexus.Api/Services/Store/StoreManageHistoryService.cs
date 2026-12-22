using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;
using Nexus.Models;

namespace Nexus.Services;

// MANAGE STOCK > HISTORY of a stock that does not count coils (coil stocks keep CoilManageService.History)
//   HIDE / SHOW = Activity Log STORE_SHOW_HIDE of this stock ("| Stock: CODE | HIDE | PartID: n") · IN / OUT = scans of this stock (not cancelled)
//   ADJUST = MANAGE STOCK > ADJUST (adjust-out): OUT scan row with ReferenceNo "MANAGE ADJUST PCS|BOX n [| remark]" -> Note = "PCS" / "BOX n [| remark]"
public static class StoreManageHistoryService
{
    public const int Limit = 2000;

    public sealed record Row(DateTime At, string Kind, string PartCode, string PartB, string PartName, decimal? Qty, string By, string Note);

    public static List<Row> Rows(StockModel s, DateTime from, DateTime to)
    {
        string partB = DbSchema.HasPartB ? "ISNULL(p.PartB, '')" : "''";
        string sql = $@"
            SELECT TOP (@take) * FROM (
                SELECT l.LogDate AS At, CASE WHEN l.Description LIKE '%| SHOW |%' THEN 'SHOW' ELSE 'HIDE' END AS Kind,
                       ISNULL(p.PartCode, ISNULL(l.Reference, '')) AS PartCode, {partB} AS PartB, ISNULL(p.Description, '') AS PartName,
                       CAST(NULL AS DECIMAL(18, 4)) AS Qty, ISNULL(NULLIF(u.FullName, ''), l.UserID) AS [By], CAST(NULL AS NVARCHAR(200)) AS Note
                FROM Nexus.SystemLogs l WITH (NOLOCK)
                CROSS APPLY (SELECT CHARINDEX('| PartID: ', l.Description) + 10 AS i) a
                LEFT JOIN Nexus.Parts p WITH (NOLOCK) ON a.i > 10
                     AND p.PartID = TRY_CAST(SUBSTRING(l.Description, a.i, CHARINDEX(' ', l.Description + ' ', a.i) - a.i) AS INT)
                LEFT JOIN Nexus.Users u WITH (NOLOCK) ON u.UserID = l.UserID
                WHERE l.ActionType = 'STORE_SHOW_HIDE' AND l.LogDate >= @from AND l.LogDate < @to AND LEFT(l.Description, LEN(@tag)) = @tag
                UNION ALL
                SELECT t.TransactionDate, CASE WHEN t.TransactionType = 'OUT' AND t.ReferenceNo LIKE 'MANAGE ADJUST %' THEN 'ADJUST' ELSE t.TransactionType END,
                       ISNULL(p.PartCode, ISNULL(t.PartACode, '')), {partB}, ISNULL(p.Description, ''),
                       CAST(t.Quantity AS DECIMAL(18, 4)), ISNULL(NULLIF(u.FullName, ''), t.UserID),
                       CASE WHEN t.TransactionType = 'OUT' AND t.ReferenceNo LIKE 'MANAGE ADJUST %' THEN CAST(SUBSTRING(t.ReferenceNo, 15, 200) AS NVARCHAR(200)) END
                FROM {ScanService.ScanRowsSource} t
                LEFT JOIN Nexus.Parts p WITH (NOLOCK) ON p.PartID = t.PartID
                LEFT JOIN Nexus.Users u WITH (NOLOCK) ON u.UserID = t.UserID
                WHERE t.TransactionDate >= @from AND t.TransactionDate < @to AND t.TransactionType IN ('IN', 'OUT') AND ISNULL(t.IsCancelled, 0) = 0
                  AND (t.StockID = @stk OR (@isMain = 1 AND t.StockID IS NULL))
            ) x ORDER BY At DESC";
        using var conn = new SqlConnection(GlobalConfig.ConnStr);
        return conn.Query<Row>(sql, new
        {
            take = Limit, from = from.Date, to = to.Date.AddDays(1), stk = s.StkId, isMain = s.IsMain,
            tag = new DbString { Value = $"| Stock: {s.Code} |", IsAnsi = false, Length = 200 }
        }).ToList();
    }
}
