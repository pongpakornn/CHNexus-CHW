# Run on the TARGET (server) next to: chr-nexus-<tag>.tar.gz (carries api, web and nginx:1.31.11-alpine), docker-compose.server.yml,
# docker\nginx\default.conf (same relative path) and .env (with IMAGE_TAG=<tag>).
# Usage: .\docker-load-run.ps1 chr-nexus-<tag>.tar.gz
# Rollback to the previous version: set IMAGE_TAG in .env back to the old tag (old image stays loaded), then
#   docker compose -f docker-compose.server.yml up -d
param([Parameter(Mandatory)][string]$Archive)
$ErrorActionPreference = 'Stop'
$Archive = (Resolve-Path -LiteralPath $Archive).Path   # before Set-Location, so relative paths mean the caller's cwd
Set-Location $PSScriptRoot
if (-not (Test-Path .env)) { throw '.env missing (copy .env.example, fill it, set IMAGE_TAG)' }
if (-not (Test-Path docker/nginx/default.conf)) { throw 'docker\nginx\default.conf missing (copy it next to the compose file, same relative path)' }

# docker load reads gzip directly
docker load -i $Archive
if ($LASTEXITCODE) { throw 'docker load failed' }
docker compose -f docker-compose.server.yml up -d
if ($LASTEXITCODE) { throw 'compose up failed' }
docker compose -f docker-compose.server.yml ps

# up -d returns before the API is ready (~15 s): wait for /api/health through the proxy
$t0 = Get-Date
while (((Get-Date) - $t0).TotalSeconds -lt 90) {
    try { if ((Invoke-WebRequest http://localhost:3200/api/health -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { 'OK: API healthy after {0:N0} s' -f ((Get-Date) - $t0).TotalSeconds; exit 0 } } catch { }
    Start-Sleep 2
}
Write-Warning 'API not healthy after 90 s; last api log lines:'
docker compose -f docker-compose.server.yml logs --tail 40 api
exit 1
