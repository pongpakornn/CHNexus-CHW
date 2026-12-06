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
    public sealed record StepIn(string KanbanType, string Machine, string Material, string PartB, string Process, string Output, string Condition, string Remark, List<LineIn> Lines);

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    public static bool Ready() => DbSchema.HasBom;

    private const string PartSql = "COALESCE(NULLIF(LTRIM(RTRIM(p.PartA)), ''), NULLIF(LTRIM(RTRIM(p.PartB)), ''))";

    // ---------------------------------------------------------------- pure validation (unit tested)
    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s; }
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
            var c = new StepIn(Text(s.KanbanType, 20)?.ToUpperInvariant(), Text(s.Machine, 100), Text(s.Material, 100), Text(s.PartB, 100), Text(s.Process, 100), o,
                               Text(s.Condition, 1000), Text(s.Remark, 500), new());
            string bad = Over(c.KanbanType, 20, "KANBAN TYPE") ?? Over(c.Machine, 100, "MACHINE") ?? Over(c.Material, 100, "MATERIAL") ?? Over(c.PartB, 100, "PART B")
                ?? Over(c.Process, 100, "PROCESS") ?? Over(c.Condition, 1000, "CONDITION") ?? Over(c.Remark, 500, "REMARK");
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
                                 b.IsActive AS isActive, b.Remark AS remark, ISNULL(b.UpdatedAt, b.CreatedAt) AS updatedAt, ISNULL(u.FullName, ISNULL(b.UpdatedBy, b.CreatedBy)) AS updatedBy
                          FROM Bom.Products b JOIN Nexus.Parts p ON p.PartID = b.PartID
                          LEFT JOIN Nexus.Users u ON u.UserID = ISNULL(b.UpdatedBy, b.CreatedBy)
                          ORDER BY 3, 4, 5").ToList();
    }

    public sealed record Head(int Id, int PartId, string Customer, string PartA, string PartNo, string PartName, string Remark, bool IsActive);

    public Head One(int id)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<Head>($@"SELECT b.BomID AS Id, b.PartID AS PartId, ISNULL(NULLIF(b.Customer, N''), ISNULL(LTRIM(RTRIM(p.Customer)), N'')) AS Customer,
                                 ISNULL({PartSql}, N'') AS PartA, ISNULL(LTRIM(RTRIM(p.PartNumber)), N'') AS PartNo, ISNULL(LTRIM(RTRIM(p.Description)), N'') AS PartName,
                                 b.Remark, b.IsActive
                          FROM Bom.Products b JOIN Nexus.Parts p ON p.PartID = b.PartID WHERE b.BomID = @id", new { id });
    }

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
    public object Routing(int id)
    {
        using var c = Conn();
        var steps = c.Query(@"SELECT StepID AS id, SeqNo AS seqNo, KanbanType AS kanbanType, Machine AS machine, Material AS material, PartB AS partB, Process AS process,
                                     Output AS [output], Condition AS condition, Remark AS remark FROM Bom.Steps WHERE BomID = @id ORDER BY SeqNo, StepID", new { id }).ToList();
        var lines = c.Query<(int StepID, int LineID, int SeqNo, string Detail)>(@"SELECT l.StepID, l.LineID, l.SeqNo, l.Detail FROM Bom.StepLines l JOIN Bom.Steps s ON s.StepID = l.StepID
                                     WHERE s.BomID = @id ORDER BY l.SeqNo, l.LineID", new { id }).ToLookup(x => x.StepID);
        return steps.Select(s => new
        {
            s.id, s.seqNo, s.kanbanType, s.machine, s.material, s.partB, s.process, s.output, s.condition, s.remark,
            lines = lines[(int)s.id].Select(l => new { id = l.LineID, seqNo = l.SeqNo, detail = l.Detail }).ToList(),
        }).ToList();
    }

    public object Options()
    {
        using var c = Conn();
        var types = DbSchema.HasKanbanType
            ? c.Query("SELECT Code AS code, NameTh AS name FROM Kanban.KanbanTypes WHERE IsActive = 1 ORDER BY SortOrder, Code").ToList()
            : new List<dynamic>();
        // MASTER DATA › Machine Information (Master.Machines: code + name), active only
        var machines = c.Query("SELECT MachineCode AS code, ISNULL(NULLIF(LTRIM(RTRIM(MachineName)), N''), MachineCode) AS name FROM Master.Machines WHERE Status = 'ACTIVE' ORDER BY MachineCode").ToList();
        return new { kanbanTypes = types, machines };
    }

    /// <summary>delete old steps + insert new ones in ONE transaction (SeqNo = array order); re-checks the BOM still exists under UPDLOCK</summary>
    public bool SaveRouting(int id, List<StepIn> steps, string uid)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        if (c.ExecuteScalar<int>("SELECT COUNT(1) FROM Bom.Products WITH (UPDLOCK, HOLDLOCK) WHERE BomID = @id", new { id }, tx) == 0) return false;
        c.Execute("DELETE FROM Bom.Steps WHERE BomID = @id", new { id }, tx);   // lines cascade
        int seq = 0;
        foreach (var s in steps)
        {
            int stepId = c.QuerySingle<int>(@"INSERT INTO Bom.Steps (BomID, SeqNo, KanbanType, Machine, Material, PartB, Process, Output, Condition, Remark)
                                              OUTPUT INSERTED.StepID VALUES (@id, @seq, @KanbanType, @Machine, @Material, @PartB, @Process, @Output, @Condition, @Remark)",
                                            new { id, seq = ++seq, s.KanbanType, s.Machine, s.Material, s.PartB, s.Process, s.Output, s.Condition, s.Remark }, tx);
            int ln = 0;
            foreach (var l in s.Lines) c.Execute("INSERT INTO Bom.StepLines (StepID, SeqNo, Detail) VALUES (@stepId, @seq, @detail)", new { stepId, seq = ++ln, detail = l.Detail }, tx);
        }
        c.Execute("UPDATE Bom.Products SET UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE BomID = @id", new { id, uid }, tx);
        tx.Commit();
        return true;
    }
}
