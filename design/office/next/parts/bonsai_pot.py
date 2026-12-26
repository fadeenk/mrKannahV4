"""Pot, soil, moss and pictures of the bonsai. Pictures are square numpy arrays, row 0 at the top."""

import math
import pathlib

import bpy
import numpy as np

from .bonsai_grow import unit, waves

ASSETS = pathlib.Path(__file__).resolve().parents[1] / "assets"


# ---------------------------------------------------------------- pictures

def load(folder, name, size):
    """A downloaded picture as sRGB numbers, rows from the top."""
    img = bpy.data.images.load(str(ASSETS / folder / f"{name}.jpg"), check_existing=False)
    img.scale(size, size)
    px = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(size, size, 4)[::-1, :, :3].astype(float)


def picture(name, px):
    """`px` as a packed image. The name's start picks the codec (tile_ and tex_: small; art_: fine)."""
    h, w = px.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    out = np.ones((h, w, 4), np.float32)
    out[..., :3] = np.clip(px, 0, 1)[::-1]
    img.pixels.foreach_set(out.ravel())
    img.pack()
    return img


def brighter(px, times):
    """An sRGB picture with so many times the light."""
    px = np.clip(px, 0, 1)
    light = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4) * times
    return np.where(light <= 0.0031308, light * 12.92, 1.055 * np.power(np.maximum(light, 1e-9), 1 / 2.4) - 0.055)


def cloud(size, rough, seed, stretch=(1, 1)):
    """Noise that repeats, 0..1: every frequency weighted by 1 / f^rough."""
    rng = np.random.default_rng(seed)
    fy, fx = np.fft.fftfreq(size)[:, None] * size * stretch[1], np.fft.rfftfreq(size)[None] * size * stretch[0]
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    z = np.fft.irfft2(np.fft.rfft2(rng.normal(size=(size, size))) / f**rough, s=(size, size))
    lo, hi = np.percentile(z, (1, 99))
    return np.clip((z - lo) / (hi - lo), 0, 1)


def grains(size, cells, seed):
    """A repeating floor of small stones: distance to the nearest stone's middle, to its edge, and its number."""
    rng = np.random.default_rng(seed)
    at = rng.random((cells, cells, 2)) * 0.8 + 0.1
    y, x = np.mgrid[0:size, 0:size] / size * cells
    cx, cy = x.astype(int), y.astype(int)
    best, second, who = np.full((size, size), 9.0), np.full((size, size), 9.0), np.zeros((size, size), int)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            gx, gy = (cx + i) % cells, (cy + j) % cells
            d = np.hypot(cx + i + at[gy, gx, 0] - x, cy + j + at[gy, gx, 1] - y)
            closer = d < best
            second = np.where(closer, best, np.minimum(second, d))
            who = np.where(closer, gy * cells + gx, who)
            best = np.where(closer, d, best)
    return best, second - best, who


def mix(a, b, t):
    # A picture's shares have no colour axis yet; a list of points brings its own.
    t = np.asarray(t)[..., None] if np.ndim(t) == 2 and np.shape(t)[1] != 1 else t
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def bark_picture(folder, size, gain, sat, tint, deep=1.2):
    """The bark's colour with its own cracks darkened, because the page has no normal map to show them."""
    px, ao = load(folder, "diff", size), load(folder, "ao", size)[..., :1]
    grey = px.mean(-1, keepdims=True)
    return np.clip((grey + (px - grey) * sat) * gain * np.asarray(tint), 0, 1) * np.clip(ao, 0, 1) ** deep


def height(folder, size):
    return load(folder, "disp", size)[..., 0]


def soil_picture(size, seed, half, moss_share):
    """The soil from above: moss in cushions, small baked clay between them. Returns it and the share of moss."""
    moss = load("bonsai-Moss002", "diff", size // 2)
    moss = np.tile(moss, (2, 2, 1))
    grey = moss.mean(-1, keepdims=True)
    moss = np.clip((grey + (moss - grey) * 0.80) * np.array([1.08, 0.98, 0.95]), 0, 1)
    moss = moss * (0.72 + 0.5 * cloud(size, 1.5, seed + 1))[..., None]
    d, edge, who = grains(size, int(2 * half / 0.0032), seed)
    rng = np.random.default_rng(seed)
    tones = np.array([(0.50, 0.36, 0.23), (0.42, 0.29, 0.18), (0.58, 0.45, 0.31), (0.30, 0.24, 0.19), (0.45, 0.42, 0.38)])
    stone = tones[rng.integers(0, len(tones), who.max() + 1)][who] * (0.75 + 0.4 * rng.random(who.max() + 1))[who][..., None]
    stone = stone * np.clip(0.25 + edge * 2.6, 0, 1)[..., None] * (0.9 + 0.2 * cloud(size, 0.6, seed + 2))[..., None]
    y, x = np.mgrid[0:size, 0:size] / size * 2 * half - half
    w = np.clip((moss_share(np.stack([x, -y], -1).reshape(-1, 2)).reshape(size, size) + (cloud(size, 0.7, seed + 3) - 0.5) * 0.5) * 5, 0, 1)
    return mix(stone, moss, w)


def clay_picture(size, base, dark, light, seed):
    """Unglazed clay: fired unevenly, with fine grains and the marks of the hand along the wall."""
    px = mix(dark, base, np.clip(cloud(size, 1.6, seed) * 1.5, 0, 1))
    px = mix(px, light, np.clip(cloud(size, 1.2, seed + 1, (0.25, 2.5)) - 0.55, 0, 1) * 0.9)
    speck = cloud(size, 0.15, seed + 2)
    return px * (0.88 + 0.24 * speck)[..., None]


# ---------------------------------------------------------------- pot

class Pot:
    """A pot from its outline seen from above (half sizes a and b, and how square it is), its height and how far its
    wall leans out."""

    def __init__(self, a, b, square, tall, flare):
        self.a, self.b, self.square, self.tall, self.flare = a, b, square, tall, flare
        self.wall, self.lip, self.foot = 0.007, 0.006, 0.008

    def outline(self, t, inset=0.0):
        """Points around the pot; `inset` moves them in by so many metres."""
        c, s = np.cos(t), np.sin(t)
        e = 2 / self.square
        x, y = np.sign(c) * np.abs(c) ** e, np.sign(s) * np.abs(s) ** e
        return np.stack([(self.a - inset) * x, (self.b - inset) * y], -1)

    def reach(self, xy):
        """0 in the middle, 1 at the inside of the wall."""
        q = self.square
        a, b = self.a - self.wall - 0.001, self.b - self.wall - 0.001
        return ((np.abs(xy[..., 0]) / a) ** q + (np.abs(xy[..., 1]) / b) ** q) ** (1 / q)

    def turns(self, n):
        """Angles that lie evenly along the outline."""
        t = np.linspace(0, 2 * math.pi, 4096)
        p = self.outline(t)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        return np.interp(np.linspace(0, s[-1], n, endpoint=False), s, t), s[-1]

    def mesh(self, n=88, tile=0.12):
        """Points, triangles, uv per corner, and for each point how close it is to an edge, where hands polish the clay."""
        h, f, w, lip = self.tall, self.foot, self.wall, self.lip
        fl = self.flare * h
        low, high = f + 0.004, h - lip - 0.004
        body = [(fl + 0.010, f - 0.001), (fl + 0.003, f), (fl + 0.0006, f + 0.003),
                # A sunk panel.
                (fl * 0.86, low + 0.004), (fl * 0.85 + 0.0016, low + 0.0052), (fl * 0.30 + 0.0016, high - 0.0052), (fl * 0.29, high - 0.004),
                (0.0008, high), (0.0, high + 0.002), (-0.0040, h - lip), (-0.0048, h - lip + 0.0008), (-0.0048, h - 0.0012),
                (-0.0038, h - 0.0002), (-0.0022, h), (w - 0.002, h), (w - 0.0006, h - 0.0008), (w, h - 0.003), (w + 0.002, h - 0.020)]
        t, around = self.turns(n)
        rings = np.stack([np.column_stack([self.outline(t, i), np.full(n, z)]) for i, z in body])
        q = np.array(body)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
        v = rings.reshape(-1, 3)
        i = (np.arange(len(body) - 1)[:, None] * n + np.arange(n)).ravel()
        j = (np.arange(len(body) - 1)[:, None] * n + (np.arange(n) + 1) % n).ravel()
        tris = np.concatenate([np.stack([i, j, j + n], -1), np.stack([i, j + n, i + n], -1)])
        k = np.tile(np.arange(n), len(body) - 1)
        reps = max(1, round(around / tile))
        u0, u1 = k / n * reps, (k + 1) / n * reps
        v0, v1 = np.repeat(s[:-1], n) / tile, np.repeat(s[1:], n) / tile
        uv = np.concatenate([np.stack([np.stack(x, -1) for x in ((u0, v0), (u1, v0), (u1, v1))], 1),
                             np.stack([np.stack(x, -1) for x in ((u0, v0), (u1, v1), (u0, v1))], 1)])
        thin = np.repeat(np.exp(-np.minimum(np.abs(q[:, 1] - (h - 0.0008)), np.abs(q[:, 1] - (h - lip))) / 0.0012), n)
        parts = [(v, tris, uv, thin)]
        # The underside, and the feet.
        c = np.arange(n)
        under = np.vstack([v[:n], [[0, 0, f - 0.001]]])
        ut = np.stack([np.full(n, n), (c + 1) % n, c], -1)
        parts.append((under, ut, under[ut][..., :2] / tile, np.zeros(n + 1)))
        for turn, way in ((0, 1), (math.pi, -1), (math.pi, 1), (0, -1)):
            corner = math.atan2(self.b, self.a) * way + turn
            parts.append(self.one_foot(math.atan2(math.sin(corner) * self.a, math.cos(corner) * self.b), tile))
        return parts

    def one_foot(self, mid, tile):
        """A low cloud foot that follows the wall and comes in towards the table."""
        f, fl = self.foot, self.flare * self.tall
        m = 11
        t = mid + np.linspace(-0.36, 0.36, m)
        w = np.sqrt(np.clip(1 - (np.linspace(-1, 1, m)) ** 4, 0, 1))
        rings = []
        for inset, z in ((fl + 0.0035, f + 0.0016), (fl + 0.0010, f - 0.0006), (fl + 0.0025, 0.0006), (fl + 0.004, 0.0),
                         (fl + 0.016, 0.0), (fl + 0.018, f)):
            o = self.outline(t, inset)
            zz = np.where(z < f - 0.003, z + (1 - w) * (f - z) * 0.95, z)
            rings.append(np.column_stack([o, zz]))
        v = np.vstack(rings)
        r = len(rings)
        i = (np.arange(r - 1)[:, None] * m + np.arange(m - 1)).ravel()
        tris = np.concatenate([np.stack([i, i + m + 1, i + 1], -1), np.stack([i, i + m, i + m + 1], -1)])
        return v, tris, np.stack([v[tris][..., 0] + v[tris][..., 1], v[tris][..., 2]], -1) / tile, np.zeros(len(v))


# ---------------------------------------------------------------- soil

class Soil:
    """The ground in the pot: a low dome, higher at the trunk, with cushions of moss."""

    def __init__(self, pot, seed, share, at):
        self.pot, self.seed, self.dome, self.share, self.at = pot, seed, 0.007, share, np.asarray(at, float)
        self.edge = pot.tall - 0.0055

    def moss(self, xy):
        """Above 0 where moss grows."""
        near = np.exp(-(np.linalg.norm(xy - self.at, axis=-1) / 0.055) ** 2)
        return waves(xy, 0.055, self.seed) * 0.5 + self.share - 0.5 + near * 0.25 - np.clip(self.pot.reach(xy) - 0.86, 0, 1) * 3

    def __call__(self, xy):
        r = np.clip(self.pot.reach(xy), 0, 1)
        near = np.exp(-(np.linalg.norm(xy - self.at, axis=-1) / 0.045) ** 2)
        m = np.clip(self.moss(xy) * 4, 0, 1)
        cushion = (np.abs(waves(xy, 0.020, self.seed + 1)) * 0.0022 + 0.0020) * m
        return self.edge + self.dome * (1 - r**2) + near * 0.005 + cushion + waves(xy, 0.007, self.seed + 2) * 0.0004

    def mesh(self, rings=18, n=78):
        t, _ = self.pot.turns(n)
        e = self.pot.outline(t, self.pot.wall - 0.0005)
        f = np.linspace(0, 1, rings + 1)[1:] ** 0.85
        xy = np.vstack([[[0, 0]], (f[:, None, None] * e[None]).reshape(-1, 2)])
        v = np.column_stack([xy, self(xy)])
        c = np.arange(n)
        tris = [np.stack([np.zeros(n, int), 1 + c, 1 + (c + 1) % n], -1)]
        i = (1 + np.arange(rings - 1)[:, None] * n + c).ravel()
        j = (1 + np.arange(rings - 1)[:, None] * n + (c + 1) % n).ravel()
        tris += [np.stack([i, i + n, j + n], -1), np.stack([i, j + n, j], -1)]
        return v, np.concatenate(tris)

    def scatter(self, count, rng, on_moss):
        """Points on the ground, on the moss or beside it."""
        xy = rng.uniform(-1, 1, (count * 12, 2)) * [self.pot.a, self.pot.b]
        m = self.moss(xy)
        xy = xy[(self.pot.reach(xy) < 0.95) & ((m > 0.10) if on_moss else (m < 0.02))][:count]
        return np.column_stack([xy, self(xy)])


def stones(at, size, rng):
    """Small rounded stones: an octahedron each, squeezed and turned. Returns points, triangles, normals, colours."""
    o = np.array([[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], float)
    t = np.array([[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]])
    m = len(at)
    p = o[None] * rng.uniform(0.6, 1.1, (m, 6, 1)) * (size * rng.uniform(0.6, 1.4, (m, 1, 1))) * [1, 1, 0.75]
    a = rng.uniform(0, 2 * math.pi, m)
    c, s = np.cos(a)[:, None], np.sin(a)[:, None]
    p = np.stack([p[..., 0] * c - p[..., 1] * s, p[..., 0] * s + p[..., 1] * c, p[..., 2]], -1)
    n = unit(p)
    tones = np.array([(0.33, 0.20, 0.10), (0.23, 0.13, 0.065), (0.42, 0.30, 0.18), (0.16, 0.13, 0.11), (0.36, 0.33, 0.29)])
    col = tones[rng.integers(0, len(tones), m)] * rng.uniform(0.7, 1.2, (m, 1))
    v = (p + at[:, None] + [0, 0, size * 0.25]).reshape(-1, 3)
    return v, (t[None] + np.arange(m)[:, None, None] * 6).reshape(-1, 3), n.reshape(-1, 3), np.repeat(col, 6, 0)
