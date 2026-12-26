# Makes the picture of the moon from NASA's maps, with the Python that comes with Blender:
#
#   ".../Blender 5.3/5.3/python/bin/python.exe" -I design/office/next/sky_pictures.py
#
# It needs these files in design/office/next/assets/ (ignored by git):
#   nasa-svs-4720/lroc_color_4k.tif          https://svs.gsfc.nasa.gov/4720  CGI Moon Kit, lroc_color_16bit_srgb_4k.tif
#   nasa-svs-4720/ldem_16.tif                the same page
# and writes static/models/world/sky/.

from pathlib import Path

import numpy as np
import OpenImageIO as oiio

HERE = Path(__file__).resolve().parent
ASSETS = HERE / "assets"
OUT = HERE.parents[2] / "static" / "models" / "world" / "sky"


def read(name):
    return oiio.ImageBuf(str(ASSETS / name)).get_pixels(oiio.FLOAT)


def write(name, picture, quality):
    h, w, _ = picture.shape
    spec = oiio.ImageSpec(w, h, 3, oiio.UINT8)
    spec.attribute("compression", f"webp:{quality}")
    buf = oiio.ImageBuf(spec)
    data = np.clip(picture * 255 + 0.5, 0, 255).astype(np.uint8)
    buf.set_pixels(oiio.ROI(), data.copy(order="C"))
    OUT.mkdir(parents=True, exist_ok=True)
    if not buf.write(str(OUT / name)):
        raise SystemExit(buf.geterror())
    print(name, w, h, (OUT / name).stat().st_size, "bytes")


def sample(picture, x, y):
    """Bilinear, wrapped around in x."""
    h, w = picture.shape[:2]
    x0, y0 = np.floor(x).astype(int), np.clip(np.floor(y).astype(int), 0, h - 2)
    fx, fy = (x - x0)[..., None], np.clip(y - y0, 0, 1)[..., None]
    a, b = picture[y0, x0 % w], picture[y0, (x0 + 1) % w]
    c, d = picture[y0 + 1, x0 % w], picture[y0 + 1, (x0 + 1) % w]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def soft(picture, sigma):
    """A Gaussian blur."""
    reach = 3 * sigma
    k = np.exp(-0.5 * (np.arange(-reach, reach + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(0, 0)] * 3
        pad[axis] = (reach, reach)
        wide = np.pad(picture, pad, mode="edge")
        n = picture.shape[axis]
        picture = sum(w * wide.take(range(i, i + n), axis) for i, w in enumerate(k))
    return picture


MOON = 768
#: Where the sun stands, seen from the middle of the moon: x right, y up, z to the viewer.
SUN = np.array([-0.56, 0.3, 0.78])
#: Real heights hardly show at this size.
RELIEF = 1.3


def moon():
    color = read("nasa-svs-4720/lroc_color_4k.tif")[..., :3]
    # Heights in km, averaged to the detail that the picture can hold.
    height = read("nasa-svs-4720/ldem_16.tif")[..., 0].reshape(1440, 2, 2880, 2).mean((1, 3)) * RELIEF
    height = soft(height[..., None], 1)[..., 0]
    rows, cols = height.shape
    step = 1737.4 * np.pi / rows
    lat = (0.5 - (np.arange(rows) + 0.5) / rows) * np.pi
    east = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * step * np.maximum(np.cos(lat), 0.05)[:, None])
    north = -np.gradient(height, step, axis=0)
    slope = np.stack([east, north], -1)

    # Four looks per pixel in each direction, so that no single peak at the edge of the shadow shows as a dot.
    light = sum(moon_seen(color, slope, i, j) for i in range(4) for j in range(4)) / 16
    write("moon.webp", np.sqrt(np.clip(light / np.percentile(light, 99.9) * 0.985, 0, 1)), 86)


def moon_seen(color, slope, i, j):
    # Half a pixel of moon beyond the rim keeps the edge that the page cuts clean.
    c = np.arange(MOON) / MOON * 2 - 1
    x, y = np.meshgrid((c + (i + 0.5) / 2 / MOON) * 1.004, -(c + (j + 0.5) / 2 / MOON) * 1.004)
    r = np.sqrt(x * x + y * y)
    inside = np.minimum(1, 0.998 / np.maximum(r, 1e-6))
    x, y = x * inside, y * inside
    z = np.sqrt(np.maximum(1 - x * x - y * y, 0))
    lon, la = np.arctan2(x, z), np.arcsin(np.clip(y, -1, 1))
    at = lambda p: sample(p, (lon / (2 * np.pi) + 0.5) * p.shape[1] - 0.5, (0.5 - la / np.pi) * p.shape[0] - 0.5)
    albedo, tilt = at(color) ** 2.2, at(slope)
    e = np.stack([np.cos(lon), np.zeros_like(lon), -np.sin(lon)], -1)
    n = np.stack([-np.sin(la) * np.sin(lon), np.cos(la), -np.sin(la) * np.cos(lon)], -1)
    normal = np.stack([x, y, z], -1) - e * tilt[..., :1] - n * tilt[..., 1:]
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    sun = SUN / np.linalg.norm(SUN)
    lit = normal @ sun
    lit = (np.sqrt(lit * lit + 0.05**2) + lit) / 2
    # The moon's dust sends light back the way it came, so its disc is far flatter than that of a ball.
    seen = np.maximum(normal[..., 2], 0.02)
    shade = lit / (lit + seen) * 1.35 + lit * 0.35
    light = albedo * (shade * (0.72 + 0.28 * z))[..., None]
    light += 0.004 * albedo / albedo.max()
    # The page cuts the disc out, so what lies beyond the rim costs only bytes.
    return light * np.clip((1.03 - r) / 0.02, 0, 1)[..., None]


if __name__ == "__main__":
    moon()
