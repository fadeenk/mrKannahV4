# The flyable office (`/office-next`)

A visitor flies a small drone through a closed version of the `/office` room. `/office` stays as it is: the two pages
share data, credits and a few helpers, and no page state.

To change something, start with [CHANGING.md](CHANGING.md): one recipe for each kind of change, how to run, check and publish
it, and the inputs that `main` does not hold. This file says how the parts fit and why.

| Part | Where |
| --- | --- |
| Page: in the menu and in search results, beside `/office`. Its credits page has a `noindex` tag | `src/pages/office-next/` |
| World: physics (`sim/`), drawing (`render/`), loading and the frame (`scene/`) | `src/components/OfficeWorld/` |
| Features, each with its own life and download | `src/components/OfficeWorld/{outside,use,sound,hunt,dragon,show,party}/` |
| What the visitor can use, by part of the world | `src/components/OfficeWorld/objects/` |
| Buttons, panels and touch controls on the page | `src/components/OfficeWorld/ui/` |
| Sizes, URLs, start position | `src/data/office-world.ts` |
| Files the page loads | `static/models/world/` |
| Scripts that make those files | this folder, on top of `design/office/v2/` |

## Rebuild the files

`run.sh <step ...>` runs the steps that you name. [scripts.md](changing/scripts.md) says what each one reads and writes, and
lists the options of every other script. `prepare` lays out the light maps anew, so bake, encode, probes and
export must follow it. `probes` and `export` read limits of the light that `encode` writes, so both follow a new `encode`.
`drone` can run alone. `export` can too, while `work/prepared.blend` and `work/bake_meta.json` belong
to the light maps in `static/models/world/lm/`. `prepare` stops when two parts of the room share a place in
a light map, because each would show the light of the other (`charts.py`).

- Blender unwraps a chart with the side ratio of the picture that is active in its material, and stretched charts land on
  each other. So `even_scale` in `charts.py` gives each material an empty picture while the charts are laid out.
- `back_books.py`, `back_textures.py` and `room_tiles.py` in `parts/` load in two Pythons: Blender's has no Pillow, the PC's has
  no `bpy`. So they import `PIL`, `bpy` and `mathutils` inside the functions.

`OFFICE_WORLD_OUT=<absolute folder>` sends the finished files somewhere else, so that the page keeps its files while you
try a change of the scripts. `dev.mjs --port 3121 --world <folder>` then shows the page with them. A trial still writes
`work/` and `src/data/bookshelf.ts`, and `drone` ignores the variable.

`src/data/bookshelf.ts` is written by `parts/back_books.py` from `books/*.json`: change those files, not the data file.

## How the parts fit

- `scene/stage.ts` owns the canvas and the frame loop, `scene/world.ts` loads the world and steps it.
- A feature is a function that gets a `WorldContext` and returns a `Feature` (`scene/feature.ts`). `scene/features.ts`
  lists them. One that fails leaves the rest of the world running.
- `steer` of a feature runs before the drone moves, up to three times in a frame, and returns true when the feature flies the
  drone itself. `click` returns true when the feature took the click. After a true the features behind it are not asked. `dt`
  is at most 0.05 s, so on a slow device the sum of `dt` runs behind the clock.
- Features, objects and the page talk through `Signals` (`sim/signals.ts`), never to each other. What changes every
  frame, such as the rain and the dragon's light, is a value that another feature may read, never write.
- Features start right after Enter, before the bonsai is in the room: wait for `world.whole` to find it. A place or an
  object that the visitor asks for before its listener has loaded waits in `Signals`. The first listener that comes with `on`
  takes that wish. One that only wants to know of `askPlace` or `askUse` listens with `overhear`.
- The thing in focus gets a quiet green light on its own meshes (`render/hint.ts`). Each object names them in `body`; a
  part of a mesh that holds other things as well also needs a box. A material made by hand takes the light with
  `outputNode = levels.hint.shown`. `STEP`, `TO_GREEN` and `TO_BLUE` there are fitted to the tone curve in `render/agx.ts`, so that
  dark, red and white things change alike, by about 9 of 255. After a change of that curve fit them again, with `hint.mjs`.
- Every sound is made in code (`sound/`); there are no sound files. The cheer of the party (`sound/crowd.ts`) is drawn
  once, off the main thread, after the visitor's first goal, and played as one piece.
- `render/tiers.ts` picks the graphics for the device and its steps (`render/steps.ts`), from the full picture down. A
  desktop card draws the screen's own pixels, up to 4K. `render/governor.ts` goes down when frames come late: first light
  goes that hardly shows, then the lit air, and the size last, to three quarters per side. `render/enlarge.ts` brings a
  smaller picture to the canvas; the lowest steps of a laptop shrink the canvas too. The full picture comes back after every busy time; only a try that was too much for
  the device makes it wait longer. A device that stays too slow gets the poster (`ui/poster.tsx`).
- `render/edges.ts` smooths edges after the tone curve. The four samples of a pixel cannot: they are averaged as light, so
  one of them on a lamp makes the pixel white.
- The visit starts in the light of the visitor's own clock. `modeAt` in `src/data/daylight.ts` says day or night for this page and
  for `/office`: it takes the sunrise and the sunset at 36 degrees north for the date, and turns the seasons round for the time zones
  far in the south. It asks for no location and sends nothing.
- `src/components/OfficeScene/clock-light.ts` reads the clock again every 15 seconds, once for the whole page. The light and the clock on the
  wall both take this one reading: with a reading of its own the wall clock would sweep to 10:00 or 22:00 at each dusk and dawn, because it
  shows the real time only while the light agrees with the sun.
- `sim/day-night.ts` decides which light shows. The dragon and the fountain show bring the night. Without them the last press of the
  button or of N counts, for the rest of the visit, and without a press the clock counts. So a dusk that passes behind the dragon
  shows when it has gone.
- The other light arrives last. The page's root says `data-later-light="coming"`, `"here"` or `"lost"`; a visitor who asks for
  that light before it is here gets it when it comes.
- What comes after the first picture compiles one tree at a time (`scene/turns.ts`), what the visitor needs first. The
  part that holds the place they fly to goes before all else, also its files. `scene/arrivals.ts` knows which places
  are still empty and has the page say so (signal `awaits`). Two trees at once break each other in three r187. Only
  the clouds, a few single quads, compile beside the queue.
- A visitor who leaves ends all of that: `disposeRenderer` stops the shaders in the middle, over private parts of
  three (test it after an update of three with `break.mjs --only leaveCompiling,leaveFlying`). A compile that is
  stopped never settles: code after an `await` of one does not run, and a feature that waits for one is never disposed.
  So listen to `window` or `document` only after the last `await`. On WebGL2 `disposeRenderer` also gives the graphics context
  back, because a browser keeps only a few, those of old pages included.
- Every file of the world comes through `scene/downloads.ts`, which tries three times. The code of a feature does too
  (`tryAgain`). The page says when a feature did not come (signal `lost`). `Decoder` in `scene/decoder.ts` parses nothing
  before its own files are here (`ready`): the loader would start workers that nobody can stop.
- The fifth goal of a visit (`PARTY_AT` in `sim/goal.ts`) brings the party, seconds long, and a trophy that stays
  (`party/`). `party/party-time.ts` holds it back while the dragon is called or flies, while the fountain show runs and
  while lightning is in the sky; lightning in turn waits for its end (`noLightning`). Its light has no lamp of
  its own: it dims the room (`levels.house`), gives the light strips another colour (`levels.strips`) and flashes where
  a goal flashes (`levels.party`). The drone's light reads `levels.mint` and stays as it is.
- The trophy stands in the gap between the goal and the riser. `LID` in `party/trophy-place.ts` keeps the ball out of
  it; its end follows `TABLE` in `parts/back_stage.py`.
- A wish for the fountain show that comes before the show waits in `show/show-wish.ts`. The
  world calls the show lost when it is neither in `features` nor in `starting` (`scene/world.ts`).
- `stretchAt` in `sim/airspace.ts` says how many times faster than in the room the drone flies at a place, and
  `sim/rail-push.ts` gives it the push over the balcony's rail. The push only strengthens what the visitor asks for, and
  a drone that the autopilot flies gets none. Tune both by flight, with `rail.mjs`.
- A part is solid (`world.part`) up to some seconds before it shows (`world.shown`). Name, light or point at a thing
  only once it shows. Change its materials directly after `await world.part(name)`, before any other `await`: the part compiles
  right after that, and a material that changes later goes out for a moment.
- `back.glb` and `balcony.glb` stream in after Enter. Each comes from a module in `parts/`. `part.py` builds one alone
  in a few seconds, without a bake, and `?preview=back` shows it on the test server. Such a module has `EMITTERS` (material to
  `EmitterKind` of `render/surfaces.ts`), `MOVERS` (node to the names of its objects), `build(B, coll)` and `light(add, day, night)`;
  `TEX_PX` and `TILE_PX` are optional. `build` empties its collection first: the preview opens a room that already holds the part,
  and a second `Lamp` would get the name `Lamp.001`, which nobody finds.
- The walls, the floor and the ceiling are two shells that meet edge to edge. `close_joint` in `world.py` pushes one of them 1 mm into
  the other, because single pixels of the sky show through the joint. It runs in `export`, after the bake: an overlap bakes black.
- The balcony has a sun of its own (`Sun_Outdoors`). The room's sun is far brighter, so that a closed room is light by
  day, and light linking keeps it off the balcony.
- The goal's bars come from `GOAL` in `world.py`, its net, its collision and the count from `GOAL` in `sim/goal.ts`.
  Change both together. `STAGE_X` in `sim/goal.ts` follows `X0` in `parts/back_stage.py`.
- `sim/nooks.ts` closes two pockets for the ball, and no test compares its numbers with the furniture. The first entry follows
  `SEAT` and `TABLE` in `parts/back_stage.py`. The second follows the plant (`fig_tree` in `parts/back_shelf.py`) and the corner of
  the room behind it.

## The city outside

- Code draws all of it (`outside/`): no model, picture or map file loads for it. `layout.ts` places the row of
  landmarks, `quarter-lots.ts` the houses, `sites.ts` the two larger buildings and the air of the drone.
- The city is an invented arrangement of the Las Vegas Strip. It names no hotel, no street and no compass direction, and
  it matches no real place: keep it so in code, texts and commits.
- The view from the rail was judged as a picture: `layout.test.ts` holds each landmark to its place and height, and
  `sites.test.ts` keeps larger buildings under the feet of the landmarks.
- The first picture draws only the lots that the window shows. The rest grows in pieces after it (`pieces.ts`), and
  what draws shadows waits for `city.whole`.
- `FacadeWriter`, `KeyWriter` and `LampMap.add` run once, before the first picture, for up to a million points. Keep plain loops and
  numbers there: a new `Vector3` or a small array for each point makes everybody wait longer for Enter.
- While the camera and the drone are both in the room, everything outside takes the bounds of the window opening
  (`outside/through-window.ts`), so it is drawn only when the window is in the picture. The drone counts too, because its lamp draws
  shadows from where it is.
- A larger building comes with five things: its shapes for `city.stand()`, its `MASSES` for the height map in `city.ts`,
  a collider for `solids`, crowns of its trees in `air-solids.ts`, and the same collider in `use/test-quarter.ts`, so
  that the tests of the way home and of being stuck know it. `closeSite` keeps the drone off its site until the
  collider is there, or the building could get up around the drone.
- Depth is reversed (near is 1, far is 0) where the browser can do it. Compare and move depths only through
  `render/depth.ts`, which knows both orders. A WebGL2 browser without `EXT_clip_control` cannot do it: there one step of depth is
  about a metre at the far end of the city, and faces flicker that are calm on your computer. `roughDepth()` is 1 there, so that a
  shader can keep more distance.
- The balcony itself is baked (`parts/balcony.py`); the house around it is drawn (`outside/house*.ts`). Their walls meet
  in one plane, so a change of the plaster in one needs the other.

## What the page expects from the files

- The `.glb` files hold the points of a mesh as fractions, and the `scale` of the mesh turns them into metres. So `positionLocal` in a
  shader is not in metres: `scene/leaves.ts` converts it, and the shell of the drone goes from -1 at its nose to 1 at its tail.
- `world.glb`: what the first picture needs. Mesh names and zones as in `../v2/RUNTIME_CONTRACT.md`. The scene extras
  `dayMax`, `nightMax` and `glowMax` hold the light that a full texel stands for.
- `bonsai.glb`: a third of the room's triangles, so it follows the first picture. `parts/bonsai.py` grows it. It turns,
  so it has no light map, and the shade between its needles is in the vertex colours.
- `lm/<atlas>_<day|night|glow>.ktx2`: day and night hold the square root of the light, glow the cube root. Glow keeps
  the LED bar in red, the monitor's backlight in green and the monitor's own light in blue. Each mode has a maximum of its own,
  because the night on the scale of the day shows steps in 8 bits. `encode_world` in `world.py` cuts the day at 9: the patch of sun is
  white on the screen from there on, and a higher maximum takes steps from the rest of the room.
- `lm/*_lo.ktx2`: each map at quarter size. The visit starts on the glow and on the light of the clock in this size, and the full
  maps replace them. The other light loads last, at full size only.
- `probes.bin`: light in the open air, for the drone, the ball and metals. Nine float32 in the page's axes (first point, step,
  counts), then RGB bytes for day, night and glow, encoded like the light maps. Each of the three holds six whole grids, one for each
  direction (+X, -X, +Y, -Y, +Z, -Z). In a grid X runs first, then Y, then Z.
- `drone.glb`: nose along -Z, four `ROTOR_*` nodes with `spin`, and `LAMP` where the headlight sits.

## Rules that the code cannot show

### Shaders and materials

- Materials are node materials. `WebGPURenderer` rejects `ShaderMaterial` and `onBeforeCompile`, and every effect
  must run on both backends from one source.
- Take each slope (`dFdx`, `dFdy`, `fwidth`), each depth comparison and each `texture()` without `.level()` or `.grad()` before the
  first `If` whose condition differs from pixel to pixel. Inside such a branch the pixels along its border come out wrong, on some
  graphics cards only. No error says so: three r187 switches the browser's check off, except in Firefox.
- A number that is equal at all corners of a face still arrives a little different at each pixel. Round it in the shader before it
  picks something through `hash2()`, `floor()` or a comparison, as `outside/house-material.ts` does with `SEEDS`. Otherwise some
  cards show speckles.
- What gets smaller than a pixel flickers as soon as the drone moves, and a still picture does not show it. Draw a line, a lamp or a
  star at least a pixel wide and take its light down by the same share (`pixelAt` in `render/pixel-size.ts`). Fade a fine pattern into
  its mean (`covered` in `outside/rooms.ts`).
- The time to compile a shader grows much faster than its length, and before Enter everybody waits for the slowest one.
  Give each kind of surface a draw of its own (`outside/by-kind.ts`), take a dear sum such as the sky once for all
  branches, and let what the opening view does not show get up after the first picture (`outside/raise.ts`).
  `start.mjs` finds a shader that is too long.
- Two materials share one shader only when they are alike in all but their numbers and colours. A number that is 0 in one of them and not
  in the other counts as a difference: so `layer` and `turn` in `render/detail.ts` count from 1, and `bump` and `tone` there are small
  but never 0. A node that is made for each material counts too: materials with the same extra light share one node object, as `lantern`
  in `objects/back/stage-light.ts` and `lightPages` in `objects/back/library.ts`.
- three draws a material that is `transparent` and `DoubleSide` twice, first the backs and then the fronts, each with a shader of its own.
  Set `forceSinglePass = true` when its light only adds up or its depth keeps the order, as `outside/beam.ts` does.
- Two texture slots of a shader that hold the same texture while it is built become one slot for good. A slot that
  waits for its picture needs a stand-in of its own, with the filters of the real picture (`blankLightmap` in `render/surfaces.ts`).
  With the filters that a `DataTexture` has by itself three writes a WebGPU shader that reads single texels, and the picture that
  arrives later shows as squares.
- One pixel that is infinite or not a number turns the whole picture black, because the bloom spreads it. At the rim
  of a far triangle the card reads positions far outside of it: limit what goes into `exp()`, and keep the base of
  `pow()` at zero or more. `normalize()` and `transformDirection()` divide by the length: give a vector that can be zero a least length
  first. A square is `pow2()`: for `pow(x, 2)` with a negative `x` some graphics drivers give no
  number, and a check on this computer does not show it. The cameras that capture the room's reflections are mirrored,
  so the scale of their projection is negative (`render/pixel-size.ts`): one broken pixel there makes the room black
  and shows in no view. `pixels.mjs` looks for such pixels in views and in the capture; run it after a change of a
  shader. On WebGPU about one random view in 1,000 still has such a pixel: `sceneAt` in `render/pipeline.ts` makes it
  black before the bloom, so keep that.
- Read the picture behind a thing with `viewportTexture` and a `FramebufferTexture` of your own, as `outside/glass.ts` does. three keeps one
  `viewportSharedTexture` for the whole page, and the renderer of the next visit gets it in the wrong format.
- The window pane (`renderOrder` 6) paints the picture behind it again, bent by the drops (`outside/glass.ts`). A clear thing outdoors
  draws before it, as the dragon (1 to 4) and the rain (5) do, or the drops do not bend it. A clear glow in the room that can stand
  before the window draws after it, as `hunt/glows.ts` (8) does, or the pane paints over it. It shows only at night, with drops on the
  glass.
- The film grain in `render/pipeline.ts` keeps a strength of 0.006 in the dark. That just hides the steps of eight bits in the night
  sky: less shows bands, and more makes the stars tremble.

### What comes when

- A material made after the start never stops the flight: what wears it shows a moment later, once it is compiled
  (`compileAside` in `render/renderer.ts`, over a private part of three: test it after an update of three). To give a
  thing that already shows another material, wait for `world.compile` first, or the thing goes out for that moment.
- A picture that is drawn only once, off the screen, cannot wait for that: it stays empty, and nothing reports it. Draw an empty thing with
  its material first (`nothingDrawn` in `outside/court-geometry.ts`), give it a material that has already drawn (`like` in
  `outside/light-view.ts`), or draw again until a draw counts (`draw` in `outside/house-shadows.ts`).
- An unlit lamp stays in the scene, with an intensity of 0. Removing a light compiles every material again.
- The air and the dust read the shadow map of the headlight, which exists only after the lamp has drawn once. So `begin` in
  `scene/world.ts` draws the scene before it compiles the dust. In the other order the beam shines through solid things for the whole
  visit, without an error.
- `make` in `objects/back/stage-light.ts` waits for `libraryOf(world)` and does not use the result. Keep it: the books then get their
  changed materials in the moment when the part `back` arrives. For the same reason the lamp's beam is drawn once without power.
- A thing that comes later and casts the lamp's shadow needs a plain mesh on `SHADOW_LAYER` for it. A material with
  nodes of its own gets a shadow shader of its own, and that is built in the middle of the flight.
- The coat of the last visit is on the drone before the first picture compiles (`scene/first-coat.ts`), because the
  drone must not change while the visitor looks. So a skin's shader is one that everybody who wears it waits for:
  `start.mjs --coat <id>` shows what a skin costs.
- The page itself imports `objects/back/landing-plan.ts`, before Enter. Import no three.js there.
- Import from `src/components/OfficeScene/` only modules without `@react-three/*`: those bring a second renderer.

### The camera

- The camera's matrices belong to a flat picture, and outdoors the visitor sees it bent (`render/lens.ts`, the Panini projection). A
  place in the window goes through `camera.toFlat` before `unproject` or a ray, and a projected point through `camera.toWindow`
  before it is a place in the window. Indoors both change nothing, so a mistake shows only on the balcony. The size of
  the view is `camera.lens`, not `camera.fov`.
- `flat` in `render/pipeline.ts` repeats `flatOf` of `render/lens.ts` for the graphics card, and no test compares them. Change both, or the
  label and the click miss the things outdoors.
- With `spare` the flat picture is as wide in the room as it must be outdoors, although its rim does not show there. So its
  buffers keep one size, and the picture does not stop on the way through the window.
- While a panel is open, `ViewShift` in `use/framing.ts` moves the picture aside: the middle of the view is `camera.middle`, not the middle
  of the window. It writes `camera.view` itself, because `setViewOffset` of three also changes the aspect, which belongs to
  `scene/stage.ts`.
- To put the camera somewhere else, set `drone.watch` to a function that places it. It runs after the camera's place behind the drone
  and before the features, because each feature reads the camera to find what the visitor points at: a feature that moves the camera in
  its own `update` comes too late. Set it back to `null` only while it still holds your own function. While it is set, the lens is the one
  of the room, also outdoors.
- Cars outside the view are not drawn (`outside/car-sight.ts`). The camera that counts is the one of the frame, also in
  the show and at the tiny door.
- The mirrors of the room hold its last picture, so nothing is captured while the party is on (`scene/world.ts`).

### The visitor and the page

- No light flashes more than three times in a second. `party/party-light.test.ts` counts the flashes, together with the
  one of the goal: measure a new light there too.
- `?renderer=webgl` forces WebGL2. `?debug` puts the world on `window.officeWorld`. `?features=use,hunt` loads only
  those features. `?tier=desktop|laptop|phone|weak` and `?quality=airSteps:0,samples:1` try other graphics.
  `?poster=slow|unsupported|load|stopped` shows the page without the world.
- What several objects share, such as the shelf's life or the books, ends with the world: a reaction made from it
  has no `dispose`. `Reactions` calls that when one object breaks, and it would end the others too.
- The browser keeps four facts for the next visit, and no other: the sound (`office-sound`), that the dragon came
  (`office-dragon`), that the visitor scored five goals in one visit (`office-goals`) and the drone's coat
  (`office-coat`). A fifth one is Fadee's decision.
- What stays in view at the bottom of an object's panel goes into `PanelFoot` (`ui/panel-kit.tsx`). A `sticky` element
  stops above the padding of the scrolling text, and the text shows below it.
- Use `deferred()` (`scene/deferred.ts`) in place of `Promise.withResolvers`, which some browsers of our visitors do not have.

## Check it

`npm run test:office` runs the unit tests, without a browser. `dev.mjs` serves this page alone on port 3120, and the `.mjs` files beside it
fly the real world in a browser. [CHANGING.md](CHANGING.md), section 4, says which check a change needs, and
[scripts.md](changing/scripts.md) what each one looks at, its options and how to read its output.

A real mouse capture holds the computer's own mouse on Windows, so `open-world.mjs` plays it inside the page
(`free-mouse.mjs`). The browser's own capture needs a look by hand.

Measure the frame rate with nothing else on the GPU.
