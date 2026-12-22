<#
.SYNOPSIS  Installs an EMPTY CHR-Nexus database (schema + one admin user) with sqlcmd.
.EXAMPLE   ./install.ps1 -Server "tcp:db.example.local,1433" -DbName "CHR-Nexus-CHW" -AdminUser admin
           The admin password is prompted (SecureString) unless $env:ADMIN_PASSWORD is set.
           SQL login: set $env:SQLCMDUSER and $env:SQLCMDPASSWORD (sqlcmd reads them); otherwise Windows login (-E).
           Inputs are validated here BEFORE sqlcmd starts; the password reaches sqlcmd only as an environment variable.
#>
param(
    [Parameter(Mandatory)][string]$Server,
    [string]$DbName = 'CHR-Nexus-CHW',
    [Parameter(Mandatory)][string]$AdminUser,
    [switch]$TrustServerCertificate
)
$ErrorActionPreference = 'Stop'
if ($DbName -cnotmatch '^CHR-Nexus[A-Za-z0-9_-]{0,91}$') { throw 'DbName must start with CHR-Nexus and use only letters, digits, _ and - (max 100 chars). Nothing was run.' }
if ($AdminUser -notmatch '^[A-Za-z0-9._-]{1,20}$')       { throw 'AdminUser must be 1-20 characters: letters, digits, . _ -. Nothing was run.' }
if ($Server -match '[\r\n]')                             { throw 'Server contains a line break. Nothing was run.' }
if ([bool]$env:SQLCMDUSER -ne [bool]$env:SQLCMDPASSWORD) { throw 'Set both SQLCMDUSER and SQLCMDPASSWORD (SQL login) or neither (Windows login). Nothing was run.' }
if (-not (Get-Command sqlcmd -ErrorAction SilentlyContinue)) { throw 'sqlcmd not found on PATH.' }

# Password: env var or prompt. Validated here because sqlcmd pastes it into a T-SQL literal.
$plain = $env:ADMIN_PASSWORD
if (-not $plain) {
    $sec = Read-Host -AsSecureString 'Admin password (8-128 printable ASCII chars, no single quote)'
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    try { $plain = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
if ($plain.Length -lt 8 -or $plain.Length -gt 128) { throw 'Admin password must be 8-128 characters. Nothing was run.' }
if ($plain -cnotmatch '^[\x20-\x7E]+$') { throw 'Admin password must be printable ASCII only (the column is varchar). Nothing was run.' }
if ($plain.Contains("'") -or $plain.Contains('$(')) { throw 'Admin password must not contain a single quote or the text $( . Nothing was run.' }
$env:AdminPassword = $plain

$auth = @(); if (-not $env:SQLCMDUSER) { $auth += '-E' }
$tsc  = @(); if ($TrustServerCertificate) { $tsc += '-C' }
$common = @('-S', $Server, '-b', '-f', '65001') + $auth + $tsc + @('-v', "DbName=$DbName", '-v', "AdminUser=$AdminUser")

try {
    foreach ($f in '00_create_db.sql', '10_schema.sql', '30_seed.sql', '99_verify.sql') {
        Write-Host "== $f"
        & sqlcmd @common -i (Join-Path $PSScriptRoot $f)
        if ($LASTEXITCODE -ne 0) { throw "$f failed (sqlcmd exit $LASTEXITCODE). Stopped." }
    }
    Write-Host "Done. Start the API once, wait ~10 s, then run 40_after_first_start.sql (the plain password stays in Nexus.Users until you do)."
}
finally { Remove-Item Env:AdminPassword -ErrorAction SilentlyContinue; $plain = $null }
