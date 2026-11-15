---
name: phaser
description: The engine under every forge game is Phaser 4.2.1, pinned. Use when writing scenes, sprites, tweens, cameras, physics or timers, and whenever code from memory may be Phaser 3. Holds the list of what changed since Phaser 3.
---

# Phaser 4.2.1

The game runs on Phaser 4.2.1 and nothing else. Most of what you know from Phaser 3 still works: scenes, sprites, animations, tweens, cameras, arcade physics, timers, groups. A few things were removed, and the static check rejects them. When unsure, look it up with the `phaser_docs` tool: it reads the documentation of exactly this version.

## Decisions to make

- **Physics or not.** A game with a few moving things needs no physics: move them with `delta` and test overlaps with distances. Use arcade physics when you need gravity, platforms or many colliding bodies.
- **One scene per screen.** Title, play and game over are separate scenes. Pass results with `this.scene.start('GameOver', { score })` and read them in `init(data)`.
- **Camera.** A game that fits on one screen leaves the camera alone. A bigger world follows the hero with `this.cameras.main.startFollow(sprite, true, 0.15, 0.15)` and `setBounds()`.

## Must have

- Scenes are classes: `class PlayScene extends Phaser.Scene { constructor() { super('Play'); } create() {} update(time, delta) {} }`.
- Set every piece of game state in `create()`. A scene object is reused when the scene restarts, so a field you only set in the constructor keeps its old value.
- Move with `delta`: `x += speed * delta / 1000`. Clamp `delta` to 50 ms.
- Objects that come and go (bullets, particles, pickups) are reused from a pool or destroyed when they leave. Never leave them alive off screen.
- Loading, sound, input and the game config belong to the kit. Do not call `this.load.*`, `this.sound.*`, `this.input.keyboard.*` or `new Phaser.Game()`.

## What changed since Phaser 3

| Phaser 3 | Phaser 4 |
| --- | --- |
| `sprite.setTintFill(c)`, `tintFill` | `sprite.setTint(c).setTintMode(Phaser.TintModes.FILL)`; `clearTint()` resets both |
| `preFX`, `postFX` | `object.filters.internal` and `.external` (for example `addGlow()`, `addBlur()`), or `kit/fx.js` |
| `BitmapMask`, `createBitmapMask()`, `GeometryMask` | `object.filters.internal.addMask(maskObject)` |
| `setPipeline('Light2D')`, any pipeline | `sprite.setLighting(true)`; pipelines are gone |
| `Phaser.Geom.Point` | `Phaser.Math.Vector2` |
| `Phaser.Math.PI2` | `Phaser.Math.TAU`, which is now 2 x PI (it was PI / 2) |
| `Phaser.Struct.Set`, `Phaser.Struct.Map` | the native `Set` and `Map` |
| `this.add.mesh()`, `this.add.plane()` | removed |
| `textures.generate()`, `Create.GenerateTexture` | removed: pictures come from the manifest |
| draw calls on a `RenderTexture` run at once | call `render()` after drawing |
| `roundPixels` on by default | off by default; the kit turns it on for pixel art |
| Canvas renderer | deprecated: games run on WebGL |

Unchanged and safe: `this.add.sprite/image/text/rectangle/ellipse/container/group`, `sprite.play()`, `this.anims`, `this.tweens.add()`, `this.time.delayedCall()` and `addEvent()`, `this.cameras.main` (shake, flash, fade, follow, zoom), arcade physics (`this.physics.add.existing/collider/overlap`, bodies, static groups), `setDepth`, `setOrigin`, `setScrollFactor`, `setAlpha`, `setScale`, `setTint`.

## Numbers

- The loop runs at the display's rate; arcade physics steps at a fixed 60 a second.
- Depth is any number; equal depths draw in creation order.
- A tween's `duration` is in milliseconds; `repeat: -1` loops; `yoyo: true` returns.
- `this.time.now` is the scene's clock in milliseconds; it stops while the scene is paused.

## Common failures

- Phaser 3 calls from memory: the table above. The static check names each one.
- `this` lost in a callback: use arrow functions, or pass the scope to `delayedCall(ms, fn, [], this)`.
- Listeners added in `create()` on `this.game.events` or `window` and never removed: they fire on a dead scene after a restart. Remove them in `this.events.once('shutdown', ...)`.
- Starting a scene from inside a loop over its own objects: return from `update()` right after `this.scene.start()`.
- Animations created twice under one key: the kit already creates every animation in the manifest. Play them, do not create them.
- A physics body that does not match the picture: set it with `body.setSize(w, h)` and `setOffset(x, y)`, or let the actor's `body: { w, h }` option place it at the feet.
- Text created every frame: create it once and call `setText()` when the value changes.

## QA checks

- The static check rejects every removed call in the table.
- Boot fails on any console error in the first 5 seconds, which is where a wrong engine call shows up.
- The soak test fails when objects, tweens or timers keep growing.

## Looking things up

`phaser_docs` answers from the engine's own files: ask with a topic (`animations`, `tweens`, `cameras`, `physics-arcade`, `particles`, `tilemaps`, `text-and-bitmaptext`, `groups-and-containers`, `time-and-timers`, `scenes`, `sprites-and-images`, `graphics-and-shapes`, `filters-and-postfx`, `geometry-and-math`, `events-system`, `v3-to-v4-migration`) or with a class or method name (`Phaser.Tweens.Tween`, `setTintMode`) to get its signature.
