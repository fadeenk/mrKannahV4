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

CC BY needs the credit line in the last column on the published site. The `/office/credits` page shows them, from `src/data/office-credits.ts`.

| Prop | Model | Author | Licence | Triangles | Used | Credit line |
| --- | --- | --- | --- | --- | --- | --- |
| iMac | [Apple iMac 27 Retina](https://sketchfab.com/3d-models/apple-imac-27-retina-a6d933f77e9a494e85a4232dbd975b9f) | Ren Viro Store | CC BY 4.0 | 17,604 | no longer used. A modelled Studio Display style monitor replaces it. No credit is needed while it stays out of the scene. | "Apple iMac 27 Retina" by Ren Viro Store (https://sketchfab.com/3d-models/apple-imac-27-retina-a6d933f77e9a494e85a4232dbd975b9f), licensed under CC BY 4.0 |
| Keyboard | [Apple Magic Keyboard](https://sketchfab.com/3d-models/apple-magic-keyboard-faa71198d6884781bf8a9cf89a26b930) | infohack | CC BY 4.0 | 12,936 | yes. `props.py` gives the body the brushed aluminium of the display stand and darkens the key legends. The keys keep their pale print. | "Apple Magic Keyboard" by infohack (https://sketchfab.com/3d-models/apple-magic-keyboard-faa71198d6884781bf8a9cf89a26b930), licensed under CC BY 4.0 |
| Mouse | [apple magic mouse](https://sketchfab.com/3d-models/apple-magic-mouse-daeb7e227e7f4a77b39ac8a99f7a9e93) | Umezawa | CC BY 4.0 | 21,073 | yes. `props.py` gives it the brushed aluminium of the display stand. | "apple magic mouse" by Umezawa (https://sketchfab.com/3d-models/apple-magic-mouse-daeb7e227e7f4a77b39ac8a99f7a9e93), licensed under CC BY 4.0 |
| Headphones and stand | [Headphone with stand](https://sketchfab.com/3d-models/headphone-with-stand-4ffedc9bffad4a549f6e0a46b0f92b05) | Halil Kantarci | CC BY 4.0 | 58,506 (about 17,200 faces kept) | headphones only. The orange tripod stand and the cable are removed. A brushed-aluminium arc stand is modelled in `props.py`. | "Headphone with stand" by Halil Kantarci (https://sketchfab.com/3d-models/headphone-with-stand-4ffedc9bffad4a549f6e0a46b0f92b05), licensed under CC BY 4.0 |
| DJ controller | [Pioneer DDJ-SB3](https://sketchfab.com/3d-models/pioneer-ddj-sb3-ade0c945b1cd42f39463e0168d2dea5f) | Howie Duhzit | CC BY 4.0 | 26,192 | yes, scaled to 0.46 m long (near real 0.48 m scale) for consistent real-world proportions beside the 15.5 cm gamepad and 11 cm Raspberry Pi. `props.postfix` lifts the printed top image ×1.2, gives the platters a brushed roughness of 0.45, lifts the shared rubber image ×4.2 (body factor 0.5 keeps the casing charcoal; knob parts keep the full lift) and sets the pure-black caps to charcoal `(0.07, 0.074, 0.082)` so the knobs read in baked daylight. `export_glb.py` sets the print size (`TEX_PX`), the platters' gold (`METAL_TINT`) and the pad glow (`GLOW_LENSES`). | "Pioneer DDJ-SB3" by Howie Duhzit (https://sketchfab.com/3d-models/pioneer-ddj-sb3-ade0c945b1cd42f39463e0168d2dea5f), licensed under CC BY 4.0 |
| Raspberry Pi | [Raspberry Pi 3](https://sketchfab.com/3d-models/raspberry-pi-3-2d308283fc0f4d27b81f17a2793c5c4d) | JoSaCo | CC BY 4.0 | 6,851 | yes, scaled to 0.11 m long to sit at realistic scale on the oak riser beside the 8.2 cm Dragon Ball. It stands upright, tilted back 18°, on a modelled clear acrylic easel. | "Raspberry Pi 3" by JoSaCo (https://sketchfab.com/3d-models/raspberry-pi-3-2d308283fc0f4d27b81f17a2793c5c4d), licensed under CC BY 4.0 |
| Bonsai | [Bonsai Tree - garden](https://sketchfab.com/3d-models/bonsai-tree-garden-1f81be426d4248429e0b13acc7c8d8ce) | Brian Trepanier | CC BY 4.0 | 444,792 | yes. The plank base and fallen leaves are stripped, `props.py` lifts the dark scanned texture so it reads at night and mutes the foliage to an olive green, and it levitates 4.2 cm above its plinth. Its 8 scan chunks are joined and welded, then decimated to its `TRI_BUDGET` (30,000) in `bake/prepare.py`. | "Bonsai Tree - garden" by Brian Trepanier (https://sketchfab.com/3d-models/bonsai-tree-garden-1f81be426d4248429e0b13acc7c8d8ce), licensed under CC BY 4.0 |
| Bonsai (spare) | [Bonsai Tree Scan](https://sketchfab.com/3d-models/bonsai-tree-scan-cad29bc99e85403690e7cee38df65d6a) | sixonetwo | CC BY 4.0 | 32,326 | no. It is a lighter fallback for phase B. | "Bonsai Tree Scan" by sixonetwo (https://sketchfab.com/3d-models/bonsai-tree-scan-cad29bc99e85403690e7cee38df65d6a), licensed under CC BY 4.0 |
| Dragon Ball | [Four star Dragon Ball](https://sketchfab.com/3d-models/four-star-dragon-ball-29e24631f7e84760ab87c55398f884a5) | biskui | CC BY 4.0 | 4,048 | sphere only. The amber glass, the four stars and the stand are made in `props.py`. | "Four star Dragon Ball" by biskui (https://sketchfab.com/3d-models/four-star-dragon-ball-29e24631f7e84760ab87c55398f884a5), licensed under CC BY 4.0 |
| Die | [Dice](https://sketchfab.com/3d-models/dice-4091e2ef8de54644a5ab68a646d8d9ca) | Geug | CC BY 4.0 | 10,640 | yes, white body with black pips | "Dice" by Geug (https://sketchfab.com/3d-models/dice-4091e2ef8de54644a5ab68a646d8d9ca), licensed under CC BY 4.0 |
| Soccer ball | [Soccer Ball](https://sketchfab.com/3d-models/soccer-ball-88590cf1e42e44bfb85ce3b6b1959648) | tinmanjuggernaut | CC BY 4.0 | 8,960 | yes | "Soccer Ball" by tinmanjuggernaut (https://sketchfab.com/3d-models/soccer-ball-88590cf1e42e44bfb85ce3b6b1959648), licensed under CC BY 4.0 |
| Game controller | [Gamepad](https://sketchfab.com/3d-models/gamepad-6601e19714d349d1892eead6fcc509da) | Citron Vert | CC BY 4.0 | 22,272 | yes, scaled to 15.5 cm wide. The cord and the cat-shaped button are removed. `props.py` recolours it: pale shell, near-black sticks and D-pad, muted face buttons. | "Gamepad" by Citron Vert (https://sketchfab.com/3d-models/gamepad-6601e19714d349d1892eead6fcc509da), licensed under CC BY 4.0 |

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

## Third-party art (not CC, kept by Fadee's decision)

- Betrayal at House on the Hill (2nd Edition) box art. It is a trademark and copyright of Avalon Hill (Hasbro). It has no Creative Commons licence. Fadee owns the 2nd edition and decided to keep the mark; the shelf uses the 2nd-edition cover to match the 2nd-edition haunts.
- Publisher: Avalon Hill, a Hasbro brand. Date: 2026-12-17.
- Source page: https://instructions.hasbro.com/en-us/instruction/avalon-hill-betrayal-at-house-on-the-hill-second-edition-cooperative-board-game
- Image: https://www.hasbro.com/common/productimages/en_US/8450F69A05BE4BB28146EBCE86E4C868/b469c6daed09e4d0de30cdf55538d1eed689be9e.jpg (1000 x 1000 px, 3D box shot).
- `make_textures.py` downloads it to `assets/betrayal/box_front_2nd.jpg` (gitignored), warps the front face (`BETRAYAL_FACE` quad) to `textures/betrayal_lid.png`, and crops the title onto a dark band for `textures/betrayal_side.png`.
- The `/office/credits` page names it as third-party trademark art.

- Tsuro: The Game of the Path box art. It is a trademark and copyright of Calliope Games. It has no Creative Commons licence. Fadee decided to keep it.
- Publisher: Calliope Games. Date: 2026-12-17.
- Source page: https://calliopegames.com/shop/tsuro-the-game-of-the-path
- Image: https://calliopegames.com/wp-content/uploads/2016/09/Tsuro-cover.jpg (750 x 750 px, flat box front).
- Note: "The Path of the Dragon" is not a separate Calliope Games product and is not Tsuro's subtitle (Tsuro's subtitle is "The Game of the Path"; BoardGameGeek lists no board game by that name). One Tsuro box is added, not two.
- `make_textures.py` downloads it to `assets/tsuro/box_front.jpg` (gitignored) and crops the lid art and a side band into `textures/TsuroBox.png`.
- The `/office/credits` page names it as third-party trademark art.

- EXIT: The Game box art, three titles: The Abandoned Cabin, The Pharaoh's Tomb and Advent Calendar - The Missing Hollywood Star. They are trademarks and copyrights of Franckh-Kosmos Verlags-GmbH & Co. KG (KOSMOS) and Thames & Kosmos. They have no Creative Commons licence. Fadee decided to keep them.
- Publisher: KOSMOS / Thames & Kosmos. Date: 2026-12-17.
- The Abandoned Cabin: page https://thamesandkosmos.com/products/exit-abandoned-cabin ; image https://thamesandkosmos.com/cdn/shop/products/Web_0002_692681_exitac_3dbox.jpg?v=1679950213 (1000 x 1000 px 3D box shot, front face cropped).
- The Pharaoh's Tomb: page https://thamesandkosmos.com/products/exit-pharaohs-tomb ; image https://store.thamesandkosmos.com/cdn/shop/products/Web__0000_Exit-pt-3d-box.jpg?v=1679951039 (1000 x 1000 px 3D box shot, front face cropped).
- Advent Calendar - The Missing Hollywood Star: page https://thamesandkosmos.com/products/exit-the-game-advent-calendar-the-missing-hollywood-star ; image https://thamesandkosmos.com/cdn/shop/files/HollywoodAdvent_A_Artboard1.jpg?v=1727123167&width=1000 (1000 x 1000 px 3D box shot, landscape front face cropped).
- `make_textures.py` downloads them to `assets/exit/` (gitignored), warps the front face upright and packs the lid and a logo/title side band into `textures/ExitCabinBox.png`, `textures/ExitPharaohBox.png` and `textures/ExitAdventBox.png`.
- The `/office/credits` page names all three as third-party trademark art.
- Box size: the publisher lists the small EXIT boxes at 18 x 13 x 4 cm, and their portrait cover is modelled at 18 x 13 x 4.2 cm. The Advent Calendar is a 45 x 33 x 5 cm calendar in reality (17 3/4 x 13 x 2 in); it is scaled to 24 x 17.6 x 3.6 cm on the shelf to sit beside the other games and lead the bottom-shelf row.

## Existing site portraits (already in the Repo)

The pinned testimonial cards in the 3D office use the same portraits as the site's Testimonials component. They were already in this Repo from the original site build; no new download was made.

| Person | File | Used on | Licence/source |
| --- | --- | --- | --- |
| Luke Sophinos | `static/img/testimonials/luke.jpg` (200 x 200) | Pin card resting side (written side shows the quote only) | Existing Repo asset, added in `ac77d78c Fix broken images`; no third-party licence recorded. |
| Anthony Bull | `static/img/testimonials/anthony.jpg` (200 x 200) | Pin card resting side | Existing Repo asset, added in `ac77d78c Fix broken images`; no third-party licence recorded. |
| Cathy Pucher | `static/img/testimonials/cathy.jpg` (200 x 200) | Pin card resting side | Existing Repo asset, added in `ac77d78c Fix broken images`; no third-party licence recorded. |

The photos are shown as circular avatars next to each person's name and role on the resting face of the card; the quote face has no photo. `make_textures.py` draws the same circle crop into `textures/pin_{luke,anthony,cathy}.png` for the baked overview cards, and `desk-cards.tsx` uses the original `/img/testimonials/*.jpg` files for the live Clients-zone cards.

## Live Clients-zone print art

`make_textures.py` also writes the live runtime print assets into `static/office/`: `binder-cover-{portico,agi}.png` (1600 x 1350, matching the 0.32 x 0.27 m cover plane) and `clients/spine-{portico,agi}.png` (2480 x 280; client logo, green number band and, for Portico, the practice label). The covers are designed in that script from the Repo's existing client logos (`static/img/logos/portico.png`, `static/office/clients/agi-logo.png`); `clients-binder.tsx` prints them as-is and keeps the logo overlay only on the inside cover. `export_glb.py` caps the baked overview binder covers at 128 px and both spines at 256 px to stay within the low-tier first-load budget.

## Video links

- Arduino/Pi projects video: "Wireless Arduino LED Piano" by Fadee Kannah, https://www.youtube.com/watch?v=8vLEkw8au64 (existing `PLAYGROUND_ITEMS` `arduino.externalLink.href` in `src/data/office.ts`, also linked from `/about`). The Raspberry Pi panel embeds `https://www.youtube-nocookie.com/embed/8vLEkw8au64?autoplay=1&rel=0`; YouTube oEmbed (`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=8vLEkw8au64&format=json`) confirmed the video is embeddable.

## Made in this repo

These are modelled or drawn by the scripts here, not premade:

- Room, window, desk, credenza, frames, pinboard, calendar, LED bar, binders, oak-and-brass globe bookend, card stand, lanyard strap and badge: `build_office.py`.
- Printed art (frames, badge, calendar, clock face, globe map, binders, screens): `make_textures.py`. The frames, badge and screens use the site's own images. The board-game box atlases use the third-party art above.
- Studio Display style monitor, headphone arc stand, acrylic Pi easel, Dragon Ball stars and stand, the badge clip (steel crimp and low-profile J-hook), and the board-game box meshes: `props.py`.

## Props with no good premade match

| Prop | What is used now | Best candidates seen |
| --- | --- | --- |
| Betrayal at House on the Hill box | A modelled box. The lid and side textures come from the publisher's box photo (see "Third-party art" above). | No CC BY or CC0 model of the box was found. Fadee decided to keep the mark and use the publisher's image. |
| Tsuro and EXIT boxes | Modelled boxes. One atlas per box (512 px for Tsuro, 256 px for each EXIT box) carries the lid art and a side band from the publisher's box image (see "Third-party art"). | No CC BY or CC0 box models were looked for; the modelled boxes match the shelf. |
| Lanyard clip | A modelled steel crimp sleeve and clasp J-hook, under 2,000 triangles, matching the 21 mm strap and the 86 x 130 mm badge slot. Replaces the Sketchfab swivel snap hook, which was out of scale with the badge. | No CC BY or CC0 conference-lanyard crimp and J-hook was found; the Sketchfab clasp is no longer used. |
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
