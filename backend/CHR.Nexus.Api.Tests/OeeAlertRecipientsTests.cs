using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// OEE alerts: who receives them (Admin always · everyone else needs the OEE right AND a chosen position · default = head positions)
public class OeeAlertRecipientsTests
{
    private static OeeAlertUser U(string pos, bool oee, int level = 3, bool master = false) => new("u1", "User", pos, level, master, oee);

    [Fact]
    public void Admin_receives_without_position_or_oee_row()
    {
        Assert.True(OeeAlertRecipients.Receives(U("Administrator", false, level: 1), null));
        Assert.True(OeeAlertRecipients.Receives(U("", false, master: true), null));
    }

    [Theory]
    [InlineData("หัวหน้าแผนก")]
    [InlineData("หัวหน้าหน่วย")]
    [InlineData("ผู้จัดการทั่วไป")]
    [InlineData("ผู้ช่วยผู้จัดการฝ่าย")]
    [InlineData("รองประธาน")]
    public void Head_with_oee_receives_by_default(string pos) => Assert.True(OeeAlertRecipients.Receives(U(pos, true, level: 2), null));

    [Fact]
    public void Head_without_oee_does_not_receive() => Assert.False(OeeAlertRecipients.Receives(U("หัวหน้าแผนก", false, level: 2), null));

    [Fact]
    public void Employee_with_oee_does_not_receive_by_default() => Assert.False(OeeAlertRecipients.Receives(U("พนักงาน", true), null));

    [Fact]
    public void Configured_extra_position_with_oee_receives()
    {
        var chosen = new[] { "หัวหน้าแผนก", "พนักงาน" };
        Assert.True(OeeAlertRecipients.Receives(U("พนักงาน", true), chosen));
        Assert.False(OeeAlertRecipients.Receives(U("พนักงาน", false), chosen));   // chosen position still needs the OEE right
        Assert.False(OeeAlertRecipients.Receives(U("หัวหน้าหน่วย", true), chosen)); // a head left out of the choice is out
    }

    [Fact]
    public void Position_match_ignores_case() => Assert.True(OeeAlertRecipients.Receives(U("Asakai", true), new[] { "asakai" }));

    [Fact]
    public void Blank_position_never_matches_a_choice() => Assert.False(OeeAlertRecipients.Receives(U("", true), new[] { "" }));
}
