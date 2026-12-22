<#
  Installs everything: asks all questions once, then runs check, database, install and finish without further questions.
  Usually started by INSTALL-ALL.cmd. May be run again at any time: every step continues or repeats safely.
    -ApiPort / -WebPort   internal ports, only when 5080 / 3000 are taken by another program
  Passwords go to the steps as SecureString parameters in this process: never on a command line, never in a log.
#>
param([int]$ApiPort, [int]$WebPort)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot 'lib\common.ps1')
$ChwStepDir = $PSScriptRoot          # the tests point this at stub scripts

# Same rules as database\install\install.ps1. Returns '' or what is wrong, never the password itself.
function Test-ChwAdminPassword([Security.SecureString]$Password) {
    $plain = (New-Object Net.NetworkCredential('', $Password)).Password
    if ($plain.TrimEnd(' ').Length -lt 8 -or $plain.Length -gt 128) { return 'ต้องยาว 8-128 ตัว' }
    if ($plain -cnotmatch '^[\x20-\x7E]+$') { return 'ใช้ได้เฉพาะตัวอังกฤษ ตัวเลข และเครื่องหมาย (ตรวจว่าแป้นพิมพ์ไม่ใช่ภาษาไทย)' }
    if ($plain.Contains("'") -or $plain.Contains('$(')) { return "ห้ามมีเครื่องหมาย ' หรือ `$(" }
    return ''
}

function Test-ChwSameSecret([Security.SecureString]$A, [Security.SecureString]$B) {
    return (New-Object Net.NetworkCredential('', $A)).Password -ceq (New-Object Net.NetworkCredential('', $B)).Password
}

# Asks until the answer matches
function Read-ChwChecked([string]$Prompt, [string]$Default, [string]$Pattern, [string]$Wrong) {
    while ($true) {
        $a = "$(Read-Default -Prompt $Prompt -Default $Default)"
        if ($a -match $Pattern) { return $a }
        Write-Bad $Wrong
    }
}

function Read-ChwAnswers {
    $last = Get-ChwLastInstall
    $a = [ordered]@{ SqlServer = ''; SqlUser = ''; SqlPassword = $null; Database = ''; AdminUser = ''; AdminPassword = $null; Address = ''; Port = 0 }
    $server = 'localhost'
    $database = 'CHR-Nexus-CHW'
    $local = @(Get-ChwLocalSql)
    if ($local) { $server = $local[0].Server }
    $dbFile = Join-Path $ChwDataDir 'config\database.json'
    if (Test-Path -LiteralPath $dbFile) {
        $db = Read-ChwJson $dbFile
        if ($db.server) { $server = "$($db.server)" }
        if ($db.database) { $database = "$($db.database)" }
    }

    Write-Step 'ฐานข้อมูล'
    $a.SqlServer = Read-ChwChecked 'ชื่อ SQL Server เช่น SERVER01 หรือ SERVER01\SQLEXPRESS' $server '\S' 'ต้องใส่ชื่อ SQL Server'
    Write-Host '  ใช้บัญชีไหนสร้างฐานข้อมูล (ต้องเป็นผู้ดูแล SQL Server และใช้เฉพาะตอนติดตั้ง)'
    Write-Host "    1) บัญชี Windows นี้ ($env:USERDOMAIN\$env:USERNAME)"
    Write-Host '    2) บัญชีของ SQL Server เช่น sa'
    if ((Read-ChwChecked 'เลือก 1 หรือ 2' '1' '^[12]$' 'ให้พิมพ์ 1 หรือ 2') -eq '2') {
        $a.SqlUser = Read-ChwChecked 'ชื่อผู้ใช้ SQL' 'sa' '\S' 'ต้องใส่ชื่อผู้ใช้'
        do { $a.SqlPassword = Read-Secret -Prompt 'รหัสผ่าน SQL (ไม่แสดงบนจอ)' } while ($a.SqlPassword.Length -eq 0)
    }
    $a.Database = Read-ChwChecked 'ชื่อฐานข้อมูล' $database '^(?-i:CHR-Nexus-CHW)[A-Za-z0-9_-]{0,80}$' 'ต้องขึ้นต้นด้วย CHR-Nexus-CHW และใช้ได้เฉพาะ A-Z a-z 0-9 _ -'

    Write-Step 'ผู้ดูแลระบบคนแรกของเว็บ'
    $a.AdminUser = Read-ChwChecked 'ชื่อผู้ใช้' 'admin' '^[A-Za-z0-9._-]{1,20}$' 'ใช้ได้เฉพาะ A-Z a-z 0-9 . _ - ไม่เกิน 20 ตัว'
    while ($true) {
        $one = Read-Secret -Prompt 'รหัสผ่าน 8 ตัวขึ้นไป (ไม่แสดงบนจอ)'
        $wrong = Test-ChwAdminPassword $one
        if ($wrong) { Write-Bad $wrong; continue }
        if (Test-ChwSameSecret $one (Read-Secret -Prompt 'พิมพ์รหัสผ่านเดิมอีกครั้ง')) { $a.AdminPassword = $one; break }
        Write-Bad 'รหัสผ่านสองครั้งไม่ตรงกัน ให้พิมพ์ใหม่'
    }

    Write-Step 'ที่อยู่เว็บในวง LAN'
    $a.Address = Read-ChwAddress "$($last.address)"
    while ($true) {
        $p = Read-ChwChecked 'พอร์ต' "$($last.port)" '^\d{1,5}$' 'พอร์ตต้องเป็นตัวเลข'
        if ([int]$p -ge 1 -and [int]$p -le 65535) { $a.Port = [int]$p; break }
        Write-Bad 'พอร์ตต้องอยู่ระหว่าง 1-65535'
    }
    return $a
}

function Confirm-ChwAnswers($Answers) {
    $login = "บัญชี Windows ($env:USERDOMAIN\$env:USERNAME)"
    if ($Answers.SqlUser) { $login = "บัญชี SQL $($Answers.SqlUser)" }
    Write-Step 'ตรวจสิ่งที่จะทำ'
    Write-Host "    SQL Server      $($Answers.SqlServer)  ด้วย$login"
    Write-Host "    ฐานข้อมูล       $($Answers.Database)"
    Write-Host "    ผู้ดูแลคนแรก     $($Answers.AdminUser)"
    Write-Host "    เว็บ            http://$($Answers.Address):$($Answers.Port)"
    Write-Host "    ลงโปรแกรมที่     $ChwInstallDir"
    Write-Host "    เก็บข้อมูลที่      $ChwDataDir"
    Write-Host '  หลังจากนี้จะไม่ถามอีก ใช้เวลาประมาณ 5-15 นาที ห้ามปิดหน้าต่างนี้'
    return "$(Read-Default -Prompt 'พิมพ์ Y แล้วกด Enter เพื่อเริ่ม' -Default '')" -match '^[yY]$'
}

# Runs one step script in this process. $true only when it ended with exit code 0.
function Invoke-ChwStep([string]$Script, [hashtable]$Parameters) {
    $global:LASTEXITCODE = $null      # a script that ends without "exit" must not inherit an old 0
    try { & (Join-Path $ChwStepDir $Script) @Parameters -Unattended | Out-Host }
    catch { Write-Bad $_.Exception.Message; return $false }
    return $global:LASTEXITCODE -eq 0 -and $null -ne $global:LASTEXITCODE
}

function Invoke-ChwAll($Answers, [int]$ApiPort, [int]$WebPort) {
    $sql = @{ SqlServer = $Answers.SqlServer }
    if ($Answers.SqlUser) { $sql.SqlUser = $Answers.SqlUser; $sql.SqlPassword = $Answers.SqlPassword }
    $admin = @{ AdminUser = $Answers.AdminUser; AdminPassword = $Answers.AdminPassword }
    $ports = @{ Port = $Answers.Port }
    if ($ApiPort) { $ports.ApiPort = $ApiPort }
    if ($WebPort) { $ports.WebPort = $WebPort }

    $steps = @(
        @{ Name = 'ตรวจเครื่อง'; Script = 'check.ps1'; Cmd = '1-CHECK.cmd'; Then = 'เมื่อผ่านแล้วรัน INSTALL-ALL.cmd ใหม่'; Parameters = $sql + $ports }
        @{ Name = 'สร้างฐานข้อมูล'; Script = 'database.ps1'; Cmd = '2-DATABASE.cmd'; Then = 'แล้วรัน 3-INSTALL.cmd และ 4-FINISH.cmd'; Parameters = $sql + $admin + @{ Database = $Answers.Database } }
        @{ Name = 'ติดตั้งโปรแกรม'; Script = 'install.ps1'; Cmd = '3-INSTALL.cmd'; Then = 'แล้วรัน 4-FINISH.cmd'; Parameters = $ports + @{ Address = $Answers.Address } }
        @{ Name = 'สร้างคลังและตั้งค่าสุดท้าย'; Script = 'finish.ps1'; Cmd = '4-FINISH.cmd'; Then = ''; Parameters = $admin }     # reads the database from config\database.json
    )
    for ($i = 0; $i -lt $steps.Count; $i++) {
        $s = $steps[$i]
        Write-Host ''
        Write-Host "######## ขั้น $($i + 1)/$($steps.Count) $($s.Name) ########" -ForegroundColor Cyan
        if (Invoke-ChwStep $s.Script $s.Parameters) { Write-Ok "ขั้น $($i + 1) $($s.Name) ผ่าน"; continue }
        Write-Host ''
        Write-Bad "หยุดที่ขั้น $($i + 1)/$($steps.Count) $($s.Name) (ขั้นหลังจากนี้ยังไม่ได้ทำ)"
        Write-Host '  ทำต่ออย่างไร: แก้ตามข้อความ [FAIL] ด้านบน'
        Write-Host "    แล้วรัน $($s.Cmd) $($s.Then)".TrimEnd()
        Write-Host '    หรือรัน INSTALL-ALL.cmd ใหม่ทั้งหมดก็ได้ ส่วนที่เสร็จแล้วไม่เสียหาย'
        Write-Host "  log อยู่ที่ $ChwDataDir\logs (ถ้าแก้ไม่ได้ ให้ส่งโฟลเดอร์นี้ให้ผู้พัฒนา)"
        return $false
    }
    Write-Host ''
    Write-Host '######## ติดตั้งครบทุกขั้นแล้ว ########' -ForegroundColor Green
    $suffix = ":$($Answers.Port)"; if ($Answers.Port -eq 80) { $suffix = '' }
    Write-Host "  ให้ผู้ใช้เปิดเว็บที่  http://$($Answers.Address)$suffix"
    Write-Host "  login ครั้งแรกด้วยชื่อ $($Answers.AdminUser) และรหัสผ่านที่ตั้งไว้"
    return $true
}

if ($MyInvocation.InvocationName -ne '.') {
    $code = 1
    try {
        if (-not (Test-ChwAdmin)) { throw 'ต้องใช้สิทธิ์ผู้ดูแลเครื่อง ให้ดับเบิลคลิก INSTALL-ALL.cmd แล้วกด Yes' }
        $missing = Get-ChwPackageMissing
        if ($missing) { throw "ไฟล์ในชุดติดตั้งไม่ครบ ให้แตก ZIP ใหม่ทั้งชุด ที่ขาด: $($missing -join ', ')" }
        Write-Host 'ติดตั้ง CHR-Nexus ทั้งหมด: ตอบคำถามชุดเดียว แล้วโปรแกรมทำต่อเองจนเสร็จ' -ForegroundColor Cyan
        Write-Host 'ค่าใน [ ] คือค่าที่แนะนำ กด Enter ได้เลย'
        Assert-ChwDataDir       # before the questions: old settings there become suggested answers
        $answers = Read-ChwAnswers
        if (-not (Confirm-ChwAnswers $answers)) { Write-Note 'ยกเลิก ยังไม่ได้ทำอะไร' }
        else {
            [void](Start-ChwLog -Name 'install-all')     # after the questions: nothing exists on the server before the confirmation
            if (Invoke-ChwAll $answers $ApiPort $WebPort) { $code = 0 }
        }
    } catch {
        Write-Host ''
        Write-Bad $_.Exception.Message
    } finally { Stop-ChwLog }
    exit $code
}
