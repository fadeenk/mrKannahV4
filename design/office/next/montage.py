"""Tile review images into one JPEG: python design/office/next/montage.py out.jpg cols cell_width img [img ...]"""

import sys

from PIL import Image

out, cols, width, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f).convert("RGB") for f in files]
ims = [im.resize((width, round(im.height * width / im.width)), Image.LANCZOS) for im in ims]
rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
sheet = Image.new("RGB", (cols * width + (cols - 1) * 6, sum(max(i.height for i in r) + 6 for r in rows)), (90, 0, 60))
y = 0
for r in rows:
    for i, im in enumerate(r):
        sheet.paste(im, (i * (width + 6), y))
    y += max(i.height for i in r) + 6
sheet.save(out, quality=90)
