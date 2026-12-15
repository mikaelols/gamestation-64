# The traffic's second kit: vehicles from nine downloaded models

`drive_cars_b.py` writes `public/games/vikersund-gp/assets/models/drive-cars-b.vgm` with `meta.driveCarsB`. It is a
second set of traffic for the drive to Bislett: seven cars, a bus and three trams, in the frames of `drive_cars.py`
so the game can stand one wherever it stands `carSaloon`, `carSmall`, the bus or the tram today. The first kit is
untouched. 11 vehicles, 42 parts, 164,034 triangles, the file 3.52 MB (3,692,896 bytes). No pictures are shipped.

They are here for their looks, at the user's wish, not because they all belong in Oslo in February 1952: see
"For the user to judge" at the end.

## Where the source files must lie

The downloads are not in the repository and must never be committed. The script looks for these, each as
`<folder>/source/<file>`:

| folder | file |
| --- | --- |
| `volvo-pv36-carioca-1936` | `Volvo PV36 ready.fbx` |
| `volvo-pv654-sedan-free-v2` | `Volvo pv654 export.fbx` |
| `ford-model-a-v2-downloadable` | `Ford Model A.fbx` |
| `ford-model-a-downloadable` | `Model A.fbx` |
| `ford-model-t-v2-downloadable` | `Model Tt big.fbx` |
| `1936-cord-812-look-alike-3d-model` | `Cord_812_export.fbx` |
| `1920s-pierce-arrow` | `81c1c0164d6946faacc0b91f37a4aa5d.obj` |
| `free-1950s-american-bus-based-on-gmc` | `BusVintageAnimated.blend` |
| `ktm5-versions-all` | `ktm5_versions_all.fbx` |

and their pictures in `<folder>/textures/`, in the folder named by the environment variable `VGP_ASSETS`, else in
`vikersund-gp/Assets/` of this checkout, else in the same place of any checkout above it (so a worktree under
`.claude/worktrees/` finds the main checkout's). Without them `--only drive-cars-b` stops with a message.

The files are read as data only: the FBX and OBJ importers, and for the `.blend` its objects appended with scripts off
(`--disable-autoexec` on the command line and `use_scripts_auto_execute = False`). Nothing from a download is run,
and everything imported is removed again before the parts are built.

```
blender --background --factory-startup --disable-autoexec --python vikersund-gp/models/build.py -- --only drive-cars-b [--render <folder>]
```

A build takes about seven minutes (eleven with the check pictures). `VGP_B_ONLY=bBus,bCoupe` builds only some
vehicles, for trying a change; the file written is then not the whole kit. `VGP_B_LOOK=class,x0,y0,z0,x1,y1,z1`
prints the pieces of a class (or `*`) inside a box, for finding lettering.

## Credits

The makers' names appear here and in `meta.driveCarsB.credits` only; no part name or label in the meta carries one.

Confirmed CC Attribution (http://creativecommons.org/licenses/by/4.0/): these must be shown wherever the game lists
its credits.

- `bSaloon33`: "Volvo PV654 Sedan Free v2" by Libau Media,
  https://sketchfab.com/3d-models/volvo-pv654-sedan-free-v2-65f8f21ef0824e62b9fe36d17ebd8b99
- `bSmall30`: "Ford Model A V2 Downloadable" by Libau Media,
  https://sketchfab.com/3d-models/ford-model-a-v2-downloadable-7c5b1727026b407baa67a10ba9e2be23
- `bBus`: "FREE 1950s American Bus (Based on GMC)" by Libau Media,
  https://sketchfab.com/3d-models/free-1950s-american-bus-based-on-gmc-1d25256110b3457cb6b611e28e22674b

**Licence to be confirmed by the user** (title from the folder, author only where a file gives one):

- `bSaloon36`: "Volvo PV36 Carioca 1936" by Libau Media; licence and address not confirmed.
- `bSmall30B`: "Ford Model A Downloadable"; author not given in the files.
- `bTourer`: "Ford Model T V2 Downloadable"; author not given in the files.
- `bCoupe`: "1936 Cord 812 look-alike 3D model"; no author given, the file carries the words "ROBIN MIKKELSSON" as a
  text object.
- `bLimo20`: "1920s Pierce Arrow"; author not given in the files.
- `bTramCream`, `bTramGrey`, `bTramWorks`: "KTM-5 versions all"; author not given in the files.

Until those six are confirmed the vehicles should not be shipped to players.

## What was changed from the downloads

For every vehicle: brought to real size and turned into the game's frame; decimated, and what cannot be seen from
outside removed (engines, undersides, interiors below the window line, doubled surfaces); materials turned into zones
with a colour at every corner, the pictures read into those colours; one wheel made a part of its own, straightened
where the download had it steered; a far level, a thin separate cover of snow and blank light plates added. Besides:

| vehicle | taken off or changed |
| --- | --- |
| `bSaloon36` | the ground, the engine, the emblem on the grille, the foreign plate |
| `bSaloon33` | the author's text, two flags, the badge on the radiator, the foreign plate |
| `bSmall30` | the author's text, the badge on the radiator |
| `bSmall30B` | the blue oval badge, the foreign plate |
| `bTourer` | the lettering on the radiator, the author's two text objects (one a signature across the door), a doubled wheel |
| `bCoupe` | the text object beside the car |
| `bLimo20` | nothing taken off; its three colour pictures read into corner colours |
| `bBus` | the bus stop, the grass, the company's names, the fleet number, the adverts (now body colour), the destination, the foreign plates; the maker's letters pressed into the front covered by a plain strip; repainted in the first kit's red and cream; blank destination boards added; its animation not used |
| trams | three of the file's five cars taken; bolts and springs of the bogies left out; the bogies narrowed from 1.64 m to the 1.435 m gauge; the collector folded down to a wire at 4.9 m |

Which trams, and why: the file holds five versions of one car. Taken are the plain cream car with a red band
(`bTramCream`: the one that reads most simply as a town tram), the grey and dark red one (`bTramGrey`: a second
livery, so two trams meeting are not the same car twice) and the brown car with plated windows, a snow plough and a
stove pipe (`bTramWorks`: a works car to park on a siding, fitting for February). Left out: the white car dressed
for a wedding, and the one with pipes on its roof.

## Method, in the order the script does it

1. Import as data; every triangle into one soup in the game's frame with the source's own corner normals.
2. Rules by material and object name give each triangle a class, or drop it.
3. Scale to the real length; the origin from the wheels.
4. Decimate (Blender's collapse), then remove what no ray from 73 directions around and above can reach. Panes are
   see-through for this test at the near level, so the seats behind them stay; panes, lamps and tail lamps are kept
   out of the collapse and added back whole. Surfaces seen only from behind are turned, seen from both sides doubled.
   The ratio is tried again until the count is on target.
5. Normals are taken from the nearest point of the source's surface, so a collapsed body shades as smoothly as the
   download, with hard edges where the download has them. `vgpm.py` already carries a normal for each corner: the
   writer and the file format are unchanged.
6. Snow: faces that look up (more than about 30 degrees from upright does not count) with free sky above, in patches
   over 0.12 m², raised 2.2 cm, 0.4 cm at the rim. Ribs and rails a hand's width above do not count as cover.

## The frame, as the first kit

Metres. Origin on the road under the middle of the wheelbase (trams: the car's middle), +x forward, +y up, +z right.
The wheel part has its axle along z, the outer face toward +z; a wheel at z < 0 is turned half round (`rotation.y = π`).

## The vehicles

Sizes are length × width × height; the width is the body's, `widthOver` in the meta is with mirrors.

| name | what | real length used | size (m) | near | wheel | far | snow | drawn near |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `bSaloon36` | streamlined saloon of 1936, dark red, white walls | 5.0 m | 5.01 × 1.79 × 1.78 | 9,544 | 809 | 2,226 | 260 | 12,780 |
| `bSaloon33` | upright saloon of 1933, green with black wings, spare on the side, trunk | 4.6 m | 4.60 × 1.82 × 1.98 | 9,231 | 796 | 2,252 | 300 | 12,415 |
| `bSmall30` | two-door saloon about 1930, dark green and black, wire wheels | 3.9 m | 3.91 × 1.91 × 1.92 | 8,845 | 810 | 2,129 | 259 | 12,085 |
| `bSmall30B` | the same kind in cream yellow with a black top, spare at the back | 3.9 m | 3.91 × 1.95 × 1.99 | 8,888 | 827 | 2,137 | 260 | 12,196 |
| `bTourer` | tall black car of the early 1920s on wooden wheels | 3.6 m | 3.63 × 1.73 × 1.97 | 8,650 | 799 | 2,144 | 260 | 11,846 |
| `bCoupe` | low streamlined coupé of 1936, dark red, no running boards | 4.9 m | 4.90 × 2.00 × 1.71 | 9,553 | 800 | 2,300 | 300 | 12,753 |
| `bLimo20` | large 1920s limousine, light blue under dark blue, lamps in the wings | 5.3 m | 5.30 × 2.24 × 2.43 | 9,429 | 814 | 2,286 | 170 | 12,685 |
| `bBus` | town bus of about 1950, engine at the back, red under cream | as downloaded | 10.03 × 2.55 × 3.01 | 16,938 | 1,113 | 3,511 | 139 | 19,164 |
| `bTramCream` | boxy tram car, pale cream with a red band | 12.9 m body, 2.5 m wide | 12.88 × 2.56 × 4.90 | 15,068 | - | 3,300 | 42 | 15,068 |
| `bTramGrey` | the same in grey and dark red | the same | 12.88 × 2.56 × 4.90 | 15,116 | - | 3,326 | 42 | 15,116 |
| `bTramWorks` | works car: brown, plated windows, plough, stove pipe | the same | 13.88 × 2.56 × 4.90 | 15,033 | - | 3,255 | 69 | 15,033 |

"Drawn near" is the body and its turning wheels (four for a car, two for the bus). The far level is one part with
plain twelve-sided wheels in place, about a fifth of the near level, for vehicles more than `farFrom` (40 m) away.
All eleven at the near level are 151,141 triangles; at the far level 28,866. The first kit's cars are a few hundred
triangles each, so this kit is some thirty times heavier: the game should show few of them near at once.

The bus: the download is 10.03 m long at its own scale, with a wheelbase of 5.79 m, against the 10.7 m asked for. It
was left at 10.03 m, which is right for this kind of bus and turns tighter. The first kit's bus is 9.4 × 2.45 m, so this one is
0.6 m longer and 0.1 m wider (2.55 m; a lane is 3.5 m; 3.19 m over the mirrors): whether it takes the route's corners
as that bus does has not been tried in the game. Its rear twin wheels are fixed in the body; the two front
wheels are the wheel part.

The trams run on 1.435 m and reach the wire at 4.9 m. They are 12.9 × 2.56 m; the first kit's `tramNew` is
15.4 × 2.5 m and `tramOld` 9.8 × 2.2 m. The new cars are wider than the first kit's too (1.7 to 2.2 m against
1.45 to 1.8 m): `box` gives each one's footprint. The works car has
no collector (its `collector` is `null`): it is to stand, or be pushed.

## Parts

For each vehicle `<name>` (near body), `<name>Far`, `<name>Snow`; for the cars and the bus `<name>Wheel`; for the bus
`bBusSign`: two blank boards (`#f4f0e2`), over the windscreen and on the right side, each taking the whole of a
picture (uv 0..1) so the game can letter them. The trams have no sign part.

Snow is a part of its own, not in the body as in the first kit, so the game may leave it off. One snow part serves
both levels.

## Zones

The zone byte of each corner (`meta.driveCarsB.zones`):

| zone | number | drawn as |
| --- | --- | --- |
| `paint` | 0 | corners white: × the car's colour, by default the entry's `paint` (the download's own) |
| `solid` | 1 | the corner's colour as it is (black wings, rubber, frames, the interior) |
| `second` | 2 | corners white: × the entry's `second` (roofs, the bus's cream, the trams' band) |
| `chrome` | 3 | bright metal: wants a reflection |
| `glass` | 4 | panes: want a tint; drawn once, facing out |
| `lamp` | 5 | head lamps' lenses |
| `tail` | 6 | tail lamps and blinkers |
| `tyre` | 7 | tyres |
| `white` | 8 | white walls |
| `wood` | 9 | wooden spokes |
| `cloth` | 10 | soft tops and seats |
| `plate` | 11 | number plates, blank and light (`#e6e3d8`, 0.30 × 0.10 m) |
| `snow` | 12 | the snow parts |

Today's reader (zone 0 × paint, zone 2 × second, everything else as its corner colour, one material) draws the kit
correctly as it is, lit by the light baked into the corners. For a shine, a reflection or a tint, the triangles of a
part are sorted by zone and `groups` gives the runs, so a part can be drawn with one material for each zone without
looking at the corners.

## `meta.driveCarsB`

- `order`: the eleven names. `zones`: the table above. `farFrom`: 40. `snow`: `{colour, deep}`. `credits`: nine
  entries `{vehicle, title, author, licence, licenceUrl, url, changes}`; an entry's `credit` is its index here.
- `vehicles.<name>`:
  - `what` (a plain description), `part`, `far`, `farFrom`, `parts` (`snow`, and `sign` for the bus);
  - `size` [L, W, H], `front`, `rear` (x of the ends), `widthOver`, `box` [[rear, 0, −W/2], [front, H, W/2]] for
    collisions;
  - `axles` (x of each), `wheelbase`, `track`, `wheel` `{part, radius, width, at: [[x, radius, z], …]}`: front left,
    front right, rear left, rear right (the bus: the two front wheels only). Trams: `wheel.part` is `null`, `gauge`
    1.435, `collector` `{at, top, width}` or `null`, `doorsSide` 1 (doors on +z);
  - `lamps` `{head: [[x, y, z], [x, y, −z]], tail: […]}`; `plates` `[{at, towards, size}]` (already in the body);
    `signs` `[{at, size, normal}]` for the bus;
  - `paint`, `second`: the default colours; `zones`: for each class in the vehicle its zone number and the source
    material's `colour`, `roughness`, `metalness` (and `opacity` for glass and lamps);
  - `groups` `{near, wheel, far}`: lists of `[zone, first triangle, count]`;
  - `tris` `{near, wheel, snow, far, drawn}`; `credit`.

## Check pictures

With `--render <folder>`, for each vehicle: near level with snow from the front quarter, the side, the rear quarter
and above; near level bare from both quarters, straight ahead and straight behind; far level from the four views;
`b-<name>-size.png` beside the first kit's limousine and `carSaloon` and a walker from `drive_people.py`; and
`b-street-chase.png` (from 6 m behind the limousine, 2.5 m up, the kit driving, meeting and parked, with snow),
`b-street-above.png`, `b-street-far.png` (the far levels at their distance). 146 pictures; they are not committed.

Checked: two builds give the same bytes; no part is over its budget; every other model file is byte for byte as it
was; no maker's name in a part name or outside `credits`.

## For the user to judge

- The trams are Soviet cars of the 1970s, the bus is an American city bus (Oslo's were not like it), the coupé and
  the large limousine are American luxury cars that were rare or unknown in Norway, and the cars of 1920 to 1930
  would have been thirty years old in 1952: a few were still about, not many.
- The trams have doors on the right side only (`doorsSide`).
- `bCoupe` keeps the download's very wide white walls (its tyres read as white) and its open driver's window.
- `bSmall30B` keeps a small blank oval on the radiator shell (no letters); `bTourer` its winged radiator cap; the bus
  two tow hooks by the front plate.
- `bTourer` and `bSmall30B` have one tail lamp, as such cars had; the meta mirrors it to both sides.
- At the far level the trams' panes and the bus's front doors are rough close up; they are meant for 40 m and more.
