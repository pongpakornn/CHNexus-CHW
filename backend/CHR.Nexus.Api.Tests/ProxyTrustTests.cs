using System.Net;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Http;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// ClientIp trusted list is static: reset to "no config" before and after each test.
[Collection("ProxyTrustStatic")]
public class ProxyTrustTests : IDisposable
{
    public ProxyTrustTests() => ClientIp.InitTrusted(null);
    public void Dispose() => ClientIp.InitTrusted(null);

    private static bool T(string ip) => ClientIp.IsTrustedProxy(IPAddress.Parse(ip));

    [Fact]
    public void No_config_trusts_only_loopback()
    {
        Assert.True(T("127.0.0.1")); Assert.True(T("::1"));
        Assert.False(T("172.30.0.10")); Assert.False(T("10.0.0.1"));
        Assert.False(ClientIp.IsTrustedProxy(null));
    }

    [Fact]
    public void Single_ip_is_exact_host()
    {
        Assert.Empty(ClientIp.InitTrusted(new[] { "172.30.0.10" }));
        Assert.True(T("172.30.0.10")); Assert.False(T("172.30.0.11")); Assert.True(T("127.0.0.1"));
    }

    [Fact]
    public void Cidr_trusts_range_only()
    {
        Assert.Empty(ClientIp.InitTrusted(new[] { "172.30.0.0/24" }));
        Assert.True(T("172.30.0.5")); Assert.False(T("172.30.1.5"));
    }

    [Fact]
    public void Ipv4_mapped_peer_matches_ipv4_entry()
    {
        ClientIp.InitTrusted(new[] { "172.30.0.10" });
        Assert.True(T("::ffff:172.30.0.10")); Assert.False(T("::ffff:172.30.0.11"));
    }

    [Fact]
    public void Invalid_entries_ignored_without_throwing()
    {
        var w = ClientIp.InitTrusted(new[] { "abc", "172.30.0.0/99", "172.30.0.0/" });
        Assert.Equal(3, w.Count);
        Assert.False(T("172.30.0.10")); Assert.True(T("127.0.0.1"));
    }

    [Theory]
    [InlineData("0.0.0.0/0")]
    [InlineData("::/0")]
    public void Trust_everyone_is_refused(string entry)
    {
        Assert.Single(ClientIp.InitTrusted(new[] { entry }));
        Assert.False(T("8.8.8.8")); Assert.False(T("2001:db8::1"));
    }

    [Fact]
    public void Whitespace_and_empty_entries()
    {
        var w = ClientIp.InitTrusted(new[] { "", "   ", null, "  172.30.0.10  " });
        Assert.Empty(w);
        Assert.True(T("172.30.0.10"));
    }

    private static DefaultHttpContext Ctx(string peer, string xff)
    {
        var c = new DefaultHttpContext();
        c.Connection.RemoteIpAddress = IPAddress.Parse(peer);
        if (xff != null) c.Request.Headers["X-Forwarded-For"] = xff;
        return c;
    }

    [Fact]
    public void Of_uses_first_xff_when_peer_trusted()
    {
        ClientIp.InitTrusted(new[] { "172.30.0.10" });
        Assert.Equal("203.0.113.7", ClientIp.Of(Ctx("172.30.0.10", "203.0.113.7, 10.0.0.1")));
        Assert.Equal("203.0.113.7", ClientIp.Of(Ctx("127.0.0.1", "203.0.113.7")));
    }

    [Fact]
    public void Of_returns_peer_when_untrusted()
    {
        ClientIp.InitTrusted(new[] { "172.30.0.10" });
        Assert.Equal("172.30.0.11", ClientIp.Of(Ctx("172.30.0.11", "203.0.113.7")));
    }
}
