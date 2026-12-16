"""Check static/models/office-next/ against RUNTIME_CONTRACT.md and print sizes, triangles and draw calls.

  python design/office/v2/bake/check.py
Plain Python (no Blender). gltf-transform `inspect` loads the GLB with its meshopt and KTX2 extensions,
which proves it decodes; the GLB's JSON chunk gives the contract checks.
"""

import json
import os
import pathlib
import struct
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

KB = 1024


def glb_json(path):
    data = path.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + length])


def main():
    glb = C.OUT / "office.glb"
    gl = glb_json(glb)
    errors = []
    used = set(gl.get("extensionsUsed", []))
    for ext in ("EXT_meshopt_compression", "KHR_texture_basisu"):
        if ext not in used:
            errors.append(f"missing {ext}")
    if "KHR_draco_mesh_compression" in used or "KHR_texture_transform" in used:
        errors.append("unexpected Draco or texture transform")
    lm_max = gl["scenes"][0].get("extras", {}).get("lmMax")
    if not lm_max:
        errors.append("scene extra lmMax missing")
    nodes = gl["nodes"]
    meshes = gl["meshes"]
    atlases, statics, movers, emitters = set(), [], [], {}
    for n in nodes:
        ex = n.get("extras", {})
        name = n.get("name", "")
        if "mesh" not in n:
            continue
        prims = meshes[n["mesh"]]["primitives"]
        if name.startswith("S_"):
            statics.append(name)
            atlases.add(ex.get("lm"))
            if not ex.get("lm") or any("TEXCOORD_1" not in p["attributes"] for p in prims):
                errors.append(f"{name}: no lm extra or TEXCOORD_1")
        elif name.startswith("DYN_"):
            movers.append((name, len(prims)))
            if not ex.get("dynamic"):
                errors.append(f"{name}: no dynamic extra")
        if "emitter" in ex:
            emitters[ex["emitter"]] = name
    for want in [m for m in C.MOVERS]:
        if want not in [m for m, _ in movers]:
            errors.append(f"missing mover {want}")
    for e in ("led", "monitor"):
        if e not in emitters:
            errors.append(f"missing emitter {e}")
    screen = [n for n in nodes if n.get("name") == "DYN_screen"]
    if not screen or not screen[0].get("extras", {}).get("screen"):
        errors.append("DYN_screen has no screen extra")
    files = [glb, C.OUT / "poster-day.webp", C.OUT / "poster-night.webp"]
    for a in sorted(x for x in atlases if x):
        for kind in ("day", "night", "glow"):
            for suffix in ("", "_lo"):
                files.append(C.OUT / "lm" / f"{a}_{kind}{suffix}.ktx2")
    missing = [f for f in files if not f.exists()]
    errors += [f"missing file {f.name}" for f in missing]

    cmd = f'{C.GLTF_TRANSFORM} inspect "{glb}" --format md'
    res = subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8",
                         env={**os.environ, "NO_COLOR": "1"})
    if res.returncode:
        errors.append("gltf-transform inspect failed: " + res.stderr[-400:])
    tris = 0
    section = ""
    for line in res.stdout.splitlines():
        if line.strip() in ("MESHES", "MATERIALS", "TEXTURES", "SCENES", "ANIMATIONS"):
            section = line.strip()
        cells = [c.strip() for c in line.split("|")]
        if section == "MESHES" and len(cells) > 6 and cells[1].isdigit():
            tris += int(cells[5].replace(",", ""))

    print(f"office.glb            {glb.stat().st_size / KB:9.0f} KB")
    lm = sorted((f for f in files if f.suffix == ".ktx2" and f.exists()), key=lambda f: f.name)
    for f in lm:
        print(f"  lm/{f.name:28s} {f.stat().st_size / KB:7.0f} KB")
    full = sum(f.stat().st_size for f in lm if "_lo" not in f.name)
    lo = sum(f.stat().st_size for f in lm if "_lo" in f.name)
    day_full = sum(f.stat().st_size for f in lm if f.name.endswith("_day.ktx2"))
    for f in files[1:3]:
        if f.exists():
            print(f"{f.name:22s}{f.stat().st_size / KB:9.0f} KB")
    print(f"lightmaps full {full / KB:.0f} KB, half {lo / KB:.0f} KB, day only (full) {day_full / KB:.0f} KB")
    print(f"first load, high tier (GLB + day + night + glow): {(glb.stat().st_size + full) / KB / KB:.2f} MB")
    print(f"first load, low tier  (GLB + _lo maps):          {(glb.stat().st_size + lo) / KB / KB:.2f} MB")
    prim_movers = sum(p for _, p in movers)
    print(f"triangles {tris:,}; meshes {len(statics)} static + {len(movers)} movers; "
          f"draw calls ~{len(statics) + prim_movers} ({len(statics)} static + {prim_movers} mover primitives)")
    print(f"lmMax {lm_max}; atlases {sorted(a for a in atlases if a)}; emitters {emitters}")
    if errors:
        print("FAIL:\n  " + "\n  ".join(errors))
        sys.exit(1)
    print("OK: every contract file exists; the GLB loads with meshopt and KTX2")


if __name__ == "__main__":
    main()
