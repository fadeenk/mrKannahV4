"""Render every concept-matched camera in Day and Night mode from office.blend.

  blender -b design/office/v2/office.blend --python design/office/v2/render_lookdev.py -- \
      [--cams CAM_Overview,CAM_Apps] [--modes day,night] [--samples 256] [--scale 100]
Writes design/office/v2/review/renders/<camera>_<mode>.png (transparent background).
"""

import argparse
import os
import pathlib
import sys

import bpy

HERE = pathlib.Path(__file__).resolve().parent
# OFFICE_RENDERS lets parallel work render to its own folder.
OUT = pathlib.Path(os.environ.get("OFFICE_RENDERS", HERE / "review" / "renders"))
MODES = {
    "day": {"world": "World_Day", "rig": "RIG_Day", "led": 0.0, "inlay": 0.0, "db_emit": 0.0,
            "screen": "screen_day.png", "screen_emit": 1.1, "exposure": 0.45},
    "night": {"world": "World_Night", "rig": "RIG_Night", "led": 6.0, "inlay": 1.6, "db_emit": 0.45,
              "screen": "screen_night.png", "screen_emit": 1.4, "exposure": 0.55},
}


def set_mode(sc, name):
    m = MODES[name]
    sc.world = bpy.data.worlds[m["world"]]
    for rig in ("RIG_Day", "RIG_Night"):
        bpy.data.collections[rig].hide_render = rig != m["rig"]
    led = bpy.data.materials["LEDDiffuser"].node_tree.nodes["Principled BSDF"]
    led.inputs["Emission Strength"].default_value = m["led"]
    inlay = bpy.data.materials.get("DeskInlay")
    if inlay:
        inlay.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = m["inlay"]
    db = bpy.data.materials.get("DragonBallAmber")
    if db:
        db_b = db.node_tree.nodes["Principled BSDF"]
        db_b.inputs["Emission Color"].default_value = (1.0, 0.34, 0.025, 1.0)
        db_b.inputs["Emission Strength"].default_value = m["db_emit"]
    scr = bpy.data.materials.get("ScreenDay")
    if scr:
        tex = next(n for n in scr.node_tree.nodes if n.type == "TEX_IMAGE")
        tex.image = bpy.data.images.load(str(HERE / "textures" / m["screen"]), check_existing=True)
        scr.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = m["screen_emit"]
    sc.view_settings.exposure = m["exposure"]


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--cams", default="")
    ap.add_argument("--modes", default="day,night")
    ap.add_argument("--samples", type=int, default=256)
    ap.add_argument("--scale", type=int, default=100)
    a = ap.parse_args(argv)
    sc = bpy.context.scene
    sc.cycles.samples = a.samples
    sc.render.resolution_percentage = a.scale
    cams = [o for o in bpy.data.objects if o.type == "CAMERA" and "concept" in o]
    if a.cams:
        cams = [c for c in cams if c.name in a.cams.split(",")]
    OUT.mkdir(parents=True, exist_ok=True)
    for mode in a.modes.split(","):
        set_mode(sc, mode)
        for cam in cams:
            sc.camera = cam
            ortho = cam.data.type == "ORTHO"
            for o in bpy.data.objects:
                if o.name.startswith("Outside_"):
                    o.hide_render = o.name.endswith("_Zone") == ortho
            sc.render.filepath = str(OUT / f"{cam.name}_{mode}.png")
            bpy.ops.render.render(write_still=True)
            print("rendered", sc.render.filepath)


if __name__ == "__main__":
    main()
