# Source from any loop (run from rs-sdk/): `. bots/shared/busy.sh`
# Wraps bun so a bot script (bun --env-file=bots/<bot>/bot.env ...) waits until no other
# script is driving that bot and its game client is logged in (without one, every run fails at once:
# after the December crash two loops each retried about 4,200 times). Git Bash ps can't see native bun.exe, so ask Windows instead.
bot_busy() {  # true while another bun (not the game client) runs with bots/<bot>/bot.env
  local n
  n=$(powershell.exe -NoProfile -Command "@(Get-CimInstance Win32_Process -Filter \"Name='bun.exe'\" | Where-Object { \$_.CommandLine -match '--env-file=\S*bots[/\x5C]$1[/\x5C]bot\.env' -and \$_.CommandLine -notmatch 'runner\.ts' }).Count" | tr -d '\r')
  [ "${n:-0}" != 0 ]
}
bot_online() {  # true while the bot's game client is in the game, according to the gateway
  local s
  s=$(curl -s -m 5 "http://localhost:7780/status/$1")
  [[ $s == *'"status": "active"'* && $s == *'"inGame": true'* ]]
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
    said=
    while ! bot_online "$b"; do
      [ -z "$said" ] && echo "waiting: $b has no game client in the game (server.ps1, then client.ps1 $b)" >&2 && said=1
      sleep 30
    done
  fi
  command bun "$@"
}
