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

'{0}  {1:N1} MB' -f $gz, ((Get-Item $gz).Length / 1MB)
"IMAGE_TAG=$tag   <- put this in .env on the target"
"Copy to the server: $gz, docker-compose.server.yml, docker\nginx\default.conf (same relative path), .env, scripts\docker-load-run.ps1"
