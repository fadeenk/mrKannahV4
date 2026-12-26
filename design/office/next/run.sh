#!/usr/bin/env bash
set -euo pipefail

B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
NEXT=design/office/next
WORK="$NEXT/work"
STEPS="${*:-drone build prepare bake encode probes export}"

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
