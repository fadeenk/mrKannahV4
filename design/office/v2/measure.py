"""Back-project concept pixels onto known planes with the solved overview camera.

Usage: python measure.py   (prints the measurements used to size furniture in build_office.py)
Planes: ('x', v) is the plane X=v, ('y', v) is Y=v, ('z', v) is Z=v.
"""

import json
import pathlib

import numpy as np

CAM = json.loads(pathlib.Path(__file__).with_name("camera_overview.json").read_text(encoding="utf-8"))
R = np.array(CAM["rotation_matrix"])
C = np.array(CAM["location"])
F = CAM["focal_px"]
W_IMG, H_IMG = CAM["image"]


def ray(u, v):
    d_cam = np.array([(u - W_IMG / 2) / F, -(v - H_IMG / 2) / F, -1.0])
    d = R @ d_cam
    return d / np.linalg.norm(d)


def hit(u, v, axis, value):
    d = ray(u, v)
    i = "xyz".index(axis)
    s = (value - C[i]) / d[i]
    return C + s * d


def vertical_height(u_base, v_base, v_top, base_z=0.0):
    """Height of a vertical edge whose bottom pixel lies on the plane z=base_z."""
    p = hit(u_base, v_base, "z", base_z)
    d = ray(u_base, v_top)
    # point on the vertical line through p closest to the top ray
    w = C - p
    a, b = np.array([0, 0, 1.0]), d
    A = np.array([[a @ a, -a @ b], [a @ b, -b @ b]])
    s, _ = np.linalg.solve(A, [a @ w, b @ w]) * -1 if False else np.linalg.solve(A, [-(a @ -w), -(b @ -w)])
    return p, s


def show(name, p):
    print(f"{name:34s} X={p[0]:+.3f} Y={p[1]:+.3f} Z={p[2]:+.3f}")


if __name__ == "__main__":
    dims = CAM["dims"]
    print("dims", {k: round(v, 3) for k, v in dims.items()})
    # desk wall plane X=0
    for name, (u, v) in {
        "patent1 TL": (623, 138), "patent1 BR": (688, 240),
        "patent2 TL": (696, 150), "patent2 BR": (760, 252),
        "small1 TL": (623, 245), "small1 BR": (664, 305),
        "small2 TL": (669, 252), "small2 BR": (726, 306),
        "small3 TL": (732, 262), "small3 BR": (770, 313),
        "clock centre": (838, 209), "clock right": (868, 213),
        "calendar TL": (888, 185), "calendar BR": (950, 263),
        "lanyard clip": (945, 290), "badge BR": (958, 370),
        "pinboard TL": (624, 327), "pinboard BR": (707, 365),
        "monitor TL": (712, 320), "monitor BR": (824, 400),
        "LED bar top": (586, 296),
    }.items():
        show(name, hit(u, v, "x", 0.0))
    # window wall plane Y=0
    for name, (u, v) in {
        "window TL": (404, 186), "window BL": (404, 466),
        "window TR": (478, 168), "window BR": (478, 448),
    }.items():
        show(name, hit(u, v, "y", 0.0))
    # floor z=0
    for name, (u, v) in {
        "desk front-left floor": (538, 548), "desk front-right floor": (888, 607),
        "credenza front-left floor": (393, 590), "ball floor": (628, 600),
    }.items():
        show(name, hit(u, v, "z", 0.0))
    for name, (ub, vb, vt) in {
        "desk height @front-right": (888, 607, 498),
        "desk height @front-left": (538, 548, 432),
        "credenza height": (393, 590, 503),
    }.items():
        p, s = vertical_height(ub, vb, vt)
        print(f"{name:34s} base X={p[0]:+.3f} Y={p[1]:+.3f}  height={s:.3f}")
