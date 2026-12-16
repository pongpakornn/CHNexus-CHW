using System.Data;
using System.Globalization;
using Microsoft.Data.SqlClient;
using MySqlConnector;

namespace CHR.Nexus.Api.Web;

// OEE poller: G'TEK FiSMaC MySQL (read-only SELECT) -> SQL Server CHR-OEE. Near-realtime (1 s tick).
//   Every tick: ONE probe (MAX(INDEX_NO) of the hot tables) -> sync only tables that moved. Cold tables every 60 s.
//   Mutable rows (actual_hr_data / op_data tails, sys_sci) are compared by in-memory row text -> only changed rows are rewritten (CHR-OEE is FULL recovery: no churn).
//   DIMENSION: full replace every 5 min. Connections come from config only: ConnectionStrings:OeeSource (MySQL) / OeeDest (CHR-OEE). Missing = service idles.
public sealed class OeeSyncService : BackgroundService
{
    private static readonly string[] Hot =
    {
        "status_data","status_data_temp","actual_hr_data","shift_oee_all_data","shift_oee_data","stop_by_day_data","ng_data","op_data","jb_data"
    };
    private static readonly string[] Cold = { "lt_data","nc_data","hold_data","bk_data","unc_data","sys_client","op_jb_data" };
    private static readonly string[] Mutable = { "actual_hr_data", "op_data" };   // rows updated in place at source
    private static readonly string[] Dimension =
    {
        "sys_tcp","stop_map","part_map","op_map","ng_map","jb_map","process_map","image_map","sys_status"
    };
    private const int Batch = 5000, MaxBatchesPerCycle = 20, TailRows = 300;   // throttle: <=100k rows/table/cycle, rest next tick
    private static readonly TimeSpan Tick = TimeSpan.FromSeconds(1), TailEvery = TimeSpan.FromSeconds(5), ColdEvery = TimeSpan.FromSeconds(60), DimEvery = TimeSpan.FromMinutes(5);

    // health for the API (no secrets in text)
    public static DateTime? LastTickUtc, LastChangeUtc, LastOkUtc;   // LastOkUtc = last tick with no error at all
    public static string LastError;

    private readonly ILogger<OeeSyncService> _log;
    private readonly string _src, _dst;
    private readonly Dictionary<string, (string[] Cols, HashSet<string> Bits)> _meta = new();   // dest columns per table (cached)
    private readonly Dictionary<string, long> _wm = new();                                       // in-memory watermarks (truth = dbo.SyncState)
    private readonly Dictionary<string, Dictionary<long, string>> _seen = new();                 // row text per key, for change detection
    private readonly Dictionary<string, DateTime> _warned = new();
    private string _tickErr;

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
        LastOkUtc = DateTime.UtcNow;   // lag counts from start: a fresh process is not "stale" before its first tick, a failing one goes stale after it
        DateTime lastDim = DateTime.MinValue, lastCold = DateTime.MinValue, lastTail = DateTime.MinValue;
        bool ready = false;
        while (!ct.IsCancellationRequested)
        {
            var t0 = DateTime.UtcNow;
            _tickErr = null; int wrote = 0;
            try
            {
                if (!ready) { await EnsureStateAsync(ct); ready = true; }
                await using var src = new MySqlConnection(_src); await src.OpenAsync(ct);
                await using var dst = new SqlConnection(_dst); await dst.OpenAsync(ct);

                var max = await ProbeAsync(src, ct);
                foreach (var t in Hot)
                    if (max.GetValueOrDefault(t) > _wm.GetValueOrDefault(t)) wrote += await Guard(t, () => SyncIncrementalAsync(t, src, dst, ct));

                if (t0 - lastCold >= ColdEvery) { lastCold = t0; foreach (var t in Cold) wrote += await Guard(t, () => SyncIncrementalAsync(t, src, dst, ct)); }

                if (t0 - lastTail >= TailEvery)
                {
                    lastTail = t0;
                    foreach (var t in Mutable)
                    {
                        long wm = _wm.GetValueOrDefault(t);
                        wrote += await Guard(t + " tail", () => SyncChangedAsync(t, "INDEX_NO", $"`INDEX_NO` > {Math.Max(0, wm - TailRows)} AND `INDEX_NO` <= {wm}", wm - 2 * TailRows, src, dst, ct));
                    }
                }

                wrote += await Guard("sys_sci", () => SyncChangedAsync("sys_sci", "Index", null, long.MinValue, src, dst, ct));   // live hourly counters

                if (t0 - lastDim >= DimEvery)
                {
                    foreach (var t in Dimension) await Guard(t, () => ReplaceAsync(t, null, ct));
                    lastDim = t0;
                }
            }
            catch (OperationCanceledException) { break; }
            catch (Exception ex) { _tickErr = Describe("cycle", ex); Warn("cycle", ex); }   // e.g. dest down: retry next tick
            LastError = _tickErr; LastTickUtc = DateTime.UtcNow;
            if (_tickErr == null) LastOkUtc = LastTickUtc;
            if (wrote > 0) { LastChangeUtc = LastTickUtc; LiveBus.Publish("oee"); }
            try { await Task.Delay((int)Math.Max(0, (Tick - (DateTime.UtcNow - t0)).TotalMilliseconds), ct); } catch (OperationCanceledException) { break; }
        }
    }

    private static string Describe(string what, Exception ex) { var m = ex.Message; return $"{what}: {ex.GetType().Name}: {(m.Length > 200 ? m[..200] : m)}"; }

    // log at most once / 30 s per key so a down box does not flood the log at 1 tick/s
    private void Warn(string key, Exception ex)
    {
        if (_warned.TryGetValue(key, out var at) && DateTime.UtcNow - at < TimeSpan.FromSeconds(30)) return;
        _warned[key] = DateTime.UtcNow;
        _log.LogWarning(ex, "OeeSync {Key} failed", key);
    }

    private async Task<int> Guard(string name, Func<Task<int>> work)
    {
        try { return await work(); }
        catch (OperationCanceledException) { throw; }
        catch (Exception ex) { _tickErr ??= Describe(name, ex); Warn(name, ex); return 0; }   // one bad table must not stop the rest
    }

    // one cheap statement: MAX(INDEX_NO) (PK) of every hot table
    private static async Task<Dictionary<string, long>> ProbeAsync(MySqlConnection src, CancellationToken ct)
    {
        await using var cmd = new MySqlCommand("SELECT " + string.Join(",", Hot.Select(t => $"(SELECT MAX(`INDEX_NO`) FROM `{t}`) AS `{t}`")), src);
        await using var rd = await cmd.ExecuteReaderAsync(ct);
        var r = new Dictionary<string, long>();
        if (await rd.ReadAsync(ct)) for (int i = 0; i < rd.FieldCount; i++) r[rd.GetName(i)] = rd.IsDBNull(i) ? 0 : Convert.ToInt64(rd.GetValue(i));
        return r;
    }

    // create dbo.SyncState if missing + seed watermark from MAX(INDEX_NO) already in dest (so backfilled rows are never re-pulled); load watermarks into memory
    private async Task EnsureStateAsync(CancellationToken ct)
    {
        await using var c = new SqlConnection(_dst);
        await c.OpenAsync(ct);
        await Exec(c, @"IF OBJECT_ID('dbo.SyncState','U') IS NULL CREATE TABLE dbo.SyncState(
            TableName NVARCHAR(64) NOT NULL CONSTRAINT PK_SyncState PRIMARY KEY, LastIndexNo BIGINT NOT NULL, LastSyncAt DATETIME2(0) NULL)", ct);
        foreach (var t in Hot.Concat(Cold))
            await Exec(c, $"IF NOT EXISTS(SELECT 1 FROM dbo.SyncState WHERE TableName=@t) INSERT dbo.SyncState(TableName,LastIndexNo,LastSyncAt) SELECT @t, ISNULL(MAX([INDEX_NO]),0), NULL FROM dbo.[{t}]", ct, ("@t", t));
        await using var cmd = new SqlCommand("SELECT TableName, LastIndexNo FROM dbo.SyncState", c);
        await using var r = await cmd.ExecuteReaderAsync(ct);
        while (await r.ReadAsync(ct)) _wm[r.GetString(0)] = r.GetInt64(1);
    }

    private async Task<int> SyncIncrementalAsync(string table, MySqlConnection src, SqlConnection dst, CancellationToken ct)
    {
        var (cols, bits) = await MetaAsync(table, ct);
        long wm = _wm.GetValueOrDefault(table);
        string sel = SelectList(cols, bits);
        int total = 0; bool moved = false;   // moved = the other API wrote rows: nothing to insert, but our open screens must still refresh
        for (int i = 0; i < MaxBatchesPerCycle; i++)
        {
            // more than one API (server + dev PC) may sync into the same CHR-OEE: lock the watermark row and start from it, else a row
            // the other one already wrote fails on the PK at every tick and the screens stay on DELAY until a restart
            await using var tx = (SqlTransaction)await dst.BeginTransactionAsync(ct);
            await using (var lk = new SqlCommand("SELECT LastIndexNo FROM dbo.SyncState WITH (UPDLOCK, HOLDLOCK) WHERE TableName=@t", dst, tx) { CommandTimeout = 5 })
            {
                lk.Parameters.AddWithValue("@t", table);
                if (await lk.ExecuteScalarAsync(ct) is long stored) { moved |= stored > wm; _wm[table] = wm = stored; }
            }
            await using var cmd = new MySqlCommand($"SELECT {sel} FROM `{table}` WHERE `INDEX_NO` > @wm ORDER BY `INDEX_NO` LIMIT {Batch}", src);
            cmd.Parameters.AddWithValue("@wm", wm);
            await using var rd = await cmd.ExecuteReaderAsync(ct);
            // watermark moves in the same transaction as the rows -> crash-safe, no dup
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
            wm = _wm[table] = max; total += n;
            if (n < Batch) break;
        }
        return total > 0 ? total : moved ? 1 : 0;
    }

    // re-read rows (WHERE or all), keep only rows whose text differs from the last copy we wrote, replace those in dest in one tx.
    // seen = row text per key (first pass: everything is "new" -> one rewrite after restart). Keys < pruneBelow are forgotten.
    private async Task<int> SyncChangedAsync(string table, string keyCol, string where, long pruneBelow, MySqlConnection src, SqlConnection dst, CancellationToken ct)
    {
        var (cols, bits) = await MetaAsync(table, ct);
        if (!_seen.TryGetValue(table, out var seen)) _seen[table] = seen = new();
        var dt = new DataTable();
        var texts = new List<(long Key, string Text)>();
        await using (var cmd = new MySqlCommand($"SELECT {SelectList(cols, bits)} FROM `{table}`" + (where == null ? "" : " WHERE " + where), src))
        await using (var rd = await cmd.ExecuteReaderAsync(ct))
        {
            for (int i = 0; i < rd.FieldCount; i++) dt.Columns.Add(rd.GetName(i), rd.GetFieldType(i));
            int k = rd.GetOrdinal(keyCol);
            var v = new object[rd.FieldCount];
            while (await rd.ReadAsync(ct))
            {
                rd.GetValues(v);
                string text = string.Join("\u001f", v.Select(x => x is DateTime d ? d.Ticks.ToString(CultureInfo.InvariantCulture) : Convert.ToString(x, CultureInfo.InvariantCulture)));
                long key = Convert.ToInt64(v[k]);
                if (seen.TryGetValue(key, out var old) && old == text) continue;
                dt.Rows.Add(v); texts.Add((key, text));
            }
        }
        if (pruneBelow != long.MinValue) foreach (var key in seen.Keys.Where(x => x < pruneBelow).ToList()) seen.Remove(key);
        if (dt.Rows.Count == 0) return 0;
        await using var tx = (SqlTransaction)await dst.BeginTransactionAsync(ct);
        await Exec(dst, $"DELETE FROM dbo.[{table}] WHERE [{keyCol}] IN ({string.Join(",", texts.Select(x => x.Key))})", ct, tx);   // keys are longs read from the source
        using (var bc = NewBulk(dst, tx, table, cols)) await bc.WriteToServerAsync(dt, ct);
        await tx.CommitAsync(ct);
        foreach (var (key, text) in texts) seen[key] = text;
        return dt.Rows.Count;
    }

    // full replace in one transaction (readers never see an empty table)
    private async Task<int> ReplaceAsync(string table, string where, CancellationToken ct)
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
        return 0;   // dimensions are not counted as "change" (no live publish every 5 min)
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
