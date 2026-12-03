using System.Globalization;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 📊 PRODUCTION › DASHBOARD (S9, read-only) - right: MFG_KANBAN view for now (MFG_DASHBOARD is not registered yet)
//   GET api/mfg/dashboard?date=yyyy-MM-dd&zone=   : KPI + charts (whole floor) + online points (of the zone when given) · default today
//   GET api/mfg/dashboard/point?code=             : live detail of one point (today)
[Route("api/mfg/dashboard")]
public sealed class MfgDashboardController : AppController
{
    private readonly MfgDashboardService _svc = new();

    private IActionResult Guard() => Me?.CanViewMfgDashboard != true ? Deny()
        : !DbSchema.HasStationFloor ? Fail("ฐานข้อมูลยังไม่มีตารางหน้างาน กรุณารันสคริปต์ database/nexus/120_Station_Login_Box_Count.sql ก่อน") : null;

    [HttpGet]
    public IActionResult Overview([FromQuery] string date, [FromQuery] string zone)
    {
        if (Guard() is { } g) return g;
        DateTime day = DateTime.Today;
        if (!string.IsNullOrWhiteSpace(date) && !DateTime.TryParseExact(date.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day)) return Fail("วันที่ไม่ถูกต้อง (yyyy-MM-dd)");
        try { return Ok(_svc.Overview(day, zone?.Trim())); }
        catch (Exception ex) { return Fail(ex, "โหลด DASHBOARD การผลิตไม่สำเร็จ"); }
    }

    [HttpGet("point")]
    public IActionResult Point([FromQuery] string code)
    {
        if (Guard() is { } g) return g;
        if (string.IsNullOrWhiteSpace(code) || code.Length > 100) return Fail("กรุณาเลือกจุดงาน");
        try { return _svc.Point(code.Trim()) is { } r ? Ok(r) : NotFound(new { message = $"ไม่พบจุดงาน {code} (อาจถูกปิดใช้งาน)" }); }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูลจุดงานไม่สำเร็จ"); }
    }
}
