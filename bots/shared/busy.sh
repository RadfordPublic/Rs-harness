# Source from any loop (run from rs-sdk/): `. bots/shared/busy.sh`
# Wraps bun so a bot script (bun --env-file=bots/<bot>/bot.env ...) waits until no other
# script is driving that bot. Git Bash ps can't see native bun.exe, so ask Windows instead.
bot_busy() {  # true while another bun (not the game client) runs with bots/<bot>/bot.env
  local n
  n=$(powershell.exe -NoProfile -Command "@(Get-CimInstance Win32_Process -Filter \"Name='bun.exe'\" | Where-Object { \$_.CommandLine -match '--env-file=\S*bots[/\x5C]$1[/\x5C]bot\.env' -and \$_.CommandLine -notmatch 'runner\.ts' }).Count" | tr -d '\r')
  [ "${n:-0}" != 0 ]
}
bun() {
  local a b
  for a in "$@"; do
    case $a in --env-file=*bots/*/bot.env) b=${a%/bot.env}; b=${b##*/} ;; esac
  done
  if [ -n "$b" ]; then
    local said=
    while bot_busy "$b"; do
      [ -z "$said" ] && echo "waiting: $b is busy with another script" >&2 && said=1
      sleep 30
    done
  fi
  command bun "$@"
}
