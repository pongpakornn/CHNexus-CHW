# CHR-NEXUS Docker/Linux audit (read-only; nothing in repo was edited except this file)

Paths relative to repo root. API = backend/CHR.Nexus.Api (A/), Next = frontend/.

| # | Area | File:line | Issue | Severity |
|---|------|-----------|-------|----------|
| 1.1 | Windows APIs | A/**/*.cs, A/CHR.Nexus.Api.csproj | No Registry, EventLog, System.Drawing, WindowsIdentity/Negotiate/NTLM, Process.Start, SupportedOSPlatform, DllImport/COM found. Auth is JwtBearer + cookie (Program.cs:63-84). | note |
| 1.2 | Windows APIs | A/Services/Dashboard/DashboardService.cs:110,116,122,128 | `pack://application:,,,/Assets/Gifs/*.gif` WPF pack URIs (dead WPF leftovers, not a runtime API call) | note |
| 2.1 | Paths | A/Helpers/ImagePaths.cs:28 | `Path.Combine(StockRoot, f.Replace('/', '\\'))`: on Linux `\` is not a separator, so DB value `STOCK\STOCK-01.png` becomes one file name in the root. Product images from stock folders will not resolve. | blocker |
| 2.2 | Paths | A/Helpers/ImagePaths.cs:58-64 | `currentImageFileName.Replace('/', '\\')` then Path.GetFileNameWithoutExtension / dir compare on backslash string: next-image-number logic wrong on Linux | blocker |
| 2.3 | Paths | A/Infrastructure/Storage.cs:48-49 | `Path.GetFullPath(local).TrimEnd('\\') + "\\"` then StartsWith: root never ends with `\` on Linux, so ImageFallbackOf always returns null and the fallback share is never used | blocker |
| 2.4 | Paths | A/Infrastructure/Storage.cs:37,60 | DirectExcelRoots normalised to `\` (`.Replace('/', '\\') + "\\"`) then compared to Path.GetFullPath(...) (forward slashes on Linux): IsDirect never true | change |
| 2.5 | Paths | A/Infrastructure/Storage.cs:78,81 | MapExternal: `Replace('/', '\\')` + Path.GetFileName: on Linux a DB path like `\\192.168.10.3\...\PR StoreSP.xlsx` is returned whole as the filename (GetFileName does not split on `\`), then invalid-char replace gives a mangled name in storage/excel | blocker |
| 2.6 | Paths | A/Controllers/Images/ImagesController.cs:48 | allow-list check `GetFullPath(root).TrimEnd('\\') + "\\"` + StartsWith: always false on Linux, so `/api/images/file` returns 404 for every image (security check fails closed) | blocker |
| 2.7 | Paths | A/Services/Chat/ChatFiles.cs:71 | uses Path.DirectorySeparatorChar (OK). But FilesRoot/ImagesRoot (:31-37) default to "" and rel path uses Path.Combine (OK on Linux) | note |
| 2.8 | Paths | A/Services/Import/ImportTemplateService.cs:16,69 | Export folder = Path.GetTempPath()/CHR-Nexus-Export (works, /tmp, lost on container restart). User message builds `Desktop\CIMS_Export\` and `TrimStart('\\')`, cosmetic text only | note |
| 2.9 | Paths | A/Infrastructure/AppController.cs:87,121 | UploadDir = GetTempPath()/CHR-Nexus-Upload; SweepUploads at startup (Program.cs:~83). Works; needs writable /tmp, ephemeral | note |
| 2.10 | Paths | A/Helpers/UiPrefs.cs:13 | `SpecialFolder.LocalApplicationData`/CHR-Nexus/ui-settings.txt: Linux gives ~/.local/share (empty or unwritable HOME for non-root user); errors are swallowed, so settings silently not persisted | change |
| 2.11 | Paths | A/Infrastructure/Storage.cs:16; A/Program.cs:48 | Storage:Root default = ContentRootPath/../../storage (repo layout); inside image that points outside /app. Set Storage:Root explicitly and mount a volume. Storage.Init creates dirs (:35) and will throw if unwritable | change |
| 2.12 | Paths | A/Services/MaxMin/MaxMinCalcService.cs:242 | `AppContext.BaseDirectory/Templates/MaxMinCal_Export.xlsx`. Case OK. But the csproj has no Content/CopyToOutput for Templates, and bin/ has no Templates folder: file is not in publish output (same on Windows); code falls back to generated layout (see :240 comment) | note |
| 2.13 | Case | frontend/public vs frontend/src | 53 distinct `/icons|/images|/sounds/...` literals in src all match files exactly (checked against git ls-files). No case mismatch found. | note |
| 2.14 | Case | A/Assets/ch-logo.png | EmbeddedResource with LogicalName, no file lookup. Fine. | note |
| 2.15 | Case | Storage.cs:49,60,78; ImagesController.cs:48; ChatFiles.cs:71 | StartsWith uses OrdinalIgnoreCase; real FS is case-sensitive on Linux. Share mounted via CIFS is usually case-insensitive, local volumes are not (image name casing from DB must match) | note |
| 3.1 | Fonts (PDF) | A/Services/Export/ExportService.cs:22-29 | Registers LeelawUI.ttf, LeelaUIb.ttf, tahoma.ttf, tahomabd.ttf from `SpecialFolder.Fonts` (C:\Windows\Fonts). On Linux that folder is empty/"" so File.Exists false, nothing registered, silently (Debug.WriteLine only). | blocker |
| 3.2 | Fonts (PDF) | A/Services/Export/ExportService.cs:32,53,110 | PdfFonts = "Leelawadee UI","Tahoma","Lato" (Lato ships with QuestPDF, no Thai glyphs). Thai product names in QR/A4 PDFs render as tofu. No font files bundled in repo (no *.ttf/*.otf tracked). Fix: bundle a Thai TTF (e.g. Sarabun/Noto Sans Thai, OFL) as embedded resource and FontManager.RegisterFont, or install in image. | blocker |
| 3.3 | Fonts (PDF) | QuestPDF 2026.9.0 (csproj:17) | Linux needs native deps (libfontconfig1, libfreetype/skia deps) in the runtime image; use Debian (aspnet:10.0), avoid Alpine unless musl runtime pack is checked | change |
| 3.4 | Fonts (Excel) | A/Services/Export/ExportService.cs:196,231; MaxMinCalcService.cs:355; WorkOrderFollowExcel.cs:108; ForecastFileController.cs:294; MinReportForm.cs:16,89 | ClosedXML only writes font NAMES (Aptos, Calibri, TH SarabunPSK); rendered by user's Excel, not the server. No server impact. | note |
| 3.5 | Fonts (Excel) | A/Services/ChemControl/ChemExcel.cs:117,144; A/Services/EDP/EdpService.cs:777 | `AdjustToContents()` measures text with fonts at generation time (ClosedXML uses SixLabors.Fonts, system fonts). On Linux with no fonts installed it falls back/throws or gives wrong widths. Install fonts-liberation + a Thai font in image. | change |
| 3.6 | Fonts (frontend) | frontend/src (jspdf, html-to-image) | Client-side only (browser). Not affected by container. | note |
| 4.1 | Storage keys | A/appsettings.json:20 | `Storage:DirectExcelRoots` (array of paths, [] by default) | note |
| 4.2 | Storage keys | A/appsettings.json:21 | `Storage:ImagesRoot` = `\\192.168.10.56\ProgramCHR\11. CHR Nexus\2. CHR Nexus - Images` (UNC, backslash escaped) | blocker |
| 4.3 | Storage keys | A/appsettings.json:23-25 | `Storage:ImageFallback:Stock/Legacy/StorePc` = UNC `\\192.168.10.56\ProgramCHR\...` (read-only fallback) | blocker |
| 4.4 | Storage keys | A/appsettings.json:27-28 | `Storage:ChatFiles`, `Storage:ChatImages` = UNC, read AND written (File streams, ChatFiles.cs:56-58, quota scan :15-18) | blocker |
| 4.5 | Storage keys | A/Program.cs:56; A/Services/MinReport/SignatureStore.cs:8 | `Storage:Signatures`: unset means hard-coded const `DefaultRoot` = `\\192.168.10.56\ProgramCHR\11. CHR Nexus\2. CHR Nexus - Signature`. Read/Write via File.* (SignatureStore.cs:35-60) | blocker |
| 4.6 | Storage keys | A/Program.cs:48 | `Storage:Root` (default ../../storage) -> storage/excel, images/{stock,legacy,storepc} | change |
| 4.7 | Storage keys | A/Services/Export/ExportService.cs:277 | Hard-coded UNC `\\192.168.10.3\01_นารีพร 31-10-15 17.00\...\PR StoreSP.xlsx` passed to Storage.MapExternal (see 2.5); also non-ASCII folder name | blocker |
| 4.8 | Storage keys | A/appsettings.Test.json:14-24 | Test profile uses `C:\\CHR-Nexus-Test\\...` for Root, ImagesRoot, ImageFallback.*, ChatFiles, ChatImages, Signatures. appsettings.Test.Local.json (untracked-style override) not read. Do not use Test env in Docker as-is | change |
| 4.9 | Storage keys | Docker how-to | UNC cannot be opened on Linux. Mount share (CIFS/SMB volume or host mount) to e.g. /mnt/chr/..., override every key above via env (`Storage__ImagesRoot=/mnt/...`) AND fix 2.1-2.6 so code stops assuming `\`. Container also needs write access (chat, signatures, ImagesRoot uploads at ProductsController.cs:570-573) | change |
| 4.10 | Storage keys | A/Controllers/Products/ProductsController.cs:570 | `Directory.GetFiles(dir, baseName + ".*")` then Delete: glob and delete work on Linux, case-sensitive match on ext | note |
| 5.1 | Time zone | whole A/ | No TimeZoneInfo / "SE Asia Standard Time" anywhere. ~120 uses of `DateTime.Now`/`DateTime.Today` (e.g. Program.cs:131, DashboardController.cs:24,38, ExportService.cs:145,187, ImportTemplateService.cs:44, LoginLockAlert.cs:18, PrController.cs:42, ScannerController.cs:191, ForecastController.cs, MaxMinCalcService.cs:529,1011) rely on server local time. Container default is UTC, so Thai users see 7h off, "today" rolls at 07:00 Thai time, file stamps differ, and mixes with SQL GETDATE() (185 hits in C# SQL) which uses the DB server's zone. Fix: set `TZ=Asia/Bangkok` and install tzdata in image (simplest). | blocker |
| 5.2 | Time zone | A/Infrastructure/Presence.cs:49,68; LiveBus.cs; MinWatchService.cs:27-44 | These use DateTime.UtcNow for intervals (zone-safe) | note |
| 5.3 | Culture | A/Helpers/Qty.cs:43; Services/Stock/StockService.cs:660 | `CultureInfo.CurrentCulture` parsing; Linux image has no th-TH/en-US setting by default (Invariant). Set DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=false + ICU libs only if Thai culture needed (no th-TH usage found). Number parsing ok with invariant. | note |
| 6.1 | SQL | A/appsettings.json:10; Program.cs | Main conn string = SQL auth (User ID/Password). No Integrated Security / Trusted_Connection in code, appsettings*, database/, docs. | note |
| 6.2 | SQL | A/Program.cs:43 | Comment/names refer `StorePC.dbo.*` cross-db 3-part names (14 services hits e.g. Services/Scanner/ScannerToday.cs:119-120,149); works via same SQL instance. Microsoft.Data.SqlClient 7.0.3 works on Linux; TrustServerCertificate=True in default string (needed with TLS from Linux). DB host must be reachable by IP/DNS from container (no Windows name resolution/NetBIOS). | note |
| 6.3 | SQL | A/Program.cs:~32-34 | ERP connection uses ApplicationIntent.ReadOnly; fine on Linux | note |
| 7.1 | Frontend build | frontend/next.config.ts:5 | `API_URL` read at build time via `rewrites()` (evaluated at `next build`, baked into routes manifest). Docker must pass `API_URL` as build ARG/ENV at build, not only at run. Default http://localhost:5080 would be baked otherwise and rewrite to the web container itself. | blocker |
| 7.2 | Frontend build | frontend/next.config.ts:1-18 | Imports node:os hostname/networkInterfaces for allowedDevOrigins (evaluated at build too, harmless; dev-only effect). `DEV_ORIGINS` optional. | note |
| 7.3 | Frontend build | frontend/next.config.ts:22 | `distDir: process.env.NEXT_DIST_DIR ?? ".next"` (default fine). | note |
| 7.4 | Frontend build | frontend/next.config.ts (whole) | `output: "standalone"` NOT set. Image works with `next start` + full node_modules (large); recommended to add `output: "standalone"` for slim image (then copy .next/static and public manually). | change |
| 7.5 | Frontend build | frontend/package.json:5-10 | scripts: build = `next build`, start = `next start`. No cross-env / rimraf / Windows-only script. `dev` uses scripts/dev.mjs (spawn with shell:true, win32 branch :20-30) and is not needed in Docker. next 16.4.6 uses Turbopack for build; `@tailwindcss/turbopack` loader in config:27-30 | note |
| 7.6 | Frontend build | frontend/src (grep process.env) | No `process.env` and no NEXT_PUBLIC_* usage in src (only a CSS comment matched). No `localhost`/port literals in src. Browser calls same-origin /api/*. | note |
| 7.7 | Frontend build | frontend/package.json deps | No sharp or direct native module dependency (Next may pull optional @img/sharp-* via its own dep for next/image; use `node:20-slim`/glibc, avoid mixing node_modules built on Windows: .dockerignore node_modules, .next). frontend/node_modules and tsconfig.tsbuildinfo exist locally - must be excluded. | change |
| 7.8 | Frontend build | package.json (root:3-9), deploy-pm2.cmd | Root scripts (`dev`, `build`) use npm --prefix; deploy-pm2.cmd is Windows-only (pm2, rmdir, fc /b) and will be replaced by Dockerfiles. No Dockerfile/.dockerignore/compose in repo currently. | note |
| 7.9 | Frontend build | frontend/next.config.ts:19-20 | `cacheComponents: true`, `partialPrefetching: true` experimental; Node >=20.9 required (root package.json engines). Use node 22/24 base. | note |
| 8.1 | Background | A/Program.cs:96-99 | Hosted services: PresenceSweeper (Presence.cs:144), LiveWatcher (LiveBus.cs:49), RemarkAutoClear (Services/Store/RemarkAutoClear.cs:13), MinWatchService (MinReport/MinWatchService.cs:12). All DB poll loops with Task.Delay, no Windows/FileSystemWatcher dependency. | note |
| 8.2 | Background | A/Program.cs:83 | Startup `SweepUploads` deletes temp uploads older than 1 h in /tmp: OK. Program.cs:133 `Task.Run(PasswordStore.Backfill)` fire-and-forget DB work. | note |
| 8.3 | Background | A/Infrastructure/ClientContext.cs:21 | `Environment.MachineName` is recorded as "client machine": in a container returns the container id (changes per deploy). Cosmetic in logs/audit. | note |
| 8.4 | Background | A/Program.cs:131 | `/api/health` exists (good for HEALTHCHECK). | note |
| 8.5 | Background | A/Program.cs:5-6, 100+ | ThreadPool.SetMinThreads(64,64) fine. Multi-instance caveat: LiveBus, LoginGuard, TokenRevoke, UploadCache, ImageCache are in-process static: run ONE API replica or state is split. | change |
| 8.6 | Hosting | A/Properties/launchSettings.json; appsettings.json:Cors | Dev ports 5080/5180 only in launchSettings (ignored in Docker). Set `ASPNETCORE_URLS=http://+:8080`, Cors:Origins to real web origin (default http://localhost:3000) and ensure no HTTPS redirect; JWT cookie flags/SecurityMiddleware CSRF origin check depend on Origin/Host: check behind proxy (not verified here). Required secrets: Jwt:Key (Program.cs:61 throws if <32 chars), ConnectionStrings:Main (must start CHR-Nexus*, Program.cs:~27). | change |

## Counts per area
- 1 Windows APIs: 2 (0 blocker)
- 2 Paths/case: 15 (4 blocker: 2.1, 2.2/2.3 pair counted as 2, 2.5, 2.6 -> 5 total blockers: 2.1, 2.2, 2.3, 2.5, 2.6)
- 3 Fonts: 6 (2 blocker)
- 4 Storage keys: 10 (6 blocker rows)
- 5 Time zone/culture: 3 (1 blocker)
- 6 SQL: 3 (0 blocker)
- 7 Frontend: 9 (1 blocker)
- 8 Background/hosting: 6 (0 blocker)

## Not verified
- Behaviour of SecurityMiddleware / cookie Secure flag behind a reverse proxy (not read).
- Contents of appsettings.Development.json and appsettings.Test.Local.json (only Test.json and base read).
- Test project (backend/CHR.Nexus.Api.Tests) not audited for Windows assumptions beyond a UNC grep (none).
