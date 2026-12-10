using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Models;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// CIMS > STOCK INTELLIGENCE (SystemID STOCK_INTEL: VIEW, or the old DASHBOARD right) - read only
[Route("api/stock-intel")]
public sealed class StockIntelController : AppController
{
    private readonly StockIntelService _svc = new();

    private bool Allowed => Me?.CanViewDashboard == true || Me?.CanViewStockIntel == true;

    private List<StockModel> Visible() => LiveCache.Get("stock-intel-stocks", TimeSpan.FromSeconds(30),
        () => new StockService().GetStocks().Where(s => s.ShareCodes.Length == 0).ToList()).Where(s => Me.CanViewStock(s)).ToList();

    private static string Clip(string s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }

    private static StockIntelFilter Filter(List<StockModel> vis, string from, string to, string stocks, string customer, string q)
    {
        var (f, t) = StockIntelService.Range(from, to);
        var want = Clip(stocks, 200).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(x => int.TryParse(x, out var i) ? i : -1).ToHashSet();
        var ids = vis.Where(s => want.Count == 0 || want.Contains(s.StkId)).Select(s => s.StkId).ToArray();
        return new StockIntelFilter(f, t, ids, Clip(customer, 50), Clip(q, 100));
    }

    private static StockIntelService.Result Load(StockIntelService svc, List<StockModel> vis, StockIntelFilter f) =>
        LiveCache.Get(f.Key, TimeSpan.FromSeconds(30), () => svc.Get(f, vis));

    [HttpGet("data")]
    public IActionResult Data(string from, string to, string stocks, string customer, string q)
    {
        if (!Allowed) return Deny();
        try { var vis = Visible(); return Ok(Load(_svc, vis, Filter(vis, from, to, stocks, customer, q))); }
        catch (Exception ex) { return Fail(ex, "โหลด Stock Intelligence ไม่สำเร็จ"); }
    }

    [HttpGet("part/{stkId:int}/{partId:int}")]
    public IActionResult Part(int stkId, int partId, string from, string to)
    {
        if (!Allowed) return Deny();
        try
        {
            var vis = Visible();
            if (vis.All(s => s.StkId != stkId)) return Deny();
            var r = _svc.Part(Filter(vis, from, to, stkId.ToString(), null, null), vis, stkId, partId);
            return r == null ? NotFound(new { message = "ไม่พบสินค้า" }) : Ok(r);
        }
        catch (Exception ex) { return Fail(ex, "โหลดรายละเอียดสินค้าไม่สำเร็จ"); }
    }

    [HttpGet("export")]
    public IActionResult Export(string tab, string bucket, string from, string to, string stocks, string customer, string q, string reason)
    {
        if (!Allowed) return Deny();
        try
        {
            var vis = Visible();
            var all = Load(_svc, vis, Filter(vis, from, to, stocks, customer, q)).Rows;
            var rs = Clip(reason, 100);
            var rows = StockIntelService.Pick(rs.Length == 0 ? all : all.Where(r => r.LastReasonBase == rs).ToList(), tab, bucket);
            return File(StockIntelService.Export(rows), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        $"STOCK-INTEL-{Clip(tab, 20).ToUpperInvariant()}-{DateTime.Now:yyyyMMdd-HHmm}.xlsx");
        }
        catch (Exception ex) { return Fail(ex, "Export Excel ไม่สำเร็จ"); }
    }
}
