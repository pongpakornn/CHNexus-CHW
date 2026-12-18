using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Web;

// 🔔 OEE -> Admin alerts (chat card + Toast via ChatFeed + bell), checked every 45 s
//   reads the SAME 1 s live build the OEE screens use (no extra FIS / CHR-OEE load) · rules = OeeAlertRules (unit-tested)
//   once only: every alert is CLAIMED first by INSERT into CHR-OEE OEE.Notices (PK NoticeKey) -> two API instances (dev + .56) never double-send
//   recipients = OeeAlertRecipients: Admin (UserLevel 1 / IsMasterAdmin) + chosen positions (default every head) that have the OEE right · sender "OEE" · every send -> SystemLogs OEE_NOTIFY
//   RELEASE + SYNC only from a Production API (SYNC keys come from this process's poller clock, so only one process may own them; and only where the poller runs)
//   warm-up: right after a restart a machine alerts only once its pieces were seen moving (OeeAlertRules.IsWarm / Seen) - no false BREAK DOWN after deploy
//   a claim that reached nobody is deleted again -> the next round retries
//   CT = what to update in MASTER DATA › PRODUCTION PLAN for a right P (Admins only, own message with go buttons) · needs database/oee/03_OEE_Notices_CT.sql
//   no OeeDest / no OEE.Notices table (script database/oee/02_OEE_Notices.sql) / no chat = does nothing
public sealed class OeeAlertService : BackgroundService
{
    private static readonly TimeSpan Every = TimeSpan.FromSeconds(45);
    public const string Sender = "OEE";   // chat shows "OEE" + the OEE art (no Nexus.Users row; the chat falls back to the id as the name) · older cards were sent as SYSTEM and stay as they are

    // latest live snapshot for the bell (read by NotificationsController, no extra query)
    public static OeeLiveAlerts Latest { get; private set; }
    public static DateTime? LatestAt { get; private set; }
    public static bool Warm => OeeAlertRules.IsWarm(DateTime.Now - Started);
    private static readonly DateTime Started = System.Diagnostics.Process.GetCurrentProcess().StartTime;

    private readonly string _cs;
    private readonly bool _prod;
    private readonly ILogger<OeeAlertService> _log;
    private bool _released, _ready;

    public OeeAlertService(IConfiguration cfg, IHostEnvironment env, ILogger<OeeAlertService> log)
    {
        _cs = cfg.GetConnectionString("OeeDest");
        _prod = env.IsProduction();
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(_cs)) return;
        try { await Task.Delay(TimeSpan.FromSeconds(30), ct); } catch (OperationCanceledException) { return; }
        while (!ct.IsCancellationRequested)
        {
            try { Run(); }
            catch (Exception ex) { _log.LogDebug(ex, "OeeAlert cycle"); }   // OEE DB down etc.: next cycle retries
            try { await Task.Delay(Every, ct); } catch (OperationCanceledException) { return; }
        }
    }

    private void Run()
    {
        var a = new OeeAnalyticsService(_cs).LiveAlerts();
        Latest = a; LatestAt = DateTime.Now;
        if (!DbSchema.HasChat || !TableReady()) return;   // never claim what cannot be delivered

        if (_prod && !_released)
            _released = Claim(OeeAlertRules.ReleaseKey(OeeRelease.Version), OeeAlertRules.Release, null, null, "OEE " + OeeRelease.Version) is not { } rk   // other API sent it
                || Send(OeeAlertRules.ReleaseBody(OeeRelease.Version, OeeRelease.Lines), new[] { rk }, OeeAlertRules.Release, "OEE " + OeeRelease.Version) > 0;

        var claimed = new List<OeeEvent>();
        try
        {
            foreach (var e in OeeAlertRules.Detect(a, Warm))
                if (Claim(OeeAlertRules.KeyOf(e), e.Kind, e.MachineKey, e.Start, e.Line) != null) claimed.Add(e);
        }
        finally   // a later claim failing never strands the ones already won: send them (or release them) now
        {
            if (claimed.Count > 0)
                Send(OeeAlertRules.MachineBody(claimed, a.Now), claimed.Select(e => OeeAlertRules.KeyOf(e.Kind, e.MachineKey, e.Start)).ToList(),
                     string.Join(",", claimed.Select(e => e.Kind).Distinct()), string.Join(" | ", claimed.Select(e => $"{e.Kind} {e.Name}")));
        }

        RunCt(a);

        // SYNC: start = last good tick of THIS process (stable while failing -> one key per outage)
        if (!_prod || OeeSyncService.LastOkUtc is not { } okUtc) return;
        int lag = (int)(DateTime.UtcNow - okUtc).TotalSeconds;
        var since = DateTime.SpecifyKind(okUtc, DateTimeKind.Utc).ToLocalTime();
        if (OeeAlertRules.IsStale(lag))
        {
            if (Claim(OeeAlertRules.KeyOf(OeeAlertRules.Sync, null, since), OeeAlertRules.Sync, null, since, $"OEE SYNC ค้างตั้งแต่ {since:HH:mm}") is { } sk)
                Send(OeeAlertRules.StaleBody(since, lag), new[] { sk }, OeeAlertRules.Sync, $"since {since:yyyy-MM-dd HH:mm:ss}");
            return;
        }
        using var c = new SqlConnection(_cs);
        var open = c.Query<DateTime>(@"
            SELECT s.EventStart FROM OEE.Notices s
            WHERE s.Kind = 'SYNC' AND s.CreatedDate > DATEADD(DAY, -2, SYSDATETIME())
              AND NOT EXISTS (SELECT 1 FROM OEE.Notices r WHERE r.Kind = 'SYNCOK' AND r.EventStart = s.EventStart)").ToList();
        foreach (var st in open)
            if (Claim(OeeAlertRules.KeyOf(OeeAlertRules.SyncOk, null, st), OeeAlertRules.SyncOk, null, st, $"OEE SYNC กลับมาปกติ (ค้างตั้งแต่ {st:HH:mm})") is { } ok)
                Send(OeeAlertRules.RecoveredBody(st, DateTime.Now), new[] { ok }, OeeAlertRules.SyncOk, $"since {st:yyyy-MM-dd HH:mm:ss}");
    }

    // CT: what an Admin must fix in MASTER DATA › PRODUCTION PLAN (OeeAlertRules.DetectCt) · Admins only, own message, max one batch per round
    //   keys this process already saw claimed are skipped (no INSERT attempt every 45 s) · OEE.Notices without 'CT' in its CHECK (script 03 not run) = CT alerts off, logged once
    private readonly HashSet<string> _ctDone = new();
    private bool _ctOff;

    private void RunCt(OeeLiveAlerts a)
    {
        if (_ctOff) return;
        if (_ctDone.Count > 5000) _ctDone.Clear();   // shortcut: memory only; a cleared key just costs one INSERT attempt that the claim refuses
        var claimed = new List<OeeEvent>();
        try
        {
            foreach (var e in OeeAlertRules.DetectCt(a, Warm))
            {
                var key = OeeAlertRules.KeyOf(e);
                if (_ctDone.Contains(key)) continue;
                if (OeeAlertRules.CtBatch(claimed.Append(e)).Count <= claimed.Count) break;   // message full: the rest next round
                if (Claim(key, e.Kind, e.MachineKey, e.Start, e.Line) != null) claimed.Add(e);
                _ctDone.Add(key);
            }
        }
        catch (SqlException ex) when (ex.Number == 547) { _ctOff = true; _log.LogWarning("OEE CT alerts off: run database/oee/03_OEE_Notices_CT.sql (OEE.Notices CHECK has no 'CT')"); }
        finally
        {
            if (claimed.Count > 0)
            {
                var keys = claimed.Select(OeeAlertRules.KeyOf).ToList();
                if (Send(OeeAlertRules.CtBody(claimed, a.Now), keys, OeeAlertRules.Ct, string.Join(" | ", claimed.Select(e => $"{e.Name} {e.Key}")), adminOnly: true) == 0)
                    foreach (var k in keys) _ctDone.Remove(k);   // released: try again next round
            }
        }
    }

    private bool TableReady()
    {
        if (_ready) return true;   // created once, never dropped while running: no connection every 45 s
        using var c = new SqlConnection(_cs);
        return _ready = c.ExecuteScalar<int?>("SELECT OBJECT_ID(N'OEE.Notices', N'U')") != null;
    }

    /// <summary>INSERT the notice row; returns the key when THIS instance won it, null when it was already claimed (here or by the other API)</summary>
    private string Claim(string key, string kind, string machine, DateTime? start, string title)
    {
        try
        {
            using var c = new SqlConnection(_cs);
            int n = c.Execute(@"
                INSERT OEE.Notices (NoticeKey, Kind, MachineKey, EventStart, Title, CreatedBy)
                SELECT @key, @kind, @machine, @start, @title, @by
                WHERE NOT EXISTS (SELECT 1 FROM OEE.Notices WITH (UPDLOCK, HOLDLOCK) WHERE NoticeKey = @key)",
                new { key, kind, machine, start, title = title.Length > 400 ? title[..400] : title, by = Sender });
            return n == 1 ? key : null;
        }
        catch (SqlException ex) when (ex.Number is 2627 or 2601) { return null; }   // the other instance inserted first
    }

    /// <summary>chat to every recipient; returns how many got it · 0 = the claims are released (deleted) so the next round tries again</summary>
    private int Send(string body, IReadOnlyList<string> keys, string kind, string detail, bool adminOnly = false)
    {
        int n = 0;
        try
        {
            var chat = new ChatService();
            var users = adminOnly ? OeeAlertRecipients.Users().Where(u => u.Level == 1 || u.IsMaster) : OeeAlertRecipients.Recipients();
            foreach (var to in users.Select(u => u.UserId))
                try { chat.Send(Sender, to, body); n++; }
                catch (Exception ex) { _log.LogDebug(ex, "OeeAlert chat to {User}", to); }   // one bad row never stops the rest
        }
        catch (Exception ex) { _log.LogDebug(ex, "OeeAlert recipients"); }   // Nexus DB down: nobody got it
        try
        {
            using var c = new SqlConnection(_cs);
            if (n == 0) c.Execute("DELETE OEE.Notices WHERE NoticeKey IN @keys", new { keys });
            else c.Execute("UPDATE OEE.Notices SET Recipients = @n WHERE NoticeKey IN @keys", new { n, keys });
        }
        catch (Exception ex) { _log.LogDebug(ex, "OeeAlert claim update"); }
        if (n == 0) return 0;
        LiveBus.Publish("chat");   // ChatFeed of online admins pulls now -> Toast + bell refresh
        try { LogService.WriteLog(Sender, "OEE_NOTIFY", $"{kind} · ส่งถึง {n} คน · {detail}", kind); } catch { /* log best effort */ }
        return n;
    }
}
