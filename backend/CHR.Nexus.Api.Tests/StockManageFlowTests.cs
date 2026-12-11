using Nexus.Models;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// PLAN-1204 S7 (MANAGE STOCK menus per stock) + S8 (one-stock flow STORE-OUTS), script 131
public class StockManageFlowTests
{
    private static StockModel Coil(string menus = null) => new() { Code = "STORE-MAT", CountCoil = true, ShowManageStock = true, ManageMenus = menus };
    private static StockModel Plain(string menus = null) => new() { Code = "STORE-WIP", CountCoil = false, ShowManageStock = true, ManageMenus = menus };

    // MAT / PANTA (NULL) = the menus of before (ADD, ADJUST, HIDE, HISTORY) + PICKLIST (moved here from the Excel menu)
    [Fact] public void Coil_stock_null_has_all_menus() => Assert.Equal(new[] { "ADD", "ADJUST", "HIDE", "HISTORY", "PICKLIST" }, Coil().ManageMenusOn);
    // other stocks (2026-12-12): ADJUST OUT / HIDE / HISTORY / PACKING by default
    [Fact] public void Plain_stock_null_has_general_defaults() => Assert.Equal(new[] { "ADJUST", "HIDE", "HISTORY", "PACKING" }, Plain().ManageMenusOn);
    // ADD MASTER COIL (and the coil-only ADJUST / PICKLIST) never on a stock that does not count coils · HISTORY works for both
    [Fact] public void Plain_stock_never_gets_coil_menus() => Assert.Equal(new[] { "ADJUST", "HIDE", "HISTORY" }, Plain("ADD,ADJUST,HIDE,HISTORY,PICKLIST").ManageMenusOn);   // ADJUST = adjust-out on general stocks
    // PRINT PACKING only on stocks that do not count coils, PICKLIST only on coil stocks
    [Fact] public void Packing_is_general_only() => Assert.Equal(new[] { "HIDE", "PACKING" }, Plain("HIDE,PACKING").ManageMenusOn);
    [Fact] public void Coil_stock_never_gets_packing() => Assert.Equal(new[] { "HISTORY", "PICKLIST" }, Coil("PACKING,HISTORY,PICKLIST").ManageMenusOn);
    [Fact] public void Coil_default_with_picklist_stays_null() => Assert.Null(StockModel.NormManageMenus("ADD,ADJUST,HIDE,HISTORY,PICKLIST,PACKING", true));
    [Fact] public void Plain_stock_history_is_stored() => Assert.Equal("HIDE,HISTORY,PACKING", StockModel.NormManageMenus("PICKLIST,PACKING,HISTORY,HIDE", false));
    [Fact] public void Disabled_menu_is_rejected() { var s = Coil("HIDE,HISTORY"); Assert.False(s.ManageAllows("ADD")); Assert.True(s.ManageAllows("HIDE")); }
    [Fact] public void Master_switch_off_closes_everything() { var s = Coil(); s.ShowManageStock = false; Assert.Empty(s.ManageMenusOn); }
    [Fact] public void Default_list_is_stored_as_null() => Assert.Null(StockModel.NormManageMenus("HISTORY,ADD,HIDE,ADJUST,PICKLIST", true));
    [Fact] public void Plain_stock_hide_is_stored() => Assert.Equal("HIDE", StockModel.NormManageMenus("ADD,HIDE", false));
    [Fact] public void Plain_stock_nothing_is_empty_not_null() => Assert.Equal("", StockModel.NormManageMenus("ADD", false));
    [Fact] public void Plain_default_is_stored_as_null() => Assert.Null(StockModel.NormManageMenus("PACKING,HISTORY,HIDE,ADJUST", false));
    [Fact] public void Coil_stock_none_is_empty_not_null() => Assert.Equal("", StockModel.NormManageMenus("", true));

    // one-stock flow: FlowTo = own code; RETURN there keeps the stock (record-only), COAT / ZINC RETURN as before
    [Fact] public void Self_flow_detected() => Assert.True(new StockModel { Code = "STORE-OUTS", FlowTo = "store-outs" }.IsSelfFlow);
    [Fact] public void Coat_is_not_self_flow() => Assert.False(new StockModel { Code = "STORE-COAT", FlowTo = "STORE-ZINC" }.IsSelfFlow);
    [Fact] public void Return_keeps_stock_only_on_self_flow()
    {
        Assert.True(ScanService.ReturnKeepsStock(new StockModel { Code = "STORE-OUTS", FlowTo = "STORE-OUTS" }, "RETURN"));
        Assert.False(ScanService.ReturnKeepsStock(new StockModel { Code = "STORE-OUTS", FlowTo = "STORE-OUTS" }, "IN"));
        Assert.False(ScanService.ReturnKeepsStock(new StockModel { Code = "STORE-COAT", FlowTo = "STORE-ZINC" }, "RETURN"));
    }

    // stage rule (same for COAT and OUTS): IN 10, OUT 6, RETURN 4 -> waiting 4, sent 2, done 4, stage 1 (still has รอส่ง)
    [Fact] public void Self_flow_stages()
    {
        Assert.Equal((1, 2m, 4m), StoreProductService.FlowOf(4, 6, 4));
        Assert.Equal((2, 2m, 4m), StoreProductService.FlowOf(0, 6, 4));   // all sent, 2 still out
        Assert.Equal((3, 0m, 6m), StoreProductService.FlowOf(0, 6, 6));   // all back = พร้อมใช้งาน, flow ends
    }

    // STORE-OUTS keeps every product listed (0 after all sent); COAT / ZINC SQL stays as before
    [Theory] [InlineData("")] [InlineData("WAIT")] [InlineData("SENT")] [InlineData("READY")]
    public void Self_flow_never_hides_a_product(string view) => Assert.Equal("", StoreProductService.FlowHideSql(5, view, true));
    [Fact] public void Coat_hide_sql_unchanged()
    {
        Assert.Contains("QtyStkb", StoreProductService.FlowHideSql(5, "WAIT"));
        Assert.Contains("OutFirst > InNext", StoreProductService.FlowHideSql(5, "SENT"));
        Assert.Contains("OutFirst > InNext", StoreProductService.FlowHideSql(5, ""));
        Assert.Equal("", StoreProductService.FlowHideSql(0, "WAIT"));
    }
}
