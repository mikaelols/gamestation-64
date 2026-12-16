// Vikersund GP mods: the bobsleigh, pure numbers (no DOM, no three.js, no vgp), also loadable in Node
// (vikersund-gp/bob/check.mjs). See vikersund-gp/BOBSLEIGH.md, sections 3 and 4. The track is mods/bob-track.js.
//
// The sled is a point on the track's surface: s (along the centre line), u (across the surface from the middle, + to
// the left), v (speed along its path), w (speed across). Along: gravity on the slope, the runners' friction times the
// load (so a sled pressed into a bank pays for it), the air, the scrub of the runners' side force, the brake, and the
// height on the wall (paid for on the way up and given back on the way down: the slingshot). Across: the curve throws
// it out, the bank's slope pulls it back, the runners damp it, and the wheel adds what the pilot asks, up to the
// runners' grip. Progress is v / (1 − κ·x): the outside of a curve is the long way round. Rough snow rattles it, from
// the place on the track (no Math.random). Fixed step of 1/120 s, deterministic.
//
// The tip number T (the dial) is the larger of how near the rim it is (0 at 70 % of a bank, 1 at the rim) and how much
// side force the runners carry against the sled's track; T over 1 for 0.25 s is the accident (1924: over the bank and
// into the forest; 1952 and 1994: over on its side). The walls of the straights are hit, not climbed: a scrape, or
// over on its side if hit too hard.
(function () {
  'use strict';
  const G = 9.81;
  const DT = 1 / 120;
  const RHO_AIR = 1.2;

  // ---------- the presets (vikersund-gp/BOBSLEIGH.md 3.4) ----------
  const PRESETS = {
    bob1924: {
      id: 'bob1924',
      era: 1924,
      mass: 190 + 5 * 78,
      cda: 0.65, // five men, upright, one behind the other (1.0 in the plan's first numbers)
      mu: 0.015, // runners on the groove (the iced track; 0.036 in the plan's first numbers)
      muOff: 0.012, // added off the groove
      muRim: 2, // in the top 0.4 m of a bank the snow is soft
      scrub: 0.06, // μs: the share of the runners' side force that is lost along
      lock: 1.6, // s, lock to lock
      play: 0.08, // the wheel's dead zone (ropes would be about 0.2)
      grip: 6, // m/s², the most side force the runners give
      damp: 2, // 1/s, the runners against sliding across
      rattle: 1,
      brake: 5, // m/s², after brakeRise
      brakeRise: 0.2,
      bob: 0.56, // m/s a Perfect beat adds at a standstill
      vBob: 25, // m/s where a beat adds nothing
      bobBeat: 0.7, // s between the pilot's calls
      rimFrom: 0.5, // the share of a bank's height where the dial's black begins (T = 0 there, 1 at the rim)
      tipK: 1.3, // side force over load that tips the sled (track 0.72 m, five men's weight high)
      wCrash: 4.2, // m/s across into a straight's wall turns it over
      tooHigh: 'over', // over the bank and into the forest
      brakeAfterOnly: false,
      // the start: the starter's hook, the brakeman's push, his vault on (4.1)
      start: { strides: 8, stride: 0.46, lead: 0.5, perfect: 0.42, good: 0.28, miss: 0.17, load: 0.3, loadWin: 0.13, stumble: 0.9, wobble: 0.7 },
    },
    bob1952: {
      id: 'bob1952',
      era: 1952,
      mass: 230 + 4 * 95,
      cda: 0.7,
      mu: 0.02,
      muOff: 0.01,
      muRim: 1.6,
      scrub: 0.05,
      lock: 1.1,
      play: 0.04,
      grip: 7,
      damp: 2,
      rattle: 0.45,
      brake: 3.2,
      brakeRise: 0.2,
      bob: 0.14,
      vBob: 20,
      bobBeat: 0.7,
      rimFrom: 0.6,
      tipK: 0.7,
      wCrash: 4.5,
      tooHigh: 'overturn',
      brakeAfterOnly: false,
      start: { strides: 10, stride: 0.42, lead: 0.5, perfect: 0.5, good: 0.32, miss: 0.1, load: 0.3, loadWin: 0.12, stumble: 0.9, wobble: 0.6 },
    },
    bob1994: {
      id: 'bob1994',
      era: 1994,
      mass: 630,
      cda: 0.34,
      mu: 0.011,
      muOff: 0.004,
      muRim: 1.3,
      scrub: 0.045,
      scrubAlways: true, // any input scrubs
      lock: 0.45,
      play: 0,
      grip: 11,
      damp: 2.5,
      rattle: 0,
      brake: 0,
      brakeRise: 0.2,
      bob: 0,
      vBob: 0,
      bobBeat: 0.7,
      rimFrom: 0.6,
      tipK: 0.65,
      wCrash: 5,
      tooHigh: 'overturn',
      brakeAfterOnly: true,
      start: { strides: 14, stride: 0.33, lead: 0.4, perfect: 0.62, good: 0.4, miss: 0.12, load: 0.25, loadWin: 0.1, stumble: 1, wobble: 0.5 },
    },
  };

  /** The snow of each heat (8.2, 5.1): a factor on μ and on the rattle. The third run (Sunday morning) the fastest,
   * the first the slowest, so the driver follows the winners' real times. */
  const ICE = {
    1: { mu: 1.5, rattle: 1.15 },
    2: { mu: 1.4, rattle: 1.1 },
    3: { mu: 1.0, rattle: 1.0 },
    4: { mu: 1.25, rattle: 1.05 },
  };
  const ice = (heat) => ICE[heat] || ICE[1];

  // the difficulty's help (3.5): a share of the steering towards the balanced line, braking for the named curves when
  // 20 % too fast, and the rim's forgiveness
  const HELP = {
    easy: { steer: 1 / 3, brake: true, forgive: 0.5, restart: true },
    normal: { steer: 1 / 5, brake: false, forgive: 0, restart: false },
    hard: { steer: 0, brake: false, forgive: 0, restart: false },
  };

  // ---------- the rough snow: smooth value noise of s ----------
  function hash(i, seed) {
    let h = (i * 374761393 + seed * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return ((h >>> 0) / 4294967295) * 2 - 1;
  }
  function vnoise(x, seed) {
    const i = Math.floor(x);
    const f = x - i;
    const e = f * f * (3 - 2 * f);
    return hash(i, seed) * (1 - e) + hash(i + 1, seed) * e;
  }
  /** the rattle at s: about ±1, two wavelengths (1.4 m and 0.45 m) */
  const rattleAt = (s, seed) => 0.65 * vnoise(s / 1.4, seed) + 0.35 * vnoise(s / 0.45, seed + 7);

  // ---------- one run ----------
  /**
   * create(track, preset, opt): opt.heat (1..4), opt.help ('easy' | 'normal' | 'hard'), opt.groove (Float32Array, u a
   * metre: the earlier sleds' line; none: everywhere the clean snow), opt.seed.
   */
  function create(track, preset, opt = {}) {
    const P = typeof preset === 'string' ? PRESETS[preset] : preset;
    const st = {
      track,
      P,
      heat: opt.heat || 1,
      ice: ice(opt.heat || 1),
      help: HELP[opt.help] || HELP.hard,
      groove: opt.groove || null,
      seed: opt.seed ?? 1924,
      phase: 'hold', // hold, push, run, finished, stopped, out
      s: track.s0 + 0.2,
      u: 0,
      v: 0,
      w: 0,
      wheel: 0,
      brakeAmt: 0,
      t: 0, // since the go
      tStart: null, // when the sled crossed the timing line
      time: null, // the run's time, once over the finish
      // the start
      strides: [], // ratings
      loadIn: null, // 'clean' | 'early' | 'late' | 'missed'
      tLoad: null,
      loadEarly: null, // the load-in: the nearest press before its window, in s from its middle (4.1)
      // the bobbing
      bobOn: false,
      bobClock: 0,
      bobBeatDone: -1,
      bobs: { perfect: 0, good: 0, miss: 0, curve: 0 },
      // what happened
      T: 0,
      tipTime: 0,
      rimTerm: 0,
      load: 1,
      peakLoad: 0,
      peakV: 0,
      wallHits: 0,
      scrubLoss: 0,
      out: null, // { kind: 'over' | 'overturn', s, t }
      events: [],
      splits: [],
      nextSplit: 0,
      curveIn: 0, // the curve's number the sled is in (its arc), 0 on a straight
      lastCurve: null,
      Tmax: {}, // the largest T in each curve (by number)
      braking: false,
      a_u: 0,
      side: 0,
      x: 0,
      y: 0,
      psi: 0,
      h: 0,
      Fr: 0,
      kNow: 0,
    };
    return st;
  }

  /** The horn has sounded and the starter lifts his hook: the push begins. */
  function go(st) {
    if (st.phase === 'hold') {
      st.phase = 'push';
      st.t = 0;
      st.events.push({ type: 'go', t: 0 });
    }
  }

  const strideTime = (P, k) => P.start.lead + k * P.start.stride;
  const loadTime = (P) => P.start.lead + P.start.strides * P.start.stride + P.start.load;
  /** the time of the next stride beat not yet rated (from the go), or null */
  function nextStride(st) {
    const k = st.strides.length;
    if (st.phase !== 'push' || k >= st.P.start.strides || st.loadIn) return null;
    return { k, at: strideTime(st.P, k) };
  }
  /** the bob call's next beat, as seconds from now, or null when the call is off */
  function nextBeat(st) {
    if (!st.bobOn) return null;
    const B = st.P.bobBeat;
    const k = Math.floor(st.bobClock / B) + 1;
    return { k, in: k * B - st.bobClock };
  }
  function rateStride(d) {
    const a = Math.abs(d);
    return a < 0.06 ? 'perfect' : a < 0.14 ? 'good' : 'miss';
  }
  function rateBeat(d) {
    const a = Math.abs(d);
    return a < 0.08 ? 'perfect' : a < 0.17 ? 'good' : 'miss';
  }

  /** the curvature ahead is under a 150 m radius within `look` metres: a curve, no bob call */
  function curveNear(tr, BT, s, look) {
    for (let d = -4; d <= look; d += 2) if (Math.abs(BT.at(tr, tr.k, s + d)) > 1 / 150) return true;
    return false;
  }

  /**
   * One step of 1/120 s. inp: { steer (−1..1, + left), brake (bool), push (pressed this step), bob (pressed this
   * step: a bob, or the load-in during the start) }. Pushes events into st.events.
   */
  function step(st, inp, BT) {
    const P = st.P;
    const tr = st.track;
    const ev = st.events;
    if (st.phase === 'hold' || st.phase === 'stopped') return st;
    if (st.fly) return flyStep(st, BT);
    st.t += DT;
    // ---- the start ----
    if (st.phase === 'push') {
      const S = P.start;
      const k = st.strides.length;
      const tp = st.t;
      const tl = loadTime(P);
      // the keys (4.1): W or ↑ (`push`) for the strides, Space (`bob`) for the load-in; a tap on a phone (`tap`) for
      // every marker. Each press goes to the nearest marker; one for the other key's marker does nothing at all. A press
      // can never end the push early: only the load-in's own rating does.
      const forStride = !!(inp.push || inp.tap), forLoad = !!(inp.bob || inp.tap);
      if ((forStride || forLoad) && !st.loadIn) {
        const kn = Math.max(0, Math.min(S.strides - 1, Math.round((tp - S.lead) / S.stride)));
        const dueN = strideTime(P, kn);
        if (Math.abs(tp - tl) < Math.abs(tp - dueN)) {
          // the load-in marker: in the window he jumps on; after it, late; before it, the nearest early press is kept
          const d = tp - tl;
          if (!forLoad) {
            // W or ↑ by the load-in: nothing
          } else if (d >= -S.loadWin && d <= S.loadWin) {
            st.loadIn = 'clean';
            st.loadAt = d;
          } else if (d > S.loadWin) {
            st.loadIn = 'late';
            st.loadAt = d;
          } else if (st.loadEarly == null || Math.abs(d) < Math.abs(st.loadEarly)) st.loadEarly = d;
        } else if (!forStride) {
          // Space among the strides: nothing
        } else if (kn === k && Math.abs(tp - dueN) < S.stride / 2) {
          const r = rateStride(tp - dueN);
          st.strides.push(r);
          st.v += S[r];
          ev.push({ type: 'stride', k, rating: r, t: st.t });
        } else if (kn < k) {
          // a press that matches no marker (a second one on a stride made): that stride one grade down, a Miss at most
          const was = st.strides[kn];
          const down = was === 'perfect' ? 'good' : was === 'good' ? 'miss' : null;
          if (down) {
            st.strides[kn] = down;
            st.v += S[down] - S[was];
            ev.push({ type: 'stride', k: kn, rating: down, t: st.t, extra: true });
          }
        }
      }
      const k2 = st.strides.length;
      if (!st.loadIn && k2 < S.strides && tp > strideTime(P, k2) + 0.2) {
        st.strides.push('miss');
        st.v += S.miss;
        ev.push({ type: 'stride', k: k2, rating: 'miss', t: st.t });
      }
      if (!st.loadIn) {
        if (tp > tl + S.loadWin && st.loadEarly != null) {
          // the window has passed with only early presses: rated by the nearest of them, a stumble
          st.loadIn = 'early';
          st.loadAt = st.loadEarly;
        } else if (tp > tl + 0.5) {
          st.loadIn = 'missed';
          st.loadAt = null;
        }
      }
      // rated (by a press above, or by the window's passing): he is on, and the run begins
      if (st.loadIn && st.tLoad == null) {
        st.tLoad = st.t;
        if (st.loadIn !== 'clean') {
          st.v = Math.max(0, st.v - S.stumble);
          st.w += S.wobble * (rattleAt(st.s, st.seed + 3) > 0 ? 1 : -1);
        }
        // (none are left by now; kept for a state from before the one-key start)
        while (st.strides.length < S.strides) st.strides.push('lost');
        ev.push({ type: 'load', rating: st.loadIn, t: st.t });
        st.phase = 'run';
      }
    }
    // ---- the wheel and the brake ----
    const rate = 2 / P.lock;
    let want = Math.max(-1, Math.min(1, inp.steer || 0));
    // hands off: the front runners knock the free wheel about
    if (inp.free) want = Math.max(-1, Math.min(1, st.wheel + (P.freeKick ?? 2.5) * rattleAt(st.s * 0.06, st.seed + 9) * DT * 10));
    if (st.help.steer && st.phase === 'run' && inp.helpSteer != null) want = Math.max(-1, Math.min(1, want + st.help.steer * inp.helpSteer));
    const dW = want - st.wheel;
    st.wheel += Math.max(-rate * DT, Math.min(rate * DT, dW));
    const eff = Math.abs(st.wheel) <= P.play ? 0 : (Math.sign(st.wheel) * (Math.abs(st.wheel) - P.play)) / (1 - P.play);
    const brakeOn = !!inp.brake && (!P.brakeAfterOnly || st.phase === 'finished');
    st.brakeAmt = brakeOn ? Math.min(1, st.brakeAmt + DT / P.brakeRise) : Math.max(0, st.brakeAmt - DT / 0.1);
    if (brakeOn && !st.braking) ev.push({ type: 'brake', t: st.t, s: st.s });
    st.braking = brakeOn;
    // ---- where it is ----
    const k = BT.at(tr, tr.k, st.s);
    const grade = BT.at(tr, tr.grade, st.s);
    const cosg = 1 / Math.sqrt(1 + grade * grade);
    const sing = grade * cosg;
    const pr = BT.profile(tr, st.s, st.u);
    const kEff = k / Math.max(0.2, 1 - k * pr.x);
    const v = st.v;
    const sp = Math.sin(pr.psi);
    const cp = Math.cos(pr.psi);
    const a_u = -v * v * kEff * cp - G * cosg * sp;
    const kv = BT.at(tr, tr.kv, st.s);
    const Nraw = -v * v * kEff * sp + (G * cosg + v * v * kv) * cp;
    const N = Math.max(0, Nraw);
    // a crest that throws it off: the runners lift when the load goes below nothing for a moment
    if (st.phase === 'run' && Nraw < -0.3 * G) {
      st.liftT = (st.liftT || 0) + DT;
      if (st.liftT > 0.05) accident(st, 'air');
    } else st.liftT = 0;
    st.kNow = k;
    st.a_u = a_u;
    st.x = pr.x;
    st.y = pr.y;
    st.psi = pr.psi;
    st.side = pr.side;
    st.h = pr.h;
    st.load = N / G;
    // ---- across ----
    const Fr = eff * P.grip;
    st.Fr = Fr;
    const ic = st.ice;
    const gi = st.groove ? Math.max(0, Math.min(st.groove.length - 1, Math.round(st.s - tr.s0))) : -1;
    // (no groove yet in the first 30 m: every sled starts on the same snow)
    const off = gi >= 0 && st.s > 30 ? Math.abs(st.u - st.groove[gi]) > 0.25 : false;
    const ra = st.phase === 'run' || st.phase === 'finished' ? P.rattle * ic.rattle * (off ? 1.5 : 1) * 1.1 * rattleAt(st.s, st.seed) * Math.min(1, v / 12) : 0;
    const side = Fr - P.damp * st.w;
    st.w += (a_u + Fr - P.damp * st.w + ra) * DT;
    st.u += st.w * DT;
    // ---- along ----
    let mu = P.mu * ic.mu + (off ? P.muOff : 0);
    if (pr.side && pr.wall.bank && pr.y > pr.wall.H - (P.softTop ?? 0.4)) mu *= P.muRim;
    const kAir = (0.5 * RHO_AIR * P.cda) / P.mass;
    const scrub = P.scrub * Math.abs(side) + (P.scrubAlways ? P.scrub * Math.abs(eff) * P.grip * 0.5 : 0);
    const ydot = sp * st.w;
    let dv = G * sing - mu * N - kAir * v * v - scrub - P.brake * st.brakeAmt * (P.brakeAfterOnly ? 2 : 1) - (G * ydot) / Math.max(v, 3);
    if (st.phase === 'out') dv -= 6;
    st.scrubLoss += scrub * DT;
    if (st.phase === 'run') {
      const L = st.loss || (st.loss = { mu: 0, air: 0, scrub: 0, brake: 0, brakeT: 0 });
      L.mu += mu * N * DT;
      L.air += kAir * v * v * DT;
      L.scrub += scrub * DT;
      L.brake += P.brake * st.brakeAmt * DT;
      if (st.brakeAmt > 0) L.brakeT += DT;
    }
    st.v = Math.max(0, v + dv * DT);
    if (st.phase === 'push' && st.v < 0.05 && sing <= 0) st.v = 0;
    const sPrev = st.s;
    st.s += (st.v / Math.max(0.2, 1 - k * pr.x)) * DT;
    if (st.s > tr.sEnd - 0.5) {
      st.s = tr.sEnd - 0.5;
      if (st.phase !== 'stopped') ev.push({ type: 'straw', t: st.t });
      st.v = 0;
      st.phase = 'stopped';
    }
    // ---- the walls ----
    const pr2 = BT.profile(tr, st.s, st.u);
    let rimTerm = 0;
    if (pr2.side) {
      const wl = pr2.wall;
      if (!wl.bank) {
        if (Math.abs(st.u) > wl.uRim) {
          // a straight's wall: a scrape, thrown back; too hard and it goes over
          const hit = Math.abs(st.w);
          st.u = Math.sign(st.u) * wl.uRim;
          if (st.phase === 'run' && hit > P.wCrash) accident(st, 'overturn');
          else if (hit > 0.15 && st.phase !== 'out') {
            st.v *= 1 - (0.02 + 0.02 * Math.min(1, hit / 3));
            if (st.phase === 'run' || st.phase === 'push') st.wallHits++;
            ev.push({ type: 'wall', hit, s: st.s, side: pr2.side, t: st.t });
          }
          st.w = -st.w * 0.3;
        }
      } else {
        rimTerm = Math.max(0, (pr2.h - P.rimFrom) / (1 - P.rimFrom));
        // the speed up the wall as it crossed the rim (the flight starts from it, 3.3)
        if (Math.abs(st.u) > wl.uRim) {
          if (!st.rimCross) st.rimCross = { w: st.w, v: st.v, s: st.s };
        } else if (Math.abs(st.u) < wl.uRim - 0.1) st.rimCross = null;
        // over the rim of a bank: the sled goes on up (into the snow beyond) until it is out or comes back
        const uMax = wl.uRim + 1.2;
        if (Math.abs(st.u) > uMax) {
          st.u = Math.sign(st.u) * uMax;
          st.w = 0;
        }
      }
    }
    // the side force the pilot asks of the runners, against the load (the runners' damping stands for the sled's yaw
    // across the track and does not tip it)
    const forceTerm = Math.abs(Fr) / (Math.max(N, 2) * P.tipK);
    st.rimTerm = rimTerm;
    st.T = Math.max(rimTerm, forceTerm);
    if (st.phase === 'run') {
      if (st.T > 1) {
        st.tipTime += DT;
        if (st.tipTime > 0.25 + st.help.forgive) accident(st, rimTerm >= forceTerm && P.tooHigh === 'over' ? 'over' : 'overturn');
      } else st.tipTime = 0;
      // the curve it is in, and the largest T there
      const cn = tr.curveAt[Math.max(0, Math.min(tr.n - 1, Math.round((st.s - tr.s0) / tr.step)))];
      if (cn !== st.curveIn) {
        if (cn) {
          const c = tr.curves.find((q) => q.n === cn);
          ev.push({ type: 'curve', n: cn, name: c?.name || null, t: st.t, s: st.s });
          st.lastCurve = cn;
        }
        st.curveIn = cn;
      }
      const near = BT.curveAt(tr, st.s);
      if (near) st.Tmax[near.n] = Math.max(st.Tmax[near.n] || 0, st.T);
      st.peakLoad = Math.max(st.peakLoad, st.load);
      st.peakV = Math.max(st.peakV, st.v);
    }
    if (st.phase === 'out' && !st.fly && (st.out.kind === 'over' || st.out.kind === 'air')) {
      launch(st, BT);
      return st;
    }
    // ---- the bobbing (on a straight, slower than vBob) ----
    if (st.phase === 'run' && P.bob > 0) {
      const callOn = st.v < P.vBob && !curveNear(tr, BT, st.s, Math.max(8, st.v * 1.2)) && st.s < tr.length - 10;
      if (callOn && !st.bobOn) {
        st.bobOn = true;
        st.bobClock = 0;
        st.bobBeatDone = 0;
        ev.push({ type: 'bobCall', t: st.t });
      } else if (!callOn && st.bobOn) st.bobOn = false;
      if (st.bobOn) st.bobClock += DT;
      if (inp.bob && st.loadIn && st.tLoad != null && st.t - st.tLoad > 0.05) {
        if (!st.bobOn) {
          st.bobs.curve++;
          st.w += 0.35 * (rattleAt(st.s, st.seed + 11) > 0 ? 1 : -1);
          ev.push({ type: 'bob', rating: 'curve', t: st.t });
        } else {
          const B = P.bobBeat;
          const kb = Math.round(st.bobClock / B);
          const d = st.bobClock - kb * B;
          if (kb >= 1 && kb > st.bobBeatDone) {
            const r = rateBeat(d);
            st.bobBeatDone = kb;
            st.bobs[r]++;
            const gain = P.bob * Math.max(0, 1 - st.v / P.vBob);
            if (r === 'perfect') st.v += gain;
            else if (r === 'good') st.v += 0.6 * gain;
            else st.w += 0.3 * (rattleAt(st.s, st.seed + 5) > 0 ? 1 : -1);
            ev.push({ type: 'bob', rating: r, t: st.t, gain: r === 'perfect' ? gain : r === 'good' ? 0.6 * gain : 0 });
          }
        }
      }
    }
    // ---- the clock ----
    if (st.tStart == null && sPrev < 0 && st.s >= 0) {
      st.tStart = st.t - (st.s / Math.max(0.1, st.s - sPrev)) * DT;
      ev.push({ type: 'clock', t: st.t });
    }
    if (st.tStart != null && st.nextSplit < tr.splits.length && st.s >= tr.splits[st.nextSplit].s && st.phase === 'run') {
      const sp2 = tr.splits[st.nextSplit++];
      const tt = st.t - st.tStart;
      st.splits.push({ n: sp2.n, name: sp2.name, s: sp2.s, time: tt });
      ev.push({ type: 'split', n: sp2.n, name: sp2.name, time: tt, t: st.t });
    }
    if (st.phase === 'run' && sPrev < tr.length && st.s >= tr.length) {
      const f = (tr.length - sPrev) / Math.max(1e-6, st.s - sPrev);
      st.time = st.t - DT + f * DT - st.tStart;
      st.phase = 'finished';
      st.bobOn = false;
      ev.push({ type: 'finish', time: st.time, t: st.t });
    }
    if ((st.phase === 'finished' || st.phase === 'out') && st.v < 0.15) {
      st.v = 0;
      st.phase = st.phase === 'out' ? 'stopped' : 'stopped';
      ev.push({ type: 'stopped', t: st.t, s: st.s });
    }
    return st;
  }

  function accident(st, kind) {
    if (st.phase !== 'run') return;
    st.out = { kind, s: st.s, t: st.t, u: st.u, side: st.side };
    st.phase = 'out';
    st.bobOn = false;
    st.events.push({ type: 'out', kind, s: st.s, t: st.t });
  }

  // ---------- the plank walls on the named curves' rims (7.2; bob-world.js stands its planks where this says) ----------
  // each { s0, s1, side, out (m beyond the rim), h (m over the rim) }: along the outside of every named curve,
  // 4 m planks from 6 m before its arc to 6 m after it
  function planks(track) {
    if (track._planks) return track._planks;
    const out = [];
    for (const c of track.curves) {
      if (!c.named) continue;
      const at = [];
      for (let s = c.s0 - 6; s < c.s1 + 6; s += 4) at.push(s);
      out.push({ s0: at[0] - 2, s1: at[at.length - 1] + 2, at, side: c.outside, out: 1.0, h: 1.7, n: c.n });
    }
    track._planks = out;
    return out;
  }
  const PLANK = { hold: 4, through: 0.4, top: 0.4, keep: 0.35 };

  // ---------- off the track: the flight (3.3) ----------
  // Over a bank's rim (or lifted off a crest) the sled leaves the track's coordinates and is a body in the air with
  // the velocity it had: along the track plus up the wall. Gravity and drag; a tumble from how it left; down on the
  // ground beyond the bank (st.env.ground(x, z) from the world, in the track's coordinates; a plain slope without
  // one), bouncing or digging in, sliding, stopping; a trunk in the way stops it dead (st.env.tree(x, z), or a
  // forest of the seed's in Node). Everything in BobTrack's coordinates: x east, z south, y the altitude.
  const FLY = {
    cdaK: 1.6, // a sled and five men tumbling: drag over the riding CdA
    bounce: 0.22, // the share of the speed into the ground that comes back out
    keep: 0.6, // the share of the speed along the ground kept at a hard landing
    dig: 0.7, // and kept again if it comes down steep (more than 45° into the snow)
    hard: 2.5, // m/s into the ground: a bounce rather than a landing
    mu: 0.42, // sliding on deep loose snow, on its side
    rest: 0.3, // m/s: at rest
    trunk: 0.7, // m: a trunk this near the sled's middle or nose stops it
    tLimit: 25,
  };
  function launch(st, BT) {
    const tr = st.track, s = st.s;
    const kind = st.out.kind;
    const side = st.u >= 0 ? 1 : -1;
    const c = BT.centre(tr, s), g = BT.at(tr, tr.grade, s);
    const Lx = Math.sin(c.head), Lz = -Math.cos(c.head);
    const cg = 1 / Math.sqrt(1 + g * g);
    const f = [Math.cos(c.head) * cg, -g * cg, Math.sin(c.head) * cg];
    let x, y, psi, w;
    if (kind === 'over') {
      const wl = BT.wall(tr, s, side);
      const over = Math.max(0, Math.min(0.6, Math.abs(st.u) - wl.uRim));
      x = side * (tr.floor + wl.rho * Math.sin(wl.rim) + over);
      y = wl.H + 0.1;
      psi = side * wl.rim;
      // the speed up the wall as it crossed the rim (by now the snow beyond the rim has held it)
      const rc = st.rimCross || { w: st.w };
      w = Math.abs(rc.w) * side;
    } else {
      const pr = BT.profile(tr, s, st.u);
      x = pr.x;
      y = pr.y;
      psi = pr.psi;
      w = st.w;
    }
    const l = [Lx * Math.cos(psi), Math.sin(psi), Lz * Math.cos(psi)];
    const vel = [f[0] * st.v + l[0] * w, f[1] * st.v + l[1] * w, f[2] * st.v + l[2] * w];
    const p = [c.x + Lx * x, c.y + y, c.z + Lz * x];
    const wOut = Math.abs(w);
    const j = (k) => 0.25 * hash(Math.round(s * 10), st.seed + k);
    st.fly = {
      kind,
      side,
      p,
      v: vel,
      p0: p.slice(),
      head: c.head,
      // the ground's plain slope (no world): the rim's height, the track's fall, a little away from the track
      ref: { x: p[0], y: c.y + y - 0.1, z: p[2], fx: Math.cos(c.head), fz: Math.sin(c.head), ox: Lx * side, oz: Lz * side, grade: g },
      // roll (+ the sled's up towards its right), pitch (+ nose up), yaw (+ to the left), in the sled's frame
      rot: [psi, 0, 0],
      spin: [side * (0.8 * wOut + 0.4) + j(1), -0.25 - 0.04 * Math.max(0, vel[1]) + j(2), side * 0.2 * wOut + j(3)],
      air: true,
      airT: 0,
      t: 0,
      impacts: [],
      first: null, // the first touch: { t, dist, v }
      under: 0, // the deepest it was under the ground, m (should stay 0)
      tree: false,
      rest: null,
      s,
      vLeave: Math.hypot(...vel),
      vUp: vel[1],
    };
    // it leaves from the snow's surface: where the world's lip lies higher than the rim's point, from there
    const gy0 = groundAt(st, p[0], p[2]);
    if (p[1] < gy0 + 0.02) p[1] = gy0 + 0.02;
    st.fly.p0 = p.slice();
    st.events.push({ type: 'leave', kind, s, t: st.t, v: st.fly.vLeave, vUp: vel[1], side });
  }
  function groundAt(st, x, z) {
    const e = st.env;
    if (e && e.ground) {
      const y = e.ground(x, z);
      if (y != null && Number.isFinite(y)) return y;
    }
    const R = st.fly.ref;
    const dx = x - R.x, dz = z - R.z;
    const a = dx * R.fx + dz * R.fz, b = dx * R.ox + dz * R.oz;
    if (b < -0.5) return R.y - 4; // back over the track: its trough
    return R.y - 0.35 - R.grade * a - 0.1 * b;
  }
  function treeNear(st, x, z) {
    const e = st.env;
    if (e && e.tree) return e.tree(x, z, FLY.trunk);
    // a forest of the seed's: a trunk in some 5 m squares from 4.5 m out
    const R = st.fly.ref;
    const dx = x - R.x, dz = z - R.z;
    const a = dx * R.fx + dz * R.fz, b = dx * R.ox + dz * R.oz;
    if (b < 4.5) return false;
    const i = Math.floor(a / 5), jj = Math.floor((b - 4.5) / 5);
    const key = i * 7919 + jj * 104729;
    if (hash(key, st.seed + 41) < -0.1) return false;
    const ta = i * 5 + 2.5 + 1.8 * hash(key, st.seed + 42), tb = 4.5 + jj * 5 + 2.5 + 1.8 * hash(key, st.seed + 43);
    return Math.hypot(a - ta, b - tb) < FLY.trunk;
  }
  function groundNormal(st, x, z) {
    const e = 0.5;
    const hx = groundAt(st, x + e, z) - groundAt(st, x - e, z), hz = groundAt(st, x, z + e) - groundAt(st, x, z - e);
    const n = [-hx / (2 * e), 1, -hz / (2 * e)];
    const l = Math.hypot(...n);
    return n.map((q) => q / l);
  }
  function flyStep(st, BT) {
    const F = st.fly, P = st.P, ev = st.events, tr = st.track;
    st.t += DT;
    F.t += DT;
    if (F.rest) return st;
    const V = F.v, p = F.p;
    const sp = Math.hypot(V[0], V[1], V[2]);
    if (F.air) {
      const kd = (0.5 * RHO_AIR * P.cda * FLY.cdaK) / P.mass;
      V[0] -= kd * sp * V[0] * DT;
      V[1] -= (G + kd * sp * V[1]) * DT;
      V[2] -= kd * sp * V[2] * DT;
      for (let i = 0; i < 3; i++) p[i] += V[i] * DT;
      for (let i = 0; i < 3; i++) F.rot[i] += F.spin[i] * DT;
      F.airT += DT;
      const gy = groundAt(st, p[0], p[2]);
      if (p[1] <= gy) {
        F.under = Math.max(F.under, gy - p[1]);
        p[1] = gy;
        const n = groundNormal(st, p[0], p[2]);
        const vn = V[0] * n[0] + V[1] * n[1] + V[2] * n[2];
        const into = Math.max(0, -vn);
        const before = Math.hypot(...V);
        if (!F.first) F.first = { t: F.airT, dist: Math.hypot(p[0] - F.p0[0], p[2] - F.p0[2]), v: before, drop: F.p0[1] - p[1] };
        for (let i = 0; i < 3; i++) V[i] -= vn * n[i];
        // along the ground: a share kept, less if it came down steep
        const keep = FLY.keep * (into > before * 0.7 ? FLY.dig : 1);
        if (into > FLY.hard) for (let i = 0; i < 3; i++) V[i] *= keep;
        if (into > FLY.hard && F.impacts.length < 6) {
          for (let i = 0; i < 3; i++) V[i] += n[i] * into * FLY.bounce;
          p[1] += 0.01;
          for (let i = 0; i < 3; i++) F.spin[i] *= 0.55;
        } else F.air = false;
        F.impacts.push({ t: F.t, into, v: before, x: p[0], y: p[1], z: p[2] });
        ev.push({ type: 'impact', t: st.t, into, v: before, n: F.impacts.length, p: p.slice() });
      }
    } else {
      // on the snow: gravity down the slope, the friction of a sled on its side in deep snow
      const n = groundNormal(st, p[0], p[2]);
      const a = [G * n[1] * n[0], -G + G * n[1] * n[1], G * n[1] * n[2]];
      const sp2 = Math.hypot(...V);
      for (let i = 0; i < 3; i++) V[i] += (a[i] - (sp2 > 0.01 ? (FLY.mu * G * n[1] * V[i]) / sp2 : 0)) * DT;
      const vn = V[0] * n[0] + V[1] * n[1] + V[2] * n[2];
      for (let i = 0; i < 3; i++) V[i] -= vn * n[i];
      for (let i = 0; i < 3; i++) p[i] += V[i] * DT;
      p[1] = groundAt(st, p[0], p[2]);
      // the tumble dies; it settles on its runners, its side or its back, whichever is nearest
      for (let i = 0; i < 3; i++) F.spin[i] *= Math.exp(-5 * DT);
      const q = Math.PI / 2;
      F.rot[0] += (Math.round(F.rot[0] / q) * q - F.rot[0]) * Math.min(1, 3 * DT) + F.spin[0] * DT;
      F.rot[1] += -F.rot[1] * Math.min(1, 3 * DT) + F.spin[1] * DT;
      F.rot[2] += F.spin[2] * DT;
      const slopeA = Math.hypot(a[0], a[1], a[2]);
      if (Math.hypot(...V) < FLY.rest && slopeA < FLY.mu * G * n[1]) rest(st, 'snow');
    }
    // a plank wall on the rim: it holds a slow sled (back into the track on its side), breaks under a fast one
    if (!F.plankDone && F.side) {
      const c = BT.centre(tr, F.s);
      const Lx = Math.sin(c.head), Lz = -Math.cos(c.head);
      const side = F.side;
      const wl = BT.wall(tr, F.s, side);
      const b = ((p[0] - c.x) * Lx + (p[2] - c.z) * Lz) * side - (tr.floor + wl.rho * Math.sin(wl.rim));
      const walls = (st.env && st.env.planks) || planks(tr);
      const pw = walls.find((q) => q.side === side && F.s >= q.s0 && F.s <= q.s1);
      if (pw && F.bPrev != null && F.bPrev < pw.out && b >= pw.out) {
        F.plankDone = true;
        const above = p[1] - (c.y + wl.H);
        const vo = V[0] * Lx * side + V[2] * Lz * side;
        const hit = { type: 'planks', t: st.t, s: F.s, side, vo, above, p: p.slice() };
        if (above > pw.h) hit.kind = 'clear';
        else if (above > pw.h - PLANK.top) {
          // over the top of the planks: it tips over them, slowed
          hit.kind = 'top';
          V[0] -= Lx * side * vo * 0.5;
          V[2] -= Lz * side * vo * 0.5;
          F.spin[1] -= 2;
        } else if (vo < PLANK.hold) {
          // held: thrown back, down the bank into the track on its side
          hit.kind = 'held';
          const f0 = [Math.cos(c.head), Math.sin(c.head)];
          const vAlong = Math.max(0, V[0] * f0[0] + V[2] * f0[1]);
          st.fly = null;
          st.out.kind = 'overturn';
          st.onSide = side;
          st.s = F.s;
          st.u = side * (wl.uRim - 0.3);
          st.w = -side * Math.max(1, vo * 0.5);
          st.v = vAlong * PLANK.keep; // the knock on the planks takes most of its speed
          st.events.push(hit);
          st.events.push({ type: 'out', kind: 'overturn', s: st.s, t: st.t, held: true });
          return st;
        } else {
          // through: the planks break and it goes on with 40 % of its speed outward
          hit.kind = 'broken';
          V[0] -= Lx * side * vo * (1 - PLANK.through);
          V[2] -= Lz * side * vo * (1 - PLANK.through);
          F.spin[0] += side * 1.5;
        }
        F.planks = hit.kind;
        st.events.push(hit);
      }
      F.bPrev = b;
    }
    // a trunk in the way: stopped dead (it drops where it is)
    if (!F.tree && p[1] - groundAt(st, p[0], p[2]) < 3) {
      const h = Math.hypot(V[0], V[2]) || 1;
      const nose = [p[0] + (V[0] / h) * 1.4, p[2] + (V[2] / h) * 1.4];
      if (treeNear(st, p[0], p[2]) || treeNear(st, nose[0], nose[1])) {
        F.tree = true;
        ev.push({ type: 'tree', t: st.t, v: Math.hypot(...V), p: p.slice() });
        F.impacts.push({ t: F.t, into: Math.hypot(...V), v: Math.hypot(...V), x: p[0], y: p[1], z: p[2], tree: true });
        V[0] = 0;
        V[2] = 0;
        V[1] = Math.min(0, V[1]);
        for (let i = 0; i < 3; i++) F.spin[i] *= 0.3;
        if (!F.air) rest(st, 'tree');
      }
    }
    if (F.t > FLY.tLimit && !F.rest) rest(st, 'time');
    // where along the track it is (for the world's stretch and the camera)
    for (let i = 0; i < 2; i++) {
      const c = BT.centre(tr, F.s);
      F.s = Math.max(tr.s0, Math.min(tr.sEnd - 0.5, F.s + (p[0] - c.x) * Math.cos(c.head) + (p[2] - c.z) * Math.sin(c.head)));
    }
    st.s = F.s;
    st.v = Math.hypot(...V);
    return st;
  }
  function rest(st, why) {
    const F = st.fly;
    F.rest = { why, t: F.t, p: F.p.slice(), dist: Math.hypot(F.p[0] - F.p0[0], F.p[2] - F.p0[2]), under: F.p[1] - groundAt(st, F.p[0], F.p[2]) };
    F.v = [0, 0, 0];
    F.spin = [0, 0, 0];
    st.v = 0;
    st.phase = 'stopped';
    st.events.push({ type: 'rest', why, t: st.t, s: st.s });
    st.events.push({ type: 'stopped', t: st.t, s: st.s });
  }
  /** for the check: put a running sled over the rim at s on `side` at speed v (m/s), w (m/s up the wall) */
  function throwOver(st, s, side, v, w, BT) {
    const wl = BT.wall(st.track, s, side);
    st.phase = 'run';
    st.s = s;
    st.u = side * (wl.uRim + 0.2);
    st.v = v;
    st.w = side * w;
    st.rimCross = { w: side * w, v, s };
    accident(st, 'over');
    launch(st, BT);
    return st;
  }

  // ---------- the scripted driver (5.2) ----------
  /** what the driver knows of a track and a preset: each curve's speed cap (the speed whose balance is at `pct` of its
   * bank at the apex) */
  function balanceSpeed(tr, c, pct, BT) {
    const th = Math.acos(Math.max(-1, Math.min(1, 1 - (pct * c.H) / c.rho)));
    const x = tr.floor + c.rho * Math.sin(th);
    return Math.sqrt(G * Math.tan(th) * (c.r + x));
  }

  /** the balanced bank angle at speed v for curvature k at offset x (k > 0 left) */
  function balanceAngle(v, k, x) {
    const ke = Math.abs(k) / Math.max(0.2, 1 - Math.abs(k) * Math.abs(x));
    return Math.atan((v * v * ke) / G);
  }

  /** The driver's line at s for speed v: for the curve whose reach it is in, the height on its bank that balances v
   * at its radius, held to lo..hi of the bank (and moved by `shift` of it), eased in over `look` seconds before the arc
   * and out over `lookOut` seconds after it. Returns { u, side, y, ybal, c, wgt }. */
  function targetLine(st, s, v, o, BT, shift = 0) {
    const tr = st.track;
    const lo = o.floor ? 0 : o.lo ?? 0.35;
    const hi = o.floor ? 0.1 : o.hi ?? 0.65;
    const tin = o.look ?? 1.6;
    const tout = o.lookOut ?? 0.6;
    // every curve in reach pulls the line towards its own height on its own bank, by its weight; in an S the two pulls
    // meet, so the line crosses the floor smoothly from one bank to the other
    let net = 0;
    let first = null;
    let ybal = 0;
    for (const c of tr.curves) {
      const a = c.s0 - v * tin;
      const e = c.s1 - (c.s1 - c.s0) * (o.downAt ?? 0.3); // it starts down before the arc ends
      const b = c.s1 + v * tout;
      if (s < a || s > b) continue;
      const wgt = s < c.s0 ? 0.5 - 0.5 * Math.cos((Math.PI * (s - a)) / (c.s0 - a)) : s <= e ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (s - e)) / (b - e));
      // the balance at v on this curve's bank (two passes: the height changes the radius)
      let x = tr.floor + c.rho * 0.5;
      let yb = 0;
      for (let i = 0; i < 2; i++) {
        const th = Math.atan((v * v) / (G * (c.r + x)));
        yb = c.rho * (1 - Math.cos(th));
        const thc = Math.acos(Math.max(-1, Math.min(1, 1 - Math.min(yb, c.H) / c.rho)));
        x = tr.floor + c.rho * Math.sin(thc);
      }
      // a hairpin is held to lo..hi of its bank; a lesser curve is ridden where it balances, up to 80 %
      const l = c.reversal || o.floor ? lo : Math.min(lo, o.loLesser ?? 0.1);
      const h = c.reversal || o.floor ? hi : o.hiLesser ?? 0.8;
      let y = Math.max(l * c.H, Math.min(h * c.H, yb)) + shift * c.H;
      y = Math.max(0, Math.min(0.97 * c.H, y));
      net += c.outside * y * wgt;
      if (!first || wgt > first.wgt) {
        first = { c, wgt };
        ybal = yb;
      }
    }
    if (!first || Math.abs(net) < 1e-6) return { u: 0, side: 0, y: 0, ybal: 0, c: first ? first.c : null, wgt: first ? first.wgt : 0 };
    const side = Math.sign(net);
    const w = BT.wall(tr, s, side);
    const y = Math.min(Math.abs(net), 0.97 * w.H);
    return { c: first.c, wgt: first.wgt, side, ybal, y, u: BT.uAtHeight(tr, s, side, y) };
  }

  /**
   * The driver: opt.lo / opt.hi (share of the wall it holds to, 0.35..0.65), opt.look (s ahead), opt.cap (the share of
   * the bank whose balance sets its speed at a curve), opt.noBrake, opt.handsOffFrom (a curve's number: from there it
   * lets the wheel go), opt.floor (holds under 15 % of the wall and brakes for it), opt.high (+0.2 of the wall),
   * opt.noBob (no bobbing after the start), opt.start ('perfect' | 'miss'), opt.brakeLong (s more braking before each
   * named curve), opt.person ({ late: s, heights: ±share, beats: 'good', brakeEarly: s }).
   * Returns the input for step().
   */
  function driver(st, opt, BT) {
    const P = st.P;
    const tr = st.track;
    // the high line looks further and stays up longer
    const o = opt && opt.high ? { look: 2, downAt: 0.1, highBy: 0.3, ...opt } : opt || {};
    const inp = { steer: 0, brake: false, push: false, bob: false };
    const mem = st.drv || (st.drv = { hist: [], brakeHold: 0, handsOff: false, pressBeat: -1 });
    // the start
    if (st.phase === 'push') {
      const ns = nextStride(st);
      if (o.start !== 'miss' && ns && st.t + 1e-9 >= ns.at + (o.person ? 0.09 : 0) - DT / 2) inp.push = true;
      if (o.start !== 'miss' && !st.loadIn && st.t + 1e-9 >= loadTime(P) - DT / 2 && st.strides.length >= P.start.strides) inp.bob = true;
      return inp;
    }
    if (st.phase !== 'run' && st.phase !== 'finished') return inp;
    if (st.phase === 'finished') {
      inp.brake = true;
      return inp;
    }
    const v = Math.max(st.v, 4);
    // ---- the line ----
    const late = o.person ? o.person.late || 0 : 0;
    mem.hist.push({ s: st.s, u: st.u, w: st.w, a_u: st.a_u, v: st.v });
    const lagN = Math.round(late / DT);
    while (mem.hist.length > lagN + 1) mem.hist.shift();
    const seen = mem.hist[0];
    let shift = o.high ? (o.highBy ?? 0.2) : 0;
    // a person's heights are off by a fifth, too high and too low by turns
    if (o.person && o.person.heights) {
      const c0 = targetLine(st, seen.s, v, o, BT, 0).c;
      if (c0) shift += (c0.n % 2 ? 1 : -1) * o.person.heights * 0.5;
    }
    const tg = targetLine(st, seen.s, v, o, BT, shift);
    const ut = tg.u;
    const utDot = mem.ut == null ? 0 : (ut - mem.ut) / DT;
    mem.utDot = mem.utDot == null ? utDot : mem.utDot + (utDot - mem.utDot) * 0.15;
    mem.ut = ut;
    // the across speed it wants: what it can still stop from in the distance left (at `stop` of the grip), and the line's
    // own movement
    const e = ut - seen.u;
    const aStop = (o.stop ?? 0.5) * P.grip;
    const wDes = Math.sign(e) * Math.min(o.wMax ?? 4, Math.sqrt(2 * aStop * Math.abs(e)), (o.kp ?? 3) * Math.abs(e)) + mem.utDot;
    const aDes = (o.kw ?? 5) * (wDes - seen.w);
    let steer = (aDes - (o.ff ?? 1) * (seen.a_u - P.damp * seen.w)) / P.grip;
    steer = Math.max(-1, Math.min(1, steer));
    // past the dead zone
    if (Math.abs(steer) > 0.01) steer = Math.sign(steer) * (P.play + Math.abs(steer) * (1 - P.play));
    if (o.handsOffFrom != null && (mem.handsOff || st.s >= tr.curves[o.handsOffFrom - 1].sIn)) {
      mem.handsOff = true;
      steer = 0;
      inp.free = true;
    }
    inp.steer = Math.max(-1, Math.min(1, steer));
    // ---- the brake: a speed plan before each curve ----
    if (!o.noBrake && P.brake > 0) {
      const vp = speedPlan(st, o, BT);
      const early = o.person ? o.person.brakeEarly || 0 : 0;
      const vpe = early ? speedPlan(st, o, BT, st.v * early) : vp;
      if (st.v > vpe.v) {
        inp.brake = true;
        mem.brakeCurve = vpe.c;
        mem.brakeHold = o.brakeLong && vpe.c && vpe.c.named ? o.brakeLong : 0;
      } else if (mem.brakeHold > 0) {
        mem.brakeHold -= DT;
        inp.brake = true;
      }
    }
    // ---- the bobbing ----
    if (st.bobOn && !(o.noBob && st.s > 30)) {
      const nb = nextBeat(st);
      const off = o.person && o.person.beats === 'good' ? 0.11 : 0;
      const B = P.bobBeat;
      const kb = Math.round((st.bobClock - off) / B);
      if (nb && kb >= 1 && kb > st.bobBeatDone && st.bobClock >= kb * B + off - DT / 2) inp.bob = true;
    }
    return inp;
  }

  /** The speed allowed here, braking for every curve ahead: { v, c } (c the curve that sets it). */
  function speedPlan(st, o, BT, ahead = 0) {
    const tr = st.track;
    const P = st.P;
    const s = st.s + ahead;
    let best = { v: Infinity, c: null };
    // a named reversal is braked down to the speed whose balance is at `cap` of its bank; a lesser curve only so far
    // that its balance stays under 80 % of its bank
    const caps = st.drvCaps || (st.drvCaps = tr.curves.map((c) => ({ c, v: o.floor || c.reversal ? capFor(tr, c, P, o, BT) : (o.lesser ?? 0.95) * balanceSpeed(tr, c, o.over ?? 0.8, BT) })));
    const grade = BT.at(tr, tr.grade, s);
    const D = Math.max(0.6, P.brake * 0.92 + P.mu * st.ice.mu * G - G * grade);
    for (const q of caps) {
      const c = q.c;
      if (c.s1 < s) continue;
      const dist = c.s0 - s - st.v * (P.brakeRise + 0.05);
      const va = dist <= 0 ? q.v : Math.sqrt(q.v * q.v + 2 * D * dist);
      if (va < best.v) best = { v: va, c };
      if (c.s0 - s > 400) break;
    }
    return best;
  }
  function capFor(tr, c, P, o, BT) {
    if (o.floor) {
      // the floor line: the runners must hold what a bank at 15 % of the wall does not
      const th = Math.acos(1 - ((o.floorAt ?? 0.12) * c.H) / c.rho);
      const x = tr.floor + c.rho * Math.sin(th);
      return Math.sqrt((G * Math.tan(th) + (o.floorGrip ?? 1.3) * P.grip) * (c.r + x));
    }
    return balanceSpeed(tr, c, o.cap ?? 0.74, BT);
  }

  /** The help of the difficulty: a steering push towards the balanced line (unclamped), for step()'s inp.helpSteer,
   * and whether the help brakes (easy: 20 % too fast for a named curve). */
  function helper(st, BT) {
    if (st.phase !== 'run') return { steer: 0, brake: false };
    const tr = st.track;
    const P = st.P;
    const v = Math.max(st.v, 4);
    const tg = targetLine(st, st.s, v, { lo: 0, hi: 0.8 }, BT, 0);
    const aDes = 4 * (tg.u - st.u) - 4 * st.w;
    const steer = Math.max(-1, Math.min(1, (aDes - st.a_u + P.damp * st.w) / P.grip));
    let brake = false;
    if (st.help.brake && P.brake > 0) {
      const sp = speedPlan(st, {}, BT);
      if (sp.c && sp.c.named && st.v > sp.v * 1.2) brake = true;
    }
    return { steer, brake };
  }

  /** a whole run by the driver, for the check and the reference: returns the state */
  function run(track, preset, opt = {}, BT) {
    const st = create(track, preset, opt);
    go(st);
    let n = 0;
    const limit = 120 * 400;
    while (n++ < limit && st.phase !== 'stopped' && !(st.phase === 'finished' && opt.stopAtFinish !== false) && st.phase !== 'out') {
      const inp = driver(st, opt.drive, BT);
      if (st.help.steer || st.help.brake) {
        const h = helper(st, BT);
        inp.helpSteer = h.steer;
        if (h.brake) inp.brake = true;
      }
      if (opt.each) opt.each(st, inp);
      step(st, inp, BT);
    }
    return st;
  }

  /** the earlier sleds' line: the driver's u every metre of s (cached per track and preset) */
  const grooves = new Map();
  function groove(track, preset, BT) {
    const key = `${track.id}/${typeof preset === 'string' ? preset : preset.id}`;
    if (grooves.has(key)) return grooves.get(key);
    const n = Math.ceil(track.sEnd - track.s0) + 2;
    const g = new Float32Array(n);
    const st = create(track, preset, { heat: 3 });
    go(st);
    let last = 0;
    let guard = 0;
    while (st.phase !== 'stopped' && st.phase !== 'out' && guard++ < 120 * 400) {
      step(st, driver(st, {}, BT), BT);
      const i = Math.floor(st.s - track.s0);
      for (let j = last; j <= Math.min(i, n - 1); j++) g[j] = st.u;
      last = Math.max(last, i + 1);
      if (st.phase === 'finished' && st.s > track.length + 2) break;
    }
    for (let j = last; j < n; j++) g[j] = 0;
    grooves.set(key, g);
    return g;
  }

  /** the reference run (5.2): the driver's time at every metre, for the field's progress and the splits;
   * REFERENCE['pelerins24/1/bob1924'] once made */
  const REFERENCE = {};
  function reference(track, preset, heat, BT) {
    const key = `${track.id}/${heat}/${typeof preset === 'string' ? preset : preset.id}`;
    if (REFERENCE[key]) return REFERENCE[key];
    const g = groove(track, preset, BT);
    const n = Math.ceil(track.length) + 1;
    const times = new Float32Array(n);
    const st = create(track, preset, { heat, groove: g });
    go(st);
    let guard = 0;
    while (st.phase !== 'finished' && st.phase !== 'out' && guard++ < 120 * 400) {
      step(st, driver(st, {}, BT), BT);
      if (st.tStart != null) {
        const i = Math.min(n - 1, Math.floor(st.s));
        if (i >= 0 && !times[i]) for (let j = i; j >= 0 && !times[j]; j--) times[j] = st.t - st.tStart;
      }
    }
    times[n - 1] = st.time;
    REFERENCE[key] = { time: st.time, times, splits: st.splits.map((x) => x.time) };
    return REFERENCE[key];
  }

  const api = { FLY, PLANK, planks, throwOver, G, DT, PRESETS, ICE, HELP, ice, create, go, step, driver, helper, run, groove, reference, REFERENCE, nextStride, nextBeat, loadTime, strideTime, speedPlan, balanceSpeed, targetLine, rattleAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BobPhysics = api;
})();
