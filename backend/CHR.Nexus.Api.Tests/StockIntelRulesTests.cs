using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class StockIntelRulesTests
{
    [Fact] public void Rules_self_check_passes() => StockIntelRules.SelfCheck();
    [Fact] public void Low_stock_without_max_refills_to_min() => Assert.Equal(40, StockIntelRules.Reorder(10, 50, 0, 0));
}
