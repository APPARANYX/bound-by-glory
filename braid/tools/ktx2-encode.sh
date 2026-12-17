#!/bin/sh
# KTX2 copies of baked sprite sheets for the ?webgl=1 renderer (braid/gl-layer.js).
# Needs basisu (https://github.com/BinomialLLC/basis_universal, built from source) and python3 with Pillow.
# ETC1S (q 192) with mipmaps: the men are small on screen, ETC1S is smaller than the WebP and close in
# quality; the GPU gets ASTC 4x4 on iPhone (8 bits per pixel, a quarter of RGBA).
# Usage: braid/tools/ktx2-encode.sh braid/sprites/rifleman [more role folders]
set -e
BASISU=${BASISU:-basisu}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
for dir in "$@"; do
  find "$dir" -name '*.webp' | while read -r f; do
    out="${f%.webp}.ktx2"
    [ "$out" -nt "$f" ] && continue
    png="$TMP/$(echo "$f" | tr '/' '_').png"
    python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2])" "$f" "$png"
    "$BASISU" -ktx2 -q 192 -mipmap -output_file "$out" "$png" > /dev/null
    rm -f "$png"
  done
done
