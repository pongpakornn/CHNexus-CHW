using System.Globalization;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// PRODUCTION PLAN › PRODUCTION ORDER (script 139) - rights PP_ORDER (VIEW / ADD / EDIT = edit + RELEASE + CANCEL) · no hard delete
//   GET orders?from&to&machine · GET orders/parts?q= · POST orders · PUT orders/{id} (PLANNED only) · POST orders/{id}/release · POST orders/{id}/cancel
//   every write -> Activity Log + live "pporder" (release / cancel also "kanban")
[Route("api/pp/orders")]
public sealed class ProdOrderController : AppController
{
    private readonly ProdOrderService _svc = new();
    private IActionResult Guard(bool ok) => !ok ? Deny() : !ProdOrderService.Ready() ? Fail("ฐานข้อมูลยังไม่รองรับ PRODUCTION ORDER กรุณารันสคริปต์ database/nexus/139_Bom_Kanban_Plan.sql ก่อน") : null;
    private static void Changed(bool kanban = false) { LiveBus.Publish("pporder"); if (kanban) LiveBus.Publish("kanban"); }
    private static bool Day(string s, out DateTime d) => DateTime.TryParseExact((s ?? "").Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out d);
    private static string Show(dynamic r) => $"{r.orderNo} | PART {r.partA} | NO {r.partNo} | MACHINE {r.machineCode ?? "-"} | {r.planDate} {r.shift ?? "-"} | QTY {r.qty} | PER BOX {r.perBox} | {r.status}";

    [HttpGet]
    public IActionResult All(string from, string to, string machine)
    {
        if (Guard(Me?.CanViewPpOrder == true) is { } g) return g;
        try
        {
            var f = Day(from, out var fd) ? fd : DateTime.Today.AddDays(-7);
            var t = Day(to, out var td) ? td : DateTime.Today.AddDays(30);
            if (t < f || (t - f).TotalDays > 400) return Fail("ช่วงวันที่ไม่ถูกต้อง (ไม่เกิน 400 วัน)");
            return Ok(new { can = new { add = Me.CanAddPpOrder, edit = Me.CanEditPpOrder }, rows = _svc.List(f, t, machine) });
        }
        catch (Exception ex) { return Fail(ex, "โหลด PRODUCTION ORDER ไม่สำเร็จ"); }
    }

    [HttpGet("preview-cards")]
    public IActionResult PreviewCards(int bomId, int qty, int perBox)
    {
        if (Guard(Me?.CanViewPpOrder == true) is { } g) return g;
        if (qty is < 1 or > ProdOrderRules.MaxQty || perBox is < 1 or > ProdOrderRules.MaxPerBox) return Fail("QTY / PER BOX ไม่ถูกต้อง");
        try { return Ok(_svc.PreviewCards(bomId, qty, perBox)); }
        catch (Exception ex) { return Fail(ex, "คำนวณจำนวนใบไม่สำเร็จ"); }
    }

    [HttpGet("parts")]
    public IActionResult Parts(string q)
    {
        if (Guard(Me?.CanViewPpOrder == true) is { } g) return g;
        try { return Ok(_svc.Parts(q)); }
        catch (Exception ex) { return Fail(ex, "ค้นหา PART ไม่สำเร็จ"); }
    }

    public sealed record SaveRequest(int BomId, string MachineCode, string PlanDate, string Shift, int Qty, int PerBox, string Remark);

    private IActionResult Check(SaveRequest r, out ProdOrderService.OrderIn o, out ProdOrderService.BomHead bom)
    {
        o = null; bom = null;
        if (r == null || !Day(r.PlanDate, out var d)) return Fail("กรุณาเลือกวันที่");
        if (ProdOrderService.CleanOrder(new(r.BomId, r.MachineCode, d, r.Shift, r.Qty, r.PerBox, r.Remark), out o) is { } bad) return Fail(bad);
        bom = _svc.Bom(o.BomId);
        if (bom == null) return Fail("ไม่พบ BOM ของ PART นี้");
        if (!bom.Active || bom.Steps == 0) return Fail("BOM นี้ยังไม่พร้อมใช้งาน (ปิดใช้งาน หรือยังไม่มีขั้นตอน ROUTING)");
        if (o.MachineCode != null && !_svc.MachineExists(o.MachineCode)) return Fail($"ไม่พบเครื่องจักร \"{o.MachineCode}\" ใน Machine Information");
        return null;
    }

    [HttpPost]
    public IActionResult Add([FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanAddPpOrder == true) is { } g) return g;
        try
        {
            if (Check(req, out var o, out var bom) is { } bad) return bad;
            var (id, no) = _svc.Add(o, bom.PartId, Uid);
            LogService.WriteLog(Uid, "PP_ORDER_ADD", Show(_svc.One(id)), no);
            Changed();
            return Ok(new { id, orderNo = no, message = $"สร้าง PRODUCTION ORDER {no} แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number is 2627 or 2601) { return Fail("เลข ORDER ซ้ำ (มีผู้ใช้อื่นสร้างพร้อมกัน) กรุณาลองใหม่"); }
        catch (Exception ex) { return Fail(ex, "สร้าง PRODUCTION ORDER ไม่สำเร็จ"); }
    }

    [HttpPut("{id:int}")]
    public IActionResult Edit(int id, [FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanEditPpOrder == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบ PRODUCTION ORDER นี้" });
            if (Check(req, out var o, out _) is { } bad) return bad;
            if ((int)old.bomId != o.BomId) return Fail("เปลี่ยน PART ไม่ได้ ให้ยกเลิกแล้วสร้างใหม่");
            if (!_svc.Update(id, o, Uid)) return Fail("แก้ไขไม่ได้: ORDER นี้ไม่ได้เป็น PLANNED แล้ว");
            LogService.WriteLog(Uid, "PP_ORDER_EDIT", $"{Show(old)} > {Show(_svc.One(id))}", (string)old.orderNo);
            Changed();
            return Ok(new { message = $"แก้ไข {old.orderNo} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "แก้ไข PRODUCTION ORDER ไม่สำเร็จ"); }
    }

    [HttpPost("{id:int}/release")]
    public IActionResult Release(int id)
    {
        if (Guard(Me?.CanEditPpOrder == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบ PRODUCTION ORDER นี้" });
            var r = _svc.Release(id, Uid);
            LogService.WriteLog(Uid, "PP_ORDER_RELEASE", $"{Show(old)} | RELEASED: {r.Cards} cards (PI {r.PiCards} / PW {r.PwCards}) | {string.Join(", ", r.Kanbans.Select(k => ((dynamic)k).code))}", r.OrderNo);
            Changed(true);
            return Ok(new { orderNo = r.OrderNo, cards = r.Cards, piCards = r.PiCards, pwCards = r.PwCards, kanbans = r.Kanbans, message = $"ปล่อย {r.OrderNo} แล้ว · สร้างใบ Kanban {r.Cards:N0} ใบ (ผลิต {r.PiCards:N0} / เบิก {r.PwCards:N0})" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "ปล่อย PRODUCTION ORDER ไม่สำเร็จ"); }
    }

    [HttpPost("{id:int}/cancel")]
    public IActionResult Cancel(int id)
    {
        if (Guard(Me?.CanEditPpOrder == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบ PRODUCTION ORDER นี้" });
            string was = _svc.Cancel(id, Uid, out int removed);
            LogService.WriteLog(Uid, "PP_ORDER_CANCEL", $"{Show(old)} | was {was}" + (removed > 0 ? $" | {removed} Kanban cards removed" : ""), (string)old.orderNo);
            Changed(was == "RELEASED");
            return Ok(new { message = $"ยกเลิก {old.orderNo} แล้ว" + (removed > 0 ? $" (ลบใบ Kanban {removed:N0} ใบ)" : "") });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "ยกเลิก PRODUCTION ORDER ไม่สำเร็จ"); }
    }
}
