import importlib
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
V2 = HERE.parent / "v2"
os.environ.setdefault("OFFICE_BAKE_WORK", str(HERE / "work"))
sys.path[:0] = [str(HERE), str(V2), str(V2 / "bake")]

import bpy  # noqa: E402


def load(name, B):
    part = importlib.import_module(f"parts.{name}")
    coll = B.collection(f"Part_{name}")
    part.build(B, coll)
    bpy.context.view_layer.update()
    return part, coll


def bound_helpers():
    import build_office as B
    import lighting
    import materials
    import window
    for mod in (materials, window, lighting):
        mod.bind(B)
    return B


def movable(sources, name, P):
    from mathutils import Matrix, Vector
    ob = P.join([P.applied_copy(o, f"{name}_part") for o in sources], name)
    pts = [v.co for v in ob.data.vertices]
    lo, hi = (Vector([f(p[i] for p in pts) for i in range(3)]) for f in (min, max))
    ob.data.transform(Matrix.Translation(-(lo + hi) / 2))
    ob.location = (lo + hi) / 2
    ob["dynamic"] = True
    return ob


def preview(name):
    import export_glb as X
    import prepare as P
    B = bound_helpers()
    part, coll = load(name, B)
    X.ART_MAX_PX = 1024
    objects = [o for o in coll.all_objects if o.type == "MESH"]
    by_name = {o.name: o for o in objects}
    out, used = [], set()
    for dyn, names in part.MOVERS.items():
        missing = [n for n in names if n not in by_name]
        if missing:
            raise SystemExit(f"{dyn}: no object {missing}")
        out.append(movable([by_name[n] for n in names], dyn, P))
        used.update(names)
    for o in objects:
        if o.name in used:
            continue
        ob = P.applied_copy(o, f"P_{o.name}")
        spec = P.tiled_spec(ob.data.materials[0]) if ob.data.materials else None
        if spec:
            P.box_uv(ob, *spec)
        kind = part.EMITTERS.get(ob.data.materials[0].name) if ob.data.materials else None
        if kind:
            ob["emitter"] = kind
        out.append(ob)
    for o in list(bpy.data.objects):
        if o not in out:
            bpy.data.objects.remove(o)
    X.convert_materials(out)
    tris = sum(len(p.vertices) - 2 for o in out for p in o.data.polygons)
    X.export(HERE / "work" / "preview" / f"{name}.glb")
    print(f"part {name}: {len(out)} nodes, {tris} triangles")


if __name__ == "__main__":
    preview(sys.argv[sys.argv.index("--") + 1])
