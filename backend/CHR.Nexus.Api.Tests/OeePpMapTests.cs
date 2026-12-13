using Nexus.Services;
using Xunit;

public class OeePpMapTests
{
    private static readonly OeePpMap.Pp[] Pp =
    {
        new("PRESS1", "PROG 200-19"), new("PRESS1", "PROG 300-04"), new("PRESS1", "TRBS 250-02"), new("PRESS1", "TRBS 250-03"), new("PRESS1", "TDM 250-03"),
        new("PRESS1", "NBT Assy"), new("PRESS2", "Zone M"), new("PRESS2", "Zone M1"), new("PRESS2", "Zone M 080-11"), new("PRESS2", "Zone Q 80-08"),
    };

    [Theory]
    [InlineData("Press 1 Prg 200-19", "PROG 200-19")]
    [InlineData("Press 1 Prg 300-04", "PROG 300-04")]
    [InlineData("Press 1 Transfer 250-02", "TRBS 250-02")]
    [InlineData("Press 1 Assy NBT", "NBT Assy")]
    [InlineData("Press 2 Zone M", "Zone M")]
    [InlineData("Press 2 Prg 80-08", "Zone Q 80-08")]
    public void Maps_known_machines(string oee, string code) => Assert.Equal(code, OeePpMap.Match(oee, Pp)?.Code);

    [Theory]
    [InlineData("Press 1 NBT(Robot)")]      // different words
    [InlineData("Press 2 Prg 200-09")]      // no PP machine with that number
    [InlineData("Press 1 Prg 250-03")]      // two PP machines hold 250-03 -> ambiguous
    [InlineData("Pipe Rb 053y")]            // only Press 1 / 2 are auto-mapped
    [InlineData("Press 2 Zone CP-TEK")]
    public void Leaves_unsure_machines_unmapped(string oee) => Assert.Null(OeePpMap.Match(oee, Pp));
}
