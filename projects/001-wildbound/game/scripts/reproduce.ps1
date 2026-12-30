# Clean-room verification of a trusted, locally generated Wildbound delivery.
param([switch]$Offline)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (!(Test-Path -LiteralPath "$root/release/Wildbound-Complete.zip")) {throw 'First run npm run package'}
New-Item -ItemType Directory -Force -Path "$root/checks" | Out-Null
$archive = "Wildbound-Complete.zip"
$entries = Get-Content -LiteralPath "$root/release/SHA256SUMS.txt" -Encoding utf8 | Where-Object { $_.EndsWith("  $archive") }
if ($entries.Count -ne 1 -or (Get-FileHash -LiteralPath "$root/release/$archive").Hash -ne $entries.Substring(0,64)) {
    throw 'Review the checksum of the local build'
}
$proof = Join-Path $root ("checks/rebuild-"+[guid]::NewGuid().ToString('N').Substring(0,10))
Write-Output "Test directory $proof"
$checks = @($root,"$root/checks","$root/release")
foreach ($path in $checks) {
 if((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw "Linked folder"}
}
if(Test-Path -LiteralPath $proof){throw "Directory already exists"}
New-Item -ItemType Directory -Path $proof|Out-Null
python -m zipfile -e "$root/release/Wildbound-Complete.zip" "$proof/delivery"
if($LASTEXITCODE){throw "Complete extraction failed"}
python -m zipfile -e "$proof/delivery/Wildbound-Source.zip" "$proof/game"
if($LASTEXITCODE){throw "Source extraction failed"}
python -m zipfile -e "$proof/delivery/Wildbound-Windows-x64.zip" "$proof/program"
if($LASTEXITCODE){throw "PC extraction failed"}
$report = "$proof/windows-from-bundle.txt"
$app = Start-Process -FilePath "$proof/program/windows/Wildbound.exe" -ArgumentList '--self-test',('"' + $report + '"') -WindowStyle Hidden -PassThru
if(!$app.WaitForExit(100000)){throw "PC self test timed out"}
Get-Content -LiteralPath $report -Encoding utf8
if($app.ExitCode -ne 0){throw "Windows failed"}
Push-Location -LiteralPath "$proof/game"
try {
    $flags = @('--no-audit','--no-fund')
    if ($Offline) { $flags += '--offline' }
    npm.cmd ci @flags
    if($LASTEXITCODE){throw "npm ci failed"}
    npm.cmd test > "$proof/test.log"
    if($LASTEXITCODE){throw "Unit tests failed"}
    Get-Content -LiteralPath "$proof/test.log" -Tail 9
    npm.cmd run build
    if($LASTEXITCODE){throw "Build failed"}
    $hash = (Get-FileHash -LiteralPath ".\release\野渡.html").Hash
    if($hash -ne (Get-FileHash -LiteralPath "$proof\delivery\野渡.html").Hash){throw "Offline HTML differs"}
    Write-Output "PASS isolated re-build identical SHA-256 $hash"
    npm.cmd run mini
    if($LASTEXITCODE){throw "Mini re-build failed"}
    $platforms = @{ 'wechat'='WeChat'; 'douyin'='Douyin'; 'web'='Web' }
    foreach ($name in $platforms.Keys) {
        $platform = $platforms[$name]
        $base = if ($name -eq 'web') {"$proof/game/dist"} else {"$proof/game/release/$name"}
        $expected = "$proof/$name"
        python -m zipfile -e "$proof/delivery/Wildbound-$platform.zip" $expected
        if ($LASTEXITCODE) { throw "Could not extract $platform package" }
        $files = Get-ChildItem -LiteralPath $base -File -Recurse
        if ($files.Count -ne (Get-ChildItem -LiteralPath $expected -File -Recurse).Count) {throw "File count changed for $platform"}
        foreach ($item in $files) {
            $rel = [IO.Path]::GetRelativePath($base,$item.FullName)
            $saved = Join-Path $expected $rel
            if((Get-FileHash -LiteralPath $item.FullName).Hash -ne (Get-FileHash -LiteralPath $saved).Hash){throw "Difference in $platform / $rel"}
        }
        Write-Output "PASS $platform matches all $($files.Count) files"
    }
} finally {
    Pop-Location
}
Write-Output "Rebuild checks OK $proof"
