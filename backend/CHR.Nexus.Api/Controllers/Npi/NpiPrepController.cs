using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// NPI prep / accuracy / parts / problems / dashboard (PLAN-npi S6). VIEW = read · ADD = new part / problem · EDIT = change. Realtime topic "npi". See NPI-API.md.
[Route("api/npi")]
public sealed class NpiPrepController : AppController
{
    private readonly NpiPartsService _parts = new();
    private readonly NpiPrepService _prep = new();
    private readonly NpiAccuracyService _acc = new();
    private readonly NpiProblemsService _prob = new();
    private readonly NpiDashboardService _dash = new();
    private readonly NpiToolingService _tool = new();
    private readonly NpiResponsePoolService _pool = new();

    private IActionResult Guard(bool can) => Me == null || !can ? Deny() : !DbSchema.HasNpi ? Fail("ฐานข้อมูลยังไม่มีตาราง NPI (database/nexus/190_NPI_Schema.sql) กรุณาแจ้ง Admin") : null;
    private IActionResult Run(Func<IActionResult> f, string msg = "บันทึกไม่สำเร็จ") { try { return f(); } catch (Exception ex) { return Fail(ex, msg); } }
    // write: log + realtime, then the response
    private IActionResult Done(string action, string detail, string refCode, object body = null)
    {
        LogService.WriteLog(Uid, "NPI_" + action, detail, refCode);
        LiveBus.Publish("npi");
        return Ok(body ?? new { ok = true });
    }
    // writes: also Leader / project member (or NpiAdmin), like AddTask
    private IActionResult Work(int id, bool right) { try { return _parts.CanWork(id, Uid, right, Me.CanAdminNpi) ? null : Deny("แก้ไขได้เฉพาะสมาชิก / หัวหน้าโครงการ ที่มีสิทธิ์ใช้งานส่วนนี้"); } catch (Exception ex) { return Fail(ex); } }
    private bool View => Me?.CanViewNpi == true || Me?.CanApproveNpi == true || Me?.CanAdminNpi == true;

    // ---- parts
    [HttpGet("projects/{id:int}/parts")]
    public IActionResult Parts(int id) { var g = Guard(View); if (g != null) return g; return Run(() => Ok(_parts.List(id)), "โหลดข้อมูลไม่สำเร็จ"); }

    [HttpPost("projects/{id:int}/parts")]
    public IActionResult AddPart(int id, [FromBody] NpiPartIn b) { var g = Guard(Me?.CanAddNpi == true) ?? Work(id, Me?.CanAddNpi == true); if (g != null) return g; return Run(() => { int pid = _parts.Create(id, b, Uid); return Done("PART_ADD", $"project {id} part {b.PartNo?.Trim()}", id.ToString(), new { npiPartId = pid }); }); }

    [HttpPut("projects/{id:int}/parts/{pid:int}")]
    public IActionResult EditPart(int id, int pid, [FromBody] NpiPartIn b) { var g = Guard(Me?.CanEditNpi == true) ?? Work(id, Me?.CanEditNpi == true); if (g != null) return g; return Run(() => { _parts.Update(id, pid, b, Uid); return Done("PART_EDIT", $"project {id} part {pid}", id.ToString()); }); }

    [HttpDelete("projects/{id:int}/parts/{pid:int}")]
    public IActionResult DeletePart(int id, int pid) { var g = Guard(Me?.CanDeleteNpi == true) ?? Work(id, Me?.CanDeleteNpi == true); if (g != null) return g; return Run(() => { _parts.Delete(id, pid, Uid); return Done("PART_DELETE", $"project {id} part {pid}", id.ToString()); }); }

    // ---- production preparation
    [HttpGet("projects/{id:int}/prep")]
    public IActionResult Prep(int id) { var g = Guard(View); if (g != null) return g; return Run(() => Ok(_prep.Get(id)), "โหลดข้อมูลไม่สำเร็จ"); }

    [HttpPut("projects/{id:int}/prep/{itemId:int}")]
    public IActionResult EditPrep(int id, int itemId, [FromBody] NpiPrepIn b) { var g = Guard(Me?.CanEditNpi == true) ?? Work(id, Me?.CanEditNpi == true); if (g != null) return g; return Run(() => { _prep.Update(id, itemId, b, Uid); return Done("PREP_EDIT", $"project {id} item {itemId} progress {b.Progress}", id.ToString()); }); }

    // ---- part accuracy
    [HttpGet("projects/{id:int}/accuracy")]
    public IActionResult Accuracy(int id) { var g = Guard(View); if (g != null) return g; return Run(() => Ok(_acc.Get(id)), "โหลดข้อมูลไม่สำเร็จ"); }

    [HttpPut("projects/{id:int}/accuracy/{checkId:int}")]
    public IActionResult EditAccuracy(int id, int checkId, [FromBody] NpiAccuracyIn b) { var g = Guard(Me?.CanEditNpi == true) ?? Work(id, Me?.CanEditNpi == true); if (g != null) return g; return Run(() => { _acc.Update(id, checkId, b, Uid); return Done("ACCURACY_EDIT", $"project {id} check {checkId}", id.ToString()); }); }

    // ---- problems / top issues
    [HttpGet("projects/{id:int}/problems")]
    public IActionResult Problems(int id, [FromQuery] string area, [FromQuery] string status) { var g = Guard(View); if (g != null) return g; return Run(() => Ok(_prob.List(id, area, status)), "โหลดข้อมูลไม่สำเร็จ"); }

    [HttpPost("projects/{id:int}/problems")]
    public IActionResult AddProblem(int id, [FromBody] NpiProblemIn b) { var g = Guard(Me?.CanAddNpi == true) ?? Work(id, Me?.CanAddNpi == true); if (g != null) return g; return Run(() => { int n = _prob.Create(id, b, Uid); return Done("PROBLEM_ADD", $"project {id} problem {n}", id.ToString(), new { problemId = n }); }); }

    [HttpPut("projects/{id:int}/problems/{pid:int}")]
    public IActionResult EditProblem(int id, int pid, [FromBody] NpiProblemIn b) { var g = Guard(Me?.CanEditNpi == true) ?? Work(id, Me?.CanEditNpi == true); if (g != null) return g; return Run(() => { _prob.Update(id, pid, b, Uid); return Done("PROBLEM_EDIT", $"project {id} problem {pid}", id.ToString()); }); }

    [HttpDelete("projects/{id:int}/problems/{pid:int}")]
    public IActionResult DeleteProblem(int id, int pid) { var g = Guard(Me?.CanDeleteNpi == true) ?? Work(id, Me?.CanDeleteNpi == true); if (g != null) return g; return Run(() => { _prob.Delete(id, pid, Uid); return Done("PROBLEM_DELETE", $"project {id} problem {pid}", id.ToString()); }); }

    // ---- TOOLING SETUP (NpiAdmin)
    // ---- RESPONSE POOL SETUP (NpiAdmin, script 193)
    [HttpGet("setup/response-pool")]
    public IActionResult ResponsePool() { var g = Guard(Me?.CanAdminNpi == true); if (g != null) return g; return Run(() => Ok(_pool.Get()), "โหลดข้อมูลไม่สำเร็จ"); }

    [HttpPut("setup/response-pool")]
    public IActionResult SaveResponsePool([FromBody] NpiPoolBody b) { var g = Guard(Me?.CanAdminNpi == true); if (g != null) return g; return Run(() => { var d = _pool.Save(b?.Items, Uid); return Done("RESPONSE_POOL_SETUP", d, "response-pool", _pool.Get()); }); }

    [HttpGet("setup/tooling")]
    public IActionResult Tooling() { var g = Guard(Me?.CanAdminNpi == true); if (g != null) return g; return Run(() => Ok(_tool.Get()), "โหลดข้อมูลไม่สำเร็จ"); }

    [HttpPut("setup/tooling")]
    public IActionResult SaveTooling([FromBody] List<NpiToolingRow> rows) { var g = Guard(Me?.CanAdminNpi == true); if (g != null) return g; return Run(() => { _tool.Save(rows, Uid); return Done("TOOLING_SETUP", $"{rows.Count} headings", "tooling", _tool.Get()); }); }

    // ---- dashboard
    [HttpGet("dashboard")]
    public IActionResult Dashboard([FromQuery] string customer) { var g = Guard(View); if (g != null) return g; return Run(() => Ok(_dash.Customers(customer)), "โหลดข้อมูลไม่สำเร็จ"); }

    [HttpGet("dashboard/projects/{id:int}")]
    public IActionResult DashboardProject(int id) { var g = Guard(View); if (g != null) return g; return Run(() => Ok(_dash.Project(id)), "โหลดข้อมูลไม่สำเร็จ"); }
}
