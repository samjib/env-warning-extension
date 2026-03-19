$ErrorActionPreference = "Stop"

$manifest = Get-Content manifest.json -Raw | ConvertFrom-Json
$version = $manifest.version
if (-not (Test-Path dist)) { New-Item -ItemType Directory -Path dist | Out-Null }

$out = "dist/env-warning-$version.zip"

if (Test-Path $out) { Remove-Item $out }

$files = @("manifest.json", "content.js", "popup.html", "popup.js")
Compress-Archive -Path $files -DestinationPath $out

Write-Host "Built $out"
