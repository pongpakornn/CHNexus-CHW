<#
  Checks whether this Windows Server can run CHR-Nexus. Changes nothing on the server.
  Usually started by 1-CHECK.cmd or INSTALL-ALL.cmd. Writes the result (without passwords) to CHECK-RESULT-<computer>.txt beside the package.
  Exit code: 0 = can be installed (warnings are possible), 1 = something must be fixed first.
    -SqlServer                 name of the SQL Server (asked for when left out)
    -SqlUser / -SqlPassword    login to try; both left out = the Windows account
    -Port / -ApiPort / -WebPort  ports to check, default: those of the last install, else 3200 / 5080 / 3000
    -Unattended                no questions, no Notepad; the SQL login is tried; a port in use is then a FAIL, because nobody is asked for another one
    -NoOpen                    do not open the result in Notepad
    -ResultDir                 folder of the result file (tests), default: the package folder
#>
param(
    [string]$SqlServer,
    [string]$SqlUser,
    [Security.SecureString]$SqlPassword,
    [int]$Port,
    [int]$ApiPort,
    [int]$WebPort,
    [switch]$Unattended,
    [switch]$NoOpen,
    [string]$ResultDir
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot 'lib\common.ps1')

$ChwResults = New-Object Collections.Generic.List[object]

# Level: OK, WARN (can go on), FAIL (must be fixed first)
function Add-ChwResult([string]$Level, [string]$Text, [string]$Fix = '') {
    $ChwResults.Add([pscustomobject]@{ Level = $Level; Text = $Text; Fix = $Fix })
    switch ($Level) { 'OK' { Write-Ok $Text } 'WARN' { Write-Note $Text } default { Write-Bad $Text } }
    if ($Fix) { Write-Host "         -> $Fix" }
}

function Test-ChwWindows {
    $os = Get-CimInstance Win32_OperatingSystem
    $name = "$($os.Caption) ($($os.Version))"
    if ([Environment]::OSVersion.Version.Build -lt 14393 -or -not [Environment]::Is64BitOperatingSystem) {
        Add-ChwResult FAIL "Windows รุ่นนี้ใช้ไม่ได้: $name" 'ต้องเป็น Windows Server 2016 ขึ้นไป แบบ 64-bit'
    } elseif ($os.ProductType -eq 1) {
        Add-ChwResult WARN "เครื่องนี้ไม่ใช่ Windows Server: $name" 'ใช้ทดลองได้ แต่ของจริงควรลงบน Windows Server 2016 ขึ้นไป'
    } else { Add-ChwResult OK "Windows: $name" }

    if (Test-ChwAdmin) { Add-ChwResult OK 'มีสิทธิ์ผู้ดูแลเครื่อง' }
    else { Add-ChwResult FAIL 'ไม่มีสิทธิ์ผู้ดูแลเครื่อง (Administrator)' 'ดับเบิลคลิกไฟล์ .cmd แล้วกด Yes หรือใช้บัญชีผู้ดูแล' }

    $total = $os.TotalVisibleMemorySize / 1MB; $free = $os.FreePhysicalMemory / 1MB
    $text = 'RAM ทั้งหมด {0:n1} GB ว่าง {1:n1} GB' -f $total, $free
    if ($total -lt 3.5) { Add-ChwResult FAIL $text 'ต้องมี RAM อย่างน้อย 4 GB' }
    elseif ($total -lt 7.5 -or $free -lt 2) { Add-ChwResult WARN $text 'ใช้ได้แต่อาจช้า แนะนำ RAM 8 GB และเหลือว่าง 2 GB ขึ้นไป' }
    else { Add-ChwResult OK $text }

    $drive = New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($ChwInstallDir))
    $gb = $drive.AvailableFreeSpace / 1GB
    $text = 'พื้นที่ว่าง {0} {1:n1} GB' -f $drive.Name, $gb
    if ($gb -lt 5) { Add-ChwResult FAIL $text 'ต้องว่างอย่างน้อย 5 GB' }
    elseif ($gb -lt 20) { Add-ChwResult WARN $text 'แนะนำให้ว่าง 20 GB ขึ้นไป เพราะรูปและไฟล์สำรองจะเพิ่มขึ้น' }
    else { Add-ChwResult OK $text }

    $zone = [TimeZoneInfo]::Local
    if ($zone.BaseUtcOffset.TotalHours -eq 7) { Add-ChwResult OK "เวลาเครื่อง $(Get-ChwStamp 'yyyy-MM-dd HH:mm') ($($zone.Id))" }
    else { Add-ChwResult WARN "เขตเวลาไม่ใช่ของไทย: $($zone.Id)" 'ให้ผู้ดูแลตั้งเป็น (UTC+07:00) Bangkok ไม่เช่นนั้นเวลาในระบบจะผิด' }

    $why = @()
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') { $why += 'Windows' }
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $why += 'Windows Update' }
    if ((Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager' -Name PendingFileRenameOperations -ErrorAction SilentlyContinue).PendingFileRenameOperations) { $why += 'โปรแกรมอื่น' }
    if ($why) { Add-ChwResult WARN "Windows รอรีสตาร์ต ($($why -join ', '))" 'ลงได้ แต่ถ้าสะดวกให้รีสตาร์ตนอกเวลางานก่อน' }
    else { Add-ChwResult OK 'ไม่มีรายการรอรีสตาร์ต' }
}

function Test-ChwPackage {
    $missing = Get-ChwPackageMissing
    if (Test-ChwSmallPackage) { Add-ChwResult FAIL (Get-ChwMissingText $missing) 'ดับเบิลคลิก UPDATE.cmd' }
    elseif ($missing) { Add-ChwResult FAIL "ไฟล์ในชุดติดตั้งไม่ครบ ขาด: $($missing -join ', ')" 'แตก ZIP ใหม่ทั้งชุดลงบน Desktop ของบัญชีผู้ดูแลเครื่อง' }
    else { Add-ChwResult OK "ไฟล์ในชุดติดตั้งครบ รุ่น $(Get-ChwVersion $ChwRoot)" }
    $local = $false
    try { $local = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($ChwRoot))).DriveType -eq 'Fixed' } catch { }     # throws for \\server\share
    if (-not $local) { Add-ChwResult WARN 'ชุดติดตั้งไม่ได้อยู่บนดิสก์ในเครื่อง' 'คัดลอกมาไว้บน Desktop ของบัญชีผู้ดูแลเครื่องก่อน' }

    $version = Get-ChwVersion $ChwInstallDir
    $services = @($ChwServices | ForEach-Object { Get-Service -Name $_ -ErrorAction SilentlyContinue })
    if ($version) { Add-ChwResult OK "เคยติดตั้งแล้ว รุ่น $version การติดตั้งรอบนี้จะเป็นการอัปเดต" }
    elseif ($services -or (Test-Path -LiteralPath $ChwInstallDir)) { Add-ChwResult WARN 'มีการติดตั้งเดิมที่ไม่เสร็จ' 'ติดตั้งอีกครั้งได้ ระบบจะลงทับให้' }
    else { Add-ChwResult OK 'ยังไม่เคยติดตั้ง' }
    foreach ($s in $services) { Add-ChwResult OK "service $($s.Name): $($s.Status)" }
    if (Test-Path -LiteralPath (Join-Path $ChwDataDir 'config')) { Add-ChwResult OK "มีข้อมูลเดิมที่ $ChwDataDir (จะใช้ต่อ ไม่ลบ)" }
}

function Test-ChwPorts {
    $last = Get-ChwLastInstall
    $busy = 'WARN'
    if ($Unattended) { $busy = 'FAIL' }
    if (-not $Port) { $Port = [int]$last.port }
    if (-not $ApiPort) { $ApiPort = [int]$last.apiPort }
    if (-not $WebPort) { $WebPort = [int]$last.webPort }
    $list = @(
        @{ Port = $Port; Lan = $true; Fix = 'ห้ามปิดโปรแกรมนั้น ตอนติดตั้งให้เลือกพอร์ตอื่น เช่น 3201' }
        @{ Port = $ApiPort; Lan = $false; Fix = 'ห้ามปิดโปรแกรมนั้น ตอนติดตั้งให้ใช้คำสั่ง INSTALL-ALL.cmd -ApiPort 5081' }
        @{ Port = $WebPort; Lan = $false; Fix = 'ห้ามปิดโปรแกรมนั้น ตอนติดตั้งให้ใช้คำสั่ง INSTALL-ALL.cmd -WebPort 3001' })
    foreach ($x in $list) {
        $o = Get-ChwPortOwner $x.Port
        if ($o -and $o.Ours) { Add-ChwResult OK "พอร์ต $($x.Port) ใช้โดย CHR-Nexus เอง" }
        elseif ($o) { Add-ChwResult $busy "พอร์ต $($x.Port) ถูกใช้โดย $($o.Name) (PID $($o.ProcessId)) $($o.Path)" $x.Fix }
        elseif (-not (Test-ChwPortBind $x.Port -Lan:$x.Lan)) { Add-ChwResult $busy "Windows กันพอร์ต $($x.Port) ไว้" $x.Fix }
        else { Add-ChwResult OK "พอร์ต $($x.Port) ว่าง" }
    }
}

function Test-ChwNetwork {
    $ips = @(Get-ChwIPv4)
    if (-not $ips) { Add-ChwResult FAIL 'ไม่พบ IP ของวง LAN' 'ตรวจสาย LAN และการตั้งค่าเครือข่าย' }
    foreach ($ip in $ips) {
        if ($ip.Dhcp) { Add-ChwResult WARN "IP $($ip.Address) ($($ip.Adapter)) เป็น IP แจกอัตโนมัติ" 'ให้ผู้ดูแลเครือข่ายตั้ง IP คงที่ ไม่เช่นนั้นผู้ใช้อาจเข้าไม่ได้เมื่อ IP เปลี่ยน' }
        else { Add-ChwResult OK "IP $($ip.Address) ($($ip.Adapter))" }
    }
    foreach ($n in Get-ChwNetworkProfiles) {
        if ($n.Category -eq 'Public') { Add-ChwResult WARN "เครือข่าย '$($n.Adapter)' เป็นแบบ Public เครื่องอื่นใน LAN จะเข้าเว็บไม่ได้" 'ให้ผู้ดูแลระบบเปลี่ยนเป็น Private ถ้าเป็นวง LAN ของบริษัท' }
        else { Add-ChwResult OK "เครือข่าย '$($n.Adapter)' เป็นแบบ $($n.Category)" }
    }
}

# ---------- SQL Server ----------
# "host", "host,port", "host\instance", with or without "tcp:"
function ConvertFrom-ChwSqlName([string]$Name) {
    $n = $Name.Trim() -replace '^tcp:', ''
    $tcp = 0
    if ($n -match '^(.*),\s*(\d+)$') { $n = $Matches[1].Trim(); $tcp = [int]$Matches[2] }
    $computer, $instance = $n -split '\\', 2
    if ($computer -in '.', '(local)', '') { $computer = 'localhost' }
    if ($instance -eq 'MSSQLSERVER') { $instance = '' }
    if (-not $tcp -and -not $instance) { $tcp = 1433 }
    return [pscustomobject]@{ Computer = $computer; Instance = "$instance"; Port = $tcp }
}

# The port of a named instance is known by the SQL Server Browser (UDP 1434). 0 = no answer.
function Get-ChwSqlInstancePort([string]$Computer, [string]$Instance) {
    $u = New-Object Net.Sockets.UdpClient
    try {
        $u.Client.ReceiveTimeout = 3000
        $u.Connect($Computer, 1434)
        $ask = [byte[]](@(4) + [Text.Encoding]::ASCII.GetBytes($Instance))
        [void]$u.Send($ask, $ask.Length)
        $from = New-Object Net.IPEndPoint([Net.IPAddress]::Any, 0)
        if ([Text.Encoding]::ASCII.GetString($u.Receive([ref]$from)) -match ';tcp;(\d+)') { return [int]$Matches[1] }
    } catch { } finally { $u.Close() }
    return 0
}

function Test-ChwTcp([string]$Computer, [int]$TcpPort) {
    $t = New-Object Net.Sockets.TcpClient
    try { return $t.ConnectAsync($Computer, $TcpPort).Wait(5000) -and $t.Connected } catch { return $false } finally { $t.Close() }
}

function Test-ChwSqlServer([string]$Name) {
    $s = ConvertFrom-ChwSqlName $Name
    if ($s.Instance -and -not $s.Port) { $s.Port = Get-ChwSqlInstancePort $s.Computer $s.Instance }
    if (-not $s.Port) {
        Add-ChwResult WARN "หาพอร์ตของ $Name ไม่ได้ (SQL Server Browser ไม่ตอบ)" 'ให้ผู้ดูแล SQL Server เปิด SQL Server Browser และ TCP/IP หรือบอกพอร์ต แล้วใส่ชื่อแบบ เครื่อง,พอร์ต'
    } elseif (Test-ChwTcp $s.Computer $s.Port) { Add-ChwResult OK "ติดต่อ SQL Server $Name ได้ (พอร์ต $($s.Port))" }
    elseif ($s.Computer -in 'localhost', '127.0.0.1', $env:COMPUTERNAME) {
        # SQL Server on the same computer also works without TCP/IP (off by default in Express): the login below decides
        Add-ChwResult WARN "SQL Server $Name ไม่ตอบที่พอร์ต $($s.Port)" 'ถ้า login ข้อถัดไปผ่าน ใช้งานได้ปกติ'
    } else {
        Add-ChwResult FAIL "ติดต่อ SQL Server $Name ไม่ได้ (พอร์ต $($s.Port))" 'ตรวจชื่อเครื่อง, SQL Server เปิดอยู่, เปิด TCP/IP แล้ว และ firewall ของเครื่องนั้น'
        return
    }

    $user = $SqlUser; $password = $SqlPassword
    if (-not $Unattended -and -not $user) {
        if ("$(Read-Default -Prompt 'ลอง login SQL Server ด้วยไหม (y/n)' -Default 'n')" -notmatch '^[yY]') { return }
        $user = Read-Default -Prompt 'ชื่อผู้ใช้ SQL (เว้นว่าง = ใช้บัญชี Windows นี้)' -Default ''
    }
    if ($user -and -not $password -and -not $Unattended) { $password = Read-Secret -Prompt 'รหัสผ่าน (ไม่แสดงบนจอ)' }
    $sqlLib = Join-Path $PSScriptRoot 'lib\sql.ps1'
    if (-not (Test-Path -LiteralPath $sqlLib)) { Add-ChwResult WARN 'ยังลอง login ไม่ได้ เพราะไฟล์ในชุดติดตั้งไม่ครบ'; return }
    . $sqlLib
    $login = @{ Server = $Name; Database = 'master' }
    if ($user) { $login.User = $user; $login.Password = $password }
    try {
        $c = Open-ChwSql @login
        try {
            $q = $c.CreateCommand()
            $q.CommandText = "SELECT CAST(SERVERPROPERTY('ProductVersion') AS nvarchar(50)) + N' ' + CAST(SERVERPROPERTY('Edition') AS nvarchar(100))"
            Add-ChwResult OK "login SQL Server ได้ รุ่น $($q.ExecuteScalar())"
        } finally { $c.Dispose() }
    } catch {
        $e = $_.Exception
        while ($e.InnerException) { $e = $e.InnerException }
        Add-ChwResult FAIL "login SQL Server ไม่ได้: $($e.Message)" 'ตรวจชื่อผู้ใช้และรหัสผ่านกับผู้ดูแล SQL Server'
    }
}

function Test-ChwSql {
    $local = @(Get-ChwLocalSql)
    foreach ($s in $local) { Add-ChwResult OK "มี SQL Server ในเครื่องนี้: $($s.Server) ($($s.Status))" }
    $name = $SqlServer
    if (-not $name -and -not $Unattended) {
        $default = 'localhost'; if ($local) { $default = $local[0].Server }
        $name = Read-Default -Prompt 'ชื่อ SQL Server เช่น SERVER01 หรือ SERVER01\SQLEXPRESS (- = ข้าม)' -Default $default
    }
    if (-not $name -or $name -eq '-') { Add-ChwResult WARN 'ข้ามการตรวจ SQL Server' 'ต้องรู้ชื่อ SQL Server ก่อนรัน 2-DATABASE.cmd'; return }
    Test-ChwSqlServer $name
}

# ---------- result ----------
function Save-ChwResult([string]$Summary) {
    $lines = @("CHR-Nexus CHECK  $(Get-ChwStamp 'yyyy-MM-dd HH:mm:ss')  $env:COMPUTERNAME", '', $Summary, '')
    foreach ($r in $ChwResults) {
        $lines += '[{0}] {1}' -f $r.Level, $r.Text
        if ($r.Fix) { $lines += "       -> $($r.Fix)" }
    }
    $name = "CHECK-RESULT-$env:COMPUTERNAME.txt"
    $dirs = @($ChwRoot, [Environment]::GetFolderPath('Desktop'))
    if ($ResultDir) { $dirs = @($ResultDir) }
    foreach ($dir in $dirs) {
        $file = Join-Path $dir $name
        # with BOM: an old Notepad then shows Thai correctly
        try { [IO.File]::WriteAllLines($file, [string[]]$lines, (New-Object Text.UTF8Encoding $true)); return $file } catch { }
    }
    return ''
}

function Invoke-ChwCheck {
    $steps = [ordered]@{
        'ตรวจเครื่อง' = { Test-ChwWindows }; 'ตรวจชุดติดตั้ง' = { Test-ChwPackage }; 'ตรวจพอร์ต' = { Test-ChwPorts }
        'ตรวจเครือข่าย' = { Test-ChwNetwork }; 'ตรวจ SQL Server' = { Test-ChwSql }
    }
    foreach ($k in $steps.Keys) {
        Write-Step $k
        # one check that breaks must not hide the others
        try { & $steps[$k] } catch { Add-ChwResult WARN "$k ไม่สำเร็จ: $($_.Exception.Message)" 'ให้ส่งไฟล์ผลตรวจให้ผู้พัฒนา' }
    }
    $fail = @($ChwResults | Where-Object { $_.Level -eq 'FAIL' })
    $warn = @($ChwResults | Where-Object { $_.Level -eq 'WARN' })
    if ($fail) { $summary = "ยังไม่พร้อม (NOT READY) ต้องแก้ $($fail.Count) ข้อ" }
    elseif ($warn) { $summary = "พร้อมติดตั้ง (READY) มีข้อควรดู $($warn.Count) ข้อ" }
    else { $summary = 'พร้อมติดตั้ง (READY)' }

    Write-Step 'สรุปผลตรวจ'
    if ($fail) { Write-Bad $summary } else { Write-Ok $summary }
    foreach ($r in $fail + $warn) { Write-Host "    - [$($r.Level)] $($r.Text)"; if ($r.Fix) { Write-Host "        -> $($r.Fix)" } }
    if (-not $Unattended) {
        if ($fail) { Write-Host '  ขั้นต่อไป: แก้ข้อที่ขึ้น [FAIL] แล้วรัน 1-CHECK.cmd อีกครั้ง' }
        else { Write-Host '  ขั้นต่อไป: รัน INSTALL-ALL.cmd (ทำให้ทุกขั้น) หรือทำทีละขั้นโดยเริ่มที่ 2-DATABASE.cmd' }
    }
    $file = Save-ChwResult $summary
    if ($file) { Write-Host "  ผลตรวจอยู่ที่ $file (ส่งให้ผู้พัฒนาได้ ไม่มีรหัสผ่าน)" } else { Write-Note 'บันทึกไฟล์ผลตรวจไม่ได้ ให้ถ่ายรูปหน้าจอแทน' }
    return [pscustomobject]@{ Ready = -not $fail; File = $file }
}

if ($MyInvocation.InvocationName -ne '.') {
    $result = Invoke-ChwCheck
    # Some consoles cannot draw Thai letters; Notepad can
    if ($result.File -and -not $NoOpen -and -not $Unattended) { try { Start-Process notepad.exe -ArgumentList "`"$($result.File)`"" } catch { } }
    if ($result.Ready) { exit 0 } else { exit 1 }
}
