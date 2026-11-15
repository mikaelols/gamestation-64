---
name: grid-puzzle
description: Craft rules for turn-based puzzles on a board of cells, where one press is one move and nothing happens until the player acts. Use for sliding, pushing, matching, path and logic puzzle ideas, and whenever the grid-puzzle template is the starting point.
---

# Grid puzzles

A puzzle is a small, exact machine. The player must be able to see the whole state, predict what a move does, and take a move back.

## Decisions to make

- **The one rule.** What a move does, in one sentence: "the piece slides until something stops it", "you push one box one cell". Everything else follows from it.
- **What a level asks for.** Collect everything, reach a cell, fill every cell, or leave nothing. One goal for the whole game.
- **How a level is lost, if at all.** A move limit gives tension and a score; no limit gives calm. Say which.
- **How many levels.** Five good ones beat twelve similar ones. Each level teaches or twists one thing.
- **Scoring.** Fewer moves is better: a par for each level and stars or points against it.

## Must have

- **One press, one move.** Read moves with `input.pressed('left')` and its three siblings. Holding a key does not repeat.
- **Moves are animated quickly and input waits**: a slide of 8 to 12 cells a second, and no new move until it ends. Report `busy: true` meanwhile so the bot waits too.
- **A move that does nothing says so**: a small bump, a soft error sound and `qa.event('blocked')`. It does not count as a move.
- **Undo, as far back as the start of the level, and reset.** Both are action buttons shown in the HUD. Undo takes back the move, the pickups and the count.
- **Every level is solvable inside its move limit**, proved by a search, not by hand: `bot.play()` solves each level with a breadth-first search over the moves and must win the whole game.
- **The whole board is on screen**, centred, with room for the HUD. No scrolling.
- **The state is drawn, never hidden**: what is collected is gone, what is left is counted, the moves made and the par are in the HUD.
- **Levels are data**: rows of characters in `tuning.json` with a par each. Check them when they load: equal rows, exactly one start, at least one goal, only known characters.
- **A level ends with a clear moment**: a panel with the moves, the stars and the points, then the next level without a press, or the win screen after the last.
- **The first level is solved by the first obvious move or two.**

## Asset rules

- The piece: `kind: character` with `directions: 4`, so it faces the way it last moved, with `idle` and `walk`.
- Floor and wall: `kind: tile`, the size of a cell, with `variants`. The floor is calm and dark or light; walls contrast strongly with it.
- Things to collect and things that block have different shapes and colours.
- Cells of 20 or 24 pixels on a 320 by 180 screen: a board of 9 by 7 cells fits with the HUD.

## Numbers

| What | Start with |
| --- | --- |
| Board | 7 by 5 to 9 by 7 cells |
| Slide or step speed | 12 cells a second |
| Bump on a refused move | 3 pixels, 130 ms |
| Par | the length of the shortest solution |
| Move limit | three times par |
| Stars | 3 at par, 2 up to one and a half times par, 1 otherwise |
| Points | 10 for each thing collected, 100 for each star |
| Level-clear panel | 1.8 seconds |
| Levels | 5, from a par of 2 or 3 up to 10 or 12 |
| States a level may have | under a few thousand, so the search is instant |

## Common failures

- Levels made by hand and never solved by a program: one of them is impossible, or has a two-move shortcut.
- Key repeat or held keys making several moves.
- Input accepted during the animation, so the piece and the board disagree.
- Undo that restores the position but not what was collected, or not the move count.
- A lost level that throws the player back to level 1. Retry the same level.
- Difficulty by size alone. A bigger board with the same idea is longer, not harder.
- A puzzle whose rule needs a paragraph to explain. Change the rule.
- No lose state and no win state reported: the test play cannot finish. With no way to lose, `bot.js` sets `win: true` and the round ends by winning.

## QA checks

- `bot.js` has `moveStyle: 'step'`: each direction is pressed once from the start of level 1 and must move the piece the right way or cause `blocked`; at least one direction moves.
- Play: `bot.play()` wins the whole game inside `budget.win`, which proves every level solvable inside its limit.
- Flow: the losing bot wastes moves until the limit shows game over, and start retries.
- Actions: undo and reset each cause their event.
- Replay: tweens follow the test clock, so the same moves give the same board.
- Screens: the board is centred and whole at both screen sizes.
