using CHR.Nexus.Api.Web;
using Nexus.Helpers;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 🗺 MASTER DATA › MODEL LINE (/api/master/zones/model, script 171): the one master of zones, machines, points of use and flows on the plant model
//   read = any signed-in user except STATION accounts (no user list, no station logins) · write = same right as editing a zone
//   every save goes to Activity Log · screens refresh live ("master", LivePublishMiddleware)
[Route("api/master/zones")]
public sealed class ZoneModelController : AppController
{
    private readonly ZoneModelService _svc = new();

    [HttpGet("model")]
    public IActionResult All()
    {
        if (Me == null || Me.IsStation) return Deny();
        try
        {
            bool ready = DbSchema.HasZoneModel;
            return Ok(new { ready, subZones = ready && DbSchema.HasSubZones, shapes = ready && DbSchema.HasZoneShapes, canEdit = Me.CanEditZone, canAdd = Me.CanAddZone, canDelete = Me.CanDeleteZone, zones = ready ? _svc.All() : new() });
        }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูล MODEL LINE ไม่สำเร็จ"); }
    }

    [HttpPut("{id:int}/model"), RequestSizeLimit(2_000_000)]
    public IActionResult Save(int id, [FromBody] ZoneModelRequest req)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasZoneModel) return Fail("ฐานข้อมูลยังไม่รองรับ MODEL LINE (database/nexus/171_Model_Line_Master.sql)");
        if (ZoneModelRules.Clean(req) is { } e) return Fail(e);
        try
        {
            var (z, moved) = _svc.Save(id, req, Uid);
            string from = moved.Count == 0 ? "" : " | MOVED " + string.Join(", ", moved.Take(20).Select(m => $"{m.ModelId} < {m.Zone}")) + (moved.Count > 20 ? $" +{moved.Count - 20}" : "");
            LogService.WriteLog(Uid, "MASTER_ZONE_MODEL", $"MODEL LINE: {z.Code} | AREAS {z.Areas.Count(a => a.Name == null)} | SUB ZONES {z.Areas.Count(a => a.Name != null)} | MACHINES {z.Machines.Count(m => m.Source != "REMOVE")} | POINTS {z.Points.Count} | FLOWS {z.Flows.Count} | REV {z.Revision}{from}", z.Code);
            return Ok(z);
        }
        catch (ZoneModelException ex) { return StatusCode(ex.Status, new { message = ex.Message }); }
        catch (Exception ex) { return Fail(ex, "บันทึก MODEL LINE ไม่สำเร็จ"); }
    }
}
