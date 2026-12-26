"""Draw the one picture that every small thing on the balcony shares, 4 x 4 cells of 128 px. All of it is our own work.

  python design/office/next/parts/balcony_textures.py

It writes design/office/next/textures/balcony/small.png. balcony_kit.CELLS names the cells in the same order.
"""

import pathlib

import numpy as np
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parents[1] / "textures" / "balcony" / "small.png"
N = 128
rng = np.random.default_rng(11)
V, U = np.mgrid[0:N, 0:N] / (N - 1)
V = 1 - V  # v runs up, as in Blender


def noise(cells_u, cells_v, octaves=3):
    out, total = np.zeros((N, N)), 0.0
    for o in range(octaves):
        cu, cv = cells_u * 2**o, cells_v * 2**o
        grid = rng.random((cv + 1, cu + 1))
        x, y = U * cu, V * cv
        ix, iy = np.minimum(x.astype(int), cu - 1), np.minimum(y.astype(int), cv - 1)
        tx, ty = x - ix, y - iy
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        a = grid[iy, ix] * (1 - tx) + grid[iy, ix + 1] * tx
        b = grid[iy + 1, ix] * (1 - tx) + grid[iy + 1, ix + 1] * tx
        out += (a * (1 - ty) + b * ty) * 0.5**o
        total += 0.5**o
    return out / total


def mix(a, b, t):
    a, b = np.asarray(a, float), np.asarray(b, float)
    if a.ndim == 1:
        a = np.broadcast_to(a, (N, N, 3))
    if b.ndim == 1:
        b = np.broadcast_to(b, (N, N, 3))
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def line(d, width):
    """1 on a line, falling to 0 at `width`."""
    return np.clip(1 - np.abs(d) / width, 0, 1)


def leaf(dark, light, rib, veins=7, slope=0.9):
    side = np.abs(U - 0.5)
    c = mix(dark, light, noise(3, 5) * 0.7 + V * 0.35)
    c = mix(c, rib, line((V * veins - side * slope * veins) % 1 - 0.5, 0.10) * 0.45)
    c = mix(c, rib, line(U - 0.5, 0.045) * 0.9)
    return mix(c, np.asarray(dark) * 0.7, np.clip(side * 2 - 0.82, 0, 1) * 2.4)


def leaf_dark():
    return leaf((34, 62, 34), (74, 108, 56), (128, 150, 92))


def leaf_light():
    """The skin of an agave: blue and matt, paler along its middle, with a tan edge and a dark tip."""
    side = np.abs(U - 0.5) * 2
    c = mix((86, 118, 104), (136, 160, 140), noise(3, 7) * 0.6 + (1 - side) * 0.35)
    c = mix(c, (170, 186, 164), np.clip(np.sin(V * 40 + side * 5) - 0.86, 0, 1) * 2.0 * noise(2, 3))
    c = mix(c, (176, 150, 104), np.clip(side - 0.88, 0, 1) * 7)
    return mix(c, (74, 48, 34), np.clip(V - 0.91, 0, 1) * 13)


def blade():
    c = mix((62, 84, 40), (142, 158, 84), V)
    c = mix(c, (188, 168, 104), np.clip(V - 0.72, 0, 1) * 2.2)
    return mix(c, (52, 70, 34), noise(24, 2, 1) * 0.35)


def flower():
    c = mix((96, 74, 140), (164, 138, 206), noise(9, 9))
    return mix(c, (70, 92, 56), np.clip(0.18 - V, 0, 1) * 8)


def terracotta():
    c = mix((158, 84, 54), (190, 112, 76), noise(4, 5, 4))
    c = mix(c, (206, 176, 152), np.clip(noise(5, 4, 4) - 0.6, 0, 1) * 2.6)
    return mix(c, (120, 60, 40), line((V * 26 + noise(3, 2) * 0.6) % 1 - 0.5, 0.2) * 0.14)


def glaze():
    c = mix((44, 92, 92), (86, 142, 136), noise(5, 6, 4) * 0.8 + V * 0.25)
    speck = noise(48, 48, 1)
    c = mix(c, (196, 204, 184), np.clip(speck - 0.90, 0, 1) * 7)
    return mix(c, (164, 128, 90), np.clip(0.10 - V, 0, 1) * 14)


def cream():
    c = mix((224, 216, 198), (240, 234, 220), noise(5, 5, 4))
    return mix(c, (190, 176, 150), np.clip(noise(40, 40, 1) - 0.92, 0, 1) * 8)


def cushion():
    weave = 0.5 + 0.5 * np.sin(U * np.pi * 2 * 42) * np.sin(V * np.pi * 2 * 42)
    return mix((158, 82, 48), (190, 108, 68), noise(6, 6) * 0.6 + weave * 0.35)


def blanket():
    rib = 0.5 + 0.5 * np.sin((U * 26 + 0.25 * np.sin(V * np.pi * 2 * 40)) * np.pi * 2)
    c = mix((206, 192, 166), (232, 222, 200), rib * 0.8 + noise(8, 8) * 0.3)
    for at, wide, tone in ((0.10, 0.022, (150, 72, 46)), (0.16, 0.008, (52, 96, 96)), (0.21, 0.014, (188, 132, 62)),
                           (0.79, 0.014, (188, 132, 62)), (0.84, 0.008, (52, 96, 96)), (0.90, 0.022, (150, 72, 46))):
        c = mix(c, tone, (np.abs(V - at) < wide).astype(float) * (0.7 + 0.3 * rib))
    return c


def paint():
    c = mix((52, 104, 102), (74, 128, 122), noise(5, 5, 4))
    return mix(c, (120, 84, 58), np.clip(noise(30, 30, 2) - 0.86, 0, 1) * 9)


def soil():
    c = mix((34, 24, 17), (84, 62, 44), noise(16, 16, 3) ** 1.5)
    return mix(c, (168, 160, 146), np.clip(noise(30, 30, 1) - 0.93, 0, 1) * 12)


def bark():
    c = mix((70, 56, 44), (132, 112, 90), noise(14, 3, 3))
    return mix(c, (46, 36, 28), np.clip(noise(20, 4, 2) - 0.6, 0, 1) * 2)


def door():
    plank = (U * 5) % 1
    c = mix((126, 38, 32), (158, 54, 42), noise(26, 3, 2))
    c = mix(c, (62, 18, 18), line(plank - 0.02, 0.07) + line(plank - 0.98, 0.07))
    return mix(c, (222, 198, 142), (np.hypot(U - 0.84, V - 0.46) < 0.045).astype(float))


def shell():
    x, y = U - 0.5, V - 0.5
    r, a = np.hypot(x, y) + 1e-4, np.arctan2(y, x)
    turn = (np.log(r + 0.02) * 2.1 - a / (2 * np.pi)) % 1
    c = mix((198, 158, 106), (126, 82, 48), np.clip(line(turn - 0.5, 0.32) * 1.2, 0, 1))
    return mix(c, (232, 206, 160), noise(10, 10) * 0.35)


def brass():
    return mix((170, 128, 62), (208, 168, 98), noise(3, 24, 2))


def book():
    c = mix((28, 46, 74), (40, 62, 94), noise(6, 6))
    sun = np.hypot(U - 0.5, V - 0.60)
    # A border as wide as a pixel: hard steps show as stairs from close by.
    soft = lambda inside: np.clip(inside * N * 0.8 + 0.5, 0, 1)  # noqa: E731
    c = mix(c, (232, 170, 92), soft(0.17 - sun))
    for i, tone in enumerate(((92, 120, 138), (62, 92, 116), (222, 206, 176))):
        ridge = 0.44 - i * 0.12 + 0.05 * np.sin(U * (5 + i * 3) + i * 2)
        c = mix(c, tone, soft(ridge - V))
    return c


CELLS = (leaf_dark, leaf_light, blade, flower, terracotta, glaze, cream, cushion,
         blanket, paint, soil, bark, door, shell, brass, book)

if __name__ == "__main__":
    sheet = np.zeros((N * 4, N * 4, 3))
    for i, make in enumerate(CELLS):
        row, col = divmod(i, 4)
        sheet[row * N:(row + 1) * N, col * N:(col + 1) * N] = make()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(OUT)
    print("wrote", OUT)
