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
    public int? StoreId { get; set; }      // its LINE-SIDE STORE (script 103)
    public string StoreCode { get; set; }
    public int? FinalId { get; set; }      // its FINAL (script 103)
    public string FinalCode { get; set; }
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

    /// <summary>zone code is in Zone & Workstation Information (any status)</summary>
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

    /// <summary>Kanban flow step "LINE-SIDE STORE" / "FINAL" (นนท์ 2026-11-30): its point must be an ACTIVE store of that type</summary>
    public static bool IsStoreStep(string zone) => zone is "LINE-SIDE STORE" or "FINAL";
    public static bool StoreStepOk(string zone, string point)
    {
        if (!DbSchema.HasStoreChain || string.IsNullOrEmpty(point)) return false;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.LineSideStores WHERE StoreCode = @point AND Status = 'ACTIVE' AND StoreType = @type",
                                    new { point, type = zone == "FINAL" ? "FINAL" : "LINESIDE" }) > 0;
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
        var p = new { id, r.ZoneId, r.Code, r.Name, r.Machine, r.Operators, r.Status, r.StoreId, r.FinalId, uid };
        bool ss = DbSchema.HasStationStores;
        if (id == 0)
            c.Execute(@"INSERT INTO Master.Workstations (ZoneID, StationCode, StationName, MachineCode, Operators, Status, " + (ss ? "StoreID, FinalID, " : "") + @"CreatedBy, UpdatedBy)
                        VALUES (@ZoneId, @Code, @Name, @Machine, @Operators, @Status, " + (ss ? "@StoreId, @FinalId, " : "") + "@uid, @uid)", p);
        else   // code may change: nothing else keeps the workstation code as text (นนท์ 2026-11-30)
            c.Execute(@"UPDATE Master.Workstations SET ZoneID = @ZoneId, StationCode = @Code, StationName = @Name, MachineCode = @Machine, Operators = @Operators, Status = @Status, " + (ss ? "StoreID = @StoreId, FinalID = @FinalId, " : "") + @"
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

    /// <summary>
    /// stock card on Store (Max-Min) for a LINE-SIDE STORE (group SIDELINE) or FINAL (group FINAL), set up like STORE-COAT (script 103):
    /// every setting + barcode formats + Product Control layout copied, parts shared from STORE-SUB / STORE-FG (not in Master Data).
    /// No user rights rows (Nexus.Permissions is shared with CIMS -> ACCESS CONTROL). Returns false when the code already is a stock / no template.
    /// </summary>
    public bool EnsureStockCard(string code, string name, string group, string uid)
    {
        if (!DbSchema.HasStockGroup || code.Length > 30) return false;
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        int? src = c.ExecuteScalar<int?>("SELECT StockID FROM Nexus.Stocks WHERE StockCode = 'STORE-COAT'", transaction: tx);
        if (src == null || c.ExecuteScalar<int>("SELECT COUNT(1) FROM Nexus.Stocks WITH (UPDLOCK, HOLDLOCK) WHERE StockCode = @code", new { code }, tx) > 0) return false;
        string cols = c.ExecuteScalar<string>(@"SELECT STRING_AGG(QUOTENAME(name), ', ') FROM sys.columns
            WHERE object_id = OBJECT_ID(N'Nexus.Stocks') AND is_identity = 0 AND is_computed = 0
              AND name NOT IN (N'StockCode', N'StockName', N'SortNo', N'CreatedBy', N'CreatedDate', N'UpdatedBy', N'UpdatedDate', N'IsMain',
                               N'PRExportPath', N'PRExcelMap', N'PRExcelStartRow', N'StockGroup', N'FlowTo')", transaction: tx);
        int id = c.ExecuteScalar<int>($@"INSERT INTO Nexus.Stocks (StockCode, StockName, SortNo, CreatedBy, IsMain, StockGroup, FlowTo, {cols})
            SELECT @code, @name, (SELECT ISNULL(MAX(SortNo), 0) + 1 FROM Nexus.Stocks), @by, 0, @group, NULL, {cols} FROM Nexus.Stocks WHERE StockID = @src;
            SELECT CAST(SCOPE_IDENTITY() AS INT);", new { code, name, group, src, by = uid }, tx);
        c.Execute("INSERT INTO Nexus.StockBarcodeFormats (StockID, FormatID) SELECT @id, FormatID FROM Nexus.StockBarcodeFormats WHERE StockID = @src", new { id, src }, tx);
        c.Execute(@"INSERT INTO Nexus.ProductControlSettings (StockID, ColumnOrder, GroupBy, QrContent, UpdatedBy, UpdatedDate, QrFields, QrLabel, FormFields, QrSep)
                    SELECT @id, ColumnOrder, GroupBy, QrContent, @uid, GETDATE(), QrFields, QrLabel, FormFields, QrSep FROM Nexus.ProductControlSettings WHERE StockID = @src", new { id, src, uid }, tx);
        tx.Commit();
        return true;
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
                        .Select(w => (object)new { zone = w.Zone, code = w.Code, name = w.Name, machine = w.Machine, machineName = w.MachineName, operators = w.Operators, store = w.StoreCode, final = w.FinalCode }).ToList();
        return (zones, stations);
    }

    /// <summary>active LINE-SIDE STOREs and FINALs as Kanban flow points (Set Flow, นนท์ 2026-11-30) · STORE FG is not registered here</summary>
    public List<dynamic> FlowStores()
    {
        if (!DbSchema.HasStoreChain) return new();
        using var c = Conn();
        return c.Query(@"SELECT StoreCode AS code, StoreName AS name, StoreType AS type FROM Master.LineSideStores
                         WHERE Status = 'ACTIVE' AND StoreType IN ('LINESIDE', 'FINAL')
                         ORDER BY CASE StoreType WHEN 'LINESIDE' THEN 1 ELSE 2 END, StoreCode").ToList();
    }
}
