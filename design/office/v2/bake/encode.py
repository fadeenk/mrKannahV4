"""Denoise the baked EXRs and encode them as the runtime's lightmaps (RUNTIME_CONTRACT.md "Lightmap encoding").

  blender -b --factory-startup --python design/office/v2/bake/encode.py
Reads <work>/exr/<atlas>_<day|night|led|backlight|spill>.exr. Writes <work>/png/*.png and
static/models/office-next/lm/<atlas>_<day|night|glow>[_lo].ktx2, and lmMax and glowLmScale into
<work>/bake_meta.json.
"""

import pathlib
import shutil
import subprocess
import sys

import bpy
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

LM_PERCENTILE = 99.8   # lmMax: this percentile of the day bake's brightest channel; the sun patch's top clips


def denoise(path):
    """OIDN through the compositor (no scene render happens: the tree has no Render Layers node)."""
    img = bpy.data.images.load(str(path), check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    sc = bpy.context.scene
    ng = bpy.data.node_groups.get("LM_Denoise")
    if ng is None:
        ng = bpy.data.node_groups.new("LM_Denoise", "CompositorNodeTree")
        ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        src = ng.nodes.new("CompositorNodeImage")
        src.name = "src"
        den = ng.nodes.new("CompositorNodeDenoise")
        den.inputs["HDR"].default_value = True
        out = ng.nodes.new("NodeGroupOutput")
        ng.links.new(src.outputs["Image"], den.inputs["Image"])
        ng.links.new(den.outputs["Image"], out.inputs[0])
    ng.nodes["src"].image = img
    sc.compositing_node_group = ng
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "Standard"
    sc.display_settings.display_device = "sRGB"
    s = sc.render.image_settings
    s.file_format = "OPEN_EXR"
    s.color_depth = "32"
    s.color_management = "OVERRIDE"
    s.linear_colorspace_settings.name = "Linear Rec.709"
    tmp = C.EXR / "_denoised.exr"
    sc.render.filepath = str(tmp)
    bpy.ops.render.render(write_still=True)
    raw = np.array(img.pixels[:], np.float32).reshape(h, w, 4)
    out = bpy.data.images.load(str(tmp), check_existing=False)
    den = np.array(out.pixels[:], np.float32).reshape(h, w, 4)
    bpy.data.images.remove(out)
    bpy.data.images.remove(img)
    # keep the bake's coverage: texels the bake never wrote stay black
    den[..., :3] *= (raw[..., 3:4] > 0)
    den[..., 3] = raw[..., 3]
    return den


def half(a):
    h, w = a.shape[:2]
    return a.reshape(h // 2, 2, w // 2, 2, -1).mean(axis=(1, 3))


def write_png(rgb, path):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(path.stem, w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = rgb
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = str(path)
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def toktx(png, ktx2, rdo_l=1.0):
    exe = shutil.which("toktx", path=C.KTX_BIN or None) or "toktx"
    cmd = [exe, "--t2", "--encode", "uastc", "--uastc_quality", "2"]
    if rdo_l > 0:
        cmd += ["--uastc_rdo_l", str(rdo_l)]
    cmd += ["--zcmp", "19", "--assign_oetf", "linear", "--assign_primaries", "none", "--genmipmap", str(ktx2), str(png)]
    subprocess.run(cmd, check=True)


def encode(irr, lm_max, power=2.0):
    return np.clip(irr / lm_max, 0.0, 1.0) ** (1.0 / power)


def main():
    meta = C.load_meta()
    atlases = list(meta["atlases"])
    maps = {}
    for atlas in atlases:
        for mode in ("day", "night", "led", "backlight", "spill"):
            maps[atlas, mode] = denoise(C.EXR / f"{atlas}_{mode}.exr")
            print("denoised", atlas, mode)
    day = np.concatenate([maps[a, "day"][maps[a, "day"][..., 3] > 0][:, :3].max(axis=1) for a in atlases])
    lm_max = float(f"{np.percentile(day, LM_PERCENTILE):.4g}")
    glow_max = lm_max * C.GLOW_LM_SCALE
    print("lmMax", lm_max, "glowLmScale", C.GLOW_LM_SCALE, "glow max", glow_max)
    C.PNG.mkdir(parents=True, exist_ok=True)
    out_dir = C.OUT / "lm"
    out_dir.mkdir(parents=True, exist_ok=True)
    stats = {}
    for atlas in atlases:
        glow = np.zeros_like(maps[atlas, "day"][..., :3])
        glow[..., 0] = maps[atlas, "led"][..., :3].mean(axis=2)   # R: LED bar
        glow[..., 1] = maps[atlas, "backlight"][..., :3].mean(axis=2)  # G: monitor backlight
        glow[..., 2] = maps[atlas, "spill"][..., :3].mean(axis=2)  # B: monitor spill
        print(f"{atlas} glow peaks led {maps[atlas, 'led'][..., :3].max():.2f} "
              f"backlight {maps[atlas, 'backlight'][..., :3].max():.2f} "
              f"spill {maps[atlas, 'spill'][..., :3].max():.2f}")
        # Glow sits mostly in the bottom 2% of its wide range; a cube root keeps 8-bit steps there.
        for kind, irr, scale, power in (("day", maps[atlas, "day"][..., :3], lm_max, 2.0),
                                        ("night", maps[atlas, "night"][..., :3], lm_max, 2.0),
                                        ("glow", glow, glow_max, C.GLOW_LM_POWER)):
            for suffix, data in (("", irr), ("_lo", half(irr))):
                png = C.PNG / f"{atlas}_{kind}{suffix}.png"
                write_png(encode(data, scale, power), png)
                ktx2 = out_dir / f"{atlas}_{kind}{suffix}.ktx2"
                # Glow maps carry three independent channels cubed in the shader: light RDO keeps desktop smooth
                # while _lo maps use stronger RDO to stay inside the low-tier phone budget.
                if suffix:
                    rdo = (2.2 if atlas == "room" else 3.8) if kind == "glow" else 4.8
                else:
                    rdo = 0.5 if kind == "glow" else 1.0
                toktx(png, ktx2, rdo_l=rdo)
                stats[ktx2.name] = ktx2.stat().st_size
                print("wrote", ktx2, ktx2.stat().st_size)
    C.save_meta({"lmMax": lm_max, "glowLmScale": C.GLOW_LM_SCALE, "lightmap_bytes": stats})


if __name__ == "__main__":
    main()
