<#
  Tests of sql.ps1, stores.ps1, database.ps1, finish.ps1 and backup.ps1. No SQL Server, no admin rights, no Pester.
    powershell -NoProfile -ExecutionPolicy Bypass -File installer\chw\tests\sql.tests.ps1
  Works on a copy of the package layout in a temp folder and talks only to stubs on 127.0.0.1 (stubs.cs).
#>
$ErrorActionPreference = 'Stop'
$clock = [Diagnostics.Stopwatch]::StartNew()
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$src = Join-Path $repo 'installer\chw\scripts'
$script:pass = 0; $script:fail = 0
function Check([string]$Name, $Ok, [string]$Detail) {
    if ($Ok) { $script:pass++ } else { $script:fail++; Write-Host "FAIL $Name  $Detail" -ForegroundColor Red }
}
function Get-Failure([scriptblock]$Do) { try { [void](& $Do) } catch { return $_.Exception.Message }; return '' }
function global:New-Secret([string]$Text) { $s = New-Object Security.SecureString; foreach ($c in $Text.ToCharArray()) { $s.AppendChar($c) }; return $s }
function global:Get-TestAnswer([string]$Prompt) { if (-not $global:Answers.Count) { throw "unexpected question: $Prompt" }; $a = $global:Answers[0]; $global:Answers.RemoveAt(0); return $a }

# ---------- parser and encoding ----------
foreach ($f in 'lib\sql.ps1', 'lib\stores.ps1', 'database.ps1', 'finish.ps1', 'backup.ps1', 'update.ps1') {
    $tokens = $null; $errors = $null
    [void][Management.Automation.Language.Parser]::ParseFile((Join-Path $src $f), [ref]$tokens, [ref]$errors)
    Check "parse $f" (-not $errors) "$errors"
    $b = [IO.File]::ReadAllBytes((Join-Path $src $f))
    Check "BOM $f" ($b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF)
}

# ---------- package copy ----------
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('chw-sql-tests-' + [Guid]::NewGuid().ToString('N'))
$scripts = Join-Path $tmp 'scripts'
New-Item -ItemType Directory -Force "$scripts\lib", "$tmp\db\install", "$tmp\db\later" | Out-Null
Copy-Item "$src\*.ps1", "$src\db-order.json" $scripts
Copy-Item "$src\lib\*.ps1" "$scripts\lib"
Copy-Item "$repo\database\install\*.sql" "$tmp\db\install"
$order = @(([IO.File]::ReadAllText("$src\db-order.json") | ConvertFrom-Json).scripts)
foreach ($s in $order) { Copy-Item "$repo\database\nexus\$($s.file)" "$tmp\db\later" }
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'stubs.cs'))) -ReferencedAssemblies System, System.Core

# The copy gets: own data folder, current user as owner, no admin check, answers from a list, plain TDS to the stub
[IO.File]::AppendAllText("$scripts\lib\common.ps1", @'

$ChwDataDir = $global:TestData; $ChwInstallDir = $global:TestInstall
function Get-ChwOwnerSids { return @($ChwSidSystem, $ChwSidAdmins, [Security.Principal.WindowsIdentity]::GetCurrent().User.Value) }
function Test-ChwAdmin { return $true }
function Get-ChwNewOwner { return [Security.Principal.WindowsIdentity]::GetCurrent().User.Value }
function Get-ChwTrustedOwners { return Get-ChwOwnerSids }
function Read-Default { param([string]$Prompt, [string]$Default) $a = Get-TestAnswer $Prompt; if ($a) { return $a }; return $Default }
function Read-Secret { param([string]$Prompt) return New-Secret (Get-TestAnswer $Prompt) }
'@)
[IO.File]::AppendAllText("$scripts\lib\sql.ps1", @'

function New-ChwSqlConnection { param($Server, $Database, $User, $Password)
    if (-not $User) { $User = 'WIN'; $Password = New-Secret 'win' }
    $p = $Password.Copy(); $p.MakeReadOnly()
    New-Object Data.SqlClient.SqlConnection("Data Source=tcp:127.0.0.1,$($global:Sql.Port);Initial Catalog=$Database;Encrypt=False;Pooling=False;Connect Timeout=5", (New-Object Data.SqlClient.SqlCredential($User, $p)))
}
'@)
$finish = [IO.File]::ReadAllText("$scripts\finish.ps1")
[IO.File]::WriteAllText("$scripts\finish.ps1", $finish.Replace('$ChwWaitSeconds = 90', '$ChwWaitSeconds = 2'), (New-Object Text.UTF8Encoding $true))

$admin = 'Adm1n-Secret#77'
function Reset-Test {
    if ($global:Sql) { $global:Sql.Stop() }
    if ($global:Api) { $global:Api.Stop() }
    $global:Sql = New-Object FakeSql; $global:Api = New-Object FakeApi
    $global:Sql.Api = $global:Api; $global:Api.Password = $admin
    $global:Sql.Logins['WIN'] = 'win'; $global:Sql.Logins['sa'] = 'x'
    $id = [Guid]::NewGuid().ToString('N')
    $global:TestData = "$tmp\data-$id"; $global:TestInstall = "$tmp\install-$id"
    $global:Answers = New-Object Collections.ArrayList
}
# Runs a script like install-all.ps1 does. Exit code in $script:code, everything shown in $script:out.
function Invoke-Script([string]$Name, [hashtable]$Parameters = @{}) {
    $global:LASTEXITCODE = $null
    $script:out = (& "$scripts\$Name" @Parameters *>&1 | ForEach-Object { "$_" }) -join "`n"
    $script:code = $global:LASTEXITCODE
}
function Get-Changes { return @($global:Sql.Log | Where-Object { $_ -match '(?i)CREATE (DATABASE|TABLE|LOGIN|USER)|INSERT INTO|ALTER ROLE|sysname = N' }) }
function Get-Logs { return (Get-ChildItem "$global:TestData\logs" | ForEach-Object { [IO.File]::ReadAllText($_.FullName) }) -join '' }

try {
    . "$src\lib\common.ps1"
    . "$src\lib\sql.ps1"

    # ---------- splitter ----------
    $files = @(Get-ChildItem "$tmp\db\install", "$tmp\db\later" -Filter *.sql)
    Check '31 sql files' ($files.Count -eq 31) $files.Count
    $total = 0; $committed = 0
    foreach ($f in $files) {
        $o = @($order | Where-Object { $_.file -eq $f.Name })
        $commit = [bool]($o.Count -and $o[0].commit)
        $text = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
        $b = @(Get-ChwSqlBatches -Path $f.FullName -Commit:$commit)
        $total += $b.Count
        Check "batches $($f.Name)" ($b.Count -eq [CountBatches]::Of($text)) "$($b.Count) / $([CountBatches]::Of($text))"
        # nothing else may change: put GO lines and commands aside and compare the rest
        $strip = { param($t) ($t -replace '(?im)^[ \t]*(GO|:on error exit)[ \t]*(?=\r?$)', '') -replace '\s+', '' }
        $want = & $strip $text
        if ($commit) {
            $committed++
            Check "commit line once $($f.Name)" ([regex]::Matches($text, 'DECLARE @Commit BIT = 0;').Count -eq 1)
            $want = $want.Replace('DECLARE@CommitBIT=0;', 'DECLARE@CommitBIT=1;')
            Check "refused without -Commit $($f.Name)" ((Get-Failure { Get-ChwSqlBatches -Path $f.FullName }) -match '@Commit')
        } else { Check "refused with -Commit $($f.Name)" ((Get-Failure { Get-ChwSqlBatches -Path $f.FullName -Commit }) -match 'exactly once') }
        Check "text unchanged $($f.Name)" ((& $strip (($b | ForEach-Object { $_.Sql }) -join '')) -ceq $want)
    }
    $t = "SELECT 1`r`ngo`r`n/* a /* GO`r`nGO`r`n*/ GO`r`n*/`r`nSELECT 'x''`r`nGO`r`n' -- it's`r`n:on error exit`r`nGo -- end`r`nSELECT [a]]`r`nGO`r`n]"
    $b = @(Split-ChwSql -Text $t)
    Check 'GO in comment, string, name' ($b.Count -eq 3) $b.Count
    Check 'line numbers' (($b | ForEach-Object { $_.Line }) -join ',' -eq '1,2,11') (($b | ForEach-Object { $_.Line }) -join ',')
    foreach ($bad in "SELECT 'x", '/* x', ':r other.sql', "SELECT 1`nGO 5") { Check "refused: $bad" (Get-Failure { Split-ChwSql -Text $bad }) }
    foreach ($bad in 'SELECT 1', '-- DECLARE @Commit BIT = 0;', 'DECLARE @Commit BIT = 0; DECLARE @Commit BIT = 0;', 'DECLARE  @Commit bit = 0;', "DECLARE @Commit BIT = 0;`nDECLARE @commit INT;") {
        Check "commit refused: $bad" (Get-Failure { Split-ChwSql -Text $bad -Commit })
    }

    # ---------- check conditions: each one must depend on something its own script creates and nothing before it has ----------
    $before = [IO.File]::ReadAllText("$tmp\db\install\10_schema.sql")
    foreach ($s in $order) {
        $text = [IO.File]::ReadAllText("$tmp\db\later\$($s.file)")
        $new = 0
        foreach ($m in [regex]::Matches($s.check, "OBJECT_ID\(N'([\w.]+)', N'U'\)")) {
            $n = 'CREATE TABLE ' + [regex]::Escape($m.Groups[1].Value) + '\b'
            if ($text -match $n -and $before -notmatch $n) { $new++ } else { Check "check $($s.file) $($m.Value)" $false }
        }
        foreach ($m in [regex]::Matches($s.check, "COL_LENGTH\(N'([\w.]+)', N'(\w+)'\)")) {
            $add = '(?s)ALTER TABLE ' + [regex]::Escape($m.Groups[1].Value) + '\s+ADD\b[^;]*?\b' + $m.Groups[2].Value + '\s+(N?VARCHAR|FLOAT|INT|BIT|DECIMAL|DATETIME2)'
            if ($text -match $add -and $before -notmatch $add) { $new++ } else { Check "check $($s.file) $($m.Value)" $false }
        }
        foreach ($m in [regex]::Matches($s.check, "LIKE N'%(\w+)%'")) { if ($text.Contains($m.Groups[1].Value)) { $new++ } }
        if ($s.check -match "'script191'") { $new++ }
        Check "check $($s.file)" $new
        $before += $text
    }

    # ---------- connection ----------
    $c = New-ChwSqlConnection -Server 'x\y' -Database 'CHR-Nexus-CHW' -User 'u' -Password (New-Secret $admin)
    Check 'connection string' ($c.ConnectionString -match 'Encrypt=True' -and $c.ConnectionString -match 'TrustServerCertificate=True' -and $c.ConnectionString -match 'Pooling=False' -and -not $c.ConnectionString.Contains($admin)) $c.ConnectionString
    Check 'Windows login' ((New-ChwSqlConnection -Server x -Database master).ConnectionString -match 'Integrated Security=True')
    foreach ($n in 'CHR-Nexus', 'CHR-Nexus-Test', 'chr-nexus-chw', 'CHR-Nexus-CHW]', "CHR-Nexus-CHW`n", 'CHR-Nexus-CHW x', '') { Check "name refused $n" (-not (Test-ChwDatabaseName $n)) }
    foreach ($n in 'CHR-Nexus-CHW', 'CHR-Nexus-CHW-Trial', 'CHR-Nexus-CHW2') { Check "name accepted $n" (Test-ChwDatabaseName $n) }
    foreach ($n in 'localhost', '.', '.\SQLEXPRESS', 'tcp:127.0.0.1,1433', "$env:COMPUTERNAME\X") { Check "local $n" (Test-ChwLocalServer $n) }
    foreach ($n in 'OTHER-PC', '203.0.113.9,1433') { Check "remote $n" (-not (Test-ChwLocalServer $n)) }

    # ---------- errors through the real SqlClient ----------
    Reset-Test
    . "$scripts\lib\sql.ps1"          # the copy that talks to the stub
    $one = "$tmp\one.sql"; [IO.File]::WriteAllText($one, "SELECT 1`r`nGO`r`nSELECT '`$(Secret)'`r`nGO`r`n")
    foreach ($case in @{ R = 'error'; Bad = 1 }, @{ R = 'rows|error|rows'; Bad = 1 }, @{ R = 'print|rows|rows|error'; Bad = 1 }, @{ R = 'print|rows|print'; Bad = 0 }) {
        $global:Sql.BatchReply = $case.R; $global:Sql.ErrorText = "text $admin"
        $c = Open-ChwSql -Server localhost -Database master
        $shown = ''; $why = ''
        try { $shown = (Invoke-ChwSqlFile -Connection $c -Path $one -Variables @{ Secret = (New-Secret $admin) } 6>&1 | Out-String) } catch { $why = $_.Exception.Message } finally { $c.Dispose() }
        Check "error seen: $($case.R)" ([bool]$why -eq [bool]$case.Bad) $why
        Check "secret masked: $($case.R)" (-not "$why$shown".Contains($admin) -and "$why$shown".Contains('***')) "$why$shown"
    }
    $global:Sql.BatchReply = $null
    $c = Open-ChwSql -Server localhost -Database master
    Check 'missing variable refused' ((Get-Failure { Invoke-ChwSqlFile -Connection $c -Path $one }) -match 'Secret has no value')
    $c.Dispose()

    # ---------- database.ps1: new database without questions ----------
    $new = @{ SqlServer = 'localhost'; Database = 'CHR-Nexus-CHW'; AdminUser = 'admin'; AdminPassword = (New-Secret $admin); Unattended = $true }
    Reset-Test
    Invoke-Script 'database.ps1' $new
    Check 'new: exit 0' ($code -eq 0) $out
    Check 'new: 26 scripts in order' (($global:Sql.Done -join '|') -ceq ((@('BASE') + @($order | ForEach-Object { $_.file })) -join '|'))
    Check 'new: committed' (@($global:Sql.Log | Where-Object { $_ -cmatch 'DECLARE @Commit BIT = 1;' }).Count -eq $committed -and -not @($global:Sql.Log | Where-Object { $_ -cmatch '(?m)^DECLARE @Commit BIT = 0;' }).Count)
    Check 'new: nothing dropped' (-not @($global:Sql.Log | Where-Object { $_ -match '(?i)DROP\s+(DATABASE|LOGIN|USER|TABLE \w)' }).Count) (@($global:Sql.Log | Where-Object { $_ -match '(?i)DROP\s+(DATABASE|LOGIN|USER|TABLE \w)' })[0])
    $file = "$global:TestData\config\database.json"
    $json = Read-ChwJson $file
    Check 'new: database.json' ($json.server -eq 'localhost' -and $json.database -ceq 'CHR-Nexus-CHW' -and $json.user -eq 'chrnexus_chw_app' -and $json.trustServerCertificate -eq $true -and $global:Sql.Logins['chrnexus_chw_app'] -ceq $json.password)
    $sids = @((Get-Item "$global:TestData\config").GetAccessControl().GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]) | ForEach-Object { $_.IdentityReference.Value })
    Check 'new: config folder closed' (-not @($sids | Where-Object { $_ -notin 'S-1-5-18', 'S-1-5-32-544', [Security.Principal.WindowsIdentity]::GetCurrent().User.Value }).Count) "$sids"
    $logs = Get-Logs
    Check 'new: no password in log' ($logs.Contains('204_Kanban_SubZone.sql') -and -not "$logs$out".Contains($admin) -and -not "$logs$out".Contains($json.password)) "log length $($logs.Length)"
    Check 'local server: no certificate note' ($out -notmatch 'ใบรับรอง')
    $global:SqlSent = @($global:Sql.Log)

    $n = $global:Sql.Done.Count; $global:Sql.Log.Clear()
    Invoke-Script 'database.ps1' $new
    Check 'again: exit 0, no change' ($code -eq 0 -and $global:Sql.Done.Count -eq $n -and -not @(Get-Changes | Where-Object { $_ -notmatch 'MaxMinFormulas' }).Count) $out
    Check 'again: database.json kept' ((Read-ChwJson $file).password -ceq $json.password)

    # the first one was the trial: the real database gets its own login, the trial keeps the old one
    $global:Sql.Db = $null; $global:Sql.Marker = $false; $global:Sql.Done.Clear()
    $q = $new.Clone(); $q.Database = 'CHR-Nexus-CHW-Real'
    Invoke-Script 'database.ps1' $q
    $j2 = Read-ChwJson $file
    Check 'second database: own login' ($code -eq 0 -and $j2.user -eq 'chrnexus_chw_app2' -and $j2.database -eq 'CHR-Nexus-CHW-Real' -and $global:Sql.Logins['chrnexus_chw_app2'] -ceq $j2.password -and $out -match 'chrnexus_chw_app2') $out
    Check 'second database: trial login untouched' ($global:Sql.Logins['chrnexus_chw_app'] -ceq $json.password)
    $global:Sql.Db = 'CHR-Nexus-CHW'
    Invoke-Script 'database.ps1' $new
    Check 'back to the trial: its own login again' ($code -eq 0 -and (Read-ChwJson $file).user -eq 'chrnexus_chw_app' -and (Read-ChwJson $file).password -ceq $json.password -and $global:Sql.Logins.Count -eq 4) $out

    # stop right after CREATE LOGIN: the next run knows the password
    Reset-Test
    $global:Sql.ErrorOn = 'CREATE USER'
    Invoke-Script 'database.ps1' $new
    $made = $global:Sql.Logins['chrnexus_chw_app']
    Check 'stop after CREATE LOGIN' ($code -eq 1 -and $made) $out
    $global:Sql.ErrorOn = $null
    Invoke-Script 'database.ps1' $new
    $j = Read-ChwJson "$global:TestData\config\database.json"
    Check 'next run uses that login' ($code -eq 0 -and $j.user -eq 'chrnexus_chw_app' -and $j.password -ceq $made -and $global:Sql.Logins['chrnexus_chw_app'] -ceq $made -and $global:Sql.Logins.Count -eq 3) $out

    # a script without effect stops, the next run goes on there
    Reset-Test
    $global:Sql.FailCheck = 'Master.ModelItems'
    $q = $new.Clone(); $q.SqlServer = 'OTHER-PC'
    Invoke-Script 'database.ps1' $q
    Check 'no effect: stops' ($code -eq 1 -and $global:Sql.Done[-1] -eq '172a_System_Pins_Schema.sql' -and $out -match '174_Model_Items') $out
    Check 'other computer: one certificate note' ([regex]::Matches($out, 'ใบรับรอง').Count -eq 1) $out
    $global:Sql.FailCheck = $null
    Invoke-Script 'database.ps1' $q
    Check 'resume: complete, no second base' ($code -eq 0 -and $global:Sql.Done.Count -eq 27 -and @($global:Sql.Log | Where-Object { $_ -match 'DECLARE @n sysname = N' }).Count -eq 1) $out

    # a database installed with the first package (24 later scripts) gets only the two new ones
    Reset-Test
    $orderFile = "$scripts\db-order.json"; $orderText = [IO.File]::ReadAllText($orderFile)
    $first = $orderText | ConvertFrom-Json; $first.scripts = @($first.scripts | Select-Object -First 24)
    try {
        [IO.File]::WriteAllText($orderFile, ($first | ConvertTo-Json -Depth 5))
        Invoke-Script 'database.ps1' $new
        Check 'first package: 24 later scripts' ($code -eq 0 -and $global:Sql.Done.Count -eq 25 -and $global:Sql.Done[-1] -eq '204_Kanban_SubZone.sql') $out
    } finally { [IO.File]::WriteAllText($orderFile, $orderText) }
    $j = Read-ChwJson "$global:TestData\config\database.json"; $global:Sql.Log.Clear()
    Invoke-Script 'database.ps1' $new
    Check 'next package: only 156 and 157' ($code -eq 0 -and (@($global:Sql.Done | Select-Object -Skip 25) -join '|') -ceq '156_Pallet_Control.sql|157_Pallet_Master_Scan.sql') "$($global:Sql.Done -join '|') $out"
    $made = @($global:Sql.Log | ForEach-Object { [regex]::Matches($_, 'CREATE TABLE ([\w.]+)') } | ForEach-Object { $_.Groups[1].Value }) -join '|'
    Check 'next package: no older script sent again' ($made -ceq 'Pallet.Pallets|Pallet.PalletMoves' -and -not @($global:Sql.Log | Where-Object { $_ -match '@Commit BIT|CREATE LOGIN' }).Count) $made
    Check 'next package: login kept' ((Read-ChwJson "$global:TestData\config\database.json").password -ceq $j.password)

    # error in the base part: secret in the server text stays out of screen and log
    Reset-Test
    $global:Sql.ErrorOn = 'INSERT INTO Nexus.Users'; $global:Sql.ErrorText = "near $admin"
    Invoke-Script 'database.ps1' $new
    Check 'base failed: exit 1, advice' ($code -eq 1 -and $out -match 'CHR-Nexus-CHW2' -and -not $global:Sql.Marker) $out
    $where = @("$out`n$(Get-Logs)" -split '\r?\n' | Where-Object { $_.Contains($admin) }) -join ' // '
    Check 'base failed: password masked' (-not $where) $where.Replace($admin, '<LEAK>')
    $global:Sql.ErrorOn = $null
    Invoke-Script 'database.ps1' $new
    Check 'no marker: refused' ($code -eq 1 -and $out -match 'ไม่แตะฐานนั้น') $out

    # ---------- database.ps1: refusals, nothing may be changed ----------
    $cases = @(
        @{ Name = '2017 too old'; Set = { $global:Sql.Version = '14.0.1000' }; Text = '2017' }
        @{ Name = 'Windows login only'; Set = { $global:Sql.WindowsOnly = 1 }; Text = 'Windows login' }
        @{ Name = 'no right for database'; Set = { $global:Sql.CanDb = 0 }; Text = 'สร้างฐานข้อมูล' }
        @{ Name = 'no right for login'; Set = { $global:Sql.CanLogin = 0 }; Text = 'สร้าง login' }
        @{ Name = 'disk full'; Set = { $global:Sql.FreeMB = 100 }; Text = '100 MB' }
        @{ Name = 'foreign database'; Set = { $global:Sql.Db = 'CHR-Nexus-CHW' }; Text = 'ไม่แตะฐานนั้น' }
        @{ Name = 'no access to database'; Set = { $global:Sql.Db = 'CHR-Nexus-CHW'; $global:Sql.Access = 0 }; Text = 'ไม่แตะฐานนั้น' }
        @{ Name = 'CHR name'; P = @{ Database = 'CHR-Nexus' }; Text = 'CHR-Nexus-CHW' }
        @{ Name = 'server missing'; P = @{ SqlServer = '' }; Text = '-SqlServer' }
        @{ Name = 'admin password missing'; P = @{ AdminPassword = $null }; Text = '-AdminPassword' }
        @{ Name = 'admin password short'; P = @{ AdminPassword = (New-Secret 'abc') }; Text = '8-128' }
        @{ Name = 'admin password quote'; P = @{ AdminPassword = (New-Secret "abcdefg'h") }; Text = 'ห้ามมี' }
        @{ Name = 'wrong SQL login'; P = @{ SqlUser = 'sa'; SqlPassword = (New-Secret 'bad') }; Text = '18456' }
    )
    foreach ($x in $cases) {
        Reset-Test
        if ($x.Set) { & $x.Set }
        $q = $new.Clone(); if ($x.P) { foreach ($k in $x.P.Keys) { $q[$k] = $x.P[$k] } }
        Invoke-Script 'database.ps1' $q
        Check "refused: $($x.Name)" ($code -eq 1 -and $out -match $x.Text -and -not @(Get-Changes).Count) $out
    }

    # login name belongs to somebody else; by hand: wrong old password, then another name
    Reset-Test
    $global:Sql.Logins['chrnexus_chw_app'] = 'known-to-somebody'
    $global:Answers.AddRange(@('', '', '', '', $admin, $admin, 'CHR-Nexus-CHW', '', 'wrong-one', 'chw_other'))
    Invoke-Script 'database.ps1'
    Check 'by hand: other login name' ($code -eq 0 -and $global:Sql.Logins.ContainsKey('chw_other') -and $global:Sql.Logins['chrnexus_chw_app'] -eq 'known-to-somebody' -and -not $global:Answers.Count) $out
    Reset-Test
    $global:Answers.AddRange(@('', '', '', '', $admin, $admin, 'no'))
    Invoke-Script 'database.ps1'
    Check 'by hand: not confirmed' ($code -eq 1 -and $out -match 'ยกเลิก' -and -not @(Get-Changes).Count) $out

    # ---------- finish.ps1 ----------
    $fin = @{ SqlServer = 'localhost'; Database = 'CHR-Nexus-CHW'; AdminUser = 'admin'; AdminPassword = (New-Secret $admin); Unattended = $true }
    function Reset-Finish {
        Reset-Test
        . "$scripts\lib\common.ps1"          # the copy: data dir with the closed rights of a real installation
        Protect-ConfigFolder "$global:TestData\config"
        New-ChwFolder "$global:TestData\storage" @(@{ Sid = $ChwSidLocalService; Rights = 'Modify' })
        New-Item -ItemType Directory -Force "$global:TestInstall\services" | Out-Null
        $global:Sql.Db = 'CHR-Nexus-CHW'; $global:Sql.Logins['chrnexus_chw_app'] = 'AppPw1'
        [IO.File]::WriteAllText("$global:TestData\config\database.json", '{"server":"localhost","database":"CHR-Nexus-CHW","user":"chrnexus_chw_app","password":"AppPw1","trustServerCertificate":true}')
        $xml = [IO.File]::ReadAllText("$repo\installer\winsw\chr-nexus-api.xml").Replace('@@API_PORT@@', "$($global:Api.Port)")
        [IO.File]::WriteAllText("$global:TestInstall\services\chr-nexus-api.xml", $xml)
    }
    Reset-Finish; $global:Sql.HashPending = 1
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: exit 0' ($code -eq 0) $out
    Check 'finish: four stores, main, cleared, logged out' (($global:Api.Stores -join '|') -eq 'STORE-FG|STORE-WIP|STORE-MAT|STORE-PANTA' -and $global:Sql.MainStore -eq 'STORE-MAT' -and $global:Sql.PlainCleared -and -not $global:Api.Online)
    $coil = @($global:Api.Bodies | ForEach-Object { $j = $_ | ConvertFrom-Json; "$($j.code)=$($j.stockType)/$($j.columnOrder -match 'COIL')" }) -join ' '
    Check 'finish: types and coil' ($coil -eq 'STORE-FG=PRODUCT/False STORE-WIP=WIP/False STORE-MAT=MATERIAL/True STORE-PANTA=MATERIAL/True') $coil
    Check 'finish: login checked again' (@($global:Api.Log | Where-Object { $_ -eq 'POST /api/auth/login' }).Count -eq 2)
    Check 'finish: no password shown' (-not "$out$(Get-Logs)".Contains($admin) -and -not "$out$(Get-Logs)".Contains('AppPw1'))
    $global:SqlSent += @($global:Sql.Log)
    Invoke-Script 'finish.ps1' $fin
    Check 'finish again: nothing twice' ($code -eq 0 -and $global:Api.Posts -eq 4 -and $global:Sql.MainStore -eq 'STORE-MAT') $out
    $global:Answers.AddRange(@('', $admin)); Invoke-Script 'finish.ps1'
    Check 'finish by hand' ($code -eq 0 -and -not $global:Answers.Count) $out

    Reset-Finish; $global:Api.Stores.Add('STORE-WIP'); $global:Api.FailPostAfter = 1
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: stop between two stores' ($code -eq 1 -and $out -match 'หยุดกลางทาง' -and -not $global:Sql.PlainCleared -and -not $global:Api.Online) $out
    $global:Api.FailPostAfter = -1
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: goes on after the stop' ($code -eq 0 -and $global:Api.Stores.Count -eq 4 -and $global:Api.Posts -eq 3 -and $global:Sql.PlainCleared) $out
    Reset-Finish; $global:Api.RevokedMe = 1
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: session refused once' ($code -eq 0) $out
    Reset-Finish; $global:Sql.Parts = 5
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: parts exist, no main store' ($code -eq 1 -and -not $global:Sql.MainStore -and -not $global:Api.Online) $out
    Reset-Finish; $global:Sql.MainStore = 'STORE-FG'
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: other main store stays' ($code -eq 0 -and $global:Sql.MainStore -eq 'STORE-FG') $out
    Reset-Finish; $global:Api.Password = 'other'
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: wrong admin password' ($code -eq 1 -and $global:Api.Stores.Count -eq 0 -and -not $global:Sql.PlainCleared -and @($global:Api.Log | Where-Object { $_ -match 'login' }).Count -eq 1) $out
    Reset-Finish; $global:Api.Stop()
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: API does not answer' ($code -eq 1 -and $out -match 'ไม่ตอบ' -and -not $global:Sql.PlainCleared) $out
    Reset-Finish
    $q = $fin.Clone(); $q.Remove('AdminPassword'); Invoke-Script 'finish.ps1' $q
    Check 'finish: password missing' ($code -eq 1 -and $out -match '-AdminPassword') $out
    $q = $fin.Clone(); $q.Database = 'CHR-Nexus-CHW2'; Invoke-Script 'finish.ps1' $q
    Check 'finish: other database refused' ($code -eq 1 -and $global:Api.Stores.Count -eq 0) $out

    Reset-Finish
    $dir = New-Object IO.DirectoryInfo $global:TestData
    $acl = $dir.GetAccessControl('Access')
    $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule((New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-545'), 'Modify', 'ContainerInherit, ObjectInherit', 'None', 'Allow')))
    $dir.SetAccessControl($acl)
    $rights = $dir.GetAccessControl('Access').GetSecurityDescriptorSddlForm('Access')
    Invoke-Script 'finish.ps1' $fin
    Check 'finish: data dir open for others is refused' ($code -eq 1 -and $out -match 'ผู้ใช้อื่นแก้ได้ \(S-1-5-32-545\)') $out
    Check 'finish: open data dir, nothing changed' ($global:Sql.Log.Count -eq 0 -and $global:Api.Log.Count -eq 0 -and -not @(Get-ChildItem "$global:TestData\logs").Count -and $dir.GetAccessControl('Access').GetSecurityDescriptorSddlForm('Access') -ceq $rights)

    # ---------- backup.ps1 ----------
    Reset-Finish
    New-Item -ItemType Directory -Force "$global:TestData\storage\chat" | Out-Null
    [IO.File]::WriteAllText("$global:TestData\storage\chat\$([char]0xE01).txt", 'x')
    [IO.File]::WriteAllText("$global:TestData\config\$ChwSettingsName", '{"Jwt":{"Key":"JWT-SECRET-1"}}')
    Invoke-Script 'backup.ps1' @{ Unattended = $true; BackupFolder = 'D:\Typed' }
    $names = @(Get-ChildItem "$global:TestData\backup" | ForEach-Object { $_.Name }) -join ' '
    Check 'backup: exit 0, zip and settings in the data dir' ($code -eq 0 -and $names -match '^appsettings\.Production\.Local_[\d-]+\.json storage_[\d-]+\.zip$') "$names $out"
    Check 'backup: secrets warned, not shown' ($out -match 'กุญแจลับ' -and -not "$out$(Get-Logs)".Contains('JWT-SECRET-1'))
    $sids = @((Get-Item "$global:TestData\backup").GetAccessControl().GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]) | ForEach-Object { $_.IdentityReference.Value })
    Check 'backup: folder closed' (-not @($sids | Where-Object { $_ -notin 'S-1-5-18', 'S-1-5-32-544', [Security.Principal.WindowsIdentity]::GetCurrent().User.Value }).Count) "$sids"
    Check 'backup: copy only, verified' (@($global:Sql.Log | Where-Object { $_ -match 'COPY_ONLY, CHECKSUM' }).Count -eq 1 -and @($global:Sql.Log | Where-Object { $_ -match 'RESTORE VERIFYONLY' }).Count -eq 1)
    Check 'backup: name with year' ($out.Contains("D:\Typed\CHR-Nexus-CHW_$([DateTime]::Now.ToString('yyyyMMdd', [Globalization.CultureInfo]::InvariantCulture))"))
    $global:SqlSent += @($global:Sql.Log)
    $global:Sql.CanVerify = $false; Start-Sleep -Milliseconds 1100
    Invoke-Script 'backup.ps1' @{ Unattended = $true }
    Check 'backup: not verified = exit 2' ($code -eq 2 -and @(Get-ChildItem "$global:TestData\backup").Count -eq 4) $out
    $global:Sql.ErrorOn = 'BACKUP DATABASE @db'; Start-Sleep -Milliseconds 1100
    Invoke-Script 'backup.ps1' @{ Unattended = $true }
    Check 'backup: failed = exit 1' ($code -eq 1) $out

    # ---------- update.ps1: its two read-only questions, then a whole run with the real backup.ps1 and database.ps1 ----------
    $all = @($order | ForEach-Object { $_.file })
    function Reset-Update([string[]]$Done) {
        Reset-Finish
        foreach ($s in @('BASE') + $Done) { $global:Sql.Done.Add($s) }
        $global:Sql.Marker = $true
    }
    Reset-Update $all[0..($all.Count - 3)]
    . "$scripts\update.ps1"
    $ChwUpdateMutex = "Local\chw-update-sqltest-$PID"
    $db = Get-ChwDatabaseConfig "$global:TestData\config\database.json"
    $todo = @(Get-ChwUpdateScripts $db)
    Check 'update: the two newest scripts are listed' (($todo -join '|') -ceq ($all[-2..-1] -join '|')) "$todo"
    Check 'update: listing changes nothing' (-not @(Get-Changes).Count)
    Check 'update: Windows login with rights accepted' ((Test-ChwUpdateLogin $db '' $null) -eq '')
    $global:Sql.CanDb = 0
    Check 'update: login without rights refused' ((Test-ChwUpdateLogin $db '' $null) -match 'ไม่มีสิทธิ์สร้างฐานข้อมูล')
    $global:Sql.CanDb = 1
    Check 'update: wrong SQL password refused' ((Test-ChwUpdateLogin $db 'sa' (New-Secret 'wrong')) -match '18456')
    Check 'update: asking changed nothing' (-not @(Get-Changes).Count)
    function Try-Check([string]$Name, [scriptblock]$Test) { $ok = $false; $d = ''; try { $ok = [bool](& $Test) } catch { $d = $_.Exception.Message }; Check $Name $ok $d }
    Try-Check 'update: size and folder of the database backup' { $n = Get-ChwDbBackupNeed $db; $n.Folder -eq 'C:\Backup' -and $n.Bytes -eq 8192000 }
    # no SQL login is asked for what another login cannot solve: these stop with their own text
    $global:Sql.FreeMB = 10
    Check 'update: low disk on the SQL Server stops, no login question' ((Get-Failure { Test-ChwUpdateLogin $db '' $null }) -match 'MB')
    $global:Sql.CanDb = 0
    Check 'update: low disk and no rights = the disk stops it' ((Get-Failure { Test-ChwUpdateLogin $db '' $null }) -match 'MB')
    $global:Sql.FreeMB = 50000; $global:Sql.CanDb = 1; $global:Sql.Version = '13.0.1000.0'
    Check 'update: old SQL Server stops, no login question' ((Get-Failure { Test-ChwUpdateLogin $db '' $null }) -match '2016')
    $global:Sql.Version = '15.0.2000.5'; $global:Sql.WindowsOnly = 1
    Check 'update: Windows-only mode stops, no login question' ((Get-Failure { Test-ChwUpdateLogin $db '' $null }) -match 'Windows login')
    $global:Sql.WindowsOnly = 0
    $port = $global:Sql.Port; $global:Sql.Port = 1
    Check 'update: SQL Server not reached stops, no login question' ((Get-Failure { Test-ChwUpdateLogin $db '' $null }) -ne '')
    $global:Sql.Port = $port
    $global:Sql.Marker = $false
    Check 'update: a database of another system is refused' ((Get-Failure { Get-ChwUpdateScripts $db }) -match 'ไม่ใช่ฐานที่ตัวติดตั้ง')

    Reset-Update $all[0..($all.Count - 3)]
    $ChwDataDir = $global:TestData; $ChwInstallDir = $global:TestInstall
    foreach ($f in 'VERSION', 'payload\app\api\CHR.Nexus.Api.exe', 'payload\app\api\appsettings.json', 'payload\app\web\server.js', 'payload\app\web\.next\static\a.js',
                   'payload\app\node\node.exe', 'payload\app\caddy\caddy.exe', 'payload\app\caddy\Caddyfile', 'payload\services\WinSW-x64.exe',
                   'payload\services\chr-nexus-api.xml', 'payload\services\chr-nexus-web.xml', 'payload\services\chr-nexus-caddy.xml') {
        New-Item -ItemType Directory -Force (Split-Path -Parent "$tmp\$f") | Out-Null
        [IO.File]::WriteAllText("$tmp\$f", 'x 2026-12-23')
    }
    $realInstall = [IO.File]::ReadAllText("$scripts\install.ps1")
    [IO.File]::WriteAllText("$scripts\install.ps1", "param([switch]`$Unattended)`r`nWrite-Host 'stub install'`r`nexit 0")
    function Get-ChwUrl([string]$Url) { return [pscustomobject]@{ Status = 200; Body = '{"ok":true}' } }
    $ChwStepDir = $scripts
    [IO.File]::WriteAllText("$global:TestData\config\install.json", '{"address":"192.168.1.20","port":3200}')
    New-Item -ItemType Directory -Force "$global:TestInstall\app\api" | Out-Null
    foreach ($f in "$global:TestData\config\$ChwSettingsName", "$global:TestInstall\app\api\$ChwSettingsName") {
        [IO.File]::WriteAllText($f, '{"ConnectionStrings":{"Main":"Data Source=localhost;Initial Catalog=CHR-Nexus-CHW;User ID=chrnexus_chw_app;Password=AppPw1"}}')
        Set-ChwAcl -Path $f          # as install.ps1 leaves them
    }
    function Test-ChwFirewall([int]$LanPort) { return $true }
    $keepLog = "$global:TestData\screen.log"
    Start-Transcript -LiteralPath $keepLog | Out-Null
    try { $code = Invoke-ChwUpdate '' $null $true } catch { $code = 1; Write-Host $_.Exception.Message } finally { Stop-ChwLog; while ($true) { try { Stop-Transcript | Out-Null } catch { break } } }
    $out = [IO.File]::ReadAllText($keepLog)
    Check 'update: whole run, exit 0' ($code -eq 0 -and $out -match 'stub install') $out
    Check 'update: database has all scripts' ($global:Sql.Done.Count -eq $all.Count + 1) $global:Sql.Done.Count
    $copy = @($global:Sql.Log | ForEach-Object { $_ })
    $backupAt = 0..($copy.Count - 1) | Where-Object { $copy[$_] -match 'BACKUP DATABASE @db' } | Select-Object -First 1
    $firstScript = 0..($copy.Count - 1) | Where-Object { $copy[$_] -match 'INSERT INTO dbo\.ChwInstallLog' } | Select-Object -First 1
    Check 'update: backup before the first script' ($null -ne $backupAt -and $backupAt -lt $firstScript) "$backupAt $firstScript"
    Check 'update: place of the .bak repeated at the end' ($out -match 'ไฟล์สำรองก่อนอัปเดต: .+\.bak')
    Check 'update: no password on screen or in logs' (-not "$out$(Get-Logs)".Contains('AppPw1'))
    [IO.File]::WriteAllText("$scripts\install.ps1", $realInstall, (New-Object Text.UTF8Encoding $true))
    $global:SqlSent += @($global:Sql.Log)

    # ---------- parameters install-all.ps1 passes ----------
    foreach ($f in 'database.ps1', 'finish.ps1') {
        $have = (Get-Command "$src\$f").Parameters.Keys
        Check "parameters $f" (-not @('SqlServer', 'SqlUser', 'SqlPassword', 'Database', 'AdminUser', 'AdminPassword', 'Unattended' | Where-Object { $have -notcontains $_ }).Count)
    }

    # ---------- syntax of everything that was sent, with the T-SQL parser of Microsoft (only where the NuGet package is present) ----------
    $dll = Get-ChildItem "$env:USERPROFILE\.nuget\packages\microsoft.sqlserver.transactsql.scriptdom\*\lib\net462\Microsoft.SqlServer.TransactSql.ScriptDom.dll" -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($dll) {
        Add-Type -Path $dll.FullName
        $parser = New-Object Microsoft.SqlServer.TransactSql.ScriptDom.TSql150Parser $true
        $bad = 0
        $sent = @($global:SqlSent | ForEach-Object { $_.Substring($_.IndexOf(': ') + 2) } | Select-Object -Unique)
        foreach ($q in $sent) {
            $errors = $null; [void]$parser.Parse((New-Object IO.StringReader $q), [ref]$errors)
            if ($errors.Count) { $bad++; Write-Host "SYNTAX $($errors[0].Message): $($q.Substring(0, [Math]::Min(150, $q.Length)))" }
        }
        Check "T-SQL 2019 syntax of $($sent.Count) statements" ($bad -eq 0) $bad
        Write-Host "T-SQL parser: $($sent.Count) different statements checked"
    } else { Write-Host 'SKIPPED: T-SQL parser not found' -ForegroundColor Yellow }
    Write-Host "splitter: $($files.Count) files, $total batches, $committed with @Commit"
} finally {
    if ($global:Sql) { $global:Sql.Stop() }
    if ($global:Api) { try { $global:Api.Stop() } catch { } }
    if (Test-Path -LiteralPath $tmp) { [IO.Directory]::Delete($tmp, $true) }
}
Write-Host ("{0} passed, {1} failed, {2:n0} s" -f $script:pass, $script:fail, $clock.Elapsed.TotalSeconds)
if ($script:fail) { exit 1 }
exit 0
