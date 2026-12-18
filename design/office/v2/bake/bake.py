"""Bake diffuse lighting (direct + indirect, colour off) into each lightmap atlas, as 32-bit float EXR.

  blender -b <work>/prepared.blend --python design/office/v2/bake/bake.py -- [--samples 1024] [--atlases room,wall]
      [--modes day,night,led,backlight,spill]
Writes <work>/exr/<atlas>_<mode>.exr. Modes:
  day, night  the render_lookdev.py rigs without the LED bar and monitor lights (the glow bake holds those)
  led         only the LED bar (LED_WallWash and the diffuser's emission), lit white at its night level
  backlight   only Monitor_Backlight, lit white
  spill       only Monitor_Spill, lit white
Movers (DYN_*) are hidden. Transparent surfaces get a stand-in diffuse material and are invisible to
other rays, so they are lit without blocking light.
"""

import argparse
import pathlib
import sys

import bpy

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

DAY = {"world": "World_Day", "rig": "RIG_Day"}
NIGHT = {"world": "World_Night", "rig": "RIG_Night"}
ALL_EMITTER_LIGHTS = sum(C.EMITTER_LIGHTS.values(), [])


def gpu(sc):
    sc.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        sc.cycles.device = "GPU"
    except Exception as e:
        print("GPU setup failed, using CPU:", e)


def black_world():
    w = bpy.data.worlds.get("World_Black") or bpy.data.worlds.new("World_Black")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
    return w


def bsdf(name):
    m = bpy.data.materials.get(name)
    return next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m else None


def set_mode(sc, mode):
    led = bsdf("LEDDiffuser")
    core = bsdf("WallCore")
    rig_lights = [o for c in ("RIG_Day", "RIG_Night") for o in bpy.data.collections[c].all_objects if o.type == "LIGHT"]
    for o in rig_lights:
        o.hide_render = False
        o.data.color = o.data.get("src_color", o.data.color)
    led.inputs["Emission Strength"].default_value = 0.0
    if core:
        core.inputs["Emission Strength"].default_value = sc["core_glow"]
    if mode in ("day", "night"):
        m = DAY if mode == "day" else NIGHT
        sc.world = bpy.data.worlds[m["world"]]
        for rig in ("RIG_Day", "RIG_Night"):
            bpy.data.collections[rig].hide_render = rig != m["rig"]
        for o in rig_lights:
            if o.name in ALL_EMITTER_LIGHTS:
                o.hide_render = True
        return
    sc.world = black_world()
    bpy.data.collections["RIG_Day"].hide_render = True
    bpy.data.collections["RIG_Night"].hide_render = False
    if core:
        core.inputs["Emission Strength"].default_value = 0.0
    keep = C.EMITTER_LIGHTS[mode]
    for o in rig_lights:
        o.hide_render = o.name not in keep
        if o.name in keep:
            o.data.color = (1, 1, 1)
    if mode == "led":
        led.inputs["Emission Color"].default_value = (1, 1, 1, 1)
        led.inputs["Emission Strength"].default_value = C.LED_EMISSION_NIGHT


def prepare_scene(sc):
    for o in bpy.data.objects:
        if o.name.startswith("DYN_") or o.name.startswith("Outside_"):
            o.hide_render = True
    for o in bpy.data.objects:
        if o.type == "LIGHT":
            o.data["src_color"] = tuple(o.data.color)
    core = bsdf("WallCore")
    sc["core_glow"] = core.inputs["Emission Strength"].default_value if core else 0.0
    stand_in = bpy.data.materials.new("BakeGhost")
    stand_in.use_nodes = True
    stand_in.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.9, 0.9, 0.9, 1)
    for o in bpy.data.objects:
        if o.get("ghost"):
            for attr in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow",
                         "visible_volume_scatter"):
                setattr(o, attr, False)
            o.data.materials.clear()
            o.data.materials.append(stand_in.copy())


def bake_atlas(sc, atlas, objs, res, mode):
    img = bpy.data.images.new(f"{atlas}_{mode}", res, res, alpha=True, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    for o in objs:
        for m in o.data.materials:
            nt = m.node_tree
            n = nt.nodes.get("LM_TARGET") or nt.nodes.new("ShaderNodeTexImage")
            n.name = "LM_TARGET"
            n.image = img
            nt.nodes.active = n
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=True, margin=C.ATLASES[atlas]["pad"],
                        margin_type="ADJACENT_FACES", target="IMAGE_TEXTURES", uv_layer=C.LM_UV)
    C.EXR.mkdir(parents=True, exist_ok=True)
    path = C.EXR / f"{atlas}_{mode}.exr"
    img.filepath_raw = str(path)
    img.file_format = "OPEN_EXR"
    sc.render.image_settings.color_depth = "32"
    img.save_render(str(path), scene=sc)
    print("baked", path)
    bpy.data.images.remove(img)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", type=int, default=1024)
    ap.add_argument("--atlases", default="")
    ap.add_argument("--modes", default="day,night,led,backlight,spill")
    a = ap.parse_args(argv)
    sc = bpy.context.scene
    gpu(sc)
    sc.cycles.samples = a.samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 8
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.image_settings.color_depth = "32"
    sc.render.image_settings.exr_codec = "ZIP"
    meta = C.load_meta()["atlases"]
    prepare_scene(sc)
    names = a.atlases.split(",") if a.atlases else list(meta)
    for mode in a.modes.split(","):
        set_mode(sc, mode)
        for atlas in names:
            objs = [bpy.data.objects[n] for n in meta[atlas]["objects"]]
            bake_atlas(sc, atlas, objs, meta[atlas]["res"], mode)


if __name__ == "__main__":
    main()
