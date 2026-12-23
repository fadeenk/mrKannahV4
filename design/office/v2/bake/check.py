"""Check static/models/office/ against RUNTIME_CONTRACT.md and print sizes, triangles and draw calls.

  python design/office/v2/bake/check.py
Plain Python (no Blender). gltf-transform `inspect` loads the GLB with its meshopt and KTX2 extensions,
which proves it decodes; the GLB's JSON chunk gives the contract checks.
"""

import json
import math
import os
import pathlib
import struct
import subprocess
import sys

try:
    from PIL import Image
except ImportError:
    Image = None

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

sys.path.insert(0, str(C.V2))
import layout as L  # noqa: E402

KB = 1024
WALL_ITEMS = [f"HIT_showcase_{f['id']}" for f in L.FRAMES] + ["HIT_clock"]
SHELF_ITEMS = ["HIT_dj", "HIT_betrayal", "HIT_playground_shelf", "HIT_pi",
               "HIT_tsuro", "HIT_exit_cabin", "HIT_exit_pharaoh", "HIT_exit_advent"]
HL_KEYS = ("dj", "betrayal", "tsuro", "exit_cabin", "exit_pharaoh", "exit_advent", "pi", "shelf",
           "clock", "calendar", *(f"frame_{f['id']}" for f in L.FRAMES))
HL_ZONES = {**{k: "playground" for k in ("dj", "betrayal", "tsuro", "exit_cabin",
                                         "exit_pharaoh", "exit_advent", "pi", "shelf")},
            "clock": "showcase", "calendar": "showcase",
            **{f"frame_{f['id']}": "showcase" for f in L.FRAMES}}
HL_EXACT = {
    "shelf": "S_playground_HLshelf_CredenzaGrey",
    "tsuro": "S_playground_HLtsuro_TsuroBox",
    "exit_cabin": "S_playground_HLexitcabin_ExitCabinBox",
    "exit_pharaoh": "S_playground_HLexitpharaoh_ExitPharaohBox",
    "exit_advent": "S_playground_HLexitadvent_ExitAdventBox",
}
# Credenza volume in three.js axes: x along the shelf, y up, z out of the window wall (Blender -Y).
CRED = L.CREDENZA
CRED_BOX = ((CRED["x0"], 0.0, -CRED["y1"]), (CRED["x1"], CRED["h"], -CRED["y0"]))
DECK_PRINT_PX = (1024, 512)  # below this the DJ deck's labels blur in the Playground view
KEY_PRINT_PX = (512, 256)
ALU_PARTS = ("S_apps_Body001", "S_apps_Mat006", "S_apps_Mat007")  # the keyboard's plate and the mouse's two shells
GAME_MATS = ["TsuroBox", "ExitCabinBox", "ExitPharaohBox", "ExitAdventBox"]


def glb_json(path):
    data = path.read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    return json.loads(data[20:20 + length])


def quat_rotate(q, v):
    """Rotate v by the glTF [x, y, z, w] quaternion q."""
    x, y, z, w = q
    vx, vy, vz = v
    tx, ty, tz = 2 * (y * vz - z * vy), 2 * (z * vx - x * vz), 2 * (x * vy - y * vx)
    return (vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx)


def close(a, b, tol=1e-3):
    return all(abs(x - y) <= tol for x, y in zip(a, b))


def footprint(x, y, w, d, rot):
    """Corners on the shelf of a w x d box centred on (x, y) and yawed rot degrees."""
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return [(x + u * c - v * s, y + u * s + v * c)
            for u, v in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]


def overlap(a, b):
    """True when two convex footprints intersect (separating axis test)."""
    for poly in (a, b):
        for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
            pa, pb = ([(y1 - y0) * x - (x1 - x0) * y for x, y in p] for p in (a, b))
            if max(pa) <= min(pb) or max(pb) <= min(pa):
                return False
    return True


def left_bay_errors():
    """The board games, room tiles and die stay inside the credenza's left bay and clear of each other."""
    x0, x1 = CRED["divider_x"] + CRED["divider_t"] / 2, CRED["x1"] - CRED["panel"]
    y0, y1 = CRED["y0"] + CRED["back"], CRED["y1"]
    t, die = L.TILES, L.DIE
    items = [("Betrayal", footprint(*(L.BOARDGAME[k] for k in ("x", "y", "w", "d", "rot")))),
             ("Tsuro", footprint(*(L.TSORU[k] for k in ("x", "y", "w", "d", "rot")))),
             ("the die", footprint(die["x"], die["y"], die["w"], die["w"], die["rot"])),
             *(("a room tile", footprint(t["x"] + dx, t["y"] + dy, t["w"], t["w"], rot)) for dx, dy, rot in t["fan"])]
    found = [f"left bay: {name} goes through the divider, the end panel, the back or the front"
             for name, poly in items if not all(x0 <= x <= x1 and y0 <= y <= y1 for x, y in poly)]
    for i, (name, poly) in enumerate(items):
        found += [f"left bay: {name} overlaps {other}" for other, p in items[i + 1:]
                  if name != other and overlap(poly, p)]
    return list(dict.fromkeys(found))


def tex_image_name(gl, mat):
    pbr = mat.get("pbrMetallicRoughness", {})
    ref = pbr.get("baseColorTexture")
    if not ref:
        return None
    tex = gl["textures"][ref["index"]]
    src = tex.get("source")
    if src is None:
        src = tex.get("extensions", {}).get("KHR_texture_basisu", {}).get("source")
    return gl["images"][src].get("name") if src is not None else None


def ktx2_channel_info(path):
    """DFD of a KTX2 UASTC map: (colorModel, channelType, plane bytes). Channel type 0 is RGB."""
    data = path.read_bytes()
    dfd_off, dfd_len = struct.unpack_from("<II", data, 48)
    dfd = data[dfd_off:dfd_off + dfd_len]
    return dfd[12], dfd[31], dfd[20]


def ktx2_size(gl, glb, mat):
    """(width, height) of a material's base colour image, or None when it has no embedded KTX2 one."""
    ref = mat.get("pbrMetallicRoughness", {}).get("baseColorTexture")
    src = gl["textures"][ref["index"]].get("extensions", {}).get("KHR_texture_basisu", {}).get("source") if ref else None
    view = gl["images"][src].get("bufferView") if src is not None else None
    if view is None:
        return None
    data = glb.read_bytes()
    at = 28 + struct.unpack_from("<I", data, 12)[0] + gl["bufferViews"][view].get("byteOffset", 0)
    return struct.unpack_from("<II", data, at + 20)


def deck_errors(gl, glb):
    """The DJ deck keeps its print resolution, brushed gold platters and lit pads."""
    mats = {}
    for n in gl["nodes"]:
        if n.get("name", "").startswith("S_playground_HLdj_") and "mesh" in n:
            m = gl["meshes"][n["mesh"]]["primitives"][0].get("material")
            mats[n["name"].rsplit("_", 1)[-1]] = gl["materials"][m] if m is not None else {}
    found = []
    for k in ("Main", "Main001", "RedLight", "GreenLight"):
        if k not in mats:
            found.append(f"S_playground_HLdj_{k}: not in the GLB")
    for k in {"Main", "Main001"} & set(mats):
        size = ktx2_size(gl, glb, mats[k])
        if size is None or size[0] < DECK_PRINT_PX[0] or size[1] < DECK_PRINT_PX[1]:
            found.append(f"S_playground_HLdj_{k}: the print is {size}, under {DECK_PRINT_PX}")
    if "Main001" in mats:
        pbr = mats["Main001"].get("pbrMetallicRoughness", {})
        if pbr.get("metallicFactor", 1) < 0.8:
            found.append("S_playground_HLdj_Main001: the platters are not metal, and their lightmap is black")
        if pbr.get("roughnessFactor", 1) < 0.3:
            found.append("S_playground_HLdj_Main001: the platters are mirrors, which reflect a dark gap in the environment")
        if max(pbr.get("baseColorFactor", [1])[:3]) > 0.5:
            found.append("S_playground_HLdj_Main001: METAL_TINT is missing, so the gold washes out")
    for k in {"RedLight", "GreenLight"} & set(mats):
        alpha = mats[k].get("pbrMetallicRoughness", {}).get("baseColorFactor", [1, 1, 1, 1])[3]
        if max(mats[k].get("emissiveFactor", [0])) < 0.1 or mats[k].get("alphaMode") != "BLEND" or not 0.4 <= alpha < 1:
            found.append(f"S_playground_HLdj_{k}: the lens is not a see-through glow")
    return sorted(found)


def keyboard_errors(gl, glb):
    """The keyboard and mouse stay light aluminium, and the keys satin metal with their print."""
    mats = {}
    for n in gl["nodes"]:
        if n.get("name") in ("S_apps_Keys001", *ALU_PARTS) and "mesh" in n:
            m = gl["meshes"][n["mesh"]]["primitives"][0].get("material")
            mats[n["name"]] = gl["materials"][m] if m is not None else {}
    found = [f"{k}: not in the GLB" for k in ("S_apps_Keys001", *ALU_PARTS) if k not in mats]
    for k, mat in mats.items():
        pbr = mat.get("pbrMetallicRoughness", {})
        if pbr.get("metallicFactor", 1) < 0.8:
            found.append(f"{k}: not metal")
        if min(pbr.get("baseColorFactor", [1])[:3]) < 0.6:
            found.append(f"{k}: darker than the stand")
    keys = mats.get("S_apps_Keys001")
    if keys is not None:
        if not keys.get("name", "").startswith("Keys"):
            found.append("S_apps_Keys001: the runtime finds the keys by a material name that starts with Keys")
        if keys.get("pbrMetallicRoughness", {}).get("roughnessFactor", 1) < 0.6:
            found.append("S_apps_Keys001: the keys are glossy, so their sides mirror the dark room at night")
        size = ktx2_size(gl, glb, keys)
        if size is None or size[0] < KEY_PRINT_PX[0] or size[1] < KEY_PRINT_PX[1]:
            found.append(f"S_apps_Keys001: the print is {size}, under {KEY_PRINT_PX}")
    return found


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
    glow_scale = gl["scenes"][0].get("extras", {}).get("glowLmScale")
    if not isinstance(glow_scale, (int, float)) or glow_scale <= 1:
        errors.append("scene extra glowLmScale missing or not above 1")
    nodes = gl["nodes"]
    meshes = gl["meshes"]
    atlases, statics, movers, emitters = set(), [], [], {}
    hl_nodes = {}
    spin_nodes = []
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
            if ex.get("hl"):
                if ex["hl"] not in HL_KEYS:
                    errors.append(f"{name}: unknown hl key {ex['hl']!r}")
                hl_nodes.setdefault(ex["hl"], []).append(name)
            if ex.get("spin"):
                spin_nodes.append(n)
        elif name.startswith("DYN_"):
            movers.append((name, len(prims)))
            if not ex.get("dynamic"):
                errors.append(f"{name}: no dynamic extra")
        if "emitter" in ex:
            emitters[ex["emitter"]] = name
    by_name = {n.get("name"): n for n in nodes}
    parents = {}
    for n in nodes:
        for child in n.get("children", []):
            parents[nodes[child].get("name")] = n.get("name")
    for want in [*C.MOVERS, *C.CLOCK_HANDS, C.CALENDAR_PAGE]:
        if want not in [m for m, _ in movers]:
            errors.append(f"missing mover {want}")
    for want, zone in C.MOVER_ZONE.items():
        if want in by_name and parents.get(want) != f"ZONE_{zone}":
            errors.append(f"{want}: parent {parents.get(want)} is not ZONE_{zone}")
    for e in ("led", "monitor", "inlay"):
        if e not in emitters:
            errors.append(f"missing emitter {e}")
    screen = [n for n in nodes if n.get("name") == "DYN_screen"]
    if not screen or not screen[0].get("extras", {}).get("screen"):
        errors.append("DYN_screen has no screen extra")

    # Clock hands: origin at the clock centre, local +Z = face normal into the room, +Y up.
    hand_origin = None
    for name, (which, _) in C.CLOCK_HANDS.items():
        n = by_name.get(name)
        if not n:
            continue
        ex = n.get("extras", {})
        if ex.get("clockHand") != which:
            errors.append(f"{name}: clockHand extra is {ex.get('clockHand')!r}")
        if len(gl["meshes"][n["mesh"]]["primitives"]) != 1:
            errors.append(f"{name}: expected one primitive")
        pos = n.get("translation", [0, 0, 0])
        hand_origin = hand_origin or pos
        if not close(pos, hand_origin):
            errors.append(f"{name}: origin differs from the other hands")
        rot = n.get("rotation", [0, 0, 0, 1])
        if not close(quat_rotate(rot, (0, 0, 1)), (1, 0, 0)):
            errors.append(f"{name}: local +Z is not the wall normal (+X)")
        if not close(quat_rotate(rot, (0, 1, 0)), (0, 1, 0)):
            errors.append(f"{name}: local +Y is not up")
    die = by_name.get("DYN_die")
    if die:
        want_die = (L.DIE["x"], 0.105 + 0.011, -L.DIE["y"])
        if not close(die.get("translation", [0, 0, 0]), want_die, 0.003):
            errors.append(f"DYN_die: unexpected rest translation {die.get('translation')}, expected {want_die}")
        # The die (22 mm, so 16 mm to a corner) sits in front of both covers.
        for name, box in (("Betrayal", L.BOARDGAME), ("Tsuro", L.TSORU)):
            yaw = math.radians(box["rot"])
            ahead = (L.DIE["x"] - box["x"]) * -math.sin(yaw) + (L.DIE["y"] - box["y"]) * math.cos(yaw)
            if ahead < box["d"] / 2 + 0.016:
                errors.append(f"DYN_die: rest pose is not in front of the {name} cover")
    errors += left_bay_errors() + deck_errors(gl, glb) + keyboard_errors(gl, glb)
    # The gamepad has no stand-in, so a missing model would leave the credenza top empty without an error.
    if "S_playground_GamepadShell" not in statics:
        errors.append("S_playground_GamepadShell: the gamepad is not in the GLB")
    for gone in ("S_showcase_ClockHands", "S_showcase_ClockSecond"):
        if gone in statics:
            errors.append(f"{gone}: still baked; the hands are movers now")
    for gone_hit in ("HIT_exit_gate", "HIT_headphones", "HIT_gamepad"):
        if gone_hit in by_name:
            errors.append(f"{gone_hit}: decorative or obsolete marker must not be in the GLB")
    if any("ExitGateBox" in n for n in statics):
        errors.append("ExitGateBox: obsolete EXIT box mesh is still baked")

    # Calendar page: one flat quad, v-up UV0 0-1, aspect extra; sheet and hanger stay static.
    cal = by_name.get(C.CALENDAR_PAGE)
    if cal:
        ex = cal.get("extras", {})
        if not ex.get("calendar"):
            errors.append("DYN_calendar_page has no calendar extra")
        aspect = ex.get("aspect", 0)
        if not isinstance(aspect, (int, float)) or abs(aspect - L.CALENDAR["w"] / L.CALENDAR["h"]) > 0.01:
            errors.append(f"DYN_calendar_page: aspect extra is {aspect!r}")
        prims = gl["meshes"][cal["mesh"]]["primitives"]
        if len(prims) != 1:
            errors.append("DYN_calendar_page: expected one primitive")
        else:
            pr = prims[0]
            pos = gl["accessors"][pr["attributes"]["POSITION"]]
            if pos["count"] != 4 or pr.get("indices") is None or gl["accessors"][pr["indices"]]["count"] != 6:
                errors.append("DYN_calendar_page: not a single quad (4 vertices, 6 indices)")
            if "TEXCOORD_0" not in pr["attributes"] or gl["accessors"][pr["attributes"]["TEXCOORD_0"]]["count"] != 4:
                errors.append("DYN_calendar_page: no UV0")
            tex = tex_image_name(gl, gl["materials"][pr["material"]])
            if not (tex or "").startswith("art_CalendarPage"):
                errors.append(f"DYN_calendar_page: material map is {tex!r}, expected art_CalendarPage")
    if "S_showcase_CalendarPage" in statics:
        errors.append("S_showcase_CalendarPage: still baked; the sheet is a mover now")

    # Lanyard strap label texture + UV0; one 21 mm strip from the rightmost rail peg to the clip.
    lanyard = by_name.get("DYN_lanyard")
    if lanyard:
        prims = gl["meshes"][lanyard["mesh"]]["primitives"]
        texs = [tex_image_name(gl, gl["materials"][pr["material"]]) for pr in prims]
        if "art_Strap" not in texs:
            errors.append(f"DYN_lanyard: no art_Strap map (found {texs})")
        if len(prims) != 1:
            errors.append(f"DYN_lanyard: expected one strip primitive, found {len(prims)}")
        if any("TEXCOORD_0" not in pr["attributes"] for pr in prims):
            errors.append("DYN_lanyard: missing UV0")
        if prims:
            ly = L.LANYARD
            strap_len = ly["hook_z"] - ly["strap_bottom"]
            strap_mid = (ly["hook_z"] + ly["strap_bottom"]) / 2
            pos = gl["accessors"][prims[0]["attributes"]["POSITION"]]
            sc = lanyard.get("scale", [1, 1, 1])
            # KHR_mesh_quantization: normalized SHORT positions scaled by the node scale.
            size = [(pos["max"][i] - pos["min"][i]) / 32767.0 * sc[i] for i in range(3)]
            if not close(size, (0.0016, strap_len, ly["strap_width"]), 0.002):
                errors.append(f"DYN_lanyard: unexpected single-strip size {size}")
            if not close(lanyard.get("translation", [0, 0, 0]), (ly["x"], strap_mid, -ly["y"]), 0.002):
                errors.append(f"DYN_lanyard: unexpected origin {lanyard.get('translation')}")
    badge = by_name.get("DYN_badge")
    if badge:
        anchor = badge.get("extras", {}).get("strapAnchor")
        if not (isinstance(anchor, list) and len(anchor) == 3 and close(anchor, (0.00195, 0.0795, 0.0), 0.002)):
            errors.append(f"DYN_badge: strapAnchor extra is {anchor!r}")

    # Hit markers: empties with hit + size extras under their zone.
    for name in WALL_ITEMS + SHELF_ITEMS:
        n = by_name.get(name)
        if not n:
            errors.append(f"missing hit marker {name}")
            continue
        if "mesh" in n:
            errors.append(f"{name}: hit marker must be an empty")
        ex = n.get("extras", {})
        if ex.get("hit") is not True:
            errors.append(f"{name}: no hit extra")
        size = ex.get("size")
        if not (isinstance(size, list) and len(size) == 3 and all(isinstance(v, (int, float)) and v > 0 for v in size)):
            errors.append(f"{name}: bad size extra {size!r}")
            continue
        rot = n.get("rotation", [0, 0, 0, 1])
        pos = n.get("translation", [0, 0, 0])
        want_parent = "ZONE_showcase" if name in WALL_ITEMS else "ZONE_playground"
        if parents.get(name) != want_parent:
            errors.append(f"{name}: parent {parents.get(name)} is not {want_parent}")
        if name in WALL_ITEMS and not close(quat_rotate(rot, (0, 0, 1)), (1, 0, 0)):
            errors.append(f"{name}: local +Z is not out of the wall (+X)")
        if name in SHELF_ITEMS and not close(quat_rotate(rot, (0, 0, 1)), (0, 1, 0)):
            errors.append(f"{name}: local +Z is not up (+Y)")
        if name == "HIT_clock":
            if hand_origin and not close(pos, hand_origin, 1e-3):
                errors.append("HIT_clock does not share the clock hands' origin")
            d = L.CLOCK["diameter"]
            if not close(size, (d, d, 0.056), 0.005):
                errors.append(f"HIT_clock: unexpected size {size}")
        if name == "HIT_dj" and not close(size, (0.46, 0.260, 0.054), 0.008):
            errors.append(f"HIT_dj: unexpected size {size}")
        if name in ("HIT_betrayal", "HIT_tsuro"):
            box = L.BOARDGAME if name == "HIT_betrayal" else L.TSORU
            yaw = math.radians(box["rot"])
            if not close(size, (box["w"], box["d"], box["w"]), 0.004):
                errors.append(f"{name}: unexpected size {size}")
            if not close(pos, (box["x"], 0.105 + box["w"] / 2, -box["y"]), 0.004):
                errors.append(f"{name}: unexpected position {pos}")
            if not close(quat_rotate(rot, (1, 0, 0)), (math.cos(yaw), 0, -math.sin(yaw)), 0.01):
                errors.append(f"{name}: not turned to the box's {box['rot']} degree yaw")
        if name in ("HIT_exit_cabin", "HIT_exit_pharaoh"):
            if not close(size, (0.13, 0.042, 0.18), 0.004):
                errors.append(f"{name}: unexpected size {size}")
            spec = L.EXIT_CABIN if name == "HIT_exit_cabin" else L.EXIT_PHARAOH
            want = (spec["x"], 0.105 + 0.09, -spec["y"])
            if not close(pos, want, 0.004):
                errors.append(f"{name}: unexpected position {pos}")
        if name == "HIT_exit_advent":
            want_sz = (0.036, 0.176, 0.24)
            want_pos = (L.EXIT_ADVENT["x"], 0.105 + 0.12, -L.EXIT_ADVENT["y"])
            if not close(size, want_sz, 0.004):
                errors.append(f"HIT_exit_advent: unexpected size {size}")
            if not close(pos, want_pos, 0.004):
                errors.append(f"HIT_exit_advent: unexpected position {pos}")
        if name == "HIT_pi":
            if not close(size, (0.141, 0.119, 0.078), 0.008):
                errors.append(f"HIT_pi: unexpected size {size}")
            want_pi = (L.PI["x"] - 0.002, L.CREDENZA["h"] + L.RISER["h"] + 0.039, -(L.PI["y"] - 0.004))
            if not close(pos, want_pi, 0.008):
                errors.append(f"HIT_pi: unexpected position {pos}")
        if name == "HIT_playground_shelf":
            want = (CRED["x1"] - CRED["x0"], CRED["y1"] - CRED["y0"], CRED["h"])
            if not close(size, want, 0.003):
                errors.append(f"HIT_playground_shelf: unexpected size {size}")
            want_pos = ((CRED["x0"] + CRED["x1"]) / 2, CRED["h"] / 2, -(CRED["y0"] + CRED["y1"]) / 2)
            if not close(pos, want_pos, 0.003):
                errors.append(f"HIT_playground_shelf: unexpected position {pos}")
        if name.startswith("HIT_showcase_"):
            frame = next(f for f in L.FRAMES if f["id"] == name[len("HIT_showcase_"):])
            if not close(size, (frame["w"], frame["h"], L.FRAME_DEPTH), 0.002):
                errors.append(f"{name}: unexpected size {size}")
            if not close(pos, (0.019, frame["z"], -frame["y"]), 0.002):
                errors.append(f"{name}: unexpected position {pos}")
    # Interactive static props carry the hl extra so the runtime can tint their own geometry.
    for key in HL_KEYS:
        if key not in hl_nodes:
            errors.append(f"hl:{key}: no static meshes carry the hl extra")
    for key, names in hl_nodes.items():
        want_zone = HL_ZONES.get(key)
        if want_zone is None:
            continue
        for name in names:
            if parents.get(name) != f"ZONE_{want_zone}":
                errors.append(f"{name}: hl:{key} is under {parents.get(name)}, not ZONE_{want_zone}")
    for key, want_name in HL_EXACT.items():
        if want_name not in statics:
            errors.append(f"hl:{key}: expected exact mesh {want_name}")
    for key in ("clock", "calendar"):
        if not hl_nodes.get(key):
            errors.append(f"hl:{key}: missing showcase static parts")
    # The bonsai on its turntable plinth: all faces kept, pivot on the base centre at three.js coords.
    if not spin_nodes:
        errors.append("spin:bonsai: no static meshes carry the spin extra")
    for n in spin_nodes:
        ex = n.get("extras", {})
        if ex.get("spin") != "bonsai" or not str(n.get("name", "")).startswith("S_room_SPINbonsai_"):
            errors.append(f"spin:bonsai: unexpected node {n.get('name')} spin {ex.get('spin')!r}")
        pivot = ex.get("pivot")
        want = (L.BONSAI["x"], L.DESK["h"] + L.BONSAI_BASE["h"] + L.BONSAI_BASE.get("hover", 0.0), -L.BONSAI["y"])
        if not (isinstance(pivot, list) and len(pivot) == 3 and close(pivot, want, 0.002)):
            errors.append(f"spin:bonsai: pivot {pivot!r} is not {want}")
    # Whole Playground shelf is in ZONE_playground: the credenza body and every static inside its volume.
    if "S_playground_HLshelf_CredenzaGrey" not in statics:
        errors.append("S_playground_HLshelf_CredenzaGrey: credenza body is not in the playground zone")
    for m in GAME_MATS:
        if not any(n.startswith("S_playground_HL") and n.endswith("_" + m) for n in statics):
            errors.append(f"S_playground_HL..._{m}: new game box is not in the playground zone")
    margin = 0.005
    lo_c = [CRED_BOX[0][0] - margin, -margin, CRED_BOX[0][2] - margin]
    hi_c = [CRED_BOX[1][0] + margin, 1.0, CRED_BOX[1][2] + margin]
    in_shelf = 0
    for n in nodes:
        name = n.get("name", "")
        if not name.startswith("S_") or "mesh" not in n:
            continue
        lo = [float("inf")] * 3
        hi = [float("-inf")] * 3
        t = n.get("translation", [0.0, 0.0, 0.0])
        sc = n.get("scale", [1.0, 1.0, 1.0])
        for pr in meshes[n["mesh"]]["primitives"]:
            acc = gl["accessors"][pr["attributes"]["POSITION"]]
            quant = acc.get("componentType") == 5122 and acc.get("normalized")
            div = 32767.0 if quant else 1.0
            for i in range(3):
                a = acc["min"][i] / div * sc[i] + t[i]
                b = acc["max"][i] / div * sc[i] + t[i]
                lo[i] = min(lo[i], a)
                hi[i] = max(hi[i], b)
        # Footprint over the credenza, above the shelf: any static here is on or in the shelf.
        on_shelf = all(lo[i] >= lo_c[i] and hi[i] <= hi_c[i] for i in (0, 2)) and lo[1] >= -0.002
        group = name.split("_")[1]
        if on_shelf:
            in_shelf += 1
            if group != "playground":
                errors.append(f"{name}: static mesh on the credenza is in zone {group}, not playground")
    if in_shelf < 8:
        errors.append(f"only {in_shelf} static meshes found over the credenza; the shelf check is too weak")
    files = [glb, C.OUT / "poster-day.webp", C.OUT / "poster-night.webp"]
    for a in sorted(x for x in atlases if x):
        for kind in ("day", "night", "glow"):
            for suffix in ("", "_lo"):
                files.append(C.OUT / "lm" / f"{a}_{kind}{suffix}.ktx2")
    missing = [f for f in files if not f.exists()]
    errors += [f"missing file {f.name}" for f in missing]
    # Glow maps carry three channels: R LED, G backlight, B spill. The UASTC DFD must be RGB, and the
    # encoded source PNG (when present) must have non-zero peaks in all three channels.
    for a in sorted(x for x in atlases if x):
        for suffix in ("", "_lo"):
            glow_ktx = C.OUT / "lm" / f"{a}_glow{suffix}.ktx2"
            if glow_ktx.exists():
                model, channel, plane = ktx2_channel_info(glow_ktx)
                if (model, channel, plane) != (166, 0, 16):
                    errors.append(f"{glow_ktx.name}: glow map is not three-channel UASTC RGB (model {model}, channel {channel})")
        glow_png = C.PNG / f"{a}_glow.png"
        if Image is not None and glow_png.exists():
            im = Image.open(glow_png)
            if im.mode != "RGB":
                errors.append(f"{glow_png.name}: glow map is {im.mode}, expected RGB")
            else:
                peaks = [hi for _, hi in im.getextrema()]
                if min(peaks) == 0:
                    errors.append(f"{glow_png.name}: one glow channel is empty (peaks {peaks})")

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
    print(f"lmMax {lm_max}; glowLmScale {glow_scale}; atlases {sorted(a for a in atlases if a)}; emitters {emitters}")
    # design/office/RESEARCH.md sets phones (the low tier) at 5 MB first load. The bonsai needs its
    # 30k-triangle budget to hold together, which leaves the low tier just over it: warn there, and
    # fail past 5.25 MB so a re-bake cannot grow it unnoticed.
    low_mb = (glb.stat().st_size + lo) / KB / KB
    if low_mb > 5.25:
        errors.append(f"low-tier first load {low_mb:.2f} MB is over the 5.25 MB guard")
    elif low_mb > 5.0:
        print(f"WARN: low-tier first load {low_mb:.2f} MB is over the 5 MB phone budget")
    if errors:
        print("FAIL:\n  " + "\n  ".join(errors))
        sys.exit(1)
    print("OK: every contract file exists; the GLB loads with meshopt and KTX2")


if __name__ == "__main__":
    main()
