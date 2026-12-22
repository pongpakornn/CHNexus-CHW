using Nexus.Core;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class PalletRulesTests
{
    [Theory]
    [InlineData("อยู่ในคลัง", "IN")]
    [InlineData(" อยู่ในคลัง ", "IN")]
    [InlineData("ไม่อยู่ในคลัง/ส่งออก", "OUT")]
    [InlineData("ซ่อมแซม", "REPAIR")]
    [InlineData("สูญหาย", "OTHER")]
    [InlineData(null, "OTHER")]
    public void MapStatus(string text, string code) => Assert.Equal(code, PalletRules.MapStatus(text));

    [Fact]
    public void NaturalSort_NumbersByValue()
    {
        var l = new[] { "4P00 NO.00010", "4P00 NO.00002", "4P00 NO.00001", "A9", "A10" }.ToList();
        l.Sort(PalletRules.NaturalCompare);
        Assert.Equal(new[] { "4P00 NO.00001", "4P00 NO.00002", "4P00 NO.00010", "A9", "A10" }, l);
    }

    // CHW has no PalletDB: the automatic sync does nothing, SYNC by hand answers with a message, no database is contacted
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Server=<SERVER>;Database=PalletDB")]
    public void NoSource_IsSilent(string conn)
    {
        var old = PalletService.SourceConn;
        try
        {
            PalletService.SourceConn = conn;
            var svc = new PalletService();
            Assert.False(PalletService.SourceReady);
            svc.AutoSync(TimeSpan.Zero);
            Assert.Null(svc.SyncedAt());
            Assert.Throws<PalletSyncException>(() => svc.Sync());
        }
        finally { PalletService.SourceConn = old; }
    }

    [Fact]
    public void Template_ShowsEditionName()
    {
        using var wb = new PalletMasterService().Template();
        var text = string.Join("\n", wb.Worksheets.SelectMany(w => w.CellsUsed()).Select(c => c.GetString()));
        Assert.Contains(Edition.AppName, text);
        Assert.DoesNotContain("CHR-Nexus", text);
    }
}
