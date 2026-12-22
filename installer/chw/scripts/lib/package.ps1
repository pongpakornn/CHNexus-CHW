# Files of the package folder against files.json, and the small update package (update.json). Dot-sourced by common.ps1.
#   files.json   every file below payload\ of the FULL package: { version, files: [ { path, size, sha256 } ] }
#   update.json  only in a small package: { from: [ VERSION texts it can start from ], to: VERSION }
# A small package has only the payload files that changed. update.ps1 copies the others from the installed program into payload\,
# so that the folder becomes a complete package for the other scripts, and removes these copies after a good update.
# Nothing here changes the installed program.

$ChwCopiesName = 'copied-files.txt'     # in the package folder: key, then the files that came from the installed program
$ChwCopyTemp = 'copying'                # folder for copies that are not checked yet, outside payload\
$ChwCopyBatch = 200                     # files that are copied, checked and put in place together

function Test-ChwSmallPackage { return Test-Path -LiteralPath (Join-Path $ChwRoot 'update.json') }

# Payload files that a small package may leave out, "\" or "/"
function Test-ChwFromInstalled([string]$Path) {
    $p = $Path.Replace('\', '/')
    return $p -like 'payload/app/*' -or $p -eq 'payload/services/WinSW-x64.exe'
}

# The full package that fits this one. Always with the version: an older one can still lie on the server, and its program would
# then run on a newer database.
function Get-ChwFullName { return "ชุดเต็มรุ่น $(Get-ChwVersion $ChwRoot)" }

# Name of a .cmd in a message. A small package has only UPDATE.cmd: -Again = "run it again", otherwise the file is in the full package.
function Get-ChwCmd([string]$Name, [switch]$Again) {
    if (-not (Test-ChwSmallPackage)) { return $Name }
    if ($Again) { return 'UPDATE.cmd' }
    return "$Name ของ$(Get-ChwFullName)"
}

# How to choose another port. $Option as typed, for example "-ApiPort 5081"
function Get-ChwPortHint([string]$Option) {
    if (Test-ChwSmallPackage) { return "ให้ใช้$(Get-ChwFullName) รันในหน้าต่าง cmd แบบนี้: 3-INSTALL.cmd $Option" }
    return "ให้รันในหน้าต่าง cmd แบบนี้: INSTALL-ALL.cmd $Option (หรือ 3-INSTALL.cmd $Option)"
}

function Get-ChwMissingText([string[]]$Missing) {
    if (Test-ChwSmallPackage) {
        return "ชุดนี้เป็นชุดอัปเดต มีเฉพาะไฟล์ที่เปลี่ยน ใช้ติดตั้งหรือรันทีละขั้นไม่ได้ ให้ดับเบิลคลิก UPDATE.cmd ของชุดนี้ (THIS IS AN UPDATE PACKAGE: use its UPDATE.cmd)" +
            "`n         ถ้าเครื่องนี้ยังไม่เคยติดตั้ง ให้ใช้ $(Get-ChwCmd 'INSTALL-ALL.cmd')"
    }
    return "ไฟล์ในชุดติดตั้งไม่ครบ ให้แตก ZIP ใหม่ทั้งชุด ที่ขาด: $($Missing -join ', ')"
}

# What to do with a package that is not right. The folder has to go first: extracting over it keeps files that do not belong there.
function Get-ChwFixText {
    $text = 'ยังไม่ได้เปลี่ยนอะไร ให้ลบโฟลเดอร์ชุดนี้ก่อน แล้วแตก ZIP ใหม่ ถ้ายังไม่ได้ให้คัดลอกไฟล์ ZIP มาใหม่ (nothing was changed: delete this folder first, then extract the ZIP again, or copy the ZIP again)'
    if (Test-ChwSmallPackage) { $text += "`n         หรือใช้ $(Get-ChwCmd 'UPDATE.cmd') (or UPDATE.cmd of the full package $(Get-ChwVersion $ChwRoot))" }
    return $text
}

function Format-ChwNames($Names) {
    $text = @($Names | Select-Object -First 5) -join "`n           "
    if (@($Names).Count -gt 5) { $text += "`n           และอีก $(@($Names).Count - 5) ไฟล์" }
    return $text
}

# ---------- files.json and update.json ----------
function Read-ChwPackageJson([string]$Name) {
    $file = Join-Path $ChwRoot $Name
    if (-not (Test-Path -LiteralPath $file)) { throw "ไม่มีไฟล์ $Name ในชุดนี้ $(Get-ChwFixText)" }
    try { return Read-ChwJson $file } catch { throw "ไฟล์ $Name เสียหาย อ่านไม่ได้ $(Get-ChwFixText)" }
}

# Entries of files.json as { Path (with /); Size; Sha }. A path can only name a file below payload\: no drive, no "..", and no
# dot or space at the end of a name, because Windows drops them.
function Read-ChwFileList {
    $j = Read-ChwPackageJson 'files.json'
    if ("$($j.version)" -cne (Get-ChwVersion $ChwRoot)) { throw "files.json เป็นของรุ่นอื่น ($($j.version)) $(Get-ChwFixText)" }
    $rx = [regex]'^payload(/[^/\\:*?"<>|\x00-\x1f]*[^/\\:*?"<>|\x00-\x1f. ])+\z'
    $seen = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $list = New-Object Collections.Generic.List[object]
    foreach ($f in @($j.files)) {
        $size = [long]0
        if (-not $f -or $f.path -isnot [string] -or -not $rx.IsMatch($f.path) -or "$($f.sha256)" -cnotmatch '^[0-9a-f]{64}\z' -or
            -not [long]::TryParse("$($f.size)", [ref]$size) -or $size -lt 0 -or -not $seen.Add($f.path)) { throw "files.json มีรายการที่ใช้ไม่ได้: '$($f.path)' $(Get-ChwFixText)" }
        $list.Add([pscustomobject]@{ Path = $f.path; Size = $size; Sha = $f.sha256 })
    }
    # the files that every package needs must be in the list, otherwise a check against it proves nothing
    foreach ($n in Get-ChwPackageNeed | Where-Object { $_ -like 'payload\*' }) {
        $p = $n.Replace('\', '/')
        if (-not $seen.Contains($p) -and -not @($list | Where-Object { $_.Path.StartsWith("$p/", [StringComparison]::OrdinalIgnoreCase) }).Count) { throw "files.json ไม่ครบ ขาด $p $(Get-ChwFixText)" }
    }
    return , $list
}

# Listed files that are not there or have another size. No hashes: fast.
function Get-ChwListedMissing {
    try { $list = Read-ChwFileList } catch { return 'files.json' }
    foreach ($e in $list) {
        $i = New-Object IO.FileInfo (Join-Path $ChwRoot $e.Path.Replace('/', '\'))
        if (-not $i.Exists -or $i.Length -ne $e.Size) { $e.Path }
    }
}

# Stops when the small package was not made for the installed version
function Assert-ChwUpdateFits([string]$Installed) {
    $u = Read-ChwPackageJson 'update.json'
    $from = @($u.from)
    if (-not $from.Count -or @($from | Where-Object { $_ -isnot [string] -or -not $_.Trim() }).Count -or "$($u.to)" -cne (Get-ChwVersion $ChwRoot)) { throw "update.json ไม่ถูกต้อง $(Get-ChwFixText)" }
    if ($Installed -and ($from -ccontains $Installed -or $Installed -ceq $u.to)) { return }
    $name = $Installed; if (-not $name) { $name = 'ไม่ทราบรุ่น' }
    $do = "ให้ใช้ $(Get-ChwCmd 'UPDATE.cmd') แทน (use UPDATE.cmd of the full package $(Get-ChwVersion $ChwRoot))"
    # never lead a newer program back to this older one
    $a = Get-ChwVersionDate $Installed; $b = Get-ChwVersionDate $u.to
    if ($a -and $b -and $a -gt $b) { $do = 'รุ่นที่ติดตั้งใหม่กว่าชุดนี้ จึงไม่ต้องใช้ชุดนี้ ถ้าไม่แน่ใจให้ถามผู้พัฒนา (the installed version is newer: do not use this package)' }
    elseif ($a -eq $b) { $do += "`n         ถ้ารุ่นที่ติดตั้งใหม่กว่าชุดนี้ ไม่ต้องทำอะไร ให้ถามผู้พัฒนา (if the installed version is newer, do nothing and ask the developer)" }
    throw ("ชุดเล็กนี้ใช้กับรุ่นที่ติดตั้งอยู่ไม่ได้ ยังไม่ได้เปลี่ยนอะไร (this update package does not fit the installed version, nothing was changed)" +
        "`n         รุ่นที่ติดตั้ง (installed): $name`n         ใช้ได้กับรุ่น (fits): $((@($from) + $u.to) -join ', ')`n         $do")
}

# ---------- hashes ----------
# The virus scanner reads every new file when it is opened for the first time, 5000 files one after the other take minutes.
# Four at a time take a quarter of that. A new hash object per file: after a read error an old one gives wrong results.
function Test-ChwHasher {
    if ('Chw.Hasher' -as [type]) { return $true }
    try {
        Add-Type -ReferencedAssemblies System.Core -TypeDefinition @'
using System; using System.IO; using System.Security.Cryptography; using System.Threading.Tasks;
namespace Chw { public static class Hasher {
    // hash in lower case, null = not there or another size, "!" = cannot be read
    public static string One(string file, long size) {
        try {
            var i = new FileInfo(file);
            if (!i.Exists || i.Length != size) return null;
            // the program may run from this file: do not lock anybody out
            using (var s = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 65536, FileOptions.SequentialScan))
            using (var h = new SHA256CryptoServiceProvider()) return BitConverter.ToString(h.ComputeHash(s)).Replace("-", "").ToLowerInvariant();
        } catch (Exception) { return "!"; }
    }
    public static string[] Many(string[] files, long[] sizes) {
        var r = new string[files.Length];
        Parallel.For(0, files.Length, new ParallelOptions { MaxDegreeOfParallelism = Math.Min(4, Environment.ProcessorCount) }, i => { r[i] = One(files[i], sizes[i]); });
        return r;
    }
} }
'@
        return $true
    } catch { return $false }
}

# The same as Hasher.One, for a computer where the compiler of .NET is blocked
function Get-ChwHash([string]$File, [long]$Size) {
    try {
        $i = New-Object IO.FileInfo $File
        if (-not $i.Exists -or $i.Length -ne $Size) { return $null }
        $s = New-Object IO.FileStream($File, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite, Delete', 65536, [IO.FileOptions]::SequentialScan)
        $sha = New-Object Security.Cryptography.SHA256CryptoServiceProvider
        try { return [BitConverter]::ToString($sha.ComputeHash($s)).Replace('-', '').ToLowerInvariant() } finally { $s.Dispose(); $sha.Dispose() }
    } catch { return '!' }
}

# $true / $false for each pair of $Files and $Entries. What cannot be read gets a second try after a pause: a virus scanner can hold a file.
function Test-ChwFiles([string[]]$Files, [object[]]$Entries, [switch]$Quiet) {
    $fast = Test-ChwHasher
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $hashes = New-Object Collections.Generic.List[object]
    for ($i = 0; $i -lt $Files.Count; $i += 200) {
        $n = [Math]::Min(200, $Files.Count - $i)
        if ($fast) { $hashes.AddRange([object[]][Chw.Hasher]::Many([string[]]$Files[$i..($i + $n - 1)], [long[]]@($Entries[$i..($i + $n - 1)] | ForEach-Object { $_.Size }))) }
        else { for ($k = $i; $k -lt $i + $n; $k++) { $hashes.Add((Get-ChwHash $Files[$k] $Entries[$k].Size)) } }
        # a line every few seconds, so that nobody takes a slow disk for a program that hangs
        if (-not $Quiet -and $clock.Elapsed.TotalSeconds -ge 5) { Write-Host "    $($i + $n) / $($Files.Count)"; $clock.Restart() }
    }
    $again = @(for ($k = 0; $k -lt $hashes.Count; $k++) { if ($hashes[$k] -ceq '!') { $k } })
    if ($again.Count) {
        Start-Sleep -Milliseconds 2000
        foreach ($k in $again) { $hashes[$k] = Get-ChwHash $Files[$k] $Entries[$k].Size }
    }
    for ($k = 0; $k -lt $Files.Count; $k++) { $hashes[$k] -ceq $Entries[$k].Sha }
}

# ---------- the installed program ----------
# After a cut off update app.previous is the good copy (install.ps1, step 4) and app\ may be half: look there first.
# app\ stays as the second place, because VERSION can already be the new one then. Every file is proven by its hash.
function Test-ChwUpdateCutOff {
    $app = Join-Path $ChwInstallDir 'app'
    return (Test-Path -LiteralPath (Join-Path $ChwInstallDir 'app.previous')) -and ((Test-Path -LiteralPath (Join-Path $ChwInstallDir $ChwUpdateMark)) -or -not (Test-Path -LiteralPath $app))
}

# Places in the install dir where a payload file can be, the best one first
function Get-ChwInstalledPlaces([string]$Path, [bool]$CutOff) {
    if ($Path -like 'payload/app/*') { $dir = 'app'; $rest = $Path.Substring(12).Replace('/', '\') }
    elseif (Test-ChwFromInstalled $Path) { $dir = 'services'; $rest = "$($ChwServices[0]).exe" }       # WinSW: install.ps1 copies it once per service
    else { return }
    if ($CutOff) { "$ChwInstallDir\$dir.previous\$rest" }
    "$ChwInstallDir\$dir\$rest"
}

# ---------- plan: reads only ----------
# First line of the record: another package in the same folder must not take over a record that is not its own
function Get-ChwCopiesKey {
    $file = Join-Path $ChwRoot 'update.json'
    return "$(Get-ChwVersion $ChwRoot) $(Get-ChwHash $file (New-Object IO.FileInfo $file).Length)"
}

# Files that an earlier run copied into this package folder
function Get-ChwCopies {
    $own = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $file = Join-Path $ChwRoot $ChwCopiesName
    if (Test-Path -LiteralPath $file) {
        $lines = [IO.File]::ReadAllLines($file)
        if ($lines.Count -and $lines[0] -ceq (Get-ChwCopiesKey)) { $lines | Select-Object -Skip 1 | ForEach-Object { [void]$own.Add($_) } }
    }
    return , $own
}

# Checks every file of files.json by size and hash and says where the missing ones come from. Throws when one cannot be had.
#   Copy = what has to come from the installed program, Changes = files that differ from the installed ones, AppBytes = size of payload\app
function Get-ChwPackagePlan {
    $small = Test-ChwSmallPackage
    $list = Read-ChwFileList
    Write-Host '  ตรวจไฟล์ทุกไฟล์ในชุดนี้ อาจใช้เวลา 1-2 นาที (checking all files, this can take 1-2 minutes)'
    $own = New-Object 'Collections.Generic.HashSet[string]'; if ($small) { $own = Get-ChwCopies }
    $cutOff = Test-ChwUpdateCutOff
    $targets = @($list | ForEach-Object { Join-Path $ChwRoot $_.Path.Replace('/', '\') })
    $good = @(Test-ChwFiles $targets $list)

    # the installed files: as a source for what is missing, and to count what changes
    $placeFiles = New-Object Collections.Generic.List[string]; $placeEntries = New-Object Collections.Generic.List[object]
    if ($small) {
        for ($i = 0; $i -lt $list.Count; $i++) {
            if ($good[$i] -and $own.Contains($list[$i].Path)) { continue }
            foreach ($p in Get-ChwInstalledPlaces $list[$i].Path $cutOff) { $placeFiles.Add($p); $placeEntries.Add($list[$i]) }
        }
    }
    $placeGood = @(); if ($placeFiles.Count) { $placeGood = @(Test-ChwFiles $placeFiles $placeEntries) }
    $source = @{}       # path of the entry -> the first installed file that is right
    for ($i = 0; $i -lt $placeFiles.Count; $i++) { if ($placeGood[$i] -and -not $source.ContainsKey($placeEntries[$i].Path)) { $source[$placeEntries[$i].Path] = $placeFiles[$i] } }

    $copy = New-Object Collections.Generic.List[object]
    $broken = New-Object Collections.Generic.List[string]      # wrong in the package
    $unlike = New-Object Collections.Generic.List[string]      # not in the package, and wrong or missing in the installed program
    $changes = 0; $appBytes = [long]0; $copyBytes = [long]0
    for ($i = 0; $i -lt $list.Count; $i++) {
        $e = $list[$i]; $target = $targets[$i]
        if ($e.Path -like 'payload/app/*') { $appBytes += $e.Size }
        $mine = $own.Contains($e.Path)
        if ($good[$i]) {
            if ($small -and -not $mine -and (Test-ChwFromInstalled $e.Path) -and -not $source.ContainsKey($e.Path)) { $changes++ }
            continue
        }
        # wrong in the package: only a copy of an earlier run that was cut off may be made again
        if (-not $small -or -not (Test-ChwFromInstalled $e.Path) -or (-not $mine -and [IO.File]::Exists($target))) { $broken.Add($e.Path); continue }
        if (-not $source.ContainsKey($e.Path)) { $unlike.Add($e.Path); continue }
        if ($target.Length -ge 260 -or (Split-Path -Parent $target).Length -ge 248) { throw "ชื่อโฟลเดอร์ของชุดนี้ยาวเกินไป ยังไม่ได้เปลี่ยนอะไร ให้ย้ายโฟลเดอร์ชุดนี้ไปวางบน Desktop โดยตรง แล้วรันใหม่ (path too long): $ChwRoot" }
        $copy.Add([pscustomobject]@{ Entry = $e; Source = $source[$e.Path]; Target = $target })
        $copyBytes += $e.Size
    }
    if ($broken.Count) { throw "ไฟล์ในชุดนี้เสียหายหรือไม่ครบ $($broken.Count) ไฟล์ (damaged package):`n           $(Format-ChwNames $broken)`n         $(Get-ChwFixText)" }
    $known = New-Object 'Collections.Generic.HashSet[string]' ([string[]]$targets, [StringComparer]::OrdinalIgnoreCase)
    $extra = @([IO.Directory]::EnumerateFiles((Join-Path $ChwRoot 'payload'), '*', 'AllDirectories') | Where-Object { -not $known.Contains($_) })
    if ($extra.Count) { throw "มีไฟล์ที่ไม่ใช่ของชุดนี้ $($extra.Count) ไฟล์ (files that do not belong to this package):`n           $(Format-ChwNames $extra)`n         $(Get-ChwFixText)" }
    if ($unlike.Count) {
        throw "ไฟล์ของโปรแกรมที่ติดตั้งอยู่หาย หรือไม่ตรงกับรุ่น $($unlike.Count) ไฟล์ จึงใช้ชุดเล็กไม่ได้ หรือแตก ZIP ไม่ครบ (installed files are missing or different):`n           $(Format-ChwNames $unlike)" +
            "`n         ยังไม่ได้เปลี่ยนอะไร ให้ใช้ $(Get-ChwCmd 'UPDATE.cmd') แทน (nothing was changed: use UPDATE.cmd of the full package $(Get-ChwVersion $ChwRoot))"
    }
    Write-Ok "ไฟล์ถูกต้องครบ $($list.Count) ไฟล์"
    return [pscustomobject]@{ List = $list; Copy = $copy; CopyBytes = $copyBytes; Changes = $changes; AppBytes = $appBytes }
}

# ---------- the program after the copy: reads only (install.ps1) ----------
# Files in app\ that are not in files.json and belong there. The program makes none: LocalService cannot write in the install dir.
$ChwMadeFiles = @("api\$ChwSettingsName")      # written by install.ps1

# Checks a program folder against files.json: every file by size and hash, and nothing else in it.
# -Installed: app\ in use, so with the files of $ChwMadeFiles and the service programs. Returns Total, Good and Wrong (names).
function Test-ChwProgram($List, [string]$AppDir, [switch]$Installed) {
    $files = New-Object Collections.Generic.List[string]; $entries = New-Object Collections.Generic.List[object]
    foreach ($e in $List) {
        if ($e.Path -like 'payload/app/*') { $files.Add("$AppDir\$($e.Path.Substring(12).Replace('/', '\'))"); $entries.Add($e) }
        elseif ($Installed -and (Test-ChwFromInstalled $e.Path)) { foreach ($n in $ChwServices) { $files.Add("$ChwInstallDir\services\$n.exe"); $entries.Add($e) } }
    }
    $good = @(Test-ChwFiles $files $entries)
    $wrong = New-Object Collections.Generic.List[string]
    for ($i = 0; $i -lt $files.Count; $i++) {
        if ($good[$i]) { continue }
        $what = 'ไม่ถูกต้อง (wrong)'; if (-not [IO.File]::Exists($files[$i])) { $what = 'ไม่มี (missing)' }
        $wrong.Add("$what $($files[$i])")
    }
    $right = $files.Count - $wrong.Count
    $known = New-Object 'Collections.Generic.HashSet[string]' ([string[]]$files, [StringComparer]::OrdinalIgnoreCase)
    if ($Installed) { foreach ($m in $ChwMadeFiles) { [void]$known.Add("$AppDir\$m") } }
    foreach ($f in [IO.Directory]::EnumerateFiles($AppDir, '*', 'AllDirectories')) { if (-not $known.Contains($f)) { $wrong.Add("เกินมา (extra) $f") } }
    return [pscustomobject]@{ Total = $files.Count; Good = $right; Wrong = $wrong }
}

# The line that the person on site can photograph
function Get-ChwFilesLine($Check, [string]$Version) {
    return [string]::Format([Globalization.CultureInfo]::InvariantCulture, 'ตรวจไฟล์ที่ติดตั้ง: ครบและถูกต้อง {0:n0} จาก {1:n0} ไฟล์ (รุ่น {2}) - INSTALLED FILES OK {0}/{1}', $Check.Good, $Check.Total, $Version)
}

# ---------- copy and clean up: only inside the package folder ----------
function Copy-ChwFile([string]$From, [string]$To) {
    [IO.File]::Copy($From, $To, $true)
    [IO.File]::SetAttributes($To, [IO.FileAttributes]::Normal)
}

# On disk before the first copy: after a power failure it tells which files are ours and may be made again
function Write-ChwCopies([string[]]$Paths) {
    $bytes = (New-Object Text.UTF8Encoding $false).GetBytes((@(Get-ChwCopiesKey) + $Paths) -join "`r`n")
    $s = [IO.File]::Create((Join-Path $ChwRoot $ChwCopiesName))
    try { $s.Write($bytes, 0, $bytes.Length); $s.Flush($true) } finally { $s.Dispose() }
}

# Makes the small package complete. Every copy is checked before it gets its name in payload\.
function Copy-ChwInstalledFiles($Plan) {
    if (-not $Plan.Copy.Count) { return }
    $own = Get-ChwCopies
    foreach ($c in $Plan.Copy) { [void]$own.Add($c.Entry.Path) }
    Write-ChwCopies @($own)
    $dir = Join-Path $ChwRoot $ChwCopyTemp
    $clock = [Diagnostics.Stopwatch]::StartNew()
    try {
        if ([IO.Directory]::Exists($dir)) { [IO.Directory]::Delete($dir, $true) }       # of a run that was cut off
        [void][IO.Directory]::CreateDirectory($dir)
        for ($n = 0; $n -lt $Plan.Copy.Count; $n += $ChwCopyBatch) {
            $batch = @($Plan.Copy | Select-Object -Skip $n -First $ChwCopyBatch)
            $temps = @(for ($k = 0; $k -lt $batch.Count; $k++) { "$dir\$k.tmp" })
            for ($k = 0; $k -lt $batch.Count; $k++) { Invoke-ChwRetry { Copy-ChwFile $batch[$k].Source $temps[$k] } 3 }
            $good = @(Test-ChwFiles $temps @($batch | ForEach-Object { $_.Entry }) -Quiet)
            for ($k = 0; $k -lt $batch.Count; $k++) {
                $c = $batch[$k]; $temp = $temps[$k]
                # copy and check once more together before giving up
                if (-not $good[$k]) { Invoke-ChwRetry { Copy-ChwFile $c.Source $temp; if ((Get-ChwHash $temp $c.Entry.Size) -cne $c.Entry.Sha) { throw "ไฟล์ที่คัดลอกมาไม่ถูกต้อง: $($c.Entry.Path)" } } 3 }
                [void][IO.Directory]::CreateDirectory((Split-Path -Parent $c.Target))
                Invoke-ChwRetry { if ([IO.File]::Exists($c.Target)) { [IO.File]::Delete($c.Target) }; [IO.File]::Move($temp, $c.Target) }
            }
            if ($clock.Elapsed.TotalSeconds -ge 5) { Write-Host "    $($n + $batch.Count) / $($Plan.Copy.Count)"; $clock.Restart() }
        }
    } finally { try { [IO.Directory]::Delete($dir, $true) } catch { } }
}

# After a good update: the package folder gets small again. Only files of the list that are recorded as our copies.
function Remove-ChwCopies($Plan) {
    # whatever goes wrong here, the update is good and stays good
    try {
        $own = Get-ChwCopies
        if (-not $own.Count) { return }
        $payload = Join-Path $ChwRoot 'payload'
        $dirs = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
        foreach ($e in $Plan.List) {
            if (-not $own.Contains($e.Path)) { continue }
            $file = Join-Path $ChwRoot $e.Path.Replace('/', '\')
            if ([IO.File]::Exists($file)) { Invoke-ChwRetry { [IO.File]::Delete($file) } 3 }
            [void]$dirs.Add((Split-Path -Parent $file))
        }
        foreach ($d in $dirs) {
            while ($d.Length -gt $payload.Length -and (-not [IO.Directory]::Exists($d) -or -not [IO.Directory]::GetFileSystemEntries($d).Length)) {
                if ([IO.Directory]::Exists($d)) { [IO.Directory]::Delete($d) }
                $d = Split-Path -Parent $d
            }
        }
        [IO.File]::Delete((Join-Path $ChwRoot $ChwCopiesName))
    } catch { Write-Note "ลบไฟล์ชั่วคราวในโฟลเดอร์ชุดอัปเดตไม่หมด ไม่มีผลกับโปรแกรม ลบโฟลเดอร์ชุดอัปเดตเองได้: $ChwRoot" }
}
