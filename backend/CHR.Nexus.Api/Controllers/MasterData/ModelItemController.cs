using CHR.Nexus.Api.Web;
using Nexus.Helpers;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 📍 MD LINE - MODEL (/api/master/model-items, script 174): moved / hidden catalog machines + added items on the plant model (difference from catalog.ts)
//   read = any signed-in user except STATION accounts · write = same right as editing a zone
//   every save goes to Activity Log (MASTER_MODEL_ITEM, old values included) · screens refresh live ("master", LivePublishMiddleware: area = first segment after /api)
[Route("api/master/model-items")]
public sealed class ModelItemController : AppController
{
    private readonly ModelItemService _svc = new();
    private const string NoDb = "ฐานข้อมูลยังไม่รองรับการแก้โมเดลโรงงาน (database/nexus/174_Model_Items.sql)";

    private object Dto(bool ready, List<ModelItem> items) => new
    {
        ready, canEdit = Me.CanEditZone, heights = ready && DbSchema.HasItemHeight, flex = ready && DbSchema.HasModelFlex, group = ready && DbSchema.HasModelGroup, walkway = ready && DbSchema.HasModelWalkway, structures = ready && DbSchema.HasModelStructures, models = new EquipmentService().ModelList(),
        tools = ready && DbSchema.HasModelFlex ? _tools.All().Select(ToolDto).ToList() : new(),
        items = items.Select(m => new { modelId = m.ModelId, fileName = m.FileName, name = m.Name, x = m.X, y = m.Y, z = m.Z, rotY = m.RotY, hidden = m.Hidden, revision = m.Revision, w = m.W, d = m.D, lineW = m.LineW, color = m.Color, groupId = m.GroupId, locked = m.Locked, label = m.Label, lineStyle = m.LineStyle, scale = m.Scale, layer = m.Layer, h = m.H })
    };

    private readonly ModelToolService _tools = new();
    private const string NoStructures = "ฐานข้อมูลยังไม่รองรับลายเส้น / ย่อขยาย / ลำดับชั้นพื้น / ชั้น 2 / บันได (database/nexus/197_Model_Line_Structures.sql)";
    private const string NoWalkway = "ฐานข้อมูลยังไม่รองรับสี WALKWAY ของพื้นที่ (database/nexus/196_Model_Line_Floor_Fill.sql)";
    private const string NoGroup = "ฐานข้อมูลยังไม่รองรับกลุ่ม / ล็อก / ป้าย / สี BLACK GREY (database/nexus/195_Model_Line_Group_Lock.sql)";
    private const string NoFlex = "ฐานข้อมูลยังไม่รองรับกรอบบนพื้นและเครื่องมือที่เพิ่มเอง (database/nexus/194_Model_Line_Flex.sql)";
    private bool Mine(ModelTool t) => Me.UserLevel == 1 || Me.IsMasterAdmin || string.Equals(t.CreatedBy, Uid, StringComparison.OrdinalIgnoreCase);
    /// <summary>a broken Bounds row = no box (the page skips that tool) instead of a 500 for the whole list</summary>
    private static double[]? BoundsOf(string? s)
    {
        try { return s == null ? null : System.Text.Json.JsonSerializer.Deserialize<double[]>(s); }
        catch (System.Text.Json.JsonException) { return null; }
    }
    /// <summary>?v = file time so a new upload is not hidden by the browser cache · null = no thumbnail yet</summary>
    private static string Thumb(int id)
    {
        var f = new FileInfo(MachineModelFiles.ThumbPath(id));
        return f.Exists ? $"/api/master/model-items/tools/{id}/thumb?v={f.LastWriteTimeUtc.Ticks}" : null;
    }
    private object ToolDto(ModelTool t) => new
    {
        toolId = t.ToolId, name = t.Name, th = t.NameTh, file = t.File, sourceId = t.SourceId, tris = t.Tris, mine = Me.CanEditZone && Mine(t),
        url = t.SourceId == null ? $"/api/master/model-items/tools/{t.ToolId}/file" : null,
        thumb = Thumb(t.ToolId),
        b = BoundsOf(t.Bounds)
    };

    [HttpGet]
    public IActionResult All()
    {
        if (Me == null || Me.IsStation) return Deny();
        try
        {
            bool ready = DbSchema.HasModelItems;
            return Ok(Dto(ready, ready ? _svc.All() : new()));
        }
        catch (Exception ex) { return Fail(ex, "โหลดโมเดลโรงงานไม่สำเร็จ"); }
    }

    [HttpPut, RequestSizeLimit(1_000_000)]
    public IActionResult Save([FromBody] ModelItemsRequest req)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasModelItems) return Fail(NoDb);
        if (ModelItemRules.Clean(req) is { } e) return Fail(e);
        if (!DbSchema.HasModelFlex && req.Items.Any(i => ModelItemRules.IsFloor(i.FileName))) return Fail(NoFlex);
        if (!DbSchema.HasModelGroup && req.Items.Any(ModelItemRules.NeedsGroup)) return Fail(NoGroup);
        if (!DbSchema.HasModelWalkway && req.Items.Any(ModelItemRules.NeedsWalkway)) return Fail(NoWalkway);
        if (!DbSchema.HasModelStructures && req.Items.Any(ModelItemRules.NeedsStructures)) return Fail(NoStructures);
        if (!DbSchema.HasItemHeight && req.Items.Any(i => i.Y > 0)) return Fail("ฐานข้อมูลยังไม่รองรับการวางซ้อน (database/nexus/179_Model_Item_Height.sql)");
        try
        {
            var (items, changes, added, edited, removed) = _svc.Save(req, Uid);
            string list = changes.Count == 0 ? "" : " | " + string.Join("; ", changes.Take(20)) + (changes.Count > 20 ? $" +{changes.Count - 20}" : "");
            LogService.WriteLog(Uid, "MASTER_MODEL_ITEM", $"MODEL ITEMS: ADDED {added} | EDITED {edited} | REMOVED {removed} | TOTAL {items.Count}{list}", "MODEL");
            return Ok(Dto(true, items));
        }
        catch (ZoneModelException ex) { return StatusCode(ex.Status, new { message = ex.Message }); }
        catch (Exception ex) { return Fail(ex, "บันทึกโมเดลโรงงานไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- toolbox tools the users add (script 194): same right as SAVE · every write is logged
    /// <summary>file = a .glb to import · sourceId = a plant prop (FX-...) to save as a tool · one of the two</summary>
    [HttpPost("tools"), RequestSizeLimit(MachineModelFiles.MaxToolBytes + 1_000_000)]
    public async Task<IActionResult> AddTool([FromForm] string name, [FromForm] string nameTh, [FromForm] string sourceId, IFormFile file)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasModelItems || !DbSchema.HasModelFlex) return Fail(NoFlex);
        if ((name = ModelItemRules.ToolName(name)) == null) return Fail("NAME ต้องเป็นภาษาอังกฤษตัวพิมพ์ใหญ่ ตัวเลข หรือ - _ / ( ) . # + ไม่เกิน 40 ตัวอักษร");
        if ((nameTh = ModelItemRules.ToolNameTh(nameTh)) == null) return Fail("กรุณากรอกชื่อภาษาไทย (ไม่เกิน 100 ตัวอักษร)");
        if ((file == null) == string.IsNullOrEmpty(sourceId)) return Fail("กรุณาเลือกไฟล์ .GLB หรือของในโรงงานอย่างใดอย่างหนึ่ง");
        try
        {
            byte[] data = null; double[] b = null; int tris = 0;
            if (file != null)
            {
                sourceId = null;
                if (!Path.GetExtension(file.FileName).Equals(".glb", StringComparison.OrdinalIgnoreCase)) return Fail("รองรับเฉพาะไฟล์ .GLB");
                if (file.Length > MachineModelFiles.MaxToolBytes) return Fail("ไฟล์ใหญ่เกิน 25 MB");   // before reading it into memory
                using var ms = new MemoryStream();
                await file.CopyToAsync(ms);
                data = ms.ToArray();
                string bad;
                (b, tris, bad) = MachineModelFiles.Read(data);   // glTF magic, structure, size in metres
                if (bad != null) return Fail(bad);
            }
            else if (!ModelItemRules.IsProp(sourceId)) return Fail("รหัสของในโรงงานไม่ถูกต้อง");
            var t = await _tools.AddAsync(name, nameTh, sourceId, data, b, tris, Uid);
            LogService.WriteLog(Uid, "MASTER_MODEL_TOOL", $"MODEL TOOL: ADDED {t.Name} '{t.NameTh}' {t.File}{(file == null ? "" : $" | uploaded {Path.GetFileName(file.FileName)} ({file.Length:N0} bytes, {tris:N0} tris)")}", "MODEL");
            return Ok(Dto(true, _svc.All()));
        }
        catch (ZoneModelException ex) { return StatusCode(ex.Status, new { message = ex.Message }); }
        catch (Exception ex) { return Fail(ex, "เพิ่มเครื่องมือไม่สำเร็จ"); }
    }

    [HttpDelete("tools/{id:int}")]
    public IActionResult DeleteTool(int id)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasModelItems || !DbSchema.HasModelFlex) return Fail(NoFlex);
        try
        {
            var t = _tools.Delete(id, Mine);
            LogService.WriteLog(Uid, "MASTER_MODEL_TOOL", $"MODEL TOOL: DELETED {t.Name} '{t.NameTh}' {t.File} (added by {t.CreatedBy})", "MODEL");
            return Ok(Dto(true, _svc.All()));
        }
        catch (ZoneModelException ex) { return StatusCode(ex.Status, new { message = ex.Message }); }
        catch (Exception ex) { return Fail(ex, "ลบเครื่องมือไม่สำเร็จ"); }
    }

    // toolbox thumbnail (PNG <= 300 KB, checked by its bytes) · same right as deleting the tool: the one who added it or an admin
    [HttpPost("tools/{id:int}/thumb"), RequestSizeLimit(ModelItemRules.MaxThumbBytes + 100_000)]
    public async Task<IActionResult> SaveThumb(int id, IFormFile file)
    {
        if (Me == null || Me.IsStation || !Me.CanEditZone) return Deny();
        if (!DbSchema.HasModelItems || !DbSchema.HasModelFlex) return Fail(NoFlex);
        if (file == null || file.Length == 0) return Fail("กรุณาเลือกรูป .PNG");
        if (file.Length > ModelItemRules.MaxThumbBytes) return Fail("รูปใหญ่เกิน 300 KB");   // before reading it into memory
        try
        {
            var t = _tools.One(id);
            if (t == null) return NotFound(new { message = "ไม่พบเครื่องมือนี้ (อาจถูกลบไปแล้ว)" });
            if (!Mine(t)) return StatusCode(403, new { message = "แก้ได้เฉพาะเครื่องมือที่คุณเพิ่มเอง" });
            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);
            byte[] data = ms.ToArray();
            if (!ModelItemRules.IsPng(data)) return Fail("รองรับเฉพาะรูป .PNG ไม่เกิน 300 KB");
            await MachineModelFiles.SaveThumbAsync(id, data);
            LogService.WriteLog(Uid, "MASTER_MODEL_TOOL", $"MODEL TOOL: THUMBNAIL {t.Name} '{t.NameTh}' {t.File} ({data.Length:N0} bytes)", "MODEL");
            return Ok(Dto(true, _svc.All()));
        }
        catch (Exception ex) { return Fail(ex, "บันทึกรูปเครื่องมือไม่สำเร็จ"); }
    }

    [HttpGet("tools/{id:int}/thumb")]
    public IActionResult ToolThumb(int id)
    {
        if (Me == null || Me.IsStation) return Deny();
        string f = MachineModelFiles.ThumbPath(id);
        if (!System.IO.File.Exists(f)) return NotFound(new { message = "ไม่พบรูปของเครื่องมือนี้" });
        return PhysicalFile(f, "image/png", new DateTimeOffset(System.IO.File.GetLastWriteTimeUtc(f)), null);
    }

    // box label picker (CHR-<CustomerCode>): active customers of the CHR-Nexus master (Master.Customers), read-only · same readers as the list
    [HttpGet("customers")]
    public IActionResult Customers()
    {
        if (Me == null || Me.IsStation) return Deny();
        try { return Ok(new WorkOrderFollowService().Customers().Select(c => new { code = c.Code, name = c.Name })); }
        catch (Exception ex) { return Fail(ex, "โหลดรายชื่อลูกค้าไม่สำเร็จ"); }
    }

    // the plant pages draw it: same readers as the list
    [HttpGet("tools/{id:int}/file")]
    public IActionResult ToolFile(int id)
    {
        if (Me == null || Me.IsStation) return Deny();
        string f = MachineModelFiles.ToolPath(id);
        if (!System.IO.File.Exists(f)) return NotFound(new { message = "ไม่พบไฟล์ 3D ของเครื่องมือนี้" });
        return PhysicalFile(f, PartModelFiles.ContentType(f), new DateTimeOffset(System.IO.File.GetLastWriteTimeUtc(f)), null);
    }
}
