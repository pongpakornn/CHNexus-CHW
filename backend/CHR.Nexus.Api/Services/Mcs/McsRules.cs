using System.Globalization;
namespace Nexus.Services;

// MCS (Material & Costing System, database/nexus/168) - body shapes of the API (camelCase JSON)
public sealed record McsMaterialIn(string Family, string Code, string Name, string Spec, string Unit, decimal? PriceThb, decimal? LotSize, decimal? BoxQty,
                                   decimal? StockDays, string Supplier, string Category, string Origin, bool? IsActive);
public sealed record McsUseIn(int FgPartId, decimal? QtyPerFg, decimal? BlankKg, decimal? LengthMm, decimal? LifetimeQty);

// pure rules (unit tested): rights gate, family whitelist, input ranges. Messages are Thai, meant for the user.
public static class McsRules
{
    public static readonly (string Code, string Name)[] Families =
    {
        ("CPN", "COMPONENT PART"), ("COIL", "STEEL COIL / SHEET"), ("PIPE", "STEEL PIPE"), ("SUS", "STAINLESS"),
        ("SUBCON", "SUBCONTRACT"), ("FSUP", "FACTORY SUPPLIES"), ("GSUP", "GENERAL SUPPLIES")
    };

    public static bool ValidFamily(string f) => f != null && Families.Any(x => x.Code == f);

    // MCS right = Admin, or the Permissions row of that SystemID (never the department: users can edit their own Department in PROFILE)
    public static bool Allowed(bool isAdmin, bool hasRow) => isAdmin || hasRow;

    private static string Len(string s, int max, string label) => (s ?? "").Trim().Length > max ? $"{label} ยาวเกิน {max} ตัวอักษร" : null;
    private static string Range(decimal? v, decimal max, string label) => v.HasValue && (v < 0 || v > max) ? $"{label} ต้องอยู่ระหว่าง 0 ถึง {max:N0}" : null;

    // returns Thai error or null
    public static string CheckMaterial(McsMaterialIn m, bool isNew)
    {
        if (m == null) return "ไม่มีข้อมูล";
        if (isNew && !ValidFamily(m.Family)) return "กลุ่มวัสดุไม่ถูกต้อง";
        if (string.IsNullOrWhiteSpace(m.Code)) return "กรุณากรอกรหัสวัสดุ";
        return Len(m.Code, 60, "รหัสวัสดุ") ?? Len(m.Name, 200, "ชื่อ") ?? Len(m.Spec, 100, "SPEC") ?? Len(m.Unit, 20, "หน่วย")
            ?? Len(m.Supplier, 50, "ผู้ขาย") ?? Len(m.Category, 30, "หมวด")
            ?? (string.IsNullOrWhiteSpace(m.Origin) || m.Origin.Trim() is "IMPORT" or "LOCAL" ? null : "ที่มาต้องเป็น IMPORT หรือ LOCAL")
            ?? Range(m.PriceThb, 1_000_000_000m, "ราคา") ?? Range(m.LotSize, 1_000_000_000m, "LOT") ?? Range(m.BoxQty, 1_000_000_000m, "BOX")
            ?? Range(m.StockDays, 365m, "STOCK DAYS");
    }

    public static string CheckUse(McsUseIn u)
    {
        if (u == null || u.FgPartId <= 0) return "กรุณาเลือก FG";
        return Range(u.QtyPerFg, 1_000_000m, "QTY / FG") ?? Range(u.BlankKg, 100_000m, "BLANK KG") ?? Range(u.LengthMm, 1_000_000m, "LENGTH MM") ?? Range(u.LifetimeQty, 1_000_000_000m, "LIFETIME");
    }

    // API key (camelCase) -> DB key, allowed range
    public static readonly (string Api, string Key, decimal Min, decimal Max)[] SettingDefs =
    {
        ("stockDays", "StockDays", 0, 365), ("workDays", "WorkDays", 1, 31), ("bufferDays", "BufferDays", 0, 31), ("susRound", "SusRound", 1, 1000),
        ("importVat", "ImportVat", 0.5m, 3m), ("importFee", "ImportFee", 0.5m, 3m), ("usdRate", "UsdRate", 1, 1000)
    };

    // report period: from = yyyy-MM (blank = this month), months 1..12 (blank = 6). Returns Thai error or null.
    public static string CheckPeriod(string from, int? months, out DateTime start, out int n)
    {
        var t = DateTime.Today;
        start = new DateTime(t.Year, t.Month, 1); n = months ?? 6;
        if (!string.IsNullOrWhiteSpace(from))
        {
            if (!DateTime.TryParseExact(from.Trim(), "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) || d.Year < 2000 || d.Year > 2100)
                return "เดือนเริ่มต้องเป็นรูปแบบ yyyy-MM";
            start = d;
        }
        return n is < 1 or > 12 ? "จำนวนเดือนต้องอยู่ระหว่าง 1 ถึง 12" : null;
    }

    // all 7 keys required, each within range
    public static string CheckSettings(IReadOnlyDictionary<string, decimal> v)
    {
        foreach (var d in SettingDefs)
        {
            if (v == null || !v.TryGetValue(d.Api, out var x)) return $"ไม่มีค่า {d.Api}";
            if (x < d.Min || x > d.Max) return $"{d.Api} ต้องอยู่ระหว่าง {d.Min} ถึง {d.Max}";
        }
        return null;
    }
}
