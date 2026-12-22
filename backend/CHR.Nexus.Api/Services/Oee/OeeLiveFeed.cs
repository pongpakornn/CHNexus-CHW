using System.Globalization;
using System.Net.Sockets;
using System.Text;
using Microsoft.Extensions.Hosting;
using CHR.Nexus.Api.Web;

namespace Nexus.Services;

// FiSMaC live feed (PLAN-oee-live7008.md). FiSMaC writes a status row to MySQL only when a state ENDS and keeps the running job
//   (target / actual / start) and the current stop (main / sub / technician / repair start) in memory. Its "Client Monitor" port 7008
//   serves all of that: we poll it exactly like the .159 client does (hello 000001 -> request 000200 -> snapshot 000201 -> close).
//   READ-ONLY: only those two client commands are ever sent. Hello bytes = config Oee:FeedHello (base64, secret store).

public sealed record FeedSlot(int EndHour, int Plan, int Act);

public sealed record FeedMachine(
    int SciNo, string Name, DateTime? Since, int Code, int SubCode, string MainStop, string SubStop,
    string Job, DateTime? JobStart, DateTime? RepairStart, string Technician, string Operator, string PartNo, string PartName,
    int PlanCount, long JobActual, int RealtimePlan, double? PlanCt, int TodayPlan, int Target, int Cavity, int ShiftActual,
    int TotalStopSec, int StopCount, IReadOnlyList<FeedSlot> Hourly,
    bool Enabled = true, bool Offline = false, DateTime? LastUp = null, DateTime? ShiftStart = null);
//  Enabled = field 2 (False = the last poll of the box got no answer; FiSMaC then says code 18 but keeps job / counts) · LastUp = last answer (null = never)
//  Offline = no answer for > 2 min (FiSMaC "Disconnect"): one missed poll is normal and is NOT offline

public sealed record FeedSnap(DateTime? ServerTime, IReadOnlyList<FeedMachine> Machines);

/// <summary>Pure parser of the 000201 snapshot (unit tested). Throws FormatException when the layout is not the known one.</summary>
public static class OeeFeedParser
{
    public const int Stride = 144;   // fields per machine record
    static OeeFeedParser() => Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);

    public static FeedSnap Parse(byte[] reply)
    {
        int head = LastIndexOf(reply, new byte[] { 0x14, 0x02 });
        if (head < 0) throw new FormatException("no frame start");
        int end = reply.Length;
        if (end >= 2 && reply[end - 2] == 0x03 && reply[end - 1] == 0x04) end -= 2;
        var text = Encoding.GetEncoding(874).GetString(reply, head + 2, end - head - 2);
        var f = text.Split('\x1e');
        if (f.Length < 2 || !int.TryParse(f[0], out int n) || n < 0 || 2 + n * Stride > f.Length) throw new FormatException("bad machine count");
        var list = new List<FeedMachine>(n);
        var server = Time(f[1]);
        for (int r = 0; r < n; r++)
        {
            int b = 2 + r * Stride;
            string F(int k) => f[b + k];
            if (F(2) is not ("True" or "False")) throw new FormatException($"record {r} misaligned");
            var slots = new List<FeedSlot>(24);
            for (int i = 0; i < 24; i++)   // stamp = slot end (HHmmss...), actual right before it, plan right after it
            {
                int s = 73 + i * 3;
                if (Time(F(s)) is { } t) slots.Add(new FeedSlot(t.Hour, Int(F(s + 1)), Int(F(s - 1))));
            }
            list.Add(new FeedMachine(
                Int(F(0)), F(1).Trim(), Time(F(5)), Int(F(7)), Int(F(8)), Clean(F(9)), Clean(F(10)),
                F(12).Trim(), Time(F(13)), Time(F(15)), Clean(F(16)), Clean(F(17)), F(18).Trim(), Clean(F(19)),
                Int(F(20)), Long(F(21)), Int(F(25)), Int(F(29)) is > 0 and var ct ? ct / 100.0 : null, Int(F(30)), Int(F(31)), Int(F(33)), Int(F(34)),
                Int(F(38)), Int(F(43)), slots,
                F(2) == "True", Time(F(4)) is { } up ? server is { } sv ? (sv - up).TotalSeconds > 120 : F(2) != "True" : server != null || F(2) != "True", Time(F(4)), Time(F(42))));
        }
        return new FeedSnap(server, list);
    }

    /// <summary>a box that missed a poll (not offline yet) keeps its last answered record, else its state flips to POWER OFF and back every few minutes</summary>
    public static FeedSnap Hold(FeedSnap prev, FeedSnap next) => prev == null ? next : next with
    {
        Machines = next.Machines.Select(m => !m.Enabled && !m.Offline && prev.Machines.FirstOrDefault(p => p.Enabled && p.Name == m.Name) is { } p ? p with { LastUp = m.LastUp } : m).ToList()
    };

    /// <summary>silent since FiSMaC itself was restarted: the record has no counts at all (2026-12-16, line .154)</summary>
    public static bool Blank(FeedMachine m) => m is { Offline: true, LastUp: null };

    public static bool OldShift(FeedMachine m, DateTime from) => m?.ShiftStart < from.AddHours(-1);   // 1 h: never a few minutes of clock / shift setup

    /// <summary>offline = POWER OFF whatever the last state was (a silent box must not go on counting RUN) · a box cut off before this shift keeps no shift counts.
    /// A line that worked through the shift change stays in its OLD shift in FiSMaC (its count goes on from last night): then only the hours of this shift count</summary>
    public static FeedMachine ForShift(FeedMachine m, DateTime from, DateTime now)
    {
        if (m.Offline) m = m with { Code = 18 };
        if (m.Offline && !(m.LastUp >= from)) return m with { ShiftActual = 0, RealtimePlan = 0, TotalStopSec = 0, StopCount = 0, Hourly = Array.Empty<FeedSlot>() };
        if (!OldShift(m, from)) return m;
        int hours = Math.Clamp((int)Math.Ceiling((now - from).TotalHours), 0, 24);
        var hs = Enumerable.Range(1, hours).Select(k => from.AddHours(k).Hour).ToHashSet();
        var mine = m.Hourly.Where(s => hs.Contains(s.EndHour)).ToList();
        return m with { ShiftActual = mine.Sum(s => s.Act), RealtimePlan = mine.Sum(s => s.Plan) };
    }

    // "HHmmssMMddyyyy"; FiSMaC's empty date is 1899-12-30
    public static DateTime? Time(string s) =>
        s != null && s.Length == 14 && DateTime.TryParseExact(s, "HHmmssMMddyyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) && d.Year > 2000 ? d : null;

    private static int Int(string s) => int.TryParse(s, NumberStyles.Integer, CultureInfo.InvariantCulture, out var v) ? v : 0;
    private static long Long(string s) => long.TryParse(s, NumberStyles.Integer, CultureInfo.InvariantCulture, out var v) ? v : 0;
    private static string Clean(string s) { s = s?.Trim(); return string.IsNullOrEmpty(s) || s is "-" or "*" ? null : s.Replace('\x01', ' '); }

    private static int LastIndexOf(byte[] a, byte[] p)
    {
        for (int i = a.Length - p.Length; i >= 0; i--)
        {
            int j = 0; while (j < p.Length && a[i + j] == p[j]) j++;
            if (j == p.Length) return i;
        }
        return -1;
    }
}

/// <summary>Polls FiSMaC :7008 every 1.5 s (Production API only, or Oee:FeedForce=true for a dev test). Latest = last good snapshot.</summary>
public sealed class OeeLiveFeed : BackgroundService
{
    private static readonly byte[] Request = Encoding.ASCII.GetBytes("\u0001000200\u0011000000\u0012000000\u0013000000\u0014\u0002\u0003\u0004");
    private static (FeedSnap Snap, DateTime AtUtc)? _latest;
    private static int _hash;

    /// <summary>last good snapshot when younger than maxAgeSec, else null (screens fall back to MySQL) · 5 min: a short feed outage shows the last real values under the DELAY banner (LagSec > 30), not a guess</summary>
    public static FeedSnap Fresh(int maxAgeSec = 300) =>
        _latest is { } l && (DateTime.UtcNow - l.AtUtc).TotalSeconds <= maxAgeSec ? l.Snap : null;
    private static DateTime? _startUtc;   // null = feed not used by this API
    /// <summary>seconds without a good snapshot (counts from start) · null = this API does not use the feed</summary>
    public static int? LagSec => _startUtc is { } s ? (int)(DateTime.UtcNow - (_latest?.AtUtc ?? s)).TotalSeconds : null;

    private readonly ILogger<OeeLiveFeed> _log;
    private readonly byte[] _hello;
    private readonly string _host;
    private readonly int _port;
    private readonly bool _on;

    public OeeLiveFeed(IConfiguration cfg, IHostEnvironment env, ILogger<OeeLiveFeed> log)
    {
        _log = log;
        _host = cfg["Oee:FeedHost"]?.Trim() ?? "";
        _port = int.TryParse(cfg["Oee:FeedPort"], out var p) ? p : 7008;
        try { _hello = string.IsNullOrWhiteSpace(cfg["Oee:FeedHello"]) ? null : Convert.FromBase64String(cfg["Oee:FeedHello"]); } catch { _hello = null; }
        _on = _host.Length > 0 && _hello != null && (env.IsProduction() || string.Equals(cfg["Oee:FeedForce"], "true", StringComparison.OrdinalIgnoreCase));
    }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (!_on) { _log.LogInformation("OeeLiveFeed off (needs Oee:FeedHost + Oee:FeedHello + Production API)"); return; }
        _startUtc = DateTime.UtcNow;
        int fails = 0;
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var snap = OeeFeedParser.Hold(_latest?.Snap, OeeFeedParser.Parse(await Cycle(ct)));
                _latest = (snap, DateTime.UtcNow);
                if (fails > 0) _log.LogInformation("OeeLiveFeed back after {n} failures", fails);
                fails = 0;
                int h = Signature(snap);
                if (h != _hash) { _hash = h; LiveBus.Publish("oee"); }   // open OEE screens pull now
            }
            catch (Exception e) when (!ct.IsCancellationRequested)
            {
                if (fails++ == 0) _log.LogWarning("OeeLiveFeed failed: {msg}", e.Message);
            }
            // healthy 1.5 s = the .159 client's own pace; after 3 failures back off to 30 s so FiSMaC is never hammered
            try { await Task.Delay(fails >= 3 ? 30000 : 1500, ct); } catch (OperationCanceledException) { }
        }
    }

    private async Task<byte[]> Cycle(CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(6));
        using var tcp = new TcpClient { NoDelay = true };
        await tcp.ConnectAsync(_host, _port, cts.Token);
        var s = tcp.GetStream();
        await s.WriteAsync(_hello, cts.Token);
        await ReadFrame(s, cts.Token);                 // 000002 ack
        await s.WriteAsync(Request, cts.Token);
        return await ReadFrame(s, cts.Token);          // 000201 snapshot
    }

    // frames end with 0x03 0x04; snapshot ~18 KB, cap 2 MB
    private static async Task<byte[]> ReadFrame(NetworkStream s, CancellationToken ct)
    {
        using var ms = new MemoryStream();
        var buf = new byte[65536];
        while (true)
        {
            int n = await s.ReadAsync(buf, ct);
            if (n == 0) throw new IOException("FiSMaC closed the connection");
            ms.Write(buf, 0, n);
            var a = ms.GetBuffer(); long len = ms.Length;
            if (len >= 2 && a[len - 2] == 0x03 && a[len - 1] == 0x04) return ms.ToArray();
            if (len > 2_000_000) throw new IOException("frame too large");
        }
    }

    // what the screens show (states, reasons, counts) - unchanged snapshot = no reload signal
    private static int Signature(FeedSnap s)
    {
        var h = new HashCode();
        foreach (var m in s.Machines) { h.Add(m.Offline); h.Add(m.Code); h.Add(m.SubCode); h.Add(m.Since); h.Add(m.Job); h.Add(m.JobActual); h.Add(m.ShiftActual); h.Add(m.Technician); h.Add(m.StopCount); }
        return h.ToHashCode();
    }
}
