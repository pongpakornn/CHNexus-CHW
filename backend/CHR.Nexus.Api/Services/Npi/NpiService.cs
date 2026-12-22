using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// who is calling (rights from UserSession) - the service enforces R4 / R5 / R8 with it
public sealed record NpiActor(string Uid, bool CanEdit, bool CanApprove, bool IsAdmin, bool CanDelete = false);

// NPI core: projects, lookups, SPTT tasks (R1-R9), history, files, review queue, setup (PLAN-npi sections 2-4 + 9)
//   Thai InvalidOperationException = 400 · UnauthorizedAccessException = 403 · NpiConflictException = 409 (Ver changed)
public sealed class NpiService
{
    static SqlConnection Conn() => new(GlobalConfig.ConnStr);
    static InvalidOperationException Bad(string thai) => new(thai);
    static UnauthorizedAccessException NoRight(string thai) => new(thai);
    static string Trim(string s, int max, string field)
    {
        s = (s ?? "").Trim();
        if (s.Length > max) throw Bad($"{field} ยาวเกิน {max} ตัวอักษร");
        return s.Length == 0 ? null : s;
    }

    // ---------------------------------------------------------------- names
    public Dictionary<string, string> Names(IEnumerable<string> ids)
    {
        var list = ids.Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (list.Count == 0) return d;
        using var c = Conn();
        foreach (var chunk in list.Chunk(1000))
            foreach (var r in c.Query<(string Id, string Name)>("SELECT UserID, FullName FROM Nexus.Users WHERE UserID IN @ids", new { ids = chunk }))
                d[r.Id] = string.IsNullOrWhiteSpace(r.Name) ? r.Id : r.Name;
        return d;
    }
    static string N(Dictionary<string, string> d, string id) => id == null ? null : d.GetValueOrDefault(id, id);

    // ---------------------------------------------------------------- lookups
    public object Lookups()
    {
        using var c = Conn();
        var customers = c.Query("SELECT CustomerCode AS code, CustomerName AS name FROM Master.Customers WHERE ISNULL(IsActive, 1) = 1 ORDER BY CustomerCode").ToList();
        // never select the password columns
        var users = ActiveUsers(c);
        var positions = c.Query<string>("SELECT Name FROM Nexus.UserOrgOptions WHERE Kind = 'POSITION' ORDER BY SortNo").ToList();
        return new
        {
            customers,
            users,
            leaders = Leaders(users),
            responders = Responders(c, users),
            positions,
            depts = NpiRules.Depts,
            symbols = Symbols(c)
        };
    }

    // never select the password columns
    static List<NpiUserOpt> ActiveUsers(SqlConnection c, SqlTransaction tx = null, string onlyUid = null) =>
        c.Query<NpiUserOpt>(@"SELECT UserID, FullName, Position, Department, Section, Division FROM Nexus.Users
                              WHERE ISNULL(IsLocked, 0) = 0 AND ISNULL(Department, N'') <> N'STATION' AND (@onlyUid IS NULL OR UserID = @onlyUid) ORDER BY FullName", new { onlyUid }, tx).ToList();

    // LEADER pool = every manager / head (PLAN-npi-2 A) - the same set the picker shows and the API enforces
    static List<NpiUserOpt> Leaders(List<NpiUserOpt> users) => users.Where(u => NpiRules.IsLeaderCandidate(u.Position)).ToList();

    // RESPONSE POOL (script 193): active rows; table missing (script not run yet) = empty pool = every head
    internal static List<(string Kind, string Value)> Pool(SqlConnection c, SqlTransaction tx = null) =>
        c.ExecuteScalar<int?>("SELECT 1 WHERE OBJECT_ID(N'NPI.ResponsePool', N'U') IS NOT NULL", transaction: tx) == null
            ? new() : c.Query<NpiPoolItem>("SELECT Kind, Value FROM NPI.ResponsePool WHERE IsActive = 1", transaction: tx).Select(x => (x.Kind, x.Value)).ToList();
    static List<NpiUserOpt> Responders(SqlConnection c, List<NpiUserOpt> users, SqlTransaction tx = null)
    {
        var pool = Pool(c, tx);
        return users.Where(u => NpiRules.IsResponder(u.Division, u.Section, u.Department, u.Position, pool)).ToList();
    }

    static List<NpiSymbolRow> Symbols(SqlConnection c) =>
        c.Query<NpiSymbolRow>("SELECT Code, Label, LabelTh, Shape, Color, SortNo, AtRiskDays FROM NPI.StatusSymbols ORDER BY SortNo").ToList();
    public List<NpiSymbolRow> Symbols() { using var c = Conn(); return Symbols(c); }
    static int AtRiskDays(SqlConnection c, SqlTransaction tx = null) =>
        c.ExecuteScalar<int?>("SELECT AtRiskDays FROM NPI.StatusSymbols WHERE Code = 'AT_RISK'", transaction: tx) ?? NpiPrepRules.DefaultAtRiskDays;

    // ---------------------------------------------------------------- projects
    const string ProjectSql = @"
        SELECT p.ProjectID, p.ProjectName, p.Description, p.ProjectType, p.CustomerCode, cu.CustomerName, p.ModelCode, p.LeaderUserID,
               p.StartDate, p.EndDate, p.Status, p.TargetSpttPct, p.TargetPrepPn, p.TargetAccuracyNg, p.ImageFileName, p.UpdatedAt, p.UpdatedBy,
               CAST(CASE WHEN k.n = 0 THEN 0 ELSE ROUND(k.a * 100.0 / k.n, 1) END AS DECIMAL(5,1)) AS SpttPct
        FROM NPI.Projects p
        OUTER APPLY (SELECT TOP 1 CustomerName FROM Master.Customers c WHERE c.CustomerCode = p.CustomerCode) cu
        OUTER APPLY (SELECT COUNT(*) AS n, ISNULL(SUM(CASE WHEN t.Status = 'ACCEPTED' THEN 1 ELSE 0 END), 0) AS a
                     FROM NPI.Tasks t WHERE t.ProjectID = p.ProjectID AND t.IsDeleted = 0) k
        WHERE p.IsDeleted = 0";

    public List<NpiProjectRow> Projects(string customer, int? projectId = null)
    {
        using var c = Conn();
        var rows = c.Query<NpiProjectRow>(ProjectSql + " AND (@customer IS NULL OR p.CustomerCode = @customer) AND (@projectId IS NULL OR p.ProjectID = @projectId) ORDER BY p.CustomerCode, p.ProjectName",
                                          new { customer = string.IsNullOrWhiteSpace(customer) ? null : customer.Trim(), projectId }).ToList();
        if (rows.Count == 0) return rows;
        var members = c.Query<(int Pid, string Uid)>("SELECT ProjectID, UserID FROM NPI.ProjectMembers WHERE ProjectID IN @ids ORDER BY UserID", new { ids = rows.Select(r => r.ProjectID) }).ToList();
        var names = Names(rows.Select(r => r.LeaderUserID).Concat(rows.Select(r => r.UpdatedBy)).Concat(members.Select(m => m.Uid)));
        foreach (var r in rows)
        {
            r.LeaderName = N(names, r.LeaderUserID);
            r.UpdatedByName = N(names, r.UpdatedBy);
            r.MemberUserIDs = members.Where(m => m.Pid == r.ProjectID).Select(m => m.Uid).ToList();
            r.MemberNames = r.MemberUserIDs.Select(u => N(names, u)).ToList();
        }
        return rows;
    }

    public NpiProjectRow Project(int id) => Projects(null, id).FirstOrDefault() ?? throw Bad("ไม่พบโครงการนี้");

    (NpiProjectIn P, List<string> Members) CleanProject(SqlConnection c, NpiProjectIn p, string storedLeader = null)
    {
        if (p == null) throw Bad("ไม่มีข้อมูลโครงการ");
        p.ProjectName = Trim(p.ProjectName, 200, "ชื่อโครงการ") ?? throw Bad("กรุณากรอกชื่อโครงการ");
        p.Description = Trim(p.Description, 1000, "รายละเอียด");
        p.ProjectType = (p.ProjectType ?? "").Trim().ToUpperInvariant();
        if (!NpiRules.ProjectTypes.Contains(p.ProjectType)) throw Bad("กรุณาเลือกประเภทโครงการ");
        p.CustomerCode = Trim(p.CustomerCode, 50, "ลูกค้า") ?? throw Bad("กรุณาเลือกลูกค้า");
        if (c.ExecuteScalar<int?>("SELECT TOP 1 1 FROM Master.Customers WHERE CustomerCode = @CustomerCode", new { p.CustomerCode }) == null) throw Bad("ไม่พบลูกค้านี้ใน Master Data");
        p.ModelCode = Trim(p.ModelCode, 50, "MODEL");
        p.LeaderUserID = Trim(p.LeaderUserID, 50, "หัวหน้าโครงการ") ?? throw Bad("กรุณาเลือกหัวหน้าโครงการ");
        var members = (p.MemberUserIDs ?? new()).Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (members.Count == 0) throw Bad("กรุณาเลือกสมาชิกอย่างน้อย 1 คน");
        if (members.Count > 100) throw Bad("สมาชิกได้ไม่เกิน 100 คน");
        var all = members.Append(p.LeaderUserID).ToList();
        var found = c.Query<string>("SELECT UserID FROM Nexus.Users WHERE UserID IN @all", new { all }).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var missing = all.Where(u => !found.Contains(u)).Distinct().ToList();
        if (missing.Count > 0) throw Bad("ไม่พบผู้ใช้ " + string.Join(", ", missing));
        // same rule for everyone, NpiAdmin included; only on a new / changed leader so an old project stays editable after its leader changed position
        if ((storedLeader == null || !Eq(p.LeaderUserID, storedLeader)) && !NpiRules.IsAllowedLeader(p.LeaderUserID, Leaders(ActiveUsers(c)).Select(u => u.UserID)))
            throw Bad("หัวหน้าโครงการต้องเป็นผู้จัดการหรือหัวหน้างาน");
        if (p.StartDate != null && p.EndDate != null && p.EndDate.Value.Date < p.StartDate.Value.Date) throw Bad("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม");
        if (p.TargetSpttPct is < 0 or > 100) throw Bad("เป้า SPTT % ต้องอยู่ระหว่าง 0 - 100");
        if (p.TargetPrepPn is < 0 || p.TargetAccuracyNg is < 0) throw Bad("เป้าต้องไม่ติดลบ");
        return (p, members);
    }

    public int CreateProject(NpiProjectIn input, string uid)
    {
        using var c = Conn(); c.Open();
        var (p, members) = CleanProject(c, input);
        using var tx = c.BeginTransaction();
        int id = c.ExecuteScalar<int>(@"
            INSERT INTO NPI.Projects (ProjectName, Description, ProjectType, CustomerCode, ModelCode, LeaderUserID, StartDate, EndDate,
                                      TargetSpttPct, TargetPrepPn, TargetAccuracyNg, CreatedBy, UpdatedBy)
            VALUES (@ProjectName, @Description, @ProjectType, @CustomerCode, @ModelCode, @LeaderUserID, @StartDate, @EndDate,
                    ISNULL(@TargetSpttPct, 95), @TargetPrepPn, ISNULL(@TargetAccuracyNg, 0), @uid, @uid);
            SELECT CAST(SCOPE_IDENTITY() AS INT)",
            new { p.ProjectName, p.Description, p.ProjectType, p.CustomerCode, p.ModelCode, p.LeaderUserID, p.StartDate, p.EndDate, p.TargetSpttPct, p.TargetPrepPn, p.TargetAccuracyNg, uid }, tx);
        c.Execute("INSERT INTO NPI.ProjectMembers (ProjectID, UserID) VALUES (@id, @u)", members.Select(u => new { id, u }), tx);
        // the standard SPTT task list (active template rows) becomes this project's tasks
        c.Execute(@"INSERT INTO NPI.Tasks (ProjectID, TemplateID, Stage, SectionName, SortNo, TaskTitle, Depts, CreatedBy, UpdatedBy)
                    SELECT @id, TemplateID, Stage, SectionName, SortNo, TaskTitle, Depts, @uid, @uid FROM NPI.TaskTemplates WHERE IsActive = 1", new { id, uid }, tx);
        tx.Commit();
        return id;
    }

    public void UpdateProject(int id, NpiProjectIn input, NpiActor me)
    {
        using var c = Conn(); c.Open();
        var cur = c.QueryFirstOrDefault<(string Leader, string CreatedBy)>("SELECT LeaderUserID, CreatedBy FROM NPI.Projects WHERE ProjectID = @id AND IsDeleted = 0", new { id });
        if (cur.Leader == null) throw Bad("ไม่พบโครงการนี้");
        if (!(me.IsAdmin || me.CanEdit && (Eq(me.Uid, cur.Leader) || Eq(me.Uid, cur.CreatedBy)))) throw NoRight("แก้ไขโครงการได้เฉพาะหัวหน้าโครงการ ผู้สร้าง หรือ NPI ADMIN");
        var (p, members) = CleanProject(c, input, cur.Leader);
        using var tx = c.BeginTransaction();
        c.Execute(@"UPDATE NPI.Projects SET ProjectName = @ProjectName, Description = @Description, ProjectType = @ProjectType, CustomerCode = @CustomerCode,
                        ModelCode = @ModelCode, LeaderUserID = @LeaderUserID, StartDate = @StartDate, EndDate = @EndDate,
                        TargetSpttPct = ISNULL(@TargetSpttPct, TargetSpttPct), TargetPrepPn = @TargetPrepPn, TargetAccuracyNg = ISNULL(@TargetAccuracyNg, TargetAccuracyNg),
                        UpdatedBy = @uid, UpdatedAt = GETDATE()
                    WHERE ProjectID = @id",
            new { id, p.ProjectName, p.Description, p.ProjectType, p.CustomerCode, p.ModelCode, p.LeaderUserID, p.StartDate, p.EndDate, p.TargetSpttPct, p.TargetPrepPn, p.TargetAccuracyNg, uid = me.Uid }, tx);
        c.Execute("DELETE FROM NPI.ProjectMembers WHERE ProjectID = @id AND UserID NOT IN @members", new { id, members }, tx);
        c.Execute(@"INSERT INTO NPI.ProjectMembers (ProjectID, UserID) SELECT @id, @u WHERE NOT EXISTS (SELECT 1 FROM NPI.ProjectMembers WHERE ProjectID = @id AND UserID = @u)",
                  members.Select(u => new { id, u }), tx);
        tx.Commit();
    }

    // NpiAdmin, or DELETE right + Leader / creator (same owners as edit)
    public void DeleteProject(int id, NpiActor me)
    {
        using var c = Conn();
        var cur = c.QueryFirstOrDefault<(string Leader, string CreatedBy)>("SELECT LeaderUserID, CreatedBy FROM NPI.Projects WHERE ProjectID = @id AND IsDeleted = 0", new { id });
        if (cur.Leader == null) throw Bad("ไม่พบโครงการนี้");
        if (!(me.IsAdmin || me.CanDelete && (Eq(me.Uid, cur.Leader) || Eq(me.Uid, cur.CreatedBy)))) throw NoRight("ลบโครงการได้เฉพาะหัวหน้าโครงการ ผู้สร้าง ที่มีสิทธิ์ DELETE หรือ NPI ADMIN");
        if (c.Execute("UPDATE NPI.Projects SET IsDeleted = 1, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE ProjectID = @id AND IsDeleted = 0", new { id, uid = me.Uid }) == 0) throw Bad("ไม่พบโครงการนี้");
    }

    static bool Eq(string a, string b) => !string.IsNullOrWhiteSpace(a) && string.Equals(a.Trim(), b?.Trim(), StringComparison.OrdinalIgnoreCase);

    // header + KPIs (R9) for the project page cards
    public NpiProjectKpi Kpi(int id)
    {
        var project = Project(id);
        var tasks = Tasks(id, null);
        using var c = Conn();
        int risk = AtRiskDays(c);
        var today = DateTime.Today;
        var k = new NpiProjectKpi
        {
            Project = project,
            Stages = Enumerable.Range(1, 4).Select(s =>
            {
                var st = tasks.Where(t => t.Stage == s).ToList();
                int acc = st.Count(t => t.Status == "ACCEPTED");
                return new NpiStageStat { Stage = s, Total = st.Count, Accepted = acc, Pct = NpiRules.Pct(acc, st.Count), Late = st.Count(t => NpiRules.IsLate(t.Status, t.FinishDate, t.ReviseDate, today)) };
            }).ToList(),
            TasksTotal = tasks.Count,
            TasksAccepted = tasks.Count(t => t.Status == "ACCEPTED"),
            OnTime = tasks.Count(t => NpiRules.IsOnTime(t.Status, t.FirstSubmitAt, t.FinishDate, t.ReviseDate)),
            Late = tasks.Count(t => NpiRules.IsLate(t.Status, t.FinishDate, t.ReviseDate, today)),
            AtRisk = tasks.Count(t => NpiRules.IsAtRisk(t.Status, t.FinishDate, t.ReviseDate, today, risk)),
            NotStarted = tasks.Count(t => t.Status == "NOT_STARTED"),
        };
        // PREP P/N ready = every item of every milestone COMPLETED or ON_TIME (R9)
        var prep = c.Query<(int Part, DateTime? Ps, DateTime? Pf, DateTime? Af, string Result, int Progress)>(@"
            SELECT p.NpiPartID, i.PlanStart, i.PlanFinish, i.ActualFinish, i.Result, CAST(ISNULL(i.Progress, 0) AS INT)
            FROM NPI.Parts p LEFT JOIN NPI.PrepItems i ON i.NpiPartID = p.NpiPartID
            WHERE p.ProjectID = @id AND p.IsDeleted = 0", new { id }).GroupBy(x => x.Part).ToList();
        k.PrepPnTotal = prep.Count;
        k.PrepPnDone = prep.Count(g => g.All(x => NpiPrepRules.Symbol(today, x.Ps, x.Pf, x.Af, x.Result, x.Progress, risk) is "COMPLETED" or "ON_TIME"));
        // ACCURACY per part: the latest measured stage decides (none measured = WAITING)
        var order = new[] { "CV", "SKK", "1A", "MPT", "QCS" };
        var acc = c.Query<(int Part, string Stage, decimal Target, decimal? Actual)>(@"
            SELECT p.NpiPartID, a.Stage, a.TargetPct, a.ActualPct FROM NPI.Parts p JOIN NPI.AccuracyChecks a ON a.NpiPartID = p.NpiPartID
            WHERE p.ProjectID = @id AND p.IsDeleted = 0", new { id }).GroupBy(x => x.Part)
            .Select(g => g.Where(x => x.Actual != null).OrderByDescending(x => Array.IndexOf(order, x.Stage)).Select(x => (bool?)(x.Actual >= x.Target)).FirstOrDefault()).ToList();
        k.AccuracyOk = acc.Count(x => x == true);
        k.AccuracyNg = acc.Count(x => x == false);
        k.AccuracyWaiting = acc.Count(x => x == null) + (k.PrepPnTotal - acc.Count);
        return k;
    }

    // ---------------------------------------------------------------- tasks
    static string TaskSql(string hint = "") => $@"
        SELECT t.TaskID, t.ProjectID, t.TemplateID, CAST(t.Stage AS INT) AS Stage, t.SectionName, t.SortNo, t.TaskTitle, t.Depts, t.NpiPartID,
               t.StartDate, t.FinishDate, t.ReviseDate, t.ResponseUserID, CAST(t.Progress AS INT) AS Progress, t.Status, t.RevisionNo,
               (SELECT COUNT(*) FROM NPI.Files f WHERE f.TaskID = t.TaskID AND f.Kind = 'EVIDENCE' AND f.RevisionNo = t.RevisionNo AND f.IsDeleted = 0) AS EvidenceCount,
               (SELECT COUNT(*) FROM NPI.Files f WHERE f.TaskID = t.TaskID AND f.Kind = 'EXAM' AND f.RevisionNo = t.RevisionNo AND f.IsDeleted = 0) AS ExamCount,
               t.LastStatusAt, t.LastStatusBy,
               (SELECT TOP 1 h.Remark FROM NPI.TaskHistory h WHERE h.TaskID = t.TaskID ORDER BY h.HistoryID DESC) AS LastRemark,
               (SELECT TOP 1 h.ByUserID FROM NPI.TaskHistory h WHERE h.TaskID = t.TaskID AND h.Action = 'SUBMIT' ORDER BY h.HistoryID DESC) AS SubmittedBy,
               (SELECT MIN(h.At) FROM NPI.TaskHistory h WHERE h.TaskID = t.TaskID AND h.Action = 'SUBMIT') AS FirstSubmitAt,
               t.Ver
        FROM NPI.Tasks t {hint}
        WHERE t.IsDeleted = 0";

    List<NpiTaskRow> WithNames(List<NpiTaskRow> rows)
    {
        var names = Names(rows.Select(r => r.ResponseUserID).Concat(rows.Select(r => r.LastStatusBy)));
        foreach (var r in rows) { r.ResponseName = N(names, r.ResponseUserID); r.LastStatusByName = N(names, r.LastStatusBy); }
        return rows;
    }

    public List<NpiTaskRow> Tasks(int projectId, int? stage)
    {
        using var c = Conn();
        if (c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Projects WHERE ProjectID = @projectId AND IsDeleted = 0", new { projectId }) == null) throw Bad("ไม่พบโครงการนี้");
        return WithNames(c.Query<NpiTaskRow>(TaskSql() + " AND t.ProjectID = @projectId AND (@stage IS NULL OR t.Stage = @stage) ORDER BY t.Stage, t.SortNo, t.TaskID",
                                             new { projectId, stage }).ToList());
    }

    public NpiTaskRow Task(int taskId)
    {
        using var c = Conn();
        var r = c.QueryFirstOrDefault<NpiTaskRow>(TaskSql() + " AND t.TaskID = @taskId", new { taskId }) ?? throw Bad("ไม่พบงานนี้");
        return WithNames(new List<NpiTaskRow> { r })[0];
    }

    public int AddTask(int projectId, NpiNewTaskIn t, NpiActor me)
    {
        if (t == null) throw Bad("ไม่มีข้อมูลงาน");
        if (t.Stage is < 1 or > 4) throw Bad("กรุณาเลือกขั้น SPTT 1 - 4");
        string title = Trim(t.TaskTitle, 500, "ชื่องาน") ?? throw Bad("กรุณากรอกชื่องาน");
        string section = Trim(t.SectionName, 200, "หัวข้อ") ?? throw Bad("กรุณากรอกหัวข้อ (SECTION)");
        string depts = NpiRules.CleanDepts(t.Depts);
        using var c = Conn(); c.Open();
        using var tx = c.BeginTransaction();
        var p = LockProject(c, tx, projectId);
        // the controller already required NPI ADD; here: only this project's members / leader
        if (!NpiRules.CanWork(me.Uid, true, me.IsAdmin, p.Leader, null, p.Members)) throw NoRight("เพิ่มงานได้เฉพาะสมาชิก / หัวหน้าโครงการ ที่มีสิทธิ์ ADD");
        int id = c.ExecuteScalar<int>(@"INSERT INTO NPI.Tasks (ProjectID, Stage, SectionName, SortNo, TaskTitle, Depts, CreatedBy, UpdatedBy)
            VALUES (@projectId, @Stage, @section, COALESCE(@SortNo, (SELECT ISNULL(MAX(SortNo), 0) + 10 FROM NPI.Tasks WHERE ProjectID = @projectId AND Stage = @Stage)), @title, @depts, @uid, @uid);
            SELECT CAST(SCOPE_IDENTITY() AS INT)", new { projectId, t.Stage, section, t.SortNo, title, depts, uid = me.Uid }, tx);
        Recompute(c, tx, projectId);   // a new task moves COMPLETED back to IN_PROGRESS (R1)
        tx.Commit();
        return id;
    }

    sealed record ProjectLock(string Leader, List<string> Members);
    static ProjectLock LockProject(SqlConnection c, SqlTransaction tx, int projectId)
    {
        string leader = c.ExecuteScalar<string>("SELECT LeaderUserID FROM NPI.Projects WITH (UPDLOCK, HOLDLOCK) WHERE ProjectID = @projectId AND IsDeleted = 0", new { projectId }, tx)
                        ?? throw Bad("ไม่พบโครงการนี้");
        return new ProjectLock(leader, c.Query<string>("SELECT UserID FROM NPI.ProjectMembers WHERE ProjectID = @projectId", new { projectId }, tx).ToList());
    }

    static int ProjectOf(SqlConnection c, SqlTransaction tx, int taskId) =>
        c.ExecuteScalar<int?>("SELECT ProjectID FROM NPI.Tasks WHERE TaskID = @taskId AND IsDeleted = 0", new { taskId }, tx) ?? throw Bad("ไม่พบงานนี้");

    // R8: re-read the task under UPDLOCK, HOLDLOCK and compare Ver (409 when it changed)
    static NpiTaskRow LockTask(SqlConnection c, SqlTransaction tx, int taskId, string ver)
    {
        var r = c.QueryFirstOrDefault<NpiTaskRow>(TaskSql("WITH (UPDLOCK, HOLDLOCK)") + " AND t.TaskID = @taskId", new { taskId }, tx) ?? throw Bad("ไม่พบงานนี้");
        byte[] v;
        try { v = Convert.FromBase64String(ver ?? ""); } catch (FormatException) { v = null; }
        if (v == null || r.Ver == null || !v.AsSpan().SequenceEqual(r.Ver)) throw new NpiConflictException();
        return r;
    }

    // R1: project status follows its tasks on every task write
    static void Recompute(SqlConnection c, SqlTransaction tx, int projectId)
    {
        var st = c.Query<string>("SELECT Status FROM NPI.Tasks WHERE ProjectID = @projectId AND IsDeleted = 0", new { projectId }, tx).ToList();
        c.Execute("UPDATE NPI.Projects SET Status = @s WHERE ProjectID = @projectId AND Status <> @s", new { projectId, s = NpiRules.ProjectStatus(st) }, tx);
    }

    public NpiTaskRow UpdateTask(int taskId, NpiTaskIn t, NpiActor me)
    {
        if (t == null) throw Bad("ไม่มีข้อมูลงาน");
        if (!NpiRules.ProgressSteps.Contains(t.Progress)) throw Bad("ความคืบหน้าต้องเป็น 0 / 25 / 50 / 75 / 100");
        if (t.StartDate != null && t.FinishDate != null && t.FinishDate.Value.Date < t.StartDate.Value.Date) throw Bad("กำหนดเสร็จต้องไม่ก่อนวันเริ่ม");
        string response = Trim(t.ResponseUserID, 50, "ผู้รับผิดชอบ");
        using var c = Conn(); c.Open();
        using var tx = c.BeginTransaction();
        var p = LockProject(c, tx, ProjectOf(c, tx, taskId));   // lock order everywhere: project, then task
        var row = LockTask(c, tx, taskId, t.Ver);
        if (!NpiRules.CanWork(me.Uid, me.CanEdit, me.IsAdmin, p.Leader, row.ResponseUserID, p.Members)) throw NoRight("แก้ไขงานได้เฉพาะสมาชิก / หัวหน้าโครงการ / ผู้รับผิดชอบงาน ที่มีสิทธิ์ EDIT");
        if (NpiRules.IsLocked(row.Status)) throw Bad(row.Status == "SUBMITTED" ? "ส่งตรวจแล้ว รอหัวหน้าอนุมัติ - แก้ไขไม่ได้" : "อนุมัติแล้ว - แก้ไขไม่ได้ (ให้หัวหน้า REOPEN ก่อน)");
        // RESPONSE = the head who approves this task: only the project Leader or NpiAdmin may set / change it
        if (!NpiRules.CanSetResponse(me.Uid, me.IsAdmin, p.Leader, row.ResponseUserID, response))
            throw NoRight("กำหนด / เปลี่ยนผู้รับผิดชอบ (RESPONSE) ได้เฉพาะหัวหน้าโครงการ หรือ NPI ADMIN");
        if (response != null && c.ExecuteScalar<int?>("SELECT 1 FROM Nexus.Users WHERE UserID = @response", new { response }, tx) == null) throw Bad("ไม่พบผู้รับผิดชอบนี้");
        // a CHANGED response must be in the pool; unchanged (old data) is never re-checked
        if (response != null && !string.Equals(response, (row.ResponseUserID ?? "").Trim(), StringComparison.OrdinalIgnoreCase)
            && !Responders(c, ActiveUsers(c, tx, response), tx).Any())
            throw Bad("ผู้รับผิดชอบต้องอยู่ในกลุ่มที่กำหนดใน SETUP › RESPONSE POOL");
        if (t.NpiPartID != null && c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Parts WHERE NpiPartID = @NpiPartID AND ProjectID = @ProjectID AND IsDeleted = 0", new { t.NpiPartID, row.ProjectID }, tx) == null)
            throw Bad("ไม่พบชิ้นงานนี้ในโครงการ");
        string status = NpiRules.StatusAfterEdit(row.Status);
        c.Execute(@"UPDATE NPI.Tasks SET StartDate = @StartDate, FinishDate = @FinishDate, ReviseDate = @ReviseDate, ResponseUserID = @response, Progress = @Progress,
                        NpiPartID = @NpiPartID, Status = @status,
                        LastStatusAt = CASE WHEN @changed = 1 THEN GETDATE() ELSE LastStatusAt END, LastStatusBy = CASE WHEN @changed = 1 THEN @uid ELSE LastStatusBy END,
                        UpdatedBy = @uid, UpdatedAt = GETDATE()
                    WHERE TaskID = @taskId",
            new { taskId, t.StartDate, t.FinishDate, t.ReviseDate, response, Progress = (byte)t.Progress, t.NpiPartID, status, changed = status != row.Status ? 1 : 0, uid = me.Uid }, tx);
        Recompute(c, tx, row.ProjectID);
        tx.Commit();
        return Task(taskId);
    }

    /// <summary>SEND / ACCEPT / REJECT / REOPEN (R2-R6, decision 1). Returns the updated row.</summary>
    public NpiTaskRow Act(int taskId, string action, NpiActionIn a, NpiActor me)
    {
        action = (action ?? "").ToUpperInvariant();
        string remark = Trim(a?.Remark, 1000, "หมายเหตุ");
        using var c = Conn(); c.Open();
        using var tx = c.BeginTransaction();
        var p = LockProject(c, tx, ProjectOf(c, tx, taskId));
        var row = LockTask(c, tx, taskId, a?.Ver);
        string next = NpiRules.Next(row.Status, action) ?? throw Bad($"งานสถานะ {row.Status} ทำรายการ {action} ไม่ได้ กรุณาโหลดใหม่");
        switch (action)
        {
            case "SEND":
                if (!NpiRules.CanWork(me.Uid, me.CanEdit, me.IsAdmin, p.Leader, row.ResponseUserID, p.Members)) throw NoRight("ส่งตรวจได้เฉพาะสมาชิก / หัวหน้าโครงการ / ผู้รับผิดชอบงาน ที่มีสิทธิ์ EDIT");
                var miss = NpiRules.SendMissing(row.StartDate, row.FinishDate, row.ResponseUserID, row.Progress, row.EvidenceCount, row.ExamCount);
                if (miss.Count > 0) throw Bad("ยังส่งตรวจไม่ได้ ขาด: " + string.Join(" · ", miss));
                break;
            case "ACCEPT" or "REJECT" or "REOPEN":
                if (!NpiRules.IsApprover(me.Uid, me.CanApprove, me.IsAdmin, p.Leader, row.ResponseUserID)) throw NoRight("อนุมัติ / ส่งกลับได้เฉพาะหัวหน้าโครงการ หรือหัวหน้าผู้รับผิดชอบงาน ที่มีสิทธิ์ NPI APPROVE");
                if (action != "REOPEN" && NpiRules.IsSelfApproval(me.Uid, row.SubmittedBy)) throw Bad("ผู้ส่งตรวจอนุมัติ / ส่งกลับงานของตัวเองไม่ได้");
                if (action == "ACCEPT" && NpiRules.IsSelfApproval(me.Uid, row.SubmittedBy, c.Query<string>(
                        "SELECT UploadedBy FROM NPI.Files WHERE TaskID = @taskId AND Kind = 'EVIDENCE' AND RevisionNo = @RevisionNo AND IsDeleted = 0", new { taskId, row.RevisionNo }, tx)))
                    throw Bad("ผู้อัปโหลดหลักฐานของรอบนี้อนุมัติงานนี้เองไม่ได้");
                if (action != "ACCEPT" && remark == null) throw Bad(action == "REJECT" ? "กรุณาระบุปัญหา / เหตุผลที่ส่งกลับแก้ไข" : "กรุณาระบุเหตุผลที่เปิดงานใหม่");
                break;
            default: throw Bad("คำสั่งไม่ถูกต้อง");
        }
        string hist = action == "SEND" ? "SUBMIT" : action;
        c.Execute("INSERT INTO NPI.TaskHistory (TaskID, RevisionNo, Action, Remark, Progress, ByUserID) VALUES (@taskId, @RevisionNo, @hist, @remark, @Progress, @uid)",
                  new { taskId, row.RevisionNo, hist, remark, Progress = (byte)row.Progress, uid = me.Uid }, tx);
        c.Execute(@"UPDATE NPI.Tasks SET Status = @next, RevisionNo = RevisionNo + @inc, LastStatusAt = GETDATE(), LastStatusBy = @uid, UpdatedBy = @uid, UpdatedAt = GETDATE()
                    WHERE TaskID = @taskId", new { taskId, next, inc = action == "REJECT" ? 1 : 0, uid = me.Uid }, tx);   // R6: every REJECT = next revision
        Recompute(c, tx, row.ProjectID);
        tx.Commit();
        return Task(taskId);
    }

    public List<NpiHistoryRow> History(int taskId)
    {
        using var c = Conn();
        var rows = c.Query<NpiHistoryRow>(@"SELECT HistoryID, TaskID, RevisionNo, Action, Remark, CAST(Progress AS INT) AS Progress, ByUserID, At
                                            FROM NPI.TaskHistory WHERE TaskID = @taskId ORDER BY HistoryID DESC", new { taskId }).ToList();
        var names = Names(rows.Select(r => r.ByUserID));
        foreach (var r in rows) r.ByName = N(names, r.ByUserID);
        return rows;
    }

    // SUBMITTED tasks I may accept / reject (Leader or Response head; NpiAdmin = all) - never my own SEND
    public List<NpiReviewItem> ReviewQueue(NpiActor me)
    {
        using var c = Conn();
        var rows = c.Query<NpiTaskRow>(TaskSql() + @" AND t.Status = 'SUBMITTED' AND EXISTS (SELECT 1 FROM NPI.Projects p WHERE p.ProjectID = t.ProjectID AND p.IsDeleted = 0
                                                      AND (@admin = 1 OR p.LeaderUserID = @uid OR t.ResponseUserID = @uid))
                                                      ORDER BY t.LastStatusAt", new { uid = me.Uid, admin = me.IsAdmin ? 1 : 0 })
                     .Where(t => !NpiRules.IsSelfApproval(me.Uid, t.SubmittedBy)).ToList();
        WithNames(rows);
        if (rows.Count == 0) return new();
        // only the projects in the queue (runs on every npi live event per approver + the bell)
        var projects = c.Query<(int ProjectID, string ProjectName, string CustomerCode, string CustomerName, string LeaderUserID)>(@"
            SELECT p.ProjectID, p.ProjectName, p.CustomerCode, cu.CustomerName, p.LeaderUserID
            FROM NPI.Projects p
            OUTER APPLY (SELECT TOP 1 CustomerName FROM Master.Customers c WHERE c.CustomerCode = p.CustomerCode) cu
            WHERE p.IsDeleted = 0 AND p.ProjectID IN @ids", new { ids = rows.Select(r => r.ProjectID).Distinct() }).ToDictionary(p => p.ProjectID);
        var names = Names(rows.Select(r => r.SubmittedBy).Concat(projects.Values.Select(p => p.LeaderUserID)));
        return rows.Where(r => projects.ContainsKey(r.ProjectID)).Select(r =>
        {
            var p = projects[r.ProjectID];
            return new NpiReviewItem(r, p.ProjectName, p.CustomerCode, p.CustomerName, N(names, r.SubmittedBy), r.LastStatusAt, p.LeaderUserID, N(names, p.LeaderUserID));
        }).ToList();
    }

    // my sent tasks decided (ACCEPT / REJECT) in the last N days: the decision row whose preceding SUBMIT was mine
    public List<NpiSignResult> SignResults(string uid, int days)
    {
        days = Math.Clamp(days, 1, 30);
        using var c = Conn();
        var rows = c.Query<NpiSignResult>(@"
            SELECT h.HistoryID, h.TaskID, t.ProjectID, p.ProjectName, CAST(t.Stage AS INT) AS Stage, t.TaskTitle, h.RevisionNo, h.Action, h.Remark, h.ByUserID, h.At
            FROM NPI.TaskHistory h
            JOIN NPI.Tasks t ON t.TaskID = h.TaskID AND t.IsDeleted = 0
            JOIN NPI.Projects p ON p.ProjectID = t.ProjectID AND p.IsDeleted = 0
            WHERE h.Action IN ('ACCEPT', 'REJECT') AND h.At >= DATEADD(DAY, -@days, GETDATE())
              AND (SELECT TOP 1 s.ByUserID FROM NPI.TaskHistory s WHERE s.TaskID = h.TaskID AND s.Action = 'SUBMIT' AND s.HistoryID < h.HistoryID ORDER BY s.HistoryID DESC) = @uid
            ORDER BY h.HistoryID DESC", new { uid, days }).ToList();
        var names = Names(rows.Select(r => r.ByUserID));
        foreach (var r in rows) r.ByName = N(names, r.ByUserID);
        return rows;
    }

    // 💬 sign flow in chat (copy of MIN REPORT): SEND -> Leader + Response head · ACCEPT / REJECT -> the sender. Card token [[NPISIGN:<taskId>]].
    //   Called after the write committed; chat failures never undo the action (toast / bell still show it).
    public void NotifySign(string action, NpiTaskRow t, string actor, string remark)
    {
        if (!Nexus.Helpers.DbSchema.HasChat || t == null) return;
        using var c = Conn();
        var p = c.QueryFirstOrDefault<(string Name, string Leader)>("SELECT ProjectName, LeaderUserID FROM NPI.Projects WHERE ProjectID = @ProjectID", new { t.ProjectID });
        if (p.Name == null) return;
        string head = $"{p.Name} · SPTT#{t.Stage} · {t.TaskTitle}";
        List<string> to; string body;
        if (action == "SEND")
        {
            to = NpiRules.SignRecipients(p.Leader, t.ResponseUserID, actor);
            body = $"✍ NPI รออนุมัติ\n{head}\nREV {t.RevisionNo}\n[[NPISIGN:{t.TaskID}]]";
        }
        else
        {
            string r = NpiRules.ResultRecipient(action, t.SubmittedBy, actor);
            if (r == null) return;
            to = new List<string> { r };
            body = action == "ACCEPT"
                ? $"✔ NPI อนุมัติแล้ว\n{head}\nREV {t.RevisionNo}\n[[NPISIGN:{t.TaskID}]]"
                : $"✖ NPI ไม่อนุมัติ: {NpiRules.StripTokens(remark)}\n{head}\nREV {Math.Max(0, t.RevisionNo - 1)}\n[[NPISIGN:{t.TaskID}]]";   // REJECT already moved to the next revision
        }
        var chat = new CHR.Nexus.Api.Web.ChatService();
        foreach (string u in to)
            try { if (chat.UserExists(u)) chat.Send(actor, u, body); }
            catch { /* chat failed: the toast / bell still show it */ }
    }

    // ---------------------------------------------------------------- files
    public List<NpiFileRow> Files(int projectId, int? taskId, int? npiPartId, int? checkId, int? problemId)
    {
        using var c = Conn();
        var rows = c.Query<NpiFileRow>(@"SELECT FileID, ProjectID, TaskID, NpiPartID, ProblemID, CheckID, Kind, RevisionNo, FileName, SizeBytes, UploadedBy, UploadedAt, StoredPath
            FROM NPI.Files WHERE ProjectID = @projectId AND IsDeleted = 0 AND (@taskId IS NULL OR TaskID = @taskId) AND (@npiPartId IS NULL OR NpiPartID = @npiPartId)
              AND (@checkId IS NULL OR CheckID = @checkId) AND (@problemId IS NULL OR ProblemID = @problemId)
            ORDER BY RevisionNo DESC, FileID DESC", new { projectId, taskId, npiPartId, checkId, problemId }).ToList();
        var names = Names(rows.Select(r => r.UploadedBy));
        foreach (var r in rows) r.UploadedByName = N(names, r.UploadedBy);
        return rows;
    }

    public NpiFileRow File(int fileId)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<NpiFileRow>(@"SELECT FileID, ProjectID, TaskID, NpiPartID, ProblemID, CheckID, Kind, RevisionNo, FileName, SizeBytes, UploadedBy, UploadedAt, StoredPath
            FROM NPI.Files WHERE FileID = @fileId AND IsDeleted = 0", new { fileId });
    }

    /// <summary>checks the links + rights, then inserts the row (the bytes are already saved at storedPath). Returns the new FileID.</summary>
    public int AddFile(int projectId, string kind, int? taskId, int? npiPartId, int? problemId, int? checkId, string fileName, string storedPath, long size, NpiActor me)
    {
        using var c = Conn(); c.Open();
        using var tx = c.BeginTransaction();
        var p = LockProject(c, tx, projectId);
        int rev = 0;
        if (kind is "EVIDENCE" or "EXAM" && taskId == null) throw Bad("หลักฐาน / เอกสารผลตรวจ ต้องแนบกับงาน");
        if (taskId != null)
        {
            var t = c.QueryFirstOrDefault<(int Pid, string Status, int Rev, string Response)>(
                "SELECT ProjectID, Status, RevisionNo, ResponseUserID FROM NPI.Tasks WITH (UPDLOCK, HOLDLOCK) WHERE TaskID = @taskId AND IsDeleted = 0", new { taskId }, tx);
            if (t.Status == null || t.Pid != projectId) throw Bad("ไม่พบงานนี้ในโครงการ");
            if (NpiRules.IsLocked(t.Status)) throw Bad("งานนี้ส่งตรวจ / อนุมัติแล้ว แนบไฟล์เพิ่มไม่ได้");
            if (!NpiRules.CanWork(me.Uid, me.CanEdit, me.IsAdmin, p.Leader, t.Response, p.Members)) throw NoRight("แนบไฟล์ได้เฉพาะสมาชิก / หัวหน้าโครงการ / ผู้รับผิดชอบงาน ที่มีสิทธิ์ EDIT");
            rev = t.Rev;
            if (t.Status == "NOT_STARTED")   // R2: the first evidence starts the task
                c.Execute("UPDATE NPI.Tasks SET Status = 'IN_PROGRESS', LastStatusAt = GETDATE(), LastStatusBy = @uid, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE TaskID = @taskId",
                          new { taskId, uid = me.Uid }, tx);
        }
        else if (!me.IsAdmin && !me.CanEdit) throw NoRight("ต้องมีสิทธิ์ EDIT ของ NPI");
        if (npiPartId != null && c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Parts WHERE NpiPartID = @npiPartId AND ProjectID = @projectId AND IsDeleted = 0", new { npiPartId, projectId }, tx) == null)
            throw Bad("ไม่พบชิ้นงานนี้ในโครงการ");
        if (problemId != null && c.ExecuteScalar<int?>("SELECT 1 FROM NPI.Problems WHERE ProblemID = @problemId AND ProjectID = @projectId AND IsDeleted = 0", new { problemId, projectId }, tx) == null)
            throw Bad("ไม่พบปัญหานี้ในโครงการ");
        if (checkId != null && c.ExecuteScalar<int?>(@"SELECT 1 FROM NPI.AccuracyChecks a JOIN NPI.Parts p ON p.NpiPartID = a.NpiPartID
                                                     WHERE a.CheckID = @checkId AND p.ProjectID = @projectId AND p.IsDeleted = 0", new { checkId, projectId }, tx) == null)
            throw Bad("ไม่พบแถว Part Accuracy นี้ในโครงการ");
        int id = c.ExecuteScalar<int>(@"INSERT INTO NPI.Files (ProjectID, TaskID, NpiPartID, ProblemID, CheckID, Kind, RevisionNo, FileName, StoredPath, SizeBytes, UploadedBy)
            VALUES (@projectId, @taskId, @npiPartId, @problemId, @checkId, @kind, @rev, @fileName, @storedPath, @size, @uid); SELECT CAST(SCOPE_IDENTITY() AS INT)",
            new { projectId, taskId, npiPartId, problemId, checkId, kind, rev, fileName, storedPath, size, uid = me.Uid }, tx);
        if (taskId != null) Recompute(c, tx, projectId);
        // a part's own picture / model (not a check row's) is also named on NPI.Parts
        if (npiPartId != null && checkId == null && kind is "IMAGE" or "MODEL")
            c.Execute($"UPDATE NPI.Parts SET {(kind == "IMAGE" ? "ImageFileName" : "ModelFileName")} = @fileName, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE NpiPartID = @npiPartId",
                      new { fileName, npiPartId, uid = me.Uid }, tx);
        tx.Commit();
        return id;
    }

    // ---------------------------------------------------------------- 3D model of a part / an accuracy check (house PartModelViewer, one model per target)
    //   target "part" = NPI.Files.NpiPartID (CheckID NULL) · "check" = NPI.Files.CheckID
    public int ModelProject(string target, int id)
    {
        using var c = Conn();
        return (target == "part"
            ? c.ExecuteScalar<int?>("SELECT ProjectID FROM NPI.Parts WHERE NpiPartID = @id AND IsDeleted = 0", new { id })
            : c.ExecuteScalar<int?>("SELECT p.ProjectID FROM NPI.AccuracyChecks a JOIN NPI.Parts p ON p.NpiPartID = a.NpiPartID WHERE a.CheckID = @id AND p.IsDeleted = 0", new { id }))
            ?? throw Bad(target == "part" ? "ไม่พบชิ้นงานนี้" : "ไม่พบแถว Part Accuracy นี้");
    }

    const string ModelWhere = "Kind = 'MODEL' AND IsDeleted = 0 AND (@part = 1 AND NpiPartID = @id AND CheckID IS NULL OR @part = 0 AND CheckID = @id)";

    public NpiFileRow ModelOf(string target, int id)
    {
        using var c = Conn();
        return c.QueryFirstOrDefault<NpiFileRow>($@"SELECT TOP 1 FileID, ProjectID, TaskID, NpiPartID, ProblemID, CheckID, Kind, RevisionNo, FileName, SizeBytes, UploadedBy, UploadedAt, StoredPath
            FROM NPI.Files WHERE {ModelWhere} ORDER BY FileID DESC", new { id, part = target == "part" ? 1 : 0 });
    }

    // replaces (fileName != null) or removes (fileName == null) the model; members / leader with EDIT, or NpiAdmin
    public void SetModel(string target, int id, string fileName, string storedPath, long size, NpiActor me)
    {
        int projectId = ModelProject(target, id);
        using var c = Conn(); c.Open();
        using var tx = c.BeginTransaction();
        var p = LockProject(c, tx, projectId);
        bool right = fileName == null ? me.CanEdit || me.CanDelete : me.CanEdit;   // remove = EDIT or DELETE right, replace = EDIT
        if (!NpiRules.CanWork(me.Uid, right, me.IsAdmin, p.Leader, null, p.Members)) throw NoRight("จัดการไฟล์ 3D ได้เฉพาะสมาชิก / หัวหน้าโครงการ ที่มีสิทธิ์ EDIT / DELETE");
        int part = target == "part" ? 1 : 0;
        c.Execute($"UPDATE NPI.Files SET IsDeleted = 1 WHERE ProjectID = @projectId AND {ModelWhere}", new { projectId, id, part }, tx);
        if (fileName != null)
            c.Execute(@"INSERT INTO NPI.Files (ProjectID, NpiPartID, CheckID, Kind, FileName, StoredPath, SizeBytes, UploadedBy)
                        VALUES (@projectId, @npiPartId, @checkId, 'MODEL', @fileName, @storedPath, @size, @uid)",
                      new { projectId, npiPartId = part == 1 ? id : (int?)null, checkId = part == 0 ? id : (int?)null, fileName, storedPath, size, uid = me.Uid }, tx);
        if (part == 1)
            c.Execute("UPDATE NPI.Parts SET ModelFileName = @fileName, UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE NpiPartID = @id", new { id, fileName, uid = me.Uid }, tx);
        tx.Commit();
    }

    // soft delete: the uploader while the task is not SUBMITTED / ACCEPTED, or NpiAdmin
    public NpiFileRow DeleteFile(int fileId, NpiActor me)
    {
        using var c = Conn(); c.Open();
        using var tx = c.BeginTransaction();
        // lock order as everywhere: project, then task, then the file row - a SEND cannot slip in between the check and the delete
        var p = LockProject(c, tx, c.ExecuteScalar<int?>("SELECT ProjectID FROM NPI.Files WHERE FileID = @fileId AND IsDeleted = 0", new { fileId }, tx) ?? throw Bad("ไม่พบไฟล์นี้"));
        int? taskId = c.ExecuteScalar<int?>("SELECT TaskID FROM NPI.Files WHERE FileID = @fileId", new { fileId }, tx);
        var task = taskId == null ? default
            : c.QueryFirstOrDefault<(string Status, string Response)>("SELECT Status, ResponseUserID FROM NPI.Tasks WITH (UPDLOCK, HOLDLOCK) WHERE TaskID = @taskId", new { taskId }, tx);
        string taskStatus = task.Status;
        var f = c.QueryFirstOrDefault<NpiFileRow>("SELECT FileID, ProjectID, TaskID, Kind, FileName, UploadedBy FROM NPI.Files WITH (UPDLOCK, HOLDLOCK) WHERE FileID = @fileId AND IsDeleted = 0", new { fileId }, tx)
                ?? throw Bad("ไม่พบไฟล์นี้");
        if (!me.IsAdmin)
        {
            bool uploader = me.CanEdit && Eq(me.Uid, f.UploadedBy);
            // DELETE right counts only inside this project (member / leader / task response)
            bool deleter = me.CanDelete && NpiRules.CanWork(me.Uid, true, false, p.Leader, task.Response, p.Members);
            if (!uploader && !deleter) throw NoRight("ลบไฟล์ได้เฉพาะผู้อัปโหลด สมาชิกโครงการที่มีสิทธิ์ DELETE หรือ NPI ADMIN");
            if (NpiRules.IsLocked(taskStatus)) throw Bad("งานนี้ส่งตรวจ / อนุมัติแล้ว ลบไฟล์ไม่ได้");
        }
        c.Execute("UPDATE NPI.Files SET IsDeleted = 1 WHERE FileID = @fileId", new { fileId }, tx);
        tx.Commit();
        return f;
    }

    // ---------------------------------------------------------------- setup (NpiAdmin)
    public List<NpiTemplateRow> Template()
    {
        using var c = Conn();
        return c.Query<NpiTemplateRow>("SELECT TemplateID, CAST(Stage AS INT) AS Stage, SectionName, SortNo, TaskTitle, Depts, IsActive FROM NPI.TaskTemplates ORDER BY Stage, SortNo, TemplateID").ToList();
    }

    // upsert by TemplateID (0 = new); rows are never deleted (old projects point at them) - IsActive = 0 hides one from new projects
    public (int Added, int Updated) SaveTemplate(List<NpiTemplateRow> rows, string uid)
    {
        if (rows == null || rows.Count == 0) throw Bad("ไม่มีรายการที่แก้ไข");
        if (rows.Count > 2000) throw Bad("บันทึกได้ครั้งละไม่เกิน 2000 รายการ");
        foreach (var r in rows)
        {
            if (r.Stage is < 1 or > 4) throw Bad("ขั้น SPTT ต้องเป็น 1 - 4");
            r.TaskTitle = Trim(r.TaskTitle, 500, "ชื่องาน") ?? throw Bad("กรุณากรอกชื่องานให้ครบ");
            r.SectionName = Trim(r.SectionName, 200, "หัวข้อ") ?? throw Bad("กรุณากรอกหัวข้อ (SECTION) ให้ครบ");
            r.Depts = NpiRules.CleanDepts(r.Depts);
        }
        using var c = Conn(); c.Open();
        using var tx = c.BeginTransaction();
        int added = 0, updated = 0;
        foreach (var r in rows)
        {
            var prm = new { r.TemplateID, Stage = (byte)r.Stage, r.SectionName, r.SortNo, r.TaskTitle, r.Depts, r.IsActive, uid };
            if (r.TemplateID > 0)
            {
                if (c.Execute(@"UPDATE NPI.TaskTemplates SET Stage = @Stage, SectionName = @SectionName, SortNo = @SortNo, TaskTitle = @TaskTitle, Depts = @Depts, IsActive = @IsActive,
                                UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE TemplateID = @TemplateID", prm, tx) == 0) throw Bad("ไม่พบแม่แบบงานรหัส " + r.TemplateID);
                updated++;
            }
            else
            {
                c.Execute(@"INSERT INTO NPI.TaskTemplates (Stage, SectionName, SortNo, TaskTitle, Depts, IsActive, CreatedBy, UpdatedBy)
                            VALUES (@Stage, @SectionName, @SortNo, @TaskTitle, @Depts, @IsActive, @uid, @uid)", prm, tx);
                added++;
            }
        }
        tx.Commit();
        return (added, updated);
    }

    static readonly string[] SymbolCodes = { "NOT_STARTED", "ON_TIME", "AT_RISK", "DELAY", "COMPLETED" };
    static readonly string[] Shapes = { "CIRCLE", "TRIANGLE", "SQUARE", "DIAMOND", "CROSS" };
    static readonly System.Text.RegularExpressions.Regex ColorRx = new("^#[0-9A-Fa-f]{6}$");

    public int SaveSymbols(List<NpiSymbolRow> rows, string uid)
    {
        if (rows == null || rows.Count == 0) throw Bad("ไม่มีรายการที่แก้ไข");
        foreach (var r in rows)
        {
            if (!SymbolCodes.Contains(r.Code)) throw Bad("รหัสสถานะไม่ถูกต้อง");
            if (!Shapes.Contains(r.Shape)) throw Bad("รูปทรงไม่ถูกต้อง");
            if (!ColorRx.IsMatch(r.Color ?? "")) throw Bad("สีต้องเป็นรูปแบบ #rrggbb");
            r.Label = Trim(r.Label, 50, "LABEL") ?? throw Bad("กรุณากรอก LABEL");
            r.LabelTh = Trim(r.LabelTh, 50, "LABEL TH");
            if (r.Code == "AT_RISK" && r.AtRiskDays is not (>= 0 and <= 90)) throw Bad("จำนวนวัน AT RISK ต้องอยู่ระหว่าง 0 - 90");
            if (r.Code != "AT_RISK") r.AtRiskDays = null;
        }
        using var c = Conn();
        return c.Execute(@"UPDATE NPI.StatusSymbols SET Label = @Label, LabelTh = @LabelTh, Shape = @Shape, Color = @Color, SortNo = @SortNo, AtRiskDays = @AtRiskDays,
                           UpdatedBy = @uid, UpdatedAt = GETDATE() WHERE Code = @Code",
                         rows.Select(r => new { r.Code, r.Label, r.LabelTh, r.Shape, r.Color, r.SortNo, r.AtRiskDays, uid }));
    }
}
