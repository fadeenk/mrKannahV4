"""Solve the overview camera and room proportions from corner points read off the daylight concept.

This is the camera-match step (an fSpy-equivalent): a pinhole camera plus the unknown room
dimensions are fitted by least squares to hand-picked image points of known room corners.
Run with any Python 3 + numpy: `python design/office/v2/camera_solve.py`. It writes camera_overview.json.

World frame (metres): origin at the inner corner of the two walls at plank-top level.
+X runs along the window wall toward the viewer, +Y along the desk wall, +Z up (right-handed;
the camera sits at +X +Y looking back at the corner). Walls: window wall at y in [-t, 0],
desk wall at x in [-t, 0]. Planks top at z=0 over a slab. W is the desk-wall length (along Y),
D the window-wall length (along X).
"""

import json
import pathlib

import numpy as np

IMG_W, IMG_H = 1344, 756
H = 2.70  # wall height above the planks: fixed, sets the scale

# name: (pixel x, pixel y), world point as a function of the dims vector
# dims = [W, D, t, p, s]: W/D interior length along X/Y, t wall thickness, p plank+underlay, s slab
POINTS = {
    "outer_apex_top": ((577, 63), lambda W, D, t, p, s: (-t, -t, H)),
    "inner_apex_top": ((582, 77), lambda W, D, t, p, s: (0, 0, H)),
    "window_end_outer_top": ((323, 151), lambda W, D, t, p, s: (D, -t, H)),
    "window_end_inner_top": ((348, 155), lambda W, D, t, p, s: (D, 0, H)),
    "desk_end_outer_top": ((1018, 133), lambda W, D, t, p, s: (-t, W, H)),
    "desk_end_inner_top": ((1000, 140), lambda W, D, t, p, s: (0, W, H)),
    "slab_bottom_front_left": ((322, 621), lambda W, D, t, p, s: (D, -t, -p - s)),
    "slab_bottom_back_right": ((1018, 600), lambda W, D, t, p, s: (-t, W, -p - s)),
    "slab_bottom_front": ((757, 700), lambda W, D, t, p, s: (D, W, -p - s)),
    "slab_top_front": ((757, 682), lambda W, D, t, p, s: (D, W, -p)),
    "plank_top_front": ((757, 668), lambda W, D, t, p, s: (D, W, 0)),
}


def rodrigues(r):
    th = np.linalg.norm(r)
    if th < 1e-12:
        return np.eye(3)
    k = r / th
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * K @ K


def unpack(x):
    return x[0], x[1:4], x[4:7], x[7:12], x[12:14]


def project(x, P):
    f, r, C, _, pp = unpack(x)
    R = rodrigues(r)  # camera-to-world rotation (columns = camera axes in world)
    pc = R.T @ (np.asarray(P, float) - C)
    return np.array([IMG_W / 2 + pp[0] + f * pc[0] / -pc[2], IMG_H / 2 + pp[1] - f * pc[1] / -pc[2]])


def residuals(x, free_pp, fixed_f=None):
    x = x.copy()
    if not free_pp:
        x[12:14] = 0
    if fixed_f is not None:
        x[0] = fixed_f
    dims = np.exp(x[7:12])  # log-parametrised so dims stay positive
    out = []
    for (uv, fn) in POINTS.values():
        out.extend(project(x, fn(*dims)) - np.array(uv, float))
    return np.array(out)


def look_at(C, target):
    fwd = target - C
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 0, 1.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    R = np.stack([right, up, -fwd], axis=1)
    # matrix to rotation vector
    th = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    v = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
    return v / (2 * np.sin(th)) * th


def solve(free_pp, fixed_f=None, dist=14.0):
    f0 = fixed_f or 2500.0
    C0 = np.array([1.6, 1.4, 1.2]) + dist * np.array([0.62, 0.55, 0.56])
    dims0 = np.log([3.5, 3.0, 0.15, 0.03, 0.12])
    x = np.concatenate([[f0], look_at(C0, np.array([1.6, 1.4, 1.2])), C0, dims0, [0, 0]])
    lam = 1e-2
    for _ in range(400):
        r = residuals(x, free_pp, fixed_f)
        J = np.zeros((len(r), len(x)))
        for i in range(len(x)):
            dx = np.zeros_like(x)
            dx[i] = 1e-6 * max(1.0, abs(x[i]))
            J[:, i] = (residuals(x + dx, free_pp, fixed_f) - r) / dx[i]
        A = J.T @ J
        g = J.T @ r
        step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -g)
        if np.sum(residuals(x + step, free_pp, fixed_f) ** 2) < np.sum(r ** 2):
            x = x + step
            lam *= 0.3
        else:
            lam *= 5
    if not free_pp:
        x[12:14] = 0
    if fixed_f is not None:
        x[0] = fixed_f
    x[7:12] = np.exp(x[7:12])
    return x


def main():
    # The free principal point barely lowers the error, so keep the centred solution (saved last).
    for free_pp in (True, False):
        x = solve(free_pp)
        f, r, C, dims, pp = unpack(x)
        xl = x.copy()
        xl[7:12] = np.log(x[7:12])
        res = residuals(xl, free_pp).reshape(-1, 2)
        R = rodrigues(r)
        print(f"free principal point={free_pp}")
        print(f"  f={f:.1f}px  C={np.round(C, 3)}  dims W,D,t,p,s={np.round(dims, 3)}  pp={np.round(pp, 1)}")
        print(f"  rms px={np.sqrt(np.mean(np.sum(res ** 2, 1))):.2f}  max px={np.max(np.linalg.norm(res, axis=1)):.2f}")
        for name, e in zip(POINTS, res):
            print(f"    {name:26s} {e[0]:+6.1f} {e[1]:+6.1f}")
    out = {
        "image": [IMG_W, IMG_H],
        "focal_px": float(f),
        "location": C.tolist(),
        "rotation_matrix": R.tolist(),
        "principal_offset_px": pp.tolist(),
        "dims": dict(zip(["W", "D", "t", "p", "s"], map(float, dims))),
        "H": H,
        "rms_px": float(np.sqrt(np.mean(np.sum(res ** 2, 1)))),
    }
    path = pathlib.Path(__file__).with_name("camera_overview.json")
    path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print("wrote", path)


if __name__ == "__main__":
    main()
