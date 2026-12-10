using ClosedXML.Excel;
using CHR.Nexus.Api.Web;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class PalletBoardTests
{
    private static string W(string p, string d)
    {
        var w = PalletBoardRules.Window(p, DateTime.Parse(d, System.Globalization.CultureInfo.InvariantCulture)).Value;
        return $"{w.From:yyyy-MM-dd}..{w.To:yyyy-MM-dd}";
    }

    [Theory]
    [InlineData("day", "2026-12-31", "2026-12-31..2027-01-01")]
    [InlineData("month", "2026-12-15", "2026-12-01..2027-01-01")]
    [InlineData("month", "2026-02-10", "2026-02-01..2026-03-01")]
    [InlineData("month", "2028-02-10", "2028-02-01..2028-03-01")]   // leap year: Feb 29 is inside
    [InlineData("day", "2028-02-29", "2028-02-29..2028-03-01")]
    [InlineData("year", "2026-06-30", "2026-01-01..2027-01-01")]
    public void Window(string period, string date, string expect) => Assert.Equal(expect, W(period, date));

    [Fact]
    public void Window_UnknownPeriod_IsNull() => Assert.Null(PalletBoardRules.Window("week", DateTime.Today));

    [Fact]
    public void Freq_IgnoresRegister_AndSumsPerPallet()
    {
        var f = PalletBoardRules.Freq(new[] { ("A1", "REGISTER", 1), ("A1", "IN", 2), ("A1", "OUT", 3), ("A1", "REPAIR", 1), ("B2", "REGISTER", 5) });
        Assert.Equal((2, 3, 1), f["A1"]);
        Assert.False(f.ContainsKey("B2"));
    }

    [Fact]
    public void Total_SumsRows()
    {
        var rows = new[]
        {
            new PalletBoardRow("C", "C", "A1", "T", "IN", "", null, 1, 2, 3, null),
            new PalletBoardRow("C", "C", "A2", "T", "OUT", "", null, 4, 5, 6, null)
        };
        Assert.Equal((2, 5, 7, 9), PalletBoardRules.Total(rows));
        Assert.Equal((0, 0, 0, 0), PalletBoardRules.Total(Array.Empty<PalletBoardRow>()));
    }

    [Theory]
    [InlineData("DAY", "2026-03-05", "2026-03-05..2026-03-06")]
    [InlineData(" Month ", "2026-12-31", "2026-12-01..2027-01-01")]
    [InlineData("year", "2026-12-31", "2026-01-01..2027-01-01")]
    [InlineData("day", "2026-02-28", "2026-02-28..2026-03-01")]   // non-leap
    [InlineData("day", "2028-02-28", "2028-02-28..2028-02-29")]   // leap: Feb 29 exists
    [InlineData("month", "2026-02-28", "2026-02-01..2026-03-01")]
    [InlineData("year", "2028-02-29", "2028-01-01..2029-01-01")]
    public void Window_More(string period, string date, string expect) => Assert.Equal(expect, W(period, date));

    [Fact]
    public void Window_DropsTime_AndHandlesBadInput()
    {
        var w = PalletBoardRules.Window("day", new DateTime(2026, 5, 1, 23, 59, 0)).Value;
        Assert.Equal(new DateTime(2026, 5, 1), w.From);
        Assert.Null(PalletBoardRules.Window(null, DateTime.Today));
        Assert.Null(PalletBoardRules.Window("", DateTime.Today));
        Assert.Null(PalletBoardRules.Window("quarter", DateTime.Today));
    }

    [Fact]
    public void PeriodText_Formats()
    {
        var d = new DateTime(2026, 2, 3);
        Assert.Equal("03/02/2026", PalletBoardRules.PeriodText("day", d));
        Assert.Equal("02/2026", PalletBoardRules.PeriodText("MONTH", d));
        Assert.Equal("2026", PalletBoardRules.PeriodText("year", d));
        Assert.Equal("2026", PalletBoardRules.PeriodText(null, d));
    }

    [Fact]
    public void Freq_UnknownAction_CaseAndCodeCase()
    {
        var f = PalletBoardRules.Freq(new[] { ("A1", "in", 4), ("A1", "FOO", 9), ("A1", "IN", 1), ("a1", "OUT", 2), ("A1", "REPAIR", 3), ("A1", "REGISTER", 7) });
        Assert.Equal((1, 2, 3), f["A1"]);          // lowercase action ignored; code is case-insensitive
        Assert.Single(f);
        Assert.Empty(PalletBoardRules.Freq(Array.Empty<(string, string, int)>()));
        Assert.Empty(PalletBoardRules.Freq(new[] { ("X", "REGISTER", 1), ("Y", "?", 1) }));
    }

    private static PalletBoardRow R(string cust, string code, int i, int o, int r, DateTime? last = null)
        => new(cust, cust + " NAME", code, "TYPE-" + cust, "IN", "", null, i, o, r, last);

    [Fact]
    public void Total_PerCustomerAndGrand()
    {
        var rows = new[] { R("A", "A1", 1, 2, 3), R("A", "A2", 0, 0, 1), R("B", "B1", 5, 0, 0) };
        Assert.Equal((2, 1, 2, 4), PalletBoardRules.Total(rows.Where(x => x.Customer == "A")));
        Assert.Equal((1, 5, 0, 0), PalletBoardRules.Total(rows.Where(x => x.Customer == "B")));
        Assert.Equal((3, 6, 2, 4), PalletBoardRules.Total(rows));
    }

    private static (string Path, string Dir) Gen(PalletBoardRow[] rows, PalletMoveRow[] moves)
    {
        var dir = Path.Combine(Path.GetTempPath(), "pallet-xlsx-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, "t.xlsx");
        PalletExcel.Write(path, rows, moves, "12/2026");
        return (path, dir);
    }

    [Fact]
    public void Excel_History_SheetHeaderRows()
    {
        var dir = Path.Combine(Path.GetTempPath(), "pallet-xlsx-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, "h.xlsx");
        try
        {
            PalletExcel.WriteHistory(path, new[]
            {
                new PalletMoveRow(1, "A1", "T", "A", "IN", "OUT", "IN", "tester", new DateTime(2026, 12, 5, 8, 30, 0)),
                new PalletMoveRow(2, "B1", "T", "B", "OUT", null, null, null, new DateTime(2026, 12, 6, 9, 0, 0))
            });
            using var wb = new XLWorkbook(path);
            var ws = wb.Worksheet("HISTORY");
            Assert.Equal(new[] { "DATE TIME", "CUSTOMER", "PALLET CODE", "TYPE", "ACTION", "BEFORE", "AFTER", "BY" }, Enumerable.Range(1, 8).Select(i => ws.Cell(1, i).GetString()).ToArray());
            Assert.Equal(3, ws.LastRowUsed().RowNumber());
            Assert.Equal("B1", ws.Cell(3, 3).GetString());
            Assert.Equal("-", ws.Cell(3, 8).GetString());
            Assert.Equal(XLAlignmentHorizontalValues.Center, ws.Cell(2, 3).Style.Alignment.Horizontal);
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void Excel_SummaryAndMoves_Layout()
    {
        var rows = new[]
        {
            R("A", "A1", 1, 2, 3, new DateTime(2026, 12, 5, 8, 30, 0)), R("A", "A2", 4, 0, 1),
            R("B", "B1", 5, 6, 7), R("C", "C1", 0, 0, 0)   // C has no moves
        };
        var moves = new[]
        {
            new PalletMoveRow(1, "A1", "T", "A", "IN", "OUT", "IN", "tester", new DateTime(2026, 12, 5, 8, 30, 0)),
            new PalletMoveRow(2, "B1", "T", "B", "OUT", null, null, null, new DateTime(2026, 12, 6, 9, 0, 0))
        };
        var (path, dir) = Gen(rows, moves);
        try
        {
            using var wb = new XLWorkbook(path);
            Assert.Equal(new[] { "SUMMARY", "MOVES" }, wb.Worksheets.Select(x => x.Name).ToArray());
            var ws = wb.Worksheet("SUMMARY");
            Assert.Contains("12/2026", ws.Cell(2, 1).GetString());   // period shown on the customer group row
            Assert.Equal(new[] { "NO", "PALLET CODE", "TYPE", "IN (FREQ.)", "OUT (FREQ.)", "REPAIR (FREQ.)", "LAST MOVE", "STATUS" },
                Enumerable.Range(1, 8).Select(i => ws.Cell(1, i).GetString()).ToArray());

            var totals = ws.RowsUsed().Where(r => r.Cell(1).GetString().EndsWith("TOTAL")).ToList();
            Assert.Equal(new[] { "TOTAL", "TOTAL", "TOTAL", "GRAND TOTAL" }, totals.Select(r => r.Cell(1).GetString()).ToArray());
            int[][] exp = { new[] { 2, 5, 2, 4 }, new[] { 1, 5, 6, 7 }, new[] { 1, 0, 0, 0 }, new[] { 4, 10, 8, 11 } };
            for (int i = 0; i < 4; i++)
            {
                var t = totals[i];
                Assert.Equal($"{exp[i][0]} PALLETS", t.Cell(8).GetString());
                Assert.Equal(exp[i][1], (int)t.Cell(4).GetDouble());
                Assert.Equal(exp[i][2], (int)t.Cell(5).GetDouble());
                Assert.Equal(exp[i][3], (int)t.Cell(6).GetDouble());
                Assert.Equal(XLAlignmentHorizontalValues.Center, t.Cell(4).Style.Alignment.Horizontal);
                Assert.Equal(XLAlignmentHorizontalValues.Center, t.Cell(5).Style.Alignment.Horizontal);
            }
            var a1 = ws.RowsUsed().First(r => r.Cell(2).GetString() == "A1");
            Assert.Equal("05/12/2026 08:30", a1.Cell(7).GetString());
            for (int c = 1; c <= 8; c++) Assert.Equal(XLAlignmentHorizontalValues.Center, a1.Cell(c).Style.Alignment.Horizontal);
            var a2 = ws.RowsUsed().First(r => r.Cell(2).GetString() == "A2");
            Assert.Equal("-", a2.Cell(7).GetString());
            Assert.Equal(2, (int)a2.Cell(1).GetDouble());   // NO restarts per customer

            var ms = wb.Worksheet("MOVES");
            Assert.Equal(new[] { "DATE TIME", "CUSTOMER", "PALLET CODE", "TYPE", "ACTION", "BEFORE", "AFTER", "BY" },
                Enumerable.Range(1, 8).Select(i => ms.Cell(1, i).GetString()).ToArray());
            Assert.Equal("A1", ms.Cell(2, 3).GetString());
            Assert.Equal("-", ms.Cell(3, 6).GetString());
            Assert.Equal("-", ms.Cell(3, 8).GetString());
            Assert.Equal(XLAlignmentHorizontalValues.Center, ms.Cell(2, 5).Style.Alignment.Horizontal);
            Assert.Equal(3, ms.LastRowUsed().RowNumber());
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void Excel_SingleCustomer_NoGrandTotal_AndEmptyMoves()
    {
        var (path, dir) = Gen(new[] { R("A", "A1", 1, 1, 1) }, Array.Empty<PalletMoveRow>());
        try
        {
            using var wb = new XLWorkbook(path);
            var ws = wb.Worksheet("SUMMARY");
            Assert.DoesNotContain(ws.RowsUsed(), r => r.Cell(1).GetString() == "GRAND TOTAL");
            Assert.Single(ws.RowsUsed(), r => r.Cell(1).GetString() == "TOTAL");
            Assert.Equal(1, wb.Worksheet("MOVES").LastRowUsed().RowNumber());   // header only
        }
        finally { Directory.Delete(dir, true); }
    }

    [Fact]
    public void Excel_NoRows_StillWritesBothSheets()
    {
        var (path, dir) = Gen(Array.Empty<PalletBoardRow>(), Array.Empty<PalletMoveRow>());
        try { using var wb = new XLWorkbook(path); Assert.Equal(2, wb.Worksheets.Count); }
        finally { Directory.Delete(dir, true); }
    }
}
