using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// 🧭 PC › TP-MAN ROUTE (schema PC, script 200) - milk-run routes + ordered stops; whole-route PUT replaces the stops in one transaction

public sealed class TpRouteException(int status, string message) : InvalidOperationException(message)
{
    public int Status { get; } = status;
}

public sealed class TpRouteRequest
{
    public string RouteName { get; set; }
    public string Vehicle { get; set; }
    public string Color { get; set; } = "#2563eb";
    public int? CycleMin { get; set; }
    public string Note { get; set; }
    public List<TpStopIn> Stops { get; set; } = [];
}

public sealed class TpRouteService
{
    private static SqlConnection Conn() => new(GlobalConfig.ConnStr);

    public sealed class RouteRow { public int RouteID { get; set; } public string RouteCode { get; set; } public string RouteName { get; set; } public string Vehicle { get; set; } public string Color { get; set; } public int? CycleMin { get; set; } public string Note { get; set; } public bool IsActive { get; set; } }
    public sealed class StopRow { public int RouteID { get; set; } public int Seq { get; set; } public string StopName { get; set; } public double X { get; set; } public double Z { get; set; } public string MapPoint { get; set; } public int? DwellSec { get; set; } }

    private static object Shape(RouteRow r, IEnumerable<StopRow> stops) => new
    {
        routeId = r.RouteID, routeCode = r.RouteCode, routeName = r.RouteName, vehicle = r.Vehicle, color = r.Color, cycleMin = r.CycleMin, note = r.Note, isActive = r.IsActive,
        stops = stops.OrderBy(s => s.Seq).Select(s => new { seq = s.Seq, stopName = s.StopName, x = s.X, z = s.Z, mapPoint = s.MapPoint, dwellSec = s.DwellSec }),
    };

    public List<object> List()
    {
        using var c = Conn();
        var routes = c.Query<RouteRow>("SELECT RouteID, RouteCode, RouteName, Vehicle, Color, CycleMin, Note, IsActive FROM PC.TpRoutes WHERE IsActive = 1 ORDER BY RouteCode").ToList();
        var stops = c.Query<StopRow>("SELECT s.RouteID, s.Seq, s.StopName, s.X, s.Z, s.MapPoint, s.DwellSec FROM PC.TpRouteStops s JOIN PC.TpRoutes r ON r.RouteID = s.RouteID WHERE r.IsActive = 1").ToLookup(s => s.RouteID);
        return routes.Select(r => Shape(r, stops[r.RouteID])).ToList();
    }

    public object Get(int id)
    {
        using var c = Conn();
        var r = c.QueryFirstOrDefault<RouteRow>("SELECT RouteID, RouteCode, RouteName, Vehicle, Color, CycleMin, Note, IsActive FROM PC.TpRoutes WHERE RouteID = @id AND IsActive = 1", new { id })
                ?? throw new TpRouteException(404, "ไม่พบเส้นทางนี้");
        return Shape(r, c.Query<StopRow>("SELECT RouteID, Seq, StopName, X, Z, MapPoint, DwellSec FROM PC.TpRouteStops WHERE RouteID = @id", new { id }));
    }

    private static void Validate(TpRouteRequest q)
    {
        string err = q == null ? "ไม่มีข้อมูล" : TpRouteRules.Check(q.RouteName, q.Vehicle, q.Color, q.CycleMin, q.Note, q.Stops);
        if (err != null) throw new TpRouteException(400, err);
    }

    private static void InsertStops(SqlConnection c, System.Data.IDbTransaction tx, int id, TpRouteRequest q, string uid)
    {
        int seq = 0;
        foreach (var s in q.Stops)
            c.Execute("INSERT INTO PC.TpRouteStops (RouteID, Seq, StopName, X, Z, MapPoint, DwellSec, CreatedBy, UpdatedBy) VALUES (@id, @seq, @n, @x, @z, @mp, @d, @uid, @uid)",
                new { id, seq = ++seq, n = s.StopName.Trim(), x = s.X, z = s.Z, mp = s.MapPoint, d = s.DwellSec, uid }, tx);
    }

    public object Create(TpRouteRequest q, string uid)
    {
        Validate(q);
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        // TR-001.. next number after the highest code (UPDLOCK/HOLDLOCK range lock = no race; UNIQUE code is the backstop)
        int next = c.ExecuteScalar<int>("SELECT ISNULL(MAX(TRY_CAST(SUBSTRING(RouteCode, 4, 10) AS INT)), 0) + 1 FROM PC.TpRoutes WITH (UPDLOCK, HOLDLOCK) WHERE RouteCode LIKE N'TR-%'", transaction: tx);
        int id = c.ExecuteScalar<int>(@"INSERT INTO PC.TpRoutes (RouteCode, RouteName, Vehicle, Color, CycleMin, Note, CreatedBy, UpdatedBy)
            OUTPUT INSERTED.RouteID VALUES (@code, @n, @v, @col, @cy, @note, @uid, @uid)",
            new { code = $"TR-{next:000}", n = q.RouteName.Trim(), v = q.Vehicle, col = q.Color, cy = q.CycleMin, note = q.Note, uid }, tx);
        InsertStops(c, tx, id, q, uid);
        tx.Commit();
        return Get(id);
    }

    public object Update(int id, TpRouteRequest q, string uid)
    {
        Validate(q);
        using var c = Conn();
        c.Open();
        using var tx = c.BeginTransaction();
        int n = c.Execute("UPDATE PC.TpRoutes SET RouteName = @n, Vehicle = @v, Color = @col, CycleMin = @cy, Note = @note, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE RouteID = @id AND IsActive = 1",
            new { id, n = q.RouteName.Trim(), v = q.Vehicle, col = q.Color, cy = q.CycleMin, note = q.Note, uid }, tx);
        if (n == 0) throw new TpRouteException(404, "ไม่พบเส้นทางนี้");
        c.Execute("DELETE FROM PC.TpRouteStops WHERE RouteID = @id", new { id }, tx);
        InsertStops(c, tx, id, q, uid);
        tx.Commit();
        return Get(id);
    }

    /// <summary>soft delete; returns "code name" for the log</summary>
    public string Delete(int id, string uid)
    {
        using var c = Conn();
        var r = c.QueryFirstOrDefault<RouteRow>("SELECT RouteID, RouteCode, RouteName, Vehicle, Color, CycleMin, Note, IsActive FROM PC.TpRoutes WHERE RouteID = @id AND IsActive = 1", new { id })
                ?? throw new TpRouteException(404, "ไม่พบเส้นทางนี้");
        c.Execute("UPDATE PC.TpRoutes SET IsActive = 0, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE RouteID = @id", new { id, uid });
        return $"{r.RouteCode} \"{r.RouteName}\"";
    }
}
