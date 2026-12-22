<#
  Creates the CHW database on the SQL Server of the customer. Other databases on that server are never touched, nothing is ever dropped.
  Usually started by 2-DATABASE.cmd, which asks for everything. Running it again continues where it stopped.
    -SqlServer                 computer or computer\instance
    -SqlUser / -SqlPassword    login for the set-up; leave both out for the Windows login
    -Database                  must start with CHR-Nexus-CHW
    -AdminUser / -AdminPassword  first user of the program (new database only)
    -AppLogin / -AppPassword   login of the program; -AppPassword only for a login that exists already.
                               With -Unattended a name that is taken gets a number: chrnexus_chw_app2, 3, ...
    -Unattended                no questions and no typed confirmation (the caller has asked); a missing value is an error
  Passwords are SecureString, so they cannot be on a command line. Exit code 0 = the database is ready.
#>
param(
    [string]$SqlServer,
    [string]$SqlUser,
    [Security.SecureString]$SqlPassword,
    [string]$Database,
    [string]$AdminUser,
    [Security.SecureString]$AdminPassword,
    [string]$AppLogin = 'chrnexus_chw_app',
    [Security.SecureString]$AppPassword,
    [switch]$Unattended
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\common.ps1')
. (Join-Path $PSScriptRoot 'lib\sql.ps1')
$ChwMinFreeMB = 2048

# ---------- values ----------
# Same rules as database\install\install.ps1. Returns '' or the reason in Thai.
function Test-ChwAdminPassword([Security.SecureString]$Password) {
    $p = ConvertFrom-ChwSecure $Password
    # 30_seed.sql counts with LEN(), which ignores spaces at the end
    if ($p.TrimEnd(' ').Length -lt 8 -or $p.Length -gt 128) { return 'รหัสผ่านต้องยาว 8-128 ตัว' }
    if ($p -cnotmatch '^[\x20-\x7E]+\z') { return 'รหัสผ่านใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และเครื่องหมายบนแป้นพิมพ์อังกฤษ' }
    if ($p.Contains("'") -or $p.Contains('$(')) { return "รหัสผ่านห้ามมีเครื่องหมาย ' และข้อความ `$(" }
    return ''
}

# The value from the caller, or the answer to a question. A bad answer is asked again, a bad parameter is an error.
function Get-ChwValue([string]$Value, [string]$Name, [string]$Prompt, [string]$Default, [scriptblock]$Test, [string]$Rule) {
    if ($Value -or $Unattended) {
        if (-not $Value) { throw "ไม่ได้ระบุ -$Name" }
        if (-not (& $Test $Value)) { throw "-$Name ไม่ถูกต้อง: $Rule" }
        return $Value
    }
    while ($true) {
        $a = Read-Default -Prompt $Prompt -Default $Default
        if ($a -and (& $Test $a)) { return $a }
        Write-Bad $Rule
    }
}

function Read-ChwAdminPassword {
    if ($AdminPassword -or $Unattended) {
        if (-not $AdminPassword) { throw 'ไม่ได้ระบุ -AdminPassword' }
        $why = Test-ChwAdminPassword $AdminPassword
        if ($why) { throw $why }
        return $AdminPassword
    }
    while ($true) {
        $a = Read-Secret -Prompt 'รหัสผ่านของ admin (อังกฤษ/ตัวเลข 8 ตัวขึ้นไป)'
        $why = Test-ChwAdminPassword $a
        if ($why) { Write-Bad $why; continue }
        $b = Read-Secret -Prompt 'พิมพ์รหัสผ่านอีกครั้ง'
        if ((ConvertFrom-ChwSecure $a) -ceq (ConvertFrom-ChwSecure $b)) { return $a }
        Write-Bad 'รหัสผ่านสองครั้งไม่ตรงกัน พิมพ์ใหม่'
    }
}

# ---------- package files ----------
# Everything is read, split and switched to commit in memory before the server is touched.
function Get-ChwDbPlan {
    $install = Join-Path $ChwRoot 'db\install'
    $later = Join-Path $ChwRoot 'db\later'
    $base = @('00_create_db.sql', '10_schema.sql', '30_seed.sql', '99_verify.sql' | ForEach-Object { Join-Path $install $_ })
    foreach ($f in $base) {
        if (-not (Test-Path -LiteralPath $f)) { throw "ชุดติดตั้งไม่ครบ ขาด $f ให้แตก ZIP ใหม่ทั้งชุด" }
        [void](Get-ChwSqlBatches -Path $f)
    }
    $scripts = @((Read-ChwJson (Join-Path $PSScriptRoot 'db-order.json')).scripts)
    if (-not $scripts.Count) { throw 'db-order.json ไม่มีรายการสคริปต์ ให้แตก ZIP ใหม่ทั้งชุด' }
    foreach ($s in $scripts) {
        $f = Join-Path $later $s.file
        if (-not (Test-Path -LiteralPath $f)) { throw "ชุดติดตั้งไม่ครบ ขาด $f ให้แตก ZIP ใหม่ทั้งชุด" }
        if (-not $s.check) { throw "db-order.json: $($s.file) has no check" }
        [void](Get-ChwSqlBatches -Path $f -Commit:([bool]$s.commit))
        $s | Add-Member -NotePropertyName path -NotePropertyValue $f -Force
    }
    # 150 = SQL Server 2019. Taken from the script, so both can never disagree.
    $m = [regex]::Match([IO.File]::ReadAllText($base[0]), 'SET COMPATIBILITY_LEVEL = (\d+)')
    if (-not $m.Success) { throw '00_create_db.sql has no COMPATIBILITY_LEVEL' }
    return [pscustomobject]@{ Base = $base; Scripts = $scripts; MinMajor = [Math]::Max(14, [int]$m.Groups[1].Value / 10) }
}

# ---------- read-only checks ----------
function Get-ChwServerInfo($Connection) {
    $r = @(Invoke-ChwSql $Connection @"
SELECT CAST(SERVERPROPERTY('ProductVersion') AS nvarchar(50)) AS Version, CAST(SERVERPROPERTY('Edition') AS nvarchar(100)) AS Edition,
       CAST(SERVERPROPERTY('IsIntegratedSecurityOnly') AS int) AS WindowsOnly, CAST(@@SERVERNAME AS nvarchar(200)) AS ServerName,
       CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS nvarchar(400)) AS DataPath,
       HAS_PERMS_BY_NAME(NULL, NULL, 'CREATE ANY DATABASE') AS CanCreateDb, HAS_PERMS_BY_NAME(NULL, NULL, 'ALTER ANY LOGIN') AS CanCreateLogin,
       (SELECT COUNT(*) FROM sys.databases WHERE database_id > 4) AS UserDatabases
"@)[0]
    $r | Add-Member -NotePropertyName Major -NotePropertyValue ([int]("$($r.Version)".Split('.')[0]))
    $free = $null
    try {
        # drive letter + free MB; read-only, works without special rights
        $drive = "$($r.DataPath)".Substring(0, 1)
        $d = @(Invoke-ChwSql $Connection 'EXEC master.sys.xp_fixeddrives' | Where-Object { "$($_.drive)" -eq $drive })
        if ($d.Count) { $free = [int]$d[0].'MB free' }
    } catch { }
    $r | Add-Member -NotePropertyName FreeMB -NotePropertyValue $free
    return $r
}

# Reasons to stop, in Thai. Empty = go on.
function Get-ChwServerProblems($Info, [int]$MinMajor) {
    $years = @{ 9 = '2005'; 10 = '2008'; 11 = '2012'; 12 = '2014'; 13 = '2016'; 14 = '2017'; 15 = '2019'; 16 = '2022'; 17 = '2025' }
    if ($Info.Major -lt $MinMajor) {
        "SQL Server เก่าเกินไป: เครื่องนี้เป็นรุ่น $($years[$Info.Major]) ($($Info.Version)) ต้องใช้รุ่น $($years[$MinMajor]) ขึ้นไป ให้แจ้งผู้ดูแล SQL Server"
    }
    if ([int]$Info.WindowsOnly -eq 1) {
        "SQL Server นี้รับเฉพาะ Windows login แต่โปรแกรมต้องใช้ SQL login`n         ให้ผู้ดูแล SQL Server ตัดสินใจเปิด 'SQL Server and Windows Authentication mode' เอง (ต้อง restart SQL Server โปรแกรมอื่นจะสะดุด) แล้วรันใหม่ ตัวติดตั้งนี้ไม่เปลี่ยนค่าให้"
    }
    if ([int]$Info.CanCreateDb -ne 1) { 'บัญชีที่ใช้ติดตั้งไม่มีสิทธิ์สร้างฐานข้อมูล ให้ผู้ดูแล SQL Server ให้สิทธิ์ หรือใช้บัญชีอื่น' }
    if ([int]$Info.CanCreateLogin -ne 1) { 'บัญชีที่ใช้ติดตั้งไม่มีสิทธิ์สร้าง login ให้ผู้ดูแล SQL Server ให้สิทธิ์ หรือใช้บัญชีอื่น' }
    if ($null -ne $Info.FreeMB -and $Info.FreeMB -lt $ChwMinFreeMB) { "ที่ว่างของเครื่อง SQL Server เหลือ $($Info.FreeMB) MB ต้องมีอย่างน้อย $ChwMinFreeMB MB ให้เพิ่มที่ว่างแล้วรันใหม่" }
}

# ---------- database ----------
# Opens the new database with the set-up login and makes sure it is that one.
function Open-ChwTarget($Setup) {
    $c = Open-ChwSql -Server $Setup.Server -Database $Setup.Database -User $Setup.User -Password $Setup.Password
    if (@(Invoke-ChwSql $c 'SELECT DB_NAME() AS Name')[0].Name -cne $Setup.Database) { $c.Dispose(); throw "หยุด: ฐานที่เปิดได้ไม่ใช่ $($Setup.Database)" }
    return $c
}

# NEW = no such database, RESUME = ours (it has the marker table). Every other database is refused.
function Get-ChwDatabaseState($Connection, $Setup) {
    $r = @(Invoke-ChwSql $Connection 'SELECT DB_ID(@db) AS Id, HAS_DBACCESS(@db) AS Access' @{ db = $Setup.Database })[0]
    if ($null -eq $r.Id) { return [pscustomobject]@{ State = 'NEW'; Done = @() } }
    $refuse = "มีฐานข้อมูลชื่อ $($Setup.Database) อยู่แล้ว และไม่ใช่ฐานที่ตัวติดตั้งนี้ทำเสร็จไว้ (อาจเป็นของระบบอื่น หรือสร้างค้างไว้) ตัวติดตั้งไม่แตะฐานนั้น`n         ให้รันใหม่แล้วใช้ชื่ออื่น เช่น CHR-Nexus-CHW2 หรือถ้าแน่ใจว่าเป็นฐานที่สร้างค้างไว้ ให้ผู้ดูแล SQL Server ลบเองก่อน"
    if ([int]$r.Access -ne 1) { throw $refuse }
    $c = Open-ChwTarget $Setup
    try {
        if ([int]@(Invoke-ChwSql $c "SELECT CASE WHEN OBJECT_ID(N'dbo.ChwInstallLog', N'U') IS NULL THEN 0 ELSE 1 END AS Marked")[0].Marked -ne 1) { throw $refuse }
        $done = @(Invoke-ChwSql $c 'SELECT Script FROM dbo.ChwInstallLog' | ForEach-Object { "$($_.Script)" })
    } finally { $c.Dispose() }
    if ($done -notcontains 'BASE') { throw $refuse }
    return [pscustomobject]@{ State = 'RESUME'; Done = $done }
}

function New-ChwBase($Setup, $Plan, [string]$AdminUser, [Security.SecureString]$AdminPassword) {
    $variables = @{ DbName = $Setup.Database; AdminUser = $AdminUser; AdminPassword = $AdminPassword }
    try {
        foreach ($f in $Plan.Base) {
            Write-Host "  $([IO.Path]::GetFileName($f))"
            $c = Open-ChwSql -Server $Setup.Server -Database 'master' -User $Setup.User -Password $Setup.Password
            try { Invoke-ChwSqlFile -Connection $c -Path $f -Variables $variables } finally { $c.Dispose() }
        }
        # The marker is the proof that the base part is complete, so it is written last and in one go
        $c = Open-ChwTarget $Setup
        try {
            [void](Invoke-ChwSql $c @"
SET XACT_ABORT ON;
BEGIN TRAN;
CREATE TABLE dbo.ChwInstallLog (Script nvarchar(200) NOT NULL CONSTRAINT PK_ChwInstallLog PRIMARY KEY,
                                AppliedAt datetime2(0) NOT NULL CONSTRAINT DF_ChwInstallLog_AppliedAt DEFAULT (SYSDATETIME()));
INSERT INTO dbo.ChwInstallLog (Script) VALUES (N'BASE');
COMMIT;
"@)
        } finally { $c.Dispose() }
    } catch {
        $why = Get-ChwErrorText $_
        $left = $true
        try {
            $c = Open-ChwSql -Server $Setup.Server -Database 'master' -User $Setup.User -Password $Setup.Password
            try { $left = $null -ne @(Invoke-ChwSql $c 'SELECT DB_ID(@db) AS Id' @{ db = $Setup.Database })[0].Id } finally { $c.Dispose() }
        } catch { }
        if (-not $left) { throw "สร้างฐานไม่สำเร็จ ยังไม่มีอะไรเปลี่ยนใน SQL Server แก้ตามข้อความนี้แล้วรันใหม่:`n$why" }
        throw "สร้างฐาน $($Setup.Database) ไม่เสร็จ:`n$why`n         ฐานชื่อนี้ใช้ต่อไม่ได้ และตัวติดตั้งไม่ลบฐานให้ เลือกทางใดทางหนึ่ง`n         1) รันใหม่แล้วใช้ชื่ออื่น เช่น CHR-Nexus-CHW2`n         2) ให้ผู้ดูแล SQL Server ตรวจแล้วลบฐานนี้เอง แล้วรันใหม่"
    }
}

function Invoke-ChwLaterScripts($Setup, $Plan, [string[]]$Done) {
    $n = 0
    foreach ($s in $Plan.Scripts) {
        $n++
        if ($Done -contains $s.file) { continue }
        Write-Host "  $n/$($Plan.Scripts.Count) $($s.file)"
        try {
            $c = Open-ChwTarget $Setup
            try { Invoke-ChwSqlFile -Connection $c -Path $s.path -Commit:([bool]$s.commit) } finally { $c.Dispose() }
            # A new connection: what the script did not commit is gone by now, so the check cannot be fooled
            $c = Open-ChwTarget $Setup
            try {
                if ([int]@(Invoke-ChwSql $c "SELECT CASE WHEN $($s.check) THEN 1 ELSE 0 END AS Ok")[0].Ok -ne 1) { throw "$($s.file) จบโดยไม่มี error แต่ไม่พบสิ่งที่ต้องสร้าง" }
                [void](Invoke-ChwSql $c 'INSERT INTO dbo.ChwInstallLog (Script) VALUES (@s)' @{ s = $s.file })
            } finally { $c.Dispose() }
        } catch {
            throw "หยุดที่ $($s.file):`n$(Get-ChwErrorText $_)`n         ส่วนก่อนหน้านี้บันทึกแล้ว รัน $(Get-ChwCmd '2-DATABASE.cmd' -Again) อีกครั้งเพื่อทำต่อจากจุดนี้ ถ้ายังไม่ผ่านให้ส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนา"
        }
    }
}

# Without a default formula the Max-Min calculation updates nothing (docs/install-chw-docker.md, step 4)
function Add-ChwDefaultFormula($Setup) {
    $c = Open-ChwTarget $Setup
    try {
        $r = @(Invoke-ChwSql $c @"
IF NOT EXISTS (SELECT 1 FROM Nexus.MaxMinFormulas WHERE IsDefault = 1 OR FormulaName = N'STANDARD')
    INSERT INTO Nexus.MaxMinFormulas (FormulaName, QuantitySource, RoundMode, DefaultMaxDays, DefaultMinDays, DefaultWorkdays, IsDefault, UpdatedBy, UpdatedDate)
    VALUES (N'STANDARD', 'ORDER', 'UP', 3, 1, 21, 1, 'SYSTEM', GETDATE());
SELECT COUNT(*) AS Defaults FROM Nexus.MaxMinFormulas WHERE IsDefault = 1;
"@)[0]
    } finally { $c.Dispose() }
    if ([int]$r.Defaults -ge 1) { Write-Ok 'มีสูตร Max-Min เริ่มต้นแล้ว' } else { Write-Note 'ยังไม่มีสูตร Max-Min เริ่มต้น ให้ตั้งในหน้าเว็บ ไม่อย่างนั้น Max-Min จะไม่คำนวณ' }
}

# ---------- login of the program ----------
# '' = the program can work with this login, otherwise the reason
function Test-ChwAppLogin($Setup, [string]$User, [Security.SecureString]$Password) {
    try {
        $c = Open-ChwSql -Server $Setup.Server -Database $Setup.Database -User $User -Password $Password
        try {
            $r = @(Invoke-ChwSql $c "SELECT DB_NAME() AS Name, IS_ROLEMEMBER('db_owner') AS IsOwner, ISNULL(IS_SRVROLEMEMBER('sysadmin'), 0) AS IsSysadmin,
       (SELECT COUNT(*) FROM sys.databases WHERE database_id > 4 AND name <> DB_NAME() AND HAS_DBACCESS(name) = 1) AS OtherDatabases")[0]
        } finally { $c.Dispose() }
    } catch { return Get-ChwErrorText $_ }
    if ($r.Name -cne $Setup.Database -or [int]$r.IsOwner -ne 1) { return "login $User ไม่มีสิทธิ์ db_owner ในฐาน $($Setup.Database)" }
    if ([int]$r.IsSysadmin -eq 1) { return "login $User เป็น sysadmin ห้ามใช้กับโปรแกรม" }
    if ([int]$r.OtherDatabases -gt 0) { Write-Note "login $User เข้าฐานอื่นได้อีก $($r.OtherDatabases) ฐาน ให้แจ้งผู้ดูแล SQL Server ตรวจ (ตัวติดตั้งไม่ได้ให้สิทธิ์นั้น)" }
    return ''
}

function New-ChwAppPassword {
    # Windows password rules can demand an upper case letter, a lower case letter and a digit
    do { $p = New-RandomSecret -Length 32 } until ($p -cmatch '[A-Z]' -and $p -cmatch '[a-z]' -and $p -cmatch '[0-9]')
    return ConvertTo-ChwSecure $p
}

function Save-ChwDatabaseConfig($Setup, $App) {
    $json = [ordered]@{ server = $Setup.Server; database = $Setup.Database; user = $App.User; password = (ConvertFrom-ChwSecure $App.Password); trustServerCertificate = $true } | ConvertTo-Json
    Write-ChwText (Join-Path $ChwDataDir 'config\database.json') $json
}

# Finds or creates the login. An existing login keeps its password; it is used only by somebody who knows that password.
# The password is saved before CREATE LOGIN, so a stop at any point leaves no login with an unknown password.
function Get-ChwAppLogin($Setup, [string]$Name, [Security.SecureString]$Password) {
    $first = $Name -replace '\d+\z', ''; $n = 1
    while ($true) {
        if ($Name -notmatch '^[A-Za-z][A-Za-z0-9_]{0,49}\z') { throw 'ชื่อ login ของโปรแกรมใช้ได้เฉพาะ A-Z a-z 0-9 _ และต้องขึ้นต้นด้วยตัวอักษร' }
        $c = Open-ChwSql -Server $Setup.Server -Database 'master' -User $Setup.User -Password $Setup.Password
        try {
            $found = @(Invoke-ChwSql $c "SELECT type AS Type, ISNULL(IS_SRVROLEMEMBER('sysadmin', name), 0) AS IsSysadmin FROM sys.server_principals WHERE name = @l" @{ l = $Name })
            if (-not $found.Count) {
                $app = [pscustomobject]@{ User = $Name; Password = (New-ChwAppPassword) }
                Save-ChwDatabaseConfig $Setup $app
                [void](Invoke-ChwSql $c "DECLARE @s nvarchar(max) = N'CREATE LOGIN ' + QUOTENAME(@l) + N' WITH PASSWORD = ' + QUOTENAME(@p, '''') + N', CHECK_EXPIRATION = OFF;'; EXEC (@s);" @{ l = $Name; p = $app.Password })
                Write-Ok "สร้าง login $Name แล้ว"
                return $app
            }
        } finally { $c.Dispose() }

        $why = ''
        if ("$($found[0].Type)".Trim() -ne 'S') { $why = "ชื่อ $Name มีอยู่แล้วและไม่ใช่ SQL login" }
        elseif ([int]$found[0].IsSysadmin -eq 1) { $why = "login $Name เป็น sysadmin ห้ามใช้กับโปรแกรม" }
        elseif ($Password -and $Password.Length) {
            try {
                (Open-ChwSql -Server $Setup.Server -Database 'master' -User $Name -Password $Password).Dispose()
                $app = [pscustomobject]@{ User = $Name; Password = $Password }
                Save-ChwDatabaseConfig $Setup $app
                return $app
            } catch { $why = "ใช้ login $Name ไม่ได้: $(Get-ChwErrorText $_)" }
        }
        else { $why = "มี login ชื่อ $Name อยู่แล้ว ตัวติดตั้งไม่เปลี่ยนรหัสของ login เดิม" }

        $Password = $null
        if ($Unattended) {
            if ($AppPassword) { throw $why }
            $n++
            if ($n -gt 99) { throw $why }
            $Name = "$first$n"
            Write-Note "$why จึงใช้ชื่อ $Name แทน"
            continue
        }
        Write-Note $why
        $a = Read-Default -Prompt "พิมพ์ชื่อ login ใหม่ หรือกด Enter เพื่อใช้ $Name (ต้องรู้รหัสเดิม)" -Default $Name
        if ($a -eq $Name) { $Password = Read-Secret -Prompt "รหัสผ่านเดิมของ $Name" }
        $Name = $a
    }
}

function Set-ChwAppLogin($Setup, [string]$AppLogin, [Security.SecureString]$AppPassword) {
    $config = Join-Path $ChwDataDir 'config'
    $file = Join-Path $config 'database.json'
    Protect-ConfigFolder $config

    # Passwords saved for this database earlier: the current file, then the ones put aside for another database (trial and real)
    $saved = @()
    foreach ($f in @($file) + @(Get-ChildItem -LiteralPath $config -Filter 'database.*-*.json' | Sort-Object Name -Descending | ForEach-Object { $_.FullName })) {
        try { $x = Get-ChwDatabaseConfig $f; if ($x.Database -ceq $Setup.Database -and $x.Server -eq $Setup.Server) { $saved += $x } } catch { }
    }
    if (Test-Path -LiteralPath $file) {
        if ($saved.Count -and -not (Test-ChwAppLogin $Setup $saved[0].User $saved[0].Password)) {
            $current = $null
            try { $current = Get-ChwDatabaseConfig $file } catch { }
            if ($current -and $current.Database -ceq $Setup.Database -and $current.Server -eq $Setup.Server) { Write-Ok "ใช้ login เดิม $($current.User)"; return }
        }
        $stamp = Get-ChwStamp; $n = 1
        do { $keep = Join-Path $config "database.$stamp-$n.json"; $n++ } while (Test-Path -LiteralPath $keep)
        Move-Item -LiteralPath $file -Destination $keep
        Write-Note "เก็บไฟล์ตั้งค่าเดิมไว้ที่ $keep"
    }
    $name = $AppLogin; $known = $AppPassword
    if ($saved.Count -and -not $known) { $name = $saved[0].User; $known = $saved[0].Password }

    $app = Get-ChwAppLogin $Setup $name $known
    $c = Open-ChwTarget $Setup
    try {
        [void](Invoke-ChwSql $c @"
DECLARE @s nvarchar(max);
IF DATABASE_PRINCIPAL_ID(@l) IS NULL
BEGIN SET @s = N'CREATE USER ' + QUOTENAME(@l) + N' FOR LOGIN ' + QUOTENAME(@l) + N';'; EXEC (@s); END
IF ISNULL(IS_ROLEMEMBER(N'db_owner', @l), 0) = 0
BEGIN SET @s = N'ALTER ROLE db_owner ADD MEMBER ' + QUOTENAME(@l) + N';'; EXEC (@s); END
"@ @{ l = $app.User })
    } finally { $c.Dispose() }
    $why = Test-ChwAppLogin $Setup $app.User $app.Password
    if ($why) { throw "ลองใช้ login $($app.User) ไม่ผ่าน: $why`n         แก้ตามข้อความนี้แล้วรัน $(Get-ChwCmd '2-DATABASE.cmd' -Again) อีกครั้ง" }
    Write-Ok "ลอง login $($app.User) ผ่าน และบันทึก $file แล้ว"
}

# =====================================================================================================
function Invoke-ChwDatabase {
    Write-Step 'ตรวจไฟล์ในชุดติดตั้ง'
    $plan = Get-ChwDbPlan
    Write-Ok "ไฟล์ครบ $($plan.Base.Count + $plan.Scripts.Count) สคริปต์"

    Write-Step 'เลือก SQL Server และชื่อฐานข้อมูล'
    $server = Get-ChwValue $SqlServer 'SqlServer' 'ชื่อเครื่อง SQL Server (เครื่อง หรือ เครื่อง\instance)' 'localhost' { param($v) $v -match '^[A-Za-z0-9._\\:,()-]{1,128}\z' } 'ใช้ได้เฉพาะชื่อเครื่อง IP และ instance เช่น localhost\SQLEXPRESS'
    $user = $SqlUser; $password = $SqlPassword
    if (-not $user -and $password) { throw 'ระบุ -SqlPassword ต้องระบุ -SqlUser ด้วย' }
    if (-not $user -and -not $Unattended) {
        $user = Read-Default -Prompt "SQL login ที่ใช้ติดตั้ง (กด Enter = ใช้บัญชี Windows นี้ $env:USERDOMAIN\$env:USERNAME)" -Default ''
    }
    if ($user -and -not $password) {
        if ($Unattended) { throw 'ไม่ได้ระบุ -SqlPassword' }
        $password = Read-Secret -Prompt "รหัสผ่านของ $user"
    }
    $db = Get-ChwValue $Database 'Database' 'ชื่อฐานข้อมูล' 'CHR-Nexus-CHW' { param($v) Test-ChwDatabaseName $v } 'ชื่อฐานต้องขึ้นต้นด้วย CHR-Nexus-CHW ตามด้วย A-Z a-z 0-9 _ - ได้'
    $setup = [pscustomobject]@{ Server = $server; Database = $db; User = $user; Password = $password }

    Write-Step 'ตรวจ SQL Server (อ่านอย่างเดียว)'
    try { $c = Open-ChwSql -Server $server -Database 'master' -User $user -Password $password } catch { throw (Get-ChwErrorText $_) }
    try {
        $info = Get-ChwServerInfo $c
        $problems = @(Get-ChwServerProblems $info $plan.MinMajor)
        if ($problems.Count) {
            foreach ($p in $problems) { Write-Bad $p }
            throw 'ยังติดตั้งไม่ได้ ยังไม่มีอะไรเปลี่ยนใน SQL Server แก้ตามข้อความด้านบนแล้วรันใหม่'
        }
        $state = Get-ChwDatabaseState $c $setup
    } finally { $c.Dispose() }
    Write-Ok "SQL Server $($info.Version) $($info.Edition)"
    if ($null -eq $info.FreeMB) { Write-Note 'อ่านที่ว่างของเครื่อง SQL Server ไม่ได้ ให้ดูเองว่าเหลืออย่างน้อย 2 GB' } else { Write-Ok "ที่ว่างเหลือ $($info.FreeMB) MB" }
    $todo = @($plan.Scripts | Where-Object { $state.Done -notcontains $_.file })

    $adminName = ''; $adminSecret = $null
    if ($state.State -eq 'NEW') {
        Write-Step 'ผู้ใช้คนแรกของโปรแกรม (ใช้ login หน้าเว็บ)'
        $adminName = Get-ChwValue $AdminUser 'AdminUser' 'ชื่อผู้ใช้' 'admin' { param($v) $v -match '^[A-Za-z0-9._-]{1,20}\z' } 'ชื่อผู้ใช้ 1-20 ตัว ใช้ได้เฉพาะ A-Z a-z 0-9 . _ -'
        $adminSecret = Read-ChwAdminPassword
    }

    Write-Step 'ยืนยันก่อนเริ่ม'
    Write-Host "  SQL Server : $server (ชื่อจริง $($info.ServerName))"
    Write-Host "  ฐานข้อมูล  : $db"
    if ($state.State -eq 'NEW') { Write-Host '  จะทำ       : สร้างฐานใหม่' } else { Write-Host "  จะทำ       : ทำต่อจากเดิม เหลือ $($todo.Count) สคริปต์" }
    Write-Host "  ฐานอื่นใน SQL Server นี้ $([int]$info.UserDatabases - [int]($state.State -ne 'NEW')) ฐาน จะไม่ถูกแตะ"
    if (-not $Unattended -and (Read-Default -Prompt "พิมพ์ชื่อฐาน $db เพื่อเริ่ม" -Default '') -cne $db) { throw 'ยกเลิกแล้ว ยังไม่มีอะไรเปลี่ยนใน SQL Server' }

    if ($state.State -eq 'NEW') {
        Write-Step 'สร้างฐานข้อมูล (1-3 นาที)'
        New-ChwBase $setup $plan $adminName $adminSecret
        Write-Ok "สร้างฐาน $db แล้ว"
    }
    Write-Step "เพิ่มตารางรุ่นใหม่ ($($todo.Count) สคริปต์)"
    Invoke-ChwLaterScripts $setup $plan $state.Done
    Write-Ok 'ครบทุกสคริปต์'
    Add-ChwDefaultFormula $setup

    Write-Step 'login ของโปรแกรม'
    Set-ChwAppLogin $setup $AppLogin $AppPassword

    Write-Step 'ฐานข้อมูลพร้อมแล้ว'
    Write-Host '  กะเริ่มต้นคือ 08:00-20:00 และ 20:00-08:00 แก้ได้ในหน้าเว็บ COMPANY WORKDAYS'
    if (-not $Unattended) { Write-Host '  ขั้นต่อไป: รัน 3-INSTALL.cmd' }
}

# Dot-sourced by the tests: functions only
if ($MyInvocation.InvocationName -ne '.') {
    $code = 1
    try {
        if (-not (Test-ChwAdmin)) { throw 'ต้องใช้สิทธิ์ผู้ดูแลเครื่อง ให้ดับเบิลคลิก 2-DATABASE.cmd แล้วกด Yes' }
        [void](Start-ChwLog -Name 'database')
        Invoke-ChwDatabase
        $code = 0
    } catch {
        Write-Host ''
        Write-Bad (Get-ChwErrorText $_)
    } finally { Stop-ChwLog }
    exit $code
}
