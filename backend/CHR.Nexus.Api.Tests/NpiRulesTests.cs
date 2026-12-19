using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// NPI task status / approval / KPI rules (PLAN-npi R1-R9 + decisions 1, 2, 6)
public class NpiRulesTests
{
    static readonly DateTime T = new(2026, 12, 19);
    static DateTime? D(string s) => s == null ? null : DateTime.Parse(s);

    [Theory]
    [InlineData("NOT_STARTED", "SEND", "SUBMITTED")]
    [InlineData("IN_PROGRESS", "SEND", "SUBMITTED")]
    [InlineData("REJECTED", "SEND", "SUBMITTED")]
    [InlineData("SUBMITTED", "SEND", null)]          // no double send
    [InlineData("ACCEPTED", "SEND", null)]
    [InlineData("SUBMITTED", "ACCEPT", "ACCEPTED")]
    [InlineData("SUBMITTED", "REJECT", "REJECTED")]
    [InlineData("IN_PROGRESS", "ACCEPT", null)]      // only a submitted revision can be judged
    [InlineData("ACCEPTED", "REJECT", null)]
    [InlineData("ACCEPTED", "REOPEN", "IN_PROGRESS")]
    [InlineData("SUBMITTED", "REOPEN", null)]
    [InlineData("IN_PROGRESS", "DELETE", null)]
    public void Transitions(string from, string action, string expected) => Assert.Equal(expected, NpiRules.Next(from, action));

    [Fact]
    public void EditStartsTaskAndLocks()
    {
        Assert.Equal("IN_PROGRESS", NpiRules.StatusAfterEdit("NOT_STARTED"));
        Assert.Equal("REJECTED", NpiRules.StatusAfterEdit("REJECTED"));
        Assert.True(NpiRules.IsLocked("SUBMITTED"));
        Assert.True(NpiRules.IsLocked("ACCEPTED"));
        Assert.False(NpiRules.IsLocked("REJECTED"));
    }

    [Fact]
    public void ProjectStatusFollowsTasks()
    {
        Assert.Equal("PLANNING", NpiRules.ProjectStatus(new string[0]));
        Assert.Equal("PLANNING", NpiRules.ProjectStatus(new[] { "NOT_STARTED", "NOT_STARTED" }));
        Assert.Equal("IN_PROGRESS", NpiRules.ProjectStatus(new[] { "NOT_STARTED", "IN_PROGRESS" }));
        Assert.Equal("COMPLETED", NpiRules.ProjectStatus(new[] { "ACCEPTED", "ACCEPTED" }));
        Assert.Equal("IN_PROGRESS", NpiRules.ProjectStatus(new[] { "ACCEPTED", "REJECTED" }));      // a later reject reopens the project
        Assert.Equal("IN_PROGRESS", NpiRules.ProjectStatus(new[] { "ACCEPTED", "NOT_STARTED" }));   // a new task too
    }

    [Fact]
    public void SendRequirements()
    {
        Assert.Empty(NpiRules.SendMissing(T, T, "u1", 100, 1, 1));
        Assert.Equal(6, NpiRules.SendMissing(null, null, " ", 75, 0, 0).Count);
        Assert.Single(NpiRules.SendMissing(T, T, "u1", 75, 3, 1));   // progress must be 100
        Assert.Single(NpiRules.SendMissing(T, T, "u1", 100, 1, 0));  // EXAM PDF required
    }

    [Fact]
    public void WhoMaySend()
    {
        var members = new[] { "m1", "m2" };
        Assert.True(NpiRules.CanWork("M1", true, false, "lead", "resp", members));   // case-insensitive ids
        Assert.True(NpiRules.CanWork("lead", true, false, "lead", "resp", members));
        Assert.True(NpiRules.CanWork("resp", true, false, "lead", "resp", members));
        Assert.False(NpiRules.CanWork("m1", false, false, "lead", "resp", members)); // no EDIT right
        Assert.False(NpiRules.CanWork("other", true, false, "lead", "resp", members));
        Assert.True(NpiRules.CanWork("other", false, true, "lead", "resp", members)); // NpiAdmin
    }

    [Fact]
    public void WhoMayApprove()
    {
        Assert.True(NpiRules.IsApprover("lead", true, false, "lead", "resp"));
        Assert.True(NpiRules.IsApprover("resp", true, false, "lead", "resp"));
        Assert.False(NpiRules.IsApprover("resp", false, false, "lead", "resp"));     // needs NpiApprove
        Assert.False(NpiRules.IsApprover("m1", true, false, "lead", "resp"));        // a member with the right is not the head
        Assert.False(NpiRules.IsApprover("resp", true, false, "lead", null));
        Assert.True(NpiRules.IsApprover("x", false, true, "lead", "resp"));          // NpiAdmin
        Assert.True(NpiRules.IsSelfApproval("Lead", "lead"));                       // sender may never judge own revision
        Assert.False(NpiRules.IsSelfApproval("lead", "m1"));
        Assert.False(NpiRules.IsSelfApproval("lead", null));
    }

    [Fact]
    public void LeaderMustBeCandidate()
    {
        Assert.True(NpiRules.IsAllowedLeader("Head1", new[] { "head1", "head2" }));
        Assert.False(NpiRules.IsAllowedLeader("staff", new[] { "head1" }));
        Assert.False(NpiRules.IsAllowedLeader("head1", new string[0]));   // no candidate = nobody, NpiAdmin included
        Assert.False(NpiRules.IsAllowedLeader(null, new[] { "head1" }));
    }

    [Fact]
    public void ResponseSetOnlyByLeaderOrAdmin()
    {
        Assert.True(NpiRules.CanSetResponse("lead", false, "lead", null, "m1"));
        Assert.True(NpiRules.CanSetResponse("x", true, "lead", "m1", "m2"));          // NpiAdmin
        Assert.False(NpiRules.CanSetResponse("m1", false, "lead", null, "m1"));       // member cannot make themselves approver
        Assert.False(NpiRules.CanSetResponse("m1", false, "lead", "m2", "m1"));
        Assert.False(NpiRules.CanSetResponse("m1", false, "lead", "m2", null));       // nor clear it
        Assert.True(NpiRules.CanSetResponse("m1", false, "lead", "m2", " M2 "));      // unchanged = fine
        Assert.True(NpiRules.CanSetResponse("m1", false, "lead", null, null));
    }

    [Fact]
    public void EvidenceUploaderCannotAccept()
    {
        Assert.True(NpiRules.IsSelfApproval("resp", "m1", new[] { "m2", "RESP" }));
        Assert.True(NpiRules.IsSelfApproval("m1", "m1", new string[0]));
        Assert.False(NpiRules.IsSelfApproval("resp", "m1", new[] { "m1", "m2" }));
        Assert.False(NpiRules.IsSelfApproval("resp", "m1", null));
    }

    [Theory]
    [InlineData("IMAGE", "a.png", "image/png")]
    [InlineData("EXAM", "a.PDF", "application/pdf")]
    [InlineData("MODEL", "a.glb", "model/gltf-binary")]
    [InlineData("EVIDENCE", "a.pdf", null)]   // evidence always downloads
    [InlineData("EVIDENCE", "a.png", null)]
    [InlineData("IMAGE", "a.pdf", null)]      // kind and extension must agree
    [InlineData("MODEL", "a.stl", null)]
    public void InlineOnlyMatchingKind(string kind, string name, string expected) => Assert.Equal(expected, NpiFiles.InlineType(kind, name));

    [Theory]
    [InlineData(".pdf", true)]
    [InlineData(".3mf", true)]
    [InlineData("", false)]
    [InlineData(".", false)]
    [InlineData(".PDF", false)]               // caller lower-cases first
    [InlineData(".p df", false)]
    [InlineData(".abcdefghijk", false)]
    [InlineData(".a\\b", false)]
    public void SafeExt(string ext, bool ok) => Assert.Equal(ok, NpiFiles.IsSafeExt(ext));

    [Fact]
    public void LateAtRiskOnTime()
    {
        Assert.True(NpiRules.IsLate("IN_PROGRESS", D("2026-12-18"), null, T));
        Assert.False(NpiRules.IsLate("IN_PROGRESS", D("2026-12-18"), D("2026-12-25"), T));   // ReviseDate wins
        Assert.False(NpiRules.IsLate("ACCEPTED", D("2026-12-01"), null, T));
        Assert.False(NpiRules.IsLate("IN_PROGRESS", null, null, T));
        Assert.True(NpiRules.IsAtRisk("IN_PROGRESS", D("2026-12-26"), null, T, 7));
        Assert.True(NpiRules.IsAtRisk("IN_PROGRESS", D("2026-12-19"), null, T, 7));          // due today
        Assert.False(NpiRules.IsAtRisk("IN_PROGRESS", D("2026-12-27"), null, T, 7));
        Assert.False(NpiRules.IsAtRisk("IN_PROGRESS", D("2026-12-18"), null, T, 7));         // already late
        Assert.True(NpiRules.IsOnTime("ACCEPTED", new DateTime(2026, 12, 10, 16, 0, 0), D("2026-12-10"), null));
        Assert.False(NpiRules.IsOnTime("ACCEPTED", D("2026-12-11"), D("2026-12-10"), null));
        Assert.False(NpiRules.IsOnTime("SUBMITTED", D("2026-12-01"), D("2026-12-10"), null));
    }

    [Fact]
    public void KpiPct()
    {
        Assert.Equal(0m, NpiRules.Pct(0, 0));
        Assert.Equal(33.3m, NpiRules.Pct(1, 3));
        Assert.Equal(100m, NpiRules.Pct(38, 38));
    }

    [Fact]
    public void Depts()
    {
        Assert.Equal("PE,ENG", NpiRules.CleanDepts(" pe, ENG ,PE"));
        Assert.Null(NpiRules.CleanDepts(""));
        Assert.Throws<InvalidOperationException>(() => NpiRules.CleanDepts("PE,XYZ"));
    }

    [Fact]
    public void LeaderCandidates()
    {
        // PLAN-npi-2 A: every manager / head in any department, no ประธาน
        Assert.True(NpiRules.IsLeaderCandidate("หัวหน้าแผนก"));
        Assert.True(NpiRules.IsLeaderCandidate("หัวหน้าหน่วย"));
        Assert.True(NpiRules.IsLeaderCandidate("ผู้จัดการฝ่าย"));
        Assert.True(NpiRules.IsLeaderCandidate("ผู้ช่วย ผู้จัดการฝ่าย"));        // stray space in the users table
        Assert.True(NpiRules.IsLeaderCandidate("รองผู้จัดการทั่วไป"));
        Assert.False(NpiRules.IsLeaderCandidate("ประธาน"));
        Assert.False(NpiRules.IsLeaderCandidate("รองประธาน"));
        Assert.False(NpiRules.IsLeaderCandidate("พนักงาน"));
        Assert.False(NpiRules.IsLeaderCandidate("Administrator"));
        Assert.False(NpiRules.IsLeaderCandidate(null));
    }

    [Fact]
    public void SignNoticeRecipients()
    {
        Assert.Equal(new[] { "lead", "resp" }, NpiRules.SignRecipients("lead", "resp", "m1"));
        Assert.Equal(new[] { "lead" }, NpiRules.SignRecipients("lead", "Lead ", "m1"));     // same person once
        Assert.Equal(new[] { "resp" }, NpiRules.SignRecipients("lead", "resp", "LEAD"));    // never back to the sender
        Assert.Empty(NpiRules.SignRecipients("m1", null, "m1"));
        Assert.Equal("m1", NpiRules.ResultRecipient("ACCEPT", "m1", "lead"));
        Assert.Equal("m1", NpiRules.ResultRecipient("REJECT", "m1", "resp"));
        Assert.Null(NpiRules.ResultRecipient("REOPEN", "m1", "lead"));                    // reopen = no message
        Assert.Null(NpiRules.ResultRecipient("ACCEPT", "admin", "ADMIN"));                // not to the judge himself
        Assert.Null(NpiRules.ResultRecipient("ACCEPT", null, "lead"));
    }

    [Fact]
    public void RemarkCannotCarryChatTokens()
    {
        Assert.Equal("ไม่ผ่าน", NpiRules.StripTokens("ไม่ผ่าน [[NPISIGN:5]]"));
        Assert.Equal("a ] b [x", NpiRules.StripTokens("a [[[[NPISIGN:1]]]] b [[[x"));   // no [[ / ]] left
        Assert.Equal("a ] b", NpiRules.StripTokens("a ]]]] b"));
        Assert.Equal("", NpiRules.StripTokens(null));
        Assert.Equal("[ok] fine", NpiRules.StripTokens("[ok] fine"));
    }

    [Fact]
    public void ResponderPool()
    {
        var none = new List<(string, string)>();
        Assert.True(NpiRules.IsResponder("x", null, "y", "หัวหน้าแผนก", none));          // empty pool = any org, any head
        Assert.False(NpiRules.IsResponder("x", null, "y", "พนักงาน", none));
        var eng = new List<(string, string)> { ("DIVISION", "ฝ่ายวิศวกรรมและเทคโนโลยี") };
        Assert.True(NpiRules.IsResponder("ฝ่าย วิศวกรรมเเละเทคโนโลยี", null, null, "ผู้จัดการ", eng));   // เเ / แ and spaces
        Assert.False(NpiRules.IsResponder("ฝ่ายผลิต", null, null, "ผู้จัดการ", eng));
        Assert.False(NpiRules.IsResponder("ฝ่ายวิศวกรรมและเทคโนโลยี", null, null, "พนักงาน", eng));
        var pos = new List<(string, string)> { ("POSITION", "หัวหน้าแผนก") };
        Assert.True(NpiRules.IsResponder("any", null, null, "หัวหน้า แผนก", pos));
        Assert.False(NpiRules.IsResponder("any", null, null, "ผู้จัดการ", pos));          // manager not listed
        var su = new List<(string, string)> { ("SECTION", "QC"), ("UNIT", "PE") };
        Assert.True(NpiRules.IsResponder("a", "qc", "z", "หัวหน้างาน", su));
        Assert.True(NpiRules.IsResponder("a", "z", "PE", "หัวหน้างาน", su));
        Assert.False(NpiRules.IsResponder("a", "z", "z", "หัวหน้างาน", su));
    }
}
