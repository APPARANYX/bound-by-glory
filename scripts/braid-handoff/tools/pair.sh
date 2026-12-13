#!/bin/sh
# Paired stuck audit: the 13 battles, 600 s, the unchanged audit, on the baseline worktree and on head.
# Usage: pair.sh <basewt> <name>; results in .pto/pair/<name>/{base,fix}
H=/projects/sandbox/bound-by-glory
B=$(cd "$H/$1" && pwd)
D=$H/.pto/pair/$2
rm -rf "$D"; mkdir -p "$D/base" "$D/fix"
(
  for c in countryside-1 countryside-7 countryside-11 countryside-42 meeting-3 meeting-7 defense-7-5v5 village-7-3v3 strongpoint-7-3v3 trench-7-2v2 duel-7-1v1 open-cover-7-1v1 cutoff-7-1v2; do
    echo "cd $B && node scripts/probes/braid-stuck-audit.js --case $c --json --report-only --seconds 600 > $D/base/$c.json 2>&1"
    echo "cd $H && node scripts/probes/braid-stuck-audit.js --case $c --json --report-only --seconds 600 > $D/fix/$c.json 2>&1"
  done
) | xargs -P 8 -I{} sh -c '{}'
echo done
