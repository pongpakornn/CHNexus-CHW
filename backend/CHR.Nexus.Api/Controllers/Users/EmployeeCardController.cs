using CHR.Nexus.Api.Web;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 🪪 PRINT EMPLOYEE CARD (User Management › EXPORT): card data + signed QR · needs the User Management view right
public sealed class EmployeeCardRequest { public List<string> UserIds { get; set; } = new(); public bool Log { get; set; } }

[Route("api/users/employee-cards")]
public sealed class EmployeeCardController : AppController
{
    // Log = true only when the user really prints / exports (preview calls do not write the Activity Log)
    [HttpPost]
    public IActionResult Cards([FromBody] EmployeeCardRequest req)
    {
        if (Me?.CanEditUser != true) return Deny();   // signed QR = future scan credential -> edit right, not view
        var ids = (req?.UserIds ?? new()).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).Take(500).ToList();
        if (ids.Count == 0) return Fail("กรุณาเลือกผู้ใช้อย่างน้อย 1 คน");
        var all = new UserAdminService().GetUsers().ToDictionary(u => u.UserId, StringComparer.OrdinalIgnoreCase);
        ids = ids.Where(all.ContainsKey).ToList();
        // a cancelled card prints as the next version (REISSUE) - written only on a real print, preview just shows it
        var reissued = req.Log ? EmployeeCard.Reissue(ids, Uid) : new List<string>();
        var st = EmployeeCard.States(ids);
        var rows = ids.Select(id => all[id]).Select(u =>
        {
            var s = st.GetValueOrDefault(u.UserId);
            int v = EmployeeCard.PrintVersion(s);
            return new { u.UserId, fullName = u.Name, u.Position, u.Division, u.Section, u.Department, qr = EmployeeCard.Sign(u.UserId, v), version = v, cancelled = s?.Revoked == true };
        }).ToList();
        if (req.Log)
            LogService.WriteLog(Uid, "EMPLOYEE_CARD_PRINT", $"Printed {rows.Count} employee card(s): {string.Join(", ", rows.Take(60).Select(r => r.UserId))}{(rows.Count > 60 ? " …" : "")}"
                                + (reissued.Count > 0 ? $" | REISSUE: {string.Join(", ", reissued.Take(60).Select(id => $"{id} v{st[id].Version}"))}" : ""), "USERS");
        return Ok(rows);
    }

    // CANCEL CARD (lost card): the current version stops logging in at หน้างาน · next print = REISSUE (version + 1)
    [HttpPost("{userId}/cancel")]
    public IActionResult Cancel(string userId)
    {
        if (Me?.CanEditUser != true) return Deny();
        if (!global::Nexus.Helpers.DbSchema.HasEmployeeCards) return Fail("ฐานข้อมูลยังไม่รองรับการยกเลิกบัตร (database/nexus/121_Employee_Card_Version.sql)");
        var u = new UserAdminService().GetUsers().FirstOrDefault(x => string.Equals(x.UserId, userId, StringComparison.OrdinalIgnoreCase));
        if (u == null) return Fail("ไม่พบผู้ใช้นี้");
        try
        {
            int? v = EmployeeCard.Cancel(u.UserId, Uid);
            if (v == null) return Fail($"บัตรของ {u.UserId} ถูกยกเลิกไปแล้ว · พิมพ์บัตรใหม่เพื่อออกบัตรใบใหม่");
            LogService.WriteLog(Uid, "EMPLOYEE_CARD_CANCEL", $"Cancelled employee card {u.UserId} {u.Name} v{v}", "USERS");
            return Ok(new { message = $"ยกเลิกบัตรของ {u.UserId} {u.Name} แล้ว · บัตรเดิมสแกนเข้างานไม่ได้ · พิมพ์บัตรใหม่ได้ทันที" });
        }
        catch (Exception ex) { return Fail(ex, "ยกเลิกบัตรไม่สำเร็จ"); }
    }
}
