using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 🏭 PRODUCTION › หน้างาน (SystemID MFG_WORKSTATION, scripts 105 + 120) - PLAN-production-floor.md S5 / S7
//   GET  me · GET point?code= · POST session?code= { qr } | logout?code= · POST start?code= { cardId } | update?code= { cardId, result, reqKey, reasonId } | mode?code= { mode, reasonId } · GET reasons
//   GET  docs/{partId} · docs/file/{docId} (part documents for the viewer) · POST ~/api/mfg/kanban/cards/{cardId}/dispatch { toStep } | recall · orders/{orderId}/dispatch { fromStep, toStep, cardIds } | recall { step, cardIds } (MFG_KANBAN_ASSIGN)
//   station account (Kanban.StationAccounts) = locked to its point · work POSTs need ADD + an operator card scan on that point
//   every POST returns the same object as GET point + Activity Log (with OPERATOR) + live "kanban"
[Route("api/mfg/workstation")]
public sealed class WorkstationController : AppController
{
    private readonly WorkstationService _svc = new();
    private readonly PartDocumentService _docs;
    public WorkstationController(IConfiguration cfg) => _docs = new PartDocumentService(cfg);

    private const int MaxFails = 5;
    // shortcut: failed-scan counter lives in memory (one API process), upgrade to a table if the API ever runs on several nodes
    private static readonly ConcurrentDictionary<string, Queue<DateTime>> Fails = new();

    private IActionResult Guard(bool ok) => !ok ? Deny()
        : !DbSchema.HasStationFloor || !DbSchema.HasCardAssign || !_svc.HasReasons() ? Fail("ฐานข้อมูลยังไม่มีตารางหน้างาน กรุณารันสคริปต์ database/nexus/120_Station_Login_Box_Count.sql + 122_Card_Assigned_Point.sql + 128_Kanban_Problem_Reasons.sql ก่อน") : null;
    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s.Length > max ? s[..max] : s; }

    // นนท์ 2026-12-03: a personal (non-station) account opens หน้างาน only as หัวหน้า Control (MFG_KANBAN_ASSIGN) or admin
    private bool PersonalOk => Me != null && (Me.IsMasterAdmin || Me.UserLevel == 1 || Me.CanAssignKanban);
    private const string PersonalDenied = "หน้านี้ใช้ได้เฉพาะบัญชีประจำจุด หรือหัวหน้า / Admin";

    // point must exist (ACTIVE) · a station account may open only its own point
    private IActionResult Find(string code, out WsPoint p)
    {
        p = null;
        code = Text(code, 100);
        if (code == null) return Fail("กรุณาเลือกจุดงาน");
        var bound = _svc.StationOf(Uid);
        if (bound == null && !PersonalOk) return Deny(PersonalDenied);
        if (bound != null && !string.Equals(bound.Value.Point, code, StringComparison.OrdinalIgnoreCase))
            return Deny($"บัญชีนี้ผูกกับจุด {bound.Value.Point} ใช้งานจุดอื่นไม่ได้");
        p = _svc.Point(code);
        return p == null ? NotFound(new { message = $"ไม่พบจุดงาน {code} (อาจถูกปิดใช้งาน)" }) : null;
    }

    private object Operator(WsPoint p)
    {
        var s = _svc.OpenSession(p.Code, Uid);
        if (s == null) return null;
        var u = _svc.User(s.OperatorUserId);
        return new { userId = s.OperatorUserId, name = u?.FullName ?? s.OperatorUserId, position = u?.Position, since = s.LoginAt.ToString("yyyy-MM-dd'T'HH:mm:ss") };
    }

    private object View(WsPoint p) => new
    {
        detail = _svc.Detail(p),
        @operator = Operator(p),
        can = new { use = Me?.CanUseWorkstation == true, assign = Me?.CanAssignKanban == true },
    };

    // work POSTs: ADD right + point + an operator scanned in on this device
    private IActionResult Work(string code, out WsPoint p, out WsActor a)
    {
        a = null;
        p = null;
        if (Guard(Me?.CanUseWorkstation == true) is { } g) return g;
        if (Find(code, out p) is { } nf) return nf;
        var s = _svc.OpenSession(p.Code, Uid);
        if (s == null) return StatusCode(403, new { message = "กรุณาสแกนบัตรพนักงานก่อนเริ่มงาน", needScan = true });
        a = new WsActor(Uid, s.OperatorUserId);
        return null;
    }

    private IActionResult Done(WsPoint p, WsActor a, string action, string detail)
    {
        LogService.WriteLog(Uid, action, $"Workstation: {p.Code} ({p.Zone}) | {detail} | OPERATOR {a?.Operator ?? "-"}", p.Code);
        LiveBus.Publish("kanban");
        return Ok(View(p));
    }

    private static string Card(WsCardRow r) => $"CARD {r.KanbanCode} #{r.OrderId} {r.No}/{r.Total}";
    private static string Why(WorkstationService.WsReason r) => $"{r.Group}: {r.Reason}";

    // problem reasons (script 128): NG + REPAIR / BREAK / CHANGEOVER picker
    [HttpGet("reasons")]
    public IActionResult ReasonList()
    {
        if (Guard(Me?.CanViewWorkstation == true) is { } g) return g;
        try { return Ok(_svc.Reasons()); }
        catch (Exception ex) { return Fail(ex, "โหลดรายการสาเหตุไม่สำเร็จ"); }
    }

    [HttpGet("me")]
    public IActionResult MeInfo()
    {
        if (Guard(Me?.CanViewWorkstation == true) is { } g) return g;
        try
        {
            var bound = _svc.StationOf(Uid);
            if (bound == null && !PersonalOk) return Deny(PersonalDenied);
            var points = _svc.Points();
            if (bound != null) points = points.Where(x => string.Equals(x.Code, bound.Value.Point, StringComparison.OrdinalIgnoreCase)).ToList();
            return Ok(new { station = bound == null ? null : new { point = bound.Value.Point, zone = bound.Value.Zone }, points });
        }
        catch (Exception ex) { return Fail(ex, "โหลดจุดงานไม่สำเร็จ"); }
    }

    [HttpGet("point")]
    public IActionResult Get([FromQuery] string code)
    {
        if (Guard(Me?.CanViewWorkstation == true) is { } g) return g;
        try { return Find(code, out var p) ?? Ok(View(p)); }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูลหน้างานไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- operator card scan
    public sealed record ScanRequest(string Qr);

    [HttpPost("session")]
    public IActionResult Scan([FromQuery] string code, [FromBody] ScanRequest req)
    {
        if (Guard(Me?.CanUseWorkstation == true) is { } g) return g;
        try
        {
            if (Find(code, out var p) is { } nf) return nf;
            var q = Fails.GetOrAdd($"{p.Code}|{Uid}", _ => new Queue<DateTime>());
            lock (q)
            {
                while (q.Count > 0 && q.Peek() < DateTime.UtcNow.AddMinutes(-1)) q.Dequeue();
                if (q.Count >= MaxFails) return StatusCode(429, new { message = "สแกนไม่สำเร็จหลายครั้ง กรุณารอ 1 นาทีแล้วลองใหม่" });
            }
            string qr = (req?.Qr ?? "").Trim();
            // card QR (signed, version checked) or a typed employee ID (no scanners on the floor): same rate limit, lock check and log
            bool typed = qr.Length > 0 && !qr.StartsWith(EmployeeCard.Prefix, StringComparison.Ordinal);
            var (op, cardErr) = typed ? (qr.Length <= 20 ? qr : null, "ไม่พบรหัสพนักงานนี้")
                              : qr.Length is > 0 and <= 200 ? EmployeeCard.Check(qr) : (null, "กรุณากรอกรหัสพนักงาน หรือสแกน QR บนบัตรพนักงาน");
            var u = op == null ? null : _svc.User(op);
            string err = op == null ? cardErr : u == null ? (typed ? "ไม่พบรหัสพนักงานนี้" : "ไม่พบพนักงานในระบบ") : u.IsLocked ? "บัญชีพนักงานนี้ถูกล็อก ติดต่อ Admin" : null;
            if (err != null)
            {
                lock (q) q.Enqueue(DateTime.UtcNow);
                LogService.WriteLog(Uid, "KANBAN_WS_SCAN_FAIL", $"Workstation: {p.Code} | {err}", p.Code);   // never log the scanned text
                return Fail(err);
            }
            _svc.StartSession(p, u.UserId, Uid);
            return Done(p, new WsActor(Uid, u.UserId), "KANBAN_WS_LOGIN", $"OPERATOR LOGIN {u.UserId} {u.FullName}{(typed ? " | BY ID" : "")}");
        }
        catch (Exception ex) { return Fail(ex, "สแกนบัตรไม่สำเร็จ"); }
    }

    [HttpPost("logout")]
    public IActionResult Logout([FromQuery] string code)
    {
        if (Guard(Me?.CanViewWorkstation == true) is { } g) return g;
        try
        {
            if (Find(code, out var p) is { } nf) return nf;
            var s = _svc.OpenSession(p.Code, Uid);
            _svc.EndSession(p.Code, Uid);
            return Done(p, s == null ? null : new WsActor(Uid, s.OperatorUserId), "KANBAN_WS_LOGOUT", "OPERATOR LOGOUT");
        }
        catch (Exception ex) { return Fail(ex, "ออกจากระบบไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- work
    public sealed record StartRequest(int CardId);

    [HttpPost("start")]
    public IActionResult Start([FromQuery] string code, [FromBody] StartRequest req)
    {
        try
        {
            if (Work(code, out var p, out var a) is { } w) return w;
            if ((req?.CardId ?? 0) <= 0) return Fail("กรุณาเลือกการ์ดที่จะผลิต");
            int idle = _svc.Start(p, req.CardId, a);
            return Done(p, a, "KANBAN_WS_START", $"START CARD {req.CardId} | IDLE {idle}s");
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "เริ่มงานไม่สำเร็จ"); }
    }

    // NG needs ReasonId (script 128) · FG pcs are decided by the server (WsFlow.FgAdd), never by the client
    public sealed record UpdateRequest(int CardId, string Result, Guid? ReqKey, int? ReasonId);

    [HttpPost("update")]
    public IActionResult Update([FromQuery] string code, [FromBody] UpdateRequest req)
    {
        string result = (req?.Result ?? "").Trim().ToUpperInvariant();
        if (result is not ("FG" or "NG")) return Fail("ผลการอัพเดทต้องเป็น FG หรือ NG");
        try
        {
            if (Work(code, out var p, out var a) is { } w) return w;
            if (req.CardId <= 0) return Fail("กรุณาเลือกการ์ดที่จะผลิต");
            WorkstationService.WsReason why = null;
            if (result == "NG" && (req.ReasonId is not int rid || (why = _svc.Reason(rid, "NG")) == null)) return Fail("กรุณาเลือกสาเหตุของงานเสีย (NG) จากรายการ");
            var r = _svc.Update(p, req.CardId, result, req.ReqKey, a, why?.Id);
            if (r.Duplicate) return Ok(View(p));   // double-click: already counted once
            string box = $"{r.Fg}/{r.Card.PerBox} PCS · NG {r.Ng}";
            string what = why != null ? $"NG | {Why(why)}" : $"FG +{r.Pcs}";
            return Done(p, a, "KANBAN_WS_UPDATE", $"{Card(r.Card)} | STEP {r.Seq} | {what} | {box}{(r.Complete ? $" | BOX COMPLETE > {r.Next ?? "DONE"}" : "")}");
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "อัพเดทไม่สำเร็จ"); }
    }

    // ReasonId = Kanban.ProblemReasons (script 128): required for REPAIR, optional for BREAK / CHANGEOVER, ignored for RUN
    public sealed record ModeRequest(string Mode, int? ReasonId);

    [HttpPost("mode")]
    public IActionResult Mode([FromQuery] string code, [FromBody] ModeRequest req)
    {
        string mode = (req?.Mode ?? "").Trim().ToUpperInvariant();
        if (mode != "RUN" && !WorkstationService.SwitchModes.Contains(mode)) return Fail("สถานะต้องเป็น RUN / BREAK / REPAIR / CHANGEOVER");
        if (mode == "REPAIR" && req.ReasonId == null) return Fail("กรุณาเลือกสาเหตุการซ่อม");
        try
        {
            if (Work(code, out var p, out var a) is { } w) return w;
            WorkstationService.WsReason why = null;
            if (mode != "RUN" && req.ReasonId is int rid && (why = _svc.Reason(rid, mode)) == null) return Fail("สาเหตุไม่ถูกต้อง กรุณาเลือกจากรายการ");
            string reason = why == null ? null : Text(Why(why), 200);
            var (from, sec) = _svc.Mode(p, mode, reason, a, why?.Id);
            return Done(p, a, "KANBAN_WS_MODE", $"{from} {sec}s > {mode}{(reason != null ? " | " + reason : "")}");
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "เปลี่ยนสถานะไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- documents of the selected card's part (read-only)
    // read-only part docs: หน้างาน + the KANBAN create form (Kanban / Master Data viewers)
    private bool DocView => Me?.CanViewWorkstation == true || Me?.CanViewKanban == true || Me?.CanViewMasterData == true;

    [HttpGet("docs/{partId:int}")]
    public IActionResult Docs(int partId)
    {
        if (Guard(DocView) is { } g) return g;
        try { return Ok(_docs.Slots(partId)); }
        catch (Exception ex) { return Fail(ex, "โหลดเอกสารไม่สำเร็จ"); }
    }

    [HttpGet("docs/file/{docId:int}")]
    public IActionResult DocFile(int docId)
    {
        if (Guard(DocView) is { } g) return g;
        try
        {
            var f = _docs.File(docId);
            if (f == null) return NotFound(new { message = "ไม่พบไฟล์เอกสาร" });
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            Response.Headers["Content-Disposition"] = "inline";
            return PhysicalFile(f.Value.Path, f.Value.ContentType);
        }
        catch (Exception ex) { return Fail(ex, "เปิดไฟล์เอกสารไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- มอบหมายเครื่อง (หัวหน้าเลือกเครื่องเอง, script 122)
    public sealed record AssignRequest(string PointCode);

    [HttpPost("~/api/mfg/kanban/cards/{cardId:int}/assign")]
    public IActionResult Assign(int cardId, [FromBody] AssignRequest req)
    {
        if (Guard(Me?.CanAssignKanban == true) is { } g) return g;
        string code = Text(req?.PointCode, 100);
        if (code == null) return Fail("กรุณาเลือกเครื่อง / จุดงาน");
        try
        {
            var p = _svc.Point(code);
            if (p == null) return Fail($"ไม่พบจุดงาน {code} (อาจถูกปิดใช้งาน)");
            var (r, from) = _svc.Assign(cardId, p, Uid);
            if (string.Equals(from, p.Code, StringComparison.OrdinalIgnoreCase))   // double press: already there, nothing written / logged
                return Ok(new { message = $"การ์ด {r.KanbanCode} ใบที่ {r.No} อยู่ที่เครื่อง {p.Code} แล้ว" });
            LogService.WriteLog(Uid, "KANBAN_ASSIGN", $"{Card(r)} | STEP {r.StepIndex + 1} | {from ?? "-"} > {p.Code}", r.KanbanCode);
            LiveBus.Publish("kanban");
            return Ok(new { message = $"มอบหมายการ์ด {r.KanbanCode} ใบที่ {r.No} ให้เครื่อง {p.Code} แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "มอบหมายเครื่องไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- สั่งผลิต (generic, Kanban Board S8 will reuse it)
    public sealed record DispatchRequest(int ToStep);

    [HttpPost("~/api/mfg/kanban/cards/{cardId:int}/dispatch")]
    public IActionResult Dispatch(int cardId, [FromBody] DispatchRequest req)
    {
        if (Guard(Me?.CanAssignKanban == true) is { } g) return g;
        if ((req?.ToStep ?? 0) <= 0) return Fail("กรุณาเลือกจุดปลายทาง");
        try
        {
            var (r, from, to) = _svc.Dispatch(cardId, req.ToStep);
            LogService.WriteLog(Uid, "KANBAN_DISPATCH", $"{Card(r)} | {from} > STEP {req.ToStep} {to}", r.KanbanCode);
            LiveBus.Publish("kanban");
            return Ok(new { message = to == "DONE" ? "ปิดการ์ดแล้ว (ครบทุกจุด)" : $"สั่งผลิตการ์ด {r.KanbanCode} ใบที่ {r.No} ไปที่ {to} แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "สั่งผลิตไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- สั่งผลิต ทั้งกอง (stack "x N ใบ": cards of one order at the same step, same destination)
    private const int StackMax = 1000;
    public sealed record BulkDispatchRequest(int FromStep, int ToStep, int[] CardIds);

    private static int[] Ids(int[] ids) => (ids ?? Array.Empty<int>()).Where(x => x > 0).Distinct().ToArray();

    [HttpPost("~/api/mfg/kanban/orders/{orderId:int}/dispatch")]
    public IActionResult DispatchStack(int orderId, [FromBody] BulkDispatchRequest req)
    {
        if (Guard(Me?.CanAssignKanban == true) is { } g) return g;
        var ids = Ids(req?.CardIds);
        if ((req?.ToStep ?? 0) <= 0 || req.FromStep <= 0) return Fail("กรุณาเลือกจุดปลายทาง");
        if (ids.Length == 0 || ids.Length > StackMax) return Fail($"กรุณาเลือกการ์ด 1 - {StackMax} ใบ");
        try
        {
            var b = _svc.DispatchMany(orderId, req.FromStep, req.ToStep, ids);
            if (b.Moved == 0) return Fail("ไม่มีการ์ดที่รอสั่งผลิตในกองนี้แล้ว (อาจถูกสั่งผลิตไปแล้ว)");
            LogService.WriteLog(Uid, "KANBAN_DISPATCH", $"ORDER #{orderId} {b.KanbanCode} | {b.Moved}/{b.Asked} CARDS | STEP {req.FromStep} {b.From} > STEP {req.ToStep} {b.To} | CARD IDS {string.Join(",", ids)}", b.KanbanCode);
            LiveBus.Publish("kanban");
            string skip = b.Moved < b.Asked ? $" (ข้าม {b.Asked - b.Moved} ใบที่ไม่ได้รอสั่งผลิตแล้ว)" : "";
            return Ok(new { moved = b.Moved, message = (b.To == "DONE" ? $"ปิดการ์ด {b.KanbanCode} {b.Moved} ใบแล้ว" : $"สั่งผลิตการ์ด {b.KanbanCode} {b.Moved} ใบ ไปที่ {b.To} แล้ว") + skip });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "สั่งผลิตไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- เรียกกลับ: undo a สั่งผลิต / ASSIGN that has not started (WsFlow.Recall)
    // one place for the right, so a finer right (T7) can replace it
    private bool CanRecall => Me?.CanRecallKanban == true;   // MFG_KANBAN_ASSIGN DELETE (or ADD, old flag)

    [HttpPost("~/api/mfg/kanban/cards/{cardId:int}/recall")]
    public IActionResult Recall(int cardId)
    {
        if (Guard(CanRecall) is { } g) return g;
        try
        {
            var (r, from, to) = _svc.Recall(cardId);
            LogService.WriteLog(Uid, "KANBAN_RECALL", $"{Card(r)} | STEP {r.StepIndex + 1} {from} > {to}", r.KanbanCode);
            LiveBus.Publish("kanban");
            return Ok(new { message = $"เรียกการ์ด {r.KanbanCode} ใบที่ {r.No} กลับไปที่ {to} แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "เรียกกลับไม่สำเร็จ"); }
    }

    public sealed record BulkRecallRequest(int Step, int[] CardIds);

    [HttpPost("~/api/mfg/kanban/orders/{orderId:int}/recall")]
    public IActionResult RecallStack(int orderId, [FromBody] BulkRecallRequest req)
    {
        if (Guard(CanRecall) is { } g) return g;
        var ids = Ids(req?.CardIds);
        if ((req?.Step ?? 0) <= 0 || ids.Length == 0 || ids.Length > StackMax) return Fail($"กรุณาเลือกการ์ด 1 - {StackMax} ใบ");
        try
        {
            var b = _svc.RecallMany(orderId, req.Step, ids);
            if (b.Moved == 0) return Fail("ไม่มีการ์ดที่เรียกกลับได้ในกองนี้ (เริ่มผลิตแล้ว หรือถูกเรียกกลับไปแล้ว)");
            LogService.WriteLog(Uid, "KANBAN_RECALL", $"ORDER #{orderId} {b.KanbanCode} | {b.Moved}/{b.Asked} CARDS | STEP {req.Step} {b.From} > {b.To} | CARD IDS {string.Join(",", ids)}", b.KanbanCode);
            LiveBus.Publish("kanban");
            string skip = b.Moved < b.Asked ? $" (ข้าม {b.Asked - b.Moved} ใบที่เริ่มผลิตแล้ว / ย้ายไปแล้ว)" : "";
            return Ok(new { moved = b.Moved, message = $"เรียกการ์ด {b.KanbanCode} {b.Moved} ใบ กลับไปที่ {b.To} แล้ว{skip}" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "เรียกกลับไม่สำเร็จ"); }
    }
}
