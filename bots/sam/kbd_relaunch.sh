#!/bin/bash
# Lets the running kbd_loop.sh finish its trip (STOP_KBD), adds the prayer potion buy, then relaunches it.
cd "$(dirname "$0")/../.." || exit 1
touch bots/sam/STOP_KBD
while ps -ef | grep -v grep | grep -q "bots/sam/kbd_loop.sh"; do sleep 30; done
python - <<'PY'
p='bots/sam/kbd_loop.sh'; s=open(p).read()
s=s.replace(r'^antipoison\(\d\)\$:2"', r'^antipoison\(\d\)\$:2,^prayer potion\(\d\)\$:4"')
open(p,'w').write(s)
PY
grep -n "prayer potion" bots/sam/kbd_loop.sh
rm -f bots/sam/STOP_KBD
exec bash bots/sam/kbd_loop.sh >> bots/sam/kbd_loop.log 2>&1
