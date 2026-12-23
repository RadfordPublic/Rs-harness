# Your bots' page: sam's hunt for the whip, a replay of its real trips, the bots' market, and what everyone achieved since you last looked.
# Reads the server saves only, so it is safe while bots are playing, and works with the server off.
#   .\highlights.ps1
$ErrorActionPreference = 'Stop'
bun "$PSScriptRoot\tools\highlights\index.ts"
if ($LASTEXITCODE -ne 0) { throw 'Could not build the page' }
Start-Process "$PSScriptRoot\highlights\reel.html"
