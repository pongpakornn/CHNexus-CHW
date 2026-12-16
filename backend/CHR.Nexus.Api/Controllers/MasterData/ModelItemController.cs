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
        ready, canEdit = Me.CanEditZone, heights = ready && DbSchema.HasItemHeight, models = new EquipmentService().ModelList(),
        items = items.Select(m => new { modelId = m.ModelId, fileName = m.FileName, name = m.Name, x = m.X, y = m.Y, z = m.Z, rotY = m.RotY, hidden = m.Hidden, revision = m.Revision })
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
}
