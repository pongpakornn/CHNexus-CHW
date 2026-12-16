using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Nexus.Helpers;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 🏭 MASTER DATA › MODEL LINE (zones + workstations) (/api/master/zones · /stations · /stores, script 74)
//   Production Zone -> Workstations · FINAL points (workstation-type, no stock) · rights = MASTER DATA (like Machine Information)
//   Store Sideline cleared (script 116): flow buffers are STORE-WIP / STORE-FG · FINAL codes are fixed after create · zone code can be edited while nothing uses it (ZoneService.UsedBy: Kanban flows / machines keep it as text),
//   workstation code can be edited (nothing keeps it as text) · delete blocked while something still points at the row
//   every write goes to Activity Log · screens refresh live ("master")
[Route("api/master")]
public sealed class ZoneController : AppController
{
    private static readonly string[] Status = { "ACTIVE", "INACTIVE" };
    private readonly ZoneService _svc = new();

    private IActionResult NotReady() => Fail("ฐานข้อมูลยังไม่มีตาราง MODEL LINE (database/nexus/74_Master_Zones_Workstations.sql)");
    private IActionResult Guard(bool ok) => !ok ? Deny() : !DbSchema.HasZones ? NotReady() : null;
    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s.Length > max ? s[..max] : s; }
    private static string Up(string s, int max) => Text(s, max)?.ToUpperInvariant();
    private static string CodeErr(string label, string code) =>
        code.Length == 0 ? $"กรุณากรอก {label}" : !MasterDataController.CodeOk.IsMatch(code) ? $"{label} \"{code}\" ใช้ไม่ได้\nใช้ได้เฉพาะ A-Z 0-9 เว้นวรรค - _ . / & ( ) ยาวไม่เกิน 50 ตัว" : null;
    private static string Changes(params (string Label, object Old, object New)[] f) =>
        string.Join(" | ", f.Where(x => !Equals(x.Old?.ToString() ?? "", x.New?.ToString() ?? "")).Select(x => $"{x.Label}: {x.Old ?? "-"} > {x.New ?? "-"}")) is { Length: > 0 } s ? s : "no change";
    private bool Can(int id) => id == 0 ? Me?.CanAddZone == true : Me?.CanEditZone == true;

    // STATION LOGIN (script 120): one Nexus user account per point -> หน้างาน opens locked to that point
    //   request value null = keep · "" = remove · user id = bind (a user can be bound to one point only)
    private readonly WorkstationService _ws = new();
    private string LoginOf(string code) => DbSchema.HasStationFloor ? _ws.Bindings().FirstOrDefault(b => string.Equals(b.Point, code, StringComparison.OrdinalIgnoreCase)).UserId : null;
    private string LoginErr(string user, string code)
    {
        if (string.IsNullOrEmpty(user)) return null;
        if (!DbSchema.HasStationFloor) return "ฐานข้อมูลยังไม่รองรับ STATION LOGIN (database/nexus/120_Station_Login_Box_Count.sql)";
        var u = _ws.User(user);
        if (u == null) return $"ไม่พบผู้ใช้ \"{user}\" ใน User Management";
        var other = _ws.Bindings().FirstOrDefault(b => string.Equals(b.UserId, user, StringComparison.OrdinalIgnoreCase) && !string.Equals(b.Point, code, StringComparison.OrdinalIgnoreCase));
        return other.UserId != null ? $"ผู้ใช้ {user} เป็น STATION LOGIN ของจุด {other.Point} อยู่แล้ว\nกรุณาเอาออกจากจุดนั้นก่อน" : null;
    }
    // sequential connections, same connection string -> stays a local SQL transaction (checked: no DTC promotion)
    private static System.Transactions.TransactionScope Tx() => new(System.Transactions.TransactionScopeOption.Required, new System.Transactions.TransactionOptions { IsolationLevel = System.Transactions.IsolationLevel.ReadCommitted });
    private static string LoginReq(string s) => s == null ? null : Text(s, 50) ?? "";
    // returns (before, after) for the Activity Log
    private (string Old, string New) SaveLogin(string oldCode, string code, string zone, string req)
    {
        if (!DbSchema.HasStationFloor) return (null, null);
        string cur = LoginOf(oldCode ?? code), want = req == null ? cur : req.Length == 0 ? null : _ws.User(req).UserId;
        if (want != cur || !string.Equals(oldCode ?? code, code, StringComparison.Ordinal)) _ws.SetBinding(oldCode, code, zone, want, Uid);
        return (cur, want);
    }

    [HttpGet("zones")]
    public IActionResult All()
    {
        if (Guard(Me?.CanViewZone == true) is { } g) return g;
        try
        {
            var machines = DbSchema.HasEquipment ? new EquipmentService().Machines().Where(m => m.Status == "ACTIVE").Select(m => new { m.Code, m.Name, m.Type, m.Zone }).ToList<object>() : new();
            return Ok(new
            {
                can = new { add = Me.CanAddZone, edit = Me.CanEditZone, delete = Me.CanDeleteZone },
                zones = _svc.Zones(),
                stations = _svc.Stations(),
                stores = _svc.Stores(),
                machines,
                storeFg = _svc.StoreFg(),
                logins = DbSchema.HasStationFloor ? _ws.Bindings().Select(b => new { userId = b.UserId, point = b.Point }).ToList<object>() : new(),
                users = DbSchema.HasStationFloor && (Me.CanAddZone || Me.CanEditZone)
                    ? new UserAdminService().GetUsers().Where(u => !u.IsLocked).OrderBy(u => u.UserId).Select(u => new { id = u.UserId, name = u.Name }).ToList<object>() : new(),
            });
        }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูล ZONE ไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- PRODUCTION ZONE
    public sealed record ZoneRequest(string Code, string Name, int? StoreId, string Status, string Division = null);

    [HttpPost("zones")]
    public IActionResult AddZone([FromBody] ZoneRequest req) => SaveZone(0, req);

    [HttpPut("zones/{id:int}")]
    public IActionResult EditZone(int id, [FromBody] ZoneRequest req) => SaveZone(id, req);

    private IActionResult SaveZone(int id, ZoneRequest q)
    {
        if (Guard(Can(id)) is { } g) return g;
        var old = id == 0 ? null : _svc.Zone(id);
        if (id != 0 && old == null) return Fail("ไม่พบ ZONE นี้ (อาจถูกลบไปแล้ว)");
        var r = new ZoneRow { Code = Up(q?.Code, 60) ?? old?.Code ?? "", Name = Text(q?.Name, 200), Division = Text(q?.Division, 100), StoreId = null, Status = (q?.Status ?? "ACTIVE").ToUpperInvariant() };   // no LINE-SIDE STORE any more (script 116)
        if (CodeErr("ZONE CODE", r.Code) is { } e) return Fail(e);
        if (!Status.Contains(r.Status)) return Fail("STATUS ไม่ถูกต้อง");
        bool renamed = old != null && !string.Equals(old.Code, r.Code, StringComparison.OrdinalIgnoreCase);
        if (old != null && !renamed) r.Code = old.Code;   // an old code in small letters is not a rename
        if (renamed && _svc.UsedBy(id, old.Code, false) is { } used) return Fail($"เปลี่ยน ZONE CODE ไม่ได้: {old.Code} ถูกใช้อยู่ที่ {used}\nแก้ได้เฉพาะชื่อ / แผนก / สถานะ");
        if ((id == 0 || renamed) && _svc.Exists("ProductionZones", "ZoneCode", r.Code, "ZoneID", id)) return Fail($"มี ZONE CODE \"{r.Code}\" อยู่แล้ว");
        try
        {
            _svc.SaveZone(id, r, Uid);
            string detail = old == null
                ? $"{r.Code} | {r.Name ?? "-"} | {r.Status}"
                : $"{r.Code} | " + Changes(("Code", old.Code, r.Code), ("Name", old.Name, r.Name), ("Division", old.Division, r.Division), ("Store", old.StoreCode, null), ("Status", old.Status, r.Status));
            LogService.WriteLog(Uid, old == null ? "MASTER_ZONE_ADD" : "MASTER_ZONE_EDIT", "ZONE: " + detail, r.Code);
            return Ok(new { message = old == null ? $"เพิ่ม ZONE {r.Code} แล้ว · เพิ่มสถานีงานของโซนนี้ต่อได้เลย" : $"บันทึก ZONE {r.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    [HttpDelete("zones/{id:int}")]
    public IActionResult DeleteZone(int id)
    {
        if (Guard(Me?.CanDeleteZone == true) is { } g) return g;
        var old = _svc.Zone(id);
        if (old == null) return Fail("ไม่พบ ZONE นี้ (อาจถูกลบไปแล้ว)");
        if (old.Stations > 0) return Fail($"ลบไม่ได้: ZONE {old.Code} ยังมีสถานีงาน {old.Stations} สถานี\nกรุณาลบหรือย้ายสถานีงานออกก่อน");
        try
        {
            if (_svc.UsedBy(id, old.Code, true) is { } used) return Fail($"ลบไม่ได้: ZONE {old.Code} ถูกใช้อยู่ที่ {used}\nกรุณาเอาออกจากรายการเหล่านั้นก่อน");
            string model = _svc.DeleteZone(id);
            LogService.WriteLog(Uid, "MASTER_ZONE_DELETE", $"ZONE: {old.Code} | {old.Name ?? "-"}{model}", old.Code);
            return Ok(new { message = $"ลบ ZONE {old.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "ลบไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- WORKSTATION
    public sealed record StationRequest(int ZoneId, string Code, string Name, string Machine, int? Operators, string Status, int? StoreId = null, int? FinalId = null, string StationUser = null, int? NextZoneId = null);

    [HttpPost("stations")]
    public IActionResult AddStation([FromBody] StationRequest req) => SaveStation(0, req);

    [HttpPut("stations/{id:int}")]
    public IActionResult EditStation(int id, [FromBody] StationRequest req) => SaveStation(id, req);

    private IActionResult SaveStation(int id, StationRequest q)
    {
        if (Guard(Can(id)) is { } g) return g;
        var old = id == 0 ? null : _svc.Station(id);
        if (id != 0 && old == null) return Fail("ไม่พบสถานีงานนี้ (อาจถูกลบไปแล้ว)");
        var zone = _svc.Zone(q?.ZoneId ?? 0);
        if (zone == null) return Fail("กรุณาเลือก ZONE ของสถานีงาน");
        var r = new StationRow { ZoneId = zone.Id, Code = Up(q?.Code, 60) ?? "", Name = Text(q?.Name, 200), Machine = Up(q?.Machine, 50), Operators = q?.Operators ?? 1, Status = (q?.Status ?? "ACTIVE").ToUpperInvariant(), StoreId = null, FinalId = q?.FinalId, NextZoneId = DbSchema.HasNextZone ? q?.NextZoneId : old?.NextZoneId };
        if (CodeErr("WORKSTATION CODE", r.Code) is { } e) return Fail(e);
        // each workstation may have its FINAL point (optional) · LINE-SIDE STORE cleared (script 116)
        var fin = r.FinalId is int fid ? _svc.Store(fid) : null;
        if (r.FinalId != null && fin?.Type != "FINAL") return Fail("ไม่พบ FINAL ที่เลือก (อาจถูกลบไปแล้ว)");
        // script 139: hands over to another zone (never its own zone)
        var nextZone = r.NextZoneId is int nzid ? _svc.Zone(nzid) : null;
        if (r.NextZoneId != null && nextZone == null) return Fail("ไม่พบ NEXT ZONE ที่เลือก (อาจถูกลบไปแล้ว)");
        if (nextZone != null && nextZone.Id == zone.Id) return Fail("NEXT ZONE ต้องไม่ใช่ ZONE เดียวกับสถานีงาน");
        if (r.Operators is < 1 or > 99) return Fail("จำนวนพนักงานต่อสถานี ต้องเป็นตัวเลข 1 - 99");
        if (!Status.Contains(r.Status)) return Fail("STATUS ไม่ถูกต้อง");
        if (r.Machine != null && !_svc.MachineExists(r.Machine)) return Fail($"ไม่พบเครื่องจักร \"{r.Machine}\" ใน Machine Information");
        if (_svc.Exists("Workstations", "StationCode", r.Code, "StationID", id)) return Fail($"มี WORKSTATION CODE \"{r.Code}\" อยู่แล้ว");
        string login = LoginReq(q?.StationUser);
        if (LoginErr(login, old?.Code ?? r.Code) is { } le) return Fail(le);
        try
        {
            (string Old, string New) lg;
            using (var ts = Tx())   // station + STATION LOGIN saved together or not at all
            {
                _svc.SaveStation(id, r, Uid);
                lg = SaveLogin(old?.Code, r.Code, zone.Code, login);
                ts.Complete();
            }
            string detail = old == null
                ? $"{r.Code} | ZONE {zone.Code} | {r.Name ?? "-"} | MACHINE {r.Machine ?? "-"} | OPERATORS {r.Operators} | FINAL {fin?.Code ?? "-"} | NEXT ZONE {nextZone?.Code ?? "-"} | STATION LOGIN {lg.New ?? "-"} | {r.Status}"
                : $"{r.Code} | " + Changes(("Code", old.Code, r.Code), ("Zone", old.Zone, zone.Code), ("Name", old.Name, r.Name), ("Machine", old.Machine, r.Machine), ("Operators", old.Operators, r.Operators),
                                           ("Line-side", old.StoreCode, null), ("Final", old.FinalCode, fin?.Code), ("Next zone", old.NextZone, nextZone?.Code), ("Status", old.Status, r.Status),
                                           ("Station login", lg.Old, lg.New));
            LogService.WriteLog(Uid, old == null ? "MASTER_STATION_ADD" : "MASTER_STATION_EDIT", "WORKSTATION: " + detail, r.Code);
            return Ok(new { message = old == null ? $"เพิ่มสถานีงาน {r.Code} ใน ZONE {zone.Code} แล้ว" : $"บันทึกสถานีงาน {r.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    [HttpDelete("stations/{id:int}")]
    public IActionResult DeleteStation(int id)
    {
        if (Guard(Me?.CanDeleteZone == true) is { } g) return g;
        var old = _svc.Station(id);
        if (old == null) return Fail("ไม่พบสถานีงานนี้ (อาจถูกลบไปแล้ว)");
        try
        {
            using (var ts = Tx()) { _svc.DeleteStation(id, Uid); ts.Complete(); }
            if (DbSchema.HasStationFloor) _ws.Unbind(old.Code);
            LogService.WriteLog(Uid, "MASTER_STATION_DELETE", $"WORKSTATION: {old.Code} | ZONE {old.Zone} | {old.Name ?? "-"}", old.Code);
            return Ok(new { message = $"ลบสถานีงาน {old.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "ลบไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- FINAL points (Master.LineSideStores, StoreType FINAL only after script 116)
    //   FINAL = last flow point, works like a workstation (operator screen) · no stock card · STORE-WIP / STORE-FG are the flow stores
    public sealed record StoreRequest(string Code, string Name, string Status, string Type = "FINAL", string StationUser = null);

    [HttpPost("stores")]
    public IActionResult AddStore([FromBody] StoreRequest req) => SaveStore(0, req);

    [HttpPut("stores/{id:int}")]
    public IActionResult EditStore(int id, [FromBody] StoreRequest req) => SaveStore(id, req);

    private IActionResult SaveStore(int id, StoreRequest q)
    {
        if (Guard(Can(id)) is { } g) return g;
        if (!DbSchema.HasStoreChain) return Fail("ฐานข้อมูลยังไม่รองรับ FINAL (database/nexus/102_Store_Chain_Final_FG.sql)");
        var old = id == 0 ? null : _svc.Store(id);
        if (id != 0 && old == null) return Fail("ไม่พบ FINAL นี้ (อาจถูกลบไปแล้ว)");
        if ((old?.Type ?? (q?.Type ?? "FINAL").ToUpperInvariant()) != "FINAL") return Fail("ลงทะเบียนได้เฉพาะ FINAL (STORE SIDE LINE ยกเลิกแล้ว ใช้ STORE-WIP / STORE-FG แทน)");
        var r = new StoreRow { Code = old?.Code ?? Up(q?.Code, 60) ?? "", Name = Text(q?.Name, 200), Status = (q?.Status ?? "ACTIVE").ToUpperInvariant(), Type = "FINAL", NextId = null };
        if (CodeErr("FINAL CODE", r.Code) is { } e) return Fail(e);
        if (!Status.Contains(r.Status)) return Fail("STATUS ไม่ถูกต้อง");
        if (id == 0 && _svc.Exists("LineSideStores", "StoreCode", r.Code, "StoreID", 0)) return Fail($"มีรหัส FINAL \"{r.Code}\" อยู่แล้ว");
        string login = LoginReq(q?.StationUser);
        if (LoginErr(login, r.Code) is { } le) return Fail(le);
        try
        {
            (string Old, string New) lg;
            using (var ts = Tx())
            {
                _svc.SaveStore(id, r, Uid);
                lg = SaveLogin(null, r.Code, "FINAL", login);
                ts.Complete();
            }
            string detail = old == null ? $"{r.Code} | {r.Name ?? "-"} | STATION LOGIN {lg.New ?? "-"} | {r.Status}"
                                        : $"{r.Code} | " + Changes(("Name", old.Name, r.Name), ("Status", old.Status, r.Status), ("Station login", lg.Old, lg.New));
            LogService.WriteLog(Uid, old == null ? "MASTER_LSSTORE_ADD" : "MASTER_LSSTORE_EDIT", "FINAL: " + detail, r.Code);
            return Ok(new { message = old == null ? $"เพิ่ม FINAL {r.Code} แล้ว" : $"บันทึก FINAL {r.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    [HttpDelete("stores/{id:int}")]
    public IActionResult DeleteStore(int id)
    {
        if (Guard(Me?.CanDeleteZone == true) is { } g) return g;
        var old = _svc.Store(id);
        if (old == null) return Fail("ไม่พบ FINAL นี้ (อาจถูกลบไปแล้ว)");
        const string label = "FINAL";
        if (old.Stations > 0) return Fail($"ลบไม่ได้: {label} {old.Code} ถูกเลือกอยู่ใน {old.Stations} สถานีงาน\nกรุณาเปลี่ยนที่ WORKSTATION ก่อน");
        if (old.UsedBy > 0) return Fail($"ลบไม่ได้: {label} {old.Code} ถูกเลือกเป็นปลายทางของ {old.UsedBy} รายการ\nกรุณาเปลี่ยนปลายทางของรายการเหล่านั้นก่อน");
        try
        {
            _svc.Delete("LineSideStores", "StoreID", id);
            if (DbSchema.HasStationFloor) _ws.Unbind(old.Code);
            LogService.WriteLog(Uid, "MASTER_LSSTORE_DELETE", $"{label}: {old.Code} | {old.Name ?? "-"}", old.Code);
            return Ok(new { message = $"ลบ {label} {old.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "ลบไม่สำเร็จ"); }
    }
}
