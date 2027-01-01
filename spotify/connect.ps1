#requires -Version 7.3
# Run with an existing Spicetify installation. Reuse the pairing on updates.
param([string]$Cli = 'spicetify.exe')
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$profileDir = Split-Path (& $Cli -c | Select-Object -Last 1)
$extensions = Join-Path $profileDir 'Extensions'
$config = Join-Path $env:APPDATA 'local.vitra.widgets'
New-Item -ItemType Directory -Force -Path $extensions,$config | Out-Null
$pairing = Join-Path $config 'spotify-queue.key'
if (!(Test-Path -LiteralPath $pairing)) {
    $keys = [guid]::NewGuid().ToString('N') + ':' + [guid]::NewGuid().ToString('N')
    Set-Content -LiteralPath $pairing -Value $keys -NoNewline -Encoding ascii
}
$keys = (Get-Content -Raw -LiteralPath $pairing).Trim()
if ($keys -cnotmatch '^[a-f0-9]{32}:[a-f0-9]{32}$') { throw 'Invalid VITRA pairing file' }
$scriptText = Get-Content -Raw -LiteralPath "$PSScriptRoot\vitra-queue.js"
Set-Content -LiteralPath "$extensions\vitra-queue.js" -Value $scriptText.Replace('VITRA_PAIRING_KEYS',$keys) -Encoding utf8NoBOM
& $Cli config extensions vitra-queue.js
& $Cli apply
