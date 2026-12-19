"""Write camera_zones.json: one perspective camera per zone close-up concept.

The zone concepts are separate images whose geometry does not match the overview exactly, so each
camera is aimed (eye, target, horizontal FOV) to frame the same objects, then checked against a 50%
overlay of concept and render (make_sheets.py --overlay). Run: python design/office/v2/zone_cameras.py
"""

import json
import pathlib

import numpy as np

ZONES = [
    # name, concept, eye, target, hfov_deg
    # Apps frames the display, centred: target is the screen centre.
    ("CAM_Apps", "zone-monitor-concept-v2.jpg", (1.52, 1.46, 1.104), (0.198, 1.46, 1.0181875), 34.0),
    ("CAM_Showcase", "zone-patents-wall-concept-v2.jpg", (2.70, 1.10, 1.78), (0.0, 1.40, 1.85), 50.0),
    ("CAM_Contact", "zone-lanyard-concept-v2.jpg", (0.46, 2.56, 1.055), (0.0, 2.46, 1.025), 41.5),
    ("CAM_Clients", "zone-consulting-concept-v2.jpg", (1.62, 1.04, 1.50), (0.37, 0.57, 0.98), 50.0),
    ("CAM_Playground", "zone-playground-concept-v2.jpg", (2.75, 1.75, 1.15), (1.35, 0.70, 0.30), 58.0),
]


def look_rotation(eye, target):
    """Camera-to-world rotation (Blender camera: looks down -Z, +Y up)."""
    fwd = np.array(target, float) - np.array(eye, float)
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 0, 1.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    return np.stack([right, up, -fwd], axis=1)


def main():
    out = [{"name": n, "concept": c, "location": list(e), "rotation_matrix": look_rotation(e, t).tolist(), "hfov_deg": f}
           for n, c, e, t, f in ZONES]
    path = pathlib.Path(__file__).with_name("camera_zones.json")
    path.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8", newline="\n")
    print("wrote", path)


if __name__ == "__main__":
    main()
