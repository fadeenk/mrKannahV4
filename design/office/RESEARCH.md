# `/office` 3D studio: research and recommendation

Research date: 2026-12-15. Read-only: no repo or vault file changed.

> **Status, 2026-12-22:** This research covers the first office, which is deleted. The rebuilt scene in `design/office/v2/` now serves `/office`.
> The Plain view is removed: the "Mr. Kannah" pill and the no-WebGL card link to the main site. Ignore the advice below to keep it.
> Paths such as `build_studio.py`, `gen_textures.py` and `OfficeDiegetic/` exist only in git history.

## Summary (10 lines)

1. **Recommended pipeline:** a human-directed Blender scene, baked lighting for the static room, realtime lighting for the moving props, and React Three Fiber for the runtime.
2. **Assets:** an agent builds the room shell and simple furniture in Blender. CC0 library models, image-to-3D models (Rodin Gen-2.5, Tripo H3.5 or Meshy 7.5) or a hired artist supply the complex props. A human cleans each prop.
3. **Lighting:** bake only diffuse light (GI and AO) to a second UV set, in several atlases, once per day, golden-hour and night mode. Multiply the bake by tiled PBR textures and blend the modes in one shader. An env map lights the moving objects. One LED and monitor light map adds the mint glow, with selective bloom.
4. **Interactions:** drei `CameraControls` for zone zoom, R3F pointer events on real meshes, cards and badge as real meshes with textures (Rapier for the lanyard). Use drei `<Html transform occlude="blending">` only for the iMac OS and Cal.com, mounted while that zone is focused.
5. **Delivery:** gltf-transform with meshopt and KTX2 (UASTC for text and lightmaps, ETC1S for the rest), quality tiers, a poster image and the existing Plain view as fallback.
6. **Fidelity gate:** match the Blender camera to the concept with fSpy. At every phase, compare concept, Blender render and browser screenshot side by side from the same camera.
7. **Main cause of the flicker (confirmed):** a feedback loop. Leaving the canvas for a hotspot or CSS3D panel resets the parallax, so the camera swings and the target moves away from the pointer (`OfficeScene/index.tsx:1383-1386`, `:1501`, `:1515`; `styles.module.css:50-54`).
8. **More flicker causes:** sub-pixel planks, gaps and ticks shimmer under a camera that never stops (`build_studio.py:581`). Wall tops overlap in the same plane (`:529-530`, `:591`, `:593`). Decals sit 1–2 mm in front of their backing with `near=0.05` (`:787-789`). Panels pop and colours switch in one frame (`index.tsx:1551-1556`, `:1447`, `:1452`).
9. **Main cause of the low detail (measured):** one 2048 px lightmap covers the whole room, and 75% of it is black (day; 89% at night). That gives about 53 px per metre of wall. The bake is a COMBINED bake, 8-bit, saved through AgX, so reflections are frozen and highlights clip (`build_studio.py:1134-1189`).
10. **Weak interactions:** clicks hit invisible boxes, not real meshes (`index.tsx:983-995`). The camera only lerps between fixed presets. Cards and badge are flat DOM panels over the canvas, and the 3D objects under them barely move (`index.tsx:1536`, `:1564-1574`).

---

## Contents

1. Why the current build fails (audit)
2. Asset creation
3. Lighting that matches the renders in real time
4. Interactions and diegetic UI
5. Performance and delivery
6. Exemplars
7. Recommended pipeline, step by step
8. Open decisions for Fadee
9. Not checked
10. Sources

---

## 1. Why the current build fails (audit)

**Method:** A sub-agent read `build_studio.py`, `gen_textures.py`, `OfficeScene/` and `OfficeDiegetic/` on `main` (`3ef2823`) and parsed the GLB. I re-read the key lines myself and re-measured the lightmaps with Pillow. Nobody ran the page in a browser, so I saw no live flicker. Each finding below is grounded in code or measurement.

### 1.1 Measured state

| Item | Value | Evidence |
| --- | --- | --- |
| GLB | 830 KB, 32 meshes, ~44.7k triangles, 22 materials, 15 textures, Draco + WebP | GLB JSON parse |
| Room mesh | One joined mesh `StudioRoom_Baked` (~26.5k tris); its lightmap UV is TEXCOORD_0; no primitive has TEXCOORD_1 | GLB parse |
| Lightmaps | Day and night 2048×2048 WebP. Pixels below 8/255: **75.2% day, 89.0% night** | My Pillow measurement |
| Texel density | Back wall ~225 px across 4.24 m ≈ **53 px/m (~1.9 cm per texel)** | Atlas crop by the audit agent |
| Bake | COMBINED, 128/224 samples, margin 6 px EXTEND, 8-bit image, saved with `save_render` (AgX Punchy) | `build_studio.py:1140-1189` |
| Camera | `PerspectiveCamera(25.5, 16/9, 0.05, 60)`, overview ~13 m from the room | `index.tsx:846` |
| Renderer | antialias, alpha, `NoToneMapping`, sRGB output, DPR ≤ 2, no shadow map, no `polygonOffset` | `index.tsx:828-841` |
| Art textures | Frames 320 px wide, monitor 640×360, lanyard 256×384 | GLB parse |

### 1.2 Flicker, ranked by likelihood

1. **The camera hunts when the pointer reaches a hotspot or CSS3D panel (confirmed by code).**
   - The parallax follows the pointer every frame: `spherical.theta += dragYaw + parallaxX * 0.05` (`index.tsx:1501`). In zoomed views: `desiredPos.x += parallaxX * 0.025` (`:1515`).
   - The CSS3D layer (`z-index: 4`) and the hotspots (`pointer-events: auto`) sit above the canvas (`OfficeScene/styles.module.css:50-54`, `:131`).
   - When the pointer enters them, the canvas gets `pointerleave`, which zeroes the parallax (`index.tsx:1383-1386`).
   - The camera then swings back, the button moves out from under the pointer, the canvas gets the pointer again, and the loop repeats. This is the most likely "flicker" Fadee saw.
2. **Sub-pixel geometry shimmers under a camera that never stops (likely).**
   - Floor planks are `blen - 0.004` by `row_w - 0.004` (`build_studio.py:581`), which leaves 4 mm gaps over a slab 2.5 cm below.
   - Keyboard rows, 6 mm clock ticks and window mullions are also thinner than one pixel. At ~13 m with a 25.5° FOV, one pixel is ~6.6 mm.
   - MSAA cannot keep sub-pixel lines stable while the parallax moves the camera on every frame.
3. **Coplanar faces at the wall tops (confirmed by geometry).** The left plaster strips end at z 3.58 (`build_studio.py:529-530`). `BackWall_Plaster` and `BackWall_Outer` also end at z 3.58 (`:591`, `:593`). Their top faces overlap in small patches inside one joined mesh, which is classic z-fighting.
4. **Decals are 1–2 mm in front of their backing (marginal).**
   - Frame art sits at y 1.898, the front face of the mat at 1.900 (`build_studio.py:787-789`). Similar 1–2 mm gaps exist for the calendar, the screen on the chassis, the folder art and the lanyard art (`:823-824`, `:662-664`, `:635-636`, `:831-832`).
   - With a 24-bit depth buffer, near 0.05 and an object 13 m away, one depth step is z²/(near·2²⁴) ≈ 0.2 mm. Draco position quantisation adds ~0.27 mm (exporter default, not set in the script).
   - So a 1–2 mm offset is only about 5–10 depth steps: it can fight at grazing angles. A near plane of 0.5–1 m would give 10–20× more precision.
5. **Panels pop in and colours snap (confirmed by code).** Panels show and hide with `monitorCss.visible = …` (`index.tsx:1551-1556`), which CSS3DRenderer turns into `display:none`. The `.css3dHidden` opacity transition exists but nothing uses it (`styles.module.css:58-66`). The sun colour switches at `currentGolden > 0.3` (`index.tsx:1447`), and the window glass at `currentNight > 0.5` (`:1452-1453`).
6. **Lightmap halos and shimmer at a distance (likely).** The bake uses a 6 px EXTEND margin (`build_studio.py:1155-1156`), and 75% of the atlas is black. Bilinear filtering and mipmaps pull black from hidden texels into visible edges. This gives dark halos where frames, the clock and the calendar meet the wall, and it changes as mip levels change. Blender's "Adjacent Faces" margin type exists to reduce this ([Blender commit](https://developer.blender.org/rB449db0ab1e3); [manual](https://docs.blender.org/manual/en/5.0/render/cycles/baking.html)).
7. **Ruled out:**
   - Shadow acne: there are no realtime shadows.
   - Desync between CSS3D and WebGL: both render in the same frame with the same camera pose (`index.tsx:1758-1761`).
   - Per-frame material creation and pixel-ratio changes.
   - Transparent sorting: all transparent materials use `depthWrite:false`.
   - Lightmap `colorSpace` and `flipY`: they are correct.

### 1.3 Low detail and quality

1. **The lightmap is too coarse (measured).**
   - One 2048² atlas also holds faces nobody sees: the slab underside, plank bottoms, wall backs and timber cores (`build_studio.py:1064-1134`).
   - At the Showcase zoom, a texel covers ~15 screen pixels, so close-ups blur.
2. **The COMBINED bake is a poor fit for the web (confirmed).**
   - `bake(type="COMBINED")` (`:1184`) freezes glossy and metal reflections from one viewpoint (metallic 0.65–0.9 at `:373-375`, `:479`).
   - It writes an 8-bit buffer (`images.new(..., alpha=False)`, `:1169`), so highlights clip before `save_render` applies AgX.
   - Noise-texture detail at scales 95–180 (`:270`, `:362`, `:394`) is far finer than 1.9 cm per texel, so it vanishes.
   - Whether `use_denoising` (`:1149`) applies to bakes was not checked in this Blender version. Earlier Cycles did not denoise bakes.
3. **Primitive shapes (confirmed).** Everything is a beveled `create_cube` or cone (`:130-208`), and the plank bevels are removed (`:1100`). The bonsai is 640 icospheres at subdivision 1 with flat vertex colours (`:748`). The concept has a real iMac, headphones, a DJ deck, a Pi board and a sculpted bonsai.
4. **Moving objects do not match the baked room (confirmed).**
   - They use glTF `MeshStandardMaterial` lit by a hemisphere light and a directional light (`index.tsx:925-929`). They have no env map and no tone mapping, while the room carries AgX colour.
   - Art quads use flat `MeshBasicMaterial` with a hand-picked tint (`:1226-1229`).
   - The movable props (ball, cards, die, orb) were not hidden during the bake (`build_studio.py:1162-1189`). So their shadows are baked into the floor and stay behind when the ball rolls.
5. **Text is unreadable (confirmed).** `gen_textures.py:19` calls `d.text(...)` without a font, so Pillow uses its tiny default bitmap font. The frame art is only 320 px wide.

### 1.4 Weak interactions

1. **Picking hits invisible boxes (confirmed).** Clicks raycast against hand-placed `BoxGeometry` colliders (`index.tsx:983-995`). The room meshes are not in the target list, so a box behind a wall can still take the click.
2. **The camera only moves between fixed presets (confirmed).** It uses two exponential lerps, one for position and one for target (`:1519-1522`), with no eased path. It has no wheel or pinch zoom. Drag is clamped to ±0.36 rad and works only in the overview (`:1315-1324`).
3. **Cards and dossiers are DOM panels, not objects (confirmed).** A DOM panel turns to face the camera and flies to `inspectPos` (`:1564-1574`). The real 3D card lifts only 6.5 cm (`:1536`).
4. **The badge flip runs in its own CSS perspective (confirmed).** It uses `perspective:1200px` with `rotateY(180deg)` (`OfficeDiegetic/styles.module.css:520-561`). The scene camera does not drive it, and the panel floats 4 cm in front of the 3D badge (`index.tsx:886-888`).
5. **CSS3D always draws over WebGL (confirmed).** Nothing in the scene can hide it, so it stays visible during camera glides (`styles.module.css:53`). The three.js docs state that CSS3DRenderer cannot use three.js materials or geometry, and that it supports only 100% browser zoom ([CSS3DRenderer docs](https://threejs.org/docs/pages/CSS3DRenderer.html)).
6. **Mobile (speculative).** The drag code reads `e.movementX` (`index.tsx:1316`), which some browsers report as 0 for touch. There is no hover state on touch.

**Root cause, in one line:** the fault is in the pipeline, not in any one bug. A single coarse COMBINED bake of primitive geometry, plus a DOM layer that pretends to be 3D, cannot reach the concept's look, however well each piece is tuned.

---

## 2. Asset creation

The concept look comes mostly from **lighting and materials**: soft window GI, contact AO, bevel highlights, oak grain and plaster. Only a few hero props need complex geometry: the iMac, keyboard, headphones, DJ deck, Pi board, bonsai, clock, lanyard clip, Dragon Ball and soccer ball. So the best route mixes sources by object type.

| Route | Detail vs renders | Real-time fitness (topology, UVs) | Licence | Cost (checked 2026-12-15) | How well an agent drives it |
| --- | --- | --- | --- | --- | --- |
| **Agent procedural modelling in Blender** (Python via Blender MCP) | Good for boxes: walls, desk, credenza, frames, shelf, stand, pinboard. Poor for organic or product shapes (the current build shows this) | Clean if the script adds bevels, weighted normals and planned UVs | Yours | Agent time only | **Good** for the hard-surface shell, **poor** for hero props and art direction. It cannot judge its own render. |
| **Hand or artist modelling** | Highest. An artist matches the concept and makes the call on taste | Best: game-ready topology, UV0 for materials, UV1 for the lightmap | Work-for-hire: you own it | Freelance cost: not checked (my estimate is $1.5k–5k for this prop list) | **Poor:** needs a human. An agent can write the brief and review renders. |
| **Image-to-3D: Rodin Gen-2.5** (Hyper3D) | Reviewers rate it highest on geometric detail ([3daistudio comparison](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/best-image-to-3d-tools-2026), third party) | Creator plan has Smart Low-Poly, baked normals and multi-image input. Business has "High-Poly Quads" | Paid plans: "Unlimited export and any use" | Creator $30/mo, Business $120/mo; direct credits $1.50 ([pricing](https://hyper3d.ai/pricing?lang=en)). About $0.40 per run on fal.ai ([fal](https://fal.ai/models/fal-ai/hyper3d/rodin/v2.5)) | **Good:** has an API, and Blender MCP calls it directly ([blender-mcp](https://github.com/ahujasid/blender-mcp)) |
| **Image-to-3D: Tripo H3.5 / P2** | Fast; reviewers note clean topology | Quad mesh (+$0.05), Smart Low-poly (+$0.10), parts and segmentation. P2 quads 48–25,000 | Paid: "generally have all rights" in outputs. Free: Tripo keeps rights ([terms](https://developers.tripo3d.ai/en/terms)) | Pay-as-you-go: H3.5 $0.30–0.40 per image-to-3D, P2 $1.00–1.10 ([API pricing](https://developers.tripo3d.ai/en/pricing)) | **Good:** REST API, parts output |
| **Image-to-3D: Meshy 7.5** | Reviewers rate it the best all-rounder and strong on textures | `topology: quad`, `target_polycount`, `add_low_poly`, PBR (metal, rough, normal) at 2K–8K, multi-view input on Pro and up | Free: CC BY 4.0. Paid: private, customer-owned | Pro $20/mo for 1,000 credits; image-to-3D costs 20–35 credits ([pricing](https://www.meshy.ai/pricing), [API pricing](https://docs.meshy.ai/en/api/pricing)) | **Good:** API (v2) |
| **TRELLIS.2** (Microsoft, open) | High; PBR GLB with 4096 textures | No quad or low-poly option: you remesh it yourself | MIT (deps have their own NVIDIA licences) | Free, but needs ≥24 GB VRAM, tested on Linux A100/H100 only ([repo](https://github.com/microsoft/TRELLIS.2)) | Medium: local Python only, no API |
| **Hunyuan3D-2.1** (Tencent, open weights) | High, with PBR | Not documented | Community licence: **excluded in the EU, UK and South Korea**; >1M MAU needs a Tencent licence ([LICENSE](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE)) | Free; ~29 GB VRAM for shape + paint | Medium. A newer open release (3.x) was **not found**. |
| **Asset libraries** | Good for generic props: plant, headphones, clock, ball, keyboard. Rarely an exact match | Usually game-ready | **Poly Haven:** CC0, redistribution allowed ([licence](https://polyhaven.com/license)). **BlenderKit:** Royalty Free or CC0 per asset; Full plan ~$9/mo ([licences](https://www.blenderkit.com/docs/licenses/), [pricing](https://www.blenderkit.com/plans/pricing)). **Megascans:** free on Fab since Nov 2026 under the Fab Standard License, any engine ([CG Channel](https://cgchannel.com/2026/11/epic-has-made-megascans-free-again-for-good-this-time)). **Sketchfab Standard:** bans access "as a stand-alone file" and any downloadable or extractable use (§2.2(b),(h)) ([licences](https://sketchfab.com/licenses)) | Free to cheap | **Good:** Blender MCP fetches Poly Haven and Sketchfab models ([blender-mcp](https://github.com/ahujasid/blender-mcp)) |
| **Gaussian splats** (e.g. SAM 3D Objects → `.ply`, World Labs Marble export, Spark renderer) | Photo-real for static views | **Unfit here:** no relighting, so day/night does not work. Spark says recolouring and relighting techniques are still to come ([Spark overview](https://sparkjs.dev/docs/overview/)). Splats are transparent and sorted back-to-front, with a phone budget of 1–3M splats ([Spark performance](https://sparkjs.dev/docs/performance/)). They do not work with lightmaps, raycast picking or diegetic surfaces | SAM licence ([repo](https://github.com/facebookresearch/sam-3d-objects)); Spark MIT ([repo](https://github.com/sparkjsdev/spark)) | Marble export needs a paid plan ([docs](https://docs.worldlabs.ai/marble/export/gaussian-splat)) | Medium; still the wrong tool |

**Licence warning for the web:** a GLB served to browsers can be downloaded. The Sketchfab Standard licence forbids this outright (§2.2(b), (h), and §2.7 requires terms that ban republishing). Fab's summary forbids "standalone" redistribution, and its binding EULA text was not read. **Prefer CC0, your own generated output (paid tier) or commissioned work** for everything that ships in the GLB.

**Brand and IP note (not legal advice):** the concept includes an Apple iMac with its logo, the *Betrayal at House on the Hill* box art and a Dragon Ball. These are third-party marks or art. The current build already uses the Betrayal cover texture. Section 8 lists this as a decision for Fadee.

**Image-to-3D in practice:** feed each generator a clean, single-object crop on a plain background, ideally with 2–4 views (Meshy multi-view, Rodin multi-image). Ask for quad or low-poly output at a set face count, then bring it into Blender for a fix-up pass: scale, pivots, decimate, a second UV set for the lightmap, and material clean-up.

---

## 3. Lighting that matches the renders in real time

### 3.1 Options

| Approach | Matches the concept? | Day/night | Moving objects | Cost at runtime |
| --- | --- | --- | --- | --- |
| **Fully baked** (Cycles bake to textures, unlit material) | Yes, for static parts: this is how most room portfolios get the look (§6) | Swap or blend several bakes | No: their light and shadow are wrong | Cheapest |
| **Fully realtime** (PBR, env map, shadow maps, SSAO) | Hard: no true GI. Soft window bounce and corner AO need tricks | Easy: change the lights | Yes | Highest, and risky on phones |
| **Hybrid (recommended)** | Yes: baked GI and AO for the static shell, realtime light for movers and accents | Blend 2–3 bakes in one shader; realtime parts follow the same `uNightMix` | Yes | Low to medium |
| **Browser path tracing** (three-gpu-pathtracer) | Yes, once converged | n/a | Progressive: it converges over many frames. The WebGPU path tracer is "not yet stable" ([README](https://github.com/gkjohnson/three-gpu-pathtracer)) | Too slow for an interactive scene; at most a "photo mode" |

### 3.2 How to bake (fixes the current faults)

- **Bake lighting, not colour.** Bake a *diffuse lighting* pass (direct + indirect, colour off) or an irradiance-style lightmap to a **second UV set (UV1)**. Then multiply it in three.js with *tiled* albedo, roughness and normal textures on UV0. Light is low-frequency, so a modest lightmap is enough. Close-up detail (oak grain, plaster, paper) comes from the tiled textures, which do not depend on lightmap size.
  - `MeshStandardMaterial.lightMap` uses a separate UV channel. Bruno Simon's room uses fully baked colour instead, and that works only because his camera never gets close (§6).
  - Not checked in the docs: the exact property name for the lightMap UV channel in r187.
- **Several atlases, no hidden faces.** Delete or exclude faces nobody sees. Questopia cut its model from 18 MB to 3 MB this way ([README](https://github.com/glintonliao/questopia)), and Brice Deguigne exports only camera-facing faces ([Codrops](https://tympanus.net/codrops/?p=126514)).
  - Split the bake: walls and floor, desk and credenza, frames and wall props.
  - Aim for an even texel density, sized to the closest zoom on each atlas.
- **Margins:** use the "Adjacent Faces" margin type with 8–16 px for 2048 maps, and pad islands by at least the same amount ([manual](https://docs.blender.org/manual/en/5.0/render/cycles/baking.html)).
- **Precision and denoising:** bake to 32-bit float (EXR), denoise the baked image (compositor or OIDN), then encode. Andrew Woan baked to 32-bit float Linear Rec.709 EXR, then converted ([Codrops](https://tympanus.net/codrops/2025/04/08/3d-world-in-the-browser-with-blender-and-three-js/), partly from a summary).
- **Hide the movers during the bake** (ball, cards, folder cover, die, orb, lanyard). Give them realtime contact shadows instead.
- **Reflective items stay realtime:** monitor glass, metal, the Dragon Ball and the badge use `MeshStandard` or `MeshPhysical` with an env map.

### 3.3 Day, golden hour and night without flicker or seams

- **Use one mesh and one shader that blends the bakes.** Bruno Simon's *My Room in 3D* bakes `bakedDay`, `bakedNight` and `bakedNeutral`, then mixes them in the fragment shader ([fragment.glsl](https://raw.githubusercontent.com/brunosimon/my-room-in-3d/main/src/Experience/shaders/baked/fragment.glsl)):

  ```glsl
  mix(mix(day, night, uNightMix), neutral, uNeutralMix)
  ```

  Questopia does the same with `uNightMix` ([README](https://github.com/glintonliao/questopia)). All modes share the same UV1 layout and texture size, so they cannot seam against each other. No second overlapping mesh exists, so they cannot z-fight.
- **Animate every value continuously.** Sun colour, window glass, LED intensity and env-map intensity all follow the same `uNightMix` and `uGoldenMix`, with no threshold `if`s. This removes the current snaps at `index.tsx:1447` and `:1452`.
- **Emissive accents through a light-map channel.** Bruno Simon's room adds the glow from the TV, desk lamp and PC with one `lightMap.jpg`: R, G and B each hold one source, tinted and scaled by uniforms, then blended with "lighten" ([fragment.glsl](https://raw.githubusercontent.com/brunosimon/my-room-in-3d/main/src/Experience/shaders/baked/fragment.glsl)). Do this for the **mint #25c2a0 LED bar** (R) and the **monitor backlight** (G), so night mode can pulse or dim them live.
- **Bloom:** apply bloom only to emissive values above 1. This needs a half-float output buffer: `outputBufferType = HalfFloatType` for HDR with tone mapping ([WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html)). In R3F, use `@react-three/postprocessing` `Bloom` with a luminance threshold ([react-postprocessing](https://github.com/pmndrs/react-postprocessing)).
- **Colour management:** choose one chain and keep it end to end.
  - Option A (simplest): bake through AgX into sRGB textures, set `toneMapped:false` on baked materials, and render with `NoToneMapping`. This is today's setup.
  - Option B (more accurate): bake linear, use `renderer.toneMapping = AgXToneMapping` (a listed WebGLRenderer value), and tone-map the movers the same way ([WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html)). This makes baked and realtime objects match, which they do not today.
  - Whether three.js AgX matches Blender's AgX "Punchy" look was **not checked**. The side-by-side gate (§7) catches any drift.

### 3.4 Realtime pieces (drei, postprocessing, WebGPU)

- **Env map for the movers:** drei `<Environment>` with `<Lightformer>` shapes (rect, circle, ring area lights) builds a matching studio light without a CDN. drei warns that `preset` "is not meant to be used in production" ([Environment](https://drei.docs.pmnd.rs/staging/environment), [Lightformer](https://drei.docs.pmnd.rs/staging/lightformer)). Make one env per mode and cross-fade `environmentIntensity`.
- **Contact shadows under moving props:** `ContactShadows` is "rather expensive". Use `frames={1}` for static objects, and re-render only while the ball moves ([ContactShadows](https://drei.docs.pmnd.rs/staging/contact-shadows)).
- **Other shadow tools:** `AccumulativeShadows` with `RandomizedLight` gives soft planar shadows with "zero performance impact" after accumulation, but only on a Y-up plane ([docs](https://drei.docs.pmnd.rs/staging/accumulative-shadows)). It is less useful once the floor is baked. `BakeShadows` freezes the shadow map after one update ([docs](https://drei.docs.pmnd.rs/performances/bake-shadows)). If a realtime sun shadow is used, fit its shadow camera tightly to the desk area, and set `bias` and `normalBias` to avoid acne.
- **SSAO / N8AO:** not needed on the baked shell. If movers need AO: N8AO is CC0, works with postprocessing, has a `halfRes` option ("generally 2x-4x" faster), needs WebGL 2 and is "not yet compatible with WebGPU" ([n8ao](https://github.com/N8python/n8ao)).
- **Glass:** `MeshTransmissionMaterial` costs "an additional render pass" ([docs](https://drei.docs.pmnd.rs/shaders/mesh-transmission-material)). Use it only on the zoomed Dragon Ball or badge, at low `samples` and `resolution`, or fake the glass with `MeshPhysicalMaterial` and an env map.
- **In-browser baking (`@react-three/lightmap`):** its README still lists "proper denoising" as a wish ([repo](https://github.com/pmndrs/react-three-lightmap)). Not worth it next to a Cycles bake.
- **WebGPU and TSL:**
  - three.js r187 is the latest release, dated 30 Oct ([release](https://github.com/mrdoob/three.js/releases/tag/r187)). Bruno Simon's 2025 folio runs on WebGPU when the browser supports it, through TSL ([Awwwards case study](https://www.awwwards.com/brunos-portfolio-case-study.html)).
  - **Recommendation: stay on `WebGLRenderer` for this build.** N8AO, react-postprocessing and drei `Html` blending all target WebGL. A baked scene gains little from WebGPU.
  - `WebGLRenderer.setNodesHandler()` lets you write TSL materials now, "to prepare for migration" ([docs](https://threejs.org/docs/pages/WebGLRenderer.html)).
- **Depth precision:** set near/far tight, e.g. near 0.5–1 and far 40 for the overview. Lower `near` only for the close-up zones. Optionally, `reversedDepthBuffer: true` (needs `EXT_clip_control`) gives better precision than the logarithmic buffer, and the logarithmic buffer is ignored when it is on ([WebGLRenderer docs](https://threejs.org/docs/pages/WebGLRenderer.html)). Recent releases fixed several bugs in it (r186, r187) ([r187 notes](https://github.com/mrdoob/three.js/releases/tag/r187)), so test it on Safari.

---

## 4. Interactions and diegetic UI

### 4.1 Camera into zones

- **drei `CameraControls`** wraps yomotsu/camera-controls ([docs](https://drei.docs.pmnd.rs/controls/camera-controls)). It gives eased, interruptible transitions (`smoothTime`, default 0.25 s) and `setLookAt(..., true)` or `fitToBox(mesh, true)`. Transitions can be awaited ([camera-controls](https://npmjs.com/package/camera-controls), [class docs](https://yomotsu.github.io/camera-controls/classes/CameraControls)).
  - Author one camera pose per zone in Blender and export it as empties, so the web camera equals the reference camera.
  - Clamp azimuth, polar angle and distance per zone.
- **drei `Bounds`** (`fit`, `clip`, `observe`, `margin`, `useBounds().refresh(obj).fit()`) suits click-to-fit. It can also set near/far for each fit (`clip`) ([docs](https://drei.docs.pmnd.rs/staging/bounds)).
- **Parallax:** if Fadee keeps it, drive it from `window` pointer events, not canvas `pointerleave`, and fade it to zero during transitions and in zoomed zones. That removes the §1.2 #1 loop.

### 4.2 Picking and hover

- R3F gives meshes DOM-like pointer events (`onPointerOver`, `onClick`, `stopPropagation`) and raycasts the real meshes. Raycast simplified proxy meshes exported from Blender, not boxes placed by hand.
- Set `cursor:pointer` on hover. Show a 3D highlight (emissive rim or outline) on the object, never a 2D overlay.

### 4.3 Physical cards, folders and badge

- **Cards and folders:** real meshes (rounded box, front and back materials). Animate their own transforms with springs: lift, tilt toward the camera, flip. The camera, not a DOM clone, brings them close.
- **Lanyard badge:** Vercel's Ship '24 badge is the reference build, in ~80 lines of R3F ([Vercel blog](https://vercel.com/blog/building-an-interactive-3d-event-badge-with-react-three-fiber)):
  - react-three-rapier rope joints (3 segments) and a spherical joint hold the card.
  - meshline draws the band along a 32-point Catmull-Rom curve.
  - Dragging switches the card to kinematic. Lerping the segments removes jitter.
  - The card face is a 2000×2000 drei `RenderTexture`.
  - The QR side is a second material on the back face. "Flip" is a real 180° Y rotation in the scene camera.
- **Text on objects:** drei `Text` (troika SDF) stays crisp at any zoom ([docs](https://drei.docs.pmnd.rs/abstractions/text)). Use it for names, card titles and plaque labels, or `RenderTexture` for a composed card face ([docs](https://drei.docs.pmnd.rs/portals/render-texture)).

### 4.4 Real HTML on 3D surfaces

| Method | Real DOM (forms, iframe, a11y) | Occlusion by 3D | Sync with camera | Crispness | Notes |
| --- | --- | --- | --- | --- | --- |
| **CSS3DRenderer** (current) | Yes | **No:** always on top | Two renderers; same-frame when coded right | Can blur | Can't use three.js materials or geometry; 100% zoom only ([docs](https://threejs.org/docs/pages/CSS3DRenderer.html)) |
| **drei `<Html transform occlude="blending">`** | Yes | **Yes:** blending gives real occlusion, for rectangles by default | Same R3F frame loop | May blur on some devices; fix by scaling the parent down and the children up | Known issue: blending can hide Html when a post-processing pass runs ([docs](https://drei.docs.pmnd.rs/misc/html), [forum](https://discourse.threejs.org/t/react-three-drei-htmls-occlude-blending-prop-hides-html-leva-etc-when-post-processing-pass-is-used/74487)) |
| **Texture / `RenderTexture` / drei `Text`** | No (WebGL only) | Yes | Perfect | Crisp with SDF text; textures need enough px | Best for static content: frames, cards, plaques, calendar |
| **pmndrs uikit** | No: WebGL flexbox UI (yoga layout); shadcn-style kits | Yes | Perfect | Good | Text method and a11y not documented in the README ([repo](https://github.com/pmndrs/uikit)). No iframes, so no Cal.com embed |
| **HTML-in-Canvas** (`texElementSubImage2D`) | Yes; hit testing and a11y via `updateElementGeometry` | Yes | Perfect | Native | **Chrome only.** WebKit position is "support" (closed 2026-12-07); Mozilla has concerns and no position. **Cross-origin iframes are not drawn**, so Cal.com cannot be painted ([WICG explainer](https://github.com/WICG/html-in-canvas), [Chrome guide](https://developer.chrome.com/docs/modern-web-guidance/guides/visual-design/export-html-media-from-canvas), [WebKit #630](https://github.com/WebKit/standards-positions/issues/630), [Mozilla #1076](https://github.com/mozilla/standards-positions/issues/1076)) |

**Recommendation:**

- Render all **static content** (frames, cards, quotes, folders, badge, calendar, plaques) **as WebGL** (textures plus SDF text). It occludes correctly, never desyncs, and needs no DOM layer.
- Use **drei `<Html transform occlude="blending">` only for the live iMac OS** (About app, demo players, Cal.com iframe):
  - Mount it only while the Apps zone is focused and the camera has come to rest.
  - Show a texture snapshot of the OS during transitions, then swap.
  - This keeps real HTML where it is needed (Cal.com is cross-origin) and avoids drift during camera motion.
- Treat HTML-in-Canvas as a later Chrome-only upgrade for same-origin parts.

**Accessibility:** keep a parallel, visually hidden DOM list of the zones and actions. Tab focus moves the camera to the zone, and Enter triggers the action. Keep the existing Plain view for `prefers-reduced-motion` and no-WebGL.

---

## 5. Performance and delivery

- **Geometry compression: meshopt over Draco for this asset.**
  - Meshopt decoding is "considerably faster than Draco decoding", the decoder is light, and gzip or brotli adds to the saving ([EXTMeshoptCompression](https://gltf-transform.dev/modules/extensions/classes/EXTMeshoptCompression)).
  - For geometry under ~1 MB, "the size of the WASM decoder library may outweigh size savings" with Draco ([KHRDracoMeshCompression](https://gltf-transform.dev/modules/extensions/classes/KHRDracoMeshCompression)). The current GLB is 830 KB.
  - Neither codec speeds up rendering: both decode before GPU upload.
- **Textures: KTX2 / Basis.**
  - In the Khronos guide, a lamp's GPU memory falls from 96 MB to 21 MB with mixed UASTC and ETC1S ([KTX Artist Guide](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md)).
  - The guide's rules: ETC1S suits flat or monochrome and UI textures, and does poorly on complex or saturated ones. UASTC suits high-detail colour, normal maps and ORM. Use power-of-two sizes, typically up to 2048.
  - **Use UASTC for text-heavy art and lightmaps** (gradients band in ETC1S; test both). Use ETC1S for flat albedo.
  - Bruno Simon's folio compresses GLB textures with `etc1s --quality 255` through gltf-transform and toktx ([folio-2025](https://github.com/brunosimon/folio-2025)).
  - three.js needs `KTX2Loader.setTranscoderPath(...)` and `detectSupport(renderer)` ([KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html)).
- **Pipeline tools:**
  - `gltf-transform` CLI has `meshopt`, `draco`, `etc1s`, `uastc`, `webp`, `resize`, `simplify` and `weld`. Its `optimize` defaults "may not be ideal for all scenes" ([CLI](https://gltf-transform.dev/cli)).
  - `gltfjsx --transform` writes a `-transformed.glb` with Draco, prune, resize (1024 by default) and WebP, plus `--instance` for repeated meshes ([gltfjsx](https://github.com/pmndrs/gltfjsx)). Its defaults (1024 px, Draco) suit this project less than an explicit gltf-transform script with meshopt and KTX2.
  - gltfpack (`-c`/`-cc` meshopt, `-tc` KTX2, `-mi` instancing) is an alternative ([gltfpack](https://github.com/zeux/meshoptimizer/blob/master/gltf/README.md)).
- **Budgets:** these are **my rule-of-thumb targets**, not from a primary source:
  - Phones: ≤ 150k triangles visible, ≤ 80 draw calls, ≤ 64 MB of GPU texture memory, ≤ 5 MB first load.
  - Desktop: 2–3× that.
  - For comparison: Brice Deguigne cut his load from 8.8 MB to ~3 MB and reached 50–60 fps on a Galaxy A54 ([Codrops](https://tympanus.net/codrops/?p=126514)). Weisdevice ships ~3 MB of baked textures for two modes ([Codrops](https://tympanus.net/codrops/2025/10/22/weisdevice-crafting-a-glitched-out-world-between-2d-3d-and-sound/)).
- **Draw calls:** merge static meshes per atlas and material. Instance repeated items: planks if modelled, keys, pins, tiles.
- **Lazy loading:**
  - Load the shell and lightmaps first.
  - Load hero props in Suspense chunks.
  - Load the iMac OS bundle and the Cal.com iframe only when the Apps zone opens.
  - Andrew Woan limits concurrent loads to avoid "WebGL: context lost" ([Codrops](https://tympanus.net/codrops/2025/04/08/3d-world-in-the-browser-with-blender-and-three-js/)).
- **Adaptive quality:**
  - drei `PerformanceMonitor` (`onIncline`, `onDecline`, `onFallback`) plus `AdaptiveDpr` ([PerformanceMonitor](https://drei.docs.pmnd.rs/performances/performance-monitor), [AdaptiveDpr](https://drei.docs.pmnd.rs/performances/adaptive-dpr)).
  - Brice Deguigne picks one of four tiers from the GPU name and drops a tier when the site stutters ([Codrops](https://tympanus.net/codrops/?p=126514)). Bruno Simon's mobile preset turns off blur and DOF and uses smaller shadow maps ([Awwwards](https://www.awwwards.com/brunos-portfolio-case-study.html)).
- **Fallback:** use the Blender render from the overview camera as a poster image (fast LCP). It shows while the GLB loads, and it stays for low tiers or `onFallback`. Keep the Plain view.

---

## 6. Exemplars

| Site | Pipeline (from the creator's own source or write-up) | What to copy |
| --- | --- | --- |
| **Bruno Simon, *My Room in 3D*** ([repo](https://github.com/brunosimon/my-room-in-3d)) | Vanilla three.js `ShaderMaterial`. Three baked JPGs (day, night, neutral) blended by `uNightMix` and `uNeutralMix`. One RGB `lightMap.jpg` for the TV, desk and PC glow, tinted by uniforms. Screens are `<video>` → `VideoTexture` ([Baked.js](https://raw.githubusercontent.com/brunosimon/my-room-in-3d/main/src/Experience/Baked.js), [fragment.glsl](https://raw.githubusercontent.com/brunosimon/my-room-in-3d/main/src/Experience/shaders/baked/fragment.glsl), [Screen.js](https://raw.githubusercontent.com/brunosimon/my-room-in-3d/main/src/Experience/Screen.js)) | The day/night blend shader and the RGB emissive light map |
| **Bruno Simon, folio 2025** ([repo](https://github.com/brunosimon/folio-2025), MIT; [Awwwards case study](https://www.awwwards.com/brunos-portfolio-case-study.html), 2026-03-11) | Three.js with TSL, WebGPU when available. Blender-only modelling, with naming conventions that drive physics. Palette texture. ETC1S/UASTC textures through a `npm run compress` script (gltf-transform, toktx). Draco by quantisation. Instancing. Interface built as 3D models, with no HTML UI | The asset-compression script, the naming-driven Blender export, and diegetic UI built as 3D |
| **Questopia** ([repo](https://github.com/glintonliao/questopia), MIT) | R3F, drei and Blender. "No dynamic lighting": baked day and night textures mixed by `uNightMix`, plus a light map with screen, lamp and shelf channels. Draco and Basis. Deleting hidden faces cut the model from 18 MB to 3 MB | The same stack as the recommendation (R3F and baked blends) |
| **Weisdevice** ([Codrops 2025-10-22](https://tympanus.net/codrops/2025/10/22/weisdevice-crafting-a-glitched-out-world-between-2d-3d-and-sound/)) | Blender bakes for light and dark modes, **hand-painted over**. Almost all `MeshBasicMaterial`. ~3 MB of textures for two sets of 3. Sketchfab assets credited. Rendering pauses when a page is open | Light/dark bakes, and painting over the bake to hit a concept |
| **Brice Deguigne ’26** ([Codrops](https://tympanus.net/codrops/?p=126514)) | R3F, three.js on WebGPU/TSL. Cycles bake: one lightmap per surface on a second UV; GLB plus WebP. Only camera-facing faces exported. Floor reflection is live at 1/3 resolution. Four GPU tiers. 8.8 → 3 MB | Second-UV lightmaps, dropping hidden faces, tiered quality |
| **Andrew Woan, 3D world** ([Codrops 2025-04-08](https://tympanus.net/codrops/2025/04/08/3d-world-in-the-browser-with-blender-and-three-js/)) | Blender, Cycles bakes at 4096, KTX2 ETC1S via gltf-transform, Draco, R3F and drei, camera on a `CatmullRomCurve3`. Sketchfab props (part of the page came from a summary) | Camera paths and the colour-management lesson (bake to float EXR) |
| **Vercel Ship '24 badge** ([blog](https://vercel.com/blog/building-an-interactive-3d-event-badge-with-react-three-fiber)) | R3F, drei, react-three-rapier and meshline. Blender model. `RenderTexture` card face | The lanyard contact card, almost as is |

Henry Heffernan's portfolio (monitor with a working OS) is often cited. Its repo returned 404, so its method is **not checked**.

---

## 7. Recommended pipeline, step by step

Effort assumes an AI agent does the build and Fadee reviews. "Human" means Fadee or a hired 3D artist. All effort and cost figures are **my estimates**, except the tool prices cited above.

| # | Step | Who | Effort | Fidelity check (same camera, side by side) |
| --- | --- | --- | --- | --- |
| 0 | **Reference board and camera match.** Load the concepts in fSpy and match the overview camera (and each zone camera) to the concept's perspective lines. Import into Blender with the concept as the camera background ([fSpy-Blender](https://github.com/stuffmatic/fSpy-Blender)). Write the material list (oak, plaster, matte grey, forest-green inlay, black metal frames). | Agent; human approves | 0.5 day | Blender viewport overlaid on the concept at 50% opacity |
| 1 | **Blockout and real dimensions.** Agent models the shell, desk, credenza, window, frames, pinboard, stand and folders through Blender MCP. Give every edge a bevel, use weighted normals, keep no coplanar faces (≥ 5 mm offsets or real thickness), and model no sub-pixel features. | Agent | 1–2 days | Silhouette overlay on the concept; human signs off proportions |
| 2 | **Hero props.** For each prop, first try a CC0 library (Poly Haven, Megascans) → then image-to-3D (Rodin Gen-2.5 or Tripo H3.5, quad or low-poly, 2–4 views from the zone concepts) → then an artist for what fails (likely the iMac, DJ deck, headphones, bonsai, lanyard clip). Fix-up pass for each: scale, pivot, decimate to budget, UV0 materials, UV1 lightmap. | Agent generates and imports; **human or artist fixes and approves** | 3–5 days; ~$20–80 in API runs (est. 15 props × 3–5 tries × $0.30–1.10); artist $1.5k–5k if used (est., not checked) | Turntable renders of each prop next to its concept crop |
| 3 | **Look development in Cycles.** Sun from the left window, sky HDRI (Poly Haven CC0), area fills. Tiled PBR materials. Three lighting rigs: Day, Golden Hour, Night (mint LED bar plus monitor glow). Render beauty frames from the matched cameras. Use the AgX view, and lock exposure per mode. | Agent drafts; **human art direction is essential** | 2–4 days | Concept vs Cycles render, per mode and per zone. This is the main sign-off gate |
| 4 | **Bake.** Hide the movers. Unwrap UV1 per atlas with a set texel density and Adjacent Faces margins. Bake a diffuse-lighting pass (direct + indirect) per mode to float EXR, denoise, then encode as KTX2 UASTC. Bake the LED and monitor emissive contributions into separate R and G channels. Export the GLB with UV0 and UV1 plus camera empties per zone. | Agent | 1–2 days (bake time on a GPU) | Unlit lightmap preview vs the Cycles diffuse pass; check seams at 400% zoom |
| 5 | **Runtime rewrite in R3F** (BrowserOnly / lazy in Docusaurus). One custom material: albedo × mix(day, golden, night lightmaps) + LED and monitor channel. Movers use `MeshStandardMaterial`, an env built from Lightformers, ContactShadows (`frames` on demand) and the same tone mapping. Tight near/far. Selective bloom. | Agent | 5–8 days | Playwright screenshots at each zone camera vs the Cycles render. Target: SSIM or pixel-diff threshold per zone (method in the note below) |
| 6 | **Interactions.** CameraControls zone transitions, mesh picking, card and folder springs, Rapier lanyard with front texture and back QR, ball physics, iMac `<Html transform occlude="blending">` mounted at rest, keyboard and screen-reader DOM. | Agent; human playtests | 4–6 days | Recorded walkthrough on desktop and a real phone; no 2D overlays |
| 7 | **Optimise and ship.** gltf-transform script (prune, weld, meshopt, KTX2 UASTC and ETC1S), quality tiers, poster image, Plain view fallback, Lighthouse and Web Vitals pass. | Agent | 2–3 days | Bundle and first load ≤ budget; 50+ fps on a mid-range Android |

**Total: about 3.5–6 weeks** of agent time with review gates. The budget is ~$0–100 for generators and libraries, plus an optional $1.5k–5k for an artist (estimate).

**The decisive human steps** are steps 2 (prop quality) and 3 (look development). The failed build had no human art-direction gate between "script ran" and "shipped". An agent can model, bake, code and compare screenshots well. It cannot reliably judge taste or likeness to a concept without a human.

**The screenshot-comparison method:**

- Export each zone camera from Blender as an empty, so the browser uses the identical pose and FOV.
- Render the Cycles frame at the browser viewport size.
- Capture the browser with Playwright at that size, with DPR 1 and animations paused.
- Compose the three images (concept | Cycles | browser) into one sheet per zone and mode, and add a diff image for Cycles vs browser.
- Expect concept vs Cycles to differ: a human judges that pair. Cycles vs browser should be near-identical, and an agent can gate that pair with a pixel-diff threshold.

---

## 8. Open decisions for Fadee

1. **Hired artist or not**, and for which props. The iMac, DJ deck, headphones, bonsai and lanyard clip are the likely candidates.
2. **Third-party marks** in the scene: the Apple logo on the iMac, the *Betrayal at House on the Hill* box art, the Dragon Ball design. Keep, make generic, or stylise?
3. **Move from vanilla three.js to React Three Fiber.** This is recommended for drei CameraControls, Html, Text, RenderTexture and PerformanceMonitor, and for react-three-rapier. It is a rewrite of `OfficeScene` and `OfficeDiegetic`.
4. **Keep the mouse-follow parallax?** If yes, it must use window events and fade out in zones.
5. **Golden hour** as a third bake (better fidelity, +1 lightmap set) or a tint of the day bake (as today)?
6. **Live HTML scope:** only the iMac OS and Cal.com (recommended), or also the badge's buttons (Save contact, Book, Share)? Those could be 3D buttons that call the same handlers.

---

## 9. Not checked

- Whether Cycles in Blender 5.x denoises bakes when `use_denoising` is on.
- How three.js `AgXToneMapping` compares with Blender AgX "Punchy".
- The r187 property name for the lightMap UV channel.
- The binding Fab EULA text on web redistribution. BlenderKit Royalty Free terms for web GLB delivery: its licence page redirected to a new host, not read.
- Hyper3D per-generation credit cost, free-tier output terms and output formats.
- Tripo's main pricing page (403). Its prices came from the developer pricing page.
- Any Hunyuan3D release newer than 2.1.
- Henry Heffernan's portfolio method (repo 404). Martin Laxenaire's Codrops article was read by mistake and is not used.
- Freelance 3D artist rates.
- Device performance budgets: rules of thumb, not sourced.
- How the old PNG lightmaps became WebP, at what quality, and the Draco quantisation settings.
- Live browser behaviour of the current build: not run.
- Third-party comparison sites (3daistudio and others) are vendor-adjacent. They are cited only for reviewers' opinions.

## 10. Sources

All accessed 2026-12-15.

**Repo (read-only)**
- `C:/Users/fadee/Documents/gitProjects/mrKannahV4` @ `3ef2823`: `design/office/build_studio.py`, `design/office/gen_textures.py`, `src/components/OfficeScene/index.tsx`, `src/components/OfficeScene/styles.module.css`, `src/components/OfficeDiegetic/styles.module.css`, `static/models/*`.
- Concept references and `PLAN.md` in the `my-website-office-conce-8c2cd2dda031fe36` worktree.

**three.js and pmndrs**
- three.js r187 release: https://github.com/mrdoob/three.js/releases/tag/r187
- three.js r186 release: https://github.com/mrdoob/three.js/releases/tag/r186
- WebGLRenderer: https://threejs.org/docs/pages/WebGLRenderer.html
- CSS3DRenderer: https://threejs.org/docs/pages/CSS3DRenderer.html
- KTX2Loader: https://threejs.org/docs/pages/KTX2Loader.html
- drei Html: https://drei.docs.pmnd.rs/misc/html
- drei CameraControls: https://drei.docs.pmnd.rs/controls/camera-controls
- drei Bounds: https://drei.docs.pmnd.rs/staging/bounds
- drei AccumulativeShadows: https://drei.docs.pmnd.rs/staging/accumulative-shadows
- drei ContactShadows: https://drei.docs.pmnd.rs/staging/contact-shadows
- drei Environment: https://drei.docs.pmnd.rs/staging/environment
- drei Lightformer: https://drei.docs.pmnd.rs/staging/lightformer
- drei MeshTransmissionMaterial: https://drei.docs.pmnd.rs/shaders/mesh-transmission-material
- drei BakeShadows: https://drei.docs.pmnd.rs/performances/bake-shadows
- drei RenderTexture: https://drei.docs.pmnd.rs/portals/render-texture
- drei Text: https://drei.docs.pmnd.rs/abstractions/text
- drei PerformanceMonitor: https://drei.docs.pmnd.rs/performances/performance-monitor
- drei AdaptiveDpr: https://drei.docs.pmnd.rs/performances/adaptive-dpr
- camera-controls: https://yomotsu.github.io/camera-controls/classes/CameraControls and https://npmjs.com/package/camera-controls
- N8AO: https://github.com/N8python/n8ao
- react-three-lightmap: https://github.com/pmndrs/react-three-lightmap
- three-gpu-pathtracer: https://github.com/gkjohnson/three-gpu-pathtracer
- uikit: https://github.com/pmndrs/uikit
- react-postprocessing: https://github.com/pmndrs/react-postprocessing
- Html blending with post-processing (forum): https://discourse.threejs.org/t/react-three-drei-htmls-occlude-blending-prop-hides-html-leva-etc-when-post-processing-pass-is-used/74487

**Delivery**
- gltf-transform CLI: https://gltf-transform.dev/cli
- EXTMeshoptCompression: https://gltf-transform.dev/modules/extensions/classes/EXTMeshoptCompression
- KHRDracoMeshCompression: https://gltf-transform.dev/modules/extensions/classes/KHRDracoMeshCompression
- gltfjsx: https://github.com/pmndrs/gltfjsx
- gltfpack: https://github.com/zeux/meshoptimizer/blob/master/gltf/README.md
- KTX Artist Guide: https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md

**Blender**
- Render Baking manual: https://docs.blender.org/manual/en/5.0/render/cycles/baking.html
- Adjacent Faces margin commit: https://developer.blender.org/rB449db0ab1e3
- fSpy-Blender: https://github.com/stuffmatic/fSpy-Blender
- blender-mcp: https://github.com/ahujasid/blender-mcp

**Generators**
- Meshy pricing: https://www.meshy.ai/pricing
- Meshy API pricing: https://docs.meshy.ai/en/api/pricing
- Meshy image-to-3D API: https://docs.meshy.ai/en/api/image-to-3d
- Tripo API pricing: https://developers.tripo3d.ai/en/pricing
- Tripo terms: https://developers.tripo3d.ai/en/terms
- Hyper3D pricing: https://hyper3d.ai/pricing?lang=en
- Hyper3D docs: https://docs.hyper3d.ai/
- Rodin v2.5 on fal: https://fal.ai/models/fal-ai/hyper3d/rodin/v2.5
- TRELLIS.2: https://github.com/microsoft/TRELLIS.2
- Hunyuan3D-2.1 licence: https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE
- SAM 3D Objects: https://github.com/facebookresearch/sam-3d-objects
- Reviewer comparison (third party): https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/best-image-to-3d-tools-2026

**Libraries and splats**
- Poly Haven licence: https://polyhaven.com/license
- Sketchfab licences: https://sketchfab.com/licenses
- BlenderKit licences: https://www.blenderkit.com/docs/licenses/
- BlenderKit pricing: https://www.blenderkit.com/plans/pricing
- Fab EULA: https://www.fab.com/eula
- Megascans free on Fab: https://cgchannel.com/2026/11/epic-has-made-megascans-free-again-for-good-this-time
- Spark: https://sparkjs.dev/docs/overview/
- Spark performance: https://sparkjs.dev/docs/performance/
- Spark repo: https://github.com/sparkjsdev/spark
- World Labs splat export: https://docs.worldlabs.ai/marble/export/gaussian-splat

**HTML-in-Canvas**
- WICG explainer: https://github.com/WICG/html-in-canvas
- Chrome guide: https://developer.chrome.com/docs/modern-web-guidance/guides/visual-design/export-html-media-from-canvas
- WebKit position: https://github.com/WebKit/standards-positions/issues/630
- Mozilla position: https://github.com/mozilla/standards-positions/issues/1076

**Exemplars**
- My Room in 3D: https://github.com/brunosimon/my-room-in-3d (`Baked.js`, `shaders/baked/fragment.glsl`, `Screen.js` via raw.githubusercontent.com)
- folio-2025: https://github.com/brunosimon/folio-2025
- Bruno Simon case study: https://www.awwwards.com/brunos-portfolio-case-study.html
- Questopia: https://github.com/glintonliao/questopia
- Weisdevice: https://tympanus.net/codrops/2025/10/22/weisdevice-crafting-a-glitched-out-world-between-2d-3d-and-sound/
- Brice Deguigne: https://tympanus.net/codrops/?p=126514
- Andrew Woan: https://tympanus.net/codrops/2025/04/08/3d-world-in-the-browser-with-blender-and-three-js/
- Vercel badge: https://vercel.com/blog/building-an-interactive-3d-event-badge-with-react-three-fiber
