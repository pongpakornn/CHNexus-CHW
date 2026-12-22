using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// PALLET CONTROL (schema Pallet, database/nexus/156): pallets added by hand / Excel import, or copied by SYNC from an optional PalletDB (5 columns, READ ONLY source).
public sealed record PalletRow(string PalletCode, string PalletType, string Status, string StatusText, DateTime? UpdatedAt);
public sealed record PalletCustomer(string Customer, string Name, int Total, int InStock, int Out, int Repair, int Other, List<string> Types);
public sealed class PalletSyncException : Exception { public PalletSyncException(string m) : base(m) { } }   // Thai message meant for the user
public sealed record PalletSyncResult(int Added, int Updated, int Unchanged, int Total, DateTime SyncedAt);
public sealed record PalletBoardRow(string Customer, string CustomerName, string PalletCode, string PalletType, string Status, string StatusText, DateTime? UpdatedAt, int InFreq, int OutFreq, int RepairFreq, DateTime? LastMoveAt);
public sealed record PalletMonth(string Customer, int Month, int In, int Out, int Repair);

// pure rules of the board / export (unit tested)
public static class PalletBoardRules
{
    // [From, To) window: day = that date, month = 1st..end of month, year = Jan 1..Dec 31; null = unknown period
    public static (DateTime From, DateTime To)? Window(string period, DateTime date)
    {
        var d = date.Date;
        return (period ?? "").Trim().ToLowerInvariant() switch
        {
            "day" => (d, d.AddDays(1)),
            "month" => (new DateTime(d.Year, d.Month, 1), new DateTime(d.Year, d.Month, 1).AddMonths(1)),
            "year" => (new DateTime(d.Year, 1, 1), new DateTime(d.Year + 1, 1, 1)),
            _ => null
        };
    }

    public static string PeriodText(string period, DateTime date) => (period ?? "").Trim().ToLowerInvariant() switch
    {
        "day" => date.ToString("dd/MM/yyyy", System.Globalization.CultureInfo.InvariantCulture),
        "month" => date.ToString("MM/yyyy", System.Globalization.CultureInfo.InvariantCulture),
        _ => date.Year.ToString(System.Globalization.CultureInfo.InvariantCulture)
    };

    // FREQ per pallet from grouped (PalletCode, Action, count); REGISTER (and anything else) is ignored
    public static Dictionary<string, (int In, int Out, int Repair)> Freq(IEnumerable<(string Code, string Action, int N)> g)
    {
        var d = new Dictionary<string, (int In, int Out, int Repair)>(StringComparer.OrdinalIgnoreCase);
        foreach (var (code, action, n) in g)
        {
            d.TryGetValue(code, out var f);
            switch (action) { case "IN": f.In += n; break; case "OUT": f.Out += n; break; case "REPAIR": f.Repair += n; break; default: continue; }
            d[code] = f;
        }
        return d;
    }

    public static (int Count, int In, int Out, int Repair) Total(IEnumerable<PalletBoardRow> rows)
    {
        int c = 0, i = 0, o = 0, r = 0;
        foreach (var x in rows) { c++; i += x.InFreq; o += x.OutFreq; r += x.RepairFreq; }
        return (c, i, o, r);
    }
}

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
        if (!SourceReady) return null;   // no source = never synced (SyncedAt of a hand-made row is only its creation time)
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

    // every pallet with FREQ (IN / OUT / REPAIR) from Pallet.PalletMoves inside [from, to); one grouped query, REGISTER ignored
    public List<PalletBoardRow> Board(DateTime from, DateTime to)
    {
        using var c = Main();
        var pal = c.Query<(string Cust, string Name, string Code, string Type, string Status, string Text, DateTime? Up)>(
            @"SELECT ISNULL(NULLIF(p.CustomerShort, ''), '-') AS Cust,
                     NULLIF(ISNULL(NULLIF(mc.CustomerNameThai, ''), mc.CustomerName), '') AS Name,
                     p.PalletCode AS Code, ISNULL(p.PalletType, '') AS [Type], p.Status, p.StatusText AS [Text], p.SourceUpdatedAt AS Up
              FROM Pallet.Pallets p LEFT JOIN Master.Customers mc ON mc.CustomerCode = p.CustomerCode").ToList();
        var freq = new Dictionary<string, (int In, int Out, int Repair)>(); var last = new Dictionary<string, DateTime>(StringComparer.OrdinalIgnoreCase);
        if (Nexus.Helpers.DbSchema.HasPalletMaster)
        {
            var g = c.Query<(string Code, string Action, int N, DateTime Last)>(
                @"SELECT PalletCode AS Code, Action, COUNT(*) AS N, MAX(MovedAt) AS [Last] FROM Pallet.PalletMoves
                  WHERE MovedAt >= @from AND MovedAt < @to GROUP BY PalletCode, Action", new { from, to }).ToList();
            freq = PalletBoardRules.Freq(g.Select(x => (x.Code, x.Action, x.N)));
            foreach (var x in g) if (x.Action != "REGISTER" && (!last.TryGetValue(x.Code, out var l) || x.Last > l)) last[x.Code] = x.Last;
        }
        var names = pal.Where(x => x.Name != null).GroupBy(x => x.Cust, StringComparer.OrdinalIgnoreCase).ToDictionary(x => x.Key, x => x.First().Name, StringComparer.OrdinalIgnoreCase);
        var rows = pal.Select(x =>
        {
            freq.TryGetValue(x.Code, out var f);
            return new PalletBoardRow(x.Cust, names.TryGetValue(x.Cust, out var n) ? n : x.Cust, x.Code, x.Type, x.Status, x.Text, x.Up, f.In, f.Out, f.Repair, last.TryGetValue(x.Code, out var lm) ? lm : null);
        }).ToList();
        rows.Sort((a, b) =>
        {
            int r = string.Compare(a.Customer, b.Customer, StringComparison.OrdinalIgnoreCase);
            if (r == 0) r = PalletRules.NaturalCompare(a.PalletType, b.PalletType);
            return r != 0 ? r : PalletRules.NaturalCompare(a.PalletCode, b.PalletCode);
        });
        return rows;
    }

    // non-zero (customer, month) pairs of one year + years that have moves (current year always, newest first)
    public (List<PalletMonth> Months, List<int> Years) BoardMonths(int year)
    {
        var years = new List<int> { DateTime.Today.Year }; var months = new List<PalletMonth>();
        if (!Nexus.Helpers.DbSchema.HasPalletMaster) return (months, years);
        using var c = Main();
        years.AddRange(c.Query<int>("SELECT DISTINCT YEAR(MovedAt) FROM Pallet.PalletMoves"));
        var from = new DateTime(year, 1, 1);
        var g = c.Query<(string Cust, int Month, string Action, int N)>(
            @"SELECT ISNULL(NULLIF(p.CustomerShort, ''), '-') AS Cust, MONTH(m.MovedAt) AS [Month], m.Action, COUNT(DISTINCT m.PalletCode) AS N   -- charts count pallets, not scans
              FROM Pallet.PalletMoves m JOIN Pallet.Pallets p ON p.PalletCode = m.PalletCode   -- same pallets as Board (orphan moves would skew the chart vs table)
              WHERE m.MovedAt >= @from AND m.MovedAt < @to AND m.Action IN ('IN','OUT','REPAIR')
              GROUP BY ISNULL(NULLIF(p.CustomerShort, ''), '-'), MONTH(m.MovedAt), m.Action", new { from, to = from.AddYears(1) });
        foreach (var k in g.GroupBy(x => (x.Cust.ToUpperInvariant(), x.Month)))
            months.Add(new PalletMonth(k.First().Cust, k.Key.Month, k.Where(x => x.Action == "IN").Sum(x => x.N), k.Where(x => x.Action == "OUT").Sum(x => x.N), k.Where(x => x.Action == "REPAIR").Sum(x => x.N)));
        return (months.OrderBy(x => x.Customer, StringComparer.OrdinalIgnoreCase).ThenBy(x => x.Month).ToList(), years.Distinct().OrderByDescending(x => x).ToList());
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
            var sb = new SqlConnectionStringBuilder(SourceConn) { ConnectTimeout = 5, ApplicationIntent = ApplicationIntent.ReadOnly, ApplicationName = $"{Edition.AppName} Pallet (read-only)" };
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
