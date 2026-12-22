<#
  Tests of the small update package (scripts\build-chw-package.ps1 -UpdateOnly). No build, no server.
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\tests\build-update.tests.ps1 [-WorkDir <dir>] [-RealDir <dir>]
  The builder runs as a copy in a throw-away git repository below WorkDir (WorkDir must not be inside the project).
  -Builder = another build-chw-package.ps1, to see the tests fail against an older one.
  Default: tiny made-up full packages. -RealDir = a folder with real full packages (read only), with -From <sha> -To <sha>.
  Keep this file ASCII.
#>
param([string]$WorkDir = (Join-Path $env:TEMP "chw-update-tests-$PID"), [string]$RealDir, [string]$From = 'bd53fa3', [string]$To = 'ecf0835',
  [string]$Builder = (Join-Path (Split-Path -Parent $PSScriptRoot) 'build-chw-package.ps1'))
$ErrorActionPreference = 'Stop'
$script:ok = 0; $script:bad = 0
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

function Check([string]$what, $cond) {
  if ($cond) { $script:ok++; Write-Host "PASS $what" } else { $script:bad++; Write-Host "FAIL $what" -ForegroundColor Red }
}
function Put([string]$file, [string]$text) {
  [void][IO.Directory]::CreateDirectory((Split-Path -Parent $file))
  [IO.File]::WriteAllText($file, $text)
}
function Zip-Package([string]$dir) {
  if (Test-Path "$dir.zip") { Remove-Item "$dir.zip" }
  [IO.Compression.ZipFile]::CreateFromDirectory($dir, "$dir.zip", [IO.Compression.CompressionLevel]::Optimal, $true)
  Set-Content "$dir.zip.sha256" "$((Get-FileHash "$dir.zip").Hash.ToLower())  $(Split-Path -Leaf $dir).zip" -Encoding ascii
}
# $app: relative path below payload\app -> content, on top of the three files every package needs
function New-Full([string]$store, [string]$sha, [string]$time, [hashtable]$app, [string[]]$scripts = @('1.sql'), [string[]]$without = @()) {
  $d = Join-Path $store "CHR-Nexus-CHW-$sha-20261222"
  $all = @{ 'api\CHR.Nexus.Api.exe' = 'api'; 'web\server.js' = 'web'; 'node\node.exe' = 'node' }
  foreach ($k in $app.Keys) { $all[$k] = $app[$k] }
  foreach ($k in $all.Keys) { if ($without -notcontains $k) { Put "$d\payload\app\$k" $all[$k] } }
  Put "$d\payload\services\WinSW-x64.exe" 'winsw'
  Put "$d\payload\services\chr-nexus-api.xml" '<service/>'
  Put "$d\payload\notices\notice.txt" 'licence'
  Put "$d\UPDATE.cmd" "@echo off`r`n"
  Put "$d\3-INSTALL.cmd" "@echo off`r`n"
  Put "$d\INSTALL-GUIDE.html" "<p>$sha</p>"
  Put "$d\scripts\update.ps1" "# $sha"
  Put "$d\scripts\lib\common.ps1" '# lib'
  Put "$d\scripts\db-order.json" ('{"scripts":[' + (($scripts | ForEach-Object { "{`"file`":`"$_`"}" }) -join ',') + ']}')
  Put "$d\db\later\1.sql" 'SELECT 1'
  Put "$d\VERSION" "$sha 2026-12-22`r`n"
  (Get-Item "$d\VERSION").LastWriteTime = [datetime]"2026-12-22T$time"
  Zip-Package $d
  return $d
}
# Runs the copy of the builder in its own process
function Invoke-Script([string[]]$more) {
  $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "$repo\scripts\build-chw-package.ps1") + $more
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $text = (& powershell.exe @a 2>&1 | Out-String -Width 4000)
  $code = $LASTEXITCODE; $ErrorActionPreference = $old
  return [pscustomobject]@{ Code = $code; Text = ($text -replace '\s+', ' ') }
}
# Small package only: returns exit code, output text, the small package folder
function Invoke-Builder([string]$store, [string]$out, [string]$fromSha, [string]$toSha) {
  $a = @('-UpdateOnly', '-UpdateFrom', $fromSha, '-PackageDir', $store, '-OutDir', $out)
  if ($toSha) { $a += '-To', $toSha }
  $x = Invoke-Script $a
  $pkg = @(Get-ChildItem $out -Directory -Filter 'CHW-UPDATE-*' -ErrorAction SilentlyContinue)[0]
  return [pscustomobject]@{ Code = $x.Code; Text = $x.Text; Pkg = $(if ($pkg) { $pkg.FullName }); Out = $out }
}
function Read-Json([string]$f) { [IO.File]::ReadAllText($f) | ConvertFrom-Json }
function Has-Bom([string]$f) { $b = [IO.File]::ReadAllBytes($f); $b[0] -eq 0xEF -and $b[1] -eq 0xBB }
function Check-Refused($r, [string]$what, [string]$pattern) {
  $left = @(Get-ChildItem $r.Out -Force -ErrorAction SilentlyContinue)
  Check "$what : refused with a clear message" ($r.Code -ne 0 -and $r.Text -match $pattern)
  Check "$what : nothing left in the output folder" ($left.Count -eq 0)
  if ($r.Code -eq 0 -or $r.Text -notmatch $pattern) { Write-Host $r.Text }
}
# small package + the payload of a base ZIP (= the installed program) must give exactly files.json
function Test-Rebuild([string]$small, [string]$baseZip) {
  $list = (Read-Json "$small\files.json").files
  $algo = [Security.Cryptography.SHA256]::Create()
  $zip = [IO.Compression.ZipFile]::OpenRead($baseZip)
  $inBase = @{}
  foreach ($e in $zip.Entries) { $n = $e.FullName.Replace('\', '/'); $inBase[$n.Substring($n.IndexOf('/') + 1)] = $e }
  $wrong = @(); $taken = 0
  try {
    foreach ($f in $list) {
      $p = Join-Path $small $f.path.Replace('/', '\')
      if (Test-Path -LiteralPath $p) { $s = [IO.File]::OpenRead($p) }
      elseif ($inBase.ContainsKey($f.path)) { $s = $inBase[$f.path].Open(); $taken++ }
      else { $wrong += "missing $($f.path)"; continue }
      $m = New-Object IO.MemoryStream
      try { $s.CopyTo($m) } finally { $s.Dispose() }
      $h = [BitConverter]::ToString($algo.ComputeHash($m.ToArray())).Replace('-', '').ToLower()
      if ($h -ne $f.sha256 -or $m.Length -ne $f.size) { $wrong += "differs $($f.path)" }
    }
  } finally { $zip.Dispose() }
  # and no payload file that the list does not know
  $known = @{}; foreach ($f in $list) { $known[$f.path] = 1 }
  foreach ($x in Get-ChildItem "$small\payload" -Recurse -File -Force) {
    $rel = $x.FullName.Substring($small.Length + 1).Replace('\', '/')
    if (-not $known.ContainsKey($rel)) { $wrong += "unlisted $rel" }
  }
  Write-Host "    $($list.Count) files: $($list.Count - $taken) from the small package, $taken from $(Split-Path -Leaf $baseZip)"
  if ($wrong.Count) { Write-Host "    $($wrong.Count) wrong, first: $($wrong[0])" }
  return ($wrong.Count -eq 0)
}

New-Item -ItemType Directory -Force $WorkDir | Out-Null
# throw-away repository with the least that -AssembleOnly needs: no build tools, no project files
$repo = Join-Path $WorkDir 'repo'
Put "$repo\scripts\build-chw-package.ps1" ([IO.File]::ReadAllText($Builder))
foreach ($f in '1-CHECK', '2-DATABASE', '3-INSTALL', '4-FINISH', 'INSTALL-ALL', 'UPDATE', 'BACKUP', 'UNINSTALL') { Put "$repo\installer\chw\$f.cmd" "@echo off`r`n" }
Put "$repo\installer\chw\INSTALL-GUIDE.html" '<p>guide</p>'
Put "$repo\installer\chw\scripts\db-order.json" '{"scripts":[]}'
foreach ($f in 'install-all.ps1', 'update.ps1', 'lib\common.ps1') { Put "$repo\installer\chw\scripts\$f" '# x' }
Put "$repo\database\install\1.sql" 'SELECT 1'
Put "$repo\.gitignore" "dist/`n"
git -C $repo init -q
git -C $repo add -A
git -C $repo -c user.name=test -c user.email=test@example.invalid -c core.autocrlf=false commit -q -m test
if ($LASTEXITCODE) { throw 'cannot make the test repository' }
$head = git -C $repo rev-parse --short HEAD
$pl = "$repo\dist\chw-build\payload"
foreach ($f in 'app\api\CHR.Nexus.Api.exe', 'app\web\server.js', 'app\node\node.exe', 'app\caddy\caddy.exe', 'app\caddy\Caddyfile',
  'services\WinSW-x64.exe', 'services\chr-nexus-api.xml', 'services\chr-nexus-web.xml', 'services\chr-nexus-caddy.xml', 'notices\n.txt') { Put "$pl\$f" 'x' }
Put "$pl\VERSION" "$head 2026-12-22`r`n"
$n = 0
function New-Area { $script:n++; $a = Join-Path $WorkDir "c$($script:n)"; New-Item -ItemType Directory -Force "$a\store", "$a\out" | Out-Null; return $a }

if ($RealDir) {
  $a = New-Area
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $r = Invoke-Builder $RealDir "$a\out" $From $To
  Write-Host $r.Text
  Check "real $From -> $To built in $([int]$sw.Elapsed.TotalSeconds)s" ($r.Code -eq 0 -and $r.Pkg)
  if ($r.Pkg) {
    $u = Read-Json "$($r.Pkg)\update.json"
    Check "from starts with $From, to is $To" (@($u.from)[0] -like "$From *" -and $u.to -like "$To *")
    foreach ($v in @($u.from)) {
      $zip = @(Get-ChildItem $RealDir -File -Filter "CHR-Nexus-CHW-$(($v -split ' ')[0])-*.zip")[0].FullName
      Check "small + $v = files.json of the target" (Test-Rebuild $r.Pkg $zip)
    }
  }
} else {
  # three versions on one day; the names do not sort like the build times
  $a = New-Area; $s = "$a\store"
  [void](New-Full $s 'ee11111' '09:00:00' @{ 'web\a.js' = 'a1'; 'web\back.js' = 'x'; 'web\same.js' = 's'; 'web\gone.js' = 'g' })
  [void](New-Full $s 'aa22222' '11:00:00' @{ 'web\a.js' = 'a1'; 'web\back.js' = 'y'; 'web\same.js' = 's' })
  [void](New-Full $s 'bb33333' '12:00:00' @{ 'web\a.js' = 'zz' })
  Move-Item "$s\CHR-Nexus-CHW-bb33333-20261222.zip" "$a\later.zip"   # folder without ZIP is ignored
  [void](New-Full $s 'cc33333-dirty' '13:00:00' @{ 'web\a.js' = 'dd' })
  [void](New-Full $s 'ff44444' '15:00:00' @{ 'web\a.js' = 'a2'; 'web\back.js' = 'x'; 'web\same.js' = 's'; 'web\new.js' = 'n' } @('1.sql', '2.sql'))
  $r = Invoke-Builder $s "$a\out" 'ee11111' ''
  Check 'three versions: built' ($r.Code -eq 0 -and $r.Pkg)
  if ($r.Code) { Write-Host $r.Text }
  $p = $r.Pkg
  $u = Read-Json "$p\update.json"
  Check 'from = base and later clean builds, oldest first, no dirty, no target' ((@($u.from) -join '|') -eq 'ee11111 2026-12-22|aa22222 2026-12-22' -and $u.to -eq 'ff44444 2026-12-22')
  Check 'name CHW-UPDATE-<target sha>-<date>, zip and sha256' ((Split-Path -Leaf $p) -match '^CHW-UPDATE-ff44444-\d{8}$' -and (Get-FileHash "$p.zip").Hash -eq ((Get-Content "$p.zip.sha256") -split ' ')[0])
  Check 'changed in any base is in it (a.js, back.js, new.js)' ((Test-Path "$p\payload\app\web\a.js") -and (Test-Path "$p\payload\app\web\back.js") -and (Test-Path "$p\payload\app\web\new.js"))
  Check 'unchanged is not in it' (-not (Test-Path "$p\payload\app\web\same.js") -and -not (Test-Path "$p\payload\app\node") -and -not (Test-Path "$p\payload\services\WinSW-x64.exe"))
  Check 'xml, notices, scripts, db, guide, VERSION always' (@('payload\services\chr-nexus-api.xml', 'payload\notices\notice.txt', 'scripts\lib\common.ps1', 'db\later\1.sql', 'INSTALL-GUIDE.html', 'VERSION', 'UPDATE.cmd' | Where-Object { -not (Test-Path "$p\$_") }).Count -eq 0)
  Check 'no other .cmd' (@(Get-ChildItem $p -Recurse -Filter *.cmd).Name -join ',' -eq 'UPDATE.cmd')
  $f = Read-Json "$p\files.json"
  Check 'files.json: version, every payload file, forward slashes' ($f.version -eq 'ff44444 2026-12-22' -and @($f.files).Count -eq 10 -and -not (@($f.files).path -match '\\'))
  Check 'files.json and update.json without BOM' (-not (Has-Bom "$p\files.json") -and -not (Has-Bom "$p\update.json"))
  Check 'summary counts the added database script' ($r.Text -match 'scripts added since ee11111: 1 2\.sql')
  Check 'warns about the folder without zip' ($r.Text -match 'without \.zip')
  Check 'warns that the target has no files.json' ($r.Text -match 'CANNOT apply')
  Check 'small + e1 = files.json' (Test-Rebuild $p "$s\CHR-Nexus-CHW-ee11111-20261222.zip")
  Check 'small + e2 = files.json' (Test-Rebuild $p "$s\CHR-Nexus-CHW-aa22222-20261222.zip")

  $a = New-Area; $s = "$a\store"
  [void](New-Full $s 'ee11111' '09:00:00' @{ 'web\a.js' = 'a1' })
  $t = New-Full $s 'ff44444' '15:00:00' @{ 'web\a.js' = 'a2' }
  Put "$s\CHR-Nexus-CHW-ee11111-20261222\payload\app\web\a.js" 'a2'   # folder changed after the build
  Put "$t\payload\app\web\a.js" 'tampered'
  $r = Invoke-Builder $s "$a\out" 'ee11111' 'ff44444'
  Check 'altered folders are not trusted: ZIP content is used' ($r.Code -eq 0 -and (Get-Content "$($r.Pkg)\payload\app\web\a.js") -eq 'a2')
  Check 'one version: from is still an array' (([IO.File]::ReadAllText("$($r.Pkg)\update.json")) -match '"from":\["ee11111 2026-12-22"\]')

  $a = New-Area; $s = "$a\store"
  [void](New-Full $s 'ff44444' '15:00:00' @{})
  Check-Refused (Invoke-Builder $s "$a\out" 'ee11111' '') 'base missing' 'no full package of version ee11111'

  $a = New-Area; $s = "$a\store"
  $b = New-Full $s 'ee11111' '09:00:00' @{ 'web\a.js' = 'a1' }
  [void](New-Full $s 'ff44444' '15:00:00' @{ 'web\a.js' = 'a2' })
  [IO.File]::AppendAllText("$b.zip", 'x')
  Check-Refused (Invoke-Builder $s "$a\out" 'ee11111' '') 'base ZIP altered' 'does not match its \.sha256|cannot read full package'
  Zip-Package $b; Remove-Item "$b.zip.sha256"
  Check-Refused (Invoke-Builder $s "$a\out" 'ee11111' '') 'base without .sha256' 'missing: '

  $a = New-Area; $s = "$a\store"
  [void](New-Full $s 'ee11111' '09:00:00' @{} -without 'node\node.exe')
  [void](New-Full $s 'ff44444' '15:00:00' @{})
  Check-Refused (Invoke-Builder $s "$a\out" 'ee11111' '') 'base incomplete' 'incomplete full package'

  $a = New-Area; $s = "$a\store"
  [void](New-Full $s 'ee11111-dirty' '09:00:00' @{})
  [void](New-Full $s 'ff44444' '15:00:00' @{})
  Check-Refused (Invoke-Builder $s "$a\out" 'ee11111-dirty' '') 'dirty base' 'cannot be the base'
  Check-Refused (Invoke-Builder $s "$a\out" 'ee11111' '') 'dirty build does not count as its sha' 'no full package of version ee11111'

  $a = New-Area; $s = "$a\store"
  [void](New-Full $s 'ee11111' '09:00:00' @{})
  [void](New-Full $s 'ff44444' '15:00:00' @{})
  Check-Refused (Invoke-Builder $s "$a\out" 'ff44444' '') 'same version' 'nothing to update'
  Check-Refused (Invoke-Builder $s "$a\out" 'ff44444' 'ee11111') 'target older than base' 'was not built before'

  # a path that fits the test folder but not C:\Users\Administrator\Desktop\<name>\<name>\ : made inside the ZIP only
  $a = New-Area; $s = "$a\store"
  [void](New-Full $s 'ee11111' '09:00:00' @{})
  $t = New-Full $s 'ff44444' '15:00:00' @{}
  $zip = [IO.Compression.ZipFile]::Open("$t.zip", 'Update')
  $w = New-Object IO.StreamWriter($zip.CreateEntry("$(Split-Path -Leaf $t)/payload/app/web/$('d' * 90)/$('f' * 90).js").Open()); $w.Write('x'); $w.Dispose(); $zip.Dispose()
  Set-Content "$t.zip.sha256" "$((Get-FileHash "$t.zip").Hash.ToLower())  x.zip" -Encoding ascii
  Check-Refused (Invoke-Builder $s "$a\out" 'ee11111' '') 'path too long' 'path too long'

  # a gate fails after the small package is staged: the older one of the same name stays
  $a = New-Area; $s = "$a\store"; $o = "$a\out"
  [void](New-Full $s 'ee11111' '09:00:00' @{})
  [void](New-Full $s 'ff44444' '15:00:00' @{ 'web\a.js' = 'fetch("http://192.168.77.7/")' })
  $name = "CHW-UPDATE-ff44444-$(Get-Date -Format 'yyyyMMdd')"
  Put "$o\$name\old.txt" 'old'; Put "$o\$name.zip" 'old zip'; Put "$o\$name.zip.sha256" 'old sum'
  $r = Invoke-Builder $s $o 'ee11111' ''
  Check 'gate failure: refused' ($r.Code -ne 0 -and $r.Text -match 'source company gate failed')
  Check 'gate failure: the older small package survives' ((Test-Path "$o\$name\old.txt") -and (Get-Content "$o\$name.zip" -ErrorAction SilentlyContinue) -eq 'old zip' -and (Test-Path "$o\$name.zip.sha256"))
  Check 'gate failure: no _tmp stays' (@(Get-ChildItem $o -Force -Filter '_tmp*').Count -eq 0)

  # full package: a delivered one is never written over
  $a = New-Area; $s = "$a\store"
  $full = @('-AssembleOnly', '-PackageDir', $s)
  $r = Invoke-Script $full
  $zip = "$s\CHR-Nexus-CHW-$head-$(Get-Date -Format 'yyyyMMdd').zip"
  Check 'full package: first build, no half ZIP left' ($r.Code -eq 0 -and (Test-Path $zip) -and -not (Test-Path "$zip.tmp"))
  if ($r.Code) { Write-Host $r.Text }
  $sum = (Get-FileHash $zip).Hash
  Put "$pl\app\web\server.js" 'other bytes'
  $r = Invoke-Script $full
  Check 'same commit, same day: refused, the delivered ZIP is unchanged' ($r.Code -ne 0 -and $r.Text -match 'already exists' -and (Get-FileHash $zip).Hash -eq $sum)
  Put "$pl\app\web\server.js" 'fetch("http://192.168.77.7/")'
  $r = Invoke-Script $full
  Check 'a failing run does not lose the delivered ZIP and folder' ($r.Code -ne 0 -and (Test-Path $zip) -and (Get-FileHash $zip -ErrorAction SilentlyContinue).Hash -eq $sum -and (Test-Path ($zip -replace '\.zip$', '\VERSION')))
  # without -AssembleOnly it must stop before the build (which would ask for the tools)
  $r = Invoke-Script @('-PackageDir', $s, '-ToolsDir', "$a\no-tools")
  Check 'normal build: refused before the payload build starts' ($r.Code -ne 0 -and $r.Text -match 'already exists')
  Put "$pl\app\web\server.js" 'x'
  Remove-Item $zip, "$zip.sha256" -ErrorAction SilentlyContinue
  $r = Invoke-Script $full
  Check 'a folder without ZIP is replaced' ($r.Code -eq 0 -and (Test-Path $zip))
  Put "$repo\database\install\1.sql" 'SELECT 2'
  $first = Invoke-Script ($full + '-AllowDirty'); $second = Invoke-Script ($full + '-AllowDirty')
  Check 'a -dirty test build may be replaced' ($first.Code -eq 0 -and $second.Code -eq 0)
  git -C $repo checkout -q -- database
}

Write-Host "passed $($script:ok), failed $($script:bad)  (work folder: $WorkDir)"
if ($script:bad) { exit 1 }
