using System.Globalization;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Helpers;
using Nexus.Core;

namespace Nexus.Services;

// 📍 MD LINE - MODEL (script 174): moved / hidden catalog machines and added items on the plant model · only the DIFFERENCE from frontend catalog.ts
//   one save = one transaction under an app lock (all or nothing) · revision guards against two people saving over each other

public sealed class ModelItem { public string ModelId { get; set; } public string FileName { get; set; } public string Name { get; set; } public double X { get; set; } public double Y { get; set; } public double Z { get; set; } public double RotY { get; set; } public bool Hidden { get; set; } public int Revision { get; set; } public double? W { get; set; } public double? D { get; set; } public double? LineW { get; set; } public string Color { get; set; } public string GroupId { get; set; } public bool Locked { get; set; } public string Label { get; set; } public string LineStyle { get; set; } public double? Scale { get; set; } public int? Layer { get; set; } public double? H { get; set; } }

// numbers are nullable so a missing value is refused instead of becoming 0 · Y (script 179) missing = a screen from before it: the saved height stays
public sealed class ModelItemIn { public string ModelId { get; set; } public string FileName { get; set; } public string Name { get; set; } public double? X { get; set; } public double? Y { get; set; } public double? Z { get; set; } public double? RotY { get; set; } public bool Hidden { get; set; } public int Revision { get; set; } public double? W { get; set; } public double? D { get; set; } public double? LineW { get; set; } public bool? Locked { get; set; }
    // absent in the JSON = a screen from before script 195: keep the saved value · explicit null = clear ('' GroupId = the user ungrouped)
    private string _group, _label, _color;
    public string Color { get => _color; set { _color = value; ColorSent = true; } }   // same rule for items that are not floor frames / lines
    public string GroupId { get => _group; set { _group = value; GroupIdSent = true; } }
    public string Label { get => _label; set { _label = value; LabelSent = true; } }
    // same rule for script 197 fields
    private string _style; private double? _scale, _h; private int? _layer;
    public string LineStyle { get => _style; set { _style = value; LineStyleSent = true; } }
    public double? Scale { get => _scale; set { _scale = value; ScaleSent = true; } }
    public int? Layer { get => _layer; set { _layer = value; LayerSent = true; } }
    public double? H { get => _h; set { _h = value; HSent = true; } }
    [System.Text.Json.Serialization.JsonIgnore] public bool LineStyleSent { get; private set; }
    [System.Text.Json.Serialization.JsonIgnore] public bool ScaleSent { get; private set; }
    [System.Text.Json.Serialization.JsonIgnore] public bool LayerSent { get; private set; }
    [System.Text.Json.Serialization.JsonIgnore] public bool HSent { get; private set; }
    [System.Text.Json.Serialization.JsonIgnore] public bool GroupIdSent { get; private set; }
    [System.Text.Json.Serialization.JsonIgnore] public bool LabelSent { get; private set; }
    [System.Text.Json.Serialization.JsonIgnore] public bool ColorSent { get; private set; }
}
public sealed class ModelItemRemove { public string ModelId { get; set; } public int Revision { get; set; } }
public sealed class ModelItemsRequest { public List<ModelItemIn> Items { get; set; } public List<ModelItemRemove> Removed { get; set; } }

/// <summary>pure rules of the model items (tested without a database)</summary>
public static class ModelItemRules
{
    public const int MaxEntries = 1000, MaxAdded = 500, MaxRows = 2000, MaxHeight = 20;
    private static readonly Regex File = new(@"^[A-Za-z0-9_.() \-]+\.glb\z", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    // script 194: a frame / line painted on the floor is an added item with one of these names + its size and colour
    public const string FloorFrame = "FLOOR_FRAME.glb", FloorLine = "FLOOR_LINE.glb", FloorFill = "FLOOR_FILL.glb";   // FloorFill (script 196): filled area W x D, optional edge LineW
    public static readonly string[] Colors = { "YELLOW", "ORANGE", "WHITE", "RED", "BLUE", "GREEN", "HAZARD", "BLACK", "GREY", "WALKWAY" };   // BLACK / GREY = script 195, WALKWAY = script 196 (floor items only)
    // script 195: GroupID ('' = the user ungrouped a default group), Label = customer code on a box / NBT pallet number
    private static readonly Regex GroupRx = new(@"^[A-Za-z0-9_.\-]{0,40}\z", RegexOptions.CultureInvariant);
    private static readonly Regex LabelRx = new(@"^[A-Z0-9][A-Z0-9 ./#()_\-]{0,39}\z", RegexOptions.CultureInvariant);
    /// <summary>true = the item uses something only script 195 can store</summary>
    public static bool NeedsGroup(ModelItemIn i) => i.GroupId != null || i.Locked == true || i.Label != null || i.Color is "BLACK" or "GREY";
    /// <summary>true = the item uses the WALKWAY colour that only script 196 can store</summary>
    public static bool NeedsWalkway(ModelItemIn i) => i.Color == "WALKWAY";
    // script 197: parametric structures (W x D footprint, H height, Color) + line styles
    public const string Mezzanine = "MEZZANINE.glb", Stairs = "STAIRS.glb";
    public static readonly string[] LineStyles = { "SOLID", "DASH", "REDWHITE", "HAZARD" };
    public static bool IsStructure(string file) => file is Mezzanine or Stairs;
    /// <summary>true = the item uses something only script 197 can store</summary>
    public static bool NeedsStructures(ModelItemIn i) => i.LineStyle != null || i.Scale != null || i.Layer != null || i.H != null || IsStructure(i.FileName);
    public const int MaxThumbBytes = 300 * 1024;
    private static readonly byte[] PngMagic = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
    /// <summary>toolbox thumbnail: a real PNG (magic bytes, not the file name) and not over 300 KB</summary>
    public static bool IsPng(byte[] b) => b != null && b.Length >= 24 && b.Length <= MaxThumbBytes && b.AsSpan(0, PngMagic.Length).SequenceEqual(PngMagic)
        && Side(b, 16) is > 0 and <= 1024 && Side(b, 20) is > 0 and <= 1024;   // IHDR width / height: a tiny file must not decode to a huge picture
    private static uint Side(byte[] b, int at) => System.Buffers.Binary.BinaryPrimitives.ReadUInt32BigEndian(b.AsSpan(at, 4));
    /// <summary>plant floor paint from floor.json (FL-...): deleting it saves a hidden row</summary>
    public static bool IsBaseFloor(ModelItemIn i) => i.ModelId != null && i.ModelId.StartsWith("FL-", StringComparison.Ordinal) && IsFloor(i.FileName);
    public static bool IsFloor(string file) => file is FloorFrame or FloorLine or FloorFill;
    private static readonly Regex ToolNameRx = new(@"^[A-Z0-9][A-Z0-9 \-_/().#+]{0,39}\z", RegexOptions.CultureInvariant);
    private static readonly Regex PropRx = new(@"^FX-[A-Za-z0-9_.()\-]{1,70}\z", RegexOptions.CultureInvariant);

    /// <summary>name of a toolbox tool: trimmed, UPPERCASE English · null = not allowed</summary>
    public static string ToolName(string s) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " ").ToUpperInvariant(); return ToolNameRx.IsMatch(s) ? s : null; }
    public static string ToolNameTh(string s) { s = (s ?? "").Trim(); return s.Length is >= 1 and <= 100 && !s.Any(char.IsControl) ? s : null; }
    public static bool IsProp(string id) => id != null && PropRx.IsMatch(id);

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
            if (i.Hidden && i.FileName != null && !IsBaseFloor(i)) return $"ของที่เพิ่มเอง ({i.ModelId}) ซ่อนไม่ได้ ให้ลบแทน";
            if (!Ok(i.X, -200, 500) || !Ok(i.Z, -200, 500)) return $"ตำแหน่งของ {i.ModelId} อยู่นอกผังโรงงาน";
            if (i.Y != null && !Ok(i.Y, 0, MaxHeight)) return $"ความสูงของ {i.ModelId} ต้องอยู่ระหว่าง 0 ถึง {MaxHeight} เมตร";
            if (i.RotY is not double d || !double.IsFinite(d)) return $"มุมหมุนของ {i.ModelId} ไม่ถูกต้อง";
            if (IsFloor(i.FileName))
            {
                if (!Ok(i.W, 0.2, 60) || (i.FileName == FloorLine ? i.D != null : !Ok(i.D, 0.2, 60))) return $"ขนาดของ {i.ModelId} ต้องอยู่ระหว่าง 0.2 ถึง 60 เมตร";
                if (i.FileName == FloorFill ? i.LineW != null && !Ok(i.LineW, 0.03, 1) : !Ok(i.LineW, 0.03, 1)) return $"ความหนาเส้นของ {i.ModelId} ต้องอยู่ระหว่าง 0.03 ถึง 1 เมตร";
                if (!Colors.Contains(i.Color)) return $"สีของ {i.ModelId} ไม่ถูกต้อง";
            }
            else if (IsStructure(i.FileName))
            {
                bool mz = i.FileName == Mezzanine;
                if (!(mz ? Ok(i.W, 1, 40) && Ok(i.D, 1, 40) : Ok(i.W, 0.6, 3) && Ok(i.D, 1, 12))) return $"ขนาดของ {i.ModelId} ไม่อยู่ในช่วงที่กำหนด";
                if (!(mz ? Ok(i.H, 1.5, 6) : Ok(i.H, 0.5, 6))) return $"ความสูงของ {i.ModelId} ต้องอยู่ระหว่าง {(mz ? "1.5" : "0.5")} ถึง 6 เมตร";
                i.LineW = null;
                if (i.Color == "") i.Color = null;
                if (mz ? (i.Color == null ? i.ColorSent || i.Revision == 0 : i.Color == "WALKWAY" || !Colors.Contains(i.Color)) : i.Color != null && (i.Color == "WALKWAY" || !Colors.Contains(i.Color))) return $"สีของ {i.ModelId} ไม่ถูกต้อง";
            }
            else
            {
                i.W = i.D = i.LineW = null;   // only floor items carry a size · any item may carry a colour (script 195)
                if (i.Color == "") i.Color = null;
                else if (i.Color != null && (i.Color == "WALKWAY" || !Colors.Contains(i.Color))) return $"สีของ {i.ModelId} ไม่ถูกต้อง";
            }
            if (i.LineStyle == "") i.LineStyle = null;
            if (i.LineStyle != null && (!IsFloor(i.FileName) || !LineStyles.Contains(i.LineStyle))) return $"ลายเส้นของ {i.ModelId} ไม่ถูกต้อง";
            if (i.Layer != null && (!IsFloor(i.FileName) || i.Layer < -50 || i.Layer > 50)) return $"ลำดับชั้นของ {i.ModelId} ต้องอยู่ระหว่าง -50 ถึง 50 (เฉพาะของบนพื้น)";
            if (i.Scale != null && !Ok(i.Scale, 0.25, 4)) return $"ขนาดย่อ / ขยายของ {i.ModelId} ต้องอยู่ระหว่าง 0.25 ถึง 4 เท่า";
            if (!IsStructure(i.FileName)) i.H = null;   // only structures carry a height
            if (i.GroupId != null && !GroupRx.IsMatch(i.GroupId)) return $"รหัสกลุ่มของ {i.ModelId} ไม่ถูกต้อง";
            if (i.LabelSent) i.Label = string.IsNullOrWhiteSpace(i.Label) ? null : Regex.Replace(i.Label.Trim(), @"\s+", " ").ToUpperInvariant();
            if (i.Label != null && !LabelRx.IsMatch(i.Label)) return $"ป้ายของ {i.ModelId} ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ - _ . / # ( ) ไม่เกิน 40 ตัวอักษร";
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
    private static string Cols => $"ModelID AS ModelId, FileName, ItemName AS Name, X, {(DbSchema.HasItemHeight ? "Y" : "CAST(0 AS FLOAT) AS Y")}, Z, RotY, IsHidden AS Hidden, Revision, {(DbSchema.HasModelFlex ? "W, D, LineW, Color" : "CAST(NULL AS FLOAT) AS W, CAST(NULL AS FLOAT) AS D, CAST(NULL AS FLOAT) AS LineW, CAST(NULL AS NVARCHAR(20)) AS Color")}, {(DbSchema.HasModelGroup ? "GroupID AS GroupId, IsLocked AS Locked, Label" : "CAST(NULL AS NVARCHAR(40)) AS GroupId, CAST(0 AS BIT) AS Locked, CAST(NULL AS NVARCHAR(40)) AS Label")}, {(DbSchema.HasModelStructures ? "LineStyle, Scale, Layer, H" : "CAST(NULL AS NVARCHAR(10)) AS LineStyle, CAST(NULL AS FLOAT) AS Scale, CAST(NULL AS INT) AS Layer, CAST(NULL AS FLOAT) AS H")}";
    private static string S(double? w, double? d, double? lw, string color) => w == null ? "" : $" size {F(w.Value)}{(d == null ? "" : "x" + F(d.Value))} line {F(lw ?? 0)} {color}";
    private static string G(string group, bool locked, string label) => (group == null ? "" : $" group '{group}'") + (locked ? " LOCKED" : "") + (label == null ? "" : $" label {label}");
    private static string X(string ls, double? sc, int? ly, double? h) => (ls == null ? "" : " style " + ls) + (sc == null ? "" : " scale " + F(sc.Value)) + (ly == null ? "" : " layer " + ly) + (h == null ? "" : " H " + F(h.Value));
    private static string F(double v) => v.ToString("0.##", CultureInfo.InvariantCulture);
    private static string H(double y) => y == 0 ? "" : " height " + F(y);
    private static string P(ModelItem m) => $"{m.ModelId}{(m.FileName == null ? "" : " '" + m.Name + "' " + m.FileName)} @ {F(m.X)},{F(m.Z)}{H(m.Y)} rot {F(m.RotY)}{S(m.W, m.D, m.LineW, m.Color)}{(m.Hidden ? " HIDDEN" : "")}{G(m.GroupId, m.Locked, m.Label)}{X(m.LineStyle, m.Scale, m.Layer, m.H)}";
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
            bool high = DbSchema.HasItemHeight, flex = DbSchema.HasModelFlex, grp = DbSchema.HasModelGroup, st = DbSchema.HasModelStructures;
            var db = c.Query<ModelItem>($"SELECT {Cols} FROM Master.ModelItems", transaction: tx).ToDictionary(m => m.ModelId, StringComparer.OrdinalIgnoreCase);
            var changes = new List<string>();
            int added = 0, edited = 0, removed = 0;
            foreach (var i in r.Items)
            {
                db.TryGetValue(i.ModelId, out var old);
                double y = i.Y ?? old?.Y ?? 0;
                bool locked = i.Locked ?? old?.Locked ?? false;   // missing = a screen from before script 195: the saved lock / group / label stay
                if (!i.GroupIdSent) i.GroupId = old?.GroupId;
                if (!i.LabelSent) i.Label = old?.Label;
                if (!i.LineStyleSent) i.LineStyle = old?.LineStyle;
                if (!i.ScaleSent) i.Scale = old?.Scale;
                if (!i.LayerSent) i.Layer = old?.Layer;
                if (!i.HSent) i.H = old?.H;
                if (!i.ColorSent && !ModelItemRules.IsFloor(i.FileName)) i.Color = old?.Color;
                if (i.Revision == 0)
                {
                    if (old != null) throw Conflict(i.ModelId);
                    c.Execute($"INSERT INTO Master.ModelItems (ModelID, FileName, ItemName, X, {(high ? "Y, " : "")}Z, RotY, IsHidden, {(flex ? "W, D, LineW, Color, " : "")}{(grp ? "GroupID, IsLocked, Label, " : "")}{(st ? "LineStyle, Scale, Layer, H, " : "")}CreatedBy, UpdatedBy) VALUES (@ModelId, @FileName, @Name, @X, {(high ? "@y, " : "")}@Z, @RotY, @Hidden, {(flex ? "@W, @D, @LineW, @Color, " : "")}{(grp ? "@GroupId, @locked, @Label, " : "")}{(st ? "@LineStyle, @Scale, @Layer, @H, " : "")}@uid, @uid)",
                        new { i.ModelId, i.FileName, i.Name, i.X, y, i.Z, i.RotY, i.Hidden, i.W, i.D, i.LineW, i.Color, i.GroupId, locked, i.Label, i.LineStyle, i.Scale, i.Layer, i.H, uid }, tx);
                    changes.Add($"ADD {i.ModelId}{(i.FileName == null ? "" : " '" + i.Name + "' " + i.FileName)} @ {F(i.X.Value)},{F(i.Z.Value)}{H(y)} rot {F(i.RotY.Value)}{S(i.W, i.D, i.LineW, i.Color)}{(i.Hidden ? " HIDDEN" : "")}{G(i.GroupId, locked, i.Label)}{X(i.LineStyle, i.Scale, i.Layer, i.H)}");
                    added++;
                    continue;
                }
                if (old == null || old.Revision != i.Revision) throw Conflict(i.ModelId);
                if (!string.Equals(old.FileName, i.FileName, StringComparison.Ordinal)) throw new ZoneModelException(400, $"เปลี่ยนไฟล์ของ {i.ModelId} ไม่ได้ ให้ลบแล้วเพิ่มใหม่");
                if (old.Name == i.Name && old.X == i.X && old.Y == y && old.Z == i.Z && old.RotY == i.RotY && old.Hidden == i.Hidden && old.W == i.W && old.D == i.D && old.LineW == i.LineW && old.Color == i.Color && old.GroupId == i.GroupId && old.Locked == locked && old.Label == i.Label && old.LineStyle == i.LineStyle && old.Scale == i.Scale && old.Layer == i.Layer && old.H == i.H) continue;   // nothing changed: keep the revision
                c.Execute($"UPDATE Master.ModelItems SET ItemName = @Name, X = @X, {(high ? "Y = @y, " : "")}Z = @Z, RotY = @RotY, IsHidden = @Hidden, {(flex ? "W = @W, D = @D, LineW = @LineW, Color = @Color, " : "")}{(grp ? "GroupID = @GroupId, IsLocked = @locked, Label = @Label, " : "")}{(st ? "LineStyle = @LineStyle, Scale = @Scale, Layer = @Layer, H = @H, " : "")}Revision = Revision + 1, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE ModelID = @ModelId",
                    new { i.ModelId, i.Name, i.X, y, i.Z, i.RotY, i.Hidden, i.W, i.D, i.LineW, i.Color, i.GroupId, locked, i.Label, i.LineStyle, i.Scale, i.Layer, i.H, uid }, tx);
                changes.Add($"EDIT {P(old)} -> {F(i.X.Value)},{F(i.Z.Value)}{H(y)} rot {F(i.RotY.Value)}{S(i.W, i.D, i.LineW, i.Color)}{(i.Hidden ? " HIDDEN" : "")}{G(i.GroupId, locked, i.Label)}{X(i.LineStyle, i.Scale, i.Layer, i.H)}{(old.Name != i.Name ? " name '" + i.Name + "'" : "")}");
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

// 📍 MD LINE - MODEL toolbox (script 194): tools the users added themselves · an imported .glb (TL_<ToolID>.glb, MachineModelFiles) or a plant prop saved as a tool (SourceID = FX-...)
public sealed class ModelTool
{
    public int ToolId { get; set; } public string Name { get; set; } public string NameTh { get; set; } public string SourceId { get; set; } public string Bounds { get; set; } public int Tris { get; set; } public string CreatedBy { get; set; }
    /// <summary>the name a placed item saves in Master.ModelItems.FileName</summary>
    public string File => SourceId == null ? $"TL_{ToolId}.glb" : $"PROP_{SourceId}.glb";
}

public sealed class ModelToolService
{
    public const int MaxTools = 200;
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private const string Cols = "ToolID AS ToolId, ToolName AS Name, ToolNameTh AS NameTh, SourceID AS SourceId, Bounds, Tris, CreatedBy";

    public List<ModelTool> All() { using var c = Conn(); return c.Query<ModelTool>($"SELECT {Cols} FROM Master.ModelTools ORDER BY ToolName").ToList(); }
    public ModelTool One(int id) { using var c = Conn(); return c.QueryFirstOrDefault<ModelTool>($"SELECT {Cols} FROM Master.ModelTools WHERE ToolID = @id", new { id }); }

    /// <summary>glb = a file that passed MachineModelFiles.Read (b, tris = what it measured) · null = the prop sourceId · the row and the file are saved together or not at all</summary>
    public async Task<ModelTool> AddAsync(string name, string nameTh, string sourceId, byte[] glb, double[] b, int tris, string uid)
    {
        try
        {
            using var c = Conn();
            c.Open();
            using var tx = c.BeginTransaction();
            if (c.ExecuteScalar<int>("SELECT COUNT(*) FROM Master.ModelTools WITH (UPDLOCK, HOLDLOCK)", transaction: tx) >= MaxTools)
                throw new ZoneModelException(409, $"เพิ่มเครื่องมือได้ไม่เกิน {MaxTools} รายการ กรุณาลบที่ไม่ใช้ก่อน");
            if (sourceId != null && c.ExecuteScalar<int>("SELECT COUNT(*) FROM Master.ModelTools WHERE SourceID = @sourceId", new { sourceId }, tx) > 0)
                throw new ZoneModelException(409, "ของชิ้นนี้ถูกบันทึกเป็นเครื่องมือไว้แล้ว");
            int id = c.ExecuteScalar<int>(@"INSERT INTO Master.ModelTools (ToolName, ToolNameTh, SourceID, Bounds, Tris, CreatedBy, UpdatedBy)
                OUTPUT INSERTED.ToolID VALUES (@name, @nameTh, @sourceId, @bounds, @tris, @uid, @uid)",
                new { name, nameTh, sourceId, bounds = b == null ? null : System.Text.Json.JsonSerializer.Serialize(b), tris, uid }, tx);
            if (glb != null) await MachineModelFiles.SaveToolAsync(id, glb);   // throws = the row is rolled back
            tx.Commit();
            return One(id);
        }
        catch (SqlException ex) when (ex.Number is 2627 or 2601) { throw new ZoneModelException(409, $"มีเครื่องมือชื่อ {name} อยู่แล้ว กรุณาใช้ชื่ออื่น"); }
    }

    /// <summary>an imported file that still stands on the plant is kept (its items would vanish) · returns the deleted row</summary>
    public ModelTool Delete(int id, Func<ModelTool, bool> allowed)
    {
        ModelTool t;
        using (var c = Conn())
        {
            c.Open();
            using var tx = c.BeginTransaction();
            t = c.QueryFirstOrDefault<ModelTool>($"SELECT {Cols} FROM Master.ModelTools WITH (UPDLOCK) WHERE ToolID = @id", new { id }, tx);
            if (t == null) throw new ZoneModelException(404, "ไม่พบเครื่องมือนี้ (อาจถูกลบไปแล้ว)");
            if (!allowed(t)) throw new ZoneModelException(403, "ลบได้เฉพาะเครื่องมือที่คุณเพิ่มเอง");
            int used = t.SourceId != null ? 0 : c.ExecuteScalar<int>("SELECT COUNT(*) FROM Master.ModelItems WHERE FileName = @f", new { f = t.File }, tx);
            if (used > 0) throw new ZoneModelException(409, $"ยังมี {used} ชิ้นบนผังที่ใช้เครื่องมือ {t.Name} กรุณาเอาออกจากผังแล้ว SAVE ก่อน");
            c.Execute("DELETE FROM Master.ModelTools WHERE ToolID = @id", new { id }, tx);
            tx.Commit();
        }
        if (t.SourceId == null) try { File.Delete(MachineModelFiles.ToolPath(id)); } catch (IOException) { /* in use right now: an orphan file, never listed again */ }
        try { File.Delete(MachineModelFiles.ThumbPath(id)); } catch (IOException) { /* same: an orphan thumbnail */ }
        return t;
    }
}
