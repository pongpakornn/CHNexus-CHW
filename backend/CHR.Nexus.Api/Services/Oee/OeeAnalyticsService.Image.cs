using System.Collections.Concurrent;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// product picture of a W/O: ERP W/O -> product code (FPDCODE) -> Nexus.Parts (PartA = FG code, PartB = WIP code), else the card's part no = PartNumber
public sealed partial class OeeAnalyticsService
{
    private static readonly ConcurrentDictionary<string, (string Url, DateTime At)> Images = new(StringComparer.OrdinalIgnoreCase);
    private static readonly TimeSpan ImageTtl = TimeSpan.FromMinutes(10);   // a picture added in CIMS shows up within this time

    /// <summary>waits for ERP / DB on the first call of a W/O</summary>
    private static string ProductImage(string order, string partNo)
    {
        if (string.IsNullOrWhiteSpace(order)) return null;
        if (Images.TryGetValue(order, out var hit) && DateTime.Now - hit.At < ImageTtl) return hit.Url;
        string url = hit.Url;
        try
        {
            using var c = new SqlConnection(GlobalConfig.ConnStr);
            int? id = c.ExecuteScalar<int?>(@"
                SELECT TOP 1 PartID FROM Nexus.Parts
                WHERE IsActive = 1 AND ImageFileName > '' AND ((@code <> '' AND (PartA = @code OR PartB = @code)) OR (@no <> '' AND PartNumber = @no))
                ORDER BY CASE WHEN @code <> '' AND (PartA = @code OR PartB = @code) THEN 0 ELSE 1 END, PartID",
                new { code = ErpWorkOrder(order).PdCode ?? "", no = partNo?.Trim() ?? "" }, commandTimeout: 10);
            url = id is { } p ? $"/api/images/part/{p}" : null;
        }
        catch { /* DB busy: keep the old answer, asked again after the TTL */ }
        Images[order] = (url, DateTime.Now);
        return url;
    }

    /// <summary>for the 1 s live build: never waits, an unknown W/O is looked up in the background and the open screens pull again</summary>
    private static string ProductImageLive(string order, string partNo)
    {
        if (string.IsNullOrWhiteSpace(order)) return null;
        bool known = Images.TryGetValue(order, out var hit);
        if (known && DateTime.Now - hit.At < ImageTtl) return hit.Url;
        if (ImageBusy.TryAdd(order, 0))
            Task.Run(() =>
            {
                try { if (ProductImage(order, partNo) != hit.Url) CHR.Nexus.Api.Web.LiveBus.Publish("oee"); }
                finally { ImageBusy.TryRemove(order, out _); }
            });
        return hit.Url;
    }
    private static readonly ConcurrentDictionary<string, byte> ImageBusy = new(StringComparer.OrdinalIgnoreCase);
}
