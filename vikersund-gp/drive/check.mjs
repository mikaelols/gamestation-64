// The numeric check of the drive to Bislett (vikersund-gp/DRIVE.md, section 5). Node only, no browser:
//
//   node vikersund-gp/drive/check.mjs          all of it
//   node vikersund-gp/drive/check.mjs car      only the car alone on a flat plain (5.1)
//   node vikersund-gp/drive/check.mjs route    only the route (5.2), with the traffic's twenty seeds
//
// Prints every figure against its window and exits with an error if anything is outside it. The windows are the
// plan's; do not widen them to pass: change the route, then the car (5.3).
import { loadDrive } from './load.mjs';

const { Phys, Town, Traffic } = loadDrive();
const { DT, RAD, SURF, CAR } = Phys;
const only = process.argv[2];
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
  console.log('The car alone, on a flat plain (5.1)\n');

  // 1. 0 to 80 km/h, the throttle held where the wheels just bite (the traction help keeps them there)
  function accel(tc) {
    const s = Phys.create({});
    let t = 0;
    while (s.u < 80 / 3.6 && t < 40) {
      Phys.step(s, { throttle: 1, tc }, plain());
      t += DT;
    }
    return { t, s };
  }
  const bite = accel(true), flat = accel(false);
  report('0 to 80 km/h, throttle where the wheels bite', bite.t >= 9 && bite.t <= 11, `${bite.t.toFixed(2)} s (9 to 11)`);
  const lost = flat.t - bite.t;
  report('0 to 80 km/h, throttle flat from a standstill', lost >= 1.5 && lost <= 3, `${flat.t.toFixed(2)} s, ${lost.toFixed(2)} s slower (1.5 to 3)`);

  // 2. 80 km/h to a stop: at the limit (the brake help pumps on the edge of locking), locked, and on ice
  function stop(surf, inp, steer = 0) {
    const s = Phys.create({ speed: 80 / 3.6 });
    const x0 = s.x;
    let t = 0, turned = 0, psi0 = 0;
    while (s.speed > 0.05 && t < 60) {
      // the wheel turned half a second into the stop; how far the car has turned a second later
      Phys.step(s, Object.assign({ brake: 1, steer: t > 0.5 ? steer : 0, hands: true }, inp), plain(surf));
      t += DT;
      if (Math.abs(t - 0.5) < DT / 2) psi0 = s.psi;
      if (Math.abs(t - 1.5) < DT / 2) turned = Math.abs(wrap(s.psi - psi0));
    }
    return { d: Math.hypot(s.x - x0, s.z), turned, t };
  }
  const limit = stop(SURF.packed, { abs: true });
  report('80 to 0 on packed snow, at the limit', limit.d >= 45 && limit.d <= 55, `${limit.d.toFixed(1)} m (45 to 55)`);
  const locked = stop(SURF.packed, {});
  const more = locked.d / limit.d - 1;
  // steering on locked wheels: the car keeps its heading; with the brake help it turns
  const lockSteer = stop(SURF.packed, {}, 1), absSteer = stop(SURF.packed, { abs: true }, 1);
  report('80 to 0, wheels locked', more >= 0.1 && more <= 0.2 && lockSteer.turned < 3 * RAD && absSteer.turned > 10 * RAD, `${locked.d.toFixed(1)} m, ${(more * 100).toFixed(1)} % longer (10 to 20); full lock turns it ${deg(lockSteer.turned)}° in a second locked, ${deg(absSteer.turned)}° at the limit`);
  const ice = stop(SURF.ice, { abs: true });
  report('80 to 0 on ice', ice.d >= 150 && ice.d <= 210, `${ice.d.toFixed(1)} m (150 to 210)`);

  // 3. The fastest steady circle of 30 m radius: held for 6 s within a metre of the circle
  function circle(v, R = 30, opts = {}) {
    // onto the circle at 30 km/h and up to the speed in steps, as a driver feels for the limit
    const s = Phys.create({ speed: 30 / 3.6 });
    const cx = 0, cz = R; // turning right from the origin, heading +x
    let worst = 0, t = 0, ok = true, sumV = 0, n = 0, thr = 0.3, maxBeta = 0;
    for (let i = 0; i < 120 * 16; i++) {
      const steer = circleSteer(s, cx, cz, R, 1);
      const vt = Math.min(v, 30 / 3.6 + Math.max(0, t - 2) * 0.6);
      thr = Phys.clamp(thr + (vt - s.speed) * 0.08, 0, 1);
      Phys.step(s, { steer, throttle: thr, hands: true, tc: true }, plain());
      t += DT;
      if (t > 10) {
        const e = Math.abs(Math.hypot(s.x - cx, s.z - cz) - R);
        worst = Math.max(worst, e);
        sumV += s.speed;
        n++;
        maxBeta = Math.max(maxBeta, Math.abs(s.beta));
      }
    }
    ok = worst < 1.0 && Math.abs(sumV / n - v) < 0.6;
    return { ok, worst, v: sumV / n, beta: maxBeta };
  }
  let lo = 5, hi = 25;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (circle(mid).ok) lo = mid;
    else hi = mid;
  }
  const vCircle = lo;
  const cRes = circle(vCircle);
  report('the fastest steady circle, 30 m, packed snow', vCircle * 3.6 >= 42 && vCircle * 3.6 <= 48, `${kmh(vCircle)} km/h (42 to 48), the body ${deg(cRes.beta)}° across its path`);

  // 4. The handbrake at 50 km/h with half lock: the car turns 90°
  {
    const s = Phys.create({ speed: 50 / 3.6 });
    let t = 0;
    while (Math.abs(s.psi) < Math.PI / 2 && t < 5) {
      Phys.step(s, { steer: 0.5, handbrake: true, hands: true }, plain());
      t += DT;
    }
    report('handbrake at 50 km/h, half lock: 90°', t >= 1.0 && t <= 1.4, `${t.toFixed(2)} s (1.0 to 1.4), ${kmh(s.speed)} km/h left`);
  }

  // 5. A held slide of 30° on a 30 m circle: opposite lock and the throttle. The car is set into the slide (as the
  //    hands-off case is) and then held: the steering keeps the yaw to the circle's, the throttle the slide's angle.
  {
    const R = 30, cx = 0, cz = R, target = 30 * RAD;
    const v0 = vCircle * 0.93, b0 = 30 * RAD;
    const s = Phys.create({ speed: v0 });
    s.u = v0 * Math.cos(b0);
    s.v = -v0 * Math.sin(b0); // the tail out to the left of a right-hand circle
    s.r = v0 / R;
    s.psi = b0;
    s.delta = s.align = Math.atan2(s.v + s.r * CAR.a, s.u) + 3 * RAD;
    s.w[2] = s.w[3] = (s.u * 1.25) / CAR.r;
    let t = 0, pb = b0, spun = false, sumV = 0, n = 0, worstE = 0, minB = 99, maxB = 0, thrMin = 1, thrMax = 0;
    for (let i = 0; i < 120 * 9; i++) {
      const dx = s.x - cx, dz = s.z - cz;
      const e = Math.hypot(dx, dz) - R;
      const chi = s.psi + Math.atan2(s.v, s.u);
      const err = wrap(Math.atan2(dz, dx) + Math.PI / 2 + Math.atan(e / 8) - chi);
      const rWant = s.speed / R + err * 0.8;
      const fs = Phys.clamp(err * 0.5 + (rWant - s.r) * 2 + Math.atan(CAR.L / R) * 0.3, -14 * RAD, 9 * RAD);
      const steer = Phys.clamp((s.align + fs) / CAR.steerMax, -1, 1);
      const b = Math.abs(s.beta);
      const db = (b - pb) / DT;
      pb = b;
      const throttle = Phys.clamp(0.5 + (target - b) * 3 - db * 1.5, 0, 1);
      Phys.step(s, { steer, throttle, hands: true }, plain());
      t += DT;
      if (b > 80 * RAD || s.u < 0) spun = true;
      if (t > 3 && t < 8) {
        sumV += s.speed;
        n++;
        minB = Math.min(minB, b);
        maxB = Math.max(maxB, b);
        worstE = Math.max(worstE, Math.abs(e));
        thrMin = Math.min(thrMin, throttle);
        thrMax = Math.max(thrMax, throttle);
      }
    }
    const v = sumV / n, slower = 1 - v / vCircle;
    const holds = !spun && minB > 22 * RAD && maxB < 38 * RAD && worstE < 3;
    report('a held slide of 30° on a 30 m circle, 5 s', holds && slower >= 0.04 && slower <= 0.09, `${deg(minB)}° to ${deg(maxB)}° for 5 s, within ${worstE.toFixed(1)} m of the circle, throttle ${(thrMin * 100).toFixed(0)} to ${(thrMax * 100).toFixed(0)} %, ${kmh(v)} km/h, ${(slower * 100).toFixed(1)} % slower (4 to 9)`);
  }

  // 6. Hands off in a slide of 20° at 60 km/h: the slide falls under 5° within 2.5 s, swinging no more than 8° past
  {
    const v = 60 / 3.6, b = 20 * RAD;
    const s = Phys.create({ speed: v });
    s.u = v * Math.cos(b);
    s.v = -v * Math.sin(b); // sliding left: the tail out to the right
    s.r = 0.25;
    s.delta = -10 * RAD;
    let t = 0, under = null, past = 0;
    for (let i = 0; i < 120 * 4; i++) {
      Phys.step(s, { hands: false, throttle: 0.25 }, plain());
      t += DT;
      if (under == null && Math.abs(s.beta) < 5 * RAD) under = t;
      if (s.beta > 0) past = Math.max(past, s.beta);
    }
    report('hands off in a 20° slide at 60 km/h', under != null && under <= 2.5 && past < 8 * RAD, `under 5° after ${under == null ? '—' : under.toFixed(2)} s (2.5), ${deg(past)}° the other way (8)`);
  }

  // 7. A lane change over an ice patch of 10 m at 80 km/h: off the ice 6° to 15° out of line; caught with opposite
  //    lock, in the bank (3.5 m to the side) without
  {
    const iceAt = (x) => x > 40 && x < 50;
    const world = { surface: (x) => (iceAt(x) ? SURF.ice : SURF.packed) };
    function lane(catchIt) {
      const s = Phys.create({ speed: 80 / 3.6 });
      let t = 0, off = null, maxSide = 0;
      for (let i = 0; i < 120 * 6; i++) {
        let steer = 0, hands = true;
        // the lane change: the wheel to the left as the car comes onto the ice, back as it leaves it
        if (s.x > 32 && s.x < 44) steer = -0.32;
        else if (s.x >= 44 && s.x < 52) steer = 0.1;
        else if (s.x >= 52 && catchIt) {
          // opposite lock: the front wheels where they would roll, and the car brought back to the road's line
          const chi = s.psi + Math.atan2(s.v, s.u);
          const want = -Math.atan((s.z + 3.5) / 25);
          steer = Phys.clamp((s.align + Phys.clamp(wrap(want - chi) * 1.5, -8 * RAD, 8 * RAD)) / CAR.steerMax, -1, 1);
        }
        Phys.step(s, { steer, hands, throttle: 0.35 }, world);
        t += DT;
        if (off == null && s.x > 50) off = Math.abs(s.psi);
        if (s.x > 50) maxSide = Math.max(maxSide, Math.abs(s.z + 3.5));
      }
      return { off, maxSide };
    }
    const caught = lane(true), loose = lane(false);
    report('a lane change over 10 m of ice at 80 km/h', caught.off >= 6 * RAD && caught.off <= 15 * RAD && caught.maxSide < 3.5 && loose.maxSide > 3.5, `off the ice ${deg(caught.off)}° out of line (6 to 15); caught: ${caught.maxSide.toFixed(1)} m from the new lane; without: ${loose.maxSide.toFixed(1)} m (in the bank past 3.5)`);
  }

  // 8. Top speed on packed snow
  {
    const s = Phys.create({ speed: 25 });
    for (let i = 0; i < 120 * 90; i++) Phys.step(s, { throttle: 1, tc: true }, plain());
    report('top speed on packed snow', s.speed * 3.6 >= 105 && s.speed * 3.6 <= 115, `${kmh(s.speed)} km/h (105 to 115), ${s.rpm.toFixed(0)} rpm in ${s.gear}`);
    const b = Phys.create({ speed: 25 });
    for (let i = 0; i < 120 * 90; i++) Phys.step(b, { throttle: 1, tc: true }, plain(SURF.bare));
    console.log(`      (on a bare road ${kmh(b.speed)} km/h)`);
  }
  console.log('');
}

if (only !== 'car' && Town) {
  // ---------- 5.2 the route, driven by the scripted driver without traffic ----------
  // Under choice A (the route as the user drew it, the clocks set from the run) the time windows are relative to the
  // normal clock: the driver beats it by 6 to 10 s, as the plan's 1:20–1:24 beat its 1:30. See DRIVE.md's History.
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
  report('the driver beats the normal clock by 6 to 10 s', clock - main.t >= 6 && clock - main.t <= 10, `${(clock - main.t).toFixed(1)} s under ${mmss(clock)}`);
  report('top speed on Karl Johans gate', (main.secTop[2] || 0) * 3.6 >= 95 && (main.secTop[2] || 0) * 3.6 <= 110, `${kmh(main.secTop[2] || 0)} km/h (95 to 110)`);
  report('the slowest turn: the hairpin into Parkveien', main.minTurnV[8] * 3.6 >= 25 && main.minTurnV[8] * 3.6 <= 35, `${kmh(main.minTurnV[8])} km/h (25 to 35)`);
  // moved under A: the route's uphill straights are shorter than the 1952 ones and the car is the 5.1 car
  report('top speed on Welhavens gate', (main.secTop[7] || 0) * 3.6 >= 70 && (main.secTop[7] || 0) * 3.6 <= 90, `${kmh(main.secTop[7] || 0)} km/h (70 to 90, moved from 80 to 95)`);
  const avg = (T.finish / main.t) * 3.6;
  report('the average', avg >= 50 && avg <= 60, `${avg.toFixed(1)} km/h (50 to 60, moved from 62 to 70)`);
  report('time sliding past 10°', main.slideT >= 5 && main.slideT <= 25, `${main.slideT.toFixed(1)} s (5 to 25 for the driver, moved from 12; a player slides more)`);
  report('the driver touches nothing', main.hits === 0, `${main.hits} touches`);
  for (const sc of ['ring', 'yard']) {
    const r = drive(sc);
    const gain = main.t - r.t;
    report(`the shortcut "${sc}" gains 1.5 to 3.5 s`, r.hits === 0 && gain >= 1.5 && gain <= 3.5, `${gain.toFixed(2)} s, ${r.hits} touches`);
  }
  console.log('');

  if (Traffic) {
    // ---------- 5.2 with the traffic (section 6): twenty seeds on normal ----------
    console.log('5.2 the route with the traffic, the scripted driver on normal, seeds 1 to 20');
    const times = [];
    let touches = 0, people = 0, stuck = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const run = new Town.Run(T, { driver: {}, seed });
      while (run.state === 'run' && run.t < 240) run.step({});
      if (run.state === 'run') stuck++;
      times.push(run.t);
      touches += run.hits;
      people += run.traffic.people;
    }
    const lo = Math.min(...times), hi = Math.max(...times);
    report('every seed finishes (no jam that cannot be passed)', stuck === 0, `${20 - stuck} of 20`);
    report('the driver beats the normal clock by 4 to 8 s, every seed', clock - hi >= 4 && clock - lo <= 8, `${(clock - hi).toFixed(1)} to ${(clock - lo).toFixed(1)} s under (${mmss(lo)} to ${mmss(hi)})`);
    report('the times within 2.5 s of each other', hi - lo <= 2.5, `${(hi - lo).toFixed(2)} s`);
    report('the driver touches nothing and nobody', touches === 0 && people === 0, `${touches} touches, ${people} people`);
    console.log('');
  }
}

console.log(failed ? `\n${failed} outside the window` : '\nevery figure inside its window');
process.exit(failed ? 1 : 0);
