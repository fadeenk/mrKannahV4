#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
BASE=${1:-http://localhost:3120}
SHOTS=design/office/next/review/browser
FFMPEG=${FFMPEG:-ffmpeg}
SHOOT=${SHOOT:-design/office/next/shoot.mjs}

shoot() { node "$SHOOT" --base "$BASE" --backend webgpu --mode night,day --query tier=desktop --wait 2500 "$@" < /dev/null; }
shoot --size 1920x1080 --at still-wide:3.3,1.5,-1.6,1.9,-0.16 &
shoot --size 1080x1620 --at still-tall:2.75,1.2,-2.2,1.98,-0.12 &
wait

for mode in night day; do
  for shape in wide tall; do
    crop=null
    [ "$shape" = tall ] && crop=crop=1080:1120:0:500
    "$FFMPEG" -v error -y -i "$SHOTS/webgpu_${mode}_still-$shape.png" -vf "$crop" \
      -c:v libwebp -quality 86 -compression_level 6 -preset picture "static/office/still-$mode-$shape.webp" < /dev/null
    wc -c "static/office/still-$mode-$shape.webp"
  done
done
