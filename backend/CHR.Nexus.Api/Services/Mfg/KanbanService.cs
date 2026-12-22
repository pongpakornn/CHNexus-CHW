using System.Data;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// 🏭 MANUFACTURING › KANBAN (schema Kanban, scripts 72 + 73 part columns)
//   accumulated qty = sum(Scans) - sum(Receipts) per Kanban · cards per order = ceil(qty / pcs per box)
//   every write that depends on the accumulated qty locks the Kanban row first (UPDLOCK) so two screens can't take the same pieces
// SubZone = sub zone name of Zone (Master.ZoneAreas.Name) · MapPoint = "ZONE/POINT NAME" of Master.ZonePoints (script 198, NULL = auto by name)
// Subs = sub kanban ids bound to this step of a MAIN kanban flow (script 203, null = none / not loaded)
public sealed record KStep(string Zone, string Point, string SubZone = null, string MapPoint = null, List<int> Subs = null);

public sealed class KanbanRow
{
    public int Id { get; set; }
    public string Code { get; set; }
    public string Name { get; set; }        // Product Name (Part Information)
    public int? PartId { get; set; }
    public string PartA { get; set; }
    public string PartNo { get; set; }
    public string Customer { get; set; }
    public string CustomerName { get; set; }
    public int PerBox { get; set; }          // PACKING (pcs per box)
    public int OrderQty { get; set; }
    public string Zone { get; set; }
    public string Note { get; set; }
    public int? FormulaId { get; set; }      // null = default formula
    public string FormulaName { get; set; }
    public int Target { get; set; }
    public bool Auto { get; set; }
    public int Acc { get; set; }
    public int ScanQty { get; set; }         // script 129: part of the accumulated added by STORE-FG OUT scans since the last CLEAR
    public DateTime? ClearedAt { get; set; } // last CLEAR (null = never)
    public int Used { get; set; }           // orders + scans + receipts (delete blocked when > 0)
    public string UpdatedBy { get; set; }
    public DateTime UpdatedDate { get; set; }
    public List<KStep> Steps { get; set; } = new();
    /// <summary>current STORE-WIP stock of the part (script 116 replaces the line-side store qty) · null = part not in STORE-WIP</summary>
    public decimal? WipQty { get; set; }
    /// <summary>Kanban.KanbanTypes code (script 117): PRODUCTION (สั่งผลิต) / WITHDRAWAL (สั่งเบิก) / SETUP (สั่ง Setup เครื่องจักร, script 135)</summary>
    public string KanbanType { get; set; }
    /// <summary>script 203: MAIN kanban (KB-CUSTOMER-00001, SET FLOW + sub kanbans per step) · false = sub kanban (no flow)</summary>
    public bool IsMain => KanbanType == "MAIN";
    /// <summary>script 204: Model Line sub zone of Zone (null = whole zone)</summary>
    public string SubZone { get; set; }
    /// <summary>script 139: set when the master was auto-made from a BOM (hidden from manual edit) · null otherwise</summary>
    public int? BomId { get; set; }
    // script 141: fields of the KANBAN TYPE forms (null for the other types)
    public string WithdrawKind { get; set; }   // WITHDRAWAL: MAT / COMPONENT / WIP / FG (the item = PartId / PartA / PartNo / Name)
    public string QtyMode { get; set; }        // WITHDRAWAL: STD (= item packing) / CUSTOM
    public decimal? StdQty { get; set; }       // WITHDRAWAL CUSTOM qty
    public string MachineType { get; set; }    // SETUP
    public string MachineCode { get; set; }    // SETUP (Master.Machines)
    public decimal? SetupMin { get; set; }     // STD setup minutes of MachineCode (read only)
}

public sealed record KanbanTypeFields(string WithdrawKind, string QtyMode, decimal? StdQty, string MachineType, string MachineCode);

public sealed class KOrderRow
{
    public int Id { get; set; }
    public int KanbanId { get; set; }
    public string Code { get; set; }
    public string Name { get; set; }
    public int? PartId { get; set; }
    public string PartA { get; set; }
    public string PartNo { get; set; }
    public string Customer { get; set; }
    public string Zone { get; set; }
    public int Qty { get; set; }
    public int PerBox { get; set; }
    public int Cards { get; set; }
    public string FlowMode { get; set; }
    public DateTime? PlannedStart { get; set; }
    public string CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; }
    public int Queue { get; set; }
    public int Running { get; set; }
    public int Done { get; set; }
    public int? ReceiptId { get; set; }
    public List<KStep> Steps { get; set; } = new();
}

/// <summary>card formula (script 75): CARDS = ROUND( QTY x (1 + ALLOWANCE % / 100) / PACKING ) · at least 1 card</summary>
public sealed class KFormula
{
    public int Id { get; set; }
    public string Name { get; set; }
    public string RoundMode { get; set; }   // UP / NEAREST / DOWN
    public decimal AllowancePct { get; set; }
    public bool IsDefault { get; set; }
    public int Used { get; set; }           // Kanbans using it (delete blocked when > 0)
    public string UpdatedBy { get; set; }
    public DateTime UpdatedDate { get; set; }

    public static readonly KFormula Fallback = new() { Name = "ROUND UP", RoundMode = "UP" };

    public int Cards(int qty, int packing)
    {
        if (qty <= 0 || packing <= 0) return 0;
        decimal x = qty * (1 + AllowancePct / 100m) / packing;
        decimal n = RoundMode switch { "DOWN" => Math.Floor(x), "NEAREST" => Math.Round(x, MidpointRounding.AwayFromZero), _ => Math.Ceiling(x) };
        return (int)Math.Max(1, n);
    }
}

public sealed partial class KanbanService
{
    public const int MaxCards = 2000;
    // script 141 columns + the STD setup minutes of the SETUP machine
    private static string TypeFieldCols => DbSchema.HasKanbanTypeFields
        ? "k.WithdrawKind, k.QtyMode, k.StdQty, k.MachineType, k.MachineCode, " + (DbSchema.HasEquipment ? "(SELECT TOP 1 m.SetupMin FROM Master.Machines m WHERE m.MachineCode = k.MachineCode) AS SetupMin," : "CAST(NULL AS DECIMAL(9,2)) AS SetupMin,")
        : "";
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private sealed record StepRow(int Id, int Seq, string Zone, string Point);
    private sealed record FlowStepRow(int Id, int Seq, string Zone, string Point, string SubZone, string MapPoint);

    // script 129: - SUM(AccClears) (CLEAR markers) · AccExtra = SCAN part since the last CLEAR + when it was cleared
    private static string AccSql => @"ISNULL((SELECT SUM(s.Qty) FROM Kanban.Scans s WHERE s.KanbanID = k.KanbanID), 0)
                                  - ISNULL((SELECT SUM(r.Qty) FROM Kanban.Receipts r WHERE r.KanbanID = k.KanbanID), 0)"
                                  + (KanbanAccumService.Ready ? " - ISNULL((SELECT SUM(x.Qty) FROM Kanban.AccClears x WHERE x.KanbanID = k.KanbanID), 0)" : "");
    private static string AccExtra => KanbanAccumService.Ready
        ? @"lc.ClearedAt, ISNULL((SELECT SUM(s.Qty) FROM Kanban.Scans s WHERE s.KanbanID = k.KanbanID AND s.Source = 'SCAN' AND (lc.ClearedAt IS NULL OR s.CreatedAt > lc.ClearedAt)), 0) AS ScanQty,"
        : "";
    private static string AccExtraJoin => KanbanAccumService.Ready ? "OUTER APPLY (SELECT MAX(x.ClearedAt) AS ClearedAt FROM Kanban.AccClears x WHERE x.KanbanID = k.KanbanID) lc" : "";

    public List<KanbanRow> Kanbans(int? id = null)
    {
        using var c = Conn();
        var rows = c.Query<KanbanRow>($@"SELECT k.KanbanID AS Id, k.KanbanCode AS Code, k.KanbanName AS Name, k.PartID AS PartId, k.PartA, k.PartNo, k.CustomerCode AS Customer, cu.CustomerName,
                   k.PerBox, k.OrderQty, k.Zone, k.Note, k.FormulaID AS FormulaId, ISNULL(fo.FormulaName, df.FormulaName) AS FormulaName,
                   ISNULL(ru.TargetQty, 0) AS Target, ISNULL(ru.AutoReceive, 0) AS Auto,
                   {AccSql} AS Acc, {AccExtra}
                   (SELECT COUNT(1) FROM Kanban.Orders o WHERE o.KanbanID = k.KanbanID) + (SELECT COUNT(1) FROM Kanban.Scans s WHERE s.KanbanID = k.KanbanID)
                   + (SELECT COUNT(1) FROM Kanban.Receipts r WHERE r.KanbanID = k.KanbanID) AS Used,
                   k.UpdatedBy, k.UpdatedDate, {(DbSchema.HasKanbanType ? "k.KanbanType" : "N'PRODUCTION'")} AS KanbanType, {(DbSchema.HasBomPlan ? "k.BomID" : "CAST(NULL AS INT)")} AS BomId, {(DbSchema.HasKanbanSubZone ? "k.SubZone" : "CAST(NULL AS NVARCHAR(100)) AS SubZone")}, {TypeFieldCols}
                   (SELECT SUM(ps.Quantity) FROM Nexus.PartStocks ps JOIN Nexus.Stocks st ON st.StockID = ps.StockID AND st.StockCode = 'STORE-WIP' WHERE ps.PartID = k.PartID) AS WipQty
            FROM Kanban.Kanbans k
            LEFT JOIN Kanban.Rules ru ON ru.KanbanID = k.KanbanID
            LEFT JOIN Master.Customers cu ON cu.CustomerCode = k.CustomerCode
            LEFT JOIN Kanban.Formulas fo ON fo.FormulaID = k.FormulaID
            OUTER APPLY (SELECT TOP 1 FormulaName FROM Kanban.Formulas WHERE IsDefault = 1) df
            {AccExtraJoin}
            WHERE @id IS NULL OR k.KanbanID = @id
            ORDER BY k.KanbanCode", new { id }).ToList();
        var steps = c.Query<FlowStepRow>($"SELECT KanbanID AS Id, Seq, Zone, Point, {(DbSchema.HasFlowSubZone ? "SubZone, MapPoint" : "CAST(NULL AS NVARCHAR(100)) AS SubZone, CAST(NULL AS NVARCHAR(150)) AS MapPoint")} FROM Kanban.FlowSteps WHERE @id IS NULL OR KanbanID = @id ORDER BY KanbanID, Seq", new { id })
                     .ToLookup(s => s.Id);
        var subs = DbSchema.HasFlowStepKanbans
            ? c.Query<(int Id, int Seq, int Sub)>("SELECT KanbanID, Seq, SubKanbanID FROM Kanban.FlowStepKanbans WHERE @id IS NULL OR KanbanID = @id ORDER BY KanbanID, Seq, SubKanbanID", new { id }).ToLookup(x => (x.Id, x.Seq), x => x.Sub)
            : null;
        foreach (var r in rows) r.Steps = steps[r.Id].Select(s => new KStep(s.Zone, s.Point, s.SubZone, s.MapPoint, subs?[(r.Id, s.Seq)].ToList() ?? new())).ToList();
        return rows;
    }

    /// <summary>pure (script 203): Thai error for the first step whose sub kanbans are not allowed · each id must be an existing non-MAIN kanban (typeOf = KanbanType or null when missing), no duplicates, max 50 per step · null = all ok</summary>
    public static string CleanSubs(IReadOnlyList<KStep> steps, Func<int, string> typeOf)
    {
        for (int i = 0; i < steps.Count; i++)
        {
            var subs = steps[i].Subs ?? new();
            if (subs.Count > 50) return $"จุดที่ {i + 1}: ผูก Kanban ย่อยได้ไม่เกิน 50 ใบต่อจุด";
            if (subs.Distinct().Count() != subs.Count) return $"จุดที่ {i + 1}: เลือก Kanban ย่อยซ้ำ";
            foreach (int sid in subs)
            {
                string t = sid > 0 ? typeOf(sid) : null;
                if (t == null) return $"จุดที่ {i + 1}: ไม่พบ Kanban ย่อย (อาจถูกลบไปแล้ว) กรุณาเลือกใหม่";
                if (t == "MAIN") return $"จุดที่ {i + 1}: เลือก Kanban หลักเป็น Kanban ย่อยไม่ได้";
            }
        }
        return null;
    }

    /// <summary>KanbanType of each id (missing ids are absent) for CleanSubs</summary>
    public Dictionary<int, string> TypesOf(IEnumerable<int> ids)
    {
        var all = ids.Distinct().ToArray();
        if (all.Length == 0) return new();
        using var c = Conn();
        return c.Query<(int Id, string Type)>($"SELECT KanbanID, {(DbSchema.HasKanbanType ? "KanbanType" : "N'PRODUCTION'")} FROM Kanban.Kanbans WHERE KanbanID IN @all", new { all }).ToDictionary(x => x.Id, x => x.Type);
    }

    /// <summary>codes of the MAIN kanbans whose flow uses this sub kanban (delete is blocked while any)</summary>
    public List<string> MainsUsing(int subId)
    {
        if (!DbSchema.HasFlowStepKanbans) return new();
        using var c = Conn();
        return c.Query<string>("SELECT DISTINCT k.KanbanCode FROM Kanban.FlowStepKanbans f JOIN Kanban.Kanbans k ON k.KanbanID = f.KanbanID WHERE f.SubKanbanID = @subId ORDER BY 1", new { subId }).ToList();
    }

    /// <summary>per-type form rules (pure): WITHDRAWAL needs kind + part (no qty: QtyMode / StdQty always null, นนท์ 2026-12-21) · SETUP needs an existing machine · fields of other types are nulled · Thai error or null</summary>
    public static string CleanTypeFields(string type, int? partId, KanbanTypeFields f, Func<string, bool> machineExists, out KanbanTypeFields clean)
    {
        f ??= new(null, null, null, null, null);
        clean = new(null, null, null, null, null);
        if (type == "WITHDRAWAL")
        {
            string kind = (f.WithdrawKind ?? "").Trim().ToUpperInvariant();
            if (!BomService.WithdrawKinds.Contains(kind)) return "กรุณาเลือกชนิดการเบิก (MAT / COMPONENT / WIP / FG)";
            if (partId is null or <= 0) return "กรุณาเลือกรายการที่เบิก";
            clean = new(kind, null, null, null, null);
        }
        else if (type == "SETUP")
        {
            string code = (f.MachineCode ?? "").Trim().ToUpperInvariant();
            if (code.Length == 0) return "กรุณาเลือกเครื่องจักร";
            if (code.Length > 50 || !(machineExists?.Invoke(code) ?? true)) return $"ไม่พบเครื่องจักร \"{code}\" ใน Machine Information";
            string mt = (f.MachineType ?? "").Trim();
            if (mt.Length > 50) return "MACHINE TYPE ยาวเกิน 50 ตัวอักษร";
            clean = new(null, null, null, mt.Length == 0 ? null : mt, code);
        }
        return null;
    }

    public KanbanRow Kanban(int id) => Kanbans(id).FirstOrDefault();

    // ---------------------------------------------------------------- server-generated codes (นนท์ 2026-12-21)
    //   WITHDRAWAL KBB-<zone suffix>-00001 (STORE-MAT -> MAT) · PRODUCTION KBPI-<customer>-00001 · SETUP KBS-<machine code> (one per machine)
    //   running = smallest free number per prefix (deleted numbers are reused)
    private static readonly Regex CodeShape = new(@"^[A-Z0-9][A-Z0-9 ._/&()\-]{0,49}$", RegexOptions.Compiled);
    private static string Slug(string s) => Regex.Replace((s ?? "").Trim().ToUpperInvariant(), @"\s+", "-");

    /// <summary>code prefix of the numbered types · null = input missing / type has no running number</summary>
    public static string CodePrefix(string type, string zone, string customer)
    {
        string z = Slug(zone), cu = Slug(customer);
        return type switch
        {
            "WITHDRAWAL" when z.Length > 0 => "KBB-" + (z.StartsWith("STORE-") && z.Length > 6 ? z[6..] : z) + "-",
            "PRODUCTION" when cu.Length > 0 => "KBPI-" + cu + "-",
            "MAIN" when cu.Length > 0 => "KB-" + cu + "-",
            _ => null,
        };
    }

    /// <summary>prefix + smallest free 5-digit number among the existing codes (pure)</summary>
    public static string NextFreeCode(string prefix, IEnumerable<string> codes)
    {
        var used = new HashSet<int>();
        foreach (var cd in codes)
            if (cd != null && cd.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) && cd.Length > prefix.Length && cd[prefix.Length..].All(char.IsAsciiDigit) && int.TryParse(cd[prefix.Length..], out int n)) used.Add(n);
        int next = 1;
        while (used.Contains(next)) next++;
        return prefix + next.ToString("D5");
    }

    private static string Like(string s) => s.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");

    /// <summary>(code, Thai message) · tx != null (insert) takes UPDLOCK, HOLDLOCK so two saves cannot get the same number</summary>
    private static (string Code, string Message) BuildCode(SqlConnection c, IDbTransaction tx, string type, string zone, string customer, string machine)
    {
        string hint = tx == null ? "" : " WITH (UPDLOCK, HOLDLOCK)";
        string code, prefix = null;
        if (type == "SETUP")
        {
            string m = Slug(machine);
            if (m.Length == 0) return (null, "กรุณาเลือกเครื่องจักร");
            code = "KBS-" + m;
            if (c.ExecuteScalar<int>($"SELECT COUNT(1) FROM Kanban.Kanbans{hint} WHERE KanbanCode = @code", new { code }, tx) > 0) return (null, $"เครื่อง {m} มี Kanban Setup แล้ว ({code})");
        }
        else
        {
            prefix = CodePrefix(type, zone, customer);
            if (prefix == null) return (null, type == "WITHDRAWAL" ? "กรุณาเลือก ZONE" : type is "PRODUCTION" or "MAIN" ? "กรุณาเลือก CUSTOMER" : "ประเภทนี้ต้องกรอกรหัสเอง");
            code = NextFreeCode(prefix, c.Query<string>($"SELECT KanbanCode FROM Kanban.Kanbans{hint} WHERE KanbanCode LIKE @like", new { like = Like(prefix) + "%" }, tx));
        }
        return CodeShape.IsMatch(code) ? (code, null) : (null, $"รหัสงาน \"{code}\" ใช้ไม่ได้ (ยาวเกิน 50 ตัว หรือมีอักขระที่ไม่รองรับ)");
    }

    /// <summary>preview for the form (no lock): code = null + Thai message when the input is missing or the machine already has a SETUP Kanban</summary>
    public (string Code, string Message) NextCode(string type, string zone, string customer, string machine)
    {
        using var c = Conn();
        return BuildCode(c, null, type, zone, customer, machine);
    }

    /// <summary>KANBAN TYPE list (script 117) · empty before the script</summary>
    public List<dynamic> Types()
    {
        if (!DbSchema.HasKanbanType) return new();
        using var c = Conn();
        return c.Query("SELECT Code AS code, NameTh AS name, SortOrder AS sortOrder, IsActive AS isActive FROM Kanban.KanbanTypes WHERE Code NOT IN (N'MAIN', N'SETUP') ORDER BY SortOrder, Code").ToList();   // MAIN has its own tab · SETUP is no longer created (script 204: Setup comes from the BOM machine)
    }

    public static bool TypeActive(string code)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.KanbanTypes WHERE Code = @code AND IsActive = 1", new { code }) > 0;
    }

    public List<KOrderRow> Orders(int top = 500, int? id = null)
    {
        using var c = Conn();
        var rows = c.Query<KOrderRow>(@"SELECT TOP (@top) o.OrderID AS Id, o.KanbanID, k.KanbanCode AS Code, k.KanbanName AS Name, k.PartID AS PartId, k.PartA, k.PartNo, k.CustomerCode AS Customer, k.Zone,
                   o.Qty, o.PerBox, o.Cards, o.FlowMode, o.PlannedStart, o.CreatedBy, o.CreatedAt,
                   SUM(CASE WHEN cd.Status = 'QUEUE' THEN 1 ELSE 0 END) AS Queue, SUM(CASE WHEN cd.Status = 'RUNNING' THEN 1 ELSE 0 END) AS Running,
                   SUM(CASE WHEN cd.Status = 'DONE' THEN 1 ELSE 0 END) AS Done,
                   (SELECT TOP 1 r.ReceiptID FROM Kanban.Receipts r WHERE r.OrderID = o.OrderID) AS ReceiptId
            FROM Kanban.Orders o
            JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
            LEFT JOIN Kanban.Cards cd ON cd.OrderID = o.OrderID
            WHERE @id IS NULL OR o.OrderID = @id
            GROUP BY o.OrderID, o.KanbanID, k.KanbanCode, k.KanbanName, k.PartID, k.PartA, k.PartNo, k.CustomerCode, k.Zone, o.Qty, o.PerBox, o.Cards, o.FlowMode, o.PlannedStart, o.CreatedBy, o.CreatedAt
            ORDER BY o.OrderID DESC", new { top, id }).ToList();
        if (rows.Count == 0) return rows;
        var ids = rows.Select(r => r.Id).ToArray();
        // TEMP orders keep their own steps · STANDARD orders also store a copy (the Kanban flow can change later)
        var steps = c.Query<StepRow>("SELECT OrderID AS Id, Seq, Zone, Point FROM Kanban.OrderSteps WHERE OrderID IN @ids ORDER BY OrderID, Seq", new { ids }).ToLookup(s => s.Id);
        foreach (var r in rows) r.Steps = steps[r.Id].Select(s => new KStep(s.Zone, s.Point)).ToList();
        return rows;
    }

    public object Receipts(int top = 300)
    {
        using var c = Conn();
        return c.Query(@"SELECT TOP (@top) r.ReceiptID AS id, r.KanbanID AS kanbanId, k.KanbanCode AS code, k.KanbanName AS name, k.CustomerCode AS customer, k.PerBox AS perBox,
                                r.Qty AS qty, r.Status AS status, r.OrderID AS orderId, r.IsAuto AS isAuto, r.ReceivedBy AS receivedBy, r.ReceivedAt AS receivedAt
                         FROM Kanban.Receipts r JOIN Kanban.Kanbans k ON k.KanbanID = r.KanbanID
                         ORDER BY CASE r.Status WHEN 'WAITING' THEN 0 ELSE 1 END, r.ReceiptID DESC", new { top }).ToList();
    }

    public object Scans(int top = 200)
    {
        using var c = Conn();
        return c.Query(@"SELECT TOP (@top) s.ScanID AS id, s.KanbanID AS kanbanId, k.KanbanCode AS code, k.KanbanName AS name, s.Qty AS qty, s.RefNo AS ref, s.CreatedBy AS [by], s.CreatedAt AS at"
                         + (KanbanAccumService.Ready ? ", s.Source AS source" : "") + @"
                         FROM Kanban.Scans s JOIN Kanban.Kanbans k ON k.KanbanID = s.KanbanID ORDER BY s.ScanID DESC", new { top }).ToList();
    }

    /// <summary>Dashboard: RUNNING cards not updated for 30+ minutes (oldest first) · point = the step the card is at</summary>
    public object Stuck(int top = 5)
    {
        using var c = Conn();
        return c.Query(@"SELECT TOP (@top) cd.CardID AS id, k.KanbanCode AS code, k.PartA AS partA, cd.Seq AS seq, o.Cards AS total,
                                ISNULL(st.Point, '-') AS point, ISNULL(st.Zone, '') AS zone, DATEDIFF(MINUTE, cd.UpdatedAt, GETDATE()) AS minutes
                         FROM Kanban.Cards cd
                         JOIN Kanban.Orders o ON o.OrderID = cd.OrderID
                         JOIN Kanban.Kanbans k ON k.KanbanID = o.KanbanID
                         LEFT JOIN Kanban.OrderSteps st ON st.OrderID = cd.OrderID AND st.Seq = cd.StepIndex + 1
                         WHERE cd.Status = 'RUNNING' AND cd.UpdatedAt < DATEADD(MINUTE, -30, GETDATE())
                         ORDER BY cd.UpdatedAt", new { top }).ToList();
    }

    /// <summary>zones + update points for Set Flow: active machines of Machine Information (script 71) + zones already used</summary>
    public object Options()
    {
        using var c = Conn();
        var machines = DbSchema.HasEquipment
            ? c.Query($"SELECT ISNULL({BomService.MachineZoneSql}, '-') AS zone, m.MachineCode AS code, m.MachineName AS name, m.MachineType AS type FROM Master.Machines m WHERE m.Status = 'ACTIVE' ORDER BY 1, 2").ToList()
            : new List<dynamic>();
        var points = c.Query<string>("SELECT Point FROM Kanban.FlowSteps UNION SELECT Point FROM Kanban.OrderSteps").ToList();
        // script 74: zones come from Zone & Workstation Information (active) + their workstations / line-side store for the flow preview
        if (DbSchema.HasZones)
        {
            var zs = new ZoneService();
            var (master, stations) = zs.FlowOptions();
            var (subZones, mapPoints) = MapPlaces(c);
            return new { zones = master.Where(z => (string)z.status == "ACTIVE").Select(z => (string)z.code).ToList(), machines, points, zoneInfo = master, stations, stores = zs.FlowStores(), zoneMaster = true, subZones, mapPoints };
        }
        var zones = c.Query<string>(@"SELECT Zone FROM Kanban.Kanbans WHERE Zone IS NOT NULL UNION SELECT Zone FROM Kanban.FlowSteps
                                      UNION SELECT Zone FROM Kanban.OrderSteps" + (DbSchema.HasEquipment ? " UNION SELECT MachineZone FROM Master.Machines WHERE MachineZone IS NOT NULL" : "")).OrderBy(z => z).ToList();
        return new { zones, machines, points, zoneInfo = new List<object>(), stations = new List<object>(), zoneMaster = false, subZones = new List<object>(), mapPoints = new List<object>() };
    }

    /// <summary>Model Line places a flow step can bind to (script 198): sub zones {zone, name} + map points {zone, name, type}; empty when the Model Line tables are missing</summary>
    private static (List<object> SubZones, List<object> Points) MapPlaces(SqlConnection c)
    {
        if (!DbSchema.HasZoneModel) return (new(), new());
        var sub = DbSchema.HasSubZones
            ? c.Query("SELECT z.ZoneCode AS zone, a.Name AS name FROM Master.ZoneAreas a JOIN Master.ProductionZones z ON z.ZoneID = a.ZoneID WHERE a.Name IS NOT NULL GROUP BY z.ZoneCode, a.Name ORDER BY z.ZoneCode, a.Name").Cast<object>().ToList()
            : new List<object>();
        var pts = c.Query("SELECT z.ZoneCode AS zone, p.PointName AS name, p.PointType AS type FROM Master.ZonePoints p JOIN Master.ProductionZones z ON z.ZoneID = p.ZoneID ORDER BY z.ZoneCode, p.SortNo, p.PointID").Cast<object>().ToList();
        return (sub, pts);
    }

    /// <summary>the sub zone exists under that zone code in Model Line (true when the Model Line tables are missing)</summary>
    public static bool SubZoneExists(string zone, string name)
    {
        if (!DbSchema.HasZoneModel || !DbSchema.HasSubZones) return true;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.ZoneAreas a JOIN Master.ProductionZones z ON z.ZoneID = a.ZoneID WHERE z.ZoneCode = @zone AND a.Name = @name", new { zone, name }) > 0;
    }

    /// <summary>pure (script 204): sub kanban SubZone -> trimmed value (blank = null = whole zone) · Thai error when too long, no zone, or not a Model Line sub zone of the zone · null = ok</summary>
    public static string CleanSubZone(string zone, string subZone, Func<string, string, bool> subOk, out string clean)
    {
        clean = string.IsNullOrWhiteSpace(subZone) ? null : subZone.Trim();
        if (clean == null) return null;
        if (clean.Length > 100) return "SUB ZONE ยาวเกิน 100 ตัวอักษร";
        if (string.IsNullOrEmpty(zone) || ZoneService.IsStoreStep(zone) || !subOk(zone, clean)) return $"ไม่พบ SUB ZONE \"{clean}\" ใน ZONE {zone ?? "-"} ของ Master Data › Model Line";
        return null;
    }

    /// <summary>"ZONE/POINT NAME" is a Master.ZonePoints row (true when the Model Line tables are missing)</summary>
    public static bool MapPointExists(string mapPoint)
    {
        if (!DbSchema.HasZoneModel) return true;
        int i = mapPoint.IndexOf('/');
        if (i <= 0 || i == mapPoint.Length - 1) return false;
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.ZonePoints p JOIN Master.ProductionZones z ON z.ZoneID = p.ZoneID WHERE z.ZoneCode = @zone AND p.PointName = @name", new { zone = mapPoint[..i], name = mapPoint[(i + 1)..] }) > 0;
    }

    /// <summary>pure (script 198): Thai error for the first step whose SubZone / MapPoint is not allowed · SubZone needs a zone step (not STORE / FINAL) · null = all ok</summary>
    public static string CleanFlowPlaces(IReadOnlyList<KStep> steps, Func<string, string, bool> subOk, Func<string, bool> pointOk)
    {
        for (int i = 0; i < steps.Count; i++)
        {
            var s = steps[i];
            if (s.SubZone != null && (ZoneService.IsStoreStep(s.Zone) || !subOk(s.Zone, s.SubZone))) return $"จุดที่ {i + 1}: ไม่พบ SUB ZONE \"{s.SubZone}\" ใน ZONE {s.Zone} ของ Master Data › Model Line";
            if (s.MapPoint != null && !pointOk(s.MapPoint)) return $"จุดที่ {i + 1}: ไม่พบตำแหน่ง \"{s.MapPoint}\" ใน Master Data › Model Line";
        }
        return null;
    }

    // PART = PART A (finished goods) or PART B of Part Information · stored in Kanbans.PartA
    private const string PartSql = "COALESCE(NULLIF(LTRIM(RTRIM(p.PartA)), ''), NULLIF(LTRIM(RTRIM(p.PartB)), ''))";

    /// <summary>Part Information (Nexus.Parts with PART A or PART B) for Kanban Management: pick by PART / PART NO / Product Name · customer filter · PACKING = PackSize</summary>
    public object Parts()
    {
        using var c = Conn();
        return c.Query($@"SELECT p.PartID AS id, {PartSql} AS partA, CASE WHEN ISNULL(LTRIM(RTRIM(p.PartA)), '') <> '' THEN 'A' ELSE 'B' END AS kind,
                                ISNULL(LTRIM(RTRIM(p.PartNumber)), '') AS partNo, ISNULL(LTRIM(RTRIM(p.Description)), '') AS name,
                                ISNULL(LTRIM(RTRIM(p.Customer)), '') AS customer, CAST(CASE WHEN p.PackSize > 0 THEN p.PackSize ELSE 0 END AS INT) AS packing
                         FROM Nexus.Parts p WITH (NOLOCK)
                         WHERE p.IsActive = 1 AND {PartSql} IS NOT NULL
                         ORDER BY 2").ToList();
    }

    // WITHDRAWAL: any active part (MAT / COMPONENT have only PartCode) -> PartA ?? PartB ?? PartCode, "-" = empty
    private static string PartCode(bool any) => any ? $"COALESCE({PartSql}, NULLIF(NULLIF(LTRIM(RTRIM(p.PartCode)), ''), '-'))" : PartSql;

    public sealed record PartPick(string PartA, string PartNo, string Name, string Customer, int PackSize);

    /// <summary>the part picked in Kanban Management (null = not found / inactive / no PART A or B)</summary>
    public PartPick Part(int id, bool anyPart = false)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<PartPick>(
            $@"SELECT {PartCode(anyPart)} AS PartA, NULLIF(LTRIM(RTRIM(p.PartNumber)), '') AS PartNo, LTRIM(RTRIM(p.Description)) AS Name, NULLIF(LTRIM(RTRIM(p.Customer)), '') AS Customer,
                      CAST(CASE WHEN p.PackSize > 0 THEN p.PackSize ELSE 0 END AS INT) AS PackSize
               FROM Nexus.Parts p WHERE p.PartID = @id AND p.IsActive = 1 AND {PartCode(anyPart)} IS NOT NULL", new { id });
    }

    // ---------------------------------------------------------------- card formulas (script 75)
    public List<KFormula> Formulas()
    {
        using var c = Conn();
        return c.Query<KFormula>(@"SELECT f.FormulaID AS Id, f.FormulaName AS Name, f.RoundMode, f.AllowancePct, f.IsDefault,
                                          (SELECT COUNT(1) FROM Kanban.Kanbans k WHERE k.FormulaID = f.FormulaID OR (k.FormulaID IS NULL AND f.IsDefault = 1)) AS Used,
                                          f.UpdatedBy, f.UpdatedDate
                                   FROM Kanban.Formulas f ORDER BY f.IsDefault DESC, f.FormulaName").ToList();
    }

    /// <summary>formula of a Kanban (null / missing id = default · no default row = ROUND UP)</summary>
    public KFormula Formula(int? id)
    {
        var all = Formulas();
        return all.FirstOrDefault(f => f.Id == id) ?? all.FirstOrDefault(f => f.IsDefault) ?? KFormula.Fallback;
    }

    public int SaveFormula(int id, string name, string round, decimal pct, string uid)
    {
        using var c = Conn();
        var p = new { id, name, round, pct, uid };
        if (id == 0)
            return c.QuerySingle<int>(@"INSERT INTO Kanban.Formulas (FormulaName, RoundMode, AllowancePct, CreatedBy, UpdatedBy)
                                        OUTPUT INSERTED.FormulaID VALUES (@name, @round, @pct, @uid, @uid)", p);
        c.Execute("UPDATE Kanban.Formulas SET FormulaName = @name, RoundMode = @round, AllowancePct = @pct, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE FormulaID = @id", p);
        return id;
    }

    public bool FormulaNameExists(string name, int exceptId)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.Formulas WHERE FormulaName = @name AND FormulaID <> @exceptId", new { name, exceptId }) > 0;
    }

    public void DeleteFormula(int id)
    {
        using var c = Conn();
        c.Execute("DELETE FROM Kanban.Formulas WHERE FormulaID = @id AND IsDefault = 0 AND NOT EXISTS (SELECT 1 FROM Kanban.Kanbans WHERE FormulaID = @id)", new { id });
    }

    public bool CodeExists(string code, int exceptId)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.Kanbans WHERE KanbanCode = @code AND KanbanID <> @exceptId", new { code, exceptId }) > 0;
    }

    /// <summary>new Kanban (id 0) with a blank Code = generated inside the insert transaction (r.Code is filled in) · edit never changes the code</summary>
    public int Save(int id, KanbanRow r, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        if (id == 0 && string.IsNullOrEmpty(r.Code))
        {
            var (code, msg) = BuildCode(c, tx, r.KanbanType, r.Zone, r.Customer, r.MachineCode);
            if (code == null) throw new InvalidOperationException(msg);
            r.Code = code;
        }
        var p = new { id, r.Code, r.Name, r.PartId, r.PartA, r.PartNo, r.Customer, r.PerBox, r.OrderQty, r.Zone, r.Note, r.FormulaId, r.KanbanType, r.WithdrawKind, r.QtyMode, r.StdQty, r.MachineType, r.MachineCode, r.SubZone, uid };
        bool tf = DbSchema.HasKanbanTypeFields, sz = DbSchema.HasKanbanSubZone;
        bool kt = DbSchema.HasKanbanType;
        if (id == 0)
        {
            int nid = c.QuerySingle<int>(@"INSERT INTO Kanban.Kanbans (KanbanCode, KanbanName, PartID, PartA, PartNo, CustomerCode, PerBox, OrderQty, Zone, Note, FormulaID, " + (kt ? "KanbanType, " : "") + (tf ? "WithdrawKind, QtyMode, StdQty, MachineType, MachineCode, " : "") + (sz ? "SubZone, " : "") + @"CreatedBy, UpdatedBy)
                                        OUTPUT INSERTED.KanbanID VALUES (@Code, @Name, @PartId, @PartA, @PartNo, @Customer, @PerBox, @OrderQty, @Zone, @Note, @FormulaId, " + (kt ? "@KanbanType, " : "") + (tf ? "@WithdrawKind, @QtyMode, @StdQty, @MachineType, @MachineCode, " : "") + (sz ? "@SubZone, " : "") + "@uid, @uid)", p, tx);
            tx.Commit();
            return nid;
        }
        c.Execute(@"UPDATE Kanban.Kanbans SET KanbanName = @Name, PartID = @PartId, PartA = @PartA, PartNo = @PartNo, CustomerCode = @Customer, PerBox = @PerBox, OrderQty = @OrderQty,
                           Zone = @Zone, Note = @Note, FormulaID = @FormulaId, " + (kt ? "KanbanType = @KanbanType, " : "") + (tf ? "WithdrawKind = @WithdrawKind, QtyMode = @QtyMode, StdQty = @StdQty, MachineType = @MachineType, MachineCode = @MachineCode, " : "") + (sz ? "SubZone = @SubZone, " : "") + "UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE KanbanID = @id", p, tx);
        tx.Commit();
        return id;
    }

    public void Delete(int id)
    {
        using var c = Conn();
        c.Execute("DELETE FROM Kanban.Kanbans WHERE KanbanID = @id", new { id });   // FlowSteps / Rules cascade
    }

    public void SetFlow(int id, List<KStep> steps, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        c.Execute("DELETE FROM Kanban.FlowSteps WHERE KanbanID = @id", new { id }, tx);
        c.Execute(DbSchema.HasFlowSubZone ? "INSERT INTO Kanban.FlowSteps (KanbanID, Seq, Zone, Point, SubZone, MapPoint) VALUES (@id, @seq, @Zone, @Point, @SubZone, @MapPoint)"
                                          : "INSERT INTO Kanban.FlowSteps (KanbanID, Seq, Zone, Point) VALUES (@id, @seq, @Zone, @Point)",
                  steps.Select((s, i) => new { id, seq = i + 1, s.Zone, s.Point, s.SubZone, s.MapPoint }), tx);
        if (DbSchema.HasFlowStepKanbans)
        {
            c.Execute("DELETE FROM Kanban.FlowStepKanbans WHERE KanbanID = @id", new { id }, tx);
            c.Execute("INSERT INTO Kanban.FlowStepKanbans (KanbanID, Seq, SubKanbanID, CreatedBy) VALUES (@id, @seq, @sub, @uid)",
                      steps.SelectMany((s, i) => (s.Subs ?? new()).Select(sub => new { id, seq = i + 1, sub, uid })), tx);
        }
        c.Execute("UPDATE Kanban.Kanbans SET UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE KanbanID = @id", new { id, uid }, tx);
        tx.Commit();
    }

    // ---------------------------------------------------------------- accumulated qty (locked per Kanban)
    private static int Lock(SqlConnection c, IDbTransaction tx, int id) =>
        c.ExecuteScalar<int?>($"SELECT {AccSql} FROM Kanban.Kanbans k WITH (UPDLOCK, HOLDLOCK) WHERE k.KanbanID = @id", new { id }, tx)
        ?? throw new InvalidOperationException("ไม่พบ Kanban นี้ (อาจถูกลบไปแล้ว)");

    /// <summary>AUTO receive: while accumulated >= target, move one target into WAITING. Returns pieces received.</summary>
    private static int AutoReceive(SqlConnection c, IDbTransaction tx, int id, string uid)
    {
        var rule = c.QueryFirstOrDefault<(int Target, bool Auto)>("SELECT TargetQty, AutoReceive FROM Kanban.Rules WHERE KanbanID = @id", new { id }, tx);
        if (!rule.Auto || rule.Target <= 0) return 0;
        int acc = Lock(c, tx, id), got = 0;
        for (int i = 0; i < 100 && acc >= rule.Target; i++, acc -= rule.Target, got += rule.Target)
            c.Execute("INSERT INTO Kanban.Receipts (KanbanID, Qty, IsAuto, ReceivedBy) VALUES (@id, @q, 1, @uid)", new { id, q = rule.Target, uid }, tx);
        return got;
    }

    public int SetRule(int id, int target, bool auto, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        Lock(c, tx, id);
        c.Execute(@"MERGE Kanban.Rules AS t USING (SELECT @id AS KanbanID) s ON t.KanbanID = s.KanbanID
                    WHEN MATCHED THEN UPDATE SET TargetQty = @target, AutoReceive = @auto, UpdatedBy = @uid, UpdatedDate = GETDATE()
                    WHEN NOT MATCHED THEN INSERT (KanbanID, TargetQty, AutoReceive, UpdatedBy) VALUES (@id, @target, @auto, @uid);", new { id, target, auto, uid }, tx);
        int got = AutoReceive(c, tx, id, uid);
        tx.Commit();
        return got;
    }

    /// <summary>manual ADD (scanTxId null) or a STORE-FG OUT scan (KanbanAccumService) · returns pieces AUTO-received, -1 = this scan was already added (or the Kanban is SETUP)</summary>
    public int AddScan(int id, int qty, string refNo, string uid, int? scanTxId = null)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        Lock(c, tx, id);
        if (scanTxId == null)
            c.Execute("INSERT INTO Kanban.Scans (KanbanID, Qty, RefNo, CreatedBy) VALUES (@id, @qty, @refNo, @uid)", new { id, qty, refNo, uid }, tx);
        else if (c.Execute(@"INSERT INTO Kanban.Scans (KanbanID, Qty, RefNo, CreatedBy, Source, ScanTransactionID) SELECT @id, @qty, @refNo, @uid, 'SCAN', @scanTxId
                             WHERE NOT EXISTS (SELECT 1 FROM Kanban.Scans WHERE ScanTransactionID = @scanTxId AND KanbanID = @id)"
                             // script 135: a SETUP Kanban (สั่ง Setup เครื่องจักร) makes no finished goods -> STORE-FG scans never add to it
                             + (DbSchema.HasKanbanType ? " AND NOT EXISTS (SELECT 1 FROM Kanban.Kanbans WHERE KanbanID = @id AND KanbanType = N'SETUP')" : ""),
                             new { id, qty, refNo, uid, scanTxId }, tx) == 0)
            return -1;   // already added / SETUP · tx disposed = rolled back (nothing written)
        int got = AutoReceive(c, tx, id, uid);
        tx.Commit();
        return got;
    }

    /// <summary>CLEAR (script 129): a marker row holding the current total -> shown total restarts at 0 · history rows stay · returns pieces cleared</summary>
    public int Clear(int id, string uid)
    {
        if (!KanbanAccumService.Ready) throw new InvalidOperationException("ฐานข้อมูลยังไม่มีตาราง CLEAR กรุณารันสคริปต์ database/nexus/129_Kanban_Fg_Accum.sql ก่อน");
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        int acc = Lock(c, tx, id);
        if (acc != 0) c.Execute("INSERT INTO Kanban.AccClears (KanbanID, Qty, ClearedBy) VALUES (@id, @acc, @uid)", new { id, acc, uid }, tx);
        tx.Commit();
        return acc;
    }

    public (int KanbanId, int Qty, string Ref) DeleteScan(int scanId)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var s = c.QueryFirstOrDefault<(int KanbanId, int Qty, string Ref)>("SELECT KanbanID, Qty, RefNo FROM Kanban.Scans WHERE ScanID = @scanId", new { scanId }, tx);
        if (s.KanbanId == 0) throw new InvalidOperationException("ไม่พบประวัตินี้ (อาจถูกลบไปแล้ว)");
        if (Lock(c, tx, s.KanbanId) < s.Qty) throw new InvalidOperationException("ลบไม่ได้: ยอดนี้ถูกรับไปรอสั่งผลิตแล้ว");
        c.Execute("DELETE FROM Kanban.Scans WHERE ScanID = @scanId", new { scanId }, tx);
        tx.Commit();
        return s;
    }

    public void Receive(int id, int qty, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        int acc = Lock(c, tx, id);
        if (qty <= 0 || acc < qty) throw new InvalidOperationException($"ยอดสะสมไม่พอ (มี {acc:N0} ชิ้น)");
        c.Execute("INSERT INTO Kanban.Receipts (KanbanID, Qty, ReceivedBy) VALUES (@id, @qty, @uid)", new { id, qty, uid }, tx);
        tx.Commit();
    }

    public (string Code, int Qty) ReturnReceipt(int receiptId)
    {
        using var c = Conn();
        var r = c.QueryFirstOrDefault<(string Code, int Qty, string Status)>(
            "SELECT k.KanbanCode, r.Qty, r.Status FROM Kanban.Receipts r JOIN Kanban.Kanbans k ON k.KanbanID = r.KanbanID WHERE r.ReceiptID = @receiptId", new { receiptId });
        if (r.Code == null) throw new InvalidOperationException("ไม่พบยอดนี้ (อาจถูกคืนไปแล้ว)");
        if (c.Execute("DELETE FROM Kanban.Receipts WHERE ReceiptID = @receiptId AND Status = 'WAITING'", new { receiptId }) == 0)
            throw new InvalidOperationException("คืนยอดไม่ได้: ยอดนี้สั่งผลิตแล้ว");
        return (r.Code, r.Qty);
    }

    public int AddOrder(int kanbanId, int qty, int perBox, int cards, string mode, DateTime? planned, List<KStep> steps, int? receiptId, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        int id = AddOrder(c, tx, kanbanId, qty, perBox, cards, mode, planned, steps, receiptId, uid);
        tx.Commit();
        return id;
    }

    /// <summary>same as above inside the caller's open connection / transaction (PRODUCTION ORDER release) · the caller commits</summary>
    public static int AddOrder(SqlConnection c, IDbTransaction tx, int kanbanId, int qty, int perBox, int cards, string mode, DateTime? planned, List<KStep> steps, int? receiptId, string uid)
    {
        Lock(c, tx, kanbanId);
        if (receiptId != null)
        {
            var r = c.QueryFirstOrDefault<(int KanbanId, int Qty, string Status)>("SELECT KanbanID, Qty, Status FROM Kanban.Receipts WITH (UPDLOCK) WHERE ReceiptID = @receiptId", new { receiptId }, tx);
            if (r.KanbanId != kanbanId || r.Status != "WAITING" || r.Qty != qty) throw new InvalidOperationException("ยอดนี้ถูกสั่งผลิตไปแล้ว หรือมีการเปลี่ยนแปลง กรุณาโหลดใหม่");
        }
        int id = c.QuerySingle<int>(@"INSERT INTO Kanban.Orders (KanbanID, Qty, PerBox, Cards, FlowMode, PlannedStart, CreatedBy)
                                      OUTPUT INSERTED.OrderID VALUES (@kanbanId, @qty, @perBox, @cards, @mode, @planned, @uid)",
                                      new { kanbanId, qty, perBox, cards, mode, planned, uid }, tx);
        c.Execute("INSERT INTO Kanban.OrderSteps (OrderID, Seq, Zone, Point) VALUES (@id, @seq, @Zone, @Point)", steps.Select((s, i) => new { id, seq = i + 1, s.Zone, s.Point }), tx);
        // cards 1..N in one statement (no row-by-row loop)
        c.Execute(@"INSERT INTO Kanban.Cards (OrderID, Seq)
                    SELECT @id, n FROM (SELECT TOP (@cards) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects a CROSS JOIN sys.all_objects b) x", new { id, cards }, tx);
        if (receiptId != null) c.Execute("UPDATE Kanban.Receipts SET Status = 'ORDERED', OrderID = @id WHERE ReceiptID = @receiptId", new { id, receiptId }, tx);
        return id;
    }

    /// <summary>this Kanban order was made by a PRODUCTION ORDER release (script 139)</summary>
    public bool IsProdOrderLinked(int kanbanOrderId)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM ProductionPlan.ProdOrderKanbans WHERE KanbanOrderID = @kanbanOrderId", new { kanbanOrderId }) > 0;
    }

    /// <summary>delete an order that has not started (all cards QUEUE) · a received qty goes back to WAITING</summary>
    public void DeleteOrder(int id)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        if (c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.Cards WITH (UPDLOCK) WHERE OrderID = @id AND Status <> 'QUEUE'", new { id }, tx) > 0)
            throw new InvalidOperationException("ลบไม่ได้: ใบสั่งนี้เริ่มผลิตแล้ว");
        c.Execute("UPDATE Kanban.Receipts SET Status = 'WAITING', OrderID = NULL WHERE OrderID = @id", new { id }, tx);
        c.Execute("DELETE FROM Kanban.Orders WHERE OrderID = @id", new { id }, tx);   // steps / cards cascade
        tx.Commit();
    }
}
