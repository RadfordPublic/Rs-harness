# Runs your own game server: engine (http://localhost:8888) + gateway
# (ws://localhost:7780). The gateway opens in its own window; close both to stop.
# New bots point here by default:   .\setup.ps1 mybot
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot\rs-sdk\server"

# Browser client bundle (the engine serves webclient\out); rebuild when rs-sdk has moved.
$rev = git rev-parse HEAD
$stamp = 'webclient\out\.built-rev'
if (-not (Test-Path $stamp) -or (Get-Content $stamp) -ne $rev) {
    Push-Location webclient
    try { bun install; bun run build; if ($LASTEXITCODE -ne 0) { throw 'Client build failed' } } finally { Pop-Location }
    Set-Content $stamp $rev
}

# Game content: the engine only packs it when there is none, so rebuild it too when rs-sdk has moved.
# rs-sdk ships modified game content, so the upstream checksum check must be off.
$env:BUILD_VERIFY = 'false'
$stamp = 'engine\data\pack\.built-rev'
if (-not (Test-Path $stamp) -or (Get-Content $stamp) -ne $rev) {
    Push-Location engine
    try { bun install; bun run build; if ($LASTEXITCODE -ne 0) { throw 'Content build failed' } } finally { Pop-Location }
    Set-Content $stamp $rev
}

Start-Process powershell -WorkingDirectory "$PWD\gateway" -ArgumentList '-NoExit', '-Command', 'bun install; bun run gateway'

# NODE_TICKRATE (ms per tick, default 400) can be lowered for faster gameplay.
# Live positions and chat for the rs-world 3D viewer (world.ps1).
$env:WORLD_FEED = 'true'
Set-Location engine
bun run start
