param([switch]$Test)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $root
$sdk = Join-Path $root 'tools/webview/sdk'
$target = Join-Path $root 'release/windows'
$csc = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (!(Test-Path -LiteralPath "$root/dist/index.html")) {throw 'First run npm run build'}
New-Item -ItemType Directory -Force -Path $target,"$root/tools/webview","$root/checks" | Out-Null
if (!(Test-Path -LiteralPath "$sdk/lib/net462/Microsoft.Web.WebView2.Core.dll")){
  $zip = "$root/tools/webview/sdk.zip"
  Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3405.78/microsoft.web.webview2.1.0.3405.78.nupkg' -OutFile $zip
  if((Get-FileHash -LiteralPath $zip).Hash -ne 'D035807B2AABA871E8C014759626F566E96934E6CE6F0587056EE81D5228C373'){throw 'WebView2 package mismatch'}
  Expand-Archive -LiteralPath $zip -DestinationPath $sdk
}
$deps = @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll')
foreach($name in $deps){Copy-Item -LiteralPath "$sdk/lib/net462/$name" -Destination "$target/$name" -Force}
Copy-Item -LiteralPath "$sdk/runtimes/win-x64/native/WebView2Loader.dll" -Destination $target -Force
Copy-Item -LiteralPath "$sdk/LICENSE.txt" -Destination "$target/WebView2-LICENSE.txt" -Force
New-Item -ItemType Directory -Force -Path "$target/content" | Out-Null
# Preserve previously generated, hashed Vite bundles outside the distributable.
$assets = [IO.Path]::GetFullPath((Join-Path $target 'content/assets'))
$history = [IO.Path]::GetFullPath((Join-Path $root 'checks/windows-builds'))
foreach($path in @($root,"$root/release",$target,"$target/content",$assets,"$root/checks",$history)){
  if ((Test-Path -LiteralPath $path) -and ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Unexpected linked build path'}
}
if ((Test-Path -LiteralPath $assets) -and $assets.StartsWith("$root\release\windows\content\") -and $history.StartsWith("$root\checks\")) {
  New-Item -ItemType Directory -Force -Path $history | Out-Null
  foreach($old in (Get-ChildItem -LiteralPath $assets -File)){
    if ($old.Name -notmatch '^index-[A-Za-z0-9_-]+\.(css|js)$' -or (Test-Path -LiteralPath "$root/dist/assets/$($old.Name)")) {continue}
    if ($old.DirectoryName -ne $assets -or ($old.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Unexpected build asset'}
    $backup = Join-Path $history $old.Name
    if (Test-Path -LiteralPath $backup){$backup=Join-Path $history ("$([Guid]::NewGuid())-" + $old.Name)}
    Move-Item -LiteralPath $old.FullName -Destination $backup
  }
}
Get-ChildItem -LiteralPath "$root/dist" | ForEach-Object {Copy-Item -LiteralPath $_.FullName -Destination "$target/content" -Recurse -Force}
$nativeSdk=Join-Path $root 'platforms\windows'
& $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$target\Wildbound.exe" "/win32manifest:$nativeSdk\app.manifest" "/win32icon:$nativeSdk\wildbound.ico" "/reference:System.dll,System.Drawing.dll,System.Windows.Forms.dll,$target\$($deps[0]),$target\$($deps[1])" "$nativeSdk\App.cs"
if($LASTEXITCODE -ne 0){throw 'C# build failed'}
if($Test){
  $proc=Start-Process -FilePath "$target/Wildbound.exe" -ArgumentList '--self-test',('"'+$root+'/checks/windows.txt"') -WindowStyle Hidden -PassThru
  if (!$proc.WaitForExit(100000)){throw 'Self-test timed out'}
  Get-Content "$root/checks/windows.txt"
  if($proc.ExitCode -ne 0){throw 'Self-test failed'}
}
Compress-Archive -LiteralPath $target -DestinationPath "$root/release/Wildbound-Windows-x64.zip" -Force
