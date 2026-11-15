// Gamestation kit: actor. A character that faces the way it moves and plays the right animation.
//
//   import { createActor } from './kit/actor.js';
//
//   const hero = createActor(scene, { id: 'hero', x: 160, y: 90, speed: 70 });
//       id       a character in assets/manifest.json (its directions and animations come from there)
//       speed    pixels a second (tiles a second when `space` is given)
//       shadow   true (default) draws a soft shadow under the feet
//       depth    'feet' (default) sorts by the y of the feet; a number fixes the depth; false leaves it alone
//       body     { w, h } adds an arcade physics body at the feet (needs physics: 'arcade' in boot)
//       bounds   { x, y, w, h } keeps the feet inside a rectangle (no physics needed)
//       canMove  (x, y) => boolean, asked before each step; the actor slides along what blocks it
//       space    an isometric space from kit/iso.js: the actor then lives in tile coordinates (wx, wy)
//
//   In update(time, delta):
//     const m = input.move();
//     hero.move(m.x, m.y);          // a screen direction, length 0 to 1
//     hero.update(delta);           // facing, animation, position, depth, shadow
//
//   hero.facing                    'S', 'NE', ... (never flickers when a diagonal is released)
//   hero.state                     'idle' | 'walk' | the one-shot animation that is playing
//   hero.play('attack')            plays id:attack:<facing> once, then goes back to idle or walk
//   hero.hurt({ fromX, fromY })    flash, knock-back and a moment of invulnerability; false if still invulnerable
//   hero.x, hero.y                 the feet on screen;  hero.wx, hero.wy in tiles when `space` is used
//   hero.setPosition(x, y)         (tile coordinates when `space` is used)
//   hero.sprite                    the Phaser sprite, for overlaps and effects
/* global Phaser */
import { assets } from './assets.js';
import { qa } from './qa.js';

const ANGLE8 = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
const ANGLE4 = ['E', 'S', 'W', 'N'];
const HOLD_DIAGONAL_MS = 80; // a diagonal survives this long after one of its two keys is let go
const STICKY = 0.17; // radians of hysteresis around the current facing, for analog sticks

function wrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** The facing for a movement vector. `current` is kept when the vector is zero or close to it. */
export function facingFromVector(x, y, directions, current) {
  if (!x && !y) return current;
  if (directions === 2) return x < 0 ? 'W' : x > 0 ? 'E' : current;
  if (directions !== 4 && directions !== 8) return current;
  const names = directions === 8 ? ANGLE8 : ANGLE4;
  const sector = (Math.PI * 2) / directions;
  const angle = Math.atan2(y, x);
  const at = names.indexOf(current);
  if (at >= 0 && Math.abs(wrap(angle - at * sector)) < sector / 2 + STICKY) return current;
  return names[((Math.round(angle / sector) % directions) + directions) % directions];
}

class Actor {
  constructor(scene, opts) {
    const entry = assets.entry(opts.id);
    this.scene = scene;
    this.id = opts.id;
    this.directions = entry.directions || 1;
    this.speed = opts.speed == null ? 60 : opts.speed;
    this.space = opts.space || null;
    this.bounds = opts.bounds || null;
    this.canMove = opts.canMove || null;
    this.depthMode = opts.depth === undefined ? 'feet' : opts.depth;
    this.facing = opts.facing || (this.directions === 2 ? 'E' : this.directions === 1 ? '' : 'S');
    this.state = 'idle';
    this.alive = true;
    this.vx = 0;
    this.vy = 0;
    this.wx = 0;
    this.wy = 0;
    this.dirX = 0;
    this.dirY = 0;
    this.pending = '';
    this.pendingFor = 0;
    this.locked = false;
    this.invulnerableFor = 0;
    this.flashFor = 0;
    this.knockX = 0;
    this.knockY = 0;
    this.moved = false;
    this.animKey = '';

    this.shadow = null;
    if (opts.shadow !== false) {
      const [w] = entry.size || [16, 16];
      this.shadow = scene.add.ellipse(0, 0, Math.round(w * 0.62), Math.max(2, Math.round(w * 0.24)), 0x000000, 0.28);
    }
    this.sprite = assets.add(scene, this.id, 0, 0, { sprite: true });
    this.body = null;
    if (opts.body && scene.physics && !this.space) {
      scene.physics.add.existing(this.sprite);
      this.body = this.sprite.body;
      const [w, h] = entry.size || [16, 16];
      const [ox, oy] = assets.origin(this.id);
      this.body.setSize(opts.body.w, opts.body.h);
      this.body.setOffset(Math.round(w * ox - opts.body.w / 2), Math.round(h * oy - opts.body.h));
    }
    this.setPosition(opts.x || 0, opts.y || 0);
    this.lastX = this.sprite.x;
    this.lastY = this.sprite.y;
    this.refresh(0);
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }
  get invulnerable() {
    return this.invulnerableFor > 0;
  }

  /** Put the actor somewhere: screen pixels, or tile coordinates when it lives in an isometric space. */
  setPosition(x, y) {
    if (this.space) {
      this.wx = x;
      this.wy = y;
      const p = this.space.toScreen(x, y);
      this.sprite.setPosition(p.x, p.y);
    } else if (this.body) this.body.reset(x, y);
    else this.sprite.setPosition(x, y);
    this.lastX = this.sprite.x;
    this.lastY = this.sprite.y;
    this.place();
    return this;
  }

  /** The direction to move in this frame, as seen on screen. Zero stops the actor. */
  move(dx, dy) {
    this.dirX = dx || 0;
    this.dirY = dy || 0;
    return this;
  }

  /** Turn to a direction name ('NE') or towards a vector. */
  face(dirOrX, y) {
    if (typeof dirOrX === 'string') this.facing = dirOrX;
    else this.facing = facingFromVector(dirOrX, y, this.directions, this.facing);
    this.pending = '';
    return this;
  }

  /** Play a one-shot animation (attack, hurt, ...) in the current facing, then return to idle or walk. */
  play(state, onDone) {
    if (!assets.hasAnim(this.id, state)) return false;
    this.state = state;
    this.locked = true;
    this.animKey = assets.anim(this.id, state, this.facing);
    this.sprite.play(this.animKey);
    this.sprite.once('animationcomplete', () => {
      this.locked = false;
      if (onDone) onDone();
    });
    return true;
  }

  /** Take a hit. Returns false while the actor is still invulnerable from the last one. */
  hurt({ fromX, fromY, knockback = 110, invulnerable = 900, flash = 110 } = {}) {
    if (this.invulnerableFor > 0 || !this.alive) return false;
    this.invulnerableFor = invulnerable;
    this.flashFor = flash;
    if (fromX != null && fromY != null) {
      const dx = this.sprite.x - fromX;
      const dy = this.sprite.y - fromY;
      const len = Math.hypot(dx, dy) || 1;
      this.knockX = (dx / len) * knockback;
      this.knockY = (dy / len) * knockback;
    }
    qa.event('hurt', { id: this.id });
    return true;
  }

  /** Call once a frame with Phaser's delta (milliseconds). */
  update(delta) {
    const dt = Math.min(50, delta) / 1000;
    const ms = dt * 1000;
    const dx = this.alive ? this.dirX : 0;
    const dy = this.alive ? this.dirY : 0;

    // facing: a new direction is taken at once, but a diagonal is kept for a moment when one of its
    // two keys is released first, so letting go never leaves the hero looking sideways
    if (dx || dy) {
      const want = facingFromVector(dx, dy, this.directions, this.facing);
      if (want !== this.facing) {
        const fromDiagonal = this.facing.length === 2 && want.length === 1 && this.facing.includes(want);
        if (!fromDiagonal) {
          this.facing = want;
          this.pending = '';
        } else if (this.pending !== want) {
          this.pending = want;
          this.pendingFor = 0;
        } else {
          this.pendingFor += ms;
          if (this.pendingFor >= HOLD_DIAGONAL_MS) {
            this.facing = want;
            this.pending = '';
          }
        }
      } else this.pending = '';
    } else this.pending = '';

    // velocity: the wanted direction plus any knock-back, which fades quickly
    const fade = Math.max(0, 1 - dt * 9);
    this.knockX *= fade;
    this.knockY *= fade;
    if (Math.abs(this.knockX) < 2) this.knockX = 0;
    if (Math.abs(this.knockY) < 2) this.knockY = 0;

    if (this.space) {
      // dirToWorld() reuses its result object: read each answer before asking again
      const w = this.space.dirToWorld(dx, dy);
      this.vx = w.x * this.speed;
      this.vy = w.y * this.speed;
      const k = this.space.dirToWorld(this.knockX, this.knockY);
      const kl = Math.hypot(this.knockX, this.knockY) / (this.space.tileW / 2);
      const stepX = (this.vx + k.x * kl) * dt;
      const stepY = (this.vy + k.y * kl) * dt;
      let nx = this.wx + stepX;
      let ny = this.wy + stepY;
      if (this.canMove) {
        if (!this.canMove(nx, ny)) {
          if (this.canMove(nx, this.wy)) ny = this.wy;
          else if (this.canMove(this.wx, ny)) nx = this.wx;
          else {
            nx = this.wx;
            ny = this.wy;
          }
        }
      }
      this.wx = nx;
      this.wy = ny;
      const p = this.space.toScreen(nx, ny);
      this.sprite.setPosition(p.x, p.y);
    } else {
      this.vx = dx * this.speed + this.knockX;
      this.vy = dy * this.speed + this.knockY;
      if (this.body) this.body.setVelocity(this.vx, this.vy);
      else {
        let nx = this.sprite.x + this.vx * dt;
        let ny = this.sprite.y + this.vy * dt;
        if (this.canMove && !this.canMove(nx, ny)) {
          if (this.canMove(nx, this.sprite.y)) ny = this.sprite.y;
          else if (this.canMove(this.sprite.x, ny)) nx = this.sprite.x;
          else {
            nx = this.sprite.x;
            ny = this.sprite.y;
          }
        }
        if (this.bounds) {
          nx = Math.max(this.bounds.x, Math.min(this.bounds.x + this.bounds.w, nx));
          ny = Math.max(this.bounds.y, Math.min(this.bounds.y + this.bounds.h, ny));
        }
        this.sprite.setPosition(nx, ny);
      }
    }

    // walk only while the feet really move: no walking on the spot, no sliding on a still frame
    const travelled = Math.hypot(this.sprite.x - this.lastX, this.sprite.y - this.lastY);
    this.moved = travelled > 0.02;
    this.lastX = this.sprite.x;
    this.lastY = this.sprite.y;
    this.refresh(ms, !!(dx || dy) && this.moved);
    this.place();
  }

  refresh(ms, moving = false) {
    if (!this.locked) {
      this.state = moving ? 'walk' : 'idle';
      const name = assets.hasAnim(this.id, this.state) ? this.state : assets.hasAnim(this.id, 'idle') ? 'idle' : '';
      if (name) {
        const key = assets.anim(this.id, name, this.facing);
        if (key !== this.animKey) {
          this.animKey = key;
          this.sprite.play(key, true);
        }
      }
    }
    if (this.flashFor > 0) {
      this.flashFor -= ms;
      if (this.flashFor > 0) this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      else this.sprite.clearTint();
    }
    if (this.invulnerableFor > 0) {
      this.invulnerableFor -= ms;
      this.sprite.setAlpha(this.invulnerableFor > 0 && Math.floor(this.invulnerableFor / 80) % 2 ? 0.35 : 1);
    }
  }

  place() {
    const s = this.sprite;
    if (this.depthMode === 'feet') s.setDepth(this.space ? this.space.depth(this.wx, this.wy) : s.y);
    else if (typeof this.depthMode === 'number') s.setDepth(this.depthMode);
    if (this.shadow) {
      this.shadow.setPosition(s.x, s.y);
      this.shadow.setDepth(s.depth - 0.01);
    }
  }

  /** What the bots read. */
  snapshot() {
    const s = this.sprite;
    const r = (n) => Math.round(n * 1000) / 1000;
    const out = { x: r(s.x), y: r(s.y), vx: r(this.vx), vy: r(this.vy), facing: this.facing, directions: this.directions, state: this.state, anim: this.animKey, animFrame: s.anims && s.anims.currentFrame ? s.anims.currentFrame.index : 0, invulnerable: this.invulnerableFor > 0, alive: this.alive, depth: r(s.depth) };
    if (this.space) {
      out.wx = r(this.wx);
      out.wy = r(this.wy);
    }
    return out;
  }

  destroy() {
    if (this.shadow) this.shadow.destroy();
    this.sprite.destroy();
  }
}

export function createActor(scene, opts) {
  return new Actor(scene, opts);
}
