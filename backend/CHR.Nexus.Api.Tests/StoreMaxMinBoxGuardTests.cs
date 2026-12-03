using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// Store (Max-Min) import: BOX-basis MAX / MIN typed as PCS is rejected (STORE-SUB case, script 123)
public class StoreMaxMinBoxGuardTests
{
    [Fact] public void Pcs_figures_are_caught() => Assert.True(StoreMasterImportService.LooksLikePcs(5600, 1600, 200));
    [Fact] public void Pcs_max_only_is_caught() => Assert.True(StoreMasterImportService.LooksLikePcs(1440, null, 60));
    [Fact] public void Real_box_counts_pass() => Assert.False(StoreMasterImportService.LooksLikePcs(28, 8, 200));
    [Fact] public void Max_not_a_multiple_passes() => Assert.False(StoreMasterImportService.LooksLikePcs(142, 50, 20));
    [Fact] public void Min_not_a_multiple_passes() => Assert.False(StoreMasterImportService.LooksLikePcs(400, 50, 200));
    [Fact] public void Small_pack_is_not_guessed() => Assert.False(StoreMasterImportService.LooksLikePcs(40, 20, 10));
    [Fact] public void Zero_clears_pass() => Assert.False(StoreMasterImportService.LooksLikePcs(0, 0, 200));
}
