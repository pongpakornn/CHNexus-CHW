using CHR.Nexus.Api.Web;

namespace Nexus.Services;

// OEE is optional per installation: without Oee:Enabled = true no poller runs and no OEE message is sent.
// Screens read the services' static snapshots, which stay empty then.
public static class OeeSwitch
{
    public static bool Enabled(IConfiguration cfg) => bool.TryParse(cfg["Oee:Enabled"], out var on) && on;

    public static IServiceCollection AddOeeServices(this IServiceCollection services, IConfiguration cfg)
    {
        if (!Enabled(cfg)) return services;
        services.AddHostedService<OeeSyncService>();  // MySQL FiSMaC -> OEE.* (idle until OeeSource is set)
        services.AddHostedService<OeeLiveFeed>();     // live snapshot, read-only (Production + Oee:FeedHost + Oee:FeedHello)
        services.AddHostedService<OeeAlertService>(); // Admin chat / Toast / bell (needs OEE.Notices, script 186)
        return services;
    }
}
