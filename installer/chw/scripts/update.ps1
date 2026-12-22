<#
  Updates an installed CHR-Nexus from the package it lies in: backup, new database scripts, program, health check.
  Usually started by UPDATE.cmd. One question (Y) in the normal case. Running it again repairs or finishes.
  A small package (update.json) has only the changed files: the others are taken from the installed program (lib\package.ps1).
    -Unattended                no questions (tests and automation)
    -SqlUser / -SqlPassword    login for the database scripts and the backup, only when the Windows login lacks the rights
  Server, database, address and ports are read from the data dir, nothing is typed.
  Exit code 0 = all steps ok, 2 = updated but the database backup was not verified, 3 = updated but the firewall rule is missing,
  1 = not updated or not completed. UPDATE.cmd prints a line in English for each.
#>
param(
    [string]$SqlUser,
    [Security.SecureString]$SqlPassword,
    [switch]$Unattended
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot 'lib\common.ps1')
. (Join-Path $PSScriptRoot 'lib\sql.ps1')
$ChwStepDir = $PSScriptRoot                  # the tests point this at stub scripts
$ChwUpdateMutex = 'Global\CHR-Nexus-update'  # two runs at the same time would swap the program folders under each other

# ---------- read-only checks ----------
# One form for the ways the same SQL Server can be written. Only what is sure without asking the network.
function ConvertTo-ChwServerKey([string]$Server) {
    $s = $Server.Trim().ToLowerInvariant() -replace '^(tcp|lpc|np|admin):', ''
    $port = ''
    if ($s -match '^(.*),\s*(\d+)$') { $s = $Matches[1]; $port = $Matches[2] }
    $name, $instance = $s.Split('\', 2)
    if ($name -in '.', '(local)', 'localhost', '127.0.0.1', '::1', $env:COMPUTERNAME) { $name = 'localhost' }
    if ($instance -eq 'mssqlserver') { $instance = '' }
    if ($port -eq '1433' -and -not $instance) { $port = '' }
    return "$name\$instance,$port"
}

# Server and database of one settings file of the program, or $null. Never shows the content: it holds a password and a key.
function Get-ChwSettingsTarget([string]$File) {
    try {
        if (-not (Test-ChwExists $File) -or (Get-ChwDistrust $File)) { return $null }
        $b = New-Object Data.SqlClient.SqlConnectionStringBuilder "$((Read-ChwJson $File).ConnectionStrings.Main)"
        if (-not $b.DataSource -or -not $b.InitialCatalog) { return $null }
        return [pscustomobject]@{ Server = $b.DataSource; Database = $b.InitialCatalog }
    } catch { return $null }
}

# The program that runs must use the database of database.json. Otherwise the update would back up the wrong one and move the program.
function Assert-ChwSameDatabase($Db) {
    $app = Join-Path $ChwInstallDir "app\api\$ChwSettingsName"
    $previous = Join-Path $ChwInstallDir "app.previous\api\$ChwSettingsName"
    # after a cut off update app.previous is the good copy (install.ps1)
    if (((Test-Path -LiteralPath (Join-Path $ChwInstallDir $ChwUpdateMark)) -or -not (Test-ChwExists $app)) -and (Test-ChwExists $previous)) { $app = $previous }
    foreach ($file in (Join-Path $ChwDataDir "config\$ChwSettingsName"), $app) {
        $now = Get-ChwSettingsTarget $file
        $what = ''
        if (-not $now) { $what = "อ่านการตั้งค่าของโปรแกรมที่ทำงานอยู่ไม่ได้ หรือไฟล์ไม่ปลอดภัย: $file`n         database.json ชี้ไปที่ฐาน $($Db.Database) ที่ $($Db.Server)" }
        elseif ($now.Database -ne $Db.Database -or (ConvertTo-ChwServerKey $now.Server) -ne (ConvertTo-ChwServerKey $Db.Server)) {
            $what = "โปรแกรมที่ทำงานอยู่ใช้ฐาน $($now.Database) ที่ $($now.Server)`n         แต่ database.json ชี้ไปที่ฐาน $($Db.Database) ที่ $($Db.Server)"
        }
        if ($what) { throw "$what`n         ยังไม่ได้เปลี่ยนอะไร ถ้าตั้งใจย้ายฐาน ให้ทำให้จบด้วย $(Get-ChwCmd 'INSTALL-ALL.cmd') ถ้าไม่ได้ตั้งใจ ให้ถามผู้พัฒนา" }
    }
}

# Folder and size of the database backup, or $null when it is not on this computer or cannot be asked
function Get-ChwDbBackupNeed($Db) {
    if (-not (Test-ChwLocalServer $Db.Server)) { return $null }
    try {
        $c = Open-ChwSql -Server $Db.Server -Database $Db.Database -User $Db.User -Password $Db.Password
        try { $r = @(Invoke-ChwSql $c "SELECT CAST(SERVERPROPERTY('InstanceDefaultBackupPath') AS nvarchar(400)) AS Folder, (SELECT SUM(CAST(size AS bigint)) FROM sys.database_files) AS Pages")[0] } finally { $c.Dispose() }
        return [pscustomobject]@{ Folder = "$($r.Folder)"; Bytes = [long]$r.Pages * 8192 }
    } catch { return $null }
}

# Room for the new program, the ZIP of the uploaded files and, on the same drive, the database backup.
# Small package ($Plan): the whole new program counts, not only what is in the folder, and the copies on the drive of the package.
function Assert-ChwUpdateSpace($Db, $Plan) {
    $need = @{}
    $program = [IO.Path]::GetPathRoot($ChwInstallDir)
    if ($Plan) { $need[$program] = [long](Get-ChwInstallNeed $Plan.AppBytes) } else { $need[$program] = [long](Get-ChwInstallNeed) }
    if ($Plan -and $Plan.CopyBytes) {
        $folder = [IO.Path]::GetPathRoot($ChwRoot)
        if ($folder -match '^[A-Za-z]:') { $need[$folder] = [long]$need[$folder] + $Plan.CopyBytes }
    }
    $data = [IO.Path]::GetPathRoot($ChwDataDir)
    $storage = Join-Path $ChwDataDir 'storage'
    if (Test-Path -LiteralPath $storage) { $need[$data] = [long]$need[$data] + [long](Get-ChildItem -LiteralPath $storage -Recurse -File -Force | Measure-Object Length -Sum).Sum }
    $bak = Get-ChwDbBackupNeed $Db
    if ($bak -and $bak.Folder -match '^[A-Za-z]:\\') {
        $root = [IO.Path]::GetPathRoot($bak.Folder)
        if ($need.ContainsKey($root)) { $need[$root] += $bak.Bytes }
    }
    foreach ($root in $need.Keys) {
        $free = Get-ChwFreeSpace $root
        if ($free -lt $need[$root]) { throw ('พื้นที่ว่างไม่พอในไดรฟ์ {0} ต้องมีอย่างน้อย {1:n1} GB เหลือ {2:n1} GB ยังไม่ได้เปลี่ยนอะไร ให้เพิ่มที่ว่างแล้วรันใหม่' -f $root, ($need[$root] / 1GB), ($free / 1GB)) }
    }
}

# Scripts of this package that the database does not have yet. Read with the login of the program.
function Get-ChwUpdateScripts($Db) {
    $all = @((Read-ChwJson (Join-Path $PSScriptRoot 'db-order.json')).scripts | ForEach-Object { "$($_.file)" })
    try {
        $c = Open-ChwSql -Server $Db.Server -Database $Db.Database -User $Db.User -Password $Db.Password
        try {
            $done = @()
            if ([int]@(Invoke-ChwSql $c "SELECT CASE WHEN OBJECT_ID(N'dbo.ChwInstallLog', N'U') IS NULL THEN 0 ELSE 1 END AS Marked")[0].Marked -eq 1) {
                $done = @(Invoke-ChwSql $c 'SELECT Script FROM dbo.ChwInstallLog' | ForEach-Object { "$($_.Script)" })
            }
        } finally { $c.Dispose() }
    } catch { throw "ติดต่อฐานข้อมูล $($Db.Database) ที่ $($Db.Server) ไม่ได้ ยังไม่ได้เปลี่ยนอะไร ตรวจว่า SQL Server ทำงานอยู่ แล้วรันใหม่`n         $(Get-ChwErrorText $_)" }
    if ($done -notcontains 'BASE') { throw "ฐาน $($Db.Database) ไม่ใช่ฐานที่ตัวติดตั้งนี้สร้างไว้ จึงอัปเดตไม่ได้ ยังไม่ได้เปลี่ยนอะไร ให้ติดต่อผู้พัฒนา" }
    return @($all | Where-Object { $done -notcontains $_ })
}

# '' = this login can run the database step, otherwise why not (login or rights: another login may help).
# Everything another login cannot solve (disk, version, Windows-only mode, no connection) is thrown. Same checks as database.ps1.
function Test-ChwUpdateLogin($Db, [string]$User, [Security.SecureString]$Password) {
    . (Join-Path $PSScriptRoot 'database.ps1')       # functions only, in the scope of this function
    $minMajor = (Get-ChwDbPlan).MinMajor             # stops here when a database file of the package is missing or broken
    $other = @()
    try {
        $c = Open-ChwSql -Server $Db.Server -Database 'master' -User $User -Password $Password
        try { $info = Get-ChwServerInfo $c } finally { $c.Dispose() }
        $allowed = $info.PSObject.Copy(); $allowed.CanCreateDb = 1; $allowed.CanCreateLogin = 1
        $other = @(Get-ChwServerProblems $allowed $minMajor)
        if (-not $other.Count) {
            $problems = @(Get-ChwServerProblems $info $minMajor)
            if ($problems.Count) { return $problems -join "`n         " }
            $c = Open-ChwSql -Server $Db.Server -Database $Db.Database -User $User -Password $Password
            try { $owner = @(Invoke-ChwSql $c "SELECT DB_NAME() AS Name, IS_ROLEMEMBER('db_owner') AS IsOwner")[0].IsOwner } finally { $c.Dispose() }
            if ([int]$owner -ne 1) { return "บัญชีนี้ไม่มีสิทธิ์ db_owner ในฐาน $($Db.Database)" }
            return ''
        }
    } catch {
        $x = Get-ChwSqlException $_
        # login failed (184xx), database not open for this login (4060, 916), permission denied (229, 262, 297, 300)
        if ($x -and $x.Number -in 18456, 18452, 18470, 18486, 18487, 18488, 4060, 916, 229, 262, 297, 300) { return Get-ChwErrorText $_ }
        throw "ตรวจ SQL Server ก่อนอัปเดตไม่ได้ ยังไม่ได้เปลี่ยนอะไร: $(Get-ChwErrorText $_)"
    }
    throw "ยังอัปเดตไม่ได้ ยังไม่ได้เปลี่ยนอะไร: $($other -join "`n         ")"
}

# The build date at the end of "<sha> <yyyy-MM-dd>", or ''
function Get-ChwVersionDate([string]$Version) {
    if ($Version -match '(\d{4}-\d{2}-\d{2})$') { return $Matches[1] }
    return ''
}

function Write-ChwBackupPlace {
    if ($global:ChwBackupFile) { Write-Host "  ไฟล์สำรองฐานข้อมูล: $global:ChwBackupFile" -ForegroundColor Yellow }
    else { Write-Host '  ที่อยู่ไฟล์สำรอง (.bak) อยู่ในข้อความของขั้นสำรองด้านบน' -ForegroundColor Yellow }
    Write-Host "  log อยู่ที่ $ChwDataDir\logs (ถ้าแก้ไม่ได้ ให้ส่งโฟลเดอร์นี้ให้ผู้พัฒนา)"
}

# =====================================================================================================
# Returns the exit code
function Invoke-ChwUpdateSteps([string]$SqlUser, [Security.SecureString]$SqlPassword, [bool]$Unattended) {
    # ----- 1. nothing is changed in this part -----
    $small = Test-ChwSmallPackage
    if ($small -and (Test-ChwOwnPath "$ChwRoot\")) { throw "ชุดอัปเดตอยู่ใน $ChwInstallDir ยังไม่ได้เปลี่ยนอะไร ให้ย้ายไปวางบน Desktop แล้วรันใหม่" }
    $missing = Get-ChwPackageMissing -BeforeCopy
    if ($missing) { throw "ไฟล์ในชุดติดตั้งไม่ครบ ให้แตก ZIP ใหม่ทั้งชุด ที่ขาด: $($missing -join ', ')" }
    Assert-ChwDataDir
    $dbFile = Join-Path $ChwDataDir 'config\database.json'
    $installFile = Join-Path $ChwDataDir 'config\install.json'
    if (@($ChwInstallDir, $dbFile, $installFile | Where-Object { -not (Test-Path -LiteralPath $_) }).Count) {
        throw "เครื่องนี้ยังไม่เคยติดตั้งโปรแกรม (หรือติดตั้งไม่ครบ) จึงอัปเดตไม่ได้ ยังไม่ได้เปลี่ยนอะไร ให้ดับเบิลคลิก $(Get-ChwCmd 'INSTALL-ALL.cmd') แทน"
    }
    $db = Get-ChwDatabaseConfig $dbFile
    $last = Get-ChwLastInstall
    if (-not (Test-ChwIPv4Text "$($last.address)")) { throw "ไฟล์ตั้งค่าไม่มี IP ของเว็บ: $installFile ให้รัน $(Get-ChwCmd '3-INSTALL.cmd')" }
    [void](Start-ChwLog -Name 'update')

    $oldVersion = Get-ChwVersion $ChwInstallDir
    $newVersion = Get-ChwVersion $ChwRoot
    if ($small) { Assert-ChwUpdateFits $oldVersion }
    Assert-ChwSameDatabase $db
    $todo = @(Get-ChwUpdateScripts $db)
    $plan = $null       # full packages before files.json existed are not checked here
    if ($small -or (Test-Path -LiteralPath (Join-Path $ChwRoot 'files.json'))) { $plan = Get-ChwPackagePlan }
    Assert-ChwUpdateSpace $db $plan
    if ($todo.Count) {
        $why = Test-ChwUpdateLogin $db $SqlUser $SqlPassword
        if ($why -and -not $Unattended -and -not $SqlUser) {
            Write-Note "บัญชี Windows นี้ ($env:USERDOMAIN\$env:USERNAME) ปรับฐานข้อมูลไม่ได้: $why"
            $SqlUser = "$(Read-Default -Prompt 'SQL login ของผู้ดูแล SQL Server เช่น sa (กด Enter = ยกเลิก)' -Default '')"
            if (-not $SqlUser) { Write-Note 'ยกเลิก ยังไม่ได้ทำอะไร'; return 1 }
            $SqlPassword = Read-Secret -Prompt "รหัสผ่านของ $SqlUser (ไม่แสดงบนจอ)"
            $why = Test-ChwUpdateLogin $db $SqlUser $SqlPassword
        }
        if ($why) { throw "บัญชีที่ใช้ปรับฐานข้อมูลใช้ไม่ได้ ยังไม่ได้เปลี่ยนอะไร: $why" }
    }

    # ----- 2. the only question -----
    $suffix = ":$($last.port)"; if ([int]$last.port -eq 80) { $suffix = '' }
    $url = "http://$($last.address)$suffix"
    Write-Step 'ตรวจสิ่งที่จะอัปเดต'
    Write-Host "    รุ่นที่ติดตั้ง     $oldVersion"
    Write-Host "    รุ่นใหม่          $newVersion"
    if ($small) { Write-Host "    แบบชุด          ชุดเล็ก (small package): เปลี่ยน $($plan.Changes) จาก $($plan.List.Count) ไฟล์" }
    Write-Host "    SQL Server      $($db.Server)"
    Write-Host "    ฐานข้อมูล       $($db.Database)"
    Write-Host "    เว็บ            $url"
    Write-Host "    สคริปต์ฐานข้อมูลใหม่  $($todo.Count) ไฟล์"
    $oldDate = Get-ChwVersionDate $oldVersion; $newDate = Get-ChwVersionDate $newVersion
    if ($oldVersion -eq $newVersion) { Write-Note 'รุ่นเดียวกับที่ติดตั้งอยู่: จะติดตั้งซ้ำเพื่อซ่อม' }
    elseif ($oldDate -and $newDate -and $newDate -lt $oldDate) { Write-Note "ชุดนี้เก่ากว่ารุ่นที่ติดตั้งอยู่ ($newDate เก่ากว่า $oldDate) ฐานข้อมูลจะไม่ย้อนกลับ ถ้าไม่ได้ตั้งใจ ให้ตอบอย่างอื่นที่ไม่ใช่ Y" }
    if (-not $Unattended) {
        Write-Host '  ลำดับ: สำรองข้อมูล > ปรับฐานข้อมูล > ลงโปรแกรม (ช่วงลงโปรแกรมผู้ใช้เข้าเว็บไม่ได้ 1-3 นาที)'
        if ("$(Read-Default -Prompt 'พิมพ์ Y แล้วกด Enter เพื่อเริ่ม (Type Y and press Enter to start)' -Default '')" -notmatch '^[yY]$') { Write-Note 'ยกเลิก ยังไม่ได้ทำอะไร (Cancelled, nothing was changed)'; return 1 }
    }
    Write-Note 'ห้ามคลิกในหน้าต่างหรือปิดหน้าต่างนี้ (DO NOT CLICK IN OR CLOSE THIS WINDOW)'
    $login = @{}
    if ($SqlUser) { $login = @{ SqlUser = $SqlUser; SqlPassword = $SqlPassword } }

    # ----- 2b. small package: make the folder complete. Only the package folder changes, the program keeps running -----
    if ($small -and $plan.Copy.Count) {
        Write-Host ''
        Write-Host '######## เตรียมไฟล์ ########' -ForegroundColor Cyan
        Write-Host "  คัดลอกไฟล์ที่ไม่เปลี่ยน $($plan.Copy.Count) ไฟล์จากโปรแกรมที่ติดตั้งอยู่ (copying unchanged files)"
        try { Copy-ChwInstalledFiles $plan } catch {
            Write-Bad "เตรียมไฟล์ไม่สำเร็จ จึงหยุด ยังไม่ได้แตะฐานข้อมูลและโปรแกรมที่ติดตั้ง (database and program were not touched): $($_.Exception.Message)"
            Write-Host "  ตรวจพื้นที่ว่าง แล้วดับเบิลคลิก UPDATE.cmd อีกครั้ง จะทำต่อจากที่ค้าง (log: $ChwDataDir\logs)"
            return 1
        }
        Write-Ok 'ไฟล์ครบทั้งชุดแล้ว'
    }

    # ----- 3. backup: the program keeps running -----
    Write-Host ''
    Write-Host '######## สำรองข้อมูล ########' -ForegroundColor Cyan
    $global:ChwBackupFile = ''       # backup.ps1 puts the place of the .bak here
    $backup = Invoke-ChwStepCode 'backup.ps1' $login
    if ($backup -ne 0 -and $backup -ne 2) {
        Write-Bad 'สำรองข้อมูลไม่สำเร็จ จึงหยุด ยังไม่ได้แตะฐานข้อมูลและโปรแกรมที่ติดตั้ง (database and program were not touched)'
        Write-Host "  แก้ตามข้อความ [FAIL] ด้านบน แล้วดับเบิลคลิก UPDATE.cmd อีกครั้ง (log: $ChwDataDir\logs)"
        return 1
    }
    if ($backup -eq 2) { Write-Note 'สำรองแล้ว แต่ยังไม่ได้ตรวจไฟล์สำรอง ทำต่อ' }

    # ----- 4. database: the program keeps running -----
    if ($todo.Count) {
        Write-Host ''
        Write-Host '######## ปรับฐานข้อมูล ########' -ForegroundColor Cyan
        if ((Invoke-ChwStepCode 'database.ps1' ($login + @{ SqlServer = $db.Server; Database = $db.Database })) -ne 0) {
            Write-Bad 'ปรับฐานข้อมูลไม่สำเร็จ จึงหยุด โปรแกรมรุ่นเดิมยังไม่ถูกแตะ (ฐานข้อมูลอาจปรับไปแล้วบางส่วน)'
            Write-Host '  แก้ตามข้อความ [FAIL] ด้านบน แล้วดับเบิลคลิก UPDATE.cmd อีกครั้ง จะทำต่อจากสคริปต์ที่ค้าง'
            Write-ChwBackupPlace
            return 1
        }
    }

    # ----- 5. program: install.ps1 puts the old version back when the new one does not answer -----
    Write-Host ''
    Write-Host '######## ลงโปรแกรมรุ่นใหม่ ########' -ForegroundColor Cyan
    $global:ChwFilesLine = ''        # install.ps1 puts the result of its file check here
    if ((Invoke-ChwStepCode 'install.ps1' @{}) -ne 0) {
        Write-Host ''
        Write-Bad 'ลงโปรแกรมรุ่นใหม่ไม่สำเร็จ (ดูข้อความ [FAIL] ของตัวติดตั้งด้านบน)'
        $ChwHealthSeconds = 10
        # The old version only when it is proven: VERSION is written after a good install, the mark stands while app\ is in doubt
        $old = $oldVersion -and (Get-ChwVersion $ChwInstallDir) -eq $oldVersion -and (Test-Path -LiteralPath (Join-Path $ChwInstallDir 'app')) -and -not (Test-Path -LiteralPath (Join-Path $ChwInstallDir $ChwUpdateMark))
        if (Wait-ChwHealth ([int]$last.port)) {
            if ($old) { Write-Ok "เว็บยังใช้งานได้ด้วยรุ่นเดิม ($oldVersion) ที่ $url" }
            else { Write-Note "เว็บตอบที่ $url แต่ยืนยันไม่ได้ว่าเป็นรุ่นไหน ให้ดับเบิลคลิก UPDATE.cmd อีกครั้ง" }
        }
        else { Write-Bad "เว็บยังไม่ตอบ ให้ดับเบิลคลิก UPDATE.cmd อีกครั้ง ถ้ายังไม่ได้ ให้ส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนาทันที" }
        if ($todo.Count) { Write-Note 'ฐานข้อมูลปรับเป็นรุ่นใหม่แล้ว และจะไม่ย้อนกลับเอง ห้ามกู้ฐานจากไฟล์สำรองเองถ้าผู้พัฒนาไม่ได้บอก' }
        Write-ChwBackupPlace
        return 1
    }

    # ----- 6. proof -----
    Write-Step 'ตรวจเว็บหลังอัปเดต'
    if (-not (Wait-ChwHealth ([int]$last.port))) {
        Write-Bad "อัปเดตแล้ว แต่เว็บไม่ตอบ ให้ดับเบิลคลิก UPDATE.cmd อีกครั้ง หรือส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนา"
        Write-ChwBackupPlace
        return 1
    }
    Write-Ok 'เว็บตอบแล้ว'
    if ($small) { Remove-ChwCopies $plan }       # not after a failure: the next run then has the files already
    $unverified = "ไฟล์สำรองฐานข้อมูลยังไม่ได้ตรวจ ให้ผู้ดูแล SQL Server รัน $(Get-ChwCmd 'BACKUP.cmd') อีกครั้ง"
    if (-not (Test-ChwFirewall ([int]$last.port))) {
        Write-Bad "อัปเดตแล้ว แต่ไม่พบกฎ firewall ของพอร์ต $($last.port) เครื่องอื่นใน LAN อาจเข้าเว็บไม่ได้ (firewall rule missing)"
        Write-Host "  ให้ดับเบิลคลิก UPDATE.cmd อีกครั้ง ถ้ายังขึ้นข้อความนี้ ให้ผู้ดูแลระบบเปิดพอร์ต TCP $($last.port) ขาเข้า (Domain, Private)"
        Write-ChwBackupPlace
        if ($backup -eq 2) { Write-Note $unverified }
        return 3
    }
    Write-Host ''
    Write-Host '######## อัปเดตเสร็จแล้ว (UPDATE FINISHED) ########' -ForegroundColor Green
    Write-Host "  รุ่น $newVersion  ฐานข้อมูล $($db.Database)"
    if ($global:ChwFilesLine) { Write-Host "  $global:ChwFilesLine" -ForegroundColor Green }
    Write-Host "  ให้ผู้ใช้เปิดเว็บที่  $url"
    if ($global:ChwBackupFile) { Write-Host "  ไฟล์สำรองก่อนอัปเดต: $global:ChwBackupFile" }
    if ($backup -eq 2) { Write-Note $unverified; return 2 }
    return 0
}

# One update at a time
function Invoke-ChwUpdate([string]$SqlUser, [Security.SecureString]$SqlPassword, [bool]$Unattended) {
    $mutex = New-Object Threading.Mutex($false, $ChwUpdateMutex)
    $mine = $false
    try {
        try { $mine = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $mine = $true }
        if (-not $mine) { throw 'มีหน้าต่างอัปเดตอีกอันกำลังทำงานอยู่ ให้ใช้หน้าต่างนั้น หน้าต่างนี้ไม่ได้ทำอะไร' }
        return Invoke-ChwUpdateSteps $SqlUser $SqlPassword $Unattended
    } finally {
        if ($mine) { $mutex.ReleaseMutex() }
        $mutex.Dispose()
    }
}

# Dot-sourced by the tests: functions only
if ($MyInvocation.InvocationName -ne '.') {
    $code = 1
    try {
        Disable-ChwQuickEdit
        if (-not (Test-ChwAdmin)) { throw 'ต้องใช้สิทธิ์ผู้ดูแลเครื่อง ให้ดับเบิลคลิก UPDATE.cmd แล้วกด Yes' }
        Write-Host 'อัปเดต CHR-Nexus' -ForegroundColor Cyan
        $code = Invoke-ChwUpdate $SqlUser $SqlPassword ([bool]$Unattended)
    } catch {
        Write-Host ''
        Write-Bad $_.Exception.Message
    } finally { Stop-ChwLog }
    exit $code
}
