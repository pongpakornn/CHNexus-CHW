using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// PALLET CONTROL (SystemID PalletControl): VIEW = summary / rows · EDIT = SYNC from PalletDB. Realtime topic "pallets" (LiveBus, published by the sync).
[Route("api/pallets")]
public sealed class PalletController : AppController
{
    private readonly PalletService _svc = new();
    private readonly PalletMasterService _m = new();
    private readonly UploadCache _uploads;
    public PalletController(UploadCache uploads) => _uploads = uploads;
    private const string XlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private string Pc => HttpContext?.Connection.RemoteIpAddress?.ToString();
    private IActionResult Guard(bool can) => Me == null || !can ? Deny() : !DbSchema.HasPallet ? Fail("ฐานข้อมูลยังไม่มีตาราง Pallet Control (database/nexus/156_Pallet_Control.sql)") : null;
    private IActionResult GuardM(bool can) => Guard(can) ?? (DbSchema.HasPalletMaster ? null : Fail("ยังไม่ได้รันสคริปต์ 157 (database/nexus/157_Pallet_Master_Scan.sql)"));

    // generic Thai message to the client; full detail goes to the BUG LOG via SafeMessage
    private IActionResult Generic(Exception ex, string msg) { SafeMessage(ex, msg); return Fail(msg); }

    [HttpGet("summary")]
    public IActionResult Summary()
    {
        var g = Guard(Me?.CanViewPallet == true); if (g != null) return g;
        try
        {
            _svc.AutoSync(TimeSpan.FromMinutes(5));
            return Ok(new { customers = _svc.Summary(), syncedAt = _svc.SyncedAt(), canSync = Me.CanEditPallet && PalletService.SourceReady });
        }
        catch (Exception ex) { return Generic(ex, "โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    [HttpGet]
    public IActionResult List([FromQuery] string customer)
    {
        var g = Guard(Me?.CanViewPallet == true); if (g != null) return g;
        try { return Ok(new { rows = _svc.Rows(customer).Select(r => new { palletCode = r.PalletCode, palletType = r.PalletType, status = r.Status, statusText = r.StatusText, updatedAt = r.UpdatedAt }) }); }
        catch (Exception ex) { return Generic(ex, "โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    [HttpPost("sync")]
    public IActionResult Sync()
    {
        var g = Guard(Me?.CanEditPallet == true); if (g != null) return g;
        try
        {
            var r = _svc.Sync();
            LogService.WriteLog(Uid, "PALLET_SYNC", $"+{r.Added} new · {r.Updated} changed · {r.Unchanged} same · {r.Total} total", "PalletControl");
            return Ok(r);
        }
        catch (PalletSyncException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Generic(ex, "ซิงก์ไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    // ---------------------------------------------------------------- MASTER (VIEW = list · EDIT = add / import)
    [HttpGet("master")]
    public IActionResult Master([FromQuery] string customer)
    {
        var g = GuardM(Me?.CanViewPallet == true); if (g != null) return g;
        try
        {
            var rows = _m.Master(customer);
            var customers = _svc.Summary().Select(x => new { customer = x.Customer, name = x.Name, count = x.Total });
            return Ok(new { rows = rows.Select(r => new { palletCode = r.PalletCode, palletType = r.PalletType, customer = r.Customer, customerName = r.CustomerName, status = r.Status, statusText = r.StatusText, origin = r.Origin, createdAt = r.CreatedAt, createdBy = r.CreatedBy }), customers });
        }
        catch (Exception ex) { return Generic(ex, "โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    // customer picker for "add pallet" (all active Master.Customers) - needs only the pallet EDIT right, not MASTER DATA
    [HttpGet("customers")]
    public IActionResult PickCustomers()
    {
        var g = Guard(Me?.CanEditPallet == true); if (g != null) return g;
        try { return Ok(new { customers = _m.PickCustomers() }); }
        catch (Exception ex) { return Generic(ex, "โหลดรายชื่อลูกค้าไม่สำเร็จ"); }
    }

    public sealed record AddRequest(string Customer, string PalletType, string PalletCode);

    [HttpPost("master")]
    public IActionResult Add([FromBody] AddRequest req)
    {
        var g = GuardM(Me?.CanEditPallet == true); if (g != null) return g;
        if (req == null) return Fail("ข้อมูลไม่ถูกต้อง");
        try
        {
            _m.Add(req.Customer, req.PalletType, req.PalletCode, Uid, Pc);
            LogService.WriteLog(Uid, "PALLET_ADD", $"{req.PalletCode?.Trim()} | {req.PalletType?.Trim()} | {req.Customer?.Trim()}", "PalletControl");
            return Ok(new { message = $"เพิ่มพาเลท {req.PalletCode.Trim()} แล้ว" });
        }
        catch (PalletInputException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Generic(ex, "เพิ่มพาเลทไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    public sealed record QrPdfRequest(List<string> Codes);

    // EXPORT QR › SYSTEM: same A4 QR sheet as Product Control / Layout (QR = pallet code, pallet code under it)
    [HttpPost("export-qr")]
    public IActionResult ExportQr([FromBody] QrPdfRequest req)
    {
        var g = GuardM(Me?.CanViewPallet == true); if (g != null) return g;
        var want = (req?.Codes ?? new()).Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => c.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Take(5000).ToList();
        var known = new HashSet<string>(_m.Master(null).Select(r => r.PalletCode), StringComparer.OrdinalIgnoreCase);
        var codes = want.Where(known.Contains).ToList();
        if (codes.Count == 0) return Fail("กรุณาเลือกพาเลทที่ต้องการ Export อย่างน้อย 1 รายการ");
        try
        {
            string pdf = new ExportService().GenerateQrListPdf(codes.Select(c => (c, (IList<string>)new[] { c })), "Pallet", "PALLET_QR");
            LogService.WriteLog(Uid, "PALLET_QR_EXPORT", $"PDF SYSTEM | {codes.Count} QR: {string.Join(", ", codes.Take(60))}{(codes.Count > 60 ? " …" : "")}", "PALLET");
            return Download(pdf, "application/pdf");
        }
        catch (Exception ex) { return Generic(ex, "Export ไม่สำเร็จ"); }
    }

    [HttpGet("template")]
    public IActionResult Template()
    {
        var g = GuardM(Me?.CanEditPallet == true); if (g != null) return g;
        try
        {
            using var wb = _m.Template();
            using var ms = new MemoryStream(); wb.SaveAs(ms);
            return File(ms.ToArray(), XlsxType, "PALLET_TEMPLATE.xlsx");
        }
        catch (Exception ex) { return Generic(ex, "สร้าง Template ไม่สำเร็จ"); }
    }

    [HttpPost("import")]
    [RequestSizeLimit(30_000_000)]
    public async Task<IActionResult> Import(IFormFile file)
    {
        var g = GuardM(Me?.CanEditPallet == true); if (g != null) return g;
        string path;
        try { path = await SaveUpload(file); } catch (Exception ex) { return Fail(ex); }
        try
        {
            List<PalletMasterService.Src> src;
            using (var wb = new ClosedXML.Excel.XLWorkbook(path)) (src, _) = _m.Parse(wb.Worksheets.First());
            TryDelete(path);
            var (rows, errors) = _m.Preview(src);
            string id = _uploads.Put("", file.FileName, Uid, "pallet-import", new PalletMasterService.State(src));
            return Ok(new ImportPreviewDto(id, file.FileName, "PALLET", rows, errors));
        }
        catch (InvalidOperationException ex) { TryDelete(path); return Fail(ex.Message); }
        catch (Exception ex) { TryDelete(path); return Fail(ex, "อ่านไฟล์ไม่สำเร็จ"); }
    }

    [HttpPost("import/apply")]
    public IActionResult ImportApply([FromBody] ImportApplyRequest req)
    {
        var g = GuardM(Me?.CanEditPallet == true); if (g != null) return g;
        var it = string.IsNullOrEmpty(req?.Id) ? null : _uploads.Get(req.Id, Uid, "pallet-import");
        if (it == null) return Fail("ไฟล์หมดเวลาแล้ว กรุณาเลือกไฟล์ใหม่");
        try
        {
            var (added, same, skipped) = _m.Apply((PalletMasterService.State)it.State, req, Uid, Pc);
            _uploads.Remove(req.Id);
            LogService.WriteLog(Uid, "PALLET_IMPORT", $"File: {it.FileName} | Added: {added} | Same: {same} | Skipped: {skipped}", "PalletControl");
            return Ok(new { added, same, skipped, message = $"นำเข้าพาเลทแล้ว: เพิ่ม {added:N0} · มีอยู่แล้ว {same:N0} · ข้าม {skipped:N0}" });
        }
        catch (Exception ex) { return Generic(ex, "นำเข้าไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    // ---------------------------------------------------------------- SCAN (needs Multi-Scanner VIEW + PALLET CONTROL VIEW; any pallet, no customer / stock scope)
    public sealed record ScanRequest(string Code, string Action);

    [HttpPost("scan")]
    public IActionResult Scan([FromBody] ScanRequest req)
    {
        var g = GuardM(Me?.CanPalletScan == true); if (g != null) return g;
        if (req == null) return Fail("ข้อมูลไม่ถูกต้อง");
        try
        {
            var r = _m.Scan(req.Code, req.Action, Uid, Pc);
            LogService.WriteLog(Uid, "PALLET_SCAN", $"{PalletScanRules.ParseCode(req.Code)} | {r.StatusBefore} -> {r.Action}{(r.SameStatus ? " (same)" : "")}", "PalletControl");
            return Ok(new { pallet = r.Pallet, action = r.Action, statusBefore = r.StatusBefore, sameStatus = r.SameStatus, movedAt = r.MovedAt });
        }
        catch (PalletInputException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Generic(ex, "บันทึกการสแกนไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    private static object Dto(PalletMoveRow m) => new { moveId = m.MoveId, palletCode = m.PalletCode, palletType = m.PalletType, customer = m.Customer, action = m.Action, statusBefore = m.StatusBefore, statusAfter = m.StatusAfter, by = m.By, movedAt = m.MovedAt };

    [HttpGet("moves")]
    public IActionResult Moves([FromQuery] string date)
    {
        var g = GuardM(Me?.CanPalletScan == true); if (g != null) return g;
        DateTime d = DateTime.Today;
        if (!string.IsNullOrWhiteSpace(date) && !DateTime.TryParseExact(date, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out d)) return Fail("รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)");
        try
        {
            var (rows, _) = _m.Moves(d.Date, d.Date.AddDays(1), null, null, 5000);
            return Ok(new { rows = rows.Select(Dto), summary = new { @in = rows.Count(r => r.Action == "IN"), @out = rows.Count(r => r.Action == "OUT"), repair = rows.Count(r => r.Action == "REPAIR") } });
        }
        catch (Exception ex) { return Generic(ex, "โหลดประวัติไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    [HttpGet("moves/history")]
    public IActionResult History([FromQuery] string from, [FromQuery] string to, [FromQuery] string code, [FromQuery] string action)
    {
        var g = GuardM(Me?.CanPalletScan == true); if (g != null) return g;
        DateTime f = DateTime.Today.AddDays(-30), t = DateTime.Today;
        var ci = System.Globalization.CultureInfo.InvariantCulture;
        if (!string.IsNullOrWhiteSpace(from) && !DateTime.TryParseExact(from, "yyyy-MM-dd", ci, System.Globalization.DateTimeStyles.None, out f)) return Fail("รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)");
        if (!string.IsNullOrWhiteSpace(to) && !DateTime.TryParseExact(to, "yyyy-MM-dd", ci, System.Globalization.DateTimeStyles.None, out t)) return Fail("รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)");
        try
        {
            var (rows, cut) = _m.Moves(f.Date, t.Date.AddDays(1), code, action, 2000);
            return Ok(new { rows = rows.Select(Dto), truncated = cut, summary = new { @in = rows.Count(r => r.Action == "IN"), @out = rows.Count(r => r.Action == "OUT"), repair = rows.Count(r => r.Action == "REPAIR") } });
        }
        catch (Exception ex) { return Generic(ex, "โหลดประวัติไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }
}
