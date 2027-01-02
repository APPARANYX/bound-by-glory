#!/bin/bash
# One stuck-audit run of one replica arm.
#   replica-job.sh ROOT OUTDIR NK CASE [SEED]
# NK is _ for the unperturbed run, otherwise 0, 7, 13, 21 or 29. Writes OUTDIR/nk<NK|U>/<CASE>[-s<SEED>].json.
# Feed it with `while read` or `xargs -L1` (never a line that ends in a blank: xargs joins it to the next).
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$1; outdir=$2; nk=$3; [ "$nk" = _ ] && nk=; c=$4; seed=$5
out=$outdir/nk${nk:-U}; mkdir -p "$out"
NK=$nk SEED=$seed BRAID_ROOT=$root node "$here/nudge.js" "$root/scripts/probes/braid-stuck-audit.js" \
  --case "$c" --seconds 600 --json --report-only > "$out/$c${seed:+-s$seed}.json" 2> "$out/$c${seed:+-s$seed}.err"
