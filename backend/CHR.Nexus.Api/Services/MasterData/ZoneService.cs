using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// 🏭 MASTER DATA › ZONE & WORKSTATION INFORMATION (script 74)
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
    public string Type { get; set; } = "LINESIDE";   // LINESIDE / FINAL / FG (script 102)
    public int? NextId { get; set; }                 // LINE-SIDE -> FINAL -> STORE FG
    public string NextCode { get; set; }
    public string NextName { get; set; }
    public int Zones { get; set; }
    public int UsedBy { get; set; }                  // stores that send to this one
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
                                            w.Operators, w.Status, w.CreatedBy, w.CreatedDate, w.UpdatedBy, w.UpdatedDate
                                     FROM Master.Workstations w JOIN Master.ProductionZones z ON z.ZoneID = w.ZoneID ";
    private static string StoreSql => @"SELECT s.StoreID AS Id, s.StoreCode AS Code, s.StoreName AS Name, s.Status, "
                                      + (DbSchema.HasStoreChain
                                          ? "s.StoreType AS Type, s.NextStoreID AS NextId, n.StoreCode AS NextCode, n.StoreName AS NextName, (SELECT COUNT(1) FROM Master.LineSideStores p WHERE p.NextStoreID = s.StoreID) AS UsedBy, "
                                          : "N'LINESIDE' AS Type, CAST(NULL AS INT) AS NextId, CAST(NULL AS NVARCHAR(50)) AS NextCode, CAST(NULL AS NVARCHAR(200)) AS NextName, 0 AS UsedBy, ")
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

    /// <summary>zone code is in Zone & Workstation Information (any status)</summary>
    public static bool ZoneExists(string code)
    {
        if (string.IsNullOrEmpty(code) || !DbSchema.HasZones) return true;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.ProductionZones WHERE ZoneCode = @code", new { code }) > 0;
    }

    public bool MachineExists(string code)
    {
        if (!DbSchema.HasEquipment) return true;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.Machines WHERE MachineCode = @code", new { code }) > 0;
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
            c.Execute(@"UPDATE Master.ProductionZones SET ZoneName = @Name, " + (div ? "Division = @Division, " : "") + @"StoreID = @StoreId, Status = @Status, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE ZoneID = @id", p);
    }

    public void SaveStation(int id, StationRow r, string uid)
    {
        using var c = Conn();
        var p = new { id, r.ZoneId, r.Code, r.Name, r.Machine, r.Operators, r.Status, uid };
        if (id == 0)
            c.Execute(@"INSERT INTO Master.Workstations (ZoneID, StationCode, StationName, MachineCode, Operators, Status, CreatedBy, UpdatedBy)
                        VALUES (@ZoneId, @Code, @Name, @Machine, @Operators, @Status, @uid, @uid)", p);
        else   // code may change: nothing else keeps the workstation code as text (นนท์ 2026-11-30)
            c.Execute(@"UPDATE Master.Workstations SET ZoneID = @ZoneId, StationCode = @Code, StationName = @Name, MachineCode = @Machine, Operators = @Operators, Status = @Status,
                               UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE StationID = @id", p);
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
                        .Select(w => (object)new { zone = w.Zone, code = w.Code, name = w.Name, machine = w.Machine, machineName = w.MachineName, operators = w.Operators }).ToList();
        return (zones, stations);
    }
}
