"""Download the CC0 Poly Haven assets that office.blend references.

Run with any Python 3: `python design/office/v2/fetch_assets.py`.
Files land in design/office/v2/assets/polyhaven/ (gitignored); ASSETS.md lists them.
"""

import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent / "assets" / "polyhaven"
UA = {"User-Agent": "office-build/1.0"}

TEXTURES = {
    # id: resolution
    "oak_wood_planks": "2k",
    "white_stucco": "2k",
    "oak_veneer_01": "1k",
    "rough_linen": "1k",
    "concrete_floor_02": "1k",
}
TEX_MAPS = ("Diffuse", "nor_gl", "Rough")
MODELS = {"football": "2k", "wall_clock": "2k"}
HDRIS = {"kloofendal_43d_clear_puresky": "2k", "moonless_golf": "1k"}


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA)) as r:
        return json.load(r)


def fetch(url, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        return
    print("get", dest.relative_to(ROOT))
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA)) as r:
        dest.write_bytes(r.read())


def main():
    for tid, res in TEXTURES.items():
        files = get_json(f"https://api.polyhaven.com/files/{tid}")
        for m in TEX_MAPS:
            entry = files[m][res]["jpg"]
            fetch(entry["url"], ROOT / "textures" / tid / pathlib.Path(entry["url"]).name)
    for mid, res in MODELS.items():
        entry = get_json(f"https://api.polyhaven.com/files/{mid}")["gltf"][res]["gltf"]
        base = ROOT / "models" / mid
        fetch(entry["url"], base / pathlib.Path(entry["url"]).name)
        for rel, inc in entry.get("include", {}).items():
            fetch(inc["url"], base / rel)
    for hid, res in HDRIS.items():
        entry = get_json(f"https://api.polyhaven.com/files/{hid}")["hdri"][res]["hdr"]
        fetch(entry["url"], ROOT / "hdri" / pathlib.Path(entry["url"]).name)


if __name__ == "__main__":
    main()
