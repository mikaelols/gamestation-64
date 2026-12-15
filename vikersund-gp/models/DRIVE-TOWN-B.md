# The town's second kit: buildings from two downloaded packs

`drive_town_b.py` writes `public/games/vikersund-gp/assets/models/drive-town-b.vgm` and thirteen pictures in
`public/games/vikersund-gp/assets/models/drive-town-b/`. It is a second set of house fronts for the drive to Bislett,
to stand in place of `drive_town.py`'s `front*` parts; the first kit is untouched. 31 buildings, 104 parts,
76,354 triangles, the file 2.69 MB, the pictures 2.49 MB together.

## Where the two source files must lie

The packs are not in the repository (30 MB). The script looks for

- `brownstone_building_set_-_low_poly_model.glb`
- `old_building_pack__lowpoly.glb`

in the folder named by the environment variable `VGP_ASSETS`, else in `vikersund-gp/Assets/` of this checkout, else
in the same place of any checkout above it (so a worktree under `.claude/worktrees/` finds the main checkout's).
Without them `--only drive-town-b` stops with a message; a build of everything reaches it last.

## Credits (CC-BY-4.0: these must be shown wherever the game lists its credits)

- "Brownstone Building Set - Low poly model" by Daniel Zhabotinsky, CC-BY-4.0,
  https://sketchfab.com/3d-models/brownstone-building-set-low-poly-model-b15e6344acd844eabc823e1cc8332574
- "Old Building Pack | Lowpoly" by Fridqeir, CC-BY-4.0,
  https://sketchfab.com/3d-models/old-building-pack-lowpoly-081eccb97be8429c83b2e9fb407727e7

Licence: http://creativecommons.org/licenses/by/4.0/. The same is in `meta.driveTownB.credits`, with the changes.

## What was changed from the downloads

Brownstone pack: each of its 28 buildings moved to its own origin (no scaling, no change of shape); its meshes joined
by picture; faces' uv moved by whole pictures toward 0 (the look is the same); the ten base-colour pictures halved
(2048 to 1024, the wall 1024 x 2048 to 512 x 1024, the masked one kept at 512 x 1024) and saved as WebP at quality 88;
normal, roughness and specular maps left out; the masked picture's alpha made from the alpha of its specular map (the
download's base colour has none); a snow part added.

Old pack: each house is four copies of one wall. One copy is kept as the front; the side walls, the back, the
parapets and a flat dark roof are built by the script, the walls tiled with a patch of plain brick from the same
picture (every other tile mirrored); the house is made 8 m deep; pictures saved as WebP (1024, as downloaded); a snow
part added. The pictures themselves, graffiti and shop fronts included, are as downloaded.

## Scale

Both packs are used at 1: no number applied. Measured against a 0.9 x 2.1 m board and 3 m bands (`townb-scale.png`
of the check pictures): the brownstones' doors are 2.2 to 2.4 m, their storeys 3.0 to 3.4 m (nbFlat4: a shop and six
storeys in 21.0 m); the old houses' doors are about 2.1 m under a fanlight, two storeys in 6.1 to 6.6 m.

## The frame

As a front of `drive_town.py`: the origin at the middle of the foot of the street wall, on the pavement's back line;
the building faces +z, x along the street, y up, metres. `width` is the body's width at its foot; the body is
centred on x = 0. Steps, awnings, cornices and fire escapes stand forward of z = 0 (`forward`), a few things hang
past the body's ends (`beside`).

## The buildings

Metres. "Forward": how far anything reaches before the front line, below 2.6 m (stoops, steps) and above it (awnings,
cornices, fire escapes, signs). "Beside": how far anything reaches past the body's left / right end.

| Building | Width | Depth | Cornice | Top | Triangles | Snow | Forward (ground / above) | Beside (left / right) | Pictures |
|---|---|---|---|---|---|---|---|---|---|
| `nbClassic1` | 19.30 | 21.25 | 13.07 | 13.22 | 1800 | 123 | 1.80 / 0.50 | 0.03 / 0.04 | flr1 |
| `nbClassicComplex1` | 30.00 | 20.91 | 9.02 | 9.10 | 1412 | 150 | 1.74 / 0.27 | 0.00 / 0.00 | flr1, flr2 |
| `nbClassicComplex2` | 29.00 | 21.00 | 12.79 | 12.86 | 3066 | 150 | 2.56 / 1.00 | 0.00 / 1.01 | first, flr2, flr5 |
| `nbCommercial1` | 20.28 | 21.44 | 9.92 | 10.39 | 1699 | 56 | 0.00 / 1.47 | 0.00 / 1.45 | flr5, flr7 |
| `nbCommercial1C` | 20.28 | 21.45 | 15.70 | 16.16 | 2457 | 74 | 0.00 / 1.00 | 0.00 / 1.00 | flr5, flr7 |
| `nbFlat1` | 30.00 | 20.00 | 21.75 | 22.72 | 3976 | 150 | 0.13 / 1.38 | 0.00 / 0.00 | first, flr2, flr6, masked |
| `nbFlat12` | 11.92 | 19.22 | 18.55 | 18.73 | 2713 | 142 | 0.99 / 1.38 | 1.40 / 0.00 | first, flr4, masked |
| `nbFlat12B` | 11.92 | 19.22 | 18.55 | 18.73 | 2741 | 148 | 0.99 / 1.38 | 1.40 / 0.00 | first, flr4, masked |
| `nbFlat12C` | 11.92 | 19.22 | 18.55 | 18.73 | 2741 | 139 | 0.99 / 1.38 | 1.40 / 0.00 | flr5, flr7, masked |
| `nbFlat2` | 28.39 | 20.00 | 20.93 | 20.99 | 2742 | 64 | 0.13 / 1.40 | 0.00 / 0.00 | flr3, flr6, masked |
| `nbFlat3` | 20.00 | 20.00 | 20.47 | 21.13 | 3592 | 68 | 0.12 / 1.44 | 0.00 / 0.00 | flr1, flr7, masked |
| `nbFlat4` | 10.00 | 20.01 | 20.89 | 21.04 | 863 | 26 | 0.10 / 0.47 | 0.00 / 0.00 | first, flr2 |
| `nbFlat5` | 20.00 | 20.00 | 21.71 | 21.80 | 3378 | 144 | 0.13 / 1.47 | 0.00 / 0.00 | first, flr3, masked |
| `nbFlat6` | 30.00 | 20.00 | 20.93 | 20.99 | 2179 | 32 | 0.12 / 0.98 | 0.00 / 0.00 | first, flr1 |
| `nbFlat6B` | 30.00 | 20.00 | 13.34 | 13.40 | 1545 | 20 | 0.12 / 0.48 | 0.00 / 0.00 | first, flr1 |
| `nbFlat7` | 20.00 | 20.01 | 20.93 | 20.99 | 3456 | 124 | 0.00 / 1.43 | 0.00 / 0.00 | first, flr3, masked |
| `nbFlat7B` | 20.00 | 20.11 | 13.34 | 13.40 | 1856 | 58 | 0.00 / 1.32 | 0.00 / 0.00 | first, flr3 |
| `nbFlat8` | 10.00 | 20.00 | 20.93 | 20.99 | 1367 | 60 | 0.23 / 1.43 | 0.00 / 0.00 | first, flr5, masked |
| `nbFlat9` | 30.00 | 20.47 | 20.36 | 20.38 | 4068 | 150 | 0.83 / 1.22 | 0.00 / 0.00 | flr4, flr7, masked |
| `nbFlat9B` | 30.00 | 20.48 | 12.72 | 12.75 | 1773 | 150 | 0.83 / 0.80 | 0.00 / 0.00 | flr4, flr7 |
| `nbFlat9C` | 30.00 | 20.47 | 20.31 | 20.34 | 4068 | 150 | 0.83 / 1.22 | 0.00 / 0.00 | flr5, flr7, masked |
| `nbFlatComplex1` | 68.28 | 20.00 | 16.51 | 16.56 | 2333 | 150 | 0.14 / 0.56 | 0.00 / 0.00 | first, flr1, flr2 |
| `nbFlatComplex2` | 64.66 | 20.00 | 16.93 | 17.01 | 1085 | 106 | 0.21 / 0.56 | 0.00 / 0.00 | flr2, flr4, flr7 |
| `nbHarlem1` | 10.15 | 27.11 | 15.25 | 15.43 | 1103 | 66 | 1.53 / 0.88 | 0.00 / 0.00 | flr1, wall |
| `nbHarlem1B` | 30.44 | 27.12 | 15.25 | 15.43 | 3045 | 126 | 1.52 / 0.87 | 0.00 / 0.00 | flr1, wall |
| `nbLowrise1` | 30.45 | 30.45 | 13.51 | 13.94 | 2198 | 91 | 0.00 / 0.23 | 0.24 / 0.00 | flr3, flr7 |
| `nbLowrise1B` | 30.45 | 30.45 | 17.29 | 17.77 | 2808 | 103 | 0.00 / 0.23 | 0.24 / 0.00 | flr3, flr7 |
| `nbLowrise1C` | 30.45 | 30.45 | 13.51 | 13.99 | 2262 | 91 | 0.00 / 0.23 | 0.24 / 0.00 | flr4, flr7 |
| `nbOld1` | 5.91 | 8.34 | 6.44 | 6.56 | 2394 | 18 | 0.00 / 0.21 | 0.00 / 0.00 | old1 |
| `nbOld2` | 6.70 | 8.15 | 6.55 | 6.62 | 865 | 18 | 0.00 / 0.26 | 0.00 / 0.00 | old2 |
| `nbOld3` | 6.45 | 8.17 | 5.86 | 6.10 | 1806 | 16 | 0.00 / 0.00 | 0.00 / 0.00 | old3 |

Over the 4,000 triangles of the brief: `nbFlat9` and `nbFlat9C` (4,068 each, as downloaded; no single part is over).
`nbFlatComplex1/2` are whole rows of houses, 68 and 65 m long. `nbCommercial1/1C` are corner buildings: their right
side is a second shop front. `nbFlat12*` have a cut corner on the left, a fire escape on the left side and windows
at the back. `nbLowrise1*` are L-shaped in plan. All other side and back walls are blank brick or render, whole, with
a flat roof; every building can stand free.

## Parts

A part has one picture, so a building is `<building><Picture>` for each picture it uses (`nbFlat1First`,
`nbFlat1Flr2`, `nbFlat1Flr6`, `nbFlat1Masked`) and `<building>Snow`. Picture parts have position, normal, colour and
uv; the colour is white (the old houses' roof is dark grey), zone 1. Snow parts have no uv; their colour is the
kit's snow `#f1f4f8`, at most 150 triangles: a cover with an edge on the roofs, covers on cornices, sills, stoops,
awnings and fire-escape landings, the biggest flats first.

## Pictures

| Picture | File | Size | Wrap | Alpha | Bytes |
|---|---|---|---|---|---|
| `first` | `nb-first.webp` | 1024 x 1024 | repeat | no | 156,894 |
| `flr1` | `nb-flr1.webp` | 1024 x 1024 | repeat | no | 170,214 |
| `flr2` | `nb-flr2.webp` | 1024 x 1024 | repeat | no | 245,488 |
| `flr3` | `nb-flr3.webp` | 1024 x 1024 | repeat | no | 194,834 |
| `flr4` | `nb-flr4.webp` | 1024 x 1024 | repeat | no | 198,782 |
| `flr5` | `nb-flr5.webp` | 1024 x 1024 | repeat | no | 204,374 |
| `flr6` | `nb-flr6.webp` | 1024 x 1024 | repeat | no | 226,294 |
| `flr7` | `nb-flr7.webp` | 1024 x 1024 | repeat | no | 165,830 |
| `masked` | `nb-masked.webp` | 512 x 1024 | repeat | yes | 130,198 |
| `old1` | `nb-old1.webp` | 1024 x 1024 | clamp | no | 213,902 |
| `old2` | `nb-old2.webp` | 1024 x 1024 | clamp | no | 187,640 |
| `old3` | `nb-old3.webp` | 1024 x 1024 | clamp | no | 194,696 |
| `wall` | `nb-wall.webp` | 512 x 1024 | repeat | no | 204,730 |

## How to draw a textured part

- Material: the game's Lambert with `vertexColors: true` and `map` the part's picture; colour = picture x corner
  colour x light. The pictures are sRGB (`texture.colorSpace = 'srgb'`); `flipY` true (three.js's default for an
  image): v = 0 is the bottom of the picture.
- Wrap: `pictures[k].wrap` is `repeat` (RepeatWrapping on both axes; the brownstone parts' uv run past 0..1, up to 9
  pictures on `nbFlatComplex2`) or `clamp`. Mipmaps on; some anisotropy helps the long walls.
- Masked parts (`parts[i].masked`): `alphaTest: 0.5` (`meta.driveTownB.alphaTest`), not transparent, and drawn from
  both sides (`bothSides`, `side: DoubleSide`). All other parts one side.
- Snow parts: as the first kit's snow, no picture.
- Parts of different buildings that share a picture can be merged into one mesh per picture and chunk.

## The reader's change (`mods/jumper-models.js`)

`vgpm.py` could already write uv with normals, but held uv to 0..1. An object with the custom property `uvFree` now
gets `uvMin` and `uvMax` (two numbers each) in its part header and its uint16 pairs are stored between them. No
other part's bytes change (all 19 earlier `.vgm` files were compared; `drive-town`, `alpine-gear`, `skate-city` and
`drive-cars` were rebuilt and are byte-identical). Every picture part of this file has them. In `parse()`:

```js
const uv = uvs && (e.uvMin
  ? Float32Array.from(uvs, (v, i) => e.uvMin[i & 1] + (v / 65535) * (e.uvMax[i & 1] - e.uvMin[i & 1]))
  : Float32Array.from(uvs, (v) => v / 65535));
```

## `meta.driveTownB`

- `fronts[name]`: `width`, `depth`, `cornice` (top of the street wall), `top`, `triangles` (without snow),
  `box` (`from`, `to` in the front's frame), `forward` (`ground`, `above`), `beside` (`left`, `right`),
  `sides` (`left`, `right`, `back`: `blank`, `front` or `windows`; all are whole and fit to be seen),
  `parts` (`part`, `picture`, `masked`, `bothSides`, `triangles`, `uv` range), `snow` (the snow part's name),
  `pack` (index into `credits`).
- `order`: the names, brownstones first.
- `pictures[key]`: `file` (from the game's folder), `size`, `wrap`, `alpha`, `bytes`; `picturesBytes`.
- `bothSides`: the names of the parts to draw from both sides. `alphaTest`. `snow` (`colour`, `most`).
- `credits`: title, author, licence, licenceUrl, url, changes for both packs.

The pavement is 3.5 m: the deepest stoop is `nbClassicComplex2`'s, 2.56 m; nothing reaches the road. When laying a
row, leave `beside` free next to `nbFlat12*`, `nbCommercial1*` and `nbClassicComplex2`.

## Check pictures

`--render <folder>` draws, with Eevee and the game's sum (picture x corner colour with the game's light): each
building from the front quarter, the side, the back, above and from the pavement; `townb-scale.png`; a street of
90 m from the chase camera and other places (`townb-street-*`), and the same with `frontA` and `frontB` in it
(`townb-compare-*`). They are not committed.
