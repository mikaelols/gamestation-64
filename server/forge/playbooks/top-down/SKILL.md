---
name: top-down
description: Craft rules for games seen from above where the world is bigger than the screen, the camera follows the hero and walls block the way. Use for maze, exploring, courier, chase and room-to-room ideas, and whenever the top-down template is the starting point.
---

# Top-down games with a scrolling world

The player sees a window onto a larger map. Finding the way is part of the game, so the map must be readable, the camera calm, and the walls fair.

## Decisions to make

- **Movement.** 8-way with 4 facings is the default: free movement, and a hero that looks up, down, left or right. 4-way for grid-like play such as mazes with corridors one tile wide.
- **Map size.** Two to three screens wide and one to two high is plenty.
- **How the map is made.** Rows of characters in `tuning.json` (a wall, floor, the start, pickups, guards), one list per level.
- **What blocks.** Whole tiles. Decide which tiles are walls, and keep every corridor at least two tiles wide unless the game is a maze.
- **The goal of a level.** Collect everything, reach an exit, or deliver something. Say how the player knows what is left: a counter in the HUD, and a pointer to the nearest target when it is off screen.

## Must have

- **The camera follows the hero softly** and stops at the edges of the map: `startFollow` with a little easing, and `setBounds` to the map. No jitter: whole pixels in pixel art.
- **The hero slides along walls.** Walking diagonally into a wall keeps moving along it. The actor's `canMove(x, y)` does this when collisions are tested against the tile grid.
- **Collisions use the feet, not the picture**: a box about 10 by 8 pixels at the feet of a 16-pixel hero, so the head can overlap a wall above.
- **Depth by feet**: a character lower on the screen is drawn in front of one higher up. The actor does this.
- **Every pickup can be reached** from the start. Check the map with a flood fill in the bot or in a test, not by eye.
- **Enemies are predictable**: they patrol a line or a loop the player can learn. They turn at walls and wait a moment before turning back.
- **A safe start**: no enemy within a third of a screen of the start, and none whose first patrol leg reaches it.
- **The HUD says what is left** (PARCELS 7), and off-screen targets are hinted at: an arrow at the screen edge, a glow, or a short pan at level start.
- **The bot is given the map.** The play scene reports a compact grid of walkable tiles once, so `bot.js` can find a path. A bot that walks straight at its target gets stuck on the first wall.

## Asset rules

- Hero: `kind: character`, 16 by 16, `directions: 4`, `mirror: true`, with `idle` and `walk`.
- Floor and wall: `kind: tile`, the size of a map tile, floor with 3 `variants`. The wall is clearly lighter or darker than the floor and a different colour.
- Enemies: characters with their own shape and colour, with facings if they turn.
- Pickups: about two thirds of a tile, a colour used for nothing else.
- Map tiles are 16 pixels on a 320 by 180 screen: 20 by 11 tiles are visible.

## Numbers

| What | Start with |
| --- | --- |
| Hero speed | 75 to 85 pixels a second: about 5 tiles |
| Guard speed | 40% to 45% of the hero's at the start, at most 75% |
| Guard pause when turning | 0.4 to 0.6 seconds |
| Camera easing | reaches the hero in about 0.1 seconds |
| Hit distance | 9 pixels between feet: a little less than it looks |
| Pickups a level | 6 to 10 |
| Guards | 2 to 4 at the start, one more each level |
| Round clock | 90 to 120 seconds a level, with a bonus for time left |
| Walls | 15% to 30% of the map |

## Common failures

- A hero that stops dead when it touches a wall at an angle. Test each axis separately and keep the one that is free.
- A camera that shows the void outside the map. Set its bounds.
- Pickups or the start placed inside walls by a typo in the rows. Validate the rows when the level loads: equal length, one start, known characters.
- A level with no end: the last pickup sits behind a wall. The flood fill catches it.
- HUD text that scrolls away with the world. `ui.hud()` already stays put.

## QA checks

- Controls: all directions move the hero the right way at the same speed; the facing is one of the 4 and matches the stronger axis; walking and standing play walk and idle.
- Play: `bot.play()` reaches a first pickup inside `budget.score` by path finding.
- Flow: the losing bot reaches a guard and game over inside `budget.lose`.
- Soak: two minutes of random walking never leaves the map and never gets a position that is not a number.
- Screens: the play screenshot shows floor, walls, the hero and the HUD, with the hero near the middle unless the camera is at a map edge.
