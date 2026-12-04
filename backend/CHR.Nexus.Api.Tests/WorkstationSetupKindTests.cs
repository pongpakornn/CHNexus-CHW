using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// PLAN-1206 W (script 135): RUN time on a SETUP Kanban card is setup loss -> logged as CHANGEOVER; every other mode / type stays as it is
public class WorkstationSetupKindTests
{
    [Theory]
    [InlineData("RUN", "SETUP", "CHANGEOVER")]
    [InlineData("RUN", "PRODUCTION", "RUN")]
    [InlineData("RUN", null, "RUN")]
    [InlineData("BREAK", "SETUP", "BREAK")]
    [InlineData("REPAIR", "SETUP", "REPAIR")]
    [InlineData("IDLE", "SETUP", "IDLE")]
    public void Setup_run_time_is_changeover(string mode, string type, string kind) => Assert.Equal(kind, WsFlow.LogKind(mode, type));
}
