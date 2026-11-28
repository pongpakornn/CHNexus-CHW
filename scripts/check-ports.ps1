# Check whether CHR-Nexus ports are free on this machine (run on the server before installing/starting).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\check-ports.ps1
#         powershell -ExecutionPolicy Bypass -File scripts\check-ports.ps1 -Ports 80,443,3000
# Exit code: 0 = all free, 1 = at least one port is taken.
param([string[]]$Ports = @('3000', '5080', '3100', '5180'))

# -File passes "80,443" as one string, so split it ourselves
$list = $Ports -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }
$taken = 0
foreach ($port in $list) {
    if ($port -notmatch '^\d+$' -or [int]$port -lt 1 -or [int]$port -gt 65535) { Write-Host "$port   INVALID port" -ForegroundColor Yellow; $taken++; continue }
    $conns = Get-NetTCPConnection -LocalPort ([int]$port) -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) {
        Write-Host ("{0,-6} FREE" -f $port) -ForegroundColor Green
        continue
    }
    $taken++
    foreach ($c in $conns | Sort-Object OwningProcess -Unique) {
        $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
        $name = if ($p) { $p.ProcessName } else { '?' }
        # PID 4 = System: usually IIS/HTTP.sys (http.sys owns the port for all IIS sites)
        if ($c.OwningProcess -eq 4) { $name = 'System (IIS / HTTP.sys)' }
        Write-Host ("{0,-6} IN USE  {1}:{0}  PID {2}  {3}" -f $port, $c.LocalAddress, $c.OwningProcess, $name) -ForegroundColor Red
    }
}

# UDP is not checked: CHR-Nexus uses TCP only.
if ($taken) { Write-Host "`n$taken port(s) in use - pick another port or stop the process above." -ForegroundColor Yellow; exit 1 }
Write-Host "`nAll ports free." -ForegroundColor Green
