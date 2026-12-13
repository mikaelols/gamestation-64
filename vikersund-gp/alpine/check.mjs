// The numeric check of the alpine physics (vikersund-gp/SLALOM.md, section 4.8). Node only, no browser:
//
//   node vikersund-gp/alpine/check.mjs          all of it (about a minute)
//   node vikersund-gp/alpine/check.mjs simple   only the six simple cases
//   node vikersund-gp/alpine/check.mjs dh       only the downhill (DOWNHILL.md, section 4.4)
//
// Prints a table and exits with an error if anything is outside its window. The windows are the plan's; do not widen
// them to pass: change the physics, the courses or the driver.
import { loadAlpine } from './load.mjs';
import { person } from './assist.mjs';

const { Phys, Course } = loadAlpine();
const { G, RAD } = Phys;
const only = process.argv[2];
let failed = 0;
const rows = [];

function report(name, ok, detail) {
  if (!ok) failed++;
  rows.push(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(46)} ${detail}`);
  console.log(rows[rows.length - 1]);
}

// A plane at a constant angle.
function plane(deg) {
  const t = Math.tan(deg * RAD);
  return { h: (x) => -x * t, slope: (x, z, o) => ((o[0] = -t), (o[1] = 0), o) };
}

if (only !== 'dh') {
  console.log('Simple cases\n');

  // 1. Straight run: the speed settles at the terminal speed of the formula.
  for (const [stance, cda, inp, name] of [['tuck', Phys.BODY.cdaTuck, { tuck: true }, 'about 160 km/h'], ['standing', Phys.BODY.cdaUp, { upright: true }, 'about 95 km/h']]) {
    const snow = Phys.SNOW.packed, a = 20 * RAD;
    const vt = Math.sqrt((2 * Phys.BODY.m * G * (Math.sin(a) - snow.muK * Math.cos(a))) / (Phys.BODY.rho * cda));
    const s = Phys.create({ ground: plane(20), ski: 'gs1994', snow: 'packed', speed: 20, balance: false });
    s.stance = stance === 'tuck' ? 1 : 0;
    for (let i = 0; i < 120 * 240; i++) Phys.step(s, Object.assign({ steer: 0 }, inp), Phys.DT);
    const err = Math.abs(s.speed - vt) / vt;
    report(`1. straight run, 20°, ${stance}`, err < 0.01, `${(s.speed * 3.6).toFixed(1)} km/h, formula ${(vt * 3.6).toFixed(1)} (${name}), off by ${(err * 100).toFixed(2)} %`);
  }

  // 2. A carve: sl2020, 12 m/s on 10°, the edge held at 45°: the path's radius is R_sc · cos φ, the slip stays small.
  {
    const s = Phys.create({ ground: plane(10), ski: 'sl2020', snow: 'injected', psi: -50 * RAD, speed: 12, balance: false });
    const want = Phys.SKIS.sl2020.R * Math.cos(45 * RAD);
    let maxSlip = 0, sumR = 0, n = 0;
    let beta = Math.atan2(s.vz, s.vx);
    for (let i = 0; i < 120 * 3 && beta < 40 * RAD; i++) {
      Phys.step(s, { steer: 0, phi: 45 }, Phys.DT);
      const b = Math.atan2(s.vz, s.vx);
      if (i > 24 && b > -40 * RAD) {
        sumR += s.speed / ((b - beta) / Phys.DT);
        n++;
        maxSlip = Math.max(maxSlip, Math.abs(s.delta) / RAD);
      }
      beta = b;
    }
    const r = sumR / n, err = Math.abs(r - want) / want;
    report('2. carve, sl2020, 12 m/s, 10°, edge 45°', err < 0.1 && maxSlip < 3, `radius ${r.toFixed(2)} m (R cos φ ${want.toFixed(2)}, off ${(err * 100).toFixed(1)} %), slip at most ${maxSlip.toFixed(2)}°`);
  }

  // 3. A skid: gs2020, 20 m/s, edge held at 20° with full steering: the skis slip wide and the speed falls.
  {
    const s = Phys.create({ ground: plane(10), ski: 'gs2020', snow: 'injected', psi: 0, speed: 20, balance: false });
    let maxSlip = 0;
    for (let i = 0; i < 120; i++) {
      Phys.step(s, { steer: 1, phi: 20 }, Phys.DT);
      maxSlip = Math.max(maxSlip, Math.abs(s.delta) / RAD);
    }
    const lost = 20 - s.speed;
    report('3. skid, gs2020, 20 m/s, edge 20°, full steer', maxSlip > 8 && lost >= 1, `slip up to ${maxSlip.toFixed(1)}°, ${lost.toFixed(2)} m/s lost in 1 s`);
  }

  // 4. A knoll: over a crest with a 15 m radius at 20 m/s he leaves the snow, and lands.
  {
    // a bump on a 15° slope, A · exp(−(x/L)²): its top bends with radius L² / 2A = 15 m
    const t = Math.tan(15 * RAD), A = 1.2, L = Math.sqrt(2 * A * 15);
    const ground = {
      h: (x) => -x * t + A * Math.exp(-((x / L) ** 2)),
      slope: (x, z, o) => ((o[0] = -t - ((2 * A * x) / (L * L)) * Math.exp(-((x / L) ** 2))), (o[1] = 0), o),
    };
    const s = Phys.create({ ground, ski: 'gs1994', snow: 'packed', x: -30, speed: 20, balance: false });
    let off = null, on = null;
    for (let i = 0; i < 120 * 4; i++) {
      Phys.step(s, { steer: 0 }, Phys.DT);
      if (s.event === 'takeoff' && off == null) off = s.x;
      if (s.event === 'land' && on == null) on = s.x;
    }
    report('4. knoll, 15 m crest at 20 m/s', off != null && on != null && !s.fallen, off == null ? 'never left the snow' : `left the snow at x ${off.toFixed(1)}, landed at ${on == null ? '(never)' : `${on.toFixed(1)} (${(on - off).toFixed(1)} m in the air)`}`);
  }

  // 5 and 6. The step and the same run twice, on the first giant slalom course with the driver.
  {
    const c = Course.course('hafjell', 'gs', 1);
    const a = Course.drive(c, 'gs1994').race;
    const b = Course.drive(c, 'gs1994', { dt: 1 / 240 }).race;
    const d = Math.abs(a.time - b.time) / a.time;
    report('5. the step, 1/120 s against 1/240 s', a.state === 'finished' && b.state === 'finished' && d < 0.003, `${a.time?.toFixed(3)} s and ${b.time?.toFixed(3)} s, ${(d * 100).toFixed(3)} % apart`);
    const e = Course.drive(c, 'gs1994').race;
    report('6. same inputs, same run', e.time === a.time, `${a.time?.toFixed(6)} s and ${e.time?.toFixed(6)} s`);
  }
}

if (!only) {
  console.log('\nWhole runs by the scripted driver, Hafjell\n');
  console.log('      course and kit                                    time      avg km/h  top km/h  peak g   gates  skid s');
  const W = {
    sl1994: { t: [50, 58], avg: [34, 42], top: 60, g: [2.0, 3.2] },
    sl2020: { t: [44, 52], avg: [38, 48], top: 65, g: [2.2, 3.5] },
    gs1994: { t: [56, 66], avg: [48, 58], top: 80, g: [2.0, 3.0] },
    gs2020: { t: [52, 60], avg: [52, 62], top: 85, g: [2.2, 3.5] },
  };
  const times = {};
  for (const disc of ['sl', 'gs']) {
    for (const run of [1, 2]) {
      const c = Course.course('hafjell', disc, run);
      const R = Course.RULES[disc];
      const nOk = c.gates.length >= R.gates[0] && c.gates.length <= R.gates[1];
      report(`course ${disc} ${run}: ${c.gates.length} gates, drop ${c.hill.drop.toFixed(0)} m`, nOk && Math.abs(c.hill.drop - (disc === 'sl' ? 180 : 250)) < 1, `gates ${R.gates.join(' to ')}, seed ${c.seed}`);
      for (const kit of disc === 'sl' ? ['sl1994', 'sl2020'] : ['gs1994', 'gs2020']) {
        const w = W[kit];
        const { race } = Course.drive(c, kit, { snow: kit.endsWith('2020') ? 'injected' : undefined });
        const s = race.stats;
        if (race.state !== 'finished') {
          report(`${disc} ${run}, ${kit}`, false, `did not finish: ${race.why} at gate ${race.outGate ?? race.next}`);
          continue;
        }
        const T = race.time, avg = (s.path / T) * 3.6, top = s.vmax * 3.6, g = s.gmax;
        times[`${disc}${run}${kit}`] = T;
        const okT = T >= w.t[0] && T <= w.t[1], okA = avg >= w.avg[0] && avg <= w.avg[1], okTop = top < w.top, okG = g >= w.g[0] && g <= w.g[1];
        const mark = (ok, txt) => (ok ? txt : `${txt}!`);
        const line = `${mark(okT, T.toFixed(2)).padEnd(9)} ${mark(okA, avg.toFixed(1)).padEnd(9)} ${mark(okTop, top.toFixed(1)).padEnd(9)} ${mark(okG, g.toFixed(2)).padEnd(8)} ${String(race.passed.length).padEnd(6)} ${s.skid.toFixed(1)}`;
        report(`${disc} ${run}, ${kit}  (${w.t.join('-')} s, ${w.avg.join('-')} km/h)`, okT && okA && okTop && okG, line);
      }
    }
  }
  for (const disc of ['sl', 'gs']) {
    for (const run of [1, 2]) {
      const old = times[`${disc}${run}${disc}1994`], neu = times[`${disc}${run}${disc}2020`];
      if (old && neu) report(`${disc} ${run}: the newer ski beats the older`, neu < old, `${neu.toFixed(2)} against ${old.toFixed(2)}`);
    }
  }
}

if (!only) {
  // Oslo 1952 (section 4.8): the old skis on soft snow, slalom at Rødkleiva (two runs), giant slalom at Norefjell (one)
  console.log('\nWhole runs by the scripted driver, Oslo 1952\n');
  const W52 = {
    // g: 2.7 since the wall went from 34.5° to 28° (it was unskiable by hand): the driver brakes less on it and meets the hollow faster
    sl1952: { venue: 'rodkleiva', disc: 'sl', runs: [1, 2], t: [58, 68], avg: [24, 32], top: 50, g: [1.7, 2.7], gates: [48, 52] },
    gs1952: { venue: 'norefjell', disc: 'gs', runs: [1], t: [66, 76], avg: [50, 60], top: 75, g: [1.7, 2.6], gates: [20, 24] },
  };
  for (const [kit, w] of Object.entries(W52)) {
    for (const run of w.runs) {
      const c = Course.course(w.venue, w.disc, run);
      const want = w.disc === 'sl' ? 169 : 250; // Rødkleiva's real drop
      report(`${w.venue} ${w.disc} ${run}: ${c.gates.length} gates, drop ${c.hill.drop.toFixed(0)} m`, c.gates.length >= w.gates[0] && c.gates.length <= w.gates[1] && Math.abs(c.hill.drop - want) < 1, `gates ${w.gates.join(' to ')}, seed ${c.seed}`);
      const { race } = Course.drive(c, kit);
      if (race.state !== 'finished') {
        report(`${w.venue} ${run}, ${kit}`, false, `did not finish: ${race.why} at gate ${race.outGate ?? race.next}`);
        continue;
      }
      const s = race.stats, T = race.time, avg = (s.path / T) * 3.6, top = s.vmax * 3.6, g = s.gmax;
      const okT = T >= w.t[0] && T <= w.t[1], okA = avg >= w.avg[0] && avg <= w.avg[1], okTop = top < w.top, okG = g >= w.g[0] && g <= w.g[1];
      const mark = (ok, txt) => (ok ? txt : `${txt}!`);
      const line = `${mark(okT, T.toFixed(2)).padEnd(9)} ${mark(okA, avg.toFixed(1)).padEnd(9)} ${mark(okTop, top.toFixed(1)).padEnd(9)} ${mark(okG, g.toFixed(2)).padEnd(8)} ${String(race.passed.length).padEnd(6)} ${s.skid.toFixed(1)}`;
      report(`${w.venue} ${run}, ${kit}  (${w.t.join('-')} s, ${w.avg.join('-')} km/h)`, okT && okA && okTop && okG, line);
    }
  }
}

if (!only) {
  // the table of the driver's times the game uses (alpine-course.js, REFERENCE) must be what the driver skis
  console.log('\nThe table of reference times\n');
  for (const [key, want] of Object.entries(Course.REFERENCE)) {
    const [v, d, r, kit] = key.split('/');
    const got = Course.reference(v, d, Number(r), kit, true);
    report(`reference ${key}`, got != null && Math.abs(got - want) < 0.0015, `table ${want.toFixed(3)} s, the driver ${got == null ? 'did not finish' : `${got.toFixed(3)} s`}`);
  }
}

if (!only || only === 'dh') {
  // The downhill at Norefjell, 1952 (DOWNHILL.md, section 4.4)
  console.log('\nThe downhill, Norefjell 1952\n');
  const c = Course.course('norefjell', 'dh', 1);
  const hill = c.hill, P = Phys.SKIS.dh1952;
  report(`dh hill: drop ${hill.drop.toFixed(1)} m, ${hill.snowLen.toFixed(0)} m along the snow`, Math.abs(hill.drop - 750) <= 1 && hill.snowLen >= 2500 && hill.snowLen <= 2650, `drop 750 ± 1, length 2500 to 2650, ${c.gates.length} gates, ${hill.crests.length} crests`);
  const run = (driver) => Course.drive(c, 'dh1952', { driver }).race;
  const fl = (r) => r.stats.flights.filter((f) => f > 0.05);
  const say = (r) => (r.state === 'finished' ? `${r.time.toFixed(2)} s` : `out (${r.why}${r.whyDetail ? ' ' + r.whyDetail : ''}) at gate ${r.outGate ?? r.next}`);
  const a = run({});
  {
    const s = a.stats, T = a.time, avg = (s.path / T) * 3.6, top = s.vmax * 3.6, g = s.gmax;
    const ok = a.state === 'finished' && T >= 146 && T <= 152 && avg >= 60 && avg <= 64 && top >= 85 && top <= 97 && a.passed.length === 26 && g >= 1.6 && g <= 2.8;
    report('dh driver, dh1952  (146-152 s, 60-64 km/h)', ok, a.state !== 'finished' ? say(a) : `${T.toFixed(2)} s, avg ${avg.toFixed(1)}, top ${top.toFixed(1)} km/h, peak ${g.toFixed(2)} g, ${a.passed.length}/26 gates, skid ${s.skid.toFixed(1)} s`);
    const f = fl(a);
    report('dh flights with the pre-jump', a.state === 'finished' && a.stats.prejumps >= 1 && !f.some((x) => x > 0.5), `${a.stats.prejumps} pre-jumps, flights [${f.map((x) => x.toFixed(2)).join(' ')}] (none over 0.5 s)`);
  }
  {
    const b = run({ prejump: false }), f = fl(b), n = f.filter((x) => x >= 0.8 && x <= 1.2).length;
    report('dh flights without the pre-jump', b.state === 'finished' && n >= 4 && b.time > a.time, `${say(b)}, flights [${f.map((x) => x.toFixed(2)).join(' ')}]: ${n} of 0.8 to 1.2 s (at least 4), slower than ${a.time.toFixed(2)}`);
  }
  {
    const b = run({ crouch: false });
    report('dh never crouching: 8 s slower at least', b.state === 'finished' && b.time - a.time >= 8, `${say(b)}, ${b.state === 'finished' ? (b.time - a.time).toFixed(1) + ' s slower' : ''}`);
    const d = run({ crouch: 'always' });
    report('dh crouching through every bend goes out', d.state !== 'finished', say(d));
  }
  {
    // the open ridge above the treeline, its middle: from 20 m/s, 10 s crouched against 10 s standing
    const deg = hill.angle(hill.crests[0].x - 120);
    const v = [];
    for (const tuck of [false, true]) {
      const s = Phys.create({ ground: plane(deg), ski: 'dh1952', snow: 'pack52', speed: 20, balance: false });
      s.stance = tuck ? 1 : 0;
      for (let i = 0; i < 1200; i++) Phys.step(s, { steer: 0, tuck }, Phys.DT);
      v.push(s.speed * 3.6);
    }
    report(`dh schuss, ${deg.toFixed(1)}°, from 20 m/s, 10 s`, v[1] - v[0] >= 12 && v[1] - v[0] <= 18, `standing ${v[0].toFixed(1)}, crouched ${v[1].toFixed(1)} km/h: the crouch worth ${(v[1] - v[0]).toFixed(1)} (12 to 18)`);
  }
  {
    // a skid on the forest bends between crests 3 and 4: from 25 m/s, full edge, no crouch
    const deg = hill.angle((hill.crests[2].to + hill.crests[3].x) / 2);
    const s = Phys.create({ ground: plane(deg), ski: 'dh1952', snow: 'pack52', speed: 25, balance: false });
    for (let i = 0; i < 180; i++) Phys.step(s, { steer: 1 }, Phys.DT);
    const lost = 25 - s.speed;
    report(`dh skid, ${deg.toFixed(1)}°, from 25 m/s, 1.5 s`, lost >= 5 && lost <= 7, `${lost.toFixed(2)} m/s lost (5 to 7)`);
  }
  {
    // a person: picks a side 0.15 s late, crouches on the straights, pre-jumps three crests of five
    const r = person(c, 'dh1952', { react: 0.15, seed: 7919, driver: Course.ASSIST.dh, prejumps: [1, 0, 1, 0, 1] }, { straddle: 0.15, help: 0.6, zone: 1.25 });
    const ok = r.state === 'finished' && r.time >= 150 && r.time <= 162 && r.stats.stumbles === 0;
    report('dh a person, 0.15 s late  (150-162 s, clean)', ok, `${say(r)}, ${r.stats.prejumps} pre-jumps, ${r.stats.stumbles} stumbles`);
  }
}

console.log(failed ? `\n${failed} outside the window.` : '\nEverything inside its window.');
process.exit(failed ? 1 : 0);
