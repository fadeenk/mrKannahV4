"""Export the phase A office scene to a placeholder GLB for the /office-next runtime.

Run on a built copy of the scene, never on the shared office.blend:
  OFFICE_BLEND=<scratch>/phaseb.blend blender -b --factory-startup --python design/office/v2/build_office.py
  blender -b <scratch>/phaseb.blend --python design/office/v2/export_glb.py -- [out.glb]
The default output is static/models/office-next.glb.

Placeholder only: glTF cannot carry the world-space box-mapped Cycles materials, so every material
becomes a flat base colour (the average of its texture times its tint). UV-mapped printed art (frames,
cards, binders, calendar, badge, screen) keeps a downscaled image. Heavy props are decimated. No lights,
cameras, ground or window backdrops. The baked lightmap export replaces this later.

Zone targets: every pickable object sits under an empty named ZONE_<id> (ids match OfficeZoneId in
src/data/office.ts). The runtime finds the zone by walking up from the hit mesh to a ZONE_ ancestor.
See ZONES below for which objects each zone holds.
"""

import pathlib
import sys

import bpy

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[2]
DEFAULT_OUT = REPO / "static" / "models" / "office-next.glb"

# Name prefixes of top-level objects (or prop roots) that belong to each zone.
ZONES = {
    "apps": ("PROP_display", "Display_", "PROP_keyboard", "STANDIN_keyboard",
             "PROP_mouse", "STANDIN_mouse"),
    "showcase": ("Frame_", "PROP_clock", "Calendar"),
    "clients": ("Binder_", "CardStand", "EngCard_", "Pinboard", "PinCard_", "Pin_"),
    "contact": ("Lanyard_", "Badge", "PROP_clip", "STANDIN_clip"),
    "playground": ("PROP_ball", "STANDIN_ball", "Ball", "PROP_dj", "STANDIN_dj", "PROP_headphones",
                   "STANDIN_headphones", "HP_Stand", "PI_Easel", "PROP_pi", "STANDIN_pi", "Pi_", "PROP_dragonball",
                   "STANDIN_dragonball", "DragonBall_", "PROP_die", "STANDIN_die", "PROP_boardgame"),
}
DROP_COLLECTIONS = ("Cameras", "Ground", "RIG_Day", "RIG_Night")
TRI_BUDGET = 2500          # per mesh, before decimation kicks in
ART_MAX_PX = 512
SCREEN_MAX_PX = 1024


def out_path():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return pathlib.Path(argv[0]) if argv else DEFAULT_OUT


def drop_unexported():
    for name in DROP_COLLECTIONS:
        coll = bpy.data.collections.get(name)
        if coll:
            for o in list(coll.all_objects):
                bpy.data.objects.remove(o, do_unlink=True)
    for o in list(bpy.data.objects):
        if o.type in {"LIGHT", "CAMERA"}:
            bpy.data.objects.remove(o, do_unlink=True)


# ---------------------------------------------------------------- materials

def avg_colour(img):
    tmp = img.copy()
    tmp.scale(8, 8)
    px = list(tmp.pixels)
    bpy.data.images.remove(tmp)
    n = len(px) // 4
    rgb = [sum(px[i::4][:n]) / n for i in range(3)]
    # image pixels are sRGB-encoded for colour images; Principled wants linear
    if img.colorspace_settings.name.lower().startswith("srgb"):
        rgb = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return rgb


def upstream(node, seen=None):
    seen = seen if seen is not None else set()
    for sock in node.inputs:
        for lk in sock.links:
            n = lk.from_node
            if n.name not in seen:
                seen.add(n.name)
                yield n
                yield from upstream(n, seen)


def flat_colour(bsdf):
    sock = bsdf.inputs["Base Color"]
    if not sock.links:
        return list(sock.default_value[:3])
    src = sock.links[0].from_node
    nodes = [src] + list(upstream(src))
    rgb = [1.0, 1.0, 1.0]
    found = False
    for n in nodes:
        if n.type == "TEX_IMAGE" and n.image and not found:
            rgb = avg_colour(n.image)
            found = True
    for n in nodes:
        if n.type == "MIX" and n.blend_type == "MULTIPLY":
            a, b = n.inputs["A"], n.inputs["B"]
            for s in (a, b):
                if not s.links:
                    rgb = [c * v for c, v in zip(rgb, s.default_value[:3])]
        elif n.type == "HUE_SAT":
            rgb = [c * n.inputs["Value"].default_value for c in rgb]
        elif n.type == "RGB":
            rgb = list(n.outputs[0].default_value[:3])
    return [min(1.0, max(0.0, c)) for c in rgb]


def printed_image(bsdf):
    """The image if Base Color or Emission comes straight from a UV-mapped image texture."""
    for name in ("Base Color", "Emission Color"):
        sock = bsdf.inputs[name]
        if sock.links and sock.links[0].from_node.type == "TEX_IMAGE":
            n = sock.links[0].from_node
            # only the scene's own printed art (files under textures/); premade props' packed
            # textures can fail to re-encode and leave a texture with no image in the GLB
            if not n.inputs["Vector"].links and n.image and n.image.filepath and not n.image.packed_file:
                return n.image, name
    return None, None


_WEB_IMAGES = {}


def downscaled(img, max_px):
    if img.name in _WEB_IMAGES:
        return _WEB_IMAGES[img.name]
    w, h = img.size
    if max(w, h) <= max_px:
        out = img.copy()
    else:
        s = max_px / max(w, h)
        out = img.copy()
        out.scale(max(1, round(w * s)), max(1, round(h * s)))
    out.name = f"{img.name}_web"
    out.pack()
    _WEB_IMAGES[img.name] = out
    return out


def simplify_material(mat, cache):
    if mat.name in cache:
        return cache[mat.name]
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat.use_nodes else None
    new = bpy.data.materials.new(f"{mat.name}")
    mat.name = f"{mat.name}__src"
    new.name = mat.name[:-5]
    new.use_nodes = True
    nb = new.node_tree.nodes["Principled BSDF"]
    if bsdf is None:
        nb.inputs["Base Color"].default_value = (0.6, 0.6, 0.6, 1)
        cache[mat.name[:-5]] = new
        return new
    nb.inputs["Roughness"].default_value = min(1.0, max(0.0, bsdf.inputs["Roughness"].default_value))
    nb.inputs["Metallic"].default_value = bsdf.inputs["Metallic"].default_value
    img, slot = printed_image(bsdf)
    if img is not None:
        tex = new.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = downscaled(img, SCREEN_MAX_PX if "Screen" in new.name else ART_MAX_PX)
        tex.extension = "EXTEND"
        if slot == "Emission Color":
            # screens: dark base, emissive image
            nb.inputs["Base Color"].default_value = (0.01, 0.01, 0.012, 1)
            new.node_tree.links.new(tex.outputs["Color"], nb.inputs["Emission Color"])
            nb.inputs["Emission Strength"].default_value = 1.0
        else:
            new.node_tree.links.new(tex.outputs["Color"], nb.inputs["Base Color"])
    else:
        nb.inputs["Base Color"].default_value = (*flat_colour(bsdf), 1)
    if bsdf.inputs["Transmission Weight"].default_value > 0.5:
        nb.inputs["Alpha"].default_value = 0.18
        nb.inputs["Roughness"].default_value = 0.05
        try:
            new.surface_render_method = "BLENDED"
        except AttributeError:
            new.blend_method = "BLEND"
    cache[new.name] = new
    return new


def simplify_materials():
    cache = {}
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        for slot in o.material_slots:
            if slot.material and not slot.material.name.endswith("__src"):
                slot.material = simplify_material(slot.material, cache)
            elif slot.material:
                slot.material = cache.get(slot.material.name[:-5], slot.material)


# ---------------------------------------------------------------- geometry

def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def decimate():
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        t = tri_count(o)
        if t > TRI_BUDGET:
            m = o.modifiers.new("WebDecimate", "DECIMATE")
            m.decimate_type = "COLLAPSE"
            m.ratio = max(0.02, TRI_BUDGET / t)
            m.use_collapse_triangulate = True


def group_zones():
    for zone, prefixes in ZONES.items():
        root = bpy.data.objects.new(f"ZONE_{zone}", None)
        bpy.context.scene.collection.objects.link(root)
        for o in list(bpy.data.objects):
            if o.parent is None and o is not root and o.name.startswith(prefixes):
                mw = o.matrix_world.copy()
                o.parent = root
                o.matrix_world = mw
        print("zone", zone, [c.name for c in root.children])


def export(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_extras=False,
        export_image_format="WEBP",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print("exported", path, path.stat().st_size, "bytes")


def main():
    drop_unexported()
    simplify_materials()
    decimate()
    group_zones()
    export(out_path())


if __name__ == "__main__":
    main()
