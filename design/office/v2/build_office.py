"""Build design/office/v2/office.blend from scratch: room, furniture, props, materials, rigs, cameras.

Run from the repo root:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
      --python design/office/v2/build_office.py
Needs: python design/office/v2/fetch_assets.py and make_textures.py first. layout.py holds the sizes.
Day and Night rigs live in collections RIG_Day / RIG_Night; render_lookdev.py switches them.
"""

import json
import math
import pathlib
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import layout as L  # noqa: E402
import props  # noqa: E402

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
    if smooth:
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


def build_materials():
    M = {}
    M["plaster"] = tiled("Plaster", "white_stucco", "2k", 1.2, tint=(0.97, 0.95, 0.91), normal=0.12,
                         rough_mul=0.3, rough_add=0.7, value=1.12, sat=0.3)
    M["skin"] = tiled("WallSkin", "concrete_floor_02", "1k", 1.0, tint=(0.80, 0.80, 0.78), normal=0.2, value=1.15, sat=0.2)
    M["core"] = simple("WallCore", (0.42, 0.33, 0.21), rough=0.95)
    M["slab"] = tiled("Slab", "concrete_floor_02", "1k", 1.2, tint=(0.75, 0.75, 0.74), normal=0.3, value=1.05, sat=0.25)
    M["oak_floor"] = tiled("OakPlanks", "oak_wood_planks", "2k", 2.4, planar=True, rotate_z=math.pi / 2,
                           normal=0.35, rough_mul=0.7, rough_add=0.12, value=1.3, sat=0.95, hue=0.53, tint=(1.0, 0.86, 0.66))
    M["oak"] = tiled("Oak", "oak_veneer_01", "1k", 0.6, normal=0.25, rough_mul=0.6, rough_add=0.25, value=1.15)
    M["felt"] = tiled("Felt", "rough_linen", "1k", 0.25, tint=(0.62, 0.62, 0.60), normal=0.5, sat=0.0, rough_add=0.4)
    M["desk"] = paint("DeskGrey", (0.50, 0.505, 0.51), rough=0.6)
    M["cred"] = paint("CredenzaGrey", (0.47, 0.475, 0.48), rough=0.6)
    M["inlay"] = simple("ForestInlay", FOREST, rough=0.4)
    M["white"] = paint("TrimWhite", (0.86, 0.86, 0.85), rough=0.45, grain=0.005)
    M["frame_black"] = simple("FrameBlack", (0.018, 0.018, 0.02), rough=0.42)
    M["alu_black"] = simple("AluBlack", (0.03, 0.03, 0.032), rough=0.35, metal=0.6)
    M["glass"] = glass("WindowGlass")
    M["paper"] = simple("Paper", (0.85, 0.84, 0.80), rough=0.8)
    M["pages"] = printed("PageEdges", TEX / "page_edges.png", rough=0.85)
    M["steel"] = simple("Steel", (0.8, 0.8, 0.82), rough=0.22, metal=1.0)
    M["pin"] = simple("PinHead", (0.05, 0.05, 0.05), rough=0.3)
    M["strap"] = simple("Strap", FOREST, rough=0.75)
    led, nt, b = node_mat("LEDDiffuser")
    b.inputs["Base Color"].default_value = (0.75, 0.82, 0.80, 1)
    b.inputs["Roughness"].default_value = 0.3
    b.inputs["Emission Color"].default_value = (*MINT, 1)
    b.inputs["Emission Strength"].default_value = 0.0
    M["led"] = led
    return M


# ---------------------------------------------------------------- room

def wall_layers(axis, along0, along1, z0, z1, coll, M, name):
    """Three-layer wall slab. axis 'x': desk wall (thickness in X); 'y': window wall (thickness in Y)."""
    T, Ti, To = L.T, L.T_INNER, L.T_OUTER
    layers = [("Skin", -T, -T + To, M["skin"]), ("Core", -T + To, -Ti, M["core"]), ("Inner", -Ti, 0.0, M["plaster"])]
    out = []
    for lname, t0, t1, mat in layers:
        a0, a1 = along0[lname], along1
        if axis == "x":
            out.append(box(f"{name}_{lname}", t0, t1, a0, a1, z0, z1, mat, coll, bevel=0.002))
        else:
            out.append(box(f"{name}_{lname}", a0, a1, t0, t1, z0, z1, mat, coll, bevel=0.002))
    return out


def build_room(M, coll):
    T, Ti, To, H = L.T, L.T_INNER, L.T_OUTER, L.H
    zb = -L.PLANK
    box("Slab", -T, L.D, -T, L.W, L.GROUND_Z, zb, M["slab"], coll, bevel=0.004)
    box("Planks", 0.0, L.D, 0.0, L.W, zb, 0.0, M["oak_floor"], coll, bevel=0.0015)
    # desk wall (thickness along X), full length incl. the corner
    wall_layers("x", {"Skin": -T, "Core": -T + To, "Inner": -Ti}, L.W, zb, H, coll, M, "DeskWall")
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
    box("Sill", w["x0"] - 0.035, w["x1"] + 0.035, fy1 - 0.01, 0.045, w["z0"], w["z0"] + 0.028, M["white"], coll, bevel=0.004)
    box("Sill_out", w["x0"], w["x1"], -T - 0.03, fy0, w["z0"] - 0.03, w["z0"], M["skin"], coll, bevel=0.004)
    # skirting
    sk_h, sk_t = 0.085, 0.016
    box("Skirting_Desk", 0.0, sk_t, sk_t, L.W, 0.0, sk_h, M["white"], coll, bevel=0.003)
    box("Skirting_Window", 0.0, L.D, 0.0, sk_t, 0.0, sk_h, M["white"], coll, bevel=0.003)
    build_window(M, coll)


def build_window(M, coll):
    """Double-hung sash window, 2 x 4 panes, set into the reveal between frame_y."""
    w = L.WINDOW
    fy0, fy1 = w["frame_y"]
    x0, x1, z0, z1 = w["x0"] + 0.012, w["x1"] - 0.012, w["z0"] + 0.028, w["z1"] - 0.012
    f = 0.055
    wm = M["white"]
    box("WinFrame_L", x0, x0 + f, fy0, fy1, z0, z1, wm, coll)
    box("WinFrame_R", x1 - f, x1, fy0, fy1, z0, z1, wm, coll)
    box("WinFrame_T", x0 + f, x1 - f, fy0, fy1, z1 - f, z1, wm, coll)
    box("WinFrame_B", x0 + f, x1 - f, fy0, fy1, z0, z0 + 0.04, wm, coll)
    ix0, ix1, iz0, iz1 = x0 + f, x1 - f, z0 + 0.04, z1 - f
    zm = (iz0 + iz1) / 2
    s, bar, pd = 0.045, 0.024, 0.026  # sash rail, muntin, sash depth
    for k, (sz0, sz1, sy) in enumerate([(iz0, zm + 0.02, fy1 - pd), (zm - 0.02, iz1, fy0)]):
        y0_, y1_ = (sy, sy + pd)
        n = f"Sash{k}"
        box(f"{n}_L", ix0, ix0 + s, y0_, y1_, sz0, sz1, wm, coll)
        box(f"{n}_R", ix1 - s, ix1, y0_, y1_, sz0, sz1, wm, coll)
        box(f"{n}_B", ix0 + s, ix1 - s, y0_, y1_, sz0, sz0 + s, wm, coll)
        box(f"{n}_T", ix0 + s, ix1 - s, y0_, y1_, sz1 - s, sz1, wm, coll)
        mx, mz = (ix0 + ix1) / 2, (sz0 + sz1) / 2
        box(f"{n}_MuntinV", mx - bar / 2, mx + bar / 2, y0_ + 0.004, y1_ - 0.004, sz0 + s, sz1 - s, wm, coll)
        box(f"{n}_MuntinH", ix0 + s, ix1 - s, y0_ + 0.004, y1_ - 0.004, mz - bar / 2, mz + bar / 2, wm, coll)
        g = box(f"{n}_Glass", ix0 + s - 0.006, ix1 - s + 0.006, (y0_ + y1_) / 2 - 0.003, (y0_ + y1_) / 2 + 0.003,
                sz0 + s - 0.006, sz1 - s + 0.006, M["glass"], coll, bevel=0)
        g.visible_shadow = False


# ---------------------------------------------------------------- furniture

def build_desk(M, coll):
    d = L.DESK
    x0, x1, y0, y1, h, p = d["x0"], d["x1"], d["y0"], d["y1"], d["h"], d["panel"]
    box("Desk_TopUpper", x0, x1, y0, y1, h - 0.026, h, M["desk"], coll, bevel=0.004)
    box("Desk_Inlay", x0 + 0.002, x1 - 0.0015, y0 + 0.0015, y1 - 0.0015, h - 0.033, h - 0.026, M["inlay"], coll, bevel=0.0005)
    box("Desk_TopLower", x0, x1, y0, y1, h - d["top"], h - 0.033, M["desk"], coll, bevel=0.004)
    box("Desk_PanelL", x0, x1, y0, y0 + p, 0.0, h - d["top"], M["desk"], coll, bevel=0.004)
    box("Desk_PanelR", x0, x1, y1 - p, y1, 0.0, h - d["top"], M["desk"], coll, bevel=0.004)
    box("Desk_Modesty", 0.07, 0.09, y0 + p, y1 - p, 0.32, h - d["top"], M["desk"], coll, bevel=0.003)


def build_credenza(M, coll):
    c = L.CREDENZA
    x0, x1, y0, y1, h, t, p = c["x0"], c["x1"], c["y0"], c["y1"], c["h"], c["top"], c["panel"]
    m = M["cred"]
    box("Cred_Top", x0, x1, y0, y1, h - t, h, m, coll, bevel=0.004)
    box("Cred_EndL", x1 - p, x1, y0, y1, 0.0, h - t, m, coll, bevel=0.004)
    box("Cred_EndR", x0, x0 + p, y0, y1, 0.0, h - t, m, coll, bevel=0.004)
    box("Cred_Shelf", x0 + p, x1 - p, y0 + 0.014, y1 - 0.012, 0.075, 0.105, m, coll, bevel=0.003)
    box("Cred_Plinth", x0 + p, x1 - p, y1 - 0.05, y1 - 0.03, 0.0, 0.075, m, coll, bevel=0.002)
    box("Cred_Back", x0 + p, x1 - p, y0, y0 + 0.014, 0.105, h - t, m, coll, bevel=0.002)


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
    # calendar: board with printed page, hanging from a wooden peg by a cord
    c = L.CALENDAR
    cal = printed("CalendarPage", TEX / "calendar.png", rough=0.75)
    box("Calendar", 0.006, 0.014, c["y"] - c["w"] / 2, c["y"] + c["w"] / 2, c["z"] - c["h"] / 2, c["z"] + c["h"] / 2,
        cal, coll, bevel=0.0015, uv=("y", "z"))
    peg_z = c["z"] + c["h"] / 2 + 0.11
    cylinder("Calendar_Peg", 0.011, 0.04, (0.02, c["y"], peg_z), M["oak"], coll, axis="X", verts=24)
    for side in (-1, 1):
        y_end = c["y"] + side * c["w"] * 0.36
        mid = Vector((0.016, (c["y"] + y_end) / 2, (peg_z + c["z"] + c["h"] / 2) / 2))
        length = math.hypot(y_end - c["y"], peg_z - (c["z"] + c["h"] / 2))
        cord = box(f"Calendar_Cord{side}", -0.003, 0.003, -0.003, 0.003, -length / 2, length / 2, M["oak"], coll, bevel=0.0)
        cord.location = mid
        cord.rotation_euler = (math.atan2(y_end - c["y"], peg_z - c["z"] - c["h"] / 2), 0, 0)
    # felt pinboard with three testimonial cards
    p = L.PINBOARD
    box("Pinboard", 0.004, 0.004 + p["d"], p["y"] - p["w"] / 2, p["y"] + p["w"] / 2, p["z"] - p["h"] / 2, p["z"] + p["h"] / 2,
        M["felt"], coll, bevel=0.012)
    cards = [("luke", -0.19, 0.012, -2.0), ("anthony", 0.0, -0.004, 1.5), ("cathy", 0.19, -0.014, -1.0)]
    for name, dy, dz, rot in cards:
        mat = printed(f"Pin_{name}", TEX / f"pin_{name}.png", rough=0.8)
        cx, cz = p["y"] + dy, p["z"] + dz - 0.02
        card = box(f"PinCard_{name}", -0.001, 0.001, -0.081, 0.081, -0.054, 0.054, mat, coll, bevel=0.0, uv=("y", "z"))
        card.location = (0.004 + p["d"] + 0.006, cx, cz)
        card.rotation_euler = (math.radians(rot), 0, 0)
        cylinder(f"Pin_{name}", 0.0055, 0.008, (0.004 + p["d"] + 0.011, cx, cz + 0.038), M["pin"], coll, axis="X", verts=20)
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
    # binders: two thick white ring binders, stacked, spine facing the room (+X)
    bx, by = L.BINDERS["x"], L.BINDERS["y"]
    stack = [("agi", 0.0, -2.0), ("portico", 0.062, 3.0)]
    for name, dz, rot in stack:
        cover = printed(f"BinderCover_{name}", TEX / f"binder_cover_{name}.png", rough=0.5)
        spine = printed(f"BinderSpine_{name}", TEX / f"binder_spine_{name}.png", rough=0.5)
        bw, bl, bt = 0.27, 0.32, 0.058  # X depth, Y length, thickness
        z0 = h + dz
        parts = [
            box(f"Binder_{name}_Bottom", -bw / 2, bw / 2, -bl / 2, bl / 2, 0.0, 0.004, cover, coll, bevel=0.0015),
            box(f"Binder_{name}_Top", -bw / 2, bw / 2, -bl / 2, bl / 2, bt - 0.004, bt, cover, coll, bevel=0.0015, uv=("y", "-x")),
            box(f"Binder_{name}_Spine", bw / 2 - 0.006, bw / 2, -bl / 2, bl / 2, 0.0, bt, spine, coll, bevel=0.002, uv=("y", "z")),
            box(f"Binder_{name}_Pages", -bw / 2 + 0.008, bw / 2 - 0.02, -bl / 2 + 0.01, bl / 2 - 0.01, 0.006, bt - 0.006,
                M["pages"], coll, bevel=0.002, uv=("y", "z")),
        ]
        root = bpy.data.objects.new(f"Binder_{name}", None)
        coll.objects.link(root)
        root.location = (bx, by, z0)
        root.rotation_euler = (0, 0, math.radians(rot))
        for o in parts:
            o.parent = root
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
    ly = L.LANYARD
    cylinder("Lanyard_Hook", 0.008, 0.03, (0.015, ly["y"], ly["hook_z"]), M["steel"], coll, axis="X", verts=20)
    top = Vector((0.03, ly["y"], ly["hook_z"]))
    clip_z = ly["badge_z"] + 0.105
    for side in (-1, 1):
        top = Vector((0.03 + side * 0.002, ly["y"] + side * 0.012, ly["hook_z"]))
        end = Vector((0.03 + side * 0.002, ly["y"] + side * 0.004, ly["badge_z"] + 0.108))
        mid = (top + end) / 2
        ln = (end - top).length
        s = box(f"Lanyard_Strap{side}", -0.0012, 0.0012, -0.0105, 0.0105, -ln / 2, ln / 2, M["strap"], coll, bevel=0.0)
        s.location = mid
        s.rotation_euler = (math.atan2(end.y - top.y, top.z - end.z), 0, 0)
    badge_m = printed("BadgeFront", TEX / "badge_front.png", rough=0.3, coat=0.25)
    bz = ly["badge_z"]
    box("Badge", 0.026, 0.030, ly["y"] - 0.043, ly["y"] + 0.043, bz - 0.065, bz + 0.065, badge_m, coll, bevel=0.002, uv=("y", "z"))


# ---------------------------------------------------------------- lighting, world, cameras

def world(name, hdri=None, strength=1.0, rotation=0.0, colour=(0.05, 0.05, 0.05)):
    wd = bpy.data.worlds.new(name)
    wd.use_fake_user = True
    wd.use_nodes = True
    nt = wd.node_tree
    bg = nt.nodes["Background"]
    bg.inputs["Strength"].default_value = strength
    if hdri:
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(str(hdri), check_existing=True)
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0, 0, rotation)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Color"].default_value = (*colour, 1)
    return wd


def light(name, kind, coll, loc, rot=None, power=10.0, colour=(1, 1, 1), size=0.1, size_y=None, aim=None):
    ld = bpy.data.lights.new(name, kind)
    ld.color = colour
    ld.energy = power
    if kind == "AREA":
        ld.shape = "RECTANGLE" if size_y else "SQUARE"
        ld.size = size
        if size_y:
            ld.size_y = size_y
    elif kind == "SUN":
        ld.angle = math.radians(size)
    else:
        ld.shadow_soft_size = size
    ob = bpy.data.objects.new(name, ld)
    coll.objects.link(ob)
    ob.location = loc
    if aim is not None:
        ob.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    elif rot is not None:
        ob.rotation_euler = rot
    return ob


def backdrop(name, coll, colour, strength, night=False):
    """Camera-only emissive card outside the window: bright sky by day, a dark city by night."""
    m, nt, b = node_mat(name)
    nt.nodes.remove(b)
    out = nt.nodes["Material Output"]
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    if night:
        brick = nt.nodes.new("ShaderNodeTexBrick")
        brick.inputs["Scale"].default_value = 9.0
        brick.inputs["Color1"].default_value = (0.9, 0.55, 0.22, 1)
        brick.inputs["Color2"].default_value = (0.010, 0.014, 0.030, 1)
        brick.inputs["Mortar"].default_value = (0.008, 0.011, 0.024, 1)
        brick.inputs["Mortar Size"].default_value = 0.06
        noise = nt.nodes.new("ShaderNodeTexWhiteNoise")
        gt = nt.nodes.new("ShaderNodeMath")
        gt.operation = "GREATER_THAN"
        gt.inputs[1].default_value = 0.83
        nt.links.new(brick.outputs["Fac"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Value"], gt.inputs[0])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs["A"].default_value = (*colour, 1)
        mix.inputs["B"].default_value = (0.85, 0.55, 0.25, 1)
        nt.links.new(gt.outputs["Value"], mix.inputs["Factor"])
        nt.links.new(mix.outputs["Result"], em.inputs["Color"])
    else:
        em.inputs["Color"].default_value = (*colour, 1)
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    # The overview camera sees past the wall ends, so it gets a card only a little wider than the window;
    # render_lookdev swaps in the "_Zone" card for perspective cameras.
    w = L.WINDOW
    for suffix, mx, z0, z1 in (("", 0.25, 0.25, 0.25), ("_Zone", 1.5, 1.0, 1.5)):
        ob = box(name + suffix, w["x0"] - mx, w["x1"] + mx, -L.T - 0.06, -L.T - 0.05, w["z0"] - z0, w["z1"] + z1, m, coll, bevel=0)
        for attr in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter", "visible_shadow"):
            setattr(ob, attr, False)


def build_rigs(M):
    day = collection("RIG_Day")
    night = collection("RIG_Night")
    # Day: sun through the window from the left-front, sky HDRI for fill
    sun_dir = Vector((-0.30, 0.78, -0.55)).normalized()
    s = light("Sun", "SUN", day, (1.5, -3.0, 4.0), power=4.2, colour=(1.0, 0.92, 0.80), size=1.2)
    s.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()
    light("Fill_Day", "AREA", day, (9.0, -3.5, 7.0), power=1000, colour=(1.0, 0.95, 0.88), size=12.0, aim=(1.2, 1.4, 1.0))
    light("Fill_Interior", "AREA", day, (2.3, 1.9, 2.5), power=140, colour=(1.0, 0.95, 0.88), size=1.6, aim=(0.4, 0.8, 0.9))
    backdrop("Outside_Day", day, (1.0, 0.99, 0.97), 1.6)
    # Night: mint LED bar + monitor glow, cool moonlight, faint front fill; no amber light
    b = L.LED_BAR
    light("LED_Wash", "AREA", night, (b["x"] + 0.03, b["y"] + 0.03, b["h"] / 2 + 0.05), power=55, colour=MINT,
          size=0.03, size_y=b["h"] - 0.1, aim=(b["x"] + 0.9, b["y"] + 0.9, b["h"] / 2 + 0.05))
    light("LED_WallWash", "AREA", night, (b["x"] - 0.03, b["y"] - 0.0, b["h"] / 2 + 0.05), power=35, colour=MINT,
          size=0.03, size_y=b["h"] - 0.1, aim=(b["x"] - 0.2, b["y"] + 1.0, b["h"] / 2 + 0.05))
    m = L.MONITOR
    light("Monitor_Backlight", "AREA", night, (m["x"] - 0.07, m["y"], 1.15), power=14, colour=MINT, size=0.5, size_y=0.25,
          aim=(-1.0, m["y"], 1.25))
    light("Monitor_Spill", "AREA", night, (m["x"] + 0.05, m["y"], 1.15), power=5, colour=(0.75, 0.95, 0.9), size=0.6, size_y=0.33,
          aim=(1.5, m["y"], 0.8))
    light("Moon", "SUN", night, (1.5, -3.0, 4.0), power=0.05, colour=(0.6, 0.72, 1.0), size=1.0).rotation_euler = \
        Vector((-0.2, 0.8, -0.55)).normalized().to_track_quat("-Z", "Y").to_euler()
    light("Fill_Night", "AREA", night, (9.0, -3.5, 7.0), power=480, colour=(0.78, 0.86, 1.0), size=9.0, aim=(1.2, 1.4, 1.0))
    backdrop("Outside_Night", night, (0.012, 0.016, 0.035), 1.0, night=True)
    world("World_Day", PH / "hdri" / "kloofendal_43d_clear_puresky_2k.hdr", strength=0.35, rotation=math.radians(20))
    world("World_Night", PH / "hdri" / "moonless_golf_1k.hdr", strength=0.05)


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
    for look in ("AgX - Punchy", "Punchy"):
        try:
            sc.view_settings.look = look
            break
        except TypeError:
            continue


def main():
    sc = reset()
    M = build_materials()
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
    build_rigs(M)
    cam = build_cameras(cams)
    sc.camera = cam
    render_settings(sc)
    out = HERE / "office.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out), relative_remap=True, compress=True)
    print("saved", out)


if __name__ == "__main__":
    main()
