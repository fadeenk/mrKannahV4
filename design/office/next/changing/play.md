# The drone, the play and the page: recipes

`../CHANGING.md` says how to set up, what **full rebuild** means, how to look and how to run a check. The paths here are short in the
way of its table. **See** starts from the test server, after Enter.

## Drone skins

### Add a drone skin

**Edit**, in `src/components/OfficeWorld/`:

- `scene/skins/<file>.ts`: a new file with a default export of type `MakeSkin`. Start from a copy of `scene/skins/chrome.ts`.
- `scene/skins/list.ts`: a new entry in `SKINS`. The order of `SKINS` is the order in the panel.
  - `by` says what opens the skin: `"dragon"` or `"goals"`.
  - `sign` is the small picture: paths in a circle of 28 units, in plain colours.
  - `color` is linear RGB. The rotor hubs wear it, and the shell wears it until the skin is ready.
- `design/office/next/skins.mjs`: add the skin to its own list `SKINS`, in the same order. A skin of the goals needs `GOALS` as the
  third element there.

**Rebuild**: none.

**See**: Open the skins without playing. Type this in the browser's console, then load the page again:

```js
Object.assign(localStorage, { "office-dragon": "came", "office-goals": "scored", "office-coat": "<id>" });
```

The drone then wears the skin from the first picture on. To change it in the world, press 7 and use the landing pad.

**Check**:

- `scene/skins/unlock.test.ts` (names, ids, and how many skins each side gives).
- `skins.mjs`, `coat.mjs --part skin,mirror --skin <id>`, `pad-bar.mjs`.
- `start.mjs --coat white,<id>`: the skin's shader must stay under 70,000 characters.
- `pixels.mjs`, because one broken pixel makes the whole picture black.

**Watch out**

- Put no gradient into `sign`, and do not fade it with `opacity`. The browser builds a shader for each one, and the picture stops when the panel opens. `landing-panel.module.css` lays a flat colour over the chosen one.
- Keep the magic comment `webpackFetchPriority: "high"` in `load`. The first picture may need the file and does not wait for it.
- `unlock.test.ts` fixes the split: the goals give one skin, and the dragon gives the six others.
- Take the time from `clock`, not from `levels.time`. For a visitor who asked for less motion `clock` stands still at 10 seconds (`START` in `scene/skins/wardrobe.ts`), so the skin must look good at that moment.
- On WebGL2 the graphics driver still works on a new shader for some seconds after it says that it is done. So a new skin rests 3 to 8 s before the drone wears it (`scene/skins/wardrobe.ts`).
- A skin is on the drone all the time. Keep its motion slow, and let nothing in it flash.
- Square with `pow2()`. `render/pow.test.ts` fails on `pow(x, 2)`.
- `Body` in `scene/skins/body.ts` counts in millimetres, not in metres. `eye` points from the eye to the shell, `viewer` the other way, from the drone's middle to the eye. `hollow` is 1 in the hollow walls of the ducts: make a mirror rough there, or it squeezes the whole room into one crumpled spot.
- `paint` in `objects/back/landing.ts` stores a coat only after the drone wears it. Stored at the click, a skin that breaks the page would come back at each visit, before the first picture.

### Change how a skin looks

**Edit**: `src/components/OfficeWorld/scene/skins/<file>.ts`. Shared helpers are in `scene/skins/body.ts`.
When the main colour changes, change `color` and `sign` in `scene/skins/list.ts` too.

**Rebuild**: none. **See** and **Check**: as for a new skin.

**Watch out**

- A change in `body.ts` changes all skins. Look at each of them.
- Look at the skin by day, by night and on the balcony. `chrome.ts` for example has other light outdoors.
- A pattern around a duct must meet itself, or one side shows a seam. So `ALONG` in `scales.ts` stays even, `BULBS` in `neon.ts` a multiple of four, and `TURNS` in `soccer.ts` a whole number.

### Remove a skin

**Edit**: take it out of `SKINS` in `src/components/OfficeWorld/scene/skins/list.ts`, and delete its file.
Take it out of the list in `design/office/next/skins.mjs`. `scene/skins/unlock.test.ts` counts the skins of each side.
Then search for its id in `src/components/OfficeWorld/` and in `design/office/next/*.mjs`: tests and checks name some skins directly, most of all
`soccer` and `galaxy`.

**Rebuild**: none.

**Check**: `scene/skins/unlock.test.ts` and `objects/back/landing-coat.test.ts`. A visitor whose browser still holds the old id gets white.

**Watch out**

- `skins.mjs` blocks the files of `scales` and `amber` by name. Choose two others there when one of these goes.
- `coat.mjs` uses `galaxy` as its standard skin (`--skin`, and one case of `--part refused`).

### Change how a skin unlocks

**Edit**, in `src/components/OfficeWorld/`:

- To move a skin to the other side: `by` in `scene/skins/list.ts`.
- To change the act that opens skins: `openSkins` in `scene/skins/unlock.ts`.
- The words are in the same file. `OPENS` is the short line under a locked skin, `HOW` the sentence, `NEWS` the message when it opens.
- For a third way to open skins, change all of these together:
  - `Giver` in `scene/skins/list.ts`
  - `KEPT`, `unlocked`, `OPENS`, `HOW`, `NEWS` and `openSkins` in `scene/skins/unlock.ts`
  - `LEGENDS` and one more `<Skins by="...">` line in `objects/back/landing-panel.tsx`
  - the scripts that open every skin: `openAll` in `coat.mjs`, `coat` in `open-world.mjs`, and the two loops with `signals.emit` in
    `pad-bar.mjs`

**Rebuild**: none.

**See**: Delete `office-dragon` and `office-goals` from the browser's storage, and load the page again. All skins are then locked.

**Check**: `scene/skins/unlock.test.ts`, `objects/back/landing-coat.test.ts`, `skins.mjs`, `coat.mjs --part refused`.

**Watch out**

- `skins.mjs` holds the exact words in `DRAGON` and `GOALS`, and `unlock.test.ts` holds the `HOW` sentences.
- `NEWS.goals` says "the soccer skin", and the legend says "The goal scorer’s skin". Change both when the goals open a second one.
- A third way needs a fifth stored fact in the browser. That is a decision of the owner (`README.md`).
- `openSkins` tells the news only when the dragon rises or the party begins. Keep one signal that always comes, or the visitor hears nothing.
- `index.tsx` listens to `lost` before it calls `openSkins`. Both can bring a line at the same moment, and only the last one shows. The news of a skin comes only once, so keep this order.

### Add or change a plain colour

**Edit**, in `src/components/OfficeWorld/`:

- `objects/back/landing-paint.ts`, `PAINTS`: `chip` is the colour on the page, `color` the same colour in linear RGB.
- `objects/back/landing-panel.module.css`: a dark chip needs a white tick. Add its id beside `graphite` and `red`.

**Rebuild**: none. **See**: press 7, use the landing pad.

**Check**: `objects/back/landing-coat.test.ts`, `coat.mjs --part color`, `pad.mjs`, `pad-bar.mjs`.

**Watch out**

- The first entry of `PAINTS` is what every new visitor sees. The first value of `coat` in `scene/drone-coat.ts` repeats its colour.
- `coat.mjs` holds the numbers of white, orange and red.

---

## The drone itself

### Change the shape of the drone

**Edit**: `design/office/next/drone.py`, function `model()`. `TRIS` limits the triangles of each part.
`static/models/world/drone.glb` is generated: do not edit it by hand.

**Rebuild**: `bash design/office/next/run.sh drone` (30 s). It needs Blender, and the network for `npx`. No bake follows.

**See**: The drone is in the first picture. Fly, land on the pad (key 7), and look at one skin.

**Check**: `scene/start-bytes.test.ts`, `skins.mjs`, `coat.mjs --part mirror`, `pad.mjs`.

**Watch out**

- It writes into `static/` also when `OFFICE_WORLD_OUT` is set.
- `drone.py` works in metres. The nose points along +Y, up is +Z, and the origin is the middle of the plane of the four rotors. The export turns the nose to the page's -Z.
- `scene/drone-view.ts` needs the node `LAMP` and exactly four nodes `ROTOR_*` with `spin`. `scene/skins/wardrobe.ts` needs the mesh `BODY_DroneShell`.
- The skins know the shell by fixed millimetres, `DUCT` in `scene/skins/body.ts`: `x`, `z` and `hole` follow `cx`, `cy` and `R` in `model()`, and `rim` follows the 0.0345 in `hull()`.
- `soccer.ts` and `scales.ts` also hold the height and the middle of the shell's edge (`CREST`, `BACK`).
- `ROTOR_RADIUS` in `scene/drone-view.ts` follows the length of the blades, `R - 0.0022`, and stays 0.2 mm under it.
- The body that hits walls is not the model. It is `DRONE_RADIUS` and `DRONE_SQUASH` in `sim/drone.ts`.
- When the file size changes, change `START_BYTES` in `src/data/office-world.ts`. The test allows 1 % for all files together.

### Change the drone's colours and materials

**Edit**: `LOOKS` in `src/components/OfficeWorld/scene/drone-view.ts`, by the name of the material.
For the colour of the shell, see "Add or change a plain colour".

**Rebuild**: none. **See**: the first picture. **Check**: `coat.mjs --part color`, `shoot.mjs --views start`.

**Watch out**: The page ignores the colours in `drone.py`, except for the glass of the headlight (`DroneGlass`). A new material name in `drone.py` shows nearly black until it has an entry in `LOOKS`.

### Change the headlight or its beam

**Edit**, in `src/components/OfficeWorld/`:

- How bright: `CANDELA` in `scene/headlight.ts`. The lamp dims itself before a near surface: at the distance `NEAR` it has half its power.
- Colour: `LAMP_COLOR` in `render/levels.ts`.
- Width of the light on walls: `LAMP_OUTER` and `LAMP_INNER` in `render/levels.ts`.
- Width of the beam in the air: `BEAM_OUTER` and `BEAM_INNER` in the same file. Its length is `lampReach` in `render/air.ts`.
- How far it reaches, 6 metres. Change all of these together:
  - the distance of the `SpotLight` and `shadow.camera.far` in `scene/headlight.ts`
  - `REACH` in `outside/drone-lamp.ts`
  - `smoothstep(36, 16, d2)` in `headlightOn` in `outside/motel-light.ts` (squares of 6 and 4 metres)
- How far it lights a hidden Dragon Ball, 4 metres, and its cone there: `far < 4` and `cone` in `hunt/index.ts`.

**Rebuild**: none.

**See**: Press F for the switch. Look at a wall, at the ball from near, at a book in the hand (key 7), and at a house outdoors (key 8).

**Check**: `play.mjs` (switch and tail light), `pixels.mjs`.

**Watch out**

- `render/air.ts` is only the beam. `outside/beam.ts` is another light, which belongs to the city.
- The houses, the motel, the rain and a book in the hand compute the lamp themselves. They read the same cone and power from `render/levels.ts`.
- Do not take the lamp out of the scene to switch it off. Every material would compile again.

### Change the tail light or the light on the edge

**Edit**: `mint`, `lights` and `edge()` in `src/components/OfficeWorld/scene/drone-view.ts`. The colour is `MINT_HEX` in `src/data/office-scene.ts`.

**Rebuild**: none. **See**: from behind the drone. Press F: the tail light stays on, because the switch belongs to the nose.

**Check**: `play.mjs` ("the tail glows mint with the headlight off"), `pad.mjs` (no paint changes the tail or the edge).

**Watch out**

- After the landing pad the line on the edge is a gauge: it grows short as the stronger boost runs out.
- `MINT_HEX` is also the colour of `/office`, of the light strips and of the party.
- Nose and tail share one material, `DroneLamp`. The sign of z tells them apart.
- The edge brightens at a goal through `levels.goal`.

### Change the sound of the drone

**Edit**: `src/components/OfficeWorld/sound/rotors.ts`. The note is `HOVER_HZ` and `FULL_HZ`. The loudness is in the last lines of `update`.
The gust over the rail is `sound/push.ts`.

**Rebuild**: none. **See**: listen in the room, under the desk and outdoors, with and without Shift.

**Check**: none for the sound itself. `sound/sound.test.ts` tests how closed a place is.

**Watch out**

- `WHINE` must not be a whole number, or the two notes join into a buzz.
- `RUSH` repeats `BOOST` of `sim/drone.ts`, and `HOVER_EFFORT` repeats the effort of the hover there.

---

## Flight

### Make the drone faster or slower

**Edit**: `src/components/OfficeWorld/sim/drone.ts`.

- `CRUISE`, `BOOST`, `CLIMB`, `BOOST_CLIMB`: the top speeds.
- `RESPONSE`, `BOOST_RESPONSE`: how fast it reaches them.
- `CHARGED`: the stronger boost after the landing pad. Its time is `BOOST_SECONDS` in `objects/back/landing-plan.ts`.

These numbers follow by hand:

- `RUSH` in `src/components/OfficeWorld/sound/rotors.ts` (the same value as `BOOST`)
- `[CRUISE, BOOST]` in `design/office/next/rail.mjs`
- `2.7` in two checks in `design/office/next/pad.mjs`

**Rebuild**: none. **See**: fly through the room, then over the rail (key 8), with and without Shift.

**Check**: `sim/sim.test.ts`, `sim/airspace.test.ts`, `sim/rail-push.test.ts`, `objects/back/landing-flight.test.ts`, `outside/house-air.test.ts`, then `play.mjs`, `rail.mjs`, `pad.mjs`, `touch.mjs`.

**Watch out**

- `sim.test.ts` holds a cruise between 0.9 and 1.1 m/s.
- `landing-flight.test.ts` holds the charged boost under 4 m/s, because the room is 4.5 m long.
- The autopilot has speeds of its own in `use/autopilot.ts` (`TOP_SPEED`, `LONG_SPEED`, `OPEN`). A faster drone does not make it faster, but
  it climbs faster with `CLIMB` and `BOOST_CLIMB`.
- `play.mjs` holds keys for fixed times. Another speed changes where the drone and the ball end there.

### Change how fast the view turns

**Edit**, in `src/components/OfficeWorld/`:

- `scene/pilot-input.ts`: `MOUSE_TURN` (held mouse), `DRAG_TURN` (drag), `KEY_TURN` (left and right arrow).
- `scene/stick.ts`: `FINGER_TURN`.

**Rebuild**: none. **See**: turn with the mouse, a drag, the arrows and a finger. **Check**: `play.mjs`, `touch.mjs`, `scene/stick.test.ts`.

**Watch out**: `books.mjs` aims with copies of `MOUSE_TURN` (0.0021) and `DRAG_TURN` (0.0042). Change them there too.

### Change how fast the drone is outdoors

**Edit**: `src/components/OfficeWorld/sim/airspace.ts`. `MOST_STRETCH` is the factor far from walls. `STARTS` and `FULL` say how much free air it needs.
The brakes before a pole and before the edge of the air are in the same file (`SIGHT`, `STOPS`, `BRAKE`, `CLOSE`, `AHEAD`, `HARDEST`).

**Rebuild**: none. **See**: press 8, then fly out with Shift.

**Check**: `sim/airspace.test.ts`, `sim/rail-push.test.ts`, `outside/house-air.test.ts`, `use/way-home.test.ts`, `rail.mjs`.

**Watch out**

- `rail.mjs` and `rail-push.test.ts` expect more than four times the speed of the room far out. They do not read `MOST_STRETCH`.
- In the room and on the balcony the factor is 1. A test holds that.

### Change the push over the balcony's rail

**Edit**, in `src/components/OfficeWorld/`:

- When and how long: `sim/rail-push.ts`.
- How strong: `PUSHED` in `sim/drone.ts`.
- What the camera does: `PUSH_BACK` in `scene/follow-camera.ts`.
- What one hears: `sound/push.ts`, and `PUSHED` in `sound/rotors.ts`.

**Rebuild**: none. **See**: press 8, fly out over the rail. **Check**: `sim/rail-push.test.ts`, `scene/follow-camera.test.ts`, `rail.mjs`.

### Change how far the camera stands behind the drone

**Edit**: `BEHIND` (0.36 m) and `ABOVE` (0.15 m) in `src/components/OfficeWorld/scene/follow-camera.ts`. These follow by hand, and no test compares them:

- `CAMERA_BEHIND` in `use/framing.ts` (the same value as `BEHIND`), `eyeOf` in `use/company.test.ts`, and the 0.36 in `objects/back/landing-eye.test.ts`.
- `CAMERA` in `sim/shot.ts`: where the camera stands behind a drone that looks 0.6 rad down. With an old value the drone waits before a kick where a table top covers the view.
- `LEAVES_OPEN` in `outside/plants-material.ts` and in `outside/court-surfaces.ts`: leaves nearer than 0.5 m to the camera are not drawn, because it flies through the crowns behind the drone. That is its distance outdoors.

**Rebuild**: none. **See**: fly in the room, along a wall, under the desk, and outdoors through a tree.

**Check**: `scene/follow-camera.test.ts`, `use/framing.test.ts`, `sim/shot.test.ts`, `balcony.mjs`, `play.mjs`.

### Move the start position

**Edit**: `SPAWN` in `src/data/office-world.ts`. The look angle at the start, `-0.12`, is in `spawnDrone` in `src/components/OfficeWorld/scene/world.ts`. The view `start` in `shoot.mjs` has its own copy, and `sim/rail-push.test.ts` has another one.

**Rebuild**: none.

**See**: press Enter. R brings the drone back to the start.

**Check**: `use/autopilot.test.ts`, `scene/arrivals.test.ts`, `show/show-wish.test.ts`, `sound/sound.test.ts`, `play.mjs`, `touch.mjs`.

**Watch out**

- `play.mjs` tries W, D, Space, C and R from the start for fixed times, with fixed directions. A new start or heading can break these
  lines.
- `autopilot.test.ts` repeats the look angle.

### Change the first view, before Enter

**Edit**: `OPENING_VIEW` in `src/data/office-world.ts`. The flight from there to the drone takes `OPENING` seconds (`scene/follow-camera.ts`).

**Rebuild**: none.

**See**: load the page and do not press Enter. Look through the window too.

**Check**: `outside/quarter.test.ts`, `outside/sites.test.ts`, `start.mjs`, `window.mjs`.

**Watch out**

- `outside/opening-view.ts` reads this view. Only the houses that it shows exist in the first picture, so a wider look out of the window makes the start slower.
- A new view shows other surfaces, and their shaders then compile before Enter.

### Change what the drone hits or flies through

**Edit**, in `src/components/OfficeWorld/`:

- Every mesh of `world.glb`, `back.glb` and `balcony.glb` is solid by itself. `dressPart` in `scene/room-model.ts` collects them.
- To make one of them free to fly through, add its material or its node name to `NO_COLLISION` there, and to the copy in `use/test-room.ts`.
- A thing made in code calls `world.solids.add(collider, "all" | "drone" | "ball")` (`sim/solids.ts`). Call the function that it returns to take the thing out again.
- Where the drone may be at all: `AIRSPACE` in `src/data/office-world.ts` near the house, `OPEN_AIR` in `outside/sites.ts` over the city.

**Rebuild**: none. **See**: fly at it with boost, and click the ball at it.

**Check**: `use/autopilot.test.ts`, `use/never-stuck.test.ts`, `sim/goal.test.ts`, `play.mjs`.

**Watch out**

- `sim/airspace.ts` takes the third box of `AIRSPACE` as the air of the balcony. Keep the order.
- While `drone.guide` is set, no wall stops the drone (`updateDrone` in `sim/drone.ts`). Whoever sets a guide keeps it clear of everything solid.
- A new solid thing can close the way of the autopilot to a place, or hold the ball for good. Test both.

---

## Controls and places

### Change or add a key

**Edit**, in `src/components/OfficeWorld/`. First find who hears the key:

| Key | File |
| --- | --- |
| Keys held to fly | `FLIGHT_KEYS` in `scene/held-keys.ts`, with `read()` and `takeLook()` in `scene/pilot-input.ts` |
| R, E, F | `onKey` in `scene/pilot-input.ts`, `Handlers` there, and `scene/stage.ts` |
| N, H | `index.tsx` |
| M | `ui/sound-button.tsx` |
| Z, X | `ui/prompt.tsx` |
| 1 to 9, Tab | `ui/places-bar.tsx` |
| Escape | `ui/object-panel.tsx`, `ui/places-bar.tsx`, `show/index.ts` |
| E and the flight keys while a panel is open | `ui/object-panel.tsx`; `FROM_RADIO` and `ALWAYS` in `objects/back/landing-panel.tsx` |

Then change every place that names the key:

- `KEYS` in `ui/key-hints.tsx` (the welcome, the first seconds after Enter, and H)
- the line "Click the room to look with the mouse" in `index.tsx`
- the sentence for screen readers in `useNews` in `ui/places-bar.tsx`
- the `<kbd>` beside the button or the label, and `aria-keyshortcuts` where the button has it

**Rebuild**: none. **See**: the welcome, then H in the world.

**Check**: `scene/held-keys.test.ts`, `play.mjs`, `words.mjs welcome`, `words.mjs said`.

**Watch out**

- An open panel stops keys that it does not know. Add a key that must work there to `FLY_AWAY` or `PAGE_KEYS` in `ui/object-panel.tsx`.
- The panel of the landing pad has a list of its own: `ALWAYS` and `FROM_RADIO` in `objects/back/landing-panel.tsx`.
- Do not use Ctrl, Alt or the Meta key. `HeldKeys` ignores a key that comes with one of them, and lets go of all others.
- Keys go by place on the keyboard (`code`), and the hints show the letter of an American keyboard.
- A focused button keeps Space (`onControl` in `scene/held-keys.ts`), and Space climbs. So `letGoOfButton` in `index.tsx` takes the focus from each button of the page after a click with the mouse or a finger. A panel keeps its focus. In the bar of places `letGo` (`ui/places-bar.tsx`) does the same for the mouse, and after a tap it moves the focus to the bar itself, because the focus inside keeps the list open. Try a new button in `clock.mjs --part buttons`.
- While the browser holds the mouse, Escape frees it and gives no key event. `show/index.ts` therefore also listens to `pointerlockchange`, and asks `document.hasFocus()`, because another window frees the mouse too. The stand-in of the checks keeps the mouse, so a check that presses Escape does not show a mistake here. `show.mjs` tries it as "a freed mouse".

### Add or change a touch button

**Edit**, in `src/components/OfficeWorld/`:

- `ui/touch-controls.tsx`: `BUTTONS`, and `apply()` for what a held button writes into the `Stick`.
- `scene/stick.ts`: a new field in `Stick` and `createStick`, when the button asks something new of the drone.
- `scene/pilot-input.ts`: `read()` adds the stick to the keys.
- A button for one press sends a signal instead. Copy the button of the headlight (`askLamp`).
- `FINGERS` in `ui/key-hints.tsx` names the gestures.

**Rebuild**: none. **See**: the browser's device mode with touch, tall and wide.

**Check**: `scene/stick.test.ts`, `touch.mjs`, `touch.mjs --device "Pixel 7 landscape"`, `touch.mjs --device laptop`, `words.mjs layout --touch`.

**Watch out**

- `letGo` in `ui/touch-controls.tsx` lets go of all buttons when a call or another app comes. Reset a new field there too.
- Boost alone flies ahead, so that one thumb is enough. `read()` does that.
- React listens to `touchstart` passively, so `preventDefault` in `onTouchStart` does nothing. `ui/touch-controls.tsx` adds a listener of its own with `passive: false`.
- Two listeners in `scene/pilot-input.ts` look needless and are not. `touchstart` with `preventDefault` stops the menu of a long press, the magnifier and the double-tap zoom, which Safari keeps in spite of `touch-action`. `contextmenu` lets go of the mouse, because a menu keeps the release of the button to itself. No check here runs Safari.

### Add a gamepad

There is no gamepad support today. This is new work, not a change of a number.

**Edit**, in `src/components/OfficeWorld/`: read `navigator.getGamepads()` once per frame, and add the sticks to the result of `read()` and `takeLook()` in `scene/pilot-input.ts`.
For single presses, call the same `handlers` as `onKey` there. Name the buttons in `ui/key-hints.tsx`.

**Rebuild**: none. **Check**: no check exists yet. Write one.

**Watch out**: A press on a gamepad may not count as a click for the browser. The sound and the held mouse start inside the click on Enter, so test the start with the gamepad alone.

### Move a place, or change its name

**Edit**: `PLACES` in `src/components/OfficeWorld/objects/places.ts`. `view` is where the drone hovers and looks. `object` is what E uses there. `about` is what a screen reader hears.

**Rebuild**: none. **See**: press its number.

**Check**: `use/autopilot.test.ts`, `use/framing.test.ts`, `use/way-home.test.ts`, `scene/arrivals.test.ts`, `party/trophy-room.test.ts`, then `words.mjs stops` (also `--touch`), and `balcony.mjs` for the balcony.

**Watch out**

- The view must be in free air for the drone and for the camera behind it.
- `clearOfHouse` in `use/framing.ts` moves the stop on the balcony in a wide window.
- The stop on the balcony stands twice more: `BALCONY` in `rail.mjs`, and `onBalcony` in `sim/rail-push.test.ts`.
- The stop at the books stands three times more: `ARRIVAL` in `books.mjs`, the view `books` in `shoot.mjs`, and `PLACES` in `use/company.test.ts`.
- The stop On Air stands once more: the view `onair` in `shoot.mjs`.
- The poster has a list of its own, also called `PLACES`, in `ui/poster.tsx`. It leads to pages of the site.

### Add a place, or change the order of the numbers

**Edit**, in `src/components/OfficeWorld/`:

- `objects/types.ts`: the name in `PlaceId`.
- `objects/places.ts`: the entry in `PLACES`. Its position is its number key. Use `comes` when a part brings it after Enter.
- The objects that belong to it: their field `place`.
- `ui/key-hints.tsx`: the text `1–8` is written by hand.
- `hunt/places.test.ts`: `SECTIONS` needs a box for every place, and no two boxes may overlap where a ball lies.
- `use/way-home.test.ts`: it takes the balcony as `PLACES[7]`.
- `design/office/next/words.mjs`: `Digit6`, `Digit7` and `Digit8` in the part `empty` mean On Air, Books and Balcony, and two lines take
  the seventh button of the bar (`[6]`).
- `design/office/next/show.mjs` presses 8 for the balcony, and `books.mjs` 7 for the books.

**Rebuild**: none for the place itself.

**See**: the bar at the bottom, in a narrow window too.

**Check**: the tests of "Move a place", `hunt/places.test.ts`, `play.mjs`, then `words.mjs layout`, `words.mjs stops` and `words.mjs empty`, `show.mjs`, `books.mjs`.

**Watch out**

- There are nine number keys at most: the bar hears `Digit1` to `Digit9`.
- Keep the balcony last. Far out over the city the bar scrolls to its end, because the way home is its last button
  (`ui/places-bar.tsx`). In a narrow window another last place would hide it.
- The tiles on the monitor fly to places by their id (`objects/desk/screen.ts`). Renaming an id breaks them without an error.

---

## Ball, goal and party

### Change how the ball rolls or how a kick feels

**Edit**, in `src/components/OfficeWorld/`:

- `sim/ball.ts`: `KICKS` (click and E), `ROLL_DRAG`, `ROLL_DECEL`, `FRICTION`, `MAX_SPEED`.
- `sim/drone.ts`: `MASS_RATIO`, `HIT_RESTITUTION`, `BOOST_KICK`, `BOOST_LIFT` for a hit by the drone.
- `scene/world.ts`: `CLICK_RADIUS`, how near to the ball a click must be.

**Rebuild**: none. **See**: click the ball, press E near it, fly into it with Shift.

**Check**: `sim/sim.test.ts`, `sim/shot.test.ts`, `sim/goal.test.ts` (it throws 5,000 balls), `party/trophy-place.test.ts`, `play.mjs`.

**Watch out**

- `sim/shot.ts` tries a kick on a copy of the ball first, and turns it when the way is blocked. The direction is not always the one of the click.
- `goal.test.ts` wants every ball to come to rest where a click or E can free it.

### Change the size or the first place of the ball

**Edit**

- Size, all together:
  - `BALL_RADIUS` in `src/data/office-world.ts`
  - `BALL["r"]` in `v2/layout.py`
  - `size=0.22` of `"ball"` in `v2/props.py` (the diameter)
  - `R` in `src/components/OfficeWorld/sim/test-corner.ts` and in `sim/shot.test.ts` beside it
  - `ON_FLOOR` (0.14, a little more than the radius) and the height 0.11 in `BEFORE_WINDOW`, in `src/components/OfficeWorld/sim/shot.ts`
- First place: `BALL` in `v2/layout.py`, and `HOME` in `sim/test-corner.ts`. The page reads the place from the node `DYN_ball` in `world.glb`.
  Three tests have a copy, `(1.48, 0.11, -1.38)`: `use/autopilot.test.ts`, `use/way-home.test.ts` and `sim/shot.test.ts`.

**Rebuild**: full rebuild (about 30 min).

**See**: from the start, on the rug. **Check**: `sim/goal.test.ts`, `sim/shot.test.ts`, `play.mjs`.

**Watch out**

- `/office` is built from the same two files in `v2/`. Its next build changes its ball too.
- The gaps beside the goal must stay narrower than the ball, and `GAPS` in `sim/goal.ts` fits today's ball.

### Move the goal or change its size

**Edit** both, with the same numbers. Blender's y is minus the page's z.

- `GOAL` in `design/office/next/world.py` (the bars that show)
- `GOAL` in `src/components/OfficeWorld/sim/goal.ts` (the line, the net, the sheets for the ball), with the hand-written points of `NET_PROFILE` and `GAPS`

These follow by hand:

- `TROPHY` and `LID` in `src/components/OfficeWorld/party/trophy-place.ts`: the trophy stands in the gap beside the goal.
- `design/office/next/play.mjs` (`GOAL`), `skins.mjs` (`score`), `party.mjs` (`AT_GOAL`, `TROPHY`, the throws in `score`), `break.mjs` (the ball at x 2.68).

**Rebuild**: full rebuild (about 30 min), because the bars have baked light.

**See**: press 5 and look around, or fly down from the start. To throw the ball in, open the page with `?debug` and type:

```js
const { ball } = officeWorld.state;
ball.position.set(2.68, 0.11, -0.85); ball.velocity.set(0, 0, 2.4); ball.resting = false;
```

**Check**: `sim/goal.test.ts`, `sim/shot.test.ts`, `use/autopilot.test.ts`, `party/trophy-place.test.ts`, `party/trophy-room.test.ts`, `play.mjs`, `party.mjs`.

**Watch out**

- The gaps to the low shelf and to the step of the On Air corner must be narrower than the ball (0.22 m). It would lie there for good.
- `STAGE_X` in `sim/goal.ts` repeats `X0` in `parts/back_stage.py`. `sim/test-corner.ts` and `trophy-place.test.ts` hold `3.28` too.
- The two backs differ on purpose: `y_back` 0.026 for the bar, `backZ` -0.036 for the net in front of it.
- `aimX` in `play.mjs` is not the middle of the goal. From the rug the near post hides a part of the mouth, so the shot goes a little beside it: 2.637 for a goal at 2.68. `aimFrom` in `sim/goal.ts` gives this number within 2 mm.

### Change after how many goals the party comes

**Edit**: `PARTY_AT` in `src/components/OfficeWorld/sim/goal.ts`. The party, the big word, the skin and its words follow by themselves.

These follow by hand:

- `scene/skins/unlock.test.ts`: the goals that it scores, and the sentence with "5".
- `design/office/next/skins.mjs`: `GOALS`, and the goals that it scores.
- `design/office/next/coat.mjs`: the loop in `openAll`.
- `design/office/next/pad-bar.mjs`: the loop with `signals.emit("goal", goals)`.
- `design/office/next/party.mjs`: "5 goals!", `goals === 5`, and `score(5)`.
- The trophy has the shape of a five, `FIVE` in `party/trophy-shape.ts`, and its plate says `words("5 GOALS", …)` in the same file. `LETTERS` there
  holds only the signs of these two words. Give a new digit its strokes there, or the trophy is not built.

**Rebuild**: none.

**See**: with `?debug`, type `officeWorld.state.signals.emit("goal", 5)`. The party comes without the ball.

**Check**: `scene/skins/unlock.test.ts`, `party/party-time.test.ts`, `party.mjs`, `skins.mjs`, `words.mjs layout`.

### Change the party

**Edit**, in `src/components/OfficeWorld/party/`:

- How long: `PARTY_SECONDS` in `party-time.ts`. What it waits for is in the same file.
- Light: `BEAT`, `COLORS`, `HOUSE`, `STRIPS`, `AT_GOAL` in `party-light.ts`. `CALM` is the light with less motion.
- Confetti: `confetti-plan.ts`. The number of pieces is `quality.dust / DUST_PER_PIECE` (`index.ts`).
- The big word: `ui/goal-word.tsx`. The crowd: `sound/crowd.ts` (`LEVEL`).

**Rebuild**: none. **See**: as above, by day and by night (N), and with less motion set in the system.

**Check**: `party/party-light.test.ts`, `party/party-time.test.ts`, `party/confetti-plan.test.ts`, `party.mjs`, `party.mjs --light day`.

**Watch out**

- No light may flash more than three times in any second. Faster light can harm people. `party-light.test.ts` counts, and it wants ten flashes in all too.
- That test adds the flash of the goal, and repeats two numbers of `scene/world.ts`: `FLASH_SECONDS` 1.5 and the power 1.6. Change them together.
- `BREATH` keeps the flash of the goal away from the party. Do not make it shorter without the test.
- The cheer is written for a party of 9.5 s: `SECONDS` (13) and the times in `swell`, `shoutsAt`, `applause` and the list of whistles in `sound/crowd.ts`. Change them with `PARTY_SECONDS`. `party.mjs` knows the crowd as the only sound that plays once and lasts over 12 s.
- The fall of a piece of confetti is written twice: `heightAt` in `confetti-plan.ts`, and in the shader in `confetti.ts`. The test sees only the first one.
- The mirrors of the room stop during the party (`scene/world.ts`), or they would keep its colours.
- The party comes once in a visit. Load the page again to see it again.

### Change the trophy

**Edit**, in `src/components/OfficeWorld/party/`: the shape in `trophy-shape.ts`, the look in `trophy.ts`, the place in `trophy-place.ts` (`TROPHY`).
The height that you see is `CUP` in `trophy-shape.ts`, and `TROPHY` holds the height for the rest of the page: change both. `party.mjs` has
a copy of place and size, also called `TROPHY`.
`HULL` is what the drone hits. `LID` is what the ball meets.

**Rebuild**: none. The trophy is made in code. **See**: as above, then look beside the goal, on the side of the On Air corner.

**Check**: `party/trophy-shape.test.ts`, `party/trophy-place.test.ts`, `party/trophy-room.test.ts` (it reads the real `world.glb` and `back.glb`), `party.mjs --part solid`.

**Watch out**

- `HULL` must stay a little wider than the shape, and `LID` must hide all of it from the ball.
- Keep `AROUND` in `trophy-shape.ts` a multiple of ten. Only then does a line of the mesh lie on each crease of the cup.
- `TABLE_X` is 4 mm less than the first number of `TABLE` in `design/office/next/parts/back_stage.py`, and `EYE` repeats `CLEARANCE` in `scene/follow-camera.ts`.

---

## The dragon and its balls

### Move a Dragon Ball

**Edit**: `HIDING_PLACES` in `src/components/OfficeWorld/hunt/places.ts`. `above` is a point in free air. The ball falls from there onto the first surface.

- A place in the back half or on the balcony needs `part`, and `spare` for the case that this part does not load.
- Ball 4 stands on the shelf in `world.glb`. Its place is `DRAGONBALL` in `v2/layout.py`, and `ON_SHELF` in `hunt/places.test.ts` repeats it.
- Ball 7 rolls out of the tiny door. `SPEED` and `ASIDE` in `hunt/door.ts` decide where it stops.

In `design/office/next/play.mjs`, change the height of the ball in `wanted`. The list goes by stars, 1 to 7.

**Rebuild**: none. Only ball 4 needs the full rebuild (about 30 min).

**See**: fly there. With `?debug`, `officeWorld.features.get("hunt").orbs.map((o) => o.place)` gives the resting places. A ball counts as found within `FIND_DISTANCE` (`hunt/sight.ts`).

**Check**: `hunt/places.test.ts`, `hunt/sight.test.ts`, `hunt/door.test.ts`, `play.mjs` ("the seven Dragon Balls lie in their places"), `door.mjs` for ball 7.

**Watch out**

- One section holds one ball at most, also when a part is missing. The Showcase section has none, except the spare place of ball 7.
- No unit test looks whether the ball lies well or can be seen. Look at it.
- The glow around ball 4 is baked into the shelf (`v2/lighting.py`). `/office` uses the same `layout.py`.
- Ball 7 rolls out in two halves: first the robot pushes it, then the hunt has it. No test compares the halves, and the ball jumps between them when they differ. Change together:
  - the slant of its way: `ASIDE` (-0.15) in `hunt/door.ts`, `SLANT` in `objects/balcony/tiny-door-plan.ts`, 0.15 in `AXIS` and `SLANT` of `tiny-gift.ts`, and -0.15 in `update` of `tiny-robot.ts`;
  - the place where the hunt takes it: `INSIDE` (0.16) in `hunt/door.ts` is `RELEASE + BEFORE` of `tiny-door-plan.ts`;
  - its glow: `GLOW` (0.5) in `tiny-gift.ts` is `ROLL_GLOW` in `hunt/index.ts`.
- The stars of a ball stand upright in a frame that is written twice: `frame` in `hunt/tumble.ts`, and `right` and `up` in the shader in `hunt/orbs.ts`.

### Change how many balls there are

The number is seven in many places, so this is a larger change. `ORB_COUNT` in `hunt/places.ts` is not enough.

**Edit**, in `src/components/OfficeWorld/`:

- `HIDING_PLACES` in `hunt/places.ts`
- `ALL` and `NAMES` in `ui/hunt-counter.tsx`
- `pattern` in `hunt/orbs.ts`: it draws the stars in one ring, with one star in the middle from five on
- the row of found balls on the window sill: `SILL` in `hunt/places.ts`
- the flight of the balls to the call: `seat - 2.5` in `makeOrb` in `hunt/index.ts` is the middle of six balls
- `SCALE` in `sound/chimes.ts`: one note for each find
- `HEARTS` in `dragon/shape.ts`: one warm light in the dragon's body for each ball
- `HOW` in `scene/skins/unlock.ts`, and `scene/skins/unlock.test.ts`

Then `wanted` in `play.mjs`, the words in `skins.mjs`, and the loops to 7 in `words.mjs` and `pad-bar.mjs`.

**Rebuild**: none. **See**: find all of them, and look at the window sill.

**Check**: `npm run test:office`, `play.mjs`, `skins.mjs`.

### Change how the dragon is called

**Edit**, in `src/components/OfficeWorld/`:

- `dragon/index.ts`, constructor of `Dragon`: it rises on the signal `found` with all balls, or when a visitor who saw it uses ball 4.
- `CALL` in `hunt/call.ts`: the seconds from the last find to the answer, the lights and the dragon. The balls, their sound and the dragon all read it.
- `CALLED_AGAIN` in `dragon/index.ts`: the seconds after a call with ball 4.

**Rebuild**: none.

**See**: `?dragon` calls it at Enter, and brings the night. `?dragon=24` joins it after 24 seconds, and `?dragon=24,0` holds it there. Press 8.

**Check**: `skins.mjs`, `party/party-time.test.ts` (the party waits for a called dragon), `show.mjs --part shapes`.

**Watch out**

- `?dragon` does not open the skins. Only the seventh ball does.
- By day the dragon brings the night, and gives the light back when it has gone (`sim/day-night.ts`). It waits while the fountain show runs.
- Emit `dragonCalled` for every new way to call it, or the party may begin beside it.

### Change where and how long the dragon flies

**Edit**

- The way: `WAY` in `src/components/OfficeWorld/dragon/flight.ts`, as x, y, z and speed. `AT_STREET`, `AT_CIRCLES` and `AT_REST` are positions in this list. Correct them when you add or remove a point.
- How long: `CIRCLES` (metres of slow circles) and `GOING` (seconds to leave) in `dragon/index.ts`. `CALM_STAY` is for less motion.

**Rebuild**: none. **See**: `?dragon`, then `?dragon=<seconds>,0` at each new point.

**Check**: `dragon/flight.test.ts` (it passes the house once, at 11 to 24 m, and never jumps).

**Watch out**

- Nothing compares the way with the buildings. Look at the whole flight after a change of the way or of the city.
- The song is written for 105 s (`CHORD` x `CHORD_COUNT` in `sound/choir.ts`), and the whole flight takes about 84 s. In a flight longer than the song the choir stays on its last chord: raise `CHORD_COUNT`.
- `trail.ts` leaves out the last 230 m of the way. The dragon flies the same circle again there, and the light would lie on itself. Change the number together with `CIRCLES`.

### Change the dragon's light and look

**Edit**, in `src/components/OfficeWorld/dragon/`:

- Light on the city: `LAMPS` in `index.ts` (point of the spine, strength) and `dragonColors` in `dragon-light.ts`. Both have `COUNT` entries.
- Light that stays in the sky: `AFTERGLOW` in `index.ts`.
- The body: `creature.ts` and `shape.ts`. The trail: `trail.ts`. Its song: `sound/choir.ts`.

**Rebuild**: none. **See**: `?dragon=24,0`. **Check**: `dragon/flight.test.ts` (less than 32,000 triangles in each draw), `pixels.mjs`.

**Watch out**: `dragonLights` is read by the houses, the balcony, the sound and more. Only the dragon may write it.

---

## Sounds

All sounds are made in code. There is no sound file to replace.

### Change a sound, or how loud it is

**Edit**, in `src/components/OfficeWorld/sound/`:

| Sound | File |
| --- | --- |
| Ball, net, lamp switch, a bump | `hits.ts` |
| Finds, goal, glow, use, day and night | `chimes.ts` |
| Drone, push over the rail | `rotors.ts`, `push.ts` |
| Room, rain and thunder, life outside | `room-tone.ts`, `weather.ts`, `night-life.ts` |
| DJ deck | `deck.ts`, `groove.ts`, `groove-score.ts` |
| Dragon, party crowd, fountains, tiny door | `choir.ts`, `crowd.ts`, `fountains.ts`, `tiny-visit.ts` |

- One sound: `peak` in its `tone(...)` or `puff(...)`. Pitch is `hz`. `decay` and `slide` are time constants in seconds, not lengths: after seven times its `decay` a sound is 60 dB down.
- All sounds from one place: `near`, `fall` and `room` of its `Place`. Six stand in the constructor of `soundscape.ts`, the other six in `deck.ts`, `room-tone.ts` and `weather.ts`.
- Everything: `mixer.ts`.

**Rebuild**: none. **See**: do the thing in the world, near and far, also from the balcony.

**Check**: `sound/sound.test.ts` and `sound/tune.test.ts` hold the notes and the tempo of the deck, `sound/fountains.test.ts` the second start of a show, the echo and the dog. No check judges how it sounds: listen.

**Watch out**

- The chimes, the deck, the dragon and the fountain show all play in F. Another key clashes when two sound at once.
- The lamps on the deck follow `BPM` in `sound/groove-score.ts`. The three bars in its panel do not: `beat 600ms` in `objects/play/deck-panel.module.css` is one beat at 100 a minute, written by hand.
- `beat` in `deck.ts` takes off `outputLatency`, because wireless headphones play about a quarter of a second late. Safari does not have that value, so keep `|| 0`.
- The music of the fountains is `show/show-tune.ts`, on the beats of `show/show-score.ts`.
- A compressor and a ceiling follow all sounds. A louder sound makes the others quieter at that moment.
- The browser's compressor raises its own output, by about 3 dB with the settings in `mixer.ts`. The gain of 0.75 after it takes that back: set it again after a change of `threshold`, `knee` or `ratio`.
- `RATE` is lower than usual to save memory: 32,000 in `groove.ts` and `crowd.ts`, 24,000 in `night-life.ts`. Nothing above half of it can sound, so raise it for a brighter sound.

### Add a sound

**Edit**, in `src/components/OfficeWorld/`:

1. Write a function in a file in `sound/`, from `tone` and `puff` in `sound/kit.ts`.
2. Add a method to `Soundscape` in `sound/soundscape.ts` that gives it a place. `soon(ctx)` is the earliest time it may start.
   For the sound of a thing that the visitor uses, that place is `this.object`: it follows the thing in focus.
3. In the list `off` in `sound/index.ts`, add `signals.on("<signal>", () => play((s) => s.<method>()))`.
4. When no signal fits, add one to `SignalMap` in `sim/signals.ts` and emit it where the thing happens.

**Rebuild**: none. **Check**: the type check, then listen. `play.mjs` fails when the console shows an error.

**Watch out**

- For the loudness, compare `peak` with a sound that you know: the use of a thing (`accept` in `chimes.ts`) has about 0.1, a kick at the ball (`kickBall` in `hits.ts`) 0.5. Then a person listens.
- Always go through `play(...)`. It drops the sound when the page is mute or hidden. Without it, all of them sound together later.
- A sound that repeats fast needs a kind in `APART` in `soundscape.ts`, as the bounce has.
- The listener of the audio stays at the origin, and each `Place` in `sound/mixer.ts` moves in the space of the camera. Firefox has no parameters on its listener, so do not move the listener.
- `wide` of a `Place` keeps left and right apart. Use it only for what is always ahead, such as the drone: from one side both channels reach one ear and sound louder.

### Change the sound switch, or when sound may start

**Edit**, in `src/components/OfficeWorld/`: `sound/choice.ts` (on by default, kept as `office-sound`), `ui/sound-button.tsx` (button and key M), `enter()` in `scene/stage.ts`.

**Rebuild**: none. **See**: press M, load the page again, press Enter.

**Check**: `party.mjs --part sound`, `rail.mjs --part mute`, `break.mjs --only refused`.

**Watch out**

- The `AudioContext` must be made inside the click on Enter. A browser refuses sound that starts earlier.
- iOS stops the `AudioContext` by itself, after a call for example. The next key or touch wakes it (`wake` in `sound/index.ts`). A context
  whose sound device hangs still says that it runs: only its clock tells (`watch` in the same file).
- A panel with a film needs its object id in `FILMS` in `sound/index.ts`, or the DJ deck plays over the film.

---

## Slow devices

### Change the graphics of a kind of device

**Edit**: `PLANS` in `src/components/OfficeWorld/render/tiers.ts`. There are four tiers: `desktop`, `laptop`, `phone`, `weak`.

- `quality` is fixed for the whole visit:
  - `dust`: specks in the beams. `cars`: share of the cars, 0 to 1. `jets`: jets of the fountains.
  - `airSteps`: samples along each view ray for the lit air. 0 leaves the air out. `airScale`: size of the air's picture against the screen.
  - `shadowSize`: edge of the headlight's shadow map. 0 leaves its shadows out. `reflectionSize`: edge of the picture that the mirrors show.
  - `samples`: samples per pixel of the scene, 1 or 4. WebGPU knows no other number.
  - `fine`: 1 smooths the edges and enlarges a smaller picture on the page. 0 makes the canvas itself smaller, and the browser enlarges it.
- `cars` is also the share of the people, and `dust` also sets the number of confetti pieces.
- `canvas` and `most` are millions of pixels. `steps` go from the best picture to the cheapest.
- `share` in a step is the part of the canvas's width and height that it draws. `rescue` marks a step that looks soft: only a device under 27 frames a second gets it. `patience` is the longest time, in seconds, that a device waits before it tries a better picture again.
- `WEBGL_DESKTOP` lowers some numbers of the desktop tier on WebGL2.
- Which device gets which tier: `tierOf`, with the patterns `SOFTWARE`, `WEAK_PHONE`, `INTEGRATED`, `OWN_CARD`.

**Rebuild**: none.

**See**: `?tier=weak` shows a tier on any computer. `?quality=airSteps:0,samples:1` changes single numbers. Add `&renderer=webgl` for WebGL2.

**Check**: `render/steps.test.ts`, `shoot.mjs --fps --query tier=laptop`, `busy.mjs`, `pixels.mjs`. `busy.mjs` can pass only for the desktop
tier: it waits for the full picture to come back, and the other tiers start below it or never leave it.

**Watch out**

- `steps.test.ts` wants each step to draw the same picture as the one before, or to cost at least 5 % less. The last step must cost less than 60 % of the first.
- `?tier=phone` gives the graphics of a phone, but not the touch buttons. Those need a real or simulated touch screen.
- With `samples: 1` (tier `weak`) `alphaToCoverage` does nothing: tufts of leaves are whole squares there, and the motel's blocks have no holes. What must have holes there too needs `Discard`, as in `outside/court-surfaces.ts`.
- `gpuName` asks WebGL for the name of the graphics chip, also when WebGPU draws, because WebGPU does not tell a small chip from a big one. Firefox gives the name at once, and warns when a page asks for the extension, so `gpuName` does not ask there. Chrome and Safari give it only through the extension. An iPhone reports few cores for privacy, so `tierOf` does not count them on an Apple chip.
- Measure with nothing else on the graphics card.

### Change when the picture gets simpler, or when the page gives up

**Edit**, in `src/components/OfficeWorld/render/`:

- `governor.ts`: `TIGHT` and `SLOW` (when it goes down), `FAST` and `CALM` (when it comes back), `HOPELESS` and `GIVE_UP` (when the poster comes).
- What a step leaves out: `Ease` in `steps.ts`. Step 1 makes the lit air smaller (`EASED_AIR` in `pipeline.ts`) and draws the lamp's shadows in every second frame (`setPicture` in `scene/world.ts`). Step 2 fades the lit air out.

**Rebuild**: none.

**See**: no parameter fixes a step. With `?debug`, `officeWorld.picture` says which part of the canvas is drawn and the `ease`.

**Check**: `render/governor.test.ts` (it plays devices with fixed frame times), `busy.mjs --base http://localhost:3120 --backend webgpu`, then with `webgl2` (without `--base` it looks at port 3140).

**Watch out**

- The factors 1, 0.93 and 0.82 in `costOf` (`steps.ts`) are the cost of each `ease`. The governor decides with them, and `governor.test.ts` repeats them.
- The governor rests during the fountain show and the party (`scene/stage.ts`).
- In `run` of `scene/stage.ts` the governor comes before `world.frame`, because a new size empties the canvas. The other order shows an empty picture for one frame at each step.
- The first 20 seconds never bring the poster, because the world still loads then.

### Make the pictures of the poster again

**Edit**: nothing. `static/office/still-<day|night>-<wide|tall>.webp` are generated. The two camera places are in `design/office/next/stills.sh`.

**Rebuild** (1 min): start `dev.mjs`, then
`PLAYWRIGHT_MODULE=<folder> FFMPEG=<ffmpeg with libwebp> bash design/office/next/stills.sh`.
ffmpeg may be missing on the `PATH`: give the full path of the program.

**See**: `?poster=slow` in a wide and a tall window. The clock of the computer picks day or night: open the two other files by themselves.

**Check**: nothing checks the size. The script prints it, and its goal is under 180 KB for each file.

---

## The page around the world

### Change the words before Enter

**Edit**: the block with the class `welcome` in `src/components/OfficeWorld/index.tsx`. The keys below come from `ui/key-hints.tsx`. What a screen reader hears while it loads is in `ui/loading-news.tsx`.

**Rebuild**: none. **See**: load the page, and wait.

**Check**: `words.mjs welcome`, then with `--touch`. In a low window every word must be reachable, and none may lie under a button.

**Watch out**

- Read "Copy and Proof Rules" in `PRODUCT.md` first.
- Every browser check finds the button by its name "Enter". Another word there breaks all of them.

### Change the title or the link in the menu

**Edit**: the title on the start screen is the `h2` in `src/components/OfficeWorld/index.tsx`. The link is the item with `to: "/office-next"` in `docusaurus.config.ts`: its `aria-label` says the same words as the title, so change both. Its icon is `static/img/drone.svg`, and `.navbar__drone` in `src/css/custom.css` gives it the size and the baseline of the emojis beside it.

**Rebuild**: none. **See**: `npm start`, because `dev.mjs` has no menu. Look at the bar at 1440 and 997 px and at the phone menu, light and dark.

**Check**: `words.mjs welcome`, then with `--touch`, and `npm run build && npm run check:build`.

**Watch out**

- The browser tab has a title of its own, `TITLE` in `src/pages/office-next/index.tsx`.
- Look at the icon at its true size of about 18 px. Fine lines vanish there.

### Change when it is day and when it is night

**Edit**

- The rule of the clock: `src/data/daylight.ts`. `LATITUDE` gives the length of the days, `FAR_SOUTH` the time zones where June is winter. `/office` and both wall clocks use it too.
- How often a page looks at the clock: `src/components/OfficeScene/clock-light.ts`.
- Who wins, the clock, the visitor, the dragon or the show: `sim/day-night.ts`.
- The button: `switchLight` in `src/components/OfficeWorld/index.tsx`.

**Rebuild**: none. **See**: set the clock or the time zone of the computer, or run `clock.mjs --shots <folder>`.

**Check**: `src/data/daylight.test.ts`, `sim/day-night.test.ts`, `clock.mjs` in a wide window and with `--size 412x915`, `clock.mjs --part office` for `/office`, `break.mjs --only late,lateTwice,lateShow,lateNever,day`, `show.mjs --part early`.

**Watch out**

- The sun stands highest at 12:00 of the zone's winter time. At the edge of a wide time zone dusk comes up to an hour or two early or late.
- The poster takes the clock too: its pictures exist for day and night.
- The small light maps of both lights count before Enter, one at a time. `START_BYTES` in `src/data/office-world.ts` holds for both.

### Change a message in the world

**Edit**: `LATER_LIGHT`, `THINGS_LOST` and `aboutPlace` in `src/components/OfficeWorld/index.tsx`. The words about skins are in `scene/skins/unlock.ts`, those of the fountain show in `ui/show-news.tsx`.

**Rebuild**: none. **Check**: `words.mjs layout`, `words.mjs said`, `break.mjs` (it waits for some of these sentences).

**Watch out**

- A message stands twice in the page: once to see, once for a screen reader. Use `tell(...)`, which does both.
- An element with `role="status"` must stand in the page, empty, before its first words come. One that appears together with its words is not read.
- The Day/Night button has `aria-disabled` and not `disabled` when the other light did not load. It must still take the focus and a press, to say why.

### Change the poster (no 3D, too slow, not loaded, stopped)

**Edit**: `WORDS` in `src/components/OfficeWorld/ui/poster.tsx`. An entry with `again` shows a button to start again. The links are `PLACES` in the same file.

**Rebuild**: none. **See**: `?poster=unsupported`, `?poster=slow`, `?poster=load`, `?poster=stopped`.

**Check**: `break.mjs --only offline,lost,code`.

**Watch out**: The hints of the links come from `src/data/office.ts` and `src/data/showcase.ts`. The client names there have approved wording.

### Change the title, the description or the share picture of the page

**Edit**

- The words: `TITLE` and `ABOUT` in `src/pages/office-next/index.tsx`. Search results show both. `ABOUT` also stands in the page while it loads, for a visitor or a crawler without WebGL.
- The share picture: the card `office-next` in `scripts/og-cards.mjs`. The root `README.md`, "Share pictures", says how to make it. Its scene is a picture of the poster, so make it again after new poster pictures.

**Rebuild**: none. **See**: `npm start`. `dev.mjs` has a stand-in for the layout and does not show them.

**Check**: `npm run build && npm run check:build`.

**Watch out**: `/office` is in search results too, so the title and the description must tell the two pages apart. `check:build` compares them.

### Change the credits

**Edit**: the lists in `src/data/office-credits.ts`. The sentences around them are in `src/components/OfficeCredits/index.tsx`.

- `WORLD_CC0_CREDITS`, `NASA_CREDITS` and the single credits such as `MOSS_CREDIT` show only for `/office-next`.
- `used: false` keeps an entry of `CC_BY_CREDITS`, `CC0_CREDITS` or `WORLD_CC0_CREDITS` in the file and off the page. The other lists do
  not read it. `onlyInOffice` keeps an entry of `CC_BY_CREDITS` off `/office-next`, and works in no other list.
- The art of games, books and the pictures of the On Air corner is in `TRADEMARK_ART`.

**Rebuild**: none. **See**: `npm start`, then `/office-next/credits` and `/office/credits`.

**Check**: `npm run typecheck`, `npm run build && npm run check:build`.

**Watch out**

- `/office/credits` uses the same component and the same lists. Look at both pages.
- No test compares the credits with the files that the page loads. Every new model, texture or book needs its entry by hand.
- `render/enlarge.ts` and `render/edges.ts` follow the code of others (`FILTER_CREDIT`, `EDGES_CREDIT`). Their credits stay as long as the files do.

---

## Update the package `three`

**Edit**: `three` and `@types/three` in `package.json`, both to the same version. Run `npm install`. Then:

- Copy `basis_transcoder.js` and `basis_transcoder.wasm` from `node_modules/three/examples/jsm/libs/basis/` to `static/basis/`. Today they are byte for byte the same.
- When their size changes, change `START_BYTES` in `src/data/office-world.ts`.
- `postprocessing` 6.39 allows only versions of three below 0.188. `/office` needs it, so update it first.

**Rebuild**: none. The models and light maps stay.

The world uses these parts that three does not promise to keep:

| Part of three | Used in `src/components/OfficeWorld/` | What breaks | What proves it |
| --- | --- | --- | --- |
| `renderer._nodes.getForRenderAsync` | `makeStoppable` in `render/renderer.ts` | A visitor who leaves early leaves work, workers and errors behind | `break.mjs --only leaveCompiling,leaveFlying` |
| `renderer.backend._completeCompile` (WebGL2) | the same function | the same | the same, with `--backend webgl2` |
| `renderer._pipelines.updateForRender`, `getForRender` | `compileAside` in `render/renderer.ts` | The picture stops for each new material | `show.mjs --part start`, `party.mjs --part play`, `coat.mjs --part skin` |
| `renderer.backend.isWebGPUBackend`, `.gl`, `.device` | `render/renderer.ts`, `outside/quarter-material.ts` | Wrong branch for the renderer, or a graphics context that stays | `break.mjs --only leaveCompiling` on both |
| `renderer.onDeviceLost` | `scene/stage.ts` | No poster after a crash of the graphics | `break.mjs --only lost` |
| `boundingSphere` on a mesh, read before the one of its geometry | `outside/through-window.ts`, `scene/into-window.ts` | Things outside vanish, or all of them are drawn | `window.mjs` |
| `setupLightMap`, `setupEnvironment` of the node materials | `render/surfaces.ts`, `objects/balcony/tiny-surface.ts`, `outside/balcony-light.ts` | The baked light or the mirrors are gone | `close.mjs`, and pictures from `shoot.mjs` before and after |
| `renderer.info.render.drawCalls` | `outside/house-shadows.ts` | The front of the house over the balcony has no shadows | look back at the house from outside, by day |
| `getTextureNode` and `setResolutionScale` of `BloomNode` | `render/pipeline.ts` | No glow, or an error at the start | `play.mjs`, then look at a lamp at night |
| Depth texture of the lamp's shadow, `lightShadowMatrix` | `render/air.ts` | The beam shines through things | look at the beam behind the monitor |
| `reversedDepthBuffer` on the renderer in a node builder | `render/depth.ts` | Wrong shadows outdoors, wrong pools of light in the street, a wrong beam | pictures from `shoot.mjs` before and after |

**See**: the start, the balcony, the dragon (`?dragon`), the party, a skin. Do it on WebGPU and with `?renderer=webgl`.

**Check**, in this order:

1. `npm run typecheck` and `npm run test:office` (15 s).
2. Look whether the private names still exist, each in its own file. These commands print 1, 1, 2 and 2 lines:

   ```bash
   cd node_modules/three/src/renderers
   grep -nE "^\s+getForRenderAsync\(" common/nodes/NodeManager.js
   grep -nE "^\s+_completeCompile\(" webgl-fallback/WebGLBackend.js
   grep -nE "^\s+(getForRender|updateForRender)\(" common/Pipelines.js
   grep -nE "this\._(nodes|pipelines) = new" common/Renderer.js
   cd -
   ```

3. `break.mjs`, `play.mjs`, `window.mjs`, `close.mjs`, `pixels.mjs`, `show.mjs`, `party.mjs`, `coat.mjs`, each on both backends.
4. `start.mjs` before and after the update on the same quiet computer, because three writes the shaders.
5. `npm run build && npm run check:build`, then `/office`, which uses the same package through React Three Fiber.

**Watch out**

- `makeStoppable` and `compileAside` do nothing when a private name is gone. No type, no unit test and no error says so.
- Two trees that compile at once break each other in three r187. Keep the queue in `scene/turns.ts` until a test shows that a new version does not need it.
- `compileInto` in `render/renderer.ts` relies on the order inside `compileAsync`: it reads the meshes and the target before its first pause.
- three keeps the last world in tables of its own, and a Playwright handle on the canvas holds it too. A search for a memory leak lets go of the handle first (`leavePage` in `break.mjs`).
- Import only from `three`, `three/webgpu`, `three/tsl` and the addons in use. `ShaderMaterial` and `onBeforeCompile` do not work in this renderer.
