using Dapper;

namespace Nexus.Services;

// STATUS DATA export = FiSMaC "Machine Status - Data" grid / Export to CSV layout (one row per completed state), as .xlsx.
//   Source: CHR-OEE mirror of status_data (read-only), names from stop_map (DESC_SUB{n}) and op_map.
public static class OeeStatusRules
{
    /// <summary>FiSMaC columns: BREAK TIME row = whole length is break, others = TIME_BK; TOTAL = length - break; repair / waiting only when a technician logged in</summary>
    public static (long BreakSec, long TotalSec, long? RepairSec, long? WaitSec) Times(DateTime s, DateTime e, int code, int bkSec, DateTime? repairStart, bool hasTech)
    {
        long len = Math.Max(0, (long)(e - s).TotalSeconds);
        long brk = code == 17 ? len : Math.Clamp(bkSec, 0, len);
        if (!hasTech || repairStart is not { } r || r < s || r > e) return (brk, len - brk, null, null);
        return (brk, len - brk, (long)(e - r).TotalSeconds, (long)(r - s).TotalSeconds);
    }

    public static string Hms(long? sec) => sec is { } v ? $"{v / 3600:00}:{v / 60 % 60:00}:{v % 60:00}" : "-";
}

public sealed partial class OeeAnalyticsService
{
    private sealed class SdRow
    {
        public int Ip { get; set; } public int Id { get; set; } public string Name { get; set; } public string Job { get; set; } public string Lot { get; set; }
        public DateTime S { get; set; } public DateTime E { get; set; } public int Bk { get; set; } public int Code { get; set; } public int Sub { get; set; }
        public string U { get; set; } public string Rp { get; set; } public DateTime? RpAt { get; set; }
    }

    /// <summary>rows of [from, to) (by TIME_START, like FiSMaC), machine order then time. rows = data rows written (activity log)</summary>
    public (byte[] Bytes, int Rows) StatusExport(DateTime from, DateTime to, int? group, string machine)
    {
        var dim = LoadDim();
        using var c = Conn();
        c.Open();
        var subs = new Dictionary<(int, int), string>();
        foreach (IDictionary<string, object> r in c.Query("SELECT * FROM dbo.stop_map"))
        {
            int code = Convert.ToInt32(r["CODE"]);
            for (int i = 1; i <= 100; i++)
                if (r.TryGetValue($"DESC_SUB{i}", out var v) && v is string sv && !string.IsNullOrWhiteSpace(sv)) subs[(code, i)] = OeeMath.FixThai(sv.Trim());
        }
        var ops = c.Query<(string Code, string Name)>("SELECT LTRIM(RTRIM(CODE)), [DESC] FROM dbo.op_map WHERE CODE IS NOT NULL")
            .GroupBy(x => x.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => OeeMath.FixThai(g.Last().Name)?.Trim(), StringComparer.OrdinalIgnoreCase);
        var rows = c.Query<SdRow>(@"
            SELECT PDT_IP Ip, PDT_ID Id, PDT_NAME Name, LTRIM(RTRIM(ISNULL(JOB_ORDER, ''))) Job, LTRIM(RTRIM(ISNULL(LOT_NUMBER, ''))) Lot,
                   TIME_START S, TIME_END E, ISNULL(TIME_BK, 0) Bk, STOP_CODE Code, ISNULL(STOP_SUB_CODE, 0) Sub,
                   LTRIM(RTRIM(ISNULL(STOP_USER, ''))) U, LTRIM(RTRIM(ISNULL(RP_NAME, ''))) Rp, START_TIME_RP RpAt
            FROM dbo.status_data WITH (NOLOCK)
            WHERE TIME_START >= @from AND TIME_START < @to AND TIME_END IS NOT NULL
            ORDER BY PDT_IP, PDT_ID, TIME_START, INDEX_NO", new { from, to }, commandTimeout: 120)
            .Where(r => dim.ByKey.TryGetValue(MKey(r.Ip, r.Id), out var m) && (group == null || m.Group == group) && (machine == null || m.Key == machine))
            .ToList();

        using var wb = new ClosedXML.Excel.XLWorkbook();
        var ws = wb.AddWorksheet("STATUS DATA");
        string[] head = { "No.", "Date/Time", "IP|ID", "Machine/Line Name", "Job Order", "Lot Number", "Start Time", "End Time", "Break Time", "Total Time",
                          "Main Detail", "Sub Detail", "User Code", "User Detail", "Technical : Code", "Technical : Name", "Start Repair", "Repair Time", "Waiting Time" };
        for (int i = 0; i < head.Length; i++) ws.Cell(1, i + 1).Value = head[i];
        var hr = ws.Range(1, 1, 1, head.Length);
        hr.Style.Font.Bold = true; hr.Style.Font.FontColor = ClosedXML.Excel.XLColor.White; hr.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#3b3f8f");
        static string Safe(string s) => string.IsNullOrEmpty(s) ? s : "=+-@\t\r".Contains(s[0]) && s != "-" ? "'" + s : s;   // no formula injection
        int n = 0;
        foreach (var r in rows)
        {
            int row = n + 2;
            var m = dim.ByKey[MKey(r.Ip, r.Id)];
            bool tech = !string.IsNullOrEmpty(r.Rp) && r.Rp != "-";
            var t = OeeStatusRules.Times(r.S, r.E, r.Code, r.Bk, r.RpAt, tech);
            string sub = subs.GetValueOrDefault((r.Code, r.Sub)) ?? "-";
            object[] v =
            {
                n + 1, r.E, $"{r.Ip}|{r.Id}", m.Name, r.Job, r.Lot, r.S, r.E, OeeStatusRules.Hms(t.BreakSec), OeeStatusRules.Hms(t.TotalSec),
                dim.Stops.GetValueOrDefault(r.Code).Name ?? $"CODE {r.Code}", sub, r.U, string.IsNullOrEmpty(r.U) ? "*" : ops.GetValueOrDefault(r.U) ?? r.U,
                tech ? r.Rp : "-", tech ? ops.GetValueOrDefault(r.Rp) ?? "-" : "-", tech && r.RpAt is { } ra ? ra : "-", OeeStatusRules.Hms(t.RepairSec), OeeStatusRules.Hms(t.WaitSec)
            };
            for (int i = 0; i < v.Length; i++)
            {
                var cell = ws.Cell(row, i + 1);
                if (v[i] is DateTime dt) { cell.Value = dt; cell.Style.DateFormat.Format = "dd/mm/yyyy hh:mm:ss"; }
                else if (v[i] is int iv) cell.Value = iv;
                else cell.SetValue(Safe(v[i] as string ?? ""));
            }
            if (r.Code != 0 && dim.Stops.GetValueOrDefault(r.Code).Color is { } col && col.StartsWith('#'))
                ws.Cell(row, 11).Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml(col);
            n++;
        }
        ws.SheetView.FreezeRows(1);
        ws.RangeUsed()?.SetAutoFilter();
        ws.Columns().AdjustToContents(1, Math.Min(n + 1, 300));
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), n);
    }
}
