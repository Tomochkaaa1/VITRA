#requires -Version 7.3
[CmdletBinding()]
param(
    [string]$ReleaseDir = "$PSScriptRoot\..\src-tauri\target\release",
    [string]$Compiler = 'ISCC.exe',
    [string]$Bootstrapper,
    [string]$OutputDir = "$PSScriptRoot\..\output"
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compilerPath = (Get-Command $Compiler -CommandType Application).Source
$root = Split-Path $PSScriptRoot
$version = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
$exe = Get-Item -LiteralPath "$ReleaseDir\vitra.exe"
# GNU copies the DLL next to the executable. MSVC leaves it in Cargo's build tree.
$dll = Get-Item -LiteralPath "$ReleaseDir\WebView2Loader.dll" -ErrorAction SilentlyContinue
if (!$dll) {
    $dll = Get-Item -Path "$ReleaseDir\build\webview2-com-sys-*\out\x64\WebView2Loader.dll",
        "$ReleaseDir\build\webview2-com-sys\*\out\x64\WebView2Loader.dll" -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
}
if (!$dll) { throw 'Missing x64 WebView2Loader.dll. Rebuild the Windows release.' }
if ($version -notmatch '^\d+\.\d+\.\d+$' -or $exe.VersionInfo.ProductVersion -ne $version) {
    throw "Rebuild VITRA first. Expected $version, got $($exe.VersionInfo.ProductVersion)."
}
foreach ($file in $exe, $dll) {
    $bytes = [IO.File]::ReadAllBytes($file.FullName)
    if ([BitConverter]::ToUInt16($bytes, [BitConverter]::ToInt32($bytes, 60) + 4) -ne 0x8664) {
        throw "Expected an x64 binary at $file."
    }
}

$out = (New-Item -ItemType Directory -Force -Path $OutputDir).FullName
$work = (New-Item -ItemType Directory -Path "$out\.build-$([guid]::NewGuid())").FullName
try {
    if (!$Bootstrapper) {
        $Bootstrapper = "$work\MicrosoftEdgeWebview2Setup.exe"
        Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $Bootstrapper
    }
    $Bootstrapper = (Resolve-Path -LiteralPath $Bootstrapper).Path
    foreach ($file in $Bootstrapper, $dll.FullName) {
        $signature = Get-AuthenticodeSignature -LiteralPath $file
        if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '^CN=Microsoft Corporation,') {
            throw "Expected a valid Microsoft signature on $file."
        }
    }

    $payload = "$work\VITRA-$version-win64"
    New-Item -ItemType Directory -Path "$payload\licenses" | Out-Null
    Copy-Item -LiteralPath $exe.FullName -Destination "$payload\VITRA.exe"
    Copy-Item -LiteralPath $dll.FullName, "$root\README.md" -Destination $payload
    foreach ($license in 'Liquid-Glass-MIT.txt', 'OFL.txt', 'Manrope-OFL.txt', 'Rubik-OFL.txt') {
        Copy-Item -LiteralPath "$root\public\$license" -Destination "$payload\licenses"
    }

    & $compilerPath /Qp "/DVersion=$version" "/DPayload=$payload" "/DBootstrapper=$Bootstrapper" "/O$work" "$PSScriptRoot\VITRA.iss"
    $setup = 'VITRA-Setup-x64.exe'
    $zip = "VITRA-$version-win64.zip"
    [IO.Compression.ZipFile]::CreateFromDirectory($payload, "$work\$zip")
    $checksums = foreach ($name in $setup, $zip) {
        $hash = (Get-FileHash -LiteralPath "$work\$name" -Algorithm SHA256).Hash
        "$($hash.ToLowerInvariant())  $name"
    }
    Set-Content -LiteralPath "$work\SHA256SUMS.txt" -Value $checksums -Encoding ascii
    foreach ($name in $setup, $zip, 'SHA256SUMS.txt') {
        Copy-Item -LiteralPath "$work\$name" -Destination "$out\$name" -Force
    }
    $checksums
} finally {
    if ((Split-Path $work) -eq $out -and (Split-Path $work -Leaf) -like '.build-*') {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
