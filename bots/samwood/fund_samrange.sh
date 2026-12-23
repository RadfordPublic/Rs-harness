#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# samrange died and lost its arrows and coins: samwood pauses its alch loop, carries GIVE gp from Seers'
# to Edgeville, trades it to samrange, walks back, and both loops restart. Run from rs-sdk/.
GIVE=${GIVE:-30000}
kill "$(cat bots/samwood/loop.pid)" 2>/dev/null
powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='bun.exe'\" | ? { \$_.CommandLine -match 'samwood/seers\.ts' } | % { Stop-Process -Id \$_.ProcessId -Force }"
FROM=samwood EQUIP="Oak shortbow" bun --env-file=bots/samrange/bot.env bots/samrange/get_gift.ts > bots/samrange/get_gift.log 2>&1 &
STEP=give GIVE=$GIVE TO=samrange bun --env-file=bots/samwood/bot.env bots/samwood/give.ts 2>&1 | grep -vE '^\[|^Pathfinding' | grep -E "trade|gp|Error"
wait
tail -3 bots/samrange/get_gift.log
STEP=back bun --env-file=bots/samwood/bot.env bots/samwood/give.ts 2>&1 | grep -E "^walk|Error"
nohup bash bots/samwood/run_loop.sh > /dev/null 2>&1 &
nohup bash bots/samrange/druid_loop.sh >> bots/samrange/druid_loop.log 2>&1 &
echo restarted
