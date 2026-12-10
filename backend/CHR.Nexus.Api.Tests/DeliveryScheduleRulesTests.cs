using Nexus.Services;
using Xunit;
using Kinds = System.Collections.Generic.Dictionary<string, System.Collections.Generic.Dictionary<int, decimal>>;

namespace CHR.Nexus.Api.Tests;

// Delivery Schedule: file blocks -> customer items (match, NEW / CHANGED / SAME inputs), sheet -> customer, totals, cell validation.
public class DeliveryScheduleRulesTests
{
    private static Kinds K(decimal plan, int day = 1) => new() { ["PLAN"] = new() { [day] = plan } };
    private static WorkOrderFollowExcel.DsPart P(string sheet, string no, int sort, Kinds k) => new(sheet, no, "", null, sort, k);
    private static DsItem It(int id, string cust, int? pid, string no, bool del = false) => new() { ItemId = id, Customer = cust, PartId = pid, PartNo = no, IsDeleted = del };
    private static readonly (string Code, string Name)[] Master = { ("C01", "Honda Auto"), ("C02", "Toyota") };

    [Fact]
    public void PartIndex_NumberBeatsCode_AndIgnoresSeparators()
    {
        var idx = DeliveryScheduleRules.PartIndex(new[] { new DsPartKey(1, "AB-1", "X", ""), new DsPartKey(2, "ZZ", "ab 1", "") });
        Assert.Equal(1, idx["AB1"]);   // Part Number of #1 wins over Part Code of #2
        Assert.Equal(2, idx["ZZ"]);
    }

    [Fact]
    public void ResolveCustomer_ExistingThenCodeThenName_ElseSheet()
    {
        Assert.Equal("honda-x", DeliveryScheduleRules.ResolveCustomer("HONDA X", new[] { "honda-x" }, Master));
        Assert.Equal("C01", DeliveryScheduleRules.ResolveCustomer(" c01 ", Array.Empty<string>(), Master));
        Assert.Equal("C01", DeliveryScheduleRules.ResolveCustomer("Honda Auto", Array.Empty<string>(), Master));
        Assert.Equal("Nissan", DeliveryScheduleRules.ResolveCustomer("Nissan", Array.Empty<string>(), Master));
    }

    [Fact]
    public void Plan_MatchesItem_NewItem_Duplicate_Revive()
    {
        var items = new List<DsItem> { It(10, "C01", 1, "AB-1"), It(11, "C01", null, "LEGACY"), It(12, "C01", 3, "GONE", del: true) };
        var idx = new Dictionary<string, int> { ["AB1"] = 1, ["GONE"] = 3, ["NEWP"] = 4 };
        var file = new[] { P("Honda Auto", "ab1", 1, K(5)), P("Honda Auto", "AB 1", 2, K(9)), P("Honda Auto", "legacy", 3, K(1)), P("Honda Auto", "GONE", 4, K(2)), P("Honda Auto", "NEWP", 5, K(3)), P("Honda Auto", "NOPART", 6, K(4)) };
        var old = new Dictionary<int, Kinds> { [10] = K(5) };
        var r = DeliveryScheduleRules.Plan(file, items, idx, new[] { "C01" }, Master, ids => old);

        Assert.All(r, x => Assert.Equal("C01", x.Customer));
        Assert.Equal(10, r[0].ItemId); Assert.False(r[0].Duplicate); Assert.True(DeliveryScheduleRules.SameCells(r[0].Cells, r[0].Old));   // SAME
        Assert.True(r[1].Duplicate);                                                                                                       // 2nd block of the same part
        Assert.Equal(11, r[2].ItemId);                                                                                                     // legacy item by normalised Part No
        Assert.Equal(12, r[3].ItemId); Assert.True(r[3].Revive);                                                                           // previously removed part comes back
        Assert.Null(r[4].ItemId); Assert.Equal(4, r[4].PartId);                                                                            // NEW item, matched to Nexus.Parts
        Assert.Null(r[5].ItemId); Assert.Null(r[5].PartId);                                                                                // NEW item, not in Nexus.Parts
        Assert.Equal(r.Count, r.Select(x => x.Key).Distinct().Count());
    }

    [Fact]
    public void SameCells_DetectsChangedMissingAndExtraDays()
    {
        Assert.True(DeliveryScheduleRules.SameCells(K(5), K(5)));
        Assert.False(DeliveryScheduleRules.SameCells(K(5), K(6)));
        Assert.False(DeliveryScheduleRules.SameCells(K(5, 1), K(5, 2)));
        Assert.False(DeliveryScheduleRules.SameCells(K(5), new Kinds()));
    }

    [Fact]
    public void Total_SumForPlanActl_LastDayForBalStock()
    {
        var d = new Dictionary<int, decimal> { [3] = -4, [1] = 10 };
        Assert.Equal(6, DeliveryScheduleRules.Total("PLAN", d));
        Assert.Equal(-4, DeliveryScheduleRules.Total("BAL", d));
        Assert.Equal(0, DeliveryScheduleRules.Total("STOCK", new()));
    }

    [Theory]
    [InlineData("PLAN", 1, 5, true)]
    [InlineData("PLAN", 0, 5, false)]
    [InlineData("PLAN", 31, 5, false)]      // April has 30 days
    [InlineData("PLAN", 5, -1, false)]
    [InlineData("BAL", 5, -1, true)]
    [InlineData("XX", 5, 1, false)]
    public void CheckCell(string kind, int day, int qty, bool ok) => Assert.Equal(ok, DeliveryScheduleRules.CheckCell(kind, day, qty, 30) == null);
}
