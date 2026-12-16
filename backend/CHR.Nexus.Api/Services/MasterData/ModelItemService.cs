using System.Globalization;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Helpers;
using Nexus.Core;

namespace Nexus.Services;

// 📍 MD LINE - MODEL (script 174): moved / hidden catalog machines and added items on the plant model · only the DIFFERENCE from frontend catalog.ts
//   one save = one transaction under an app lock (all or nothing) · revision guards against two people saving over each other

public sealed class ModelItem { public string ModelId { get; set; } public string FileName { get; set; } public string Name { get; set; } public double X { get; set; } public double Y { get; set; } public double Z { get; set; } public double RotY { get; set; } public bool Hidden { get; set; } public int Revision { get; set; } }

// numbers are nullable so a missing value is refused instead of becoming 0 · Y (script 179) missing = a screen from before it: the saved height stays
public sealed class ModelItemIn { public string ModelId { get; set; } public string FileName { get; set; } public string Name { get; set; } public double? X { get; set; } public double? Y { get; set; } public double? Z { get; set; } public double? RotY { get; set; } public bool Hidden { get; set; } public int Revision { get; set; } }
public sealed class ModelItemRemove { public string ModelId { get; set; } public int Revision { get; set; } }
public sealed class ModelItemsRequest { public List<ModelItemIn> Items { get; set; } public List<ModelItemRemove> Removed { get; set; } }

/// <summary>pure rules of the model items (tested without a database)</summary>
public static class ModelItemRules
{
    public const int MaxEntries = 1000, MaxAdded = 500, MaxRows = 2000, MaxHeight = 20;
    private static readonly Regex File = new(@"^[A-Za-z0-9_.() \-]+\.glb\z", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static bool Ok(double? v, double lo, double hi) => v is double d && double.IsFinite(d) && d >= lo && d <= hi;
    private static bool Id(string s) => s != null && s.Length is >= 1 and <= 80;

    /// <summary>trims / normalizes in place (name, rotY) and returns the first problem, or null</summary>
    public static string Clean(ModelItemsRequest r)
    {
        if (r?.Items == null || r.Removed == null) return "ข้อมูลโมเดลไม่ครบ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง";
        if (r.Items.Count + r.Removed.Count > MaxEntries) return $"บันทึกได้ไม่เกิน {MaxEntries} รายการต่อครั้ง";
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var i in r.Items)
        {
            if (i == null || !Id(i.ModelId)) return "รหัสในโมเดลไม่ถูกต้อง";
            if (!seen.Add(i.ModelId)) return $"รหัส {i.ModelId} ซ้ำกันในรายการที่บันทึก";
            if (i.Revision < 0) return $"เลขรุ่นของ {i.ModelId} ไม่ถูกต้อง";
            if (i.FileName != null && (i.FileName.Contains("..") || i.FileName.Length > 120 || !File.IsMatch(i.FileName))) return $"ชื่อไฟล์ของ {i.ModelId} ไม่ถูกต้อง";
            i.Name = i.FileName == null ? null : i.Name?.Trim();
            if (i.FileName != null && (string.IsNullOrEmpty(i.Name) || i.Name.Length > 100)) return $"ชื่อของ {i.ModelId} ต้องมี 1-100 ตัวอักษร";
            if (i.Hidden && i.FileName != null) return $"ของที่เพิ่มเอง ({i.ModelId}) ซ่อนไม่ได้ ให้ลบแทน";
            if (!Ok(i.X, -200, 500) || !Ok(i.Z, -200, 500)) return $"ตำแหน่งของ {i.ModelId} อยู่นอกผังโรงงาน";
            if (i.Y != null && !Ok(i.Y, 0, MaxHeight)) return $"ความสูงของ {i.ModelId} ต้องอยู่ระหว่าง 0 ถึง {MaxHeight} เมตร";
            if (i.RotY is not double d || !double.IsFinite(d)) return $"มุมหมุนของ {i.ModelId} ไม่ถูกต้อง";
            i.RotY = ((d % 360) + 360) % 360;
            if (i.RotY >= 360) i.RotY = 0;   // -1e-15 % 360 + 360 rounds up to 360
        }
        foreach (var x in r.Removed)
        {
            if (x == null || !Id(x.ModelId)) return "รหัสในโมเดลไม่ถูกต้อง";
            if (!seen.Add(x.ModelId)) return $"รหัส {x.ModelId} ซ้ำกันในรายการที่บันทึก";
            if (x.Revision <= 0) return $"เลขรุ่นของ {x.ModelId} ไม่ถูกต้อง";
        }
        return null;
    }
}

public sealed class ModelItemService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private const int LockBusy = 51174;
    private const string LockSql = @"DECLARE @lk INT;
        EXEC @lk = sp_getapplock @Resource = N'Master.ModelItems', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000;
        IF @lk < 0 THROW 51174, N'Model items are being saved by someone else', 1;
        ";
    private static string Cols => $"ModelID AS ModelId, FileName, ItemName AS Name, X, {(DbSchema.HasItemHeight ? "Y" : "CAST(0 AS FLOAT) AS Y")}, Z, RotY, IsHidden AS Hidden, Revision";
    private static string F(double v) => v.ToString("0.##", CultureInfo.InvariantCulture);
    private static string H(double y) => y == 0 ? "" : " height " + F(y);
    private static string P(ModelItem m) => $"{m.ModelId}{(m.FileName == null ? "" : " '" + m.Name + "' " + m.FileName)} @ {F(m.X)},{F(m.Z)}{H(m.Y)} rot {F(m.RotY)}{(m.Hidden ? " HIDDEN" : "")}";
    private static ZoneModelException Conflict(string id) => new(409, $"รายการ {id} ถูกแก้ไขหรือลบโดยคนอื่นแล้ว กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง (ยังไม่ได้บันทึกอะไร)");

    public List<ModelItem> All() { using var c = Conn(); return c.Query<ModelItem>($"SELECT {Cols} FROM Master.ModelItems ORDER BY ItemID").ToList(); }

    /// <summary>saves everything or nothing · r must have passed ModelItemRules.Clean · returns the fresh list + the change lines (old values included) for the log</summary>
    public (List<ModelItem> Items, List<string> Changes, int Added, int Edited, int Removed) Save(ModelItemsRequest r, string uid)
    {
        try
        {
            using var c = Conn();
            c.Open();
            using var tx = c.BeginTransaction();
            c.Execute(LockSql, transaction: tx);
            bool high = DbSchema.HasItemHeight;
            var db = c.Query<ModelItem>($"SELECT {Cols} FROM Master.ModelItems", transaction: tx).ToDictionary(m => m.ModelId, StringComparer.OrdinalIgnoreCase);
            var changes = new List<string>();
            int added = 0, edited = 0, removed = 0;
            foreach (var i in r.Items)
            {
                db.TryGetValue(i.ModelId, out var old);
                double y = i.Y ?? old?.Y ?? 0;
                if (i.Revision == 0)
                {
                    if (old != null) throw Conflict(i.ModelId);
                    c.Execute($"INSERT INTO Master.ModelItems (ModelID, FileName, ItemName, X, {(high ? "Y, " : "")}Z, RotY, IsHidden, CreatedBy, UpdatedBy) VALUES (@ModelId, @FileName, @Name, @X, {(high ? "@y, " : "")}@Z, @RotY, @Hidden, @uid, @uid)",
                        new { i.ModelId, i.FileName, i.Name, i.X, y, i.Z, i.RotY, i.Hidden, uid }, tx);
                    changes.Add($"ADD {i.ModelId}{(i.FileName == null ? "" : " '" + i.Name + "' " + i.FileName)} @ {F(i.X.Value)},{F(i.Z.Value)}{H(y)} rot {F(i.RotY.Value)}{(i.Hidden ? " HIDDEN" : "")}");
                    added++;
                    continue;
                }
                if (old == null || old.Revision != i.Revision) throw Conflict(i.ModelId);
                if (!string.Equals(old.FileName, i.FileName, StringComparison.Ordinal)) throw new ZoneModelException(400, $"เปลี่ยนไฟล์ของ {i.ModelId} ไม่ได้ ให้ลบแล้วเพิ่มใหม่");
                if (old.Name == i.Name && old.X == i.X && old.Y == y && old.Z == i.Z && old.RotY == i.RotY && old.Hidden == i.Hidden) continue;   // nothing changed: keep the revision
                c.Execute($"UPDATE Master.ModelItems SET ItemName = @Name, X = @X, {(high ? "Y = @y, " : "")}Z = @Z, RotY = @RotY, IsHidden = @Hidden, Revision = Revision + 1, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE ModelID = @ModelId",
                    new { i.ModelId, i.Name, i.X, y, i.Z, i.RotY, i.Hidden, uid }, tx);
                changes.Add($"EDIT {P(old)} -> {F(i.X.Value)},{F(i.Z.Value)}{H(y)} rot {F(i.RotY.Value)}{(i.Hidden ? " HIDDEN" : "")}{(old.Name != i.Name ? " name '" + i.Name + "'" : "")}");
                edited++;
            }
            foreach (var x in r.Removed)
            {
                if (!db.TryGetValue(x.ModelId, out var old) || old.Revision != x.Revision) throw Conflict(x.ModelId);
                c.Execute("DELETE FROM Master.ModelItems WHERE ModelID = @ModelId", new { x.ModelId }, tx);
                changes.Add($"DELETE {P(old)}");
                removed++;
            }
            if (c.ExecuteScalar<int>("SELECT COUNT(*) FROM Master.ModelItems WHERE FileName IS NOT NULL", transaction: tx) > ModelItemRules.MaxAdded)
                throw new ZoneModelException(409, $"เพิ่มของบนโมเดลได้ไม่เกิน {ModelItemRules.MaxAdded} ชิ้น กรุณาลบที่ไม่ใช้ก่อน");
            if (c.ExecuteScalar<int>("SELECT COUNT(*) FROM Master.ModelItems", transaction: tx) > ModelItemRules.MaxRows)
                throw new ZoneModelException(409, "รายการบนโมเดลเต็มแล้ว กรุณาลบที่ไม่ใช้ก่อน");
            var fresh = c.Query<ModelItem>($"SELECT {Cols} FROM Master.ModelItems ORDER BY ItemID", transaction: tx).ToList();
            tx.Commit();
            return (fresh, changes, added, edited, removed);
        }
        catch (SqlException ex) when (ex.Number == LockBusy) { throw new ZoneModelException(409, "มีคนกำลังบันทึกโมเดลอยู่ กรุณาลองใหม่อีกครั้ง"); }
    }
}
