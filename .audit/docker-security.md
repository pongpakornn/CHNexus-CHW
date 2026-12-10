# Docker security audit (read-only) - CHR-Nexus
Scope: Dockerfiles, .dockerignore x2, compose x2, .env.example, .gitignore, Storage.cs, ImagePaths.cs, ImagesController.cs, Security.cs, AuthController login cookie.
Secret values never opened/printed (appsettings.Test.Local.json, .env not read; tracked appsettings.json/Test.json checked by pattern only: placeholders).

## MEDIUM
1. docker-compose*.yml (api -> web hop) + Infrastructure/Security.cs:17-22,Auth/AuthController.cs:84 - CONFIRMED by trace
   Client IP and "Secure" cookie trust X-Forwarded-* only when RemoteIpAddress is loopback (pm2: Next and API on same host). In Docker the web container reaches api over the bridge (172.x), so XFF/X-Forwarded-Proto/X-Forwarded-Host are ignored.
   Effects: (a) ClientIp.Of = web container IP for ALL users -> one shared rate bucket (1500/min, Security.cs Allow) and shared per-machine LoginGuard (20 fails/15 min): one person mistyping or a script locks login/API for everyone. (b) behind an HTTPS front (Cloudflare tunnel/IIS) the auth cookie gets Secure=false (still HttpOnly, SameSite=Lax). (c) CSRF origin check (log-only anyway) loses X-Forwarded-Host. DIFFERS from current pm2 setup.
   Attack: attacker with LAN access fires 21 bad logins -> every user locked out 15 min.
   Fix: add UseForwardedHeaders with KnownNetworks = docker bridge subnet (or have web send fixed network) so XFF/Proto from the web container are trusted; keep first-entry shortcut note.
2. docker-compose.yml:56-57,66 / server.yml:50-51 - CONFIRMED
   SHARE_PASS lives in volume driver_opts: visible in `docker volume inspect`, `docker compose config`, docker metadata on the host (plain). JWT_KEY and DB connection string (with DB password) are plain env: visible in `docker inspect` to any docker-group/root user. Same exposure as env/appsettings on the server today; goal "server holds no secrets" is NOT met - they sit in .env on the server + docker metadata.
   Fix: Docker/Compose `secrets:` + `*_FILE` read (needs code), or mount a root-only cred file via `credentials=` in CIFS opts; at minimum chmod 600 .env, restrict docker group, document the residual exposure in docs/docker.md.
3. docker-compose.yml:56 / server.yml:50 - CONFIRMED
   Whole `\\host\ProgramCHR` share mounted (ro, uid 1654, 0444/0555) though app needs only 3 subtrees. ro is enforced by the kernel mount (good). RCE in API would expose every file on ProgramCHR (other departments) read-only.
   Fix: mount only `ProgramCHR/11. CHR Nexus` + `2. Store Only/...` image paths (3 volumes) or a dedicated share.

## LOW
4. backend/Dockerfile:15-19, compose - hardening gaps (CONFIRMED)
   Non-root OK (app / node). Missing: `read_only: true` rootfs + tmpfs /tmp, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`. API writes only /data (+ /tmp). Ports 5280 and 3200 published on 0.0.0.0; web needs only 3200 for users - 5280 exposes API without the Next proxy (security headers from next.config are skipped, direct brute-force path; XFF not trusted so no spoof). Keep only if scanners hit the API directly (UNSURE); else bind 127.0.0.1:5280 or drop. Plain HTTP on both (no TLS in this stack).
5. ImagePaths.Resolve + ImagesController.Part (Controllers/Images/ImagesController.cs:25, ImagePaths.cs:27-29) - CONFIRMED path, DB-write precondition
   `/api/images/part/{id}` has NO root allow-list: Resolve returns a rooted path as-is, or Combine(StockRoot, Norm("..\..\x")) with traversal. Only raster extensions are served (Send checks type) so impact = read any .png/.jpg/.gif/.webp/.bmp the container can see. Needs write access to Nexus.Parts.ImageFileName (admin / SQL). Pre-existing, but Linux makes '\'->'/' conversion newly active. ByName (file?name=) IS protected: GetFullPath + Storage.Prefix check; `..`, mixed separators, rooted paths, STOREPC:..\.. all normalise to outside the prefix -> 404 (traced). Linux '\' is converted by Norm before Combine so it cannot hide a '..'. Case: OrdinalIgnoreCase prefix on case-sensitive FS can only match more of the same root, harmless.
   Fix: apply the same allow-list check inside Part() before Readable.
6. backend/.dockerignore, frontend/.dockerignore - CONFIRMED
   `**/appsettings.*.Local.json`, `**/appsettings.Local.json`, `**/appsettings.Development.json`, `bin/obj`, `publish` excluded; only `CHR.Nexus.Api/` is COPYed (Tests project, sln, Dockerfile not copied) and final stage copies only /out -> no source/secrets in aspnet image. Gaps: `.env*` and `node_modules`/`.next` are root-anchored in dockerignore (no `**/`), a nested .env under CHR.Nexus.Api would be copied into build stage (not final, but `dotnet publish` copies Content files only if in csproj - UNSURE); no `.git` (not in these contexts, fine). Add `**/.env*`, `**/*.pem`, `**/*.pfx`, `**/appsettings.*.json` allow only the 2 tracked ones is overkill - just add `**/.env*`.
   Frontend: final stage copies only .next/standalone, .next/static, public (not `COPY . .`); build stage `COPY . .` is discarded. next.config.ts sets no productionBrowserSourceMaps / serverSourceMaps (defaults off) -> no .map in image. Standalone server.js embeds next.config values (API_URL=http://api:8080 only, no secrets). UNSURE: not verified by running a build / `find .next -name '*.map'`.
7. .gitignore / .env.example - CONFIRMED OK
   `.env` ignored (.gitignore:21), `dist/` ignored; .env.example only placeholders; tracked appsettings.json / Test.json contain placeholder key/password (checked by pattern, not printed). No Local.json in git log -- pattern check limited to those paths.

## Checked OK
- MapExternal/IsDirect/ImageFallbackOf (Storage.cs): GetFullPath before StartsWith, root + separator suffix, DirectExcelRoots empty in compose -> IsDirect false; upload name via GetFileName+Norm cannot escape. No traversal found.
- Jwt__CookieName=chr_token_docker overrides Test cookie (chr_token_test) - good; JWT key from env, not in image. Cors origins env-driven with credentials; only listed origins.

## Not reviewed
Image build/runtime (nothing executed), scripts/docker-*.ps1, docs/docker.md, Cloudflare/IIS config in front, nuget/npm dependency CVEs, upload endpoints (Chat/Signature), SQL injection elsewhere, Test environment appsettings behaviour (StorePC write disabled) beyond the flag at Program.cs:46.
