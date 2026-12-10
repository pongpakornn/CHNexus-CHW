using System.Collections.Generic;
using CHR.Nexus.Api.Web.Scanner;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// C2 (PLAN-panta-mastercoil): a deduct-label (format with SourceStockID) never receives a part that is not in the receiving stock(s)
public class PantaMasterCoilGuardTests
{
    private static HashSet<int> S(params int[] ids) => new(ids);

    [Fact] public void Deduct_label_part_in_receiving_stock_is_kept() => Assert.False(ScanProcessor.WrongStockPart(16, S(1), new List<int> { 1 }));
    [Fact] public void Deduct_label_part_only_in_source_stock_is_refused() => Assert.True(ScanProcessor.WrongStockPart(16, S(16), new List<int> { 1 }));
    [Fact] public void Deduct_label_part_in_no_stock_list_is_kept_as_before() => Assert.False(ScanProcessor.WrongStockPart(16, S(), new List<int> { 1 }));
    [Fact] public void Deduct_label_part_of_another_stock_only_is_kept_as_before() => Assert.False(ScanProcessor.WrongStockPart(16, S(7), new List<int> { 1 }));
    [Fact] public void Multi_scope_any_receiving_stock_is_enough() => Assert.False(ScanProcessor.WrongStockPart(16, S(5), new List<int> { 1, 5 }));
    [Fact] public void Plain_supplier_format_is_never_guarded() => Assert.False(ScanProcessor.WrongStockPart(null, S(16), new List<int> { 1 }));
    [Fact] public void No_receiving_stock_known_is_not_guarded() => Assert.False(ScanProcessor.WrongStockPart(16, S(16), new List<int>()));
}
