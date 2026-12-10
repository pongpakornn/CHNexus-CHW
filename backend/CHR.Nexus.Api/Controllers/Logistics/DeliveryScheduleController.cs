using System.Globalization;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;
using Kinds = System.Collections.Generic.Dictionary<string, System.Collections.Generic.Dictionary<int, decimal>>;

namespace CHR.Nexus.Api.Controllers;

// DELIVERY & LOGISTICS > DELIVERY SCHEDULE (SystemID LG_DELIVERY): VIEW = open / export · ADD = edit cells, add / remove part, import.
// Customer cards -> customer grid like WORK ORDER FOLLOW; parts = LG.DsItems the user selects; cells = LG.DsCells (script 96).
// Broadcast "logistics" comes from LivePublishMiddleware (area = first route segment after /api, listed in NoDataAreas).
[Route("api/logistics")]
public sealed class DeliveryScheduleController : AppController
{
    private readonly DeliveryScheduleService _svc = new();
    private readonly UploadCache _uploads;
    public DeliveryScheduleController(UploadCache uploads) => _uploads = uploads;

    private static bool Ready => DbSchema.HasLgDelivery && DeliveryScheduleService.HasItems();
    private IActionResult NotReady() => Fail("ฐานข้อมูลยังไม่มีตาราง DELIVERY SCHEDULE (database/nexus/91_Lg_Delivery_Schedule.sql + 96_Lg_Delivery_Items.sql)");
    private bool CanView => Me?.CanViewLgDelivery == true;
    private bool CanEdit => Me?.CanViewLgDelivery == true && Me.CanAddLgDelivery;
    private static string Clip(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }
    private static string ImageUrl(string f) => string.IsNullOrWhiteSpace(f) ? null : $"/api/images/file?name={Uri.EscapeDataString(f)}";
    private sealed record DsState(DateTime Month, List<WorkOrderFollowExcel.DsPart> Parts);

    [HttpGet("meta")]
    public IActionResult Meta()
    {
        if (!CanView) return Deny();
        return Ok(new { ready = Ready, can = new { view = Me.CanViewLgDelivery, add = Me.CanAddLgDelivery } });
    }

    [HttpGet("delivery/months")]
    public IActionResult Months()
    {
        if (!CanView) return Deny();
        if (!Ready) return NotReady();
        try { return Ok(_svc.Months()); } catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }

    // landing: one card per customer
    [HttpGet("delivery/customers")]
    public IActionResult Customers([FromQuery] string month)
    {
        if (!CanView) return Deny();
        if (!Ready) return NotReady();
        if (!WorkOrderFollowRules.TryMonth(month, out var m)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)");
        try
        {
            var cards = _svc.Cards(m).Select(c => new { customer = c.Customer, name = c.Name, parts = c.Parts, plan = c.Plan, actl = c.Actl, updatedAt = c.UpdatedAt });
            return Ok(new { month = m.ToString("yyyy-MM"), customers = cards, lastFile = _svc.LastFile(m) });
        }
        catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }

    // ADD CUSTOMER picker: same source as WOF REGISTER PLAN (Master.Customers)
    [HttpGet("delivery/master-customers")]
    public IActionResult MasterCustomers()
    {
        if (!CanView) return Deny();
        if (!Ready) return NotReady();
        try { return Ok(new WorkOrderFollowService().Customers().Select(c => new { code = c.Code, name = c.Name })); } catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }

    // customer page: the customer's selected parts (all months) + this month's cells
    [HttpGet("delivery/customer")]
    public IActionResult Customer([FromQuery] string customer, [FromQuery] string month)
    {
        if (!CanView) return Deny();
        if (!Ready) return NotReady();
        if (!WorkOrderFollowRules.TryMonth(month, out var m)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)");
        customer = Clip(customer, 100);
        if (customer.Length == 0) return Fail("ไม่พบลูกค้า");
        try
        {
            if (!_svc.CustomerKnown(customer)) return Fail("ไม่พบลูกค้านี้");
            var items = _svc.Items(customer);
            var cells = _svc.CellsOf(m, customer);
            Dictionary<string, decimal> K(int id, string k) => cells.GetValueOrDefault(id)?.GetValueOrDefault(k)?.ToDictionary(e => e.Key.ToString(CultureInfo.InvariantCulture), e => e.Value) ?? new();
            var rows = items.Select(i => new
            {
                itemId = i.ItemId, partId = i.PartId, partNo = i.PartNo, partName = i.PartName ?? "", partCode = i.PartCode ?? "", partA = i.PartA ?? "", partB = i.PartB ?? "", packSize = i.PackSize,
                imageUrl = ImageUrl(i.ImageFileName), po = i.Po ?? "", order = i.OrderQty, sortNo = i.SortNo, matched = i.PartId != null,
                plan = K(i.ItemId, "PLAN"), actl = K(i.ItemId, "ACTL"), bal = K(i.ItemId, "BAL"), stock = K(i.ItemId, "STOCK")
            });
            return Ok(new { month = m.ToString("yyyy-MM"), customer, name = _svc.CustomerName(customer), rows, lastFile = _svc.LastFile(m) });
        }
        catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }

    // ADD PART picker: same search as WOF (the customer's parts first)
    [HttpGet("delivery/parts")]
    public IActionResult Parts([FromQuery] string customer, [FromQuery] string q)
    {
        if (!CanView) return Deny();
        if (!Ready) return NotReady();
        try { return Ok(new WorkOrderFollowService().SearchParts(Clip(customer, 50), Clip(q, 100)).Select(p => new { p.PartId, p.PartCode, p.PartA, p.PartB, p.PartNo, p.PartName, p.PackSize, p.Customer, imageUrl = ImageUrl(p.ImageFileName) })); }
        catch (Exception ex) { return Fail(ex, "ค้นหาไม่สำเร็จ"); }
    }

    public sealed record ItemAdd(string Customer, int PartId);

    [HttpPost("delivery/items")]
    public IActionResult AddItem([FromBody] ItemAdd req)
    {
        if (!CanEdit) return Deny();
        if (!Ready) return NotReady();
        string cu = Clip(req?.Customer, 100);
        if (cu.Length == 0) return Fail("ไม่พบลูกค้า");
        try
        {
            if (!_svc.CustomerKnown(cu)) return Fail("ไม่พบลูกค้านี้");
            var part = new WorkOrderFollowService().GetPart(req.PartId);
            if (part == null) return Fail("ไม่พบชิ้นงานนี้");
            var id = _svc.AddItem(cu, part, Uid);
            if (id == null) return Fail("ชิ้นงานนี้อยู่ในรายการของลูกค้าแล้ว");
            LogService.WriteLog(Uid, "LG_DELIVERY_ADDPART", $"{cu} | {part.PartNo} (Part #{part.PartId})", "LG_DELIVERY");
            return Ok(new { itemId = id });
        }
        catch (Exception ex) { return Fail(ex, "เพิ่มชิ้นงานไม่สำเร็จ"); }
    }

    [HttpDelete("delivery/items/{itemId:int}")]
    public IActionResult DeleteItem(int itemId)
    {
        if (!CanEdit) return Deny();
        if (!Ready) return NotReady();
        try
        {
            var cu = _svc.ItemCustomers(new[] { itemId });
            if (!cu.TryGetValue(itemId, out var customer)) return Fail("ไม่พบชิ้นงานนี้");
            _svc.DeleteItem(itemId);
            LogService.WriteLog(Uid, "LG_DELIVERY_DELPART", $"{customer} | item #{itemId}", "LG_DELIVERY");
            return Ok(new { deleted = true });
        }
        catch (Exception ex) { return Fail(ex, "ลบชิ้นงานไม่สำเร็จ"); }
    }

    public sealed record CellEdit(int ItemId, string Kind, int Day, decimal? Qty);
    public sealed record CellsReq(string Month, List<CellEdit> Cells);

    [HttpPut("delivery/cells")]
    public IActionResult Cells([FromBody] CellsReq req)
    {
        if (!CanEdit) return Deny();
        if (!Ready) return NotReady();
        if (req == null || !WorkOrderFollowRules.TryMonth(req.Month, out var m)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)");
        var cells = req.Cells;
        if (cells == null || cells.Count == 0) return Ok(new { saved = 0 });
        if (cells.Any(c => c == null)) return Fail("ข้อมูลช่องไม่ถูกต้อง");
        if (cells.Count > 2000) return Fail("ส่งข้อมูลครั้งละไม่เกิน 2,000 ช่อง");
        int days = DateTime.DaysInMonth(m.Year, m.Month);
        foreach (var c in cells) if (DeliveryScheduleRules.CheckCell(c.Kind, c.Day, c.Qty, days) is { } msg) return Fail(msg);
        try
        {
            var own = _svc.ItemCustomers(cells.Select(c => c.ItemId).Distinct());
            if (cells.Any(c => !own.ContainsKey(c.ItemId))) return Fail("รายการไม่ตรงกับตาราง (อาจถูกลบไปแล้ว)");
            _svc.SaveCells(m, cells.Select(c => (c.ItemId, c.Kind, c.Day, c.Qty)), Uid);
            LogService.WriteLog(Uid, "LG_DELIVERY_CELLS", $"{string.Join(",", own.Values.Distinct())} | {m:yyyy-MM} | {cells.Count} cells", "LG_DELIVERY");
            return Ok(new { saved = cells.Count });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- IMPORT (ImportReview contract: preview -> apply)
    private static string Tot(Kinds k, string kind) => DeliveryScheduleRules.Total(kind, k.GetValueOrDefault(kind)).ToString("0.##", CultureInfo.InvariantCulture);

    [HttpPost("delivery/preview")]
    [RequestSizeLimit(30_000_000)]
    public async Task<IActionResult> Preview([FromQuery] string month, IFormFile file)
    {
        if (!CanEdit) return Deny();
        if (!Ready) return NotReady();
        if (!WorkOrderFollowRules.TryMonth(month, out var m)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)");
        string path;
        try { path = await SaveUpload(file); } catch (Exception ex) { return Fail(ex); }
        try
        {
            var parts = WorkOrderFollowExcel.ReadDeliverySchedule(path, DateTime.DaysInMonth(m.Year, m.Month));
            TryDelete(path);
            if (parts.Count == 0) return Fail("ไม่พบข้อมูลในไฟล์ (ต้องมีหัวตารางที่แถว 3: PART NO. / DATE / 1..31 และแถว PLAN / ACTL / BAL / STOCK)");
            var plan = _svc.Plan(m, parts);
            var master = new WorkOrderFollowService().Customers().ToDictionary(c => c.Code, c => c.Name, StringComparer.OrdinalIgnoreCase);
            var rows = plan.Select(r =>
            {
                bool exists = r.ItemId != null && !r.Revive;
                string st = r.Duplicate ? ImportReview.Duplicate : !exists ? ImportReview.New : DeliveryScheduleRules.SameCells(r.Cells, r.Old) ? ImportReview.Same : ImportReview.Changed;
                var notes = new List<string>();
                if (r.Duplicate) notes.Add("ซ้ำในไฟล์ (Part เดียวกันของลูกค้านี้) · ไม่นำเข้า");
                else
                {
                    if (!exists) notes.Add("เพิ่ม Part ใหม่");
                    if (r.PartId == null) notes.Add("ไม่พบใน Master Parts");
                    if (r.ItemId == null && !master.ContainsKey(r.Customer)) notes.Add("ลูกค้าไม่อยู่ใน Master");
                }
                var fields = DeliveryScheduleRules.KindNames.Select(k => new ImportField(k, exists && !r.Duplicate ? Tot(r.Old, k) : null, Tot(r.Cells, k))).ToList();
                return new ImportRowDto(r.Key, st, r.PartNo, master.GetValueOrDefault(r.Customer, r.Customer), fields, notes.Count == 0 ? null : string.Join(" · ", notes), null);
            }).ToList();
            string id = _uploads.Put("", file.FileName, Uid, "lgds", new DsState(m, parts));
            return Ok(new ImportPreviewDto(id, file.FileName, $"DELIVERY SCHEDULE · {m:MMMM yyyy}", rows, new()));
        }
        catch (InvalidOperationException ex) { TryDelete(path); return Fail(ex.Message); }
        catch (Exception ex) { TryDelete(path); return Fail(ex, "อ่านไฟล์ไม่สำเร็จ"); }
    }

    [HttpPost("delivery/import/apply")]
    public IActionResult ImportApply([FromBody] ImportApplyRequest req)
    {
        if (!CanEdit) return Deny();   // re-check at apply time
        if (!Ready) return NotReady();
        var it = string.IsNullOrEmpty(req?.Id) ? null : _uploads.Get(req.Id, Uid, "lgds");
        if (it == null) return Fail("ไฟล์หมดเวลาแล้ว กรุณาเลือกไฟล์ใหม่");
        var st = (DsState)it.State;
        var skip = (req.Exclude ?? new()).ToHashSet();
        try
        {
            var rows = _svc.Plan(st.Month, st.Parts).Where(r => !r.Duplicate && !skip.Contains(r.Key)).ToList();   // matched again against the current DB
            if (rows.Count == 0) { _uploads.Remove(req.Id); return Ok(new { message = "ไม่มียอดที่ต้องนำเข้า" }); }
            var (np, created, nc) = _svc.Apply(st.Month, rows, it.FileName, Uid);
            _uploads.Remove(req.Id);
            LogService.WriteLog(Uid, "LG_DELIVERY_IMPORT", $"{st.Month:yyyy-MM} | File: {it.FileName} | {rows.Select(r => r.Customer).Distinct().Count()} customers | {np} parts ({created} new) | {nc} cells", "LG_DELIVERY");
            return Ok(new { message = $"นำเข้า Delivery Schedule {st.Month:MMM yyyy} แล้ว ({np:N0} Part · เพิ่ม Part ใหม่ {created:N0} · {nc:N0} ช่อง)" });
        }
        catch (Exception ex) { return Fail(ex, "นำเข้าไม่สำเร็จ"); }
    }

    [HttpGet("delivery/export")]
    public IActionResult Export([FromQuery] string month, [FromQuery] string customer = null)
    {
        if (!CanView) return Deny();
        if (!Ready) return NotReady();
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
        if (!CanView) return Deny();
        if (!Ready) return NotReady();
        DateTime? m = null;
        if (!string.IsNullOrWhiteSpace(month)) { if (!WorkOrderFollowRules.TryMonth(month, out var mm)) return Fail("เดือนไม่ถูกต้อง (yyyy-MM)"); m = mm; }
        try { return Ok(_svc.History(m)); } catch (Exception ex) { return Fail(ex, "โหลดไม่สำเร็จ"); }
    }
}
