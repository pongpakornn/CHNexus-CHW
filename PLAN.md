# PLAN — Docker deploy (phase 1 done on dev PC, phase 2 = another company)

Previous plan (STORE-FG writes to StorePC) is in git history: `git show 6771090:PLAN.md`.

## Goal
Run CHR-Nexus as two Docker images (api, web) so the deploy target holds only compiled output, never the repo or appsettings secrets.
Phase 1 (done 2026-12-10): dev PC 192.168.5.94, DB `CHR-Nexus-Test` on the server 192.168.10.56. Phase 2: install at another company.

## What Docker does and does not protect
- Does: the target gets no `.git`, no `.cs`/`.tsx`, no `appsettings.*.Local.json`. Images are built here and shipped as a `.tar` (`scripts/docker-build-save.ps1` -> `scripts/docker-load-run.ps1`).
- Does not: .NET DLLs decompile to near-source (ILSpy), Next.js JS is minified but readable, env secrets show in `docker inspect`. Protection = who has admin/docker rights on the target.

## Design (as built)
- Linux containers. Dev PC: Docker Desktop per-user + WSL2.
- `api`: sdk:10.0 -> aspnet:10.0, tzdata + fontconfig, `TZ=Asia/Bangkok`, user `app` (1654), `/data` owned by app. Single replica (LiveBus/LoginGuard state in memory).
- `web`: Next `output: "standalone"` only when `NEXT_OUTPUT=standalone` (pm2 build unchanged). Network `app` 172.30.0.0/24 (dynamic range .128/25), fixed IP `172.30.0.7`. No published port.
- `proxy`: `nginx:1.31.11-alpine` (`docker/nginx/default.conf`), fixed IP `172.30.0.5`, the only entry (3200). `/api/` -> api (`172.30.0.6`) directly, pages -> web. Overwrites X-Forwarded-For with the socket address (Next sets none and passes client headers through). Fixed api/web IPs because nginx resolves names once at start.
- API trusts X-Forwarded-* from loopback or `Proxy:TrustedNetworks` (= proxy IP only; trusting web would let a Linux host bypass nginx). Unset = loopback only = pm2 unchanged. (`network_mode: service:api` was tried and dropped: restarting api killed web.)
- Ports: proxy 3200, api `127.0.0.1:5280`. `cap_drop: ALL`, `no-new-privileges` (nginx adds CHOWN/SETUID/SETGID).
- Storage: no SMB share. Every file under named volume `chr_data` at `/data`; `Storage__ImageFallback__*=""` disables the UNC defaults.
- Secrets only in root `.env` (gitignored): connection string, Jwt key. Cookie `chr_token_docker`.

## Code changes (Windows behaviour unchanged)
`Infrastructure/Storage.cs` Norm/Prefix · `Helpers/ImagePaths.cs` (stored name always `CODE\CODE-NN.ext`) · `Controllers/Images/ImagesController.cs` allow-list · `Services/Export/ExportService.cs` bundled Sarabun after Leelawadee UI/Tahoma · `frontend/next.config.ts` output from env. Tests: `CHR.Nexus.Api.Tests/StoragePathTests.cs`.

## Proof (phase 1)
Build OK; web image has no `src/`, no `.env`/`.git`; `/api/health` 200 direct and via web; login probe 401 with Thai message; owner confirmed logged-in pages, image upload and Thai QR PDF. Backend tests 198/198.

## Phase 2 — not started
1. From-scratch DB schema + seed script (today `01_Create` restores our data incl. users/hashes) — blocker for another company.
2. Target OS (Linux preferred; Windows Server needs WSL2), HTTPS/reverse proxy, backup of `chr_data`.
3. Check client IP behind the target's Docker networking (Docker Desktop NAT shows one IP for all clients; Linux Engine expected to keep real IPs, unverified).
4. pm2 production on .56 has the same client-controlled X-Forwarded-For issue (Next adds none) — separate fix, check what fronts .56 (IIS/Cloudflare).
5. Decide on ExportPRToExcel (hard-coded `\\192.168.10.3` path) and DataProtection key persistence.

## Phase 2a — clean database install (BUILT 2026-12-10, owner said go for CHW: DB `CHR-Nexus-CHW`)

Problem: no script creates the schema. `database/nexus/01_Create_CHR-Nexus.sql:31-` backs up CIMS and restores it; base tables (Users, Permissions, Stocks, Parts, scans, PR) exist only in the live DB. ~65 of `02..76` require `DB_NAME()='CHR-Nexus'` exactly; ~12 carry our company data (30, 31, 34-36, 42, 49, 50, 53, 54, 58, 67; 26/48 partly). Survey: side-session notes `db-survey.md`.

Approach: extract the current schema once (read-only) from the live DB, clean it, ship it as new install scripts. Replaying 01..76 cannot work (no base DDL).

Files (new, nothing existing is edited except docs):
- `database/install/00_create_db.sql` — `:setvar DbName "CHR-Nexus-<Company>"`, refuses a name not starting with `CHR-Nexus` and an existing DB.
- `database/install/10_schema.sql` — generated DDL: schemas Nexus/Master/EDP/ProductionPlan/ChemControl/Kanban/PC, tables, constraints, indexes, views, procs, functions, synonyms. No data, no users/logins, no file paths.
- (not built as a separate file) the `Nexus.vw_StorePcLive` empty 19-column stub is folded into `10_schema.sql`; no `20_external_stubs.sql`. Also built: `99_verify.sql` (asserts counts, empty tables, no leaks) and `install.ps1` (wraps 00, 10, 30, 99).
- `database/install/30_seed.sql` — one admin (`:setvar AdminUser/AdminPassword`, UserLevel=1, IsMasterAdmin=1) + only the lookup/config rows the app proves it needs at start (found by the test run, each listed with the reason).
- `database/install/40_after_first_start.sql` — clears the plain `Password` once the API has written `PasswordHash` (`PasswordStore.Backfill`), so no plain password stays in the DB.
- `database/install/README.md`, `docs/docker.md` phase 2 section, HANDOFF.md entry.

Do not touch: `database/nexus/*`, `database/test-instance-*`, backend/frontend code, `CHR-Nexus`, `CHR-Nexus-Test`, any data on the CHR server.

Agents:
1. backend — extract (after approval 1/2) + write `database/install/*`. One writer for that folder.
2. tester — run on a throwaway SQL Server in a local Docker container on this PC (no 10.56): create DB, run 00-30, start the api image against it, log in as admin, open the stock list (empty), run 40, log in again; count rows per table to prove only seed rows exist.
3. security (read-only, parallel with tester) — grep the scripts for our data: names, Thai person names, hashes, IPs 192.168.*, part numbers, file shares.
4. reviewer — diff before commit. 5. docs — docker.md phase 2 + HANDOFF.

Proof of done: tester log of the clean run (scripts exit 0, API healthy, login 200, stock list 200 with 0 rows), row-count table, security grep result.

CHW specifics (2026-12-10): branch `feature/chw-db-install` from `chw/main`, PR to pongpakornn/CHNexus-CHW only. Live CHR-Nexus has PALLET objects (scripts 156/157, synonyms to CheckPallet/PalletDB) that CHW does not have: drop them and every synonym/object pointing at a CHR-only external DB from `10_schema.sql`, and list each dropped object in `database/install/README.md`.
