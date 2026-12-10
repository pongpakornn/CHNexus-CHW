using Nexus.Models;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// T7: new MANUFACTURING keys = "old flag OR new key" -> nobody loses access, the new key alone grants
public class MfgRightsTests
{
    private static UserSession U(params UserPermission[] p) => new() { UserId = "T", UserLevel = 3, Permissions = new(p) };
    private static UserPermission R(string id, bool v = false, bool a = false, bool e = false, bool d = false) =>
        new() { SystemId = id, CanView = v, CanAdd = a, CanEdit = e, CanDelete = d };

    [Fact]
    public void NoRows_NoMfgRights()
    {
        var s = U();
        Assert.False(s.CanViewMfgPlanning || s.CanAddMfgPlanning || s.CanViewKanbanBoard || s.CanViewKanbanAcc || s.CanAddKanbanAcc || s.CanClearKanbanAcc || s.CanDeleteKanbanAcc || s.CanRecallKanban);
    }

    [Fact]
    public void OldKanbanUser_KeepsBoardAccPlanningView()
    {
        var s = U(R("MFG_KANBAN", v: true, a: true, d: true));
        Assert.True(s.CanViewKanbanBoard);
        Assert.True(s.CanViewKanbanAcc);
        Assert.True(s.CanAddKanbanAcc);
        Assert.True(s.CanClearKanbanAcc);   // CLEAR was the MFG_KANBAN ADD right
        Assert.True(s.CanDeleteKanbanAcc);
        Assert.True(s.CanViewMfgPlanning);
        Assert.False(s.CanAddMfgPlanning);
    }

    [Fact]
    public void OldAssignUser_KeepsRecallBoardAndPlanning()
    {
        var s = U(R("MFG_KANBAN_ASSIGN", a: true));
        Assert.True(s.CanRecallKanban);
        Assert.True(s.CanViewKanbanBoard);
        Assert.True(s.CanViewMfgPlanning);
        Assert.True(s.CanAddMfgPlanning && s.CanEditMfgPlanning && s.CanDeleteMfgPlanning);
    }

    [Fact]
    public void StationOnlyUser_GetsNoPlanning()
    {
        var s = U(R("MFG_WORKSTATION", v: true, a: true));
        Assert.False(s.CanViewMfgPlanning);
        Assert.False(s.CanViewKanbanBoard);
    }

    [Fact]
    public void NewKeysAlone_Grant()
    {
        var s = U(R("MFG_PLANNING", v: true, e: true), R("MFG_KANBAN_BOARD", v: true), R("MFG_KANBAN_ACC", v: true, a: true), R("MFG_KANBAN_ASSIGN", d: true));
        Assert.True(s.CanViewMfgPlanning);
        Assert.True(s.CanEditMfgPlanning);
        Assert.False(s.CanAddMfgPlanning);
        Assert.False(s.CanDeleteMfgPlanning);
        Assert.True(s.CanViewKanbanBoard);
        Assert.False(s.CanViewKanban);
        Assert.True(s.CanViewKanbanAcc);
        Assert.True(s.CanAddKanbanAcc);
        Assert.False(s.CanClearKanbanAcc);
        Assert.True(s.CanRecallKanban);
        Assert.False(s.CanAssignKanban);
    }

    [Fact]
    public void AccDelete_GrantsClearAndDelete_WithoutView_Nothing()
    {
        Assert.True(U(R("MFG_KANBAN_ACC", v: true, d: true)).CanClearKanbanAcc);
        Assert.True(U(R("MFG_KANBAN_ACC", v: true, d: true)).CanDeleteKanbanAcc);
        Assert.False(U(R("MFG_KANBAN_ACC", a: true, d: true)).CanAddKanbanAcc);
        Assert.False(U(R("MFG_PLANNING", a: true)).CanAddMfgPlanning);
    }

    [Fact]
    public void Level1_GetsAll()
    {
        var s = new UserSession { UserId = "A", UserLevel = 1 };
        Assert.True(s.CanViewMfgPlanning && s.CanDeleteMfgPlanning && s.CanViewKanbanBoard && s.CanClearKanbanAcc && s.CanRecallKanban);
    }
}
