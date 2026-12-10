using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// PALLET CONTROL (schema Pallet, database/nexus/156): copy of 5 columns of PalletDB.dbo.pallets (192.168.10.2, READ ONLY source).
public sealed record PalletRow(string PalletCode, string PalletType, string Status, string StatusText, DateTime? UpdatedAt);
public sealed record PalletCustomer(string Customer, string Name, int Total, int InStock, int Out, int Repair, int Other, List<string> Types);
public sealed class PalletSyncException : Exception { public PalletSyncException(string m) : base(m) { } }   // Thai message meant for the user
public sealed record PalletSyncResult(int Added, int Updated, int Unchanged, int Total, DateTime SyncedAt);

// pure rules (unit tested)
public static class PalletRules
{
    // source text is Thai: 'อยู่ในคลัง' (in stock) | 'ไม่อยู่ในคลัง/ส่งออก' (out) | 'ซ่อม...' (repair); check OUT first because it contains the IN text
    public static string MapStatus(string text)
    {
        var t = (text ?? "").Trim();
        if (t.Contains("ไม่อยู่ในคลัง") || t.Contains("ส่งออก")) return "OUT";
        if (t.Contains("ซ่อม")) return "REPAIR";
        if (t.Contains("อยู่ในคลัง")) return "IN";
        return "OTHER";
    }

    private static readonly Regex Digits = new(@"\d+", RegexOptions.Compiled);
    // natural order: "A NO.2" < "A NO.10" (digit runs compare as numbers)
    public static int NaturalCompare(string a, string b)
    {
        a ??= ""; b ??= "";
        int i = 0, j = 0;
        while (i < a.Length && j < b.Length)
        {
            if (char.IsDigit(a[i]) && char.IsDigit(b[j]))
            {
                int si = i, sj = j;
                while (i < a.Length && char.IsDigit(a[i])) i++;
                while (j < b.Length && char.IsDigit(b[j])) j++;
                var x = a[si..i].TrimStart('0'); var y = b[sj..j].TrimStart('0');
                int c = x.Length != y.Length ? x.Length.CompareTo(y.Length) : string.CompareOrdinal(x, y);
                if (c != 0) return c;
            }
            else
            {
                int c = char.ToUpperInvariant(a[i]).CompareTo(char.ToUpperInvariant(b[j]));
                if (c != 0) return c;
                i++; j++;
            }
        }
        return (a.Length - i).CompareTo(b.Length - j);
    }
}

public sealed class PalletService
{
    // set once in Program.cs from ConnectionStrings:Pallet (null / empty = sync disabled, the rest still works)
    public static string SourceConn { get; set; }
    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static DateTime _lastTry = DateTime.MinValue;
    private static DateTime? _lastRun;   // time of the last finished sync (falls back to MAX(SyncedAt) after a restart)
    private const string Fallback = "ยังไม่ได้ตั้งค่าการเชื่อมต่อ PalletDB (ConnectionStrings:Pallet) - ซิงก์ไม่ได้";

    private static SqlConnection Main() => new(GlobalConfig.ConnStr);

    public static bool SourceReady => !string.IsNullOrWhiteSpace(SourceConn) && !SourceConn.Contains('<');

    private sealed record Src(string Code, string Type, string Cust, string Status, string Text, DateTime? Up);
    private sealed record Cur(string PalletCode, string PalletType, string CustomerShort, string CustomerCode, string Status, string StatusText, DateTime? SourceUpdatedAt, DateTime? LocalUpdatedAt);

    private static string T(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }

    public DateTime? SyncedAt()
    {
        using var c = Main();
        return _lastRun ?? c.ExecuteScalar<DateTime?>("SELECT MAX(SyncedAt) FROM Pallet.Pallets");
    }

    public List<PalletCustomer> Summary()
    {
        using var c = Main();
        var rows = c.Query<(string Cust, string Type, string Status, string Name)>(
            @"SELECT ISNULL(NULLIF(p.CustomerShort, ''), '-') AS Cust, ISNULL(p.PalletType, '') AS [Type], p.Status,
                     NULLIF(ISNULL(NULLIF(mc.CustomerNameThai, ''), mc.CustomerName), '') AS Name
              FROM Pallet.Pallets p LEFT JOIN Master.Customers mc ON mc.CustomerCode = p.CustomerCode").ToList();
        return rows.GroupBy(r => r.Cust, StringComparer.OrdinalIgnoreCase).Select(g => new PalletCustomer(
            g.Key, g.Select(x => x.Name).FirstOrDefault(n => n != null) ?? g.Key, g.Count(),
            g.Count(x => x.Status == "IN"), g.Count(x => x.Status == "OUT"), g.Count(x => x.Status == "REPAIR"), g.Count(x => x.Status == "OTHER"),
            g.Select(x => x.Type).Where(t => t.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(t => t, Comparer<string>.Create(PalletRules.NaturalCompare)).ToList()))
            .OrderBy(x => x.Customer, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public List<PalletRow> Rows(string customer)
    {
        using var c = Main();
        var l = c.Query<PalletRow>(
            @"SELECT PalletCode, ISNULL(PalletType, '') AS PalletType, Status, StatusText, SourceUpdatedAt AS UpdatedAt FROM Pallet.Pallets
              WHERE (@c IS NULL OR ISNULL(NULLIF(CustomerShort, ''), '-') = @c)", new { c = string.IsNullOrWhiteSpace(customer) ? null : customer.Trim() }).ToList();
        l.Sort((a, b) => { int r = PalletRules.NaturalCompare(a.PalletType, b.PalletType); return r != 0 ? r : PalletRules.NaturalCompare(a.PalletCode, b.PalletCode); });
        return l;
    }

    // best effort, fire-and-forget: never blocks or fails the GET that calls it
    public void AutoSync(TimeSpan every)
    {
        if (!SourceReady || DateTime.UtcNow - _lastTry < every) return;
        _lastTry = DateTime.UtcNow;   // set before the task starts: no second run while this one is going
        _ = Task.Run(() => { try { Sync(); } catch { /* stale data is still shown */ } });
    }

    // copy source -> Pallet.Pallets (upsert; rows that vanished from the source are left as they are)
    public PalletSyncResult Sync()
    {
        if (!SourceReady) throw new PalletSyncException(Fallback);
        if (!Gate.Wait(0)) throw new PalletSyncException("กำลังซิงก์อยู่ กรุณารอสักครู่");
        try
        {
            _lastTry = DateTime.UtcNow;
            var sb = new SqlConnectionStringBuilder(SourceConn) { ConnectTimeout = 5, ApplicationIntent = ApplicationIntent.ReadOnly, ApplicationName = "CHR-Nexus Pallet (read-only)" };
            List<Src> src;
            try
            {
                using var sc = new SqlConnection(sb.ConnectionString);
                src = sc.Query<(string p_id, string pallet_type, string customer_short, string pallet_status, DateTime? p_up_date)>(
                    "SELECT p_id, pallet_type, customer_short, pallet_status, p_up_date FROM dbo.pallets ORDER BY p_up_date DESC")
                    .Where(r => !string.IsNullOrWhiteSpace(r.p_id))
                    .Select(r => new Src(T(r.p_id, 100), T(r.pallet_type, 100), T(r.customer_short, 100), PalletRules.MapStatus(r.pallet_status), T(r.pallet_status, 200), r.p_up_date))
                    .GroupBy(r => r.Code, StringComparer.OrdinalIgnoreCase).Select(g => g.First()).ToList();
            }
            catch (SqlException) { throw new PalletSyncException("เชื่อมต่อ PalletDB ไม่สำเร็จ - ลองใหม่อีกครั้ง หรือแจ้ง Admin"); }

            using var c = Main();
            c.Open();
            bool master = Nexus.Helpers.DbSchema.HasPalletMaster;   // script 157 missing = old behaviour (no local-edit rule)
            string guard = master ? "AND (t.LocalUpdatedAt IS NULL OR TRY_CONVERT(datetime2, @up, 121) > t.LocalUpdatedAt)" : "";
            var cust = c.Query<string>("SELECT CustomerCode FROM Master.Customers").ToDictionary(x => x, x => x, StringComparer.OrdinalIgnoreCase);
            var cur = c.Query<Cur>("SELECT PalletCode, PalletType, CustomerShort, CustomerCode, Status, StatusText, SourceUpdatedAt, " + (master ? "LocalUpdatedAt" : "CAST(NULL AS datetime2) AS LocalUpdatedAt") + " FROM Pallet.Pallets")
                .ToDictionary(x => x.PalletCode, StringComparer.OrdinalIgnoreCase);
            int added = 0, updated = 0, same = 0;
            var change = new List<object>();
            foreach (var s in src)
            {
                string cc = cust.TryGetValue(s.Cust, out var m) ? m : null;
                var p = new { code = s.Code, type = s.Type, cust = s.Cust, cc, status = s.Status, text = s.Text, up = s.Up?.ToString("yyyy-MM-dd HH:mm:ss.fffffff") };   // string: a DateTime parameter is sent as datetime and loses precision
                if (!cur.TryGetValue(s.Code, out var o)) { added++; change.Add(p); }
                else if (!PalletScanRules.SourceWins(s.Up, o.LocalUpdatedAt)) same++;   // edited in CHR-Nexus after the source row: keep the local scan
                else if (o.PalletType != s.Type || o.CustomerShort != s.Cust || o.CustomerCode != cc || o.Status != s.Status || o.StatusText != s.Text || o.SourceUpdatedAt != s.Up) { updated++; change.Add(p); }
                else same++;
            }
            var now = DateTime.Now;
            using (var tx = c.BeginTransaction())
            {
                if (change.Count > 0)
                    c.Execute($@"MERGE Pallet.Pallets WITH (HOLDLOCK) AS t USING (SELECT @code AS Code) AS s ON t.PalletCode = s.Code
                                WHEN MATCHED {guard} THEN UPDATE SET PalletType = @type, CustomerShort = @cust, CustomerCode = @cc, Status = @status, StatusText = @text, SourceUpdatedAt = TRY_CONVERT(datetime2, @up, 121), SyncedAt = SYSDATETIME()
                                WHEN NOT MATCHED THEN INSERT (PalletCode, PalletType, CustomerShort, CustomerCode, Status, StatusText, SourceUpdatedAt, SyncedAt)
                                     VALUES (@code, @type, @cust, @cc, @status, @text, TRY_CONVERT(datetime2, @up, 121), SYSDATETIME());", change, tx);
                tx.Commit();
            }
            if (change.Count > 0) LiveBus.Publish("pallets");
            _lastRun = now;
            return new PalletSyncResult(added, updated, same, src.Count, now);
        }
        finally { Gate.Release(); }
    }
}
