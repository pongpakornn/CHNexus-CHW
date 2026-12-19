using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// NPI • New Product Introduction (SPTT)  /api/npi/*  core: projects, lookups, tasks + approval (R1-R9), history, files, review queue, setup
//   rights: NpiProject VIEW / ADD / EDIT · NpiApprove · NpiAdmin (UserSession) · every write -> Activity Log "NPI_*" + LiveBus "npi"
//   prep / accuracy / parts / problems / dashboard = NpiPrepController (backend-2)
[Route("api/npi")]
public sealed class NpiController : AppController
{
    private readonly NpiService _svc = new();
    private IActionResult Guard(bool can) => Me == null || !can ? Deny() : !DbSchema.HasNpi ? Fail("ฐานข้อมูลยังไม่มีตาราง NPI (database/nexus/190_NPI_Schema.sql) กรุณาแจ้ง Admin") : null;
    private bool View => Me?.CanViewNpi == true || Me?.CanApproveNpi == true || Me?.CanAdminNpi == true;
    private NpiActor Actor => new(Uid, Me.CanEditNpi, Me.CanApproveNpi, Me.CanAdminNpi, Me.CanDeleteNpi);

    private IActionResult Run(Func<IActionResult> f, string prefix = "บันทึกไม่สำเร็จ")
    {
        try { return f(); }
        catch (NpiConflictException ex) { return StatusCode(409, new { message = ex.Message }); }
        catch (UnauthorizedAccessException ex) { return Deny(ex.Message); }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, prefix); }
    }

    // write: log + realtime, then the response
    private IActionResult Done(string action, string detail, string refCode, object body)
    {
        LogService.WriteLog(Uid, "NPI_" + action, detail, refCode);
        LiveBus.Publish("npi");
        return Ok(body);
    }

    private object Can() => new { view = Me.CanViewNpi, add = Me.CanAddNpi, edit = Me.CanEditNpi, delete = Me.CanDeleteNpi, approve = Me.CanApproveNpi, admin = Me.CanAdminNpi };

    // ---------------------------------------------------------------- lookups
    [HttpGet("lookups")]
    public IActionResult Lookups() => Guard(View) ?? Run(() => Ok(_svc.Lookups()), "โหลดข้อมูลตั้งต้นไม่สำเร็จ");

    // ---------------------------------------------------------------- projects
    [HttpGet("projects")]
    public IActionResult Projects(string customer = null) => Guard(View) ?? Run(() => Ok(_svc.Projects(customer)), "โหลดรายการโครงการไม่สำเร็จ");

    [HttpGet("projects/{id:int}")]
    public IActionResult Project(int id) => Guard(View) ?? Run(() => Ok(new { kpi = _svc.Kpi(id), can = Can() }), "โหลดโครงการไม่สำเร็จ");

    [HttpPost("projects")]
    public IActionResult CreateProject([FromBody] NpiProjectIn b) => Guard(Me?.CanAddNpi == true) ?? Run(() =>
    {
        int id = _svc.CreateProject(b, Uid);
        return Done("PROJECT_ADD", $"{b.ProjectName} | {b.CustomerCode} | leader {b.LeaderUserID} | members {string.Join(",", b.MemberUserIDs ?? new())}", id.ToString(), new { projectID = id });
    }, "สร้างโครงการไม่สำเร็จ");

    [HttpPut("projects/{id:int}")]
    public IActionResult UpdateProject(int id, [FromBody] NpiProjectIn b) => Guard(Me?.CanEditNpi == true || Me?.CanAdminNpi == true) ?? Run(() =>
    {
        _svc.UpdateProject(id, b, Actor);
        return Done("PROJECT_EDIT", $"{b.ProjectName} | {b.CustomerCode} | leader {b.LeaderUserID} | members {string.Join(",", b.MemberUserIDs ?? new())}", id.ToString(), new { ok = true });
    });

    [HttpDelete("projects/{id:int}")]
    public IActionResult DeleteProject(int id) => Guard(Me?.CanDeleteNpi == true || Me?.CanAdminNpi == true) ?? Run(() =>
    {
        _svc.DeleteProject(id, Actor);
        return Done("PROJECT_DELETE", $"project {id}", id.ToString(), new { ok = true });
    }, "ลบโครงการไม่สำเร็จ");

    // ---------------------------------------------------------------- tasks
    [HttpGet("projects/{id:int}/tasks")]
    public IActionResult Tasks(int id, int? stage = null) => Guard(View) ?? Run(() => Ok(_svc.Tasks(id, stage)), "โหลดรายการงานไม่สำเร็จ");

    [HttpPost("projects/{id:int}/tasks")]
    public IActionResult AddTask(int id, [FromBody] NpiNewTaskIn b) => Guard(Me?.CanAddNpi == true || Me?.CanAdminNpi == true) ?? Run(() =>
    {
        int taskId = _svc.AddTask(id, b, Actor);
        return Done("TASK_ADD", $"project {id} SPTT#{b.Stage} {b.TaskTitle}", id.ToString(), _svc.Task(taskId));
    });

    [HttpGet("tasks/{taskId:int}")]
    public IActionResult Task(int taskId) => Guard(View) ?? Run(() => Ok(_svc.Task(taskId)), "โหลดงานไม่สำเร็จ");

    [HttpPut("tasks/{taskId:int}")]
    public IActionResult UpdateTask(int taskId, [FromBody] NpiTaskIn b) => Guard(View) ?? Run(() =>
    {
        var t = _svc.UpdateTask(taskId, b, Actor);
        return Done("TASK_EDIT", $"task {taskId} progress {t.Progress} start {t.StartDate:dd/MM/yyyy} finish {t.FinishDate:dd/MM/yyyy} revise {t.ReviseDate:dd/MM/yyyy} response {t.ResponseUserID} -> {t.Status}", t.ProjectID.ToString(), t);
    });

    [HttpPost("tasks/{taskId:int}/{cmd:regex(^(send|accept|reject|reopen)$)}")]
    public IActionResult Act(int taskId, string cmd, [FromBody] NpiActionIn b) => Guard(View) ?? Run(() =>
    {
        var t = _svc.Act(taskId, cmd, b, Actor);
        _svc.NotifySign(cmd.ToUpperInvariant(), t, Uid, b?.Remark?.Trim());   // after commit; chat errors are swallowed inside
        return Done("TASK_" + cmd.ToUpperInvariant(), $"task {taskId} rev {t.RevisionNo} -> {t.Status}" + (string.IsNullOrWhiteSpace(b?.Remark) ? "" : " | " + b.Remark.Trim()), t.ProjectID.ToString(), t);
    }, "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง");

    // my sent tasks decided in the last N days (sign host toast + bell NPIDONE)
    [HttpGet("sign/results")]
    public IActionResult SignResults(int days = 3) => Guard(View) ?? Run(() => Ok(_svc.SignResults(Uid, days)), "โหลดผลการอนุมัติไม่สำเร็จ");

    [HttpGet("tasks/{taskId:int}/history")]
    public IActionResult History(int taskId) => Guard(View) ?? Run(() => Ok(_svc.History(taskId)), "โหลดประวัติไม่สำเร็จ");

    [HttpGet("review-queue")]
    public IActionResult ReviewQueue() => Guard(Me?.CanApproveNpi == true || Me?.CanAdminNpi == true) ?? Run(() => Ok(_svc.ReviewQueue(Actor)), "โหลดรายการรออนุมัติไม่สำเร็จ");

    // ---------------------------------------------------------------- files
    [HttpGet("projects/{id:int}/files")]
    public IActionResult Files(int id, int? taskId = null, int? npiPartId = null, int? checkId = null, int? problemId = null) =>
        Guard(View) ?? Run(() => Ok(_svc.Files(id, taskId, npiPartId, checkId, problemId)), "โหลดรายการไฟล์ไม่สำเร็จ");

    // multipart: file + projectId + kind (EVIDENCE | EXAM | IMAGE | MODEL) + taskId / npiPartId / problemId / checkId (optional)
    [HttpPost("files")]
    [RequestSizeLimit(PartModelFiles.MaxBytes + 1_000_000)]
    public async Task<IActionResult> Upload([FromForm] IFormFile file, [FromForm] int projectId, [FromForm] string kind,
                                            [FromForm] int? taskId, [FromForm] int? npiPartId, [FromForm] int? problemId, [FromForm] int? checkId)
    {
        if (Guard(Me?.CanEditNpi == true || Me?.CanAdminNpi == true) is { } g) return g;
        kind = (kind ?? "").Trim().ToUpperInvariant();
        if (!NpiRules.FileKinds.Contains(kind)) return Fail("ชนิดไฟล์ไม่ถูกต้อง");
        if (file == null || file.Length == 0) return Fail("กรุณาเลือกไฟล์");
        if (file.Length > NpiFiles.MaxFor(kind)) return Fail(kind == "MODEL" ? "ไฟล์ใหญ่เกิน 50 MB" : "ไฟล์ใหญ่เกิน 25 MB");   // before reading it into memory
        string name = Path.GetFileName(file.FileName ?? "file");
        if (name.Length > 260) name = name[^260..];
        string ext = Path.GetExtension(name).ToLowerInvariant();
        if (!NpiFiles.IsSafeExt(ext)) return Fail("นามสกุลไฟล์ไม่ถูกต้อง (a-z / 0-9 ไม่เกิน 10 ตัว)");   // ext becomes part of the stored path
        string stored = null;
        try
        {
            byte[] data;
            await using (var ms = new MemoryStream()) { await file.CopyToAsync(ms); data = ms.ToArray(); }
            if (NpiFiles.Validate(kind, ext, data) is { } bad) return Fail(bad);
            stored = await NpiFiles.SaveAsync(projectId, ext, data);
            string rel = stored, fileName = name;
            var r = Run(() =>
            {
                int id = _svc.AddFile(projectId, kind, taskId, npiPartId, problemId, checkId, fileName, rel, data.Length, Actor);
                return Done("FILE_UPLOAD", $"project {projectId} {kind} {fileName} ({data.Length:N0} bytes) task {taskId} part {npiPartId} problem {problemId} check {checkId}", projectId.ToString(),
                            new { fileID = id, fileName, kind, sizeBytes = data.Length });
            }, "อัปโหลดไฟล์ไม่สำเร็จ");
            if (r is not OkObjectResult) TryDeleteStored(stored);   // rejected by the DB checks: do not keep an orphan file
            return r;
        }
        catch (Exception ex) { TryDeleteStored(stored); return Fail(ex, "อัปโหลดไฟล์ไม่สำเร็จ"); }
    }

    private static void TryDeleteStored(string rel)
    {
        try { if (NpiFiles.FullPath(rel) is { } p) System.IO.File.Delete(p); } catch { }
    }

    // blob for the page (X-Frame-Options DENY): pictures / PDF / glb with their type, the rest as a download
    [HttpGet("files/{fileId:int}")]
    public IActionResult GetFile(int fileId, bool download = false)
    {
        if (Guard(View) is { } g) return g;
        try
        {
            var f = _svc.File(fileId);
            string full = f == null ? null : NpiFiles.FullPath(f.StoredPath);
            if (full == null) return NotFound(new { message = "ไม่พบไฟล์" });
            Response.Headers["Content-Security-Policy"] = "sandbox";
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            string type = NpiFiles.InlineType(f.Kind, f.FileName);
            return !download && type != null ? PhysicalFile(full, type) : PhysicalFile(full, "application/octet-stream", f.FileName);
        }
        catch (Exception ex) { return Fail(ex, "เปิดไฟล์ไม่สำเร็จ"); }
    }

    [HttpDelete("files/{fileId:int}")]
    public IActionResult DeleteFile(int fileId) => Guard(View) ?? Run(() =>
    {
        var f = _svc.DeleteFile(fileId, Actor);
        return Done("FILE_DELETE", $"file {fileId} {f.Kind} {f.FileName} task {f.TaskID}", f.ProjectID.ToString(), new { ok = true });
    }, "ลบไฟล์ไม่สำเร็จ");

    // ---------------------------------------------------------------- 3D model of a part / accuracy check: same answer as a part / machine model (PartModelViewer `base`, glbOnly, noSpecs)
    private object ModelDto(string target, int id)
    {
        var f = _svc.ModelOf(target, id);
        bool has = f != null && NpiFiles.FullPath(f.StoredPath) != null;
        string seg = target == "part" ? "parts" : "accuracy";
        return new
        {
            url = has ? $"/api/npi/{seg}/{id}/model/file?v={f.FileID}" : null, fileName = has ? f.FileName : null,
            size = has ? f.SizeBytes : 0, updatedAt = has ? f.UploadedAt.ToString("o") : null, specs = Array.Empty<object>()
        };
    }

    [HttpGet("{seg:regex(^(parts|accuracy)$)}/{id:int}/model")]
    public IActionResult Model(string seg, int id) => Guard(View) ?? Run(() => { _svc.ModelProject(Target(seg), id); return Ok(ModelDto(Target(seg), id)); }, "โหลดไฟล์ 3D ไม่สำเร็จ");

    private static string Target(string seg) => seg == "parts" ? "part" : "check";

    [HttpGet("{seg:regex(^(parts|accuracy)$)}/{id:int}/model/file")]
    public IActionResult ModelFile(string seg, int id)
    {
        if (Guard(View) is { } g) return g;
        var f = _svc.ModelOf(Target(seg), id);
        string full = f == null ? null : NpiFiles.FullPath(f.StoredPath);
        if (full == null) return NotFound(new { message = "ยังไม่มีไฟล์ 3D" });
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return PhysicalFile(full, PartModelFiles.ContentType(full));
    }

    [HttpPost("{seg:regex(^(parts|accuracy)$)}/{id:int}/model")]
    [RequestSizeLimit(PartModelFiles.MaxBytes + 1_000_000)]
    public async Task<IActionResult> UploadModel(string seg, int id, IFormFile file)
    {
        if (Guard(Me?.CanEditNpi == true || Me?.CanAdminNpi == true) is { } g) return g;
        string ext = Path.GetExtension(file?.FileName ?? "").ToLowerInvariant();
        if (file == null || file.Length == 0) return Fail("กรุณาเลือกไฟล์");
        if (ext is not (".glb" or ".gltf")) return Fail("รองรับเฉพาะไฟล์ .GLB / .GLTF");
        if (file.Length > PartModelFiles.MaxBytes) return Fail("ไฟล์ใหญ่เกิน 50 MB");   // before reading it into memory
        string stored = null, target = Target(seg);
        try
        {
            int projectId = _svc.ModelProject(target, id);
            byte[] data;
            await using (var ms = new MemoryStream()) { await file.CopyToAsync(ms); data = ms.ToArray(); }
            if (NpiFiles.Validate("MODEL", ext, data) is { } bad) return Fail(bad);
            string name = Path.GetFileName(file.FileName);
            if (name.Length > 260) name = name[^260..];
            stored = await NpiFiles.SaveAsync(projectId, ext, data);
            string rel = stored;
            var r = Run(() =>
            {
                _svc.SetModel(target, id, name, rel, data.Length, Actor);
                return Done("MODEL", $"project {projectId} {target} {id} | 3D MODEL: uploaded {name} ({data.Length:N0} bytes)", projectId.ToString(), ModelDto(target, id));
            }, "ไม่สามารถอัปโหลดไฟล์ 3D ได้");
            if (r is not OkObjectResult) TryDeleteStored(stored);
            return r;
        }
        catch (InvalidOperationException ex) { TryDeleteStored(stored); return Fail(ex.Message); }
        catch (Exception ex) { TryDeleteStored(stored); return Fail(ex, "ไม่สามารถอัปโหลดไฟล์ 3D ได้"); }
    }

    [HttpDelete("{seg:regex(^(parts|accuracy)$)}/{id:int}/model")]
    public IActionResult DeleteModel(string seg, int id) => Guard(Me?.CanDeleteNpi == true || Me?.CanAdminNpi == true) ?? Run(() =>
    {
        string target = Target(seg);
        int projectId = _svc.ModelProject(target, id);
        _svc.SetModel(target, id, null, null, 0, Actor);
        return Done("MODEL", $"project {projectId} {target} {id} | 3D MODEL: deleted", projectId.ToString(), ModelDto(target, id));
    }, "ลบไฟล์ 3D ไม่สำเร็จ");

    // ---------------------------------------------------------------- setup (NpiAdmin)
    [HttpGet("setup/template")]
    public IActionResult Template() => Guard(Me?.CanAdminNpi == true) ?? Run(() => Ok(_svc.Template()), "โหลดรายการงานมาตรฐานไม่สำเร็จ");

    [HttpPut("setup/template")]
    public IActionResult SaveTemplate([FromBody] List<NpiTemplateRow> rows) => Guard(Me?.CanAdminNpi == true) ?? Run(() =>
    {
        var (added, updated) = _svc.SaveTemplate(rows, Uid);
        return Done("TEMPLATE_SAVE", $"added {added} updated {updated}", "TEMPLATE", new { added, updated });
    });

    [HttpGet("setup/symbols")]
    public IActionResult Symbols() => Guard(View) ?? Run(() => Ok(_svc.Symbols()), "โหลดสัญลักษณ์ไม่สำเร็จ");

    [HttpPut("setup/symbols")]
    public IActionResult SaveSymbols([FromBody] List<NpiSymbolRow> rows) => Guard(Me?.CanAdminNpi == true) ?? Run(() =>
    {
        int n = _svc.SaveSymbols(rows, Uid);
        return Done("SYMBOLS_SAVE", string.Join(" | ", rows.Select(r => $"{r.Code} {r.Shape} {r.Color}" + (r.AtRiskDays != null ? $" {r.AtRiskDays}d" : ""))), "SYMBOLS", new { updated = n });
    });
}
