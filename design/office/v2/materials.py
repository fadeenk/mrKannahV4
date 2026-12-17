"""Scene materials: tiled PBR surfaces, paints, glass.

Built by build_office.py, which calls bind() with itself first so the shared helpers
(box, node_mat, tiled, ...) and constants resolve here as plain names.
"""
import math

import bpy  # noqa: F401

from mathutils import Matrix, Vector  # noqa: F401

HELPERS = ("box", "cylinder", "node_mat", "simple", "image", "tiled", "printed", "paint", "glass",
           "collection", "link", "finish", "L", "PH", "TEX", "HERE", "MINT", "FOREST")
CORE_GLOW = 0.3


def bind(B):
    g = globals()
    for k in HELPERS:
        g[k] = getattr(B, k)


def build_materials():
    M = {}
    M["plaster"] = tiled("Plaster", "white_stucco", "2k", 1.2, tint=(0.97, 0.95, 0.91), normal=0.12,
                         rough_mul=0.3, rough_add=0.7, value=1.12, sat=0.3)
    M["skin"] = tiled("WallSkin", "concrete_floor_02", "1k", 1.0, tint=(0.80, 0.80, 0.78), normal=0.2, value=1.15, sat=0.2)
    # The core shows only on the wall-section caps; the concept draws them as pale concrete.
    M["core"] = tiled("WallCore", "concrete_floor_02", "1k", 1.0, tint=(0.90, 0.88, 0.84), normal=0.15, value=1.35,
                      sat=0.15, rough_add=0.3)
    # The +Y cap gets no sun or fill, so a faint self-lit glow keeps it pale like a drawn section cut.
    core_nt = M["core"].node_tree
    core_b = core_nt.nodes["Principled BSDF"]
    core_nt.links.new(core_b.inputs["Base Color"].links[0].from_socket, core_b.inputs["Emission Color"])
    core_b.inputs["Emission Strength"].default_value = CORE_GLOW
    M["slab"] = tiled("Slab", "concrete_floor_02", "1k", 1.2, tint=(0.75, 0.75, 0.74), normal=0.3, value=1.05, sat=0.25)
    M["oak_floor"] = tiled("OakPlanks", "oak_wood_planks", "2k", 2.4, planar=True, rotate_z=math.pi / 2,
                           normal=0.35, rough_mul=0.7, rough_add=0.12, value=1.4, sat=0.66, hue=0.515, tint=(1.0, 0.92, 0.80))
    M["oak"] = tiled("Oak", "oak_veneer_01", "1k", 0.6, normal=0.25, rough_mul=0.6, rough_add=0.25, value=1.15)
    M["felt"] = tiled("Felt", "rough_linen", "1k", 0.25, tint=(0.62, 0.62, 0.60), normal=0.5, sat=0.0, rough_add=0.4)
    M["desk"] = paint("DeskGrey", (0.50, 0.505, 0.51), rough=0.6)
    M["cred"] = paint("CredenzaGrey", (0.47, 0.475, 0.48), rough=0.6)
    M["inlay"] = simple("ForestInlay", FOREST, rough=0.4)
    M["white"] = paint("TrimWhite", (0.86, 0.86, 0.85), rough=0.45, grain=0.005)
    M["frame_black"] = simple("FrameBlack", (0.018, 0.018, 0.02), rough=0.42)
    M["alu_black"] = simple("AluBlack", (0.03, 0.03, 0.032), rough=0.35, metal=0.6)
    M["paper"] = simple("Paper", (0.85, 0.84, 0.80), rough=0.8)
    M["pages"] = printed("PageEdges", TEX / "page_edges.png", rough=0.85)
    M["steel"] = simple("Steel", (0.8, 0.8, 0.82), rough=0.22, metal=1.0)
    M["pin"] = simple("PinHead", (0.05, 0.05, 0.05), rough=0.3)
    M["strap"] = printed("Strap", TEX / "strap.png", rough=0.75)
    led, nt, b = node_mat("LEDDiffuser")
    b.inputs["Base Color"].default_value = (0.75, 0.82, 0.80, 1)
    b.inputs["Roughness"].default_value = 0.3
    b.inputs["Emission Color"].default_value = (*MINT, 1)
    b.inputs["Emission Strength"].default_value = 0.0
    M["led"] = led
    return M


# ---------------------------------------------------------------- room
