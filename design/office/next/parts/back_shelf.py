"""The bookshelf on the right wall, what stands on it, and the big plant beside it (Blender only)."""

import math
import random

from mathutils import Matrix, Vector

import back_books as books

X0, X1, Y0, Y1 = 2.70, 3.90, 2.64, 2.918
SIDE, BOARD = 0.028, 0.026
IN0, IN1 = X0 + SIDE, X1 - SIDE
# Tops of the boards. Below the first is the cabinet, the last closes the shelf.
TOPS = (0.528, 0.888, 1.248, 1.608, 1.968)
# The upright of each bay, off the middle by turns: (left face, right face).
UPRIGHTS = (3.285, 3.190, 3.415, 3.000)
UPRIGHT = 0.020
MID_Y = (Y0 + Y1) / 2


def carcass(k):
    m = k.m
    k.block("Shelf_SideL", X0, X0 + SIDE, Y0, Y1, 0.0, TOPS[-1], m["oak"], bevel=0.0025)
    k.block("Shelf_SideR", X1 - SIDE, X1, Y0, Y1, 0.0, TOPS[-1], m["oak"], bevel=0.0025)
    k.block("Shelf_Back", IN0, IN1, books.BACK_Y, Y1, TOPS[0], TOPS[-1], m["shelf_back"], bevel=0)
    for i, z in enumerate(TOPS):
        top = i == len(TOPS) - 1
        lo, hi = (X0 - 0.006, X1 + 0.006) if top else (IN0, IN1)
        front = Y0 - (0.006 if top else 0.0)
        z0 = z if top else z - BOARD
        k.block(f"Shelf_Board{i}", lo, hi, front, Y1 if top else books.BACK_Y, z0, z0 + BOARD, m["oak_long"], bevel=0.002)
        # The same thin mint line as in the edge of the desk.
        if i < len(TOPS) - 1:
            k.block(f"Shelf_Line{i}", IN0 + 0.002, IN1 - 0.002, front - 0.0009, front + 0.004, z - 0.0150, z - 0.0112, m["inlay"], bevel=0)
    for i, x in enumerate(UPRIGHTS):
        z0, z1 = TOPS[i], TOPS[i + 1] - (BOARD if i < len(TOPS) - 2 else 0)
        k.block(f"Shelf_Upright{i}", x, x + UPRIGHT, Y0 + 0.012, books.BACK_Y, z0, z1, m["oak"], bevel=0.002)
        for j, (a, b) in enumerate(((IN0, x), (x + UPRIGHT, IN1))):
            # Warm strips behind the front edge, in a small black channel, so that spines and covers catch the light.
            k.block(f"Shelf_Channel{i}{j}", a + 0.012, b - 0.012, Y0 + 0.020, Y0 + 0.038, z1 - 0.007, z1 + 0.0005, m["black"], bevel=0.0008)
            k.block(f"Shelf_Strip{i}{j}", a + 0.016, b - 0.016, Y0 + 0.0245, Y0 + 0.0335, z1 - 0.0084, z1 - 0.0062, m["strip"], bevel=0)


def cabinet(k):
    m = k.m
    mid = (IN0 + IN1) / 2
    top = TOPS[0] - BOARD
    k.block("Shelf_Plinth", IN0, IN1, Y0 + 0.045, Y0 + 0.062, 0.0, 0.070, m["black"], bevel=0.001)
    k.block("Shelf_CabinetFloor", IN0, IN1, Y0 + 0.022, Y1, 0.070, 0.090, m["grey"], bevel=0.001)
    for i, (a, b) in enumerate(((IN0 + 0.0025, mid - 0.0015), (mid + 0.0015, IN1 - 0.0025))):
        k.block(f"Shelf_Door{i}", a, b, Y0 + 0.002, Y0 + 0.021, 0.074, top - 0.003, m["grey"], bevel=0.003, segments=2)
        # A slim brass bar by the gap between the doors.
        x = mid + (-0.040 if i == 0 else 0.040)
        k.tube(f"Shelf_Pull{i}", [(x, Y0 + 0.004, 0.300), (x, Y0 - 0.020, 0.300), (x, Y0 - 0.024, 0.306), (x, Y0 - 0.024, 0.424), (x, Y0 - 0.020, 0.430),
                                  (x, Y0 + 0.004, 0.430)], 0.0042, m["brass"], sides=10, smooth=1)


# ---------------------------------------------------------------- what holds the books

def easel(k, pose):
    """A bent wire stand under a book that shows its cover."""
    m, tilt = k.m["frame"], pose["tilt"]
    t, h = pose["t"] / 1000, pose["h"] / 1000
    x, y, _ = pose["foot"]
    z = pose["board"] + 0.0016
    back = y + t / 2 * math.cos(tilt) + 0.0022
    front = y - t / 2 * math.cos(tilt) - 0.0026
    up = lambda s: (back + s * math.sin(tilt), z + s * math.cos(tilt))  # noqa: E731
    for side in (-1, 1):
        px = x + side * 0.032
        k.tube("Easel_Wire", [(px, front, z + 0.016), (px, front, z), (px, back, z), (px, *up(h * 0.30)), (px, *up(h * 0.60))], 0.0015, m, sides=6)
        foot = min(back + 0.075, books.BACK_Y - 0.004)
        k.tube("Easel_Leg", [(px, *up(h * 0.52)), (px, foot, z), (px, back, z)], 0.0015, m, sides=6)
    for s in (0.60, 0.30):
        k.tube("Easel_Cross", [(x - 0.032, *up(h * s)), (x + 0.032, *up(h * s))], 0.0015, m, sides=6)


def bookend(k, x, z, side):
    """An L of folded steel; `side` is where the books are."""
    y0, y1 = Y0 + 0.045, Y0 + 0.165
    k.block("Bookend_Wall", x - 0.0011, x + 0.0011, y0, y1, z, z + 0.150, k.m["frame"], bevel=0.0006)
    a, b = sorted((x, x + side * 0.090))
    k.block("Bookend_Foot", a, b, y0, y1, z + 0.0002, z + 0.0018, k.m["frame"], bevel=0.0004)
    k.block("Bookend_Edge", x - 0.0016, x + 0.0016, y0 - 0.0008, y0 + 0.004, z + 0.002, z + 0.149, k.m["mint"], bevel=0.0005)


# ---------------------------------------------------------------- plants

def pot(k, at, r, h, mat, saucer=True):
    x, y, z = at
    k.lathe("Plant_Pot", [(0, 0.004), (r * 0.74, 0.004), (r * 0.80, 0.010), (r * 0.98, h * 0.93), (r, h * 0.97), (r * 0.985, h), (r * 0.90, h),
                          (r * 0.88, h * 0.90), (r * 0.86, h * 0.86)], mat, at=at, sides=36)
    k.lathe("Plant_Soil", [(0, h * 0.885), (r * 0.5, h * 0.875), (r * 0.87, h * 0.86)], k.m["soil"], at=at, sides=20)
    if saucer:
        k.lathe("Plant_Saucer", [(0, 0.0), (r * 0.92, 0.0), (r * 1.02, 0.011), (r * 0.98, 0.011), (r * 0.88, 0.0045), (0, 0.0045)], mat, at=at, sides=36)
    return z + h * 0.88


HEART = lambda t: (math.sin(math.pi * min(1, t * 1.02) ** 0.62) ** 0.85) * (1 - 0.25 * t)  # noqa: E731
BROAD = lambda t: math.sin(math.pi * t ** 1.25) ** 0.75 * (0.62 + 0.38 * t) if t < 1 else 0  # noqa: E731
BLADE = lambda t: (0.72 + 0.28 * math.sin(math.pi * t * 0.8)) * (1 - max(0, t - 0.72) / 0.28) ** 0.7 if t < 1 else 0  # noqa: E731


def trailing_plant(k, at):
    """A pothos on top of the shelf; its vines hang over the edge."""
    rng = random.Random(11)
    x, y, z = at
    top = pot(k, at, 0.085, 0.125, k.m["ceramic"])
    # Per vine: where it leaves the pot (degrees, -90 is the room), how far out it goes and how low it hangs.
    vines = [(-152, 0.17, 0.46), (-128, 0.150, 0.30), (-106, 0.150, 0.62), (-86, 0.148, 0.25), (-64, 0.150, 0.40), (-172, 0.21, 0.20), (-38, 0.17, 0.12),
             (-10, 0.17, 0.05), (28, 0.10, -0.03), (150, 0.10, -0.04), (95, 0.07, -0.08)]
    for i, (angle, out, drop) in enumerate(vines):
        a = math.radians(angle)
        dx, dy = math.cos(a), math.sin(a)
        edge = Vector((x + dx * out, y + dy * out, z + 0.030))
        pts = [Vector((x + dx * 0.02, y + dy * 0.02, top)), Vector((x + dx * 0.06, y + dy * 0.06, z + 0.165)), Vector((x + dx * 0.105, y + dy * 0.105, z + 0.140)), edge]
        n = max(1, round(max(0, drop) / 0.075))
        for j in range(n):
            pts.append(edge + Vector((rng.uniform(-0.014, 0.014) + dx * 0.008, rng.uniform(-0.008, 0.004), -drop * (j + 1) / n - 0.02)))
        k.tube("Plant_Vine", pts, [0.0019] * (len(pts) - 1) + [0.0009], k.m["stem"], sides=5, smooth=1, caps=False)
        for j in range(1, len(pts)):
            for part in (0.35, 0.85):
                p = pts[j - 1].lerp(pts[j], part)
                turn = rng.uniform(0, 2 * math.pi)
                away = Vector((dx, dy, 0)) * 0.6 + Vector((math.cos(turn), math.sin(turn) - 0.35, 0)) * 0.7
                if p.z < z:
                    away.y = -abs(away.y) - 0.15
                away.normalize()
                size = rng.uniform(0.046, 0.074) * (1 - 0.25 * (j / len(pts)))
                base = p + away * 0.016
                k.tube("Plant_Stalk", [p, base], 0.0009, k.m["stem"], sides=4, caps=False)
                tip = base + away * size * 0.72 + Vector((0, 0, rng.uniform(-0.75, -0.25) * size))
                k.leaf("Plant_Leaf", "leaf_heart", base, tip, (0, 0, 1), size * 0.42, k.m["prints"], HEART, droop=0.10, rows=4)


def snake_plant(k, at):
    rng = random.Random(5)
    top = pot(k, at, 0.066, 0.095, k.m["clay"])
    for i in range(9):
        a = i * 2.4
        r = 0.010 + 0.0040 * i
        base = Vector((at[0] + math.cos(a) * r, at[1] + math.sin(a) * r, top))
        tall = rng.uniform(0.11, 0.205)
        out = Vector((math.cos(a), math.sin(a), 0)) * (0.008 + r * 0.55)
        k.leaf("Plant_Blade", "leaf_blade", base, base + out + Vector((0, 0, tall)), Vector((math.cos(a + 0.7), math.sin(a + 0.7), 0.05)), 0.0135,
               k.m["prints"], BLADE, fold=0.35, droop=rng.uniform(-0.03, 0.03), rows=6)


def succulent(k, at):
    top = pot(k, at, 0.043, 0.058, k.m["terracotta"])
    for i in range(24):
        a = i * 2.39996
        s = (i + 1) / 24
        base = Vector((at[0], at[1], top + 0.004 + 0.012 * (1 - s)))
        reach = 0.014 + 0.036 * s
        tip = base + Vector((math.cos(a) * reach, math.sin(a) * reach, 0.036 - 0.030 * s))
        k.leaf("Plant_Rosette", "leaf_heart", base, tip, (0, 0, 1), 0.006 + 0.007 * s, k.m["prints"], BROAD, fold=0.55, droop=-0.12, rows=3)


def fig_tree(k, at):
    """A young fiddle-leaf fig in a tall pot: the green that fills the corner beside the shelf."""
    rng = random.Random(23)
    x, y, z = at
    for i in range(3):
        a = math.radians(90 + 120 * i)
        k.tube("Tree_Leg", [(x + 0.115 * math.cos(a), y + 0.115 * math.sin(a), 0.0), (x + 0.150 * math.cos(a), y + 0.150 * math.sin(a), 0.235)],
               [0.009, 0.013], k.m["oak"], sides=10)
        k.tube("Tree_Brace", [(x, y, 0.128), (x + 0.130 * math.cos(a), y + 0.130 * math.sin(a), 0.128)], 0.009, k.m["oak"], sides=8)
    top = pot(k, (x, y, 0.135), 0.145, 0.265, k.m["ceramic"], saucer=False)
    stems = [((0.0, 0.0), (-0.05, -0.05), (-0.02, -0.10), 1.62, 0.011), ((0.02, 0.01), (0.05, -0.03), (0.03, -0.17), 1.28, 0.009)]
    for (bx, by), (mx, my), (tx, ty), height, r in stems:
        pts = [Vector((x + bx, y + by, top - 0.01)), Vector((x + mx, y + my, 0.40 + (height - 0.40) * 0.35)),
               Vector((x + mx * 0.4 + tx * 0.6, y + my * 0.4 + ty * 0.6, 0.40 + (height - 0.40) * 0.7)), Vector((x + tx, y + ty, height))]
        k.tube("Tree_Stem", pts, [r, r * 0.85, r * 0.65, r * 0.35], k.m["bark"], sides=8, smooth=2, caps=False)
        n = int((height - 0.62) / 0.045)
        for i in range(n):
            s = i / (n - 1)
            zz = 0.62 + (height - 0.62) * s
            f = (zz - pts[0].z) / (height - pts[0].z) * 3
            j = min(2, int(f))
            p = pts[j].lerp(pts[j + 1], f - j)
            a = i * 2.39996 + rng.uniform(-0.3, 0.3)
            out = Vector((math.cos(a), math.sin(a), 0))
            # The walls are close: leaves that would grow into them turn along them.
            if p.x + out.x * 0.24 > 4.46:
                out.x = min(out.x, 0.05)
            if p.y + out.y * 0.24 > 2.89:
                out.y = min(out.y, 0.0)
            out = Vector((out.x, out.y, 0.42 + 0.75 * s)).normalized()
            size = rng.uniform(0.17, 0.235) * (1 - 0.30 * s)
            base = p + out * 0.030
            k.tube("Tree_Stalk", [p, base], 0.0022, k.m["stem"], sides=5, caps=False)
            k.leaf("Tree_Leaf", "leaf_broad", base, base + out * size, (0, 0, 1), size * 0.34, k.m["prints"], BROAD, fold=0.22, droop=0.16, rows=7)


# ---------------------------------------------------------------- objects

def globe(k, at):
    m = k.m
    r, tilt = 0.098, math.radians(23.4)
    x, y, z = at
    k.lathe("Globe_Foot", [(0, 0), (0.058, 0), (0.060, 0.004), (0.056, 0.012), (0.030, 0.018), (0.016, 0.022), (0, 0.022)], m["oak"], at=at, sides=40)
    k.lathe("Globe_Stem", [(0, 0.020), (0.012, 0.020), (0.0065, 0.027), (0.0055, 0.038), (0.0085, 0.044), (0, 0.050)], m["brass"], at=at, sides=20)
    c = Vector((x, y, z + 0.046 + r + 0.008))
    axis = Vector((math.sin(tilt), 0, math.cos(tilt)))
    k.tube("Globe_Meridian", [c + (axis * math.cos(a) + Vector((axis.z, 0, -axis.x)) * math.sin(a)) * (r + 0.0085)
                              for a in (math.radians(d) for d in range(0, 181, 9))], 0.0034, m["brass"], sides=8)
    for s in (1, -1):
        k.tube("Globe_Pin", [c + axis * s * (r - 0.002), c + axis * s * (r + 0.015)], 0.0030, m["brass"], sides=8)
    seg, rings = 40, 20
    verts, faces, uvs = [], [], []
    turn = Matrix.Rotation(tilt, 3, "Y") @ Matrix.Rotation(math.radians(38), 3, "Z")
    for i in range(rings + 1):
        lat = math.pi * i / rings
        for j in range(seg + 1):
            lon = 2 * math.pi * j / seg
            verts.append(c + turn @ Vector((math.sin(lat) * math.cos(lon), math.sin(lat) * math.sin(lon), math.cos(lat))) * r)
    for i in range(rings):
        for j in range(seg):
            a, b = i * (seg + 1) + j, (i + 1) * (seg + 1) + j
            ids = [(a, i, j), (b, i + 1, j), (b + 1, i + 1, j + 1), (a + 1, i, j + 1)]
            if i == 0:
                ids.pop(3)
            elif i == rings - 1:
                ids.pop(2)
            faces.append(tuple(n for n, _, _ in ids))
            uvs.append([(jj / seg, 1 - ii / rings) for _, ii, jj in ids])
    k._sheet("Globe_Ball", verts, faces, m["globe"], uvs)


def table_lamp(k, at):
    """A mushroom lamp of opal glass on a ceramic foot."""
    m = k.m
    k.lathe("Lamp_Foot", [(0, 0), (0.060, 0), (0.063, 0.004), (0.060, 0.010), (0.036, 0.024), (0.022, 0.050), (0.017, 0.095), (0.020, 0.135), (0.030, 0.150), (0, 0.150)],
            m["ceramic"], at=at, sides=40)
    k.lathe("Lamp_Collar", [(0.0, 0.148), (0.034, 0.148), (0.034, 0.156), (0, 0.156)], m["brass"], at=at, sides=32)
    k.lathe("Lamp_Dome", [(0.030, 0.156), (0.082, 0.160), (0.098, 0.168), (0.104, 0.180), (0.102, 0.196), (0.092, 0.216), (0.073, 0.235), (0.046, 0.249),
                          (0.018, 0.2555), (0, 0.2565)], m["bulb"], at=at, sides=44)


def hourglass(k, at):
    m = k.m
    x, y, z = at
    h, neck = 0.150, 0.0045
    for zz in (0.0, h - 0.011):
        k.lathe("Glass_Cap", [(0, zz), (0.037, zz), (0.040, zz + 0.003), (0.040, zz + 0.008), (0.037, zz + 0.011), (0, zz + 0.011)], m["oak"], at=at, sides=32)
    for i in range(3):
        a = math.radians(30 + 120 * i)
        px, py = x + 0.033 * math.cos(a), y + 0.033 * math.sin(a)
        k.tube("Glass_Post", [(px, py, z + 0.010), (px, py, z + h - 0.010)], 0.0024, m["brass"], sides=8)
    bulb = [(0.022, 0.011), (0.0265, 0.020), (0.0265, 0.034), (0.020, 0.052), (0.010, 0.066), (neck, 0.075), (0.010, 0.084), (0.020, 0.098), (0.0265, 0.116),
            (0.0265, 0.130), (0.022, 0.139)]
    k.lathe("Glass_Bulb", bulb, m["glass"], at=at, sides=28)
    k.lathe("Glass_SandLow", [(0, 0.012), (0.0235, 0.012), (0.0250, 0.020), (0.0250, 0.023), (0.012, 0.031), (0, 0.037)], m["sand"], at=at, sides=24)
    k.lathe("Glass_SandHigh", [(0, 0.077), (0.0085, 0.084), (0.0185, 0.098), (0.0225, 0.107), (0.012, 0.104), (0, 0.101)], m["sand"], at=at, sides=24)


def armillary(k, at):
    """Brass rings around a small green world: an old model of the sky."""
    m = k.m
    x, y, z = at
    k.lathe("Sky_Foot", [(0, 0), (0.046, 0), (0.048, 0.004), (0.044, 0.010), (0.020, 0.017), (0.012, 0.030), (0.010, 0.046), (0.014, 0.052), (0.008, 0.058), (0, 0.058)],
            m["oak"], at=at, sides=36)
    c = (x, y, z + 0.056 + 0.086)
    for radius, normal in ((0.084, (0.25, 1, 0)), (0.080, (1, 0.2, 0.30)), (0.076, (0.30, 0.15, 1)), (0.070, (-0.55, 0.35, 1))):
        k.ring("Sky_Ring", radius, 0.0026, m["brass"], at=c, normal=normal, steps=44, sides=6)
    axis = Vector((0.35, -0.12, 0.93)).normalized() * 0.084
    k.tube("Sky_Axis", [Vector(c) - axis, Vector(c) + axis], 0.0016, m["brass"], sides=6)
    k.ball("Sky_World", 0.020, m["forest"], at=c, sides=24)
    k.ball("Sky_Moon", 0.0065, m["cream"], at=(c[0] + 0.040, c[1] - 0.012, c[2] + 0.016), sides=14)


def robot(k, at, turn):
    """A toy robot of my own: white shell, mint eyes. It moves, so it is an area of its own."""
    m = k.m
    k.area = "Robot"
    k.at(*at, turn=turn)
    b = k.block
    for s in (-1, 1):
        b("Robot_Foot", s * 0.022 - 0.0145, s * 0.022 + 0.0145, -0.028, 0.018, 0.0, 0.014, m["clay"], bevel=0.004, segments=2)
        k.tube("Robot_Leg", [(s * 0.020, 0.0, 0.012), (s * 0.020, 0.0, 0.040)], 0.0065, m["clay"], sides=12)
        k.ball("Robot_Shoulder", 0.0105, m["clay"], at=(s * 0.044, 0.0, 0.092), sides=16)
        hand = (s * 0.060, -0.016 if s > 0 else -0.030, 0.050 if s > 0 else 0.126)
        k.tube("Robot_Arm", [(s * 0.046, 0.0, 0.092), (s * 0.062, -0.004, 0.080 if s > 0 else 0.100), hand], 0.0055, m["clay"], sides=10, smooth=1)
        k.ball("Robot_Hand", 0.0105, m["mint"], at=hand, sides=16)
        b("Robot_Ear", s * 0.036 - 0.004, s * 0.036 + 0.004, -0.010, 0.010, 0.130, 0.150, m["mint"], bevel=0.002)
        k.disc("Robot_Eye", 0.0062, 0.003, (s * 0.0135, -0.0305, 0.142), m["eyes"], axis="Y", sides=20, bevel=0.0008)
    b("Robot_Body", -0.037, 0.037, -0.025, 0.025, 0.038, 0.106, m["ceramic"], bevel=0.010, segments=3)
    b("Robot_Panel", -0.022, 0.022, -0.0268, -0.022, 0.054, 0.090, m["cream"], bevel=0.0015)
    for i in range(3):
        k.disc("Robot_Button", 0.0032, 0.003, (-0.012 + i * 0.012, -0.0275, 0.063), (m["mint"], m["clay"], m["terracotta"])[i], axis="Y", sides=14, bevel=0.0006)
    b("Robot_Gauge", -0.015, 0.015, -0.0278, -0.0262, 0.073, 0.083, m["clay"], bevel=0.0008)
    k.tube("Robot_Neck", [(0, 0, 0.102), (0, 0, 0.122)], 0.010, m["clay"], sides=14)
    b("Robot_Head", -0.034, 0.034, -0.026, 0.026, 0.117, 0.164, m["ceramic"], bevel=0.011, segments=3)
    b("Robot_Visor", -0.027, 0.027, -0.0292, -0.020, 0.129, 0.154, m["clay"], bevel=0.0035, segments=2)
    k.tube("Robot_Antenna", [(0.012, 0.004, 0.162), (0.013, 0.004, 0.186)], 0.0013, m["steel"], sides=6)
    k.ball("Robot_Tip", 0.0042, m["mint"], at=(0.013, 0.004, 0.188), sides=12)
    k.world().area = "Shelf"


def landing_pad(k, at):
    """The drone's own place between the boards."""
    x, y, z = at
    r = 0.118
    k.lathe("Pad_Body", [(0, 0), (r, 0), (r + 0.004, 0.003), (r + 0.004, 0.0085), (r, 0.0125), (0, 0.0125)], k.m["rubber"], at=at, sides=56)
    k.ring("Pad_Light", r + 0.0035, 0.0017, k.m["inlay"], at=(x, y, z + 0.0058), steps=64, sides=6)
    n = 48
    pts = [(x + (r - 0.002) * math.cos(2 * math.pi * i / n), y + (r - 0.002) * math.sin(2 * math.pi * i / n), z + 0.0129) for i in range(n)]
    (u0, v0), (u1, _), (_, v1), _ = k.corners("pad")
    uv = [((u0 + u1) / 2 + (u1 - u0) / 2 * math.cos(2 * math.pi * i / n), (v0 + v1) / 2 + (v1 - v0) / 2 * math.sin(2 * math.pi * i / n)) for i in range(n)]
    k._sheet("Pad_Top", pts, [tuple(range(n))], k.m["prints"], [uv])


def felt_box(k, x0, x1, z, label):
    m = k.m
    y0, y1, h = Y0 + 0.018, Y1 - 0.030, 0.205
    k.block("Box_Body", x0, x1, y0, y1, z, z + h - 0.034, m["felt"], bevel=0.007, segments=2)
    k.block("Box_Lid", x0 - 0.003, x1 + 0.003, y0 - 0.003, y1 + 0.003, z + h - 0.032, z + h, m["felt"], bevel=0.007, segments=2)
    mid = (x0 + x1) / 2
    k.block("Box_Tab", mid - 0.014, mid + 0.014, y0 - 0.0062, y0 - 0.0028, z + h - 0.075, z + h - 0.012, m["leather"], bevel=0.0012)
    k.disc("Box_Rivet", 0.0048, 0.003, (mid, y0 - 0.0068, z + h - 0.064), m["brass"], axis="Y", sides=18, bevel=0.0008)
    if label:
        k.block("Box_Frame", x0 + 0.022, x0 + 0.074, y0 - 0.0014, y0 + 0.002, z + 0.060, z + 0.092, m["brass"], bevel=0.0008)
        k.block("Box_Card", x0 + 0.026, x0 + 0.070, y0 - 0.0019, y0 + 0.002, z + 0.064, z + 0.088, m["paper"], bevel=0)


def arches(k, at, turn):
    """Nesting wooden arches."""
    k.at(*at, turn=turn)
    colours = ("oak", "cream", "forest", "mint", "terracotta")
    r = 0.112
    for name in colours:
        r_in = r - 0.017
        n = 24
        outer = [(r * math.cos(math.pi * i / n), r * math.sin(math.pi * i / n)) for i in range(n + 1)]
        inner = [(r_in * math.cos(math.pi * i / n), r_in * math.sin(math.pi * i / n)) for i in range(n, -1, -1)]
        wide = 0.044 - (0.112 - r) * 0.05
        k.plate("Arch", outer + inner, wide, k.m[name], at=(0, -wide / 2, 0.0), bevel=0.0012)
        r = r_in - 0.002
    k.world()


def vase_with_branches(k, at):
    rng = random.Random(31)
    x, y, z = at
    k.lathe("Vase_Body", [(0, 0), (0.036, 0), (0.044, 0.006), (0.062, 0.050), (0.066, 0.085), (0.058, 0.125), (0.034, 0.165), (0.0235, 0.190), (0.026, 0.215),
                          (0.0225, 0.216), (0.0195, 0.190), (0.018, 0.150)], k.m["clay"], at=at, sides=40)
    for i in range(6):
        a = i * 1.15 + 0.4
        lean = rng.uniform(0.05, 0.14)
        tall = rng.uniform(0.20, 0.34)
        out = Vector((math.cos(a) * 1.5, math.sin(a) * 0.55, 0))
        pts = [Vector((x, y, z + 0.16)), Vector((x, y, z + 0.215)) + out * 0.012, Vector((x, y, z + 0.215 + tall * 0.5)) + out * lean * 0.45,
               Vector((x, y, z + 0.215 + tall)) + out * lean]
        k.tube("Vase_Branch", pts, [0.0017, 0.0016, 0.0012, 0.0006], k.m["bark"], sides=5, smooth=1, caps=False)
        for j in range(9):
            s = 0.18 + 0.82 * j / 8
            f = 1 + s * 2
            q = min(2, int(f))
            p = pts[q].lerp(pts[q + 1], f - q) if q < 3 else pts[3]
            for side in (-1, 1):
                b = a + side * (1.2 + rng.uniform(-0.5, 0.5))
                size = 0.030 * (1.15 - 0.5 * s)
                tip = p + Vector((math.cos(b) * size, math.sin(b) * size * 0.8, size * rng.uniform(0.2, 0.7)))
                k.leaf("Vase_Leaf", "leaf_heart", p, tip, (0, 0, 1), size * 0.42, k.m["prints"], HEART, droop=0.05, rows=3)


def bowl(k, at):
    k.lathe("Bowl", [(0, 0.0), (0.030, 0.0), (0.034, 0.004), (0.060, 0.020), (0.082, 0.050), (0.0795, 0.051), (0.056, 0.024), (0.030, 0.010), (0, 0.008)], k.m["ceramic"], at=at,
            sides=44)
    for i, (dx, dy, r, mat) in enumerate(((-0.022, -0.010, 0.0235, "oak"), (0.024, 0.006, 0.0215, "forest"), (0.0, 0.028, 0.019, "cream"), (0.004, -0.030, 0.0165, "terracotta"))):
        k.ball("Bowl_Ball", r, k.m[mat], at=(at[0] + dx, at[1] + dy, at[2] + 0.018 + r), sides=20)


def furnish(k):
    m = k.m
    a, b, c, d, top = TOPS[0], TOPS[1], TOPS[2], TOPS[3], TOPS[4] + BOARD
    felt_box(k, 2.746, 2.998, a, True)
    felt_box(k, 3.016, 3.268, a, False)
    arches(k, (3.455, MID_Y + 0.01, a), 8)
    snake_plant(k, (3.745, MID_Y + 0.005, a))
    landing_pad(k, (2.959, Y0 + 0.132, b))
    bookend(k, 3.226, b, 1)
    robot(k, (3.755, MID_Y - 0.035, b), -14)
    bookend(k, 2.958, c, 1)
    bookend(k, books_end(c), c, -1)
    table_lamp(k, (3.600, MID_Y + 0.008, c))
    hourglass(k, (3.782, MID_Y - 0.045, c))
    globe(k, (2.864, MID_Y + 0.004, d))
    bookend(k, 3.262, d, 1)
    bookend(k, books_end(d), d, -1)
    armillary(k, (3.505, MID_Y - 0.005, d))
    succulent(k, (3.690, MID_Y - 0.045, d))
    k.lathe("Jar", [(0, 0), (0.030, 0), (0.034, 0.005), (0.036, 0.040), (0.033, 0.075), (0.022, 0.092), (0.020, 0.104), (0.0225, 0.108), (0.019, 0.108), (0.018, 0.090)],
            m["forest"], at=(3.795, MID_Y + 0.025, d), sides=36)
    trailing_plant(k, (2.875, MID_Y + 0.020, top))
    bowl(k, (3.260, MID_Y + 0.005, top))
    vase_with_branches(k, (3.640, MID_Y + 0.015, top))
    fig_tree(k, (4.215, 2.640, 0.0))


def books_end(z):
    """Right side of the spines that stand together on a board."""
    row = [p for p in books.poses() if abs(p["board"] - z) < 1e-6 and p["pose"] == "spine"]
    last = max(row, key=lambda p: p["foot"][0])
    return last["foot"][0] + last["t"] / 2000 * math.cos(last["tilt"]) + 0.0018


def build(k):
    """Everything on and around the shelf. Returns the books as (pose, object)."""
    carcass(k)
    cabinet(k)
    furnish(k)
    placed = []
    all_books = books.books()
    cells = books.cells(all_books)
    for pose in books.poses():
        placed.append((pose, books.make(k.B, k.coll, pose, cells[pose["id"]], k.m["books"])))
        if pose["easel"]:
            easel(k, pose)
    return placed


def lamps(add, night):
    warm = (1.0, 0.72, 0.44)
    for i, x in enumerate(UPRIGHTS):
        z = TOPS[i + 1] - (BOARD if i < len(TOPS) - 2 else 0) - 0.010
        for j, (a, b) in enumerate(((IN0, x), (x + UPRIGHT, IN1))):
            add(f"Shelf_Light{i}{j}", "AREA", night, ((a + b) / 2, Y0 + 0.029, z), power=1.9 * (b - a), colour=warm,
                size=b - a - 0.04, size_y=0.010, spread=150, aim=((a + b) / 2, Y0 + 0.115, z - 0.30))
    add("Shelf_Lamp", "POINT", night, (3.600, MID_Y + 0.008, TOPS[2] + 0.205), power=1.6, colour=(1.0, 0.63, 0.32), size=0.075)
