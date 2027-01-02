#!/bin/bash
# One battle of the transition census: the stuck audit with no cap on recorded failures, run once with the
# transition log attached and once without, and the two audit results compared (they must be identical).
#   census-job.sh ROOT OUTDIR CASE [SEED]
# Writes OUTDIR/<CASE>[-s<SEED>].jsonl (log) and .audit.json, and prints "<key> same" or "<key> DIFF".
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$1; outdir=$2; c=$3; seed=$4; k=$c${seed:+-s$seed}
mkdir -p "$outdir"
nocap=$outdir/.audit-nocap.js
[ -f "$nocap" ] || sed 's/MAX_FAILURES = 12;/MAX_FAILURES = 1e9;/' "$root/scripts/probes/braid-stuck-audit.js" > "$nocap"
TR_OUT=$outdir/$k.jsonl SEED=$seed BRAID_ROOT=$root node "$here/nudge.js" "$here/transition-log.js" "$nocap" \
  --case "$c" --seconds 600 --json --report-only > "$outdir/$k.audit.json" 2> "$outdir/$k.err"
SEED=$seed BRAID_ROOT=$root node "$here/nudge.js" "$nocap" \
  --case "$c" --seconds 600 --json --report-only > "$outdir/$k.plain.json" 2>> "$outdir/$k.err"
if cmp -s "$outdir/$k.audit.json" "$outdir/$k.plain.json"; then echo "$k same"; else echo "$k DIFF"; fi
