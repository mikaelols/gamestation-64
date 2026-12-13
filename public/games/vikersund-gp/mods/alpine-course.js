// Vikersund GP mods: the alpine courses. See vikersund-gp/SLALOM.md, section 6.
//
// The venues as numbers (slope profiles), the height function, the course setter (seed to gates), one run's rules
// (the clock, the pushes out of the start, gates passed, missed or straddled, splits, the finish) and the scripted
// driver that skis a reference line with the same three inputs as the player.
//
// Pure numbers, like alpine-physics.js: no DOM, no three.js, no vgp. Loadable in Node.
//
//   const course = AlpineCourse.course('hafjell', 'sl', 1);        // run 1 or 2, the same every time
//   const race = new AlpineCourse.Race(course, 'sl1994');
//   race.step({ steer, tuck, action });                             // action: Space (push out, pole pushes, pivot)
//   AlpineCourse.reference('hafjell', 'sl', 1, 'sl1994')            // the driver's time on that course (cached)
(function () {
  'use strict';

  const Phys = globalThis.AlpinePhysics || require('./alpine-physics.js');
  const { RAD, clamp, sstep } = Phys;

  function rng(seed) {
    let s = seed >>> 0;
    return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The downhill at Norefjell (DOWNHILL.md 4.1). The pieces are map lengths; makeHill scales them to the drop. A crest
  // is the short join (third number) into a steeper piece.
  const DH_PIECES = [
    [110, 20], // the start pitch, off the summit shelf
    [250, 11], // the open ridge
    [80, 27, 4], // crest 1 into the first drop
    [250, 14], // the upper meadow
    [80, 29, 4], // crest 2
    [260, 11], // the shelf at the treeline
    [140, 27, 4], // crest 3, into the forest
    [230, 15], // the forest bends
    [120, 30, 4], // crest 4, the steepest drop
    [260, 13], // the lower forest bends
    [120, 29, 4], // crest 5
    [240, 9], // the run out to the finish
  ];
  // bends in plan: [share, degrees, length m, bank degrees]. Five above the trees, each after a pitch or on the flat,
  // with straights between them where the crouch pays; ten tight ones in the forest, mostly in S-pairs, each after a
  // pitch, so the forest has to be braked for (4.1; the plan's three long and four tight bends gave a run of 95 s)
  const DH_PLAN = [
    [0.0244, 25, 120, 4],
    [0.1845, -40, 60, 4],
    [0.2413, 30, 100, 4],
    [0.3387, -40, 60, 4],
    [0.3915, 30, 80, 4],
    [0.4976, -60, 40, 7],
    [0.5301, 60, 40, 7],
    [0.5626, -55, 40, 7],
    [0.6705, 60, 40, 7],
    [0.703, -60, 40, 7],
    [0.7334, 60, 40, 7],
    [0.7619, -50, 40, 7],
    [0.848, 60, 40, 7],
    [0.8805, -60, 40, 7],
  ];
  // soft knolls on the rollers and among the S-bends: [share, height m, half-length m]
  const DH_KNOLLS = [[0.265, 0.8, 16], [0.3, 0.6, 14], [0.75, 0.9, 16], [0.8, 0.7, 14]];
  // rough, hand-packed patches: [from, to (shares), zFrom, zTo m], mostly after crests and on the outside of bends
  const DH_ROUGH = [[0.172, 0.19, -30, 10], [0.27, 0.29, -28, -2], [0.336, 0.352, -18, 20], [0.505, 0.52, -12, 12], [0.58, 0.596, -12, 0], [0.672, 0.688, -12, 8], [0.845, 0.86, -12, 12]];
  // the 26 control gates: [share of the length, z of the middle, width m]
  // (the first 60 m from the start, the last 78 m above the finish, one at each bend's apex on its inside, one
  // at each crest's lip so the line over it is fixed, and four on the long straights above the trees)
  const DH_GATES = [
    [0.0244, 0, 12], [0.0487, 10, 12], [0.1067, -5, 12], [0.1646, 0, 12], [0.1967, -10, 12], [0.2292, -5, 12],
    [0.2617, 10, 12], [0.3188, 0, 12], [0.3509, -10, 12], [0.4077, 10, 12], [0.4427, 5, 12], [0.4777, 0, 9],
    [0.5057, -4.5, 9], [0.5382, 4.5, 9], [0.5707, -4.5, 9], [0.6106, 0, 9], [0.6505, 0, 9], [0.6786, 4.5, 9],
    [0.7111, -4.5, 9], [0.7415, 4.5, 9], [0.77, -4.5, 9], [0.8281, 0, 9], [0.8561, 4.5, 9], [0.8886, -4.5, 9],
    [0.9285, 0, 9], [0.9683, 0, 12],
  ];

  // ---------------------------------------------------------------------------------------------------------------
  // The venues. pieces: [length along the map m, angle deg], joined smoothly over 30 m; scaled until the drop is
  // `drop`. side: the gentle side slope [most deg, wavelength m, phase]. rolls: [height m, wavelength along, across,
  // phases]. knolls: [where (share of the length), height m, half-length m]. seeds: run 1, run 2. rules: what differs
  // from the setter's RULES for this hill.
  const VENUES = {
    hafjell: {
      name: { en: 'Hafjell', nb: 'Hafjell' },
      games: 'lh94',
      year: 1994,
      snow: 'packed',
      sl: {
        pieces: [[50, 15], [130, 23], [100, 19], [85, 24], [55, 29, 10], [35, 15]], // 13.3: a steep finish pitch
        drop: 180,
        width: 40,
        side: [3, 260, 0.6],
        plan: [[0.1, -20, 100], [0.42, 30, 125], [0.74, -18, 90]], // 13.2: bends in plan, fixed for the hill
        bank: 5,
        rolls: [[0.16, 33, 47, 0.3, 1.1], [0.1, 21, 29, 2.0, 0.4]],
        knolls: [],
        seeds: [11, 14],
      },
      gs: {
        pieces: [[100, 14], [200, 21], [160, 15], [200, 25], [120, 12]],
        drop: 250,
        width: 50,
        side: [4, 420, 2.1],
        plan: [[0.1, 22, 150], [0.4, -30, 180], [0.7, 25, 150]],
        bank: 5,
        rolls: [[0.25, 41, 61, 1.3, 0.2], [0.14, 27, 37, 0.5, 2.2]],
        knolls: [[0.555, 1.0, 9]],
        seeds: [3, 4],
      },
    },
    // Oslo 1952: slalom at Rødkleiva (about 170 m of drop at its real length, about 22°), giant slalom at Norefjell
    // (525 m of drop, shortened to 250 m as Hafjell's is; one run). Soft, hand-packed snow.
    rodkleiva: {
      name: { en: 'Rødkleiva', nb: 'Rødkleiva' },
      games: 'os52',
      year: 1952,
      snow: 'soft52',
      sl: {
        // 13.3: the real course fell 169 m over 422.5 m (23.6°); here a gentle top, a rounded lip, a wall of about
        // 80 m at 28°, a hollow, and gentler again to the finish. (The wall was 34.5°: there even the scripted driver
        // had to flip its edges three times a second to stay on the line, which no hand can do.)
        pieces: [[50, 15], [60, 21], [18, 26, 12], [92, 28, 9, 'wall'], [26, 17, 6], [70, 22], [60, 24], [40, 16]],
        drop: 169,
        width: 36,
        // 50 gates on a shorter slope than Hafjell's; on the wall closer and further across
        // the line wanders less here than on the wider hills, so the path stays near the 1952 length (13.2)
        rules: { along: [8, 10.5], across: [0.9, 1.5], first: 12, last: 16, wanderShare: 0.12, wall: { along: 1.0, across: 0.7 } },
        side: [2, 230, 1.4],
        plan: [[0.07, 24, 105], [0.52, -32, 120], [0.8, 16, 65]],
        bank: 6,
        rolls: [[0.2, 29, 43, 0.9, 1.7], [0.12, 19, 31, 2.4, 0.2]],
        knolls: [],
        shape: { seed: 5, knolls: [2, 3], sharp: [1.6, 3.5], soft: [[0.6, 1.0], [6, 9]], pitch: 0, side: 2 },
        seeds: [10, 14],
      },
    },
    norefjell: {
      name: { en: 'Norefjell', nb: 'Norefjell' },
      games: 'os52',
      year: 1952,
      snow: 'soft52',
      gs: {
        pieces: [[150, 10], [250, 16], [200, 12], [130, 17], [90, 21], [180, 9]],
        drop: 250,
        width: 46,
        plan: [[0.1, 25, 170], [0.42, -35, 210], [0.72, 28, 170]],
        bank: 5,
        rules: { gates: [20, 24], target: 22, along: [42, 52], across: [5, 8] }, // a long, flat hill with open gates, as in 1952
        side: [4, 380, 0.8],
        rolls: [[0.3, 37, 57, 0.4, 1.9], [0.16, 23, 41, 1.7, 0.6]],
        knolls: [[0.4, 1.0, 9]],
        seeds: [4],
      },
      // The men's downhill of 16 February 1952 (vikersund-gp/DOWNHILL.md, section 4) at its real length: 750 m of drop
      // over about 2.6 km, five crests, an open ridge above the trees and a corridor through them. curve: the bends
      // are skied (the physics sees the centre line's curvature). widths: [share of the length, metres] along the
      // hill. rough: hand-packed patches [from, to (shares), zFrom, zTo]. gates: placed by hand, [share, z of the
      // middle, width]: the same course every time.
      dh: {
        pieces: DH_PIECES,
        drop: 750,
        snow: 'pack52',
        width: 60,
        widths: [[0, 60], [0.44, 60], [0.5, 24], [0.93, 24], [1, 40]],
        treeline: 0.47,
        curve: true,
        plan: DH_PLAN,
        bank: 7,
        side: [2, 520, 1.1],
        rolls: [[0.35, 90, 70, 0.4, 1.9], [0.2, 55, 47, 1.7, 0.6]], // long rolls: at 90 km/h a short one is a jump
        knolls: DH_KNOLLS,
        rough: DH_ROUGH,
        gates: DH_GATES,
        seeds: [1],
      },
    },
  };

  // What the setter does for each discipline (section 6.3). Lengths are along the slope.
  const RULES = {
    // sections: how many (13.2); styles: open and round, then tight and quick (multiplying along and across);
    // wanderShare: how far the line moves from the middle, as a share of the piste's width
    sl: { gates: [48, 52], target: 50, along: [9, 11.5], across: [1.6, 2.6], wanderShare: 0.22, drift: 0.4, first: 14, last: 20, minPole: 6, width: [4.5, 5.5], hairpins: 2, flushes: 1, delays: 1, delayAlong: [14, 17], hair: [5.8, 6.2], sections: [3, 5], styles: [{ along: 1.1, across: 1.1 }, { along: 0.92, across: 0.8 }] },
    gs: { gates: [30, 34], target: 31, along: [22, 27], across: [4.5, 7], wanderShare: 0.26, drift: 1.2, first: 25, last: 35, minPole: 10, width: [5.5, 7.5], hairpins: 0, flushes: 0, delays: 2, delayAlong: [30, 34], hair: [0, 0], sections: [3, 4], styles: [{ along: 1.08, across: 1.2 }, { along: 0.9, across: 0.8 }] },
  };

  // ---------------------------------------------------------------------------------------------------------------
  // The hill: h(x, z) anywhere, smooth.
  const RES = 0.25;
  const PRE = [40, 6]; // the shelf of the start house, before x = 0
  const OUTRUN = [[40, 7], [50, 1], [40, -6]];

  // The 1952 feel pass (section 12.3, item 2): knolls, a steep pitch and a stronger side slope, from the venue's own
  // shape seed, so both runs ski the same hill. shape: { seed, knolls: [fewest, most], sharp: [height, half-length]
  // of the one a fast skier leaves the snow over, soft: [[height], [half-length]] of the others, pitch: degrees added
  // to one middle piece, side: the side slope's most degrees }.
  function shaped(spec) {
    const S = spec.shape;
    if (!S) return spec;
    const r = rng(S.seed * 104729 + 3);
    const pieces = spec.pieces.map((p) => p.slice());
    pieces[1 + ((r() * (pieces.length - 2)) | 0)][1] += S.pitch;
    const n = S.knolls[0] + ((r() * (S.knolls[1] - S.knolls[0] + 1)) | 0);
    const at = [];
    // not on the wall (13.3), nor right at its lip or in its hollow
    const total = spec.pieces.reduce((t, p) => t + p[0], 0);
    let acc = 0, wallAt = null;
    for (const p of spec.pieces) {
      if (p[3] === 'wall') wallAt = [acc / total - 0.07, (acc + p[0]) / total + 0.06];
      acc += p[0];
    }
    for (let k = 0; at.length < n && k < 60; k++) {
      const a = 0.16 + r() * 0.68;
      if (wallAt && a > wallAt[0] && a < wallAt[1]) continue;
      if (at.every((b) => Math.abs(a - b) > 0.14)) at.push(a);
    }
    at.sort((a, b) => a - b);
    const sharp = (r() * at.length) | 0;
    const lerp = ([a, b], t) => a + (b - a) * t;
    const knolls = (spec.knolls || []).concat(at.map((a, i) => (i === sharp ? [a, S.sharp[0], S.sharp[1]] : [a, lerp(S.soft[0], r()), lerp(S.soft[1], r())])));
    const side = spec.side ? [S.side ?? spec.side[0], spec.side[1], r() * 6.283] : spec.side;
    return Object.assign({}, spec, { pieces, knolls, side });
  }

  function makeHill(spec) {
    spec = shaped(spec);
    let scale = 1;
    let hill = null;
    for (let i = 0; i < 6; i++) {
      hill = buildHill(spec, scale);
      const d = hill.h(0, 0) - hill.h(hill.finishX, 0);
      if (!spec.drop || Math.abs(d - spec.drop) < 0.05) break;
      scale *= spec.drop / d;
    }
    return hill;
  }

  function buildHill(spec, scale) {
    // a piece is [length, angle], or [length, angle, half-width of the join into it (15 m), 'wall']
    const main = spec.pieces.map(([l, a, j, tag]) => [l * scale, a, j, tag]);
    const finishX = main.reduce((s, p) => s + p[0], 0);
    const pieces = [PRE, ...main, ...OUTRUN];
    const x0 = -PRE[0];
    const xs = [x0];
    for (const p of pieces) xs.push(xs[xs.length - 1] + p[0]);
    const xEnd = xs[xs.length - 1];
    const angle = (x) => {
      let a = pieces[0][1];
      for (let j = 1; j < pieces.length; j++) {
        const w = pieces[j][2] || 15;
        a += (pieces[j][1] - pieces[j - 1][1]) * sstep(xs[j] - w, xs[j] + w, x);
      }
      return a;
    };
    // the steep wall (13.3): where its piece starts and ends on the map
    const wi = pieces.findIndex((p) => p[3] === 'wall');
    const wall = wi > 0 ? { x0: xs[wi], x1: xs[wi + 1] } : null;
    const plan = makePlan(spec, finishX, x0, xEnd);
    // the downhill (DOWNHILL.md 4.1): a width that changes along the hill, rough patches, the treeline
    const W = spec.widths ? spec.widths.map(([a, w]) => [a * finishX, w]) : null;
    const widthAt = W
      ? (x) => {
          if (x <= W[0][0]) return W[0][1];
          for (let i = 1; i < W.length; i++) if (x < W[i][0]) return W[i - 1][1] + (W[i][1] - W[i - 1][1]) * sstep(W[i - 1][0], W[i][0], x);
          return W[W.length - 1][1];
        }
      : () => spec.width;
    const RP = spec.rough ? spec.rough.map(([a, b, z0, z1]) => [a * finishX, b * finishX, z0, z1]) : null;
    const rough = RP
      ? (x, z) => {
          let r = 0;
          for (const [a, b, z0, z1] of RP) {
            if (x < a - 6 || x > b + 6 || z < z0 - 3 || z > z1 + 3) continue;
            r = Math.max(r, Math.min(sstep(a - 6, a + 2, x), 1 - sstep(b - 2, b + 6, x), sstep(z0 - 3, z0 + 1, z), 1 - sstep(z1 - 1, z1 + 3, z)));
          }
          return r;
        }
      : null;
    // the crests: where a short join leads into a steeper piece (the lip starts at the join's beginning)
    const crests = [];
    for (let j = 1; j < pieces.length; j++) if (pieces[j][2] && pieces[j][1] > pieces[j - 1][1] + 3) crests.push({ x: xs[j] - pieces[j][2], top: xs[j], to: xs[j] + pieces[j][2] });
    const n = Math.ceil((xEnd - x0) / RES) + 1;
    const S = new Float64Array(n); // tan of the angle: the drop per metre
    const H = new Float64Array(n); // how far below x0 the ground lies
    for (let i = 0; i < n; i++) S[i] = Math.tan(angle(x0 + i * RES) * RAD);
    for (let i = 1; i < n; i++) H[i] = H[i - 1] + 0.5 * (S[i - 1] + S[i]) * RES;
    const len = n - 1;
    const dropAt = (x) => {
      let u = (x - x0) / RES;
      if (u <= 0) return S[0] * u * RES;
      if (u >= len) return H[len] + S[len] * (u - len) * RES;
      const i = u | 0, f = u - i;
      return H[i] + RES * f * (S[i] + 0.5 * (S[i + 1] - S[i]) * f);
    };
    const slopeAt = (x) => {
      let u = (x - x0) / RES;
      if (u <= 0) return S[0];
      if (u >= len) return S[len];
      const i = u | 0, f = u - i;
      return S[i] + (S[i + 1] - S[i]) * f;
    };
    const [sideMax, sideLen, sidePh] = spec.side || [0, 1, 0];
    const sw = (2 * Math.PI) / sideLen;
    const rolls = (spec.rolls || []).map(([a, lx, lz, p, q]) => [a, (2 * Math.PI) / lx, (2 * Math.PI) / lz, p, q]);
    const knolls = (spec.knolls || []).map(([at, a, hl]) => [at * finishX, a, hl]);
    const h = (x, z) => {
      const ang = sideMax * RAD * Math.sin(sw * x + sidePh);
      let y = -dropAt(x) - z * Math.tan(ang) - bankZ(z) * plan.bank(x);
      for (const [a, wx, wz, p, q] of rolls) y += a * Math.sin(wx * x + p) * Math.cos(wz * z + q);
      for (const [xk, a, hl] of knolls) {
        const u = (x - xk) / hl;
        y += a * Math.exp(-u * u);
      }
      return y;
    };
    // the bank of a bend lifts the outside of the piste, and fades out in the forest beyond it, so the hillside
    // there does not climb without end (13.2)
    // (exact on the piste and a little beyond, so the run is not changed by it)
    const bankA = spec.width / 2 + 4, bankL = 20; // (the widest the piste gets)
    function bankZ(z) {
      const a = Math.abs(z);
      return a <= bankA ? z : Math.sign(z) * (bankA + bankL * Math.tanh((a - bankA) / bankL));
    }
    function bankDZ(z) {
      const a = Math.abs(z);
      if (a <= bankA) return 1;
      const t = Math.tanh((a - bankA) / bankL);
      return 1 - t * t;
    }
    const slope = (x, z, out) => {
      const bz = bankZ(z), bdz = bankDZ(z);
      const ang = sideMax * RAD * Math.sin(sw * x + sidePh);
      const t = Math.tan(ang);
      let hx = -slopeAt(x) - z * (1 + t * t) * sideMax * RAD * sw * Math.cos(sw * x + sidePh) - bz * plan.bankD(x);
      let hz = -t - bdz * plan.bank(x);
      for (const [a, wx, wz, p, q] of rolls) {
        hx += a * wx * Math.cos(wx * x + p) * Math.cos(wz * z + q);
        hz -= a * wz * Math.sin(wx * x + p) * Math.sin(wz * z + q);
      }
      for (const [xk, a, hl] of knolls) {
        const u = (x - xk) / hl;
        hx += (a * -2 * u * Math.exp(-u * u)) / hl;
      }
      out[0] = hx;
      out[1] = hz;
      return out;
    };
    // the length along the snow of the centre line, start to finish
    let snowLen = 0;
    for (let x = 0; x < finishX; x += 1) {
      const d = h(x, 0) - h(Math.min(finishX, x + 1), 0), l = Math.min(1, finishX - x);
      snowLen += Math.sqrt(l * l + d * d);
    }
    const hill = { h, slope, angle, finishX, x0, xEnd, width: spec.width, scale, drop: h(0, 0) - h(finishX, 0), steepest: Math.max(...main.map((p) => p[1])), wall, theta: plan.theta, kappa: plan.kappa, warp: plan.warp, bends: plan.bends, widthAt, crests, snowLen };
    if (rough) hill.rough = rough;
    if (spec.treeline) hill.treeX = spec.treeline * finishX;
    // bends that are skied (DOWNHILL.md 3.3): the physics reads kplan
    if (spec.curve) hill.kplan = plan.kappa;
    return hill;
  }

  // The course in plan (13.2): a centre line that bends, as [where (share of the length), degrees (+ turns towards +z),
  // length of the bend along the course m]. Everything is computed in the course's own frame (x along the centre
  // line, z across it): the physics, the setter, the driver. Only what is drawn goes through warp(x, z), which lays
  // that frame along the bending line. The outside of each bend is banked (spec.bank: degrees at the sharpest bend).
  function makePlan(spec, finishX, x0, xEnd) {
    const bends = (spec.plan || []).map(([at, deg, len, bank]) => ({ a: at * finishX, d: deg * RAD, L: len, bank }));
    if (!bends.length) {
      const zero = () => 0;
      return {
        bends,
        theta: zero,
        kappa: zero,
        bank: zero,
        bankD: zero,
        warp: (x, z, out = [0, 0]) => ((out[0] = x), (out[1] = z), out),
      };
    }
    const theta = (x) => {
      let t = 0;
      for (const b of bends) {
        const u = clamp((x - b.a) / b.L, 0, 1);
        t += b.d * u * u * (3 - 2 * u);
      }
      return t;
    };
    const kappa = (x) => {
      let k = 0;
      for (const b of bends) {
        const u = (x - b.a) / b.L;
        if (u > 0 && u < 1) k += (b.d / b.L) * 6 * u * (1 - u);
      }
      return k;
    };
    const kMax = Math.max(...bends.map((b) => (1.5 * Math.abs(b.d)) / b.L));
    const bankMax = Math.tan((spec.bank || 0) * RAD);
    // a bend may carry its own bank (the downhill: 4° above the trees, 7° in the forest); else the hill's, scaled
    const own = bends.some((b) => b.bank != null);
    const bank = own
      ? (x) => {
          let t = 0;
          for (const b of bends) {
            const u = (x - b.a) / b.L;
            // (sin²: the bank comes in and goes out without a kink, which at downhill speed would be a jump)
            if (u > 0 && u < 1) t += Math.tan((b.bank ?? spec.bank ?? 0) * RAD) * Math.sign(b.d) * Math.sin(Math.PI * u) ** 2;
          }
          return t;
        }
      : (x) => (bankMax * kappa(x)) / kMax;
    const bankD = (x) => (bank(x + 0.5) - bank(x - 0.5));
    // the centre line, integrated once
    const D = 0.5, a0 = x0 - 200, n = Math.ceil((xEnd + 400 - a0) / D) + 1;
    const CX = new Float64Array(n), CZ = new Float64Array(n);
    let cx = a0, cz = 0;
    for (let i = 0; i < n; i++) {
      CX[i] = cx;
      CZ[i] = cz;
      const t = theta(a0 + (i + 0.5) * D);
      cx += Math.cos(t) * D;
      cz += Math.sin(t) * D;
    }
    // so that the start (x = 0) is where it always was
    const i0 = Math.round(-a0 / D);
    const ox = CX[i0], oz = CZ[i0];
    for (let i = 0; i < n; i++) {
      CX[i] -= ox;
      CZ[i] -= oz;
    }
    /** The world (x, z) of a point of the course's frame. Far out on the inside of a bend the frame is squeezed, so
     *  it never folds over. */
    const warp = (x, z, out = [0, 0]) => {
      let u = (x - a0) / D;
      let bx, bz;
      if (u <= 0) {
        bx = CX[0] + u * D;
        bz = CZ[0];
      } else if (u >= n - 1) {
        const t = theta(x);
        bx = CX[n - 1] + Math.cos(t) * (u - n + 1) * D;
        bz = CZ[n - 1] + Math.sin(t) * (u - n + 1) * D;
      } else {
        const i = u | 0, f = u - i;
        bx = CX[i] + (CX[i + 1] - CX[i]) * f;
        bz = CZ[i] + (CZ[i + 1] - CZ[i]) * f;
      }
      const t = theta(x), k = kappa(x);
      let zz = z;
      const q = z * k;
      // on the inside of a bend the ground far off is packed together along the course; squeezed early so it never
      // packs to less than 0.57 of its length (the hill's fall would turn into a cliff beside the course)
      if (q > 0.25) zz = (0.25 + 0.18 * (1 - Math.exp(-(q - 0.25) / 0.18))) / k;
      out[0] = bx - zz * Math.sin(t);
      out[1] = bz + zz * Math.cos(t);
      return out;
    };
    return { bends, theta, kappa, bank, bankD, warp };
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The course setter.
  const cache = new Map();

  /** The course for a venue, discipline ('sl' | 'gs') and run (1 | 2): the same every time. */
  function course(venueId, disc, run = 1) {
    const key = `${venueId}/${disc}/${run}`;
    if (cache.has(key)) return cache.get(key);
    const venue = VENUES[venueId];
    if (!venue || !venue[disc]) throw new Error(`alpine-course: no ${disc} at ${venueId}`);
    const spec = venue[disc];
    const seed = spec.seeds[(run - 1) % spec.seeds.length];
    const c = setCourse(venueId, disc, run, seed);
    cache.set(key, c);
    return c;
  }

  /** Set a course from a seed (the checks try seeds through this). */
  function setCourse(venueId, disc, run, seed) {
    const venue = VENUES[venueId];
    const spec = venue[disc];
    const hill = makeHill(spec);
    if (spec.gates && spec.gates.length) return handSet(venueId, disc, run, seed, venue, spec, hill);
    const R = spec.rules ? Object.assign({}, RULES[disc], spec.rules) : RULES[disc];
    // find the spacing that gives the wanted number of gates, the same random draws each time
    let lo = 0, hi = 1, best = null;
    for (let i = 0; i < 18; i++) {
      const q = (lo + hi) / 2;
      const gates = place(hill, R, seed, q);
      if (!best || Math.abs(gates.length - R.target) < Math.abs(best.length - R.target)) best = gates;
      if (gates.length === R.target) break;
      if (gates.length > R.target) lo = q;
      else hi = q;
    }
    const gates = best;
    const n = gates.length;
    const splits = [Math.round(n / 3), Math.round((2 * n) / 3)];
    return {
      venue: venueId,
      disc,
      run,
      seed,
      snow: venue.snow,
      year: venue.year,
      hill,
      gates,
      splits,
      start: { x: 0, z: 0 },
      finishX: hill.finishX,
      width: spec.width,
      key: `${venueId}/${disc}/${run}`,
      sections: gates.sections,
    };
  }

  /**
   * A course placed by hand (the downhill, DOWNHILL.md 4.2): control gates, each two flags `width` apart. The gate's
   * `z` is its left flag (as seen coming down) and `side` is +1, so the passing rule of Race is the slalom's: both
   * feet between z and z + width. `mid` is its middle.
   */
  function handSet(venueId, disc, run, seed, venue, spec, hill) {
    const fx = hill.finishX;
    const gates = spec.gates.map(([at, mid, w], i) => {
      const x = at * fx, z = mid - w / 2;
      return { i, x, z, mid, side: 1, width: w, kind: 'control', y: hill.h(x, mid), section: 0 };
    });
    gates.sections = [{ from: 0, to: fx, wall: false }];
    // the three intermediate times: at the gates nearest 25, 50 and 75 % of the length
    const near = (a) => gates.reduce((b, g) => (Math.abs(g.x - a * fx) < Math.abs(b.x - a * fx) ? g : b)).i;
    const splits = [near(0.25), near(0.5), near(0.75)];
    return { venue: venueId, disc, run, seed, snow: spec.snow || venue.snow, year: venue.year, hill, gates, splits, start: { x: 0, z: 0 }, finishX: fx, width: spec.width, key: `${venueId}/${disc}/${run}`, sections: gates.sections };
  }

  function place(hill, R, seed, q) {
    const r = rng(seed * 7919 + 17);
    const gates = [];
    const along = (x) => Math.cos(hill.angle(x) * RAD);
    const Wd = hill.width;
    const half = Wd / 2 - 5;
    const fx = hill.finishX;
    const xStart = R.first * along(0), endX = fx - R.last * along(fx);
    // sections (13.2): three to five, each with its own rhythm; the wall (13.3) is a section of its own
    const nSec = R.sections[0] + ((r() * (R.sections[1] - R.sections[0] + 1)) | 0);
    let cuts = [];
    for (let i = 1; i < nSec; i++) cuts.push(xStart + ((endX - xStart) * (i + (r() - 0.5) * 0.5)) / nSec);
    const wall = R.wall && hill.wall ? hill.wall : null;
    if (wall) {
      cuts = cuts.filter((c) => c < wall.x0 - 25 || c > wall.x1 + 20);
      cuts.push(wall.x0 - 2, wall.x1 - 4);
    }
    cuts.sort((u, v) => u - v);
    const bounds = [xStart - 1, ...cuts, endX + 1];
    let style = r() < 0.5 ? 0 : 1;
    let zside = r() < 0.5 ? -1 : 1;
    const secs = [];
    for (let i = 0; i < bounds.length - 1; i++) {
      const isWall = wall && bounds[i] === wall.x0 - 2;
      const st = isWall ? R.wall : R.styles[style];
      style = 1 - style;
      // the line moves to the other side of the piste
      zside = -zside;
      const zt = i === 0 ? 0 : zside * (R.wanderShare * (0.45 + 0.55 * r())) * Wd;
      secs.push({ from: bounds[i], to: bounds[i + 1], st, zt, wall: isWall });
    }
    // the figures, one at each change of section, the rest in the middle of the longest sections
    const queue = [];
    for (let i = 0; i < R.hairpins; i++) queue.push('hairpin');
    for (let i = 0; i < R.delays; i++) queue.push('delay');
    for (let i = 0; i < R.flushes; i++) queue.push('flush');
    for (let i = queue.length - 1; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    const figs = [];
    const take = (kind) => {
      const i = queue.indexOf(kind);
      return i >= 0 ? queue.splice(i, 1)[0] : kind;
    };
    secs.forEach((sc, i) => {
      if (sc.wall) {
        // the wall: a delay gate at the lip and a hairpin in the middle
        figs.push({ x: sc.from - 16, kind: take('delay') });
        figs.push({ x: (sc.from + sc.to) / 2, kind: take('hairpin') });
      } else if (i > 0 && queue.length) figs.push({ x: sc.from + 1, kind: queue.shift() });
    });
    const longest = secs.filter((sc) => !sc.wall).sort((u, v) => v.to - v.from - (u.to - u.from));
    for (let i = 0; queue.length && longest.length; i++) {
      const sc = longest[i % longest.length];
      figs.push({ x: sc.from + (sc.to - sc.from) * (0.45 + 0.1 * (i / longest.length)), kind: queue.shift() });
    }
    figs.sort((u, v) => u.x - v.x);
    for (const f of figs) f.n = f.kind === 'hairpin' ? 2 : f.kind === 'flush' ? 3 + (r() < 0.4 ? 1 : 0) : 1;

    let x = xStart;
    let zc = 0;
    let side = r() < 0.5 ? -1 : 1;
    let fi = 0;
    let inFig = null, figLeft = 0;
    while (x < endX) {
      const sc = secs.find((u) => x < u.to) || secs[secs.length - 1];
      const st = sc.st;
      const steep = sstep(18, 26, hill.angle(x));
      let kind = 'open';
      if (!inFig && fi < figs.length && x > figs[fi].x && gates.length > 2) {
        inFig = figs[fi++];
        figLeft = inFig.n;
      }
      const prev = gates[gates.length - 1];
      let z;
      const across = [R.across[0] * st.across, R.across[1] * st.across];
      if (inFig && inFig.kind !== 'delay' && figLeft < inFig.n && prev) {
        // the second (and third) gate of a hairpin or a flush: straight below the one before, on its other side
        kind = inFig.kind;
        z = prev.z + (r() - 0.5) * 0.6;
      } else {
        const off = (across[0] + (across[1] - across[0]) * r()) * (1 + 0.15 * steep) * (inFig && inFig.kind === 'delay' ? 1.6 : 1);
        // the line wanders towards this section's side, a little each gate
        const stepZ = Wd * 0.022 + R.drift;
        zc += clamp(sc.zt - zc, -stepZ, stepZ) + (r() - 0.5) * 2 * R.drift;
        zc = clamp(zc, -half + across[1] / 2, half - across[1] / 2);
        z = zc + (side * off) / 2;
        if (inFig) kind = inFig.kind;
      }
      z = clamp(z, -half, half);
      const width = R.width[0] + (R.width[1] - R.width[0]) * r();
      gates.push({ i: gates.length, x, z, side, width, kind, y: hill.h(x, z), section: secs.indexOf(sc) });
      // a figure's last gate: the course's middle moves so the next gate swings back as usual
      if (inFig) {
        figLeft--;
        if (figLeft <= 0) {
          zc = clamp(z - (side * (across[0] + across[1])) / 4, -half, half);
          inFig = null;
        }
      }
      side = -side;
      // how far to the next gate, along the slope
      let d;
      const nextFig = inFig && figLeft > 0 && inFig.kind !== 'delay' ? inFig : null;
      const rr = r();
      if (nextFig) d = R.hair[0] + (R.hair[1] - R.hair[0]) * rr;
      else if (!inFig && fi < figs.length && figs[fi].kind === 'delay' && x + R.along[1] * st.along > figs[fi].x) d = R.delayAlong[0] + (R.delayAlong[1] - R.delayAlong[0]) * rr;
      // after a delay gate the skier comes back across: room for it
      else if (kind === 'delay') d = R.delayAlong[0] + (R.delayAlong[1] - R.delayAlong[0]) * rr * 0.7;
      else d = (R.along[0] + (R.along[1] - R.along[0]) * rr * q) * st.along;
      x += d * along(x);
    }
    gates.sections = secs.map((sc) => ({ from: sc.from, to: sc.to, wall: !!sc.wall }));
    // no two turning poles too close
    for (let i = 1; i < gates.length; i++) {
      const a = gates[i - 1], b = gates[i];
      const dd = Math.hypot(b.x - a.x, b.z - a.z);
      if (dd < R.minPole) b.x = a.x + Math.sqrt(R.minPole * R.minPole - (b.z - a.z) ** 2) + 0.01;
      b.y = hill.h(b.x, b.z);
    }
    return gates;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // One run: the clock, the start, the gates, the splits, the finish.
  const START_BONUS = 0.45; // m/s for a start right on the beep (5.1)
  const STANCE = (theta) => 0.25 + 0.35 * sstep(0, 60, Math.abs(theta));

  class Race {
    /** opts: { dt, grip (easy: 1.12), straddle (easy: 0.25 m of forgiveness), snow (the venue's unless given),
     *  help (balance, 13.1: easy 0.7, normal 0.3, hard 0), zone (easy 1.5), balance (false: off) } */
    constructor(course, kit, opts = {}) {
      this.course = course;
      this.kit = kit;
      this.dt = opts.dt || Phys.DT;
      this.forgive = opts.straddle || 0;
      this.snow = opts.snow || course.snow;
      this.phys = Phys.create({ ground: course.hill, ski: kit, snow: this.snow, x: course.start.x, z: course.start.z, psi: 0, grip: opts.grip || 1, help: opts.help || 0, zone: opts.zone || 1, balance: opts.balance });
      this.state = 'start'; // start | run | finished | out
      this.t = 0; // the race clock, from the wand
      this.time = null; // the finish time, s
      this.next = 0; // the next gate
      this.passed = [];
      this.splits = [];
      this.why = null;
      this.pushes = 0;
      // the start: the last beep (1994) or the starter's "go" (1952) comes `goAt` s after the run opens. A press before
      // it does nothing; a press on it gives up to 0.6 m/s more, fading out by 0.4 s late (5.1)
      this.goAt = opts.goAt ?? 1.0;
      this.pre = 0;
      this.startQ = 0;
      this.startLate = null;
      this.lastPush = 0;
      this.prevAction = false;
      this.events = []; // what happened this step, for the picture and the sound: { type, gate?, ... }
      this.stats = { path: 0, vmax: 0, gmax: 0, gsum: 0, skid: 0, air: 0, stumbles: 0, minMargin: 9, flights: [], prejumps: 0, deep: 0 };
      this.dh = course.disc === 'dh';
      this.outT = 0;
    }

    get gate() {
      return this.course.gates[this.next] || null;
    }

    /** One fixed step. inp = { steer, tuck, action } (action: Space or the upper button, held). */
    step(inp) {
      const dt = this.dt;
      const p = this.phys;
      this.events.length = 0;
      const press = !!inp.action && !this.prevAction;
      this.prevAction = !!inp.action;
      if (this.state === 'start') {
        this.pre += dt;
        if (press && this.pre >= this.goAt - 1e-9) {
          const late = this.pre - this.goAt;
          const q = late <= 0.1 ? 1 : clamp(1 - (late - 0.1) / 0.3, 0, 1);
          this.startQ = q;
          this.startLate = late;
          this.state = 'run';
          this.t = 0;
          Phys.push(p, 1.6 + START_BONUS * q);
          this.lastPush = 0;
          this.events.push({ type: 'wand', quality: q, late });
        }
        return;
      }
      const x0 = p.x, z0 = p.z, psi0 = p.psi, th0 = p.theta, t0 = this.t;
      let pivot = !!inp.action;
      // the first metres: Space is a pole push, not a pivot
      if (this.state === 'run' && p.x < 15 && this.pushes < 3) {
        pivot = false;
        if (press) {
          const gap = this.t - this.lastPush;
          const qual = clamp(1 - Math.abs(gap - 0.45) / 0.35, 0.8, 1);
          Phys.push(p, 0.9 * qual);
          this.pushes++;
          this.lastPush = this.t;
          this.events.push({ type: 'push', quality: qual });
        }
      }
      let input = { steer: inp.steer, tuck: inp.tuck, pivot, weight: inp.weight, prejump: !!inp.prejump };
      if (this.state !== 'run') {
        input = { steer: 0, tuck: false, pivot: false, upright: true };
        // after the line, or after going out, balance no longer counts
        p.balOn = false;
      }
      Phys.step(p, input, dt);
      if (this.state !== 'run') {
        // standing up and braking after the line, or after going out
        const k = Math.max(0, 1 - (this.state === 'out' ? 1.6 : 0.9) * dt);
        p.vx *= k;
        p.vy *= k;
        p.vz *= k;
        p.speed *= k;
        this.outT += dt;
        return;
      }
      this.t += dt;
      const st = this.stats;
      st.path += p.speed * dt;
      st.vmax = Math.max(st.vmax, p.speed);
      if (!p.air) {
        // the peak load as a body feels it: smoothed over a few hundredths, not one step's spike
        this.gSmooth = this.gSmooth == null ? p.load : this.gSmooth + (p.load - this.gSmooth) * Math.min(1, dt / 0.05);
        st.gmax = Math.max(st.gmax, this.gSmooth);
        st.gsum += p.load * dt;
      } else st.air += dt;
      // each flight's length (the downhill's crests, DOWNHILL.md 4.4)
      if (p.event === 'land' && p.airT > 0) st.flights.push(p.airT);
      if (p.preHit > (this.preSeen ?? -9)) {
        this.preSeen = p.preHit;
        st.prejumps++;
        this.events.push({ type: 'prejump' });
      }
      if (Math.abs(p.delta) > 8 * RAD && p.speed > 3) st.skid += dt;
      if (p.stumbles > st.stumbles) {
        st.stumbles = p.stumbles;
        this.events.push({ type: 'stumble' });
      }
      if (p.event === 'land') this.events.push({ type: 'land', speed: p.landed });
      if (p.event === 'fall' || p.fallen) return this.out('fall');
      const hill = this.course.hill;
      const half = (hill.widthAt ? hill.widthAt(p.x) : this.course.width) / 2;
      if (this.dh && hill.treeX && p.x < hill.treeX && Math.abs(p.z) > half - 0.5) {
        // above the trees the piste is marked by branches on open snow: beyond them deep snow brakes him hard, and 15 m
        // out he is off the course (DOWNHILL.md 6)
        const k = Math.max(0, 1 - 1.1 * dt);
        p.vx *= k;
        p.vy *= k;
        p.vz *= k;
        p.speed *= k;
        st.deep += dt;
        if (!this.inDeep) this.events.push({ type: 'deep' });
        this.inDeep = true;
        if (Math.abs(p.z) > half + 15) return this.out('fall', 'deep');
      } else if (Math.abs(p.z) > half - 0.5) {
        Phys.knock(p, 0.6);
        p.fallen = true;
        return this.out('fall', this.dh ? 'trees' : 'net');
      } else this.inDeep = false;
      if (this.t > 6 && p.speed < 0.3) return this.out('fall', 'stopped');

      // the gates crossed in this step
      const gates = this.course.gates;
      while (this.next < gates.length && p.x >= gates[this.next].x) {
        const g = gates[this.next];
        const f = (g.x - x0) / (p.x - x0 || 1e-9);
        const z = z0 + (p.z - z0) * f;
        const psi = psi0 + (p.psi - psi0) * f;
        const w = STANCE(th0 + (p.theta - th0) * f) / 2;
        const zA = z + Math.cos(psi) * w, zB = z - Math.cos(psi) * w;
        const mA = (zA - g.z) * g.side, mB = (zB - g.z) * g.side;
        const mc = (z - g.z) * g.side;
        st.minMargin = Math.min(st.minMargin, Math.min(mA, mB));
        const fg = this.forgive;
        const inA = mA >= -fg && mA <= g.width, inB = mB >= -fg && mB <= g.width;
        const tAt = t0 + f * dt;
        if (inA && inB) {
          this.passed.push({ gate: g.i, t: tAt, margin: mc });
          this.events.push({ type: 'gate', gate: g.i, margin: mc });
          this.contact(g, mc);
        } else if (this.dh || (mA < -fg && mB < -fg) || (mA > g.width && mB > g.width)) {
          // (a control gate of the downhill has no turning pole to straddle: a foot outside a flag is a missed gate)
          this.next++;
          return this.out('missed', null, g.i);
        } else {
          this.next++;
          return this.out('straddle', null, g.i);
        }
        this.next++;
        const si = this.course.splits.indexOf(this.next - 1);
        if (si >= 0) {
          this.splits[si] = tAt;
          this.events.push({ type: 'split', n: si, t: tAt });
        }
      }

      // the finish line
      const fx = this.course.finishX;
      if (p.x >= fx && x0 < fx) {
        if (this.next < gates.length) return this.out('missed', null, this.next);
        const f = (fx - x0) / (p.x - x0 || 1e-9);
        this.time = t0 + f * dt;
        this.state = 'finished';
        this.outT = 0;
        this.events.push({ type: 'finish', t: this.time });
      }
    }

    contact(g, mc) {
      const p = this.phys;
      if (g.kind === 'control') {
        // the downhill's rigid gate poles (DOWNHILL.md 4.2): the nearer flag; a pole on the body knocks him back
        const m = Math.min(mc, g.width - mc);
        if (m < 1.2) this.events.push({ type: 'panel', gate: g.i, hard: m < 0.3, stiff: true, flag: mc < g.width / 2 ? 0 : 1 });
        if (m < 0.3) {
          Phys.knock(p, 0.15, true);
          if (p.balOn) p.bal -= 0.5 * p.balZ;
        }
        return;
      }
      if (this.course.year === 1952) {
        // stiff wooden poles that do not fold: the body goes round them, and a pole taken on the body stops him short
        if (mc < 1.2) this.events.push({ type: this.course.disc === 'sl' ? 'pole' : 'panel', gate: g.i, hard: mc < 0.3, stiff: true });
        if (mc < 0.3) Phys.knock(p, 0.15, true);
        return;
      }
      if (this.course.disc === 'sl') {
        if (mc < 1.4) this.events.push({ type: 'pole', gate: g.i, hard: mc < 0.22 });
        if (mc < 0.22) Phys.knock(p, 0.1);
      } else {
        if (mc < 1.3) this.events.push({ type: 'panel', gate: g.i, hard: mc < 0.3 });
        if (mc < 0.3) Phys.knock(p, 0.15, true);
      }
    }

    out(why, detail, gate) {
      this.state = 'out';
      this.why = why;
      this.whyDetail = detail || null;
      this.outGate = gate == null ? null : gate;
      this.outT = 0;
      this.events.push({ type: 'out', why, detail, gate });
    }

    /** The result as vgp.alpine.run returns it. */
    result() {
      if (this.state === 'finished') return { status: 'ok', time: Math.round(this.time * 1000) / 1000, splits: this.splits.slice() };
      return { status: this.why === 'fall' ? 'dnf' : 'dsq', time: null, splits: this.splits.slice(), why: this.why, detail: this.whyDetail, gate: this.outGate };
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The scripted driver (section 6.4): a reference line beside each turning pole and a little above it, joined by
  // two arcs between each pair of gates. It steers by trying each edge input on a copy of the skier for a short look
  // ahead and keeping the one that stays closest to the line and clears the next gate. Same inputs as the player.

  const DRIVE = {
    sl: { clear: 0.5, lead: 1.4, look: 0.8, hold: 0.2, every: 0.1, wGate: 40, ff: 0.2, kh: 4, kz: 1.5, wSpeed: 1, wOver: 1, gripUse: 1.3, brake: 3, wPivot: 10, foot: 0.25, turnTime: 0.6, balDelay: 0.12, balGain: 4, startLate: 0.45 },
    gs: { clear: 1.1, lead: 3.5, look: 1.0, hold: 0.25, every: 0.1, wGate: 20, ff: 0.25, kh: 3, kz: 0.8, wSpeed: 1, wOver: 1, gripUse: 1.15, brake: 3, wPivot: 6, foot: 0.6, turnTime: 0.9, balDelay: 0.12, balGain: 4, startLate: 0.45 },
    // the downhill (DOWNHILL.md 4.3): a long look ahead; its line through each gate is the middle third, on the inside
    // of the bend (`inside`, a share of the gate's width). tuckUse: how much of the crouched edge's grip it trusts
    // when it decides to crouch. preAt: how long before the snow drops away it pre-jumps (s).
    dh: { clear: 0, lead: 0, look: 1.6, hold: 0.3, every: 0.1, wGate: 20, ff: 0.3, kh: 2, kz: 0.5, wSpeed: 1, wOver: 1, gripUse: 0.9, brake: 2.5, wPivot: 4, foot: 0.8, turnTime: 1.2, balDelay: 0.12, balGain: 4, startLate: 0.45, inside: 1 / 6, tuckUse: 0.7, tuckLook: 1.6, preAt: 0.3, brakeSkid: 5, tuckTry: 1 },
  };

  // The driver under a player's hands (the edge assist, alpine.js): more careful than the driver alone, because a hand
  // is a little late and now and then wrong: less of the grip used, more time for an edge change, earlier braking.
  // vikersund-gp/alpine/assist.mjs measures what a person can ski with these.
  const ASSIST = {
    sl: { gripUse: 1.0, turnTime: 0.75, brake: 2.4 },
    // mix 0.5: in giant slalom the hand's own edge counts for half (it was skiable by hand before the assist)
    gs: { gripUse: 1.0, turnTime: 1.0, brake: 2.4, mix: 0.5 },
    // the downhill: long bends held on the edge for seconds, which keys that are on or off cannot do; all assist
    dh: { gripUse: 0.9, brake: 2.2, mix: 0.97 },
  };

  /**
   * The downhill's line (DOWNHILL.md 4.3): through the middle third of each control gate, on the inside of the bend
   * there, joined by a smooth curve (Catmull-Rom in z over x). Same interface as makeLine.
   */
  function makeLineDH(course, inside) {
    const g = course.gates, hill = course.hill;
    const pts = [{ x: course.start.x - 5, z: course.start.z }];
    for (let i = 0; i < g.length; i++) {
      // the inside of the bend in plan near the gate, else the middle
      let k = 0;
      for (let d = -25; d <= 25; d += 5) k += hill.kplan ? hill.kplan(g[i].x + d) : 0;
      const side = Math.abs(k) > 0.004 ? Math.sign(k) : 0;
      pts.push({ x: g[i].x, z: g[i].mid + side * inside * g[i].width, gate: i });
    }
    pts.push({ x: course.finishX + 30, z: g[g.length - 1].mid });
    const n = pts.length;
    // the slope at each point
    const m = pts.map((p, i) => (i === 0 || i === n - 1 ? 0 : (pts[i + 1].z - pts[i - 1].z) / (pts[i + 1].x - pts[i - 1].x)));
    const xs = pts.map((p) => p.x);
    const seg = (x) => {
      let lo = 0, hi = n - 2;
      if (x <= xs[0]) return 0;
      if (x >= xs[hi]) return hi;
      while (lo < hi) {
        const k = (lo + hi + 1) >> 1;
        if (xs[k] <= x) lo = k;
        else hi = k - 1;
      }
      return lo;
    };
    const at = (x, out) => {
      const i = seg(x);
      const a = pts[i], b = pts[i + 1];
      const L = b.x - a.x;
      const t = clamp((x - a.x) / L, 0, 1);
      const t2 = t * t, t3 = t2 * t;
      const m0 = m[i] * L, m1 = m[i + 1] * L;
      const z = (2 * t3 - 3 * t2 + 1) * a.z + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b.z + (t3 - t2) * m1;
      if (out) {
        out[0] = z;
        out[1] = ((6 * t2 - 6 * t) * a.z + (3 * t2 - 4 * t + 1) * m0 + (-6 * t2 + 6 * t) * b.z + (3 * t2 - 2 * t) * m1) / L;
        out[2] = ((12 * t - 6) * a.z + (6 * t - 4) * m0 + (-12 * t + 6) * b.z + (6 * t - 2) * m1) / (L * L);
        return out;
      }
      return z;
    };
    return { pts, at };
  }

  /**
   * How long until the snow falls away from under a skier at x (DOWNHILL.md 3.2): the first place ahead where the
   * load would go to nothing at his speed, in seconds (Infinity if none within `maxT`). The driver pre-jumps by it,
   * and easy difficulty for the player.
   */
  function takeoffIn(hill, x, z, v, maxT = 1) {
    if (v < 5) return Infinity;
    const o = [0, 0];
    for (let d = 0; d <= v * maxT; d += 0.5) {
      const xa = x + d;
      const h0 = hill.h(xa, z), hp = hill.h(xa + 0.5, z), hm = hill.h(xa - 0.5, z);
      const ht = hp - hm, htt = (hp - 2 * h0 + hm) / 0.25;
      const kap = htt / Math.pow(1 + ht * ht, 1.5);
      hill.slope(xa, z, o);
      const ny = 1 / Math.sqrt(o[0] * o[0] + 1 + o[1] * o[1]);
      if (Phys.G * ny + v * v * kap <= 0) return d / v;
    }
    return Infinity;
  }

  function makeLine(course, clear, lead) {
    const g = course.gates;
    const pts = [{ x: course.start.x - 5, z: course.start.z }];
    for (let i = 0; i < g.length; i++) pts.push({ x: g[i].x - lead, z: g[i].z + g[i].side * clear, gate: i });
    const last = g[g.length - 1];
    pts.push({ x: course.finishX + 30, z: last.z * 0.5 });
    // a parabola from each point to the next: steady curvature, flat at the points (the apex of each turn).
    // The apex sits `lead` above the gate, so push it out by what the line gives back before the pole.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < pts.length - 1; i++) {
        if (pts[i].gate == null) continue;
        const gi = g[pts[i].gate];
        const nx = pts[i + 1];
        const L = nx.x - pts[i].x;
        const t = clamp(lead / L, 0, 0.5);
        const give = ((1 - Math.cos(Math.PI * t)) / 2) * Math.abs(nx.z - pts[i].z);
        pts[i].z = gi.z + gi.side * (clear + give);
      }
    }
    const xs = pts.map((p) => p.x);
    const seg = (x) => {
      let lo = 0, hi = pts.length - 2;
      if (x <= xs[0]) return 0;
      if (x >= xs[hi]) return hi;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (xs[m] <= x) lo = m;
        else hi = m - 1;
      }
      return lo;
    };
    const at = (x, out) => {
      const i = seg(x);
      const a = pts[i], b = pts[i + 1];
      const L = b.x - a.x;
      const t = clamp((x - a.x) / L, 0, 1);
      const dz = b.z - a.z;
      // half a cosine: flat at each apex, the curvature passing smoothly through nothing between them
      const c = Math.cos(Math.PI * t), sn = Math.sin(Math.PI * t);
      const z = a.z + (dz * (1 - c)) / 2;
      const d1 = (dz * Math.PI * sn) / (2 * L);
      const d2 = (dz * Math.PI * Math.PI * c) / (2 * L * L);
      if (out) {
        out[0] = z;
        out[1] = d1;
        out[2] = d2;
        return out;
      }
      return z;
    };
    return { pts, at };
  }

  const STEERS = [-1, -0.75, -0.55, -0.4, -0.25, -0.12, 0, 0.12, 0.25, 0.4, 0.55, 0.75, 1];
  const ln = [0, 0, 0];
  const fl3 = [0, 0, 0];
  const ln3 = [0, 0, 0];

  class Driver {
    constructor(course, kit, opts = {}) {
      const ski = Phys.SKIS[kit];
      const D = Object.assign({}, DRIVE[course.disc], opts);
      // old skis skid wider round the pole
      const old = ski.era < 2000 ? (ski.era < 1960 ? 2 : 1) : 0;
      this.clear = D.clear + (course.disc === 'sl' ? 0.12 : 0.3) * old;
      this.lead = D.lead + (course.disc === 'sl' ? 0.3 : 0.8) * old;
      // stiff gates (1952) do not fold out of the way: the body must go round the pole, not the feet only
      this.stiff = course.year === 1952;
      this.D = D;
      this.ski = ski;
      this.course = course;
      this.dh = course.disc === 'dh';
      // the downhill's switches for the check: prejump false never pre-jumps; crouch false never crouches, 'always' always
      this.prejump = D.prejump !== false;
      this.crouch = D.crouch ?? true;
      this.preCrest = -1;
      this.line = this.dh ? makeLineDH(course, D.inside) : makeLine(course, this.clear, this.lead);
      this.plan = this.speedPlan(Phys.SNOW[D.snow || course.snow]);
      this.cur = { steer: 0, tuck: false, action: false };
      this.nextT = -1;
      this.pushAt = [0, 0.45, 0.9, 1.35];
      this.rdt = 1 / 60;
    }

    /**
     * The fastest speed at each metre of the line: what the edge can hold round the line's bend there, and what can
     * still be scrubbed off before the next tight bend.
     */
    speedPlan(snow) {
      const hill = this.course.hill;
      const x0 = 0, x1 = this.course.finishX + 20, step = 0.5;
      const n = Math.ceil((x1 - x0) / step) + 1;
      const v = new Float64Array(n);
      const steepK = new Float64Array(n);
      const o = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const x = x0 + i * step;
        let k = 0;
        // the bend over the next metre or so (an edge is set for a stretch, not a point)
        for (let d = -1; d <= 1; d += 0.5) {
          this.line.at(x + d, o);
          // on a hill whose bends are skied (the downhill) the bend in plan is part of the turn
          k = Math.max(k, Math.abs(o[2] / Math.pow(1 + o[1] * o[1], 1.5) + (hill.kplan ? hill.kplan(x + d) : 0)));
        }
        // on a steep wall (13.3) the edge also holds the skier against the slope across his line, and braking
        // fights gravity: the plan leaves that margin above 24°
        const a = hill.angle(x) * RAD;
        const wallK = sstep(24, 34, a / RAD) * Math.sin(a) * Phys.G;
        const grip = Math.max(0.2 * Phys.G, this.D.gripUse * snow.muEdge * (this.ski.edge || 1) * Phys.G * Math.cos(a) - 0.55 * wallK);
        v[i] = Math.min(45, Math.sqrt(grip / Math.max(k, 1e-4)));
        steepK[i] = wallK;
      }
      // an edge change takes its time: two turns close together (a hairpin, a flush) need a slower skier
      const pts = this.line.pts;
      for (let j = 1; j < pts.length - 2; j++) {
        const d = pts[j + 1].x - pts[j].x;
        const cap = d / this.D.turnTime;
        for (let i = Math.max(0, Math.floor((pts[j].x - 4 - x0) / step)); i < n && x0 + i * step < pts[j + 1].x; i++) v[i] = Math.min(v[i], cap);
      }
      // (the downhill: a skid brakes at brakeSkid, less what the slope gives back, so it brakes early on a pitch)
      const bs = this.D.brakeSkid;
      const slopeK = (i) => {
        const a = hill.angle(x0 + i * step) * RAD;
        return Phys.G * (Math.sin(a) - snow.muK * Math.cos(a));
      };
      for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * Math.max(0.8, bs ? bs - slopeK(i) : this.D.brake - 0.35 * steepK[i]) * step));
      return { x0, step, v, at: (x) => v[clamp(Math.round((x - x0) / step), 0, n - 1)] };
    }

    /** The input for this step of `race`. */
    input(race) {
      const p = race.phys;
      // an ordinary start: 0.45 s after the beep, past the bonus (the times of REFERENCE do not depend on it)
      if (race.state === 'start') return { steer: 0, tuck: false, action: race.pre >= race.goAt + this.D.startLate - 1e-9 && !race.prevAction };
      if (race.state !== 'run') return { steer: 0, tuck: false, action: false };
      // three pole pushes out of the start, 0.45 s apart
      if (race.pushes < 3 && p.x < 15) {
        const due = race.t >= this.pushAt[race.pushes + 1] - 1e-9;
        return { steer: 0, tuck: false, action: due && !race.prevAction };
      }
      if (race.t >= this.nextT - 1e-9) {
        this.nextT = race.t + this.D.every;
        this.decide(race);
      }
      this.cur.weight = this.balanceFor(p, race.dt);
      this.cur.prejump = false;
      if (this.dh && !p.air) {
        // pre-jump every crest, `preAt` s before the snow drops away (DOWNHILL.md 4.3)
        const tt = takeoffIn(this.course.hill, p.x, p.z, p.speed, 0.6);
        if (tt < this.D.preAt && p.x > this.preCrest) {
          this.preCrest = p.x + p.speed * tt + 25;
          if (this.prejump) this.cur.prejump = true;
        }
      }
      return this.cur;
    }

    /**
     * Balance (13.1): the driver answers the marker with a short delay, as a person does: it sees the marker and the
     * push as they were `D.balDelay` ago, cancels the push and pulls the marker back to the middle.
     */
    balanceFor(p, dt) {
      if (!p.balOn) return 0;
      const n = Math.max(1, Math.round(this.D.balDelay / dt));
      const h = this.balHist || (this.balHist = { b: new Float64Array(n), u: new Float64Array(n), i: 0 });
      const k = h.i % n;
      const b = h.i >= n ? h.b[k] : 0, u = h.i >= n ? h.u[k] : 0;
      h.b[k] = p.bal;
      h.u[k] = p.balPush;
      h.i++;
      return clamp((-u - this.D.balGain * b) / Phys.BAL.rate, -1, 1);
    }

    /** Try each input on a copy of the skier for a short look ahead; keep the cheapest. */
    decide(race) {
      const p = race.phys;
      const D = this.D;
      const line = this.line;
      const gates = this.course.gates;
      const disc = this.course.disc;
      line.at(p.x, ln);
      const err = p.z - ln[0];
      // tuck when the line ahead is nearly straight (giant slalom only)
      let tuck = false;
      if (disc === 'gs' && Math.abs(err) < 0.8) {
        let kmax = 0;
        for (let d = 0; d <= p.speed * 1.0; d += 2) kmax = Math.max(kmax, Math.abs(line.at(p.x + d, ln)[2]));
        tuck = kmax < 0.012;
      } else if (this.dh) {
        // the downhill: crouch whenever the bend ahead (with the bend in plan) is under what the crouched edge holds,
        // and the plan does not ask to slow down (DOWNHILL.md 4.3)
        // (and whenever the turn it needs is well inside what the stiff, crouched legs can steer)
        const hill = this.course.hill;
        const v = Math.max(5, p.speed);
        let kmax = 0;
        for (let d = 0; d <= v * this.D.tuckLook; d += 2) {
          line.at(p.x + d, ln);
          kmax = Math.max(kmax, Math.abs(ln[2] + (hill.kplan ? hill.kplan(p.x + d) : 0)));
        }
        const P = this.ski, S = Phys.SNOW[this.course.snow];
        const muT = S.muFlat + (S.muEdge * (P.edge || 1) - S.muFlat) * sstep(0, 45, P.phiTuck);
        const rateT = v / (P.R * Math.cos(P.phiTuck * RAD)) + (P.tuckSteer || 1) * P.omega * 0.5;
        tuck = this.crouch === 'always' || (this.crouch && Math.abs(err) < 2 && kmax * v * v < this.D.tuckUse * muT * Phys.G && kmax * v < 0.6 * rateT && p.speed < this.plan.at(p.x + v * 1.5) - 0.5);
      }
      const cands = this.cands || (this.cands = []);
      cands.length = 0;
      // `hands` (the edge assist, alpine.js): the player holds a side and perhaps Space; only inputs on that side are
      // tried, so the driver sets how hard the edge bites and the player decides which way and when
      const hands = this.hands;
      const sideOk = (s) => !hands || (hands.side === 0 ? Math.abs(s) <= 0.12 : s * hands.side >= 0.12);
      if (!hands || !hands.skid) for (const s of STEERS) if (sideOk(s)) cands.push({ steer: s, pivot: false });
      // a skid, to save a late line or to scrub speed before a tight bend (with Space held: nothing but skids)
      // (crouched through everything, as the check tries it: never standing up, so no skid either)
      if (!hands) {
        if (this.crouch !== 'always') for (const s of [-1, -0.5, 0.5, 1]) cands.push({ steer: s, pivot: true });
      } else for (const s of hands.side ? [0.5 * hands.side, hands.side] : hands.skid ? [-0.25, 0, 0.25] : []) cands.push({ steer: s, pivot: true });
      let best = null, bestCost = Infinity;
      for (const c of cands) {
        c.cost = this.tryInput(race, c, tuck && !c.pivot);
        if (c.cost < bestCost) {
          bestCost = c.cost;
          best = c;
        }
      }
      // the downhill: the crouch is tried both ways for the best input, so the driver crouches where it pays and
      // stands where the crouch's stiff steering would cost the line (DOWNHILL.md 4.3)
      const tt = D.tuckTry || 0;
      if (this.dh && this.crouch === true && !best.pivot && p.speed > 8 && (tt === 2 || (tt === 1 && !tuck))) {
        const other = this.tryInput(race, best, !tuck);
        if (other < bestCost - (tuck ? 0 : 0.05)) tuck = !tuck;
      }
      // between the tried inputs: the bottom of a parabola through the best and its neighbours, so a small change
      // in the state makes a small change in the input (and the run hardly depends on the step size)
      let steer = best.steer;
      const bi = cands.indexOf(best);
      if (!best.pivot && bi > 0 && bi < cands.length - 1 && !cands[bi - 1].pivot && !cands[bi + 1].pivot) {
        const a = cands[bi - 1], b = cands[bi + 1];
        const d1 = best.steer - a.steer, d2 = b.steer - best.steer;
        const ca = a.cost, cb = best.cost, cc = b.cost;
        const den = d2 * (ca - cb) + d1 * (cc - cb);
        if (den > 1e-9) steer = clamp(best.steer + (d2 * d2 * (ca - cb) - d1 * d1 * (cc - cb)) / (2 * den), a.steer, b.steer);
      }
      this.cur = { steer, tuck: tuck && !best.pivot, action: best.pivot };
    }

    /** The cost of one input tried on a copy of the skier for the look ahead (lower is better). */
    tryInput(race, c, tuck) {
      const p = race.phys, D = this.D, line = this.line, gates = this.course.gates;
      const steps = Math.round(D.look / this.rdt);
      const first = Math.round(D.hold / this.rdt);
      const q = this.scratch || (this.scratch = Phys.clone(p));
      const inp = this.tryInp || (this.tryInp = { steer: 0, tuck: false, pivot: false });
      Phys.clone(p, q);
      let cost = 0;
      let gi = race.next;
      inp.steer = c.steer;
      inp.pivot = c.pivot;
      inp.tuck = tuck;
      for (let k = 1; k <= steps; k++) {
        const xo = q.x, zo = q.z;
        // after the tried input, a plain follower: it makes the look ahead a fair guess of what comes next
        if (k > first && (k - first) % 3 === 1) {
          inp.steer = this.follow(q);
          inp.pivot = false;
        }
        inp.weight = q.balOn ? clamp((-q.balPush - D.balGain * q.bal) / Phys.BAL.rate, -1, 1) : 0;
        Phys.step(q, inp, this.rdt);
        if (q.fallen || q.stumbleT > 0) {
          cost += 1e4;
          break;
        }
        while (gi < gates.length && q.x >= gates[gi].x) {
          const g = gates[gi];
          const f = (g.x - xo) / (q.x - xo || 1e-9);
          if (g.kind === 'control') {
            // both feet well inside the two flags, and the body clear of either pole
            const zc = zo + (q.z - zo) * f - g.z, half = (STANCE(q.theta) / 2) * Math.abs(Math.cos(q.psi));
            const m = Math.min(zc - half, g.width - zc - half);
            if (m < D.foot) cost += D.wGate * (D.foot - m) * (D.foot - m) + (m < 0.06 ? 300 : 0);
            gi++;
            continue;
          }
          // the inner foot: the one that could end up on the wrong side of the pole
          const m = (zo + (q.z - zo) * f - g.z) * g.side - (STANCE(q.theta) / 2) * Math.abs(Math.cos(q.psi));
          const want = D.foot;
          if (m < want) cost += D.wGate * (want - m) * (want - m) + (m < 0.06 ? 60 : 0);
          if (this.stiff) {
            // the middle of the body against a pole that does not give (Race.contact: a hit inside 0.3 m)
            const mc = m + (STANCE(q.theta) / 2) * Math.abs(Math.cos(q.psi));
            if (mc < 0.45) cost += D.wGate * 4 * (0.45 - mc) + (mc < 0.32 ? 300 : 0);
          }
          gi++;
        }
        if (k % 3 === 0) {
          line.at(q.x, ln);
          const e = q.z - ln[0];
          cost += e * e * (0.5 + k / steps);
          const over = q.speed - this.plan.at(q.x);
          if (over > 0) cost += D.wOver * over * over;
        }
      }
      line.at(q.x, ln);
      const hv = Math.atan2(q.vz, q.vx) - Math.atan(ln[1]);
      cost += 4 * hv * hv;
      // speed kept is time won, up to what the next bends allow
      cost -= D.wSpeed * Math.min(q.speed, this.plan.at(q.x));
      // and never come to a stop across the hill (a steep wall, 13.3): slow and turned past the traverse is a dead end
      if (q.speed < 4) cost += 25 * (4 - q.speed) * (4 - q.speed);
      const across = Math.abs(Math.atan2(q.vz, q.vx));
      if (across > 1.2) cost += 60 * (across - 1.2) * (across - 1.2);
      if (c.pivot) cost += D.wPivot;
      return cost;
    }

    /** Follow the line: its curvature a little ahead (the edge needs time to build), plus heading and side errors. */
    follow(q) {
      const D = this.D;
      const v = Math.max(3, q.speed);
      const fl = this.line.at(q.x + v * D.ff, fl3);
      const kap = fl[2] / Math.pow(1 + fl[1] * fl[1], 1.5);
      const l = this.line.at(q.x, ln3);
      const eh = Math.atan(l[1]) - Math.atan2(q.vz, q.vx);
      const ez = l[0] - q.z;
      // the turn rate wanted, then the edge input that gives it (section 4.4 inverted)
      const kp = this.course.hill.kplan ? this.course.hill.kplan(q.x + v * D.ff) : 0;
      const rate = v * (kap + kp) + D.kh * eh + D.kz * ez;
      return this.steerFor(q, rate);
    }

    /** The steer that makes the skis turn at `rate` rad/s: a halving search on the turning relation. */
    steerFor(q, rate) {
      const P = q.ski;
      const c = clamp(q.N / (0.5 * Phys.G), 0, 1);
      const lim = Math.min(P.phiMax, Math.abs(q.theta) + Phys.BODY.angulation + 8);
      const legs = P.omega * (P.tuckSteer ? 1 - (1 - P.tuckSteer) * q.stance : 1);
      const w = Math.abs(rate);
      const turn = (u) => {
        const phi = u * lim;
        return (Phys.sstep(3, 14, phi) * c * q.speed) / (P.R * Math.cos(phi * RAD)) + u * legs * c * (1 - P.fade * Phys.sstep(20, 60, phi));
      };
      let lo = 0, hi = 1;
      if (turn(1) < w) return Math.sign(rate);
      for (let i = 0; i < 10; i++) {
        const m = (lo + hi) / 2;
        if (turn(m) < w) lo = m;
        else hi = m;
      }
      return Math.sign(rate) * hi;
    }
  }

  /** Ski a course with the driver from the start to the end. Returns the race (with its stats) and the line it took. */
  function drive(course, kit, opts = {}) {
    const race = new Race(course, kit, opts);
    const drv = new Driver(course, kit, Object.assign({ snow: opts.snow }, opts.driver));
    const path = [];
    let k = 0;
    const limit = 400 / race.dt;
    while ((race.state === 'start' || race.state === 'run') && k++ < limit) {
      race.step(drv.input(race));
      if (opts.path && k % 6 === 0) path.push(race.phys.x, race.phys.z);
    }
    return { race, path, driver: drv };
  }

  // The driver's times, worked out ahead: a run takes the driver one to three seconds of computing, too long for a page
  // to stop for. vikersund-gp/alpine/check.mjs fails if a time here is not what the driver skis.
  const REFERENCE = {
    'hafjell/sl/1/sl1994': 56.061,
    'hafjell/sl/2/sl1994': 55.314,
    'hafjell/gs/1/gs1994': 62.107,
    'hafjell/gs/2/gs1994': 61.941,
    'rodkleiva/sl/1/sl1952': 60.465,
    'rodkleiva/sl/2/sl1952': 61.721,
    'norefjell/gs/1/gs1952': 72.265,
    'norefjell/dh/1/dh1952': 149.032,
  };
  const refCache = new Map();
  /** The scripted driver's time on a course (seconds): from the table, else worked out once. `fresh`: always drive. */
  function reference(venueId, disc, run, kit, fresh = false) {
    const key = `${venueId}/${disc}/${run}/${kit}`;
    if (!fresh && REFERENCE[key] != null) return REFERENCE[key];
    if (fresh || !refCache.has(key)) {
      const { race } = drive(course(venueId, disc, run), kit);
      refCache.set(key, race.state === 'finished' ? race.time : null);
    }
    return refCache.get(key);
  }

  const api = { VENUES, RULES, DRIVE, ASSIST, REFERENCE, rng, makeHill, course, setCourse, Race, Driver, drive, reference, makeLine, makeLineDH, takeoffIn, STANCE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.AlpineCourse = api;
})();
