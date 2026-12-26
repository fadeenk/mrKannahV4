"""The sides of v2's things that its fixed camera never saw, and a drone does: fix_backs() finishes them.

world.py calls it once, when the room, its cables and its lamps are there. Every changed thing keeps its place and its
name; new objects join the root of the thing they belong to, so prepare.py sorts them like the rest of it.
"""

import math

import bpy
from mathutils import Vector

import layout as L

# The display's body: its far side, the middle and half the size of its back (world y, z).
BACK_X = 0.178
MID = (L.MONITOR["y"], 1.018)
HALF = (0.310, 0.179)
# The shell on it as (distance from the body's edge, x). The gap between the two runs holds the light frame.
RIM = [(0.0080, 0.1785), (0.0085, 0.1753), (0.0100, 0.1738), (0.0130, 0.1730), (0.0195, 0.1727), (0.0200, 0.1731), (0.0200, 0.1757)]
SHELL = [(0.0340, 0.1757), (0.0340, 0.1723), (0.0347, 0.1716), (0.0380, 0.1709), (0.0480, 0.1697), (0.0650, 0.1685),
         (0.0900, 0.1676), (0.1200, 0.1671), (0.1350, 0.1670)]
LIGHT_X = 0.1743
HUB_Z = 1.006
PORT_Z = 0.911


def fix_backs(B, coll):
    """Finish the backs of v2's room. B is v2's build_office, coll takes the objects that are new."""
    known = bpy.data.materials
    m = {
        "alu": known["BrushedAlu"], "black": known["AluBlack"], "rubber": known["CableBlack"],
        "white": known["TrimWhite"], "paper": known.get("Paper") or B.simple("Paper", (0.85, 0.84, 0.80), rough=0.8),
        "light": _light_material(B),
    }
    for step in (_monitor_back, _monitor_ports, _monitor_leads, _tray_leads, _monitor_lamp, _clock, _calendar, _window_board):
        step(B, coll, m)
    _blank_backs()


# ---------------------------------------------------------------- shapes

def _mesh(name, verts, faces, mat, coll, parent=None, sharp=35):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(sharp))
    me.update()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return _join_root(ob, parent)


def _join_root(ob, root):
    """Hang ob on a root by its name, without moving it."""
    if root:
        parent = bpy.data.objects[root]
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
    return ob


def _rounded(inset, corner=8):
    """The outline of the display's back, that far inside its edge: (y, z) counter-clockwise as the visitor's side sees it."""
    hy, hz = HALF[0] - inset, HALF[1] - inset
    r = max(0.010, 0.022 - max(0.0, inset - 0.008))
    out = []
    for k, (sy, sz) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(corner + 1):
            a = math.pi / 2 * (k + i / corner)
            out.append((MID[0] + sy * (hy - r) + r * math.cos(a), MID[1] + sz * (hz - r) + r * math.sin(a)))
    return out


def _rings(rows, cap):
    """Verts and faces of rings of (x, y, z) with the same count, from the outside in; they face the wall (-x)."""
    n = len(rows[0])
    verts = [p for row in rows for p in row]
    faces = []
    for k in range(len(rows) - 1):
        a, b = k * n, (k + 1) * n
        faces += [(a + (i + 1) % n, a + i, b + i, b + (i + 1) % n) for i in range(n)]
    if cap:
        last = (len(rows) - 1) * n
        faces.append(tuple(last + i for i in reversed(range(n))))
    return verts, faces


def _plate(name, profile, mat, coll, cap):
    return _mesh(name, *_rings([[(x, y, z) for y, z in _rounded(d)] for d, x in profile], cap), mat, coll, "PROP_display")


def _turned(name, y, z, profile, mat, coll, cap=True, n=48):
    """A round part on the axis from the display to the wall: profile is (radius, x) from the outside in."""
    rows = [[(x, y + r * math.cos(math.tau * i / n), z + r * math.sin(math.tau * i / n)) for i in range(n)] for r, x in profile]
    return _mesh(name, *_rings(rows, cap), mat, coll, "PROP_display")


def _shell_x(y, z):
    d = min(HALF[0] - abs(y - MID[0]), HALF[1] - abs(z - MID[1]))
    run = SHELL[1:]
    for (d0, x0), (d1, x1) in zip(run, run[1:]):
        if d <= d1:
            return x0 + (x1 - x0) * max(0.0, (d - d0) / (d1 - d0))
    return run[-1][1]


def _through(pts, steps):
    """A smooth line through every point (centripetal Catmull-Rom), so that a lead keeps the clearance its points give."""
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        t1 = (b - a).length ** 0.5
        t2 = t1 + (c - b).length ** 0.5
        t3 = t2 + (d - c).length ** 0.5
        for i in range(steps):
            t = t1 + (t2 - t1) * i / steps
            q1, q2, q3 = a.lerp(b, t / t1), b.lerp(c, (t - t1) / (t2 - t1)), c.lerp(d, (t - t2) / (t3 - t2))
            out.append(q1.lerp(q2, t / t2).lerp(q2.lerp(q3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)))
    return [*out, p[-2]]


def _lead(name, pts, r, mat, coll, steps=3, sides=8, relief=0):
    """A lead through the points. relief is how many points at its start run from a plug's sleeve down to the lead."""
    line = _through(pts, steps)
    verts, faces = [], []
    side = None
    for i, p in enumerate(line):
        along = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        side = (side - along * side.dot(along)).normalized() if side else along.orthogonal().normalized()
        other = along.cross(side)
        k = r * (1.45 - 0.45 * min(1, i / relief)) if relief else r
        verts += [p + (side * math.cos(math.tau * s / sides) + other * math.sin(math.tau * s / sides)) * k for s in range(sides)]
    for i in range(len(line) - 1):
        a = i * sides
        faces += [(a + s, a + (s + 1) % sides, a + sides + (s + 1) % sides, a + sides + s) for s in range(sides)]
    faces += [tuple(reversed(range(sides))), tuple(len(verts) - sides + s for s in range(sides))]
    return _mesh(name, verts, faces, mat, coll, sharp=50)


# ---------------------------------------------------------------- the display

def _light_material(B):
    """The name is what prepare.py and the page know the display's glow by."""
    return B.simple("MonitorBacklight", (0.02, 0.02, 0.02), rough=0.5, emit=(1, 1, 1), emit_strength=1.0)


def _monitor_back(B, coll, m):
    """A curved shell like the front's body, the light frame let into it, vents, and a hub where the arm meets it."""
    _plate("Display_Rim", RIM, m["alu"], coll, cap=False)
    _plate("Display_Shell", SHELL, m["alu"], coll, cap=True)
    _plate("MonitorBacklight", [(0.0195, LIGHT_X), (0.0345, LIGHT_X)], m["light"], coll, cap=False)

    verts, faces = [], []
    half, tall = 0.0013, 0.0105
    slot = [(-half, -tall + half), (0, -tall), (half, -tall + half), (half, tall - half), (0, tall), (-half, tall - half)]
    for i in range(43):
        y, z = MID[0] + (i - 21) * 0.0085, 1.136
        faces.append(tuple(len(verts) + k for k in reversed(range(6))))
        verts += [(_shell_x(y + dy, z + dz) - 0.00035, y + dy, z + dz) for dy, dz in slot]
    _mesh("Display_Vents", verts, faces, m["rubber"], coll, "PROP_display")

    y = MID[0]
    _turned("Display_Hub", y, HUB_Z, [(0.0500, 0.1690), (0.0500, 0.1588), (0.0492, 0.1579), (0.0478, 0.1575), (0.0405, 0.1575),
                                      (0.0405, 0.1594)], m["alu"], coll, cap=False)
    _turned("Display_HubGroove", y, HUB_Z, [(0.0410, 0.1592), (0.0375, 0.1592)], m["rubber"], coll, cap=False)
    _turned("Display_HubCap", y, HUB_Z, [(0.0380, 0.1594), (0.0380, 0.1573), (0.0372, 0.1567), (0.0355, 0.1564)], m["alu"], coll)
    # The foot reaches past the desk mat, which leaves it in the air behind.
    _join_root(B.box("Display_Pad", 0.150, 0.201, 1.392, 1.528, 0.7298, 0.7346, m["rubber"], coll, bevel=0), "PROP_display")


def _socket(y, w, h, r, steel, dark, n=4):
    """One socket on the port plate: a thin steel rim and the dark inside."""
    outline = []
    for k, (sy, sz) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(n):
            a = math.pi / 2 * (k + i / (n - 1))
            outline.append((sy * (w / 2 - r) + r * math.cos(a), sz * (h / 2 - r) + r * math.sin(a)))
    face, rim = 0.1664, 0.0006

    def ring(grow, x):
        return [(x, y + dy * (1 + 2 * grow / w), PORT_Z + dz * (1 + 2 * grow / h)) for dy, dz in outline]

    for into, rows, cap in ((steel, [ring(rim, face), ring(rim, face - 0.0006), ring(0, face - 0.0006), ring(0, face)], False),
                            (dark, [ring(0, face - 0.0002)], True)):
        verts, faces = _rings(rows, cap)
        into[1].extend(tuple(i + len(into[0]) for i in f) for f in faces)
        into[0].extend(verts)


def _monitor_ports(B, coll, m):
    """The row of ports on the left of the arm, as one sees it from behind, and the mains inlet on its right."""
    rubber = m["rubber"]
    _join_root(B.box("Display_Ports", 0.1664, 0.1710, 1.546, 1.660, PORT_Z - 0.011, PORT_Z + 0.011, rubber, coll, bevel=0.0012), "PROP_display")
    steel, dark = ([], []), ([], [])
    for y, w, h, r in ((1.5835, 0.0089, 0.0032, 0.0015), (1.5985, 0.0089, 0.0032, 0.0015), (1.6165, 0.0131, 0.0056, 0.0006),
                       (1.6345, 0.0131, 0.0056, 0.0006), (1.6500, 0.0050, 0.0050, 0.0025)):
        _socket(y, w, h, r, steel, dark)
    _mesh("Display_PortRims", *steel, m["alu"], coll, "PROP_display")
    _mesh("Display_PortHoles", *dark, rubber, coll, "PROP_display")
    _join_root(B.box("Display_PlugVideo", 0.1445, 0.1668, 1.5515, 1.5715, PORT_Z - 0.0055, PORT_Z + 0.0055, rubber, coll, bevel=0.0022),
               "PROP_display")
    _turned("Display_Inlet", 1.355, PORT_Z, [(0.0135, 0.1705), (0.0135, 0.1664), (0.0125, 0.1656), (0.0085, 0.1656)], rubber, coll, n=32)
    _turned("Display_PlugMains", 1.355, PORT_Z, [(0.0085, 0.1660), (0.0085, 0.1480), (0.0075, 0.1462), (0.0045, 0.1450)], rubber, coll, n=24)
    _join_root(B.box("Display_Clip", 0.1500, 0.1646, 1.4440, 1.4760, 0.7970, 0.8060, rubber, coll, bevel=0.0016), "PROP_display")


def _monitor_leads(B, coll, m):
    """Two leads down the arm and behind the desk: one to the strip, one to a small dock in the tray."""
    bpy.data.objects.remove(bpy.data.objects["Cable_Monitor"])
    rubber = m["rubber"]
    _lead("Cable_Monitor", [
        (0.1460, 1.355, 0.911), (0.1370, 1.357, 0.908), (0.1285, 1.365, 0.892), (0.1280, 1.386, 0.860), (0.1390, 1.426, 0.827),
        (0.1520, 1.450, 0.808), (0.1547, 1.452, 0.800), (0.1535, 1.452, 0.784), (0.1480, 1.452, 0.768), (0.1380, 1.453, 0.750),
        (0.1240, 1.454, 0.7390), (0.1050, 1.455, 0.7345), (0.0600, 1.459, 0.7336), (0.0190, 1.461, 0.7338), (0.0088, 1.461, 0.7310),
        (0.0052, 1.461, 0.7200), (0.0050, 1.459, 0.6880), (0.0075, 1.452, 0.6610), (0.0210, 1.430, 0.6510), (0.0370, 1.396, 0.6520),
        (0.0580, 1.376, 0.6580), (0.0800, 1.355, 0.6690), (0.0905, 1.333, 0.6740), (0.0920, 1.323, 0.6640)], 0.0030, rubber, coll, relief=3)
    _lead("Cable_Video", [
        (0.1455, 1.5615, 0.911), (0.1370, 1.560, 0.908), (0.1280, 1.553, 0.892), (0.1275, 1.533, 0.860), (0.1390, 1.494, 0.827),
        (0.1520, 1.470, 0.808), (0.1547, 1.468, 0.800), (0.1535, 1.468, 0.784), (0.1480, 1.468, 0.768), (0.1380, 1.468, 0.750),
        (0.1240, 1.468, 0.7390), (0.1050, 1.469, 0.7345), (0.0600, 1.474, 0.7336), (0.0190, 1.477, 0.7338), (0.0088, 1.477, 0.7310),
        (0.0052, 1.477, 0.7200), (0.0050, 1.479, 0.6880), (0.0085, 1.486, 0.6610), (0.0250, 1.512, 0.6490), (0.0550, 1.556, 0.6420),
        (0.0850, 1.600, 0.6260), (0.0960, 1.626, 0.6195), (0.0970, 1.645, 0.6190)], 0.0030, rubber, coll, relief=3)
    B.box("Tray_Dock", 0.058, 0.136, 1.640, 1.780, 0.6024, 0.6340, m["black"], coll, bevel=0.004)


def _tray_leads(B, coll, m):
    """The leads under the desk on ways that miss the steel of the tray; world.py's go through it."""
    for name in ("Cable_Lamp", "Cable_Loop", "Cable_Mains"):
        bpy.data.objects.remove(bpy.data.objects[name])
    rubber = m["rubber"]
    # From the light bar through a sleeve in the side of the desk, and up behind the tray.
    _lead("Cable_Lamp", [
        (0.1000, 0.120, 0.0300), (0.0800, 0.145, 0.0235), (0.0640, 0.172, 0.0220), (0.0600, 0.210, 0.0220), (0.0580, 0.260, 0.0230),
        (0.0500, 0.350, 0.0450), (0.0400, 0.410, 0.1500), (0.0280, 0.450, 0.4500), (0.0250, 0.500, 0.6000), (0.0290, 0.560, 0.6350),
        (0.0480, 0.620, 0.6380), (0.0750, 0.700, 0.6200), (0.0920, 0.820, 0.6080), (0.0940, 0.940, 0.6180), (0.0935, 1.000, 0.6500),
        (0.0925, 1.045, 0.6740), (0.0920, 1.068, 0.6750), (0.0920, 1.075, 0.6640)], 0.0026, rubber, coll)
    B.cylinder("Cable_LampSleeve", 0.0075, 0.066, (0.0600, 0.210, 0.0220), rubber, coll, axis="Y", verts=20, bevel=0.001)
    # From the strip over the tray's lip, down in front of it and back up to the dock.
    _lead("Cable_Loop", [
        (0.0920, 1.199, 0.6640), (0.0935, 1.202, 0.6740), (0.1050, 1.214, 0.6780), (0.1330, 1.238, 0.6700), (0.1520, 1.260, 0.6480),
        (0.1570, 1.284, 0.6150), (0.1560, 1.350, 0.5740), (0.1550, 1.500, 0.5480), (0.1550, 1.680, 0.5500), (0.1560, 1.800, 0.5790),
        (0.1570, 1.850, 0.6150), (0.1520, 1.870, 0.6470), (0.1350, 1.874, 0.6560), (0.1150, 1.860, 0.6400), (0.1000, 1.825, 0.6220),
        (0.0970, 1.775, 0.6190)], 0.0030, rubber, coll)
    # From the wall socket up behind the tray and over its back edge to the strip.
    _lead("Cable_Mains", [
        (0.0380, 1.937, 0.3030), (0.0520, 1.936, 0.3040), (0.0560, 1.925, 0.3250), (0.0420, 1.885, 0.4100), (0.0230, 1.800, 0.5250),
        (0.0190, 1.700, 0.5980), (0.0210, 1.610, 0.6220), (0.0330, 1.555, 0.6190), (0.0520, 1.510, 0.6100), (0.0740, 1.465, 0.6130),
        (0.0880, 1.440, 0.6200), (0.0920, 1.415, 0.6215)], 0.0036, rubber, coll)


def _monitor_lamp(B, coll, m):
    """
    The bake's lamp in free air before the shell. v2's stands half inside the body, which takes a quarter of its light;
    these values give the wall the same wash within 2 % of its brightest point.
    """
    lamp = bpy.data.objects["Monitor_Backlight"]
    at = Vector((0.153, MID[0], 1.14))
    lamp.location = at
    lamp.rotation_euler = (Vector((-1.0, MID[0], 1.24)) - at).to_track_quat("-Z", "Y").to_euler()
    lamp.data.energy, lamp.data.size, lamp.data.size_y = 5.11, 0.56, 0.32


# ---------------------------------------------------------------- the wall and the window

def _clock(B, coll, m):
    """v2 leaves 3 cm of air behind it; it hangs on the wall."""
    bpy.context.view_layer.update()
    body = bpy.data.objects["wall_clock"]
    gap = min((body.matrix_world @ Vector(c)).x for c in body.bound_box)
    bpy.data.objects["PROP_clock"].location.x -= gap - 0.001


def _calendar(B, coll, m):
    """The months that are still to come, between the page and the wall."""
    page = bpy.data.objects["Calendar"]
    lo, hi = (Vector([f((page.matrix_world @ Vector(c))[i] for c in page.bound_box) for i in range(3)]) for f in (min, max))
    B.box("Calendar_Pad", 0.0005, 0.0125, lo.y + 0.002, hi.y - 0.002, lo.z + 0.002, hi.z - 0.001, m["paper"], coll, bevel=0.0008)


def _window_board(B, coll, m):
    """A sloped board under the window's frame outside, over the open slot and the two sills that end 1 mm apart."""
    side = [(-0.090, 0.7245), (-0.136, 0.7245), (-0.2335, 0.7125), (-0.2360, 0.7110), (-0.2360, 0.6985), (-0.2300, 0.6985), (-0.090, 0.6995)]
    x0, x1, n = 1.1415, 1.8885, len(side)
    verts = [(x, y, z) for x in (x0, x1) for y, z in side]
    faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    faces += [tuple(reversed(range(n))), tuple(n + i for i in range(n))]
    _mesh("Sill_Board", verts, faces, m["white"], coll, sharp=20)


# ---------------------------------------------------------------- prints

# Every side of these but the printed one takes a plain patch of the picture: name -> (local axis of the print or None,
# middle of the patch in u and v).
PLAIN = {
    "Binder_agi_Bottom": (None, (0.45, 0.95)),
    "Binder_agi_Top": ((0, 0, 1), (0.45, 0.95)),
    "Binder_portico_Bottom": (None, (0.45, 0.95)),
    "Binder_portico_Top": ((0, 0, 1), (0.45, 0.95)),
    **{f"EngCard_{k}": ((1, 0, 0), (0.05, 0.95)) for k in ("assessment", "embedded", "fixed", "Tab")},
    **{f"PinCard_{k}": ((1, 0, 0), (0.05, 0.95)) for k in ("anthony", "cathy", "luke")},
    "Badge": ((1, 0, 0), (0.05, 0.95)),
}


def _blank_backs():
    dg = bpy.context.evaluated_depsgraph_get()
    for name, (front, patch) in PLAIN.items():
        ob = bpy.data.objects[name]
        # The bevel's own faces need the patch too, so the bevel becomes part of the mesh first.
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        ob.modifiers.clear()
        ob.data = me
        uv = (me.uv_layers.active or me.uv_layers.new(name="UVMap")).data
        for p in me.polygons:
            if front and p.normal.dot(Vector(front)) > 0.95:
                continue
            for i in p.loop_indices:
                co = me.vertices[me.loops[i].vertex_index].co
                uv[i].uv = (patch[0] + (co.x + co.y) * 0.1, patch[1] + (co.z + co.y) * 0.1)
