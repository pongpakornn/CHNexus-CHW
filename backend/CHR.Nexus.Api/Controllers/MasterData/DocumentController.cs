using CHR.Nexus.Api.Web;
using Nexus.Helpers;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 📄 MASTER DATA › DOCUMENT CONTROL (/api/master/documents, script 119): Q-POINT · WI · OPERATOR SKILL · PACKING per part, versioned
//   view = MASTER DATA · upload = MASTER DATA edit · every upload goes to Activity Log
[Route("api/master/documents")]
public sealed class DocumentController : AppController
{
    private readonly PartDocumentService _svc;
    public DocumentController(IConfiguration cfg) => _svc = new PartDocumentService(cfg);

    private static readonly Dictionary<string, string> Label = new()
    {
        ["QPOINT"] = "Q-POINT", ["WI_OP"] = "WI - การปฏิบัติงาน", ["WI_ABN"] = "WI - สิ่งผิดปกติ", ["SKILL"] = "OPERATOR SKILL", ["PACKING"] = "PACKING STANDARD",
    };

    [HttpGet("customers")]
    public IActionResult Customers()
    {
        if (Me?.CanViewMasterData != true) return Deny();
        try { return Ok(new { can = new { upload = Me.CanEditMasterData }, customers = _svc.Customers() }); }
        catch (Exception ex) { return Fail(ex, "โหลดรายชื่อลูกค้าไม่สำเร็จ"); }
    }

    [HttpGet("parts")]
    public IActionResult Parts([FromQuery] string customer)
    {
        if (Me?.CanViewMasterData != true) return Deny();
        if (string.IsNullOrWhiteSpace(customer)) return Fail("กรุณาเลือก CUSTOMER");
        try { return Ok(_svc.Parts(customer.Trim())); }
        catch (Exception ex) { return Fail(ex, "โหลดรายการสินค้าไม่สำเร็จ"); }
    }

    [HttpGet("{partId:int}")]
    public IActionResult Slots(int partId)
    {
        if (Me?.CanViewMasterData != true) return Deny();
        try { return Ok(_svc.Slots(partId)); }
        catch (Exception ex) { return Fail(ex, "โหลดเอกสารไม่สำเร็จ"); }
    }

    [HttpGet("{partId:int}/{docType}/history")]
    public IActionResult History(int partId, string docType)
    {
        if (Me?.CanViewMasterData != true) return Deny();
        docType = (docType ?? "").ToUpperInvariant();
        if (!PartDocumentService.Types.Contains(docType)) return Fail("ชนิดเอกสารไม่ถูกต้อง");
        try { return Ok(_svc.History(partId, docType)); }
        catch (Exception ex) { return Fail(ex, "โหลดประวัติเอกสารไม่สำเร็จ"); }
    }

    [HttpPost("{partId:int}/{docType}")]
    [RequestSizeLimit(PartDocumentService.MaxBytes + 1024 * 1024)]
    public async Task<IActionResult> Upload(int partId, string docType, IFormFile file, [FromQuery] int? seq)   // seq = replace file N · none = add a new file
    {
        if (Me?.CanEditMasterData != true) return Deny();
        docType = (docType ?? "").ToUpperInvariant();
        if (!PartDocumentService.Types.Contains(docType)) return Fail("ชนิดเอกสารไม่ถูกต้อง");
        try
        {
            if (!_svc.PartExists(partId)) return Fail("ไม่พบสินค้านี้");
            var (doc, err) = await _svc.SaveAsync(partId, docType, file, Uid, seq);
            if (err != null) return Fail(err);
            LogService.WriteLog(Uid, "MASTER_DOCUMENT_UPLOAD", $"DOCUMENT: PART {partId} | {Label[docType]} #{doc.Seq} v{doc.Version} | {(seq == null ? "ADD" : "REPLACE")} | {doc.FileName} | {doc.SizeBytes} bytes", partId.ToString());
            return Ok(new { message = seq == null ? $"เพิ่ม {Label[docType]} ไฟล์ที่ {doc.Seq} แล้ว" : $"อัพโหลด {Label[docType]} ไฟล์ที่ {doc.Seq} เวอร์ชัน {doc.Version} แล้ว", doc });
        }
        catch (Exception ex) { return Fail(ex, "อัพโหลดเอกสารไม่สำเร็จ"); }
    }

    // inline stream for the preview (pdf / raster image only, never HTML)
    [HttpGet("file/{docId:int}")]
    public IActionResult FileOf(int docId)
    {
        if (Me?.CanViewMasterData != true) return Deny();
        try
        {
            var f = _svc.File(docId);
            if (f == null) return NotFound(new { message = "ไม่พบไฟล์เอกสาร" });
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            Response.Headers["Content-Disposition"] = "inline";
            return PhysicalFile(f.Value.Path, f.Value.ContentType);
        }
        catch (Exception ex) { return Fail(ex, "เปิดไฟล์เอกสารไม่สำเร็จ"); }
    }
}
