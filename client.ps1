# Headless game client for one bot. Standalone scripts (bun bots/<name>/x.ts)
# need this running; MCP execute_code opens a browser client by itself.
#   .\client.ps1 <botname>
param([Parameter(Mandatory)][string]$Bot)
Set-Location "$PSScriptRoot\rs-sdk\server\webclient"
if (-not $env:HOME) { $env:HOME = $env:USERPROFILE }  # the client caches game data under HOME
bun src/lite/runner.ts $Bot
