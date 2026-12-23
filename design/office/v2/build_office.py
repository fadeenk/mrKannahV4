"""Build design/office/v2/office.blend from scratch: room, furniture, props, materials, rigs, cameras.

Run from the repo root:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
      --python design/office/v2/build_office.py
Needs: python design/office/v2/fetch_assets.py and make_textures.py first. layout.py holds the sizes.
Day and Night rigs live in collections RIG_Day / RIG_Night; render_lookdev.py switches them.
"""

import json
import math
import os
import pathlib
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import layout as L  # noqa: E402
import lighting  # noqa: E402
import materials  # noqa: E402
import props  # noqa: E402
import window  # noqa: E402

PH = HERE / "assets" / "polyhaven"
TEX = HERE / "textures"
MINT = (0.0185, 0.539, 0.352)        # #25c2a0 in linear RGB
FOREST = (0.027, 0.205, 0.084)       # #2E7D52 in linear RGB


# ---------------------------------------------------------------- scene helpers

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    return sc


def collection(name, parent=None):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in (parent or bpy.context.scene.collection).children:
        (parent or bpy.context.scene.collection).children.link(c)
    return c


def link(obj, coll):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    coll.objects.link(obj)
    return obj


def finish(obj, bevel, coll, smooth=True):
    if bevel > 0:
        m = obj.modifiers.new("Bevel", "BEVEL")
        m.width = bevel
        m.segments = 3
        m.limit_method = "ANGLE"
        m.angle_limit = math.radians(40)
        m.harden_normals = True
        m.miter_outer = "MITER_ARC"
    if smooth and bevel > 0:
        # Smooth shading relies on the Bevel modifier's hardened normals; a plain box with
        # smooth shading averages its face normals at the corners and shades/bakes wrong.
        for p in obj.data.polygons:
            p.use_smooth = True
    return link(obj, coll)


def box(name, x0, x1, y0, y1, z0, z1, mat, coll, bevel=0.003, uv=None):
    """Axis-aligned box from world bounds; origin at its centre.

    uv: (u_axis, v_axis) like ('y', 'z') or ('-x', 'y'): planar UV projected over the box bounds.
    """
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    cx, cy, cz = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
    hx, hy, hz = (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2
    bmesh.ops.create_cube(bm, size=2.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * hx, v.co.y * hy, v.co.z * hz))
    if uv:
        layer = bm.loops.layers.uv.new("UVMap")
        half = {"x": hx, "y": hy, "z": hz}
        for f in bm.faces:
            for lp in f.loops:
                co = lp.vert.co
                vals = []
                for ax in uv:
                    sign = -1 if ax.startswith("-") else 1
                    a = ax[-1]
                    vals.append((sign * co["xyz".index(a)] / half[a] + 1) / 2)
                lp[layer].uv = vals
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = (cx, cy, cz)
    if mat:
        me.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return finish(obj, min(bevel, hx * 0.45, hy * 0.45, hz * 0.45), coll)


def cylinder(name, r, depth, loc, mat, coll, axis="Z", verts=48, bevel=0.002):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.rotation_euler = {"Z": (0, 0, 0), "X": (0, math.pi / 2, 0), "Y": (math.pi / 2, 0, 0)}[axis]
    if mat:
        me.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return finish(obj, min(bevel, r * 0.3, depth * 0.3), coll)


# ---------------------------------------------------------------- materials

def node_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    return m, nt, bsdf


def simple(name, rgb, rough=0.5, metal=0.0, coat=0.0, emit=None, emit_strength=0.0):
    m, nt, b = node_mat(name)
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    return m


def image(nt, path, non_color=False, projection="FLAT"):
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(str(path), check_existing=True)
    if non_color:
        n.image.colorspace_settings.name = "Non-Color"
    n.projection = projection
    if projection == "BOX":
        n.projection_blend = 0.25
    return n


def tiled(name, tex_id, res, tile_m, tint=(1, 1, 1), rough_mul=1.0, rough_add=0.0, normal=0.6,
          planar=False, rotate_z=0.0, value=1.0, sat=1.0, hue=0.5):
    """Tiled PBR from a Poly Haven texture, mapped in world space (box or top-down planar)."""
    m, nt, b = node_mat(name)
    folder = PH / "textures" / tex_id
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / tile_m,) * 3
    mp.inputs["Rotation"].default_value = (0, 0, rotate_z)
    nt.links.new(geo.outputs["Position"], mp.inputs["Vector"])
    proj = "FLAT" if planar else "BOX"
    diff = image(nt, folder / f"{tex_id}_diff_{res}.jpg", projection=proj)
    rough = image(nt, folder / f"{tex_id}_rough_{res}.jpg", True, proj)
    nor = image(nt, folder / f"{tex_id}_nor_gl_{res}.jpg", True, proj)
    for n in (diff, rough, nor):
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.inputs["Saturation"].default_value = sat
    hsv.inputs["Hue"].default_value = hue
    hsv.inputs["Value"].default_value = value
    nt.links.new(diff.outputs["Color"], hsv.inputs["Color"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    nt.links.new(hsv.outputs["Color"], mix.inputs["A"])
    mix.inputs["B"].default_value = (*tint, 1)
    nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    mr = nt.nodes.new("ShaderNodeMath")
    mr.operation = "MULTIPLY_ADD"
    mr.inputs[1].default_value = rough_mul
    mr.inputs[2].default_value = rough_add
    mr.use_clamp = True
    nt.links.new(rough.outputs["Color"], mr.inputs[0])
    nt.links.new(mr.outputs["Value"], b.inputs["Roughness"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = normal
    nt.links.new(nor.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def printed(name, path, rough=0.6, emit_strength=0.0, coat=0.0):
    m, nt, b = node_mat(name)
    img = image(nt, path)
    img.extension = "EXTEND"
    nt.links.new(img.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    if emit_strength:
        nt.links.new(img.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emit_strength
    return m


def paint(name, rgb, rough=0.55, grain=0.015):
    """Matte painted MDF: flat colour with a very faint noise in colour and roughness."""
    m, nt, b = node_mat(name)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 60.0
    noise.inputs["Detail"].default_value = 6.0
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["To Min"].default_value = 1 - grain
    ramp.inputs["To Max"].default_value = 1 + grain
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["A"].default_value = (*rgb, 1)
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    for s in "XYZ":
        nt.links.new(ramp.outputs["Result"], comb.inputs[s])
    nt.links.new(comb.outputs["Vector"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    return m


def glass(name):
    m, nt, b = node_mat(name)
    b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    b.inputs["Roughness"].default_value = 0.0
    b.inputs["Transmission Weight"].default_value = 1.0
    b.inputs["IOR"].default_value = 1.45
    return m


def wall_layers(axis, along0, along1, z0, z1, coll, M, name):
    """Three-layer wall slab. axis 'x': desk wall (thickness in X); 'y': window wall (thickness in Y)."""
    T, Ti, To = L.T, L.T_INNER, L.T_OUTER
    layers = [("Skin", -T, -T + To, M["skin"]), ("Core", -T + To, -Ti, M["core"]), ("Inner", -Ti, 0.0, M["plaster"])]
    out = []
    for lname, t0, t1, mat in layers:
        a0, a1 = along0[lname], along1
        # The plaster inner layers meet at the room corner with no bevel; extending or
        # bevelling them baked hidden lit texels beside the corner, which lightmap bilinear
        # filtering showed as a white line.
        bevel = 0.0 if lname == "Inner" else 0.002
        if axis == "x":
            out.append(box(f"{name}_{lname}", t0, t1, a0, a1, z0, z1, mat, coll, bevel=bevel))
        else:
            out.append(box(f"{name}_{lname}", a0, a1, t0, t1, z0, z1, mat, coll, bevel=bevel))
    return out


def build_room(M, coll):
    T, Ti, To, H = L.T, L.T_INNER, L.T_OUTER, L.H
    zb = -L.PLANK
    box("Slab", -T, L.D, -T, L.W, L.GROUND_Z, zb, M["slab"], coll, bevel=0.004)
    box("Planks", 0.0, L.D, 0.0, L.W, zb, 0.0, M["oak_floor"], coll, bevel=0.0015)
    # desk wall (thickness along X), full length incl. the corner
    wall_layers("x", {"Skin": -T, "Core": -T + To, "Inner": 0.0}, L.W, zb, H, coll, M, "DeskWall")
    # window wall (thickness along Y), split around the window opening
    w = L.WINDOW
    starts = {"Skin": -T + To, "Core": -Ti, "Inner": 0.0}
    pieces = [(None, w["x0"], zb, H), (w["x1"], L.D, zb, H), (w["x0"], w["x1"], zb, w["z0"]), (w["x0"], w["x1"], w["z1"], H)]
    for i, (a0, a1, z0, z1) in enumerate(pieces):
        st = starts if a0 is None else {k: a0 for k in starts}
        wall_layers("y", st, a1, z0, z1, coll, M, f"WindowWall{i}")
    # reveal linings (plaster returns) on the room side of the frame and above it
    fy0, fy1 = w["frame_y"]
    lin = 0.012
    box("Reveal_L", w["x0"], w["x0"] + lin, fy1, 0.0, w["z0"], w["z1"], M["plaster"], coll, bevel=0.001)
    box("Reveal_R", w["x1"] - lin, w["x1"], fy1, 0.0, w["z0"], w["z1"], M["plaster"], coll, bevel=0.001)
    box("Reveal_T", w["x0"], w["x1"], fy1, 0.0, w["z1"] - lin, w["z1"], M["plaster"], coll, bevel=0.001)
    box("Reveal_L_out", w["x0"], w["x0"] + lin, -T, fy0, w["z0"], w["z1"], M["skin"], coll, bevel=0.001)
    box("Reveal_R_out", w["x1"] - lin, w["x1"], -T, fy0, w["z0"], w["z1"], M["skin"], coll, bevel=0.001)
    box("Reveal_T_out", w["x0"], w["x1"], -T, fy0, w["z1"] - lin, w["z1"], M["skin"], coll, bevel=0.001)
    # interior sill board and exterior sill
    box("Sill", w["x0"] - 0.055, w["x1"] + 0.055, fy1 - 0.01, 0.045, w["z0"], w["z0"] + 0.028, M["white"], coll, bevel=0.004)
    box("Sill_out", w["x0"], w["x1"], -T - 0.03, fy0, w["z0"] - 0.03, w["z0"], M["skin"], coll, bevel=0.004)
    # skirting
    sk_h, sk_t = 0.085, 0.016
    box("Skirting_Desk", 0.0, sk_t, sk_t, L.W, 0.0, sk_h, M["white"], coll, bevel=0.003)
    box("Skirting_Window", 0.0, L.D, 0.0, sk_t, 0.0, sk_h, M["white"], coll, bevel=0.003)
    # woven charcoal area rug on the oak floor
    r = L.RUG
    box("Room_Rug", r["x0"], r["x1"], r["y0"], r["y1"], 0.0, r["h"], M["rug"], coll, bevel=0.002)
    window.build_window(M, coll)


# ---------------------------------------------------------------- furniture

def build_desk(M, coll):
    d = L.DESK
    x0, x1, y0, y1, h, p = d["x0"], d["x1"], d["y0"], d["y1"], d["h"], d["panel"]
    box("Desk_TopUpper", x0, x1, y0, y1, h - 0.026, h, M["desk"], coll, bevel=0.004)
    box("Desk_Inlay", x0 + 0.002, x1 - 0.0015, y0 + 0.0015, y1 - 0.0015, h - 0.033, h - 0.026, M["desk_inlay"], coll, bevel=0.0005)
    box("Desk_TopLower", x0, x1, y0, y1, h - d["top"], h - 0.033, M["desk"], coll, bevel=0.004)
    box("Desk_PanelL", 0.0, x1, y0, y0 + p, 0.0, h - d["top"], M["desk"], coll, bevel=0.004)
    box("Desk_PanelR", x0, x1, y1 - p, y1, 0.0, h - d["top"], M["desk"], coll, bevel=0.004)
    # Warm oak under-desk modesty/apron panel recessed visibly beneath the desktop (ball clears underneath).
    box("Desk_Modesty", 0.44, 0.465, y0 + p, y1 - p, 0.50, h - d["top"], M["oak"], coll, bevel=0.003)
    # Charcoal felt desk mat grounding the display, keyboard and mouse.
    dm = L.DESK_MAT
    box("Desk_Mat", dm["x0"], dm["x1"], dm["y0"], dm["y1"], h, h + dm["h"], M["desk_mat"], coll, bevel=0.002)


def build_credenza(M, coll):
    c = L.CREDENZA
    x0, x1, y0, y1, h, t, p = c["x0"], c["x1"], c["y0"], c["y1"], c["h"], c["top"], c["panel"]
    m = M["cred"]
    box("Cred_Top", x0, x1, y0, y1, h - t, h, m, coll, bevel=0.004)
    box("Cred_EndL", x1 - p, x1, y0, y1, 0.0, h - t, m, coll, bevel=0.004)
    box("Cred_EndR", x0, x0 + p, y0, y1, 0.0, h - t, m, coll, bevel=0.004)
    box("Cred_Shelf", x0 + p, x1 - p, y0 + 0.014, y1 - 0.012, 0.075, 0.105, m, coll, bevel=0.003)
    box("Cred_Plinth", x0 + p, x1 - p, y1 - 0.05, y1 - 0.03, 0.0, 0.075, m, coll, bevel=0.002)
    box("Cred_Back", x0 + p, x1 - p, y0, y0 + c["back"], 0.105, h - t, m, coll, bevel=0.002)
    # Central vertical divider splitting the credenza into two organised bays.
    dx, dt = c["divider_x"], c["divider_t"]
    box("Cred_Divider", dx - dt / 2, dx + dt / 2, y0 + 0.014, y1 - 0.012, 0.105, h - t, m, coll, bevel=0.003)
    # Slim oak display riser on the right end of the top surface for the Raspberry Pi and Dragon Ball.
    rs = L.RISER
    rt = rs["t"]
    box("Cred_RiserTop", rs["x0"], rs["x1"], rs["y0"], rs["y1"], h + rs["h"] - rt, h + rs["h"], M["oak"], coll, bevel=0.002)
    box("Cred_RiserLegL", rs["x1"] - rt, rs["x1"], rs["y0"], rs["y1"], h, h + rs["h"] - rt, M["oak"], coll, bevel=0.002)
    box("Cred_RiserLegR", rs["x0"], rs["x0"] + rt, rs["y0"], rs["y1"], h, h + rs["h"] - rt, M["oak"], coll, bevel=0.002)


def build_frames(M, coll):
    pr, dp = L.FRAME_PROFILE, L.FRAME_DEPTH
    for f in L.FRAMES:
        y, z, hw, hh = f["y"], f["z"], f["w"] / 2, f["h"] / 2
        x0, x1 = 0.005, 0.005 + dp
        n = f"Frame_{f['id']}"
        fm = M["frame_black"]
        box(f"{n}_L", x0, x1, y - hw, y - hw + pr, z - hh, z + hh, fm, coll, bevel=0.003)
        box(f"{n}_R", x0, x1, y + hw - pr, y + hw, z - hh, z + hh, fm, coll, bevel=0.003)
        box(f"{n}_T", x0, x1, y - hw + pr, y + hw - pr, z + hh - pr, z + hh, fm, coll, bevel=0.003)
        box(f"{n}_B", x0, x1, y - hw + pr, y + hw - pr, z - hh, z - hh + pr, fm, coll, bevel=0.003)
        mat = printed(f"Art_{f['id']}", TEX / f"frame_{f['id']}.png", rough=0.7)
        box(f"{n}_Mat", x0 + 0.002, x0 + 0.010, y - hw + pr, y + hw - pr, z - hh + pr, z + hh - pr, mat, coll,
            bevel=0.0, uv=("y", "z"))
        # backing board, so the frame does not read as floating
        box(f"{n}_Back", x0 - 0.003, x0 + 0.002, y - hw + 0.01, y + hw - 0.01, z - hh + 0.01, z + hh - 0.01,
            M["frame_black"], coll, bevel=0.0)


def build_wall_items(M, coll):
    # calendar: flush wall-mounted printed page under the clock with a neat top oak hanger bar
    c = L.CALENDAR
    cal = printed("CalendarPage", TEX / "calendar.png", rough=0.75)
    box("Calendar", 0.006, 0.014, c["y"] - c["w"] / 2, c["y"] + c["w"] / 2, c["z"] - c["h"] / 2, c["z"] + c["h"] / 2,
        cal, coll, bevel=0.0015, uv=("y", "z"))
    peg_z = c["z"] + c["h"] / 2 + 0.008
    box("Calendar_Peg", 0.005, 0.018, c["y"] - c["w"] * 0.44, c["y"] + c["w"] * 0.44, peg_z - 0.007, peg_z + 0.007,
        M["oak"], coll, bevel=0.002)
    # oak-trimmed charcoal felt pinboard with three evenly spaced testimonial cards
    p = L.PINBOARD
    fr = p["frame"]
    py0, py1 = p["y"] - p["w"] / 2, p["y"] + p["w"] / 2
    pz0, pz1 = p["z"] - p["h"] / 2, p["z"] + p["h"] / 2
    px0, px1 = 0.004, 0.004 + p["d"]
    box("Pinboard", px0, px1 - 0.004, py0 + fr, py1 - fr, pz0 + fr, pz1 - fr, M["felt"], coll, bevel=0.002)
    box("Pinboard_FrameL", px0, px1, py0, py0 + fr, pz0, pz1, M["oak"], coll, bevel=0.002)
    box("Pinboard_FrameR", px0, px1, py1 - fr, py1, pz0, pz1, M["oak"], coll, bevel=0.002)
    box("Pinboard_FrameT", px0, px1, py0 + fr, py1 - fr, pz1 - fr, pz1, M["oak"], coll, bevel=0.002)
    box("Pinboard_FrameB", px0, px1, py0 + fr, py1 - fr, pz0, pz0 + fr, M["oak"], coll, bevel=0.002)
    cards = [("luke", -0.20, 0.004, -1.5), ("anthony", 0.0, -0.002, 0.8), ("cathy", 0.20, -0.005, -1.0)]
    for name, dy, dz, rot in cards:
        mat = printed(f"Pin_{name}", TEX / f"pin_{name}.png", rough=0.8)
        cx, cz = p["y"] + dy, p["z"] + dz
        card = box(f"PinCard_{name}", -0.001, 0.001, -0.081, 0.081, -0.054, 0.054, mat, coll, bevel=0.0, uv=("y", "z"))
        card.location = (px1 + 0.002, cx, cz)
        card.rotation_euler = (math.radians(rot), 0, 0)
        cylinder(f"Pin_{name}", 0.0055, 0.008, (px1 + 0.007, cx, cz + 0.038), M["pin"], coll, axis="X", verts=20)
    # corner LED light bar: black aluminium post with a diffuser on the room side
    b = L.LED_BAR
    hw = b["w"] / 2
    box("LEDBar_Post", b["x"] - hw, b["x"] + hw, b["y"] - hw, b["y"] + hw, 0.0, b["h"], M["alu_black"], coll, bevel=0.003)
    box("LEDBar_Base", b["x"] - 0.06, b["x"] + 0.06, b["y"] - 0.06, b["y"] + 0.06, 0.0, 0.012, M["alu_black"], coll, bevel=0.004)
    box("LEDBar_Diffuser", b["x"] + hw, b["x"] + hw + 0.005, b["y"] - hw + 0.006, b["y"] + hw - 0.006, 0.06, b["h"] - 0.03,
        M["led"], coll, bevel=0.001)
    box("LEDBar_DiffuserBack", b["x"] - hw + 0.006, b["x"] + hw - 0.006, b["y"] - hw - 0.005, b["y"] - hw, 0.06, b["h"] - 0.03,
        M["led"], coll, bevel=0.001)


def build_desk_items(M, coll):
    h = L.DESK["h"]
    # binders: keep exact original 0.27 x 0.32 x 0.036 geometry, covers and spines; stand them upright in a bookend
    bi = L.BINDERS
    bw, bl, bt = bi["bw"], bi["bl"], bi["bt"]
    upright = [("portico", bi["y_portico"]), ("agi", bi["y_agi"])]
    for name, by in upright:
        cover = printed(f"BinderCover_{name}", TEX / f"binder_cover_{name}.png", rough=0.5)
        spine = printed(f"BinderSpine_{name}", TEX / f"binder_spine_{name}.png", rough=0.5)
        parts = [
            box(f"Binder_{name}_Bottom", -bw / 2, bw / 2, -bl / 2, bl / 2, 0.0, 0.004, cover, coll, bevel=0.0015),
            box(f"Binder_{name}_Top", -bw / 2, bw / 2, -bl / 2, bl / 2, bt - 0.004, bt, cover, coll, bevel=0.0015, uv=("y", "-x")),
            box(f"Binder_{name}_Spine", bw / 2 - 0.006, bw / 2, -bl / 2, bl / 2, 0.0, bt, spine, coll, bevel=0.002, uv=("y", "z")),
            box(f"Binder_{name}_Pages", -bw / 2 + 0.008, bw / 2 - 0.02, -bl / 2 + 0.01, bl / 2 - 0.01, 0.006, bt - 0.006,
                M["pages"], coll, bevel=0.002, uv=("y", "z")),
        ]
        # Shift local Z by -bt/2 so rotating by Rx(-90 deg) centres the upright binder on (bx, by, h + bl/2),
        # with spine facing +X (toward the room) and front cover facing +Y (toward the centre of the desk).
        for o in parts:
            o.location.z -= bt / 2
        root = bpy.data.objects.new(f"Binder_{name}", None)
        coll.objects.link(root)
        root.location = (bi["x"], by, h + bl / 2)
        root.rotation_euler = (-math.pi / 2, 0, 0)
        for o in parts:
            o.parent = root
    # Warm oak L-bookend with a decorative brushed-brass and cream-ivory/sage mini globe supporting the upright binders.
    be = L.BOOKEND
    box("Binder_BookendWall", be["x0"], be["x1"], be["y0"], be["y0"] + be["t"], h + be["t"], h + be["h"], M["oak"], coll, bevel=0.0025)
    box("Binder_BookendFoot", be["x0"], be["x1"], be["y0"], be["y1"], h, h + be["t"], M["oak"], coll, bevel=0.0025)
    gx, gy = (be["x0"] + be["x1"]) / 2, be["y0"] + be["t"] + (be["y1"] - be["y0"] - be["t"]) * 0.52
    gr = 0.056
    gz = h + be["t"] + 0.072
    # Turned brass pedestal base & stem sitting on the oak L-foot, meeting the bottom of the C-arc (clear of the sphere)
    tilt = math.radians(23.5)
    arc_r = gr + 0.0065
    arc_bottom_z = gz - arc_r
    ped_top = h + be["t"] + 0.006
    stem_h = max(0.004, arc_bottom_z + 0.0015 - ped_top)
    cylinder("Binder_BookendPedestal", 0.024, 0.006, (gx, gy, h + be["t"] + 0.003), M["brass"], coll, verts=32, bevel=0.001)
    cylinder("Binder_BookendStem", 0.0055, stem_h, (gx, gy, ped_top + stem_h / 2), M["brass"], coll, verts=20)
    # Brushed-brass meridian C-arc extending from bottom center (atop stem) around the back to the tilted north pole
    a0, a1 = -math.pi / 2 - tilt, math.pi / 2
    arc_pts = []
    for k in range(29):
        a = a0 + (a1 - a0) * k / 28
        ly, lz = arc_r * math.cos(a), arc_r * math.sin(a)
        ty = ly * math.cos(tilt) - lz * math.sin(tilt)
        tz = ly * math.sin(tilt) + lz * math.cos(tilt)
        arc_pts.append(Vector((gx, gy + ty, gz + tz)))
    props._wire_tube("Binder_BookendArc", arc_pts, 0.0032, M["brass"], coll, sides=10)
    # North/South brass axis pins connecting the meridian arc to the sphere poles
    for sign in (-1.0, 1.0):
        px = gx
        py = gy - sign * math.sin(tilt) * (gr + 0.003)
        pz = gz + sign * math.cos(tilt) * (gr + 0.003)
        pin = cylinder(f"Binder_BookendPin{'N' if sign > 0 else 'S'}", 0.0026, 0.012, (px, py, pz), M["brass"], coll, verts=16)
        pin.rotation_euler = (tilt, 0, 0)
    # Cream-ivory & sage stylized globe sphere
    globe_mat = printed("GlobeMap", TEX / "globe_map.png", rough=0.38, coat=0.18)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=20, radius=gr, location=(gx, gy, gz))
    globe = bpy.context.active_object
    globe.name = "Binder_BookendGlobe"
    globe.rotation_euler = (tilt, 0, math.radians(-115))
    globe.data.materials.append(globe_mat)
    for p in globe.data.polygons:
        p.use_smooth = True
    link(globe, coll)
    # card stand: oak block with three slotted engagement cards
    sx, sy = L.CARD_STAND["x"], L.CARD_STAND["y"]
    box("CardStand", sx - 0.032, sx + 0.032, sy - 0.17, sy + 0.17, h, h + 0.034, M["oak"], coll, bevel=0.004)
    cards = [("assessment", -0.108, 0.006), ("fixed", 0.0, 0.0), ("embedded", 0.108, -0.006)]
    for name, dy, dx in cards:
        mat = printed(f"Eng_{name}", TEX / f"eng_{name}.png", rough=0.75)
        c = box(f"EngCard_{name}", -0.002, 0.002, -0.05, 0.05, 0.0, 0.135, mat, coll, bevel=0.0, uv=("y", "z"))
        c.location = (sx + dx, sy + dy, h + 0.012 + 0.0675)
        c.rotation_euler = (0, math.radians(-6), 0)
        if name == "assessment":
            tab = printed("Eng_tab", TEX / "eng_tab.png", rough=0.6)
            t = box("EngCard_Tab", -0.0025, 0.0025, -0.036, 0.036, 0.0, 0.022, tab, coll, bevel=0.0, uv=("y", "z"))
            t.parent = c
            t.location = (0.0, -0.012, 0.0675 + 0.008)


def build_lanyard(M, coll):
    # Slim 5-peg oak wall rail beneath the calendar; lanyard hangs from the rightmost peg.
    pr = L.PEG_RAIL
    box("Lanyard_Rail", 0.002, 0.002 + pr["d"], pr["y"] - pr["w"] / 2, pr["y"] + pr["w"] / 2,
        pr["z"] - pr["h"] / 2, pr["z"] + pr["h"] / 2, M["oak"], coll, bevel=0.003)
    ly = L.LANYARD
    n = pr["pegs"]
    span = (ly["y"] - pr["y"]) * 2
    for i in range(n):
        py = pr["y"] - span / 2 + span * i / max(1, n - 1)
        peg_name = "Lanyard_Hook" if i == n - 1 else f"Lanyard_Peg{i}"
        cylinder(peg_name, pr["peg_r"], pr["peg_len"], (0.002 + pr["d"] + pr["peg_len"] / 2 - 0.004, py, pr["z"]),
                 M["oak"], coll, axis="X", verts=20)
    # One 21 mm strip from the rightmost oak peg down into the clip's crimp; UV0 u across, v hook to badge.
    box("Lanyard_Strap", ly["x"] - 0.0008, ly["x"] + 0.0008, ly["y"] - 0.0105, ly["y"] + 0.0105,
        ly["strap_bottom"], ly["hook_z"], M["strap"], coll, bevel=0.0, uv=("y", "z"))
    badge_m = printed("BadgeFront", TEX / "badge_front.png", rough=0.3, coat=0.25)
    bz = ly["badge_z"]
    box("Badge", ly["x"] - 0.006, ly["x"] - 0.002, ly["y"] - 0.043, ly["y"] + 0.043, bz - 0.065, bz + 0.065,
        badge_m, coll, bevel=0.002, uv=("y", "z"))


def build_ground(coll):
    m, nt, b = node_mat("Ground")
    b.inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
    g = box("Ground", -30, 30, -30, 30, L.GROUND_Z - 0.01, L.GROUND_Z, m, coll, bevel=0)
    g.is_shadow_catcher = True
    return g


def build_cameras(coll):
    cam_json = json.loads((HERE / "camera_overview.json").read_text(encoding="utf-8"))
    R = Matrix(cam_json["rotation_matrix"])
    C = Vector(cam_json["location"])
    back = R.col[2]
    centre = Vector((1.2, 1.4, 1.0))
    depth = (C - centre).dot(back)
    cd = bpy.data.cameras.new("CAM_Overview")
    cd.type = "ORTHO"
    cd.ortho_scale = cam_json["image"][0] * depth / cam_json["focal_px"]
    cd.sensor_fit = "HORIZONTAL"
    cd.clip_start, cd.clip_end = 1.0, 60.0
    cam = bpy.data.objects.new("CAM_Overview", cd)
    coll.objects.link(cam)
    # same ray direction and image position: slide along the view axis to 25 m from the room
    cam.matrix_world = Matrix.Translation(C - back * (depth - 25.0)) @ R.to_4x4()
    cam["concept"] = "office-daylight-concept-v2.jpg"
    for zone in json.loads((HERE / "camera_zones.json").read_text(encoding="utf-8")) if (HERE / "camera_zones.json").exists() else []:
        zd = bpy.data.cameras.new(zone["name"])
        zd.lens_unit = "FOV"
        zd.sensor_fit = "HORIZONTAL"
        zd.angle = math.radians(zone["hfov_deg"])
        zd.clip_start, zd.clip_end = 0.05, 40.0
        zo = bpy.data.objects.new(zone["name"], zd)
        coll.objects.link(zo)
        zo.matrix_world = Matrix.Translation(Vector(zone["location"])) @ Matrix(zone["rotation_matrix"]).to_4x4()
        zo["concept"] = zone["concept"]
    return cam


def render_settings(sc):
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for dv in prefs.devices:
            dv.use = dv.type == "OPTIX"
        sc.cycles.device = "GPU"
    except Exception as e:  # CPU fallback
        print("GPU setup failed:", e)
    sc.cycles.samples = 256
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 10
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = 1344, 756
    sc.view_settings.view_transform = "AgX"
    # Medium High Contrast keeps the walls white; Punchy greys and saturates them.
    for look in ("AgX - Medium High Contrast", "Medium High Contrast"):
        try:
            sc.view_settings.look = look
            break
        except TypeError:
            continue


def main():
    sc = reset()
    me = sys.modules[__name__]
    for mod in (materials, window, lighting):
        mod.bind(me)
    M = materials.build_materials()
    room = collection("Room")
    furn = collection("Furniture")
    wall = collection("WallItems")
    desk_items = collection("DeskItems")
    prop_coll = collection("Props")
    cams = collection("Cameras")
    build_room(M, room)
    build_desk(M, furn)
    build_credenza(M, furn)
    build_frames(M, wall)
    build_wall_items(M, wall)
    build_lanyard(M, wall)
    build_desk_items(M, desk_items)
    props.build(M, prop_coll, L, sys.modules[__name__])
    build_ground(collection("Ground"))
    lighting.build_rigs(M)
    cam = build_cameras(cams)
    sc.camera = cam
    render_settings(sc)
    # OFFICE_BLEND lets parallel work build to its own file instead of the shared office.blend.
    out = pathlib.Path(os.environ.get("OFFICE_BLEND", HERE / "office.blend"))
    bpy.ops.wm.save_as_mainfile(filepath=str(out), relative_remap=True, compress=True)
    print("saved", out)


if __name__ == "__main__":
    main()
