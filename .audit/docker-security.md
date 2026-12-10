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

## Trusted proxy review 2026-12-10
Scope: uncommitted diff of backend/ (Security.cs ClientIp.InitTrusted/IsTrustedProxy, AuthController.cs:85, Program.cs:58,121), docker-compose.yml, docker-compose.server.yml, ProxyTrustTests.cs. Next 16.4.6 proxy code read in frontend/node_modules (source trace, nothing executed).

### HIGH (pre-existing on pm2, now also docker) - X-Forwarded-For is fully client-controlled; Next does NOT add or append it
- Trace: next.config.ts rewrites /api -> external API_URL. router-server.js:470 -> router-utils/proxy-request.js:30-40 builds httpxy ProxyServer WITHOUT `xfwd`, only sets x-forwarded-host = client Host. httpxy only adds x-forwarded-* when xfwd is on. The `??=` XFF/Proto fill in base-server.js:601-604 runs only for pages rendered by Next, not for external rewrites. No proxy.ts/middleware in frontend.
- Result A (spoof): browser/curl sends `X-Forwarded-For: 1.2.3.4` to :3200 -> passed verbatim -> API sees trusted peer (172.30.0.10 / loopback) -> ClientIp.Of (Security.cs:50-59) returns 1.2.3.4. Random value per request = per-IP LoginGuard limit (MaxPerIp 20, Security.cs:152) and RequestLimit (Security.cs:126) bypassed -> password spraying (4 tries x every UserID) unthrottled; per-user lock (5) still holds. Fake IP lands in login/audit/BugLog. Aim: send victim's IP 20x with bad passwords -> victim machine per-IP locked 15 min.
- Result B (goal not met): normal browsers send no XFF -> API gets no XFF -> ClientIp.Of falls back to peer = 172.30.0.10 (docker) / 127.0.0.1 (pm2) for ALL users -> the shared-bucket lockout the change was meant to fix still happens. Unless something in front (IIS ARR / Cloudflare tunnel) adds XFF - UNSURE, front of .56 not reviewed.
- LastForwarded does NOT help: Next forwards the header unchanged (no append), so last entry is as client-controlled as first.
- Same on pm2 (loopback trusted, identical Of logic) -> not a regression of this diff, but the diff's stated purpose depends on it.
- Fix (one of): put a real reverse proxy in front of Next that OVERWRITES XFF with the socket address (nginx `proxy_set_header X-Forwarded-For $remote_addr;`, Caddy default, IIS ARR with XFF reset) and keep first-entry; or without such a proxy, stop trusting XFF (accept shared bucket) - trusting it as-is is worse than not trusting it. If IIS/Cloudflare already fronts prod, confirm it strips client XFF, then use LastForwarded-of-that-proxy logic.

### LOW - X-Forwarded-Proto also client-controlled (AuthController.cs:85)
Same trace (httpxy no xfwd). Client on plain http sends `X-Forwarded-Proto: https` -> own cookie gets Secure -> only breaks its own login. Cannot downgrade another user's cookie. Behind an HTTPS front that sets Proto it works as intended. Fix: none needed beyond the front-proxy fix above.

### INFO - X-Forwarded-Host (Security.cs:119) = client Host header (proxy-request.js:39 overwrites). Cross-site browser cannot forge Host, check is log-only. OK.

### LOW - docker-compose.yml:59-62 / server.yml:57-61 - static IP not reserved from dynamic pool
No `ip_range` in ipam; Docker dynamic allocation does not skip addresses claimed by ipv4_address. With only 2 containers api gets .2, so .10 is web's in practice; if .10 were taken, web fails to start (fail-safe: no other party gains trust). Fix: add `ip_range: 172.30.0.128/25` (or similar) so dynamic IPs never hit WEB_IP.

### Checked OK
- Port-forward 127.0.0.1:5280: Linux Engine (docker-proxy or DNAT+MASQUERADE for localhost) and Docker Desktop both deliver from the bridge gateway (172.30.0.1) or similar, never 172.30.0.10 -> untrusted, XFF ignored. UNSURE: not observed at runtime; verify once with a temporary log of RemoteIpAddress.
- Other containers: only api+web on `app` (project-scoped network). Full TCP from a spoofed 172.30.0.10 needs ARP spoofing (NET_RAW) on that bridge; api has cap_drop ALL; adding a container needs docker access (= root). OK.
- WEB_IP drives both ipv4_address and the trust entry -> always consistent; empty WEB_IP -> default via `:-`; CIDR/out-of-subnet value -> compose refuses to start. OK.
- Parsing (Security.cs:17-35, net10 System.Net.IPNetwork): invalid -> skipped + warning, /0 refused, host-bits-set CIDR rejected by TryParse (fail closed), IPv4-mapped peer normalised, IPv6 CIDR vs IPv4 peer = no match (narrows). Null section/entries handled, no throw path. No config = loopback only = identical to before.
- Nit: /1 accepted (0.0.0.0/1 + 128.0.0.0/1 = everyone) - operator-only, optional: refuse prefix < 8 (v4) / < 32 (v6). Scalar `Proxy__TrustedNetworks` (no __0) binds to null silently - fail closed, maybe warn.
- Thread-safety: _trusted set once before app.Run, array reference swap atomic, readers take one snapshot per foreach. Tests reset static state in their own collection; SecurityTests do not depend on it. OK.

Not reviewed: IIS/Cloudflare in front of .56 (decides whether Result B holds), runtime behaviour (nothing run), docs/docker.md wording, scripts/docker-build-save.ps1, frontend Dockerfile/tsconfig changes, test-instance SQL.

## nginx front proxy review 2026-12-10
Scope: uncommitted docker/nginx/default.conf, `proxy` service in docker-compose.yml / docker-compose.server.yml, scripts/docker-build-save.ps1:14-26, Security.cs:15-60/116-119, AuthController.cs:85, Next 16.4.6 + its compiled httpxy (source read only; nothing run, the parent's live echo test not repeated).

### Verdict: HIGH (client-chosen XFF) CLOSED for the Docker path through :3200. Remaining items below are MEDIUM/LOW.
- Chain trace: nginx default.conf:20 `X-Forwarded-For $remote_addr` (overwrite; nginx replaces any client header of the same name), :23 X-Real-IP emptied -> Next rewrite proxy-request.js:30-40 (httpxy ProxyServer, no `xfwd`, sets only x-forwarded-host) passes nginx's XFF unchanged -> API peer = 172.30.0.10 (trusted) -> Security.cs:56-57 first entry = real socket addr seen by nginx. No other client-IP header read by the API (grep X-Real-IP/CF-Connecting/Forwarded: none; ClientContextMiddleware.cs:17 uses socket IP only).
- WebSocket/upgrade path: Next calls `proxy.ws(req,res,{},upgradeHead)` (proxy-request.js:104) = ProxyServer pass list whose XFF pass starts `if(!r.xfwd)return` (compiled/httpxy/index.js, ws passes) -> no append. The `xfwd!==false` append is in the standalone `proxyUpgrade` export, which Next never calls (only its definition in httpxy; no reference under next/dist/server). Even if it appended, nginx already overwrote the first entry. OK.
- base-server.js:604 `x-forwarded-for ??= socket` runs only for Next-rendered pages, not the /api external rewrite; and `??=` keeps nginx's value anyway. OK.
- IPv6 [::]:3200: nginx `listen 8080;` (default.conf:9) is IPv4 only (entrypoint 10-listen-on-ipv6 skips a modified/ro conf - UNSURE, from image knowledge). Docker forwards v6 clients via docker-proxy to container IPv4 -> nginx sees the gateway -> all v6 clients share one bucket; no spoof path. INFO.
- api 127.0.0.1:5280: arrives from gateway (not .10) -> untrusted, XFF ignored (see previous section, UNSURE at runtime). Other containers on `app`: api, web, proxy; proxy gets a dynamic IP (.3 in practice), not trusted, and never calls api directly. OK.
- X-Forwarded-Proto: nginx `$scheme` (default.conf:21) = always `http` now -> client can no longer set Secure on its own cookie (previous LOW closed). Note: if TLS is later terminated IN FRONT of nginx (Cloudflare/IIS), this overwrite makes Secure never set -> then use `$http_x_forwarded_proto` only from that front. INFO.

### MEDIUM (Linux Engine target only) - host/LAN can reach web 172.30.0.10:3000 directly, bypassing nginx
- Input -> impact: on Linux the bridge 172.30.0.0/24 is routable from the host itself (and, on Docker Engine < 28 with ip_forward, from LAN hosts that add a route via the server - UNSURE, Docker 28 added a raw-table drop for unpublished ports). `curl -H 'X-Forwarded-For: 1.2.3.4' http://172.30.0.10:3000/api/auth/login` -> Next passes header -> API peer = trusted web IP -> spoofed IP -> LoginGuard per-IP bypass / victim lockout, same as the original HIGH. Docker Desktop (Windows/Mac): bridge lives inside the VM, not reachable from host or LAN -> CLOSED there (matches parent's "host cannot reach web:3000").
- Fix (one line): nginx `location /api/ { proxy_pass http://api:8080; }` and set `Proxy__TrustedNetworks__0` to a fixed nginx IP instead of web -> Next leaves the trust chain entirely (no server-side API calls in frontend/src: grep API_URL only in next.config.ts:5,61).

### LOW - Origin check false positives: X-Forwarded-Host loses the port
nginx sets X-Forwarded-Host `$http_host` (default.conf:22) but Next overwrites it with the incoming Host (proxy-request.js:39; httpxy setupOutgoing applies options.headers last), and nginx sends Host `$host` (default.conf:19, no port). So API gets `X-Forwarded-Host: 192.168.x.y`, Origin `http://192.168.x.y:3200` -> OriginOk (Security.cs:70-75) matches only via Cors:Origins. Log-only today (Security.cs:120), but blocks the move to 403. Fix: `proxy_set_header Host $http_host;` (or the direct /api route above, which keeps nginx's X-Forwarded-Host).

### LOW - unpinned `nginx:alpine` (both composes, docker-build-save.ps1:15,26)
Mutable tag tracks mainline; each build may pull a new major or a tampered upstream push, untested with this conf. Mitigated: the pulled image is saved into the release tar, so the target runs exactly what was built. Fix: `nginx:1.<x>-alpine@sha256:<digest>` in both composes and the script.

### LOW - static IP .10 not reserved (unchanged from previous section)
Third container (proxy) still takes a low dynamic IP; fail-safe if .10 is taken. Fix still `ip_range` in ipam.

### Checked OK / INFO
- Caps: cap_drop ALL + CHOWN/SETUID/SETGID (master chowns temp dirs, workers drop to `nginx`); port 8080 needs no NET_BIND_SERVICE; no-new-privileges set; conf mounted `:ro`; server_tokens off (default.conf:4, conf.d is http context). Optional: `read_only: true` + tmpfs for /var/cache/nginx, /run, /tmp, or nginxinc/nginx-unprivileged to drop all caps.
- Body/timeouts: client_max_body_size 64m vs largest RequestSizeLimit 60 MB OK; default client_header/body timeouts 60s bound slowloris. `proxy_request_buffering off` lets a slow uploader hold a Next->API connection (bounded by 60s per read) - acceptable trade-off vs disk spooling.
- Smuggling: nginx re-frames the body, no upstream keepalive (no `upstream { keepalive }`; Connection `close` for non-upgrade via map at :6) -> one request per upstream connection, desync impact minimal. Upgrade allowed on any path -> /api upgrade reaches API, which has no WS endpoint -> harmless.
- Underscore header variants (X_Forwarded_For) dropped by nginx default (underscores_in_headers off); RFC 7239 `Forwarded` passes but the API never reads it.

### Docker Desktop NAT (dev PC 192.168.5.94)
- Docker Desktop forwards published ports through its userspace port forwarder (vpnkit / com.docker.backend), so source IPs are not preserved: nginx `$remote_addr` = one internal/gateway IP for every LAN client -> one per-IP LoginGuard/RequestLimit bucket for everyone (one attacker locks all for 15 min). From Docker Desktop networking knowledge, not verified here - UNSURE; WSL2 mirrored mode not evaluated.
- Linux Docker Engine: external IPv4 to a published port is DNAT'd by iptables, source preserved (docker-proxy only for localhost/hairpin and v6->v4) -> real client IPs reach nginx. Knowledge, UNSURE until checked with one log line of $remote_addr on the target.
- NOT only a test limitation if the Docker target is Windows: .56 is a Windows host (pm2, IIS, UNC paths - inferred from repo, not verified). If the release runs on .56 under Docker Desktop, production gets the same shared bucket. Decide target OS before calling this closed.

### pm2 production on .56 - original HIGH still OPEN (not reviewed)
Same code: API trusts loopback (Security.cs:42) and Next forwards client XFF unchanged -> spoof/lockout as described in the previous section, unless whatever fronts .56 overwrites XFF and nothing reaches Next :3000 directly. Evidence needed: IIS site web.config + applicationHost.config ARR/URL Rewrite (proxy `preserveHostHeader`, serverVariables HTTP_X_FORWARDED_FOR set vs appended), cloudflared config (ingress target, whether it appends XFF / Cf-Connecting-IP), Windows Firewall rule for :3000 (LAN-reachable?), and `pm2 describe` env (HOSTNAME/port binding). If the front appends, switch Of to the entry added by that front (LastForwarded) - first entry stays client-controlled.

Not reviewed: runtime behaviour (nothing run), .56 IIS/Cloudflare/pm2 config, nginx image entrypoint scripts' actual contents, frontend Dockerfile, docs/docker.md wording.
