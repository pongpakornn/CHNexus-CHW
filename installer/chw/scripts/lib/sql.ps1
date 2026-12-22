# SQL Server access for the CHW scripts with System.Data.SqlClient (.NET Framework), so sqlcmd is not needed.
# Dot-source after common.ps1. No password is ever written: secret script variables are SecureString and masked in all output.

$ChwSqlTimeoutSec = 3600

function ConvertFrom-ChwSecure {
    param([Parameter(Mandatory)][Security.SecureString]$Secure)
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

function ConvertTo-ChwSecure {
    param([Parameter(Mandatory)][string]$Text)
    $s = New-Object Security.SecureString
    foreach ($ch in $Text.ToCharArray()) { $s.AppendChar($ch) }
    return $s
}

# The CHR database is called CHR-Nexus, so a name without the -CHW part must never pass.
function Test-ChwDatabaseName([string]$Name) { return ($Name.Length -le 100 -and $Name -cmatch '^CHR-Nexus-CHW[A-Za-z0-9_-]*\z') }

function New-ChwSqlConnection {
    param([Parameter(Mandatory)][string]$Server, [Parameter(Mandatory)][string]$Database, [string]$User, [Security.SecureString]$Password)
    $b = New-Object Data.SqlClient.SqlConnectionStringBuilder
    $b['Data Source'] = $Server
    $b['Initial Catalog'] = $Database
    $b['Encrypt'] = $true
    $b['TrustServerCertificate'] = $true
    $b['Pooling'] = $false          # SET options of one script must never reach the next one
    $b['Connect Timeout'] = 15
    $b['Application Name'] = 'CHR-Nexus CHW setup'
    if (-not $User) {
        $b['Integrated Security'] = $true
        return New-Object Data.SqlClient.SqlConnection $b.ConnectionString
    }
    if (-not $Password) { throw 'A SQL login needs a password.' }
    $p = $Password.Copy(); $p.MakeReadOnly()
    # SqlCredential keeps the password out of the connection string
    $credential = New-Object Data.SqlClient.SqlCredential($User, $p)
    return New-Object Data.SqlClient.SqlConnection($b.ConnectionString, $credential)
}

# localhost, this computer's name or one of its addresses
function Test-ChwLocalServer([string]$Server) {
    $name = ($Server -replace '^(tcp|lpc|np|admin):', '').Split('\,')[0].Trim()
    if ($name -in '.', '(local)', 'localhost', '127.0.0.1', '::1', $env:COMPUTERNAME) { return $true }
    try {
        $me = [Net.Dns]::GetHostEntry([Net.Dns]::GetHostName())
        return $name -eq $me.HostName -or $name -in @($me.AddressList | ForEach-Object { "$_" })
    } catch { return $false }
}

function Open-ChwSql {
    param([Parameter(Mandatory)][string]$Server, [Parameter(Mandatory)][string]$Database, [string]$User, [Security.SecureString]$Password)
    if (-not $script:ChwCertificateNoted -and -not (Test-ChwLocalServer $Server)) {
        $script:ChwCertificateNoted = $true
        Write-Note "$Server เป็นคนละเครื่องกับเครื่องนี้: ข้อมูลเข้ารหัส แต่ไม่ได้ตรวจใบรับรองของ SQL Server ให้ใช้เฉพาะในวง LAN ที่ไว้ใจได้"
    }
    $c = New-ChwSqlConnection -Server $Server -Database $Database -User $User -Password $Password
    try { $c.Open() } catch { $c.Dispose(); throw }
    return $c
}

# The SqlException behind a PowerShell error record, or $null.
function Get-ChwSqlException($ErrorRecord) {
    $e = $ErrorRecord.Exception
    while ($e -and $e -isnot [Data.SqlClient.SqlException]) { $e = $e.InnerException }
    return $e
}

# Runs one command to its very end and returns the rows. The NextResult loop matters: an error that comes after
# the first result set is only raised when the reader gets there.
function Invoke-ChwCommand($Command) {
    $rows = New-Object Collections.ArrayList
    $reader = $Command.ExecuteReader()
    try {
        do {
            while ($reader.Read()) {
                $o = [ordered]@{}
                for ($i = 0; $i -lt $reader.FieldCount; $i++) {
                    $n = $reader.GetName($i)
                    if (-not $n -or $o.Contains($n)) { $n = "Column$($i + 1)" }
                    $v = $reader.GetValue($i)
                    if ($v -is [DBNull]) { $v = $null }
                    $o[$n] = $v
                }
                [void]$rows.Add([pscustomobject]$o)
            }
        } while ($reader.NextResult())
    } finally { $reader.Dispose() }
    return $rows.ToArray()
}

# TimeoutSec 0 = no limit
function Invoke-ChwSql {
    param([Parameter(Mandatory)]$Connection, [Parameter(Mandatory)][string]$Sql, [hashtable]$Parameters = @{}, [int]$TimeoutSec = $ChwSqlTimeoutSec)
    $cmd = $Connection.CreateCommand()
    try {
        $cmd.CommandText = $Sql
        $cmd.CommandTimeout = $TimeoutSec
        foreach ($k in $Parameters.Keys) {
            $v = $Parameters[$k]
            if ($v -is [Security.SecureString]) { $v = ConvertFrom-ChwSecure $v }
            if ($null -eq $v) { $v = [DBNull]::Value }
            [void]$cmd.Parameters.AddWithValue('@' + $k.TrimStart('@'), $v)
        }
        return Invoke-ChwCommand $cmd
    } finally { $cmd.Dispose() }
}

# Comments, strings and quoted names are matched first, so GO, :commands and @Commit inside them are never seen.
$ChwSqlToken = New-Object regex ((@(
    '(?<skip>--[^\r\n]*'
    '|/\*(?>(?:(?!/\*|\*/)[\s\S])+|(?<d>/\*)|(?<-d>\*/))*(?(d)(?!))\*/'     # block comments nest in T-SQL
    '|''(?>(?:[^'']+|'''')*)'''
    '|"(?>(?:[^"]+|"")*)"'
    '|\[(?>(?:[^\]]+|\]\])*)\])'
    '|(?<go>^[ \t]*GO(?:[ \t]+(?<count>\d+))?[ \t]*(?:--[^\r\n]*)?(?=\r?$))'
    '|^[ \t]*(?<cmd>(?::|!!)[^\r\n]*)'
    '|(?<commit>(?-i:DECLARE @Commit BIT = 0;))'
    '|(?<othercommit>\bDECLARE\s+@Commit\b)'
    '|(?<bad>[''"\[]|/\*)'
) -join ''), 'IgnoreCase, Multiline')

# Splits script text the way sqlcmd does. Returns objects with Sql and Line (first line of the batch in the file).
function Split-ChwSql {
    param([Parameter(Mandatory)][AllowEmptyString()][string]$Text, [switch]$Commit, [string]$Name = 'script')
    $batches = New-Object Collections.ArrayList
    $sb = New-Object Text.StringBuilder
    $pos = 0; $line = 1; $batchLine = 1; $commits = 0; $others = 0
    foreach ($m in $ChwSqlToken.Matches($Text)) {
        $line += $Text.Substring($pos, $m.Index - $pos).Split("`n").Length - 1
        [void]$sb.Append($Text, $pos, $m.Index - $pos)
        $pos = $m.Index + $m.Length
        if ($m.Groups['go'].Success) {
            if ($m.Groups['count'].Success) { throw "${Name} line ${line}: 'GO <count>' is not supported." }
            if ($sb.ToString().Trim()) { [void]$batches.Add([pscustomobject]@{ Sql = $sb.ToString(); Line = $batchLine }) }
            [void]$sb.Clear()
            $batchLine = $line
        }
        elseif ($m.Groups['cmd'].Success) {
            if ($m.Groups['cmd'].Value -notmatch '^:on\s+error\s+exit\s*$') { throw "${Name} line ${line}: sqlcmd command not supported: $($m.Groups['cmd'].Value)" }
        }
        elseif ($m.Groups['bad'].Success) { throw "${Name} line ${line}: a string, name or comment is not closed." }
        elseif ($m.Groups['commit'].Success) {
            $commits++
            if ($Commit) { [void]$sb.Append('DECLARE @Commit BIT = 1;') } else { [void]$sb.Append($m.Value) }
        }
        else {
            if ($m.Groups['othercommit'].Success) { $others++ }
            [void]$sb.Append($m.Value)
        }
        $line += $m.Value.Split("`n").Length - 1
    }
    [void]$sb.Append($Text, $pos, $Text.Length - $pos)
    if ($sb.ToString().Trim()) { [void]$batches.Add([pscustomobject]@{ Sql = $sb.ToString(); Line = $batchLine }) }
    # A dry-run ends without an error, so any doubt about the switch must stop here, before the server is touched.
    if ($Commit -and ($commits -ne 1 -or $others)) { throw "${Name}: expected 'DECLARE @Commit BIT = 0;' exactly once, found $commits (other forms: $others)." }
    if (-not $Commit -and ($commits -or $others)) { throw "${Name}: the script has a @Commit switch but it was not asked to commit." }
    return $batches.ToArray()
}

function Get-ChwSqlBatches {
    param([Parameter(Mandatory)][string]$Path, [switch]$Commit)
    # strict UTF-8 with or without BOM: a file in another encoding stops here instead of storing broken Thai text
    $text = [IO.File]::ReadAllText($Path, (New-Object Text.UTF8Encoding($false, $true)))
    return Split-ChwSql -Text $text -Commit:$Commit -Name ([IO.Path]::GetFileName($Path))
}

# Runs a script file on an open connection and throws on the first error. Use a fresh connection for each file.
# -Variables: sqlcmd $(Name) values; give a secret as SecureString.
function Invoke-ChwSqlFile {
    param([Parameter(Mandatory)]$Connection, [Parameter(Mandatory)][string]$Path, [hashtable]$Variables = @{}, [switch]$Commit)
    $name = [IO.Path]::GetFileName($Path)
    $secrets = @()
    $values = @{}
    foreach ($k in $Variables.Keys) {
        $v = $Variables[$k]
        if ($v -is [Security.SecureString]) { $v = ConvertFrom-ChwSecure $v; $secrets += $v }
        if ("$v" -match "['\r\n]" -or "$v".Contains('$(')) { throw "${name}: the value of variable $k has a character that is not allowed." }
        $values[$k] = "$v"
    }
    # Closures: the message handler below runs outside this function's scope
    $mask = { param($t) foreach ($s in $secrets) { if ($s) { $t = $t.Replace($s, '***') } }; $t }.GetNewClosure()
    $late = New-Object Collections.ArrayList      # errors that arrive as messages instead of exceptions
    $handler = {
        param($src, $e)
        foreach ($x in $e.Errors) {
            if ($x.Class -ge 11) { [void]$late.Add($x) } else { Write-Host ('   ' + (& $mask $x.Message)) }
        }
    }.GetNewClosure()
    $onInfo = [Data.SqlClient.SqlInfoMessageEventHandler]$handler
    $batches = @(Get-ChwSqlBatches -Path $Path -Commit:$Commit)
    $Connection.add_InfoMessage($onInfo)
    # Errors as messages, not exceptions: the transcript writes the text of every exception, also a caught one, unmasked
    $Connection.FireInfoMessageEventOnUserErrors = $true
    try {
        foreach ($b in $batches) {
            $sql = $b.Sql
            foreach ($var in @([regex]::Matches($sql, '\$\((\w+)\)') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)) {
                if (-not $values.ContainsKey($var)) { throw "${name} line $($b.Line): variable $var has no value." }
                $sql = $sql.Replace('$(' + $var + ')', $values[$var])
            }
            $cmd = $Connection.CreateCommand()
            $cmd.CommandText = $sql
            $cmd.CommandTimeout = $ChwSqlTimeoutSec
            $errors = @()
            $x = $null
            try {
                $rows = @(Invoke-ChwCommand $cmd)
                foreach ($r in ($rows | Select-Object -First 50)) {
                    Write-Host ('   ' + (& $mask (($r.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ' | ')))
                }
                if ($rows.Count -gt 50) { Write-Host "   ... ($($rows.Count) rows)" }
            } catch {
                $x = Get-ChwSqlException $_
                if (-not $x) { throw (& $mask "${name} line $($b.Line): $($_.Exception.Message)") }
                $errors = @($x.Errors)
            } finally { $cmd.Dispose() }
            $errors = @(@($errors) + @($late.ToArray()))
            if ($errors.Count) {
                # PRINT text of severity 0-10 can travel along in the exception: real errors first
                $errors = @($errors | Sort-Object { $_.Class -lt 11 })
                $text = ($errors | Select-Object -First 5 | ForEach-Object { "line $($b.Line + [Math]::Max($_.LineNumber, 1) - 1): [$($_.Number)] $($_.Message)" }) -join "`r`n"
                throw (& $mask "$name`r`n$text")
            }
        }
    } finally { $Connection.FireInfoMessageEventOnUserErrors = $false; $Connection.remove_InfoMessage($onInfo) }
}

# One text for the technician: advice (if there is any) and the original message.
function Get-ChwErrorText($ErrorRecord) {
    $x = Get-ChwSqlException $ErrorRecord
    if (-not $x) { return $ErrorRecord.Exception.Message }
    $hint = ''
    if ($x.Number -in 18456, 18452, 18470, 18486, 18487, 18488) { $hint = 'เข้า SQL Server ไม่ได้: ชื่อผู้ใช้หรือรหัสผ่านไม่ถูก หรือบัญชีนี้ไม่มีสิทธิ์ ให้ถามผู้ดูแล SQL Server แล้วรันใหม่' }
    elseif ($x.Number -eq 4060) { $hint = 'เปิดฐานข้อมูลนี้ไม่ได้: ไม่มีฐานชื่อนี้ หรือบัญชีนี้ไม่มีสิทธิ์' }
    elseif ($x.Number -in -2, -1, 2, 53, 258, 1225, 10060, 10061, 11001) { $hint = 'ติดต่อ SQL Server ไม่ได้: ตรวจชื่อเครื่อง\instance ดูว่า service "SQL Server" ทำงานอยู่ แล้วรันใหม่' }
    if ($hint) { return "$hint`r`n         ($($x.Number): $($x.Message))" }
    return "SQL Server แจ้ง error $($x.Number): $($x.Message)"
}

# Reads config\database.json (written by database.ps1). The password comes back as a SecureString.
function Get-ChwDatabaseConfig([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { throw "ไม่พบไฟล์ $Path ให้รัน $(Get-ChwCmd '2-DATABASE.cmd') ก่อน" }
    $j = Read-ChwJson $Path
    if (-not $j.server -or -not $j.user -or -not $j.password -or -not (Test-ChwDatabaseName $j.database)) { throw "ข้อมูลในไฟล์ $Path ไม่ครบ หรือชื่อฐานไม่ถูก ให้รัน $(Get-ChwCmd '2-DATABASE.cmd') ใหม่" }
    return [pscustomobject]@{ Server = "$($j.server)"; Database = "$($j.database)"; User = "$($j.user)"; Password = (ConvertTo-ChwSecure "$($j.password)") }
}
