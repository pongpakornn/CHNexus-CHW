# Build api + web images (+ pull nginx:1.31.11-alpine), tag with <git short sha>-<yyyyMMdd-HHmm>[-dirty], save api + web + nginx into ONE dist\chr-nexus-<tag>.tar.gz.
# Run from anywhere on the build machine (Docker Desktop running). Does not push or deploy anything.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$sha = (git rev-parse --short HEAD)
if ($LASTEXITCODE -or -not $sha) { throw 'git rev-parse failed' }
$tag = "$($sha.Trim())-$(Get-Date -Format 'yyyyMMdd-HHmm')"
$dirty = git status --porcelain
if ($LASTEXITCODE) { throw 'git status failed' }
if ($dirty) { $tag += '-dirty'; Write-Warning "Working tree has uncommitted changes; the image will not match commit $sha exactly (tag marked -dirty)." }

# edge proxy image (owner-approved nginx:1.31.11-alpine); saved into the same archive so the server needs no registry
docker pull nginx:1.31.11-alpine
if ($LASTEXITCODE) { throw 'nginx pull failed' }

docker build -t "chr-nexus-api:$tag" ./backend
if ($LASTEXITCODE) { throw 'api build failed' }
# web reaches the API by service name in compose network app, so API_URL is http://api:8080 for the Next rewrites
docker build -t "chr-nexus-web:$tag" --build-arg API_URL=http://api:8080 ./frontend
if ($LASTEXITCODE) { throw 'web build failed' }

New-Item -ItemType Directory -Force dist | Out-Null
$tar = Join-Path $root "dist\chr-nexus-$tag.tar"
docker save -o $tar "chr-nexus-api:$tag" "chr-nexus-web:$tag" nginx:1.31.11-alpine
if ($LASTEXITCODE) { throw 'docker save failed' }

# gzip with .NET (no external tool needed)
$gz = "$tar.gz"
$in = [IO.File]::OpenRead($tar); $out = [IO.File]::Create($gz)
$z = New-Object IO.Compression.GZipStream($out, [IO.Compression.CompressionLevel]::Optimal)
$in.CopyTo($z); $z.Dispose(); $out.Dispose(); $in.Dispose()
Remove-Item $tar

# ready-to-copy folder for the server: everything phase 2 needs in one place (archive is MOVED in, not copied)
$rel = Join-Path $root "dist\chr-nexus-$tag"
New-Item -ItemType Directory -Force (Join-Path $rel 'docker\nginx') | Out-Null
Move-Item $gz $rel
Copy-Item docker-compose.server.yml, .env.example, scripts\docker-load-run.ps1 $rel
Copy-Item docker\nginx\default.conf (Join-Path $rel 'docker\nginx')
@"
CHR-Nexus server deploy ($tag)
1. Copy this whole folder to the server (Docker running, Linux containers).
2. Copy .env.example to .env and fill it: IMAGE_TAG=$tag, CONNECTIONSTRINGS_MAIN, JWT_KEY (new, 32+ chars),
   CORS_ORIGIN_0 and CORS_ORIGIN_1 (BOTH required: the URLs users type, e.g. http://<server-ip>:3200 and http://<server-name>:3200), STOREPC_DATABASE.
3. Run the DB scripts (database\) on the server DB first or together with the deploy; a missing one shows as a Thai 400 message naming the script.
4. PowerShell: .\docker-load-run.ps1 chr-nexus-$tag.tar.gz   (waits until /api/health is OK)
5. Firewall (PowerShell admin): New-NetFirewallRule -DisplayName "CHR-Nexus 3200" -Direction Inbound -Protocol TCP -LocalPort 3200 -Action Allow -Profile Domain,Private
Rollback: set IMAGE_TAG in .env to the old tag, then docker compose -f docker-compose.server.yml up -d
Full guide: docs\docker.md section 9.
"@ | Set-Content (Join-Path $rel 'README-DEPLOY.txt') -Encoding utf8

$gzOut = Join-Path $rel (Split-Path $gz -Leaf)
'{0}  {1:N1} MB' -f $gzOut, ((Get-Item $gzOut).Length / 1MB)
"IMAGE_TAG=$tag   <- put this in .env on the target"
"Copy this folder to the server: $rel"
