"""Needles for the bonsai, every one of them real shape: the page draws no cut-out pictures with smooth edges."""

import math

import numpy as np

from .bonsai_grow import unit


def frames(out, rng):
    """Two directions across each `out`, turned at random."""
    ref = np.where(np.abs(out[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])
    a = unit(np.cross(ref, out))
    b = np.cross(out, a)
    t = rng.uniform(0, 2 * math.pi, len(out))
    c, s = np.cos(t)[:, None], np.sin(t)[:, None]
    return a * c + b * s, b * c - a * s


def apart(points, order, gap):
    """Picks points in the given order that keep a distance to each other."""
    cell, got = {}, []
    for i in order:
        k = tuple(np.floor(points[i] / gap).astype(int))
        near = [j for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) for j in cell.get((k[0] + x, k[1] + y, k[2] + z), ())]
        if all(((points[i] - points[j]) ** 2).sum() > gap * gap for j in near):
            cell.setdefault(k, []).append(i)
            got.append(i)
    return np.array(got, int)


def needles(at, out, each, length, width, dark, light, rng):
    """A tuft at each shoot tip: needles all around the last bit of the shoot, and a pale bud in the middle.

    Returns triangles that share no points: places, normals and colours per corner, and for each triangle the point
    that its shade is taken at and the way it looks out there.
    """
    m = len(at)
    k = m * each
    who = np.repeat(np.arange(m), each)
    o, (a, b) = out[who], frames(out, rng)
    a, b = a[who], b[who]
    turn = np.tile(np.arange(each) * 2.39996, m) + rng.normal(0, 0.25, k)
    share = np.tile((np.arange(each) + 0.5) / each, m)
    lean = np.radians(12 + 62 * share**0.8) + rng.normal(0, 0.10, k)
    ring = a * np.cos(turn)[:, None] + b * np.sin(turn)[:, None]
    d = unit(o * np.cos(lean)[:, None] + ring * np.sin(lean)[:, None] + np.array([0, 0, 0.10]))
    base = at[who] - o * (share * 0.009)[:, None] + ring * 0.0007
    size = length * rng.uniform(0.78, 1.12, k) * np.repeat(rng.uniform(0.85, 1.12, m), each)
    side = unit(np.cross(d, ring) + rng.normal(0, 0.18, (k, 3)))
    face = unit(np.cross(side, d))
    flip = (face * ring).sum(1) < 0
    side[flip], face[flip] = -side[flip], -face[flip]
    w = width * rng.uniform(0.85, 1.15, k)[:, None]
    tip = base + d * size[:, None]
    p = np.stack([base - side * w / 2, base + side * w / 2, tip], 1)
    soft = unit(face * 0.55 + ring * 0.25 + o * 0.35 + np.array([0, 0, 0.25]))
    n = np.stack([unit(soft - side * 0.35), unit(soft + side * 0.35), unit(soft + d * 0.2)], 1)
    hue = np.clip(np.repeat(rng.normal(0.5, 0.22, m), each) + rng.normal(0, 0.16, k), 0, 1)[:, None]
    body = np.asarray(dark) * (1 - hue) + np.asarray(light) * hue
    old = rng.random(k) < 0.012
    body[old] = (0.20, 0.105, 0.035)
    c = np.stack([body * 0.66, body * 0.66, body * 1.30], 1)
    green = (p, n, c, base + d * size[:, None] * 0.55, unit(o + ring * 0.5))

    q = 3
    t = np.arange(q) * 2 * math.pi / q
    a, b = frames(out, rng)
    foot = at[:, None] + (a[:, None] * np.cos(t)[None, :, None] + b[:, None] * np.sin(t)[None, :, None]) * 0.0010 - out[:, None] * 0.002
    top = at + out * 0.0062
    p = np.stack([foot, np.roll(foot, -1, 1), np.repeat(top[:, None], q, 1)], 2).reshape(-1, 3, 3)
    ro = np.repeat(out, q, 0)
    mid = unit(p.mean(1) - np.repeat(at, q, 0) + ro * 0.001)
    c = np.tile(np.array([[0.20, 0.13, 0.07], [0.20, 0.13, 0.07], [0.52, 0.43, 0.30]]), (len(p), 1, 1))
    buds = (p, np.repeat(mid[:, None], 3, 1), c, np.repeat(top, q, 0), ro)
    return [np.concatenate(x) for x in zip(green, buds)]
