using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

public class WorkOrderFollowRulesTests
{
    [Theory]
    [InlineData("DEL", 1, 31, 31, true)]
    [InlineData("PROD_N", 29, 5, 28, false)]   // day beyond Feb
    [InlineData("XX", 1, 1, 31, false)]
    [InlineData("OR", 0, 1, 31, false)]
    [InlineData("WO", 5, -1, 31, false)]       // negative qty
    public void CheckCell(string row, int day, decimal qty, int days, bool ok) =>
        Assert.Equal(ok, WorkOrderFollowRules.CheckCell(row, day, qty, days) == null);

    [Fact]
    public void NullQtyClearsAndIsValid() => Assert.Null(WorkOrderFollowRules.CheckCell("PL", 3, null, 30));

    [Fact]
    public void PackAndAchievement()
    {
        Assert.Equal(1200, WorkOrderFollowRules.ParsePack("1,200"));
        Assert.Null(WorkOrderFollowRules.ParsePack("abc"));
        Assert.Equal(50m, WorkOrderFollowRules.Achievement(200, 100));
        Assert.Null(WorkOrderFollowRules.Achievement(0, 100));
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData("DRAFT", true)]
    [InlineData("REJECTED", true)]
    [InlineData("SENT", false)]
    [InlineData("APPROVED", false)]
    public void Editable(string status, bool ok) => Assert.Equal(ok, WorkOrderFollowRules.Editable(status));

    [Fact]
    public void CurrentStep()
    {
        Assert.Equal(2, WorkOrderFollowRules.CurrentStep(new[] { (1, "SIGNED"), (2, "PENDING"), (3, "PENDING") }));
        Assert.Null(WorkOrderFollowRules.CurrentStep(new[] { (1, "SIGNED"), (2, "REJECTED"), (3, "PENDING") }));
        Assert.Null(WorkOrderFollowRules.CurrentStep(new[] { (1, "SIGNED") }));
    }

    // ---- AUTO Stock row (FG scan IN): manual never overwritten, stale auto removed, changed auto updated
    [Fact]
    public void StSync()
    {
        var existing = new[]
        {
            (1, 1, 10m, false),   // auto, FG still 10 -> untouched
            (1, 2, 5m, false),    // auto, FG now 7 -> update
            (1, 3, 4m, false),    // auto, no FG any more -> delete
            (1, 4, 99m, true),    // manual, FG 20 -> untouched
            (1, 5, 8m, true),     // manual, no FG -> untouched
            (2, 1, 3m, false),    // auto, FG 0 (no data) -> delete
        };
        var fg = new Dictionary<(int, int), decimal> { [(1, 1)] = 10m, [(1, 2)] = 7m, [(1, 4)] = 20m, [(1, 6)] = 6m, [(2, 1)] = 0m };
        var (up, del) = WorkOrderFollowRules.StSync(existing, fg);
        Assert.Equal(new[] { (1, 2, 7m), (1, 6, 6m) }, up);
        Assert.Equal(new[] { (1, 3), (2, 1) }, del);
    }

    [Fact]
    public void StSyncNothingStored() =>
        Assert.Equal(new[] { (5, 9, 12m) }, WorkOrderFollowRules.StSync(Array.Empty<(int, int, decimal, bool)>(), new Dictionary<(int, int), decimal> { [(5, 9)] = 12m }).Upsert);

    [Theory]
    [InlineData(1, true)]
    [InlineData(50, true)]
    [InlineData(0, false)]
    [InlineData(51, false)]
    public void Seq(int seq, bool ok) => Assert.Equal(ok, WorkOrderFollowRules.SeqOk(seq));

    // old callers send no "seq" -> W/O #1
    [Fact]
    public void BodySeqDefaultsToOne()
    {
        var o = new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web);
        Assert.Equal(1, System.Text.Json.JsonSerializer.Deserialize<CHR.Nexus.Api.Controllers.WorkOrderFollowController.MonthReq>("{\"month\":\"2026-11\"}", o).Seq);
        Assert.Equal(2, System.Text.Json.JsonSerializer.Deserialize<CHR.Nexus.Api.Controllers.WorkOrderFollowController.CellsReq>("{\"month\":\"2026-11\",\"cells\":[],\"seq\":2}", o).Seq);
    }

    // ---- IMPORT EXCEL review statuses
    [Fact]
    public void ImportRowsStatus()
    {
        var items = new Dictionary<int, WorkOrderFollowService.ItemRow>
        {
            [1] = new() { ItemId = 1, SortNo = 1, PartNo = "P1", PartName = "A" },
            [2] = new() { ItemId = 2, SortNo = 2, PartNo = "P2", PartName = "B" },
        };
        var cur = new Dictionary<int, Dictionary<string, Dictionary<string, decimal>>>
        {
            [1] = new() { ["OR"] = new() { ["1"] = 10m, ["2"] = 20m }, ["WO"] = new() { ["1"] = 5m } },
        };
        var cells = new List<WorkOrderFollowExcel.Cell>
        {
            new(1, "OR", 1, 10m, "G3"), new(1, "OR", 2, 20m, "H3"),   // SAME
            new(1, "WO", 1, 6m, "G4"), new(1, "WO", 2, 1m, "H4"),     // CHANGED (day 1 differs, day 2 new)
            new(2, "OR", 3, 4m, "I10"),                               // NEW
            new(9, "OR", 1, 1m, "G99"),                               // item not in plan -> skipped
        };
        var rows = WorkOrderFollowRules.ImportRows(cells, cur, items);
        Assert.Equal(new[] { "1|OR", "1|WO", "2|OR" }, rows.Select(r => r.Key));
        Assert.Equal(new[] { ImportReview.Same, ImportReview.Changed, ImportReview.New }, rows.Select(r => r.Status));
        Assert.Empty(rows[0].Fields);
        Assert.Equal(2, rows[1].Fields.Count);
        Assert.Equal("5", rows[1].Fields[0].Old);
        Assert.Equal("6", rows[1].Fields[0].New);
        Assert.Null(rows[1].Fields[1].Old);
    }

    [Fact]
    public void Month()
    {
        Assert.True(WorkOrderFollowRules.TryMonth("2026-11", out var m));
        Assert.Equal(new DateTime(2026, 11, 1), m);
        Assert.False(WorkOrderFollowRules.TryMonth("2026-13", out _));
    }
}
