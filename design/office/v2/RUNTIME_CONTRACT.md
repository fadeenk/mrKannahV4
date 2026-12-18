# Office v2: bake-to-runtime contract

The Blender bake pipeline (`design/office/v2/bake/`, `export_glb.py`) writes these files. The R3F runtime (`src/components/OfficeNextScene/`) reads them. Change this file first when either side needs a change, so both sides stay in step.

Colour chain: `RESEARCH.md` §3.3 option B. Lightmaps hold linear irradiance; the runtime renders with `AgXToneMapping`, and the movers use the same tone mapping.

## Files (all under `static/models/office-next/`)

| File | Content |
| --- | --- |
| `office.glb` | Every static and moving mesh. Geometry is meshopt-compressed (`EXT_meshopt_compression`). Textures are KTX2 (`KHR_texture_basisu`): UASTC for text-heavy art (frames, cards, binders, calendar, badge, clock face, screen snapshots), ETC1S for flat or tiled albedo, premade prop textures and the board-game box art. |
| `lm/<atlas>_day.ktx2`, `lm/<atlas>_night.ktx2` | Baked diffuse lighting (direct + indirect, colour off), UASTC, non-sRGB, encoded as below. They leave out the LED bar and the monitor lights: the glow map holds those. |
| `lm/<atlas>_glow.ktx2` | Emitter-only bakes: R = LED bar, G = monitor backlight, B = monitor spill. Encoded against `lmMax × glowLmScale`. |
| `lm/<atlas>_<day\|night\|glow>_lo.ktx2` | The same at half resolution, for the low quality tier. |
| `poster-day.webp`, `poster-night.webp` | Cycles render from CAM_Overview at 1600 × 900 px, transparent background composited on the page colour: day `#f6f5f0`, night `#181e27` (the centre colours of the stage gradients in `OfficeNextScene/styles.module.css`). These are the loading and fallback posters. |

Atlases (the `lm` extra names one): `room` (walls, floor, slab, window, trim, LED bar), `furniture` (desk and credenza), `wall` (frames, clock, calendar, pinboard, lanyard hook), `props` (desk and shelf props) and `plant` (the bonsai). `bake/common.py` `ATLASES` sets their sizes. Every lightmap KTX2 has mipmaps.

Transcoders are served from `static/basis/` (three's `examples/jsm/libs/basis/`). Meshopt uses three's `MeshoptDecoder`.

## Lightmap encoding

Day and night maps store `sqrt(clamp(irradiance / lmMax, 0, 1))`, so the runtime decodes `irradiance = stored² × lmMax`. Glow maps store a cube root, `cbrt(clamp(irradiance / (lmMax × glowLmScale), 0, 1))`, and decode as `stored³ × lmMax × glowLmScale` (`GLOW_LM_POWER = 3` in `bake/common.py`): most glow texels sit in the bottom 2% of the wide glow range, where a square root leaves only a few 8-bit steps and UASTC shows them as 4×4 blocks.

`lmMax` is the scene-level glTF extra `lmMax` (one float): the 99.8th percentile of the day bake's brightest channel, so the top of the sun patch clips. `glowLmScale` is the scene-level glTF extra `glowLmScale` (one float, `8` from `bake/common.py`); it lifts the glow range to about 35.25 so the emitter peaks (up to about 28.3) do not clip. The night map uses the same `lmMax` as day.

- Orientation: the lightmaps follow the glTF UV convention (texel row 0 is v = 0). Load them with `flipY = false`, the `KTX2Loader` default, like the GLB's own textures.
- Glow channels hold the irradiance of the emitter lit in white, so the runtime tint gives the colour:
  - R: the LED bar (`LED_WallWash` and the diffuser's emission) at the `render_lookdev.py` night level. `uLed = 1` with `MINT` reproduces the night render.
  - G: `Monitor_Backlight` (12 W, mint) at its night power. `uMonitor = 1` with `MINT` reproduces the backlight wash.
  - B: `Monitor_Spill` (3 W, `(0.75, 0.95, 0.9)` linear) at its night power. `uMonitor = 1` with `MONITOR_SPILL` reproduces the spill wash.

## Nodes and extras in `office.glb`

- **Static meshes**:
  - Merged per (group, material). Names are `S_<group>_<material>`. `<group>` is `room`, or a zone: `apps`, `showcase`, `clients`, `contact`, `playground`.
  - Static meshes with a special role are kept in their own buckets and named `S_<group>_HL<safe(key)>_<material>` (interactive props, see `hl` below) or `S_<group>_SPIN<name>_<material>` (the spinning bonsai). `safe()` strips every non-alphanumeric character, so `exit_advent` becomes `exitadvent`.
  - Zone groups sit under the empty `ZONE_<zone>`; picking walks up to it.
  - Each static mesh has `TEXCOORD_1` (the lightmap UV) and the extra `lm: "<atlas>"`.
  - The credenza body, its shelves and every static item on them are in `<group>` `playground` under `ZONE_playground`.
  - Static interactive props carry the extra `hl: "<key>"` and are kept in their own meshes `S_<group>_HL<safe(key)>_<material>` (not merged into other props). Keys: `dj`, `headphones`, `betrayal`, `tsuro`, `exit_cabin`, `exit_pharaoh`, `exit_advent`, `pi`, `shelf`, `clock`, `calendar`, `frame_patent_sound`, `frame_patent_meeting`, `frame_techalley`, `frame_techcrunch`, `frame_coolcompanies`. Exact key meshes checked by `check.py`: `S_playground_HLshelf_CredenzaGrey`, `S_playground_HLtsuro_TsuroBox`, `S_playground_HLexitcabin_ExitCabinBox`, `S_playground_HLexitpharaoh_ExitPharaohBox`, `S_playground_HLexitadvent_ExitAdventBox`.
    - The "show what is interactive" pulse lights every mover and every opaque `hl` mesh together with the same green overlay on the object's own geometry (no outline boxes). Transparent helper parts (`transparent` with `depthWrite === false`, such as clear glass and lens meshes) are skipped by the overlay. The baked zone highlight uniform is not used for the pulse; it remains for overview zone hover only. The overlays and the live display DOM overlay share one mint (`#25c2a0`) at `HINT_TINT_OPACITY * strength` (0.42 at full strength); the runtime keeps one material and drops overlays whose source leaves the scene.
    - Hover uses the same overlay for the Showcase frames and the Playground props that open panels (DJ, headphones, Betrayal box, its haunt die, Tsuro, EXIT boxes, Pi); the DJ deck and its headphones light together as one panel target. The other interactive targets keep their own hover cues and take the green tint during the pulse. The `shelf` key lights the whole credenza as the Playground table target (in the overview a click on it enters the Playground; in the Playground zone it restarts the pulse like empty space).
    - All WebGL overlays share one material, so concurrent lit targets take the strongest active strength's opacity.
    - The live screen (`DisplayOS` in Apps) cannot show the WebGL overlay in front of its DOM page, so it renders a DOM mint overlay (`data-hint-tint="screen"`) driven by the same pulse (it also reads the `screen` target strength, though no hover caller sets it today). The baked `DYN_screen` quad still carries the WebGL overlay for the snapshot states.
  - **Spinning bonsai**: static meshes rooted at `PROP_bonsai`/`STANDIN_bonsai` carry `spin: "bonsai"` and `pivot: [x, y, z]` in the GLB scene-root frame (`(0.36, 0.748, -2.36)`), and keep every face: the cull step skips them and leaves them out of the occluder BVH. The runtime places a spin group at the pivot (converted through `scene.matrixWorld`) and rotates that group about the pivot's world Y axis, so the baked meshes orbit the pivot; the modelled plinth under the pot is ordinary static geometry merged into `S_room_AluBlack` (base) and `S_room_ForestInlay` (trim).
  - Static vertices are in world space (identity node transforms).
  - The runtime material is `albedo(UV0) × decoded lightmap`, plus the glow term below, plus emission.
  - Transparent statics (`S_room_WindowPaneGlass`, `S_playground_HLpi_Acrylic`, `S_showcase_HLclock_wallclockglass`, the DJ deck's `S_playground_HLdj_GreenLight` and `S_playground_HLdj_RedLight` lenses) carry a lightmap. The window pane and the acrylic render alpha-blended with it. The runtime draws the clear clock glass and the lenses as an additive `MeshPhysicalMaterial` with no lightmap: it picks near-white, smooth materials with an opacity from 0.2 to 0.3, the value `export_glb.py` writes for them. The `hl` overlay skips these transparent glass/lens meshes; the opaque parts of their parent props still tint.
  - Static materials with a metalness of 0.8 or more (`BrushedAlu`, `Steel`, the sash lock) render as a realtime `MeshStandardMaterial` with the env map, not the baked material.
  - `S_room_WallCore` (the wall-section caps and wall tops) has an emissive texture equal to its albedo, factor 0.3: a fixed section-cut glow, not scaled by any uniform.
- **Movers**:
  - Not baked. Each keeps its own node with the extra `dynamic: true`, under its zone empty when it has one: `ZONE_contact`, `ZONE_clients`, `ZONE_apps`, `ZONE_showcase` or `ZONE_playground`.
  - Each is one mesh (one primitive per material), with its origin at its bounding-box centre, except the clock hands (origin at the clock centre) and the calendar page (origin at the sheet centre).
  - The quantizer (`KHR_mesh_quantization`) folds a uniform scale into each mover node's `scale` and keeps the node origin at the pivot; read the pose from `node.matrixWorld` (position, quaternion, scale), not as unit scale.
  - The movers: `DYN_badge` (badge card and modelled clip), `DYN_lanyard`, `DYN_engcard_<id>` (3), `DYN_binder_<id>` (2), `DYN_pincard_<id>` (3), `DYN_ball`, `DYN_die`, `DYN_dragonball`, `DYN_screen` (the display screen panel), `DYN_clock_hour`, `DYN_clock_minute`, `DYN_clock_second`, `DYN_calendar_page`.
  - `DYN_badge` carries the extra `strapAnchor: [0.00195, 0.0795, 0.0]`: the point where the strap meets the clip (the top-centre of the steel crimp), as an offset in metres from the node origin. Add it to the node's world position as it is: do not apply the quantizer's node scale (0.0795) to it. In three.js world this is `(0.032, 1.434, -2.595)`, and from the printed card centre `(0.028, 1.340, -2.595)` it is `(0.004, 0.094, 0)`. The runtime badge rig hangs the live strap from this point. The clip is a flat steel crimp sleeve plus a small swivel J-hook whose bottom sits in the badge slot; it is one untextured steel material, so the runtime draws it as the mover's steel extra.
  - They render with `MeshStandardMaterial` or `MeshPhysicalMaterial`, an env map and contact shadows (`DYN_ball` draws its own blob shadow instead, so it can follow a kick). They are hidden during the bake.
  - `DYN_screen` carries the extra `screen: true`. Its UV0 spans the full 16:9 screen, so the runtime can map live or snapshot textures onto it. Its material has a near-black base and `screen_day.png` as the emissive texture, factor 1.0.
  - `DYN_dragonball` keeps `KHR_materials_transmission` (amber glass) for a `MeshPhysicalMaterial`, and idles on a slow turntable (`0.22 rad/s` about its vertical axis, like the bonsai); reduced motion stops it. Clicking it holds a brighter glow and a faster `1.4 rad/s` spin, then eases back to the idle rate.
  - `DYN_clock_hour`, `DYN_clock_minute` and `DYN_clock_second` are the wall-clock hands. Each has one primitive, one material (`ClockHands` near-black for hour and minute, `ClockSecond` forest green for the second hand), and the extras `dynamic: true` and `clockHand: "hour" | "minute" | "second"`. All three share the same node origin, the clock centre `(0.06294, 2.13, -1.79)` in three.js coordinates (Blender `(0.06294, 1.79, 2.13)`). Their quaternion maps local `+Z` to the wall normal out into the room (three `+X`), local `+Y` to world up, and local `+X` to the viewer's right (`-Z`). Each hand's geometry points along local `+Y` at 12 o'clock and lies in the local XY plane just in front of the clock face (local `+Z`), so the runtime turns a hand clockwise to time `t` by setting `rotation.z = -angle` (radians; `hour = h12/12`, `minute = m/60`, `second = s/60`, full turns). Each hand mesh carries one zero-area anchor triangle at the origin so quantization keeps the node origin at the clock centre; it renders nothing. The wall atlas no longer contains the hands: `S_showcase_ClockHands` and `S_showcase_ClockSecond` are gone.
  - `DYN_calendar_page` is the wall calendar's paper sheet below the static hanger cord and peg (the cord and peg stay in `S_showcase_Oak`, baked): one flat quad 0.43 m wide and 0.40 m tall in the desk-wall plane, facing the room (`+X`). Its node origin is the sheet centre `(0.014, 2.1, -2.36)` three.js (`(0.014, 2.36, 2.1)` Blender) and its local axes are the three.js axes (local `+Y` up along the sheet, local `-Z` the viewer's right, local `+X` out of the wall). It carries the extras `dynamic: true`, `calendar: true`, `aspect: 0.43 / 0.40 = 1.075`. `TEXCOORD_0` spans 0–1 over the whole sheet: u 0 at the left edge to 1 at the right, v 0 at the bottom edge to 1 at the top (glTF v-up, unlike the GLB's other glTF-orientation maps), so a canvas texture with the default `flipY = true` maps upright. Its material is `CalendarPage`, with the baked `art_CalendarPage` map stored pre-flipped vertically so it still reads upright with `flipY = false`. The runtime draws the current month onto this quad (replace its map or draw on a canvas texture). `S_showcase_CalendarPage` is gone.
  - `DYN_lanyard` is the strap ribbon: one 21 mm-wide, 1.6 mm-thick strip (single mesh, one primitive, one material `Strap`, map `art_Strap`, UASTC, 128 × 2048). It hangs vertically at `x = 0.032` from the wall hook at `y = 1.80` to the clip crimp at `y = 1.43`; its node origin is the midpoint `(0.032, 1.615, -2.595)` three.js. `TEXCOORD_0` spans 0–1 over the strip: u 0 at the viewer's left edge to 1 at the right, v 0 at the hook (top) end to 1 at the badge (bottom) end. The map is a horizontal label turned vertical: `MR. KANNAH` repeated three times down the strip, in white uppercase letter-spaced Segoe UI Semibold on forest green `#2e8555`, separated by a small round white dot, reading from the hook end toward the badge end. At runtime `lanyard-stage.tsx` replaces this map with the live ribbon's label (`drawStrapLabel`, mapped through these UVs by `bakedStrapCanvas`), so the baked and live straps carry the same label at the swap.
- **Hit markers**:
  - Click targets are empty nodes with no mesh, each under its zone empty, with the extras `hit: true` and `size: [x, y, z]` (a box in metres centred on the empty, in the empty's local axes). Read the node's world pose (`translation` + `rotation`); the local `+Z` axis points out of the prop's face and `+X`, `+Y` span that face.
  - On the showcase wall (`ZONE_showcase`), oriented like the wall frames (three quaternion `Ry(+90°)`: local `+Z` → `+X` into the room, local `+Y` → up, local `+X` → the viewer's right `-Z`):
    - `HIT_showcase_patent_sound`, `HIT_showcase_patent_meeting`, `HIT_showcase_techalley`, `HIT_showcase_techcrunch`, `HIT_showcase_coolcompanies`: one per framed recognition on the wall, ids from `layout.py` `FRAMES` (the same ids as `WALL_RECOGNITION` art filenames). Origin at the frame centre `(0.019, z, -y)` three.js, `size = [w, h, 0.028]` (frame width, height, depth).
    - `HIT_clock`: the wall clock disc. Origin shares the clock centre with the hands `(0.06294, 2.13, -1.79)` three.js, `size = [0.4, 0.4, 0.0589]` (diameter, diameter, body depth; the face plane sits at local `z = size.z / 2`).
  - On the playground shelf (`ZONE_playground`), with local `+Z` up (`+Y` three):
    - `HIT_dj`: the DJ controller on the credenza shelf. Origin `(1.87, 0.5212, -0.21)` three.js, quaternion rotation about X of `-90°` (local `+Z` up, local `+X` = world `+X`, local `+Y` = world `-Z` depth), `size = [0.36, 0.2035, 0.0424]` (width, depth, height).
    - `HIT_betrayal`: the Betrayal box on the lower shelf. Origin `(1.8, 0.143, -0.21)` three.js (box bounds centre), quaternion `Ry(-3°) · Rx(-90°)` matching the box's yaw (local `+Z` up, local `+X`/`+Y` along the box sides), `size = [0.304, 0.304, 0.076]` (width, depth, height).
    - `HIT_headphones`: the headphones on their stand on the credenza top. Origin `(1.48, 0.6299, -0.19)` three.js (combined bounds centre), quaternion `Rx(-90°)` (local `+Z` up, local `+X` = world `+X`, local `+Y` = world `-Z` depth), `size = [0.1267, 0.1268, 0.2599]` (width, depth, height).
    - `HIT_playground_shelf`: the whole credenza volume (body and shelves). The runtime does not read it yet: overview clicks reach the credenza's own `S_playground_HLshelf_*` meshes. Origin `(1.49, 0.25, -0.206)` three.js (bounds centre), quaternion `Rx(-90°)` (local `+Z` up, local `+X` = world `+X`, local `+Y` = world `-Z` depth), `size = [1.18, 0.388, 0.50]` (width, depth, height).
    - `HIT_pi`: the Raspberry Pi and its acrylic easel on the top shelf. Origin `(1.2672, 0.5476, -0.1952)`, quaternion `Rx(-90°)`, `size = [0.1738, 0.1456, 0.0952]` (width, depth, height).
    - `HIT_tsuro`: the Tsuro box on the bottom shelf. Origin `(1.51, 0.13, -0.19)`, `size = [0.22, 0.22, 0.05]`, quaternion matching the box yaw (4°) then `Rx(-90°)`.
    - `HIT_exit_cabin`, `HIT_exit_pharaoh`: the two stacked small EXIT boxes (`size = [0.13, 0.18, 0.042]` each). Origins `(1.032, 0.126, -0.143)` and `(1.028, 0.168, -0.146)`, quaternion matching each box yaw then `Rx(-90°)`.
    - `HIT_exit_advent`: the EXIT: The Game - Advent Calendar box on the bottom shelf, second from the wall-end, immediately beside the EXIT stack. Origin `(1.25, 0.123, -0.20)`, `size = [0.24, 0.176, 0.036]`, quaternion matching the box yaw (2°) then `Rx(-90°)`.
- **Emitters**:
  - The LED diffuser mesh `S_room_LEDDiffuser` has the extra `emitter: "led"`.
  - `S_apps_MonitorBacklight` has `emitter: "monitor"`. It is a 0.48 × 0.24 m panel just behind the display, facing the wall, where the `Monitor_Backlight` light sits. The scene had no such surface, so the bake pipeline adds it.
  - Each has an emissive colour of 1.0. The runtime scales the emission by its uniforms.
- **UV0**:
  - Real UVs. Tiled materials (oak floor, plaster, oak veneer, felt, concrete) are unwrapped at real-world scale, with the texture repeat baked into the UVs; no `KHR_texture_transform`.
  - Printed art uses 0–1 UVs.
  - Quantization (`KHR_mesh_quantization`): TEXCOORD_1 and in-range TEXCOORD_0 are normalized 14-bit integers; NORMAL is normalized 8-bit. Tiled TEXCOORD_0 stays float, because it runs past 0–1.

## Runtime uniforms (one blended material for the baked static meshes)

```
lm      = mix(day, night, uNightMix)
glow    = glowTex.r * uLed * MINT + glowTex.g * uMonitor * MINT + glowTex.b * uMonitor * MONITOR_SPILL
colour  = albedo * (lm + glow) + emissive
```

- `uNightMix` animates from 0 to 1. The LED and monitor levels follow it, with no thresholds. The env map intensity stays at 1; the env map's day and night light sources cross-fade instead.
- The emitter meshes have an emission strength of 6 (LED) and 2 (monitor) at level 1 (`EMITTER_STRENGTH` in `src/data/office-next.ts`).
- `MINT` is `#25c2a0` in linear RGB: `(0.0185, 0.539, 0.352)`, the colour of the LED bar and `Monitor_Backlight`.
- `MONITOR_SPILL` is `(0.75, 0.95, 0.9)` linear, the colour of `Monitor_Spill` (`MONITOR_SPILL_LINEAR` in `src/data/office-next.ts`).
- Glow decode is `glow = stored³ × lmMax × glowLmScale`; day and night decode as `stored² × lmMax`.
- Tone mapping exposure: day `2^0.45`, night `2^0.55`, interpolated by `uNightMix`. These match `render_lookdev.py`.
- Tone mapping curve: Blender 5.3's "AgX Base sRGB" with the "AgX - Medium High Contrast" look, the chain the Cycles references and posters use. `src/components/OfficeNextScene/tone-mapping.ts` replaces three's `AgXToneMapping` shader chunk with a GLSL port of that OCIO chain.
- Printed surfaces that must keep their source colours (the live badge face, its buttons and the strap) are unlit and `toneMapped: false`, with a day/night print-light tint. The baked `DYN_badge` and `DYN_lanyard` use the same model, so the baked-to-live swap does not change brightness.
- The renderer's pixel ratio is the quality tier's cap; nothing else changes it.

## Quality tiers

| Tier | Lightmaps | DPR cap | Contact shadows | Other |
| --- | --- | --- | --- | --- |
| high | full | 2 | on | |
| low | `_lo` | 1.25 | off | |
| poster | none | n/a | n/a | No WebGL, a failed load, or `PerformanceMonitor` `onFallback`: show `poster-<mode>.webp` and the plain-view link. |
