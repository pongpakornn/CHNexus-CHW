using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// imported rows get the same range / length checks as the edit forms (a bad row = INVALID, never a whole-file rollback)
public class McsImportChecksTests
{
    private static McsParsedMaterial M(Action<McsParsedMaterial> f = null) { var m = new McsParsedMaterial { Row = 5, Code = "H222-1", Name = "n", Spec = "s" }; f?.Invoke(m); return m; }

    [Fact]
    public void Material_Checks()
    {
        Assert.Null(McsService.CheckParsed("CPN", M()));
        Assert.NotNull(McsService.CheckParsed("CPN", M(m => m.Code = "")));
        Assert.NotNull(McsService.CheckParsed("CPN", M(m => m.Code = new string('A', 61))));
        Assert.NotNull(McsService.CheckParsed("CPN", M(m => m.PriceThb = -1)));
        Assert.NotNull(McsService.CheckParsed("CPN", M(m => m.StockDays = 999)));
        Assert.NotNull(McsService.CheckParsed("PIPE", M(m => m.OD = 1_000_000m)));
        Assert.NotNull(McsService.CheckParsed("PIPE", M(m => m.Name = new string('x', 201))));
    }

    [Fact]
    public void Use_Checks()
    {
        Assert.Null(McsService.CheckParsedUse(new McsParsedUse(1, "A123-00001", "n", 4m, null, null, null)));
        Assert.NotNull(McsService.CheckParsedUse(new McsParsedUse(1, "A123-00001", "n", null, null, null, null)));
        Assert.NotNull(McsService.CheckParsedUse(new McsParsedUse(1, "A123-00001", "n", -1m, null, null, null)));
        Assert.NotNull(McsService.CheckParsedUse(new McsParsedUse(1, "A123-00001", "n", 1m, 200_000m, null, null)));
        Assert.NotNull(McsService.CheckParsedUse(new McsParsedUse(1, new string('A', 61), "n", 1m, null, null, null)));
    }
}
