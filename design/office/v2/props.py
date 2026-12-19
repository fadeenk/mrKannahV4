"""Detailed props: premade models where ASSETS.md lists one, clearly named stand-ins otherwise.

A premade model goes in assets/<source>/<prop>/ (GLB or glTF). `PREMADE` maps each prop to its file
and how to fit it. When the file is missing, a stand-in named `STANDIN_<prop>` is built instead, and
it carries the custom property `standin=True` so the review can list it.
"""

import math
import pathlib

import bpy
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
ASSETS = HERE / "assets"

HP_LIFT = 0.07        # gap under the headphone cups, above the stand foot
STAR_FACING = 40.0    # degrees from +X toward +Y: roughly toward CAM_Playground and CAM_Overview
PI_TILT = 18.0        # Pi leans back this far from vertical on its acrylic easel
PI_FACING = 60.0      # direction the Pi's components face, degrees from +X toward +Y

# prop: glob under assets/, fit axis + size in metres (world axis after import), extra Z rotation so the
# front faces +X, and optional name filters (drop: skip meshes whose name contains any; keep: only these).
PREMADE = {
    "keyboard": dict(glob="sketchfab/keyboard/*.glb", axis="x", size=0.42, rot=90),
    "mouse": dict(glob="sketchfab/mouse/*.glb", axis="x", size=0.11, rot=0),
    # headphones only: the asset's orange tripod stand and cable are replaced by a modelled arc stand
    "headphones": dict(glob="sketchfab/headphones/*.glb", axis="z", size=0.19, rot=-45, drop=["cables", "stand"]),
    # full real-world Pioneer DDJ-SB3 scale (~46 cm wide) relative to the 15.5 cm gamepad and 11 cm Pi
    "dj": dict(glob="sketchfab/dj/*.glb", axis="x", size=0.46, rot=180),
    # realistic compact Raspberry Pi scale (~11 cm) sitting on the oak riser beside the Dragon Ball
    "pi": dict(glob="sketchfab/pi/*.glb", axis="x", size=0.11, rot=0),
    "bonsai": dict(glob="sketchfab/bonsai/*.glb", axis="z", size=0.40, rot=30, pre="strip_bonsai_base"),
    "bonsai_scan": dict(glob="sketchfab/bonsai_scan/*.glb", axis="z", size=0.42, rot=0),
    "dragonball": dict(glob="sketchfab/dragonball/*.glb", axis="z", size=0.082, rot=0),
    "die": dict(glob="sketchfab/die/*.glb", axis="z", size=0.022, rot=0),
    "ball": dict(glob="sketchfab/ball/*.glb", axis="z", size=0.22, rot=0),
}


def tag(obj, prop, standin):
    obj["prop"] = prop
    obj["standin"] = standin
    return obj


def find(prop):
    if prop not in PREMADE:
        return None
    hits = sorted(ASSETS.glob(PREMADE[prop]["glob"]))
    return hits[0] if hits else None


def import_fit(path, prop, coll, loc, rot_z_deg=0.0):
    """Import a glTF, parent it to an empty, scale it so the fit axis matches, sit it on loc."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    spec = PREMADE[prop]
    for o in list(new):
        if o.type == "MESH" and (any(k in o.name for k in spec.get("drop", [])) or
                                 (spec.get("keep") and not any(k in o.name for k in spec["keep"]))):
            new.remove(o)
            bpy.data.objects.remove(o)
    if spec.get("pre"):
        globals()[spec["pre"]](new)
    root = bpy.data.objects.new(f"PROP_{prop}", None)
    coll.objects.link(root)
    for o in new:
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
        if o.parent is None:
            o.parent = root
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == "MESH" for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    axis, size, extra = spec["axis"], spec["size"], spec["rot"]
    s = size / (hi - lo)["xyz".index(axis)]
    centre = (lo + hi) / 2
    for o in new:
        if o.parent is root:
            o.location -= Vector((centre.x, centre.y, lo.z))
    root["src_offset"] = (centre.x, centre.y, lo.z)
    root.scale = (s, s, s)
    root.location = loc
    root.rotation_euler = (0, 0, math.radians(rot_z_deg + extra))
    return tag(root, prop, False)


def build(M, coll, L, B):
    """B is the build_office module (box, cylinder, materials helpers)."""
    h = L.DESK["h"]
    h_mat = h + L.DESK_MAT["h"]
    ch = L.CREDENZA["h"]
    ch_riser = ch + L.RISER["h"]
    lower = 0.105
    display(B, M, coll, Vector((L.MONITOR["x"], L.MONITOR["y"], h_mat)))
    place = {
        "keyboard": ((L.KEYBOARD["x"], L.KEYBOARD["y"], h_mat), 0, keyboard_standin),
        "mouse": ((L.MOUSE["x"], L.MOUSE["y"], h_mat), 0, mouse_standin),
        "bonsai": ((L.BONSAI["x"], L.BONSAI["y"], h), 0, bonsai_standin),
        "dj": ((L.DJ["x"], L.DJ["y"], ch), 0, dj_standin),
        "headphones": ((L.HEADPHONES["x"], L.HEADPHONES["y"], h + HP_LIFT), 0, headphones_standin),
        "pi": ((L.PI["x"], L.PI["y"], ch_riser), 0, pi_standin),
        "dragonball": ((L.DRAGONBALL["x"], L.DRAGONBALL["y"], ch_riser), 0, dragonball_standin),
        "die": ((L.DIE["x"], L.DIE["y"], lower), 20, die_standin),
        "ball": ((L.BALL["x"], L.BALL["y"], L.RUG["h"]), 0, None),
    }
    bonsai_z = h + L.BONSAI_BASE["h"] + L.BONSAI_BASE.get("hover", 0.0)
    for prop, (loc, rot, standin) in place.items():
        path = find(prop)
        if path:
            root = import_fit(path, prop, coll, loc, rot)
            postfix(B, M, prop, root)
            if prop == "bonsai":
                seat_root(root, bonsai_z)
        elif standin:
            standin(B, M, coll, Vector(loc), prop)
            if prop == "bonsai":
                root = bpy.data.objects.get("STANDIN_bonsai")
                if root is not None:
                    seat_root(root, bonsai_z)
    bonsai_base(B, M, coll, L)
    gamepad(B, M, coll, Vector((L.GAMEPAD["x"], L.GAMEPAD["y"], ch)), L.GAMEPAD["rot"])
    badge_clip(B, M, coll, L)
    boardgame(B, M, coll, Vector((L.BOARDGAME["x"], L.BOARDGAME["y"], lower)), upright=L.BOARDGAME.get("upright", False))
    tsuro_box(B, M, coll, Vector((L.TSORU["x"], L.TSORU["y"], lower)), L.TSORU["rot"], upright=L.TSORU.get("upright", False))
    exit_cubby(B, M, coll, L, lower)
    clock(B, M, coll, L)
    if not find("ball"):
        ball_standin(B, M, coll, Vector((L.BALL["x"], L.BALL["y"], L.RUG["h"] + L.BALL["r"])), "ball", L.BALL["r"])


def meshes(root):
    return [o for o in root.children_recursive if o.type == "MESH"]


def seat_root(root, z_top):
    """Lower a prop so the lowest evaluated vertex sits exactly on z_top (the strip step leaves a gap)."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    min_z = float("inf")
    for o in meshes(root):
        if o.hide_render:
            continue
        eo = o.evaluated_get(dg)
        mw = eo.matrix_world
        for v in eo.data.vertices:
            z = (mw @ v.co).z
            if z < min_z:
                min_z = z
    if min_z < float("inf"):
        root.location.z += z_top - min_z


def bonsai_base(B, M, coll, L):
    """Low dark turntable plinth under the bonsai pot, with a thin forest-green side band."""
    x, y, h = L.BONSAI["x"], L.BONSAI["y"], L.DESK["h"]
    r, bh = L.BONSAI_BASE["r"], L.BONSAI_BASE["h"]
    B.cylinder("Bonsai_Base", r, bh, (x, y, h + bh / 2), M["alu_black"], coll, verts=64, bevel=0.004)
    B.cylinder("Bonsai_BaseTrim", r + 0.0008, 0.0016, (x, y, h + bh * 0.58), M["inlay"], coll, verts=64, bevel=0.0004)


def _lift_base_color(mat, factor):
    """Multiply a Principled Base Color (texture or flat) by factor, in Blender and the GLB export."""
    if not mat or not mat.use_nodes:
        return
    b = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b:
        return
    nt = mat.node_tree
    sock = b.inputs["Base Color"]
    if not sock.links:
        rgb = sock.default_value[:3]
        sock.default_value = (*(min(1.0, c * f) for c, f in zip(rgb, factor)), 1.0)
        return
    src = sock.links[0].from_socket
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    nt.links.new(src, mix.inputs["A"])
    mix.inputs["B"].default_value = (*factor, 1.0)
    nt.links.new(mix.outputs["Result"], sock)


def _base_image(mat):
    b = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat and mat.use_nodes else None
    if not b:
        return None
    todo = [lk.from_node for lk in b.inputs["Base Color"].links]
    seen = set()
    while todo:
        n = todo.pop()
        if n in seen:
            continue
        seen.add(n)
        if n.type == "TEX_IMAGE" and n.image:
            return n.image
        for inp in n.inputs:
            todo += [lk.from_node for lk in inp.links]
    return None


def _scale_image(img, gain):
    """Lift an sRGB texture's midtones/darks by gain (clamped to white); used before repacking."""
    import numpy as np

    w, h = img.size
    if not w or not h:
        return
    a = np.empty(w * h * img.channels, dtype=np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(-1, img.channels)
    a[:, :3] = np.clip(a[:, :3] * gain, 0.0, 1.0)
    img.pixels.foreach_set(a.ravel())
    img.update()
    img.pack()  # persist the edited pixels so later build/prepare processes and the GLB export see them


def _brighten_dj(root):
    """Lift the dark DDJ-SB3 print and rubber in daylight so the knobs and labels read."""
    mats = {}
    for o in meshes(root):
        for m in o.data.materials:
            if m:
                mats[m.name] = m
    main = mats.get("Main")
    plastic = mats.get("Plastic03")
    # Packed print (Main + metallic jog discs share Image_0): lift dark labels and knobs.
    if main:
        _scale_image(_base_image(main), 1.9)
    # Rubber (body and knobs share Image_5): lift enough for the small knobs to read; keep the
    # body itself closer to charcoal with a sub-1 base-colour factor.
    if plastic:
        _scale_image(_base_image(plastic), 4.2)
        _lift_base_color(plastic, (0.5, 0.5, 0.5))
    for name, mat in mats.items():
        if name == "Black":
            b = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if b:
                b.inputs["Base Color"].default_value = (0.07, 0.074, 0.082, 1.0)


def _brighten_bonsai(root):
    """Lift the dark scanned bonsai texture so foliage reads lush emerald-sage and bark reads warm in day & night."""
    import numpy as np

    done_imgs = set()
    for o in meshes(root):
        for m in o.data.materials:
            if not m:
                continue
            img = _base_image(m)
            if img is None or img.name in done_imgs:
                continue
            done_imgs.add(img.name)
            w, h = img.size
            if not w or not h:
                continue
            a = np.empty(w * h * img.channels, dtype=np.float32)
            img.pixels.foreach_get(a)
            a = a.reshape(-1, img.channels)
            # Lift dark foliage & bark with a gentle gamma + subtle emerald-sage gain (natural lush green, not neon)
            rgb = np.clip(a[:, :3], 0.0, 1.0)
            lifted = np.power(rgb, 0.78) * np.array([1.08, 1.22, 1.00], dtype=np.float32)
            a[:, :3] = np.clip(lifted, 0.0, 1.0)
            img.pixels.foreach_set(a.ravel())
            img.update()
            img.pack()


def postfix(B, M, prop, root):
    """Per-prop material fixes so the premade models match the concepts."""
    if prop == "bonsai":
        _brighten_bonsai(root)
    elif prop == "dragonball":
        # keep the premade sphere, give it amber glass, and add four red stars inside
        m, nt, b = B.node_mat("DragonBallAmber")
        b.inputs["Base Color"].default_value = (1.0, 0.42, 0.03, 1)
        b.inputs["Transmission Weight"].default_value = 1.0
        b.inputs["Roughness"].default_value = 0.02
        b.inputs["IOR"].default_value = 1.5
        star = B.simple("DragonBallStar", (0.75, 0.02, 0.01), rough=0.4)
        for o in meshes(root):
            o.data.materials.clear()
            o.data.materials.append(m)
            if o.dimensions.x < 1e-6 or min(o.dimensions) < 0.05 * max(o.dimensions):
                o.hide_render = True
        bpy.context.view_layer.update()
        k = PREMADE["dragonball"]["size"] / 0.095
        stand_h = 0.008 * k
        base = root.matrix_world.translation.copy()
        c = base + Vector((0, 0, 0.0475 * k + stand_h * 0.75))
        # stars sit inside the near face, turned toward the playground and overview cameras
        face = math.radians(STAR_FACING)
        rz = Matrix.Rotation(face, 3, "Z")
        for i, (dy, dz) in enumerate([(-0.011, 0.010), (0.011, 0.010), (-0.011, -0.011), (0.011, -0.011)]):
            st = star_mesh(f"DragonBall_Star{i}", 0.008 * k, star, root.users_collection[0])
            st.location = c + rz @ (Vector((0.012, dy, dz)) * k)
            st.rotation_euler = (0, math.pi / 2, face)
        B.cylinder("DragonBall_Stand", 0.022 * k, stand_h, base + Vector((0, 0, stand_h / 2)), M["frame_black"],
                   root.users_collection[0], verts=40)
        root.location.z += stand_h * 0.75
    elif prop == "headphones":
        headphone_stand(B, M, root)
    elif prop == "dj":
        _brighten_dj(root)
    elif prop == "pi":
        pi_on_stand(B, root)
    elif prop == "die":
        white = B.simple("DieWhite", (0.88, 0.88, 0.86), rough=0.25, coat=0.5)
        black = B.simple("DiePips", (0.02, 0.02, 0.02), rough=0.4)
        ms = sorted(meshes(root), key=lambda o: len(o.data.polygons))
        for i, o in enumerate(ms):
            o.data.materials.clear()
            o.data.materials.append(white if i == 0 else black)
    elif prop in ("keyboard", "mouse"):
        darken(root, 0.07 if prop == "keyboard" else 0.12)


def star_mesh(name, r, mat, coll):
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5
        rr = r if k % 2 == 0 else r * 0.45
        pts.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), 0)))
    f = bm.faces.new(pts)
    bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in bm.verts:
        if v not in pts:
            v.co.z = 0.0015
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat)
    coll.objects.link(o)
    return o


# ---------------------------------------------------------------- premade: Poly Haven wall clock

def clock(B, M, coll, L):
    path = ASSETS / "polyhaven" / "models" / "wall_clock" / "wall_clock_2k.gltf"
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    new = [o for o in bpy.data.objects if o not in before]
    body = next(o for o in new if o.name == "wall_clock")
    hands = [o for o in new if o is not body]
    # face points to -Y or +Y in the source; turn it to face +X (into the room)
    hy = sum(o.matrix_world.translation.y + o.bound_box[0][1] for o in hands) / len(hands)
    face_neg_y = hy < 0
    face_mat = B.printed("ClockFace", B.TEX / "clock_face.png", rough=0.6)
    body.data.materials.append(face_mat)
    body.data.materials.append(M["oak"])
    face_idx, oak_idx = len(body.data.materials) - 2, len(body.data.materials) - 1
    glass_idx = [i for i, m in enumerate(body.data.materials) if m and "glass" in m.name]
    uv = body.data.uv_layers.active.data
    radius = body.dimensions.x / 2
    face_r = radius * 0.86
    for p in body.data.polygons:
        if p.material_index in glass_idx:
            continue
        c = p.center
        r = math.hypot(c.x, c.z)
        front = (p.normal.y < -0.9) if face_neg_y else (p.normal.y > 0.9)
        if r < face_r and front:
            p.material_index = face_idx
            for li in p.loop_indices:
                co = body.data.vertices[body.data.loops[li].vertex_index].co
                u = co.x / (2 * face_r * 1.08) + 0.5
                uv[li].uv = ((-u + 1) if not face_neg_y else u, co.z / (2 * face_r * 1.08) + 0.5)
        else:
            p.material_index = oak_idx
    black = B.simple("ClockHands", (0.02, 0.02, 0.022), rough=0.35)
    green = B.simple("ClockSecond", B.FOREST, rough=0.4)
    for o in hands:
        o.data.materials.clear()
        o.data.materials.append(green if "second" in o.name else black)
    root = bpy.data.objects.new("PROP_clock", None)
    coll.objects.link(root)
    for o in new:
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
        if o.parent is None:
            o.parent = root
    s = L.CLOCK["diameter"] / body.dimensions.x
    root.scale = (s, s, s)
    depth = body.dimensions.y * s
    root.location = (0.004 + depth / 2, L.CLOCK["y"], L.CLOCK["z"])
    root.rotation_euler = (0, 0, math.radians(90 if face_neg_y else -90))
    tag(root, "clock", False)


# ---------------------------------------------------------------- stand-ins (used only when no premade file exists)

def _root(coll, prop, loc, rot_deg=0.0):
    r = bpy.data.objects.new(f"STANDIN_{prop}", None)
    coll.objects.link(r)
    r.location = loc
    r.rotation_euler = (0, 0, math.radians(rot_deg))
    return tag(r, prop, True)


def _child(o, root):
    o.parent = root
    return o


def keyboard_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc)
    alu = B.simple("StandinAlu", (0.78, 0.79, 0.80), rough=0.3, metal=1.0)
    _child(B.box("Kbd_Base", -0.06, 0.06, -0.21, 0.21, 0.0, 0.010, alu, coll, bevel=0.003), root)
    keys = B.simple("StandinKeys", (0.03, 0.03, 0.035), rough=0.5)
    for r in range(5):
        _child(B.box(f"Kbd_Row{r}", -0.048 + r * 0.02, -0.032 + r * 0.02, -0.195, 0.195, 0.010, 0.014, keys, coll, bevel=0.0015), root)


def mouse_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc)
    m = B.simple("StandinMouse", (0.04, 0.04, 0.045), rough=0.35)
    _child(B.box("Mouse", -0.055, 0.055, -0.03, 0.03, 0.0, 0.022, m, coll, bevel=0.01), root)


def bonsai_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc)
    pot = B.simple("StandinPot", (0.05, 0.05, 0.055), rough=0.5)
    _child(B.cylinder("Bonsai_Saucer", 0.15, 0.012, (0, 0, 0.006), pot, coll), root)
    _child(B.cylinder("Bonsai_Pot", 0.13, 0.075, (0, 0, 0.05), pot, coll, bevel=0.01), root)
    bark = B.simple("StandinBark", (0.12, 0.08, 0.05), rough=0.9)
    _child(B.cylinder("Bonsai_Trunk", 0.022, 0.22, (0, 0, 0.19), bark, coll), root).rotation_euler = (0.25, 0.1, 0)
    leaf = B.simple("StandinLeaf", (0.05, 0.16, 0.05), rough=0.8)
    for i, (x, y, z, r) in enumerate([(0.0, 0.0, 0.34, 0.11), (0.12, 0.05, 0.27, 0.08), (-0.11, -0.04, 0.25, 0.08), (0.05, -0.08, 0.36, 0.07)]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(0, 0, 0))
        o = bpy.context.active_object
        o.name = f"Bonsai_Pad{i}"
        o.scale = (1.3, 1.3, 0.55)
        o.data.materials.append(leaf)
        B.link(o, coll)
        _child(o, root).location = (x, y, z)


def dj_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc)
    body = B.simple("StandinDJ", (0.025, 0.025, 0.028), rough=0.45)
    _child(B.box("DJ_Body", -0.13, 0.13, -0.24, 0.24, 0.0, 0.05, body, coll, bevel=0.01), root)
    ring = B.simple("StandinJog", (0.4, 0.42, 0.42), rough=0.25, metal=1.0)
    for i, y in enumerate((-0.14, 0.14)):
        _child(B.cylinder(f"DJ_Jog{i}", 0.07, 0.012, (0.0, y, 0.056), ring, coll), root)


def headphones_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc)
    alu = B.simple("StandinAlu", (0.78, 0.79, 0.80), rough=0.3, metal=1.0)
    _child(B.cylinder("HP_StandBase", 0.06, 0.01, (0, 0, 0.005), alu, coll), root)
    _child(B.cylinder("HP_StandPost", 0.008, 0.26, (0, 0, 0.14), alu, coll), root)
    cup = B.simple("StandinCup", (0.03, 0.03, 0.035), rough=0.6)
    for i, y in enumerate((-0.085, 0.085)):
        _child(B.cylinder(f"HP_Cup{i}", 0.05, 0.035, (0, y, 0.19), cup, coll, axis="Y"), root)


def pi_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc)
    acr = B.glass("StandinAcrylic")
    _child(B.box("Pi_StandBase", -0.035, 0.035, -0.05, 0.05, 0.0, 0.006, acr, coll, bevel=0.002), root)
    pcb = B.simple("StandinPCB", (0.02, 0.18, 0.11), rough=0.45)
    b = _child(B.box("Pi_Board", -0.0008, 0.0008, -0.0425, 0.0425, 0.0, 0.056, pcb, coll, bevel=0.0), root)
    b.location = (0.0, 0.0, 0.012)
    b.rotation_euler = (0, math.radians(-20), 0)


def dragonball_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc)
    _child(B.cylinder("DB_Stand", 0.024, 0.012, (0, 0, 0.006), M["frame_black"], coll), root)
    m, nt, b = B.node_mat("StandinAmber")
    b.inputs["Base Color"].default_value = (1.0, 0.45, 0.04, 1)
    b.inputs["Transmission Weight"].default_value = 0.9
    b.inputs["Roughness"].default_value = 0.05
    b.inputs["Coat Weight"].default_value = 1.0
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.0375, location=(0, 0, 0))
    o = bpy.context.active_object
    o.name = "DB_Orb"
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    B.link(o, coll)
    _child(o, root).location = (0, 0, 0.045)


def die_standin(B, M, coll, loc, prop):
    root = _root(coll, prop, loc, 20)
    _child(B.box("Die", -0.011, 0.011, -0.011, 0.011, 0.0, 0.022, B.simple("StandinDie", (0.85, 0.85, 0.83), rough=0.3), coll, bevel=0.004), root)


def ball_standin(B, M, coll, loc, prop, r):
    root = _root(coll, prop, loc)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=r, location=(0, 0, 0))
    o = bpy.context.active_object
    o.name = "Ball"
    o.data.materials.append(B.simple("StandinBall", (0.85, 0.85, 0.84), rough=0.4))
    for p in o.data.polygons:
        p.use_smooth = True
    B.link(o, coll)
    _child(o, root)


def boardgame(B, M, coll, loc, upright=False):
    """Board-game box (modelled: a plain box) with the publisher's art, plus three room tiles."""
    lid = B.printed("BetrayalLid", B.TEX / "betrayal_lid.png", rough=0.5)
    side = B.printed("BetrayalSide", B.TEX / "betrayal_side.png", rough=0.5)
    root = bpy.data.objects.new("PROP_boardgame", None)
    coll.objects.link(root)
    if upright:
        # Stand upright like a book in the left credenza bay: thickness 0.076 along X, height 0.304 along Z,
        # depth 0.304 along Y, lid facing -X toward the room centre and title spine facing +Y out of the shelf.
        root.location = (loc.x, loc.y, loc.z + 0.152)
        upright_pivot = bpy.data.objects.new("Game_Upright", None)
        coll.objects.link(upright_pivot)
        upright_pivot.parent = root
        upright_pivot.rotation_euler = (0, -math.pi / 2, 0)
        _child(B.box("Game_Box", -0.15, 0.15, -0.15, 0.15, -0.038, 0.034, side, coll, bevel=0.003, uv=("-x", "z")), upright_pivot)
        _child(B.box("Game_Lid", -0.152, 0.152, -0.152, 0.152, 0.034, 0.038, lid, coll, bevel=0.002, uv=("y", "-x")), upright_pivot)
        tile = B.simple("RoomTile", (0.18, 0.12, 0.06), rough=0.6)
        # Neatly stacked room tiles resting on the shelf floor beside Tsuro (clear of the Haunt Die).
        for i, (dx, dy, r) in enumerate([(-0.21, 0.02, 8), (-0.206, 0.022, -6), (-0.212, 0.018, 14)]):
            t = _child(B.box(f"Game_Tile{i}", -0.045, 0.045, -0.045, 0.045, 0.0, 0.004, tile, coll, bevel=0.001), root)
            t.location = (dx, dy, -0.152 + i * 0.0042)
            t.rotation_euler = (0, 0, math.radians(r))
        return
    root.location = loc
    root.rotation_euler = (0, 0, math.radians(-3))
    _child(B.box("Game_Box", -0.15, 0.15, -0.15, 0.15, 0.0, 0.072, side, coll, bevel=0.003, uv=("-x", "z")), root)
    _child(B.box("Game_Lid", -0.152, 0.152, -0.152, 0.152, 0.072, 0.076, lid, coll, bevel=0.002, uv=("y", "-x")), root)
    tile = B.simple("RoomTile", (0.18, 0.12, 0.06), rough=0.6)
    for i, (x, y, r) in enumerate([(-0.25, -0.30, 10), (-0.28, -0.40, -15), (-0.20, -0.47, 25)]):
        t = _child(B.box(f"Game_Tile{i}", -0.045, 0.045, -0.045, 0.045, 0.0, 0.004, tile, coll, bevel=0.001), root)
        t.location = (x + 0.15, y + 0.15, i * 0.0042)
        t.rotation_euler = (0, 0, math.radians(r))


# ---------------------------------------------------------------- modelled: badge clip, shelf board games

def _wire_tube(name, pts, r, mat, coll, sides=10):
    """Round steel wire swept along a YZ-plane polyline (x constant per point)."""
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        t.normalize()
        nx = Vector((1, 0, 0))
        nn = nx.cross(t)
        if nn.length < 1e-6:
            nn = Vector((0, 1, 0))
        nn.normalize()
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            ring.append(bm.verts.new(p + nx * (r * math.cos(a)) + nn * (r * math.sin(a))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    coll.objects.link(o)
    return o


def badge_clip(B, M, coll, L):
    """Badge hardware modelled from scratch: flat steel crimp closing the strap, and a low-profile
    swivel J-hook whose bottom passes through the badge slot. Root PROP_clip joins DYN_badge."""
    ly = L.LANYARD
    xc, y0, top = ly["x"], ly["y"], ly["clip_top"]
    steel = M["steel"]
    root = bpy.data.objects.new("PROP_clip", None)
    coll.objects.link(root)
    tag(root, "clip", False)
    # Flat crimp sleeve around the strap end (24.5 mm wide, 14 mm tall, 4 mm thick).
    _child(B.box("Clip_Crimp", xc - 0.0020, xc + 0.0020, y0 - 0.01225, y0 + 0.01225, top - 0.014, top,
                 steel, coll, bevel=0.0012), root)
    _child(B.box("Clip_CrimpBand", xc - 0.0021, xc + 0.0021, y0 - 0.01235, y0 + 0.01235, top - 0.0080, top - 0.0064,
                 steel, coll, bevel=0.0004), root)
    # Bail under the crimp carrying the hook stem.
    bail_top = top - 0.0125
    _child(B.box("Clip_Bail", xc - 0.0014, xc + 0.0014, y0 - 0.0042, y0 + 0.0042, bail_top - 0.009, bail_top + 0.001,
                 steel, coll, bevel=0.0009), root)
    # J-hook: stem then a 315-degree clasp ring (bottom sits in the badge slot), plus a thin gate wire.
    zc, rad, wire = top - 0.0339, 0.0052, 0.0016
    pts = [Vector((xc, y0, bail_top + 0.002)), Vector((xc, y0, zc + rad))]
    a0, a1, steps = math.pi / 2, 2 * math.pi + math.radians(45), 22
    for i in range(1, steps + 1):
        a = a0 + (a1 - a0) * i / steps
        pts.append(Vector((xc, y0 + rad * math.cos(a), zc + rad * math.sin(a))))
    _child(_wire_tube("Clip_Hook", pts, wire, steel, coll, sides=10), root)
    gate = [Vector((xc, y0 + rad * math.cos(math.radians(47)), zc + rad * math.sin(math.radians(47)) + 0.0004)),
            Vector((xc, y0 + 0.0010, zc + rad + 0.0040))]
    _child(_wire_tube("Clip_Gate", gate, 0.00085, steel, coll, sides=6), root)


# Normalised top-left pixel rects matching make_textures.py's box atlases.
TSORU_UV = {"lid": (0.0, 0.0, 384 / 512, 384 / 512), "side": (0.0, 400 / 512, 1.0, 1.0)}
EXIT_UV = {"lid": (0.0, 0.0, 256 / 512, 354 / 512), "side": (0.0, 370 / 512, 1.0, 1.0)}
EXIT_ADVENT_UV = {"lid": (0.0, 0.0, 1.0, 376 / 512), "side": (0.0, 384 / 512, 1.0, 1.0)}


def game_box(B, coll, name, mat, hx, hy, h, rects, loc, rot_deg=0.0, bevel=0.002, upright=False, face_out=False):
    """Box with its top face mapped to the lid art and its four sides to the side band of one atlas.

    `rects` are normalised top-left pixel rects {lid, side}; the lid reads upright from +Y.
    When `upright` is True:
      - `face_out=False`: stands on its side edge like a book (height 2*hx along Z, thickness h along X,
        lid facing -X and side band facing +Y out of the shelf).
      - `face_out=True`: stands upright on its bottom edge (height 2*hy along Z, width 2*hx along X,
        thickness h along Y, front lid facing +Y out into the room; `rot_deg` yaws about Z).
    """
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    for v in bm.verts:
        v.co.x *= hx
        v.co.y *= hy
        v.co.z = (v.co.z * 0.5 + 0.5) * h
    bm.normal_update()
    layer = bm.loops.layers.uv.new("UVMap")
    rect = {k: (r[0], 1.0 - r[3], r[2], 1.0 - r[1]) for k, r in rects.items()}  # v bottom..top

    def uv_map(loop, face, co):
        n = face.normal
        if n.z > 0.9:
            s = (hx - co.x) / (2 * hx)
            t = (hy - co.y) / (2 * hy)
            r = rect["lid"]
        elif n.z < -0.9:
            s = (co.x + hx) / (2 * hx)
            t = (co.y + hy) / (2 * hy)
            r = rect["side"]
        else:
            t = co.z / h
            if abs(n.y) >= abs(n.x):
                s = (hx - co.x) / (2 * hx) if n.y > 0 else (co.x + hx) / (2 * hx)
            else:
                s = (co.y + hy) / (2 * hy) if n.x > 0 else (hy - co.y) / (2 * hy)
            r = rect["side"]
        return (r[0] + s * (r[2] - r[0]), r[1] + t * (r[3] - r[1]))

    for f in bm.faces:
        for lp in f.loops:
            lp[layer].uv = uv_map(lp, f, lp.vert.co)
    if upright:
        for v in bm.verts:
            v.co.z -= h / 2
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if upright and face_out:
        obj.location = (loc.x, loc.y, loc.z + hy)
        obj.rotation_euler = (-math.pi / 2, 0, math.radians(rot_deg))
    elif upright:
        obj.location = (loc.x, loc.y, loc.z + hx)
        obj.rotation_euler = (0, -math.pi / 2, math.radians(rot_deg))
    else:
        obj.location = loc
        obj.rotation_euler = (0, 0, math.radians(rot_deg))
    B.finish(obj, min(bevel, hx * 0.4, hy * 0.4, h * 0.4), coll)
    return obj


def tsuro_box(B, M, coll, loc, rot, upright=False):
    mat = B.printed("TsuroBox", B.TEX / "TsuroBox.png", rough=0.5)
    game_box(B, coll, "Game_Tsuro", mat, 0.11, 0.11, 0.05, TSORU_UV, loc, rot, upright=upright)


def exit_cubby(B, M, coll, L, lower):
    """All three EXIT escape-room titles grouped and angled cleanly inside the right credenza cubby."""
    # Advent Calendar (tallest, 24 cm tall x 17.6 cm wide x 3.6 cm thick) standing on its short edge, angled slightly.
    adv = L.EXIT_ADVENT
    mat_adv = B.printed("ExitAdventBox", B.TEX / "ExitAdventBox.png", rough=0.5)
    game_box(B, coll, "Game_ExitAdvent", mat_adv, 0.12, 0.088, 0.036, EXIT_ADVENT_UV,
             Vector((adv["x"], adv["y"], lower)), adv["rot"], upright=True, face_out=False)
    # Abandoned Cabin and Pharaoh's Tomb (18 cm tall x 13 cm wide x 4.2 cm thick) upright with front art angled toward viewer.
    for key, spec in (("ExitCabin", L.EXIT_CABIN), ("ExitPharaoh", L.EXIT_PHARAOH)):
        mat = B.printed(f"{key}Box", B.TEX / f"{key}Box.png", rough=0.5)
        game_box(B, coll, f"Game_{key}", mat, 0.065, 0.09, 0.042, EXIT_UV,
                 Vector((spec["x"], spec["y"], lower)), spec["rot"], upright=True, face_out=True)


def gamepad(B, M, coll, loc, rot_deg=0.0):
    """Decorative procedural matte-charcoal video game controller (~15.5 cm wide x 10.5 cm deep) resting flush on credenza."""
    root = bpy.data.objects.new("PROP_gamepad", None)
    coll.objects.link(root)
    root.location = loc
    root.rotation_euler = (0, 0, math.radians(rot_deg))
    tag(root, "gamepad", False)
    body_mat = B.simple("GamepadCharcoal", (0.14, 0.15, 0.17), rough=0.34)
    grip_mat = B.simple("GamepadGrip", (0.075, 0.082, 0.095), rough=0.52)
    btn_mat = B.simple("GamepadButton", (0.28, 0.30, 0.33), rough=0.28)
    accent = B.simple("GamepadAccent", (0.15, 0.72, 0.58), rough=0.30)
    # Central bridge chassis (~10.2 cm wide, 5.8 cm deep, 2.5 cm thick), seated above the grips
    body = _child(B.box("GP_Body", -0.051, 0.051, -0.029, 0.029, 0.012, 0.037, body_mat, coll, bevel=0.010), root)
    body.rotation_euler = (math.radians(-8), 0, 0)
    # Left & right horizontal ergonomic grip horns (composed from +Y axis so they lie flat & splay outward ~15.4 cm wide)
    for side, sgn in (("L", -1.0), ("R", 1.0)):
        horn = _child(B.cylinder(f"GP_Grip{side}", 0.0175, 0.068, (sgn * 0.054, 0.024, 0.022), grip_mat, coll,
                                 axis="Z", verts=20, bevel=0.008), root)
        horn_m = Matrix.Rotation(math.radians(sgn * -24), 4, "Z") @ Matrix.Rotation(math.radians(90 - 10), 4, "X")
        horn.rotation_euler = horn_m.to_euler()
        # Shoulder bumper & trigger at back (-Y)
        _child(B.box(f"GP_Bumper{side}", sgn * 0.048 - 0.017, sgn * 0.048 + 0.017, -0.039, -0.024, 0.022, 0.034,
                     grip_mat, coll, bevel=0.004), root)
        # Concave thumbsticks
        sx = sgn * 0.023
        sy = 0.009 if sgn < 0 else 0.011
        _child(B.cylinder(f"GP_StickStem{side}", 0.0045, 0.009, (sx, sy, 0.040), grip_mat, coll, verts=16), root)
        _child(B.cylinder(f"GP_StickCap{side}", 0.009, 0.0038, (sx, sy, 0.045), btn_mat, coll, verts=20, bevel=0.0015), root)
    # Central touchpad + thin mint accent bar along top edge
    pad = _child(B.box("GP_Touchpad", -0.020, 0.020, -0.021, 0.002, 0.034, 0.039, grip_mat, coll, bevel=0.002), root)
    pad.rotation_euler = (math.radians(-8), 0, 0)
    bar = _child(B.box("GP_Lightbar", -0.017, 0.017, -0.024, -0.020, 0.036, 0.0385, accent, coll, bevel=0.0005), root)
    bar.rotation_euler = (math.radians(-8), 0, 0)
    # Left D-pad cross
    dx, dy, dz = -0.042, -0.007, 0.038
    _child(B.box("GP_DpadH", dx - 0.0095, dx + 0.0095, dy - 0.003, dy + 0.003, dz, dz + 0.0038, btn_mat, coll, bevel=0.001), root)
    _child(B.box("GP_DpadV", dx - 0.003, dx + 0.003, dy - 0.0095, dy + 0.0095, dz, dz + 0.0038, btn_mat, coll, bevel=0.001), root)
    # Right 4 face buttons (diamond cluster)
    bx, by, bz = 0.042, -0.007, 0.039
    for i, (ox, oy) in enumerate([(0, -0.008), (0.008, 0), (0, 0.008), (-0.008, 0)]):
        _child(B.cylinder(f"GP_Btn{i}", 0.0036, 0.0038, (bx + ox, by + oy, bz), btn_mat, coll, verts=16, bevel=0.001), root)
    seat_root(root, loc.z)
    return root


# ---------------------------------------------------------------- modelled: display, headphone stand, Pi easel

def brushed_alu(B):
    m = bpy.data.materials.get("BrushedAlu")
    if m:
        return m
    m = B.simple("BrushedAlu", (0.80, 0.81, 0.83), rough=0.28, metal=1.0)
    b = m.node_tree.nodes["Principled BSDF"]
    if "Anisotropic" in b.inputs:
        b.inputs["Anisotropic"].default_value = 0.6
    return m


def screen_mat(B):
    """ScreenDay: black base, emission from the texture. render_lookdev.py swaps its image and strength by name."""
    scr = B.printed("ScreenDay", B.TEX / "screen_day.png", rough=0.3, emit_strength=0.9)
    # A lit diffuse base lifts the dark text under the day light, and specular mirrors the room.
    bsdf = scr.node_tree.nodes["Principled BSDF"]
    for lk in list(bsdf.inputs["Base Color"].links):
        scr.node_tree.links.remove(lk)
    bsdf.inputs["Base Color"].default_value = (0.005, 0.005, 0.006, 1)
    bsdf.inputs["Specular IOR Level"].default_value = 0.0
    return scr


DISPLAY = {"w": 0.62, "bezel": 0.011, "clear": 0.105, "back": -0.072, "depth": 0.018}


def display(B, M, coll, loc):
    """Studio Display style monitor: flat panel, thin even black bezel, no chin, aluminium arm and slim foot.

    loc is the foot centre on the desk; the screen faces +X.
    """
    d = DISPLAY
    w, bz = d["w"], d["bezel"]
    hgt = (w - 2 * bz) * 9 / 16 + 2 * bz       # screen area keeps the 16:9 texture undistorted
    z0, z1 = d["clear"], d["clear"] + hgt
    xb0, xb1 = d["back"], d["back"] + d["depth"]
    root = bpy.data.objects.new("PROP_display", None)
    coll.objects.link(root)
    root.location = loc
    tag(root, "display", False)
    alu = brushed_alu(B)
    black = B.simple("DisplayGlass", (0.008, 0.008, 0.009), rough=0.12)
    hw = w / 2
    _child(B.box("Display_Body", xb0, xb1, -hw, hw, z0, z1, alu, coll, bevel=0.007), root)
    _child(B.box("Display_Glass", xb1 - 0.001, xb1 + 0.0015, -hw + 0.002, hw - 0.002, z0 + 0.002, z1 - 0.002, black, coll,
                 bevel=0.0006), root)
    s = _child(B.box("Display_Screen", xb1 + 0.0015, xb1 + 0.002, -hw + bz, hw - bz, z0 + bz, z1 - bz, screen_mat(B), coll,
                     bevel=0.0, uv=("y", "z")), root)
    s["screen"] = True
    zc = (z0 + z1) / 2
    _child(B.box("Display_Hinge", xb0 - 0.006, xb0 + 0.001, -0.05, 0.05, zc - 0.045, zc + 0.03, alu, coll, bevel=0.003), root)
    _child(B.box("Display_Arm", xb0 - 0.014, xb0 - 0.006, -0.064, 0.064, 0.004, zc + 0.02, alu, coll, bevel=0.003), root)
    _child(B.box("Display_Foot", xb0 - 0.03, 0.075, -0.07, 0.07, 0.0, 0.006, alu, coll, bevel=0.003), root)
    _child(B.cylinder("Display_Bend", 0.012, 0.128, (xb0 - 0.022, 0.0, 0.012), alu, coll, axis="Y", verts=32, bevel=0.002), root)
    return root


def arc_bar(name, radius, half_angle, width, thick, zc, mat, coll, segs=24):
    """Curved saddle: an arc in the local XZ plane, centre (0, 0, zc), outer radius `radius`."""
    import bmesh
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for i in range(segs + 1):
        a = -half_angle + 2 * half_angle * i / segs
        ring = []
        for r, y in ((radius - thick, -width / 2), (radius, -width / 2), (radius, width / 2), (radius - thick, width / 2)):
            ring.append(bm.verts.new((r * math.sin(a), y, zc + r * math.cos(a))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(o)
    return o


def headphone_stand(B, M, root):
    """Brushed-aluminium arc stand under the premade headphones: round foot, flat post, curved saddle."""
    coll = root.users_collection[0]
    bpy.context.view_layer.update()
    c = root.matrix_world.translation.copy()
    top = max((o.matrix_world @ Vector(v)).z for o in meshes(root) for v in o.bound_box)
    dg = bpy.context.evaluated_depsgraph_get()
    sc = bpy.context.scene
    hit, p1, *_ = sc.ray_cast(dg, Vector((c.x, c.y, top + 0.02)), Vector((0, 0, -1)))
    z_in = top - 0.012
    if hit:
        hit2, p2, *_ = sc.ray_cast(dg, p1 - Vector((0, 0, 0.0005)), Vector((0, 0, -1)))
        z_in = p2.z if hit2 and p1.z - p2.z < 0.03 else p1.z - 0.012
    base_z = c.z - HP_LIFT
    stand = bpy.data.objects.new("HP_Stand", None)
    coll.objects.link(stand)
    stand.location = (c.x, c.y, base_z)
    stand.rotation_euler = (0, 0, root.rotation_euler.z)
    alu = brushed_alu(B)
    zt = z_in - base_z
    thick, radius = 0.006, 0.06
    _child(B.cylinder("HP_StandFoot", 0.058, 0.009, (0, 0, 0.0045), alu, coll, verts=64, bevel=0.003), stand)
    _child(B.box("HP_StandPost", -0.011, 0.011, -0.006, 0.006, 0.008, zt - thick + 0.002, alu, coll, bevel=0.003), stand)
    arc = arc_bar("HP_StandSaddle", radius, math.radians(42), 0.026, thick, zt - radius, alu, coll)
    B.finish(arc, 0.0015, coll)
    _child(arc, stand)
    return stand


def clear_acrylic():
    """Thin clear plastic: transparent body with Fresnel gloss.

    Refractive glass on 5 mm slabs reads as dark grey here, because Cycles traces no caustics through it.
    """
    m = bpy.data.materials.new("Acrylic")
    m.use_nodes = True
    nt = m.node_tree
    out = nt.nodes["Material Output"]
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    clear.inputs["Color"].default_value = (0.94, 0.97, 0.97, 1)
    gloss = nt.nodes.new("ShaderNodeBsdfGlossy")
    gloss.inputs["Roughness"].default_value = 0.04
    fres = nt.nodes.new("ShaderNodeFresnel")
    fres.inputs["IOR"].default_value = 1.49
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(fres.outputs["Fac"], mix.inputs["Fac"])
    nt.links.new(clear.outputs["BSDF"], mix.inputs[1])
    nt.links.new(gloss.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return m


def pi_on_stand(B, root):
    """Stand the Pi upright, leaning back PI_TILT degrees, on a clear acrylic easel (base, lip, back plate)."""
    coll = root.users_collection[0]
    bpy.context.view_layer.update()
    ys = [(o.matrix_world @ Vector(v)).y for o in meshes(root) for v in o.bound_box]
    hy = (max(ys) - min(ys)) / 2
    easel = bpy.data.objects.new("PI_Easel", None)
    coll.objects.link(easel)
    easel.location = root.location.copy()
    easel.rotation_euler = (0, 0, math.radians(PI_FACING - 90))
    acr = clear_acrylic()
    t = math.radians(PI_TILT)
    u = Vector((0, -math.sin(t), math.cos(t)))    # up the board
    n = Vector((0, math.cos(t), math.sin(t)))     # out of the board's component side
    k = PREMADE["pi"]["size"] / 0.135
    plate = 0.0045
    edge = Vector((0, 0.010 * k, plate))              # bottom edge of the board's back face
    _child(B.box("Pi_EaselBase", -0.078 * k, 0.078 * k, -0.045 * k, 0.034 * k, 0.0, plate, acr, coll, bevel=0.0015), easel)
    lip_y = edge.y + 0.004 * k
    _child(B.box("Pi_EaselLip", -0.06 * k, 0.06 * k, lip_y + 0.005 * k, lip_y + 0.009 * k, plate, plate + 0.006, acr, coll, bevel=0.001), easel)
    back = _child(B.box("Pi_EaselBack", -0.05 * k, 0.05 * k, -0.002, 0.002, -0.042 * k, 0.042 * k, acr, coll, bevel=0.001), easel)
    back.location = edge + u * (0.040 * k) - n * 0.0025
    back.rotation_euler = (t, 0, 0)
    phi = -(math.pi / 2 - t)
    root.parent = easel
    root.location = edge + Vector((0, -hy * math.sin(t), hy * math.cos(t)))
    root.rotation_euler = (phi, 0, 0)
    return easel


def _islands(bm):
    seen, out = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        seen.add(v.index)
        stack, isl = [v], []
        while stack:
            a = stack.pop()
            isl.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen:
                    seen.add(b.index)
                    stack.append(b)
        out.append(isl)
    return out


def strip_bonsai_base(objs):
    """The Fudo pine ships on a tilted wooden display plank with fallen needles on it.

    Fit the plank plane, level the model so the plank is horizontal, then delete the plank shells
    and the loose bits lying on the plank outside the pot.
    """
    import bmesh
    import numpy as np
    from mathutils import Matrix
    meshes_ = [o for o in objs if o.type == "MESH"]
    data = []
    plank_pts = []
    for o in meshes_:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.verts.ensure_lookup_table()
        isl = _islands(bm)
        mw = o.matrix_world
        for i in isl:
            ws = [mw @ v.co for v in i]
            ext = max(max(p.x for p in ws) - min(p.x for p in ws), max(p.y for p in ws) - min(p.y for p in ws))
            if ext > 1.5:
                plank_pts += ws
        data.append((o, bm, isl))
    P = np.array([tuple(p) for p in plank_pts])
    c = P.mean(axis=0)
    n = np.linalg.svd(P - c)[2][2]
    n = n if n[2] > 0 else -n
    nv = Vector(n)
    top = max((Vector(p) - Vector(c)).dot(nv) for p in P)
    ctr = Vector(c)
    for o, bm, isl in data:
        mw = o.matrix_world
        kill = []
        for i in isl:
            ws = [mw @ v.co for v in i]
            ext = max(max(p.x for p in ws) - min(p.x for p in ws), max(p.y for p in ws) - min(p.y for p in ws))
            hs = [(p - ctr).dot(nv) for p in ws]
            if ext > 1.5 or min(hs) < top - 0.01 or max(hs) < top + 0.03:
                kill += i
        bmesh.ops.delete(bm, geom=list(set(kill)), context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
    q = nv.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4()
    for o in objs:
        if o.parent is None or o.parent not in objs:
            o.matrix_world = q @ o.matrix_world


def darken(root, factor):
    """Space-grey finish: multiply each material's base colour by `factor` (copies the materials)."""
    done = {}
    for o in meshes(root):
        for slot in o.material_slots:
            m = slot.material
            if not m or not m.use_nodes:
                continue
            if m.name not in done:
                mc = m.copy()
                nt = mc.node_tree
                b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if b:
                    sock = b.inputs["Base Color"]
                    mix = nt.nodes.new("ShaderNodeMix")
                    mix.data_type = "RGBA"
                    mix.blend_type = "MULTIPLY"
                    mix.inputs["Factor"].default_value = 1.0
                    mix.inputs["B"].default_value = (factor, factor, factor * 1.05, 1)
                    if sock.links:
                        nt.links.new(sock.links[0].from_socket, mix.inputs["A"])
                    else:
                        mix.inputs["A"].default_value = sock.default_value[:]
                    nt.links.new(mix.outputs["Result"], sock)
                done[m.name] = mc
            slot.material = done[m.name]
