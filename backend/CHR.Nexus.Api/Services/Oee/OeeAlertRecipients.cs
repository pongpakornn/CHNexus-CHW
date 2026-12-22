using System.Text.Json;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

/// <summary>one active (not locked, not STATION) Nexus.Users row as the recipient rule sees it · HasOee = Nexus.Permissions OeeView with CanView = 'Y'</summary>
public sealed record OeeAlertUser(string UserId, string Name, string Position, int Level, bool IsMaster, bool HasOee);

// 🔔 who gets the OEE alerts (chat card + Toast + bell) · rule is a pure function (unit-tested)
//   Admin (UserLevel 1 or IsMasterAdmin) = always · everybody else needs the OEE right (OeeView, same as UserSession.CanViewOee) AND a chosen position
//   chosen positions = Nexus.OeeAlertSettings.Positions (JSON array, set by an Admin in OEE › ALERT SETTINGS) · no row / NULL = every head position (หัวหน้า / ผู้จัดการ / ประธาน)
public static class OeeAlertRecipients
{
    private static readonly string[] HeadWords = { "หัวหน้า", "ผู้จัดการ", "ประธาน" };

    /// <summary>default head positions: หัวหน้าแผนก, หัวหน้าหน่วย, ผู้จัดการ…, ผู้ช่วยผู้จัดการ…, รองประธาน, ประธาน</summary>
    public static bool IsHeadPosition(string position) =>
        !string.IsNullOrWhiteSpace(position) && HeadWords.Any(w => position.Contains(w, StringComparison.Ordinal));

    /// <summary>chosen = null -> default head positions</summary>
    public static bool Receives(OeeAlertUser u, IReadOnlyCollection<string> chosen)
    {
        if (u == null) return false;
        if (u.Level == 1 || u.IsMaster) return true;
        if (!u.HasOee) return false;
        var p = (u.Position ?? "").Trim();
        return chosen == null ? IsHeadPosition(p) : p.Length > 0 && chosen.Contains(p, StringComparer.OrdinalIgnoreCase);
    }

    public static List<OeeAlertUser> Users()
    {
        using var c = new SqlConnection(GlobalConfig.ConnStr);
        return c.Query<(string UserID, string Name, string Position, int? UserLevel, bool? IsMasterAdmin, int HasOee)>(@"
            SELECT u.UserID, ISNULL(NULLIF(u.FullName, ''), u.UserID) AS Name, LTRIM(RTRIM(ISNULL(u.Position, ''))) AS Position, u.UserLevel, u.IsMasterAdmin,
                   CASE WHEN EXISTS (SELECT 1 FROM Nexus.Permissions p WHERE p.UserID = u.UserID AND p.SystemID = 'OeeView' AND p.CanView = 'Y') THEN 1 ELSE 0 END AS HasOee
            FROM Nexus.Users u
            WHERE ISNULL(u.IsLocked, 0) = 0 AND LTRIM(RTRIM(ISNULL(u.Department, ''))) <> @station
            ORDER BY u.UserID", new { station = global::Nexus.Models.UserSession.StationDept })
            .Select(r => new OeeAlertUser(r.UserID, r.Name, r.Position, r.UserLevel ?? 3, r.IsMasterAdmin == true, r.HasOee == 1)).ToList();
    }

    /// <summary>saved choice · null = default ONLY when the table / row / value is missing · any other DB error throws (Send then releases its claims and retries; never widen to all heads)</summary>
    public static List<string> Chosen()
    {
        using var c = new SqlConnection(GlobalConfig.ConnStr);
        var json = c.ExecuteScalar<string>("SELECT CASE WHEN OBJECT_ID(N'Nexus.OeeAlertSettings', N'U') IS NULL THEN NULL ELSE (SELECT Positions FROM Nexus.OeeAlertSettings WHERE Id = 1) END");
        return string.IsNullOrWhiteSpace(json) ? null : JsonSerializer.Deserialize<List<string>>(json);
    }

    /// <summary>null = back to default</summary>
    public static void Save(IReadOnlyCollection<string> positions, string by)
    {
        using var c = new SqlConnection(GlobalConfig.ConnStr);
        c.Execute(@"
            MERGE Nexus.OeeAlertSettings AS t USING (SELECT 1 AS Id) AS s ON t.Id = s.Id
            WHEN MATCHED THEN UPDATE SET Positions = @p, UpdatedBy = @by, UpdatedDate = GETDATE()
            WHEN NOT MATCHED THEN INSERT (Id, Positions, UpdatedBy) VALUES (1, @p, @by);",
            new { p = positions == null ? null : JsonSerializer.Serialize(positions), by });
        _cache = null;
    }

    public static bool TableReady()
    {
        using var c = new SqlConnection(GlobalConfig.ConnStr);
        return c.ExecuteScalar<int?>("SELECT OBJECT_ID(N'Nexus.OeeAlertSettings', N'U')") != null;
    }

    public static List<OeeAlertUser> Recipients() { var chosen = Chosen(); return Users().Where(u => Receives(u, chosen)).ToList(); }

    // bell polls often: the recipient ids are cached 30 s · a failed lookup is cached 10 s (empty) so an outage is not one query per poll
    private static (DateTime At, TimeSpan Ttl, HashSet<string> Ids)? _cache;
    public static bool IsRecipient(string userId)
    {
        if (_cache is not { } c || DateTime.Now - c.At > c.Ttl)
        {
            try { _cache = c = (DateTime.Now, TimeSpan.FromSeconds(30), Recipients().Select(u => u.UserId).ToHashSet(StringComparer.OrdinalIgnoreCase)); }
            catch { _cache = c = (DateTime.Now, TimeSpan.FromSeconds(10), new HashSet<string>()); }
        }
        return c.Ids.Contains(userId ?? "");
    }
}
