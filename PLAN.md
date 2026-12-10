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
