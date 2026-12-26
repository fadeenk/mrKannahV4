"""Shapes for the balcony, gathered into one mesh per material. Every shape knows its own normals, so round things
look round with few triangles. Blender axes: the city is toward -Y."""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

# In the order of balcony_textures.CELLS: 4 x 4 cells, row by row from the top.
CELLS = ("leaf", "pothos", "blade", "flower", "terracotta", "glaze", "cream", "cushion",
         "blanket", "paint", "soil", "bark", "door", "shell", "brass", "book")
INSET = 0.03


def cell(name, u, v):
    """Picture coordinates of a point (0 to 1) in one cell, a little inside its border."""
    row, col = divmod(CELLS.index(name), 4)
    u, v = (min(1.0, max(0.0, t)) * (1 - 2 * INSET) + INSET for t in (u, v))
    return (col + u) / 4, (3 - row + v) / 4


def at(x, y, z, turn=0.0, tilt=0.0, roll=0.0):
    """Place and turn: degrees about Z, then X, then Y of the thing itself."""
    r = math.radians
    return (Matrix.Translation((x, y, z)) @ Matrix.Rotation(r(turn), 4, "Z") @ Matrix.Rotation(r(tilt), 4, "X")
            @ Matrix.Rotation(r(roll), 4, "Y"))


class Shapes:
    """One mesh in the making, with one material."""

    def __init__(self, name, mat):
        self.name, self.mat = name, mat
        self.verts, self.normals, self.faces, self.uvs = [], [], [], []

    def add(self, verts, normals, faces, uvs, m=None):
        start = len(self.verts)
        if m is not None:
            turn = m.to_3x3().inverted_safe().transposed()
            verts = [m @ Vector(v) for v in verts]
            normals = [(turn @ Vector(n)).normalized() for n in normals]
        self.verts += [Vector(v) for v in verts]
        self.normals += [Vector(n) for n in normals]
        self.faces += [tuple(start + i for i in f) for f in faces]
        self.uvs += [[uvs[i] for i in f] for f in faces]

    def box(self, size, m, bevel=0.002, segments=2, look=None):
        """A box around the origin of `m` with rounded edges."""
        h = Vector(size) / 2
        r = min(bevel, *(c * 0.48 for c in h))
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2.0)
        for v in bm.verts:
            v.co = Vector((v.co.x * h.x, v.co.y * h.y, v.co.z * h.z))
        if r > 0:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=segments, profile=0.5, affect="EDGES")
        bm.verts.index_update()
        core = h - Vector((r, r, r))
        verts, normals, uvs = [], [], []
        if r > 0:
            for v in bm.verts:
                n = Vector([c - max(-k, min(k, c)) for c, k in zip(v.co, core)])
                verts.append(v.co.copy())
                normals.append(n.normalized())
            faces = [[v.index for v in f.verts] for f in bm.faces]
        else:
            faces = []
            for f in bm.faces:
                faces.append(list(range(len(verts), len(verts) + len(f.verts))))
                verts += [v.co.copy() for v in f.verts]
                normals += [f.normal.copy()] * len(f.verts)
        bm.free()
        big = sorted(range(3), key=lambda i: -h[i])
        for v in verts:
            uvs.append(cell(look, v[big[1]] / h[big[1]] / 2 + 0.5, v[big[0]] / h[big[0]] / 2 + 0.5) if look else (0, 0))
        self.add(verts, normals, faces, uvs, m)

    def span(self, x0, x1, y0, y1, z0, z1, bevel=0.002, segments=2, look=None):
        """The same box from its bounds."""
        self.box((x1 - x0, y1 - y0, z1 - z0), Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)),
                 bevel, segments, look)

    def tube(self, points, r, sides=8, look=None, r_end=None, caps=True, m=None, closed=False):
        """A round bar along points; it may get thinner toward its end."""
        pts = [Vector(p) for p in points]
        n = len(pts)
        verts, normals, uvs, faces = [], [], [], []
        side = None
        for i, p in enumerate(pts):
            back, on = (pts[(i - 1) % n], pts[(i + 1) % n]) if closed else (pts[max(0, i - 1)], pts[min(n - 1, i + 1)])
            t = (on - back).normalized()
            if side is None:
                side = t.orthogonal().normalized()
            side = (side - t * side.dot(t)).normalized()
            other = t.cross(side)
            radius = r + ((r_end if r_end is not None else r) - r) * i / max(1, n - 1)
            for k in range(sides + 1):
                a = 2 * math.pi * k / sides
                d = side * math.cos(a) + other * math.sin(a)
                verts.append(p + d * radius)
                normals.append(d)
                uvs.append(cell(look, k / sides, i / max(1, n - 1)) if look else (0, 0))
        ring = sides + 1
        for i in range(n if closed else n - 1):
            a, b = i * ring, ((i + 1) % n) * ring
            faces += [(a + k, a + k + 1, b + k + 1, b + k) for k in range(sides)]
        if caps and not closed:
            for i, sign in ((0, -1), (n - 1, 1)):
                start = len(verts)
                t = (pts[1] - pts[0] if i == 0 else pts[-1] - pts[-2]).normalized() * sign
                verts += [verts[i * ring + k].copy() for k in range(sides)]
                normals += [t] * sides
                uvs += [uvs[i * ring]] * sides
                loop = list(range(start, start + sides))
                faces.append(tuple(loop if sign > 0 else reversed(loop)))
        self.add(verts, normals, faces, uvs, m)

    def bar(self, a, b, r, sides=8, look=None, caps=True, m=None):
        self.tube([a, b], r, sides, look, caps=caps, m=m)

    def lathe(self, profile, m, steps=24, look=None, sharp=38.0, turns=1.0):
        """Turns (radius, height) points about Z. A corner sharper than `sharp` degrees stays an edge."""
        runs, run = [], [Vector((*profile[0], 0))]
        pts = [Vector((*p, 0)) for p in profile]
        for i in range(1, len(pts)):
            run.append(pts[i])
            if i < len(pts) - 1 and (pts[i] - run[-2]).length and (pts[i + 1] - pts[i]).length:
                if (pts[i] - run[-2]).angle(pts[i + 1] - pts[i]) > math.radians(sharp):
                    runs.append(run)
                    run = [pts[i]]
        runs.append(run)
        length = sum((b - a).length for a, b in zip(pts, pts[1:])) or 1
        done = 0.0
        for run in runs:
            verts, normals, uvs, faces = [], [], [], []
            for i, p in enumerate(run):
                t = run[min(len(run) - 1, i + 1)] - run[max(0, i - 1)]
                n = Vector((t.y, -t.x, 0)).normalized()
                v = (done + sum((b - a).length for a, b in zip(run[:i + 1], run[1:i + 1]))) / length
                for k in range(steps + 1):
                    a = 2 * math.pi * k / steps
                    verts.append((p.x * math.cos(a), p.x * math.sin(a), p.y))
                    normals.append((n.x * math.cos(a), n.x * math.sin(a), n.y))
                    around = (k / steps * turns) % 1 if turns != 1 else k / steps
                    uvs.append(cell(look, around, v) if look else (0, 0))
            ring = steps + 1
            for i in range(len(run) - 1):
                a, b = i * ring, (i + 1) * ring
                for k in range(steps):
                    f = [a + k, a + k + 1, b + k + 1, b + k]
                    if run[i].x < 1e-6:
                        f = [a + k, b + k + 1, b + k]
                    elif run[i + 1].x < 1e-6:
                        f = [a + k, a + k + 1, b + k]
                    faces.append(tuple(f))
            done += sum((b - a).length for a, b in zip(run, run[1:]))
            self.add(verts, normals, faces, uvs, m)

    def ball(self, r, m, look=None, steps=16, rings=10):
        profile = [(r * math.sin(math.pi * i / rings), -r * math.cos(math.pi * i / rings)) for i in range(rings + 1)]
        self.lathe(profile, m, steps, look, sharp=180)

    def leaf(self, m, length, width, look, bend=0.25, fold=0.25, wide=0.38):
        """A leaf that grows along +Y of `m`, folded on its rib and bent down at its tip: 16 triangles."""
        rest = 1 - wide
        rows = [(0.0, 0.0), (wide * 0.40, 0.66), (wide, 1.0), (wide + rest * 0.42, 0.80), (wide + rest * 0.78, 0.38), (1.0, 0.0)]
        verts, uvs, normals = [], [], []

        def put(t, side):
            w = side * width / 2 * dict(rows).get(t, 0.0)
            verts.append((w, t * length, abs(w) * fold - bend * length * t * t))
            normals.append(Vector((-side * fold * 0.9, 2 * bend * t, 1)).normalized())
            uvs.append(cell(look, 0.5 + side * 0.47 * dict(rows)[t], t))
        put(0.0, 0)
        for t, _ in rows[1:-1]:
            for s in (-1, 0, 1):
                put(t, s)
        put(1.0, 0)
        last = 3 * len(rows) - 8
        faces = [(0, 2, 1), (0, 3, 2), (last, last + 1, last + 3), (last + 1, last + 2, last + 3)]
        for k in range(1, last, 3):
            faces += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4)]
        self.add(verts, normals, faces, uvs, m)

    def strip(self, points, widths, look, normal=(0, 0, 1), m=None):
        """A flat blade along points, as wide as `widths` says."""
        pts = [Vector(p) for p in points]
        verts, normals, uvs = [], [], []
        for i, (p, w) in enumerate(zip(pts, widths)):
            t = (pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            side = t.cross(Vector(normal)).normalized()
            n = side.cross(t).normalized()
            for s in (-1, 1):
                verts.append(p + side * (s * w / 2))
                normals.append(n)
                uvs.append(cell(look, 0.5 + s * 0.4, i / (len(pts) - 1)))
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(pts) - 1)]
        self.add(verts, normals, faces, uvs, m)

    def sheet(self, point, nu, nv, look, m=None, repeat=(1, 1)):
        """A cloth: point(u, v) gives each place on it."""
        e = 1e-3
        verts, normals, uvs = [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                p = Vector(point(u, v))
                du = Vector(point(min(1, u + e), v)) - Vector(point(max(0, u - e), v))
                dv = Vector(point(u, min(1, v + e))) - Vector(point(u, max(0, v - e)))
                verts.append(p)
                normals.append(du.cross(dv).normalized())
                uvs.append(cell(look, u * repeat[0] % 1.0001, v * repeat[1] % 1.0001))
        w = nu + 1
        faces = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nv) for i in range(nu)]
        self.add(verts, normals, faces, uvs, m)

    def to_object(self, coll):
        # The page turns the normal of a face it sees from behind, so each face must wind the way its normals point.
        for i, f in enumerate(self.faces):
            a, b, c = (self.verts[k] for k in f[:3])
            if (b - a).cross(c - a).dot(sum((self.normals[k] for k in f), Vector())) < 0:
                self.faces[i], self.uvs[i] = f[::-1], self.uvs[i][::-1]
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.verts, [], self.faces)
        me.materials.append(self.mat)
        layer = me.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", [c for face in self.uvs for uv in face for c in uv])
        for p in me.polygons:
            p.use_smooth = True
        me.normals_split_custom_set_from_vertices(self.normals)
        me.update()
        ob = bpy.data.objects.new(self.name, me)
        coll.objects.link(ob)
        return ob

    @property
    def triangles(self):
        return sum(len(f) - 2 for f in self.faces)
