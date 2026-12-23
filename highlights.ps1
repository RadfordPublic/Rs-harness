# Your bots' highlight reel: what they really achieved since you last looked, each told by its own channel.
# Reads the server saves only, so it is safe while bots are playing, and works with the server off.
#   .\highlights.ps1
$ErrorActionPreference = 'Stop'
bun "$PSScriptRoot\tools\highlights\index.ts"
if ($LASTEXITCODE -ne 0) { throw 'Could not build the reel' }
Start-Process "$PSScriptRoot\highlights\reel.html"
