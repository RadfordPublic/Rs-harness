# Launches Claude Code inside rs-sdk\ (where its CLAUDE.md and the rs-agent
# MCP server live), then saves your bots back into this repo on exit.
#   .\play.ps1                                 interactive session
#   .\play.ps1 "train woodcutting on mybot"    start with a prompt
#   .\play.ps1 -Local ["prompt"]               use OpenCode and a model on your PC (LOCAL-MODELS.md)
Set-Location $PSScriptRoot
$local = $args.Count -gt 0 -and $args[0] -eq '-Local'
if ($local -and -not (Get-Command opencode -ErrorAction SilentlyContinue)) { throw 'OpenCode not found. See LOCAL-MODELS.md, step 2' }
bun tools/bots-sync.ts restore | Out-Null
Push-Location rs-sdk
try {
    if ($local) {
        # rs-sdk's AGENTS.md is a symlink, which Windows checks out as a file holding only "CLAUDE.md". opencode.json reads this.
        $env:RS_GUIDE = 'CLAUDE.md'
        $prompt = "$($args | Select-Object -Skip 1)"
        if ($prompt) { opencode --standalone --prompt $prompt } else { opencode --standalone }
    } else { claude @args }
} finally { Pop-Location; $env:RS_GUIDE = $null }
bun tools/bots-sync.ts save
