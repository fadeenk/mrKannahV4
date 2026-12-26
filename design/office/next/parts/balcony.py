"""The balcony outside the window and the face of the house behind it, in the look of a modern desert house: smooth
plaster, piers of travertine, dark bronze, cedar laths. See ../part.py for what a part provides.

The rest of the house, above, below and beside, is drawn by src/components/OfficeWorld/outside/house.ts: it is large,
plain and never close, so it would only take texels from this light map. The two piers hide the joint.

The lantern's flame and its light are left out of the bake, because the visitor can put it out: the page adds them
(outside/balcony-light.ts). BULBS and LANTERN are repeated in outside/balcony-layout.ts; change both together.
"""

import math
import pathlib
import random

import bpy
from mathutils import Matrix, Vector

from parts import balcony_plants as plants
from parts import balcony_props as props
from parts.balcony_kit import Shapes, at

NEXT = pathlib.Path(__file__).resolve().parents[1]

EMITTERS = {"BalconyBulb": "lamp"}
# The leaf of the tiny door. It stands shut in the bake, and takes its light on the page.
DOOR_LEAF = "Balcony_DoorLeaf"
MOVERS = {"DYN_tinydoor": [DOOR_LEAF]}
# Largest side in pixels of a material's picture in the exported file; the exporter's own limit is 256.
TEX_PX = {"BalconySmall": 512}
TILE_PX = {"BalconyPlaster": 1024, "BalconyStone": 1024, "BalconyWood": 512}

X0, X1 = 0.18, 3.12            # the slab
WALL, EDGE = -0.19, -1.66      # the face of the house and the outer edge, Blender y
RAIL = -1.585                  # the railing, outside the air of BALCONY
LEFT, RIGHT = 0.30, 3.00       # the side railings
FLOOR, SLAB_ABOVE = -0.02, 2.62
HOLE = {"x0": 1.13, "x1": 1.90, "z0": 0.67, "z1": 2.38}
# Fifteen bulbs in three swags along the front edge, and five at each side.
BULBS = {"x0": 0.446, "step": 0.172, "count": 15, "hooks": (0.36, 1.22, 2.08, 2.94), "y": -1.50, "z": 2.575, "sag": 0.17, "drop": 0.066}
LANTERN = (2.085, -1.22)
TABLE = (2.17, -1.15)
WARM = (1.0, 0.60, 0.27)


def materials(B):
    def tiled(folder, *args, **kw):
        own, B.PH = B.PH, folder
        try:
            return B.tiled(*args, **kw)
        finally:
            B.PH = own
    return {
        # The page gives plaster and stone their joints and stains: outside/house-skin.ts, which repeats the two tile sizes.
        "plaster": B.tiled("BalconyPlaster", "white_stucco", "2k", 1.4, tint=(0.80, 0.67, 0.49), normal=0.5),
        "stone": tiled(NEXT / "textures" / "balcony", "BalconyStone", "travertine", "1k", 1.2, normal=0.6),
        "wood": B.tiled("BalconyWood", "oak_veneer_01", "1k", 0.62, tint=(0.66, 0.46, 0.32), normal=0.4, rough_mul=0.7, rough_add=0.25, value=0.95, sat=0.85),
        "steel": B.simple("BalconySteel", (0.060, 0.042, 0.031), rough=0.42),
        "small": B.printed("BalconySmall", NEXT / "textures" / "balcony" / "small.png", rough=0.62),
        "bulb": B.simple("BalconyBulb", (0.9, 0.7, 0.4), rough=0.3, emit=WARM, emit_strength=1.0),
        "glass": B.glass("BalconyGlass"),
    }


def swag(t, a, b, sag):
    p = Vector(a).lerp(Vector(b), t)
    p.z -= sag * 4 * t * (1 - t)
    return p


def strings():
    """Every line of the string lights as (start, end, sag); five bulbs hang from each."""
    b = BULBS
    out = [((x0, b["y"], b["z"]), (x1, b["y"], b["z"]), b["sag"]) for x0, x1 in zip(b["hooks"], b["hooks"][1:])]
    for x in (b["hooks"][0], b["hooks"][-1]):
        out.append(((x, b["y"], b["z"]), (x, WALL - 0.03, b["z"] - 0.10), 0.14))
    return out


def bulb_places():
    return [swag(0.1 + 0.2 * k, a, b, sag) for a, b, sag in strings() for k in range(5)]


def structure(m):
    plaster, stone, wood, steel, bulb = m["plaster"], m["stone"], m["wood"], m["steel"], m["bulb"]
    # The floor's slab: a plaster edge between two bronze strips. The roof's: a bronze edge, as the roof beside it has.
    for low, high in ((-0.2335, -0.045), (SLAB_ABOVE + 0.020, 2.78)):
        plaster.span(X0 + 0.006, X1 - 0.006, EDGE + 0.006, WALL, low, high, 0.004, 1)
    for z0, z1 in ((-0.237, -0.219), (-0.052, -0.018), (SLAB_ABOVE - 0.002, 2.808)):
        steel.span(X0 - 0.004, X1 + 0.004, EDGE - 0.004, EDGE + 0.012, z0, z1, 0.002, 1)
        for x in (X0, X1):
            steel.span(x - 0.004, x + 0.004, EDGE + 0.012, WALL, z0, z1, 0.002, 1)

    # Laths of cedar under the roof, with a dark gap between them.
    steel.span(X0 + 0.004, X1 - 0.004, EDGE + 0.010, WALL, SLAB_ABOVE + 0.0185, SLAB_ABOVE + 0.0205, 0, 1)
    pitch = 0.1088
    for i in range(27):
        x = X0 + 0.008 + pitch * (i + 0.5)
        wood.box((pitch - 0.019, -EDGE + WALL - 0.016, 0.018), at(x, (EDGE + WALL) / 2, SLAB_ABOVE + 0.009), 0.0022, 1)

    # Large slabs of pale stone with open joints, and dark sheet under them.
    steel.span(X0 + 0.012, X1 - 0.012, EDGE + 0.014, WALL, -0.0460, -0.0442, 0, 1)
    rnd = random.Random(4)
    wide, deep = (X1 - X0) / 6, (WALL - EDGE) / 3
    for i in range(6):
        for j in range(3):
            lift = rnd.uniform(-0.0005, 0.0005)
            stone.box((wide - 0.006, deep - 0.006, 0.024), at(X0 + wide * (i + 0.5), WALL - deep * (j + 0.5), FLOOR - 0.012 + lift), 0.0030, 2)

    # The wall under the slab, with the hole of the window in a frame of bronze plates.
    h = HOLE
    for x0, x1, z0, z1 in ((0.20, h["x0"], -0.08, SLAB_ABOVE), (h["x0"], h["x1"], -0.08, h["z0"]), (h["x0"], h["x1"], h["z1"], SLAB_ABOVE)):
        plaster.add([(x0, WALL, z0), (x1, WALL, z0), (x1, WALL, z1), (x0, WALL, z1)], [(0, -1, 0)] * 4, [(0, 1, 2, 3)], [(0, 0)] * 4)
    props.wall_with_door(plaster, h["x1"], 3.10, -0.08, SLAB_ABOVE, WALL, FLOOR)
    out, thick, gap = 0.060, 0.012, 0.030
    x0, x1, z0, z1 = h["x0"] - gap, h["x1"] + gap, h["z0"] - gap, h["z1"] + gap
    for x in (x0, x1 - thick):
        steel.span(x, x + thick, WALL - out, WALL + 0.02, z0, z1, 0.0015, 1)
    for z in (z0, z1 - thick):
        steel.span(x0 + thick, x1 - thick, WALL - out, WALL + 0.02, z, z + thick, 0.0015, 1)
    # The room brings the window with a rough lining around its outer side: thin plates cover it.
    face = -0.137
    for x in (h["x0"], h["x1"] - 0.0145):
        steel.span(x, x + 0.0145, WALL - 0.002, face, 0.7025, h["z1"], 0, 1)
    steel.span(h["x0"] + 0.0145, h["x1"] - 0.0145, WALL - 0.002, face, h["z1"] - 0.0145, h["z1"], 0, 1)
    # Its white sill board slopes out to z 0.236 of the page, and burns out in the sun: a folded sheet covers it.
    steel.span(h["x0"] - 0.002, h["x1"] + 0.002, WALL - 0.034, face - 0.002, h["z0"] - 0.004, 0.7035, 0.0015, 1)
    slope = math.degrees(math.atan2(0.0104, 0.085))
    steel.box((h["x1"] - h["x0"] + 0.004, 0.1070, 0.0024), at((h["x0"] + h["x1"]) / 2, -0.1900, 0.71950, 0, slope), 0.0008, 1)
    steel.span(h["x0"] - 0.002, h["x1"] + 0.002, WALL - 0.0515, WALL - 0.0475, h["z0"] + 0.004, 0.7130, 0.0008, 1)
    # Between the plates and the window's own frame.
    a, b, c, d = h["x0"] + 0.002, h["x1"] - 0.002, h["z0"] + 0.002, h["z1"] - 0.002
    for a0, a1, c0, c1 in ((x0 + 0.002, a, z0 + 0.002, z1 - 0.002), (b, x1 - 0.002, z0 + 0.002, z1 - 0.002), (a, b, z0 + 0.002, c), (a, b, d, z1 - 0.002)):
        steel.span(a0, a1, WALL - 0.012, WALL + 0.01, c0, c1, 0, 1)
    door = props.DOOR["x"]
    for a, b in ((0.225, door - props.HOLE_HALF), (door + props.HOLE_HALF, 3.075)):
        stone.span(a, b, -props.PLINTH, WALL, FLOOR - 0.004, FLOOR + 0.095, 0.002, 1)
    # Piers left and right. house.ts carries them on, up and down.
    for a, b in ((-0.10, 0.225), (3.075, 3.40)):
        stone.span(a, b, WALL - 0.12, WALL + 0.01, -0.235, 2.80, 0.003, 1)
    screen(wood, steel)

    # Round lamp in the ceiling.
    lamp = at(1.50, -0.86, SLAB_ABOVE) @ Matrix.Rotation(math.pi, 4, "X")
    steel.lathe([(0, 0), (0.100, 0), (0.102, 0.003), (0.102, 0.010), (0.098, 0.014), (0.076, 0.014), (0.0745, 0.0205), (0.0700, 0.0225)], lamp, 40)
    bulb.lathe([(0.073, 0.012), (0.071, 0.024), (0.058, 0.038), (0.034, 0.046), (0, 0.049)], lamp, 28, sharp=180)


def screen(wood, steel):
    """A screen of cedar laths that slides on a rail before the window, parked beside it."""
    x0, x1, z0, z1 = 0.324, 1.080, 0.085, 2.405
    face = WALL - 0.014
    steel.span(0.262, 2.520, WALL - 0.050, WALL - 0.002, z1 + 0.030, z1 + 0.066, 0.002, 1)
    for x in (0.30, 1.05, 1.78, 2.48):
        steel.span(x - 0.018, x + 0.018, WALL - 0.054, WALL, z1 + 0.020, z1 + 0.076, 0.002, 1)
    for x in (x0, x1 - 0.026):
        steel.span(x, x + 0.026, face - 0.036, face - 0.002, z0, z1, 0.002, 1)
    for z in (z0, z1 - 0.026):
        steel.span(x0 + 0.026, x1 - 0.026, face - 0.036, face - 0.002, z, z + 0.026, 0.002, 1)
    for x in (x0 + 0.10, x1 - 0.10):
        steel.span(x - 0.014, x + 0.014, face - 0.030, face - 0.020, z1 - 0.002, z1 + 0.034, 0.002, 1)
    count = 15
    pitch = (x1 - x0 - 0.052) / count
    for i in range(count):
        x = x0 + 0.026 + pitch * (i + 0.5)
        wood.span(x - pitch * 0.31, x + pitch * 0.31, face - 0.032, face - 0.006, z0 + 0.026, z1 - 0.026, 0.003, 2)
    for z in (0.62, 1.42):
        steel.span(x0 + 0.026, x1 - 0.026, face - 0.008, face - 0.004, z, z + 0.020, 0, 1)


def railing(steel):
    """Flat bars in pairs, a flat handrail and steel cables."""
    top = 1.045
    posts = [(x, RAIL) for x in (LEFT, 1.20, 2.10, RIGHT)] + [(x, y) for x in (LEFT, RIGHT) for y in (-0.90, WALL - 0.026)]
    for x, y in posts:
        foot = y != WALL - 0.026
        for off in (-0.017, 0.017):
            u, v = (off, 0) if y == RAIL else (0, off)
            across = (0.010, 0.034) if y == RAIL else (0.034, 0.010)
            steel.span(x + u - across[0] / 2, x + u + across[0] / 2, y + v - across[1] / 2, y + v + across[1] / 2, FLOOR + (0.002 if foot else -0.002), top - 0.018, 0.0015, 2)
        if not foot:
            continue
        steel.box((0.082, 0.082, 0.007), at(x, y, FLOOR + 0.0035), 0.0018, 1)
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            steel.lathe([(0.0068, 0), (0.0066, 0.0045), (0.0050, 0.0055), (0, 0.0055)], at(x + sx * 0.029, y + sy * 0.029, FLOOR + 0.007, 15), 6)
    steel.span(LEFT - 0.030, RIGHT + 0.030, RAIL - 0.030, RAIL + 0.030, top - 0.018, top, 0.0075, 3)
    for x in (LEFT, RIGHT):
        steel.span(x - 0.030, x + 0.030, RAIL + 0.031, WALL, top - 0.018, top, 0.0075, 3)
    for i in range(8):
        z = 0.095 + i * 0.118
        runs = [((LEFT, RAIL, z), (RIGHT, RAIL, z))] + [((x, RAIL, z), (x, WALL - 0.02, z)) for x in (LEFT, RIGHT)]
        for a, b in runs:
            steel.bar(a, b, 0.0021, 6, caps=False)
            d = (Vector(b) - Vector(a)).normalized()
            for p, sign in ((Vector(a), 1), (Vector(b), -1)):
                steel.bar(p + d * sign * 0.010, p + d * sign * 0.066, 0.0042, 8)
                steel.bar(p + d * sign * 0.022, p + d * sign * 0.030, 0.0062, 6)


def string_lights(steel, bulb):
    for a, b, sag in strings():
        steel.tube([swag(k / 20, a, b, sag) for k in range(21)], 0.0026, 5, caps=False)
    ends = {tuple(round(c, 4) for c in p) for a, b, _ in strings() for p in (a, b)}
    for x, y, z in ends:
        if y < WALL - 0.1:
            steel.tube([(x, y, SLAB_ABOVE), (x, y, z + 0.020), (x + 0.007, y, z + 0.004), (x, y, z - 0.004), (x - 0.007, y, z + 0.004)], 0.0019, 6)
            steel.lathe([(0.012, 0), (0.011, 0.003), (0, 0.004)], at(x, y, SLAB_ABOVE) @ Matrix.Rotation(math.pi, 4, "X"), 14)
        else:
            steel.tube([(x, WALL, z + 0.004), (x, y - 0.004, z + 0.004), (x, y - 0.006, z - 0.004), (x, y + 0.004, z - 0.006)], 0.0019, 6)
            steel.lathe([(0.012, 0), (0.011, 0.003), (0, 0.004)], at(x, WALL, z + 0.004) @ Matrix.Rotation(math.pi / 2, 4, "X"), 14)
    for p in bulb_places():
        m = at(p.x, p.y, p.z)
        steel.lathe([(0, 0.004), (0.0060, 0.0025), (0.0085, -0.006), (0.0125, -0.012), (0.0130, -0.034), (0.0118, -0.036), (0, -0.036)][::-1], m, 12, sharp=50)
        bulb.lathe([(0.0098, -0.034), (0.0112, -0.041), (0.0185, -0.056), (0.0205, -0.066), (0.0190, -0.077), (0.0130, -0.0865), (0.0050, -0.0905),
                    (0, -0.0915)][::-1], m, 14, sharp=180)
    # The lead comes down the corner into a socket.
    a = Vector((BULBS["hooks"][-1], WALL - 0.03, BULBS["z"] - 0.10))
    steel.tube([a, a + Vector((0.012, 0.018, -0.03)), (2.958, WALL - 0.006, 2.30), (2.958, WALL - 0.006, 0.42), (2.958, WALL - 0.014, 0.375), (2.958, WALL - 0.026, 0.350)],
               0.0026, 6)
    for z in (2.0, 1.55, 1.1, 0.65):
        steel.box((0.013, 0.008, 0.005), at(2.958, WALL - 0.005, z), 0.0012, 1)
    steel.box((0.074, 0.034, 0.096), at(2.958, WALL - 0.017, 0.31), 0.007, 2)


def planter(steel, x0, x1, y0, y1, z, h):
    """A trough of folded bronze sheet with a rim, on two runners."""
    t = 0.004
    low = z + 0.018
    for x in (x0, x1 - t):
        steel.span(x, x + t, y0, y1, low, z + h - 0.002, 0.001, 1)
    for y in (y0, y1 - t):
        steel.span(x0 + t, x1 - t, y, y + t, low, z + h - 0.002, 0.001, 1)
    steel.span(x0 + t / 2, x1 - t / 2, y0 + t / 2, y1 - t / 2, low + 0.001, low + t, 0, 1)
    for a, b, c, d in ((x0 - 0.002, x0 + 0.018, y0 - 0.002, y1 + 0.002), (x1 - 0.018, x1 + 0.002, y0 - 0.002, y1 + 0.002),
                       (x0 + 0.018, x1 - 0.018, y0 - 0.002, y0 + 0.018), (x0 + 0.018, x1 - 0.018, y1 - 0.018, y1 + 0.002)):
        steel.span(a, b, c, d, z + h - 0.004, z + h, 0.0012, 1)
    for x in (x0 + 0.05, x1 - 0.05):
        steel.span(x - 0.02, x + 0.02, y0 + 0.02, y1 - 0.02, z, low + 0.002, 0.002, 1)


def build(B, coll):
    # The blend file of the built room can hold the balcony of the last bake.
    for old in list(coll.objects):
        bpy.data.objects.remove(old)
    mats = materials(B)
    m = {k: Shapes(f"Balcony_{k.capitalize()}", mat) for k, mat in mats.items()}
    m["leaf"] = Shapes(DOOR_LEAF, mats["small"])
    steel, small, bulb = m["steel"], m["small"], m["bulb"]
    structure(m)
    railing(steel)
    string_lights(steel, bulb)

    planter(steel, 0.40, 1.12, -1.505, -1.315, FLOOR, 0.29)
    plants.desert(small, 0.415, 1.105, -1.490, -1.330, FLOOR + 0.262)
    nest = plants.tree(small, 0.635, -0.475, FLOOR)
    props.nest(small, nest)
    plants.trailing(small, 0.64, -1.06, SLAB_ABOVE)
    plants.barrel(small, 1.075, -0.335, FLOOR)

    props.chair(small, steel, 2.62, -0.66, FLOOR, 159)
    top = props.table(m["stone"], steel, *TABLE, FLOOR)
    props.lantern(steel, small, bulb, m["glass"], *LANTERN, top)
    props.mug(small, TABLE[0] + 0.115, TABLE[1] - 0.075, top, 205)
    props.closed_book(small, TABLE[0] + 0.020, TABLE[1] + 0.105, top, 78)
    props.stool(m["wood"], steel, 1.52, -0.365, FLOOR)
    plants.rosette(small, 1.375, -0.340, FLOOR + 0.27)

    props.tiny_door(steel, small, bulb, m["leaf"], FLOOR)
    props.boat(small, 1.62, -1.455, FLOOR + 0.0005, 24)
    props.snail(small, 1.045, -1.326, FLOOR + 0.2895, 62)

    total = 0
    for shape in m.values():
        shape.to_object(coll)
        total += shape.triangles
        print(f"  {shape.name}: {shape.triangles}")
    print("  balcony triangles", total)


def light(add, day, night):
    """The lantern is not here: see the note at the top."""
    for i, p in enumerate(bulb_places()):
        add(f"Balcony_String_{i}", "POINT", night, (p.x, p.y, p.z - BULBS["drop"]), power=2.4, colour=WARM, size=0.019)
    add("Balcony_SlabLamp", "POINT", night, (1.50, -0.86, SLAB_ABOVE - 0.075), power=4.0, colour=(1.0, 0.72, 0.44), size=0.05)
    add("Balcony_TinyDoor", "POINT", night, (2.607, WALL - 0.036, 0.058), power=0.010, colour=WARM, size=0.004)
    # The city: a wide, faint, warm grey glow by night; blue sky, bright haze and warm streets by day.
    add("Balcony_City_Night", "AREA", night, (1.5, -14.0, 3.0), power=52, colour=(0.78, 0.66, 0.74), size=20, size_y=14, aim=(1.5, 0.0, 1.0))
    add("Balcony_Sky_Day", "AREA", day, (1.5, -13.0, 11.0), power=1900, colour=(0.74, 0.86, 1.0), size=22, size_y=16, aim=(1.5, 0.0, 1.0))
    add("Balcony_City_Day", "AREA", day, (1.5, -14.0, -6.0), power=520, colour=(1.0, 0.92, 0.82), size=22, size_y=12, aim=(1.5, 0.0, 1.0))
