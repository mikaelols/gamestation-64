---
name: isometric-2to1
description: Craft rules for 2:1 isometric games, where the ground is made of diamonds twice as wide as tall. Use for any game with an isometric view, and whenever the isometric template is the starting point. Holds the rule that a hero who walks in 8 directions needs idle and walk frames for every facing.
---

# Isometric games (2:1)

The map is a grid seen from a corner. A tile is a diamond 64 pixels wide and 32 tall. Depth, facings and movement all have rules that a flat game does not have, and each of them looks broken when it is skipped.

## Decisions to make

- **Movement.** 8-way relative to the screen is the default: pressing right walks right on the screen, whatever the grid does. Choose 4-way along the grid lines only for step-by-step games, and then say which key is which diagonal.
- **Tile size.** 64x32 on a 640x360 screen shows a map of about 10 by 10 tiles. A bigger map needs a camera that follows the hero.
- **What has height.** Decide which things the hero can walk behind (trees, walls, pillars) and which are flat (paths, marks on the ground).
- **How things block.** Whole tiles are blocked or free. Keep doors and gaps at least one tile wide.

## Must have

- **A hero who moves 8 ways has 8 facings.** `directions: 8` in the manifest. Never fewer: a hero walking down-left with a sideways picture is the first thing a player notices.
- **Every facing has an idle and a walk animation.** Fighting adds attack, hurt and death, also for every facing.
- **The picture follows the feet.** While moving the hero plays `walk:<facing>`; standing still it plays `idle:<last facing>`. No sliding on a still frame, no walking on the spot.
- **The facing does not flicker.** When two keys of a diagonal are released a moment apart the hero keeps the diagonal. The actor does this: use `createActor` with `space: iso`.
- **Diagonal movement is not faster.** Speed is the same on the map in all 8 directions. `iso.dirToWorld()` and the actor guarantee it.
- **Depth comes from the map position**, for everything that stands on the ground: `sprite.setDepth(iso.depth(wx, wy))`. The hero passes behind a tree when it is north of it and in front when it is south of it.
- **Positions are kept in tiles**, and turned into pixels only for drawing (`iso.toScreen`). Collisions, distances and speeds are all in tiles.
- **Pixels stay square**: whole-number zoom, no rotation or uneven scaling of sprites.

## Asset rules

- Hero: `kind: character`, `directions: 8`, `mirror: true` when it is symmetric: 5 facings are drawn (S, SW, W, NW, N) and 3 are flipped (SE, E, NE).
- Frames: idle 4 and walk 6 give 80 frames, 50 of them drawn. With a 5-frame attack: 120, 75 drawn.
- All frames of a character share one cell size and one foot line: `size: [32, 48]` or `[64, 64]`, `anchor: [0.5, 0.9]`. The feet stay on the same pixel row in every frame.
- Ground: `kind: tile`, `size: [64, 32]`, `anchor: [0.5, 0]`, at least 3 `variants` so the floor does not look stamped.
- Things with height: `anchor` at the point that touches the ground (about `[0.5, 0.94]` for a tree), plus `footprint: [1, 1]` in tiles and `height` in pixels.
- Pickups float a little above the tile: an anchor below the picture, such as `[0.5, 1.3]`.

## Numbers

| What | Start with |
| --- | --- |
| Hero speed | 3 to 3.5 tiles a second |
| Hero radius for collisions | 0.25 to 0.3 tiles |
| Enemy speed at the start | 30% to 40% of the hero's speed |
| Reach for picking things up | 0.5 to 0.6 tiles |
| Free tiles around the start | 2 in every direction |
| Blocked tiles | at most 15% of the map, never closing off an area |
| Walk animation | 6 frames at 10 a second; idle 4 frames at 4 a second |

## Common failures

- Four facings reused for eight directions.
- Depth set from the sprite's screen y while sprites have different anchors: sort by map position.
- Moving in screen pixels: the hero is then twice as fast sideways as up and down.
- Collision tested against the picture, not the tile: the hero gets stuck on tree tops.
- A map so full of props that the hero disappears. Keep sight lines, and never put a tall thing right south of the start.
- Tiles drawn in the wrong order, so far tiles cover near ones: draw rows from the top down, or give tiles a depth from `col + row`.

## QA checks

- Each of the 8 inputs moves the hero the right way on the screen and plays `walk:<that facing>`; the frame changes while walking.
- Standing still plays `idle:<last facing>` and the position stops changing.
- No facing change while a direction is held.
- Speed is within 5% in all 8 directions, measured in tiles.
- With `sorted` in the test state (the things with height), the hero is drawn under what it stands behind and over what it stands in front of, during two minutes of random walking.
- The asset check: 8 facings, idle and walk for each, one cell size.
