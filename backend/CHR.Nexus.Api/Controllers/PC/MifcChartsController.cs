using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 🧭 PC › MIFC charts (SystemID PC_MIFC, script 106) - same routes / JSON as CHR-MIFC docs/API.md under api/mifc/charts
//   VIEW = list / get / history · ADD = create · EDIT = update / save flow · DELETE = soft delete
//   errors = { message } (Thai) with 400 / 403 / 404 / 409 · every write: Activity Log + live "mifc" (LivePublishMiddleware, area mifc)
[Route("api/mifc/charts")]
public sealed class MifcChartsController : AppController
{
    private readonly MifcService _svc = new();

    private IActionResult Run(bool allowed, Func<IActionResult> work, string failMsg)
    {
        if (!allowed) return Deny();
        if (!DbSchema.HasMifc) return Fail("ฐานข้อมูลยังไม่มีตาราง MIFC กรุณารันสคริปต์ database/nexus/106_Mifc.sql ก่อน");
        try { return work(); }
        catch (MifcException e) { return StatusCode(e.Status, new { message = e.Message }); }
        catch (Exception ex) { return Fail(ex, failMsg); }
    }

    private static string Ref(MifcChartSummary c) => $"#{c.Id} {c.Code} {c.Name} | v{c.Version}";

    [HttpGet]
    public IActionResult List([FromQuery] string search, [FromQuery] string status, [FromQuery] string chartType)
        => Run(Me?.CanViewMifc == true, () => Ok(_svc.List(search, status, chartType)), "โหลดรายการแผนภูมิไม่สำเร็จ");

    // STORE-FG + STORE-SUB parts for the ADD / EDIT MIFC pickers (customer / part no / product name)
    [HttpGet("parts")]
    public IActionResult Parts() => Run(Me?.CanViewMifc == true, () => Ok(_svc.Parts()), "โหลดรายการ PART ไม่สำเร็จ");

    [HttpGet("{id:int}")]
    public IActionResult Get(int id) => Run(Me?.CanViewMifc == true, () => Ok(_svc.Get(id)), "โหลดแผนภูมิไม่สำเร็จ");

    [HttpGet("{id:int}/history")]
    public IActionResult History(int id) => Run(Me?.CanViewMifc == true, () => Ok(_svc.History(id)), "โหลดประวัติไม่สำเร็จ");

    [HttpPost]
    public IActionResult Create([FromBody] MifcChartRequest req) => Run(Me?.CanAddMifc == true, () =>
    {
        var c = _svc.Create(req, Uid);
        LogService.WriteLog(Uid, "MIFC_CHART_ADD", $"MIFC: {Ref(c)} | {c.ChartType}", c.Code);
        return CreatedAtAction(nameof(Get), new { id = c.Id }, c);
    }, "สร้างแผนภูมิไม่สำเร็จ");

    [HttpPut("{id:int}")]
    public IActionResult Update(int id, [FromBody] MifcChartUpdateRequest req) => Run(Me?.CanEditMifc == true, () =>
    {
        var c = _svc.Update(id, req, Uid);
        LogService.WriteLog(Uid, "MIFC_CHART_EDIT", $"MIFC: {Ref(c)} | {c.ChartType} | LINE {c.LineName} | PART {c.PartNo}", c.Code);
        return Ok(c);
    }, "บันทึกแผนภูมิไม่สำเร็จ");

    [HttpPut("{id:int}/flow")]
    [RequestSizeLimit(MifcRules.MaxFlowJsonBytes * 2 + 64 * 1024)]   // JSON string escaping can double the 5 MB flow
    public IActionResult SaveFlow(int id, [FromBody] MifcFlowRequest req) => Run(Me?.CanEditMifc == true, () =>
    {
        var c = _svc.SaveFlow(id, req, Uid);
        LogService.WriteLog(Uid, "MIFC_CHART_SAVE", $"MIFC: {Ref(c)} | FLOW {c.NodeCount} nodes, {c.EdgeCount} edges", c.Code);
        return Ok(c);
    }, "บันทึก FLOW ไม่สำเร็จ");

    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id) => Run(Me?.CanDeleteMifc == true, () =>
    {
        string code = _svc.Delete(id, Uid);
        LogService.WriteLog(Uid, "MIFC_CHART_DELETE", $"MIFC: #{id} {code}", code);
        return NoContent();
    }, "ลบแผนภูมิไม่สำเร็จ");
}
