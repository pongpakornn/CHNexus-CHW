using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// WORK ORDER FOLLOW v2 : pure rules (unit tested) + Dapper data access (schema PC, database/nexus/62_PC_WorkOrderFollow_v2.sql)
public static class WorkOrderFollowRules
{
    public static readonly string[] RowKeys = { "PL", "OR", "WO", "ORDER", "PROD_D", "PROD_N", "DEL", "ST" };
    public const decimal MaxQty = 999_999_999m;
    public const string FlowKey = "WOF";

    public static bool TryMonth(string s, out DateTime first) =>
        DateTime.TryParseExact((s ?? "").Trim(), "yyyy-MM", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out first);

    // null = valid, else Thai message
    public static string CheckCell(string rowKey, int day, decimal? qty, int daysInMonth)
    {
        if (!RowKeys.Contains(rowKey ?? "")) return $"แถว \"{rowKey}\" ไม่ถูกต้อง";
        if (day < 1 || day > daysInMonth) return $"วันที่ {day} ไม่อยู่ในเดือนนี้ (1-{daysInMonth})";
        if (qty is < 0) return "จำนวนต้องไม่ติดลบ";
        if (qty > MaxQty) return "จำนวนมากเกินไป";
        return null;
    }

    // month data may be edited while DRAFT / REJECTED (or no row yet)
    public static bool Editable(string status) => status is null or "" or "DRAFT" or "REJECTED";

    // achievement % = produced / order (null when nothing ordered)
    public static decimal? Achievement(decimal order, decimal produced) => order > 0 ? Math.Round(produced * 100m / order, 1) : null;

    // step waiting for a signature = lowest PENDING step (null when none / a step was rejected)
    public static int? CurrentStep(IEnumerable<(int Step, string Status)> approvals)
    {
        var l = approvals.ToList();
        if (l.Any(a => a.Status == "REJECTED")) return null;
        var p = l.Where(a => a.Status == "PENDING").Select(a => a.Step).OrderBy(x => x).ToList();
        return p.Count == 0 ? null : p[0];
    }

    // Nexus.Parts.PackSize is text ("1,200" / "500") -> pieces per box
    public static int? ParsePack(string s) =>
        int.TryParse((s ?? "").Replace(",", "").Trim().Split('.')[0], out var n) && n > 0 ? n : null;

    // ---- several W/O per plan-month (WoSeq 1..MaxWo; #1 always exists, implicit DRAFT until a row is written)
    public const int MaxWo = 50;
    public static bool SeqOk(int seq) => seq >= 1 && seq <= MaxWo;

    // ---- Stock row (ST) = daily scan IN of this stock only
    public const string FgStockCode = "STORE-FG";

    // AUTO ST: non-manual ST cells must equal the FG figures. Manual cells are never touched;
    // FG day with qty <= 0 counts as "no data" (CHECK Qty >= 0); a non-manual cell whose day has no FG data any more is deleted.
    public static (List<(int ItemId, int Day, decimal Qty)> Upsert, List<(int ItemId, int Day)> Delete) StSync(
        IEnumerable<(int ItemId, int Day, decimal Qty, bool Manual)> existing, IReadOnlyDictionary<(int, int), decimal> fg)
    {
        var cur = existing.ToDictionary(e => (e.ItemId, e.Day));
        var up = fg.Where(f => f.Value > 0 && (!cur.TryGetValue(f.Key, out var e) || (!e.Manual && e.Qty != f.Value)))
                   .Select(f => (f.Key.Item1, f.Key.Item2, f.Value)).OrderBy(x => x.Item1).ThenBy(x => x.Item2).ToList();
        var del = cur.Values.Where(e => !e.Manual && !(fg.TryGetValue((e.ItemId, e.Day), out var q) && q > 0))
                    .Select(e => (e.ItemId, e.Day)).OrderBy(x => x.ItemId).ThenBy(x => x.Day).ToList();
        return (up, del);
    }

    // ---- IMPORT EXCEL review: one row per part x row key (key "itemId|ROWKEY"), fields = changed days (old -> new).
    //   SAME = every imported day equals the stored value · CHANGED = some stored value exists and differs · NEW = nothing stored for the imported days
    private static string Q(decimal? v) => v?.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture);
    private static string RowLabel(string key) => WorkOrderFollowExcel.DataRows.FirstOrDefault(r => r.Key == key).Label ?? key;

    public static List<ImportRowDto> ImportRows(IEnumerable<WorkOrderFollowExcel.Cell> cells,
        Dictionary<int, Dictionary<string, Dictionary<string, decimal>>> cur, IReadOnlyDictionary<int, WorkOrderFollowService.ItemRow> items)
    {
        var rows = new List<ImportRowDto>();
        foreach (var g in cells.Where(c => items.ContainsKey(c.ItemId)).GroupBy(c => (c.ItemId, c.RowKey)).OrderBy(g => items[g.Key.ItemId].SortNo).ThenBy(g => Array.FindIndex(WorkOrderFollowExcel.DataRows, r => r.Key == g.Key.RowKey)))
        {
            var it = items[g.Key.ItemId];
            var oldRow = cur.GetValueOrDefault(g.Key.ItemId)?.GetValueOrDefault(g.Key.RowKey);
            var fields = new List<ImportField>();
            bool anyOld = false, anyDiff = false;
            foreach (var c in g.OrderBy(c => c.Day))
            {
                decimal? old = oldRow != null && oldRow.TryGetValue(c.Day.ToString(), out var o) ? o : null;
                if (old != null) anyOld = true;
                if (old == c.Qty) continue;
                anyDiff = true;
                fields.Add(new ImportField($"วันที่ {c.Day}", Q(old), Q(c.Qty)));
            }
            string st = !anyDiff ? ImportReview.Same : anyOld ? ImportReview.Changed : ImportReview.New;
            rows.Add(new ImportRowDto($"{g.Key.ItemId}|{g.Key.RowKey}", st, $"{it.PartNo} · {RowLabel(g.Key.RowKey)}", it.PartName, fields, null, null));
        }
        return rows;
    }
}

public sealed record WoPlan(int PlanId, string OwnerUserId, string CustomerCode, string CustomerName, string ProdSource);
public sealed record WoMonth(int Seq, string WorkOrderNo, string Status, string SentBy, DateTime? SentAt);
public sealed record WoApproval(int StepNo, string Status, string SignedBy, DateTime? SignedAt, string Remark);
public sealed record WoFlowRow(int StepNo, string Title, string UserId);
public sealed record WoQueueRow(int PlanId, DateTime MonthStart, int Seq, int StepNo, string Title, string CustomerName, string WorkOrderNo, string SentBy, DateTime? SentAt);
public sealed record WoCellRow(int Seq, int ItemId, string RowKey, int Day, decimal Qty, bool IsManual);
public sealed record WoSums(int PlanId, string CustomerCode, decimal Pl, decimal Or, decimal Order, decimal ProdD, decimal ProdN, decimal Del);

public sealed class WorkOrderFollowService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    private const string PlanCols = "PlanID AS PlanId, OwnerUserID AS OwnerUserId, CustomerCode, CustomerName, ProdSource";
    private const string ItemCols = "ItemID AS ItemId, SortNo, PartID AS PartId, PartCode, PartA, PartB, PartNo, PartName, PackSize, ImageFileName, Remark";
    private const string Vis = "(i.FromMonth IS NULL OR i.FromMonth <= @m) AND (i.ToMonth IS NULL OR i.ToMonth >= @m)";
    private const string PartCols = "PartID AS PartId, PartCode, ISNULL(PartA, '') AS PartA, ISNULL(PartB, '') AS PartB, ISNULL(PartNumber, '') AS PartNo, Description AS PartName, CONVERT(NVARCHAR(50), PackSize) AS PackSize, ImageFileName";

    // where PROD_D / PROD_N come from (PC.WoPlans.ProdSource CHECK, script 113); add new types here AND in the CHECK
    public static readonly string[] ProdSources = { "EDP", "NONE" };
    public static bool IsProdSource(string v) => ProdSources.Contains(v, StringComparer.Ordinal);
    public static string NormProdSource(string v) { v = (v ?? "").Trim().ToUpperInvariant(); return IsProdSource(v) ? v : "EDP"; }

    // ---- customers / plans
    // display name = Thai name (script 78) when filled, else CustomerName, else the code
    private static string NameExpr => Nexus.Helpers.DbSchema.HasCustomerThai
        ? "COALESCE(NULLIF(LTRIM(RTRIM(CustomerNameThai)), ''), NULLIF(LTRIM(RTRIM(CustomerName)), ''), CustomerCode)"
        : "ISNULL(NULLIF(LTRIM(RTRIM(CustomerName)), ''), CustomerCode)";

    public List<(string Code, string Name)> Customers()
    {
        using var c = Conn();
        return c.Query<(string, string)>($"SELECT CustomerCode, {NameExpr} FROM Master.Customers WHERE IsActive = 1 ORDER BY CustomerCode").ToList();
    }

    public string CustomerName(string code)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<string>($"SELECT {NameExpr} FROM Master.Customers WHERE CustomerCode = @code AND IsActive = 1", new { code });
    }

    /// code -> master display name (SELECT only; codes missing from master are absent)
    public Dictionary<string, string> CustomerNames(IEnumerable<string> codes)
    {
        var l = codes.Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (l.Count == 0) return new(StringComparer.OrdinalIgnoreCase);
        using var c = Conn();
        return c.Query<(string Code, string Name)>($"SELECT CustomerCode, {NameExpr} FROM Master.Customers WHERE CustomerCode IN @l", new { l })
                .GroupBy(x => x.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First().Name, StringComparer.OrdinalIgnoreCase);
    }

    public Dictionary<string, string> Departments(IEnumerable<string> ids)
    {
        var l = ids.Where(i => !string.IsNullOrWhiteSpace(i)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (l.Count == 0) return new(StringComparer.OrdinalIgnoreCase);
        using var c = Conn();
        return c.Query<(string UserID, string Department)>("SELECT UserID, Department FROM Nexus.Users WHERE UserID IN @l", new { l })
                .GroupBy(x => x.UserID, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => (g.First().Department ?? "").Trim(), StringComparer.OrdinalIgnoreCase);
    }

    public WoPlan GetPlan(int id)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<WoPlan>($"SELECT {PlanCols} FROM PC.WoPlans WHERE PlanID = @id AND IsDeleted = 0", new { id });
    }

    public List<WoPlan> Plans(string owner)
    {
        using var c = Conn();
        return c.Query<WoPlan>($"SELECT {PlanCols} FROM PC.WoPlans WHERE IsDeleted = 0 AND (@owner IS NULL OR OwnerUserID = @owner) ORDER BY CustomerCode, OwnerUserID", new { owner }).ToList();
    }

    public bool PlanExists(string owner, string code)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(*) FROM PC.WoPlans WHERE OwnerUserID = @owner AND CustomerCode = @code AND IsDeleted = 0", new { owner, code }) > 0;
    }

    public int CreatePlan(string owner, string code, string name, string prodSource = "EDP")
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("INSERT INTO PC.WoPlans (OwnerUserID, CustomerCode, CustomerName, ProdSource) OUTPUT INSERTED.PlanID VALUES (@owner, @code, @name, @src)", new { owner, code, name, src = NormProdSource(prodSource) });
    }

    public void SetProdSource(int id, string src)
    {
        using var c = Conn();
        c.Execute("UPDATE PC.WoPlans SET ProdSource = @src, UpdatedAt = SYSDATETIME() WHERE PlanID = @id", new { id, src });
    }

    public void SetEditors(int id, IEnumerable<string> editors)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        c.Execute("DELETE FROM PC.WoEditors WHERE PlanID = @id; UPDATE PC.WoPlans SET UpdatedAt = SYSDATETIME() WHERE PlanID = @id", new { id }, tr);
        foreach (var u in editors) c.Execute("INSERT INTO PC.WoEditors (PlanID, UserID) VALUES (@id, @u)", new { id, u }, tr);
        tr.Commit();
    }

    public void DeletePlan(int id)
    {
        using var c = Conn();
        c.Execute("UPDATE PC.WoPlans SET IsDeleted = 1, UpdatedAt = SYSDATETIME() WHERE PlanID = @id", new { id });
    }

    public Dictionary<int, List<string>> Editors(IEnumerable<int> ids)
    {
        var l = ids.ToList(); if (l.Count == 0) return new();
        using var c = Conn();
        return c.Query<(int PlanID, string UserID)>("SELECT PlanID, UserID FROM PC.WoEditors WHERE PlanID IN @l", new { l }).GroupBy(x => x.PlanID).ToDictionary(g => g.Key, g => g.Select(x => x.UserID).ToList());
    }

    public Dictionary<int, int> ItemCounts(IEnumerable<int> ids, DateTime month)
    {
        var l = ids.ToList(); if (l.Count == 0) return new();
        using var c = Conn();
        return c.Query<(int PlanID, int N)>($"SELECT i.PlanID, COUNT(*) FROM PC.WoItems i WHERE i.PlanID IN @l AND {Vis} GROUP BY i.PlanID", new { l, m = month.Date }).ToDictionary(x => x.PlanID, x => x.N);
    }

    public bool IsEditor(int id, string uid)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(*) FROM PC.WoEditors WHERE PlanID = @id AND UserID = @uid", new { id, uid }) > 0;
    }

    public Dictionary<string, string> Names(IEnumerable<string> ids)
    {
        var l = ids.Where(i => !string.IsNullOrWhiteSpace(i)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (l.Count == 0) return new(StringComparer.OrdinalIgnoreCase);
        using var c = Conn();
        return c.Query<(string UserID, string FullName)>("SELECT UserID, FullName FROM Nexus.Users WHERE UserID IN @l", new { l })
                .GroupBy(x => x.UserID, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => string.IsNullOrWhiteSpace(g.First().FullName) ? g.Key : g.First().FullName, StringComparer.OrdinalIgnoreCase);
    }

    public bool UserExists(string uid)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(*) FROM Nexus.Users WHERE UserID = @uid AND ISNULL(IsLocked, 0) = 0", new { uid }) > 0;
    }

    // target user's PC_WOF permission (Level 1 = all)
    public bool UserCan(string uid, bool approve)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>(@"SELECT COUNT(*) FROM Nexus.Users u WHERE u.UserID = @uid AND (ISNULL(u.UserLevel, 3) = 1 OR EXISTS
            (SELECT 1 FROM Nexus.Permissions p WHERE p.UserID = u.UserID AND p.SystemID = 'PC_WOF' AND p.CanView = 'Y' AND (@approve = 0 OR p.CanApprove = 'Y')))", new { uid, approve }) > 0;
    }

    // ---- months (one row per W/O: PlanID + MonthStart + WoSeq; database/nexus/92_Wof_Stock_Manual_MultiWo.sql)
    private const string MonthCols = "CAST(WoSeq AS INT) AS Seq, WorkOrderNo, [Status], SentBy, SentAt";

    public WoMonth GetMonth(int planId, DateTime month, int seq = 1)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<WoMonth>($"SELECT {MonthCols} FROM PC.WoMonths WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq", new { planId, m = month.Date, seq });
    }

    // all W/O of the month by seq; W/O #1 is added as an implicit DRAFT when it has no row yet
    public List<WoMonth> Wos(int planId, DateTime month)
    {
        using var c = Conn();
        var l = c.Query<WoMonth>($"SELECT {MonthCols} FROM PC.WoMonths WHERE PlanID = @planId AND MonthStart = @m ORDER BY WoSeq", new { planId, m = month.Date }).ToList();
        if (!l.Any(w => w.Seq == 1)) l.Insert(0, new WoMonth(1, "", "DRAFT", null, null));
        return l;
    }

    public Dictionary<int, List<WoMonth>> Months(IEnumerable<int> ids, DateTime month)
    {
        var l = ids.ToList(); if (l.Count == 0) return new();
        using var c = Conn();
        return c.Query<(int PlanID, int Seq, string WorkOrderNo, string Status, string SentBy, DateTime? SentAt)>("SELECT PlanID, CAST(WoSeq AS INT), WorkOrderNo, [Status], SentBy, SentAt FROM PC.WoMonths WHERE PlanID IN @l AND MonthStart = @m ORDER BY PlanID, WoSeq", new { l, m = month.Date })
                .GroupBy(x => x.PlanID).ToDictionary(g => g.Key, g => g.Select(x => new WoMonth(x.Seq, x.WorkOrderNo, x.Status, x.SentBy, x.SentAt)).ToList());
    }

    // W/O #1 row is created on first write; W/O #2+ must already exist (AddWo)
    // returns rows written to PC.WoMonths (0 = W/O #2+ no longer exists)
    public int SetWorkOrder(int planId, DateTime month, int seq, string wo)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>(@"DECLARE @n INT = 0;
            IF EXISTS (SELECT 1 FROM PC.WoMonths WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq) BEGIN UPDATE PC.WoMonths SET WorkOrderNo = @wo WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq; SET @n = @@ROWCOUNT; END
            ELSE IF @seq = 1 BEGIN INSERT INTO PC.WoMonths (PlanID, MonthStart, WoSeq, WorkOrderNo) VALUES (@planId, @m, 1, @wo); SET @n = @@ROWCOUNT; END
            UPDATE PC.WoPlans SET UpdatedAt = SYSDATETIME() WHERE PlanID = @planId;
            SELECT @n", new { planId, m = month.Date, seq, wo });
    }

    // new W/O = next seq (MAX + 1); writes the W/O #1 row first when the month has none, so #1 stays first
    public int AddWo(int planId, DateTime month, string wo)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        var k = new { planId, m = month.Date };
        int max = c.ExecuteScalar<int?>("SELECT MAX(CAST(WoSeq AS INT)) FROM PC.WoMonths WITH (UPDLOCK, HOLDLOCK) WHERE PlanID = @planId AND MonthStart = @m", k, tr) ?? 0;
        if (max == 0) { c.Execute("INSERT INTO PC.WoMonths (PlanID, MonthStart, WoSeq) VALUES (@planId, @m, 1)", k, tr); max = 1; }
        int seq = max + 1;
        if (!WorkOrderFollowRules.SeqOk(seq)) throw new InvalidOperationException($"เพิ่ม W/O ได้ไม่เกิน {WorkOrderFollowRules.MaxWo} ชุดต่อเดือน");
        c.Execute(@"INSERT INTO PC.WoMonths (PlanID, MonthStart, WoSeq, WorkOrderNo) VALUES (@planId, @m, @seq, @wo);
            UPDATE PC.WoPlans SET UpdatedAt = SYSDATETIME() WHERE PlanID = @planId", new { planId, m = month.Date, seq, wo }, tr);
        tr.Commit();
        return seq;
    }

    // W/O #2+ only, still DRAFT and never signed (re-checked under lock); removes its cells + approvals + month row. false = not allowed any more
    public bool DeleteWo(int planId, DateTime month, int seq)
    {
        if (seq <= 1) return false;
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        var k = new { planId, m = month.Date, seq };
        var st = c.QueryFirstOrDefault<string>("SELECT [Status] FROM PC.WoMonths WITH (UPDLOCK, HOLDLOCK) WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq", k, tr);
        if (st != "DRAFT" || c.ExecuteScalar<int>("SELECT COUNT(*) FROM PC.WoApprovals WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq", k, tr) > 0) { tr.Rollback(); return false; }
        c.Execute(@"DELETE k FROM PC.WoCells k JOIN PC.WoItems i ON i.ItemID = k.ItemID WHERE i.PlanID = @planId AND k.MonthStart = @m AND k.WoSeq = @seq;
            DELETE FROM PC.WoMonths WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq;
            UPDATE PC.WoPlans SET UpdatedAt = SYSDATETIME() WHERE PlanID = @planId", k, tr);
        tr.Commit();
        return true;
    }

    public bool AnyApproved(int planId)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(*) FROM PC.WoMonths WHERE PlanID = @planId AND [Status] = 'APPROVED'", new { planId }) > 0;
    }

    // plan month statuses for the dashboard (no row = DRAFT)
    public void Touch(int planId)
    {
        using var c = Conn();
        c.Execute("UPDATE PC.WoPlans SET UpdatedAt = SYSDATETIME() WHERE PlanID = @planId", new { planId });
    }

    // ---- items / cells
    public sealed class ItemRow
    {
        public int ItemId { get; set; }
        public int SortNo { get; set; }
        public int? PartId { get; set; }
        public string PartCode { get; set; }
        public string PartA { get; set; }
        public string PartB { get; set; }
        public string PartNo { get; set; }
        public string PartName { get; set; }
        public int? PackSize { get; set; }
        public string ImageFileName { get; set; }
        public string Remark { get; set; }
    }

    public List<ItemRow> Items(int planId, DateTime month)
    {
        using var c = Conn();
        return c.Query<ItemRow>($"SELECT {ItemCols} FROM PC.WoItems i WHERE i.PlanID = @planId AND {Vis} ORDER BY SortNo, ItemID", new { planId, m = month.Date }).ToList();
    }

    public ItemRow GetItem(int itemId, out int planId)
    {
        using var c = Conn();
        var it = c.QueryFirstOrDefault<ItemRow>($"SELECT {ItemCols} FROM PC.WoItems WHERE ItemID = @itemId", new { itemId });
        planId = it == null ? 0 : c.ExecuteScalar<int>("SELECT PlanID FROM PC.WoItems WHERE ItemID = @itemId", new { itemId });
        return it;
    }

    // stored cells of visible items in one month; seq null = every W/O
    public List<WoCellRow> CellRows(int planId, DateTime month, int? seq)
    {
        using var c = Conn();
        return c.Query<WoCellRow>(@"SELECT CAST(k.WoSeq AS INT) AS Seq, k.ItemID AS ItemId, k.RowKey, CAST(k.[Day] AS INT) AS [Day], k.Qty, k.IsManual
            FROM PC.WoCells k JOIN PC.WoItems i ON i.ItemID = k.ItemID
            WHERE i.PlanID = @planId AND k.MonthStart = @m AND (@seq IS NULL OR k.WoSeq = @seq) AND (i.FromMonth IS NULL OR i.FromMonth <= @m) AND (i.ToMonth IS NULL OR i.ToMonth >= @m)", new { planId, m = month.Date, seq }).ToList();
    }

    // ItemID -> RowKey -> day -> qty
    public static Dictionary<int, Dictionary<string, Dictionary<string, decimal>>> Grid(IEnumerable<WoCellRow> cells)
    {
        var res = new Dictionary<int, Dictionary<string, Dictionary<string, decimal>>>();
        foreach (var x in cells)
        {
            if (!res.TryGetValue(x.ItemId, out var rows)) res[x.ItemId] = rows = new();
            if (!rows.TryGetValue(x.RowKey, out var days)) rows[x.RowKey] = days = new();
            days[x.Day.ToString()] = x.Qty;
        }
        return res;
    }

    // ItemID -> { "ST": [manual days] } (only items that have manual cells)
    public static Dictionary<int, Dictionary<string, List<int>>> Manual(IEnumerable<WoCellRow> cells) =>
        cells.Where(x => x.IsManual).GroupBy(x => x.ItemId).ToDictionary(g => g.Key, g => g.GroupBy(x => x.RowKey).ToDictionary(r => r.Key, r => r.Select(x => x.Day).OrderBy(d => d).ToList()));

    public Dictionary<int, Dictionary<string, Dictionary<string, decimal>>> Cells(int planId, DateTime month, int seq) => Grid(CellRows(planId, month, seq));

    // any W/O of the plan in month M (exact) or from M onward is SENT / APPROVED (parts are shared by every W/O; adding / removing changes later months too)
    public bool LockedFrom(int planId, DateTime month, bool exact = false)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>($"SELECT COUNT(*) FROM PC.WoMonths WHERE PlanID = @planId AND MonthStart {(exact ? "=" : ">=")} @m AND [Status] IN ('SENT','APPROVED')", new { planId, m = month.Date }) > 0;
    }

    public bool AnySent()
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(*) FROM PC.WoMonths WHERE [Status] = 'SENT'") > 0;
    }

    public sealed record PartRow(int PartId, string PartCode, string PartA, string PartB, string PartNo, string PartName, string PackSize, string ImageFileName);

    public sealed record PartHit(int PartId, string PartCode, string PartA, string PartB, string PartNo, string PartName, string PackSize, string ImageFileName, string Customer);

    // type-ahead over ALL active parts (many have no customer yet): Part B / Part A / Part No / Part Code / name, near matches (ignores space - _ .)
    //   ranked: exact > starts-with > contains, then the plan customer first · empty q = that customer parts only · max 50
    public List<PartHit> SearchParts(string customer, string q)
    {
        q = (q ?? "").Trim();
        if (q.Length == 0 && string.IsNullOrEmpty(customer)) return new();
        string qn = WorkOrderFollowExcel.NormQ(q);
        using var c = Conn();
        static string N(string col) => $"REPLACE(REPLACE(REPLACE(REPLACE(ISNULL({col}, ''), ' ', ''), '-', ''), '_', ''), '.', '')";
        string[] cols = { "PartB", "PartA", "PartNumber", "PartCode", "Description" };
        string match = string.Join(" OR ", cols.Select(col => $"{N(col)} LIKE '%' + @qn + '%' OR ISNULL({col}, '') LIKE '%' + @q + '%'"));
        string[] ids = { "PartB", "PartA", "PartNumber", "PartCode" };
        string rank = string.Join(" ", ids.Select(col => $"WHEN {N(col)} = @qn THEN 0")) + " " + string.Join(" ", ids.Select(col => $"WHEN {N(col)} LIKE @qn + '%' THEN 1"));
        string where = q.Length == 0 ? "Customer = @customer" : $"({match})";
        return c.Query<PartHit>($@"SELECT TOP (50) {PartCols}, ISNULL(Customer, '') AS Customer FROM Nexus.Parts WITH (NOLOCK)
            WHERE IsActive = 1 AND {where}
            ORDER BY {(q.Length == 0 ? "" : $"CASE {rank} ELSE 2 END, ")}CASE WHEN Customer = @customer THEN 0 ELSE 1 END, PartCode", new { customer = customer ?? "", q, qn }).ToList();   // no constant ORDER BY term (SQL Server rejects it)
    }

    // any active part (a part may belong to another customer or none)
    public PartRow GetPart(int id)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<PartRow>($"SELECT {PartCols} FROM Nexus.Parts WHERE PartID = @id AND IsActive = 1", new { id });
    }

    public bool HasItemPart(int planId, int partId, DateTime month)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>($"SELECT COUNT(*) FROM PC.WoItems i WHERE i.PlanID = @planId AND i.PartID = @partId AND {Vis}", new { planId, partId, m = month.Date }) > 0;
    }

    public int AddItem(int planId, DateTime month, ItemRow i)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>(@"INSERT INTO PC.WoItems (PlanID, SortNo, PartID, PartCode, PartA, PartB, PartNo, PartName, PackSize, ImageFileName, Remark, FromMonth)
            OUTPUT INSERTED.ItemID VALUES (@planId, ISNULL((SELECT MAX(SortNo) FROM PC.WoItems WHERE PlanID = @planId), 0) + 1, @PartId, @PartCode, @PartA, @PartB, @PartNo, @PartName, @PackSize, @ImageFileName, @Remark, @m)",
            new { planId, m = month.Date, i.PartId, i.PartCode, i.PartA, i.PartB, i.PartNo, i.PartName, i.PackSize, i.ImageFileName, i.Remark });
    }

    // AUTO (ProdSource EDP): parts planned in EDP this month whose customer = the plan customer become items (like AddItem, from this month).
    // A part that ever had an item in the plan is skipped (ended items stay ended); UPDLOCK/HOLDLOCK keeps two opens from adding it twice.
    public List<(int ItemId, string PartCode)> AddEdpParts(int planId, string customer, DateTime month)
    {
        using var c = Conn();
        return c.Query<(int, string)>(@"INSERT INTO PC.WoItems (PlanID, SortNo, PartID, PartCode, PartA, PartB, PartNo, PartName, PackSize, ImageFileName, Remark, FromMonth)
            OUTPUT INSERTED.ItemID, INSERTED.PartCode
            SELECT @planId, ISNULL((SELECT MAX(SortNo) FROM PC.WoItems WITH (UPDLOCK, HOLDLOCK) WHERE PlanID = @planId), 0) + ROW_NUMBER() OVER (ORDER BY p.PartCode, p.PartID),
                   p.PartID, LEFT(LTRIM(RTRIM(ISNULL(p.PartCode, ''))), 100), LEFT(LTRIM(RTRIM(ISNULL(p.PartA, N''))), 100), LEFT(LTRIM(RTRIM(ISNULL(p.PartB, N''))), 100),
                   LEFT(LTRIM(RTRIM(ISNULL(p.PartNumber, N''))), 100), LEFT(LTRIM(RTRIM(ISNULL(p.[Description], N''))), 200),
                   CASE WHEN p.PackSize > 0 THEN p.PackSize END, p.ImageFileName, NULL, @m
            FROM Nexus.Parts p
            WHERE p.IsActive = 1 AND LTRIM(RTRIM(p.Customer)) = @customer
              AND EXISTS (SELECT 1 FROM EDP.PlanCards d JOIN EDP.PlanHeaders h ON h.PLH_ID = d.PLH_ID
                          WHERE d.PT_ID = p.PartID AND h.PLH_DATE >= @m AND h.PLH_DATE < DATEADD(month, 1, @m))
              AND NOT EXISTS (SELECT 1 FROM PC.WoItems i WITH (UPDLOCK, HOLDLOCK) WHERE i.PlanID = @planId AND i.PartID = p.PartID)",
            new { planId, customer = (customer ?? "").Trim(), m = month.Date }).ToList();
    }

    public void UpdateItem(ItemRow i)
    {
        using var c = Conn();
        c.Execute("UPDATE PC.WoItems SET Remark = @Remark, PackSize = @PackSize WHERE ItemID = @ItemId", i);
    }

    // from month M: hard delete only when the part was added in M and has quantities in no other month; else ToMonth = M-1 (history kept)
    // returns true = hard deleted. SortNo is re-sequenced among the parts still visible in M
    // keepRow (EDP plans): a "hard" delete keeps the item row with ToMonth < FromMonth (hidden everywhere) so AddEdpParts does not add the part back
    public bool DeleteItem(int itemId, int planId, DateTime month, bool keepRow = false)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        var k = new { itemId, planId, m = month.Date };
        bool hard = c.ExecuteScalar<int>(@"SELECT COUNT(*) FROM PC.WoItems i WHERE i.ItemID = @itemId AND i.FromMonth = @m
            AND NOT EXISTS (SELECT 1 FROM PC.WoCells k WHERE k.ItemID = i.ItemID AND k.MonthStart <> @m)", k, tr) > 0;
        if (hard && keepRow) c.Execute("DELETE FROM PC.WoCells WHERE ItemID = @itemId; UPDATE PC.WoItems SET ToMonth = DATEADD(month, -1, @m) WHERE ItemID = @itemId", k, tr);
        else if (hard) c.Execute("DELETE FROM PC.WoCells WHERE ItemID = @itemId; DELETE FROM PC.WoItems WHERE ItemID = @itemId", k, tr);
        else c.Execute("UPDATE PC.WoItems SET ToMonth = DATEADD(month, -1, @m) WHERE ItemID = @itemId", k, tr);
        c.Execute($";WITH r AS (SELECT i.SortNo, ROW_NUMBER() OVER (ORDER BY i.SortNo, i.ItemID) AS n FROM PC.WoItems i WHERE i.PlanID = @planId AND {Vis}) UPDATE r SET SortNo = n", k, tr);
        tr.Commit();
        return hard;
    }

    public void Reorder(int planId, IList<int> ids)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        for (int n = 0; n < ids.Count; n++) c.Execute("UPDATE PC.WoItems SET SortNo = @n WHERE ItemID = @id AND PlanID = @planId", new { n = n + 1, id = ids[n], planId }, tr);
        tr.Commit();
    }

    public List<int> ItemIds(int planId, DateTime month)
    {
        using var c = Conn();
        return c.Query<int>($"SELECT ItemID FROM PC.WoItems i WHERE i.PlanID = @planId AND {Vis}", new { planId, m = month.Date }).ToList();
    }

    // W/O status is re-checked inside the transaction (row lock) so a concurrent SEND cannot be overwritten; MERGE + HOLDLOCK = no duplicate key on concurrent inserts
    // user writes: an ST cell saved here is IsManual = 1 (AUTO never overwrites it); null qty deletes the cell (ST: AUTO refills it on the next sync)
    public void SaveCells(int planId, DateTime month, int seq, IEnumerable<(int ItemId, string RowKey, int Day, decimal? Qty)> cells)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        var st = c.QueryFirstOrDefault<string>("SELECT [Status] FROM PC.WoMonths WITH (UPDLOCK, HOLDLOCK) WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq", new { planId, m = month.Date, seq }, tr);
        if (seq > 1 && st == null) throw new InvalidOperationException("ไม่พบ W/O นี้ (อาจถูกลบไปแล้ว)");
        if (!WorkOrderFollowRules.Editable(st)) throw new InvalidOperationException("W/O นี้ส่งขออนุมัติแล้ว (SENT / APPROVED) แก้ไขไม่ได้");
        foreach (var x in cells)
        {
            if (x.Qty == null) { c.Execute("DELETE FROM PC.WoCells WHERE ItemID = @ItemId AND MonthStart = @m AND WoSeq = @seq AND RowKey = @RowKey AND [Day] = @Day", new { x.ItemId, m = month.Date, seq, x.RowKey, x.Day }, tr); continue; }
            c.Execute(@"MERGE PC.WoCells WITH (HOLDLOCK) AS t USING (SELECT @ItemId AS ItemID, @m AS MonthStart, @seq AS WoSeq, @RowKey AS RowKey, @Day AS [Day]) AS s
                ON t.ItemID = s.ItemID AND t.MonthStart = s.MonthStart AND t.WoSeq = s.WoSeq AND t.RowKey = s.RowKey AND t.[Day] = s.[Day]
                WHEN MATCHED THEN UPDATE SET Qty = @Qty, IsManual = @man
                WHEN NOT MATCHED THEN INSERT (ItemID, MonthStart, WoSeq, RowKey, [Day], Qty, IsManual) VALUES (@ItemId, @m, @seq, @RowKey, @Day, @Qty, @man);",
                new { x.ItemId, m = month.Date, seq, x.RowKey, x.Day, Qty = Math.Round(x.Qty.Value, 3), man = x.RowKey == "ST" }, tr);
        }
        tr.Commit();
    }

    // ---- AUTO rows (per user switch in Nexus.UserSettings 'WOF_AUTO', default ON since นนท์ 2026-12-01: "Auto เสมอ") · fills W/O #1 only
    //      manual cells are never overwritten, so ON by default is safe · a user can still switch it off
    public bool AutoOn(string uid) => UserSettings.Get(uid, "WOF_AUTO", "1") == "1";
    public void SetAuto(string uid, bool on) => UserSettings.Set(uid, "WOF_AUTO", on ? "1" : "0");

    // PROD_D / PROD_N = actual EDP pieces (cards with IS_DONE = 1 = "Mark" pressed; PLH_DATE, not entry time), only days with data are written (as before).
    // ST = daily scan IN of stock STORE-FG only: non-manual ST cells are made equal to it (stale ones removed), manual ST cells are never touched.
    public (int Prod, int St) SyncAuto(int planId, DateTime month, List<ItemRow> items, string prodSource)
    {
        var byPart = items.Where(i => i.PartId != null).GroupBy(i => i.PartId.Value).ToDictionary(g => g.Key, g => g.Select(i => i.ItemId).ToList());
        if (byPart.Count == 0) return (0, 0);
        var parts = byPart.Keys.ToList();
        var m = month.Date;
        using var c = Conn();
        var edp = prodSource != "EDP" ? new List<(int PartId, DateTime D, string Shift, decimal Q)>() : c.Query<(int PartId, DateTime D, string Shift, decimal Q)>(@"SELECT d.PT_ID, h.PLH_DATE, h.SHIFT, SUM(ISNULL(d.QTY_ACT, 0))
            FROM EDP.PlanCards d JOIN EDP.PlanHeaders h ON h.PLH_ID = d.PLH_ID
            WHERE d.PT_ID IN @parts AND ISNULL(d.IS_DONE, 0) = 1 AND h.PLH_DATE >= @m AND h.PLH_DATE < DATEADD(month, 1, @m) AND h.SHIFT IN ('D', 'N', 'DAY', 'NIGHT')  -- EDP stores DAY / NIGHT
            GROUP BY d.PT_ID, h.PLH_DATE, h.SHIFT", new { parts, m }).ToList();
        // FG registers its own part rows: a scan counts for the plan part with the same PartID or the same Product Code
        var scan = c.Query<(int PartId, DateTime D, decimal Q)>(@"SELECT pp.PartID, CAST(t.TransactionDate AS date), SUM(t.Quantity)
            FROM Nexus.ScanTransactions t WITH (NOLOCK) JOIN Nexus.Stocks s ON s.StockID = t.StockID AND s.StockCode = @fg
            JOIN Nexus.Parts sp WITH (NOLOCK) ON sp.PartID = t.PartID
            JOIN Nexus.Parts pp WITH (NOLOCK) ON pp.PartID IN @parts AND (pp.PartID = t.PartID OR (pp.PartCode = sp.PartCode AND NULLIF(LTRIM(RTRIM(pp.PartCode)), '') IS NOT NULL AND pp.PartCode <> '-'))
            WHERE t.TransactionType = 'IN' AND ISNULL(t.IsCancelled, 0) = 0 AND t.TransactionDate >= @m AND t.TransactionDate < DATEADD(month, 1, @m)
            GROUP BY pp.PartID, CAST(t.TransactionDate AS date)", new { parts, m, fg = WorkOrderFollowRules.FgStockCode }).ToList();
        var prod = new List<(int, string, int, decimal?)>();
        foreach (var x in edp) foreach (var id in byPart[x.PartId]) prod.Add((id, x.Shift is "D" or "DAY" ? "PROD_D" : "PROD_N", x.D.Day, x.Q));
        if (prod.Count > 0) SaveCells(planId, month, 1, prod);

        var fg = new Dictionary<(int, int), decimal>();
        foreach (var x in scan) foreach (var id in byPart[x.PartId]) fg[(id, x.D.Day)] = x.Q;
        var ids = byPart.Values.SelectMany(v => v).Distinct().ToList();
        c.Open();
        using var tr = c.BeginTransaction();
        var st = c.QueryFirstOrDefault<string>("SELECT [Status] FROM PC.WoMonths WITH (UPDLOCK, HOLDLOCK) WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = 1", new { planId, m }, tr);
        if (!WorkOrderFollowRules.Editable(st)) throw new InvalidOperationException("W/O นี้ส่งขออนุมัติแล้ว (SENT / APPROVED) แก้ไขไม่ได้");
        var existing = c.Query<(int ItemId, int Day, decimal Qty, bool Manual)>("SELECT ItemID, CAST([Day] AS INT), Qty, IsManual FROM PC.WoCells WITH (UPDLOCK, HOLDLOCK) WHERE ItemID IN @ids AND MonthStart = @m AND WoSeq = 1 AND RowKey = 'ST'", new { ids, m }, tr);
        var (up, del) = WorkOrderFollowRules.StSync(existing, fg);
        foreach (var d in del) c.Execute("DELETE FROM PC.WoCells WHERE ItemID = @ItemId AND MonthStart = @m AND WoSeq = 1 AND RowKey = 'ST' AND [Day] = @Day AND IsManual = 0", new { d.ItemId, m, d.Day }, tr);
        foreach (var u in up)
            c.Execute(@"MERGE PC.WoCells WITH (HOLDLOCK) AS t USING (SELECT @ItemId AS ItemID, @m AS MonthStart, @Day AS [Day]) AS s
                ON t.ItemID = s.ItemID AND t.MonthStart = s.MonthStart AND t.WoSeq = 1 AND t.RowKey = 'ST' AND t.[Day] = s.[Day]
                WHEN MATCHED AND t.IsManual = 0 THEN UPDATE SET Qty = @Qty
                WHEN NOT MATCHED THEN INSERT (ItemID, MonthStart, WoSeq, RowKey, [Day], Qty, IsManual) VALUES (@ItemId, @m, 1, 'ST', @Day, @Qty, 0);",
                new { u.ItemId, m, u.Day, Qty = Math.Round(u.Qty, 3) }, tr);
        tr.Commit();
        return (prod.Count, up.Count + del.Count);
    }

    // per plan sums of one month (dashboard / plan cards) = every W/O of the month added together (no WoSeq filter)
    public List<WoSums> Sums(DateTime month, IEnumerable<int> planIds)
    {
        var l = planIds.ToList(); if (l.Count == 0) return new();
        using var c = Conn();
        return c.Query<WoSums>(@"SELECT p.PlanID AS PlanId, p.CustomerCode,
                ISNULL(SUM(CASE WHEN k.RowKey = 'PL' THEN k.Qty END), 0) AS Pl, ISNULL(SUM(CASE WHEN k.RowKey = 'OR' THEN k.Qty END), 0) AS [Or],
                ISNULL(SUM(CASE WHEN k.RowKey = 'ORDER' THEN k.Qty END), 0) AS [Order], ISNULL(SUM(CASE WHEN k.RowKey = 'PROD_D' THEN k.Qty END), 0) AS ProdD,
                ISNULL(SUM(CASE WHEN k.RowKey = 'PROD_N' THEN k.Qty END), 0) AS ProdN, ISNULL(SUM(CASE WHEN k.RowKey = 'DEL' THEN k.Qty END), 0) AS Del
            FROM PC.WoPlans p LEFT JOIN PC.WoItems i ON i.PlanID = p.PlanID AND (i.FromMonth IS NULL OR i.FromMonth <= @m) AND (i.ToMonth IS NULL OR i.ToMonth >= @m) LEFT JOIN PC.WoCells k ON k.ItemID = i.ItemID AND k.MonthStart = @m
            WHERE p.PlanID IN @l GROUP BY p.PlanID, p.CustomerCode", new { l, m = month.Date }).ToList();
    }

    // ---- flow (SETUP FLOW)
    public List<WoFlowRow> Flow()
    {
        using var c = Conn();
        return c.Query<WoFlowRow>("SELECT StepNo, Title, UserID AS UserId FROM PC.Flows WHERE FlowKey = @k ORDER BY StepNo, UserID", new { k = WorkOrderFollowRules.FlowKey }).ToList();
    }

    public void SaveFlow(IEnumerable<(int Step, string Title, List<string> Users)> steps)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        c.Execute("DELETE FROM PC.Flows WHERE FlowKey = @k", new { k = WorkOrderFollowRules.FlowKey }, tr);
        foreach (var s in steps)
            foreach (var u in s.Users)
                c.Execute("INSERT INTO PC.Flows (FlowKey, StepNo, Title, UserID) VALUES (@k, @step, @title, @u)", new { k = WorkOrderFollowRules.FlowKey, step = s.Step, title = s.Title, u }, tr);
        tr.Commit();
    }

    // ---- send / approve / reject (per W/O)
    public List<WoApproval> Approvals(int planId, DateTime month, int seq)
    {
        using var c = Conn();
        return c.Query<WoApproval>("SELECT StepNo, [Status], SignedBy, SignedAt, Remark FROM PC.WoApprovals WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq ORDER BY StepNo", new { planId, m = month.Date, seq }).ToList();
    }

    const string StaleMsg = "สถานะเปลี่ยนแล้ว กรุณาโหลดใหม่";

    // under row lock: W/O must still be SENT and `step` still the lowest PENDING one, else someone else acted first
    static void LockSent(SqlConnection c, SqlTransaction tr, int planId, DateTime month, int seq, int step)
    {
        var k = new { planId, m = month.Date, seq };
        var st = c.QueryFirstOrDefault<string>("SELECT [Status] FROM PC.WoMonths WITH (UPDLOCK, HOLDLOCK) WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq", k, tr);
        var cur = c.ExecuteScalar<int?>("SELECT MIN(StepNo) FROM PC.WoApprovals WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq AND [Status] = 'PENDING'", k, tr);
        if (st != "SENT" || cur != step) throw new InvalidOperationException(StaleMsg);
    }

    // DRAFT / REJECTED -> SENT with a fresh approval row per flow step
    public void Send(int planId, DateTime month, int seq, string by, IEnumerable<int> steps)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        var k = new { planId, m = month.Date, seq, by };
        var st = c.QueryFirstOrDefault<string>("SELECT [Status] FROM PC.WoMonths WITH (UPDLOCK, HOLDLOCK) WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq", k, tr);
        if (st == null || !WorkOrderFollowRules.Editable(st)) throw new InvalidOperationException(StaleMsg);
        c.Execute("DELETE FROM PC.WoApprovals WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq", k, tr);
        if (c.Execute("UPDATE PC.WoMonths SET [Status] = 'SENT', SentBy = @by, SentAt = SYSDATETIME() WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq AND [Status] IN ('DRAFT','REJECTED')", k, tr) != 1) throw new InvalidOperationException(StaleMsg);
        foreach (var s in steps) c.Execute("INSERT INTO PC.WoApprovals (PlanID, MonthStart, WoSeq, StepNo) VALUES (@planId, @m, @seq, @s)", new { planId, m = month.Date, seq, s }, tr);
        tr.Commit();
    }

    // sign the current step; last step -> W/O APPROVED
    public bool Sign(int planId, DateTime month, int seq, int step, string uid, string remark, bool last)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        LockSent(c, tr, planId, month, seq, step);
        int n = c.Execute("UPDATE PC.WoApprovals SET [Status] = 'SIGNED', SignedBy = @uid, SignedAt = SYSDATETIME(), Remark = @remark WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq AND StepNo = @step AND [Status] = 'PENDING'",
            new { planId, m = month.Date, seq, step, uid, remark }, tr);
        if (n > 0 && last) c.Execute("UPDATE PC.WoMonths SET [Status] = 'APPROVED' WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq AND [Status] = 'SENT'", new { planId, m = month.Date, seq }, tr);
        tr.Commit();
        return n > 0;
    }

    public bool Reject(int planId, DateTime month, int seq, int step, string uid, string remark)
    {
        using var c = Conn(); c.Open();
        using var tr = c.BeginTransaction();
        LockSent(c, tr, planId, month, seq, step);
        int n = c.Execute("UPDATE PC.WoApprovals SET [Status] = 'REJECTED', SignedBy = @uid, SignedAt = SYSDATETIME(), Remark = @remark WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq AND StepNo = @step AND [Status] = 'PENDING'",
            new { planId, m = month.Date, seq, step, uid, remark }, tr);
        if (n > 0) c.Execute("UPDATE PC.WoMonths SET [Status] = 'REJECTED' WHERE PlanID = @planId AND MonthStart = @m AND WoSeq = @seq AND [Status] = 'SENT'", new { planId, m = month.Date, seq }, tr);
        tr.Commit();
        return n > 0;
    }

    // my pending: W/O SENT, my step is the lowest PENDING one and I am in that flow step
    public List<WoQueueRow> Queue(string uid)
    {
        using var c = Conn();
        return c.Query<WoQueueRow>(@"SELECT a.PlanID AS PlanId, a.MonthStart, CAST(a.WoSeq AS INT) AS Seq, a.StepNo, f.Title, p.CustomerName, m.WorkOrderNo, m.SentBy, m.SentAt
            FROM PC.WoApprovals a
            JOIN PC.WoMonths m ON m.PlanID = a.PlanID AND m.MonthStart = a.MonthStart AND m.WoSeq = a.WoSeq AND m.[Status] = 'SENT'
            JOIN PC.WoPlans p ON p.PlanID = a.PlanID AND p.IsDeleted = 0
            JOIN PC.Flows f ON f.FlowKey = 'WOF' AND f.StepNo = a.StepNo AND f.UserID = @uid
            WHERE a.[Status] = 'PENDING' AND a.StepNo = (SELECT MIN(x.StepNo) FROM PC.WoApprovals x WHERE x.PlanID = a.PlanID AND x.MonthStart = a.MonthStart AND x.WoSeq = a.WoSeq AND x.[Status] = 'PENDING')
            ORDER BY m.SentAt", new { uid }).ToList();
    }
}
