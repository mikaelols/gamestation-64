// The headless runner: loads a staged game in a real browser (the Edge or Chrome that is already
// installed, driven by playwright-core, no browser download), plays it with the game's own bot
// through window.__gs64, takes screenshots and reports the gates.
//
//   const runner = await createRunner();              // throws RunnerUnavailable when no browser starts
//   const report = await runner.run({ dir, out, mode: 'quick' | 'full', seed, touch, strict, log });
//   const png = await runner.screenshot({ dir, moment: 'title' | 'play' | 'gameover' });
//   await runner.close();
//
// A report: { ok, mode, gates: [{ id, title, status: pass|fail|warn|skip, blocking, detail }], shots, meta, summary }
// `ok` is true when no blocking gate failed. Nothing here can be overruled by a model.
//
// Gates: boot (real time: no errors, the kit reports ready, the loop runs), flow (title, play,
// game over, restart without a reload), controls (every direction moves the player the right way
// with the right facing and animation, every action causes its event, P pauses, Escape does
// nothing), play (the bot can score), soak (random input at a fast clock: no errors, no broken
// positions, no growing pile of objects, step cost inside the budget), replay (the same seed and
// the recorded input give the same game), screens (the layout holds at each viewport; pictures are
// compared with the previous run).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { installDriver, analysePictures } from './driver.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const FPS = 60;
const VIEWPORTS = [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }];
const TOUCH_VIEWPORT = { width: 390, height: 844 };
const COMPASS = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };
const FACING = { '1,0': 'E', '1,1': 'SE', '0,1': 'S', '-1,1': 'SW', '-1,0': 'W', '-1,-1': 'NW', '0,-1': 'N', '1,-1': 'NE' };

export class RunnerUnavailable extends Error {}

/** A tiny static server for one game folder, on a free local port. */
export function serveDir(dir) {
  const root = path.resolve(dir);
  const server = http.createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      rel = '/';
    }
    if (rel === '/favicon.ico') {
      res.statusCode = 204;
      return res.end();
    }
    const abs = path.join(root, rel.endsWith('/') ? `${rel}index.html` : rel);
    if (!abs.startsWith(root + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      res.statusCode = 404;
      return res.end('Not found');
    }
    res.setHeader('Content-Type', MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(abs).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

async function launch() {
  let chromium;
  try {
    ({ chromium } = await import('playwright-core'));
  } catch {
    throw new RunnerUnavailable('playwright-core is not installed. Run "npm install".');
  }
  const args = ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'];
  const tries = [];
  if (process.env.FORGE_BROWSER) tries.push({ executablePath: process.env.FORGE_BROWSER });
  tries.push({ channel: 'msedge' }, { channel: 'chrome' });
  let last = null;
  for (const how of tries) {
    try {
      const browser = await chromium.launch({ ...how, headless: true, args });
      return { browser, name: how.channel || how.executablePath };
    } catch (err) {
      last = err;
    }
  }
  throw new RunnerUnavailable(`No browser could be started for the test play (tried Edge and Chrome). Set FORGE_BROWSER to a Chromium-based browser. ${String(last && last.message).split('\n')[0]}`);
}

const withTimeout = (promise, ms, what) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} did not finish in ${Math.round(ms / 1000)} s. The game froze (an endless loop?).`)), ms)),
  ]);

const secs = (frames) => `${(frames / FPS).toFixed(1)} s`;
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** One game page under test. */
class Session {
  constructor(context, base, log) {
    this.context = context;
    this.base = base;
    this.log = log;
    this.page = null;
    this.pageErrors = [];
  }

  async open({ manual = true, seed = 7, viewport } = {}) {
    if (this.page) await this.page.close().catch(() => {});
    this.pageErrors = [];
    const page = await this.context.newPage();
    this.page = page;
    if (viewport) await page.setViewportSize(viewport);
    page.on('pageerror', (e) => this.pageErrors.push(String(e.message || e).slice(0, 300)));
    page.on('console', (m) => {
      if (m.type() === 'error' && /Failed to load resource/.test(m.text())) this.pageErrors.push(`${m.text()} (${String(m.location().url || '').split('/').slice(3).join('/')})`);
    });
    await page.addInitScript(installDriver);
    const query = manual ? `?qa=1&seed=${seed}` : `?seed=${seed}`;
    await page.goto(`${this.base}/index.html${query}`, { waitUntil: 'load', timeout: 20000 });
    return page;
  }

  eval(fn, arg, ms = 20000, what = 'A step of the test') {
    return withTimeout(this.page.evaluate(fn, arg), ms, what);
  }

  /** In manual mode: step until the kit reports ready. */
  async waitReady(maxMs = 10000) {
    const t0 = Date.now();
    for (;;) {
      const r = await this.eval(() => {
        const g = window.__gs64;
        if (!g) return { none: true };
        if (!g.ready && g.isManual) g.advance(1, 'none');
        return { ready: g.ready, errors: g.errors };
      });
      if (r.ready) return true;
      if (Date.now() - t0 > maxMs) {
        const why = r.none ? 'window.__gs64 never appeared: main.js must call boot() from kit/boot.js' : `the kit never reported ready${r.errors && r.errors.length ? `: ${r.errors[0]}` : ' (did the first scene finish create()?)'}`;
        throw new Error(`The game did not start: ${why}.`);
      }
      await new Promise((r2) => setTimeout(r2, 15));
    }
  }

  errors() {
    return this.eval(() => (window.__gs64 ? window.__gs64.errors : [])).then((list) => [...new Set([...this.pageErrors, ...list])]);
  }

  /** Fresh game with a seed, then from the title into play. Returns the state in play. */
  async toPlay(seed, startFrames = 5 * FPS) {
    const r = await this.eval(
      ({ seed, startFrames }) => {
        const g = window.__gs64;
        g.restart(seed);
        const title = window.__qa.until({ screenIn: ['title', 'howto', 'play'] }, 180);
        if (!title.ok) return { ok: false, why: `After a restart the game showed screen "${title.state.screen || 'none'}". The first scene must report screen "title" through qa.expose().`, state: title.state };
        let n = 0;
        let s = title.state;
        while (s.screen !== 'play' && n < startFrames) {
          g.press('start', 2);
          s = g.advance(6, 'none');
          n += 6;
        }
        return { ok: s.screen === 'play', why: s.screen === 'play' ? '' : `Pressing start did not begin the game within ${Math.round(startFrames / 60)} s (screen is "${s.screen}").`, frames: n, state: s, first: title.state.screen };
      },
      { seed, startFrames },
    );
    return r;
  }

  async close() {
    if (this.page) await this.page.close().catch(() => {});
    this.page = null;
  }
}

// ---------- the gates ----------

async function gateBoot(session, ctx) {
  const wait = ctx.mode === 'full' ? 5000 : 1500;
  const t0 = Date.now();
  const page = await session.open({ manual: false, seed: ctx.seed, viewport: VIEWPORTS[0] });
  try {
    await page.waitForFunction(() => window.__gs64 && window.__gs64.ready, null, { timeout: 10000 });
  } catch {
    const errs = await session.errors().catch(() => session.pageErrors);
    const has = await page.evaluate(() => !!window.__gs64).catch(() => false);
    throw new Error(errs.length ? `The game crashed while starting: ${errs.slice(0, 3).join(' | ')}` : has ? 'The kit never reported ready within 10 s: the first scene did not finish create().' : 'window.__gs64 never appeared: main.js must call boot() from kit/boot.js.');
  }
  const readyMs = Date.now() - t0;
  const f0 = await page.evaluate(() => window.__gs64.frame);
  await new Promise((r) => setTimeout(r, wait));
  const info = await session.eval(() => {
    const g = window.__gs64;
    const c = document.getElementById('game');
    return { frame: g.frame, meta: g.meta, warnings: g.warnings.slice(0, 5), state: g.state(), canvas: !!c && c.tagName === 'CANVAS', webgl: !!(c && (c.getContext('webgl2') || c.getContext('webgl'))) };
  });
  const errors = await session.errors();
  if (errors.length) throw new Error(`Errors in the first ${wait / 1000} s: ${errors.slice(0, 4).join(' | ')}`);
  const frames = info.frame - f0;
  if (frames < (wait / 1000) * 20) throw new Error(`The game loop is not running: only ${frames} frames in ${wait / 1000} s.`);
  if (!info.canvas) throw new Error('The page has no <canvas id="game">.');
  ctx.meta = info.meta;
  return `Ready in ${readyMs} ms, ${frames} frames in ${wait / 1000} s, no errors. ${info.meta.engine || ''}, kit ${info.meta.kit || '?'}.`;
}

async function openManual(session, ctx, viewport = VIEWPORTS[0]) {
  await session.open({ manual: true, seed: ctx.seed, viewport });
  await session.waitReady();
  const bot = await session.eval(async () => {
    const loaded = await window.__qa.loadBot();
    return { loaded, info: window.__qa.botInfo(), meta: window.__gs64.meta };
  });
  if (bot.loaded !== true) throw new Error(bot.loaded);
  ctx.bot = bot.info;
  ctx.meta = bot.meta;
}

async function gateFlow(session, ctx) {
  await openManual(session, ctx);
  const budget = ctx.bot.budget || {};
  const start = await session.toPlay(ctx.seed, (budget.start || 5) * FPS);
  if (!start.ok) throw new Error(start.why);
  const score0 = start.state.score;
  await session.eval(() => {
    window.__mark = 1;
  });
  const loseFrames = (budget.lose || 90) * FPS;
  const endKind = ctx.bot.lose ? 'lose' : ctx.bot.win && ctx.bot.play ? 'play' : 'idle'; // a game with no way to lose ends by winning
  const lost = await session.eval(({ kind, loseFrames }) => window.__qa.run(kind, loseFrames, { stop: { screenIn: ['gameover', 'win'] } }), { kind: endKind, loseFrames: endKind === 'play' ? (budget.win || 120) * FPS : loseFrames }, 90000, 'Playing until the round ends');
  if (lost.error) throw new Error(lost.error);
  if (lost.errors && lost.errors.length) throw new Error(`An error while playing: ${lost.errors[0]}`);
  const end = lost.state.screen;
  if (end !== 'gameover' && end !== 'win') {
    throw new Error(`The round did not end: after ${secs(lost.frames)} of ${endKind === 'lose' ? 'the bot trying to lose' : endKind === 'play' ? 'the bot trying to win' : 'standing still'} the screen is still "${end}". A round must reach screen "gameover" or "win" (budget.lose in bot.js is ${budget.lose || 90} s).`);
  }
  const again = await session.eval(
    ({ max }) => {
      const g = window.__gs64;
      let s = g.advance(30, 'none');
      let n = 0;
      while (s.screen !== 'play' && n < max) {
        g.press('start', 2);
        s = g.advance(6, 'none');
        n += 6;
      }
      return { state: s, frames: n, mark: window.__mark === 1 };
    },
    { max: 8 * FPS },
  );
  if (again.state.screen !== 'play') throw new Error(`After the round ended, pressing start did not begin a new round within 8 s (screen is "${again.state.screen}").`);
  if (!again.mark) throw new Error('The page reloaded to restart. A restart must happen inside the game.');
  if (typeof score0 === 'number' && typeof again.state.score === 'number' && again.state.score > score0) throw new Error(`The new round started with score ${again.state.score}, not ${score0}.`);
  const errors = await session.errors();
  if (errors.length) throw new Error(`Errors during title, play, game over and restart: ${errors.slice(0, 3).join(' | ')}`);
  ctx.endScreen = end;
  return `${start.first} to play in ${secs(start.frames)}, ${end === 'win' ? 'won' : 'game over'} after ${secs(lost.frames)}, play again in ${secs(again.frames + 30)}. No reload, no errors.`;
}

function directionsFor(moves) {
  if (moves === 2) return [['right'], ['left']];
  if (moves === 4) return [['right'], ['down'], ['left'], ['up']];
  return [['right'], ['right', 'down'], ['down'], ['left', 'down'], ['left'], ['left', 'up'], ['up'], ['right', 'up']];
}

async function gateControls(session, ctx) {
  const notes = [];
  const problems = [];
  const moves = ctx.meta.moves;
  const budget = ctx.bot.budget || {};
  const startFrames = (budget.start || 5) * FPS;

  // games that move one step per press (grid puzzles): each direction steps the right way, or is refused with a 'blocked' event
  const step = ctx.bot.moveStyle === 'step';
  let stepped = 0;
  for (const dirs of step ? directionsFor(moves === 8 ? 8 : moves === 2 ? 2 : 4) : []) {
    const name = dirs.join('+');
    const begin = await session.toPlay(ctx.seed, startFrames);
    if (!begin.ok) throw new Error(begin.why);
    if (!begin.state.player) throw new Error('qa.expose() in the play scene must report `player` (the piece the player moves), so the controls can be tested.');
    const r = await session.eval(
      ({ dirs, frames }) => {
        const g = window.__gs64;
        g.advance(6, 'none');
        const s0 = g.state().player;
        const since = g.eventCount;
        for (const d of dirs) g.press(d, 3);
        const s1 = g.advance(frames, 'none').player;
        return { s0, s1, blocked: g.events(since).some((e) => e.type === 'blocked') };
      },
      { dirs, frames: ctx.bot.stepFrames || 40 },
    );
    const ex = dirs.reduce((n, d) => n + COMPASS[d][0], 0);
    const ey = dirs.reduce((n, d) => n + COMPASS[d][1], 0);
    const dx = r.s1.x - r.s0.x;
    const dy = r.s1.y - r.s0.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5) {
      if (!r.blocked) problems.push(`Pressing ${name} neither moved the player nor caused a "blocked" event. A refused move must call qa.event('blocked').`);
      continue;
    }
    stepped += 1;
    if ((dx * ex + dy * ey) / (dist * Math.hypot(ex, ey)) < 0.9) problems.push(`Pressing ${name} moved the player the wrong way: (${round(dx)}, ${round(dy)}) px.`);
    const want = FACING[`${ex},${ey}`];
    if (r.s1.facing && r.s1.directions === 4 && r.s1.facing !== want) problems.push(`Pressing ${name} left the player facing ${r.s1.facing}, expected ${want}.`);
  }
  if (step) {
    if (!stepped) problems.push('No direction moved the player from the start position.');
    notes.push(`${stepped} direction${stepped === 1 ? '' : 's'} step the player, the others are refused cleanly`);
  }

  // every direction: the player moves the right way, faces it, walks, then stands still
  const speeds = [];
  for (const dirs of step ? [] : directionsFor(moves)) {
    const name = dirs.join('+');
    const begin = await session.toPlay(ctx.seed, startFrames);
    if (!begin.ok) throw new Error(begin.why);
    if (!begin.state.player) throw new Error('qa.expose() in the play scene must report `player` (the actor or sprite the player steers), so the controls can be tested.');
    // the playbook rule that is easiest to forget: an isometric hero who walks 8 ways needs 8 facings
    if (!speeds.length && begin.state.player.wx != null && moves === 8 && begin.state.player.directions !== 8 && !problems.some((p) => p.startsWith('An isometric hero'))) {
      problems.push(`An isometric hero who moves in 8 directions needs 8 facings, each with idle and walk frames ("directions": 8 in the manifest). This one has ${begin.state.player.directions || 'none'}.`);
    }
    const r = await session.eval(
      ({ dirs }) => {
        const g = window.__gs64;
        g.advance(6, 'none');
        const s0 = g.state();
        for (const d of dirs) g.hold(d);
        const s1 = g.advance(12, 'none');
        const s2 = g.advance(12, 'none');
        g.releaseAll();
        const s3 = g.advance(14, 'none');
        const s4 = g.advance(12, 'none');
        return { s0: s0.player, s1: s1.player, s2: s2.player, s3: s3.player, s4: s4.player, screen: s4.screen, hurt: g.events(0).some((e) => e.type === 'hurt') };
      },
      { dirs },
    );
    if (r.hurt) notes.push(`${name}: the player was hit during the test (a hazard reaches the start position in the first second)`);
    const ex = dirs.reduce((n, d) => n + COMPASS[d][0], 0);
    const ey = dirs.reduce((n, d) => n + COMPASS[d][1], 0);
    const dx = r.s2.x - r.s0.x;
    const dy = r.s2.y - r.s0.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5) {
      problems.push(`Holding ${name} did not move the player (it moved ${round(dist)} px in 0.4 s).`);
      continue;
    }
    const cos = (dx * ex + dy * ey) / (dist * Math.hypot(ex, ey));
    if (cos < 0.9) problems.push(`Holding ${name} moved the player the wrong way: (${round(dx)}, ${round(dy)}) px on screen.`);
    const world = r.s2.wx != null ? Math.hypot(r.s2.wx - r.s1.wx, r.s2.wy - r.s1.wy) : Math.hypot(r.s2.x - r.s1.x, r.s2.y - r.s1.y);
    speeds.push({ name, v: world });
    const want = FACING[`${ex},${ey}`];
    if (r.s2.facing) {
      const n = r.s2.directions || 0;
      const ok = n === 8 ? r.s2.facing === want : n === 4 ? want.includes(r.s2.facing) : n === 2 ? (ex ? r.s2.facing === (ex > 0 ? 'E' : 'W') : true) : true;
      if (!ok) problems.push(`Holding ${name} left the player facing ${r.s2.facing}, expected ${want}.`);
      if (r.s1.facing !== r.s2.facing) problems.push(`The facing changed while ${name} was held (${r.s1.facing} then ${r.s2.facing}).`);
      if (r.s4.facing !== r.s2.facing) problems.push(`After letting go of ${name} the player turned from ${r.s2.facing} to ${r.s4.facing}. It must keep its last facing.`);
    }
    if (r.s2.anim) {
      if (r.s2.state && r.s2.state !== 'walk' && !/walk|run|move/.test(r.s2.anim)) problems.push(`While moving ${name} the player plays "${r.s2.anim}", not a walk animation.`);
      if (r.s2.facing && r.s2.directions > 1 && !r.s2.anim.endsWith(`:${r.s2.facing}`)) problems.push(`While moving ${name} the animation is "${r.s2.anim}" but the facing is ${r.s2.facing}.`);
      if (r.s1.anim === r.s2.anim && r.s1.animFrame === r.s2.animFrame && /walk|run/.test(r.s2.anim)) problems.push(`While moving ${name} the walk animation stays on one frame (sliding).`);
      if (r.s4.state && r.s4.state !== 'idle' && /walk|run/.test(r.s4.anim)) problems.push(`After letting go of ${name} the player still plays "${r.s4.anim}" (walking on the spot).`);
    }
    if (moves !== 2 && Math.hypot(r.s4.x - r.s3.x, r.s4.y - r.s3.y) > 0.6) problems.push(`After letting go of ${name} the player keeps sliding.`);
  }
  if (speeds.length > 1 && moves !== 2) {
    const vs = speeds.map((s) => s.v);
    const lo = Math.min(...vs);
    const hi = Math.max(...vs);
    if (lo > 0 && hi / lo > 1.06) {
      const fast = speeds.find((s) => s.v === hi);
      const slow = speeds.find((s) => s.v === lo);
      problems.push(`Speed differs by direction: ${fast.name} is ${Math.round((hi / lo - 1) * 100)}% faster than ${slow.name}. Use the vector from input.move() and an actor, which keep the speed equal.`);
    }
  }
  if (!step) notes.push(`${speeds.length} of ${directionsFor(moves).length} directions move the player`);

  // every action causes its event
  const declared = ctx.bot.actions || {};
  const actions = Object.keys(ctx.meta.actions || {}).filter((a) => a !== 'start');
  for (const action of actions) {
    const spec = declared[action];
    if (!spec || !spec.event) {
      problems.push(`bot.js does not say what the "${action}" action must cause. Add actions: { ${action}: { event: '...' } } and call qa.event('...') where the action happens.`);
      continue;
    }
    const begin = await session.toPlay(ctx.seed, startFrames);
    if (!begin.ok) throw new Error(begin.why);
    const r = await session.eval(
      ({ action, spec }) => {
        const g = window.__gs64;
        g.advance(6, 'none');
        const since = g.eventCount;
        if (spec.needsMove) g.hold(spec.needsMove === true ? 'right' : spec.needsMove);
        g.advance(spec.after || 4, 'none');
        g.press(action, spec.frames || 3);
        const out = window.__qa.until({ event: spec.event, since }, spec.within || 60);
        g.releaseAll();
        return out.ok;
      },
      { action, spec },
    );
    if (!r) problems.push(`Pressing "${action}" in play did not cause the event "${spec.event}" within a second.`);
  }
  if (actions.length) notes.push(`${actions.length} action${actions.length > 1 ? 's' : ''} tested`);

  // the real keyboard, P and Escape
  const begin = await session.toPlay(ctx.seed, startFrames);
  if (!begin.ok) throw new Error(begin.why);
  const key = (ctx.meta.moveKeys && ctx.meta.moveKeys.right && ctx.meta.moveKeys.right[0]) || 'ArrowRight';
  const x0 = (await session.eval(() => window.__gs64.advance(6, 'none'))).player.x;
  await session.page.keyboard.down(key);
  const x1 = (await session.eval(() => window.__gs64.advance(18, 'none'))).player.x;
  await session.page.keyboard.up(key);
  if (!(x1 > x0 + 1) && !step) problems.push(`The real ${key} key did not move the player to the right. Read movement from input.move().`);
  // a real, quick tap (down and up inside one frame) must not be missed: this is how people press start
  const waiting = await session.eval((seed) => {
    window.__gs64.restart(seed);
    window.__qa.until({ screenIn: ['title', 'howto', 'play'] }, 180);
    return window.__gs64.advance(40, 'none').screen;
  }, ctx.seed);
  if (waiting !== 'play') {
    const startKey = ((ctx.meta.actions && ctx.meta.actions.start && ctx.meta.actions.start.keys) || ['Enter'])[0];
    await session.page.keyboard.press(startKey);
    const tapped = await session.eval(() => window.__gs64.advance(20, 'none'));
    if (tapped.screen === waiting) problems.push(`A quick tap of the real ${startKey} key on the ${waiting} screen did nothing. Read start with input.pressed('start'): the kit counts a key that goes down and up inside one frame.`);
  }
  const resumed = await session.toPlay(ctx.seed, startFrames);
  if (!resumed.ok) throw new Error(resumed.why);
  const pause = await session.eval(() => {
    const g = window.__gs64;
    g.advance(4, 'none');
    g.press('pause');
    const paused = g.paused;
    const screen = g.state().screen;
    const f0 = g.frame;
    g.advance(10, 'none');
    const frozen = g.frame === f0;
    g.press('pause');
    const resumed = !g.paused;
    g.advance(10, 'none');
    return { paused, screen, frozen, resumed, moved: g.frame === f0 + 10 };
  });
  if (!pause.paused || !pause.frozen || pause.screen !== 'paused') problems.push('P did not pause the game.');
  else if (!pause.resumed || !pause.moved) problems.push('P did not resume the game after a pause.');
  const before = await session.eval(() => window.__gs64.state());
  await session.page.keyboard.press('Escape');
  const after = await session.eval(() => window.__gs64.advance(12, 'none'));
  if (after.screen !== before.screen || after.paused) problems.push('Escape changed the game. Escape belongs to the console and must do nothing.');
  notes.push('P pauses and resumes, Escape is left alone');

  const errors = await session.errors();
  if (errors.length) problems.push(`Errors during the control test: ${errors.slice(0, 2).join(' | ')}`);
  if (problems.length) throw new Error(problems.slice(0, 8).join('\n'));
  return `${notes.join('. ')}.`;
}

async function gatePlay(session, ctx) {
  if (!ctx.bot.play) return { status: 'warn', detail: 'bot.js has no play() function, so nothing proved that the game can be played well.' };
  const budget = ctx.bot.budget || {};
  const begin = await session.toPlay(ctx.seed, (budget.start || 5) * FPS);
  if (!begin.ok) throw new Error(begin.why);
  const win = ctx.bot.win;
  const base = typeof begin.state.score === 'number' ? begin.state.score : null;
  const scoreFrames = (budget.score || 30) * FPS;
  const first = await session.eval(({ scoreFrames, base, win }) => window.__qa.run('play', scoreFrames, { stop: win ? { screen: 'win' } : { scoreAbove: base == null ? 0 : base }, offPlay: 'stop' }), { scoreFrames, base, win }, 60000, 'The play bot');
  if (first.error) throw new Error(first.error);
  if (first.errors && first.errors.length) throw new Error(`An error while the bot played: ${first.errors[0]}`);
  if (win) {
    const total = await session.eval(({ frames }) => window.__qa.run('play', frames, { stop: { screen: 'win' }, offPlay: 'stop' }), { frames: Math.max(0, (budget.win || 120) * FPS - first.frames) }, 90000, 'The play bot');
    if (total.state.screen !== 'win') throw new Error(`The bot could not win within ${budget.win || 120} s (the screen is "${total.state.screen}"). bot.js says the game can be won.`);
    return `The bot won the game in ${secs(first.frames + total.frames)}.`;
  }
  if (base == null) return { status: 'warn', detail: 'The play scene reports no score, so the bot could only check that play() runs.' };
  if (!(first.state.score > base)) throw new Error(`The bot could not score within ${budget.score || 30} s (it ended on screen "${first.state.screen}" with score ${first.state.score}). Either the game is too hard at the start or bot.js play() does not fit the game.`);
  const more = await session.eval(({ frames }) => window.__qa.run('play', frames, { offPlay: 'stop' }), { frames: 20 * FPS }, 60000, 'The play bot');
  return `The bot scored after ${secs(first.frames)} and had ${more.state.score != null ? more.state.score : first.state.score} points ${secs(first.frames + more.frames)} in${more.state.screen !== 'play' ? ` (round over: ${more.state.screen})` : ''}.`;
}

async function gateSoak(session, ctx) {
  const seconds = ctx.mode === 'full' ? 120 : 20;
  const begin = await session.toPlay(ctx.seed + 1, ((ctx.bot.budget || {}).start || 5) * FPS);
  if (!begin.ok) throw new Error(begin.why);
  const r = await session.eval(({ frames, seed }) => window.__qa.run('random', frames, { offPlay: 'start', sample: 600, seed, every: 5 }), { frames: seconds * FPS, seed: ctx.seed + 11 }, 120000, 'The soak test');
  if (r.error) throw new Error(r.error);
  if (r.errors && r.errors.length) throw new Error(`After ${secs(r.frames)} of random input: ${r.errors.slice(0, 3).join(' | ')}`);
  if (r.bad && r.bad.length) throw new Error(`After ${secs(r.frames)} of random input an object has a broken position: ${r.bad[0]}`);
  if (r.order) throw new Error(`Wrong drawing order: ${r.order} Set each sprite's depth from its feet (iso.depth(wx, wy), or its y in a top-down game).`);
  const total = (s) => s.objects + s.tweens + s.timers;
  const samples = r.samples || [];
  let growth = '';
  if (samples.length >= 6) {
    const early = samples.slice(1, 4).map(total).sort((a, b) => a - b)[1];
    const late = Math.max(...samples.slice(-2).map(total));
    if (late > early * 2 && late - early > 200) throw new Error(`Objects pile up: about ${early} at the start, ${late} after ${seconds} s of play. Something is created every frame and never destroyed (or tweens and timers are never removed).`);
    growth = ` Objects: ${early} early, ${late} late.`;
  }
  const ms = r.stepMs.slice().sort((a, b) => a - b);
  const avg = ms.reduce((n, v) => n + v, 0) / Math.max(1, ms.length);
  const p95 = ms[Math.floor(ms.length * 0.95)] || 0;
  const detail = `${seconds} s of random input in ${r.rounds} round${r.rounds === 1 ? '' : 's'}: no errors, no broken positions.${growth} A step costs ${round(avg)} ms on average (95th percentile ${round(p95)} ms, without drawing).`;
  if (avg > 6) throw new Error(`${detail} That is over the budget of 6 ms: the update loop does too much work.`);
  if (avg > 3) return { status: 'warn', detail: `${detail} Over 3 ms is heavy for a small game.` };
  return detail;
}

async function gateReplay(session, ctx) {
  if (!ctx.bot.play) return { status: 'skip', detail: 'No play() in bot.js.' };
  const frames = 10 * FPS;
  const run = async (replay) => {
    await session.eval((seed) => window.__gs64.restart(seed), ctx.seed + 3);
    return session.eval(
      ({ frames, replay }) => {
        const g = window.__gs64;
        if (replay) {
          g.replay(replay);
          const s = g.advance(frames, 'none');
          return { state: s };
        }
        let s = g.state();
        let n = 0;
        while (s.screen !== 'play' && n < 300) {
          g.press('start', 2);
          s = g.advance(6, 'none');
          n += 6;
        }
        const out = window.__qa.run('play', frames - n, { offPlay: 'start' });
        return { state: out.state, recording: g.recording(), frame: g.frame };
      },
      { frames, replay },
      60000,
      'The replay test',
    );
  };
  const a = await run(null);
  const b = await session.eval(
    async ({ seed, recording, frame }) => {
      const g = window.__gs64;
      g.restart(seed);
      g.replay(recording);
      return { state: g.advance(frame, 'none') };
    },
    { seed: ctx.seed + 3, recording: a.recording, frame: a.frame },
    60000,
    'The replay test',
  );
  const pick = (s) => JSON.stringify({ screen: s.screen, score: s.score, lives: s.lives, player: s.player && { x: s.player.x, y: s.player.y, facing: s.player.facing } });
  if (pick(a.state) === pick(b.state)) return `The same seed and ${a.recording.length} recorded inputs gave the same game twice (${secs(a.frame)}).`;
  const detail = `A replay of the same seed and input ended differently: ${pick(a.state)} against ${pick(b.state)}. Something uses Math.random-free randomness, real time or state kept outside the scenes. Use rng from kit/qa.js and reset module-level state with qa.onRestart().`;
  if (ctx.strict) throw new Error(detail);
  return { status: 'warn', detail };
}

async function gateScreens(session, ctx, helper) {
  const shots = [];
  const problems = [];
  const notes = [];
  const viewports = [...VIEWPORTS.map((v) => ({ ...v, touch: false })), ...(ctx.touch ? [{ ...TOUCH_VIEWPORT, touch: true }] : [])];
  for (const vp of viewports) {
    const s = vp.touch ? ctx.touchSession : session;
    if (!s) continue;
    await openManual(s, ctx, { width: vp.width, height: vp.height });
    const label = `${vp.width}x${vp.height}`;
    const take = async (moment) => {
      const file = `${moment}-${label}.png`;
      const abs = ctx.out ? path.join(ctx.out, file) : null;
      const previous = abs && fs.existsSync(abs) ? fs.readFileSync(abs) : null;
      await s.eval(() => window.__gs64.advance(1, 'all'));
      const png = await s.page.screenshot({ type: 'png' });
      if (abs) fs.writeFileSync(abs, png);
      const info = await helper.evaluate(({ a, b }) => window.__analyse(a, b), { a: `data:image/png;base64,${png.toString('base64')}`, b: previous ? `data:image/png;base64,${previous.toString('base64')}` : null }).catch(() => null);
      shots.push({ file, moment, viewport: label, colours: info ? info.colours : null, diff: info ? info.diff : null });
      if (info && info.colours < 4) problems.push(`The ${moment} screen at ${label} is blank or a single colour.`);
    };
    await s.eval((seed) => {
      window.__gs64.restart(seed);
      window.__qa.until({ screenIn: ['title', 'howto', 'play'] }, 180);
      window.__gs64.advance(20, 'none');
    }, ctx.seed);
    const lay = await s.eval(() => window.__qa.layout());
    if (!lay) problems.push(`No canvas at ${label}.`);
    else {
      const ratio = ctx.meta.width / ctx.meta.height;
      if (lay.x < -0.5 || lay.y < -0.5 || lay.x + lay.w > lay.vw + 0.5 || lay.y + lay.h > lay.vh + 0.5) problems.push(`At ${label} the game is cut off: the canvas is ${Math.round(lay.w)}x${Math.round(lay.h)} at (${Math.round(lay.x)}, ${Math.round(lay.y)}).`);
      if (Math.abs(lay.w / lay.h - ratio) > 0.01 * ratio) problems.push(`At ${label} the picture is stretched: ${Math.round(lay.w)}x${Math.round(lay.h)} for a ${ctx.meta.width}x${ctx.meta.height} game.`);
      if (Math.abs(lay.x - (lay.vw - lay.w - lay.x)) > 2 || Math.abs(lay.y - (lay.vh - lay.h - lay.y)) > 2) problems.push(`At ${label} the game is not centred.`);
      if (lay.scrollW > lay.vw + 1 || lay.scrollH > lay.vh + 1) problems.push(`At ${label} the page scrolls.`);
      const zoom = lay.w / ctx.meta.width;
      if (ctx.meta.art === 'pixel' && zoom >= 1 && Math.abs(zoom - Math.round(zoom)) > 0.01) problems.push(`At ${label} the pixel art is zoomed ${round(zoom)} times: pixels are not square.`);
      if (lay.w < Math.min(lay.vw, lay.vh * ratio) * 0.45) problems.push(`At ${label} the game only fills ${Math.round((lay.w / lay.vw) * 100)}% of the width.`);
      if (vp.touch && ctx.meta.touch && !lay.touchUi) problems.push('On a touch screen no touch controls appear.');
      notes.push(`${label}: zoom ${round(zoom)}`);
    }
    await take('title');
    const begin = await s.toPlay(ctx.seed, ((ctx.bot.budget || {}).start || 5) * FPS);
    if (begin.ok) {
      await s.eval((kind) => window.__qa.run(kind, 300, { offPlay: 'stop' }), ctx.bot.play ? 'play' : 'idle', 30000);
      await take('play');
      if (vp === viewports[0]) {
        await s.eval(({ kind, frames }) => window.__qa.run(kind, frames, { stop: { screenIn: ['gameover', 'win'] } }), { kind: ctx.bot.lose ? 'lose' : 'idle', frames: ((ctx.bot.budget || {}).lose || 90) * FPS }, 60000);
        await s.eval(() => window.__gs64.advance(40, 'none'));
        await take('gameover');
      }
    }
  }
  ctx.shots = shots;
  if (problems.length) throw new Error(problems.join('\n'));
  const changed = shots.filter((x) => x.diff != null);
  const diffNote = changed.length ? ` Against the previous run: ${changed.map((x) => `${x.moment} ${x.viewport} ${round(x.diff * 100, 1)}%`).join(', ')} of the picture changed.` : '';
  return `${shots.length} screenshots, the layout holds (${notes.join('; ')}).${diffNote}`;
}

// ---------- the runner ----------

const GATES = [
  { id: 'boot', title: 'Boot', blocking: true, modes: ['quick', 'full'], fn: gateBoot },
  { id: 'flow', title: 'Start, play, game over, restart', blocking: true, modes: ['quick', 'full'], fn: gateFlow },
  { id: 'controls', title: 'Controls', blocking: true, modes: ['quick', 'full'], fn: gateControls },
  { id: 'play', title: 'The bot can play it', blocking: true, modes: ['quick', 'full'], fn: gatePlay },
  { id: 'soak', title: 'Random input at a fast clock', blocking: true, modes: ['quick', 'full'], fn: gateSoak },
  { id: 'replay', title: 'Replay from seed and input', blocking: false, modes: ['full'], fn: gateReplay },
  { id: 'screens', title: 'Screens and layout', blocking: true, modes: ['full'], fn: gateScreens },
];

export function summarise(report) {
  const lines = report.gates.map((g) => `${g.status.toUpperCase().padEnd(4)} ${g.title}: ${g.detail}`);
  return lines.join('\n');
}

export async function createRunner() {
  const { browser, name } = await launch();
  const helperContext = await browser.newContext();
  const helper = await helperContext.newPage();
  await helper.goto('about:blank');
  await helper.evaluate(`window.__analyse = ${analysePictures.toString()}`);

  return {
    browser: name,

    async run({ dir, out, mode = 'full', seed = 7, touch = false, strict = false, log = () => {}, only } = {}) {
      const server = await serveDir(dir);
      const context = await browser.newContext({ viewport: VIEWPORTS[0], deviceScaleFactor: 1 });
      const touchContext = touch && mode === 'full' ? await browser.newContext({ viewport: TOUCH_VIEWPORT, deviceScaleFactor: 2, hasTouch: true, isMobile: true }) : null;
      const session = new Session(context, server.url, log);
      const ctx = { mode, seed, touch: !!touchContext, strict, out, meta: {}, bot: null, shots: [], touchSession: touchContext ? new Session(touchContext, server.url, log) : null };
      if (out) fs.mkdirSync(out, { recursive: true });
      const report = { ok: true, mode, seed, browser: name, startedAt: new Date().toISOString(), gates: [], shots: [], meta: {} };
      let dead = false;
      try {
        for (const gate of GATES) {
          if (!gate.modes.includes(mode) || (only && !only.includes(gate.id))) continue;
          const row = { id: gate.id, title: gate.title, blocking: gate.blocking, status: 'pass', detail: '', ms: 0 };
          const t0 = Date.now();
          if (dead) {
            row.status = 'skip';
            row.detail = 'Not run: an earlier gate failed.';
          } else {
            try {
              const res = await gate.fn(session, ctx, helper);
              if (typeof res === 'string') row.detail = res;
              else {
                row.status = res.status;
                row.detail = res.detail;
              }
            } catch (err) {
              row.status = 'fail';
              row.detail = String((err && err.message) || err);
              // a game that does not boot or cannot be played through cannot be tested further
              if (gate.id === 'boot' || gate.id === 'flow') dead = true;
            }
          }
          row.ms = Date.now() - t0;
          report.gates.push(row);
          log(`${row.status.toUpperCase()} ${row.title}: ${row.detail.split('\n')[0]}`);
        }
      } finally {
        await session.close();
        if (ctx.touchSession) await ctx.touchSession.close();
        await context.close().catch(() => {});
        if (touchContext) await touchContext.close().catch(() => {});
        await server.close();
      }
      report.meta = ctx.meta;
      report.shots = ctx.shots;
      report.ok = !report.gates.some((g) => g.blocking && g.status === 'fail');
      report.failed = report.gates.filter((g) => g.status === 'fail').map((g) => g.id);
      report.warnings = report.gates.filter((g) => g.status === 'warn').map((g) => g.id);
      report.summary = summarise(report);
      if (out) fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
      return report;
    },

    /** One picture of the running game: 'title', 'play' (after `seconds` of the bot playing) or 'gameover'. */
    async screenshot({ dir, moment = 'play', seconds = 5, seed = 7, viewport = VIEWPORTS[0] } = {}) {
      const server = await serveDir(dir);
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
      const session = new Session(context, server.url, () => {});
      const ctx = { seed, meta: {}, bot: null };
      try {
        await openManual(session, ctx, viewport);
        let state = await session.eval((s) => {
          window.__gs64.restart(s);
          return window.__qa.until({ screenIn: ['title', 'howto', 'play'] }, 180).state;
        }, seed);
        if (moment !== 'title') {
          const begin = await session.toPlay(seed, ((ctx.bot.budget || {}).start || 5) * FPS);
          if (!begin.ok) throw new Error(begin.why);
          const frames = Math.max(6, Math.round(seconds * FPS));
          if (moment === 'gameover') {
            await session.eval(({ kind, max }) => window.__qa.run(kind, max, { stop: { screenIn: ['gameover', 'win'] } }), { kind: ctx.bot.lose ? 'lose' : 'idle', max: ((ctx.bot.budget || {}).lose || 90) * FPS }, 60000);
            await session.eval(() => window.__gs64.advance(40, 'none'));
          } else await session.eval(({ kind, frames }) => window.__qa.run(kind, frames, { offPlay: 'stop' }), { kind: ctx.bot.play ? 'play' : 'idle', frames }, 60000);
        } else await session.eval(() => window.__gs64.advance(20, 'none'));
        state = await session.eval(() => window.__gs64.advance(1, 'all'));
        const png = await session.page.screenshot({ type: 'png' });
        return { png, state, errors: await session.errors() };
      } finally {
        await session.close();
        await context.close().catch(() => {});
        await server.close();
      }
    },

    async close() {
      await helperContext.close().catch(() => {});
      await browser.close().catch(() => {});
    },
  };
}

/** One-off: start a browser, run the gates on a folder, close the browser. */
export async function runQa(opts) {
  const runner = await createRunner();
  try {
    return await runner.run(opts);
  } finally {
    await runner.close();
  }
}
