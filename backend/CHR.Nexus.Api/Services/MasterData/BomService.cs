using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// MASTER DATA › PRODUCT STRUCTURE (BOM) v1 - Bom.Products / Bom.Steps / Bom.StepLines (script 138)
//   one BOM per part · routing = ordered steps (replaced in one transaction) · rights PpSetup (checked in BomController)
public sealed class BomService
{
    public const int MaxSteps = 100, MaxLines = 50;

    public sealed record LineIn(string Detail);
    // script 139 fields come last + optional so older callers / tests keep compiling
    public sealed record StepIn(string KanbanType, string Machine, string Material, string PartB, string Process, string Output, string Condition, string Remark, List<LineIn> Lines,
                                string WithdrawKind = null, int? ItemPartId = null, string MotherCoil = null, string CoilNo = null, decimal? Qty = null, string QtyMode = null,
                                string MachineType = null, int? ZoneId = null, int? StationId = null, int? KanbanId = null,
                                // script 167 (step type + process data)
                                string StepKind = null, decimal? DistanceM = null, decimal? CycleSec = null, string DieNo = null, string WiNo = null, int? BoxQty = null,
                                int? StockId = null, string Supplier = null, decimal? LeadDays = null, string OwnerUser = null,
                                // script 201 (JSON: zone / customer / point / locations)
                                string Zone = null, string Customer = null, string Point = null, List<LocIn> Locations = null);
    public sealed record LocIn(string Zone, int? StockId);

    public const int MaxLocations = 10;
    public static readonly string[] WithdrawKinds = { "MAT", "COMPONENT", "WIP", "FG" };
    // PARTB stays valid (old rows) but is not offered in options.stepKinds
    public static readonly string[] StepKinds = { "WITHDRAW", "PARTB", "STORE", "PARTA", "SUBCON", "ASSY", "QI", "SHIPPING", "DELIVERY" };
    private static readonly string[] StepKindNames = { "WITHDRAW", "PART B", "STORE", "PRODUCTION", "OUTSOURCE", "ASSY", "QC / FINAL", "SHIPPING", "DELIVERY" };
    public const string Withdrawal = "WITHDRAWAL";
    public const decimal MaxQty = 100_000_000m;

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    public static bool Ready() => DbSchema.HasBom;

    private const string PartSql = "COALESCE(NULLIF(LTRIM(RTRIM(p.PartA)), ''), NULLIF(LTRIM(RTRIM(p.PartB)), ''))";

    // ---------------------------------------------------------------- pure validation (unit tested)
    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s; }
    private static string RawLen(string s) => Text(s, int.MaxValue);
    private static string Over(string s, int max, string label) => s != null && s.Length > max ? $"{label} ยาวเกิน {max} ตัวอักษร" : null;

    /// <summary>trims / normalises the routing and returns a Thai error (or null). Does not touch the DB (kanbanType existence is checked by the caller).</summary>
    public static string CleanRouting(List<StepIn> steps, out List<StepIn> clean)
    {
        clean = new();
        if (steps == null) return "ไม่มีข้อมูล ROUTING";
        if (steps.Count > MaxSteps) return $"ROUTING มีได้ไม่เกิน {MaxSteps} ขั้นตอน";
        int n = 0;
        foreach (var s in steps)
        {
            n++;
            if (s == null) return $"ขั้นตอนที่ {n}: ข้อมูลไม่ถูกต้อง";
            var o = (s.Output ?? "WIP").Trim().ToUpperInvariant();
            if (o is not ("WIP" or "FG")) return $"ขั้นตอนที่ {n}: OUTPUT ต้องเป็น WIP หรือ FG";
            var kt = Text(s.KanbanType, 20)?.ToUpperInvariant();
            // withdraw fields only mean something on a WITHDRAWAL step (PW) - anything else is dropped
            var wk = kt == Withdrawal ? Text(s.WithdrawKind, 10)?.ToUpperInvariant() : null;
            if (wk != null && !WithdrawKinds.Contains(wk)) return $"ขั้นตอนที่ {n}: ชนิดการเบิกต้องเป็น MAT / COMPONENT / WIP / FG";
            var qm = wk == null ? null : (Text(s.QtyMode, 10)?.ToUpperInvariant() ?? "STD");   // same rule for every kind (coil removed from the BOM UI)
            if (qm != null && qm is not ("STD" or "CUSTOM")) return $"ขั้นตอนที่ {n}: QTY MODE ต้องเป็น STD หรือ CUSTOM";
            decimal? qty = qm == "CUSTOM" ? s.Qty : null;
            if (qm == "CUSTOM" && (qty is null or <= 0 or > MaxQty)) return $"ขั้นตอนที่ {n}: QTY ต้องมากกว่า 0 และไม่เกิน {MaxQty:N0}";
            if (qty != null) qty = Math.Round(qty.Value, 3);
            var sk = Text(s.StepKind, 12)?.ToUpperInvariant();
            if (sk != null && !StepKinds.Contains(sk)) return $"ขั้นตอนที่ {n}: ชนิดขั้นตอนไม่ถูกต้อง";
            if (s.DistanceM is < 0 or > 100000) return $"ขั้นตอนที่ {n}: ระยะทางต้องอยู่ระหว่าง 0 ถึง 100,000 เมตร";
            if (s.CycleSec is < 0 or > 100000) return $"ขั้นตอนที่ {n}: CYCLE TIME ต้องอยู่ระหว่าง 0 ถึง 100,000 วินาที";
            if (s.LeadDays is < 0 or > 365) return $"ขั้นตอนที่ {n}: LEAD TIME ต้องอยู่ระหว่าง 0 ถึง 365 วัน";
            if (s.BoxQty is < 1 or > 1000000) return $"ขั้นตอนที่ {n}: จำนวนต่อกล่องต้องอยู่ระหว่าง 1 ถึง 1,000,000";
            if (s.StockId is <= 0) return $"ขั้นตอนที่ {n}: STORE ไม่ถูกต้อง";
            var zone = Text(s.Zone, 50); var cust = Text(s.Customer, 20)?.ToUpperInvariant(); var point = Text(s.Point, 100);
            if ((Over(zone, 50, "ZONE") ?? Over(cust, 20, "CUSTOMER") ?? Over(point, 100, "POINT")) is { } zbad) return $"ขั้นตอนที่ {n}: {zbad}";
            // OUTSOURCE locations: 0-10, each = ZONE (+ optional STORE) · dropped on other step types
            var locs = new List<LocIn>();
            if (sk == "SUBCON")
            {
                if ((s.Locations?.Count ?? 0) > MaxLocations) return $"ขั้นตอนที่ {n}: สถานที่ OUTSOURCE มีได้ไม่เกิน {MaxLocations} แห่ง";
                foreach (var l in s.Locations ?? new())
                {
                    var lz = Text(l?.Zone, 50);
                    if (lz == null) { if (l?.StockId != null) return $"ขั้นตอนที่ {n}: สถานที่ OUTSOURCE ต้องเลือก ZONE"; continue; }   // fully blank rows are dropped
                    if (Over(lz, 50, "ZONE") is { } lbad) return $"ขั้นตอนที่ {n}: {lbad}";
                    if (l.StockId is <= 0) return $"ขั้นตอนที่ {n}: STORE ของสถานที่ OUTSOURCE ไม่ถูกต้อง";
                    locs.Add(new LocIn(lz, l.StockId));
                }
            }
            var c = new StepIn(kt, Text(s.Machine, 100), Text(s.Material, 100), Text(s.PartB, 100), Text(s.Process, 100), o,
                               Text(s.Condition, 1000), Text(s.Remark, 500), new(),
                               wk, wk == null ? null : s.ItemPartId, null, null, qty, qm,
                               Text(s.MachineType, 50), null, null, s.KanbanId,
                               sk, s.DistanceM == null ? null : Math.Round(s.DistanceM.Value, 2, MidpointRounding.AwayFromZero), s.CycleSec == null ? null : Math.Round(s.CycleSec.Value, 2, MidpointRounding.AwayFromZero), Text(s.DieNo, 50), Text(s.WiNo, 50), s.BoxQty,
                               s.StockId, Text(s.Supplier, 100), s.LeadDays == null ? null : Math.Round(s.LeadDays.Value, 1, MidpointRounding.AwayFromZero), Text(s.OwnerUser, 50),
                               zone, cust, point, locs);
            if (wk != null && (c.ItemPartId is null or <= 0)) return $"ขั้นตอนที่ {n}: กรุณาเลือกรายการที่เบิก";
            if (c.KanbanId is <= 0) return $"ขั้นตอนที่ {n}: KANBAN ไม่ถูกต้อง";
            string bad = Over(c.KanbanType, 20, "KANBAN TYPE") ?? Over(c.Machine, 100, "MACHINE") ?? Over(c.Material, 100, "MATERIAL") ?? Over(c.PartB, 100, "PART B")
                ?? Over(c.Process, 100, "PROCESS") ?? Over(c.Condition, 1000, "CONDITION") ?? Over(c.Remark, 500, "REMARK")
                ?? Over(RawLen(s.MachineType), 50, "MACHINE TYPE") ?? Over(c.DieNo, 50, "DIE NO") ?? Over(c.WiNo, 50, "WI NO") ?? Over(c.Supplier, 100, "SUPPLIER") ?? Over(c.OwnerUser, 50, "OWNER");
            if (bad != null) return $"ขั้นตอนที่ {n}: {bad}";
            var lines = s.Lines ?? new();
            if (lines.Count > MaxLines) return $"ขั้นตอนที่ {n}: รายละเอียดมีได้ไม่เกิน {MaxLines} บรรทัด";
            foreach (var l in lines)
            {
                var d = Text(l?.Detail, 500);
                if (d == null) continue;   // blank lines are dropped
                if (d.Length > 500) return $"ขั้นตอนที่ {n}: รายละเอียดยาวเกิน 500 ตัวอักษร";
                c.Lines.Add(new LineIn(d));
            }
            clean.Add(c);
        }
        return null;
    }

    // ---------------------------------------------------------------- list / head
    public List<dynamic> All()
    {
        using var c = Conn();
        return c.Query($@"SELECT b.BomID AS id, b.PartID AS partId, ISNULL(NULLIF(b.Customer, N''), ISNULL(LTRIM(RTRIM(p.Customer)), N'')) AS customer,
                                 ISNULL({PartSql}, N'') AS partA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS partNo, ISNULL(LTRIM(RTRIM(p.Description)), N'') AS partName,
                                 (SELECT COUNT(1) FROM Bom.Steps s WHERE s.BomID = b.BomID) AS steps,
                                 CAST(CASE WHEN EXISTS (SELECT 1 FROM Bom.Steps s WHERE s.BomID = b.BomID AND s.Output = 'FG') THEN 1 ELSE 0 END AS BIT) AS hasFg,
                                 b.IsActive AS isActive, b.Remark AS remark, p.ImageFileName AS imageFile, ISNULL(b.UpdatedAt, b.CreatedAt) AS updatedAt, ISNULL(u.FullName, ISNULL(b.UpdatedBy, b.CreatedBy)) AS updatedBy
                          FROM Bom.Products b JOIN Nexus.Parts p ON p.PartID = b.PartID
                          LEFT JOIN Nexus.Users u ON u.UserID = ISNULL(b.UpdatedBy, b.CreatedBy)
                          ORDER BY 3, 4, 5").Select(r =>
        {
            var d = (IDictionary<string, object>)r;
            d["imageUrl"] = ImageUrl(d["imageFile"] as string);
            d.Remove("imageFile");
            return (dynamic)r;
        }).ToList();
    }

    public sealed record Head(int Id, int PartId, string Customer, string PartA, string PartNo, string PartName, string Remark, bool IsActive, int? PerBox = null, int PackSize = 0, int? FinalId = null, string ImageFile = null);

    public Head One(int id)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<Head>($@"SELECT b.BomID AS Id, b.PartID AS PartId, ISNULL(NULLIF(b.Customer, N''), ISNULL(LTRIM(RTRIM(p.Customer)), N'')) AS Customer,
                                 ISNULL({PartSql}, N'') AS PartA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS PartNo, ISNULL(LTRIM(RTRIM(p.Description)), N'') AS PartName,
                                 b.Remark, b.IsActive, " + (DbSchema.HasBomPlan ? "b.PerBox, CAST(ISNULL(p.PackSize, 0) AS INT) AS PackSize, b.FinalID AS FinalId" : "CAST(NULL AS INT) AS PerBox, CAST(0 AS INT) AS PackSize, CAST(NULL AS INT) AS FinalId") + @", p.ImageFileName AS ImageFile
                          FROM Bom.Products b JOIN Nexus.Parts p ON p.PartID = b.PartID WHERE b.BomID = @id", new { id });
    }

    /// <summary>same mapping as WorkOrderFollowController.ImageUrl</summary>
    public static string ImageUrl(string f) => string.IsNullOrWhiteSpace(f) ? null : $"/api/images/file?name={Uri.EscapeDataString(f)}";

    public bool PartExists(int partId) { using var c = Conn(); return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Nexus.Parts WHERE PartID = @partId", new { partId }) > 0; }

    /// <summary>another BOM already uses this part</summary>
    public bool PartTaken(int partId, int skipId) { using var c = Conn(); return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Bom.Products WHERE PartID = @partId AND BomID <> @skipId", new { partId, skipId }) > 0; }

    public int Add(int partId, string customer, string remark, string uid)
    {
        using var c = Conn();
        return c.QuerySingle<int>(@"INSERT INTO Bom.Products (PartID, Customer, Remark, CreatedBy) OUTPUT INSERTED.BomID VALUES (@partId, @customer, @remark, @uid)", new { partId, customer, remark, uid });
    }

    public void Update(int id, int partId, string customer, string remark, bool active, string uid)
    {
        using var c = Conn();
        c.Execute("UPDATE Bom.Products SET PartID = @partId, Customer = @customer, Remark = @remark, IsActive = @active, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE BomID = @id",
                  new { id, partId, customer, remark, active, uid });
    }

    /// <summary>steps + lines go with it (ON DELETE CASCADE)</summary>
    public void Delete(int id) { using var c = Conn(); c.Execute("DELETE FROM Bom.Products WHERE BomID = @id", new { id }); }

    // ---------------------------------------------------------------- routing
    /// <summary>script 203/204: the MAIN kanban of this part (first by code) with its flow steps + sub kanbans · null = none</summary>
    public object MainKanban(int partId)
    {
        if (!DbSchema.HasKanbanType) return null;
        using var c = Conn();
        var m = c.QueryFirstOrDefault<(int Id, string Code)?>("SELECT TOP 1 KanbanID, KanbanCode FROM Kanban.Kanbans WHERE KanbanType = N'MAIN' AND PartID = @partId ORDER BY KanbanCode", new { partId });
        if (m == null) return null;
        int id = m.Value.Id;
        var steps = c.Query<(int Seq, string Zone, string Point, string SubZone)>($"SELECT Seq, Zone, Point, {(DbSchema.HasFlowSubZone ? "SubZone" : "CAST(NULL AS NVARCHAR(100))")} FROM Kanban.FlowSteps WHERE KanbanID = @id ORDER BY Seq", new { id }).ToList();
        var subs = DbSchema.HasFlowStepKanbans
            ? c.Query<(int Seq, int Id, string Code, string Type, string Name)>("SELECT f.Seq, k.KanbanID, k.KanbanCode, k.KanbanType, k.KanbanName FROM Kanban.FlowStepKanbans f JOIN Kanban.Kanbans k ON k.KanbanID = f.SubKanbanID WHERE f.KanbanID = @id ORDER BY f.Seq, k.KanbanCode", new { id }).ToLookup(x => x.Seq)
            : Enumerable.Empty<(int Seq, int Id, string Code, string Type, string Name)>().ToLookup(x => x.Seq);
        return new { id, code = m.Value.Code, steps = steps.Select(s => new { seq = s.Seq, zone = s.Zone, point = s.Point, subZone = s.SubZone, subs = subs[s.Seq].Select(x => new { id = x.Id, code = x.Code, type = x.Type, name = x.Name }).ToList() }).ToList() };
    }

    public object Routing(int id)
    {
        using var c = Conn();
        bool bp = DbSchema.HasBomPlan;
        string icode = ItemCodeSql("s.WithdrawKind");
        bool bk = DbSchema.HasBomStepKanban;
        string kcols = bk ? "s.KanbanID AS kanbanId, k.KanbanCode AS kanbanCode, k.KanbanName AS kanbanName, k.PerBox AS kanbanPerBox"
                          : "CAST(NULL AS INT) AS kanbanId, CAST(NULL AS NVARCHAR(50)) AS kanbanCode, CAST(NULL AS NVARCHAR(200)) AS kanbanName, CAST(NULL AS INT) AS kanbanPerBox";
        bool bsk = DbSchema.HasBomStepKind;
        string skcols = bsk ? "s.StepKind AS stepKind, s.DistanceM AS distanceM, s.CycleSec AS cycleSec, s.DieNo AS dieNo, s.WiNo AS wiNo, s.BoxQty AS boxQty, s.StockID AS stockId, sk.StockCode AS stockCode, sk.StockName AS stockName, s.Supplier AS supplier, s.LeadDays AS leadDays, s.OwnerUser AS ownerUser, ou.FullName AS ownerName"
                            : "CAST(NULL AS VARCHAR(12)) AS stepKind, CAST(NULL AS DECIMAL(9,2)) AS distanceM, CAST(NULL AS DECIMAL(9,2)) AS cycleSec, CAST(NULL AS NVARCHAR(50)) AS dieNo, CAST(NULL AS NVARCHAR(50)) AS wiNo, CAST(NULL AS INT) AS boxQty, CAST(NULL AS INT) AS stockId, CAST(NULL AS NVARCHAR(50)) AS stockCode, CAST(NULL AS NVARCHAR(200)) AS stockName, CAST(NULL AS NVARCHAR(100)) AS supplier, CAST(NULL AS DECIMAL(6,1)) AS leadDays, CAST(NULL AS NVARCHAR(50)) AS ownerUser, CAST(NULL AS NVARCHAR(200)) AS ownerName";
        bool bz = DbSchema.HasBomStepZone;   // script 201
        string zcols = bz ? "s.ZoneCode AS zone, s.CustomerCode AS customer, s.PointCode AS point"
                          : "CAST(NULL AS NVARCHAR(50)) AS zone, CAST(NULL AS NVARCHAR(20)) AS customer, CAST(NULL AS NVARCHAR(100)) AS point";
        var steps = c.Query($@"SELECT s.StepID AS id, s.SeqNo AS seqNo, s.KanbanType AS kanbanType, s.Machine AS machine, s.Material AS material, s.PartB AS partB, s.Process AS process,
                                     s.Output AS [output], s.Condition AS condition, s.Remark AS remark,
                                     {kcols}, {skcols}, {zcols},
                                     {(bp ? $@"s.WithdrawKind AS withdrawKind, s.ItemPartID AS itemPartId, ip.Description AS itemName, ip.Model AS itemModel, {icode} AS itemCode, CAST(ISNULL(ip.PackSize, 0) AS INT) AS packSize, s.MotherCoil AS motherCoil, s.CoilNo AS coilNo, s.Qty AS qty, s.QtyMode AS qtyMode,
                                              s.MachineType AS machineType, s.ZoneID AS zoneId, s.StationID AS stationId"
                                           : @"CAST(NULL AS VARCHAR(10)) AS withdrawKind, CAST(NULL AS INT) AS itemPartId, CAST(NULL AS NVARCHAR(200)) AS itemName, CAST(NULL AS NVARCHAR(100)) AS itemModel, CAST(NULL AS NVARCHAR(50)) AS itemCode, CAST(0 AS INT) AS packSize, CAST(NULL AS NVARCHAR(50)) AS motherCoil, CAST(NULL AS NVARCHAR(50)) AS coilNo,
                                              CAST(NULL AS DECIMAL(18,3)) AS qty, CAST(NULL AS VARCHAR(10)) AS qtyMode, CAST(NULL AS NVARCHAR(50)) AS machineType, CAST(NULL AS INT) AS zoneId, CAST(NULL AS INT) AS stationId")}
                              FROM Bom.Steps s {(bp ? "LEFT JOIN Nexus.Parts ip ON ip.PartID = s.ItemPartID" : "")} {(bk ? "LEFT JOIN Kanban.Kanbans k ON k.KanbanID = s.KanbanID" : "")} {(bsk ? "LEFT JOIN Nexus.Stocks sk ON sk.StockID = s.StockID LEFT JOIN Nexus.Users ou ON ou.UserID = s.OwnerUser" : "")} WHERE s.BomID = @id ORDER BY s.SeqNo, s.StepID", new { id }).ToList();
        var lines = c.Query<(int StepID, int LineID, int SeqNo, string Detail)>(@"SELECT l.StepID, l.LineID, l.SeqNo, l.Detail FROM Bom.StepLines l JOIN Bom.Steps s ON s.StepID = l.StepID
                                     WHERE s.BomID = @id ORDER BY l.SeqNo, l.LineID", new { id }).ToLookup(x => x.StepID);
        var locs = bz ? c.Query<(int StepID, int SeqNo, string Zone, int? StockID, string StockCode, string StockName)>(@"SELECT l.StepID, l.SeqNo, l.ZoneCode, l.StockID, sk.StockCode, sk.StockName FROM Bom.StepLocations l
                                     JOIN Bom.Steps s ON s.StepID = l.StepID LEFT JOIN Nexus.Stocks sk ON sk.StockID = l.StockID WHERE s.BomID = @id ORDER BY l.SeqNo, l.StepLocationID", new { id }).ToLookup(x => x.StepID)
                      : Enumerable.Empty<(int StepID, int SeqNo, string Zone, int? StockID, string StockCode, string StockName)>().ToLookup(x => x.StepID);
        // the FLOW of every picked Kanban (Kanban Management owns it) for display
        var flows = bk ? c.Query<(int KanbanID, string Zone, string Point)>(@"SELECT f.KanbanID, f.Zone, f.Point FROM Kanban.FlowSteps f
                                     WHERE f.KanbanID IN (SELECT s.KanbanID FROM Bom.Steps s WHERE s.BomID = @id AND s.KanbanID IS NOT NULL) ORDER BY f.KanbanID, f.Seq", new { id }).ToLookup(x => x.KanbanID)
                       : Enumerable.Empty<(int KanbanID, string Zone, string Point)>().ToLookup(x => x.KanbanID);
        return steps.Select(s => new
        {
            s.id, s.seqNo, s.kanbanType, s.machine, s.material, s.partB, s.process, s.output, s.condition, s.remark,
            s.kanbanId, s.kanbanCode, s.kanbanName, s.kanbanPerBox,
            kanbanFlow = s.kanbanId == null ? new List<object>() : flows[(int)s.kanbanId].Select(f => (object)new { zone = f.Zone, point = f.Point }).ToList(),
            s.withdrawKind, s.itemPartId, s.itemName, s.itemModel, s.itemCode, s.packSize, s.motherCoil, s.coilNo, s.qty, s.qtyMode, s.machineType, s.zoneId, s.stationId,
            s.stepKind, s.distanceM, s.cycleSec, s.dieNo, s.wiNo, s.boxQty, s.stockId, s.stockCode, s.stockName, s.supplier, s.leadDays, s.ownerUser, s.ownerName,
            s.zone, s.customer, s.point,
            locations = locs[(int)s.id].Select(l => new { zone = l.Zone, stockId = l.StockID, stockCode = l.StockCode, stockName = l.StockName }).ToList(),
            lines = lines[(int)s.id].Select(l => new { id = l.LineID, seqNo = l.SeqNo, detail = l.Detail }).ToList(),
        }).ToList();
    }

    /// <summary>active machines (code, name, type, STD setup minutes, zone) + distinct machine types · shared by BOM routing and Kanban Management (SETUP)</summary>
    /// <summary>zone of a machine (alias m): Machine Information MachineZone, else the Model Line zone it is placed in (Master.ZoneMachines)</summary>
    public static string MachineZoneSql => DbSchema.HasZoneModel
        ? "COALESCE(NULLIF(LTRIM(RTRIM(m.MachineZone)), N''), (SELECT TOP 1 z.ZoneCode FROM Master.ZoneMachines zm JOIN Master.ProductionZones z ON z.ZoneID = zm.ZoneID WHERE zm.MachineCode = m.MachineCode AND zm.Source <> N'REMOVE' ORDER BY zm.ZoneMachineID))"
        : "NULLIF(LTRIM(RTRIM(m.MachineZone)), N'')";

    public (List<dynamic> Machines, List<string> Types) MachineList() { using var c = Conn(); return MachineList(c); }

    private static (List<dynamic> Machines, List<string> Types) MachineList(SqlConnection c)
    {
        var machines = c.Query($@"SELECT MachineCode AS code, ISNULL(NULLIF(LTRIM(RTRIM(MachineName)), N''), MachineCode) AS name, MachineType AS type, SetupMin AS setupMin, ChangeMoldMin AS changeDieMin, SpeedSph AS speedSph, {MachineZoneSql} AS zone
                                 FROM Master.Machines m WHERE Status = 'ACTIVE' ORDER BY MachineCode").ToList();
        return (machines, machines.Select(m => (string)m.type).Where(t => !string.IsNullOrWhiteSpace(t)).Distinct().OrderBy(t => t).ToList());
    }

    public object Options(bool withUsers = false)
    {
        using var c = Conn();
        var types = DbSchema.HasKanbanType
            ? c.Query("SELECT Code AS code, NameTh AS name FROM Kanban.KanbanTypes WHERE IsActive = 1 AND Code NOT IN (N'MAIN', N'SETUP') ORDER BY SortOrder, Code").ToList()
            : new List<dynamic>();
        // MASTER DATA › Machine Information (Master.Machines: code + name + type + STD setup minutes), active only
        var (machines, machineTypes) = MachineList(c);
        var zones = DbSchema.HasZones ? c.Query("SELECT ZoneID AS id, ZoneCode AS code, ZoneName AS name FROM Master.ProductionZones WHERE Status = 'ACTIVE' ORDER BY ZoneCode").ToList() : new List<dynamic>();
        var stations = DbSchema.HasZones ? c.Query("SELECT StationID AS id, ZoneID AS zoneId, StationCode AS code, StationName AS name, MachineCode AS machineCode FROM Master.Workstations WHERE Status = 'ACTIVE' ORDER BY ZoneID, StationCode").ToList() : new List<dynamic>();
        var finals = DbSchema.HasStoreChain ? c.Query("SELECT StoreID AS id, StoreCode AS code, StoreName AS name, StoreType AS type FROM Master.LineSideStores WHERE Status = 'ACTIVE' AND StoreType IN (N'FINAL', N'FG') ORDER BY StoreType, StoreCode").ToList() : new List<dynamic>();
        // manual Kanbans only (BOM-made masters of script 139 are not offered)
        var kanbans = DbSchema.HasBomStepKanban
            ? c.Query($@"SELECT k.KanbanID AS id, k.KanbanCode AS code, k.KanbanName AS name, {(DbSchema.HasKanbanType ? "k.KanbanType" : "N'PRODUCTION'")} AS type, k.PartID AS partId, k.PartA AS partA, k.PartNo AS partNo, k.CustomerCode AS customer, k.PerBox AS perBox, k.Zone AS zone, {PartExtraCols("p")},
                         {(DbSchema.HasKanbanTypeFields ? "k.WithdrawKind AS withdrawKind, k.MachineCode AS machineCode" : "CAST(NULL AS NVARCHAR(20)) AS withdrawKind, CAST(NULL AS NVARCHAR(50)) AS machineCode")},
                         {(DbSchema.HasEquipment && DbSchema.HasKanbanTypeFields ? "(SELECT TOP 1 m.MachineName FROM Master.Machines m WHERE m.MachineCode = k.MachineCode)" : "CAST(NULL AS NVARCHAR(200))")} AS machineName,
                         CASE WHEN ISNULL(LTRIM(RTRIM(p.PartA)), N'') <> N'' THEN 'A' WHEN ISNULL(LTRIM(RTRIM(p.PartB)), N'') <> N'' THEN 'B' ELSE NULL END AS partKind
                         FROM Kanban.Kanbans k LEFT JOIN Nexus.Parts p ON p.PartID = k.PartID WHERE k.BomID IS NULL ORDER BY k.KanbanCode").ToList()
            : new List<dynamic>();
        // flow of every manual Kanban, so the ROUTING page shows it as soon as one is picked
        var kflow = DbSchema.HasBomStepKanban
            ? c.Query<(int KanbanID, string Zone, string Point)>("SELECT f.KanbanID, f.Zone, f.Point FROM Kanban.FlowSteps f JOIN Kanban.Kanbans k ON k.KanbanID = f.KanbanID WHERE k.BomID IS NULL ORDER BY f.KanbanID, f.Seq").ToLookup(f => f.KanbanID)
            : null;
        var kanbanRows = kanbans.Select(k => (object)new { k.id, k.code, k.name, k.type, k.partId, k.partA, k.partNo, k.customer, k.perBox, k.zone, k.withdrawKind, k.machineCode, k.machineName, k.partKind, k.model, k.stroke, k.strokePcs, k.unit, k.cycleSec,
            flow = kflow == null ? new List<object>() : kflow[(int)k.id].Select(f => (object)new { zone = (string)f.Zone, point = (string)f.Point }).ToList() }).ToList();
        var stocks = c.Query("SELECT StockID AS id, StockCode AS code, StockName AS name FROM Nexus.Stocks ORDER BY SortNo, StockCode").ToList();
        // owner picker only for editors (viewers see ownerName on each step) - security review 2026-12-14
        var users = withUsers ? c.Query("SELECT UserID AS id, FullName AS name FROM Nexus.Users WHERE ISNULL(IsLocked, 0) = 0 ORDER BY FullName, UserID").ToList() : null;
        var stepKinds = StepKinds.Select((k, i) => new { code = k, name = StepKindNames[i] }).Where(k => k.code != "PARTB").ToList();
        return new { kanbanTypes = types, machines, machineTypes, zones, stations, finals, kanbans = kanbanRows, stocks, stepKinds, users };
    }

    /// <summary>model / stroke / stroke pcs / unit / CT (SEC) of a Part Information row (alias a) · CT = custom field "CT (SEC)" of Part Information (null when the part has none)</summary>
    private static string PartExtraCols(string a) =>
        $"{a}.Model AS model, {(DbSchema.HasPartStroke ? $"{a}.Stroke" : "CAST(NULL AS INT)")} AS stroke, {(DbSchema.HasPartStroke ? $"{a}.StrokePcs" : "CAST(NULL AS INT)")} AS strokePcs, NULLIF(LTRIM(RTRIM({a}.Unit)), N'') AS unit, "
        + (DbSchema.HasPartFields ? $"(SELECT TOP 1 TRY_CAST(v.Value AS DECIMAL(10,2)) FROM Nexus.PartFieldValues v JOIN Nexus.PartFieldDefs d ON d.FieldID = v.FieldID WHERE v.PartID = {a}.PartID AND d.Label = N'CT (SEC)' AND TRY_CAST(v.Value AS DECIMAL(10,2)) IS NOT NULL ORDER BY v.FieldID)" : "CAST(NULL AS DECIMAL(10,2))") + " AS cycleSec";

    // ---------------------------------------------------------------- item / coil pickers (script 139)
    // Kind -> stock (read from existing rules, not guessed): MAT = STORE-MAT (the IsMain stock = Nexus.Parts.IsShowInMaster, ProductControlService.cs:291) + STORE-PANTA (PartStocks)
    //   COMPONENT = STORE-CPN (script 80 copies the ERP H components there) · WIP = STORE-WIP · FG = STORE-FG (Nexus.PartStocks by StockCode)
    private static string KindWhere(string kind) => kind switch
    {
        "MAT" => "(p.IsShowInMaster = 1 OR EXISTS (SELECT 1 FROM Nexus.PartStocks ps JOIN Nexus.Stocks st ON st.StockID = ps.StockID WHERE ps.PartID = p.PartID AND st.StockCode IN ('STORE-MAT', 'STORE-PANTA')))",
        "COMPONENT" => StockHas("STORE-CPN"),
        "WIP" => StockHas("STORE-WIP"),
        "FG" => StockHas("STORE-FG"),
        _ => null,
    };
    private static string StockHas(string code) => $"EXISTS (SELECT 1 FROM Nexus.PartStocks ps JOIN Nexus.Stocks st ON st.StockID = ps.StockID WHERE ps.PartID = p.PartID AND st.StockCode = '{code}')";

    private static string CodeSql(string kind, string a) => kind is "MAT" or "COMPONENT"
        ? $"COALESCE(NULLIF(NULLIF(LTRIM(RTRIM({a}.PartCode)), N''), N'-'), NULLIF(LTRIM(RTRIM({a}.PartA)), N''), NULLIF(LTRIM(RTRIM({a}.PartB)), N''))"
        : $"COALESCE(NULLIF(LTRIM(RTRIM({a}.PartA)), N''), NULLIF(LTRIM(RTRIM({a}.PartB)), N''), NULLIF(NULLIF(LTRIM(RTRIM({a}.PartCode)), N''), N'-'))";
    // item code per step: expression chosen by the step's WithdrawKind column
    private static string ItemCodeSql(string kindCol) => $"CASE WHEN {kindCol} IN ('MAT', 'COMPONENT') THEN {CodeSql("MAT", "ip")} ELSE {CodeSql("WIP", "ip")} END";

    /// <summary>words of the search box (max 5, 50 chars each) - every word must match one visible text column</summary>
    public static List<string> Words(string q) => Regex.Split((q ?? "").Trim(), @"\s+").Where(w => w.Length > 0).Take(5).Select(w => w.Length > 50 ? w[..50] : w).ToList();

    public List<dynamic> Items(string kind, string q, string customer = null)
    {
        kind = (kind ?? "").Trim().ToUpperInvariant();
        string where = KindWhere(kind);
        if (where == null) return new();
        string code = CodeSql(kind, "p");
        var words = Words(q);
        var prm = new DynamicParameters();
        var and = new List<string>();
        for (int i = 0; i < words.Count; i++)
        {
            prm.Add("w" + i, "%" + PartSuggest.Like(words[i]) + "%");
            and.Add($"(p.PartCode LIKE @w{i} OR p.PartA LIKE @w{i} OR p.PartB LIKE @w{i} OR p.PartNumber LIKE @w{i} OR p.Description LIKE @w{i})");
        }
        customer = (customer ?? "").Trim();
        if (customer.Length > 0 && kind is "FG" or "WIP") { prm.Add("cust", customer); and.Add("p.Customer = @cust"); }   // FG withdrawal: only this customer's PART A
        prm.Add("p0", PartSuggest.Like(words.FirstOrDefault() ?? "") + "%");
        using var c = Conn();
        return c.Query($@"SELECT TOP 30 p.PartID AS partId, ISNULL({code}, N'') AS code, ISNULL(LTRIM(RTRIM(p.Description)), N'') AS name, CAST(ISNULL(p.PackSize, 0) AS INT) AS packSize, ISNULL(LTRIM(RTRIM(p.Unit)), N'') AS unit,
                                ISNULL({PartSql}, N'') AS partA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS partNo, ISNULL(LTRIM(RTRIM(p.Model)), N'') AS model
                          FROM Nexus.Parts p WHERE p.IsActive = 1 AND {where} {(and.Count > 0 ? "AND " + string.Join(" AND ", and) : "")}
                          ORDER BY CASE WHEN {code} LIKE @p0 THEN 0 ELSE 1 END, {code}", prm).ToList();
    }

    /// <summary>coils of a MAT part (Nexus.Coils), in-stock first</summary>
    public List<dynamic> Coils(int partId)
    {
        if (!DbSchema.HasCoilRegister) return new();
        using var c = Conn();
        return c.Query(@"SELECT TOP 500 CoilNo AS coilNo, MotherCoil AS motherCoil, WeightKG AS weightKg, Status AS status FROM Nexus.Coils WHERE PartID = @partId
                         ORDER BY CASE WHEN Status = 'IN' THEN 0 ELSE 1 END, MotherCoil, CoilNo", new { partId }).ToList();
    }

    /// <summary>Thai error when a picked id does not exist (items / Kanbans) · null = ok. A step's Kanban must be a manual one (BomID NULL) of the step's KANBAN TYPE.</summary>
    public string CheckRefs(List<StepIn> steps)
    {
        if (!DbSchema.HasBomStepKind && steps.Any(s => s.StepKind != null)) return "ฐานข้อมูลยังไม่รองรับ STEP TYPE กรุณารันสคริปต์ database/nexus/167_Bom_Step_Kinds.sql ก่อน";
        if (!DbSchema.HasBomStepZone && steps.Any(s => s.Zone != null || s.Customer != null || s.Point != null || (s.Locations?.Count ?? 0) > 0)) return "ฐานข้อมูลยังไม่รองรับ ZONE / สถานที่ ใน ROUTING กรุณารันสคริปต์ database/nexus/201_Bom_Step_Zone_Locations.sql ก่อน";
        using var c = Conn();
        if (DbSchema.HasBomStepZone)
        {
            // zone / customer / location store must exist (only when the value is set)
            var zs = steps.Select(s => s.Zone).Concat(steps.SelectMany(s => s.Locations ?? new()).Select(l => l.Zone)).Where(z => z != null).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (zs.Count > 0 && DbSchema.HasZones && c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.ProductionZones WHERE ZoneCode IN @zs", new { zs }) != zs.Count) return "ไม่พบ ZONE ที่เลือกใน Master Data › Model Line";
            var cs = steps.Select(s => s.Customer).Where(x => x != null).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (cs.Count > 0 && c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.Customers WHERE CustomerCode IN @cs", new { cs }) != cs.Count) return "ไม่พบรหัสลูกค้าที่เลือก";
            var ls = steps.SelectMany(s => s.Locations ?? new()).Where(l => l.StockId != null).Select(l => l.StockId.Value).Distinct().ToList();
            if (ls.Count > 0 && c.ExecuteScalar<int>("SELECT COUNT(1) FROM Nexus.Stocks WHERE StockID IN @ls", new { ls }) != ls.Count) return "ไม่พบ STORE ของสถานที่ OUTSOURCE (อาจถูกลบไปแล้ว)";
        }
        var items = steps.Where(s => s.ItemPartId != null).Select(s => s.ItemPartId.Value).Distinct().ToList();
        if (items.Count > 0 && c.ExecuteScalar<int>("SELECT COUNT(1) FROM Nexus.Parts WHERE PartID IN @items", new { items }) != items.Count) return "ไม่พบรายการที่เบิก (อาจถูกลบไปแล้ว)";
        var stocks = steps.Where(s => s.StockId != null).Select(s => s.StockId.Value).Distinct().ToList();
        if (stocks.Count > 0 && c.ExecuteScalar<int>("SELECT COUNT(1) FROM Nexus.Stocks WHERE StockID IN @stocks", new { stocks }) != stocks.Count) return "ไม่พบ STORE ที่เลือก (อาจถูกลบไปแล้ว)";
        var owners = steps.Where(s => s.OwnerUser != null).Select(s => s.OwnerUser).Distinct(StringComparer.OrdinalIgnoreCase).ToList();   // UserID collation is case-insensitive
        if (owners.Count > 0 && c.ExecuteScalar<int>("SELECT COUNT(1) FROM Nexus.Users WHERE UserID IN @owners AND ISNULL(IsLocked, 0) = 0", new { owners }) != owners.Count) return "ไม่พบผู้รับผิดชอบที่เลือก (อาจถูกลบไปแล้ว)";
        var ids = steps.Where(s => s.KanbanId != null).Select(s => s.KanbanId.Value).Distinct().ToList();
        if (ids.Count == 0) return null;
        if (!DbSchema.HasBomStepKanban) return "ฐานข้อมูลยังไม่รองรับ KANBAN ใน ROUTING กรุณารันสคริปต์ database/nexus/140_Bom_Step_Kanban.sql ก่อน";
        var have = c.Query<(int Id, string Type, int? BomId, string Code)>($"SELECT KanbanID, {(DbSchema.HasKanbanType ? "KanbanType" : "N'PRODUCTION'")}, BomID, KanbanCode FROM Kanban.Kanbans WHERE KanbanID IN @ids", new { ids }).ToDictionary(x => x.Id);
        int n = 0;
        foreach (var s in steps)
        {
            n++;
            if (s.KanbanId is not int kid) continue;
            if (!have.TryGetValue(kid, out var k)) return $"ขั้นตอนที่ {n}: ไม่พบ KANBAN ที่เลือก (อาจถูกลบไปแล้ว)";
            if (k.BomId != null) return $"ขั้นตอนที่ {n}: KANBAN {k.Code} สร้างจาก BOM อัตโนมัติ เลือกไม่ได้";
            if (!string.Equals(k.Type, s.KanbanType, StringComparison.OrdinalIgnoreCase)) return $"ขั้นตอนที่ {n}: KANBAN {k.Code} เป็นชนิด {k.Type} ไม่ตรงกับ KANBAN TYPE ของขั้นตอน ({s.KanbanType ?? "-"})";
        }
        return null;
    }

    /// <summary>delete old steps + insert new ones in ONE transaction (SeqNo = array order); re-checks the BOM still exists under UPDLOCK</summary>
    public bool SaveRouting(int id, List<StepIn> steps, string uid, int? perBox = null, int? finalId = null)
    {
        bool bp = DbSchema.HasBomPlan, bsk = DbSchema.HasBomStepKind, bz = DbSchema.HasBomStepZone;
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        if (c.ExecuteScalar<int>("SELECT COUNT(1) FROM Bom.Products WITH (UPDLOCK, HOLDLOCK) WHERE BomID = @id", new { id }, tx) == 0) return false;
        c.Execute("DELETE FROM Bom.Steps WHERE BomID = @id", new { id }, tx);   // lines cascade
        int seq = 0;
        // MachineType follows the picked machine (code or name) so old data stays consistent; the client value is only a fallback
        var mtypes = DbSchema.HasEquipment ? c.Query<(string Code, string Name, string Type)>("SELECT MachineCode, MachineName, NULLIF(LTRIM(RTRIM(MachineType)), N'') FROM Master.Machines", transaction: tx).ToList() : new();
        foreach (var s in steps)
        {
            string mt = string.IsNullOrEmpty(s.Machine) ? s.MachineType
                : mtypes.FirstOrDefault(m => m.Type != null && (string.Equals(m.Code, s.Machine, StringComparison.OrdinalIgnoreCase) || string.Equals(m.Name, s.Machine, StringComparison.OrdinalIgnoreCase))).Type ?? s.MachineType;
            int stepId = c.QuerySingle<int>(@"INSERT INTO Bom.Steps (BomID, SeqNo, KanbanType, Machine, Material, PartB, Process, Output, Condition, Remark" + (bp ? ", WithdrawKind, ItemPartID, MotherCoil, CoilNo, Qty, QtyMode, MachineType, ZoneID, StationID" : "") + (DbSchema.HasBomStepKanban ? ", KanbanID" : "") + (bsk ? ", StepKind, DistanceM, CycleSec, DieNo, WiNo, BoxQty, StockID, Supplier, LeadDays, OwnerUser" : "") + (bz ? ", ZoneCode, CustomerCode, PointCode" : "") + @")
                                              OUTPUT INSERTED.StepID VALUES (@id, @seq, @KanbanType, @Machine, @Material, @PartB, @Process, @Output, @Condition, @Remark" + (bp ? ", @WithdrawKind, @ItemPartId, @MotherCoil, @CoilNo, @Qty, @QtyMode, @MachineType, @ZoneId, @StationId" : "") + (DbSchema.HasBomStepKanban ? ", @KanbanId" : "") + (bsk ? ", @StepKind, @DistanceM, @CycleSec, @DieNo, @WiNo, @BoxQty, @StockId, @Supplier, @LeadDays, @OwnerUser" : "") + (bz ? ", @Zone, @Customer, @Point" : "") + ")",
                                            new { id, seq = ++seq, s.KanbanType, s.Machine, s.Material, s.PartB, s.Process, s.Output, s.Condition, s.Remark, s.WithdrawKind, s.ItemPartId, s.MotherCoil, s.CoilNo, s.Qty, s.QtyMode, MachineType = mt, s.ZoneId, s.StationId, s.KanbanId, s.StepKind, s.DistanceM, s.CycleSec, s.DieNo, s.WiNo, s.BoxQty, s.StockId, s.Supplier, s.LeadDays, s.OwnerUser, s.Zone, s.Customer, s.Point }, tx);
            if (bz) { int ls = 0; foreach (var l in s.Locations ?? new()) c.Execute("INSERT INTO Bom.StepLocations (StepID, SeqNo, ZoneCode, StockID, CreatedBy) VALUES (@stepId, @seq, @zone, @stockId, @uid)", new { stepId, seq = ++ls, zone = l.Zone, stockId = l.StockId, uid }, tx); }
            int ln = 0;
            foreach (var l in s.Lines) c.Execute("INSERT INTO Bom.StepLines (StepID, SeqNo, Detail) VALUES (@stepId, @seq, @detail)", new { stepId, seq = ++ln, detail = l.Detail }, tx);
        }
        c.Execute("UPDATE Bom.Products SET " + (bp ? "PerBox = @perBox, FinalID = @finalId, " : "") + "UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE BomID = @id", new { id, uid, perBox, finalId }, tx);
        tx.Commit();
        return true;
    }
}
