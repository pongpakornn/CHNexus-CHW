using CHR.Nexus.Api.Web;
using CHR.Nexus.Api.Web.Scanner;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 🔔 กระดิ่งแจ้งเตือนมุมขวาบน: รวมเรื่องที่ต้องจัดการจากข้อมูลจริง ตามสิทธิ์ของผู้ใช้
//   MIN    = สินค้าต่ำกว่า MIN แยกคลัง (นับแบบเดียวกับการ์ด MIN ของ Dashboard)  - เห็นเฉพาะคลังที่มีสิทธิ์ดู
//   PR     = PR สถานะ Waiting (รออนุมัติ)                                      - สิทธิ์ PR: VIEW
//   DEDUCT = NOT DEDUCTED รอดำเนินการ (ปุ่ม NOT DEDUCTED ของ Multi-Scanner)       - สิทธิ์ Multi-Scanner: VIEW
[Route("api/notifications")]
public sealed class NotificationsController : AppController
{
    private static string TopicText(string topic) => topic switch
    {
        "PROBLEM" => "รายงานปัญหาการใช้งานระบบ",
        "UPDATE" => "แจ้งอัพเดทระบบ",
        "PERMISSION" => "ขอสิทธิ์การใช้งานระบบ",
        _ => topic
    };

    [HttpGet]
    public IActionResult Get()
    {
        if (Me == null) return Deny();
        var items = new List<object>();

        if (Me.CanViewStore || Me.CanViewDashboard)
        {
            var low = LiveCache.Get("stock-summaries", TimeSpan.FromSeconds(15), new DashboardService().GetStockSummaries)
                .Where(s => Me.CanViewStock(s.Stock) && s.MinCount > 0)
                .OrderByDescending(s => s.MinCount).ToList();
            if (low.Count > 0)
                items.Add(new
                {
                    key = "MIN", tone = "danger", title = "สินค้าต่ำกว่า MIN", count = low.Sum(s => s.MinCount),
                    detail = $"{low.Count} คลัง",
                    rows = low.Select(s => new { label = s.Stock.Code, sub = s.Stock.Name, count = s.MinCount, href = Me.CanViewStore ? $"/cims/store?stk={s.Stock.StkId}&f=UNDER_MIN" : "/cims/dashboard" })
                });
        }

        // 📋 MIN REPORT: สินค้าค้างที่ค่า MIN ครบตามวันที่ตั้ง และยังไม่มีใครรายงาน (คลังที่เปิด MIN REPORT ∩ คลังที่ดูได้)
        if (Me.CanViewStore && global::Nexus.Helpers.DbSchema.HasMinReport)
        {
            var mr = new MinReportService();
            var set = mr.GetSettings();
            if (set.Enabled && set.Stocks.Count > 0)
            {
                var stocks = new StockService().GetStocks().Where(s => set.Stocks.Contains(s.StkId) && Me.CanViewStock(s)).ToList();
                var pend = stocks.Count == 0 ? new List<MinWatchRow>() : mr.Pending(stocks.Select(s => s.StkId), set.StuckDays);
                if (pend.Count > 0)
                    items.Add(new
                    {
                        key = "MINREPORT", tone = "danger", title = "MIN REPORT รอรายงาน", count = pend.Count,
                        detail = $"ค้างที่ค่า MIN ≥ {set.StuckDays} วัน · ยังไม่ระบุสาเหตุ",
                        rows = pend.GroupBy(p => p.StockId).OrderByDescending(g => g.Count())
                                   .Select(g => new { label = g.First().StockCode, sub = $"นานสุด {g.Max(x => x.Days):0.#} วัน · กดเพื่อ REPORT", count = g.Count(), href = $"/cims/store?stk={g.Key}&mr=pending" })
                    });
            }
        }

        // ✍ MIN REPORT รอฉันลงลายเซ็น (ชั่วคราว: เซ็นแล้ว = หายไปเอง) · กดรายการ = เปิดเอกสารใบนั้นให้เซ็นทันที
        if (global::Nexus.Helpers.DbSchema.HasMinSign)
        {
            var mine = new MinReportService().Queue(Uid);
            if (mine.Count > 0)
                items.Add(new
                {
                    key = "MINSIGN", tone = "warning", title = "MIN REPORT รอลงลายเซ็น", count = mine.Count,
                    detail = "กดรายการ = เปิดเอกสาร แล้วกดช่องของคุณ",
                    rows = mine.Take(10).Select(r => new
                    {
                        label = $"{r.StockCode} · {(string.IsNullOrWhiteSpace(r.Title) ? r.PartName : r.Title)}",
                        sub = $"ช่อง {MinReportService.SlotName(r.NextSlot ?? 0)} · จาก {r.ReporterName ?? r.ReportedBy}",
                        count = 1, href = $"#minsign:{r.ReportId}"
                    })
                });
        }

        // NPI: SPTT tasks waiting for my approval (decided = disappears) + results of my own SENDs (last 3 days) · href opens the sign modal
        if (global::Nexus.Helpers.DbSchema.HasNpi && (Me.CanViewNpi || Me.CanApproveNpi || Me.CanAdminNpi))
        {
            var npi = new NpiService();
            if (Me.CanApproveNpi || Me.CanAdminNpi)
            {
                var q = npi.ReviewQueue(new NpiActor(Uid, Me.CanEditNpi, Me.CanApproveNpi, Me.CanAdminNpi, Me.CanDeleteNpi));
                if (q.Count > 0)
                    items.Add(new
                    {
                        key = "NPISIGN", tone = "warning", title = "NPI รออนุมัติ", count = q.Count,
                        detail = "กดรายการ = เปิดไฟล์แนบ แล้วอนุมัติ / ไม่อนุมัติ",
                        rows = q.Take(10).Select(r => new
                        {
                            label = $"{r.ProjectName} · SPTT#{r.Task.Stage} · {r.Task.TaskTitle}",
                            sub = $"REV {r.Task.RevisionNo} · จาก {r.SubmittedByName}",
                            count = 1, href = $"#npisign:{r.Task.TaskID}"
                        })
                    });
            }
            var done = npi.SignResults(Uid, 3);
            if (done.Count > 0)
                items.Add(new
                {
                    key = "NPIDONE", tone = "info", title = "NPI ผลการอนุมัติ", count = done.Count,
                    detail = "งานที่คุณส่งตรวจ ได้รับผลใน 3 วันล่าสุด",
                    rows = done.Take(10).Select(r => new
                    {
                        label = $"{(r.Action == "ACCEPT" ? "✔ อนุมัติแล้ว" : "✖ ไม่อนุมัติ")} · {r.ProjectName} · {r.TaskTitle}",
                        sub = $"{r.ByName} · {r.At:dd/MM HH:mm}" + (string.IsNullOrWhiteSpace(r.Remark) ? "" : " · " + r.Remark),
                        count = 1, href = $"#npisign:{r.TaskID}"
                    })
                });
        }

        // WORK ORDER FOLLOW: sheets waiting for my signature (signed = disappears)
        if (global::Nexus.Helpers.DbSchema.HasPcWof && Me.CanViewPcWof)
        {
            var wof = new WorkOrderFollowService().Queue(Uid);
            if (wof.Count > 0)
                items.Add(new
                {
                    key = "WOFSIGN", tone = "warning", title = "WORK ORDER FOLLOW รอลงลายเซ็น", count = wof.Count,
                    detail = "กดรายการ = เปิดเอกสาร แล้วลงลายเซ็น",
                    rows = wof.Take(10).Select(r => new
                    {
                        label = $"{r.CustomerName} · {r.WorkOrderNo}" + (r.Seq > 1 ? $" (W/O #{r.Seq})" : ""), sub = $"ขั้นที่ {r.StepNo} {r.Title} · {r.MonthStart:yyyy-MM} · จาก {r.SentBy}",
                        count = 1, href = $"#wofsign:{r.PlanId}:{r.MonthStart:yyyy-MM}" + (r.Seq > 1 ? $":{r.Seq}" : "")
                    })
                });
        }

        if (Me.CanViewPR)
        {
            var waiting = LiveCache.Get("pr-list", TimeSpan.FromSeconds(15), () => new PRService().GetPRList("", null)).Where(p => string.Equals(p.Status, "Waiting", StringComparison.OrdinalIgnoreCase)).ToList();
            if (waiting.Count > 0)
                items.Add(new
                {
                    key = "PR", tone = "warning", title = "PR รออนุมัติ", count = waiting.Count,
                    detail = $"ล่าสุด {waiting.Max(p => p.PRDate):dd/MM/yyyy HH:mm}",
                    rows = waiting.OrderByDescending(p => p.PRDate).Take(5)
                                  .Select(p => new { label = p.PRNumber, sub = p.PartName, count = p.QTY, href = "/cims/pr" })
                });
        }

        if (Me.CanViewScannerMenu)
        {
            int n = new DeductMissService().Count(new ScannerScope(Me, null).DeductStockIds);
            if (n > 0)
                items.Add(new
                {
                    key = "DEDUCT", tone = "info", title = "NOT DEDUCTED รอดำเนินการ", count = n,
                    detail = "ป้ายที่ยังตัดสต็อกไม่ได้",
                    rows = new[] { new { label = "เปิด Multi-Scanner", sub = "ปุ่ม NOT DEDUCTED", count = n, href = "/cims/scanner" } }
                });
        }

        // ⚙️ OEE (alert recipients = Admin + chosen positions with the OEE right): machines in BREAK DOWN / unplanned STOP >= 30 min, SYNC stale, latest release (ShowDays) · from OeeAlertService's last snapshot, no query
        if (Me.UserLevel == 1 || Me.IsMasterAdmin || (Me.CanViewOee && OeeAlertRecipients.IsRecipient(Me.UserId)))
        {
            var a = OeeAlertService.LatestAt > DateTime.Now.AddMinutes(-3) ? OeeAlertService.Latest : null;
            var rows = OeeAlertRules.Detect(a, OeeAlertService.Warm).Select(e => new { label = e.Name, sub = e.Line, count = 1, href = $"/oee/machine?m={Uri.EscapeDataString(e.MachineKey)}" }).ToList();
            if (OeeSyncService.LastOkUtc is { } ok && OeeAlertRules.IsStale((int)(DateTime.UtcNow - ok).TotalSeconds))
                rows.Insert(0, new { label = "OEE SYNC ค้าง", sub = $"ข้อมูลล่าสุด {DateTime.SpecifyKind(ok, DateTimeKind.Utc).ToLocalTime():HH:mm}", count = 1, href = "/oee/dashboard" });
            int alerts = rows.Count;   // the release row is news, not work: never in the badge
            bool alert = alerts > 0;
            if (DateTime.Now < OeeRelease.Date.AddDays(OeeRelease.ShowDays))
                rows.Add(new { label = $"🆕 OEE อัพเดท {OeeRelease.Version}", sub = OeeRelease.Lines[0], count = 0, href = "/oee/dashboard" });
            if (rows.Count > 0)
                items.Add(new
                {
                    key = "OEE", tone = alert ? "danger" : "accent", title = alert ? "OEE แจ้งเตือนเครื่องจักร" : "OEE อัพเดทใหม่", count = alerts,
                    detail = alert ? "BREAK DOWN · หยุดนาน ≥ 30 นาที · SYNC" : "กดเพื่อเปิด OEE DASHBOARD",
                    rows = rows.Take(10)
                });
        }

        // 💬 แชทแจ้ง Admin: Admin = เรื่องที่ผู้ใช้ส่งมายังไม่ได้อ่าน · ผู้ใช้ = Admin ตอบแล้วยังไม่ได้อ่าน
        if (global::Nexus.Helpers.DbSchema.HasSupport)
        {
            bool admin = Me.IsMasterAdmin || Me.CanSetPermissions;
            var unread = new SupportService().Threads(Me.UserId, admin)
                .Where(t => SupportService.Unread(t, admin && t.UserId != Me.UserId)).ToList();
            if (unread.Count > 0)
                items.Add(new
                {
                    key = "SUPPORT", tone = "accent", title = admin ? "ข้อความแจ้ง Admin ใหม่" : "Admin ตอบกลับแล้ว", count = unread.Count,
                    detail = "แชทแจ้ง Admin",
                    rows = unread.Take(5).Select(t => new { label = admin ? t.UserName : TopicText(t.Topic), sub = t.LastBody.Length > 40 ? t.LastBody[..40] + "…" : t.LastBody, count = 1, href = $"#support:{t.ThreadId}" })
                });
        }

        // 💬 แชทระหว่างผู้ใช้: ข้อความที่ส่งถึงฉันแล้วยังไม่ได้อ่าน
        if (global::Nexus.Helpers.DbSchema.HasChat)
        {
            var convs = new ChatService().Conversations(Me.UserId).Where(c => c.Unread > 0).ToList();
            if (convs.Count > 0)
                items.Add(new
                {
                    key = "CHAT", tone = "info", title = "ข้อความแชทใหม่", count = convs.Sum(c => c.Unread),
                    detail = $"{convs.Count} คน",
                    rows = convs.Take(5).Select(c => new { label = c.Name, sub = c.Last.Length > 40 ? c.Last[..40] + "…" : c.Last, count = c.Unread, href = $"#chat:{c.UserId}" })
                });
        }

        return Ok(new { total = items.Count, items, time = DateTime.Now.ToString("HH:mm:ss", System.Globalization.CultureInfo.InvariantCulture) });
    }
}
