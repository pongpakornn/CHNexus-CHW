# OEE live feed (FiSMaC :7008) - one-time setup of the server API config. Run on Nont's PC (has the dotnet user-secrets):
#   powershell -ExecutionPolicy Bypass -File scripts\oee-feed-config.ps1 -Cfg <path to appsettings.Production.json>
# Copies Oee:FeedHello from this PC's user-secrets into appsettings.Production.json on the server (value never printed),
# keeps every other setting, writes a .bak first. Then run deploy-pm2.cmd on the server (API restart picks it up).
param([Parameter(Mandatory = $true)][string]$Cfg)   # full path of the server's appsettings.Production.json
$ErrorActionPreference = "Stop"
$api = Join-Path $PSScriptRoot "..\backend\CHR.Nexus.Api"
$line = (& dotnet user-secrets list --project $api) | Where-Object { $_ -like "Oee:FeedHello = *" } | Select-Object -First 1
if (-not $line) { Write-Host "Oee:FeedHello not found in this PC user-secrets" -ForegroundColor Red; exit 1 }
$hello = $line.Substring("Oee:FeedHello = ".Length).Trim()
if (-not (Test-Path $Cfg)) { Write-Host "Config not found: $Cfg" -ForegroundColor Red; exit 1 }
Copy-Item $Cfg "$Cfg.bak" -Force
$json = [IO.File]::ReadAllText($Cfg, [Text.Encoding]::UTF8) | ConvertFrom-Json
if (-not $json.PSObject.Properties["Oee"]) { $json | Add-Member -NotePropertyName Oee -NotePropertyValue ([pscustomobject]@{}) }
$json.Oee | Add-Member -NotePropertyName FeedHello -NotePropertyValue $hello -Force
[IO.File]::WriteAllText($Cfg, ($json | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding $false))
Write-Host "OK: Oee:FeedHello added to appsettings.Production.json (backup .bak). Now run deploy-pm2.cmd on the server" -ForegroundColor Green
