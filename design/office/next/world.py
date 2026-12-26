import math
import os
import pathlib
import shutil
import sys

HERE = pathlib.Path(__file__).resolve().parent
V2 = HERE.parent / "v2"
WORK = HERE / "work"
os.environ["OFFICE_BAKE_WORK"] = str(WORK)
sys.path[:0] = [str(HERE), str(V2), str(V2 / "bake")]

import bmesh  # noqa: E402
import bpy  # noqa: E402
import charts  # noqa: E402
import common as C  # noqa: E402
import layout as L  # noqa: E402
import part as parts  # noqa: E402
from parts import bonsai, room_backs, room_tiles  # noqa: E402
from mathutils import Vector  # noqa: E402

_LOWER = {"techcrunch": {"y": 0.49, "z": 1.55}, "coolcompanies": {"y": 1.006, "z": 1.55}}
L.FRAMES = [{**f, **_LOWER.get(f["id"], {})} for f in L.FRAMES if f["id"] != "techalley"]

BUILT = WORK / "built.blend"
OUT = pathlib.Path(os.environ.get("OFFICE_WORLD_OUT", C.REPO / "static" / "models" / "world")).resolve()
PARTS = ("back", "balcony")
FILES = {"office": "world", "back": "back", "balcony": "balcony"}
DEPTH = 4.49
GOAL = {"x": 2.68, "y_mouth": 0.406, "y_back": 0.026, "y_wall": 0.012, "z_wall": 0.50, "w": 0.84, "h": 0.455, "r": 0.011}
GALLERY = {"x": 0.58, "y0": 0.42, "y1": 2.34, "z": 2.63}
HEADPHONES_TURN = -90

C.OUT = OUT
C.TRI_BUDGET = {
    "PROP_mouse": 9000, "PROP_keyboard": 13000, "PROP_headphones": 17500,
    "PROP_dj": 26500, "PROP_die": 2400, "PROP_clip": 4000, "PROP_ball": 9000, "PROP_pi": 6900,
    "PROP_dragonball": 4100, "PROP_clock": 3700, "PROP_gamepad": 14000,
}
C.ATLASES = {
    "room": {"density": 400, "max": 2048, "angle": 80, "pad": 6},
    "far": {"density": 200, "max": 1024, "angle": 80, "pad": 4},
    "furniture": {"density": 700, "max": 2048, "angle": 80, "pad": 6},
    "wall": {"density": 900, "max": 1024, "angle": 70, "pad": 3},
    "props": {"density": 900, "max": 2048, "angle": 66, "pad": 2},
    "movers": {"density": 900, "max": 1024, "angle": 66, "pad": 3},
    "back": {"density": 700, "max": 2048, "angle": 66, "pad": 3},
    "books": {"density": 900, "max": 1024, "angle": 66, "pad": 3},
    "balcony": {"density": 500, "max": 2048, "angle": 66, "pad": 3},
}
FAR = "Far"
_v2_atlas_for = C.atlas_for


def atlas_for(group, material):
    if group in PARTS:
        return group
    return "far" if material.endswith(FAR) else _v2_atlas_for(group, material)


C.atlas_for = atlas_for
RESTING = ("DYN_binder_", "DYN_engcard_", "DYN_pincard_", "DYN_die", "DYN_calendar_page", "DYN_book_", "DYN_frame_")
NO_SHADOW = ("DYN_die", "DYN_pincard_", "DYN_calendar_page")
UNBAKED = ("DYN_ball", "DYN_badge", "DYN_lanyard", "DYN_clock_", "DYN_dragonball", "DYN_robot")


SASH_UP = 0.735
SUN_OUTDOORS = 5.0


def part_modules():
    import importlib
    return {name: importlib.import_module(f"parts.{name}") for name in PARTS}


def part_of(name):
    o = bpy.data.objects.get(name)
    while o:
        if o.get("part"):
            return o["part"]
        o = o.parent
    return None


def far_copy(mat):
    m = mat.copy()
    m.name = mat.name + FAR
    return m


def tube(name, pts, r, mat, coll, sides=12, closed=False):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = max(1, sides // 4)
    cu.use_fill_caps = True
    sp = cu.splines.new("NURBS" if not closed else "POLY")
    sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (*co, 1)
    sp.use_endpoint_u = True
    sp.order_u = 3
    sp.resolution_u = 6
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    me.materials.clear()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    out = bpy.data.objects.new(name, me)
    coll.objects.link(out)
    return out


def bar(name, a, b, r, mat, coll, sides=16):
    a, b = Vector(a), Vector(b)
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=(b - a).length)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(40))
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    ob.location = (a + b) / 2
    ob.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    coll.objects.link(ob)
    return ob


def close_room(B, room):
    box = B.box
    H, W, T, zb = L.H, L.W, 0.12, -L.PLANK
    plaster = bpy.data.materials["Plaster"]
    white = bpy.data.materials["TrimWhite"]
    skin = bpy.data.materials["WallSkin"]
    pf, of, sf, tf = (far_copy(m) for m in (plaster, bpy.data.materials["OakPlanks"], skin, white))
    for o in room.objects:
        if o.name == "Planks" or o.name.startswith(("DeskWall_", "WindowWall")):
            for m in list(o.modifiers):
                o.modifiers.remove(m)
            for p in o.data.polygons:
                p.use_smooth = False
    box("Far_Planks", L.D, DEPTH, 0.0, W, zb, 0.0, of, room, bevel=0)
    box("Far_WindowWall", L.D, DEPTH, -L.T_INNER, 0.0, zb, H, pf, room, bevel=0)
    box("Far_WindowWallSkin", L.D, DEPTH, -L.T, -L.T_INNER, zb, H, sf, room, bevel=0)
    box("Near_RightWall", 0.0, L.D, W, W + T, zb, H, plaster, room, bevel=0)
    box("Far_RightWall", L.D, DEPTH, W, W + T, zb, H, pf, room, bevel=0)
    box("Far_EndWall", DEPTH, DEPTH + T, 0.0, W, zb, H, pf, room, bevel=0)
    box("Near_Ceiling", 0.0, L.D, 0.0, W, H, H + T, plaster, room, bevel=0)
    box("Far_Ceiling", L.D, DEPTH, 0.0, W, H, H + T, pf, room, bevel=0)
    sk_h, sk_t = 0.085, 0.016
    box("Skirting_Right", sk_t, L.D, W - sk_t, W, 0.0, sk_h, white, room, bevel=0.003)
    box("Far_Skirting_Right", L.D, DEPTH, W - sk_t, W, 0.0, sk_h, tf, room, bevel=0)
    box("Far_Skirting_Window", L.D, DEPTH, 0.0, sk_t, 0.0, sk_h, tf, room, bevel=0)
    box("Far_Skirting_End", DEPTH - sk_t, DEPTH, sk_t, W - sk_t, 0.0, sk_h, tf, room, bevel=0.003)
    for name, x0, x1, y0, y1, m in (
        ("Cove_Desk", 0.0, 0.022, 0.0, W, white), ("Cove_Right", 0.0, L.D, W - 0.022, W, white),
        ("Cove_Window", 0.0, L.D, 0.0, 0.022, white), ("Far_Cove_Right", L.D, DEPTH, W - 0.022, W, tf),
        ("Far_Cove_Window", L.D, DEPTH, 0.0, 0.022, tf), ("Far_Cove_End", DEPTH - 0.022, DEPTH, 0.0, W, tf),
    ):
        box(name, x0, x1, y0, y1, H - 0.030, H, m, room, bevel=0.004)


def add_goal(B, coll):
    g = GOAL
    white = B.simple("GoalWhite", (0.86, 0.87, 0.86), rough=0.28)
    x0, x1, ym, yb, h, r = g["x"] - g["w"] / 2, g["x"] + g["w"] / 2, g["y_mouth"], g["y_back"], g["h"], g["r"]
    yw, zw = g["y_wall"], g["z_wall"]
    for tag, x in (("L", x0), ("R", x1)):
        bar(f"Goal_Post{tag}", (x, ym, 0.0), (x, ym, h), r, white, coll)
        bar(f"Goal_Base{tag}", (x, ym, r * 0.7), (x, yb, r * 0.7), r * 0.7, white, coll)
        bar(f"Goal_Stay{tag}", (x, ym, h), (x, yw, zw), r * 0.55, white, coll)
        bar(f"Goal_Back{tag}", (x, yw, zw), (x, yb, r * 0.7), r * 0.55, white, coll)
        me = bpy.data.meshes.new("Goal_Joint")
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=r * 1.02)
        bm.to_mesh(me)
        bm.free()
        me.shade_smooth()
        me.materials.append(white)
        ob = bpy.data.objects.new(f"Goal_Joint{tag}", me)
        ob.location = (x, ym, h)
        coll.objects.link(ob)
    bar("Goal_Crossbar", (x0, ym, h), (x1, ym, h), r, white, coll)
    bar("Goal_BaseBack", (x0, yb, r * 0.7), (x1, yb, r * 0.7), r * 0.7, white, coll)
    bar("Goal_StayBack", (x0, yw, zw), (x1, yw, zw), r * 0.45, white, coll)


def add_cables(B, coll):
    tray = B.simple("TraySteel", (0.10, 0.105, 0.11), rough=0.42, metal=0.35)
    rubber = B.simple("CableBlack", (0.016, 0.016, 0.018), rough=0.5)
    white = B.simple("StripWhite", (0.78, 0.78, 0.76), rough=0.4)
    box, z = B.box, 0.600
    x0, x1, y0, y1 = 0.040, 0.150, 0.42, 2.42
    box("Tray_Floor", x0, x1, y0, y1, z, z + 0.0025, tray, coll, bevel=0.0008)
    box("Tray_Lip", x1 - 0.0025, x1, y0, y1, z, z + 0.034, tray, coll, bevel=0.0008)
    for i in range(5):
        y = y0 + 0.10 + i * (y1 - y0 - 0.20) / 4
        box(f"Tray_Hanger{i}", x0 + 0.006, x0 + 0.009, y - 0.012, y + 0.012, z, 0.686, tray, coll, bevel=0.0005)
    box("Strip_Body", 0.066, 0.118, 1.02, 1.42, z + 0.003, z + 0.040, white, coll, bevel=0.006)
    for i in range(5):
        y = 1.075 + i * 0.062
        box(f"Strip_Plug{i}", 0.076, 0.108, y - 0.016, y + 0.016, z + 0.036, z + 0.066, rubber, coll, bevel=0.004)
    m = L.MONITOR
    tube("Cable_Monitor", [(m["x"] - 0.085, m["y"] + 0.02, 0.90), (m["x"] - 0.11, m["y"] + 0.02, 0.80), (0.060, m["y"], 0.742),
                           (0.004, m["y"] - 0.02, 0.730), (0.006, m["y"] - 0.05, 0.660), (0.070, m["y"] - 0.10, 0.655),
                           (0.092, m["y"] - 0.22, 0.672)], 0.0030, rubber, coll)
    tube("Cable_Lamp", [(0.10, 0.12, 0.030), (0.06, 0.20, 0.012), (0.05, 0.36, 0.05), (0.06, 0.42, 0.45), (0.09, 0.62, 0.640),
                        (0.095, 0.95, 0.630), (0.092, 1.10, 0.672)], 0.0026, rubber, coll)
    tube("Cable_Loop", [(0.092, 1.20, 0.672), (0.12, 1.34, 0.560), (0.10, 1.62, 0.540), (0.12, 1.86, 0.600), (0.09, 2.05, 0.628),
                        (0.08, 2.30, 0.620)], 0.0030, rubber, coll)
    box("Socket_Plate", 0.0, 0.009, 1.90, 1.986, 0.26, 0.346, white, coll, bevel=0.003)
    box("Socket_Plug", 0.009, 0.040, 1.918, 1.956, 0.284, 0.322, rubber, coll, bevel=0.007)
    tube("Cable_Mains", [(0.038, 1.937, 0.303), (0.090, 1.930, 0.290), (0.110, 1.84, 0.33), (0.085, 1.66, 0.52), (0.10, 1.50, 0.640),
                         (0.092, 1.40, 0.625)], 0.0036, rubber, coll)


def add_gallery(B, coll):
    g = GALLERY
    black = bpy.data.materials["AluBlack"]
    glow = B.simple("GalleryDiffuser", (0.9, 0.86, 0.78), rough=0.4)
    B.box("Gallery_Bar", g["x"] - 0.016, g["x"] + 0.016, g["y0"], g["y1"], g["z"], g["z"] + 0.026, black, coll, bevel=0.002)
    B.box("Gallery_Diffuser", g["x"] - 0.011, g["x"] + 0.011, g["y0"] + 0.01, g["y1"] - 0.01, g["z"] - 0.003, g["z"] + 0.001, glow, coll,
          bevel=0.0008)
    for y in (g["y0"] + 0.30, g["y1"] - 0.30):
        bar("Gallery_Drop", (g["x"], y, g["z"] + 0.026), (g["x"], y, L.H), 0.0035, black, coll)


def open_window():
    for o in bpy.data.objects:
        if o.name.startswith(("SashLower_", "SashLock")):
            o.location.z += SASH_UP


def turn_headphones():
    for name in ("PROP_headphones", "HP_Stand"):
        bpy.data.objects[name].rotation_euler.z = math.radians(HEADPHONES_TURN)


def add_parts(B):
    import lighting
    day, night = bpy.data.collections["RIG_Day"], bpy.data.collections["RIG_Night"]
    for name in PARTS:
        part, coll = parts.load(name, B)
        for o in coll.all_objects:
            o["part"] = name
        part.light(lighting.light, day, night)
    sun = bpy.data.objects["Sun"]
    out = sun.copy()
    out.data = sun.data.copy()
    out.name, out.data.energy = "Sun_Outdoors", SUN_OUTDOORS
    day.objects.link(out)


def light_room():
    import lighting
    day, night = bpy.data.collections["RIG_Day"], bpy.data.collections["RIG_Night"]
    for name in ("Fill_Day", "Fill_Night"):
        bpy.data.objects.remove(bpy.data.objects[name])
    w = L.WINDOW
    mid = ((w["x0"] + w["x1"]) / 2, -L.T - 0.05, (w["z0"] + w["z1"]) / 2)
    inward = (mid[0], 2.0, mid[2] - 0.35)
    size = dict(size=w["x1"] - w["x0"], size_y=w["z1"] - w["z0"])
    lighting.light("Sky_Day", "AREA", day, mid, power=78, colour=(0.80, 0.90, 1.0), aim=inward, spread=165, **size)
    lighting.light("Sky_Night", "AREA", night, mid, power=1.5, colour=(0.45, 0.58, 1.0), aim=inward, spread=165, **size)
    bpy.data.objects["Sun"].data.energy = 24.0
    bpy.data.objects["Moon"].data.energy = 1.5
    bpy.data.objects["Moon"].data.angle = math.radians(1.0)
    f = bpy.data.objects["Fill_Interior"]
    f.location, f.data.energy, f.data.size = (1.5, 1.46, 2.6), 13, 1.8
    f.rotation_euler = (0, 0, 0)
    far = lighting.light("Fill_Far", "AREA", day, (3.5, 1.46, 2.6), rot=(0, 0, 0), power=11, colour=(1.0, 0.95, 0.88), size=1.8)
    lighting.light("Far_Glow_Night", "AREA", night, (3.6, 1.46, 2.6), rot=(0, 0, 0), power=1.6, colour=(1.0, 0.72, 0.44), size=1.2)
    g = bpy.data.objects["Gallery_Wash_Night"]
    g.location = (GALLERY["x"], 1.38, GALLERY["z"] - 0.006)
    return far


def build():
    import build_office as B
    os.environ["OFFICE_BLEND"] = str(BUILT)
    save = bpy.ops.wm.save_as_mainfile
    WORK.mkdir(parents=True, exist_ok=True)
    B.main()
    room_tiles.lay(B)
    for o in list(bpy.data.objects):
        if o.name.startswith("Ground") or o.name in ("Sun_Ground", "Slab"):
            bpy.data.objects.remove(o)
    room = bpy.data.collections["Room"]
    extra = B.collection("NextExtras")
    close_room(B, room)
    add_goal(B, extra)
    add_cables(B, extra)
    add_gallery(B, extra)
    open_window()
    turn_headphones()
    light_room()
    add_parts(B)
    room_backs.fix_backs(B, extra)
    bonsai.stand_in(extra)
    save(filepath=str(BUILT), compress=True)
    print("saved", BUILT)


VIEWS = {
    "desk": ((1.55, 1.75, 1.30), (0.15, 0.75, 0.95), 62),
    "under": ((1.60, 1.95, 0.34), (0.10, 1.20, 0.28), 62),
    "room": ((4.25, 2.70, 1.75), (0.4, 0.7, 0.9), 68),
    "window": ((1.25, 2.35, 1.30), (1.45, 0.0, 1.05), 66),
    "far": ((0.35, 0.45, 1.70), (4.2, 1.7, 1.1), 72),
}


def look(argv):
    import render_lookdev
    names = argv[0].split(",") if argv else list(VIEWS)
    modes = (argv[1] if len(argv) > 1 else "night,day").split(",")
    samples = int(argv[2]) if len(argv) > 2 else 48
    sc = bpy.context.scene
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    sc.cycles.samples = samples
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y = 960, 600
    sc.render.resolution_percentage = 100
    for o in bpy.data.objects:
        if o.name.startswith("Outside_"):
            o.hide_render = not o.name.endswith("_Zone")
    out = HERE / "review" / "browser"
    for mode in modes:
        render_lookdev.set_mode(sc, mode)
        gallery = bpy.data.materials["GalleryDiffuser"].node_tree.nodes["Principled BSDF"]
        gallery.inputs["Emission Color"].default_value = (1.0, 0.76, 0.48, 1)
        gallery.inputs["Emission Strength"].default_value = 9.0 if mode == "night" else 0.0
        for name in names:
            pos, aim, fov = VIEWS[name]
            cd = bpy.data.cameras.new(name)
            cd.angle, cd.clip_start = math.radians(fov), 0.01
            cam = bpy.data.objects.new(name, cd)
            sc.collection.objects.link(cam)
            cam.location = pos
            cam.rotation_euler = (Vector(aim) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
            sc.camera = cam
            sc.render.filepath = str(out / f"cycles_{name}_{mode}.png")
            bpy.ops.render.render(write_still=True)
            print("rendered", sc.render.filepath)


def against_walls(p):
    bm = bmesh.new()
    bm.from_mesh(p.data)
    e = 0.002
    dead = []
    for f in bm.faces:
        c, n = f.calc_center_median(), f.normal
        if p["group"] == "back" and ((c.z < e and n.z < -0.9) or (c.y > L.W - e and n.y > 0.9) or (c.x > DEPTH - e and n.x > 0.9)
                                     or (0 <= c.y < e and n.y < -0.9) or (c.z > L.H - e and n.z > 0.9)):
            dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bm.to_mesh(p.data)
    bm.free()
    return len(dead)


def inside_only(pieces, _views):
    gone = 0
    for p in pieces:
        if p["group"] in PARTS:
            gone += against_walls(p)
            continue
        if p["group"] != "room" or p.name.startswith(("tmp_Desk_", "tmp_Goal", "tmp_Tray", "tmp_Cable")):
            continue
        bm = bmesh.new()
        bm.from_mesh(p.data)
        dead = []
        for f in bm.faces:
            c = f.calc_center_median()
            n = f.normal
            behind = ((c.x < 0.002 and n.x < 0.5) or (c.x > DEPTH - 0.002 and n.x > -0.5)
                      or (c.y > L.W - 0.002 and n.y > -0.5) or (c.z > L.H - 0.002 and n.z > -0.5)
                      or (c.z < 0.0005 and n.z < 0.5))
            w = L.WINDOW
            in_opening = w["x0"] - 0.05 < c.x < w["x1"] + 0.05 and w["z0"] - 0.06 < c.z < w["z1"] + 0.05
            behind = behind or (c.y < 0.002 and n.y < 0.5 and not in_opening)
            if behind:
                dead.append(f)
        gone += len(dead)
        bmesh.ops.delete(bm, geom=dead, context="FACES")
        bm.to_mesh(p.data)
        bm.free()
    print(f"inside_only: removed {gone} shell faces")


def prepare_world():
    import prepare as P
    P.cull = inside_only
    for name, part in part_modules().items():
        C.MOVERS.update({dyn: (name, spec) for dyn, spec in part.MOVERS.items()})
    zone_of = C.zone_of
    C.zone_of = lambda name: part_of(name) or zone_of(name)
    shining = {m for part in part_modules().values() for m in part.EMITTERS}
    ghost = P.is_ghost
    P.is_ghost = lambda mat: ghost(mat) or mat.name in shining
    plain_uvs = P.lightmap_uvs

    def with_movers(statics):
        rest = [o for o in bpy.data.objects if o.name.startswith(RESTING)]
        for o in rest:
            o["lm"] = "books" if o.name.startswith(("DYN_book_", "DYN_frame_")) else "movers"
        with charts.even_scale():
            atlases = plain_uvs(statics + rest)
        charts.check(atlases)
        return atlases
    P.lightmap_uvs = with_movers
    P.add_monitor_backlight = lambda: None
    P.main()


def link_suns(outdoors):
    room, own = (bpy.data.collections.new(n) for n in ("NotOutdoors", "OnlyOutdoors"))
    for o in outdoors:
        room.objects.link(o)
        own.objects.link(o)
    for item in room.collection_objects:
        item.light_linking.link_state = "EXCLUDE"
    for name in ("Sun", "Sky_Day", "Sky_Night"):
        bpy.data.objects[name].light_linking.receiver_collection = room
        bpy.data.objects[name].light_linking.blocker_collection = room
    bpy.data.objects["Moon"].light_linking.receiver_collection = room
    bpy.data.objects["Sun_Outdoors"].light_linking.receiver_collection = own


def unseen(o):
    for attr in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow", "visible_volume_scatter"):
        setattr(o, attr, False)


def ready_scene(K, sc):
    K.prepare_scene(sc)
    for o in bpy.data.objects:
        if o.name.startswith("DYN_"):
            o.hide_render = o.name.startswith(UNBAKED)
    for o in bpy.data.objects:
        if o.name.startswith(NO_SHADOW):
            unseen(o)
    for part in part_modules().values():
        for name in part.EMITTERS:
            shader = K.bsdf(name)
            if shader:
                shader.inputs["Emission Strength"].default_value = 0.0
    link_suns([o for o in bpy.data.objects if o.type == "MESH" and o.get("lm") == "balcony"])


def join_atlases(atlases):
    for atlas in atlases.values():
        ghosts = [n for n in atlas["objects"] if bpy.data.objects[n].get("ghost")]
        joined = []
        for shadowless in (False, True):
            group = [bpy.data.objects[n] for n in atlas["objects"] if n not in ghosts and n.startswith(NO_SHADOW) == shadowless]
            if len(group) > 1:
                bpy.ops.object.select_all(action="DESELECT")
                for o in group:
                    o.select_set(True)
                bpy.context.view_layer.objects.active = group[0]
                bpy.ops.object.join()
            joined += [o.name for o in group[:1]]
        atlas["objects"] = joined + ghosts


def bake_world(argv):
    import bake as K
    v2_scene = K.prepare_scene
    meta = K.C.load_meta()
    K.C.load_meta = lambda: meta

    def prepare_scene(sc):
        K.prepare_scene = v2_scene
        join_atlases(meta["atlases"])
        ready_scene(K, sc)
    K.prepare_scene = prepare_scene
    sys.argv = [sys.argv[0], "--", *argv]
    K.main()


PROBE_STEP = 0.2
PROBE_FACES = ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0))


def probe_axes():
    import numpy as np
    axes = []
    for lo, hi in ((0.06, DEPTH - 0.06), (-1.6, L.W - 0.06), (0.05, L.H - 0.06)):
        axes.append(np.linspace(lo, hi, round((hi - lo) / PROBE_STEP) + 1))
    return axes


def probe_order(ax, ay, az):
    return [(x, y, z) for y in reversed(ay) for z in az for x in ax]


def buried(centres):
    dg = bpy.context.evaluated_depsgraph_get()
    dirs = [Vector((x, y, z)).normalized() for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if x or y or z]
    bad = []
    for c in centres:
        back = near = 0
        for d in dirs:
            hit, loc, n, *_ = bpy.context.scene.ray_cast(dg, Vector(c), d)
            back += bool(hit and n.dot(d) > 0)
            near += bool(hit and (loc - Vector(c)).length < 0.012)
        bad.append(back > len(dirs) * 0.35 or near > 0)
    return bad


def probes(argv):
    import bake as K
    import numpy as np
    sc = bpy.context.scene
    K.gpu(sc)
    sc.cycles.samples = int(argv[0]) if argv else 512
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 8
    sc.render.image_settings.file_format = "OPEN_EXR"
    ready_scene(K, sc)
    ax, ay, az = probe_axes()
    centres = probe_order(ax, ay, az)
    bad = np.array(buried(centres))
    print(f"probes {len(ax)} x {len(az)} x {len(ay)}, {bad.sum()} of {len(centres)} buried")
    n = len(centres) * 6
    res = math.ceil(math.sqrt(n))
    verts, faces, uvs = [], [], []
    h = 0.0006
    for f, d in enumerate(PROBE_FACES):
        d = Vector(d)
        u = d.orthogonal().normalized()
        v = d.cross(u)
        for i, c in enumerate(centres):
            k = f * len(centres) + i
            o = Vector(c) + d * h
            b = len(verts)
            verts += [o - u * h - v * h, o + u * h - v * h, o + u * h + v * h, o - u * h + v * h]
            faces.append((b, b + 1, b + 2, b + 3))
            x, y = k % res, k // res
            uvs += [(x / res, y / res), ((x + 1) / res, y / res), ((x + 1) / res, (y + 1) / res), (x / res, (y + 1) / res)]
    m = bpy.data.materials.new("ProbeMat")
    m.use_nodes = True
    grids = []
    for name, wanted in (("Probes_In", lambda y: y > -0.1), ("Probes_Out", lambda y: y <= -0.1)):
        mine = [f for f in faces if wanted(verts[f[0]].y)]
        me = bpy.data.meshes.new(name)
        me.from_pydata([verts[i] for f in mine for i in f], [], [tuple(range(k * 4, k * 4 + 4)) for k in range(len(mine))])
        layer = me.uv_layers.new(name=C.LM_UV)
        layer.data.foreach_set("uv", np.array([uvs[i] for f in mine for i in f], np.float32).ravel())
        me.materials.append(m)
        ob = bpy.data.objects.new(name, me)
        sc.collection.objects.link(ob)
        unseen(ob)
        grids.append(ob)
    for name in ("NotOutdoors", "OnlyOutdoors"):
        bpy.data.collections[name].objects.link(grids[1])
    for item in bpy.data.collections["NotOutdoors"].collection_objects:
        item.light_linking.link_state = "EXCLUDE"
    C.ATLASES["probes"] = {"pad": 0}
    meta = C.load_meta()
    light = {}
    for mode in ("day", "night", "led", "backlight", "spill"):
        K.set_mode(sc, mode)
        K.bake_atlas(sc, "probes", grids, res, mode)
        img = bpy.data.images.load(str(C.EXR / f"probes_{mode}.exr"), check_existing=False)
        img.colorspace_settings.name = "Non-Color"
        px = np.array(img.pixels[:], np.float32).reshape(-1, 4)[:n, :3]
        light[mode] = px.reshape(6, len(ay), len(az), len(ax), 3)
    mask = bad.reshape(len(ay), len(az), len(ax))
    for mode, data in light.items():
        light[mode] = fill_buried(data, mask)
    glow = np.stack([light[k].mean(axis=-1) for k in ("led", "backlight", "spill")], axis=-1)
    maps = [np.sqrt(np.clip(light["day"] / meta["dayMax"], 0, 1)), np.sqrt(np.clip(light["night"] / meta["nightMax"], 0, 1)),
            np.cbrt(np.clip(glow / meta["glowMax"], 0, 1))]
    step = lambda a: float(a[1] - a[0])  # noqa: E731
    header = np.array([ax[0], az[0], -ay[-1], step(ax), step(az), step(ay), len(ax), len(az), len(ay)], np.float32)
    path = OUT / "probes.bin"
    path.write_bytes(header.tobytes() + b"".join((m * 255 + 0.5).astype(np.uint8).tobytes() for m in maps))
    print("wrote", path, path.stat().st_size, "bytes")


def fill_buried(data, mask):
    import numpy as np
    data, open_ = data.copy(), ~mask
    while not open_.all():
        total, count = np.zeros_like(data), np.zeros(mask.shape, np.float32)
        for axis in range(3):
            for shift in (1, -1):
                w = np.roll(open_, shift, axis).astype(np.float32)
                edge = [slice(None)] * 3
                edge[axis] = 0 if shift == 1 else -1
                w[tuple(edge)] = 0
                total += np.roll(data, shift, axis + 1) * w[None, ..., None]
                count += w
        grow = ~open_ & (count > 0)
        data[:, grow] = (total / np.maximum(count, 1)[None, ..., None])[:, grow]
        open_ = open_ | grow
    return data


def encode_world():
    import concurrent.futures as futures
    import encode as E
    import numpy as np
    meta = C.load_meta()
    atlases = list(meta["atlases"])
    maps = {(a, m): E.denoise(C.EXR / f"{a}_{m}.exr") for a in atlases for m in ("day", "night", "led", "backlight", "spill")}
    light = {}
    for a in atlases:
        light[a, "day"], light[a, "night"] = maps[a, "day"][..., :3], maps[a, "night"][..., :3]
        light[a, "glow"] = np.stack([maps[a, m][..., :3].mean(axis=2) for m in ("led", "backlight", "spill")], axis=-1)

    def top(kind, percentile):
        lit = [light[a, kind][maps[a, "day"][..., 3] > 0].max(axis=1) for a in atlases]
        return float(f"{np.percentile(np.concatenate(lit), percentile):.4g}")

    limits = {"day": min(top("day", 99.8), 9.0), "night": top("night", 99.9), "glow": top("glow", 99.95)}
    print("limits", limits, "day before the cut", top("day", 99.8))
    C.PNG.mkdir(parents=True, exist_ok=True)
    out_dir = OUT / "lm"
    out_dir.mkdir(parents=True, exist_ok=True)
    jobs = []
    for a in atlases:
        for kind, limit in limits.items():
            power = C.GLOW_LM_POWER if kind == "glow" else 2.0
            sizes = {"": light[a, kind]} | ({} if kind == "day" else {"_lo": E.half(E.half(light[a, kind]))})
            for suffix, data in sizes.items():
                png = C.PNG / f"{a}_{kind}{suffix}.png"
                E.write_png(E.encode(data, limit, power), png)
                jobs.append((png, out_dir / f"{a}_{kind}{suffix}.ktx2", 0.5 if kind == "glow" else 1.0))
    with futures.ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda j: E.toktx(j[0], j[1], rdo_l=j[2]), jobs))
    for suffix in ("_lo", ""):
        made = [j[1].stat().st_size for j in jobs if j[1].stem.endswith("_lo") == bool(suffix)]
        print(f"wrote {len(made)} lightmaps{suffix}: {sum(made)} bytes")
    C.save_meta({"lmMax": limits["day"], **{f"{k}Max": v for k, v in limits.items()}})


def close_joint():
    moved = 0
    for o in bpy.data.objects:
        if o.type == "MESH" and o.get("lm") == "far":
            into = o.matrix_world.inverted().to_3x3() @ Vector((-0.001, 0.0, 0.0))
            for v in o.data.vertices:
                if abs((o.matrix_world @ v.co).x - L.D) < 1e-4:
                    v.co += into
                    moved += 1
    assert moved, "the far shell has no edge at the joint"


def export_world():
    import concurrent.futures as futures
    import export_glb as X
    meta = C.load_meta()
    lamps = {m for part in part_modules().values() for m, kind in part.EMITTERS.items() if kind == "lamp"}
    convert = X.convert

    def with_lamps(src, mover, cache):
        new = convert(src, mover, cache)
        if src.name in lamps:
            to, frm = (m.node_tree.nodes["Principled BSDF"].inputs for m in (new, src))
            to["Emission Color"].default_value = frm["Emission Color"].default_value
            to["Emission Strength"].default_value = frm["Emission Strength"].default_value
        return new
    X.convert = with_lamps

    def export(path):
        for k in ("dayMax", "nightMax", "glowMax"):
            bpy.context.scene[k] = float(meta[k])
        for m in bpy.data.materials:
            if m.name.startswith("ScreenDay") and m.node_tree:
                for node in [x for x in m.node_tree.nodes if x.type == "TEX_IMAGE"]:
                    m.node_tree.nodes.remove(node)
        for name in ("Artpatentsound", "Artpatentmeeting"):
            bpy.data.images[f"art_{name}"].name = f"tex_{name}"
        near, far = bpy.data.images.get("tile_OakPlanks"), bpy.data.images.get("tile_OakPlanksFar")
        if near and far:
            far.user_remap(near)
        close_joint()
        for name in FILES:
            raw = path.parent / "raw" / name / "raw.glb"
            raw.parent.mkdir(parents=True, exist_ok=True)
            write_selected(raw, name)
    X.export = export
    compress = X.compress

    def compress_all(raw, out):
        with futures.ThreadPoolExecutor(len(FILES)) as pool:
            list(pool.map(lambda f: compress(raw.parent / "raw" / f / "raw.glb", out.with_name(f"{FILES[f]}.glb")), FILES))
    X.compress = compress_all
    X.ART_MAX_PX = 512
    X.SCREEN_MAX_PX = 1024
    X.ART_PX = {"Strap": 1024, "Engtab": 128, "ArtBooks": 4096, "ArtBackPrints": 1024, "ArtStartupWeek": 1024,
                "Artpatentsound": 1024, "Artpatentmeeting": 1024, "BinderSpineagi": 1024, "BinderSpineportico": 1024}
    X.TEX_PX = {**X.TEX_PX, "BetrayalSide": (512, 128), "ddjsb3front": (1024, 256)}
    X.TILE_PX = {**X.TILE_PX, "OakPlanksFar": 1024, "PlasterFar": 256, "WallSkinFar": 256, "Oak": 512, "DeskMat": 512,
                 "RugCharcoal": 512}
    for name, part in part_modules().items():
        C.MOVERS.update({dyn: (name, spec) for dyn, spec in part.MOVERS.items()})
    X.EMITTERS = {**X.EMITTERS, "GalleryDiffuser": "gallery"}
    for part in part_modules().values():
        X.EMITTERS.update(part.EMITTERS)
        for sizes in ("TEX_PX", "TILE_PX"):
            getattr(X, sizes).update(getattr(part, sizes, {}))
    X.TEX_PX.update(room_tiles.TEX_PX)
    for o in [o for o in bpy.data.objects if o.name.startswith("DYN_bonsai")]:
        bpy.data.objects.remove(o)
    X.main()
    X.compress = compress
    bonsai.write(WORK / "bonsai" / "pine")
    shutil.copy(WORK / "bonsai" / "pine" / "bonsai.glb", OUT / "bonsai.glb")


def file_of(o):
    lm = o.get("lm")
    if lm in FILES:
        return lm
    if o.name.startswith("DYN_") and C.MOVERS.get(o.name, ("",))[0] in PARTS:
        return C.MOVERS[o.name][0]
    return "office"


def write_selected(path, name):
    for o in bpy.data.objects:
        o.select_set(o.type == "EMPTY" and name == "office" or o.type == "MESH" and file_of(o) == name)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_yup=True, export_apply=False, use_selection=True,
        export_cameras=False, export_lights=False, export_animations=False, export_extras=True,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials="EXPORT",
        export_image_format="AUTO", export_draco_mesh_compression_enable=False,
    )
    print("exported", path, path.stat().st_size, "bytes")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    step, rest = argv[0], argv[1:]
    {"build": build, "look": lambda: look(rest), "prepare": prepare_world, "bake": lambda: bake_world(rest),
     "encode": encode_world, "probes": lambda: probes(rest), "export": export_world}[step]()


if __name__ == "__main__":
    main()
