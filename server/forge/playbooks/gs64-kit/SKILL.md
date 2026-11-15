---
name: gs64-kit
description: How to build a game on the Gamestation kit, the modules in kit/ that every forge game is made of. Use when writing or changing any game code, its tuning.json, its asset manifest or its test bot.
---

# The Gamestation kit

Every game folder holds `main.js`, `scenes/`, `tuning.json`, `assets/manifest.json`, `bot.js` and a read-only `kit/`. The kit does the dull parts so the game code is only the game. Each kit file starts with its full API: view `kit/<module>.js` when you need a detail.

## Decisions to make

- Design size and art mode in `boot()`: `pixel` (320x180 is the default; 640x360 when the scene needs room) or `smooth` (960x540).
- Movement model in `input`: `moves: 8`, `4`, `2` or `'free'`, and the action buttons the game needs. Fewer is better.
- Physics: none (move things yourself with `delta`), or `physics: 'arcade'` / `{ gravity: n }`.
- Which scenes: at least a title, play and a game-over scene.

## Must have

- `main.js` imports `boot` from `./kit/boot.js` and calls it once with the scene classes. `Phaser` is a global: never import it, never call `new Phaser.Game()`.
- **Numbers live in `tuning.json`** (speeds, timings, scores, spawn rates, level data). Read them as `tuning.player.speed` inside `create()` and `update()`, never at the top of a module: the file is loaded by `boot()`.
- **Pictures come from `assets/manifest.json` by id.** `assets.add(scene, 'gem', x, y)`; animations are `assets.anim('gem', 'spin')` or `assets.anim('hero', 'walk', 'NE')`. A missing picture is drawn as a placeholder, so add the manifest entry first and the game keeps running. Flat panels and borders may use `this.add.rectangle()`.
- **Input comes from `input`**: `input.move()` (a vector of length 0 to 1), `input.pressed('jump')`, `input.held()`, `input.released()`. Never read the keyboard yourself. `left right up down start` exist in every game; P pauses; Escape cannot be bound.
- **Characters are actors**: `createActor(scene, { id, x, y, speed })`, then each frame `hero.move(m.x, m.y).update(delta)`. The actor picks the facing and the animation, sorts by its feet, casts a shadow, and handles `hurt()` with flash, knock-back and invulnerability. Do not re-implement these.
- **Randomness comes from `rng`** (`rng.range`, `rng.int`, `rng.pick`, `rng.chance`), never `Math.random()`.
- **Time comes from the scene**: the `delta` of `update(time, delta)` and `this.time.delayedCall()`. Never `Date.now()`, `setTimeout()` or `setInterval()`.
- **Sound is `audio.sfx(id)`** and `audio.music(id)`; saving is `save.get/set`; text and HUD are `ui.text`, `ui.hud`, `ui.titleScreen`, `ui.gameOverScreen`; feedback is `fx.burst`, `fx.float`, `fx.shake`, `fx.hitStop`, `fx.pop`.
- **Every scene calls `qa.expose(this, () => ({ screen }))`**. `screen` is `title`, `howto`, `play`, `gameover` or `win`. The play scene also reports `score`, `lives`, `player` (the actor), and lists of `{ x, y }` such as `pickups` and `hazards`. Call `qa.event('name')` when something worth testing happens (a pickup, a jump, a life lost).
- **`bot.js` stays in step with the game.** It exports `budget`, `actions` (one `{ event }` per action button), `play(state, memo)` and `lose(state, memo)`. When you rename an action, add an event or change how a round ends, change the bot in the same step.

## Asset rules

- Entry: `{ id, kind, size: [w, h], anchor: [0.5, 0.9], placeholder: { shape, color, accent } }`. `kind` is `character`, `prop`, `pickup`, `tile`, `icon`, `ui` or `background`.
- A character that turns has `directions` 2, 4 or 8 and `animations` with at least `idle` and `walk`. `mirror: true` means the left-facing frames are flipped copies.
- `variants: 3` gives frames `v0` to `v2` for tiles. `animations: { spin: { frames: 4, fps: 8 } }` gives `id:spin`.
- Placeholder shapes: `blob box ball gem star heart coin tree rock spike flag key diamond block tile pill cloud backdrop`.

## Numbers

- 60 steps a second. Speeds are pixels a second, multiplied by `delta / 1000`.
- Pixel text sizes are 8, 16, 24 or 32. HUD text keeps `ui.margin` from the edges.
- Depth: backdrop below 0, the world by feet y, HUD at 100000 (set by `ui`).

## Common failures

- Reading `tuning` at module top level: it is still empty, so the value is `undefined`.
- Keeping game state in module-level variables: it survives a restart and breaks the replay test. Keep state on the scene and set it in `create()`.
- Creating objects in `update()` without destroying them: the soak test fails with "objects pile up". Reuse them, or destroy them when they leave play.
- Forgetting `this.events.once('shutdown', ...)` for things started outside the scene, such as `audio.music()`.
- Using the result of `input.move()` or `iso.toScreen()` later: the object is reused on the next call. Read `x` and `y` at once.
- Changing a file in `kit/`: the check rejects it. Change the game.

## QA checks

- Static: syntax, imports, kit folder untouched, valid `tuning.json` and manifest, asset ids exist, no removed engine calls, no network, no Escape.
- Boot: no errors for 5 seconds, the kit reports ready.
- Flow: title, play, game over, restart, with no reload.
- Controls: every direction moves the player the right way with the right facing and a moving walk animation; standing still plays idle; every action causes its event; P pauses.
- Play: `bot.play()` scores within `budget.score`.
- Soak: two game minutes of random input with no error, no broken position and no pile of objects.
- Replay: the same seed and input give the same game.
- Screens: the layout holds at 1280x720 and 1920x1080.
