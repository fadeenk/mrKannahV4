import pathlib
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import back_books as books  # noqa: E402
import back_kit as kit  # noqa: E402
import back_shelf as shelf  # noqa: E402
import back_stage as stage  # noqa: E402

EMITTERS = {**kit.EMITTERS, **stage.EMITTERS}
MOVERS = {
    **stage.MOVERS,
    **{f"DYN_book_{b['id']}": [f"Book_{b['id']}"] for b in books.books()},
    "DYN_robot": [f"Robot_{m}" for m in ("CeramicWhite", "CeramicCharcoal", "CeramicClay", "CreamLacquer", "MintLacquer", "LampMint", "Steel")],
}


def clear(B, coll):
    data = B.bpy.data
    old = list(coll.all_objects)
    worn = {slot.material for ob in old for slot in ob.material_slots if slot.material}
    data.batch_remove(old)
    data.batch_remove([me for me in data.meshes if not me.users])
    data.batch_remove([mat for mat in worn if not mat.users])


def build(B, coll):
    clear(B, coll)
    if books.stale():
        subprocess.run(["python", str(HERE / "back_textures.py"), "books"], check=True)
    k = kit.Kit(B, coll, kit.materials(B))
    placed = shelf.build(k)
    k.area = "Stage"
    stage.build(k)
    kit.merge(k, {ob for _, ob in placed})
    B.bpy.context.view_layer.update()
    found = []
    for pose, ob in placed:
        corners = [ob.matrix_world @ v.co for v in ob.data.vertices]
        lo, hi = ([f(c[i] for c in corners) for i in range(3)] for f in (min, max))
        found.append((pose, ob.matrix_world.copy(), lo, hi))
    books.write_page_data(found)


def light(add, day, night):
    shelf.lamps(add, night)
    stage.lamps(add, night)
