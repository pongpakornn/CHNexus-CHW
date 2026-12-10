using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 📋 PRODUCTION › PROBLEM CHECK LIST (SystemID MFG_PROBLEMS, PLAN-1207 P) - ProblemReasonService
//   GET (VIEW) · POST { group, reason, sortOrder, kind, isActive } (ADD) · PUT {id} (EDIT) · POST {id}/active { active } + DELETE {id} (DEL)
//   DELETE = hard delete only when never used, otherwise it deactivates · every write -> Activity Log + live "kanban" (หน้างาน picker)
[Route("api/mfg/problems")]
public sealed class ProblemReasonController : AppController
{
    private readonly ProblemReasonService _svc = new();

    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s.Length > max ? s[..max] : s; }
    private IActionResult Guard(bool ok) => !ok ? Deny() : !ProblemReasonService.Ready() ? Fail("ฐานข้อมูลยังไม่รองรับ PROBLEM CHECK LIST กรุณารันสคริปต์ database/nexus/136_Problem_Reason_Kind.sql ก่อน") : null;
    private static string Show(ProblemReasonService.Row r) => $"#{r.Id} {r.Group}: {r.Reason} | KIND {r.Kind} | SORT {r.SortOrder} | {(r.IsActive ? "ACTIVE" : "INACTIVE")}";

    private static void Changed() => LiveBus.Publish("problems", "kanban");

    [HttpGet]
    public IActionResult All()
    {
        if (Guard(Me?.CanViewProblems == true) is { } g) return g;
        try
        {
            return Ok(new
            {
                can = new { add = Me.CanAddProblems, edit = Me.CanEditProblems, delete = Me.CanDeleteProblems },
                kinds = ProblemReasonService.Kinds,
                rows = _svc.All(),
            });
        }
        catch (Exception ex) { return Fail(ex, "โหลดรายการปัญหาไม่สำเร็จ"); }
    }

    public sealed record SaveRequest(string Group, string Reason, int SortOrder, string Kind, bool IsActive);

    private IActionResult Check(SaveRequest req, int id, out string group, out string reason, out string kind)
    {
        group = Text(req?.Group, 30)?.ToUpperInvariant();
        reason = Text(req?.Reason, 200);
        kind = (req?.Kind ?? "ALL").Trim().ToUpperInvariant();
        if (group == null) return Fail("กรุณาเลือกหรือพิมพ์ GROUP");
        if (reason == null) return Fail("กรุณากรอก REASON");
        if (!ProblemReasonService.Kinds.Contains(kind)) return Fail("TYPE ต้องเป็น ALL / NG / REPAIR / BREAK / CHANGEOVER");
        if (req.SortOrder is < 0 or > 100000) return Fail("SORT ต้องเป็น 0 - 100000 (0 = ต่อท้ายกลุ่ม)");
        return _svc.Duplicate(group, reason, id) ? Fail($"มีสาเหตุ \"{reason}\" ในกลุ่ม {group} อยู่แล้ว") : null;
    }

    [HttpPost]
    public IActionResult Add([FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanAddProblems == true) is { } g) return g;
        try
        {
            if (Check(req, 0, out var group, out var reason, out var kind) is { } bad) return bad;
            int id = _svc.Add(group, reason, req.SortOrder, kind, req.IsActive);
            LogService.WriteLog(Uid, "PROBLEM_ADD", $"Problem reason {Show(_svc.One(id))}", id.ToString());
            Changed();
            return Ok(new { id, message = "เพิ่มสาเหตุแล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "เพิ่มสาเหตุไม่สำเร็จ"); }
    }

    [HttpPut("{id:int}")]
    public IActionResult Edit(int id, [FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanEditProblems == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบสาเหตุนี้" });
            if (Check(req, id, out var group, out var reason, out var kind) is { } bad) return bad;
            // turning a reason off is the DEL right
            if (old.IsActive && !req.IsActive && Me.CanDeleteProblems != true) return Deny("ปิดใช้งานสาเหตุต้องมีสิทธิ์ DEL ของ Problem Check List");
            _svc.Update(id, group, reason, req.SortOrder, kind, req.IsActive);
            LogService.WriteLog(Uid, "PROBLEM_EDIT", $"Problem reason {Show(old)} > {Show(_svc.One(id))}", id.ToString());
            Changed();
            return Ok(new { message = "แก้ไขสาเหตุแล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "แก้ไขสาเหตุไม่สำเร็จ"); }
    }

    public sealed record ActiveRequest(bool Active);

    [HttpPost("{id:int}/active")]
    public IActionResult Active(int id, [FromBody] ActiveRequest req)
    {
        bool on = req?.Active == true;
        if (Guard(on ? Me?.CanEditProblems == true : Me?.CanDeleteProblems == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบสาเหตุนี้" });
            if (old.IsActive == on) return Ok(new { message = on ? "สาเหตุนี้เปิดใช้งานอยู่แล้ว" : "สาเหตุนี้ปิดใช้งานอยู่แล้ว" });
            _svc.SetActive(id, on);
            LogService.WriteLog(Uid, on ? "PROBLEM_ACTIVATE" : "PROBLEM_DEACTIVATE", $"Problem reason {Show(old)}", id.ToString());
            Changed();
            return Ok(new { message = on ? "เปิดใช้งานสาเหตุแล้ว" : "ปิดใช้งานสาเหตุแล้ว (หน้างานจะไม่เห็นสาเหตุนี้)" });
        }
        catch (Exception ex) { return Fail(ex, "เปลี่ยนสถานะไม่สำเร็จ"); }
    }

    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id)
    {
        if (Guard(Me?.CanDeleteProblems == true) is { } g) return g;
        try
        {
            var old = _svc.One(id);
            if (old == null) return NotFound(new { message = "ไม่พบสาเหตุนี้" });
            if (_svc.DeleteUnused(id))
            {
                LogService.WriteLog(Uid, "PROBLEM_DELETE", $"Problem reason {Show(old)} (never used)", id.ToString());
                Changed();
                return Ok(new { message = "ลบสาเหตุแล้ว" });
            }
            if (old.IsActive) _svc.SetActive(id, false);
            LogService.WriteLog(Uid, "PROBLEM_DEACTIVATE", $"Problem reason {Show(old)} | delete asked, used {old.Used} times -> deactivated", id.ToString());
            Changed();
            return Ok(new { message = $"สาเหตุนี้ถูกใช้แล้ว {old.Used} ครั้ง ลบไม่ได้ จึงปิดใช้งานแทน (ประวัติเดิมยังอยู่ครบ)" });
        }
        catch (Exception ex) { return Fail(ex, "ลบสาเหตุไม่สำเร็จ"); }
    }
}
