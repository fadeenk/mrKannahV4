"""The charts of the light maps: an even scale for all of them, and no two on the same texels.

  blender -b design/office/next/work/prepared.blend --python-exit-code 1 --python design/office/next/charts.py

checks the prepared room. world.py calls both functions while it prepares one.
"""

import contextlib

import bpy
import numpy as np

LM_UV = "Lightmap"


@contextlib.contextmanager
def even_scale():
    """Blender lays a chart out with the side ratio of the picture that is active in its material.

    In one map for many materials such a chart comes out stretched, and the packer sets it on top of others. An empty
    picture node counts as square.
    """
    added = []
    for m in bpy.data.materials:
        if m.node_tree:
            nodes = m.node_tree.nodes
            added.append((nodes, nodes.active, nodes.new("ShaderNodeTexImage")))
            nodes.active = added[-1][2]
    try:
        yield
    finally:
        for nodes, before, empty in added:
            nodes.remove(empty)
            nodes.active = before


def overlapping(objs):
    """Object -> indices of its faces that lie on another face in the light map."""
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers[LM_UV]
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_overlap()
    bpy.ops.object.mode_set(mode="OBJECT")
    return {o: found for o in objs if (found := [p.index for p in o.data.polygons if p.select])}


def texels(uv, res):
    """The texels whose centre lies in a face, as numbers y * res + x."""
    found = []
    for k in range(1, len(uv) - 1):
        a, b, c = uv[0] * res, uv[k] * res, uv[k + 1] * res
        ab, ac = b - a, c - a
        det = ab[0] * ac[1] - ac[0] * ab[1]
        if abs(det) < 1e-9:
            continue
        lo = np.floor(np.min((a, b, c), axis=0)).astype(int)
        hi = np.ceil(np.max((a, b, c), axis=0)).astype(int)
        x, y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
        px, py = x + 0.5 - a[0], y + 0.5 - a[1]
        s, t = (px * ac[1] - ac[0] * py) / det, (ab[0] * py - px * ab[1]) / det
        inside = (s >= 0) & (t >= 0) & (s + t <= 1)
        found.append(y[inside] * res + x[inside])
    return np.concatenate(found) if found else np.zeros(0, int)


def shared(objs, res):
    """The number of texels that two charts share, and the names of the objects they belong to. A chart may fold onto
    itself: that costs a little light in a crease and marks no other face."""
    from bpy_extras.mesh_utils import mesh_linked_uv_islands
    owned = []
    for o, faces in overlapping(objs).items():
        me, wanted = o.data, set(faces)
        uv = np.zeros(len(me.loops) * 2)
        me.uv_layers[LM_UV].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        for island in mesh_linked_uv_islands(me):
            mine = [texels(uv[me.polygons[f].loop_start:][:me.polygons[f].loop_total], res) for f in island if f in wanted]
            if mine:
                owned.append((o.name, np.unique(np.concatenate(mine))))
    if not owned:
        return 0, []
    cells, times = np.unique(np.concatenate([c for _, c in owned]), return_counts=True)
    twice = cells[times > 1]
    return len(twice), sorted({name for name, c in owned if np.isin(c, twice).any()})


def check(atlases):
    """Atlas -> {"res", "objects"}: raises when a light map has two charts on the same texels."""
    faults = []
    for name, atlas in atlases.items():
        count, names = shared([bpy.data.objects[n] for n in atlas["objects"]], atlas["res"])
        print(f"charts {name}: {count} shared texels")
        if count:
            faults.append(f"{name}: {count} texels, {', '.join(names)}")
    if faults:
        raise SystemExit("Two charts lie on the same texels of a light map. " + "; ".join(faults))


if __name__ == "__main__":
    import json
    import pathlib
    meta = json.loads(pathlib.Path(bpy.data.filepath).with_name("bake_meta.json").read_text(encoding="utf-8"))
    check(meta["atlases"])
