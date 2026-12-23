#!/bin/bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One-off: samwood fletches a magic shortbow, sam crafts black d'hide (vambraces, chaps, body), both trade them
# to samrange at Edgeville. Every loop it stops gets restarted, even on failure. Run from rs-sdk/.
cd "$(dirname "$0")/../.." || exit 1
L=bots/samrange/gear_dhide2.log
log() { echo "$(date +%T) $*" | tee -a $L; }
run() { local bot=$1; shift; ( export "${@:1:$#-1}"; bun --env-file=bots/$bot/bot.env "${@: -1}" ) >> $L 2>&1; }
killbun() { powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='bun.exe'\" | ? { \$_.CommandLine -match '$1' } | % { Stop-Process -Id \$_.ProcessId -Force }"; }
WOOD=0 RANGE=0 SAM=0
cleanup() {
  ((WOOD)) && { log "restart samwood loop"; nohup bash bots/samwood/run_loop.sh >/dev/null 2>&1 & }
  ((RANGE)) && { log "restart samrange druids"; nohup bash bots/samrange/druid_loop.sh >> bots/samrange/druid_loop.log 2>&1 & }
  ((SAM)) && { log "restart sam black dragons"; nohup bash bots/sam/black_loop.sh >> bots/sam/black_loop.log 2>&1 & }
}
trap cleanup EXIT
fail() { log "FAILED: $*"; grep -vE '^\[|^Pathfinding' $L | tail -8; exit 1; }

stops=$(( $(grep -c "STOP file" bots/sam/black_loop.log) )); [ -e bots/sam/STOP ] || stops=$((stops-1))

log "sam: waiting for the dragon trip to end"
until [ "$(grep -c "STOP file" bots/sam/black_loop.log)" -gt "$stops" ]; do
  tail -3 bots/sam/black_loop.log | grep -qE "round failed|dragons failed|dead" && fail "sam's dragon loop"; sleep 30; done
SAM=1
run sam MAKE=vambraces,chaps,body bots/sam/black_dhide.ts; grep -q "^done:.*vambraces" $L || fail "d'hide crafting"
log "samrange: stop druids"
kill "$(cat bots/samrange/druid_loop.pid)" 2>/dev/null; killbun 'samrange/druids'; RANGE=1
run samrange X=1 bots/shared/flee.ts
log "d'hide hand-off"
run sam STEP=give TO=samrange ITEMS="Dragon vambraces:1,Dragonhide chaps:1" bots/sam/spare_shields.ts & g=$!
run samrange FROM=sam EQUIP="Dragon vambraces,Dragonhide chaps" bots/samrange/get_gift.ts; wait $g
grep -q "received.*Dragon vambraces" $L || fail "d'hide trade"
log "all done"; grep -iE "^(trade|equip|made)" $L | tail -6
