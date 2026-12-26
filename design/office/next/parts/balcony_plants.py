"""What grows on the balcony. Each function puts one plant with its pot into `s`, the Shapes of the small things."""

import math
import random

from mathutils import Matrix, Vector

from parts.balcony_kit import at


def facing(p, d, roll=0.0):
    """A frame at p whose +Y looks along d and whose +Z looks as far up as it can."""
    y = Vector(d).normalized()
    x = y.cross(Vector((0, 0, 1)))
    x = x.normalized() if x.length > 1e-3 else Vector((1, 0, 0))
    z = x.cross(y)
    m = Matrix((x, y, z)).transposed().to_4x4()
    return Matrix.Translation(p) @ m @ Matrix.Rotation(roll, 4, "Y")


def curve(a, b, c, n):
    """Points on a bent line from a to c that b pulls at."""
    a, b, c = Vector(a), Vector(b), Vector(c)
    return [a * (1 - t) ** 2 + b * (2 * t * (1 - t)) + c * t * t for t in (i / n for i in range(n + 1))]


def pot(s, m, r, h, look, rim=0.012, steps=32):
    foot = r * 0.72
    s.lathe([(0, 0.004), (foot - 0.006, 0.004), (foot, 0), (foot + 0.004, 0.006), (r * 0.93, h - 0.045), (r * 0.95, h - 0.042),
             (r + rim * 0.4, h - 0.040), (r + rim * 0.5, h - 0.006), (r + rim * 0.2, h), (r - 0.006, h), (r - 0.012, h - 0.008),
             (r - 0.016, h - 0.035)], m, steps, look)
    s.lathe([(r - 0.014, h - 0.030), (r * 0.6, h - 0.024), (0, h - 0.020)], m, 20, "soil", sharp=180)


def tree(s, x, y, z, seed=5):
    """A small olive tree in a pale drum: a leaning trunk, forks and pairs of narrow leaves."""
    rnd = random.Random(seed)
    # A smooth drum that gets a little wider toward its rim.
    s.lathe([(0, 0.004), (0.118, 0.004), (0.122, 0), (0.127, 0.004), (0.151, 0.262), (0.151, 0.268), (0.148, 0.271), (0.139, 0.271), (0.136, 0.268), (0.134, 0.236)],
            at(x, y, z), 44, "cream", sharp=60)
    s.lathe([(0.136, 0.240), (0.08, 0.246), (0, 0.250)], at(x, y, z), 20, "soil", sharp=180)
    base = Vector((x, y, z + 0.24))
    top = base + Vector((0.03, -0.03, 0.52))
    s.tube(curve(base, base + Vector((-0.045, 0.02, 0.28)), top, 10), 0.0135, 9, "bark", r_end=0.0085)
    s.tube(curve(base + Vector((0.012, 0.01, 0)), base + Vector((0.05, -0.02, 0.18)), top + Vector((-0.004, 0.006, -0.14)), 8),
           0.0075, 7, "bark", r_end=0.005)
    nest = None
    for i in range(10):
        a = i * 2.4 + rnd.uniform(-0.3, 0.3)
        up = rnd.uniform(0.18, 0.42)
        out = rnd.uniform(0.13, 0.215)
        start = top + Vector((0, 0, -0.16 * (i % 4) / 3))
        end = start + Vector((math.cos(a) * out, math.sin(a) * out, up))
        bend = start + Vector((math.cos(a) * out * 0.75, math.sin(a) * out * 0.75, up * 0.25))
        twig = curve(start, bend, end, 9)
        s.tube(twig, 0.0058, 6, "bark", r_end=0.0016)
        if i == 2:
            nest = twig[3] + Vector((0, 0, 0.004))
        shoots = [(twig, 3)]
        for k in (3, 4, 5, 6, 7):
            d = (twig[k + 1] - twig[k]).normalized()
            side = Matrix.Rotation(rnd.uniform(0, 6.28), 3, d) @ d.orthogonal().normalized()
            tip = twig[k] + d * 0.05 + side * rnd.uniform(0.05, 0.095) + Vector((0, 0, 0.02))
            shoot = curve(twig[k], twig[k] + d * 0.05, tip, 5)
            s.tube(shoot, 0.0021, 4, "bark", r_end=0.0011, caps=False)
            shoots.append((shoot, 1))
        for line, first in shoots:
            for k in range(first, len(line)):
                d = (line[min(k + 1, len(line) - 1)] - line[k - 1]).normalized()
                turn = rnd.uniform(0, 3.14)
                for half in (0, math.pi):
                    side = Matrix.Rotation(turn + half, 3, d) @ d.orthogonal().normalized()
                    s.leaf(facing(line[k], d * 0.65 + side, rnd.uniform(-0.5, 0.5)), rnd.uniform(0.034, 0.052), rnd.uniform(0.0095, 0.0135),
                           "leaf", bend=rnd.uniform(0.02, 0.18), fold=0.35, wide=0.42)
            s.leaf(facing(line[-1], line[-1] - line[-2]), 0.045, 0.012, "leaf", bend=0.05, fold=0.3)
    return nest


def trailing(s, x, y, top, seed=8):
    """A bowl that hangs from the roof on three cords, with strings of small round leaves that fall out of it."""
    rnd = random.Random(seed)
    z = top - 0.62
    s.lathe([(0, 0), (0.045, 0), (0.078, 0.022), (0.098, 0.070), (0.094, 0.118), (0.086, 0.128), (0.080, 0.128), (0.084, 0.116),
             (0.088, 0.095)], at(x, y, z), 32, "glaze", sharp=60)
    s.lathe([(0.088, 0.104), (0.04, 0.112), (0, 0.114)], at(x, y, z), 20, "soil", sharp=180)
    hook = Vector((x, y, top - 0.03))
    for i in range(3):
        a = i * 2 * math.pi / 3 + 0.3
        rim = Vector((x + math.cos(a) * 0.0905, y + math.sin(a) * 0.0905, z + 0.122))
        s.tube([rim, rim.lerp(hook, 0.5), hook], 0.0021, 5, "cream", caps=False)
        s.ball(0.005, at(*rim), "cream", 8, 6)
    s.tube([hook + Vector((0.008 * math.cos(a), 0, 0.008 * math.sin(a))) for a in (i * 0.55 - 2.2 for i in range(9))]
           + [hook + Vector((0, 0, 0.030))], 0.0018, 6, "brass")
    centre = Vector((x, y, z + 0.112))
    for i in range(34):
        a = i * 2.399 + 0.4
        out = Vector((math.cos(a), math.sin(a), 0))
        lip = centre + out * rnd.uniform(0.094, 0.106) + Vector((0, 0, rnd.uniform(0.010, 0.022)))
        fall = rnd.uniform(0.16, 0.62) if i % 4 else rnd.uniform(0.05, 0.12)
        end = lip + out * rnd.uniform(0.004, 0.022) + Vector((rnd.uniform(-0.012, 0.012), 0, -fall))
        n = max(4, int(fall / 0.019))
        line = curve(centre + out * 0.04, lip + Vector((0, 0, 0.012)), lip + out * 0.008, 3)[:-1] + curve(lip + out * 0.008, lip + Vector((0, 0, -fall * 0.5)), end, n)
        s.tube(line, 0.0008, 3, "pothos", caps=False)
        for k, p in enumerate(line[1:]):
            b = rnd.uniform(0, 6.28)
            r = rnd.uniform(0.0048, 0.0068) * (1 - 0.3 * k / len(line))
            s.lathe([(0, -r), (r * 0.86, -r * 0.35), (r * 0.80, r * 0.45), (0, r * 1.15)], at(p.x + math.cos(b) * r * 0.9, p.y + math.sin(b) * r * 0.9, p.z), 6, "pothos", sharp=180)
    for i in range(70):
        a, r = rnd.uniform(0, 6.28), 0.088 * math.sqrt(rnd.random())
        b = rnd.uniform(0.0055, 0.0080)
        s.lathe([(0, -b), (b * 0.86, -b * 0.35), (b * 0.80, b * 0.45), (0, b * 1.15)], at(centre.x + math.cos(a) * r, centre.y + math.sin(a) * r, z + 0.114 - 1.3 * r * r + b * 0.7 + rnd.uniform(0, 0.0015)), 6, "pothos", sharp=180)


def agave(s, x, y, z, r, rnd, count=20):
    """Stiff blue leaves with a pale edge and a dark tip, around one heart."""
    turn = rnd.uniform(0, 6.28)
    for i in range(count):
        t = i / count
        a = turn + i * 2.39996
        rise = 1.32 - t * 1.05
        size = r * (0.70 + 0.45 * t) * rnd.uniform(0.93, 1.07)
        wide = r * (0.26 + 0.12 * t)
        out = Vector((math.cos(a) * math.cos(rise), math.sin(a) * math.cos(rise), math.sin(rise)))
        up = Vector((-math.cos(a) * math.sin(rise), -math.sin(a) * math.sin(rise), math.cos(rise)))
        side = Vector((-math.sin(a), math.cos(a), 0))
        foot = Vector((x, y, z))
        verts, normals, uvs = [], [], []
        rows = ((0.02, 0.62), (0.22, 0.80), (0.50, 1.0), (0.76, 0.72), (0.93, 0.26), (1.0, 0.0))
        from parts.balcony_kit import cell
        for v, w in rows:
            mid = foot + out * (size * v) + up * (size * 0.16 * v * v)
            for k in (-1, -0.45, 0, 0.45, 1):
                verts.append(mid + side * (k * wide * w / 2) + up * (abs(k) ** 1.5 * wide * w * 0.24))
                normals.append((up - side * (k * 0.75)).normalized())
                uvs.append(cell("pothos", 0.5 + 0.48 * k, v))
        faces = [(5 * j + k, 5 * j + k + 1, 5 * j + k + 6, 5 * j + k + 5) for j in range(len(rows) - 1) for k in range(4)]
        s.add(verts, normals, faces, uvs)
        # Their round backs show from the side.
        s.add([v - up * (wide * 0.10) for v in verts], [-n for n in normals], faces, uvs)


def cactus(s, x, y, z, r, rnd, ribs=17):
    """A golden barrel: a ribbed ball with spines along its ribs."""
    from parts.balcony_kit import cell
    around, rows = ribs * 4, 12
    verts, normals, uvs = [], [], []
    for j in range(rows + 1):
        t = math.pi * (0.03 + 0.80 * j / rows)
        for i in range(around + 1):
            a = 2 * math.pi * i / around
            rib = math.cos(a * ribs)
            k = r * (1 + 0.075 * rib * math.sin(t))
            verts.append((x + math.cos(a) * math.sin(t) * k, y + math.sin(a) * math.sin(t) * k, z + r * 0.80 + math.cos(t) * r * 0.92))
            tilt = 0.55 * math.sin(a * ribs)
            normals.append(Vector((math.cos(a + tilt) * math.sin(t), math.sin(a + tilt) * math.sin(t), math.cos(t))))
            uvs.append(cell("leaf", 0.12 + 0.2 * (0.5 + 0.5 * rib), 0.25 + 0.4 * (1 - j / rows)))
    w = around + 1
    s.add(verts, normals, [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(rows) for i in range(around)], uvs)
    for i in range(ribs):
        a = 2 * math.pi * i / ribs
        for j in range(9):
            t = math.pi * (0.06 + 0.62 * j / 8)
            n = Vector((math.cos(a) * math.sin(t), math.sin(a) * math.sin(t), math.cos(t)))
            out = r * (1 + 0.075 * math.sin(t)) * 0.995
            p = Vector((x, y, z + r * 0.80)) + Vector((n.x * out, n.y * out, n.z * r * 0.915))
            for _ in range(4):
                d = (n + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.7, 0.9))) * 0.75).normalized()
                q = p + d * (r * rnd.uniform(0.18, 0.30))
                wide = d.cross(n).normalized() * (r * 0.013) if d.cross(n).length > 1e-3 else Vector((r * 0.013, 0, 0))
                s.add([p - wide, p + wide, q], [n] * 3, [(0, 1, 2)], [cell("brass", 0.4, 0.2), cell("brass", 0.6, 0.2), cell("brass", 0.5, 0.9)])


def desert(s, x0, x1, y0, y1, z, seed=3):
    """What stands in the long trough: agaves, two golden barrels, sage in flower and a tuft of stiff grass."""
    rnd = random.Random(seed)
    s.span(x0, x1, y0, y1, z - 0.02, z, 0.004, 1, "soil")
    mid = (y0 + y1) / 2
    for i in range(64):
        r = rnd.uniform(0.004, 0.011)
        s.lathe([(0, 0), (r, r * 0.3), (r * 0.7, r * 0.8), (0, r)], at(rnd.uniform(x0 + 0.015, x1 - 0.015), rnd.uniform(y0 + 0.015, y1 - 0.015), z - 0.001), 6, "cream" if i % 3 else "terracotta", sharp=180)
    agave(s, x0 + 0.115, mid, z - 0.004, 0.170, rnd, 24)
    cactus(s, x0 + 0.275, mid - 0.020, z - 0.006, 0.052, rnd, 15)
    cactus(s, x0 + 0.345, mid + 0.035, z - 0.006, 0.034, rnd, 13)
    agave(s, x1 - 0.085, mid + 0.004, z - 0.004, 0.120, rnd, 18)
    for _ in range(46):
        a = rnd.uniform(0, 6.28)
        lean, h = rnd.uniform(0.03, 0.17), rnd.uniform(0.20, 0.40)
        foot = Vector((x0 + 0.555 + rnd.uniform(-0.02, 0.02), mid + rnd.uniform(-0.018, 0.018), z - 0.002))
        tip = foot + Vector((math.cos(a) * lean, math.sin(a) * lean * 0.8, h))
        line = curve(foot, foot + Vector((0, 0, h * 0.75)), tip - Vector((0, 0, lean * 0.35)), 4)
        s.strip(line, (0.0034, 0.0042, 0.0036, 0.0024, 0.0004), "blade", normal=(math.cos(a), math.sin(a), 0.4))
    for _ in range(22):
        a = rnd.uniform(0, 6.28)
        lean, h = rnd.uniform(0.015, 0.085), rnd.uniform(0.15, 0.27)
        foot = Vector((x0 + 0.445 + rnd.uniform(-0.03, 0.03), mid + rnd.uniform(-0.04, 0.04), z - 0.002))
        tip = foot + Vector((math.cos(a) * lean, math.sin(a) * lean, h))
        stem = curve(foot, foot + Vector((0, 0, h * 0.6)), tip, 5)
        s.tube(stem, 0.0012, 3, "blade", r_end=0.0008, caps=False)
        d = (stem[-1] - stem[-2]).normalized()
        for k in range(6):
            p = tip + d * (k * 0.0075 - 0.012)
            s.lathe([(0, -0.0035), (0.0048 - k * 0.0005, 0), (0, 0.0045)], facing(p, d) @ Matrix.Rotation(-math.pi / 2, 4, "X"), 5, "flower", sharp=180)
        for k in range(5):
            p = stem[k % 3].lerp(stem[k % 3 + 1], rnd.random())
            b = rnd.uniform(0, 6.28)
            s.leaf(facing(p, (math.cos(b), math.sin(b), 1.1)), rnd.uniform(0.026, 0.044), 0.0062, "blade", bend=0.2, fold=0.2)


def barrel(s, x, y, z, seed=4):
    """A golden barrel in a small pale pot, where the wall is warm."""
    rnd = random.Random(seed)
    s.lathe([(0, 0.003), (0.062, 0.003), (0.066, 0), (0.069, 0.003), (0.080, 0.130), (0.078, 0.134), (0.073, 0.134), (0.071, 0.112)], at(x, y, z), 32, "terracotta", sharp=60)
    s.lathe([(0.072, 0.114), (0, 0.120)], at(x, y, z), 18, "soil", sharp=180)
    cactus(s, x, y, z + 0.108, 0.062, rnd, 17)


def rosette(s, x, y, z):
    """A small succulent in a shallow bowl."""
    s.lathe([(0, 0), (0.030, 0), (0.050, 0.016), (0.058, 0.036), (0.054, 0.038), (0.050, 0.030)], at(x, y, z), 28, "glaze", sharp=60)
    s.lathe([(0.052, 0.031), (0, 0.035)], at(x, y, z), 16, "soil", sharp=180)
    s.lathe([(0.0150, 0.0325), (0.0130, 0.0400), (0.0060, 0.0465), (0, 0.0480)], at(x, y, z), 12, "leaf", sharp=180)
    for i in range(30):
        a, t = i * 2.399, i / 30
        out = Vector((math.cos(a), math.sin(a), 0.25 + (1 - t) * 2.0))
        r = 0.006 + 0.020 * t
        p = Vector((x + math.cos(a) * r * 0.5, y + math.sin(a) * r * 0.5, z + 0.036 + (1 - t) * 0.010))
        size = 0.016 + 0.024 * t
        s.leaf(facing(p, out), size, size * 0.52, "leaf" if i % 3 else "pothos", bend=-0.30, fold=0.5, wide=0.55)
