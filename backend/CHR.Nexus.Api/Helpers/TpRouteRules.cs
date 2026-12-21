using System.Text.RegularExpressions;

namespace Nexus.Helpers;

// PC › TP-MAN ROUTE pure rules (unit tested, script 200)
public static class TpRouteRules
{
    public static readonly string[] Vehicles = ["FORKLIFT", "TUGGER1", "TUGGER2"];
    public const int MinStops = 2, MaxStops = 60;
    private static readonly Regex Hex = new("^#[0-9a-fA-F]{6}$", RegexOptions.Compiled);

    /// <summary>first Thai error message, or null when the route is valid</summary>
    public static string Check(string name, string vehicle, string color, int? cycleMin, string note, IReadOnlyList<TpStopIn> stops)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 100 || name.Any(char.IsControl)) return "ชื่อเส้นทางต้องมี 1-100 ตัวอักษร";
        if (!Vehicles.Contains(vehicle)) return "ประเภทรถต้องเป็น FORKLIFT / TUGGER1 / TUGGER2";
        if (color == null || !Hex.IsMatch(color)) return "สีต้องเป็นรหัส #RRGGBB";
        if (cycleMin is < 1 or > 480) return "Cycle time ต้องอยู่ระหว่าง 1-480 นาที";
        if (note != null && note.Length > 400) return "หมายเหตุยาวเกิน 400 ตัวอักษร";
        if (stops == null || stops.Count < MinStops || stops.Count > MaxStops) return $"ต้องมีจุดจอด {MinStops}-{MaxStops} จุด";
        foreach (var s in stops)
        {
            if (string.IsNullOrWhiteSpace(s.StopName) || s.StopName.Trim().Length > 60 || s.StopName.Any(char.IsControl)) return "ชื่อจุดจอดต้องมี 1-60 ตัวอักษร";
            if (!double.IsFinite(s.X) || !double.IsFinite(s.Z) || s.X is < -50 or > 400 || s.Z is < -200 or > 200) return "ตำแหน่งจุดจอดอยู่นอกพื้นที่โรงงาน";
            if (s.MapPoint != null && s.MapPoint.Length > 120) return "MapPoint ยาวเกิน 120 ตัวอักษร";
            if (s.DwellSec is < 0 or > 3600) return "เวลาจอดต้องอยู่ระหว่าง 0-3600 วินาที";
        }
        return null;
    }
}

public sealed class TpStopIn
{
    public string StopName { get; set; }
    public double X { get; set; }
    public double Z { get; set; }
    public string MapPoint { get; set; }
    public int? DwellSec { get; set; }
}
