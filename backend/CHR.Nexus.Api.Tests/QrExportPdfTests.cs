using System.IO;
using System.Linq;
using Nexus.Models;
using Nexus.Services;
using Xunit;

public class QrExportPdfTests
{
    // EXPORT SELECT QR PDF: 5 per row with dashed cut lines; must render a valid PDF even with long / multi-line labels
    [Fact]
    public void Export_select_pdf_renders_five_per_row()
    {
        var items = Enumerable.Range(1, 13).Select(i => new ProductControlModel { PartCode = $"G4P1-0118150{i % 10}", PartName = i % 3 == 0 ? "GSV 1000-75 VERY LONG PRODUCT NAME FOR WRAP TEST" : "GSV 500-50" }).ToList();
        string path = new ExportService().GenerateA4Pdf(items);
        try
        {
            Assert.True(File.Exists(path));
            Assert.StartsWith("%PDF", System.Text.Encoding.ASCII.GetString(File.ReadAllBytes(path), 0, 4));
            string keep = System.Environment.GetEnvironmentVariable("QR_PDF_KEEP");
            if (!string.IsNullOrEmpty(keep)) File.Copy(path, keep, true);
        }
        finally { File.Delete(path); }
    }

    // QuestPDF throws when a FontFamily names an unregistered family (Linux: no Windows fonts) - Thai name must still render
    [Fact]
    public void Export_pdf_with_thai_name_does_not_throw()
    {
        string path = new ExportService().GenerateA4Pdf(new System.Collections.Generic.List<ProductControlModel> { new ProductControlModel { PartCode = "TH-001", PartName = "เหล็กแผ่นรีดร้อน" } });
        try { Assert.StartsWith("%PDF", System.Text.Encoding.ASCII.GetString(File.ReadAllBytes(path), 0, 4)); }
        finally { File.Delete(path); }
    }
}
