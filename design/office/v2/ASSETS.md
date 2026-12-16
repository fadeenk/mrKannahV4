# Office v2: third-party assets

All assets were downloaded on 2026-12-15. Nothing was paid for.

- `fetch_assets.py` downloads the Poly Haven files into `assets/polyhaven/`.
- `fetch_sketchfab.py` downloads the Sketchfab files into `assets/sketchfab/<prop>/`.
  - It reads each model's licence from the Sketchfab API (`/v3/models/{uid}`) before the download.
  - It refuses any licence other than CC BY or CC0.
  - It writes the licence, author and face count into `meta.json` beside each GLB.
- `assets/` is gitignored. Run both scripts to rebuild it. The Sketchfab script needs an API token file, given as its first argument. Do not commit the token.

Triangle counts are the Sketchfab API `faceCount` (triangles) from `meta.json`. For Poly Haven models they are the API `polycount`.

## Sketchfab models (CC BY 4.0)

CC BY needs the credit line in the last column on the published site, for example on an `/office` credits panel or the colophon.

| Prop | Model | Author | Licence | Triangles | Used | Credit line |
| --- | --- | --- | --- | --- | --- | --- |
| iMac | [Apple iMac 27 Retina](https://sketchfab.com/3d-models/apple-imac-27-retina-a6d933f77e9a494e85a4232dbd975b9f) | Ren Viro Store | CC BY 4.0 | 17,604 | no longer used. A modelled Studio Display style monitor replaces it. No credit is needed while it stays out of the scene. | "Apple iMac 27 Retina" by Ren Viro Store (https://sketchfab.com/3d-models/apple-imac-27-retina-a6d933f77e9a494e85a4232dbd975b9f), licensed under CC BY 4.0 |
| Keyboard | [Apple Magic Keyboard](https://sketchfab.com/3d-models/apple-magic-keyboard-faa71198d6884781bf8a9cf89a26b930) | infohack | CC BY 4.0 | 12,936 | yes, recoloured dark | "Apple Magic Keyboard" by infohack (https://sketchfab.com/3d-models/apple-magic-keyboard-faa71198d6884781bf8a9cf89a26b930), licensed under CC BY 4.0 |
| Mouse | [apple magic mouse](https://sketchfab.com/3d-models/apple-magic-mouse-daeb7e227e7f4a77b39ac8a99f7a9e93) | Umezawa | CC BY 4.0 | 21,073 | yes, recoloured dark | "apple magic mouse" by Umezawa (https://sketchfab.com/3d-models/apple-magic-mouse-daeb7e227e7f4a77b39ac8a99f7a9e93), licensed under CC BY 4.0 |
| Headphones and stand | [Headphone with stand](https://sketchfab.com/3d-models/headphone-with-stand-4ffedc9bffad4a549f6e0a46b0f92b05) | Halil Kantarci | CC BY 4.0 | 58,506 (about 17,200 faces kept) | headphones only. The orange tripod stand and the cable are removed. A brushed-aluminium arc stand is modelled in `props.py`. | "Headphone with stand" by Halil Kantarci (https://sketchfab.com/3d-models/headphone-with-stand-4ffedc9bffad4a549f6e0a46b0f92b05), licensed under CC BY 4.0 |
| DJ controller | [Pioneer DDJ-SB3](https://sketchfab.com/3d-models/pioneer-ddj-sb3-ade0c945b1cd42f39463e0168d2dea5f) | Howie Duhzit | CC BY 4.0 | 26,192 | yes, scaled to 0.36 m long (the real deck is 0.48 m) to match the concept's compact deck | "Pioneer DDJ-SB3" by Howie Duhzit (https://sketchfab.com/3d-models/pioneer-ddj-sb3-ade0c945b1cd42f39463e0168d2dea5f), licensed under CC BY 4.0 |
| Raspberry Pi | [Raspberry Pi 3](https://sketchfab.com/3d-models/raspberry-pi-3-2d308283fc0f4d27b81f17a2793c5c4d) | JoSaCo | CC BY 4.0 | 6,851 | yes, scaled to 0.135 m long so it reads beside the Dragon Ball. It stands upright, tilted back 18°, on a modelled clear acrylic easel. | "Raspberry Pi 3" by JoSaCo (https://sketchfab.com/3d-models/raspberry-pi-3-2d308283fc0f4d27b81f17a2793c5c4d), licensed under CC BY 4.0 |
| Bonsai | [Bonsai Tree - garden](https://sketchfab.com/3d-models/bonsai-tree-garden-1f81be426d4248429e0b13acc7c8d8ce) | Brian Trepanier | CC BY 4.0 | 444,792 | yes. The plank base and fallen leaves are stripped. Phase B must decimate it. | "Bonsai Tree - garden" by Brian Trepanier (https://sketchfab.com/3d-models/bonsai-tree-garden-1f81be426d4248429e0b13acc7c8d8ce), licensed under CC BY 4.0 |
| Bonsai (spare) | [Bonsai Tree Scan](https://sketchfab.com/3d-models/bonsai-tree-scan-cad29bc99e85403690e7cee38df65d6a) | sixonetwo | CC BY 4.0 | 32,326 | no. It is a lighter fallback for phase B. | "Bonsai Tree Scan" by sixonetwo (https://sketchfab.com/3d-models/bonsai-tree-scan-cad29bc99e85403690e7cee38df65d6a), licensed under CC BY 4.0 |
| Dragon Ball | [Four star Dragon Ball](https://sketchfab.com/3d-models/four-star-dragon-ball-29e24631f7e84760ab87c55398f884a5) | biskui | CC BY 4.0 | 4,048 | sphere only. The amber glass, the four stars and the stand are made in `props.py`. | "Four star Dragon Ball" by biskui (https://sketchfab.com/3d-models/four-star-dragon-ball-29e24631f7e84760ab87c55398f884a5), licensed under CC BY 4.0 |
| Die | [Dice](https://sketchfab.com/3d-models/dice-4091e2ef8de54644a5ab68a646d8d9ca) | Geug | CC BY 4.0 | 10,640 | yes, white body with black pips | "Dice" by Geug (https://sketchfab.com/3d-models/dice-4091e2ef8de54644a5ab68a646d8d9ca), licensed under CC BY 4.0 |
| Lanyard clip | [Metal Clasp](https://sketchfab.com/3d-models/metal-clasp-82121983c41f4f30b20a518acd8f97b7) | _ainara | CC BY 4.0 | 18,312 | yes, silver copy only | "Metal Clasp" by _ainara (https://sketchfab.com/3d-models/metal-clasp-82121983c41f4f30b20a518acd8f97b7), licensed under CC BY 4.0 |
| Soccer ball | [Soccer Ball](https://sketchfab.com/3d-models/soccer-ball-88590cf1e42e44bfb85ce3b6b1959648) | tinmanjuggernaut | CC BY 4.0 | 8,960 | yes | "Soccer Ball" by tinmanjuggernaut (https://sketchfab.com/3d-models/soccer-ball-88590cf1e42e44bfb85ce3b6b1959648), licensed under CC BY 4.0 |

The Sketchfab API reports every model above as "CC Attribution" (slug `by`).

## Poly Haven (CC0)

CC0 needs no credit. A credit to Poly Haven is still polite.

| Asset | Type | Author | Triangles | Used for |
| --- | --- | --- | --- | --- |
| [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks) | texture, 2k | Dimitrios Savva | - | floor |
| [White Stucco](https://polyhaven.com/a/white_stucco) | texture, 2k | Amal Kumar | - | wall plaster |
| [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | texture, 1k | Jenelle van Heerden | - | card stand, calendar peg and cord, clock rim |
| [Rough Linen](https://polyhaven.com/a/rough_linen) | texture, 1k | colormass, Rico Cilliers | - | pinboard felt |
| [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) | texture, 1k | Rob Tuytel | - | slab under the room and outer wall skin |
| [Wall Clock](https://polyhaven.com/a/wall_clock) | model, 2k | PierreB3D | 3,658 (polycount) | wall clock, with a new printed face and hands |
| [Kloofendal 43d Clear (Pure Sky)](https://polyhaven.com/a/kloofendal_43d_clear_puresky) | HDRI, 2k | Greg Zaal | - | day world light |
| [Moonless Golf](https://polyhaven.com/a/moonless_golf) | HDRI, 1k | Greg Zaal | - | night world light |
| [Football](https://polyhaven.com/a/football) | model, 2k | Amal Kumar | 4,296 (polycount) | not used. The Sketchfab soccer ball is closer to the concept. |

## Made in this repo

These are modelled or drawn by the scripts here, not premade:

- Room, window, desk, credenza, frames, pinboard, calendar, LED bar, binders, card stand, lanyard strap and badge: `build_office.py`.
- Printed art (frames, badge, calendar, clock face, binders, screens, board-game box): `make_textures.py`. The frames, badge and screens use the site's own images.
- Studio Display style monitor, headphone arc stand, acrylic Pi easel, Dragon Ball stars and stand: `props.py`.

## Props with no good premade match

| Prop | What is used now | Best candidates seen |
| --- | --- | --- |
| Betrayal at House on the Hill box | A modelled box with stand-in art drawn in `make_textures.py`. The repo has no real cover art: `design/office/generated-tex/betrayal-box.png` is a 512 px flat drawing of a house, and `static/` on this branch and on `main` holds no Betrayal image. | No CC BY or CC0 model of the box was found. Fadee keeps the mark, so a photo of his own box, or the publisher's cover image, can go on the modelled box. |
| Dragon Ball stars and stand | The Sketchfab sphere has flat material. The amber glass, stars and black stand are modelled. | The modelled version is close to the concept. |
| Acrylic Raspberry Pi stand | A modelled clear easel: base plate, front lip and a back plate tilted 18°. The Pi stands upright against it. | None found. The modelled easel matches the concept. |
| Silver headphone stand | A modelled brushed-aluminium arc stand: round foot, flat post and a curved saddle. The asset's own stand is removed. | None needed. The modelled stand matches the concept. |
| Studio Display style monitor | A modelled flat panel: aluminium body, thin even black bezel, no chin, aluminium arm and slim foot. The screen is a separate panel with the `ScreenDay` material. | Poly Haven was checked on 2026-12-15 (`api.polyhaven.com/assets?t=models`). It has no flat monitor, only two vintage TVs. Sketchfab could not be searched, because there is no API token. |

## Sources not used, and why

- **Fab (fab.com), Standard License assets** are not allowed. The Fab EULA (fab.com/eula, last updated 1 Oct 2024) says:
  - §4(c): "...you must restrict end users from extracting or otherwise using Content outside of the Project."
  - §5(a): "Under a Standard License, you may not Distribute Content on a standalone basis to third parties except to your collaborators…"
  - A GLB that a browser downloads is extractable. Fab items under a CC BY licence fall under §2(c) Alternative License and would be allowed.
- **BlenderKit, Royalty Free licence** is not allowed. Its terms, Article 5, say: "The product must be used in the project in such a format that it cannot be opened or separated by a third party..."
  - BlenderKit CC0 assets need its paid plan. The price was not checked.
- **Sketchfab Standard and Editorial licences** are excluded by the brief. `fetch_sketchfab.py` refuses any model that is not CC BY or CC0.

## Paid options

None bought. The only paid option seen was the BlenderKit paid plan (price not checked).
