using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 🏭 KANBAN › WORKSTATION (หน้างาน, SystemID MFG_WORKSTATION, script 105) - PLAN-workstation.md
//   GET  orders · GET {orderId}/{seq} · POST {orderId}/{seq}/start | update { result } | mode { mode, reason, note }
//   VIEW = GETs · ADD = POSTs · every POST returns the same object as GET + Activity Log + live "kanban" (Board / Dashboard refresh)
[Route("api/mfg/workstation")]
public sealed class WorkstationController : AppController
{
    private readonly WorkstationService _svc = new();
    public static readonly string[] RepairReasons = { "คุณภาพ (Quality)", "Robot", "เครื่องจักร", "แม่พิมพ์ / Jig", "วัตถุดิบไม่พอ", "ไฟฟ้า / ลม", "อื่นๆ" };
    private const string Other = "อื่นๆ";

    private IActionResult Guard(bool ok) => !ok ? Deny()
        : !DbSchema.HasWorkstation ? Fail("ฐานข้อมูลยังไม่มีตารางหน้างาน กรุณารันสคริปต์ database/nexus/105_Kanban_Workstation.sql ก่อน") : null;
    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s.Length > max ? s[..max] : s; }

    // unknown order / step -> 404 with a Thai message
    private IActionResult Find(int orderId, int seq, out WsOrder order)
    {
        order = _svc.Order(orderId);
        if (order == null) return NotFound(new { message = "ไม่พบใบสั่งผลิตนี้ (อาจถูกลบไปแล้ว)" });
        if (seq < 1 || seq > order.Steps.Count) return NotFound(new { message = $"ไม่พบจุดที่ {seq} ใน FLOW ของใบสั่งผลิตนี้ (มี {order.Steps.Count} จุด)" });
        return null;
    }

    private static string Where(WsOrder o, int seq) => $"{o.KanbanCode} #{o.OrderId} | STEP {seq}/{o.Steps.Count} {o.Steps[seq - 1].Zone} · {o.Steps[seq - 1].Point}";

    private IActionResult Done(WsOrder o, int seq, string action, string detail)
    {
        LogService.WriteLog(Uid, action, $"Workstation: {Where(o, seq)} | {detail}", o.KanbanCode);
        LiveBus.Publish("kanban");
        return Ok(_svc.Detail(o, seq));
    }

    [HttpGet("orders")]
    public IActionResult Orders()
    {
        if (Guard(Me?.CanViewWorkstation == true) is { } g) return g;
        try { return Ok(_svc.Orders()); }
        catch (Exception ex) { return Fail(ex, "โหลดใบสั่งผลิตไม่สำเร็จ"); }
    }

    [HttpGet("{orderId:int}/{seq:int}")]
    public IActionResult Get(int orderId, int seq)
    {
        if (Guard(Me?.CanViewWorkstation == true) is { } g) return g;
        try { return Find(orderId, seq, out var o) ?? Ok(_svc.Detail(o, seq)); }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูลหน้างานไม่สำเร็จ"); }
    }

    [HttpPost("{orderId:int}/{seq:int}/start")]
    public IActionResult Start(int orderId, int seq)
    {
        if (Guard(Me?.CanUseWorkstation == true) is { } g) return g;
        try
        {
            if (Find(orderId, seq, out var o) is { } nf) return nf;
            int idle = _svc.Start(o, seq, Uid);
            return Done(o, seq, "KANBAN_WS_START", $"START | IDLE {idle}s");
        }
        catch (Exception ex) { return Fail(ex, "เริ่มงานไม่สำเร็จ"); }
    }

    public sealed record UpdateRequest(string Result);

    [HttpPost("{orderId:int}/{seq:int}/update")]
    public IActionResult Update(int orderId, int seq, [FromBody] UpdateRequest req)
    {
        if (Guard(Me?.CanUseWorkstation == true) is { } g) return g;
        string result = (req?.Result ?? "").Trim().ToUpperInvariant();
        if (result is not ("FG" or "NG")) return Fail("ผลการอัพเดทต้องเป็น FG หรือ NG");
        try
        {
            if (Find(orderId, seq, out var o) is { } nf) return nf;
            var (no, sec, finished) = _svc.Update(o, seq, result, Uid);
            return Done(o, seq, "KANBAN_WS_UPDATE", $"CARD {no}/{o.Cards} | {result} | RUN {sec}s{(finished ? " | STEP DONE" : "")}");
        }
        catch (Exception ex) { return Fail(ex, "อัพเดทไม่สำเร็จ"); }
    }

    // reason = one of RepairReasons (REPAIR only) · "อื่นๆ" needs a note (from note, or written after "อื่นๆ:" in reason) - stored "อื่นๆ: note"
    public sealed record ModeRequest(string Mode, string Reason, string Note);

    [HttpPost("{orderId:int}/{seq:int}/mode")]
    public IActionResult Mode(int orderId, int seq, [FromBody] ModeRequest req)
    {
        if (Guard(Me?.CanUseWorkstation == true) is { } g) return g;
        string mode = (req?.Mode ?? "").Trim().ToUpperInvariant();
        if (mode != "RUN" && !WorkstationService.SwitchModes.Contains(mode)) return Fail("สถานะต้องเป็น RUN / BREAK / REPAIR / CHANGEOVER");
        string reason = null;
        if (mode == "REPAIR")
        {
            reason = Text(req.Reason, 200);
            if (reason == null) return Fail("กรุณาเลือกสาเหตุการซ่อม");
            if (reason.StartsWith(Other))
            {
                string note = Text(req.Note, 200) ?? Text(reason[Other.Length..].TrimStart(' ', ':', '-', '·'), 200);
                if (note == null) return Fail("สาเหตุ \"อื่นๆ\" กรุณาระบุรายละเอียด");
                reason = Text($"{Other}: {note}", 200);
            }
            else if (!RepairReasons.Contains(reason)) return Fail("สาเหตุการซ่อมไม่ถูกต้อง กรุณาเลือกจากรายการ");
        }
        try
        {
            if (Find(orderId, seq, out var o) is { } nf) return nf;
            var (from, sec) = _svc.Mode(o, seq, mode, reason, Uid);
            return Done(o, seq, "KANBAN_WS_MODE", $"{from} {sec}s > {mode}{(reason != null ? " | " + reason : "")}");
        }
        catch (Exception ex) { return Fail(ex, "เปลี่ยนสถานะไม่สำเร็จ"); }
    }
}
