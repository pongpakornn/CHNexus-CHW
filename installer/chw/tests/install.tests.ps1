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
# A test that breaks off (a missing function) is a failure, not the end of the run
function Try-Check([string]$Name, [scriptblock]$Test) {
    $ok = $false; $detail = ''
    try { $ok = [bool](& $Test) } catch { $detail = $_.Exception.Message }
    Check $Name $ok $detail
}

function Test-ChwAdminHere {
    return (New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# ---------- 1. files ----------
foreach ($f in Get-ChildItem -LiteralPath $chw -Recurse -Filter *.ps1) {
    $errors = $null
    [void][Management.Automation.Language.Parser]::ParseFile($f.FullName, [ref]$null, [ref]$errors)
    Check "parse $($f.Name)" (-not $errors) "$errors"
}
foreach ($f in 'lib\common.ps1', 'check.ps1', 'install.ps1', 'uninstall.ps1', 'install-all.ps1', 'update.ps1') {
    $b = [IO.File]::ReadAllBytes((Join-Path $chw "scripts\$f"))
    Check "BOM $f" ($b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)
}
$cmds = [ordered]@{ '1-CHECK' = 'check'; '2-DATABASE' = 'database'; '3-INSTALL' = 'install'; '4-FINISH' = 'finish'; 'BACKUP' = 'backup'; 'UNINSTALL' = 'uninstall'; 'INSTALL-ALL' = 'install-all'; 'UPDATE' = 'update' }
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

# ---------- 1b. UPDATE.cmd ends with a verdict that is readable without Thai fonts ----------
$verdicts = @{ 0 = 'UPDATE OK'; 1 = 'UPDATE NOT COMPLETED'; 2 = 'UPDATE OK - BACKUP FILE NOT VERIFIED'; 3 = 'UPDATE DONE - FIREWALL RULE MISSING'; 9 = 'UPDATE NOT COMPLETED' }
$verdictDir = Join-Path $test 'verdict'
[void](New-Item -ItemType Directory -Path "$verdictDir\scripts" -Force)
$t = [IO.File]::ReadAllText((Join-Path $chw 'UPDATE.cmd'))
[IO.File]::WriteAllText("$verdictDir\UPDATE.cmd", $t.Replace('"%SystemRoot%\System32\fltmc.exe"', 'ver'), [Text.Encoding]::ASCII)
[IO.File]::WriteAllText("$verdictDir\scripts\update.ps1", 'exit [int]$env:CHW_TEST_EXIT')
# A real console window (hidden): the .cmd writes on it and the text is read back from its screen buffer
[IO.File]::WriteAllText("$verdictDir\screen.ps1", @'
param([string]$Cmd, [string]$Out)
cmd.exe /d /c "`"`"$Cmd`" <nul`""
$code = $LASTEXITCODE
$ui = $Host.UI.RawUI
$area = New-Object Management.Automation.Host.Rectangle(0, 0, ($ui.BufferSize.Width - 1), $ui.CursorPosition.Y)
$cells = $ui.GetBufferContents($area)
$lines = for ($y = 0; $y -lt $cells.GetLength(0); $y++) { (-join $(for ($x = 0; $x -lt $cells.GetLength(1); $x++) { $cells[$y, $x].Character })).TrimEnd() }
[IO.File]::WriteAllText($Out, "exit=$code`r`n" + ($lines -join "`r`n"))
'@)
$ps = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
foreach ($code in 0, 1, 2, 3, 9) {
    $env:CHW_TEST_EXIT = "$code"
    $out = "$verdictDir\screen$code.txt"
    Start-Process $ps -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$verdictDir\screen.ps1`" -Cmd `"$verdictDir\UPDATE.cmd`" -Out `"$out`"" -WindowStyle Hidden -Wait
    $text = "$(if (Test-Path $out) { [IO.File]::ReadAllText($out) })"
    $line = @($text -split "`r`n" | Where-Object { $_ -match '^(UPDATE|NOT )' }) -join ' / '
    [Console]::WriteLine("      console, exit $code shows: $line")
    Check "UPDATE.cmd in a console: exit $code = $($verdicts[$code])" ($text.StartsWith("exit=$code") -and ($line -ceq $verdicts[$code] -or ($code -notin 0, 2 -and $line.StartsWith($verdicts[$code])))) $text
}
Remove-Item Env:CHW_TEST_EXIT

# ---------- 1c. a click in the window must not stop the run: QuickEdit is switched off ----------
[IO.File]::WriteAllText("$verdictDir\mode.ps1", @'
param([string]$Script, [string]$Out)
Add-Type -Namespace ChwTest -Name Mode -MemberDefinition '[DllImport("kernel32.dll")] public static extern System.IntPtr GetStdHandle(int id); [DllImport("kernel32.dll")] public static extern bool GetConsoleMode(System.IntPtr h, out uint mode); [DllImport("kernel32.dll")] public static extern bool SetConsoleMode(System.IntPtr h, uint mode);'
$h = [ChwTest.Mode]::GetStdHandle(-10); $before = [uint32]0; $after = [uint32]0
[void][ChwTest.Mode]::GetConsoleMode($h, [ref]$before)
[void][ChwTest.Mode]::SetConsoleMode($h, [uint32]($before -bor 0xC0))       # QuickEdit on
[void][ChwTest.Mode]::GetConsoleMode($h, [ref]$before)
# the real script in this console; without admin rights it stops at once
& "$PSHOME\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File $Script | Out-Null
[void][ChwTest.Mode]::GetConsoleMode($h, [ref]$after)
[IO.File]::WriteAllText($Out, "$before $after")
'@)
if (-not (Test-ChwAdminHere)) {
    foreach ($n in 'update', 'install-all', 'install') {
        $out = "$verdictDir\mode-$n.txt"
        Start-Process $ps -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$verdictDir\mode.ps1`" -Script `"$chw\scripts\$n.ps1`" -Out `"$out`"" -WindowStyle Hidden -Wait
        $before, $after = [int[]]("$(if (Test-Path $out) { [IO.File]::ReadAllText($out) } else { '0 0' })" -split ' ')
        Check "$n.ps1 switches QuickEdit off and keeps the other console flags" (($before -band 0x40) -and -not ($after -band 0x40) -and ($after -band (-bnot 0xC0)) -eq ($before -band (-bnot 0xC0))) "$before -> $after"
    }
}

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

# ---------- 3b. firewall: a rule that is right stays ----------
function Test-Firewall($Rule, [string]$Protocol = 'TCP', [string]$Port = '3200') {
    $script:FwRule = $Rule; $script:FwLog = @(); $script:FwPort = [pscustomobject]@{ Protocol = $Protocol; LocalPort = $Port }
    function Get-NetFirewallRule { param($Name, $ErrorAction) return $script:FwRule }
    function Get-NetFirewallPortFilter { param($AssociatedNetFirewallRule) return $script:FwPort }
    function Remove-NetFirewallRule { param($Name) $script:FwLog += 'remove'; $script:FwRule = $null }
    function New-NetFirewallRule { param($Name, $DisplayName, $Direction, $Action, $Protocol, $LocalPort, $Profile) $script:FwLog += "new $LocalPort" }
    Set-ChwFirewall 3200
    return $script:FwLog -join ','
}
function New-Rule([string]$Profile = 'Domain, Private', [string]$Enabled = 'True', [string]$Action = 'Allow') { return [pscustomobject]@{ Profile = $Profile; Enabled = $Enabled; Direction = 'Inbound'; Action = $Action } }
Try-Check 'firewall: matching rule is left alone' { (Test-Firewall (New-Rule)) -eq '' }
Try-Check 'firewall: no rule = created' { (Test-Firewall $null) -eq 'new 3200' }
Try-Check 'firewall: other port, profile, protocol, disabled or blocking = made again' {
    (Test-Firewall (New-Rule) 'TCP' '3201') -eq 'remove,new 3200' -and (Test-Firewall (New-Rule 'Public')) -eq 'remove,new 3200' -and (Test-Firewall (New-Rule) 'UDP') -eq 'remove,new 3200' -and
    (Test-Firewall (New-Rule -Enabled 'False')) -eq 'remove,new 3200' -and (Test-Firewall (New-Rule -Action 'Block')) -eq 'remove,new 3200' }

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
    foreach ($f in 'install-all', 'check', 'database', 'install', 'finish', 'backup', 'uninstall', 'update', 'lib\common', 'lib\sql') { Write-ChwText "$ChwRoot\scripts\$f.ps1" '#' }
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

# a service that does not stop: app\ was never moved, so what was stopped is started again
$realStop = ${function:Stop-ChwService}
function Stop-ChwService([string]$Name) { if ($Name -eq 'chr-nexus-api') { throw 'refuses to stop' }; & $realStop $Name }
$m = Install 3201
Check 'service does not stop: program untouched, all services running again' ($m -match 'เปิดกลับ' -and (App-Version) -eq 'v3' -and @($script:Svc.Values | Where-Object { $_ -eq 'Running' }).Count -eq 3 -and -not (Test-Path "$ChwInstallDir\update.pending")) "$m | $($script:Svc.Values -join ',')"
${function:Stop-ChwService} = $realStop
foreach ($n in $ChwServices) { $script:Svc[$n] = 'Running' }

# the NEW program does not stop: what hangs in our folder is ended, then the old version comes back
function New-Sleeper([string]$Dir) {
    [void](New-Item -ItemType Directory -Path $Dir -Force); Copy-Item "$env:SystemRoot\System32\PING.EXE" "$Dir\node.exe" -Force
    return Start-Process "$Dir\node.exe" '-n 60 127.0.0.1' -WindowStyle Hidden -PassThru
}
$foreign = New-Sleeper "$test\other"
$script:Hung = $null
function Stop-ChwService([string]$Name) {
    if ($Name -eq 'chr-nexus-api' -and [IO.File]::ReadAllText("$ChwInstallDir\app\version.txt") -eq 'v4') {
        if (-not $script:Hung) { $script:Hung = New-Sleeper "$ChwInstallDir\hang" }
        throw 'still running after 90 s'
    }
    & $realStop $Name
}
New-Package 'v4'; $script:BrokenVersion = 'v4'
$m = Install 3201
if ($script:Hung) { $script:Hung.Refresh() }; $foreign.Refresh()
Check 'new program does not stop: own leftover ended, old version back and running' ($m -match 'ใส่รุ่นเดิม' -and $m -match 'v3' -and (App-Version) -eq 'v3' -and $script:Hung.HasExited -and -not $foreign.HasExited -and @($script:Svc.Values | Where-Object { $_ -eq 'Running' }).Count -eq 3 -and -not (Test-Path "$ChwInstallDir\update.pending")) "$m | $(App-Version)"
# it cannot be ended: stop there, the good copy and the mark stay
$realLeftover = ${function:Stop-ChwLeftover}
function Stop-ChwLeftover { }
$script:Hung = $null
$m = Install 3201
Check 'new program cannot be ended: good copy and mark stay' ($m -and (App-Version) -eq 'v4' -and [IO.File]::ReadAllText("$ChwInstallDir\app.previous\version.txt") -eq 'v3' -and (Test-Path "$ChwInstallDir\update.pending")) "$m"
foreach ($p in $script:Hung, $foreign) { if ($p -and -not $p.HasExited) { $p.Kill(); [void]$p.WaitForExit(5000) } }
${function:Stop-ChwLeftover} = $realLeftover
${function:Stop-ChwService} = $realStop
$script:BrokenVersion = ''; New-Package 'v3'
$m = Install 3201
Check 'after that a good update works again' (-not $m -and (App-Version) -eq 'v3') $m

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
if ($me -eq 'backup') { $global:ChwBackupFile = 'X:\Backup\stub.bak' }
if ($mode -eq 'unverified') { exit 2 }
if ($mode -eq 'half') { [IO.File]::WriteAllText($env:CHW_TEST_MARK, 'x'); exit 3 }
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

# ---------- 5b. update with stub steps ----------
foreach ($n in 'backup', 'database', 'install') { [IO.File]::WriteAllText("$all\$n.ps1", $stub, (New-Object Text.UTF8Encoding $true)) }
$keepData = $ChwDataDir; $keepInstall = $ChwInstallDir
. (Join-Path $chw 'scripts\update.ps1')
$ChwStepDir = $all
$ChwRoot = Join-Path $test 'package'
$ChwUpdateMutex = "Local\chw-update-test-$PID"
$upd = Join-Path $test 'upd'
$ChwDataDir = Join-Path $upd 'data\CHR-Nexus'
$ChwInstallDir = Join-Path $upd 'install\CHR-Nexus'
function Get-ChwOwnerSids { return @($ChwSidSystem, $ChwSidAdmins, $me) }
function Get-ChwTrustedOwners { return @($ChwSidSystem, $ChwSidAdmins, $me) }
function Get-ChwNewOwner { return $me }
New-Package 'sha2 2026-12-23'
$script:Todo = @(); $script:DbError = ''; $script:Rights = @{}; $script:Web = $true; $script:Asked = @()
function Get-ChwUpdateScripts($Db) { if ($script:DbError) { throw $script:DbError }; return $script:Todo }
function Test-ChwUpdateLogin($Db, [string]$User, [Security.SecureString]$Password) { if ($script:Rights.ContainsKey($User)) { return $script:Rights[$User] }; return '' }
function Get-ChwUrl([string]$Url) { $script:Urls += $Url; if ($script:Web) { return [pscustomobject]@{ Status = 200; Body = '{"ok":true}' } }; return [pscustomobject]@{ Status = 0; Body = '' } }
$script:Say = New-Object Collections.Generic.Queue[object]
function Read-Default { param([string]$Prompt, [string]$Default) $script:Asked += $Prompt; if (-not $script:Say.Count) { throw "unexpected question: $Prompt" }; return $script:Say.Dequeue() }
function Read-Secret { param([string]$Prompt) $script:Asked += $Prompt; return New-Secure $script:Say.Dequeue() }
$ChwHealthSeconds = 1

# settings of the program that runs: the copy in config and the one beside the API
function Write-Running([string]$Server = 'localhost\CHWSERVER2019', [string]$Database = 'CHR-Nexus-CHW-Trial', [string[]]$Where = @('config', 'app')) {
    $text = @{ ConnectionStrings = @{ Main = "Data Source=$Server;Initial Catalog=$Database;User ID=app;Password=$dbSecret" } } | ConvertTo-Json
    foreach ($w in $Where) {
        $file = "$ChwDataDir\config\$ChwSettingsName"; if ($w -ne 'config') { $file = "$ChwInstallDir\$w\api\$ChwSettingsName" }
        [void](New-Item -ItemType Directory -Path (Split-Path -Parent $file) -Force)
        Write-ChwText $file $text
    }
}
$script:Free = 1TB; $script:DbNeed = $null; $script:Firewall = $true
function Get-ChwFreeSpace([string]$Path) { return $script:Free }
function Get-ChwDbBackupNeed($Db) { return $script:DbNeed }
function Test-ChwFirewall([int]$LanPort) { return $script:Firewall }
$env:CHW_TEST_MARK = "$ChwInstallDir\update.pending"
function Run-Update {
    param([object[]]$Say = @('Y'), [string]$Fail = '', [string]$SqlUser = '', $SqlPassword = $null, [switch]$Unattended)
    foreach ($f in 'calls.txt', 'fail.txt') { if (Test-Path "$all\$f") { [IO.File]::Delete("$all\$f") } }
    if ($Fail) { [IO.File]::WriteAllText("$all\fail.txt", $Fail) }
    if (Test-Path "$ChwDataDir\logs") { Get-ChildItem "$ChwDataDir\logs" -Filter 'setup-*' | ForEach-Object { [IO.File]::Delete($_.FullName) } }
    $script:Say.Clear(); foreach ($x in $Say) { $script:Say.Enqueue($x) }
    $script:Asked = @(); $script:Urls = @()
    $code = 1; $shown = ''
    # like the script itself; the screen is read from a transcript around the whole run
    $screen = Join-Path $upd 'screen.log'
    Start-Transcript -LiteralPath $screen | Out-Null
    try { $code = Invoke-ChwUpdate $SqlUser $SqlPassword ([bool]$Unattended) } catch { Write-Bad $_.Exception.Message } finally { Stop-ChwLog }
    $extra = 0; while ($true) { try { Stop-Transcript | Out-Null; $extra++ } catch { break } }
    $shown = [IO.File]::ReadAllText($screen)
    $calls = @(); if (Test-Path "$all\calls.txt") { $calls = @([IO.File]::ReadAllLines("$all\calls.txt")) }
    $logs = ''; if (Test-Path "$ChwDataDir\logs") { $logs = (Get-ChildItem "$ChwDataDir\logs" -Filter 'setup-*' | ForEach-Object { [IO.File]::ReadAllText($_.FullName) }) -join "`n" }
    return [pscustomobject]@{ Code = $code; Calls = $calls; Steps = (@($calls | ForEach-Object { $_.Split(' ')[0] }) -join ','); Shown = $shown; Logs = $logs }
}
[void](New-Item -ItemType Directory -Path $upd -Force)

$r = Run-Update
Check 'update: never installed = use INSTALL-ALL, nothing created' ($r.Code -eq 1 -and $r.Shown -match 'INSTALL-ALL\.cmd' -and -not $r.Calls -and -not (Test-Path $ChwDataDir) -and -not (Test-Path $ChwInstallDir)) $r.Shown
Protect-ConfigFolder "$ChwDataDir\config"
[void](New-Item -ItemType Directory -Path $ChwInstallDir -Force)
Write-ChwText "$ChwInstallDir\VERSION" "sha1 2026-12-20`r`n"
$dbSecret = 'App-Sekret-66'
$dbJson = "{ `"server`": `"localhost\\CHWSERVER2019`", `"database`": `"CHR-Nexus-CHW-Trial`", `"user`": `"app`", `"password`": `"$dbSecret`" }"
$installJson = '{ "address": "192.168.1.20", "name": "CHW-SRV", "port": 3200, "apiPort": 45080, "webPort": 43000 }'
Write-ChwText "$ChwDataDir\config\database.json" $dbJson
$r = Run-Update
Check 'update: install.json missing = use INSTALL-ALL' ($r.Code -eq 1 -and $r.Shown -match 'INSTALL-ALL\.cmd' -and -not $r.Calls) $r.Shown
foreach ($f in 'install.json', 'database.json') {
    Write-ChwText "$ChwDataDir\config\install.json" $installJson
    Write-ChwText "$ChwDataDir\config\$f" "{ `"password`": `"$dbSecret`", oops"
    $r = Run-Update
    Check "update: $f unreadable = stop, content not shown" ($r.Code -eq 1 -and -not $r.Calls -and $r.Shown.Contains($f) -and -not "$($r.Shown)$($r.Logs)".Contains($dbSecret)) $r.Shown
    Write-ChwText "$ChwDataDir\config\database.json" $dbJson
}
Write-ChwText "$ChwDataDir\config\install.json" $installJson
Write-Running

Rename-Item "$ChwRoot\scripts\update.ps1" 'u.ps1'
$r = Run-Update
Rename-Item "$ChwRoot\scripts\u.ps1" 'update.ps1'
Check 'update: package incomplete = stop' ($r.Code -eq 1 -and -not $r.Calls -and $r.Shown -match 'scripts\\update\.ps1') $r.Shown
$script:DbError = 'stub: database not reached'
$r = Run-Update
$script:DbError = ''
Check 'update: database not reached = stop before any step' ($r.Code -eq 1 -and -not $r.Calls -and $r.Shown -match 'database not reached' -and -not $script:Asked) $r.Shown

$r = Run-Update
Check 'update: same day run, no new scripts = backup, install' ($r.Code -is [int] -and $r.Code -eq 0 -and $r.Steps -eq 'backup,install' -and ($r.Calls -join "`n") -ceq "backup | Unattended=True`ninstall | Unattended=True") ($r.Calls -join "`n")
Check 'update: one question, versions, database, address, count' ($script:Asked.Count -eq 1 -and $r.Shown.Contains('sha1 2026-12-20') -and $r.Shown.Contains('sha2 2026-12-23') -and $r.Shown.Contains('CHR-Nexus-CHW-Trial') -and $r.Shown.Contains('localhost\CHWSERVER2019') -and $r.Shown.Contains('http://192.168.1.20:3200') -and $r.Shown -match 'ใหม่\s+0 ') $r.Shown
Check 'update: health check on the installed port, backup place shown' (($script:Urls -join ' ') -match '127\.0\.0\.1:3200/api/health' -and $r.Shown.Contains('X:\Backup\stub.bak'))
Check 'update: steps in the log, no password' ($r.Logs -match 'inside backup' -and $r.Logs -match 'inside install' -and -not "$($r.Logs)$($r.Shown)".Contains($dbSecret))

$script:Todo = @('900_a.sql', '901_b.sql')
$r = Run-Update
Check 'update: new scripts = backup, database, install with the saved server and database' ($r.Code -eq 0 -and $r.Steps -eq 'backup,database,install' -and $r.Calls[1] -ceq 'database | Database=CHR-Nexus-CHW-Trial | SqlServer=localhost\CHWSERVER2019 | Unattended=True' -and $r.Shown -match 'ใหม่\s+2 ') ($r.Calls -join "`n")
$r = Run-Update -Say @() -Unattended
Check 'update: -Unattended asks nothing' ($r.Code -eq 0 -and $r.Steps -eq 'backup,database,install' -and -not $script:Asked) $r.Shown
foreach ($x in '', 'n', 'yes') {
    $r = Run-Update -Say @($x)
    Check "update: answer '$x' = nothing done, exit 1" ($r.Code -eq 1 -and -not $r.Calls -and $r.Shown -match 'ยกเลิก') $r.Shown
}

foreach ($mode in 'code', 'throw', 'noexit') {
    $r = Run-Update -Fail "backup $mode"
    Check "update: backup fails ($mode) = stop, database and program untouched" ($r.Code -eq 1 -and $r.Steps -eq 'backup' -and $r.Shown -match 'สำรองข้อมูลไม่สำเร็จ') "$($r.Steps) $($r.Shown)"
    $r = Run-Update -Fail "database $mode"
    Check "update: database fails ($mode) = program untouched, says UPDATE.cmd and the .bak" ($r.Code -eq 1 -and $r.Steps -eq 'backup,database' -and $r.Shown -match 'รุ่นเดิมยังไม่ถูกแตะ' -and $r.Shown -match 'UPDATE\.cmd' -and $r.Shown.Contains('X:\Backup\stub.bak')) "$($r.Steps) $($r.Shown)"
    $r = Run-Update -Fail "install $mode"
    Check "update: install fails ($mode) = old version answers, database not rolled back, .bak" ($r.Code -eq 1 -and $r.Steps -eq 'backup,database,install' -and $r.Shown -match 'รุ่นเดิม \(sha1 2026-12-20\)' -and $r.Shown -match 'ไม่ย้อนกลับ' -and $r.Shown.Contains('X:\Backup\stub.bak')) "$($r.Steps) $($r.Shown)"
}
$r = Run-Update -Fail 'backup unverified'
Check 'update: backup not verified = goes on with a note, exit 2' ($r.Code -eq 2 -and $r.Steps -eq 'backup,database,install' -and $r.Shown -match 'ยังไม่ได้ตรวจ') "$($r.Code) $($r.Steps)"
$script:Web = $false
$r = Run-Update
Check 'update: web does not answer after install = exit 1' ($r.Code -eq 1 -and $r.Shown -match 'เว็บไม่ตอบ' -and $r.Shown -notmatch 'อัปเดตเสร็จแล้ว') $r.Shown
$r = Run-Update -Fail 'install code'
Check 'update: install fails and nothing answers = says so, not "old version works"' ($r.Code -eq 1 -and $r.Shown -match 'เว็บยังไม่ตอบ' -and $r.Shown -notmatch 'ยังใช้งานได้') $r.Shown
$script:Web = $true

# the Windows login lacks the rights
$script:Rights = @{ '' = 'stub: no rights' }
$r = Run-Update -Say @('sa', $sqlSecret, 'Y')
Check 'update: missing rights = SQL login asked once, then Y; it reaches backup and database' ($r.Code -eq 0 -and $script:Asked.Count -eq 3 -and $r.Calls[0] -ceq "backup | SqlPassword=secure:$sqlSecret | SqlUser=sa | Unattended=True" -and $r.Calls[1] -match 'SqlUser=sa' -and $r.Calls[2] -ceq 'install | Unattended=True') ($r.Calls -join "`n")
Check 'update: SQL password not in any log' (-not "$($r.Logs)$($r.Shown)".Contains($sqlSecret))
$r = Run-Update -Say @('')
Check 'update: missing rights, no login given = nothing done' ($r.Code -eq 1 -and -not $r.Calls) $r.Shown
$script:Rights['bad'] = 'stub: wrong password'
$r = Run-Update -Say @('bad', 'x')
Check 'update: wrong SQL login = stop before the backup' ($r.Code -eq 1 -and -not $r.Calls -and $r.Shown -match 'wrong password' -and $script:Asked.Count -eq 2) $r.Shown
$r = Run-Update -Say @() -Unattended
Check 'update: missing rights with -Unattended = stop, no question' ($r.Code -eq 1 -and -not $r.Calls -and -not $script:Asked) $r.Shown
$r = Run-Update -Say @() -Unattended -SqlUser sa -SqlPassword (New-Secure $sqlSecret)
Check 'update: -SqlUser given = used' ($r.Code -eq 0 -and $r.Calls[1] -match 'SqlUser=sa') ($r.Calls -join "`n")
$script:Todo = @()
$r = Run-Update
Check 'update: no new scripts = rights not needed, no login question' ($r.Code -eq 0 -and $script:Asked.Count -eq 1 -and $r.Steps -eq 'backup,install') $r.Shown
$script:Rights = @{}

Write-ChwText "$ChwInstallDir\VERSION" "sha9 2027-01-05`r`n"
$r = Run-Update -Say @('n')
Check 'update: older package = warning before the question' ($r.Code -eq 1 -and $r.Shown -match '2026-12-23 เก่ากว่า 2027-01-05') $r.Shown
Write-ChwText "$ChwInstallDir\VERSION" "sha2 2026-12-23`r`n"
$r = Run-Update
Check 'update: same version = repair, allowed' ($r.Code -eq 0 -and $r.Shown -match 'ซ่อม' -and $r.Shown -notmatch 'เก่ากว่า') $r.Shown
$r = Run-Update
Check 'update: run again from the same folder' ($r.Code -eq 0 -and $r.Steps -eq 'backup,install') $r.Shown

$other = [PowerShell]::Create()
[void]$other.AddScript('param($n) $script:m = New-Object Threading.Mutex($false, $n); [void]$script:m.WaitOne(0)').AddArgument($ChwUpdateMutex)
$space = [RunspaceFactory]::CreateRunspace(); $space.ThreadOptions = 'ReuseThread'; $space.Open(); $other.Runspace = $space
[void]$other.Invoke()
$r = Run-Update
Check 'update: a second window at the same time does nothing' ($r.Code -eq 1 -and -not $r.Calls) $r.Shown
$other.Commands.Clear(); [void]$other.AddScript('$script:m.ReleaseMutex(); $script:m.Dispose()').Invoke(); $other.Dispose(); $space.Dispose()

# 1: English beside the Thai at the question and at the end
$r = Run-Update
Check 'update: normal run on the site values = exactly one question, exit 0' ($r.Code -eq 0 -and $script:Asked.Count -eq 1 -and $r.Steps -eq 'backup,install') "$($r.Code) $($r.Shown)"
Check 'update: English at the question, the warning and the end' ("$($script:Asked)" -match 'Type Y' -and $r.Shown -match 'DO NOT CLICK' -and $r.Shown -match 'UPDATE FINISHED') $r.Shown

# 2: the running program uses another database than database.json
function Test-Stopped([string]$Name) {
    $r = Run-Update
    Check "update: $Name = stop, nothing changed" ($r.Code -eq 1 -and -not $r.Calls -and -not $script:Asked -and $r.Shown -match 'INSTALL-ALL\.cmd' -and -not "$($r.Shown)$($r.Logs)".Contains($dbSecret)) "$($r.Code) $($r.Calls) $($r.Shown)"
    return $r
}
Write-ChwText "$ChwDataDir\config\database.json" $dbJson.Replace('CHR-Nexus-CHW-Trial', 'CHR-Nexus-CHW')
$r = Test-Stopped 'database.json names the real database, the program runs on the trial'
Check 'update: both databases are named' ($r.Shown -match 'CHR-Nexus-CHW-Trial' -and $r.Shown -match 'CHR-Nexus-CHW(?![-\w])') $r.Shown
Write-Running -Database 'CHR-Nexus-CHW' -Where 'config'
[void](Test-Stopped 'only the copy beside the API differs')
Write-Running; Write-Running -Database 'CHR-Nexus-CHW' -Where 'app'
[void](Test-Stopped 'only the copy in config differs')
Write-ChwText "$ChwDataDir\config\database.json" $dbJson
foreach ($s in 'otherhost\CHWSERVER2019', 'localhost\SQLEXPRESS', 'localhost', 'localhost\CHWSERVER2019,1500') {
    Write-Running -Server $s
    [void](Test-Stopped "running server '$s'")
}
foreach ($s in 'LOCALHOST\chwserver2019', '.\CHWSERVER2019', "$env:COMPUTERNAME\CHWSERVER2019", '(local)\CHWSERVER2019', 'tcp:127.0.0.1\CHWSERVER2019') {
    Write-Running -Server $s -Database 'chr-nexus-chw-trial'
    $r = Run-Update
    Check "update: same server written '$s' = no false stop" ($r.Code -eq 0 -and $r.Steps -eq 'backup,install') $r.Shown
}
foreach ($w in 'config', 'app') {
    Write-Running
    $file = "$ChwDataDir\config\$ChwSettingsName"; if ($w -eq 'app') { $file = "$ChwInstallDir\app\api\$ChwSettingsName" }
    Write-ChwText $file "{ `"password`": `"$dbSecret`", oops"
    [void](Test-Stopped "settings ($w) unreadable")
    [IO.File]::Delete($file)
    [void](Test-Stopped "settings ($w) missing")
    Write-Running
    [void](Invoke-ChwNative $icacls @($file, '/grant', '*S-1-5-32-545:(M)'))
    [void](Test-Stopped "settings ($w) writable for users")
    [IO.File]::Delete($file)
}
# an update that was cut off: app.previous is the good copy
Write-Running; Write-Running -Database 'CHR-Nexus-CHW' -Where 'app'; Write-Running -Where 'app.previous'
Write-ChwText "$ChwDataDir\config\$ChwSettingsName" ([IO.File]::ReadAllText("$ChwInstallDir\app.previous\api\$ChwSettingsName"))
Write-ChwText "$ChwInstallDir\update.pending" 'x'
$r = Run-Update
Check 'update: cut off update = the good copy in app.previous is compared, update goes on' ($r.Code -eq 0) $r.Shown
[IO.File]::Delete("$ChwInstallDir\update.pending")
[IO.Directory]::Delete("$ChwInstallDir\app.previous", $true)
Write-Running

# 3: disk space, before the question and the backup
$script:Free = 100MB
$r = Run-Update
Check 'update: too little free space = stop before the question' ($r.Code -eq 1 -and -not $r.Calls -and -not $script:Asked -and $r.Shown -match 'พื้นที่ว่างไม่พอ') $r.Shown
[void](New-Item -ItemType Directory -Path "$ChwDataDir\storage\CHR-Nexus-CHW-Trial" -Force)
[IO.File]::WriteAllBytes("$ChwDataDir\storage\CHR-Nexus-CHW-Trial\big.bin", (New-Object byte[] 3MB))
$script:Free = 501MB
$r = Run-Update
Check 'update: the ZIP of the storage folder is counted' ($r.Code -eq 1 -and -not $r.Calls) $r.Shown
[IO.File]::Delete("$ChwDataDir\storage\CHR-Nexus-CHW-Trial\big.bin")
$r = Run-Update
Check 'update: the same space is enough without that file' ($r.Code -eq 0) $r.Shown
$script:Free = 2GB
$script:DbNeed = @{ Folder = "$([IO.Path]::GetPathRoot($ChwInstallDir))Backup"; Bytes = 10GB }
$r = Run-Update
Check 'update: database backup on the same drive is counted' ($r.Code -eq 1 -and -not $r.Calls -and $r.Shown -match 'พื้นที่ว่างไม่พอ') $r.Shown
$script:DbNeed = @{ Folder = 'Q:\Backup'; Bytes = 10GB }
$r = Run-Update
Check 'update: database backup on another drive is not counted' ($r.Code -eq 0) $r.Shown
$script:Free = 1TB; $script:DbNeed = $null

# 4: "old version" only when it is proven
$script:Todo = @()
$r = Run-Update -Fail 'install half'
Check 'update: install left app\ unproven = no claim of the old version' ($r.Code -eq 1 -and $r.Shown -notmatch 'รุ่นเดิม \(sha' -and $r.Shown -match 'เว็บตอบ' -and $r.Shown -match 'UPDATE\.cmd อีกครั้ง') $r.Shown
[IO.File]::Delete("$ChwInstallDir\update.pending")

# 5: the firewall rule is there after the update
$script:Firewall = $false
$r = Run-Update
Check 'update: firewall rule missing = message and exit 3' ($r.Code -eq 3 -and $r.Shown -match 'firewall' -and $r.Shown -notmatch 'UPDATE FINISHED') "$($r.Code) $($r.Shown)"
$r = Run-Update -Fail 'backup unverified'
Check 'update: firewall rule missing and backup not verified = both said, exit 3' ($r.Code -eq 3 -and $r.Shown -match 'firewall' -and $r.Shown.Contains('รัน BACKUP.cmd อีกครั้ง')) "$($r.Code) $($r.Shown)"
$script:Firewall = $true

# the real scripts must know every parameter that update hands over
$script:Todo = @('900_a.sql'); $script:Rights = @{ '' = 'stub' }
$r = Run-Update -Say @('sa', 'x', 'Y')
foreach ($line in $r.Calls) {
    $n, $rest = $line -split ' \| '
    $known = (Get-Command (Join-Path $chw "scripts\$n.ps1")).Parameters
    $unknown = $rest | ForEach-Object { $_.Split('=')[0] } | Where-Object { -not $known.ContainsKey($_) }
    Check "update: $n.ps1 accepts the parameters it gets" (-not $unknown) "$unknown"
}
$ChwDataDir = $keepData; $ChwInstallDir = $keepInstall
Remove-Item Env:CHW_TEST_MARK

# ---------- 5c. the build refuses modified tracked files ----------
# A throw-away repository in the temp folder with the parts that -AssembleOnly needs and a tiny stand-in payload
$br = Join-Path ([IO.Path]::GetTempPath()) ('chw-build-test-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
function Invoke-TestGit { Invoke-ChwNative 'git' (@("--git-dir=$br\.git", "--work-tree=$br", '-c', 'user.name=test', '-c', 'user.email=test@localhost', '-c', 'core.autocrlf=false') + $args) }
try {
    foreach ($d in 'scripts', 'installer', 'database\nexus', 'database\install') { [void](New-Item -ItemType Directory -Path "$br\$d" -Force) }
    Copy-Item "$repo\scripts\build-chw-package.ps1" "$br\scripts"
    Copy-Item "$repo\installer\chw" "$br\installer" -Recurse
    Copy-Item "$repo\database\install\*.sql" "$br\database\install"
    foreach ($s in (Read-ChwJson "$repo\installer\chw\scripts\db-order.json").scripts) { Copy-Item "$repo\database\nexus\$($s.file)" "$br\database\nexus" }
    Write-ChwText "$br\.gitignore" "dist/`n"
    $init = Invoke-ChwNative 'git' @('init', '-q', $br)
    [void](Invoke-TestGit add -A)
    $c = Invoke-TestGit commit -q -m test
    $head = (Invoke-TestGit rev-parse --short HEAD).Output.Trim()
    $pay = "$br\dist\chw-build\payload"
    foreach ($f in 'app\api\CHR.Nexus.Api.exe', 'app\web\server.js', 'app\node\node.exe', 'app\caddy\caddy.exe', 'app\caddy\Caddyfile', 'services\WinSW-x64.exe', 'services\chr-nexus-api.xml', 'services\chr-nexus-web.xml', 'services\chr-nexus-caddy.xml', 'notices\a.txt') {
        [void](New-Item -ItemType Directory -Path (Split-Path -Parent "$pay\$f") -Force)
        Write-ChwText "$pay\$f" 'x'
    }
    Write-ChwText "$pay\VERSION" "$head 2026-12-23`r`n"
    function Invoke-Build([string[]]$More) {
        $r = Invoke-ChwNative $ps (@('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "$br\scripts\build-chw-package.ps1", '-AssembleOnly') + $More)
        $pkg = @(Get-ChildItem "$br\dist\chw-package" -Directory -ErrorAction SilentlyContinue)
        $version = ''; if ($pkg.Count) { $version = [IO.File]::ReadAllText("$($pkg[0].FullName)\VERSION").Trim() }
        $result = [pscustomobject]@{ Code = $r.ExitCode; Output = $r.Output; Name = "$($pkg.Name)"; Version = $version }
        if ($pkg.Count) { [IO.Directory]::Delete("$br\dist\chw-package", $true) }
        return $result
    }
    Write-ChwText "$br\untracked.txt" 'x'
    $b = Invoke-Build
    Check 'build: clean tracked files (untracked ones ignored) = package with UPDATE.cmd, sha as before' ($b.Code -eq 0 -and $b.Version -ceq "$head 2026-12-23" -and $b.Name -like "CHR-Nexus-CHW-$head-*" -and $b.Output -notmatch 'HEAD is') $b.Output
    [IO.File]::AppendAllText("$br\installer\chw\INSTALL-GUIDE.html", "`n")
    $b = Invoke-Build
    Check 'build: modified tracked file = refused, no package' ($b.Code -ne 0 -and -not $b.Name -and $b.Output -match 'AllowDirty') $b.Output
    $b = Invoke-Build @('-AllowDirty')
    Check 'build: -AllowDirty marks VERSION and the name with -dirty, head comparison still works' ($b.Code -eq 0 -and $b.Version -ceq "$head-dirty 2026-12-23" -and $b.Name -like "CHR-Nexus-CHW-$head-dirty-*" -and $b.Output -notmatch 'HEAD is') "$($b.Version) $($b.Name) $($b.Output)"
    Try-Check 'update reads the date of a -dirty version' { (Get-ChwVersionDate "$head-dirty 2026-12-23") -eq '2026-12-23' }
} finally {
    if (Test-Path -LiteralPath $br) {
        Get-ChildItem -LiteralPath $br -Recurse -File -Force | ForEach-Object { $_.Attributes = 'Normal' }     # git objects are read-only
        [IO.Directory]::Delete($br, $true)
    }
}

# ---------- 6. the scripts themselves, without admin rights ----------
if (-not (Test-ChwAdmin)) {
    foreach ($n in 'install', 'uninstall', 'install-all', 'update') {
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
