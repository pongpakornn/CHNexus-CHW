using CHR.Nexus.Api.Web;
using Dapper;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// MASTER DATA › COMPANY WORKDAYS › SHIFT TIMES (Master.CompanyShifts, script 181)
//   DAY / NIGHT hours used by the OEE dashboard (OeeShifts) · same rights as the break times: VIEW / EDIT of Max-Min Calculator
[Route("api/maxmin/workdays/shifts")]
public sealed class ShiftTimeController : AppController
{
    private sealed class ShiftRow
    {
        public string Code { get; set; }
        public string Name { get; set; }
        public TimeSpan Start { get; set; }
        public TimeSpan End { get; set; }
        public string UpdatedBy { get; set; }
        public DateTime? UpdatedDate { get; set; }
    }

    private const string Sql = "SELECT ShiftCode AS Code, ShiftName AS Name, StartTime AS Start, EndTime AS [End], UpdatedBy, UpdatedDate FROM Master.CompanyShifts";

    private static string Text(string code, string name, string start, string end) => $"{code} {name} {start}-{end}";

    [HttpGet]
    public IActionResult List()
    {
        if (Me?.CanViewMaxMinCalc != true) return Deny();
        try
        {
            bool ready = DbSchema.HasCompanyShifts;
            var rows = new List<ShiftRow>();
            if (ready) { using var c = new SqlConnection(GlobalConfig.ConnStr); rows = c.Query<ShiftRow>(Sql).ToList(); }
            var def = OeeShiftSet.Default;
            return Ok(new
            {
                canEdit = Me.CanEditMaxMinCalc, ready,
                rows = new[] { "day", "night" }.Select(s =>
                {
                    var r = rows.FirstOrDefault(x => x.Code.Equals(s, StringComparison.OrdinalIgnoreCase));
                    return new { code = s.ToUpperInvariant(), name = r?.Name ?? def.Name(s), start = r == null ? def.Start(s) : OeeShifts.Hm(r.Start), end = r == null ? def.End(s) : OeeShifts.Hm(r.End), updatedBy = r?.UpdatedBy, updatedDate = r?.UpdatedDate };
                })
            });
        }
        catch (Exception ex) { return Fail(ex, "โหลดเวลากะไม่สำเร็จ"); }
    }

    public sealed record ShiftRequest(List<OeeShiftInput> Rows);

    [HttpPut]
    public IActionResult Save([FromBody] ShiftRequest req)
    {
        if (Me?.CanEditMaxMinCalc != true) return Deny();
        if (!DbSchema.HasCompanyShifts) return Fail("ฐานข้อมูลยังไม่มีตารางเวลากะ (database/nexus/181_Company_Shifts.sql)");
        var (set, err) = OeeShifts.Parse(req?.Rows);
        if (err != null) return Fail(err);
        try
        {
            using var c = new SqlConnection(GlobalConfig.ConnStr);
            c.Open();
            using var tx = c.BeginTransaction();
            var old = c.Query<ShiftRow>(Sql + " WITH (UPDLOCK, HOLDLOCK) ORDER BY ShiftCode", transaction: tx).Select(r => Text(r.Code, r.Name, OeeShifts.Hm(r.Start), OeeShifts.Hm(r.End))).ToList();
            foreach (var s in new[] { "day", "night" })
                c.Execute(@"UPDATE Master.CompanyShifts SET ShiftName = @name, StartTime = @start, EndTime = @end, UpdatedBy = @uid, UpdatedDate = GETDATE() WHERE ShiftCode = @code;
                            IF @@ROWCOUNT = 0 INSERT INTO Master.CompanyShifts (ShiftCode, ShiftName, StartTime, EndTime, CreatedBy, UpdatedBy) VALUES (@code, @name, @start, @end, @uid, @uid);",
                    new { code = s.ToUpperInvariant(), name = set.Name(s), start = set.Start(s), end = set.End(s), uid = Uid }, tx);
            tx.Commit();
            OeeShifts.Invalidate();
            string now = string.Join(", ", new[] { "day", "night" }.Select(s => Text(s.ToUpperInvariant(), set.Name(s), set.Start(s), set.End(s))));
            LogService.WriteLog(Uid, "WORKDAY_SHIFT_EDIT", $"Shift: {(old.Count == 0 ? "-" : string.Join(", ", old))} > {now}", "SHIFT");
            return Ok(new { message = "บันทึกเวลากะแล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }
}
