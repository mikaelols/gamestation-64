---
name: single-screen
description: Craft rules for games where everything happens on one fixed screen seen from above or from the side, with no scrolling. Use for arena, catch, dodge, defend and duel ideas, and whenever the single-screen template is the starting point.
---

# Single-screen games

The whole game is visible at once. The player never loses track of where they are, so all the tension has to come from what moves on the screen.

## Decisions to make

- **Movement.** 8-way for free roaming in an arena. 4-way for grid-like play. Left and right only for paddle, catcher and shooter-at-the-bottom ideas. Pick one and say it in the design.
- **What fills the screen.** One kind of thing to get, one kind of thing to avoid, and one twist (a dash, a shield, a combo, a growing tail, a shrinking arena). More kinds make it muddy.
- **How a round ends.** Lives, a clock, or both. A clock makes rounds the same length; lives make good play last longer.
- **The play area.** Leave a strip for the HUD and a border the player can read as a wall. Things should never hide under HUD text.

## Must have

- The hero is visible at every moment: nothing in the game is drawn in the hero's colour, and the hero is never fully covered.
- A safe start: nothing dangerous within the first second and within reach of the start position. Hazards spawn at least a third of the screen away from the hero.
- New things appear with a warning: a short scale-up or blink before a hazard can hurt.
- The screen gets busier in steps the player can feel (a level banner, a sound), not as a slow creep.
- Everything that leaves the play area is destroyed or bounced back. Nothing drifts off forever.
- The whole arena is reachable. Pickups never spawn inside walls, under the HUD or on top of a hazard.
- The round can be lost by doing nothing, and a careful player can last at least 30 seconds on the first try.

## Asset rules

- Hero: a character of about 5% to 8% of the screen height (16 pixels on a 180-pixel screen), with `directions` matching the movement (8, 4 or 2) and `idle` and `walk` animations.
- Pickups and hazards: different shapes as well as different colours, so the game works for colour-blind players. Pickups about two thirds of the hero's size; hazards the hero's size or larger.
- A backdrop that is darker and less saturated than everything that matters.
- At most six kinds of object on screen. Each one in the manifest.

## Numbers

| What | Start with |
| --- | --- |
| Hero speed | crosses the screen in 3.5 to 4.5 seconds |
| Hazard speed at the start | 40% to 50% of the hero's speed |
| Hazard speed at the hardest | never above 90% of the hero's speed, unless hazards move in straight lines |
| Hazards on screen | 2 at the start, at most 6 to 8 |
| Pickups on screen | 2 to 4, so there is always a choice |
| Hit boxes | hero 60% to 70% of its picture; pickups 120% of theirs |
| Invulnerable after a hit | 1.0 to 1.3 seconds, with blinking |
| Round length | 45, 90 seconds or no clock, as the player chose |
| Level-up | every 4 to 6 pickups, or every 15 seconds |

## Common failures

- Hazards that spawn on the hero. Always test the distance to the hero before placing one.
- Diagonal movement that is faster than straight movement. Use the vector from `input.move()`: it is already the right length.
- Hit boxes as big as the pictures: every near miss feels unfair. Shrink the hero's.
- Difficulty that only raises speed. Add a hazard, change a pattern or tighten the clock as well.
- A HUD that covers the top of the arena.
- A round that cannot end because the only hazard got stuck in a corner. Bounce off walls with a changed angle, never a perfect horizontal or vertical loop.

## QA checks

- Flow: the bot that tries to lose reaches game over inside `budget.lose`.
- Controls: all directions of the chosen movement model move the hero the right way, at the same speed, with the matching facing and walk animation.
- Play: `bot.play()` scores inside `budget.score` and survives 20 seconds. If it cannot, the start is too hard.
- Soak: the number of objects stays level over two minutes.
- Screens: the play screenshot shows the hero, at least one pickup and one hazard, and readable HUD text in all four corners that are used.
