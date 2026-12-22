using CHR.Nexus.Api.Controllers;

namespace CHR.Nexus.Api.Tests;
using Xunit;

// Forecast / Order opens on today's month, not the newest forecast month (2027 data must not be the default)
public class ForecastDefaultMonthTests
{
    static readonly DateTime Now = new(DateTime.Today.Year, DateTime.Today.Month, 1);

    [Fact] public void Empty_IsThisMonth() => Assert.Equal(Now, ForecastController.DefaultMonth(new List<DateTime>()));
    [Fact] public void FutureData_StillThisMonth() => Assert.Equal(Now, ForecastController.DefaultMonth(new List<DateTime> { Now.AddMonths(-1), Now, Now.AddMonths(14) }));
    [Fact] public void NoDataThisMonth_NewestPast() => Assert.Equal(Now.AddMonths(-2), ForecastController.DefaultMonth(new List<DateTime> { Now.AddMonths(-5), Now.AddMonths(-2), Now.AddMonths(12) }));
    [Fact] public void OnlyFuture_FirstFuture() => Assert.Equal(Now.AddMonths(3), ForecastController.DefaultMonth(new List<DateTime> { Now.AddMonths(13), Now.AddMonths(3) }));
}
