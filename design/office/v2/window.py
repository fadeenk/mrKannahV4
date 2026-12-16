"""The sash window set into the window wall.

Built by build_office.py, which calls bind() with itself first so the shared helpers
(box, node_mat, tiled, ...) and constants resolve here as plain names.
"""
import math

import bpy  # noqa: F401

from mathutils import Matrix, Vector  # noqa: F401

HELPERS = ("box", "cylinder", "node_mat", "simple", "image", "tiled", "printed", "paint", "glass",
           "collection", "link", "finish", "L", "PH", "TEX", "HERE", "MINT", "FOREST")

GAP = 0.005    # clearance between separate parts
SILL_T = 0.028  # interior sill board thickness, as build_room() makes it


def bind(B):
    g = globals()
    for k in HELPERS:
        g[k] = getattr(B, k)


def pane_glass(name):
    """Thin glass: transparent plus a Fresnel gloss.

    Transparent BSDF keeps camera rays camera rays, so the camera-only backdrop card shows through;
    refractive glass would turn them into transmission rays and show the world HDRI instead.
    """
    m, nt, b = node_mat(name)
    nt.nodes.remove(b)
    out = nt.nodes["Material Output"]
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    tr.inputs["Color"].default_value = (0.975, 0.985, 0.99, 1)
    gl = nt.nodes.new("ShaderNodeBsdfGlossy")
    gl.inputs["Color"].default_value = (1, 1, 1, 1)
    gl.inputs["Roughness"].default_value = 0.03
    fr = nt.nodes.new("ShaderNodeFresnel")
    fr.inputs["IOR"].default_value = 1.52
    refl = nt.nodes.new("ShaderNodeMath")
    refl.operation = "MULTIPLY"
    refl.use_clamp = True
    refl.inputs[1].default_value = 0.35
    nt.links.new(fr.outputs["Fac"], refl.inputs[0])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(refl.outputs["Value"], mix.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], mix.inputs[1])
    nt.links.new(gl.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return m


def build_sash(n, x0, x1, y0, y1, z0, z1, rails, bar, wm, gm, coll):
    """One sash: stiles, rails, a cross of muntins (2 x 2 panes) and one glass sheet behind the bars.

    rails: (stile, bottom rail, top rail) widths. Bars and rails overlap their neighbours by `e`
    so no two parts share a face.
    """
    st, rb, rt = rails
    e = 0.003
    box(f"{n}_StileL", x0, x0 + st, y0, y1, z0, z1, wm, coll, bevel=0.003)
    box(f"{n}_StileR", x1 - st, x1, y0, y1, z0, z1, wm, coll, bevel=0.003)
    # rails sit 2 mm inside the stile faces so their fronts are not coplanar with the stiles
    box(f"{n}_RailB", x0 + st - e, x1 - st + e, y0 + 0.002, y1 - 0.002, z0, z0 + rb, wm, coll, bevel=0.003)
    box(f"{n}_RailT", x0 + st - e, x1 - st + e, y0 + 0.002, y1 - 0.002, z1 - rt, z1, wm, coll, bevel=0.003)
    ox0, ox1, oz0, oz1 = x0 + st, x1 - st, z0 + rb, z1 - rt
    mx, mz = (ox0 + ox1) / 2, (oz0 + oz1) / 2
    yc = (y0 + y1) / 2
    # muntins: thinner than the sash and set back, so the glass reads behind a moulded bar
    box(f"{n}_MuntinV", mx - bar / 2, mx + bar / 2, y0 + 0.005, y1 - 0.004, oz0 - e, oz1 + e, wm, coll, bevel=0.003)
    box(f"{n}_MuntinH", ox0 - e, ox1 + e, y0 + 0.006, y1 - 0.005, mz - bar / 2, mz + bar / 2, wm, coll, bevel=0.003)
    g = box(f"{n}_Glass", ox0 - 0.006, ox1 + 0.006, yc - 0.002, yc + 0.002, oz0 - 0.006, oz1 + 0.006, gm, coll, bevel=0)
    # box() smooth-shades; without a bevel that bends the normals and warps the reflections
    for p in g.data.polygons:
        p.use_smooth = False
    g.visible_shadow = False
    return g


def build_window(M, coll):
    """Double-hung sash window, 2 x 4 panes, with a room-side stop bead and architrave."""
    w = L.WINDOW
    fy0, fy1 = w["frame_y"]
    wm = M["white"]
    gm = pane_glass("WindowPaneGlass")
    lin = 0.012  # reveal lining thickness from build_room()
    sill_top = w["z0"] + SILL_T

    # outer frame: head and frame sill span the width; jambs stop 3 mm into them
    x0, x1, z0, z1 = w["x0"] + lin, w["x1"] - lin, sill_top - 0.004, w["z1"] - lin
    jb, hd, fs = 0.036, 0.040, 0.034  # jamb, head and frame-sill widths
    box("WinFrame_T", x0, x1, fy0, fy1, z1 - hd, z1, wm, coll, bevel=0.003)
    box("WinFrame_B", x0, x1, fy0, fy1 + 0.004, z0, z0 + fs, wm, coll, bevel=0.003)
    box("WinFrame_L", x0, x0 + jb, fy0 + 0.002, fy1 - 0.002, z0 + fs - 0.003, z1 - hd + 0.003, wm, coll, bevel=0.003)
    box("WinFrame_R", x1 - jb, x1, fy0 + 0.002, fy1 - 0.002, z0 + fs - 0.003, z1 - hd + 0.003, wm, coll, bevel=0.003)
    ix0, ix1, iz0, iz1 = x0 + jb, x1 - jb, z0 + fs, z1 - hd

    # room-side stop bead: covers the sash clearance at the jambs and head
    sb, sd = 0.014, 0.014
    box("WinStop_T", ix0 - 0.004, ix1 + 0.004, fy1 - 0.003, fy1 + sd + 0.002, iz1 - sb + 0.004, iz1 + 0.004, wm, coll, bevel=0.002)
    box("WinStop_L", ix0 - 0.004, ix0 - 0.004 + sb, fy1 - 0.003, fy1 + sd, iz0, iz1 - sb + 0.007, wm, coll, bevel=0.002)
    box("WinStop_R", ix1 + 0.004 - sb, ix1 + 0.004, fy1 - 0.003, fy1 + sd, iz0, iz1 - sb + 0.007, wm, coll, bevel=0.002)

    # sashes: lower one on the room side, upper one outside it; meeting rails overlap behind each other
    sd_ = 0.022
    zm = (iz0 + iz1) / 2
    sx0, sx1 = ix0 + GAP, ix1 - GAP
    lo_y = (fy1 - GAP - sd_, fy1 - GAP)
    up_y = (fy0 + GAP, fy0 + GAP + sd_)
    bar = 0.020
    build_sash("SashLower", sx0, sx1, *lo_y, iz0 + GAP, zm + 0.020, (0.036, 0.052, 0.032), bar, wm, gm, coll)
    build_sash("SashUpper", sx0, sx1, *up_y, zm - 0.020, iz1 - GAP, (0.036, 0.032, 0.036), bar, wm, gm, coll)

    # sash lock on the lower meeting rail
    metal = simple("SashLockMetal", (0.80, 0.78, 0.74), rough=0.3, metal=1.0)
    lx = (sx0 + sx1) / 2
    box("SashLock", lx - 0.022, lx + 0.022, lo_y[1] - 0.002, lo_y[1] + 0.008, zm + 0.020 - 0.003, zm + 0.020 + 0.006,
        metal, coll, bevel=0.002)

    # architrave on the room-side wall face, set back from the opening edge to show the lining
    aw, ab, af = 0.026, -0.004, 0.013  # width, back (into plaster), front
    ax0, ax1 = w["x0"] - 0.006 - aw, w["x1"] + 0.006 + aw
    head_z0 = w["z1"] + 0.006
    box("Architrave_T", ax0 - 0.004, ax1 + 0.004, ab, af + 0.003, head_z0, head_z0 + aw + 0.006, wm, coll, bevel=0.003)
    box("Architrave_L", ax0, ax0 + aw, ab, af, sill_top - 0.003, head_z0 + 0.004, wm, coll, bevel=0.003)
    box("Architrave_R", ax1 - aw, ax1, ab, af, sill_top - 0.003, head_z0 + 0.004, wm, coll, bevel=0.003)
    # apron under the sill board
    box("Sill_Apron", ax0, ax1, ab, af - 0.002, w["z0"] - 0.055, w["z0"] + 0.003, wm, coll, bevel=0.003)
