// Stills and top views of the drive to Bislett, taken in a headless Edge or Chrome without waiting for frames: the
// drive is stepped by hand (vgp.drive.debug) and drawn on demand. For looking at the town, not a test.
//
//   node vikersund-gp/drive/stills.mjs [--out <folder>] [--what route,opening,arrival,ring,yard,top] [--every 25]
//                                      [--sizes 1280x720,2560x1080] [--models 0] [--from 0] [--to 1e9]
//                                      [--buildings old|new] [--vehicles old|new] [--public <folder>] [--seeded] [--frames]
//
// buildings: which town (DRIVE.md 10.6), old (the Oslo fronts, the default) or new. vehicles: which traffic (10.7),
// old (the drive's own models, the default) or new (the second kit). public: the folder served in place
// of public/ (to take the same stills of another version, for comparing).
// route: the chase camera every `every` metres of the scripted driver's run (seed 1, normal), the traffic running.
// ring, yard: the same along a shortcut. opening: the three shots. arrival: the arrival at Bislett.
// top: a plan of each of the nine sections: the streets, rails, what stands beside them, the traffic's paths.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveDir } from '../../server/forge/runner/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const OUT = path.resolve(arg('out', path.join(os.tmpdir(), 'vgp-drive-stills')));
const WHAT = arg('what', 'top,opening,route,arrival').split(',');
const EVERY = Number(arg('every', 25));
const SIZES = arg('sizes', '1280x720,2560x1080').split(',').map((s) => s.split('x').map(Number));
const MODELS = arg('models', '1') !== '0';
const FROM = Number(arg('from', 0)), TO = Number(arg('to', 1e9));
const BUILDINGS = arg('buildings', 'old');
const VEHICLES = arg('vehicles', 'old');
const SEEDED = process.argv.includes('--seeded');
const FRAMES = process.argv.includes('--frames');
const PUBLIC = path.resolve(arg('public', path.join(root, 'public')));
fs.mkdirSync(OUT, { recursive: true });

const { chromium } = await import('playwright-core');
async function launch() {
  const args = ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'];
  for (const how of [process.env.FORGE_BROWSER ? { executablePath: process.env.FORGE_BROWSER } : null, { channel: 'msedge' }, { channel: 'chrome' }].filter(Boolean)) {
    try {
      return await chromium.launch({ ...how, headless: true, args });
    } catch {}
  }
  throw new Error('no Edge or Chrome to take the stills with');
}

const server = await serveDir(PUBLIC);
const browser = await launch();
const errors = [];

/** a page with the drive running from `o` (vgp.drive.run's options), stepped by hand */
async function open(size, o) {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  // --seeded: Math.random from a seed, so that two versions' stills can be compared pixel for pixel (the film's grain,
  // the snowfall and the traffic's chance are drawn from it)
  if (SEEDED)
    await page.addInitScript(() => {
      let a = 1952;
      Math.random = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const q = [MODELS ? '' : 'models=0', BUILDINGS === 'new' ? 'buildings=new' : '', VEHICLES === 'new' ? 'vehicles=new' : ''].filter(Boolean).join('&');
  await page.goto(`${server.url}/games/vikersund-gp/index.html${q ? `?${q}` : ''}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__vgp?.drive?.run && window.__vgp?.driveWorld?.build && window.__vgp?.game, null, { timeout: 60000 });
  await page.evaluate((o) => {
    window.__vgp.drive.run(o).catch((e) => console.error('drive failed', e));
  }, o);
  await page.waitForFunction(() => window.__vgp.drive.current?.street, null, { timeout: 120000 });
  await page.evaluate(() => window.__vgp.drive.debug.byHand(true));
  return page;
}
const frames = (page, n = 2) => page.evaluate((n) => new Promise((res) => {
  let k = 0;
  const f = () => (++k >= n ? res() : requestAnimationFrame(f));
  requestAnimationFrame(f);
}), n);
async function shot(page, name) {
  await frames(page, 3);
  await page.screenshot({ path: path.join(OUT, name) });
}

/** step the drive until fn(R) is true (or `max` seconds), dt 1/30 */
const stepUntil = (page, fn, max = 300) => page.evaluate(({ src, max }) => {
  const D = window.__vgp.drive.debug;
  const until = new Function('R', `return (${src})(R)`);
  for (let t = 0; t < max; t += 1 / 30) {
    if (until(D.R)) return true;
    D.step(1 / 30);
  }
  return false;
}, { src: fn.toString(), max });

async function route(size, o, tag) {
  const page = await open(size, { auto: true, seed: 1, difficulty: 'normal', opening: false, ...o });
  const len = await page.evaluate(() => window.__vgp.drive.current.town.finish);
  await page.evaluate(() => window.__vgp.drive.debug.step(1 / 30));
  for (let s = Math.max(0, FROM); s <= Math.min(len, TO); s += EVERY) {
    await page.evaluate((s) => (window.__mark = s), s);
    await stepUntil(page, (R) => R.run.best >= window.__mark || R.phase !== 'drive');
    const st = await page.evaluate(() => ({ s: window.__vgp.drive.current.run.best, phase: window.__vgp.drive.current.phase }));
    if (st.phase !== 'drive' && st.phase !== 'bay') break;
    await shot(page, `${tag}-${size[0]}-${String(Math.round(s)).padStart(4, '0')}.png`);
  }
  await page.close();
}

async function opening(size) {
  const page = await open(size, { seed: 1, difficulty: 'normal' });
  // --frames: every frame of shots (a) and (b), stepped 1/30 s as the game runs them, to catch what pops in or out
  if (FRAMES) {
    for (let f = 0; ; f++) {
      const st = await page.evaluate(() => {
        const R = window.__vgp.drive.current;
        return { phase: R.phase, t: R.op?.t ?? 0, b: R.op?.b ?? 0 };
      });
      if (st.phase !== 'opening' || st.t > 5.5 + st.b) break;
      await frames(page, 2);
      await page.screenshot({ path: path.join(OUT, `opframe-${size[0]}-${String(f).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 85 });
      await page.evaluate(() => window.__vgp.drive.debug.step(1 / 30));
    }
    await page.close();
    return;
  }
  for (const [k, tt] of [['a0', 0.2], ['a1', 3], ['a2', 5.3], ['b0', 6.2], ['b1', 9], ['b2', 12.5], ['b3', 14.5]]) {
    await page.evaluate((tt) => {
      const R = window.__vgp.drive.current;
      if (R.phase === 'opening') {
        R.op.t = tt;
        window.__vgp.drive.debug.step(0);
      }
    }, tt);
    await shot(page, `opening-${size[0]}-${k}.png`);
  }
  // past the opening: the start, then the first turn
  await page.evaluate(() => {
    const R = window.__vgp.drive.current;
    if (R.phase === 'opening') {
      R.op.t = 99;
      window.__vgp.drive.debug.step(1 / 30);
    }
    window.__vgp.drive.debug.step(1 / 30);
  });
  await shot(page, `opening-${size[0]}-start.png`);
  await page.close();
}

async function arrival(size) {
  const page = await open(size, { auto: true, seed: 1, difficulty: 'normal', opening: false });
  await stepUntil(page, (R) => R.phase === 'arrive' || R.phase === 'held', 200);
  // the door opening, her stepping out, the salute, the walk, the door under the rings
  for (const [k, at] of [0.8, 2.2, 3.2, 4.5, 6, 8].entries()) {
    await page.evaluate((at) => (window.__at = at), at);
    await stepUntil(page, (R) => (R.arriveT || 0) >= window.__at || (R.phase !== 'arrive' && R.phase !== 'held'), 20);
    await shot(page, `arrival-${size[0]}-${k}.png`);
  }
  await page.close();
}

/** the plan of each section, drawn in the page */
async function top() {
  const page = await open([1400, 1400], { auto: true, seed: 1, difficulty: 'normal', opening: false });
  const n = await page.evaluate(() => window.__vgp.drive.current.town.sections.length);
  for (let k = 1; k <= n; k++) {
    const url = await page.evaluate(drawTop, k);
    fs.writeFileSync(path.join(OUT, `top-${k}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.close();
}

// in the page: the traffic's paths (a run of the scripted driver, seed 1) and a plan of section k
function drawTop(k) {
  const R = window.__vgp.drive.current, T = R.town, plan = R.street.plan;
  const Town = window.DriveTown;
  if (!window.__paths) {
    const run = new Town.Run(T, { difficulty: 'normal', driver: {}, seed: 1, vehicles: R.street.vehicles });
    const paths = new Map();
    // the whole life of every thing, every other step from its first place to where it is taken away
    for (let i = 0; i < 200 * 120 && run.state !== 'done'; i++) { // 120 steps a second (drive-physics.js DT), to the stadium's bay and on
      run.step({});
      if (i % 2) continue;
      for (const it of run.traffic?.items || []) {
        if (it.state === 'gone' || it.x == null) continue;
        let p = paths.get(it.id);
        if (!p) paths.set(it.id, (p = { kind: it.kind, mode: it.mode, person: it.person, still: it.mode === 'still', len: it.len, wid: it.wid, pts: [] }));
        p.pts.push([it.x, it.z, it.psi]);
      }
    }
    window.__paths = [...paths.values()];
  }
  const s0 = T.secStart[k - 1], s1 = k < T.sections.length ? T.secStart[k] : T.finish + 35;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let s = s0; s <= s1; s += 2) {
    const p = T.pointAt(s);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  const M = 70;
  x0 -= M; x1 += M; z0 -= M; z1 += M;
  const S = 1400, sc = S / Math.max(x1 - x0, z1 - z0);
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const X = (x) => (x - x0) * sc, Z = (z) => (z - z0) * sc;
  g.fillStyle = '#f4f4f2';
  g.fillRect(0, 0, S, S);
  // the streets: each corridor's road, a translucent grey (an overlap shows darker)
  for (const C of T.corridors) {
    for (let i = 0; i + 1 < C.n; i++) {
      const pt = (j, d) => [C.x[j] - Math.sin(C.psi[j]) * d, C.z[j] + Math.cos(C.psi[j]) * d];
      const a = pt(i, -C.w[i] / 2 - 0.6), b = pt(i, C.w[i] / 2 + 0.6), c = pt(i + 1, C.w[i + 1] / 2 + 0.6), d = pt(i + 1, -C.w[i + 1] / 2 - 0.6);
      if ([a, b, c, d].every(([x, z]) => x < x0 || x > x1 || z < z0 || z > z1)) continue;
      g.fillStyle = C.id === 'main' ? 'rgba(120,130,150,0.35)' : 'rgba(150,110,60,0.35)';
      g.beginPath();
      [a, b, c, d].forEach(([x, z], q) => (q ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      g.fill();
    }
  }
  for (const C of plan.ground || []) {
    g.fillStyle = 'rgba(60,140,200,0.25)';
    g.beginPath();
    C.poly.forEach(([x, z], q) => (q ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.fill();
  }
  // what stands: by tag
  const colour = (it) => {
    if (/^snowBank/.test(it.name)) return 'rgba(110,170,230,0.6)';
    if (it.tag === 'landmark' || it.tag === 'stadium') return 'rgba(140,60,170,0.55)';
    if (/^front|^villa/.test(it.name) || it.tag === 'front') return 'rgba(170,90,40,0.6)';
    if (/^tree/.test(it.name)) return 'rgba(40,130,60,0.45)';
    return 'rgba(30,30,30,0.6)';
  };
  for (const it of plan.items) {
    if (it.tag === 'roof') continue;
    if (it.poly.every(([x, z]) => x < x0 || x > x1 || z < z0 || z > z1)) continue;
    g.fillStyle = colour(it);
    g.beginPath();
    it.poly.forEach(([x, z], q) => (q ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.closePath();
    g.fill();
  }
  // rails
  g.strokeStyle = '#222';
  g.lineWidth = 1;
  for (const rl of T.rails.along) for (const tc of rl.tracks) {
    g.beginPath();
    for (let s = rl.s0; s <= rl.s1; s += 2) {
      const p = T.pointAt(s, tc);
      s === rl.s0 ? g.moveTo(X(p.x), Z(p.z)) : g.lineTo(X(p.x), Z(p.z));
    }
    g.stroke();
  }
  for (const rl of plan.rails || []) {
    g.beginPath();
    rl.forEach(([x, z], q) => (q ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.stroke();
  }
  // the traffic's paths and the still ones
  const KC = { tram: '#1f5fbf', saloon: '#c02020', small: '#e04040', taxi: '#a0a000', van: '#a05000', lorry: '#703000', bus: '#b03070', sledge: '#008080', person: '#ff8800', kicksled: '#00a0a0', parked: '#000' };
  for (const p of window.__paths) {
    g.strokeStyle = KC[p.kind] || '#555';
    if (p.still || p.pts.length < 2) {
      const [x, z, psi] = p.pts[0];
      const c = Math.cos(psi), s = Math.sin(psi), hl = p.len / 2, hw = p.wid / 2;
      g.fillStyle = p.kind === 'parked' ? 'rgba(220,0,0,0.8)' : 'rgba(0,0,200,0.6)';
      g.beginPath();
      [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].forEach(([a, b], q) => {
        const px = x + a * c - b * s, pz = z + a * s + b * c;
        q ? g.lineTo(X(px), Z(pz)) : g.moveTo(X(px), Z(pz));
      });
      g.fill();
      continue;
    }
    g.lineWidth = p.person ? 1.5 : Math.max(2, p.wid * sc);
    g.globalAlpha = 0.5;
    g.beginPath();
    p.pts.forEach(([x, z], q) => (q ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.stroke();
    g.globalAlpha = 1;
  }
  // s every 25 m
  g.fillStyle = '#000';
  g.font = '13px sans-serif';
  for (let s = Math.ceil(s0 / 25) * 25; s <= s1; s += 25) {
    const p = T.pointAt(s);
    g.fillRect(X(p.x) - 2, Z(p.z) - 2, 4, 4);
    g.fillText(String(s), X(p.x) + 4, Z(p.z) - 4);
  }
  g.font = 'bold 20px sans-serif';
  g.fillText(`section ${k}: s ${Math.round(s0)} to ${Math.round(s1)}   scale ${(100 * sc).toFixed(0)} px / 100 m`, 12, 26);
  return cv.toDataURL('image/png');
}

try {
  if (WHAT.includes('top')) await top();
  for (const size of SIZES) {
    if (WHAT.includes('opening')) await opening(size);
    if (WHAT.includes('route')) await route(size, {}, 'route');
    if (WHAT.includes('ring')) await route(size, { shortcut: 'ring' }, 'ring');
    if (WHAT.includes('yard')) await route(size, { shortcut: 'yard' }, 'yard');
    if (WHAT.includes('arrival')) await arrival(size);
  }
} finally {
  await browser.close();
  await server.close();
}
const uniq = [...new Set(errors)].filter((e) => !/favicon/.test(e));
console.log(`stills in ${OUT}${uniq.length ? `\nerrors in the page:\n  ${uniq.slice(0, 12).join('\n  ')}` : ''}`);
