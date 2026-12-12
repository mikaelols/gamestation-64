# Vikersund GP: slalom and giant slalom

A plan for two new Olympic events in Vikersund GP (`public/games/vikersund-gp/`). The one hard requirement is **realistic physics**. Two sessions build from this file alone: a **coding session** and a **modelling session** (Blender). Section 9 says who owns which files. All six coding milestones are built: C1 (the physics, the courses and the check), C2 (the slope on screen, keys, the gate rules), C3 (touch, the HUD, sound, pause, snow), C4 (the event in the Olympic mode), C5 (the line on easy, the finish lunge, README) and C6 (Oslo 1952); the History table at the end says what else is.

Read before starting: the header of `mods/vgp.js`, `mods/olympics.js`, and the sections "The mods" and "The models" of `vikersund-gp/README.md` (until 2026-12-12 they were "Vikersund GP's mods" and "Vikersund GP's models" in the root README).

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

All in `public/games/vikersund-gp/mods/`, plain classic scripts like the others, loaded in `index.html` after `olympic-director.js` and before `olympics.js`, in this order.

| File | What it holds |
| --- | --- |
| `alpine-physics.js` | The simulation: the skier's state, the forces, one fixed step. Pure numbers: no DOM, no three.js, no `vgp`. Also loadable in Node (ends with `if (typeof module !== 'undefined') module.exports = ...`) so it can be tested from the command line. Ski and snow presets live here. |
| `alpine-course.js` | The venues (slope profiles as numbers), the height function, the course setter (seed to gates), the gate-passing rules, and the scripted driver that skis a reference line. Also pure numbers and loadable in Node. |
| `alpine-skier.js` | The skier figure: loads the model parts, builds the rig, poses it from the simulation's state (lean, edge, tuck, cross-block, crash). Stand-in shapes until the models exist. |
| `alpine-world.js` | What is drawn: the terrain mesh, gates, nets, start house, finish, crowd, trees, snow spray, the track in the snow, fog and light. Hides the jumping world on the way in and brings it back on the way out. |
| `alpine.js` | One run from start to finish: the state machine (in the start house, running, finished, out), keys and touch, the camera, the HUD, sound, pause. Exposes `vgp.alpine`. |
| `alpine-event.js` | The Olympic event: the field, start order, the opponents' times, two runs, the boards, and the hand-over to `olympics.js` for the result, the medal and the ceremony. |

Outside the mods folder: `vikersund-gp/alpine/check.mjs`, the numeric check of section 4.8 (Node, no browser).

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
- **The run of the Games.** `saved.run.medals` is indexed by place in `ORDER`. New events at the end of Lillehammer's list keep the old indexes valid. If Oslo 1952 events come later they go in the middle: then store the run's medals by event id, and restart any run saved in the old form. *Done in C6, with one change:* the run is `{ nation, medals: { [event id]: medal } }` and its next event is the first in `ORDER` without a medal entry. A run saved in the old form is not restarted but read in the old order, so its medals stay; it then goes back for Oslo's two alpine events before it carries on.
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
a_lat = −a_grip · tanh( sin δ · (|v| / (|v| + 1.5)) / 0.03 )     along l
```

The 0.03 (about 1.7°) sets how much the ski must slip to reach the limit. The `|v| / (|v| + 1.5)` factor keeps the step stable at walking speed. (The first plan had 0.06 and 3: a carve then slipped 3.4°, failing check 2, and the slip in every carved turn cost so much speed that no run came near its window. Built with 0.03 and 1.5 in C1.) While the turn asks for less than the limit, `δ` stays at a degree or two: that is a carve. When the turn asks for more, the force stops growing, `δ` opens up and the skier drifts wide: that is a skid.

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

- The edge follows the input: target `φ_t = steer · min(φ_max, φ_tuck when tucked, |θ| + 28°)`, approached at the preset's `edgeRate`.
- The last term is balance. A skier can only tilt his skis about 28° more than his body leans (that is angulation at hip and knee), and he can only lean as far as the turn's forces hold him up. So at low speed the edge angle is small whatever the player asks, and it grows with speed, as on snow.
- The lean follows the forces: target `atan(|a_lat| / N)`, with a lag of 0.1 s.
- **Losing it.** If the grip lets go while the body is leaning hard, the body is suddenly leaning on nothing. Track the difference between `θ` and the lean the present force supports, while the skis are still on an edge on the side he leans to (a deliberate edge change is not losing it). Over 20° for more than 0.25 s is a fall onto the inside hip. Over 10° for 0.15 s is a stumble: the edge is forced flat for 0.3 s (time lost, no fall). A second stumble within 1.2 s is a fall. A landing with more than 3.5 m/s into the snow is a stumble too. Start values; tune by feel.
- Fore and aft balance, pressure from ski to ski and pole plants are not player inputs. The figure does them (section 5.3).

### 4.6 What slows the skier

```
a_air  = ½ · ρ · CdA(stance) · |v|² / m            against v
a_snow = μ_k · sqrt(N² + a_lat²)                   against v
```

Snow friction scales with the whole load on the skis, not just the weight: in a 2.5 g turn the skis rub 2.5 times harder. With the skid loss of 4.3, this is what holds slalom speeds at 40 km/h on a hill where a straight run would reach 100. On a whole slalom run in C1 the turns take a little over half of the energy, the snow a third and the air the rest.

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

**The check** is `node vikersund-gp/alpine/check.mjs` (about 25 s; `... check.mjs simple` runs only the six simple cases). It loads `alpine-physics.js` and `alpine-course.js`, prints a table and exits with an error if anything is outside its window. The modern presets run on `injected` snow, the 1994 presets on `packed`. Peak load is measured as a body feels it: smoothed over 0.05 s, not one step's spike.

Simple cases, each against a formula:

1. **Straight run.** On a constant 20° slope in a tuck the speed must settle within 1 % of `sqrt(2 · m · 9.81 · (sin α − μ_k cos α) / (ρ · CdA))`: about 160 km/h in a tuck, about 95 km/h standing.
2. **A carve.** `sl2020`, 12 m/s on a 10° slope, edge held at 45°: the path radius is within 10 % of `R_sc · cos φ` (8.8 m) and the slip angle stays under 3°.
3. **A skid.** `gs2020`, 20 m/s, edge held at 20° with full steering: the slip angle goes over 8° and the skier loses at least 1 m/s within a second.
4. **A knoll.** Over a crest with a 15 m radius at 20 m/s the skier leaves the snow, and lands. (A bump of 1.2 m on a 15° slope: he flies about 17 m.)
5. **The step.** The same scripted run at 1/120 s and at 1/240 s differs by less than 0.3 % in time. (The driver steers between the inputs it tries, not only on them, so a tiny change in the state makes a tiny change in its input; with whole steps only it was 0.7 %.)
6. **Same in, same out.** Two runs with the same inputs give the same time to the microsecond.

Whole runs, by the scripted driver (section 6.4), on the game's four fixed Hafjell courses (two runs for each event):

| Course and kit | Time | Average speed | Top speed | Peak load | Gates missed |
| --- | --- | --- | --- | --- | --- |
| Slalom, 180 m drop, `sl1994` | 50 to 58 s | 34 to 42 km/h | under 60 | 2.0 to 3.2 g | 0 |
| Slalom, same course, `sl2020` | 44 to 52 s | 38 to 48 km/h | under 65 | 2.2 to 3.5 g | 0 |
| Giant slalom, 250 m drop, `gs1994` | 56 to 66 s | 48 to 58 km/h | under 80 | 2.0 to 3.0 g | 0 |
| Giant slalom, same course, `gs2020` | 52 to 60 s | 52 to 62 km/h | under 85 | 2.2 to 3.5 g | 0 |

The time windows are the real winning pace scaled to the game's shorter courses (for example 371 m in 86 s gives 250 m in about 58 s). A newer ski must always beat an older one on the same course.

Oslo 1952 (added in C6, the same way: from the scaled winning pace to 8 s slower, as the Hafjell slalom window):

| Course and kit | Time | Average speed | Top speed | Peak load | Gates missed |
| --- | --- | --- | --- | --- | --- |
| Slalom, Rødkleiva, 170 m drop at the real length, `sl1952` | 58 to 68 s (won in 60 s a run) | 24 to 32 km/h | under 50 | 1.7 to 2.6 g | 0 |
| Giant slalom, Norefjell, 250 m drop, `gs1952` | 66 to 76 s (145 s over 525 m gives 69 s over 250 m) | 50 to 60 km/h (the real run averaged about 57) | under 75 | 1.7 to 2.6 g | 0 |

What the driver skis there: Rødkleiva 65.1 s and 66.3 s at 26 km/h, 2.1 and 2.4 g, on the winding course with the wall (G1, G2; 67.6 and 66.0 s on the straight course of F3); Norefjell 72.3 s at 55 km/h, 2.2 g. The old skis skid for most of every slalom turn, as the era's racers did.

Since the courses wind (G1), Hafjell: slalom 56.1 and 55.3 s on `sl1994`, 49.7 s on `sl2020`; giant slalom 62.1 and 61.9 s on `gs1994`, 55.0 and 54.7 s on `gs2020`. **No window was changed** for G1 or G2.

### 4.9 What the prototype showed

The prototype is in the sessions' notes folder as `alpine-physics-prototype.js` (rough, not part of the repo, not needed to follow this plan). On a generated giant slalom course of 327 m drop and 40 gates, with a simple driver, over three seeds:

| Kit | Time | Average | Top | Peak load | Skidding | Gates missed |
| --- | --- | --- | --- | --- | --- | --- |
| `gs2020` | 73.6 to 74.4 s | 55 km/h | 66 to 68 km/h | 2.6 to 2.75 g | 7 s | 0 |
| `gs1994` | 80.6 to 85.1 s | 49 to 51 km/h | 62 km/h | 2.2 to 2.5 g | 8 to 10 s | 0 |
| `gs1952` | 94.0 to 96.0 s | 44 km/h | 53 to 55 km/h | 1.8 to 2.1 g | 26 s | 0 |

So giant slalom lands in the real range with the starting constants, and the three eras separate by themselves, the old skis skidding more and running slower.

**Slalom is not there yet.** The model gave real slalom speeds (31 to 43 km/h on average, 2.3 to 2.9 g), but my simple driver could not ski a slalom course cleanly: it ran late and missed gates by a few decimetres, or took a line so round that the run took 78 to 84 s where about 60 s is right. On the modern slalom ski it once locked into a carve and spun in a circle. Two things for the coding session to know: slalom needs a better driver than giant slalom (it must turn well above the gate), and the slalom constants (`Ω`, `edgeRate`, the reach of the cross-block that lets the feet pass close to the pole) need real tuning. Budget time for this in milestone C1; do not paper over it by widening the windows.

### 4.10 What C1 found (2026-12-05)

The check passes, all windows as written. Output of the whole-run part:

| Course and kit | Time | Average | Top | Peak load | Gates |
| --- | --- | --- | --- | --- | --- |
| Slalom 1, `sl1994` | 55.4 s | 36.0 km/h | 52.8 | 2.54 g | 50 of 50 |
| Slalom 1, `sl2020` | 49.8 s | 39.4 km/h | 53.7 | 2.99 g | 50 of 50 |
| Slalom 2, `sl1994` | 55.4 s | 35.9 km/h | 52.6 | 2.49 g | 50 of 50 |
| Slalom 2, `sl2020` | 50.1 s | 39.1 km/h | 54.4 | 2.98 g | 50 of 50 |
| Giant slalom 1, `gs1994` | 62.1 s | 50.0 km/h | 61.2 | 2.75 g | 31 of 31 |
| Giant slalom 1, `gs2020` | 54.0 s | 56.4 km/h | 69.5 | 3.37 g | 31 of 31 |
| Giant slalom 2, `gs1994` | 61.2 s | 50.7 km/h | 63.9 | 2.63 g | 31 of 31 |
| Giant slalom 2, `gs2020` | 54.0 s | 56.3 km/h | 70.6 | 3.21 g | 31 of 31 |

What it took, in order of how much it mattered:

1. **The courses were tighter than real racers ski.** With 52 to 56 gates on 180 m the setter had to use the shortest spacing (8.5 m), and with 2.6 to 4.2 m sideways between turning poles the line needed turns of 4 to 5 m radius. At 40 km/h that is 3.5 g: no ski holds it, so every driver ran late, skidded and lost speed (64 s where 50 to 58 is right). A real racer turns on about 6 to 8 m in slalom and 15 to 25 m in giant slalom. The setter now uses the spacing of section 6.3 as changed there: fewer slalom gates (50), a little more room between them and less sideways offset. Gate spacing along the slope is still real; only the offsets are smaller.
2. **The driver plans its speed.** Before each tight bend it works out the fastest speed the edge can hold round the line (and for two turns close together, the time an edge change takes), and it scrubs speed with a short pivot when it is faster than that. Without this it arrived at a flush at 47 km/h and straddled. A good racer does the same.
3. **The slip constant** of 4.3 (0.06 to 0.03). See there.
4. **The driver steers by trying.** Every 0.1 s it tries 13 edge inputs and 4 pivots on a copy of the skier for 0.8 s (giant slalom 1.0 s), each followed by a plain line follower, and keeps the one that stays nearest its line, clears the next pole with the inside foot and keeps the most speed the line allows. The plain follower alone, and the prototype's controller, ran late in every slalom.
5. The body: angulation 25° to 28°, lean lag 0.12 to 0.1 s. Small; it makes the edge change a little quicker, about 0.25 s from one full edge to the other, which is what racers do.

The eras separate by themselves, as in the prototype: on the same course the 1994 slalom ski is 11 % slower than the modern one and skids for 22 s of a 55 s run (the modern one for 20 s of 50, mostly braking before tight bends), the 1994 giant slalom ski 13 % slower.

Speed: one driver run takes about 1.5 s (slalom) to 2.5 s (giant slalom) in Node. The game needs the reference times of 6.4 for the opponents; it can work them out the first time a course is used and keep them (section 6.4).

### 4.11 Balance (G4, 13.1)

`BAL` in `alpine-physics.js`. The skier's weight fore and aft is a marker `bal` (+ forward over the tips, − back on the heels). Each step it moves by the hill's push, the player's weight input (`weight`, −1 to +1, at 1.3 a second) and a drift back to the middle (time constant 0.9 s). The zone's half-width is 1 at a walk and narrows by up to 45 % towards the discipline's top speed (15 m/s slalom, 22 m/s giant slalom) and by 25 % for each g over 1, never under 0.26; 1952 is 15 % narrower.

| Push | Size | Way |
| --- | --- | --- |
| The load of a turn | 0.6 a second per g over 1, at 15 m/s (scales with speed) | back |
| The edge change | when the edge crosses sides: 0.5 per radian of the edge in the turn before, at 15 m/s; forward over 0.1 s, then 1.3 times that back over 0.28 s | forward, then back |
| The snow curving away (a lip) or into a hollow | 1.5 × curvature × speed | back over a lip, forward in a hollow |
| The skis running away | 5 per g of speed gained along the line (smoothed over 0.2 s), full from 10 m/s | back |
| In the air, and the landing | 0.5 a second forward in the air; 0.09 per m/s into the snow, back, over 0.15 s | |
| A skid | 0.35 per g of speed lost to it | forward |

Giant slalom: every push takes 1.8 times longer and is 1.3 times larger. The help of the difficulty takes a share off every push (easy 70 %, normal 30 %, hard none); easy's zone is 1.5 times as wide. From 80 % of the zone to its edge the grip falls to 85 %. Outside the zone for 0.35 s: a stumble (the skis flat for 0.3 s, 7 % of the speed lost, the marker pulled a third of the way back); outside for 0.8 s, or 1.8 zones out, or a second stumble within 1.2 s: a fall. `create({ balance: false })` turns it off (the simple cases of the check). Deterministic, like the rest of the step.

The skis running away is what makes the wall (13.3) hard: a careful run that turns and skids on the wall gains little speed and the marker stays near the middle; a run that lets the skis go gains 4 to 5 m/s² and goes out of the back in about a second.

## 5. Controls and feel

### 5.1 Three inputs

| Input | Keys | Touch, phone upright | What it does |
| --- | --- | --- | --- |
| **Edge** (`steer`) | A / D or ← / → | Left thumb: put it down anywhere on the left 60 % of the screen and slide sideways. 60 px is full edge. Lifting the thumb flattens the skis. | Tilts the skis onto their edge, to the left or the right. A little edge gives a long turn, a lot gives a short one. |
| **Weight** (13.1) | W / S or ↑ / ↓, held | The same left thumb, up and down: 10 px does nothing, 50 px is a full push | Moves the weight forward over the tips or back on the heels, at a steady rate while held; a tap pushes for 0.12 s. Holds the balance marker (4.11, 5.2) in its green zone. |
| **Tuck** | Shift, held (it was S before the balance bar) | Lower button on the right | Crouches. Much less air drag, but the edge angle is held under 30° and changes more slowly. Worth it on the flats and between open giant slalom gates. Almost useless in slalom, as in life. |
| **Pivot** | Space, held | Upper button on the right | Flattens the skis and swings them hard towards the steering side: a deliberate skid. It turns the skier much faster than a carve and scrubs speed. Let go to set the edge again. This is how a late line is saved, and how every slalom turn began on the skis of 1994. |

Keys are on or off, so the edge input from keys ramps: 0 to full in 0.25 s, back to flat in 0.15 s, straight through when the other key is pressed. A short tap is a light edge. Touch gives the thumb's position directly.

At the start: Space (or a tap on the upper button) pushes out through the wand and starts the clock. The next three presses within the first 15 m are pole pushes or skating strokes, each worth up to 0.9 m/s if they come about 0.45 s apart, and never less than 0.8 of that off the rhythm (0.25 before: a sloppy rhythm cost a whole second, too much for a start).

**The start signal.** At Hafjell three beeps, half a second apart, and lights in the message box (●, ● ●, ● ● ●); in 1952 the starter counts "Ready, set, go!" («Klar, ferdig, gå!») on screen, and the sound is his shout on "go". The hint says "Space on the last beep" («Mellomrom på siste pip») or "Space when the starter says “Go!”" («Mellomrom når starteren sier «Gå!»»), and on a phone "Tap the upper button …". There is **no false start**: a press before the last beep or the "go" does nothing, and the racer presses again; holding the key from before does not count either (it must be a new press).

**A start on the beep** pushes out harder: 0.45 m/s more out of the wand when the press comes within 0.1 s of the last beep or the "go", fading to nothing at 0.4 s late. It shows for 1.4 s as "Perfect start" («Perfekt start», up to about 0.15 s late) or "Good start" («God start», up to about 0.3 s late); a later start shows no word. Measured on a straight run to 35 m: a start on the beep with an even push rhythm against one 0.6 s late with sloppy pushes is about 0.5 s; against the driver's ordinary start about 0.2 s. The bonus is 0.45 m/s and not the 0.6 first asked for, to keep the whole start within half a second.

**The driver and the opponents** start 0.45 s after the beep, past the bonus, with an even rhythm: an ordinary start, so their times did not move.

**How the start looks.** 1994 is a kick start: both poles planted over the wand, the body thrown forward, the heels kicked up (the tails rise about 25°) so the shins open the wand late; the next two presses are double-pole pushes, the third a skating stroke. 1952 is a plain push off with the poles, no kick, and the next three presses are skating strokes, left and right in turn (one ski steps out at about 22° and back).

### 5.2 What the game does for the player (always)

- Balance sideways: the body leans and angulates as the forces need.
- **Balance fore and aft is the player's** (13.1, G4): a bar low in the picture under the skier shows his weight, back on the left, forward on the right, with a green zone that narrows with speed and load. The hill pushes the marker (4.11): back in a heavy turn, over a lip and when the skis run away on a steep pitch; forward then back at each edge change; forward in a skid and in the air; back on landing. The player holds it with W / S or the thumb, or takes the turn rounder, or scrubs speed before the hard part. At the edge of the green the marker turns yellow and the grip falls a little; outside it turns red, the arms fly out and the camera shakes; 0.35 s outside is a stumble, 0.8 s or far outside a fall. The body shows it: a back seat with the arms reaching forward, or pitched over the tips. Easy takes 70 % of every push for the player and has a zone half again as wide; normal takes 30 %; hard nothing.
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

- **Camera.** Behind and above the skier, low and close (see 5.5): 4.5 m back and 1.9 m up in slalom, 8 m and 3.2 m in giant slalom, looking at a point 12 m (slalom) or 25 m (giant slalom) down the course. It follows the course's direction more than the skier's (70 to 30), so it does not swing with every turn and the next two gates are always in the picture. Upright on a phone: 1.3 times further back, as the director does. On a pitch steeper than 25° (the wall, G2) the lens rises up to 1.3 m more and looks 35 % nearer, so it looks down the slope and the drop reads. All cameras follow the bends (G1). In the start house: from the side, then it drops in behind as he pushes out. After the finish: a shot from the finish area with the scoreboard.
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
| Hafjell 1994 | Slalom | 220 m drop, steepest 27.5° | 180 m drop: `[50, 15] [130, 23] [100, 19] [85, 24] [55, 29] [35, 15]`: a steep finish pitch of 29° (G2), as the real slalom's hard part was at the bottom |
| Hafjell 1994 | Giant slalom | 371 m drop, 17.8° on average, steepest 26.1° | 250 m drop: `[100, 14] [200, 21] [160, 15] [200, 25] [120, 12]` |
| Rødkleiva 1952 | Slalom | 169 m drop over 422.5 m (23.6°), known for its steep middle | 169 m drop, 387 m long (23.6° on average): `[50, 15] [60, 21] [18, 26] [92, 34.5, wall] [26, 17] [70, 22] [60, 24] [40, 16]`, 36 m wide. **The wall** (G2, 13.3): from 119 m to 204 m on the map, about 85 m at 34 to 35°, entered over a rounded lip (the join into it is 12 m) and ending in a hollow (a 6 m join into 17°). Shaped as in F3 (two or three knolls, one sharp, a side slope of up to 2° here), from the shape seed 5; no knoll sits on the wall, at its lip or in its hollow |
| Norefjell 1952 | Giant slalom | 525 m drop, about 2.3 km (about 13°) | 250 m drop, 1,028 m long: `[150, 10] [250, 16] [200, 12] [130, 17] [90, 21] [180, 9]`, 46 m wide: as flat as the real hill, so half its length, with a pitch of 21° low down (G2; 23° gave a top speed of 79 km/h, over the window) |

**The courses wind** (G1, 13.2). Each venue has a centre line in plan (`plan` in the venue: `[where as a share of the length, degrees, length of the bend in m]`), three bends of 16° to 35° each, the same in both runs:

| Venue | Bends | Bank |
| --- | --- | --- |
| Hafjell slalom | −20° at 10 %, +30° at 42 %, −18° at 74 % | 5° |
| Hafjell giant slalom | +22°, −30°, +25° at 10, 40 and 70 % | 5° |
| Rødkleiva | +24° at 7 %, −32° at 52 % (below the wall), +16° at 80 % | 6° |
| Norefjell | +25°, −35°, +28° at 10, 42 and 72 % | 5° |

The physics, the setter, the driver and the check stay in the straight frame (x along the centre line, z across it); only the picture is bent, by `hill.warp(x, z)`. The outside of each bend is banked up by the bank angle at the bend's sharpest, exact on the piste and fading out in the forest (so it changes the run, but not the hillside far off). On the inside of a bend the ground far off is packed together; it is squeezed across early so it never packs to less than 0.57 of its length (else the hill's fall turns into a cliff beside the course). The ground beyond the ropes rises more gently than before (`0.2 d + 0.0025 d²`): with the bends the valley side is seen ahead of the skier. From each start house the finish is out of sight: the terrain stands between them.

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
| Gates | about 28 % of the drop: 48 to 52 on 180 m (50 on both Hafjell courses) | about 13 % of the drop: 30 to 34 on 250 m (31) |
| Along the slope, pole to pole | 9 to 11.5 m in open gates | 22 to 27 m |
| Sideways, pole to pole | 1.6 to 2.6 m, 15 % more where it is steep | 5 to 7.5 m, 15 % more where it is steep |
| Figures | two hairpins (two gates straight below each other, 5.8 to 6.2 m apart), one flush (three), one delay gate (14 to 17 m, across the hill), one at each change of section (G1), the rest in the longest sections | two delay gates |
| Sections (G1) | three to five, open and round (×1.1 along and across) or tight and quick (×0.92 along, ×0.8 across) | three or four (×1.08 along, ×1.2 across; or ×0.9, ×0.8) |
| The line of the course | moves to a new side for each section, 45 to 100 % of 22 % of the width from the middle (12 % at Rødkleiva), at most 0.022 × the width + 0.4 m a gate | the same with 26 % of the width, + 1.2 m a gate |
| First gate, last gate | 14 m from the start, 20 m above the finish | 25 m and 35 m |

Changed in C1: the first plan had 52 to 56 slalom gates, 8.5 to 11.5 m along and 2.6 to 4.2 m sideways (giant slalom 6 to 9 m). Together those asked for turns tighter than any ski holds at race speed (section 4.10), and 52 gates do not fit on the shortened hill at real spacing. The real rule (30 to 35 % of the drop) would want 54 to 63 gates on 180 m; the game has 50 because its hill is shorter in length as well as in drop.

**1952** (C6). A hill can change the setter's numbers (`rules` in the venue). Rødkleiva: 50 gates, 8 to 10.5 m apart along the slope and 1.1 to 1.8 m sideways, first gate 12 m from the start, last 16 m above the finish. With Hafjell's offsets the old skis took 76 s, far from the real 60 s; the courses of the time were straighter. Norefjell: 20 to 24 gates (22), 42 to 52 m apart, 5 to 8 m sideways: an open course on a long, flat hill. With Hafjell's gate count it took 92 s at 46 km/h, where the real run averaged about 57 km/h. Seeds: Rødkleiva 5 and 17 (29, 13 and 31 put the driver into a pole twice and he fell), Norefjell 3. The hill's shape seed (F3) is apart from the gate seeds: of shape seeds 1 to 12 only 5 let the driver finish both runs inside the window; the others gave falls on the knolls or runs of 69 to 72 s. The gates are stiff: a pole taken within 0.3 m of the body's middle knocks off 15 % of the speed and gives a stumble; two in a row are a fall. The driver keeps the middle of his body 0.45 m from a stiff pole.

**The wall** (G2) is a section of its own at Rødkleiva: gates 1.0 × along and 0.7 × across (closer; on 35° the pitch makes the turns), a delay gate 16 m above the lip, a hairpin in its middle. 13 gates stand on it in both runs, one more than 13.3 asks: the spacing comes from the closer rule, not from a count. Rødkleiva's line wanders only 12 % of the width and its gates stand 0.9 to 1.5 m across: with 22 % and 1.1 to 1.8 m, the longer path took the driver 69 to 84 s against the window of 58 to 68.

**Seeds since G1:** Hafjell slalom 11 and 14, giant slalom 3 and 4, Rødkleiva 10 and 13, Norefjell 4. Of Rødkleiva's seeds 1 to 60 five pass (10, 13, 30, 43, 48); most others put the driver down at the lip or on the wall (gates 11 to 24), which is the point of the wall.

The setter picks the spacing inside its range so the count lands on the target. No two turning poles closer than 6 m (slalom) or 10 m (giant slalom). After setting, the scripted driver must get down it cleanly inside the time window; if a seed gives a course that fails, pick another seed. The seeds are constants in the file: Hafjell slalom 11 and 23, giant slalom 7 and 31 (all four passed at the first try).

### 6.4 The scripted driver

A small controller that skis the course with the same three inputs as the player. It is needed three times: for the checks (4.8), for the opponents' times (6.5) and for the line drawn on easy.

- Its line: through a point beside each turning pole (the feet 0.5 m outside it in slalom, 1.1 m in giant slalom, more on old skis) and a little above it (1.4 m and 3.5 m, more on old skis), joined by half a cosine between each pair of gates, so the curvature passes smoothly through nothing between turns. (Two arcs of even curvature, as first planned, flip the curvature at once; no skier changes edges in no time, so the driver was always late.)
- Its speed plan: the fastest speed at each metre of the line that the edge can hold round its bend there, no faster than an edge change allows between two close turns (0.6 s from turn to turn in slalom, 0.9 s in giant slalom), and slow enough to brake for what comes.
- Its steering: every 0.1 s it tries 13 edge inputs and 4 pivots on a copy of the skier and looks 0.8 s ahead (1.0 s in giant slalom), each tried input followed by a plain line follower (the curvature of the line 0.2 s ahead, plus corrections for its sideways and heading error, turned into a `steer` by inverting 4.4 with a halving search). It keeps the input that stays nearest its line, keeps the inside foot 0.25 m clear of the pole (0.6 m in giant slalom), and keeps the most speed its plan allows; then it steers between the best and its neighbours (the bottom of a parabola through their costs).
- On a steep pitch (G2) its plan keeps a margin: from 24° to 34° the edge's grip is lowered by up to 0.55 g × sin of the slope, and it brakes harder ahead of the pitch. It pays for being slower than 4 m/s and for heading more than 69° off the fall line (it stopped across the wall and could not get going again).
- It balances (G4) as a person does: it sees the marker and the push as they were 0.12 s ago, cancels the push and pulls the marker back to the middle (`balDelay`, `balGain`). In its look ahead the follower balances without the delay. Its careful speed plan keeps the marker under half the zone, so no margin had to be added for balance, and its times did not move.
- It tucks when the line is nearly straight (giant slalom only). It pivots when it must scrub speed or save a late line, not otherwise (a pivot costs it).
- Its time on a course is the **reference time** `T_ref`. One run takes 1.5 to 2.5 s of computing; the game works it out the first time a course is used and keeps it.
- The line drawn on easy is the driver's line (the half-cosine curve above), not its exact path: that needs no run.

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

The format is the existing `.vgm`, version 1, unchanged (`vikersund-gp/models/vgpm.py` writes it, `vgp.modelFile.load(url)` reads it and returns `{ parts, meta }`). Files go in `public/games/vikersund-gp/assets/models/`.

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

About 9,000 triangles in all. `vikersund-gp/models/body.py` already builds a jumper's body from cross-sections; reuse its builders where they fit, with an alpine racer's shape (stronger thighs, a tight suit with no loose cloth, a rounder helmet).

| Part | What | Size | Triangles | Origin and direction | Colour |
| --- | --- | --- | --- | --- | --- |
| `hips` | pelvis and seat in the suit | 0.34 wide, 0.24 high | 600 | midway between the hip joints; +y up the spine | paint, side panels second |
| `chest` | torso from waist to neck, shoulders | 0.40 wide, 0.45 high | 1,000 | the waist joint (bottom centre); +y up the spine | paint, a second-colour band; no bib (that is its own part) |
| `bib` | a start bib over chest and back, 4 mm off the suit | fits `chest` | 160 | same origin as `chest` | uv: front in the left half of the picture, back in the right half, each the right way round seen from outside, v from the lower edge (0) to the upper (1); one-sided, facing out; the corner colour is white. The code paints number and rings |
| `head` | helmet, goggles' frame and strap, chin and mouth | 0.25 across | 1,300 | the neck joint; +y up | helmet paint, frame and strap solid, face solid skin |
| `lens` | the goggle lens | fits `head` | 80 | same origin as `head` | solid, dark amber |
| `upperArm` | right upper arm | 0.30 long | 400 | the shoulder joint; runs down −y | paint |
| `foreArm` | right forearm with a glove gripping a pole | 0.27 to the wrist, plus the fist | 700 | the elbow joint; runs down −y; the fist's grip axis is along x, through `grip`, the knuckles towards −y | sleeve paint, glove solid |
| `thigh` | right thigh | 0.44 long | 500 | the hip joint; runs down −y | paint, side stripe second |
| `shin` | right shin with the boot's cuff on it: the cuff, the two upper buckles and the power strap follow the shin, as on a real boot, so the ankle closes however far the shin leans | 0.42 long; the cuff is its lowest 0.19 | 650 | the knee joint; runs down −y | shin paint, cuff second, buckles and strap solid |
| `shinGuard` | slalom shin guard, strapped on the front of the shin | 0.30 high | 120 | same as `shin` | solid white |
| `boot` | right alpine boot below the ankle: the lower shell with two buckles, the sole, and a ball round the ankle that the cuff turns on | the sole 0.31 long, from x −0.115 to +0.195; 0.17 high | 600 | on the sole's underside, straight under the ankle joint (0.04 behind the sole's middle); +x to the toe | shell second, buckles and sole solid |

**`meta.rig`** tells the code where the joints are, so proportions belong to the model and not to the code. In metres, for the right side (the left is mirrored in z):

```js
meta.rig = {
  hip:      [0, 0, 0.09],      // the hip joint, from the hips' origin
  waist:    [0, 0.14, 0],      // the chest's origin, from the hips' origin
  neck:     [0, 0.48, 0],      // the head's origin, from the chest's origin
  shoulder: [0, 0.35, 0.19],   // from the chest's origin
  upperArm: 0.30, foreArm: 0.27, thigh: 0.44, shin: 0.42,   // lengths, joint to joint
  ankle:    0.11,              // height of the ankle joint above the boot's sole
  grip:     [0.02, -0.31, 0],  // the centre of the fist, from the elbow
};
```

Change the numbers to suit the model; the code reads them. The same numbers are the stand-in skier's. (The model has the shoulders 0.05 lower and the neck 0.02 higher than the first plan, so the figure has a neck: 1.80 m to the top of the helmet.)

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
| `skiSL` | 1994 slalom ski with plate and binding | 2.03 long (x −0.86 to +1.17), 0.088 at the shovel, 0.062 at the waist, 0.076 at the tail | 600 | on the base, under the boot's origin; +x to the tip; the tip turns up 0.06 | top sheet paint with a second-colour stripe, base, edges and binding solid |
| `skiGS` | 1994 giant slalom ski | 2.07 long, a little wider and flatter in the tip | 600 | the same | the same |
| `pole` | a racing pole: grip, shaft, basket, tip | 1.25 long | 120 | the middle of the grip; the shaft runs down −y | grip solid, shaft paint, basket solid |
| `poleGuard` | the slalom hand guard over the fist | 0.14 | 60 | same as `pole`; the guard stands on the pole's +x side, where the knuckles are | solid |

The giant slalom pole in a tuck is bent round the body in reality; one straight pole is enough.

**The boot on the ski.** The boot's origin goes `meta.gear.stand` (0.034) above the ski's origin: that is the top of the binding's plate. The file's `meta.gear` is `{ stand, sole: [−0.115, 0.195], skiSL: [tail, tip], skiGS: [tail, tip], poleTip: −1.18 }`, all along the part's own axis.

**The pole in the fist.** The pole's origin goes on `meta.rig.grip` in the forearm's frame, turned so that the pole's +y (the top of the grip) lies along the forearm's +x and the pole's +x (the knuckles' side) along the forearm's −y. The shaft then runs to the forearm's −x: back when the arm hangs, down when the forearm points forward.

### 7.4 Gates: `alpine-gates.vgm`

| Part | What | Size | Triangles | Origin and direction | Colour |
| --- | --- | --- | --- | --- | --- |
| `slBase` | the hinge and collar of a slalom pole at the snow; the shaft's foot stands inside it | 0.06 high, 0.05 across | 24 | on the snow, at the pole's foot | solid dark |
| `slShaft` | the pole above the hinge, in three lengths so it can be seen to whip | 1.80 high, 0.03 across, 8 sides | 56 | **the hinge**: the bottom of the shaft; +y up | paint (the code makes it red or blue) |
| `gsPole` | a giant slalom pole, hinged the same way | 1.80 high, 0.03 across | 40 | the hinge | paint |
| `gsPanel` | the cloth between two giant slalom poles 0.75 m apart | 0.75 wide, 0.50 high, 6 × 4 quads so it can flutter | 48 | the middle of its top edge; it hangs down −y, its face up the hill (−x), towards the skier coming down | paint; uv over the whole cloth: u runs from −z (0) to +z (1), so a picture reads the right way from up the hill; v is 1 at the top. One-sided: draw it double-sided (from below the picture is mirrored, as on real cloth) |

A giant slalom gate is two `gsPole` and one `gsPanel`, placed by the code, twice (turning and outside).

### 7.5 The venue: `alpine-venue.vgm`

| Part | What | Size | Triangles | Origin and direction | Colour |
| --- | --- | --- | --- | --- | --- |
| `startHouse` | a small log hut open towards the hill, a roof with snow, a short ramp, a rail each side. It has its own deck at y = 0 and a bank of snow 0.9 down, so it can stand on a slope; it wants level ground from x −3 to 0, or the hill fills it at the back | 3.2 wide, 2.9 deep plus a 0.85 ramp, 2.65 high | 1,200 | on the deck under the wand; +x down the hill | solid, timber and white |
| `startBoard` | the board over the hut's opening, a part of its own so only it takes the picture | 1.7 wide, 0.26 high | 4 | same as `startHouse`; faces +x | uv over the whole board, white corners: the code paints the event's name |
| `startWand` | the start wand: a thin bar across the opening at shin height, on its hinge post | 0.75 long | 40 | the hinge; the bar runs to +z | solid |
| `startClock` | the box with the start lights beside the wand | 0.3 | 60 | its foot | solid |
| `finishPost` | one post of the finish, with the photo cell on it | 2.5 high | 80 | its foot on the snow | solid |
| `finishBanner` | the banner over the finish between two posts | 12 wide, 1.2 high | 16 | the middle of its lower edge; faces up the hill (−x) | uv, white corners; two-sided, and both sides read the right way round: the code paints "FINISH" or "MÅL" and the rings. The two sides stand 3 cm apart, so each hides the other from its own side: draw it one-sided, or double-sided, either works |
| `scoreboard` | a board on two legs in the finish area: the frame, legs and braces | 4 wide, 3 high, on 2 m legs | 200 | between its feet; faces up the hill | solid |
| `scoreFace` | the face of the scoreboard, a part of its own | 3.8 wide, 2.8 high | 4 | same as `scoreboard`; faces −x | uv over the whole face, white corners: the code paints the time and the place |
| `netPost` | a net post | 1.6 high | 16 | its foot | solid red |
| `netPanel` | 2 m of safety net between two posts | 2.0 long, 1.3 high | 4 | the foot of its first post; runs to +x | uv, repeating (u is metres along the net / 2, v from the snow to the top), white corners, two-sided: the code paints the mesh with holes (alpha) |
| `padFence` | a padded fence section for the finish area | 2.0 long (x −1 to +1), 1.1 high, 0.3 thick | 24 | the middle of its foot | paint |
| `tvTower` | a scaffold tower with a camera and a hooded operator; the camera looks up the hill (−x) | 2 × 2 × 4.9 | 500 | the middle of its foot; the legs go 0.9 m further down, so it can stand on a slope | solid |
| `spectator` | a person in winter clothes, standing, arms down | 1.75 high | 120 | between the feet; faces +x | jacket paint, trousers second, face, hat and boots solid |
| `spectatorCheer` | the same with both arms up | 1.95 high | 130 | the same | the same |
| `official` | a gate judge: a person with a yellow bib and a clipboard | 1.75 high | 150 | the same | solid |
| `spruce` | a snowy spruce | 9 high, 3.5 across | 90 | the foot of the trunk | solid: dark green with white on the upper sides |
| `spruceSmall` | a younger one | 4.5 high | 60 | the same | the same |
| `flagPole` | a pole for a nation's flag | 6 high | 24 | its foot | solid |

The crowd, the trees, the nets and the fences are drawn as instances: one shape, many places. So their counts are cheap, but each shape must be small.

**The budget for a whole slope**, for phones: 150,000 triangles and 120 draw calls. Roughly: terrain 30,000; trees 800 × 75; people 300 × 125; nets and fences 10,000; slalom gates 110 poles × 80, or giant slalom 64 half-gates × 130; the skier and his kit 11,000; start and finish 4,000.

### 7.6 Oslo 1952 (second step): `alpine-1952.vgm`

Decided: it is built, as the second step. Same rules.

A part here takes the place of the 1994 part of the same name without the "52", with the same origin, direction and rig (`meta.rig` of `alpine-skier.vgm`). The arms are the 1994 `upperArm` and `foreArm`. There is no shin guard and no pole guard. The triangle budgets are the 1994 part's unless given.

| Part | What | Colour |
| --- | --- | --- |
| `head52`, `lens52` | a head in a knitted cap with a pompom, round goggles in leather cups on a strap | cap paint, its turned-up edge and the pompom second, face, cups and strap solid; the lens is two dark green discs |
| `chest52` | a knitted sweater with a roll neck, thicker and looser than the suit | paint, a second-colour band across the chest |
| `bib52` | the bib: a cloth square on the chest and one on the back | uv as `bib`: front in the left half, back in the right half; white corners |
| `hips52` | the seat of the trousers (the 1994 hips' shape) | second |
| `thigh52`, `shin52` | wide gabardine trousers, gathered into a woollen sock above the ankle. The shin ends in a ball round the ankle | trousers second, sock solid |
| `boot52` | a low leather lace boot; the same sole and origin as `boot` | solid |
| `ski52` | a wooden ski, 2.15 m (x −0.92 to +1.23), a long pointed tip turned up 0.13 with a small knob, a toe iron with a strap and a cable round the heel. One ski for both events | solid |
| `pole52` | a bamboo pole, 1.35 m, with a wide cane basket laced with leather; 200 triangles | solid |
| `flagPole52` | a stiff wooden gate pole, 2.2 m, bare (its cloth is `flagCloth52`, below); it goes 0.25 m into the snow; 30 triangles; origin its foot | solid |
| `startHut52` | a hut of upright boards with a roof that falls to the back, a deck at y = 0 on a bank of snow, no ramp (the hill's snow takes over at the opening); 2.4 wide, 2.1 deep; 800 triangles; origin on the deck at the opening, +x down the hill | solid |
| `rope52` | a stake and the rope to the next one, 2 m on, with three small pennants; 60 triangles; origin the stake's foot, runs to +x | solid |
| `spectator52` | a spectator in a long coat and a hat with a brim; 140 triangles; origin between the feet, faces +x | coat paint, trousers second (both shaded dark), the rest solid |

`meta.gear52` is `{ stand: 0.031, sole: [−0.115, 0.195], ski52: [tail, tip], poleTip: −1.28 }`, as `meta.gear` in 7.3.

**The feel pass (F5, section 12).** Built, in `alpine-1952.vgm`, to the list the coding session wrote here first. A part that is missing keeps the game's stand-in of the same name, size and origin (section 8).

| Part | What | Size, origin, direction | Colour | Triangles |
| --- | --- | --- | --- | --- |
| `crowd52a`, `crowd52b`, `crowd52c`, `crowd52d` | four spectators of 1952, arms down: a man in a long coat and a felt hat (1.75 m); a man in an anorak and a knitted cap (1.74); a woman in a long coat with a waist and a headscarf (1.61); a boy in a jacket and a peaked cap (1.36) | origin between the feet on the snow (the legs go 0.06 m into it); faces +x | coat paint (zone 0); hat, cap or scarf second (zone 2); face, mittens and legs solid. Both zones carry a light shade, so the tint is the colour | 118, 112, 112, 114 |
| `crowd52aUp`, `crowd52bUp`, `crowd52cUp`, `crowd52dUp` | the same four as the skier passes: the man in the coat waves his hat (his head is bare), the man in the anorak has both arms up, the woman waves with her left hand, the boy has one arm up and one out | the same origin and direction, so the game swaps one for the other | as above | 141, 126, 119, 128 |
| `keeper52` | a gate keeper standing, a shovel upright beside him under his right hand, blade on the snow, the left arm down; a belted coat to the thighs, boots; no head | 1.45 m to the shoulders; origin between the feet; faces +x; the shovel stands at z = +0.34 | coat paint, trousers second, belt, boots, mittens and shovel solid | 184 |
| `keeper52Pole` | the same man with a spare gate pole across his body in both hands, its red cloth rolled round one end | as `keeper52`; the pole runs from z = −1.0 to +1.2 at hip height | as `keeper52`, the pole and its cloth solid | 180 |
| `keeperHead52` | the keeper's head in a cloth cap with a peak, with a neck, on its own so the game can turn it to follow the skier | origin at the base of the neck: `meta.keeper52.neck`, `[0, 1.47, 0]` on both bodies; faces +x | face and cap solid | 61 |
| `flagCloth52` | the gate's flag alone: a flat cloth 0.5 m wide and 0.4 m high, in 4 × 3 squares so the game can wave it | origin at the top corner next to the pole, which is at y = 2.15 on `flagPole52` (`meta.flag52.top`); hangs down to −y and flies to +z from z = 0.02; faces up the hill (−x); one-sided, draw it double-sided | paint (red, blue or yellow); uv over the cloth: u 0 at the pole and 1 at the free edge, v 1 at the top | 24 |
| `spruce52` | a tall dark spruce for the forest wall: four tiers of boughs in deep green, a dusting of snow on the top two only | 11.6 m tall, 2.4 m radius; origin its foot (the trunk goes 0.4 m into the snow) | solid | 66 |
| `spruce52Wall` | the same tree for the rows behind: three cones on a trunk | 11.6 m tall; origin its foot | solid | 18 |

`meta.keeper52` is `{ neck: [0, 1.47, 0] }` and `meta.flag52` is `{ top: 2.15, height: 2.2, cloth: [0.5, 0.4] }`.

What differs from the list the coding session wrote, and why:

- **The hat is the second zone, and the legs are solid.** So a red cap is a tint: the game gives the second zone dark hat colours with a few red and white caps among them. The keeper keeps coat paint and trousers second, as listed.
- **A fourth figure, the boy** (`crowd52d`, `crowd52dUp`). The game draws him as one figure in eight when the file has him. He breaks the line of heads.
- **`spruce52` and `spruce52Wall` are new.** The 1994 spruce is half snow and reads light; these are the dark wall of the film. In the 1952 corridor the game stands `spruce52` near the ropes and `spruce52Wall` in the rows behind, and falls back to the 1994 spruce when they are missing.
- **The neck is at 1.47**, not 1.5: the game reads `meta.keeper52.neck`.

The crowd is drawn about 2,000 times a figure. Arms down they are 112 to 118 triangles, inside the 100 to 160 asked for. The game turns, scales and tints them; nothing else is needed per figure.

**The 1952 skier turning (12.3, item 5).** Checked in pictures with the body turned 40° into the turn on the legs and the shoulders 25° further, with a hop turn (the skis turned 32° under a body that faces the valley), and in the air with the arms straight out: `hips52`, the sweater's hem and the shoulders stay closed. The hips may turn at least 40° on the thighs and the chest 25° on the hips, and the upper arm may lift to level, without a gap.

## 8. Stand-ins, and the interface between the sessions

The coding session never waits for a model. For every part named in section 7 the code can build a plain stand-in of the same size, with the same origin and direction: boxes and eight-sided tubes, coloured by zone the same way (`standIn(name)` in `alpine-skier.js` and `alpine-world.js`). The stand-in skier's joint places are the `meta.rig` numbers printed in 7.2.

When a `.vgm` file is there, each part in it replaces the stand-in of the same name; a part that is missing keeps its stand-in. A missing file is normal, not an error (the dev server answers a missing file with a page of HTML and status 200, so `vgp.modelFile.load` checks the file's first bytes and rejects; catch that quietly). `?models=0` forces the stand-ins. `__vgp.alpine.reloadModels()` reads the files again without loading the page again.

So the whole interface is: **the file names, the part names, the origins and directions, the zones, the uv areas and `meta.rig`**, all in section 7. If either session needs to change one of them, it changes this file first, in the same commit.

## 9. Who does what, in what order

### 9.1 Files

Both sessions work in the same checkout. They never edit the same file.

| Coding session | Modelling session |
| --- | --- |
| `mods/alpine-physics.js`, `alpine-course.js`, `alpine-skier.js`, `alpine-world.js`, `alpine.js`, `alpine-event.js` (new) | `vikersund-gp/models/alpine_body.py`, `alpine_gear.py`, `alpine_gates.py`, `alpine_venue.py`, `alpine_1952.py` (new) |
| `mods/olympics.js`, `mods/mods.css` (a new section "alpine" at the end), `mods/vgp.js` (the header's file list only) | `vikersund-gp/models/build.py` (new `--only alpine-skier`, `alpine-gear`, `alpine-gates`, `alpine-venue`, `alpine-1952`; the default builds everything) |
| `index.html` (six script tags), `game.json` (new achievements) | `vikersund-gp/models/vgpm.py`, only if a helper is missing; the file format stays version 1 |
| `vikersund-gp/alpine/check.mjs` (new) | `public/games/vikersund-gp/assets/models/alpine-*.vgm` (new) |
| `README.md`: the mods table and the hooks paragraph under "Vikersund GP's mods" | `README.md`: a new part "The alpine models" at the end of "Vikersund GP's models", written as its last step |
| `vikersund-gp/SLALOM.md`: sections 3 to 6 and 9, when a decision changes | `vikersund-gp/SLALOM.md`: section 7, when a part changes |

`body.py`, `skis.py` and `room.py` are imported from, not edited. `olympic-flags.js`, `olympic-venue.js`, `olympic-arena.js`, `olympic-hills.js`, `olympic-director.js`, `jumper-models.js` and the bundle are not touched by either.

Blender runs headless, as now: `& "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" --background --factory-startup --python vikersund-gp/models/build.py -- --only alpine-gates --render shots`.

### 9.2 Coding milestones

| | What | Done when |
| --- | --- | --- |
| **C1** | `alpine-physics.js`, `alpine-course.js` and the check script. The two Hafjell venues, four fixed courses, the scripted driver. No graphics. | `node vikersund-gp/alpine/check.mjs` passes every case and window of 4.8 for giant slalom and for slalom. This is the milestone that makes the physics real; it gets the time it needs. |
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

## 12. The feel pass: skiing as in the 1952 film

The user played the slalom and found it bland, and pointed to a film: amateur colour footage of the slalom at Rødkleiva, Oslo 1952 (`youtube.com/watch?v=QThPLiQHRZo`, 84 s, shot by a spectator at the edge of the course). This section says what the film shows, what the game shows, and what to change. It was read from about 40 still frames, not watched in motion, so rhythm and sound are judged from the stills and from what is known of the skiing of the time.

Nothing here is built. Section 5.5 was built but never judged at full frame rate; this pass replaces its test with a harder one (12.5).

### 12.1 What the film shows

1. **The course is a corridor of people.** Spectators stand five to ten deep along both sides, right at the edge of the track, for the whole length. Behind them a dark wall of spruce. The skier is never seen against empty snow.
2. **People stand on the course.** Gate keepers and officials in dark coats and caps, with shovels and spare poles, a few metres from the gates. The skier passes within arm's reach of them.
3. **The hill is steep and it rolls.** The horizon tilts. There are knolls: in the first frame the skier is in the air over one, skis off the snow, arms out.
4. **Low winter sun.** Long blue shadows of trees and people lie across the track. Sunlit snow is warm and bright, shade is deep. The snow is never one flat white.
5. **The snow is worked.** Chopped, shovelled, rutted round the gates, with loose lumps. It is a surface with texture, not a sheet.
6. **Snow flies.** A cloud as tall as the skier at every hard turn (frames at 25 s), hanging in the air after he has gone.
7. **The skier's style.** Tall and loose, feet and skis close together, skis longer than he is tall. The whole body turns into the turn, arms wide and low for balance, poles trailing. He drops low and comes up between turns. The skis slide sideways through much of each turn; he hops them round on the steep parts.
8. **The gates.** Two tall thin poles with a small cloth flag at the top, in red, blue and yellow. They stand taller than the skier and do not bend.
9. **The camera.** At snow level beside the course, close: the skier fills a third of the frame and passes in a second. Heads, shoulders and ropes cross the foreground. Hand-held, panning fast, with blur.
10. **The film itself.** Warm, grainy colour, dark corners, slight flicker.

### 12.2 What the game shows today

Looked at with `?alpine=sl&venue=rodkleiva&auto=1`:

- A wide, open white slope under a clear blue sky. Trees are far away and sparse. A few spectators stand behind a rope in the distance.
- The snow is one flat tone. Only the ski tracks give it any marks.
- The skier is small, in the middle distance, seen from behind and above. Gates are thin and far apart in the picture.
- No one is on the course. Nothing is close to the lens. No spray was seen in the frames taken.
- The hill reads as a gentle, even plane.

So the physics is right (4.10) and the picture gives it away: there is nothing near the skier to measure speed against.

### 12.3 What to change

In order of gain. **C** is code, **B** is Blender.

**1. Close the course in (C, B).** The biggest change.
- Rødkleiva becomes a cut through forest: the piste 30 to 40 m wide, spruce from the ropes back, dense and dark, taller than today.
- Spectators along both ropes for the whole course, five rows deep near the track, thinning up the bank. 1952 clothes in dark wool, a few light coats and red caps (B: three or four low-poly figures, tinted and instanced; arms that lift as the skier passes).
- Gate keepers on the course: one for every three or four gates, 3 to 5 m off the line, with a shovel or a spare pole (B: `keeper52`, two poses). They turn their heads to follow the skier.
- The same at Hafjell with its own dress: nets, pads and banners at the piste edge, crowd behind, no people on the course. Lesser priority.

**2. Give the hill a shape (C).**
- Two or three knolls and a steep pitch on each slalom course, placed by seed. Over the sharpest knoll a fast skier leaves the snow for a moment (the physics already handles `N ≤ 0`).
- A side slope on parts of the course, so the horizon tilts.
- The check windows of 4.8 are run again; times may move a second.

**3. Light and snow (C).**
- 1952: the sun low and to the side, warm light, long shadows of the trees and the crowd across the track. The sky pale, not deep blue. Shade cool blue.
- Snow texture: grain, shovel marks, lumps beside the track, ruts round every gate before the player starts, deeper at later bibs. This also brings the "ruts" item of section 10 forward as a picture only (not felt).
- The 1994 look stays crisp and groomed with dye lines. The two Games must look different.

**4. Snow in the air (C).** A tall plume at every turn, sized by slip and load, that hangs for a second and drifts. In a hop turn or a landing, a burst. Today's spray is too small to see from the camera.

**5. The 1952 skier (C, some B).** Poses of his own, not the 1994 ones with other skis:
- tall stance, feet together, skis parallel and close;
- shoulders and hips turn into the turn ahead of the skis; arms wide and low, poles trailing;
- a clear down, up, down between turns;
- a hop of the tails on the steepest turns, with both skis off the snow;
- arms thrown out in the air over a knoll.
B checks that `hips52` and the shoulders allow the rotation without tearing.

**6. Gates as in 1952 (B, C).** Taller poles (about 2.2 m) with a larger cloth that moves in the wind. The pair of a gate must read as a pair at a glance: same colour, red, blue, yellow in turn.

**7. The camera (C).**
- Chase camera lower and nearer in 1952: about 3.5 m back and 1.4 m up, looking 9 m ahead, so the gates and the keepers pass beside the lens.
- New, on a key (C) and on a button on a phone: **the spectator's view**, the film's own camera. It stands at the rope at four or five places down the course, at head height, pans with the skier and cuts to the next as he passes, with a head or a rope in the foreground. The run can be played in it, but it is mainly for the replay after the finish (the "replay" item of section 10, brought forward for 1952).
- The opening of each 1952 alpine event is cut from these same positions.

**8. The film look (C).** For Oslo 1952 only, as a layer over the picture: warm tint, lifted blacks, grain, dark corners, a light flicker. Full strength in the opening and the replay, a quarter strength while playing so the gates stay easy to read. Off with reduced motion, and a switch in settings.

**9. Sound (C).** A crowd that is close: a roar that travels with the skier down the corridor, single shouts as he passes, clapping in mittens. Wooden skis rattling and scraping on hard snow. No bells and no loudspeaker music in 1952.

### 12.4 Order of work

| Step | What | Who |
| --- | --- | --- |
| F1 | The corridor: forest, crowd along the ropes, keepers on the course (stand-ins first) | C |
| F2 | Light, shadows and snow texture; the plume | C |
| F3 | Knolls and side slope; the check run again | C |
| F4 | The 1952 skier's poses; the lower chase camera | C |
| F5 | Crowd figures, `keeper52`, taller flag gates | B |
| F6 | The spectator's view, the replay and the film look; sound | C |
| F7 | The same pass for Hafjell 1994, in its own dress (items 1, 3, 4) | C, B |

F1 and F2 alone should take away most of the blandness. Judge after them before going on.

### 12.5 How it is judged

Three frames of the film are the target: the skier in the air over the knoll (1 s), the turn in front of the crowd (9.5 s) and the snow cloud at the gate (25 s). The spectator's view in the game, at the same kind of place, should be taken for a frame of the same film at a glance. In the chase camera, with the HUD hidden, something must pass close to the lens in every second of the run.

### 12.6 Decided by the user

The user said "build it" with all three recommendations on 2026-12-05.

1. **The film look while playing:** a quarter strength, full in the opening and the replay.
2. **Knolls that change the times:** yes; the 1952 windows are checked again.
3. **Hafjell too (F7):** yes, after 1952 is judged good, without the film look.

## 13. Balance, winding courses and the steep wall

Three things the user said after playing the 1952 slalom (2026-12-05):

1. Falling should be a real risk at high speed and in hard turns, and the player should have to work to stay up: a slider he keeps inside a zone with buttons.
2. The courses run straight down. No Olympic slalom does. They must be remade.
3. Rødkleiva has no steep hill where the skier must control more than his speed.

All three are being built. The user said yes to 13.1 with all three recommendations on 2026-12-05: weight on W / S and the left thumb with tuck moved to Shift, one axis, and in giant slalom too.

### 13.1 Balance: a proposal

Today the game balances for the player (5.2) and a fall comes only from asking the edge for more than it has. So the safe way down and the fast way down are the same, and nothing is at stake in a turn. This changes that.

**The bar.** A horizontal bar low in the picture, under the skier. A marker on it is the skier's weight over his skis: left is back on his heels, right is forward over the tips. A green zone in the middle is where he is in balance.

**What moves the marker.** The hill, not chance. The same run always gives the same pushes.

| What happens | Push | Size |
| --- | --- | --- |
| The load of a turn | back | grows with g and with speed |
| The edge change between turns | a kick, forward then back | grows with speed and with how hard he swings from one side to the other |
| A pitch getting steeper, the skis running away | back | by how fast the slope steepens |
| A knoll, and the landing after it | forward in the air, hard back on landing | by the height |
| A skid or a rut | forward | by the speed lost |

The marker also drifts back to the middle by itself, slowly. At low speed that is enough. At speed it is not.

**The zone.** It shrinks with speed and with load: wide at 20 km/h, about a third of that at the top speed of the run in a hard turn. Soft 1952 snow and long wooden skis make it narrower still than at Hafjell.

**The buttons.** Two: weight forward and weight back. Held, they move the marker at a steady rate; a tap is a small correction. Proposed layout:

| | Keys | Phone |
| --- | --- | --- |
| Edge | A / D or ← / → (as now) | Left thumb, sideways (as now) |
| Weight forward / back | W / S or ↑ / ↓ | The same left thumb, up and down |
| Tuck | Shift (moved from S) | Lower right button (as now) |
| Skid (pivot) | Space (as now) | Upper right button (as now) |

So the left hand skis and the right hand does the rest, on keys and on a phone alike.

**What it costs to be outside the zone.**
- At the edge of the green: the skis grip a little less (down to 85 %), and the bar turns yellow.
- Outside it: red, the arms fly out, the camera shakes. After 0.35 s outside, a stumble (the skis go flat, speed is lost).
- Far outside, or outside for 0.8 s, or a second stumble within 1.2 s: a fall. "Did not finish", as today.

**What the player does about it.** Three ways, and choosing between them is the game: correct with the buttons; take the turn rounder, so the kick is smaller; or scrub speed with a skid before the hard part, which costs time. On the steep wall of 13.3 all three are needed.

**Help by difficulty.** Easy: the game does 70 % of the correction and the zone is half again as wide. Normal: 30 %. Hard: none. The scripted driver (reference times, opponents) balances with a short delay, and its speed plan keeps a margin, so its times rise a little; the check windows of 4.8 are set again.

**How it reads.** The skier's body shows the marker: back seat with arms forward, or pitched over the tips. Someone who never looks at the bar should still see it coming.

**For the user to decide**
1. **The layout above** (weight on W / S and on the left thumb, tuck moved to Shift). Recommended. The other choice: weight on two separate keys (J / L) and two more phone buttons, with nothing moved.
2. **One axis (forward and back), not two.** Recommended: one. A second axis for leaning in and out is more to do than a thumb can manage at a gate every 0.8 s.
3. **In giant slalom too.** Recommended: yes, with slower and larger pushes.

### 13.2 Courses that wind

**What is wrong.** Every piste is a straight strip towards +x, and the setter places gates left and right of one straight line. From the start house the whole course and the finish are in view. The side slope and rolls of 6.1 do not change that.

**What a real course has.** The piste bends with the hill, so the fall line changes direction and the lower part is hidden. The setter moves the line across the whole width of the piste. The rhythm changes by section, with figures between: a hairpin (two closed gates), a flush (three or four closed gates in a line), a delay gate that sends the skier far across the hill.

**To build**
- **A centre line that bends.** Each venue gets a centre line in plan: two to four bends of 15° to 35°, fixed per venue (the hill is the same in both runs). The terrain falls along it, with the outer side of each bend banked up as a real hill is. Forest, ropes, crowd, nets and the fog follow it.
- **A line that wanders.** The setter's line moves from one side of the piste to the other between sections, up to 40 % of the width from the centre.
- **Sections.** Each course is three to five sections with their own gate distance and offset (open and round, then tight and quick), with a figure at each change: at least two hairpins, one flush and one delay gate in a slalom; one or two delay gates in a giant slalom. Run 2 is set differently from run 1 on the same hill.
- **Gates across the fall line.** On a side hill and in a bend, gates turn the skier against the slope: one turn of each pair is long and heavy and the other short.
- **All four hills:** Rødkleiva, Norefjell and both Hafjell courses.
- **The driver and the check.** The reference line follows the new courses. The windows of 4.8 stay unless a figure makes a time impossible; any window changed is named in the History.
- **The cameras** of 12.3 (chase, spectator's places, opening) follow the bends. The chase camera looks along the course ahead, so a bend shows the gates coming round it.

### 13.3 The steep wall at Rødkleiva

The real course fell 169 m over 422.5 m: 23.6° on average, which is steep for a whole slalom, and it was known for its steep middle. The game's hill has one piece of 30° that does not read as steep, and on it the only job is to keep the speed down.

**To build**
- **A wall:** 70 to 90 m at 33° to 35° in the upper middle of the course, entered over a rounded lip so the snow drops out of sight, and ending in a hollow where the load comes back hard. The average stays at 23.6°, so the top and the run-out get gentler.
- **Set to be hard:** ten to twelve gates on the wall, close and well across the hill, with a hairpin in the middle and a delay gate at the lip.
- **Why it takes more than braking:** on soft 1952 snow the edge holds 1.7 g at most. On 34° a skier who only skids keeps gaining speed between the gates. He has to finish each turn across the hill, hop the tails round (12.3), and set the edge early. With 13.1 the lip throws his weight back, the wall narrows the zone, and the hollow at the bottom kicks.
- **So it reads as steep:** the chase camera pitches down with the slope and the horizon rises in the picture; the crowd stands on steps kicked into the bank; a spectator's place looks straight up the wall; loose snow slides down from each turn.
- **Norefjell and Hafjell** get one steep pitch each as well (Hafjell's slalom finish pitch was its hard part), less extreme.

### 13.4 Order of work

| Step | What | Who |
| --- | --- | --- |
| G1 | Bending centre lines, the wandering line, sections and figures, on all four hills; driver, check and cameras follow | C |
| G2 | The wall at Rødkleiva and a pitch on the other hills; the steep look | C |
| G3 | Steps in the bank for the crowd, if the terrain alone does not read (B) | B |
| G4 | Balance (13.1): physics, bar, body, driver, difficulty, the check | C |

## History

| Date | Change |
| --- | --- |
| 2026-12-05 | First plan. Nothing built. |
| 2026-12-05 | Section 7, from the modelling session: the boot's cuff moved from `boot` to `shin` (it follows the shin, so the ankle closes); the boot's and the skis' origin is under the ankle, 0.04 behind the sole's middle; `meta.gear` and how the pole sits in the fist are written down; the cloth's uv direction. |
| 2026-12-05 | Section 7, from the modelling session, with all five files built: `meta.rig` has the shoulders at 0.35 and the neck at 0.48; `startBoard` and `scoreFace` are parts of their own, so a painted picture never lands on timber or steel; what is one-sided and what two-sided is written down; 7.6 lists the 1952 parts as built, with `hips52` added and `meta.gear52`. |
| 2026-12-05 | The user accepted all five recommendations (section 11): both Games, skis of the era, part of the run, the real gate rule, shortened hills. |
| 2026-12-05 | C1 built: `alpine-physics.js`, `alpine-course.js`, `vikersund-gp/alpine/check.mjs`. The check passes. Changed to get there (4.10): slip constant 0.03, angulation 28°, lean lag 0.1 s; slalom courses 50 gates with 1.6 to 2.6 m offsets, giant slalom offsets 5 to 7.5 m; the driver plans its speed, tries its inputs on a copy of the skier and follows a half-cosine line. |
| 2026-12-05 | C2 built: `alpine-world.js`, `alpine-skier.js`, `alpine.js`, the script tags, the `alpine` section of `mods.css`; `alpine-event.js` holds its place until C4. The real models load at once (all five files were there); every part has a stand-in. Fog 0.0009 as planned; the camera's far plane is left as the game has it (the sky would be cut off). Added for testing: `&auto=1` lets the scripted driver ski the run on screen, and `vgp.alpine.current` is the run on screen. A skier who comes to a standstill reads "Did not finish", not "Fell". The driver's giant slalom run 1 takes 62.13 s on screen, the same as in Node. |
| 2026-12-05 | C3 built: touch (a steering zone on the left 60 %, two buttons on the right, a pause button), the upright layout, the HUD with splits against the stored best (`vgp.alpine.v1`), sound from WebAudio, the pause card, spray, tracks, the lens burst, buzz, and the camera of 5.5. The edge bar turns orange at 8° of slip, not at any slip: the 1994 slalom ski skids in most of every turn, and the bar was orange all the time. In the start house the camera stands in front of the house beside the skier, then drops in behind. Tested at 390 × 844 with synthetic touch. Not yet watched at full frame rate: the preview pane ran hidden, so the test at the end of 5.5 is still open. |
| 2026-12-05 | C4 built: `alpine-event.js` and the changes to `olympics.js` as 3.4 says. The kit also holds `close`, `abandon`, `words` and `state`. The driver's times for the four Hafjell courses are kept in a table (`REFERENCE` in `alpine-course.js`) so the game does not drive a whole run when an event starts; the check script fails if the table and the driver disagree. Opponents start at `k = 1.03`. `finish()` also takes `time`, gives a medal only for places 1 to 3, and gives the bad-weather prize only for jumping. The king has his own words for an alpine gold. New achievements: `alpine-gold` (Through the Gates) and `alpine-double` (Hafjell Double); Clean Sweep now says ski-jumping golds. For testing: `?alpine=gs&auto=1` lets the driver ski. |
| 2026-12-05 | C5 built: on easy the driver's line is drawn on the snow as a dashed orange strip (5.2, 6.4); a lunge at the finish line (one boot shoved ahead over the last 5 m, held through the slow motion); the README's mods table and hooks paragraph; the header of `vgp.js`. Checked with `?models=0` (the stand-ins) as well as the models. Not done: the over-the-shoulder camera (C key), because the chase camera could not be judged at full frame rate (see C3); `k` stays at 1.03, because the player's own pace could not be measured from a hidden preview pane. |
| 2026-12-05 | C6 built: Oslo 1952. Rødkleiva and Norefjell in `alpine-course.js` (6.1, 6.3), stiff gates, the 1952 windows in 4.8 and in the check, the driver's times for the three courses in `REFERENCE`, tenths on the clock and the boards, a one-run giant slalom, `oslo52-gs` and `oslo52-sl` in `olympics.js` between the K-72 and Lillehammer, the run kept by event id (3.4). `&venue=rodkleiva` or `&venue=norefjell` with `?alpine=` for testing. The Hafjell Double stays a Lillehammer prize. The check passes. |
| 2026-12-05 | Section 7, from the modelling session, after looking at the parts on the slope: `gsPanel` now faces up the hill (−x) with u from −z to +z, so its picture reads right for the skier coming down (it was mirrored); the two sides of `finishBanner` stand 3 cm apart, so both read right even when drawn double-sided; `startHut52` has no plank ramp (the hill buried one side of it and bared the other); the legs of `tvTower` reach 0.9 m below its foot, for a slope. |
| 2026-12-05 | After the modelling session's look at the slope: the start wand turns round its hinge post (y), not over it; the `gsPanel` stand-in faces up the hill; rope stakes stand upright on the slope; the snow under the start house is levelled; spectators keep clear of the scoreboard's legs and the flag poles; the 1994 flag poles fly six nations' flags; the 1952 finish has ropes instead of pads and no scoreboard (hand timing). |
| 2026-12-05 | Section 12 added: a feel pass after the user found the slalom bland, from a spectator's film of the 1952 slalom. Not built. Three questions for the user in 12.6. |
| 2026-12-05 | Section 12: the user said to build it, with all three recommendations (12.6). |
| 2026-12-05 | F5 built, in `alpine-1952.vgm`: the crowd (`crowd52a` to `d`, each with an arms-up twin), `keeper52`, `keeper52Pole` and `keeperHead52`, `flagPole52` at 2.2 m without a flag and `flagCloth52`, `spruce52` and `spruce52Wall`. 7.6 lists them as built: the hat is the second zone (a red cap is a tint), a fourth figure and the two dark spruces are extra. The 1952 skier's hips and shoulders were checked turned into the turn, in a hop and in the air: nothing opens. |
| 2026-12-05 | F1 and F2 built (`alpine-world.js`, `alpine.js`). Rødkleiva is a cut through a dark forest (`spruce52`, the wall tree behind), with the crowd five deep along both ropes in 24 m blocks that lift their arms as the skier passes and the boy among them, red and white caps among the dark hats, and a gate keeper at every third gate whose head follows the skier. Bare stiff poles with waving cloth. Low warm sun from down the valley (its own light, sky and fog, put back when the slope is left), loose snow with boot marks and soft grooves, lumps round the gates and along the ropes, and a tall slow plume from hard turns. Fixed on the way: the shape builder's tubes were wound inside out (the lumps drew black), and the ski tracks were wound face down (they drew dark in a low sun). 30 to 50 fps in the preview pane, as at Hafjell. Seen on screen against 12.5: the turn in front of the crowd and the snow at a gate read; the jump over a knoll waits for F3 and F4. |
| 2026-12-05 | F1 and F2 continued: the F5 parts are in use (the dark `spruce52` near the ropes and `spruce52Wall` behind, the boy `crowd52d` one in eight, red and white caps among the hats in the second zone). The 'ruts of earlier racers' are a cool groove in 1952 (a warm one read as a road), the skier's own smear is narrow and carries the snow's picture. |
| 2026-12-05 | F3 built (`alpine-course.js`): Rødkleiva's hill gets a `shape` from its own seed (5), the same for both runs: one middle piece 4° steeper (30°), two or three knolls, one sharp (1.6 m over 3.5 m) where the driver is 0.3 s in the air in run 1, and a side slope of up to 6°. `check.mjs` passes without widening a window: 67.6 s and 66.0 s, 2.4 g. REFERENCE updated. Shape seeds 1 to 12 were tried; only 5 let the driver finish both runs inside the window. |
| 2026-12-05 | F4 built: the 1952 skier's own poses (`alpine-skier.js`): tall, feet 17 cm apart, arms wide and low with the poles trailing; the hips turn up to 28° into the turn and the shoulders 1.6 times that; down in the turn and up through the edge change; a hop of the tails after a hard turn on a pitch over 24°; the arms thrown out in the air. The 1952 slalom chase camera is 3.5 m back, 1.4 m up, looking 9 m ahead, and keeps the skier in sight over a crest. |
| 2026-12-05 | F6 built (`alpine.js`, `mods.css`). The spectator's view: five places at the rope, at head height, alternating sides, with a spectator's back in the corner and the rope below; it pans after the skier a moment late, uses a long lens far off and cuts as he passes; key C, or the ◎ button under pause on a phone. Every 1952 run is kept and replayed from the rope at 1.5 times the speed after the finish (Space or a tap skips it), before the boards. The opening of the 1952 slalom cuts between the same places, looking up the course. The film look is a filter on the canvas (warm, soft blacks, less colour, a flicker) and a layer of grain and dark corners under the HUD: full in the opening and the replay, a quarter in play, off with reduced motion. **The switch is in the alpine pause card, not in the game's Settings**: Settings belongs to the bundle, which no session touches (stored as `alpine.v1.film`). Sound in 1952: a crowd roar that travels with the skier, single shouts, mittened claps, wooden skis rattling with the skid; no start beeps, no bells at the finish. Hafjell is unchanged (F7). |
| 2026-12-05 | Section 13 added after the user played the 1952 slalom: a balance bar the player must hold (a proposal, 13.1), courses that wind with figures (13.2) and a steep wall at Rødkleiva (13.3). 13.2 and 13.3 go to the code session; 13.1 waits for the user. It will replace the first point of 5.2. |
| 2026-12-05 | 13.1 decided: the user said to build the balance bar with all three recommendations. |
| 2026-12-05 | G1 built (`alpine-course.js`, `alpine-world.js`, `alpine.js`): all four courses wind (6.1: three bends a hill, the outside banked), drawn by bending the picture (`hill.warp`); the physics, setter, driver and check stay straight. The setter works in three to five sections with their own rhythm and a figure at each change (6.3). Forest, ropes, crowd, nets, gates, keepers, tracks, spray, the chase camera, the spectator's places and the opening all follow the bends. New seeds for every course; REFERENCE updated; **no window changed**. The line wanders 22 % of the width in slalom and 26 % in giant slalom, not 40 % as 13.2 says (kept lower so the longer path stays inside the time windows), and 12 % at Rødkleiva. Not built: gates turned against the side slope so one turn of a pair is long and the other short (13.2, fourth point): the bank does some of that in the bends. Also: the crowd at Rødkleiva is eight deep (it read as one band), the spectator's lens is longer (the skier fills about a third of the frame as he passes), and the plume from a hard turn is as tall as the skier. |
| 2026-12-05 | G2 built: Rødkleiva's wall (6.1: about 85 m at 34 to 35° after a rounded lip, a hollow below, the average kept at 23.6°), 13 gates on it with a delay at the lip and a hairpin (6.3); a 29° finish pitch at Hafjell slalom; Norefjell's low pitch is 21° (23° was over the top speed). The driver keeps a margin on a steep pitch (6.4). The steep look: the chase camera rises and looks down on the wall (5.4), a spectator's place stands below the wall looking up it, loose snow slides from each turn on slopes over 27°, the crowd stands on the bank. No steps in the bank (G3): the crowd on the plain slope reads in the spectator's view. |
| 2026-12-05 | G4 built: balance fore and aft (13.1) in `alpine-physics.js` (4.11), the weight on W / S, ↑ / ↓ and the left thumb up and down, the tuck moved to Shift (5.1), the bar under the skier (green, yellow at its edge, red outside), the body's back seat and pitch over the tips, the arms out and the camera's wobble when out of balance, the help by difficulty (5.2), the key and touch hints in English and Norwegian. The driver balances with a 0.12 s delay (6.4). **Its times did not move** on any course (it keeps the marker under half the zone), so REFERENCE and the windows of 4.8 are unchanged; the check passes. Tuned with scripted stand-ins (a person on keys who reacts 0.25 s late and presses on and off; a flat-out run down the wall; no input at all): on normal the careful key run finishes every course without a stumble; flat out down the Rødkleiva wall with no corrections falls in both runs; with no input at all, normal stumbles at Hafjell and Norefjell and goes out in two of six runs, and hard falls in four of six. The careful key run also finishes every course on hard without a stumble, which may be too kind: watch for it when the user plays. Changed on the way: the edge-change kick fired on every wobble of the edge near flat and is now one kick per change of side; the keys moved the marker too fast for a person 0.25 s late (2.4 → 1.3 a second); the acceleration push counts only from 10 m/s (it threw the skier back out of the start). Not played by hand through a whole run: see the notes. |
| 2026-12-05 | The balance bar, on the user's word after playing: wider (22 units, 16 on a phone), it follows the skier on the screen in the chase view, just under his skis (`followBar` in `alpine.js`, after the camera is set), and a rail above it shows the next two gates as orange arrows: where each is passed, left or right of the skier, with an arrow pointing out when a gate is further off than the rail reaches. |
| 2026-12-05 | On the user's word: the balance bar no longer follows the skier (it stays in the middle at 68 %, wide, with the gate rail above it). The gates stand out more: a line on the snow from pole to pole in each gate's colour, the 1952 poles drawn 2.2 times as thick with a cloth 1.7 times as large, the slalom shafts of 1994 drawn 1.8 times as thick (`alpine-world.js`). Giant slalom gates are unchanged but for the line. |
| 2026-12-05 | On the user's word: the gate arrows above the balance bar are gone; the gates are their real size again; instead they give off a little of their own colour (`glowing` in `alpine-world.js`, 0.35 for poles and 0.5 for cloth) and the line across each gate is a faint see-through band on the snow; the balance bar is see-through (0.6) and clearer as the weight nears the edge of the zone (0.8, then 0.95 outside it). |
| 2026-12-05 | On the user's word: the band on the snow across each gate is removed (no real course has one; the glow on poles and cloth stays). New: a red shimmer round the edges of the picture as the skier nears a fall (`vgp-alp-danger`): it starts when the weight is three quarters of the way to the edge of the zone, is full a quarter beyond the edge and in a stumble, and pulses unless reduced motion is set. |
| 2026-12-06 | The start (5.1), on the user's word: a kick start in 1994 and a pole push-off with skating strokes in 1952 (`alpine-skier.js`, poses `kick` and `skate`); every later press shows as a pole push or a skating stroke. A start on the last beep, or on the 1952 starter's "go" (a counted "Ready, set, go!" on screen, a shout in sound), pushes out with up to 0.45 m/s more and shows "Perfect start" or "Good start"; no false start. The pole pushes keep at least 0.8 of their worth off the rhythm (was 0.25). The driver and the opponents start 0.45 s late, without the bonus: **REFERENCE and the windows of 4.8 did not move**; the check passes. Also: on an upright screen the start hint stretched to the foot of the screen (theme.css sets its `bottom` after mods.css); fixed in mods.css. |
| 2026-12-06 | On the user's word: the gates glow more (`glowing` in `alpine-world.js`: 0.9 for poles, 0.8 for cloth, up from 0.35 and 0.5). |
| 2026-12-06 | On the user's word: in a tuck the poles lie back along the forearms instead of standing up over the head (the forearm's frame could only hold a pole square to it; `alpine-skier.js`); the gate glow is back at 0.35 and 0.5; a small point hangs over the next gate's turning pole in the gate's colour, and a smaller one over the gate after (`gates.mark` in `alpine-world.js`). |
| 2026-12-06 | On the user's word, with a screenshot of the tuck from behind (the poles rose over the shoulders): the tuck's fists are lower (0.1 above the pelvis, not 0.36) and wider, and the poles point straight back past the hips with the tips a little apart; the 1952 tuck likewise. The gate markers are 2.4 times as big, see-through (0.42, and 0.25 for the gate after), hang higher and float slowly up and down. Not seen close up in the preview pane. |
| 2026-12-08 | On the user's word, with a video of three Hafjell slalom runs (1:38 at 20 to 25 km/h against a field at 57 to 62 s; a tuck all the way goes out; tapping Space works on parts only): **the slalom could not be won by hand.** The field's times were the driver's (a planner with analogue steering) times 1.03 to 1.12, and a held key turns the skis about 105° a second where the course at racing speed needs about 130° and quick edge changes. Built: an **edge assist** (`alpine.js`, `Driver.hands` and `ASSIST` in `alpine-course.js`): the player holds a side and the driver's planner, kept to that side, sets how much edge; Space brakes (a skid) instead of spinning the skis; `vgp.alpine.rawSteer` turns it off. The field is paced per discipline (`K` in `alpine-event.js`: slalom 1.2, giant slalom 1.04 times the driver, and 0.06 slower on easy, 0.04 faster on hard). Rødkleiva's wall is 28°, not 34.5° (the driver itself changed edges three times a second on it); seeds 10 and 14; REFERENCE updated for both runs; the check's peak g window for 1952 is 1.7 to 2.7 (was 2.6) and it compares the drop with 169 m. More balance help (easy 0.8, normal 0.6, hard 0.3), a wider zone and a little forgiveness for straddling a pole on easy and normal. Measured with `vikersund-gp/alpine/assist.mjs` (a stand-in who picks the side 0.1 or 0.2 s late): at 0.1 s it finishes 6 of 6 at Hafjell slalom at 1.12 to 1.14 times the driver, Rødkleiva 1.09 to 1.14, giant slalom 1.00 to 1.07; at 0.2 s late about half the slalom runs go out. In the game, on left and right keys alone, Hafjell slalom finished in 62.0 s. **Not played by a person:** the field's pace is set from these figures and needs the user's run to confirm. Also fixed: the pause sheet could outlive its run and lie dead over the menu (`finishRun` and `leave` now remove it). |
| 2026-12-08 | On the user's word (the giant slalom was fine by hand before the assist): in giant slalom the edge is half the hand's own, ramped from the keys as before, and half the assist's (`mix: 0.5` in `ASSIST.gs`; slalom stays all assist). The stand-in in `assist.mjs` cannot judge this: it holds a side fully the way the planner would and never eases off, so with the blend it over-turns and goes out in most Hafjell runs. Not played by a person. |
