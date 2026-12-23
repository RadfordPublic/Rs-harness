# Lets the bots talk, bicker and set their own prices while their scripts keep playing. Ctrl+C stops it.
# Uses your Claude plan: at most 20 short Haiku calls an hour ($env:HOURLY changes that).
#   .\social.ps1
bun "$PSScriptRoot\tools\social.ts"
