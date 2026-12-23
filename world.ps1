# Opens the live 3D view of your server (rs-world), following a bot if you name one.
# Needs server.ps1 running. The viewer starts in its own window the first time; close it to stop.
#   .\world.ps1 [botname]
param([string]$Bot)
$ErrorActionPreference = 'Stop'
$world = "$PSScriptRoot\rs-world"
if (-not (Test-Path $world)) { throw 'No rs-world folder. Get it: git clone https://github.com/MaxBittker/rs-world' }

if (-not (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) {
    Push-Location $world
    try {
        if (-not (Test-Path node_modules)) { npx --yes yarn@1.22.22 install --ignore-scripts; if ($LASTEXITCODE -ne 0) { throw 'Installing the viewer failed' } }
        bun scripts/sync-rs-sdk-cache.ts   # the map as the server packs it now
        if ($LASTEXITCODE -ne 0) { throw 'Cache sync failed' }
    } finally { Pop-Location }
    Start-Process powershell -WorkingDirectory $world -ArgumentList '-NoExit', '-Command', '$env:BROWSER = ''none''; npm start'
    Write-Host 'Starting the viewer (up to a couple of minutes the first time)...'
    for ($i = 0; $i -lt 60; $i++) {
        try { Invoke-WebRequest http://localhost:3000 -UseBasicParsing -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep 2 }
    }
    if ($i -eq 60) { throw 'The viewer did not start; see its window' }
}
$url = 'http://localhost:3000/'
if ($Bot) { $url += "?follow=$([uri]::EscapeDataString($Bot))" }
Start-Process $url
