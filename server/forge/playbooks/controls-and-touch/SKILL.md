---
name: controls-and-touch
description: How a game is controlled on keyboard, gamepad and touch screens, and with two players on one keyboard. Use when the player asked for touch, gamepad or two players, and when choosing the buttons of any game.
---

# Controls and touch

The player chooses the device, not the game. One action map serves keyboard, gamepad and touch, and the game only ever asks "is jump pressed?".

## Decisions to make

- **How few buttons.** Directions plus one action is ideal. Two actions is the limit for touch. A third function goes on a direction (up to jump, down to drop) or is cut.
- **The movement model**: 8-way, 4-way, left and right, or analog. See the perspective playbook.
- **Hold or press.** Each action is one or the other. A press acts once; a hold acts while down. Say which in the design.
- **Two players**: versus or together, and whether they share the screen. Each player gets the same set of actions.

## Must have

- **Keyboard always works.** Arrows and WASD both move in a one-player game. The main action is on Space, with Z or J as a second key.
- **Escape is never used**: holding it ejects the cartridge. **P pauses** every game, and the pause also happens when the window loses focus. The kit does both.
- **Start is forgiving**: Enter, Space, a click or a tap all start the game from the title and the game-over screen.
- **Touch gets real controls** when asked for: a stick under the left thumb and one or two round buttons under the right. They sit in the bottom corners, away from the HUD, and the game's own HUD keeps out of those corners. `input` draws them when an action has `touch: 'A'`.
- **Nothing important is hover-only or right-click-only.** A game that points and taps works with one finger.
- **Gamepad**: left stick or d-pad moves, the bottom face button is the main action, Start starts.
- **Prompts match the device.** "PRESS SPACE" on a keyboard, "TAP" on a phone. Use `input.label('jump')` and `input.device` for words on screen, and `input.describe()` for the how-to line.
- **Two players on one keyboard**: player 1 has WASD and F, player 2 has the arrows and K. Keys that sit far apart, so hands do not collide. Read them with `input.move(1)` and `input.pressed('fire', 1)`.
- **The cartridge text is true**: every control named in the description works exactly as written.

## Asset rules

- No pictures of keys in the game art: the same game runs on a phone. Prompts are text from `input.label()`.
- On touch, the bottom left and bottom right of the screen belong to the stick and the buttons: no pickups, enemies or exits may only be visible there on a one-screen game. Leave the bottom 25% of a phone-sized layout free of things that must be read.

## Numbers

| What | Value |
| --- | --- |
| Stick dead zone | 28% of full travel |
| Touch stick size | 26% of the short side of the screen |
| Touch button size | 17% of the short side, at least 44 points |
| Input buffer for a press | about 100 ms |
| Key repeat | ignored: holding a key is one press |
| 4-way movement | the direction pressed last wins |
| Diagonals | 0.707 on each axis: the same speed as straight |
| Wait before the game-over screen takes input | 300 to 400 ms, so a held key does not skip it |

## Common failures

- Reading the keyboard directly: gamepad, touch and the test bots then do nothing.
- A game that needs a button it never tells the player about. Every action is named on the how-to screen.
- Two actions where one would do, such as separate "confirm" and "fire". Use the main action for both.
- Different controls on the title and in play (click to start, then keys only). Start must work with every device.
- Touch buttons over the play area in a game where things happen at the bottom of the screen.
- Movement that keeps going after the key is released because state is kept from `pressed` events. Read `input.move()` every frame.
- A second player whose keys overlap the first player's.

## QA checks

- Controls: each direction and each action is injected and must change the game (a moved player, or the action's event).
- The real key for "right" is pressed in the browser and must move the hero: this catches games that read input in their own way.
- P pauses and resumes; a real Escape press changes nothing.
- With touch requested, the runner loads the game at 390x844 as a touch device: the stick and buttons must be present, and the layout must hold.
- Every action in the input config has an entry in `bot.js`.
