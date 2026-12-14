# The landmarks of the drive to Bislett

`drive_landmarks.py` builds the landmarks of `DRIVE.md` §10.2 and writes them to
`public/games/vikersund-gp/assets/models/drive-landmarks.vgm`, with `meta.driveLandmarks`.

```bash
blender --background --factory-startup --python vikersund-gp/models/build.py -- --only drive-landmarks
# add  --render <a folder that is not committed>  for the check pictures
```

5,829 triangles in eleven parts, 178.3 kB. Two builds give the same bytes.

## The parts

A landmark's frame is a front's: the origin at the middle of its foot on the pavement's back line, it looks along
+z (the street), x runs along the street, metres. Where a part's frame is something else, the table says so.
Plaster is `paint` in a light shade (the game tints it; `meta.driveLandmarks.tints` has a tint for each such part);
brick, stone, glass, woodwork, iron, bronze and snow are `solid`. No part uses `second`.

| Part | Triangles (ceiling) | What it is, and its frame |
| --- | --- | --- |
| `lmPalace` | 1,125 (1,140) | The Palace's front to Slottsplassen, 100 m, 18 m deep. The origin is the middle of the main wall's foot; the arcade under the columns stands 6.4 m forward of it, the end pavilions 0.8 m. |
| `lmPalaceTerrace` | 160 (160) | The half ring of balustrade round the statue at the square's east end, two lamp standards, six steps down the hill. The origin is the half ring's middle (where the statue stands); the steps go down along +z. Radius 30 m. |
| `lmStatue` | 347 (360) | Karl Johan on horseback. The origin is the middle of the plinth's foot; he rides along +z (away from the Palace). 10.5 m high. |
| `lmUniversity` | 900 (900) | The University's middle building: the temple front, a wing to each side, two statues before the wings. 60 m wide, 18 m deep; the porch and steps come 8.6 m forward of the wings' wall. |
| `lmUniversityWing` | 297 (300) | One of the two side buildings, built as the west one: its end (30 m) to the street on +z, its long side (45 m) with the pedimented middle and three doors on +x, towards the square. Mirror it in x for the east one. |
| `lmClockFace` | 2 (4) | The University's clock: a square dial of 1.8 m, in `lmUniversityWing`'s frame (it goes where the west building goes, not mirrored). uv 0–1 across the square, twelve o'clock at v = 1: the code paints the dial and turns the hands. |
| `lmTheatre` | 791 (800) | Nationaltheatret. Its long north side (46 m) is on +z, towards Karl Johans gate; the main front with the columns looks along −x; the stage house is at +x. 24 m deep. Two statues stand before the main front, at x = −32. |
| `lmGallery` | 510 (520) | The National Gallery from Universitetsgata, 50 m, 14 m deep; the middle stands 1.2 m forward and the steps 3.4 m. |
| `lmHospital` | 480 (480) | The old Rikshospitalet's wall on Pilestredet, 60 m: the wall, the gate (shut), the lodge, a ward pavilion 9 m behind the wall, three bare trees. Built to be seen from the street side only: the wall, the lodge and the pavilion have no backs. |
| `lmBrewery` | 619 (700) | The brewery on Pilestredet, 70 m, 12 m deep, the chimney 21 m behind the street wall. |
| `lmSquareRing` | 598 (600) | One sixth of St. Olavs plass's ring of fronts: six flat stretches of 10° on a radius of 26 m. The origin is the middle of the arc's foot; the place's centre is at (0, 0, 26). Six pieces turned 60° apart close the ring. A piece is left out where a street leaves the place, so both ends (on the ring's radii, 14 m long) are fronts onto that street: the same three storeys, five windows in the front's rhythm with a door in the middle, the belt, the sill course and the cornice returned along them, the roof hipped down to each end. Only the straight back wall is plain. |

Total: 5,829 of 5,964.

## `meta.driveLandmarks`

`parts.<name>` holds, for every part, `width`, `depth`, `height`, `top` (the highest point, measured) and `outline`
(a collision outline: (x, z) corners in the part's frame). `tints` suggests a tint for each `paint` part. Besides:

- **`lmPalace`**: `front`, `cornice`, `parapet`; `arcade` (its box, wall thickness, the seven arches with their
  places and turns, an arch's width, springing and crown: it is open, a car can pass under it); `columns`; `door`;
  `steps` (`treads: 0`, see below; `princessStarts` at the main door, `through` the middle arch, `carWaits.at` and
  `.heading` on the apron before the arcade); `flagstaff.foot` and `.top`; `balcony`; `sentries`; `lamps`.
- **`lmPalaceTerrace`**: `radius`, `wall`, `arc`; `outline` is the wall's line on the +x side (mirror it for the
  other); `steps` (width, top, foot, treads, rise, tread); `lamps`.
- **`lmStatue`**: `looks`; `plinth` (the three steps, the base, the die and the cap, each with its half sizes and
  top); `bronze`.
- **`lmUniversity`**: `front`, `cornice`; `porch` (its box, floor, ceiling, door); `columns`; `steps`; `pediment`;
  `flagstaff`; `lamps`; `statues`; `wings`: where the two side buildings stand in this part's frame
  ((∓47, 0, 49), the east one mirrored).
- **`lmUniversityWing`**: `cornice`; `pediment` (it looks along +x); `doors`; `clock.centre`, `.radius`, `.looks`.
- **`lmClockFace`**: `on` (`lmUniversityWing`), `centre` (0, 7.8, 0.2), `radius` 0.9, `looks`.
- **`lmTheatre`**: `cornice`; `mainFront` (looks along −x; its middle, half width, apex, the three doors);
  `stageHouse`; `dome`; `sideDoor`; `statues`.
- **`lmGallery`**: `front`, `cornice`; `middle`; `door`; `steps` (the landing and the two flights).
- **`lmHospital`**: `wall` (its top, the railing's top, the piers); `gateway` (`at`, `width` 3.2, `springing`,
  `height`, `shut: true`, `through: false`); `lodge`, `pavilion` (an outline and heights each); `trees`.
- **`lmBrewery`**: `eave`; `outlines` (the two boxes either side of the open gateway; `outline` is the whole block);
  `gateway` (`at`, `width` 3.2, `springing`, `height`, `through: true`, `from` the street face `to` the yard,
  12 m); `gable` (and the `hoist`'s end); `chimney.at`, `.top` (the smoke is the code's) and `.radius`.
- **`lmSquareRing`**: `cornice`; `centre`, `innerRadius` 22, `frontRadius` 26, `backRadius`, `arc` 60, `pieces` 6;
  `doors`.

## The photographs worked from

All on Wikimedia Commons (looked at in a browser, none copied into the project), and the article
"Universitetsbygningene" on no.wikipedia.

- **The Palace and the statue**: `Det kongelige slott Kulturmiljø Hovedaksen – Slottet Oslo 2026-01-14 06.jpg`
  (the front in snow; the axes and heights are measured from it), `… 07.jpg`, `… 09.jpg`,
  `The front entrance of the Royal Palace, Oslo (2021).jpg`, `Slottet oslo 2.jpg`,
  `Slottet, Oslo - Riksantikvaren-T001 01 0107.jpg`, `Slottet - no-nb digifoto 20150217 00210 NB MIT FNR 16719.jpg`,
  `Karl Johan full.jpg`, `Karl johan statue 2.jpg`.
- **The University**: `Domus media Oslo 2022-08-17 01.jpg` and
  `2025-09-27-Bygningen-Domus-Media-Karl-Johans-gate-Oslo.jpg` (measured), `Domus academica Oslo 2022-08-17 01.jpg`,
  `Universitetet i Oslo sentrum.jpg`, `35 Oslo. Universitetet - no-nb digifoto 20151127 00197 bldsa PK09924.jpg`,
  `1180 Oslo. Universitetet … PK09921.jpg`.
- **The theatre**: `Nationaltheatret NE.jpg`, `Nationaltheatret Oslo 2022-08-17 03.jpg`,
  `Nationaltheatret side view.JPG`, `153 Oslo. Nationaltheatret … PK09846.jpg`.
- **The gallery**: `2025-09-28-Nationalgalerie-…jpg`, `Nasjonalgalleriet - "Streifzug" durch die Stadt Oslo. 02.jpg`,
  `Universitetsgata 13 Oslo 2026-01-14 01.jpg`, `… 02.jpg`.
- **The brewery** (Frydenlund): `Frydenlunds bryggeri fasade mot Pilestredet.jpg`, `… port mot Pilestredet.jpg`,
  `… murverk over inngang ….jpg`, `Frydenlund Bryggeri - no-nb digifoto 20160203 00062 NB NS 000706Z.jpg`.
- **The hospital**: the postcards `9282 Oslo. Rikshospitalet … PK09682`, `1027 Kristiania Rigshospitalet … PK09653`,
  `1025 … PK09677`.
- **St. Olavs plass**: `St. Olavs plass, Oslo, 1903, OB.Y1336.jpg`, the postcards `… PK08179`, `PK08180`, `PK08182`,
  `St. Olavs plass 2, Oslo.jpg`, `St Olavs plass Oslo 2026-01-14 01.jpg`.

## What differs from the plan

- **There are no steps and no terrace at the Palace's foot.** The arcade under the columns is an open carriage
  porch, and the main door is inside it. The steps and the terrace of the photographs are at the far end of the
  square: a half ring of balustrade round the statue, with broad steps on the axis down the hill. So there is one
  part more than the plan lists, `lmPalaceTerrace`, paid for out of the Palace's 1,300 (1,125 + 160 = 1,285), and
  the Palace's `steps` in the meta has `treads: 0` and says where the Princess starts (the door), which arch she
  walks out through and where the car waits (on the apron before the middle arch).
- **The Palace's pediment is 26.05 m high**, not 25. The flagstaff is bare, to 34.3 m: the standard is down, and no
  landmark has a `second` zone.
- **The statue's plinth is red granite** on three low steps, and its die is 2.9 m wide, not 2.2. The King rides
  bare-headed, his hat in his lowered right hand.
- **The University's pediment has no clock**: it has a dark field with a group of bronze figures. The clock of the
  photographs is in a window of the west side building's end towards the street; which window is my assumption
  (the middle one upstairs). It is the part `lmClockFace` (named so because `clockFace` is the watchmaker's in the
  town file): 2 triangles, a square the code paints a round dial on.
- **The side buildings' pediments face the square**, not the street: each has a three-axis middle with three doors
  on its long side. The street end has seven axes (read from the photographs' rhythm, not counted on a plan). The
  University's wings have six axes each. Older photographs show the buildings ochre; the tint stays the plan's
  pale grey.
- **Nationaltheatret's main front faces east, not Karl Johans gate.** The street sees its long north side; the
  columns, the pediment and the two statues (Ibsen and Bjørnson) are at the −x end. The stage house's ridge is at
  23.0 m and the dome's lantern at 24.3 m, a little over the plan's 22.
- **The hospital's pavilion is pale plaster under a hipped roof**, not a brick gable: that is what the postcards
  show. I found no photograph of the wall and the gate on Pilestredet; the wall, the lodge and the shut gate are
  built as the plan describes them.
- **St. Olavs plass's old fronts are three storeys, 15 m**, not five storeys and 19 m.
- **The ring piece's ceiling is 600, not the plan's 420**: its two ends were plain walls and are now fronts onto
  the streets that leave the place. To pay for them the piece lost the sill course under its top windows and one
  of its three chimneys; the first floor's sill course carries snow all round instead.
- **The brewery carries no lettering**: no maker's names on the models.
- The gallery, the theatre and the brewery have depths the plan does not give (14, 24 and 12 m).

## Left undone

- The places of the Palace's sentry boxes and lamp standards, and of the statues before the University's wings, are
  by eye.
- OpenStreetMap could not be opened, so plan measures (the terrace's radius of 30 m, the University square's 64 m)
  are estimates from the photographs.
