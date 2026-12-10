using System.Security.Cryptography;
using System.Text;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 🪪 Employee card QR (key = Auth:EmployeeCardKey, falling back to Jwt:Key, set once at startup via Init)
//   version 0 (no Nexus.EmployeeCards row, cards printed before script 121) = "CHR-EMP:<UserID>:<sig>", sig over UserID
//   version n >= 1 (after CANCEL CARD + REISSUE)                           = "CHR-EMP:<UserID>:<n>:<sig>", sig over "UserID|v<n>"
//   sig = first 16 hex of HMAC-SHA256 -> a typed UserID is never a card · only the current, not-cancelled version logs in
public static class EmployeeCard
{
    public const string Prefix = "CHR-EMP:";
    private static byte[] _key;

    public static void Init(string key) { if (_key == null && !string.IsNullOrEmpty(key)) _key = Encoding.UTF8.GetBytes(key); }

    private static string Mac(string userId, int version)
    {
        if (_key == null) throw new InvalidOperationException("EmployeeCard key not initialised");
        string data = version == 0 ? userId : $"{userId}|v{version}";
        return Convert.ToHexString(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(data))).Substring(0, 16).ToLowerInvariant();
    }

    public static string Sign(string userId, int version = 0) =>
        version == 0 ? $"{Prefix}{userId}:{Mac(userId, 0)}" : $"{Prefix}{userId}:{version}:{Mac(userId, version)}";

    /// <summary>(UserID, version) when the signature matches, else null - does NOT check revocation (see IsCurrent)</summary>
    public static (string UserId, int Version)? Parse(string qr)
    {
        if (string.IsNullOrEmpty(qr) || !qr.StartsWith(Prefix, StringComparison.Ordinal)) return null;
        int i = qr.LastIndexOf(':');
        if (i <= Prefix.Length) return null;
        string body = qr.Substring(Prefix.Length, i - Prefix.Length), sig = qr.Substring(i + 1).ToLowerInvariant();
        bool Ok(string uid, int v) => uid.Length > 0 && CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(Mac(uid, v)), Encoding.ASCII.GetBytes(sig));
        int j = body.LastIndexOf(':');
        if (j > 0 && int.TryParse(body.AsSpan(j + 1), out int ver) && ver >= 1 && Ok(body[..j], ver)) return (body[..j], ver);
        return Ok(body, 0) ? (body, 0) : null;
    }

    /// <summary>current card of a user: no row = version 0 valid · row = only its Version, and only while not cancelled</summary>
    public static bool IsCurrent(int version, int? rowVersion, bool revoked) => rowVersion == null ? version == 0 : version == rowVersion && !revoked;

    // ---------------------------------------------------------------- Nexus.EmployeeCards (script 121)
    public sealed record State(string UserId, int Version, bool Revoked);
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);

    public static Dictionary<string, State> States(IEnumerable<string> userIds)
    {
        if (!global::Nexus.Helpers.DbSchema.HasEmployeeCards) return new(StringComparer.OrdinalIgnoreCase);
        using var c = Conn();
        return c.Query<State>("SELECT UserID AS UserId, Version, CAST(CASE WHEN RevokedAt IS NULL THEN 0 ELSE 1 END AS BIT) AS Revoked FROM Nexus.EmployeeCards WHERE UserID IN @ids",
                              new { ids = userIds.ToArray() }).ToDictionary(s => s.UserId, StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>version the next print gets: cancelled = Version + 1, else the current one</summary>
    public static int PrintVersion(State s) => s == null ? 0 : s.Revoked ? s.Version + 1 : s.Version;

    /// <summary>scan check: signature + current version · returns (UserID, error) - error = Thai message</summary>
    public static (string UserId, string Error) Check(string qr)
    {
        var p = Parse(qr);
        if (p == null) return (null, "บัตรไม่ถูกต้อง กรุณาสแกน QR บนบัตรพนักงาน");
        var s = States(new[] { p.Value.UserId }).GetValueOrDefault(p.Value.UserId);
        return IsCurrent(p.Value.Version, s?.Version, s?.Revoked == true) ? (p.Value.UserId, null) : (null, "บัตรนี้ถูกยกเลิกแล้ว กรุณาใช้บัตรใบใหม่");
    }

    /// <summary>CANCEL CARD: the current version stops working · returns the cancelled version (null = already cancelled)</summary>
    public static int? Cancel(string userId, string by)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<int?>(@"SET XACT_ABORT ON; BEGIN TRAN;
            IF NOT EXISTS (SELECT 1 FROM Nexus.EmployeeCards WITH (UPDLOCK, HOLDLOCK) WHERE UserID = @userId)
                INSERT INTO Nexus.EmployeeCards (UserID, Version, IssuedBy, RevokedAt) VALUES (@userId, 0, NULL, NULL);
            UPDATE Nexus.EmployeeCards SET RevokedAt = GETDATE() OUTPUT inserted.Version WHERE UserID = @userId AND RevokedAt IS NULL;
            COMMIT;", new { userId, by });
    }

    /// <summary>REISSUE on a real print: cancelled cards get Version + 1 (active again) · returns the users reissued</summary>
    public static List<string> Reissue(IEnumerable<string> userIds, string by)
    {
        using var c = Conn();
        return c.Query<string>(@"UPDATE Nexus.EmployeeCards SET Version = Version + 1, RevokedAt = NULL, IssuedBy = @by, IssuedAt = GETDATE()
                                 OUTPUT inserted.UserID WHERE UserID IN @ids AND RevokedAt IS NOT NULL", new { ids = userIds.ToArray(), by }).ToList();
    }
}
