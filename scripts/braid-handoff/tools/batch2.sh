#!/bin/sh
# Classifier over the 13 cases and its 20-battle sweep; save to .pto/runs/$1; totals via --sum.
cd /projects/sandbox/bound-by-glory
export BRAID_ROOT=${ROOT:-/projects/sandbox/bound-by-glory}
D=.pto/runs/$1; rm -rf $D; mkdir -p $D/c13 $D/sw
(
  for c in countryside-1 countryside-7 countryside-11 countryside-42 meeting-3 meeting-7 defense-7-5v5 village-7-3v3 strongpoint-7-3v3 trench-7-2v2 duel-7-1v1 open-cover-7-1v1 cutoff-7-1v2; do
    echo "node scripts/probes/braid-stuck-classify.js --case $c --json > $D/c13/$c.json 2>&1"
  done
  node scripts/probes/braid-stuck-classify.js --sweep-jobs | while read a b c d; do
    echo "node scripts/probes/braid-stuck-classify.js $a $b $c $d --json > $D/sw/$b-$d.json 2>&1"
  done
) | xargs -P 7 -I{} sh -c '{}'
echo "c13 $(node scripts/probes/braid-stuck-classify.js --sum $D/c13)"
echo "sw  $(node scripts/probes/braid-stuck-classify.js --sum $D/sw)"
