using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 📋 PRODUCTION › PROBLEM CHECK LIST (Kanban.ProblemReasons, scripts 128 + 136, PLAN-1207 P)
//   GroupCode = OEE DOWN TIME group (GroupSort kept per group) · Kind = which หน้างาน action shows it (NULL = ALL)
//   a reason used by CardMoves / WorkLogs / PointState is never deleted, only deactivated (old logs keep their text)
public sealed class ProblemReasonService
{
    public static readonly string[] Kinds = { "ALL", "NG", "REPAIR", "BREAK", "CHANGEOVER" };

    public sealed record Row(int Id, string Group, int GroupSort, string Reason, int SortOrder, string Kind, bool IsActive, DateTime CreatedAt, int Used);

    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);

    private const string Sql = @"SELECT r.ReasonID AS Id, r.GroupCode AS [Group], r.GroupSort, r.Reason, r.SortOrder, ISNULL(r.Kind, N'ALL') AS Kind, r.IsActive, r.CreatedAt,
               (SELECT COUNT(1) FROM Kanban.CardMoves m WHERE m.ReasonID = r.ReasonID) + (SELECT COUNT(1) FROM Kanban.WorkLogs w WHERE w.ReasonID = r.ReasonID)
             + (SELECT COUNT(1) FROM Kanban.PointState s WHERE s.ReasonID = r.ReasonID) AS Used
        FROM Kanban.ProblemReasons r ";

    public static bool Ready() => WorkstationService.HasReasonKind();

    public List<Row> All() { using var c = Conn(); return c.Query<Row>(Sql + "ORDER BY r.GroupSort, r.GroupCode, r.SortOrder, r.ReasonID").ToList(); }
    public Row One(int id) { using var c = Conn(); return c.QueryFirstOrDefault<Row>(Sql + "WHERE r.ReasonID = @id", new { id }); }

    public bool Duplicate(string group, string reason, int skipId)
    {
        using var c = Conn();
        return c.ExecuteScalar<int>("SELECT COUNT(1) FROM Kanban.ProblemReasons WHERE GroupCode = @group AND Reason = @reason AND ReasonID <> @skipId", new { group, reason, skipId }) > 0;
    }

    /// <summary>existing group keeps its GroupSort · new group goes last · sort 0 = end of the group (step 10)</summary>
    private static (int GroupSort, int Sort) Place(SqlConnection c, SqlTransaction tx, string group, int sort, int skipId) =>
        c.QuerySingle<(int, int)>(@"SELECT ISNULL((SELECT MIN(GroupSort) FROM Kanban.ProblemReasons WHERE GroupCode = @group), ISNULL((SELECT MAX(GroupSort) FROM Kanban.ProblemReasons), 0) + 1),
                                           CASE WHEN @sort > 0 THEN @sort ELSE ISNULL((SELECT MAX(SortOrder) FROM Kanban.ProblemReasons WHERE GroupCode = @group AND ReasonID <> @skipId), 0) + 10 END",
                                    new { group, sort, skipId }, tx);

    private static object KindDb(string kind) => kind == "ALL" ? null : kind;

    public int Add(string group, string reason, int sort, string kind, bool active)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var (gs, so) = Place(c, tx, group, sort, 0);
        int id = c.QuerySingle<int>(@"INSERT INTO Kanban.ProblemReasons (GroupCode, GroupSort, Reason, SortOrder, IsActive, Kind) OUTPUT INSERTED.ReasonID
                                      VALUES (@group, @gs, @reason, @so, @active, @kind)", new { group, gs, reason, so, active, kind = KindDb(kind) }, tx);
        tx.Commit();
        return id;
    }

    public void Update(int id, string group, string reason, int sort, string kind, bool active)
    {
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        var (gs, so) = Place(c, tx, group, sort, id);
        c.Execute(@"UPDATE Kanban.ProblemReasons SET GroupCode = @group, GroupSort = @gs, Reason = @reason, SortOrder = @so, IsActive = @active, Kind = @kind WHERE ReasonID = @id",
                  new { id, group, gs, reason, so, active, kind = KindDb(kind) }, tx);
        tx.Commit();
    }

    public void SetActive(int id, bool active) { using var c = Conn(); c.Execute("UPDATE Kanban.ProblemReasons SET IsActive = @active WHERE ReasonID = @id", new { id, active }); }

    /// <summary>hard delete only while nothing points at it (re-checked in the same statement)</summary>
    public bool DeleteUnused(int id)
    {
        using var c = Conn();
        return c.Execute(@"DELETE FROM Kanban.ProblemReasons WHERE ReasonID = @id
                             AND NOT EXISTS (SELECT 1 FROM Kanban.CardMoves WHERE ReasonID = @id) AND NOT EXISTS (SELECT 1 FROM Kanban.WorkLogs WHERE ReasonID = @id)
                             AND NOT EXISTS (SELECT 1 FROM Kanban.PointState WHERE ReasonID = @id)", new { id }) > 0;
    }
}
