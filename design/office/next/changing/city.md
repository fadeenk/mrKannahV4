# The city, the sky, the balcony and the show: recipes

`../CHANGING.md` says how to set up, what **preview** and **full rebuild** mean, and how to run a check. The paths here are short in the
way of its table. A bare file name stands in the folder that the same line named last.

- Units are metres. +Z points away from the house, +X to the visitor's left, Y up.
- The city is an invented arrangement. Give no landmark, street or sign the name of a real one.
- Press 8 to fly to the balcony, and N to change between day and night. `?debug&features=outside` loads the city without the other
  features, so it shows sooner.
- `officeWorld.place([x, y, z], yaw, pitch)` in the console moves the drone, and the camera follows. The point must lie in the air where
  the drone may fly, or the next step pulls it back.
- After every change of a shader or a material run `pixels.mjs` and `start.mjs`. The first finds broken pixels, the second finds
  shaders that are too long.
- Some sums are written twice, once for the page and once for the shader: `signalAt`, `pathAt`, `highAt`, `alongLane`, `toPool`,
  `placeOf`, `bentOf`, `dropAt` (`flight` in `show/flight.ts`), `shoreAt` (`withinShore` in the same file), `pastAsphalt` (`asphaltAt` in
  `outside/road-light.ts`), `lightOf` (its part for a lamp on a wall stands again in `LampMap.add`, in the same `outside/lamp-map.ts`: the test
  reads the first, the page draws the second), `toIsland` in `outside/road-island.ts` (also in `pastAsphalt`, in `asphaltAt` and in the ground's shader in `outside/streets.ts`).
  Change both.
- Everything outside that moves takes its time from `weatherOf(levels).clock`, never from `levels.time`. That clock stands still for a visitor
  who asked for less motion.
- Speed outdoors, the soft edge of the air and the push over the rail: [play.md](play.md), "Flight".

## The row of landmarks

### Move a landmark, or make it higher or wider

- **Edit**:
  - `outside/layout.ts`, `LANDMARKS`: `az` is degrees to the visitor's left, `z` is the distance, `wide` and `high` are full-size metres. The page draws them at `SCALE` (0.5).
  - `high` raises only some of them. The table shows where the other heights stand.
  - `wide` widens only `pyramid`, `curved-pair` and `blue-glass`, and sets the gap of `twin-glass`. The others have the numbers of their
    width where their heights stand, or in their own method in `towers-plan.ts`.
  - Write the new height and width into `LANDMARKS` in each case. The tests, the light on the wet road and the shade of the row read them
    there, and not from the shape.
  - `outside/row-feet.ts`: the low halls, shops and signs before the towers have fixed places. Move them by hand (`leftFeet`, `middleFeet`, `rightFeet`).
  - `outside/layout.test.ts`, `JUDGED`: write the new height and middle in pixels. Do it only after the owner has accepted a picture.
  - `outside/towers.test.ts`, `REACH`: write how high the walls of that hotel reach now.

| Landmark (`id`) | What sets its height |
| --- | --- |
| `gold-hotel`, `green-slab`, `campanile-hotel`, `red-glass`, `blue-glass`, `pyramid`, `eiffel` | `high` in `LANDMARKS` |
| `castle` | `high` for the caps only; the walls have a number in `castle()` in `towers-plan.ts` |
| `curved-pair` | `high` for the far tower; the near one has a number in `curvedPair()` |
| `roman-hotel` | `high` for the middle temple; the others have numbers in `romanHotel()`. It moves aside when `wide` of `lake-hotel` grows |
| `fountains` | `high` for its light on the wet road and the drops (`strip-band.ts`). The water has a height of its own: `TALLEST` in `show/show-score.ts` |
| `little-manhattan`, `twin-glass`, `lake-hotel`, `bronze-pair` | numbers in their own methods in `towers-plan.ts` |
| `tall-tower` | `LEVELS` in `tall-plan.ts`; its hotel has numbers in `tallHotel()` in `towers-plan.ts` |
| `wheel` | `AXLE`, `RIM`, `CABIN_AT`, `CABIN` in `wheel-plan.ts` |
| `sphere` | `RADIUS` and `CENTRE` in `sphere.ts` |

- **Rebuild**: none. Code draws the whole row in the browser.
- **See**: 8, by night and by day. Look also from the far side of the open air with `officeWorld.place`.
- **Check**:
  - `layout.test.ts`: the judged heights, and all inside 590 m. Neighbours among the six key landmarks cover at most a quarter of each other. The ball stands free of the wheel, and the moon free of the tall tower.
  - `towers.test.ts`, `keys.test.ts`, `stream.test.ts` (no flyover before a key landmark), `sites.test.ts` (the larger buildings stay under the feet of the row).
  - Browser: `rail.mjs`, `pixels.mjs`.
- **Watch out**:
  - The picture is composed for one eye, `RAIL_EYE` in `layout.ts`. Judge a change from there first.
  - The water mirrors only `lake-hotel`, `eiffel` and `wheel`. The height of that hotel is a plain number there (`rowInWater` in `fountains.ts`).
  - The ends of `FLYOVERS` and `LAKE_DRIVE` in `stream-plan.ts` follow the landmarks. The palms keep the key landmarks free by themselves.
  - `FREE_SKY` in `row-feet.ts` keeps the sky behind the iron tower empty. Move it together with `eiffel`.
  - `farTowers` in the same file keeps the far towers low behind the ball and the wheel, between -2 and -27.5 degrees. Move these two angles with `sphere` and `wheel`.

### Change the look, the windows or the neon of a hotel

- **Edit**:
  - `outside/towers-plan.ts`: one method for each hotel gives its walls, steps and roofs.
  - `outside/towers-styles.ts`: `STYLES` holds the kinds of wall, with window size, colours and share of lit windows. `SIGNS` holds the neon shapes.
  - `outside/towers-material.ts` reads the rows of that table by number (`ROWS`). Add a column in both files.
  - `outside/strip-band.ts`, `SHINE`: the light of this landmark on the wet road, the rail and the drops. Make it agree with the new look.
  - The six key landmarks have their own files: `pyramid-plan.ts`, `pyramid.ts`, `beam.ts`, `lattice-tower.ts`, `keys-material.ts`, `tall-plan.ts`, `tall-tower.ts`, `wheel.ts`, `sphere.ts`, `fountains.ts`.
  - The glitter of the iron tower: `GLITTER` in `keys-material.ts`, in seconds. It rests for a visitor who asked for less motion.
- **Rebuild**: none.
- **See**: 8 by night. Rain shows the mirror on the road (see "Weather").
- **Check**: `towers.test.ts` (each style is in use, share of lit windows, under 60,000 triangles), `strip-band.test.ts`, `keys.test.ts`. Browser: `pixels.mjs`, `start.mjs`.
- **Watch out**:
  - A thing on a wall of the row stands at least `PROUD` (3.2 m, `row-writer.ts`) before that wall. Closer things flicker.
  - Neon has invented shapes only: no letters, no logo, no known mark.
  - `lattice-tower.ts` writes the faces of the iron tower from the far ones to the near ones, because the lattice is clear and writes no depth. Put a new part at its place in that order, for the rail and for the camera of the show. No test sees it.
  - `plainColor()` in `row-writer.ts` gives one shared `Color` for each hex name. Take `colorOf()` before you call something that changes it, such as `multiplyScalar`, or every wall of that colour changes.
  - No light may flash more than three times a second.

### Add a landmark

- **Edit**, all in `outside/`:
  1. `layout.ts`: an entry in `LANDMARKS`. Set `key` only for one of the main six; a test wants exactly six.
  2. `towers-plan.ts`: a method that draws it. Call it with `draw(...)` after `this.feet()` in `build()`, as the hotel of the tall tower does.
  3. `towers-styles.ts`: a style, when no present one fits.
  4. `strip-band.ts`: an entry in `SHINE`.
  5. `row-shade.ts`, `addKeys`: only when it is not made by `towers-plan.ts` and must throw a shadow.
  6. Tests: a row in `JUDGED` (`layout.test.ts`) in the same order, and one in `REACH` (`towers.test.ts`) in the order of `build()`.
- **Rebuild**: none.
- **See**, **Check**: as for "Move a landmark".
- **Watch out**: the row draws its random numbers from one sequence. A hotel that comes before the others in `build()` changes the look of all that follow.
- In `towers-plan.ts` and `row-feet.ts` heights are drawn metres over the street, and `m()` makes them from full-size ones. What goes to `this.shapes` is a height in the world, so add `STREET_Y`. The points of a front run from the visitor's left to the right (falling x), or its walls look away.

---

## Sign, ball, wheel, fountains

### Change the words or the letters of the welcome sign

- **Edit**:
  - `outside/sign-letters.ts`: `FRONT_RED`, `FRONT_BLUE`, `BACK_RED`, `BACK_BLUE` hold the words. `MAKER` holds the mark of the sign's maker.
  - The word on the seven discs stands in two files: `sign-plan.ts` and `letters()` in `welcome-sign.ts`. Change both, and `DISCS` when the number of letters changes.
  - Letters are strokes, not a font. `BLOCK` and `SCRIPT` hold only the letters that the sign uses now. Draw a missing letter there first.
  - A letter is a list of strokes, `x,y` points in a box one unit high. `|` parts two strokes, and `~` before a stroke makes it a smooth bow, up to a `/`. An end of a straight stroke above 1 or under 0 is cut level with the edge of the letter.
  - `fromDisc` in `welcome-sign.ts` repeats the places and the number of `DISCS` as plain numbers, for the shadows and the light of the discs on the panel. No test compares them.
- **Rebuild**: none.
- **See**: 8, then fly down the road. The sign stands on the island before the crossing.
- **Check**: `keys.test.ts` (words inside the frame, size and place of the maker's mark, legs on the island, solids around the whole sign). Browser: `pixels.mjs`.
- **Watch out**:
  - The owner decided to keep the sign as it is, with its words and the maker's mark. Ask before you change either.
  - `write` in `welcome-sign.ts` counts in pixels of the sheet, and not in metres with `pen.scale()`: a canvas rounds the end of a line by the size that the line has before the transform.

### Move the welcome sign, or change its size

- **Edit**: `outside/sign-plan.ts`, `SIGN` (`z`, `scale`). The mirror on the road, the solids and the plants around it follow. `x` is the
  middle of the road (`GRID.x`), and `keys.test.ts` wants it to stay there.
- **Rebuild**: none.
- **Check**: `keys.test.ts` (on the island, behind the call place of the hunt, before the crossing), `quarter.test.ts` (4 m free of plants), `sites.test.ts`. Browser: `rail.mjs`.

### Change the pictures on the big ball

- **Edit**:
  - `outside/ball-pictures.ts`, `DRAW`: one function for each picture. `p` is the place on the ball as a unit vector: x to the right, y up, z to the viewer. The part that shows over the roofs has its middle 25 degrees above the equator.
  - `outside/ball-program.ts`: `PICTURES` (names), `NIGHTS`, `RAINS`, `DAYS` (order), `PERIOD` (26 s for one picture), `CROSSING` (3 s).
  - `ball-program.ts`, `MEANS`: the mean light of each picture. It lights the rail, the wet road and the roofs, so it must agree with the picture.
- **Rebuild**: none for the pictures. With the test server on, run `node design/office/next/ball-mean.mjs`, and put the table that it prints into `MEANS`. An older Node 22 needs `--experimental-strip-types`.
- **See**: 8 by night. Clear weather plays `NIGHTS`, rain plays `RAINS`, and the moonrise comes once after each rain.
- **Check**: `keys.test.ts` (no picture in `NIGHTS` or `RAINS` follows itself, also from the last to the first; it does not look at `DAYS`; mean light changes slowly; the ball stands still for a visitor who wants less motion). Browser: `pixels.mjs`.
- **Watch out**:
  - A new picture needs a place in `NIGHTS`. `ball-mean.mjs` finds only `rings` in `RAINS`, and gives a wrong measure for any other picture that is not in `NIGHTS`.
  - Keep the three lists equally long. The ball changes between them in the middle of the list. So a picture of `NIGHTS` may have the same place in `RAINS`, but not the place before or after it: it would have two ages during the change. `DAYS` does not keep this rule.
  - Keep the mean light low: no value in `MEANS` is over 0.33. A brighter picture turns the whole balcony its colour.
  - `age` is in seconds, but for `moonrise` it runs from 0 to 1. With less motion the ball shows each picture at second 19 (`STILL_AGE`), so a new picture must be full by then.
  - `ball-mean.mjs` measures a picture from second 2.7 on, when the change from the last one is nearly over. With a longer `CROSSING` change this number in `moment` there, or `MEANS` holds a mix of two pictures.
  - Use own pictures only: no face, no eye, no sports ball, no advert, and no grey ball with one curved line.

### Change the wheel

- **Edit**: `outside/wheel-plan.ts` (`TURN` seconds for one turn, `CABINS`, sizes) and `outside/wheel.ts` (`rimColor`, `LAP` for the running colours).
- **Rebuild**: none.
- **See**: 8 by night.
- **Check**: `keys.test.ts` (one turn takes 200 to 280 s, the lowest cabin is clear of the street), `layout.test.ts` (free of the ball).

### Change the lake or the fountains at rest

- **Edit**: `outside/lake-plan.ts` (`LAKE`, `BANK`, `WATER_Y`), `outside/fountains.ts` (water and its mirror), `src/components/OfficeWorld/show/jets.ts` (`GROUPS`, `LINE`, `RINGS`: where the nozzles stand).
- The number of jets for each kind of device is `jets` in `src/components/OfficeWorld/render/tiers.ts`.
- **Rebuild**: none.
- **See**: 8 by night, and the show from the rail's button.
- **Check**: `keys.test.ts` (water stays free), `show/show-score.test.ts`, `show/show-eye.test.ts` (whole lake in the picture). Browser: `show.mjs`.
- **Watch out**:
  - A wider lake must stay inside `LAKE_WEDGE` in `layout.ts`. The houses leave that wedge free.
  - Keep the water 1 m over the street (`WATER_Y`): so far away the picture cannot tell two closer heights apart, and they flicker. The same height stands as `WATER` in `stream.ts`, in metres over the street, for the images of the car lamps in the lake.
  - The lamps on the bank (`shore` in `fountains.ts`) are two pixels wide from the rail. Smaller ones flicker.

---

## Houses

### Change one kind of house

- **Edit**, all in `outside/`:
  - `homes.ts`: `ranch`, `gabled` and `tall`, with their floor plans in `PLANS`.
  - `relatives.ts`: `desert`, `fifties` and `patio`, with their own colours.
  - `yards.ts` (paths, walls, pools, bins) and `plants.ts` (what grows there).
  - For a new kind also `Kind`, `KINDS` and a column in `SHARES`, in `quarter-lots.ts`.
- **Rebuild**: none. The solids for the drone come from the same shapes.
- **See**: 8, then fly over the houses, by day and by night.
- **Check**: `quarter.test.ts`, `quarter-air.test.ts` (no hole and no back of a face from the air). Browser: `rail.mjs`, `pixels.mjs`.
- **Watch out**:
  - Two flat faces that lie closer than 6 cm need `lift`, or they flicker. The test finds them.
  - A thin thing that one can see from behind, such as a sign on a pole, gets `lift` on one single face, never on a box. The far side of a lifted box shines through what stands before it (`plateAt` in `street-furniture.ts`).
  - One more `rnd()` in `yards.ts` changes all that the yard draws after it, in every garden. Take the new number from `luck()`, which stands apart.
  - Keep the mean of `roomBehind` (`rooms.ts`) at about 1. Far windows show 1 in its place (`quarter-openings.ts`), so with another mean they change their light as one flies nearer.
  - The bounding spheres in `quarter-writer.ts` and `plants.ts` are fixed numbers, because three needs 20 ms to find one. three also sorts the draws by their middles: with the houses at z 0 and the plants at z 14 walls hide leaves before these cost a pixel.
  - All houses together stay under 280,000 triangles. The nearest lots are drawn with every detail.

### Change a colour of the houses

- **Edit**: `outside/home-builder.ts`: `STUCCO` (walls), `TILES` (roofs), `TRIM`, `DOORS`, `GARAGES`.
- When you add or remove a wall or roof colour, change `WALL_COLORS` or `ROOF_COLORS` in `outside/quarter-lots.ts` to the new count.
- **Rebuild**: none.
- **Check**: `quarter.test.ts` (no two side neighbours share a kind, a wall colour or a roof colour).
- **Watch out**: a new count deals the colours of all houses again.

### Change how often a kind of house appears

- **Edit**: `outside/quarter-lots.ts`, `SHARES`. The three rows are the middle of the picture, the part between, and its sides.
- **Rebuild**: none.
- **Check**: `quarter.test.ts`, `layout.test.ts` (roofs stay 9 m under the eye at the rail).
- **Watch out**: keep `tall` rare in the middle row. Tall roofs belong at the sides, where they hide the ends of the streets.

### Change one single house

- **Edit**: `outside/quarter-lots.ts`, `quarterLots()`. There is no list for single lots. Find the lot by its `rank`, and set `kind`, `wall` or `roof` after the last `sort`.
- **Rebuild**: none.
- **See**: this prints every lot with its place, its kind and its `rank` (nearest first; the lots under our own house are left out):
  `node --experimental-strip-types --input-type=module -e 'import { quarterLots } from "./src/components/OfficeWorld/outside/quarter-lots.ts"; console.table(quarterLots())'`
- **Check**: `quarter.test.ts` (it fails when a side neighbour has the same kind or colour; it does not compare the lot behind).
- **Watch out**: every lot draws its numbers from its own place, so the other houses keep their look. An earlier change in the loop would also change the lots beside and behind it.
- Each lot draws exactly five random numbers (`DICE`). A sixth moves the numbers of all lots, and every house changes.

### Change the motel

- **Edit**, all in `outside/`: `motel-layout.ts` holds every place and size. `motel-plan.ts`, `motel-pieces.ts`, `motel-rooms.ts` and `motel-garden.ts` draw the shapes. `motel-material.ts` and `motel-light.ts` give the look.
- `MASSES` in `motel-layout.ts` lists the blocks that throw shadows and hide lamp light. Change it with the walls.
- **Rebuild**: none.
- **See**: 8, then fly to the visitor's left of the road, by day and by night.
- **Check**: `motel.test.ts` (triangles, height under `SITES.motel.high`, no dead end for the drone, the way out), `sites.test.ts`. Browser: `rail.mjs`, `pixels.mjs`, `start.mjs`.
- **Watch out**:
  - The edge of the pool stands twice: `toPool` in `motel-layout.ts` and the same rule in the shader in `motel-ground.ts`.
  - The pool and the wet ground mirror a second, simpler drawing of the motel: `courtMirror` and `front` in `motel-light.ts`, with their own colours of the doors and the neon. `NEON_LINES` there is the light that the neon throws on the ground. Change them with the walls, the doors and the neon.
  - The ground of the quarter goes on under the motel. Keep `GARDEN_Y` (`motel-layout.ts`) a kerb (16 cm) above `STREET_Y`, or the two flicker.
  - The last entry of `SHINES` in `motel-layout.ts` stays the lamp in the pool, because `lampGlints` in `motel-light.ts` leaves out the last one. Add a new lamp before it.
  - The picture of the small signs is full: `LABELS` in `motel-letters.ts` has 40 words for 8 x 5 fields. For another word raise `down` in `LABEL_FIELDS`, and draw its missing letters in `STROKES`. A letter that is not there stays blank without an error.
  - `lit()` in `motel-writer.ts` stores the one lamp of a face in 16-bit numbers (`UNIT`): at most 64 m from the middle of the world, and 256 W. A larger number wraps round without an error. The motel already reaches 61 m.

### Change the court

- **Edit**, all in `outside/`: `court-plan.ts` (`MASSES`, `INDOORS`, `AXIS`), `court-parts.ts`, `court-garden.ts`, `court-trees.ts`, `court-lamps.ts` (shapes and lamps), `court-material.ts` and `court-surfaces.ts` (look).
- **Rebuild**: none. `court-worker.ts` makes the shapes beside the page, so nothing in the plan may read the page. Import nothing of `three` there either, or the worker downloads it a second time: `court-writer.ts` has a `Color` of its own for this.
- **See**: 8, then fly to the visitor's right of the road, behind the first houses.
- **Check**: `court-plan.test.ts` (on its site, triangles, at most nine lamps for one place), `court-flight.test.ts`, `sites.test.ts`. Browser: `rail.mjs`, `pixels.mjs`, `start.mjs`.
- **Watch out**:
  - The whole court is one clear mesh, because its railings and its falling water let light through, so its order must hold. `drawn` in `court-writer.ts` puts these `threads` behind all other triangles, and `renderOrder = -1` in `court.ts` draws the court before all other clear things. No test sees it.
  - `ground` in `court-plan.ts` lays a second floor 5 cm under the paving. Without it the light below shines through hair cracks between the pieces.

### Change the house around the balcony

- **Edit**, all in `outside/`: `house-plan.ts` (walls, roofs, `MASSES`), `house-kit.ts` (colours), `house-plants.ts`, `house-material.ts`, `house-panes.ts`, `house-light.ts`.
- **Rebuild**: none, while you leave the balcony itself alone. Its walls are baked: see "Change a thing on the balcony".
- **See**: 8, then fly out and turn round. `shoot.mjs --views house`.
- **Check**: `house-plan.test.ts` (triangles, inside `PLOT`, nothing in the drone's air, nothing rises into the view from the rail, `MASSES` cover every wall), `house-air.test.ts`. Browser: `balcony.mjs`, `rail.mjs`, `pixels.mjs`.
- **Watch out**:
  - The house wears the plaster and stone pictures of the balcony. It finds them by the names of the materials, `BalconyPlaster...` and `BalconyStone...`.
  - A new wall next to the balcony can stand in the way of the camera at a hover place. `balcony.mjs` measures it.
  - The factors in `houseLight` (`house-light.ts`: `0.8` on the sun, `0.65` and `0.35` on the air, `warm` in the rain) match the drawn wall to the baked balcony beside it. After a bake with other lamps or another plaster compare the two walls where they meet, by day, by night and in the rain, and set them again.

### Add another larger building

`../README.md`, "The city outside", says what such a building brings. This is the list of places in the code.

- **Edit**:
  1. `outside/sites.ts`: its ground in `SITES`, three lots wide and one deep. The houses leave it free by themselves.
  2. `outside/sites.ts`: its box at the end of `OPEN_AIR`. Do not change the order: other files read 0 as the open air, 1 as the motel and 2 as the court.
  3. `outside/city.ts`, `groundOfOthers()`: its ground.
  4. `outside/raise.ts`: its part goes through `raise(...)`, and `closeSite` keeps its site shut until it stands.
  5. `outside/index.ts`: its start. The court starts at once; the motel starts after the first picture, because the first view does not show it.
  6. `outside/air-solids.ts`: the crowns of its trees.
  7. `src/components/OfficeWorld/use/test-quarter.ts`: `buildings()` and `TIGHT_PLACES`, so that the flight tests know it.
  8. `outside/raise.test.ts`, `solidOf()`: it takes every name except `court` for the motel.
- **Rebuild**: none.
- **Check**: `sites.test.ts`, `raise.test.ts`, `quarter.test.ts`, `use/way-home.test.ts`, `use/never-stuck.test.ts`, and a test of its own as `motel.test.ts`. Browser: `rail.mjs`, `start.mjs`, `pixels.mjs`.

---

## Streets, cars, people

### More or fewer cars, faster or slower

- **Edit**:
  - `outside/traffic.ts`: `HEADWAY` (seconds between two cars that enter a lane), `AT_START` (share of places that hold a car at the start), `speed` and `pull` for each entry in `KINDS`, `OFTEN` (how many turn).
  - `src/components/OfficeWorld/render/tiers.ts`: `cars` is the share for each kind of device. It holds for cars and for people.
  - Lamps of the crossings: `LIGHT` in `outside/traffic-roads.ts`.
  - In `OFTEN`, `into` turns from the street before our house into the boulevard, `join` from the streets between, and `arrive` from the street at the foot of the row. `out` and `home` leave the boulevard on the way out of the city and back. Keep `into` and `arrive` high: at each end of the boulevard these turns are the only way in.
- **Rebuild**: none.
- **See**: 8. `officeWorld.context.scene.getObjectByName("Outside").userData.traffic` shows the cars.
- **Check**: `traffic.test.ts`. It runs the streets for a long time: no car touches another, none passes a red light, none waits 60 s, and 15 to 110 cars drive.
- **Watch out**: `MOST` (760) in `outside/traffic-view.ts` counts driving and parked cars together. The page leaves out every car above it without a message.

### Add a model of car

- **Edit**:
  1. `outside/traffic.ts`: its name in `Model` and its size, speed and `share` in `KINDS`. The bus stays last, and the lorry before it: `STIFF` counts from the end.
  2. `outside/traffic-models.ts`: its shape in `LOOKS`, its paints in `PAINTED`, and which looks drive as this model in `DRIVEN`.
  3. `outside/traffic-view.ts`, `AT_HOME`: when it also parks before the houses.
- **Rebuild**: none.
- **Check**: `traffic.test.ts` (the body has the size of `KINDS`: the length within 6 cm, the width from 16 cm less to 2 cm more, the height from 85 cm less to 5 cm more; each look occurs, enough bright paints, the widest car fits the lanes).
- **Watch out**: no badge and no shape that people know as one maker's car.

### Change the streets

- **Edit**: `outside/traffic-roads.ts`: `GRID` (width and distance of the roads), `MEDIAN`, `STOP`, `LANES`, `LAST_STREET`.
- **Rebuild**: none.
- **Check**: `traffic.test.ts` (18 light posts, 5 crossings, 24 hidden ends of lanes, people on the pavement), `sites.test.ts`, `quarter.test.ts`, `layout.test.ts`, `keys.test.ts`.
- **Watch out**:
  - The lots, both sites, the welcome sign and the paths of the people all stand on this grid. Change `SITES` in `sites.ts` together with it.
  - `land()` in `quarter-plan.ts` cuts the ground into 12 x 12 pieces. On one large face the depth is not exact, and flat things on the ground flicker.

### Change street lamps and traffic lights

- **Edit**: `outside/street-lamps.ts` (`STREET_LAMPS`, one list; `SODIUM`, `LED` for the colours, `POOL` for the light on the ground), `LAMP` in `traffic-roads.ts` (gaps and height), `outside/street-furniture.ts` (the poles).
- The light on roads, walls and cars reads the same list.
- **Rebuild**: none.
- **See**: 8 by night, dry and in rain.
- **Check**: `quarter.test.ts` (each lamp of the list is drawn, and its light lies under its head), `traffic.test.ts` (poles of the traffic lights). Browser: `pixels.mjs`.
- **Watch out**:
  - The phase of a traffic light is computed twice: `signalAt` in `traffic-roads.ts` for the cars, and the same sum in the shader in `traffic-lights.ts`.
  - `ASIDE` in `street-lamps.ts` moves the lamps of the first street by 3.3 m, so that from the rail no lamp stands before the pool of the motel. Look at the pool after a change of `gap` or `shift` in `LAMP`.
  - A flat picture on the road, such as a shadow or a pool of light, takes its position from `beforeRoad` (`road-light.ts`). Lifted by some centimetres instead it gets lost in the road far away, and covers the foot of what stands there near by.
  - `RIPPLED` in the same file is the angle at which a mirrored lamp ends. Raise it with `RIPPLE`, or the image gets a hard end.

### Add or change people

- **Edit**: `outside/people-cast.ts`, `CAST` (clothes, hair, bag, dog, `umbrella`) and `outside/people-plan.ts`, `PLACES` (block and start). The two lists have the same length and the same order.
- The speed belongs to the block (`BLOCKS`), not to the person. All on one block walk equally fast, so nobody walks through another.
- **Rebuild**: none.
- **See**: 8 by day; the nearest walk on the streets before the house.
- **Check**: `traffic.test.ts` (19 to 25 people, 3.5 m apart, at least five within 100 m, dog, stroller and bicycle among the first).
- **Watch out**:
  - A phone draws only the first part of the list (`cars` in `tiers.ts`). Put the best ones first.
  - `pathAt` is written twice, in `people-plan.ts` and in the shader in `people.ts`.
  - `ARM` in `people.ts` repeats `FRAME.upper` in `people-models.ts` (0.165). Change both, or the elbows come apart.

### Change the stream of cars at the foot of the row

- **Edit**: `outside/stream-plan.ts`: `STREAM_LANES` (speed), `streamCars` (gaps), `BODIES`, `FLYOVERS`, `RISE`.
- **Rebuild**: none.
- **Check**: `stream.test.ts` (400 to 800 cars, no two in one place, no flyover before a key landmark).
- **Watch out**:
  - `highAt` and `alongLane` are written twice, here and in the shader in `stream.ts`.
  - `stream.ts` writes no depth: what comes later covers what came before. Keep `ROADS`, `STREAM_LANES` and the order in `streamGeometry` from the farthest to the nearest. No test checks the order.

---

## Weather

### Change how often it rains, and how long

- **Edit**: `outside/weather.ts`: `rainAt` and `SHOWER` (270 s from one shower to the next), `SOAK` (14 s until the ground is wet), `DRY` (60 s), `OPENS` and `CLOSES` (speed of the clouds).
- **Rebuild**: none.
- **See**: 8 by night. Use the rail ("City view"); its buttons bring rain or a clear sky at once.
- **Check**: `weather.test.ts`. Browser: `hint.mjs --light rain`, `pixels.mjs`.
- **Watch out**: a visit starts in the rain, then the sky clears and the moon comes out. The owner chose this order. Keep it when you change the numbers.

### Change thunder and lightning

- **Edit**:
  - `outside/weather.ts`: `FLASH_GAP` (26 to 75 s between two), `FLASH_LASTS`. Lightning comes only at night, and only while it rains.
  - `src/components/OfficeWorld/sound/weather.ts`, `thunder()`: the sound, 2.4 to 4.4 s after the light.
  - `src/components/OfficeWorld/sound/index.ts`, `FLASH_APART`: at most one thunder in 8 s.
- **Rebuild**: none.
- **Check**: `weather.test.ts` (lightning in a storm, none when `noLightning` is set, never together with the party), `party/party-light.test.ts`.
- **Watch out**: one lightning is two soft waves of light. Do not make it harder or faster: more than three flashes a second can harm a visitor.

### Change the look of the rain

- **Edit**, all in `outside/`: `rain.ts` (`STREAKS`, `DRIPS` from the edge of the slab, `SLANT`), `glass.ts` (`rainGlass`, drops on the window), `wet.ts` (floor and rail of the balcony), `road-light.ts` (`filmOf`, `filmOn`: how wet the streets are, and where the puddles lie), `wet-road.ts` (`roadMirror`: what the road mirrors).
- **Rebuild**: none.
- **See**: 8 by night, rain from the panel, then also from the desk through the window.
- **Check**: `pixels.mjs`, `window.mjs`, `close.mjs`, `hint.mjs --light rain`.
- **Watch out**:
  - `PAVER` in `wet.ts` repeats the size and the joints of the floor slabs in `design/office/next/parts/balcony.py`.
  - Roofs and gardens have their own wet look in `quarter-material.ts`, `motel-ground.ts`, `court-material.ts` and `house-material.ts`.
  - `wet` never falls below 0.3 (`DRY_FLOOR` in `weather.ts`), also on a clear night. What must be dry then starts above that: `filmOf` at 0.4, the drips at 0.45.

### Rain by day

- **Edit**: this is a small project. The rain also runs by day, but each reader multiplies it by the night (`levels.night`).
- Readers in `outside/`:
  - the rain and what is wet at the house: `rain.ts`, `glass.ts`, `wet.ts`, `house-material.ts`
  - the sky: `sky.ts` (the day has its own clouds, `FAIR`)
  - streets and buildings: `quarter-material.ts`, `motel-material.ts`, `motel-ground.ts`, `court-material.ts`, `court-surfaces.ts`
  - the umbrellas: `people.ts`
  - the lake and the pictures on the great ball: `fountains.ts`, `ball-program.ts`
  - the lightning: `weather.ts`
- The sound: `hearing.rain` in `sound/index.ts`, at two places.
- `src/components/OfficeWorld/objects/balcony/city-panel.tsx` shows the buttons for the weather only at night, and tells the visitor that the
  day is dry. Change both.
- Search `night` in `outside/` before you start: this list is from December 2026.
- **Rebuild**: none.
- **Check**: `weather.test.ts`, then `pixels.mjs` and `hint.mjs --light rain`.

### Live weather

- It does not exist: the page asks no weather service. The visitor's button sets `weather.wish.rain` (1 rain, 0 clear, `null` the city decides) in `changeRain` in `src/components/OfficeWorld/objects/balcony/reactions.ts`.
- A live source would only have to set that value.
- **Watch out**: ask the owner first. It adds a request from a public page to another service, and it ties an invented city to a real place.

### Wind

- There is no single wind. Change each of these for a stronger wind:
  - clouds: `WIND` in `outside/sky-clouds.ts`;
  - the thin high clouds and the closed layer: the two lines with `mul(weather.clock)` in `outside/sky.ts`, and the veil before the moon: the one in `outside/sky-moon.ts`;
  - their shadows on the city: `cloudShade` in `outside/city-light.ts`;
  - leaves: `SWING` and `gust` in `outside/plants-material.ts`;
  - rain: `SLANT` in `outside/rain.ts`;
  - mist of the fountains: `wind` in `src/components/OfficeWorld/show/spray.ts`.
- **Rebuild**: none.
- **Check**: start the show and look at the mist, because `show.mjs` takes no pictures. `pixels.mjs` for the rest.

---

## Sky, clouds, stars, mountains

### Change the colours of the sky

- **Edit**: `outside/sky.ts`: `nightSky`, `daySky`, `cityDome` (glow over the row), and the colours at the top (`CLEAR_HIGH`, `CLEAR_LOW`, `CITY_GLOW`, `HIGH_GLOW`, `NIGHT_BLUE`).
- Change `hazeColor` and `skyLight` in the same file too. They give things in the city the light and the haze of this sky.
- **Rebuild**: none.
- **See**: 8 and N, clear sky and rain.
- **Check**: `sky.test.ts`. Browser: `pixels.mjs`, `window.mjs`, `start.mjs`.
- **Watch out**:
  - The light in the room is baked and does not follow. A strong change of the day needs the full rebuild (about 30 min).
  - Keep `skyLight` short and without a picture. About a dozen materials outdoors ask it for each pixel, some of them twice.

### Change the clouds

- **Edit**: `outside/sky.ts`: `FAIR` (day), `MOONLIT` (clear night), `RAINY`. `outside/sky-heaps.ts` places the whole clouds of the day. The numbers of a `CloudKind`:
  - `cover`: 0 an open sky, 1 a closed one. `patchy`: how much more cloud some parts of the sky have than others.
  - `base` and `top`: the heights of the layer. `span`: the length after which the noise repeats, so the size of a cloud.
  - `dense`: high for a heap in the sun, low for a veil. `ragged`: how much of the rims is eaten away.
  - `heaped`: 1 for heaps with a flat foot, 0 for an even sheet.
  - `clean`: 1 for a few whole clouds with empty sky between them, 0 for clouds that thin out into crumbs.
  - `whole`: 1 for the heaps that `sky-heaps.ts` places, 0 for clouds out of noise.
- **Rebuild**: none.
- **Check**: `sky.test.ts` (at least eight whole clouds, the middle of none lies in another one, 85 to 96 of 100 parts of the day sky are open). Browser: `start.mjs`.
- **Watch out**:
  - The owner asked for few and whole clouds by day.
  - The page draws the clouds slowly, tile by tile (`sky-dome.ts`), so a change shows after some seconds.
  - This shader takes as long to prepare as all others together. Do not add steps without `start.mjs`.
  - All lengths in `sky-clouds.ts` and `sky-heaps.ts` are kilometres, and `WIND` is kilometres per second. `EARTH` (900 km) is much smaller than the real one on purpose: it brings the far clouds nearer, so that they stand over the end of the city.
  - `SIZE` in `sky-clouds.ts` must be a multiple of `TILES`, so that each tile has whole pixels.
  - `compileQuad` in `sky-dome.ts` waits for a `setTimeout` first. Keep it: the clouds can ask for their shaders while a picture is drawn, and three cannot compile then. Keep also the early `clouds.prepare()` in `buildSky`.
  - Take the place in a `fullQuad` from `quadUV()` and not from `uv()`: it has 0 at the top, as a picture that the card drew has on both backends.

### Change the stars

- **Edit**: `outside/sky-stars.ts`: `COUNT`, `POWER`. Leave `FAR` (590) inside the camera's far end.
- **Rebuild**: none.
- **See**: 8 by night, then "Clear the sky" on the rail's panel. Clouds, haze and the moon hide stars.
- **Check**: `pixels.mjs`.

### Change where the sun stands, or add a sunset

- **Edit**: the suns are separate on purpose. The sun of the sky stands behind the city, and alone it would leave every wall in flat shade.

| What it lights | Where |
| --- | --- |
| sky, room, balcony, shade of the house | `SUN_DIRECTION` in `src/data/office-world.ts` and `sun_dir` in `v2/lighting.py` (Blender axes) |
| houses, motel, court, cars | `CITY_SUN` in `outside/city-map.ts` |
| the row | `ROW_SUN` in `outside/city-light.ts` and `SUN` in `outside/row-shade.ts` |
| clouds | `HEAPS_SUN` in `outside/sky.ts` |
| mountains | `SUN` in `outside/mountains.ts` |
| the glint on the lake | the `vec3` in `sun` in `outside/fountains.ts` |

- **Rebuild**: none for the others. The first needs the full rebuild (about 30 min), and `/office` reads the same `lighting.py`.
- **Check**: `layout.test.ts`, `sky.test.ts`, `window.mjs`, `pixels.mjs`.
- **Watch out**: a sunset does not exist. There are two baked lights, and `levels.night` (0 to 1) mixes them. A third light means new light maps, new probes and a change in every place that mixes the two. Treat it as a project.

### Change the mountains

- **Edit**: `outside/mountains.ts`: `NEAR`, `MIDDLE`, `FAR` are outlines, a list of `[degrees to the visitor's left, degrees up]`. The last point joins the first. `RANGES` sets the ridges, `DAY` and `DARK` the colours.
- **Rebuild**: none. The browser computes the pictures at the start.
- **See**: 8 by day, in the gaps between the towers. Rain clouds hide the mountains at night.
- **Check**: `sky.test.ts` (high enough to see in three gaps of the row, never as high as the towers, sun and shade in each range), `mountains.test.ts` (no jump all the way round, low hills behind the house).
- **Watch out**:
  - The shader draws them only up to 7 degrees (`withMountains`). Raise that limit for a higher top.
  - `placeOf` is repeated in the shader of `withMountains`.
  - When you move a landmark, the gaps in the row move. Look at the mountains again.
  - The credits page has an entry for them. Leave it there.

---

## The moon

The owner chose one very large moon that keeps its size. Four things must stay:

1. It is about 283 px wide in a picture 1080 px high, seen from the rail.
2. In the room it has one width, wherever it stands in the picture. This holds through every lens, also when the drone speeds up.
3. Outdoors its size changes less than 10 %, alone and compared with the towers.
4. Light on things follows its real place in the sky, not its large picture.

### Move the moon or change its size

- **Edit**:
  - `outside/moon-size.ts`: `RIGHT` (23 degrees) and `UP` (21.5 degrees) set the place, `MOON_RADIUS` the size, `TAKES` how much of the lens it follows.
  - The place stands twice more: in `design/office/next/moon.mjs`, and in `MOON` in `outside/layout.test.ts`, there with the size too. Change all three.
- **Rebuild**: none. Shadows, the wet road and the balcony read `MOON` by themselves. The moonlight that falls into the room is baked, from
  the lamp `Moon` in `v2/lighting.py`, and stays where it is.
- **See**: 8 by night, "Clear the sky" on the panel. Then look from the desk, and fly to the far end of the open air.
- **Check**: `moon-size.test.ts`, `layout.test.ts` (4 degrees clear of the tall tower). Browser: `node design/office/next/moon.mjs --base http://localhost:3120 --backend webgpu`, then `--backend webgl2`.
- **Watch out**:
  - Do not put it higher. At 21.5 degrees one still sees it from under the slab of the balcony.
  - `bentOf` in `src/components/OfficeWorld/render/lens.ts` is repeated in the shader `fromMoon` in `sky-moon.ts`.

### Change the picture or the phase of the moon

- **Edit**: `design/office/next/sky_pictures.py`: `SUN` sets the phase, `RELIEF` how rough the edge of the shade looks, `MOON` the size in pixels.
- **Rebuild**: `<Blender's folder>/5.3/python/bin/python.exe -I design/office/next/sky_pictures.py`. It writes `static/models/world/sky/moon.webp`: a generated file, do not paint in it.
- The script reads two large pictures from `assets/nasa-svs-4720/` (`../CHANGING.md`, section 7).
- Glow and air around the moon are code: `moonAir` and `behind` in `outside/sky-moon.ts`. They need no rebuild.
- **See**, **Check**: as above, and `pixels.mjs`.
- **Watch out**:
  - The file holds the square root of the light, and the page squares it. A picture from another tool looks too bright or too flat.
  - The disc must fill the picture from edge to edge: the page cuts it out at 98.5 % of the half side (`DISC` in `outside/sky-moon.ts`), and a margin becomes a dark ring.
  - `SUN` in the script points from the moon to the sun: x to the right, y up, z to the viewer. A smaller z gives a thinner moon.
  - `src/data/office-credits.ts` names the source of the picture. Another source needs another entry.

---

## The balcony

### Change, move or add a thing on the balcony

- **Edit**:
  - `design/office/next/parts/balcony.py`: `build` calls everything; `structure`, `railing`, `string_lights`, `planter`, `screen` are here.
  - `balcony_props.py` (same folder): chairs, table, lantern, mug, book, boat, stool, snail, nest, tiny door.
  - `balcony_plants.py`: tree, trailing plants, agave, cactus, pots.
  - Small pictures: `balcony_textures.py` writes `design/office/next/textures/balcony/small.png`. Its cells have the order of `CELLS` in `balcony_kit.py`. `balcony_stone.py` writes the travertine. Run each with
    `python design/office/next/parts/<file>`.
- **Rebuild**:
  - First look, without a bake: the preview, with `balcony` in the place of `back`, at `?preview=balcony`.
  - For the site: full rebuild (about 30 min).
  - Generated: `static/models/world/balcony.glb`, `lm/balcony_*.ktx2`, `probes.bin`.
- **See**: 8, by night and by day; `shoot.mjs --views balcony`.
- **Check**: `npm run test:office`; above all `objects/bodies.test.ts` (names in `balcony.glb`), `use/framing.test.ts` (hover places and places for the kick), `hunt/door.test.ts` (the ball still rolls free). Browser: `balcony.mjs`, `door.mjs`, `pixels.mjs`.
- **Watch out**:
  - Some numbers stand in Blender and in the page. See the table below.
  - The page finds materials and meshes by name: `Balcony...`, `S_balcony_...`, `DYN_tinydoor`. Keep the names.
  - The solids come from `balcony.glb`. A new thing on the floor can stop the drone, the camera or the rolling ball.
  - Blender's axes differ: the city lies toward -Y, and Z is up.

| What | In Blender (`design/office/next/parts/`) | In the page (`outside/`) |
| --- | --- | --- |
| bulbs, lantern, table, rail, slab, floor | `BULBS`, `LANTERN`, `TABLE`, `RAIL`, `EDGE`, `FLOOR`, `SLAB_ABOVE` in `balcony.py` | `balcony-layout.ts` |
| power of the lamps | `light()` in `balcony.py` | `STRING_WATTS`, `ROOF_WATTS`, `SWAGS` in `balcony-light.ts` |
| laths of the screen | `screen()` in `balcony.py` | `LATHS.screen` in `balcony-dress.ts` |
| laths of the ceiling | `structure()` in `balcony.py` | `LATHS.roof` in `balcony-dress.ts` |
| slabs of the floor | `structure()` in `balcony.py` | `PAVER` in `wet.ts` |
| size of plaster and stone pictures | `materials()` in `balcony.py` | `PLASTER_TILE`, `STONE_TILE` in `house-skin.ts` |
| the two piers | `structure()` in `balcony.py` | `OURS` in `house-plan.ts` |

### Change the lantern or the string lights

- **Edit**:
  - Shape and place: `lantern` in `design/office/next/parts/balcony_props.py`, `string_lights` in `balcony.py`, with the numbers of the table above.
  - Glow of the bulbs and size of the flame: `lampGlow`, `flameSize` in `outside/balcony-dress.ts`. The place of the slab lamp stands in `lampGlow` as plain numbers.
  - Light of the candle: `candleLight` in `outside/balcony-light.ts`. The page adds it, so it is not in the bake.
  - On and off: `toggleLantern` in `src/components/OfficeWorld/objects/balcony/reactions.ts`.
- **Rebuild**: none for the glow and the candle. Shape, place or power of the bulbs need the full rebuild (about 30 min).
- **See**: 8 by night, use the lantern.
- **Check**: `objects/bodies.test.ts`. Browser: `pixels.mjs`, `close.mjs`.
- **Watch out**: `outside/balcony-light.ts` lights the house with five lamps for the string, each with the power of five bulbs (`SWAGS`, `STRING_WATTS * 5`). Another number of bulbs in `balcony.py` changes both. No test compares them.

### Change what the visitor can use on the balcony

- **Edit**: `src/components/OfficeWorld/objects/balcony/index.ts`, `BALCONY_OBJECTS` (`city`, `show`, `lantern`, `tiny_door`): `at`, `half` and `body` say where the thing is, `view` where the drone hovers, `react` what happens. What they do is in `reactions.ts`, and the panel in `city-panel.tsx`.
- A thing that you move in Blender needs its new `at`, `half`, `body` and `view` here.
- **Rebuild**: none for these numbers.
- **Check**: `objects/bodies.test.ts`, `use/framing.test.ts`. Browser: `balcony.mjs`.

### Change the tiny door

- **Edit**: the size and place of the door stand in many places. Change them together:
  1. In `design/office/next/parts/`: `DOOR` in `balcony_props.py`, and the lamp `Balcony_TinyDoor` in `balcony.py`.
  2. In `objects/balcony/`: `DOOR`, `ROOM`, `LAMP`, `BENCH`, `BACK` and `FRONT` in `tiny-door-plan.ts`, `STAGE` in `tiny-door-eye.ts`, and `at`,
     `half`, `body` and `view` of `tiny_door` in `index.ts`.
  3. `TINY_LAMP` in `outside/balcony-layout.ts`.
  4. In `hunt/`: `DOOR` and `EDGE` in `door.ts`, and `above` of the ball with `DOOR_STARS` in `places.ts`.
- Two numbers of `DOOR` mean different things. `sill` is the height over the deck in Python (0.008), and the height in the world in
  TypeScript (-0.012). `leaf` is half the width in Python (0.0425), and the whole width in TypeScript (0.085).
- `edge`, `back` and `face` in Python count from the inner face of the window wall toward the city, so they are the page's Z. The leaf turns about `back`, which is `hingeZ` on the page.
- `door.mjs` repeats the place: `NEAR` and `FAR` (hover), `FRAME`, `WALL` and `LEAF` (what the mouse points at). `LATE_MS` there stays longer than `PATIENCE` in `hunt/index.ts` (7 s).
- The scene (how long the door stays open, where the robot walks) is in `tiny-door-plan.ts`; the camera is in `tiny-door-eye.ts`.
- **Rebuild**: full rebuild (about 30 min) for the frame and the wall. None for the leaf's movement and the scene.
- **See**: 8, use the tiny door.
- **Check**: `tiny-door-plan.test.ts`, `tiny-door-eye.test.ts`, `tiny-door-light.test.ts`, `hunt/door.test.ts`, `hunt/places.test.ts`. Browser: `door.mjs`.
- **Watch out**: a ball of the hunt lies behind this door (`DOOR_STARS` in `hunt/places.ts`). It must still roll out and stop where the visitor can reach it.

### Change the room behind the tiny door

- **Edit**, all in `src/components/OfficeWorld/objects/balcony/`: `tiny-room.ts` (furniture), `tiny-room-art.ts` (pictures, drawn on a canvas), `tiny-robot.ts`, `tiny-gift.ts`, `tiny-door-light.ts`. The size of the room is `ROOM` in `tiny-door-plan.ts`.
- **Rebuild**: none. Code draws the room and the robot.
- **See**: 8, use the tiny door; the camera goes in.
- **Check**: `tiny-door-plan.test.ts`, `tiny-door-light.test.ts`. Browser: `door.mjs`.
- **Watch out**:
  - `tiny-room.ts`, `tiny-robot.ts` and `tiny-shapes.ts` count in millimetres, and so does `CUT` in `show-button.ts`. In the room X starts at the middle of the sill, and Z at the face of the window toward the deck. The robot stands between its wheels on the floor and looks to +Z.
  - `toRobot` in `tiny-door-light.ts` repeats the outline of the robot, in metres, for its shadow on the deck.
  - Keep the lower right corner of the sheet in `tiny-room-art.ts` white. Each thing without a picture takes its colour from there (`WHITE` in `tiny-shapes.ts`).
  - The light in `tiny-door-light.ts` has the unit of the light maps: a point lamp of P watts gives a white surface P / (2 π d)² at d metres.

### Change the hover places outside

- **Edit**: `view` of the object in `objects/balcony/index.ts`, the stop `balcony` in `objects/places.ts`, and the rules in `use/framing.ts` (`hoverSpot`, `clearOfHouse`), all in `src/components/OfficeWorld/`.
- The stop stands twice more: `BALCONY` in `rail.mjs`, and `onBalcony` in `sim/rail-push.test.ts`.
- `clearOfHouse` moves a view toward the rail until neither the camera nor the drone touches the house. It holds up to a window about 4.8 times as wide as high.
- **Rebuild**: none.
- **Check**: `use/framing.test.ts` (eleven window shapes). Browser: `balcony.mjs`, with `--sizes` for more windows.
- **Watch out**: a view that is good in a normal window can put the camera in a wall in a very wide one. Do not judge by one window.

---

## The fountain show

### Change the dance of the water

- **Edit**: `src/components/OfficeWorld/show/show-score.ts`: `SHOW`, `CALM` (less motion), `IDLE` (plays by itself, without music), `REST`. Each is a list of moves and lamps, timed in beats of 0.625 s.
- **Rebuild**: none.
- **See**: 8, press the button on the rail, and watch the whole show. No script takes pictures of it.
- **Check**: `show-score.test.ts` (highest water for each group, slow pumps, the silent beat, at most three flashes a second), `show-eye.test.ts` (top of the water in the picture).
- **Watch out**, in `src/components/OfficeWorld/show/`:
  - `most` in `BODY` (`streams.ts`) is the height that a group of nozzles may reach, and `MOST` in `show-score.test.ts` repeats it. Higher water needs both: the loose water lives only as long as `most` says.
  - `FALL` in `jets.ts` is 6 and not 9.81 on purpose: slower water looks large, and it still answers the music. Five numbers follow it by hand: `12 * 7.5` in `spray.ts` is `2 * FALL * SINKS`, `speedFor(TALLEST) / 6` in `show-score.test.ts` divides by it, and `HIGH_WATER_SECONDS`, `LAST_WATER_SECONDS` (`programme.ts`) and `OLD_WATER` (`roll.ts`) are the seconds for which old water is still in the air.
  - `update` in `water.ts` keeps `stopBefore` within 100 s of the clock. A piece that never stopped has `NEVER` (1e9) there, and a number so far away costs the shader its precision.

### Change the music

- **Edit**: `src/components/OfficeWorld/show/show-tune.ts`: `CHORDS`, `LEAD`, `HORN`, `BELL`, `DRUMS`; `CALM_CHORDS`, `CALM_LEAD`. `src/components/OfficeWorld/sound/fountains.ts` plays it and sets how loud it is.
- **Rebuild**: none. The browser makes the sound from these notes.
- **Check**: `show-tune.test.ts` (F major only, one beat of silence before the finale, notes fit the water), `sound/fountains.test.ts`.
- **Watch out**: use an own tune only, never a known one. The whole office plays in F major, so keep the key.

### Change the length of the show

- **Edit**, all in `src/components/OfficeWorld/show/`:
  1. `show-score.ts`: `beats` of the piece, its moves, its lamps, `FINALE` and `SILENCE`.
  2. `show-tune.ts`: the notes for the new beats.
  3. `show-lasts.ts`: `SHOW_LASTS`, the seconds that the page tells the visitor.
  4. `show-eye.ts`: `SINKS`, the seconds between which the camera goes down. Its end belongs to the first beat of the finale.
- **Rebuild**: none.
- **Check**: `programme.test.ts` (`SHOW_LASTS` agrees), `show-score.test.ts` (30 to 40 s; the calm piece has 20 s), `show-tune.test.ts`, `show-eye.test.ts`. Browser: `show.mjs`.
- **Watch out**: the show lasts 40 s now, which is the most that `show-score.test.ts` and `show.mjs` ("it ends by itself") allow. For a longer
  one change both limits.

### Change when the show may run

- **Edit**:
  - `src/components/OfficeWorld/show/programme.ts`: `FIRST_ALONE` (125 s) and `ALONE_EVERY` (240 s) for the short piece that plays by itself.
  - `src/components/OfficeWorld/show/index.ts`, `FountainShow`: when it refuses and what ends it.
  - `src/components/OfficeWorld/show/show-wish.ts`: a press before the show has loaded.
- **Rebuild**: none.
- **Check**: `show.test.ts`, `show-wish.test.ts`, `programme.test.ts`. Browser: `show.mjs --part early`, `--part ways`.
- **Watch out**:
  - The show runs at any time of day. By day it brings the night, and gives the light back at the end (`sim/day-night.ts`).
  - It does not start while the dragon is out, and the party waits for it.
  - A visitor who wants less motion gets the calm piece and a still camera.

### Move or change the start button

- **Edit**: `src/components/OfficeWorld/objects/balcony/show-button.ts` (look), `show-button-place.ts` in the same folder (place on the rail), and `view` of `show` in `index.ts`.
- **Rebuild**: none. Code draws the button.
- **Check**: `use/framing.test.ts`, `show/show-eye.test.ts` (the camera leaves between the rail and the bulbs). Browser: `show.mjs --part start`, `balcony.mjs`.

---

## Flight outdoors

### Let the drone fly farther

- **Edit**: `outside/sites.ts`, `OPEN_AIR`. The first box is the air over the city: 80 m to the right, 64 m to the left, 86 m out, 8 m up, and 4.6 m over the street. The others are the two sites.
- The solids, the detail of the houses and the soft edge follow by themselves. These do not:
  - `EDGES`, `GAP` and `WALL` in `design/office/next/rail.mjs`. Each flight in `EDGES` starts so far before its edge that the drone gets to its top speed: 22 m to the sides and outward, 12 m up and down. `GAP` needs a straight gap of more than 20 m between two houses, and `WALL` a free way of 33 m to a large wall;
  - the numbers in `src/components/OfficeWorld/sim/airspace.test.ts`;
  - `OPEN` in `src/components/OfficeWorld/use/autopilot.ts`, when the way home then takes too long.
- **Rebuild**: none. The room, the window and the air over the balcony are `AIRSPACE` in `src/data/office-world.ts`.
- **See**: 8, then fly to the new edge, up, down and in the corners.
- **Check**: `sim/airspace.test.ts`, `sim/rail-push.test.ts`, `use/way-home.test.ts` (home in 12 s from the farthest corners), `use/never-stuck.test.ts`, `quarter-air.test.ts`, `house-air.test.ts`, `quarter.test.ts` (280,000 triangles). Browser: `rail.mjs`, `pixels.mjs`.
- **Watch out**:
  - Keep the lower limit over the street. Cars and people have no solids for the drone.
  - The row is drawn only for eyes in the present air. From much nearer or from the side one sees flat backs.
  - More air means more houses in full detail, and so more triangles for every visitor.
  - Faces of houses that no eye in `EYES` (`outside/quarter-lots.ts`) can see do not exist. `EYES` follows the drone's air, so a camera outside of it looks through the houses.
  - Far out these stand in this order, and no test compares them: the last houses 528 m (`REACH` in `outside/quarter-lots.ts`), the ground 545 (`GROUND` in `outside/quarter-plan.ts`), the painted valley 588 (`CARPET` there), the stars 590 (`FAR` in `outside/sky-stars.ts`), the sky 600 (`outside/sky.ts`), the far end of the camera 720.

### Change the way home

- **Edit**, in `src/components/OfficeWorld/use/`: `autopilot.ts` (`OPEN`: speed, climb, curves), `open-route.ts` (straight, over the roofs, or a search between them), `air-route.ts` (`GATE`: the place before the rail where every way home comes in).
- **Rebuild**: none.
- **See**: fly far out and press any number key.
- **Check**: `use/way-home.test.ts` (time, no hard bump, camera never in a wall), `use/never-stuck.test.ts`. Browser: `rail.mjs`.
- **Watch out**:
  - When you lower the balcony's slab or raise the rail, move `GATE` too. It lies between them.
  - `SQUASH` in `air-route.ts` (0.6) is thicker than the drone (`DRONE_SQUASH`, 0.42) on purpose. The search looks at points 8 cm apart (`CELL`), and with the drone's own shape a thin shelf hides between two of them.
