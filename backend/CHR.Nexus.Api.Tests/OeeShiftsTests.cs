using System.Text.Json;
using Nexus.Services;
using Xunit;
using static Nexus.Services.OeeAnalyticsService;

namespace CHR.Nexus.Api.Tests;

// OEE dashboard per shift: company shift hours (script 181) + the in-memory slice of the cached window (no DB)
public class OeeShiftsTests
{
    private static readonly DateTime D = new(2026, 12, 14);
    private static readonly OeeShiftSet Std = OeeShiftSet.Default;

    [Theory]
    [InlineData("2026-12-14 07:59", "2026-12-13", "night")]
    [InlineData("2026-12-14 08:00", "2026-12-14", "day")]
    [InlineData("2026-12-14 19:59", "2026-12-14", "day")]
    [InlineData("2026-12-14 20:00", "2026-12-14", "night")]
    [InlineData("2026-12-15 02:00", "2026-12-14", "night")]   // belongs to the day it started
    public void Current_shift(string now, string day, string shift) =>
        Assert.Equal((DateTime.Parse(day), shift), Std.Current(DateTime.Parse(now)));

    [Fact]
    public void In_a_gap_the_shift_that_just_ended_is_current()
    {
        var s = new OeeShiftSet(8, 17, 20, 5);
        Assert.Equal((D, "day"), s.Current(D.AddHours(18)));
        Assert.Equal((D, "night"), s.Current(D.AddHours(24 + 6)));   // 06:00 next morning, before DAY starts
        Assert.False(s.In(D.AddHours(18), "day") || s.In(D.AddHours(18), "night"));
    }

    [Fact]
    public void Windows_follow_the_day_start()
    {
        Assert.Equal((D.AddHours(8), D.AddHours(20)), Std.Window(D, "day"));
        Assert.Equal((D.AddHours(20), D.AddHours(32)), Std.Window(D, "night"));
        var s = new OeeShiftSet(6, 18, 0, 6);   // NIGHT starts after midnight: still the production day that began at 06:00
        Assert.Equal((D.AddHours(24), D.AddHours(30)), s.Window(D, "night"));
        Assert.Equal((D, "night"), s.Current(D.AddHours(25)));
    }

    private static string Err(string ds, string de, string ns, string ne, string name = "x") =>
        OeeShifts.Parse(new OeeShiftInput[] { new("DAY", name, ds, de), new("NIGHT", "y", ns, ne) }).Error;

    [Fact]
    public void Settings_are_validated()
    {
        Assert.Null(Err("08:00", "20:00", "20:00", "08:00"));
        Assert.Null(Err("08:00", "17:00", "20:00", "05:00"));   // gaps allowed
        Assert.Null(Err("06:00", "18:00", "00:00", "06:00"));
        Assert.Contains("ทับกัน", Err("08:00", "20:00", "19:00", "07:00"));
        Assert.Contains("ทับกัน", Err("08:00", "20:00", "20:00", "09:00"));
        Assert.Contains("ทับกัน", Err("20:00", "08:00", "20:00", "08:00"));
        Assert.Contains("ทับกัน", Err("08:00", "20:00", "07:00", "05:00"));
        Assert.Contains("ไม่เท่ากัน", Err("08:00", "08:00", "20:00", "08:00"));
        Assert.Contains("ชั่วโมงเต็ม", Err("08:30", "20:00", "20:00", "08:00"));
        Assert.Contains("DAY", Err("8:00", "20:00", "20:00", "08:00"));
        Assert.Contains("DAY", Err(null, "24:00", "20:00", "08:00"));
        Assert.Contains("1-50", Err("08:00", "20:00", "20:00", "08:00", " "));
        Assert.Contains("1-50", Err("08:00", "20:00", "20:00", "08:00", new string('a', 51)));
        Assert.NotNull(OeeShifts.Parse(null).Error);
        Assert.NotNull(OeeShifts.Parse(new OeeShiftInput[] { null }).Error);
        Assert.Contains("ซ้ำ", OeeShifts.Parse(new OeeShiftInput[] { new("DAY", "a", "08:00", "20:00"), new("day", "b", "20:00", "08:00") }).Error);
        Assert.Contains("ครบ", OeeShifts.Parse(new OeeShiftInput[] { new("DAY", "a", "08:00", "20:00") }).Error);
    }

    // ---------- slice of a seeded window ----------
    private static Dim NewDim(int machines = 1)
    {
        var d = new Dim
        {
            Machines = Enumerable.Range(1, machines).Select(i => new Mach($"1-{i}", 1, i, $"M{i}", 1)).ToList(),
            Stops = new() { [0] = ("RUN", "#0"), [4] = ("BREAK DOWN", "#1"), [18] = ("POWER OFF", "#2") }, NgNames = new(), Parts = new(), Jobs = new(), Current = new(),
            LastCt = new(), JobCt = new(StringComparer.OrdinalIgnoreCase), Cav = new(StringComparer.OrdinalIgnoreCase), Breaks = new()
        };
        d.ByKey = d.Machines.ToDictionary(m => m.Key);
        foreach (var m in d.Machines) { d.JobCt["J1|" + m.Key] = 10; d.Cav["J1|" + m.Key] = 1; }
        return d;
    }

    private static Win NewWin(Dim dim, int days, OeeShiftSet sh, DateTime? from = null)
    {
        var f = (from ?? D).AddHours(sh.DayStart);
        var w = new Win { From = f, To = f.AddDays(days), DayStart = sh.DayStart, Ng = new() };
        foreach (var m in dim.Machines)
        {
            var rows = w.States[m.Key] = new();
            // 50 min run / 10 min stop from 30 min before the window: one row crosses every full hour
            for (var t = f.AddMinutes(-30); t < w.To; t = t.AddHours(1))
            {
                rows.Add(new St { Ip = 1, Id = m.Id, S = t, E = t.AddMinutes(50), Code = 0, Job = "J1" });
                rows.Add(new St { Ip = 1, Id = m.Id, S = t.AddMinutes(50), E = t.AddHours(1), Code = 4, Job = "J1" });
            }
            for (var t = f; t < w.To; t = t.AddHours(1)) w.Slots[(m.Key, t)] = (360, 100 + t.Hour, null);
            for (var t = f.AddMinutes(5); t < w.To; t = t.AddHours(5)) w.Ng.Add(new NgRow { Ip = 1, Id = m.Id, T = t, Job = "J1", Code = "N1", Qty = 2 });
        }
        BuildFacts(dim, w);
        return w;
    }

    [Fact]
    public void Slice_splits_a_row_on_the_shift_edge_and_leaves_the_window_alone()
    {
        var dim = NewDim(); var w = NewWin(dim, 2, Std);
        var edge = w.States["1-1"].Single(r => r.S == D.AddHours(19.5));   // 19:30 - 20:20 RUN
        int rows = w.States["1-1"].Count, slots = w.Slots.Count;
        var day = Slice(dim, w, Std, "day"); var night = Slice(dim, w, Std, "night");

        Assert.Equal(D.AddHours(20), day.States["1-1"].Single(r => r.S == D.AddHours(19.5)).E);
        Assert.Equal(D.AddHours(20).AddMinutes(20), night.States["1-1"].First().E);
        Assert.Equal(D.AddHours(20), night.States["1-1"].First().S);
        Assert.All(day.States["1-1"], r => Assert.True(r.S.Hour is >= 8 and < 20));
        Assert.Equal(D.AddHours(19.5).AddMinutes(50), edge.E);
        Assert.Equal((rows, slots), (w.States["1-1"].Count, w.Slots.Count));
        Assert.Same(day, Slice(dim, w, Std, "day"));   // reused, not cut twice
    }

    [Fact]
    public void Day_plus_night_is_the_whole_day()
    {
        foreach (var sh in new[] { Std, new OeeShiftSet(6, 18, 18, 6) })
        {
            var dim = NewDim(); var w = NewWin(dim, 3, sh);
            var all = Acc.Sum(w.Facts.Values);
            var parts = new[] { "day", "night" }.Select(s => Acc.Sum(Slice(dim, w, sh, s).Facts.Values)).ToList();
            Assert.True(parts.All(p => p.Pcs > 0 && p.Ng > 0 && p.Run > 0));
            Assert.Equal((all.Pcs, all.Ng, all.Run, all.Planned), (parts.Sum(p => p.Pcs), parts.Sum(p => p.Ng), parts.Sum(p => p.Run), parts.Sum(p => p.Planned)));
            Assert.Equal(all.Ideal, parts.Sum(p => p.Ideal), 6);
            Assert.Equal(3, w.ActiveDays.Count);
        }
    }

    [Fact]
    public void Machine_idle_for_a_whole_shift_does_not_count_in_that_shift()
    {
        var dim = NewDim(); var w = new Win { From = D.AddHours(8), To = D.AddHours(32), Ng = new() };
        w.States["1-1"] = new() { new St { S = D.AddHours(8), E = D.AddHours(20), Code = 0, Job = "J1" }, new St { S = D.AddHours(20), E = D.AddHours(32), Code = 4, Job = "J1" } };
        BuildFacts(dim, w);
        Assert.Single(Slice(dim, w, Std, "day").ActiveDays);
        Assert.Empty(Slice(dim, w, Std, "night").ActiveDays);
    }

    [Fact]
    public void Running_shift_leaves_run_without_reported_pieces_out_of_P()
    {
        // NIGHT started 20:00, now 21:50: pieces of 20-21 landed, 21:00-21:50 RUN not yet
        var dim = NewDim(2); var w = new Win { From = D.AddHours(8), To = D.AddHours(32), Now = D.AddHours(21).AddMinutes(50), Ng = new() };
        w.States["1-1"] = new() { new St { Ip = 1, Id = 1, S = D.AddHours(20), E = D.AddHours(21).AddMinutes(50), Code = 0, Job = "J1" } };
        w.Slots[("1-1", D.AddHours(20))] = (360, 360, null); w.PcsAt["1-1"] = D.AddHours(21);
        BuildFacts(dim, w);
        Acc Night() => Acc.Sum(Slice(dim, w, Std, "night").Facts.Values);
        Assert.Equal((6600, 3000), (Night().Run, Night().Late));
        Assert.Equal(1.0, OeeMath.Calc(Night().Run, Night().Planned, Night().IdealSec, Night().Pcs, 0, Night().Run - Night().Late).P);

        // same rows once the day is over: nothing is left out
        var old = new Win { From = w.From, To = w.To, Now = w.To, Ng = new(), States = w.States, PcsAt = w.PcsAt }; BuildFacts(dim, old);
        Assert.Equal(0, Acc.Sum(old.Facts.Values).Late);
    }

    [Fact]
    public void Open_state_is_added_to_a_copy_only()
    {
        // ran since 08:00 without a closed row, 1 h of pieces reported, now 09:30
        var dim = NewDim(); var w = new Win { From = D.AddHours(8), To = D.AddHours(32), Now = D.AddHours(9.5), Ng = new() };
        w.Slots[("1-1", D.AddHours(8))] = (360, 360, null); w.PcsAt["1-1"] = D.AddHours(9);
        BuildFacts(dim, w);
        var r = AddRows(dim, w, new() { ("1-1", new St { Ip = 1, Id = 1, S = D.AddHours(8), E = D.AddHours(9.5), Code = 0, Job = "J1" }) });
        var a = Acc.Sum(Slice(dim, r, Std, "day").Facts.Values);
        Assert.Equal((5400, 1800, 360), (a.Run, a.Late, a.Pcs));
        Assert.Equal("J1", r.Slots[("1-1", D.AddHours(8))].Job);
        Assert.Equal((0, 0), (Acc.Sum(w.Facts.Values).Run, w.States.Count));
    }

    [Fact]
    public void Pieces_per_stroke_guess_is_the_same_in_a_shift_and_the_whole_day()
    {
        var dim = NewDim(); dim.Cav.Clear(); dim.JobCt["J1|1-1"] = 3;
        var w = new Win { From = D.AddHours(8), To = D.AddHours(32), Ng = new() };
        w.States["1-1"] = new() { new St { Ip = 1, Id = 1, S = D.AddHours(8), E = D.AddHours(32), Code = 0, Job = "J1" } };
        foreach (int h in new[] { 8, 9, 10 }) w.Slots[("1-1", D.AddHours(h))] = (2400, 500, null);
        foreach (int h in new[] { 20, 21, 22, 23, 24 }) w.Slots[("1-1", D.AddHours(h))] = (1200, 500, null);
        BuildFacts(dim, w);
        Assert.Equal(Acc.Sum(w.Facts.Values).Ideal, new[] { "day", "night" }.Sum(s => Acc.Sum(Slice(dim, w, Std, s).Facts.Values).Ideal), 6);
    }

    // the cache is seeded, so the service never opens its connection
    private static OeeAnalyticsService Seed(OeeShiftSet sh, DateTime day, int days)
    {
        var dim = NewDim(2);
        Cache["dim|"] = (DateTime.Now, dim);
        var w = NewWin(dim, days, sh, day);
        Cache[$"win|{w.From:yyyyMMddHH}|{w.To:yyyyMMddHH}|{sh.DayStart}"] = (DateTime.Now, w);
        return new OeeAnalyticsService("not-a-connection");
    }

    [Fact]
    public void Dashboard_json_has_the_shift_fields()
    {
        var svc = Seed(Std, D, 2);
        JsonElement Dash(string shift) => JsonSerializer.SerializeToElement(svc.Dashboard(D, D.AddDays(1), null, null, shift, Std, false));
        var all = Dash("all"); var day = Dash("day"); var night = Dash("night");
        long Pcs(JsonElement e) => e.GetProperty("kpi").GetProperty("pcs").GetInt64();

        Assert.Equal(Pcs(all), Pcs(day) + Pcs(night));
        Assert.Equal("{\"from\":\"2026-12-14\",\"to\":\"2026-12-15\",\"shift\":\"day\",\"now\":false}", day.GetProperty("range").GetRawText());
        Assert.Equal(new[] { "day", "night" }, all.GetProperty("shifts").EnumerateArray().Select(x => x.GetProperty("code").GetString()));
        var by = all.GetProperty("byShift").EnumerateArray().ToList();
        Assert.Equal(new[] { Pcs(day), Pcs(night) }, by.Select(x => x.GetProperty("pcs").GetInt64()));
        Assert.Equal(all.GetProperty("byShift").GetRawText(), night.GetProperty("byShift").GetRawText());   // both rows whatever is selected
        Assert.Equal(new[] { "2026-12-14 day", "2026-12-14 night", "2026-12-15 day", "2026-12-15 night" },
            all.GetProperty("trendShift").EnumerateArray().Select(x => x.GetProperty("day").GetString() + " " + x.GetProperty("shift").GetString()));

        long Rows(string kind, string shift) => JsonSerializer.SerializeToElement(svc.Drill(kind, null, D, D.AddDays(1), shift, Std)).GetProperty("rows").GetArrayLength();
        foreach (var kind in new[] { "ok", "ng" }) Assert.Equal(Rows(kind, "all"), Rows(kind, "day") + Rows(kind, "night"));
    }

    [Fact]
    public void Export_has_shift_rows_and_percent_formats_on_the_right_cells()
    {
        var sh = new OeeShiftSet(7, 19, 19, 7); var svc = Seed(sh, D.AddDays(-7), 1);
        using var wb = new ClosedXML.Excel.XLWorkbook(new MemoryStream(svc.Export(D.AddDays(-7), D.AddDays(-7), null, null, "night", sh).Bytes));
        var s = wb.Worksheet("SUMMARY");
        Assert.EndsWith("(19:00 - 07:00)", s.Cell(2, 2).GetString());
        Assert.Equal("NIGHT (กะดึก)", s.Cell(3, 2).GetString());
        Assert.Equal(new[] { "A (AVAILABILITY)", "P (PERFORMANCE)", "Q (QUALITY)", "OEE", "NG %" },
            s.RowsUsed().Where(r => r.Cell(2).Style.NumberFormat.Format == "0.0%").Select(r => r.Cell(1).GetString()));
        Assert.Equal(new[] { "DAY", "NIGHT" }, new[] { 2, 3 }.Select(r => wb.Worksheet("BY SHIFT").Cell(r, 1).GetString()));
        Assert.Equal(12 * 2, wb.Worksheet("HOURLY").RowsUsed().Count() - 1);   // 2 machines x 12 night hours
    }
}
