#requires -Version 7.3
param(
    [Parameter(Mandatory)][string]$Bootstrapper,
    [string]$Compiler = 'ISCC.exe',
    [string]$OutputDir = "$PSScriptRoot\..\output"
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compilerPath = (Get-Command $Compiler -CommandType Application).Source
$version = (Get-Content "$PSScriptRoot\..\package.json" -Raw | ConvertFrom-Json).version
$out = (Resolve-Path -LiteralPath $OutputDir).Path
$id = "VitraInstallerTest-$([guid]::NewGuid())"
$work = (New-Item -ItemType Directory -Path "$out\$id").FullName
$payload = "$work\payload"
$dir = "$work\Проверка установки"
$exe = "$dir\VITRA.exe"
$setup = "$work\VITRA-Setup-x64.exe"
$uninstaller = "$dir\unins000.exe"
$registration = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$($id)_is1"
$startup = "HKCU:\Software\$id"
$desktop = "$payload\TestDesktop.lnk"
$shell = New-Object -ComObject WScript.Shell
$passed = $false

function Invoke-InstallerTest([string]$Program, [string]$LogName, [string]$Extra = '') {
    $log = "$work\$LogName.log"
    $argsLine = "/SP- /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /LOG=""$log"" $Extra"
    $proc = Start-Process -FilePath $Program -ArgumentList $argsLine -WindowStyle Hidden -Wait -PassThru
    if ($proc.ExitCode -ne 0) { throw "Exit $($proc.ExitCode). See $log" }
}

# Deliberately never exercise the download on the host running the test.
$runtime = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
if (!(Get-ItemPropertyValue -Path "HKLM:\Software\WOW6432Node\$runtime","HKCU:\Software\$runtime" -Name pv -ErrorAction SilentlyContinue |
        Where-Object { [version]$_ -gt [version]'0.0.0.0' })) { throw 'WebView2 required for smoke tests.' }
try {
    foreach ($line in Get-Content "$out\SHA256SUMS.txt") {
        $hash, $name = $line -split '  '
        if ($hash -ne (Get-FileHash -LiteralPath "$out\$name").Hash) { throw "Invalid checksum for $name" }
    }
    [IO.Compression.ZipFile]::ExtractToDirectory("$out\VITRA-$version-win64.zip", $payload)
    $boot = (Resolve-Path -LiteralPath $Bootstrapper).Path
    & $compilerPath /Qp "/DTestId=$id" "/DVersion=$version" "/DPayload=$payload" "/DBootstrapper=$boot" "/O$work" "$PSScriptRoot\..\installer\VITRA.iss"
    Invoke-InstallerTest $setup 'fresh' "/DIR=""$dir"""
    if ((Get-ItemPropertyValue $registration DisplayVersion) -ne $version) { throw 'Registration failed' }
    foreach ($file in 'VITRA.exe', 'WebView2Loader.dll', 'licenses\Rubik-OFL.txt') {
        if ((Get-FileHash "$dir\$file").Hash -ne (Get-FileHash "$payload\$file").Hash) { throw "Mismatch for $file" }
    }
    if ((Test-Path $startup) -or (Test-Path $desktop)) { throw 'Unexpected opt-in on first install' }
    $player = $shell.CreateShortcut("$dir\TestMenu\VITRA Плеер.lnk")
    if ($player.TargetPath -ne $exe -or $player.Arguments -ne '--player') { throw 'Invalid player shortcut' }

    Set-Content -LiteralPath "$dir\keep.txt" -Value 'preserve'
    $link = $shell.CreateShortcut($desktop)
    $link.TargetPath = $exe
    $link.Save()
    New-Item $startup | Out-Null
    $portable = '"C:\Portable\VITRA.exe" --tray'
    Set-ItemProperty $startup VITRA $portable
    Invoke-InstallerTest $setup 'upgrade'
    if ((Get-ItemPropertyValue $startup VITRA) -ne """$exe"" --tray") { throw 'Startup migration failed' }
    if (!(Select-String -LiteralPath "$work\upgrade.log" -SimpleMatch 'TestDesktop.lnk' -Quiet)) { throw 'Desktop shortcut missing on upgrade' }
    Remove-ItemProperty $startup VITRA
    Invoke-InstallerTest $setup 'disabled'
    if ((Get-ItemProperty $startup).VITRA) { throw 'Startup re-enabled after opt-out' }
    Set-ItemProperty $startup VITRA """$exe"" --tray"
    Invoke-InstallerTest $uninstaller 'remove'
    if ((Test-Path $registration) -or (Test-Path $desktop) -or (Test-Path $exe) -or
        (Get-ItemProperty $startup).VITRA -or (Get-Content "$dir\keep.txt") -ne 'preserve') {
        throw 'Incomplete or destructive removal'
    }

    Invoke-InstallerTest $setup 'reinstall' "/DIR=""$dir"""
    Set-ItemProperty $startup VITRA $portable
    Invoke-InstallerTest $uninstaller 'remove-again'
    if ((Get-ItemPropertyValue $startup VITRA) -ne $portable) { throw 'Removed another copy from startup' }
    $passed = $true
    'PASS installer, upgrade, shortcuts, autostart, uninstall, reinstall and checksums'
} finally {
    if (Test-Path -LiteralPath $uninstaller) { Invoke-InstallerTest $uninstaller 'cleanup' }
    if (Test-Path -LiteralPath $startup) { Remove-Item -LiteralPath $startup }
    if ($passed -and (Split-Path $work) -eq $out -and (Split-Path $work -Leaf) -eq $id) {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
