"""The sash window set into the window wall.

Built by build_office.py, which calls bind() with itself first so the shared helpers
(box, node_mat, tiled, ...) and constants resolve here as plain names.
"""
import math

import bpy  # noqa: F401

from mathutils import Matrix, Vector  # noqa: F401

HELPERS = ("box", "cylinder", "node_mat", "simple", "image", "tiled", "printed", "paint", "glass",
           "collection", "link", "finish", "L", "PH", "TEX", "HERE", "MINT", "FOREST")


def bind(B):
    g = globals()
    for k in HELPERS:
        g[k] = getattr(B, k)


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
