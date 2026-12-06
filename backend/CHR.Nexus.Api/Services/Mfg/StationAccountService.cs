using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Models;

namespace Nexus.Services;

// 🖥 PRODUCTION › สร้างเครื่องหน้างาน (STATION ACCOUNTS, PLAN-1207 S)
//   station account = Nexus.Users row with Department 'STATION' (Section = zone, Position = point, Level 3) + Kanban.StationAccounts link (script 120)
//   UserSession.IsStation turns every right off except หน้างาน -> login lands on หน้างาน locked to its point
//   Password stays plain text (shared with the CIMS app) + PasswordHash via PasswordStore, like UserAdminService.AddUser
//   close = lock + unlink (Users rows are never deleted here)
public sealed class StationAccountService
{
    public sealed record Account(string UserId, string Name, bool IsStation, bool IsLocked, bool IsOnline, DateTime? LastLogin, string Point, string Zone);

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private readonly WorkstationService _ws = new();

    private const string Sql = @"SELECT u.UserID AS UserId, u.FullName AS Name,
               CAST(CASE WHEN LTRIM(RTRIM(ISNULL(u.Department, ''))) = N'STATION' AND ISNULL(u.UserLevel, 3) = 3 AND ISNULL(u.IsMasterAdmin, 0) = 0 THEN 1 ELSE 0 END AS BIT) AS IsStation,
               CAST(ISNULL(u.IsLocked, 0) AS BIT) AS IsLocked, CAST(ISNULL(u.IsOnline, 0) AS BIT) AS IsOnline, u.LastLogin,
               sa.PointCode AS Point, COALESCE(sa.Zone, CASE WHEN LTRIM(RTRIM(ISNULL(u.Department, ''))) = N'STATION' THEN u.Section END) AS Zone
        FROM Nexus.Users u LEFT JOIN Kanban.StationAccounts sa ON sa.UserID = u.UserID
        WHERE LTRIM(RTRIM(ISNULL(u.Department, ''))) = N'STATION' OR sa.UserID IS NOT NULL ";

    /// <summary>station accounts + personal accounts bound in Zone › STATION LOGIN (IsStation = false, read-only here)</summary>
    public List<Account> All() { using var c = Conn(); return c.Query<Account>(Sql + "ORDER BY sa.Zone, sa.PointCode, u.UserID").ToList(); }

    public Account One(string userId) { using var c = Conn(); return c.QueryFirstOrDefault<Account>(Sql.Replace("WHERE ", "WHERE u.UserID = @userId AND (") + ")", new { userId }); }

    public List<WsPoint> Points() => _ws.Points();
    public WsPoint Point(string code) => _ws.Point(code);
    public bool UserExists(string userId) => new UserAdminService().Exists(userId);

    // sequential connections, same connection string -> stays a local SQL transaction (no DTC), ReadCommitted (default would be Serializable)
    private static System.Transactions.TransactionScope Tx() => new(System.Transactions.TransactionScopeOption.Required,
        new System.Transactions.TransactionOptions { IsolationLevel = System.Transactions.IsolationLevel.ReadCommitted });

    /// <summary>new Users row (STATION, Level 3) + link to the point, together or not at all</summary>
    public void Create(string userId, string name, string password, WsPoint p, string by)
    {
        using var ts = Tx();
        new UserAdminService().AddUser(new UserAccount
        {
            UserId = userId, Name = name, Department = UserSession.StationDept, Section = p.Zone, Position = p.Code, Level = 3, IsLocked = false
        }, password);
        // plain insert (no delete by point): two creates on one point -> the second hits UX_StationAccounts_Point and rolls back
        using (var c = Conn())
            c.Execute("INSERT INTO Kanban.StationAccounts (UserID, PointCode, Zone, UpdatedBy) VALUES (@userId, @code, @zone, @by)", new { userId, code = p.Code, zone = p.Zone, by });
        ts.Complete();
    }

    /// <summary>name / password (null = keep) / point of a STATION account · moving the point ends the open operator session</summary>
    public void Update(Account a, string name, string password, WsPoint p, string by)
    {
        using var ts = Tx();
        using (var c = Conn())
        {
            c.Open();
            c.Execute(@"UPDATE Nexus.Users SET FullName = @name, Section = @zone, Position = @point, Password = CASE WHEN @pwd IS NULL THEN Password ELSE @pwd END
                        WHERE UserID = @userId AND LTRIM(RTRIM(ISNULL(Department, ''))) = N'STATION' AND ISNULL(UserLevel, 3) = 3 AND ISNULL(IsMasterAdmin, 0) = 0",
                      new { userId = a.UserId, name, zone = p.Zone, point = p.Code, pwd = password });
            PasswordStore.SetHash(c, null, a.UserId, password);
            if (!string.Equals(a.Point, p.Code, StringComparison.OrdinalIgnoreCase))
                c.Execute("UPDATE Kanban.StationSessions SET LogoutAt = GETDATE() WHERE StationUserID = @userId AND LogoutAt IS NULL", new { userId = a.UserId });
        }
        if (!string.Equals(a.Point, p.Code, StringComparison.OrdinalIgnoreCase)) _ws.SetBinding(a.Point, p.Code, p.Zone, a.UserId, by);
        ts.Complete();
    }

    public void SetLock(string userId, bool locked)
    {
        using var c = Conn();
        c.Execute("UPDATE Nexus.Users SET IsLocked = @locked WHERE UserID = @userId AND LTRIM(RTRIM(ISNULL(Department, ''))) = N'STATION' AND ISNULL(UserLevel, 3) = 3 AND ISNULL(IsMasterAdmin, 0) = 0", new { userId, locked });
    }

    /// <summary>ปิดบัญชี: lock + unlink + end its open operator sessions (the Users row stays)</summary>
    public void Close(string userId)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        c.Execute(@"UPDATE Nexus.Users SET IsLocked = 1 WHERE UserID = @userId AND LTRIM(RTRIM(ISNULL(Department, ''))) = N'STATION' AND ISNULL(UserLevel, 3) = 3 AND ISNULL(IsMasterAdmin, 0) = 0;
                    DELETE FROM Kanban.StationAccounts WHERE UserID = @userId;
                    UPDATE Kanban.StationSessions SET LogoutAt = GETDATE() WHERE StationUserID = @userId AND LogoutAt IS NULL;", new { userId }, tx);
        tx.Commit();
    }
}
