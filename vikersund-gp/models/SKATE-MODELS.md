# The skating models: Bislett stadion, Oslo 1952

What the model files for the speed skating hold, for whoever loads them in `mods/skate-world.js`. Four files in `public/games/vikersund-gp/assets/models/`, made by four scripts here, plus one picture.

| File | Script | Triangles | Size |
| --- | --- | --- | --- |
| `skate-skater.vgm` | `skate_body.py` | 4,620 | 70 kB |
| `skate-people.vgm` | `skate_people.py` | 3,222 | 89 kB |
| `skate-venue.vgm` | `skate_venue.py` | 14,648 | 395 kB |
| `skate-city.vgm` | `skate_city.py` | 6,076 | 190 kB |
| `assets/oslo1952-flame.webp` | (from the owner's film of a flame) | | 369 kB |

Build: the command in `vikersund-gp/README.md`, "The models". `--only skate-skater` (or `skate-people`, `skate-venue`, `skate-city`) builds one. `--render <folder>` saves check pictures: `skater-*.png` (every part, and the poses), `people-*.png`, and `bislett-*.png`, which are taken from the game's own camera places (`SHOTS` in `skate_venue.py`). Build with `--only skate-city --render` to get the `bislett-*` pictures with the town in them.

The second pass over the look (after the owner had played it) is section 6; the changes it wants in the code are section 7, **"Scene changes wanted in skate-world.js"**. Parts that are new since the code was written, and that the code does not load yet: `skFanA`, `skFanB`, `skFanC` (the crowd's front rows) and `skHills`.

**Reading them.** They are ordinary `.vgm` files: `vgp.modelFile.load('./assets/models/skate-venue.vgm')` gives `{ parts, meta }`, as for the alpine files. Every part name starts with `sk`, so none clashes with an alpine part if they share a table. Colour is in the corners as in the alpine files: `zone` 0 is `paint` (a shade to multiply onto the first colour), 2 is `second` (the same for the second colour), 1 is `solid` (the colour itself). Only the skater uses `paint` and `second`; everything else is `solid`.

## 1. The skater (`skate-skater.vgm`)

The alpine skier's rules and the alpine skier's rig: each part in its own frame (metres, +x forward, +y up along the bone, +z to his right), its origin the joint it turns on, a limb hanging down to −y, limbs and the skate modelled for the right side (mirror them for the left with `W.mirrored`), a ball at every joint.

| Part | Origin | What | Triangles |
| --- | --- | --- | --- |
| `skHips` | between the hip joints | tights | 540 |
| `skChest` | the waist | knitted sweater with a roll neck, a band across the chest | 960 |
| `skHead` | the neck | face with eyes, brows and a mouth, a knitted cap over the ears | 968 |
| `skUpperArm` | the shoulder | sleeve, the chest's band going on round it | 280 |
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

**Colours from code.** `paint` is the suit: the sweater in full, the tights the same colour at 0.78 of its brightness. `second` is the cap, and the knitted band across the chest and round both upper arms (a pale line over and under it is `solid`). Mittens, socks, boots, skin and steel are `solid`. The tights are parts of their own (`skHips`, `skThigh`, `skShin`), so to give the legs a colour of their own (the code's `legs`), give those three another first colour. In the check pictures the first colour is shown red and the second blue.

**Posing.** `POSES` and `pose()` in `skate_body.py` are a small copy of a rig that poses him as the code must: the pelvis placed and turned (lean, turn, bend), the chest on it, the head on the chest, each skate put on the ice (place, edge angle, turn) and the leg solved from hip to ankle with the knee forward, each arm from the shoulder (forward, out, twist, elbow). The five poses there are worth copying as starting numbers:

- `glide`: the deep crouch on both skates. Pelvis 0.74 over the ice and 0.2 behind the skates, bent 50°, the chest 26° more, the head nodded up 52°.
- `push`: the same crouch, one skate 0.72 out to the side and 0.3 back, on its inside edge (34°), its toe turned out 22°.
- Arms on the back: upper arm 28° back, 6° out, **twisted 82°**, elbow 108°. The twist is what folds the forearm in across the back.
- `sprint`: one arm 95° forward with the elbow at 70°, the other 38° back.
- `turn`: the whole body leant 24° to the inside, both skates on that edge, the outside leg crossing over.

The oval in `skate-world.js` is skated anticlockwise seen from above, as every oval (the inside of the turn is on the skater's left). The skater is symmetric, so his parts did not change when the code was turned round.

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
| `skFanA` | 0.29 × 1.81 × 0.48 | one of the crowd's front rows: a man in an overcoat and a felt hat. **New, not loaded yet** | 44 |
| `skFanB` | 0.26 × 1.67 × 0.38 | a woman in a long coat and a knitted cap. **New** | 34 |
| `skFanC` | 0.27 × 1.72 × 0.42 | a youth in a short jacket, bare-headed, a scarf. **New** | 40 |

`meta.skatePeople`:

- `muzzle [0.115, 2.2, 0.3]`: the pistol's muzzle on `skStarter`. The smoke starts here.
- `board [2.0, 2.7, 0.56, 0.316]`: `skLapBoard` from y 2.0 to 2.7, half width 0.56, in front of the man at x 0.316. Put it down on the same spot and with the same turn as `skLapMan`. It faces +x. u runs from the reader's left to his right, v up; the picture is 1.6 : 1, as the canvas the code has (256 × 160).
- `bellShoulder [0, 1.385, 0.205]`: where `skBellArm` goes on `skBellMan`. It hangs straight down. To ring, turn it about z (forward and up, about 70°) and shake it. `bell [0.045, -0.82, 0.02]` is the bell's mouth, from the shoulder. If the code wants one man for board and bell, leave `skBellMan` out and hang the arm on nothing: the lap man has both hands on his pole.
- `podium`: `steps` gives, for place 1, 2 and 3, where to stand a medallist: `[x, y, z]` = `[0, 0.8, 0]`, `[0, 0.55, 1.6]`, `[0, 0.35, -1.6]`. The front (with the numbers) is +x; the second stands on the winner's right. A step is 1.6 wide (z) and 1.3 deep (x), so two who share it stand at z ± 0.38. The steps in the code today are 2.2 apart and 1.0 / 0.7 / 0.45 high: use these numbers instead.
- `flagPole`: `height 9.0`, `top 8.75` (where the cloth's top corner is when the flag is up), `cloth [1.8, 1.2]`. `skFlagCloth`'s origin is its top corner at the pole; it hangs down to −y and flies to +z, and faces +x. u runs from the pole outwards, v up. Draw it with both sides.
- `flame`: `at [0, 12.4, 0]` is where the flame stands on `skFlameTower`; `rim 12.7` the bowl's edge; `height 2.6` the modelled flame; `card 3.4` and `sheet` for the filmed one.

**The front rows (`skFanA`, `skFanB`, `skFanC`).** Three people of a few boxes each, for the code to stand along the wall with `W.merged`, as `alpine-world.js` stands its crowd: about 1,450 of them in two rows (59,000 triangles drawn, 3 kB in the file). The coat is `paint`, the hat, cap or scarf is `second`; legs, skin and hair are `solid`. They have no backs (they are seen from the ice), face +x and stand on their origin. `meta.skateVenue.crowd.frontRows` is `[[9.25, 1.218], [9.85, 1.453]]`: each row's offset d from the oval's centre line and the height of the terrace there; `spacing` is 0.6 m. Section 7, item 4, has the code. On a weak machine stand the first row only, or every other one.

**The flame, filmed.** The owner supplied a film of a flame in a bowl. `assets/oslo1952-flame.webp` is 64 pictures of it, 8 across and 8 down, each 256 × 256, on black, 12 a second (5.3 s), the last eight fading into the start so it loops. Draw `skFlameCard` at `flame.at` with this picture, added to what is behind it (`blending: AdditiveBlending`, `depthWrite: false`, both sides, no fog, unlit): `map.repeat.set(1/8, 1/8)`, and for picture `i` (0 to 63, row by row from the top) `map.offset.set((i % 8) / 8, 1 - (Math.floor(i / 8) + 1) / 8)`. The part's own texture coordinates cover the whole picture, 0 to 1. `skFlame` is the modelled flame, for when the picture does not load or for machines that should not blend: draw it unlit, and stretch it a little in y for a flicker. Use one or the other.

## 3. The stadium (`skate-venue.vgm`)

Every part is in the **world's frame**: add it at (0, 0, 0), no turn. That frame is the oval's in `skate-world.js`: straights along x from −50 to 50 at z = −28 (home) and z = 28 (back), turns of radius 28 round (50, 0) and (−50, 0), the ice at y = 0. `at(p, d)` in `skate_venue.py` is the code's `at`: `p` the phase (0 at the finish line at (50, −28), turn 1, back straight, turn 2, home straight), `d` the offset outwards from the centre line. The ice and its lines stay the code's. The snow is in `skTerraces` now (section 6): the banks along the lanes, the infield's snow, the bank round the inner rink.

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
| `skTerraces` | the snow round the ice, the front wall, the bare terraces, the walk, parapet and outer wall; **and the snow on the ice**: the infield's snow (y = −0.02), a rounded, uneven bank inside the inner lane, between the lanes (not on the back straight) and outside the outer lane, and the bank round the inner rink. Needed always | 3,912 |
| `skCrowd` | the crowd on the terraces: a sheet over the heads, all the way round, **from d = 10.3** (the two rows in front of it are people: `skFanA` to `C`). **A picture the code paints** | 348 |
| `skCrowdRim` | a row of people standing along the top, and along the corner building's parapet: upright sheets with two sides. **A picture the code paints** | 260 |
| `skRoofs` | the long stand's roof: boards on eleven beams that reach out from a row of columns (deep at the column, slim at the edge), struts, four purlins, a painted fascia with snow on it, 34 ribs on top, glazed ends, the windows of the boxes at the back, the windows and doors to the street; the small roofed stand opposite (roof, posts, a walled box in the crowd) | 1,606 |
| `skBuilding` | the corner building: seven straight fronts of pale concrete, 18.1 m each, 10.7 m high; entrances between three square piers in the three middle fronts, two of the four openings shut with wire gates, gates in the other fronts, a band of six large windows upstairs on every front, snow on sills, ledges and parapet, the flat roof; **and the street in front of the middle entrance**: 52 people on their way in, a rope on posts, a street lamp with two arms, three long heaps of shovelled snow | 4,398 |
| `skRings` | the five Olympic rings on the wall over the windows of the middle front, 4.3 m across | 640 |
| `skLettering` | "DE VI. OLYMPISKE VINTERLEKER, 1952" under those windows, 12.6 m wide, letters of dark metal | 386 |
| `skPavilion` | the speaker's pavilion in the crowd at the far end | 78 |
| `skMasts` | eight floodlight masts, 30 m, just outside the outer wall, four along each straight | 256 |
| `skMastLamps` | their lamps' faces (to draw unlit and bright when the light is `dusk`) | 128 |
| `skLamps` | eleven lamp posts along the top of turn 1 | 308 |
| `skLampGlobes` | their round globes (unlit and bright at dusk) | 528 |
| `skFlags` | twelve Norwegian flags on poles, eight on the rim and four on the corner building, frozen in a light wind | 1,800 |

**The crowd's picture.** `skCrowd` and `skCrowdRim` are white with texture coordinates; without a picture they are white sheets, so give them one (the code's `crowdCanvas` will do) or leave them out. The picture lies once on each of 22 bays (`meta.skateVenue.bays`, as phases: six to a turn, five to a straight, about 20 m at the front), u from left to right as seen from the ice. On `skCrowd`, v runs from the front row (0) to the back row (1), about 55 rows deep; the lowest 0.08 is upright behind the wall (the front row's coats), the rest lies on the slope. On `skCrowdRim` the picture is one row of people, feet (v = 0) to hats (1), 1.75 m; its back shows the same picture mirrored. For real figures near the ice, the first rows can be the alpine files' `crowd52a` to `crowd52d` stood on the terraces: a row at offset d stands at y = 1.1 + (d − 8.95) × 0.3926.

**To leave out on a weak machine**, in this order: the second row of `skFan*`, `skHills`, `skFlags`, `skLampGlobes` and `skLamps`, `skLettering`, `skMastLamps` and `skMasts`, `skCrowdRim`, `skRings`, `skPavilion`. Keep `skTerraces`, `skCrowd`, `skRoofs` and `skBuilding`.

`meta.skateVenue` also has: `crowd.from` 10.3 (where the sheet starts), `crowd.frontRows` and `crowd.spacing` (the people in front of it); `snow.banks` (for each bank: the inner and outer edge and the least height of the flat strip it was made to hold, which is the strip the code draws today) and `snow.rink` `[28, 13.2]` (half the inner rink's length and width, to the inside of its bank); `stand.roof [17, 15, 35, 12.8]` (the roof's top at its front edge d = 17, y = 15.0, and its back d = 35, y = 12.8); `building` (`centre [50, 0]`, `fronts` the seven fronts' directions in degrees from +x, `dist 68.9` their distance from the centre, `width 18.14`, `top 10.7`, `rings [118.9, 8.72, 0]`, `sign [118.9, 4.4, 0]`); `pavilion [-99, 5.8, 0]`; `masts` (their tops); `lamps` (the globes' middles: put a point light or a glow here at dusk); `flameAt [-84.6, 0, 0]` (a free spot for `skFlameTower` between the ice and the crowd at the far end); `outsideShot`.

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
| `skCity` | 27 apartment blocks of four and five storeys in a ring (along z = ±80, round turn 2 at 80 m from its centre, round turn 1 at 92 m), flat roofs or hipped roofs under snow, chimneys; the trodden snow of the streets from the outer wall out to d = 62; **a second row of plainer blocks about 36 m behind the first; a church with a copper spire (47 m) at (−172, 34), past the far end of the home straight; a works with a brick chimney (46 m) at (64, 152), behind the back straight; and the snow of the ground out to 720 m** (y = −0.03, over the code's ground) | 2,270 |
| `skCityWindows` | the dark windows, and shop fronts, on the fronts that face the stadium; the two top floors of the second row | 2,308 |
| `skCityLit` | the windows with the lamp on (about one in four): draw unlit at dusk | 730 |
| `skHills` | **new, not loaded yet**: the wooded hills round the town, a ring of ridges from 430 to 900 m out, 40 to 210 m high (highest behind the roofed stand and the far end), spruce under snow, white fields at their feet. Draw lit, with the fog, without shadows, in place of the code's five cones | 768 |

A street is left open in front of the corner building's middle (21° either side of +x), with a block on each side of it further out; the outside shots stand there. The blocks' backs and sides have no windows. On a weak machine leave out the two window parts first, then `skCity`: from inside the bowl only the roofs and top floors show.

## 5. What falls short of the photographs

- The corner building is seven straight fronts round a half circle; the real one is a curved front on a street corner with longer straight wings.
- The rings are plain pale rings, linked only in outline (they overlap, they do not thread through each other).
- The lettering is Blender's built-in sans, not the building's own letter shapes.
- The roofed stand's back has one band of windows; the real one has two full storeys.
- The floodlight masts are slim poles with a rack of eight lamps.
- The crowd behind the two front rows is a painted sheet; the people of the front rows and at the entrance are a few boxes each, with no arms and no faces.
- The town is two rings of plain blocks, a church and a chimney: no tram wires, no trees.
- The officials and the princess are in the alpine venue's style: a few hundred triangles each, faces without features but a nose.
- No snow is falling; the snowbanks are smooth, with no clods or shovel marks.
- The skater's hips still read as a separate piece over the thighs when he stands straight (the medal ceremony); in the crouch it does not show.

## 6. The second pass: what changed, and why

The owner played it and said the stadium and the skaters had to look better. The game was looked at from its own cameras (the intro, the race, the ceremony, the closing), beside an alpine run and the six photographs. What hurt most, in this order:

1. **The ground and the ice are lit from below.** The snow of the infield, the inner rink, its banks and the hills come out mud grey: `Builder.quad` in `skate-world.js` gives its faces normals that point the wrong way. (Code: section 7, item 1.)
2. **No shadows, and the sun in the wrong place.** The sun is still aimed at the ski jump, 330 m away, so nothing in the bowl casts a shadow and the skaters float; the alpine runs have long shadows. (Code: item 2.)
3. **The crowd is a sheet of dots with a row of flat rectangles in front**, black on the side away from the sun. (Models: `skFan*`; code: items 4 and 5.)
4. **The roofed stand's roof was a brown plank on thin posts**, and it fills the top right of the picture all the way down the home straight. (Models.)
5. **The snowbanks were flat strips hanging over the ice.** (Models.)
6. **The skaters are small and dark**: the race camera is 9 m back with a wide lens, the tights were nearly black, nothing on them caught the eye. (Models; code: item 7.)
7. **The hills were five grey cones** right behind the town. (Models: `skHills`; code: item 6.)
8. **The corner building's entrance was empty**, its piers a comb of slats. (Models.)
9. **Dusk has no floodlights**: the ice goes dark purple; in the 1952 photograph it glares white under the lamps. (Code: item 3.)

What was done to the models:

- **Skater**: the tights at 0.78 of the suit's colour (were 0.56), a knitted band in the cap's colour across the chest and round the upper arms with a pale line over and under it, eyes, brows and a mouth, a slimmer shoulder ball, a thicker and brighter blade (8 mm, so it shows from the race camera). Names, origins and `meta.skateRig` are unchanged.
- **Stand roof** (`skRoofs`): beams, struts, purlins, a pale boarded underside, a painted fascia, glazed ends, the boxes' windows at the back. `meta.skateVenue.stand.roof` is unchanged.
- **Snow** (in `skTerraces`, so the code as it is shows it): the three banks along the lanes, rounded and uneven (0.4 to 0.6 m high), each just big enough to hold the flat strip the code draws in its place, so nothing of that strip shows; the infield's snow at y = −0.02, which lies over the code's dark ground and under its inner rink (top at 0.015); a bank round the inner rink that holds the code's four boxes.
- **Crowd**: the sheet starts at d = 10.3; in front of it stand two rows of people (`skFanA`, `B`, `C`, for the code to place). Until the code does, a bare strip of terrace 1.35 m wide shows between the wall and the sheet.
- **Corner building**: three square piers to an entrance, wire gates, 52 people, the rope, a street lamp, snow heaps. The lamp stands to the right of the walk-up shot, clear of the camera's path.
- **Town**: the second row of blocks, the church, the chimney, the ground's snow out to the hills; `skHills`.

Triangles: skater 4,620 (was 4,516), people 3,222 (3,104), stadium 14,648 (8,032), town 6,076 (3,628). With the front rows stood and merged the bowl draws about 59,000 more.

Pictures (outside git): `skate-3d-look/` in the sessions' shared notes folder: `before/`, `after-models-only/` (these files, the code untouched) and `after-with-scene-changes/` (the same with section 7 tried from outside), each from the game's own cameras; `renders/` from Blender. `shots.mjs` there takes them (Playwright, headless Edge, the dev server on 5173); `patch.js` is section 7 as it was tried: it changes the live scene after `S.enter()` and is a faithful list of the values below.

## 7. Scene changes wanted in skate-world.js

Line numbers are those of commit 700e2c9. Every item marked *tried* was run against the game with `patch.js` and is in `after-with-scene-changes/`.

1. **`Builder.quad` (lines 108–117): the normal is inverted.** `nx, ny, nz` is `u × v` with `u = b − a`, `v = d − a`, but the triangles are wound `a, c, b`: negate all three (or take `v × u`). That alone turns the ground, the inner rink and the box fallback from grey to snow. *Tried.*
2. **The sun and its shadows.** In the `beforeRender` hook (lines 833–873), after the camera is set, call `W.sunOn(c.look[0], 0, c.look[2])`: it puts the sun where `LIGHT[...].dir` says (today it stays where the ski jump left it) and keeps the 96 m shadow box on what the camera looks at. Set `castShadow = true` on the meshes made by `solid()` (line 94) except `skTerraces`, `skCrowd`, `skCrowdRim`, `skHills`, on every mesh in `modelFigure`'s `mk()` (line 342) and on the front rows; set `receiveShadow = true` on everything in `build()`: the ice strip, the ground, `skTerraces`, `skCrowd`. *Tried.*
3. **`LIGHT` (lines 729–733).** `day`: `dir: [0.5, 0.52, 0.7]`, `sunInt: 3.9`, `hemiInt: 1.9` (the sun over the back straight, so the home straight, the stand's crowd and the skaters' fronts are in the sun, the shadows fall towards the stand and the stand's own shadow stays off the ice; softer shade than 4.6 against 1.4). `grey`: the same `dir`. `dusk`: the floodlights, `dir: [0.2, 0.85, -0.4]`, `sunColor: '#ffe6bd'`, `sunInt: 2.3`, `hemiInt: 0.75`, the sky as it is: the ice and the snow lit from above, the crowd dark, as in the photograph of the night race. *Tried.* Not tried: a soft glow (the pistol's `puffCanvas`, additive, unlit, 5 m across) at each of `meta.skateVenue.masts` at dusk.
4. **The front rows** in `build()`, where the venue's parts go in (lines 556–563), when `S.has('skFanA', 'skFanB', 'skFanC')` and `SK.meta.skateVenue.crowd.frontRows`: for each row `[d, y]`, walk the phase from 0 to 400; at each step `const [x, z, , , ix, iz] = at(p, d + 0.16 * (r − 0.5))`, `yaw = Math.atan2(-iz, ix) + (r − 0.5) * 0.9`, a kind (A 58 %, B 24 %, C 18 %), a scale 0.93 to 1.06 (three C in ten are children, 0.7 to 0.8), `{ part: SK.parts['skFan' + kind], m: W.place(x, y, z, yaw, s), paint: W.lin(coat), second: W.lin(hat) }`; step on by `(0.6 ± 0.07) m`, which is that many phases on a straight and `/ (Math.PI * (28 + d) / 100)` in a turn; then one `new Mesh(W.merged(items).geometry, W.lambert())`. Coats: `#2b2a2c #3b3632 #4d4136 #24283a #5a4a3a #38322e #6b5b4a #1f1f22 #3a3f48 #5a5148 #2e3a34 #7a6a58 #6a2a2e #2f4a5a #8a7f6c #44403a`; hats (A): `#1a1a1a #2a2522 #4a3c30 #3a3a3e #5b4c3e #23262e`; caps and scarves (B, C): `#8e2a22 #d8d0c0 #2a4f8a #b9a15a #e8e2d6 #3a5a40`. *Tried.*
5. **`crowdSheet` (lines 221–259).** Paint it 1024 × 1024 (the bay is about 20 m wide and 22 m up the slope, so the people are no longer squashed), 54 rows of 43 to 46: for each a coat as an ellipse 25 × 19 px, a face as a disc of radius 5.4, a hat as the upper half of an ellipse 13 × 9 with a brim line (seven in ten), a coloured cap (one in eight) or hair; every figure drawn again one picture's width to each side so the bays join; a ground of `#191715`; the faces a shade darker than now (`#c9a48c #bf987f #d2ae96 #b58c74`). The lowest 8 % stands upright behind the modelled rows: one more row of 44, 1.9 times the size. Coloured coats one in thirty (the trial had one in fourteen, which is too many). *Tried.*
6. **Take out of `build()`** what the models now hold: the three snow strips (lines 534–536), the inner rink's four bank boxes (line 531), the five cone hills (lines 572–586). **Add** `skHills` with `lam` beside `skCity` (line 565), no shadow. The ground quad (line 526) can stay: the town's snow lies 3 cm over it. *Tried* (the strips and cones hidden, the boxes left: they are inside the modelled bank).
7. **The race camera** (`skate.js`, lines 355–361; the skater is about 70 px tall today): 6.5 m back (was 9), 2.2 m outside him (was 3.2), `2.2 + Math.min(0.9, v * 0.06)` up (was `3 + Math.min(1.5, v * 0.08)`), looking 12 m ahead (was 14), `fov: 48 + Math.min(8, v * 0.6)` (was `58 + Math.min(10, v)`). He is then about 130 px tall and the front rows pass close. *Tried* as still pictures (`race2-*.png`); not tried in motion, where the smoothing (`k = dt * 4`) may want to be quicker.
8. **The shot between the races** (`skate-event.js`, `before()`): `[-60, 20, -48]` sits just over the roof's ribs, which fill the left third of the picture. `from: [-58, 24, -41], look: [10, 0, 0], fov: 50` clears them. *Tried* (`between-races2.png`).
9. **The ice** (line 528). With items 1 to 3 its colour `#bcd3df` reads well. Not tried: a picture on it (fine grain, long curved skate marks, a paler band where the lanes are swept) as the alpine snow has (`snowTexture` in `alpine-world.js`), and the start and finish lines as paint 5 cm wide rather than 16.
10. **The inner rink** (line 530): only its top shows now; with item 1 it is lit. Its skaters need `castShadow` (item 2 covers them, they are `S.figure`).
11. **The medallists' flags** (line 1052): still turned by the code (`repeat.x = -1`); the cloth has not changed.
12. **Fog** (line 742): 0.0012 is right for the hills (half faded at 700 m). No change.

Nothing in this list needs a model changed. If the front rows are too many for a phone, the first row alone is 29,500 triangles, and every other person of it 15,000.
