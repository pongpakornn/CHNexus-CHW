namespace Nexus.Services;

// Pure calculation rules for CIMS > STOCK INTELLIGENCE (no DB) - see PLAN-stock-intel.md section 6
public static class StockIntelRules
{
    // one scan this big is a barcode scanned into the qty box (10 Nov: 33,030,021 / 63,060,047), never a real move; largest real scan so far = 3,672.
    // Such scans stay in the DB untouched but are left out of IN / OUT / movement charts and listed as SUSPECT SCANS.
    // shortcut: fixed limit, move to a per-stock setting if a stock ever moves 100,000+ pcs in one scan
    public const decimal SuspectQty = 100000m;
    public static bool Suspect(decimal qty) => qty >= SuspectQty;

    // view StockStatus -> screen status (นนท์ 2026-11-30): OVER = above MAX (dark green), HEALTHY = above MIN (green),
    // LOW = exactly at MIN (yellow, label AT MIN), CRITICAL = below MIN / out of stock (red, label UNDER MIN)
    public static string Status(string viewStatus, decimal qty, decimal min) => viewStatus switch
    {
        "NORMAL_GOOD" => min > 0 && qty == min ? "LOW" : "HEALTHY",
        "OVER_MAX" => "OVER",
        "UNDER_MIN" or "OUT_OF_STOCK" => "CRITICAL",
        _ => "NO_CONFIG"
    };

    // part keys making the top 80% of OUT qty (parts with OUT only); the part that crosses 80% is included
    public static HashSet<T> FastSet<T>(IEnumerable<(T Key, decimal Out)> parts)
    {
        var list = parts.Where(p => p.Out > 0).OrderByDescending(p => p.Out).ToList();
        decimal total = list.Sum(p => p.Out), acc = 0;
        var fast = new HashSet<T>();
        foreach (var p in list)
        {
            if (acc >= total * 0.8m) break;
            fast.Add(p.Key); acc += p.Out;
        }
        return fast;
    }

    public static string Move(decimal outQty, bool fast, bool stockHasOut) =>
        !stockHasOut ? "NO_DATA" : outQty <= 0 ? "NON" : fast ? "FAST" : "SLOW";

    // qty < min: (max - qty) rounded up to a whole box; no max = refill up to min; display only
    public static decimal Reorder(decimal qty, decimal min, decimal max, decimal box)
    {
        if (min <= 0 || qty >= min) return 0;
        decimal need = Math.Max((max > 0 ? max : min) - qty, 0);
        return box > 0 ? Math.Ceiling(need / box) * box : need;
    }

    // first matching rule wins (Thai text)
    public static string Suggestion(string status, string move, decimal qty, decimal excess, decimal reorder, int minIncidents, int? daysIdle)
    {
        if (status == "NO_CONFIG" && qty > 0) return "ตั้งค่า MAX / MIN";
        if (status == "OVER" && minIncidents == 0 && (move == "SLOW" || move == "NON")) return $"ลด MAX (เกิน {excess:0.##})";
        if (minIncidents >= 2) return $"เพิ่ม MIN (ต่ำกว่า MIN ซ้ำ {minIncidents} ครั้ง)";
        if (status == "CRITICAL") return $"สั่งเติม {reorder:0.##}";
        if (status == "LOW") return "ถึง MIN แล้ว เตรียมสั่งเติม";
        if (move == "NON" && qty > 0) return $"ไม่เคลื่อนไหว {daysIdle?.ToString() ?? "-"} วัน ตรวจสอบการใช้งาน";
        return null;
    }

    // "<base> · detail" / "<base> ? 500": longest ReasonText prefix, else text before the first separator
    public static string BaseReason(string reason, IEnumerable<string> known)
    {
        string r = (reason ?? "").Trim();
        var hit = known.Where(k => !string.IsNullOrWhiteSpace(k) && r.StartsWith(k.Trim(), StringComparison.OrdinalIgnoreCase)).OrderByDescending(k => k.Length).FirstOrDefault();
        if (hit != null) return hit.Trim();
        int i = r.IndexOfAny(new[] { '·', '?', '|', '\n' });
        return (i > 0 ? r[..i] : r).Trim();
    }

    // quick assert-based check, called by the unit test
    public static void SelfCheck()
    {
        void Ok(bool c, string m) { if (!c) throw new InvalidOperationException("StockIntelRules: " + m); }
        Ok(Status("UNDER_MIN", 9, 10) == "CRITICAL" && Status("NORMAL_GOOD", 10, 10) == "LOW" && Status("NORMAL_GOOD", 11, 10) == "HEALTHY" && Status("NORMAL_GOOD", 0, 0) == "HEALTHY", "status split");
        Ok(Suggestion("LOW", "SLOW", 10, 0, 0, 0, 1) == "ถึง MIN แล้ว เตรียมสั่งเติม", "suggest at min");
        var f = FastSet(new[] { ("a", 70m), ("b", 20m), ("c", 10m), ("z", 0m) });
        Ok(f.SetEquals(new[] { "a", "b" }), "fast 80%");
        Ok(Move(0, false, true) == "NON" && Move(0, false, false) == "NO_DATA" && Move(5, false, true) == "SLOW", "move");
        Ok(Reorder(10, 50, 120, 30) == 120 && Reorder(60, 50, 120, 30) == 0, "reorder");
        Ok(Suggestion("OVER", "NON", 5, 3, 0, 0, 9) == "ลด MAX (เกิน 3)", "suggest over");
        Ok(Suspect(33030021m) && !Suspect(3672m), "suspect scan");
        Ok(BaseReason("รอ Order · x", new[] { "รอ", "รอ Order" }) == "รอ Order" && BaseReason("Check ? 500", new string[0]) == "Check", "reason");
    }
}
