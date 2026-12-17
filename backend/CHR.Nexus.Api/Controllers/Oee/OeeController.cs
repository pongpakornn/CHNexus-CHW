using System.Globalization;
using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// OEE - Real Time (PLAN-oee-realtime.md slice 2, read-only) - right: CanViewOee (OeeView), enforced on every action · data: CHR-OEE (ConnectionStrings:OeeDest), SELECT only
//   GET api/oee/live                                         : every machine now (state, job, current-shift A/P/Q/OEE, hourly) · cached 1 s
//   GET api/oee/machine/{key}?date=yyyy-MM-dd&shift=1|2      : one machine, one shift (default = current)
//   GET api/oee/group/{group}?date=&shift=                   : machines of a group (1 PRESS 1 · 2 PRESS 2 / PIPE · 3 ASSY) + timelines, default current shift
//   GET api/oee/dashboard?from=&to=&shift=&group=&machine=   : production days (08:00 .. 08:00), max 93 days · cached 5 s (past ranges 60 s)
//     shift = now (default without from: current production day + shift) | all | day | night · hours from Master.CompanyShifts (OeeShifts), also for export / drill
//   GET api/oee/drill?kind=ng|ok|loss&key=&from=&to=         : detail rows, max 500
//   GET / PUT api/oee/alert-settings                         : who gets the OEE chat alerts (positions + preview) · Admin only, PUT is logged (script 170)
[Route("api/oee")]
public sealed class OeeController : AppController
{
    private static readonly Regex MachineKey = new(@"^\d{1,2}-\d{1,2}$", RegexOptions.Compiled);

    private IActionResult Guard(out OeeAnalyticsService svc)
    {
        svc = null;
        if (Me?.CanViewOee != true) return Deny();
        var cs = HttpContext.RequestServices.GetRequiredService<IConfiguration>().GetConnectionString("OeeDest");
        if (string.IsNullOrWhiteSpace(cs)) return Fail("ยังไม่ได้ตั้งค่าฐานข้อมูล OEE (ConnectionStrings:OeeDest) กรุณาติดต่อ Admin");
        svc = new OeeAnalyticsService(cs);
        return null;
    }

    private static readonly Regex DrillKey = new(@"^[A-Za-z0-9._ -]{1,50}$", RegexOptions.Compiled);

    // bounded dates: a far-past date would make the INDEX_NO seek fall back to a full status_data scan
    private static bool TryDay(string s, out DateTime d) =>
        DateTime.TryParseExact(s?.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out d)
        && d >= DateTime.Today.AddDays(-400) && d <= DateTime.Today.AddDays(1);

    // date + shift together, or neither (= current shift)
    private IActionResult Shift(string date, string shift, out DateTime? day, out int? sh)
    {
        day = null; sh = null;
        bool noDate = string.IsNullOrWhiteSpace(date), noShift = string.IsNullOrWhiteSpace(shift) || shift.Trim().Equals("current", StringComparison.OrdinalIgnoreCase);
        if (noDate && noShift) return null;
        if (!TryDay(noDate ? DateTime.Today.ToString("yyyy-MM-dd") : date, out var d)) return Fail("วันที่ไม่ถูกต้อง (yyyy-MM-dd)");
        if (noShift || shift.Trim() is not ("1" or "2")) return Fail("กะไม่ถูกต้อง (1 = กลางวัน, 2 = กลางคืน)");
        day = d; sh = shift.Trim() == "1" ? 1 : 2;
        return null;
    }

    private IActionResult Range(string from, string to, out DateTime f, out DateTime t)
    {
        t = DateTime.Today;
        if (!TryDay(from, out f)) return Fail("วันที่เริ่มไม่ถูกต้อง (yyyy-MM-dd)");
        if (!string.IsNullOrWhiteSpace(to) && !TryDay(to, out t)) return Fail("วันที่สิ้นสุดไม่ถูกต้อง (yyyy-MM-dd)");
        if (string.IsNullOrWhiteSpace(to)) t = f;
        if (t < f) return Fail("วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่ม");
        if ((t - f).TotalDays + 1 > OeeAnalyticsService.MaxDays) return Fail($"เลือกช่วงวันที่ได้ไม่เกิน {OeeAnalyticsService.MaxDays} วัน");
        return null;
    }

    // shift = now -> the current production day + shift (from / to ignored) · day | night = that shift of each production day · all = whole days
    private IActionResult ShiftRange(string from, string to, string shift, string none, out DateTime f, out DateTime t, out string sh, out OeeShiftSet set, out bool now)
    {
        f = t = default; set = OeeShifts.Get(); now = false;
        sh = string.IsNullOrWhiteSpace(shift) ? none : shift.Trim().ToLowerInvariant();
        if (sh is not ("now" or "all" or "day" or "night")) return Fail("กะไม่ถูกต้อง (now / all / day / night)");
        if (now = sh == "now") { (f, sh) = set.Current(DateTime.Now); t = f; return null; }
        return Range(string.IsNullOrWhiteSpace(from) ? DateTime.Today.ToString("yyyy-MM-dd") : from, to, out f, out t);
    }

    [HttpGet("live")]
    public IActionResult Live()
    {
        if (Guard(out var svc) is { } g) return g;
        try { return Ok(svc.Live()); }
        catch (Exception ex) { return Fail(ex, "โหลดสถานะเครื่องจักร OEE ไม่สำเร็จ"); }
    }

    [HttpGet("machine/{key}")]
    public IActionResult Machine(string key, [FromQuery] string date, [FromQuery] string shift)
    {
        if (Guard(out var svc) is { } g) return g;
        if (string.IsNullOrWhiteSpace(key) || !MachineKey.IsMatch(key)) return Fail("รหัสเครื่องไม่ถูกต้อง");
        if (Shift(date, shift, out var d, out var sh) is { } bad) return bad;
        try { return svc.Machine(key, d, sh) is { } r ? Ok(r) : NotFound(new { message = $"ไม่พบเครื่อง {key}" }); }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูลเครื่องไม่สำเร็จ"); }
    }

    [HttpGet("group/{group:int}")]
    public IActionResult Group(int group, [FromQuery] string date, [FromQuery] string shift)
    {
        if (Guard(out var svc) is { } g) return g;
        if (group != 0 && !OeeAnalyticsService.Groups.ContainsKey(group)) return Fail("กลุ่มเครื่องไม่ถูกต้อง");   // 0 = ALL machines
        if (Shift(date, shift, out var d, out var sh) is { } bad) return bad;
        try { return Ok(svc.Group(group, d, sh)); }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูลกลุ่มเครื่องไม่สำเร็จ"); }
    }

    [HttpGet("dashboard")]
    public IActionResult Dashboard([FromQuery] string from, [FromQuery] string to, [FromQuery] string shift, [FromQuery] int? group, [FromQuery] string machine)
    {
        if (Guard(out var svc) is { } g) return g;
        if (ShiftRange(from, to, shift, string.IsNullOrWhiteSpace(from) ? "now" : "all", out var f, out var t, out var sh, out var set, out var now) is { } bad) return bad;
        if (group != null && !OeeAnalyticsService.Groups.ContainsKey(group.Value)) return Fail("กลุ่มเครื่องไม่ถูกต้อง");
        machine = string.IsNullOrWhiteSpace(machine) ? null : machine.Trim();
        if (machine != null && !MachineKey.IsMatch(machine)) return Fail("รหัสเครื่องไม่ถูกต้อง");
        try { return Ok(svc.Dashboard(f, t, group, machine, sh, set, now)); }
        catch (Exception ex) { return Fail(ex, "โหลด DASHBOARD OEE ไม่สำเร็จ"); }
    }

    // GET api/oee/export?from=&to=&shift=&group=&machine= : .xlsx report (SUMMARY, BY SHIFT, MACHINES, LOSS, JOBS, NG, HOURLY when <= 7 days) · same rights / validation as dashboard
    [HttpGet("export")]
    public IActionResult Export([FromQuery] string from, [FromQuery] string to, [FromQuery] string shift, [FromQuery] int? group, [FromQuery] string machine)
    {
        if (Guard(out var svc) is { } g) return g;
        if (ShiftRange(from, to, shift, "all", out var f, out var t, out var sh, out var set, out _) is { } bad) return bad;
        if (group != null && !OeeAnalyticsService.Groups.ContainsKey(group.Value)) return Fail("กลุ่มเครื่องไม่ถูกต้อง");
        machine = string.IsNullOrWhiteSpace(machine) ? null : machine.Trim();
        if (machine != null && !MachineKey.IsMatch(machine)) return Fail("รหัสเครื่องไม่ถูกต้อง");
        try
        {
            var (bytes, rows) = svc.Export(f, t, group, machine, sh, set);
            LogService.WriteLog(Uid, "OEE_EXPORT", $"{f:yyyy-MM-dd} - {t:yyyy-MM-dd} | Shift: {sh.ToUpperInvariant()} | Group: {(group?.ToString() ?? "ALL")} | Machine: {machine ?? "ALL"} | Rows: {rows}", "OEE");
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"OEE_{f:yyyy-MM-dd}_{t:yyyy-MM-dd}{(sh == "all" ? "" : "_" + sh.ToUpperInvariant())}.xlsx");
        }
        catch (Exception ex) { return Fail(ex, "Export Excel OEE ไม่สำเร็จ"); }
    }

    // GET api/oee/status-export?from=yyyy-MM-ddTHH:mm&to=...&group=&machine= : FiSMaC "Machine Status - Data" layout (.xlsx), max 31 days
    [HttpGet("status-export")]
    public IActionResult StatusExport([FromQuery] string from, [FromQuery] string to, [FromQuery] int? group, [FromQuery] string machine)
    {
        if (Guard(out var svc) is { } g) return g;
        string[] fmt = { "yyyy-MM-ddTHH:mm", "yyyy-MM-ddTHH:mm:ss", "yyyy-MM-dd HH:mm" };
        if (!DateTime.TryParseExact(from ?? "", fmt, CultureInfo.InvariantCulture, DateTimeStyles.None, out var f)
            || !DateTime.TryParseExact(to ?? "", fmt, CultureInfo.InvariantCulture, DateTimeStyles.None, out var t)) return Fail("วันที่ / เวลาไม่ถูกต้อง");
        if (t <= f) return Fail("เวลาสิ้นสุดต้องมากกว่าเวลาเริ่ม");
        if ((t - f).TotalDays > 31) return Fail("เลือกช่วงได้ไม่เกิน 31 วัน");
        if (group != null && !OeeAnalyticsService.Groups.ContainsKey(group.Value)) return Fail("กลุ่มเครื่องไม่ถูกต้อง");
        machine = string.IsNullOrWhiteSpace(machine) ? null : machine.Trim();
        if (machine != null && !MachineKey.IsMatch(machine)) return Fail("รหัสเครื่องไม่ถูกต้อง");
        try
        {
            var (bytes, rows) = svc.StatusExport(f, t, group, machine);
            LogService.WriteLog(Uid, "OEE_STATUS_EXPORT", $"{f:yyyy-MM-dd HH:mm} - {t:yyyy-MM-dd HH:mm} | Group: {(group?.ToString() ?? "ALL")} | Machine: {machine ?? "ALL"} | Rows: {rows}", "OEE");
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"OEE_STATUS_{f:yyyyMMdd_HHmm}_{t:yyyyMMdd_HHmm}.xlsx");
        }
        catch (Exception ex) { return Fail(ex, "Export STATUS DATA ไม่สำเร็จ"); }
    }

    // GET api/oee/pp-actual?month=yyyy-MM : .xlsx in the PRODUCTION PLAN › CAPACITY ACTUAL import layout (WORKING HOUR / STROKE / MAN per day from OEE)
    //   read-only here; writing into Production Plan stays the Capacity IMPORT ACTUAL screen (its own CanEditPpCapacity check + preview)
    [HttpGet("pp-actual")]
    public IActionResult PpActual([FromQuery] string month)
    {
        if (Guard(out var svc) is { } g) return g;
        if (!DbSchema.HasProductionPlan) return Fail("ฐานข้อมูลยังไม่มีตาราง Production Plan");
        if (!DateTime.TryParseExact(month ?? "", "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var m)) m = DateTime.Today;
        m = new DateTime(m.Year, m.Month, 1);
        try
        {
            var pp = new ProductionPlanService();
            var mcs = new[] { "PRESS1", "PRESS2" }.SelectMany(d => pp.Machines(d, true, m)).ToList();
            var (bytes, mapped, cells) = svc.PpActual(m, mcs, pp.Workdays(m).ToHashSet(), DateTime.Now);
            LogService.WriteLog(Uid, "OEE_PP_ACTUAL_EXPORT", $"{m:yyyy-MM} | Machines: {mapped} | Cells: {cells}", "OEE");
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"ACTUAL_OEE_{m:yyyy-MM}.xlsx");
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "Export ACTUAL สำหรับ CAPACITY ไม่สำเร็จ"); }
    }

    [HttpGet("drill")]
    public IActionResult Drill([FromQuery] string kind, [FromQuery] string key, [FromQuery] string from, [FromQuery] string to, [FromQuery] string shift)
    {
        if (Guard(out var svc) is { } g) return g;
        kind = kind?.Trim().ToLowerInvariant();
        if (kind is not ("ng" or "ok" or "loss")) return Fail("ประเภทไม่ถูกต้อง (ng / ok / loss)");
        key = string.IsNullOrWhiteSpace(key) ? null : key.Trim();
        if (key != null && !DrillKey.IsMatch(key)) return Fail("KEY ไม่ถูกต้อง");   // key is part of the cache key: keep it bounded
        if (ShiftRange(from, to, shift, "all", out var f, out var t, out var sh, out var set, out _) is { } bad) return bad;
        try { return Ok(svc.Drill(kind, key, f, t, sh, set)); }
        catch (Exception ex) { return Fail(ex, "โหลดรายละเอียดไม่สำเร็จ"); }
    }

    public sealed record AlertSettingsBody(List<string> Positions);

    private bool IsAdmin => Me != null && (Me.UserLevel == 1 || Me.IsMasterAdmin);

    private object AlertSettingsView()
    {
        var users = OeeAlertRecipients.Users();
        var chosen = OeeAlertRecipients.Chosen();
        bool On(string p) => chosen == null ? OeeAlertRecipients.IsHeadPosition(p) : chosen.Contains(p, StringComparer.OrdinalIgnoreCase);
        var positions = users.Where(u => u.Position.Length > 0).GroupBy(u => u.Position, StringComparer.OrdinalIgnoreCase)
            .Select(g => new { position = g.Key, total = g.Count(), withOee = g.Count(u => u.HasOee), head = OeeAlertRecipients.IsHeadPosition(g.Key), selected = On(g.Key) }).ToList();
        // saved positions nobody holds any more stay in the list (total 0) so a Save does not drop them silently
        foreach (var p in chosen ?? new List<string>())
            if (!positions.Any(x => string.Equals(x.position, p, StringComparison.OrdinalIgnoreCase)))
                positions.Add(new { position = p, total = 0, withOee = 0, head = OeeAlertRecipients.IsHeadPosition(p), selected = true });
        positions = positions.OrderByDescending(x => x.head).ThenByDescending(x => x.total).ThenBy(x => x.position).ToList();
        var who = users.Where(u => OeeAlertRecipients.Receives(u, chosen))
            .Select(u => new { userId = u.UserId, name = u.Name, position = u.Position, admin = u.Level == 1 || u.IsMaster })
            .OrderByDescending(x => x.admin).ThenBy(x => x.name).ToList();
        return new { ready = true, isDefault = chosen == null, positions, who };
    }

    [HttpGet("alert-settings")]
    public IActionResult AlertSettings()
    {
        if (!IsAdmin) return Deny("ตั้งค่าแจ้งเตือน OEE ได้เฉพาะ Admin");
        try { return OeeAlertRecipients.TableReady() ? Ok(AlertSettingsView()) : Ok(new { ready = false }); }
        catch (Exception ex) { return Fail(ex, "โหลดการตั้งค่าแจ้งเตือนไม่สำเร็จ"); }
    }

    /// <summary>Positions = null -> back to the default (every head position) · each chosen position still needs the OEE right to receive</summary>
    [HttpPut("alert-settings")]
    public IActionResult SaveAlertSettings([FromBody] AlertSettingsBody body)
    {
        if (!IsAdmin) return Deny("ตั้งค่าแจ้งเตือน OEE ได้เฉพาะ Admin");
        var list = body?.Positions?.Select(x => (x ?? "").Trim()).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (list != null && (list.Count > 100 || list.Any(x => x.Length > 100))) return Fail("ตำแหน่งไม่ถูกต้อง");
        try
        {
            if (!OeeAlertRecipients.TableReady()) return Fail("ยังไม่ได้รันสคริปต์ 170_Oee_Alert_Settings.sql");
            OeeAlertRecipients.Save(list, Uid);
            LogService.WriteLog(Uid, "OEE_ALERT_SETTINGS", list == null ? "ตั้งกลับค่าเริ่มต้น (Admin + ทุกตำแหน่งหัวหน้า)" : $"ตำแหน่งที่รับแจ้งเตือน ({list.Count}): {string.Join(", ", list)}", "OEE");
            return Ok(AlertSettingsView());
        }
        catch (Exception ex) { return Fail(ex, "บันทึกการตั้งค่าแจ้งเตือนไม่สำเร็จ"); }
    }
}
