"""The On Air corner: a small set for a recording, with a radio beside it (Blender only)."""

import math
import pathlib
import random

import back_textures as T
from mathutils import Vector

WALL_X = 4.489          # just off the end wall
X0, Y1 = 3.28, 1.32     # the riser's open edges
ROUND = 0.42
RISE = 0.122            # top of the oak edge; the felt on it is 2.5 mm thick
FLOOR = RISE + 0.0025
SLAT_X = 4.446          # front of the slats
# The block of three on the slats: the screen as wide as the two frames under it, one gap between all of them.
MIDDLE, TOP = 0.712, 1.850
WIDE, GAP = 0.780, 0.055
BAR, MAT = 0.0145, 0.0180
# Shapes of the pictures: the video, the card of the talk, the cover.
FILM, CARD, MAGAZINE = 16 / 9, 1800 / 945, 1100 / 1424


def hanging():
    """Where each piece hangs, as three.js sees it in objects/back/layout.ts: centre along the wall, height, outer size."""
    border = 2 * (BAR + MAT)
    tall = (WIDE - 2 * BAR) / FILM + 2 * BAR
    low = (WIDE - GAP - 2 * border) / (CARD + MAGAZINE) + border
    talk, cover = ((low - border) * shape + border for shape in (CARD, MAGAZINE))
    z = TOP - tall - GAP - low / 2
    return (
        {"y": MIDDLE, "z": TOP - tall / 2, "w": WIDE, "h": tall},
        {"y": MIDDLE + (WIDE - talk) / 2, "z": z, "w": talk, "h": low},
        {"y": MIDDLE - (WIDE - cover) / 2, "z": z, "w": cover, "h": low},
    )


SCREEN, TALK, COVER = hanging()
# High enough that the prompt over the screen, on arrival, covers no letter.
SIGN = {"z": 2.096, "w": 0.420, "h": 0.148, "off": 0.020, "deep": 0.052}
LIGHT = Vector((3.455, 1.100, 2.300))   # middle of the lantern
AIM = Vector((SLAT_X, MIDDLE, 1.640))
AXIS = (AIM - LIGHT).normalized()
LENS = LIGHT + AXIS * 0.092
SPREAD = 64             # full angle of its cone, degrees: OUTER in objects/back/stage-light.ts
SEAT = Vector((4.105, 0.520, FLOOR))
TRIPOD = Vector((3.655, 1.055, FLOOR))
TECH_ALLEY = pathlib.Path(__file__).resolve().parents[4] / "static" / "img" / "showcase" / "recognition-techalley-2022.jpg"

# What shines here, for back.py. The runtime drives the screen, the sign and the camera's lamp.
EMITTERS = {"LampTally": "lamp"}
# The two frames under the screen come off the wall, each as one thing.
MOVERS = {f"DYN_frame_{dyn}": [f"{area}_{m}" for m in ("FrameBlack", "BackPaper", art)]
          for dyn, area, art in (("techalley", "Cover", "Art_TechAlley"), ("startupweek", "Talk", "Art_StartupWeek"))}


def materials(k):
    """What only this corner is made of."""
    B, m = k.B, k.m
    m["screen"] = B.printed("Art_OnAirScreen", T.OUT / "prints.png", rough=0.62)
    m["cover"] = B.printed("Art_TechAlley", TECH_ALLEY, rough=0.5)
    m["talk"] = B.printed("Art_StartupWeek", T.CARD_PRINT, rough=0.5)
    m["tally"] = B.simple("LampTally", (0.35, 0.03, 0.02), rough=0.3, emit=(1.0, 0.045, 0.02), emit_strength=2.5)
    m["lens_glass"] = B.simple("CamGlass", (0.010, 0.013, 0.018), rough=0.05)


def edge(inset, steps=14):
    """The riser's outline from the end wall along its open side to the window wall, `inset` metres in."""
    r = ROUND - inset
    x0, y1 = X0 + inset, Y1 - inset
    pts = [(WALL_X, y1)]
    pts += [(x0 + r - r * math.sin(a), y1 - r + r * math.cos(a)) for a in (math.pi / 2 * i / steps for i in range(steps + 1))]
    return pts + [(x0, 0.001)]


def riser(k):
    m = k.m
    whole = lambda inset: [(WALL_X, 0.001), *edge(inset)]  # noqa: E731
    k.plate("Stage_Base", whole(0.034), 0.100, m["black"], axes=("x", "y"))
    k.plate("Stage_Edge", whole(0.0), RISE - 0.098, m["oak_long"], at=(0, 0, 0.098), axes=("x", "y"), bevel=0.003)
    k.plate("Stage_Felt", whole(0.030), 0.0035, m["carpet"], at=(0, 0, RISE - 0.001), axes=("x", "y"), bevel=0.0012)
    k.tube("Stage_Strip", [(x, y, 0.0950) for x, y in edge(0.022)], 0.0032, m["strip"], sides=6)
    # Where to stand: before the wall, beside the stool.
    for s in (-1, 1):
        a = math.radians(45 * s + 8)
        c, n = Vector((3.960, 0.800, FLOOR + 0.0004)), Vector((math.cos(a), math.sin(a), 0))
        w = Vector((-n.y, n.x, 0)) * 0.012
        lift = Vector((0, 0, 0.0002 * (s + 1)))
        k._sheet("Stage_Mark", [c - n * 0.075 - w + lift, c + n * 0.075 - w + lift, c + n * 0.075 + w + lift, c - n * 0.075 + w + lift], [(0, 1, 2, 3)],
                 m["tape"], [[(0, 0), (1, 0), (1, 1), (0, 1)]])


def slats(k):
    m = k.m
    y0, y1, z0, z1 = 0.012, 1.318, FLOOR, 2.420
    k.block("Slat_Felt", SLAT_X + 0.022, WALL_X, y0, y1, z0, z1, m["carpet"], bevel=0)
    pitch, wide = 0.0420, 0.0275
    n = int((y1 - y0 - 0.010) / pitch)
    start = (y0 + y1) / 2 - (n - 1) * pitch / 2
    for i in range(n):
        y = start + i * pitch
        k.block("Slat_Oak", SLAT_X, SLAT_X + 0.0225, y - wide / 2, y + wide / 2, z0 + 0.001, z1 - 0.002, m["oak"], bevel=0.0022)
    k.block("Slat_Cap", SLAT_X - 0.003, WALL_X, y0 - 0.002, y1 + 0.004, z1 - 0.002, z1 + 0.014, m["black"], bevel=0.0015)
    k.block("Slat_End", SLAT_X - 0.001, WALL_X, y1 - 0.004, y1 + 0.004, z0, z1, m["black"], bevel=0.0015)


def curtain(k):
    """Heavy green wool on a black rail: the soft side of the corner."""
    m = k.m
    rng = random.Random(4)
    x0, x1, z0, z1 = 3.305, 4.430, FLOOR + 0.006, 2.372
    folds, per = 15, 12
    cols, rows = folds * per, 12
    phase = [rng.uniform(-0.35, 0.35) for _ in range(folds + 2)]
    deep = [rng.uniform(0.75, 1.2) for _ in range(folds + 2)]
    verts, faces, uvs = [], [], []
    for r in range(rows + 1):
        s = (r / rows) ** 0.8
        z = z1 - (z1 - z0) * s
        for c in range(cols + 1):
            u = c / per
            i = int(u)
            f = u - i
            soft = f * f * (3 - 2 * f)
            bend = phase[i] * (1 - soft) + phase[i + 1] * soft
            size = deep[i] * (1 - soft) + deep[i + 1] * soft
            # Tight pleats at the rail that open on the way down.
            depth = (0.016 + 0.019 * s) * size
            a = 2 * math.pi * (u + bend * 0.32 * s)
            x = x0 + (x1 - x0) * c / cols + math.sin(2 * a) * 0.007 * s
            y = 0.066 + depth * math.cos(a) + 0.006 * math.sin(a * 0.5 + 4 * s)
            verts.append((x, y, z + 0.004 * math.cos(a) * s))
    w = cols + 1
    for r in range(rows):
        for c in range(cols):
            a = r * w + c
            faces.append((a, a + w, a + w + 1, a + 1))
            uvs.append([(0, 0), (0, 1), (1, 1), (1, 0)])
    k._sheet("Curtain_Cloth", verts, [f[::-1] for f in faces], m["curtain"], uvs)
    rail = 2.405
    k.tube("Curtain_Rail", [(3.262, 0.066, rail), (SLAT_X - 0.004, 0.066, rail)], 0.0095, m["frame"], sides=14)
    k.ball("Curtain_Knob", 0.0165, m["brass"], at=(3.255, 0.066, rail), sides=20)
    for i in range(folds + 1):
        x = x0 + (x1 - x0) * i / folds
        k.ring("Curtain_Ring", 0.0145, 0.0018, m["brass"], at=(x, 0.066, rail - 0.004), normal=(1, 0.12, 0), steps=18, sides=5)
        k.tube("Curtain_Hook", [(x, 0.066, rail - 0.018), (x, 0.070, z1 - 0.004)], 0.0014, m["brass"], sides=5)
    for x in (3.340, 4.380):
        k.tube("Curtain_Arm", [(x, 0.002, rail + 0.020), (x, 0.050, rail + 0.020), (x, 0.066, rail + 0.010)], 0.005, m["frame"], sides=8, smooth=1)
        k.disc("Curtain_Plate", 0.021, 0.005, (x, 0.0035, rail + 0.020), m["frame"], axis="Y", sides=24)


# ---------------------------------------------------------------- stage light

def stage_light(k):
    """A fresnel lantern on a pipe under the ceiling, with barn doors, aimed at the block on the slats."""
    m = k.m
    ceiling = 2.70
    px, pz = 3.455, 2.490
    k.tube("Pipe", [(px, 0.10, pz), (px, 1.300, pz)], 0.0170, m["black"], sides=18)
    for y in (0.24, 1.225):
        k.tube("Pipe_Drop", [(px, y, pz), (px, y, ceiling)], 0.0065, m["black"], sides=10)
        k.disc("Pipe_Rose", 0.032, 0.012, (px, y, ceiling - 0.006), m["black"], sides=28)
        k.ring("Pipe_Collar", 0.0190, 0.0050, m["black"], at=(px, y, pz), normal=(0, 1, 0), steps=20, sides=6)
    # The yoke hangs level from its clamp, the lantern tilts in it.
    across = AXIS.cross(Vector((0, 0, 1))).normalized()
    hang = Vector((px, LIGHT.y, pz))
    down = LIGHT - hang
    k.block("Lamp_Clamp", px - 0.026, px + 0.026, LIGHT.y - 0.014, LIGHT.y + 0.014, pz - 0.034, pz + 0.026, m["frame"], bevel=0.004)
    k.disc("Lamp_Bolt", 0.0075, 0.024, (px + 0.034, LIGHT.y, pz), m["steel"], axis="X", sides=12)
    arm = 0.100
    yoke = [hang + down * 0.30 + across * arm * s for s in (-0.1, 0.1)]
    side = lambda s: [LIGHT + across * arm * s - AXIS * 0.0, hang + down * 0.42 + across * arm * s, hang + down * 0.30 + across * arm * 0.86 * s]  # noqa: E731
    k.tube("Lamp_Yoke", side(-1) + yoke + side(1)[::-1], 0.0058, m["frame"], sides=8, smooth=1)
    for s in (-1, 1):
        k.tube("Lamp_Knob", [LIGHT + across * s * 0.076, LIGHT + across * s * 0.122], 0.0120, m["frame"], sides=14)
    root = k.at(*LIGHT).root
    root.rotation_euler = AXIS.to_track_quat("-Z", "Y").to_euler()
    r = 0.074
    # Local -Z is where it shines.
    k.lathe("Lamp_Body", [(0, 0.098), (0.030, 0.098), (0.050, 0.092), (0.062, 0.078), (r, 0.060), (r, -0.070), (r + 0.006, -0.074), (r + 0.006, -0.092), (r - 0.004, -0.095),
                          (r - 0.006, -0.082), (r - 0.012, -0.070), (0, -0.070)], m["black"], sides=44)
    for i in range(6):
        k.ring("Lamp_Fin", r + 0.0005, 0.0024, m["black"], at=(0, 0, 0.050 - i * 0.012), steps=44, sides=5)
    lens = [(0, -0.0905)]
    for i in range(1, 7):
        ri = (r - 0.008) * i / 6
        lens += [(ri - 0.0022, -0.0885 - 0.0012 * (i % 2)), (ri, -0.0860)]
    k.lathe("Lamp_Lens", lens, m["lens"], sides=40, angle=20)
    hole = r + 0.002
    k.block("Lamp_Gate", -hole - 0.008, hole + 0.008, -hole - 0.008, -hole + 0.006, -0.100, -0.092, m["black"], bevel=0.001)
    k.block("Lamp_Gate", -hole - 0.008, hole + 0.008, hole - 0.006, hole + 0.008, -0.100, -0.092, m["black"], bevel=0.001)
    k.block("Lamp_Gate", -hole - 0.008, -hole + 0.006, -hole, hole, -0.100, -0.092, m["black"], bevel=0.001)
    k.block("Lamp_Gate", hole - 0.006, hole + 0.008, -hole, hole, -0.100, -0.092, m["black"], bevel=0.001)
    # Barn doors, open by about 35 degrees.
    e, far, out = hole + 0.006, 0.088, 0.058
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        u, v = Vector((dx, dy, 0)), Vector((-dy, dx, 0))
        near_w, far_w = (0.066, 0.088) if dx else (0.078, 0.052)
        p = [u * e - v * near_w + Vector((0, 0, -0.100)), u * e + v * near_w + Vector((0, 0, -0.100)),
             u * (e + out) + v * far_w + Vector((0, 0, -0.100 - far)), u * (e + out) - v * far_w + Vector((0, 0, -0.100 - far))]
        back = [q + u * 0.0016 for q in p]
        k._mesh("Lamp_Door", p + back, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], m["black"], smooth=False)
        k.tube("Lamp_Hinge", [u * e - v * 0.05 + Vector((0, 0, -0.100)), u * e + v * 0.05 + Vector((0, 0, -0.100))], 0.0028, m["steel"], sides=8)
    k.tube("Lamp_Handle", [(-0.030, 0.0, 0.094), (-0.030, 0.0, 0.122), (0.030, 0.0, 0.122), (0.030, 0.0, 0.094)], 0.0042, m["frame"], sides=8, smooth=1)
    k.world()
    tail = LIGHT - AXIS * 0.094
    k.tube("Lamp_Cord", [tail, tail - AXIS * 0.05 + Vector((-0.02, 0.01, 0.0)), hang + Vector((-0.050, 0.045, -0.055)), hang + Vector((-0.020, 0.075, 0.018)), hang + Vector((0, 0.100, 0.022)),
                         hang + Vector((0, 0.125, 0.030)), (px + 0.004, 1.236, 2.60), (px + 0.004, 1.236, ceiling)], 0.0036, m["rubber"], sides=7, smooth=2)


# ---------------------------------------------------------------- the set: stool, slate, camera

def stool(k, at):
    m = k.m
    x, y, z = at
    h = 0.655
    k.lathe("Stool_Seat", [(0, h - 0.004), (0.080, h - 0.002), (0.140, h + 0.003), (0.158, h + 0.001), (0.164, h - 0.008), (0.164, h - 0.024), (0.156, h - 0.033), (0, h - 0.033)],
            m["oak"], at=at, sides=48)
    k.disc("Stool_Plate", 0.085, 0.005, (x, y, z + h - 0.0365), m["frame"], sides=32)
    for i in range(4):
        a = math.radians(45 + 90 * i + 12)
        c, s = math.cos(a), math.sin(a)
        k.tube("Stool_Leg", [(x + 0.070 * c, y + 0.070 * s, z + h - 0.038), (x + 0.178 * c, y + 0.178 * s, z + 0.004)], 0.0088, m["frame"], sides=12)
        k.disc("Stool_Pad", 0.0115, 0.008, (x + 0.178 * c, y + 0.178 * s, z + 0.004), m["rubber"], sides=14)
    k.ring("Stool_Ring", 0.143, 0.0068, m["brass"], at=(x, y, z + 0.225), steps=52, sides=8)
    # A cup of tea for whoever is on.
    cup = (x + 0.045, y + 0.030, z + h - 0.001)
    k.lathe("Cup", [(0, 0), (0.026, 0), (0.031, 0.004), (0.035, 0.030), (0.0360, 0.074), (0.0350, 0.076), (0.0332, 0.074), (0.0325, 0.012), (0, 0.010)], m["mint"], at=cup, sides=36)
    k.lathe("Cup_Tea", [(0, 0.062), (0.0332, 0.062)], m["bark"], at=cup, sides=24)
    k.tube("Cup_Handle", [(cup[0] + 0.033, cup[1], cup[2] + 0.060), (cup[0] + 0.058, cup[1], cup[2] + 0.058), (cup[0] + 0.058, cup[1], cup[2] + 0.024), (cup[0] + 0.033, cup[1], cup[2] + 0.020)],
           0.0042, m["mint"], sides=10, smooth=2)


def slate(k):
    """Two apple boxes against the slats, and the clapper on top."""
    m = k.m
    z = FLOOR
    for i, (y0, y1, h, x0) in enumerate(((0.905, 1.235, 0.100, 4.215), (0.930, 1.215, 0.055, 4.232))):
        k.block("Box_Shell", x0, SLAT_X - 0.004, y0, y1, z, z + h, m["oak_long"], bevel=0.0035)
        k.block("Box_Grip", x0 - 0.0006, x0 + 0.004, (y0 + y1) / 2 - 0.045, (y0 + y1) / 2 + 0.045, z + h * 0.42, z + h * 0.42 + 0.020, m["black"], bevel=0.0002)
        z += h + 0.0004
    # It leans on the wall: the local plane is Y and Z, its face looks to -X.
    w, h, lean = 0.215, 0.165, 13
    k.at(4.385, 1.080, z + 0.001, turn=-7, tilt=(0, lean))
    k.block("Slate_Board", 0, 0.006, -w / 2, w / 2, 0.0, h, m["black"], bevel=0.001)
    k.picture("Slate_Print", "slate", [(-0.0004, w / 2 - 0.003, 0.003), (-0.0004, -w / 2 + 0.003, 0.003), (-0.0004, -w / 2 + 0.003, h - 0.002), (-0.0004, w / 2 - 0.003, h - 0.002)],
              m["prints"])
    # The two sticks, the upper one open. Slanted bars of paint on both.
    tall = 0.024
    for part, tip in ((0, 0.0), (1, math.radians(14))):
        c, s = math.cos(tip), math.sin(tip)
        put = lambda along, up, x: Vector((x, w / 2 - along * c + up * s, h + 0.0015 + part * (tall + 0.0015) + along * s + up * c))  # noqa: E731,B023
        k._mesh("Slate_Stick", [put(a, u, x) for x in (-0.002, 0.008) for a, u in ((0, 0), (w, 0), (w, tall), (0, tall))],
                [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], m["black"], smooth=False)
        slant = tall if part else -tall
        for i in range(5):
            a = 0.012 + i * 0.043
            lo, hi = (a, a + slant) if part else (a - slant * 0.0 + tall, a)
            k._mesh("Slate_Stripe", [put(lo, 0.0006, -0.0024), put(lo + 0.020, 0.0006, -0.0024), put(hi + 0.020, tall - 0.0006, -0.0024), put(hi, tall - 0.0006, -0.0024)],
                    [(0, 1, 2, 3)], m["paper"], smooth=False)
    k.disc("Slate_Pin", 0.0055, 0.013, (0.003, w / 2 - 0.010, h + tall * 0.6), m["brass"], axis="X", sides=18)
    k.world()


def film_camera(k):
    """A small film camera on a tripod at the corner of the riser. It looks at whoever sits on the stool."""
    m = k.m
    x, y, z = TRIPOD
    hub = z + 0.905
    # Legs: the wide part, the lock, the thin part, a rubber foot. None of them stands on the round edge.
    for a in (math.radians(d) for d in (-48, 72, 192)):
        out = Vector((math.cos(a), math.sin(a), 0))
        top, foot = Vector((x, y, hub - 0.020)) + out * 0.030, Vector((x, y, z + 0.012)) + out * 0.222
        knee = top.lerp(foot, 0.56)
        k.tube("Tri_LegHigh", [top, knee], [0.0125, 0.0115], m["frame"], sides=14)
        k.tube("Tri_Lock", [knee - (foot - top).normalized() * 0.018, knee + (foot - top).normalized() * 0.014], 0.0150, m["clay"], sides=16)
        k.tube("Tri_LegLow", [knee, foot], 0.0080, m["steel"], sides=12)
        k.ball("Tri_Foot", 0.0135, m["rubber"], at=tuple(foot - Vector((0, 0, 0.001))), sides=14, scale=(1, 1, 0.85))
        k.tube("Tri_Brace", [Vector((x, y, hub - 0.400)) + out * 0.013, top.lerp(foot, 0.52)], 0.0042, m["steel"], sides=8)
    k.lathe("Tri_Hub", [(0, -0.045), (0.024, -0.045), (0.040, -0.034), (0.042, -0.004), (0.030, 0.006), (0, 0.006)], m["frame"], at=(x, y, hub), sides=32)
    k.tube("Tri_Column", [(x, y, hub - 0.420), (x, y, hub + 0.085)], 0.0105, m["steel"], sides=18)
    k.disc("Tri_Collar", 0.0170, 0.020, (x, y, hub + 0.012), m["clay"], sides=24)
    k.disc("Tri_Hook", 0.0140, 0.018, (x, y, hub - 0.420), m["frame"], sides=20)
    # The head turns to the seat, at the height of a face.
    face = SEAT + Vector((0, 0, 1.130))
    eye = Vector((x, y, hub + 0.180))
    to = face - eye
    turn = math.degrees(math.atan2(to.y, to.x)) + 90
    k.lathe("Tri_Bowl", [(0, 0.078), (0.030, 0.078), (0.034, 0.086), (0.034, 0.106), (0.026, 0.116), (0, 0.116)], m["clay"], at=(x, y, hub), sides=32)
    k.at(x, y, hub + 0.116, turn=turn, tilt=(-math.degrees(math.atan2(to.z, math.hypot(to.x, to.y))), 0))
    k.block("Tri_Plate", -0.030, 0.030, -0.052, 0.052, 0.000, 0.016, m["frame"], bevel=0.003)
    k.tube("Tri_Pan", [(0.026, 0.030, 0.004), (0.048, 0.066, -0.012), (0.070, 0.150, -0.092)], 0.0048, m["steel"], sides=10, smooth=1)
    k.tube("Tri_Grip", [(0.0655, 0.132, -0.075), (0.0790, 0.184, -0.1245)], 0.0105, m["rubber"], sides=14)
    camera(k, 0.016)
    k.world()
    # Its lead: down the leg to the back, over the felt, behind the radio's table.
    low = FLOOR + 0.0036
    a = math.radians(192)
    leg = lambda s: Vector((x, y, hub - 0.020)).lerp(Vector((x + 0.222 * math.cos(a), y + 0.222 * math.sin(a), low)), s) + Vector((0.010, -0.016, 0))  # noqa: E731
    pts = [Vector((x - 0.030, y + 0.050, hub + 0.150)), Vector((x - 0.070, y + 0.040, hub + 0.050)), leg(0.12), leg(0.45), leg(0.86), Vector((x - 0.170, y - 0.120, low))]
    cx, cy = 3.640, 0.690
    for i in range(20):
        b = math.radians(150 + 34 * i)
        r = 0.084 + 0.010 * math.sin(i * 1.1)
        pts.append(Vector((cx + r * math.cos(b), cy + r * 0.82 * math.sin(b), low + 0.0018 * (i // 11))))
    pts += [Vector((3.760, 0.560, low)), Vector((3.905, 0.440, low)), Vector((3.905, 0.250, low)), Vector((3.890, 0.150, low))]
    k.tube("Tri_Lead", pts, 0.0032, m["rubber"], sides=7, smooth=2)


def camera(k, z):
    """The camera itself. It looks along local -Y; z is its foot."""
    m = k.m
    k.block("Cam_Body", -0.052, 0.052, -0.030, 0.062, z, z + 0.086, m["clay"], bevel=0.006, segments=2)
    k.block("Cam_Side", 0.0515, 0.0545, -0.018, 0.050, z + 0.012, z + 0.074, m["black"], bevel=0.0012)
    for i in range(5):
        k.block("Cam_Vent", 0.0542, 0.0552, -0.012 + i * 0.006, -0.0095 + i * 0.006, z + 0.040, z + 0.068, m["steel"], bevel=0.0002)
    k.block("Cam_Grip", -0.076, -0.050, -0.040, 0.020, z + 0.004, z + 0.070, m["black"], bevel=0.009, segments=2)
    k.disc("Cam_Button", 0.0075, 0.006, (-0.063, -0.026, z + 0.072), m["tally"], sides=20)
    k.block("Cam_Battery", -0.034, 0.034, 0.060, 0.094, z + 0.012, z + 0.078, m["black"], bevel=0.004, segments=2)
    # The lens: barrel, two ribbed rings, a mint line, the hood and the glass.
    mid = z + 0.044

    def ring(name, r0, r1, y0, y1, mat, sides=40):
        k.tube(name, [(0, y0, mid), (0, y1, mid)], [r0, r1], mat, sides=sides)
    ring("Cam_Mount", 0.0335, 0.0335, -0.028, -0.036, m["steel"])
    ring("Cam_Barrel", 0.0300, 0.0300, -0.034, -0.108, m["black"])
    ring("Cam_Focus", 0.0335, 0.0335, -0.050, -0.066, m["clay"])
    ring("Cam_Zoom", 0.0345, 0.0345, -0.076, -0.094, m["clay"])
    for ridge in range(30):
        b = 2 * math.pi * ridge / 30
        c, s = math.cos(b), math.sin(b)
        k.tube("Cam_Rib", [(0.0336 * c, -0.0515, mid + 0.0336 * s), (0.0336 * c, -0.0645, mid + 0.0336 * s)], 0.0010, m["black"], sides=4)
    ring("Cam_Line", 0.0306, 0.0306, -0.0990, -0.1015, m["mint"])
    hood = [(0.0300, -0.104), (0.0400, -0.112), (0.0425, -0.142), (0.0400, -0.142), (0.0372, -0.114), (0.0, -0.110)]
    n = 44
    verts = [(r * math.cos(2 * math.pi * j / n), yy, mid + r * math.sin(2 * math.pi * j / n)) for r, yy in hood[:-1] for j in range(n)]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(hood) - 2) for j in range(n)]
    k._mesh("Cam_Hood", verts, faces, m["black"], angle=35)
    bowl = [(0.0, -0.1185), (0.012, -0.1178), (0.024, -0.1155), (0.0365, -0.1125)]
    verts = [(r * math.cos(2 * math.pi * j / n), yy, mid + r * math.sin(2 * math.pi * j / n)) for r, yy in bowl[1:] for j in range(n)] + [(0, bowl[0][1], mid)]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(2) for j in range(n)]
    faces += [(len(verts) - 1, (j + 1) % n, j) for j in range(n)]
    k._mesh("Cam_Glass", verts, faces, m["lens_glass"], angle=80)
    # The handle over it, the small screen that folds out to the side, and its lamps, front and back.
    top = z + 0.086
    k.tube("Cam_Handle", [(0, 0.050, top - 0.002), (0, 0.046, top + 0.036), (0, 0.022, top + 0.044), (0, -0.044, top + 0.044)], 0.0085, m["black"], sides=14, smooth=1)
    k.tube("Cam_HandleWrap", [(0, 0.012, top + 0.044), (0, -0.032, top + 0.044)], 0.0100, m["leather"], sides=16)
    k.disc("Cam_Hinge", 0.0065, 0.018, (0.056, -0.020, z + 0.070), m["steel"], axis="X", sides=16)
    k.block("Cam_Finder", 0.066, 0.166, -0.0260, -0.0170, z + 0.026, z + 0.094, m["black"], bevel=0.003)
    k.block("Cam_FinderGlass", 0.071, 0.161, -0.0172, -0.0164, z + 0.032, z + 0.088, m["lens_glass"], bevel=0.0002)
    k.block("Cam_TallyFront", 0.030, 0.046, -0.0312, -0.0290, z + 0.074, z + 0.080, m["tally"], bevel=0.0006)
    k.disc("Cam_TallyBack", 0.0052, 0.0030, (0.0425, 0.0632, z + 0.072), m["tally"], axis="Y", sides=18, bevel=0.0008)


# ---------------------------------------------------------------- the three pieces and the sign

def flat(p, out, grow=0.0):
    """The corners of a piece, `grow` larger on each side, on a plane `out` metres before the slats, as the room sees it."""
    hw, hh = p["w"] / 2 + grow, p["h"] / 2 + grow
    return [(SLAT_X - out, p["y"] + s * hw, p["z"] + t * hh) for s, t in ((1, -1), (-1, -1), (-1, 1), (1, 1))]


def rim(k, name, p, back, lip=0.002, deep=0.030):
    """The black frame around a piece: one mesh with mitred corners, so that no joint draws a line."""
    side = [(0, back), (0, deep - lip), (-lip, deep), (lip - BAR, deep), (-BAR, deep - lip), (-BAR, back)]
    n = len(side)
    verts = [v for grow, out in side for v in flat(p, out, grow)]
    faces = [(i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) % n * 4 + (j + 1) % 4, (i + 1) % n * 4 + j) for i in range(n) for j in range(4)]
    k._mesh(name, verts, faces, k.m["frame"], smooth=False)


def screen(k):
    """A flat screen with the still of the video."""
    m, y, z, hw, hh = k.m, SCREEN["y"], SCREEN["z"], SCREEN["w"] / 2 - BAR / 2, SCREEN["h"] / 2 - BAR / 2
    rim(k, "Screen_Rim", SCREEN, back=0.008)
    k.block("Screen_Back", SLAT_X - 0.024, SLAT_X - 0.009, y - hw, y + hw, z - hh, z + hh, m["black"], bevel=0)
    k.block("Screen_Mount", SLAT_X - 0.010, SLAT_X, y - 0.09, y + 0.09, z - 0.07, z + 0.07, m["black"], bevel=0)
    k.picture("Screen_Face", "video", flat(SCREEN, 0.0272, -BAR), m["screen"])


def frame(k, area, p, art):
    """A picture in a white mat. All of it hangs on one hook, which stays on the wall."""
    m, y, top = k.m, p["y"], p["z"] + p["h"] / 2
    k.tube("Hook", [(SLAT_X + 0.002, y, top - 0.050), (SLAT_X - 0.006, y, top - 0.052), (SLAT_X - 0.0075, y, top - 0.045)], 0.0016, m["brass"], sides=8, smooth=1)
    k.disc("Hook_Plate", 0.0070, 0.0016, (SLAT_X - 0.0006, y, top - 0.044), m["brass"], axis="X", sides=20, bevel=0.0004)
    keep, k.area = k.area, area
    rim(k, "Frame_Rim", p, back=0.004)
    hw, hh = p["w"] / 2 - 0.006, p["h"] / 2 - 0.006
    k.block("Frame_Back", SLAT_X - 0.013, SLAT_X - 0.009, y - hw, y + hw, p["z"] - hh, p["z"] + hh, m["frame"], bevel=0)
    # The mat ends where the frame and the picture begin: a texel of the light map under one of them would be black,
    # and its dark would show beside the edge.
    out = 0.0205
    k._sheet("Frame_Mat", flat(p, out, -BAR) + flat(p, out, -BAR - MAT), [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], m["paper"], [[(0, 0)] * 4] * 4)
    k._sheet("Frame_Art", flat(p, out, -BAR - MAT), [(0, 1, 2, 3)], art, [[(0, 0), (1, 0), (1, 1), (0, 1)]])
    k.area = keep


def on_air(k):
    """A light box on two brackets, off the wall by a finger, so that its light runs over the slats."""
    m, y, z, w, h = k.m, MIDDLE, SIGN["z"], SIGN["w"], SIGN["h"]
    x1 = SLAT_X - SIGN["off"]
    x0 = x1 - SIGN["deep"]
    lip, rim = 0.006, 0.0085
    k.block("Sign_Case", x0 + lip, x1, y - w / 2, y + w / 2, z - h / 2, z + h / 2, m["black"], bevel=0.004, segments=2)
    for tag, y0, y1, z0, z1 in (("T", -w / 2, w / 2, h / 2 - rim, h / 2), ("B", -w / 2, w / 2, -h / 2, -h / 2 + rim), ("L", -w / 2, -w / 2 + rim, -h / 2 + rim, h / 2 - rim), ("R", w / 2 - rim, w / 2, -h / 2 + rim, h / 2 - rim)):
        k.block(f"Sign_Rim{tag}", x0, x0 + lip + 0.004, y + y0, y + y1, z + z0, z + z1, m["frame"], bevel=0.0018)
    px, hw, hh = x0 + lip - 0.0008, w / 2 - rim + 0.001, h / 2 - rim + 0.001
    k._sheet("Sign_Face", [(px, y + hw, z - hh), (px, y - hw, z - hh), (px, y - hw, z + hh), (px, y + hw, z + hh)], [(0, 1, 2, 3)], m["sign"],
             [[(0, 0), (1, 0), (1, 1), (0, 1)]])
    for s in (-1, 1):
        k.block("Sign_Bracket", x1 - 0.004, SLAT_X + 0.001, y + s * 0.140 - 0.013, y + s * 0.140 + 0.013, z - 0.034, z + 0.034, m["frame"], bevel=0.0015)
        for sz in (-1, 1):
            k.disc("Sign_Screw", 0.0042, 0.0022, (x0 - 0.0006, y + s * (w / 2 - 0.0043), z + sz * (h / 2 - 0.0043)), m["frame"], axis="X", sides=12, bevel=0.0004)
        # Slots that let the warm air out.
        for i in range(5):
            k.block("Sign_Vent", x0 + 0.018 + i * 0.0052, x0 + 0.0205 + i * 0.0052, y + s * 0.110 - 0.036, y + s * 0.110 + 0.036, z + h / 2 - 0.0006, z + h / 2 + 0.0006, m["rubber"], bevel=0)
    k.disc("Sign_Gland", 0.0068, 0.012, (x1 - 0.018, y, z + h / 2 + 0.005), m["black"], sides=16)
    k.tube("Sign_Lead", [(x1 - 0.018, y, z + h / 2 + 0.008), (x1 - 0.016, y, z + h / 2 + 0.040), (SLAT_X - 0.0028, y, z + h / 2 + 0.085), (SLAT_X - 0.0028, y, 2.300), (SLAT_X - 0.0028, y, 2.424)],
           0.0026, m["rubber"], sides=8, smooth=1)


# ---------------------------------------------------------------- podcasts

TABLE = (3.345, 3.865, 0.128, 0.408, 0.520)   # x0, x1, y0, y1, height over the riser


def side_table(k):
    m = k.m
    x0, x1, y0, y1, h = TABLE
    z, t = FLOOR, 0.018
    k.block("Table_Top", x0 - 0.004, x1 + 0.004, y0, y1 + 0.004, z + h - t, z + h, m["oak_long"], bevel=0.0025)
    k.block("Table_SideL", x0, x0 + t, y0, y1, z + 0.030, z + h - t, m["oak"], bevel=0.0015)
    k.block("Table_SideR", x1 - t, x1, y0, y1, z + 0.030, z + h - t, m["oak"], bevel=0.0015)
    k.block("Table_Floor", x0 + t, x1 - t, y0, y1 - 0.004, z + 0.032, z + 0.050, m["oak_long"], bevel=0.0015)
    k.block("Table_Shelf", x0 + t, x1 - t, y0, y1 - 0.014, z + 0.292, z + 0.308, m["oak_long"], bevel=0.0015)
    k.block("Table_Back", x0 + t, x1 - t, y0, y0 + 0.006, z + 0.050, z + h - t, m["shelf_back"], bevel=0)
    for x in (x0 + 0.030, x1 - 0.030):
        for y in (y0 + 0.030, y1 - 0.030):
            k.disc("Table_Foot", 0.012, 0.031, (x, y, z + 0.0155), m["brass"], sides=16)
    # Below: a drawer front, and cables that were wound up and put away.
    k.block("Table_Drawer", x0 + t + 0.002, x1 - t - 0.002, y1 - 0.022, y1 - 0.006, z + 0.311, z + h - t - 0.003, m["grey"], bevel=0.002)
    k.disc("Table_Knob", 0.0095, 0.018, ((x0 + x1) / 2, y1 + 0.002, z + 0.406), m["brass"], axis="Y", sides=20, bevel=0.003)
    for i in range(4):
        k.ring("Table_Coil", 0.070 + 0.004 * (i % 2), 0.0036, m["rubber"], at=(x0 + 0.115 + 0.003 * i, (y0 + y1) / 2 + 0.01, z + 0.054 + 0.0068 * i), steps=36, sides=6)
    k.block("Table_Case", x1 - 0.235, x1 - 0.045, y0 + 0.050, y1 - 0.040, z + 0.050, z + 0.170, m["clay"], bevel=0.012, segments=2)
    k.block("Table_CaseSeam", x1 - 0.2358, x1 - 0.0442, y0 + 0.0492, y1 - 0.0392, z + 0.116, z + 0.120, m["steel"], bevel=0.0008)
    k.tube("Table_CaseGrip", [(x1 - 0.175, y1 - 0.040, z + 0.098), (x1 - 0.170, y1 - 0.024, z + 0.098), (x1 - 0.110, y1 - 0.024, z + 0.098), (x1 - 0.105, y1 - 0.040, z + 0.098)],
           0.0052, m["leather"], sides=8, smooth=1)


RADIO = (3.500, 0.262, FLOOR + TABLE[4])


def radio(k):
    """A small wooden radio with a lit dial."""
    m = k.m
    k.at(*RADIO, turn=196)
    w, h, d, lift = 0.250, 0.150, 0.088, 0.008
    f = -d / 2
    k.block("Radio_Case", -w / 2, w / 2, f, d / 2, lift, lift + h, m["oak"], bevel=0.014, segments=3)
    k.block("Radio_Face", -w / 2 + 0.012, w / 2 - 0.012, f - 0.0030, f + 0.004, lift + 0.012, lift + h - 0.012, m["cream"], bevel=0.0022)
    for x in (-w / 2 + 0.030, w / 2 - 0.030):
        for y in (-0.026, 0.026):
            k.disc("Radio_Foot", 0.0075, lift, (x, y, lift / 2), m["rubber"], sides=14)
    # Speaker cloth behind brass bars on the left, the dial and the knobs on the right.
    sx0, sx1, sz0, sz1 = -w / 2 + 0.020, -0.012, lift + 0.021, lift + h - 0.021
    k.block("Radio_Cloth", sx0, sx1, f - 0.0036, f, sz0, sz1, m["felt"], bevel=0.0008)
    for i in range(9):
        z = sz0 + 0.006 + i * (sz1 - sz0 - 0.012) / 8
        k.block("Radio_Bar", sx0 - 0.001, sx1 + 0.001, f - 0.0066, f - 0.0034, z - 0.0017, z + 0.0017, m["brass"], bevel=0.0007)
    dx0, dx1, dz0 = 0.000, 0.104, lift + 0.096
    dz1 = dz0 + (dx1 - dx0) * 120 / 560
    k.block("Radio_Bezel", dx0 - 0.004, dx1 + 0.004, f - 0.0052, f - 0.001, dz0 - 0.004, dz1 + 0.004, m["brass"], bevel=0.0012)
    y = f - 0.0056
    k.picture("Radio_Dial", "dial", [(dx0, y, dz0), (dx1, y, dz0), (dx1, y, dz1), (dx0, y, dz1)], m["dial"])
    for i, r in ((0, 0.0205), (1, 0.0145)):
        cx, cz = 0.026 + i * 0.050, lift + 0.054 - i * 0.004
        k.disc("Radio_KnobRing", r + 0.003, 0.004, (cx, f - 0.0045, cz), m["brass"], axis="Y", sides=36, bevel=0.001)
        k.disc("Radio_Knob", r, 0.015, (cx, f - 0.0120, cz), m["clay"], axis="Y", sides=36, bevel=0.0025)
        a = math.radians(125 - 70 * i)
        k.tube("Radio_Mark", [(cx + r * 0.35 * math.cos(a), f - 0.0197, cz + r * 0.35 * math.sin(a)), (cx + r * 0.86 * math.cos(a), f - 0.0197, cz + r * 0.86 * math.sin(a))], 0.0010, m["cream"],
               sides=5)
    k.tube("Radio_Handle", [(-0.088, 0.004, lift + h - 0.002), (-0.080, 0.004, lift + h + 0.022), (0.0, 0.004, lift + h + 0.028), (0.080, 0.004, lift + h + 0.022), (0.088, 0.004, lift + h - 0.002)],
           0.0058, m["leather"], sides=10, smooth=2)
    for s in (-1, 1):
        k.block("Radio_Lug", s * 0.088 - 0.006, s * 0.088 + 0.006, -0.004, 0.012, lift + h - 0.001, lift + h + 0.006, m["brass"], bevel=0.0012)
    base = Vector((w / 2 - 0.022, d / 2 - 0.016, lift + h))
    tip = base + Vector((0.085, 0.020, 0.215))
    k.ball("Radio_AerialFoot", 0.0065, m["steel"], at=tuple(base), sides=14)
    for i, r in enumerate((0.0027, 0.0021, 0.0015)):
        k.tube("Radio_Aerial", [base.lerp(tip, i / 3), base.lerp(tip, (i + 1) / 3)], r, m["chrome"], sides=8)
    k.ball("Radio_AerialTip", 0.0034, m["chrome"], at=tuple(tip), sides=12)
    k.world()


def headphones(k):
    """Studio headphones on the table beside the radio, lying on their cups."""
    m = k.m
    x0, x1, y0, y1, h = TABLE
    k.at(3.755, 0.268, FLOOR + h, turn=24)
    r = 0.078
    for s in (-1, 1):
        c = (s * r, -0.012, 0.0)
        k.lathe("Phones_Pad", [(0.018, 0.004), (0.022, 0.0005), (0.036, 0.0005), (0.0415, 0.006), (0.0415, 0.014), (0.036, 0.019), (0.0, 0.019)], m["leather"], at=c, sides=32)
        k.lathe("Phones_Cup", [(0.036, 0.018), (0.0395, 0.021), (0.0395, 0.030), (0.034, 0.038), (0.021, 0.0425), (0, 0.0425)], m["clay"], at=c, sides=36)
        k.ring("Phones_Trim", 0.0398, 0.0011, m["brass"], at=(c[0], c[1], 0.0255), steps=40, sides=6)
        k.disc("Phones_Badge", 0.0125, 0.0015, (c[0], c[1], 0.0430), m["mint"], sides=24, bevel=0.0004)
        k.tube("Phones_Fork", [(c[0] + 0.041, c[1], 0.025), (c[0] + 0.036, c[1] + 0.028, 0.026), (c[0], c[1] + 0.044, 0.028), (c[0] - 0.036, c[1] + 0.028, 0.026), (c[0] - 0.041, c[1], 0.025)],
               0.0024, m["steel"], sides=8, smooth=2)
        k.tube("Phones_Slider", [(c[0], c[1] + 0.042, 0.028), (s * 0.0765, 0.058, 0.026)], 0.0034, m["steel"], sides=8)
    band = [(0.0775 * math.cos(a) if abs(math.cos(a)) > 1e-9 else 0.0, 0.050 + 0.082 * math.sin(a), 0.0235 - 0.006 * math.sin(a)) for a in (math.radians(d) for d in range(0, 181, 12))]
    k.tube("Phones_Band", band, 0.0075, m["clay"], sides=12)
    k.tube("Phones_Cushion", [(x * 0.93, 0.050 + (y - 0.050) * 0.93, z - 0.001) for x, y, z in band[3:-3]], 0.0088, m["leather"], sides=12)
    k.world()


def pouf(k, at):
    """A round felt pouf to read on, with a leather grip."""
    m = k.m
    x, y, z = at
    k.lathe("Pouf_Body", [(0, 0.004), (0.196, 0.004), (0.214, 0.012), (0.224, 0.040), (0.230, 0.110), (0.231, 0.210), (0.226, 0.290), (0.214, 0.322), (0.190, 0.338),
                          (0.130, 0.347), (0.060, 0.350), (0, 0.350)], m["felt"], at=at, sides=64, angle=60)
    for zz, r in ((0.030, 0.2225), (0.312, 0.2205)):
        k.ring("Pouf_Piping", r, 0.0030, m["leather"], at=(x, y, z + zz), steps=72, sides=6)
    a = math.radians(-128)
    out, along = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
    c = Vector((x, y, z + 0.232))
    k.tube("Pouf_Grip", [c + out * 0.226 - along * 0.062, c + out * 0.243 - along * 0.048 + Vector((0, 0, -0.004)), c + out * 0.250 + Vector((0, 0, -0.010)),
                         c + out * 0.243 + along * 0.048 + Vector((0, 0, -0.004)), c + out * 0.226 + along * 0.062], 0.0062, m["leather"], sides=10, smooth=2)
    for s in (-1, 1):
        k.disc("Pouf_Rivet", 0.0075, 0.006, tuple(c + out * 0.2285 + along * 0.062 * s), m["brass"], axis="Y", sides=16, bevel=0.0015)


def build(k):
    materials(k)
    riser(k)
    slats(k)
    curtain(k)
    stage_light(k)
    screen(k)
    frame(k, "Talk", TALK, k.m["talk"])
    frame(k, "Cover", COVER, k.m["cover"])
    on_air(k)
    stool(k, tuple(SEAT))
    slate(k)
    film_camera(k)
    side_table(k)
    radio(k)
    headphones(k)
    pouf(k, (4.130, 1.840, 0.0))


def lamps(add, night):
    # The strength of ON_THINGS and IDLE in objects/back/stage-light.ts, as watts: 170 W stood for 5.2 at 0.4.
    key = add("Stage_Key", "SPOT", night, tuple(LENS + AXIS * 0.012), power=62, colour=(1.0, 0.74, 0.46), size=0.045, aim=tuple(AIM))
    key.data.spot_size, key.data.spot_blend = math.radians(SPREAD), 0.45
    warm = (1.0, 0.70, 0.40)
    add("Stage_EdgeFront", "AREA", night, (4.08, Y1 - 0.020, 0.094), power=0.55, colour=warm, size=0.78, size_y=0.008, spread=170, aim=(4.08, Y1 + 0.10, 0.0))
    add("Stage_EdgeSide", "AREA", night, (X0 + 0.020, 0.46, 0.094), power=0.60, colour=warm, size=0.008, size_y=0.88, spread=170, aim=(X0 - 0.10, 0.46, 0.0))
    add("Stage_EdgeRound", "POINT", night, (X0 + ROUND * 0.30 - 0.015, Y1 - ROUND * 0.30 + 0.015, 0.080), power=0.22, colour=warm, size=0.02)
