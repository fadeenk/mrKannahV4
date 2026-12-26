"""The wood of a bonsai: a trunk and branches drawn by hand, twigs that grow into the foliage, and one bark over it.

Lengths are metres, Blender axes, with the front of the tree towards -Y and the pot's feet at z = 0.
"""

import math

import bpy
import numpy as np
from mathutils.kdtree import KDTree


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def waves(p, size, seed, count=14):
    """Smooth noise in about -1..1: waves of roughly the given size in random directions."""
    rng = np.random.default_rng(seed)
    p = np.asarray(p, float)
    k = unit(rng.normal(size=(count, p.shape[-1]))) * rng.uniform(0.6, 1.6, (count, 1)) * 2 * math.pi / size
    return np.sin(p @ k.T + rng.uniform(0, 2 * math.pi, count)).sum(-1) / math.sqrt(count) * 0.9


def curve(points, step):
    """A smooth line through the points (any number of columns, the first three are the place), in even steps."""
    p = np.asarray(points, float)
    e = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(e) - 2):
        a, b, c, d = e[i - 1:i + 3]
        n = max(4, int(np.linalg.norm((c - b)[:3]) / step * 3))
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    q = np.vstack([*out, p[-1:]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q[:, :3], axis=0), axis=1))]
    at = np.linspace(0, s[-1], max(3, int(round(s[-1] / step)) + 1))
    return np.stack([np.interp(at, s, q[:, k]) for k in range(q.shape[1])], 1)


class Strand:
    """A piece of wood without a fork: places, radii, and the frame that its bark is wrapped around."""

    def __init__(self, p, r, flare=0.0):
        self.p, self.r, self.flare = np.asarray(p, float), np.asarray(r, float), flare
        d = np.diff(self.p, axis=0)
        self.len = np.linalg.norm(d, axis=1)
        self.s = np.r_[0, np.cumsum(self.len)]
        t = unit(np.vstack([d[:1], d[:-1] + d[1:], d[-1:]]))
        n = np.zeros_like(t)
        first = np.array([1.0, 0, 0]) if abs(t[0][0]) < 0.8 else np.array([0, 1.0, 0])
        n[0] = unit(first - t[0] * (first @ t[0]))
        for i in range(1, len(t)):
            n[i] = unit(n[i - 1] - t[i] * (n[i - 1] @ t[i]))
        self.t, self.n, self.b = t, n, np.cross(t, n)

    def wrap(self, tile):
        """How often the bark repeats around the strand, and how far along it lies at each place."""
        self.around = max(1, round(2 * math.pi * float(np.percentile(self.r, 75)) / tile))
        per = self.around / (2 * math.pi * np.maximum(self.r, 0.0008))
        self.v = np.r_[0, np.cumsum((per[1:] + per[:-1]) / 2 * self.len)]

    def locate(self, q):
        """Distance to the line, angle, place in the bark along the strand, and radius, for each point."""
        a, d = self.p[:-1], np.diff(self.p, axis=0)
        rel = q[:, None] - a[None]
        t = np.clip((rel * d).sum(-1) / np.maximum(self.len**2, 1e-12), 0, 1)
        off = rel - t[..., None] * d
        j = np.linalg.norm(off, axis=-1).argmin(1)
        i = np.arange(len(q))
        t, off = t[i, j], off[i, j]
        n = unit(self.n[j] * (1 - t[:, None]) + self.n[j + 1] * t[:, None])
        b = unit(self.b[j] * (1 - t[:, None]) + self.b[j + 1] * t[:, None])
        mix = lambda x: x[j] * (1 - t) + x[j + 1] * t  # noqa: E731
        return np.linalg.norm(off, axis=1), np.arctan2((off * b).sum(1), (off * n).sum(1)), mix(self.v), mix(self.r)


class Wood:
    """Nodes with a parent. Strands drawn by hand keep their radius; grown twigs get theirs from what they carry."""

    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.pos, self.parent = np.zeros((0, 3)), np.zeros(0, int)
        self.drawn, self.chain = np.zeros(0), np.zeros(0, int)
        self.chains = 0
        self.roots = []

    def _add(self, pos, parent, drawn, chain):
        first = len(self.pos)
        self.pos = np.vstack([self.pos, pos])
        self.parent = np.r_[self.parent, parent]
        self.drawn = np.r_[self.drawn, drawn]
        self.chain = np.r_[self.chain, chain]
        return np.arange(first, first + len(pos))

    def draw(self, points, parent=-1, step=0.004):
        """A strand through points of (x, y, z, radius). Returns its nodes."""
        c = curve(points, step)
        if parent >= 0:
            c = c[1:]
        first = len(self.pos)
        ids = self._add(c[:, :3], np.r_[parent, np.arange(first, first + len(c) - 1)], c[:, 3], np.full(len(c), self.chains))
        self.chains += 1
        return ids

    def root(self, points):
        """A root over the soil; it only takes part in the bark."""
        c = curve(points, 0.004)
        self.roots.append(Strand(c[:, :3], c[:, 3]))

    def branch(self, trunk, height, heading, length, rise, sag, r0, r1, kink=0.10):
        """Leaves the trunk at a height and heading (degrees; -90 is the front), sags by `sag` and ends `rise` higher."""
        at = trunk[np.abs(self.pos[trunk, 2] - height).argmin()]
        a = math.radians(heading)
        out, side = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        pts, sign = [[*self.pos[at], r0]], self.rng.choice([-1, 1])
        for k, t in enumerate((0.16, 0.34, 0.52, 0.72, 0.88, 1.0)):
            w = sign * (-1) ** k * kink * length * self.rng.uniform(0.35, 0.8)
            z = rise * t - sag * 4 * t * (1 - t) + self.rng.uniform(-0.3, 0.3) * kink * length
            pts.append([*(self.pos[at] + out * length * t + side * w + np.array([0, 0, z])), r0 + (r1 - r0) * t**0.75])
        return self.draw(pts, int(at))

    def grow(self, seeds, targets, step=0.0045, reach=0.09, kill=0.008, pull=(0, 0, 0), wander=0.12, limit=150):
        """Twigs from the seed nodes to the targets: each target pulls the nearest tip until a twig arrives."""
        ids, pos = np.asarray(seeds), self.pos[seeds]
        chain = self.chains
        self.chains += 1
        gap = np.linalg.norm(targets[:, None] - pos[None], axis=-1)
        near, dist, live = gap.argmin(1), gap.min(1), np.ones(len(targets), bool)
        made = []
        for _ in range(limit):
            use = np.flatnonzero(live & (dist < reach))
            if not len(use):
                break
            to = np.zeros_like(pos)
            np.add.at(to, near[use], unit(targets[use] - pos[near[use]]))
            who = np.unique(near[use])
            v = unit(unit(to[who]) + np.asarray(pull) + self.rng.normal(0, wander, (len(who), 3)))
            new = pos[who] + v * step
            free = np.array([np.linalg.norm(pos - n, axis=1).min() > step * 0.55 for n in new])
            live[use[np.isin(near[use], who[~free])]] = False
            if not free.any():
                continue
            first = len(pos)
            got = self._add(new[free], ids[who[free]], np.zeros(free.sum()), np.full(free.sum(), chain))
            made.append(got)
            ids, pos = np.r_[ids, got], np.vstack([pos, new[free]])
            gap = np.linalg.norm(targets[:, None] - new[free][None], axis=-1)
            closer = gap.min(1) < dist
            near[closer], dist[closer] = first + gap.argmin(1)[closer], gap.min(1)[closer]
            live &= dist > kill
        return np.concatenate(made) if made else np.zeros(0, int)

    def settle(self, tip=0.0005, power=2.35):
        """Radii: a grown twig is as thick as all it carries asks for, and thinner than what carries it."""
        n = len(self.pos)
        load, self.kids = np.zeros(n), [[] for _ in range(n)]
        for i in range(n):
            if self.parent[i] >= 0:
                self.kids[self.parent[i]].append(i)
        self.height = np.zeros(n, int)
        for i in range(n - 1, -1, -1):
            if not self.kids[i]:
                load[i] = tip**power
            if self.parent[i] >= 0:
                load[self.parent[i]] += load[i] * 1.012
                self.height[self.parent[i]] = max(self.height[self.parent[i]], self.height[i] + 1)
        self.r = np.where(self.drawn > 0, self.drawn, load ** (1 / power))
        for i in range(n):
            if self.drawn[i] == 0:
                self.r[i] = min(self.r[i], self.r[self.parent[i]] * 0.92)
        d = self.pos - self.pos[np.maximum(self.parent, 0)]
        self.dir = unit(np.where((self.parent >= 0)[:, None], d, [0, 0, 1.0]))

    def strands(self):
        """Every fork ends the thinner strand's parent; the thicker one runs on."""
        out, start = [], [(i, -1) for i in range(len(self.pos)) if self.parent[i] < 0]
        while start:
            i, parent = start.pop()
            line = [i]
            while self.kids[i]:
                same = [k for k in self.kids[i] if self.drawn[k] > 0 and self.chain[k] == self.chain[i]]
                on = same[0] if same else max(self.kids[i], key=lambda k: self.r[k])
                start += [(k, i) for k in self.kids[i] if k != on]
                i = on
                line.append(i)
            p, r = self.pos[line], self.r[line]
            if parent >= 0:
                p, r = np.vstack([self.pos[parent], p]), np.r_[r[0], r]
            if len(p) < 3:
                p = np.vstack([p, p[-1] + unit(p[-1] - p[-2]) * 0.002])
                r = np.r_[r, r[-1]]
            if len(p) < 3:
                p, r = np.vstack([p[0], (p[0] + p[1]) / 2, p[1:]]), np.r_[r[0], r]
            out.append(Strand(p, r, flare=self.r[parent] if parent >= 0 else 0.0))
        return out


# ---------------------------------------------------------------- from strands to a mesh

def tube(st, sides, shape=None, caps=True, tip=True):
    """Points and triangles of one strand. `shape` gives a factor of the radius for (angle, places)."""
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    r = st.r.copy()
    if st.flare:
        r = r + np.minimum(st.flare * 0.6, r * 0.9) * np.exp(-np.maximum(st.s - st.flare * 0.7, 0) / (0.75 * st.flare + 1e-6))
    ring = st.n[:, None] * np.cos(a)[None, :, None] + st.b[:, None] * np.sin(a)[None, :, None]
    rr = r[:, None] * (shape(a, st) if shape else 1)
    if tip:
        rr[-1] *= 0.35
    v = (st.p[:, None] + ring * rr[..., None]).reshape(-1, 3)
    i = np.arange(len(st.p) - 1)[:, None] * sides + np.arange(sides)
    j = np.arange(len(st.p) - 1)[:, None] * sides + (np.arange(sides) + 1) % sides
    f = np.concatenate([np.stack([i, j, j + sides], -1).reshape(-1, 3), np.stack([i, j + sides, i + sides], -1).reshape(-1, 3)])
    if caps:
        n = len(v)
        v = np.vstack([v, st.p[0], st.p[-1]])
        k = np.arange(sides)
        m = (k + 1) % sides
        e = (len(st.p) - 1) * sides
        f = np.vstack([f, np.stack([np.full(sides, n), m, k], -1), np.stack([np.full(sides, n + 1), e + k, e + m], -1)])
    return v, f


def to_mesh(name, v, f):
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(v).tolist(), [], np.asarray(f).tolist())
    return me


def through(v, f, *modifiers):
    """The mesh after Blender's modifiers, given as (type, settings)."""
    ob = bpy.data.objects.new("work", to_mesh("work", v, f))
    bpy.context.scene.collection.objects.link(ob)
    for kind, settings in modifiers:
        m = ob.modifiers.new(kind, kind)
        for k, x in settings.items():
            setattr(m, k, x)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.calc_loop_triangles()
    vv, ff = np.empty(len(me.vertices) * 3, np.float32), np.empty(len(me.loop_triangles) * 3, np.int32)
    me.vertices.foreach_get("co", vv)
    me.loop_triangles.foreach_get("vertices", ff)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return vv.reshape(-1, 3).astype(float), ff.reshape(-1, 3)


def normals(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    fn = np.cross(b - a, c - a)
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    return unit(n)


class Smoother:
    def __init__(self, v, f):
        e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0)
        self.a, self.b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        self.count = np.maximum(np.bincount(self.a, minlength=len(v)), 1).astype(float)

    def mean(self, x):
        cols = x.reshape(len(x), -1)
        out = np.stack([np.bincount(self.a, cols[self.b, k], len(x)) / self.count for k in range(cols.shape[1])], 1)
        return out.reshape(x.shape)

    def smooth(self, v, rounds):
        """Taubin's two steps: it rounds the joints and keeps the thickness."""
        for _ in range(rounds):
            v = v + 0.52 * (self.mean(v) - v)
            v = v - 0.54 * (self.mean(v) - v)
        return v


def sample(img, u, v):
    """A grey picture that repeats, read between its pixels; v counts up."""
    h, w = img.shape
    x, y = (u % 1) * w - 0.5, ((1 - v) % 1) * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    g = lambda i, j: img[j % h, i % w]  # noqa: E731
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy


def bark(strands, thick, tile, relief, height, faces, ground, shape, voxel=0.0009):
    """One skin over all wood thicker than `thick`, with the bark's relief as real shape; thinner twigs are plain tubes.

    `relief` is the bark's depth on the trunk, metres. `ground` gives the soil's height: what lies under it goes.
    Returns places, triangles, normals, and uv for each corner.
    """
    big = [s for s in strands if s.r.max() >= thick]
    thin = [s for s in strands if s.r.max() < thick]
    trunk = max(s.r.max() for s in big)
    vs, fs, n = [], [], 0
    for s in big:
        s.wrap(tile)
        v, f = tube(s, 28 if s.r.max() > trunk * 0.4 else 14, shape if s.r.max() > trunk * 0.3 else None)
        vs.append(v)
        fs.append(f + n)
        n += len(v)
    v, f = through(np.vstack(vs), np.vstack(fs), ("REMESH", {"mode": "VOXEL", "voxel_size": voxel}))
    v = Smoother(v, f).smooth(v, 7)

    lines, owner, radius = np.vstack([s.p for s in big]), np.concatenate([np.full(len(s.p), i) for i, s in enumerate(big)]), \
        np.concatenate([s.r for s in big])
    tree = KDTree(len(lines))
    for i, p in enumerate(lines):
        tree.insert(p, i)
    tree.balance()
    whose = np.empty(len(v), int)
    for i, p in enumerate(v):
        whose[i] = owner[min(tree.find_n(p, 9), key=lambda h: h[2] - radius[h[1]])[1]]

    lift, thin_at = np.zeros(len(v)), np.zeros(len(v))
    for i, s in enumerate(big):
        m = np.flatnonzero(whose == i)
        if len(m):
            _, a, along, r = s.locate(v[m])
            lift[m] = sample(height, a / (2 * math.pi) * s.around, along)
            thin_at[m] = np.clip(r / (trunk * 0.72), 0.10, 1)
    lift = (lift - height.mean()) / (height.std() * 2.2)
    sm = Smoother(v, f)
    joint = np.zeros(len(v))
    joint[sm.a[whose[sm.a] != whose[sm.b]]] = 1
    for _ in range(4):
        joint = np.maximum(joint, sm.mean(joint) * 1.35)
    joint = np.clip(joint, 0, 1)
    for _ in range(10):
        lift = lift + joint * (sm.mean(lift) - lift)
    v = v + normals(v, f) * (np.clip(lift, -1.4, 1.2) * thin_at * relief)[:, None]
    fine_n = normals(v, f)

    keep = (v[f].mean(1)[:, 2] > ground(v[f].mean(1)[:, :2]) - 0.004)
    lv, lf = through(v, f[keep], ("DECIMATE", {"ratio": min(1, faces / keep.sum()), "use_collapse_triangulate": True}))
    used = np.unique(lf)
    back = np.full(len(lv), -1)
    back[used] = np.arange(len(used))
    lv, lf = lv[used], back[lf]
    tree = KDTree(len(v))
    for i, p in enumerate(v):
        tree.insert(p, i)
    tree.balance()
    hit = np.array([tree.find(p)[1] for p in lv])
    ln, own = fine_n[hit], whose[hit]

    lf = lf[(lf[:, 0] != lf[:, 1]) & (lf[:, 1] != lf[:, 2]) & (lf[:, 2] != lf[:, 0])]
    lf = lf[np.unique(np.sort(lf, axis=1), axis=0, return_index=True)[1]]
    face_of = own[lf[:, 0]]
    uv = np.zeros((len(lf), 3, 2))
    for i, s in enumerate(big):
        m = np.flatnonzero(face_of == i)
        if len(m):
            _, a, along, _ = s.locate(lv[lf[m]].reshape(-1, 3))
            u = (a / (2 * math.pi) * s.around).reshape(-1, 3)
            u -= s.around * np.round((u - u[:, :1]) / s.around)
            uv[m] = np.stack([u, along.reshape(-1, 3)], -1)

    vs, fs, ns, us, n = [lv], [lf], [ln], [uv], len(lv)
    for s in thin:
        keep = np.unique(np.r_[np.arange(0, len(s.p), 3), len(s.p) - 1])
        s = Strand(s.p[keep], s.r[keep]) if len(keep) > 2 else s
        sides = 4 if s.r.max() > 0.0011 else 3
        tv, tf = tube(s, sides, caps=False)
        ring = np.repeat(np.arange(len(s.p)), sides)
        at = np.stack([np.tile(np.arange(sides) * 0.02, len(s.p)), s.s[ring] / tile], -1)
        vs.append(tv)
        fs.append(tf + n)
        ns.append(unit(tv - s.p[ring]))
        us.append(at[tf])
        n += len(tv)
    return np.vstack(vs), np.vstack(fs), np.vstack(ns), np.vstack(us), len(lf)
