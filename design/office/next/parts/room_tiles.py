"""The Betrayal room tiles beside the haunt die: the publisher's own art on two rooms and on a stack of backs.

  python -E -P -X utf8 design/office/next/parts/room_tiles.py     makes textures/tiles/room_tiles.png

The art is cut from the publisher's print file of the 2nd edition rulebook (SOURCE; rights: Avalon Hill, Hasbro).
There the rooms are square pictures and their names and symbols are drawn over them, together with yellow lines of
the explanation, so the names are drawn again here without those lines. It needs pdfimages and pdftocairo (poppler)
and a CMYK profile of US web offset (SWOP), which Windows has.

world.py calls `lay` after v2 has built the room: it takes v2's three plain tiles away and puts these in their place.
`layout_errors` says when they meet something on the shelf. Only `lay` needs Blender.
"""

import math
import pathlib
import random
import re
import shutil
import subprocess
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
NEXT = HERE.parent
ASSETS = NEXT / "assets" / "betrayal-tiles"
SHEET = NEXT / "textures" / "tiles" / "room_tiles.png"
SOURCE = "https://media.wizards.com/2015/rules/betrayal_rules.pdf"
PDF = ASSETS / "wizards-rules-pdf" / "betrayal_rules.pdf"
PROFILES = pathlib.Path("C:/Windows/System32/spool/drivers/color")

SHEET_PX = 1024
CELL = SHEET_PX // 2
ART_PX = 496          # the size of the art in the print file
PAD = (CELL - ART_PX) // 2
# cell -> page, number of its picture on the page, quarter turns to the left that bring its name upright
ART = {"bedroom": (8, 4, 1), "larder": (8, 6, 0), "back": (6, 8, 0)}
CELLS = {"bedroom": (0, 0), "larder": (1, 0), "back": (0, 1), "board": (1, 1)}
SYMBOL_YELLOW = (231, 198, 22)
BOARD = (150, 146, 139)   # grey chipboard, as the cut edge of the real tiles
PAPER = (196, 192, 184)   # what shows where the print has worn off

# ---------------------------------------------------------------- where they lie (Blender metres)

# The real tile is 3.5 to the width of its box (7.6 cm, measured on a photo of both), and v2's box is 0.304 wide.
SIZE = 0.086
THICK = 0.0021
CHAMFER = 0.0003
CORNER = 0.0006
FLOOR = 0.105
# Middle and turn, seen by a visitor in front of the shelf. games.ts holds the same places for the die to bounce off.
BEDROOM = {"x": 1.9935, "y": 0.3475, "turn": 5.0}
LARDER = {"x": 1.9555, "y": 0.2985, "turn": -6.0}
STACK = {"x": 1.9960, "y": 0.1960, "turn": 2.0, "count": 9}

# For world.py's export: the sheet keeps its full size.
TEX_PX = {"RoomTile": SHEET_PX}


# ---------------------------------------------------------------- the sheet

def fetch():
    if not PDF.exists():
        PDF.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(SOURCE, headers={"User-Agent": "Mozilla/5.0"})
        PDF.write_bytes(urllib.request.urlopen(req, timeout=120).read())
    return PDF


def tool(name, *args):
    exe = shutil.which(name)
    if not exe:
        raise SystemExit(f"{name} is not on PATH (poppler)")
    subprocess.run([exe, *map(str, args)], check=True, stderr=subprocess.DEVNULL)


def picture(page, number):
    """One picture of the print file, from its inks to sRGB."""
    from PIL import Image, ImageCms
    out = ASSETS / "cmyk"
    out.mkdir(parents=True, exist_ok=True)
    path = out / f"c-{page:03}-{number:03}.tif"
    if not path.exists():
        tool("pdfimages", "-tiff", "-p", "-f", page, "-l", page, PDF, out / "c")
    inks = Image.open(path)
    if inks.mode != "CMYK":
        raise SystemExit(f"{path.name} is {inks.mode}: the print file has changed")
    # Without black point compensation: printed black still sends some light back, and a pure black tile looks like a hole.
    return ImageCms.profileToProfile(inks, str(PROFILES / "RSWOP.icm"), ImageCms.createProfile("sRGB"), outputMode="RGB",
                                     renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC)


def numbers(text):
    return [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", text)]


def outlines(d):
    """The closed lines of an SVG path of absolute M, L, H, V, C and Z, with its curves as short straight pieces."""
    lines, line, at = [], [], (0.0, 0.0)
    for op, rest in re.findall(r"([MLHVCZ])([^MLHVCZ]*)", d):
        v = numbers(rest)
        if op == "M":
            lines.append(line)
            line, at = [(v[0], v[1])], (v[0], v[1])
        elif op == "L":
            for p in zip(v[::2], v[1::2]):
                line.append(p)
                at = p
        elif op in "HV":
            at = (v[0], at[1]) if op == "H" else (at[0], v[0])
            line.append(at)
        elif op == "C":
            for i in range(0, len(v), 6):
                x0, y0 = at
                x1, y1, x2, y2, x3, y3 = v[i:i + 6]
                for k in range(1, 9):
                    t, s = k / 8, 1 - k / 8
                    line.append((s**3 * x0 + 3 * s * s * t * x1 + 3 * s * t * t * x2 + t**3 * x3,
                                 s**3 * y0 + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t**3 * y3))
                at = (x3, y3)
    return [p for p in [*lines, line] if len(p) > 2]


def names_on(page, width):
    """What is drawn over the pictures of a page: per picture of `width` px, its white letters and yellow symbols."""
    svg = ASSETS / "svg" / f"p{page}.svg"
    if not svg.exists():
        svg.parent.mkdir(parents=True, exist_ok=True)
        tool("pdftocairo", "-svg", "-f", page, "-l", page, PDF, svg)
    text = re.sub(r'xlink:href="data:[^"]*"', "", svg.read_text(encoding="utf-8"))
    glyphs = {k: outlines(d) for k, d in re.findall(r'<g id="(glyph[-\d]+)">\s*<path d="([^"]*)"', text)}
    pictures = dict(re.findall(r'<image id="([^"]+)"[^>]* width="(\d+)"', text))
    places = [numbers(m) for ref, m in re.findall(r'<use xlink:href="#([^"]+)" transform="matrix\(([^)]*)\)"', text)
              if pictures.get(ref) == str(width)]
    shapes = []
    for block in re.findall(r'<g fill="rgb\(100%, 100%, 100%\)"[^>]*>(.*?)</g>', text, re.S):
        for ref, x, y in re.findall(r'<use xlink:href="#([^"]+)" x="([^"]+)" y="([^"]+)"', block):
            shapes.append(("name", [[(px + float(x), py + float(y)) for px, py in line] for line in glyphs.get(ref, [])]))
    for d in re.findall(r'<path fill-rule="nonzero" fill="rgb\(89\.98[^"]*" [^>]*?d="([^"]*)"', text):
        shapes.append(("symbol", outlines(d)))
    out = []
    for a, b, c, d, e, f in places:
        det = a * d - b * c

        def on_art(p, a=a, b=b, c=c, d=d, e=e, f=f, det=det):
            x, y = p[0] - e, p[1] - f
            return (d * x - c * y) / det, (a * y - b * x) / det
        mine = [(kind, [[on_art(p) for p in line] for line in lines]) for kind, lines in shapes]
        out.append([(kind, lines) for kind, lines in mine if lines and all(0 < v < width for line in lines for p in line for v in p)])
    return out


def draw_names(art, shapes):
    """Puts letters and symbols on the art, each edge from 8 x 8 samples to a pixel."""
    from PIL import Image, ImageChops, ImageDraw
    over = 8
    for want, colour in (("symbol", SYMBOL_YELLOW), ("name", (255, 255, 255))):
        mask = Image.new("1", (art.width * over, art.height * over))
        for kind, lines in shapes:
            if kind != want:
                continue
            shape = Image.new("1", mask.size)
            for line in lines:
                one = Image.new("1", mask.size)
                ImageDraw.Draw(one).polygon([(x * over, y * over) for x, y in line], fill=1)
                shape = ImageChops.logical_xor(shape, one)
            mask = ImageChops.logical_or(mask, shape)
        art.paste(colour, mask=mask.convert("L").resize(art.size, Image.BOX))
    return art


def grain(rng, width, height, cells_x, cells_y):
    """Smooth noise from 0 to 1."""
    import numpy as np
    from PIL import Image
    small = Image.fromarray((rng.random((cells_y, cells_x)) * 255).astype(np.uint8))
    return np.asarray(small.resize((width, height), Image.BICUBIC), np.float32) / 255


def wear(art, seed, bumped):
    """Handled board: the print is rubbed off along the rim here and there, and at the corners, one of them more."""
    import numpy as np
    rng = np.random.default_rng(seed)
    px = np.asarray(art, np.float32)
    n = art.width
    side = np.minimum(np.arange(n), np.arange(n)[::-1]).astype(np.float32)
    rim = np.minimum(side[None, :], side[:, None])
    patchy = grain(rng, n, n, 24, 24) * 0.6 + grain(rng, n, n, 90, 90) * 0.4
    # Kept faint: compressed in blocks and seen from a metre, a strong rub makes the straight edge look torn.
    off = np.clip((patchy - 0.56) * 5, 0, 1) * np.clip(1.6 - rim, 0, 1) * 0.3
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    for corner, (cx, cy) in enumerate(((0, 0), (n - 1, 0), (n - 1, n - 1), (0, n - 1))):
        reach = (9.0 if corner == bumped else 3.6) * (0.65 + 0.7 * grain(rng, n, n, 60, 60))
        # A corner wears along both of its edges, not as a round spot.
        far = np.sqrt(np.abs(x - cx) * np.abs(y - cy)) * 1.5 + (np.abs(x - cx) + np.abs(y - cy)) * 0.42
        off = np.maximum(off, np.clip((reach - far) / 2.2, 0, 1) * 0.88)
    paper = np.array(PAPER, np.float32) * (0.92 + 0.12 * grain(rng, n, n, 160, 160))[..., None]
    return px + (paper - px) * off[..., None]


def board(seed):
    """The cut edge of grey chipboard: fibres along the edge, and a dark line where the printed sheets begin."""
    import numpy as np
    rng = np.random.default_rng(seed)
    fibres = grain(rng, CELL, CELL, 46, 230) * 0.5 + grain(rng, CELL, CELL, 150, CELL) * 0.5
    px = np.array(BOARD, np.float32) * (0.80 + 0.36 * fibres)[..., None]
    v = (np.arange(CELL) % EDGE_PX) / EDGE_PX
    ink = np.clip((np.abs(v - 0.5) - 0.40) / 0.05, 0, 1) * (0.55 + 0.45 * grain(rng, CELL, CELL, 70, 4))[...].T
    return px * (1 - 0.78 * ink.T)[..., None]


# Height of one strip of edge in the "board" cell: a tile's edge is 12 px of it at the scale of the art.
EDGE_PX = 16


def make_sheet():
    import numpy as np
    from PIL import Image
    fetch()
    # Both rooms are on one page, in the order of ART.
    names = {"bedroom": names_on(8, 496)[0], "larder": names_on(8, 495)[0], "back": []}
    sheet = np.zeros((SHEET_PX, SHEET_PX, 3), np.float32)
    for seed, (cell, (page, number, turns)) in enumerate(ART.items()):
        art = draw_names(picture(page, number), names[cell])
        art = art.rotate(90 * turns, expand=True)
        if art.size != (ART_PX, ART_PX):
            art = art.resize((ART_PX, ART_PX), Image.LANCZOS)
        px = wear(art, seed + 11, bumped=(1, 3, 0)[seed])
        cx, cy = CELLS[cell]
        sheet[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL] = np.pad(px, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")
    cx, cy = CELLS["board"]
    sheet[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL] = board(5)
    SHEET.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(sheet + 0.5, 0, 255).astype(np.uint8)).save(SHEET, optimize=True)
    print("wrote", SHEET, SHEET.stat().st_size, "bytes")


# ---------------------------------------------------------------- the shelf around them

def corners(x, y, w, d, turn):
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    return [(x + u * c - v * s, y + u * s + v * c) for u, v in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]


def layout_errors():
    """What the tiles go through: the shelf, the boxes, the die or, for the stack, the other tiles."""
    import layout as L
    c = L.CREDENZA
    x0, x1 = c["divider_x"] + c["divider_t"] / 2, c["x1"] - c["panel"]
    y0, y1 = c["y0"] + c["back"], c["y1"]
    mine = {name: corners(t["x"], t["y"], SIZE, SIZE, t["turn"]) for name, t in
            (("bedroom", BEDROOM), ("larder", LARDER), ("stack", STACK))}
    others = {"Tsuro": corners(*(L.TSORU[k] for k in ("x", "y", "w", "d", "rot"))),
              "Betrayal": corners(*(L.BOARDGAME[k] for k in ("x", "y", "w", "d", "rot"))),
              "the die": corners(L.DIE["x"], L.DIE["y"], L.DIE["w"], L.DIE["w"], L.DIE["rot"])}
    found = [f"{name} leaves the shelf" for name, poly in mine.items()
             if not all(x0 <= x <= x1 and y0 <= y <= y1 for x, y in poly)]
    pairs = [(n, o, mine[n], others[o]) for n in mine for o in others]
    pairs += [("stack", n, mine["stack"], mine[n]) for n in ("bedroom", "larder")]
    return found + [f"{n} meets {o}" for n, o, a, b in pairs if meet(a, b)]


def meet(a, b):
    """Whether two convex outlines overlap (separating axis)."""
    for poly in (a, b):
        for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
            pa, pb = ([(y1 - y0) * x - (x1 - x0) * y for x, y in p] for p in (a, b))
            if max(pa) <= min(pb) or max(pb) <= min(pa):
                return False
    return True


# ---------------------------------------------------------------- the tiles in Blender

def on_sheet(cell, u, v):
    """Blender UV of a point of a cell; u to the right and v up, 0 to 1 over the art."""
    cx, cy = CELLS[cell]
    return (cx * CELL + PAD + u * ART_PX) / SHEET_PX, 1 - (cy * CELL + PAD + (1 - v) * ART_PX) / SHEET_PX


def outline(half):
    """A square with blunt corners, counter-clockwise from above, with how far along the edge each point is."""
    points = []
    r = CORNER
    for i, (sx, sy) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        for k in range(3):
            a = math.radians(-90 + 90 * i + 45 * k)
            points.append((sx * (half - r) + r * math.cos(a), sy * (half - r) + r * math.sin(a)))
    return points


def tile_mesh(name, top, under, strip, whole=True):
    """One tile about its middle, foot at z 0. The visitor reads it with +X to the right and +Y up.

    A tile inside the stack (`whole` false) has only its edge and the rim that a crooked neighbour leaves open.
    """
    import bmesh
    import bpy
    half, t, c = SIZE / 2, THICK, CHAMFER if whole else 0.0
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("UVMap")
    outer, inner = outline(half), [(x * (1 - c / half), y * (1 - c / half)) for x, y in outline(half)]
    n = len(outer)

    def ring(points, z):
        return [bm.verts.new((x, y, z)) for x, y in points]

    def face(verts, cell, mirror=False):
        f = bm.faces.new(verts)
        for lp in f.loops:
            x, y = lp.vert.co.x / SIZE + 0.5, lp.vert.co.y / SIZE + 0.5
            lp[layer].uv = on_sheet(cell, 1 - x if mirror else x, y)
        return f

    low, high = ring(outer, c), ring(outer, t - c)
    along = [0.0]
    for i in range(n):
        (x0, y0), (x1, y1) = outer[i], outer[(i + 1) % n]
        along.append(along[-1] + math.hypot(x1 - x0, y1 - y0))
    cx, cy = CELLS["board"]
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((low[i], low[j], high[j], high[i]))
        # Each side runs along its own strip of the board; the short corners share the strip of the side before them.
        side = (i // 3 + strip) % (CELL // EDGE_PX - 2) + 1
        for lp, (at, v) in zip(f.loops, ((along[i], 0), (along[i + 1], 0), (along[i + 1], 1), (along[i], 1))):
            start = along[i - i % 3]
            u = (at - start) / SIZE * ART_PX
            y = cy * CELL + side * EDGE_PX + (EDGE_PX - 1) - v * (EDGE_PX - 2)
            lp[layer].uv = ((cx * CELL + 4 + u) / SHEET_PX, 1 - y / SHEET_PX)
    if whole:
        top_ring, foot_ring = ring(inner, t), ring(inner, 0.0)
        for i in range(n):
            j = (i + 1) % n
            face((high[i], high[j], top_ring[j], top_ring[i]), top)
            face((foot_ring[i], foot_ring[j], low[j], low[i]), under, mirror=True)
        face(top_ring, top)
        face(foot_ring[::-1], under, mirror=True)
    else:
        rim = ring([(x * 0.9, y * 0.9) for x, y in outer], t)
        for i in range(n):
            j = (i + 1) % n
            face((high[i], high[j], rim[j], rim[i]), top)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    return me


def leaning():
    """How the bedroom lies: its front corner on the shelf, its middle on the corner of the larder below it."""
    from mathutils import Matrix, Vector
    turned = math.radians(180 + BEDROOM["turn"])
    flat = Matrix.Translation((BEDROOM["x"], BEDROOM["y"], FLOOR)) @ Matrix.Rotation(turned, 4, "Z")
    foot = [flat @ Vector((sx * SIZE / 2, sy * SIZE / 2, 0)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    below = corners(LARDER["x"], LARDER["y"], SIZE, SIZE, LARDER["turn"])
    # The corner of the larder that is deepest under the bedroom.
    prop = Vector((*min(below, key=lambda p: math.hypot(p[0] - BEDROOM["x"], p[1] - BEDROOM["y"])), FLOOR + THICK))
    best = None
    for stay in foot:
        way = Vector((prop.x - stay.x, prop.y - stay.y, 0))
        if way.length < 0.02:
            continue
        lift = math.atan2(THICK, way.length)
        axis = way.normalized().cross(Vector((0, 0, 1)))
        pose = Matrix.Translation(stay) @ Matrix.Rotation(lift, 4, axis) @ Matrix.Translation(-stay) @ flat
        lowest = min((pose @ Vector((sx * SIZE / 2, sy * SIZE / 2, 0))).z for sx in (-1, 1) for sy in (-1, 1))
        if lowest > FLOOR - 1e-4 and (best is None or lift < best[0]):
            best = (lift, pose)
    if best is None:
        raise SystemExit("the bedroom tile finds no way to lie on the larder")
    return best[1]


def lay(B):
    """Swaps v2's plain tiles for these. They stay children of the game's root, so they glow with the game."""
    import bpy
    from mathutils import Matrix
    found = layout_errors()
    if found:
        raise SystemExit("room tiles: " + "; ".join(found))
    old = [o for o in bpy.data.objects if o.name.startswith("Game_Tile")]
    root, coll = old[0].parent, old[0].users_collection[0]
    plain = old[0].data.materials[0]
    for o in old:
        bpy.data.objects.remove(o)
    bpy.data.materials.remove(plain)
    # The page and the export know the tiles by this name.
    mat = B.printed("RoomTile", SHEET, rough=0.46)
    bpy.context.view_layer.update()

    def put(name, me, pose):
        me.materials.append(mat)
        o = bpy.data.objects.new(name, me)
        coll.objects.link(o)
        o.parent = root
        o.matrix_world = pose
        return o

    def flat(x, y, z, turn):
        return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(180 + turn), 4, "Z")

    out = [put("Game_Tile_Larder", tile_mesh("Game_Tile_Larder", "larder", "back", 0), flat(LARDER["x"], LARDER["y"], FLOOR, LARDER["turn"])),
           put("Game_Tile_Bedroom", tile_mesh("Game_Tile_Bedroom", "bedroom", "back", 5), leaning())]
    rng = random.Random(4)
    last = STACK["count"] - 1
    for i in range(STACK["count"]):
        # Put back by hand: nearly straight, with the top tile a little askew.
        x, y = (STACK[k] + rng.uniform(-0.0011, 0.0011) for k in ("x", "y"))
        turn = STACK["turn"] + (-5.0 if i == last else rng.uniform(-1.6, 1.6))
        me = tile_mesh(f"Game_Tile_Stack{i}", "back", "bedroom", 9 + 3 * i, whole=i == last)
        out.append(put(f"Game_Tile_Stack{i}", me, flat(x, y, FLOOR + i * THICK, turn)))
    return out


if __name__ == "__main__":
    make_sheet()
