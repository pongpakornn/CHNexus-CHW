using System.Text.RegularExpressions;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// Script 186 seeds OEE.ColumnMaps (CHR-OEE dbo.* column -> CHR-Nexus OEE.* column); the poller will rely on it being complete.
public class OeeColumnMapTests
{
    static string Repo()
    {
        var d = new DirectoryInfo(AppContext.BaseDirectory);
        while (d != null && !Directory.Exists(Path.Combine(d.FullName, "database", "oee"))) d = d.Parent;
        Assert.NotNull(d);
        return d.FullName;
    }

    static readonly string Src = File.ReadAllText(Path.Combine(Repo(), "database", "oee", "01_CHR-OEE_schema.sql"));
    static readonly string S186 = File.ReadAllText(Path.Combine(Repo(), "database", "nexus", "186_OEE_Into_Nexus_Schema.sql"));

    // (SourceTable, SourceColumn, TableName, ColumnName, IsKey) tuples of the seed (quotes doubled inside EXEC)
    static readonly List<(string St, string Sc, string T, string C, bool Key)> Map =
        Regex.Matches(S186, @"\(N''(\w+)'', N''(\w+)'', N''(\w+)'', N''(\w+)'', ([01])\)")
             .Select(m => (m.Groups[1].Value, m.Groups[2].Value, m.Groups[3].Value, m.Groups[4].Value, m.Groups[5].Value == "1")).ToList();

    [Fact]
    public void EverySourceColumnIsMapped()
    {
        var src = Regex.Matches(Src, @"CREATE TABLE dbo\.\[(\w+)\] \((.*?)\n\);", RegexOptions.Singleline)
            .SelectMany(t => Regex.Matches(t.Groups[2].Value, @"^\s*\[(\w+)\]", RegexOptions.Multiline)
                .Select(c => (T: t.Groups[1].Value, C: c.Groups[1].Value)))
            .Where(x => x.C != "SyncedAt")   // our own column, not from FiSMaC
            .ToHashSet();
        Assert.Equal(26, src.Select(x => x.T).Distinct().Count());
        var mapped = Map.Select(m => (m.St, m.Sc)).ToHashSet();
        Assert.Empty(src.Except(mapped));
        Assert.Empty(mapped.Except(src));
        Assert.Equal(Map.Count, mapped.Count);
    }

    [Fact]
    public void NewNamesUniquePerTableAndNoUnderscores()
    {
        foreach (var g in Map.GroupBy(m => m.T))
            Assert.True(g.Select(m => m.C).Distinct(StringComparer.OrdinalIgnoreCase).Count() == g.Count(), $"duplicate column in OEE.{g.Key}");
        Assert.DoesNotContain(Map, m => m.T.Contains('_') || m.C.Contains('_'));
        Assert.All(Map.GroupBy(m => m.St), g => Assert.Single(g.Select(m => m.T).Distinct()));   // one source table -> one OEE table
    }

    [Fact]
    public void EveryMappedColumnIsCreated()
    {
        foreach (var m in Map)
            Assert.Matches(new Regex(@"CREATE TABLE OEE\." + m.T + @" \([^;]*?\b" + m.C + @" [A-Z]"), S186);
    }
}
