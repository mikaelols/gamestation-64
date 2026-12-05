# Vikersund GP: slalom and giant slalom

A plan for two new Olympic events in Vikersund GP (`public/games/monsterhoppet/`). The one hard requirement is **realistic physics**. Two sessions build from this file alone: a **coding session** and a **modelling session** (Blender). Section 9 says who owns which files. Nothing here is built yet.

Read before starting: the header of `mods/vgp.js`, `mods/olympics.js`, and the README sections "Vikersund GP's mods" and "Vikersund GP's models".

## 1. What was found in the running game

These facts were checked in the browser on 2026-12-05. They decide the architecture.

- **The jumping world is drawn three times too big.** `game.config.worldScale` is 3: the hill's lengths are metres × 3, but the jumper is real size (about 1.8 units tall, skis 2.5 units). The alpine events do not copy this. **In everything alpine, 1 unit is 1 metre.**
- **The bundle idles happily in the `menu` phase.** With the title hidden, the world's meshes hidden and the camera set in `vgp.beforeRender`, a mod can draw its own slope and the game does not interfere. The sky follows the camera by itself. The lights (`hemi`, `sun`) light any mesh a mod adds. This was tried: a test slope rendered at 62 fps with no errors.
- **The scene.** `scene` has three groups: `jumper` (with `jumperRoot`, `snowSpray`, `blobShadow`), `course` (rings and gulls of the flight game) and `world`. `world` holds `sky`, `hemi`, `sun`, `terrain`, `hillDressing`, `inrun`, `rocks`, `structures`, `crowd`, `valley`, `forest` (282 instanced chunks, a million triangles) and `snowfall`. The lights are inside `world`, so `world` itself must stay visible: hide its children by name.
- **`world.dispose()` + `world.init()` (what `vgp.hills.set` does) makes new children.** Anything hidden by name is visible again afterwards. Listen to the vgp `hill` event and hide again.
- **The sun's shadow follows the jumper** (shadow camera ±48 units round him). It will not fall on an alpine slope unless the mod moves `sun.position` and `sun.target` in `beforeRender`. Not tried. A blob shadow is the fallback.
- **Fog** is `FogExp2` with density 0.000135, set for the big world. `world.setLighting()` resets it.
- **The game's loop** runs physics at a fixed 1/120 s, at most 8 steps a frame. The alpine simulation uses the same step.
- **The jumper's rig** poses itself every frame from the game's own animation (IK for legs and arms, 42 numbers a pose). Its feet are fixed to its skis. It is the wrong skeleton for an alpine skier (no independent edging, no poles in the hands).
- **Classes** come from live objects, as the other mods do it: `Mesh`, `BufferGeometry`, `BufferAttribute` from the terrain mesh, `MeshLambertMaterial` from `terrain.material.constructor`, `MeshBasicMaterial` and `CanvasTexture` as in `olympic-venue.js`, `InstancedMesh` from a forest chunk, `Group`, `Vector3`, `Matrix4`, `Quaternion` from `jumperRoot`.

## 2. Decisions in short

| Question | Decision |
| --- | --- |
| New hook in the bundle? | **None.** Everything works from `window.__game` and `vgp.beforeRender`. |
| Who simulates? | A new simulation in a mod (`alpine-physics.js`), fixed step 1/120 s. The bundle's physics is not used. |
| What does the bundle do meanwhile? | It stays in phase `menu`, with its keys locked (`vgp.lockInput`) and its title hidden. It keeps drawing the frame, the sky and the light. |
| The skier | A new figure with its own rig, built by a mod from model parts. The jumper is hidden. |
| The slope | A new terrain mesh built by a mod from a height function. The jumping world is hidden. |
| Units | 1 unit = 1 m. +y is up. The course runs towards +x. +z is the skier's right when he faces down the hill. |
| Which Games first | Lillehammer 1994 (Hafjell), both events. Oslo 1952 as a second step (decided, section 11). |
| Skis | The skis of the era, as numbers in a preset. The model also carries a modern preset for checking (decided, section 11). |
| Format | Two runs on two different courses, the best 30 start the second run in reverse order, combined time, hundredths. |
| Missed gate | Disqualified, the event is over for the player (decided, section 11). |
| Course | Generated from a fixed seed for each event and run, inside the real spacing rules. The same every time, so it can be learned. |

## 3. Architecture

### 3.1 New files

All in `public/games/monsterhoppet/mods/`, plain classic scripts like the others, loaded in `index.html` after `olympic-director.js` and before `olympics.js`, in this order.

| File | What it holds |
| --- | --- |
| `alpine-physics.js` | The simulation: the skier's state, the forces, one fixed step. Pure numbers: no DOM, no three.js, no `vgp`. Also loadable in Node (ends with `if (typeof module !== 'undefined') module.exports = ...`) so it can be tested from the command line. Ski and snow presets live here. |
| `alpine-course.js` | The venues (slope profiles as numbers), the height function, the course setter (seed to gates), the gate-passing rules, and the scripted driver that skis a reference line. Also pure numbers and loadable in Node. |
| `alpine-skier.js` | The skier figure: loads the model parts, builds the rig, poses it from the simulation's state (lean, edge, tuck, cross-block, crash). Stand-in shapes until the models exist. |
| `alpine-world.js` | What is drawn: the terrain mesh, gates, nets, start house, finish, crowd, trees, snow spray, the track in the snow, fog and light. Hides the jumping world on the way in and brings it back on the way out. |
| `alpine.js` | One run from start to finish: the state machine (in the start house, running, finished, out), keys and touch, the camera, the HUD, sound, pause. Exposes `vgp.alpine`. |
| `alpine-event.js` | The Olympic event: the field, start order, the opponents' times, two runs, the boards, and the hand-over to `olympics.js` for the result, the medal and the ceremony. |

Outside the mods folder: `scripts/vikersund-alpine/check.mjs`, the numeric check of section 4.8 (Node, no browser).

### 3.2 `vgp.alpine` (in `alpine.js`)

```js
vgp.alpine.run({ venue, disc, run, kit, bib, nation, era, difficulty })  // -> Promise<result>
// result = { status: 'ok' | 'dnf' | 'dsq', time (seconds, 3 decimals), splits: [t1, t2], why?: 'missed' | 'straddle' | 'fall' | 'left' }
vgp.alpine.reference({ venue, disc, run, kit })   // -> seconds: the scripted driver's time on that course (cached)
vgp.alpine.leave()                                // out of the alpine world at once, the jumping world back
vgp.alpine.active                                 // true while the alpine world is up
```

For testing without the Olympic menu: `?alpine=gs` or `?alpine=sl` in the address goes straight into a single run at Hafjell after the game is up (add `&kit=sl2020` to pick a preset, `&run=2` for the second course), and `__vgp.alpine.run({...})` works from the console.

### 3.3 Taking over and handing back

`alpine-world.js` has `enter(venue)` and `leave()`.

On the way in:

1. `vgp.lockInput()` (keep the release function). The game then ignores keys.
2. Add class `vgp-alp` to `vgp.ui()`. In `mods.css` this hides `.mb-title` and anything else of the menu, as `vgp-oly` does for the Olympic boards.
3. Hide by name: in `world` the children `terrain`, `hillDressing`, `inrun`, `rocks`, `structures`, `crowd`, `valley`, `forest`; the scene's `course` group; the scene's `jumper` group; the Olympic venue's group if one is up (call `vgp.venue.leave()` first). Keep `sky`, `hemi`, `sun`, `snowfall`. Remember what was visible.
4. Add one group `alpineWorld` to the scene. Everything alpine goes in it.
5. Set the fog density for a slope seen over a few hundred metres (start at 0.0009; restore the old value on the way out). Set it after any `world.setLighting()` call.
6. Subscribe to vgp `hill`: if the jumping world is rebuilt while alpine is up, hide its new children again.

Every frame (`vgp.beforeRender`, registered once, does nothing when not active): step the simulation, pose the skier, move gates, spray and track, then set the camera last. `olympic-director.js` also sets the camera in `beforeRender`; alpine does not run while a director shot is up (`vgp.director.busy`).

On the way out: remove and dispose `alpineWorld`, show what was hidden, restore fog, camera `fov`, the sun, remove `vgp-alp`, release the input lock. The acceptance test for this is simple: after an alpine run, an ordinary jump from the main menu plays exactly as before.

The game's own pause menu belongs to a jump, so alpine has its own: Esc (or a pause button on touch) stops the clock and the simulation and shows "Continue" and "Leave the event". A hidden tab (`document.hidden`) pauses too.

### 3.4 Into the Olympic mode

`olympics.js` owns the hub, the nation picker, the run of events, `finish()` (medals, achievements, the ceremony) and the board helpers. Alpine events plug into it with small changes; the alpine rounds themselves live in `alpine-event.js`.

Changes to `olympics.js` (coding session):

- **Events.** Add to Lillehammer's list, after the three jumping events: `{ id: 'lh94-gs', kind: 'alp', sport: 'alpine', disc: 'gs', venue: 'hafjell', kit: 'gs1994', runs: 2, name: { en: 'Giant slalom', nb: 'Storslalåm' } }` and `{ id: 'lh94-sl', ..., disc: 'sl', kit: 'sl1994', name: { en: 'Slalom', nb: 'Slalåm' } }`. Give the jumping events `sport: 'jump'`.
- **`begin()`.** For `kind: 'alp'`: no `vgp.hills.set`, no `venue.enter`, no change to the scoring config. After the opening shots (if in a run), call `vgp.alpineEvent.start(state)`.
- **A small kit for event drivers.** Expose `vgp.olympics.kit = { panel, table, note, askQuit, finish, t, T }` so `alpine-event.js` can draw boards in the same style and end through the same `finish({ place, points, podium, board })`. For an alpine event `points` is the combined time in seconds; add `time` to what is stored in `saved.medals[id]`.
- **The ceremony.** `finish()` runs the ceremony on the outrun of the jumping hill. Before it, an alpine event leaves the alpine world and dresses the Games' main hill (`vgp.hills.set('k120')`, `vgp.venue.enter(...)`), as a jumping event would have. The medallist on the podium is then the jumper figure in his jumping suit. That is accepted for now (see "Later").
- **The run of the Games.** `saved.run.medals` is indexed by place in `ORDER`. New events at the end of Lillehammer's list keep the old indexes valid. If Oslo 1952 events come later they go in the middle: then store the run's medals by event id, and restart any run saved in the old form.
- **Texts that count.** "All three golds at Lillehammer" (the sweep) stays a ski-jumping prize: filter on `sport: 'jump'`. "Four events, four golds" (the grand closing) must count the events instead of naming a number, and must not say "jumps" only ("Takk for lekene" works for all). The `all-golds` achievement then needs the alpine golds too; players who have it keep it.
- **Texts that say "jump".** `T.quitNo` ("Keep jumping"), `T.startNo`, `T.jumped`, `T.col.name` ("Jumper") and the closing line are jumping words. Alpine has its own in `alpine-event.js` (section 6.6).
- **The opening shots** (`vgp.director.intro`) show the jumping hill. For an alpine event in a run, `alpine-event.js` makes its own short opening with `vgp.director.cut` over the alpine slope (the whole piste from the finish, the start house from below, the first gates from the start) after `alpine-world.enter`. Two or three shots, skippable the same way.

Opponents need alpine strengths: the jumping `strength` in `olympic-flags.js` puts Japan and Finland at the top, which is wrong on an alpine hill. `alpine-event.js` carries its own table for the same 20 nations and its own invented names (section 6.5). `olympic-flags.js` is not changed.

Storage: `vgp.alpine.v1` for the player's best time on each course and his best splits. Medals stay in `olympics.v1`.

## 4. Physics

The model is a point mass on a height field, with the skis as a blade that grips sideways up to a limit. It is the same idea as a tyre model in a driving simulation. Carving, skidding, speed lost in a skid, the pull of steep and flat parts, light skis over a knoll and heavy legs in a hollow all come out of the same few forces. Nothing is scripted per turn.

A rough prototype of exactly this model was run in Node while writing the plan (section 4.9). The numbers below are its starting constants. They are to be tuned, inside the checks of section 4.8.

### 4.1 State

| Symbol | Meaning |
| --- | --- |
| `p` | position on the map (x along the course, z across); height is `h(x, z)` |
| `v` | velocity, a 3D vector in the plane of the snow |
| `ψ` | where the skis point, an angle in the plane of the snow |
| `φ` | edge angle of the skis against the snow, signed (positive: turning towards +z), degrees |
| `θ` | how far the body leans into the turn (follows the forces with a short lag) |
| `stance` | 0 upright to 1 full tuck |
| flags | in the air, fallen, in the start house |

Inputs each step: `steer` (−1 to 1), `tuck` (0 or 1), `pivot` (0 or 1). Section 5 says where they come from.

### 4.2 The ground

`h(x, z)` comes from `alpine-course.js` (section 6.1) and is smooth (the slope and its change can be worked out anywhere).

- Normal of the snow: `n = normalize(−∂h/∂x, 1, −∂h/∂z)`.
- Gravity along the snow: `g_t = g − (g·n) n`, with `g = (0, −9.81, 0)`. Its direction is the fall line.
- Normal load per kilogram: `N = 9.81 · n_y + |v|² · κ`, where `κ` is the curvature of the snow along the direction of travel (positive in a hollow, negative over a knoll): `κ = h_tt / (1 + h_t²)^1.5`, with `h_t` and `h_tt` the first and second change of height along the map direction of travel (finite differences over ±0.5 m are fine).
- If `N ≤ 0` the skier is in the air: only gravity and air drag act, the skis grip nothing, until he is back on the snow. On a giant slalom knoll this gives a short flight.

### 4.3 The skis as a blade

Let `s` be the unit vector along the skis (from `ψ`), and `l` the unit vector across them, both in the plane of the snow. The slip angle `δ` is the angle between the velocity and the skis.

**Edge grip.** The most sideways force the snow gives, per kilogram:

```
a_grip = μ_e(φ) · N
μ_e(φ) = μ_flat + (μ_edge − μ_flat) · smoothstep(0°, 45°, |φ|)
```

A flat ski sideslips easily (`μ_flat` 0.3). A ski well on edge on hard race snow holds a sideways force of two to three times the load (`μ_edge` 2.6 on injected snow). Because it scales with `N`, grip drops over a knoll and rises in a compression.

**Sideways force.** It grows with the slip angle and levels off at the grip limit:

```
a_lat = −a_grip · tanh( sin δ · (|v| / (|v| + 3)) / 0.06 )     along l
```

The 0.06 (about 3.5°) sets how much the ski must slip to reach the limit. The `|v| / (|v| + 3)` factor keeps the step stable at walking speed. While the turn asks for less than the limit, `δ` stays at a degree or two: that is a carve. When the turn asks for more, the force stops growing, `δ` opens up and the skier drifts wide: that is a skid.

**Why a skid is slow.** The force acts across the ski, not across the velocity. With a slip angle its backward part is `a_lat · sin δ`. Nothing else is needed: a carved turn loses a little, a skidded turn loses a lot.

### 4.4 Turning the skis

The skis change direction for three reasons, added together:

```
dψ/dt =  e · c · sign(φ) · v_s / (R_sc · cos|φ|)          (1) the carve
       + steer · Ω · c · (1 − f · smoothstep(20°, 60°, |φ|))   (2) the skier's own steering
       + 3.0 · δ · (1 − e)                                (3) a flat ski swings into its direction of travel
```

- (1) is the classic carving relation: a ski with sidecut radius `R_sc`, tilted to edge angle `φ` and pressed into the snow, bends into an arc of radius `R_sc · cos φ`. `v_s` is the speed along the skis. `e = smoothstep(3°, 14°, |φ|)` (a flat ski does not carve) and `c = clamp(N / (0.5 · 9.81), 0, 1)` (an unloaded ski does not bend).
- (2) is leg steering and the bite of the shovel in a steered turn. `Ω` is the preset's steering rate; while `pivot` is held it is the larger `Ω_pivot` and the edge target is held under 18° (see 5.1). `f` says how much of it is lost at a high edge angle.
- (3) keeps a flat, unsteered ski running straight.

On a modern slalom ski (radius 12.5 m) term (1) does nearly all the work. On the long, almost straight skis of 1994 and 1952 it gives a third of what a slalom turn needs, and term (2) does the rest, with more slip. That is the real difference between the eras, and it falls out of two numbers in the preset.

### 4.5 Edge angle and balance

- The edge follows the input: target `φ_t = steer · min(φ_max, φ_tuck when tucked, |θ| + 25°)`, approached at the preset's `edgeRate`.
- The last term is balance. A skier can only tilt his skis about 25° more than his body leans (that is angulation at hip and knee), and he can only lean as far as the turn's forces hold him up. So at low speed the edge angle is small whatever the player asks, and it grows with speed, as on snow.
- The lean follows the forces: target `atan(|a_lat| / N)`, with a lag of 0.12 s.
- **Losing it.** If the grip lets go while the body is leaning hard, the body is suddenly leaning on nothing. Track the difference between `θ` and the lean the present force supports. Over 20° for more than 0.25 s is a fall onto the inside hip. Between 10° and 20° is a stumble: the edge is forced flat for 0.3 s (time lost, no fall). Start values; tune by feel.
- Fore and aft balance, pressure from ski to ski and pole plants are not player inputs. The figure does them (section 5.3).

### 4.6 What slows the skier

```
a_air  = ½ · ρ · CdA(stance) · |v|² / m            against v
a_snow = μ_k · sqrt(N² + a_lat²)                   against v
```

Snow friction scales with the whole load on the skis, not just the weight: in a 2.5 g turn the skis rub 2.5 times harder. With the skid loss of 4.3, this is what holds slalom speeds at 40 km/h on a hill where a straight run would reach 100.

Then: `dv/dt = g_t + a_lat · l − (a_air + a_snow) · v/|v|`, kept in the plane of the snow.

### 4.7 Constants to start from

The skier: `m` 85 kg with kit. Air density `ρ` 1.2 kg/m³. Drag area `CdA`: 0.20 m² in a tuck, 0.42 in a turning stance, 0.60 standing up.

| Snow | `μ_k` | `μ_flat` | `μ_edge` | Used for |
| --- | --- | --- | --- | --- |
| `injected` | 0.05 | 0.30 | 2.6 | the modern check preset |
| `packed` | 0.06 | 0.30 | 2.2 | Hafjell 1994 |
| `soft52` | 0.07 | 0.35 | 1.7 | Oslo 1952 |

| Ski preset | Length | `R_sc` | `φ_max` | `edgeRate` | `Ω` | `f` | `Ω_pivot` | `φ_tuck` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `sl2020` | 1.65 m | 12.5 m | 70° | 450°/s | 0.6 rad/s | 0.6 | 2.6 | 30° |
| `gs2020` | 1.93 m | 30 m | 68° | 300°/s | 0.45 | 0.6 | 2.0 | 30° |
| `sl1994` | 2.03 m | 40 m | 62° | 400°/s | 2.0 | 0.35 | 2.8 | 30° |
| `gs1994` | 2.07 m | 45 m | 62° | 270°/s | 0.9 | 0.35 | 2.0 | 30° |
| `sl1952` | 2.15 m | 64 m | 50° | 300°/s | 2.2 | 0.2 | 2.6 | 25° |
| `gs1952` | 2.15 m | 64 m | 50° | 240°/s | 1.1 | 0.2 | 2.0 | 25° |

Where the ski numbers come from: the modern lengths and the 30 m giant slalom radius are the FIS minimums for men. The old radii are worked out from typical ski shapes of the time with `R = L² / (8 · depth of the sidecut)`: a 1994 slalom ski with about 1 cm of sidecut over 1.85 m of running length gives 40 m or so; a wooden ski of 1952 with 7 mm gives over 60 m. They are estimates, good enough for the feel of the era, not measured skis.

**Integration.** Fixed step `h = 1/120` s. Each frame: add the frame time to an accumulator, take at most 8 steps. Order within a step: read the inputs, edge angle, ski direction, forces, velocity, then position with the new velocity (semi-implicit Euler). The same inputs must give the same run to the last digit (no `Math.random` and no frame time inside the step).

**Timing.** The clock starts when the wand opens and stops when the skier's feet cross the finish line. Both moments are placed inside the step by linear interpolation, so the time does not depend on where the steps fall. Shown times are cut (not rounded) to hundredths, as real timing does.

### 4.8 Real figures, and how the result is checked

Real figures for men, at the level of the Games:

| | Slalom | Giant slalom |
| --- | --- | --- |
| Skis today | at least 165 cm, radius about 12 to 13 m | at least 193 cm, radius at least 30 m |
| Skis in 1994 | about 200 to 205 cm, nearly straight | about 205 to 210 cm, nearly straight |
| Vertical drop | 180 to 220 m | 300 to 450 m at the Games (250 m is the lowest allowed elsewhere) |
| Turns | 30 to 38 % of the drop in metres (60 to 75 on 200 m) | 11 to 18 % of the drop (40 to 60 on 350 m) |
| From turning pole to turning pole | about 6 to 13 m; 9 to 11 m in open gates | at least 10 m; usually 22 to 28 m |
| Gate width | 4 to 6 m | 4 to 8 m |
| Speed | 35 to 50 km/h, average about 40 | 55 to 80 km/h, average about 60 |
| Time for one run | 45 to 60 s | 65 to 90 s |
| Peak load in a turn | 2 to 3.5 times body weight | 2 to 3.5 times body weight |

The venues: Hafjell 1994, giant slalom from 644 m down to 273 m (371 m), 17.8° on average, 26.1° at the steepest, won in 2:52.46 over two runs (about 86 s a run). Hafjell slalom from 493 m to 273 m (220 m), 27.5° at the steepest, won in about 2:02 over two runs. Oslo 1952: slalom at Rødkleiva, about 170 m of drop over 420 to 440 m, 50 or 52 gates (sources differ), won in 2:00.0 over two runs; giant slalom at Norefjell, one run only, 525 m of drop, won by Stein Eriksen in 2:25.0, timed in tenths.

The course rules above are as remembered and as a quick search confirmed them; rule editions differ a little (30 to 35 % or 32 to 38 % for slalom turns). The game only uses them to set courses, so that is close enough. Check them against the FIS rule book before quoting any of them to the player.

**The check** is `node scripts/vikersund-alpine/check.mjs`. It loads `alpine-physics.js` and `alpine-course.js`, prints a table and exits with an error if anything is outside its window.

Simple cases, each against a formula:

1. **Straight run.** On a constant 20° slope in a tuck the speed must settle within 1 % of `sqrt(2 · m · 9.81 · (sin α − μ_k cos α) / (ρ · CdA))`: about 160 km/h in a tuck, about 95 km/h standing.
2. **A carve.** `sl2020`, 12 m/s on a 10° slope, edge held at 45°: the path radius is within 10 % of `R_sc · cos φ` (8.8 m) and the slip angle stays under 3°.
3. **A skid.** `gs2020`, 20 m/s, edge held at 20° with full steering: the slip angle goes over 8° and the skier loses at least 1 m/s within a second.
4. **A knoll.** Over a crest with a 15 m radius at 20 m/s the skier leaves the snow, and lands.
5. **The step.** The same scripted run at 1/120 s and at 1/240 s differs by less than 0.3 % in time.
6. **Same in, same out.** Two runs with the same inputs give the same time to the microsecond.

Whole runs, by the scripted driver (section 6.4), on the game's four fixed Hafjell courses (two runs for each event):

| Course and kit | Time | Average speed | Top speed | Peak load | Gates missed |
| --- | --- | --- | --- | --- | --- |
| Slalom, 180 m drop, `sl1994` | 50 to 58 s | 34 to 42 km/h | under 60 | 2.0 to 3.2 g | 0 |
| Slalom, same course, `sl2020` | 44 to 52 s | 38 to 48 km/h | under 65 | 2.2 to 3.5 g | 0 |
| Giant slalom, 250 m drop, `gs1994` | 56 to 66 s | 48 to 58 km/h | under 80 | 2.0 to 3.0 g | 0 |
| Giant slalom, same course, `gs2020` | 52 to 60 s | 52 to 62 km/h | under 85 | 2.2 to 3.5 g | 0 |

The time windows are the real winning pace scaled to the game's shorter courses (for example 371 m in 86 s gives 250 m in about 58 s). A newer ski must always beat an older one on the same course.

### 4.9 What the prototype showed

The prototype is in the sessions' notes folder as `alpine-physics-prototype.js` (rough, not part of the repo, not needed to follow this plan). On a generated giant slalom course of 327 m drop and 40 gates, with a simple driver, over three seeds:

| Kit | Time | Average | Top | Peak load | Skidding | Gates missed |
| --- | --- | --- | --- | --- | --- | --- |
| `gs2020` | 73.6 to 74.4 s | 55 km/h | 66 to 68 km/h | 2.6 to 2.75 g | 7 s | 0 |
| `gs1994` | 80.6 to 85.1 s | 49 to 51 km/h | 62 km/h | 2.2 to 2.5 g | 8 to 10 s | 0 |
| `gs1952` | 94.0 to 96.0 s | 44 km/h | 53 to 55 km/h | 1.8 to 2.1 g | 26 s | 0 |

So giant slalom lands in the real range with the starting constants, and the three eras separate by themselves, the old skis skidding more and running slower.

**Slalom is not there yet.** The model gave real slalom speeds (31 to 43 km/h on average, 2.3 to 2.9 g), but my simple driver could not ski a slalom course cleanly: it ran late and missed gates by a few decimetres, or took a line so round that the run took 78 to 84 s where about 60 s is right. On the modern slalom ski it once locked into a carve and spun in a circle. Two things for the coding session to know: slalom needs a better driver than giant slalom (it must turn well above the gate), and the slalom constants (`Ω`, `edgeRate`, the reach of the cross-block that lets the feet pass close to the pole) need real tuning. Budget time for this in milestone C1; do not paper over it by widening the windows.

## 5. Controls and feel

### 5.1 Three inputs

| Input | Keys | Touch, phone upright | What it does |
| --- | --- | --- | --- |
| **Edge** (`steer`) | A / D or ← / → | Left thumb: put it down anywhere on the left 60 % of the screen and slide sideways. 60 px is full edge. Lifting the thumb flattens the skis. | Tilts the skis onto their edge, to the left or the right. A little edge gives a long turn, a lot gives a short one. |
| **Tuck** | S or ↓, held | Lower button on the right | Crouches. Much less air drag, but the edge angle is held under 30° and changes more slowly. Worth it on the flats and between open giant slalom gates. Almost useless in slalom, as in life. |
| **Pivot** | Space, held | Upper button on the right | Flattens the skis and swings them hard towards the steering side: a deliberate skid. It turns the skier much faster than a carve and scrubs speed. Let go to set the edge again. This is how a late line is saved, and how every slalom turn began on the skis of 1994. |

Keys are on or off, so the edge input from keys ramps: 0 to full in 0.25 s, back to flat in 0.15 s, straight through when the other key is pressed. A short tap is a light edge. Touch gives the thumb's position directly.

At the start: Space (or a tap on the upper button) pushes out through the wand and starts the clock. The next three presses within the first 15 m are pole pushes, each worth up to 0.9 m/s if they come about 0.45 s apart.

### 5.2 What the game does for the player (always)

- Balance: the body leans and angulates as the forces need. The player never falls for failing to "balance".
- Pressure: the outside ski is loaded by the turn itself. There is no pressure button. Timing is the skill: an edge set early, above the gate, has the load when it is needed.
- Cross-blocking: in slalom the outside arm clears the pole when it is within reach, so the feet can pass 0.3 m from it. The player only has to put his feet on the right side.
- The edge angle the skier can reach at his speed (4.5).

By the game's difficulty setting: **easy** draws the driver's line on the snow, gives 12 % more grip and forgives a straddle by up to 0.25 m. **Normal** and **hard** have none of that; the difference between them is the opponents (6.5).

### 5.3 How a mistake reads

| Mistake | What the player sees and hears |
| --- | --- |
| Skid | A plume of snow from the edges, bigger with slip and load; a scraping sound over the hiss of the carve; the edge bar in the HUD turns from blue to orange; the speed number falls. The track in the snow is a wide smear, not two thin lines. |
| Late line | The skier passes the gate still turning, far below it, and the next gate comes at him from the side. At the two intermediate times the split shows green or red against the best time so far. |
| Over the limit | A stumble: the skis flatten for a moment, the arms fly out. Twice in a row, or one big one, is a fall. |
| Hitting a slalom pole with the body | Ordinary if the arm cleared it. If the pole hits the chest or the head (the line was too tight), the skier is knocked back: 10 % of his speed gone. |
| Hitting a giant slalom gate | The panel is brushed by arm and shoulder at no cost. A pole taken square on the body costs 15 % of the speed and a stumble. |
| Straddled gate (slalom) | One ski each side of the turning pole. A whistle, the skier stands up and stops. "Straddled the gate: disqualified." |
| Missed gate | Both feet outside the gate. The same ending: "Missed a gate: disqualified." |
| Fall or the net | The skier slides on his side to a stop. "Did not finish." |

After any of the last three the run ends within two seconds and the event's board comes up. No second try.

### 5.4 Camera and HUD

- **Camera.** Behind and above the skier, low and close (see 5.5): 4.5 m back and 1.9 m up in slalom, 8 m and 3.2 m in giant slalom, looking at a point 12 m (slalom) or 25 m (giant slalom) down the course. It follows the course's direction more than the skier's (70 to 30), so it does not swing with every turn and the next two gates are always in the picture. Upright on a phone: 1.3 times further back, as the director does. In the start house: from the side, then it drops in behind as he pushes out. After the finish: a shot from the finish area with the scoreboard.
- **HUD.** The running time (large, hundredths), speed in km/h, gate number out of the total, the split at each intermediate, the edge bar (how much of the grip is in use, blue then orange), bib and flag. On a phone it sits at the top, the controls at the bottom, and nothing covers the middle of the slope.
- **Sound** (own WebAudio, following the game's volume and mute as `olympic-director.js` does): start beeps, the hiss of edges that rises with speed and load, the scrape of a skid, the clack of a slalom pole, wind, the crowd near the finish, a bell at the finish.

### 5.5 Speed and intensity

A requirement from the user: **the player must feel the intensity and the speed of a slalom run.** A slalom racer meets a gate every 0.8 seconds at 40 km/h with poles slapping his shins. Seen from far behind on plain white snow, that looks slow. The physics stays honest (no speed is faked); the feeling comes from how the run is shown and heard. All of this is the coding session's work in C3 and C5, and it counts as much as the HUD.

- **A low, close camera.** The distances in 5.4. Near the snow and near the skier, the gates pass close to the lens and the ground rushes. The camera must not be raised to "see better"; the next two gates are kept in view by where it looks, not by height.
- **The view opens with speed.** Field of view from 58° at rest to 80° at the event's top speed, eased. The camera also drops back up to 1 m as speed builds, and closes in again in the turns.
- **The camera leans and takes the load.** It rolls a few degrees into each turn (a quarter of the skier's lean, 8° at most) and sinks a little as the load builds, then pops up in the edge change. In slalom this gives the left, right, left beat to the whole picture.
- **Shake that means something.** A small, fast shake from the load and from skidding (chatter), a knock at every pole hit, a jolt on landing after a knoll. Nothing at rest. Off with the browser's reduced-motion setting.
- **Snow that shows motion.** Plain white hides speed. The piste gets grain, groomer lines, the shiny ruts of earlier racers round each gate, and the blue dye lines that real courses have across the hill and along its edges. Pole shadows fall across the track. This is the cheapest and biggest gain.
- **Things close to the course.** Nets, pads, gate judges, TV towers and spectators stand right at the edge of the piste, and trees not far behind them, so something is always streaking past in the corner of the eye. The falling snow streaks towards the camera at speed.
- **The gates themselves.** A slalom pole is punched down, slaps the snow and whips back up behind the skier, with a sharp clack, 55 times in 50 seconds. Now and then one swings through the camera. A giant slalom panel snaps and flutters as the shoulder brushes it.
- **Snow in the air.** Spray from the edges in every turn, thrown wide in a skid, and a burst over the lens when the skier passes close.
- **Sound carries half of it.** Wind that rises with speed. The hiss of the edges rising in pitch and loudness with the load, cut by the scrape of a skid. The clack of each pole, in rhythm. The skier's breath, harder towards the end. Cow bells and a crowd that swells as the finish comes into view. No music during the run.
- **The clock.** Hundredths spinning in large digits, the splits flashing green or red, the gate count running up.
- **The body.** The poses of 7.2 at full stretch: the deep lean, the punch at the pole, the quick fold of the legs in the edge change. A stiff figure makes any speed look slow.
- **The phone in the hand.** A short buzz at each pole hit and a longer one in a stumble (`navigator.vibrate`, where the phone has it, and only if sound is not muted).
- **The finish.** A lunge at the line, slow motion for half a second as the time stops, then the crowd.

**How it is judged.** With the HUD hidden, someone watching a slalom run should be able to tell a fast section from a slow one, and a carve from a skid, from the picture and the sound alone. If slalom at 40 km/h feels slower than the jumping game's in-run, this is not done. An over-the-shoulder or helmet camera on a key (C) is worth trying in C5 if the chase camera cannot get there.

## 6. Course and rules

### 6.1 The slope

`alpine-course.js` holds each venue as a list of pieces, `[length along the map in metres, angle in degrees]`, joined smoothly over 30 m, plus a gentle side slope (up to 4°, changing slowly) and small rolls. From these it gives `h(x, z)` anywhere. The piste is 40 m wide in slalom and 50 m in giant slalom, with nets along both sides.

| Venue | Event | The real hill | The game's hill (start values) |
| --- | --- | --- | --- |
| Hafjell 1994 | Slalom | 220 m drop, steepest 27.5° | 180 m drop: `[50, 15] [130, 23] [100, 19] [120, 26] [70, 16]` |
| Hafjell 1994 | Giant slalom | 371 m drop, 17.8° on average, steepest 26.1° | 250 m drop: `[100, 14] [200, 21] [160, 15] [200, 25] [120, 12]` |
| Rødkleiva 1952 | Slalom | about 170 m drop over 420 to 440 m (about 22°) | 170 m drop, the real length |
| Norefjell 1952 | Giant slalom | 525 m drop, about 2.3 km | 250 m drop |

The game's hills are shorter than the real ones so a run takes about a minute (giant slalom at Hafjell took 86 s). Adjust the piece lengths until the drop is right. This is an honest shortening: the steepness and the gate spacing are real, there are just fewer gates.

### 6.2 The gates

- **Slalom, 1994.** Every gate is two thin hinged poles, the turning pole and an outside pole 4 to 6 m from it, all red or all blue, alternating gate by gate. (Slalom with a single pole a gate came later.) The poles fold flat when hit and spring back.
- **Giant slalom, 1994.** Every gate is two panels, each a cloth 0.75 m wide and 0.5 m high between two poles: a turning panel and an outside panel 4 to 8 m away. Red and blue alternate.
- **1952.** Pairs of stiff wooden poles with a small flag at the top, in red, blue and yellow. They do not fold. The skier goes round them.
- **Passing a gate.** Both feet must cross the line between the turning pole and the outside pole. The simulation tracks two foot points, half a stance apart either side of the skier (the stance widens with lean, 0.25 to 0.6 m). Both across: passed. Both outside: missed. One each side of the turning pole: straddled.

### 6.3 Setting a course

A course is set by a seeded generator, with a fixed seed for each venue, event and run. The first and second run of an event are different courses, as in a real race; each is the same every time the game is played, so it can be learned and the checks of 4.8 run on known courses.

The setter walks down the hill placing turning poles left and right in turn:

| | Slalom | Giant slalom |
| --- | --- | --- |
| Gates | about 30 % of the drop: 52 to 56 on 180 m | about 13 % of the drop: 30 to 34 on 250 m |
| Along the slope, pole to pole | 8.5 to 11.5 m in open gates | 22 to 27 m |
| Sideways, pole to pole | 2.6 to 4.2 m, 15 % more where it is steep | 6 to 9 m, 15 % more where it is steep |
| Figures | two hairpins (two gates straight below each other, 5 to 6 m apart), one flush (three), one delay gate (14 to 17 m, across the hill) | one or two delay gates |
| The line of the course | wanders up to 5 m from the middle | wanders up to 12 m |
| First gate, last gate | 14 m from the start, 20 m above the finish | 25 m and 35 m |

No two turning poles closer than 6 m (slalom) or 10 m (giant slalom). After setting, the scripted driver must get down it cleanly inside the time window; if a seed gives a course that fails, pick another seed. The seeds are constants in the file.

### 6.4 The scripted driver

A small controller that skis the course with the same three inputs as the player. It is needed three times: for the checks (4.8), for the opponents' times (6.5) and for the line drawn on easy.

- Its line: through a point beside each turning pole (0.4 m outside it in slalom, 1.2 m in giant slalom, more on old skis) and a little above it (1.5 m and 4 m), joined by two arcs between each pair of gates so the curvature is even.
- Its steering: the curvature of that line a quarter of a second ahead, plus corrections for its sideways and heading error. It then finds the `steer` that gives that turn rate by inverting 4.4 (the rate grows steadily with `steer`, so a halving search does it).
- It tucks when the line is nearly straight (giant slalom only) and uses pivot only when it is more than a metre off its line.
- Its time on a course, run once when the course is first used and cached, is the **reference time** `T_ref`.

### 6.5 The event

- **The field.** 50 starters from the 20 nations: three from each of the ten strongest alpine nations, two from the rest, as in the jumping events. The player takes the place of his nation's last starter. Names are invented, none a real skier.
- **Alpine strengths** (0 to 1, a start to tune): AUT 0.92, SUI 0.90, ITA 0.90, NOR 0.90, FRA 0.86, GER 0.84, USA 0.84, SLO 0.82, SWE 0.82, CAN 0.76, JPN 0.72, FIN 0.70, CZE 0.62, SVK 0.62, POL 0.60, BUL 0.58, UKR 0.52, EST 0.50, KAZ 0.50, CHN 0.45.
- **First run.** The fifteen best by strength start first in a drawn order, then the rest. The player's bib is drawn between 8 and 22. Everyone before him has skied when he starts; the board shows their times and the time to beat.
- **Second run.** A new course. The best 30 of the first run start in reverse order: 30th first, the leader last. The others follow in the order of their first-run times. The board before the player's run shows the combined times so far and what he needs.
- **An opponent's time** for one run: `T_ref · k · (1 + 0.09 · (1 − skill) + 0.006 · gauss)`, plus a mistake of 1 to 3 s with 6 % chance. `k` sets how the player's best skiing compares with the driver's: start at 1.03, and tune in milestone C4 so that a clean, well-skied run on normal lands in the top ten and a medal takes two of them. Difficulty moves `k`: easy +0.04, hard −0.02.
- **Opponents go out too.** Each run, each opponent fails to finish with probability 14 % in slalom and 8 % in giant slalom, less for the best (multiply by `1.4 − skill`). They are listed last, as "Did not finish". This is true to the sport and it means a careful run is worth something.
- **The player goes out.** A missed or straddled gate, or a fall, ends his event. The final board shows him unplaced.
- **Result.** Combined time of both runs, in hundredths. Equal times share the place, and a shared medal is a medal for both.
- **1952.** Times in tenths. The giant slalom is one run. (The reverse-30 order is the modern rule and is used for both Games; what was used in 1952 and whether 1994 turned the best 15 or the best 30 was not checked.)

### 6.6 Words

English and Norwegian for the alpine texts. The Norwegian should be what a Norwegian would say at the hill.

| English | Norwegian |
| --- | --- |
| Slalom / Giant slalom | Slalåm / Storslalåm |
| First run / Second run | 1. omgang / 2. omgang |
| To the start | Til start |
| Racer | Løper |
| Bib | Startnummer |
| You start as number 12 of 50 | Du starter som nummer 12 av 50 |
| Time to beat: 54.21 | Tid å slå: 54,21 |
| Split | Mellomtid |
| Combined | Sammenlagt |
| Gate 14 of 54 | Port 14 av 54 |
| Did not finish | Kjørte ut |
| Disqualified | Disket |
| Missed a gate: disqualified | Portfeil: disket |
| Straddled the gate: disqualified | Hektet porten: disket |
| Fell: did not finish | Fall: kjørte ut |
| Edge / Tuck / Pivot | Kant / Hockey / Skrens |
| Keep skiing / Leave the event | Fortsett / Avbryt øvelsen |

Norwegian times use a comma (54,21). Minutes as 1.02,45.

### 6.7 The era, and what it means

**Lillehammer 1994.** Long, nearly straight skis (the carving ski arrived a few years later). A turn is steered and partly skidded; in slalom every turn starts with a quick pivot and ends on the edge. One-piece racing suits. Hard-shell helmets in giant slalom; in slalom many still wore a hat, but the game gives everyone a helmet (one head model). Slalom racers wear shin guards and pole guards on the grips and knock the poles down with them. Plastic boots with four buckles. Timing in hundredths. Safety nets, a start house with a wand, a finish with photo cells and a scoreboard.

**Oslo 1952** (second step). Wooden skis over two metres with steel edges, cable bindings, leather lace boots. A knitted sweater with a cloth bib, wide trousers, a cap or bare head, round goggles. Bamboo poles with big baskets. Stiff gates with flags. Soft, hand-packed snow that ruts. Turns are swung and skidded, with the whole body turning. A timber start hut, ropes instead of nets, hand timing in tenths. The giant slalom was new at these Games, run once, and won by a Norwegian.

## 7. Models

### 7.1 The rules of the files

The format is the existing `.vgm`, version 1, unchanged (`scripts/vikersund-models/vgpm.py` writes it, `vgp.modelFile.load(url)` reads it and returns `{ parts, meta }`). Files go in `public/games/monsterhoppet/assets/models/`.

- **Units and axes.** Metres. +x forward (for the skier: where he faces; for course items: down the hill), +y up, +z to the right.
- **A part's origin is its pivot**: where the code holds it and turns it. Given for each part below.
- **Colour is in the corners.** No picture files. A face's material zone says how the code colours it:
  - zone 0 (`paint`): the first team colour, or the gate's colour. The corner colour is a shade multiplied onto it: white for the pure colour, grey to darken seams and folds.
  - zone 1 (`solid`): the corner's own colour, used as it is.
  - zone 2 (`second`): the second team colour, shaded the same way.
- **Texture coordinates only on parts the code paints a picture onto** (marked "uv" below): 0 to 1 across the area to paint.
- **Lit by the game** (Lambert): export normals. Shade smooth where the shape is round.
- **Limbs and boots once, for the right side.** The code mirrors them for the left.
- **A part has at most 65,535 corners** (16-bit indexes). None here comes near.
- **Two parts that meet in a joint each end in a ball round it**, so the joint closes in every pose (the rule the jumper follows).
- Building twice must give the same bytes.

### 7.2 The skier: `alpine-skier.vgm`

About 9,000 triangles in all. `scripts/vikersund-models/body.py` already builds a jumper's body from cross-sections; reuse its builders where they fit, with an alpine racer's shape (stronger thighs, a tight suit with no loose cloth, a rounder helmet).

| Part | What | Size | Triangles | Origin and direction | Colour |
| --- | --- | --- | --- | --- | --- |
| `hips` | pelvis and seat in the suit | 0.34 wide, 0.24 high | 600 | midway between the hip joints; +y up the spine | paint, side panels second |
| `chest` | torso from waist to neck, shoulders | 0.42 wide, 0.46 high | 1,000 | the waist joint (bottom centre); +y up the spine | paint, a second-colour band; no bib (that is its own part) |
| `bib` | a start bib over chest and back, 4 mm off the suit | fits `chest` | 160 | same origin as `chest` | uv: front in the left half of the picture, back in the right half; the code paints number and rings |
| `head` | helmet, goggles' frame and strap, chin and mouth | 0.25 across | 1,300 | the neck joint; +y up | helmet paint, frame and strap solid, face solid skin |
| `lens` | the goggle lens | fits `head` | 80 | same origin as `head` | solid, dark amber |
| `upperArm` | right upper arm | 0.30 long | 400 | the shoulder joint; runs down −y | paint |
| `foreArm` | right forearm with a glove gripping a pole | 0.27 to the wrist, plus the fist | 700 | the elbow joint; runs down −y; the fist's grip axis is along x | sleeve paint, glove solid |
| `thigh` | right thigh | 0.44 long | 500 | the hip joint; runs down −y | paint, side stripe second |
| `shin` | right shin, into the boot's cuff | 0.42 long | 450 | the knee joint; runs down −y | paint |
| `shinGuard` | slalom shin guard, strapped on the front of the shin | 0.30 high | 120 | same as `shin` | solid white |
| `boot` | right alpine boot: shell, cuff, four buckles, power strap, sole | 0.31 long, 0.30 high | 800 | the middle of the sole, on its underside; +x to the toe | shell second, buckles and sole solid |

**`meta.rig`** tells the code where the joints are, so proportions belong to the model and not to the code. In metres, for the right side (the left is mirrored in z):

```js
meta.rig = {
  hip:      [0, 0, 0.09],      // the hip joint, from the hips' origin
  waist:    [0, 0.14, 0],      // the chest's origin, from the hips' origin
  neck:     [0, 0.46, 0],      // the head's origin, from the chest's origin
  shoulder: [0, 0.40, 0.19],   // from the chest's origin
  upperArm: 0.30, foreArm: 0.27, thigh: 0.44, shin: 0.42,   // lengths, joint to joint
  ankle:    0.11,              // height of the ankle joint above the boot's sole
  grip:     [0.02, -0.31, 0],  // the centre of the fist, from the elbow
};
```

Change the numbers to suit the model; the code reads them. The same numbers are the stand-in skier's.

**What moves.** The code builds this rig: pelvis (the root: position, lean, turn), chest on the pelvis (bends forward, twists, tips sideways), head on the chest, each arm as shoulder, elbow and a fixed wrist (the pole is rigid in the fist), each leg as hip, knee and ankle solved from where the pelvis is and where the boot is (two-bone IK), each boot and ski tilted to the edge angle and pointed along `ψ`. The model must close at: knee bent to 130°, hip bent to 120° and spread 35° either way, elbow bent to 140°, the shoulder anywhere in front of and beside the body, the chest tipped 30° sideways and twisted 40° on the hips.

**Key poses** (the code holds them as numbers and blends between them from the simulation's state; the modelling session renders check pictures in the three marked ✔ to see that the joints close):

| Pose | Looks like |
| --- | --- |
| In the gate | poles planted over the wand, knees bent, leaning forward |
| Push | one long pole push, the body thrown forward |
| Run ✔ | neutral racing stance: ankles, knees and hips bent, hands forward at hip height, poles pointing back |
| Turn, light, middle and deep ✔ (deep) | the body leaning 25°, 45° and 65° into the turn; the outside leg long, the inside leg folded up; hips dropped inside, shoulders level (angulation); outside hand low |
| Edge change | both knees deep under the body as the skis cross under |
| Tuck ✔ | chest on the thighs, back flat, fists in front of the face, poles under the arms |
| Cross-block | the outside forearm punched forward and across, the fist meeting the pole |
| Pivot | skis swung across, body upright and facing down the hill, arms wide |
| Stumble | arms flung out, one ski light |
| Fall | on the inside hip, sliding, arms up |
| Finish | a lunge with one hand forward, then standing up and braking sideways |
| Out | upright, coasting, a hand raised |

### 7.3 Skis and poles: `alpine-gear.vgm`

| Part | What | Size | Triangles | Origin and direction | Colour |
| --- | --- | --- | --- | --- | --- |
| `skiSL` | 1994 slalom ski with plate and binding | 2.03 long, 0.088 at the shovel, 0.062 at the waist, 0.076 at the tail | 600 | under the middle of the boot, on the base; +x to the tip; the tip turns up 0.06 | top sheet paint with a second-colour stripe, base, edges and binding solid |
| `skiGS` | 1994 giant slalom ski | 2.07 long, a little wider and flatter in the tip | 600 | the same | the same |
| `pole` | a racing pole: grip, shaft, basket, tip | 1.25 long | 120 | the middle of the grip; the shaft runs down −y | grip solid, shaft paint, basket solid |
| `poleGuard` | the slalom hand guard over the fist | 0.14 | 60 | same as `pole` | solid |

The giant slalom pole in a tuck is bent round the body in reality; one straight pole is enough.

### 7.4 Gates: `alpine-gates.vgm`

| Part | What | Size | Triangles | Origin and direction | Colour |
| --- | --- | --- | --- | --- | --- |
| `slBase` | the hinge and collar of a slalom pole at the snow | 0.06 high, 0.05 across | 24 | on the snow, at the pole's foot | solid dark |
| `slShaft` | the pole above the hinge, in three lengths so it can be seen to whip | 1.80 high, 0.03 across, 8 sides | 56 | **the hinge**: the bottom of the shaft; +y up | paint (the code makes it red or blue) |
| `gsPole` | a giant slalom pole, hinged the same way | 1.80 high, 0.03 across | 40 | the hinge | paint |
| `gsPanel` | the cloth between two giant slalom poles 0.75 m apart | 0.75 wide, 0.50 high, 6 × 4 quads so it can flutter | 48 | the middle of its top edge; it hangs down −y, its face to +x (up the hill is −x) | paint; uv over the whole cloth |

A giant slalom gate is two `gsPole` and one `gsPanel`, placed by the code, twice (turning and outside).

### 7.5 The venue: `alpine-venue.vgm`

| Part | What | Size | Triangles | Origin and direction | Colour |
| --- | --- | --- | --- | --- | --- |
| `startHouse` | a small hut open towards the hill, a roof, a short ramp, a rail each side | 3.2 wide, 3.5 deep, 2.6 high | 1,200 | on the snow under the wand; +x down the hill | solid, timber and white; a board over the opening with uv for the event's name |
| `startWand` | the start wand: a thin bar across the opening at shin height, on its hinge post | 0.75 long | 40 | the hinge; the bar runs to +z | solid |
| `startClock` | the box with the start lights beside the wand | 0.3 | 60 | its foot | solid |
| `finishPost` | one post of the finish, with the photo cell on it | 2.5 high | 80 | its foot on the snow | solid |
| `finishBanner` | the banner over the finish between two posts | 12 wide, 1.2 high | 16 | the middle of its lower edge; faces up the hill (−x) | uv: the code paints "FINISH" or "MÅL" and the rings |
| `scoreboard` | a board on two legs in the finish area | 4 wide, 3 high, on 2 m legs | 200 | between its feet; faces up the hill | frame solid; uv on the face: the code paints the time and the place |
| `netPost` | a net post | 1.6 high | 16 | its foot | solid red |
| `netPanel` | 2 m of safety net between two posts | 2.0 long, 1.3 high | 4 | the foot of its first post; runs to +x | uv, repeating: the code paints the mesh with holes (alpha) |
| `padFence` | a padded fence section for the finish area | 2.0 long, 1.1 high, 0.3 thick | 24 | the middle of its foot | paint |
| `tvTower` | a scaffold tower with a camera and a hooded operator | 2 × 2 × 4.5 | 500 | the middle of its foot | solid |
| `spectator` | a person in winter clothes, standing, arms down | 1.75 high | 120 | between the feet; faces +x | jacket paint, trousers second, face, hat and boots solid |
| `spectatorCheer` | the same with both arms up | 1.95 high | 130 | the same | the same |
| `official` | a gate judge: a person with a bib and a clipboard | 1.75 high | 150 | the same | solid |
| `spruce` | a snowy spruce | 9 high, 3.5 across | 90 | the foot of the trunk | solid: dark green with white on the upper sides |
| `spruceSmall` | a younger one | 4.5 high | 60 | the same | the same |
| `flagPole` | a pole for a nation's flag | 6 high | 24 | its foot | solid |

The crowd, the trees, the nets and the fences are drawn as instances: one shape, many places. So their counts are cheap, but each shape must be small.

**The budget for a whole slope**, for phones: 150,000 triangles and 120 draw calls. Roughly: terrain 30,000; trees 800 × 75; people 300 × 125; nets and fences 10,000; slalom gates 110 poles × 80, or giant slalom 64 half-gates × 130; the skier and his kit 11,000; start and finish 4,000.

### 7.6 Oslo 1952 (second step): `alpine-1952.vgm`

Decided: it is built, as the second step. Same rules.

| Part | What |
| --- | --- |
| `head52`, `lens52` | a bare head with a knitted cap or headband and round goggles |
| `chest52` | a knitted sweater, thicker and looser than the suit; the bib is a cloth square (its own part `bib52`, uv) |
| `thigh52`, `shin52` | wide gabardine trousers gathered at the boot |
| `boot52` | a low leather lace boot |
| `ski52` | a wooden ski, 2.15 m, a pointed upturned tip with a small knob, a cable binding with a toe iron |
| `pole52` | a bamboo pole, 1.35 m, with a wide leather-laced basket |
| `flagPole52` | a stiff wooden gate pole, 1.9 m, with a small square flag at the top (the flag in paint: red, blue or yellow) |
| `startHut52` | a timber hut with a plank ramp |
| `rope52` | a rope on short posts, 2 m, for the course's sides |
| `spectator52` | a spectator in a long coat and a hat |

## 8. Stand-ins, and the interface between the sessions

The coding session never waits for a model. For every part named in section 7 the code can build a plain stand-in of the same size, with the same origin and direction: boxes and eight-sided tubes, coloured by zone the same way (`standIn(name)` in `alpine-skier.js` and `alpine-world.js`). The stand-in skier's joint places are the `meta.rig` numbers printed in 7.2.

When a `.vgm` file is there, each part in it replaces the stand-in of the same name; a part that is missing keeps its stand-in. A missing file is normal, not an error (the dev server answers a missing file with a page of HTML and status 200, so `vgp.modelFile.load` checks the file's first bytes and rejects; catch that quietly). `?models=0` forces the stand-ins. `__vgp.alpine.reloadModels()` reads the files again without loading the page again.

So the whole interface is: **the file names, the part names, the origins and directions, the zones, the uv areas and `meta.rig`**, all in section 7. If either session needs to change one of them, it changes this file first, in the same commit.

## 9. Who does what, in what order

### 9.1 Files

Both sessions work in the same checkout. They never edit the same file.

| Coding session | Modelling session |
| --- | --- |
| `mods/alpine-physics.js`, `alpine-course.js`, `alpine-skier.js`, `alpine-world.js`, `alpine.js`, `alpine-event.js` (new) | `scripts/vikersund-models/alpine_body.py`, `alpine_gear.py`, `alpine_gates.py`, `alpine_venue.py`, `alpine_1952.py` (new) |
| `mods/olympics.js`, `mods/mods.css` (a new section "alpine" at the end), `mods/vgp.js` (the header's file list only) | `scripts/vikersund-models/build.py` (new `--only alpine-skier`, `alpine-gear`, `alpine-gates`, `alpine-venue`, `alpine-1952`; the default builds everything) |
| `index.html` (six script tags), `game.json` (new achievements) | `scripts/vikersund-models/vgpm.py`, only if a helper is missing; the file format stays version 1 |
| `scripts/vikersund-alpine/check.mjs` (new) | `public/games/monsterhoppet/assets/models/alpine-*.vgm` (new) |
| `README.md`: the mods table and the hooks paragraph under "Vikersund GP's mods" | `README.md`: a new part "The alpine models" at the end of "Vikersund GP's models", written as its last step |
| `docs/SLALOM.md`: sections 3 to 6 and 9, when a decision changes | `docs/SLALOM.md`: section 7, when a part changes |

`body.py`, `skis.py` and `room.py` are imported from, not edited. `olympic-flags.js`, `olympic-venue.js`, `olympic-arena.js`, `olympic-hills.js`, `olympic-director.js`, `jumper-models.js` and the bundle are not touched by either.

Blender runs headless, as now: `& "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" --background --factory-startup --python scripts/vikersund-models/build.py -- --only alpine-gates --render shots`.

### 9.2 Coding milestones

| | What | Done when |
| --- | --- | --- |
| **C1** | `alpine-physics.js`, `alpine-course.js` and the check script. The two Hafjell venues, four fixed courses, the scripted driver. No graphics. | `node scripts/vikersund-alpine/check.mjs` passes every case and window of 4.8 for giant slalom and for slalom. This is the milestone that makes the physics real; it gets the time it needs. |
| **C2** | The slope on screen: take over and hand back, the terrain, stand-in skier and gates, the camera, the three inputs on keys, the clock, gate rules. `?alpine=gs` and `?alpine=sl`. | A run can be skied from the start house to the finish on desktop with a time shown; a missed gate, a straddle and a fall each end the run with the right text; after leaving, an ordinary jump from the main menu plays as before; no console errors. |
| **C3** | Touch controls and the upright-phone layout, the HUD, sound, pause, snow spray and tracks, the skier's poses driven by the simulation. | The same run is playable at 390 × 844 with touch; the HUD covers neither the skier nor the next gate; Esc and a hidden tab pause the clock; the camera, the snow and the sound of 5.5 are in, and a slalom run passes the test at the end of 5.5. |
| **C4** | The event: `alpine-event.js` and the changes to `olympics.js`. Field, start order, opponents' times, two runs, the boards, the result, medals, the run of the Games, achievements. | Both events can be played from the OL button to the final board, alone and as part of the Games, in English and Norwegian; going out in the first run ends on a board that says so; a medal runs the ceremony; a run of the Games saved before the update still works. |
| **C5** | Feel and tuning with the real models in: opponents' level (`k`), difficulty, the line on easy, the opening shots, the finish shot. README, the header of `vgp.js`. | The finish line of the whole plan, below. |
| **C6** | Oslo 1952: two venues, the 1952 presets, stiff gates, one-run giant slalom, tenths. | The same finish line for the two Oslo events. |

### 9.3 Modelling milestones

| | What | Done when |
| --- | --- | --- |
| **B1** | `alpine-gates.vgm` and `alpine-gear.vgm`. Small, and the first thing a player looks at. | The files are written, check pictures of each part are rendered and looked at, triangle counts are inside the budget, a second build gives the same bytes. |
| **B2** | `alpine-skier.vgm` with `meta.rig`. | As above, plus check pictures of the whole skier in the run, deep turn and tuck poses with every joint closed. |
| **B3** | `alpine-venue.vgm`. | As above. |
| **B4** | `alpine-1952.vgm`. | As above. |

B1 to B3 can run alongside C1 to C3; neither waits for the other. The first time real models are seen in the game is whenever a file lands after C2: the modelling session checks its parts there (`?alpine=gs`, then `__vgp.alpine.reloadModels()`) and fixes what looks wrong in the game's light, without touching the mods.

### 9.4 The finish line

Slalom and giant slalom at Lillehammer 1994 can each be played from the OL button in the main menu, through the nation picker, both runs and the boards, to the final result board, on a desktop window with keys and on an upright phone size (390 × 844) with touch, with the modelled parts in place and with `?models=0`, in English and Norwegian, with no errors or warnings in the console. The check script passes. An ordinary jump and the four jumping events still play as before.

## 10. Later, not now

- The skier on the podium at the medal ceremony (today it is the jumper).
- A replay of the run from TV cameras beside the course.
- Ruts: the course wearing down with each starter, visible and felt.
- Watching an opponent's run.
- Women's events, super-G and downhill, a combined event.
- A place for the alpine kit in the locker.

## 11. Decided by the user

The user said yes to all five recommendations on 2026-12-05. They are decisions now, not questions.

1. **Which Games?** The plan builds Lillehammer 1994 (Hafjell) first and Oslo 1952 (slalom at Rødkleiva, giant slalom at Norefjell) as a second step with its own models and its own skiing. **Decided: both, in that order.** 1952 is where the giant slalom was new and a Norwegian won it, and the old kit is a different game on the same code.
2. **Skis of the era, or modern carving skis?** In 1994 the skis were long and nearly straight; turns were steered and partly skidded. Carving skis as people know them came a few years later. **Decided: the skis of the era.** It is what "realistic" means at those Games, the rest of the Olympic mode is true to its year, and the model handles both. The cost: slalom at Lillehammer will not feel like modern TV slalom.
3. **Part of "the Games", or beside them?** **Decided: part of the run**, after the jumping events of each Games. The run grows from four events to six (eight with Oslo), and the prize for every gold in one run then needs the alpine golds too. The "three golds at Lillehammer" speech stays a ski-jumping prize.
4. **A missed gate.** **Decided: the real rule.** Miss or straddle a gate and the event is over, with no second try, as in the jumping events. The opponents go out at real rates too. The softer choice would be a time penalty of a few seconds.
5. **Length of a run.** **Decided: shortened hills**, about 50 s for slalom and 60 s for giant slalom, with real steepness and real gate spacing. The real giant slalom at Hafjell took 86 s a run; two of those is long for this game.

## History

| Date | Change |
| --- | --- |
| 2026-12-05 | First plan. Nothing built. |
| 2026-12-05 | The user accepted all five recommendations (section 11): both Games, skis of the era, part of the run, the real gate rule, shortened hills. |
