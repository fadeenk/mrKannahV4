"""Build the review sheets: concept | Cycles render, one per camera and mode.

Run from the repo root: python design/office/v2/make_sheets.py [--overlay | --gate]
Renders have a transparent background; they are composited over the concept's own corner colour.
--overlay also writes a 50% blend of concept and render (camera-match check) for each sheet.
--gate writes review/gate_<CAM>_<mode>.jpg instead: Cycles | browser, from the shots that
gate_screens.mjs saves in review/browser/.
"""

import json
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent
REF = HERE.parent / "references"
RENDERS = HERE / "review" / "renders"
BROWSER = HERE / "review" / "browser"
OUT = HERE / "review"
# Stage colours behind the runtime canvas (OfficeNextScene/styles.module.css gradient centres).
STAGE = {"day": (246, 245, 240), "night": (21, 27, 36)}
FONT = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 22)

# camera -> concept per mode (zone close-ups have only a daylight concept)
CONCEPTS = {
    "CAM_Overview": {"day": "office-daylight-concept-v2.jpg", "night": "office-night-concept-v2.jpg"},
    "CAM_Apps": {"day": "zone-monitor-concept-v2.jpg"},
    "CAM_Showcase": {"day": "zone-patents-wall-concept-v2.jpg"},
    "CAM_Contact": {"day": "zone-lanyard-concept-v2.jpg"},
    "CAM_Clients": {"day": "zone-consulting-concept-v2.jpg"},
    "CAM_Playground": {"day": "zone-playground-concept-v2.jpg"},
}
NIGHT_BG = (25, 30, 37)


def corner_colour(img):
    px = [img.getpixel((x, y)) for x, y in [(5, 5), (img.width - 6, 5), (5, img.height - 6), (img.width - 6, img.height - 6)]]
    return tuple(sum(c[i] for c in px) // 4 for i in range(3))


def gate():
    """Cycles render | browser shot per camera and mode, both on the runtime stage colour."""
    for shot in sorted(BROWSER.glob("*.png")):
        cam, mode = shot.stem.rsplit("_", 1)
        render = RENDERS / f"{cam}_{mode}.png"
        if not render.exists():
            print(f"skip {shot.name}: no Cycles render")
            continue
        browser = Image.open(shot).convert("RGB")
        r = Image.open(render).convert("RGBA").resize(browser.size, Image.LANCZOS)
        cycles = Image.new("RGBA", browser.size, (*STAGE[mode], 255))
        cycles.alpha_composite(r)
        gap, head = 16, 40
        sheet = Image.new("RGB", (browser.width * 2 + gap, browser.height + head), (250, 250, 250))
        sheet.paste(cycles.convert("RGB"), (0, head))
        sheet.paste(browser, (browser.width + gap, head))
        d = ImageDraw.Draw(sheet)
        d.text((10, 8), f"Cycles: {cam} / {mode}", font=FONT, fill=(20, 20, 20))
        note = " (camera moved closer on purpose: framing differs)" if cam == "CAM_Overview" else ""
        d.text((browser.width + gap + 10, 8), f"Browser: /office-next{note}", font=FONT, fill=(20, 20, 20))
        path = OUT / f"gate_{cam}_{mode}.jpg"
        sheet.save(path, quality=90)
        print(path)


def main():
    if "--gate" in sys.argv:
        gate()
        return
    overlay = "--overlay" in sys.argv
    for render in sorted(RENDERS.glob("*.png")):
        cam, mode = render.stem.rsplit("_", 1)
        concepts = CONCEPTS.get(cam, {})
        concept_name = concepts.get(mode) or concepts.get("day")
        if not concept_name:
            continue
        concept = Image.open(REF / concept_name).convert("RGB")
        r = Image.open(render).convert("RGBA").resize(concept.size, Image.LANCZOS)
        bg = corner_colour(concept) if cam == "CAM_Overview" else (NIGHT_BG if mode == "night" else (235, 233, 228))
        comp = Image.new("RGBA", concept.size, (*bg, 255))
        comp.alpha_composite(r)
        comp = comp.convert("RGB")
        gap, head = 16, 40
        sheet = Image.new("RGB", (concept.width * 2 + gap, concept.height + head), (250, 250, 250))
        sheet.paste(concept, (0, head))
        sheet.paste(comp, (concept.width + gap, head))
        d = ImageDraw.Draw(sheet)
        label = "" if concepts.get(mode) else " (no night concept: daylight concept shown)"
        d.text((10, 8), f"Concept: {concept_name}{label}", font=FONT, fill=(20, 20, 20))
        d.text((concept.width + gap + 10, 8), f"Cycles: {cam} / {mode}", font=FONT, fill=(20, 20, 20))
        path = OUT / f"sheet_{cam}_{mode}.jpg"
        sheet.save(path, quality=90)
        print(path)
        if overlay:
            Image.blend(concept, comp, 0.5).save(OUT / f"overlay_{cam}_{mode}.jpg", quality=88)


if __name__ == "__main__":
    main()
