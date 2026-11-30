using System.Text.Json;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 🧭 PC › MIFC TOOLS (SystemID PC_MIFC, script 106): overrides of built-in symbols / line types + custom ones
//   VIEW = list / image · EDIT = create / update / image upload + delete · DELETE = delete row
//   images: png / jpg / webp by file signature, ≤ 2 MB, saved as <id>.<ext> in Storage "MIFC Tools" (no SVG, name never from the upload)
[Route("api/mifc/tools")]
public sealed class MifcToolsController : AppController
{
    private readonly MifcService _svc = new();

    private IActionResult Guard(bool allowed) => !allowed ? Deny()
        : !DbSchema.HasMifc ? Fail("ฐานข้อมูลยังไม่มีตาราง MIFC กรุณารันสคริปต์ database/nexus/106_Mifc.sql ก่อน") : null;

    private IActionResult Run(bool allowed, Func<IActionResult> work, string failMsg)
    {
        if (Guard(allowed) is { } g) return g;
        try { return work(); }
        catch (MifcException e) { return StatusCode(e.Status, new { message = e.Message }); }
        catch (Exception ex) { return Fail(ex, failMsg); }
    }

    private static object Dto(MifcToolRow t) => new
    {
        id = t.Id, kind = t.Kind, key = t.ToolKey, name = t.Name, category = t.Category,
        imageUrl = t.ImageFile == null ? null : $"/api/mifc/tools/{t.Id}/image?v={t.UpdatedAt.Ticks}",
        props = Props(t.Props), isBuiltIn = t.IsBuiltIn, isActive = t.IsActive, sortNo = t.SortNo, updatedBy = t.UpdatedBy, updatedAt = t.UpdatedAt,
    };

    private static JsonElement? Props(string json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try { using var d = JsonDocument.Parse(json); return d.RootElement.Clone(); }
        catch (JsonException) { return null; }
    }

    private static string Ref(MifcToolRow t) => $"MIFC TOOL: #{t.Id} {t.Kind} {t.ToolKey} \"{t.Name}\"";

    [HttpGet]
    public IActionResult List() => Run(Me?.CanViewMifc == true, () => Ok(_svc.Tools().Select(Dto)), "โหลดเครื่องมือไม่สำเร็จ");

    [HttpPost]
    public IActionResult Create([FromBody] MifcToolRequest req) => Run(Me?.CanEditMifc == true, () =>
    {
        var t = _svc.CreateTool(req, Uid);
        LogService.WriteLog(Uid, "MIFC_TOOL_ADD", $"{Ref(t)} | {(t.IsBuiltIn ? "override" : "custom")} | CATEGORY {t.Category} | ACTIVE {t.IsActive}", t.ToolKey);
        return Ok(Dto(t));
    }, "เพิ่มเครื่องมือไม่สำเร็จ");

    [HttpPut("{id:int}")]
    public IActionResult Update(int id, [FromBody] MifcToolRequest req) => Run(Me?.CanEditMifc == true, () =>
    {
        var t = _svc.UpdateTool(id, req, Uid);
        LogService.WriteLog(Uid, "MIFC_TOOL_EDIT", $"{Ref(t)} | CATEGORY {t.Category} | ACTIVE {t.IsActive} | SORT {t.SortNo}", t.ToolKey);
        return Ok(Dto(t));
    }, "บันทึกเครื่องมือไม่สำเร็จ");

    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id) => Run(Me?.CanDeleteMifc == true, () =>
    {
        var t = _svc.DeleteTool(id);
        LogService.WriteLog(Uid, "MIFC_TOOL_DELETE", $"{Ref(t)} | {(t.IsBuiltIn ? "override removed (back to default)" : "custom deleted")}", t.ToolKey);
        return NoContent();
    }, "ลบเครื่องมือไม่สำเร็จ");

    [HttpGet("{id:int}/image")]
    public IActionResult Image(int id) => Run(Me?.CanViewMifc == true, () =>
    {
        var t = _svc.Tool(id);
        string p = MifcService.ImagePath(id, t.ImageFile);
        if (p == null || !System.IO.File.Exists(p)) return NotFound(new { message = "ยังไม่มีรูปของเครื่องมือนี้" });
        return PhysicalFile(p, MifcRules.ImageContentType(p), new DateTimeOffset(System.IO.File.GetLastWriteTimeUtc(p)), null);
    }, "โหลดรูปไม่สำเร็จ");

    [HttpPost("{id:int}/image")]
    [RequestSizeLimit(MifcRules.MaxImageBytes + 1_000_000)]
    public async Task<IActionResult> UploadImage(int id, IFormFile file)
    {
        if (Guard(Me?.CanEditMifc == true) is { } g) return g;
        try
        {
            if (file == null || file.Length == 0) return Fail("กรุณาเลือกไฟล์รูป");
            if (file.Length > MifcRules.MaxImageBytes) return Fail("รูปใหญ่เกิน 2 MB");   // before reading it into memory
            byte[] data;
            await using (var ms = new MemoryStream()) { await file.CopyToAsync(ms); data = ms.ToArray(); }
            string ext = MifcRules.ImageExt(data);
            if (ext == null) return Fail("รองรับเฉพาะรูป PNG / JPG / WEBP");
            var t = await _svc.SaveImage(id, data, ext, Uid);
            LogService.WriteLog(Uid, "MIFC_TOOL_IMAGE", $"{Ref(t)} | IMAGE uploaded {t.ImageFile} ({data.Length:N0} bytes)", t.ToolKey);
            return Ok(Dto(t));
        }
        catch (MifcException e) { return StatusCode(e.Status, new { message = e.Message }); }
        catch (Exception ex) { return Fail(ex, "อัปโหลดรูปไม่สำเร็จ"); }
    }

    [HttpDelete("{id:int}/image")]
    public IActionResult DeleteImage(int id) => Run(Me?.CanEditMifc == true, () =>
    {
        var t = _svc.DeleteImage(id, Uid);
        LogService.WriteLog(Uid, "MIFC_TOOL_IMAGE", $"{Ref(t)} | IMAGE deleted", t.ToolKey);
        return Ok(Dto(t));
    }, "ลบรูปไม่สำเร็จ");
}
