"""The things people put on a balcony, and a few that only a palm-size visitor finds. `s` holds the small painted
things, `steel` the dark metal, `bulb` everything that burns, `glass` the panes."""

import math

from mathutils import Matrix, Vector

from parts.balcony_kit import at
from parts.balcony_plants import curve


def chair(s, steel, x, y, z, turn):
    """A low chair of round bronze bar with a sling of cloth; +Y of its own frame is the front."""
    m = at(x, y, z, turn)
    w = 0.42
    r = 0.0085
    for side in (-1, 1):
        x0 = side * w / 2
        # One bar makes the runner, the front leg, the arm and the back leg.
        loop = [(0.205, 0.030), (0.205, 0.340), (0.200, 0.395), (0.165, 0.425), (0.05, 0.430), (-0.120, 0.430)]
        steel.tube([(x0, 0.175, r), (x0, 0.198, 0.012), *[(x0, a, b) for a, b in loop]], r, 9, m=m)
        steel.tube([(x0, 0.180, r), (x0, -0.180, r), (x0, -0.204, 0.014), (x0, -0.205, 0.040), (x0, -0.160, 0.280), (x0, -0.150, 0.430), (x0, -0.185, 0.660), (x0, -0.226, 0.850)], r, 9, m=m)
    # No bar across the floor: the ball of the hunt rolls out of the tiny door between the runners.
    for yy, zz in ((0.196, 0.402), (-0.228, 0.856), (-0.148, 0.400)):
        steel.bar((-w / 2 - r, yy, zz), (w / 2 + r, yy, zz), r * 0.9, 9, m=m)
    # The sling: one cloth from the front bar to the top of the back, with a hem round each bar.
    path = curve_flat([(0.206, 0.400), (0.10, 0.392), (-0.03, 0.378), (-0.115, 0.395), (-0.158, 0.480), (-0.190, 0.640), (-0.224, 0.836), (-0.230, 0.866)], 6)
    n = len(path) - 1
    half = w / 2 - 0.016

    def cloth(sign):
        def point(u, v):
            k = min(n - 1, int(v * n))
            t = v * n - k
            a, b = path[k], path[k + 1]
            yy, zz = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            sag = 0.010 * (1 - (2 * u - 1) ** 2) * math.sin(math.pi * min(1, v * 1.02))
            return ((u - 0.5) * 2 * half * sign, yy - sag * 0.5 - 0.0016 * sign * 0.4, zz - sag + 0.0016 * sign)
        return point
    for sign in (1, -1):
        s.sheet(cloth(sign), 10, n, "cushion", m)
    # A soft pad on the seat, which follows the sag of the cloth.
    puff, hx, hy = 0.022, 0.170, 0.150

    def seat(xx, yy):
        k = next(k for k in range(n) if path[k + 1][0] <= yy)
        t = (path[k][0] - yy) / (path[k][0] - path[k + 1][0])
        return path[k][1] + (path[k + 1][1] - path[k][1]) * t - 0.010 * (1 - (xx / half) ** 2) * math.sin(math.pi * min(1, (k + t) / n * 1.02))

    def soft(sign):
        def point(u, v):
            a, b = u * 2 - 1, v * 2 - 1
            edge = ((1 - abs(a) ** 3.2) * (1 - abs(b) ** 3.2)) ** 0.5
            xx, yy = a * hx * sign, 0.045 + b * hy
            return (xx, yy, seat(xx, yy) + 0.0075 + (edge * puff * 1.6 if sign > 0 else 0))
        return point
    for sign in (1, -1):
        s.sheet(soft(sign), 12, 12, "cushion", m)
    # Blanket over the back, longer behind, with a fringe.
    top, width = 0.866, 0.27

    def drape(u, v):
        a = (u - 0.42) * width
        length = v * 0.62 - 0.24
        wave = 0.007 * math.sin(u * 17 + v * 2) * min(1.0, abs(length) * 9)
        back = -0.229
        if abs(length) < 0.024:
            t = length / 0.024 * math.pi / 2
            return (a, back - math.sin(t) * 0.0135 + wave * 0.2, top - 0.012 + math.cos(t) * 0.0135)
        fall = abs(length) - 0.024
        if length > 0:
            return (a + wave * 0.5, back - 0.0135 + fall * 0.02 + wave - 0.002, top - 0.012 - fall)
        return (a, back + 0.0145 + fall * 0.21 + wave * 0.6, top - 0.012 - fall)
    s.sheet(lambda u, v: drape(1 - u, v), 14, 34, "blanket", m)
    for i in range(23):
        for v, fall in ((0.0, 0.026), (1.0, 0.030)):
            p = Vector(drape(i / 22, v))
            s.tube([p, p + Vector((0.002 * math.sin(i * 2.1), 0.001, -fall))], 0.0011, 3, "cream", r_end=0.0016, m=m, caps=False)


def table(stone, steel, x, y, z):
    """A round slab of travertine on a fluted bronze column. Returns the height of its top."""
    h = 0.655
    m = at(x, y, z, 14)
    stone.lathe([(0, h - 0.024), (0.222, h - 0.024), (0.2285, h - 0.021), (0.232, h - 0.015), (0.232, h - 0.008), (0.2295, h - 0.0025), (0.225, h - 0.001), (0, h - 0.001)], m, 64, sharp=50)
    steel.lathe([(0, 0), (0.146, 0), (0.150, 0.004), (0.150, 0.010), (0.146, 0.014), (0.052, 0.017), (0.046, 0.022), (0.034, 0.0235)], m, 48, sharp=50)
    steel.lathe([(0.030, 0.016), (0.030, h - 0.030)], m, 24)
    for i in range(16):
        a = 2 * math.pi * i / 16
        steel.bar((0.033 * math.cos(a), 0.033 * math.sin(a), 0.018), (0.033 * math.cos(a), 0.033 * math.sin(a), h - 0.034), 0.0062, 7, caps=False, m=m)
    steel.lathe([(0.036, h - 0.037), (0.100, h - 0.030), (0.100, h - 0.024), (0, h - 0.024)], m, 40, sharp=50)
    return z + h - 0.001


def curve_flat(points, per=5):
    """A smooth line through (r, z) points (Catmull-Rom)."""
    p = [Vector((*q, 0)) for q in points]
    p = [p[0], *p, p[-1]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for k in range(per):
            t = k / per
            v = 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            out.append((v.x, v.y))
    return [*out, tuple(points[-1])]


def lantern(steel, s, bulb, glass, x, y, z, turn=20):
    """A square storm lantern with a candle. The flame is in `bulb`, so that the page can put it out."""
    m = at(x, y, z, turn)
    w, h = 0.112, 0.168
    steel.box((w + 0.016, w + 0.016, 0.010), m @ at(0, 0, 0.011), 0.003, 2)
    for i in range(4):
        cx, cy = ((-1, -1), (1, -1), (1, 1), (-1, 1))[i]
        steel.ball(0.007, m @ at(cx * w * 0.42, cy * w * 0.42, 0.0065), None, 10, 8)
        steel.box((0.0085, 0.0085, h), m @ at(cx * w * 0.47, cy * w * 0.47, 0.016 + h / 2), 0.0015, 1)
        side = m @ Matrix.Rotation(i * math.pi / 2, 4, "Z")
        steel.box((w * 0.90, 0.0055, 0.007), side @ at(0, w * 0.47, 0.0195), 0.001, 1)
        steel.box((w * 0.90, 0.0055, 0.007), side @ at(0, w * 0.47, 0.016 + h - 0.0035), 0.001, 1)
        glass.box((w * 0.86, 0.0016, h - 0.014), side @ at(0, w * 0.468, 0.016 + h / 2), 0, 1)
    roof = m @ Matrix.Rotation(math.pi / 4, 4, "Z")
    top = 0.016 + h
    k = math.sqrt(2)
    outline = [((w + 0.024) / 2 * k, top), ((w + 0.024) / 2 * k, top + 0.006), (w * 0.27 * k, top + 0.034), (w * 0.27 * k, top + 0.050)]
    steel.lathe([(0.001, top), *outline[:1]], roof, 4, sharp=5)
    steel.lathe(outline[:2], roof, 4, sharp=5)
    steel.lathe(outline[1:3], roof, 4, sharp=5)
    steel.lathe(outline[2:], roof, 4, sharp=5)
    steel.box((w * 0.68, w * 0.68, 0.006), m @ at(0, 0, top + 0.052), 0.002, 1)
    for i in range(4):
        side = m @ Matrix.Rotation(i * math.pi / 2, 4, "Z")
        for dx in (-0.016, 0, 0.016):
            s.box((0.006, 0.0008, 0.010), side @ at(dx, w * 0.27 + 0.0003, top + 0.042), 0, 1, "soil")
    # The ring leans on its eye in the middle of the cap.
    cap = m @ at(0, 0, top + 0.055)
    steel.lathe([(0.0095, 0), (0.0085, 0.0040), (0.0045, 0.0062), (0, 0.0066)], cap, 14)
    ring = [(0.030 * math.cos(a), 0, 0.0300 + 0.030 * math.sin(a)) for a in (i * math.pi / 14 for i in range(28))]
    steel.tube(ring, 0.0026, 7, m=cap @ at(0, 0, 0.0040, 0, 14), closed=True)
    # The candle, a little burned down on one side.
    s.lathe([(0.0265, 0), (0.0275, 0.004), (0.0275, 0.066), (0.0255, 0.0705), (0.018, 0.0685), (0, 0.064)], m @ at(0, 0, 0.016), 28, "cream")
    s.tube([(0.0275, 0.004, 0.066), (0.0292, 0.004, 0.050), (0.0290, 0.005, 0.034)], 0.0030, 6, "cream", m=m @ at(0, 0, 0.016), r_end=0.0040)
    s.tube([(0, 0, 0.079), (0.0008, 0, 0.087), (0.002, 0, 0.092)], 0.0010, 5, "soil", m=m)
    bulb.lathe([(0, 0), (0.0042, 0.003), (0.0066, 0.010), (0.0058, 0.019), (0.0030, 0.030), (0, 0.041)], m @ at(0.001, 0, 0.0865), 14, sharp=180)
    return m @ Vector((0, 0, 0.105))


def mug(s, x, y, z, turn):
    m = at(x, y, z - 0.0022, turn)
    s.lathe([(0, 0.002), (0.036, 0.002), (0.056, 0.0075), (0.066, 0.0125), (0.0665, 0.0145), (0.056, 0.011), (0.034, 0.0065), (0, 0.0062)], m, 40, "cream", sharp=60)
    u = m @ at(0, 0, 0.006)
    s.lathe([(0, 0), (0.024, 0), (0.0285, 0.004), (0.0375, 0.030), (0.0400, 0.070), (0.0400, 0.080), (0.0385, 0.082), (0.0370, 0.080), (0.0366, 0.062)], u, 36, "glaze", sharp=70)
    s.lathe([(0.0370, 0.066), (0.0, 0.0655)], u, 24, "soil", sharp=180)
    s.tube([(0.0385, 0, 0.066), (0.052, 0, 0.069), (0.063, 0, 0.056), (0.061, 0, 0.036), (0.047, 0, 0.022), (0.0365, 0, 0.022)], 0.0044, 8, "glaze", m=u)
    s.tube([(0.052, 0.020, 0.0145), (0.012, 0.055, 0.0150), (-0.030, 0.0575, 0.0165)], 0.0014, 5, "brass", m=m)
    s.lathe([(0, -0.002), (0.006, -0.0005), (0.0072, 0.001)], m @ at(0.055, 0.0165, 0.0155), 12, "brass", sharp=180)


def closed_book(s, x, y, z, turn):
    m = at(x, y, z, turn)
    w, d, t = 0.126, 0.188, 0.019
    for zz in (0.0010, t - 0.0012):
        s.box((w - 0.0020, d, 0.0022), m @ at(0.0010, 0, zz), 0.0008, 1, "book")
    s.box((0.0026, d - 0.0010, t - 0.0008), m @ at(-w / 2 + 0.0013, 0, t / 2), 0.001, 1, "book")
    s.box((w - 0.007, d - 0.008, t - 0.005), m @ at(-0.0005, 0, t / 2), 0.0006, 1, "cream")
    s.strip([(0.012, d / 2 - 0.02, t / 2), (0.014, d / 2 + 0.002, t / 2), (0.018, d / 2 + 0.016, 0.004), (0.022, d / 2 + 0.034, 0.0008)], (0.005,) * 4, "door", m=m)


def boat(s, x, y, z, turn):
    """A folded paper boat, afloat on the wet edge of the floor."""
    m = at(x, y, z, turn, 0, 3)
    long, wide, high = 0.052, 0.020, 0.024
    keel, rim = 0.0015, high

    def tri(a, b, c, uv=((0.1, 0.1), (0.9, 0.1), (0.5, 0.9))):
        from parts.balcony_kit import cell
        a, b, c = Vector(a), Vector(b), Vector(c)
        n = (b - a).cross(c - a).normalized()
        s.add([a, b, c], [n] * 3, [(0, 1, 2)], [cell("cream", *q) for q in uv], m)
    for side in (-1, 1):
        bow, stern = (long, 0, rim + 0.006), (-long, 0, rim + 0.006)
        low0, low1 = (long * 0.55, 0, keel), (-long * 0.55, 0, keel)
        edge0, edge1 = (long * 0.35, side * wide, rim * 0.92), (-long * 0.35, side * wide, rim * 0.92)
        for f in ((bow, low0, edge0), (edge0, low0, low1), (edge0, low1, edge1), (edge1, low1, stern)):
            tri(*f)
        fold0, fold1 = (long * 0.35, side * wide * 0.96, rim * 0.90), (-long * 0.35, side * wide * 0.96, rim * 0.90)
        tri((0, side * 0.0012, high * 1.95), fold0, fold1)


# The tiny door. src/components/OfficeWorld/objects/balcony/tiny-door-plan.ts repeats these sizes, and the hunt rolls
# its ball over the sill (hunt/door.ts): change them together. `out` counts from the plane of the window, toward the city.
DOOR = {
    "x": 2.664, "half": 0.039, "high": 0.124,   # the clear opening, from the top of the sill
    "sill": 0.008, "edge": 0.246,               # height of the step over the deck, and its front
    "leaf": 0.0425, "back": 0.1955, "face": 0.2005,
}
SPRING = DOOR["high"] - DOOR["half"]
PLINTH = 0.206
# Half of the hole in the wall; the frame covers its edge.
HOLE_HALF = 0.046


def over_arch(radius, foot=0.0, steps=16):
    """The outline of an opening from its left foot to its right one: middle and outward direction of each point."""
    arc = [(0.0, SPRING, math.cos(a), math.sin(a)) for a in (math.pi * (1 - i / steps) for i in range(steps + 1))]
    return [(cx + nx * radius, cz + nz * radius, nx, nz) for cx, cz, nx, nz in [(0.0, foot, -1.0, 0.0), *arc, (0.0, foot, 1.0, 0.0)]]


def wall_with_door(brick, x0, x1, z0, z1, y, floor):
    """The face of the wall in one piece, with the hole of the tiny door in it."""
    sill = floor + DOOR["sill"]
    hole = [(DOOR["x"] + x, y, sill + z) for x, z, _, _ in over_arch(HOLE_HALF, z0 - sill)]
    points = [(x1, y, z1), (x0, y, z1), (x0, y, z0), *hole, (x1, y, z0)]
    brick.add(points, [(0, -1, 0)] * len(points), [tuple(range(len(points)))], [(0, 0)] * len(points))


def moulding(s, profile, look, m):
    """A frame that runs over the arch. `profile` is (past the opening, out) from its back edge round the front."""
    from parts.balcony_kit import cell
    half = DOOR["half"]
    for i, ((o0, d0), (o1, d1)) in enumerate(zip(profile, profile[1:])):
        long = math.hypot(o1 - o0, d1 - d0)
        side, front = -(d1 - d0) / long, (o1 - o0) / long
        a, b = over_arch(half + o0, -0.0005), over_arch(half + o1, -0.0005)
        n = len(a)
        verts = [(x, -d0, z) for x, z, _, _ in a] + [(x, -d1, z) for x, z, _, _ in b]
        normals = [(nx * side, -front, nz * side) for _, _, nx, nz in a] * 2
        uvs = [cell(look, (i + e) / len(profile), k / (n - 1)) for e in (0, 1) for k in range(n)]
        s.add(verts, normals, [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)], uvs, m)


def shrink(points, by):
    """A convex outline, counter-clockwise, moved inward."""
    out = []
    for i, p in enumerate(points):
        a, b = Vector(points[i - 1]), Vector(points[(i + 1) % len(points)])
        p = Vector(p)
        before, after = (p - a).normalized(), (b - p).normalized()
        n0, n1 = Vector((before.y, -before.x)), Vector((after.y, -after.x))
        half = (n0 + n1).normalized()
        out.append(tuple(p - half * (by / max(0.3, half.dot(n0)))))
    return out


def board(s, points, back, face, look, uv, m, bevel=0.0007):
    """A flat piece of wood of any convex outline (x, z), with a soft edge all round its front."""
    from parts.balcony_kit import cell
    n = len(points)
    inner = shrink(points, bevel)

    def put(ring, out, normals):
        return [(x, -out, z) for x, z in ring], normals, [cell(look, *uv(x, z)) for x, z in ring]
    for ring, out, normal, order in ((inner, face, (0, -1, 0), 1), (points, back, (0, 1, 0), -1)):
        v, nn, u = put(ring, out, [normal] * n)
        s.add(v, nn, [tuple(range(n))[::order]], u, m)
    for i in range(n):
        j = (i + 1) % n
        e = Vector((points[j][0] - points[i][0], points[j][1] - points[i][1])).normalized()
        side = (e.y, 0, -e.x)
        for a, b, oa, ob, normal in ((points, points, back, face - bevel, side), (points, inner, face - bevel, face, (side[0], -1, side[2]))):
            v = [(a[i][0], -oa, a[i][1]), (a[j][0], -oa, a[j][1]), (b[j][0], -ob, b[j][1]), (b[i][0], -ob, b[i][1])]
            s.add(v, [normal] * 4, [(0, 1, 2, 3)], [cell(look, *uv(x, z)) for x, _, z in v], m)


def tiny_door(steel, s, bulb, leaf, floor):
    """A door for someone smaller than the drone, at the foot of the house wall. `leaf` holds what swings: the page
    turns it, and builds the little room behind it (objects/balcony/tiny-room.ts)."""
    d = DOOR
    m = at(d["x"], 0, floor + d["sill"])
    # The leaf shuts against the shoulder behind the lip, so no light gets round it.
    moulding(s, [(0.005, 0.1865), (0.005, 0.2010), (0.0, 0.2010), (0.0, 0.2092), (0.0010, 0.2104), (0.0026, 0.2104), (0.0034, 0.2132),
                 (0.0044, 0.2140), (0.0080, 0.2140), (0.0098, 0.2124), (0.0105, 0.2100), (0.0105, 0.1893)], "cream", m)
    s.box((0.089, 0.0258, d["sill"] + 0.0010), m @ at(0, -0.1991, 0.0001 - (d["sill"] + 0.002) / 2), 0.0004, 1, "terracotta")
    s.box((0.118, d["edge"] - PLINTH + 0.002, d["sill"] + 0.002), m @ at(0, -(d["edge"] + PLINTH - 0.002) / 2, -(d["sill"] + 0.002) / 2), 0.0022, 3, "terracotta")
    s.box((0.056, 0.024, 0.0014), m @ at(0.003, -0.265, -d["sill"] + 0.0008, 4), 0.0004, 1, "blanket")
    # Two stones that carry the arch, and its keystone.
    s.box((0.0110, 0.0100, 0.0170), m @ at(0, -0.2105, SPRING + d["half"] + 0.0062), 0.0014, 2, "terracotta")
    for side in (-1, 1):
        s.box((0.0125, 0.0070, 0.0085), m @ at(side * 0.0442, -0.2120, 0.0036), 0.0012, 2, "terracotta")

    # Its lamp, as big as a pea, on a bent arm.
    steel.lathe([(0.0042, 0), (0.0040, 0.0012), (0.0012, 0.0018), (0, 0.0018)], m @ at(-0.057, -PLINTH, 0.080) @ Matrix.Rotation(math.pi / 2, 4, "X"), 12)
    steel.tube([(-0.057, -PLINTH, 0.080), (-0.057, -0.2150, 0.0865), (-0.057, -0.2205, 0.0870), (-0.057, -0.2220, 0.0840)], 0.0009, 6, m=m)
    steel.lathe([(0, 0.0082), (0.0022, 0.0076), (0.0066, 0.0040), (0.0064, 0.0034), (0, 0.0050)][::-1], m @ at(-0.057, -0.2220, 0.0755), 16, sharp=60)
    bulb.ball(0.0040, m @ at(-0.057, -0.2220, 0.0760), None, 14, 9)
    # A letter box on a stick, and a pot beside the step.
    s.bar((0.071, -0.236, -d["sill"]), (0.071, -0.236, 0.030), 0.0016, 7, "bark", m=m)
    s.box((0.013, 0.019, 0.012), m @ at(0.071, -0.236, 0.036), 0.004, 3, "paint")
    s.box((0.0011, 0.0016, 0.0100), m @ at(0.0778, -0.2322, 0.0398), 0.0003, 1, "door")
    s.box((0.0012, 0.0062, 0.0034), m @ at(0.0778, -0.2346, 0.0436), 0.0004, 1, "door")
    pot = m @ at(-0.074, -0.232, -d["sill"])
    s.lathe([(0, 0), (0.0062, 0), (0.0086, 0.0105), (0.0096, 0.0105), (0.0098, 0.0135), (0.0084, 0.0135), (0.0078, 0.0115)], pot, 20, "terracotta", sharp=50)
    s.lathe([(0.0082, 0.0118), (0, 0.0124)], pot, 14, "soil", sharp=180)
    for i in range(11):
        s.leaf(pot @ at(0, 0, 0.0120, i * 137.5, 74 - i * 5.2), 0.0135 - i * 0.0004, 0.0052, "leaf" if i % 3 else "pothos", bend=0.15 + i * 0.05)

    # The leaf: five boards, two ledges and a brace behind them, iron and brass before them.
    r, count = d["leaf"], 5
    wide = 2 * r / count
    rise = lambda x: SPRING + math.sqrt(max(0.0, r * r - x * x))  # noqa: E731
    for i in range(count):
        x0, x1 = -r + wide * i + 0.0002, -r + wide * (i + 1) - 0.0002
        tops = [x1 + (x0 - x1) * k / 4 for k in range(5)]
        outline = [(x0, 0.0010), (x1, 0.0010), *[(x, max(SPRING, rise(x))) for x in tops]]
        # The picture of the door has a knob in its last board; every board here takes a clean one.
        strip = (2, 0, 1, 3, 2)[i]
        lift = (0.0, -0.00025, 0.0001, -0.00015, 0.0)[i]
        board(leaf, outline, d["back"], d["face"] + lift, "door",
              lambda x, z, x0=x0, strip=strip: (0.2 * strip + 0.035 + 0.13 * (x - x0) / wide, z / 0.13), m, 0.0009)
    for z in (0.022, 0.080):
        leaf.box((0.068, 0.0030, 0.0100), m @ at(0, -d["back"] + 0.0014, z), 0.0007, 2, "bark")
    brace = math.degrees(math.atan2(0.044, 0.060))
    leaf.box((0.066, 0.0026, 0.0080), m @ at(0, -d["back"] + 0.0012, 0.051, 0, 0, -brace), 0.0006, 1, "bark")
    face = -d["face"]
    for z in (0.022, 0.080):
        leaf.box((0.043, 0.0013, 0.0062), m @ at(-0.0200, face - 0.0004, z), 0.0005, 2, "soil")
        leaf.lathe([(0.0046, 0), (0.0042, 0.0010), (0, 0.0012)], m @ at(0.0030, face, z) @ Matrix.Rotation(math.pi / 2, 4, "X"), 14, "soil")
        for x in (-0.034, -0.0225, -0.011, 0.0030):
            leaf.lathe([(0.0011, 0), (0.0008, 0.0007), (0, 0.0009)], m @ at(x, face - 0.0010, z) @ Matrix.Rotation(math.pi / 2, 4, "X"), 8, "brass")
    front = lambda x, z, out=0.0: m @ at(x, face - out, z) @ Matrix.Rotation(math.pi / 2, 4, "X")  # noqa: E731
    # A round window; the page puts the light of the room in it.
    leaf.lathe([(0.0086, 0), (0.0086, 0.0006), (0, 0.0006)], front(0, 0.1), 24, "soil", sharp=50)
    leaf.lathe([(0.0084, 0.0004), (0.0088, 0.0018), (0.0100, 0.0022), (0.0110, 0.0014), (0.0112, 0)][::-1], front(0, 0.1), 28, "brass", sharp=180)
    for turn in (0, 90):
        leaf.box((0.0174, 0.0008, 0.0008), m @ at(0, face - 0.0014, 0.1, 0, 0, turn), 0.0002, 1, "brass")
    # A ring to knock with, a knob on each side and a plate with the keyhole.
    leaf.lathe([(0.0034, 0), (0.0030, 0.0016), (0.0014, 0.0026), (0, 0.0028)], front(0, 0.0700), 14, "brass", sharp=70)
    leaf.tube([(0.0062 * math.sin(a), face - 0.0019 - 0.0009 * (1 - math.cos(a)) / 2, 0.0640 + 0.0062 * math.cos(a)) for a in (k * math.pi / 12 for k in range(24))],
              0.0010, 7, "brass", m=m, closed=True)
    leaf.lathe([(0.0030, 0), (0.0026, 0.0014), (0, 0.0016)], front(0, 0.0572), 12, "brass", sharp=60)
    leaf.box((0.0066, 0.0010, 0.0170), m @ at(0.0290, face - 0.0003, 0.0490), 0.0004, 2, "brass")
    leaf.box((0.0012, 0.0004, 0.0034), m @ at(0.0290, face - 0.0009, 0.0445), 0, 1, "soil")
    leaf.lathe([(0.0013, 0), (0.0013, 0.0030), (0.0026, 0.0040), (0.0034, 0.0056), (0.0030, 0.0074), (0.0014, 0.0082), (0, 0.0083)], front(0.0290, 0.0530), 16, "brass", sharp=60)
    leaf.ball(0.0028, m @ at(0.0290, -d["back"] + 0.0040, 0.0530), "brass", 12, 8)


def snail(s, x, y, z, turn):
    m = at(x, y, z, turn)
    s.tube([(0, -0.020, 0.0014), (0, -0.010, 0.0024), (0, 0.004, 0.0032), (0, 0.014, 0.0042), (0, 0.019, 0.0078)], 0.0030, 8, "cream", m=m, r_end=0.0024)
    s.lathe([(0, -0.0075), (0.0060, -0.0062), (0.0098, -0.0028), (0.0106, 0.0), (0.0098, 0.0028), (0.0060, 0.0062), (0, 0.0075)],
            m @ at(0, -0.002, 0.0125) @ Matrix.Rotation(math.pi / 2, 4, "Y"), 18, "shell", sharp=180)
    for side in (-1, 1):
        s.tube([(side * 0.0012, 0.0195, 0.0085), (side * 0.0034, 0.0232, 0.0142)], 0.0005, 4, "cream", m=m)
        s.ball(0.0009, m @ at(side * 0.0034, 0.0232, 0.0144), "soil", 6, 5)


def nest(s, p):
    """Twigs in a fork of the tree, with three eggs."""
    m = at(p.x, p.y, p.z, 0)
    import random
    rnd = random.Random(21)
    for i in range(46):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0.022, 0.034)
        z = 0.004 + (r - 0.022) * 0.9 + rnd.uniform(0, 0.006)
        turn = rnd.uniform(0.7, 1.5)
        pts = [(r * math.cos(a + t * turn), r * math.sin(a + t * turn), z + rnd.uniform(-0.002, 0.003)) for t in (0, 0.33, 0.66, 1)]
        s.tube(pts, 0.0010, 3, "brass" if i % 3 else "bark", m=m, caps=False)
    s.lathe([(0, 0.0), (0.020, 0.003), (0.027, 0.012)], m, 14, "bark", sharp=180)
    for i, (ex, ey) in enumerate(((0.008, 0.002), (-0.006, 0.008), (-0.003, -0.009))):
        s.lathe([(0, -0.0085), (0.0052, -0.0055), (0.0068, 0), (0.0050, 0.0062), (0, 0.0108)], m @ at(ex, ey, 0.0078, i * 70, 74), 12, "glaze" if i == 1 else "cream", sharp=180)


def stool(wood, steel, x, y, z):
    """A low step under the window, for whoever climbs out."""
    w, d, h = 0.44, 0.26, 0.27
    boards = 3
    for i in range(boards):
        cy = y - d / 2 + d * (i + 0.5) / boards
        wood.box((w, d / boards - 0.006, 0.020), at(x, cy, z + h - 0.010), 0.0035, 2)
    for side in (-1, 1):
        wood.box((0.020, d - 0.03, h - 0.020), at(x + side * (w / 2 - 0.045), y, z + (h - 0.020) / 2), 0.003, 2)
        for i in range(boards):
            steel.lathe([(0.0042, 0), (0.0035, 0.0012), (0, 0.0015)], at(x + side * (w / 2 - 0.045), y - d / 2 + d * (i + 0.5) / boards, z + h), 10)
    wood.box((w - 0.11, 0.018, 0.045), at(x, y, z + h - 0.055), 0.003, 1)
