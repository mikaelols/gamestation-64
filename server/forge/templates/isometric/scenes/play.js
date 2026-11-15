/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { createActor } from '../kit/actor.js';
import { createIso } from '../kit/iso.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { fx } from '../kit/fx.js';
import { qa, rng } from '../kit/qa.js';
import { tuning, save } from '../kit/tuning.js';

export class PlayScene extends Phaser.Scene {
  constructor() {
    super('Play');
  }

  create() {
    const T = tuning;
    const M = T.map;
    this.score = 0;
    this.lives = T.round.lives;
    this.timeLeft = T.round.seconds; // 0 means no clock: lives only
    this.level = 1;
    this.over = false;
    this.lastTick = 0;

    this.iso = createIso({ tileW: M.tileW, tileH: M.tileH, originX: M.originX, originY: M.originY });
    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setDepth(-100000);

    // the ground: one diamond per tile, drawn below everything that stands on it
    for (let row = 0; row < M.rows; row++) {
      for (let col = 0; col < M.cols; col++) {
        const p = this.iso.toScreen(col, row);
        assets.add(this, 'ground', p.x, p.y, { frame: `v${rng.int(0, 2)}`, depth: -50000 + (col + row) });
      }
    }

    // trees and rocks: each blocks its tile, and sorts against the hero by its place on the map
    this.blocked = new Set();
    this.props = [];
    const startCol = Math.floor(M.cols / 2);
    const startRow = Math.floor(M.rows / 2);
    const place = (id, count) => {
      for (let n = 0; n < count; n++) {
        for (let tries = 0; tries < 40; tries++) {
          const col = rng.int(0, M.cols - 1);
          const row = rng.int(0, M.rows - 1);
          const key = `${col},${row}`;
          if (this.blocked.has(key) || (Math.abs(col - startCol) <= M.clearAroundStart && Math.abs(row - startRow) <= M.clearAroundStart)) continue;
          this.blocked.add(key);
          const p = this.iso.toScreen(col + 0.5, row + 0.5);
          const prop = assets.add(this, id, p.x, p.y, { depth: this.iso.depth(col + 0.5, row + 0.5) });
          this.props.push(prop);
          break;
        }
      }
    };
    place('tree', M.trees);
    place('rock', M.rocks);

    this.hero = createActor(this, {
      id: 'hero',
      x: startCol + 0.5,
      y: startRow + 0.5,
      speed: T.player.speed,
      space: this.iso,
      canMove: (wx, wy) => this.walkable(wx, wy, T.player.radius),
    });

    this.glimmers = [];
    this.wisps = [];
    this.fillGlimmers();
    for (let i = 0; i < T.wisps.start; i++) this.spawnWisp();

    this.hud = ui.hud(this);
    this.hud.add('score', 'top-left', 'SCORE 0');
    this.hud.add('time', 'top', '');
    this.hud.add('lives', 'top-right', '');
    this.hud.add('left', 'bottom-left', '');
    this.paintHud();

    audio.sfx('start');
    audio.music('calm');
    this.events.once('shutdown', () => audio.stopMusic());

    qa.expose(this, () => ({
      screen: 'play',
      score: this.score,
      lives: this.lives,
      level: this.level,
      timeLeft: this.timeLeft,
      player: this.hero,
      pickups: this.glimmers.map((g) => ({ x: g.x, y: g.y + 10 })),
      hazards: this.wisps.map((w) => ({ x: w.sprite.x, y: w.sprite.y })),
      // things the hero can stand behind or in front of: the runner checks the drawing order
      sorted: this.props.map((p) => ({ x: p.x, y: p.y, depth: p.depth })),
    }));
  }

  /** Can something with this radius (in tiles) stand at this map position? */
  walkable(wx, wy, radius) {
    const M = tuning.map;
    if (wx < radius || wy < radius || wx > M.cols - radius || wy > M.rows - radius) return false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const col = Math.floor(wx) + dx;
        const row = Math.floor(wy) + dy;
        if (!this.blocked.has(`${col},${row}`)) continue;
        // the nearest point of the blocked tile to the circle
        const nx = Math.max(col, Math.min(col + 1, wx));
        const ny = Math.max(row, Math.min(row + 1, wy));
        if (Math.hypot(wx - nx, wy - ny) < radius) return false;
      }
    }
    return true;
  }

  /** A free tile at least `clear` tiles from the hero. Returns its middle. */
  freeTile(clear) {
    const M = tuning.map;
    let col = 0;
    let row = 0;
    for (let tries = 0; tries < 60; tries++) {
      col = rng.int(0, M.cols - 1);
      row = rng.int(0, M.rows - 1);
      if (this.blocked.has(`${col},${row}`)) continue;
      if (Math.hypot(col + 0.5 - this.hero.wx, row + 0.5 - this.hero.wy) < clear) continue;
      if (this.glimmers.some((g) => g.col === col && g.row === row)) continue;
      break;
    }
    return { col, row, wx: col + 0.5, wy: row + 0.5 };
  }

  fillGlimmers() {
    for (let i = 0; i < tuning.glimmers.perLevel; i++) {
      const t = this.freeTile(1.5);
      const p = this.iso.toScreen(t.wx, t.wy);
      const g = assets.add(this, 'glimmer', p.x, p.y, { play: 'spin', depth: this.iso.depth(t.wx, t.wy) });
      g.col = t.col;
      g.row = t.row;
      g.wx = t.wx;
      g.wy = t.wy;
      this.glimmers.push(g);
    }
  }

  spawnWisp() {
    const T = tuning.wisps;
    const t = this.freeTile(T.safeTiles);
    const sprite = assets.add(this, 'wisp', 0, 0, { play: assets.anim('wisp', 'idle') });
    const angle = rng.range(0, Math.PI * 2);
    this.wisps.push({ sprite, wx: t.wx, wy: t.wy, dx: Math.cos(angle), dy: Math.sin(angle) });
  }

  paintHud() {
    this.hud.set('score', `SCORE ${this.score}`);
    this.hud.set('lives', `LIVES ${this.lives}`);
    this.hud.set('time', tuning.round.seconds ? `TIME ${Math.max(0, Math.ceil(this.timeLeft))}` : '');
    this.hud.set('left', `LEVEL ${this.level}  GLIMMERS ${this.glimmers.length}`);
  }

  update(time, delta) {
    if (this.over) {
      this.hero.move(0, 0).update(delta);
      return;
    }
    const T = tuning;
    const M = T.map;
    const dt = Math.min(50, delta) / 1000;

    const m = input.move();
    this.hero.move(m.x, m.y).update(delta);

    // glimmers: collect on touch
    for (let i = this.glimmers.length - 1; i >= 0; i--) {
      const g = this.glimmers[i];
      if (Math.abs(g.wx - this.hero.wx) > T.glimmers.reach || Math.abs(g.wy - this.hero.wy) > T.glimmers.reach) continue;
      this.glimmers.splice(i, 1);
      this.score += T.glimmers.score * this.level;
      audio.sfx('pickup');
      fx.burst(this, g.x, g.y - 12, { color: 0x7cf5ff, count: 10, speed: 110 });
      fx.float(this, g.x, g.y - 26, `+${T.glimmers.score * this.level}`, '#7cf5ff');
      g.destroy();
      qa.event('pickup', { score: this.score });
      if (!this.glimmers.length) this.nextLevel();
    }

    // wisps: drift across the map, lean towards the hero, bounce off the edges
    const speed = T.wisps.speed + (this.level - 1) * T.wisps.speedPerLevel;
    for (let i = 0; i < this.wisps.length; i++) {
      const w = this.wisps[i];
      const tx = this.hero.wx - w.wx;
      const ty = this.hero.wy - w.wy;
      const dist = Math.hypot(tx, ty) || 1;
      w.dx += (tx / dist) * T.wisps.homing * dt;
      w.dy += (ty / dist) * T.wisps.homing * dt;
      const len = Math.hypot(w.dx, w.dy) || 1;
      w.dx /= len;
      w.dy /= len;
      w.wx += w.dx * speed * dt;
      w.wy += w.dy * speed * dt;
      if (w.wx < 0.3) { w.wx = 0.3; w.dx = Math.abs(w.dx); }
      else if (w.wx > M.cols - 0.3) { w.wx = M.cols - 0.3; w.dx = -Math.abs(w.dx); }
      if (w.wy < 0.3) { w.wy = 0.3; w.dy = Math.abs(w.dy); }
      else if (w.wy > M.rows - 0.3) { w.wy = M.rows - 0.3; w.dy = -Math.abs(w.dy); }
      const p = this.iso.toScreen(w.wx, w.wy, 6);
      w.sprite.setPosition(p.x, p.y).setDepth(this.iso.depth(w.wx, w.wy));
      if (dist < T.wisps.reach && this.hero.hurt({ fromX: w.sprite.x, fromY: w.sprite.y, invulnerable: T.player.invulnerableMs })) {
        this.lives -= 1;
        audio.sfx('hurt');
        fx.shake(this, 5, 180);
        fx.burst(this, this.hero.x, this.hero.y - 20, { color: 0xc77dff, count: 12, speed: 120 });
        qa.event('life-lost', { lives: this.lives });
        if (this.lives <= 0) return this.finish('OUT OF LIVES');
      }
    }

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

  nextLevel() {
    const T = tuning;
    this.level += 1;
    this.timeLeft = T.round.seconds;
    audio.sfx('levelup');
    ui.banner(this, `LEVEL ${this.level}`, 1100);
    qa.event('level', { level: this.level });
    this.fillGlimmers();
    if (this.wisps.length < T.wisps.max) this.spawnWisp();
  }

  finish(reason) {
    this.over = true;
    this.hero.alive = false;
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
