using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// DELIVERY & LOGISTICS > DELIVERY SCHEDULE (SystemID LG_DELIVERY): VIEW = open / export · ADD = import.
// Broadcast "logistics" comes from LivePublishMiddleware (area = first route segment after /api, listed in NoDataAreas).
[Route("api/logistics")]
public sealed class DeliveryScheduleController : AppController
{
    private readonly DeliveryScheduleService _svc = new();
    private readonly UploadCache _uploads;
    public DeliveryScheduleController(UploadCache uploads) => _uploads = uploads;

    private IActionResult NotReady() => Fail("ฐานข้อมูลยังไม่มีตาราง DELIVERY SCHEDULE (database/nexus/91_Lg_Delivery_Schedule.sql)");
    private sealed record DsState(DateTime Month, List<WorkOrderFollowExcel.DsPart> Parts);
    public sealed record DsImportReq(string Id, List<string> Sheets);

    [HttpGet("meta")]
    public IActionResult Meta()
    {
        if (Me?.CanViewLgDelivery != true) return Deny();
        return Ok(new { ready = DbSchema.HasLgDelivery, can = new { view = Me.CanViewLgDelivery, add = Me.CanAddLgDelivery } });
    }

    [HttpGet("delivery/months")]
    public IActionResult Months()
    {
        if (Me?.CanViewLgDelivery != true) return Deny();
        if (!DbSchema.HasLgDelivery) return NotReady();
        try { return Ok(_svc.Months()); } catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }

    [HttpGet("delivery")]
    public IActionResult Get([FromQuery] string month)
    {
        if (Me?.CanViewLgDelivery != true) return Deny();
        if (!DbSchema.HasLgDelivery) return NotReady();
        if (!WorkOrderFollowRules.TryMonth(month, out var m)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)");
        try
        {
            var rows = _svc.Rows(m);
            var customers = rows.GroupBy(r => r.Customer).Select(g => new { name = g.Key, parts = g.Count() });
            return Ok(new { month = m.ToString("yyyy-MM"), customers, rows = rows.Select(r => new { customer = r.Customer, partNo = r.PartNo, po = r.Po, order = r.Order, sortNo = r.SortNo, plan = r.Plan, actl = r.Actl, bal = r.Bal, stock = r.Stock }), lastFile = _svc.LastFile(m) });
        }
        catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }

    [HttpPost("delivery/preview")]
    [RequestSizeLimit(30_000_000)]
    public async Task<IActionResult> Preview([FromQuery] string month, IFormFile file)
    {
        if (Me?.CanViewLgDelivery != true || !Me.CanAddLgDelivery) return Deny();
        if (!DbSchema.HasLgDelivery) return NotReady();
        if (!WorkOrderFollowRules.TryMonth(month, out var m)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)");
        string path;
        try { path = await SaveUpload(file); } catch (Exception ex) { return Fail(ex); }
        try
        {
            var parts = WorkOrderFollowExcel.ReadDeliverySchedule(path, DateTime.DaysInMonth(m.Year, m.Month));
            TryDelete(path);
            if (parts.Count == 0) return Fail("ไม่พบข้อมูลในไฟล์ (ต้องมีหัวตารางที่แถว 3: PART NO. / DATE / 1..31 และแถว PLAN / ACTL / BAL / STOCK)");
            var exist = _svc.ExistingCustomers(m);
            var sheets = parts.GroupBy(p => p.Sheet).Select(g => new { name = g.Key, parts = g.Count(), exists = exist.Contains(g.Key) }).ToList();
            string id = _uploads.Put("", file.FileName, Uid, "lgds", new DsState(m, parts));
            return Ok(new { id, file = file.FileName, sheets });
        }
        catch (InvalidOperationException ex) { TryDelete(path); return Fail(ex.Message); }
        catch (Exception ex) { TryDelete(path); return Fail(ex, "อ่านไฟล์ไม่สำเร็จ"); }
    }

    [HttpPost("delivery/import")]
    public IActionResult Import([FromBody] DsImportReq req)
    {
        if (Me?.CanViewLgDelivery != true || !Me.CanAddLgDelivery) return Deny();   // re-check at apply time
        if (!DbSchema.HasLgDelivery) return NotReady();
        var it = string.IsNullOrEmpty(req?.Id) ? null : _uploads.Get(req.Id, Uid, "lgds");
        if (it == null) return Fail("ไฟล์หมดเวลาแล้ว กรุณาเลือกไฟล์ใหม่");
        var st = (DsState)it.State;
        var pick = (req.Sheets ?? new()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var parts = st.Parts.Where(p => pick.Contains(p.Sheet)).ToList();
        if (parts.Count == 0) return Fail("ไม่ได้เลือกชีทที่จะนำเข้า");
        try
        {
            var (np, nc) = _svc.Import(st.Month, parts, it.FileName, Uid);
            _uploads.Remove(req.Id);
            string sheets = string.Join(", ", parts.Select(p => p.Sheet).Distinct(StringComparer.OrdinalIgnoreCase));
            LogService.WriteLog(Uid, "LG_DELIVERY_IMPORT", $"{st.Month:yyyy-MM} | File: {it.FileName} | Sheets: {sheets} | {np} parts | {nc} cells", "LG_DELIVERY");
            return Ok(new { message = $"นำเข้า Delivery Schedule {st.Month:MMM yyyy} แล้ว ({np:N0} Part · {nc:N0} ช่อง)" });
        }
        catch (Exception ex) { return Fail(ex, "นำเข้าไม่สำเร็จ"); }
    }

    [HttpGet("delivery/export")]
    public IActionResult Export([FromQuery] string month, [FromQuery] string customer = null)
    {
        if (Me?.CanViewLgDelivery != true) return Deny();
        if (!DbSchema.HasLgDelivery) return NotReady();
        if (!WorkOrderFollowRules.TryMonth(month, out var m)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)");
        try
        {
            var rows = _svc.Rows(m, customer);
            if (rows.Count == 0) return Fail("ไม่มีข้อมูลให้ส่งออก");
            string cu = string.IsNullOrWhiteSpace(customer) ? "" : "_" + new string(customer.Trim().Where(ch => char.IsLetterOrDigit(ch) || ch is '-' or '_').ToArray());
            LogService.WriteLog(Uid, "LG_DELIVERY_EXPORT", $"{m:yyyy-MM} | {(string.IsNullOrWhiteSpace(customer) ? "ALL" : customer.Trim())} | {rows.Count} parts", "LG_DELIVERY");
            return File(DeliveryScheduleService.Export(m, rows), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"Delivery_Schedule_{m:yyyy-MM}{cu}.xlsx");
        }
        catch (Exception ex) { return Fail(ex, "ส่งออกไม่สำเร็จ"); }
    }

    [HttpGet("delivery/history")]
    public IActionResult History([FromQuery] string month = null)
    {
        if (Me?.CanViewLgDelivery != true) return Deny();
        if (!DbSchema.HasLgDelivery) return NotReady();
        DateTime? m = null;
        if (!string.IsNullOrWhiteSpace(month)) { if (!WorkOrderFollowRules.TryMonth(month, out var mm)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)"); m = mm; }
        try { return Ok(_svc.History(m)); } catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }
}
