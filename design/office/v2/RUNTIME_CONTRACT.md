# Office v2: bake-to-runtime contract

The Blender bake pipeline (`design/office/v2/bake/`, `export_glb.py`) writes these files. The R3F runtime (`src/components/OfficeNextScene/`) reads them. Change this file first when either side needs a change, so both sides stay in step.

Colour chain: `RESEARCH.md` §3.3 option B. Lightmaps hold linear irradiance; the runtime renders with `AgXToneMapping`, and the movers use the same tone mapping.

## Files (all under `static/models/office-next/`)

| File | Content |
| --- | --- |
| `office.glb` | Every static and moving mesh. Geometry is meshopt-compressed (`EXT_meshopt_compression`). Textures are KTX2 (`KHR_texture_basisu`): UASTC for text-heavy art (frames, cards, binders, calendar, badge, screen snapshots), ETC1S for flat or tiled albedo. |
| `lm/<atlas>_day.ktx2`, `lm/<atlas>_night.ktx2` | Baked diffuse lighting (direct + indirect, colour off), UASTC, non-sRGB, encoded as below. |
| `lm/<atlas>_glow.ktx2` | Emitter-only bakes, encoded the same way: R = LED bar, G = monitor backlight and spill. B is unused. |
| `lm/<atlas>_<day\|night\|glow>_lo.ktx2` | The same at half resolution, for the low quality tier. |
| `poster-day.webp`, `poster-night.webp` | Cycles render from CAM_Overview at 1600 px wide, transparent background composited on the page colour. These are the loading and fallback posters. |

Transcoders are served from `static/basis/` (three's `examples/jsm/libs/basis/`). Meshopt uses three's `MeshoptDecoder`.

## Lightmap encoding

`stored = sqrt(clamp(irradiance / lmMax, 0, 1))`, so the runtime decodes `irradiance = stored² × lmMax`.

`lmMax` is the scene-level glTF extra `lmMax` (one float). The night and glow bakes use the same `lmMax` as day.

## Nodes and extras in `office.glb`

- **Static meshes**:
  - Merged per (group, material). Names are `S_<group>_<material>`. `<group>` is `room`, or a zone: `apps`, `showcase`, `clients`, `contact`, `playground`.
  - Zone groups sit under the empty `ZONE_<zone>`; picking walks up to it.
  - Each static mesh has `TEXCOORD_1` (the lightmap UV) and the extra `lm: "<atlas>"`.
  - The runtime material is `albedo(UV0) × decoded lightmap`, plus the glow term below, plus emission.
- **Movers**:
  - Not baked. Each keeps its own node with the extra `dynamic: true`, under its zone empty when it has one.
  - The movers: `DYN_badge` (badge card and clip), `DYN_lanyard`, `DYN_engcard_<id>` (3), `DYN_binder_<id>` (2), `DYN_pincard_<id>` (3), `DYN_ball`, `DYN_die`, `DYN_dragonball`, `DYN_screen` (the display screen panel).
  - They render with `MeshStandardMaterial` or `MeshPhysicalMaterial`, an env map and contact shadows. They are hidden during the bake.
  - `DYN_screen` carries the extra `screen: true`. Its UV0 spans the full 16:9 screen, so the runtime can map live or snapshot textures onto it.
- **Emitters**:
  - The LED diffuser mesh has the extra `emitter: "led"`, and the display backlight surface has `emitter: "monitor"`.
  - Each has an emissive colour of 1.0. The runtime scales the emission by its uniforms.
- **UV0**:
  - Real UVs. Tiled materials (oak floor, plaster, oak veneer, felt, concrete) are unwrapped at real-world scale, with the texture repeat baked into the UVs; no `KHR_texture_transform`.
  - Printed art uses 0–1 UVs.

## Runtime uniforms (one blended material for all static meshes)

```
lm      = mix(day, night, uNightMix)
glow    = glowTex.r * uLed * MINT + glowTex.g * uMonitor * MONITOR_TINT
colour  = albedo * (lm + glow) + emissive
```

- `uNightMix` animates from 0 to 1. The env map intensity, LED level and monitor level follow it, with no thresholds.
- `MINT` is `#25c2a0` in linear RGB.
- Tone mapping exposure: day `2^0.45`, night `2^0.55`, interpolated by `uNightMix`. These match `render_lookdev.py`.

## Quality tiers

| Tier | Lightmaps | DPR cap | Contact shadows | Other |
| --- | --- | --- | --- | --- |
| high | full | 2 | on | |
| low | `_lo` | 1.25 | off | |
| poster | none | n/a | n/a | No WebGL, a failed load, or `PerformanceMonitor` `onFallback`: show `poster-<mode>.webp` and the plain-view link. |
