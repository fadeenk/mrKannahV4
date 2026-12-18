"""Render the static meshes the way the runtime shades them: albedo x decoded lightmap (+ glow), no lights.

  blender -b <work>/prepared.blend --python design/office/v2/bake/preview_lightmaps.py -- [--mode day|night]
      [--cam CAM_Overview] [--out <png>]
Reads the encoded lightmap PNGs from <work>/png (the bytes the KTX2 files hold) and lmMax from bake_meta.json.
A check for UV1 layout, seams and light leaks; movers and transparent surfaces are hidden.
"""

import argparse
import pathlib
import sys

import bpy

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

MINT = (0.0185, 0.539, 0.352)
MONITOR_SPILL = (0.75, 0.95, 0.9)
EXPOSURE = {"day": 0.45, "night": 0.55}


def lm_node(nt, atlas, kind, scale, power=2.0):
    img = bpy.data.images.load(str(C.PNG / f"{atlas}_{kind}.png"), check_existing=True)
    img.colorspace_settings.name = "Non-Color"
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = C.LM_UV
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
    sq = nt.nodes.new("ShaderNodeVectorMath")
    sq.operation = "POWER"
    nt.links.new(tex.outputs["Color"], sq.inputs[0])
    sq.inputs[1].default_value = (power, power, power)
    sc = nt.nodes.new("ShaderNodeVectorMath")
    sc.operation = "SCALE"
    sc.inputs["Scale"].default_value = scale
    nt.links.new(sq.outputs["Vector"], sc.inputs[0])
    return sc.outputs["Vector"]


def shade(o, mode, lm_max):
    src = o.data.materials[0]
    m = src.copy()
    o.data.materials[0] = m
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    lm = lm_node(nt, o["lm"], mode, lm_max)
    if mode == "night":
        glow = lm_node(nt, o["lm"], "glow", lm_max * C.GLOW_LM_SCALE, C.GLOW_LM_POWER)
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(glow, sep.inputs[0])
        acc = lm
        for ch, tint in (("X", MINT), ("Y", MINT), ("Z", MONITOR_SPILL)):
            t = nt.nodes.new("ShaderNodeVectorMath")
            t.operation = "SCALE"
            t.inputs[0].default_value = tint
            nt.links.new(sep.outputs[ch], t.inputs["Scale"])
            add = nt.nodes.new("ShaderNodeVectorMath")
            add.operation = "ADD"
            nt.links.new(acc, add.inputs[0])
            nt.links.new(t.outputs["Vector"], add.inputs[1])
            acc = add.outputs["Vector"]
        lm = acc
    mul = nt.nodes.new("ShaderNodeVectorMath")
    mul.operation = "MULTIPLY"
    base = b.inputs["Base Color"]
    if base.links:
        nt.links.new(base.links[0].from_socket, mul.inputs[0])
    else:
        mul.inputs[0].default_value = base.default_value[:3]
    nt.links.new(lm, mul.inputs[1])
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(mul.outputs["Vector"], em.inputs["Color"])
    if b.inputs["Emission Strength"].default_value > 0 and src.name == "WallCore":
        add = nt.nodes.new("ShaderNodeAddShader")
        e2 = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(b.inputs["Emission Color"].links[0].from_socket, e2.inputs["Color"])
        e2.inputs["Strength"].default_value = b.inputs["Emission Strength"].default_value
        nt.links.new(em.outputs[0], add.inputs[0])
        nt.links.new(e2.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs["Surface"])
    else:
        nt.links.new(em.outputs[0], out.inputs["Surface"])


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", default="day")
    ap.add_argument("--cam", default="CAM_Overview")
    ap.add_argument("--out", default="")
    a = ap.parse_args(argv)
    meta = C.load_meta()
    lm_max = meta["lmMax"]
    sc = bpy.context.scene
    for o in bpy.data.objects:
        if o.type == "LIGHT" or o.name.startswith(("DYN_", "Outside_", "Ground")) or o.get("ghost"):
            o.hide_render = True
        elif o.type == "MESH" and o.name.startswith("S_"):
            shade(o, a.mode, lm_max)
    w = bpy.data.worlds.new("Black")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0
    sc.world = w
    sc.camera = bpy.data.objects[a.cam]
    sc.cycles.samples = 16
    sc.cycles.max_bounces = 0
    sc.view_settings.exposure = EXPOSURE[a.mode]
    sc.render.film_transparent = True
    sc.render.resolution_percentage = 100
    out = pathlib.Path(a.out) if a.out else C.WORK / f"lm_preview_{a.cam}_{a.mode}.png"
    sc.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    print("preview", out)


if __name__ == "__main__":
    main()
