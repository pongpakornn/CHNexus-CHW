using CHR.Nexus.Api.Web;
using CHR.Nexus.Api.Web.Auth;
using Nexus.Core;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

// 👥 หลายคนใช้พร้อมกัน: งานฐานข้อมูลส่วนใหญ่เป็นแบบรอผล (sync) -> เตรียม thread ไว้ล่วงหน้า คำขอที่มาพร้อมกันไม่ต้องรอคิว
System.Threading.ThreadPool.GetMinThreads(out int minWorker, out int minIo);
System.Threading.ThreadPool.SetMinThreads(Math.Max(minWorker, 64), Math.Max(minIo, 64));

var builder = WebApplication.CreateBuilder(args);

// 🔒 ค่าจริง (Connection string / JWT key) ไม่ขึ้น GitHub:
//    dotnet user-secrets (เครื่อง Dev) หรือ appsettings.Local.json / Environment Variables (Server)
// Test instance must never inherit the real DB settings from appsettings.Local.json
if (!builder.Environment.IsEnvironment("Test"))
    builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: false);
builder.Configuration.AddJsonFile($"appsettings.{builder.Environment.EnvironmentName}.Local.json", optional: true, reloadOnChange: false);

// 🔒 แยกจากระบบที่ใช้งานจริง: เขียนได้เฉพาะฐาน CHR-Nexus / ERP อ่านอย่างเดียว (แสดง / ปริ้น) / ห้ามแตะฐาน CIMS
string mainConn = builder.Configuration.GetConnectionString("Main");
string erpConn = builder.Configuration.GetConnectionString("Erp");
if (erpConn != null && erpConn.Contains('<')) erpConn = "";   // ค่าตัวอย่าง (<ERP-SERVER>) = ไม่เปิด ERP
var mainDb = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(mainConn ?? "");
// ฐานทดสอบ / ของบริษัทอื่นตั้งชื่อขึ้นต้นด้วย CHR-Nexus ได้ (CHR-Nexus-Test) - ฐานอื่น (CIMS ฯลฯ) ยังห้ามเหมือนเดิม
if (!mainDb.InitialCatalog.StartsWith("CHR-Nexus", StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException($"ConnectionStrings:Main ต้องเป็นฐาน CHR-Nexus* เท่านั้น (ตอนนี้: \"{mainDb.InitialCatalog}\") - ห้ามต่อฐาน CIMS / ระบบที่ใช้งานจริง");
if (!string.IsNullOrWhiteSpace(erpConn))
{
    var erpDb = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(erpConn);
    if (string.Equals(erpDb.InitialCatalog, "CIMS", StringComparison.OrdinalIgnoreCase) || string.Equals(erpDb.InitialCatalog, "CHR-Nexus", StringComparison.OrdinalIgnoreCase))
        throw new InvalidOperationException("ConnectionStrings:Erp ต้องเป็นฐาน ERP - ห้ามชี้ไปฐาน CIMS / CHR-Nexus");
    // ERP = อ่านอย่างเดียว: ทุกคำสั่งผ่าน ErpReadOnly (SELECT เท่านั้น + Rollback ทุกครั้ง)
    erpDb.ApplicationIntent = Microsoft.Data.SqlClient.ApplicationIntent.ReadOnly;
    erpDb.ApplicationName = "CHR-Nexus (read-only)";
    erpConn = erpDb.ConnectionString;
}
// 🔌 Network blip between web server and DB: a dropped pooled connection reconnects by itself instead of failing the request
if (mainDb.ConnectRetryCount <= 1) { mainDb.ConnectRetryCount = 3; mainDb.ConnectRetryInterval = 2; }
if (string.IsNullOrEmpty(mainDb.ApplicationName) || mainDb.ApplicationName == "Core Microsoft SqlClient Data Provider") mainDb.ApplicationName = "CHR-Nexus";
if (!string.IsNullOrEmpty(mainConn)) mainConn = mainDb.ConnectionString;
GlobalConfig.Init(mainConn, erpConn);
// Pallet source database = read-only source for PALLET CONTROL; missing = sync returns a Thai message, app still starts
Nexus.Services.PalletService.SourceConn = builder.Configuration.GetConnectionString("Pallet");
// ฐาน StorePC ของอินสแตนซ์นี้ (ชื่อ 3 ส่วน StorePC.dbo.* วิ่งไป SQL instance เดียวกับ Main) - ตัวทดสอบชี้ไปสำเนา
Nexus.Services.StorePcWrite.Db = builder.Configuration["StorePc:Database"];
// Test instance still pointing at the real StorePC = refuse every write
Nexus.Services.StorePcWrite.Disabled = builder.Environment.IsEnvironment("Test")
    && string.Equals(Nexus.Services.StorePcWrite.Db, "StorePC", StringComparison.OrdinalIgnoreCase);
Storage.Init(builder.Configuration["Storage:Root"] ?? Path.Combine(builder.Environment.ContentRootPath, "..", "..", "storage"),
             builder.Configuration.GetSection("Storage:DirectExcelRoots").Get<string[]>(),
             builder.Configuration["Storage:ImageFallback:Stock"],
             builder.Configuration["Storage:ImageFallback:Legacy"],
             builder.Configuration["Storage:ImageFallback:StorePc"],
             builder.Configuration["Storage:ImagesRoot"]);
// 📎 ไฟล์ / รูปที่แนบในแชท
CHR.Nexus.Api.Web.ChatFiles.Init(builder.Configuration["Storage:ChatFiles"], builder.Configuration["Storage:ChatImages"]);
// ✍ ลายเซ็นผู้ใช้ (<UserID>-Signature.png) - ไม่ตั้ง = <Storage:Root>\signatures
Nexus.Services.SignatureStore.Init(builder.Configuration["Storage:Signatures"]);
// 🧾 Excel file that receives exported PRs (not set = the export answers with a message)
Nexus.Services.ExportService.PrExcelTarget = builder.Configuration["Storage:PrExcelTarget"];
// 🔁 Extra trusted proxies (Docker web container) besides loopback; not set = loopback only. Warnings logged once after build.
var proxyWarnings = CHR.Nexus.Api.Web.ClientIp.InitTrusted(builder.Configuration.GetSection("Proxy:TrustedNetworks").Get<string[]>());

var jwt = builder.Configuration.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (string.IsNullOrWhiteSpace(jwt.Key) || jwt.Key.Length < 32)
    throw new InvalidOperationException("Jwt:Key ต้องยาวอย่างน้อย 32 ตัวอักษร (ตั้งใน user-secrets / appsettings.Local.json)");
builder.Services.AddSingleton(jwt);
// 🪪 employee card QR key (sign + verify) - set at startup so a station scan works before anyone opens the card page
Nexus.Services.EmployeeCard.Init(builder.Configuration["Auth:EmployeeCardKey"] is { Length: > 0 } cardKey ? cardKey : jwt.Key);
builder.Services.AddSingleton<JwtTokens>();
builder.Services.AddSingleton<CHR.Nexus.Api.Web.UploadCache>();
// 🧹 upload cache lives 30 min in memory; files older than 1 h are orphans of a recycle / crash
CHR.Nexus.Api.Web.AppController.SweepUploads(TimeSpan.FromHours(1));

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = jwt.Issuer, ValidAudience = jwt.Issuer, IssuerSigningKey = JwtTokens.KeyOf(jwt),
            NameClaimType = System.Security.Claims.ClaimTypes.NameIdentifier,
            ClockSkew = TimeSpan.FromMinutes(1)   // 🛡 หมดอายุแล้วใช้ต่อได้ไม่เกิน 1 นาที (ค่าเดิม 5 นาที)
        };
        // Token อยู่ใน Cookie HttpOnly (JavaScript อ่านไม่ได้)
        o.Events = new JwtBearerEvents
        {
            OnMessageReceived = ctx => { ctx.Token ??= ctx.Request.Cookies[jwt.CookieName]; return Task.CompletedTask; },
            // 🛡 Logout แล้ว = Token ที่ออกก่อนหน้านั้นใช้ไม่ได้
            OnTokenValidated = ctx =>
            {
                string uid = ctx.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                if (TokenRevoke.IsRevoked(uid, ctx.SecurityToken.ValidFrom)) ctx.Fail("revoked");
                return Task.CompletedTask;
            }
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddMemoryCache();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();
builder.Services.AddControllers();
builder.Services.AddHostedService<PresenceSweeper>(); // 🟢 ONLINE ค้าง -> OFFLINE อัตโนมัติ
builder.Services.AddHostedService<LiveWatcher>(); // ⚡ เฝ้าคลังที่มีคนเปิดดู -> แจ้งจอทันทีที่ข้อมูลเปลี่ยน
builder.Services.AddHostedService<RemarkAutoClear>(); // 🚦 ไฟหายแดง -> ลบ REMARK ให้เอง (ทุกคลัง)
builder.Services.AddHostedService<MinWatchService>(); // 📋 MIN REPORT: บันทึกช่วงที่สินค้าค้างใต้ MIN (คลังที่เปิดใน SETUP)
Nexus.Services.OeeSwitch.AddOeeServices(builder.Services, builder.Configuration); // OEE pollers + alerts: only when Oee:Enabled = true
builder.Services.AddResponseCaching();
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? new[] { "http://localhost:3000" })
    .AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

builder.WebHost.ConfigureKestrel(k => k.AddServerHeader = false); // 🛡 ไม่บอกชนิด Server

var app = builder.Build();
LoginGuard.OnLocked = CHR.Nexus.Api.Web.LoginLockAlert.Send;
// real UserID (PK lookup) -> lock key; unknown ID = no per-account lock / alert
LoginGuard.Canonical = uid =>
{
    using var c = new Microsoft.Data.SqlClient.SqlConnection(GlobalConfig.ConnStr);
    using var cmd = new Microsoft.Data.SqlClient.SqlCommand("SELECT TOP 1 UserID FROM Nexus.Users WHERE UserID = @u", c);
    cmd.Parameters.AddWithValue("@u", uid ?? "");
    c.Open();
    return cmd.ExecuteScalar() as string;
};
CHR.Nexus.Api.Web.DropWarn.Logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("LogDrop");
foreach (var w in proxyWarnings) app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Proxy").LogWarning("{Warning}", w);

app.UseMiddleware<SecurityMiddleware>(); // 🛡 Security headers · กันคำขอบันทึกจากเว็บภายนอก (CSRF) · จำกัดคำขอต่อเครื่อง
app.UseMiddleware<ClientContextMiddleware>();
app.UseMiddleware<BugLogMiddleware>(); // 🐞 Exception ที่หลุด = บันทึก BUG LOG + ตอบข้อความไทย (ไม่ค้าง)
app.UseCors();
app.UseResponseCaching();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<PresenceMiddleware>(); // 🟢 ใช้งานอยู่ = ONLINE · เงียบ / ปิดหน้าต่าง = OFFLINE ให้เอง
app.UseMiddleware<AuditMiddleware>(); // 🕘 ทุกการบันทึกที่สำเร็จ = มี Activity Log เสมอ (Controller ไม่เขียนเอง = เก็บสำรองให้)
app.UseMiddleware<LivePublishMiddleware>(); // ⚡ บันทึกสำเร็จ -> แจ้งจอที่เปิดอยู่
app.MapControllers();
app.MapGet("/api/health", () => Results.Ok(new { ok = true, time = DateTime.Now }));
// 🔐 บัญชีเดิมที่ยังไม่มี Hash -> สร้างให้เบื้องหลัง (ไม่หน่วงการเปิด Server)
_ = Task.Run(() => { try { Nexus.Services.PasswordStore.Backfill(); } catch { /* รอบหน้า / ตอน Login */ } });

app.Run();
