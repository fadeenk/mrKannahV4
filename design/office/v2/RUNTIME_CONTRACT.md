# Office v2: bake-to-runtime contract

The Blender bake pipeline (`design/office/v2/bake/`, `export_glb.py`) writes these files. The R3F runtime (`src/components/OfficeNextScene/`) reads them. Change this file first when either side needs a change, so both sides stay in step.

Colour chain: `RESEARCH.md` §3.3 option B. Lightmaps hold linear irradiance; the runtime renders with `AgXToneMapping`, and the movers use the same tone mapping.

## Files (all under `static/models/office-next/`)

| File | Content |
| --- | --- |
| `office.glb` | Every static and moving mesh. Geometry is meshopt-compressed (`EXT_meshopt_compression`). Textures are KTX2 (`KHR_texture_basisu`): UASTC for text-heavy art (frames, cards, binders, calendar, badge, clock face, screen snapshots), ETC1S for flat or tiled albedo, premade prop textures and the board-game box art. |
| `lm/<atlas>_day.ktx2`, `lm/<atlas>_night.ktx2` | Baked diffuse lighting (direct + indirect, colour off), UASTC, non-sRGB, encoded as below. They leave out the LED bar and the monitor lights: the glow map holds those. |
| `lm/<atlas>_glow.ktx2` | Emitter-only bakes, encoded the same way: R = LED bar, G = monitor backlight and spill. B is unused. |
| `lm/<atlas>_<day\|night\|glow>_lo.ktx2` | The same at half resolution, for the low quality tier. |
| `poster-day.webp`, `poster-night.webp` | Cycles render from CAM_Overview at 1600 × 900 px, transparent background composited on the page colour: day `#f6f5f0`, night `#181e27` (the centre colours of the stage gradients in `OfficeNextScene/styles.module.css`). These are the loading and fallback posters. |

Atlases (the `lm` extra names one): `room` (walls, floor, slab, window, trim, LED bar), `furniture` (desk and credenza), `wall` (frames, clock, calendar, pinboard, lanyard hook), `props` (desk and shelf props) and `plant` (the bonsai). `bake/common.py` `ATLASES` sets their sizes. Every lightmap KTX2 has mipmaps.

Transcoders are served from `static/basis/` (three's `examples/jsm/libs/basis/`). Meshopt uses three's `MeshoptDecoder`.

## Lightmap encoding

`stored = sqrt(clamp(irradiance / lmMax, 0, 1))`, so the runtime decodes `irradiance = stored² × lmMax`.

`lmMax` is the scene-level glTF extra `lmMax` (one float). The night and glow bakes use the same `lmMax` as day. It is the 99.8th percentile of the day bake's brightest channel, so the top of the sun patch clips.

- Orientation: the lightmaps follow the glTF UV convention (texel row 0 is v = 0). Load them with `flipY = false`, the `KTX2Loader` default, like the GLB's own textures.
- Glow channels hold the irradiance of the emitter lit in white, so the runtime tint gives the colour:
  - R: the LED bar (`LED_WallWash` and the diffuser's emission) at the `render_lookdev.py` night level. `uLed = 1` with `MINT` reproduces the night render.
  - G: `Monitor_Backlight` and `Monitor_Spill` at their night power. `uMonitor = 1` with `MONITOR_TINT` reproduces the night render.

## Nodes and extras in `office.glb`

- **Static meshes**:
  - Merged per (group, material). Names are `S_<group>_<material>`. `<group>` is `room`, or a zone: `apps`, `showcase`, `clients`, `contact`, `playground`.
  - Zone groups sit under the empty `ZONE_<zone>`; picking walks up to it.
  - Each static mesh has `TEXCOORD_1` (the lightmap UV) and the extra `lm: "<atlas>"`.
  - Static vertices are in world space (identity node transforms).
  - The runtime material is `albedo(UV0) × decoded lightmap`, plus the glow term below, plus emission.
  - Transparent statics (`S_room_WindowPaneGlass`, `S_playground_Acrylic`, `S_showcase_wallclockglass`, the DJ deck's light lenses) carry a lightmap. The window pane and the acrylic render alpha-blended with it. The runtime draws the clear clock glass and the lenses as an additive `MeshPhysicalMaterial` with no lightmap: it picks near-white, smooth materials with an opacity from 0.2 to 0.3, the value `export_glb.py` writes for them.
  - Static materials with a metalness of 0.8 or more (`BrushedAlu`, `Steel`, the sash lock) render as a realtime `MeshStandardMaterial` with the env map, not the baked material.
  - `S_room_WallCore` (the wall-section caps and wall tops) has an emissive texture equal to its albedo, factor 0.3: a fixed section-cut glow, not scaled by any uniform.
- **Movers**:
  - Not baked. Each keeps its own node with the extra `dynamic: true`, under its zone empty when it has one.
  - Each is one mesh (one primitive per material), with its origin at its bounding-box centre.
  - The movers: `DYN_badge` (badge card and clip), `DYN_lanyard`, `DYN_engcard_<id>` (3), `DYN_binder_<id>` (2), `DYN_pincard_<id>` (3), `DYN_ball`, `DYN_die`, `DYN_dragonball`, `DYN_screen` (the display screen panel).
  - They render with `MeshStandardMaterial` or `MeshPhysicalMaterial`, an env map and contact shadows. They are hidden during the bake.
  - `DYN_screen` carries the extra `screen: true`. Its UV0 spans the full 16:9 screen, so the runtime can map live or snapshot textures onto it. Its material has a near-black base and `screen_day.png` as the emissive texture, factor 1.0.
  - `DYN_dragonball` keeps `KHR_materials_transmission` (amber glass) for a `MeshPhysicalMaterial`.
- **Emitters**:
  - The LED diffuser mesh `S_room_LEDDiffuser` has the extra `emitter: "led"`.
  - `S_apps_MonitorBacklight` has `emitter: "monitor"`. It is a 0.48 × 0.24 m panel just behind the display, facing the wall, where the `Monitor_Backlight` light sits. The scene had no such surface, so the bake pipeline adds it.
  - Each has an emissive colour of 1.0. The runtime scales the emission by its uniforms.
- **UV0**:
  - Real UVs. Tiled materials (oak floor, plaster, oak veneer, felt, concrete) are unwrapped at real-world scale, with the texture repeat baked into the UVs; no `KHR_texture_transform`.
  - Printed art uses 0–1 UVs.
  - Quantization (`KHR_mesh_quantization`): TEXCOORD_1 and in-range TEXCOORD_0 are normalized 14-bit integers. Tiled TEXCOORD_0 stays float, because it runs past 0–1.

## Runtime uniforms (one blended material for the baked static meshes)

```
lm      = mix(day, night, uNightMix)
glow    = glowTex.r * uLed * MINT + glowTex.g * uMonitor * MONITOR_TINT
colour  = albedo * (lm + glow) + emissive
```

- `uNightMix` animates from 0 to 1. The LED and monitor levels follow it, with no thresholds. The env map intensity stays at 1; the env map's day and night light sources cross-fade instead.
- The emitter meshes have an emission strength of 6 (LED) and 2 (monitor) at level 1 (`EMITTER_STRENGTH` in `src/data/office-next.ts`).
- `MINT` is `#25c2a0` in linear RGB: `(0.0185, 0.539, 0.352)`.
- `MONITOR_TINT` is `(0.165, 0.621, 0.462)` linear: the power-weighted mix of `Monitor_Backlight` (mint, 12 W) and `Monitor_Spill` (`(0.75, 0.95, 0.9)`, 3 W).
- Tone mapping exposure: day `2^0.45`, night `2^0.55`, interpolated by `uNightMix`. These match `render_lookdev.py`.
- Tone mapping curve: the browser uses three's `AgXToneMapping`, which has no look. The Cycles references and the posters use AgX with the "Medium High Contrast" look, so the browser is a little flatter. The gate sheets show the difference; matching it needs a custom tone-mapping chunk or references rendered with look "None". This is an open decision.
- The renderer's pixel ratio is the quality tier's cap; nothing else changes it.

## Quality tiers

| Tier | Lightmaps | DPR cap | Contact shadows | Other |
| --- | --- | --- | --- | --- |
| high | full | 2 | on | |
| low | `_lo` | 1.25 | off | |
| poster | none | n/a | n/a | No WebGL, a failed load, or `PerformanceMonitor` `onFallback`: show `poster-<mode>.webp` and the plain-view link. |
