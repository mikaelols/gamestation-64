// The edge assist under a person's hands: the player holds left, right or nothing (and Space to skid); the driver's
// planner, kept to that side, sets the edge. The "person" here presses what the free planner would, `react` s late,
// and gets the side wrong now and then.
import { loadAlpine } from './load.mjs';
export const { Phys, Course } = loadAlpine();
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export function person(course, kit, P = {}, opts = {}) {
  seed = P.seed || 1;
  const race = new Course.Race(course, kit, opts);
  const free = new Course.Driver(course, kit, {});
  const helped = new Course.Driver(course, kit, P.driver || {});
  const react = P.react ?? 0.2, th = P.th ?? 0.2;
  const q = [];
  let hands = { side: 0, skid: false }, k = 0, key = 0;
  const mix = (P.driver || {}).mix ?? 1;
  // the downhill's pre-jump: P.prejumps says at which crests he does it (1) and where he forgets (0); all, if not given
  const crests = course.hill.crests || [];
  const preAt = (x) => { const i = crests.findIndex((c) => x < c.to + 2); return i < 0 || !P.prejumps ? 1 : P.prejumps[i] ?? 1; };
  while ((race.state === 'start' || race.state === 'run') && k++ < 400 / race.dt) {
    const p = race.phys;
    const f = free.input(race);
    if (race.state === 'start' || (race.pushes < 3 && p.x < 15)) { race.step(f); continue; }
    // what he would press now; it reaches his hands `react` s later, a little early or late
    const want = { at: race.t + react + (rnd() - 0.5) * (P.jitter ?? 0.1), side: Math.abs(f.steer) < th ? 0 : Math.sign(f.steer), skid: !!f.action && rnd() < (P.skidUse ?? 0.6) };
    if (!q.length || q[q.length - 1].side !== want.side || q[q.length - 1].skid !== want.skid) q.push(want);
    while (q.length && q[0].at <= race.t) hands = q.shift();
    helped.hands = hands;
    const h = helped.input(race);
    // the hand's own edge, ramped as the keys are in alpine.js; the assist's share is `mix`
    const up = hands.side !== 0 && Math.sign(hands.side) === Math.sign(key || hands.side), rate = (up ? 4 : 1 / 0.15) * race.dt;
    key += Math.max(-rate, Math.min(rate, hands.side - key));
    h.steer = key + (h.steer - key) * mix;
    race.step({ steer: h.steer, tuck: f.tuck && hands.side === 0, action: h.action, weight: P.ownWeight ? 0 : h.weight, prejump: !!f.prejump && !!preAt(p.x) });
  }
  return race;
}
if (process.argv[1].endsWith('assist.mjs')) {
  // every course of the Games, with the game's own assist settings: a quick hand (0.1 s late) and a slower one (0.2 s)
  const only = process.argv[2];
  for (const [v, d, kit, runs] of [['hafjell', 'sl', 'sl1994', 2], ['rodkleiva', 'sl', 'sl1952', 2], ['hafjell', 'gs', 'gs1994', 2], ['norefjell', 'gs', 'gs1952', 1], ['norefjell', 'dh', 'dh1952', 1]]) {
    if (only && only !== v + d) continue;
    for (let run = 1; run <= runs; run++) {
      const c = Course.course(v, d, run), ref = Course.reference(v, d, run, kit);
      const driver = Course.ASSIST[kit] || Course.ASSIST[d];
      for (const react of [0.1, 0.2]) {
        const ts = [], why = {};
        for (let s = 1; s <= 6; s++) { const r = person(c, kit, { react, seed: s * 7919, driver }, { straddle: 0.15, help: 0.6, zone: 1.25 }); if (r.state === 'finished') ts.push(r.time); else why[r.why] = (why[r.why] || 0) + 1; }
        ts.sort((a, b) => a - b);
        console.log(`${v} ${d} run ${run}, hand ${react} s late: ${ts.length}/6 finish${ts.length ? `, best ${ts[0].toFixed(1)} s (${(ts[0] / ref).toFixed(2)}× the driver), median ${ts[ts.length >> 1].toFixed(1)} s (${(ts[ts.length >> 1] / ref).toFixed(2)}×)` : ''} ${JSON.stringify(why)}`);
      }
    }
  }
}
