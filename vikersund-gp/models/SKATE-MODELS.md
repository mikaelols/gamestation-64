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

The second pass over the look (after the owner had played it) is section 6; the changes it wanted in the code are section 7, **"Scene changes in skate-world.js"**, now built; section 8 is what the crowd's front rows cost and how many of them stand on which machine.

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
| `skFanA` | 0.29 × 1.81 × 0.48 | one of the crowd's front rows: a man in an overcoat and a felt hat | 44 |
| `skFanB` | 0.26 × 1.67 × 0.38 | a woman in a long coat and a knitted cap | 34 |
| `skFanC` | 0.27 × 1.72 × 0.42 | a youth in a short jacket, bare-headed, a scarf | 40 |

`meta.skatePeople`:

- `muzzle [0.115, 2.2, 0.3]`: the pistol's muzzle on `skStarter`. The smoke starts here.
- `board [2.0, 2.7, 0.56, 0.316]`: `skLapBoard` from y 2.0 to 2.7, half width 0.56, in front of the man at x 0.316. Put it down on the same spot and with the same turn as `skLapMan`. It faces +x. u runs from the reader's left to his right, v up; the picture is 1.6 : 1, as the canvas the code has (256 × 160).
- `bellShoulder [0, 1.385, 0.205]`: where `skBellArm` goes on `skBellMan`. It hangs straight down. To ring, turn it about z (forward and up, about 70°) and shake it. `bell [0.045, -0.82, 0.02]` is the bell's mouth, from the shoulder. If the code wants one man for board and bell, leave `skBellMan` out and hang the arm on nothing: the lap man has both hands on his pole.
- `podium`: `steps` gives, for place 1, 2 and 3, where to stand a medallist: `[x, y, z]` = `[0, 0.8, 0]`, `[0, 0.55, 1.6]`, `[0, 0.35, -1.6]`. The front (with the numbers) is +x; the second stands on the winner's right. A step is 1.6 wide (z) and 1.3 deep (x), so two who share it stand at z ± 0.38. The steps in the code today are 2.2 apart and 1.0 / 0.7 / 0.45 high: use these numbers instead.
- `flagPole`: `height 9.0`, `top 8.75` (where the cloth's top corner is when the flag is up), `cloth [1.8, 1.2]`. `skFlagCloth`'s origin is its top corner at the pole; it hangs down to −y and flies to +z, and faces +x. u runs from the pole outwards, v up. Draw it with both sides.
- `flame`: `at [0, 12.4, 0]` is where the flame stands on `skFlameTower`; `rim 12.7` the bowl's edge; `height 2.6` the modelled flame; `card 3.4` and `sheet` for the filmed one.

**The front rows (`skFanA`, `skFanB`, `skFanC`).** Three people of a few boxes each, for the code to stand along the wall with `W.merged`, as `alpine-world.js` stands its crowd: about 1,450 of them in two rows (59,000 triangles drawn, 3 kB in the file). The coat is `paint`, the hat, cap or scarf is `second`; legs, skin and hair are `solid`. They have no backs (they are seen from the ice), face +x and stand on their origin. `meta.skateVenue.crowd.frontRows` is `[[9.25, 1.218], [9.85, 1.453]]`: each row's offset d from the oval's centre line and the height of the terrace there; `spacing` is 0.6 m. `buildFans` in `skate-world.js` stands them; section 8 has the tiers and what they cost.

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
| `skHills` | the wooded hills round the town, a ring of ridges from 430 to 900 m out, 40 to 210 m high (highest behind the roofed stand and the far end), spruce under snow, white fields at their feet. Draw lit, with the fog, without shadows, in place of the code's five cones | 768 |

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
- **Crowd**: the sheet starts at d = 10.3; in front of it stand two rows of people (`skFanA`, `B`, `C`, placed by the code). Where they are not stood (the people's file missing, or `?fans=0`) the code stands a painted row at the wall instead, so the terrace between the wall and the sheet is never bare.
- **Corner building**: three square piers to an entrance, wire gates, 52 people, the rope, a street lamp, snow heaps. The lamp stands to the right of the walk-up shot, clear of the camera's path.
- **Town**: the second row of blocks, the church, the chimney, the ground's snow out to the hills; `skHills`.

Triangles: skater 4,620 (was 4,516), people 3,222 (3,104), stadium 14,648 (8,032), town 6,076 (3,628). With the front rows stood and merged the bowl draws about 59,000 more.

Pictures (outside git): `skate-3d-look/` in the sessions' shared notes folder: `before/`, `after-models-only/` (these files, the code untouched) and `after-with-scene-changes/` (the same with section 7 tried from outside), each from the game's own cameras; `renders/` from Blender. `shots.mjs` there takes them (Playwright, headless Edge, the dev server on 5173); `patch.js` is section 7 as it was first tried, from outside. `after-final/` is the game with section 7 built in: the same cameras, the race's pictures from a real race with its HUD (also at 390 × 844 and 844 × 390), and `checks/` (the fallbacks, the jump hill and an alpine start before and after a visit to the skating). `final.mjs`, `perf.mjs` and `check.mjs` there take them.

## 7. Scene changes in skate-world.js

Built on 2026-12-13, after the trial from outside (`patch.js`) was looked at and wanted. In `mods/skate-world.js` unless another file is named.

1. **`Builder.quad`: the normal.** It was `u × v` for triangles wound the other way; it is `v × u` now. The ground, the inner rink and the whole box fallback are lit from above. `Builder` is this file's own: nothing in the jump or the alpine scenes uses it.
2. **The sun and its shadows.** Every frame, after the camera is set, `W.sunOn(look.x, 0, look.z)` puts the sun where `LIGHT[...].dir` says and keeps the 96 m shadow box on what the camera looks at. `solid()` makes a part throw and take shadows, but for `NO_SHADOW` (the crowd's sheets, the hills, windows, lamps, the lettering, the lap-board); the skater's parts, the box figures, the ice and everything from `Builder` and `strip()` take them, the figures throw them.
3. **`LIGHT`.** `day`: `dir [0.5, 0.52, 0.7]`, `sunInt 3.9`, `hemiInt 1.9`: the sun over the back straight, so the home straight, the roofed stand's crowd and the skaters coming down it are in the sun and the stand's shadow stays off the ice. `grey`: the same `dir`. `dusk`: the floodlights, `dir [0.2, 0.85, -0.4]`, `sunColor '#ffe6bd'`, `sunInt 2.3`, `hemiInt 0.75`, the sky as it was. Not built: a glow at each of `meta.skateVenue.masts` at dusk.
4. **The front rows**: `buildFans()`. Each row of `meta.skateVenue.crowd.frontRows` is walked round the oval a person every 0.6 ± 0.07 m: a kind (A 58 %, B 24 %, C 18 %), a size (0.93 to 1.06; three C in ten are children), a turn towards the ice give or take a quarter turn, a coat and a hat from `FAN`. They are merged (`W.merged`) into one mesh for each row, each half of it (every other person) and each of twelve lengths of the oval, so the lengths out of the picture are not drawn. Section 8 has the tiers.
5. **`crowdSheet`**: 1024 × 1024, 54 rows of round shoulders, faces and hats, each drawn again a picture's width to either side so the bays join, a coloured coat one in thirty, the lowest 8 % one more row at 1.9 times the size behind the model people. The same crowd on every visit (`rnd`, not `Math.random`).
6. **Out of `build()` when the stadium's model has the snow** (`meta.skateVenue.snow`): the three flat snow strips and the inner rink's four bank boxes; they are still drawn for the box bowl. **`skHills`** goes in with the town; the five cones are drawn only without it.
7. **The race camera** (`skate.js`, `CAM`, also `vgp.skate.CAM`): 6.5 m behind him (was 9), 2.2 m outside (3.2), 2.0 m up and up to 1 m more with speed (3 and 1.5), looking 12 m down the track at 0.3 m over the ice (14 and 0.9), `fov` 48 to 56 (58 to 68). It eases after him a quarter of a second behind, so at speed it is set 0.17 s nearer; it follows from the start (it used to stand still for the first 9 m, then jump). He is about a sixth of the picture's height, and his skates stay over the stride gates: at 1280 × 720 they are at 76 % of the height on the start line and 70 % at speed, the gates' top at 82 %. **On a picture taller than it is wide** (`CAM.tall`, blended in between 3:2 and 3:5) the camera goes straight behind him (0.5 m out), looks 8 m down his own lane and opens to 56°: at 390 × 844 he was out of the left side of the picture before.
8. **The shot between the races** (`skate-event.js`, `before()`): `from [-58, 24, -41], look [10, 0, 0], fov 50`, clear of the roof's ribs.
9. **The ice**: `iceCanvas()`, 25 m of both lanes (1024 × 256, repeated 16 times round), lit and shadowed: cloudy patches, a paler swept band down each lane, the long shallow marks of the strokes, frost along the banks. The start and finish lines are 5 cm wide (were 16).
10. **Leaving**: the world's `dispose` now takes its group out of the scene. It did not before, so the whole stadium stood on in the jump world and on the alpine slopes after a visit to the skating (the code before this pass had it so; with shadows it would also have cost those scenes frames).
11. Unchanged: the medallists' flags (still turned by the code), the fog (0.0012).

Checked after it (`check.mjs`): with `?models=0`, and with each of the four files missing in turn, the world goes up, runs through the ceremony and the closing and comes down with nothing in the console but the 404 of the file taken away; the jump world's sun, light, sky, fog, camera, the number of meshes and of shadow casters are the same after a visit to the skating as before it; an alpine start after it looks as one without it.

## 8. The front rows: what they cost, and who gets how many

Counted from the race camera on both straights and a turn (`perf.mjs`: 60 frames drawn back to back, then read back): triangles and draw calls in a frame, the shadow pass included, and the time of a frame on a GeForce RTX 2080 and with the processor drawing the picture (SwiftShader, 844 × 390), which is the only slow machine at hand.

| | Triangles | Draw calls | RTX 2080 | In software |
| --- | --- | --- | --- | --- |
| Before this pass (nothing throws a shadow, no people) | 71,700 | 133 | under 2 ms | 70 ms |
| The shadows, no people (tier 0) | 102,000 | 172 | 1.1 to 1.7 ms | 78 ms |
| **Tier 1**: every other person of both rows, 727 people, 29,460 triangles standing | 110,000 to 116,000 | 178 to 183 | 2.4 to 3.5 ms | 90 ms |
| **Tier 2**: both rows, 1,454 people, 59,136 standing, throwing shadows | 181,000 to 213,000 | 273 to 300 | 1.3 to 1.8 ms | 101 ms |

(On the card the times are within its noise: everything is far under the 16.7 ms of 60 pictures a second.)

- **Tier 2** where it is cheap: a machine with a mouse. All of both rows, their shadows on the terrace and on the snow at the wall, and the inner rink's five skaters throw shadows too.
- **Tier 1** is the default on a touch screen (`(pointer: coarse)`): every other person, the two rows staggered so the wall is still lined from the ice, no shadows from them or from the inner rink's skaters (those five are 23,000 triangles and 70 draw calls in the shadow pass, for shadows a hundred metres off). Against the scene with shadows it adds 8,000 to 14,000 triangles and about 10 draw calls to a frame; in software, 12 ms to 78.
- **The guard**: on tier 2, after the first 90 frames, any two seconds (120 frames) that average more than 24 ms a frame (under 42 a second) send the rows down to tier 1 for the rest of the visit to the page.
- **`?fans=0`, `1` or `2`** sets the tier and switches the guard off. `vgp.skateWorld.fans` says what stands: `{ tier, people, triangles }`.

Not measured: a phone. The tiers were chosen from the counts above, not from a frame rate on a mid-range phone; if tier 1 with the shadows does not hold there, the next things to take away are the shadows of the stadium and the town (30,000 triangles and 40 draw calls), then the people.
