# Docker final review (pre-commit)
Verdict: BLOCKER x1 -> not ok to commit until fixed. Then 3 SHOULD, 4 NIT.

## BLOCKER
1. .gitignore:21 only `.env`. `.env.bak` (real creds, per owner) is untracked and NOT ignored: `git status` shows `?? .env.bak`; `git check-ignore -v .env.bak` prints nothing. A `git add -A` commits it. CONFIRMED.
   Fix: replace `.env` with `.env*` + `!.env.example`, or add `.env.bak`; better delete the .bak. Also .audit/ is untracked and not ignored (decide: commit or ignore); backend/frontend .dockerignore already exclude `.env*`.

## SHOULD
2. docs/docker.md:23-45 corrupted: line 23 contains a full duplicate copy of lines 1-45 (a `$`/replace accident) then ends mid-sentence. Section 3 text is garbled ("(ถ้ารหัสมี `# Docker — ..." ... "ตัวเดียว ให้เขียน `$`)"). Fix: delete from the stray "# Docker" on line 23 through line 44, leaving one clean sentence about `#`/`$` in passwords (`$` -> `$$`). CONFIRMED (Read).
3. PLAN.md:16 still `API_URL=http://api:8080`; PLAN.md:18 still CIFS share `\\192.168.10.56\ProgramCHR` mounted at /mnt/share; Proof section says "product image loads from the share". All contradict final design (localhost:8080, no share, /data volume). Also "Code changes" list is behind the diff (Storage.Prefix/Norm, StockFolderName). CONFIRMED (grep).
4. docs/docker.md:15 "IP ที่จะใช้บน server ได้" and docs/docker.md:3,6 call .56 the dev machine with pm2 production on it, but memory note says prod/SQL/share is .56 and this PC is 192.168.5.94. docker-compose.yml:1,19 Cors origin 192.168.10.56:3200 assumes the stack runs on .56. If the stack runs on another PC, Cors origin is wrong (low impact: browser calls go same-origin via the Next /api rewrite). UNSURE which host is right; owner to confirm wording.

## NIT
5. backend/Dockerfile:15-16 sets ASPNETCORE_HTTP_PORTS=8080 and compose sets ASPNETCORE_URLS=http://+:8080: redundant (URLS wins). Drop one.
6. docker-compose.server.yml:12 ASPNETCORE_ENVIRONMENT=Test for another company's server: Program.cs:16 skips *.Local.json and Program.cs:46 sets StorePcWrite.Disabled in Test. Intended, but say so in the file header so the installer is not surprised. UNSURE if intended for prod-like use.
7. Real client IP behind Docker Desktop: published 3200 is NAT'd, so Next likely sees the gateway IP as client and sends it in X-Forwarded-For; ClientIp (Security.cs:16-22) then gives everyone one IP, so the lockout concern the shared namespace was meant to solve may persist on Docker Desktop (a Linux server with native iptables DNAT keeps the real IP). UNSURE, not tested. Worth one test: two LAN clients, compare IP in activity log.
8. ImagesController.cs:48 / Storage.cs:48,61: StartsWith with OrdinalIgnoreCase on case-sensitive Linux FS: harmless (only widens a prefix match, GetFullPath already resolves ..), no fix needed.

## Checked OK
- Windows behaviour: Norm = identical on Windows ('/'->'\'), Prefix = old TrimEnd('\\')+'\\'. ImagePaths.cs:26 STOREPC branch fine. Stored form always '\' (ImagePaths.cs:62,70).
- Grep SHARE_ | /mnt/share | api:8080 | smb | cifs in compose files, scripts, docs/docker.md, .env.example, Dockerfiles: only comments saying "No SMB share". Real leftovers only in PLAN.md (item 3).
- compose vs server compose vs scripts: tag scheme `<sha>-<yyyyMMdd-HHmm>[-dirty]` matches `chr-nexus-{api,web}:${IMAGE_TAG}`; both keep service name `api`, same Storage__* set (server omits DirectExcelRoots, inherits [] only via Test env: comment says so). docker-load-run Resolve-Path before Set-Location correct; $ErrorActionPreference Stop + LASTEXITCODE checks correct for PS 5.1.
- Secrets: .env.example holds only CHANGE_ME placeholders; `.env` ignored (git status --ignored `!! .env`); frontend/.dockerignore + backend/.dockerignore exclude .env* and Local.json. I did not open .env/.env.bak.
- Fonts: Sarabun TTFs + OFL.txt present; csproj copies Fonts\** to publish; Dockerfile COPY of CHR.Nexus.Api/ includes them.
- StoragePathTests.cs read (first 80 lines) fine.

## Not reviewed
Rest of StoragePathTests.cs (line 80+); full csproj/other Storage callers outside diff; frontend runtime behaviour; actual docker build; HANDOFF.md, database/test-instance-create.sql, tsconfig.json (out of scope).

Lessons applied: L1 (file:line copied from Read/grep output), L2 (report written via Bash, ls verified below).

## Re-review 2026-12-10
Verdict: OK to commit. Blocker resolved: `.env*` ignored, `.env.example` tracked (check-ignore exit 1; status lists only .env.example). `docker compose config --quiet` exit 0 (both compose files). No SHARE_ / /mnt/share / api:8080 leftovers in scoped files. PLAN.md matches build.
Nits (not blockers): docs/docker.md:79 says only CORS_ORIGIN_0 is mandatory but docker-compose.server.yml requires CORS_ORIGIN_0 and _1. .env.example sets CORS_ORIGIN_0=http://SERVER_HOST:3200 placeholder, which overrides the phase-1 default if copied unedited (cookie/CORS fails on dev PC).
Not checked: .env contents, real docker build/run, volume name chr-nexus_chr_data actual value.
