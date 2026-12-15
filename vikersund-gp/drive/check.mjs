// The numeric check of the drive to Bislett (vikersund-gp/DRIVE.md, section 5). Node only, no browser:
//
//   node vikersund-gp/drive/check.mjs          all of it
//   node vikersund-gp/drive/check.mjs car      only the car alone on a flat plain (5.1)
//   node vikersund-gp/drive/check.mjs route    only the route (5.2), with the traffic's twenty seeds
//   node vikersund-gp/drive/check.mjs town     only the town as built (5.4): in headless Edge or Chrome, the rules of
//                                              rules.js; skipped with a note where neither browser is there
//   ... --vehicles old|new                     one traffic kit only (DRIVE.md 10.7); both by default. TOWN=old|new
//                                              (an environment variable) one town only; both by default
//
// Prints every figure against its window and exits with an error if anything is outside it. The windows are the
// plan's; do not widen them to pass: change the route, then the car (5.3).
import { loadDrive } from './load.mjs';
import { readFileSync, existsSync } from 'node:fs';

const { Phys, Town, Traffic } = loadDrive();
const { DT, RAD, SURF, CAR } = Phys;
const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : undefined;
const vi = process.argv.indexOf('--vehicles');
const KITS = vi > 0 ? [process.argv[vi + 1]] : ['old', 'new']; // the traffic's two kits (DRIVE.md 10.7)
let failed = 0;

function report(name, ok, detail) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(58)} ${detail}`);
}
const kmh = (v) => (v * 3.6).toFixed(1);
const deg = (a) => (a / RAD).toFixed(1);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// a flat plain of one surface, or of one surface with a patch of another
const plain = (surf = SURF.packed) => ({ surface: () => surf });

// ---------- the test driver's hands (not the scripted driver of the route: that is drive-town.js) ----------
/**
 * Steering that follows a circle of radius R about (cx, cz), turning right (dir 1) or left (−1): it sets the front
 * tyres' slip, measured from where they would roll freely (the opposite lock a slide needs), never past the peak.
 */
function circleSteer(s, cx, cz, R, dir) {
  const dx = s.x - cx, dz = s.z - cz;
  const rr = Math.hypot(dx, dz);
  const e = (rr - R) * dir; // > 0: outside, for a right turn
  // the path's heading at the nearest point (clockwise round the centre for a right turn in this frame)
  const th = Math.atan2(dz, dx) + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  const chi = s.psi + Math.atan2(s.v, s.u); // where the car is going
  const want = th + dir * Math.atan(e / 6) * 1.0; // aim back to the circle over about 6 m
  const err = wrap(want - chi);
  const ff = dir * Math.atan(CAR.L / R);
  // and less of it while the car yaws faster than the circle asks (the tail is going)
  const rWant = (dir * s.speed) / R;
  const slipFront = Phys.clamp(err * 1.6 + ff * 0.4 - (s.r - rWant) * 0.5, -9 * RAD, 9 * RAD);
  const d = s.align + slipFront;
  return Phys.clamp(d / CAR.steerMax, -1, 1);
}

if (only !== 'route') {
  console.log('The car alone, on a flat plain (5.1): the open-road car\n');
  // what each difficulty gives the hands (drive-town.js, DIFF); the figures below are for normal unless they say so
  const EASY = { help: 1, tc: 3, abs: true }, NORMAL = { help: 0.75, tc: 4, abs: true }, HARD = { help: 0.45, tc: 6, abs: true };

  // 1. 0 to 100 km/h, and the squat
  function accel(tc) {
    const s = Phys.create({});
    let t = 0, squat = 0;
    while (s.u < 100 / 3.6 && t < 40) {
      Phys.step(s, { throttle: 1, tc, hands: false }, plain());
      t += DT;
      squat = Math.min(squat, s.pitch);
    }
    return { t, squat };
  }
  const bite = accel(1), loose = accel(4);
  report('0 to 100 km/h, the wheels held at their bite', bite.t >= 6 && bite.t <= 8, `${bite.t.toFixed(2)} s (6 to 8)`);
  report('0 to 100 km/h, the throttle flat with hard\'s help', loose.t - bite.t >= 0 && loose.t - bite.t <= 2.5, `${loose.t.toFixed(2)} s, ${(loose.t - bite.t).toFixed(2)} s slower (0 to 2.5)`);
  report('the tail squats under power', -bite.squat >= 0.7 * RAD && -bite.squat <= 2.5 * RAD, `${deg(-bite.squat)}° (0.7 to 2.5)`);

  // 2. 100 km/h to a stop: at the limit (the brake help holds each wheel at its grip), locked, and on ice
  function stop(surf, inp, steer = 0) {
    const s = Phys.create({ speed: 100 / 3.6 });
    let t = 0, turned = 0, psi0 = 0, dive = 0;
    while (s.speed > 0.05 && t < 60) {
      // the wheel turned half a second into the stop; how far the car has turned a second later
      Phys.step(s, Object.assign({ brake: 1, steer: t > 0.5 ? steer : 0, hands: true }, inp), plain(surf));
      t += DT;
      dive = Math.max(dive, s.pitch);
      if (Math.abs(t - 0.5) < DT / 2) psi0 = s.psi;
      if (Math.abs(t - 1.5) < DT / 2) turned = Math.abs(wrap(s.psi - psi0));
    }
    return { d: Math.hypot(s.x, s.z), turned, t, dive };
  }
  const limit = stop(SURF.packed, { abs: true });
  report('100 to 0 on packed snow, at the limit', limit.d >= 34 && limit.d <= 42, `${limit.d.toFixed(1)} m (34 to 42)`);
  report('the nose dives under the brakes', limit.dive >= 1 * RAD && limit.dive <= 3 * RAD, `${deg(limit.dive)}° (1 to 3)`);
  const locked = stop(SURF.packed, {});
  const more = locked.d / limit.d - 1;
  // steering on locked wheels: the car keeps its heading; with the brake help it turns
  const lockSteer = stop(SURF.packed, {}, 1), absSteer = stop(SURF.packed, { abs: true }, 1);
  report('100 to 0, wheels locked', more >= 0.12 && more <= 0.3 && lockSteer.turned < 4 * RAD && absSteer.turned > 10 * RAD, `${locked.d.toFixed(1)} m, ${(more * 100).toFixed(1)} % longer (12 to 30); full lock turns it ${deg(lockSteer.turned)}° in a second locked, ${deg(absSteer.turned)}° at the limit`);
  const ice = stop(SURF.ice, { abs: true });
  report('100 to 0 on ice', ice.d >= 110 && ice.d <= 150, `${ice.d.toFixed(1)} m (110 to 150)`);

  // 3. The fastest steady circle of 30 m radius: held for 6 s within a metre of the circle; and the lean
  function circle(v, R = 30) {
    // onto the circle at 30 km/h and up to the speed in steps, as a driver feels for the limit
    const s = Phys.create({ speed: 30 / 3.6 });
    const cx = 0, cz = R; // turning right from the origin, heading +x
    let worst = 0, t = 0, sumV = 0, n = 0, thr = 0.3, maxBeta = 0, roll = 0;
    for (let i = 0; i < 120 * 22; i++) {
      const wheel = circleSteer(s, cx, cz, R, 1) * CAR.steerMax;
      const vt = Math.min(v, 30 / 3.6 + Math.max(0, t - 2) * 0.8);
      thr = Phys.clamp(thr + (vt - s.speed) * 0.08, 0, 1);
      Phys.step(s, { wheel, throttle: thr, hands: true, tc: 1 }, plain());
      t += DT;
      if (t > 16) {
        const e = Math.abs(Math.hypot(s.x - cx, s.z - cz) - R);
        worst = Math.max(worst, e);
        sumV += s.speed;
        roll += s.roll;
        n++;
        maxBeta = Math.max(maxBeta, Math.abs(s.beta));
      }
    }
    return { ok: worst < 1.0 && Math.abs(sumV / n - v) < 0.6, worst, v: sumV / n, beta: maxBeta, roll: roll / n };
  }
  let lo = 8, hi = 25;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (circle(mid).ok) lo = mid;
    else hi = mid;
  }
  const vCircle = lo;
  const cRes = circle(vCircle);
  const gCircle = (vCircle * vCircle) / 30 / 9.81;
  report('the fastest steady circle, 30 m, packed snow', vCircle * 3.6 >= 55 && vCircle * 3.6 <= 64, `${kmh(vCircle)} km/h, ${gCircle.toFixed(2)} g (55 to 64 km/h), the body ${deg(cRes.beta)}° across its path`);
  // a right-hand circle: the body leans to the left, the outside (roll is + with the right side down)
  report('the body leans out of the turn', -cRes.roll >= 3 * RAD && -cRes.roll <= 6.5 * RAD, `${deg(-cRes.roll)}° to the outside (3 to 6.5)`);

  // 4. The keys: full lock held at speed is a firm turn, not a spin (the limiter)
  {
    let worst = 0, least = 9;
    for (const v of [40, 70, 100, 130]) {
      const s = Phys.create({ speed: v / 3.6 });
      let ay = 0, n = 0;
      for (let i = 0; i < 120 * 4; i++) {
        Phys.step(s, Object.assign({ steer: -1, throttle: 0.5, hands: true }, NORMAL), plain());
        worst = Math.max(worst, Math.abs(s.beta));
        if (i > 240) {
          ay += Math.abs(s.ay);
          n++;
        }
      }
      least = Math.min(least, ay / n / 9.81);
    }
    report('a key held at 40 to 130 km/h: a firm turn, no spin', worst < 50 * RAD && least > 0.7, `at least ${least.toFixed(2)} g (over 0.7), the slide never past ${deg(worst)}° (50)`);
  }

  // 5. The handbrake turn: full lock, the handbrake held, then let go with the throttle down
  function handbrake(v0, pull, help) {
    const s = Phys.create({ speed: v0 / 3.6 });
    let t = 0, maxB = 0, back = false;
    for (let i = 0; i < 120 * 5; i++) {
      const hb = t > 0.3 && t < 0.3 + pull;
      const st = t > 0.2 && t < 0.6 + pull;
      Phys.step(s, { steer: st ? 1 : 0, hands: st, handbrake: hb, throttle: hb ? 0 : 0.9, help, tc: 4, abs: true }, plain());
      t += DT;
      maxB = Math.max(maxB, Math.abs(s.beta));
      if (s.u < 0) back = true;
    }
    return { maxB, back, v: s.speed, beta: Math.abs(s.beta), psi: s.psi };
  }
  {
    const tap = handbrake(70, 0.3, 0.75), hold = handbrake(70, 1.0, 0.75);
    report('a tap of the handbrake at 70 km/h', !tap.back && tap.maxB >= 28 * RAD && tap.maxB <= 50 * RAD && tap.beta < 5 * RAD, `the tail out to ${deg(tap.maxB)}° (28 to 50), caught, ${kmh(tap.v)} km/h five seconds on`);
    report('the handbrake held a second at 70 km/h', !hold.back && hold.maxB >= 45 * RAD && hold.maxB <= 75 * RAD && hold.beta < 5 * RAD && hold.v > 40 / 3.6, `the tail out to ${deg(hold.maxB)}° (45 to 75), caught, never backwards, ${kmh(hold.v)} km/h five seconds on`);
    let spun = 0;
    for (const v of [50, 70, 100]) for (const pull of [0.3, 0.6, 1.0]) for (const help of [1, 0.75]) if (handbrake(v, pull, help).back) spun++;
    report('no handbrake turn spins the car on easy or normal', spun === 0, `${spun} of 18 (50, 70, 100 km/h; 0.3, 0.6, 1 s)`);
    const h = handbrake(100, 0.3, 0.45);
    report('on hard a tap at 100 km/h is still caught', !h.back && h.beta < 5 * RAD, `the tail out to ${deg(h.maxB)}°`);
  }

  // 6. Full throttle and full lock from 55 km/h, in second gear: a power slide that holds
  function power(o) {
    const s = Phys.create({ speed: 55 / 3.6 });
    let maxB = 0, back = false;
    for (let i = 0; i < 120 * 6; i++) {
      Phys.step(s, Object.assign({ steer: 1, hands: true, throttle: 1 }, o), plain());
      maxB = Math.max(maxB, Math.abs(s.beta));
      if (s.u < 0) back = true;
    }
    return { maxB, back, v: s.speed };
  }
  {
    const n = power(NORMAL), h = power(HARD);
    report('full throttle on full lock, normal', !n.back && n.maxB >= 30 * RAD && n.maxB < 55 * RAD, `the slide to ${deg(n.maxB)}° (30 to 55), no spin, ${kmh(n.v)} km/h`);
    report('full throttle on full lock, hard', !h.back && h.maxB >= 8 * RAD && h.maxB < 60 * RAD, `the slide to ${deg(h.maxB)}° (8 to 60), no spin, ${kmh(h.v)} km/h`);
  }

  // 6b. The drift (the user, 2026-12-13: "I want more drift"): a key and the throttle held through a quarter turn, with
  // and without a pull of the handbrake to start it. The tail goes out past 35° and stays out, and when the key is let
  // go the car is straight within 1.2 s and does not swing back the other way.
  function drift(v0, pull, o) {
    const s = Phys.create({ speed: v0 / 3.6 });
    let t = 0, maxB = 0, sum = 0, n = 0, tTurn = null, rec = null, past = 0, back = false;
    for (let i = 0; i < 120 * 10; i++) {
      const turning = tTurn == null, hb = t > 0.15 && t < 0.15 + pull;
      Phys.step(s, Object.assign({ steer: turning ? 1 : 0, hands: turning, handbrake: hb, throttle: hb ? 0 : 1 }, o), plain());
      t += DT;
      const b = Math.abs(s.beta);
      if (s.u < 0) back = true;
      if (turning) {
        maxB = Math.max(maxB, b);
        sum += b;
        n++;
        if (Math.abs(s.psi) > 90 * RAD) tTurn = t;
      } else {
        if (rec == null && b < 5 * RAD) rec = t - tTurn;
        if (s.beta > 0) past = Math.max(past, s.beta);
      }
    }
    return { maxB, mean: sum / n, rec, past, back };
  }
  {
    const all = [];
    for (const v0 of [50, 70, 100]) for (const pull of [0, 0.35]) all.push(drift(v0, pull, NORMAL));
    const lo = Math.min(...all.map((d) => d.maxB)), hi = Math.max(...all.map((d) => d.maxB));
    const mean = Math.min(...all.map((d) => d.mean)), rec = Math.max(...all.map((d) => (d.rec == null ? 9 : d.rec))), past = Math.max(...all.map((d) => d.past));
    report('a drift through a quarter turn, normal', all.every((d) => !d.back) && lo >= 35 * RAD && hi <= 55 * RAD && mean >= 20 * RAD, `the tail out to ${deg(lo)}° to ${deg(hi)}° (35 to 55), ${deg(mean)}° or more on average (over 20), at 50, 70 and 100 km/h, on the throttle alone and off the handbrake`);
    report('the drift ends when the key is let go', rec <= 1.2 && past <= 8 * RAD, `straight within ${rec.toFixed(2)} s (1.2), ${deg(past)}° the other way (8)`);
    const e = [];
    for (const v0 of [50, 70, 100]) for (const pull of [0, 0.35]) e.push(drift(v0, pull, EASY));
    const eh = Math.max(...e.map((d) => d.maxB));
    report('on easy the same turns are tidier', e.every((d) => !d.back) && eh >= 15 * RAD && eh <= 45 * RAD, `the tail out to ${deg(eh)}° at most (15 to 45)`);
  }

  // 7. Hands off in a slide of 25° at 80 km/h: the slide falls under 5° within 1.5 s, swinging no more than 8° past
  {
    const v = 80 / 3.6, b = 25 * RAD;
    const s = Phys.create({ speed: v });
    s.u = v * Math.cos(b);
    s.v = -v * Math.sin(b); // sliding left: the tail out to the right
    s.r = 0.25;
    s.delta = -10 * RAD;
    let t = 0, under = null, past = 0;
    for (let i = 0; i < 120 * 4; i++) {
      Phys.step(s, Object.assign({ hands: false, throttle: 0.25 }, NORMAL), plain());
      t += DT;
      if (under == null && Math.abs(s.beta) < 5 * RAD) under = t;
      if (s.beta > 0) past = Math.max(past, s.beta);
    }
    report('hands off in a 25° slide at 80 km/h', under != null && under <= 1.5 && past < 8 * RAD, `under 5° after ${under == null ? '—' : under.toFixed(2)} s (1.5), ${deg(past)}° the other way (8)`);
  }

  // 8. A lane change over an ice patch of 10 m at 100 km/h, on the keys: left, then right, then let go
  {
    const world = { surface: (x) => (x > 40 && x < 50 ? SURF.ice : SURF.packed) };
    const s = Phys.create({ speed: 100 / 3.6 });
    let maxB = 0, side = 0, back = false;
    for (let i = 0; i < 120 * 5; i++) {
      const steer = s.x > 30 && s.x < 46 ? -1 : s.x >= 46 && s.x < 62 ? 1 : 0;
      Phys.step(s, Object.assign({ steer, hands: steer !== 0, throttle: 0.4 }, NORMAL), world);
      maxB = Math.max(maxB, Math.abs(s.beta));
      if (s.u < 0) back = true;
      if (s.x > 62) side = Math.max(side, Math.abs(s.z - (-2.5)));
    }
    report('a lane change over 10 m of ice at 100 km/h, on the keys', !back && maxB < 30 * RAD, `the slide to ${deg(maxB)}° (under 30), no spin, ${Math.abs(s.z).toFixed(1)} m to the side at the end`);
  }

  // 9. Top speed on packed snow
  {
    const s = Phys.create({ speed: 30 });
    for (let i = 0; i < 120 * 80; i++) Phys.step(s, { throttle: 1, tc: 1 }, plain());
    report('top speed on packed snow', s.speed * 3.6 >= 158 && s.speed * 3.6 <= 176, `${kmh(s.speed)} km/h (158 to 176), ${s.rpm.toFixed(0)} rpm in ${s.gear}`);
  }

  // 10. The springs: the body floats on the road's swells at speed and no wheel leaves packed snow
  {
    const s = Phys.create({ speed: 100 / 3.6 });
    let hz = 0, minF = 1e9, air = 0;
    for (let i = 0; i < 120 * 8; i++) {
      Phys.step(s, { throttle: 0.4, hands: false }, plain());
      hz = Math.max(hz, Math.abs(s.hz));
      for (const f of s.fz) minF = Math.min(minF, f);
      air = Math.max(air, s.air);
    }
    report('at 100 km/h on packed snow the body floats', hz >= 0.008 && hz <= 0.05 && air === 0 && minF > 1500, `up and down ${(hz * 100).toFixed(1)} cm (0.8 to 5), the lightest wheel ${minF.toFixed(0)} N (over 1,500), none off the road`);
    // standing: each spring carries its share, and the car sits still
    const p = Phys.create({});
    for (let i = 0; i < 120 * 3; i++) Phys.step(p, { handbrake: true }, { surface: () => Object.assign({}, SURF.packed, { rough: 0 }) });
    const sum = p.fz.reduce((a, b) => a + b, 0);
    report('standing, the springs carry the car', Math.abs(sum - CAR.m * 9.81) < 20 && Math.abs(p.hz) < 0.002 && Math.abs(p.pitch) < 0.002, `${sum.toFixed(0)} N of ${(CAR.m * 9.81).toFixed(0)}, front ${(100 * (p.fz[0] + p.fz[1]) / sum).toFixed(1)} %`);
  }
  console.log('');
}

if (only !== 'car' && Town) {
  // ---------- 5.2 the route, driven by the scripted driver without traffic ----------
  // The clocks are set from the run, so the time windows are relative to the normal clock. The figures are those of
  // the open-road car (DRIVE.md's History, 2026-12-13): the first plan's car took 1:45 here, this one 1:15.
  console.log('5.2 the route, the scripted driver on normal, no traffic');
  const T = Town.town();
  const drive = (shortcut) => {
    const run = new Town.Run(T, { driver: { shortcut }, traffic: false });
    while (run.state === 'run' && run.t < 240) run.step({});
    return run;
  };
  const clock = Town.DIFF.normal.clock;
  const main = drive();
  const mmss = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  report('length along the route', T.finish >= 1450 && T.finish <= 1650, `${T.finish.toFixed(0)} m (1,450 to 1,650)`);
  report('the driver finishes', main.state !== 'run', `in ${mmss(main.t)}`);
  report('the driver beats the normal clock by 12 to 18 s', clock - main.t >= 12 && clock - main.t <= 18, `${(clock - main.t).toFixed(1)} s under ${mmss(clock)}`);
  report('top speed on Karl Johans gate', (main.secTop[2] || 0) * 3.6 >= 125 && (main.secTop[2] || 0) * 3.6 <= 145, `${kmh(main.secTop[2] || 0)} km/h (125 to 145)`);
  report('the slowest turn: the hairpin into Parkveien', main.minTurnV[8] * 3.6 >= 28 && main.minTurnV[8] * 3.6 <= 40, `${kmh(main.minTurnV[8])} km/h (28 to 40)`);
  report('top speed on Welhavens gate', (main.secTop[7] || 0) * 3.6 >= 95 && (main.secTop[7] || 0) * 3.6 <= 115, `${kmh(main.secTop[7] || 0)} km/h (95 to 115)`);
  const avg = (T.finish / main.t) * 3.6;
  report('the average', avg >= 70 && avg <= 80, `${avg.toFixed(1)} km/h (70 to 80)`);
  report('time sliding past 10°', main.slideT <= 5, `${main.slideT.toFixed(1)} s (under 5: the scripted driver keeps the car tidy; the slides are the player's)`);
  report('the driver touches nothing', main.hits === 0, `${main.hits} touches`);
  for (const sc of ['ring', 'yard']) {
    const r = drive(sc);
    const gain = main.t - r.t;
    report(`the shortcut "${sc}" gains 1 to 3 s`, r.hits === 0 && gain >= 1 && gain <= 3, `${gain.toFixed(2)} s, ${r.hits} touches`);
  }
  console.log('');

  if (Traffic) {
    // ---------- 5.2 with the traffic (section 6): twenty seeds on normal ----------
    for (const vehicles of KITS) {
    console.log(`5.2 the route with the traffic (${vehicles === 'new' ? 'the second kit' : 'the own models'}), the scripted driver on normal, seeds 1 to 20`);
    const times = [];
    let touches = 0, people = 0, stuck = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const run = new Town.Run(T, { driver: {}, seed, vehicles });
      while (run.state === 'run' && run.t < 240) run.step({});
      if (run.state === 'run') stuck++;
      times.push(run.t);
      touches += run.hits;
      people += run.traffic.people;
    }
    const lo = Math.min(...times), hi = Math.max(...times);
    report('every seed finishes (no jam that cannot be passed)', stuck === 0, `${20 - stuck} of 20`);
    report('the driver beats the normal clock by 5 to 10 s, every seed', clock - hi >= 5 && clock - lo <= 10, `${(clock - hi).toFixed(1)} to ${(clock - lo).toFixed(1)} s under (${mmss(lo)} to ${mmss(hi)})`);
    report('the times within 3 s of each other', hi - lo <= 3, `${(hi - lo).toFixed(2)} s`);
    report('the driver touches nothing and nobody', touches === 0 && people === 0, `${touches} touches, ${people} people`);
    console.log('');
    }
  }
}

// 10.4: the modelled landmarks, placed by drive-town.js from drive-landmarks.vgm's meta, stand clear of every street
if ((!only || only === 'landmarks') && Town?.landmarks) {
  const file = new URL('../../public/games/vikersund-gp/assets/models/drive-landmarks.vgm', import.meta.url);
  if (existsSync(file)) {
    console.log('10.4 the landmarks along the route');
    const b = readFileSync(file);
    const L = JSON.parse(b.subarray(12, 12 + b.readUInt32LE(8)).toString('utf8')).meta.driveLandmarks.parts;
    const T = Town.town();
    const P = Town.landmarks(T, L);
    const want = ['palace', 'terrace', 'statue', 'university', 'wingWest', 'wingEast', 'theatre', 'gallery', 'hospital', 'brewery'];
    const missing = want.filter((k) => !P[k]);
    report('every landmark finds its place beside its street', missing.length === 0, missing.length ? `not placed: ${missing.join(', ')}` : `${want.length} placed, and ${P.ring.length} of 6 pieces of St. Olavs plass's ring`);
    let worst = Infinity, where = '';
    for (const p of P.list) {
      for (let k = 0; k < p.poly.length; k++) {
        const [ax, az] = p.poly[k], [bx, bz] = p.poly[(k + 1) % p.poly.length];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
        for (let j = 0; j <= n; j++) {
          const m = T.locateAll(ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n);
          if (m.c >= 0 && -m.margin < worst) {
            worst = -m.margin;
            where = p.part;
          }
        }
      }
    }
    report('no landmark stands in a street', worst > 0.5, `the nearest is ${worst.toFixed(1)} m from a kerb (${where}; over 0.5)`);
    const s = (p) => T.locate(p.x, p.z)?.s;
    const sb = P.brewery && T.locate(...(() => { const f = P.brewery; const g = L.lmBrewery.gateway.at[0]; return [f.x + g * Math.sin(f.phi), f.z - g * Math.cos(f.phi)]; })());
    report("the brewery's gateway is where its lorry backs out", sb && Math.abs(sb.s - (T.secStart[8] + 110)) < 2, sb ? `at s ${sb.s.toFixed(1)} (${(T.secStart[8] + 110).toFixed(1)})` : 'no brewery');
    console.log('');
  }
}

// 5.4: the town as the game builds it, in a browser (rules.js): the scripted paths clear of houses, landmarks, parked
// cars and furniture; one ground; the views closed; no blank side walls
if (!only || only === 'town') {
  console.log('the town as built (5.4), in a headless browser');
  const { default: path } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  let browser = null, server = null;
  try {
    const { chromium } = await import('playwright-core');
    for (const channel of ['msedge', 'chrome']) {
      browser = await chromium.launch({ channel, headless: true, args: ['--enable-unsafe-swiftshader'] }).catch(() => null);
      if (browser) break;
    }
  } catch {}
  if (!browser) console.log('      skipped: no Edge or Chrome to run the town in (the other checks stand)\n');
  else {
    const { serveDir } = await import('../../server/forge/runner/index.js');
    server = await serveDir(path.join(root, 'public'));
  }
  // both towns (DRIVE.md 10.6): the Oslo fronts, and the new buildings (?buildings=new)
  for (const town of browser ? (process.env.TOWN ? [process.env.TOWN] : ['old', 'new']) : [])
  for (const vehicles of KITS) {
    console.log(`   the ${town === 'new' ? 'second town (new buildings)' : 'first town (Oslo fronts)'}, ${vehicles === 'new' ? 'the second traffic kit (new vehicles)' : 'the own traffic models'}`);
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${server.url}/games/vikersund-gp/index.html?buildings=${town}&vehicles=${vehicles}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__vgp?.drive?.run && window.__vgp?.game, null, { timeout: 60000 });
    await page.evaluate(() => {
      const V = window.__vgp.drive;
      V.run({ seed: 1, difficulty: 'normal', auto: true, opening: false }).catch(() => {});
    });
    await page.waitForFunction(() => window.__vgp.drive.current?.street, null, { timeout: 120000 });
    await page.evaluate(() => window.__vgp.drive.debug.byHand(true));
    const body = readFileSync(new URL('./rules.js', import.meta.url), 'utf8');
    const o = await page.evaluate(new Function(`return (async () => {${body}})()`));
    const T = Town.town();
    const list = (a, n = +(process.env.LIST || 6)) => (a.length ? `: ${a.slice(0, n).join('; ')}${a.length > n ? ` and ${a.length - n} more` : ''}` : '');
    report('no scripted path through a house, a car or furniture, at any step (seeds 1 to 5, every difficulty)', o.paths.length === 0, `${o.paths.length} faults in ${o.runs} runs, ${o.steps} steps${list(o.paths)}`);
    report('no parked or standing thing in a house or furniture', o.stills.length === 0, `${o.stills.length} faults${list(o.stills)}`);
    report('every moving thing on a drawn street, a tram on its rails, its whole life', o.offStreet.length === 0, `${o.offStreet.length} faults${list(o.offStreet)}`);
    report('every vehicle along the route keeps its body in the street and on its side, the bus through every corner', o.fit.length === 0, `${o.fit.length} faults; the bus at ${o.fitBus.steps} steps, its body ${(-o.fitBus.worstKerb).toFixed(2)} m inside the kerb and ${(-o.fitBus.worstMiddle).toFixed(2)} m off the middle at the closest${list(o.fit)}`);
    if (vehicles === 'new') report("the trams' pantographs meet the contact wire", o.wire.under > 0 && o.wire.worst < 0.15, `${o.wire.under} of ${o.wire.samples} places along the rails under a contact wire (the rest where the town hangs none over that track), the wire at most ${(o.wire.worst * 100).toFixed(0)} cm from the pantograph's top (under 15)${o.wire.at ? `, at ${o.wire.at}` : ''}`);
    report('no rail or wire through a house or a landmark', o.rails.length === 0, `${o.rails.length} faults${list(o.rails)}`);
    report('no tree, lamp, pole or furniture in a house or a landmark', o.standing.length === 0, `${o.standing.length} faults${list(o.standing)}`);
    // where a shortcut leaves and joins the route its road meets the route's: those are the declared junctions
    const joins = Object.values(T.shortcuts || {}).flatMap((c) => c.join || []);
    const atJoin = (x) => joins.some((s) => Math.abs(+x.match(/s (\d+)/)[1] - s) < 30);
    const overl = o.ground.overlaps.filter((x) => !atJoin(x));
    report('one ground: no two road surfaces in one plane', overl.length === 0, `${overl.length} points of ${o.ground.points} outside the junctions (${o.ground.overlaps.length - overl.length} at the shortcuts' junctions)${list(overl)}`);
    report('the ground lies under the roads', o.ground.groundUp.length === 0, `${o.ground.groundUp.length} points${list(o.ground.groundUp)}`);
    // a single 10° ray between two bare crowns (each taken as a 5 m square) is a gap in the trees, not an open view
    const wide = o.views.open.filter((x) => !/\(1 of 36/.test(x));
    report('the views end in the town or its trees before the haze', wide.length === 0 && o.views.open.length <= 6, `${o.views.open.length} of ${o.views.points} points with a way open to ${o.views.reach} m, ${wide.length} with more than one${list(o.views.open)}`);
    report('no house shows a blank side', o.sides.exposed.length === 0, `${o.sides.fronts} houses, ${o.sides.dressed || 0} fire walls dressed, ${o.sides.own ? `${o.sides.own} sides whole of their own, ` : ''}${o.sides.exposed.length} bare${list(o.sides.exposed)}`);
    report('no two houses in one another', o.overlap.length === 0, `${o.houses} houses, ${o.overlap.length} faults${list(o.overlap)}`);
    report('nothing of a house past the kerb', o.kerb.length === 0, `${o.kerb.length} faults${list(o.kerb)}`);
    report('no house cuts a landmark', o.inLandmark.length === 0, `${o.landmarkPoints} points of the landmarks' models, ${o.inLandmark.length} houses holding one${list(o.inLandmark)}`);
    report('no bare slab: every wall carries something', o.slabs.length === 0, `${o.slabs.length} plain walls over 3 m long and 2.5 m high${list(o.slabs)}`);
    const built = await page.evaluate(() => window.__vgp.drive.current.street.town || 'old');
    report('the town asked for is the town built', built === town, built);
    const kit = await page.evaluate(() => window.__vgp.drive.current.street.vehicles || 'old');
    report('the traffic asked for is the traffic drawn', kit === vehicles, kit);
    report('the town builds without an error', errors.length === 0, errors.length ? errors.slice(0, 3).join('; ') : 'none');
    await page.close();
    console.log('');
  }
  await browser?.close();
  await server?.close();
}

console.log(failed ? `\n${failed} outside the window` : '\nevery figure inside its window');
process.exit(failed ? 1 : 0);
