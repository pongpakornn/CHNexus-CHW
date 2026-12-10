using Nexus.Core;
using Nexus.Helpers;
using Xunit;

namespace CHR.Nexus.Api.Tests;

// Storage is static (Root set by Init): each test inits a fresh temp root; ImagesRoot is never set so it stays null.
[Collection("StorageStatic")]
public class StoragePathTests : IDisposable
{
    private static readonly char S = Path.DirectorySeparatorChar;
    private readonly string _tmp = Path.Combine(Path.GetTempPath(), "nexus-storage-test-" + Guid.NewGuid().ToString("N"));
    private readonly string _fb;

    public StoragePathTests()
    {
        _fb = Path.Combine(_tmp, "fallback");
        Storage.Init(Path.Combine(_tmp, "storage"), stockImages: Path.Combine(_fb, "stock"));
    }

    public void Dispose() { try { Directory.Delete(_tmp, true); } catch { } }

    // ---- Norm / Prefix
    [Theory]
    [InlineData("a\\b\\c")]
    [InlineData("a/b/c")]
    [InlineData("a\\b/c")]
    [InlineData("คลัง A\\รูป 1.jpg")]
    public void Norm_uses_only_os_separator(string input)
    {
        string r = Storage.Norm(input);
        string other = S == '/' ? "\\" : "/";
        Assert.False(r.Contains(other));
        Assert.Equal(input.Count(c => c == '\\' || c == '/'), r.Count(c => c == S));
    }

    [Fact] public void Norm_null_is_null() => Assert.Null(Storage.Norm(null));
    [Fact] public void Norm_empty_and_whitespace_unchanged() { Assert.Equal("", Storage.Norm("")); Assert.Equal("  ", Storage.Norm("  ")); }
    [Fact] public void Norm_keeps_thai_and_spaces() => Assert.Equal($"คลัง A{S}รูป 1.jpg", Storage.Norm("คลัง A\\รูป 1.jpg"));

    [Theory]
    [InlineData("a/b")]
    [InlineData("a\\b")]
    [InlineData("a/b/")]
    [InlineData("a\\b\\")]
    [InlineData("a/b//")]
    [InlineData("คลัง A\\")]
    public void Prefix_has_exactly_one_trailing_separator(string root)
    {
        string r = Storage.Prefix(root);
        Assert.EndsWith(S.ToString(), r);
        Assert.False(r.EndsWith("" + S + S));
    }

    [Fact] public void Prefix_empty_is_single_separator() => Assert.Equal(S.ToString(), Storage.Prefix(""));
    [Fact] public void Prefix_whitespace_keeps_text() => Assert.Equal(" " + S, Storage.Prefix(" "));

    // ---- Resolve
    [Fact]
    public void Resolve_backslash_and_slash_same_path_under_StockRoot()
    {
        string a = ImagePaths.Resolve("STORE-FG\\ABC-1.jpg"), b = ImagePaths.Resolve("STORE-FG/ABC-1.jpg");
        Assert.Equal(a, b);
        Assert.Equal(Path.Combine(ImagePaths.StockRoot, "STORE-FG", "ABC-1.jpg"), a);
    }

    [Fact] public void Resolve_plain_name_goes_to_LegacyRoot() => Assert.Equal(Path.Combine(ImagePaths.LegacyRoot, "abc.jpg"), ImagePaths.Resolve("abc.jpg"));
    [Fact] public void Resolve_StorePc_prefix_goes_to_StorePcRoot() => Assert.Equal(Path.Combine(ImagePaths.StorePcRoot, "x.jpg"), ImagePaths.Resolve("STOREPC: x.jpg"));
    [Fact] public void Resolve_StorePc_prefix_case_insensitive() => Assert.Equal(Path.Combine(ImagePaths.StorePcRoot, "x.jpg"), ImagePaths.Resolve("storepc:x.jpg"));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Resolve_blank_is_null(string s) => Assert.Null(ImagePaths.Resolve(s));

    [Fact]
    public void Resolve_thai_and_spaces_both_separators()
    {
        string expected = Path.Combine(ImagePaths.StockRoot, "คลัง A", "รูป 1.jpg");
        Assert.Equal(expected, ImagePaths.Resolve("คลัง A\\รูป 1.jpg"));
        Assert.Equal(expected, ImagePaths.Resolve(" คลัง A/รูป 1.jpg "));
    }

    [Fact] public void Resolve_trailing_separator_stays_under_StockRoot() => Assert.StartsWith(Storage.Prefix(ImagePaths.StockRoot), ImagePaths.Resolve("STORE-FG\\"));

    // ---- SafeCode
    [Theory]
    [InlineData("A\\B")]
    [InlineData("A/B")]
    [InlineData("A\\B/C")]
    [InlineData("คลัง\\A")]
    public void SafeCode_has_no_separators(string code)
    {
        string r = ImagePaths.SafeCode(code);
        Assert.False(r.Contains("\\"));
        Assert.False(r.Contains("/"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void SafeCode_blank_is_STOCK(string s) => Assert.Equal("STOCK", ImagePaths.SafeCode(s));

    [Fact] public void SafeCode_keeps_thai_and_inner_space() => Assert.Equal("คลัง A", ImagePaths.SafeCode(" คลัง A "));

    // ---- NextImageName (stored form always '\')
    [Fact]
    public void NextImageName_first_is_01_with_backslash()
    {
        string n = ImagePaths.NextImageName("STORE-FG", null, ".PNG");
        Assert.Equal("STORE-FG\\STORE-FG-01.png", n);
        Assert.False(n.Contains("/"));
    }

    [Fact]
    public void NextImageName_increments_past_existing_files()
    {
        File.WriteAllText(Path.Combine(ImagePaths.EnsureStockFolder("STORE-FG"), "STORE-FG-07.png"), "x");
        Assert.Equal("STORE-FG\\STORE-FG-08.jpg", ImagePaths.NextImageName("STORE-FG", null, ".jpg"));
    }

    [Theory]
    [InlineData("STORE-FG\\STORE-FG-05.jpg")]
    [InlineData("STORE-FG/STORE-FG-05.jpg")]
    public void NextImageName_reuses_current_number_stored_form_backslash(string current)
    {
        string n = ImagePaths.NextImageName("STORE-FG", current, ".png");
        Assert.Equal("STORE-FG\\STORE-FG-05.png", n);
        Assert.False(n.Contains("/"));
    }

    [Fact] public void NextImageName_blank_extension_defaults_png() => Assert.EndsWith(".png", ImagePaths.NextImageName("STORE-FG", null, "  "));
    [Fact] public void NextImageName_empty_code_uses_STOCK() => Assert.Equal("STOCK\\STOCK-01.png", ImagePaths.NextImageName("", null, ".png"));
    [Fact] public void NextImageName_slash_in_code_no_slash_in_result() => Assert.Equal("A-B\\A-B-01.png", ImagePaths.NextImageName("A/B", "", ".png"));

    [Fact]
    public void NextImageName_thai_code_with_spaces()
    {
        string n = ImagePaths.NextImageName("คลัง A", "คลัง A/คลัง A-03.jpg", ".png");
        Assert.Equal("คลัง A\\คลัง A-03.png", n);
        Assert.Equal("คลัง A\\คลัง A-01.png", ImagePaths.NextImageName("คลัง A", null, ".png").Replace("-03", "-01"));
    }

    // ---- ImageFallbackOf / MapExternal
    [Fact]
    public void ImageFallbackOf_maps_local_to_fallback()
    {
        string local = Path.Combine(Storage.StockImages, "STORE-FG", "a b.jpg");
        Assert.Equal(Path.Combine(_fb, "stock", "STORE-FG", "a b.jpg"), Storage.ImageFallbackOf(local));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public void ImageFallbackOf_blank_null(string s) => Assert.Null(Storage.ImageFallbackOf(s));

    [Fact] public void ImageFallbackOf_outside_roots_null() => Assert.Null(Storage.ImageFallbackOf(Path.Combine(_tmp, "elsewhere", "a.jpg")));

    [Theory]
    [InlineData("\\\\192.168.10.56\\ProgramCHR\\RPA - PR.xlsx", "RPA - PR.xlsx")]
    [InlineData("C:\\x\\y\\file.xlsx", "file.xlsx")]
    [InlineData("a/b/ไฟล์ 1.xlsx", "ไฟล์ 1.xlsx")]
    [InlineData("dir\\sub\\", "sub")]
    public void MapExternal_outside_path_becomes_file_in_excel_dir(string input, string name)
        => Assert.Equal(Path.Combine(Storage.Excel, name), Storage.MapExternal(input));

    [Fact] public void MapExternal_path_in_root_kept() { string p = Path.Combine(Storage.Root, "excel", "k.xlsx"); Assert.Equal(p, Storage.MapExternal(p)); }
    [Fact] public void MapExternal_blank_returned_as_is() { Assert.Equal("", Storage.MapExternal("")); Assert.Equal("  ", Storage.MapExternal("  ")); Assert.Null(Storage.MapExternal(null)); }
}
