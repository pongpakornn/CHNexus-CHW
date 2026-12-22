using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

// P uses OUR cycle time (นนท์ 2026-12-18: FiSMaC CT per W/O is often wrong -> P > 100 %):
//   MASTER DATA › PRODUCTION PLAN › MACHINE PRODUCTS (ProductionPlan.MachineParts, read-only) of the PP machine (OeePpMap, same as PP ACTUAL) + part.
//   part = FiSMaC part no = Nexus.Parts.PartNumber (or PartA code) of PART B; PART A only when no PART B row matches.
//   no active row for that month / CT <= 0 / pcs per stroke <= 0 -> FiSMaC CT + GRAVITY as before (ctSrc "FIS").
public static class OeeStdCt
{
    /// <summary>Untouched = CT still the column default 3 s and the row was never edited (UpdatedAt = CreatedAt)</summary>
    public sealed record Row(string Dept, string Code, double Ct, double PcsPerStroke, DateTime? From, DateTime? To, string[] PartB, string[] PartA,
        bool Untouched = false, int MachineId = 0, int ItemId = 0);
    /// <summary>Fraction = PCS/STROKE in the master is not a whole number (Cav is then rounded half away from zero, min 1) · ItemId = the row behind it</summary>
    public sealed record Std(double Ct, int Cav, bool Untouched = false, bool Fraction = false, int ItemId = 0);
    public sealed record PpRef(string Dept, string Code, int Id);

    /// <summary>Rows: OEE machine key + part -> rows (Weak = matched by PART A only) · Pp: OEE machine key -> Production Plan machine</summary>
    public sealed class Idx
    {
        public readonly Dictionary<string, List<(Row Row, bool Weak)>> Rows = new(StringComparer.OrdinalIgnoreCase);
        public readonly Dictionary<string, PpRef> Pp = new(StringComparer.OrdinalIgnoreCase);
        /// <summary>FiSMaC part no (= PartNumber, or a code) -> the Nexus part code the Machine Products form searches by (null = ambiguous)</summary>
        public Dictionary<string, string> Parts = new(StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>code of a Nexus.Parts row as the Machine Products form takes it: PartA (PART A), else PartB, else PartCode</summary>
    public static string CodeOf(string partA, string partB, string partCode) => Norm(partA) != null ? partA.Trim() : Norm(partB) != null ? partB.Trim() : Norm(partCode) != null ? partCode.Trim() : null;

    /// <summary>pure: part no / code -> one code (a part no shared by parts with different codes maps to null = ambiguous)</summary>
    public static Dictionary<string, string> PartIndex(IEnumerable<(string PartNumber, string PartA, string PartB, string PartCode)> parts)
    {
        var all = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        foreach (var x in parts)
        {
            if (CodeOf(x.PartA, x.PartB, x.PartCode) is not { } code) continue;
            foreach (var k in new[] { x.PartNumber, x.PartA, x.PartB, x.PartCode }.Select(Norm).Where(k => k != null).Distinct())
                (all.TryGetValue(k, out var set) ? set : all[k] = new(StringComparer.OrdinalIgnoreCase)).Add(code);
        }
        return all.ToDictionary(e => e.Key, e => e.Value.Count == 1 ? e.Value.First() : null, StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>Nexus part code for a FiSMaC part no · null = not found / ambiguous (the page then searches the raw part no)</summary>
    public static string PartCode(Idx idx, string partNo) => idx != null && Norm(partNo) is { } p ? idx.Parts.GetValueOrDefault(p) : null;

    /// <summary>pure, unit tested · ppMachines = every active PP machine (so a machine without product rows still maps)</summary>
    public static Idx Index(IEnumerable<(string Key, string Name)> machines, IReadOnlyCollection<Row> rows, IReadOnlyCollection<PpRef> ppMachines = null)
    {
        var refs = (ppMachines ?? Array.Empty<PpRef>()).Concat(rows.Select(r => new PpRef(r.Dept, r.Code, r.MachineId)))
            .GroupBy(p => (p.Dept, p.Code)).Select(g => g.OrderByDescending(p => p.Id).First()).ToList();
        var pp = refs.Select(p => new OeePpMap.Pp(p.Dept, p.Code)).ToList();
        var idx = new Idx();
        foreach (var (key, name) in machines)
        {
            if (OeePpMap.Match(name, pp) is not { } hit) continue;
            idx.Pp[key] = refs.First(p => p.Dept == hit.Dept && p.Code == hit.Code);
            foreach (var r in rows.Where(r => r.Dept == hit.Dept && r.Code == hit.Code))
                foreach (var (parts, weak) in new[] { (r.PartB, false), (r.PartA, true) })
                    foreach (var p in parts.Select(Norm).Where(p => p != null).Distinct())
                    {
                        var k = key + "|" + p;
                        if (!idx.Rows.TryGetValue(k, out var l)) idx.Rows[k] = l = new();
                        l.Add((r, weak));
                    }
        }
        return idx;
    }

    private static int Ym(DateTime d) => d.Year * 12 + d.Month;   // month compare that does not need FromMonth / ToMonth stored as the 1st

    public static int Cav(double pcsPerStroke) => Math.Max(1, (int)Math.Round(pcsPerStroke, MidpointRounding.AwayFromZero));

    /// <summary>our CT (sec / stroke) + pieces per stroke for a machine + part in the month of `at`; null = use FiSMaC</summary>
    public static Std Pick(Idx idx, string machineKey, string partNo, DateTime at)
    {
        if (idx == null || Norm(partNo) is not { } p || !idx.Rows.TryGetValue(machineKey + "|" + p, out var l)) return null;
        int m = Ym(at);
        var ok = l.Where(x => x.Row.Ct > 0 && x.Row.PcsPerStroke > 0 && (x.Row.From == null || Ym(x.Row.From.Value) <= m) && (x.Row.To == null || Ym(x.Row.To.Value) >= m)).ToList();
        if (ok.Any(x => !x.Weak)) ok = ok.Where(x => !x.Weak).ToList();
        // several rows (one PART B under many PART A) normally agree; else the most common CT wins (untouched only when every winning row is)
        return ok.GroupBy(x => (x.Row.Ct, x.Row.PcsPerStroke))
            .OrderByDescending(g => g.Count()).ThenBy(g => g.Key.Ct)
            .Select(g => new Std(g.Key.Ct, Cav(g.Key.PcsPerStroke), g.All(x => x.Row.Untouched), g.Key.PcsPerStroke != Math.Floor(g.Key.PcsPerStroke), g.Min(x => x.Row.ItemId)))
            .FirstOrDefault();
    }

    public static string Norm(string s) => string.IsNullOrWhiteSpace(s) || s.Trim() == "-" ? null : s.Trim().ToUpperInvariant();
}

public sealed partial class OeeAnalyticsService
{
    /// <summary>Src "NEXUS" = Machine Products, "FIS" = FiSMaC · Pp = Production Plan machine (null = not mapped) · Std = master row behind it (null when FIS)</summary>
    internal sealed record CtPick(double? Ct, int? Cav, string Src, OeeStdCt.PpRef Pp = null, OeeStdCt.Std Std = null);

    private static readonly string[] StdTopics = { "pp", "master" };
    private sealed class StdState { public DateTime At; public long Ver; public OeeStdCt.Idx Idx; }
    private static StdState _std;
    private static int _stdBusy;

    /// <summary>Machine Products index, refreshed every 60 s or right after a PRODUCTION PLAN / MASTER save · stale-while-revalidate:
    /// the live request gets the current index at once and the reload runs in the background (only the very first call waits)</summary>
    private static OeeStdCt.Idx StdIndex(Dim d)
    {
        var s = Volatile.Read(ref _std);
        if (s != null && (DateTime.Now - s.At).TotalSeconds < 60 && CHR.Nexus.Api.Web.LiveBus.ChangedSince(s.Ver, StdTopics).Count == 0) return s.Idx;
        if (s == null) { lock (StdTopics) { if (Volatile.Read(ref _std) is { } x) return x.Idx; LoadStd(d, null); } return Volatile.Read(ref _std).Idx; }
        if (Interlocked.CompareExchange(ref _stdBusy, 1, 0) == 0)
            Task.Run(() => { try { LoadStd(d, s.Idx); } finally { Volatile.Write(ref _stdBusy, 0); } });
        return s.Idx;
    }

    /// <summary>Nexus DB down = keep the last index (none yet = empty -> FiSMaC CT everywhere), retried after 60 s</summary>
    private static void LoadStd(Dim d, OeeStdCt.Idx old)
    {
        long ver = CHR.Nexus.Api.Web.LiveBus.Version;
        var idx = old ?? new();
        try
        {
            if (DbSchema.HasProductionPlan)
            {
                string range = DbSchema.HasPpMachineRange ? "x.FromMonth, x.ToMonth," : "CAST(NULL AS date) FromMonth, CAST(NULL AS date) ToMonth,";
                using var c = new SqlConnection(new SqlConnectionStringBuilder(GlobalConfig.ConnStr) { ConnectTimeout = 5 }.ConnectionString);
                var rows = c.Query<(string Dept, string Code, decimal Ct, decimal Col, DateTime? From, DateTime? To, string BNo, string BCode, string ANo, string ACode, int Untouched, int MachineId, int ItemId)>($@"
                    SELECT m.Dept, m.MachineCode, x.CycleTime, x.PcsPerStroke, {range}
                           LTRIM(RTRIM(b.PartNumber)), LTRIM(RTRIM(b.PartA)), LTRIM(RTRIM(a.PartNumber)), LTRIM(RTRIM(a.PartA)),
                           CASE WHEN x.CycleTime = 3 AND x.UpdatedAt <= x.CreatedAt THEN 1 ELSE 0 END, x.MachineID, x.ItemID
                    FROM ProductionPlan.MachineParts x
                    JOIN ProductionPlan.Machines m ON m.MachineID = x.MachineID AND m.IsActive = 1
                    JOIN Nexus.Parts a ON a.PartID = x.PartAID
                    LEFT JOIN Nexus.Parts b ON b.PartID = x.PartBID
                    WHERE x.IsActive = 1 AND m.Dept IN ('PRESS1', 'PRESS2')", commandTimeout: 15)
                    .Select(r => new OeeStdCt.Row(r.Dept, r.Code, (double)r.Ct, (double)r.Col, r.From, r.To,
                        r.BNo == null && r.BCode == null ? new[] { r.ANo, r.ACode } : new[] { r.BNo, r.BCode }, new[] { r.ANo, r.ACode }, r.Untouched == 1, r.MachineId, r.ItemId))
                    .ToList();
                var pp = c.Query<(string Dept, string Code, int Id)>("SELECT Dept, MachineCode, MachineID FROM ProductionPlan.Machines WHERE IsActive = 1 AND Dept IN ('PRESS1', 'PRESS2')", commandTimeout: 15)
                    .Select(x => new OeeStdCt.PpRef(x.Dept, x.Code, x.Id)).ToList();
                idx = OeeStdCt.Index(d.Machines.Select(m => (m.Key, m.Name)), rows, pp);
                idx.Parts = OeeStdCt.PartIndex(c.Query<(string, string, string, string)>(
                    "SELECT LTRIM(RTRIM(PartNumber)), LTRIM(RTRIM(PartA)), LTRIM(RTRIM(PartB)), LTRIM(RTRIM(PartCode)) FROM Nexus.Parts WHERE IsActive = 1", commandTimeout: 15));
            }
        }
        catch { /* keep the last index */ }
        Volatile.Write(ref _std, new StdState { At = DateTime.Now, Ver = ver, Idx = idx });
    }

    /// <summary>CT per stroke + pieces per stroke behind P / ideal time / REMAIN: Machine Products first, else FiSMaC (CtOf / CavOf)</summary>
    private static CtPick StdCt(OeeStdCt.Idx idx, Dim d, string job, string machine, DateTime at, string partNo = null)
    {
        partNo ??= string.IsNullOrEmpty(job) ? null : d.Jobs.GetValueOrDefault(job)?.PartNo;
        var pp = idx?.Pp.GetValueOrDefault(machine);
        return OeeStdCt.Pick(idx, machine, partNo, at) is { } s ? new(s.Ct, s.Cav, "NEXUS", pp, s) : new(CtOf(d, job, machine), CavOf(d, job, machine), "FIS", pp);
    }

    /// <summary>same for the running job of the FiSMaC live feed: FIS fallback = the feed's own CT / cavity (Ct null = pieces without CT)</summary>
    private static CtPick FeedCt(OeeStdCt.Idx idx, Dim d, FeedMachine fm, string machine, DateTime at)
    {
        var partNo = fm.PartNo ?? (string.IsNullOrEmpty(fm.Job) ? null : d.Jobs.GetValueOrDefault(fm.Job)?.PartNo);
        var pp = idx?.Pp.GetValueOrDefault(machine);
        return OeeStdCt.Pick(idx, machine, partNo, at) is { } s ? new(s.Ct, s.Cav, "NEXUS", pp, s) : new(fm.PlanCt, Math.Max(1, fm.Cavity), "FIS", pp);
    }
}
