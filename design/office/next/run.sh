#!/usr/bin/env bash
# Rebuild static/models/world/ for /office-next: drone, then the closed room on top of the v2 scene scripts.
# Run from the repo root in git-bash, after the v2 assets are in design/office/v2/assets (bake/run.sh lists them).
#   BLENDER       path to blender.exe (default: Blender 5.3 in Program Files)
#   BAKE_SAMPLES  Cycles samples per lightmap (default 256; the maps are denoised)
# Step names can be passed to run a subset, e.g. `run.sh export`. prepare lays out the lightmaps anew on each
# run, so bake again after it.
set -euo pipefail

B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
NEXT=design/office/next
WORK="$NEXT/work"
STEPS="${*:-drone build prepare bake encode probes export}"

# Without --python-exit-code Blender exits 0 when a script raises, and the next step runs on stale files.
run() { "$B" -b "$1" --python-exit-code 1 --python "$NEXT/world.py" -- "${@:2}"; }

for step in $STEPS; do
  echo "== $step"
  case "$step" in
    drone)   "$B" -b --factory-startup --python-exit-code 1 --python "$NEXT/drone.py" ;;
    build)   run --factory-startup build ;;
    prepare) run "$WORK/built.blend" prepare ;;
    bake)    run "$WORK/prepared.blend" bake --samples "${BAKE_SAMPLES:-256}" ;;
    encode)  run --factory-startup encode ;;
    probes)  run "$WORK/prepared.blend" probes ;;
    export)  run "$WORK/prepared.blend" export ;;
    *) echo "unknown step: $step" >&2; exit 1 ;;
  esac
done
