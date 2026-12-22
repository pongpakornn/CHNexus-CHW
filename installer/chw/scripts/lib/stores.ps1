# The four stores of CHW, made through the API of this computer. Dot-source after common.ps1 and sql.ps1.
# The API address is always 127.0.0.1, so the admin password never leaves this computer.

# Codes, types and coil flag: docs/install-chw-docker.md, step 9. All other fields = NEW STOCK in the web page (StockEditor.tsx).
$ChwStores = @(
    @{ Code = 'STORE-FG'; Type = 'PRODUCT'; Coil = $false },
    @{ Code = 'STORE-WIP'; Type = 'WIP'; Coil = $false },
    @{ Code = 'STORE-MAT'; Type = 'MATERIAL'; Coil = $true },
    @{ Code = 'STORE-PANTA'; Type = 'MATERIAL'; Coil = $true }
)

# Port of the installed API service. The XML is the only place that is certain to be what runs.
function Get-ChwApiPort {
    $file = Join-Path $ChwInstallDir 'services\chr-nexus-api.xml'
    if (-not (Test-Path -LiteralPath $file)) { throw 'ยังไม่ได้ติดตั้งโปรแกรม ให้รัน 3-INSTALL.cmd ก่อน' }
    $xml = [xml][IO.File]::ReadAllText($file)
    $url = "$(@($xml.service.env | Where-Object { $_.name -eq 'ASPNETCORE_URLS' })[0].value)"
    if ($url -notmatch '^http://127\.0\.0\.1:(\d{1,5})/?\z') { throw "อ่านพอร์ตของโปรแกรมจาก $file ไม่ได้ ให้รัน 3-INSTALL.cmd ใหม่" }
    return [int]$Matches[1]
}

# One call. Returns Status (0 = no answer), Body (object or $null) and Message (text of the server). Never throws.
function Invoke-ChwApi {
    param([Parameter(Mandatory)]$Api, [string]$Method = 'GET', [Parameter(Mandatory)][string]$Path, $Body)
    $ProgressPreference = 'SilentlyContinue'
    $q = @{
        Uri = "http://127.0.0.1:$($Api.Port)/api/$Path"; Method = $Method; WebSession = $Api.Session; UseBasicParsing = $true; TimeoutSec = 30
        # a fixed device name: after a broken run the server lets the same device log in again
        Headers = @{ 'X-Client-Device' = 'CHW-SETUP' }
    }
    if ($null -ne $Body) {
        $q.Body = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 5 -Compress))
        $q.ContentType = 'application/json; charset=utf-8'
    }
    $status = 0; $text = ''; $problem = ''
    try {
        $a = Invoke-WebRequest @q
        $status = [int]$a.StatusCode
        $text = "$($a.Content)"
    } catch {
        $problem = $_.Exception.Message
        $e = $_.Exception
        while ($e -and $e -isnot [Net.WebException]) { $e = $e.InnerException }
        if ($e -and $e.Response) {
            $status = [int]$e.Response.StatusCode
            try {
                $stream = $e.Response.GetResponseStream()
                if ($stream.CanSeek) { $stream.Position = 0 }
                $text = (New-Object IO.StreamReader($stream, [Text.Encoding]::UTF8)).ReadToEnd()
            } catch { }
        }
    }
    $json = $null
    if ($text) { try { $json = $text | ConvertFrom-Json } catch { } }
    if ($json -and $json.message) { $problem = "$($json.message)" }
    return [pscustomobject]@{ Status = $status; Body = $json; Message = $problem }
}

function New-ChwApi([int]$Port) {
    $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $s.Proxy = New-Object Net.WebProxy          # no address = direct, whatever the proxy setting of the computer is
    return [pscustomobject]@{ Port = $Port; Session = $s }
}

function Wait-ChwApi($Api, [int]$Seconds = 90) {
    $until = [DateTime]::UtcNow.AddSeconds($Seconds)
    while ($true) {
        $r = Invoke-ChwApi $Api -Path 'health'
        if ($r.Status -eq 200 -and $r.Body.ok) { return }
        if ([DateTime]::UtcNow -ge $until) { throw "โปรแกรมไม่ตอบที่พอร์ต $($Api.Port) ให้ดูว่า service 'CHR-Nexus API' ทำงานอยู่ (services.msc) แล้วรันใหม่" }
        Start-Sleep -Seconds 1
    }
}

# Logs in and proves that the session works.
function Connect-ChwApi($Api, [string]$User, [Security.SecureString]$Password) {
    for ($try = 1; ; $try++) {
        $r = Invoke-ChwApi $Api -Method POST -Path 'auth/login' -Body @{ userId = $User; password = (ConvertFrom-ChwSecure $Password) }
        switch ($r.Status) {
            200 { }
            401 { throw "ชื่อผู้ใช้หรือรหัสผ่านของ $User ไม่ถูกต้อง ให้รันใหม่แล้วใส่รหัสให้ถูก (ผิด 5 ครั้ง ระบบจะล็อก 15 นาที)" }
            409 { throw "มีคนใช้ $User อยู่ที่เครื่องอื่น ให้ออกจากระบบที่เครื่องนั้น (หรือปิดหน้าเว็บแล้วรอ 3 นาที) แล้วรันใหม่`n         $($r.Message)" }
            429 { throw "ระบบล็อก $User ชั่วคราว: $($r.Message)" }
            0 { throw "โปรแกรมไม่ตอบ: $($r.Message)" }
            default { throw "login ไม่สำเร็จ (รหัส $($r.Status)): $($r.Message)" }
        }
        $me = Invoke-ChwApi $Api -Path 'auth/me'
        if ($me.Status -eq 200) { return }
        # The server refuses a session that starts within 5 seconds after a logout of the same user (JwtTokens.cs, TokenRevoke)
        if ($me.Status -ne 401 -or $try -ge 2) { throw "login ผ่าน แต่ใช้งานต่อไม่ได้ (รหัส $($me.Status)): $($me.Message)" }
        Start-Sleep -Seconds 7
    }
}

function Disconnect-ChwApi($Api) {
    $r = Invoke-ChwApi $Api -Method POST -Path 'auth/logout'
    if ($r.Status -ne 200) { Write-Note 'ออกจากระบบไม่สำเร็จ ผู้ใช้นี้อาจขึ้นว่าออนไลน์อยู่อีกราว 3 นาที' }
}

function Get-ChwStoreList($Api) {
    $r = Invoke-ChwApi $Api -Path 'store/stocks'
    if ($r.Status -ne 200) { throw "อ่านรายการคลังไม่ได้ (รหัส $($r.Status)): $($r.Message)" }
    return @($r.Body.stocks | Where-Object { $_ })
}

function New-ChwStoreBody($Store) {
    $columns = 'IMAGE', 'CODE', 'NAME', 'MAXMIN', 'QTY', 'REMARK'
    if ($Store.Coil) { $columns += 'COIL' }           # the server counts coils when COIL is a column (StoreController.ValidateStock)
    return [ordered]@{
        stkId = 0; code = $Store.Code; name = $Store.Code; unit = 'KG'; groupBy = 'CATEGORY'; maxMinBasis = 'KG'
        allowDecimal = $false; maxMinDecimalSetting = $false; notSetButton = $false; showCoilRowsSetting = $true; cardStyleSetting = 'IMAGE'
        inExcel = $true; inSupplierImport = $false; pentaPicking = $false; showManageStock = $true; inSysQr = $true; outSysQr = $true
        inPickList = $false; inSupplier = $false; outPickList = $false; outSupplier = $false; formatIds = @(); stockType = $Store.Type
        sharePartsFrom = $null; stockGroup = $null; columnOrder = ($columns -join ','); coilRowColumns = $null
    }
}

# Creates only what is missing. A store that exists is left as it is.
function Add-ChwStores($Api) {
    $have = @(Get-ChwStoreList $Api)
    foreach ($s in $ChwStores) {
        $old = @($have | Where-Object { $_.code -eq $s.Code })
        if ($old.Count) {
            Write-Ok "$($s.Code) มีอยู่แล้ว"
            if ($s.Coil -and -not $old[0].coil) { Write-Note "$($s.Code) ยังไม่ได้เปิด STOCK (COIL) เมนูจัดการ Coil จะใช้ไม่ได้ ให้เปิดในหน้าตั้งค่าคลัง" }
            continue
        }
        $r = Invoke-ChwApi $Api -Method POST -Path 'store/stocks' -Body (New-ChwStoreBody $s)
        if ($r.Status -ne 200) { throw "สร้างคลัง $($s.Code) ไม่สำเร็จ (รหัส $($r.Status)): $($r.Message)`n         รันใหม่ได้ คลังที่สร้างแล้วจะไม่ถูกสร้างซ้ำ" }
        Write-Ok "สร้างคลัง $($s.Code) แล้ว"
    }
    $have = @(Get-ChwStoreList $Api | ForEach-Object { $_.code })
    $missing = @($ChwStores | Where-Object { $have -notcontains $_.Code } | ForEach-Object { $_.Code })
    if ($missing.Count) { throw "สร้างแล้วแต่ไม่พบคลัง: $($missing -join ', ') ให้รันใหม่" }
}

# The API writes the password hashes in the background after its start. $false = not finished in time.
function Wait-ChwPasswordHash($Connection, [int]$Seconds = 60) {
    $until = [DateTime]::UtcNow.AddSeconds($Seconds)
    while ($true) {
        if ([int]@(Invoke-ChwSql $Connection 'SELECT COUNT(*) AS N FROM Nexus.Users WHERE PasswordHash IS NULL')[0].N -eq 0) { return $true }
        if ([DateTime]::UtcNow -ge $until) { return $false }
        Start-Sleep -Seconds 1
    }
}

# The main store keeps its amounts in Nexus.Parts, the others in Nexus.PartStocks. So it can be chosen only before the first part exists.
function Set-ChwMainStore($Connection) {
    $r = @(Invoke-ChwSql $Connection @"
UPDATE Nexus.Stocks SET IsMain = 1
WHERE StockCode = 'STORE-MAT' AND NOT EXISTS (SELECT 1 FROM Nexus.Stocks WHERE IsMain = 1) AND NOT EXISTS (SELECT 1 FROM Nexus.Parts);
SELECT @@ROWCOUNT AS Changed, (SELECT COUNT(*) FROM Nexus.Parts) AS Parts,
       (SELECT TOP (1) StockCode FROM Nexus.Stocks WHERE IsMain = 1 ORDER BY StockID) AS MainStore;
"@)[0]
    if ([int]$r.Changed -eq 1) { Write-Ok 'ตั้ง STORE-MAT เป็นคลังหลักแล้ว'; return }
    if ($r.MainStore -eq 'STORE-MAT') { Write-Ok 'STORE-MAT เป็นคลังหลักอยู่แล้ว'; return }
    if ($r.MainStore) { Write-Note "คลังหลักตอนนี้คือ $($r.MainStore) ไม่ใช่ STORE-MAT ไม่ได้เปลี่ยนให้"; return }
    throw "ยังไม่มีคลังหลัก แต่มีสินค้าแล้ว $($r.Parts) รายการ ตั้งตอนนี้ยอดสต็อกจะปนกัน ห้ามแก้เอง ให้ส่งข้อความนี้ให้ผู้พัฒนา"
}
