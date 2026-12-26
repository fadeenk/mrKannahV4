"""Small signed-distance toolkit: numpy fields in metres, meshed by Blender's bundled OpenVDB.

A field is a function of (x, y, z) arrays that returns distances; negative is inside. Smooth unions give
the blended shells that box and bevel modelling cannot.
"""

import bpy
import numpy as np
import openvdb as vdb


def sphere(p, c, r):
    x, y, z = p
    return np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - r


def ellipsoid(p, c, r):
    """Bounded approximation: exact on the surface, close near it."""
    x, y, z = (p[0] - c[0], p[1] - c[1], p[2] - c[2])
    k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
    k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def round_box(p, c, half, r):
    q = [np.abs(p[i] - c[i]) - (half[i] - r) for i in range(3)]
    out = np.sqrt(sum(np.maximum(v, 0.0) ** 2 for v in q))
    return out + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0.0) - r


def capsule(p, a, b, ra, rb=None):
    """Segment a-b with radius ra at a and rb at b."""
    rb = ra if rb is None else rb
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    t = sum((p[i] - a[i]) * d[i] for i in range(3)) / float(d @ d)
    t = np.clip(t, 0.0, 1.0)
    dist = np.sqrt(sum((p[i] - a[i] - d[i] * t) ** 2 for i in range(3)))
    return dist - (ra + (rb - ra) * t)


def cylinder(p, c, r, half_h, edge=0.0, axis=2):
    i, j = [k for k in range(3) if k != axis]
    rad = np.sqrt((p[i] - c[i]) ** 2 + (p[j] - c[j]) ** 2)
    dr = rad - (r - edge)
    dz = np.abs(p[axis] - c[axis]) - (half_h - edge)
    return np.sqrt(np.maximum(dr, 0) ** 2 + np.maximum(dz, 0) ** 2) + np.minimum(np.maximum(dr, dz), 0) - edge


def ring(p, c, big_r, half_w, half_h, edge):
    """Rounded-rectangle section swept around +Z."""
    rad = np.sqrt((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2)
    dr = np.abs(rad - big_r) - (half_w - edge)
    dz = np.abs(p[2] - c[2]) - (half_h - edge)
    return np.sqrt(np.maximum(dr, 0) ** 2 + np.maximum(dz, 0) ** 2) + np.minimum(np.maximum(dr, dz), 0) - edge


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def to_mesh(name, field, lo, hi, voxel, mat, coll):
    """Mesh the zero surface of `field` inside the box lo..hi."""
    axes = [np.arange(lo[i], hi[i] + voxel, voxel, dtype=np.float32) for i in range(3)]
    p = np.meshgrid(*axes, indexing="ij", sparse=True)
    band = voxel * 3
    d = np.clip(np.broadcast_to(field(p), [len(a) for a in axes]).astype(np.float32), -band, band)
    grid = vdb.FloatGrid(background=band)
    grid.copyFromArray(np.ascontiguousarray(d))
    pts, quads = grid.convertToQuads(isovalue=0.0)
    if not len(pts):
        raise ValueError(f"{name}: empty surface")
    verts = pts * voxel + np.asarray([a[0] for a in axes])
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist(), [], quads.tolist())
    me.shade_smooth()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob
