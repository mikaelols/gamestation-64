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

  create() {
    const T = tuning;
    this.score = 0;
    this.lives = T.round.lives;
    this.timeLeft = T.round.seconds; // 0 means no clock: lives only
    this.level = 1;
    this.collected = 0;
    this.over = false;
    this.dashFor = 0;
    this.dashCooldown = 0;
    this.lastTick = 0;

    const inset = T.arena.inset;
    this.arena = { x: inset, y: T.arena.top, w: ui.width - 2 * inset, h: ui.height - T.arena.top - inset };
    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setDepth(-10);
    const a = this.arena;
    this.add.rectangle(a.x, a.y, a.w, a.h, Phaser.Display.Color.HexStringToColor(T.colors.floor).color, 0.55).setOrigin(0).setDepth(-5);
    this.add.rectangle(a.x, a.y, a.w, a.h).setOrigin(0).setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(T.colors.wall).color).setDepth(-4);

    const pad = T.player.radius;
    this.hero = createActor(this, {
      id: 'hero',
      x: a.x + a.w / 2,
      y: a.y + a.h / 2,
      speed: T.player.speed,
      bounds: { x: a.x + pad, y: a.y + pad + 4, w: a.w - 2 * pad, h: a.h - 2 * pad - 4 },
    });

    this.sparks = [];
    this.drones = [];
    for (let i = 0; i < T.sparks.atOnce; i++) this.spawnSpark();
    for (let i = 0; i < T.drones.start; i++) this.spawnDrone();

    this.hud = ui.hud(this);
    this.hud.add('score', 'top-left', 'SCORE 0');
    this.hud.add('time', 'top', '');
    this.hud.add('lives', 'top-right', '');
    this.paintHud();

    audio.define('dash', { wave: 'sawtooth', freq: 300, to: 900, dur: 0.12, vol: 0.16 });
    audio.sfx('start');
    audio.music('drive');
    this.events.once('shutdown', () => audio.stopMusic());

    qa.expose(this, () => ({
      screen: 'play',
      score: this.score,
      lives: this.lives,
      level: this.level,
      timeLeft: this.timeLeft,
      dashReady: this.dashCooldown <= 0,
      player: this.hero,
      pickups: this.sparks.map((s) => ({ x: s.x, y: s.y })),
      hazards: this.drones.map((d) => ({ x: d.x, y: d.y, vx: d.vx, vy: d.vy })),
    }));
  }

  /** A random spot in the arena, at least `clear` pixels from the hero. */
  freeSpot(margin, clear) {
    const a = this.arena;
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 30; tries++) {
      x = rng.range(a.x + margin, a.x + a.w - margin);
      y = rng.range(a.y + margin, a.y + a.h - margin);
      if (Math.hypot(x - this.hero.x, y - this.hero.y) >= clear) break;
    }
    return { x, y };
  }

  spawnSpark() {
    const p = this.freeSpot(tuning.sparks.margin, 28);
    const s = assets.add(this, 'spark', p.x, p.y, { play: 'spin' });
    s.setDepth(p.y);
    this.sparks.push(s);
    fx.pop(s, 1.5, 200);
  }

  spawnDrone() {
    const T = tuning.drones;
    const p = this.freeSpot(16, T.safeRadius);
    const d = assets.add(this, 'drone', p.x, p.y, { play: 'hover' });
    const angle = rng.range(0, Math.PI * 2);
    const speed = T.speed + (this.level - 1) * T.speedPerLevel;
    d.vx = Math.cos(angle) * speed;
    d.vy = Math.sin(angle) * speed;
    this.drones.push(d);
  }

  paintHud() {
    this.hud.set('score', `SCORE ${this.score}`);
    this.hud.set('lives', `LIVES ${this.lives}`);
    this.hud.set('time', tuning.round.seconds ? `TIME ${Math.max(0, Math.ceil(this.timeLeft))}` : `LEVEL ${this.level}`);
  }

  update(time, delta) {
    if (this.over) {
      this.hero.move(0, 0).update(delta);
      return;
    }
    const T = tuning;
    const dt = Math.min(50, delta) / 1000;

    // the hero: move, and dash on the action button
    const m = input.move();
    this.dashCooldown -= delta;
    if (this.dashFor > 0) {
      this.dashFor -= delta;
      if (this.dashFor <= 0) this.hero.speed = T.player.speed;
    } else if (input.pressed('dash') && this.dashCooldown <= 0 && (m.x || m.y)) {
      this.dashFor = T.player.dashMs;
      this.dashCooldown = T.player.dashCooldownMs;
      this.hero.speed = T.player.dashSpeed;
      audio.sfx('dash');
      fx.burst(this, this.hero.x, this.hero.y - 6, { color: 0xffd23f, count: 6, speed: 50 });
      qa.event('dash');
    }
    this.hero.move(m.x, m.y).update(delta);

    // sparks: collect on touch
    const hx = this.hero.x;
    const hy = this.hero.y - 6; // the middle of the body, not the feet
    const reach = T.player.radius + T.sparks.radius;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      if (Math.abs(s.x - hx) > reach || Math.abs(s.y - hy) > reach) continue;
      this.sparks.splice(i, 1);
      this.collect(s);
    }

    // drones: drift, bounce off the walls, hurt on touch
    const a = this.arena;
    const r = T.drones.radius;
    const hit = T.player.radius + r - 1;
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < a.x + r) { d.x = a.x + r; d.vx = Math.abs(d.vx); }
      else if (d.x > a.x + a.w - r) { d.x = a.x + a.w - r; d.vx = -Math.abs(d.vx); }
      if (d.y < a.y + r) { d.y = a.y + r; d.vy = Math.abs(d.vy); }
      else if (d.y > a.y + a.h - r) { d.y = a.y + a.h - r; d.vy = -Math.abs(d.vy); }
      d.setDepth(d.y);
      if (Math.hypot(d.x - hx, d.y - hy) < hit && this.hero.hurt({ fromX: d.x, fromY: d.y, invulnerable: T.player.invulnerableMs })) {
        this.lives -= 1;
        audio.sfx('hurt');
        fx.shake(this, 4, 160);
        fx.burst(this, hx, hy, { color: 0xff4d6d, count: 10 });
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

  collect(spark) {
    const T = tuning;
    this.score += T.sparks.score * this.level;
    this.collected += 1;
    audio.sfx('pickup');
    fx.burst(this, spark.x, spark.y, { color: 0x4ee1ff, count: 8 });
    fx.float(this, spark.x, spark.y - 6, `+${T.sparks.score * this.level}`, '#4ee1ff');
    spark.destroy();
    qa.event('pickup', { score: this.score });
    this.spawnSpark();
    if (this.collected % T.drones.addEverySparks === 0) {
      this.level += 1;
      audio.sfx('levelup');
      ui.banner(this, `LEVEL ${this.level}`, 900);
      qa.event('level', { level: this.level });
      if (this.drones.length < T.drones.max) this.spawnDrone();
    }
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
    this.time.delayedCall(700, () => this.scene.start('GameOver', { score: this.score, best: Math.max(before, this.score), reason, record }));
  }
}
