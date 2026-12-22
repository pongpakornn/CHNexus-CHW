<#
  Removes our three services, our firewall rule and the install dir. The data dir and the database stay.
  Usually started by UNINSTALL.cmd.  -TestRoot: tests only.
#>
param([string]$TestRoot)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
# install.ps1 holds the service, firewall and folder functions; dot-sourced it only defines them
. (Join-Path $PSScriptRoot 'install.ps1') -TestRoot $TestRoot

function Invoke-ChwUninstall {
    $dbName = ''
    try { $db = Read-ChwJson (Join-Path $ChwDataDir 'config\database.json'); $dbName = "$($db.database) ที่ $($db.server)" } catch { $dbName = 'ดูชื่อใน SQL Server' }

    Write-Step 'ถอน CHR-Nexus ออกจากเครื่องนี้'
    Write-Host '  จะลบ:'
    Write-Host "      service $($ChwServices -join ', ')"
    Write-Host '      กฎ firewall ของ CHR-Nexus'
    Write-Host "      โฟลเดอร์ $ChwInstallDir"
    Write-Host '  จะเก็บไว้ ไม่ลบ:'
    Write-Host "      ฐานข้อมูล $dbName"
    Write-Host "      ไฟล์ข้อมูลและค่าที่ตั้ง $ChwDataDir"
    if (Test-ChwOwnPath "$ChwRoot\") { throw "ไฟล์ถอนอยู่ใน $ChwInstallDir ให้ย้ายชุดติดตั้งไปที่อื่นก่อน" }
    if ("$(Read-Default -Prompt 'พิมพ์ REMOVE แล้วกด Enter เพื่อยืนยัน' -Default '')" -cne 'REMOVE') { Write-Note 'ยกเลิก ไม่ได้ลบอะไร'; return $false }

    Write-Step 'หยุดและลบ service'
    Stop-ChwServices
    foreach ($n in $ChwServices) { Unregister-ChwService $n; Write-Ok $n }
    Remove-ChwFirewall
    Write-Ok 'ลบกฎ firewall แล้ว'

    Write-Step 'ลบโปรแกรม'
    if (Test-Path -LiteralPath $ChwInstallDir) {
        foreach ($d in Get-ChildItem -LiteralPath $ChwInstallDir -Directory -Force) { Remove-ChwDir $d.FullName }
        Invoke-ChwRetry { [IO.Directory]::Delete($ChwInstallDir, $true) }
    }
    Write-Ok "ลบ $ChwInstallDir แล้ว"

    Write-Step 'เสร็จแล้ว'
    Write-Host "  ข้อมูลยังอยู่ที่ $ChwDataDir และฐานข้อมูล $dbName"
    Write-Host '  ถ้าจะใช้อีก รัน 3-INSTALL.cmd ได้เลย ค่าเดิมยังอยู่'
    return $true
}

if ($MyInvocation.InvocationName -ne '.') {
    $code = 1
    try {
        if (-not (Test-ChwAdmin)) { throw 'ต้องใช้สิทธิ์ผู้ดูแลเครื่อง ให้ดับเบิลคลิก UNINSTALL.cmd แล้วกด Yes' }
        [void](Start-ChwLog -Name 'uninstall')
        [void](Invoke-ChwUninstall)
        $code = 0
    } catch {
        Write-Host ''
        Write-Bad "$($_.Exception.Message)"
        Write-Host '  ให้ปิดหน้าต่าง Services และโฟลเดอร์ที่เปิดอยู่ แล้วรัน UNINSTALL.cmd อีกครั้ง'
    } finally { Stop-ChwLog }
    exit $code
}
