using System.Data;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// PRODUCTION PLAN › PRODUCTION ORDER (script 139, PLAN-1209)
//   PLANNED -> RELEASE (one transaction: Kanban orders / cards on the Kanbans picked in the BOM ROUTING, each with its own Kanban Management FLOW) -> RELEASED -> DONE · CANCELLED (no hard delete)
//   PI = production cards (one order per distinct production Kanban) · PW = 1 withdrawal card per WITHDRAWAL step that has a Kanban

/// <summary>pure rules (unit tested, no DB)</summary>
public static class ProdOrderRules
{
    public const int MaxQty = 100_000_000, MaxPerBox = 1_000_000;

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

    /// <summary>distinct Kanbans of the production steps (PRODUCTION / SETUP) in SeqNo order, with the SeqNo of their first step · steps without a Kanban are skipped</summary>
    public static List<(int KanbanId, int Seq)> PiKanbans(IEnumerable<(int Seq, string Type, int? KanbanId)> steps) =>
        steps.Where(s => s.KanbanId != null && (s.Type == "PRODUCTION" || s.Type == "SETUP")).OrderBy(s => s.Seq)
             .GroupBy(s => s.KanbanId.Value).Select(g => (g.Key, g.First().Seq)).OrderBy(x => x.Seq).ToList();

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
    public static bool Ready() => DbSchema.HasBomPlan && DbSchema.HasBomStepKanban;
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
        string kpb = DbSchema.HasBomStepKanban ? "(SELECT TOP 1 k.PerBox FROM Bom.Steps st JOIN Kanban.Kanbans k ON k.KanbanID = st.KanbanID WHERE st.BomID = b.BomID AND st.KanbanType IN (N'PRODUCTION', N'SETUP') ORDER BY st.SeqNo, st.StepID)" : "CAST(NULL AS INT)";
        using var c = Conn();
        // no search = full list (order modal filters locally); BOMs are a few hundred at most
        return c.Query($@"SELECT TOP ({(words.Count == 0 ? 2000 : 30)}) b.BomID AS bomId, b.PartID AS partId, ISNULL({PartSql}, N'') AS partA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS partNo, ISNULL(LTRIM(RTRIM(p.Description)), N'') AS name,
                                 ISNULL(NULLIF(b.Customer, N''), ISNULL(LTRIM(RTRIM(p.Customer)), N'')) AS customer, CAST(ISNULL(p.PackSize, 0) AS INT) AS packSize,
                                 CAST(ISNULL(b.PerBox, ISNULL({kpb}, p.PackSize)) AS INT) AS perBox,
                                 (SELECT TOP 1 s.Machine FROM Bom.Steps s WHERE s.BomID = b.BomID AND s.KanbanType IN (N'PRODUCTION', N'SETUP') AND s.Machine IS NOT NULL ORDER BY s.SeqNo, s.StepID) AS machineCode
                          FROM Bom.Products b JOIN Nexus.Parts p ON p.PartID = b.PartID
                          WHERE b.IsActive = 1 AND EXISTS (SELECT 1 FROM Bom.Steps s WHERE s.BomID = b.BomID) {(and.Count > 0 ? "AND " + string.Join(" AND ", and) : "")}
                          ORDER BY CASE WHEN {PartSql} LIKE @p0 THEN 0 ELSE 1 END, {PartSql}", prm).ToList();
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
    // script 140: every ROUTING step may point at an existing manual Kanban (Kanban Management owns the FLOW) -> release only makes Kanban orders + cards on those Kanbans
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
        public int? KanbanId { get; set; }
        public string KanbanCode { get; set; }
        public int? FormulaId { get; set; }
        public decimal PackSize { get; set; }
    }

    private const string StepSql = @"SELECT s.SeqNo, s.KanbanType, s.WithdrawKind, s.ItemPartID AS ItemPartId, s.MotherCoil, s.CoilNo, s.Qty, s.QtyMode, s.KanbanID AS KanbanId,
                                            k.KanbanCode, k.FormulaID AS FormulaId, CAST(ISNULL(ip.PackSize, 0) AS DECIMAL(18,3)) AS PackSize
                                     FROM Bom.Steps s
                                     LEFT JOIN Kanban.Kanbans k ON k.KanbanID = s.KanbanID
                                     LEFT JOIN Nexus.Parts ip ON ip.PartID = s.ItemPartID
                                     WHERE s.BomID = @bom ORDER BY s.SeqNo, s.StepID";

    private static KFormula FormulaOf(List<KFormula> all, int? id) => all.FirstOrDefault(f => f.Id == id) ?? all.FirstOrDefault(f => f.IsDefault) ?? KFormula.Fallback;

    /// <summary>card counts for the confirm dialog (same rules as Release): PI = formula cards of each distinct production Kanban, PW = 1 card per withdrawal step that has a Kanban</summary>
    public object PreviewCards(int bomId, int qty, int perBox)
    {
        var formulas = new KanbanService().Formulas();
        using var c = Conn();
        var steps = c.Query<StepDb>(StepSql, new { bom = bomId }).ToList();
        int pi = ProdOrderRules.PiKanbans(steps.Select(s => (s.SeqNo, s.KanbanType, s.KanbanId)))
                     .Sum(k => FormulaOf(formulas, steps.First(s => s.KanbanId == k.KanbanId).FormulaId).Cards(qty, perBox));
        return new { pi, pw = steps.Count(s => s.KanbanType == BomService.Withdrawal && s.KanbanId != null) };
    }

    private static List<KStep> FlowOf(SqlConnection c, SqlTransaction tx, int kanbanId, string code)
    {
        var flow = c.Query<(string Zone, string Point)>("SELECT Zone, Point FROM Kanban.FlowSteps WHERE KanbanID = @kanbanId ORDER BY Seq", new { kanbanId }, tx).Select(f => new KStep(f.Zone, f.Point)).ToList();
        if (flow.Count == 0) throw new InvalidOperationException($"Kanban {code} ยังไม่ได้ตั้ง FLOW ที่ Kanban Management");
        return flow;
    }

    /// <summary>release one PLANNED order · throws InvalidOperationException with a Thai message when it cannot be released (nothing is saved)</summary>
    public Released Release(int id, string uid)
    {
        if (!DbSchema.HasBomStepKanban) throw new InvalidOperationException("ฐานข้อมูลยังไม่รองรับ KANBAN ใน ROUTING กรุณารันสคริปต์ database/nexus/140_Bom_Step_Kanban.sql ก่อน");
        var formulas = new KanbanService().Formulas();   // read BEFORE any write: Formulas() uses its own connection and scans Kanban.Kanbans (would wait on our row locks)
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var o = c.QueryFirstOrDefault<(string OrderNo, int BomId, int PartId, DateTime PlanDate, string Shift, int Qty, int PerBox, string Status)>(
            "SELECT OrderNo, BomID, PartID, PlanDate, Shift, Qty, PerBox, Status FROM ProductionPlan.ProdOrders WITH (UPDLOCK, HOLDLOCK) WHERE OrderID = @id", new { id }, tx);
        if (o.OrderNo == null) throw new InvalidOperationException("ไม่พบ PRODUCTION ORDER นี้");
        if (o.Status != "PLANNED") throw new InvalidOperationException($"ปล่อยไม่ได้: ORDER นี้เป็น {o.Status} แล้ว");
        var steps = c.Query<StepDb>(StepSql, new { bom = o.BomId }, tx).ToList();
        var pi = ProdOrderRules.PiKanbans(steps.Select(s => (s.SeqNo, s.KanbanType, s.KanbanId)));
        var pw = steps.Where(s => s.KanbanType == BomService.Withdrawal && s.KanbanId != null).ToList();
        if (pi.Count == 0 && pw.Count == 0) throw new InvalidOperationException("ปล่อยไม่ได้: ROUTING ยังไม่ได้เลือก KANBAN");
        // lock every step Kanban in ID order first, so two releases (or a release + FG scan) can't cross-lock
        var lockIds = pi.Select(p => p.KanbanId).Concat(pw.Select(s => s.KanbanId!.Value)).Distinct().OrderBy(x => x).ToList();
        c.Query<int>("SELECT KanbanID FROM Kanban.Kanbans WITH (UPDLOCK, HOLDLOCK) WHERE KanbanID IN @lockIds ORDER BY KanbanID", new { lockIds }, tx).AsList();

        var kanbans = new List<object>();
        int piCards = 0, pwCards = 0;
        var links = new List<(int KOrder, int Seq, string Kind)>();
        DateTime? planned = o.PlanDate.Date.AddHours(o.Shift == "NIGHT" ? 20 : o.Shift == "DAY" ? 8 : 0);

        // --- PI: one Kanban order per distinct production Kanban, on that Kanban's own FLOW
        foreach (var (kid, seq) in pi)
        {
            var s = steps.First(x => x.KanbanId == kid);
            var flow = FlowOf(c, tx, kid, s.KanbanCode);
            int cards = FormulaOf(formulas, s.FormulaId).Cards(o.Qty, o.PerBox);
            if (cards > KanbanService.MaxCards) throw new InvalidOperationException($"ใบ Kanban เกิน {KanbanService.MaxCards:N0} ใบต่อการสั่งหนึ่งครั้ง ({cards:N0} ใบ ที่ {s.KanbanCode}) กรุณาแบ่ง ORDER");
            int ko = KanbanService.AddOrder(c, tx, kid, o.Qty, o.PerBox, cards, "STANDARD", planned, flow, null, uid);
            links.Add((ko, seq, "PI")); piCards += cards;
            kanbans.Add(new { code = s.KanbanCode, kind = "PI", seq, cards, qty = o.Qty });
        }

        // --- PW: 1 card per withdrawal step that has a Kanban (1 withdrawal = 1 box)
        foreach (var s in pw)
        {
            string where = $"ขั้นตอนที่ {s.SeqNo}";
            if (s.WithdrawKind == null || s.ItemPartId == null) throw new InvalidOperationException($"ปล่อยไม่ได้: {where} ยังไม่ได้เลือกชนิด / รายการที่เบิก");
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
            var flow = FlowOf(c, tx, s.KanbanId.Value, s.KanbanCode);
            int ko = KanbanService.AddOrder(c, tx, s.KanbanId.Value, qty, qty, 1, "STANDARD", planned, flow, null, uid);
            links.Add((ko, s.SeqNo, "PW")); pwCards++;
            kanbans.Add(new { code = s.KanbanCode, kind = "PW", seq = s.SeqNo, cards = 1, qty, withdrawKind = s.WithdrawKind });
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
