using CHR.Nexus.Api.Web;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// 🏭 KANBAN › สะสมยอด from STORE-FG (script 129, นนท์ 2026-12-04)
//   every OUT scan at STORE-FG (the StorePC live stock, ScanService.UpdateStockOut) adds its qty to EVERY Kanban whose PART A = the scanned part's PART A
//   rows go to Kanban.Scans (Source 'SCAN' + ScanTransactionID) so the total / AUTO receive work exactly like a manual ADD
//   runs after the scan transaction committed, on a background task: a Kanban problem never fails or slows a scan (errors -> Bug Log)
//   STORE-FG scans cannot be cancelled / edited in CHR-Nexus (ScanAdjustService blocks StorePC stocks) -> no reverse path needed
public static class KanbanAccumService
{
    private static bool _ready;
    /// <summary>script 129 ran (Kanban.Scans.ScanTransactionID + Kanban.AccClears)</summary>
    public static bool Ready => _ready || (_ready = Check());

    private static bool Check()
    {
        try
        {
            using var c = new SqlConnection(GlobalConfig.ConnStr);
            return c.ExecuteScalar<int>("SELECT CASE WHEN OBJECT_ID(N'Kanban.AccClears', N'U') IS NOT NULL AND COL_LENGTH(N'Kanban.Scans', N'ScanTransactionID') IS NOT NULL THEN 1 ELSE 0 END") == 1;
        }
        catch { return false; }
    }

    /// <summary>matching rule: same PART A (trim, any case) · blank / "-" never matches</summary>
    public static bool SamePartA(string kanbanPartA, string scannedPartA)
    {
        string a = kanbanPartA?.Trim();
        return !string.IsNullOrEmpty(a) && a != "-" && string.Equals(a, scannedPartA?.Trim(), StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>hook: call after a committed OUT scan at STORE-FG · returns at once</summary>
    public static void OnFgOut(int txId)
    {
        if (txId > 0) Task.Run(() => Add(txId));
    }

    /// <summary>adds scan #txId to every matching Kanban (once per Kanban) · returns the Kanban codes that got it</summary>
    public static List<string> Add(int txId)
    {
        var done = new List<string>();
        try
        {
            if (!Ready) return done;
            using var c = new SqlConnection(GlobalConfig.ConnStr);
            var t = c.QueryFirstOrDefault<(string PartA, decimal Qty, string UserId)>(
                @"SELECT p.PartA, t.Quantity, t.UserID FROM Nexus.ScanTransactions t JOIN Nexus.Parts p ON p.PartID = t.PartID
                  WHERE t.TransactionID = @txId AND t.TransactionType = 'OUT' AND ISNULL(t.IsCancelled, 0) = 0", new { txId });
            int qty = (int)Math.Round(t.Qty, MidpointRounding.AwayFromZero);
            if (t.PartA == null || qty < 1) return done;
            var hits = c.Query<(int Id, string Code, string PartA)>("SELECT KanbanID, KanbanCode, PartA FROM Kanban.Kanbans").Where(k => SamePartA(k.PartA, t.PartA)).ToList();
            var svc = new KanbanService();
            foreach (var k in hits)
            {
                int got = svc.AddScan(k.Id, qty, $"SCAN #{txId}", t.UserId, txId);
                if (got < 0) continue;   // this scan was already added to this Kanban
                done.Add(k.Code);
                LogService.WriteLog(t.UserId, "KANBAN_SCAN_AUTO", $"Kanban: {k.Code} | +{qty} | STORE-FG OUT #{txId}" + (got > 0 ? $" | Auto received {got}" : ""), k.Code);
            }
            if (done.Count > 0) LiveBus.Publish("kanban");
        }
        catch (Exception ex)
        {
            BugLog.Write("KANBAN", "ERROR", $"สะสมยอด KANBAN จากสแกน STORE-FG #{txId} ไม่สำเร็จ: {ex.Message}", ex.ToString());
        }
        return done;
    }
}
