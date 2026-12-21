using System.Collections.Concurrent;
using System.Globalization;
using System.Text;
using Dapper;
using Microsoft.Data.SqlClient;

namespace Nexus.Services;

// OEE - Real Time (PLAN-oee-realtime.md slice 2) - read-only analytics over CHR-Nexus OEE.* (ConnectionStrings:Main, script 186), SELECT only.
//   OUR efficiency, never FiSMaC's AVA / PFM / QUA / OEE columns (they are not even read):
//     A = RUN sec / planned sec (known time - PLAN DOWNTIME 15 - BREAK TIME 17 - POWER OFF 18) · P = pcs x CT / pcs per stroke / RUN (cap 1.5, ctWarn when > 1)
//     Q = (pcs - NG) / pcs · OEE = A x P x Q · group / plant = sums of seconds and pieces, never an average of %.
//   time = status_data rows clipped to the window; live views (current shift) also count the OPEN state after the last TIME_END up to now (OpenSegment)
//   pcs  = hourly counts: actual_hr_data (1 row / machine / shift, mutable at the source) overridden by sys_sci ACT_n (latest values, slot end = ACTT_n)
//   CT + pcs per stroke = MACHINE PRODUCTS of CHR-Nexus first (OeeAnalyticsService.StdCt.cs, ctSrc NEXUS); the FiSMaC chain below only when it has no row (ctSrc FIS)
//   job of an hour = JOB_ORDER of the status row that covers most of that hour; CT = jb_data.CT / 100 -> shift_oee_all_data.CYCLE_TIME -> last CT of the machine
//   CT is per STROKE and belongs to job + machine (one W/O runs on several presses at different CT); pcs per stroke = GRAVITY (FiSMaC PFM divides by it too) of the job -> of the part -> from FiSMaC's hourly plan
//   status_data has only PK INDEX_NO and rows arrive in time order: a window = 2 index seeks for the INDEX_NO bounds (2-day margin) then a range read
//     (34 logical reads vs 20k for a TIME_START scan, measured 2026-12-13). An index on (TIME_START) would make the margin unnecessary - not created.
public static class OeeMath
{
    static OeeMath() => Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);

    public const double PerfCap = 1.5;

    /// <summary>ideal seconds of ONE piece: stroke CT / pieces per stroke (0 / unknown = 1)</summary>
    public static double PieceCt(double ct, int cavity) => ct / Math.Max(1, cavity);

    /// <summary>pieces per stroke seen in FiSMaC's hour plans (full hour = 3600 / CT x pieces per stroke): 2400 at CT 3 -> 2.
    /// The most frequent answer wins (tie = larger): partial hours read low, and FiSMaC sometimes writes several hours' plan into one slot</summary>
    public static int CavityFromPlan(IEnumerable<int> hourPlans, double ct) =>
        hourPlans.Where(p => p > 0).Select(p => Math.Clamp((int)Math.Round(p * ct / 3600), 1, 10)).GroupBy(x => x).OrderByDescending(g => g.Count()).ThenByDescending(g => g.Key).FirstOrDefault()?.Key ?? 1;

    /// <summary>FiSMaC break schedule (bk_data: minutes after midnight, same every day) laid over [from, to): real periods, clipped, in time order</summary>
    public static List<(DateTime S, DateTime E)> Breaks(IEnumerable<(int S, int E)> mins, DateTime from, DateTime to)
    {
        var list = new List<(DateTime S, DateTime E)>();
        foreach (var (a, b) in mins.Where(x => x.S >= 0 && x.E > x.S && x.E <= 1440))   // bk_data also holds junk rows (e.g. 3857-12313)
            for (var day = from.Date; day < to; day = day.AddDays(1))
            {
                DateTime s = day.AddMinutes(a), e = day.AddMinutes(b);
                if (s < from) s = from; if (e > to) e = to;
                if (e > s) list.Add((s, e));
            }
        return list.OrderBy(x => x.S).ToList();
    }
    public static bool IsExcluded(int code) => code is 15 or 17 or 18;

    public sealed record Kpi(double? A, double? P, double? Q, double? Oee, bool CtWarn);

    /// <summary>idealSec null = no cycle time known for the pieces -> P / OEE unknown. All values are fractions (0.85 = 85 %).</summary>
    /// <summary>perfRunSec = RUN seconds the pieces cover (live: up to the latest real pcs timestamp), default runSec</summary>
    public static Kpi Calc(long runSec, long plannedSec, double? idealSec, long pcs, long ng, long? perfRunSec = null)
    {
        long pr = perfRunSec ?? runSec;
        double? a = plannedSec > 0 ? Math.Min(1.0, (double)runSec / plannedSec) : null;
        double? p = pr <= 0 ? null : pcs == 0 ? 0 : idealSec is { } i ? Math.Min(i / pr, PerfCap) : null;
        double? q = pcs > 0 ? Math.Max(0, (double)(pcs - ng) / pcs) : null;
        double? oee = a is null ? null : a == 0 ? 0 : p is null ? null : a * p * (q ?? 1);
        return new(R(a), R(p), R(q), R(oee), pr > 0 && idealSec > pr);
    }

    /// <summary>the state still open after the last completed status row (FiSMaC writes a row only when the state ends):
    /// [max(lastEnd, from), now) coded RUN -> 0, STOP -> WhyCode (the stop, or 16 NO INPUT after a RUN row) · IDLE / outside the window / no code -> null</summary>
    public static (DateTime S, DateTime E, int Code)? OpenSegment(string state, DateTime? lastEnd, int? lastCode, DateTime from, DateTime to, DateTime now)
    {
        if (state == "IDLE" || now <= from || now >= to) return null;
        var s = lastEnd is { } le && le > from ? le : from;
        int? code = state == "RUN" ? 0 : WhyCode(state, lastCode);
        return code is { } c && now > s ? (s, now, c) : null;
    }

    /// <summary>mirror guess after a stop row closed (FiSMaC writes the RUN row only when it ENDS): still RUN unless the latest whole hour after that stop counted 0 pieces.
    /// No whole hour finished yet (or its count not synced) = unknown = RUN</summary>
    /// written = when FiSMaC last wrote this machine's hourly counts (slots after it exist with Act 0 but are not counted yet)
    public static bool StillRunning(DateTime stopEnd, DateTime now, IEnumerable<(DateTime Start, int Act)> hours, DateTime? written)
    {
        var done = hours.Where(h => h.Start >= stopEnd && h.Start.AddHours(1) <= now && written is { } wr && h.Start.AddHours(1) <= wr).OrderBy(h => h.Start).ToList();
        return done.Count == 0 || done[^1].Act > 0;
    }

    /// <summary>RUN seconds of rows inside [from, until) · until null = no pieces reported yet -> 0</summary>
    public static long RunUntil(IEnumerable<(DateTime S, DateTime E, int Code)> rows, DateTime from, DateTime? until) =>
        until is { } u ? rows.Where(r => r.Code == 0).Sum(r => Overlap(r.S, r.E, from, u)) : 0;

    private static double? R(double? v) => v is { } x ? Math.Round(x, 4) : null;

    /// <summary>seconds of [s, e) that fall inside [from, to)</summary>
    public static long Overlap(DateTime s, DateTime e, DateTime from, DateTime to)
    {
        var a = s > from ? s : from; var b = e < to ? e : to;
        return b > a ? (long)(b - a).TotalSeconds : 0;
    }

    /// <summary>DAY (1) 08:00-20:00 · NIGHT (2) 20:00-08:00 next day, PDT_DATE = start day</summary>
    public static (DateTime From, DateTime To) ShiftWindow(DateTime date, int shift) =>
        shift == 2 ? (date.Date.AddHours(20), date.Date.AddHours(32)) : (date.Date.AddHours(8), date.Date.AddHours(20));

    public static (DateTime Date, int Shift) ShiftOf(DateTime t) => t.Hour >= 20 ? (t.Date, 2) : t.Hour >= 8 ? (t.Date, 1) : (t.Date.AddDays(-1), 2);

    /// <summary>production day: 08:00 .. 08:00 next day (night shift belongs to the day it started) · dayStart = other start hour (OeeShiftSet)</summary>
    public static DateTime ProdDay(DateTime t, int dayStart = 8) => t.AddHours(-dayStart).Date;

    /// <summary>VB colour int (BGR) -> #RRGGBB</summary>
    public static string BgrHex(int bgr) => $"#{bgr & 0xFF:X2}{(bgr >> 8) & 0xFF:X2}{(bgr >> 16) & 0xFF:X2}";

    /// <summary>TIS-620 bytes stored as latin1 -> Thai; text that is already Unicode passes through</summary>
    public static string FixThai(string s)
    {
        if (string.IsNullOrEmpty(s)) return s;
        s = s.Trim();
        return s.All(c => c <= 0xFF) && s.Any(c => c >= 0xA1) ? Encoding.GetEncoding(874).GetString(Encoding.Latin1.GetBytes(s)) : s;
    }

    /// <summary>improve ranking: OEE-weighted lost hours = planned x (1 - OEE) -> big machines with bad OEE first</summary>
    public static double LostHours(long plannedSec, double? oee) => Math.Round(plannedSec * (1 - (oee ?? 0)) / 3600.0, 2);

    /// <summary>NG share as a fraction 0..1 like A / P / Q (FiSMaC can log more NG than counted pieces -> clamp 1)</summary>
    public static double NgFrac(long pcs, long ng) => pcs > 0 ? Math.Round(Math.Min(1.0, (double)ng / pcs), 4) : 0;

    /// <summary>ngFrac = 0..1, shown as percent</summary>
    public static string Reason(string lossName, long lossSec, double ngFrac) =>
        (lossSec > 0 ? $"เสียเวลา {lossName} {lossSec / 3600.0:0.0} ชม." : "ไม่มีเวลาสูญเสีย") + $" · NG {ngFrac * 100:0.0}%";

    /// <summary>why a machine is not producing: RUN -> null · last completed row a stop -> that stop code ·
    /// last completed row RUN (the current stop is not recorded by FiSMaC yet) -> 16 NO INPUT · nothing known -> null</summary>
    public static int? WhyCode(string state, int? lastCode) => state == "RUN" || lastCode is null ? null : lastCode == 0 ? 16 : lastCode;

    /// <summary>two hourly counts for the same machine x hour (actual_hr_data T13 = next shift's T1): keep the larger values, never the last one read</summary>
    public static (int Plan, int Act) MergeSlot((int Plan, int Act)? old, int plan, int act) =>
        old is { } o ? (Math.Max(o.Plan, plan), Math.Max(o.Act, act)) : (plan, act);
}

public sealed partial class OeeAnalyticsService
{
    public static readonly IReadOnlyDictionary<int, string> Groups = new Dictionary<int, string> { [1] = "PRESS 1", [2] = "PRESS 2 / PIPE", [3] = "ASSY" };
    public const int MaxDays = 93, MaxDrill = 500;

    private readonly string _cs;
    public OeeAnalyticsService(string cs) => _cs = cs;
    private SqlConnection Conn() => new(_cs);
    private static string Iso(DateTime? d) => d?.ToString("yyyy-MM-dd'T'HH:mm:ss", CultureInfo.InvariantCulture);
    private static string Day(DateTime d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    // every open OEE screen reloads on the "oee" signal: one build per key per TTL, single flight per kind (same pattern as MfgDashboardService)
    // shortcut: per-process dictionary (one API instance under pm2), upgrade to IMemoryCache if the API is scaled out
    internal static readonly ConcurrentDictionary<string, (DateTime At, object V)> Cache = new();
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> Gates = new();

    private static T Cached<T>(string kind, string key, double ttlSec, Func<T> build) where T : class
    {
        key = kind + "|" + key;
        bool Fresh(out T v) { v = null; if (Cache.TryGetValue(key, out var h) && (DateTime.Now - h.At).TotalSeconds < ttlSec) v = (T)h.V; return v != null; }
        if (Fresh(out var v)) return v;
        var gate = Gates.GetOrAdd(kind, _ => new SemaphoreSlim(1, 1));
        gate.Wait();
        try
        {
            if (Fresh(out v)) return v;
            v = build();
            Cache[key] = (DateTime.Now, v);
            if (Cache.Count > 60)   // a 93-day window holds ~100k rows: keep few, drop the oldest (never the hot live / dim entries)
                foreach (var k in Cache.Where(e => e.Key != key && !e.Key.StartsWith("dim|") && !e.Key.StartsWith("live|")).OrderBy(e => e.Value.At).Take(Cache.Count - 50).Select(e => e.Key).ToList())
                    Cache.TryRemove(k, out _);
            return v;
        }
        finally { gate.Release(); }
    }

    // ---------- reference data (60 s) ----------
    public sealed record Mach(string Key, int Ip, int Id, string Name, int Group);
    internal sealed record JobInfo(string Order, string PartNo, string PartName, double? Ct, int? Target, int? Actual, int? Ng, DateTime? Start, DateTime? End);
    internal sealed record Cur(JobInfo Job, string Op, DateTime At);

    internal sealed class Dim
    {
        public List<Mach> Machines;
        public Dictionary<string, Mach> ByKey;
        public Dictionary<int, (string Name, string Color)> Stops;
        public Dictionary<string, string> NgNames, Parts;
        public Dictionary<string, JobInfo> Jobs;
        public Dictionary<string, Cur> Current;     // latest hourly snapshot per machine (shift_oee_all_data), last 2 days only
        public Dictionary<string, double> LastCt;   // machine -> last known CT (sec)
        public Dictionary<string, double> JobCt;    // JobKey -> CT of the job on THAT machine (sec per stroke)
        public Dictionary<string, int> Cav;         // JobKey, part|machine or part -> pieces per stroke (GRAVITY); FiSMaC writes no hourly row at all for some jobs
        public Dictionary<string, List<(int S, int E)>> Breaks;   // machine -> break schedule from bk_data (minutes after midnight)
    }

    private sealed class JbRow { public string Ord { get; set; } public int Ip { get; set; } public int Id { get; set; } public string Part { get; set; } public DateTime? S { get; set; } public DateTime? E { get; set; } public int? Target { get; set; } public int? Actual { get; set; } public int? Ng { get; set; } public int? Ct { get; set; } }
    private sealed class SnapRow { public int Ip { get; set; } public int Id { get; set; } public DateTime At { get; set; } public string Ord { get; set; } public string Part { get; set; } public string PName { get; set; } public int? Ct { get; set; } public int? Target { get; set; } public int? Actual { get; set; } public int? Ng { get; set; } public DateTime? Start { get; set; } public string Op { get; set; } }

    private static string MKey(int ip, int id) => $"{ip}-{id}";

    private Dim LoadDim() => Cached("dim", "", 60, () =>
    {
        using var c = Conn();
        var d = new Dim();
        d.Machines = c.Query<(int Ix, int No, string Name)>(
            "SELECT IndexNo, SciNo, ProductionName FROM OEE.SysSci WHERE IsEnabled = 1 AND LTRIM(RTRIM(ISNULL(ProductionName, ''))) NOT IN ('', '-', '\"-\"') ORDER BY IndexNo")
            .Select(r => (ip: (r.Ix - 1) / 12 + 1, r))
            .Where(x => Groups.ContainsKey(x.ip))
            .Select(x => new Mach(MKey(x.ip, x.r.No), x.ip, x.r.No, OeeMath.FixThai(x.r.Name), x.ip)).ToList();
        d.ByKey = d.Machines.ToDictionary(m => m.Key);
        d.Breaks = c.Query<(int Ip, int Id, int S, int E)>("SELECT ProductionIP, ProductionID, BreakStart, BreakEnd FROM OEE.BkData WHERE BreakOn = 1 AND BreakEnd > BreakStart")
            .GroupBy(r => MKey(r.Ip, r.Id)).ToDictionary(g => g.Key, g => g.Select(r => (r.S, r.E)).ToList());
        d.Stops = c.Query<(int Code, string Name, int Color)>("SELECT Code, DescFull, ISNULL(ColorOn, 0) FROM OEE.StopMap")
            .ToDictionary(r => r.Code, r => (OeeMath.FixThai(r.Name)?.ToUpperInvariant(), OeeMath.BgrHex(r.Color)));
        d.NgNames = c.Query<(string Code, string Name)>("SELECT LTRIM(RTRIM(Code)), Description FROM OEE.NgMap WHERE Code IS NOT NULL")
            .GroupBy(r => r.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => OeeMath.FixThai(g.Last().Name), StringComparer.OrdinalIgnoreCase);
        d.Parts = c.Query<(string Code, string Name)>("SELECT LTRIM(RTRIM(Code)), Description FROM OEE.PartMap WHERE Code IS NOT NULL")
            .GroupBy(r => r.Code, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => OeeMath.FixThai(g.Last().Name), StringComparer.OrdinalIgnoreCase);

        // closed jobs (~6k rows, whole table): one job can have several rows -> min start, max end, sums
        d.Jobs = new(StringComparer.OrdinalIgnoreCase);
        d.LastCt = new();
        d.JobCt = new(StringComparer.OrdinalIgnoreCase);
        d.Cav = new(StringComparer.OrdinalIgnoreCase);
        foreach (var r in c.Query<JbRow>(
            "SELECT LTRIM(RTRIM(JobOrder)) Ord, ProductionIP Ip, ProductionID Id, LTRIM(RTRIM(PartNo)) Part, StartTime S, EndTime E, Target, Actual, Ng, CycleTime Ct FROM OEE.JbData ORDER BY IndexNo"))
        {
            double? ct = r.Ct > 0 ? r.Ct / 100.0 : null;   // jb_data.CT is 1/100 s (1000 = 10 s, matches shift_oee_all_data.CYCLE_TIME)
            if (ct != null) d.LastCt[MKey(r.Ip, r.Id)] = ct.Value;
            if (string.IsNullOrEmpty(r.Ord)) continue;
            if (ct != null) d.JobCt[JobKey(r.Ord, MKey(r.Ip, r.Id))] = ct.Value;
            d.Jobs[r.Ord] = d.Jobs.TryGetValue(r.Ord, out var o)
                ? o with { Ct = ct ?? o.Ct, Target = r.Target ?? o.Target, Actual = (o.Actual ?? 0) + (r.Actual ?? 0), Ng = (o.Ng ?? 0) + (r.Ng ?? 0), End = r.E > o.End || o.End == null ? r.E : o.End }
                : new JobInfo(r.Ord, r.Part, PartName(d, r.Part, null), ct, r.Target, r.Actual, r.Ng, r.S, r.E);
        }

        // per job + machine: pieces per stroke, and CT while the job is not closed on this machine yet (~3k rows, 50 ms)
        foreach (var r in c.Query<(string Ord, int Ip, int Id, int Cav, int Ct, string Part)>(@"
            SELECT LTRIM(RTRIM(a.JobOrder)), a.ProductionIP, a.ProductionID, a.PcsPerStroke, ISNULL(a.CycleTime, 0), LTRIM(RTRIM(a.PartNo))
            FROM OEE.ShiftOeeAllData a JOIN (SELECT MAX(IndexNo) ix FROM OEE.ShiftOeeAllData WHERE JobOrder > '' AND PcsPerStroke > 0
                 GROUP BY JobOrder, ProductionIP, ProductionID) x ON x.ix = a.IndexNo ORDER BY a.IndexNo"))
        {
            var k = JobKey(r.Ord, MKey(r.Ip, r.Id));
            d.Cav[k] = r.Cav;
            if (!string.IsNullOrEmpty(r.Part)) d.Cav[PartKey(r.Part, MKey(r.Ip, r.Id))] = d.Cav[PartKey(r.Part, "")] = r.Cav;   // newest wins
            if (r.Ct > 0) d.JobCt.TryAdd(k, r.Ct);
        }

        // current job per machine = latest hourly snapshot (seek on the last 3000 rows ~ 5 days)
        d.Current = new();
        var since = DateTime.Now.AddDays(-2);
        foreach (var r in c.Query<SnapRow>(@"
            SELECT ProductionIP Ip, ProductionID Id, StartTime [At], LTRIM(RTRIM(JobOrder)) Ord, LTRIM(RTRIM(PartNo)) Part, PartName PName, CycleTime Ct,
                   JobTarget Target, JobActual Actual, JobNg Ng, JobStartTime Start, Operator Op
            FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY ProductionIP, ProductionID ORDER BY IndexNo DESC) rn
                  FROM OEE.ShiftOeeAllData WHERE IndexNo > (SELECT MAX(IndexNo) FROM OEE.ShiftOeeAllData) - 3000) x
            WHERE rn = 1"))
        {
            if (string.IsNullOrEmpty(r.Ord) || r.At < since) continue;
            double? ct = r.Ct > 0 ? r.Ct : d.Jobs.GetValueOrDefault(r.Ord)?.Ct;
            var job = new JobInfo(r.Ord, r.Part, PartName(d, r.Part, r.PName), ct, r.Target, r.Actual, r.Ng, r.Start, null);
            d.Current[MKey(r.Ip, r.Id)] = new Cur(job, string.IsNullOrWhiteSpace(r.Op) ? null : OeeMath.FixThai(r.Op), r.At);
            if (!d.Jobs.ContainsKey(r.Ord)) d.Jobs[r.Ord] = job;
            if (ct != null) d.LastCt.TryAdd(MKey(r.Ip, r.Id), ct.Value);
        }
        return d;
    });

    // PART_NAME '*<partNo>' = no name in FiSMaC -> part_map
    private static string PartName(Dim d, string partNo, string name)
    {
        name = OeeMath.FixThai(name);
        if (!string.IsNullOrEmpty(name) && !name.StartsWith('*')) return name;
        return string.IsNullOrEmpty(partNo) ? null : d.Parts.GetValueOrDefault(partNo);
    }

    private static string JobKey(string job, string machine) => job + "|" + machine;
    private static string PartKey(string part, string machine) => "part:" + part + "|" + machine;
    // null = FiSMaC never stored it for this job or part
    private static int? CavOf(Dim d, string job, string machine)
    {
        if (string.IsNullOrEmpty(job)) return null;
        if (d.Cav.TryGetValue(JobKey(job, machine), out var v)) return v;
        var part = d.Jobs.GetValueOrDefault(job)?.PartNo;
        return !string.IsNullOrEmpty(part) && (d.Cav.TryGetValue(PartKey(part, machine), out v) || d.Cav.TryGetValue(PartKey(part, ""), out v)) ? v : null;
    }
    // seconds per stroke (as FiSMaC shows it) · for P use PieceCt
    private static double? CtOf(Dim d, string job, string machine) =>
        (string.IsNullOrEmpty(job) ? null : d.JobCt.TryGetValue(JobKey(job, machine), out var own) ? own : d.Jobs.GetValueOrDefault(job)?.Ct) ?? (d.LastCt.TryGetValue(machine, out var ct) ? ct : null);

    // ---------- window data ----------
    internal sealed class St { public int Ip { get; set; } public int Id { get; set; } public DateTime S { get; set; } public DateTime E { get; set; } public int Code { get; set; } public string Job { get; set; } public string U { get; set; } }
    internal sealed class NgRow { public int Ip { get; set; } public int Id { get; set; } public DateTime T { get; set; } public string Job { get; set; } public string Code { get; set; } public int Qty { get; set; } public string M => MKey(Ip, Id); }
    internal sealed record FKey(string M, DateTime Day, string Job);

    internal sealed class Acc
    {
        public readonly Dictionary<int, long> Sec = new();
        public long Pcs, Ng, PcsNoCt;
        public double Ideal;
        public long Late;   // RUN seconds whose pieces FiSMaC has not reported yet (pieces land at hour end) -> left out of P, see BuildFacts
        public long Run => Sec.GetValueOrDefault(0);
        public long Total => Sec.Values.Sum();
        public long Planned => Total - Sec.Where(k => OeeMath.IsExcluded(k.Key)).Sum(k => k.Value);
        public long Loss => Planned - Run;
        // pieces without a known CT: assume the same speed as the pieces with one
        public double? IdealSec => Pcs == 0 ? 0 : Pcs == PcsNoCt ? null : Ideal * Pcs / (Pcs - PcsNoCt);
        public bool Active => Pcs > 0 || Run > 0;
        public static Acc Sum(IEnumerable<Acc> xs)
        {
            var a = new Acc();
            foreach (var x in xs)
            {
                foreach (var (k, v) in x.Sec) a.Sec[k] = a.Sec.GetValueOrDefault(k) + v;
                a.Pcs += x.Pcs; a.Ng += x.Ng; a.PcsNoCt += x.PcsNoCt; a.Ideal += x.Ideal; a.Late += x.Late;
            }
            return a;
        }
    }

    internal sealed class Win
    {
        public DateTime From, To;
        public DateTime Now = DateTime.Now;   // when it was loaded
        public Dictionary<string, List<int>> HourPlans;   // job + machine -> hour plans of the whole window (slices use the same ones)
        public int DayStart = 8;   // hour the production day starts (OeeShiftSet.DayStart)
        public readonly ConcurrentDictionary<(OeeShiftSet, string), Win> Slices = new();   // Slice() results, live as long as this window
        public Dictionary<string, List<St>> States = new();
        public Dictionary<(string M, DateTime Start), (int Plan, int Act, string Job)> Slots = new();
        public List<NgRow> Ng;
        public Dictionary<FKey, Acc> Facts = new();
        public HashSet<(string, DateTime)> ActiveDays = new();   // (machine, production day) that ran or made pieces
        public Dictionary<string, DateTime> PcsAt = new();        // machine -> latest real pcs timestamp in the window (hour end FIS last wrote)
    }

    private static readonly string HrValues = string.Join(",", Enumerable.Range(1, 13).Select(k => $"({k},T{k},TP{k})"));
    private static readonly string SciValues = string.Join(",", Enumerable.Range(1, 24).Select(n => $"({n},Act{n},ActTime{n},Plan{n})"));

    private Win LoadWin(Dim dim, DateTime from, DateTime to, int dayStart = 8) => Cached("win", $"{from:yyyyMMddHH}|{to:yyyyMMddHH}|{dayStart}", to <= DateTime.Now ? 60 : 1, () => BuildWin(dim, from, to, dayStart));

    // uncached: the background W/O totals use it directly so they never hold the "win" gate the 1 s live screens wait on
    private Win BuildWin(Dim dim, DateTime from, DateTime to, int dayStart = 8)
    {
        using var c = Conn();
        var w = new Win { From = from, To = to, DayStart = dayStart };
        var p = new { from, to, f2 = from.AddDays(-2), t2 = to.AddDays(2), d0 = from.AddHours(-20).Date, d1 = to.Date };
        foreach (var r in c.Query<St>(@"
            DECLARE @lo int = ISNULL((SELECT TOP 1 IndexNo FROM OEE.StatusData WHERE StartTime < @f2 ORDER BY IndexNo DESC), 0);
            DECLARE @hi int = ISNULL((SELECT TOP 1 IndexNo FROM OEE.StatusData WHERE IndexNo > @lo AND StartTime > @t2 ORDER BY IndexNo), 2147483647);
            SELECT ProductionIP Ip, ProductionID Id, StartTime S, ISNULL(EndTime, StartTime) E, StopCode Code, LTRIM(RTRIM(ISNULL(JobOrder, ''))) Job, StopUser U
            FROM OEE.StatusData WHERE IndexNo > @lo AND IndexNo < @hi AND StartTime < @to AND EndTime > @from
            ORDER BY ProductionIP, ProductionID, StartTime", p, commandTimeout: 60))
        {
            var k = MKey(r.Ip, r.Id);
            if (!dim.ByKey.ContainsKey(k)) continue;
            (w.States.TryGetValue(k, out var l) ? l : w.States[k] = new()).Add(r);
        }

        // hourly pieces: actual_hr_data (latest row per machine x shift; T13 of a shift = T1 of the next -> MAX of both), then sys_sci live slots
        var hrSynced = new Dictionary<(string, DateTime), DateTime?>();
        foreach (var r in c.Query<(int Ip, int Id, DateTime D, int Sh, DateTime? Synced, DateTime? E, int K, int? A, int? P)>($@"
            SELECT h.ProductionIP, h.ProductionID, h.ProductionDate, h.ProductionShift, h.SyncedAt, h.EndTime, v.K, v.A, v.P
            FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY ProductionIP, ProductionID, ProductionDate, ProductionShift ORDER BY IndexNo DESC) rn
                  FROM OEE.ActualHrData WHERE ProductionDate >= @d0 AND ProductionDate <= @d1) h
            CROSS APPLY (VALUES {HrValues}) v(K, A, P) WHERE h.rn = 1
            ORDER BY h.ProductionIP, h.ProductionID, h.ProductionDate, h.ProductionShift, v.K", p))
        {
            var start = OeeMath.ShiftWindow(r.D, r.Sh).From.AddHours(r.K - 1);
            var key = (MKey(r.Ip, r.Id), start);
            if (r.E is { } he && he > from) PcsAt(w, key.Item1, he < to ? he : to);   // TIME_END = hour end of the last write
            if (start < from || start >= to || !dim.ByKey.ContainsKey(key.Item1)) continue;
            var (plan, act) = OeeMath.MergeSlot(w.Slots.TryGetValue(key, out var o) ? (o.Plan, o.Act) : null, r.P ?? 0, r.A ?? 0);
            w.Slots[key] = (plan, act, null);
            if (r.Synced > hrSynced.GetValueOrDefault(key)) hrSynced[key] = r.Synced;
        }
        // sys_sci ACT_n = latest count of the hour ending ACTT_n: used only for the last 24 h and when it was synced after the actual_hr_data row
        var dayAgo = DateTime.Now.AddHours(-24);
        foreach (var r in c.Query<(int Ix, DateTime? Synced, int N, int? A, DateTime? T, int? P)>($@"
            SELECT s.IndexNo, s.SyncedAt, v.N, v.A, v.T, v.P FROM OEE.SysSci s CROSS APPLY (VALUES {SciValues}) v(N, A, T, P) WHERE s.IsEnabled = 1", p))
        {
            if (r.T is not { } end || end < dayAgo) continue;
            var start = end.AddHours(-1);
            var key = (MKey((r.Ix - 1) / 12 + 1, (r.Ix - 1) % 12 + 1), start);
            if (start < from || start >= to || !dim.ByKey.ContainsKey(key.Item1)) continue;
            PcsAt(w, key.Item1, end);   // ACTT_n is written at every hour end, also for 0 pieces
            if (hrSynced.TryGetValue(key, out var hs) && hs != null && (r.Synced == null || r.Synced < hs)) continue;   // actual_hr_data row is newer
            w.Slots[key] = (r.P ?? 0, r.A ?? 0, null);
        }

        w.Ng = c.Query<NgRow>(@"SELECT ProductionIP Ip, ProductionID Id, StartTime T, LTRIM(RTRIM(ISNULL(JobOrder, ''))) Job, LTRIM(RTRIM(NgCode)) Code, ISNULL(NgQty, 0) Qty
            FROM OEE.NgData WHERE StartTime >= @from AND StartTime < @to", p).Where(n => dim.ByKey.ContainsKey(n.M)).ToList();

        BuildFacts(dim, w);
        return w;
    }

    private static void PcsAt(Win w, string m, DateTime t) { if (!w.PcsAt.TryGetValue(m, out var o) || t > o) w.PcsAt[m] = t; }

    private static Acc Fact(Win w, string m, DateTime day, string job)
    {
        var k = new FKey(m, day, job ?? "");
        return w.Facts.TryGetValue(k, out var a) ? a : w.Facts[k] = new Acc();
    }

    /// <summary>the window cut down to one shift ("day" | "night") of each production day. Never changes w: rows on a shift edge are copied, the rest is shared</summary>
    internal static Win Slice(Dim dim, Win w, OeeShiftSet sh, string shift) => w.Slices.GetOrAdd((sh, shift), _ =>
    {
        var r = new Win { From = w.From, To = w.To, DayStart = w.DayStart, PcsAt = w.PcsAt, Now = w.Now, HourPlans = w.HourPlans };
        foreach (var (m, rows) in w.States)
            r.States[m] = rows.SelectMany(x => sh.Clip(x.S > w.From ? x.S : w.From, x.E < w.To ? x.E : w.To, shift)
                .Select(c => c.S == x.S && c.E == x.E ? x : new St { Ip = x.Ip, Id = x.Id, S = c.S, E = c.E, Code = x.Code, Job = x.Job, U = x.U })).ToList();
        r.Slots = w.Slots.Where(x => sh.In(x.Key.Start, shift)).ToDictionary(x => x.Key, x => x.Value);
        r.Ng = w.Ng.Where(n => sh.In(n.T, shift)).ToList();
        BuildFacts(dim, r);
        return r;
    });

    internal static void BuildFacts(Dim dim, Win w)
    {
        // window still running: P covers RUN up to the machine's latest pcs timestamp, same rule as LIVE NOW (none yet -> latest of any machine) · finished production days stay whole
        bool running = w.Now < w.To;
        var today = OeeMath.ProdDay(w.Now, w.DayStart).AddHours(w.DayStart);
        var lastPcs = w.PcsAt.Count > 0 ? w.PcsAt.Values.Max() : today;
        foreach (var (m, rows) in w.States)
        {
            var until = w.PcsAt.TryGetValue(m, out var pa) ? pa : lastPcs;
            if (until < today) until = today;
            foreach (var r in rows)
            {
                // split at the day start (08:00) so each production day gets its own seconds
                var s = r.S > w.From ? r.S : w.From; var e = r.E < w.To ? r.E : w.To;
                while (s < e)
                {
                    var day = OeeMath.ProdDay(s, w.DayStart); var next = day.AddHours(w.DayStart + 24); var cut = next < e ? next : e;
                    var a = Fact(w, m, day, r.Job);
                    a.Sec[r.Code] = a.Sec.GetValueOrDefault(r.Code) + (long)(cut - s).TotalSeconds;
                    if (running && r.Code == 0) a.Late += OeeMath.Overlap(s, cut, until, w.To);
                    s = cut;
                }
            }
        }
        var slots = w.Slots.Select(x => (x.Key.M, x.Key.Start, V: x.Value with { Job = x.Value.Job ?? JobAt(w.States.GetValueOrDefault(x.Key.M), x.Key.Start, x.Key.Start.AddHours(1)) })).ToList();
        // hour plans per job + machine in this window: tell pieces per stroke when FiSMaC stored none
        var std = StdIndex(dim);
        var hourPlans = w.HourPlans ??= slots.GroupBy(x => JobKey(x.V.Job, x.M), StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.Where(x => x.V.Act > 0).Select(x => x.V.Plan).ToList(), StringComparer.OrdinalIgnoreCase);
        foreach (var (m, start, v) in slots)
        {
            var job = v.Job;
            w.Slots[(m, start)] = v;
            if (v.Act <= 0) continue;
            var a = Fact(w, m, OeeMath.ProdDay(start, w.DayStart), job);
            a.Pcs += v.Act;
            var sc = StdCt(std, dim, job, m, start);
            if (sc.Ct is { } ct) a.Ideal += v.Act * OeeMath.PieceCt(ct, sc.Cav ?? OeeMath.CavityFromPlan(hourPlans[JobKey(job, m)], ct)); else a.PcsNoCt += v.Act;
        }
        foreach (var n in w.Ng) Fact(w, n.M, OeeMath.ProdDay(n.T, w.DayStart), n.Job).Ng += n.Qty;
        foreach (var g in w.Facts.GroupBy(f => (f.Key.M, f.Key.Day)))
            if (Acc.Sum(g.Select(x => x.Value)).Active) w.ActiveDays.Add(g.Key);
    }

    // job of an hour = status row with the most overlap (rows sorted by start -> binary search the first that ends after `from`)
    private static string JobAt(List<St> rows, DateTime from, DateTime to)
    {
        if (rows == null || rows.Count == 0) return "";
        int lo = 0, hi = rows.Count;
        while (lo < hi) { int mid = (lo + hi) / 2; if (rows[mid].S.AddHours(12) <= from) lo = mid + 1; else hi = mid; }   // rows are < 12 h in practice; overlap test below is exact
        string best = ""; long bestSec = 0;
        for (int i = Math.Max(0, lo - 1); i < rows.Count && rows[i].S < to; i++)
        {
            long s = OeeMath.Overlap(rows[i].S, rows[i].E, from, to);
            if (s > bestSec && !string.IsNullOrEmpty(rows[i].Job)) { bestSec = s; best = rows[i].Job; }
        }
        return best;
    }

    /// <summary>A / P / Q / OEE of dashboard + export rows</summary>
    private static OeeMath.Kpi Calc(Acc a) => OeeMath.Calc(a.Run, a.Planned, a.IdealSec, a.Pcs, a.Ng, a.Run - a.Late);

    private static object Kpi(Acc a, long? perfRunSec = null)
    {
        var k = OeeMath.Calc(a.Run, a.Planned, a.IdealSec, a.Pcs, a.Ng, perfRunSec);
        return new { a = k.A, p = k.P, q = k.Q, oee = k.Oee, ctWarn = k.CtWarn, runSec = a.Run, plannedSec = a.Planned, totalSec = a.Total, lossSec = a.Loss, pcs = a.Pcs, ok = Math.Max(0, a.Pcs - a.Ng), ng = a.Ng };
    }

    private static double NgPct(Acc a) => OeeMath.NgFrac(a.Pcs, a.Ng);   // fraction 0..1 (name kept: it is the "ngPct" JSON field)

    // ---------- live / group / machine ----------
    private static readonly ConcurrentDictionary<string, (string Shift, long Pcs, DateTime At)> Moves = new();

    private sealed class Last { public int Ip { get; set; } public int Id { get; set; } public DateTime E { get; set; } public int Code { get; set; } public string Job { get; set; } }

    private Dictionary<string, Last> LastStates(SqlConnection c) => c.Query<Last>(@"
        SELECT ProductionIP Ip, ProductionID Id, EndTime E, StopCode Code, LTRIM(RTRIM(ISNULL(JobOrder, ''))) Job
        FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY ProductionIP, ProductionID ORDER BY EndTime DESC, IndexNo DESC) rn
              FROM OEE.StatusData WHERE IndexNo > (SELECT MAX(IndexNo) FROM OEE.StatusData) - 20000 AND EndTime IS NOT NULL) x
        WHERE rn = 1").ToDictionary(r => MKey(r.Ip, r.Id));

    private static (DateTime? At, int? Lag) Sync(SqlConnection c)
    {
        // last error-free sync tick in this process; fallback (sync not running here) = last data change written to OEE.*
        var utc = CHR.Nexus.Api.Web.OeeSyncService.LastOkUtc ?? c.ExecuteScalar<DateTime?>("SELECT MAX(LastSyncAt) FROM OEE.SyncStates");
        if (utc is not { } u) return (null, null);
        return (DateTime.SpecifyKind(u, DateTimeKind.Utc).ToLocalTime(), (int)Math.Max(0, (DateTime.UtcNow - u).TotalSeconds));
    }

    // track = true only from Live() (current shift): Group / past shifts read Moves but never write it (no flapping)
    private static void AddOpen(Acc a, St o) { if (o != null) a.Sec[o.Code] = a.Sec.GetValueOrDefault(o.Code) + (long)(o.E - o.S).TotalSeconds; }

    // Open = the running state since the last completed row (null = none) · PerfRun = RUN sec the pcs cover (null = past window, all RUN)
    private (object Item, int? Why, St Open, long? PerfRun, OeeCtJob Ct) LiveItem(Mach m, Dim dim, Win w, Dictionary<string, Last> last, DateTime now, bool timeline, bool track)
    {
        var acc = Acc.Sum(w.Facts.Where(f => f.Key.M == m.Key).Select(f => f.Value));
        var ls = last.GetValueOrDefault(m.Key);
        var stop = ls != null && dim.Stops.TryGetValue(ls.Code, out var st) ? st : default;

        // status_data holds COMPLETED states only, so lastCode / lastName / lastColor = the PREVIOUS state (frontend labels it so); since = its TIME_END.
        // current state: RUN = pieces moved in the last 2 min (counter compared between Live builds), else IDLE = nothing planned / made this shift,
        //   else RUN when the last completed row was a stop that ended inside this shift (a stop just closed -> machine runs), else STOP (a RUN row closed).
        //   data 2026-12-06..13: after a stop row 59 % RUN / 41 % another stop; after a RUN row 98.6 % a stop -> pieces moving overrides the guess
        string shiftKey = $"{w.From:yyyyMMddHH}";
        var mv = track
            ? Moves.AddOrUpdate(m.Key, _ => (shiftKey, acc.Pcs, DateTime.MinValue),
                (_, o) => o.Shift != shiftKey ? (shiftKey, acc.Pcs, DateTime.MinValue) : acc.Pcs > o.Pcs ? (shiftKey, acc.Pcs, now) : o)
            : Moves.TryGetValue(m.Key, out var seen) && seen.Shift == shiftKey ? seen : (Shift: shiftKey, Pcs: 0L, At: DateTime.MinValue);
        bool moved = (now - mv.At).TotalSeconds < 120;
        // "a stop just closed" = RUN until the source says otherwise: a long RUN writes no row, so only a whole hour without pieces ends it (OeeMath.StillRunning).
        //   was 60 min, longer only while THIS process saw the count grow -> after an API restart / nobody watching, a running machine turned STOP
        bool stopEnded = ls != null && ls.Code != 0 && ls.E >= w.From.AddHours(-12) && ls.E <= now // a stop that ended before the shift began (machine ran on into this shift) counts too
            && OeeMath.StillRunning(ls.E, now, w.Slots.Where(x => x.Key.M == m.Key).Select(x => (x.Key.Start, x.Value.Act)), w.PcsAt.TryGetValue(m.Key, out var pw) ? pw : null);
        string state = moved ? "RUN" : acc.Planned == 0 && acc.Pcs == 0 ? "IDLE" : stopEnded ? "RUN" : "STOP";
        // FiSMaC live feed (:7008, current shift only): the REAL current state / reason / since replace the guess above
        var fm = now >= w.From && now < w.To ? FeedOf(m, w.From, now) : null;
        if (fm != null)
            state = fm.Offline ? (acc.Planned == 0 && acc.Pcs == 0 && fm.ShiftActual == 0 ? "IDLE" : "STOP") : fm.Code == 0 ? "RUN" : acc.Planned == 0 && acc.Pcs == 0 && fm.ShiftActual == 0 && OeeMath.IsExcluded(fm.Code) ? "IDLE" : "STOP";

        // live seconds: the open state counts up to now (state is decided above from completed rows only, so IDLE stays IDLE)
        var rows = w.States.GetValueOrDefault(m.Key) ?? new();
        var open = fm != null ? FeedOpen(m, fm, state, ls?.E, w, now)
            : OeeMath.OpenSegment(state, ls?.E, ls?.Code, w.From, w.To, now) is { } os
            ? new St { Ip = m.Ip, Id = m.Id, S = os.S, E = os.E, Code = os.Code, Job = ls?.Job ?? "" } : null;
        if (open != null || fm != null) acc = Acc.Sum(new[] { acc });   // copies: w.States / facts are cached
        if (open != null) { rows = rows.Append(open).ToList(); AddOpen(acc, open); }
        // P stays honest: FiSMaC reports pieces only at hour end, so P = pcs x piece CT / RUN up to the latest real pcs timestamp (pcsAt),
        //   not up to now - else P would sink every second until the hour's pieces land. No pcs yet this shift -> latest pcs time of any machine, else P unknown.
        DateTime? pcsAt = w.PcsAt.TryGetValue(m.Key, out var pa) ? pa : w.PcsAt.Count > 0 ? w.PcsAt.Values.Max() : null;
        if (pcsAt > now) pcsAt = now;
        bool blank = OeeFeedParser.Blank(fm);   // FiSMaC restarted while the box was silent: its counts are empty, not 0 -> MySQL tells this shift
        var fc = fm != null ? FeedCt(StdIndex(dim), dim, fm, m.Key, now) : null;   // CT behind P of the running job (Machine Products, else FiSMaC)
        if (fm != null)
        {
            // FiSMaC counts the shift live: pieces not yet in MySQL (the running hour) join at the job's CT, P runs up to now
            long extra = fm.ShiftActual - acc.Pcs;
            if (extra > 0) { acc.Pcs += extra; if (fc.Ct is { } fct) acc.Ideal += extra * OeeMath.PieceCt(fct, fc.Cav ?? 1); else acc.PcsNoCt += extra; }
            pcsAt = blank ? pcsAt : fm.Offline ? fm.LastUp : now;
        }
        long? perfRun = now < w.To ? OeeMath.RunUntil(rows.Select(r => (r.S, r.E, r.Code)), w.From, pcsAt) : null;
        bool oldShift = blank || OeeFeedParser.OldShift(fm, w.From);   // FiSMaC still totals this line from last night (see ForShift): our own rows tell this shift's stops
        var cur = dim.Current.GetValueOrDefault(m.Key);
        string order = !string.IsNullOrEmpty(fm?.Job) ? fm.Job : !string.IsNullOrEmpty(ls?.Job) ? ls.Job : cur?.Job.Order;
        var info = cur != null && string.Equals(cur.Job.Order, order, StringComparison.OrdinalIgnoreCase) ? cur.Job : string.IsNullOrEmpty(order) ? null : dim.Jobs.GetValueOrDefault(order);
        // FiSMaC keeps the running W/O's target / actual in its own memory (read from the line boxes .154 / .155), MySQL only has them when the
        //   hourly snapshot is alive or the job is closed. No figure -> target / actual stay unknown (null) and we add "counted": pieces of that W/O
        //   we can see (hourly pcs, last 62 days) - shown apart, never as ACTUAL, because FiSMaC counts from the real job start (can be months back).
        long? ourPcs = null; DateTime? ourFirst = null;
        if (!string.IsNullOrEmpty(order) && info?.Actual == null && (fm == null || blank))
        {
            var hist = JobHist(dim, w.From);   // null while the first background build runs
            if (hist != null)
            {
                var h = hist.GetValueOrDefault(order);
                ourPcs = h.Pcs + w.Facts.Where(f => string.Equals(f.Key.Job, order, StringComparison.OrdinalIgnoreCase)).Sum(f => f.Value.Pcs);
                ourFirst = h.Pcs > 0 ? h.First : OeeMath.ProdDay(w.From);
            }
        }
        int? jobActual = blank ? info?.Actual : (int?)fm?.JobActual;
        var sc = fm == null && !string.IsNullOrEmpty(order) ? StdCt(StdIndex(dim), dim, order, m.Key, now, info?.PartNo) : null;
        object job = string.IsNullOrEmpty(order) ? null : fm != null ? new
        {
            order, partNo = fm.PartNo ?? info?.PartNo, partName = fm.PartName ?? info?.PartName, ct = fc.Ct ?? CtOf(dim, order, m.Key), cavity = fc.Cav ?? 1, ctSrc = fc.Ct != null ? fc.Src : "FIS",
            target = fm.Target > 0 ? fm.Target : info?.Target > 0 ? info.Target : null, actual = jobActual, start = Iso(fm.JobStart ?? info?.Start),
            counted = ourPcs, countedFrom = Iso(ourFirst),   // null unless blank
            imageUrl = ProductImageLive(order, fm.PartNo ?? info?.PartNo)
        } : new
        {
            order, partNo = info?.PartNo, partName = info?.PartName, ct = sc.Ct, cavity = sc.Cav ?? 1, ctSrc = sc.Src,
            target = info?.Target > 0 ? info.Target : null, actual = info?.Actual, start = Iso(info?.Start),
            counted = ourPcs, countedFrom = Iso(ourFirst), imageUrl = ProductImageLive(order, info?.PartNo)   // only when FiSMaC's figure is missing: pieces we counted for this W/O since countedFrom
        };
        string op = fm != null ? fm.Operator : cur?.Op ?? rows.LastOrDefault(r => !string.IsNullOrWhiteSpace(r.U))?.U?.Trim();
        var k = Kpi(acc, perfRun);
        // CT alert input (OeeAlertRules.DetectCt): the running job with the same CT / P the card shows
        var pick = fm != null ? fc : sc;
        var kp = OeeMath.Calc(acc.Run, acc.Planned, acc.IdealSec, acc.Pcs, acc.Ng, perfRun);
        var ctJob = pick == null || string.IsNullOrEmpty(order) ? null : new OeeCtJob(m.Key, m.Name, order, fm?.PartNo ?? info?.PartNo, pick.Pp?.Code, kp.P, kp.CtWarn,
            fm != null ? pick.Ct ?? CtOf(dim, order, m.Key) : pick.Ct, pick.Cav ?? 1, pick.Ct != null ? pick.Src : "FIS", pick.Std?.Untouched == true, acc.Pcs,
            mv.At > DateTime.MinValue, pick.Std?.Fraction == true, m.Group, pick.Pp?.Dept, pick.Pp?.Id ?? 0, pick.Std?.ItemId ?? 0, OeeStdCt.PartCode(StdIndex(dim), fm?.PartNo ?? info?.PartNo));
        int? why = OeeMath.WhyCode(state, fm?.Code ?? ls?.Code);
        return (new
        {
            key = m.Key, name = m.Name, group = m.Group, state,
            lastCode = ls?.Code, lastName = stop.Name, lastColor = stop.Color, since = Iso(fm != null ? (fm.Offline ? fm.LastUp : fm.Since) ?? ls?.E : ls?.E),   // offline = last contact
            offline = FeedAny(m)?.Offline == true,   // FiSMaC "Disconnect" (box silent > 2 min)
            upAt = Iso(FeedAny(m)?.LastUp),          // last answer of the box (FiSMaC asks every box about every 20-25 s: the floor of "real time")
            src = fm != null ? "FISMAC" : "MYSQL",   // FISMAC = state / since / reason are FiSMaC's live values (since = current state start)
            fis = fm == null ? null : new
            {
                code = fm.Code, mainStop = fm.MainStop, subStop = fm.SubStop, technician = fm.Technician, repairStart = Iso(fm.Technician != null ? fm.RepairStart : null),
                totalStopSec = oldShift ? acc.Loss : fm.TotalStopSec, stopCount = oldShift ? rows.Count(r => r.Code != 0 && !OeeMath.IsExcluded(r.Code)) : fm.StopCount, todayPlan = fm.TodayPlan, realtimePlan = blank ? w.Slots.Where(x => x.Key.Item1 == m.Key && x.Key.Item2 < now).Sum(x => x.Value.Plan) : fm.RealtimePlan, planCount = fm.PlanCount,
                shiftActual = blank ? acc.Pcs : fm.ShiftActual, cavity = fm.Cavity, jobActual, target = fm.Target, offline = fm.Offline
            },
            reason = why is { } wc ? Stop(dim, wc) : null,   // WHY it is not producing (null while RUN)
            noJob = string.IsNullOrEmpty(order),
            job, @operator = op,
            shift = k,
            pcsAt = Iso(pcsAt),   // pieces are known up to here (FIS hour counts)
            hourly = Hourly(w, m.Key, BreaksOf(dim, m.Key, w.From, w.To), fm, now),
            timeline = timeline ? Timeline(rows, w.From, w.To) : null
        }, why, open, perfRun, ctJob);
    }

    // pieces / NG / first production day per W/O over the 62 days before the current shift. A 62-day window takes ~10 s (and loads the DB), so it is built once per shift in the
    //   background (stale-while-revalidate) and the 1 s live screens never wait for it: previous shift totals / null until the build ends.
    private static Tuple<string, DateTime, Dictionary<string, (long Pcs, long Ng, DateTime First)>> _jobHist;
    private static int _jobHistBusy;
    private Dictionary<string, (long Pcs, long Ng, DateTime First)> JobHist(Dim dim, DateTime until)
    {
        string key = until.ToString("yyyyMMddHH", CultureInfo.InvariantCulture);
        var h = Volatile.Read(ref _jobHist);
        bool fresh = h != null && h.Item1 == key;   // completed window: rebuild only when the shift changes (twice a day) or after a restart
        if (!fresh && Interlocked.CompareExchange(ref _jobHistBusy, 1, 0) == 0)
            Task.Run(() =>
            {
                try
                {
                    var d = BuildWin(dim, until.Date.AddDays(-62).AddHours(8), until).Facts.Where(f => f.Key.Job != "")
                        .GroupBy(f => f.Key.Job, StringComparer.OrdinalIgnoreCase)
                        .ToDictionary(g => g.Key, g => (g.Sum(x => x.Value.Pcs), g.Sum(x => x.Value.Ng), g.Min(x => x.Key.Day)), StringComparer.OrdinalIgnoreCase);
                    Volatile.Write(ref _jobHist, Tuple.Create(key, DateTime.Now, d));
                }
                catch { /* next live call retries; the job card just shows no count */ }
                finally { Volatile.Write(ref _jobHistBusy, 0); }
            });
        return h?.Item3;
    }

    // live feed record of a machine (by FiSMaC name), null = feed off / stale / machine not in it
    private static FeedMachine FeedAny(Mach m) =>
        OeeLiveFeed.Fresh() is { } f ? f.Machines.FirstOrDefault(x => string.Equals(x.Name, m.Name?.Trim(), StringComparison.OrdinalIgnoreCase)) : null;
    // record with data for the shift that starts at `from` (null = feed off). A cut-off box keeps its last counts - never a guess from MySQL
    private static FeedMachine FeedOf(Mach m, DateTime from, DateTime now) => FeedAny(m) is { } x ? OeeFeedParser.ForShift(x, from, now) : null;

    // running state from the feed: from its real start (never before the last MySQL row nor the shift start) to now
    private static St FeedOpen(Mach m, FeedMachine fm, string state, DateTime? lastEnd, Win w, DateTime now)
    {
        if (state == "IDLE") return null;
        var s = (fm.Offline ? fm.LastUp : fm.Since) ?? lastEnd ?? w.From;
        if (lastEnd > s) s = lastEnd.Value;
        if (s < w.From) s = w.From;
        return now > s ? new St { Ip = m.Ip, Id = m.Id, S = s, E = now, Code = fm.Code, Job = fm.Job ?? "" } : null;
    }

    // dashboard / export of a running window: FiSMaC stores a state only when it ends, so a machine that has been running since 08:00 has no row yet.
    //   Its open state comes from the same rule as LIVE NOW (LiveItem, read-only: track = false) -> both show the same A / P
    private Win WithOpen(Dim dim, Win w)
    {
        if (w.Now <= w.From || w.Now >= w.To) return w;
        return w.Slices.GetOrAdd((OeeShiftSet.Default, "open"), _ =>
        {
            using var c = Conn();
            var now = DbNow(c);
            var (d, sh) = OeeMath.ShiftOf(now);
            var (from, to) = OeeMath.ShiftWindow(d, sh);
            var live = LoadWin(dim, from, to);
            var last = LastStates(c);
            return AddRows(dim, w, dim.Machines.Select(m => (m.Key, LiveItem(m, dim, live, last, now, false, false).Open)).Where(x => x.Open != null).ToList());
        });
    }

    /// <summary>copy of w with extra status rows (w itself is cached and shared with the live pages)</summary>
    internal static Win AddRows(Dim dim, Win w, List<(string M, St Row)> extra)
    {
        if (extra.Count == 0) return w;
        var r = new Win { From = w.From, To = w.To, DayStart = w.DayStart, PcsAt = w.PcsAt, Now = w.Now, Ng = w.Ng, States = new(w.States), Slots = new(w.Slots) };
        foreach (var (m, row) in extra) r.States[m] = (r.States.GetValueOrDefault(m) ?? new()).Append(row).ToList();
        var ms = extra.Select(x => x.M).ToHashSet();
        foreach (var k in w.Slots.Keys.Where(k => ms.Contains(k.M))) r.Slots[k] = r.Slots[k] with { Job = null };   // job of the hour: look again with the new row
        BuildFacts(dim, r);
        return r;
    }

    private static object Stop(Dim dim, int code) =>
        new { code, name = dim.Stops.GetValueOrDefault(code).Name ?? $"CODE {code}", color = dim.Stops.GetValueOrDefault(code).Color };

    // "BREAK DOWN 2 · PLAN DOWNTIME 9": machines per reason, most first
    private static List<object> Reasons(Dim dim, IEnumerable<int?> whys) => whys.Where(x => x != null).GroupBy(x => x.Value)
        .OrderByDescending(g => g.Count()).Select(g => (object)new { code = g.Key, name = dim.Stops.GetValueOrDefault(g.Key).Name ?? $"CODE {g.Key}", color = dim.Stops.GetValueOrDefault(g.Key).Color, count = g.Count() }).ToList();

    private static List<(DateTime S, DateTime E)> BreaksOf(Dim dim, string m, DateTime from, DateTime to) =>
        OeeMath.Breaks(dim.Breaks.GetValueOrDefault(m) ?? new(), from, to);

    // brk = break minutes inside the hour (FiSMaC plans 0 pcs then, so an empty bar there is a break, not a loss)
    private static List<object> Hourly(Win w, string m, List<(DateTime S, DateTime E)> brk, FeedMachine fm = null, DateTime? now = null)
    {
        var list = new List<object>();
        for (var s = w.From; s < w.To; s = s.AddHours(1))
        {
            var v = w.Slots.GetValueOrDefault((m, s));
            DateTime h0 = s, h1 = s.AddHours(1);
            // live: FiSMaC's own hour counters (the running hour counts up) for hours already started
            if (fm != null && h0 <= now && fm.Hourly.FirstOrDefault(x => x.EndHour == h1.Hour) is { } fs) v = (Math.Max(v.Plan, fs.Plan), Math.Max(v.Act, fs.Act), v.Job);
            int bm = (int)Math.Round(brk.Sum(b => Math.Max(0, ((b.E < h1 ? b.E : h1) - (b.S > h0 ? b.S : h0)).TotalMinutes)));
            list.Add(new { end = Iso(h1), plan = v.Plan, actual = v.Act, brk = bm });
        }
        return list;
    }

    // clipped rows, back-to-back rows of the same code merged (NO INPUT comes in many 5-30 s rows)
    private static List<object> Timeline(List<St> rows, DateTime from, DateTime to)
    {
        var res = new List<(DateTime F, DateTime T, int C)>();
        foreach (var r in rows)
        {
            var f = r.S > from ? r.S : from; var t = r.E < to ? r.E : to;
            if (t <= f) continue;
            if (res.Count > 0 && res[^1].C == r.Code && res[^1].T >= f) res[^1] = (res[^1].F, t > res[^1].T ? t : res[^1].T, r.Code);
            else res.Add((f, t, r.Code));
        }
        return res.Select(x => (object)new { from = Iso(x.F), to = Iso(x.T), code = x.C }).ToList();
    }

    private static DateTime DbNow(SqlConnection c) => c.ExecuteScalar<DateTime>("SELECT GETDATE()");

    public object Live() => LiveSnap().Json;

    /// <summary>same 1 s live build as the screens (no extra FIS / DB load): open stops per machine + sync lag, for alerts and the bell</summary>
    public OeeLiveAlerts LiveAlerts() => LiveSnap().Alerts;

    private sealed record Snap(object Json, OeeLiveAlerts Alerts);

    private Snap LiveSnap() => Cached("live", "", 1, () =>
    {
        var dim = LoadDim();
        using var c = Conn();
        var now = DbNow(c);
        var (d, sh) = OeeMath.ShiftOf(now);
        var (from, to) = OeeMath.ShiftWindow(d, sh);
        var w = LoadWin(dim, from, to);
        var last = LastStates(c);
        var (syncAt, lag) = Sync(c);
        var items = dim.Machines.Select(m => LiveItem(m, dim, w, last, now, false, true)).ToList();
        var stops = dim.Machines.Zip(items)
            .Where(x => x.Second.Open is { Code: not 0 })
            .Select(x => new OeeOpenStop(x.First.Key, x.First.Name, x.Second.Open.Code, dim.Stops.GetValueOrDefault(x.Second.Open.Code).Name ?? $"CODE {x.Second.Open.Code}",
                OeeAlertRules.RealStart(x.Second.Open.S, last.GetValueOrDefault(x.First.Key)?.E),
                Moves.TryGetValue(x.First.Key, out var mv) && mv.At > DateTime.MinValue))
            .ToList();
        return new Snap(new
        {
            now = Iso(now), syncAt = Iso(syncAt), lagSec = lag, feedSec = OeeLiveFeed.LagSec,
            shift = new { date = Day(d), shift = sh, from = Iso(from), to = Iso(to) },
            groups = Groups.Select(g => new { id = g.Key, name = g.Value }),
            reasons = Reasons(dim, items.Select(x => x.Why)),
            machines = items.Select(x => x.Item).ToList()
        }, new OeeLiveAlerts(now, lag, stops, items.Select(x => x.Ct).Where(x => x != null).ToList()));
    });

    public object Group(int group, DateTime? date, int? shift) => Cached("group", $"{group}|{date:yyyyMMdd}|{shift}", 1, () =>
    {
        var dim = LoadDim();
        using var c = Conn();
        var now = DbNow(c);
        var (d, sh) = date is { } dd && shift is { } s ? (dd, s) : OeeMath.ShiftOf(now);
        var (from, to) = OeeMath.ShiftWindow(d, sh);
        var w = LoadWin(dim, from, to);
        var last = LastStates(c);
        var items = dim.Machines.Where(m => group == 0 || m.Group == group).Select(m => LiveItem(m, dim, w, last, now, true, false)).ToList();
        return new
        {
            group, name = group == 0 ? "ALL" : Groups[group], date = Day(d), shift = sh, from = Iso(from), to = Iso(to), now = Iso(now),
            reasons = Reasons(dim, items.Select(x => x.Why)),
            machines = items.Select(x => x.Item).ToList()
        };
    });

    /// <summary>null = unknown machine key</summary>
    public object Machine(string key, DateTime? date, int? shift)
    {
        var dim = LoadDim();
        if (!dim.ByKey.TryGetValue(key, out var m)) return null;
        var (d0, s0) = date is { } dd && shift is { } ss ? (dd, ss) : OeeMath.ShiftOf(DateTime.Now);
        var (from, to) = OeeMath.ShiftWindow(d0, s0);
        return Cached("machine", $"{key}|{d0:yyyyMMdd}|{s0}", to <= DateTime.Now ? 60 : 1, () =>
        {
            var w = LoadWin(dim, from, to);
            var facts = w.Facts.Where(f => f.Key.M == key).ToList();
            var acc = Acc.Sum(facts.Select(f => f.Value));
            var rows = w.States.GetValueOrDefault(key) ?? new();
            var ngRows = w.Ng.Where(n => n.M == key).ToList();
            var brk = BreaksOf(dim, key, from, to);
            var jobs = rows.Select(r => r.Job).Where(j => !string.IsNullOrEmpty(j)).Distinct(StringComparer.OrdinalIgnoreCase).Select(j =>
            {
                var info = dim.Jobs.GetValueOrDefault(j);
                var ja = Acc.Sum(facts.Where(f => string.Equals(f.Key.Job, j, StringComparison.OrdinalIgnoreCase)).Select(f => f.Value));
                var sc = StdCt(StdIndex(dim), dim, j, key, from);
                return new
                {
                    order = j, partNo = info?.PartNo, partName = info?.PartName, ct = sc.Ct, ctSrc = sc.Src,
                    target = info?.Target, actual = info?.Actual, ng = info?.Ng, start = Iso(info?.Start), end = Iso(info?.End),
                    pcs = ja.Pcs, ngShift = ja.Ng   // pieces / NG of this job inside the shift
                };
            }).ToList();
            object live = null; long? perfRun = null;
            FeedMachine fm = null; DateTime? nowDb = null;
            if (DateTime.Now >= from && DateTime.Now < to)
            {
                using var c = Conn();
                nowDb = DbNow(c);
                var li = LiveItem(m, dim, w, LastStates(c), nowDb.Value, false, false);
                live = li.Item; perfRun = li.PerfRun;
                if (li.Open != null) { rows = rows.Append(li.Open).ToList(); AddOpen(acc, li.Open); }   // acc is a fresh Sum, rows a copy
                fm = FeedOf(m, from, nowDb.Value);
                // same live pieces as LiveItem: FiSMaC's shift count includes the running hour that MySQL has not got yet
                if (fm != null && fm.ShiftActual - acc.Pcs is > 0 and var extra) { acc.Pcs += extra; var fc = FeedCt(StdIndex(dim), dim, fm, key, nowDb.Value); if (fc.Ct is { } fct) acc.Ideal += extra * OeeMath.PieceCt(fct, fc.Cav ?? 1); else acc.PcsNoCt += extra; }
            }
            return new
            {
                machine = new { key = m.Key, name = m.Name, group = m.Group, groupName = Groups[m.Group] },
                live,   // current shift only: same item as api/oee/live (state, reason, noJob, job...), null for past shifts
                date = Day(d0), shift = s0, from = Iso(from), to = Iso(to),
                kpi = Kpi(acc, perfRun),
                states = acc.Sec.Where(x => x.Value > 0).OrderByDescending(x => x.Value).Select(x => new { code = x.Key, name = dim.Stops.GetValueOrDefault(x.Key).Name, color = dim.Stops.GetValueOrDefault(x.Key).Color, sec = x.Value }),
                timeline = Timeline(rows, from, to),
                hourly = Hourly(w, key, brk, fm, nowDb),
                breaks = brk.Select(b => new { from = Iso(b.S), to = Iso(b.E) }),   // break schedule of this shift (FiSMaC bk_data)
                wo = WoDetail(dim, m, !string.IsNullOrEmpty(fm?.Job) ? fm.Job : rows.LastOrDefault(r => !string.IsNullOrEmpty(r.Job))?.Job ?? (live != null ? dim.Current.GetValueOrDefault(key)?.Job.Order : null), fm),   // W/O running at the end of the shift / now
                jobs,
                ng = ngRows.GroupBy(n => n.Code ?? "").Select(g => new { code = g.Key, name = dim.NgNames.GetValueOrDefault(g.Key) ?? g.Key, qty = g.Sum(n => n.Qty) }).OrderByDescending(x => x.qty)
            };
        });
    }

    // ---------- Excel export (ClosedXML, same pattern as StockIntelService.Export) ----------
    /// <summary>SUMMARY · BY SHIFT · MACHINES · LOSS · JOBS · NG (by code + up to 5000 rows) · HOURLY (range <= 7 days). rows = data rows written (for the activity log)</summary>
    public (byte[] Bytes, int Rows) Export(DateTime fromDay, DateTime toDay, int? group, string machine, string shift, OeeShiftSet sh)
    {
        var (from, to) = DayWindow(fromDay, toDay, sh.DayStart);
        var dim = LoadDim();
        var win = WithOpen(dim, LoadWin(dim, from, to, sh.DayStart));
        var w = shift == "all" ? win : Slice(dim, win, sh, shift);
        bool Keep(string m) => dim.ByKey.TryGetValue(m, out var mm) && (group == null || mm.Group == group) && (machine == null || m == machine);
        var facts = w.Facts.Where(f => Keep(f.Key.M) && w.ActiveDays.Contains((f.Key.M, f.Key.Day))).ToList();
        var ngRows = w.Ng.Where(n => Keep(n.M) && w.ActiveDays.Contains((n.M, OeeMath.ProdDay(n.T, w.DayStart)))).OrderBy(n => n.T).ToList();
        var all = Acc.Sum(facts.Select(f => f.Value));
        string MName(string k) => dim.ByKey.GetValueOrDefault(k)?.Name ?? k;
        string SName(int code) => dim.Stops.GetValueOrDefault(code).Name ?? $"CODE {code}";
        double H(long sec) => Math.Round(sec / 3600.0, 2);
        (string Name, double Hours) TopLoss(Acc a) => a.Sec.Where(x => x.Key != 0 && !OeeMath.IsExcluded(x.Key) && x.Value > 0).OrderByDescending(x => x.Value)
            .Select(x => (SName(x.Key), H(x.Value))).FirstOrDefault();
        int n = 0;

        using var wb = new ClosedXML.Excel.XLWorkbook();
        void Sheet(string name, string[] head, IEnumerable<object[]> rows, int[] pct, int startRow = 1, ClosedXML.Excel.IXLWorksheet ws = null)
        {
            ws ??= wb.AddWorksheet(name);
            for (int i = 0; i < head.Length; i++) ws.Cell(startRow, i + 1).Value = head[i];
            ws.Row(startRow).Style.Font.Bold = true;
            int r0 = startRow + 1;
            foreach (var v in rows)
            {
                for (int i = 0; i < v.Length; i++)
                {
                    var cell = ws.Cell(r0, i + 1);
                    if (v[i] is string s) cell.SetValue(s.Length > 0 && "=+-@\t\r".Contains(s[0]) ? "'" + s : s);   // no formula injection from names
                    else if (v[i] is DateTime dt) { cell.Value = dt; cell.Style.DateFormat.Format = "yyyy-mm-dd hh:mm"; }
                    else if (v[i] != null) cell.Value = ClosedXML.Excel.XLCellValue.FromObject(v[i]);
                    if (pct.Contains(i) && v[i] != null) cell.Style.NumberFormat.Format = "0.0%";
                }
                r0++; n++;
            }
            if (startRow == 1) ws.SheetView.FreezeRows(1);
            ws.Columns().AdjustToContents(1, Math.Min(r0, 300));
        }

        var k0 = Calc(all);
        string scope = machine != null ? MName(machine) : group != null ? Groups[group.Value] : "ALL";
        Sheet("SUMMARY", new[] { "ITEM", "VALUE" }, new List<object[]>
        {
            new object[] { "PERIOD", $"{Day(fromDay)} - {Day(toDay)} ({sh.Start(shift)} - {(shift == "all" ? sh.Start("day") : sh.End(shift))})" },
            new object[] { "SHIFT", shift == "all" ? "ALL" : $"{shift.ToUpperInvariant()} ({sh.Name(shift)})" }, new object[] { "SCOPE", scope },
            new object[] { "A (AVAILABILITY)", k0.A }, new object[] { "P (PERFORMANCE)", k0.P }, new object[] { "Q (QUALITY)", k0.Q }, new object[] { "OEE", k0.Oee },
            new object[] { "PCS", all.Pcs }, new object[] { "OK", Math.Max(0, all.Pcs - all.Ng) }, new object[] { "NG", all.Ng }, new object[] { "NG %", OeeMath.NgFrac(all.Pcs, all.Ng) },
            new object[] { "RUN (H)", H(all.Run) }, new object[] { "PLANNED (H)", H(all.Planned) }, new object[] { "LOSS (H)", H(all.Loss) },
            new object[] { "MACHINES", facts.Select(f => f.Key.M).Distinct().Count() }, new object[] { "GENERATED AT", DateTime.Now }
        }, Array.Empty<int>());
        var sum = wb.Worksheet("SUMMARY");
        foreach (int r in new[] { 5, 6, 7, 8, 12 })   // A, P, Q, OEE, NG %
            sum.Cell(r, 2).Style.NumberFormat.Format = "0.0%";

        Sheet("BY SHIFT", new[] { "SHIFT", "NAME", "HOURS", "A", "P", "Q", "OEE", "PCS", "OK", "NG", "NG %", "RUN (H)", "PLANNED (H)", "LOSS (H)", "MACHINES" },
            ByShift(dim, win, sh, Keep).Select(x =>
            {
                var a = Acc.Sum(x.Facts.Select(f => f.Value)); var k = Calc(a);
                return new object[] { x.Shift.ToUpperInvariant(), sh.Name(x.Shift), $"{sh.Start(x.Shift)} - {sh.End(x.Shift)}", k.A, k.P, k.Q, k.Oee, a.Pcs, Math.Max(0, a.Pcs - a.Ng), a.Ng, OeeMath.NgFrac(a.Pcs, a.Ng), H(a.Run), H(a.Planned), H(a.Loss), x.Facts.Select(f => f.Key.M).Distinct().Count() };
            }), new[] { 3, 4, 5, 6, 10 });

        Sheet("MACHINES", new[] { "GROUP", "MACHINE", "A", "P", "Q", "OEE", "PCS", "OK", "NG", "NG %", "RUN (H)", "LOSS (H)", "TOP LOSS", "TOP LOSS (H)" },
            facts.GroupBy(f => f.Key.M).Select(g => (m: dim.ByKey[g.Key], a: Acc.Sum(g.Select(x => x.Value)))).OrderBy(x => x.m.Group).ThenBy(x => x.m.Id).Select(x =>
            {
                var k = Calc(x.a); var t = TopLoss(x.a);
                return new object[] { Groups[x.m.Group], x.m.Name, k.A, k.P, k.Q, k.Oee, x.a.Pcs, Math.Max(0, x.a.Pcs - x.a.Ng), x.a.Ng, OeeMath.NgFrac(x.a.Pcs, x.a.Ng), H(x.a.Run), H(x.a.Loss), t.Name, t.Name == null ? null : (object)t.Hours };
            }), new[] { 2, 3, 4, 5, 9 });

        long lossTotal = all.Sec.Where(x => x.Key != 0 && !OeeMath.IsExcluded(x.Key)).Sum(x => x.Value);
        Sheet("LOSS", new[] { "CODE", "LOSS", "HOURS", "SHARE" },
            all.Sec.Where(x => x.Key != 0 && !OeeMath.IsExcluded(x.Key) && x.Value > 0).OrderByDescending(x => x.Value)
                .Select(x => new object[] { x.Key, SName(x.Key), H(x.Value), lossTotal > 0 ? Math.Round((double)x.Value / lossTotal, 4) : 0 }), new[] { 3 });

        Sheet("JOBS", new[] { "W/O", "PART NO", "PART NAME", "MACHINE", "PCS", "OK", "NG", "NG %" },
            facts.Where(f => f.Key.Job != "").GroupBy(f => (f.Key.Job, f.Key.M)).Select(g => (job: g.Key.Job, m: g.Key.M, a: Acc.Sum(g.Select(x => x.Value))))
                .OrderByDescending(x => x.a.Pcs).Select(x =>
                {
                    var j = dim.Jobs.GetValueOrDefault(x.job);
                    return new object[] { x.job, j?.PartNo, j?.PartName, MName(x.m), x.a.Pcs, Math.Max(0, x.a.Pcs - x.a.Ng), x.a.Ng, OeeMath.NgFrac(x.a.Pcs, x.a.Ng) };
                }), new[] { 7 });

        var byCode = ngRows.GroupBy(r => r.Code ?? "").Select(g => new object[] { g.Key, dim.NgNames.GetValueOrDefault(g.Key) ?? g.Key, g.Sum(r => r.Qty) })
            .OrderByDescending(r => (int)r[2]).ToList();
        Sheet("NG", new[] { "NG CODE", "NG NAME", "QTY" }, byCode, Array.Empty<int>());
        var ngWs = wb.Worksheet("NG");
        int detailAt = byCode.Count + 4;
        ngWs.Cell(detailAt - 1, 1).Value = ngRows.Count > 5000 ? $"DETAIL (first 5000 of {ngRows.Count})" : "DETAIL";
        ngWs.Cell(detailAt - 1, 1).Style.Font.Bold = true;
        Sheet("NG", new[] { "TIME", "MACHINE", "W/O", "PART NO", "NG CODE", "NG NAME", "QTY" },
            ngRows.Take(5000).Select(r => new object[] { r.T, MName(r.M), r.Job, string.IsNullOrEmpty(r.Job) ? null : dim.Jobs.GetValueOrDefault(r.Job)?.PartNo, r.Code, dim.NgNames.GetValueOrDefault(r.Code ?? "") ?? r.Code, r.Qty }),
            Array.Empty<int>(), detailAt, ngWs);

        if ((toDay - fromDay).TotalDays + 1 <= 7)
            Sheet("HOURLY", new[] { "MACHINE", "HOUR START", "HOUR END", "W/O", "PLAN", "PCS" },
                w.Slots.Where(x => Keep(x.Key.M) && (x.Value.Act > 0 || x.Value.Plan > 0)).OrderBy(x => dim.ByKey[x.Key.M].Group).ThenBy(x => dim.ByKey[x.Key.M].Id).ThenBy(x => x.Key.Start)
                    .Select(x => new object[] { MName(x.Key.M), x.Key.Start, x.Key.Start.AddHours(1), x.Value.Job, x.Value.Plan, x.Value.Act }), Array.Empty<int>());

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return (ms.ToArray(), n);
    }

    private sealed record ImproveRow(string level, string key, string name, double score, double? oee, object topLoss, double ngPct, string reason);

    // ---------- dashboard / drill (production days: from 08:00 .. to+1 08:00, or the DAY start hour of OeeShiftSet) ----------
    private static (DateTime From, DateTime To) DayWindow(DateTime from, DateTime to, int dayStart = 8) => (from.Date.AddHours(dayStart), to.Date.AddDays(1).AddHours(dayStart));

    // facts of active machine-days per shift, always both shifts whatever shift is selected
    private static List<(string Shift, List<KeyValuePair<FKey, Acc>> Facts)> ByShift(Dim dim, Win win, OeeShiftSet sh, Func<string, bool> keep) => new[] { "day", "night" }.Select(s =>
    {
        var w = Slice(dim, win, sh, s);
        return (s, w.Facts.Where(f => keep(f.Key.M) && w.ActiveDays.Contains((f.Key.M, f.Key.Day))).ToList());
    }).ToList();

    /// <summary>shift = all | day | night (already resolved) · isNow = the caller asked for the current shift (echoed in range)</summary>
    public object Dashboard(DateTime fromDay, DateTime toDay, int? group, string machine, string shift, OeeShiftSet sh, bool isNow)
    {
        var (from, to) = DayWindow(fromDay, toDay, sh.DayStart);
        var cur = sh.Current(DateTime.Now);
        return Cached("dash", $"{from:yyyyMMdd}|{to:yyyyMMdd}|{group}|{machine}|{shift}|{isNow}|{cur}|{sh}", to <= DateTime.Now ? 60 : 5, () =>
        {
            var dim = LoadDim();
            var win = WithOpen(dim, LoadWin(dim, from, to, sh.DayStart));
            var w = shift == "all" ? win : Slice(dim, win, sh, shift);
            bool Keep(string m) => dim.ByKey.TryGetValue(m, out var mm) && (group == null || mm.Group == group) && (machine == null || m == machine);
            var facts = w.Facts.Where(f => Keep(f.Key.M) && w.ActiveDays.Contains((f.Key.M, f.Key.Day))).ToList();
            var ngRows = w.Ng.Where(n => Keep(n.M) && w.ActiveDays.Contains((n.M, OeeMath.ProdDay(n.T, w.DayStart)))).ToList();
            var all = Acc.Sum(facts.Select(f => f.Value));
            string MName(string k) => dim.ByKey.GetValueOrDefault(k)?.Name ?? k;
            JobInfo Job(string j) => dim.Jobs.GetValueOrDefault(j);

            var byMachine = facts.GroupBy(f => f.Key.M).Select(g => (m: dim.ByKey[g.Key], a: Acc.Sum(g.Select(x => x.Value)))).ToList();
            var byGroup = byMachine.GroupBy(x => x.m.Group).Select(g => (g: g.Key, a: Acc.Sum(g.Select(x => x.a)))).ToList();
            var byJob = facts.Where(f => f.Key.Job != "").GroupBy(f => (f.Key.Job, f.Key.M)).Select(g => (job: g.Key.Job, m: g.Key.M, a: Acc.Sum(g.Select(x => x.Value)))).ToList();
            var k0 = Calc(all);
            var shiftFacts = ByShift(dim, win, sh, Keep);

            ImproveRow Improve(string level, string key, string name, Acc a)
            {
                var k = Calc(a);
                var top = a.Sec.Where(x => x.Key != 0 && !OeeMath.IsExcluded(x.Key) && x.Value > 0).OrderByDescending(x => x.Value).Select(x => (KeyValuePair<int, long>?)x).FirstOrDefault();
                string lossName = top is { } t ? dim.Stops.GetValueOrDefault(t.Key).Name ?? $"CODE {t.Key}" : null;
                return new ImproveRow(level, key, name, OeeMath.LostHours(a.Planned, k.Oee ?? (a.Late > 0 ? k.A : null)), k.Oee,
                    top is { } tt ? new { code = tt.Key, name = lossName, sec = tt.Value } : null, NgPct(a), OeeMath.Reason(lossName, top?.Value ?? 0, NgPct(a)));
            }
            var improve = byGroup.Select(x => Improve("group", x.g.ToString(), Groups[x.g], x.a)).OrderByDescending(x => x.score)
                .Concat(byMachine.Select(x => Improve("machine", x.m.Key, x.m.Name, x.a)).OrderByDescending(x => x.score).Take(10))
                .Concat(byJob.GroupBy(x => x.job).Select(g => Improve("job", g.Key, Job(g.Key)?.PartNo ?? g.Key, Acc.Sum(g.Select(x => x.a)))).OrderByDescending(x => x.score).Take(10))
                .ToList();

            return new
            {
                from = Iso(from), to = Iso(to),
                kpi = new
                {
                    a = k0.A, p = k0.P, q = k0.Q, oee = k0.Oee, ctWarn = k0.CtWarn, pcs = all.Pcs, ok = Math.Max(0, all.Pcs - all.Ng), ng = all.Ng, ngPct = NgPct(all),
                    runSec = all.Run, plannedSec = all.Planned, lossSec = all.Loss, machines = byMachine.Count
                },
                trend = facts.GroupBy(f => f.Key.Day).OrderBy(g => g.Key).Select(g =>
                {
                    var a = Acc.Sum(g.Select(x => x.Value)); var k = Calc(a);
                    return new { day = Day(g.Key), a = k.A, p = k.P, q = k.Q, oee = k.Oee, pcs = a.Pcs, ok = Math.Max(0, a.Pcs - a.Ng), ng = a.Ng };
                }),
                byGroup = byGroup.OrderBy(x => x.g).Select(x =>
                {
                    var k = Calc(x.a);
                    return new { group = x.g, name = Groups[x.g], a = k.A, p = k.P, q = k.Q, oee = k.Oee, pcs = x.a.Pcs, ng = x.a.Ng };
                }),
                byMachine = byMachine.OrderBy(x => x.m.Group).ThenBy(x => x.m.Id).Select(x =>
                {
                    var k = Calc(x.a);
                    return new { key = x.m.Key, name = x.m.Name, group = x.m.Group, a = k.A, p = k.P, q = k.Q, oee = k.Oee, pcs = x.a.Pcs, ng = x.a.Ng, runSec = x.a.Run, lossSec = x.a.Loss };
                }),
                loss = all.Sec.Where(x => x.Key != 0 && !OeeMath.IsExcluded(x.Key) && x.Value > 0).OrderByDescending(x => x.Value)
                    .Select(x => new { code = x.Key, name = dim.Stops.GetValueOrDefault(x.Key).Name, color = dim.Stops.GetValueOrDefault(x.Key).Color, sec = x.Value }),
                byJob = byJob.OrderByDescending(x => x.a.Pcs).Take(200).Select(x => new
                {
                    order = x.job, partNo = Job(x.job)?.PartNo, partName = Job(x.job)?.PartName, machine = MName(x.m),
                    pcs = x.a.Pcs, ok = Math.Max(0, x.a.Pcs - x.a.Ng), ng = x.a.Ng, ngPct = NgPct(x.a)
                }),
                ng = new
                {
                    byCode = ngRows.GroupBy(n => n.Code ?? "").Select(g => new { code = g.Key, name = dim.NgNames.GetValueOrDefault(g.Key) ?? g.Key, qty = g.Sum(n => n.Qty) }).OrderByDescending(x => x.qty),
                    byMachine = ngRows.GroupBy(n => n.M).Select(g => new { key = g.Key, name = MName(g.Key), qty = g.Sum(n => n.Qty) }).OrderByDescending(x => x.qty),
                    byJob = ngRows.Where(n => n.Job != "").GroupBy(n => n.Job).Select(g => new { order = g.Key, partNo = Job(g.Key)?.PartNo, qty = g.Sum(n => n.Qty) }).OrderByDescending(x => x.qty).Take(100),
                    trend = ngRows.GroupBy(n => OeeMath.ProdDay(n.T, w.DayStart)).OrderBy(g => g.Key).Select(g => new { day = Day(g.Key), qty = g.Sum(n => n.Qty) })
                },
                ok = new
                {
                    byMachine = byMachine.Select(x => new { key = x.m.Key, name = x.m.Name, qty = Math.Max(0, x.a.Pcs - x.a.Ng) }).OrderByDescending(x => x.qty),
                    byJob = byJob.GroupBy(x => x.job).Select(g => { var a = Acc.Sum(g.Select(x => x.a)); return new { order = g.Key, partNo = Job(g.Key)?.PartNo, qty = Math.Max(0, a.Pcs - a.Ng) }; }).OrderByDescending(x => x.qty).Take(100),
                    byPart = byJob.GroupBy(x => Job(x.job)?.PartNo ?? "").Where(g => g.Key != "").Select(g => { var a = Acc.Sum(g.Select(x => x.a)); return new { partNo = g.Key, partName = Job(g.First().job)?.PartName, qty = Math.Max(0, a.Pcs - a.Ng) }; }).OrderByDescending(x => x.qty).Take(100),
                    trend = facts.GroupBy(f => f.Key.Day).OrderBy(g => g.Key).Select(g => { var a = Acc.Sum(g.Select(x => x.Value)); return new { day = Day(g.Key), qty = Math.Max(0, a.Pcs - a.Ng) }; })
                },
                improve,
                range = new { from = Day(fromDay), to = Day(toDay), shift, now = isNow },
                shifts = shiftFacts.Select(x => new { code = x.Shift, name = sh.Name(x.Shift), start = sh.Start(x.Shift), end = sh.End(x.Shift) }),
                current = new { date = Day(cur.Day), shift = cur.Shift },
                byShift = shiftFacts.Select(x =>
                {
                    var a = Acc.Sum(x.Facts.Select(f => f.Value)); var k = Calc(a);
                    return new
                    {
                        shift = x.Shift, name = sh.Name(x.Shift), a = k.A, p = k.P, q = k.Q, oee = k.Oee, pcs = a.Pcs, ok = Math.Max(0, a.Pcs - a.Ng), ng = a.Ng, ngPct = NgPct(a),
                        runSec = a.Run, plannedSec = a.Planned, lossSec = a.Loss, machines = x.Facts.Select(f => f.Key.M).Distinct().Count()
                    };
                }),
                trendShift = shiftFacts.SelectMany(x => x.Facts.GroupBy(f => f.Key.Day).Select(g => (g.Key, x.Shift, a: Acc.Sum(g.Select(f => f.Value))))).OrderBy(x => x.Key).ThenBy(x => x.Shift, StringComparer.Ordinal)
                    .Select(x => new { day = Day(x.Key), shift = x.Shift, oee = Calc(x.a).Oee, pcs = x.a.Pcs, ng = x.a.Ng })
            };
        });
    }

    /// <summary>kind = ng | ok | loss · key = NG/stop code, machine key or job order (empty = all) · max 500 rows, newest first</summary>
    public object Drill(string kind, string key, DateTime fromDay, DateTime toDay, string shift, OeeShiftSet sh)
    {
        var (from, to) = DayWindow(fromDay, toDay, sh.DayStart);
        return Cached("drill", $"{kind}|{key}|{from:yyyyMMdd}|{to:yyyyMMdd}|{shift}|{sh}", to <= DateTime.Now ? 60 : 5, () =>
        {
            var dim = LoadDim();
            var w = LoadWin(dim, from, to, sh.DayStart);
            if (shift != "all") w = Slice(dim, w, sh, shift);
            bool Hit(string m, string job, string code) => string.IsNullOrEmpty(key) || key == m || string.Equals(key, job, StringComparison.OrdinalIgnoreCase) || string.Equals(key, code, StringComparison.OrdinalIgnoreCase);
            string MName(string k) => dim.ByKey.GetValueOrDefault(k)?.Name ?? k;
            string Part(string j) => string.IsNullOrEmpty(j) ? null : dim.Jobs.GetValueOrDefault(j)?.PartNo;
            IEnumerable<(DateTime t, object row)> rows = kind switch
            {
                "ng" => w.Ng.Where(n => Hit(n.M, n.Job, n.Code)).Select(n => (n.T, (object)new
                {
                    time = Iso(n.T), machine = MName(n.M), job = n.Job, partNo = Part(n.Job), code = n.Code,
                    name = dim.NgNames.GetValueOrDefault(n.Code ?? "") ?? n.Code, qty = (int?)n.Qty, sec = (long?)null
                })),
                "loss" => w.States.SelectMany(kv => kv.Value.Where(r => r.Code != 0 && !OeeMath.IsExcluded(r.Code) && Hit(kv.Key, r.Job, r.Code.ToString(CultureInfo.InvariantCulture)))
                    .Select(r => (r, sec: OeeMath.Overlap(r.S, r.E, from, to))).Where(x => x.sec > 0).Select(x => (x.r.S, (object)new
                    {
                        time = Iso(x.r.S), machine = MName(kv.Key), job = x.r.Job, partNo = Part(x.r.Job), code = x.r.Code.ToString(CultureInfo.InvariantCulture),
                        name = dim.Stops.GetValueOrDefault(x.r.Code).Name, qty = (int?)null, sec = (long?)x.sec
                    }))),
                _ => DrillOk()
            };
            IEnumerable<(DateTime t, object row)> DrillOk()
            {
                var ngByHour = w.Ng.ToLookup(n => (n.M, new DateTime(n.T.Year, n.T.Month, n.T.Day, n.T.Hour, 0, 0)), n => n.Qty);
                return w.Slots.Where(s => s.Value.Act > 0 && Hit(s.Key.M, s.Value.Job, Part(s.Value.Job))).Select(s =>
                {
                    int ng = ngByHour[(s.Key.M, s.Key.Start)].Sum();
                    return (s.Key.Start, (object)new
                    {
                        time = Iso(s.Key.Start.AddHours(1)), machine = MName(s.Key.M), job = s.Value.Job, partNo = Part(s.Value.Job), code = (string)null,
                        name = (string)null, qty = (int?)Math.Max(0, s.Value.Act - ng), sec = (long?)null
                    });
                });
            }
            return new { rows = rows.OrderByDescending(x => x.t).Take(MaxDrill).Select(x => x.row).ToList() };
        });
    }
}
