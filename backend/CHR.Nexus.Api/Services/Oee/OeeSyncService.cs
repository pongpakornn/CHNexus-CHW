using System.Data;
using Microsoft.Data.SqlClient;
using MySqlConnector;

namespace CHR.Nexus.Api.Web;

// OEE poller: G'TEK FiSMaC MySQL (read-only SELECT) -> SQL Server CHR-OEE.
//   INCREMENTAL: INDEX_NO watermark (dbo.SyncState) | DIMENSION: full replace every 5 min.
//   Connections come from config only: ConnectionStrings:OeeSource (MySQL) / ConnectionStrings:OeeDest (CHR-OEE). Missing = service idles.
public sealed class OeeSyncService : BackgroundService
{
    private static readonly string[] Incremental =
    {
        "status_data","status_data_temp","actual_hr_data","ng_data","shift_oee_data","shift_oee_all_data","stop_by_day_data","op_data",
        "op_jb_data","jb_data","lt_data","nc_data","hold_data","bk_data","unc_data","sys_client"
    };
    private static readonly string[] Dimension =
    {
        "sys_sci","sys_tcp","stop_map","part_map","op_map","ng_map","jb_map","process_map","image_map","sys_status"
    };
    private const int Batch = 5000, MaxBatchesPerCycle = 20;   // throttle: <=100k rows/table/cycle, rest next cycle
    private static readonly TimeSpan Poll = TimeSpan.FromSeconds(5), DimEvery = TimeSpan.FromMinutes(5);

    private readonly ILogger<OeeSyncService> _log;
    private readonly string _src, _dst;
    private readonly Dictionary<string, (string[] Cols, HashSet<string> Bits)> _meta = new();   // dest columns per table (cached)

    public OeeSyncService(IConfiguration cfg, ILogger<OeeSyncService> log)
    {
        _log = log;
        var s = cfg.GetConnectionString("OeeSource");
        _dst = cfg.GetConnectionString("OeeDest");
        if (!string.IsNullOrWhiteSpace(s))
        {
            // zero dates ('0000-00-00') would throw; read-only + no pooling surprises on the FIS box
            var b = new MySqlConnectionStringBuilder(s) { ConvertZeroDateTime = true, DefaultCommandTimeout = 60 };
            _src = b.ConnectionString;
        }
    }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (_src == null || string.IsNullOrWhiteSpace(_dst)) { _log.LogInformation("OeeSync disabled: ConnectionStrings:OeeSource / OeeDest not set"); return; }
        await Task.Yield();   // do not block host startup
        DateTime lastDim = DateTime.MinValue;
        bool ready = false;
        while (!ct.IsCancellationRequested)
        {
            try
            {
                if (!ready) { await EnsureStateAsync(ct); ready = true; }
                foreach (var t in Incremental) await Guard(t, () => SyncIncrementalAsync(t, ct));
                if (DateTime.UtcNow - lastDim >= DimEvery)
                {
                    foreach (var t in Dimension) await Guard(t, () => ReplaceAsync(t, null, ct));
                    lastDim = DateTime.UtcNow;
                }
            }
            catch (OperationCanceledException) { break; }
            catch (Exception ex) { _log.LogWarning(ex, "OeeSync cycle failed"); }   // e.g. dest down: retry next cycle
            try { await Task.Delay(Poll, ct); } catch (OperationCanceledException) { break; }
        }
    }

    private async Task Guard(string table, Func<Task> work)
    {
        try { await work(); }
        catch (OperationCanceledException) { throw; }
        catch (Exception ex) { _log.LogWarning(ex, "OeeSync {Table} failed", table); }   // one bad table must not stop the rest
    }

    // create dbo.SyncState if missing + seed watermark from MAX(INDEX_NO) already in dest (so backfilled rows are never re-pulled)
    private async Task EnsureStateAsync(CancellationToken ct)
    {
        await using var c = new SqlConnection(_dst);
        await c.OpenAsync(ct);
        await Exec(c, @"IF OBJECT_ID('dbo.SyncState','U') IS NULL CREATE TABLE dbo.SyncState(
            TableName NVARCHAR(64) NOT NULL CONSTRAINT PK_SyncState PRIMARY KEY, LastIndexNo BIGINT NOT NULL, LastSyncAt DATETIME2(0) NULL)", ct);
        foreach (var t in Incremental)
            await Exec(c, $"IF NOT EXISTS(SELECT 1 FROM dbo.SyncState WHERE TableName=@t) INSERT dbo.SyncState(TableName,LastIndexNo,LastSyncAt) SELECT @t, ISNULL(MAX([INDEX_NO]),0), NULL FROM dbo.[{t}]", ct, ("@t", t));
    }

    private async Task SyncIncrementalAsync(string table, CancellationToken ct)
    {
        var (cols, bits) = await MetaAsync(table, ct);
        await using var dst = new SqlConnection(_dst); await dst.OpenAsync(ct);
        await using var src = new MySqlConnection(_src); await src.OpenAsync(ct);
        long wm = Convert.ToInt64(await Scalar(dst, "SELECT LastIndexNo FROM dbo.SyncState WHERE TableName=@t", ct, ("@t", table)));
        string sel = SelectList(cols, bits);
        for (int i = 0; i < MaxBatchesPerCycle; i++)
        {
            await using var cmd = new MySqlCommand($"SELECT {sel} FROM `{table}` WHERE `INDEX_NO` > @wm ORDER BY `INDEX_NO` LIMIT {Batch}", src);
            cmd.Parameters.AddWithValue("@wm", wm);
            await using var rd = await cmd.ExecuteReaderAsync(ct);
            // single-writer: watermark moves in the same transaction as the rows -> crash-safe, no dup
            await using var tx = (SqlTransaction)await dst.BeginTransactionAsync(ct);
            long max = wm; int n = 0;
            using (var bc = NewBulk(dst, tx, table, cols))
            {
                var wrap = new CountingReader(rd, cols.ToList().IndexOf("INDEX_NO"));
                await bc.WriteToServerAsync(wrap, ct);
                n = wrap.Rows; max = n > 0 ? wrap.MaxKey : wm;
            }
            if (n == 0) { await tx.RollbackAsync(ct); break; }
            await Exec(dst, "UPDATE dbo.SyncState SET LastIndexNo=@m, LastSyncAt=SYSUTCDATETIME() WHERE TableName=@t", ct, tx, ("@m", max), ("@t", table));
            await tx.CommitAsync(ct);
            wm = max;
            if (n < Batch) break;
        }
    }

    // full replace in one transaction (readers never see an empty table)
    private async Task ReplaceAsync(string table, string where, CancellationToken ct)
    {
        var (cols, bits) = await MetaAsync(table, ct);
        await using var dst = new SqlConnection(_dst); await dst.OpenAsync(ct);
        await using var src = new MySqlConnection(_src); await src.OpenAsync(ct);
        await using var cmd = new MySqlCommand($"SELECT {SelectList(cols, bits)} FROM `{table}`" + (where == null ? "" : " WHERE " + where), src);
        await using var rd = await cmd.ExecuteReaderAsync(ct);
        await using var tx = (SqlTransaction)await dst.BeginTransactionAsync(ct);
        await Exec(dst, $"DELETE FROM dbo.[{table}]", ct, tx);   // DELETE not TRUNCATE: works under FK / limited rights
        using (var bc = NewBulk(dst, tx, table, cols)) await bc.WriteToServerAsync(rd, ct);
        await tx.CommitAsync(ct);
    }

    private static SqlBulkCopy NewBulk(SqlConnection c, SqlTransaction tx, string table, string[] cols)
    {
        var bc = new SqlBulkCopy(c, SqlBulkCopyOptions.Default, tx) { DestinationTableName = $"dbo.[{table}]", BatchSize = Batch, BulkCopyTimeout = 120 };
        foreach (var col in cols) bc.ColumnMappings.Add(col, col);   // by name; SyncedAt left to its default
        return bc;
    }

    // BIT columns are read as number (c+0) so SqlBulkCopy converts to bit regardless of driver mapping
    private static string SelectList(string[] cols, HashSet<string> bits) =>
        string.Join(",", cols.Select(c => bits.Contains(c) ? $"(`{c}`+0) AS `{c}`" : $"`{c}`"));

    private async Task<(string[] Cols, HashSet<string> Bits)> MetaAsync(string table, CancellationToken ct)
    {
        if (_meta.TryGetValue(table, out var m)) return m;
        await using var c = new SqlConnection(_dst); await c.OpenAsync(ct);
        await using var cmd = new SqlCommand("SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='dbo' AND TABLE_NAME=@t AND COLUMN_NAME<>'SyncedAt' ORDER BY ORDINAL_POSITION", c);
        cmd.Parameters.AddWithValue("@t", table);
        var cols = new List<string>(); var bits = new HashSet<string>();
        await using var r = await cmd.ExecuteReaderAsync(ct);
        while (await r.ReadAsync(ct)) { cols.Add(r.GetString(0)); if (r.GetString(1) == "bit") bits.Add(r.GetString(0)); }
        if (cols.Count == 0) throw new InvalidOperationException($"dest table dbo.{table} not found");
        return _meta[table] = (cols.ToArray(), bits);
    }

    private static async Task Exec(SqlConnection c, string sql, CancellationToken ct, params (string, object)[] p) => await Exec(c, sql, ct, null, p);
    private static async Task Exec(SqlConnection c, string sql, CancellationToken ct, SqlTransaction tx, params (string, object)[] p)
    {
        await using var cmd = new SqlCommand(sql, c, tx);
        foreach (var (k, v) in p) cmd.Parameters.AddWithValue(k, v);
        await cmd.ExecuteNonQueryAsync(ct);
    }
    private static async Task<object> Scalar(SqlConnection c, string sql, CancellationToken ct, params (string, object)[] p)
    {
        await using var cmd = new SqlCommand(sql, c);
        foreach (var (k, v) in p) cmd.Parameters.AddWithValue(k, v);
        return await cmd.ExecuteScalarAsync(ct);
    }

    // pass-through reader that counts rows and tracks the max INDEX_NO (so we know the new watermark without a second query)
    private sealed class CountingReader : System.Data.Common.DbDataReader
    {
        private readonly System.Data.Common.DbDataReader _r; private readonly int _k;
        public int Rows; public long MaxKey;
        public CountingReader(System.Data.Common.DbDataReader r, int keyOrdinal) { _r = r; _k = keyOrdinal; }
        public override bool Read() { if (!_r.Read()) return false; Rows++; long v = Convert.ToInt64(_r.GetValue(_k)); if (v > MaxKey) MaxKey = v; return true; }
        public override async Task<bool> ReadAsync(CancellationToken ct) { if (!await _r.ReadAsync(ct)) return false; Rows++; long v = Convert.ToInt64(_r.GetValue(_k)); if (v > MaxKey) MaxKey = v; return true; }
        public override object this[int o] => _r[o]; public override object this[string n] => _r[n];
        public override int Depth => _r.Depth; public override int FieldCount => _r.FieldCount; public override bool HasRows => _r.HasRows; public override bool IsClosed => _r.IsClosed; public override int RecordsAffected => _r.RecordsAffected;
        public override bool GetBoolean(int o) => _r.GetBoolean(o); public override byte GetByte(int o) => _r.GetByte(o);
        public override long GetBytes(int o, long f, byte[] b, int bo, int l) => _r.GetBytes(o, f, b, bo, l);
        public override char GetChar(int o) => _r.GetChar(o); public override long GetChars(int o, long f, char[] b, int bo, int l) => _r.GetChars(o, f, b, bo, l);
        public override string GetDataTypeName(int o) => _r.GetDataTypeName(o); public override DateTime GetDateTime(int o) => _r.GetDateTime(o);
        public override decimal GetDecimal(int o) => _r.GetDecimal(o); public override double GetDouble(int o) => _r.GetDouble(o);
        public override System.Collections.IEnumerator GetEnumerator() => ((System.Collections.IEnumerable)_r).GetEnumerator();
        public override Type GetFieldType(int o) => _r.GetFieldType(o); public override float GetFloat(int o) => _r.GetFloat(o); public override Guid GetGuid(int o) => _r.GetGuid(o);
        public override short GetInt16(int o) => _r.GetInt16(o); public override int GetInt32(int o) => _r.GetInt32(o); public override long GetInt64(int o) => _r.GetInt64(o);
        public override string GetName(int o) => _r.GetName(o); public override int GetOrdinal(string n) => _r.GetOrdinal(n); public override string GetString(int o) => _r.GetString(o);
        public override object GetValue(int o) => _r.GetValue(o); public override int GetValues(object[] v) => _r.GetValues(v); public override bool IsDBNull(int o) => _r.IsDBNull(o);
        public override bool NextResult() => _r.NextResult();
    }
}
