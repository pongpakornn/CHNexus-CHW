using Dapper;

namespace Nexus.Services;

public sealed class NpiPoolItem { public string Kind { get; set; } public string Value { get; set; } }

// RESPONSE POOL setup (NPI.ResponsePool, script 193): who may be picked as RESPONSE. Rows are never deleted, IsActive 0 = off.
public sealed class NpiResponsePoolService
{
    static readonly string[] Kinds = { "DIVISION", "SECTION", "UNIT", "POSITION" };
    sealed record U(string UserID, string FullName, string Position, string Division, string Section, string Department);

    public object Get()
    {
        using var c = NpiPartsService.Open();
        var items = c.Query<NpiPoolItem>("SELECT Kind, Value FROM NPI.ResponsePool WHERE IsActive = 1 ORDER BY Kind, Value").ToList();
        var users = c.Query<U>(@"SELECT UserID, FullName, Position, Division, Section, Department FROM Nexus.Users
                                 WHERE ISNULL(IsLocked, 0) = 0 AND ISNULL(Department, N'') <> N'STATION' ORDER BY FullName").ToList();
        static object Opt(IEnumerable<string> v) => v.Select(x => (x ?? "").Trim()).Where(x => x.Length > 0).GroupBy(x => x)
            .Select(g => new { value = g.Key, count = g.Count() }).OrderBy(x => x.value, StringComparer.Ordinal).ToList();
        return new
        {
            items,
            options = new { divisions = Opt(users.Select(u => u.Division)), sections = Opt(users.Select(u => u.Section)), units = Opt(users.Select(u => u.Department)), positions = Opt(users.Select(u => u.Position)) },
            users = users.Select(u => new { userID = u.UserID, fullName = u.FullName, position = u.Position, division = u.Division, section = u.Section, department = u.Department }).ToList()
        };
    }

    // returns the log detail (added / removed Kind:Value)
    public string Save(List<NpiPoolItem> items, string uid)
    {
        if (items == null) throw NpiPartsService.Bad("ไม่มีข้อมูล");
        if (items.Count > 500) throw NpiPartsService.Bad("เลือกได้ไม่เกิน 500 รายการ");
        var clean = new List<(string Kind, string Value)>();
        foreach (var i in items)
        {
            string k = (i?.Kind ?? "").Trim().ToUpperInvariant(), v = (i?.Value ?? "").Trim();
            if (!Kinds.Contains(k)) throw NpiPartsService.Bad("ประเภทไม่ถูกต้อง (DIVISION / SECTION / UNIT / POSITION)");
            if (v.Length == 0 || v.Length > 100) throw NpiPartsService.Bad("ค่าต้องไม่ว่างและไม่เกิน 100 ตัวอักษร");
            if (!clean.Any(x => x.Kind == k && x.Value == v)) clean.Add((k, v));
        }
        using var c = NpiPartsService.Open(); c.Open();
        using var tx = c.BeginTransaction();
        // one saver at a time: stops two PUTs inserting the same Kind+Value (UX_Npi_ResponsePool)
        c.Execute("EXEC sp_getapplock @Resource = N'NPI_ResponsePool', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000", transaction: tx);
        var before = c.Query<NpiPoolItem>("SELECT Kind, Value FROM NPI.ResponsePool WHERE IsActive = 1", transaction: tx).Select(x => (x.Kind, x.Value)).ToHashSet();
        c.Execute("UPDATE NPI.ResponsePool SET IsActive = 0, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE IsActive = 1", new { uid }, tx);
        foreach (var (kind, value) in clean)
            c.Execute(@"UPDATE NPI.ResponsePool SET IsActive = 1, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE Kind = @kind AND Value = @value;
                        IF @@ROWCOUNT = 0 INSERT NPI.ResponsePool (Kind, Value, IsActive, CreatedBy, UpdatedBy) VALUES (@kind, @value, 1, @uid, @uid)",
                new { kind, value, uid }, tx);
        tx.Commit();
        static string Cap(IEnumerable<(string Kind, string Value)> l) => string.Join(", ", l.Select(x => x.Kind + ":" + x.Value));
        var d = $"+[{Cap(clean.Where(x => !before.Contains(x)))}] -[{Cap(before.Where(x => !clean.Contains(x)))}]";
        return d.Length > 480 ? d[..480] : d;
    }
}
public sealed class NpiPoolBody { public List<NpiPoolItem> Items { get; set; } }
