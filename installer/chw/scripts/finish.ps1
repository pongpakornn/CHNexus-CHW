<#
  Last step, after the program has started: makes the four stores, sets the main store and removes the readable password
  from the database. Usually started by 4-FINISH.cmd, which asks for the admin password. Safe to run again at any time.
    -AdminUser / -AdminPassword   user of the program (SecureString, so it cannot be on a command line)
    -SqlServer / -Database        when given they must be the ones in database.json
    -SqlUser / -SqlPassword       accepted because INSTALL-ALL passes them; not used, the login of the program is enough
    -ApiPort                      only when it must not be read from the installed service
    -Unattended                   no questions; a missing value is an error
  Exit code 0 = all of it is done.
#>
param(
    [string]$SqlServer,
    [string]$SqlUser,
    [Security.SecureString]$SqlPassword,
    [string]$Database,
    [string]$AdminUser,
    [Security.SecureString]$AdminPassword,
    [int]$ApiPort,
    [switch]$Unattended
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\common.ps1')
. (Join-Path $PSScriptRoot 'lib\sql.ps1')
. (Join-Path $PSScriptRoot 'lib\stores.ps1')
$ChwWaitSeconds = 90

function Open-ChwAppSql($Db) {
    try { return Open-ChwSql -Server $Db.Server -Database $Db.Database -User $Db.User -Password $Db.Password } catch { throw (Get-ChwErrorText $_) }
}

function Invoke-ChwFinish {
    Write-Step 'ตรวจฐานข้อมูลและโปรแกรม'
    $script = Join-Path $ChwRoot 'db\install\40_after_first_start.sql'
    if (-not (Test-Path -LiteralPath $script)) { throw "ชุดติดตั้งไม่ครบ ขาด $script ให้แตก ZIP ใหม่ทั้งชุด" }
    $db = Get-ChwDatabaseConfig (Join-Path $ChwDataDir 'config\database.json')
    if (($Database -and $Database -cne $db.Database) -or ($SqlServer -and $SqlServer -ne $db.Server)) { throw "database.json เป็นของฐาน $($db.Database) ที่ $($db.Server) ไม่ตรงกับที่ระบุ ให้รัน 2-DATABASE.cmd ใหม่" }
    $c = Open-ChwAppSql $db
    try {
        Write-Ok "ต่อฐาน $($db.Database) ได้"
        $port = $ApiPort
        if (-not $port) { $port = Get-ChwApiPort }
        $api = New-ChwApi $port
        Wait-ChwApi $api $ChwWaitSeconds
        Write-Ok "โปรแกรมตอบที่พอร์ต $port"
        # A login writes a missing hash as well, so go on. Script 40 refuses if one is still missing then.
        if (-not (Wait-ChwPasswordHash $c $ChwWaitSeconds)) { Write-Note 'โปรแกรมยังเข้ารหัสรหัสผ่านไม่ครบ จะลองต่อหลัง login' }

        $user = $AdminUser; $password = $AdminPassword
        if ($Unattended -and (-not $user -or -not $password)) { throw 'ไม่ได้ระบุ -AdminUser หรือ -AdminPassword' }
        if (-not $user) {
            $first = @(Invoke-ChwSql $c 'SELECT TOP (1) UserID FROM Nexus.Users WHERE UserLevel = 1 AND ISNULL(IsLocked, 0) = 0 ORDER BY IsMasterAdmin DESC, UserID')
            $user = Read-Default -Prompt 'ชื่อผู้ใช้ admin ของโปรแกรม' -Default "$($first[0].UserID)"
        }
        if (-not $password) { $password = Read-Secret -Prompt "รหัสผ่านของ $user" }

        try {
            Write-Step 'สร้างคลัง 4 คลัง'
            Connect-ChwApi $api $user $password
            Add-ChwStores $api
            Set-ChwMainStore $c

            Write-Step 'ลบรหัสผ่านแบบอ่านได้ออกจากฐานข้อมูล'
            $s = Open-ChwAppSql $db
            try { Invoke-ChwSqlFile -Connection $s -Path $script -Variables @{ DbName = $db.Database } } finally { $s.Dispose() }
            # Again with only the hash left. No logout in between: the server would refuse the new session for 5 seconds.
            Connect-ChwApi $api $user $password
            Write-Ok "$user ยัง login ได้ตามปกติ"
        } finally {
            if ($api.Session.Cookies.Count) { Disconnect-ChwApi $api }
        }
    } finally { $c.Dispose() }

    Write-Step 'เสร็จครบแล้ว'
    Write-Host '  เริ่มใช้งานได้ และควรรัน BACKUP.cmd หนึ่งครั้งตอนนี้'
}

# Dot-sourced by the tests: functions only
if ($MyInvocation.InvocationName -ne '.') {
    $code = 1
    try {
        if (-not (Test-ChwAdmin)) { throw 'ต้องใช้สิทธิ์ผู้ดูแลเครื่อง ให้ดับเบิลคลิก 4-FINISH.cmd แล้วกด Yes' }
        [void](Start-ChwLog -Name 'finish')
        Invoke-ChwFinish
        $code = 0
    } catch {
        Write-Host ''
        Write-Bad (Get-ChwErrorText $_)
    } finally { Stop-ChwLog }
    exit $code
}
