using System.Globalization;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using Dapper;

namespace Nexus.Services;

// OEE machine name -> PRODUCTION PLAN machine (Dept, Code). Pure, no DB (unit tested).
//   PRESS 1 / PRESS 2 only: "Zone X" = same zone code · "Prg 200-19" / "Transfer 250-02" / "Prg 80-08" = the one PP code holding that size-number
//   · otherwise the same words in any order ("Assy NBT" = "NBT Assy"). No single match = not mapped (left out of the ACTUAL sheet, listed in MAP).
// shortcut: name rules only, add a mapping table (OEE key -> PP MachineID) when pipe / assy / robot machines must be included
public static class OeePpMap
{
    public sealed record Pp(string Dept, string Code);

    public static Pp Match(string oeeName, IReadOnlyCollection<Pp> pp)
    {
        var n = Regex.Replace((oeeName ?? "").ToUpperInvariant(), @"\s+", " ").Trim();
        string dept = n.StartsWith("PRESS 1 ") ? "PRESS1" : n.StartsWith("PRESS 2 ") ? "PRESS2" : null;
        if (dept == null) return null;
        string rest = n[8..];
        var cand = pp.Where(p => p.Dept.Equals(dept, StringComparison.OrdinalIgnoreCase)).ToList();
        static Pp One(IEnumerable<Pp> xs) { var l = xs.Take(2).ToList(); return l.Count == 1 ? l[0] : null; }

        var zone = Regex.Match(rest, @"^ZONE ([A-Z]\d?)$");
        if (zone.Success) return One(cand.Where(p => p.Code.Trim().Equals("ZONE " + zone.Groups[1].Value, StringComparison.OrdinalIgnoreCase)));
        var num = Regex.Match(rest, @"(?<!\d)\d{2,3}-\d{2}(?!\d)");
        if (num.Success) return One(cand.Where(p => Regex.IsMatch(p.Code, $@"(?<!\d){Regex.Escape(num.Value)}(?!\d)")));
        var tok = Words(rest);
        return One(cand.Where(p => Words(p.Code).SetEquals(tok)));
    }

    private static HashSet<string> Words(string s) => Regex.Split(s.ToUpperInvariant(), @"[^A-Z0-9-]+").Where(t => t != "").ToHashSet();
}

public sealed partial class OeeAnalyticsService
{
    private static readonly string[] PpItems = { "WORKING HOUR", "STROKE", "MAN" };

    // OEE -> file ready for PRODUCTION PLAN › CAPACITY › IMPORT ACTUAL (same sheet / columns as PpImportController.ActualTemplate)
    //   WORKING HOUR = loading time (known time - PLAN DOWNTIME / BREAK / POWER OFF) · STROKE = pcs ÷ pcs per stroke (GRAVITY of the W/O; TRANSFER machine = pcs)
    //   MAN = operators who logged in on the machine that production day (op_data) · days not finished yet (before 08:00 next day) stay blank
    public (byte[] Bytes, int Mapped, int Cells) PpActual(DateTime month, List<PpMachine> pp, HashSet<int> workdays, DateTime now)
    {
        var inv = CultureInfo.InvariantCulture;
        var m1 = new DateTime(month.Year, month.Month, 1);
        int nd = DateTime.DaysInMonth(m1.Year, m1.Month);
        var lastDone = OeeMath.ProdDay(now).AddDays(-1);                 // last production day that has ended
        var last = new[] { m1.AddDays(nd - 1), lastDone }.Min();
        if (last < m1) throw new InvalidOperationException($"เดือน {m1:MMM yyyy} ยังไม่มีวันผลิตที่จบแล้ว (วันผลิต = 08:00 ถึง 08:00 วันถัดไป)");

        var dim = LoadDim();
        var (from, to) = DayWindow(m1, last);
        var w = LoadWin(dim, from, to);
        Dictionary<string, int> cav;
        Dictionary<(string M, DateTime D), int> ops;
        using (var c = Conn())
        {
            cav = c.Query<(string Job, int Cav)>(@"SELECT JobOrder, MAX(PcsPerStroke) FROM OEE.ShiftOeeAllData
                     WHERE ProductionDate >= @a AND ProductionDate <= @b AND JobOrder IS NOT NULL AND PcsPerStroke > 0 GROUP BY JobOrder", new { a = m1.AddDays(-7), b = last })
                   .ToDictionary(x => x.Job, x => x.Cav, StringComparer.OrdinalIgnoreCase);
            ops = c.Query<(int Ip, int Id, DateTime D, int N)>(@"SELECT ProductionIP, ProductionID, ProductionDate, COUNT(DISTINCT StopUser) FROM OEE.OpData
                     WHERE ProductionDate >= @a AND ProductionDate <= @b AND StopUser IS NOT NULL AND LTRIM(StopUser) <> '' GROUP BY ProductionIP, ProductionID, ProductionDate", new { a = m1, b = last })
                   .ToDictionary(x => (MKey(x.Ip, x.Id), x.D.Date), x => x.N);
        }

        var ppKeys = pp.Select(p => new OeePpMap.Pp(p.Dept, p.Code)).ToList();
        var map = dim.Machines.OrderBy(m => m.Group).ThenBy(m => m.Id)
            .Select(m => (oee: m, pp: OeePpMap.Match(m.Name, ppKeys) is { } hit ? pp.First(p => p.Dept == hit.Dept && p.Code == hit.Code) : null)).ToList();

        // (machine, day) -> totals over its W/Os
        var days = w.Facts.Where(f => w.ActiveDays.Contains((f.Key.M, f.Key.Day)))
            .GroupBy(f => (f.Key.M, f.Key.Day))
            .ToDictionary(g => g.Key, g =>
            {
                var a = Acc.Sum(g.Select(x => x.Value));
                double strokes = g.Sum(x => x.Value.Pcs / (double)Math.Max(1, string.IsNullOrEmpty(x.Key.Job) ? 1 : cav.GetValueOrDefault(x.Key.Job, 1)));
                var main = g.OrderByDescending(x => x.Value.Pcs).First().Key.Job;
                return (a, strokes, main);
            });

        using var wb = new XLWorkbook();
        string mk = m1.ToString("yyyy-MM", inv);
        var heads = new List<string> { "NO", "DEPT", "MONTH", "MACHINE", "ITEM" };
        for (int i = 1; i <= nd; i++) heads.Add($"{i}\n{new DateTime(m1.Year, m1.Month, i).ToString("ddd", inv).ToUpperInvariant()}");
        var widths = new List<double> { 6, 11, 10, 24, 15 };
        widths.AddRange(Enumerable.Repeat(7.5, nd));
        var ws = wb.AddWorksheet("ACTUAL");
        ImportTemplateService.Header(ws, heads.ToArray(), widths.ToArray());
        int r = 2, cells = 0;
        var mapped = map.Where(x => x.pp != null).OrderBy(x => x.pp.Dept).ThenBy(x => x.pp.Sort).ToList();
        foreach (var (oee, mc) in mapped)
            for (int k = 0; k < 3; k++)
            {
                ws.Cell(r, 1).Value = r - 1;
                ws.Cell(r, 2).Value = mc.Dept;
                ws.Cell(r, 3).Value = mk;
                ws.Cell(r, 4).Value = mc.Code;
                ws.Cell(r, 5).Value = PpItems[k];
                for (int day = 1; day <= nd; day++)
                {
                    var d = m1.AddDays(day - 1);
                    if (d > last) break;
                    double? v = null;
                    if (days.TryGetValue((oee.Key, d), out var x))
                        v = k == 0 ? (x.a.Planned > 0 ? Math.Round(x.a.Planned / 3600.0, 2) : null)   // no status rows that day: blank keeps the hand-entered hours
                          : k == 1 ? Math.Round(mc.ByPcs ? x.a.Pcs : x.strokes, 0) : null;
                    if (k == 2 && ops.TryGetValue((oee.Key, d), out var n)) v = n;
                    if (v != null) { ws.Cell(r, 5 + day).Value = v.Value; cells++; }
                }
                r++;
            }
        int lastRow = Math.Max(2, r - 1);
        ImportTemplateService.Body(ws, lastRow, heads.Count);
        ws.Range(2, 3, lastRow, 3).Style.NumberFormat.Format = "@";
        ws.Range(2, 4, lastRow, 5).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Left;
        var input = ws.Range(2, 6, lastRow, 5 + nd);
        input.Style.NumberFormat.Format = "#,##0.##";
        input.Style.Fill.BackgroundColor = XLColor.FromHtml("#FFF2CC");
        for (int day = 1; day <= nd; day++)
            if (!workdays.Contains(day))
            {
                ws.Cell(1, 5 + day).Style.Fill.BackgroundColor = XLColor.FromHtml("#7F7F7F");
                ws.Range(2, 5 + day, lastRow, 5 + day).Style.Fill.BackgroundColor = XLColor.FromHtml("#EDEDED");
            }
        for (int rr = 4; rr <= lastRow; rr += 3) ws.Range(rr, 1, rr, heads.Count).Style.Border.BottomBorder = XLBorderStyleValues.Medium;
        ws.SheetView.Freeze(1, 5);

        // OEE DETAIL: where every number came from (checking only, the import reads the first sheet)
        var det = wb.AddWorksheet("OEE DETAIL");
        string[] dh = { "DATE", "OEE MACHINE", "DEPT", "PP MACHINE", "PCS", "NG", "PCS / STROKE", "STROKE", "WORKING HOUR", "RUN HOUR", "ACTUAL CT (SEC/STROKE)", "STD CT (SEC) W/O หลัก", "W/O หลัก", "MAN (LOGIN)" };
        ImportTemplateService.Header(det, dh, new double[] { 12, 26, 11, 24, 10, 8, 11, 10, 11, 10, 14, 14, 18, 10 });
        int dr = 2;
        foreach (var (oee, mc) in map)
            foreach (var kv in days.Where(x => x.Key.M == oee.Key).OrderBy(x => x.Key.Day))
            {
                var (a, strokes, main) = kv.Value;
                double st = mc?.ByPcs == true ? a.Pcs : Math.Round(strokes, 0);
                det.Cell(dr, 1).Value = kv.Key.Day; det.Cell(dr, 1).Style.DateFormat.Format = "yyyy-mm-dd";
                det.Cell(dr, 2).SetValue(Safe(oee.Name));
                det.Cell(dr, 3).SetValue(mc?.Dept ?? "-");
                det.Cell(dr, 4).SetValue(mc == null ? "ไม่พบใน CAPACITY" : Safe(mc.Code));
                det.Cell(dr, 5).Value = a.Pcs;
                det.Cell(dr, 6).Value = a.Ng;
                det.Cell(dr, 7).SetValue(mc?.ByPcs == true ? "TRANSFER = PCS" : string.IsNullOrEmpty(main) ? "1" : cav.GetValueOrDefault(main, 1).ToString(inv));
                det.Cell(dr, 8).Value = st;
                det.Cell(dr, 9).Value = Math.Round(a.Planned / 3600.0, 2);
                det.Cell(dr, 10).Value = Math.Round(a.Run / 3600.0, 2);
                if (st > 0 && a.Run > 0) det.Cell(dr, 11).Value = Math.Round(a.Run / st, 1);
                if (!string.IsNullOrEmpty(main) && dim.Jobs.GetValueOrDefault(main)?.Ct is double ct) det.Cell(dr, 12).Value = Math.Round(ct, 1);
                det.Cell(dr, 13).SetValue(Safe(main ?? ""));
                if (ops.TryGetValue((oee.Key, kv.Key.Day), out var n)) det.Cell(dr, 14).Value = n;
                dr++;
            }
        if (dr > 2) ImportTemplateService.Body(det, dr - 1, dh.Length);

        var mp = wb.AddWorksheet("MAP");
        ImportTemplateService.Header(mp, new[] { "OEE MACHINE", "DEPT", "PP MACHINE (CAPACITY)", "ใน ACTUAL" }, new double[] { 30, 12, 30, 14 });
        int pr = 2;
        foreach (var (oee, mc) in map)
        {
            mp.Cell(pr, 1).SetValue(Safe(oee.Name));
            mp.Cell(pr, 2).SetValue(mc?.Dept ?? "-");
            mp.Cell(pr, 3).SetValue(mc == null ? "ไม่พบเครื่องที่ตรงกัน" : Safe(mc.Code));
            mp.Cell(pr, 4).SetValue(mc == null ? "ไม่ใส่" : "ใส่แล้ว");
            if (mc == null) mp.Range(pr, 1, pr, 4).Style.Font.FontColor = XLColor.FromHtml("#B91C1C");
            pr++;
        }
        ImportTemplateService.Body(mp, pr - 1, 4);

        ImportTemplateService.Guide(wb, $"{(global::Nexus.Core.Edition.AppName)} - OEE › PRODUCTION PLAN › CAPACITY (IMPORT M/C ACTUAL จาก OEE) • {m1.ToString("MMMM yyyy", inv).ToUpperInvariant()}", new[]
        {
            ("ใช้ยังไง", "ไฟล์นี้อยู่ในรูปแบบเดียวกับ ACTUAL TEMPLATE → หน้า PRODUCTION PLAN › CAPACITY กด IMPORT ACTUAL แล้วเลือกไฟล์นี้ได้เลย (ดูพรีวิว ยอดเดิม → ยอดใหม่ ก่อนกดยืนยัน)"),
            ("WORKING HOUR", "ชั่วโมงที่เครื่องมีงานจริงจาก OEE = เวลาทั้งหมด - PLAN DOWNTIME / BREAK TIME / POWER OFF · ทศนิยม 2 ตำแหน่ง · วันที่ OEE ไม่มีข้อมูลเวลา = เว้นว่าง (คงยอดเดิม) · ถ้าอยากใช้ชั่วโมงตามกะเดิม (7.75 / 10.75) ให้ลบแถว WORKING HOUR ก่อน IMPORT"),
            ("STROKE", "ยอดชิ้นจาก OEE ÷ ชิ้นต่อ Stroke ของ W/O (GRAVITY) · เครื่อง TRANSFER (STROKE = PCS) ใช้ยอดชิ้นตรงๆ"),
            ("MAN", "จำนวนพนักงานที่ Login เครื่องใน OEE ของวันนั้น (ไม่มีคน Login = เว้นว่าง)"),
            ("วันผลิต", "08:00 ถึง 08:00 วันถัดไป · วันที่ยังไม่จบวัน (รวมวันนี้) เว้นว่าง · วันที่เครื่องไม่เดินเว้นว่าง"),
            ("ช่องว่างตอน IMPORT", "มียอดในระบบอยู่แล้ว = คงยอดเดิม · ยังไม่มียอด = ระบบใส่ 0 ให้ (เฉพาะวันทำงานที่ถึงแล้ว)"),
            ("MAP", "เครื่อง OEE ที่จับคู่กับเครื่องใน CAPACITY ได้ · เครื่องที่ไม่พบไม่ได้ใส่ในชีท ACTUAL"),
            ("OEE DETAIL", "ที่มาของทุกตัวเลข (PCS, NG, ชิ้น/Stroke, RUN HOUR, CT จริง, CT มาตรฐาน) ไว้ตรวจก่อน IMPORT"),
        });
        wb.Worksheet(1).SetTabActive();
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), mapped.Count, cells);
    }

    private static string Safe(string s) => s.Length > 0 && "=+-@\t\r".Contains(s[0]) ? "'" + s : s;   // no formula injection from names
}
