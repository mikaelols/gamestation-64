// Vikersund GP mods: speed skating at Bislett, Oslo 1952. The simulation, pure numbers (no DOM, no three.js, no vgp),
// also loadable in Node (vikersund-gp/skate/check.mjs). See vikersund-gp/SKATING.md, section 3.
//
// The oval: 400 m a lap, measured along the track. Phase 0 is the finish line at the end of the home straight; then
// turn 1 (0..100 m), the back straight where the lanes cross (100..200), turn 2 (200..300), the home straight (300..400).
// A race of D metres starts at phase (400 − D mod 400) mod 400, so every race ends on the finish line.
// The skater: speed v (m/s). The strokes come as markers on a beat (L, R, L, … ; 0.42 s on the running start, 0.75 s
// sprinting, 0.86 s cruising): a press on the marker's side as it is due adds speed by how close it came (Perfect, Good),
// a press far off, on the wrong side, or no press at all is a Miss and costs speed. The body leans into the turns by
// itself; Misses in a turn let him drift out towards the snowbank. The running start's markers (the first C.oneKey) are
// pressed with one key, Space (stroke 'S'): any press counts as the marker's own foot, his feet alternating by
// themselves; from the next marker on, the left and the right key, and Space does nothing. Fixed step 1/120 s,
// deterministic.
(function () {
  'use strict';
  const LAP = 400;
  const TURN_R = { inner: 26, outer: 30 }; // centre of each lane in the turns, m
  const G = 9.81;

  const C = {
    air: 0.0026, // ½ ρ CdA / m: 1.2 kg/m³, 0.32 m² (upright 1952 style, wool), 74 kg
    mu: 0.0052, // ice friction, hard natural ice
    gain: 0.5627, // speed a perfect cruising stroke adds from a standstill, m/s (tuned: check.mjs tune; 0.563 before the wider window)
    vmax: 18, // where a stroke adds nothing more, m/s
    beat: 0.86, // the leg's rhythm at cruising speed, s a stroke
    beatSprint: 0.75, // with the arms swinging (Shift), s a stroke
    sprintGain: 2.2, // a sprint stroke against a cruising one
    window: 0.32, // share of the beat that still counts as on it (Gaussian width; 0.25 until the owner asked for easier)
    perfect: 0.8, // stroke quality from which a press is Perfect (Good from 0.3, under that a Miss)
    good: 0.3,
    floor: 0.68, // a stroke pushes floor + (1 − floor) · q of a Perfect one (0.6 until made easier: a Good costs less)
    ahead: 3, // beats a marker takes to slide from the centre to its ring (so three are on their way)
    tank: 72, // seconds of full sprint the legs hold
    startBoost: 1.85, // the first strokes off the line (running steps)
    startRun: 28, // m of running start (the start's push, startBoost)
    oneKey: 12, // the running start's markers, pressed with one key (Space); the quick beat lasts until the last is due
    quickTail: 0.2, // at most this many beats of the quick beat past the last one-key marker (a clean start reaches startRun first)
    slip: 0.012, // share of the speed lost by a Miss (the push slips: off the beat, the wrong side, or no press)
    // the turns: he leans by himself; a Miss in a turn loses the edge's grip and he drifts out
    leanRate: 40, // degrees a second the body follows the lean the turn needs
    missDrift: 0.55, // m outward for a Miss in a turn (at full speed)
    hold: 0.12, // m back in for a good stroke in a turn
    driftRate: 1.2, // m/s the drift plays out at
    bank: 1.35, // m from the lane's centre to the snowbank
    bankKeep: 0.88, // speed kept by a bump into the snowbank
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
    // beat: the rhythm's clock in beats since the shot; marker k (1, 2, …; odd left, even right) is due at beat
    // C.ahead + k − 1, so the first leaves the centre at the shot. next: the first marker not yet pressed or passed.
    return { D, lane, ice, s: 0, v: 0, t: 0, started: false, done: false, finish: null, lastFoot: null, sinceStroke: 9, tank: 1, lean: 0, off: 0, push: 0, laps: [], lapStart: 0, crossedLap: 0, q: 0, beat: 0, next: 1, pushed: false, perfects: 0, goods: 0, misses: 0, slips: 0, stumbles: 0, banks: 0, inBank: false, sprint: false, events: [] };
  }

  /** the marker k: its side, the beat it is due at, and one: true for the running start's, pressed with any key */
  const marker = (k) => ({ k, foot: k % 2 ? 'L' : 'R', due: C.ahead + k - 1, one: k <= C.oneKey });
  /** the stroke quality of a press `off` beats from the marker (early is worse than late: a rushed push slips) */
  const quality = (off) => {
    const x = off / C.window;
    return Math.exp(-x * x * (x < 0 ? 1.6 : 0.7));
  };
  const rating = (q) => (q >= C.perfect ? 'perfect' : q >= C.good ? 'good' : 'miss');
  /** the beat now, s a stroke: the running start's quick beat for its first startRun metres, but no further than just
   * past its last one-key marker (C.oneKey), so even after a slow start the first left-and-right marker comes on
   * (nearly all) the cruise's beat */
  const beatOf = (st) => (st.s < C.startRun && st.beat < C.ahead + C.oneKey - 1 + C.quickTail ? 0.42 : st.sprint ? C.beatSprint : C.beat);

  /** One step. input: { stroke: 'L' | 'R' | 'S' | null (a new press this step; 'S' is Space), sprint } */
  function step(st, input, h = 1 / 120) {
    if (!st.started || st.done) return st;
    const ev = st.events;
    const w = where(st.D, st.s);
    st.sprint = !!input.sprint && st.tank > 0.02;
    const running = st.s < C.startRun;
    const beat = beatOf(st);
    const tired = 0.72 + 0.28 * Math.min(1, st.tank / 0.25);
    const k = (running ? C.startBoost : 1) * (st.sprint ? C.sprintGain : 1) * tired;
    // a stroke's push by its quality: a Perfect pushes fully, a Good press a little less (0.78 to 0.94)
    const push = (q) => (st.v += C.gain * (C.floor + (1 - C.floor) * q) * k * Math.max(0, 1 - st.v / C.vmax));
    const slip = (q) => {
      st.v *= 1 - C.slip * (1 - q);
      st.tank = Math.max(0, st.tank - 0.004);
    };
    // the shot: he springs off the line by himself; the first marker leaves the centre now
    if (!st.pushed) {
      st.pushed = true;
      push(1);
      ev.push({ type: 'push', t: st.t });
    }
    st.sinceStroke += h;
    st.beat += h / beat;
    const turnMiss = () => {
      if (w.turn) st.push += C.missDrift * Math.min(1, st.v / 10);
    };
    // a marker that passed its ring unpressed: a Miss, and the next one still comes on the beat
    for (let m = marker(st.next); st.beat > m.due + 0.5; m = marker(++st.next)) {
      slip(0);
      st.misses++;
      st.slips++;
      st.q = 0;
      st.lastFoot = m.foot;
      st.sinceStroke = 0;
      turnMiss();
      ev.push({ type: 'miss', k: m.k, foot: m.foot, press: null, t: st.t });
    }
    // Space counts only for the running start's markers; after them it does nothing
    if (input.stroke && (input.stroke !== 'S' || marker(st.next).one)) {
      const m = marker(st.next);
      const off = st.beat - m.due;
      // a press counts for the marker that is due from half a beat before it; earlier ones (between markers) do nothing
      if (off >= -0.5) {
        // a running start's marker takes any key as its own foot
        const right = m.one || input.stroke === m.foot;
        const q = right ? quality(off) : 0;
        const r = rating(q);
        st.q = q;
        st.next++;
        if (r === 'miss') {
          slip(q);
          st.misses++;
          st.slips++;
          turnMiss();
        } else {
          push(q);
          if (r === 'perfect') st.perfects++;
          else st.goods++;
          if (w.turn) st.push -= C.hold;
        }
        ev.push({ type: r === 'miss' ? 'miss' : 'stroke', k: m.k, foot: m.foot, press: input.stroke, q, rating: r, wrong: !right, off, t: st.t });
        st.lastFoot = m.foot;
        st.sinceStroke = 0;
      }
    }
    if (st.sprint) st.tank = Math.max(0, st.tank - h / C.tank);
    // the lean: he follows what the turn needs (a few metres early, as a skater does), upright on the straights
    const soon = w.turn || w.phase > 390 || (w.phase > 190 && w.phase < 200);
    const want = soon ? needLean(st.v, st.lane) : 0;
    const lr = C.leanRate * h;
    st.lean += Math.max(-lr, Math.min(lr, want - st.lean));
    let drag = C.air * st.v * st.v + C.mu * G * st.ice;
    if (w.turn) {
      // the drift a Miss started plays out; good strokes hold him back in towards his line
      const dd = Math.max(-C.driftRate * h, Math.min(C.driftRate * h, st.push));
      st.push -= dd;
      st.off = Math.max(0, Math.min(C.bank + 0.6, st.off + dd));
      if (st.off === 0 && st.push < 0) st.push = 0;
    } else {
      st.push = 0;
      st.off = Math.max(0, st.off - 0.6 * h);
    }
    // into the snowbank: a bump that costs speed and throws the skater back into his lane
    const inBank = st.off > C.bank;
    if (inBank) {
      ev.push({ type: 'bank', t: st.t });
      st.v *= C.bankKeep;
      st.off = C.bank * 0.3;
      st.push = 0;
      st.banks++;
    }
    st.inBank = inBank;
    // wide in a turn: the longer way round costs its share of the speed
    if (w.turn && st.off > 0) drag += (st.off / TURN_R[st.lane]) * st.v * 0.15;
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

  /** The scripted skater for the check: presses each marker as it is due, sprinting when the tank allows the rest of
   * the race. opt.skip(marker, st) -> true leaves that marker unpressed; opt.late adds beats to every press; opt.space
   * presses Space for the running start's markers (and opt.space 'all' for every marker). */
  function driver(st, opt = {}) {
    const left = st.D - st.s;
    // once the finish is within what the tank holds, sprint to the line (kept, so it does not flicker)
    if (opt.sprint !== 'never' && !st.drvSprint && left / Math.max(st.v * 1.12, 1) < st.tank * C.tank) st.drvSprint = true;
    const sprint = !!st.drvSprint && st.tank > 0.02;
    const m = marker(st.next);
    const press = st.beat >= m.due + (opt.late || 0) && !(opt.skip && opt.skip(m, st));
    const key = opt.space === 'all' || (opt.space && m.one) ? 'S' : opt.wrong && opt.wrong(m, st) ? (m.foot === 'L' ? 'R' : 'L') : m.foot;
    return { stroke: press ? key : null, sprint };
  }

  const api = { LAP, TURN_R, C, DIST, where, startPhase, iceFactor, iceTime, needLean, marker, quality, rating, beatOf, create, step, goldAt, paceAt, driver };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SkatePhysics = api;
})();
