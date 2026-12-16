using CHR.Nexus.Api.Web;
using Nexus.Helpers;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 📍 MD LINE - SYSTEM (/api/master/system-pins, script 172): system pins on the plant model
//   read = any signed-in user except STATION accounts · write (add / move / change / delete) = same right as editing a zone
//   every write goes to Activity Log (MASTER_SYSTEM_PIN, old + new) · screens refresh live ("master", LivePublishMiddleware: area = first segment after /api)
[Route("api/master/system-pins")]
public sealed class SystemPinController : AppController
{
    private readonly SystemPinService _svc = new();
    private const string NoDb = "ฐานข้อมูลยังไม่รองรับหมุดระบบ (database/nexus/172_System_Pins.sql)";

    private static string P(SystemPin p) => $"{p.SystemKey} @ {p.X:0.##},{p.Y:0.##},{p.Z:0.##}";
    private static object Dto(SystemPin p) => new { id = p.Id, systemKey = p.SystemKey, x = p.X, y = p.Y, z = p.Z };

    [HttpGet]
    public IActionResult All()
    {
        if (Me == null || Me.IsStation) return Deny();
        try
        {
            bool ready = DbSchema.HasSystemPins;
            return Ok(new { ready, canEdit = Me.CanEditZone, pins = ready ? _svc.All().Select(Dto) : Array.Empty<object>() });
        }
        catch (Exception ex) { return Fail(ex, "โหลดหมุดระบบไม่สำเร็จ"); }
    }

    [HttpPost]
    public IActionResult Add([FromBody] SystemPinRequest req)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasSystemPins) return Fail(NoDb);
        if (SystemPinRules.Clean(req) is { } e) return Fail(e);
        try
        {
            var p = _svc.Add(req, Uid);
            LogService.WriteLog(Uid, "MASTER_SYSTEM_PIN", $"ADD PIN #{p.Id}: {P(p)}", p.SystemKey);
            return Ok(Dto(p));
        }
        catch (ZoneModelException ex) { return StatusCode(ex.Status, new { message = ex.Message }); }
        catch (Exception ex) { return Fail(ex, "บันทึกหมุดระบบไม่สำเร็จ"); }
    }

    [HttpPut("{id:int}")]
    public IActionResult Save(int id, [FromBody] SystemPinRequest req)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasSystemPins) return Fail(NoDb);
        if (SystemPinRules.Clean(req) is { } e) return Fail(e);
        try
        {
            var (old, now) = _svc.Update(id, req, Uid);
            LogService.WriteLog(Uid, "MASTER_SYSTEM_PIN", $"EDIT PIN #{id}: {P(old)} -> {P(now)}", now.SystemKey);
            return Ok(Dto(now));
        }
        catch (ZoneModelException ex) { return StatusCode(ex.Status, new { message = ex.Message }); }
        catch (Exception ex) { return Fail(ex, "บันทึกหมุดระบบไม่สำเร็จ"); }
    }

    [HttpDelete("{id:int}")]
    public IActionResult Remove(int id)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasSystemPins) return Fail(NoDb);
        try
        {
            var old = _svc.Delete(id);
            LogService.WriteLog(Uid, "MASTER_SYSTEM_PIN", $"DELETE PIN #{id}: {P(old)}", old.SystemKey);
            return Ok(new { id });
        }
        catch (ZoneModelException ex) { return StatusCode(ex.Status, new { message = ex.Message }); }
        catch (Exception ex) { return Fail(ex, "ลบหมุดระบบไม่สำเร็จ"); }
    }
}
