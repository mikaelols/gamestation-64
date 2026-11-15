/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { fx } from '../kit/fx.js';
import { qa, rng } from '../kit/qa.js';
import { tuning, save } from '../kit/tuning.js';
import { createHero } from '../hero.js';

const DEPTH = { sky: -100, hills: -90, level: 0, things: 10, hero: 20 };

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
    this.over = false;
    this.cleared = false; // true from touching the flag until the next level stands
    this.respawnIn = 0; // ms until the hero is put back after a lost life
    this.lastTick = 0;
    this.look = T.camera.lookAhead; // how far ahead of the hero the camera looks right now

    this.readLevel();
    this.physics.world.gravity.y = T.player.gravity;
    this.physics.world.setBounds(0, 0, this.levelW, ui.height, true, true, false, false); // a wall at each end, open above and below
    this.cameras.main.setBounds(0, 0, this.levelW, ui.height);

    // the sky stays where it is; the hills drift by slower than the level (parallax)
    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.sky);
    const { hillEvery, hillSink, parallax } = T.scenery;
    const seen = ui.width + (this.levelW - ui.width) * parallax; // how much of the hill layer the camera ever shows
    for (let x = rng.range(0, hillEvery); x < seen + hillEvery; x += hillEvery * rng.range(0.7, 1.3)) {
      assets.add(this, 'hill', Math.round(x), ui.height + rng.int(0, hillSink), { depth: DEPTH.hills }).setScrollFactor(parallax);
    }

    this.things = []; // everything a level is made of, so that the next level can clear it away
    this.solids = []; // ground and ledges: what the hero stands on
    this.stars = [];
    this.walkers = [];
    this.spikes = [];
    this.goal = null;
    this.buildLevel();

    this.hero = createHero(this, { x: this.start.x, y: this.start.y, depth: DEPTH.hero });
    this.physics.add.collider(this.hero.sprite, this.solids);
    this.safe = { x: this.start.x, y: this.start.y }; // where a lost life puts the hero back
    this.follow(0);

    this.hud = ui.hud(this);
    this.hud.add('score', 'top-left', 'SCORE 0');
    this.hud.add('time', 'top', '');
    this.hud.add('lives', 'top-right', '');
    this.hud.add('level', 'bottom', '');
    this.paintHud();

    audio.sfx('start');
    audio.music('drive');
    this.events.once('shutdown', () => audio.stopMusic());

    qa.expose(this, () => ({
      screen: 'play',
      score: this.score,
      lives: this.lives,
      level: this.level,
      timeLeft: this.timeLeft,
      player: this.hero,
      pickups: this.stars.map((s) => ({ x: s.x, y: s.y })),
      hazards: [
        ...this.walkers.map((w) => ({ kind: 'walker', x: w.sprite.x, y: w.sprite.y, vx: w.to > w.from ? w.dir * w.speed : 0 })),
        ...this.spikes.map((s) => ({ kind: 'spikes', x: s.x, y: s.y, w: s.w })),
      ],
      goal: this.goal && { x: this.goal.x, y: this.goal.y },
      floor: this.floorAhead(), // the ground around the hero, for the bot
    }));
  }

  // ---------- the level ----------

  /** Read the level from tuning.json: the screens stand side by side, each a list of rows of characters. */
  readLevel() {
    const L = tuning.level;
    const tile = L.tile;
    // a row that is too short is filled with air, so one miscounted line cannot shift the screens after it
    const widthOf = (screen) => Math.max(...screen.map((line) => line.length));
    this.grid = [];
    for (let row = 0; row < L.screens[0].length; row++) {
      this.grid.push(L.screens.map((screen) => (screen[row] || '').padEnd(widthOf(screen), '.')).join(''));
    }
    this.tile = tile;
    this.rows = this.grid.length;
    this.cols = this.grid[0].length;
    this.levelW = this.cols * tile;
    this.top = ui.height - this.rows * tile; // the bottom row sits at the bottom of the picture
    this.start = { x: 2.5 * tile, y: this.top + (this.rows - 2) * tile }; // unless a P says where
    this.tops = []; // per column: where the ground begins (null over a pit)
    for (let col = 0; col < this.cols; col++) {
      let ground = null;
      for (let row = this.rows - 1; row >= 0; row--) {
        const ch = this.at(col, row);
        if (ch === '#') ground = this.top + row * tile;
        else if (ch === 'P') this.start = { x: (col + 0.5) * tile, y: this.top + (row + 1) * tile };
      }
      this.tops.push(ground);
    }
  }

  /** The character of a cell. Everything outside the level is air. */
  at(col, row) {
    const line = this.grid[row];
    return (line && line[col]) || '.';
  }

  /** Can something stand in this cell: free space with ground or a ledge right below? */
  walkable(col, row) {
    const here = this.at(col, row);
    return here !== '#' && here !== '^' && '#-'.includes(this.at(col, row + 1));
  }

  /** Is there ground or a ledge right under this point? (The feet rest on a tile top, give or take a rounding error.) */
  groundUnder(x, y) {
    return '#-'.includes(this.at(Math.floor(x / this.tile), Math.floor((y + 2 - this.top) / this.tile)));
  }

  /** Build the level from the grid: pictures, stars, walkers, the flag, and the bodies to stand on. */
  buildLevel() {
    const T = tuning.walkers;
    const tile = this.tile;
    const speed = Math.min(T.maxSpeed, T.speed + (this.level - 1) * T.speedPerLevel); // each level they are faster
    const keep = (thing) => {
      this.things.push(thing);
      return thing;
    };
    for (let row = 0; row < this.rows; row++) {
      const y = this.top + row * tile;
      for (let col = 0; col < this.cols; col++) {
        const x = col * tile;
        const ch = this.at(col, row);
        if (ch === '#') {
          // grass where the ground is open to the sky, earth below it; the variants of a tile take turns
          const id = this.at(col, row - 1) === '#' ? 'dirt' : 'ground';
          const variant = (col * 3 + row) % (assets.entry(id).variants || 1);
          keep(assets.add(this, id, x, y, { frame: `v${variant}`, depth: DEPTH.level }));
        } else if (ch === '-') {
          keep(assets.add(this, 'ledge', x, y, { depth: DEPTH.level }));
        } else if (ch === '^') {
          keep(assets.add(this, 'spikes', x, y + tile, { depth: DEPTH.level }));
        } else if (ch === 'o') {
          const star = keep(assets.add(this, 'star', x + tile / 2, y + tile / 2, { depth: DEPTH.things }));
          star.play({ key: assets.anim('star', 'twinkle'), delay: (col % 4) * 70 }); // not all in step
          this.stars.push(star);
        } else if (ch === 'w') {
          // a walker paces along what it stands on, up to `range` tiles either way
          let first = col;
          let last = col;
          while (col - first < T.range && this.walkable(first - 1, row)) first -= 1;
          while (last - col < T.range && this.walkable(last + 1, row)) last += 1;
          const sprite = keep(assets.add(this, 'walker', x + tile / 2, y + tile, { depth: DEPTH.things }));
          const walker = { sprite, from: (first + 0.5) * tile, to: (last + 0.5) * tile, dir: rng.sign(), speed };
          sprite.play(assets.anim('walker', last > first ? 'walk' : 'idle', walker.dir > 0 ? 'E' : 'W'));
          this.walkers.push(walker);
        } else if (ch === 'F') {
          keep(assets.add(this, 'flag', x + tile / 2, y + tile, { play: 'wave', depth: DEPTH.level }));
          this.goal = { x: x + tile / 2, y: y + tile };
        }
      }
    }
    this.addBodies();
  }

  /**
   * The bodies of the level: one static body per block of ground and per ledge, not one per tile.
   * That is fewer bodies, and there are no seams between tiles for a foot to catch on.
   */
  addBodies() {
    const T = tuning.spikes;
    const tile = this.tile;
    const blocks = [];
    let above = new Map(); // "first-last column" of a run of ground -> the block it belongs to
    for (let row = 0; row < this.rows; row++) {
      const y = this.top + row * tile;
      const here = new Map();
      for (let col = 0; col < this.cols; col++) {
        const ch = this.at(col, row);
        if (ch !== '#' && ch !== '-' && ch !== '^') continue;
        let last = col;
        while (this.at(last + 1, row) === ch) last += 1;
        const x = col * tile;
        const w = (last - col + 1) * tile;
        if (ch === '#') {
          // the same run in the row above is the same block: it grows downwards
          const key = `${col}-${last}`;
          let block = above.get(key);
          if (block) block.h += tile;
          else blocks.push((block = { x, y, w, h: tile }));
          here.set(key, block);
        } else if (ch === '-') {
          this.addSolid(x, y, w, tile, true);
        } else {
          // spikes hurt in a box a little smaller than the picture
          this.spikes.push({ x: x + w / 2, y: y + tile, w, left: x + T.inset, right: x + w - T.inset, top: y + tile - T.hitH });
        }
        col = last;
      }
      above = here;
    }
    for (const b of blocks) this.addSolid(b.x, b.y, b.w, b.h, false);
  }

  /** A static body to stand on. A ledge only holds from above: the hero jumps up through it. */
  addSolid(x, y, w, h, ledge) {
    const zone = this.add.zone(x, y, w, h).setOrigin(0);
    this.physics.add.existing(zone, true);
    if (ledge) {
      zone.body.checkCollision.down = false;
      zone.body.checkCollision.left = false;
      zone.body.checkCollision.right = false;
    }
    this.solids.push(zone);
    this.things.push(zone);
  }

  clearLevel() {
    for (const thing of this.things) thing.destroy();
    this.things.length = 0;
    this.solids.length = 0;
    this.stars.length = 0;
    this.walkers.length = 0;
    this.spikes.length = 0;
    this.goal = null;
  }

  /** For the bot: where the ground begins in the columns around the hero (null over a pit). */
  floorAhead() {
    const first = Math.floor(this.hero.x / this.tile) - 2;
    const tops = [];
    for (let col = first; col < first + 16; col++) tops.push(this.tops[Phaser.Math.Clamp(col, 0, this.cols - 1)]);
    return { x: first * this.tile, tile: this.tile, tops };
  }

  paintHud() {
    this.hud.set('score', `SCORE ${this.score}`);
    this.hud.set('lives', `LIVES ${Math.max(0, this.lives)}`);
    this.hud.set('time', tuning.round.seconds ? `TIME ${Math.max(0, Math.ceil(this.timeLeft))}` : '');
    this.hud.set('level', `LEVEL ${this.level}`);
  }

  // ---------- one frame ----------

  update(time, delta) {
    const T = tuning;
    const hero = this.hero;
    const dt = Math.min(50, delta) / 1000;

    this.moveWalkers(dt);
    if (this.over || this.cleared) {
      hero.update(delta); // no input: it stands, or stays out
      this.follow(dt);
      return;
    }

    // after a lost life the hero comes back at the last safe spot, blinking
    if (hero.out) {
      this.respawnIn -= dt * 1000;
      if (this.respawnIn <= 0) {
        hero.place(this.safe.x, this.safe.y, T.player.invulnerableMs);
        audio.sfx('bounce');
        fx.burst(this, hero.x, hero.y - 6, { color: 0xffffff, count: 8, speed: 60 });
      }
    }

    const m = input.move();
    hero.update(delta, m.x, input.pressed('jump'), input.held('jump'));

    if (!hero.out) {
      this.rememberSafeSpot();
      this.collectStars();
      const danger = this.touching();
      if (danger !== null) this.loseLife(danger);
      else if (hero.body.top > ui.height + T.level.fallBelow) this.loseLife(); // down a pit
      else if (this.goal && hero.x > this.goal.x - T.goal.reach) this.clear(); // the flag is a finish line
    }

    // the clock
    if (T.round.seconds && !this.over && !this.cleared) {
      this.timeLeft -= dt;
      const whole = Math.ceil(this.timeLeft);
      if (whole <= 5 && whole !== this.lastTick && whole > 0) {
        this.lastTick = whole;
        audio.sfx('tick');
      }
      if (this.timeLeft <= 0) this.finish('TIME UP');
    }
    this.follow(dt);
    this.paintHud();
  }

  /** Walkers pace between the two ends of their stretch. */
  moveWalkers(dt) {
    for (const w of this.walkers) {
      if (w.to <= w.from) continue; // no room to pace
      const s = w.sprite;
      s.x += w.dir * w.speed * dt;
      if (s.x <= w.from || s.x >= w.to) {
        w.dir = s.x <= w.from ? 1 : -1;
        s.x = Phaser.Math.Clamp(s.x, w.from, w.to);
        s.play(assets.anim('walker', 'walk', w.dir > 0 ? 'E' : 'W'));
      }
    }
  }

  /** While the hero stands firmly on the ground, away from danger, remember the spot. */
  rememberSafeSpot() {
    const T = tuning.player;
    const hero = this.hero;
    if (!hero.onGround) return;
    const x = hero.x;
    const y = hero.y;
    if (!this.groundUnder(x - T.safeMargin, y) || !this.groundUnder(x + T.safeMargin, y)) return; // too close to an edge
    for (const s of this.spikes) if (x > s.left - T.safeDistance && x < s.right + T.safeDistance) return;
    for (const w of this.walkers) if (Math.abs(w.sprite.x - x) < T.safeDistance && Math.abs(w.sprite.y - y) < 2 * this.tile) return;
    this.safe.x = x;
    this.safe.y = y;
  }

  collectStars() {
    const T = tuning.stars;
    const body = this.hero.body;
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const star = this.stars[i];
      if (Math.abs(star.x - body.center.x) > body.halfWidth + T.reach || Math.abs(star.y - body.center.y) > body.halfHeight + T.reach) continue;
      this.stars.splice(i, 1);
      this.score += T.score * this.level;
      audio.sfx('coin');
      fx.burst(this, star.x, star.y, { color: 0xffe066, count: 8 });
      fx.float(this, star.x, star.y - 6, `+${T.score * this.level}`, '#ffe066');
      star.destroy();
      qa.event('pickup', { score: this.score });
    }
  }

  /** The x of a walker or of spikes that the hero's body is inside, or null. Nothing hurts while it blinks. */
  touching() {
    const T = tuning.walkers;
    const body = this.hero.body;
    if (this.hero.invulnerable) return null;
    for (const s of this.spikes) {
      if (body.right > s.left && body.left < s.right && body.bottom > s.top && body.top < s.y) return s.x;
    }
    for (const w of this.walkers) {
      const x = w.sprite.x;
      const y = w.sprite.y; // its feet
      if (body.right > x - T.hitW / 2 && body.left < x + T.hitW / 2 && body.bottom > y - T.hitH && body.top < y) return x;
    }
    return null;
  }

  /** A life is lost to a walker or spikes at `fromX`, or (with no fromX) down a pit. */
  loseLife(fromX) {
    const hero = this.hero;
    this.lives -= 1;
    hero.hurt(fromX);
    audio.sfx('hurt');
    fx.shake(this, 4, 160);
    fx.burst(this, hero.x, Math.min(hero.y, ui.height) - 6, { color: 0xff5d5d, count: 10, speed: 100 });
    qa.event('life-lost', { lives: this.lives });
    if (this.lives <= 0) this.finish('OUT OF LIVES');
    else this.respawnIn = tuning.player.respawnMs;
  }

  /** The flag is reached: points for it and for the time left, a short pause, then the next level. */
  clear() {
    const T = tuning.goal;
    this.cleared = true;
    const bonus = (T.score + Math.ceil(this.timeLeft) * T.timeBonus) * this.level;
    this.score += bonus;
    audio.sfx('win');
    fx.burst(this, this.goal.x, this.goal.y - 24, { color: 0xffd23f, count: 12, speed: 110, life: 400 });
    fx.float(this, this.goal.x, this.goal.y - 36, `+${bonus}`, '#ffd23f');
    ui.banner(this, 'LEVEL CLEAR', T.pauseMs);
    this.paintHud();
    this.time.delayedCall(T.pauseMs, () => this.nextLevel());
  }

  /** The same level again, harder: the walkers are faster. Score and lives carry over, the clock starts again. */
  nextLevel() {
    const T = tuning;
    this.level += 1;
    this.timeLeft = T.round.seconds;
    this.lastTick = 0;
    this.clearLevel();
    this.buildLevel();
    this.hero.facing = 'E';
    this.hero.place(this.start.x, this.start.y);
    this.safe.x = this.start.x;
    this.safe.y = this.start.y;
    this.look = T.camera.lookAhead;
    this.cleared = false;
    this.follow(0);
    this.paintHud();
    audio.sfx('levelup');
    ui.banner(this, `LEVEL ${this.level}`, 1100);
    qa.event('level', { level: this.level });
  }

  /**
   * The camera keeps the hero in view and looks a little ahead of it, in whole pixels so that
   * nothing shimmers. It is moved here and not by camera.startFollow(), which only moves when a
   * frame is drawn: the test bots step the game without drawing. setBounds() keeps it inside the level.
   */
  follow(dt) {
    const T = tuning.camera;
    const hero = this.hero;
    const want = hero.facing === 'E' ? T.lookAhead : -T.lookAhead;
    this.look += (want - this.look) * Math.min(1, T.ease * dt);
    this.cameras.main.scrollX = Math.round(hero.x) + Math.round(this.look) - ui.width / 2;
  }

  finish(reason) {
    if (this.over) return;
    this.over = true;
    audio.stopMusic();
    audio.sfx('lose');
    const before = save.get('best', 0);
    const record = this.score > before;
    if (record) save.set('best', this.score);
    this.paintHud();
    qa.event('round-over', { reason, score: this.score });
    this.time.delayedCall(700, () => this.scene.start('GameOver', { score: this.score, best: Math.max(before, this.score), level: this.level, reason, record }));
  }
}
