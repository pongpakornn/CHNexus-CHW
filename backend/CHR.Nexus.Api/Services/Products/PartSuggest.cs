using Microsoft.Data.SqlClient;
using Nexus.Core;
using System;
using System.Collections.Generic;
using System.Linq;

namespace Nexus.Services
{
    // Search-box suggestions over every visible text column: prefix matches first, then contains (one UNION ALL round trip, TOP per column).
    public static class PartSuggest
    {
        // Kind = SQL expression for the label (literal 'PART NO' or a column), Text/Sub = SQL expressions, From/Where = source of this column
        public record Branch(string Kind, string Text, string Sub, string From, string Where = "1=1");

        // LIKE-safe text: [ % _ are literal
        public static string Like(string s) => (s ?? "").Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");

        // SELECT for one branch: @k = contains, @p = prefix; GROUP BY text so one customer is not offered 5 times
        public static string Sql(Branch b, int idx, int perColumn) =>
            $"SELECT * FROM (SELECT TOP {perColumn} {b.Text} AS T, MIN({b.Kind}) AS K, MIN({b.Sub}) AS S, CASE WHEN {b.Text} LIKE @p THEN 0 ELSE 1 END AS R, {idx} AS O " +
            $"FROM {b.From} WHERE {b.Where} AND {b.Text} LIKE @k GROUP BY {b.Text} ORDER BY R, T) b{idx}";

        public static List<(string Text, int Rank, int Order, string Kind, string Sub)> Query(SqlConnection conn, IEnumerable<Branch> branches, string q, Action<SqlCommand> addParams, int perColumn = 4)
        {
            var rows = new List<(string, int, int, string, string)>();
            var sql = string.Join(" UNION ALL ", branches.Select((b, i) => Sql(b, i, perColumn)));
            using var cmd = new SqlCommand(sql, conn) { CommandTimeout = 10 };
            cmd.Parameters.AddWithValue("@k", "%" + Like(q) + "%");
            cmd.Parameters.AddWithValue("@p", Like(q) + "%");
            addParams?.Invoke(cmd);
            using var r = cmd.ExecuteReader();
            while (r.Read()) rows.Add((r["T"]?.ToString() ?? "", Convert.ToInt32(r["R"]), Convert.ToInt32(r["O"]), r["K"]?.ToString() ?? "", r["S"]?.ToString() ?? ""));
            return rows;
        }

        // prefix before contains, then column order, then text; blank + duplicate (text, kind) dropped; max rows
        public static List<(string Text, string Kind, string Sub)> Rank(IEnumerable<(string Text, int Rank, int Order, string Kind, string Sub)> rows, int max = 10) =>
            rows.Where(x => !string.IsNullOrWhiteSpace(x.Text) && x.Text.Trim() != "-")
                .OrderBy(x => x.Rank).ThenBy(x => x.Order).ThenBy(x => x.Text, StringComparer.OrdinalIgnoreCase)
                .GroupBy(x => (x.Text.Trim().ToUpperInvariant(), x.Kind)).Select(g => g.First())
                .Take(max).Select(x => (x.Text.Trim(), x.Kind, x.Sub)).ToList();

        // Product Control (Nexus.Parts): every column of the table + custom fields + coils in stock. stk = null -> all stocks
        public static List<(string Text, string Kind, string Sub)> ForProducts(string q, int? stk, bool isMain)
        {
            if (string.IsNullOrWhiteSpace(q)) return new();
            string scope = stk == null ? "1=1" : isMain ? "p.IsShowInMaster = 1" : "EXISTS (SELECT 1 FROM Nexus.PartStocks ps WHERE ps.StockID = @stk AND ps.PartID = p.PartID)";
            var bs = new List<Branch>
            {
                new("'PRODUCT CODE'", "p.PartCode", "p.Description", "Nexus.Parts p", scope),
                new("'PART A'", "p.PartA", "p.PartCode", "Nexus.Parts p", scope),
                new("'PART NO'", "p.PartNumber", "p.PartCode", "Nexus.Parts p", scope),
                new("'PRODUCT NAME'", "p.Description", "p.PartCode", "Nexus.Parts p", scope),
                new("'CUSTOMER'", "p.Customer", "p.PartCode", "Nexus.Parts p", scope),
                new("'MODEL'", "p.Model", "p.PartCode", "Nexus.Parts p", scope),
                new("'CATEGORY'", "p.Category", "p.PartCode", "Nexus.Parts p", scope),
                new("'SUPPLIER'", "p.Supplier", "p.PartCode", "Nexus.Parts p", scope),
                new("'BIN'", "p.Bin", "p.PartCode", "Nexus.Parts p", scope),
            };
            if (Nexus.Helpers.DbSchema.HasPartB) bs.Add(new("'PART B'", "p.PartB", "p.PartCode", "Nexus.Parts p", scope));
            if (CustomFieldService.Ready) bs.Add(new("d.Label", "v.Value", "p.PartCode", "Nexus.PartFieldValues v JOIN Nexus.PartFieldDefs d ON d.FieldID = v.FieldID JOIN Nexus.Parts p ON p.PartID = v.PartID", scope));
            if (Nexus.Helpers.DbSchema.HasCoilRegister)
            {
                string cs = scope + " AND c.Status = 'IN'" + (stk == null ? "" : " AND c.StockID = @stk");
                bs.Add(new("'NUMBER COIL'", "c.CoilNo", "p.PartCode", "Nexus.Coils c JOIN Nexus.Parts p ON p.PartID = c.PartID", cs));
                bs.Add(new("'MASTER COIL'", "c.MotherCoil", "p.PartCode", "Nexus.Coils c JOIN Nexus.Parts p ON p.PartID = c.PartID", cs + " AND c.MotherCoil IS NOT NULL"));
            }
            using var conn = new SqlConnection(GlobalConfig.ConnStr);
            conn.Open();
            return Rank(Query(conn, bs, q.Trim(), c => { if (stk != null) c.Parameters.AddWithValue("@stk", stk.Value); }));
        }
    }
}
