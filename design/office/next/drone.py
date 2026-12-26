"""The visitor's drone, modelled from code: one smooth shell with four holes, a mint line and a headlight.

Frame: metres, forward = +Y, up = +Z, origin at the centre of the rotor plane. The GLB export turns that into
three.js forward = -Z, up = +Y. The rotors are the empties ROTOR_<fl|fr|bl|br> (custom property `spin`: 1 or
-1), and the empty LAMP sits in the headlight and points along the beam.

  blender -b --factory-startup --python-exit-code 1 --python design/office/next/drone.py

writes static/models/world/drone.glb: decimated, with the smooth normals of the full mesh and its ambient
occlusion as vertex colours.
"""

import math
import pathlib
import subprocess
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import sdf as S  # noqa: E402

OUT = HERE.parents[2] / "static" / "models" / "world" / "drone.glb"
GLTF_TRANSFORM = "npx -y @gltf-transform/cli@4.5.1"
# Triangles after decimation; everything else is exported as modelled.
TRIS = {"Shell": 26000, "EdgeLight": 5200, "Canopy": 2600, "TailWindow": 500}

MINT = (0.0185, 0.539, 0.352)
WARM = (1.0, 0.56, 0.20)
CORNERS = {"fl": (-1, 1), "fr": (1, 1), "bl": (-1, -1), "br": (1, -1)}
VOXEL = 0.00035


# ---------------------------------------------------------------- materials

def _mat(name, rgb, rough, metal=0.0, coat=0.0, emit=None, strength=0.0, alpha=1.0, transmission=0.0, ior=1.5):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.06
    b.inputs["Alpha"].default_value = alpha
    b.inputs["Transmission Weight"].default_value = transmission
    b.inputs["IOR"].default_value = ior
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m


def materials():
    return {
        "white": _mat("DroneShell", (0.80, 0.80, 0.78), 0.34, coat=0.6),
        "black": _mat("DroneBlack", (0.012, 0.013, 0.014), 0.32, coat=0.4),
        "visor": _mat("DroneVisor", (0.004, 0.005, 0.006), 0.05, coat=1.0),
        "steel": _mat("DroneSteel", (0.72, 0.73, 0.75), 0.24, metal=1.0),
        "blade": _mat("DroneBlade", (0.75, 0.80, 0.79), 0.35, alpha=0.5),
        "mint": _mat("DroneMint", (0.02, 0.25, 0.17), 0.3, emit=MINT, strength=7.0),
        "lamp": _mat("DroneLamp", (1.0, 0.8, 0.5), 0.2, emit=WARM, strength=11.0),
        "lens": _mat("DroneGlass", (1.0, 0.97, 0.92), 0.02, transmission=1.0, ior=1.3),
    }


# ---------------------------------------------------------------- mesh helpers

def _obj(name, me, mat, coll, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, me)
    if mat:
        me.materials.append(mat)
    ob.location = loc
    coll.objects.link(ob)
    return ob


def lathe(name, profile, mat, coll, loc=(0, 0, 0), rot=None, steps=72):
    """Revolve (radius, height) points around local +Z."""
    bm = bmesh.new()
    rings = []
    for r, h in profile:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, h))])
        else:
            rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), h))
                          for a in (2 * math.pi * i / steps for i in range(steps))])
    for a, b in zip(rings, rings[1:]):
        for i in range(steps):
            j = (i + 1) % steps
            if len(a) == 1 and len(b) == 1:
                break
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(38))
    ob = _obj(name, me, mat, coll, loc)
    if rot is not None:
        ob.rotation_euler = rot
    return ob


def rod(name, a, b, r, mat, coll, sides=12):
    a, b = Vector(a), Vector(b)
    ob = lathe(name, [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], mat, coll, a, steps=sides)
    ob.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    return ob


def rotor(name, blades, radius, chord, hub_r, spin, mats, coll, loc):
    """Hub plus twisted blades in one object that spins around its local +Z."""
    root = bpy.data.objects.new(name, None)
    root.location = loc
    coll.objects.link(root)
    bm = bmesh.new()
    nr, nc = 18, 7
    for b in range(blades):
        turn = Matrix.Rotation(2 * math.pi * b / blades, 3, "Z")
        rows = []
        for i in range(nr):
            t = i / (nr - 1)
            r = hub_r * 0.7 + (radius - hub_r * 0.7) * t
            c = chord * (0.55 + 1.35 * t * (1 - t) + 0.25 * (1 - t)) * (1 - max(0, t - 0.9) * 5.0)
            pitch = math.radians(34 - 22 * t) * spin
            sweep = 0.12 * chord * math.sin(t * math.pi) * spin
            row = []
            for k in range(nc):
                u = k / (nc - 1) - 0.5
                x = u * c * math.cos(pitch) + sweep
                z = u * c * math.sin(pitch) + 0.10 * c * (0.25 - u * u)
                row.append(bm.verts.new(turn @ Vector((x, r, z))))
            rows.append(row)
        for i in range(nr - 1):
            for k in range(nc - 1):
                bm.faces.new((rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]))
    me = bpy.data.meshes.new(f"{name}_Blades")
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    ob = _obj(f"{name}_Blades", me, mats["blade"], coll)
    ob.parent = root
    sol = ob.modifiers.new("Solid", "SOLIDIFY")
    sol.thickness = 0.0005
    hub = lathe(f"{name}_Hub", [(0, -0.0022), (hub_r, -0.0022), (hub_r, 0.0008), (hub_r * 0.82, 0.0024),
                                (hub_r * 0.4, 0.0033), (0, 0.0035)], mats["white"], coll)
    hub.parent = root
    root["spin"] = spin
    return root


def lamp(coll, loc, aim):
    e = bpy.data.objects.new("LAMP", None)
    e.empty_display_size = 0.02
    e.location = loc
    e.rotation_euler = Vector(aim).to_track_quat("-Z", "Y").to_euler()
    coll.objects.link(e)
    return e


# ---------------------------------------------------------------- the drone

def model(m, coll):
    """One smooth shell with four holes, a light line around its edge and a big headlight."""
    cx, cy, R = 0.0370, 0.0365, 0.0262

    def hull(p):
        q = (np.abs(p[0]), np.abs(p[1]), p[2])
        lobes = S.ellipsoid(q, (cx, cy, 0.0), (0.0345, 0.0345, 0.0088))
        spine = S.ellipsoid(p, (0, 0.004, 0.0030), (0.0265, 0.0640, 0.0150))
        return S.smin(lobes, spine, 0.016)

    def cut(p):
        q = (np.abs(p[0]), np.abs(p[1]), p[2])
        d = S.smax(hull(p), -S.cylinder(q, (cx, cy, 0), R, 0.05), 0.0052)
        return S.smax(d, -S.cylinder(p, (0, 0.0660, 0.0030), 0.0108, 0.0085, 0.001, axis=1), 0.0014)

    def outer(p):
        """Outside the rotor holes: the light line runs only around the outer edge."""
        q = (np.abs(p[0]), np.abs(p[1]), p[2])
        return -(S.cylinder(q, (cx, cy, 0), R + 0.0042, 0.05))

    def band(p):
        return np.abs(p[2]) - 0.00085

    def shell(p):
        slot = np.maximum(np.maximum(band(p) - 0.0002, -(hull(p) + 0.0013)), outer(p))
        return S.smax(cut(p), -slot, 0.0004)

    def line(p):
        return np.maximum(np.maximum(np.maximum(hull(p) + 0.00045, -(hull(p) + 0.0022)), band(p)),
                          np.maximum(outer(p), -S.cylinder(p, (0, 0.0660, 0.0030), 0.0125, 0.0100, axis=1)))

    lo, hi = (-0.076, -0.076, -0.018), (0.076, 0.076, 0.024)
    S.to_mesh("Shell", shell, lo, hi, VOXEL, m["white"], coll)
    S.to_mesh("EdgeLight", line, (-0.076, -0.076, -0.003), (0.076, 0.076, 0.003), VOXEL * 0.8, m["mint"], coll)

    def canopy(p):
        drop = S.smin(S.ellipsoid(p, (0, 0.018, 0.017), (0.0110, 0.0200, 0.0120)),
                      S.ellipsoid(p, (0, -0.006, 0.017), (0.0062, 0.0260, 0.0100)), 0.010)
        return S.smax(hull(p) - 0.0004, drop, 0.0012)
    S.to_mesh("Canopy", canopy, (-0.02, -0.045, 0.006), (0.02, 0.050, 0.024), VOXEL, m["visor"], coll)

    # a warm window in the tail, so the lamp also shows from behind
    def tail(p):
        slit = S.round_box(p, (0, -0.058, 0.0062), (0.0085, 0.02, 0.0016), 0.0015)
        return S.smax(hull(p) - 0.0005, slit, 0.0005)
    S.to_mesh("TailWindow", tail, (-0.012, -0.066, 0.002), (0.012, -0.042, 0.011), VOXEL * 0.7, m["lamp"], coll)

    for key, (sx, sy) in CORNERS.items():
        c = Vector((sx * cx, sy * cy, 0))
        for a in (45, 165, 285):
            a = a if sx * sy > 0 else 180 - a
            d = Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0))
            rod(f"Strut_{key}_{a}", c + d * 0.004 + Vector((0, 0, -0.0046)), c + d * (R + 0.002) + Vector((0, 0, -0.0030)),
                0.0010, m["black"], coll)
        lathe(f"Motor_{key}", [(0, -0.0074), (0.0044, -0.0074), (0.0052, -0.0062), (0.0052, -0.0014), (0, -0.0014)],
              m["black"], coll, c)
        rotor(f"ROTOR_{key}", 5, R - 0.0022, 0.0095, 0.0050, sx * sy, m, coll, c + Vector((0, 0, 0.0012)))

    y, z = 0.0590, 0.0030
    face = (-math.pi / 2, 0, 0)
    lathe("LampBezel", [(0.0103, -0.003), (0.0107, 0.0030), (0.0099, 0.0040), (0.0088, 0.0030), (0.0088, -0.003)],
          m["steel"], coll, (0, y, z), face)
    lathe("LampGlow", [(0, 0.0004), (0.0086, 0.0), (0.0088, -0.003), (0, -0.003)], m["lamp"], coll, (0, y, z), face)
    rings = [(0, 0.0052)]
    for i in range(1, 6):
        r = 0.0086 * i / 5
        rings += [(r - 0.0003, 0.0050 - 0.0006 * i), (r, 0.0043 - 0.0006 * i + 0.0009)]
    lathe("LampLens", rings + [(0.0087, 0.0006), (0, 0.0006)], m["lens"], coll, (0, y, z), face)
    lamp(coll, (0, y + 0.008, z), (0, 1, -0.30))


def build(coll):
    before = set(coll.objects)
    model(materials(), coll)
    root = bpy.data.objects.new("DRONE", None)
    coll.objects.link(root)
    for o in set(coll.objects) - before - {root}:
        if o.parent is None:
            o.parent = root
    return root


# ---------------------------------------------------------------- export

def apply_modifiers(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear()
    ob.data = me


def lighten(ob, tris):
    """Collapse to `tris`, then take the normals back from the full mesh, so the highlights stay smooth."""
    full = ob.copy()
    full.data = ob.data.copy()
    bpy.context.scene.collection.objects.link(full)
    dec = ob.modifiers.new("Dec", "DECIMATE")
    dec.ratio = tris / (2 * len(ob.data.polygons))
    apply_modifiers(ob)
    ob.data.shade_smooth()
    dt = ob.modifiers.new("Normals", "DATA_TRANSFER")
    dt.object = full
    dt.use_loop_data = True
    dt.data_types_loops = {"CUSTOM_NORMAL"}
    dt.loop_mapping = "POLYINTERP_NEAREST"
    apply_modifiers(ob)
    bpy.data.objects.remove(full)


def bake_occlusion(objs):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 96
    sc.world = sc.world or bpy.data.worlds.new("World")
    sc.world.light_settings.distance = 0.05
    sc.render.bake.target = "VERTEX_COLORS"
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        me = o.data
        for a in list(me.color_attributes):
            me.color_attributes.remove(a)
        me.color_attributes.active_color = me.color_attributes.new("AO", "BYTE_COLOR", "CORNER")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="AO")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    coll = bpy.data.collections.new("Drone")
    sc.collection.children.link(coll)
    build(coll)
    meshes = [o for o in coll.objects if o.type == "MESH"]
    for o in meshes:
        if o.name in TRIS:
            lighten(o, TRIS[o.name])
        else:
            apply_modifiers(o)
    # Spinning blades would leave a fixed shadow on the shell.
    blades = [o for o in meshes if o.name.endswith("_Blades")]
    for o in blades:
        o.hide_render = True
    bake_occlusion([o for o in meshes if o not in blades and not o.name.startswith(("Lamp", "EdgeLight", "TailWindow"))])
    # One mesh per material keeps the draw calls low; the rotors stay apart because they turn.
    by_mat = {}
    for o in meshes:
        if not o.parent.name.startswith("ROTOR_"):
            by_mat.setdefault(o.data.materials[0].name, []).append(o)
    for mat, same in by_mat.items():
        for o in bpy.data.objects:
            o.select_set(o in same)
        bpy.context.view_layer.objects.active = same[0]
        if len(same) > 1:
            bpy.ops.object.join()
        same[0].name = f"BODY_{mat}"
    raw = HERE / "work" / "drone_raw.glb"
    raw.parent.mkdir(exist_ok=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    for o in bpy.data.objects:
        o.hide_render = False
    bpy.ops.export_scene.gltf(
        filepath=str(raw), export_format="GLB", export_yup=True, export_apply=False, export_cameras=False,
        export_lights=False, export_animations=False, export_extras=True, export_texcoords=False,
        export_normals=True, export_materials="EXPORT", export_vertex_color="ACTIVE",
    )
    subprocess.run(f'{GLTF_TRANSFORM} meshopt "{raw}" "{OUT}" --quantize-normal 10', shell=True, check=True)
    tris = sum(len(p.vertices) - 2 for o in coll.objects if o.type == "MESH" for p in o.data.polygons)
    print("wrote", OUT, OUT.stat().st_size, "bytes,", tris, "triangles")


if __name__ == "__main__":
    main()
