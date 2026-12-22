using CHR.Nexus.Api.Web;
using CHR.Nexus.Api.Web.Auth;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Hosting.Internal;
using Microsoft.Extensions.Logging.Abstractions;
using Nexus.Core;
using Nexus.Models;
using Nexus.Services;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// CHW edition: without settings nothing points at a network server
[Collection("StorageStatic")]
public class ChwEditionTests : IDisposable
{
    private readonly string _tmp = Path.Combine(Path.GetTempPath(), "nexus-chw-test-" + Guid.NewGuid().ToString("N"));
    public void Dispose() { try { Directory.Delete(_tmp, true); } catch { } }

    private static IConfiguration Cfg(params (string Key, string Value)[] items) =>
        new ConfigurationBuilder().AddInMemoryCollection(items.ToDictionary(x => x.Key, x => x.Value)).Build();

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void Folders_without_setting_are_local(string none)
    {
        Storage.Init(_tmp, stockImages: none, legacyImages: none, storePcImages: none, imagesRoot: none);
        SignatureStore.Init(none);
        ChatFiles.Init(none, none);
        foreach (var p in new[] { SignatureStore.Root, ChatFiles.FilesRoot, ChatFiles.ImagesRoot, Storage.StockImages, Storage.StorePcImages, Storage.Excel })
            Assert.StartsWith(Path.GetFullPath(_tmp), p, StringComparison.Ordinal);
        Assert.True(Directory.Exists(ChatFiles.FilesRoot) && Directory.Exists(ChatFiles.ImagesRoot));
        Assert.Empty(Storage.ImageFallbacks);
    }

    [Fact]
    public void Configured_folders_are_kept()
    {
        Storage.Init(_tmp);
        string a = Path.Combine(_tmp, "a"), b = Path.Combine(_tmp, "b"), s = Path.Combine(_tmp, "s");
        SignatureStore.Init(s);
        ChatFiles.Init(a, b);
        Assert.Equal((s, a, b), (SignatureStore.Root, ChatFiles.FilesRoot, ChatFiles.ImagesRoot));
        Assert.False(Directory.Exists(a));
        SignatureStore.Init(null);
    }

    [Fact]
    public void Shipped_appsettings_has_no_server_address()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null && !File.Exists(Path.Combine(dir.FullName, "backend", "CHR.Nexus.Api", "appsettings.json"))) dir = dir.Parent;
        Assert.NotNull(dir);
        string text = File.ReadAllText(Path.Combine(dir.FullName, "backend", "CHR.Nexus.Api", "appsettings.json"));
        Assert.DoesNotContain("192.168.", text, StringComparison.Ordinal);
        Assert.DoesNotContain(@"\\\\", text, StringComparison.Ordinal);   // UNC prefix in JSON; ordinal: a Thai culture ignores punctuation
    }

    [Theory]
    [InlineData(null, 0)]
    [InlineData("false", 0)]
    [InlineData("true", 3)]
    public void Oee_services_run_only_when_enabled(string value, int expected)
    {
        var services = new ServiceCollection();
        services.AddOeeServices(Cfg(("Oee:Enabled", value)));
        Assert.Equal(expected, services.Count(d => d.ServiceType == typeof(IHostedService)));
    }

    [Fact]
    public async Task Oee_live_feed_stays_off_without_host()
    {
        var feed = new OeeLiveFeed(Cfg(("Oee:FeedHello", "AQID"), ("Oee:FeedForce", "true")), new HostingEnvironment { EnvironmentName = "Production" }, NullLogger<OeeLiveFeed>.Instance);
        await feed.StartAsync(default);
        Assert.Null(OeeLiveFeed.LagSec);
        await feed.StopAsync(default);
    }

    // lines that need a database or the whole host to run: the source is read
    [Theory]
    [InlineData("Controllers/PR/PrController.cs", "remark = (req.Remark ?? \"\").Trim()")]
    [InlineData("Services/Scanner/ScanService.cs", "ORDER BY LastUsed DESC), N'');")]
    [InlineData("Program.cs", "Nexus.Services.PalletService.SourceConn = builder.Configuration.GetConnectionString(\"Pallet\");")]
    public void Source_has_the_chw_line_and_no_chr_default(string file, string line)
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null && !File.Exists(Path.Combine(dir.FullName, "backend", "CHR.Nexus.Api", file))) dir = dir.Parent;
        Assert.NotNull(dir);
        string text = File.ReadAllText(Path.Combine(dir.FullName, "backend", "CHR.Nexus.Api", file));
        Assert.Contains(line, text, StringComparison.Ordinal);
        Assert.DoesNotContain("41304134", text, StringComparison.Ordinal);
        Assert.DoesNotContain("ซ่อมแม่พิมพ์", text, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    public void Pr_export_without_target_explains(string target)
    {
        ExportService.PrExcelTarget = target;
        var ex = Assert.Throws<InvalidOperationException>(() => new ExportService().ExportPRToExcel(Array.Empty<PRModel>()));
        Assert.Contains("Storage:PrExcelTarget", ex.Message);
    }

    // Packing Card, Pallet Control / Master and CHECK PALLET are switched off (Edition): saved ticks and level 1 do not open them
    [Theory]
    [InlineData(1)]
    [InlineData(3)]
    public void Switched_off_modules_have_no_right(int level)
    {
        var s = new UserSession
        {
            UserId = "u", UserLevel = level,
            Permissions = new[] { "PalletControl", "palletscan", "PackingCard", "MultiScanner", "ReadyOut" }
                .Select(id => new UserPermission { SystemId = id, CanView = true, CanAdd = true, CanEdit = true, CanDelete = true, CanApprove = true }).ToList()
        };
        Assert.False(s.CanViewPallet);
        Assert.False(s.CanEditPallet);
        Assert.False(s.CanPalletScan);
        Assert.False(s.CanViewPackingCard);
        Assert.True(s.CanViewScannerMenu);
        Assert.True(s.CanReadyOut);
        var can = MeDto.From(s).Can;
        Assert.All(new[] { "palletControl", "palletControlEdit", "palletScan", "pickList" }, k => Assert.False(can[k], k));
        Assert.True(can["readyOut"] && can["scanner"]);
    }
}
