// Test stubs on 127.0.0.1: a very small TDS server (what System.Data.SqlClient needs, no encryption) and the CHR-Nexus API calls of finish.ps1.
// C# 5, compiled by sql.tests.ps1 with Add-Type. They prove the flow of the scripts, not the behaviour of a real SQL Server.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

public class FakeSql
{
    public int Port;
    public string Version = "15.0.2000.5";
    public int DbPages = 1000, WindowsOnly = 0, CanDb = 1, CanLogin = 1, FreeMB = 50000, Access = 1, HashPending = 0, Parts = 0;
    public bool Marker, PlainCleared, CanVerify = true;
    public string Db = null, MainStore = null, FailCheck = null, ErrorOn = null, ErrorText = "stub error", BatchReply = null;
    public Dictionary<string, string> Logins = new Dictionary<string, string>();
    public List<string> Done = new List<string>(), Log = new List<string>();
    public FakeApi Api;
    TcpListener _l;

    public FakeSql()
    {
        _l = new TcpListener(IPAddress.Loopback, 0); _l.Start(); Port = ((IPEndPoint)_l.LocalEndpoint).Port;
        var t = new Thread(() => { try { while (true) { var c = _l.AcceptTcpClient(); var w = new Thread(() => { try { Serve(c); } catch { } finally { c.Close(); } }); w.IsBackground = true; w.Start(); } } catch { } });
        t.IsBackground = true; t.Start();
    }
    public void Stop() { _l.Stop(); }

    static byte[] Exact(Stream s, int n) { var b = new byte[n]; int p = 0; while (p < n) { int r = s.Read(b, p, n - p); if (r <= 0) throw new EndOfStreamException(); p += r; } return b; }
    static byte[] Message(Stream s, out byte type)
    {
        var all = new MemoryStream();
        while (true) { var h = Exact(s, 8); type = h[0]; var d = Exact(s, (h[2] << 8 | h[3]) - 8); all.Write(d, 0, d.Length); if ((h[1] & 1) == 1) return all.ToArray(); }
    }
    static void Send(Stream s, byte[] d)
    {
        int p = 0, id = 1;
        do
        {
            int n = Math.Min(d.Length - p, 4000), len = n + 8; bool last = p + n >= d.Length;
            s.Write(new byte[] { 4, (byte)(last ? 1 : 0), (byte)(len >> 8), (byte)len, 0, 0, (byte)id++, 0 }, 0, 8); s.Write(d, p, n); p += n;
        } while (p < d.Length);
        s.Flush();
    }
    static void BStr(BinaryWriter w, string s) { w.Write((byte)s.Length); w.Write(Encoding.Unicode.GetBytes(s)); }
    static void Msg(BinaryWriter w, bool error, int number, int cls, string text)
    {
        var m = new MemoryStream(); var x = new BinaryWriter(m);
        x.Write(number); x.Write((byte)1); x.Write((byte)cls); x.Write((ushort)text.Length); x.Write(Encoding.Unicode.GetBytes(text)); BStr(x, "stub"); BStr(x, ""); x.Write(1);
        w.Write((byte)(error ? 0xAA : 0xAB)); w.Write((ushort)m.Length); w.Write(m.ToArray());
    }
    static void DoneTok(BinaryWriter w, int status) { w.Write((byte)0xFD); w.Write((ushort)status); w.Write((ushort)0); w.Write(0L); }
    static void Rows(BinaryWriter w, string[] cols, IEnumerable<object[]> rows)
    {
        w.Write((byte)0x81); w.Write((ushort)cols.Length);
        foreach (var c in cols) { w.Write(0); w.Write((ushort)9); w.Write((byte)0xE7); w.Write((ushort)8000); w.Write(new byte[] { 9, 4, 0xD0, 0, 0x34 }); BStr(w, c); }
        foreach (var r in rows)
        {
            w.Write((byte)0xD1);
            foreach (var v in r) { if (v == null) { w.Write((ushort)0xFFFF); continue; } var b = Encoding.Unicode.GetBytes(v.ToString()); w.Write((ushort)b.Length); w.Write(b); }
        }
    }
    static void One(BinaryWriter w, params object[] nameValue)
    {
        Rows(w, nameValue.Where((x, i) => i % 2 == 0).Select(x => (string)x).ToArray(), new[] { nameValue.Where((x, i) => i % 2 == 1).ToArray() });
    }

    void Serve(TcpClient c)
    {
        var s = c.GetStream(); byte type; string db = "master", user = "";
        Message(s, out type);
        Send(s, new byte[] { 0, 0, 11, 0, 6, 1, 0, 17, 0, 1, 0xFF, 15, 0, 7, 0xD0, 0, 0, 2 });    // version + "encryption not supported"
        var l = Message(s, out type);
        Func<int, string> str = o => Encoding.Unicode.GetString(l, BitConverter.ToUInt16(l, o), BitConverter.ToUInt16(l, o + 2) * 2);
        user = str(40); if (str(68) != "") db = str(68);
        var pw = new byte[BitConverter.ToUInt16(l, 46) * 2];
        for (int i = 0; i < pw.Length; i++) { byte x = (byte)(l[BitConverter.ToUInt16(l, 44) + i] ^ 0xA5); pw[i] = (byte)(x >> 4 | x << 4); }
        var m = new MemoryStream(); var w = new BinaryWriter(m);
        string known; bool ok;
        lock (this) ok = Logins.TryGetValue(user, out known) && known == Encoding.Unicode.GetString(pw) && (db == "master" || db == Db);
        if (!ok) { Msg(w, true, 18456, 14, "Login failed for user '" + user + "'."); DoneTok(w, 2); Send(s, m.ToArray()); return; }
        w.Write(new byte[] { 0xE3, 8, 0, 7, 5, 9, 4, 0xD0, 0, 0x34, 0 });      // collation: SqlClient needs it before it can send parameters
        w.Write((byte)0xAD); w.Write((ushort)(1 + 4 + 1 + 8 + 4)); w.Write((byte)1); w.Write(new byte[] { 0x74, 0, 0, 4 }); BStr(w, "stub"); w.Write(new byte[] { 15, 0, 7, 0xD0 });
        DoneTok(w, 0); Send(s, m.ToArray());
        while (true)
        {
            var d = Message(s, out type); m = new MemoryStream(); w = new BinaryWriter(m);
            if (type == 6) { DoneTok(w, 0x20); Send(s, m.ToArray()); continue; }
            int at = BitConverter.ToInt32(d, 0); var p = new Dictionary<string, string>(); string sql;
            if (type == 1) sql = Encoding.Unicode.GetString(d, at, d.Length - at);
            else
            {
                at += 6; var texts = new List<string>();      // 0xFFFF, procedure id, flags
                while (at < d.Length)
                {
                    int n = d[at++]; string name = Encoding.Unicode.GetString(d, at, n * 2); at += n * 2 + 1;
                    if (d[at] != 0xE7) break;
                    at += 8; int len = BitConverter.ToUInt16(d, at); at += 2; string v = len == 0xFFFF ? null : Encoding.Unicode.GetString(d, at, len); at += len == 0xFFFF ? 0 : len;
                    if (name == "") texts.Add(v); else p[name] = v;
                }
                sql = texts[0];
            }
            lock (this) { Log.Add(user + "@" + db + ": " + sql); Answer(w, sql, p, user, ref db); }
            Send(s, m.ToArray());
        }
    }

    void Answer(BinaryWriter w, string q, Dictionary<string, string> p, string user, ref string db)
    {
        Func<string, bool> has = x => q.Contains(x);
        if (!string.IsNullOrEmpty(ErrorOn) && has(ErrorOn)) { Msg(w, true, 50000, 16, ErrorText); DoneTok(w, 2); return; }
        var use = Regex.Match(q, @"^\s*USE \[(.+?)\];?\s*$"); if (use.Success) db = use.Groups[1].Value;
        if (!string.IsNullOrEmpty(BatchReply))
        {
            foreach (var part in BatchReply.Split('|'))
            {
                if (part == "rows") { One(w, "A", "1"); DoneTok(w, 0x11); }
                else if (part == "print") Msg(w, false, 0, 0, "PRINT " + ErrorText);
                else if (part == "error") { Msg(w, true, 547, 16, ErrorText); DoneTok(w, 3); }
            }
            DoneTok(w, 0); return;
        }
        if (has("SERVERPROPERTY('ProductVersion')")) One(w, "Version", Version, "Edition", "Stub", "WindowsOnly", WindowsOnly, "ServerName", "STUB", "DataPath", @"C:\Data\", "CanCreateDb", CanDb, "CanCreateLogin", CanLogin, "UserDatabases", 3);
        else if (has("FROM sys.database_files")) One(w, "Folder", @"C:\Backup", "Pages", DbPages);
        else if (has("xp_fixeddrives")) One(w, "drive", "C", "MB free", FreeMB);
        else if (has("DB_ID(@db) AS Id")) One(w, "Id", p["@db"] == Db ? "7" : null, "Access", Access);
        else if (has("DB_NAME() AS Name, IS_ROLEMEMBER")) One(w, "Name", db, "IsOwner", 1, "IsSysadmin", 0, "OtherDatabases", 0);
        else if (has("SELECT DB_NAME() AS Name")) One(w, "Name", db);
        else if (has("AS Marked")) One(w, "Marked", Marker ? 1 : 0);
        else if (has("SELECT Script FROM dbo.ChwInstallLog")) Rows(w, new[] { "Script" }, Done.Select(x => new object[] { x }).ToArray());
        else if (has("CREATE TABLE dbo.ChwInstallLog")) { Marker = true; Done.Add("BASE"); }
        else if (has("INSERT INTO dbo.ChwInstallLog (Script) VALUES (@s)")) Done.Add(p["@s"]);
        else if (has("DECLARE @n sysname = N'")) Db = Regex.Match(q, "sysname = N'(.+?)'").Groups[1].Value;
        else if (has("END AS Ok")) One(w, "Ok", !string.IsNullOrEmpty(FailCheck) && has(FailCheck) ? 0 : 1);
        else if (has("AS Defaults")) One(w, "Defaults", 1);
        else if (has("FROM sys.server_principals"))
        {
            if (Logins.ContainsKey(p["@l"])) One(w, "Type", "S", "IsSysadmin", p["@l"] == "sa" ? 1 : 0); else Rows(w, new[] { "Type", "IsSysadmin" }, new object[0][]);
        }
        else if (has("CREATE LOGIN")) Logins[p["@l"]] = p["@p"];
        else if (has("COUNT(*) AS N FROM Nexus.Users")) { One(w, "N", HashPending > 0 ? 1 : 0); if (HashPending > 0) HashPending--; }
        else if (has("TOP (1) UserID")) One(w, "UserID", "admin");
        else if (has("SET IsMain = 1"))
        {
            int n = 0; if (string.IsNullOrEmpty(MainStore) && Parts == 0 && Api != null && Api.Stores.Contains("STORE-MAT")) { MainStore = "STORE-MAT"; n = 1; }
            One(w, "Changed", n, "Parts", Parts, "MainStore", MainStore);
        }
        else if (has("SET Password = NULL")) { PlainCleared = true; Msg(w, false, 0, 0, "Plain passwords cleared: 1"); }
        else if (has("AS CanBackup")) One(w, "CanBackup", 1, "CanVerify", CanVerify && user == "WIN" ? 1 : 0);
        else if (has("InstanceDefaultBackupPath")) One(w, "Folder", @"C:\Backup", "Machine", "STUB");
        DoneTok(w, 0);
    }
}

public class FakeApi
{
    public int Port, FailPostAfter = -1, Posts, RevokedMe = 0;
    public string Password = "";
    public bool Online;
    public List<string> Stores = new List<string>(), Bodies = new List<string>(), Log = new List<string>();
    HttpListener _l;
    public FakeApi()
    {
        var t = new TcpListener(IPAddress.Loopback, 0); t.Start(); Port = ((IPEndPoint)t.LocalEndpoint).Port; t.Stop();
        _l = new HttpListener(); _l.Prefixes.Add("http://127.0.0.1:" + Port + "/"); _l.Start();
        var w = new Thread(() => { try { while (true) Handle(_l.GetContext()); } catch { } }); w.IsBackground = true; w.Start();
    }
    public void Stop() { _l.Stop(); }
    void Reply(HttpListenerContext c, int status, string json)
    {
        var b = Encoding.UTF8.GetBytes(json); c.Response.StatusCode = status; c.Response.ContentType = "application/json; charset=utf-8"; c.Response.OutputStream.Write(b, 0, b.Length); c.Response.Close();
    }
    void Handle(HttpListenerContext c)
    {
        lock (this)
        {
            string path = c.Request.HttpMethod + " " + c.Request.Url.AbsolutePath, body = new StreamReader(c.Request.InputStream, Encoding.UTF8).ReadToEnd();
            Log.Add(path);
            if (path == "GET /api/health") { Reply(c, 200, "{\"ok\":true}"); return; }
            if (path == "POST /api/auth/login")
            {
                if (!body.Contains("\"password\":\"" + Password + "\"")) { Reply(c, 401, "{\"message\":\"no\"}"); return; }
                Online = true; c.Response.AddHeader("Set-Cookie", "chr_token_chw=x; path=/; httponly"); Reply(c, 200, "{\"userId\":\"admin\"}"); return;
            }
            if (c.Request.Cookies["chr_token_chw"] == null) { Reply(c, 401, "{}"); return; }
            if (path == "GET /api/auth/me") { if (RevokedMe > 0) { RevokedMe--; Reply(c, 401, "{}"); } else Reply(c, 200, "{}"); return; }
            if (path == "POST /api/auth/logout") { Online = false; Reply(c, 200, ""); return; }
            if (path == "GET /api/store/stocks") { Reply(c, 200, "{\"stocks\":[" + string.Join(",", Stores.Select(x => "{\"code\":\"" + x + "\",\"coil\":{\"masterCount\":0}}")) + "]}"); return; }
            if (path == "POST /api/store/stocks")
            {
                if (FailPostAfter >= 0 && Posts >= FailPostAfter) { Reply(c, 400, "{\"message\":\"\u0E2B\u0E22\u0E38\u0E14\u0E01\u0E25\u0E32\u0E07\u0E17\u0E32\u0E07\"}"); return; }
                string code = Regex.Match(body, "\"code\":\"(.+?)\"").Groups[1].Value;
                if (Stores.Contains(code)) { Reply(c, 400, "{\"message\":\"duplicate\"}"); return; }
                Posts++; Stores.Add(code); Bodies.Add(body); Reply(c, 200, "{\"message\":\"ok\"}"); return;
            }
            Reply(c, 404, "{}");
        }
    }
}

// Second, independent splitter: character by character, only counts batches.
public static class CountBatches
{
    public static int Of(string t)
    {
        int n = 0, depth = 0, i = 0; bool content = false, lineStart = true; char q = '\0';
        while (i < t.Length)
        {
            if (depth == 0 && q == '\0' && lineStart)
            {
                int e = t.IndexOf('\n', i); if (e < 0) e = t.Length;
                string line = t.Substring(i, e - i).Trim();
                if (line.Equals("GO", StringComparison.OrdinalIgnoreCase)) { if (content) n++; content = false; i = e; lineStart = false; continue; }
                if (line.StartsWith(":")) { i = e; lineStart = false; continue; }
            }
            char ch = t[i], nx = i + 1 < t.Length ? t[i + 1] : '\0';
            lineStart = ch == '\n';
            if (!char.IsWhiteSpace(ch)) content = true;
            if (depth > 0) { if (ch == '/' && nx == '*') { depth++; i++; } else if (ch == '*' && nx == '/') { depth--; i++; } }
            else if (q != '\0') { if (ch == q) q = '\0'; }          // a doubled quote closes and opens again: same result
            else if (ch == '-' && nx == '-') { while (i < t.Length && t[i] != '\n') i++; continue; }
            else if (ch == '/' && nx == '*') { depth = 1; i++; }
            else if (ch == '\'' || ch == '"') q = ch;
            else if (ch == '[') q = ']';
            i++;
        }
        return content ? n + 1 : n;
    }
}
