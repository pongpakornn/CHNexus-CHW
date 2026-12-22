<#
  Full backup: the database (new .bak, checked), the files of the program (new .zip) and its settings. Nothing old is overwritten or deleted.
  Usually started by BACKUP.cmd. The .bak is written by the SQL Server service, so it lies on the SQL SERVER COMPUTER.
    -BackupFolder              folder on the SQL Server computer; default = backup folder of the instance
    -SqlUser / -SqlPassword    login that may create databases (SQL Server demands that for the check); default = Windows login
    -Unattended                no questions; without such a login the backup is made but not checked, and the exit code is 2
  Exit code 0 = all made and checked, 2 = made, database file not checked, 1 = something failed.
#>
param(
    [string]$BackupFolder,
    [string]$SqlUser,
    [Security.SecureString]$SqlPassword,
    [switch]$Unattended
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\common.ps1')
. (Join-Path $PSScriptRoot 'lib\sql.ps1')

# Returns @{ Connection; CanVerify } or $null. BACKUP needs a right in the database, RESTORE VERIFYONLY needs CREATE DATABASE.
function Open-ChwBackupSql($Db, [string]$User, [Security.SecureString]$Password) {
    $c = $null
    try {
        $c = Open-ChwSql -Server $Db.Server -Database 'master' -User $User -Password $Password
        $r = @(Invoke-ChwSql $c "SELECT HAS_PERMS_BY_NAME(QUOTENAME(@db), 'DATABASE', 'BACKUP DATABASE') AS CanBackup, HAS_PERMS_BY_NAME(NULL, NULL, 'CREATE ANY DATABASE') AS CanVerify" @{ db = $Db.Database })[0]
        if ([int]$r.CanBackup -eq 1) { return @{ Connection = $c; CanVerify = ([int]$r.CanVerify -eq 1) } }
        $c.Dispose()
        return $null
    } catch { if ($c) { $c.Dispose() }; return $null }
}

function Get-ChwBackupLogin($Db) {
    $s = Open-ChwBackupSql $Db $SqlUser $SqlPassword
    if ($s -and $s.CanVerify) { return $s }
    if ($s) { $s.Connection.Dispose() }
    if ($SqlUser) { throw "ใช้ SQL login $SqlUser สำรองไม่ได้: รหัสผ่านไม่ถูก หรือไม่มีสิทธิ์สำรองและสร้างฐานข้อมูล" }
    if (-not $Unattended) {
        Write-Note 'บัญชี Windows นี้ไม่มีสิทธิ์พอสำหรับตรวจไฟล์สำรอง'
        $u = Read-Default -Prompt 'SQL login ของผู้ดูแล (กด Enter = สำรองด้วย login ของโปรแกรม แต่ตรวจไฟล์ไม่ได้)' -Default ''
        if ($u) {
            $s = Open-ChwBackupSql $Db $u (Read-Secret -Prompt "รหัสผ่านของ $u")
            if ($s) { return $s }
            throw "ใช้ SQL login $u สำรองไม่ได้: รหัสผ่านไม่ถูก หรือไม่มีสิทธิ์"
        }
    }
    $s = Open-ChwBackupSql $Db $Db.User $Db.Password
    if (-not $s) { throw 'ต่อ SQL Server เพื่อสำรองไม่ได้ ให้ตรวจว่า SQL Server ทำงานอยู่ แล้วรันใหม่' }
    $s.CanVerify = $false
    return $s
}

# $true = made and checked, $false = made but not checked
function Backup-ChwDatabase([string]$Stamp) {
    $db = Get-ChwDatabaseConfig (Join-Path $ChwDataDir 'config\database.json')
    $s = Get-ChwBackupLogin $db
    try {
        $r = @(Invoke-ChwSql $s.Connection "SELECT CAST(SERVERPROPERTY('InstanceDefaultBackupPath') AS nvarchar(400)) AS Folder, CAST(SERVERPROPERTY('MachineName') AS nvarchar(200)) AS Machine")[0]
        $folder = $BackupFolder
        if (-not $folder -and $Unattended) { $folder = "$($r.Folder)" }
        if (-not $folder) { $folder = Read-Default -Prompt "โฟลเดอร์เก็บไฟล์ .bak ในเครื่อง SQL Server ($($r.Machine))" -Default "$($r.Folder)" }
        if ($folder -notmatch '^([A-Za-z]:\\|\\\\)[^"*?<>|\r\n]*\z') { throw 'โฟลเดอร์ไม่ถูกต้อง ให้พิมพ์เต็ม เช่น D:\Backup' }
        $file = '{0}\{1}_{2}.bak' -f $folder.TrimEnd('\'), $db.Database, $Stamp
        Write-Host "  กำลังสำรองไปที่ $file"
        try {
            # New name each time and no INIT / FORMAT: an existing file can never be overwritten. COPY_ONLY leaves the backup plan of the customer alone.
            [void](Invoke-ChwSql $s.Connection 'BACKUP DATABASE @db TO DISK = @f WITH COPY_ONLY, CHECKSUM;' @{ db = $db.Database; f = $file } -TimeoutSec 0)
        } catch {
            $why = Get-ChwErrorText $_
            throw "สำรองฐานข้อมูลไม่สำเร็จ: $why`n         ถ้าเป็นเรื่องเปิดไฟล์ไม่ได้: โฟลเดอร์ต้องมีอยู่ในเครื่อง SQL Server และ service ของ SQL Server ต้องเขียนได้ ลองใช้โฟลเดอร์เริ่มต้น $($r.Folder)"
        }
        if ($s.CanVerify) {
            try { [void](Invoke-ChwSql $s.Connection 'RESTORE VERIFYONLY FROM DISK = @f WITH CHECKSUM;' @{ f = $file } -TimeoutSec 0) }
            catch { throw "ไฟล์สำรองตรวจไม่ผ่าน ห้ามใช้ไฟล์นี้: $file`n         $(Get-ChwErrorText $_)" }
            Write-Ok 'สำรองฐานข้อมูลแล้ว และตรวจไฟล์ผ่าน'
        } else { Write-Note 'สำรองฐานข้อมูลแล้ว แต่ยังไม่ได้ตรวจไฟล์ เพราะ login นี้ไม่มีสิทธิ์ ให้รันใหม่ด้วย login ของผู้ดูแล SQL Server' }
        Write-Host "  ไฟล์ .bak อยู่ในเครื่อง SQL Server ชื่อ $($r.Machine) (ไม่ใช่เครื่องนี้ ถ้าเป็นคนละเครื่อง):" -ForegroundColor Yellow
        Write-Host "      $file" -ForegroundColor Yellow
        $global:ChwBackupFile = "$file (ในเครื่อง SQL Server $($r.Machine))"      # update.ps1 repeats it at the end
        return $s.CanVerify
    } finally { $s.Connection.Dispose() }
}

function Backup-ChwStorage([string]$Stamp) {
    $source = Join-Path $ChwDataDir 'storage'
    $files = @()
    if (Test-Path -LiteralPath $source) { $files = @(Get-ChildItem -LiteralPath $source -Recurse -File -Force) }
    if (-not $files.Count) { Write-Note "ยังไม่มีไฟล์ใน $source จึงไม่ได้ทำไฟล์ ZIP"; return }
    $target = Join-Path $ChwDataDir 'backup'
    Protect-ConfigFolder $target
    $zip = Join-Path $target "storage_$Stamp.zip"
    if (Test-Path -LiteralPath $zip) { throw "มีไฟล์ $zip อยู่แล้ว ให้รันใหม่" }
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    $part = "$zip.partial"          # the final name appears only when the file is complete
    try {
        [IO.Compression.ZipFile]::CreateFromDirectory($source, $part, [IO.Compression.CompressionLevel]::Fastest, $false)
        $z = [IO.Compression.ZipFile]::OpenRead($part)
        try { $n = @($z.Entries | Where-Object { $_.Name }).Count } finally { $z.Dispose() }
        if ($n -lt $files.Count) { throw "ไฟล์ใน ZIP ไม่ครบ ($n จาก $($files.Count))" }
        [IO.File]::Move($part, $zip)
    } catch {
        if (Test-Path -LiteralPath $part) { [IO.File]::Delete($part) }
        throw "สำรองไฟล์รูปและเอกสารไม่สำเร็จ: $($_.Exception.Message)`n         ถ้ามีไฟล์กำลังถูกใช้อยู่ ให้รอสักครู่แล้วรันใหม่"
    }
    Write-Ok "สำรองไฟล์รูปและเอกสาร $n ไฟล์แล้ว อยู่ในเครื่องนี้: $zip"
}

# Without this file a rebuilt server gets a new Jwt:Key. It holds secrets, so it only goes to the closed folder in the data dir.
function Backup-ChwSettings([string]$Stamp) {
    $source = Join-Path $ChwDataDir "config\$ChwSettingsName"
    if (-not (Test-Path -LiteralPath $source)) { Write-Note 'ยังไม่มีไฟล์ตั้งค่าของโปรแกรม (ยังไม่ได้รัน 3-INSTALL.cmd) จึงไม่ได้สำรอง'; return }
    $target = Join-Path $ChwDataDir 'backup'
    Protect-ConfigFolder $target
    $copy = Join-Path $target ('{0}_{1}.json' -f [IO.Path]::GetFileNameWithoutExtension($ChwSettingsName), $Stamp)
    [IO.File]::Copy($source, $copy, $false)
    Write-Ok "สำรองไฟล์ตั้งค่าแล้ว: $copy"
    Write-Note 'ไฟล์นี้มีรหัสผ่านและกุญแจลับของระบบ ห้ามส่งทางแชทหรืออีเมล เก็บในที่ที่เฉพาะผู้ดูแลเปิดได้'
}

function Invoke-ChwBackup {
    $stamp = Get-ChwStamp
    $code = 0
    Write-Step 'สำรองฐานข้อมูล'
    try { if (-not (Backup-ChwDatabase $stamp)) { $code = 2 } } catch { Write-Bad (Get-ChwErrorText $_); $code = 1 }
    Write-Step 'สำรองไฟล์รูป แชท ลายเซ็น'
    try { Backup-ChwStorage $stamp } catch { Write-Bad (Get-ChwErrorText $_); $code = 1 }
    Write-Step 'สำรองไฟล์ตั้งค่า'
    try { Backup-ChwSettings $stamp } catch { Write-Bad (Get-ChwErrorText $_); $code = 1 }
    Write-Step 'สรุป'
    if ($code -eq 1) { Write-Bad 'สำรองไม่ครบ แก้ตามข้อความด้านบนแล้วรันใหม่' }
    else { Write-Host '  ให้คัดลอกไฟล์ที่ได้ทั้งหมดไปเก็บที่เครื่องอื่น ไฟล์เก่าไม่ถูกลบ ให้ลบเองเมื่อที่ว่างใกล้เต็ม' }
    return $code
}

# Dot-sourced by the tests: functions only
if ($MyInvocation.InvocationName -ne '.') {
    $code = 1
    try {
        if (-not (Test-ChwAdmin)) { throw 'ต้องใช้สิทธิ์ผู้ดูแลเครื่อง ให้ดับเบิลคลิก BACKUP.cmd แล้วกด Yes' }
        [void](Start-ChwLog -Name 'backup')
        $code = Invoke-ChwBackup
    } catch {
        Write-Host ''
        Write-Bad (Get-ChwErrorText $_)
    } finally { Stop-ChwLog }
    exit $code
}
