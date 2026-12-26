"""The books on the shelf: which ones, where each stands, their picture atlas and their data for the page.

One JSON per book in ../books holds the facts. To add a book: add its JSON and its two pictures, and put it into
ROWS below. `build` in back.py then makes the picture atlas, the meshes and src/data/bookshelf.ts from here.

This module runs in any Python; only `make` needs Blender.
"""

import json
import math
import pathlib
import random

HERE = pathlib.Path(__file__).resolve().parent
NEXT = HERE.parent
REPO = NEXT.parents[2]
FACTS = NEXT / "books"
PICTURES = NEXT / "textures" / "books"
OUT = NEXT / "textures" / "back"
ATLAS = OUT / "books.png"
PAGE_DATA = REPO / "src" / "data" / "bookshelf.ts"

ATLAS_W, ATLAS_H = 4096, 2048
PAD = 8
# The height of the pictures in textures/books.
SOURCE_PX = 1024

# Names as the page shows them, where a fact file holds the whole imprint or its publisher's wording.
NAMES = {
    "steins-gate-1": ("Steins;Gate, Vol. 1", "Yomi Sarachi, 5pb. and Nitroplus"),
    "log-horizon-1": ("Log Horizon, Vol. 1", "Kazuhiro Hara and Mamare Touno"),
    "parasyte-1": ("Parasyte, Vol. 1", "Hitoshi Iwaaki"),
}
# Pages of his own notes, by the folder in docs/Books. docs/ is served at /blog, and these files have no slug.
NOTES = {
    "elegant-puzzle": "/blog/Books/elegantPuzzle",
    "your-money-or-your-life": "/blog/Books/YourMoney",
    "zero-to-one": "/blog/Books/zeroToOne",
}
# They read from right to left: the binding is on the right when the front cover faces you.
MANGA = {"steins-gate-1", "gurren-lagann-artworks", "log-horizon-1", "parasyte-1"}

# The inside of the shelf's back panel and the front edge of its boards (Blender y).
BACK_Y, FRONT_Y = 2.904, 2.646
# Rows: board top z, then books from left to right. "stand" shows the spine, "lean" too but tilts onto the book
# before it, "face" shows the front cover: against the back panel, or `y` metres behind the front edge on an easel.
# `x` starts at that place, `gap` leaves air before the book.
ROWS = (
    (1.608, (
        {"id": "zero-to-one", "pose": "face", "x": 3.050, "y": 0.105, "tilt": 11},
        {"id": "elegant-puzzle", "pose": "stand", "x": 3.268},
        {"id": "your-money-or-your-life", "pose": "stand"},
    )),
    (1.248, (
        {"id": "atomic-habits", "pose": "face", "x": 2.752, "y": 0.120, "tilt": 11},
        {"id": "how-to-win-friends", "pose": "stand", "x": 2.965},
        {"id": "myth-of-the-goddess", "pose": "stand"},
        {"id": "world-mythology", "pose": "stand"},
        {"id": "ready-player-one", "pose": "face", "x": 3.205, "y": 0.100, "tilt": 12},
    )),
    (0.888, (
        {"id": "steins-gate-1", "pose": "stand", "x": 3.232},
        {"id": "log-horizon-1", "pose": "stand"},
        {"id": "parasyte-1", "pose": "lean"},
        {"id": "gurren-lagann-artworks", "pose": "face", "x": 3.420, "tilt": 9},
    )),
)


def facts(book_id):
    """What the shelf needs to know about one book."""
    d = json.loads((FACTS / f"{book_id}.json").read_text(encoding="utf-8"))
    title, author = NAMES.get(book_id, (d["title"], d["author"]))
    size = d["size_mm"]
    return {"id": book_id, "title": title, "author": author, "h": size["height"], "w": size["width"], "t": size["thickness"],
            "format": "hardcover" if "hard" in d["format"].lower() else "paperback", "cloth": d["cloth_colour"], "page": d["page_colour"],
            "bound_right": book_id in MANGA}


def books():
    return [facts(slot["id"]) for _, row in ROWS for slot in row]


# ---------------------------------------------------------------- picture atlas

def in_the_hand(b):
    """How tall a book looks when the visitor holds it: objects/back/library.ts holds a tall one further away."""
    h = b["h"] / 1000
    return h / max(0.37, 1.55 * h)


def cells(all_books):
    """Pixel boxes (x, y, w, h) from the top left, per book: front, spine, cloth and paper edge.

    Every cover gets the same number of texels for a pixel of the screen, as many as the atlas holds.
    """
    tallest = max(in_the_hand(b) for b in all_books)
    for most in range(SOURCE_PX, 300, -4):
        placed = _pack(all_books, {b["id"]: round(most * in_the_hand(b) / tallest) for b in all_books})
        if placed:
            return placed
    raise ValueError("the books do not fit the atlas")


def _pack(all_books, heights):
    boxes = []
    for b in all_books:
        h = heights[b["id"]]
        boxes.append((b["id"], "front", round(h * b["w"] / b["h"]), h))
        boxes.append((b["id"], "spine", max(12, round(h * b["t"] / b["h"])), h))
    rows, out = [], {b["id"]: {} for b in all_books}
    # The tallest first: the first book of a row sets its height.
    for book_id, side, w, h in sorted(boxes, key=lambda box: (-box[3], -box[2])):
        for row in rows:
            if row["x"] + w + PAD <= ATLAS_W:
                break
        else:
            y = rows[-1]["y"] + rows[-1]["h"] + PAD if rows else PAD
            if y + h + PAD > ATLAS_H - 56:
                return None
            row = {"x": PAD, "y": y, "h": h}
            rows.append(row)
        out[book_id][side] = (row["x"], row["y"], w, h)
        row["x"] += w + PAD
    # Along the bottom: a plain cell and a cell of paper edges for each book.
    for i, b in enumerate(all_books):
        out[b["id"]]["cloth"] = (PAD + i * 84, ATLAS_H - 48, 32, 40)
        out[b["id"]]["page"] = (PAD + 42 + i * 84, ATLAS_H - 48, 32, 40)
    return out


def stale():
    """Whether a source is newer than the atlas."""
    if not ATLAS.exists():
        return True
    made = ATLAS.stat().st_mtime
    sources = [HERE / "back_books.py", HERE / "back_textures.py", *FACTS.glob("*.json"), *PICTURES.glob("*.png")]
    return any(p.stat().st_mtime > made for p in sources)


# ---------------------------------------------------------------- where each book stands

def poses():
    """Per book: its foot, the turn about the vertical and the tilt, in Blender axes.

    A book is modelled with its front cover toward the room (-Y), its spine on the left (on the right when it is
    bound there) and its foot at z = 0.
    """
    rng = random.Random(7)
    out = []
    for z, row in ROWS:
        x = None
        before = None
        for slot in row:
            b = facts(slot["id"])
            h, w, t = b["h"] / 1000, b["w"] / 1000, b["t"] / 1000
            x = slot.get("x", x) + slot.get("gap", 0.0015)
            if slot["pose"] == "face":
                tilt = math.radians(slot.get("tilt", 9))
                if "y" in slot:
                    foot_y = FRONT_Y + slot["y"]
                else:
                    foot_y = BACK_Y - 0.001 - h * math.sin(tilt)
                # The lowest edge is the back one, because the top leans away.
                out.append({**b, "pose": "face", "yaw": math.radians(slot.get("yaw", rng.uniform(-3, 3))), "tilt": tilt,
                            "foot": (x + w / 2, foot_y - t / 2 * math.cos(tilt), z + t / 2 * math.sin(tilt) + 0.0032 * ("y" in slot)),
                            "board": z, "easel": "y" in slot})
                x += w + 0.01
            else:
                yaw = math.pi / 2 * (-1 if b["bound_right"] else 1)
                depth = FRONT_Y + 0.016 + rng.uniform(0, 0.012)
                lean = 0.0
                if slot["pose"] == "lean" and before:
                    lean = math.radians(slot.get("angle", 7))
                    x += h * math.sin(lean)
                out.append({**b, "pose": "spine", "yaw": yaw + math.radians(rng.uniform(-1.2, 1.2)), "tilt": lean,
                            "foot": (x + t / 2 * math.cos(lean), depth + w / 2, z + t / 2 * math.sin(lean)), "board": z, "easel": False})
                x += t * math.cos(lean) + 0.0012
            before = b
    return out


# ---------------------------------------------------------------- Blender

def _uv(cell, u, v):
    x, y, w, h = cell
    return ((x + u * w) / ATLAS_W, 1 - (y + (1 - v) * h) / ATLAS_H)


def _profile(b, w, t):
    """Outline of the cover from the front fore edge around the spine to the back fore edge, spine on the left.

    Points (x, y, where): y < 0 is the front. Also the thickness of the cover at each point.
    """
    hw, ht = w / 2, t / 2
    if b["format"] == "hardcover":
        board, joint = 0.0028, 0.0065
        bulge = min(0.0045, t * 0.16)
        shoulder = 0.0012
        front = [(hw, -ht), (hw - 0.0006, -ht - 0.0), (-hw + joint + 0.004, -ht), (-hw + joint, -ht + 0.0004),
                 (-hw + joint * 0.55, -ht + 0.0014), (-hw + bulge + 0.0004, -ht + shoulder * 0.3)]
        arc = []
        steps = 8
        for k in range(steps + 1):
            a = -1 + 2 * k / steps
            arc.append((-hw + bulge * a * a, a * (ht - 0.0003)))
        return front, arc, board
    skin = 0.00045
    r = min(0.0011, t * 0.1)
    front = [(hw, -ht), (hw - 0.0006, -ht), (-hw + 0.0075, -ht), (-hw + 0.0068, -ht + 0.0002), (-hw + 0.0060, -ht), (-hw + r * 1.6, -ht)]
    arc = [(-hw + r * (1 - math.sin(a)), -ht + r * (1 - math.cos(a))) for a in (0.35, 0.8, 1.2, math.pi / 2)]
    arc += [(x, -y) for x, y in reversed(arc)]
    return front, arc, skin


def make(B, coll, pose, cell, material):
    """One book as one mesh, standing where `pose` puts it. Returns its object."""
    import bpy
    from mathutils import Matrix, Vector
    h, w, t = pose["h"] / 1000, pose["w"] / 1000, pose["t"] / 1000
    front, arc, thick = _profile(pose, w, t)
    back = [(x, -y) for x, y in reversed(front)]
    outline = front + arc + back
    n_front, n_arc = len(front), len(arc)
    hard = pose["format"] == "hardcover"
    verts, faces, uvs, smooth, shows = [], [], [], [], []

    def quad(ids, cell_name, coords, soft=False):
        faces.append(ids)
        uvs.append([_uv(cell[cell_name], *c) for c in coords])
        smooth.append(soft)
        shows.append(cell_name)

    # Outer and inner skin of the cover.
    def inward(i):
        a = outline[max(0, i - 1)]
        c = outline[min(len(outline) - 1, i + 1)]
        dx, dy = c[0] - a[0], c[1] - a[1]
        d = math.hypot(dx, dy) or 1
        # The outline runs with the book's inside on its right.
        return outline[i][0] - dy / d * thick * -1, outline[i][1] + dx / d * thick * -1

    inner = [inward(i) for i in range(len(outline))]
    inner[0] = (outline[0][0], outline[0][1] + thick)
    inner[-1] = (outline[-1][0], outline[-1][1] - thick)
    n = len(outline)
    for ring in (outline, inner):
        for z in (0.0, h):
            verts += [(x, y, z) for x, y in ring]
    o0, o1, i0, i1 = 0, n, 2 * n, 3 * n
    length = [0.0]
    for a, c in zip(arc, arc[1:]):
        length.append(length[-1] + math.hypot(c[0] - a[0], c[1] - a[1]))

    def across(i):
        """(cell, u) of an outline point, seen from the side it belongs to."""
        x = outline[i][0]
        if i < n_front:
            return "front", (x + w / 2) / w
        if i < n_front + n_arc:
            return "spine", length[i - n_front] / length[-1]
        return "cloth", (x + w / 2) / w

    for i in range(n - 1):
        j = i + 1
        ids = (o0 + j, o0 + i, o1 + i, o1 + j)
        if j < n_front:
            side, ui, uj = "front", across(i)[1], across(j)[1]
        elif i >= n_front + n_arc:
            side, ui, uj = "cloth", across(i)[1], across(j)[1]
        else:
            # The spine's picture reads from the back edge to the front edge as you look at it.
            side = "spine"
            ui = across(i)[1] if n_front <= i < n_front + n_arc else 0.0
            uj = across(j)[1] if j < n_front + n_arc else 1.0
            ui, uj = 1 - ui, 1 - uj
        quad(ids, side, [(uj, 0), (ui, 0), (ui, 1), (uj, 1)], soft=True)
        quad((i0 + i, i0 + j, i1 + j, i1 + i), "cloth", [(0.2, 0.2), (0.8, 0.2), (0.8, 0.8), (0.2, 0.8)])
        for lo, hi, flip in ((o0, i0, False), (o1, i1, True)):
            ring = (lo + i, lo + j, hi + j, hi + i)
            quad(ring[::-1] if flip else ring, "cloth", [(0.3, 0.3), (0.7, 0.3), (0.7, 0.7), (0.3, 0.7)])
    for i, flip in ((0, False), (n - 1, True)):
        ring = (o0 + i, i0 + i, i1 + i, o1 + i)
        quad(ring[::-1] if flip else ring, "cloth", [(0.3, 0.3), (0.7, 0.3), (0.7, 0.7), (0.3, 0.7)])

    # The block of pages, with a fore edge that curves in a little.
    inset = 0.0034 if hard else 0.0004
    x0 = -w / 2 + (0.0042 if hard else 0.0009)
    x1 = w / 2 - inset
    y1 = t / 2 - thick - 0.0001
    dip = min(0.0035, t * 0.10) if hard else 0.0006
    edge = [(x1 - dip * (1 - (2 * k / 6 - 1) ** 2), -y1 + 2 * y1 * k / 6) for k in range(7)]
    base = len(verts)
    ring = [(x0, -y1), *edge, (x0, y1)]
    m = len(ring)
    for z in (inset, h - inset):
        verts += [(x, y, z) for x, y in ring]
    across_y = lambda y: (y + y1) / (2 * y1)  # noqa: E731
    for i in range(m - 1):
        j = i + 1
        if 1 <= i < m - 2:
            quad((base + i, base + j, base + m + j, base + m + i), "page",
                 [(across_y(ring[i][1]), 0), (across_y(ring[j][1]), 0), (across_y(ring[j][1]), 1), (across_y(ring[i][1]), 1)], soft=True)
        else:
            quad((base + i, base + j, base + m + j, base + m + i), "page", [(0.02, 0), (0.04, 0), (0.04, 1), (0.02, 1)])
    cap = [(across_y(y), (x - x0) / (x1 - x0)) for x, y in ring]
    quad(tuple(range(base + m - 1, base - 1, -1)), "page", cap[::-1])
    quad(tuple(range(base + m, base + 2 * m)), "page", cap)

    if pose["bound_right"]:
        # Mirror the solid, then give the front picture its reading direction back.
        verts = [(-x, y, z) for x, y, z in verts]
        faces = [f[::-1] for f in faces]
        uvs = [u[::-1] for u in uvs]
        for k, side in enumerate(shows):
            if side in ("front", "spine"):
                x, _, wide, _ = cell[side]
                uvs[k] = [((2 * x + wide) / ATLAS_W - u, v) for u, v in uvs[k]]

    me = bpy.data.meshes.new(f"Book_{pose['id']}")
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name="UVMap")
    k = 0
    for corners in uvs:
        for uv in corners:
            layer.data[k].uv = uv
            k += 1
    for p, soft in zip(me.polygons, smooth):
        p.use_smooth = soft
    me.set_sharp_from_angle(angle=math.radians(38))
    me.materials.append(material)
    me.update()
    ob = bpy.data.objects.new(f"Book_{pose['id']}", me)
    coll.objects.link(ob)
    ob.matrix_world = matrix(pose, Matrix, Vector)
    return ob


def matrix(pose, Matrix, Vector):
    if pose["pose"] == "face":
        turn = Matrix.Rotation(pose["yaw"], 4, "Z") @ Matrix.Rotation(-pose["tilt"], 4, "X")
    else:
        turn = Matrix.Rotation(-pose["tilt"], 4, "Y") @ Matrix.Rotation(pose["yaw"], 4, "Z")
    return Matrix.Translation(Vector(pose["foot"])) @ turn


# ---------------------------------------------------------------- data for the page

HEADER = """import type { Vec3 } from "@site/src/data/office-scene";

/**
 * The books on the shelf of /office-next, and where each one stands. The build of the shelf writes this file from
 * design/office/next/books/*.json and parts/back_books.py: change those, then run part.py.
 */

export type ShelfBook = {
  /** Also the name of its node in back.glb: DYN_book_<id>. */
  id: string;
  title: string;
  author: string;
  /** Page of Fadee's own notes on it. */
  notes?: string;
  manga?: true;
  /** Middle and half size of the space it takes on the shelf, metres. */
  at: Vec3;
  half: Vec3;
  /** Height, width and thickness, metres. */
  size: Vec3;
  /** The turn it stands in on the shelf (x, y, z, w). At no turn its front cover faces the room, upright. */
  rest: readonly [number, number, number, number];
  /** The side the binding is on when the front cover faces you. */
  binding: "left" | "right";
};

"""


def write_page_data(placed):
    """`placed`: (pose, matrix, lowest corner, highest corner) of each book, in Blender axes."""
    lines = [HEADER, "export const SHELF_BOOKS: readonly ShelfBook[] = [\n"]
    num = lambda v: f"{round(v, 4):g}"  # noqa: E731
    vec = lambda vs: "[" + ", ".join(num(v) for v in vs) + "]"  # noqa: E731
    text = lambda s: json.dumps(s, ensure_ascii=False)  # noqa: E731
    for pose, m, lo, hi in placed:
        q = m.to_quaternion()
        mid = [(a + b) / 2 for a, b in zip(lo, hi)]
        half = [(b - a) / 2 for a, b in zip(lo, hi)]
        rows = [f"id: {text(pose['id'])}", f"title: {text(pose['title'])}"]
        rows.append(f"author: {text(pose['author'])}")
        if pose["id"] in NOTES:
            rows.append(f"notes: {text(NOTES[pose['id']])}")
        if pose["id"] in MANGA:
            rows.append("manga: true")
        rows += [f"at: {vec((mid[0], mid[2], -mid[1]))}", f"half: {vec((half[0], half[2], half[1]))}",
                 f"size: {vec((pose['h'] / 1000, pose['w'] / 1000, pose['t'] / 1000))}",
                 f"rest: {vec((q.x, q.z, -q.y, q.w))}",
                 f"binding: {text('right' if pose['bound_right'] else 'left')}"]
        lines.append("  {\n" + "".join(f"    {r},\n" for r in rows) + "  },\n")
    lines.append("];\n")
    new = "".join(lines)
    if not PAGE_DATA.exists() or PAGE_DATA.read_text(encoding="utf-8") != new:
        with open(PAGE_DATA, "w", encoding="utf-8", newline="\n") as f:
            f.write(new)
        print("wrote", PAGE_DATA)
