using CHR.Nexus.Api.Controllers;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// T2: Gantt lists press machines only (real Master.Machines names, 2026-12-05)
public class PlanMachinesTests
{
    [Theory]
    [InlineData("เครื่องปั๊ม (Press Machine)", true)]
    [InlineData("เครื่องปั๊ม(PressMachine)", true)]
    [InlineData("Press Machine 200T", true)]
    [InlineData("เครื่องอัดลม (Air Compressor)", false)]
    [InlineData("ปั๊มลม", false)]
    [InlineData("เครื่องพับ (Press Brake )", false)]
    [InlineData("Filter Press No.1", false)]
    [InlineData(null, false)]
    public void IsPress(string name, bool expected) => Assert.Equal(expected, EquipmentController.IsPress(name));
}
