using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Web;

// 🔔 OEE -> Admin alerts (chat card + Toast via ChatFeed + bell), checked every 45 s
//   reads the SAME 1 s live build the OEE screens use (no extra FIS / CHR-OEE load) · rules = OeeAlertRules (unit-tested)
//   once only: every alert is CLAIMED first by INSERT into CHR-OEE OEE.Notices (PK NoticeKey) -> two API instances (dev + .56) never double-send
//   Admin = active Nexus.Users with UserLevel 1 or IsMasterAdmin (not STATION) · sender "SYSTEM" (same as LoginLockAlert) · every send -> SystemLogs OEE_NOTIFY
//   RELEASE notice (OeeRelease) only from a Production API · SYNC stale only where the OEE poller runs (else LastSyncAt idles at night = false alarm)
//   no OeeDest / no OEE.Notices table (script database/oee/02_OEE_Notices.sql) / no chat = does nothing
public sealed class OeeAlertService : BackgroundService
{
    private static readonly TimeSpan Every = TimeSpan.FromSeconds(45);
    public const string Sender = LoginLockAlert.System;

    // latest live snapshot for the bell (read by NotificationsController, no extra query)
    public static OeeLiveAlerts Latest { get; private set; }
    public static DateTime? LatestAt { get; private set; }

    private readonly string _cs;
    private readonly bool _prod;
    private readonly ILogger<OeeAlertService> _log;
    private bool _released;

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
        {
            if (Claim(OeeAlertRules.ReleaseKey(OeeRelease.Version), OeeAlertRules.Release, null, null, "OEE " + OeeRelease.Version) is { } rk)
                Send(OeeAlertRules.ReleaseBody(OeeRelease.Version, OeeRelease.Lines), new[] { rk }, OeeAlertRules.Release, "OEE " + OeeRelease.Version);
            _released = true;
        }

        var claimed = OeeAlertRules.Detect(a)
            .Where(e => Claim(OeeAlertRules.KeyOf(e.Kind, e.MachineKey, e.Start), e.Kind, e.MachineKey, e.Start, e.Line) != null).ToList();
        if (claimed.Count > 0)
            Send(OeeAlertRules.MachineBody(claimed, a.Now), claimed.Select(e => OeeAlertRules.KeyOf(e.Kind, e.MachineKey, e.Start)).ToList(),
                 string.Join(",", claimed.Select(e => e.Kind).Distinct()), string.Join(" | ", claimed.Select(e => $"{e.Kind} {e.Name}")));

        // SYNC: start = last good tick of THIS process (stable while failing -> one key per outage)
        if (OeeSyncService.LastOkUtc is not { } okUtc) return;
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

    private bool TableReady()
    {
        using var c = new SqlConnection(_cs);
        return c.ExecuteScalar<int?>("SELECT OBJECT_ID(N'OEE.Notices', N'U')") != null;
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

    internal static List<string> Admins()
    {
        using var c = new SqlConnection(GlobalConfig.ConnStr);
        return c.Query<string>(@"
            SELECT UserID FROM Nexus.Users
            WHERE ISNULL(IsLocked, 0) = 0 AND (ISNULL(UserLevel, 3) = 1 OR ISNULL(IsMasterAdmin, 0) = 1)
              AND LTRIM(RTRIM(ISNULL(Department, ''))) <> @station", new { station = global::Nexus.Models.UserSession.StationDept }).ToList();
    }

    private void Send(string body, IReadOnlyList<string> keys, string kind, string detail)
    {
        int n = 0;
        var chat = new ChatService();
        foreach (var to in Admins())
            try { chat.Send(Sender, to, body); n++; }
            catch (Exception ex) { _log.LogDebug(ex, "OeeAlert chat to {User}", to); }   // one bad row never stops the rest
        if (n > 0) LiveBus.Publish("chat");   // ChatFeed of online admins pulls now -> Toast + bell refresh
        try { using var c = new SqlConnection(_cs); c.Execute("UPDATE OEE.Notices SET Recipients = @n WHERE NoticeKey IN @keys", new { n, keys }); } catch { /* count only */ }
        try { LogService.WriteLog(Sender, "OEE_NOTIFY", $"{kind} · ส่งถึง Admin {n} คน · {detail}", kind); } catch { /* log best effort */ }
    }
}
