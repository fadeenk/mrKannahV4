"""Grows the pine over the desk's plinth and writes it as the page's bonsai.glb.

  blender -b --factory-startup --python-exit-code 1 --python design/office/next/parts/bonsai.py [-- --out <folder>]

The file goes to <folder>/bonsai.glb, by default work/bonsai/pine. It takes about half a minute, on the processor.

The tree turns, so it carries no light map: a baked light would turn with it. The page lights it from the probe
grid, and the shade between its needles is in the vertex colours. `build()` makes the objects in an open scene, in
their place in the room, for a bake of what stands around it.

Bark: Poly Haven pine_bark (CC0). Moss: ambientCG Moss002 (CC0). They lie in assets/bonsai-<name>/ as diff.jpg,
disp.jpg and ao.jpg. All the rest is made here.
"""

import argparse
import math
import pathlib
import sys

NEXT = pathlib.Path(__file__).resolve().parents[1]
V2 = NEXT.parent / "v2"
sys.path[:0] = [str(NEXT), str(V2), str(V2 / "bake")]

import bpy  # noqa: E402
import layout as L  # noqa: E402
import numpy as np  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

from parts import bonsai_grow as G  # noqa: E402
from parts import bonsai_leaves as F  # noqa: E402
from parts import bonsai_pot as P  # noqa: E402

# From the feet of the pot to the top, and how high the feet float over the plinth. The tree stands between the Contact
# and the Apps view and the badge on the wall: ../badge.mjs says whether it still leaves the whole badge free.
SIZE = 0.30
HOVER = 0.030
WIDEST = 0.165
FRONT = math.radians(60.6)     # turns the front (-Y) towards the room
SPOT = (L.BONSAI["x"], L.BONSAI["y"], L.DESK["h"] + L.BONSAI_BASE["h"] + HOVER)
UP = np.array([0, 0, 1.0])


# ---------------------------------------------------------------- foliage pads

def pad(rng, at, a, b, h, heading=0.0, gap=0.0070):
    """Points that a branch grows its twigs to: a flat cloud with an uneven edge, dense at its upper side."""
    n = int(math.pi * a * b / gap**2 * 1.25)
    t, r = rng.uniform(0, 2 * math.pi, n), np.sqrt(rng.random(n))
    edge = 1 + 0.16 * np.sin(2 * t + rng.uniform(0, 6)) + 0.13 * np.sin(3 * t + rng.uniform(0, 6)) + 0.08 * np.sin(5 * t + rng.uniform(0, 6))
    x, y = np.cos(t) * r * a * edge, np.sin(t) * r * b * edge
    z = h * np.sqrt(np.clip(1 - r**2, 0, 1)) * (1 - 0.5 * rng.random(n) ** 1.5) + G.waves(np.column_stack([x, y]), 0.03, int(rng.integers(1e6))) * h * 0.18
    c, s = math.cos(heading), math.sin(heading)
    return np.column_stack([x * c - y * s, x * s + y * c, z]) + at


def crown(wood, trunk, branches, top, rng, pull):
    """Draws the branches and lets each grow its own pads. Returns the grown nodes, the middle of their pad, and the
    branches."""
    nodes, middles, drawn = [], [], []
    for height, heading, length, rise, sag, r0, r1, pads in branches:
        ids = wood.branch(trunk, height, heading, length, rise, sag, r0, r1)
        drawn.append(ids)
        a = math.radians(heading)
        out, side = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        want, mids = [], []
        for t, da, db, dz, pa, pb, ph in pads:
            at = wood.pos[ids[min(len(ids) - 1, int(t * (len(ids) - 1)))]] + out * da + side * db + UP * dz
            want.append(pad(rng, at, pa, pb, ph, a))
            mids.append(at)
        got = wood.grow(ids[int(len(ids) * 0.30):], np.vstack(want), pull=pull)
        nodes.append(got)
        mids = np.array(mids)
        middles.append(mids[np.linalg.norm(wood.pos[got][:, None] - mids[None], axis=-1).argmin(1)])
    at, *size = top
    got = wood.grow(trunk[int(len(trunk) * 0.78):], pad(rng, np.array(at), *size), pull=pull)
    nodes.append(got)
    middles.append(np.tile(np.array(at, float), (len(got), 1)))
    return np.concatenate(nodes), np.vstack(middles), drawn


def pick(wood, nodes, mids, count, rng, deep):
    """About `count` places for foliage, evenly apart: the tips of the twigs first, then what lies behind them."""
    ok = np.flatnonzero(wood.height[nodes] <= deep)
    order = ok[np.lexsort((rng.random(len(ok)), wood.height[nodes[ok]] > 0))]
    p, lo, hi, best = wood.pos[nodes], 0.001, 0.03, order
    for _ in range(12):
        mid = (lo + hi) / 2
        got = F.apart(p, order, mid)
        if len(got) >= count:
            lo, best = mid, got
        else:
            hi = mid
    # The twigs grow in even steps, so the number jumps at such a gap: the rest goes, tips last.
    best = best[:count]
    return nodes[best], mids[best]


# ---------------------------------------------------------------- the pine

def spread_roots(wood, trunk, soil, at, count, r, reach, rng, turn=0.0):
    """Roots that leave the foot of the trunk over the soil and go under, inside the pot."""
    at, low = np.asarray(at[:2], float), float(soil(np.asarray(at[:2], float)[None])[0])
    line = wood.pos[trunk]
    axis = lambda up: np.array([np.interp(low + up, line[:, 2], line[:, k]) for k in (0, 1)])  # noqa: E731
    for i in range(count):
        a = turn + (i + rng.uniform(-0.28, 0.28)) * 2 * math.pi / count
        d, k = np.array([math.cos(a), math.sin(a)]), rng.uniform(0.75, 1.2)
        s = np.array([-d[1], d[0]]) * rng.uniform(-0.012, 0.012)
        far = r + reach * k
        while soil.pot.reach((at + d * far)[None])[0] > 0.88 and far > r * 1.15:
            far -= 0.002
        long = far - r
        pts = [[*(axis(0.95 * r) + d * 0.18 * r), low + 0.95 * r, 0.40 * r], [*(axis(0.5 * r) + d * 0.62 * r), low + 0.52 * r, 0.42 * r]]
        for go, up, thick in ((0.10, 0.22 * r, 0.38), (0.42, 0.0032, 0.28), (0.74, 0.0006, 0.19), (1.0, -0.0050, 0.11), (1.12, -0.0110, 0.08)):
            xy = at + d * (r + long * go) + s * go**2 * 1.6
            pts.append([*xy, float(soil(xy[None])[0]) + up, r * thick * rng.uniform(0.85, 1.15)])
        wood.root(pts)
        if i % 3 == 0:
            a += rng.choice([-0.42, 0.42])
            d = np.array([math.cos(a), math.sin(a)])
            fork = [pts[2]]
            for go, up, thick in ((0.36, 0.0030, 0.23), (0.66, 0.0004, 0.15), (0.92, -0.0060, 0.09)):
                xy = at + d * (r + long * go)
                fork.append([*xy, float(soil(xy[None])[0]) + up, r * thick])
            wood.root(fork)


def fluted(a, st):
    """An uneven trunk: soft ribs that run up from the roots and turn a little."""
    z = st.s[:, None]
    ribs = np.sin(a[None] * 3 + z * 9 + 1) * 0.5 + np.sin(a[None] * 5 - z * 14 + 2) * 0.35 + np.sin(a[None] * 2 + z * 31) * 0.3
    return 1 + 0.075 * ribs * (0.55 + 0.9 * np.exp(-z / 0.05))


def pine(rng):
    """Pot, soil, wood, needles and small parts of an informal upright black pine: thick plated bark, flat cushions of needles, one long branch that hangs, two dead branches."""
    pot = P.Pot(0.106, 0.077, 7, 0.052, flare=0.20)
    foot = (-0.020, 0.0)
    soil = P.Soil(pot, 11, share=0.66, at=foot)
    wood = G.Wood(5)
    trunk = wood.draw([(-0.020, 0, 0.036, 0.036), (-0.020, 0, 0.058, 0.0300), (-0.031, 0.002, 0.086, 0.0242), (-0.050, 0.003, 0.120, 0.0208),
                       (-0.044, -0.003, 0.158, 0.0182), (-0.012, -0.006, 0.194, 0.0156), (0.018, -0.002, 0.230, 0.0126), (0.017, 0.003, 0.266, 0.0094),
                       (-0.004, 0.002, 0.298, 0.0064), (-0.012, -0.002, 0.326, 0.0036), (-0.008, 0, 0.346, 0.0018)])
    spread_roots(wood, trunk, soil, foot, 9, 0.029, 0.050, rng, 0.3)
    branches = [
        (0.128, 188, 0.094, 0.004, 0.016, 0.0088, 0.0028, [(0.92, 0, 0, 0.004, 0.042, 0.040, 0.019), (0.58, 0, -0.030, 0.004, 0.032, 0.027, 0.014)]),
        (0.188, -10, 0.134, -0.060, -0.012, 0.0092, 0.0026, [(0.95, 0, 0, 0.005, 0.042, 0.039, 0.018), (0.66, 0, -0.026, 0.006, 0.034, 0.028, 0.015),
                                                            (0.58, 0, 0.032, 0.006, 0.030, 0.026, 0.014)]),
        (0.160, 82, 0.096, 0.012, 0.010, 0.0070, 0.0026, [(0.92, 0, 0, 0.004, 0.044, 0.050, 0.018)]),
        (0.150, -112, 0.066, 0.006, 0.008, 0.0050, 0.0022, [(0.95, 0, 0, 0.003, 0.028, 0.033, 0.013)]),
        (0.214, 170, 0.108, 0.006, 0.010, 0.0066, 0.0024, [(0.95, 0, 0, 0.004, 0.042, 0.039, 0.017), (0.52, 0, -0.024, 0.004, 0.026, 0.024, 0.012)]),
        (0.236, -48, 0.084, -0.004, 0.006, 0.0058, 0.0022, [(0.95, 0, 0, 0.004, 0.040, 0.038, 0.017)]),
        (0.250, 60, 0.078, 0.004, 0.006, 0.0050, 0.0022, [(0.95, 0, 0, 0.004, 0.036, 0.038, 0.016)]),
        (0.268, 4, 0.086, 0.002, 0.008, 0.0050, 0.0020, [(0.95, 0, 0, 0.004, 0.038, 0.035, 0.016)]),
        (0.284, 196, 0.074, 0.004, 0.006, 0.0042, 0.0020, [(0.95, 0, 0, 0.004, 0.035, 0.034, 0.016)]),
        (0.300, -80, 0.046, 0.006, 0.004, 0.0034, 0.0018, [(0.9, 0, 0, 0.004, 0.031, 0.028, 0.014)]),
    ]
    nodes, mids, drawn = crown(wood, trunk, branches, ((-0.008, 0.002, 0.336), 0.046, 0.040, 0.024), rng, pull=(0, 0, 0.10))
    wood.settle(tip=0.0007)
    at, mid = pick(wood, nodes, mids, 930, rng, 5)
    from_mid = (wood.pos[at] - mid) / 0.045
    out = G.unit(wood.dir[at] * 0.35 + UP * 0.62 + from_mid * 0.75 + rng.normal(0, 0.10, (len(at), 3)))
    needles = F.needles(wood.pos[at], out, 48, 0.0200, 0.00102, (0.036, 0.122, 0.024), (0.126, 0.246, 0.044), rng)

    details = dead_branch(wood, trunk, 0.108, -22, 0.052, 0.0030, rng) + dead_branch(wood, trunk, 0.246, 112, 0.036, 0.0021, rng)
    for which, end, pitch, gauge in ((0, 0.62, 0.0066, 0.00075), (1, 0.70, 0.0072, 0.00085), (7, 0.55, 0.0056, 0.0006)):
        details.append(wire(wood, drawn[which], end, pitch, gauge))
    return pot, soil, wood, needles, details


def dead_branch(wood, trunk, height, heading, long, r, rng):
    """A branch that died and lost its bark: grey, dry, kinked, with a few broken side twigs."""
    i = trunk[np.abs(wood.pos[trunk, 2] - height).argmin()]
    a = math.radians(heading)
    out, side = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
    base = wood.pos[i] + out * wood.r[i] * 0.55
    bend = lambda t, w, z, k: [*(base + out * long * t + side * long * w + UP * long * z), r * k]  # noqa: E731
    lines = [[bend(0, 0, 0, 2.0), bend(0.22, 0.02, 0.03, 1.15), bend(0.42, 0.09, 0.15, 0.92), bend(0.60, 0.05, 0.20, 0.72), bend(0.80, 0.13, 0.36, 0.50),
              bend(0.98, 0.10, 0.42, 0.26), bend(1.10, 0.16, 0.55, 0.10)],
             [bend(0.42, 0.09, 0.15, 0.60), bend(0.54, 0.20, 0.17, 0.42), bend(0.62, 0.30, 0.27, 0.26), bend(0.76, 0.35, 0.28, 0.10)],
             [bend(0.62, 0.05, 0.21, 0.46), bend(0.72, -0.07, 0.23, 0.32), bend(0.84, -0.12, 0.33, 0.10)],
             [bend(0.30, 0.04, 0.07, 0.50), bend(0.33, -0.08, 0.14, 0.30), bend(0.37, -0.12, 0.22, 0.12)]]
    made = []
    for n, pts in enumerate(lines):
        c = G.curve(pts, 0.0022)
        st, sides = G.Strand(c[:, :3], c[:, 3]), 10 if n == 0 else 6
        turn = rng.uniform(0, 6)
        fibre = lambda t, st, turn=turn: 1 + 0.15 * np.sin(t[None] * 3 + st.s[:, None] * 120 + turn) + 0.12 * np.sin(t[None] * 5 - st.s[:, None] * 90)  # noqa: E731
        v, f = G.tube(st, sides, fibre)
        t = np.linspace(0, 2 * math.pi, sides, endpoint=False)
        grain = np.r_[(fibre(t, st).ravel() - 0.75) / 0.5, 0.4, 0.8]
        foot = np.r_[np.repeat(np.clip(1 - st.s / 0.012, 0, 1), sides), 1, 0] if n == 0 else np.zeros(len(v))
        tone = P.mix(np.array([0.115, 0.095, 0.075]), np.array([0.36, 0.32, 0.27]), np.clip(grain, 0, 1)[:, None])
        made.append((v, f, P.mix(tone, np.array([0.080, 0.052, 0.036]), foot[:, None] * 0.85)))
    return made


def wire(wood, ids, end, pitch, gauge):
    """Copper wire wound along a branch from the trunk outwards."""
    ids = ids[2:max(6, int(len(ids) * end))]
    st = G.Strand(wood.pos[ids], wood.r[ids])
    turns = st.s[-1] / pitch
    a = np.linspace(0, turns * 2 * math.pi, int(turns * 10) + 2)
    s = a / (2 * math.pi) * pitch
    at = lambda x: np.stack([np.interp(s, st.s, x[:, k]) for k in range(3)], 1)  # noqa: E731
    r = np.interp(s, st.s, st.r) + gauge * 0.75 + 0.0002
    p = at(st.p) + (G.unit(at(st.n)) * np.cos(a)[:, None] + G.unit(at(st.b)) * np.sin(a)[:, None]) * r[:, None]
    v, f = G.tube(G.Strand(p, np.full(len(p), gauge)), 4, caps=False, tip=False)
    return v, f, np.tile([0.185, 0.088, 0.045], (len(v), 1))


# ---------------------------------------------------------------- shade, and objects for Blender

def open_share(world, at, out, rng, rays, far=0.12):
    """How much of the light in front of each point gets through: 1 for the open air, less among leaves."""
    d = G.unit(np.repeat(out, rays, 0) * 1.02 + G.unit(rng.normal(size=(len(at) * rays, 3))))
    o = np.repeat(at + out * 0.0022, rays, 0)
    got = np.ones(len(d))
    for i, (a, b) in enumerate(zip(o.tolist(), d.tolist())):
        hit = world.ray_cast(a, b, far)[3]
        if hit is not None:
            got[i] = (hit / far) ** 0.8
    return got.reshape(len(at), rays).mean(1)


def shade(share, darkest, curve=0.9):
    return darkest + (1 - darkest) * np.clip(share * 1.12, 0, 1) ** curve


def material(name, image, rough, two_sided=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = 0.0
    m.use_backface_culling = not two_sided
    if image:
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = image
        m.node_tree.links.new(n.outputs["Color"], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    return m


def weld(p, n, c):
    """Joins corners that are the same in every way, which makes the file far smaller."""
    key = np.round(np.concatenate([p * 2e5, n * 100, c * 400], -1).reshape(-1, 9)).astype(np.int64)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return p.reshape(-1, 3)[first], back.reshape(-1, 3), n.reshape(-1, 3)[first], c.reshape(-1, 3)[first]


def make(name, v, f, n, c, uv, mat):
    """One mesh: `n` and `c` per point or per corner, `uv` per corner or None."""
    me = G.to_mesh(f"S_room_SPINbonsai_{name}", v, f)
    corner = lambda x: x if x.ndim == 3 else x[f]  # noqa: E731
    if uv is not None:
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uv, np.float32).ravel())
    col = me.color_attributes.new("Shade", "FLOAT_COLOR", "CORNER")
    rgba = np.ones((len(f) * 3, 4), np.float32)
    rgba[:, :3] = np.clip(corner(c), 0, 1).reshape(-1, 3)
    col.data.foreach_set("color", rgba.ravel())
    me.color_attributes.active_color = col
    me.materials.append(mat)
    me.shade_smooth()
    me.normals_split_custom_set(corner(n).reshape(-1, 3).tolist())
    return bpy.data.objects.new(me.name, me)


def build(coll=None):
    """The tree as objects in their place in the room. Returns them."""
    rng = np.random.default_rng(3)
    pot, soil, wood, needles, details = pine(rng)
    strands = wood.strands() + wood.roots
    bv, bf, bn, buv, skin = G.bark(strands, thick=0.0019, tile=0.066, relief=0.0021, height=P.height("bonsai-pine_bark", 1024), faces=15000,
                                   ground=soil, shape=fluted)
    sv, sf = soil.mesh()
    pots, at = [[], [], [], []], 0
    for v, f, uv, thin in pot.mesh():
        for to, x in zip(pots, (v, f + at, uv, thin)):
            to.append(x)
        at += len(v)
    pv, pf, puv, thin = (np.concatenate(x) for x in pots)
    pn = np.concatenate([G.normals(v, f) for v, f, _, _ in pot.mesh()])

    solids = [(bv, bf), (sv, sf), (pv, pf), (needles[0].reshape(-1, 3), np.arange(len(needles[0]) * 3).reshape(-1, 3))]
    solids += [(v, f) for v, f, _ in details]
    allv, allf, at = [], [], 0
    for v, f in solids:
        allv += v.tolist()
        allf += (f + at).tolist()
        at += len(v)
    world = BVHTree.FromPolygons(allv, allf, all_triangles=True)
    look = lambda v, n, darkest, rays=28, **kw: shade(open_share(world, v, n, rng, rays, **kw), darkest)[:, None]  # noqa: E731

    made = []
    skin_picture = P.picture("tile_BonsaiBark", P.bark_picture("bonsai-pine_bark", 1024, gain=1.02, sat=0.74, tint=(1.0, 0.97, 0.94)))
    moss_up = np.exp(-np.clip(bv[:, 2] - soil(bv[:, :2]) - 0.002, 0, 1) / 0.004)[:, None] * 0.55
    bc = look(bv, bn, 0.20) * P.mix(np.array([1.0, 1.0, 1.0]), np.array([0.55, 0.72, 0.36]), moss_up)
    made.append(make("Bark", bv, bf, bn, bc, buv, material("BonsaiBark", skin_picture, 0.86)))

    p, n, c, core, face = needles
    spots, back = np.unique(np.round(np.hstack([core, face]), 5), axis=0, return_inverse=True)
    rays = int(np.clip(520_000 / len(spots), 9, 40))
    lit = look(spots[:, :3], spots[:, 3:], 0.26, rays, far=0.10)[back.ravel()]
    # Light that comes through a needle takes its colour, so the shade is a deeper shade of it and not grey.
    c = np.clip(c, 0, 1) * lit[:, None] ** np.array([0.95, 0.60, 1.05])
    made.append(make("Needles", *weld(p, n, c), None, material("BonsaiNeedles", None, 1.0, True)))

    # A colour in the file goes up to 1 only: the picture carries the brightness of the rim, the points take it back.
    rim = np.array([1.12, 1.08, 1.05])
    fresh = P.mix(np.ones(3), rim, np.clip(thin, 0, 1)[:, None]) / rim.max()
    clay = P.clay_picture(512, (0.385, 0.225, 0.165), (0.325, 0.185, 0.140), (0.47, 0.31, 0.235), 5)
    clay = P.picture("tile_BonsaiPot", P.brighter(clay, rim.max()))
    made.append(make("Pot", pv, pf, pn, look(pv, pn, 0.30) * fresh, puv, material("BonsaiPot", clay, 0.62)))

    half = max(pot.a, pot.b) * 1.02
    ground = P.soil_picture(1024, soil.seed, half, soil.moss)
    ground[-8:, :8] = 1
    sn = G.normals(sv, sf)
    parts = [(sv, sf, sn, look(sv, sn, 0.30), sv[sf][..., :2] / (2 * half) + 0.5)]
    corner = lambda f: np.full((len(f), 3, 2), 0.003)  # noqa: E731
    v, f, n, c = P.stones(soil.scatter(110, rng, False), 0.0019, rng)
    parts.append((v, f, n, c * look(v, n, 0.35, 10), corner(f)))
    tufts = soil.scatter(1100, rng, True)
    lean = G.unit(rng.normal(0, 0.42, tufts.shape) * [1, 1, 0] + UP)
    side, flat = F.frames(lean, rng)
    v = np.stack([tufts - side * 0.0004 - UP * 0.0006, tufts + side * 0.0004 - UP * 0.0006, tufts + lean * rng.uniform(0.0012, 0.0030, (len(tufts), 1))], 1)
    green = P.mix(np.array([0.085, 0.150, 0.018]), np.array([0.19, 0.28, 0.040]), rng.random((len(tufts), 1)))[:, None] * np.array([0.8, 0.8, 1.2])[None, :, None]
    f = np.arange(v.size // 3).reshape(-1, 3)
    parts.append((v.reshape(-1, 3), f, np.repeat(G.unit(flat + UP * 0.35), 3, 0), (green * look(tufts, np.tile(UP, (len(tufts), 1)), 0.3, 10)[:, None]).reshape(-1, 3), corner(f)))
    at, cols = 0, [[], [], [], [], []]
    for v, f, n, c, uv in parts:
        c = np.broadcast_to(c, v.shape)
        for to, x in zip(cols, (v, f + at, n, c, uv)):
            to.append(x)
        at += len(v)
    made.append(make("Soil", *(np.concatenate(x) for x in cols), material("BonsaiSoil", P.picture("tile_BonsaiSoil", ground), 0.92, True)))

    at, cols = 0, [[], [], [], []]
    for v, f, c in details:
        n = G.normals(v, f)
        for to, x in zip(cols, (v, f + at, n, c * look(v, n, 0.25, 14))):
            to.append(x)
        at += len(v)
    made.append(make("Details", *(np.concatenate(x) for x in cols), None, material("BonsaiDetails", None, 0.55)))

    place(made, coll or bpy.context.scene.collection)
    for o in made:
        print(f"{o.name}: {len(o.data.polygons)} triangles")
    print(f"bonsai: {sum(len(o.data.polygons) for o in made)} triangles, bark skin {skin}, {len(strands)} strands, {len(spots)} spots of shade")
    return made


def place(made, coll):
    """To its height, over the plinth, with the front towards the room."""
    pts = np.array([v.co for o in made for v in o.data.vertices])
    size = SIZE / pts[:, 2].max()
    wide = np.hypot(pts[:, 0], pts[:, 1]).max() * size
    print(f"scaled by {size:.3f}, reaches {wide:.3f} m from its axis")
    if wide > WIDEST:
        print(f"WARNING: wider than {WIDEST} m")
    from mathutils import Matrix
    m = Matrix.Translation(SPOT) @ Matrix.Rotation(FRONT, 4, "Z") @ Matrix.Scale(size, 4)
    for o in made:
        o.data.transform(m)
        o["spin"] = "bonsai"
        # three.js axes, like v2's prepare.py.
        o["pivot"] = [SPOT[0], SPOT[2], -SPOT[1]]
        coll.objects.link(o)


def stand_in(coll):
    """Puts the tree into the built room in place of v2's, for the bake: it shades the desk and gets no light map.

    A DYN_ name is what v2's prepare.py keeps as it is, and what world.py leaves out of the light maps.
    """
    old = bpy.data.objects.get("PROP_bonsai")
    for o in [*old.children_recursive, old] if old else []:
        bpy.data.objects.remove(o)
    made = build(coll)
    for o in made:
        o.name = o.name.replace("S_room_SPINbonsai_", "DYN_bonsai_")
    return made


def write(folder):
    """Writes <folder>/bonsai.glb. It empties the open scene."""
    import export_glb as X
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    build()
    raw = folder / "raw" / "raw.glb"
    raw.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(raw), export_format="GLB", export_yup=True, export_apply=False, export_cameras=False, export_lights=False, export_animations=False,
        export_extras=True, export_texcoords=True, export_normals=True, export_tangents=False, export_materials="EXPORT", export_image_format="AUTO",
        export_vertex_color="ACTIVE", export_draco_mesh_compression_enable=False,
    )
    X.compress(raw, folder / "bonsai.glb")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=pathlib.Path, default=NEXT / "work" / "bonsai" / "pine")
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    write(args.out.resolve())


if __name__ == "__main__":
    main()
