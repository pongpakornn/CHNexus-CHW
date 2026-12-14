using ClosedXML.Excel;
using Nexus.Models;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// MCS slice 1: rights gate (purchasing / admin), validation, Excel row parsing
public class McsTests
{
    private const string Purch = "ฝ่ายจัดซื้อ";
    private static UserPermission R(string id) => new() { SystemId = id, CanView = true };
    private static UserSession U(int level, string dept, bool master = false, params string[] rows) =>
        new() { UserId = "T", UserLevel = level, Department = dept, IsMasterAdmin = master, Permissions = new(rows.Select(R)) };

    [Theory]
    [InlineData(true, false, true)]
    [InlineData(true, true, true)]
    [InlineData(false, true, true)]
    [InlineData(false, false, false)]
    public void Gate(bool admin, bool row, bool expected) => Assert.Equal(expected, McsRules.Allowed(admin, row));

    [Fact]
    public void Session_Admin_Gets_All_Three()
    {
        foreach (var s in new[] { U(1, "IT"), U(3, "IT", master: true) })
            Assert.True(s.CanViewMcs && s.CanEditMcs && s.CanAdminMcs);
    }

    [Fact]
    public void Session_Needs_Rows_Not_Department()
    {
        Assert.False(U(3, Purch).CanViewMcs);
        var v = U(3, Purch, false, "McsView");
        Assert.True(v.CanViewMcs); Assert.False(v.CanEditMcs); Assert.False(v.CanAdminMcs);
        var e = U(3, Purch, false, "McsView", "McsEdit", "McsAdmin");
        Assert.True(e.CanEditMcs && e.CanAdminMcs);
        Assert.False(U(3, Purch, false, "McsEdit").CanEditMcs);   // edit alone is not enough
    }

    [Fact]
    public void Session_Department_Is_Ignored_Station_Is_Closed()
    {
        var s = U(3, "Production", false, "McsView", "McsEdit", "McsAdmin");
        Assert.True(s.CanViewMcs && s.CanEditMcs && s.CanAdminMcs);   // rows are enough in any department
        Assert.False(U(3, Purch).CanViewMcs);                          // purchasing without rows is not enough
        var st = U(1, "STATION");   // station account: never
        Assert.False(st.CanViewMcs);
    }

    [Fact]
    public void Validation()
    {
        var ok = new McsMaterialIn("CPN", "H222-1", "n", "s", "PCS", 1m, 1m, 1m, 20m, "x", "c", "LOCAL", true);
        Assert.Null(McsRules.CheckMaterial(ok, true));
        Assert.NotNull(McsRules.CheckMaterial(ok with { Family = "XXX" }, true));
        Assert.Null(McsRules.CheckMaterial(ok with { Family = null }, false));   // family is fixed on edit
        Assert.NotNull(McsRules.CheckMaterial(ok with { Code = " " }, false));
        Assert.NotNull(McsRules.CheckMaterial(ok with { PriceThb = -1 }, false));
        Assert.NotNull(McsRules.CheckMaterial(ok with { StockDays = 366 }, false));
        Assert.NotNull(McsRules.CheckMaterial(ok with { Origin = "MARS" }, false));
        Assert.NotNull(McsRules.CheckMaterial(ok with { Code = new string('A', 61) }, false));
        Assert.True(McsRules.ValidFamily("GSUP")); Assert.False(McsRules.ValidFamily("gsup")); Assert.False(McsRules.ValidFamily(null));
        Assert.Null(McsRules.CheckUse(new McsUseIn(5, 4m, null, null, null)));
        Assert.NotNull(McsRules.CheckUse(new McsUseIn(0, 4m, null, null, null)));
        Assert.NotNull(McsRules.CheckUse(new McsUseIn(5, -1m, null, null, null)));
    }

    [Fact]
    public void Settings_Range()
    {
        var v = McsRules.SettingDefs.ToDictionary(d => d.Api, d => d.Min == 0 ? 1m : d.Min);
        Assert.Null(McsRules.CheckSettings(v));
        v["workDays"] = 40; Assert.NotNull(McsRules.CheckSettings(v));
        v.Remove("workDays"); Assert.NotNull(McsRules.CheckSettings(v));
    }

    // ---- parsing (in-memory workbook with the CPN layout of "Component  Part" sheet)
    [Fact]
    public void Parse_Cpn_Layout()
    {
        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("Component  Part");
        ws.Cell("A4").Value = 1; ws.Cell("B4").Value = "TGT"; ws.Cell("C4").Value = "GA199-01180"; ws.Cell("F4").Value = "Bolt M5X16"; ws.Cell("G4").Value = 0.81; ws.Cell("BP4").Value = "H222-00004"; ws.Cell("BW4").Value = 4000; ws.Cell("BE4").Value = 20; ws.Cell("BN4").Value = "TFC";
        ws.Cell("D5").Value = "A122-00015"; ws.Cell("E5").Value = "H222-00004"; ws.Cell("F5").Value = "Ring"; ws.Cell("H5").Value = 4;
        ws.Cell("D6").Value = "A193-00001"; ws.Cell("H6").Value = 2;
        ws.Cell("D7").Value = "0"; ws.Cell("H7").Value = 1;   // no FG code: skipped
        ws.Cell("A9").Value = 2; ws.Cell("F9").Value = "Nut"; ws.Cell("D10").Value = "A265-00010"; ws.Cell("E10").Value = "H222-00023"; ws.Cell("H10").Value = 1;
        var f = McsImportParser.Parse("CPN", wb);
        Assert.Equal("PARTA", f.FgBy); Assert.Equal(2, f.Materials.Count); Assert.Equal(1, f.SkippedFg);
        var m = f.Materials[0];
        Assert.Equal("H222-00004", m.Code); Assert.Equal("Bolt M5X16", m.Name); Assert.Equal(0.81m, m.PriceThb); Assert.Equal(4000m, m.LotSize); Assert.Equal("TFC", m.Supplier);
        Assert.Equal(new[] { "A122-00015", "A193-00001" }, m.Uses.Select(u => u.FgCode));
        Assert.Equal(new decimal?[] { 4m, 2m }, m.Uses.Select(u => u.QtyPerFg));
        Assert.Equal("H222-00023", f.Materials[1].Code);   // no BP: taken from the child's component code
    }

    [Fact]
    public void Parse_Coil_Pipe_Fsup_Gsup()
    {
        using var coil = new XLWorkbook(); var c = coil.AddWorksheet("Dec'26");
        c.Cell("C4").Value = "CC01-8000-0002"; c.Cell("D4").Value = "S50C"; c.Cell("E4").Value = 8; c.Cell("Z4").Value = 29;
        c.Cell("Q5").Value = "A929-00001"; c.Cell("R5").Value = "PLATE"; c.Cell("S5").Value = 0.141;
        var cf = McsImportParser.Parse("COIL", coil).Materials.Single();
        Assert.Equal("CC01-8000-0002", cf.Code); Assert.Equal(0.141m, cf.Uses.Single().BlankKg); Assert.Equal(8m, cf.T);

        using var pipe = new XLWorkbook(); var p = pipe.AddWorksheet("STEEL-PIPE ");
        p.Cell("A4").Value = 1; p.Cell("B4").Value = "STKM11A-ERW"; p.Cell("D4").Value = 8; p.Cell("F4").Value = 1;
        p.Cell("J5").Value = "TOP"; p.Cell("N5").Value = 6000; p.Cell("V5").Value = "A224-00048"; p.Cell("W5").Value = "Pipe"; p.Cell("Z5").Value = 50;
        p.Cell("EC6").Value = "DK01-1000-0019";
        var pf = McsImportParser.Parse("PIPE", pipe).Materials.Single();
        Assert.Equal("DK01-1000-0019", pf.Code); Assert.Equal(6000m, pf.StickLengthMm); Assert.Equal(6m, pf.ID); Assert.Equal(50m, pf.Uses.Single().LengthMm);

        using var fs = new XLWorkbook(); var s = fs.AddWorksheet("DEC'26");
        s.Cell("A4").Value = "1: SPOT CAP TIP"; s.Cell("A5").Value = 1; s.Cell("C5").Value = "LZ-03001"; s.Cell("D5").Value = "Tip";
        s.Cell("B6").Value = "1.1"; s.Cell("E6").Value = "14592903"; s.Cell("H6").Value = 4; s.Cell("I6").Value = 20;
        var ff = McsImportParser.Parse("FSUP", fs); var fm = ff.Materials.Single();
        Assert.Equal("PARTNUMBER", ff.FgBy); Assert.Equal("SPOT CAP TIP", fm.GroupName); Assert.Equal(20m, fm.Uses.Single().LifetimeQty);

        using var gs = new XLWorkbook(); var g = gs.AddWorksheet("Dec'26");
        g.Cell("A6").Value = "วัสดุสิ้นเปลืองทั่วไป"; g.Cell("A7").Value = 1; g.Cell("B7").Value = "LW33-52002"; g.Cell("C7").Value = "เศษผ้า"; g.Cell("D7").Value = "1 ถุง = 25 Kg";
        var gm = McsImportParser.Parse("GSUP", gs).Materials.Single();
        Assert.Equal("LW33-52002", gm.Code); Assert.Equal("วัสดุสิ้นเปลืองทั่วไป", gm.GroupName); Assert.Empty(gm.Uses);

        Assert.Throws<InvalidOperationException>(() => McsImportParser.Parse("SUBCON", gs));
    }

    // real purchasing files (only when MCS_SRC points at the folder, e.g. scratchpad mcs\src); MCS_OUT = write a SELECT-only SQL to check FG codes against Nexus.Parts
    [Fact]
    public void Parse_Real_Files_When_Present()
    {
        string dir = Environment.GetEnvironmentVariable("MCS_SRC");
        if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return;
        string Find(Func<string, bool> pred) => Directory.GetFiles(dir, "*.xlsx").First(f => pred(Path.GetFileName(f)));
        var map = new (string Family, string File)[]
        {
            ("CPN", Find(n => n.Contains("Component  Part Dec'26-New"))), ("COIL", Find(n => n.Contains("Steel ( CoilSheet).xlsx"))),
            ("PIPE", Find(n => n == "MRP-Steel pipe Dec'26.xlsx")), ("SUS", Find(n => n == "MRP-Stainless-Dec'26.xlsx")),
            ("FSUP", Find(n => n.Contains("A3") && !n.Contains("Open PO"))), ("GSUP", Find(n => n.Contains("A4") && !n.Contains("Open PO")))
        };
        var sb = new System.Text.StringBuilder("SET NOCOUNT ON; DECLARE @c TABLE(F varchar(10), K varchar(8), V nvarchar(100));\n");
        foreach (var (fam, file) in map)
        {
            using var wb = new XLWorkbook(file);
            var r = McsImportParser.Parse(fam, wb);
            Console.WriteLine($"{fam}: materials {r.Materials.Count}, FG rows {r.Materials.Sum(m => m.Uses.Count)}, no-code {r.Materials.Count(m => m.Code == "")}, skipped {r.SkippedFg}, sheet {r.Sheet}");
            Assert.NotEmpty(r.Materials);
            foreach (var m in r.Materials) foreach (var u in m.Uses) sb.Append($"INSERT @c VALUES('{fam}','{(r.FgBy == "PARTA" ? "A" : "N")}',N'{u.FgCode.Replace("'", "''")}');\n");
        }
        sb.Append("SELECT c.F, COUNT(1) AS FgRows, COUNT(p.PartID) AS Matched, COUNT(DISTINCT c.V) AS DistinctFg, COUNT(DISTINCT p.PartID) AS DistinctMatched FROM @c c LEFT JOIN Nexus.Parts p ON p.IsActive = 1 AND ((c.K = 'A' AND LTRIM(RTRIM(p.PartA)) = c.V) OR (c.K = 'N' AND LTRIM(RTRIM(p.PartNumber)) = c.V)) GROUP BY c.F;\n");
        string o = Environment.GetEnvironmentVariable("MCS_OUT");
        if (!string.IsNullOrEmpty(o)) File.WriteAllText(o, sb.ToString());
    }
}
