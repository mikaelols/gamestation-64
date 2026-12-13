# The drive to Bislett: the rest of the town's kit

What `drive_town.py` builds after the street kit (M2), for `DRIVE.md` section 10.2. Built on 2026-12-13.

- **17 parts, 1,858 triangles.** `drive-town.vgm` is now 43 parts, 6,169 triangles, 211,936 bytes (207.0 kB), and the same bytes on a second build.
- **The 26 parts of the street kit are unchanged**: the same corners, triangles, boxes and bytes, in the same order in the file, and their 68 check pictures are the same pixel for pixel.
- Every part is inside its budget. The landmarks (`lm…`) are not here.

## The parts

The rows are written as section 10.2 writes a built part, so they can replace its rows. Every frame is the game's (+x along the street, +y up, +z to the right); sizes in metres.

| Part | What, and its frame | Size | Triangles / budget |
| --- | --- | --- | --- |
| `villa` | **Built.** A Homansbyen villa of the 1860s in plastered brick on a stone foot: two tall storeys (floors at 1.0 and 5.0), round-headed windows upstairs, a tower at the left end of the front a storey higher than the eaves under its own low roof, a glazed veranda with the upper floor's balcony on its roof and steps down to the garden, a low hipped roof with deep eaves, two chimneys. **A front's frame, at the house's own street wall:** the origin at the middle of the foot of that wall, it faces +z, the house reaches back along −z. Plaster is `paint` (`tints.villas`), blinds and curtains `second` (`tints.blinds`). | 13.0 × 11.0, eaves at 9.5 (ridge 12.0, chimneys to 13.35). The tower (x −6.5 to −2.3) stands 0.9 forward and reaches 14.2. The veranda (x 0.9 to 6.3) stands 2.2 forward, its balcony at 4.4; the steps (x 3.6) reach z 3.44. With its eaves the box is x ±7.07, z −11.57 to 3.44. | 377 / 380 |
| `villaB` | **Built.** A wooden villa in the Swiss style on a stone foot: board walls, white corner boards and window frames, two storeys (floors at 0.9 and 4.5), a pitched roof with wide overhangs and carved bargeboards, a gabled wing forward of the front with a finial, a glazed porch in the angle beside it with coloured top lights and steps down to the garden, two chimneys. The same frame as `villa`. The boards are `paint`, blinds and curtains `second`. | 11.0 × 10.0, eaves at 8.0 (ridge 11.1, chimneys to 12.4). The wing (x −4.6 to −0.4) stands 1.4 forward, the porch (x −0.4 to 3.6) 2.0; the steps (x 1.6) reach z 2.86. With its roof the box is x ±6.02, z −10.67 to 2.86. | 336 / 340 |
| `fencePicket` | **Built.** One section of a garden's picket fence: twelve pointed pales on two rails over a low stone foot, snow lying on the foot. Origin at the middle of its foot; it runs along x; the street is on its **+z** side. Pales and rails are `second` (`tints.fences`: dark green, oxblood, navy, brown, grey). The pales are single sheets: draw both sides. | 3.0 long, 1.3 high; the foot 0.35 high and 0.26 thick | 44 / 44 |
| `gatePost` | **Built.** A pair of granite gate posts under caps of snow, and an iron gate in two leaves standing open into the garden. Origin midway between the posts on the fence's line; the street on **+z**, the leaves swing into −z. The leaves are flat ironwork: draw both sides. | 3.4 between the posts, each 0.55 square: 4.5 over all. Posts 1.62, their snow to 1.9. A leaf is 1.66 long and stands open 96°; the leaves reach z −1.77. | 52 / 60 |
| `treeLinden` | **Built.** A linden of an avenue in winter: a straight stem in a tall guard of five iron bars and two hoops, five pruned limbs that end in knuckles, a broom of long shoots from every knuckle and the leader, snow along the limbs' tops and in the fork. Origin on the ground under the stem. Twigs are slivers and the guard's bars are flat: draw both sides. | 9.0 high, 5.9 across. Stem radius 0.17, forking at 3.0. The guard: radius 0.27 at the ground, 0.36 at its top, 1.95 high. | 160 / 160 |
| `treePark` | **Built.** A big old tree of a park in winter: a thick stem that divides into three great limbs and a leader, nine boughs, twigs at their ends and along them, snow along the great limbs' tops and in the fork. Origin on the ground under the stem. Draw both sides. | 14.0 high, 10.4 × 10.8 across. The stem's radius is 0.6 at the ground and 0.46 at 0.9 m; it forks at 3.4. | 218 / 220 |
| `clockBracket` | **Built.** A watchmaker's clock on a house wall: a drum with a dial to each side, hung under an iron arm that a stay and a brace hold, a strut to the wall, a drop under the drum, snow on the drum and along the arm. **Origin on the wall at the height of the dials' centre; the wall looks along +z; the dials look along +x and −x** (up the street and down it). The drum's own faces are the dial's colour (`clock.paper`) out to its rim. | The drum 0.8 across and 0.32 thick, its centre 0.7 out from the wall, so the clock reaches 1.09 out. With the drop under the drum and the plate on the wall it goes from 0.57 under the origin to 1.19 over it. | 86 / 90 |
| `clockFace` | **Built.** The clock's two dials, a part of its own in `clockBracket`'s frame: a square to each side, 3 cm proud of the drum (uv 0 to 1 across and up, each read from its own side; the code paints the dial and turns the hands). | two squares of 0.56, their centres at (±0.19, 0, 0.7) | 4 / 4 |
| `tramStop` | **Built.** A tram stop on the kerb: a steel post with a blue enamel plate set across the pavement, so that it is read from both ways along the street (a white strip on it where the stop's name is, no words), a frame with the timetable on the post's pavement side, and a short bench under snow. Origin at the post's foot; **the street is on −z**; the plate, the frame and the bench are on +z. | 2.6 high. The plate 0.56 × 0.42, from 2.08 to 2.5 up. The bench from x 0.5 to 1.8, z 0.4 to 0.78, its seat at 0.52. | 38 / 40 |
| `kiosk` | **Built.** A newspaper kiosk, **eight-sided** (10.2 said round): a stone step, a panelled foot, glass all round with the papers hung in it, slender posts that carry a wide roof, a low dome under snow with a copper spike. The hatch, lit, looks along **+z** over a shelf; the door is at the back; two placards lean at its foot beside the hatch (dark bars for the headlines, no words). Origin on the ground under its middle. The painted woodwork is `second` (`tints.woodwork`). | 2.4 across the corners of its step and roof (2.24 across the flats), 3.6 to the spike's tip. The body is 1.9 across the corners; the roof's edge is at 2.78 to 2.93. | 237 / 240 |
| `phoneBox` | **Built.** A red telephone box of the 1930s: steel, narrow, a flat roof that stands out a little under its snow, glass in small panes (three by four) on three sides over panels with louvres, a plain back, a white band on every side where the lettering is (no words), a concrete foot. Origin on the ground under its middle; the door looks along **+z**. | 1.0 × 1.0 × 2.3 | 104 / 110 |
| `postBox` | **Built.** A red post box for a wall: a canted top under snow, the slot, a gold horn under a crown, a white plate for the hours (no words). **Origin at the middle of its back, on the wall; it looks along +z.** Hang it with its origin 1.35 up (`postBox.hang`). | 0.4 × 0.6, 0.22 deep | 26 / 30 |
| `sandBox` | **Built.** A wooden box of sand on the pavement, open, its top sloping to the front, the sand heaped in it with snow on two sides of the heap, a shovel standing in the sand. Origin on the ground under its middle; it lies along x, its low side to **+z**. | 1.2 × 0.7; 0.8 high at the back, 0.62 at the front; the sand to 0.86, the shovel to 1.48 | 38 / 40 |
| `ropePost` | **Built.** A square post for the crowd's rope, painted red, a cap of snow on it. Origin at its foot. The rope is the code's: it goes round the post at `ropePost.rope`, 0.96 up. | 1.1 high, 0.078 square | 12 / 12 |
| `runner` | **Built.** The red runner at the stadium's door: carpet rolled out on the snow, rucked in two places, snow trodden in over its edges in two places. Origin on the ground at its middle; it lies along x. | 9.0 × 1.8. It lies 0.03 over the ground, the rucks to 0.09; the snow reaches 0.12 past its edges. | 16 / 16 |
| `yardWoodpile` | **Built (a yard extra).** A winter's wood: split birch stacked a metre high, the logs' ends to both long sides as wedges of pale wood, a thick cap of snow. Origin on the ground under its middle; it lies along x. | the stack 2.4 × 0.6 × 1.02; with its snow 2.48 × 0.7 × 1.3 | 58 / 60 |
| `washLine` | **Built (a yard extra).** A washing line: two posts with a crossbar each, two lines between them, a prop under one, and three sheets on them that have frozen stiff as the wind left them (blown towards +z). Origin on the ground midway between the posts; it runs along x. Posts, lines and sheets are single faces: draw both sides. | the posts 5.0 apart and 2.0 high, the lines at z ±0.38; with the sheets and the prop it reaches z −0.45 to 0.91 | 52 / 60 |

## New in `meta.driveTown`

Nothing that was there is changed. `tints` has two more lists, `bothSides` five more names, and these keys are new:

```
tints.villas, tints.fences
bothSides: + fencePicket, gatePost, treeLinden, treePark, washLine
villas: { villa | villaB: { width, depth, eaves, foot, floors, top, steps: { at, width },
            (villa: tower: { from, to, eaves }, veranda: { from, to, floor, balcony })
            (villaB: pitch, ridge, wing: { from, to }, porch: { from, to, floor })
            footprint: { from: [x, z], to: [x, z] },
            garden: { from: [x, z], to: [x, z], width, depth, fence, gate: { at, turn }, sections: [{ at, turn }] } } }
fence: { length, height, foot, pales, width, street }
gate: { between, post, height, leaf, open, wide, posts: [two centres], street }
trees: { treeLinden | treePark: { height, across, trunk, crown, fork, hit, top, (treeLinden: guard: { radius, height }) } }
clock: { across, out, drum, radius, centres: [two], looks: ['+x', '-x'], paper, wall, parts }
tramStop: { height, street, plate: { from: [y, z], to: [y, z], looks }, bench: { from: [x, z], to: [x, z], seat } }
kiosk: { across, height, radius, drum, sides, hatch: { at, looks } }
phoneBox: { size: [x, y, z], footprint: { from: [x, z], to: [x, z] }, door }
postBox: { size: [wide, high, deep], hang, wall }
sandBox: { size: [x, y, z], footprint, shovel }
ropePost: { height, radius, rope }
runner: { size: [long, wide], top }
yardWoodpile: { size: [x, y, z], footprint }
washLine: { length, height, posts: [two feet], lines: [two z] }
```

- **A villa's garden** is in the villa's frame. `footprint` is the house's own walls (13 × 11 and 11 × 10). `garden.from`/`to` are the plot's corners: 25.5 × 24.0 for `villa`, 22.5 × 22.5 for `villaB`, with 6 m behind the house. `garden.fence` is the z of the fence's line along the street (7.0 and 6.5 before the wall). `garden.gate` is where `gatePost`'s origin goes, before the steps; `garden.sections` are the origins of the `fencePicket` sections on that line (seven and six). Every place is `{ at, turn }`, as on a front. A fence down a plot's side is the same section turned −90° (the left side) or +90° (the right side).
- **`trees.<name>.hit` is the radius the car hits:** 0.36 for the linden (its guard), 0.5 for the park tree (its stem at bumper height). `trunk` is the stem's own radius, `crown` the crown's, `top` the highest point.
- **`clock.centres` and `clock.radius`**: the dials' centres in `clockBracket`'s frame and the dial's radius, 0.28. A dial is painted into a square of 0.56 (uv 0 to 1; u runs to the right as each side is read, v up) and turns its hands about the square's middle. Fill the square's corners with `clock.paper` (`#f1ecdf`): the drum behind is that colour out to its rim, so the square does not show. `clock.drum` is the drum's radius, `clock.out` how far the whole clock stands out.
- **`kiosk.radius`** (1.2) is the step and the roof, `kiosk.drum` (0.95) the body. **`phoneBox.footprint`, `sandBox.footprint`, `yardWoodpile.footprint`** are `{ from: [x, z], to: [x, z] }` on the ground. **`runner.size`** is `[9.0, 1.8]`, `runner.top` the height it lies at.
- `sandBox.shovel` is the top of the shovel's shaft (1.38; its grip reaches 1.48). `ropePost.radius` is the post's corner (it is 0.078 square).

## What differs from section 10.2

Only these; every other number in the rows is as 10.2 gives it.

| Part | 10.2 | Built |
| --- | --- | --- |
| `villa` | two storeys and an attic; 13 × 11 × 9.5 to the eaves | two storeys and a **tower** a storey higher (to 14.2), no attic windows in the roof: that is what the photographs of Oscars gate show. 13 × 11 is the house's own walls: the tower stands 0.9 forward of the origin's line, the veranda 2.2, the steps reach 3.44. |
| `villaB` | 11 × 10 × 8 | 8.0 is the eaves, the ridge is at 11.1; the wing stands 1.4 forward, the porch 2.0, the steps reach 2.86. |
| `gatePost` | 3.4 between | 3.4 between, 4.5 over all with the posts: that is the gap to leave in the fence. |
| `treeLinden` | 9 high, 6 across | 9.0 high, 5.9 across |
| `treePark` | 14 high, 11 across | 14.0 high, 10.4 × 10.8 across |
| `clockBracket` | 1.1 out from the wall | 1.09 out; the bracket is 1.76 high over all |
| `kiosk` | round, 2.4 across | eight-sided, 2.4 across the corners and 2.24 across the flats |
| `sandBox` | 1.2 × 0.7 × 0.8 | 0.8 is the back; the front is 0.62, the shovel reaches 1.48 |
| `ropePost` | 1.1 high | 1.1 high, 0.078 square |
| `runner` | 9.0 × 1.8 | 9.0 × 1.8, lying 0.03 over the ground |
| `yardWoodpile` | about 2.4 × 0.6 × 1.3 | 2.4 × 0.6 × 1.3 to the top of its snow (the stack is 1.02 high) |
| `washLine` | about 5 m long, 2 m high | 5.0 between the posts, 2.0 high |

## What the code needs to know

- **Draw both sides** of `fencePicket`, `gatePost`, `treeLinden`, `treePark` and `washLine` (they are in `bothSides`). Without it half of a tree's twigs are missing from any side.
- **Turn every tree a different way** (`rotation.y`): one linden turned by 37° or 47° steps down an avenue does not read as one tree repeated.
- **Tints:** a villa's walls take `tints.villas` (pale yellow, cream, light grey, pink, pale green), a fence `tints.fences`, the kiosk's woodwork `tints.woodwork`. `gatePost`, the trees, the clock and the rest have their own colours.
- **Villas stand back from the street.** A villa's origin is on its own wall, 7.0 or 6.5 m behind the fence. The fence goes on the pavement's back line.
- **`tramStop` is made for the street:** its bench's legs are drawn on the street's side and at its ends, not on the pavement's side, and the timetable faces the pavement.
- **`postBox` on a front of the street kit:** put its origin 7 cm before the wall's plane, because the ground floor's courses stand proud of it.
- **Thin layers.** The street kit keeps 5 cm between layers. These small things have thinner ones, as they are small and seen near: the dials 3 cm before the drum, the kiosk's papers and the telephone box's bars 1.5 to 3 cm, the post box's marks and the sand box's battens 1.2 cm. With a near plane of 0.3 m the thinnest hold to some 170 m and the dials to some 270 m, where each is a few pixels; with a logarithmic depth buffer they hold always.
- **`clockFace` is the bracket clock's pair of dials and nothing else:** two squares that look along +x and −x, 0.7 out from a wall. The row of `lmUniversity` names `clockFace` for the clock in its pediment; that clock needs one dial that looks along +z, so it wants a dial of its own (or a square the code lays there), not this part.
- **Two clock places of the street kit are behind a balcony:** a clock hung at `fronts.frontB.clock` stands inside the first floor's balcony, and one at `fronts.frontE.clock` is hidden in the middle part that stands forward, under its balcony. The other six hang free. Those places are the street kit's (M2) and are not changed here: hang no clock on `frontB` and `frontE`, or move the two places to a free pier.

## What it was built from

Photographs on Wikimedia Commons: Oscars gate 12, 15 and 17 and Josefines gate 16, 29 and 31 (the villas, the fences on a stone foot, the gate posts); the newspaper kiosk at Solli plass (Nasjonalbiblioteket); the red steel telephone boxes of 1932 at Bryggen in Bergen and on Bygdøy; a postcard with the old red post box; Karl Johans gate under snow (Nasjonalbiblioteket: the trees with snow along every limb, the guards of iron bars).

**Not after a photograph** (none was found, the shapes are the usual ones): the watchmaker's clock, the tram stop, the sand box, the rope post, the runner, the woodpile and the washing line.

**No words anywhere.** A white strip or band stands where lettering is (the tram stop's plate, the telephone box, the post box, the placards); the shop signs are the code's.

**What the photographs show and the kit does not:** the villas carry far more than 380 triangles hold (quoins, cornices on brackets, cast-iron balconies, carved verandas: here a balustrade is a plain parapet); their backs are blank walls; a linden has thousands of twigs, here it has 30 slivers; the kiosk's glass shows papers as flat colours.

## Check pictures

`build.py --only drive-town --render <a folder that is not committed>` draws 171 pictures: the street kit's 68, unchanged, and

- `town-part-<name>*.png`: every new part alone from four sides (the villas from six), tinted and drawn from both sides as the game will; `clockBracket` with its dials;
- `town-homansbyen-*.png` (10): 100 m of a Homansbyen street, eight villas in their gardens with fences, gates, lindens on the kerbs, park trees in the gardens, banks open at every gate, lamps; from the chase camera 2.5 m up, from both sides, at a gate, from above and from the far end;
- `town-avenue-*.png` (6): lindens every 9 m on both kerbs with banks, houses on one side, a park on the other;
- `town-dressed-*.png` (9): the street kit's street again with the kiosk, the telephone box, the post box, the sand box, the tram stop and two clocks in it;
- `town-yard-*.png` (6): the yard behind `frontD`'s gateway with two woodpiles and the washing line, from the street through the gateway, as the car comes by, from inside and from above.

All were looked at. What they showed and what was done: the villa over its budget (two back windows and the back eave's boards went), its balcony rail too dark (a pale balustrade), the wooden villa's corner boards through the roof (shortened), the lindens' first crowns too thin and their limbs white from one side only (rebuilt: four-sided limbs with snow on both upper sides), flat ironwork lost from one side (see below), the post box's snow standing up like an ear (laid on the front), the shovel's grip like an arrow's head (turned), a clock hidden on `frontE` (the two places above). From the chase camera a car never sees through `frontD`'s gateway into the yard, the passage is too long for the angle: the yard shows only to a camera that looks along the passage.

## For whoever works in `drive_town.py` next

- The street kit's code is as it was. The additions are new constants, builders and picture functions after it, `import bmesh`, 17 entries in `BUDGET`, a loop over `NEW_BUILDERS` and the new meta in `build()`, and in `check_pictures` one `continue` (the old loop skips the new parts, which have pictures of their own) and the calls at its end.
- New helpers that a landmark might use: `on_wall` (build in a wall's own frame), `arch` and `win_arch` (a round-headed window), `eave` (boxed eaves with snow), `verge` (a carved bargeboard), `steps`, `limb`, `twig`, `snow_lump`, `flipped` and `stand` (a part in a picture as the game draws it, both sides where `bothSides` says so), `lay_garden`, `lay_lamp`, `lay_road`.
- **Two faces on the same corners become one.** `B.obj()` merges corners that coincide and with them a face laid back to back on another, so a flat piece that must be seen from both sides needs its two faces a few millimetres apart (the clock's ironwork and the shovel are 8 mm), or the part goes in `bothSides`.
