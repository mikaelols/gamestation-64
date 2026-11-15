/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { createActor } from '../kit/actor.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { fx } from '../kit/fx.js';
import { qa, rng } from '../kit/qa.js';
import { tuning, save } from '../kit/tuning.js';

export class PlayScene extends Phaser.Scene {
  constructor() {
    super('Play');
  }

  init(data) {
    // a new game starts at level 1; a cleared level starts this scene again with the next level,
    // the score and the lives (see clearLevel)
    this.level = data.level || 1;
    this.score = data.score || 0;
    this.lives = data.lives || tuning.round.lives;
  }

  create() {
    const T = tuning;
    const t = T.map.tile;
    this.timeLeft = T.round.seconds; // 0 means no clock: lives only
    this.over = false;
    this.cleared = false;
    this.lastTick = 0;

    // the map of this level: one character per tile (the legend is in tuning.json). After the last
    // map the first one comes round again, with faster wardens
    this.rows = T.levels[(this.level - 1) % T.levels.length].rows;
    this.cols = Math.max(...this.rows.map((r) => r.length));
    this.parcels = [];
    this.wardens = [];
    let start = null;
    for (let row = 0; row < this.rows.length; row++) {
      for (let col = 0; col < this.cols; col++) {
        if (this.wall(col, row)) {
          assets.add(this, 'hedge', col * t, row * t, { depth: -1 });
          continue;
        }
        assets.add(this, 'path', col * t, row * t, { frame: `v${rng.int(0, 2)}`, depth: -2 });
        const c = this.rows[row][col];
        if (c === 'P' || !start) start = this.stand(col, row); // without a P: the first free tile
        if (c === 'o') this.addParcel(col, row);
        else if (c === 'h' || c === 'v') this.addWarden(col, row, c === 'h');
      }
    }

    this.hero = createActor(this, {
      id: 'hero',
      x: start.x,
      y: start.y,
      speed: T.player.speed,
      canMove: (x, y) => this.free(x, y),
    });

    // the camera looks at a point that glides after the hero (see update) and never leaves the map
    this.eye = { x: start.x, y: start.y };
    this.cameras.main.setBounds(0, 0, this.cols * t, this.rows.length * t);
    this.cameras.main.startFollow(this.eye, true);

    this.firefly = assets.add(this, 'firefly', start.x, start.y, { depth: 80000 }).setVisible(false);
    this.tweens.add({ targets: this.firefly, alpha: 0.55, duration: 400, yoyo: true, repeat: -1 });

    this.hud = ui.hud(this);
    this.hud.add('score', 'top-left', '');
    this.hud.add('time', 'top', '');
    this.hud.add('lives', 'top-right', '');
    this.hud.add('left', 'bottom-left', '');
    this.paintHud();

    if (this.level > 1) {
      this.announce(`LEVEL ${this.level}`, 1100);
      qa.event('level', { level: this.level });
    } else audio.sfx('start');
    audio.music(T.round.music[Math.min(this.level, T.round.music.length) - 1]);
    this.events.once('shutdown', () => audio.stopMusic());

    // what the bot needs to find its way: a '#' in a row is a wall, a tile is `tile` pixels wide,
    // and the middle of a footprint is `lift` pixels above the feet
    this.grid = { tile: t, lift: T.player.body.h / 2, rows: this.rows };
    qa.expose(this, () => ({
      screen: 'play',
      score: this.score,
      lives: this.lives,
      level: this.level,
      timeLeft: this.timeLeft,
      player: this.hero,
      pickups: this.parcels.map((p) => ({ x: p.x, y: p.y })),
      hazards: this.wardens.map((w) => ({ x: w.actor.x, y: w.actor.y })),
      grid: this.grid,
      // those the hero can stand behind or in front of: the runner checks the drawing order
      sorted: this.wardens.map((w) => ({ x: w.actor.x, y: w.actor.y, depth: w.actor.sprite.depth })),
    }));
  }

  /** Is this tile a hedge? Everything outside the map is one too. */
  wall(col, row) {
    const c = this.rows[row] && this.rows[row][col];
    return !c || c === '#';
  }

  /** Where the feet are when somebody stands in the middle of a tile. */
  stand(col, row) {
    const t = tuning.map.tile;
    return { x: col * t + t / 2, y: row * t + t / 2 + tuning.player.body.h / 2 };
  }

  /** Can the hero's feet be at (x, y)? The footprint is a box of body.w by body.h that ends at the feet. */
  free(x, y) {
    const t = tuning.map.tile;
    const { w, h } = tuning.player.body;
    for (let row = Math.floor((y - h) / t); row <= Math.floor(y / t); row++) {
      for (let col = Math.floor((x - w / 2) / t); col <= Math.floor((x + w / 2) / t); col++) {
        if (this.wall(col, row)) return false;
      }
    }
    return true;
  }

  addParcel(col, row) {
    const at = this.stand(col, row);
    this.parcels.push(assets.add(this, 'parcel', at.x, at.y, { depth: at.y }));
  }

  /** A warden walks a straight line through its tile, from hedge to hedge and back. */
  addWarden(col, row, sideways) {
    const T = tuning.wardens;
    const t = tuning.map.tile;
    const dx = sideways ? 1 : 0;
    const dy = 1 - dx;
    let back = 0;
    let ahead = 0;
    while (!this.wall(col - dx * (back + 1), row - dy * (back + 1))) back += 1;
    while (!this.wall(col + dx * (ahead + 1), row + dy * (ahead + 1))) ahead += 1;
    const at = this.stand(col, row);
    const home = sideways ? at.x : at.y;
    const speed = Math.min(T.maxSpeed, T.speed + (this.level - 1) * T.speedPerLevel);
    const actor = createActor(this, { id: 'warden', x: at.x, y: at.y, speed });
    this.wardens.push({ actor, dx, dy, dir: rng.sign(), from: home - back * t, to: home + ahead * t, wait: 0 });
  }

  /** A line of text that fades out, above the middle of the screen: the middle is where the hero is. */
  announce(text, ms) {
    ui.banner(this, text, ms).setY(Math.round(ui.height * 0.24));
  }

  paintHud() {
    this.hud.set('score', `SCORE ${this.score}`);
    this.hud.set('lives', `LIVES ${this.lives}`);
    this.hud.set('time', tuning.round.seconds ? `TIME ${Math.max(0, Math.ceil(this.timeLeft))}` : '');
    this.hud.set('left', `LEVEL ${this.level}  PARCELS ${this.parcels.length}`);
  }

  update(time, delta) {
    const T = tuning;
    const hero = this.hero;
    const playing = !this.over && !this.cleared;
    const dt = Math.min(50, delta) / 1000;

    // the hero: 8 ways to walk, 4 ways to look. On a diagonal he keeps looking up or down if that is
    // half of it, and looks sideways if not; the kit then holds that facing for as long as he walks
    const m = input.move();
    if (playing && m.x && m.y && hero.facing !== (m.y > 0 ? 'S' : 'N')) hero.face(m.x > 0 ? 'E' : 'W');
    hero.move(playing ? m.x : 0, playing ? m.y : 0).update(delta);

    // the camera's eye glides after the hero. It moves here and not with the engine's own smoothing,
    // which only runs when a frame is drawn: a test play steps the game without drawing
    const glide = Math.min(1, delta / T.camera.followMs);
    this.eye.x += (hero.x - this.eye.x) * glide;
    this.eye.y += (hero.y - this.eye.y) * glide;

    if (!playing) {
      for (let i = 0; i < this.wardens.length; i++) this.wardens[i].actor.move(0, 0).update(delta);
      return;
    }

    // parcels: collect on touch
    const reach = T.parcels.reach;
    for (let i = this.parcels.length - 1; i >= 0; i--) {
      const p = this.parcels[i];
      if (Math.abs(p.x - hero.x) > reach || Math.abs(p.y - hero.y) > reach) continue;
      this.parcels.splice(i, 1);
      this.collect(p);
    }
    if (!this.parcels.length) return this.clearLevel();

    // the firefly floats beside the hero, on the side of the nearest parcel that is still far away
    let near = this.parcels[0];
    let far = Infinity;
    for (let i = 0; i < this.parcels.length; i++) {
      const p = this.parcels[i];
      const d = Math.hypot(p.x - hero.x, p.y - hero.y);
      if (d < far) {
        far = d;
        near = p;
      }
    }
    const orbit = T.firefly.radius / (far || 1);
    this.firefly.setVisible(far > T.firefly.hideWithin);
    this.firefly.setPosition(hero.x + (near.x - hero.x) * orbit, hero.y - 6 + (near.y - hero.y) * orbit);

    // wardens: walk the patrol line, wait a moment at each end and turn round. A touch costs a life
    for (let i = 0; i < this.wardens.length; i++) {
      const w = this.wardens[i];
      const a = w.actor;
      w.wait -= delta;
      const go = w.wait > 0 ? 0 : w.dir;
      a.move(w.dx * go, w.dy * go).update(delta);
      const at = w.dx ? a.x : a.y;
      if (go && (go > 0 ? at >= w.to : at <= w.from)) {
        w.dir = -go;
        w.wait = T.wardens.waitMs;
      }
      if (Math.hypot(a.x - hero.x, a.y - hero.y) < T.wardens.reach && hero.hurt({ fromX: a.x, fromY: a.y, invulnerable: T.player.invulnerableMs })) {
        this.lives -= 1;
        audio.sfx('hurt');
        fx.shake(this, 4, 160);
        fx.burst(this, hero.x, hero.y - 6, { color: 0xff5a6e, count: 10 });
        qa.event('life-lost', { lives: this.lives });
        if (this.lives <= 0) return this.finish('OUT OF LIVES');
      }
    }

    // the clock
    if (T.round.seconds) {
      this.timeLeft -= dt;
      const whole = Math.ceil(this.timeLeft);
      if (whole <= 5 && whole !== this.lastTick && whole > 0) {
        this.lastTick = whole;
        audio.sfx('tick');
      }
      if (this.timeLeft <= 0) return this.finish('TIME UP');
    }
    this.paintHud();
  }

  collect(parcel) {
    const points = tuning.parcels.score * this.level;
    this.score += points;
    audio.sfx('pickup');
    fx.burst(this, parcel.x, parcel.y - 5, { color: 0xe8b56a, count: 8 });
    fx.float(this, parcel.x, parcel.y - 14, `+${points}`, '#ffe9a8');
    parcel.destroy();
    qa.event('pickup', { score: this.score });
  }

  /** Every parcel is in: a bonus for the time left, a short pause, then the next garden. */
  clearLevel() {
    const T = tuning;
    const bonus = Math.ceil(this.timeLeft) * T.round.bonusPerSecond;
    this.score += bonus;
    this.cleared = true;
    this.firefly.setVisible(false);
    audio.stopMusic();
    audio.sfx('levelup');
    this.announce(bonus ? `CLEAR! +${bonus}` : 'CLEAR!', T.round.clearMs);
    this.paintHud();
    this.time.delayedCall(T.round.clearMs, () => this.scene.restart({ level: this.level + 1, score: this.score, lives: this.lives }));
  }

  finish(reason) {
    this.over = true;
    this.hero.alive = false;
    this.firefly.setVisible(false);
    audio.stopMusic();
    audio.sfx('lose');
    const before = save.get('best', 0);
    const record = this.score > before;
    if (record) save.set('best', this.score);
    this.paintHud();
    qa.event('round-over', { reason, score: this.score });
    this.time.delayedCall(800, () => this.scene.start('GameOver', { score: this.score, best: Math.max(before, this.score), level: this.level, reason, record }));
  }
}
