"""Export the prepared office scene to static/models/office/office.glb (see RUNTIME_CONTRACT.md).

Run after bake/prepare.py and bake/encode.py (encode writes lmMax):
  blender -b <work>/prepared.blend --python design/office/v2/export_glb.py -- [--raw-only]
Then gltf-transform (npx, pinned in bake/common.py) turns the textures into KTX2 and the geometry into meshopt.

- Static meshes S_<group>_<material> keep UV0 (zeroed when the material has no texture) and the lightmap UV
  (TEXCOORD_1), with the extra lm.
- Movers DYN_* keep their PBR factors and carry dynamic: true.
- Every material becomes glTF-friendly: one base colour texture or factor, emission, alpha.
  Tiled Poly Haven surfaces are re-read from assets/ and their Hue/Saturation node is baked into the pixels.
  Printed art is re-read from textures/ on every run, so new art lands on the next export.
- Image names pick the KTX2 codec: art_* -> UASTC (text-heavy art), tile_* and tex_* -> ETC1S.
"""

import os
import pathlib
import subprocess
import sys

import bpy
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "bake"))
import common as C  # noqa: E402

ART_MAX_PX = 512
SCREEN_MAX_PX = 1024
# Other image-mapped materials (premade prop textures): small on screen, except the deck top and box art.
TEX_MAX_PX = 256
# Materials that share an image share one cap: the first one converted sets it.
# A (width, height) cap: the Playground camera sees the DJ deck's print foreshortened, so its depth needs half the pixels.
TEX_PX = {"Main": (1024, 512), "Main001": (1024, 512), "Metal01001": 128, "Metal01002": 128,
          "Plastic03": 128, "Plastic03001": 128, "Plastic03002": 128, "ddjsb3front": 512, "Keys001": (512, 256),
          "BetrayalLid": 512, "BetrayalSide": 128,
          "Material0": 512, "TsuroBox": 512, "ExitCabinBox": 256, "ExitPharaohBox": 256, "ExitAdventBox": 256}
# Tiled albedo size: the floor fills close-ups; plaster is faint noise; linen weaves and concrete are small grain.
TILE_PX = {"OakPlanks": 1024, "Plaster": 256, "Slab": 256, "WallCore": 256, "WallSkin": 256,
           "Oak": 256, "Felt": 256, "DeskMat": 256, "RugCharcoal": 256}
TILE_DEFAULT_PX = 512
# Printed art with text (UASTC). Other image-mapped materials (prop textures, box art) use ETC1S.
TEXT_ART = ("Art_", "Pin_", "Eng_", "BinderCover_", "BinderSpine_", "CalendarPage", "BadgeFront", "ScreenDay",
            "ClockFace", "Strap")
# Text-art cap: the strap label is a long strip (128 x 2048) that fills the Contact close-up.
# Pinned quote cards and the baked overview binder covers/spine are small on screen; the Clients
# close-up draws live text, photos and the full-resolution runtime binder covers/spines.
ART_PX = {
    "Strap": 2048,
    "CalendarPage": 256,
    "Pinluke": 128, "Pinanthony": 128, "Pincathy": 128,
    "Engassessment": 128, "Engfixed": 128, "Engembedded": 128, "Engtab": 128,
    "BinderCoveragi": 128, "BinderCoverportico": 128,
    "BinderSpineagi": 256, "BinderSpineportico": 256,
}
# Full metals are lit by the runtime's environment map, which is brighter than the room at the DJ deck:
# these factors bring the gold platters near their Cycles colour by day. PLATTER_NIGHT_LIGHT in baked-model.tsx does it at night.
# The keys take the colour of the keyboard's aluminium plate under their print.
METAL_TINT = {"Main.001": (0.26, 0.20, 0.13), "Keys.001": (0.80, 0.81, 0.83)}
# Materials that go out as metal although Blender renders them as plastic, with their roughness. A key's side is narrower
# than a lightmap texel, so baked light would draw dark lines around every key.
AS_METAL = {"Keys.001": 0.75}
# The DJ deck's pad lenses keep their glow; every other static see-through material becomes clear glass.
# In Cycles a lens's top and sides add up; the runtime blends one layer, so it gets a higher opacity.
GLOW_LENSES = ("Red_Light", "Green_Light")
LENS_ALPHA = 0.6
EMITTERS = {"LEDDiffuser": "led", "MonitorBacklight": "monitor", "DeskInlay": "inlay"}
KEEP_PROPS = ("lm", "dynamic", "screen", "emitter", "clockHand", "calendar", "aspect", "hit", "size",
              "strapAnchor", "hl", "spin", "pivot")


# ---------------------------------------------------------------- colour helpers

def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def hsv_node(rgb, hue, sat, val):
    """Blender's Hue/Saturation/Value node on linear RGB (h shifted by hue-0.5, s and v scaled)."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    nz = d > 1e-8
    rc = np.where(nz, (mx - r) / np.where(nz, d, 1), 0)
    gc = np.where(nz, (mx - g) / np.where(nz, d, 1), 0)
    bc = np.where(nz, (mx - b) / np.where(nz, d, 1), 0)
    h = np.where(r == mx, bc - gc, np.where(g == mx, 2.0 + rc - bc, 4.0 + gc - rc))
    h = np.where(nz, (h / 6.0) % 1.0, 0)
    s = np.where(mx > 0, d / np.where(mx > 0, mx, 1), 0)
    v = mx
    h = (h + hue - 0.5) % 1.0
    s = np.clip(s * sat, 0, 1)
    v = v * val
    i = np.floor(h * 6).astype(int) % 6
    f = h * 6 - np.floor(h * 6)
    p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
    out = np.stack([np.choose(i, [v, q, p, p, t, v]), np.choose(i, [t, v, v, q, p, p]),
                    np.choose(i, [p, p, t, v, v, q])], -1)
    return out


# ---------------------------------------------------------------- images

_IMAGES = {}


def pot(n, cap):
    p = 1
    while p * 2 <= min(n, cap):
        p *= 2
    return max(4, p)


def resized_pixels(img, max_px):
    w, h = img.size
    cap_w, cap_h = max_px if isinstance(max_px, tuple) else (max_px, max_px)
    tw, th = (pot(w, cap_w), pot(h, cap_h)) if max(w, h) > 0 else (4, 4)
    tmp = img.copy()
    tmp.scale(tw, th)
    px = np.array(tmp.pixels[:], np.float32).reshape(th, tw, 4)
    bpy.data.images.remove(tmp)
    return px


def new_image(name, px, alpha):
    th, tw = px.shape[:2]
    out = bpy.data.images.new(name, tw, th, alpha=alpha)
    out.pixels.foreach_set(px.ravel())
    out.pack()
    return out


def reload(img):
    """Re-read file-backed images from disk so the export always uses the current textures/."""
    if img.filepath and not img.packed_file:
        img.reload()
    return img


def art_image(img, mat_name):
    key = ("art", img.name)
    if key not in _IMAGES:
        reload(img)
        text = mat_name.startswith(TEXT_ART)
        if mat_name.startswith("ScreenDay"):
            cap = SCREEN_MAX_PX
        elif text:
            cap = ART_PX.get(C.safe(mat_name), ART_MAX_PX)
        else:
            cap = TEX_PX.get(C.safe(mat_name), TEX_MAX_PX)
        px = resized_pixels(img, cap)
        # DYN_calendar_page carries v-up UV0: pre-flip its baked map so flipY = false still reads upright.
        if mat_name.startswith("CalendarPage"):
            px = np.ascontiguousarray(px[::-1])
        alpha = bool((px[..., 3] < 0.999).any())
        prefix = "art_" if text else "tex_"
        _IMAGES[key] = new_image(prefix + C.safe(mat_name if text else img.name), px, alpha)
    return _IMAGES[key]


def tile_image(img, hsv, mat_name):
    key = ("tile", mat_name)
    if key not in _IMAGES:
        reload(img)
        px = resized_pixels(img, TILE_PX.get(mat_name, TILE_DEFAULT_PX))
        rgb = to_linear(px[..., :3])
        if hsv:
            rgb = hsv_node(rgb, *hsv)
        px[..., :3] = to_srgb(rgb)
        px[..., 3] = 1.0
        _IMAGES[key] = new_image("tile_" + C.safe(mat_name), px, False)
    return _IMAGES[key]


# ---------------------------------------------------------------- materials

def upstream(sock):
    out, todo, seen = [], [sock], set()
    while todo:
        s = todo.pop()
        for lk in s.links:
            n = lk.from_node
            if n.name in seen:
                continue
            seen.add(n.name)
            out.append(n)
            todo += list(n.inputs)
    return out


def analyse(sock):
    """(image node, factor rgb, hsv tuple or None, tiled?) for a Base Color-like socket."""
    if not sock.links:
        return None, list(sock.default_value[:3]), None, False
    nodes = upstream(sock)
    tex = next((n for n in nodes if n.type == "TEX_IMAGE" and n.image), None)
    factor = [1.0, 1.0, 1.0]
    hsv = None
    for n in nodes:
        if n.type == "MIX" and n.data_type == "RGBA" and n.blend_type == "MULTIPLY":
            for s in (n.inputs["A"], n.inputs["B"]):
                if not s.links:
                    factor = [f * v for f, v in zip(factor, s.default_value[:3])]
        elif n.type == "HUE_SAT":
            hsv = (n.inputs["Hue"].default_value, n.inputs["Saturation"].default_value, n.inputs["Value"].default_value)
        elif n.type == "RGB":
            factor = list(n.outputs[0].default_value[:3])
    tiled = bool(tex and tex.inputs["Vector"].links)
    if tex is None and hsv is None and factor == [1.0, 1.0, 1.0]:
        factor = [0.6, 0.6, 0.6]
    return tex, factor, hsv, tiled


def glass(nb, new, alpha=0.12):
    nb.inputs["Base Color"].default_value = (0.96, 0.98, 0.99, 1)
    nb.inputs["Roughness"].default_value = 0.05
    nb.inputs["Alpha"].default_value = alpha
    new.surface_render_method = "BLENDED"


def tex_node(new, img, extension):
    n = new.node_tree.nodes.new("ShaderNodeTexImage")
    n.image = img
    n.extension = extension
    return n


def convert(src, mover, cache):
    key = (src.name, mover)
    if key in cache:
        return cache[key]
    new = bpy.data.materials.new(src.name + "__gl")
    nt = new.node_tree
    nb = nt.nodes["Principled BSDF"]
    cache[key] = new
    b = next((n for n in src.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if src.node_tree else None
    if b is None:
        glass(nb, new)
        return new
    for name in ("Roughness", "Metallic"):
        s = b.inputs[name]
        nb.inputs[name].default_value = 0.5 if (s.links and name == "Roughness") else (0.0 if s.links else s.default_value)
    if src.name in AS_METAL:
        nb.inputs["Metallic"].default_value = 1.0
        nb.inputs["Roughness"].default_value = AS_METAL[src.name]
    if b.inputs["Transmission Weight"].default_value > 0.5:
        if mover:
            nb.inputs["Base Color"].default_value = b.inputs["Base Color"].default_value
            nb.inputs["Transmission Weight"].default_value = 1.0
            nb.inputs["IOR"].default_value = b.inputs["IOR"].default_value
            nb.inputs["Roughness"].default_value = b.inputs["Roughness"].default_value
        elif src.name in GLOW_LENSES:
            for name in ("Base Color", "Roughness", "Emission Color", "Emission Strength"):
                nb.inputs[name].default_value = b.inputs[name].default_value
            nb.inputs["Alpha"].default_value = LENS_ALPHA
            new.surface_render_method = "BLENDED"
        else:
            glass(nb, new, 0.25)
        return new
    tex, factor, hsv, tiled = analyse(b.inputs["Base Color"])
    factor = [f * t for f, t in zip(factor, METAL_TINT.get(src.name, (1.0, 1.0, 1.0)))]
    base_img = None
    if tex is not None:
        base_img = tile_image(tex.image, hsv, src.name) if tiled else art_image(tex.image, src.name)
        n = tex_node(new, base_img, "REPEAT" if tiled else "EXTEND")
        if factor != [1.0, 1.0, 1.0]:
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            nt.links.new(n.outputs["Color"], mix.inputs["A"])
            mix.inputs["B"].default_value = (*factor, 1)
            nt.links.new(mix.outputs["Result"], nb.inputs["Base Color"])
        else:
            nt.links.new(n.outputs["Color"], nb.inputs["Base Color"])
        if base_img.name.startswith(("art_", "tex_")) and (np.array(base_img.pixels[3::4]) < 0.5).any():
            nt.links.new(n.outputs["Alpha"], nb.inputs["Alpha"])
            new.surface_render_method = "DITHERED"
    else:
        nb.inputs["Base Color"].default_value = (*[min(1.0, max(0.0, c)) for c in factor], 1)
    alpha = b.inputs["Alpha"]
    if not alpha.links and alpha.default_value < 0.999:
        nb.inputs["Alpha"].default_value = alpha.default_value
        new.surface_render_method = "BLENDED"
    # emission
    if src.name in EMITTERS:
        nb.inputs["Emission Color"].default_value = (1, 1, 1, 1)
        nb.inputs["Emission Strength"].default_value = 1.0
    elif b.inputs["Emission Strength"].default_value > 0:
        strength = min(1.0, b.inputs["Emission Strength"].default_value)
        etex, efac, ehsv, etiled = analyse(b.inputs["Emission Color"])
        if etex is not None:
            img = tile_image(etex.image, ehsv, src.name) if etiled else art_image(etex.image, src.name)
            en = tex_node(new, img, "REPEAT" if etiled else "EXTEND")
            nt.links.new(en.outputs["Color"], nb.inputs["Emission Color"])
            # the screen's emission is its whole look: the runtime scales it by uMonitor
            nb.inputs["Emission Strength"].default_value = 1.0 if src.name.startswith("ScreenDay") else strength
        else:
            nb.inputs["Emission Color"].default_value = (*efac, 1)
            nb.inputs["Emission Strength"].default_value = strength
    return new


def convert_materials(objs):
    cache = {}
    for o in objs:
        mover = o.name.startswith("DYN_")
        for slot in o.material_slots:
            if slot.material:
                slot.material = convert(slot.material, mover, cache)
    for (name, mover), m in cache.items():
        m.name = name + ("_dyn" if mover and (name, False) in cache else "")


def flatten_unused_uvs(objs):
    """Zero UV0 on static meshes without a texture: nothing samples it, and meshopt then packs it to almost nothing.

    The layer itself stays, because glTF needs TEXCOORD_0 before the lightmap's TEXCOORD_1.
    """
    for o in objs:
        if o.name.startswith("S_") and not any(
                n.type == "TEX_IMAGE" for m in o.data.materials if m for n in m.node_tree.nodes):
            uv = o.data.uv_layers[C.UV0].uv
            uv.foreach_set("vector", np.zeros(len(uv) * 2, dtype=np.float32))


# ---------------------------------------------------------------- scene

def clean_scene():
    keep = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(("S_", "DYN_"))]
    hits = [o for o in bpy.data.objects if o.type == "EMPTY" and o.name.startswith("HIT_")]
    for o in list(bpy.data.objects):
        if o not in keep and o not in hits:
            bpy.data.objects.remove(o)
    for o in keep:
        o.hide_render = False
        o.hide_set(False)
        o.data.uv_layers[C.UV0].active_render = True
        if o.name.startswith("S_"):
            mat = o.data.materials[0].name if o.data.materials else ""
            for k, v in EMITTERS.items():
                if mat == k:
                    o["emitter"] = v
        for k in list(o.keys()):
            if k not in KEEP_PROPS:
                del o[k]
        for k in list(o.data.keys()):
            del o.data[k]
    for o in hits:
        o.hide_render = False
        o.hide_set(False)
        for k in list(o.keys()):
            if k not in ("hit", "size"):
                del o[k]
    return keep, hits


def hit_zone(name):
    if name.startswith(("HIT_showcase_", "HIT_clock")):
        return "showcase"
    if name in ("HIT_dj", "HIT_betrayal", "HIT_playground_shelf", "HIT_pi",
                "HIT_tsuro", "HIT_exit_cabin", "HIT_exit_pharaoh", "HIT_exit_advent"):
        return "playground"
    return None


def zone_empties(objs, hits):
    roots = {}
    for o in objs:
        if o.name.startswith("DYN_"):
            zone = C.MOVER_ZONE.get(o.name)
        else:
            zone = o.name.split("_")[1]
            zone = zone if zone in C.ZONES else None
        if zone is None:
            continue
        if zone not in roots:
            e = bpy.data.objects.new(f"ZONE_{zone}", None)
            bpy.context.scene.collection.objects.link(e)
            roots[zone] = e
        mw = o.matrix_world.copy()
        o.parent = roots[zone]
        o.matrix_world = mw
    for o in hits:
        zone = hit_zone(o.name)
        if zone is None or zone not in roots:
            continue
        mw = o.matrix_world.copy()
        o.parent = roots[zone]
        o.matrix_world = mw


def export(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_yup=True, export_apply=False,
        export_cameras=False, export_lights=False, export_animations=False, export_extras=True,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials="EXPORT",
        export_image_format="AUTO", export_draco_mesh_compression_enable=False,
    )
    print("exported", path, path.stat().st_size, "bytes")


def compress(raw, out):
    env = dict(os.environ)
    if C.KTX_BIN:
        env["PATH"] = C.KTX_BIN + ";" + env.get("PATH", "")
    tmp1, tmp2 = raw.with_name("office_uastc.glb"), raw.with_name("office_ktx.glb")
    steps = [
        f'uastc "{raw}" "{tmp1}" --pattern "art_*" --level 2 --rdo --rdo-lambda 2 --zstd 18',
        f'etc1s "{tmp1}" "{tmp2}" --pattern "{{tile_*,tex_*}}" --quality 200',
        f'meshopt "{tmp2}" "{out}" --quantize-texcoord 14 --quantize-normal 8',
    ]
    for s in steps:
        cmd = f"{C.GLTF_TRANSFORM} {s}"
        print(">", cmd)
        subprocess.run(cmd, shell=True, check=True, env=env)
    print("wrote", out, out.stat().st_size, "bytes")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    meta = C.load_meta()
    objs, hits = clean_scene()
    convert_materials(objs)
    flatten_unused_uvs(objs)
    zone_empties(objs, hits)
    sc = bpy.context.scene
    for k in list(sc.keys()):
        del sc[k]
    sc["lmMax"] = float(meta["lmMax"])
    sc["glowLmScale"] = float(meta.get("glowLmScale", C.GLOW_LM_SCALE))
    raw = C.WORK / "office_raw.glb"
    export(raw)
    if "--raw-only" not in argv:
        compress(raw, C.OUT / "office.glb")


if __name__ == "__main__":
    main()
