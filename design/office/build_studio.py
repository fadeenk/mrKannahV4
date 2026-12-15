"""
Blender 5.3 OptiX Cycles Studio Diorama Builder & Baker for /office.

Generates crisp artwork textures via Pillow (into design/office/generated-tex/),
builds the architectural studio diorama in Blender with real Bevel modifiers,
seamless welded plaster walls, staggered honey-oak planks, sculpted bonsai,
5 real recognition frames, corner mint LED bar, Playground credenza, and
realistically scaled soccer ball.

Usage:
  # Preview Cycles Day & Night renders + save design/office/studio.blend:
  blender --background --python design/office/build_studio.py -- --preview

  # Full build: save .blend, bake 2048px Cycles Day & Night lightmaps, export static/models/office-studio.glb:
  blender --background --python design/office/build_studio.py -- --bake
"""

import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "design", "office")
MODELS_DIR = os.path.join(REPO_ROOT, "static", "models")
SHOWCASE_DIR = os.path.join(REPO_ROOT, "static", "img", "showcase")
TEX_DIR = os.path.join(OUT_DIR, "generated-tex")
SCRATCH_PREVIEW_DIR = os.path.join(OUT_DIR, "blender-previews")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(SCRATCH_PREVIEW_DIR, exist_ok=True)

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
DO_PREVIEW = "--preview" in ARGV or ("--bake" not in ARGV)
DO_BAKE = "--bake" in ARGV


# ---------------------------------------------------------------------------
# Helpers: Clean scene, OptiX setup, UV-ready mesh primitives
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def configure_cycles(samples=96, width=1440, height=810):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 8

    prefs = bpy.context.preferences.addons["cycles"].preferences
    device_set = False
    for dt in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = dt
            prefs.get_devices()
            gpu_found = False
            for d in prefs.devices:
                if d.type == dt:
                    d.use = True
                    gpu_found = True
                else:
                    d.use = False
            if gpu_found:
                scene.cycles.device = "GPU"
                device_set = True
                print(f"[Cycles] Using GPU backend: {dt}")
                break
        except Exception:
            pass
    if not device_set:
        scene.cycles.device = "CPU"
        print("[Cycles] Falling back to CPU")

    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0


def ensure_collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def add_bevel(obj, width=0.012, segments=3):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    mod.harden_normals = False
    for p in obj.data.polygons:
        p.use_smooth = True
    return mod


def make_box(name, size, loc, col, mat=None, bevel=0.008, rot=(0, 0, 0)):
    sx, sy, sz = size
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    if bevel and bevel > 0:
        add_bevel(obj, width=bevel, segments=3)
    link_obj(obj, col)
    return obj


def make_uv_quad(name, width, height, loc, col, mat, rot=(0, 0, 0), facing="-Y"):
    """
    Create a crisp UV-mapped quad ([0,1]x[0,1]) for framed prints, monitor screen,
    calendar, folder covers, engagement cards, and Betrayal box art.
    """
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    hw, hh = width * 0.5, height * 0.5
    if facing == "-Y":
        # Vertical plane on back wall facing toward camera (-Y)
        v0 = bm.verts.new((-hw, 0.0, -hh))
        v1 = bm.verts.new((hw, 0.0, -hh))
        v2 = bm.verts.new((hw, 0.0, hh))
        v3 = bm.verts.new((-hw, 0.0, hh))
    else:
        # Horizontal plane facing straight up (+Z)
        v0 = bm.verts.new((-hw, -hh, 0.0))
        v1 = bm.verts.new((hw, -hh, 0.0))
        v2 = bm.verts.new((hw, hh, 0.0))
        v3 = bm.verts.new((-hw, hh, 0.0))
    face = bm.faces.new((v0, v1, v2, v3))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def make_cyl(name, radius, depth, loc, col, mat=None, verts=32, rot=(0, 0, 0), bevel=0.0):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=verts,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    for p in obj.data.polygons:
        p.use_smooth = True
    if mat is not None:
        obj.data.materials.append(mat)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    link_obj(obj, col)
    return obj


def make_uv_sphere(name, radius, loc, col, mat=None, segs=36, rings=24, scale=(1, 1, 1)):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co.normalized()
            u = 0.5 + math.atan2(co.y, co.x) / (2.0 * math.pi)
            v = 0.5 + math.asin(max(-1.0, min(1.0, co.z))) / math.pi
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.scale = scale
    for p in obj.data.polygons:
        p.use_smooth = True
    if mat is not None:
        obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


# ---------------------------------------------------------------------------
# Procedural Cycles PBR Materials
# ---------------------------------------------------------------------------
def new_pbr_mat(name, base_color=(0.8, 0.8, 0.8, 1.0), roughness=0.5, metallic=0.0):
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat, nt, bsdf


def make_image_mat(name, filepath, roughness=0.45, emission_strength=0.0):
    m, nt, bsdf = new_pbr_mat(name, (1, 1, 1, 1), roughness=roughness)
    if os.path.exists(filepath):
        img = bpy.data.images.load(filepath, check_existing=True)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if emission_strength > 0:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def build_materials():
    mats = {}

    # 1. Warm Gallery Plaster Wall (fine stucco micro-bump)
    m, nt, bsdf = new_pbr_mat("PlasterWall", (0.89, 0.87, 0.83, 1.0), roughness=0.88)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 95.0
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.65
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.032
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mats["plaster"] = m

    # 2. Architectural Concrete Slab & Cutaway Casing
    m, nt, bsdf = new_pbr_mat("ConcreteSlab", (0.56, 0.56, 0.54, 1.0), roughness=0.86)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 18.0
    n1.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.46, 0.46, 0.45, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.64, 0.63, 0.61, 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.1
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(n1.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mats["concrete"] = m

    # 3. Warm Timber Cutaway Framing Studs & Crisp White Trim
    m, _, _ = new_pbr_mat("TimberStud", (0.48, 0.36, 0.22, 1.0), roughness=0.82)
    mats["timber"] = m
    m, _, _ = new_pbr_mat("WhiteTrim", (0.93, 0.92, 0.89, 1.0), roughness=0.42)
    mats["trim"] = m

    # 4. Honey-Oak Hardwood Planks (per-plank variation + realistic wood grain bump)
    m, nt, bsdf = new_pbr_mat("OakPlank", (0.58, 0.39, 0.21, 1.0), roughness=0.44)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    oi = nt.nodes.new("ShaderNodeObjectInfo")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.6, 14.0, 2.0)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 5.5
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Distortion"].default_value = 0.85
    add_v = nt.nodes.new("ShaderNodeVectorMath")
    add_v.operation = "ADD"
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(oi.outputs["Random"], comb.inputs["X"])
    nt.links.new(oi.outputs["Random"], comb.inputs["Y"])
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], add_v.inputs[0])
    nt.links.new(comb.outputs["Vector"], add_v.inputs[1])
    nt.links.new(add_v.outputs["Vector"], noise.inputs["Vector"])

    mix_tone = nt.nodes.new("ShaderNodeMix")
    mix_tone.data_type = "FLOAT"
    mix_tone.inputs["Factor"].default_value = 0.45
    nt.links.new(noise.outputs["Fac"], mix_tone.inputs["A"])
    nt.links.new(oi.outputs["Random"], mix_tone.inputs["B"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.39, 0.24, 0.12, 1.0)
    e_mid = ramp.color_ramp.elements.new(0.55)
    e_mid.color = (0.58, 0.39, 0.21, 1.0)
    ramp.color_ramp.elements[2].position = 0.88
    ramp.color_ramp.elements[2].color = (0.71, 0.52, 0.30, 1.0)

    rgh_ramp = nt.nodes.new("ShaderNodeMapRange")
    rgh_ramp.inputs["To Min"].default_value = 0.34
    rgh_ramp.inputs["To Max"].default_value = 0.56

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.055
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(mix_tone.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(mix_tone.outputs["Result"], rgh_ramp.inputs["Value"])
    nt.links.new(rgh_ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mats["oak_plank"] = m

    # 5. Matte Architectural Grey Desk & Credenza
    m, nt, bsdf = new_pbr_mat("MatteGreyDesk", (0.29, 0.31, 0.33, 1.0), roughness=0.52, metallic=0.05)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 140.0
    n.inputs["Detail"].default_value = 6.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.025
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mats["desk_grey"] = m

    # 6. Accents & Metals
    m, _, _ = new_pbr_mat("ForestGreen", (0.045, 0.24, 0.11, 1.0), roughness=0.38, metallic=0.08)
    mats["forest_green"] = m
    m, _, _ = new_pbr_mat("BlackMetal", (0.03, 0.033, 0.038, 1.0), roughness=0.34, metallic=0.65)
    mats["black_metal"] = m
    m, _, _ = new_pbr_mat("BrushedAlu", (0.72, 0.74, 0.76, 1.0), roughness=0.24, metallic=0.88)
    mats["aluminum"] = m

    # 7. Corner LED Light Bar Diffuser
    m, _, bsdf = new_pbr_mat("CornerLedStrip", (0.85, 0.94, 0.90, 1.0), roughness=0.2)
    bsdf.inputs["Emission Color"].default_value = (0.08, 0.85, 0.62, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 0.0
    mats["led_strip"] = m

    # 8. Oak Stand, Paper, Felt
    m, _, _ = new_pbr_mat("OakStand", (0.56, 0.37, 0.19, 1.0), roughness=0.48)
    mats["oak_stand"] = m
    m, _, _ = new_pbr_mat("CreamPaper", (0.91, 0.89, 0.84, 1.0), roughness=0.78)
    mats["cream_paper"] = m
    m, _, _ = new_pbr_mat("PurePaper", (0.95, 0.95, 0.93, 1.0), roughness=0.68)
    mats["pure_paper"] = m
    m, nt, bsdf = new_pbr_mat("FeltBoard", (0.56, 0.55, 0.52, 1.0), roughness=0.95)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 180.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.09
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mats["felt"] = m

    # 9. Bonsai Materials
    m, _, _ = new_pbr_mat("BonsaiPot", (0.06, 0.065, 0.07, 1.0), roughness=0.42, metallic=0.08)
    mats["bonsai_pot"] = m
    m, _, _ = new_pbr_mat("BonsaiSoil", (0.09, 0.07, 0.045, 1.0), roughness=0.96)
    mats["bonsai_soil"] = m
    m, nt, bsdf = new_pbr_mat("BonsaiBark", (0.19, 0.115, 0.065, 1.0), roughness=0.9)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 28.0
    n.inputs["Detail"].default_value = 10.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mats["bonsai_bark"] = m

    m, nt, bsdf = new_pbr_mat("BonsaiLeaf", (0.075, 0.24, 0.075, 1.0), roughness=0.50)
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.15
    oi = nt.nodes.new("ShaderNodeObjectInfo")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.038, 0.14, 0.042, 1.0)
    e1 = ramp.color_ramp.elements.new(0.5)
    e1.color = (0.072, 0.23, 0.068, 1.0)
    ramp.color_ramp.elements[2].color = (0.125, 0.33, 0.095, 1.0)
    nt.links.new(oi.outputs["Random"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    mats["bonsai_leaf"] = m

    # 10. Window Glass (transparent to shadow rays + crisp subtle glossy reflections)
    m = bpy.data.materials.new("WindowGlass")
    if not m.node_tree:
        m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    lp = nt.nodes.new("ShaderNodeLightPath")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    gloss = nt.nodes.new("ShaderNodeBsdfGlossy")
    gloss.inputs["Roughness"].default_value = 0.04
    mix_vis = nt.nodes.new("ShaderNodeMixShader")
    mix_vis.inputs["Fac"].default_value = 0.08
    nt.links.new(trans.outputs["BSDF"], mix_vis.inputs[1])
    nt.links.new(gloss.outputs["BSDF"], mix_vis.inputs[2])
    nt.links.new(lp.outputs["Is Shadow Ray"], mix.inputs["Fac"])
    nt.links.new(mix_vis.outputs["Shader"], mix.inputs[1])
    nt.links.new(trans.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    mats["window_glass"] = m

    # 11. Image-mapped Crisp UI Surfaces (pre-generated into design/office/generated-tex/)
    mats["monitor_day"] = make_image_mat("MonitorScreenDay", os.path.join(TEX_DIR, "monitor-day.png"), roughness=0.14, emission_strength=0.22)
    mats["monitor_night"] = make_image_mat("MonitorScreenNight", os.path.join(TEX_DIR, "monitor-night.png"), roughness=0.14, emission_strength=0.62)
    mats["calendar_grid"] = make_image_mat("CalendarGrid", os.path.join(TEX_DIR, "calendar.png"), roughness=0.6)
    mats["folder_portico"] = make_image_mat("FolderPortico", os.path.join(TEX_DIR, "folder-portico.png"), roughness=0.65)
    mats["card_assessment"] = make_image_mat("CardAssessment", os.path.join(TEX_DIR, "card-0.png"), roughness=0.5)
    mats["card_project"] = make_image_mat("CardProject", os.path.join(TEX_DIR, "card-1.png"), roughness=0.5)
    mats["card_retainer"] = make_image_mat("CardRetainer", os.path.join(TEX_DIR, "card-2.png"), roughness=0.5)
    mats["lanyard_front"] = make_image_mat("LanyardFront", os.path.join(TEX_DIR, "lanyard.png"), roughness=0.25)
    mats["betrayal_cover"] = make_image_mat("BetrayalCover", os.path.join(TEX_DIR, "betrayal-box.png"), roughness=0.55)
    mats["soccer_tex"] = make_image_mat("SoccerLeather", os.path.join(TEX_DIR, "soccer.png"), roughness=0.38)

    # 12. Playground Materials
    m, _, bsdf = new_pbr_mat("FrostedGlass", (0.92, 0.96, 0.94, 1.0), roughness=0.22)
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.55
    mats["frosted_glass"] = m

    m, _, bsdf = new_pbr_mat("MintAccentLed", (0.15, 0.9, 0.72, 1.0), roughness=0.2)
    bsdf.inputs["Emission Color"].default_value = (0.12, 0.85, 0.65, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 2.0
    mats["mint_led"] = m

    m, _, _ = new_pbr_mat("PcbTeal", (0.02, 0.22, 0.19, 1.0), roughness=0.32, metallic=0.1)
    mats["pcb_teal"] = m
    m, _, _ = new_pbr_mat("BrassGold", (0.78, 0.58, 0.22, 1.0), roughness=0.26, metallic=0.9)
    mats["brass"] = m

    m, _, bsdf = new_pbr_mat("DragonBallGlass", (0.95, 0.42, 0.04, 1.0), roughness=0.05)
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.88
    bsdf.inputs["IOR"].default_value = 1.52
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 1.0
    bsdf.inputs["Emission Color"].default_value = (0.98, 0.38, 0.04, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 0.22
    mats["dragon_glass"] = m

    m, _, bsdf = new_pbr_mat("DragonStarRed", (0.85, 0.06, 0.04, 1.0), roughness=0.25)
    bsdf.inputs["Emission Color"].default_value = (0.95, 0.08, 0.04, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 1.6
    mats["dragon_star"] = m

    m, _, _ = new_pbr_mat("BetrayalBox", (0.045, 0.11, 0.07, 1.0), roughness=0.62)
    mats["betrayal_box"] = m
    m, _, _ = new_pbr_mat("BetrayalParchment", (0.72, 0.64, 0.46, 1.0), roughness=0.72)
    mats["parchment"] = m

    m, _, _ = new_pbr_mat("StudioFloor", (0.95, 0.94, 0.91, 1.0), roughness=0.92)
    mats["studio_floor"] = m

    return mats


# ---------------------------------------------------------------------------
# Monolithic Welded Left Wall (ZERO horizontal seams around window!)
# ---------------------------------------------------------------------------
def build_seamless_left_wall(mats, static_col):
    """Builds the interior plaster face of the left wall as one welded mesh with a window cutout."""
    mesh = bpy.data.meshes.new("LeftWall_PlasterSeamless_Mesh")
    bm = bmesh.new()
    # Outer bounds: Y in [-2.10, 2.14], Z in [0.0, 3.58]
    # Window cutout: Y in [-0.72, 0.78], Z in [1.02, 2.86]
    x_in = -1.94
    x_back = -1.98

    def add_face_with_depth(y0, y1, z0, z1):
        # Front interior face only (coplanar welded!)
        v0 = bm.verts.new((x_in, y0, z0))
        v1 = bm.verts.new((x_in, y1, z0))
        v2 = bm.verts.new((x_in, y1, z1))
        v3 = bm.verts.new((x_in, y0, z1))
        bm.faces.new((v0, v1, v2, v3))

    # 8 surrounding strips around the window cutout — all vertices welded at exact corners!
    ys = [-2.10, -0.72, 0.78, 2.14]
    zs = [0.0, 1.02, 2.86, 3.58]
    for iy in range(3):
        for iz in range(3):
            if iy == 1 and iz == 1:
                continue  # Window opening!
            add_face_with_depth(ys[iy], ys[iy + 1], zs[iz], zs[iz + 1])

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    # Solidify slightly backward by 0.04m
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("LeftWall_PlasterSeamless", mesh)
    obj.data.materials.append(mats["plaster"])
    sol = obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.04
    sol.offset = -1.0
    link_obj(obj, static_col)

    # Core timber & exterior concrete casing behind the seamless plaster sheet
    left_segs = [
        ("LeftWall_Bottom", 4.24, 1.02, 0.02, 0.51),
        ("LeftWall_Top",    4.24, 0.72, 0.02, 3.22),
        ("LeftWall_Front",  1.38, 1.84, -1.41, 1.94),
        ("LeftWall_Back",   1.36, 1.84, 1.46, 1.94),
    ]
    for name, sy, sz, ly, lz in left_segs:
        make_box(name + "_Core", (0.12, sy - 0.02, sz - 0.01), (-2.04, ly, lz), static_col, mats["timber"], bevel=0.002)
        make_box(name + "_Out", (0.04, sy + 0.02, sz + 0.01), (-2.12, ly, lz), static_col, mats["concrete"], bevel=0.003)


def build_room_architecture(mats, static_col):
    make_box("BaseSlab", (4.42, 4.42, 0.16), (0.0, 0.0, -0.105), static_col, mats["concrete"], bevel=0.014)

    # Staggered Honey-Oak Hardwood Floor Planks
    rng = random.Random(2026)
    plank_rows = 18
    floor_min_x, floor_max_x = -1.96, 2.08
    floor_min_y, floor_max_y = -2.08, 1.96
    row_w = (floor_max_y - floor_min_y) / plank_rows
    for r in range(plank_rows):
        y = floor_min_y + (r + 0.5) * row_w
        x_cur = floor_min_x
        board_idx = 0
        while x_cur < floor_max_x - 0.05:
            blen = rng.uniform(1.15, 2.15)
            if x_cur + blen > floor_max_x or (floor_max_x - (x_cur + blen)) < 0.45:
                blen = floor_max_x - x_cur
            cx = x_cur + blen * 0.5
            make_box(
                f"OakPlank_{r}_{board_idx}",
                (blen - 0.004, row_w - 0.004, 0.024),
                (cx, y, -0.012),
                static_col,
                mats["oak_plank"],
                bevel=0.0025,
            )
            x_cur += blen
            board_idx += 1

    # Back Wall (monolithic plaster + timber core + concrete outer casing + exposed studs)
    make_box("BackWall_Plaster", (4.24, 0.04, 3.58), (0.0, 1.96, 1.79), static_col, mats["plaster"], bevel=0.002)
    make_box("BackWall_Core", (4.22, 0.12, 3.55), (0.0, 2.04, 1.775), static_col, mats["timber"], bevel=0.002)
    make_box("BackWall_Outer", (4.38, 0.04, 3.58), (0.04, 2.12, 1.79), static_col, mats["concrete"], bevel=0.004)
    for sx in (-1.75, -1.1, -0.45, 0.2, 0.85, 1.5, 2.06):
        make_box(f"BackStud_{sx:.2f}", (0.07, 0.13, 0.045), (sx, 2.04, 3.56), static_col, mats["timber"], bevel=0.002)

    # Seamless Left Wall + Recessed Double-Hung 6-Pane Window
    build_seamless_left_wall(mats, static_col)
    make_box("Window_Sill", (0.30, 1.66, 0.055), (-1.99, 0.03, 1.01), static_col, mats["trim"], bevel=0.006)
    make_box("Window_Head", (0.24, 1.56, 0.05), (-2.02, 0.03, 2.85), static_col, mats["trim"], bevel=0.004)
    make_box("Window_JambF", (0.24, 0.05, 1.86), (-2.02, -0.72, 1.94), static_col, mats["trim"], bevel=0.004)
    make_box("Window_JambB", (0.24, 0.05, 1.86), (-2.02, 0.78, 1.94), static_col, mats["trim"], bevel=0.004)
    make_box("Window_MeetRail", (0.07, 1.50, 0.055), (-2.05, 0.03, 1.94), static_col, mats["trim"], bevel=0.003)
    make_box("Window_MullionV", (0.045, 0.035, 1.80), (-2.05, 0.03, 1.94), static_col, mats["trim"], bevel=0.002)
    make_box("Window_MullionH1", (0.045, 1.50, 0.03), (-2.05, 0.03, 1.48), static_col, mats["trim"], bevel=0.002)
    make_box("Window_MullionH2", (0.045, 1.50, 0.03), (-2.05, 0.03, 2.40), static_col, mats["trim"], bevel=0.002)
    make_box("Window_Glass", (0.006, 1.48, 1.80), (-2.07, 0.03, 1.94), static_col, mats["window_glass"], bevel=0)

    # Baseboards
    make_box("Baseboard_Back", (4.06, 0.03, 0.13), (0.05, 1.925, 0.065), static_col, mats["trim"], bevel=0.004)
    make_box("Baseboard_Left", (0.03, 4.06, 0.13), (-1.925, -0.05, 0.065), static_col, mats["trim"], bevel=0.004)


def build_desk_and_led_bar(mats, static_col):
    make_box("Desk_Top", (3.12, 1.06, 0.088), (0.22, 1.28, 0.856), static_col, mats["desk_grey"], bevel=0.01)
    make_box("Desk_GreenInlay", (3.124, 0.012, 0.018), (0.22, 0.748, 0.854), static_col, mats["forest_green"], bevel=0.002)
    make_box("Desk_LegL", (0.095, 1.03, 0.83), (-1.29, 1.28, 0.415), static_col, mats["desk_grey"], bevel=0.008)
    make_box("Desk_LegR", (0.095, 1.03, 0.83), (1.73, 1.28, 0.415), static_col, mats["desk_grey"], bevel=0.008)

    # Slim Vertical Corner LED Light Bar (diffuser visible as thin glowing edge + wall wash)
    lx, ly, lz = -1.20, 1.66, 0.90
    rot_z = -math.radians(45)
    make_box("CornerLed_Base", (0.14, 0.14, 0.02), (lx, ly, lz + 0.01), static_col, mats["black_metal"], bevel=0.005, rot=(0, 0, rot_z))
    make_box("CornerLed_Housing", (0.032, 0.038, 0.80), (lx, ly, lz + 0.41), static_col, mats["black_metal"], bevel=0.005, rot=(0, 0, rot_z))
    make_box("CornerLed_Diffuser", (0.038, 0.026, 0.76), (lx - 0.008, ly + 0.008, lz + 0.41), static_col, mats["led_strip"], bevel=0.003, rot=(0, 0, rot_z))


def build_clients_zone(mats, static_col, dyn_col):
    desk_z = 0.90
    make_box("Folder_AGI_Body", (0.34, 0.42, 0.032), (-0.88, 1.24, desk_z + 0.016), static_col, mats["cream_paper"], bevel=0.004, rot=(0, 0, 0.14))
    make_box("Folder_AGI_Spine", (0.045, 0.422, 0.034), (-1.03, 1.22, desk_z + 0.017), static_col, mats["forest_green"], bevel=0.003, rot=(0, 0, 0.14))

    make_box("Folder_Portico_Base", (0.34, 0.42, 0.026), (-0.92, 1.30, desk_z + 0.046), static_col, mats["cream_paper"], bevel=0.003, rot=(0, 0, -0.05))
    make_box("Folder_Portico_Spine", (0.045, 0.422, 0.032), (-1.07, 1.31, desk_z + 0.050), static_col, mats["forest_green"], bevel=0.003, rot=(0, 0, -0.05))
    make_box("Folder_Portico_Cover", (0.34, 0.42, 0.008), (-0.92, 1.30, desk_z + 0.064), dyn_col, mats["pure_paper"], bevel=0.002, rot=(0, -0.04, -0.05))
    make_uv_quad("Folder_Portico_Art", 0.33, 0.41, (-0.92, 1.30, desk_z + 0.069), dyn_col, mats["folder_portico"], rot=(0, -0.04, -0.05), facing="+Z")

    sx, sy = -0.44, 1.32
    make_box("OakStand_Base", (0.48, 0.13, 0.036), (sx, sy, desk_z + 0.018), static_col, mats["oak_stand"], bevel=0.005, rot=(0, 0, -0.16))
    card_mats = [mats["card_assessment"], mats["card_project"], mats["card_retainer"]]
    for i, dx in enumerate((-0.145, 0.0, 0.145)):
        ang = -0.16
        cx = sx + dx * math.cos(ang)
        cy = sy + dx * math.sin(ang)
        make_box(f"EngagementCard_{i}", (0.13, 0.008, 0.19), (cx, cy, desk_z + 0.115), dyn_col, mats["pure_paper"], bevel=0.002, rot=(0.14, 0, ang))
        make_uv_quad(f"EngagementCard_{i}_Art", 0.124, 0.184, (cx + 0.001, cy - 0.0055, desk_z + 0.115), dyn_col, card_mats[i], rot=(0.14, 0, ang), facing="-Y")
        if i == 0:
            make_box("EngagementCard_0_Tab", (0.072, 0.010, 0.022), (cx, cy + 0.014, desk_z + 0.214), dyn_col, mats["forest_green"], bevel=0.004, rot=(0.14, 0, ang))

    make_box("Pinboard_Rail", (1.06, 0.026, 0.25), (-0.70, 1.922, 1.40), static_col, mats["felt"], bevel=0.006)
    for i, px in enumerate((-1.02, -0.70, -0.38)):
        tilt = (-0.04, 0.02, -0.03)[i]
        make_box(f"QuoteCard_{i}", (0.27, 0.006, 0.18), (px, 1.902, 1.39), static_col, mats["pure_paper"], bevel=0.001, rot=(0, tilt, 0))
        make_cyl(f"QuotePin_{i}", 0.010, 0.016, (px, 1.894, 1.455), static_col, mats["black_metal"], verts=16, rot=(math.pi / 2, 0, 0))


def build_monitor_and_peripherals(mats, static_col):
    desk_z = 0.90
    mx, my = 0.36, 1.46
    make_box("iMac_Foot", (0.34, 0.24, 0.014), (mx, my, desk_z + 0.007), static_col, mats["aluminum"], bevel=0.004)
    make_box("iMac_Neck", (0.12, 0.022, 0.26), (mx, my + 0.055, desk_z + 0.13), static_col, mats["aluminum"], bevel=0.004, rot=(-0.10, 0, 0))
    make_box("iMac_Chassis", (0.98, 0.034, 0.62), (mx, my, desk_z + 0.50), static_col, mats["black_metal"], bevel=0.012)
    make_box("iMac_Chin", (0.98, 0.036, 0.082), (mx, my, desk_z + 0.218), static_col, mats["aluminum"], bevel=0.006)
    screen = make_uv_quad("iMac_Screen", 0.92, 0.51, (mx, my - 0.019, desk_z + 0.525), static_col, mats["monitor_day"], facing="-Y")

    make_box("Keyboard_Base", (0.56, 0.185, 0.014), (0.34, 1.03, desk_z + 0.008), static_col, mats["black_metal"], bevel=0.004, rot=(-0.05, 0, 0))
    for r in range(5):
        ky = 0.965 + r * 0.032
        make_box(f"KeyRow_{r}", (0.51, 0.022, 0.008), (0.34, ky, desk_z + 0.016 + r * 0.0015), static_col, mats["black_metal"], bevel=0.002)
    make_uv_sphere("Mouse", 0.048, (0.76, 1.03, desk_z + 0.014), static_col, mats["black_metal"], segs=24, rings=16, scale=(0.82, 1.28, 0.42))
    return screen


def build_bonsai_tree(mats, static_col):
    bx, by, bz = 1.38, 1.24, 0.90
    mesh = bpy.data.meshes.new("BonsaiPot_Mesh")
    bm = bmesh.new()
    segs = 36
    profile = [(0.16, 0.00), (0.20, 0.018), (0.245, 0.075), (0.258, 0.118), (0.232, 0.128), (0.215, 0.102)]
    rings = []
    for rad, h in profile:
        ring = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2
            ring.append(bm.verts.new((math.cos(a) * rad * 1.06, math.sin(a) * rad * 0.94, h)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    pot = bpy.data.objects.new("Bonsai_Pot", mesh)
    pot.location = (bx, by, bz)
    for p in pot.data.polygons:
        p.use_smooth = True
    pot.data.materials.append(mats["bonsai_pot"])
    link_obj(pot, static_col)

    make_uv_sphere("Bonsai_Soil", 0.21, (bx, by, bz + 0.095), static_col, mats["bonsai_soil"], segs=24, rings=12, scale=(1.04, 0.92, 0.18))

    def make_branch(name, pts_r):
        curve_data = bpy.data.curves.new(name + "_Curve", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.bevel_depth = 1.0
        curve_data.bevel_resolution = 4
        curve_data.fill_mode = "FULL"
        spline = curve_data.splines.new("NURBS")
        spline.points.add(len(pts_r) - 1)
        for i, (x, y, z, r) in enumerate(pts_r):
            spline.points[i].co = (bx + x, by + y, bz + z, 1.0)
            spline.points[i].radius = r
        spline.use_endpoint_u = True
        obj = bpy.data.objects.new(name, curve_data)
        obj.data.materials.append(mats["bonsai_bark"])
        link_obj(obj, static_col)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.convert(target="MESH")
        obj.select_set(False)
        for p in obj.data.polygons:
            p.use_smooth = True
        return obj

    make_branch("Bonsai_Trunk", [(0.01, 0.00, 0.09, 0.048), (-0.04, -0.02, 0.20, 0.038), (-0.065, 0.01, 0.33, 0.030), (0.015, -0.01, 0.45, 0.022), (0.05, -0.02, 0.56, 0.013)])
    make_branch("Bonsai_BranchL", [(-0.05, -0.01, 0.27, 0.024), (-0.14, -0.04, 0.34, 0.016), (-0.23, -0.06, 0.41, 0.008)])
    make_branch("Bonsai_BranchR", [(-0.015, 0.005, 0.38, 0.022), (0.10, 0.03, 0.42, 0.014), (0.22, 0.05, 0.46, 0.008)])
    make_branch("Bonsai_BranchB", [(0.005, 0.0, 0.44, 0.018), (-0.08, 0.06, 0.50, 0.012), (-0.14, 0.10, 0.54, 0.007)])
    make_branch("Bonsai_BranchF", [(0.03, -0.01, 0.48, 0.015), (0.11, -0.06, 0.52, 0.010), (0.16, -0.09, 0.55, 0.006)])
    make_branch("Bonsai_Root1", [(0.0, 0.0, 0.125, 0.022), (0.09, -0.05, 0.11, 0.013), (0.14, -0.08, 0.098, 0.006)])
    make_branch("Bonsai_Root2", [(-0.01, 0.0, 0.125, 0.020), (-0.09, -0.04, 0.11, 0.012), (-0.14, -0.06, 0.098, 0.006)])
    make_branch("Bonsai_Root3", [(0.0, 0.01, 0.125, 0.018), (0.02, 0.09, 0.11, 0.011), (0.04, 0.14, 0.098, 0.006)])

    # Finer, denser organic micro-leaf tufts (~640 clusters!)
    rng = random.Random(4207)
    pads = [
        (0.05, -0.02, 0.60, 0.175, 0.145, 0.062, 180),
        (-0.22, -0.06, 0.44, 0.15, 0.125, 0.050, 130),
        (0.21, 0.05, 0.48, 0.15, 0.125, 0.052, 130),
        (-0.13, 0.09, 0.55, 0.125, 0.105, 0.045, 100),
        (0.15, -0.08, 0.55, 0.115, 0.095, 0.044, 95),
    ]
    tuft_mesh = bpy.data.meshes.new("BonsaiTuft_Base")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.025)
    for v in bm.verts:
        v.co.z *= 0.55
        v.co *= 0.85 + 0.28 * math.sin(v.co.x * 55) * math.cos(v.co.y * 55)
    bm.to_mesh(tuft_mesh)
    bm.free()
    for p in tuft_mesh.polygons:
        p.use_smooth = True
    tuft_mesh.materials.append(mats["bonsai_leaf"])

    idx = 0
    for px, py, pz, rx, ry, rz, count in pads:
        for _ in range(count):
            a = rng.uniform(0, math.pi * 2)
            rad = math.sqrt(rng.uniform(0, 1))
            lx = bx + px + math.cos(a) * rad * rx
            ly = by + py + math.sin(a) * rad * ry
            dome = math.cos(rad * math.pi * 0.5)
            lz = bz + pz + rng.uniform(-0.45, 0.55) * rz * (0.7 + dome * 0.8)
            tuft = bpy.data.objects.new(f"BonsaiLeaf_{idx}", tuft_mesh)
            tuft.location = (lx, ly, lz)
            tuft.rotation_euler = (rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), rng.uniform(0, 6.28))
            s = rng.uniform(0.7, 1.32)
            tuft.scale = (s * 1.15, s * 0.92, s * 0.68)
            link_obj(tuft, static_col)
            idx += 1


def build_back_wall_gallery(mats, static_col, dyn_col):
    # 5 Framed Recognitions with REAL UV-mapped site images!
    frames = [
        ("Frame_Patent2020", -1.04, 2.54, 0.54, 0.70, "recognition-patent-2020-thumb.jpg"),
        ("Frame_Patent2019", -0.42, 2.54, 0.54, 0.70, "recognition-patent-2019-thumb.jpg"),
        ("Frame_TechAlley",  -1.14, 1.88, 0.36, 0.44, "recognition-techalley-2022-thumb.jpg"),
        ("Frame_TechCrunch", -0.68, 1.88, 0.48, 0.36, "recognition-techcrunch-2021-thumb.jpg"),
        ("Frame_CoolCo",     -0.25, 1.88, 0.33, 0.38, "recognition-cool-companies-2019-thumb.png"),
    ]
    for name, fx, fz, fw, fh, img_name in frames:
        make_box(name + "_Frame", (fw, 0.032, fh), (fx, 1.922, fz), static_col, mats["black_metal"], bevel=0.003)
        make_box(name + "_Mat", (fw - 0.055, 0.008, fh - 0.055), (fx, 1.904, fz), static_col, mats["pure_paper"], bevel=0)
        art_mat = make_image_mat(name + "_ArtMat", os.path.join(SHOWCASE_DIR, img_name), roughness=0.45)
        make_uv_quad(name + "_Art", fw - 0.11, fh - 0.11, (fx, 1.898, fz), static_col, art_mat, facing="-Y")

    # Analog Wall Clock
    cx, cy, cz = 0.56, 1.916, 2.56
    make_cyl("Clock_Rim", 0.245, 0.048, (cx, cy, cz), static_col, mats["black_metal"], verts=40, rot=(math.pi / 2, 0, 0), bevel=0.004)
    make_cyl("Clock_Face", 0.218, 0.050, (cx, cy - 0.002, cz), static_col, mats["pure_paper"], verts=40, rot=(math.pi / 2, 0, 0))
    for i in range(12):
        a = (i / 12.0) * math.pi * 2
        major = (i % 3 == 0)
        tx = cx + math.sin(a) * 0.178
        tz = cz + math.cos(a) * 0.178
        make_box(f"ClockTick_{i}", (0.011 if major else 0.006, 0.006, 0.032 if major else 0.020), (tx, cy - 0.028, tz), static_col, mats["black_metal"], bevel=0, rot=(0, a, 0))
    # Dynamic clock hands (origin centered at dial center so Three.js rotates them live!)
    for hname, w, h, yoff, mat in (
        ("Clock_HourHand", 0.014, 0.115, -0.033, mats["black_metal"]),
        ("Clock_MinHand",  0.010, 0.158, -0.036, mats["black_metal"]),
        ("Clock_SecHand",  0.005, 0.170, -0.039, mats["forest_green"]),
    ):
        mesh = bpy.data.meshes.new(hname + "_Mesh")
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(w, 0.006, h), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(0.0, 0.0, h * 0.36), verts=bm.verts)
        bm.to_mesh(mesh)
        bm.free()
        ho = bpy.data.objects.new(hname, mesh)
        ho.location = (cx, cy + yoff, cz)
        ho.data.materials.append(mat)
        link_obj(ho, dyn_col)
    bpy.data.objects["Clock_HourHand"].rotation_euler = (0, -0.75, 0)
    bpy.data.objects["Clock_MinHand"].rotation_euler = (0, 1.15, 0)
    make_uv_sphere("Clock_CenterPin", 0.013, (cx, cy - 0.041, cz), dyn_col, mats["forest_green"], segs=16, rings=10)

    # Wall Calendar with crisp UV-mapped grid!
    make_box("Calendar_Body", (0.46, 0.018, 0.48), (1.22, 1.922, 2.52), static_col, mats["pure_paper"], bevel=0.003)
    make_uv_quad("Calendar_Art", 0.456, 0.476, (1.22, 1.911, 2.52), static_col, mats["calendar_grid"], facing="-Y")

    # Relocated Hanging Green Lanyard & Frosted Glass Badge
    lx, ly, lz = 1.48, 1.90, 2.08
    make_cyl("Lanyard_Peg", 0.014, 0.075, (lx, ly + 0.02, lz), static_col, mats["brass"], verts=16, rot=(math.pi / 2, 0, 0))
    make_box("Lanyard_Strap", (0.028, 0.006, 0.25), (lx, ly - 0.005, lz - 0.125), static_col, mats["forest_green"], bevel=0.001)
    make_box("Lanyard_Clasp", (0.036, 0.012, 0.036), (lx, ly - 0.006, lz - 0.255), static_col, mats["aluminum"], bevel=0.003)
    make_box("Lanyard_Badge", (0.165, 0.010, 0.245), (lx, ly - 0.008, lz - 0.39), static_col, mats["frosted_glass"], bevel=0.005)
    make_uv_quad("Lanyard_Art", 0.155, 0.235, (lx, ly - 0.014, lz - 0.39), static_col, mats["lanyard_front"], facing="-Y")


def build_playground_zone(mats, static_col, dyn_col):
    make_box("Credenza_Top", (0.58, 1.76, 0.052), (-1.62, 0.0, 0.62), static_col, mats["desk_grey"], bevel=0.008)
    make_box("Credenza_Lower", (0.54, 1.70, 0.040), (-1.62, 0.0, 0.19), static_col, mats["desk_grey"], bevel=0.006)
    make_box("Credenza_LegF", (0.55, 0.048, 0.61), (-1.62, -0.82, 0.305), static_col, mats["desk_grey"], bevel=0.006)
    make_box("Credenza_LegB", (0.55, 0.048, 0.61), (-1.62, 0.82, 0.305), static_col, mats["desk_grey"], bevel=0.006)

    top_z = 0.646
    dj_x, dj_y = -1.60, -0.44
    make_box("DJ_Body", (0.34, 0.60, 0.046), (dj_x, dj_y, top_z + 0.023), static_col, mats["black_metal"], bevel=0.006)
    for dy in (-0.18, 0.18):
        make_cyl(f"DJ_Jog_{dy:.2f}", 0.092, 0.020, (dj_x, dj_y + dy, top_z + 0.052), static_col, mats["black_metal"], verts=32, bevel=0.003)
        make_cyl(f"DJ_Ring_{dy:.2f}", 0.095, 0.006, (dj_x, dj_y + dy, top_z + 0.054), static_col, mats["mint_led"], verts=32)
    for k in range(4):
        make_box(f"DJ_Pad_{k}", (0.026, 0.026, 0.010), (dj_x + 0.105, dj_y - 0.07 + k * 0.046, top_z + 0.049), static_col, mats["mint_led"], bevel=0.002)

    hx, hy = -1.62, 0.06
    make_cyl("HP_Base", 0.068, 0.016, (hx, hy, top_z + 0.008), static_col, mats["aluminum"], verts=28, bevel=0.003)
    make_cyl("HP_Rod", 0.010, 0.26, (hx, hy, top_z + 0.138), static_col, mats["aluminum"], verts=16)
    curve_data = bpy.data.curves.new("HP_BandCurve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.016
    curve_data.bevel_resolution = 4
    sp = curve_data.splines.new("POLY")
    sp.points.add(12)
    for i in range(13):
        a = (i / 12.0) * math.pi
        sp.points[i].co = (hx, hy + math.cos(a) * 0.088, top_z + 0.165 + math.sin(a) * 0.10, 1.0)
    hb = bpy.data.objects.new("HP_Headband", curve_data)
    hb.data.materials.append(mats["black_metal"])
    link_obj(hb, static_col)
    bpy.context.view_layer.objects.active = hb
    hb.select_set(True)
    bpy.ops.object.convert(target="MESH")
    hb.select_set(False)
    for dy in (-0.086, 0.086):
        make_cyl(f"HP_Cup_{dy:.2f}", 0.052, 0.042, (hx, hy + dy, top_z + 0.145), static_col, mats["black_metal"], verts=28, rot=(math.pi / 2, 0, 0), bevel=0.008)

    px, py = -1.58, 0.42
    make_box("Pi_Stand", (0.15, 0.20, 0.016), (px, py, top_z + 0.008), static_col, mats["frosted_glass"], bevel=0.003)
    make_box("Pi_PCB", (0.012, 0.20, 0.135), (px, py, top_z + 0.08), static_col, mats["pcb_teal"], bevel=0.002, rot=(0, -0.32, 0))
    make_box("Pi_Chip", (0.020, 0.044, 0.044), (px + 0.010, py, top_z + 0.082), static_col, mats["black_metal"], bevel=0.002, rot=(0, -0.32, 0))
    make_box("Pi_USB", (0.034, 0.038, 0.040), (px + 0.016, py - 0.072, top_z + 0.058), static_col, mats["aluminum"], bevel=0.002, rot=(0, -0.32, 0))
    make_box("Pi_GPIO", (0.014, 0.14, 0.016), (px - 0.012, py, top_z + 0.132), static_col, mats["brass"], bevel=0.001, rot=(0, -0.32, 0))
    make_uv_sphere("Pi_LED", 0.008, (px + 0.018, py + 0.068, top_z + 0.122), static_col, mats["mint_led"], segs=12, rings=8)

    dbx, dby = -1.58, 0.72
    make_cyl("DragonBall_Ring", 0.058, 0.016, (dbx, dby, top_z + 0.008), static_col, mats["black_metal"], verts=28, bevel=0.004)
    db_r = 0.088
    make_uv_sphere("DragonBall_Orb", db_r, (dbx, dby, top_z + 0.016 + db_r), dyn_col, mats["dragon_glass"], segs=36, rings=24)
    for i, (sx, sy, sz) in enumerate(((-0.026, -0.014, 0.024), (0.026, 0.016, 0.020), (-0.022, 0.014, -0.022), (0.024, -0.012, -0.020))):
        make_uv_sphere(f"DragonStar_{i}", 0.014, (dbx + sx, dby + sy, top_z + 0.016 + db_r + sz), dyn_col, mats["dragon_star"], segs=12, rings=8)

    low_z = 0.21
    make_box("Betrayal_Box", (0.44, 0.56, 0.105), (-1.58, -0.14, low_z + 0.0525), static_col, mats["betrayal_box"], bevel=0.006, rot=(0, 0, -0.08))
    make_uv_quad("Betrayal_CoverArt", 0.43, 0.55, (-1.58, -0.14, low_z + 0.106), static_col, mats["betrayal_cover"], rot=(0, 0, -0.08 - math.pi / 2), facing="+Z")
    make_box("HauntTile_1", (0.14, 0.14, 0.012), (-1.54, 0.30, low_z + 0.006), static_col, mats["parchment"], bevel=0.002, rot=(0, 0, 0.22))
    make_box("HauntTile_2", (0.14, 0.14, 0.012), (-1.46, 0.38, low_z + 0.016), static_col, mats["betrayal_box"], bevel=0.002, rot=(0, 0, -0.35))
    make_box("HauntDie", (0.056, 0.056, 0.056), (-1.48, 0.54, low_z + 0.028), dyn_col, mats["pure_paper"], bevel=0.009)

    # Smooth UV-mapped Stitched Leather Soccer Ball (true FIFA size 5!)
    sb_r = 0.125
    make_uv_sphere("SoccerBall", sb_r, (0.14, -0.28, sb_r), dyn_col, mats["soccer_tex"], segs=36, rings=24)


def setup_camera_and_studio_floor(mats, static_col):
    ground = make_box("Studio_Ground", (40.0, 40.0, 0.02), (0.0, 0.0, -0.195), static_col, mats["studio_floor"], bevel=0)

    cam_data = bpy.data.cameras.new("StudioCamera")
    cam_data.lens = 54.0
    cam_obj = bpy.data.objects.new("StudioCamera", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    # Museum-grade full isometric cube framing matching office-daylight-concept.jpg!
    cam_obj.location = (8.15, -8.35, 6.45)
    direction = Vector((-0.05, 0.04, 1.38)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj
    return cam_obj, ground


def build_lights():
    light_col = ensure_collection("Lights")
    lights = {}

    sun_data = bpy.data.lights.new("Sun_Window", type="SUN")
    sun_data.energy = 4.6
    sun_data.angle = math.radians(3.2)
    sun_data.color = (1.0, 0.95, 0.87)
    sun_obj = bpy.data.objects.new("Sun_Window", sun_data)
    sun_obj.location = (-5.5, -1.2, 5.2)
    sun_dir = Vector((0.3, 0.6, 0.3)) - sun_obj.location
    sun_obj.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()
    link_obj(sun_obj, light_col)
    lights["sun"] = sun_obj

    win_data = bpy.data.lights.new("Window_Portal", type="AREA")
    win_data.shape = "RECTANGLE"
    win_data.size = 1.48
    win_data.size_y = 1.78
    win_data.energy = 115.0
    win_data.color = (0.94, 0.97, 1.0)
    win_obj = bpy.data.objects.new("Window_Portal", win_data)
    win_obj.location = (-2.18, 0.03, 1.94)
    win_obj.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    link_obj(win_obj, light_col)
    lights["window_portal"] = win_obj

    key_data = bpy.data.lights.new("Studio_Softbox", type="AREA")
    key_data.shape = "RECTANGLE"
    key_data.size = 4.5
    key_data.size_y = 4.5
    key_data.energy = 165.0
    key_data.color = (1.0, 0.985, 0.96)
    key_obj = bpy.data.objects.new("Studio_Softbox", key_data)
    key_obj.location = (3.4, -3.6, 6.2)
    key_dir = Vector((0.0, 0.0, 1.0)) - key_obj.location
    key_obj.rotation_euler = key_dir.to_track_quat("-Z", "Y").to_euler()
    link_obj(key_obj, light_col)
    lights["studio_softbox"] = key_obj

    led_data = bpy.data.lights.new("MintLed_Corner", type="AREA")
    led_data.shape = "RECTANGLE"
    led_data.size = 0.06
    led_data.size_y = 0.74
    led_data.energy = 0.0
    led_data.color = (0.10, 0.85, 0.64)
    led_data.spread = math.radians(118)
    led_obj = bpy.data.objects.new("MintLed_Corner", led_data)
    led_obj.location = (-1.24, 1.70, 1.30)
    led_dir = Vector((-1.90, 1.92, 1.30)) - led_obj.location
    led_obj.rotation_euler = led_dir.to_track_quat("-Z", "Y").to_euler()
    link_obj(led_obj, light_col)
    lights["mint_led"] = led_obj

    mon_data = bpy.data.lights.new("MintLed_Monitor", type="AREA")
    mon_data.shape = "RECTANGLE"
    mon_data.size = 0.78
    mon_data.size_y = 0.36
    mon_data.energy = 0.0
    mon_data.color = (0.12, 0.82, 0.62)
    mon_data.spread = math.radians(110)
    mon_obj = bpy.data.objects.new("MintLed_Monitor", mon_data)
    mon_obj.location = (0.36, 1.56, 1.44)
    mon_dir = Vector((0.36, 1.94, 1.44)) - mon_obj.location
    mon_obj.rotation_euler = mon_dir.to_track_quat("-Z", "Y").to_euler()
    link_obj(mon_obj, light_col)
    lights["mint_monitor"] = mon_obj

    db_data = bpy.data.lights.new("DragonBall_Glow", type="POINT")
    db_data.energy = 0.0
    db_data.shadow_soft_size = 0.06
    db_data.color = (1.0, 0.56, 0.14)
    db_obj = bpy.data.objects.new("DragonBall_Glow", db_data)
    db_obj.location = (-1.56, 0.72, 0.76)
    link_obj(db_obj, light_col)
    lights["dragon_glow"] = db_obj

    return lights


def set_lighting_mode(mode, lights, mats, screen_obj):
    scene = bpy.context.scene
    world = scene.world
    if world is None:
        world = bpy.data.worlds.new("StudioWorld")
        scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")

    led_bsdf = mats["led_strip"].node_tree.nodes.get("Principled BSDF")
    floor_bsdf = mats["studio_floor"].node_tree.nodes.get("Principled BSDF")

    if mode == "day":
        bg.inputs["Color"].default_value = (0.94, 0.93, 0.90, 1.0)
        bg.inputs["Strength"].default_value = 0.55
        floor_bsdf.inputs["Base Color"].default_value = (0.95, 0.94, 0.91, 1.0)
        lights["sun"].data.energy = 4.6
        lights["window_portal"].data.energy = 115.0
        lights["window_portal"].data.color = (0.95, 0.97, 1.0)
        lights["studio_softbox"].data.energy = 165.0
        lights["studio_softbox"].data.color = (1.0, 0.985, 0.96)
        lights["mint_led"].data.energy = 0.0
        lights["mint_monitor"].data.energy = 0.0
        lights["dragon_glow"].data.energy = 0.0
        led_bsdf.inputs["Emission Strength"].default_value = 0.0
        if screen_obj is not None:
            screen_obj.data.materials[0] = mats["monitor_day"]
        scene.view_settings.exposure = 0.22
    else:
        bg.inputs["Color"].default_value = (0.018, 0.023, 0.031, 1.0)
        bg.inputs["Strength"].default_value = 0.36
        floor_bsdf.inputs["Base Color"].default_value = (0.022, 0.027, 0.035, 1.0)
        lights["sun"].data.energy = 0.0
        lights["window_portal"].data.energy = 24.0
        lights["window_portal"].data.color = (0.45, 0.62, 0.90)
        lights["studio_softbox"].data.energy = 38.0
        lights["studio_softbox"].data.color = (0.74, 0.82, 0.95)
        lights["mint_led"].data.energy = 15.0
        lights["mint_monitor"].data.energy = 11.0
        lights["dragon_glow"].data.energy = 2.2
        led_bsdf.inputs["Emission Strength"].default_value = 7.0
        if screen_obj is not None:
            screen_obj.data.materials[0] = mats["monitor_night"]
        scene.view_settings.exposure = 0.28


def bake_and_export(static_col, dyn_col, lights, mats, screen_obj):
    import time

    ground = bpy.data.objects.get("Studio_Ground")
    if ground:
        ground.hide_render = True
        ground.hide_viewport = True

    # Keep razor-sharp graphic-art quads & window glass separate from the room lightmap atlas
    # so text/images stay crisp when zooming into Apps, Showcase, Contact, and Playground!
    crisp_art_names = {
        "iMac_Screen",
        "Calendar_Art",
        "Lanyard_Art",
        "Betrayal_CoverArt",
        "Window_Glass",
    }

    def is_crisp_art(o):
        return o.name in crisp_art_names or (
            o.name.startswith("Frame_") and o.name.endswith("_Art")
        )

    all_static = [
        o for o in static_col.objects if o.type == "MESH" and o.name != "Studio_Ground"
    ]
    bonsai_leaves = [o for o in all_static if o.name.startswith("BonsaiLeaf_")]
    crisp_meshes = [o for o in all_static if is_crisp_art(o)]
    arch_meshes = [
        o
        for o in all_static
        if not o.name.startswith("BonsaiLeaf_") and not is_crisp_art(o)
    ]

    print(
        f"[Bake] Preparing {len(arch_meshes)} arch meshes + {len(bonsai_leaves)} bonsai tufts + {len(crisp_meshes)} crisp art meshes...",
        flush=True,
    )

    # 1) Join Bonsai Foliage into ONE mesh (baked via fast Cycles Vertex Colors)
    for o in bonsai_leaves:
        if o.data.users > 1:
            o.data = o.data.copy()
    bpy.ops.object.select_all(action="DESELECT")
    for o in bonsai_leaves:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bonsai_leaves[0]
    bpy.ops.object.join()
    canopy = bpy.context.active_object
    canopy.name = "Bonsai_Canopy"

    # 2) Apply modifiers on architectural meshes (drop micro-bevels on oak planks to keep GLB & bake fast)
    bpy.ops.object.select_all(action="DESELECT")
    for o in arch_meshes:
        if o.data.users > 1:
            o.data = o.data.copy()
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        for mod in list(o.modifiers):
            if mod.type == "BEVEL" and o.name.startswith("OakPlank_"):
                o.modifiers.remove(mod)
                continue
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass
        if len(o.data.uv_layers) == 0:
            o.data.uv_layers.new(name="UVMap")
        else:
            o.data.uv_layers[0].name = "UVMap"
        o.select_set(False)

    bpy.ops.object.select_all(action="DESELECT")
    for o in arch_meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arch_meshes[0]
    bpy.ops.object.join()
    baked_room = bpy.context.active_object
    baked_room.name = "StudioRoom_Baked"
    t0 = time.time()
    print(
        f"[Bake] Joined StudioRoom_Baked ({len(baked_room.data.polygons)} polys). Unwrapping BakeUV...",
        flush=True,
    )

    # Clear legacy UV layers so Cycles bakes strictly into one clean, non-overlapping BakeUV
    for uv in list(baked_room.data.uv_layers):
        baked_room.data.uv_layers.remove(uv)
    bake_uv = baked_room.data.uv_layers.new(name="BakeUV")
    baked_room.data.uv_layers.active = bake_uv
    bake_uv.active_render = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    print(f"[Bake] Unwrap complete in {time.time() - t0:.2f}s!", flush=True)

    # Switch Cycles GPU backend to CUDA for fast, firefly-free denoised baking on RTX 3060 Ti
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "CUDA"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "CUDA"

    scene = bpy.context.scene
    scene.cycles.device = "GPU"
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.012
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_input_passes = "RGB"
    scene.cycles.sample_clamp_direct = 8.0
    scene.cycles.sample_clamp_indirect = 2.2
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.render.bake.margin = 6
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    for mode in ("day", "night"):
        set_lighting_mode(mode, lights, mats, screen_obj)
        scene.cycles.samples = 128 if mode == "day" else 224

        # A) Bake velvety 2048x2048 Cycles Combined map onto StudioRoom_Baked
        scene.render.bake.target = "IMAGE_TEXTURES"
        img_name = f"Baked_{mode}"
        bake_img = bpy.data.images.new(img_name, width=2048, height=2048, alpha=False)
        temp_nodes = []
        for slot in baked_room.material_slots:
            if slot.material and slot.material.node_tree:
                nt = slot.material.node_tree
                node = nt.nodes.new("ShaderNodeTexImage")
                node.image = bake_img
                nt.nodes.active = node
                temp_nodes.append((nt, node))

        bpy.ops.object.select_all(action="DESELECT")
        baked_room.select_set(True)
        bpy.context.view_layer.objects.active = baked_room
        t_bake = time.time()
        print(f"[Bake] Baking 2048x2048 Cycles Combined map for {mode}...", flush=True)
        bpy.ops.object.bake(type="COMBINED")
        print(f"[Bake] {mode} room bake finished in {time.time() - t_bake:.2f}s!", flush=True)

        out_png = os.path.join(MODELS_DIR, f"office-baked-{mode}.png")
        scene.render.image_settings.file_format = "PNG"
        bake_img.save_render(filepath=out_png, scene=scene)
        print(f"[Bake] Saved AgX-baked {out_png}", flush=True)

        for nt, node in temp_nodes:
            nt.nodes.remove(node)

        # B) Fast Cycles Vertex-Color bake on Bonsai_Canopy
        scene.render.bake.target = "VERTEX_COLORS"
        attr_name = "ColDay" if mode == "day" else "ColNight"
        vcol = canopy.data.color_attributes.new(
            name=attr_name, type="BYTE_COLOR", domain="CORNER"
        )
        canopy.data.color_attributes.active_color = vcol
        bpy.ops.object.select_all(action="DESELECT")
        canopy.select_set(True)
        bpy.context.view_layer.objects.active = canopy
        t_leaf = time.time()
        print(f"[Bake] Baking Bonsai_Canopy vertex colors for {mode}...", flush=True)
        bpy.ops.object.bake(type="COMBINED")
        print(f"[Bake] {mode} canopy bake finished in {time.time() - t_leaf:.2f}s!", flush=True)

    # Restore day monitor material on screen_obj for default export
    if screen_obj is not None:
        screen_obj.data.materials[0] = mats["monitor_day"]

    # Collapse baked_room to ONE clean UV-mapped material (BakeUV only)
    baked_room.data.materials.clear()
    baked_mat, _, _ = new_pbr_mat("BakedStudioMat", (1, 1, 1, 1), roughness=1.0)
    baked_room.data.materials.append(baked_mat)

    # Wire ColDay into BonsaiCanopyBaked and export ALL vertex colors (COLOR_0=ColDay, COLOR_1=ColNight)
    canopy.data.color_attributes.active_color = canopy.data.color_attributes["ColDay"]
    canopy.data.color_attributes.render_color_index = 0
    canopy.data.materials.clear()
    canopy_mat, c_nt, c_bsdf = new_pbr_mat("BonsaiCanopyBaked", (1, 1, 1, 1), roughness=0.8)
    vcol_node = c_nt.nodes.new("ShaderNodeVertexColor")
    vcol_node.layer_name = "ColDay"
    c_nt.links.new(vcol_node.outputs["Color"], c_bsdf.inputs["Base Color"])
    canopy.data.materials.append(canopy_mat)

    for o in list(dyn_col.objects) + crisp_meshes:
        if o.type == "MESH":
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            for mod in list(o.modifiers):
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except Exception:
                    pass

    bpy.ops.object.select_all(action="DESELECT")
    baked_room.select_set(True)
    canopy.select_set(True)
    for o in crisp_meshes:
        o.select_set(True)
    for o in dyn_col.objects:
        o.select_set(True)
    glb_path = os.path.join(MODELS_DIR, "office-studio.glb")
    print(f"[Export] Exporting Draco WebP GLB -> {glb_path}", flush=True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=True,
        export_attributes=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[Export] Saved {glb_path}", flush=True)


def main():
    clear_scene()
    configure_cycles(samples=72, width=1440, height=810)

    static_col = ensure_collection("StudioStatic")
    dyn_col = ensure_collection("StudioDynamic")
    mats = build_materials()

    build_room_architecture(mats, static_col)
    build_desk_and_led_bar(mats, static_col)
    build_clients_zone(mats, static_col, dyn_col)
    screen_obj = build_monitor_and_peripherals(mats, static_col)
    build_bonsai_tree(mats, static_col)
    build_back_wall_gallery(mats, static_col, dyn_col)
    build_playground_zone(mats, static_col, dyn_col)
    setup_camera_and_studio_floor(mats, static_col)
    lights = build_lights()

    set_lighting_mode("day", lights, mats, screen_obj)
    blend_path = os.path.join(OUT_DIR, "studio.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[Saved] {blend_path}")

    if DO_PREVIEW:
        for mode in ("day", "night"):
            set_lighting_mode(mode, lights, mats, screen_obj)
            out_img = os.path.join(SCRATCH_PREVIEW_DIR, f"cycles-{mode}.png")
            bpy.context.scene.render.filepath = out_img
            print(f"[Render] Rendering Cycles {mode} preview -> {out_img}")
            bpy.ops.render.render(write_still=True)

    if DO_BAKE:
        bake_and_export(static_col, dyn_col, lights, mats, screen_obj)


if __name__ == "__main__":
    main()
