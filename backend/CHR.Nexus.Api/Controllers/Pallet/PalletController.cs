using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// PALLET CONTROL (SystemID PalletControl): VIEW = summary / rows · EDIT = SYNC from PalletDB. Realtime topic "pallets" (LiveBus, published by the sync).
[Route("api/pallets")]
public sealed class PalletController : AppController
{
    private readonly PalletService _svc = new();
    private IActionResult Guard(bool can) => Me == null || !can ? Deny() : !DbSchema.HasPallet ? Fail("ฐานข้อมูลยังไม่มีตาราง Pallet Control (database/nexus/156_Pallet_Control.sql)") : null;

    // generic Thai message to the client; full detail goes to the BUG LOG via SafeMessage
    private IActionResult Generic(Exception ex, string msg) { SafeMessage(ex, msg); return Fail(msg); }

    [HttpGet("summary")]
    public IActionResult Summary()
    {
        var g = Guard(Me?.CanViewPallet == true); if (g != null) return g;
        try
        {
            _svc.AutoSync(TimeSpan.FromMinutes(5));
            return Ok(new { customers = _svc.Summary(), syncedAt = _svc.SyncedAt(), canSync = Me.CanEditPallet && PalletService.SourceReady });
        }
        catch (Exception ex) { return Generic(ex, "โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    [HttpGet]
    public IActionResult List([FromQuery] string customer)
    {
        var g = Guard(Me?.CanViewPallet == true); if (g != null) return g;
        try { return Ok(new { rows = _svc.Rows(customer).Select(r => new { palletCode = r.PalletCode, palletType = r.PalletType, status = r.Status, statusText = r.StatusText, updatedAt = r.UpdatedAt }) }); }
        catch (Exception ex) { return Generic(ex, "โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }

    [HttpPost("sync")]
    public IActionResult Sync()
    {
        var g = Guard(Me?.CanEditPallet == true); if (g != null) return g;
        try
        {
            var r = _svc.Sync();
            LogService.WriteLog(Uid, "PALLET_SYNC", $"+{r.Added} new · {r.Updated} changed · {r.Unchanged} same · {r.Total} total", "PalletControl");
            return Ok(r);
        }
        catch (PalletSyncException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Generic(ex, "ซิงก์ไม่สำเร็จ กรุณาลองใหม่หรือแจ้ง Admin"); }
    }
}
