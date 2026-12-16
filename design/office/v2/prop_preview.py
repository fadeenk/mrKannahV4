"""Turnaround check for the premade props: front (+X) and top views, one PNG pair per prop.

  blender -b --factory-startup --python design/office/v2/prop_preview.py [-- prop ...]
Writes design/office/v2/review/props/<prop>_front.png and _top.png (workbench, material colours).
"""

import math
import pathlib
import sys

import bpy
from mathutils import Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import props  # noqa: E402

OUT = HERE / "review" / "props"


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    names = argv or list(props.PREMADE)
    OUT.mkdir(parents=True, exist_ok=True)
    for prop in names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        sc.render.engine = "BLENDER_WORKBENCH"
        sc.display.shading.color_type = "TEXTURE"
        sc.display.shading.light = "STUDIO"
        sc.render.resolution_x = sc.render.resolution_y = 400
        coll = sc.collection
        root = props.import_fit(props.find(prop), prop, coll, Vector((0, 0, 0)), 0)
        bpy.context.view_layer.update()
        size = props.PREMADE[prop]["size"]
        for view, loc, rot in [("front", (3, 0, size * 0.5), (math.pi / 2, 0, math.pi / 2)),
                               ("top", (0, 0, 3), (0, 0, 0))]:
            cd = bpy.data.cameras.new(view)
            cd.type = "ORTHO"
            cd.ortho_scale = size * 1.9
            cam = bpy.data.objects.new(view, cd)
            coll.objects.link(cam)
            cam.location = loc
            cam.rotation_euler = rot
            sc.camera = cam
            sc.render.filepath = str(OUT / f"{prop}_{view}.png")
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
