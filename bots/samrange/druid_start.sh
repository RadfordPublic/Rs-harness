#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One-off: samwood funds samrange (GIVE gp), samrange buys steel arrows at Lowe's, banks at Falador,
# then a 10-minute druid test. Run from rs-sdk/.
GIVE=${GIVE:-30000}
kill "$(cat bots/samwood/loop.pid)" 2>/dev/null
powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='bun.exe'\" | ? { \$_.CommandLine -match 'samwood/seers\.ts' } | % { Stop-Process -Id \$_.ProcessId -Force }"
FROM=samwood EQUIP="Oak shortbow" bun --env-file=bots/samrange/bot.env bots/samrange/get_gift.ts > bots/samrange/get_gift.log 2>&1 &
STEP=give GIVE=$GIVE TO=samrange bun --env-file=bots/samwood/bot.env bots/samwood/give.ts 2>&1 | grep -vE '^\[|^Pathfinding' | grep -E "trade|gp|Error"
wait
tail -3 bots/samrange/get_gift.log
(STEP=back bun --env-file=bots/samwood/bot.env bots/samwood/give.ts > /dev/null 2>&1; nohup bash bots/samwood/run_loop.sh > /dev/null 2>&1 &) &
echo "=== shop $(date)"
STEP=shop bun --env-file=bots/samrange/bot.env bots/samrange/druids.ts 2>&1 | grep -vE '^\[|^Pathfinding' | grep -E "arrows|bow|banked|Error|walk lowe|walk falador"
echo "=== test $(date)"
MINUTES=10 bun --env-file=bots/samrange/bot.env bots/samrange/druids.ts 2>&1 | grep -vE '^\[|^Pathfinding' | grep -vE "^walk druids: ok"
wait
echo "=== end $(date)"
