using System.Globalization;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;
using Nexus.Helpers;

namespace Nexus.Services;

/// <summary>company shift hours (whole hours, pure): the production day starts at DayStart · NIGHT belongs to the production day it started in · shift = "day" | "night"</summary>
public sealed record OeeShiftSet(int DayStart, int DayEnd, int NightStart, int NightEnd, string DayName = "กะเช้า", string NightName = "กะดึก")
{
    public static readonly OeeShiftSet Default = new(8, 20, 20, 8);

    private static int Len(int s, int e) => (e - s + 24) % 24;

    public string Name(string shift) => shift == "night" ? NightName : DayName;
    public string Start(string shift) => $"{(shift == "night" ? NightStart : DayStart):00}:00";
    public string End(string shift) => $"{(shift == "night" ? NightEnd : DayEnd):00}:00";

    public (DateTime From, DateTime To) Window(DateTime day, string shift)
    {
        var from = day.Date.AddHours(DayStart + (shift == "night" ? Len(DayStart, NightStart) : 0));
        return (from, from.AddHours(shift == "night" ? Len(NightStart, NightEnd) : Len(DayStart, DayEnd)));
    }

    /// <summary>production day + the shift that started last: inside a gap that is the one that just ended</summary>
    public (DateTime Day, string Shift) Current(DateTime now)
    {
        var day = OeeMath.ProdDay(now, DayStart);
        return (day, now >= Window(day, "night").From ? "night" : "day");
    }

    public bool In(DateTime t, string shift)
    {
        var (from, to) = Window(OeeMath.ProdDay(t, DayStart), shift);
        return t >= from && t < to;
    }

    /// <summary>parts of [s, e) inside the shift, one per production day, in time order</summary>
    public IEnumerable<(DateTime S, DateTime E)> Clip(DateTime s, DateTime e, string shift)
    {
        for (var day = OeeMath.ProdDay(s, DayStart); day.AddHours(DayStart) < e; day = day.AddDays(1))
        {
            var (f, t) = Window(day, shift);
            if (f < s) f = s; if (t > e) t = e;
            if (t > f) yield return (f, t);
        }
    }

    /// <summary>null = valid. A gap between the shifts is allowed, an overlap is not (circular 24 h)</summary>
    public string Error()
    {
        if (DayStart == DayEnd || NightStart == NightEnd) return "เวลาเริ่มกับเวลาสิ้นสุดของกะต้องไม่เท่ากัน";
        int night = Len(DayStart, NightStart);
        return night < Len(DayStart, DayEnd) || night + Len(NightStart, NightEnd) > 24 ? "เวลากะ DAY กับ NIGHT ต้องไม่ทับกัน" : null;
    }
}

public sealed record OeeShiftInput(string Code, string Name, string Start, string End);

// Shift hours of MASTER DATA › COMPANY WORKDAYS (Master.CompanyShifts, script 181) for the OEE dashboard / export / drill only.
//   OeeMath.ShiftWindow / ShiftOf stay 08 / 20: they decode FiSMaC's own rows and the live screens.
public static class OeeShifts
{
    private static Tuple<DateTime, OeeShiftSet> _hit;

    public static void Invalidate() => Volatile.Write(ref _hit, null);

    /// <summary>never throws: no table / bad row / DB error -> 08-20 / 20-08 · cached 30 s (errors too, so a dead DB is not asked on every call)</summary>
    public static OeeShiftSet Get()
    {
        if (Volatile.Read(ref _hit) is { } h && DateTime.Now - h.Item1 < TimeSpan.FromSeconds(30)) return h.Item2;
        var v = OeeShiftSet.Default;
        try
        {
            if (DbSchema.HasCompanyShifts)
            {
                using var c = new SqlConnection(GlobalConfig.ConnStr);
                var (set, err) = Parse(c.Query<(string Code, string Name, TimeSpan S, TimeSpan E)>("SELECT ShiftCode, ShiftName, StartTime, EndTime FROM Master.CompanyShifts")
                    .Select(r => new OeeShiftInput(r.Code, r.Name, Hm(r.S), Hm(r.E))).ToList());
                if (err == null) v = set;
            }
        }
        catch { /* the dashboard must not fail because of the shift setting */ }
        Volatile.Write(ref _hit, Tuple.Create(DateTime.Now, v));
        return v;
    }

    public static string Hm(TimeSpan t) => t.ToString(@"hh\:mm", CultureInfo.InvariantCulture);

    /// <summary>both shifts, checked · Error = Thai message for the user</summary>
    public static (OeeShiftSet Set, string Error) Parse(IReadOnlyCollection<OeeShiftInput> rows)
    {
        var got = new Dictionary<string, (string Name, int S, int E)>();
        foreach (var r in rows ?? Array.Empty<OeeShiftInput>())
        {
            string code = (r?.Code ?? "").Trim().ToUpperInvariant(), name = Regex.Replace((r?.Name ?? "").Trim(), @"\s+", " ");
            if (code is not ("DAY" or "NIGHT")) return (null, "กะต้องเป็น DAY หรือ NIGHT เท่านั้น");
            if (name.Length is 0 or > 50) return (null, $"ชื่อกะ {code} ต้องมี 1-50 ตัวอักษร");
            if (!TimeSpan.TryParseExact(r.Start ?? "", @"hh\:mm", CultureInfo.InvariantCulture, out var s)
                || !TimeSpan.TryParseExact(r.End ?? "", @"hh\:mm", CultureInfo.InvariantCulture, out var e)) return (null, $"กรุณาเลือกเวลาเริ่มและสิ้นสุดของกะ {code}");
            if (s.Minutes != 0 || e.Minutes != 0) return (null, $"เวลากะ {code} ต้องเป็นชั่วโมงเต็ม (เช่น 08:00) เพราะ OEE นับชิ้นงานเป็นรายชั่วโมง");
            if (!got.TryAdd(code, (name, s.Hours, e.Hours))) return (null, $"กะ {code} ซ้ำกัน");
        }
        if (got.Count != 2) return (null, "ต้องส่งเวลากะให้ครบทั้ง DAY และ NIGHT");
        var (d, n) = (got["DAY"], got["NIGHT"]);
        var set = new OeeShiftSet(d.S, d.E, n.S, n.E, d.Name, n.Name);
        return set.Error() is { } err ? (null, err) : (set, null);
    }
}
