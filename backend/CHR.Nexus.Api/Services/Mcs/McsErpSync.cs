using System.Data;
using CHR.Nexus.Api.Web;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// MCS ERP copy (database/nexus/169): ERP .10 SELECT only (ErpReadOnly: SELECT-only check + always-rolled-back transaction, ApplicationIntent ReadOnly)
//   -> upsert into MCS.ErpPoLines / ErpPrices / ErpBalances / ErpMoves in CHR-Nexus. Never deletes (house rule: upsert-only copies).
//   Only active MCS.Materials codes are read (chunks of 1000): PO lines of 18 months, prices (last PO within 36 months), balances, 13 months of moves.
//   No materials = ERP is not touched. ERP commands time out after 90 s; CHR-Nexus is written one short transaction per table.
//   Received per PO line = SD22FDLY move 11 (PR receipt, VU void) on that PO + code, given to the PO's lines of that code in item order.
//   Month-end balance = ERP on hand (SUM SD24STRG.FQEOH) - net moves after that month (checked: all-time net = on hand for 300 codes, 2026-12-15).
public static class McsErpSync
{
    public sealed record Result(DateTime SyncedAt, int PoLines, int Prices, int Balances, int Moves);

    private static readonly SemaphoreSlim Gate = new(1, 1);
    public static DateTime? LastRun { get; private set; }       // last successful sync
    public static DateTime? LastAttempt { get; private set; }   // last start, success or not (the background loop waits from here)
    public static string LastError { get; private set; }
    public static bool Running => Gate.CurrentCount == 0;
    public static int Failures { get; private set; }            // in a row, for the background backoff

    private const int PoMonths = 18, MoveMonths = 13, PriceMonths = 36, ErpTimeout = 90;

    private sealed class PoRow { public string PoNo, ItemNo, PdCode, SupplierCode, Currency, Unit; public DateTime? PoDate, DueDate; public double? Qty, VoidQty, RecTotal, UnitPrice, ExRate; }
    private sealed class PdRow { public string PdCode, Unit, LastPoCurrency; public double? StdPrice, LeadDays, LastPoPrice, LastPoExRate, OnHand; public DateTime? LastPoDate; }
    private sealed class MoveRow { public string PdCode; public int Y, M; public double? Rec, Iss, Net; }

    // startup: last copy time from the tables, so a restart / deploy does not trigger a full sync at once
    public static void Seed()
    {
        if (LastRun != null) return;
        using var c = new SqlConnection(GlobalConfig.ConnStr);
        var t = c.ExecuteScalar<DateTime?>(@"IF OBJECT_ID(N'MCS.ErpPoLines', N'U') IS NOT NULL
            SELECT MAX(x) FROM (SELECT MAX(SyncedAt) AS x FROM MCS.ErpPoLines UNION ALL SELECT MAX(SyncedAt) FROM MCS.ErpPrices
                                UNION ALL SELECT MAX(SyncedAt) FROM MCS.ErpBalances UNION ALL SELECT MAX(SyncedAt) FROM MCS.ErpMoves) s");
        LastRun ??= t; LastAttempt ??= t;
    }

    // manual SYNC: runs in the background; false = a sync is already running
    public static bool Start(string uid)
    {
        if (string.IsNullOrWhiteSpace(GlobalConfig.ErpConnStr)) throw new InvalidOperationException("ยังไม่ได้ตั้งค่าการเชื่อมต่อ ERP");
        if (Running) return false;
        _ = Task.Run(() =>
        {
            try
            {
                var r = Run();
                if (r != null) LogService.WriteLog(uid, "MCS_ERP_SYNC", $"Synced ERP copy (read-only) | PO lines: {r.PoLines} | Prices: {r.Prices} | Balances: {r.Balances} | Month rows: {r.Moves}", "");
            }
            catch (Exception ex) { BugLog.Write("MCS", "ERROR", "MCS ERP sync (manual) failed: " + ex.Message, ex.ToString(), "api/mcs/erp/sync", "POST", null, uid, null); }
        });
        return true;
    }

    // busy = another sync runs (returns null)
    public static Result Run()
    {
        if (string.IsNullOrWhiteSpace(GlobalConfig.ErpConnStr)) throw new InvalidOperationException("ยังไม่ได้ตั้งค่าการเชื่อมต่อ ERP");
        if (!Gate.Wait(0)) return null;
        try
        {
            var r = RunCore();
            LastRun = r.SyncedAt; LastError = null; Failures = 0;
            LiveBus.Publish("mcs");
            return r;
        }
        catch (Exception ex) { LastError = ex.Message; Failures++; throw; }
        finally { LastAttempt = DateTime.Now; Gate.Release(); }
    }

    private static List<T> Erp<T>(SqlConnection c, string sql, object p)
    {
        using var cmd = new SqlCommand(sql, c);
        using var tx = ErpReadOnly.Begin(c, cmd);   // throws before sending anything that is not a plain SELECT
        return c.Query<T>(sql, p, cmd.Transaction, commandTimeout: ErpTimeout).ToList();
    }

    private static decimal D(double? v) => v.HasValue && !double.IsNaN(v.Value) && !double.IsInfinity(v.Value) ? (decimal)Math.Round(v.Value, 6) : 0m;
    private static decimal? Dn(double? v) => v.HasValue && !double.IsNaN(v.Value) && !double.IsInfinity(v.Value) ? (decimal)Math.Round(v.Value, 6) : null;
    private static string T(string s) { s = (s ?? "").Replace("\r", "").Replace("\n", "").Trim(); return s.Length == 0 ? null : s; }

    private static Result RunCore()
    {
        var now = DateTime.Now;
        var month0 = new DateTime(now.Year, now.Month, 1);
        List<string> codes;
        using (var n = new SqlConnection(GlobalConfig.ConnStr))
            codes = n.Query<string>("SELECT DISTINCT LTRIM(RTRIM(MaterialCode)) FROM MCS.Materials WHERE IsActive = 1 AND LTRIM(RTRIM(MaterialCode)) NOT IN ('', '-')").ToList();

        if (codes.Count == 0) return new Result(DateTime.Now, 0, 0, 0, 0);   // nothing to copy: do not touch ERP

        var csb = new SqlConnectionStringBuilder(GlobalConfig.ErpConnStr) { ApplicationIntent = ApplicationIntent.ReadOnly, ConnectTimeout = 15 };
        var po = new List<PoRow>(); var pd = new List<PdRow>(); var mv = new List<MoveRow>();
        using (var e = new SqlConnection(csb.ConnectionString))
        {
            e.Open();
            foreach (var ch in codes.Chunk(1000))   // Dapper IN = one parameter per code (limit 2100)
            {
                po.AddRange(Erp<PoRow>(e, @"
                    WITH rc AS (SELECT FPONO, FPDCODE, SUM(FQTY) AS Q FROM dbo.SD22FDLY WITH (NOLOCK)
                                WHERE FMOVECODE = '11' AND FPONO IS NOT NULL AND FPDCODE IN @codes AND FMDATE >= @recFrom GROUP BY FPONO, FPDCODE)
                    SELECT r2.FPONO AS PoNo, r2.FITEMNO AS ItemNo, r2.FPDCODE AS PdCode, r1.FPODATE AS PoDate, ISNULL(r2.FDDATE, r1.FDUEDATE) AS DueDate,
                           r1.FSUCODE AS SupplierCode, r2.FQTY AS Qty, r2.FVOIDQTY AS VoidQty, rc.Q AS RecTotal, r2.FUP AS UnitPrice,
                           r1.FCURRENCY AS Currency, r1.FEXRATE AS ExRate, r2.FUMCODE AS Unit
                    FROM dbo.UD12POR2 r2 WITH (NOLOCK)
                    JOIN dbo.UD12POR1 r1 WITH (NOLOCK) ON r1.FPONO = r2.FPONO
                    LEFT JOIN rc ON rc.FPONO = r2.FPONO AND rc.FPDCODE = r2.FPDCODE
                    WHERE r1.FPODATE >= @from AND r2.FPDCODE IN @codes", new { codes = ch, from = month0.AddMonths(-PoMonths), recFrom = month0.AddMonths(-PoMonths - 6) }));
                pd.AddRange(Erp<PdRow>(e, @"
                    SELECT p.FPDCODE AS PdCode, p.FUNITM AS Unit, p.FSTDPRICE AS StdPrice, p.FLEADTIME AS LeadDays,
                           lp.FUP AS LastPoPrice, lp.FCURRENCY AS LastPoCurrency, lp.FEXRATE AS LastPoExRate, lp.FPODATE AS LastPoDate, b.OnHand
                    FROM dbo.SD05PDDS p WITH (NOLOCK)
                    OUTER APPLY (SELECT TOP 1 r2.FUP, r1.FCURRENCY, r1.FEXRATE, r1.FPODATE FROM dbo.UD12POR2 r2 WITH (NOLOCK)
                                 JOIN dbo.UD12POR1 r1 WITH (NOLOCK) ON r1.FPONO = r2.FPONO
                                 WHERE r2.FPDCODE = p.FPDCODE AND ISNULL(r2.FUP, 0) > 0 AND r1.FPODATE >= @lpFrom ORDER BY r1.FPODATE DESC, r2.FPONO DESC) lp
                    OUTER APPLY (SELECT SUM(s.FQEOH) AS OnHand FROM dbo.SD24STRG s WITH (NOLOCK) WHERE s.FPDCODE = p.FPDCODE) b
                    WHERE p.FPDCODE IN @codes", new { codes = ch, lpFrom = month0.AddMonths(-PriceMonths) }));
                mv.AddRange(Erp<MoveRow>(e, @"
                    SELECT FPDCODE AS PdCode, YEAR(FMDATE) AS Y, MONTH(FMDATE) AS M,
                           SUM(CASE WHEN LEFT(FMOVECODE, 1) = '1' THEN FQTY ELSE 0 END) AS Rec,
                           SUM(CASE WHEN LEFT(FMOVECODE, 1) = '4' THEN FQTY ELSE 0 END) AS Iss,
                           SUM(CASE WHEN LEFT(FMOVECODE, 1) IN ('1', '2', '3', '5') THEN FQTY WHEN LEFT(FMOVECODE, 1) = '4' THEN -FQTY ELSE 0 END) AS Net
                    FROM dbo.SD22FDLY WITH (NOLOCK)
                    WHERE FPDCODE IN @codes AND FMDATE >= @from
                    GROUP BY FPDCODE, YEAR(FMDATE), MONTH(FMDATE)", new { codes = ch, from = month0.AddMonths(-MoveMonths + 1) }));
            }
        }

        var synced = DateTime.Now;
        var poTable = PoTable(po, synced);
        var (prTable, balTable, onHand) = PdTables(pd, synced);
        var moveTable = MoveTable(mv, onHand, month0, synced);

        // one short transaction per table, so report reads never wait for the whole copy
        using var c = new SqlConnection(GlobalConfig.ConnStr); c.Open();
        int Table(string name, DataTable data, string[] keys)
        {
            using var tx = c.BeginTransaction();
            int n = Upsert(c, tx, name, data, keys);
            tx.Commit();
            return n;
        }
        int nPo = Table("MCS.ErpPoLines", poTable, new[] { "PoNo", "ItemNo" });
        int nPr = Table("MCS.ErpPrices", prTable, new[] { "PdCode" });
        int nBal = Table("MCS.ErpBalances", balTable, new[] { "PdCode" });
        int nMv = Table("MCS.ErpMoves", moveTable, new[] { "PdCode", "MonthRef" });
        return new Result(synced, nPo, nPr, nBal, nMv);
    }

    // received total of a PO + code is spread over its lines in item order (a code can sit on several lines of one PO)
    private static DataTable PoTable(List<PoRow> rows, DateTime synced)
    {
        var t = new DataTable();
        foreach (var (n, ty) in new[] { ("PoNo", typeof(string)), ("ItemNo", typeof(string)), ("PdCode", typeof(string)), ("PoDate", typeof(DateTime)), ("DueDate", typeof(DateTime)),
                                         ("SupplierCode", typeof(string)), ("Qty", typeof(decimal)), ("VoidQty", typeof(decimal)), ("ReceivedQty", typeof(decimal)), ("OpenQty", typeof(decimal)),
                                         ("UnitPrice", typeof(decimal)), ("Currency", typeof(string)), ("ExRate", typeof(decimal)), ("Unit", typeof(string)), ("SyncedAt", typeof(DateTime)) })
            t.Columns.Add(n, ty);
        var seen = new HashSet<string>();
        foreach (var g in rows.Where(r => T(r.PoNo) != null && T(r.PdCode) != null).GroupBy(r => (T(r.PoNo), T(r.PdCode))))
        {
            var lines = g.OrderBy(r => T(r.ItemNo) ?? "").ToList();
            decimal left = D(lines[0].RecTotal);
            for (int i = 0; i < lines.Count; i++)
            {
                var r = lines[i];
                string item = T(r.ItemNo) ?? "0";
                if (!seen.Add(T(r.PoNo) + "|" + item)) continue;
                decimal want = Math.Max(0, D(r.Qty) - D(r.VoidQty));
                decimal got = i == lines.Count - 1 ? left : Math.Min(left, want);
                left -= got;
                t.Rows.Add(T(r.PoNo), item, T(r.PdCode), (object)r.PoDate?.Date ?? DBNull.Value, (object)r.DueDate?.Date ?? DBNull.Value, (object)T(r.SupplierCode) ?? DBNull.Value,
                           D(r.Qty), D(r.VoidQty), got, Math.Max(0, want - got), (object)Dn(r.UnitPrice) ?? DBNull.Value, (object)T(r.Currency) ?? DBNull.Value,
                           (object)Dn(r.ExRate) ?? DBNull.Value, (object)T(r.Unit) ?? DBNull.Value, synced);
            }
        }
        return t;
    }

    private static (DataTable Prices, DataTable Balances, Dictionary<string, decimal> OnHand) PdTables(List<PdRow> rows, DateTime synced)
    {
        var pr = new DataTable(); var bal = new DataTable();
        foreach (var (n, ty) in new[] { ("PdCode", typeof(string)), ("StdPrice", typeof(decimal)), ("LastPoPrice", typeof(decimal)), ("LastPoCurrency", typeof(string)),
                                         ("LastPoExRate", typeof(decimal)), ("LastPoDate", typeof(DateTime)), ("LeadDays", typeof(decimal)), ("SyncedAt", typeof(DateTime)) })
            pr.Columns.Add(n, ty);
        foreach (var (n, ty) in new[] { ("PdCode", typeof(string)), ("OnHand", typeof(decimal)), ("Unit", typeof(string)), ("SyncedAt", typeof(DateTime)) })
            bal.Columns.Add(n, ty);
        var onHand = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        // FPDCODE can hold CR/LF dirty duplicates: keep the first clean code
        foreach (var r in rows.Where(r => T(r.PdCode) != null).GroupBy(r => T(r.PdCode), StringComparer.OrdinalIgnoreCase).Select(g => g.OrderBy(x => x.PdCode.Length).First()))
        {
            string code = T(r.PdCode);
            pr.Rows.Add(code, (object)Dn(r.StdPrice) ?? DBNull.Value, (object)Dn(r.LastPoPrice) ?? DBNull.Value, (object)T(r.LastPoCurrency) ?? DBNull.Value,
                        (object)Dn(r.LastPoExRate) ?? DBNull.Value, (object)r.LastPoDate?.Date ?? DBNull.Value, (object)Dn(r.LeadDays) ?? DBNull.Value, synced);
            onHand[code] = D(r.OnHand);
            bal.Rows.Add(code, onHand[code], (object)T(r.Unit) ?? DBNull.Value, synced);
        }
        return (pr, bal, onHand);
    }

    // one row per code per month of the window (also months without moves) so the report always finds the opening balance
    private static DataTable MoveTable(List<MoveRow> rows, Dictionary<string, decimal> onHand, DateTime month0, DateTime synced)
    {
        var t = new DataTable();
        foreach (var (n, ty) in new[] { ("PdCode", typeof(string)), ("MonthRef", typeof(DateTime)), ("RecQty", typeof(decimal)), ("IssueQty", typeof(decimal)), ("EndQty", typeof(decimal)), ("SyncedAt", typeof(DateTime)) })
            t.Columns.Add(n, ty);
        var by = rows.Where(r => T(r.PdCode) != null).GroupBy(r => T(r.PdCode), StringComparer.OrdinalIgnoreCase)
                     .ToDictionary(g => g.Key, g => g.GroupBy(x => new DateTime(x.Y, x.M, 1)).ToDictionary(x => x.Key, x => (Rec: x.Sum(y => D(y.Rec)), Iss: x.Sum(y => D(y.Iss)), Net: x.Sum(y => D(y.Net)))),
                                   StringComparer.OrdinalIgnoreCase);
        foreach (var (code, oh) in onHand)
        {
            var m = by.GetValueOrDefault(code) ?? new();
            decimal after = m.Where(x => x.Key > month0).Sum(x => x.Value.Net);   // future-dated moves (ERP has some) are in on hand already
            for (var d = month0; d >= month0.AddMonths(-MoveMonths + 1); d = d.AddMonths(-1))
            {
                var v = m.GetValueOrDefault(d);
                t.Rows.Add(code, d, v.Rec, v.Iss, oh - after, synced);
                after += v.Net;
            }
        }
        return t;
    }

    // bulk copy into a temp table, then MERGE (update matched, insert new, never delete)
    private static int Upsert(SqlConnection c, SqlTransaction tx, string table, DataTable data, string[] keys)
    {
        if (data.Rows.Count == 0) return 0;
        var cols = data.Columns.Cast<DataColumn>().Select(x => x.ColumnName).ToList();
        c.Execute($"SELECT TOP 0 {string.Join(", ", cols)} INTO #src FROM {table}", transaction: tx);
        using (var bc = new SqlBulkCopy(c, SqlBulkCopyOptions.Default, tx) { DestinationTableName = "#src", BulkCopyTimeout = 120 })
        {
            foreach (var n in cols) bc.ColumnMappings.Add(n, n);
            bc.WriteToServer(data);
        }
        string on = string.Join(" AND ", keys.Select(k => $"t.{k} = s.{k}"));
        string set = string.Join(", ", cols.Except(keys).Select(k => $"{k} = s.{k}"));
        c.Execute($@"MERGE {table} AS t USING #src AS s ON {on}
                             WHEN MATCHED THEN UPDATE SET {set}
                             WHEN NOT MATCHED THEN INSERT ({string.Join(", ", cols)}) VALUES ({string.Join(", ", cols.Select(x => "s." + x))});
                             DROP TABLE #src;", transaction: tx, commandTimeout: 120);
        return data.Rows.Count;
    }
}

// background copy: every MCS.Settings ErpSyncMinutes (default 60, floor 15, 0 = off), counted from the last ATTEMPT;
//   failures back off (interval x 2, x 4 ... up to x 8) and go to BUG LOG. Idles when ERP is not configured or script 169 is missing.
public sealed class McsErpSyncService : BackgroundService
{
    private readonly ILogger<McsErpSyncService> _log;
    public McsErpSyncService(ILogger<McsErpSyncService> log) => _log = log;

    public static double IntervalMinutes(decimal? setting, int failures) =>
        setting is null or <= 0 ? 0 : (double)Math.Max(15m, setting.Value) * Math.Pow(2, Math.Min(Math.Max(failures, 0), 3));

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        try { await Task.Delay(TimeSpan.FromSeconds(90), ct); } catch (OperationCanceledException) { return; }
        bool seeded = false;
        while (!ct.IsCancellationRequested)
        {
            try
            {
                if (!string.IsNullOrWhiteSpace(GlobalConfig.ErpConnStr))
                {
                    decimal? every;
                    using (var c = new SqlConnection(GlobalConfig.ConnStr))
                        every = c.ExecuteScalar<decimal?>("IF OBJECT_ID(N'MCS.ErpPoLines', N'U') IS NOT NULL SELECT ISNULL((SELECT Value FROM MCS.Settings WHERE SettingKey = 'ErpSyncMinutes'), 60)");
                    if (every != null && !seeded) { McsErpSync.Seed(); seeded = true; }
                    double mins = IntervalMinutes(every, McsErpSync.Failures);
                    if (mins > 0 && (McsErpSync.LastAttempt == null || (DateTime.Now - McsErpSync.LastAttempt.Value).TotalMinutes >= mins))
                        McsErpSync.Run();
                }
            }
            catch (Exception ex)
            {
                _log.LogWarning(ex, "MCS ERP sync");
                BugLog.Write("MCS", "ERROR", "MCS ERP sync (background) failed: " + ex.Message, ex.ToString(), "McsErpSyncService", null, null, null, null);
            }
            try { await Task.Delay(TimeSpan.FromMinutes(1), ct); } catch (OperationCanceledException) { return; }
        }
    }
}
