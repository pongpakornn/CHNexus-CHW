// LocalDbSync: copy the whole CHR-Nexus database (schema + data) from the main server
// into a NEW database on นนท์'s local SQL Server, then (with --swap) rename it to CHR-NEXUS.
// The source is only read (SELECT + SMO scripting). Nothing on the target is dropped:
// the old local CHR-NEXUS is renamed to CHR-NEXUS_old_<yyyyMMdd_HHmm>.
//
// Usage (run.sh passes the connection strings from dotnet user-secrets, never printed):
//   SRC_CS=<Main>  DST_CS=<Local>  dotnet run -- build [TargetDb]   -> builds TargetDb (default CHR-NEXUS_SYNC) + verifies counts
//   SRC_CS=<Main>  DST_CS=<Local>  dotnet run -- swap  [TargetDb]   -> CHR-NEXUS -> CHR-NEXUS_old_*, TargetDb -> CHR-NEXUS
using System.Collections.Specialized;
using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.SqlServer.Management.Common;
using Microsoft.SqlServer.Management.Smo;

string Env(string k) => Environment.GetEnvironmentVariable(k) ?? throw new Exception($"missing env {k}");
var mode = args.Length > 0 ? args[0] : "build";
var target = args.Length > 1 ? args[1] : "CHR-NEXUS_SYNC";
const string LiveName = "CHR-NEXUS";

var dstMaster = new SqlConnectionStringBuilder(Env("DST_CS")) { InitialCatalog = "master" }.ConnectionString;
if (!new SqlConnectionStringBuilder(dstMaster).DataSource.Contains("DESKTOP-TJ7525D", StringComparison.OrdinalIgnoreCase))
    throw new Exception("Target must be the local DESKTOP-TJ7525D server");

if (mode == "swap") { Swap(); return; }

var srcCs = Env("SRC_CS");
using var src = new SqlConnection(srcCs);
src.Open();
if ((string)new SqlCommand("SELECT DB_NAME()", src).ExecuteScalar() != "CHR-Nexus") throw new Exception("Source must be CHR-Nexus");
var srcServer = new SqlConnectionStringBuilder(srcCs).DataSource;
if (srcServer.Contains("DESKTOP-TJ7525D", StringComparison.OrdinalIgnoreCase)) throw new Exception("Source must not be the local server");

var smo = new Server(new ServerConnection(new SqlConnection(srcCs)));
var db = smo.Databases["CHR-Nexus"];
Console.WriteLine($"source: CHR-Nexus ({db.Collation}) -> target: {target}");

// 1) new empty database (never overwrite an existing one)
using (var m = new SqlConnection(dstMaster))
{
    m.Open();
    if (new SqlCommand($"SELECT DB_ID(N'{target}')", m).ExecuteScalar() is not DBNull)
        throw new Exception($"{target} already exists on the local server - rename or drop it first");
    new SqlCommand($"CREATE DATABASE [{target}] COLLATE {db.Collation}", m).ExecuteNonQuery();
}
var dstCs = new SqlConnectionStringBuilder(dstMaster) { InitialCatalog = target }.ConnectionString;
using var dst = new SqlConnection(dstCs);
dst.Open();
void Run(StringCollection sc, string what, List<string>? errors = null)
{
    foreach (var s in sc)
    {
        try { new SqlCommand(s, dst) { CommandTimeout = 0 }.ExecuteNonQuery(); }
        catch (SqlException e) { if (errors == null) throw new Exception($"{what}: {e.Message}", e); errors.Add($"{what}: {e.Message}"); return; }
    }
}

// 2) schemas
using (var r = new SqlCommand("SELECT name FROM sys.schemas WHERE schema_id BETWEEN 5 AND 16383 ORDER BY name", src).ExecuteReader())
{
    var names = new List<string>(); while (r.Read()) names.Add(r.GetString(0)); r.Close();
    foreach (var n in names) new SqlCommand($"CREATE SCHEMA [{n}]", dst).ExecuteNonQuery();
    Console.WriteLine($"schemas {names.Count}");
}

// 3) tables with keys / defaults / checks / indexes (no FK, no triggers yet: data first)
var tOpt = new ScriptingOptions
{
    DriPrimaryKey = true, DriUniqueKeys = true, DriChecks = true, DriDefaults = true, DriIndexes = true,
    ClusteredIndexes = true, NonClusteredIndexes = true, Indexes = true, DriForeignKeys = false, Triggers = false,
    SchemaQualify = true, NoCollation = false, NoFileGroup = true, Statistics = false, ExtendedProperties = true, IncludeIfNotExists = false,
};
db.PrefetchObjects(typeof(Table), tOpt);
var tables = db.Tables.Cast<Table>().Where(t => !t.IsSystemObject).OrderBy(t => t.Schema).ThenBy(t => t.Name).ToList();
foreach (var t in tables) Run(t.Script(tOpt), $"table {t.Schema}.{t.Name}");
Console.WriteLine($"tables {tables.Count}");

// 4) data: bulk copy with identity values kept, constraints checked (stay trusted)
long total = 0;
foreach (var t in tables)
{
    var cols = t.Columns.Cast<Column>().Where(c => !c.Computed && c.DataType.SqlDataType != SqlDataType.Timestamp).Select(c => $"[{c.Name}]").ToList();
    using var cmd = new SqlCommand($"SELECT {string.Join(",", cols)} FROM [{t.Schema}].[{t.Name}]", src) { CommandTimeout = 0 };
    using var rd = cmd.ExecuteReader();
    using var bc = new SqlBulkCopy(dst, SqlBulkCopyOptions.KeepIdentity | SqlBulkCopyOptions.KeepNulls | SqlBulkCopyOptions.CheckConstraints | SqlBulkCopyOptions.TableLock, null)
    { DestinationTableName = $"[{t.Schema}].[{t.Name}]", BulkCopyTimeout = 0, BatchSize = 5000 };
    foreach (var c in cols) bc.ColumnMappings.Add(c.Trim('[', ']'), c.Trim('[', ']'));
    bc.WriteToServer(rd);
    total += bc.RowsCopied;
}
Console.WriteLine($"rows copied {total}");

// 5) foreign keys, triggers, then functions / views / procs (retry for dependency order), synonyms
var errors = new List<string>();
foreach (var t in tables) foreach (ForeignKey fk in t.ForeignKeys) Run(fk.Script(), $"fk {fk.Name}", errors);
foreach (var t in tables) foreach (Trigger tr in t.Triggers) Run(tr.Script(), $"trigger {tr.Name}", errors);
var mods = new List<(string name, StringCollection sc)>();
mods.AddRange(db.UserDefinedFunctions.Cast<UserDefinedFunction>().Where(o => !o.IsSystemObject).Select(o => ($"fn {o.Schema}.{o.Name}", o.Script())));
mods.AddRange(db.Views.Cast<View>().Where(o => !o.IsSystemObject).Select(o => ($"view {o.Schema}.{o.Name}", o.Script())));
mods.AddRange(db.StoredProcedures.Cast<StoredProcedure>().Where(o => !o.IsSystemObject).Select(o => ($"proc {o.Schema}.{o.Name}", o.Script())));
for (var pass = 0; pass < 5 && mods.Count > 0; pass++)
{
    var failed = new List<(string, StringCollection)>(); var errs = new List<string>();
    foreach (var mo in mods) { var before = errs.Count; Run(mo.sc, mo.name, errs); if (errs.Count > before) failed.Add(mo); }
    if (failed.Count == mods.Count || failed.Count == 0) { if (failed.Count > 0) errors.AddRange(errs); mods = []; break; }
    mods = failed;
}
foreach (Synonym sy in db.Synonyms) Run(sy.Script(), $"synonym {sy.Schema}.{sy.Name}", errors);
Console.WriteLine($"modules + synonyms done, problems: {errors.Count}");
foreach (var e in errors) Console.WriteLine("  ! " + e);

// 6) verify: row count per table must match
var bad = 0;
foreach (var t in tables)
{
    var q = $"SELECT COUNT_BIG(*) FROM [{t.Schema}].[{t.Name}]";
    var a = (long)new SqlCommand(q, src) { CommandTimeout = 0 }.ExecuteScalar();
    var b = (long)new SqlCommand(q, dst) { CommandTimeout = 0 }.ExecuteScalar();
    if (a != b) { bad++; Console.WriteLine($"  COUNT MISMATCH {t.Schema}.{t.Name}: source {a} target {b}"); }
}
var objs = (int)new SqlCommand("SELECT COUNT(*) FROM sys.objects WHERE is_ms_shipped = 0", dst).ExecuteScalar();
var objsSrc = (int)new SqlCommand("SELECT COUNT(*) FROM sys.objects WHERE is_ms_shipped = 0", src).ExecuteScalar();
Console.WriteLine($"verify: tables {tables.Count}, count mismatches {bad}, objects source {objsSrc} target {objs}");
Console.WriteLine(bad == 0 ? "BUILD OK - run 'swap' to make it the live local CHR-NEXUS" : "BUILD HAS MISMATCHES - do not swap");

void Swap()
{
    using var m = new SqlConnection(dstMaster); m.Open();
    if (new SqlCommand($"SELECT DB_ID(N'{target}')", m).ExecuteScalar() is DBNull) throw new Exception($"{target} does not exist - run build first");
    var old = $"{LiveName}_old_{DateTime.Now:yyyyMMdd_HHmm}";
    void X(string s) => new SqlCommand(s, m) { CommandTimeout = 120 }.ExecuteNonQuery();
    if (new SqlCommand($"SELECT DB_ID(N'{LiveName}')", m).ExecuteScalar() is not DBNull)
    {
        X($"ALTER DATABASE [{LiveName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE");
        X($"ALTER DATABASE [{LiveName}] MODIFY NAME = [{old}]");
        X($"ALTER DATABASE [{old}] SET MULTI_USER");
        Console.WriteLine($"old local kept as {old}");
    }
    X($"ALTER DATABASE [{target}] MODIFY NAME = [{LiveName}]");
    Console.WriteLine($"{target} is now {LiveName}");
}
