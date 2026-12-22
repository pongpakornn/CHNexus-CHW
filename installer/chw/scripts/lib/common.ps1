# Shared helpers of the CHR-Nexus server package. PowerShell 5.1, dot-source only.
# Never pass a password or key to a Write-* function: Start-ChwLog records everything that is shown.

$ChwRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)      # package root
$ChwInstallDir = Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'CHR-Nexus'
$ChwDataDir = Join-Path ([Environment]::GetFolderPath('CommonApplicationData')) 'CHR-Nexus'
$ChwServices = 'chr-nexus-api', 'chr-nexus-web', 'chr-nexus-caddy'    # start order; stop in reverse
$ChwSettingsName = 'appsettings.Production.Local.json'

# SIDs instead of names: the names are translated on a non-English Windows
$ChwSidSystem = 'S-1-5-18'
$ChwSidAdmins = 'S-1-5-32-544'
$ChwSidLocalService = 'S-1-5-19'

# ---------- messages ----------
function Write-Step([string]$Text) { Write-Host ''; Write-Host "== $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text) { Write-Host "  [OK]   $Text" -ForegroundColor Green }
function Write-Bad([string]$Text) { Write-Host "  [FAIL] $Text" -ForegroundColor Red }
function Write-Note([string]$Text) { Write-Host "  [!]    $Text" -ForegroundColor Yellow }

function Read-Default {
    param([string]$Prompt, [string]$Default)
    $label = $Prompt
    if ($Default) { $label = "$Prompt [$Default]" }
    $answer = Read-Host "  $label"
    if ([string]::IsNullOrWhiteSpace($answer)) { return $Default }
    return $answer.Trim()
}

function Read-Secret {
    param([string]$Prompt)
    return Read-Host "  $Prompt" -AsSecureString
}

# Letters and digits only. Bytes >= 248 are thrown away so that every character is equally likely (248 = 62 * 4).
function New-RandomSecret {
    param([int]$Length = 64)
    $chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $text = New-Object Text.StringBuilder
        $buffer = New-Object byte[] 256
        while ($text.Length -lt $Length) {
            $rng.GetBytes($buffer)
            foreach ($b in $buffer) {
                if ($b -lt 248 -and $text.Length -lt $Length) { [void]$text.Append($chars[$b % 62]) }
            }
        }
        return $text.ToString()
    } finally { $rng.Dispose() }
}

# A Thai Windows prints the Buddhist year with Get-Date -Format; file names need a fixed form
function Get-ChwStamp([string]$Format = 'yyyyMMdd-HHmmss') {
    return [DateTime]::Now.ToString($Format, [Globalization.CultureInfo]::InvariantCulture)
}

# ---------- rights ----------
function Test-ChwAdmin {
    $me = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    return $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# Who always has full control, whose files are trusted, and who owns what we create.
# The tests replace these three, because they run without admin rights.
function Get-ChwOwnerSids { return @($ChwSidSystem, $ChwSidAdmins) }
function Get-ChwTrustedOwners { return @($ChwSidSystem, $ChwSidAdmins) }
function Get-ChwNewOwner { return $ChwSidAdmins }

# PowerShell 5.1 turns stderr of a program into an error when ErrorActionPreference is Stop
function Invoke-ChwNative {
    param([string]$File, [string[]]$Arguments)
    $ErrorActionPreference = 'Continue'
    $output = & $File @Arguments 2>&1 | ForEach-Object { "$_" }
    return [pscustomobject]@{ ExitCode = $LASTEXITCODE; Output = ($output -join "`n") }
}

# Final rights of a file or folder: owner Administrators, no inheritance, full control for SYSTEM + Administrators,
# plus $Grants (@{ Sid; Rights; ThisFolderOnly })
function New-ChwAcl {
    param([switch]$File, [object[]]$Grants = @())
    if ($File) { $acl = New-Object Security.AccessControl.FileSecurity } else { $acl = New-Object Security.AccessControl.DirectorySecurity }
    $acl.SetOwner((New-Object Security.Principal.SecurityIdentifier (Get-ChwNewOwner)))
    $acl.SetAccessRuleProtection($true, $false)
    $all = @(Get-ChwOwnerSids | ForEach-Object { @{ Sid = $_; Rights = 'FullControl' } }) + $Grants
    foreach ($g in $all) {
        $sid = New-Object Security.Principal.SecurityIdentifier $g.Sid
        if (-not $File -and -not $g.ThisFolderOnly) {
            $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid, $g.Rights, 'ContainerInherit, ObjectInherit', 'None', 'Allow')
        } else {
            $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid, $g.Rights, 'Allow')
        }
        $acl.AddAccessRule($rule)
    }
    return $acl
}

function Get-ChwItem([string]$Path) {
    if ([IO.Directory]::Exists($Path)) { return New-Object IO.DirectoryInfo $Path }
    return New-Object IO.FileInfo $Path
}

function Set-ChwAcl {
    param([string]$Path, [object[]]$Grants = @())
    $item = Get-ChwItem $Path
    $item.SetAccessControl((New-ChwAcl -File:($item -is [IO.FileInfo]) -Grants $Grants))
}

# An administrator who creates a file can be its owner in person: make it the group
function Set-ChwOwner([string]$Path) {
    $item = Get-ChwItem $Path
    if ($item -is [IO.DirectoryInfo]) { $acl = New-Object Security.AccessControl.DirectorySecurity } else { $acl = New-Object Security.AccessControl.FileSecurity }
    $acl.SetOwner((New-Object Security.Principal.SecurityIdentifier (Get-ChwNewOwner)))
    $item.SetAccessControl($acl)
}

# Does the name exist? Sees a link whose target is gone as well.
function Test-ChwExists([string]$Path) {
    try { [void][IO.File]::GetAttributes($Path); return $true }
    catch [IO.FileNotFoundException] { return $false } catch [IO.DirectoryNotFoundException] { return $false }
}

$ChwSidInstaller = 'S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464'     # TrustedInstaller
$ChwSidCreator = 'S-1-3-0'                                                              # CREATOR OWNER

# First SID outside $Allowed that may change the item, or ''
function Get-ChwForeignWriter($Acl, [string[]]$Allowed) {
    # write, append, delete, delete children, change rights, take ownership, and the generic forms of write and all
    $write = 0x2 -bor 0x4 -bor 0x40 -bor 0x10000 -bor 0x40000 -bor 0x80000 -bor 0x10000000 -bor 0x40000000
    foreach ($r in $Acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
        if ("$($r.AccessControlType)" -eq 'Allow' -and ([int]$r.FileSystemRights -band $write) -and $Allowed -notcontains $r.IdentityReference.Value) { return $r.IdentityReference.Value }
    }
    return ''
}

# '' when the file or folder belongs to SYSTEM / Administrators, nobody else can change it and it is no link; otherwise the reason.
# The owner can always change the rights, so something that an ordinary user made first is never safe. The owner alone proves
# nothing: a user can rename a folder of an administrator to our name when he may modify it.
function Get-ChwDistrust([string]$Path) {
    try {
        if ([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) { return 'เป็นลิงก์ไปที่อื่น' }
        $acl = (Get-ChwItem $Path).GetAccessControl('Access, Owner')
        $owner = $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value
        $writer = Get-ChwForeignWriter $acl (@(Get-ChwTrustedOwners) + $ChwSidInstaller, $ChwSidCreator, $ChwSidLocalService)
    } catch { return 'อ่านเจ้าของหรือสิทธิ์ไม่ได้' }
    if ((Get-ChwTrustedOwners) -notcontains $owner) { return "เจ้าของไม่ใช่ผู้ดูแลเครื่อง ($owner)" }
    if ($writer) { return "ผู้ใช้อื่นแก้ได้ ($writer)" }
    return ''
}

function Assert-ChwTrusted([string]$Path) {
    $why = Get-ChwDistrust $Path
    if ($why) {
        throw "หยุดเพื่อความปลอดภัย: $Path $why`n         ให้ผู้ดูแลเครื่องเปลี่ยนชื่อโฟลเดอร์ $ChwDataDir เช่นเป็น CHR-Nexus-old แล้วรันใหม่"
    }
}

function Test-ChwClosed([string]$Path) { return (New-Object IO.DirectoryInfo $Path).GetAccessControl('Access').AreAccessRulesProtected }

# Reads only: everything that is already in the data dir must come from an administrator
function Assert-ChwDataDir {
    if (-not (Test-ChwExists $ChwDataDir)) { return }
    Assert-ChwTrusted $ChwDataDir
    foreach ($n in 'config', 'storage', 'logs', 'backup', 'caddy') {
        $dir = Join-Path $ChwDataDir $n
        if (Test-ChwExists $dir) { Assert-ChwTrusted $dir }
    }
    # An open folder: others could have put files in it
    $config = Join-Path $ChwDataDir 'config'
    if ((Test-ChwExists $config) -and -not ((Test-ChwClosed $ChwDataDir) -or (Test-ChwClosed $config))) {
        foreach ($f in [IO.Directory]::GetFileSystemEntries($config)) { Assert-ChwTrusted $f }
    }
}

# A new folder gets its final rights in the same call that creates it. An existing one must be trusted and gets them when it is open.
function New-ChwFolder {
    param([string]$Path, [object[]]$Grants = @())
    if (Test-ChwExists $Path) {
        Assert-ChwTrusted $Path
        if (-not (Test-ChwClosed $Path)) { Set-ChwAcl -Path $Path -Grants $Grants }
        return
    }
    [void][IO.Directory]::CreateDirectory($Path, (New-ChwAcl -Grants $Grants))
    Assert-ChwTrusted $Path       # somebody could have been faster
}

# Data dir: closed for ordinary users (chat files, signatures). LocalService may pass through, storage and logs get their own rights.
function Initialize-ChwDataDir {
    Assert-ChwDataDir
    New-ChwFolder $ChwDataDir @(@{ Sid = $ChwSidLocalService; Rights = 'ReadAndExecute'; ThisFolderOnly = $true })
    New-ChwFolder (Join-Path $ChwDataDir 'logs') @(@{ Sid = $ChwSidLocalService; Rights = 'Modify' })
    New-ChwFolder (Join-Path $ChwDataDir 'backup')
}

function Protect-ConfigFolder {
    param([string]$Path)
    if ((Split-Path -Parent $Path) -eq $ChwDataDir) { Initialize-ChwDataDir }
    $existed = Test-ChwExists $Path
    New-ChwFolder $Path
    if ($existed) { Set-ChwAcl -Path $Path }
}

# The scripts run with administrator rights, so nobody else may be able to change them. Main folders and scripts only: fast.
function Assert-ChwPackageSafe {
    $me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $allowed = $ChwSidSystem, $ChwSidAdmins, $ChwSidInstaller, $ChwSidCreator, $me
    $paths = @('', 'scripts', 'scripts\lib', 'db', 'payload', 'payload\app', 'payload\app\api', 'payload\app\web', 'payload\app\node', 'payload\app\caddy', 'payload\services') |
        ForEach-Object { (Join-Path $ChwRoot $_).TrimEnd('\') }
    $paths += Get-ChildItem -Path (Join-Path $ChwRoot 'scripts\*.ps1'), (Join-Path $ChwRoot 'scripts\lib\*.ps1') -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
    foreach ($p in $paths) {
        if (-not (Test-ChwExists $p)) { continue }        # Get-ChwPackageMissing reports missing files
        $safe = -not ([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint)
        if ($safe) {
            $acl = (Get-ChwItem $p).GetAccessControl('Access, Owner')
            if ($allowed -notcontains $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value) { $safe = $false }
            if (Get-ChwForeignWriter $acl $allowed) { $safe = $false }
            if ($p.EndsWith('\payload\app\api') -and $acl.AreAccessRulesProtected) { $safe = $false }
        }
        if (-not $safe) {
            throw "หยุดเพื่อความปลอดภัย: ผู้ใช้อื่นแก้ไฟล์ในชุดติดตั้งได้ ($p)`n         ให้ลบโฟลเดอร์นี้ แล้วแตกไฟล์ ZIP ต้นฉบับใหม่บน Desktop ของบัญชีผู้ดูแลเครื่อง และรันจากที่นั่น (ห้ามคัดลอกโฟลเดอร์นี้ไป)"
        }
    }
}

# ---------- log ----------
function Start-ChwLog {
    param([string]$Name)
    Initialize-ChwDataDir
    $dir = Join-Path $ChwDataDir 'logs'
    $file = Join-Path $dir ("setup-{0}-{1}.log" -f $Name, (Get-ChwStamp))
    try { Start-Transcript -LiteralPath $file | Out-Null; $script:ChwLogFile = $file; Set-ChwOwner $file } catch { Write-Note 'บันทึก log ไม่ได้ แต่ทำงานต่อได้' }
    return $file
}

function Stop-ChwLog {
    if ($script:ChwLogFile) { try { Stop-Transcript | Out-Null } catch { }; $script:ChwLogFile = $null }
}

# ---------- files ----------
# ConvertFrom-Json puts the whole text, passwords included, in its error message and so in the transcript. Check the form first.
function Read-ChwJson {
    param([string]$Path)
    $valid = $true
    Add-Type -AssemblyName System.Runtime.Serialization
    $bytes = [IO.File]::ReadAllBytes($Path)
    $text = (New-Object Text.UTF8Encoding $false).GetString($bytes).TrimStart([char]0xFEFF)
    $clean = [Text.Encoding]::UTF8.GetBytes($text)
    $reader = $null
    try {
        $reader = [Runtime.Serialization.Json.JsonReaderWriterFactory]::CreateJsonReader($clean, [Xml.XmlDictionaryReaderQuotas]::Max)
        while ($reader.Read()) { }
    } catch { $valid = $false } finally { if ($reader) { $reader.Dispose() } }
    if (-not $valid -or -not $text.Trim().StartsWith('{')) { throw "ไฟล์ตั้งค่าเสียหาย อ่านไม่ได้: $Path" }
    return $text | ConvertFrom-Json
}

function Write-ChwText {
    param([string]$Path, [string]$Text)
    [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding $false))
}

# A virus scanner can hold a file for a moment: try again for a few seconds
function Invoke-ChwRetry([scriptblock]$Action, [int]$Times = 10) {
    for ($i = 1; ; $i++) {
        try { & $Action; return } catch { if ($i -ge $Times) { throw }; Start-Sleep -Milliseconds 700 }
    }
}

# ---------- package ----------
function Get-ChwPackageNeed {
    $need = @('VERSION',
        'scripts\install-all.ps1', 'scripts\check.ps1', 'scripts\database.ps1', 'scripts\install.ps1', 'scripts\finish.ps1', 'scripts\backup.ps1', 'scripts\uninstall.ps1', 'scripts\update.ps1',
        'scripts\lib\common.ps1', 'scripts\lib\sql.ps1', 'scripts\lib\package.ps1', 'db',
        'payload\app\api\CHR.Nexus.Api.exe', 'payload\app\api\appsettings.json', 'payload\app\web\server.js', 'payload\app\web\.next\static',
        'payload\app\node\node.exe', 'payload\app\caddy\caddy.exe', 'payload\app\caddy\Caddyfile', 'payload\services\WinSW-x64.exe')
    $need += $ChwServices | ForEach-Object { "payload\services\$_.xml" }
    return $need
}

# -BeforeCopy: without the files that update.ps1 takes from the installed program into a small package
function Get-ChwPackageMissing([switch]$BeforeCopy) {
    $missing = @(Get-ChwPackageNeed | Where-Object { -not (Test-Path -LiteralPath (Join-Path $ChwRoot $_)) })
    if (-not (Test-ChwSmallPackage)) { return $missing }
    if ($BeforeCopy) { return @($missing | Where-Object { -not (Test-ChwFromInstalled $_) }) }
    return @($missing) + @(Get-ChwListedMissing)      # a copy that was cut off can have the main files and still not be complete
}

function Get-ChwVersion([string]$Dir) {
    $file = Join-Path $Dir 'VERSION'
    if (Test-Path -LiteralPath $file) { return ([IO.File]::ReadAllText($file)).Trim() }
    return ''
}

# ---------- this computer ----------
# Program that listens on a port, or $null. Ours = it runs from our own install dir.
function Get-ChwPortOwner {
    param([int]$Port)
    $c = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $c) { return $null }
    $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
    $path = ''
    $name = 'ไม่ทราบชื่อ'
    if ($p) { $name = $p.ProcessName; try { $path = "$($p.Path)" } catch { } }
    if ($c.OwningProcess -eq 4) { $name = 'System (IIS หรือโปรแกรมที่ใช้ HTTP.SYS)' }
    return [pscustomobject]@{ Port = $Port; ProcessId = $c.OwningProcess; Name = $name; Path = $path; Ours = (Test-ChwOwnPath $path) }
}

function Test-ChwOwnPath([string]$Path) {
    return [bool]$Path -and $Path.StartsWith($ChwInstallDir.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)
}

# Nobody listens, but Windows can still have the port reserved. Bind without listening, so no firewall question appears.
function Test-ChwPortBind {
    param([int]$Port, [switch]$Lan)
    $ip = [Net.IPAddress]::Loopback
    if ($Lan) { $ip = [Net.IPAddress]::Any }
    $s = New-Object Net.Sockets.Socket('InterNetwork', 'Stream', 'Tcp')
    try { $s.ExclusiveAddressUse = $true; $s.Bind((New-Object Net.IPEndPoint($ip, $Port))); return $true } catch { return $false } finally { $s.Dispose() }
}

# LAN addresses, the one with a default gateway first
function Get-ChwIPv4 {
    $gateway = @(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | ForEach-Object { $_.InterfaceIndex })
    $list = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' -and "$($_.AddressState)" -eq 'Preferred' } |
        ForEach-Object { [pscustomobject]@{ Address = $_.IPAddress; Adapter = $_.InterfaceAlias; Dhcp = ("$($_.PrefixOrigin)" -eq 'Dhcp'); Gateway = ($gateway -contains $_.InterfaceIndex) } })
    return @($list | Sort-Object @{ Expression = 'Gateway'; Descending = $true }, Address)
}

function Get-ChwNetworkProfiles {
    return @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{ Adapter = $_.InterfaceAlias; Category = "$($_.NetworkCategory)" } })
}

# Address and ports of the last good install (written by install.ps1), or the defaults
function Get-ChwLastInstall {
    $r = [ordered]@{ address = ''; name = ''; port = 3200; apiPort = 5080; webPort = 3000 }
    $file = Join-Path $ChwDataDir 'config\install.json'
    if (Test-Path -LiteralPath $file) {
        $j = Read-ChwJson $file
        foreach ($k in @($r.Keys)) { if ($j.$k) { $r[$k] = $j.$k } }
    }
    return [pscustomobject]$r
}

# ---------- console ----------
# A click in a console window starts "Select" and stops the program at its next line of output, so switch QuickEdit off.
# Fails without harm when the input is no console (redirected).
function Disable-ChwQuickEdit {
    try {
        if (-not ('Chw.Console' -as [type])) {
            Add-Type -Namespace Chw -Name Console -MemberDefinition '[DllImport("kernel32.dll")] public static extern System.IntPtr GetStdHandle(int id); [DllImport("kernel32.dll")] public static extern bool GetConsoleMode(System.IntPtr h, out uint mode); [DllImport("kernel32.dll")] public static extern bool SetConsoleMode(System.IntPtr h, uint mode);'
        }
        $h = [Chw.Console]::GetStdHandle(-10)
        $mode = [uint32]0
        # 0x40 = QuickEdit; 0x80 = "extended flags", without it the change of 0x40 is ignored. The other flags stay.
        if ([Chw.Console]::GetConsoleMode($h, [ref]$mode)) { [void][Chw.Console]::SetConsoleMode($h, [uint32]((([int]$mode) -band (-bnot 0x40)) -bor 0x80)) }
    } catch { }
}

# ---------- disk space (install.ps1, update.ps1) ----------
# What install.ps1 needs on the drive of the install dir: the new copy beside the running one, and a margin
function Get-ChwInstallNeed([long]$AppBytes = -1) {
    if ($AppBytes -lt 0) { $AppBytes = (Get-ChildItem -LiteralPath (Join-Path $ChwRoot 'payload\app') -Recurse -File -Force | Measure-Object Length -Sum).Sum }
    return $AppBytes * 2 + 500MB
}
function Get-ChwFreeSpace([string]$Path) { return (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Path))).AvailableFreeSpace }

# ---------- firewall (install.ps1, update.ps1) ----------
$ChwFirewallName = 'CHR-Nexus-LAN'      # unique rule name: only this rule is ever changed or removed
$ChwUpdateMark = 'update.pending'       # in the install dir while app\ is not proven: app.previous is then the good copy

# $true when our rule is there, on, and lets this port in on Domain and Private networks
function Test-ChwFirewall([int]$LanPort) {
    try {
        $r = Get-NetFirewallRule -Name $ChwFirewallName -ErrorAction SilentlyContinue
        if (-not $r) { return $false }
        $p = Get-NetFirewallPortFilter -AssociatedNetFirewallRule $r
        $profiles = @("$($r.Profile)" -split ',\s*' | Sort-Object) -join ','
        return "$($r.Enabled)" -eq 'True' -and "$($r.Direction)" -eq 'Inbound' -and "$($r.Action)" -eq 'Allow' -and "$($p.Protocol)" -eq 'TCP' -and "$($p.LocalPort)" -eq "$LanPort" -and $profiles -eq 'Domain,Private'
    } catch { return $false }
}

# ---------- health (install.ps1, update.ps1) ----------
$ChwHealthSeconds = 90

# HTTP status and body, without the proxy of the computer. Status 0 = no answer.
function Get-ChwUrl([string]$Url) {
    try {
        $q = [Net.HttpWebRequest]::Create($Url)
        $q.Proxy = $null; $q.Timeout = 10000; $q.ReadWriteTimeout = 10000
        $a = $q.GetResponse()
        try {
            $sr = New-Object IO.StreamReader($a.GetResponseStream())
            return [pscustomobject]@{ Status = [int]$a.StatusCode; Body = $sr.ReadToEnd() }
        } finally { $a.Dispose() }
    } catch { return [pscustomobject]@{ Status = 0; Body = '' } }
}
function Wait-ChwHealth([int]$LanPort) {
    $until = [DateTime]::UtcNow.AddSeconds($ChwHealthSeconds)
    do {
        $api = Get-ChwUrl "http://127.0.0.1:$LanPort/api/health"
        if ($api.Status -eq 200 -and $api.Body -match '"ok"\s*:\s*true' -and (Get-ChwUrl "http://127.0.0.1:$LanPort/login").Status -eq 200) { return $true }
        Start-Sleep -Milliseconds 1000
    } while ([DateTime]::UtcNow -lt $until)
    return $false
}

# ---------- steps (install-all.ps1, update.ps1) ----------
# Runs one step script of $ChwStepDir in this process and returns its exit code. -1 = it broke off or ended without "exit".
function Invoke-ChwStepCode([string]$Script, [hashtable]$Parameters) {
    $global:LASTEXITCODE = $null      # a script that ends without "exit" must not inherit an old 0
    try { & (Join-Path $ChwStepDir $Script) @Parameters -Unattended | Out-Host }
    catch { Write-Bad $_.Exception.Message; return -1 }
    if ($null -eq $global:LASTEXITCODE) { return -1 }
    return $global:LASTEXITCODE
}

# ---------- questions ----------
function Read-ChwAddress([string]$Default) {
    $found = @(Get-ChwIPv4)
    if ($found) {
        Write-Host '  IP ของเครื่องนี้:'
        for ($i = 0; $i -lt $found.Count; $i++) {
            $extra = ''
            if ($found[$i].Dhcp) { $extra = '  (IP แจกอัตโนมัติ อาจเปลี่ยนได้)' }
            Write-Host ("    {0}) {1}  {2}{3}" -f ($i + 1), $found[$i].Address, $found[$i].Adapter, $extra)
        }
    }
    if (-not $Default -and $found) { $Default = $found[0].Address }
    while ($true) {
        $a = Read-Default -Prompt 'IP ที่ผู้ใช้จะพิมพ์ (ใส่เลขข้อหรือพิมพ์ IP)' -Default $Default
        if ($a -match '^\d{1,2}$' -and [int]$a -ge 1 -and [int]$a -le $found.Count) { $a = $found[[int]$a - 1].Address }
        if (Test-ChwIPv4Text $a) { return $a }
        Write-Bad 'IP ไม่ถูกต้อง ตัวอย่าง 192.168.1.20'
    }
}

function Test-ChwIPv4Text([string]$Text) {
    $ip = $null
    return $Text -match '^\d{1,3}(\.\d{1,3}){3}$' -and [Net.IPAddress]::TryParse($Text, [ref]$ip)
}

# SQL Server instances installed on this computer, as the name to type
function Get-ChwLocalSql {
    foreach ($s in Get-Service -Name 'MSSQLSERVER', 'MSSQL$*' -ErrorAction SilentlyContinue) {
        $server = 'localhost'
        if ($s.Name -like 'MSSQL$*') { $server = 'localhost\' + $s.Name.Substring(6) }
        [pscustomobject]@{ Server = $server; Status = "$($s.Status)" }
    }
}

# Runs when a script loads this file, before it does anything. Without administrator rights there is nothing to protect.
if (Test-ChwAdmin) {
    try { Assert-ChwPackageSafe } catch { Write-Host ''; Write-Bad $_.Exception.Message; throw }
}

# files.json and the small update package. After the check above: a file that others can change must not run.
. (Join-Path $PSScriptRoot 'package.ps1')
