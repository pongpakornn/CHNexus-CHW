using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// MASTER DATA › PRODUCT STRUCTURE (BOM) v1 - BomService, rights PpSetup (VIEW / ADD / EDIT / DEL), button name "ROUTING"
//   GET list (VIEW) · POST (ADD) · PUT {id} (EDIT) · DELETE {id} (DEL, steps + lines go too) · GET {id}/routing (VIEW) · PUT {id}/routing (EDIT, one transaction)
//   every write -> Activity Log + live "bom"
[Route("api/master/bom")]
public sealed class BomController : AppController
{
    private readonly BomService _svc = new();

    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s; }
    private IActionResult Guard(bool ok) => !ok ? Deny() : !BomService.Ready() ? Fail("ฐานข้อมูลยังไม่รองรับ BOM กรุณารันสคริปต์ database/nexus/138_Bom_Routing.sql ก่อน") : null;
    private static void Changed() => LiveBus.Publish("bom");
    private static string Show(BomService.Head b) => $"BOM #{b.Id} PART {b.PartA} | NO {b.PartNo} | CUSTOMER {b.Customer} | {(b.IsActive ? "ACTIVE" : "INACTIVE")}";

    [HttpGet]
    public IActionResult All()
    {
        if (Guard(Me?.CanViewPpSetup == true) is { } g) return g;
        try { return Ok(new { can = new { add = Me.CanAddPpSetup, edit = Me.CanEditPpSetup, delete = Me.CanDeletePpSetup }, rows = _svc.All() }); }
        catch (Exception ex) { return Fail(ex, "โหลดรายการ BOM ไม่สำเร็จ"); }
    }

    public sealed record SaveRequest(int PartId, string Customer, string Remark, bool IsActive);

    private const string Taken = "PART นี้มี BOM อยู่แล้ว (1 PART มีได้ 1 BOM) ให้เปิดของเดิมเพื่อแก้ ROUTING";

    private IActionResult Check(SaveRequest req, int id, out string customer, out string remark)
    {
        customer = Text(req?.Customer, 50);
        remark = Text(req?.Remark, 500);
        if (req == null || req.PartId <= 0) return Fail("กรุณาเลือก PART");
        if (customer != null && customer.Length > 50) return Fail("CUSTOMER ยาวเกิน 50 ตัวอักษร");
        if (remark != null && remark.Length > 500) return Fail("REMARK ยาวเกิน 500 ตัวอักษร");
        if (!_svc.PartExists(req.PartId)) return Fail("ไม่พบ PART นี้ในระบบ");
        return _svc.PartTaken(req.PartId, id) ? Fail(Taken) : null;
    }

    [HttpPost]
    public IActionResult Add([FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanAddPpSetup == true) is { } g) return g;
        try
        {
            if (Check(req, 0, out var customer, out var remark) is { } bad) return bad;
            int id = _svc.Add(req.PartId, customer, remark, Uid);
            LogService.WriteLog(Uid, "BOM_ADD", Show(_svc.One(id)), id.ToString());
            Changed();
            return Ok(new { id, message = "เพิ่ม BOM แล้ว" });
        }
        catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number is 2627 or 2601) { return Fail(Taken); }   // two users added the same part at once
        catch (Exception ex) { return Fail(ex, "เพิ่ม BOM ไม่สำเร็จ"); }
    }

    [HttpPut("{id:int}")]
    public IActionResult Edit(int id, [FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanEditPpSetup == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบ BOM นี้" });
            if (Check(req, id, out var customer, out var remark) is { } bad) return bad;
            _svc.Update(id, req.PartId, customer, remark, req.IsActive, Uid);
            LogService.WriteLog(Uid, "BOM_EDIT", $"{Show(old)} > {Show(_svc.One(id))}", id.ToString());
            Changed();
            return Ok(new { message = "แก้ไข BOM แล้ว" });
        }
        catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number is 2627 or 2601) { return Fail(Taken); }
        catch (Exception ex) { return Fail(ex, "แก้ไข BOM ไม่สำเร็จ"); }
    }

    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id)
    {
        if (Guard(Me?.CanDeletePpSetup == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบ BOM นี้" });
            _svc.Delete(id);
            LogService.WriteLog(Uid, "BOM_DELETE", $"{Show(old)} (steps + lines deleted)", id.ToString());
            Changed();
            return Ok(new { message = "ลบ BOM แล้ว (รวมขั้นตอน ROUTING ทั้งหมด)" });
        }
        catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number == 547) { return Fail("ลบ BOM ไม่ได้: มี PRODUCTION ORDER หรือ Kanban ที่สร้างจาก BOM นี้อยู่"); }
        catch (Exception ex) { return Fail(ex, "ลบ BOM ไม่สำเร็จ"); }
    }

    [HttpGet("{id:int}/routing")]
    public IActionResult Routing(int id)
    {
        if (Guard(Me?.CanViewPpSetup == true) is { } g) return g;
        try
        {
            var h = _svc.One(id);
            if (h == null) return NotFound(new { message = "ไม่พบ BOM นี้" });
            return Ok(new { head = new { id = h.Id, partId = h.PartId, customer = h.Customer, partA = h.PartA, partNo = h.PartNo, partName = h.PartName, perBox = h.PerBox, packSize = h.PackSize, packing = h.PackSize, finalId = h.FinalId, imageUrl = BomService.ImageUrl(h.ImageFile) }, steps = _svc.Routing(id), mainKanban = _svc.MainKanban(h.PartId), options = _svc.Options(Me?.CanEditPpSetup == true) });
        }
        catch (Exception ex) { return Fail(ex, "โหลด ROUTING ไม่สำเร็จ"); }
    }

    /// <summary>PerBox belongs to the BOM head but is saved with the routing: null = cleared. FinalId is ignored (FLOW lives in Kanban Management, script 140) and saved as NULL</summary>
    public sealed record RoutingRequest(List<BomService.StepIn> Steps, int? PerBox = null, int? FinalId = null);

    // item picker (kind MAT / COMPONENT / WIP / FG) and coil list of a MAT item - read only, same right as the routing page
    [HttpGet("items")]
    public IActionResult Items(string kind, string q, string customer = null)
    {
        if (Guard(Me?.CanViewPpSetup == true) is { } g) return g;
        try { return Ok(_svc.Items(kind, q, string.IsNullOrWhiteSpace(customer) ? null : customer.Trim().ToUpperInvariant())); }
        catch (Exception ex) { return Fail(ex, "ค้นหารายการไม่สำเร็จ"); }
    }

    [HttpGet("coils")]
    public IActionResult Coils(int partId)
    {
        if (Guard(Me?.CanViewPpSetup == true) is { } g) return g;
        try { return Ok(_svc.Coils(partId)); }
        catch (Exception ex) { return Fail(ex, "โหลด COIL ไม่สำเร็จ"); }
    }

    [HttpPut("{id:int}/routing")]
    public IActionResult SaveRouting(int id, [FromBody] RoutingRequest req)
    {
        if (Guard(Me?.CanEditPpSetup == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบ BOM นี้" });
            if (BomService.CleanRouting(req?.Steps, out var steps) is { } bad) return Fail(bad);
            int n = 0;
            foreach (var s in steps)
            {
                n++;
                if (s.KanbanType != null && !KanbanService.TypeActive(s.KanbanType)) return Fail($"ขั้นตอนที่ {n}: ไม่พบ KANBAN TYPE \"{s.KanbanType}\"");
            }
            if (req.PerBox is <= 0 or > 1_000_000) return Fail("PER BOX ต้องมากกว่า 0");
            if (_svc.CheckRefs(steps) is { } refErr) return Fail(refErr);
            if (!_svc.SaveRouting(id, steps, Uid, req.PerBox, null)) return NotFound(new { message = "ไม่พบ BOM นี้" });
            LogService.WriteLog(Uid, "BOM_ROUTING", $"{Show(old)} | ROUTING saved: {steps.Count} steps, {steps.Sum(s => s.Lines.Count)} detail lines", id.ToString());
            Changed();
            return Ok(new { message = "บันทึก ROUTING แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึก ROUTING ไม่สำเร็จ"); }
    }
}
