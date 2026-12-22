<#
  Tests of check / install / uninstall / install-all. No admin rights, no services, no firewall, no SQL Server, no Pester.
  Run:  powershell -NoProfile -ExecutionPolicy Bypass -File installer\chw\tests\install.tests.ps1
  Everything happens below dist\chw-build\test-install (deleted at the start of every run).
#>
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$chw = Split-Path -Parent $PSScriptRoot
$repo = Split-Path -Parent (Split-Path -Parent $chw)
$test = Join-Path $repo 'dist\chw-build\test-install'
if (Test-Path -LiteralPath $test) {
    # links first: neither icacls nor Delete copes with one whose target is gone
    foreach ($l in cmd.exe /d /c "dir /al /b /s `"$test`" 2>nul") { [IO.Directory]::Delete($l) }
    # folders closed by an earlier run: the owner may reset the rights
    & "$env:SystemRoot\System32\icacls.exe" $test /reset /T /C /Q | Out-Null
    [IO.Directory]::Delete($test, $true)
}
[void](New-Item -ItemType Directory -Path $test -Force)

$script:Passed = 0; $script:Failed = 0
function Check([string]$Name, [bool]$Ok, [string]$Detail = '') {
    if ($Ok) { $script:Passed++; [Console]::WriteLine("ok    $Name") }
    else { $script:Failed++; [Console]::WriteLine("FAIL  $Name  $Detail") }
}
function Catch-Message([scriptblock]$Action) { try { & $Action | Out-Null; return '' } catch { return $_.Exception.Message } }

# ---------- 1. files ----------
foreach ($f in Get-ChildItem -LiteralPath $chw -Recurse -Filter *.ps1) {
    $errors = $null
    [void][Management.Automation.Language.Parser]::ParseFile($f.FullName, [ref]$null, [ref]$errors)
    Check "parse $($f.Name)" (-not $errors) "$errors"
}
foreach ($f in 'lib\common.ps1', 'check.ps1', 'install.ps1', 'uninstall.ps1', 'install-all.ps1') {
    $b = [IO.File]::ReadAllBytes((Join-Path $chw "scripts\$f"))
    Check "BOM $f" ($b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)
}
$cmds = [ordered]@{ '1-CHECK' = 'check'; '2-DATABASE' = 'database'; '3-INSTALL' = 'install'; '4-FINISH' = 'finish'; 'BACKUP' = 'backup'; 'UNINSTALL' = 'uninstall'; 'INSTALL-ALL' = 'install-all' }
foreach ($k in $cmds.Keys) {
    $b = [IO.File]::ReadAllBytes((Join-Path $chw "$k.cmd"))
    $t = [Text.Encoding]::ASCII.GetString($b)
    Check "$k.cmd is ASCII, CRLF, starts $($cmds[$k]).ps1" (-not ($b | Where-Object { $_ -gt 127 }) -and $t -notmatch '[^\r]\n' -and $t.Contains("%~dp0scripts\$($cmds[$k]).ps1"))
}

# The launcher from a folder with a space, brackets and &: same file, only the admin test is replaced (it would ask through UAC)
$odd = Join-Path $test 'pack (1) & new'
[void](New-Item -ItemType Directory -Path "$odd\scripts" -Force)
$t = [IO.File]::ReadAllText((Join-Path $chw '3-INSTALL.cmd'))
[IO.File]::WriteAllText("$odd\3-INSTALL.cmd", $t.Replace('"%SystemRoot%\System32\fltmc.exe"', 'ver'), [Text.Encoding]::ASCII)
[IO.File]::WriteAllText("$odd\scripts\install.ps1", 'param([int]$WebPort) "started $WebPort from $PSScriptRoot"; exit 7')
$line = '/c ""{0}" {1}" <nul' -f "$odd\3-INSTALL.cmd", '-WebPort 3001'          # the form that the launcher builds for the elevated start
$out = "$test\cmd.txt"
$p = Start-Process $env:ComSpec -ArgumentList $line -NoNewWindow -Wait -PassThru -RedirectStandardOutput $out
$text = [IO.File]::ReadAllText($out)
Check 'launcher: odd path, arguments and exit code' ($text.Contains("started 3001 from $odd\scripts") -and $p.ExitCode -eq 7) "exit $($p.ExitCode): $text"
$env:CHW_SELF = 'C:\a (1)\x.cmd'; $env:CHW_ARGS = '-WebPort 3001'
$inner = [regex]::Match($t, "-ArgumentList \((.+?)\) -ErrorAction").Groups[1].Value.Replace('\"', '"')
Check 'launcher: elevated command line' ((Invoke-Expression $inner) -eq '/c ""C:\a (1)\x.cmd" -WebPort 3001"')
Remove-Item Env:CHW_SELF, Env:CHW_ARGS

# ---------- 2. load the scripts with test folders ----------
. (Join-Path $chw 'scripts\uninstall.ps1') -TestRoot $test          # brings install.ps1 and common.ps1 along
$me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
Check 'test folders are used' ($ChwInstallDir.StartsWith($test) -and $ChwDataDir.StartsWith($test))

function Get-Rules([string]$Path) {
    if (Test-Path -LiteralPath $Path -PathType Container) { $i = New-Object IO.DirectoryInfo $Path } else { $i = New-Object IO.FileInfo $Path }
    $acl = $i.GetAccessControl('Access')
    $r = $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]) | ForEach-Object { "$($_.IdentityReference.Value)=$($_.FileSystemRights)" }
    return [pscustomobject]@{ Protected = $acl.AreAccessRulesProtected; Text = (@($r | Sort-Object) -join '; ') }
}
$full = 'S-1-5-18=FullControl; '

# Without admin rights nothing can be given to Administrators: here the current user takes that part
function Get-ChwTrustedOwners { return @($ChwSidSystem, $ChwSidAdmins, $me) }
function Get-ChwNewOwner { return $me }

# the real Protect-ConfigFolder, before the current user is added for the other tests
$real = Join-Path $test 'real-config'
Protect-ConfigFolder $real
$r = Get-Rules $real
Check 'Protect-ConfigFolder: SYSTEM + Administrators only, not inherited' ($r.Protected -and $r.Text -eq ($full + 'S-1-5-32-544=FullControl')) $r.Text

function Get-ChwOwnerSids { return @($ChwSidSystem, $ChwSidAdmins, $me) }

# ---------- planted folders ----------
$testData = $ChwDataDir
function Get-ChwTrustedOwners { return @($ChwSidSystem, $ChwSidAdmins) }       # as on the server: the current user is "somebody else"
$ChwDataDir = Join-Path $test 'planted\CHR-Nexus'
[void](New-Item -ItemType Directory -Path "$ChwDataDir\config" -Force)
Write-ChwText "$ChwDataDir\config\$ChwSettingsName" '{ "Jwt": { "Key": "known" } }'
$before = (Get-Rules $ChwDataDir).Text
foreach ($a in { Initialize-ChwDataDir }, { Protect-ConfigFolder "$ChwDataDir\config" }, { Start-ChwLog -Name x }, { Assert-ChwDataDir }) {
    $m = Catch-Message $a
    Check "planted data dir: stops ($a)" ($m -match 'CHR-Nexus-old' -and (Get-Rules $ChwDataDir).Text -eq $before -and -not (Test-Path "$ChwDataDir\logs")) $m
}
Check 'planted settings file: owner is not trusted' ([bool](Get-ChwDistrust "$ChwDataDir\config\$ChwSettingsName"))
function Get-ChwTrustedOwners { return @($ChwSidSystem, $ChwSidAdmins, $me) }

foreach ($n in '', 'config', 'storage', 'logs', 'backup') {
    $ChwDataDir = Join-Path $test "link-$n\CHR-Nexus"
    $target = Join-Path $test "link-$n\target"
    [void](New-Item -ItemType Directory -Path $target -Force)
    if ($n) { [void](New-Item -ItemType Directory -Path $ChwDataDir -Force) }
    [void](New-Item -ItemType Junction -Path "$ChwDataDir\$n".TrimEnd('\') -Target $target)
    $m = Catch-Message { Protect-ConfigFolder "$ChwDataDir\config" }
    Check "junction as '$n' in the data dir: stops, target untouched" ($m -match 'CHR-Nexus-old' -and -not (Get-ChildItem $target -Force) -and -not (Get-Rules $target).Protected) $m
}
$ChwDataDir = Join-Path $test 'link-gone\CHR-Nexus'
[void](New-Item -ItemType Directory -Path "$test\link-gone\target" -Force)
[void](New-Item -ItemType Junction -Path $ChwDataDir -Target "$test\link-gone\target"); [IO.Directory]::Delete("$test\link-gone\target")
Check 'junction without target: stops' ((Catch-Message { Initialize-ChwDataDir }) -match 'CHR-Nexus-old' -and -not (Test-Path "$test\link-gone\target"))

$ChwDataDir = Join-Path $test 'fresh\CHR-Nexus'
Protect-ConfigFolder "$ChwDataDir\config"
$one = @('', 'config', 'logs', 'backup' | ForEach-Object { (Get-Rules "$ChwDataDir\$_".TrimEnd('\')).Text }) -join '|'
$m = Catch-Message { Protect-ConfigFolder "$ChwDataDir\config"; Initialize-ChwDataDir }
$two = @('', 'config', 'logs', 'backup' | ForEach-Object { (Get-Rules "$ChwDataDir\$_".TrimEnd('\')).Text }) -join '|'
Check 'normal re-run: accepted, rights unchanged' (-not $m -and $one -eq $two -and $one -notmatch 'S-1-5-32-545|S-1-5-11|S-1-1-0') $m
# owner is right, but an ordinary user may change it (renamed to our name)
$icacls = "$env:SystemRoot\System32\icacls.exe"
Write-ChwText "$ChwDataDir\config\$ChwSettingsName" '{}'
New-ChwFolder "$ChwDataDir\storage" @(@{ Sid = $ChwSidLocalService; Rights = 'Modify' })
foreach ($p in '', 'config', 'storage', 'logs', 'backup', "config\$ChwSettingsName") {
    $x = "$ChwDataDir\$p".TrimEnd('\')
    foreach ($right in 'M', 'WD', 'D', 'WDAC', 'WO') {
        [void](Invoke-ChwNative $icacls @($x, '/grant', "*S-1-5-32-545:($right)"))
        $why = Get-ChwDistrust $x
        $m = Catch-Message { Protect-ConfigFolder "$ChwDataDir\config" }
        [void](Invoke-ChwNative $icacls @($x, '/remove:g', '*S-1-5-32-545'))
        # the settings file in a closed folder is judged by install.ps1, not by the folder check
        Check "admin-owned but writable '$p' ($right): refused" ($why -match 'S-1-5-32-545' -and ($p -like '*.json' -or $m -match 'CHR-Nexus-old')) "$why $m"
    }
}
$m = Catch-Message { Protect-ConfigFolder "$ChwDataDir\config"; Assert-ChwDataDir }
Check 'second run after that: accepted, also LocalService Modify on storage and logs' (-not $m -and -not (Get-ChwDistrust "$ChwDataDir\config\$ChwSettingsName")) $m
$ChwDataDir = $testData

# ---------- package folder ----------
$realRoot = $ChwRoot
$ChwRoot = Join-Path $test 'safe'
foreach ($d in 'scripts\lib', 'db', 'payload\app\api') { [void](New-Item -ItemType Directory -Path "$ChwRoot\$d" -Force) }
Write-ChwText "$ChwRoot\scripts\check.ps1" '#'
Set-ChwAcl -Path $ChwRoot
Check 'package: closed folder accepted' (-not (Catch-Message { Assert-ChwPackageSafe })) (Catch-Message { Assert-ChwPackageSafe })
$icacls = "$env:SystemRoot\System32\icacls.exe"
[void](Invoke-ChwNative $icacls @($ChwRoot, '/grant', '*S-1-5-32-545:(OI)(CI)RX'))
Check 'package: ordinary users may read' (-not (Catch-Message { Assert-ChwPackageSafe }))
foreach ($p in '', 'scripts', 'scripts\lib', 'db', 'payload', 'payload\app\api', 'scripts\check.ps1') {
    foreach ($right in 'M', 'AD') {      # Modify; "create folders", which C:\ hands down on a server
        $x = "$ChwRoot\$p".TrimEnd('\')
        [void](Invoke-ChwNative $icacls @($x, '/grant', "*S-1-5-11:($right)"))
        $m = Catch-Message { Assert-ChwPackageSafe }
        [void](Invoke-ChwNative $icacls @($x, '/remove:g', '*S-1-5-11'))
        Check "package: writable '$p' ($right) is refused" ($m -match 'Desktop' -and $m.Contains("($x)")) $m
    }
}
[void](Invoke-ChwNative $icacls @("$ChwRoot\payload\app\api", '/inheritance:d'))
Check 'package: inheritance cut in payload\app\api is refused' ((Catch-Message { Assert-ChwPackageSafe }) -match 'Desktop')
[void](Invoke-ChwNative $icacls @("$ChwRoot\payload\app\api", '/inheritance:e'))
[IO.Directory]::Delete("$ChwRoot\db"); [void](New-Item -ItemType Junction -Path "$ChwRoot\db" -Target "$test\safe\payload")
Check 'package: a link is refused' ((Catch-Message { Assert-ChwPackageSafe }) -match 'Desktop')
$ChwRoot = $realRoot

# every script stops at load time: a copy whose admin test says yes, in a folder that others can write
$openPack = Join-Path $test 'open-pack'
[void](New-Item -ItemType Directory -Path $openPack -Force)
Copy-Item (Join-Path $chw 'scripts') $openPack -Recurse
$lib = "$openPack\scripts\lib\common.ps1"
[IO.File]::WriteAllText($lib, [IO.File]::ReadAllText($lib).Replace('if (Test-ChwAdmin) {', 'if ($true) {'), (New-Object Text.UTF8Encoding $true))
[void](Invoke-ChwNative $icacls @($openPack, '/grant', '*S-1-5-11:(OI)(CI)M'))
foreach ($f in Get-ChildItem "$openPack\scripts" -Filter *.ps1) {
    $r = Invoke-ChwNative "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', $f.FullName)
    $x = $r.Output
    Check "$($f.Name): stops at load time in an open package folder" ($r.ExitCode -eq 1 -and $x -match 'Desktop' -and $x -match 'ZIP' -and $x -notmatch '== ') $x
}

# ---------- service start ----------
function Test-Start([string]$State) {
    $script:Log = @()
    $fake = [pscustomobject]@{ Status = $State }
    $fake | Add-Member ScriptMethod Start { if ($this.Status -ne 'Stopped') { throw 'busy' }; $script:Log += 'start'; $this.Status = 'StartPending' }
    $fake | Add-Member ScriptMethod Refresh { }
    $fake | Add-Member ScriptMethod WaitForStatus { param($To, $Span) $script:Log += "wait $To"; $this.Status = $To }
    function Get-Service { param([string]$Name) return $fake }
    Start-ChwService 'x'
    return $script:Log -join ','
}
Check 'service start: only a stopped service is started' ((Test-Start 'Stopped') -eq 'start,wait Running' -and (Test-Start 'StartPending') -eq 'wait Running' -and (Test-Start 'Running') -eq 'wait Running' -and (Test-Start 'StopPending') -eq 'wait Stopped,start,wait Running')

# ---------- 3. small functions ----------
$many = 1..200 | ForEach-Object { New-RandomSecret -Length 64 }
Check 'New-RandomSecret: length, letters and digits, no repeats' (-not ($many | Where-Object { $_ -cnotmatch '^[A-Za-z0-9]{64}$' }) -and @($many | Select-Object -Unique).Count -eq 200)

$secretText = 'Zx9-broken-Pa55'
$bad = Join-Path $test 'bad.json'
Write-ChwText $bad "{ `"password`": `"$secretText`", oops }"
$log = Join-Path $test 'json.log'
Start-Transcript -LiteralPath $log | Out-Null
$m = Catch-Message { Read-ChwJson $bad }
Stop-Transcript | Out-Null
Check 'broken JSON: error without its content, also in the transcript' ($m -and -not $m.Contains($secretText) -and -not [IO.File]::ReadAllText($log).Contains($secretText)) $m

$password = 'p;a"s''s=w{o}r\d&<ก'
$db = [pscustomobject]@{ server = 'SQL01\EXPRESS'; database = 'CHR-Nexus-CHW'; user = 'chw_app'; password = $password; trustServerCertificate = $true }
$b = New-Object Data.SqlClient.SqlConnectionStringBuilder (New-ChwConnectionString $db)
Check 'connection string keeps special characters' ($b.Password -ceq $password -and $b.DataSource -eq 'SQL01\EXPRESS' -and $b.InitialCatalog -eq 'CHR-Nexus-CHW' -and $b.TrustServerCertificate -and $b.Encrypt)
Check 'origins: port 80 is left out' ((Get-ChwOrigins '10.0.0.5' 'SRV' 80) -contains 'http://10.0.0.5' -and (Get-ChwOrigins '10.0.0.5' 'SRV' 3200) -contains 'http://srv:3200')
Check 'folder guard refuses paths outside the install dir' ((Catch-Message { Remove-ChwDir $ChwDataDir }) -and (Catch-Message { Remove-ChwDir "$ChwInstallDir\..\x" }) -and (Catch-Message { Remove-ChwDir $ChwInstallDir }))

# every key that appsettings.json points at a share must be overridden
$defaults = Read-ChwJson (Join-Path $repo 'backend\CHR.Nexus.Api\appsettings.json')
$fresh = New-ChwSettings $db $null @('http://x:3200')
function Get-Paths($Node, [string]$Prefix) {
    foreach ($p in $Node.PSObject.Properties) {
        if ($p.Value -is [Management.Automation.PSCustomObject]) { Get-Paths $p.Value "$Prefix$($p.Name):" } else { [pscustomobject]@{ Key = "$Prefix$($p.Name)"; Value = "$($p.Value)" } }
    }
}
$open = Get-Paths $defaults '' | Where-Object { $_.Key -like 'Storage:*' -or $_.Value -match '\\\\|192\.168\.' } | Where-Object {
    $v = $fresh; foreach ($k in $_.Key.Split(':')) { $v = $v[$k] }
    -not "$v".StartsWith("$ChwDataDir\storage\CHR-Nexus-CHW")
}
Check 'no default folder of appsettings.json is left' (-not $open) "$($open.Key)"
$codeKeys = Get-ChildItem (Join-Path $repo 'backend\CHR.Nexus.Api') -Recurse -Filter *.cs | Where-Object { $_.FullName -notmatch '\\(obj|bin)\\' } |
    Select-String -Pattern '"(Storage:[A-Za-z:]+)"' -AllMatches | ForEach-Object { $_.Matches } | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
$open = $codeKeys | Where-Object { $v = $fresh; foreach ($k in $_.Split(':')) { $v = $v[$k] }; -not $v }
Check "every Storage key in the C# code is set ($(@($codeKeys).Count) keys)" (@($codeKeys).Count -ge 9 -and -not $open) "$open"

# ports: a real listener of another program
$l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, 0); $l.Start(); $busy = $l.LocalEndpoint.Port
$o = Get-ChwPortOwner $busy
Check 'port owner: name and process, not ours' ($o.ProcessId -eq $PID -and $o.Name -eq (Get-Process -Id $PID).ProcessName -and -not $o.Ours)
$free = $busy
$l.Stop()

# leftover process: only the one from our own folder is ended
[void](New-Item -ItemType Directory -Path "$ChwInstallDir\app\node", "$test\other" -Force)
foreach ($d in "$ChwInstallDir\app\node", "$test\other") { Copy-Item "$env:SystemRoot\System32\PING.EXE" "$d\node.exe" }
$mine = Start-Process "$ChwInstallDir\app\node\node.exe" '-n 60 127.0.0.1' -WindowStyle Hidden -PassThru
$foreign = Start-Process "$test\other\node.exe" '-n 60 127.0.0.1' -WindowStyle Hidden -PassThru
Start-Sleep -Milliseconds 300
$ChwLeftoverSeconds = 1
Stop-ChwLeftover
$mine.Refresh(); $foreign.Refresh()
Check 'leftover: our node.exe ended, a foreign node.exe untouched' ($mine.HasExited -and -not $foreign.HasExited)
if (-not $foreign.HasExited) { $foreign.Kill() }
[void]$foreign.WaitForExit(5000)
Invoke-ChwRetry { [IO.Directory]::Delete($ChwInstallDir, $true) }

# ---------- 4. install, update, rollback ----------
$script:Calls = New-Object Collections.Generic.List[string]
$script:Svc = @{}
$script:StartFails = ''
$script:Healthy = $true
function Get-ChwServiceState([string]$Name) { return "$($script:Svc[$Name])" }
function Register-ChwService([string]$Name) {
    if (-not (Test-Path "$ChwInstallDir\services\$Name.exe") -or -not (Test-Path "$ChwInstallDir\services\$Name.xml")) { throw "no service files for $Name" }
    if (-not $script:Svc[$Name]) { $script:Svc[$Name] = 'Stopped' }
    $script:Calls.Add("register $Name")
}
function Start-ChwService([string]$Name) {
    if ($script:StartFails -and [IO.File]::ReadAllText("$ChwInstallDir\app\version.txt") -eq $script:StartFails) { throw "cannot start $Name" }
    $script:Svc[$Name] = 'Running'; $script:Calls.Add("start $Name")
}
function Stop-ChwService([string]$Name) { if ($script:Svc[$Name]) { $script:Svc[$Name] = 'Stopped'; $script:Calls.Add("stop $Name") } }
function Unregister-ChwService([string]$Name) { $script:Svc.Remove($Name); $script:Calls.Add("unregister $Name") }
function Set-ChwFirewall([int]$LanPort) { $script:Calls.Add("firewall $LanPort") }
function Remove-ChwFirewall { $script:Calls.Add('firewall removed') }
function Test-ChwDatabase([string]$ConnectionString) { return $script:DbProblem }
# "healthy" = the version in app\ is not the broken one and the three services run
function Get-ChwUrl([string]$Url) {
    $v = [IO.File]::ReadAllText("$ChwInstallDir\app\version.txt")
    if ($v -ne $script:BrokenVersion -and @($script:Svc.Values | Where-Object { $_ -eq 'Running' }).Count -eq 3) { return [pscustomobject]@{ Status = 200; Body = '{"ok":true}' } }
    return [pscustomobject]@{ Status = 0; Body = '' }
}
$ChwHealthSeconds = 1
$script:DbProblem = ''; $script:BrokenVersion = ''

$ChwRoot = Join-Path $test 'package'
function New-Package([string]$Version) {
    foreach ($d in 'scripts\lib', 'db', 'payload\app\api', 'payload\app\web\.next\static', 'payload\app\node', 'payload\app\caddy', 'payload\services') { [void](New-Item -ItemType Directory -Path "$ChwRoot\$d" -Force) }
    foreach ($f in 'install-all', 'check', 'database', 'install', 'finish', 'backup', 'uninstall', 'lib\common', 'lib\sql') { Write-ChwText "$ChwRoot\scripts\$f.ps1" '#' }
    foreach ($f in 'api\CHR.Nexus.Api.exe', 'api\appsettings.json', 'web\server.js', 'web\.next\static\a.js', 'node\node.exe', 'caddy\caddy.exe', 'caddy\Caddyfile', 'version.txt') { Write-ChwText "$ChwRoot\payload\app\$f" $Version }
    Write-ChwText "$ChwRoot\payload\services\WinSW-x64.exe" $Version
    foreach ($n in $ChwServices) { Copy-Item (Join-Path $repo "installer\winsw\$n.xml") "$ChwRoot\payload\services\$n.xml" -Force }
    Write-ChwText "$ChwRoot\VERSION" "$Version`r`n"
}
function Install([int]$Port = 3200) { Catch-Message { Invoke-ChwInstall -Address 192.168.1.20 -HostName CHW-SRV -Port $Port -ApiPort 45080 -WebPort 43000 6>&1 | ForEach-Object { $script:Shown += "$_`n" } } }
function App-Version { return [IO.File]::ReadAllText("$ChwInstallDir\app\version.txt") }
$settingsFile = Join-Path $ChwDataDir "config\$ChwSettingsName"
$appSettings = Join-Path $ChwInstallDir "app\api\$ChwSettingsName"
$script:Shown = ''

New-Package 'v1'
Protect-ConfigFolder (Join-Path $ChwDataDir 'config')
Write-ChwText (Join-Path $ChwDataDir 'config\database.json') ($db | ConvertTo-Json)

$script:DbProblem = 'no database'
$m = Install
Check 'no database: stops before the first change' ($m -eq 'no database' -and -not (Test-Path $ChwInstallDir) -and $script:Calls.Count -eq 0) $m
$script:DbProblem = ''
$l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $free); $l.Start()
$m = Install $free
$l.Stop()
Check 'port in use: names the program, no change' ($m -match "$free.*powershell" -and -not (Test-Path $ChwInstallDir)) $m
Rename-Item "$ChwRoot\payload\app\web\server.js" 'x.js'
$m = Install
Rename-Item "$ChwRoot\payload\app\web\x.js" 'server.js'
Check 'package incomplete: names the file, no change' ($m -match 'server\.js' -and -not (Test-Path $ChwInstallDir)) $m

$script:BrokenVersion = 'v1'
$m = Install
Check 'first install fails: services stopped, no VERSION' ($m -and -not (Test-Path "$ChwInstallDir\VERSION") -and -not ($script:Svc.Values -contains 'Running')) $m
$script:BrokenVersion = ''; $script:Calls.Clear(); $script:Shown = ''
$key0 = (Read-ChwJson $settingsFile).Jwt.Key

$m = Install
Check 'first install works after that' (-not $m -and (App-Version) -eq 'v1' -and (Get-ChwVersion $ChwInstallDir) -eq 'v1') $m
$order = ($script:Calls | Where-Object { $_ -notlike 'stop*' }) -join ', '
Check 'order: api, web, caddy, then the firewall' ($order -eq 'register chr-nexus-api, start chr-nexus-api, register chr-nexus-web, start chr-nexus-web, register chr-nexus-caddy, start chr-nexus-caddy, firewall 3200') $order
$s = Read-ChwJson $settingsFile
Check 'settings: key, cookie, empty foreign sources' ($s.Jwt.Key -ceq $key0 -and $s.Jwt.Key.Length -eq 64 -and $s.Jwt.CookieName -eq 'chr_token_chw' -and $s.ConnectionStrings.Erp -eq '' -and $s.ConnectionStrings.OeeSource -eq '' -and $s.Oee.FeedHost -eq '127.0.0.1' -and $s.StorePc.Database -eq 'CHR-Nexus-CHW')
Check 'settings: lists stay lists' ($s.Cors.Origins -is [array] -and $s.Cors.Origins -contains 'http://192.168.1.20:3200' -and $s.Cors.Origins -contains 'http://chw-srv:3200' -and $s.Storage.DirectExcelRoots -is [array])
Check 'settings: password survives JSON' ((New-Object Data.SqlClient.SqlConnectionStringBuilder $s.ConnectionStrings.Main).Password -ceq $password)
Check 'settings: same file beside the API, UTF-8 without BOM' ([IO.File]::ReadAllText($settingsFile) -ceq [IO.File]::ReadAllText($appSettings) -and [IO.File]::ReadAllBytes($appSettings)[0] -eq 0x7B)
Check 'storage folders exist' (-not ((Get-ChwStorageFolders 'CHR-Nexus-CHW').Values | ForEach-Object { $_ } | Where-Object { -not (Test-Path $_) }))
Check 'nothing secret on the screen' (-not $script:Shown.Contains($key0) -and -not $script:Shown.Contains($password))
Check 'screen: next step is 4-FINISH' ($script:Shown -match '4-FINISH')

$ls = 'S-1-5-19='
$r = Get-Rules $appSettings
Check 'rights: config beside the API = no inheritance, LocalService reads, no Users' ($r.Protected -and $r.Text -match "$ls`Read, Synchronize" -and $r.Text -notmatch 'S-1-5-32-545|S-1-1-0|S-1-5-11' -and @($r.Text.Split(';')).Count -eq 4) $r.Text
$r = Get-Rules "$ChwInstallDir\app\node\node.exe"
Check 'rights: program files = LocalService runs, cannot write, no Users' ($r.Text -match "$ls`ReadAndExecute, Synchronize" -and @($r.Text.Split(';')).Count -eq 4) $r.Text
$ok = $true; foreach ($d in 'storage', 'storage\CHR-Nexus-CHW\chat\files', 'logs', 'caddy') { $r = Get-Rules "$ChwDataDir\$d"; if ($r.Text -notmatch "$ls`Modify" -or @($r.Text.Split(';')).Count -ne 4) { $ok = $false } }
Check 'rights: storage, logs and caddy = LocalService modifies, no Users' $ok $r.Text
$r = Get-Rules "$ChwDataDir\config\database.json"
Check 'rights: config folder closed for LocalService' ($r.Text -notmatch 'S-1-5-19' -and @($r.Text.Split(';')).Count -eq 3) $r.Text

$x = [xml][IO.File]::ReadAllText("$ChwInstallDir\services\chr-nexus-caddy.xml")
$envs = @{}; $x.service.env | ForEach-Object { $envs[$_.name] = $_.value }
Check 'service files: placeholders filled' ($envs.LISTEN_PORT -eq '3200' -and $envs.API_UP -eq '127.0.0.1:45080' -and $envs.WEB_UP -eq '127.0.0.1:43000' -and $x.service.executable -eq "$ChwInstallDir\app\caddy\caddy.exe" -and $x.service.logpath -eq "$ChwDataDir\logs")
Check 'service files: an unknown placeholder is refused' ((Catch-Message { Expand-ChwServiceXml '<a>@@NEW_ONE@@</a>' 1 2 3 }) -match 'NEW_ONE')

# update: custom values and user files stay
$s.Jwt.Hours; $s | Add-Member Custom ([pscustomobject]@{ A = 1; List = @('one') }); $s.Storage.Signatures = 'D:\Sign'
Write-ChwText $settingsFile ($s | ConvertTo-Json -Depth 20)
Write-ChwText "$ChwDataDir\storage\CHR-Nexus-CHW\chat\files\keep.txt" 'user file'
New-Package 'v2'; $script:Calls.Clear()
$m = Install 3201
$s2 = Read-ChwJson $settingsFile
Check 'update: new version runs, old one kept' (-not $m -and (App-Version) -eq 'v2' -and [IO.File]::ReadAllText("$ChwInstallDir\app.previous\version.txt") -eq 'v1' -and (Get-ChwVersion $ChwInstallDir) -eq 'v2') $m
Check 'update: key and own settings stay' ($s2.Jwt.Key -ceq $key0 -and $s2.Custom.A -eq 1 -and $s2.Custom.List -is [array] -and $s2.Storage.Signatures -eq 'D:\Sign' -and $s2.Cors.Origins -contains 'http://192.168.1.20:3201')
Check 'update: user files untouched' ([IO.File]::ReadAllText("$ChwDataDir\storage\CHR-Nexus-CHW\chat\files\keep.txt") -eq 'user file')
Check 'update: stopped caddy, web, api first' ((@($script:Calls)[0..2] -join ',') -eq 'stop chr-nexus-caddy,stop chr-nexus-web,stop chr-nexus-api')
Check 'update: address and ports remembered' ((Get-ChwLastInstall).port -eq 3201 -and (Get-ChwLastInstall).webPort -eq 43000)

# update that does not answer
Write-ChwText "$ChwDataDir\logs\chr-nexus-api.err.log" "line with $key0 and $password"
$before = [IO.File]::ReadAllText($settingsFile)
New-Package 'v3'; $script:BrokenVersion = 'v3'; $script:Calls.Clear(); $script:Shown = ''
$m = Install 3202
Check 'failed update: old version back and running' ($m -match 'v2' -and (App-Version) -eq 'v2' -and (Get-ChwVersion $ChwInstallDir) -eq 'v2' -and @($script:Svc.Values | Where-Object { $_ -eq 'Running' }).Count -eq 3) $m
Check 'failed update: old settings, service files and firewall' ([IO.File]::ReadAllText($settingsFile) -ceq $before -and [IO.File]::ReadAllText($appSettings) -ceq $before -and [IO.File]::ReadAllText("$ChwInstallDir\services\chr-nexus-caddy.xml").Contains('value="3201"') -and [IO.File]::ReadAllText("$ChwInstallDir\services\chr-nexus-api.exe") -eq 'v2' -and -not ($script:Calls -like 'firewall*'))
Check 'failed update: log shown without secrets' ($script:Shown -match 'line with \*\*\*' -and -not $script:Shown.Contains($key0) -and -not $script:Shown.Contains($password))
Check 'failed update: nothing left behind' (-not (Test-Path "$ChwInstallDir\app.failed") -and -not (Test-Path "$ChwInstallDir\app.new") -and -not (Test-Path "$ChwInstallDir\update.pending"))
$r = Get-Rules $appSettings
Check 'failed update: config beside the API still closed' ($r.Protected -and $r.Text -notmatch 'S-1-5-32-545') $r.Text

# update whose service does not start
$script:BrokenVersion = ''; $script:StartFails = 'v3'
$m = Install 3201
Check 'service does not start: old version back' ($m -match 'v2' -and (App-Version) -eq 'v2' -and $script:Svc['chr-nexus-api'] -eq 'Running') $m
$script:StartFails = ''

# power cut in the middle of an update: app\ is unproven, app.previous is the good copy; then a broken version comes
Move-ChwDir "$ChwInstallDir\app" "$ChwInstallDir\app.previous"
Copy-ChwDir "$ChwRoot\payload\app" "$ChwInstallDir\app"; Write-ChwText "$ChwInstallDir\app\version.txt" 'half'
Write-ChwText "$ChwInstallDir\update.pending" 'v3'
$script:BrokenVersion = 'v3'
$m = Install 3201
Check 'interrupted update: rollback finds the good copy, not the half one' ($m -match 'v2' -and (App-Version) -eq 'v2') "$m $(App-Version)"
$script:BrokenVersion = ''
Move-ChwDir "$ChwInstallDir\app" "$ChwInstallDir\app.previous"
$m = Install 3201
Check 'app folder missing: update works, good copy kept' (-not $m -and (App-Version) -eq 'v3' -and [IO.File]::ReadAllText("$ChwInstallDir\app.previous\version.txt") -eq 'v2') $m

# -Unattended: no question, last values are used again
function Read-Default { throw 'a question was asked' }
$m = Catch-Message { Invoke-ChwInstall -Unattended 6>&1 }
Check 'unattended update: no question, last address and ports' (-not $m -and (Get-ChwLastInstall).port -eq 3201 -and (Get-ChwLastInstall).address -eq '192.168.1.20' -and (Get-ChwLastInstall).name -eq 'CHW-SRV') $m

# computer names, taken automatically
$realName = $env:COMPUTERNAME
[IO.File]::Delete("$ChwDataDir\config\install.json")
$env:COMPUTERNAME = 'SERVER_01'
$m = Catch-Message { Invoke-ChwInstall -Unattended -Address 192.168.1.20 -ApiPort 45080 -WebPort 43000 6>&1 }
Check 'computer name SERVER_01 is accepted' (-not $m -and (Get-ChwLastInstall).name -eq 'SERVER_01' -and (Read-ChwJson $settingsFile).Cors.Origins -contains 'http://server_01:3200') $m
[IO.File]::Delete("$ChwDataDir\config\install.json")
$env:COMPUTERNAME = 'เครื่องหลัก'
$m = Catch-Message { $script:Shown = (Invoke-ChwInstall -Unattended -Address 192.168.1.20 -ApiPort 45080 -WebPort 43000 6>&1 | Out-String) }
Check 'invalid automatic name: goes on with the address and a note' (-not $m -and (Get-ChwLastInstall).name -eq '' -and $script:Shown.Contains('ผู้ใช้จะเข้าด้วย IP 192.168.1.20')) $m
$env:COMPUTERNAME = $realName
Check 'invalid typed name is an error' ((Catch-Message { Invoke-ChwInstall -Unattended -HostName 'เครื่องหลัก' -Address 192.168.1.20 -ApiPort 45080 -WebPort 43000 6>&1 }) -match 'ชื่อเครื่อง')

# another database: trial -> real, then an update of the real one
function Switch-Db([string]$Name) {
    $d = $db.PSObject.Copy(); $d.database = $Name
    Write-ChwText (Join-Path $ChwDataDir 'config\database.json') ($d | ConvertTo-Json)
    $m = Catch-Message { $script:Shown = (Invoke-ChwInstall -Unattended -Address 192.168.1.20 -HostName CHW-SRV -ApiPort 45080 -WebPort 43000 6>&1 | Out-String) }
    $s = Read-ChwJson $settingsFile
    return [pscustomobject]@{ Error = $m; Key = $s.Jwt.Key; Db = $s.StorePc.Database; Hours = $s.Custom.A; Storage = ($s.Storage | ConvertTo-Json); Paths = @($s.Storage.Root, $s.Storage.ImagesRoot, $s.Storage.DocumentsRoot, $s.Storage.ImageFallback.Stock, $s.Storage.ImageFallback.Legacy, $s.Storage.ImageFallback.StorePc, $s.Storage.ChatFiles, $s.Storage.ChatImages, $s.Storage.Signatures, $s.Storage.DirectExcelRoots[0]) }
}
$trial = Switch-Db 'CHR-Nexus-CHW-TEST'
$sign = "$ChwDataDir\storage\CHR-Nexus-CHW-TEST\signatures\1-Signature.png"
Write-ChwText $sign 'trial'
$realOne = Switch-Db 'CHR-Nexus-CHW'
$inReal = @($realOne.Paths | Where-Object { "$_\".StartsWith("$ChwDataDir\storage\CHR-Nexus-CHW\") -and (Test-Path $_) }).Count
Check 'trial -> real: new key, all 10 storage folders of its own' (-not $trial.Error -and -not $realOne.Error -and $realOne.Db -eq 'CHR-Nexus-CHW' -and $realOne.Key -cne $trial.Key -and $realOne.Key.Length -eq 64 -and $inReal -eq 10) "$($trial.Error) $($realOne.Error) $inReal"
Check 'trial -> real: trial files stay, other settings stay, the screen says it' ((Test-Path $sign) -and -not (Test-Path "$ChwDataDir\storage\CHR-Nexus-CHW\signatures\1-Signature.png") -and $realOne.Hours -eq 1 -and $script:Shown -match 'CHR-Nexus-CHW-TEST')
$again = Switch-Db 'CHR-Nexus-CHW'
Check 'real -> real: same key and folders' (-not $again.Error -and $again.Key -ceq $realOne.Key -and $again.Storage -ceq $realOne.Storage) $again.Error

# settings file of somebody else in a good folder: its key is not used
$planted = 'K' * 64
Write-ChwText $settingsFile "{ `"Jwt`": { `"Key`": `"$planted`" } }"
[IO.File]::Copy($settingsFile, $appSettings, $true)
foreach ($f in $settingsFile, $appSettings) { [void](Invoke-ChwNative $icacls @($f, '/grant', '*S-1-5-32-545:(M)')) }
$m = Catch-Message { Invoke-ChwInstall -Unattended -Address 192.168.1.20 -HostName CHW-SRV -Port 3201 -ApiPort 45080 -WebPort 43000 6>&1 }
$key1 = (Read-ChwJson $settingsFile).Jwt.Key
Check 'admin-owned settings files that users may write: new key, planted one gone, file closed again' (-not $m -and -not (Get-ChwDistrust $settingsFile) -and -not (Get-ChwDistrust $appSettings) -and $key1.Length -eq 64 -and $key1 -cne $planted) $m
$key0 = $key1

# uninstall
function Read-Default { return 'remove' }
$ok = Invoke-ChwUninstall 6>$null
Check 'uninstall: wrong word changes nothing' (-not $ok -and (Test-Path "$ChwInstallDir\app"))
function Read-Default { return 'REMOVE' }
$script:Calls.Clear()
$ok = Invoke-ChwUninstall 6>$null
Check 'uninstall: program, services and rule gone, data stays' ($ok -and -not (Test-Path $ChwInstallDir) -and $script:Svc.Count -eq 0 -and $script:Calls -contains 'firewall removed' -and (Test-Path $settingsFile) -and (Test-Path "$ChwDataDir\storage\CHR-Nexus-CHW\chat\files\keep.txt"))
$m = Install
Check 'install after uninstall: same key' (-not $m -and (Read-ChwJson $settingsFile).Jwt.Key -ceq $key0) $m

# ---------- 5. install-all with stub steps ----------
$all = Join-Path $test 'all'
[void](New-Item -ItemType Directory -Path $all -Force)
$stub = @'
param([string]$SqlServer, [string]$SqlUser, [Security.SecureString]$SqlPassword, [string]$Database, [string]$AdminUser, [Security.SecureString]$AdminPassword,
      [string]$Address, [int]$Port, [int]$ApiPort, [int]$WebPort, [switch]$Unattended)
$ErrorActionPreference = 'Stop'
. '@@COMMON@@'
$ChwDataDir = '@@DATA@@'
function Get-ChwOwnerSids { return @($ChwSidSystem, $ChwSidAdmins, '@@ME@@') }
function Get-ChwTrustedOwners { return @($ChwSidSystem, $ChwSidAdmins, '@@ME@@') }
function Get-ChwNewOwner { return '@@ME@@' }
$me = [IO.Path]::GetFileNameWithoutExtension($PSCommandPath)
[void](Start-ChwLog -Name $me)
Write-Host "inside $me"
$text = foreach ($k in $PSBoundParameters.Keys | Sort-Object) { $v = $PSBoundParameters[$k]; if ($v -is [Security.SecureString]) { $v = 'secure:' + (New-Object Net.NetworkCredential('', $v)).Password }; "$k=$v" }
[IO.File]::AppendAllText('@@ALL@@\calls.txt', "$me | $($text -join ' | ')`n")
$mode = ''
if (Test-Path '@@ALL@@\fail.txt') { $f, $mode = [IO.File]::ReadAllText('@@ALL@@\fail.txt').Split(' '); if ($f -ne $me) { $mode = '' } }
if ($mode -eq 'throw') { throw "stub $me breaks" }                # leaves its transcript open
Stop-ChwLog
if ($mode -eq 'noexit') { return }
if ($mode -eq 'code') { exit 3 }
exit 0
'@
$stub = $stub.Replace('@@COMMON@@', (Join-Path $chw 'scripts\lib\common.ps1')).Replace('@@DATA@@', $ChwDataDir).Replace('@@ME@@', $me).Replace('@@ALL@@', $all)
foreach ($n in 'check', 'database', 'install', 'finish') { [IO.File]::WriteAllText("$all\$n.ps1", $stub, (New-Object Text.UTF8Encoding $true)) }

$keepData = $ChwDataDir
. (Join-Path $chw 'scripts\install-all.ps1')
$ChwDataDir = $keepData
function Get-ChwOwnerSids { return @($ChwSidSystem, $ChwSidAdmins, $me) }
function Get-ChwTrustedOwners { return @($ChwSidSystem, $ChwSidAdmins, $me) }
function Get-ChwNewOwner { return $me }
$ChwStepDir = $all
function New-Secure([string]$Text) { $x = New-Object Security.SecureString; foreach ($c in $Text.ToCharArray()) { $x.AppendChar($c) }; return $x }
$sqlSecret = 'Sql-Sekret-77'; $adminSecret = 'Admin-Sekret-88'
$answers = @{ SqlServer = 'SQL01'; SqlUser = 'sa'; SqlPassword = (New-Secure $sqlSecret); Database = 'CHR-Nexus-CHW'; AdminUser = 'boss'; AdminPassword = (New-Secure $adminSecret); Address = '192.168.1.20'; Port = 3200 }

function Run-All($Answers, [string]$Fail, [int]$ApiPort) {
    foreach ($f in 'calls.txt', 'fail.txt') { if (Test-Path "$all\$f") { [IO.File]::Delete("$all\$f") } }
    if ($Fail) { [IO.File]::WriteAllText("$all\fail.txt", $Fail) }
    Get-ChildItem "$ChwDataDir\logs" -Filter 'setup-*' | ForEach-Object { [IO.File]::Delete($_.FullName) }
    $outer = Start-ChwLog -Name 'install-all'
    $ok = Invoke-ChwAll $Answers $ApiPort 0
    Write-Host 'END-OF-OUTER'
    Stop-ChwLog
    # a step that broke off leaves its own transcript open: close it, the real process simply ends
    $extra = 0; while ($true) { try { Stop-Transcript | Out-Null; $extra++ } catch { break } }
    return [pscustomobject]@{ Ok = $ok; Calls = @([IO.File]::ReadAllLines("$all\calls.txt")); Log = [IO.File]::ReadAllText($outer); Extra = $extra
        AllLogs = (Get-ChildItem "$ChwDataDir\logs" -Filter 'setup-*' | ForEach-Object { [IO.File]::ReadAllText($_.FullName) }) -join "`n" }
}
$sqlArgs = "SqlPassword=secure:$sqlSecret | SqlServer=SQL01 | SqlUser=sa | Unattended=True"
$adminArgs = "AdminPassword=secure:$adminSecret | AdminUser=boss | Database=CHR-Nexus-CHW | "
$want = @("check | Port=3200 | $sqlArgs", "database | $adminArgs$sqlArgs", 'install | Address=192.168.1.20 | Port=3200 | Unattended=True', "finish | AdminPassword=secure:$adminSecret | AdminUser=boss | Unattended=True")
$r = Run-All $answers
Check 'all: four steps in order with the right parameters' ($r.Ok -and ($r.Calls -join "`n") -ceq ($want -join "`n")) ($r.Calls -join "`n")
Check 'all: nested logs, the outer one runs to the end and holds every step' ($r.Log -match 'inside check' -and $r.Log -match 'inside finish' -and $r.Log -match 'END-OF-OUTER' -and $r.Extra -eq 0)
Check 'all: no password in any log' (-not $r.AllLogs.Contains($sqlSecret) -and -not $r.AllLogs.Contains($adminSecret))
$win = $answers.Clone(); $win.SqlUser = ''; $win.SqlPassword = $null
$r = Run-All $win '' 5081
Check 'all: Windows login = no SQL user or password; -ApiPort reaches check and install' ($r.Ok -and -not ($r.Calls -match 'SqlUser|SqlPassword') -and $r.Calls[0] -match 'ApiPort=5081' -and $r.Calls[2] -match 'ApiPort=5081') ($r.Calls -join "`n")

$names = 'check', 'database', 'install', 'finish'; $hint = '1-CHECK.cmd', '2-DATABASE.cmd', '3-INSTALL.cmd', '4-FINISH.cmd'
for ($i = 0; $i -lt 4; $i++) {
    foreach ($mode in 'code', 'throw', 'noexit') {
        $r = Run-All $answers "$($names[$i]) $mode"
        $steps = @($r.Calls | ForEach-Object { $_.Split(' ')[0] }) -join ','
        Check "all: $($names[$i]) fails ($mode): stop, hint $($hint[$i]), log folder" (-not $r.Ok -and $steps -eq ($names[0..$i] -join ',') -and $r.Log -match "หยุดที่ขั้น $($i + 1)/4" -and $r.Log.Contains("แล้วรัน $($hint[$i])") -and $r.Log.Contains("$ChwDataDir\logs") -and -not $r.AllLogs.Contains($sqlSecret) -and -not $r.AllLogs.Contains($adminSecret)) "$steps"
    }
}

# the real scripts must know every parameter that install-all hands over (the stubs accept all of them)
$r = Run-All $answers '' 5081
foreach ($line in $r.Calls) {
    $n, $rest = $line -split ' \| '
    $file = Join-Path $chw "scripts\$n.ps1"
    if (-not (Test-Path $file)) { continue }
    $known = (Get-Command $file).Parameters
    $unknown = $rest | ForEach-Object { $_.Split('=')[0] } | Where-Object { -not $known.ContainsKey($_) }
    Check "all: $n.ps1 accepts the parameters it gets" (-not $unknown) "$unknown"
}

# the questions, answered by a list
$script:Say = New-Object Collections.Generic.Queue[object]
function Read-Default { param([string]$Prompt, [string]$Default) $x = $script:Say.Dequeue(); if ($x -eq '') { return $Default }; return $x }
function Read-Secret { param([string]$Prompt) return New-Secure $script:Say.Dequeue() }
foreach ($x in 'SQL01', '3', '2', '', 'pw1', 'CHR-Nexus', '', 'bad name', 'boss', 'short', "has'quote1", 'รหัสผ่านไทย', 'GoodPass-1', 'GoodPass-2', 'GoodPass-1', 'GoodPass-1', '999.1.1.1', '192.168.1.20', '70000', '3200') { $script:Say.Enqueue($x) }
$a = Read-ChwAnswers 6>$null
Check 'questions: wrong answers are asked again' ($script:Say.Count -eq 0 -and $a.SqlServer -eq 'SQL01' -and $a.SqlUser -eq 'sa' -and $a.Database -eq 'CHR-Nexus-CHW' -and $a.AdminUser -eq 'boss' -and $a.Address -eq '192.168.1.20' -and $a.Port -eq 3200 -and (New-Object Net.NetworkCredential('', $a.AdminPassword)).Password -ceq 'GoodPass-1')
$script:Say.Enqueue('n')
Check 'questions: only Y starts' (-not (Confirm-ChwAnswers $a 6>$null))

# ---------- 6. the scripts themselves, without admin rights ----------
if (-not (Test-ChwAdmin)) {
    foreach ($n in 'install', 'uninstall', 'install-all') {
        $x = & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File (Join-Path $chw "scripts\$n.ps1")
        Check "$n.ps1 without admin rights: exit code 1, nothing created" ($LASTEXITCODE -eq 1 -and -not (Test-Path "$env:ProgramFiles\CHR-Nexus") -and -not (Test-Path "$env:ProgramData\CHR-Nexus")) "$x"
    }
}

# check.ps1 as a whole on this PC, against an address where no SQL Server is; the result goes to the test folder
$log = Join-Path $test 'check.log'
Start-Transcript -LiteralPath $log | Out-Null
$global:LASTEXITCODE = $null
& (Join-Path $chw 'scripts\check.ps1') -Unattended -SqlServer 'localhost,1' -SqlUser sa -SqlPassword (New-Secure $sqlSecret) -ResultDir $test
$code = $LASTEXITCODE
Stop-Transcript | Out-Null
$file = Join-Path $test "CHECK-RESULT-$env:COMPUTERNAME.txt"
$text = "$(if (Test-Path $file) { [IO.File]::ReadAllText($file) })"
Check 'check: result file, exit code 1 with a blocking problem, no password' ($code -eq 1 -and $text -match 'NOT READY' -and $text -match '\[FAIL\]' -and -not $text.Contains($sqlSecret) -and -not [IO.File]::ReadAllText($log).Contains($sqlSecret)) "exit $code"
Check 'check: nothing written beside the package' (-not (Get-ChildItem $chw -Filter 'CHECK-RESULT*'))

# check.ps1: SQL names
. (Join-Path $chw 'scripts\check.ps1')
$n = @('SRV', 'tcp:SRV,1500', 'SRV\EXPRESS', '.\MSSQLSERVER' | ForEach-Object { $q = ConvertFrom-ChwSqlName $_; "$($q.Computer)/$($q.Instance)/$($q.Port)" }) -join ' '
Check 'check: SQL Server names' ($n -eq 'SRV//1433 SRV//1500 SRV/EXPRESS/0 localhost//1433') $n

[Console]::WriteLine("`n$script:Passed passed, $script:Failed failed")
if ($script:Failed) { exit 1 }
exit 0
