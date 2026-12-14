using System.Globalization;
using System.Text.RegularExpressions;
using ClosedXML.Excel;

namespace Nexus.Services;

public sealed record McsParsedUse(int Row, string FgCode, string FgName, decimal? QtyPerFg, decimal? BlankKg, decimal? LengthMm, decimal? LifetimeQty);

public sealed class McsParsedMaterial
{
    public int Row; public string Code, Name, Spec, Unit, Supplier, GroupName, Problem;   // Problem = Thai reason, row is INVALID
    public decimal? OD, ID, T, StickLengthMm, PriceThb, PriceUsd, MinLotKg, LotSize, StockDays;
    public List<McsParsedUse> Uses = new();
}

// FgBy = which Nexus.Parts column the FG codes of the file are matched on: PARTA (A123-12345) or PARTNUMBER (customer part no.)
public sealed record McsParsedFile(string Family, string Sheet, string FgBy, List<McsParsedMaterial> Materials, int SkippedFg);

// Reads the purchasing team's Excel layouts (PLAN-mcs.md section 1; layouts checked on the Dec'26 files): material rows + the FG child rows under them.
// Pure (workbook in, rows out): no DB. Cached values of formulas are used (the files link to other workbooks, never recalculated here).
public static class McsImportParser
{
    private static readonly Regex Header = new(@"^[A-Za-z]{2}\d{2}-", RegexOptions.Compiled);
    private static readonly Regex StickCode = new(@"^D[A-Z]\d{2}-\d{4}-\d{4}$", RegexOptions.Compiled);

    public static McsParsedFile Parse(string family, XLWorkbook wb)
    {
        var sheets = wb.Worksheets.ToList();
        if (sheets.Count == 0) throw new InvalidOperationException("ไม่พบชีตในไฟล์");
        switch (family)
        {
            case "CPN": return Cpn(Pick(sheets, "componentpart"));
            case "COIL": return Coil(sheets.First());
            case "PIPE": return Stick("PIPE", sheets.First(), "B", "C", "D", "F", null, "J", "N", "M", "K", "L", "V", "W", "Z");
            case "SUS": return Stick("SUS", Pick(sheets, "stainless"), "B", null, "C", "E", "D", "G", "K", "J", "H", "I", "Q", "R", "T");
            case "FSUP": return Fsup(sheets.Last());
            case "GSUP": return Gsup(sheets.Last());
            case "SUBCON": throw new InvalidOperationException("ไฟล์งานจ้างทำยังนำเข้าไม่ได้: ในไฟล์ไม่มีรหัส CH CODE (PART A) ของ FG จึงจับคู่กับ Parts ไม่ได้ - กรุณาแจ้ง Admin");
            default: throw new InvalidOperationException("กลุ่มวัสดุไม่ถูกต้อง");
        }
    }

    // sheet whose name (spaces removed, lower case) contains the key, else the first sheet
    private static IXLWorksheet Pick(List<IXLWorksheet> s, string key) =>
        s.FirstOrDefault(x => x.Name.Replace(" ", "").ToLowerInvariant().Contains(key)) ?? s.First();

    // ---------------------------------------------------------------- cell helpers
    private static int C(string col) => XLHelper.GetColumnNumberFromLetter(col);

    private static XLCellValue V(IXLWorksheet ws, int r, string col)
    {
        var c = ws.Cell(r, C(col));
        return c.HasFormula ? c.CachedValue : c.Value;
    }

    public static string S(IXLWorksheet ws, int r, string col)
    {
        var v = V(ws, r, col);
        if (v.IsBlank || v.IsError) return "";
        if (v.IsText) return v.GetText().Trim();
        if (v.IsNumber) return v.GetNumber().ToString("0.######", CultureInfo.InvariantCulture);
        return v.ToString().Trim();
    }

    public static decimal? N(IXLWorksheet ws, int r, string col)
    {
        var v = V(ws, r, col);
        double d;
        if (v.IsNumber) d = v.GetNumber();
        else if (v.IsText && double.TryParse(v.GetText().Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var t)) d = t;
        else return null;
        return double.IsNaN(d) || double.IsInfinity(d) || Math.Abs(d) > 1e12 ? null : (decimal)Math.Round(d, 6);
    }

    private static bool IsNo(IXLWorksheet ws, int r) => N(ws, r, "A") is > 0;
    private static bool NoFg(string s) => s == "" || s == "0" || s == "-" || s.StartsWith('#');
    private static int Last(IXLWorksheet ws) => ws.LastRowUsed()?.RowNumber() ?? 0;

    // ---------------------------------------------------------------- COMPONENT PART: A = no, B = customer, C = part no, F = name, G = price, BP = component code, BW = lot, BN = supplier, BE = stock days; child D = FG, H = qty/FG
    private static McsParsedFile Cpn(IXLWorksheet ws)
    {
        var l = new List<McsParsedMaterial>(); McsParsedMaterial cur = null; int skipped = 0, last = Last(ws);
        for (int r = 4; r <= last; r++)
        {
            if (IsNo(ws, r))
            {
                cur = new McsParsedMaterial { Row = r, Code = S(ws, r, "BP"), Name = S(ws, r, "F"), Spec = S(ws, r, "C"), Supplier = S(ws, r, "BN"),
                                              PriceThb = N(ws, r, "G"), LotSize = N(ws, r, "BW"), StockDays = N(ws, r, "BE") };
                l.Add(cur); continue;
            }
            if (cur == null) continue;
            string fg = S(ws, r, "D");
            if (NoFg(fg)) { if (S(ws, r, "H") != "") skipped++; continue; }
            if (cur.Code == "") cur.Code = S(ws, r, "E");
            cur.Uses.Add(new McsParsedUse(r, fg, S(ws, r, "F"), N(ws, r, "H"), null, null, null));
        }
        return Done("CPN", ws, "PARTA", l, skipped);
    }

    // ---------------------------------------------------------------- COIL / SHEET: C = coil code (CC01-8000-0002), D = spec, E = size, Z = price/kg; child Q = FG, R = name, S = blank kg
    private static McsParsedFile Coil(IXLWorksheet ws)
    {
        var l = new List<McsParsedMaterial>(); McsParsedMaterial cur = null; int skipped = 0, last = Last(ws);
        for (int r = 4; r <= last; r++)
        {
            string code = S(ws, r, "C");
            if (Header.IsMatch(code))
            {
                cur = new McsParsedMaterial { Row = r, Code = code, Spec = S(ws, r, "D"), T = N(ws, r, "E"), Unit = "KG", PriceThb = N(ws, r, "Z"),
                                              Name = $"{S(ws, r, "D")} {S(ws, r, "E")} {S(ws, r, "F")}".Trim() };
                l.Add(cur); continue;
            }
            if (cur == null) continue;
            string fg = S(ws, r, "Q");
            if (NoFg(fg)) { if (S(ws, r, "S") != "") skipped++; continue; }
            cur.Uses.Add(new McsParsedUse(r, fg, S(ws, r, "R"), 1m, N(ws, r, "S"), null, null));
        }
        return Done("COIL", ws, "PARTA", l, skipped);
    }

    // ---------------------------------------------------------------- PIPE / STAINLESS: a block starts at a numbered row (A); material rows (source / stick length / price) and FG rows are interleaved below it
    private static McsParsedFile Stick(string family, IXLWorksheet ws, string spec, string spec2, string od, string t, string id, string supplier, string stick, string minLot, string usd, string thb,
                                       string fgCol, string nameCol, string lenCol)
    {
        var l = new List<McsParsedMaterial>(); McsParsedMaterial cur = null; int skipped = 0, last = Last(ws), lastCol = ws.LastColumnUsed()?.ColumnNumber() ?? 0;
        var byCode = new Dictionary<string, McsParsedMaterial>(StringComparer.OrdinalIgnoreCase);
        // same code again: same SPEC / size = the same material (its FG rows join the first block); different SPEC = INVALID row
        void Close()
        {
            if (cur == null) return;
            if (cur.Code == "") { cur.Code = $"{cur.Spec} {cur.OD:0.###}x{cur.T:0.###}".Trim(); }
            if (!byCode.TryGetValue(cur.Code, out var first)) { byCode[cur.Code] = cur; return; }
            if (first.Spec == cur.Spec && first.OD == cur.OD && first.T == cur.T)
            {
                first.Uses.AddRange(cur.Uses);
                first.Supplier ??= cur.Supplier; first.StickLengthMm ??= cur.StickLengthMm; first.MinLotKg ??= cur.MinLotKg; first.PriceUsd ??= cur.PriceUsd; first.PriceThb ??= cur.PriceThb;
                l.Remove(cur);
            }
            else cur.Problem = $"รหัส '{cur.Code}' ซ้ำกับแถว {first.Row} แต่ SPEC / ขนาดต่างกัน";
        }
        for (int r = 4; r <= last; r++)
        {
            if (IsNo(ws, r) && S(ws, r, spec) != "")
            {
                Close();
                string s2 = spec2 == null ? "" : S(ws, r, spec2);
                cur = new McsParsedMaterial { Row = r, Code = "", Spec = (S(ws, r, spec) + (s2 == "" ? "" : " " + s2)).Trim(), Unit = "KG", OD = N(ws, r, od), T = N(ws, r, t), ID = id == null ? null : N(ws, r, id) };
                cur.Name = cur.Spec;
                if (cur.ID == null && cur.OD.HasValue && cur.T.HasValue) cur.ID = cur.OD - 2 * cur.T;
                l.Add(cur);
            }
            if (cur == null) continue;
            // stick code (DK01-1000-0019 / DH02-0500-0003) sits far right of the block
            if (cur.Code == "") for (int c = 100; c <= lastCol; c++) { var v = ws.Cell(r, c).Value; if (v.IsText && StickCode.IsMatch(v.GetText().Trim())) { cur.Code = v.GetText().Trim(); break; } }
            if (cur.Supplier == null && S(ws, r, supplier) != "") cur.Supplier = S(ws, r, supplier);
            if (cur.StickLengthMm == null && N(ws, r, stick) is > 0) cur.StickLengthMm = N(ws, r, stick);
            if (cur.MinLotKg == null && N(ws, r, minLot) is > 0) cur.MinLotKg = N(ws, r, minLot);
            if (cur.PriceUsd == null && N(ws, r, usd) is > 0) cur.PriceUsd = N(ws, r, usd);
            if (cur.PriceThb == null && N(ws, r, thb) is > 0) cur.PriceThb = N(ws, r, thb);
            string fg = S(ws, r, fgCol);
            if (fg == "") continue;
            if (NoFg(fg)) { skipped++; continue; }
            cur.Uses.Add(new McsParsedUse(r, fg, S(ws, r, nameCol), 1m, null, N(ws, r, lenCol), null));
        }
        Close();
        return Done(family, ws, "PARTA", l, skipped);
    }

    // ---------------------------------------------------------------- FACTORY SUPPLIES (A3): last sheet = current month. group row A = "1: SPOT CAP TIP"; item row A = no, C = ERP code, D = name; child B = sub no, E = customer part no, H = qty/part, I = lifetime
    private static McsParsedFile Fsup(IXLWorksheet ws)
    {
        var l = new List<McsParsedMaterial>(); McsParsedMaterial cur = null; string group = null; int skipped = 0, last = Last(ws);
        for (int r = 4; r <= last; r++)
        {
            string a = S(ws, r, "A");
            if (IsNo(ws, r) && S(ws, r, "C") != "")
            {
                cur = new McsParsedMaterial { Row = r, Code = S(ws, r, "C"), Name = S(ws, r, "D"), GroupName = group };
                l.Add(cur); continue;
            }
            if (a != "" && N(ws, r, "A") == null) { int i = a.IndexOf(':'); group = (i >= 0 ? a[(i + 1)..] : a).Trim(); cur = null; continue; }
            if (cur == null || S(ws, r, "B") == "") continue;
            string fg = S(ws, r, "E");
            if (NoFg(fg)) { skipped++; continue; }
            cur.Uses.Add(new McsParsedUse(r, fg, S(ws, r, "F"), N(ws, r, "H"), null, null, N(ws, r, "I")));
        }
        return Done("FSUP", ws, "PARTNUMBER", l, skipped);
    }

    // ---------------------------------------------------------------- GENERAL SUPPLIES (A4): last sheet; item row A = no, B = code, C = name, D = lot text. No FG list (history only)
    private static McsParsedFile Gsup(IXLWorksheet ws)
    {
        var l = new List<McsParsedMaterial>(); string group = null; int last = Last(ws);
        for (int r = 6; r <= last; r++)
        {
            string a = S(ws, r, "A");
            if (IsNo(ws, r) && S(ws, r, "B") != "") l.Add(new McsParsedMaterial { Row = r, Code = S(ws, r, "B"), Name = S(ws, r, "C"), Spec = S(ws, r, "D"), GroupName = group });
            else if (a != "" && N(ws, r, "A") == null) group = a;
        }
        return Done("GSUP", ws, "PARTA", l, 0);
    }

    private static McsParsedFile Done(string family, IXLWorksheet ws, string by, List<McsParsedMaterial> l, int skipped)
    {
        l.RemoveAll(m => m.Code == "" && m.Uses.Count == 0 && m.Name == "");
        foreach (var m in l) { m.Code ??= ""; m.Name ??= ""; m.Spec ??= ""; }
        return new McsParsedFile(family, ws.Name, by, l, skipped);
    }
}
