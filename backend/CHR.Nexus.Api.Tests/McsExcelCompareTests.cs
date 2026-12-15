using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// Engine vs the purchasing team's Excel, row by row (inputs = the file's own cells, output = our numbers next to the file's).
// Runs only when MCS_EXCEL_DIR (folder with the Dec'26 .xlsx files) and MCS_COMPARE_OUT (markdown file to write) are set; otherwise a no-op.
public class McsExcelCompareTests
{
    private const int Rows = 10;
    private static readonly string Dir = Environment.GetEnvironmentVariable("MCS_EXCEL_DIR");
    private static readonly string Out = Environment.GetEnvironmentVariable("MCS_COMPARE_OUT");

    private static decimal N(IXLWorksheet ws, int r, string col) => McsImportParser.N(ws, r, col) ?? 0;
    private static string S(IXLWorksheet ws, int r, string col) => McsImportParser.S(ws, r, col);
    private static string Col(string c, int add) => XLHelper.GetColumnLetterFromNumber(XLHelper.GetColumnNumberFromLetter(c) + add);
    private static IXLWorksheet Sheet(string fileLike, string sheet)
    {
        var f = Directory.GetFiles(Dir, "*.xlsx").First(x => Path.GetFileName(x).Contains(fileLike, StringComparison.OrdinalIgnoreCase) && !x.Contains("Open PO") && !x.Contains("BL.") && !x.Contains("~$"));
        var wb = new XLWorkbook(f);
        return wb.Worksheets.FirstOrDefault(w => w.Name.Trim().Equals(sheet, StringComparison.OrdinalIgnoreCase)) ?? wb.Worksheets.Last();
    }

    private sealed class Tally { public int Match, Diff; }
    private static string Cmp(Tally t, decimal ours, decimal excel, decimal tol = 0.01m)
    {
        bool ok = Math.Abs(ours - excel) <= tol;
        if (ok) t.Match++; else t.Diff++;
        return ok ? $"{ours:0.##}" : $"**{ours:0.##} vs {excel:0.##}**";
    }

    [Fact]
    public void Compare_engine_with_excel()
    {
        if (string.IsNullOrEmpty(Dir) || string.IsNullOrEmpty(Out) || !Directory.Exists(Dir)) return;
        var md = new StringBuilder("# MCS engine vs Excel (Dec'26 files)\n\nCell = our value; **ours vs Excel** = mismatch. Inputs (stock, receipts, FG qty) are the file's own cells.\n\n");
        var sum = new List<string>();
        Cpn(md, sum); Coil(md, sum); Stick(md, sum, "PIPE"); Stick(md, sum, "SUS"); Fsup(md, sum); Gsup(md, sum);
        md.Insert(md.ToString().IndexOf("Cell =", StringComparison.Ordinal), "## Summary\n" + string.Join("\n", sum) + "\n\n");
        File.WriteAllText(Out, md.ToString(), new UTF8Encoding(false));
    }

    // CPN: material row = A numeric; children AF/AJ/AN = component qty months 1-3; PO AH/AL; lot BW; stock days BE; k AA
    private static void Cpn(StringBuilder md, List<string> sum)
    {
        var ws = Sheet("Component  Part Dec'26-New", "Component  Part"); var t = new Tally();
        md.Append("## COMPONENT PART (Dec'26-New)\n| row | code | need m1..m6 | remain m1..m6 | order m3..m6 |\n|---|---|---|---|---|\n");
        int last = ws.LastRowUsed().RowNumber(), done = 0;
        for (int r = 4; r <= last && done < Rows; r++)
        {
            if (!(McsImportParser.N(ws, r, "A") is > 0)) continue;
            var kids = new List<decimal?[]>();
            for (int k = r + 1; k <= last && !(McsImportParser.N(ws, k, "A") is > 0); k++)
                if (S(ws, k, "AF") != "" || S(ws, k, "AJ") != "") kids.Add(new decimal?[] { N(ws, k, "AF"), N(ws, k, "AJ"), N(ws, k, "AN"), null, null, null });
            var need = Enumerable.Range(0, 6).Select(i => kids.Select(McsEngine.FillAvg3).Sum(c => c[i])).ToArray();
            decimal kf = McsImportParser.N(ws, r, "AA") ?? 1, lot = N(ws, r, "BW"), sd = McsImportParser.N(ws, r, "BE") ?? 20;
            var p = McsEngine.Run(N(ws, r, "AD"), need, new[] { N(ws, r, "AH"), N(ws, r, "AL"), 0, 0, 0, 0 }, kf, sd, 25, x => McsEngine.Ceiling(x, lot));
            string[] needC = { "AF", "AJ", "AN", "AR", "AV", "AZ" }, remC = { "AI", "AM", "AQ", "AU", "AY", "BC" }, ordC = { "AP", "AT", "AX", "BB" };
            md.Append($"| {r} | {S(ws, r, "BP")} | {string.Join(" / ", needC.Select((c, i) => Cmp(t, need[i], N(ws, r, c), 0.5m)))} | {string.Join(" / ", remC.Select((c, i) => Cmp(t, p.Remain[i], N(ws, r, c), 0.5m)))} | {string.Join(" / ", ordC.Select((c, i) => Cmp(t, p.Order[i + 2], N(ws, r, c), 0.5m)))} |\n");
            done++;
        }
        sum.Add($"- CPN: {t.Match} match / {t.Diff} mismatch");
        md.Append('\n');
    }

    // COIL: material row C = coil code; children Q = FG, S = blank kg, qty at AE + 6i; material need AF + 6i, receipt AH + 6i (typed), closing remain AJ + 6i
    private static void Coil(StringBuilder md, List<string> sum)
    {
        var ws = Sheet("Steel ( CoilSheet)", "Dec'26"); var t = new Tally(); var hdr = new Regex(@"^[A-Za-z]{2}\d{2}-");
        md.Append("## STEEL COIL / SHEET (Dec'26)\n| row | code | need m1..m5 | remain m1..m5 |\n|---|---|---|---|\n");
        int last = ws.LastRowUsed().RowNumber(), done = 0;
        for (int r = 4; r <= last && done < Rows; r++)
        {
            if (!hdr.IsMatch(S(ws, r, "C"))) continue;
            var need = new decimal[5]; var po = new decimal[5];
            for (int k = r + 1; k <= last && !hdr.IsMatch(S(ws, k, "C")) && !(McsImportParser.N(ws, k, "B") is > 0); k++)
                for (int i = 0; i < 5; i++) need[i] += N(ws, k, Col("AE", 6 * i)) * N(ws, k, "S");
            for (int i = 0; i < 5; i++) po[i] = N(ws, r, Col("AH", 6 * i));
            var p = McsEngine.Run(N(ws, r, "AD"), need, po, 1, 20, 25, _ => 0m);
            md.Append($"| {r} | {S(ws, r, "C")} | {string.Join(" / ", need.Select((x, i) => Cmp(t, x, N(ws, r, Col("AF", 6 * i)))))} | {string.Join(" / ", p.Remain.Select((x, i) => Cmp(t, x, N(ws, r, Col("AJ", 6 * i)))))} |\n");
            done++;
        }
        sum.Add($"- COIL: {t.Match} match / {t.Diff} mismatch");
        md.Append('\n');
    }

    // PIPE: block = numbered row (OD D, T F); FG rows V = CH CODE, Z = length, qty AE/AL/AS; need AF/AM/AT; rec AI/AP/AW; remain AK/AR/AY
    // SUS : OD C, T E; FG rows Q, T = length, qty W/AD/AK; need X/AE/AL; rec Z/AG/AN; remain AC/AJ/AR
    private static void Stick(StringBuilder md, List<string> sum, string fam)
    {
        bool sus = fam == "SUS";
        var ws = sus ? Sheet("Stainless-Dec'26", "Stainless Pipe") : Sheet("Steel pipe Dec'26", "STEEL-PIPE");
        string od = sus ? "C" : "D", th = sus ? "E" : "F", fg = sus ? "Q" : "V", len = sus ? "T" : "Z", stock = sus ? "V" : "AD";
        string[] qty = sus ? new[] { "W", "AD", "AK" } : new[] { "AE", "AL", "AS" }, use = sus ? new[] { "X", "AE", "AL" } : new[] { "AF", "AM", "AT" },
                 rec = sus ? new[] { "Z", "AG", "AN" } : new[] { "AI", "AP", "AW" }, rem = sus ? new[] { "AC", "AJ", "AR" } : new[] { "AK", "AR", "AY" };
        decimal dens = sus ? 0.02491m : 0.02466m; var t = new Tally();
        md.Append($"## {(sus ? "STAINLESS" : "STEEL PIPE")} (Dec'26)\n| row | spec | need m1..m3 (kg) | remain m1..m3 |\n|---|---|---|---|\n");
        int last = ws.LastRowUsed().RowNumber(), done = 0;
        for (int r = 4; r <= last && done < Rows; r++)
        {
            if (!(McsImportParser.N(ws, r, "A") is > 0)) continue;
            decimal o = N(ws, r, od), tt = N(ws, r, th);
            var need = new decimal[3];
            for (int k = r; k <= last && (k == r || !(McsImportParser.N(ws, k, "A") is > 0)); k++)
            {
                string code = S(ws, k, fg);
                if (code == "" || code == "0" || McsImportParser.N(ws, k, len) is not > 0) continue;
                decimal kg = McsEngine.KgPerPart(o, tt, N(ws, k, len), dens);
                for (int i = 0; i < 3; i++) need[i] += N(ws, k, qty[i]) * kg;
            }
            var p = McsEngine.Run(N(ws, r, stock), need, rec.Select(c => N(ws, r, c)).ToArray(), 1, 20, 25, _ => 0m);
            md.Append($"| {r} | {S(ws, r, "B")} {o:0.##}x{tt:0.##} | {string.Join(" / ", need.Select((x, i) => Cmp(t, x, N(ws, r, use[i]))))} | {string.Join(" / ", p.Remain.Select((x, i) => Cmp(t, x, N(ws, r, rem[i]))))} |\n");
            done++;
        }
        sum.Add($"- {fam}: {t.Match} match / {t.Diff} mismatch");
        md.Append('\n');
    }

    // FSUP (A3 DEC'26): item row A numeric + C code; children B sub no: qty L/P/T, H qty/part, I lifetime; need M/Q/U; rec N/R/V; remain O/S/W
    private static void Fsup(StringBuilder md, List<string> sum)
    {
        var ws = Sheet("A3 _Dec'26.xlsx", "DEC'26"); var t = new Tally();
        md.Append("## FACTORY SUPPLIES (A3 DEC'26)\n| row | code | need m1..m3 | remain m1..m3 |\n|---|---|---|---|\n");
        int last = ws.LastRowUsed().RowNumber(), done = 0;
        string[] q = { "L", "P", "T" }, nc = { "M", "Q", "U" }, rc = { "N", "R", "V" }, rm = { "O", "S", "W" };
        for (int r = 4; r <= last && done < Rows; r++)
        {
            if (!(McsImportParser.N(ws, r, "A") is > 0) || S(ws, r, "C") == "") continue;
            var need = new decimal[3];
            for (int k = r + 1; k <= last && S(ws, k, "B") != "" && S(ws, k, "C") == ""; k++)
                for (int i = 0; i < 3; i++) need[i] += McsEngine.FsupUse(N(ws, k, q[i]), N(ws, k, "H"), McsImportParser.N(ws, k, "I")) ?? 0;
            var p = McsEngine.Run(N(ws, r, "K"), need, rc.Select(c => N(ws, r, c)).ToArray(), 1, 20, 25, _ => 0m);
            md.Append($"| {r} | {S(ws, r, "C")} | {string.Join(" / ", need.Select((x, i) => Cmp(t, x, N(ws, r, nc[i]))))} | {string.Join(" / ", p.Remain.Select((x, i) => Cmp(t, x, N(ws, r, rm[i]))))} |\n");
            done++;
        }
        sum.Add($"- FSUP: {t.Match} match / {t.Diff} mismatch");
        md.Append('\n');
    }

    // GSUP (A4 Dec'26): weekly stock N = avg(E..H) / 4; next M = J - K + L
    private static void Gsup(StringBuilder md, List<string> sum)
    {
        var ws = Sheet("A4 _Dec'26'.xlsx", "Dec'26"); var t = new Tally();
        md.Append("## GENERAL SUPPLIES (A4 Dec'26, formula only, report = NODATA)\n| row | code | stock/week N | next M |\n|---|---|---|---|\n");
        int last = ws.LastRowUsed().RowNumber(), done = 0;
        for (int r = 6; r <= last && done < Rows; r++)
        {
            if (!(McsImportParser.N(ws, r, "A") is > 0) || S(ws, r, "B") == "") continue;
            decimal wk = McsEngine.GsupWeekly(new[] { N(ws, r, "E"), N(ws, r, "F"), N(ws, r, "G"), N(ws, r, "H") });
            var p = McsEngine.Run(N(ws, r, "J"), new[] { N(ws, r, "K") }, new[] { N(ws, r, "L") }, 1, 0, 25, _ => 0m);
            md.Append($"| {r} | {S(ws, r, "B")} | {Cmp(t, wk, N(ws, r, "N"))} | {Cmp(t, p.Remain[0], N(ws, r, "M"))} |\n");
            done++;
        }
        sum.Add($"- GSUP: {t.Match} match / {t.Diff} mismatch");
        md.Append('\n');
    }
}
