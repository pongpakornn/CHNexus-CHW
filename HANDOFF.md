# HANDOFF — CHW: small update package (2026-12-22)

Branch feature/chw-small-update.
- `scripts\build-chw-package.ps1 -UpdateFrom <sha on server>` = full package (now with files.json) + `CHW-UPDATE-<sha>-<date>.zip`; `-UpdateOnly` = no build. Keep every delivered full .zip + .sha256.
- Tested: scripts\tests\build-update.tests.ps1 43/0; a full package ZIP that exists is never rebuilt; bd53fa3 -> ecf0835 = 791 changed files, zip 4.7 MB.
- Not usable with target ecf0835 (old scripts): the target must be built with the new installer scripts (commit, then build with -UpdateFrom ecf0835).
- NOT proven: applying a small package on a real server (never run there).
- Open, LOW: install.ps1:548 writes VERSION without a retry.
- Open, LOW: lib\package.ps1:165-168: a file locked longer than about 2 s counts as wrong (exit 1 on a healthy server, a second run repairs).
- Open: files.json does not cover scripts\ and db\.
- Next: build with -UpdateFrom ecf0835.

# HANDOFF — CHW: pallet modules off + UPDATE.cmd (2026-12-22)

Branch feature/chw-edition, not committed.
- Off in the CHW edition: Check Pallet (Multi-Scanner), Packing Card, Pallet Control, Pallet Master. Bring back: backend/CHR.Nexus.Api/Core/Edition.cs + frontend/src/lib/editionMenu.ts. Scripts 156/157 stay in db-order.json.
- Update on site: new ZIP -> Extract All to a new folder on the Administrator Desktop -> UPDATE.cmd -> Y (installer/chw/scripts/update.ps1: backup, new database scripts, install, health check).
- Tested with stubs: install.tests.ps1 267/0, sql.tests.ps1 277/0. Package build now refuses modified tracked files: commit first.
- NOT proven: UPDATE.cmd on a real Windows Server / SQL Server; package not rebuilt (run scripts/build-chw-package.ps1).

# HANDOFF — CHW edition: CHW-Nexus name, menus, Pallet Control (2026-12-22)

Branch feature/chw-edition, not committed.
- Name CHW-Nexus, CH. WATANAYONT CO., LTD. (frontend/src/lib/edition.ts, backend Core/Edition.cs). Technical names unchanged.
- Menus: allow list in frontend/src/lib/editionMenu.ts (MASTER DATA, CIMS, USER MANAGEMENT + Setup Center); other systems hidden and blocked in the web app.
- Pallet Control added; no old pallet database (PALLET MASTER by hand / IMPORT EXCEL, SYNC hidden). Database step: 26 later scripts, 156/157 last; an installed database gets only those two from 2-DATABASE.
- Docs updated: INSTALL-GUIDE.html, docs/install-chw-windows.md, docs/install-chw-docker.md.
State: code still being edited by others when this was written; no build or test result recorded here.
NOT proven: 156/157 and the installer never run on a real SQL Server or Windows Server.
Open:
- Packing Card has no data: source not decided (CHR uses the ERP, CHW has none connected).
- database/install/README.md still says Pallet is not part of the product build (not changed in this slice).
- Entries below describe earlier states (e.g. "PALLET left out").

# HANDOFF — CHW Windows install package (2026-12-22)

Branch feature/chw-server-install. Build: scripts/build-chw-package.ps1. Install: INSTALL-ALL.cmd. Guide: installer/chw/INSTALL-GUIDE.html.
- Tested: 245 database script tests against a stub, 177 installer tests, payload started without services.
- NOT tested: real SQL Server, Windows Server, services, firewall.
- Next: trial with database CHR-Nexus-CHW-Trial, then branding, menus, Pallet Control.
- Open: internal CHR addresses still in application code (ExportService, SignatureStore default, pick list page); NuGet warnings (Microsoft.Bcl.Cryptography, MySqlConnector).

# HANDOFF — Sync CHR-NEXUS main 3dc2e27 into CHW (2026-12-22)

Merge of CHR-NEXUS `origin/main` (3dc2e27) into the CHW line (edd894f); 202 non-merge commits (2026-12-10 to 2026-12-22) brought in. Main areas: OEE, Model Line 3D, NPI, Kanban main / sub kanbans, TP-MAN ROUTE, BOM routing, READY OUT, store / scanner fixes; MCS removed.
- PALLET (CONTROL / MASTER / CHECK PALLET) left out on purpose. CHW-only parts kept: Docker / nginx deploy, test instance, PICKING running number + CHW logo, customer filter, relaxed DB guards.
- Database scripts 158-205 NOT run on CHW, see `database/nexus/README-CHW-158-205.md`.
- Entries below that say "run on Main + Local" or "copied to .56" came from CHR; they do not describe a CHW database or server.
- Not deployed.
Verified 2026-12-22:
- Backend: dotnet build 0 errors, 765 tests passed. Frontend: tsc 0 errors, 938 tests passed / 1 skipped, next build OK (100 static pages). eslint: 4 errors in cims/scanner/ScannerPage.tsx, the same 4 exist in CHR main.
- Smoke run: API starts (Test env, no database) with OeeSync / OeeLiveFeed off; with a stub API and a fake user, the scanner page (READY OUT shown, no CHECK PALLET), Setup Center and NPI open in a browser; /cims/pallet and /master/pallets return 404.
- Reviews of backend, frontend and database parts: no loss from either side.
NOT verified: scripts 158-205 only syntax-parsed, never executed (LocalDB does not start on this PC, no Docker); no run against a CHW database; no real login; the Model Line 3D view was not seen fully rendered; Docker images not built.
Before deploy to CHW:
- Run 203 together with the new code (SET FLOW needs type MAIN); see database/nexus/README-CHW-158-205.md for the rest.
- After 186 a Production API sends one OEE release chat to the Admins.
- Non-coil stocks with ManageMenus NULL now show ADJUST / HIDE / HISTORY / PACKING.
- Model Line shows CHR's plant layout (FACTORY 1-9).
Known, same in CHR: PRODUCTION ORDER release needs a FLOW on each routing Kanban (ProdOrderService.cs:203), but new sub Kanbans cannot have one (KanbanController.cs:290). 188 rollback has a syntax error at line 11 (CHR only).

# HANDOFF — Main Kanban + sub kanbans (2026-12-21)

Released on main: feature/kanban-main. KANBAN MANAGEMENT = tabs KANBAN หลัก (WIP/FG part, KB-<customer>-NNNNN, SET FLOW with drag reorder + several sub kanbans per step, Kanban.FlowStepKanbans) | KANBAN ย่อย (KBB/KBS/KBPI, save only, no flow). Script 203 run on Main + Local. 14 files copied to .56 (cmp OK).
- Waiting for นนท์: deploy-pm2.cmd + test. Open: drag a point on the 3D Model Line itself (needs engine.ts, other session); BOM still links sub kanbans per step independently.

# HANDOFF — Kanban round 2 + BOM kanban picker (2026-12-21)

Released on main: fix/kanban-round2 (MAT withdrawal save fix, MAT default, WIP like FG, MACHINE NAME instead of MACHINE TYPE, read-only KANBAN CODE, production WIP/FG part filter, BOM KanbanPicker modal). No DB change. 9 files copied to .56 (cmp OK).
- Waiting for นนท์: deploy-pm2.cmd + test on .56.

# HANDOFF — Kanban per type + BOM steps by kanban type (2026-12-21)

Released on main: feature/bom-kanban-steps (auto Kanban codes KBB / KBPI / KBS, withdrawal + setup without qty/packing/formula, BOM step card kanban type first + per-kind fields, OUTSOURCE locations, MATERIAL ISSUE start node), scripts 201 (Bom.Steps zone/customer/point + Bom.StepLocations, add-only) and 202 (B129-00012 picture = B129-00013 mirrored) run on Main + Local; 18 files copied to .56 (cmp OK).
- Waiting for นนท์: deploy-pm2.cmd + test on the real system (test site looked different, he tests on .56).
- Open: STORE does not move stock yet (นนท์ will say), OUTSOURCE tracking, QC points; Kanban customer not checked against Master.Customers (low).

# HANDOFF — Model Line flow + small fixes (2026-12-21)

Released on main: feature/modelline-flow (Kanban SUB ZONE + จุดบนผัง + PREVIEW MODEL LINE, BOM ZONE -> machine ComboBox + PREVIEW MODEL LINE, Machine Information machine numbers, Setup Center new groups + SIGN FLOW), script 198 on Main + Local (Kanban.FlowSteps.SubZone / MapPoint, add-only); feature/logistics-banner (Logistics banner image, MANUFACTURING sidebar = 3 dropdowns); fix/forecast-year-npi-bold (Forecast default = this year, NPI rows bolder).
- Waiting for นนท์: deploy-pm2.cmd + test list. Tested with stub API in a headless browser (software GL) - smoothness of the runner not measured on a real GPU.
- engine.ts untouched (owned by the feature/model-line-flex4 session).

# HANDOFF — NPI round 3 (2026-12-19)

Released on main (feature/npi-3): sliding folder tabs (SlidingTabs) on NPI project / SPTT#1-4 / dept filter, DarkGray table heads, all NPI dates = DateField (popup placement bug fixed in the shared component), NPI dropdowns = MenuSelect + ComboBox stagger, RESPONSE POOL (NPI.ResponsePool, script 193 run on Main + Local, SETUP › RESPONSE POOL, server rejects a changed RESPONSE outside the pool).
- Waiting for นนท์: deploy-pm2.cmd + test list. Not tested against the real API (stub only).
- Open: Position self-edit question (A/B) and drop Bak_NPI_StatusSymbols_20261219 still unanswered. Other systems' plain `Select` keep the old motion (only NPI + shared ComboBox changed).

# HANDOFF — NPI • New Product Introduction (SPTT) (2026-12-19)

Released: merge `f140516` (feature/npi) on main, pushed, 88 files copied to .56 (cmp OK). DB scripts 190/191/192 already run on Main + Local. Routes: `NPI-API.md`.
- Waiting for นนท์: deploy-pm2.cmd + real test (sign flow chat/bell/toast, uploads, 3D, TOOLING SETUP save, deletes).
- Open questions: profile Position is self-editable -> anyone can make themselves a leader candidate (fix A: admin-only Position, or B: pick from list); drop `dbo.Bak_NPI_StatusSymbols_20261219` once the new symbols are confirmed.
- Next: VIEW/ADD/EDIT/DELETE rights for the other systems (PC_WOF, LG_DELIVERY, Pallet, OEE, PpCapacity, PP_ORDER, ChemRecord, ForecastOrder, MAXMINCALC, EDP).
- `NPI Files` folder under ImagesRoot is created on first upload.

---

# HANDOFF — audit fixes (2026-11-15)

Branch `worktree-audit-fixes`, base 27b12fb, 8 commits (not pushed). Plan: PLAN.md.
Commits: ec10093 security · 0ee1072 FE bugs · c560d87 DB load · 73a890f motion/style · 564e2af security follow-up · 40ca7ec screen sizes · 356ef91 tests · e865af8 review follow-ups.
Verified by build only: `dotnet build` 0 errors; `npm run build`, `tsc --noEmit`, `eslint src` clean. Nothing rendered in a browser, nothing run against a DB.

## Status per PLAN slice

### Slice 1 Security
1. DONE chat/support attachments (html/htm/xhtml/svg/xml/mht/mhtml rejected; non-images download; CSP sandbox + nosniff; .bmp inline again).
2. DONE user-admin level rules (see below), incl. Delete, Excel import, self-permissions.
3. DONE login: password checked before "online elsewhere"; wrong password counted in LoginGuard.
4. DONE `Fail(ex)`: SQL/unknown errors -> Thai generic text, detail to BUG LOG. All `Fail(ex.Message)` sites routed through it.
   Caveat: exceptions whose text contains Thai, and InvalidOperation/InvalidData/Format, still pass through (services throw Thai user messages that way).
5. NOT DONE X-Forwarded-For: proxy chain in front of Next is not in the repo; "last hop" could be loopback and merge all users into one key.
6. PARTLY: stock-access check added to Products Detail/Coils and Lookup/parts (when a stock id is given). NOT DONE: PR list/parts/download, Lookup without stock id (would change who can use PR = business rule).
7. DONE cookie Secure when HTTPS or (loopback peer + `X-Forwarded-Proto: https`).

### Slice 2 DB load
1. DONE stock list cached 5 s, cleared on every stock save/create/delete/import. Part count (ItemCount) may lag <=5 s elsewhere.
2. DONE StorePC live view checked every 5 s (was 1 s), min 300 ms between rounds, 10 s command timeout, warnings throttled. NOLOCK on change tokens was added then REMOVED after the re-check (uncommitted-read risk); timeouts kept.
3. DONE remark auto-clear only when data changed, plus 30 s heartbeat sweep.
4. PARTLY MIN REPORT sweep: skips unchanged rows/snapshots. "Last updated" may lag <=60 s. NOT DONE: single batched write.
5. DONE scanner "today": one query per stock; DB error now returns 500 + BUG LOG instead of stock 0.
6. DONE Activity Log: NOLOCK, 60 s timeout on search, ActionType list cached 5 min.
7. DONE LiveCache max 500 keys; BugLog/LogService writers and queues capped (drops warn once/min).
8. DONE `throw;` in AuthService.

### Slice 3 Frontend bugs — all DONE (0ee1072, e865af8)
Only a real 401 goes to Login; Esc/Enter act on topmost window only; chat: one notice per outage, quiet retry, late replies ignored; stale-chunk reload cannot loop (no 2nd reload within 60 s); save buttons busy-locked; Pick List/Approved ignore stale responses; `fmtDate` shows "-" not "Invalid Date"; live long-poll stops on 401, jitter.
Gaps: first-ever load with a network error still lands on /login; no `sameData` skip in ApprovedModal.

### Slice 4 Motion/style (73a890f, e865af8)
1 DONE one page entrance (edp/pp/chem template.tsx removed). 2 DONE MotionConfig reduced motion, one ease, `transition: all` replaced (25 places).
3 PARTLY: tooltip uses translate; sidebar/admin-nav width and gauge fill NOT changed. 4 DONE hover lift only on hover devices for .btn/.cta-btn/.fill-btn (other custom :hover rules untouched).
5 PARTLY: MIN REPORT + MIN sign tabs; SupportChat switch NOT done. 6 DONE focus ring, deeper CTA colours; EDP glider hue NOT done.
7 DONE Loading skeleton, Thai error page, not-found page; global-error.tsx NOT done. 8 DONE modal focus trap/restore, 92dvh.
NOT DONE: ~95 non-house easing curves, ~100 default-ease transitions (left to keep the look).

### Slice 5 Screen sizes (40ca7ec, e865af8)
1 PARTLY: CHEM setup list = cards on phone; PP capacity/workload/CHEM chart scroll inside box with right-edge fade (<1024px; scroll-driven, newer Chrome/Edge/Safari only). No cards for pp-matrix/wl-table/ch-table. 2 DONE fixed widths. 3 DONE vh -> dvh. 4 DONE Login labels, show/hide, inline error.

### Slice 6 Tests + docs
1 DONE tests (frontend 68, backend 40). 2 DONE re-checks (reviewers, security, designer); fixes landed in 564e2af/e865af8.
3 PARTLY: handbook rows drafted (.audit/handbook-rows.md, not inserted anywhere). NOT DONE: devops deploy checklist + rollback note (rollback = revert the commits above).
Re-check items left undone: designer D6 (framer panels vs splash on cold load); security recheck items 2 and 3 (permission model, see decisions).

## What users will notice
- STORE-PC live view refreshes within ~5 s (was ~1 s). Stock list changes show within 5 s elsewhere.
- MIN REPORT "อัพเดทล่าสุด" may lag up to 60 s.
- Product-image endpoint serves only jpg/png/gif/webp/bmp, else 404 (legacy .tif/.ico/.svg in image folders would 404 — unverified).
- Chat/support reject html/svg/xml attachments; non-image files always download.
- Upload/save errors show a Thai generic message (no SQL/paths); detail is in BUG LOG. Some MaxMin messages now use "prefix + newline" instead of ": ".
- Network blip / server error no longer logs out or drops unsaved input.
- Blue, green, red, orange, teal buttons darker (blue #0278b5 sky-like, orange #d0470b); one keyboard-only focus ring; no hover lift stuck on phone/iPad.
- New skeleton loading, Thai error page, 404 page; every page opens with the same rise; reduced-motion devices get plain fades.
- Scanner "today" error shows an error instead of stock 0.
- User admin: smaller level number = higher (1 = admin). Non-admin (not Master Admin, not Level 1) cannot edit/reset/lock/change permissions of, or delete, a Master Admin or higher-level user, nor create/raise above own level (Add, Edit, Excel import). Nobody edits own permissions (import too). A Level-3 caller adding a user with the default Level 2 is denied.

## Run the tests
- Frontend: `cd frontend; npm test` (vitest 3.2.4; 5.x blocked by @types/node ^20).
- Backend: `dotnet test backend\CHR.Nexus.Api.Tests` (sibling folder, not in the API csproj or slnx).

## Open decisions for the owner
1. Level-1 non-master may edit/reset/lock a Master Admin and import ISMASTERADMIN=1 — require Master Admin for that?
2. Equal-level peers: password reset and granting permissions the caller lacks are allowed. Require strictly higher level and cap grants?
3. Sole Master Admin can no longer edit own permissions — acceptable?
4. X-Forwarded-For trust: say what sits in front of Next (Cloudflare Tunnel / IIS / direct).
5. PR read access per stock (PR list/parts/download have no per-stock check).
6. Keep the Thai-text heuristic in `Fail(ex)`? (leak risk: a Thai file path in an IO error.)
7. Blue button hue (#0278b5 sky vs app blue #2563eb); chat bubble gradient top #3b82f6 is 3.7:1 with white (outside scope).
8. Tester SUSPECT list: Qty.cs:42-43 CurrentCulture fallback ("1.2.3" = 123 under de-DE); PackingCardBarcodeParser.cs:20 CurrentCulture; format.ts parseNum accepts "0x10"/"1e3"; pp.ts:364 pc() rounding; pp.ts:124 snap p1=0 forces P1=0.
9. Out of plan: plain-text passwords shared with CIMS; GitHub check on 27b12fb; view definitions (vw_StockSummary/StockMonitoring/StorePcLive) never reviewed.

## NOT verified
- Nothing rendered in a browser or on a phone/iPad; nothing run against a DB or the API. Hand checklist: .audit/test-checklist.md.
- Framer-block detection (`[style*="opacity"]`) untested on real pages; nested `data-reveal` in Chem pages not checked.
- Edge fade needs scroll-driven animation support; low-spec tablet scroll smoothness unknown.
- `transition: all` replacement: ~20 sites not spot-checked for lost width/height transitions.
- Lockfile regenerated (+100 packages for vitest); Linux/Cloudflare build not verified. Tests ran only on Windows, local time zone.
- Frontend handling of a 500 from /api/scanner/today not checked.
- No test covers controllers, services, DB or components.

## 2026-11-16 · Import review everywhere + RowAction red X + User Management menu (branch feature/import-rowaction-admin-ux)
- Shared import contract (`Services/Import/ImportReviewDto.cs`, `components/import/*`): preview -> review (view/edit/exclude/map) -> apply. Used by Customer/Supplier (new), Product Control, Forecast/Order, PP PCS, Workload Excel, Machine STD / Machine Products (new `PpSetupImportController`), Users.
- RowAction: active action renders red X, second click cancels; VIEW = readonly fields; actions hidden without permission.
- Sidebar: USER MANAGEMENT (USER ACCOUNTS, ACCESS CONTROL `/admin/access`) + SYSTEM CONFIGURATION `/admin/setup/[slug]` grouped by system, Level 1 only. `SetupModal.tsx` unused, kept until owner approves delete.
- Users/parts uploads stay in memory (no password file on disk); startup sweep clears upload folder files > 1 h.
- Checks: backend 93 tests, frontend 81 tests, tsc/eslint clean, next build OK. Not run against a DB or in a browser.

## 2026-11-25 · Test instance (`npm run dev:test`) — uncommitted on main
- Web 3100 / API 5180, `ASPNETCORE_ENVIRONMENT=Test`. `scripts/dev.mjs --test`, launchSettings profile `test`, root `package.json` script `dev:test`. Docs: README "เปิดอินสแตนซ์ทดสอบ".
- Why: this machine (192.168.10.56) also serves production (pm2 web 3003 / api 5004 from the same repo folder); `npm run dev` collided on port 3000.
- `appsettings.Test.json` (new): placeholder connection string, `Jwt:CookieName=chr_token_test`, CORS 3100, all `Storage:*` under `C:\CHR-Nexus-Test\`, `DirectExcelRoots` empty. `Program.cs` loads `appsettings.{Env}.Local.json`; env=Test does NOT load `appsettings.Local.json`.
- `Program.cs` DB-name guard: exact `CHR-Nexus` -> starts with `CHR-Nexus` (CIMS still blocked).
- `next.config.ts` `NEXT_DIST_DIR` (`.next-dev` / `.next-test`) so dev never writes production `frontend/.next`.
- `StorePcWrite.cs` + `Program.cs`: env=Test disables StorePC writes (3-part names hit the same SQL instance); scanning a LiveSource stock is rejected with a Thai message.
- `AppController.cs` / `ImportTemplateService.cs`: env=Test uses separate temp folders (`CHR-Nexus-Upload-Test`, `-Export-Test`).
- `database/test-instance-safety.sql` (new): sets `Nexus.Stocks.LiveSource = NULL`, guarded against running on `CHR-Nexus`. NOT RUN.
- Owner must: create `appsettings.Test.Local.json` (Main string, own `Jwt:Key`), create `C:\CHR-Nexus-Test\`, run the SQL on the test DB, make sure env var `ConnectionStrings__Main` is unset.
- Limits: `01_Create_CHR-Nexus.sql` backs up/restores CIMS, not a from-scratch create, so a new company cannot be installed from it. `02_*`..`75_*` some force `DB_NAME()='CHR-Nexus'`. A from-scratch schema+seed script is NOT DONE.
- NOT verified: `npm run dev:test` never run end to end (no test DB yet); the Test-env behaviours above are from code reading and prior spot runs by the tech lead, not a full pass.

## 2026-11-26 · Test DB create script — uncommitted on main
- `database/test-instance-create.sql` (new): one batch, two settings at the top — @newDb (target name, must start with `CHR-Nexus`, so `CHR-Nexus-Test` or `CHR-Nexus-Dev`) and @refresh (0 = create, stop if it exists; 1 = DROP and copy again). BACKUP `CHR-Nexus` COPY_ONLY -> RESTORE under the new name (MOVE to the instance default data/log dirs, logical names read from sys.master_files) -> `UPDATE Nexus.Stocks SET LiveSource = NULL` + verify SELECT. Never writes to the source DB. NOT RUN.
- README setup steps renumbered: creating the DB is now step 1; `test-instance-safety.sql` stays for a test DB that already exists.
- Copies live data, including users and password hashes — fine on this machine, must be cleared before any outside demo. Still no from-scratch schema+seed script.
- Duplicate checkout `C:\Users\mis_c\Desktop\CHR NEXUS` (space, 103 commits behind, no `chw` remote) deleted on the user's instruction. Its two unique uncommitted items were rescued first to `C:\Users\mis_c\Desktop\_RESCUE_CHR-NEXUS_20261126\`: `appsettings.Local.json` (the only copy of this machine's real Main connection string + Jwt key — deliberately NOT copied into the active repo, which would point `npm run dev` at the live DB) and `90_Dev_Copy_CHR-Nexus-Dev.sql` (its refresh idea is now folded into `test-instance-create.sql`), plus the old Program.cs diff as a patch.
- One file in that old tree could not be deleted (`frontend/node_modules/resolve/test/resolver/symlinked/package/package.json`): `takeown`, `icacls`, even `Test-Path` return Access denied while running as admin, and stopping Windows Search / OneDrive did not release it. Looks like an AV/filter-driver block. Left in place; a reboot should clear it.
- `database/test-instance-logins.sql` (new): creates `chrnexus_test_app` (db_owner) and `chrnexus_test_read` (db_datareader) on `CHR-Nexus-Test` only; passwords are variables at the top and the script refuses to run while they are still placeholders. All three SQL scripts parse clean with the SSMS T-SQL parser (offline, no server). NOT RUN.
- Found while wiring this up: the rescued `appsettings.Local.json` holds only `_comment` + `Storage` — no connection string, no JWT key. This machine's real credentials live in `dotnet user-secrets` (Development only; env=Test does not load user secrets), so the Test instance needs its own connection string in `appsettings.Test.Local.json`.
- Verified on 2026-11-26 against the real test DB: `dotnet run --launch-profile test` starts with `Hosting environment: Test`, `GET /api/health` 200, `POST /api/auth/login` with an unknown user returns 401 with the Thai message (so the DB round-trip works). sqlcmd as `chrnexus_test_app`: `DB_NAME() = CHR-Nexus-Test`, 63 users, 8231 parts, 7 stocks, 0 stocks left with `LiveSource` set. Frontend still NOT run (no `node_modules`).
- Bug found and fixed in `test-instance-logins.sql`: the inner dynamic SQL used `EXEC('CREATE USER ' + QUOTENAME(@a) + ...)`, which T-SQL rejects (no function calls inside `EXEC()`). The offline parser cannot see inside a string literal, so the generated inner statement is now parse-checked separately too. The password guard also moved inside the "login does not exist" branch so the script can be re-run without re-entering passwords.
- Root cause of every page failing on the test instance: `Nexus.vw_StockMonitoring` -> `Nexus.vw_StorePcLive` -> `StorePC.dbo.MST_PART`. The test login has no rights in `StorePC`, so `/products/meta`, `/master/menu`, `/store/stocks`, `/dashboard/cards`, `/notifications` all returned 500 (found in `Nexus.BugLogs` of the test DB). `LiveSource = NULL` only gates the C# paths, not the view.
- The StorePC database name is now configuration, not a literal: `StorePc:Database` (default `StorePC`). `StorePcWrite.Db` validates the name (`^[A-Za-z0-9_-]{1,120}$`) and `StorePcWrite.Fix(sql)` rewrites `StorePC.dbo.` to `[<db>].dbo.` at run time; `StorePcWrite.cs` (2 commands) and `ScannerToday.cs` (2 commands) call it. `appsettings.Test.json` sets `StorePC-Test`. `StorePcWrite.Disabled` now means "env=Test but still pointing at the real StorePC" instead of "env=Test".
- `database/test-instance-create.sql` now copies four pairs in one run (`CHR-Nexus`, `StorePC`, `StoreSP`, `StoreWIP` -> `*-Test`), guard: target must start with the source name and differ from it. `database/test-instance-storepc.sql` (new, replaces the short-lived `test-instance-no-storepc.sql`) repoints `vw_StorePcLive` at the copy, or stubs it to an empty 19-column view when `@storePcDb` is NULL. `test-instance-logins.sql` now maps both logins into every `-Test` database and refuses any name not ending in `-Test`.
- `backend` builds clean (0 errors). All four SQL scripts parse clean with the SSMS T-SQL parser. The new four-database flow has NOT been run yet.

## 2026-11-26 · PICKING: CHW logo only + running number per year, in the database — uncommitted on main
- `PickingExport.tsx`: the CHR/CHW logo picker is gone. The card always prints `/images/picklist/chw-logo.png` (`LOGO`), because the installs are CHW. `type Logo`, `LOGOS`, the `logo` state, the `logo` field on `Card` and the `picking-logo-<stkId>` localStorage key were all removed. `ch-logo.png` is still used by MIN REPORT (`MinReportAlert.tsx`, `MinReportSheet.tsx`) — untouched.
- Running number moved out of the browser into the DB. Was: `picking-run-<stkId>` in localStorage, `{prefix, next}`, counting up forever, per browser. Now: `Nexus.PickingRun (StockID, RunYear, LastNo)` — one sequence per stock per calendar year of the **SQL Server** clock. Format `A26-0001` = PREFIX + 2-digit year + `-` + 4-digit sequence (`runOf`, exported for its test).
- `POST /api/products/picking/run` `{stkId, count}`: count 0 = peek (dialog open), count > 0 = reserve atomically when PRINT/EXPORT PDF is pressed (`PickingRunService.Reserve`, `MERGE ... WITH (HOLDLOCK) ... OUTPUT`). Permission is "signed in", not `CanViewProductControl`, because PENTA STOCK review prints the same cards with store rights.
- The START box is now read-only (shows the next number from the DB); PREFIX stays editable and is still remembered per stock in localStorage (`picking-run-<stkId>` now holds `{prefix}` only; an old value's `next` is ignored).
- `database/nexus/76_Picking_Run.sql` + `_rollback.sql` (new, re-runnable, guard `DB_NAME() LIKE 'CHR-Nexus%'` so the -Test copies can take it). **NOT RUN** — needs approval. Until it runs, the picking dialog refuses to print and says to run script 76.
- Numbers already printed from the old per-browser counters are not known to the DB. Seed `LastNo` per stock above the highest number printed by hand (commented MERGE at the end of script 76) or the new sequence will reissue them.
- Checked: `dotnet build` 0 warnings 0 errors · `npx tsc --noEmit` clean · eslint clean · `vitest` 3/3 on the new `PickingExport.test.ts` · both SQL files and both generated statements parse clean with the SSMS parser. NOT checked in a browser (no login) and the MERGE's concurrency behaviour has not been exercised against a real server.

## 2026-11-28 · Test DB: STORE-FG live on StorePC-Test
- Owner confirmed on .56: 4 `-Test` DBs exist; `vw_StorePcLive` -> `StorePC-Test` (200 rows); `chrnexus_test_app` mapped in CHR-Nexus-Test + StorePC-Test; `Nexus.PickingRun` exists. Owner then set `LiveSource = 'StorePC'` on STORE-FG in CHR-Nexus-Test.
- `test-instance-create.sql` step 4: LiveSource is nulled only when the run does NOT copy StorePC; otherwise kept. Parses clean (SSMS ScriptDom).
- Isolation audit (code): only connection strings are Main + Erp (Erp empty in Test); Main in `appsettings.Test.Local.json` -> CHR-Nexus-Test; no `ConnectionStrings__*` / `StorePc__Database` env overrides; all `StorePC.dbo.*` SQL in C# goes through `StorePcWrite.Fix` (StorePcWrite.cs:39,71, ScannerToday.cs:116,144); no outbound HTTP/SMTP in the API. DB-side module scan of CHR-Nexus-Test not yet run.
- NOT verified: a logged-in pass on 3100, a real IN/OUT scan landing in `[StorePC-Test].dbo.TRN_SCAN`.

## 2026-12-10 · Docker deploy phase 1 (dev PC) — branch feature/docker-deploy
- Goal: ship as two Linux images (api, web) so the target never holds source or appsettings secrets. Built on the dev PC, moved as `.tar` (`scripts/docker-build-save.ps1`, `scripts/docker-load-run.ps1`, `docker-compose.server.yml`). Docker does not stop decompiling .NET DLLs or reading minified JS: protection = who has admin on the target.
- Machines: dev PC 192.168.5.94 (no pm2, no SQL Server). Production pm2 + SQL + share are on 192.168.10.56.
- `docker-compose.yml`: api (`ASPNETCORE_ENVIRONMENT=Test`, 127.0.0.1:5280->8080) + web (own network `app`, fixed IP, API_URL http://api:8080) + `proxy` (nginx, only published port 3200->8080). The first design (web `network_mode: service:api`, API_URL localhost:8080) was replaced, see the next section. API trusts X-Forwarded-* only from trusted proxies (`Infrastructure/Security.cs`, `Controllers/Auth/AuthController.cs:85`); unset config = loopback only.
- No SMB share (target is another company): all files in named volume `chr_data` at `/data`; `Storage__ImageFallback__*=""` disables the UNC defaults. Backup/restore commands: `docs/docker.md`.
- Secrets only in root `.env` (gitignored; template `.env.example`): `CONNECTIONSTRINGS_MAIN` -> 192.168.10.56,1433 / CHR-Nexus-Test / chrnexus_test_app, `JWT_KEY`. Cookie name `chr_token_docker` (avoids clash with `chr_token_test` on 3100).
- Code changes for Linux (Windows behaviour unchanged): `Storage.Norm/Prefix` (`Infrastructure/Storage.cs`); `ImagePaths` Resolve/NextImageName/SafeCode (stored image name always `CODE\CODE-NN.ext`); `ImagesController` allow-list; `ExportService` registers bundled Sarabun (`backend/CHR.Nexus.Api/Fonts`, OFL) after Leelawadee UI/Tahoma; `frontend/next.config.ts` `output: standalone` only when `NEXT_OUTPUT=standalone` (pm2 build unchanged).
- Tests: backend 188/188 incl. new `StoragePathTests.cs` (run on Windows only; no WSL dotnet run).
- Live on dev PC: `docker compose build` OK (api 533 MB, web 428 MB; web image has no src/, .env, .git); stack up; `/api/health` 200 direct and via web; login probe 401 with Thai message; `/data` created by uid 1654 (app); 5280 bound to 127.0.0.1. Owner confirmed in browser: logged-in pages, image upload, Thai QR PDF.
- Audits: `.audit/docker-linux-audit.md`, `.audit/docker-review.md`, `.audit/docker-security.md`.
- NOT done / known limits:
  - Phase 2 (server) not started; target OS unknown (Linux preferred; Windows Server needs WSL2).
  - No from-scratch DB schema+seed script: blocker for another company (`01_Create` restores our data incl. users/hashes).
  - `ExportPRToExcel` uses a hard-coded `\\192.168.10.3` path (`ExportService.cs` ~:277) -> unusable in Docker.
  - Existing product images missing in the Docker test (files are on our share).
  - ASP.NET DataProtection keys not persisted (startup warning; JWT auth uses its own key, impact not checked).
  - ClosedXML AdjustToContents on Linux has only DejaVu fonts (column widths may differ).
  - Env vars show secrets via `docker inspect` to anyone with docker rights.
  - Linux branch of path code only exercised by the live run, not by unit tests on Linux.

## 2026-12-10 · Docker: nginx front, trusted proxy = nginx IP (uncommitted -> next commit)
- Bug found live: with `network_mode: service:api`, `docker compose restart api` killed web (exit 127, stale netns). Replaced by own network.
- Security finding (verified in source): Next 16.4.6 adds no X-Forwarded-For on the /api rewrite and passes client headers through (`frontend/node_modules/next/dist/server/lib/router-utils/proxy-request.js:30-40`), so client IP seen by the API was client-controlled.
- Network `app` 172.30.0.0/24, `ip_range` 172.30.0.128/25 (auto-assigned containers only get the upper half). Fixed IPs below .128: proxy `${PROXY_IP:-172.30.0.5}`, api `${API_IP:-172.30.0.6}`, web `${WEB_IP:-172.30.0.7}`, subnet `${DOCKER_SUBNET:-172.30.0.0/24}`. IPs must be inside DOCKER_SUBNET and outside ip_range.
- `proxy` = `nginx:1.31.11-alpine` (tag pinned in compose, server compose, `scripts/docker-build-save.ps1`), only published port 3200->8080. `docker/nginx/default.conf`: `/api/` and `/api/live/` -> api:8080 directly, everything else -> web:3000; overwrites X-Forwarded-For with $remote_addr, clears X-Real-IP, Host/X-Forwarded-Host = $http_host; 64m body; /api/live/ unbuffered 60 s. Next is not in the /api path (frontend makes no server-side API calls), so Next's 30 s rewrite timeout no longer applies to /api in Docker. Server needs `docker/nginx/default.conf`.
- API trusts X-Forwarded-* only from loopback or `Proxy:TrustedNetworks` = PROXY_IP (`Proxy__TrustedNetworks__0` in compose). Config: CIDR/IP list, fail-closed parsing, /0 refused, IPv4-mapped normalised (`ClientIp.InitTrusted` / `IsTrustedProxy`, `backend/CHR.Nexus.Api/Infrastructure/Security.cs`; replaces the 3 loopback checks incl. cookie Secure at `AuthController.cs:85`). Unset = loopback only = pm2 unchanged. Why proxy and not web: on a Linux Docker host bridge IPs are reachable from the host, so trusting web would let a host process bypass nginx and spoof XFF. Tests: `ProxyTrustTests.cs`, backend 198/198.
- Why fixed api/web IPs: nginx resolves upstream names once at start. Proven live: after api/web moved .129/.130 -> .6/.7, nginx returned 502 until `docker compose restart proxy`. Rule: if you change API_IP/WEB_IP/PROXY_IP or the subnet, `up -d` then restart proxy (documented in `docs/docker.md` s.10).
- api still published on 127.0.0.1:5280 for local health checks; those requests arrive from the Docker gateway, which is NOT trusted.
- Live on dev PC (2026-12-10): 3 services up; via 3200 `/api/health` 200, `/` 200, `/login` 200, login probe 401 Thai; host cannot reach web/api container IPs nor localhost:3000; recreate api -> 200 through nginx; restart proxy -> 200. Earlier: spoofed XFF 1.2.3.4 replaced by socket IP (throwaway echo); logged-in `/api/auth/me` 200; uploaded image `DOCKER-TEST\DOCKER-TEST-01.png` served through nginx (in chr_data).
- NOT done / limits:
  - Open: pm2 production on .56 still has client-controlled XFF (needs a look at what fronts it: IIS/Cloudflare): separate task.
  - Docker Desktop shows every LAN client as the gateway IP (test-env limit); Linux Docker Engine expected to keep real IPs, unverified.
  - Next->API header pass-through verified by source reading only.

## 2026-12-10 · CHW clean DB install (database/install) — branch feature/chw-db-install

Built: `database/install/` (00 create DB, 10 schema, 30 seed, 40 after first start, 99 verify, install.ps1, README). Result: 138 tables, one `admin` user, no company data. Dropped from the extract: Pallet objects and 90 backup/scratch tables (list in README). `Nexus.vw_StorePcLive` is an empty stub; `Nexus.Users.Password` made NULLable; CHR literals in `trg_ScanTransactions_AutoPR` and "Stock-CHR" text removed. Procedure: `docs/docker.md` section 11.
Schema source: a read-only extract of live CHR-Nexus on 2026-12-10. `10_schema.sql` is generated by a generator kept by the development team; schema changes after 2026-12-10 come from the later scripts (`database/nexus/README-CHW-158-205.md`).

Proved (SQL Server 2022 RTM-CU28 in a local Docker container, sqlcmd 15):
- 00, 10, 30, 99 exit 0 on two runs from empty. Refusals work: bad name, existing DB, short/empty password, non-empty Users, 40 with hash NULL. 99_verify fails when a cross-DB synonym or leak text is planted.
- API image against that DB: clean startup log, `/api/health` 200, login `admin` 200, `/api/store/stocks` 200 with an empty list, about 35 other GETs 200. `40_after_first_start.sql` cleared 1 plain password; login still 200.
- Static security audit: 0 high, 2 medium (password text goes into SQL before the quote check, operator input only; plain password stays in `Nexus.Users` until 40 runs, so run 40 the same day).

NOT verified: browser UI, web image and nginx; SQL Server 2019/2017/2025, Express, Windows host; any write beyond login; non-Test environment; wrong-password/lockout; the remaining GET endpoints. Known: `GET /api/edp/cards` without `date` returns 500 with no log line (frontend always sends date).

Open owner decisions (nothing seeded, nothing invented):
1. `Kanban.KanbanTypes` empty: Kanban orders cannot be created until PRODUCTION / WITHDRAWAL / SETUP exist (`KanbanService.cs:188`; source `database/nexus/117`, `135`).
2. `ProductionPlan.Settings` / `ShiftHours` empty: saving settings updates absent rows (silent no-op).
3. Rows the code has defaults for (Kanban.Formulas, PartFieldTypes/Units, MinReportSettings, EDP.AlertSettings, LayoutSettings): seed or leave to code defaults.
4. Which CHR modules CHW wants (EDP, Kanban, PC/WOF, Bom, LG, Mifc, ChemControl, ProductionPlan, Master are installed empty).
5. Collation: server default; live DB collation not checked.
6. `appsettings.json` still has CHR shares and the address of the CHR server; CHW must override.
7. CHR-specific schema defaults: `ChemControl.Parameters.Line` = `ED PAINT LINE`, `ProductionPlan.Machines.Dept` = `PRESS1`, and a CHECK limiting `Nexus.Stocks.StockGroup` to `COATING` (functional restriction).

2026-12-22: installer published without `tools/`; guide added (`docs/install-chw-docker.md`). The installer schema is as of 2026-12-10 and needs the later scripts (`database/nexus/README-CHW-158-205.md`). Nothing has been executed since.

## 2026-12-17 · OEE dashboard per shift + shift hours in COMPANY WORKDAYS (branch feature/oee-shift)
- Script 181 (Master.CompanyShifts) run on Main and Local. API: dashboard / export / drill take `shift` (now | all | day | night), `GET/PUT /api/maxmin/workdays/shifts`.
- Dashboard opens on NOW; running shift uses the LIVE rules (open state, P over reported hours). OeeSyncService / OeeLiveFeed / live pages not changed.
- Checks: backend 649 tests, vitest, tsc, eslint, next build; compared per machine with LIVE NOW on real data (no feed locally: the :7008 feed path is only exercised on .56).
- Open: the total P pools all machines, so pieces of a machine without a RUN row (Pipe Rb 053y) push it over 100 %.

## 2026-12-17 · Menus rearranged + list look of Pallet Master (branch feature/menu-rearrange)
- Master Data: Forecast / Order first (no heading); Production = Model Line, BOM, Machine, Mold, Kanban, Document Control, Problem Check List.
- PRODUCTION PLAN (/pp/*) lives in the MANUFACTURING sidebar as CAPACITY & WORKLOAD; launcher card hidden (`HIDDEN` in SystemsPage), PP stays in SYSTEMS for the MD LINE pins. URLs and rights unchanged.
- `components/tables/ListKit.tsx` (FilterBar, FilterChip, TABLE_BOX) used by Pallet Master, Customer, Supplier, Problem Check List.
- Checks: tsc, eslint, vitest 498, next build; screens looked at with a stub API (no real data).

## 2026-12-18 · MCS removed (branch feature/remove-mcs)
- Management decision: costing is not part of CHR-Nexus. Code moved to the private repo pongpakornn/Finance-Cost-Management (paths kept, README lists the host pieces it needs).
- Removed here: /mcs pages, lib/mcs.ts, launcher card + picture, api/mcs, McsErpSyncService (no more ERP .10 reads for MCS), SystemIDs McsView / Edit / Admin from code and ACCESS CONTROL, tests, PLAN-mcs.md.
- Kept: schema MCS tables (7, ~8,400 rows on Main) and the old Nexus.Permissions rows (unused). Drop the tables only when นนท์ says so (backup Bak_ first, new script).
- On .56 the removed files were moved to `_removed_mcs_20261218` (outside the build).

## 2026-12-18 · OEE - Real Time moved into MANUFACTURING (branch feature/oee-into-mfg)
- OEE pages are a dropdown group "OEE - Real Time" in the MANUFACTURING sidebar, right after Capacity & Workload (same pattern as PP). OEE launcher card hidden (SystemsPage HIDDEN), OEE kept in SYSTEMS for MD LINE pins. Rights unchanged (oee).

## 2026-12-18 · Launcher: no ON PLAN badge, formal NPI name · MCS tables dropped (script 189)
- /systems cards no longer show ON PLAN (cards still only show the "in progress" message). NPI sub = "New Product Introduction System · New Model (SPTT)".
- Script 189 ran on Main + Local: MCS.* (7 tables) + schema MCS dropped, rows kept in dbo.Bak_Mcs_<Table>_20261218 (drop those once sure). Rollback tested on Local (168 + 169 + rollback dry-run). Scripts also in the Finance-Cost-Management repo.
