"""Shapes and materials that the bookshelf and the On Air corner are built from (Blender only)."""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

import back_textures as T

OUT = T.OUT


class Kit:
    """Makes objects in one collection. Everything is in metres, in the room's axes unless a root moves it."""

    def __init__(self, B, coll, mats):
        self.B, self.coll, self.m = B, coll, mats
        self.root, self.area = None, "Shelf"

    # ------------------------------------------------------------ placing

    def at(self, x, y, z, turn=0.0, tilt=(0.0, 0.0)):
        """What is made next hangs under a new root here, turned about the vertical (degrees)."""
        self.root = bpy.data.objects.new("Root", None)
        self.coll.objects.link(self.root)
        self.root.location = (x, y, z)
        self.root.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(turn))
        return self

    def world(self):
        self.root = None
        return self

    def _keep(self, ob):
        ob["area"] = self.area
        if self.root:
            ob.parent = self.root
        return ob

    def _mesh(self, name, verts, faces, mat, uvs=None, angle=40, smooth=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], faces)
        if uvs:
            layer = me.uv_layers.new(name="UVMap")
            flat = [uv for face in uvs for uv in face]
            for loop, uv in zip(layer.data, flat):
                loop.uv = uv
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
            me.set_sharp_from_angle(angle=math.radians(angle))
        me.materials.append(mat)
        me.update()
        ob = bpy.data.objects.new(name, me)
        self.coll.objects.link(ob)
        return self._keep(ob)

    # ------------------------------------------------------------ shapes

    def block(self, name, x0, x1, y0, y1, z0, z1, mat, bevel=0.002, segments=1):
        ob = self.B.box(name, x0, x1, y0, y1, z0, z1, mat, self.coll, bevel=bevel)
        for m in ob.modifiers:
            m.segments = segments
        return self._keep(ob)

    def disc(self, name, r, depth, at, mat, axis="Z", sides=32, bevel=0.0015):
        ob = self.B.cylinder(name, r, depth, at, mat, self.coll, axis=axis, verts=sides, bevel=bevel)
        for m in ob.modifiers:
            m.segments = 1
        return self._keep(ob)

    def lathe(self, name, profile, mat, at=(0, 0, 0), sides=32, angle=35):
        """Turns a profile of (radius, height) points about the vertical."""
        verts, faces, rings = [], [], []
        for r, z in profile:
            if r < 1e-6:
                rings.append([len(verts)])
                verts.append((at[0], at[1], at[2] + z))
            else:
                rings.append(list(range(len(verts), len(verts) + sides)))
                verts += [(at[0] + r * math.cos(2 * math.pi * k / sides), at[1] + r * math.sin(2 * math.pi * k / sides), at[2] + z)
                          for k in range(sides)]
        for a, b in zip(rings, rings[1:]):
            for k in range(sides):
                j = (k + 1) % sides
                if len(a) == 1 and len(b) > 1:
                    faces.append((a[0], b[k], b[j]))
                elif len(b) == 1 and len(a) > 1:
                    faces.append((a[k], b[0], a[j]))
                elif len(a) > 1:
                    faces.append((a[k], b[k], b[j], a[j]))
        return self._mesh(name, verts, faces, mat, angle=angle)

    def tube(self, name, pts, r, mat, sides=8, closed=False, smooth=0, caps=True):
        """A round bar along points. `r` is one radius or one per point. `smooth` rounds the path that many times."""
        pts = [Vector(p) for p in pts]
        radii = list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)
        for _ in range(smooth):
            new, nr = [], []
            pairs = list(zip(pts, pts[1:] + pts[:1], radii, radii[1:] + radii[:1]))
            if not closed:
                pairs = pairs[:-1]
                new.append(pts[0])
                nr.append(radii[0])
            for a, b, ra, rb in pairs:
                new += [a.lerp(b, 0.25), a.lerp(b, 0.75)]
                nr += [ra * 0.75 + rb * 0.25, ra * 0.25 + rb * 0.75]
            if not closed:
                new.append(pts[-1])
                nr.append(radii[-1])
            pts, radii = new, nr
        n = len(pts)
        tangents = []
        for i in range(n):
            a = pts[i - 1] if i or closed else pts[0]
            b = pts[(i + 1) % n] if i < n - 1 or closed else pts[-1]
            tangents.append((b - a).normalized())
        side = tangents[0].orthogonal().normalized()
        verts, faces = [], []
        for i, (p, t) in enumerate(zip(pts, tangents)):
            side = (side - t * side.dot(t)).normalized()
            up = t.cross(side)
            verts += [p + (side * math.cos(a) + up * math.sin(a)) * radii[i] for a in (2 * math.pi * k / sides for k in range(sides))]
        for i in range(n if closed else n - 1):
            a, b = i * sides, ((i + 1) % n) * sides
            faces += [(a + k, a + (k + 1) % sides, b + (k + 1) % sides, b + k) for k in range(sides)]
        if not closed and caps:
            faces += [tuple(range(sides))[::-1], tuple(range((n - 1) * sides, n * sides))]
        return self._mesh(name, verts, faces, mat, angle=50)

    def ring(self, name, radius, r, mat, at=(0, 0, 0), normal=(0, 0, 1), steps=40, sides=8, arc=None):
        """A round bar bent to a circle, or to the arc (from, to) in degrees."""
        n = Vector(normal).normalized()
        u = n.orthogonal().normalized()
        v = n.cross(u)
        lo, hi = arc or (0, 360)
        count = steps if not arc else steps + 1
        pts = [Vector(at) + (u * math.cos(a) + v * math.sin(a)) * radius
               for a in (math.radians(lo + (hi - lo) * k / steps) for k in range(count))]
        return self.tube(name, pts, r, mat, sides=sides, closed=not arc)

    def ball(self, name, r, mat, at=(0, 0, 0), sides=24, scale=(1, 1, 1)):
        rings = max(6, sides // 2)
        profile = [(r * math.sin(math.pi * k / rings), -r * math.cos(math.pi * k / rings) * scale[2]) for k in range(rings + 1)]
        profile[0], profile[-1] = (0.0, -r * scale[2]), (0.0, r * scale[2])
        ob = self.lathe(name, profile, mat, at=(0, 0, 0), sides=sides, angle=80)
        ob.data.transform(Matrix.Translation(Vector(at)) @ Matrix.Diagonal((scale[0], scale[1], 1, 1)))
        return ob

    def plate(self, name, outline, depth, mat, at=(0, 0, 0), axes=("x", "z"), bevel=0.0):
        """A flat shape with straight sides: outline points on two axes, `depth` along the third."""
        third = ({"x", "y", "z"} - set(axes)).pop()
        put = lambda a, b, c: Vector(at) + Vector([{axes[0]: a, axes[1]: b, third: c}[k] for k in "xyz"])  # noqa: E731
        n = len(outline)
        verts = [put(a, b, 0) for a, b in outline] + [put(a, b, depth) for a, b in outline]
        faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
        faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        ob = self._mesh(name, verts, faces, mat)
        if bevel:
            self.B.finish(ob, bevel, self.coll)
            for m in ob.modifiers:
                m.segments = 1
        return ob

    def picture(self, name, cell, corners, mat):
        """One flat quad with a picture of prints.png on it. Corners: low left, low right, top right, top left."""
        return self._sheet(name, corners, [(0, 1, 2, 3)], mat, [self.corners(cell)])

    @staticmethod
    def corners(cell):
        x, y, w, h = T.PRINTS[cell]
        s, e = T.PRINTS_PX, 1.0
        u0, u1, v0, v1 = (x + e) / s, (x + w - e) / s, 1 - (y + h - e) / s, 1 - (y + e) / s
        return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]

    def leaf(self, name, cell, base, tip, up, width, mat, shape, fold=0.18, droop=0.0, rows=6):
        """A leaf from `base` to `tip`, folded along its midrib. `shape(t)` is its half width, 0 to 1, along it."""
        base, tip, up = Vector(base), Vector(tip), Vector(up)
        along = tip - base
        side = along.cross(up).normalized()
        lift = side.cross(along).normalized()
        (u0, v0), (u1, _), (_, v1), _ = self.corners(cell)
        verts, coords = [], []
        for i in range(rows + 1):
            t = i / rows
            mid = base + along * t + lift * (math.sin(math.pi * t) * droop * along.length)
            half = max(0.001, shape(t)) * width
            for k in (-1, 0, 1):
                verts.append(mid + side * (k * half) + lift * (abs(k) * half * fold))
                coords.append((u0 + (u1 - u0) * (0.5 + 0.5 * k * max(0.06, shape(t))), v0 + (v1 - v0) * t))
        faces, uvs = [], []
        for i in range(rows):
            for k in range(2):
                ids = (i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3)
                faces.append(ids)
                uvs.append([coords[j] for j in ids])
        me = self._sheet(name, verts, faces, mat, uvs)
        return me

    def _sheet(self, name, verts, faces, mat, uvs):
        """An open surface, smooth all over, seen from both sides."""
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], faces)
        layer = me.uv_layers.new(name="UVMap")
        for loop, uv in zip(layer.data, [uv for face in uvs for uv in face]):
            loop.uv = uv
        for p in me.polygons:
            p.use_smooth = True
        me.materials.append(mat)
        ob = bpy.data.objects.new(name, me)
        self.coll.objects.link(ob)
        return self._keep(ob)


def merge(k, apart):
    """Joins what one area has of one material, except the objects in `apart`.

    The export copies objects one at a time and looks at the whole scene for each: a thousand small ones take minutes.
    """
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    groups, old = {}, []
    for ob in k.coll.all_objects:
        if ob in apart:
            continue
        old.append(ob)
        if ob.type != "MESH":
            continue
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(ob.matrix_world)
        if not me.uv_layers:
            me.uv_layers.new(name="UVMap")
        groups.setdefault((ob["area"], me.materials[0].name), []).append(me)
    bpy.data.batch_remove(old)
    for (area, mat), meshes in groups.items():
        obs = [bpy.data.objects.new(f"{area}_{mat}", me) for me in meshes]
        for ob in obs:
            k.coll.objects.link(ob)
        if len(obs) > 1:
            with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, object=obs[0]):
                bpy.ops.object.join()


def materials(B):
    """The room's own materials by short name, and the few that only this half has."""
    known = bpy.data.materials
    m = {
        "white": known["TrimWhite"], "grey": known["CredenzaGrey"], "black": known["AluBlack"], "frame": known["FrameBlack"],
        "felt": known["Felt"], "brass": known["Brass"], "steel": known["Steel"], "oak": known["Oak"],
        "inlay": known["DeskInlay"],
    }
    wood = dict(normal=0.25, rough_mul=0.6, rough_add=0.25, value=1.15)
    m["oak_long"] = B.tiled("OakLong", "oak_veneer_01", "1k", 0.6, rotate_z=math.pi / 2, **wood)
    m["shelf_back"] = B.paint("ShelfBackGreen", (0.030, 0.058, 0.047), rough=0.62)
    m["prints"] = B.printed("Art_BackPrints", OUT / "prints.png", rough=0.55)
    m["globe"] = B.printed("Art_BackGlobe", OUT / "globe.png", rough=0.42)
    m["books"] = B.printed("Art_Books", OUT / "books.png", rough=0.48)
    m["sign"] = B.printed("Art_OnAir", OUT / "sign.png", rough=0.25, emit_strength=1.0)
    m["dial"] = B.printed("Art_RadioDial", OUT / "prints.png", rough=0.3, emit_strength=0.6)
    m["paper"] = B.simple("BackPaper", (0.85, 0.84, 0.80), rough=0.8)
    m["ceramic"] = B.simple("CeramicWhite", (0.78, 0.77, 0.74), rough=0.22)
    m["clay"] = B.simple("CeramicCharcoal", (0.045, 0.048, 0.052), rough=0.55)
    m["terracotta"] = B.simple("CeramicClay", (0.42, 0.18, 0.095), rough=0.75)
    m["soil"] = B.simple("Soil", (0.035, 0.024, 0.016), rough=0.95)
    m["stem"] = B.simple("PlantStem", (0.085, 0.13, 0.045), rough=0.6)
    m["bark"] = B.simple("PlantBark", (0.10, 0.065, 0.038), rough=0.9)
    m["mint"] = B.simple("MintLacquer", B.MINT, rough=0.32)
    m["forest"] = B.simple("ForestLacquer", B.FOREST, rough=0.38)
    m["cream"] = B.simple("CreamLacquer", (0.72, 0.64, 0.49), rough=0.4)
    m["leather"] = B.simple("LeatherTan", (0.30, 0.135, 0.055), rough=0.6)
    m["rubber"] = B.simple("BackRubber", (0.022, 0.022, 0.024), rough=0.7)
    m["sand"] = B.simple("Sand", (0.70, 0.52, 0.30), rough=0.9)
    m["chrome"] = B.simple("Chrome", (0.86, 0.86, 0.88), rough=0.12, metal=1.0)
    m["glass"] = B.glass("BackGlass")
    m["curtain"] = B.simple("CurtainForest", (0.030, 0.098, 0.062), rough=0.88)
    m["carpet"] = B.tiled("FeltStage", "rough_linen", "1k", 0.16, tint=(0.105, 0.11, 0.12), normal=0.5, sat=0.0, rough_add=0.55)
    m["tape"] = B.simple("TapeWhite", (0.74, 0.74, 0.70), rough=0.7)
    # Lamps: the colour and strength they show at night. The light they give is in light().
    m["bulb"] = B.simple("LampOpal", (0.80, 0.76, 0.68), rough=0.25, emit=(1.0, 0.63, 0.30), emit_strength=2.6)
    m["strip"] = B.simple("LampStrip", (0.80, 0.76, 0.68), rough=0.4, emit=(1.0, 0.70, 0.40), emit_strength=5.0)
    m["lens"] = B.simple("LampStage", (0.75, 0.75, 0.72), rough=0.2, emit=(1.0, 0.74, 0.46), emit_strength=9.0)
    m["eyes"] = B.simple("LampMint", (0.5, 0.8, 0.75), rough=0.2, emit=B.MINT, emit_strength=3.0)
    m["red"] = B.simple("LampRed", (0.5, 0.05, 0.04), rough=0.3, emit=(1.0, 0.045, 0.02), emit_strength=2.5)
    return m


EMITTERS = {"LampOpal": "lamp", "LampStrip": "lamp", "LampStage": "lamp", "LampMint": "lamp", "LampRed": "lamp", "DeskInlay": "inlay"}
