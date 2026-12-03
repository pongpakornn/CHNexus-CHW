using System.Security.Cryptography;
using System.Text;

namespace Nexus.Services;

// 🪪 Employee card QR = "CHR-EMP:<UserID>:<sig>" · sig = first 16 hex of HMAC-SHA256(UserID) with a server key,
//   so a typed UserID can never act as a card. Key = Auth:EmployeeCardKey, falling back to Jwt:Key (set once via Init).
public static class EmployeeCard
{
    public const string Prefix = "CHR-EMP:";
    private static byte[] _key;

    public static void Init(string key) { if (_key == null && !string.IsNullOrEmpty(key)) _key = Encoding.UTF8.GetBytes(key); }

    private static string Mac(string userId)
    {
        if (_key == null) throw new InvalidOperationException("EmployeeCard key not initialised");
        return Convert.ToHexString(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(userId))).Substring(0, 16).ToLowerInvariant();
    }

    public static string Sign(string userId) => $"{Prefix}{userId}:{Mac(userId)}";

    // Returns the UserID when the signature matches, else null
    public static string Verify(string qr)
    {
        if (string.IsNullOrEmpty(qr) || !qr.StartsWith(Prefix, StringComparison.Ordinal)) return null;
        int i = qr.LastIndexOf(':');
        if (i <= Prefix.Length) return null;
        string uid = qr.Substring(Prefix.Length, i - Prefix.Length), sig = qr.Substring(i + 1);
        return CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(Mac(uid)), Encoding.ASCII.GetBytes(sig.ToLowerInvariant())) ? uid : null;
    }
}
