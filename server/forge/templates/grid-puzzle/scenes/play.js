/* global Phaser */
import { input } from '../kit/input.js';
import { assets } from '../kit/assets.js';
import { createActor } from '../kit/actor.js';
import { audio } from '../kit/audio.js';
import { ui } from '../kit/ui.js';
import { fx } from '../kit/fx.js';
import { qa } from '../kit/qa.js';
import { tuning, save } from '../kit/tuning.js';

// the four moves: one step on the board, and the way the hero looks after it
const MOVES = {
  left: { dx: -1, dy: 0, facing: 'W' },
  right: { dx: 1, dy: 0, facing: 'E' },
  up: { dx: 0, dy: -1, facing: 'N' },
  down: { dx: 0, dy: 1, facing: 'S' },
};
const DIRECTIONS = Object.keys(MOVES);

export class PlayScene extends Phaser.Scene {
  constructor() {
    super('Play');
  }

  init(data) {
    // a new game starts at level 1 with nothing. "Try again" after a lost level comes back with that
    // level, and with the score and the stars from the levels before it
    this.level = data.level || 1;
    this.score = data.score || 0;
    this.stars = data.stars || 0;
  }

  create() {
    const T = tuning;
    this.over = false; // the level is lost: the moves ran out
    this.cleared = false; // the level is cleared: its result is on screen
    this.slide = null; // the move that is on its way
    this.lean = null; // a refused move: the hero leans into what blocks it
    this.stick = ''; // where a stick pointed in the last frame
    this.low = false; // the last few moves: the counter is red
    this.things = []; // everything on screen that belongs to the level
    this.result = []; // the panel that shows a cleared level

    assets.add(this, 'backdrop', 0, 0).setOrigin(0).setDepth(-10);
    // the actor does the sliding: it moves at this speed, in a straight line, for as long as a slide lasts
    this.hero = createActor(this, { id: 'hero', speed: T.slide.cellsPerSecond * T.board.cell });
    // what the bots read about the hero: the actor's own report, plus the cell it is in (or slides to)
    this.heroState = { snapshot: () => ({ ...this.hero.snapshot(), col: this.col, row: this.row }) };

    this.hud = ui.hud(this);
    this.hud.add('level', 'top-left', '');
    this.hud.add('moves', 'top', '');
    this.hud.add('score', 'top-right', '');
    this.hud.add('left', 'bottom-left', '');
    this.hud.add('keys', 'bottom-right', '');

    audio.define('slide', { wave: 'noise', freq: 2600, to: 900, dur: 0.14, vol: 0.1 });
    audio.define('undo', { wave: 'triangle', freq: 660, to: 330, dur: 0.1, vol: 0.22 });
    audio.define('reset', { wave: 'triangle', freq: 494, steps: [1, 0.75, 0.5], dur: 0.2, vol: 0.22 });
    audio.sfx('start');
    audio.music('calm');
    this.events.once('shutdown', () => audio.stopMusic());

    this.loadLevel(this.level);

    qa.expose(this, () => ({
      screen: 'play',
      score: this.score,
      level: this.level,
      moves: this.history.length,
      movesLeft: this.limit - this.history.length,
      par: this.par,
      stars: this.stars,
      busy: !!this.slide || this.cleared || this.over, // true while nothing can be pressed: wait
      player: this.heroState,
      pickups: this.gems.filter((g) => !g.taken).map((g) => ({ x: g.sprite.x, y: g.sprite.y })),
      // what a bot needs to solve the level: in `walls` a '#' stops the hero (a wall or a rock) and a
      // '.' lets it slide on. Read it when `busy` is false: during a slide it is half-way to the new state
      board: {
        cols: this.cols,
        rows: this.rows.length,
        cell: T.board.cell,
        walls: this.walls,
        player: { col: this.col, row: this.row },
        gems: this.gems.filter((g) => !g.taken).map((g) => ({ col: g.col, row: g.row })),
      },
    }));
  }

  /** Lay out a level from its rows of characters (the legend is in tuning.json) and put the hero on its start. */
  loadLevel(level) {
    const T = tuning;
    const cell = T.board.cell;
    const L = T.levels[level - 1];
    for (const thing of this.things) thing.destroy();
    for (const thing of this.result) thing.destroy();
    this.things = [];
    this.result = [];
    this.level = level;
    this.rows = L.rows;
    this.cols = Math.max(...L.rows.map((r) => r.length));
    this.par = L.par;
    this.limit = L.par * T.rules.limitFactor; // the moves the player gets
    this.history = []; // what to put back for each move made; the number of moves is its length
    this.kept = { score: this.score, stars: this.stars }; // what stays if this level is lost
    this.cleared = false;

    // the board sits in the middle of the space between the HUD strips at the top and the bottom
    const w = this.cols * cell;
    const h = L.rows.length * cell;
    this.left = Math.round((ui.width - w) / 2);
    this.top = T.board.top + Math.round((ui.height - T.board.top - T.board.bottom - h) / 2);
    const frame = Phaser.Display.Color.HexStringToColor(T.colors.frame).color;
    this.things.push(this.add.rectangle(this.left - 2, this.top - 2, w + 4, h + 4, frame).setOrigin(0).setDepth(-3));

    const floorKinds = assets.entry('floor').variants || 1;
    const wallKinds = assets.entry('wall').variants || 1;
    this.gems = [];
    this.walls = []; // for the bot: '#' stops the hero, '.' lets it slide on
    let start = { col: 0, row: 0 };
    for (let row = 0; row < L.rows.length; row++) {
      let line = '';
      for (let col = 0; col < this.cols; col++) {
        const c = L.rows[row][col];
        const x = this.left + col * cell;
        const y = this.top + row * cell;
        const mid = y + cell / 2;
        line += this.blocked(col, row) ? '#' : '.';
        if (!c || c === '#') {
          this.things.push(assets.add(this, 'wall', x, y, { frame: `v${(col + row * 2) % wallKinds}`, depth: -1 }));
          continue;
        }
        // the same variant in the same place every time: a hand-made level looks the same on every visit
        this.things.push(assets.add(this, 'floor', x, y, { frame: `v${(col * 2 + row) % floorKinds}`, depth: -2 }));
        if (c === 'o') this.things.push(assets.add(this, 'rock', x + cell / 2, mid, { depth: mid }));
        else if (c === '*') {
          const sprite = assets.add(this, 'gem', x + cell / 2, mid, { play: 'spin', depth: mid });
          this.things.push(sprite);
          this.gems.push({ col, row, sprite, taken: false });
        } else if (c === 'P') start = { col, row };
      }
      this.walls.push(line);
    }

    this.col = start.col;
    this.row = start.row;
    this.hero.face('S').setPosition(this.feetX(this.col), this.feetY(this.row));
    ui.banner(this, `LEVEL ${level}\n${L.name}`.toUpperCase(), T.level.bannerMs);
    this.paintHud();
  }

  /** Does this cell stop the hero? Walls and rocks do, and so does everything outside the board. */
  blocked(col, row) {
    const c = this.rows[row] && this.rows[row][col];
    return !c || c === '#' || c === 'o';
  }

  /** Where the hero's feet are on screen when it stands in a cell. */
  feetX(col) {
    return this.left + (col + 0.5) * tuning.board.cell;
  }

  feetY(row) {
    return this.top + (row + tuning.board.feet) * tuning.board.cell;
  }

  gemsLeft() {
    let n = 0;
    for (let i = 0; i < this.gems.length; i++) if (!this.gems[i].taken) n += 1;
    return n;
  }

  paintHud() {
    const moves = this.history.length;
    const left = this.limit - moves;
    this.hud.set('level', `LEVEL ${this.level}/${tuning.levels.length}`);
    this.hud.set('moves', `MOVES ${moves}  PAR ${this.par}`);
    this.hud.set('score', `SCORE ${this.score}`);
    this.hud.set('left', `MOVES LEFT ${left}`);
    this.hud.set('keys', `${input.label('undo')} UNDO  ${input.label('reset')} RESET`);
    const low = left <= tuning.rules.lowMoves;
    if (low !== this.low) {
      this.low = low;
      this.hud.get('left').setColor(low ? '#ff5a6e' : '#ffffff');
    }
  }

  /**
   * The direction pressed in this frame, if any. A key or a d-pad button is pressed once. A stick
   * (a gamepad's, or the one on a touch screen) has no "pressed", so pushing it a new way counts.
   */
  pressed() {
    let key = '';
    let held = false;
    for (let i = 0; i < DIRECTIONS.length; i++) {
      if (!key && input.pressed(DIRECTIONS[i])) key = DIRECTIONS[i];
      if (input.held(DIRECTIONS[i])) held = true;
    }
    let stick = '';
    if (!held) {
      const m = input.move();
      stick = m.x < 0 ? 'left' : m.x > 0 ? 'right' : m.y < 0 ? 'up' : m.y > 0 ? 'down' : '';
    }
    const pushed = stick !== this.stick ? stick : '';
    this.stick = stick;
    return key || pushed;
  }

  update(time, delta) {
    // read in every frame, so that a stick held through a slide is not taken for a new push after it
    const press = this.pressed();
    if (!this.slide && !this.cleared && !this.over) {
      if (press) this.tryMove(press);
      else if (input.pressed('undo')) this.undo();
      else if (input.pressed('reset')) this.reset();
    }
    if (this.lean) this.leanOn(delta);
    // The slide is moved here, by the actor and the delta of this frame, and not by a tween: tweens
    // run on their own clock in whole milliseconds, so a replay could end a hair off the first run
    const s = this.slide;
    this.hero.move(s ? s.dx : 0, s ? s.dy : 0).update(delta);
    if (s) this.follow(s);
    this.paintHud();
  }

  /** One press, one move: the hero slides until something stops it. A move that cannot move is refused. */
  tryMove(name) {
    const m = MOVES[name];
    const facing = this.hero.facing;
    let cells = 0;
    while (!this.blocked(this.col + m.dx * (cells + 1), this.row + m.dy * (cells + 1))) cells += 1;
    this.lean = null;
    this.hero.face(m.facing).setPosition(this.feetX(this.col), this.feetY(this.row));
    if (!cells) {
      this.lean = { dx: m.dx, dy: m.dy, ms: 0 };
      audio.sfx('error');
      qa.event('blocked', { dir: name });
      return;
    }
    this.history.push({ col: this.col, row: this.row, facing, score: this.score, taken: this.gems.map((g) => g.taken) });
    this.slide = { dx: m.dx, dy: m.dy, cells, done: 0, col: this.col, row: this.row };
    this.col += m.dx * cells;
    this.row += m.dy * cells;
    audio.sfx('slide');
    qa.event('move', { dir: name, cells, moves: this.history.length });
  }

  /** While the hero slides: pick up the gems it passes and stop it exactly on the cell where the slide ends. */
  follow(s) {
    const cell = tuning.board.cell;
    const x = this.feetX(this.col);
    const y = this.feetY(this.row);
    const togo = (x - this.hero.x) * s.dx + (y - this.hero.y) * s.dy; // pixels left to the last cell
    const passed = Math.min(s.cells, Math.floor(s.cells - togo / cell + 0.5));
    while (s.done < passed) {
      s.done += 1;
      this.collect(s.col + s.dx * s.done, s.row + s.dy * s.done);
    }
    if (togo > 0.01) return;
    this.hero.setPosition(x, y);
    this.slide = null;
    this.arrive(s);
  }

  collect(col, row) {
    for (let i = 0; i < this.gems.length; i++) {
      const gem = this.gems[i];
      if (gem.taken || gem.col !== col || gem.row !== row) continue;
      const points = tuning.score.gem;
      gem.taken = true;
      gem.sprite.setVisible(false);
      this.score += points;
      audio.sfx('pickup');
      fx.burst(this, gem.sprite.x, gem.sprite.y, { color: 0xff5fa2, count: 8 });
      fx.float(this, gem.sprite.x, gem.sprite.y - 8, `+${points}`, '#ffd9ea');
      qa.event('pickup', { score: this.score });
    }
  }

  /** The hero has stopped: is the level cleared, or are the moves used up? */
  arrive(s) {
    audio.sfx('land');
    this.pop(this.hero.sprite, s.dx ? 0.8 : 1.2, 120); // squashed against what stopped it
    if (!this.gemsLeft()) return this.clearLevel();
    const left = this.limit - this.history.length;
    if (left <= 0) return this.lose('OUT OF MOVES');
    if (left <= tuning.rules.lowMoves) audio.sfx('tick');
  }

  /** A refused move: the hero leans into what blocks it and comes back. Nothing waits for this. */
  leanOn(delta) {
    const T = tuning.slide;
    const b = this.lean;
    b.ms += delta;
    const out = b.ms < T.bumpMs ? Math.sin((b.ms / T.bumpMs) * Math.PI) * T.bumpPixels : 0;
    this.hero.sprite.setPosition(this.feetX(this.col) + b.dx * out, this.feetY(this.row) + b.dy * out);
    if (b.ms >= T.bumpMs) this.lean = null;
  }

  /** Take back the last move: the hero, the gems and the points are as they were before it. */
  undo() {
    const before = this.history.pop();
    if (!before) return audio.sfx('error'); // nothing to take back
    this.restore(before);
    audio.sfx('undo');
    qa.event('undo', { moves: this.history.length });
  }

  /** Start the level again: every move is taken back, and the moves are counted from zero. */
  reset() {
    if (this.history.length) this.restore(this.history[0]);
    this.history.length = 0;
    audio.sfx('reset');
    qa.event('reset', { level: this.level });
  }

  restore(state) {
    this.lean = null;
    this.col = state.col;
    this.row = state.row;
    this.score = state.score;
    this.hero.face(state.facing).setPosition(this.feetX(state.col), this.feetY(state.row));
    this.pop(this.hero.sprite, 1.2, 120);
    for (let i = 0; i < this.gems.length; i++) {
      const gem = this.gems[i];
      if (gem.taken && !state.taken[i]) this.pop(gem.sprite, 1.5, 180); // back on the board
      gem.taken = state.taken[i];
      gem.sprite.setVisible(!gem.taken);
    }
  }

  /** fx.pop from a clean start: a pop that is still running would leave the picture at the wrong size. */
  pop(target, scale, ms) {
    this.tweens.killTweensOf(target);
    target.setScale(1);
    fx.pop(target, scale, ms);
  }

  /** Every gem is in: stars and points for the moves against par, a moment to look, then the next level. */
  clearLevel() {
    const T = tuning;
    const moves = this.history.length;
    const stars = moves <= this.par ? 3 : moves <= Math.ceil(this.par * T.rules.twoStarFactor) ? 2 : 1;
    const bonus = stars * T.score.star;
    this.cleared = true;
    this.score += bonus;
    this.stars += stars;
    audio.sfx('levelup');

    // the result, in the middle of the board: three stars (the ones not earned are faint) and the points
    const cx = ui.width / 2;
    const cy = this.top + (this.rows.length * T.board.cell) / 2;
    const panel = ui.panel(this, cx - 64, cy - 28, 128, 56, 0x0a1226, 0.9);
    this.result.push(panel, ui.text(this, cx, cy - 24, 'LEVEL CLEAR', { align: 'center', color: '#ffd23f' }));
    for (let i = 0; i < 3; i++) {
      const star = assets.add(this, 'star', cx + (i - 1) * 18, cy, { depth: panel.depth + 1 });
      if (i < stars) fx.pop(star, 1.5, 260);
      else star.setAlpha(0.25);
      this.result.push(star);
    }
    this.result.push(ui.text(this, cx, cy + 12, `${moves} MOVES  +${bonus}`, { align: 'center' }));

    qa.event('level', { level: this.level, moves, par: this.par, stars, score: this.score });
    const last = this.level >= T.levels.length;
    this.time.delayedCall(T.level.clearMs, () => (last ? this.win() : this.loadLevel(this.level + 1)));
  }

  /** The last level is cleared: the win screen, with the best score kept. */
  win() {
    audio.stopMusic();
    audio.sfx('win');
    const before = save.get('best', 0);
    const record = this.score > before;
    if (record) save.set('best', this.score);
    qa.event('round-over', { reason: 'ALL CLEAR', score: this.score });
    this.scene.start('Win', { score: this.score, stars: this.stars, best: Math.max(before, this.score), record });
  }

  /** The moves ran out with gems still on the board: the level is lost and can be tried again. */
  lose(reason) {
    this.over = true;
    this.hero.alive = false;
    audio.stopMusic();
    audio.sfx('lose');
    fx.shake(this, 3, 160);
    qa.event('round-over', { reason, score: this.kept.score });
    this.time.delayedCall(tuning.level.loseMs, () => this.scene.start('GameOver', { reason, level: this.level, score: this.kept.score, stars: this.kept.stars }));
  }
}
