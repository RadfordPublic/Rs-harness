# usage: run.sh < code  — sends code to daemon and waits for DONE
cd "$(dirname "$0")"
n=$(grep -c '^DONE' daemon.log)
cat > cmd.tmp && mv cmd.tmp cmd.ts
for i in $(seq 1 ${1:-170}); do [ "$(grep -c '^DONE' daemon.log)" -gt "$n" ] && break; sleep 1; done
awk -v n="$n" '/^DONE/{c++; next} c>=n' daemon.log | tail -${2:-40}
