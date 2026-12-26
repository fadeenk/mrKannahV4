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
| [Brick Wall 001](https://polyhaven.com/a/brick_wall_001) | texture, 1k | Rob Tuytel, Dimitrios Savva | - | not used since the balcony of `/office-next` became a modern desert building. |
| [Pine Bark](https://polyhaven.com/a/pine_bark) | texture, 1k | Dimitrios Savva | - | the trunk of the bonsai, only in `/office-next`. Its files go to `design/office/next/assets/bonsai-pine_bark/`. |
| [Moss 002](https://ambientcg.com/view?id=Moss002) by ambientCG (CC0), not from Poly Haven | texture, 1k | ambientCG | - | the soil of the bonsai, only in `/office-next`. Its files go to `design/office/next/assets/bonsai-Moss002/`. |
| [Football](https://polyhaven.com/a/football) | model, 2k | Amal Kumar | 4,296 (polycount) | not used. The Sketchfab soccer ball is closer to the concept. |

## Natural Earth (public domain)

| Asset | Type | Authors | Used for |
| --- | --- | --- | --- |
| [Land, 1:110m](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson), from [Natural Earth](https://www.naturalearthdata.com/) | map data | Tom Patterson, Nathaniel Vaughn Kelso and others | the globe on the bookshelf, only in `/office-next`. The file goes to `design/office/next/assets/natural-earth-110m/`. |

## NASA (NASA media guidelines)

- [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720), maps of the moon: its colour (`lroc_color_16bit_srgb_4k.tif`) and its heights (`ldem_16.tif`). Date: 2026-12-24.
- Authors: NASA's Scientific Visualization Studio, Ernie Wright (USRA) and Noah Petro (NASA/GSFC).
- Terms: [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/). NASA says that its media, texture maps included, are generally not subject to copyright in the United States, and that web pages may use them to educate or inform. The page must name NASA as the source. It must not say or suggest that NASA endorses the site.
- Used for: the moon over the city, only in `/office-next`. The files go to `design/office/next/assets/nasa-svs-4720/` (gitignored; the colour map is `lroc_color_4k.tif` there). `design/office/next/sky_pictures.py` lights the moon from its own angle and writes `static/models/world/sky/moon.webp` (768 x 768 px, 78,984 bytes).
- The credits page of `/office-next` names NASA as the source, in a list of its own.

## U.S. Geological Survey (public domain, credit asked)

- Terrain data (3DEP, SRTM, GMTED2010), for the outlines of the mountains behind the Strip, only in `/office-next`. `src/components/OfficeWorld/outside/mountains.ts` holds the outlines as numbers. No map file ships.
- The credits page of `/office-next` carries the line that the source asks for: "3DEP, SRTM and GMTED2010 terrain data courtesy of the U.S. Geological Survey."

## Code that follows someone else's, only in `/office-next`

- FidelityFX Super Resolution 1, EASU. Copyright (c) 2021 Advanced Micro Devices, Inc., [MIT licence](https://github.com/GPUOpen-Effects/FidelityFX-FSR/blob/master/license.txt). `src/components/OfficeWorld/render/enlarge.ts` is a new version of it for WebGPU and WebGL2.
- FXAA 3.11. Copyright (c) 2014-2015, NVIDIA CORPORATION, BSD 3-Clause licence. `src/components/OfficeWorld/render/edges.ts` follows its method. NVIDIA's repository is gone; a copy is [in the Internet Archive](https://archive.org/details/nvidiagame-works-graphics-samples-master), and the npm package `@cesium/engine` ships the file with its licence text.
- The credits page of `/office-next` names both.

## The Las Vegas Strip outside `/office-next`

- Code in `src/components/OfficeWorld/outside/` draws every building. No model, photo or map file of another party ships, and no hotel is named.
- The Welcome sign shows the words and the shape of the real sign (Betty Willis, 1959; she left the design free to use) and the five letters of its maker. The letters are drawn in code; the maker's logo is not used.
- The credits page says that the city is an invented arrangement, and that the page is not connected with any place shown.

## Third-party art (not CC, kept by Fadee's decision)

- Betrayal at House on the Hill (2nd Edition) box art. It is a trademark and copyright of Avalon Hill (Hasbro). It has no Creative Commons licence. Fadee owns the 2nd edition and decided to keep the mark; the shelf uses the 2nd-edition cover to match the 2nd-edition haunts.
- Publisher: Avalon Hill, a Hasbro brand. Date: 2026-12-17.
- Source page: https://instructions.hasbro.com/en-us/instruction/avalon-hill-betrayal-at-house-on-the-hill-second-edition-cooperative-board-game
- Image: https://www.hasbro.com/common/productimages/en_US/8450F69A05BE4BB28146EBCE86E4C868/b469c6daed09e4d0de30cdf55538d1eed689be9e.jpg (1000 x 1000 px, 3D box shot).
- `make_textures.py` downloads it to `assets/betrayal/box_front_2nd.jpg` (gitignored), warps the front face (`BETRAYAL_FACE` quad) to `textures/betrayal_lid.png`, and crops the title onto a dark band for `textures/betrayal_side.png`.
- The `/office/credits` page names it as third-party trademark art.

- Betrayal at House on the Hill (2nd Edition) room tiles art: Master Bedroom, Larder and the tile back. It is a trademark and copyright of Avalon Hill (Hasbro). It has no Creative Commons licence. Fadee owns the 2nd edition and decided to show the real tiles. Only `/office-next` uses it.
- Publisher: Avalon Hill, a Hasbro brand. Date: 2026-12-24.
- Source: https://media.wizards.com/2015/rules/betrayal_rules.pdf (the publisher's rulebook print file, 24 pages). Page 8 has the Master Bedroom (496 px) and the Larder (495 px). Page 6 has the back (496 px).
- `design/office/next/parts/room_tiles.py` downloads it to `design/office/next/assets/betrayal-tiles/` (gitignored) and writes `design/office/next/textures/tiles/room_tiles.png`.
- Size: a real tile is 7.6 cm. It is modelled at 8.6 cm, because the box on the shelf is 1.14 times its real size.
- The credits page names it as third-party trademark art.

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

### Books on the shelf of `/office-next`

Real covers and spines, in the same way as the board games: Fadee owns or read these books and decided to show them as they are. The covers and spines are copyrights and trademarks of the holders named here. They have no Creative Commons licence. `design/office/next/books/<id>.json` holds every source, the size of the book and what is not confirmed; the textures are `design/office/next/textures/books/<id>_front.png` and `<id>_spine.png`. "Rebuilt" means that no publisher or retailer shows the real spine, so it is made from the cover's own colours, lettering and logo. `/office-next/credits` lists all of them (`TRADEMARK_ART` in `src/data/office-credits.ts`).

| Book | Edition | Rights holder | Cover | Spine |
|---|---|---|---|---|
| Atomic Habits | US hardcover, first published October 16, 2018, with the jacket the publisher shows now, ISBN 9780735211292 | Penguin Random House LLC (Avery) | [page](https://www.penguinrandomhouse.com/books/543993/atomic-habits-by-james-clear/), [image](https://images.penguinrandomhouse.com/cover/d/9780735211292), 2026-12-24 | [photo](https://www.penguin.com/wp-content/uploads/2021/06/Averystack_website_banner_25.jpg) |
| An Elegant Puzzle | US hardcover, first published May 20, 2019, ISBN 9781732265189 | Stripe Press (Stripe, Inc.) | [page](https://bookshop.org/book/9781732265189), [image](https://images-us.bookshop.org/ingram/9781732265189.jpg), 2026-12-24 | [photo](https://stripe.press/images/covers/AEP/foil.png) |
| How to Win Friends & Influence People | US trade paperback, first issued October 1, 1998, in the updated printing the publisher shows now, ISBN 9780671027032 | Simon & Schuster, LLC (Gallery Books) | [page](https://www.simonandschuster.com/books/How-to-Win-Friends-and-Influence-People/Dale-Carnegie/9780671027032), [image](https://d28hgpri8am2if.cloudfront.net/book_images/onix/cvr9780671027032/how-to-win-friends-and-influence-people-9780671027032_hr.jpg), 2026-12-24 | rebuilt |
| Ready Player One | US trade paperback, first issued June 5, 2012, with the cover the publisher shows now, ISBN 9780307887443 | Penguin Random House LLC (Ballantine Books) | [page](https://www.penguinrandomhouse.com/books/209887/ready-player-one-by-ernest-cline/), [image](https://images.penguinrandomhouse.com/cover/d/9780307887443), 2026-12-24 | rebuilt |
| The Myth of the Goddess | US paperback, 1993 (first published 1991), ISBN 9780140192926 | Penguin Random House LLC (Penguin Books) | [page](https://www.penguinrandomhouse.com/books/324413/the-myth-of-the-goddess-by-jules-cashford/), [image](https://images.penguinrandomhouse.com/cover/d/9780140192926), 2026-12-24 | rebuilt |
| World Mythology | Third Edition, US paperback, ISBN 9780844259666 | McGraw-Hill (NTC Publishing Group) | [page](https://www.amazon.com/dp/0844259667), [image](https://m.media-amazon.com/images/P/0844259667.01._SCRM_SL2000_.jpg), 2026-12-24 | rebuilt |
| Your Money or Your Life | US paperback, fully revised and updated for 2018, foreword by Mr. Money Mustache, ISBN 9780143115762 | Penguin Random House LLC (Penguin Books) | [page](https://www.amazon.com/dp/0143115766), [image](https://m.media-amazon.com/images/P/0143115766.01._SCRM_SL2000_.jpg), 2026-12-24 | rebuilt |
| Zero to One | US hardcover, first published September 16, 2014, ISBN 9780804139298 | Penguin Random House LLC (Crown Currency) | [page](https://www.penguinrandomhouse.com/books/234730/zero-to-one-by-peter-thiel-with-blake-masters/), [image](https://images.penguinrandomhouse.com/cover/d/9780804139298), 2026-12-24 | rebuilt |
| Steins;Gate Volume 1 | English paperback, first published November 10, 2015, ISBN 9781927925508 | Yomi Sarachi; 5pb. Inc. / Nitroplus; UDON Entertainment (English edition) | [page](https://www.amazon.ca/Steins-Gate-1-5pb/dp/1927925509), [image](https://images-na.ssl-images-amazon.com/images/P/1927925509.01._SCRM_SL1500_.jpg), 2026-12-24 | rebuilt |
| Gurren Lagann Art Works | English paperback, first published May 6, 2014, ISBN 9781927925072 | GAINAX; UDON Entertainment (English edition) | [page](https://www.amazon.com/Gurren-Lagann-Art-Works-GAINAX/dp/192792507X), [image](https://images-na.ssl-images-amazon.com/images/P/192792507X.01._SCRM_SL1500_.jpg), 2026-12-24 | rebuilt |
| Log Horizon, Vol. 1 (manga) | US paperback, first published March 31, 2015, ISBN 9780316383066 | Kazuhiro Hara, Mamare Touno / Yen Press | [page](https://yenpress.com/titles/9780316383066-log-horizon-vol-1-manga), [image](https://www.hachettebookgroup.com/wp-content/uploads/2017/06/9780316383066.jpg), 2026-12-24 | rebuilt |
| Parasyte 1 | US paperback, first published July 26, 2011, ISBN 9781612620732 | Hitoshi Iwaaki / Kodansha | [page](https://www.penguinrandomhouse.com/books/643085/parasyte-1-by-hitoshi-iwaaki/9781612620732/), [image](https://images.penguinrandomhouse.com/cover/d/9781612620732), 2026-12-24 | rebuilt |

### Video still in the On Air corner of `/office-next`

- Still of the video "Advance with Arkus: Fadee Kannah | How does your phone know the time?". Rights holder: the channel ArkusNexus (https://www.youtube.com/@Arkusnexus). Its page names no Creative Commons licence. Date: 2026-12-24.
- Source page: https://www.youtube.com/watch?v=QhwqGWq72rc
- Image: https://i.ytimg.com/vi/QhwqGWq72rc/maxresdefault.jpg (1280 x 720 px, the largest that exists), kept as `design/office/next/textures/onair/video-still.jpg`.
- `parts/back_textures.py` writes the title, the channel, a play mark and the length into the black bars of the still, and packs it into `textures/back/prints.png`.
- The credits page names it as third-party art.

### Card of the Startup Week talk in the On Air corner of `/office-next`

- `docs/Talks/San Diego Start Up Week 2019/cover.png` (1800 x 945 px): the event's own card for Fadee Kannah's talk, with his portrait, made by the event's app (Whova). It is already on the talk's page of this site.
- `python design/office/next/parts/back_textures.py card` makes two pictures of the whole card: `static/img/showcase/talk-startup-week-2019.webp` for the panel, and `design/office/next/textures/onair/startup-week-print.png`, with the white of paper, for the frame. The frame has the shape of the card (`CARD` in `parts/back_stage.py`).
- The name and the rocket logo of San Diego Startup Week on it belong to the organizer, Startup San Diego (https://sandiegostartupweek.org/). No Creative Commons licence is named. Date: 2026-12-25. The credits page names them as third-party art.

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
- On Air video: "Advance with Arkus: Fadee Kannah | How does your phone know the time?" by ArkusNexus, https://www.youtube.com/watch?v=QhwqGWq72rc. The panel embeds `https://www.youtube-nocookie.com/embed/QhwqGWq72rc?autoplay=1&rel=0`; YouTube oEmbed confirmed the video is embeddable.

## Made in this repo

These are modelled or drawn by the scripts here, not premade:

- Room, window, desk, credenza, frames, pinboard, calendar, LED bar, binders, oak-and-brass globe bookend, card stand, lanyard strap and badge: `build_office.py`.
- Printed art (frames, badge, calendar, clock face, globe map, binders, screens): `make_textures.py`. The frames, badge and screens use the site's own images. The board-game box atlases use the third-party art above.
- Studio Display style monitor, headphone arc stand, acrylic Pi easel, Dragon Ball stars and stand, the badge clip (steel crimp and low-profile J-hook), and the board-game box meshes: `props.py`.

- The travertine of the balcony of `/office-next`: `design/office/next/parts/balcony_stone.py` draws its colour, normals and roughness.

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
