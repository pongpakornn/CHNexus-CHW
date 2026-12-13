using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;
using Nexus.Core;

namespace Nexus.Services;

// MACHINE RESULT "WORK ORDER" card: what is being made now. FiSMaC keeps the running job's part / target / start only in its own memory,
//   so missing fields come from the ERP W/O (PD20WOI1, read-only via ErpReadOnly: FWOQTY = the TARGET FiSMaC shows, FJOBTITLE = part name)
//   and the first status row of that W/O on the machine (start as our data sees it).
public sealed partial class OeeAnalyticsService
{
    private sealed record ErpWo(string PdCode, string Title, double? Qty, DateTime? PlanEnd, string Status, DateTime? Closed);
    private static readonly ErpWo NoWo = new(null, null, null, null, null, null);   // cached miss (not found / ERP off / ERP down)

    private static ErpWo ErpWorkOrder(string wo) => Cached("erpwo", wo, 600, () =>
    {
        if (string.IsNullOrWhiteSpace(GlobalConfig.ErpConnStr)) return NoWo;
        try
        {
            var csb = new SqlConnectionStringBuilder(GlobalConfig.ErpConnStr) { ConnectTimeout = 5 };
            using var c = new SqlConnection(csb.ConnectionString);
            using var cmd = new SqlCommand("SELECT TOP 1 FPDCODE, FJOBTITLE, FWOQTY, FENDDATE, FWOSTATUS, FCLSDATE FROM dbo.PD20WOI1 WITH (NOLOCK) WHERE FWONO = @wo", c) { CommandTimeout = 5 };
            cmd.Parameters.Add("@wo", SqlDbType.VarChar, 30).Value = wo;
            c.Open();
            using var tx = ErpReadOnly.Begin(c, cmd);
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return NoWo;
            string S(int i) => r.IsDBNull(i) ? null : Convert.ToString(r.GetValue(i))?.Trim();
            DateTime? D(int i) => r.IsDBNull(i) ? null : Convert.ToDateTime(r.GetValue(i));
            return new ErpWo(S(0), S(1), r.IsDBNull(2) ? null : Convert.ToDouble(r.GetValue(2)), D(3), S(4), D(5));
        }
        catch { return NoWo; }   // ERP unreachable: the card just shows what FiSMaC / OEE know
    });

    private sealed class FirstSeen { public DateTime? At; }
    private FirstSeen JobFirstSeen(Mach m, string order) => Cached("jobstart", $"{m.Key}|{order}", 600, () =>
    {
        using var c = Conn();
        return new FirstSeen { At = c.ExecuteScalar<DateTime?>("SELECT MIN(TIME_START) FROM dbo.status_data WHERE PDT_IP = @ip AND PDT_ID = @id AND JOB_ORDER = @order", new { ip = m.Ip, id = m.Id, order }) };
    });

    private object WoDetail(Dim dim, Mach m, string order)
    {
        if (string.IsNullOrEmpty(order)) return null;
        var cur = dim.Current.GetValueOrDefault(m.Key);
        var info = cur != null && string.Equals(cur.Job.Order, order, StringComparison.OrdinalIgnoreCase) ? cur.Job : dim.Jobs.GetValueOrDefault(order);
        var erp = ErpWorkOrder(order);
        string partName = info?.PartName ?? erp.Title;
        string partNo = info?.PartNo;
        if (string.IsNullOrEmpty(partNo) && !string.IsNullOrEmpty(partName))
        {
            var hits = dim.Parts.Where(p => string.Equals(p.Value?.Trim(), partName.Trim(), StringComparison.OrdinalIgnoreCase)).Select(p => p.Key).ToList();
            if (hits.Count == 1) partNo = hits[0];   // FiSMaC part code (part_map) whose name is the W/O title
        }
        DateTime? start = info?.Start; string startBy = start != null ? "FISMAC" : null;
        if (start == null && (start = JobFirstSeen(m, order).At) != null) startBy = "OEE";
        int? target = info?.Target > 0 ? info.Target : erp.Qty > 0 ? (int)Math.Round(erp.Qty.Value) : null;
        return new
        {
            order, partNo, partName, erpCode = erp.PdCode,
            start = Iso(start), startBy,   // FISMAC = job start FiSMaC saved · OEE = first time our data sees this W/O on the machine
            end = Iso(info?.End),          // job closed in FiSMaC (jb_data); null = still running
            target, targetBy = info?.Target > 0 ? "FISMAC" : target != null ? "ERP" : null,
            ng = info?.Ng,
            planEnd = Iso(erp.PlanEnd), erpStatus = erp.Status, erpClosed = Iso(erp.Closed)
        };
    }
}
