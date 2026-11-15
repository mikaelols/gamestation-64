// The hero of a side-scroller: an arcade-physics sprite that runs and jumps the way players expect.
// The kit's actor is made for top-down movement (it sets both speeds itself), so a game with
// gravity brings this instead. Every number is in tuning.json under "player".
//
//   import { createHero } from '../hero.js';
//
//   const hero = createHero(scene, { x, y });          // where the feet stand. Needs physics in boot().
//   scene.physics.add.collider(hero.sprite, solids);   // what it stands on
//
//   In update(time, delta):
//     hero.update(delta, input.move().x, input.pressed('jump'), input.held('jump'));
//
//   What makes it feel right:
//     speed, accel, friction    full speed, and a full stop, inside a tenth of a second
//     airControl                the share of that steering that is left in the air (0 to 1)
//     jumpSpeed, jumpCut        how fast a jump starts; letting go early multiplies the rise by jumpCut
//     coyoteMs                  a jump still works this long after running off an edge
//     jumpBufferMs              a jump pressed this long before landing still happens
//     gravity, fallGravity      the way down is fallGravity times heavier than the way up
//     maxFall                   the fastest fall
//   And: bodyW, bodyH (the body, slimmer than the picture), landAfterMs (a landing is heard after
//   this long in the air), knockback, knockUp (how a hit throws the hero).
//
//   hero.x, hero.y              the middle of the feet, straight from the physics body
//   hero.facing                 'E' or 'W': the direction pressed last
//   hero.state                  'idle' | 'walk' | 'jump' | 'out'
//   hero.onGround               true while the feet stand on something
//   hero.hurt(fromX)            out of play: thrown back from fromX as a white shape, falling through the floor
//   hero.place(x, y, ms)        stand at a spot, in play again; blinking and safe for `ms` milliseconds
//   hero.out, hero.invulnerable
//   hero.sprite, hero.body      the Phaser sprite and its arcade body (left, right, top, bottom, center)
//   hero.snapshot()             what the bots read
//
// Do not scale or tween the size of hero.sprite: an arcade body grows and shrinks with its sprite.
/* global Phaser */
import { assets } from './kit/assets.js';
import { audio } from './kit/audio.js';
import { fx } from './kit/fx.js';
import { qa } from './kit/qa.js';
import { tuning } from './kit/tuning.js';

const DUST = { color: 0xe8e8f4, count: 4, speed: 30, life: 250 }; // the puff under the feet at a jump and a landing

class Hero {
  constructor(scene, opts) {
    const T = tuning.player;
    const [w, h] = assets.entry('hero').size;
    const [ox, oy] = assets.origin('hero');
    this.scene = scene;
    this.sprite = assets.add(scene, 'hero', 0, 0, { sprite: true, depth: opts.depth });
    scene.physics.add.existing(this.sprite);
    this.body = this.sprite.body;
    // the body is slimmer than the picture, centred on it, and ends at the foot line of the frame
    this.body.setSize(T.bodyW, T.bodyH);
    this.body.setOffset(Math.round(w * ox - T.bodyW / 2), Math.round(h * oy) - T.bodyH);
    this.body.setCollideWorldBounds(true);
    this.facing = 'E';
    this.animKey = '';
    this.place(opts.x || 0, opts.y || 0);
  }

  get x() {
    return this.body.center.x;
  }
  get y() {
    return this.body.bottom;
  }
  get invulnerable() {
    return this.invulnerableFor > 0;
  }

  /** Stand at a spot (the feet at x, y), in play again. `invulnerableMs`: blinking and safe for that long. */
  place(x, y, invulnerableMs = 0) {
    const s = this.sprite;
    const body = this.body;
    body.checkCollision.none = false;
    body.gravity.y = 0;
    body.reset(x, y + s.displayOriginY - body.offset.y - body.height);
    // reset() leaves the body's offset out until the next physics step. Put the body right at once,
    // so that hero.x and hero.y are true from now on, and say that it stands (the next step checks that).
    body.updateFromGameObject();
    body.prev.copy(body.position);
    body.prevFrame.copy(body.position);
    body.blocked.down = true;
    s.clearTint().setAlpha(1);
    this.out = false;
    this.onGround = true;
    this.rising = false; // true on the way up, while the jump button is still down
    this.coyote = 0; // ms left in which a jump still counts as "from the ground"
    this.buffer = 0; // ms left in which a jump press is still remembered
    this.airMs = 0;
    this.invulnerableFor = invulnerableMs;
    this.state = 'idle';
    this.show('idle');
    return this;
  }

  /** Hit, or lost down a pit: out of play until place(). A hit from `fromX` throws the hero back first. */
  hurt(fromX) {
    const T = tuning.player;
    const body = this.body;
    this.out = true;
    this.state = 'out';
    this.onGround = false;
    this.rising = false;
    body.checkCollision.none = true; // nothing holds it any more: it drops out of the picture
    if (fromX == null) body.velocity.x = 0;
    else body.setVelocity((this.x < fromX ? -1 : 1) * T.knockback, -T.knockUp);
    this.sprite.setAlpha(1).setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    qa.event('hurt', { id: 'hero' });
  }

  /** Call once a frame. `dir` is input.move().x; then whether jump went down this frame, and whether it is held. */
  update(delta, dir = 0, jumpPressed = false, jumpHeld = false) {
    if (this.out) return;
    const T = tuning.player;
    const body = this.body;
    const dt = Math.min(50, delta) / 1000;
    const ms = dt * 1000;

    // the ground, as the last physics step left it. A hero on its way up is never standing.
    const wasInAir = !this.onGround;
    this.onGround = body.blocked.down && body.velocity.y >= 0;
    if (this.onGround) {
      if (wasInAir && this.airMs > T.landAfterMs) {
        audio.sfx('land');
        fx.burst(this.scene, this.x, this.y, DUST);
      }
      this.airMs = 0;
      this.coyote = T.coyoteMs;
    } else {
      this.airMs += ms;
      this.coyote -= ms;
    }

    // run: full speed and a full stop both come quickly; in the air the steering is softer
    if (dir > 0) this.facing = 'E';
    else if (dir < 0) this.facing = 'W';
    const want = dir * T.speed;
    const change = (dir ? T.accel : T.friction) * (this.onGround ? 1 : T.airControl) * dt;
    const vx = body.velocity.x;
    body.velocity.x = vx < want ? Math.min(want, vx + change) : Math.max(want, vx - change);

    // jump: a press is remembered for a moment (the buffer), and so is the ground (coyote time)
    this.buffer = jumpPressed ? T.jumpBufferMs : this.buffer - ms;
    if (this.buffer > 0 && this.coyote > 0) {
      body.velocity.y = -T.jumpSpeed;
      this.buffer = 0;
      this.coyote = 0;
      this.onGround = false;
      this.rising = true;
      audio.sfx('jump');
      fx.burst(this.scene, this.x, this.y, DUST);
      qa.event('jump');
    }
    // the height of a jump: letting go of the button on the way up cuts the rise short
    if (this.rising && body.velocity.y >= 0) this.rising = false;
    if (this.rising && !jumpHeld) {
      body.velocity.y *= T.jumpCut;
      this.rising = false;
    }

    // the way down is heavier than the way up, and has a top speed
    body.gravity.y = body.velocity.y > 0 ? T.gravity * (T.fallGravity - 1) : 0;
    if (body.velocity.y > T.maxFall) body.velocity.y = T.maxFall;

    // blinking while nothing can hurt
    if (this.invulnerableFor > 0) {
      this.invulnerableFor -= ms;
      this.sprite.setAlpha(this.invulnerableFor > 0 && Math.floor(this.invulnerableFor / 80) % 2 ? 0.35 : 1);
    }

    // the picture: a jump in the air, a walk while the feet get somewhere, an idle otherwise
    const pushing = dir > 0 ? body.blocked.right : dir < 0 ? body.blocked.left : false;
    this.state = !this.onGround ? 'jump' : dir && !pushing ? 'walk' : 'idle';
    this.show(this.state);
  }

  /** Play the animation of a state in the current facing (the idle one when the manifest has no such animation). */
  show(state) {
    const key = assets.anim('hero', assets.hasAnim('hero', state) ? state : 'idle', this.facing);
    if (key === this.animKey) return;
    this.animKey = key;
    this.sprite.play(key, true);
  }

  /** What the bots read. */
  snapshot() {
    const s = this.sprite;
    const v = this.body.velocity;
    const r = (n) => Math.round(n * 1000) / 1000;
    return { x: r(s.x), y: r(s.y), vx: r(v.x), vy: r(v.y), facing: this.facing, directions: 2, state: this.state, anim: this.animKey, animFrame: s.anims.currentFrame ? s.anims.currentFrame.index : 0, onGround: this.onGround, invulnerable: this.invulnerable, alive: !this.out };
  }
}

export function createHero(scene, opts = {}) {
  return new Hero(scene, opts);
}
