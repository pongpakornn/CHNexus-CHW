using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// 🗺 MASTER DATA › MODEL LINE (script 171): areas, machines, points of use and flows of each zone on the plant model
//   one row in Master.ZoneModels per zone that has a model · Revision guards concurrent edits · 1 machine (ModelID) = 1 zone
//   group = existing workstation (StationID) · every writer takes the same app lock (ZoneModelService.LockSql), so saves run one after another

/// <summary>expected error with an HTTP status (400 / 409) and a Thai message</summary>
public sealed class ZoneModelException(int status, string message) : InvalidOperationException(message)
{
    public int Status { get; } = status;
}

public abstract class ZoneModelPart
{
    [JsonIgnore] public int ZoneId { get; set; }
}
// Name set = SUB ZONE (script 175): only a labelled box inside the zone, it never decides which machines belong to the zone
// numbers are nullable so a missing value is refused instead of becoming 0
public sealed class ZoneModelArea : ZoneModelPart { public int? StationId { get; set; } public double? X0 { get; set; } public double? X1 { get; set; } public double? Z0 { get; set; } public double? Z1 { get; set; } public string Name { get; set; }
    /// <summary>script 178: corners [x, z, bend] · null = plain rectangle X0..Z1 · X0..Z1 are always recomputed from it on save</summary>
    public double[][] Shape { get; set; }
    [JsonIgnore] public string ShapeJson { get; set; } }
public sealed class ZoneModelMachine : ZoneModelPart { public string ModelId { get; set; } public string MachineCode { get; set; } public int? StationId { get; set; } public string Source { get; set; } }
public sealed class ZoneModelPoint : ZoneModelPart { public int? StationId { get; set; } public string Name { get; set; } public string Type { get; set; } public double? X { get; set; } public double? Z { get; set; } }
public sealed class ZoneModelFlowPoint { [JsonIgnore] public int FlowId { get; set; } public string ModelId { get; set; } public double? X { get; set; } public double? Z { get; set; } public string Label { get; set; } }
public sealed class ZoneModelFlow : ZoneModelPart
{
    [JsonIgnore] public int FlowId { get; set; }
    public string Name { get; set; }
    public string Style { get; set; }
    public string Color { get; set; }
    public List<ZoneModelFlowPoint> Points { get; set; }
}
public sealed class ZoneModelStation : ZoneModelPart { public int StationId { get; set; } public string Code { get; set; } public string Name { get; set; } public bool Active { get; set; } }

public sealed class ZoneModel
{
    public int ZoneId { get; set; }
    public string Code { get; set; }
    public string Name { get; set; }
    public string Color => ZoneModelRules.ColorOf(ZoneId);
    public string Department { get; set; }
    public bool Active { get; set; }
    public int Revision { get; set; }          // 0 = no model yet
    public string UpdatedBy { get; set; }
    public DateTime? UpdatedDate { get; set; }
    public List<ZoneModelStation> Stations { get; set; }
    public List<ZoneModelArea> Areas { get; set; }
    public List<ZoneModelMachine> Machines { get; set; }
    public List<ZoneModelPoint> Points { get; set; }
    public List<ZoneModelFlow> Flows { get; set; }
}

public sealed class ZoneModelRequest
{
    public int? Revision { get; set; }
    public List<ZoneModelArea> Areas { get; set; }
    public List<ZoneModelMachine> Machines { get; set; }
    public List<ZoneModelPoint> Points { get; set; }
    public List<ZoneModelFlow> Flows { get; set; }
    public List<string> Moves { get; set; }
}

public sealed class ZoneModelOwner { public string ModelId { get; set; } public int ZoneId { get; set; } public string Zone { get; set; } }

/// <summary>pure rules of a Model Line save (tested without a database)</summary>
public static class ZoneModelRules
{
    public const double Min = -200, Max = 500, SubZoneTolerance = 0.05;   // metres
    public const int MaxAreas = 20, MaxMachines = 400, MaxPoints = 100, MaxFlows = 20, MaxFlowPoints = 200, MaxName = 100, MaxModelId = 80, MaxShapeJson = 1000;
    private static readonly string[] Sources = { "AREA", "ADD", "REMOVE" };
    private static readonly string[] PointTypes = { "WORK", "IN", "OUT", "STORE", "QC", "FINAL", "OTHER" };
    private static readonly string[] Styles = { "SOLID", "DASH" };
    private static readonly string[] Palette = { "#2563eb", "#c026d3", "#d97706", "#7c3aed", "#dc2626", "#0891b2", "#db2777", "#eab308", "#4f46e5", "#ea580c", "#0ea5e9", "#9333ea" }; // no greens: the plant floor is green
    private static readonly Regex Hex = new("^#[0-9a-f]{6}$", RegexOptions.CultureInvariant);

    // the DB has no zone colour: same zone = same colour on every screen
    public static string ColorOf(int zoneId) => Palette[zoneId % Palette.Length];

    private static bool In(double? v) => v is double d && double.IsFinite(d) && d >= Min && d <= Max;
    private static string Text(string s) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s; }
    private static string Up(string s) => Text(s)?.ToUpperInvariant();

    // plain boxes keep the per-axis tolerance; with a shape on either side the outline maths decide
    private static bool InsideArea(ZoneModelArea a, ZoneModelArea p) => a.Shape == null && p.Shape == null
        ? a.X0 >= p.X0 - SubZoneTolerance && a.X1 <= p.X1 + SubZoneTolerance && a.Z0 >= p.Z0 - SubZoneTolerance && a.Z1 <= p.Z1 + SubZoneTolerance
        : ZoneShape.Inside(Of(a), Of(p), SubZoneTolerance);

    private static double[][] Of(ZoneModelArea a) => a.Shape ?? ZoneShape.OfBox(a.X0.Value, a.X1.Value, a.Z0.Value, a.Z1.Value);

    /// <summary>problem with a shape (Thai) or null</summary>
    private static string ShapeErr(double[][] s)
    {
        if (s.Length < 3 || s.Length > ZoneShape.MaxCorners) return $"รูปทรงต้องมี 3 - {ZoneShape.MaxCorners} มุม";
        if (s.Any(c => c == null || c.Length != 3 || !c.All(v => double.IsFinite(v)))) return "รูปทรงไม่ถูกต้อง";
        if (s.Any(c => !In(c[0]) || !In(c[1]))) return "ตำแหน่งอยู่นอกผังโรงงาน";
        for (int k = 0; k < s.Length; k++) if (Math.Abs(s[k][2]) > ZoneShape.EdgeLength(s, k) / 2 + 0.05) return "ความโค้งของเส้นขอบมากเกินไป";
        if (ZoneShape.Crosses(s)) return "เส้นขอบของรูปทรงตัดกันเอง";
        if (ZoneShape.Size(s) < ZoneShape.MinSize) return "รูปทรงเล็กเกินไป (อย่างน้อย 0.25 ตร.ม.)";
        if (JsonSerializer.Serialize(s).Length > MaxShapeJson) return "รูปทรงซับซ้อนเกินไป";
        return null;
    }

    /// <summary>normalizes the request in place (trim, upper-case types) and returns the first problem, or null</summary>
    public static string Clean(ZoneModelRequest r)
    {
        // a missing list is refused: the save replaces the whole set, so "not sent" must never mean "delete all"
        if (r?.Revision == null || r.Areas == null || r.Machines == null || r.Points == null || r.Flows == null) return "ข้อมูล Model Line ไม่ครบ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง";
        r.Moves ??= new();
        if (r.Areas.Count > MaxAreas) return $"พื้นที่ต่อ ZONE ได้ไม่เกิน {MaxAreas} กรอบ";
        if (r.Machines.Count > MaxMachines || r.Moves.Count > MaxMachines) return $"เครื่องต่อ ZONE ได้ไม่เกิน {MaxMachines} เครื่อง";
        if (r.Points.Count > MaxPoints) return $"จุดการใช้งานต่อ ZONE ได้ไม่เกิน {MaxPoints} จุด";
        if (r.Flows.Count > MaxFlows) return $"FLOW ต่อ ZONE ได้ไม่เกิน {MaxFlows} เส้น";
        if (r.Areas.Contains(null) || r.Machines.Contains(null) || r.Points.Contains(null) || r.Flows.Contains(null)) return "ข้อมูล Model Line ไม่ถูกต้อง";

        for (int i = 0; i < r.Areas.Count; i++)
        {
            var a = r.Areas[i];
            if (a.Shape != null)
            {
                if (ShapeErr(a.Shape) is { } se) return $"พื้นที่ที่ {i + 1}: {se}";
                (a.X0, a.X1, a.Z0, a.Z1) = ZoneShape.Box(a.Shape);   // never trust the client's box
            }
            if (!In(a.X0) || !In(a.X1) || !In(a.Z0) || !In(a.Z1)) return $"พื้นที่ที่ {i + 1}: ตำแหน่งอยู่นอกผังโรงงาน";
            if (a.X0 >= a.X1 || a.Z0 >= a.Z1) return $"พื้นที่ที่ {i + 1}: กรอบต้องมีความกว้างและความยาว";
            a.Name = Text(a.Name);
            if (a.Name?.Length > MaxName) return $"พื้นที่ที่ {i + 1}: ชื่อ SUB ZONE ยาวไม่เกิน {MaxName} ตัวอักษร";
        }
        var subNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var a in r.Areas.Where(a => a.Name != null))
        {
            if (!subNames.Add(a.Name)) return $"ชื่อ SUB ZONE {a.Name} ซ้ำใน ZONE นี้";
            if (!r.Areas.Any(p => p.Name == null && InsideArea(a, p)))
                return $"SUB ZONE {a.Name} ต้องอยู่ภายในพื้นที่ของ ZONE";
        }

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var m in r.Machines)
        {
            m.ModelId = Text(m.ModelId); m.MachineCode = Text(m.MachineCode); m.Source = Up(m.Source);
            if (m.ModelId == null || m.ModelId.Length > MaxModelId || m.MachineCode?.Length > MaxModelId) return "รหัสเครื่องในโมเดลไม่ถูกต้อง";
            if (!Sources.Contains(m.Source)) return $"เครื่อง {m.ModelId}: SOURCE ไม่ถูกต้อง";
            if (!seen.Add(m.ModelId)) return $"เครื่อง {m.ModelId} ซ้ำในรายการ";
        }

        for (int i = 0; i < r.Points.Count; i++)
        {
            var p = r.Points[i];
            p.Name = Text(p.Name); p.Type = Up(p.Type);
            if (p.Name == null) return $"จุดการใช้งานที่ {i + 1}: กรุณากรอกชื่อ";
            if (p.Name.Length > MaxName) return $"จุดการใช้งานที่ {i + 1}: ชื่อยาวไม่เกิน {MaxName} ตัวอักษร";
            if (!PointTypes.Contains(p.Type)) return $"จุด {p.Name}: TYPE ไม่ถูกต้อง";
            if (!In(p.X) || !In(p.Z)) return $"จุด {p.Name}: ตำแหน่งอยู่นอกผังโรงงาน";
        }

        for (int i = 0; i < r.Flows.Count; i++)
        {
            var f = r.Flows[i];
            f.Name = Text(f.Name); f.Style = Up(f.Style); f.Color = Text(f.Color)?.ToLowerInvariant();
            if (f.Name == null) return $"FLOW ที่ {i + 1}: กรุณากรอกชื่อ";
            if (f.Name.Length > MaxName) return $"FLOW ที่ {i + 1}: ชื่อยาวไม่เกิน {MaxName} ตัวอักษร";
            if (!Styles.Contains(f.Style)) return $"FLOW {f.Name}: เลือกเส้น SOLID หรือ DASH";
            if (f.Color == null || !Hex.IsMatch(f.Color)) return $"FLOW {f.Name}: สีต้องเป็นรูปแบบ #rrggbb";
            if (f.Points == null || f.Points.Count < 2 || f.Points.Count > MaxFlowPoints) return $"FLOW {f.Name}: ต้องมี 2 - {MaxFlowPoints} จุด";
            foreach (var p in f.Points)
            {
                if (p == null || !In(p.X) || !In(p.Z)) return $"FLOW {f.Name}: มีจุดอยู่นอกผังโรงงาน";
                p.ModelId = Text(p.ModelId); p.Label = Text(p.Label);
                if (p.ModelId?.Length > MaxModelId) return $"FLOW {f.Name}: รหัสเครื่องในโมเดลไม่ถูกต้อง";
                if (p.Label?.Length > MaxName) return $"FLOW {f.Name}: ชื่อจุดยาวไม่เกิน {MaxName} ตัวอักษร";
            }
        }
        return null;
    }

    /// <summary>every group used must be a workstation of this zone</summary>
    public static string StationErr(ZoneModelRequest r, ICollection<int> zoneStations) =>
        r.Areas.Select(a => a.StationId).Concat(r.Machines.Select(m => m.StationId)).Concat(r.Points.Select(p => p.StationId)).Any(s => s is int id && !zoneStations.Contains(id))
            ? "มี GROUP ที่ไม่ได้อยู่ใน ZONE นี้แล้ว (อาจถูกย้ายหรือลบ) กรุณาโหลดใหม่แล้วเลือก GROUP อีกครั้ง" : null;

    /// <summary>machines this save wants that another zone owns: Take = confirmed in moves, Blocked = must be confirmed first (409)</summary>
    public static (List<ZoneModelOwner> Take, List<ZoneModelOwner> Blocked) Split(ZoneModelRequest r, IEnumerable<ZoneModelOwner> owners)
    {
        var want = r.Machines.Where(m => m.Source != "REMOVE").Select(m => m.ModelId).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var moves = r.Moves.Select(Text).Where(x => x != null).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var hit = owners.Where(o => want.Contains(o.ModelId)).ToList();
        return (hit.Where(o => moves.Contains(o.ModelId)).ToList(), hit.Where(o => !moves.Contains(o.ModelId)).ToList());
    }

    public static string BlockedMessage(List<ZoneModelOwner> blocked) =>
        $"มีเครื่อง {blocked.Count} เครื่องอยู่ใน ZONE อื่นแล้ว กรุณากดย้ายก่อนบันทึก\n"
        + string.Join("\n", blocked.Take(10).Select(b => $"{b.ModelId} · ZONE {b.Zone}")) + (blocked.Count > 10 ? $"\nและอีก {blocked.Count - 10} เครื่อง" : "");
}

public sealed class ZoneModelService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private const int LockBusy = 51171;

    /// <summary>one writer at a time on the Model Line tables (held to the end of the transaction)</summary>
    internal const string LockSql = @"DECLARE @lk INT;
        EXEC @lk = sp_getapplock @Resource = N'Master.ZoneModels', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000;
        IF @lk < 0 THROW 51171, N'Model Line is being saved by someone else', 1;
        ";

    public List<ZoneModel> All() { using var c = Conn(); return Read(c, null, null); }

    // Revision is read first: a save in between gives an old revision (next save = 409), never a new revision with old data
    private static List<ZoneModel> Read(SqlConnection c, SqlTransaction tx, int? zoneId)
    {
        string one = zoneId == null ? "" : "WHERE ZoneID = @zoneId ", oneFlow = zoneId == null ? "" : "WHERE FlowID IN (SELECT FlowID FROM Master.ZoneFlows WHERE ZoneID = @zoneId) ";
        bool div = DbSchema.HasZoneDivision, sub = DbSchema.HasSubZones, shp = DbSchema.HasZoneShapes;
        using var q = c.QueryMultiple(@"SELECT z.ZoneID AS ZoneId, z.ZoneCode AS Code, z.ZoneName AS Name, " + (div ? "z.Division" : "CAST(NULL AS NVARCHAR(100))") + @" AS Department,
                                               CAST(CASE WHEN z.Status = 'ACTIVE' THEN 1 ELSE 0 END AS BIT) AS Active, ISNULL(m.Revision, 0) AS Revision, m.UpdatedBy, m.UpdatedDate
                                        FROM Master.ProductionZones z LEFT JOIN Master.ZoneModels m ON m.ZoneID = z.ZoneID " + (zoneId == null ? "" : "WHERE z.ZoneID = @zoneId ") + (div ? "ORDER BY ISNULL(z.SortNo, 9999), z.ZoneCode" : "ORDER BY z.ZoneCode") + @";
            SELECT ZoneID AS ZoneId, StationID AS StationId, StationCode AS Code, StationName AS Name, CAST(CASE WHEN Status = 'ACTIVE' THEN 1 ELSE 0 END AS BIT) AS Active FROM Master.Workstations " + one + @"ORDER BY StationCode;
            SELECT ZoneID AS ZoneId, StationID AS StationId, X0, X1, Z0, Z1, " + (sub ? "Name" : "CAST(NULL AS NVARCHAR(100)) AS Name") + (shp ? ", Shape AS ShapeJson" : "") + @" FROM Master.ZoneAreas " + one + @"ORDER BY SortNo, AreaID;
            SELECT ZoneID AS ZoneId, ModelID AS ModelId, MachineCode, StationID AS StationId, Source FROM Master.ZoneMachines " + one + @"ORDER BY ModelID;
            SELECT ZoneID AS ZoneId, StationID AS StationId, PointName AS Name, PointType AS Type, X, Z FROM Master.ZonePoints " + one + @"ORDER BY SortNo, PointID;
            SELECT ZoneID AS ZoneId, FlowID AS FlowId, FlowName AS Name, LineStyle AS Style, Color FROM Master.ZoneFlows " + one + @"ORDER BY SortNo;
            SELECT FlowID AS FlowId, ModelID AS ModelId, X, Z, Label FROM Master.ZoneFlowPoints " + oneFlow + "ORDER BY FlowID, Seq;", new { zoneId }, tx);
        var zones = q.Read<ZoneModel>().ToList();
        var stations = q.Read<ZoneModelStation>().ToLookup(x => x.ZoneId);
        var areas = q.Read<ZoneModelArea>().ToLookup(x => x.ZoneId);
        var machines = q.Read<ZoneModelMachine>().ToLookup(x => x.ZoneId);
        var points = q.Read<ZoneModelPoint>().ToLookup(x => x.ZoneId);
        var flows = q.Read<ZoneModelFlow>().ToLookup(x => x.ZoneId);
        var flowPoints = q.Read<ZoneModelFlowPoint>().ToLookup(x => x.FlowId);
        foreach (var z in zones)
        {
            z.Stations = stations[z.ZoneId].ToList();
            z.Areas = areas[z.ZoneId].ToList();
            foreach (var a in z.Areas) if (a.ShapeJson != null) a.Shape = JsonSerializer.Deserialize<double[][]>(a.ShapeJson);
            z.Machines = machines[z.ZoneId].ToList();
            z.Points = points[z.ZoneId].ToList();
            z.Flows = flows[z.ZoneId].ToList();
            foreach (var f in z.Flows) f.Points = flowPoints[f.FlowId].ToList();
        }
        return zones;
    }

    /// <summary>replaces the whole model of one zone in one transaction · r must have passed ZoneModelRules.Clean · returns the saved zone + machines taken from other zones</summary>
    public (ZoneModel Zone, List<ZoneModelOwner> Moved) Save(int zoneId, ZoneModelRequest r, string uid)
    {
        bool sub = DbSchema.HasSubZones, shp = DbSchema.HasZoneShapes;
        if (!shp && r.Areas.Any(a => a.Shape != null)) throw new ZoneModelException(400, "ฐานข้อมูลยังไม่รองรับพื้นที่เอียง / โค้ง (database/nexus/178_Zone_Area_Shape.sql) กรุณาแจ้งผู้ดูแลระบบ");
        if (!sub && r.Areas.Any(a => a.Name != null)) throw new ZoneModelException(400, "ฐานข้อมูลยังไม่รองรับ SUB ZONE (database/nexus/175_Zone_Sub_Areas.sql) กรุณาแจ้งผู้ดูแลระบบ");
        try
        {
            using var c = Conn();
            c.Open();
            using var tx = c.BeginTransaction();
            c.Execute(LockSql, transaction: tx);
            var cur = c.QuerySingleOrDefault<(string Code, int Revision, string By)>(@"SELECT z.ZoneCode, ISNULL(m.Revision, 0), m.UpdatedBy
                FROM Master.ProductionZones z LEFT JOIN Master.ZoneModels m ON m.ZoneID = z.ZoneID WHERE z.ZoneID = @zoneId", new { zoneId }, tx);
            if (cur.Code == null) throw new ZoneModelException(400, "ไม่พบ ZONE นี้ (อาจถูกลบไปแล้ว)");
            if (cur.Revision != r.Revision) throw new ZoneModelException(409, $"ZONE {cur.Code} ถูกแก้ไขโดย {cur.By ?? "ผู้ใช้อื่น"} แล้ว กรุณาโหลดใหม่แล้วลองอีกครั้ง");
            if (ZoneModelRules.StationErr(r, c.Query<int>("SELECT StationID FROM Master.Workstations WHERE ZoneID = @zoneId", new { zoneId }, tx).ToHashSet()) is { } e) throw new ZoneModelException(400, e);

            var owners = c.Query<ZoneModelOwner>(@"SELECT m.ModelID AS ModelId, m.ZoneID AS ZoneId, z.ZoneCode + ISNULL(N' ' + z.ZoneName, N'') AS Zone
                FROM Master.ZoneMachines m JOIN Master.ProductionZones z ON z.ZoneID = m.ZoneID
                WHERE m.ZoneID <> @zoneId AND m.Source <> N'REMOVE' ORDER BY m.ModelID", new { zoneId }, tx);
            var (take, blocked) = ZoneModelRules.Split(r, owners);
            if (blocked.Count > 0) throw new ZoneModelException(409, ZoneModelRules.BlockedMessage(blocked));
            if (take.Count > 0)
                c.Execute(@"DELETE FROM Master.ZoneMachines WHERE ZoneID <> @zoneId AND Source <> N'REMOVE' AND ModelID IN @ids;
                            UPDATE Master.ZoneModels SET Revision = Revision + 1, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE ZoneID IN @zones",
                          new { zoneId, uid, ids = take.Select(t => t.ModelId), zones = take.Select(t => t.ZoneId).Distinct() }, tx);

            c.Execute((cur.Revision == 0
                ? "INSERT INTO Master.ZoneModels (ZoneID, CreatedBy, UpdatedBy) VALUES (@zoneId, @uid, @uid);"
                : "UPDATE Master.ZoneModels SET Revision = Revision + 1, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE ZoneID = @zoneId;") + @"
                DELETE FROM Master.ZoneAreas WHERE ZoneID = @zoneId;
                DELETE FROM Master.ZoneMachines WHERE ZoneID = @zoneId;
                DELETE FROM Master.ZonePoints WHERE ZoneID = @zoneId;
                DELETE FROM Master.ZoneFlows WHERE ZoneID = @zoneId;
                INSERT INTO Master.ZoneAreas (ZoneID, StationID, X0, X1, Z0, Z1, " + (sub ? "Name, " : "") + (shp ? "Shape, " : "") + @"SortNo, CreatedBy, UpdatedBy)
                    SELECT @zoneId, StationId, X0, X1, Z0, Z1, " + (sub ? "Name, " : "") + (shp ? "Shape, " : "") + @"SortNo, @uid, @uid FROM OPENJSON(@areas) WITH (StationId INT, X0 FLOAT, X1 FLOAT, Z0 FLOAT, Z1 FLOAT, Name NVARCHAR(100), Shape NVARCHAR(1000), SortNo INT);
                INSERT INTO Master.ZoneMachines (ZoneID, StationID, ModelID, MachineCode, Source, CreatedBy, UpdatedBy)
                    SELECT @zoneId, j.StationId, j.ModelId, " + (DbSchema.HasEquipment ? "(SELECT x.MachineCode FROM Master.Machines x WHERE x.MachineCode = j.MachineCode COLLATE DATABASE_DEFAULT)" : "NULL") + @", j.Source, @uid, @uid
                    FROM OPENJSON(@machines) WITH (StationId INT, ModelId NVARCHAR(80), MachineCode NVARCHAR(4000), Source NVARCHAR(10)) j;
                INSERT INTO Master.ZonePoints (ZoneID, StationID, PointName, PointType, X, Z, SortNo, CreatedBy, UpdatedBy)
                    SELECT @zoneId, StationId, Name, Type, X, Z, SortNo, @uid, @uid FROM OPENJSON(@points) WITH (StationId INT, Name NVARCHAR(100), Type NVARCHAR(10), X FLOAT, Z FLOAT, SortNo INT);
                INSERT INTO Master.ZoneFlows (ZoneID, FlowName, LineStyle, Color, SortNo, CreatedBy, UpdatedBy)
                    SELECT @zoneId, Name, Style, Color, SortNo, @uid, @uid FROM OPENJSON(@flows) WITH (Name NVARCHAR(100), Style NVARCHAR(10), Color NVARCHAR(7), SortNo INT);
                INSERT INTO Master.ZoneFlowPoints (FlowID, Seq, ModelID, X, Z, Label, CreatedBy, UpdatedBy)
                    SELECT f.FlowID, j.Seq, j.ModelId, j.X, j.Z, j.Label, @uid, @uid
                    FROM OPENJSON(@flowPoints) WITH (SortNo INT, Seq INT, ModelId NVARCHAR(80), X FLOAT, Z FLOAT, Label NVARCHAR(100)) j
                    JOIN Master.ZoneFlows f ON f.ZoneID = @zoneId AND f.SortNo = j.SortNo;",
                new
                {
                    zoneId, uid,
                    areas = JsonSerializer.Serialize(r.Areas.Select((a, i) => new { a.StationId, a.X0, a.X1, a.Z0, a.Z1, a.Name, Shape = a.Shape == null ? null : JsonSerializer.Serialize(a.Shape), SortNo = i + 1 })),
                    machines = JsonSerializer.Serialize(r.Machines.Select(m => new { m.StationId, m.ModelId, m.MachineCode, m.Source })),
                    points = JsonSerializer.Serialize(r.Points.Select((p, i) => new { p.StationId, p.Name, p.Type, p.X, p.Z, SortNo = i + 1 })),
                    flows = JsonSerializer.Serialize(r.Flows.Select((f, i) => new { f.Name, f.Style, f.Color, SortNo = i + 1 })),
                    flowPoints = JsonSerializer.Serialize(r.Flows.SelectMany((f, i) => f.Points.Select((p, k) => new { SortNo = i + 1, Seq = k + 1, p.ModelId, p.X, p.Z, p.Label }))),
                }, tx);
            var saved = Read(c, tx, zoneId).Single();
            tx.Commit();
            return (saved, take);
        }
        catch (SqlException ex) when (ex.Number == LockBusy) { throw new ZoneModelException(409, "มีคนกำลังบันทึก Model Line อยู่ กรุณาลองใหม่อีกครั้ง"); }
        catch (SqlException ex) when (ex.Number is 2601 or 2627) { throw new ZoneModelException(409, "มีเครื่องซ้ำกันใน Model Line กรุณาโหลดใหม่แล้วลองอีกครั้ง"); }
    }

    /// <summary>a workstation leaves its zone (moved to newZoneId, or deleted = 0): its areas / machines / points stay in the old zone without a group · call inside a transaction</summary>
    internal static void DetachStation(SqlConnection c, int stationId, int newZoneId, string uid)
    {
        if (!DbSchema.HasZoneModel) return;
        c.Execute(LockSql + @"IF EXISTS (SELECT 1 FROM Master.Workstations WHERE StationID = @stationId AND ZoneID <> @newZoneId)
            BEGIN
                UPDATE Master.ZoneModels SET Revision = Revision + 1, UpdatedBy = @uid, UpdatedDate = GETDATE()
                WHERE ZoneID IN (SELECT ZoneID FROM Master.ZoneAreas WHERE StationID = @stationId UNION SELECT ZoneID FROM Master.ZoneMachines WHERE StationID = @stationId UNION SELECT ZoneID FROM Master.ZonePoints WHERE StationID = @stationId);
                UPDATE Master.ZoneAreas SET StationID = NULL, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE StationID = @stationId;
                UPDATE Master.ZoneMachines SET StationID = NULL, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE StationID = @stationId;
                UPDATE Master.ZonePoints SET StationID = NULL, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE StationID = @stationId;
            END", new { stationId, newZoneId, uid });
    }
}
