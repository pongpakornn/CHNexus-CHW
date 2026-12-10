using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using CHR.Nexus.Api.Web.Auth;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 🖥 PRODUCTION › สร้างเครื่องหน้างาน (SystemID MFG_STATION, PLAN-1207 S) - StationAccountService
//   GET (MFG_STATION VIEW or User Management VIEW: its STATION ACCOUNTS switch) · POST { userId, name, password, point } (ADD)
//   PUT {userId} { name, password?, point } · POST {userId}/lock { locked } (EDIT) · DELETE {userId} = lock + unlink (DEL)
//   writes touch only STATION accounts (Department 'STATION', Level 3) -> a head can never reset a personal / admin password here
//   passwords are never logged
[Route("api/mfg/stations")]
public sealed class StationAccountController : AppController
{
    private readonly StationAccountService _svc = new();
    private readonly IMemoryCache _cache;
    public StationAccountController(IMemoryCache cache) => _cache = cache;

    private static readonly Regex IdOk = new(@"^[A-Za-z0-9._-]{1,20}$");
    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s.Length > max ? s[..max] : s; }
    private IActionResult Guard(bool ok) => !ok ? Deny() : !DbSchema.HasStationFloor ? Fail("ฐานข้อมูลยังไม่รองรับ STATION LOGIN (database/nexus/120_Station_Login_Box_Count.sql)") : null;

    private void Changed(string userId)
    {
        CurrentUser.Forget(_cache, userId);
        LiveBus.Publish("station", "kanban");
    }

    [HttpGet]
    public IActionResult All()
    {
        if (Guard(Me?.CanViewStationAcc == true || Me?.CanViewUserMgmt == true) is { } g) return g;
        try
        {
            return Ok(new
            {
                can = new { add = Me.CanAddStationAcc, edit = Me.CanEditStationAcc, delete = Me.CanDeleteStationAcc },
                points = _svc.Points(),
                accounts = _svc.All(),
            });
        }
        catch (Exception ex) { return Fail(ex, "โหลดบัญชีเครื่องหน้างานไม่สำเร็จ"); }
    }

    public sealed record SaveRequest(string UserId, string Name, string Password, string Point);

    // point must be ACTIVE and free (or already this account's)
    private IActionResult PointOf(string code, string userId, out WsPoint p)
    {
        p = null;
        code = Text(code, 100);
        if (code == null) return Fail("กรุณาเลือก POINT (จุดงาน)");
        p = _svc.Point(code);
        if (p == null) return Fail($"ไม่พบจุดงาน {code} (อาจถูกปิดใช้งาน)");
        var code2 = p.Code;
        var other = _svc.All().FirstOrDefault(a => string.Equals(a.Point, code2, StringComparison.OrdinalIgnoreCase) && !string.Equals(a.UserId, userId, StringComparison.OrdinalIgnoreCase));
        return other != null ? Fail($"จุด {p.Code} มีบัญชีเครื่องหน้างาน {other.UserId} อยู่แล้ว\nกรุณาปิดบัญชีนั้นก่อน หรือเลือกจุดอื่น") : null;
    }

    private static string PwdErr(string pwd, bool required) =>
        string.IsNullOrEmpty(pwd) ? (required ? "กรุณากรอก PASSWORD" : null) : pwd.Length > 100 ? "PASSWORD ยาวไม่เกิน 100 ตัว" : null;

    [HttpPost]
    public IActionResult Add([FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanAddStationAcc == true) is { } g) return g;
        string id = (req?.UserId ?? "").Trim(), name = Text(req?.Name, 100);
        if (!IdOk.IsMatch(id)) return Fail("USER ID ใช้ได้เฉพาะ A-Z 0-9 . _ - ยาวไม่เกิน 20 ตัว (ห้ามเว้นวรรค)");
        if (name == null) return Fail("กรุณากรอก NAME");
        if (PwdErr(req.Password, true) is { } pe) return Fail(pe);
        if (PointOf(req.Point, id, out var p) is { } pf) return pf;
        try
        {
            if (_svc.UserExists(id)) return Fail($"USER ID {id} มีในระบบแล้ว");
            _svc.Create(id, name, req.Password, p, Uid);
            LogService.WriteLog(Uid, "STATION_ADD", $"Station account {id} | {name} | ZONE {p.Zone} | POINT {p.Code}", id);
            Changed(id);
            return Ok(new { message = $"สร้างเครื่องหน้างาน {id} ที่จุด {p.Code} แล้ว\nเครื่องหน้างาน Login ด้วย USER ID / PASSWORD นี้ได้ทันที" });
        }
        catch (Exception ex) { return Fail(ex, "สร้างเครื่องหน้างานไม่สำเร็จ"); }
    }

    // target must be a STATION account (personal accounts bound in Zone › STATION LOGIN stay read-only here)
    private IActionResult Target(string userId, out StationAccountService.Account a)
    {
        a = _svc.One((userId ?? "").Trim());
        if (a == null) return NotFound(new { message = "ไม่พบบัญชีเครื่องหน้างาน" });
        return a.IsStation ? null : Deny($"{a.UserId} เป็นบัญชีส่วนตัว (ผูกจาก Zone & Workstation) แก้ที่ User Management เท่านั้น");
    }

    [HttpPut("{userId}")]
    public IActionResult Edit(string userId, [FromBody] SaveRequest req)
    {
        if (Guard(Me?.CanEditStationAcc == true) is { } g) return g;
        try
        {
            if (Target(userId, out var a) is { } t) return t;
            string name = Text(req?.Name, 100);
            if (name == null) return Fail("กรุณากรอก NAME");
            string pwd = string.IsNullOrEmpty(req.Password) ? null : req.Password;
            if (PwdErr(pwd, false) is { } pe) return Fail(pe);
            if (PointOf(req.Point, a.UserId, out var p) is { } pf) return pf;
            _svc.Update(a, name, pwd, p, Uid);
            var ch = new List<string>();
            if ((a.Name ?? "") != name) ch.Add($"NAME: {a.Name} > {name}");
            if (!string.Equals(a.Point, p.Code, StringComparison.OrdinalIgnoreCase)) ch.Add($"POINT: {a.Point ?? "-"} > {p.Code} ({p.Zone})");
            if (pwd != null) ch.Add("PASSWORD changed");
            LogService.WriteLog(Uid, "STATION_EDIT", $"Station account {a.UserId} | {(ch.Count == 0 ? "no change" : string.Join(" | ", ch))}", a.UserId);
            Changed(a.UserId);
            return Ok(new { message = $"แก้ไขเครื่องหน้างาน {a.UserId} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "แก้ไขเครื่องหน้างานไม่สำเร็จ"); }
    }

    public sealed record LockRequest(bool Locked);

    [HttpPost("{userId}/lock")]
    public IActionResult Lock(string userId, [FromBody] LockRequest req)
    {
        if (Guard(Me?.CanEditStationAcc == true) is { } g) return g;
        try
        {
            if (Target(userId, out var a) is { } t) return t;
            bool locked = req?.Locked == true;
            if (!locked && a.Point == null) return Fail($"{a.UserId} ยังไม่ได้ผูกกับจุดงาน กด EDIT เลือก POINT ก่อนปลดล็อก");
            if (a.IsLocked == locked) return Ok(new { message = locked ? $"{a.UserId} ถูกล็อกอยู่แล้ว" : $"{a.UserId} ใช้งานได้อยู่แล้ว" });
            _svc.SetLock(a.UserId, locked);
            LogService.WriteLog(Uid, locked ? "STATION_LOCK" : "STATION_UNLOCK", $"Station account {a.UserId} | POINT {a.Point ?? "-"}", a.UserId);
            Changed(a.UserId);
            return Ok(new { message = locked ? $"ล็อกเครื่องหน้างาน {a.UserId} แล้ว" : $"ปลดล็อกเครื่องหน้างาน {a.UserId} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "เปลี่ยนสถานะไม่สำเร็จ"); }
    }

    [HttpDelete("{userId}")]
    public IActionResult Close(string userId)
    {
        if (Guard(Me?.CanDeleteStationAcc == true) is { } g) return g;
        try
        {
            if (Target(userId, out var a) is { } t) return t;
            _svc.Close(a.UserId);
            LogService.WriteLog(Uid, "STATION_CLOSE", $"Station account {a.UserId} | LOCKED + UNLINKED from POINT {a.Point ?? "-"}", a.UserId);
            Changed(a.UserId);
            return Ok(new { message = $"ปิดบัญชีเครื่องหน้างาน {a.UserId} แล้ว (ล็อก + เอาออกจากจุด {a.Point ?? "-"})" });
        }
        catch (Exception ex) { return Fail(ex, "ปิดบัญชีไม่สำเร็จ"); }
    }
}
