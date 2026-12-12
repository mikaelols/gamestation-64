# The skating models: Bislett stadion, Oslo 1952

What the model files for the speed skating hold, for whoever loads them in `mods/skate-world.js`. Four files in `public/games/vikersund-gp/assets/models/`, made by four scripts here, plus one picture.

| File | Script | Triangles | Size |
| --- | --- | --- | --- |
| `skate-skater.vgm` | `skate_body.py` | 4,516 | 66 kB |
| `skate-people.vgm` | `skate_people.py` | 3,104 | 86 kB |
| `skate-venue.vgm` | `skate_venue.py` | 8,032 | 234 kB |
| `skate-city.vgm` | `skate_city.py` | 3,628 | 120 kB |
| `assets/oslo1952-flame.webp` | (from the owner's film of a flame) | | 369 kB |

Build: the command in `vikersund-gp/README.md`, "The models". `--only skate-skater` (or `skate-people`, `skate-venue`, `skate-city`) builds one. `--render <folder>` saves check pictures: `skater-*.png` (every part, and the poses), `people-*.png`, and `bislett-*.png`, which are taken from the game's own camera places (`SHOTS` in `skate_venue.py`). Build with `--only skate-city --render` to get the `bislett-*` pictures with the town in them.

**Reading them.** They are ordinary `.vgm` files: `vgp.modelFile.load('./assets/models/skate-venue.vgm')` gives `{ parts, meta }`, as for the alpine files. Every part name starts with `sk`, so none clashes with an alpine part if they share a table. Colour is in the corners as in the alpine files: `zone` 0 is `paint` (a shade to multiply onto the first colour), 2 is `second` (the same for the second colour), 1 is `solid` (the colour itself). Only the skater uses `paint` and `second`; everything else is `solid`.

## 1. The skater (`skate-skater.vgm`)

The alpine skier's rules and the alpine skier's rig: each part in its own frame (metres, +x forward, +y up along the bone, +z to his right), its origin the joint it turns on, a limb hanging down to −y, limbs and the skate modelled for the right side (mirror them for the left with `W.mirrored`), a ball at every joint.

| Part | Origin | What | Triangles |
| --- | --- | --- | --- |
| `skHips` | between the hip joints | tights | 540 |
| `skChest` | the waist | knitted sweater with a roll neck | 864 |
| `skHead` | the neck | face, a knitted cap over the ears | 940 |
| `skUpperArm` | the shoulder | sleeve | 300 |
| `skForeArm` | the elbow | sleeve, ribbed cuff, a mitten (palm towards the body, thumb forward) | 380 |
| `skThigh` | the hip | tights | 432 |
| `skShin` | the knee | tights, a wool sock rolled at the ankle | 408 |
| `skSkate` | **on the ice**, under the ankle | low black boot, long fixed blade in its tube, three cups | 652 |

`meta.skateRig` (the same keys as `meta.rig` of the alpine skier, so the same skeleton code fits):

```
hip [0, 0, 0.09]        the right hip joint, from the hips' origin
waist [0, 0.14, 0]      the chest's origin, from the hips' origin
neck [0, 0.48, 0]       the head's origin, from the waist
shoulder [0, 0.35, 0.19]  the right shoulder, from the waist
upperArm 0.30, foreArm 0.27, thigh 0.44, shin 0.42   bone lengths
ankle 0.162             the ankle joint over the skate's origin (the ice)
sole 0.052              the boot's sole over the ice
blade [-0.15, 0.305]    the blade's tail and tip along x, from under the ankle
hand [0.004, -0.335, 0] the middle of the mitten, from the elbow
```

Standing straight, the hips' origin is 1.02 m over the ice and the top of the cap 1.84 m.

**Colours from code.** `paint` is the suit: the sweater in full, the tights the same colour at 0.56 of its brightness (dark wool). `second` is the cap. Mittens, socks, boots, skin and steel are `solid`. The tights are parts of their own (`skHips`, `skThigh`, `skShin`), so to give the legs a colour of their own (the code's `legs`), give those three another first colour. In the check pictures the first colour is shown red and the second blue.

**Posing.** `POSES` and `pose()` in `skate_body.py` are a small copy of a rig that poses him as the code must: the pelvis placed and turned (lean, turn, bend), the chest on it, the head on the chest, each skate put on the ice (place, edge angle, turn) and the leg solved from hip to ankle with the knee forward, each arm from the shoulder (forward, out, twist, elbow). The five poses there are worth copying as starting numbers:

- `glide`: the deep crouch on both skates. Pelvis 0.74 over the ice and 0.2 behind the skates, bent 50°, the chest 26° more, the head nodded up 52°.
- `push`: the same crouch, one skate 0.72 out to the side and 0.3 back, on its inside edge (34°), its toe turned out 22°.
- Arms on the back: upper arm 28° back, 6° out, **twisted 82°**, elbow 108°. The twist is what folds the forearm in across the back.
- `sprint`: one arm 95° forward with the elbow at 70°, the other 38° back.
- `turn`: the whole body leant 24° to the inside, both skates on that edge, the outside leg crossing over.

The oval in `skate-world.js` is skated clockwise seen from above (the inside of the turn is on the skater's right, +z); real ovals are skated the other way. The skater is symmetric, so either works.

## 2. People and props (`skate-people.vgm`)

A figure faces +x; its origin is on the ground between its heels; +z is its right. All `solid`.

| Part | Size (x, y, z) | What | Triangles |
| --- | --- | --- | --- |
| `skStarter` | 0.35 × 2.20 × 0.67 | long dark coat, felt hat, right arm straight up with the pistol | 449 |
| `skLapMan` | 0.52 × 2.74 × 1.20 | coat and cloth cap; holds the board on its pole in both hands | 461 |
| `skLapBoard` | 1.12 × 0.70, at x 0.304 | the board's face, **a picture the code paints** (uv) | 2 |
| `skBellMan` | 0.35 × 1.80 × 0.54 | coat, scarf, felt hat; **no right arm** | 361 |
| `skBellArm` | origin: the shoulder | his right arm hanging down, a brass hand bell in the fist | 136 |
| `skPrincess` | 0.42 × 1.73 × 0.56 | Princess Ragnhild: long dark blue coat, fur collar, round fur hat | 409 |
| `skPodium` | 1.35 × 0.80 × 4.86 | three steps of pine boards, the numbers painted on the front | 780 |
| `skFlagPole` | 9.15 tall | white pole, gilt knob, a concrete block with snow on | 68 |
| `skFlagCloth` | 1.8 × 1.2 | a flag, flat, 6 × 4 squares, **a picture the code paints** (uv) | 48 |
| `skFlameTower` | 3.7 × 12.7 × 3.7 | stepped plinth, a square pillar that narrows upwards, a bronze bowl | 246 |
| `skFlame` | 2.2 × 2.6 × 2.2 | a flame of five tongues, modelled | 140 |
| `skFlameCard` | 3.4 × 3.4, crossed | two upright squares for the filmed flame (uv) | 4 |

`meta.skatePeople`:

- `muzzle [0.115, 2.2, 0.3]`: the pistol's muzzle on `skStarter`. The smoke starts here.
- `board [2.0, 2.7, 0.56, 0.316]`: `skLapBoard` from y 2.0 to 2.7, half width 0.56, in front of the man at x 0.316. Put it down on the same spot and with the same turn as `skLapMan`. It faces +x. u runs from the reader's left to his right, v up; the picture is 1.6 : 1, as the canvas the code has (256 × 160).
- `bellShoulder [0, 1.385, 0.205]`: where `skBellArm` goes on `skBellMan`. It hangs straight down. To ring, turn it about z (forward and up, about 70°) and shake it. `bell [0.045, -0.82, 0.02]` is the bell's mouth, from the shoulder. If the code wants one man for board and bell, leave `skBellMan` out and hang the arm on nothing: the lap man has both hands on his pole.
- `podium`: `steps` gives, for place 1, 2 and 3, where to stand a medallist: `[x, y, z]` = `[0, 0.8, 0]`, `[0, 0.55, 1.6]`, `[0, 0.35, -1.6]`. The front (with the numbers) is +x; the second stands on the winner's right. A step is 1.6 wide (z) and 1.3 deep (x), so two who share it stand at z ± 0.38. The steps in the code today are 2.2 apart and 1.0 / 0.7 / 0.45 high: use these numbers instead.
- `flagPole`: `height 9.0`, `top 8.75` (where the cloth's top corner is when the flag is up), `cloth [1.8, 1.2]`. `skFlagCloth`'s origin is its top corner at the pole; it hangs down to −y and flies to +z, and faces +x. u runs from the pole outwards, v up. Draw it with both sides.
- `flame`: `at [0, 12.4, 0]` is where the flame stands on `skFlameTower`; `rim 12.7` the bowl's edge; `height 2.6` the modelled flame; `card 3.4` and `sheet` for the filmed one.

**The flame, filmed.** The owner supplied a film of a flame in a bowl. `assets/oslo1952-flame.webp` is 64 pictures of it, 8 across and 8 down, each 256 × 256, on black, 12 a second (5.3 s), the last eight fading into the start so it loops. Draw `skFlameCard` at `flame.at` with this picture, added to what is behind it (`blending: AdditiveBlending`, `depthWrite: false`, both sides, no fog, unlit): `map.repeat.set(1/8, 1/8)`, and for picture `i` (0 to 63, row by row from the top) `map.offset.set((i % 8) / 8, 1 - (Math.floor(i / 8) + 1) / 8)`. The part's own texture coordinates cover the whole picture, 0 to 1. `skFlame` is the modelled flame, for when the picture does not load or for machines that should not blend: draw it unlit, and stretch it a little in y for a flicker. Use one or the other.

## 3. The stadium (`skate-venue.vgm`)

Every part is in the **world's frame**: add it at (0, 0, 0), no turn. That frame is the oval's in `skate-world.js`: straights along x from −50 to 50 at z = −28 (home) and z = 28 (back), turns of radius 28 round (50, 0) and (−50, 0), the ice at y = 0. `at(p, d)` in `skate_venue.py` is the code's `at`: `p` the phase (0 at the finish line at (50, −28), turn 1, back straight, turn 2, home straight), `d` the offset outwards from the centre line. Nothing in the file comes nearer the ice than d = 4.9; the ice, its lines and its snowbanks stay the code's.

The layout (from the photographs): the **roofed stand along the home straight** (z < 0), **open terraces along the back straight** with a small roofed stand mid-way, the **corner building round turn 1** (x > 0; its middle front faces +x), **open terraces and the speaker's pavilion round turn 2**. Looking down the ice from the corner building, the roofed stand is on the right, as in photographs 5 and 6.

The bowl in section, the same all the way round (`meta.skateVenue.bowl`):

| d (m from the centre line) | y | What |
| --- | --- | --- |
| 4.9 to 8.6 | 0 | trodden snow round the ice |
| 8.6 | 0 to 1.1 | the wall in front of the crowd, snow on top |
| 8.95 to 30.6 | 1.1 to 9.6 | the terraces (21°) |
| 30.6 to 33.0 | 9.6 | the walk along the top |
| 33.0 to 33.5 | to 10.7 | the parapet and the outer wall, plain, down to the street (12.6 behind the roofed stand) |

| Part | What | Triangles |
| --- | --- | --- |
| `skTerraces` | the snow round the ice, the front wall, the bare terraces, the walk, parapet and outer wall. Needed always | 844 |
| `skCrowd` | the crowd on the terraces: a sheet over the heads, all the way round. **A picture the code paints** | 348 |
| `skCrowdRim` | a row of people standing along the top, and along the corner building's parapet: upright sheets with two sides. **A picture the code paints** | 260 |
| `skRoofs` | the long stand's roof with 34 ribs, its 11 columns, end walls, the windows and doors of its back; the small roofed stand opposite (roof, posts, a walled box in the crowd) | 1,030 |
| `skBuilding` | the corner building: seven straight fronts of pale concrete, 18.1 m each, 10.7 m high; entrances between square columns in the three middle fronts, gates in the others, a band of six large windows upstairs on every front, snow on sills, ledges and parapet, the flat roof | 1,426 |
| `skRings` | the five Olympic rings on the wall over the windows of the middle front, 4.3 m across | 640 |
| `skLettering` | "DE VI. OLYMPISKE VINTERLEKER, 1952" under those windows, 12.6 m wide, letters of dark metal | 386 |
| `skPavilion` | the speaker's pavilion in the crowd at the far end | 78 |
| `skMasts` | eight floodlight masts, 30 m, just outside the outer wall, four along each straight | 256 |
| `skMastLamps` | their lamps' faces (to draw unlit and bright when the light is `dusk`) | 128 |
| `skLamps` | eleven lamp posts along the top of turn 1 | 308 |
| `skLampGlobes` | their round globes (unlit and bright at dusk) | 528 |
| `skFlags` | twelve Norwegian flags on poles, eight on the rim and four on the corner building, frozen in a light wind | 1,800 |

**The crowd's picture.** `skCrowd` and `skCrowdRim` are white with texture coordinates; without a picture they are white sheets, so give them one (the code's `crowdCanvas` will do) or leave them out. The picture lies once on each of 22 bays (`meta.skateVenue.bays`, as phases: six to a turn, five to a straight, about 20 m at the front), u from left to right as seen from the ice. On `skCrowd`, v runs from the front row (0) to the back row (1), about 55 rows deep; the lowest 0.08 is upright behind the wall (the front row's coats), the rest lies on the slope. On `skCrowdRim` the picture is one row of people, feet (v = 0) to hats (1), 1.75 m; its back shows the same picture mirrored. For real figures near the ice, the first rows can be the alpine files' `crowd52a` to `crowd52d` stood on the terraces: a row at offset d stands at y = 1.1 + (d − 8.95) × 0.3926.

**To leave out on a weak machine**, in this order: `skFlags`, `skLampGlobes` and `skLamps`, `skLettering`, `skMastLamps` and `skMasts`, `skCrowdRim`, `skRings`, `skPavilion`. Keep `skTerraces`, `skCrowd`, `skRoofs` and `skBuilding`.

`meta.skateVenue` also has: `stand.roof [17, 15, 35, 12.8]` (the roof's top at its front edge d = 17, y = 15.0, and its back d = 35, y = 12.8); `building` (`centre [50, 0]`, `fronts` the seven fronts' directions in degrees from +x, `dist 68.9` their distance from the centre, `width 18.14`, `top 10.7`, `rings [118.9, 8.72, 0]`, `sign [118.9, 4.4, 0]`); `pavilion [-99, 5.8, 0]`; `masts` (their tops); `lamps` (the globes' middles: put a point light or a glow here at dusk); `flameAt [-84.6, 0, 0]` (a free spot for `skFlameTower` between the ice and the crowd at the far end); `outsideShot`.

**Cameras.** Checked from the code's own places:

- The race camera low behind the skater: the crowd fills the view to the rim, the roofs of the town stand over it. Fine on both straights and both turns.
- Ceremony (`[10, 4, 14]` towards `[-14, 2, 0]`) and closing (`[60, 12, 30]` towards `[-86, 16, 0]`): fine. The closing's tower at x = −86 now stands 1.4 m into the front wall: use `flameAt`.
- Intro, inside: the start `[-95, 22, -50]` is fine. The end `[-30, 26, -62]` now hangs just over the long stand's roof, with its ribs in the foreground: lift it to y = 30 or pull it in to z = −40.
- Intro, outside: the old shot looked at a front along z = −82 that is gone (the roofed stand's plain back is there now). The stadium's face is the corner building: `outsideShot` is `from [139, 3.6, -27]`, `look [118.5, 6.4, 2]`, `fov 50`, a walk-up from the street with the rings and the lettering in view. `[168, 2.2, 3]` towards `[118.5, 7, 0]` at fov 40 is the same front square on, from the street that leads away from it; `[152, 24, -30]` towards `[100, 4, 0]` at fov 50 is photograph 3's view from a window across the street.
- The second part of the closing looks at an emblem board at `[0, 17, -60]`: that is inside the roofed stand's roof now. Over the roof's front edge it fits at `[0, 22, -45]`.

The code's own bowl goes when these parts come in: its terrace strips, rim, roof box and posts, the rim's flags, the front on z = −82 with its queue, the street and the nine painted fronts.

## 4. The town (`skate-city.vgm`)

World's frame, as the stadium.

| Part | What | Triangles |
| --- | --- | --- |
| `skCity` | 27 apartment blocks of four and five storeys in a ring (along z = ±80, round turn 2 at 80 m from its centre, round turn 1 at 92 m), flat roofs or hipped roofs under snow, chimneys; and the trodden snow of the streets from the outer wall out to d = 62 | 1,408 |
| `skCityWindows` | the dark windows, and shop fronts, on the fronts that face the stadium | 1,696 |
| `skCityLit` | the windows with the lamp on (about one in four): draw unlit at dusk | 524 |

A street is left open in front of the corner building's middle (21° either side of +x), with a block on each side of it further out; the outside shots stand there. The blocks' backs and sides have no windows. On a weak machine leave out the two window parts first, then `skCity`: from inside the bowl only the roofs and top floors show.

## 5. What falls short of the photographs

- The corner building is seven straight fronts round a half circle; the real one is a curved front on a street corner with longer straight wings, and its entrance has wire gates and a rope fence.
- The rings are plain pale rings, linked only in outline (they overlap, they do not thread through each other).
- The lettering is Blender's built-in sans, not the building's own letter shapes.
- The roofed stand is a plain slab roof with ribs on columns; the real roof's ribs are deeper and its back has two full storeys of windows.
- The floodlight masts are slim poles with a rack of eight lamps, not lattice masts.
- The crowd is a painted sheet (as the code had it), not people; nobody stands in the entrances or on the streets.
- The town is one ring of plain blocks: no church spire, no tram wires, no trees, no hills behind.
- The people are in the alpine venue's style: a few hundred triangles each, faces without features but a nose.
- No snow is falling or heaped; snow is white tops on walls, sills, ledges, roofs and the ground.
