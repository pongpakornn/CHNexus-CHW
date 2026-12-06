using System.Data;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// PRODUCTION PLAN › PRODUCTION ORDER (script 139, PLAN-1209)
//   PLANNED -> RELEASE (one transaction: hidden Kanban masters + Kanban orders / cards made from the BOM ROUTING) -> RELEASED -> DONE · CANCELLED (no hard delete)
//   PI = production card (BOM{id}-PI, flow = routing stations) · PW = withdrawal card per WITHDRAWAL step (BOM{id}-PW{seq}, 1 box)

/// <summary>pure rules (unit tested, no DB)</summary>
public static class ProdOrderRules
{
    public const int MaxQty = 100_000_000, MaxPerBox = 1_000_000;
    public const string StoreFg = "STORE-FG";

    /// <summary>PO + yyMMdd + - + 3-digit sequence of that plan date</summary>
    public static string OrderNo(DateTime d, int seq) => $"PO{d:yyMMdd}-{seq:D3}";

    /// <summary>next sequence of a plan date from the order numbers already used that day</summary>
    public static int NextSeq(IEnumerable<string> existing, DateTime d)
    {
        var m = new Regex("^PO" + d.ToString("yyMMdd") + @"-(\d+)$");
        int max = 0;
        foreach (var no in existing ?? Enumerable.Empty<string>()) if (m.Match(no ?? "") is { Success: true } x && int.TryParse(x.Groups[1].Value, out int n) && n > max) max = n;
        return max + 1;
    }

    /// <summary>routing step as the flow builder sees it (station already resolved to codes)</summary>
    public sealed record RStep(int Seq, string Zone, string Station, string NextZone, string StationFinal);

    /// <summary>production flow stored like Set Flow does: (ZoneCode, StationCode) per step, [(NextZone, ALL)] when the last station hands over, then FINAL.
    /// FINAL = the BOM FINAL / FG store, else the last station's own FINAL. A FG-type store ends in (STORE, STORE-FG).</summary>
    public static List<KStep> BuildFlow(IEnumerable<RStep> pi, string bomFinalCode, string bomFinalType)
    {
        var steps = pi.OrderBy(s => s.Seq).ToList();
        var flow = new List<KStep>();
        if (steps.Count == 0) return flow;
        foreach (var s in steps) { var k = new KStep(s.Zone, s.Station); if (flow.Count == 0 || flow[^1] != k) flow.Add(k); }
        var last = steps[^1];
        if (!string.IsNullOrEmpty(last.NextZone) && last.NextZone != last.Zone) flow.Add(new KStep(last.NextZone, "ALL"));
        if (!string.IsNullOrEmpty(bomFinalCode))
            flow.Add(string.Equals(bomFinalType, "FG", StringComparison.OrdinalIgnoreCase) ? new KStep(ZoneService.StepStore, StoreFg) : new KStep(ZoneService.StepFinal, bomFinalCode));
        else if (!string.IsNullOrEmpty(last.StationFinal)) flow.Add(new KStep(ZoneService.StepFinal, last.StationFinal));
        return flow;
    }

    /// <summary>quantity of one withdrawal card · MAT = coil weight KG rounded up · others CUSTOM = step qty rounded up, else pack size · null = cannot be worked out</summary>
    public static int? WithdrawQty(string kind, string qtyMode, decimal? stepQty, decimal packSize, decimal? coilKg)
    {
        decimal? q = kind == "MAT" ? coilKg
            : string.Equals(qtyMode, "CUSTOM", StringComparison.OrdinalIgnoreCase) ? stepQty
            : packSize;
        if (q is null or <= 0 or > MaxQty) return null;
        return (int)Math.Ceiling(q.Value);
    }
}

public sealed class ProdOrderService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    public static bool Ready() => DbSchema.HasBomPlan;
    private static string Cut(string s, int max) { s = (s ?? "").Trim(); return s.Length > max ? s[..max] : s; }

    public sealed record OrderIn(int BomId, string MachineCode, DateTime PlanDate, string Shift, int Qty, int PerBox, string Remark);
    public sealed record Released(string OrderNo, int Cards, int PiCards, int PwCards, List<object> Kanbans);

    private const string PartSql = "COALESCE(NULLIF(LTRIM(RTRIM(p.PartA)), ''), NULLIF(LTRIM(RTRIM(p.PartB)), ''))";

    // ---------------------------------------------------------------- pure validation (unit tested)
    public static string CleanOrder(OrderIn o, out OrderIn clean)
    {
        clean = null;
        if (o == null || o.BomId <= 0) return "กรุณาเลือก PART ที่มี BOM";
        if (o.Qty is < 1 or > ProdOrderRules.MaxQty) return "กรุณากรอกจำนวนสั่งผลิต (จำนวนเต็มมากกว่า 0)";
        if (o.PerBox is < 1 or > ProdOrderRules.MaxPerBox) return "PER BOX ต้องเป็นจำนวนเต็มมากกว่า 0";
        string shift = string.IsNullOrWhiteSpace(o.Shift) ? null : o.Shift.Trim().ToUpperInvariant();
        if (shift != null && shift is not ("DAY" or "NIGHT")) return "SHIFT ต้องเป็น DAY หรือ NIGHT";
        var remark = Regex.Replace((o.Remark ?? "").Trim(), @"\s+", " ");
        if (remark.Length > 300) return "REMARK ยาวเกิน 300 ตัวอักษร";
        var mc = string.IsNullOrWhiteSpace(o.MachineCode) ? null : o.MachineCode.Trim().ToUpperInvariant();
        if (mc != null && mc.Length > 50) return "MACHINE ยาวเกิน 50 ตัวอักษร";
        if (o.PlanDate.Year < 2020 || o.PlanDate.Year > 2100) return "วันที่ไม่ถูกต้อง";
        clean = o with { MachineCode = mc, Shift = shift, Remark = remark.Length == 0 ? null : remark, PlanDate = o.PlanDate.Date };
        return null;
    }

    // ---------------------------------------------------------------- list / pickers
    public List<dynamic> List(DateTime? from, DateTime? to, string machine, int? id = null)
    {
        using var c = Conn();
        return c.Query($@"SELECT TOP 1000 o.OrderID AS id, o.OrderNo AS orderNo, o.BomID AS bomId, o.PartID AS partId, ISNULL({PartSql}, N'') AS partA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS partNo,
                                 ISNULL(LTRIM(RTRIM(p.Description)), N'') AS partName, ISNULL(NULLIF(b.Customer, N''), ISNULL(LTRIM(RTRIM(p.Customer)), N'')) AS customer,
                                 o.MachineCode AS machineCode, CONVERT(VARCHAR(10), o.PlanDate, 23) AS planDate, o.Shift AS shift, o.Qty AS qty, o.PerBox AS perBox, o.Status AS status, o.Remark AS remark,
                                 ISNULL(cu.FullName, o.CreatedBy) AS createdBy, o.CreatedAt AS createdAt, ISNULL(ru.FullName, o.ReleasedBy) AS releasedBy, o.ReleasedAt AS releasedAt,
                                 ISNULL(k.PiCards, 0) AS piCards, ISNULL(k.PwCards, 0) AS pwCards, ISNULL(k.Running, 0) AS running, ISNULL(k.Done, 0) AS done
                          FROM ProductionPlan.ProdOrders o
                          JOIN Nexus.Parts p ON p.PartID = o.PartID
                          JOIN Bom.Products b ON b.BomID = o.BomID
                          LEFT JOIN Nexus.Users cu ON cu.UserID = o.CreatedBy
                          LEFT JOIN Nexus.Users ru ON ru.UserID = o.ReleasedBy
                          OUTER APPLY (SELECT SUM(CASE WHEN x.Kind = 'PI' THEN ko.Cards ELSE 0 END) AS PiCards, SUM(CASE WHEN x.Kind = 'PW' THEN ko.Cards ELSE 0 END) AS PwCards,
                                              (SELECT COUNT(1) FROM Kanban.Cards cd JOIN ProductionPlan.ProdOrderKanbans y ON y.KanbanOrderID = cd.OrderID WHERE y.OrderID = o.OrderID AND cd.Status = 'RUNNING') AS Running,
                                              (SELECT COUNT(1) FROM Kanban.Cards cd JOIN ProductionPlan.ProdOrderKanbans y ON y.KanbanOrderID = cd.OrderID WHERE y.OrderID = o.OrderID AND cd.Status = 'DONE') AS Done
                                       FROM ProductionPlan.ProdOrderKanbans x JOIN Kanban.Orders ko ON ko.OrderID = x.KanbanOrderID WHERE x.OrderID = o.OrderID) k
                          WHERE (@id IS NOT NULL OR (o.PlanDate >= @from AND o.PlanDate <= @to)) AND (@id IS NULL OR o.OrderID = @id) AND (@machine IS NULL OR o.MachineCode = @machine)
                          ORDER BY o.PlanDate, o.MachineCode, o.OrderNo", new { from = from?.Date, to = to?.Date, id, machine = string.IsNullOrWhiteSpace(machine) ? null : machine.Trim() }).ToList();
    }

    public dynamic One(int id) => List(null, null, null, id).FirstOrDefault();

    /// <summary>parts that have a BOM with steps (word-split AND search) · machineCode = machine of the first production step</summary>
    public List<dynamic> Parts(string q)
    {
        var words = BomService.Words(q);
        var prm = new DynamicParameters();
        var and = new List<string>();
        for (int i = 0; i < words.Count; i++)
        {
            prm.Add("w" + i, "%" + PartSuggest.Like(words[i]) + "%");
            and.Add($"(p.PartA LIKE @w{i} OR p.PartB LIKE @w{i} OR p.PartNumber LIKE @w{i} OR p.Description LIKE @w{i} OR p.Customer LIKE @w{i} OR b.Customer LIKE @w{i})");
        }
        prm.Add("p0", PartSuggest.Like(words.FirstOrDefault() ?? "") + "%");
        using var c = Conn();
        // no search = full list (order modal filters locally); BOMs are a few hundred at most
        return c.Query($@"SELECT TOP ({(words.Count == 0 ? 2000 : 30)}) b.BomID AS bomId, b.PartID AS partId, ISNULL({PartSql}, N'') AS partA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS partNo, ISNULL(LTRIM(RTRIM(p.Description)), N'') AS name,
                                 ISNULL(NULLIF(b.Customer, N''), ISNULL(LTRIM(RTRIM(p.Customer)), N'')) AS customer, CAST(ISNULL(p.PackSize, 0) AS INT) AS packSize,
                                 CAST(ISNULL(b.PerBox, ISNULL(p.PackSize, 0)) AS INT) AS perBox,
                                 (SELECT TOP 1 s.Machine FROM Bom.Steps s WHERE s.BomID = b.BomID AND s.KanbanType IN (N'PRODUCTION', N'SETUP') AND s.Machine IS NOT NULL ORDER BY s.SeqNo, s.StepID) AS machineCode
                          FROM Bom.Products b JOIN Nexus.Parts p ON p.PartID = b.PartID
                          WHERE b.IsActive = 1 AND EXISTS (SELECT 1 FROM Bom.Steps s WHERE s.BomID = b.BomID) {(and.Count > 0 ? "AND " + string.Join(" AND ", and) : "")}
                          ORDER BY CASE WHEN {PartSql} LIKE @p0 THEN 0 ELSE 1 END, {PartSql}", prm).ToList();
    }

    /// <summary>card counts for the confirm dialog: PI by the default KFormula, PW = 1 card per withdrawal step</summary>
    public object PreviewCards(int bomId, int qty, int perBox)
    {
        using var c = Conn();
        int pw = c.ExecuteScalar<int>("SELECT COUNT(1) FROM Bom.Steps WHERE BomID = @bomId AND KanbanType = N'WITHDRAWAL'", new { bomId });
        return new { pi = new KanbanService().Formula(null).Cards(qty, perBox), pw };
    }

    public sealed record BomHead(int BomId, int PartId, bool Active, int Steps);
    public BomHead Bom(int bomId)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<BomHead>("SELECT BomID, PartID, IsActive AS Active, (SELECT COUNT(1) FROM Bom.Steps s WHERE s.BomID = b.BomID) AS Steps FROM Bom.Products b WHERE BomID = @bomId", new { bomId });
    }

    public bool MachineExists(string code) { using var c = Conn(); return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Master.Machines WHERE MachineCode = @code", new { code }) > 0; }

    // ---------------------------------------------------------------- add / edit
    public (int Id, string OrderNo) Add(OrderIn o, int partId, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        string prefix = $"PO{o.PlanDate:yyMMdd}-";
        // range lock on the day's numbers so two users never take the same sequence (OrderNo is UNIQUE as a backstop)
        var used = c.Query<string>("SELECT OrderNo FROM ProductionPlan.ProdOrders WITH (UPDLOCK, HOLDLOCK) WHERE OrderNo LIKE @p", new { p = prefix + "%" }, tx).ToList();
        int seq = ProdOrderRules.NextSeq(used, o.PlanDate);
        if (seq > 999) throw new InvalidOperationException("วันนี้มี PRODUCTION ORDER ครบ 999 ใบแล้ว");
        string no = ProdOrderRules.OrderNo(o.PlanDate, seq);
        int id = c.QuerySingle<int>(@"INSERT INTO ProductionPlan.ProdOrders (OrderNo, BomID, PartID, MachineCode, PlanDate, Shift, Qty, PerBox, Remark, CreatedBy)
                                      OUTPUT INSERTED.OrderID VALUES (@no, @BomId, @partId, @MachineCode, @PlanDate, @Shift, @Qty, @PerBox, @Remark, @uid)", new { no, o.BomId, partId, o.MachineCode, o.PlanDate, o.Shift, o.Qty, o.PerBox, o.Remark, uid }, tx);
        tx.Commit();
        return (id, no);
    }

    /// <summary>PLANNED only · status re-checked under UPDLOCK · false = not PLANNED any more</summary>
    public bool Update(int id, OrderIn o, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        if (c.ExecuteScalar<string>("SELECT Status FROM ProductionPlan.ProdOrders WITH (UPDLOCK, HOLDLOCK) WHERE OrderID = @id", new { id }, tx) != "PLANNED") return false;
        c.Execute(@"UPDATE ProductionPlan.ProdOrders SET MachineCode = @MachineCode, PlanDate = @PlanDate, Shift = @Shift, Qty = @Qty, PerBox = @PerBox, Remark = @Remark, UpdatedBy = @uid, UpdatedAt = GETDATE()
                    WHERE OrderID = @id", new { id, o.MachineCode, o.PlanDate, o.Shift, o.Qty, o.PerBox, o.Remark, uid }, tx);
        tx.Commit();
        return true;
    }

    // ---------------------------------------------------------------- release
    private sealed class StepDb
    {
        public int SeqNo { get; set; }
        public string KanbanType { get; set; }
        public string WithdrawKind { get; set; }
        public int? ItemPartId { get; set; }
        public string MotherCoil { get; set; }
        public string CoilNo { get; set; }
        public decimal? Qty { get; set; }
        public string QtyMode { get; set; }
        public int? StationId { get; set; }
        public string Zone { get; set; }
        public string Station { get; set; }
        public string StationStatus { get; set; }
        public string NextZone { get; set; }
        public string StationFinal { get; set; }
        public string ItemCode { get; set; }
        public string ItemA { get; set; }
        public string ItemNo { get; set; }
        public string ItemName { get; set; }
        public string ItemCustomer { get; set; }
        public decimal PackSize { get; set; }
    }

    /// <summary>create / refresh the hidden Kanban master of the BOM (code is the key; a manual Kanban with the same code is never touched) and return its id</summary>
    private static int UpsertMaster(SqlConnection c, IDbTransaction tx, string code, string name, int? partId, string partA, string partNo, string customer, int perBox, int orderQty, string zone,
                                    string type, int bomId, List<KStep> flow, string uid)
    {
        var ex = c.QueryFirstOrDefault<(int Id, int? BomId)>("SELECT KanbanID, BomID FROM Kanban.Kanbans WITH (UPDLOCK, HOLDLOCK) WHERE KanbanCode = @code", new { code }, tx);
        var p = new { code, name = Cut(name, 200), partId, partA = Cut(partA, 50), partNo = Cut(partNo, 100), customer = Cut(customer, 50), perBox, orderQty, zone = Cut(zone, 50), type, bomId, uid };
        int id;
        if (ex.Id == 0)
            id = c.QuerySingle<int>(@"INSERT INTO Kanban.Kanbans (KanbanCode, KanbanName, PartID, PartA, PartNo, CustomerCode, PerBox, OrderQty, Zone, Note, KanbanType, BomID, CreatedBy, UpdatedBy)
                                      OUTPUT INSERTED.KanbanID VALUES (@code, @name, @partId, @partA, @partNo, NULLIF(@customer, N''), @perBox, @orderQty, @zone, N'AUTO FROM BOM', @type, @bomId, @uid, @uid)", p, tx);
        else
        {
            if (ex.BomId != bomId) throw new InvalidOperationException($"มี Kanban รหัส {code} ที่ไม่ได้สร้างจาก BOM นี้อยู่แล้ว กรุณาติดต่อ Admin");
            id = ex.Id;
            c.Execute(@"UPDATE Kanban.Kanbans SET KanbanName = @name, PartID = @partId, PartA = @partA, PartNo = @partNo, CustomerCode = NULLIF(@customer, N''), PerBox = @perBox, OrderQty = @orderQty, Zone = @zone,
                               KanbanType = @type, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE KanbanID = @kid", new { kid = id, p.name, p.partId, p.partA, p.partNo, p.customer, p.perBox, p.orderQty, p.zone, p.type, p.uid }, tx);
        }
        // same storage as KanbanService.SetFlow (Seq from 1, Zone + Point strings)
        c.Execute("DELETE FROM Kanban.FlowSteps WHERE KanbanID = @id", new { id }, tx);
        c.Execute("INSERT INTO Kanban.FlowSteps (KanbanID, Seq, Zone, Point) VALUES (@id, @seq, @Zone, @Point)", flow.Select((s, i) => new { id, seq = i + 1, s.Zone, s.Point }), tx);
        return id;
    }

    /// <summary>release one PLANNED order · throws InvalidOperationException with a Thai message when it cannot be released (nothing is saved)</summary>
    public Released Release(int id, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var o0 = c.QueryFirstOrDefault<(string OrderNo, int BomId, int PartId, DateTime PlanDate, string Shift, int Qty, int PerBox, string Status)>(
            "SELECT OrderNo, BomID, PartID, PlanDate, Shift, Qty, PerBox, Status FROM ProductionPlan.ProdOrders WITH (UPDLOCK, HOLDLOCK) WHERE OrderID = @id", new { id }, tx);
        if (o0.OrderNo == null) throw new InvalidOperationException("ไม่พบ PRODUCTION ORDER นี้");
        var o = o0;
        if (o.Status != "PLANNED") throw new InvalidOperationException($"ปล่อยไม่ได้: ORDER นี้เป็น {o.Status} แล้ว");
        var head = c.QueryFirstOrDefault<(string Customer, string PartA, string PartNo, string PartName, string PartCustomer, int? FinalId)>(
            $@"SELECT b.Customer, ISNULL({PartSql}, N'') AS PartA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS PartNo, ISNULL(LTRIM(RTRIM(p.Description)), N'') AS PartName, ISNULL(LTRIM(RTRIM(p.Customer)), N'') AS PartCustomer, b.FinalID
               FROM Bom.Products b JOIN Nexus.Parts p ON p.PartID = b.PartID WHERE b.BomID = @bom", new { bom = o.BomId }, tx);
        if (head.PartName == null) throw new InvalidOperationException("ไม่พบ BOM ของ ORDER นี้");
        var steps = c.Query<StepDb>($@"SELECT s.SeqNo, s.KanbanType, s.WithdrawKind, s.ItemPartID AS ItemPartId, s.MotherCoil, s.CoilNo, s.Qty, s.QtyMode, s.StationID AS StationId,
                                             z.ZoneCode AS Zone, w.StationCode AS Station, w.Status AS StationStatus, nz.ZoneCode AS NextZone,
                                             {(DbSchema.HasStationStores ? "(SELECT x.StoreCode FROM Master.LineSideStores x WHERE x.StoreID = w.FinalID)" : "CAST(NULL AS NVARCHAR(50))")} AS StationFinal,
                                             ip.PartCode AS ItemCode, ip.PartA AS ItemA, ip.PartNumber AS ItemNo, ip.Description AS ItemName, ip.Customer AS ItemCustomer, CAST(ISNULL(ip.PackSize, 0) AS DECIMAL(18,3)) AS PackSize
                                      FROM Bom.Steps s
                                      LEFT JOIN Master.Workstations w ON w.StationID = s.StationID
                                      LEFT JOIN Master.ProductionZones z ON z.ZoneID = w.ZoneID
                                      LEFT JOIN Master.ProductionZones nz ON nz.ZoneID = w.NextZoneID
                                      LEFT JOIN Nexus.Parts ip ON ip.PartID = s.ItemPartID
                                      WHERE s.BomID = @bom ORDER BY s.SeqNo, s.StepID", new { bom = o.BomId }, tx).ToList();
        if (!steps.Any(s => s.Station != null)) throw new InvalidOperationException("ปล่อยไม่ได้: ROUTING ของ BOM นี้ยังไม่ได้กำหนด ZONE / STATION อย่างน้อย 1 ขั้นตอน");

        // --- PI flow
        var pi = steps.Where(s => s.KanbanType is "PRODUCTION" or "SETUP" && s.Station != null).ToList();
        if (pi.Count == 0) throw new InvalidOperationException("ปล่อยไม่ได้: ไม่มีขั้นตอน PRODUCTION / SETUP ที่กำหนดสถานีงานใน ROUTING");
        var inactive = pi.FirstOrDefault(s => s.StationStatus != "ACTIVE");
        if (inactive != null) throw new InvalidOperationException($"ปล่อยไม่ได้: สถานีงาน {inactive.Station} (ขั้นตอนที่ {inactive.SeqNo}) ปิดใช้งานอยู่");
        string finalCode = null, finalType = null;
        if (head.FinalId != null)
        {
            var f = c.QueryFirstOrDefault<(string Code, string Type)>("SELECT StoreCode, StoreType FROM Master.LineSideStores WHERE StoreID = @fid AND Status = 'ACTIVE'", new { fid = head.FinalId }, tx);
            if (f.Code == null) throw new InvalidOperationException("ปล่อยไม่ได้: FINAL ของ BOM นี้ถูกลบหรือปิดใช้งานแล้ว");
            (finalCode, finalType) = f;
        }
        var flow = ProdOrderRules.BuildFlow(pi.Select(s => new ProdOrderRules.RStep(s.SeqNo, s.Zone, s.Station, s.NextZone, s.StationFinal)), finalCode, finalType);
        if (flow.Count > 20) throw new InvalidOperationException("ปล่อยไม่ได้: FLOW ยาวเกิน 20 จุด (ตรวจ ROUTING / NEXT ZONE)");
        var fin = flow[^1];
        if (fin.Zone == ZoneService.StepFinal && !ZoneService.StoreStepOk(ZoneService.StepFinal, fin.Point))
            throw new InvalidOperationException($"ปล่อยไม่ได้: FINAL \"{fin.Point}\" ไม่พร้อมใช้งาน (ตรวจที่ Zone & Workstation Information)");

        string cust = string.IsNullOrWhiteSpace(head.Customer) ? head.PartCustomer : head.Customer;
        var kanbans = new List<object>();
        int piCards = 0, pwCards = 0;
        var links = new List<(int KOrder, int Seq, string Kind)>();
        var kc = new KanbanService();
        DateTime? planned = o.PlanDate.Date.AddHours(o.Shift == "NIGHT" ? 20 : o.Shift == "DAY" ? 8 : 0);

        var formula = kc.Formula(null);   // read BEFORE UpsertMaster locks the Kanban row (Formulas() uses its own connection and scans Kanban.Kanbans)
        int piKanban = UpsertMaster(c, tx, $"BOM{o.BomId}-PI", head.PartName, o.PartId, head.PartA, head.PartNo, cust, o.PerBox, o.Qty, flow[0].Zone, "PRODUCTION", o.BomId, flow, uid);
        int cards = formula.Cards(o.Qty, o.PerBox);
        if (cards > KanbanService.MaxCards) throw new InvalidOperationException($"ใบ Kanban เกิน {KanbanService.MaxCards:N0} ใบต่อการสั่งหนึ่งครั้ง ({cards:N0} ใบ) กรุณาแบ่ง ORDER");
        int piOrder = KanbanService.AddOrder(c, tx, piKanban, o.Qty, o.PerBox, cards, "STANDARD", planned, flow, null, uid);
        links.Add((piOrder, pi[0].SeqNo, "PI")); piCards = cards;
        kanbans.Add(new { code = $"BOM{o.BomId}-PI", kind = "PI", seq = pi[0].SeqNo, cards, qty = o.Qty });

        // --- PW: one WITHDRAWAL Kanban + 1 card per withdrawal step
        foreach (var s in steps.Where(s => s.KanbanType == BomService.Withdrawal))
        {
            string where = $"ขั้นตอนที่ {s.SeqNo}";
            if (s.WithdrawKind == null || s.ItemPartId == null) throw new InvalidOperationException($"ปล่อยไม่ได้: {where} ยังไม่ได้เลือกชนิด / รายการที่เบิก");
            // no own station -> the station of the first production step that has one
            var (zone, station, stStatus) = s.Station != null ? (s.Zone, s.Station, s.StationStatus) : (pi[0].Zone, pi[0].Station, pi[0].StationStatus);
            if (station == null) throw new InvalidOperationException($"ปล่อยไม่ได้: {where} ยังไม่ได้กำหนด ZONE / STATION");
            if (stStatus != "ACTIVE") throw new InvalidOperationException($"ปล่อยไม่ได้: สถานีงาน {station} ({where}) ปิดใช้งานอยู่");
            decimal? kg = null;
            if (s.WithdrawKind == "MAT")
            {
                if (s.CoilNo == null && s.MotherCoil == null) throw new InvalidOperationException($"ปล่อยไม่ได้: {where} ยังไม่ได้เลือก MOTHER COIL / COIL NO");
                kg = s.CoilNo != null
                    ? c.ExecuteScalar<decimal?>("SELECT SUM(WeightKG) FROM Nexus.Coils WHERE PartID = @p AND CoilNo = @coil", new { p = s.ItemPartId, coil = s.CoilNo }, tx)
                    : c.ExecuteScalar<decimal?>("SELECT SUM(WeightKG) FROM Nexus.Coils WHERE PartID = @p AND MotherCoil = @m", new { p = s.ItemPartId, m = s.MotherCoil }, tx);
            }
            int qty = ProdOrderRules.WithdrawQty(s.WithdrawKind, s.QtyMode, s.Qty, s.PackSize, kg)
                      ?? throw new InvalidOperationException($"ปล่อยไม่ได้: {where} หาจำนวนที่เบิกไม่ได้ (" + (s.WithdrawKind == "MAT" ? "ไม่พบน้ำหนัก COIL" : s.QtyMode == "CUSTOM" ? "QTY ไม่ถูกต้อง" : "ยังไม่ได้ตั้ง PACK SIZE ของรายการ") + ")");
            var pwFlow = new List<KStep> { new(zone, station) };
            string code = $"BOM{o.BomId}-PW{s.SeqNo}";
            string itemCust = s.ItemCustomer ?? "";
            int kid = UpsertMaster(c, tx, code, s.ItemName ?? code, s.ItemPartId, s.ItemA ?? s.ItemCode, s.ItemNo, itemCust, qty, qty, zone, "WITHDRAWAL", o.BomId, pwFlow, uid);
            int ko = KanbanService.AddOrder(c, tx, kid, qty, qty, 1, "STANDARD", planned, pwFlow, null, uid);   // 1 withdrawal = 1 box = 1 card
            links.Add((ko, s.SeqNo, "PW")); pwCards++;
            kanbans.Add(new { code, kind = "PW", seq = s.SeqNo, cards = 1, qty, withdrawKind = s.WithdrawKind });
        }

        c.Execute("INSERT INTO ProductionPlan.ProdOrderKanbans (OrderID, KanbanOrderID, StepSeq, Kind) VALUES (@id, @KOrder, @Seq, @Kind)", links.Select(l => new { id, l.KOrder, l.Seq, l.Kind }), tx);
        c.Execute("UPDATE ProductionPlan.ProdOrders SET Status = 'RELEASED', ReleasedBy = @uid, ReleasedAt = GETDATE(), UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE OrderID = @id", new { id, uid }, tx);
        tx.Commit();
        return new Released(o.OrderNo, piCards + pwCards, piCards, pwCards, kanbans);
    }

    /// <summary>PLANNED -> CANCELLED · RELEASED -> CANCELLED only while every card is still QUEUE (its Kanban orders / cards are then deleted like Kanban "delete order") · returns the previous status</summary>
    public string Cancel(int id, string uid, out int removedCards)
    {
        removedCards = 0;
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var st = c.ExecuteScalar<string>("SELECT Status FROM ProductionPlan.ProdOrders WITH (UPDLOCK, HOLDLOCK) WHERE OrderID = @id", new { id }, tx);
        if (st == null) throw new InvalidOperationException("ไม่พบ PRODUCTION ORDER นี้");
        if (st is not ("PLANNED" or "RELEASED")) throw new InvalidOperationException($"ยกเลิกไม่ได้: ORDER นี้เป็น {st} แล้ว");
        if (st == "RELEASED")
        {
            var orders = c.Query<int>("SELECT KanbanOrderID FROM ProductionPlan.ProdOrderKanbans WHERE OrderID = @id", new { id }, tx).ToList();
            if (orders.Count > 0)
            {
                if (c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.Cards WITH (UPDLOCK) WHERE OrderID IN @orders AND Status <> 'QUEUE'", new { orders }, tx) > 0)
                    throw new InvalidOperationException("ยกเลิกไม่ได้: มีใบ Kanban เริ่มผลิตแล้ว");
                removedCards = c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.Cards WHERE OrderID IN @orders", new { orders }, tx);
                c.Execute("DELETE FROM ProductionPlan.ProdOrderKanbans WHERE OrderID = @id", new { id }, tx);
                c.Execute("DELETE FROM Kanban.Orders WHERE OrderID IN @orders", new { orders }, tx);   // steps / cards cascade
            }
        }
        c.Execute("UPDATE ProductionPlan.ProdOrders SET Status = 'CANCELLED', UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE OrderID = @id", new { id, uid }, tx);
        tx.Commit();
        return st;
    }
}
