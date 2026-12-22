using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 📍 MD LINE - SYSTEM (script 172): system pins on the plant model · one set for everybody
//   every writer takes the same app lock, so the 60-pin limit holds under concurrent POSTs

public sealed class SystemPin { public int Id { get; set; } public string SystemKey { get; set; } public double X { get; set; } public double Y { get; set; } public double Z { get; set; } }

// numbers are nullable so a missing value is refused instead of becoming 0
public sealed class SystemPinRequest { public string SystemKey { get; set; } public double? X { get; set; } public double? Y { get; set; } public double? Z { get; set; } }

/// <summary>pure rules of a system pin (tested without a database)</summary>
public static class SystemPinRules
{
    public const int Max = 60;
    // system, or a page / stock inside it: "cims", "cims/store", "cims/store/12" (meaning of the parts: frontend pins.ts)
    private static readonly Regex Key = new(@"^(?=.{1,40}\z)[a-z0-9-]+(/[a-z0-9-]+){0,3}\z", RegexOptions.CultureInvariant);

    private static bool Ok(double? v, double lo, double hi) => v is double d && double.IsFinite(d) && d >= lo && d <= hi;

    /// <summary>trims + lower-cases the key in place and returns the first problem, or null</summary>
    public static string Clean(SystemPinRequest r)
    {
        if (r == null) return "ข้อมูลหมุดไม่ครบ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง";
        r.SystemKey = r.SystemKey?.Trim().ToLowerInvariant();
        if (r.SystemKey == null || !Key.IsMatch(r.SystemKey)) return "รหัสระบบไม่ถูกต้อง";
        if (!Ok(r.X, -200, 500) || !Ok(r.Z, -200, 500) || !Ok(r.Y, 0, 60)) return "ตำแหน่งหมุดอยู่นอกผังโรงงาน";
        return null;
    }
}

public sealed class SystemPinService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private const int LockBusy = 51172;
    private const string LockSql = @"DECLARE @lk INT;
        EXEC @lk = sp_getapplock @Resource = N'Master.SystemPins', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000;
        IF @lk < 0 THROW 51172, N'System pins are being saved by someone else', 1;
        ";
    private const string Cols = "PinID AS Id, SystemKey, X, Y, Z";
    private static string Gone => "ไม่พบหมุดนี้ (อาจถูกลบไปแล้ว) กรุณาโหลดหน้าใหม่";

    public List<SystemPin> All() { using var c = Conn(); return c.Query<SystemPin>($"SELECT {Cols} FROM Master.SystemPins ORDER BY PinID").ToList(); }

    /// <summary>creates a pin · r must have passed SystemPinRules.Clean</summary>
    public SystemPin Add(SystemPinRequest r, string uid)
    {
        try
        {
            using var c = Conn();
            c.Open();
            using var tx = c.BeginTransaction();
            c.Execute(LockSql, transaction: tx);
            if (c.ExecuteScalar<int>("SELECT COUNT(*) FROM Master.SystemPins", transaction: tx) >= SystemPinRules.Max)
                throw new ZoneModelException(409, $"ปักหมุดได้ไม่เกิน {SystemPinRules.Max} หมุด กรุณาลบหมุดที่ไม่ใช้ก่อน");
            var pin = c.QuerySingle<SystemPin>($@"INSERT INTO Master.SystemPins (SystemKey, X, Y, Z, CreatedBy, UpdatedBy)
                OUTPUT INSERTED.PinID AS Id, INSERTED.SystemKey, INSERTED.X, INSERTED.Y, INSERTED.Z VALUES (@SystemKey, @X, @Y, @Z, @uid, @uid)",
                new { r.SystemKey, r.X, r.Y, r.Z, uid }, tx);
            tx.Commit();
            return pin;
        }
        catch (SqlException ex) when (ex.Number == LockBusy) { throw new ZoneModelException(409, "มีคนกำลังบันทึกหมุดอยู่ กรุณาลองใหม่อีกครั้ง"); }
    }

    /// <summary>moves / changes a pin · returns (old, new)</summary>
    public (SystemPin Old, SystemPin New) Update(int id, SystemPinRequest r, string uid)
    {
        try
        {
            using var c = Conn();
            c.Open();
            using var tx = c.BeginTransaction();
            c.Execute(LockSql, transaction: tx);
            var old = c.QuerySingleOrDefault<SystemPin>($"SELECT {Cols} FROM Master.SystemPins WHERE PinID = @id", new { id }, tx) ?? throw new ZoneModelException(404, Gone);
            var now = c.QuerySingle<SystemPin>($@"UPDATE Master.SystemPins SET SystemKey = @SystemKey, X = @X, Y = @Y, Z = @Z, UpdatedBy = @uid, UpdatedDate = GETDATE()
                OUTPUT INSERTED.PinID AS Id, INSERTED.SystemKey, INSERTED.X, INSERTED.Y, INSERTED.Z WHERE PinID = @id",
                new { id, r.SystemKey, r.X, r.Y, r.Z, uid }, tx);
            tx.Commit();
            return (old, now);
        }
        catch (SqlException ex) when (ex.Number == LockBusy) { throw new ZoneModelException(409, "มีคนกำลังบันทึกหมุดอยู่ กรุณาลองใหม่อีกครั้ง"); }
    }

    public SystemPin Delete(int id)
    {
        try
        {
            using var c = Conn();
            c.Open();
            using var tx = c.BeginTransaction();
            c.Execute(LockSql, transaction: tx);
            var old = c.QuerySingleOrDefault<SystemPin>($"DELETE FROM Master.SystemPins OUTPUT DELETED.PinID AS Id, DELETED.SystemKey, DELETED.X, DELETED.Y, DELETED.Z WHERE PinID = @id", new { id }, tx) ?? throw new ZoneModelException(404, Gone);
            tx.Commit();
            return old;
        }
        catch (SqlException ex) when (ex.Number == LockBusy) { throw new ZoneModelException(409, "มีคนกำลังบันทึกหมุดอยู่ กรุณาลองใหม่อีกครั้ง"); }
    }
}
