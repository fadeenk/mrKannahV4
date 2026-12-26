"""Pictures for the back half of the room: python design/office/next/parts/back_textures.py [books card globe prints sign]

books    the atlas of all covers and spines, from ../textures/books
card     the card of the Startup Week talk, from the talk's page: for the panel and for the frame
globe    a world map from Natural Earth's 1:110m land (public domain)
prints   the still of the video, the slate, the landing pad, the radio dial and the leaves, on one sheet (PRINTS)
sign     the letters of the ON AIR light

Needs Pillow and numpy, so it runs in the PC's Python; back.py calls it when a source is newer than the atlas.
"""

import json
import math
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import back_books as books  # noqa: E402

OUT = books.OUT
LAND = books.NEXT / "assets" / "natural-earth-110m" / "ne_110m_land.geojson"
# YouTube's largest still of the video on the screen: 1280 x 720, with black bars of 86 px above and below the film.
STILL = books.NEXT / "textures" / "onair" / "video-still.jpg"
STILL_BAR = 86 / 720
CARD = books.REPO / "docs" / "Talks" / "San Diego Start Up Week 2019" / "cover.png"
# For the talk's panel, sharp on a phone's screen too.
CARD_PANEL = books.REPO / "static" / "img" / "showcase" / "talk-startup-week-2019.webp"
CARD_PX = (1440, 756)
# For the frame. Powers of two, as the model file wants them; the picture fills the frame, which has the card's shape.
CARD_PRINT = books.NEXT / "textures" / "onair" / "startup-week-print.png"
CARD_PRINT_PX = (1024, 512)
# A screen's white would burn out in the drone's light: the print is as white as the paper around it.
PRINT_WHITE = 0.90
FONTS = pathlib.Path("C:/Windows/Fonts")
MINT = (37, 194, 160)
CHARCOAL = (34, 36, 39)

PRINTS_PX = 1024
# Pixel boxes (x, y, w, h) from the top left of prints.png.
PRINTS = {
    "video": (0, 0, 1024, 576),
    "pad": (0, 584, 332, 332),
    "dial": (0, 924, 332, 71),
    "leaf_broad": (340, 584, 230, 400),
    "leaf_heart": (578, 584, 206, 220),
    "slate": (578, 812, 206, 158),
    "leaf_blade": (792, 584, 60, 420),
}


def font(name, size):
    from PIL import ImageFont
    return ImageFont.truetype(str(FONTS / name), size)


def rgb(colour):
    return tuple(int(colour.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))


# ---------------------------------------------------------------- books

def book_atlas():
    from PIL import Image, ImageDraw
    sheet = Image.new("RGB", (books.ATLAS_W, books.ATLAS_H), (60, 60, 60))
    draw = ImageDraw.Draw(sheet)
    all_books = books.books()
    boxes = books.cells(all_books)
    for b in all_books:
        cell = boxes[b["id"]]
        for side in ("front", "spine"):
            x, y, w, h = cell[side]
            im = Image.open(books.PICTURES / f"{b['id']}_{side}.png").convert("RGB").resize((w, h), Image.LANCZOS)
            # The edge pixels run on into the gap, so that smaller mip levels do not mix neighbours.
            g = books.PAD // 2
            sheet.paste(im.resize((w + 2 * g, h + 2 * g)), (x - g, y - g))
            sheet.paste(im, (x, y))
        x, y, w, h = cell["cloth"]
        draw.rectangle((x - 4, y - 4, x + w + 4, y + h + 4), fill=rgb(b["cloth"]))
        x, y, w, h = cell["page"]
        page = rgb(b["page"])
        for i in range(-4, w + 5):
            shade = 1 - 0.13 * (i % 3 == 0) - 0.05 * (i % 5 == 0)
            draw.line((x + i, y - 4, x + i, y + h + 4), fill=tuple(int(c * shade) for c in page))
    sheet.save(books.ATLAS)
    print("wrote", books.ATLAS)


# ---------------------------------------------------------------- globe

def globe():
    from PIL import Image, ImageDraw, ImageFilter
    w, h, s = 1024, 512, 3
    sea, land, shore, lines = (226, 218, 198), (122, 143, 108), (88, 104, 80), (196, 186, 163)
    im = Image.new("RGB", (w * s, h * s), sea)
    d = ImageDraw.Draw(im)
    at = lambda lon, lat: ((lon + 180) / 360 * w * s, (90 - lat) / 180 * h * s)  # noqa: E731
    shapes = []
    for f in json.loads(LAND.read_text(encoding="utf-8"))["features"]:
        shapes.append([at(*p[:2]) for p in f["geometry"]["coordinates"][0]])
    # A faint darker rim in the sea along every coast, as on a school globe.
    rim = Image.new("L", im.size, 0)
    rd = ImageDraw.Draw(rim)
    for pts in shapes:
        rd.line(pts, fill=255, width=26)
    im.paste((206, 203, 184), mask=rim.filter(ImageFilter.GaussianBlur(12)))
    for lon in range(-180, 181, 15):
        d.line((*at(lon, 90), *at(lon, -90)), fill=lines, width=2)
    for lat in range(-75, 76, 15):
        d.line((*at(-180, lat), *at(180, lat)), fill=lines if lat else (164, 134, 92), width=2 if lat else 5)
    for pts in shapes:
        d.polygon(pts, fill=land)
        d.line(pts, fill=shore, width=4)
    im = im.resize((w, h), Image.LANCZOS)
    im.save(OUT / "globe.png")
    print("wrote", OUT / "globe.png")


# ---------------------------------------------------------------- prints

def leaf(size, kind):
    from PIL import Image, ImageDraw, ImageFilter
    import random
    w, h = size
    s = 3
    rng = random.Random(3)
    dark, pale = {"broad": ((38, 74, 40), (118, 146, 92)), "heart": ((58, 104, 48), (150, 172, 96)),
                  "blade": ((52, 84, 58), (168, 170, 96))}[kind]
    im = Image.new("RGB", (w * s, h * s), dark)
    d = ImageDraw.Draw(im)
    if kind == "blade":
        for i in range(46):
            y = i / 46 * h * s
            tone = rng.uniform(-16, 14)
            pts = [(x, y + math.sin(x / (w * s) * 9 + i) * 7 * s) for x in range(0, w * s + 1, 6)]
            d.line(pts, fill=tuple(int(c + tone + 14) for c in dark), width=rng.randint(4, 14))
        d.rectangle((0, 0, w * s * 0.12, h * s), fill=pale)
        d.rectangle((w * s * 0.88, 0, w * s, h * s), fill=pale)
    else:
        for _ in range(60 if kind == "heart" else 0):
            x, y, r = rng.uniform(0, w * s), rng.uniform(0, h * s), rng.uniform(3, 22) * s
            d.ellipse((x - r * 0.4, y - r, x + r * 0.4, y + r), fill=tuple(int(c + rng.uniform(-6, 26)) for c in dark))
        im = im.filter(ImageFilter.GaussianBlur(3 * s))
        d = ImageDraw.Draw(im)
        n = 9 if kind == "broad" else 5
        for i in range(n):
            y = h * s * (0.93 - 0.82 * i / (n - 1))
            for side in (-1, 1):
                pts = [(w * s / 2 + side * t * w * s * 0.52, y - (t ** 1.4) * h * s * 0.13) for t in (k / 8 for k in range(9))]
                d.line(pts, fill=tuple((a + b) // 2 for a, b in zip(dark, pale)), width=2 * s)
        d.line((w * s / 2, 0, w * s / 2, h * s), fill=pale, width=4 * s)
    return im.resize((w, h), Image.LANCZOS)


def landing_pad(px):
    from PIL import Image, ImageDraw
    s = 3
    n = px * s
    im = Image.new("RGB", (n, n), CHARCOAL)
    d = ImageDraw.Draw(im)
    ring = lambda r, width, c: d.ellipse((n / 2 - r * n, n / 2 - r * n, n / 2 + r * n, n / 2 + r * n), outline=c, width=int(width * n))  # noqa: E731
    ring(0.40, 0.010, (206, 210, 208))
    ring(0.27, 0.022, MINT)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        p = [(n / 2 + math.cos(a + da) * r * n, n / 2 + math.sin(a + da) * r * n) for r, da in ((0.39, -0.10), (0.33, 0), (0.39, 0.10))]
        d.polygon(p, fill=(206, 210, 208))
    c, arm = n / 2, 0.065 * n
    for x in (-1, 1):
        d.rectangle((c + x * arm - 0.012 * n, c - 0.095 * n, c + x * arm + 0.012 * n, c + 0.095 * n), fill=(232, 234, 230))
    d.rectangle((c - arm, c - 0.012 * n, c + arm, c + 0.012 * n), fill=(232, 234, 230))
    return im.resize((px, px), Image.LANCZOS)


def dial(size):
    from PIL import Image, ImageDraw
    w, h = size
    s = 3
    im = Image.new("RGB", (w * s, h * s), (243, 222, 176))
    d = ImageDraw.Draw(im)
    ink, red = (58, 42, 26), (176, 44, 30)
    small, name = font("bahnschrift.ttf", 17 * s), font("bahnschrift.ttf", 15 * s)
    for row, label, marks in ((0.30, "FM", (88, 92, 96, 100, 104, 108)), (0.76, "AM", (54, 60, 70, 85, 110, 160))):
        y = h * s * row
        d.text((14 * s, y), label, font=name, fill=red, anchor="lm")
        for i, m in enumerate(marks):
            x = (70 + i * (w - 110) / (len(marks) - 1)) * s
            d.text((x, y), str(m), font=small, fill=ink, anchor="mm")
    y = h * s * 0.53
    d.line((60 * s, y, (w - 24) * s, y), fill=ink, width=s)
    for i in range(61):
        x = (60 + i * (w - 84) / 60) * s
        tall = 9 if i % 10 == 0 else 6 if i % 5 == 0 else 3.5
        d.line((x, y - tall * s, x, y + tall * s), fill=ink, width=s)
    x = w * s * 0.61
    d.line((x, h * s * 0.10, x, h * s * 0.92), fill=red, width=3 * s)
    return im.resize((w, h), Image.LANCZOS)


def video(size):
    """The still as a player shows it: its own black bars carry the title, the length and the mark for play."""
    from PIL import Image, ImageDraw
    w, h = size
    s = 3
    im = Image.open(STILL).convert("RGB").resize((w * s, h * s), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    bar = STILL_BAR * h * s
    d.rectangle((0, 0, w * s, bar - s), fill=(0, 0, 0))
    d.rectangle((0, h * s - bar + s, w * s, h * s), fill=(0, 0, 0))
    ink, quiet = (236, 238, 236), (150, 156, 154)
    side, top, low = 26 * s, bar * 0.52, h * s - bar * 0.5
    d.text((side, top), "How does your phone know the time?", font=font("seguisb.ttf", 30 * s), fill=ink, anchor="lm")
    d.text((w * s - side, top), "ArkusNexus", font=font("segoeui.ttf", 25 * s), fill=quiet, anchor="rm")
    tall = 17 * s
    d.polygon([(side, low - tall), (side, low + tall), (side + tall * 1.72, low)], fill=ink)
    x0, x1 = side + 56 * s, w * s - side - 92 * s
    d.rounded_rectangle((x0, low - 2.5 * s, x1, low + 2.5 * s), 2.5 * s, fill=(92, 98, 96))
    d.ellipse((x0 - 9 * s, low - 9 * s, x0 + 9 * s, low + 9 * s), fill=MINT)
    d.text((w * s - side, low), "22:38", font=font("segoeui.ttf", 25 * s), fill=quiet, anchor="rm")
    return im.resize((w, h), Image.LANCZOS)


def slate(size):
    """The board of a clapper: a black slate with white rules, a scene and a take in chalk."""
    from PIL import Image, ImageDraw
    w, h = size
    s = 4
    im = Image.new("RGB", (w * s, h * s), (24, 25, 27))
    d = ImageDraw.Draw(im)
    rule, chalk = (212, 214, 210), (236, 234, 226)
    label, hand = font("bahnschrift.ttf", 13 * s), font("segoepr.ttf", 34 * s)
    line = lambda *p: d.line([v * s for v in p], fill=rule, width=round(1.6 * s))  # noqa: E731
    line(8, 74, w - 8, 74)
    for x in (w / 3, 2 * w / 3):
        line(x, 8, x, 74)
    for i, (name, mark) in enumerate((("ROLL", "1"), ("SCENE", "4"), ("TAKE", "2"))):
        x = (i + 0.5) * w / 3 * s
        d.text((x, 15 * s), name, font=label, fill=rule, anchor="mm")
        d.text((x, 47 * s), mark, font=hand, fill=chalk, anchor="mm")
    for y, name in ((94, "DATE"), (116, "CAMERA"), (138, "SOUND")):
        d.text((12 * s, y * s), name, font=label, fill=rule, anchor="lm")
        line(78, y + 7, w - 12, y + 7)
    return im.resize((w, h), Image.LANCZOS)


def prints():
    from PIL import Image
    sheet = Image.new("RGB", (PRINTS_PX, PRINTS_PX), (120, 120, 118))
    pictures = {
        "video": video(PRINTS["video"][2:]),
        "slate": slate(PRINTS["slate"][2:]),
        "pad": landing_pad(PRINTS["pad"][2]),
        "dial": dial((560, 120)),
        "leaf_broad": leaf(PRINTS["leaf_broad"][2:], "broad"),
        "leaf_heart": leaf(PRINTS["leaf_heart"][2:], "heart"),
        "leaf_blade": leaf(PRINTS["leaf_blade"][2:], "blade"),
    }
    for name, (x, y, w, h) in PRINTS.items():
        sheet.paste(pictures[name].resize((w, h), Image.LANCZOS), (x, y))
    sheet.save(OUT / "prints.png")
    print("wrote", OUT / "prints.png")


def sign():
    """The face of the light at rest: white letters in dark red glass. stage-light.ts finds the letters by their blue."""
    from PIL import Image, ImageDraw
    w, h, s = 512, 176, 4
    glass, letters = (46, 13, 13), (206, 198, 192)
    im = Image.new("RGB", (w * s, h * s), glass)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((13 * s, 13 * s, (w - 13) * s, (h - 13) * s), 15 * s, outline=letters, width=5 * s)
    d.text((w * s / 2, h * s * 0.505), "ON AIR", font=font("bahnschrift.ttf", 116 * s), fill=letters, anchor="mm",
           stroke_width=round(1.6 * s), stroke_fill=letters)
    im.resize((w, h), Image.LANCZOS).save(OUT / "sign.png")
    print("wrote", OUT / "sign.png")


def card():
    """The event's card of the talk, with his picture: as it is for the panel, and as a print for the frame."""
    from PIL import Image
    with Image.open(CARD) as im:
        im = im.convert("RGB")
    im.resize(CARD_PX, Image.LANCZOS).save(CARD_PANEL, quality=94, method=6)
    im.resize(CARD_PRINT_PX, Image.LANCZOS).point(lambda v: round(v * PRINT_WHITE)).save(CARD_PRINT, optimize=True)
    print("wrote", CARD_PANEL, CARD_PRINT)


STEPS = {"books": book_atlas, "card": card, "globe": globe, "prints": prints, "sign": sign}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for step in sys.argv[1:] or STEPS:
        STEPS[step]()
