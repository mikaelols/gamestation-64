// Vikersund GP mods: speed skating at Bislett, Oslo 1952. The simulation, pure numbers (no DOM, no three.js, no vgp),
// also loadable in Node (vikersund-gp/skate/check.mjs). See vikersund-gp/SKATING.md, section 3.
//
// The oval: 400 m a lap, measured along the track. Phase 0 is the finish line at the end of the home straight; then
// turn 1 (0..100 m), the back straight where the lanes cross (100..200), turn 2 (200..300), the home straight (300..400).
// A race of D metres starts at phase (400 − D mod 400) mod 400, so every race ends on the finish line.
// The skater: speed v (m/s); a stroke (L or R, alternating) adds speed when it comes on the beat; the body leans in
// the turns. Fixed step 1/120 s, deterministic: the same inputs give the same race.
(function () {
  'use strict';
  const LAP = 400;
  const TURN_R = { inner: 26, outer: 30 }; // centre of each lane in the turns, m
  const G = 9.81;

  const C = {
    air: 0.0026, // ½ ρ CdA / m: 1.2 kg/m³, 0.32 m² (upright 1952 style, wool), 74 kg
    mu: 0.0052, // ice friction, hard natural ice
    gain: 0.575, // speed a perfect cruising stroke adds from a standstill, m/s (tuned: check.mjs tune)
    vmax: 18, // where a stroke adds nothing more, m/s
    beat: 0.86, // the leg's rhythm at cruising speed, s a stroke
    beatSprint: 0.75, // with the arms swinging (Shift), s a stroke
    sprintGain: 2.2, // a sprint stroke against a cruising one
    window: 0.2, // share of the beat that still counts as on it (Gaussian width)
    tank: 72, // seconds of full sprint the legs hold
    startBoost: 1.65, // the first strokes off the line (running steps)
    startRun: 28, // m of running start
    slip: 0.35, // m/s lost by a slip (same foot twice, or far off the beat)
    // the turns
    band: 4, // degrees of lean either side of the right lean that cost nothing
    drift: 0.16, // m/s outward per degree too little
    bank: 1.35, // m from the lane's centre to the snowbank
    bankKeep: 0.88, // speed kept by a bump into the snowbank
    edge: 6, // degrees too much before the inside edge bites
    edgeTime: 0.35, // s over that before a stumble
    stumble: 0.86, // speed kept in a stumble
    leanRate: 30, // degrees a second with ↑ / ↓
  };
  const DIST = {
    500: { laps: 1.25, or: 43.1, wr: 41.8, gold: 43.2 },
    1500: { laps: 3.75, or: 137.6, wr: 133.8, gold: 140.4 },
    5000: { laps: 12.5, or: 499.6, wr: 487.3, gold: 490.6 },
    10000: { laps: 25, or: 1044.3, wr: 992.6, gold: 1005.8 },
  };
  const startPhase = (D) => (LAP - (D % LAP)) % LAP;
  /** where on the lap: { seg: 'turn1' | 'back' | 'turn2' | 'home', phase, turn: true/false } */
  function where(D, s) {
    const phase = (((startPhase(D) + s) % LAP) + LAP) % LAP;
    const seg = phase < 100 ? 'turn1' : phase < 200 ? 'back' : phase < 300 ? 'turn2' : 'home';
    return { phase, seg, turn: seg === 'turn1' || seg === 'turn2' };
  }
  /** Soft ice on Feb 19 (+1 °C): friction grows over the day's pairs. frac 0 the first pair, 1 the last. */
  const iceFactor = (D, frac) => (D === 10000 ? 1 + 0.7 * Math.max(0, Math.min(1, frac)) : 1);
  /** the lean the turn needs, degrees */
  const needLean = (v, lane) => (Math.atan((v * v) / (TURN_R[lane] * G)) * 180) / Math.PI;

  function create({ D = 500, lane = 'inner', ice = 1 } = {}) {
    return { D, lane, ice, s: 0, v: 0, t: 0, started: false, done: false, finish: null, lastFoot: null, sinceStroke: 9, tank: 1, lean: 0, off: 0, edgeT: 0, laps: [], lapStart: 0, crossedLap: 0, q: 0, slips: 0, stumbles: 0, inBank: false, sprint: false, events: [] };
  }

  /** One step. input: { stroke: 'L' | 'R' | null (a new press this step), sprint, leanUp, leanDown } */
  function step(st, input, h = 1 / 120) {
    if (!st.started || st.done) return st;
    const ev = st.events;
    const w = where(st.D, st.s);
    st.sprint = !!input.sprint && st.tank > 0.02;
    const running = st.s < C.startRun;
    const beat = running ? 0.42 : st.sprint ? C.beatSprint : C.beat;
    st.sinceStroke += h;
    if (input.stroke) {
      const same = input.stroke === st.lastFoot;
      const off = (st.sinceStroke - beat) / (C.window * beat);
      // early is worse than late: a rushed stroke slips
      let q = st.lastFoot == null ? 1 : Math.exp(-off * off * (off < 0 ? 1.6 : 0.7));
      if (same) q = 0;
      st.q = q;
      if (q < 0.3) {
        st.v = Math.max(0, st.v - C.slip * (1 - q));
        st.tank = Math.max(0, st.tank - 0.004);
        st.slips++;
        ev.push({ type: 'slip', same, t: st.t });
      } else {
        const tired = 0.72 + 0.28 * Math.min(1, st.tank / 0.25);
        const k = (running ? C.startBoost : 1) * (st.sprint ? C.sprintGain : 1) * tired;
        st.v += C.gain * q * k * Math.max(0, 1 - st.v / C.vmax);
        ev.push({ type: 'stroke', foot: input.stroke, q, t: st.t });
      }
      st.lastFoot = input.stroke;
      st.sinceStroke = 0;
    }
    if (st.sprint) st.tank = Math.max(0, st.tank - h / C.tank);
    // the turns: lean against what the turn needs
    const lr = C.leanRate * h;
    if (input.leanUp) st.lean = Math.min(45, st.lean + lr);
    if (input.leanDown) st.lean = Math.max(0, st.lean - lr);
    let drag = C.air * st.v * st.v + C.mu * G * st.ice;
    if (w.turn) {
      const need = needLean(st.v, st.lane);
      const err = need - st.lean;
      if (err > C.band) st.off = Math.min(C.bank + 0.6, st.off + (err - C.band) * C.drift * h);
      if (-err > C.edge) {
        st.edgeT += h;
        if (st.edgeT > C.edgeTime) {
          st.v *= C.stumble;
          st.lean = Math.max(0, need - 6);
          st.edgeT = 0;
          st.stumbles++;
          ev.push({ type: 'edge', t: st.t });
        }
      } else st.edgeT = Math.max(0, st.edgeT - h);
    } else {
      st.off = Math.max(0, st.off - 0.6 * h);
      if (!input.leanUp) st.lean = Math.max(0, st.lean - 40 * h);
      st.edgeT = 0;
    }
    // into the snowbank: a bump that costs speed and throws the skater back into his lane
    const inBank = st.off > C.bank;
    if (inBank) {
      ev.push({ type: 'bank', t: st.t });
      st.v *= C.bankKeep;
      st.off = C.bank * 0.6;
      st.banks = (st.banks || 0) + 1;
    }
    st.inBank = inBank;
    // wide in a turn: the longer way round costs its share of the speed
    if (w.turn && st.off > 0) drag += (st.off / TURN_R[st.lane]) * st.v * 0.5;
    const v0 = st.v;
    st.v = Math.max(0, st.v - drag * h);
    const ds = ((v0 + st.v) / 2) * h;
    const remain = st.D - st.s;
    if (ds >= remain) {
      // the finish, placed inside the step
      st.finish = st.t + h * (remain / ds);
      st.s = st.D;
      st.t = st.finish;
      st.done = true;
      lapMark(st, st.finish);
      return st;
    }
    const before = where(st.D, st.s).phase;
    st.s += ds;
    st.t += h;
    const after = where(st.D, st.s).phase;
    if (after < before) lapMark(st, st.t - h * (after / ds));
    if (before < 100 + 0 && after >= 100) ev.push({ type: 'crossStart', t: st.t });
    if (before < 200 && after >= 200) {
      st.lane = st.lane === 'inner' ? 'outer' : 'inner';
      ev.push({ type: 'cross', lane: st.lane, t: st.t });
    }
    if (st.D > 500 && st.D - st.s <= LAP && !st.bell) {
      st.bell = true;
      ev.push({ type: 'bell', t: st.t });
    }
    return st;
  }
  function lapMark(st, t) {
    st.laps.push(t - st.lapStart);
    st.lapStart = t;
    st.events.push({ type: 'lap', time: st.laps[st.laps.length - 1], s: st.s, t });
  }

  /** the gold schedule: the benchmark's time at s metres (a start of 4 s to full pace, then even) */
  function goldAt(D, s, T = DIST[D].gold) {
    const a = 3.2;
    // D / v + v / (2a) = T
    const v = (T - Math.sqrt(T * T - (2 * D) / a)) * a;
    const run = (v * v) / (2 * a);
    return s <= run ? Math.sqrt((2 * s) / a) : v / a + (s - run) / v;
  }
  /** An opponent who skates a time of T: kinematic, the same shape as the gold schedule. Returns s at time t. */
  function paceAt(D, T, t, ice = 1) {
    const a = 3.2;
    const TT = T * ice;
    const v = (TT - Math.sqrt(TT * TT - (2 * D) / a)) * a;
    const tr = v / a;
    return Math.min(D, t <= tr ? 0.5 * a * t * t : (v * v) / (2 * a) + v * (t - tr));
  }
  /** how much slower soft ice makes a skater, as a factor on time (from the simulation, check.mjs) */
  const iceTime = (D, frac) => 1 + (0.044 * (iceFactor(D, frac) - 1)) / 0.7;

  /** The scripted skater for the check: on the beat, sprinting when the tank allows the rest of the race. */
  function driver(st, opt = {}) {
    const jitter = opt.jitter || 0;
    const w = where(st.D, st.s);
    const running = st.s < C.startRun;
    const left = st.D - st.s;
    // once the finish is within what the tank holds, sprint to the line (kept, so it does not flicker)
    if (opt.sprint !== 'never' && !st.drvSprint && left / Math.max(st.v * 1.12, 1) < st.tank * C.tank) st.drvSprint = true;
    const sprint = !!st.drvSprint && st.tank > 0.02;
    const want = running ? 0.42 : sprint ? C.beatSprint : C.beat;
    const need = needLean(st.v, st.lane) + (opt.leanErr || 0);
    // lean in a few metres before the turn, as a skater does
    const soon = w.turn || (w.phase > 390 || (w.phase > 190 && w.phase < 200));
    return {
      stroke: st.sinceStroke >= want + jitter ? (st.lastFoot === 'L' ? 'R' : 'L') : null,
      sprint,
      leanUp: soon && st.lean < need - 0.5,
      leanDown: soon && st.lean > need + 0.5,
    };
  }

  const api = { LAP, TURN_R, C, DIST, where, startPhase, iceFactor, iceTime, needLean, create, step, goldAt, paceAt, driver };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SkatePhysics = api;
})();
