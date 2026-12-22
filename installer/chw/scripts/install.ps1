<#
  Installs or updates CHR-Nexus on this Windows Server. First install and update are the same command.
  Usually started by 3-INSTALL.cmd or INSTALL-ALL.cmd. Everything the caller leaves out is asked for.
    -Unattended            no questions: what is left out becomes the last used value or the default
    -Address / -HostName   what users type in the browser (IP address / computer name)
    -Port                  LAN port, default 3200
    -ApiPort / -WebPort    internal ports (127.0.0.1), only when 5080 / 3000 are taken by another program
    -TestRoot              tests only: install dir and data dir below this folder
#>
param(
    [string]$Address,
    [string]$HostName,
    [int]$Port,
    [int]$ApiPort,
    [int]$WebPort,
    [switch]$Unattended,
    [string]$TestRoot
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot 'lib\common.ps1')
if ($TestRoot) {
    $ChwInstallDir = Join-Path $TestRoot 'install\CHR-Nexus'
    $ChwDataDir = Join-Path $TestRoot 'data\CHR-Nexus'
}
$ChwLeftoverSeconds = 10

# =====================================================================================================
# System calls. The tests replace the functions in this block.
# =====================================================================================================
function Get-ChwServiceState([string]$Name) {
    $s = Get-Service -Name $Name -ErrorAction SilentlyContinue
    if ($s) { return "$($s.Status)" }
    return ''
}

function Register-ChwService([string]$Name) {
    if (-not (Get-ChwServiceState $Name)) {
        $r = Invoke-ChwNative (Join-Path $ChwInstallDir "services\$Name.exe") @('install')
        if ($r.ExitCode -ne 0 -or -not (Get-ChwServiceState $Name)) { throw "สร้าง service $Name ไม่สำเร็จ (รหัส $($r.ExitCode)): $($r.Output)" }
    }
    # Low-rights account and delayed start are set here as well, so an older registration is corrected too
    $svc = Get-CimInstance Win32_Service -Filter "Name='$Name'"
    if ($svc.StartName -ne 'NT AUTHORITY\LocalService') {
        $r = Invoke-CimMethod -InputObject $svc -MethodName Change -Arguments @{ StartName = 'NT AUTHORITY\LocalService'; StartPassword = '' }
        if ($r.ReturnValue -ne 0) { throw "ตั้งบัญชีของ service $Name ไม่สำเร็จ (รหัส $($r.ReturnValue))" }
    }
    $r = Invoke-ChwNative (Join-Path $env:SystemRoot 'System32\sc.exe') @('config', $Name, 'start=', 'delayed-auto')
    if ($r.ExitCode -ne 0) { throw "ตั้งให้ service $Name เปิดเองตอนเปิดเครื่องไม่สำเร็จ (รหัส $($r.ExitCode))" }
}

function Start-ChwService([string]$Name) {
    $s = Get-Service -Name $Name
    # Start() throws while the service is still changing its state
    if ("$($s.Status)" -eq 'StopPending') { $s.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(90)); $s.Refresh() }
    if ("$($s.Status)" -eq 'Stopped') { $s.Start() }
    $s.WaitForStatus('Running', [TimeSpan]::FromSeconds(60))
}

function Stop-ChwService([string]$Name) {
    $s = Get-Service -Name $Name -ErrorAction SilentlyContinue
    if (-not $s -or "$($s.Status)" -eq 'Stopped') { return }
    if ("$($s.Status)" -ne 'StopPending') { $s.Stop() }
    $s.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(90))
}

function Unregister-ChwService([string]$Name) {
    if (-not (Get-ChwServiceState $Name)) { return }
    $r = Invoke-ChwNative (Join-Path $env:SystemRoot 'System32\sc.exe') @('delete', $Name)
    if ($r.ExitCode -ne 0) { throw "ลบ service $Name ไม่สำเร็จ (รหัส $($r.ExitCode))" }
}

function Set-ChwFirewall([int]$LanPort) {
    if (Test-ChwFirewall $LanPort) { return }      # a right rule stays: removing it first could leave the PCs shut out
    Remove-ChwFirewall
    New-NetFirewallRule -Name $ChwFirewallName -DisplayName "CHR-Nexus $LanPort" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $LanPort -Profile Domain, Private | Out-Null
}

function Remove-ChwFirewall {
    if (Get-NetFirewallRule -Name $ChwFirewallName -ErrorAction SilentlyContinue) { Remove-NetFirewallRule -Name $ChwFirewallName }
}

# Same connection string as the API will use. Returns '' or the reason in Thai.
function Test-ChwDatabase([string]$ConnectionString) {
    $c = New-Object Data.SqlClient.SqlConnection $ConnectionString
    try {
        $c.Open()
        $cmd = $c.CreateCommand()
        $cmd.CommandText = "SELECT CASE WHEN OBJECT_ID(N'Nexus.Users', N'U') IS NULL THEN 0 ELSE 1 END"
        if ([int]$cmd.ExecuteScalar() -ne 1) { return "ฐานข้อมูลยังไม่มีตารางของ CHR-Nexus ให้รัน $(Get-ChwCmd '2-DATABASE.cmd') ให้ผ่านก่อน" }
        return ''
    } catch {
        $e = $_.Exception
        while ($e.InnerException) { $e = $e.InnerException }
        return "ต่อฐานข้อมูลไม่ได้: $($e.Message)`n         ตรวจว่า SQL Server เปิดอยู่ แล้วรัน $(Get-ChwCmd '2-DATABASE.cmd' -Again) อีกครั้ง"
    } finally { $c.Dispose() }
}

# =====================================================================================================

# ---------- folders (only below the install dir) ----------
function Assert-ChwInside([string]$Path) {
    $full = [IO.Path]::GetFullPath($Path)
    if (-not $full.StartsWith($ChwInstallDir.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { throw "หยุด: $full อยู่นอกโฟลเดอร์ติดตั้ง" }
    return $full
}

function Remove-ChwDir([string]$Path) {
    $full = Assert-ChwInside $Path
    # IO.Directory.Delete does not follow links out of the folder
    if (Test-Path -LiteralPath $full) { Invoke-ChwRetry { if ([IO.Directory]::Exists($full)) { [IO.Directory]::Delete($full, $true) } } }
}

function Move-ChwDir([string]$From, [string]$To) {
    $a = Assert-ChwInside $From; $b = Assert-ChwInside $To
    Invoke-ChwRetry { [IO.Directory]::Move($a, $b) }
}

# robocopy: comes with Windows, copes with long paths, leaves access lists of the source behind
function Copy-ChwDir([string]$From, [string]$To) {
    $r = Invoke-ChwNative (Join-Path $env:SystemRoot 'System32\robocopy.exe') @($From, (Assert-ChwInside $To), '/E', '/A-:RSH', '/R:3', '/W:2', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
    if ($r.ExitCode -ge 8) { throw "คัดลอกไฟล์ไม่ครบ (รหัส $($r.ExitCode)) ตรวจพื้นที่ว่างแล้วรันใหม่ $($r.Output)" }
}

# ---------- services ----------
function Start-ChwServices { foreach ($n in $ChwServices) { Start-ChwService $n } }

function Stop-ChwServices {
    $names = @($ChwServices); [array]::Reverse($names)
    foreach ($n in $names) {
        try { Stop-ChwService $n } catch { throw "หยุด service $n ไม่ได้ ให้รอ 1 นาทีแล้วรันใหม่ ($($_.Exception.Message))" }
    }
    Stop-ChwLeftover
}

# A child process can outlive its service. It is recognised by its full path in our install dir, never by its name.
function Stop-ChwLeftover {
    $until = [DateTime]::UtcNow.AddSeconds($ChwLeftoverSeconds)
    do {
        $left = @(Get-Process | Where-Object { Test-ChwOwnPath $_.Path })
        if (-not $left) { return }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $until)
    foreach ($p in $left) { if (Test-ChwOwnPath $p.Path) { $p.Kill(); [void]$p.WaitForExit(10000) } }
}

# Fills the placeholders of one service definition and refuses a file where one is missing or left over
function Expand-ChwServiceXml([string]$Text, [int]$LanPort, [int]$ApiPort, [int]$WebPort) {
    $values = @{ INSTALL_DIR = $ChwInstallDir; DATA_DIR = $ChwDataDir; API_PORT = "$ApiPort"; WEB_PORT = "$WebPort"; LAN_PORT = "$LanPort" }
    foreach ($k in $values.Keys) { $Text = $Text.Replace("@@$k@@", [Security.SecurityElement]::Escape($values[$k])) }
    if ($Text -match '@@[A-Z_]+@@') { throw "ไฟล์ service มีช่องที่ไม่รู้จัก: $($Matches[0])" }
    [void][xml]$Text
    return $Text
}

# The ports are only real if the package files take them from the installer
function Test-ChwServiceFiles {
    $need = @{ 'chr-nexus-api' = '@@API_PORT@@'; 'chr-nexus-web' = '@@WEB_PORT@@'; 'chr-nexus-caddy' = '@@LAN_PORT@@' }
    foreach ($n in $ChwServices) {
        $text = [IO.File]::ReadAllText((Join-Path $ChwRoot "payload\services\$n.xml"))
        if (-not $text.Contains($need[$n])) { throw "ชุดติดตั้งไม่ถูกต้อง: $n.xml ไม่มี $($need[$n]) ให้แจ้งผู้พัฒนา" }
    }
}

function Copy-ChwServiceFiles([int]$LanPort, [int]$ApiPort, [int]$WebPort) {
    $dir = Join-Path $ChwInstallDir 'services'
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    foreach ($n in $ChwServices) {
        $xml = Expand-ChwServiceXml ([IO.File]::ReadAllText((Join-Path $ChwRoot "payload\services\$n.xml"))) $LanPort $ApiPort $WebPort
        Invoke-ChwRetry { [IO.File]::Copy((Join-Path $ChwRoot 'payload\services\WinSW-x64.exe'), (Join-Path $dir "$n.exe"), $true) }
        Write-ChwText (Join-Path $dir "$n.xml") $xml
    }
}

# ---------- settings ----------
function ConvertTo-ChwMap($Value) {
    if ($Value -is [Management.Automation.PSCustomObject]) {
        $map = [ordered]@{}
        foreach ($p in $Value.PSObject.Properties) { $map[$p.Name] = ConvertTo-ChwMap $p.Value }
        return $map
    }
    if ($Value -is [array]) { $items = @($Value | ForEach-Object { ConvertTo-ChwMap $_ }); return , $items }
    return $Value
}

# Path "A:B:C" as in the .NET settings. Without -Force a value that is already there stays.
function Set-ChwSetting($Map, [string]$Path, $Value, [switch]$Force) {
    $parts = $Path.Split(':')
    for ($i = 0; $i -lt $parts.Length - 1; $i++) {
        if ($Map[$parts[$i]] -isnot [Collections.IDictionary]) { $Map[$parts[$i]] = [ordered]@{} }
        $Map = $Map[$parts[$i]]
    }
    if ($Force -or -not $Map.Contains($parts[-1])) { $Map[$parts[-1]] = $Value }
}

function New-ChwConnectionString($Db) {
    $b = New-Object Data.SqlClient.SqlConnectionStringBuilder
    $b['Data Source'] = "$($Db.server)"
    $b['Initial Catalog'] = "$($Db.database)"
    $b['User ID'] = "$($Db.user)"
    $b['Password'] = "$($Db.password)"
    $b['Encrypt'] = $true     # what the API does by default; written out so that the test here behaves the same
    $b['TrustServerCertificate'] = [bool]$Db.trustServerCertificate
    return $b.ConnectionString
}

# Every key of appsettings.json that names a folder. The defaults there are servers of another company.
# One folder per database: files are named by user id or code, so those of a trial database would show up in the real one.
function Get-ChwStorageFolders([string]$Database) {
    $s = Join-Path $ChwDataDir "storage\$Database"
    return [ordered]@{
        'Storage:Root'                  = $s
        'Storage:ImagesRoot'            = Join-Path $s 'product-images'
        'Storage:DocumentsRoot'         = Join-Path $s 'documents'
        'Storage:ImageFallback:Stock'   = Join-Path $s 'image-fallback\stock'
        'Storage:ImageFallback:Legacy'  = Join-Path $s 'image-fallback\legacy'
        'Storage:ImageFallback:StorePc' = Join-Path $s 'image-fallback\storepc'
        'Storage:ChatFiles'             = Join-Path $s 'chat\files'
        'Storage:ChatImages'            = Join-Path $s 'chat\images'
        'Storage:Signatures'            = Join-Path $s 'signatures'
        'Storage:DirectExcelRoots'      = @(Join-Path $s 'excel')
    }
}

# Database that existing settings belong to; '' when it cannot be read
function Get-ChwSettingsDatabase($Settings) {
    try { return (New-Object Data.SqlClient.SqlConnectionStringBuilder "$($Settings.ConnectionStrings.Main)").InitialCatalog } catch { return '' }
}

function New-ChwSettings($Db, $Existing, [string[]]$Origins) {
    $m = [ordered]@{}
    if ($Existing) { $m = ConvertTo-ChwMap $Existing }
    # Another database than before (trial -> real): own files, and sessions of the old one must not work here
    $moved = [bool]$Existing -and (Get-ChwSettingsDatabase $Existing) -ne "$($Db.database)"

    # database.json is the source for these two: running 2-DATABASE again must have an effect
    Set-ChwSetting $m 'ConnectionStrings:Main' (New-ChwConnectionString $Db) -Force
    Set-ChwSetting $m 'StorePc:Database' "$($Db.database)" -Force
    Set-ChwSetting $m 'ConnectionStrings:Erp' ''
    Set-ChwSetting $m 'ConnectionStrings:OeeSource' ''

    # The key must stay the same in an update, otherwise everybody is logged out and printed employee cards stop working
    $key = ''
    if ($m['Jwt'] -is [Collections.IDictionary]) { $key = "$($m['Jwt']['Key'])" }
    if ($moved -or $key.Trim().Length -lt 32) { Set-ChwSetting $m 'Jwt:Key' (New-RandomSecret -Length 64) -Force }
    Set-ChwSetting $m 'Jwt:CookieName' 'chr_token_chw'

    # Machine data feed: OEE is not part of this installation. The feed stays off without Oee:FeedHello.
    Set-ChwSetting $m 'Oee:FeedHost' '127.0.0.1'
    Set-ChwSetting $m 'Oee:FeedHello' ''
    Set-ChwSetting $m 'Oee:FeedForce' 'false'

    $folders = Get-ChwStorageFolders "$($Db.database)"
    foreach ($k in $folders.Keys) { Set-ChwSetting $m $k $folders[$k] -Force:$moved }
    # A file, not a folder: PR export appends to this workbook (ExportService), placed in the direct Excel folder
    Set-ChwSetting $m 'Storage:PrExcelTarget' (Join-Path $folders['Storage:DirectExcelRoots'][0] 'pr-export.xlsx') -Force:$moved

    $old = @()
    if ($m['Cors'] -is [Collections.IDictionary]) { $old = @($m['Cors']['Origins']) }
    Set-ChwSetting $m 'Cors:Origins' @($old + $Origins | Where-Object { $_ } | Select-Object -Unique) -Force
    return $m
}

function Get-ChwOrigins([string]$Address, [string]$HostName, [int]$LanPort) {
    $suffix = ":$LanPort"
    if ($LanPort -eq 80) { $suffix = '' }     # a browser leaves out port 80
    return @(@($Address, $HostName, 'localhost', '127.0.0.1') | Where-Object { $_ } | ForEach-Object { "http://$($_.ToLowerInvariant())$suffix" } | Select-Object -Unique)
}

# The one file in app\api with passwords. Rights first, content second.
function Write-ChwAppSettings([string]$ApiDir) {
    $file = Join-Path $ApiDir $ChwSettingsName
    if (Test-Path -LiteralPath $file) { [IO.File]::Delete($file) }
    [IO.File]::Create($file).Dispose()
    Set-ChwAcl -Path $file -Grants @(@{ Sid = $ChwSidLocalService; Rights = 'Read' })
    [IO.File]::WriteAllBytes($file, [IO.File]::ReadAllBytes((Join-Path $ChwDataDir "config\$ChwSettingsName")))
}

# ---------- rights ----------
# Install dir: LocalService reads and runs, nobody but administrators can change it, ordinary users have no access at all
function Protect-ChwInstallDir {
    if (-not (Test-Path -LiteralPath $ChwInstallDir)) { New-Item -ItemType Directory -Path $ChwInstallDir -Force | Out-Null }
    Set-ChwAcl -Path $ChwInstallDir -Grants @(@{ Sid = $ChwSidLocalService; Rights = 'ReadAndExecute' })
}

function Initialize-ChwDataFolders([string]$Database) {
    Initialize-ChwDataDir
    foreach ($n in 'storage', 'caddy') { New-ChwFolder (Join-Path $ChwDataDir $n) @(@{ Sid = $ChwSidLocalService; Rights = 'Modify' }) }
    # Chat refuses uploads when its folders are missing (ChatFiles.cs)
    foreach ($dir in (Get-ChwStorageFolders $Database).Values | ForEach-Object { $_ }) {
        if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null; Set-ChwOwner $dir }
    }
}

# ---------- logs ----------
# Last lines of the service logs, with our own secrets blanked out
function Show-ChwServiceLogs {
    $secrets = @()
    try {
        $s = Read-ChwJson (Join-Path $ChwDataDir "config\$ChwSettingsName")
        $secrets = @("$($s.Jwt.Key)", (New-Object Data.SqlClient.SqlConnectionStringBuilder "$($s.ConnectionStrings.Main)").Password) | Where-Object { $_ }
    } catch { Write-Note 'อ่านไฟล์ตั้งค่าไม่ได้ จึงไม่แสดง log'; return }
    foreach ($n in $ChwServices) {
        foreach ($end in 'err.log', 'out.log', 'wrapper.log') {
            $file = Join-Path $ChwDataDir "logs\$n.$end"
            if (-not (Test-Path -LiteralPath $file)) { continue }
            $lines = @(Get-Content -LiteralPath $file -Tail 12 -Encoding UTF8 -ErrorAction SilentlyContinue)
            if (-not $lines) { continue }
            Write-Host "  --- $n.$end"
            foreach ($line in $lines) {
                foreach ($x in $secrets) { $line = $line.Replace($x, '***') }
                Write-Host "      $line"
            }
        }
    }
    Write-Host "  log ทั้งหมดอยู่ที่ $ChwDataDir\logs"
}

# ---------- rollback ----------
function Restore-ChwPrevious([int]$OldPort) {
    Write-Step 'ใส่โปรแกรมรุ่นเดิมกลับ'
    $app = Join-Path $ChwInstallDir 'app'; $prev = Join-Path $ChwInstallDir 'app.previous'; $failed = Join-Path $ChwInstallDir 'app.failed'
    try { Stop-ChwServices }
    catch {
        # The new program hangs. Stop the others the normal way, then end what still runs from our install dir (never by name).
        Write-Note $_.Exception.Message
        $names = @($ChwServices); [array]::Reverse($names)
        foreach ($n in $names) { try { Stop-ChwService $n } catch { Write-Note "$n ไม่ยอมหยุด จะปิดโปรเซสของโปรแกรมเราแทน" } }
        try { Stop-ChwLeftover } catch { Write-Note $_.Exception.Message }
        # nothing was moved yet: app.previous and the mark stay when we give up here
        if (@(Get-Process | Where-Object { Test-ChwOwnPath $_.Path }).Count) { throw 'ปิดโปรแกรมรุ่นใหม่ไม่ได้ จึงยังใส่รุ่นเดิมกลับไม่ได้ ให้ restart เครื่องแล้วรันใหม่' }
    }
    if (Test-Path -LiteralPath $prev) {
        Remove-ChwDir $failed
        if (Test-Path -LiteralPath $app) { Move-ChwDir $app $failed }
        Move-ChwDir $prev $app
    }
    $svcPrev = Join-Path $ChwInstallDir 'services.previous'
    if (Test-Path -LiteralPath $svcPrev) { Copy-ChwDir $svcPrev (Join-Path $ChwInstallDir 'services') }
    $oldSettings = Join-Path $app "api\$ChwSettingsName"
    if (Test-Path -LiteralPath $oldSettings) { [IO.File]::Copy($oldSettings, (Join-Path $ChwDataDir "config\$ChwSettingsName"), $true); Set-ChwOwner (Join-Path $ChwDataDir "config\$ChwSettingsName") }
    Start-ChwServices
    [IO.File]::Delete((Join-Path $ChwInstallDir $ChwUpdateMark))
    $ok = Wait-ChwHealth $OldPort
    try { Remove-ChwDir $failed; Remove-ChwDir $svcPrev } catch { Write-Note "ลบไฟล์ที่ไม่ใช้แล้วไม่ได้ ($failed) รอบหน้าจะลบให้เอง" }
    return $ok
}

# ---------- ports ----------
# Stops with a clear text when another program has the port
function Assert-ChwPortFree([int]$Number, [string]$Fix, [switch]$Lan) {
    $o = Get-ChwPortOwner $Number
    if ($o -and $o.Ours) { return }
    if ($o) { throw "พอร์ต $Number ถูกใช้โดย $($o.Name) (PID $($o.ProcessId)) $($o.Path)`n         ห้ามปิดโปรแกรมนั้น $Fix" }
    if (-not (Test-ChwPortBind $Number -Lan:$Lan)) { throw "Windows กันพอร์ต $Number ไว้ $Fix" }
}

# =====================================================================================================
function Invoke-ChwInstall {
    param([string]$Address, [string]$HostName, [int]$Port, [int]$ApiPort, [int]$WebPort, [switch]$Unattended)

    $app = Join-Path $ChwInstallDir 'app'
    $new = Join-Path $ChwInstallDir 'app.new'
    $prev = Join-Path $ChwInstallDir 'app.previous'
    $services = Join-Path $ChwInstallDir 'services'
    $svcPrev = Join-Path $ChwInstallDir 'services.previous'
    $mark = Join-Path $ChwInstallDir $ChwUpdateMark
    $config = Join-Path $ChwDataDir 'config'
    $settingsFile = Join-Path $config $ChwSettingsName
    $installFile = Join-Path $config 'install.json'     # address and ports of the last good install, no secrets (Get-ChwLastInstall)

    # ----- 1. nothing is changed in this part -----
    Write-Step 'ตรวจก่อนติดตั้ง'
    if (Test-ChwOwnPath "$ChwRoot\") { throw "ชุดติดตั้งอยู่ใน $ChwInstallDir ให้ลบโฟลเดอร์ชุดติดตั้งนี้ แล้วแตกไฟล์ ZIP ต้นฉบับใหม่บน Desktop ของบัญชีผู้ดูแลเครื่อง และรันจากที่นั่น" }
    $missing = Get-ChwPackageMissing
    if ($missing) { throw (Get-ChwMissingText $missing) }
    Test-ChwServiceFiles
    $list = $null       # packages before files.json existed: no file check, and no word about it
    if (Test-Path -LiteralPath (Join-Path $ChwRoot 'files.json')) { $list = Read-ChwFileList }
    Assert-ChwDataDir
    $newVersion = Get-ChwVersion $ChwRoot
    Write-Ok "ไฟล์ครบ รุ่น $newVersion"

    $db = Read-ChwJson (Join-Path $config 'database.json')
    foreach ($k in 'server', 'database', 'user', 'password') { if (-not "$($db.$k)") { throw "database.json ไม่มีค่า $k ให้รัน $(Get-ChwCmd '2-DATABASE.cmd') ใหม่" } }
    # Same rule as sql.ps1 (CHR-Nexus alone is the database of another company) and within what Program.cs and StorePcWrite.cs accept
    if ($db.database -cnotmatch '^CHR-Nexus-CHW[A-Za-z0-9_-]{0,80}$') { throw "ชื่อฐานข้อมูล '$($db.database)' ใช้ไม่ได้ ต้องขึ้นต้นด้วย CHR-Nexus-CHW ให้รัน $(Get-ChwCmd '2-DATABASE.cmd') ใหม่" }
    $why = Test-ChwDatabase (New-ChwConnectionString $db)
    if ($why) { throw $why }
    Write-Ok "ต่อฐานข้อมูล $($db.database) ที่ $($db.server) ได้"

    $need = Get-ChwInstallNeed
    if ((Get-ChwFreeSpace $ChwInstallDir) -lt $need) { throw ('พื้นที่ว่างไม่พอ ต้องมีอย่างน้อย {0:n1} GB' -f ($need / 1GB)) }

    $oldVersion = Get-ChwVersion $ChwInstallDir          # written only after a good health check
    $isUpdate = [bool]$oldVersion -and ((Test-Path -LiteralPath $app) -or (Test-Path -LiteralPath $prev))
    $last = Get-ChwLastInstall

    $existing = $null
    foreach ($f in $settingsFile, (Join-Path $app "api\$ChwSettingsName")) {
        if ($existing -or -not (Test-ChwExists $f)) { continue }
        # Settings that an ordinary user could have written may hold a Jwt:Key that he knows
        $distrust = Get-ChwDistrust $f
        if ($distrust) { Write-Note "ไม่ใช้ค่าตั้งเดิมใน $f เพราะ$distrust" } else { $existing = Read-ChwJson $f }
    }

    # ----- 2. questions -----
    if ($isUpdate) { Write-Step "อัปเดตจากรุ่น $oldVersion เป็น $newVersion (ระหว่างนี้ผู้ใช้จะเข้าเว็บไม่ได้ 1-3 นาที)" }
    else { Write-Step "ติดตั้งครั้งแรก รุ่น $newVersion" }
    if (-not $Address) {
        if (-not $Unattended) { $Address = Read-ChwAddress "$($last.address)" }
        elseif ($last.address) { $Address = $last.address }
        else { $Address = "$((Get-ChwIPv4 | Select-Object -First 1).Address)" }
    }
    if (-not (Test-ChwIPv4Text $Address)) { throw "IP ไม่ถูกต้อง: $Address" }
    $namePattern = '^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$'
    if (-not $HostName) {
        $d = "$($last.name)"; if (-not $d) { $d = "$env:COMPUTERNAME" }
        if ($d -notmatch $namePattern) { $d = ''; Write-Note "ชื่อเครื่องนี้ใช้ในที่อยู่เว็บไม่ได้ ผู้ใช้จะเข้าด้วย IP $Address" }
        if ($Unattended) { $HostName = $d } else { $HostName = Read-Default -Prompt 'ชื่อเครื่องที่ผู้ใช้จะพิมพ์แทน IP' -Default $d }
    }
    if ($HostName -and $HostName -notmatch $namePattern) { throw "ชื่อเครื่องใช้ได้เฉพาะ A-Z a-z 0-9 . - _ : $HostName" }
    if (-not $Port) {
        $d = "$($last.port)"
        $t = $d; if (-not $Unattended) { $t = Read-Default -Prompt 'พอร์ต' -Default $d }
        if ($t -notmatch '^\d{1,5}$') { throw "พอร์ตไม่ถูกต้อง: $t" }
        $Port = [int]$t
    }
    if (-not $ApiPort) { $ApiPort = [int]$last.apiPort }
    if (-not $WebPort) { $WebPort = [int]$last.webPort }
    foreach ($p in $Port, $ApiPort, $WebPort) { if ($p -lt 1 -or $p -gt 65535) { throw "พอร์ตต้องอยู่ระหว่าง 1-65535: $p" } }
    if (@($Port, $ApiPort, $WebPort | Select-Object -Unique).Count -ne 3) { throw "พอร์ต $Port ชนกับพอร์ตภายใน ($ApiPort, $WebPort) ให้เลือกพอร์ตอื่น" }
    $other = 'ให้รันใหม่แล้วเลือกพอร์ตอื่น เช่น 3201'; if (Test-ChwSmallPackage) { $other = Get-ChwPortHint '-Port 3201' }
    Assert-ChwPortFree $Port $other -Lan
    Assert-ChwPortFree $ApiPort (Get-ChwPortHint '-ApiPort 5081')
    Assert-ChwPortFree $WebPort (Get-ChwPortHint '-WebPort 3001')
    Write-Ok "พอร์ต $Port $ApiPort $WebPort ใช้ได้"

    # ----- 3. copy beside the running program: users notice nothing yet -----
    Write-Step 'คัดลอกโปรแกรม (1-3 นาที)'
    Protect-ChwInstallDir
    Initialize-ChwDataFolders "$($db.database)"
    Protect-ConfigFolder $config
    foreach ($d in $new, (Join-Path $ChwInstallDir 'app.failed')) { Remove-ChwDir $d }
    Copy-ChwDir (Join-Path $ChwRoot 'payload\app') $new
    Write-Ok 'คัดลอกแล้ว'
    if ($list) {
        Write-Host '  ตรวจไฟล์ที่คัดลอกมา อาจใช้เวลา 1-2 นาที (checking the copied files)'
        $check = Test-ChwProgram $list $new
        if ($check.Wrong.Count) {
            try { Remove-ChwDir $new } catch { }        # the next run removes it as well
            throw "ไฟล์โปรแกรมที่คัดลอกมาไม่ถูกต้อง $($check.Wrong.Count) ไฟล์ (copied files are wrong):`n           $(Format-ChwNames $check.Wrong)" +
                "`n         ยังไม่ได้หยุดหรือเปลี่ยนโปรแกรมที่ติดตั้งอยู่ ให้รัน $(Get-ChwCmd '3-INSTALL.cmd' -Again) อีกครั้ง ถ้ายังขึ้นอีก ให้ลบโฟลเดอร์ชุดนี้ แล้วแตก ZIP ใหม่ และตรวจว่าโปรแกรมกำจัดไวรัสไม่ได้ลบไฟล์"
        }
        Write-Ok "ไฟล์ที่คัดลอกมาถูกต้องครบ $($check.Total) ไฟล์"
    }

    # ----- 4. swap and start. In an update every error from here on leads back to the old version -----
    $done = $false
    $problem = ''
    $swapping = $false
    $untouched = $false       # app\ is still the good program and only services may be stopped
    try {
        if ($isUpdate) {
            Write-Step 'หยุดโปรแกรมรุ่นเดิม'
            $prevIsGood = (Test-Path -LiteralPath $prev) -and ((Test-Path -LiteralPath $mark) -or -not (Test-Path -LiteralPath $app))
            if (-not $prevIsGood) {
                # normal case: app\ is the good copy
                Remove-ChwDir $prev
                Remove-ChwDir $svcPrev
                Copy-ChwDir $services $svcPrev
                Write-ChwText $mark $newVersion
                $swapping = $true
                $untouched = $true
                Stop-ChwServices
                Move-ChwDir $app $prev
                $untouched = $false
            } else {
                # the last update was cut off (power failure): app.previous is the good copy, app\ is not
                $swapping = $true
                Stop-ChwServices
                Remove-ChwDir $app
            }
        } else {
            Stop-ChwServices
            Remove-ChwDir $app       # left over from an install that never worked
        }
        Move-ChwDir $new $app

        Write-Step 'ตั้งค่าโปรแกรม'
        $settings = New-ChwSettings $db $existing (Get-ChwOrigins $Address $HostName $Port)
        $tmp = "$settingsFile.new"
        Write-ChwText $tmp ($settings | ConvertTo-Json -Depth 20)
        Set-ChwOwner $tmp
        Move-Item -LiteralPath $tmp -Destination $settingsFile -Force
        Write-ChwAppSettings (Join-Path $app 'api')
        Copy-ChwServiceFiles $Port $ApiPort $WebPort
        $oldDb = Get-ChwSettingsDatabase $existing
        if ($existing -and $oldDb -ne "$($db.database)") { Write-Note "เปลี่ยนฐานข้อมูลจาก $oldDb เป็น $($db.database): ใช้โฟลเดอร์ไฟล์ใหม่ และผู้ใช้ต้อง login ใหม่ (ไฟล์ของฐานเดิมยังอยู่)" }
        elseif ($existing) { Write-Ok 'ใช้ค่าเดิม ผู้ใช้ไม่ต้อง login ใหม่' } else { Write-Ok 'สร้างค่าใหม่และรหัสลับใหม่แล้ว' }

        Write-Step 'เปิดโปรแกรม (รอได้ถึง 90 วินาที)'
        foreach ($n in $ChwServices) { Register-ChwService $n; Start-ChwService $n; Write-Ok $n }
        $done = Wait-ChwHealth $Port
        if (-not $done) { $problem = "เว็บไม่ตอบภายใน $ChwHealthSeconds วินาที" }
    } catch { $problem = $_.Exception.Message }

    if (-not $done) {
        Write-Bad $problem
        Show-ChwServiceLogs
        if ($untouched) {
            # Restore-ChwPrevious would stop at the same service and start nothing: just start what was stopped
            foreach ($n in $ChwServices) { try { Start-ChwService $n } catch { Write-Bad "เปิด service $n ไม่ได้: $($_.Exception.Message)" } }
            [IO.File]::Delete($mark)
            if (Wait-ChwHealth ([int]$last.port)) { throw "ยังไม่ได้อัปเดต โปรแกรมรุ่นเดิม ($oldVersion) ไม่ถูกแตะ และเปิดกลับใช้งานได้แล้ว ให้รอ 1 นาทีแล้วรันใหม่" }
            throw "ยังไม่ได้อัปเดต โปรแกรมรุ่นเดิม ($oldVersion) ไม่ถูกแตะ แต่เว็บยังไม่ตอบหลังเปิดกลับ ให้ restart เครื่องแล้วรันใหม่ หรือส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนา"
        }
        if ($isUpdate -and $swapping) {
            $back = $false
            try { $back = Restore-ChwPrevious ([int]$last.port) } catch { Write-Bad $_.Exception.Message }
            if ($back) { throw "อัปเดตไม่สำเร็จ แต่ใส่รุ่นเดิม ($oldVersion) กลับและใช้งานได้แล้ว ให้ส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนา" }
            throw "อัปเดตไม่สำเร็จ และรุ่นเดิมยังไม่ตอบ ให้รัน $(Get-ChwCmd '3-INSTALL.cmd' -Again) อีกครั้ง ถ้ายังไม่ได้ให้ส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนา"
        }
        if ($isUpdate) { throw "ยังไม่ได้อัปเดต รุ่นเดิม ($oldVersion) ไม่ถูกแตะ ให้รัน $(Get-ChwCmd '3-INSTALL.cmd' -Again) อีกครั้ง" }
        try { Stop-ChwServices } catch { Write-Bad $_.Exception.Message }
        throw "ติดตั้งไม่สำเร็จ แก้ตามข้อความด้านบนแล้วรัน 3-INSTALL.cmd อีกครั้ง หรือส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนา"
    }

    # ----- 4b. the program as it is installed now. The web is up already: this costs no downtime -----
    # No rollback here: the same files were right before the switch, so the cause is outside the package and can hit the old version
    # too, and users would be cut off a second time. The mark stays: app\ is not proven, the next run takes app.previous for the good one.
    if ($list) {
        $check = Test-ChwProgram $list $app -Installed
        if ($check.Wrong.Count) {
            if (-not $isUpdate) { try { Stop-ChwServices } catch { Write-Bad $_.Exception.Message } }
            $state = 'เว็บรุ่นใหม่เปิดอยู่ แต่บางหน้าอาจใช้ไม่ได้'; if (-not $isUpdate) { $state = 'จึงหยุดโปรแกรมไว้' }
            throw "ไฟล์ที่ติดตั้งไม่ถูกต้อง $($check.Wrong.Count) ไฟล์ $state (INSTALLED FILES WRONG $($check.Good)/$($check.Total)):`n           $(Format-ChwNames $check.Wrong)" +
                "`n         ให้รัน $(Get-ChwCmd '3-INSTALL.cmd' -Again) อีกครั้งเพื่อซ่อม ถ้ายังขึ้นอีก ให้ตรวจโปรแกรมกำจัดไวรัส และส่งโฟลเดอร์ $ChwDataDir\logs ให้ผู้พัฒนา"
        }
        $global:ChwFilesLine = Get-ChwFilesLine $check $newVersion      # update.ps1 and install-all.ps1 repeat it at the end
        Write-Ok $global:ChwFilesLine
    }

    # ----- 5. it works: remember that, open the firewall -----
    # The mark goes first: with a mark the next run takes app.previous for the good copy and throws app\ away. A stop between the
    # two lines leaves only the old text in VERSION.
    [IO.File]::Delete($mark)
    Write-ChwText (Join-Path $ChwInstallDir 'VERSION') $newVersion
    Write-ChwText $installFile ([ordered]@{ address = $Address; name = $HostName; port = $Port; apiPort = $ApiPort; webPort = $WebPort } | ConvertTo-Json)
    Set-ChwOwner $installFile
    Write-Ok 'เว็บตอบแล้ว'

    Write-Step 'เปิด firewall ให้เครื่องใน LAN'
    try { Set-ChwFirewall $Port; Write-Ok "เปิดพอร์ต $Port แล้ว (เฉพาะเครือข่าย Domain และ Private)" }
    catch { Write-Bad "เปิด firewall ไม่ได้: $($_.Exception.Message) โปรแกรมทำงานแล้ว แต่เครื่องอื่นอาจเข้าไม่ได้ ให้แจ้งผู้ดูแลระบบ" }
    foreach ($n in @(Get-ChwNetworkProfiles | Where-Object { $_.Category -eq 'Public' })) {
        Write-Note "เครือข่าย '$($n.Adapter)' เป็นแบบ Public เครื่องอื่นจะยังเข้าไม่ได้ ให้ผู้ดูแลระบบเปลี่ยนเป็น Private (โปรแกรมนี้ไม่เปลี่ยนให้)"
    }

    $urls = @(Get-ChwOrigins $Address $HostName $Port | Where-Object { $_ -notmatch '//(localhost|127\.0\.0\.1)(:|$)' })
    Write-Step 'เสร็จแล้ว'
    Write-Host '  ให้ผู้ใช้เปิดเว็บที่:'
    foreach ($u in $urls) { Write-Host "      $u" -ForegroundColor Green }
    if (-not $Unattended) { Write-Host '  ขั้นต่อไป: รัน 4-FINISH.cmd (สร้างคลังทั้ง 4 ให้เอง ไม่ต้องสร้างในเว็บ)' }
}

# Dot-sourced by uninstall.ps1 and by the tests: functions only
if ($MyInvocation.InvocationName -ne '.') {
    $code = 1
    try {
        Disable-ChwQuickEdit
        if (-not (Test-ChwAdmin)) { throw 'ต้องใช้สิทธิ์ผู้ดูแลเครื่อง ให้ดับเบิลคลิก 3-INSTALL.cmd แล้วกด Yes' }
        if (-not (Test-Path -LiteralPath (Join-Path $ChwDataDir 'config\database.json'))) { throw 'ยังไม่ได้ตั้งฐานข้อมูล ให้รัน 2-DATABASE.cmd ก่อน' }
        [void](Start-ChwLog -Name 'install')
        Invoke-ChwInstall -Address $Address -HostName $HostName -Port $Port -ApiPort $ApiPort -WebPort $WebPort -Unattended:$Unattended
        $code = 0
    } catch {
        Write-Host ''
        Write-Bad $_.Exception.Message
    } finally { Stop-ChwLog }
    exit $code
}
