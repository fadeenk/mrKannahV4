#!/usr/bin/env bash
# Rebuild static/models/office-next/ from the scene scripts: build -> prepare (UVs) -> bake -> encode -> export -> posters.
# Run from the repo root in git-bash. Needs: fetch_assets.py, fetch_sketchfab.py and make_textures.py done first.
#   BLENDER          path to blender.exe (default: Blender 5.3 in Program Files)
#   OFFICE_BAKE_WORK folder for intermediates (default: design/office/v2/bake/work, gitignored)
#   KTX_BIN          folder holding toktx.exe (KTX-Software 4.4), if it is not on PATH
#   BAKE_SAMPLES     Cycles samples per lightmap bake (default 1024)
# Step names can be passed to run a subset, e.g. `bake/run.sh export posters`.
set -euo pipefail

B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
V2=design/office/v2
WORK="${OFFICE_BAKE_WORK:-$V2/bake/work}"
export OFFICE_BAKE_WORK="$WORK"
mkdir -p "$WORK"
BUILT="$WORK/built.blend"
STEPS="${*:-build prepare bake encode export posters}"

for step in $STEPS; do
  echo "== $step"
  case "$step" in
    build)   OFFICE_BLEND="$BUILT" "$B" -b --factory-startup --python "$V2/build_office.py" ;;
    prepare) "$B" -b "$BUILT" --python "$V2/bake/prepare.py" ;;
    bake)    "$B" -b "$WORK/prepared.blend" --python "$V2/bake/bake.py" -- --samples "${BAKE_SAMPLES:-1024}" ;;
    encode)  "$B" -b --factory-startup --python "$V2/bake/encode.py" ;;
    export)  "$B" -b "$WORK/prepared.blend" --python "$V2/export_glb.py" ;;
    posters) "$B" -b "$BUILT" --python "$V2/bake/posters.py" ;;
    *) echo "unknown step: $step" >&2; exit 1 ;;
  esac
done
