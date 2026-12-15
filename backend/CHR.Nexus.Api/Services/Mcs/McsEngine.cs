namespace Nexus.Services;

// MCS report engine (PLAN-mcs.md "Slice 2 v2"): pure functions, numbers in -> month cells out. No DB, unit tested with real Excel rows.
// Formulas follow the purchasing team's Excel (analysis 2026-12-15); Excel hand edits / bugs are NOT copied (see McsEngineTests).
public static class McsEngine
{
    public const int FirmMonths = 2;   // CPN: months 1-2 receive only POs (AH / AL), the order rule starts at month 3 (AP = CEILING(...))

    public sealed record Plan(decimal[] Need, decimal[] Receive, decimal[] Order, decimal[] Remain);   // Remain = month-end balance

    // Excel CEILING(ROUNDUP(x, 0), step): step null / 0 = whole units only
    public static decimal Ceiling(decimal x, decimal? step)
    {
        if (x <= 0) return 0;
        x = Math.Ceiling(x);
        return step is > 0 ? Math.Ceiling(x / step.Value) * step.Value : x;
    }

    // CPN months without forecast: average of the 3 months before it (rolling, so filled months feed the next ones) - Excel AR5 = AVERAGE(AF5, AJ5, AN5)
    public static decimal[] FillAvg3(decimal?[] v)
    {
        var r = new decimal[v.Length];
        for (int i = 0; i < v.Length; i++)
        {
            if (v[i].HasValue) { r[i] = v[i].Value; continue; }
            int n = Math.Min(3, i);
            r[i] = n == 0 ? 0 : r.Skip(i - n).Take(n).Sum() / n;
        }
        return r;
    }

    // need after the horizon = average of the last 4 months (Excel BD4 = AVERAGE(AZ4, AV4, AR4, AN4))
    public static decimal NextAvg(decimal[] need)
    {
        int n = Math.Min(4, need.Length);
        return n == 0 ? 0 : need.Skip(need.Length - n).Sum() / n;
    }

    // pipe / stainless kg per piece: (OD - T) x T x length x density / 1000  (steel 0.02466, stainless 0.02491)
    public static decimal KgPerPart(decimal od, decimal t, decimal lengthMm, decimal density) => (od - t) * t * lengthMm * density / 1000m;

    // stainless order: sticks = CEILING.MATH(kg / kg-per-stick, 50)
    public static decimal SusSticks(decimal kg, decimal kgPerStick, decimal round)
    {
        if (kg <= 0 || kgPerStick <= 0) return 0;
        decimal s = Math.Ceiling(kg / kgPerStick / (round > 0 ? round : 1)) * (round > 0 ? round : 1);
        return s;
    }

    // factory supplies: plan qty x qty/part / lifetime (Excel M6 = L6 * H6 / I6); no lifetime = no number
    public static decimal? FsupUse(decimal planQty, decimal qtyPerPart, decimal? lifetime) =>
        lifetime is > 0 ? planQty * qtyPerPart / lifetime.Value : null;

    // general supplies: stock per week = average of the last 4 months / 4 (Excel N7 = ((E+F+G+H)/4)/4)
    public static decimal GsupWeekly(decimal[] last4) => last4.Length == 0 ? 0 : last4.Sum() / last4.Length / 4m;

    // Month plan (all families): remain(m) = start - need + receive. Receive = known POs; from month FirmMonths+1 an order is added =
    //   CEILING(next need x k + need x k x stockDays / workDays - start, lot) exactly like Excel AP4: known POs of that month are NOT subtracted
    //   (Excel has none there; with a PO due in month 3+ this orders on top of it - see COMPARE.md). round = how an order is rounded (lot / sticks).
    public static Plan Run(decimal stock, decimal[] need, decimal[] po, decimal k, decimal stockDays, decimal workDays, Func<decimal, decimal> round)
    {
        int n = need.Length;
        var rec = new decimal[n]; var ord = new decimal[n]; var rem = new decimal[n];
        decimal start = stock, wd = workDays > 0 ? workDays : 25;
        for (int m = 0; m < n; m++)
        {
            decimal p = po != null && m < po.Length ? po[m] : 0;
            if (m >= FirmMonths)
            {
                decimal next = m + 1 < n ? need[m + 1] : NextAvg(need);
                decimal req = next * k + need[m] * k * stockDays / wd - start;
                if (req > 0) ord[m] = round(req);
            }
            rec[m] = p + ord[m];
            rem[m] = start - need[m] + rec[m];
            start = rem[m];
        }
        return new Plan(need, rec, ord, rem);
    }

    // NODATA > SHORT (remain below 0 in the horizon) > ORDER (an order is suggested) > OK
    public static string Status(Plan p, bool noData)
    {
        if (noData) return "NODATA";
        if (p.Remain.Any(x => x < 0)) return "SHORT";
        if (p.Order.Any(x => x > 0)) return "ORDER";
        return "OK";
    }
}
