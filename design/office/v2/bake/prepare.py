"""Turn a built office scene into bake-ready meshes, then save it as <work>/prepared.blend.

  blender -b <built>.blend --python design/office/v2/bake/prepare.py

- Movers (common.MOVERS) are joined into one DYN_* mesh each, origin at their centre.
- Static meshes get modifiers applied, heavy props decimated, unseen faces deleted, then are merged per
  (group, material) into S_<group>_<material>.
- UV0 ("UVMap"): tiled materials get world-space box UVs at their tile size; other meshes keep theirs.
- UV1 ("Lightmap"): smart-projected and packed per atlas at an even texel density.
Lights, worlds and cameras stay for bake.py.
"""

import json
import math
import pathlib
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

sys.path.insert(0, str(C.V2))
import layout as L  # noqa: E402

CULL_AREA = 0.0004         # faces smaller than this skip the occlusion test and only need to face a camera
BACKFACE_TOL = -0.02       # cos of the angle past edge-on that still counts as facing
CULL_GRID_AREA = 0.02      # faces larger than this get a grid of occlusion samples, not 5 corner points
CULL_GRID_N = 96           # approximate number of grid samples over a face of any size


# ---------------------------------------------------------------- helpers

def top_root(o):
    while o.parent:
        o = o.parent
    return o


def dropped(o):
    if o.name.startswith(C.DROP_PREFIXES):
        return True
    return any(c.name in C.DROP_COLLECTIONS for c in o.users_collection)


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def applied_copy(o, name, no_custom=False):
    """New object with o's evaluated mesh in world space (identity transform), materials kept."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0:
        me.flip_normals()
    if no_custom:
        # Collapse decimation splits the scan's custom normals per face; smooth normals share vertices.
        attr = me.attributes.get("custom_normal")
        if attr:
            me.attributes.remove(attr)
        for p in me.polygons:
            p.use_smooth = True
    me.name = name
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    unify_uv0(ob)
    return ob


def unify_uv0(ob):
    """Exactly one UV layer named UVMap, so joins line up."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name=C.UV0)
        box_uv(ob, 1.0, 0.0, False)
    keep = me.uv_layers.active_render if me.uv_layers.active_render else me.uv_layers[0]
    keep_name = keep.name
    for layer in list(me.uv_layers):
        if layer.name != keep_name:
            me.uv_layers.remove(layer)
    me.uv_layers[0].name = C.UV0


def box_uv(ob, tile, rot_z, planar):
    """World-space UVs as the tiled() shader maps them: Mapping (scale 1/tile, rotate Z), then box or flat."""
    me = ob.data
    uv = me.uv_layers[C.UV0].data
    rz = Matrix.Rotation(rot_z, 3, "Z")
    for p in me.polygons:
        n = p.normal
        ax = 2 if planar else max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            v = rz @ (me.vertices[me.loops[li].vertex_index].co / tile)
            uv[li].uv = {0: (v.y, v.z), 1: (v.x, v.z), 2: (v.x, v.y)}[ax]


def tiled_spec(mat):
    """(tile_m, rot_z, planar) when the material is world-space mapped by build_office.tiled(), else None."""
    if not mat or not mat.use_nodes:
        return None
    for n in mat.node_tree.nodes:
        if n.type == "MAPPING" and n.inputs["Vector"].links and n.inputs["Vector"].links[0].from_node.type == "NEW_GEOMETRY":
            tex = next((lk.to_node for lk in n.outputs["Vector"].links if lk.to_node.type == "TEX_IMAGE"), None)
            planar = tex is not None and tex.projection == "FLAT"
            return 1.0 / n.inputs["Scale"].default_value[0], n.inputs["Rotation"].default_value[2], planar
    return None


def is_ghost(mat):
    """Transparent or light-only surfaces: bake.py hides them from other rays so they do not block light."""
    if not mat or not mat.use_nodes:
        return False
    nodes = mat.node_tree.nodes
    if any(n.type == "BSDF_TRANSPARENT" for n in nodes):
        return True
    b = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    return b is not None and b.inputs["Transmission Weight"].default_value > 0.5


def join(objs, name):
    if len(objs) > 1:
        with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, object=objs[0]):
            bpy.ops.object.join()
    ob = objs[0]
    ob.name = name
    ob.data.name = name
    return ob


# ---------------------------------------------------------------- scene edits

def add_monitor_backlight():
    """Emitter surface for the runtime's monitor glow: a panel behind the display, where Monitor_Backlight sits."""
    import layout as L
    m = bpy.data.materials.new("MonitorBacklight")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.02, 0.02, 0.02, 1)
    b.inputs["Emission Color"].default_value = (1, 1, 1, 1)
    b.inputs["Emission Strength"].default_value = 1.0
    x = L.MONITOR["x"] - 0.074
    hy, z0, z1 = 0.24, 1.03, 1.27
    me = bpy.data.meshes.new("MonitorBacklight")
    me.from_pydata([(x, L.MONITOR["y"] - hy, z0), (x, L.MONITOR["y"] - hy, z1), (x, L.MONITOR["y"] + hy, z1),
                    (x, L.MONITOR["y"] + hy, z0)], [], [(0, 1, 2, 3)])
    me.materials.append(m)
    ob = bpy.data.objects.new("MonitorBacklight", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


CLOCK_HAND_SOURCES = {src for _, src in C.CLOCK_HANDS.values()}


def weld(ob):
    """Merge coincident vertices so collapse decimation does not crack open seams between scan chunks."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(ob.data)
    bm.free()


def decimate_props():
    for o in list(bpy.data.objects):
        if o.name in C.TRI_BUDGET:
            ms = [c for c in o.children_recursive if c.type == "MESH" and not c.hide_render
                  and c.name not in CLOCK_HAND_SOURCES]
            total = sum(tris(c) for c in ms)
            ratio = C.TRI_BUDGET[o.name] / max(1, total)
            if ratio < 1.0:
                if len(ms) > 1:
                    # Multi-chunk scans (the bonsai arrives as 8 65k-vertex pieces): join and weld first.
                    ob = join(ms, ms[0].name)
                    weld(ob)
                    ms = [ob]
                for c in ms:
                    d = c.modifiers.new("WebDecimate", "DECIMATE")
                    d.decimate_type = "COLLAPSE"
                    d.ratio = max(0.01, ratio)
                    d.use_collapse_triangulate = True
                print(f"decimate {o.name}: {total} tris x {ratio:.3f}")


def mover_sources(spec):
    out = []
    for name in spec:
        if name.endswith("/"):
            root = bpy.data.objects.get(name[:-1])
            if root:
                out += [c for c in root.children_recursive if c.type == "MESH" and not c.hide_render]
        else:
            o = bpy.data.objects.get(name)
            if o and o.type == "MESH":
                out.append(o)
    return out


def build_movers():
    used = set()
    for dyn, (zone, spec) in C.MOVERS.items():
        src = mover_sources(spec)
        if not src:
            print("mover missing:", dyn)
            continue
        parts = [applied_copy(o, f"{dyn}_part") for o in src]
        ob = join(parts, dyn)
        pts = [v.co for v in ob.data.vertices]
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        c = (lo + hi) / 2
        ob.data.transform(Matrix.Translation(-c))
        ob.location = c
        ob["dynamic"] = True
        ob["zone"] = zone
        if dyn == "DYN_screen":
            ob["screen"] = True
        if dyn == "DYN_badge":
            # Top-centre of the crimp where the strap meets the clip, in three.js node-local metres.
            ly = L.LANYARD
            ob["strapAnchor"] = [round(ly["x"] - c.x, 5), round(ly["clip_top"] - c.z, 5),
                                 round(-(ly["y"] - c.y), 5)]
        used.update(src)
    clock_hands(used)
    calendar_page(used)
    return used


# Blender rotation that makes the glTF/three local frame face the room: local +Z -> world +X,
# local +Y -> world +Y (up), local +X -> world -Z (the viewer's right).
WALL_FRAME = Matrix.Rotation(math.pi / 2, 4, "Z")


def clock_hands(used):
    """Three DYN_clock_* movers sharing the clock centre as origin, each hand pointing to 12 o'clock."""
    body = bpy.data.objects.get("wall_clock")
    if body is None:
        print("clock body missing")
        return
    dg = bpy.context.evaluated_depsgraph_get()
    eo = body.evaluated_get(dg)
    pts = [body.matrix_world @ v.co for v in eo.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    centre = (lo + hi) / 2
    to_local = WALL_FRAME.to_3x3().transposed().to_4x4()
    for dyn, (which, src_name) in C.CLOCK_HANDS.items():
        src = bpy.data.objects.get(src_name)
        if src is None:
            print("clock hand missing:", src_name)
            continue
        ob = applied_copy(src, dyn)
        used.add(src)
        # Point the hand at 12: rotate its face-plane vertices about the face normal (+X) through the centre.
        rel = [v.co - centre for v in ob.data.vertices]
        rmax = max(math.hypot(p.y, p.z) for p in rel)
        tips = [p for p in rel if math.hypot(p.y, p.z) >= rmax * 0.995]
        theta = math.atan2(sum(p.y for p in tips), sum(p.z for p in tips))
        align = Matrix.Rotation(theta, 4, "X")
        local = to_local @ align @ Matrix.Translation(-centre)
        ob.data.transform(local)
        # glTF quantization re-centres each mesh on its bounds; a zero-area triangle balances the
        # bounds about the clock centre so the exported node origin stays at the pivot.
        pts = [(v.co.x, v.co.z, -v.co.y) for v in ob.data.vertices]
        mx = max(abs(p[0]) for p in pts)
        my = max(abs(p[1]) for p in pts)
        mz = max(abs(p[2]) for p in pts)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        a = bm.verts.new((-mx, mz, -my))
        c = bm.verts.new((0.0, 0.0, 0.0))
        b = bm.verts.new((mx, -mz, my))
        bm.faces.new((a, c, b))
        bm.to_mesh(ob.data)
        bm.free()
        ob.matrix_world = Matrix.Translation(centre) @ WALL_FRAME
        ob["dynamic"] = True
        ob["zone"] = C.CLOCK_ZONE
        ob["clockHand"] = which
        print(f"clock hand {which}: {src_name} -> {dyn} at {tuple(round(c, 4) for c in centre)} angle {math.degrees(theta):.1f} deg")


def calendar_page(used):
    """The calendar sheet as one flat quad centred at its middle, UV0 0-1 with u right and v up."""
    c = L.CALENDAR
    hw, hh = c["w"] / 2, c["h"] / 2
    me = bpy.data.meshes.new(C.CALENDAR_PAGE)
    me.from_pydata([(0.0, -hw, -hh), (0.0, hw, -hh), (0.0, hw, hh), (0.0, -hw, hh)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name=C.UV0)
    # Blender's v is flipped on export, so author v=1 at the bottom to get glTF v=0 there.
    for co, v in zip([(0.0, 1.0), (1.0, 1.0), (1.0, 0.0), (0.0, 0.0)], [0, 1, 2, 3]):
        uv.data[v].uv = co
    me.materials.append(bpy.data.materials.get("CalendarPage"))
    me.update()
    ob = bpy.data.objects.new(C.CALENDAR_PAGE, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (0.014, c["y"], c["z"])
    ob["dynamic"] = True
    ob["zone"] = C.CLOCK_ZONE
    ob["calendar"] = True
    ob["aspect"] = c["w"] / c["h"]
    cal = bpy.data.objects.get("Calendar")
    if cal is not None:
        used.add(cal)


# ---------------------------------------------------------------- culling

def viewpoints():
    """(origin or None, direction toward the camera) pairs: zone cameras and the overview's drag range."""
    ov = json.loads((C.V2 / "camera_overview.json").read_text(encoding="utf-8"))
    centre = Vector((1.245, 1.46, 1.35))
    pos = Vector(ov["location"])
    pts = []
    for az in (-16, 0, 16):
        for el in (-8, 0, 5):
            rel = pos - centre
            rel = Matrix.Rotation(math.radians(az), 3, "Z") @ rel
            axis = rel.cross(Vector((0, 0, 1))).normalized()
            rel = Matrix.Rotation(math.radians(el), 3, axis) @ rel
            pts.append(centre + rel)
            pts.append(("ortho", rel.normalized()))
    for z in json.loads((C.V2 / "camera_zones.json").read_text(encoding="utf-8")):
        p = Vector(z["location"])
        pts.append(p)
        for d in ((0.3, 0, 0), (-0.3, 0, 0), (0, 0.3, 0), (0, -0.3, 0), (0, 0, 0.25), (0, 0, -0.25)):
            pts.append(p + Vector(d))
    return pts


def room_shell_face(f):
    """Interior wall surface face (on x=0 facing +X or y=0 facing +Y); props must never hide it."""
    c = f.calc_center_median()
    n = f.normal
    if not (0.0 <= c.z <= L.H + 0.002):
        return False
    on_desk = abs(c.x) <= 0.003 and n.x > 0.95 and -0.003 <= c.y <= L.W + 0.003
    on_window = abs(c.y) <= 0.003 and n.y > 0.95 and -0.003 <= c.x <= L.D + 0.003
    return on_desk or on_window


def face_samples(f, area):
    """Occlusion sample points. Small faces keep centre+corners; larger faces get a grid so
    a big wall face partly hidden by furniture cannot lose its visible sliver."""
    c = f.calc_center_median()
    verts = [v.co.copy() for v in f.verts]
    if area < CULL_GRID_AREA:
        return [c] + [c.lerp(v, 0.85) for v in verts[:8]]
    pts = [c]
    step = math.sqrt(area / CULL_GRID_N)
    for i, a in enumerate(verts):
        b = verts[(i + 1) % len(verts)]
        tri_area = (a - c).cross(b - c).length * 0.5
        k = max(2, int(math.ceil(math.sqrt(max(tri_area, 1e-9) * 2.0) / step)))
        for u in range(1, k):
            for v in range(1, k - u):
                w = k - u - v
                pts.append((c * w + a * u + b * v) / k)
    return pts


def cull(objs, views):
    """Delete faces whose both sides face away from every viewpoint or are hidden behind other statics.

    Every exported material is double-sided, so a surface visible from its back counts as seen.
    """
    verts, polys, off = [], [], 0
    for o in objs:
        # A spinning prop moves in the browser, so it must not hide other faces from culling.
        if o.get("spin"):
            continue
        me = o.data
        mat = me.materials[0] if me.materials else None
        if mat and (is_ghost(mat) or mat.name == "MonitorBacklight"):
            continue  # transparent or emitter surfaces do not block views of the geometry behind them
        verts += [v.co.copy() for v in me.vertices]
        polys += [tuple(i + off for i in p.vertices) for p in me.polygons]
        off += len(me.vertices)
    bvh = BVHTree.FromPolygons(verts, polys, epsilon=0.0)
    persp = np.array([tuple(v) for v in views if not isinstance(v, tuple)])
    ortho = np.array([tuple(v[1]) for v in views if isinstance(v, tuple)])
    removed = kept = shell = 0
    for o in objs:
        mat = o.data.materials[0] if o.data.materials else None
        if mat and mat.name == "MonitorBacklight":
            continue  # faces the wall on purpose; the runtime needs the emitter surface
        if o.get("spin"):
            continue  # the bonsai rotates in the browser, so all of its faces must stay
        if o.name.startswith("tmp_Desk_PanelL"):
            continue  # left desk leg blocks the corner LED bar during the bake; keep its side/back faces closed
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        n = len(bm.faces)
        cen = np.array([tuple(f.calc_center_median()) for f in bm.faces]).reshape(n, 3)
        nor = np.array([tuple(f.normal) for f in bm.faces]).reshape(n, 3)
        to_p = persp[None, :, :] - cen[:, None, :]
        to_p /= np.linalg.norm(to_p, axis=2, keepdims=True) + 1e-9
        facing_p = np.abs(np.einsum("fvk,fk->fv", to_p, nor)) > BACKFACE_TOL
        facing_o = np.abs(nor @ ortho.T) > BACKFACE_TOL
        kill = []
        for i, f in enumerate(bm.faces):
            if not facing_p[i].any() and not facing_o[i].any():
                kill.append(f)
                continue
            if f.calc_area() < CULL_AREA:
                continue
            if room_shell_face(f):
                shell += 1
                continue  # interior wall face: keep even where furniture hides it from all cameras
            nv = Vector(nor[i])
            c = Vector(cen[i])
            samples = face_samples(f, f.calc_area())
            cams = [Vector(persp[j]) for j in np.nonzero(facing_p[i])[0]]
            dirs = [Vector(ortho[j]) for j in np.nonzero(facing_o[i])[0]]
            seen = False
            for s in samples:
                for side in (1.0, -1.0):
                    org = s + nv * (0.002 * side)
                    rays = [((p - org).normalized(), (p - org).length) for p in cams] + [(d, 40.0) for d in dirs]
                    for d, dist in rays:
                        if bvh.ray_cast(org, d, dist)[0] is None:
                            seen = True
                            break
                    if seen:
                        break
                if seen:
                    break
            if not seen:
                kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context="FACES")
        removed += len(kill)
        kept += len(bm.faces)
        bm.to_mesh(o.data)
        bm.free()
    if shell < 2:
        raise RuntimeError(f"cull: expected room wall surface faces, found {shell}")
    print(f"cull: removed {removed} faces, kept {kept} (room wall faces kept {shell})")


# ---------------------------------------------------------------- statics

def split_by_material(ob):
    """One object per used material slot (the source object is consumed)."""
    me = ob.data
    used = sorted({p.material_index for p in me.polygons})
    if len(used) <= 1:
        mat = me.materials[used[0]] if used and me.materials else None
        me.materials.clear()
        me.materials.append(mat)
        for p in me.polygons:
            p.material_index = 0
        return [ob]
    out = []
    for mi in used:
        part = ob.copy()
        part.data = me.copy()
        bpy.context.scene.collection.objects.link(part)
        bm = bmesh.new()
        bm.from_mesh(part.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != mi], context="FACES")
        for f in bm.faces:
            f.material_index = 0
        bm.to_mesh(part.data)
        bm.free()
        mat = me.materials[mi]
        part.data.materials.clear()
        part.data.materials.append(mat)
        out.append(part)
    bpy.data.objects.remove(ob)
    return out


HL_KEYS = {
    "PROP_dj": "dj", "STANDIN_dj": "dj",
    "PROP_headphones": "headphones", "STANDIN_headphones": "headphones", "HP_Stand": "headphones",
    "PROP_pi": "pi", "STANDIN_pi": "pi", "PI_Easel": "pi",
    "PROP_boardgame": "betrayal",
    "Game_Tsuro": "tsuro",
    "Game_ExitCabin": "exit_cabin",
    "Game_ExitPharaoh": "exit_pharaoh",
    "Game_ExitAdvent": "exit_advent",
}


def highlight_key(root, ob):
    """Interactive static prop group driven by the runtime's hover/pulse green tint, or None."""
    if ob.name.startswith("Cred_") or root.name.startswith("Cred_"):
        return "shelf"
    if root.name.startswith("Frame_"):
        rest = root.name[len("Frame_"):]
        for suffix in ("_Mat", "_Back", "_L", "_R", "_T", "_B"):
            if rest.endswith(suffix):
                rest = rest[:-len(suffix)]
                break
        return f"frame_{rest}"
    if root.name == "PROP_clock" or root.name.startswith("PROP_clock."):
        return "clock"
    if ob.name.startswith("Calendar_") or root.name.startswith("Calendar_"):
        return "calendar"
    for prefix, key in HL_KEYS.items():
        if root.name == prefix or root.name.startswith(prefix + "."):
            return key
    return None


def build_statics(skip):
    sources = [o for o in bpy.data.objects if o.type == "MESH" and o not in skip and not dropped(o)
               and not o.name.startswith("DYN_") and not o.hide_render and len(o.data.polygons)]
    pieces = []
    for o in sources:
        root = top_root(o)
        group = C.zone_of(root.name) or C.zone_of(o.name) or "room"
        bonsai = root.name.startswith(("PROP_bonsai", "STANDIN_bonsai"))
        hl = highlight_key(root, o)
        spin = "bonsai" if bonsai else ""
        for part in split_by_material(applied_copy(o, f"tmp_{o.name}", no_custom=bonsai)):
            part["group"] = group
            if hl:
                part["hl"] = hl
            if spin:
                part["spin"] = spin
            if bonsai:
                part["atlas"] = "plant"
            elif root.name.startswith(("PROP_", "STANDIN_")):
                part["atlas"] = "props"
            pieces.append(part)
    return pieces


def merge(pieces):
    buckets = {}
    for p in pieces:
        if not len(p.data.polygons):
            bpy.data.objects.remove(p)
            continue
        mat = p.data.materials[0]
        hl = p.get("hl") or ""
        spin = p.get("spin") or ""
        buckets.setdefault((p["group"], mat.name if mat else "None", hl, spin), []).append(p)
    out, names = [], set()
    for (group, mname, hl, spin), objs in sorted(buckets.items()):
        prefix = ("HL" + C.safe(hl) + "_" if hl else "") + ("SPIN" + C.safe(spin) + "_" if spin else "")
        name = f"S_{group}_{prefix}{C.safe(mname)}"
        while name in names:
            name += "x"
        names.add(name)
        hint = objs[0].get("atlas")
        ob = join(objs, name)
        mat = ob.data.materials[0]
        spec = tiled_spec(mat)
        if spec:
            box_uv(ob, *spec)
        ob["group"] = group
        if hl:
            ob["hl"] = hl
        if spin:
            ob["spin"] = spin
            # Pivot in the three.js scene frame: base centre on the plinth top.
            ob["pivot"] = [round(L.BONSAI["x"], 4), round(L.DESK["h"] + L.BONSAI_BASE["h"], 4),
                           round(-L.BONSAI["y"], 4)]
        ob["lm"] = C.atlas_for(group, mname) if group != "room" or not hint else hint
        if is_ghost(mat) or mname == "MonitorBacklight":
            ob["ghost"] = True
        out.append(ob)
    return out


# ---------------------------------------------------------------- lightmap UVs

def area(ob):
    return sum(p.area for p in ob.data.polygons)


def lightmap_uvs(statics):
    atlases = {}
    for ob in statics:
        atlases.setdefault(ob["lm"], []).append(ob)
    ts = bpy.context.scene.tool_settings
    ts.use_uv_select_sync = True
    meta = {}
    for atlas, objs in atlases.items():
        cfg = C.ATLASES[atlas]
        a = sum(area(o) for o in objs)
        want = math.sqrt(a / 0.6) * cfg["density"]
        res = int(min(cfg["max"], max(cfg.get("min", 256), 2 ** math.ceil(math.log2(max(want, 1))))))
        for o in objs:
            me = o.data
            lm = me.uv_layers.new(name=C.LM_UV)
            me.uv_layers.active = lm
            me.uv_layers[C.UV0].active_render = True
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.dissolve_degenerate(threshold=1e-6)
        bpy.ops.mesh.select_all(action="SELECT")
        if cfg.get("method") == "lightmap_pack":
            bpy.ops.uv.lightmap_pack(PREF_CONTEXT="ALL_FACES", PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False,
                                     PREF_BOX_DIV=12, PREF_MARGIN_DIV=cfg.get("margin_div", 0.2))
        else:
            bpy.ops.uv.smart_project(angle_limit=math.radians(cfg["angle"]), island_margin=0.0, area_weight=0.0,
                                     correct_aspect=True, scale_to_bounds=False)
            bpy.ops.uv.select_all(action="SELECT")
            bpy.ops.uv.average_islands_scale()
            bpy.ops.uv.pack_islands(rotate=cfg.get("rotate", True), margin_method="FRACTION", margin=cfg["pad"] / res,
                                    shape_method=cfg.get("shape", "CONCAVE"))
        bpy.ops.object.mode_set(mode="OBJECT")
        cover = sum(uv_area(o) for o in objs)
        density = res * math.sqrt(cover / a) if a else 0
        meta[atlas] = {"res": res, "pad_px": cfg["pad"], "area_m2": round(a, 3), "uv_coverage": round(cover, 3),
                       "texels_per_m": round(density), "objects": [o.name for o in objs]}
        print(f"atlas {atlas}: {len(objs)} meshes, {a:.2f} m2, {res} px, coverage {cover:.2f}, {density:.0f} px/m")
    return meta


def uv_area(ob):
    me = ob.data
    uv = np.zeros(len(me.loops) * 2)
    me.uv_layers[C.LM_UV].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    tot = 0.0
    for p in me.polygons:
        x, y = uv[p.loop_start:p.loop_start + p.loop_total].T
        tot += 0.5 * abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1)))
    return tot


def world_bounds(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        eo = o.evaluated_get(dg)
        pts += [o.matrix_world @ v.co for v in eo.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def hit_empty(name, loc, rot, size):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "CUBE"
    bpy.context.scene.collection.objects.link(e)
    e.matrix_world = Matrix.Translation(loc) @ rot
    e["hit"] = True
    e["size"] = [float(f"{v:.4f}") for v in size]


def add_hits():
    """Hit empties for the runtime click targets (RUNTIME_CONTRACT.md 'Hit markers')."""
    # Wall frames and clock: local +Z out of the desk wall (+X), +Y up, +X the viewer's right.
    x0 = 0.005
    body_lo, body_hi = world_bounds([bpy.data.objects["wall_clock"]])
    hit_empty("HIT_clock", (body_lo + body_hi) / 2, WALL_FRAME,
              (body_hi.y - body_lo.y, body_hi.z - body_lo.z, body_hi.x - body_lo.x))
    for f in L.FRAMES:
        depth = L.FRAME_DEPTH
        centre = Vector((x0 + depth / 2, f["y"], f["z"]))
        hit_empty(f"HIT_showcase_{f['id']}", centre, WALL_FRAME, (f["w"], f["h"], depth))
    # DJ deck and Betrayal box: local +Z is their top face (+Y in three.js), +X is along the room, +Y depth.
    up = Matrix.Rotation(-math.pi / 2, 4, "X")
    dj = [c for c in bpy.data.objects["PROP_dj"].children_recursive if c.type == "MESH" and not c.hide_render]
    lo, hi = world_bounds(dj)
    hit_empty("HIT_dj", (lo + hi) / 2, up, (hi.x - lo.x, hi.y - lo.y, hi.z - lo.z))
    root = bpy.data.objects["PROP_boardgame"]
    box = [bpy.data.objects[n] for n in ("Game_Box", "Game_Lid")]
    if L.BOARDGAME.get("upright"):
        lo, hi = world_bounds(box)
        hit_empty("HIT_betrayal", (lo + hi) / 2, up, (hi.x - lo.x, hi.y - lo.y, hi.z - lo.z))
    else:
        inv = root.matrix_world.inverted()
        dg = bpy.context.evaluated_depsgraph_get()
        local_pts = []
        for o in box:
            eo = o.evaluated_get(dg)
            local_pts += [inv @ (o.matrix_world @ v.co) for v in eo.data.vertices]
        blo = Vector((min(p.x for p in local_pts), min(p.y for p in local_pts), min(p.z for p in local_pts)))
        bhi = Vector((max(p.x for p in local_pts), max(p.y for p in local_pts), max(p.z for p in local_pts)))
        centre = root.matrix_world @ ((blo + bhi) / 2)
        rot = root.matrix_world.to_quaternion().to_matrix().to_4x4() @ up
        hit_empty("HIT_betrayal", centre, rot, (bhi.x - blo.x, bhi.y - blo.y, bhi.z - blo.z))
    # Headphones on their stand: combined bounds of the imported headphones and the modelled stand.
    hp = [c for c in bpy.data.objects["PROP_headphones"].children_recursive if c.type == "MESH" and not c.hide_render]
    stand = bpy.data.objects.get("HP_Stand")
    if stand is not None:
        hp += [c for c in stand.children_recursive if c.type == "MESH" and not c.hide_render]
    lo, hi = world_bounds(hp)
    hit_empty("HIT_headphones", (lo + hi) / 2, up, (hi.x - lo.x, hi.y - lo.y, hi.z - lo.z))
    # The whole credenza cabinet volume (body, divider and shelves; excludes the top oak riser).
    creds = [o for o in bpy.data.objects if o.name.startswith("Cred_") and not o.name.startswith("Cred_Riser")
             and o.type == "MESH" and not o.hide_render]
    lo, hi = world_bounds(creds)
    hit_empty("HIT_playground_shelf", (lo + hi) / 2, up, (hi.x - lo.x, hi.y - lo.y, hi.z - lo.z))
    # Raspberry Pi on its acrylic easel (the easel root contains the Pi prop).
    pi_root = bpy.data.objects.get("PI_Easel") or bpy.data.objects.get("PROP_pi")
    pi = [c for c in pi_root.children_recursive if c.type == "MESH" and not c.hide_render]
    if pi_root.type == "MESH":
        pi.append(pi_root)
    lo, hi = world_bounds(pi)
    hit_empty("HIT_pi", (lo + hi) / 2, up, (hi.x - lo.x, hi.y - lo.y, hi.z - lo.z))
    # Shelf board-game boxes (Tsuro, the two small EXIT boxes, the Advent Calendar): local +Z up.
    for hit_name, obj_name, is_upright in (
        ("HIT_tsuro", "Game_Tsuro", L.TSORU.get("upright", False)),
        ("HIT_exit_cabin", "Game_ExitCabin", False),
        ("HIT_exit_pharaoh", "Game_ExitPharaoh", False),
        ("HIT_exit_advent", "Game_ExitAdvent", L.EXIT_ADVENT.get("upright", False)),
    ):
        obj = bpy.data.objects[obj_name]
        bpy.context.view_layer.update()
        if is_upright:
            lo, hi = world_bounds([obj])
            hit_empty(hit_name, (lo + hi) / 2, up, (hi.x - lo.x, hi.y - lo.y, hi.z - lo.z))
        else:
            pts = [v.co.copy() for v in obj.data.vertices]
            blo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
            bhi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
            centre = obj.matrix_world @ ((blo + bhi) / 2)
            rot = obj.matrix_world.to_quaternion().to_matrix().to_4x4() @ up
            hit_empty(hit_name, centre, rot, (bhi.x - blo.x, bhi.y - blo.y, bhi.z - blo.z))
    for e in (o for o in bpy.data.objects if o.name.startswith("HIT_")):
        print("hit", e.name, tuple(round(c, 4) for c in e.matrix_world.translation),
              tuple(round(c, 4) for c in e["size"]))


def validate_room(statics):
    """Fail prepare if the visible plaster shell lost faces or kept smoothed flat-box normals."""
    plaster = next((o for o in statics if o.name == "S_room_Plaster"), None)
    if plaster is None:
        raise RuntimeError("validate_room: S_room_Plaster missing")
    me = plaster.data
    me.update()
    faces = []
    for p in me.polygons:
        if len(p.vertices) < 3:
            continue
        vs = [plaster.matrix_world @ me.vertices[i].co for i in p.vertices]
        lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
        hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
        faces.append((Vector(p.normal), lo, hi))
    w = L.WINDOW
    points = [(0.0, y, z, "x") for y in (0.25, L.W * 0.5, L.W - 0.25) for z in (0.4, 1.35, 2.2)]
    points += [
        (w["x0"] * 0.5, 0.0, 1.4, "y"),
        ((w["x1"] + L.D) * 0.5, 0.0, 1.4, "y"),
        ((w["x0"] + w["x1"]) * 0.5, 0.0, w["z0"] * 0.5, "y"),
        ((w["x0"] + w["x1"]) * 0.5, 0.0, (w["z1"] + L.H) * 0.5, "y"),
    ]
    for x, y, z, axis in points:
        covered = False
        for n, lo, hi in faces:
            if axis == "x":
                ok = n.x > 0.99 and abs(lo.x) < 0.003 and abs(hi.x) < 0.003 and lo.y <= y <= hi.y and lo.z <= z <= hi.z
            else:
                ok = n.y > 0.99 and abs(lo.y) < 0.003 and abs(hi.y) < 0.003 and lo.x <= x <= hi.x and lo.z <= z <= hi.z
            if ok:
                covered = True
                break
        if not covered:
            raise RuntimeError(f"validate_room: missing plaster wall face at {(x, y, z)} facing {axis}")
    for o in statics:
        mat = o.data.materials[0] if o.data.materials else None
        if o.get("group") != "room" or mat is None or mat.name not in ("Plaster", "WallCore", "WallSkin"):
            continue
        m = o.data
        m.update()
        for p in m.polygons:
            if p.area < 0.05:
                continue
            if any(p.normal.dot(m.corner_normals[li].vector) < 0.999 for li in p.loop_indices):
                raise RuntimeError(f"validate_room: {o.name} face {p.index} has a smoothed corner normal")


def main():
    sys.path.insert(0, str(C.V2))
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.hide_render:
            bpy.data.objects.remove(o)
    add_monitor_backlight()
    decimate_props()
    used = build_movers()
    pieces = build_statics(used)
    add_hits()
    for o in used:
        bpy.data.objects.remove(o)
    # originals of the statics are now copied; remove every source mesh and empty that is not kept
    keep = set(pieces) | {o for o in bpy.data.objects if o.name.startswith(("DYN_", "HIT_"))}
    for o in list(bpy.data.objects):
        if o in keep or o.type in ("LIGHT", "CAMERA") or dropped(o):
            continue
        bpy.data.objects.remove(o)
    cull([p for p in pieces], viewpoints())
    statics = merge(pieces)
    validate_room(statics)
    meta = lightmap_uvs(statics)
    movers = [o.name for o in bpy.data.objects if o.name.startswith("DYN_")]
    tri = {o.name: tris(o) for o in statics + [bpy.data.objects[m] for m in movers]}
    C.save_meta({"atlases": meta, "movers": movers, "triangles": tri})
    C.WORK.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(C.PREPARED), compress=True)
    print("saved", C.PREPARED, "statics", len(statics), "movers", len(movers), "tris", sum(tri.values()))


if __name__ == "__main__":
    main()
