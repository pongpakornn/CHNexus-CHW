<#
  Builds the offline Windows package of CHR-Nexus for CHW (no source, no pdb, no maps).
  Output:  dist\chw-package\CHR-Nexus-CHW-<sha>-<yyyyMMdd>\  + .zip + .zip.sha256   (full: first install, repair)
           dist\chw-package\CHW-UPDATE-<sha>-<yyyyMMdd>\     + .zip + .zip.sha256   (small: only with -UpdateFrom)
  Keep the .zip and .zip.sha256 of every full package that was delivered: small packages are made from them.

  Usage:   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-chw-package.ps1 [switches]
    (no switch)    build the payload, then assemble the package
    -PayloadOnly   build dist\chw-build\payload only
    -AssembleOnly  package the existing payload with installer\chw and the database files
    -SkipNpmCi     reuse frontend\node_modules
    -SkipApi       keep the API already in the payload, rebuild the rest
    -ToolsDir      folder with the pinned third-party tools (default: <repo>\tools)
    -AllowDirty    build although tracked files are modified; VERSION and the package name then say <sha>-dirty
    -UpdateFrom <sha>  also make the small update package for a server that has version <sha>. It works from that
                   version and from every clean full package built after it and before the target.
    -UpdateOnly    no build: only make the small package from existing full packages (needs -UpdateFrom)
    -To <sha>      with -UpdateOnly: the target version (default: the newest clean full package)
    -PackageDir    folder with the full packages (default: dist\chw-package)
    -OutDir        folder for the small package (default: PackageDir)

  Payload build needs (build PC only): .NET SDK 10, Node + npm, and in ToolsDir:
    caddy\bin\caddy.exe (+LICENSE), node\dl\node.zip (Node 22 win-x64), winsw\WinSW-x64.exe (+LICENSE.txt)
  Native commands are called plain (no 2>&1) so PowerShell 5.1 does not turn stderr into errors; exit codes are checked.
  Keep this file ASCII: PowerShell 5.1 reads a file without BOM as ANSI.
#>
param([switch]$SkipNpmCi, [switch]$PayloadOnly, [switch]$AssembleOnly, [switch]$SkipApi, [string]$ToolsDir, [switch]$AllowDirty,
  [string]$UpdateFrom, [switch]$UpdateOnly, [string]$To, [string]$PackageDir, [string]$OutDir)
$ErrorActionPreference = 'Stop'
$sw = [Diagnostics.Stopwatch]::StartNew()
$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root 'dist\chw-build'
$payload = Join-Path $build 'payload'
$utf8 = New-Object Text.UTF8Encoding $false
if ($PayloadOnly -and $AssembleOnly) { throw 'use only one of -PayloadOnly / -AssembleOnly' }
if (-not $ToolsDir) { $ToolsDir = Join-Path $root 'tools' }
if ($UpdateOnly -and -not $UpdateFrom) { throw '-UpdateOnly needs -UpdateFrom <sha on the server>' }
if ($UpdateOnly -and ($PayloadOnly -or $AssembleOnly)) { throw '-UpdateOnly builds nothing: do not combine it with -PayloadOnly / -AssembleOnly' }
if ($PayloadOnly -and $UpdateFrom) { throw '-UpdateFrom needs a package: do not combine it with -PayloadOnly' }
if ($To -and -not $UpdateOnly) { throw '-To is only used with -UpdateOnly' }
if (-not $PackageDir) { $PackageDir = Join-Path $root 'dist\chw-package' }
if (-not $OutDir) { $OutDir = $PackageDir }
# .NET calls below do not follow the PowerShell location
$PackageDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($PackageDir)
$OutDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutDir)
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

function Assert-Exit([string]$what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE)" } }
function Need([string]$p) { if (-not (Test-Path $p)) { throw "missing: $p" } }
function Reset-Dir([string]$p) {
  if (Test-Path $p) { Remove-Item $p -Recurse -Force }
  New-Item -ItemType Directory -Force $p | Out-Null
}
function Get-SizeMB([string]$p) { (Get-ChildItem $p -Recurse -File -Force | Measure-Object Length -Sum).Sum / 1MB }

# VERSION is "<HEAD sha> <date>": with modified files a build would look like the one that is installed already.
# Read once, before the build. Untracked files do not count.
$modified = @()
if (-not $UpdateOnly) { $modified = @(git -C $root status --porcelain --untracked-files=no); Assert-Exit 'git status' }
if ($modified.Count -and -not $AllowDirty) { throw "tracked files are modified, commit them first or use -AllowDirty:`r`n  $($modified -join "`r`n  ")" }
$dirtyMark = ''; if ($modified.Count) { $dirtyMark = '-dirty' }

# ---- Leak gate --------------------------------------------------------------------------------
# File-name rules apply to the whole tree. -Content also scans file bytes (our build output).
function Test-LeakGate([string]$dir, [switch]$Content) {
  $bad = New-Object Collections.Generic.List[string]
  $all = Get-ChildItem $dir -Recurse -Force
  $connRx = [regex]'(?is)(Server|Data Source)\s*=\s*[^;<\s][^;"]*;[^"]{0,200}?(Database|Initial Catalog|User ID|Password|Pwd)\s*='
  $textExt = '.json', '.js', '.mjs', '.cjs', '.txt', '.config', '.xml', '.html', '.css', '.md', '.yml', '.yaml', '.env'
  $latin = [Text.Encoding]::GetEncoding(28591)
  $marker = 'CHR-Nexus-Test'
  $marker16 = $latin.GetString([Text.Encoding]::Unicode.GetBytes($marker))
  foreach ($f in $all) {
    $rel = $f.FullName.Substring($dir.Length + 1)
    if ($f.PSIsContainer) {
      if ($f.Name -eq '.git' -or ($f.Name -eq 'src' -and $rel -notlike '*node_modules*')) { $bad.Add("dir: $rel") }
      continue
    }
    if ($f.Name -match '\.(cs|tsx|ts|map|pdb)$' -or $f.Name -match '^appsettings\..*\.json$' -or $f.Name -eq 'secrets.json' -or $f.Name -like '.env*') { $bad.Add("file: $rel") }
    if ($f.Name -eq 'gen_schema.js') { $bad.Add("schema generator: $rel") }
    if ($f.Name -eq 'appsettings.json' -and $rel -notlike '*node_modules*') {
      $t = [IO.File]::ReadAllText($f.FullName)
      # \\\\ in the regex = two backslashes = how a UNC prefix looks inside JSON
      if ($t -match '192\.168\.' -or $t -match '\\\\\\\\') { $bad.Add("internal IP / UNC path: $rel") }
    }
    if (-not $Content -or $f.Length -ge 150MB) { continue }
    $isDll = $f.Name -eq 'CHR.Nexus.Api.dll'
    $isText = $isDll -or $textExt -contains $f.Extension.ToLower() -or $f.Name -eq 'Caddyfile'
    $b = [IO.File]::ReadAllBytes($f.FullName); $s = $latin.GetString($b)
    if ($s.Contains($marker) -or $s.Contains($marker16)) { $bad.Add("string ${marker}: $rel") }
    if ($isText -and ($connRx.IsMatch($s) -or ($isDll -and $connRx.IsMatch([Text.Encoding]::Unicode.GetString($b))))) { $bad.Add("connection-string text: $rel") }
  }
  if ($bad.Count) {
    $bad | Select-Object -First 200 | ForEach-Object { Write-Host "LEAK $_" -ForegroundColor Red }
    throw "leak gate failed: $($bad.Count) hit(s) in $dir"
  }
  Write-Host "leak gate: PASS ($dir)"
}

# Nothing of the source company may ship: server addresses, share paths, and (in our own program) its name.
function Test-SourceLeak([string]$dir) {
  # harmless: the documented example address, loopback, and the generic share name in a comment of check.ps1
  $harmless = '192.168.1.20', '127.0.0.1', '\\server\share'
  # UNC: \\host\share as raw text, or \\\\host\\share as written in JSON / JavaScript strings
  $addrRx = [regex]'(?<![\d.])192\.168\.\d{1,3}\.\d{1,3}(?!\d)|(?<!\\)(\\{4}[A-Za-z0-9][\w.-]+\\{2}[\w$]+|\\{2}[A-Za-z0-9][\w.-]+\\[\w$]+)|(?i:ProgramCHR)'
  $credit = 'BY CH. RADIATORS CO., LTD.'   # the one place the web app may name the source company
  # other private ranges. Versions look the same: hosts ending .0 and *.deps.json (package metadata) are not addresses
  $privRx = [regex]'(?<![\d.])(10(\.(25[0-5]|2[0-4]\d|1?\d?\d)){2}|172\.(1[6-9]|2\d|3[01])\.(25[0-5]|2[0-4]\d|1?\d?\d))\.(25[0-4]|2[0-4]\d|1\d\d|[1-9]\d?)(?!\.?\d)'
  $textExt = '.json', '.js', '.mjs', '.cjs', '.txt', '.config', '.xml', '.html', '.css', '.md', '.yml', '.yaml', '.env', '.ps1', '.cmd', '.sql', '.rsc', '.body', '.meta', '.svg', '.webmanifest'
  $latin = [Text.Encoding]::GetEncoding(28591)
  $base = (Get-Item -LiteralPath $dir).FullName.TrimEnd('\')
  $bad = New-Object Collections.Generic.List[string]
  foreach ($f in Get-ChildItem -LiteralPath $base -Recurse -File -Force) {
    $rel = $f.FullName.Substring($base.Length + 1)
    $isDll = $f.Name -like 'CHR.Nexus*.dll'
    if (-not ($isDll -or $textExt -contains $f.Extension.ToLower() -or $f.Extension -eq '')) { continue }
    if ($f.Length -ge 150MB) { continue }
    $b = [IO.File]::ReadAllBytes($f.FullName)
    $texts = @($latin.GetString($b))
    # .NET keeps string literals as UTF-16: read the dll from both byte offsets
    if ($isDll) { $texts += [Text.Encoding]::Unicode.GetString($b); $texts += [Text.Encoding]::Unicode.GetString($b, 1, $b.Length - 1) }
    $hit = $null
    foreach ($s in $texts) {
      foreach ($m in $addrRx.Matches($s)) { if ($harmless -notcontains $m.Value) { $hit = $m.Value; break } }
      if (-not $hit -and $f.Name -notlike '*.deps.json') { $m = $privRx.Match($s); if ($m.Success) { $hit = $m.Value } }
      if ($hit) { break }
    }
    if ($hit) { $bad.Add("source address: $rel : $hit") }
    # company name: our dll, its settings and the web app; licence texts and the model-line files are not ours
    $isWeb = $rel -match '(^|\\)web\\'
    $isApiCfg = $rel -match '(^|\\)api\\appsettings[^\\]*\.json$'
    if (-not ($isDll -or $isWeb -or $isApiCfg)) { continue }
    if ($f.Name -match '^(LICEN[CS]E|NOTICE|COPYING|THIRD[-_]PARTY)' -or $rel -match '(^|\\)(notices|public\\model-line)\\') { continue }
    foreach ($s in $texts) {
      if ($isWeb -and -not $isDll) { $s = $s.Replace($credit, '') }
      if ($s.IndexOf('RADIATORS', [StringComparison]::OrdinalIgnoreCase) -ge 0) { $bad.Add("source company name: $rel"); break }
    }
  }
  if ($bad.Count) {
    $bad | Select-Object -First 200 | ForEach-Object { Write-Host "LEAK $_" -ForegroundColor Red }
    throw "source company gate failed: $($bad.Count) hit(s) in $dir"
  }
  Write-Host "source company gate: PASS ($dir)"
}

# Nothing that identifies the build PC may ship: its name, IPv4 addresses, user, profile folder, repo path.
function Test-BuildPcLeak([string]$dir) {
  $repo = Split-Path -Parent (git -C $root rev-parse --path-format=absolute --git-common-dir); Assert-Exit 'git rev-parse'
  $parts = New-Object Collections.Generic.List[string]
  foreach ($n in @($env:COMPUTERNAME, $env:USERNAME, (Split-Path -Leaf $env:USERPROFILE)) | Select-Object -Unique) {
    $parts.Add('(?<![A-Za-z0-9])' + [regex]::Escape($n) + '(?![A-Za-z0-9])')
  }
  Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } |
    ForEach-Object { $parts.Add('(?<![\d.])' + [regex]::Escape($_.IPAddress) + '(?![\d.])') }
  foreach ($p in @($root, $repo)) {
    # any separator: \  \\ (JSON)  /
    $parts.Add((($p -split '[\\/]+' | Where-Object { $_ } | ForEach-Object { [regex]::Escape($_) }) -join '[\\/]+'))
  }
  $rx = New-Object regex (($parts -join '|'), [Text.RegularExpressions.RegexOptions]'IgnoreCase, Compiled')
  $binary = '.exe', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.webp', '.woff', '.woff2', '.ttf', '.node', '.wasm', '.gz', '.glb', '.xlsx'
  $latin = [Text.Encoding]::GetEncoding(28591)
  $bad = New-Object Collections.Generic.List[string]
  foreach ($f in Get-ChildItem $dir -Recurse -File -Force) {
    $rel = $f.FullName.Substring($dir.Length + 1)
    $isDll = $f.Name -eq 'CHR.Nexus.Api.dll'
    if ($binary -contains $f.Extension.ToLower() -or ($f.Extension -eq '.dll' -and -not $isDll)) { continue }
    $b = [IO.File]::ReadAllBytes($f.FullName)
    $texts = @($latin.GetString($b))
    if ($isDll) { $texts += [Text.Encoding]::Unicode.GetString($b); $texts += [Text.Encoding]::Unicode.GetString($b, 1, $b.Length - 1) }
    foreach ($s in $texts) { $m = $rx.Match($s); if ($m.Success) { $bad.Add("$rel : $($m.Value)"); break } }
  }
  if ($bad.Count) {
    $bad | Select-Object -First 200 | ForEach-Object { Write-Host "LEAK $_" -ForegroundColor Red }
    throw "build PC identity found: $($bad.Count) hit(s) in $dir"
  }
  Write-Host "build PC identity gate: PASS ($dir)"
}

# cmd.exe needs CRLF; PowerShell 5.1 reads a .ps1 without BOM as ANSI, which breaks Thai text
function Test-ScriptEncoding([string]$dir) {
  foreach ($f in Get-ChildItem $dir -File -Filter '*.cmd') {
    if ([IO.File]::ReadAllText($f.FullName) -match '(?<!\r)\n') { throw "LF-only line endings: $($f.Name)" }
  }
  foreach ($f in Get-ChildItem "$dir\scripts" -Recurse -File -Filter '*.ps1') {
    $b = [IO.File]::ReadAllBytes($f.FullName)
    $bom = $b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF
    if (-not $bom -and [Text.Encoding]::UTF8.GetString($b) -match '[\u0E00-\u0E7F]') { throw "Thai text without UTF-8 BOM: $($f.Name)" }
  }
}

# ---- Payload ----------------------------------------------------------------------------------
function Build-Payload {
  $caddyExe = Join-Path $ToolsDir 'caddy\bin\caddy.exe'; $caddyLic = Join-Path $ToolsDir 'caddy\bin\LICENSE'
  $nodeZip = Join-Path $ToolsDir 'node\dl\node.zip'
  $winsw = Join-Path $ToolsDir 'winsw\WinSW-x64.exe'; $winswLic = Join-Path $ToolsDir 'winsw\LICENSE.txt'
  foreach ($p in $caddyExe, $caddyLic, $nodeZip, $winsw, $winswLic) { Need $p }
  # Caddy 2.11.9, Node 22.24.0, WinSW 2.14.2: refuse a tool that is not the verified one
  $pins = @{
    $caddyExe = '2622e239c79df700b0eb92cbd950d1edee365e155a7859f358f0e55f002df591'
    $nodeZip  = '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
    $winsw    = '77bc980a0ad882ada588d7682ad4281fcdf4a540e6dd599e35d3a28d1f622448'
  }
  foreach ($k in $pins.Keys) { if ((Get-FileHash $k).Hash -ne $pins[$k]) { throw "hash mismatch: $k" } }

  $api = Join-Path $payload 'app\api'
  # dist\chw-build is shared (installer tests work there too): delete only what this script made
  $old = @("$build\node-x")
  if ($SkipApi) {
    Need "$api\CHR.Nexus.Api.exe"
    $old += @(Get-ChildItem $payload -Force | Where-Object { $_.Name -ne 'app' }).FullName
    $old += @(Get-ChildItem "$payload\app" -Force | Where-Object { $_.Name -ne 'api' }).FullName
  } else { $old += $payload }
  foreach ($d in $old) { if ($d -and (Test-Path -LiteralPath $d)) { Remove-Item -LiteralPath $d -Recurse -Force } }
  New-Item -ItemType Directory -Force "$payload\app", "$payload\services", "$payload\notices" | Out-Null

  # keep the build inside 4 cores / 1.5 GB per Node heap (child processes inherit both)
  if ([Environment]::ProcessorCount -gt 4) { (Get-Process -Id $PID).ProcessorAffinity = [IntPtr]0x0F }
  $env:NODE_OPTIONS = '--max-old-space-size=1536'
  $env:CIRCLE_NODE_TOTAL = '4'   # Next.js takes its worker count from this instead of the CPU count

  if (-not $SkipApi) {
  Write-Host '== API publish'
  dotnet publish "$root\backend\CHR.Nexus.Api" -c Release -r win-x64 --self-contained -m:4 -nodeReuse:false -p:UseSharedCompilation=false -p:DebugType=none -p:DebugSymbols=false -o $api
  Assert-Exit 'dotnet publish'
  Get-ChildItem $api -Recurse -File | Where-Object {
    $_.Name -match '^appsettings\..+\.json$' -or $_.Extension -eq '.pdb' -or $_.Name -eq 'secrets.json'
  } | ForEach-Object { Remove-Item $_.FullName -Force }
  }

  # shipped appsettings.json carries no folder paths, whatever the source file holds (source file is not touched).
  # Empty = folders below Storage:Root.
  $cfgFile = Join-Path $api 'appsettings.json'
  $cfg = [IO.File]::ReadAllText($cfgFile, [Text.Encoding]::UTF8) | ConvertFrom-Json
  $st = $cfg.Storage
  foreach ($n in 'ImagesRoot', 'ChatFiles', 'ChatImages', 'Signatures') { $st | Add-Member -NotePropertyName $n -NotePropertyValue '' -Force }
  foreach ($n in 'Stock', 'Legacy', 'StorePc') { $st.ImageFallback | Add-Member -NotePropertyName $n -NotePropertyValue '' -Force }
  # PowerShell 5.1 writes < > & ' as \u00xx: turn them back so the placeholders stay readable (and pass the leak gate)
  $json = [regex]::Replace(($cfg | ConvertTo-Json -Depth 10), '\\u00(3c|3e|26|27)', { param($m) [string][char][Convert]::ToInt32($m.Groups[1].Value, 16) })
  [IO.File]::WriteAllText($cfgFile, $json, $utf8)

  Write-Host '== Web build'
  Push-Location "$root\frontend"
  try {
    if (-not $SkipNpmCi) { npm ci; Assert-Exit 'npm ci' }
    $env:NEXT_OUTPUT = 'standalone'; $env:API_URL = 'http://127.0.0.1:5080'; $env:NEXT_TELEMETRY_DISABLED = '1'
    npm run build; Assert-Exit 'npm run build'
  } finally { Pop-Location; Remove-Item Env:NEXT_OUTPUT, Env:API_URL, Env:NODE_OPTIONS, Env:CIRCLE_NODE_TOTAL -ErrorAction SilentlyContinue }
  $web = Join-Path $payload 'app\web'
  Need "$root\frontend\.next\standalone\server.js"
  Copy-Item "$root\frontend\.next\standalone" $web -Recurse
  New-Item -ItemType Directory -Force "$web\.next" | Out-Null
  Copy-Item "$root\frontend\.next\static" "$web\.next\static" -Recurse
  if (Test-Path "$root\frontend\public") { Copy-Item "$root\frontend\public" "$web\public" -Recurse }
  # server-side source maps are not needed at runtime and embed sources; .env* must never ship
  Get-ChildItem $web -Recurse -File -Force | Where-Object { $_.Name -match '\.(map|ts)$' -or $_.Name -like '.env*' } | Remove-Item -Force
  Need "$web\server.js"
  # The service runs as LocalService and cannot write under Program Files. Next would save rendered pages to
  # .next\server\route-cache at run time: keep them in memory only (experimental.isrFlushToDisk=false).
  foreach ($f in "$web\server.js", "$web\.next\required-server-files.json") {
    $t = [IO.File]::ReadAllText($f)
    $rx = [regex]'("isrFlushToDisk":\s*)true'
    if (-not $rx.IsMatch($t)) { throw "isrFlushToDisk not found in $f - check the Next.js version" }
    [IO.File]::WriteAllText($f, $rx.Replace($t, '${1}false'), $utf8)
  }
  # Next writes the build folder into its config (outputFileTracingRoot, turbopack root): replace it with a neutral one
  $rootRx = [regex]::Escape($root.Replace('\', '\\'))
  foreach ($f in "$web\server.js", "$web\.next\required-server-files.json") {
    $t = [regex]::Replace([IO.File]::ReadAllText($f), $rootRx, 'C:\\CHR-Nexus-build', 'IgnoreCase')
    [IO.File]::WriteAllText($f, $t, $utf8)
  }

  Write-Host '== Bundle node / caddy / WinSW / notices'
  $nx = Join-Path $build 'node-x'
  Expand-Archive $nodeZip $nx -Force
  $nd = Get-ChildItem $nx -Directory | Select-Object -First 1
  New-Item -ItemType Directory -Force "$payload\app\node", "$payload\app\caddy" | Out-Null
  Copy-Item "$($nd.FullName)\node.exe" "$payload\app\node\node.exe"
  Copy-Item $caddyExe "$payload\app\caddy\caddy.exe"
  Copy-Item "$root\installer\Caddyfile" "$payload\app\caddy\Caddyfile"
  Copy-Item "$root\installer\winsw\*.xml" "$payload\services"
  Copy-Item $winsw "$payload\services\WinSW-x64.exe"

  # notices of the exact runtime packs that dotnet publish bundled
  $nug = Join-Path $env:USERPROFILE '.nuget\packages'
  $rc = Get-Content "$api\CHR.Nexus.Api.runtimeconfig.json" -Raw | ConvertFrom-Json
  foreach ($fw in $rc.runtimeOptions.includedFrameworks) {
    $pack = $fw.name.ToLower() + '.runtime.win-x64'
    $src = Join-Path $nug "$pack\$($fw.version)\THIRD-PARTY-NOTICES.TXT"
    Need $src
    $dst = if ($fw.name -eq 'Microsoft.AspNetCore.App') { 'AspNetCore' } else { 'DotNet-Runtime' }
    Copy-Item $src "$payload\notices\$dst-THIRD-PARTY-NOTICES.txt"
  }
  Need "$payload\notices\DotNet-Runtime-THIRD-PARTY-NOTICES.txt"; Need "$payload\notices\AspNetCore-THIRD-PARTY-NOTICES.txt"
  Copy-Item "$($nd.FullName)\LICENSE" "$payload\notices\Node-LICENSE.txt"
  Copy-Item $caddyLic "$payload\notices\Caddy-LICENSE.txt"
  Copy-Item $winswLic "$payload\notices\WinSW-LICENSE.txt"
  Copy-Item "$root\installer\THIRD-PARTY-NOTICES.txt" "$payload\notices\THIRD-PARTY-NOTICES.txt"
  Copy-Item "$root\frontend\THIRD_PARTY_NOTICES.md" "$payload\notices\Frontend-THIRD_PARTY_NOTICES.md"

  $sha = (git -C $root rev-parse --short HEAD); Assert-Exit 'git rev-parse'
  Set-Content "$payload\VERSION" "$sha$dirtyMark $(Get-Date -Format 'yyyy-MM-dd')" -Encoding ascii

  Write-Host '== Leak gate (payload)'
  Test-LeakGate $payload -Content
  Test-SourceLeak $payload
  Test-BuildPcLeak $payload
  Write-Host ("payload done: {0}, {1:n0} MB, {2:n0}s" -f (Get-Content "$payload\VERSION"), (Get-SizeMB $payload), $sw.Elapsed.TotalSeconds)
}

# ---- Shared by the full and the small package --------------------------------------------------
function Test-PackageGates([string]$pkg) {
  Test-LeakGate "$pkg\payload" -Content
  Test-LeakGate $pkg
  Test-SourceLeak $pkg
  Test-BuildPcLeak $pkg
  Test-ScriptEncoding $pkg
}

# "Extract All" on the Desktop gives <name>\<name>\ ; Server 2016 stops at 260 characters (248 for a folder)
function Test-PathLength([string]$name, [string[]]$rels) {
  $base = "C:\Users\Administrator\Desktop\$name\$name\"
  $file = ''; $dir = ''
  foreach ($r in $rels) {
    $r = $r.Replace('/', '\')
    if ($r.Length -gt $file.Length) { $file = $r }
    $i = $r.LastIndexOf('\')
    if ($i -gt $dir.Length) { $dir = $r.Substring(0, $i) }
  }
  if ($base.Length + $file.Length -ge 260) { throw "path too long for Windows ($($base.Length + $file.Length) characters, limit 259): $base$file" }
  if ($base.Length + $dir.Length -ge 248) { throw "folder path too long for Windows ($($base.Length + $dir.Length) characters, limit 247): $base$dir" }
  Write-Host "longest path: $($base.Length + $file.Length) characters ($name)"
}

# UTF-8 without BOM. Windows PowerShell 5.1 cannot read JSON text above 2 MB (ConvertFrom-Json), so stay below.
function Write-Json([string]$file, $value) {
  $json = ConvertTo-Json -InputObject $value -Depth 5 -Compress
  if ($json.Length -ge 2000000) { throw "$(Split-Path -Leaf $file) is too big for PowerShell 5.1: $($json.Length) characters" }
  [IO.File]::WriteAllText($file, $json, $utf8)
}

# ---- Small update package ----------------------------------------------------------------------
# A full package is read from its ZIP, never from the folder: the folder may have been changed after the
# build, the ZIP is what was delivered and its .sha256 proves it did not change.
function Get-ZipRel($entry) {
  $n = $entry.FullName.Replace('\', '/')
  return $n.Substring($n.IndexOf('/') + 1)   # without the leading <package name>/
}

# Version and build time of every full package (time = VERSION inside the ZIP, so copying a file does not matter)
function Get-FullPackages {
  if (-not (Test-Path -LiteralPath $PackageDir)) { throw "no folder with full packages: $PackageDir" }
  $list = @()
  foreach ($z in Get-ChildItem -LiteralPath $PackageDir -File -Filter 'CHR-Nexus-CHW-*.zip') {
    $zip = $null
    try {
      $zip = [IO.Compression.ZipFile]::OpenRead($z.FullName)
      $v = @($zip.Entries | Where-Object { (Get-ZipRel $_) -eq 'VERSION' })
      if (-not $v.Count) { throw 'no VERSION inside' }
      $r = New-Object IO.StreamReader($v[0].Open())
      try { $text = $r.ReadToEnd().Trim() } finally { $r.Dispose() }
      $list += [pscustomobject]@{ Zip = $z.FullName; Version = $text; Sha = ($text -split ' ')[0]; Time = $v[0].LastWriteTime.DateTime }
    } catch { throw "cannot read full package $($z.FullName): $($_.Exception.Message)" }
    finally { if ($zip) { $zip.Dispose() } }
  }
  foreach ($d in Get-ChildItem -LiteralPath $PackageDir -Directory -Filter 'CHR-Nexus-CHW-*') {
    if (-not (Test-Path -LiteralPath "$($d.FullName).zip")) { Write-Warning "folder without .zip is ignored (unfinished build?): $($d.Name)" }
  }
  return $list
}

# The full package of the version on the server: the oldest one with that sha
function Find-Base($packages, [string]$sha) {
  if ($sha -like '*-dirty') { throw "a -dirty build cannot be the base of an update: $sha" }
  $hit = @($packages | Where-Object { $_.Sha -eq $sha } | Sort-Object Time)
  if (-not $hit.Count) { throw "no full package of version $sha (.zip) in $PackageDir : keep the delivered full packages, or use the full package on the server" }
  return $hit[0]
}

# Checks the ZIP against its .sha256, then returns size and SHA-256 of every payload file
function Read-Package($pkg) {
  $sumFile = "$($pkg.Zip).sha256"
  if (-not (Test-Path -LiteralPath $sumFile)) { throw "missing: $sumFile" }
  $want = (([IO.File]::ReadAllText($sumFile)).Trim() -split '\s+')[0]
  if ((Get-FileHash -LiteralPath $pkg.Zip).Hash -ne $want) { throw "the ZIP does not match its .sha256 (changed or incomplete): $($pkg.Zip)" }
  $files = New-Object 'Collections.Generic.Dictionary[string,object]' ([StringComparer]::OrdinalIgnoreCase)
  $hasList = $false
  $algo = [Security.Cryptography.SHA256]::Create()
  $zip = [IO.Compression.ZipFile]::OpenRead($pkg.Zip)
  try {
    foreach ($e in $zip.Entries) {
      $rel = Get-ZipRel $e
      if ($rel -eq 'files.json') { $hasList = $true }
      if ($rel -notlike 'payload/*' -or $rel.EndsWith('/')) { continue }
      $s = $e.Open()
      try { $hash = [BitConverter]::ToString($algo.ComputeHash($s)).Replace('-', '').ToLower() } finally { $s.Dispose() }
      $files[$rel] = [pscustomobject]@{ path = $rel; size = $e.Length; sha256 = $hash }
    }
  } finally { $zip.Dispose(); $algo.Dispose() }
  foreach ($p in 'payload/app/api/CHR.Nexus.Api.exe', 'payload/app/web/server.js', 'payload/app/node/node.exe') {
    if (-not $files.ContainsKey($p)) { throw "incomplete full package, $p is not in $($pkg.Zip)" }
  }
  return [pscustomobject]@{ Files = $files; HasList = $hasList }
}

function Get-DbScripts($zip) {
  $e = @($zip.Entries | Where-Object { (Get-ZipRel $_) -eq 'scripts/db-order.json' })
  if (-not $e.Count) { return @() }
  $r = New-Object IO.StreamReader($e[0].Open())
  try { return @((($r.ReadToEnd()) | ConvertFrom-Json).scripts | ForEach-Object { "$($_.file)" }) } finally { $r.Dispose() }
}

function Build-Update($target) {
  $packages = @(Get-FullPackages)
  if (-not $target) {
    if ($To) {
      $hit = @($packages | Where-Object { $_.Sha -eq $To } | Sort-Object Time)
      if (-not $hit.Count) { throw "no full package of version $To (.zip) in $PackageDir" }
      $target = $hit[-1]
    } else {
      $hit = @($packages | Where-Object { $_.Sha -notlike '*-dirty' } | Sort-Object Time)
      if (-not $hit.Count) { throw "no clean full package (.zip) in $PackageDir" }
      $target = $hit[-1]
    }
  }
  $base = Find-Base $packages $UpdateFrom
  if ($base.Version -eq $target.Version) { throw "nothing to update: base and target are both '$($target.Version)'" }
  if ($base.Time -ge $target.Time) { throw "base '$($base.Version)' was not built before target '$($target.Version)'" }
  # the base and every clean package built between it and the target, oldest first
  $from = @($packages | Where-Object { $_.Time -ge $base.Time -and $_.Time -lt $target.Time -and $_.Sha -notlike '*-dirty' -and $_.Version -ne $target.Version } | Sort-Object Time)
  if ($target.Sha -like '*-dirty') { Write-Warning "the target is a -dirty build ($($target.Version)): for tests, not for the customer" }

  Write-Host '== Update package: reading full packages'
  $new = Read-Package $target
  $changed = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
  foreach ($o in $from) {
    $old = (Read-Package $o).Files
    foreach ($k in $new.Files.Keys) {
      $was = $null
      if (-not $old.TryGetValue($k, [ref]$was) -or $was.sha256 -ne $new.Files[$k].sha256) { [void]$changed.Add($k) }
    }
  }
  if (-not $new.HasList) { Write-Warning "$($target.Version) has no files.json: it was built before small updates existed, so its scripts CANNOT apply this small package. Test only." }

  $name = "CHW-UPDATE-$($target.Sha)-$(Get-Date -Format 'yyyyMMdd')"
  $rels = @($new.Files.Keys)
  Test-PathLength $name ($rels + 'scripts\db-order.json')
  $tmp = Join-Path $OutDir "_tmp-$PID"
  $stage = Join-Path $tmp $name
  try {
    Reset-Dir $stage
    $zip = [IO.Compression.ZipFile]::OpenRead($target.Zip)
    try {
      foreach ($e in $zip.Entries) {
        $rel = Get-ZipRel $e
        if ($rel.EndsWith('/')) { continue }
        $take = 'UPDATE.cmd', 'VERSION', 'INSTALL-GUIDE.html' -contains $rel -or $rel -like 'scripts/*' -or $rel -like 'db/*' -or
          $rel -like 'payload/services/*.xml' -or $rel -like 'payload/notices/*' -or $changed.Contains($rel)
        if (-not $take) { continue }
        $out = Join-Path $stage $rel.Replace('/', '\')
        [void][IO.Directory]::CreateDirectory((Split-Path -Parent $out))
        [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $out)
      }
      $newScripts = @(Get-DbScripts $zip)
    } finally { $zip.Dispose() }
    foreach ($p in 'UPDATE.cmd', 'INSTALL-GUIDE.html', 'scripts\update.ps1') {
      if (-not (Test-Path -LiteralPath (Join-Path $stage $p))) { throw "the target package has no $p : $($target.Zip)" }
    }
    $zip = [IO.Compression.ZipFile]::OpenRead($base.Zip)
    try { $oldScripts = @(Get-DbScripts $zip) } finally { $zip.Dispose() }
    $added = @($newScripts | Where-Object { $oldScripts -notcontains $_ })

    $list = [object[]]@($new.Files.Keys | Sort-Object | ForEach-Object { $new.Files[$_] })
    Write-Json "$stage\files.json" ([ordered]@{ version = $target.Version; files = $list })
    $versions = [string[]]@($from | ForEach-Object { $_.Version } | Select-Object -Unique)
    Write-Json "$stage\update.json" ([ordered]@{ from = $versions; to = $target.Version })

    Write-Host '== Leak gate (update package)'
    Test-PackageGates $stage
    $sizeMB = Get-SizeMB $stage
    $tmpZip = "$tmp\$name.zip"
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $tmpZip, [IO.Compression.CompressionLevel]::Optimal, $true)
    $hash = (Get-FileHash -LiteralPath $tmpZip).Hash.ToLower()

    # everything is made and checked: put it in place
    $pkg = Join-Path $OutDir $name
    foreach ($p in $pkg, "$pkg.zip", "$pkg.zip.sha256") { if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force } }
    Move-Item -LiteralPath $stage $pkg
    Move-Item -LiteralPath $tmpZip "$pkg.zip"
    Set-Content "$pkg.zip.sha256" "$hash  $name.zip" -Encoding ascii
  } finally {
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
  }
  Write-Host "update package: $pkg"
  Write-Host "  from:  $($versions -join ' | ')"
  Write-Host "  to:    $($target.Version)"
  Write-Host ("  changed payload files: {0} of {1}" -f $changed.Count, $new.Files.Count)
  Write-Host ("  size: {0:n1} MB, zip {1:n1} MB" -f $sizeMB, ((Get-Item -LiteralPath "$pkg.zip").Length / 1MB))
  Write-Host "  database scripts added since $($base.Sha): $($added.Count) $($added -join ' ')"
  Write-Host "  sha256: $hash"
}

# ---- Package ----------------------------------------------------------------------------------
# A delivered full package is the base of later small ones: never write over its ZIP. -dirty test builds are no
# base, so they may be replaced. A folder without a ZIP is the leftover of a failed run and is replaced.
function Get-PackageName([string]$sha) { return "CHR-Nexus-CHW-$sha-$(Get-Date -Format 'yyyyMMdd')" }
function Assert-NotBuilt([string]$sha) {
  $zip = Join-Path $PackageDir "$(Get-PackageName $sha).zip"
  if ($sha -notlike '*-dirty' -and (Test-Path -LiteralPath $zip)) {
    throw "this package already exists and is not built again: $zip`r`n  Only the small package: -UpdateOnly -UpdateFrom <sha on the server>. A new full package needs a new commit."
  }
}

function Build-Package {
  $chw = Join-Path $root 'installer\chw'
  $top = '1-CHECK.cmd', '2-DATABASE.cmd', '3-INSTALL.cmd', '4-FINISH.cmd', 'INSTALL-ALL.cmd', 'UPDATE.cmd', 'BACKUP.cmd', 'UNINSTALL.cmd', 'INSTALL-GUIDE.html'
  # every contract file is checked first, so the error lists all that is missing
  $need = @($top | ForEach-Object { Join-Path $chw $_ })
  $need += "$chw\scripts\db-order.json", "$chw\scripts\install-all.ps1", "$chw\scripts\update.ps1", "$payload\VERSION", "$payload\app\api\CHR.Nexus.Api.exe", "$payload\app\web\server.js",
           "$payload\app\node\node.exe", "$payload\app\caddy\caddy.exe", "$payload\app\caddy\Caddyfile", "$payload\services\WinSW-x64.exe",
           "$payload\services\chr-nexus-api.xml", "$payload\services\chr-nexus-web.xml", "$payload\services\chr-nexus-caddy.xml", "$payload\notices"
  $missing = @($need | Where-Object { -not (Test-Path $_) })
  if (-not (Test-Path "$chw\scripts\*.ps1")) { $missing += "$chw\scripts\*.ps1" }
  if (-not (Test-Path "$chw\scripts\lib\*.ps1")) { $missing += "$chw\scripts\lib\*.ps1" }
  if ($missing.Count) { throw "cannot assemble, missing:`r`n  $($missing -join "`r`n  ")" }

  # database\nexus files named anywhere in db-order.json go to db\later
  $orderText = Get-Content "$chw\scripts\db-order.json" -Raw
  $null = $orderText | ConvertFrom-Json   # fail on broken JSON
  $later = @()
  foreach ($m in [regex]::Matches($orderText, '"([^"]+\.sql)"', 'IgnoreCase')) {
    $leaf = ($m.Groups[1].Value -split '[\\/]+')[-1]
    if (Test-Path -LiteralPath "$root\database\install\$leaf") { continue }
    Need "$root\database\nexus\$leaf"
    $later += "$root\database\nexus\$leaf"
  }
  $later = @($later | Select-Object -Unique)

  $ver = (Get-Content "$payload\VERSION" -Raw).Trim()
  $sha = ($ver -split ' ')[0]
  $head = (git -C $root rev-parse --short HEAD); Assert-Exit 'git rev-parse'
  $built = $sha -replace '-dirty$', ''
  if ($built -ne $head) { Write-Warning "payload was built from $sha, HEAD is $head" }
  if ($dirtyMark -and $sha -eq $built) { $ver = $ver.Replace($sha, "$sha$dirtyMark"); $sha = "$sha$dirtyMark" }
  Assert-NotBuilt $sha
  $name = Get-PackageName $sha
  $pkg = Join-Path $PackageDir $name
  $zip = "$pkg.zip"
  Reset-Dir $pkg
  foreach ($p in $zip, "$zip.sha256", "$zip.tmp") { if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force } }

  foreach ($t in $top) { Copy-Item (Join-Path $chw $t) $pkg }
  New-Item -ItemType Directory -Force "$pkg\scripts\lib", "$pkg\db\install", "$pkg\db\later", "$pkg\payload" | Out-Null
  Copy-Item "$chw\scripts\*.ps1", "$chw\scripts\db-order.json" "$pkg\scripts"
  Copy-Item "$chw\scripts\lib\*.ps1" "$pkg\scripts\lib"
  Copy-Item "$root\database\install\*.sql" "$pkg\db\install"
  foreach ($f in $later) { Copy-Item -LiteralPath $f "$pkg\db\later" }
  foreach ($d in 'app', 'services', 'notices') { Copy-Item "$payload\$d" "$pkg\payload\$d" -Recurse }
  Set-Content "$pkg\VERSION" $ver -Encoding ascii

  # every payload file with size and hash: a small update package is checked against this list on the server
  $algo = [Security.Cryptography.SHA256]::Create()
  $files = [object[]]@(foreach ($f in Get-ChildItem -LiteralPath "$pkg\payload" -Recurse -File -Force | Sort-Object FullName) {
    $s = [IO.File]::OpenRead($f.FullName)
    try { $h = [BitConverter]::ToString($algo.ComputeHash($s)).Replace('-', '').ToLower() } finally { $s.Dispose() }
    [pscustomobject]@{ path = $f.FullName.Substring($pkg.Length + 1).Replace('\', '/'); size = $f.Length; sha256 = $h }
  })
  $algo.Dispose()
  Write-Json "$pkg\files.json" ([ordered]@{ version = $ver; files = $files })

  Write-Host '== Leak gate (package)'
  Test-PackageGates $pkg
  Test-PathLength $name @(Get-ChildItem -LiteralPath $pkg -Recurse -File -Force | ForEach-Object { $_.FullName.Substring($pkg.Length + 1) })

  # a cut off run must not leave a half ZIP with the final name
  [IO.Compression.ZipFile]::CreateFromDirectory($pkg, "$zip.tmp", [IO.Compression.CompressionLevel]::Optimal, $true)
  Move-Item -LiteralPath "$zip.tmp" $zip
  $hash = (Get-FileHash $zip).Hash.ToLower()
  Set-Content "$zip.sha256" "$hash  $name.zip" -Encoding ascii
  Write-Host ("package: {0} ({1:n0} MB, {2} db\later files)" -f $pkg, (Get-SizeMB $pkg), $later.Count)
  Write-Host ("zip:     {0} ({1:n0} MB)" -f $zip, ((Get-Item $zip).Length / 1MB))
  Write-Host "sha256:  $hash"
  $script:built = [pscustomobject]@{ Zip = $zip; Version = $ver; Sha = $sha; Time = $null }
}

if ($UpdateOnly) { Build-Update $null }
else {
  if ($UpdateFrom) { [void](Find-Base @(Get-FullPackages) $UpdateFrom) }   # fail before the long build
  if (-not $PayloadOnly) {
    # known before the long build: HEAD, or with -AssembleOnly the version of the payload that is there
    if (-not $AssembleOnly) { $next = (git -C $root rev-parse --short HEAD); Assert-Exit 'git rev-parse' }
    else { Need "$payload\VERSION"; $next = ((Get-Content "$payload\VERSION" -Raw).Trim() -split ' ')[0] }
    if ($dirtyMark -and $next -notlike '*-dirty') { $next = "$next$dirtyMark" }
    Assert-NotBuilt $next
  }
  if (-not $AssembleOnly) { Build-Payload }
  if (-not $PayloadOnly) { Build-Package }
  if ($UpdateFrom) {
    # same time source as the other packages: VERSION inside the ZIP
    Build-Update @(Get-FullPackages | Where-Object { $_.Zip -eq $script:built.Zip })[0]
  }
}
Write-Host ("DONE in {0:n0}s" -f $sw.Elapsed.TotalSeconds)
