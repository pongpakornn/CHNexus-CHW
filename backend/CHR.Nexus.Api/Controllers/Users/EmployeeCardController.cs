using CHR.Nexus.Api.Web;
using CHR.Nexus.Api.Web.Auth;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 🪪 PRINT EMPLOYEE CARD (User Management › EXPORT): card data + signed QR · needs the User Management view right
public sealed class EmployeeCardRequest { public List<string> UserIds { get; set; } = new(); public bool Log { get; set; } }

[Route("api/users/employee-cards")]
public sealed class EmployeeCardController : AppController
{
    public EmployeeCardController(IConfiguration cfg, JwtOptions jwt) => EmployeeCard.Init(cfg["Auth:EmployeeCardKey"] is { Length: > 0 } k ? k : jwt.Key);

    // Log = true only when the user really prints / exports (preview calls do not write the Activity Log)
    [HttpPost]
    public IActionResult Cards([FromBody] EmployeeCardRequest req)
    {
        if (Me?.CanEditUser != true) return Deny();   // signed QR = future scan credential -> edit right, not view
        var ids = (req?.UserIds ?? new()).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).Take(500).ToList();
        if (ids.Count == 0) return Fail("กรุณาเลือกผู้ใช้อย่างน้อย 1 คน");
        var all = new UserAdminService().GetUsers().ToDictionary(u => u.UserId, StringComparer.OrdinalIgnoreCase);
        var rows = ids.Where(all.ContainsKey).Select(id => all[id]).Select(u => new
        {
            u.UserId, fullName = u.Name, u.Position, u.Division, u.Section, u.Department, qr = EmployeeCard.Sign(u.UserId)
        }).ToList();
        if (req.Log) LogService.WriteLog(Uid, "EMPLOYEE_CARD_PRINT", $"Printed {rows.Count} employee card(s): {string.Join(", ", rows.Take(60).Select(r => r.UserId))}{(rows.Count > 60 ? " …" : "")}", "USERS");
        return Ok(rows);
    }
}
