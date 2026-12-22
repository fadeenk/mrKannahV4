"""Download the CC0 / CC-BY Sketchfab props listed in ASSETS.md.

  python design/office/v2/fetch_sketchfab.py <path-to-file-holding-a-sketchfab-api-token>

The token is read from that file, sent only to api.sketchfab.com, and never printed or stored.
Each model's licence is checked through the public API first; anything not CC0 or CC-BY is skipped.
Files land in design/office/v2/assets/sketchfab/<prop>/ (gitignored) with a meta.json beside them.
"""

import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent / "assets" / "sketchfab"
UA = "office-build/1.0"
ALLOWED = {"by", "cc0"}

MODELS = {
    "imac": "a6d933f77e9a494e85a4232dbd975b9f",        # Apple iMac 27 Retina, renviros
    "keyboard": "faa71198d6884781bf8a9cf89a26b930",    # Apple Magic Keyboard, infohack
    "mouse": "daeb7e227e7f4a77b39ac8a99f7a9e93",       # apple magic mouse, umezawa
    "headphones": "4ffedc9bffad4a549f6e0a46b0f92b05",  # Headphone with stand, halilkantarci
    "dj": "ade0c945b1cd42f39463e0168d2dea5f",          # Pioneer DDJ-SB3, howieduhzit
    "pi": "2d308283fc0f4d27b81f17a2793c5c4d",          # Raspberry Pi 3, josaco
    "bonsai": "1f81be426d4248429e0b13acc7c8d8ce",      # Bonsai Tree - garden (Fudo pine), CMBC
    "bonsai_scan": "cad29bc99e85403690e7cee38df65d6a",  # Bonsai Tree Scan, evan4129
    "dragonball": "29e24631f7e84760ab87c55398f884a5",  # Four star Dragon Ball, biskui
    "die": "4091e2ef8de54644a5ab68a646d8d9ca",         # Dice, Geug
    "ball": "88590cf1e42e44bfb85ce3b6b1959648",        # Soccer Ball, tinmanjuggernaut
    "gamepad": "6601e19714d349d1892eead6fcc509da",     # Gamepad, citron.vert
}


def get(url, token=None):
    headers = {"User-Agent": UA}
    if token:
        headers["Authorization"] = f"Token {token}"
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers)) as r:
        return r.read()


def main():
    # Model names can hold characters the Windows console code page lacks.
    sys.stdout.reconfigure(encoding="utf-8")
    token = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8").strip()
    only = set(sys.argv[2:])
    for prop, uid in MODELS.items():
        if only and prop not in only:
            continue
        info = json.loads(get(f"https://api.sketchfab.com/v3/models/{uid}"))
        lic = (info.get("license") or {}).get("slug")
        meta = {
            "prop": prop, "uid": uid, "name": info["name"], "url": info["viewerUrl"],
            "author": info["user"]["displayName"], "author_username": info["user"]["username"],
            "license": (info.get("license") or {}).get("label"), "license_slug": lic,
            "faces": info.get("faceCount"), "vertices": info.get("vertexCount"),
        }
        if lic not in ALLOWED:
            print(f"SKIP {prop}: licence {meta['license']}")
            continue
        dest = ROOT / prop
        dest.mkdir(parents=True, exist_ok=True)
        if not any(dest.glob("*.glb")):
            links = json.loads(get(f"https://api.sketchfab.com/v3/models/{uid}/download", token))
            if "glb" not in links:
                print(f"NO GLB {prop}: formats {list(links)}")
                continue
            (dest / f"{uid}.glb").write_bytes(get(links["glb"]["url"]))
        meta["glb_bytes"] = sum(p.stat().st_size for p in dest.glob("*.glb"))
        (dest / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        print(f"OK {prop}: {meta['name']} by {meta['author']} ({meta['license']}), {meta['faces']} faces, {meta['glb_bytes']} bytes")


if __name__ == "__main__":
    main()
