"""Render the loading and fallback posters: CAM_Overview, Day and Night, 1600 px wide, on the page colour.

  blender -b <built>.blend --python design/office/v2/bake/posters.py -- [--samples 256]
Run on the built scene (not prepared.blend). Writes static/models/office-next/poster-<day|night>.webp.
"""

import argparse
import pathlib
import sys

import bpy
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import common as C  # noqa: E402
import render_lookdev  # noqa: E402

# Centre colours of the /office-next stage gradients (OfficeNextScene/styles.module.css).
PAGE = {"day": "#f6f5f0", "night": "#181e27"}
WIDTH, HEIGHT = 1600, 900


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", type=int, default=256)
    a = ap.parse_args(argv)
    sc = bpy.context.scene
    sc.camera = bpy.data.objects["CAM_Overview"]
    sc.cycles.samples = a.samples
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = WIDTH, HEIGHT, 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    for o in bpy.data.objects:
        if o.name.startswith("Outside_"):
            o.hide_render = o.name.endswith("_Zone")
    C.OUT.mkdir(parents=True, exist_ok=True)
    for mode in ("day", "night"):
        render_lookdev.set_mode(sc, mode)
        tmp = C.WORK / f"poster_{mode}.png"
        sc.render.filepath = str(tmp)
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(str(tmp), check_existing=False)
        px = np.array(img.pixels[:], np.float32).reshape(HEIGHT, WIDTH, 4)
        bpy.data.images.remove(img)
        # straight-alpha PNG over the page colour, in display space like the browser composites
        alpha = px[..., 3:4]
        px[..., :3] = px[..., :3] * alpha + hex_rgb(PAGE[mode]) * (1 - alpha)
        px[..., 3] = 1.0
        out = bpy.data.images.new(f"poster_{mode}", WIDTH, HEIGHT, alpha=False)
        out.pixels.foreach_set(px.ravel())
        path = C.OUT / f"poster-{mode}.webp"
        out.file_format = "WEBP"
        out.save(filepath=str(path), quality=82)
        print("poster", path, path.stat().st_size)


if __name__ == "__main__":
    main()
