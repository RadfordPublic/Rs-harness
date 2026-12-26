#!/usr/bin/env bash
. bots/shared/busy.sh  # every bun on a bot waits until that bot is free
# One Kalphite Queen trip (bots/shared/kq.ts), all bots at once. Run from rs-sdk/, with the bots' own loops stopped:
#   KILLS=1 TEAM=sam,samherb,samrange bash bots/shared/kq.sh        logs: bots/<bot>/kq.log
#   DRILL=hall or DRILL=chamber: no fight, only the way in, the teleport out and LOOTER's pick-up
export TEAM=${TEAM:-sam,samherb,samrange} KILLS=${KILLS:-1}
export LOOTER=${LOOTER-test1} DRILL=${DRILL:-}
bots="${TEAM//,/ }"; [[ ,$TEAM, == *,$LOOTER,* ]] || bots+=" $LOOTER"
[ -e bots/shared/STOP_KQ ] && { echo "not going: STOP_KQ"; exit 1; }
# A bot that joins an hour late is no use to the others, so check before anyone sets off.
for b in $bots; do
    bot_busy "$b" && { echo "not going: $b is busy with another script"; exit 1; }
    bot_online "$b" || { echo "not going: $b has no game client in the game"; exit 1; }
done
rm -f bots/shared/kq_*_progress.json   # last trip's heartbeats; the record in kq_progress.json doesn't match
trip() {
    bun --env-file=bots/$1/bot.env bots/shared/kq.ts > bots/$1/kq.log 2>&1
    # flee.ts doesn't know the hive, so kq.ts gets its own bots out.
    grep -qE '^(done|not going):' bots/$1/kq.log || STEP=escape bun --env-file=bots/$1/bot.env bots/shared/kq.ts >> bots/$1/kq.log 2>&1
}
for b in $bots; do trip "$b" & done
wait
# Counted here because any one bot may have left just before she died: the most kills one bot saw.
seen=$(for b in $bots; do grep -oE '^KILL [0-9]+' bots/$b/kq.log; done | grep -oE '[0-9]+' | sort -n | tail -1)
SEEN=${seen:-0} bun -e 'import { loadProgress, saveProgress } from "./bots/shared/progress"; const f = "bots/shared/kq_progress.json", p = loadProgress(f, { kills: 0, deaths: {}, loot: {} }); p.kills += Number(process.env.SEEN); if (+process.env.SEEN!) saveProgress(f, p);'
for b in $bots; do echo "== $b"; grep -E '^(packed|warning|not going|met|form|KILL|loot|leaving|teleport|drill|.* fell at|escape|home|done)|Error' bots/$b/kq.log | tail -20; done
