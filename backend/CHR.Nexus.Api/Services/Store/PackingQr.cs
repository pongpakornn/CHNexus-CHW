using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace Nexus.Services;

// MANAGE STOCK > PRINT PACKING card QR (script 151): the CHR box-tag look (StoreFG columns) without W/O lot / running no.
//   "PK:<PART A>  <PART B>  <CUSTOMER>  <QTY>  <QTY>  piece" -> format StorePacking  (MatchBy PARTA)
//   PART A without letters/digits (STORE-WIP "-") -> "PB:<PART B> ..." -> format StorePackingB (MatchBy PARTB)
//   always 6 space-separated fields: StoreFG (8) / StoreWIP (7) never read it, and MatchStart PK: / PB: keeps these formats off FG / WIP labels
public static class PackingQr
{
    public const string MarkA = "PK:", MarkB = "PB:";

    // usable scan key: has a letter/digit and no inner space (the scanner looks the code up as written, "_" would never match)
    private static bool Real(string v) => !string.IsNullOrWhiteSpace(v) && v.Any(char.IsLetterOrDigit) && !v.Trim().Any(char.IsWhiteSpace);

    // one space-free field ("-" when empty) so the column count never moves
    private static string F(string v) => string.IsNullOrWhiteSpace(v) ? "-" : Regex.Replace(v.Trim(), @"[\s;|]+", "_");

    private static string Pad(string v, int w) => v.Length >= w ? v + " " : v.PadRight(w);

    /// <summary>QR text of a packing card · null = the part has neither PART A nor PART B to scan by</summary>
    public static string Text(string partA, string partB, string customer, string packSize)
    {
        string key = Real(partA) ? MarkA + F(partA) : Real(partB) ? MarkB + F(partB) : null;
        if (key == null) return null;
        // the format reads QTY from field 4 and refuses 0 -> no pack size = 1
        decimal q = decimal.TryParse((packSize ?? "").Trim(), NumberStyles.Number, CultureInfo.InvariantCulture, out var d) && d > 0 ? d : 1;
        string qty = q.ToString("0.00", CultureInfo.InvariantCulture);
        return Pad(key, 26) + Pad(F(partB), 18) + Pad(F(customer), 18) + Pad(qty, 15) + Pad(qty, 12) + "piece";
    }
}
