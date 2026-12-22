using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 🧭 PC › TP-MAN ROUTE (SystemID PC_TPROUTE, script 200) - VIEW = list · ADD = create · EDIT = save route (whole route + stops) · DEL = soft delete
[Route("api/pc/tp-routes")]
public sealed class TpRouteController : AppController
{
    private readonly TpRouteService _svc = new();

    private IActionResult Run(Func<IActionResult> work, string failMsg)
    {
        try { return work(); }
        catch (TpRouteException e) { return StatusCode(e.Status, new { message = e.Message }); }
        catch (Exception ex) { return Fail(ex, failMsg); }
    }

    [HttpGet]
    public IActionResult List()
    {
        var me = Me;
        if (me?.CanViewTpRoute != true) return Deny();
        if (!DbSchema.HasTpRoutes)
            return Ok(new { ready = false, message = "ฐานข้อมูลยังไม่มีตาราง TP-MAN ROUTE กรุณารันสคริปต์ database/nexus/200_PC_Tp_Routes.sql ก่อน", canAdd = false, canEdit = false, canDelete = false, routes = Array.Empty<object>() });
        return Run(() => Ok(new { ready = true, canAdd = me.CanAddTpRoute, canEdit = me.CanEditTpRoute, canDelete = me.CanDeleteTpRoute, routes = _svc.List() }), "โหลดเส้นทางไม่สำเร็จ");
    }

    private IActionResult Write(bool allowed, string failMsg, Func<IActionResult> work)
    {
        if (!allowed) return Deny();
        if (!DbSchema.HasTpRoutes) return Fail("ฐานข้อมูลยังไม่มีตาราง TP-MAN ROUTE กรุณารันสคริปต์ database/nexus/200_PC_Tp_Routes.sql ก่อน");
        return Run(() => { var r = work(); LiveBus.Publish("pc-tp-route"); return r; }, failMsg);
    }

    private static string Desc(TpRouteRequest q) => $"VEHICLE {q.Vehicle} | STOPS {q.Stops?.Count ?? 0} | CYCLE {q.CycleMin?.ToString() ?? "-"} min";

    [HttpPost]
    public IActionResult Create([FromBody] TpRouteRequest req) => Write(Me?.CanAddTpRoute == true, "เพิ่มเส้นทางไม่สำเร็จ", () =>
    {
        var r = _svc.Create(req, Uid);
        LogService.WriteLog(Uid, "TP_ROUTE_ADD", $"เพิ่มเส้นทาง TP-MAN \"{req.RouteName?.Trim()}\" | {Desc(req)}", req.RouteName?.Trim());
        return Ok(r);
    });

    [HttpPut("{id:int}")]
    public IActionResult Update(int id, [FromBody] TpRouteRequest req) => Write(Me?.CanEditTpRoute == true, "บันทึกเส้นทางไม่สำเร็จ", () =>
    {
        var r = _svc.Update(id, req, Uid);
        LogService.WriteLog(Uid, "TP_ROUTE_EDIT", $"แก้ไขเส้นทาง TP-MAN #{id} \"{req.RouteName?.Trim()}\" | {Desc(req)}", id.ToString());
        return Ok(r);
    });

    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id) => Write(Me?.CanDeleteTpRoute == true, "ลบเส้นทางไม่สำเร็จ", () =>
    {
        string what = _svc.Delete(id, Uid);
        LogService.WriteLog(Uid, "TP_ROUTE_DELETE", $"ลบเส้นทาง TP-MAN #{id} {what} (soft delete)", id.ToString());
        return NoContent();
    });
}
