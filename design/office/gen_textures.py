"""Generate crisp 2D artwork PNGs used by design/office/build_studio.py."""
import math
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "generated-tex")
os.makedirs(OUT, exist_ok=True)


def make_monitor(name, night=False):
    im = Image.new("RGB", (640, 360), (20, 26, 32) if night else (238, 243, 239))
    d = ImageDraw.Draw(im)
    # 4-stat bar
    bar = (30, 38, 46) if night else (255, 255, 255)
    acc = (37, 194, 160) if night else (46, 133, 85)
    d.rounded_rectangle([92, 18, 614, 80], radius=10, fill=bar)
    for i, val in enumerate(["18+", "$100M+", "$30M", "2"]):
        x = 122 + i * 126
        d.text((x, 32), val, fill=acc)
        d.rectangle([x, 54, x + 56, 62], fill=(120, 134, 146) if night else (160, 168, 174))
    # Left app dock
    for i in range(6):
        y = 22 + i * 52
        d.rounded_rectangle([24, y, 66, y + 36], radius=7, fill=bar)
        d.rounded_rectangle([35, y + 8, 55, y + 28], radius=4, fill=acc if i == 0 else ((56, 70, 82) if night else (70, 82, 92)))
    # About window
    d.rounded_rectangle([96, 102, 344, 332], radius=10, fill=bar)
    d.rounded_rectangle([96, 102, 344, 128], radius=10, fill=acc)
    for i in range(6):
        d.rectangle([114, 148 + i * 26, 310 - (i % 2) * 44, 158 + i * 26], fill=(90, 104, 118) if night else (180, 186, 192))
    # Calendar window
    d.rounded_rectangle([364, 118, 614, 334], radius=10, fill=bar)
    d.rectangle([364, 118, 614, 142], fill=(42, 52, 62) if night else (244, 246, 245))
    for r in range(4):
        for c in range(5):
            bx = 384 + c * 38
            by = 166 + r * 36
            fill = acc if (r == 1 and c == 3) else ((52, 64, 76) if night else (228, 232, 230))
            d.rounded_rectangle([bx, by, bx + 26, by + 24], radius=5, fill=fill)
    im.save(os.path.join(OUT, name))


def make_calendar():
    im = Image.new("RGB", (512, 512), (252, 251, 248))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 512, 108], fill=(46, 133, 85))
    for r in range(5):
        for c in range(7):
            x = 42 + c * 64
            y = 152 + r * 66
            if r == 2 and c == 3:
                d.ellipse([x - 16, y - 16, x + 28, y + 28], fill=(46, 133, 85))
            else:
                d.rounded_rectangle([x - 6, y - 4, x + 22, y + 16], radius=4, fill=(215, 218, 220))
    im.save(os.path.join(OUT, "calendar.png"))


def make_folder():
    im = Image.new("RGB", (512, 640), (250, 248, 243))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 56, 640], fill=(46, 133, 85))
    d.rectangle([90, 96, 210, 108], fill=(46, 133, 85))
    d.rectangle([90, 150, 390, 184], fill=(28, 30, 34))
    for i in range(4):
        d.rectangle([90, 240 + i * 32, 420 - i * 28, 250 + i * 32], fill=(195, 194, 190))
    im.save(os.path.join(OUT, "folder-portico.png"))


def make_card(idx):
    im = Image.new("RGB", (360, 480), (255, 255, 255))
    d = ImageDraw.Draw(im)
    acc = (46, 133, 85) if idx == 0 else (205, 210, 215)
    d.rectangle([0, 0, 360, 18], fill=acc)
    d.rectangle([28, 60, 260, 86], fill=(26, 28, 32))
    d.rectangle([28, 104, 180, 118], fill=(46, 133, 85))
    for i in range(4):
        d.rectangle([28, 168 + i * 42, 320 - (i % 2) * 40, 178 + i * 42], fill=(200, 204, 208))
    d.rounded_rectangle([28, 396, 332, 446], radius=10, fill=(46, 133, 85) if idx == 0 else (238, 240, 242))
    im.save(os.path.join(OUT, f"card-{idx}.png"))


def make_lanyard():
    im = Image.new("RGB", (256, 384), (248, 251, 249))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([94, 16, 162, 28], radius=6, fill=(205, 210, 214))
    d.ellipse([86, 52, 170, 136], fill=(46, 133, 85))
    d.ellipse([92, 58, 164, 130], fill=(210, 216, 220))
    d.rectangle([58, 154, 198, 172], fill=(26, 28, 32))
    d.rectangle([76, 182, 180, 192], fill=(130, 136, 142))
    d.rounded_rectangle([24, 212, 232, 240], radius=8, fill=(235, 240, 237))
    d.rounded_rectangle([24, 248, 232, 276], radius=8, fill=(235, 240, 237))
    d.rounded_rectangle([24, 290, 232, 326], radius=8, fill=(46, 133, 85))
    d.rounded_rectangle([24, 334, 232, 364], radius=8, outline=(46, 133, 85), width=3)
    im.save(os.path.join(OUT, "lanyard.png"))


def make_betrayal():
    im = Image.new("RGB", (512, 512), (20, 34, 26))
    d = ImageDraw.Draw(im)
    d.rectangle([20, 20, 492, 492], outline=(204, 184, 132), width=6)
    d.ellipse([160, 168, 352, 360], fill=(56, 78, 62))
    # Victorian haunted manor silhouette
    d.polygon([(156, 262), (256, 188), (356, 262)], fill=(12, 18, 15))
    d.rectangle([176, 262, 336, 398], fill=(12, 18, 15))
    d.rectangle([296, 198, 334, 280], fill=(12, 18, 15))
    d.polygon([(290, 200), (315, 152), (340, 200)], fill=(12, 18, 15))
    # Glowing amber windows
    d.rectangle([204, 290, 228, 326], fill=(244, 185, 88))
    d.rectangle([248, 282, 270, 318], fill=(244, 185, 88))
    d.rectangle([308, 224, 322, 248], fill=(244, 185, 88))
    d.rectangle([110, 68, 402, 98], fill=(228, 208, 160))
    d.rectangle([156, 112, 356, 126], fill=(182, 202, 168))
    im.save(os.path.join(OUT, "betrayal-box.png"))


def make_soccer():
    w, h = 1024, 512
    im = Image.new("RGB", (w, h), (244, 245, 246))
    d = ImageDraw.Draw(im)
    pts = [
        (128, 108), (384, 108), (640, 108), (896, 108),
        (0, 256), (256, 256), (512, 256), (768, 256), (1024, 256),
        (128, 404), (384, 404), (640, 404), (896, 404),
    ]
    for cx, cy in pts:
        poly = []
        for i in range(5):
            a = (i / 5.0) * math.pi * 2 - math.pi / 2
            poly.append((cx + math.cos(a) * 52, cy + math.sin(a) * 52))
        d.polygon(poly, fill=(28, 31, 36), outline=(145, 152, 160))
        for i in range(5):
            a = (i / 5.0) * math.pi * 2 - math.pi / 2
            d.line(
                [(cx + math.cos(a) * 52, cy + math.sin(a) * 52), (cx + math.cos(a) * 98, cy + math.sin(a) * 98)],
                fill=(165, 172, 180),
                width=3,
            )
    d.rectangle([0, 0, w, 28], fill=(28, 31, 36))
    d.rectangle([0, h - 28, w, h], fill=(28, 31, 36))
    im.save(os.path.join(OUT, "soccer.png"))


make_monitor("monitor-day.png", night=False)
make_monitor("monitor-night.png", night=True)
make_calendar()
make_folder()
for idx in range(3):
    make_card(idx)
make_lanyard()
make_betrayal()
make_soccer()
print("Generated textures in", OUT)
