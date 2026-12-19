"""Generate the printed-surface textures (frame art, cards, binders, calendar, clock face, badge, screen).

Run with Python 3 + Pillow from the repo root: `python design/office/v2/make_textures.py`.
Output: design/office/v2/textures/*.png. Real site images come from static/img.
"""

import pathlib

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[2]
OUT = HERE / "textures"
SHOW = REPO / "static" / "img" / "showcase"
FONTS = pathlib.Path("C:/Windows/Fonts")

GREEN = (46, 125, 82)
MINT = (37, 194, 160)
INK = (34, 38, 41)
GREY_LINE = (196, 199, 200)
PAPER = (248, 247, 243)
MAT = (243, 241, 235)


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


SANS, SANS_SB, SANS_B, SERIF_B = "segoeui.ttf", "seguisb.ttf", "segoeuib.ttf", "georgiab.ttf"


def save(img, name):
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / name)
    print("wrote", name, img.size)


def matted(art_path, mat_w, mat_h, margin, px_per_m=3600):
    """Art centred on a mat of mat_w x mat_h metres, with at least `margin` metres of mat."""
    W, H = int(mat_w * px_per_m), int(mat_h * px_per_m)
    img = Image.new("RGB", (W, H), MAT)
    art = Image.open(art_path).convert("RGB")
    m = int(margin * px_per_m)
    s = min((W - 2 * m) / art.width, (H - 2 * m) / art.height)
    art = art.resize((int(art.width * s), int(art.height * s)), Image.LANCZOS)
    x, y = (W - art.width) // 2, (H - art.height) // 2
    # a faint bevel shadow around the window cut in the mat
    shadow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shadow).rectangle([x - 6, y - 4, x + art.width + 2, y + art.height + 8], fill=60)
    shadow = shadow.filter(ImageFilter.GaussianBlur(5))
    img.paste((120, 118, 112), (0, 0), shadow)
    img.paste(art, (x, y))
    return img


def lines(d, x, y, w, n, gap, thick, colour=GREY_LINE, last_frac=0.6):
    for i in range(n):
        ww = w if i < n - 1 else int(w * last_frac)
        d.rounded_rectangle([x, y + i * gap, x + ww, y + i * gap + thick], radius=thick // 2, fill=colour)


def circular_photo(path, diameter):
    """Square portrait cropped to a circle with a smooth alpha edge (4x supersampled mask)."""
    src = Image.open(path).convert("RGB")
    s = min(src.width, src.height)
    x0, y0 = (src.width - s) // 2, (src.height - s) // 2
    photo = src.crop((x0, y0, x0 + s, y0 + s)).resize((diameter, diameter), Image.LANCZOS)
    mask = Image.new("L", (diameter * 4, diameter * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, diameter * 4 - 1, diameter * 4 - 1], fill=255)
    mask = mask.resize((diameter, diameter), Image.LANCZOS)
    out = Image.new("RGBA", (diameter, diameter), (0, 0, 0, 0))
    out.paste(photo, (0, 0), mask)
    return out


def pin_card(name, role, photo=None, size=(1080, 720)):
    """Clean side of a pinned quote card: photo with name and role, matching desk-cards.tsx."""
    img = Image.new("RGB", size, PAPER)
    d = ImageDraw.Draw(img)
    text_x = round(0.3642 * size[0])
    if photo:
        src = REPO / "static" / "img" / "testimonials" / photo
        diameter = round(0.247 * size[0])
        avatar = circular_photo(src, diameter)
        cx, cy = round(0.1975 * size[0]), round(0.5278 * size[1])
        img.paste(avatar, (cx - diameter // 2, cy - diameter // 2), avatar)
    else:
        text_x = 93
    d.rectangle([text_x, 248, text_x + 120, 258], fill=(46, 133, 85))
    fs = 82
    while d.textlength(name, font=font(SERIF_B, fs)) > size[0] - text_x - 67:
        fs -= 3
    d.text((text_x, 347), name, font=font(SERIF_B, fs), fill=(26, 26, 26), anchor="lm")
    d.text((text_x, 453), role, font=font(SANS_SB, 52), fill=(41, 120, 76), anchor="lm")
    return img


def engagement_card(title, sub=None, size=(720, 960)):
    img = Image.new("RGB", size, PAPER)
    d = ImageDraw.Draw(img)
    y = 80
    for line in title.split("\n"):
        d.text((64, y), line, font=font(SANS_SB, 74), fill=INK)
        y += 88
    if sub:
        d.text((64, y + 4), sub, font=font(SANS, 46), fill=(90, 96, 100))
        y += 70
    lines(d, 64, y + 70, 560, 5, 54, 14)
    return img


def tab_label(size=(600, 180)):
    img = Image.new("RGB", size, GREEN)
    d = ImageDraw.Draw(img)
    f = font(SANS_SB, 92)
    tw = d.textlength("Start here", font=f)
    d.text(((size[0] - tw) / 2, 30), "Start here", font=f, fill=(255, 255, 255))
    return img


def wrap_text(d, text, fnt, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if d.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def binder_cover(logo_path, number, headline, engagement, outcome, size=(1600, 1350)):
    """Client case-study binder cover (matches the 0.32 x 0.27 m cover plane).

    Green series band, client logo, serif headline and result on off-white.
    """
    W, H = size
    img = Image.new("RGB", (W, H), (246, 246, 243))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 246], fill=(46, 133, 85))
    d.text((100, 72), "CLIENT CASE STUDY", font=font(SANS_SB, 58), fill=(255, 255, 255))
    d.text((W - 100, 56), number, font=font(SERIF_B, 132), fill=(255, 255, 255), anchor="ra")
    d.rectangle([100, 190, 760, 198], fill=(255, 255, 255))
    # Client logo, fitted into the upper white area.
    logo = Image.open(logo_path).convert("RGBA")
    max_w, max_h = 1400, 250
    s = min(max_w / logo.width, max_h / logo.height)
    lw, lh = round(logo.width * s), round(logo.height * s)
    logo = logo.resize((lw, lh), Image.LANCZOS)
    img.paste(logo, (100, 295 + (max_h - lh) // 2), logo)
    # Headline in the display serif, wrapped to the cover measure.
    y = 605
    f_head = font(SERIF_B, 92)
    for line in wrap_text(d, headline, f_head, W - 200):
        d.text((100, y), line, font=f_head, fill=INK)
        y += 108
    # Footer: engagement and lead result.
    d.rectangle([100, 1134, W - 100, 1138], fill=(197, 205, 198))
    d.text((100, 1176), engagement.upper(), font=font(SANS_SB, 44), fill=(41, 120, 76))
    d.text((100, 1246), outcome, font=font(SANS_SB, 52), fill=INK)
    return img


def binder_cover_portico(size=(1600, 1350)):
    return binder_cover(
        REPO / "static" / "img" / "logos" / "portico.png",
        "01",
        "Two years embedded with Portico's Success team",
        "Embedded Delivery Partner",
        "24 initiatives in 9 months",
        size,
    )


def binder_cover_agi(size=(1600, 1350)):
    return binder_cover(
        REPO / "static" / "office-next" / "clients" / "agi-logo.png",
        "02",
        "A product American Growth Insurance could demo in stealth",
        "Fixed-Scope Project",
        "4 weeks to a working AI assistant",
        size,
    )


def binder_spine(title, number, size=(2480, 280)):
    """Spine strip for a 0.32 m long x 0.036 m thick binder: title left, green number band right."""
    img = Image.new("RGB", size, (246, 246, 243))
    d = ImageDraw.Draw(img)
    fs = 132
    while d.textlength(title, font=font(SANS_SB, fs)) > size[0] - 800:
        fs -= 6
    cy = size[1] / 2
    d.text((110, cy - fs * 0.62), title, font=font(SANS_SB, fs), fill=INK)
    d.rectangle([size[0] - 560, 0, size[0] - 260, size[1]], fill=GREEN)
    f = font(SANS_SB, 132)
    tw = d.textlength(number, font=f)
    d.text((size[0] - 410 - tw / 2, cy - 132 * 0.62), number, font=f, fill=(255, 255, 255))
    return img


def binder_spine_runtime(logo_path, number, label=None, size=(2480, 280)):
    """Runtime Clients-zone spine: official client wordmark lockup and the numbered green band."""
    img = Image.new("RGB", size, (246, 246, 243))
    logo = Image.open(logo_path).convert("RGBA")
    s = min(1620 / logo.width, 130 / logo.height)
    lw, lh = round(logo.width * s), round(logo.height * s)
    logo = logo.resize((lw, lh), Image.LANCZOS)
    img.paste(logo, (110, (size[1] - lh) // 2), logo)
    d = ImageDraw.Draw(img)
    if label:
        lf = font(SANS_SB, 76)
        d.text((110 + lw + 70, size[1] // 2), label, font=lf, fill=(41, 120, 76), anchor="lm")
    d.rectangle([size[0] - 560, 0, size[0] - 260, size[1]], fill=GREEN)
    f = font(SANS_SB, 132)
    tw = d.textlength(number, font=f)
    d.text((size[0] - 410 - tw / 2, size[1] / 2 - 132 * 0.62), number, font=f, fill=(255, 255, 255))
    return img


def binder_spine_agi_runtime(size=(2480, 280)):
    return binder_spine_runtime(REPO / "static" / "office-next" / "clients" / "agi-logo.png", "02", None, size)


def binder_spine_portico_runtime(size=(2480, 280)):
    return binder_spine_runtime(REPO / "static" / "img" / "logos" / "portico.png", "01",
                                "Embedded Delivery Partner", size)


def page_edges(size=(512, 512)):
    img = Image.new("RGB", size, (238, 234, 222))
    d = ImageDraw.Draw(img)
    for y in range(0, size[1], 6):
        shade = 222 + (y * 37 % 17)
        d.line([(0, y), (size[0], y)], fill=(shade, shade - 4, shade - 14), width=2)
    return img


def calendar_page(size=(1320, 1230)):
    img = Image.new("RGB", size, PAPER)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, size[0], 190], fill=GREEN)
    f_head, f_day = font(SANS, 30), font(SANS_SB, 46)
    gx, gy, cw, ch = 70, 300, (size[0] - 140) / 7, 150
    for i, wd in enumerate(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]):
        d.text((gx + i * cw + 8, 240), wd, font=f_head, fill=(110, 116, 120))
    for r in range(6):
        for c in range(7):
            x, y = gx + c * cw, gy + r * ch
            d.rectangle([x, y, x + cw, y + ch], outline=(205, 207, 205), width=3)
    day = 1
    for r in range(6):
        for c in range(7):
            if r == 0 and c < 3 or day > 31:
                continue
            x, y = gx + c * cw, gy + r * ch
            d.text((x + 14, y + 8), str(day), font=f_day, fill=INK)
            if day == 18:
                d.ellipse([x + 4, y + 2, x + 92, y + 70], outline=GREEN, width=7)
            day += 1
    return img


def clock_face(size=2048):
    img = Image.new("RGB", (size, size), (250, 250, 248))
    d = ImageDraw.Draw(img)
    c = size / 2
    import math
    for i in range(12):
        a = math.radians(i * 30)
        r0, r1 = size * 0.36, size * 0.46
        w = 34 if i % 3 == 0 else 26
        x0, y0 = c + r0 * math.sin(a), c - r0 * math.cos(a)
        x1, y1 = c + r1 * math.sin(a), c - r1 * math.cos(a)
        d.line([(x0, y0), (x1, y1)], fill=INK, width=w)
    return img


STRAP_GREEN = (46, 133, 85)   # #2e8555


def strap_label(width=2048, height=128, repeats=3):
    """Lanyard strap print: white letter-spaced semibold 'MR. KANNAH' repeated along the strap, dot separated.

    Drawn horizontally then turned 90 degrees clockwise, so the strip is 128 x 2048 with the first
    repeat at the hook (top) end.
    """
    strip = Image.new("RGB", (width, height), STRAP_GREEN)
    d = ImageDraw.Draw(strip)
    f = font(SANS_SB, 80)
    track = 9
    label = "MR. KANNAH"
    widths = [d.textlength(ch, font=f) for ch in label]
    text_w = sum(widths) + track * (len(label) - 1)
    box = d.textbbox((0, 0), "H", font=f)
    y = (height - (box[3] - box[1])) / 2 - box[1]
    cell = width / repeats
    for i in range(repeats):
        x = i * cell + (cell - text_w) / 2
        for ch, w in zip(label, widths):
            d.text((x, y), ch, font=f, fill=(255, 255, 255))
            x += w + track
    cy = height / 2
    for i in range(1, repeats):
        cx = i * cell
        d.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=(255, 255, 255))
    return strip.transpose(Image.Transpose.ROTATE_270)


def badge_front(size=(860, 1300)):
    img = Image.new("RGB", size, (236, 238, 236))
    d = ImageDraw.Draw(img)
    W = size[0]
    d.rounded_rectangle([W / 2 - 75, 70, W / 2 + 75, 110], radius=20, fill=(214, 216, 214))
    photo = Image.open(REPO / "static" / "img" / "fadee-card-480.webp").convert("RGB").resize((200, 200), Image.LANCZOS)
    mask = Image.new("L", (200, 200), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, 199, 199], fill=255)
    d.ellipse([W / 2 - 110, 170, W / 2 + 110, 390], fill=(255, 255, 255))
    img.paste(photo, (int(W / 2 - 100), 180), mask)

    def centred(y, text, f, fill):
        tw = d.textlength(text, font=f)
        d.text(((W - tw) / 2, y), text, font=f, fill=fill)

    centred(410, "Fadee Kannah", font(SERIF_B, 72), INK)
    centred(505, "Senior engineering for SaaS teams", font(SANS, 38), (60, 64, 66))
    centred(560, "I ship the work that keeps slipping.", font(SANS, 30), (110, 114, 116))
    for i, (label, value) in enumerate([("Phone", "(702) 337-3306"), ("Email", "fadeekannah@gmail.com")]):
        y = 630 + i * 120
        d.rounded_rectangle([70, y, W - 70, y + 100], radius=18, fill=(248, 249, 248), outline=(220, 222, 220), width=2)
        d.rounded_rectangle([90, y + 22, 146, y + 78], radius=12, fill=(214, 234, 222))
        d.text((170, y + 14), label, font=font(SANS, 26), fill=(110, 114, 116))
        d.text((170, y + 46), value, font=font(SANS_SB, 34), fill=INK)
    d.rounded_rectangle([70, 880, W - 70, 950], radius=14, fill=GREEN)
    centred(893, "Save contact", font(SANS_SB, 34), (255, 255, 255))
    d.rounded_rectangle([70, 966, W - 70, 1036], radius=14, outline=GREEN, width=4)
    centred(979, "Book a free 30-min call", font(SANS_SB, 34), GREEN)
    for i, label in enumerate(["Share", "QR code"]):
        x0 = 70 + i * (W - 140) / 2 + (8 if i else 0)
        d.rounded_rectangle([x0, 1052, x0 + (W - 140) / 2 - 8, 1118], radius=14, fill=(248, 249, 248), outline=(220, 222, 220), width=2)
        tw = d.textlength(label, font=font(SANS_SB, 32))
        d.text((x0 + ((W - 140) / 2 - 8 - tw) / 2, 1064), label, font=font(SANS_SB, 32), fill=INK)
    d.line([(70, 1145), (W - 70, 1145)], fill=(214, 216, 214), width=2)
    for i in range(3):
        d.rounded_rectangle([70 + i * 76, 1170, 130 + i * 76, 1230], radius=10, outline=GREEN, width=4)
    for i in range(2):
        d.ellipse([W - 150 + i * 56, 1180, W - 110 + i * 56, 1220], outline=(110, 114, 116), width=4)
    return img


def screen(night=False, size=(2400, 1350)):
    bg = (22, 28, 31) if night else (233, 239, 234)
    panel = (34, 42, 46) if night else (250, 251, 250)
    ink = (225, 232, 228) if night else INK
    sub = (150, 160, 156) if night else (96, 102, 106)
    accent = MINT if night else GREEN
    img = Image.new("RGB", size, bg)
    d = ImageDraw.Draw(img)
    # soft wallpaper arcs
    d.ellipse([1500, -900, 3600, 1200], outline=(40, 52, 56) if night else (220, 230, 223), width=6)
    d.ellipse([1100, 400, 3000, 2300], outline=(40, 52, 56) if night else (220, 230, 223), width=6)
    for i, name in enumerate(["About", "VideoArchiver", "AI Assistant", "iFolio", "Agent Platform", "MeetingHero", "Calendar"]):
        y = 70 + i * 178
        d.rounded_rectangle([90, y, 190, y + 100], radius=22, fill=panel)
        d.rounded_rectangle([118, y + 28, 162, y + 72], radius=8, fill=ink)
        tw = d.textlength(name, font=font(SANS, 30))
        d.text((140 - tw / 2, y + 108), name, font=font(SANS, 30), fill=ink)
    d.rounded_rectangle([370, 70, 2300, 330], radius=24, fill=panel)
    stats = [("18+", "Years building software"), ("$100M+", "Raised by companies I've built for"),
             ("$30M", "CourseKey exit to private equity"), ("2", "US patents as co-inventor")]
    for i, (v, label) in enumerate(stats):
        cx = 370 + (i + 0.5) * 1930 / 4
        tw = d.textlength(v, font=font(SANS_B, 92))
        d.text((cx - tw / 2, 110), v, font=font(SANS_B, 92), fill=accent)
        tw = d.textlength(label, font=font(SANS, 30))
        d.text((cx - tw / 2, 240), label, font=font(SANS, 30), fill=sub)
    # VideoArchiver window
    d.rounded_rectangle([370, 420, 1370, 1080], radius=18, fill=panel)
    d.text((780, 438), "VideoArchiver", font=font(SANS, 34), fill=ink)
    poster = Image.open(SHOW / "videoarchiver-poster.jpg").convert("RGB").resize((900, 480), Image.LANCZOS)
    img.paste(poster, (420, 500))
    d.ellipse([820, 690, 920, 790], fill=(240, 240, 240))
    d.polygon([(855, 715), (855, 765), (895, 740)], fill=(40, 40, 40))
    d.text((720, 1010), "Open write-up \u2192", font=font(SANS, 36), fill=accent)
    # booking window
    d.rounded_rectangle([1290, 520, 2300, 1220], radius=18, fill=panel)
    d.text((1330, 560), "Book a 30-min call", font=font(SANS_SB, 44), fill=ink)
    for i, wd in enumerate(["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]):
        d.text((1340 + i * 86, 660), wd, font=font(SANS, 28), fill=sub)
    day = 1
    for r in range(5):
        for c in range(7):
            if (r == 0 and c < 1) or day > 31:
                continue
            x, y = 1340 + c * 86, 720 + r * 86
            if day == 18:
                d.ellipse([x - 14, y - 10, x + 52, y + 56], fill=accent)
            d.text((x, y), str(day), font=font(SANS, 34), fill=(255, 255, 255) if day == 18 else ink)
            day += 1
    for i, t in enumerate(["9:30 AM", "11:00 AM", "2:00 PM"]):
        d.rounded_rectangle([1990, 700 + i * 100, 2240, 770 + i * 100], radius=12, outline=sub, width=3)
        d.text((2040, 712 + i * 100), t, font=font(SANS, 34), fill=ink)
    return img


BETRAYAL_SRC = HERE / "assets" / "betrayal" / "box_front_2nd.jpg"
BETRAYAL_URL = (
    "https://www.hasbro.com/common/productimages/en_US/8450F69A05BE4BB28146EBCE86E4C868/"
    "b469c6daed09e4d0de30cdf55538d1eed689be9e.jpg"
)
# Front face of the 2nd Edition box inside the 1000 px product photo: UL, LL, LR, UR.
BETRAYAL_FACE = (258, 76, 252, 930, 890, 810, 921, 44)


def betrayal_source():
    if not BETRAYAL_SRC.exists():
        import urllib.request

        BETRAYAL_SRC.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(BETRAYAL_URL, headers={"User-Agent": "Mozilla/5.0"})
        BETRAYAL_SRC.write_bytes(urllib.request.urlopen(req, timeout=60).read())
    return Image.open(BETRAYAL_SRC).convert("RGB")


def betrayal(side=False):
    """Lid: the publisher's 2nd Edition box photo, warped to the front face. Side: title band cropped from it."""
    face = betrayal_source().transform((1600, 1600), Image.Transform.QUAD, BETRAYAL_FACE,
                                       resample=Image.Resampling.BICUBIC)
    if not side:
        return face
    img = Image.new("RGB", (1600, 520), (14, 22, 14))
    title = face.crop((120, 130, 1300, 405))
    title = title.resize((1164, round(title.height * 1164 / title.width)), Image.LANCZOS)
    img.paste(title, (60, (520 - title.height) // 2))
    return img


# ---- shelf board games: official box art, cropped into one 512 px atlas per box (lid + side band)
TSURO_SRC = HERE / "assets" / "tsuro" / "box_front.jpg"
TSURO_URL = "https://calliopegames.com/wp-content/uploads/2016/09/Tsuro-cover.jpg"
# NAME: (cache file under assets/, source image URL)
EXIT_SOURCES = {
    "ExitCabin": ("exit/cabin.jpg",
                  "https://thamesandkosmos.com/cdn/shop/products/Web_0002_692681_exitac_3dbox.jpg?v=1679950213"),
    "ExitPharaoh": ("exit/pharaoh.jpg",
                    "https://store.thamesandkosmos.com/cdn/shop/products/Web__0000_Exit-pt-3d-box.jpg?v=1679951039"),
}
# EXIT: The Game - Advent Calendar (Missing Hollywood Star): official 1000 px box shot.
EXIT_ADVENT_URL = ("https://thamesandkosmos.com/cdn/shop/files/HollywoodAdvent_A_Artboard1.jpg"
                   "?v=1727123167&width=1000")
EXIT_ADVENT_SRC = HERE / "assets" / "exit" / "advent.jpg"
# Front face of the landscape Advent Calendar box shot: UL, LL, LR, UR.
EXIT_ADVENT_QUAD = (22, 150, 18, 802, 903, 846, 900, 156)
EXIT_ADVENT_UV = {"lid": (0.0, 0.0, 1.0, 376 / 512), "side": (0.0, 384 / 512, 1.0, 1.0)}
# Front face of the 1000 px 3D box shot: UL, LL, LR, UR.
EXIT_QUAD = (146, 45, 157, 952, 794, 997, 806, 55)


def fetch(url, path):
    if not path.exists():
        import urllib.request

        path.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        path.write_bytes(urllib.request.urlopen(req, timeout=120).read())
    return path


def _bright_crop(img, box, threshold=80, pad=6):
    """Tight crop around bright lettering inside box (left, top, right, bottom) of img."""
    import numpy as np

    a = np.asarray(img.crop(box)).astype(int)
    mask = a.min(axis=2) > threshold
    ys, xs = mask.nonzero()
    if len(xs) == 0:
        return img.crop(box)
    x0, y0, x1, y1 = box
    return img.crop((max(x0, x0 + xs.min() - pad), max(y0, y0 + ys.min() - pad),
                     min(x1, x0 + xs.max() + 1 + pad), min(y1, y0 + ys.max() + 1 + pad)))


def _fit(img, max_w, max_h):
    s = min(max_w / img.width, max_h / img.height)
    return img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)


def tsuro_atlas():
    cover = Image.open(fetch(TSURO_URL, TSURO_SRC)).convert("RGB")
    tex = Image.new("RGB", (512, 512), (64, 18, 18))
    tex.paste(cover.resize((384, 384), Image.LANCZOS), (0, 0))
    # Side band: the script title and subtitle on the cover's dark red margin.
    bg = cover.getpixel((6, 6))
    band = Image.new("RGB", (512, 112), bg)
    title = _fit(cover.crop((50, 148, 338, 318)), 190, 86)
    sub = _fit(cover.crop((105, 635, 500, 706)), 230, 30)
    band.paste(title, (36, (112 - title.height) // 2))
    band.paste(sub, (270, 66))
    tex.paste(band, (0, 400))
    return tex


def _exit_lid(name):
    rel, url = EXIT_SOURCES[name]
    im = Image.open(fetch(url, HERE / "assets" / rel)).convert("RGB")
    return im.transform((720, 1000), Image.Transform.QUAD, EXIT_QUAD, resample=Image.Resampling.BICUBIC)


def exit_atlas(name):
    lid = _exit_lid(name)
    import numpy as np

    a = np.asarray(lid).astype(int)
    bg = tuple(int(v) for v in np.median(a[120:760, 690:715].reshape(-1, 3), axis=0))
    tex = Image.new("RGB", (512, 512), bg)
    tex.paste(lid.resize((256, 354), Image.LANCZOS), (0, 0))
    band = Image.new("RGB", (512, 142), bg)
    logo = _fit(lid.crop((30, 42, 372, 236)), 200, 104)
    title = _fit(_bright_crop(lid, (28, 238, 660, 332), threshold=90, pad=4), 280, 46)
    band.paste(logo, (14, (142 - logo.height) // 2))
    band.paste(title, (226, (142 - title.height) // 2))
    tex.paste(band, (0, 370))
    return tex


def exit_advent_atlas():
    """Landscape Advent Calendar box: lid art 512 x 376 and a dark side band with the title."""
    im = Image.open(fetch(EXIT_ADVENT_URL, EXIT_ADVENT_SRC)).convert("RGB")
    lid = im.transform((1024, 752), Image.Transform.QUAD, EXIT_ADVENT_QUAD,
                       resample=Image.Resampling.BICUBIC)
    import numpy as np

    a = np.asarray(lid).astype(int)
    bg = tuple(int(v) for v in np.median(a[700:740, 40:80].reshape(-1, 3), axis=0))
    tex = Image.new("RGB", (512, 512), bg)
    tex.paste(lid.resize((512, 376), Image.LANCZOS), (0, 0))
    band = Image.new("RGB", (512, 128), bg)
    logo = _fit(lid.crop((12, 6, 308, 154)), 220, 72)
    title = _fit(_bright_crop(lid, (140, 575, 940, 690), threshold=170, pad=4), 250, 60)
    band.paste(logo, (16, (128 - logo.height) // 2))
    band.paste(title, (250, (128 - title.height) // 2))
    tex.paste(band, (0, 384))
    return tex


def globe_map(size=(512, 256)):
    """Stylized warm cream-ivory and muted sage/tan equirectangular map for the desktop globe bookend."""
    w, h = size
    img = Image.new("RGB", size, (236, 229, 213))  # warm cream-ivory ocean
    d = ImageDraw.Draw(img)
    # Subtle latitude/longitude graticule lines
    grid = (206, 198, 180)
    for gx in range(0, w, w // 12):
        d.line([(gx, 0), (gx, h)], fill=grid, width=1)
    for gy in range(h // 6, h, h // 6):
        d.line([(0, gy), (w, gy)], fill=grid, width=1)
    d.line([(0, h // 2), (w, h // 2)], fill=(184, 173, 148), width=2)  # equator
    # Stylized vintage continents in muted sage & warm tan tones (equirectangular UV)
    sage = (144, 158, 126)
    olive = (128, 145, 114)
    tan = (186, 160, 124)
    sand = (172, 148, 115)
    # North America
    d.polygon([(52, 48), (118, 42), (144, 62), (138, 92), (112, 112), (96, 124), (82, 114), (66, 86)], fill=sage)
    # Greenland
    d.polygon([(148, 22), (178, 18), (186, 40), (162, 48)], fill=tan)
    # South America
    d.polygon([(114, 130), (144, 134), (166, 158), (154, 196), (134, 224), (122, 218), (116, 174)], fill=tan)
    # Europe
    d.polygon([(226, 44), (274, 38), (294, 58), (278, 80), (240, 82), (222, 68)], fill=olive)
    # Africa
    d.polygon([(228, 90), (278, 88), (308, 116), (296, 162), (274, 198), (254, 196), (242, 150), (222, 122)], fill=tan)
    # Asia
    d.polygon([(288, 36), (398, 40), (432, 68), (414, 108), (378, 126), (344, 124), (312, 104), (288, 82)], fill=sage)
    # India & SE Asia accents
    d.polygon([(340, 104), (364, 106), (354, 138), (342, 130)], fill=sand)
    d.polygon([(388, 118), (414, 124), (406, 142), (384, 134)], fill=olive)
    # Australia
    d.polygon([(392, 164), (442, 162), (452, 192), (428, 206), (394, 194)], fill=tan)
    # Antarctica band
    d.rectangle([0, h - 18, w, h], fill=(224, 218, 204))
    return img


def main():
    save(betrayal(), "betrayal_lid.png")
    save(betrayal(True), "betrayal_side.png")
    # 256 px atlases: the UV rects in props.py are normalised, and the boxes sit mid-distance on the shelf.
    save(tsuro_atlas().resize((256, 256), Image.LANCZOS), "TsuroBox.png")
    for name in EXIT_SOURCES:
        save(exit_atlas(name).resize((256, 256), Image.LANCZOS), f"{name}Box.png")
    save(exit_advent_atlas().resize((256, 256), Image.LANCZOS), "ExitAdventBox.png")
    # frames: mat sizes in metres (outer frame minus 2 x 0.025 profile); see build_office.FRAMES
    from layout import FRAMES
    for f in FRAMES:
        save(matted(SHOW / f["art"], f["w"] - 0.05, f["h"] - 0.05, f["margin"]), f"frame_{f['id']}.png")
    save(pin_card("Luke Sophinos", "CEO & Founder", "luke.jpg"), "pin_luke.png")
    save(pin_card("Anthony Bull", "VP of Engineering", "anthony.jpg"), "pin_anthony.png")
    save(pin_card("Cathy Pucher", "Executive Director", "cathy.jpg"), "pin_cathy.png")
    save(engagement_card("Delivery\nAssessment", "1\u20132 weeks"), "eng_assessment.png")
    save(engagement_card("Fixed-Scope\nProject"), "eng_fixed.png")
    save(engagement_card("Embedded\nDelivery\nPartner"), "eng_embedded.png")
    save(tab_label(), "eng_tab.png")
    save(binder_cover_portico(), "binder_cover_portico.png")
    save(binder_cover_agi(), "binder_cover_agi.png")
    save(binder_spine("Portico", "01"), "binder_spine_portico.png")
    save(binder_spine("American Growth Insurance", "02"), "binder_spine_agi.png")
    save(page_edges(), "page_edges.png")
    save(calendar_page(), "calendar.png")
    save(clock_face(), "clock_face.png")
    save(globe_map(), "globe_map.png")
    save(strap_label(), "strap.png")
    save(badge_front(), "badge_front.png")
    save(screen(False), "screen_day.png")
    save(screen(True), "screen_night.png")
    # Runtime print art used by the live 3D cards (Clients zone) reads from static/office-next/.
    import shutil

    runtime = REPO / "static" / "office-next"
    (runtime / "clients").mkdir(parents=True, exist_ok=True)
    for src, dst in (
        ("binder_cover_agi.png", "binder-cover-agi.png"),
        ("binder_cover_portico.png", "binder-cover-portico.png"),
    ):
        shutil.copyfile(OUT / src, runtime / dst)
    binder_spine_agi_runtime().save(runtime / "clients" / "spine-agi.png")
    binder_spine_portico_runtime().save(runtime / "clients" / "spine-portico.png")


if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(HERE))
    main()
