"""Draw the travertine of our house: colour, normals and roughness, 1024 px, tiling. All of it is our own work.

  python design/office/next/parts/balcony_stone.py

It writes textures/balcony/textures/travertine/travertine_{diff,nor_gl,rough}_1k.jpg under design/office/next, where
build_office.tiled() looks for a picture when its folder is textures/balcony. The layers of the stone lie level.
"""

import pathlib

import numpy as np
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parents[1] / "textures" / "balcony" / "textures" / "travertine"
N = 1024
rng = np.random.default_rng(29)
Y, X = np.mgrid[0:N, 0:N] / N


def noise(cu, cv, octaves=4, gain=0.5):
    """Smooth noise that tiles, with `cu` by `cv` cells across the picture."""
    out, total = np.zeros((N, N)), 0.0
    for o in range(octaves):
        u, v = cu * 2**o, cv * 2**o
        if max(u, v) > N // 2:
            break
        grid = rng.random((v, u))
        x, y = X * u, Y * v
        ix, iy = x.astype(int), y.astype(int)
        tx, ty = x - ix, y - iy
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        g = lambda a, b: grid[a % v, b % u]  # noqa: E731
        out += ((g(iy, ix) * (1 - tx) + g(iy, ix + 1) * tx) * (1 - ty) + (g(iy + 1, ix) * (1 - tx) + g(iy + 1, ix + 1) * tx) * ty) * gain**o
        total += gain**o
    return out / total


def layered(rows, power):
    """A stack of layers whose thickness and tone change: a curve over the height, bent by slow noise."""
    curve = rng.random(rows)
    bend = (noise(2, 3, 3) - 0.5) * 0.09 + (noise(7, 5, 3) - 0.5) * 0.018
    v = ((Y + bend) % 1) * rows
    i = v.astype(int)
    t = v - i
    t = t * t * (3 - 2 * t)
    return (curve[i % rows] * (1 - t) + curve[(i + 1) % rows] * t) ** power


def mix(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def main():
    broad, fine, hair = layered(13, 1.0), layered(46, 1.1), layered(170, 1.0)
    cloud = noise(3, 4, 5)
    stone = np.broadcast_to(np.array([203.0, 176, 140]), (N, N, 3))
    stone = mix(stone, np.array([226.0, 206, 176]), broad * 0.9)
    stone = mix(stone, np.array([176.0, 138, 100]), (fine - 0.55) * 1.0)
    stone = mix(stone, np.array([236.0, 220, 194]), (hair - 0.62) * 1.1)
    stone = mix(stone, np.array([190.0, 154, 118]), (cloud - 0.58) * 1.3)
    stone = stone * (0.93 + 0.14 * noise(26, 64, 3, 0.65))[..., None]
    # Holes: long and flat, in some layers only. Most are filled, a few are open and dark.
    flat = noise(22, 110, 3, 0.6)
    small = noise(70, 210, 2, 0.6)
    where = np.clip((layered(9, 1.0) - 0.38) * 2.2, 0, 1)
    filled = np.clip((flat - 0.60) * 14, 0, 1) * where
    open_ = np.clip((flat * 0.6 + small * 0.4 - 0.655) * 26, 0, 1) * where
    pin = np.clip((small - 0.80) * 18, 0, 1)
    stone = mix(stone, np.array([212.0, 190, 158]), filled * 0.6)
    stone = mix(stone, np.array([104.0, 76, 52]), np.maximum(open_ * 0.85, pin * 0.55))
    grain = rng.random((N, N, 1)) * 9 - 4.5
    height = 1 - np.maximum(open_, pin * 0.6) - filled * 0.12 + fine * 0.10 + hair * 0.06
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 1.6
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 1.6
    normal = np.stack([-dx, dy, np.ones((N, N))], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    rough = 150 + 42 * np.maximum(open_, pin) + 24 * (cloud - 0.5) - 18 * filled
    OUT.mkdir(parents=True, exist_ok=True)
    for name, data in (("diff", stone + grain), ("nor_gl", normal * 127.5 + 127.5), ("rough", np.repeat(rough[..., None], 3, -1))):
        Image.fromarray(np.clip(data, 0, 255).astype(np.uint8)).save(OUT / f"travertine_{name}_1k.jpg", quality=92)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
