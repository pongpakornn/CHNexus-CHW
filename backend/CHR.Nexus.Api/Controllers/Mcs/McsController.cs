using CHR.Nexus.Api.Web;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// MCS - Material & Costing System, slice 1 (PLAN-mcs.md, database/nexus/168). Rights are server-side (UserSession.CanViewMcs / CanEditMcs / CanAdminMcs = Admin or the McsView / McsEdit / McsAdmin row in Nexus.Permissions; rights only, never the department).
//   slice 2: GET report/{family}, dashboard, erp/status (view) · POST erp/sync (admin, background, 202)
//   view : GET summary / materials / materials/{id} / materials/export / settings
//   edit : POST materials, PUT materials/{id}, PUT materials/{id}/uses
//   admin: PUT settings, POST import/preview, POST import/apply (body = shared ImportApplyRequest, id = upload token)
// Every write: Activity Log; live topic "mcs" comes from LivePublishMiddleware (area mcs).
[Route("api/mcs")]
public sealed class McsController : AppController
{
    private readonly UploadCache _uploads;
    private readonly IMemoryCache _cache;
    private readonly McsService _svc = new();
    public McsController(UploadCache uploads, IMemoryCache cache) { _uploads = uploads; _cache = cache; }

    [HttpGet("summary")]
    public IActionResult Summary()
    {
        if (Me?.CanViewMcs != true) return Deny();
        try { return Ok(new { families = _svc.Summary(), can = new { edit = Me.CanEditMcs, admin = Me.CanAdminMcs } }); }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูล MCS ไม่สำเร็จ"); }
    }

    [HttpGet("materials")]
    public IActionResult Materials([FromQuery] string family)
    {
        if (Me?.CanViewMcs != true) return Deny();
        if (!string.IsNullOrWhiteSpace(family) && !McsRules.ValidFamily(family.Trim())) return Fail("กลุ่มวัสดุไม่ถูกต้อง");
        try { return Ok(_svc.Materials(family?.Trim())); }
        catch (Exception ex) { return Fail(ex, "โหลดรายการวัสดุไม่สำเร็จ"); }
    }

    [HttpGet("materials/export")]
    public IActionResult ExportMaterials([FromQuery] string family)
    {
        if (Me?.CanViewMcs != true) return Deny();
        if (!string.IsNullOrWhiteSpace(family) && !McsRules.ValidFamily(family.Trim())) return Fail("กลุ่มวัสดุไม่ถูกต้อง");
        try
        {
            string fam = string.IsNullOrWhiteSpace(family) ? "ALL" : family.Trim();
            var bytes = _svc.Export(family?.Trim());
            LogService.WriteLog(Uid, "MCS_EXPORT", $"Exported MCS materials to Excel | Family: {fam}", fam);
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"MCS_Materials_{fam}_{DateTime.Today:yyyyMMdd}.xlsx");
        }
        catch (Exception ex) { return Fail(ex, "Export ไม่สำเร็จ"); }
    }

    [HttpGet("materials/{id:int}")]
    public IActionResult Material(int id)
    {
        if (Me?.CanViewMcs != true) return Deny();
        try { var d = _svc.Detail(id); return d == null ? NotFound(new { message = "ไม่พบวัสดุ" }) : Ok(d); }
        catch (Exception ex) { return Fail(ex, "โหลดวัสดุไม่สำเร็จ"); }
    }

    [HttpPost("materials")]
    public IActionResult Create([FromBody] McsMaterialIn body)
    {
        if (Me?.CanEditMcs != true) return Deny();
        try
        {
            int id = _svc.Create(body?.Family, body, Uid);
            LogService.WriteLog(Uid, "MCS_MATERIAL_ADD", $"Added material | Family: {body.Family.Trim()} | Code: {body.Code.Trim()} | Name: {body.Name}", body.Code.Trim());
            return Ok(new { id });
        }
        catch (Exception ex) { return Fail(ex, "เพิ่มวัสดุไม่สำเร็จ"); }
    }

    [HttpPut("materials/{id:int}")]
    public IActionResult Update(int id, [FromBody] McsMaterialIn body)
    {
        if (Me?.CanEditMcs != true) return Deny();
        try
        {
            string code = _svc.Update(id, body, Uid);
            if (code == null) return NotFound(new { message = "ไม่พบวัสดุ" });
            LogService.WriteLog(Uid, "MCS_MATERIAL_EDIT", $"Edited material | Code: {code} | Name: {body.Name} | Price THB: {body.PriceThb} | Lot: {body.LotSize} | Box: {body.BoxQty} | Stock days: {body.StockDays} | Active: {body.IsActive ?? true}", code);
            return Ok(new { id });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกวัสดุไม่สำเร็จ"); }
    }

    [HttpPut("materials/{id:int}/uses")]
    public IActionResult Uses(int id, [FromBody] List<McsUseIn> body)
    {
        if (Me?.CanEditMcs != true) return Deny();
        try
        {
            var r = _svc.ReplaceUses(id, body, Uid);
            if (r == null) return NotFound(new { message = "ไม่พบวัสดุ" });
            LogService.WriteLog(Uid, "MCS_USES_SAVE", $"Replaced FG use list | Material: {r.Value.Code} | FG rows: {r.Value.Count}", r.Value.Code);
            return Ok(new { count = r.Value.Count });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกรายการ FG ไม่สำเร็จ"); }
    }

    [HttpGet("settings")]
    public IActionResult Settings()
    {
        if (Me?.CanViewMcs != true) return Deny();
        try { return Ok(_svc.Settings()); }
        catch (Exception ex) { return Fail(ex, "โหลดค่าตั้งต้นไม่สำเร็จ"); }
    }

    [HttpPut("settings")]
    public IActionResult SaveSettings([FromBody] Dictionary<string, decimal> body)
    {
        if (Me?.CanAdminMcs != true) return Deny();
        try
        {
            string what = _svc.SaveSettings(body, Uid);
            if (what != "no change") LogService.WriteLog(Uid, "MCS_SETTINGS", "Changed MCS settings | " + what, "");
            return Ok(_svc.Settings());
        }
        catch (Exception ex) { return Fail(ex, "บันทึกค่าตั้งต้นไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- slice 2: reports, dashboard, ERP copy (McsReportService / McsErpSync, script 169)
    // from = yyyy-MM (default this month), months = 1..12 (default 6); family slug case-insensitive (cpn, coil ...), unknown = 404
    [HttpGet("report/{family}")]
    public IActionResult Report(string family, [FromQuery] string from, [FromQuery] int? months)
    {
        if (Me?.CanViewMcs != true) return Deny();
        string fam = (family ?? "").Trim().ToUpperInvariant();
        if (!McsRules.ValidFamily(fam)) return NotFound(new { message = "ไม่พบรายงานนี้" });
        string err = McsRules.CheckPeriod(from, months, out var start, out int n);
        if (err != null) return Fail(err);
        try { return Ok(new McsReportService().Build(fam, start, n)); }
        catch (Exception ex) { return Fail(ex, "โหลดรายงาน MCS ไม่สำเร็จ"); }
    }

    [HttpGet("dashboard")]
    public IActionResult Dashboard([FromQuery] string from, [FromQuery] int? months)
    {
        if (Me?.CanViewMcs != true) return Deny();
        string err = McsRules.CheckPeriod(from, months, out var start, out int n);
        if (err != null) return Fail(err);
        try { return Ok(new McsReportService().Dashboard(start, n, _cache)); }
        catch (Exception ex) { return Fail(ex, "โหลด DASHBOARD MCS ไม่สำเร็จ"); }
    }

    [HttpPost("erp/sync")]
    public IActionResult ErpSync()
    {
        if (Me?.CanAdminMcs != true) return Deny();
        try
        {
            // runs in the background (never holds the request); the result lands in GET erp/status, the Activity Log and live topic "mcs"
            if (!McsErpSync.Start(Uid)) return Fail("กำลังซิงก์ ERP อยู่ กรุณารอสักครู่");
            LogService.WriteLog(Uid, "MCS_ERP_SYNC_START", "Started ERP copy sync (read-only)", "");
            return StatusCode(202, new { started = true });
        }
        catch (Exception ex) { return Fail(ex, "ซิงก์ ERP ไม่สำเร็จ"); }
    }

    [HttpGet("erp/status")]
    public IActionResult ErpStatus()
    {
        if (Me?.CanViewMcs != true) return Deny();
        return Ok(new { lastRun = McsErpSync.LastRun, lastAttempt = McsErpSync.LastAttempt, lastError = McsErpSync.LastError, running = McsErpSync.Running });
    }

    // multipart: file + family
    [HttpPost("import/preview")]
    [RequestSizeLimit(30_000_000)]
    public async Task<IActionResult> ImportPreview(IFormFile file, [FromForm] string family)
    {
        if (Me?.CanAdminMcs != true) return Deny();
        family = (family ?? "").Trim();
        if (!McsRules.ValidFamily(family)) return Fail("กลุ่มวัสดุไม่ถูกต้อง");
        try
        {
            var bytes = await ReadUpload(file);
            McsParsedFile parsed;
            string slot = await ExcelUploadGuard.AcquireAsync();   // hold the parser slot until ClosedXML has finished (ReadUpload frees its own slot after copying)
            try { using var wb = new XLWorkbook(new MemoryStream(bytes)); parsed = McsImportParser.Parse(family, wb); }
            finally { ExcelUploadGuard.Release(slot); }
            if (parsed.Materials.Count == 0) return Fail("ไม่พบรายการวัสดุในไฟล์นี้ - ตรวจว่าเลือกกลุ่มวัสดุตรงกับไฟล์");
            var st = new McsService.ImportState(parsed, file.FileName);
            string id = _uploads.Put("", file.FileName, Uid, "mcs", st);
            return Ok(_svc.Preview(id, file.FileName, st));
        }
        catch (Exception ex) { return Fail(ex, "อ่านไฟล์ Excel ไม่สำเร็จ"); }
    }

    [HttpPost("import/apply")]
    public IActionResult ImportApply([FromBody] ImportApplyRequest req)
    {
        if (Me?.CanAdminMcs != true) return Deny();
        var it = string.IsNullOrEmpty(req?.Id) ? null : _uploads.Get(req.Id, Uid, "mcs");
        if (it == null) return Fail("ไฟล์หมดเวลาแล้ว กรุณาเลือกไฟล์ใหม่");
        var st = (McsService.ImportState)it.State;
        try
        {
            var r = _svc.Apply(st, req, Uid);
            LogService.WriteLog(Uid, "MCS_IMPORT", $"File: {st.FileName} | Family: {st.File.Family} | New: {r.Added} | Changed: {r.Updated} | Unchanged: {r.Same} | FG rows written: {r.Uses} | Skipped: {r.Skipped}", st.File.Family);
            _uploads.Remove(req.Id);
            return Ok(new { message = $"นำเข้าแล้ว: ใหม่ {r.Added:N0} • เปลี่ยน {r.Updated:N0} • ตรงกันเดิม {r.Same:N0} • รายการ FG {r.Uses:N0}", added = r.Added, updated = r.Updated, same = r.Same, uses = r.Uses });
        }
        catch (Exception ex) { return Fail(ex, "นำเข้าไม่สำเร็จ (ยกเลิกทั้งไฟล์)"); }
    }
}
