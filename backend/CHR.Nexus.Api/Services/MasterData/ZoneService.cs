using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// 🏭 MASTER DATA › MODEL LINE (zones + workstations) (script 74)
//   Production Zone -> Workstations (positions in the zone, optional machine, operators) · Line-side Store = end point of the zone
public sealed class ZoneRow
{
    public int Id { get; set; }
    public string Code { get; set; }
    public string Name { get; set; }
    public string Division { get; set; }   // แผนก (script 82)
    public int? SortNo { get; set; }
    public int? StoreId { get; set; }
    public string StoreCode { get; set; }
    public string StoreName { get; set; }
    public string Status { get; set; }
    public int Stations { get; set; }
    public int Operators { get; set; }
    public string CreatedBy { get; set; }
    public DateTime CreatedDate { get; set; }
    public string UpdatedBy { get; set; }
    public DateTime UpdatedDate { get; set; }
}

public sealed class StationRow
{
    public int Id { get; set; }
    public int ZoneId { get; set; }
    public string Zone { get; set; }
    public string Code { get; set; }
    public string Name { get; set; }
    public string Machine { get; set; }
    public string MachineName { get; set; }
    public int Operators { get; set; }
    public string Status { get; set; }
    public int? StoreId { get; set; }      // its LINE-SIDE STORE (script 103)
    public string StoreCode { get; set; }
    public int? FinalId { get; set; }      // its FINAL (script 103)
    public string FinalCode { get; set; }
    public int? NextZoneId { get; set; }   // script 139: hands over to this zone (instead of / before FINAL)
    public string NextZone { get; set; }
    public string CreatedBy { get; set; }
    public DateTime CreatedDate { get; set; }
    public string UpdatedBy { get; set; }
    public DateTime UpdatedDate { get; set; }
}

public sealed class StoreRow
{
    public int Id { get; set; }
    public string Code { get; set; }
    public string Name { get; set; }
    public string Status { get; set; }
    public string Type { get; set; } = "FINAL";      // FINAL only after script 116 (LINESIDE cleared)
    public int? NextId { get; set; }                 // LINE-SIDE -> FINAL -> STORE FG
    public string NextCode { get; set; }
    public string NextName { get; set; }
    public int Zones { get; set; }
    public int UsedBy { get; set; }                  // stores that send to this one
    public int Stations { get; set; }                // workstations that pick this one (script 103)
    public string CreatedBy { get; set; }
    public DateTime CreatedDate { get; set; }
    public string UpdatedBy { get; set; }
    public DateTime UpdatedDate { get; set; }
}

public sealed class ZoneService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);

    private static string ZoneSql => @"SELECT z.ZoneID AS Id, z.ZoneCode AS Code, z.ZoneName AS Name, " + (DbSchema.HasZoneDivision ? "z.Division, z.SortNo" : "CAST(NULL AS NVARCHAR(100)) AS Division, CAST(NULL AS INT) AS SortNo") + @", z.StoreID AS StoreId, s.StoreCode, s.StoreName, z.Status,
                                            (SELECT COUNT(1) FROM Master.Workstations w WHERE w.ZoneID = z.ZoneID) AS Stations,
                                            ISNULL((SELECT SUM(w.Operators) FROM Master.Workstations w WHERE w.ZoneID = z.ZoneID AND w.Status = 'ACTIVE'), 0) AS Operators,
                                            z.CreatedBy, z.CreatedDate, z.UpdatedBy, z.UpdatedDate
                                     FROM Master.ProductionZones z LEFT JOIN Master.LineSideStores s ON s.StoreID = z.StoreID ";
    private static string StationSql => @"SELECT w.StationID AS Id, w.ZoneID AS ZoneId, z.ZoneCode AS Zone, w.StationCode AS Code, w.StationName AS Name, w.MachineCode AS Machine, "
                                        + (DbSchema.HasEquipment ? "(SELECT TOP 1 m.MachineName FROM Master.Machines m WHERE m.MachineCode = w.MachineCode)" : "CAST(NULL AS NVARCHAR(200))") + @" AS MachineName,
                                            w.Operators, w.Status, "
                                        + (DbSchema.HasStationStores
                                            ? "w.StoreID AS StoreId, (SELECT x.StoreCode FROM Master.LineSideStores x WHERE x.StoreID = w.StoreID) AS StoreCode, w.FinalID AS FinalId, (SELECT x.StoreCode FROM Master.LineSideStores x WHERE x.StoreID = w.FinalID) AS FinalCode, "
                                            : "CAST(NULL AS INT) AS StoreId, CAST(NULL AS NVARCHAR(50)) AS StoreCode, CAST(NULL AS INT) AS FinalId, CAST(NULL AS NVARCHAR(50)) AS FinalCode, ")
                                        + (DbSchema.HasNextZone ? "w.NextZoneID AS NextZoneId, (SELECT x.ZoneCode FROM Master.ProductionZones x WHERE x.ZoneID = w.NextZoneID) AS NextZone, " : "CAST(NULL AS INT) AS NextZoneId, CAST(NULL AS NVARCHAR(50)) AS NextZone, ")
                                        + @"w.CreatedBy, w.CreatedDate, w.UpdatedBy, w.UpdatedDate
                                     FROM Master.Workstations w JOIN Master.ProductionZones z ON z.ZoneID = w.ZoneID ";
    private static string StoreSql => @"SELECT s.StoreID AS Id, s.StoreCode AS Code, s.StoreName AS Name, s.Status, "
                                      + (DbSchema.HasStoreChain
                                          ? "s.StoreType AS Type, s.NextStoreID AS NextId, n.StoreCode AS NextCode, n.StoreName AS NextName, (SELECT COUNT(1) FROM Master.LineSideStores p WHERE p.NextStoreID = s.StoreID) AS UsedBy, "
                                          + (DbSchema.HasStationStores ? "(SELECT COUNT(1) FROM Master.Workstations w WHERE w.StoreID = s.StoreID OR w.FinalID = s.StoreID) AS Stations, " : "0 AS Stations, ")
                                          : "N'LINESIDE' AS Type, CAST(NULL AS INT) AS NextId, CAST(NULL AS NVARCHAR(50)) AS NextCode, CAST(NULL AS NVARCHAR(200)) AS NextName, 0 AS UsedBy, 0 AS Stations, ")
                                      + @"(SELECT COUNT(1) FROM Master.ProductionZones z WHERE z.StoreID = s.StoreID) AS Zones,
                                             s.CreatedBy, s.CreatedDate, s.UpdatedBy, s.UpdatedDate
                                      FROM Master.LineSideStores s " + (DbSchema.HasStoreChain ? "LEFT JOIN Master.LineSideStores n ON n.StoreID = s.NextStoreID " : "");

    public List<ZoneRow> Zones() { using var c = Conn(); return c.Query<ZoneRow>(ZoneSql + (DbSchema.HasZoneDivision ? "ORDER BY ISNULL(z.SortNo, 9999), z.ZoneCode" : "ORDER BY z.ZoneCode")).ToList(); }
    public ZoneRow Zone(int id) { using var c = Conn(); return c.QueryFirstOrDefault<ZoneRow>(ZoneSql + "WHERE z.ZoneID = @id", new { id }); }
    public List<StationRow> Stations() { using var c = Conn(); return c.Query<StationRow>(StationSql + "ORDER BY z.ZoneCode, w.StationCode").ToList(); }
    public StationRow Station(int id) { using var c = Conn(); return c.QueryFirstOrDefault<StationRow>(StationSql + "WHERE w.StationID = @id", new { id }); }
    public List<StoreRow> Stores() { using var c = Conn(); return c.Query<StoreRow>(StoreSql + (DbSchema.HasStoreChain ? "ORDER BY CASE s.StoreType WHEN 'LINESIDE' THEN 1 WHEN 'FINAL' THEN 2 ELSE 3 END, s.StoreCode" : "ORDER BY s.StoreCode")).ToList(); }
    public StoreRow Store(int id) { using var c = Conn(); return c.QueryFirstOrDefault<StoreRow>(StoreSql + "WHERE s.StoreID = @id", new { id }); }

    public bool Exists(string table, string col, string code, string idCol, int exceptId)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>($"SELECT COUNT(1) FROM Master.{table} WHERE {col} = @code AND {idCol} <> @exceptId", new { code, exceptId }) > 0;
    }

    /// <summary>zone code is in Master Data › Model Line (any status)</summary>
    public static bool ZoneExists(string code)
    {
        if (string.IsNullOrEmpty(code) || !DbSchema.HasZones) return true;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.ProductionZones WHERE ZoneCode = @code", new { code }) > 0;
    }

    /// <summary>the one STORE-FG stock = end of every flow after FINAL (นนท์ 2026-11-30: "มีแค่ STORE-FG เดียว")</summary>
    public object StoreFg()
    {
        using var c = Conn();
        return c.QueryFirstOrDefault("SELECT StockCode AS code, StockName AS name FROM Nexus.Stocks WHERE StockCode = 'STORE-FG'");
    }

    /// <summary>Kanban flow step types besides a zone (script 116): STORE = STORE-WIP / STORE-FG buffer · FINAL = an ACTIVE FINAL point (workstation-type)</summary>
    public const string StepStore = "STORE", StepFinal = "FINAL";
    public static readonly string[] FlowStoreCodes = { "STORE-WIP", "STORE-FG" };
    public static bool IsStoreStep(string zone) => zone is StepStore or StepFinal;
    public static bool StoreStepOk(string zone, string point)
    {
        if (string.IsNullOrEmpty(point)) return false;
        if (zone == StepStore) return FlowStoreCodes.Contains(point);
        if (!DbSchema.HasStoreChain) return false;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.LineSideStores WHERE StoreCode = @point AND Status = 'ACTIVE' AND StoreType = 'FINAL'", new { point }) > 0;
    }

    public bool MachineExists(string code)
    {
        if (!DbSchema.HasEquipment) return true;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.Machines WHERE MachineCode = @code", new { code }) > 0;
    }

    /// <summary>MachineType of a Machine Information row (null = no machine / no type)</summary>
    public string MachineTypeOf(string code)
    {
        if (!DbSchema.HasEquipment || string.IsNullOrWhiteSpace(code)) return null;
        using var c = Conn();
        return c.ExecuteScalar<string>("SELECT TOP 1 NULLIF(LTRIM(RTRIM(MachineType)), N'') FROM Master.Machines WHERE MachineCode = @code", new { code });
    }

    public void SaveZone(int id, ZoneRow r, string uid)
    {
        using var c = Conn();
        var p = new { id, r.Code, r.Name, r.Division, r.StoreId, r.Status, uid };
        bool div = DbSchema.HasZoneDivision;
        if (id == 0)
            c.Execute(div ? @"INSERT INTO Master.ProductionZones (ZoneCode, ZoneName, Division, SortNo, StoreID, Status, CreatedBy, UpdatedBy)
                              VALUES (@Code, @Name, @Division, (SELECT ISNULL(MAX(SortNo), 0) + 10 FROM Master.ProductionZones), @StoreId, @Status, @uid, @uid)"
                          : @"INSERT INTO Master.ProductionZones (ZoneCode, ZoneName, StoreID, Status, CreatedBy, UpdatedBy) VALUES (@Code, @Name, @StoreId, @Status, @uid, @uid)", p);
        else
            c.Execute(@"UPDATE Master.ProductionZones SET ZoneCode = @Code, ZoneName = @Name, " + (div ? "Division = @Division, " : "") + @"StoreID = @StoreId, Status = @Status, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE ZoneID = @id", p);
    }

    public void SaveStation(int id, StationRow r, string uid)
    {
        using var c = Conn();
        var p = new { id, r.ZoneId, r.Code, r.Name, r.Machine, r.Operators, r.Status, r.StoreId, r.FinalId, r.NextZoneId, uid };
        bool ss = DbSchema.HasStationStores, nz = DbSchema.HasNextZone;
        if (id == 0)
            c.Execute(@"INSERT INTO Master.Workstations (ZoneID, StationCode, StationName, MachineCode, Operators, Status, " + (ss ? "StoreID, FinalID, " : "") + (nz ? "NextZoneID, " : "") + @"CreatedBy, UpdatedBy)
                        VALUES (@ZoneId, @Code, @Name, @Machine, @Operators, @Status, " + (ss ? "@StoreId, @FinalId, " : "") + (nz ? "@NextZoneId, " : "") + "@uid, @uid)", p);
        else   // code may change: nothing else keeps the workstation code as text (นนท์ 2026-11-30)
        {
            ZoneModelService.DetachStation(c, id, r.ZoneId, uid);   // moved to another zone: its Model Line rows stay behind without a group
            c.Execute(@"UPDATE Master.Workstations SET ZoneID = @ZoneId, StationCode = @Code, StationName = @Name, MachineCode = @Machine, Operators = @Operators, Status = @Status, " + (ss ? "StoreID = @StoreId, FinalID = @FinalId, " : "") + (nz ? "NextZoneID = @NextZoneId, " : "") + @"
                               UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE StationID = @id", p);
        }
    }

    public void SaveStore(int id, StoreRow r, string uid)
    {
        using var c = Conn();
        var p = new { id, r.Code, r.Name, r.Status, r.Type, r.NextId, uid };
        bool chain = DbSchema.HasStoreChain;
        if (id == 0)
            c.Execute(chain ? "INSERT INTO Master.LineSideStores (StoreCode, StoreName, Status, StoreType, NextStoreID, CreatedBy, UpdatedBy) VALUES (@Code, @Name, @Status, @Type, @NextId, @uid, @uid)"
                            : "INSERT INTO Master.LineSideStores (StoreCode, StoreName, Status, CreatedBy, UpdatedBy) VALUES (@Code, @Name, @Status, @uid, @uid)", p);
        else   // type is fixed after register (the chain depends on it)
            c.Execute("UPDATE Master.LineSideStores SET StoreName = @Name, Status = @Status, " + (chain ? "NextStoreID = @NextId, " : "") + "UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE StoreID = @id", p);
    }

    /// <summary>also drops its Model Line data (cascade) · same lock as a Model Line save · returns what was dropped, for the log</summary>
    public string DeleteZone(int id)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        string model = !DbSchema.HasZoneModel ? "" : c.QuerySingle<string>(ZoneModelService.LockSql + @"SELECT CONCAT(N' | MODEL LINE: AREAS ', (SELECT COUNT(*) FROM Master.ZoneAreas WHERE ZoneID = @id" + (DbSchema.HasSubZones ? " AND Name IS NULL), N' SUB ZONES ', (SELECT COUNT(*) FROM Master.ZoneAreas WHERE ZoneID = @id AND Name IS NOT NULL" : "") + @"), N' MACHINES ', (SELECT COUNT(*) FROM Master.ZoneMachines WHERE ZoneID = @id AND Source <> N'REMOVE'),
            N' POINTS ', (SELECT COUNT(*) FROM Master.ZonePoints WHERE ZoneID = @id), N' FLOWS ', (SELECT COUNT(*) FROM Master.ZoneFlows WHERE ZoneID = @id))", new { id }, tx);
        c.Execute("DELETE FROM Master.ProductionZones WHERE ZoneID = @id", new { id }, tx);
        tx.Commit();
        return model;
    }

    // who keeps the zone CODE as text (no FK): a rename or delete would leave them pointing at nothing
    private static readonly (string Table, string Col, string Label)[] CodeRefs =
    {
        ("Kanban.Kanbans", "Zone", "KANBAN"), ("Kanban.FlowSteps", "Zone", "KANBAN FLOW"), ("Kanban.OrderSteps", "Zone", "KANBAN ORDER"),
        ("Kanban.StationAccounts", "Zone", "STATION LOGIN"), ("Master.Machines", "MachineZone", "MACHINE"), ("Master.Molds", "MoldZone", "MOLD"),
    };

    /// <summary>what still uses the zone, "KANBAN FLOW 3 · MACHINE 2" (null = free) · delete also counts the rows linked by ID, rename also the station log-in history</summary>
    public string UsedBy(int id, string code, bool delete)
    {
        using var c = Conn();
        var byId = new[] { ("Bom.Steps", "ZoneID", "BOM"), ("Master.Workstations", "NextZoneID", "NEXT ZONE") };
        var refs = CodeRefs.Select(r => (r.Table, r.Col, r.Label, Val: "@code"));
        refs = delete ? refs.Concat(byId.Select(r => (r.Item1, r.Item2, r.Item3, "@id"))) : refs.Append(("Kanban.StationSessions", "Zone", "ประวัติหน้างาน", "@code"));
        var used = new List<string>();
        foreach (var (table, col, label, val) in refs)   // fixed names above, never user text
        {
            if (c.ExecuteScalar<int?>("SELECT COL_LENGTH(@table, @col)", new { table, col }) == null) continue;   // table of a later script
            int n = c.ExecuteScalar<int>($"SELECT COUNT(1) FROM {table} WHERE {col} = {val}", new { code, id });
            if (n > 0) used.Add($"{label} {n:N0}");
        }
        return used.Count == 0 ? null : string.Join(" · ", used);
    }

    /// <summary>call inside a transaction: the group is cleared from the Model Line rows, then the station goes</summary>
    public void DeleteStation(int id, string uid)
    {
        using var c = Conn();
        ZoneModelService.DetachStation(c, id, 0, uid);
        c.Execute("DELETE FROM Master.Workstations WHERE StationID = @id", new { id });
    }

    public void Delete(string table, string idCol, int id)
    {
        using var c = Conn();
        c.Execute($"DELETE FROM Master.{table} WHERE {idCol} = @id", new { id });
    }

    /// <summary>zones + active workstations + line-side store, for Set Flow and its preview</summary>
    public (List<dynamic> Zones, List<object> Stations) FlowOptions()
    {
        using var c = Conn();
        var zones = c.Query(@"SELECT z.ZoneCode AS code, z.ZoneName AS name, z.Status AS status, s.StoreCode AS store, s.StoreName AS storeName
                              FROM Master.ProductionZones z LEFT JOIN Master.LineSideStores s ON s.StoreID = z.StoreID AND s.Status = 'ACTIVE'
                              ORDER BY z.ZoneCode").ToList();
        var stations = c.Query<StationRow>(StationSql + "WHERE w.Status = 'ACTIVE' ORDER BY z.ZoneCode, w.StationCode")
                        .Select(w => (object)new { zone = w.Zone, code = w.Code, name = w.Name, machine = w.Machine, machineName = w.MachineName, operators = w.Operators, store = w.StoreCode, final = w.FinalCode, nextZone = w.NextZone }).ToList();
        return (zones, stations);
    }

    /// <summary>store-type flow points (Set Flow, script 116): STORE-WIP / STORE-FG (type STORE) + active FINAL points (type FINAL)</summary>
    public List<dynamic> FlowStores()
    {
        using var c = Conn();
        return c.Query(@"SELECT StockCode AS code, StockName AS name, 'STORE' AS type FROM Nexus.Stocks WHERE StockCode IN @codes"
                       + (DbSchema.HasStoreChain ? " UNION ALL SELECT StoreCode, StoreName, 'FINAL' FROM Master.LineSideStores WHERE Status = 'ACTIVE' AND StoreType = 'FINAL'" : "")
                       + " ORDER BY type DESC, code", new { codes = FlowStoreCodes }).ToList();
    }
}
