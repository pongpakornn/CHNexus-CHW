using Nexus.Models;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// PLAN-1207 S / P: station account = หน้างาน only · MFG_STATION / MFG_PROBLEMS = old flag OR new key · reason Kind filter
public class StationRightsTests
{
    private static UserPermission R(string id, bool v = false, bool a = false, bool e = false, bool d = false) =>
        new() { SystemId = id, CanView = v, CanAdd = a, CanEdit = e, CanDelete = d };

    [Fact]
    public void StationAccount_OnlyWorkstation_EvenWithTriggerRows()
    {
        var s = new UserSession { UserId = "ST1", UserLevel = 3, Department = "STATION", Permissions = new() { R("StoreMaxMin", v: true), R("STORE-FG", v: true), R("MFG_KANBAN", v: true) } };
        Assert.True(s.IsStation);
        Assert.True(s.CanViewWorkstation && s.CanUseWorkstation);
        Assert.False(s.CanViewStore || s.CanViewKanban || s.CanViewUserMgmt || s.CanViewStationAcc || s.CanViewProblems || s.CanAssignKanban);
    }

    [Fact]
    public void StationDept_BeatsAdminFlags()
    {
        var s = new UserSession { UserId = "ST2", UserLevel = 1, IsMasterAdmin = true, Department = " station " };
        Assert.False(s.CanViewUserMgmt || s.CanViewStore || s.CanViewStationAcc);
        Assert.True(s.CanUseWorkstation);
        Assert.Equal(3, s.UserLevel);       // direct "UserLevel == 1" checks in controllers stay closed
        Assert.False(s.IsMasterAdmin);
    }

    [Fact]
    public void StationRight_Fallbacks()
    {
        Assert.False(new UserSession { UserLevel = 3 }.CanViewStationAcc);
        Assert.True(new UserSession { UserLevel = 3, IsMasterAdmin = true }.CanDeleteStationAcc);
        var zone = new UserSession { UserLevel = 3, Permissions = new() { R("MD_ZONE", v: true, e: true) } };
        Assert.True(zone.CanAddStationAcc && zone.CanEditStationAcc);
        var key = new UserSession { UserLevel = 3, Permissions = new() { R("MFG_STATION", v: true, a: true) } };
        Assert.True(key.CanViewStationAcc && key.CanAddStationAcc);
        Assert.False(key.CanEditStationAcc || key.CanDeleteStationAcc);
    }

    [Fact]
    public void ProblemsRight()
    {
        Assert.False(new UserSession { UserLevel = 3 }.CanViewProblems);
        var s = new UserSession { UserLevel = 3, Permissions = new() { R("MFG_PROBLEMS", v: true, e: true) } };
        Assert.True(s.CanViewProblems && s.CanEditProblems);
        Assert.False(s.CanAddProblems || s.CanDeleteProblems);
    }

    [Theory]
    [InlineData(null, "NG", true)]
    [InlineData("ALL", "REPAIR", true)]
    [InlineData("NG", "NG", true)]
    [InlineData("NG", "REPAIR", false)]
    [InlineData("CHANGEOVER", "BREAK", false)]
    public void ReasonKindFilter(string kind, string use, bool ok) =>
        Assert.Equal(ok, WorkstationService.ReasonFits(new WorkstationService.WsReason(1, "G", "R", kind), use));
}
