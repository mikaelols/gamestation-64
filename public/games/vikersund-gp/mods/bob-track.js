// Vikersund GP mods: the bobsleigh tracks, pure numbers (no DOM, no three.js, no vgp), also loadable in Node
// (vikersund-gp/bob/check.mjs). See vikersund-gp/BOBSLEIGH.md, sections 3.1 and 5.1.
//
// A track is a centre line in plan made of straights and arcs (each corner of a polyline rounded with its own radius),
// its curvature eased over the joins, and a height for every metre pinned to the printed altitudes. Every curve raises
// its outside wall over its entry, holds it, and lowers it over its exit; the inside stays low.
//
// The cross-section at s: a flat floor of half-width `floor`, and on each side a wall that curls up as a circular arc
// from the floor's edge to a rim of height H, where its angle is θrim (so the arc's radius is H / (1 − cos θrim)). The
// bank's angle grows all the way to the rim, so every speed has one height where the bank balances the curve.
// u is the place across the surface, metres from the middle, + to the left (as the sled faces down the track).
//
// Pèlerins 1924 is traced from the organisers' plan of 1924 (vikersund-gp/bob/pelerins-plan-1924.jpg, 734 × 211 px):
// the corners below are pixels of that picture, the radii and the rims are metres. makeTrack scales the picture so the
// centre line is 1,369.88 m along the snow and pins the nine printed altitudes.
(function () {
  'use strict';
  const DEG = Math.PI / 180;

  // ---------- the tracks ----------
  // corner: p (plan pixel), r (radius, m), H (outside rim, m), rim (the wall's angle at the rim, degrees), n (the
  // curve's number), name (the plan's name for it), pin (altitude printed on the plan, m over the sea)
  const TRACKS = {
    pelerins24: {
      id: 'pelerins24',
      name: 'Piste des Pèlerins',
      length: 1369.88,
      planPx: [734, 211],
      apron: 3, // m of levelled apron behind the timing line, where the sled stands
      apronGrade: 0.03,
      runout: 130, // m beyond the banner
      runoutGrade: -0.008, // rising a little: 0 to −2 %
      floor: 0.75, // half-width of the floor, m
      Hs: 0.7, // the walls of the straights, m
      rimS: 45, // their angle at the rim, degrees
      bankMin: 1.25, // a wall at least this high is a bank: over it the sled leaves the track; lower, it is a wall to hit
      gradeNamed: 0.5, // a named curve's grade against its straights'
      gradeLesser: 0.8,
      startFlat: { len: 20, w: 0.4 }, // the first metres off the start, flatter
      ramp: 16, // m over which a curve's outside wall rises before the arc
      rampOut: 30, // and falls after it
      ease: 14, // m over which the curvature is eased in and out at each end of an arc
      start: { alt: 1210.53, name: 'Départ' },
      finish: { alt: 1054.24, name: 'Arrivée' },
      // the nine named places and the ten lesser curves, in the order the sled meets them
      corners: [
        { p: [669, 54] },
        { p: [668, 92], r: 45, H: 2.2, rim: 62, n: 1 },
        { p: [626, 147], r: 70, H: 2.0, rim: 60, n: 2 },
        { p: [611, 183], r: 11, H: 4.0, rim: 66, n: 3, name: 'Les Myrtilles', pin: 1183.7 },
        { p: [579, 149], r: 48, H: 2.2, rim: 62, n: 4 },
        { p: [570, 120], r: 36, H: 2.3, rim: 63, n: 5 },
        { p: [549, 108], r: 48, H: 2.1, rim: 62, n: 6 },
        { p: [509, 74], r: 13, H: 3.6, rim: 65, n: 7, name: 'Les Pouteretz', pin: 1159.85 },
        { p: [488, 99], r: 60, H: 2.1, rim: 62, n: 8 },
        { p: [441, 141], r: 14, H: 3.6, rim: 65, n: 9, name: 'Place Verte', pin: 1141.03 },
        { p: [406, 108], r: 60, H: 2.0, rim: 60, n: 10 },
        { p: [385, 78], r: 12, H: 3.8, rim: 65, n: 11, name: "L'Eau Noire", pin: 1127.12 },
        { p: [346, 89], r: 48, H: 2.2, rim: 62, n: 12 },
        { p: [312, 121], r: 16, H: 3.4, rim: 64, n: 13, name: 'J. Balmat', pin: 1112.56 },
        { p: [240, 73], r: 50, H: 2.3, rim: 63, n: 14 },
        { p: [205, 93], r: 24, H: 3.8, rim: 68, n: 15, name: 'Les Écureuils', pin: 1096.73, reversal: false },
        { p: [161, 31], r: 13, H: 3.8, rim: 65, n: 16, name: 'Le Pylône', pin: 1077.83 },
        { p: [103, 97], r: 30, H: 3.0, rim: 64, n: 17, name: 'Tournant du Téléférique', pinNext: 1060.07, reversal: false },
        { p: [60, 102], r: 30, H: 3.0, rim: 64, n: 18, name: 'Tournant du Téléférique', reversal: false },
        { p: [33, 76], r: 32, H: 2.0, rim: 60, n: 19 },
        { p: [30, 56] },
      ],
      // posts where the splits are taken (by the curve's number)
      splits: [7, 11, 16],
    },
    // the later Games' tracks are not built (vikersund-gp/BOBSLEIGH.md, section 12): a straight and a test curve, for
    // the check's smoke test of their presets
    test: {
      id: 'test',
      name: 'test',
      length: 520,
      planPx: [400, 400],
      scale: 1,
      apron: 3,
      apronGrade: 0.03,
      runout: 60,
      runoutGrade: -0.01,
      floor: 0.75,
      Hs: 0.7,
      rimS: 45,
      bankMin: 1.25,
      ramp: 16,
      ease: 9,
      start: { alt: 400, name: 'Start' },
      finish: { alt: 345, name: 'Finish' },
      corners: [
        { p: [0, 0] },
        { p: [0, 260], r: 60, H: 3.6, rim: 66, n: 1, name: 'Test' },
        { p: [260, 260] },
      ],
      splits: [],
    },
  };

  // ---------- building ----------
  const STEP = 0.25; // m between samples
  function smooth(arr, half) {
    // a moving average over ±half samples, twice (a triangle kernel), keeping the ends
    if (half < 1) return arr.slice();
    let a = arr;
    for (let pass = 0; pass < 2; pass++) {
      const n = a.length;
      const out = new Float64Array(n);
      const cum = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + a[i];
      for (let i = 0; i < n; i++) {
        const lo = Math.max(0, i - half);
        const hi = Math.min(n - 1, i + half);
        out[i] = (cum[hi + 1] - cum[lo]) / (hi - lo + 1);
      }
      a = out;
    }
    return a;
  }

  /** The plan: the polyline in metres at `scale` m a pixel, each inner corner rounded by its radius. Returns the
   * pieces (straight or arc) with their plan lengths, and the corners' arc spans. */
  function planPieces(def, scale) {
    const P = def.corners.map((c) => [c.p[0] * scale, c.p[1] * scale]);
    const n = P.length;
    const dir = [];
    for (let i = 0; i < n - 1; i++) {
      const dx = P[i + 1][0] - P[i][0];
      const dz = P[i + 1][1] - P[i][1];
      const L = Math.hypot(dx, dz);
      dir.push({ dx: dx / L, dz: dz / L, L, h: Math.atan2(dz, dx) });
    }
    const turns = [];
    for (let i = 1; i < n - 1; i++) {
      let d = dir[i].h - dir[i - 1].h;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const r = def.corners[i].r;
      turns[i] = { phi: d, r, t: r * Math.tan(Math.abs(d) / 2) };
    }
    const pieces = [];
    const spans = [];
    let bad = null;
    for (let i = 0; i < n - 1; i++) {
      const tIn = i > 0 ? turns[i].t : 0;
      const tOut = i + 1 < n - 1 ? turns[i + 1].t : 0;
      const straight = dir[i].L - tIn - tOut;
      if (straight < 0 && !bad) bad = `corners ${i} and ${i + 1} overlap by ${(-straight).toFixed(1)} m`;
      pieces.push({ kind: 'line', len: Math.max(0, straight), k: 0 });
      if (i + 1 < n - 1) {
        const T = turns[i + 1];
        // the plan's y runs down the picture, so a turn of + phi in picture angles is a turn to the right as driven
        // (x east, z south: heading h = atan2(dz, dx); a left turn as seen from above, facing along, is − in h)
        const k = -Math.sign(T.phi) / T.r; // + to the left
        pieces.push({ kind: 'arc', len: Math.abs(T.phi) * T.r, k, corner: i + 1 });
      }
    }
    return { P, dir, pieces, turns, bad, h0: dir[0].h };
  }

  /** Build the track. Returns arrays sampled every STEP metres of s (along the snow), from s = −apron to length + runout. */
  function makeTrack(id) {
    const def = typeof id === 'string' ? TRACKS[id] : id;
    // find the scale that makes the centre line `length` long along the snow
    let lo = 0.5;
    let hi = 4;
    let built = null;
    if (def.scale) built = build(def, def.scale);
    else {
      for (let it = 0; it < 40; it++) {
        const mid = (lo + hi) / 2;
        const b = build(def, mid);
        if (b.length3d > def.length) hi = mid;
        else lo = mid;
        built = b;
      }
    }
    return built;
  }

  function build(def, scale) {
    const pl = planPieces(def, scale);
    // plan curvature against plan distance σ, sampled every STEP, then eased
    const kPlan = [];
    const cornerAt = []; // per corner index: { sig0, sig1 } (the arc's span in σ)
    let sig = 0;
    for (const pc of pl.pieces) {
      const nS = Math.round(pc.len / STEP);
      if (pc.kind === 'arc') cornerAt[pc.corner] = { sig0: sig, sig1: sig + nS * STEP, k: pc.k };
      for (let j = 0; j < nS; j++) kPlan.push(pc.k);
      sig += nS * STEP;
    }
    const nPlan = kPlan.length;
    const kE = smooth(kPlan, Math.round(def.ease / 2 / STEP));
    // integrate heading and position in plan
    const px = new Float64Array(nPlan + 1);
    const pz = new Float64Array(nPlan + 1);
    const ph = new Float64Array(nPlan + 1);
    px[0] = pl.P[0][0];
    pz[0] = pl.P[0][1];
    ph[0] = pl.h0;
    for (let i = 0; i < nPlan; i++) {
      // heading h in picture angles: + k (left) turns h the other way (see planPieces)
      const hm = ph[i] - kE[i] * STEP * 0.5;
      px[i + 1] = px[i] + Math.cos(hm) * STEP;
      pz[i + 1] = pz[i] + Math.sin(hm) * STEP;
      ph[i + 1] = ph[i] - kE[i] * STEP;
    }
    // easing the curvature moves the line a little to the inside of every curve, and that adds up: take what is left
    // at the end off evenly along the way, so the line ends where the plan's does
    const ex = pl.P[pl.P.length - 1][0] - px[nPlan];
    const ez = pl.P[pl.P.length - 1][1] - pz[nPlan];
    for (let i = 0; i <= nPlan; i++) {
      px[i] += (ex * i) / nPlan;
      pz[i] += (ez * i) / nPlan;
    }
    const sigEnd = nPlan * STEP;
    // heights: the printed altitudes at the named places (the middle of their arcs), straight between, then eased
    const pins = [{ sig: 0, alt: def.start.alt, name: def.start.name }];
    def.corners.forEach((c, i) => {
      if (c.pin != null) pins.push({ sig: (cornerAt[i].sig0 + cornerAt[i].sig1) / 2, alt: c.pin, name: c.name, n: c.n });
      if (c.pinNext != null) {
        // a bend of two arcs (the Tournant): its altitude is printed for the middle of the pair
        const a = cornerAt[i];
        const b = cornerAt[i + 1];
        pins.push({ sig: (a.sig0 + b.sig1) / 2, alt: c.pinNext, name: c.name, n: c.n });
      }
    });
    pins.push({ sig: sigEnd, alt: def.finish.alt, name: def.finish.name });
    // between two pins the drop is shared out by weight: the straights steeper, the curves flatter (a named curve
    // `gradeNamed` of a straight's grade, a lesser one `gradeLesser`), the first metres off the start flatter still
    const wgt = new Float64Array(nPlan + 1).fill(1);
    def.corners.forEach((c, i) => {
      if (!c.r) return;
      const a = cornerAt[i];
      const f = c.name ? def.gradeNamed ?? 1 : def.gradeLesser ?? 1;
      const i0 = Math.max(0, Math.floor((a.sig0 - def.ease / 2) / STEP));
      const i1 = Math.min(nPlan, Math.ceil((a.sig1 + def.ease / 2) / STEP));
      for (let q = i0; q <= i1; q++) wgt[q] = Math.min(wgt[q], f);
    });
    if (def.startFlat) for (let q = 0; q <= Math.min(nPlan, def.startFlat.len / STEP); q++) wgt[q] = Math.min(wgt[q], def.startFlat.w);
    const cumW = new Float64Array(nPlan + 1);
    for (let i = 1; i <= nPlan; i++) cumW[i] = cumW[i - 1] + (wgt[i - 1] + wgt[i]) / 2;
    const Wat = (sg) => {
      const f = Math.max(0, Math.min(nPlan, sg / STEP));
      const i0 = Math.min(nPlan - 1, Math.floor(f));
      return cumW[i0] + (cumW[i0 + 1] - cumW[i0]) * (f - i0);
    };
    const alt = new Float64Array(nPlan + 1);
    let pi = 0;
    for (let i = 0; i <= nPlan; i++) {
      const sg = i * STEP;
      while (pi < pins.length - 2 && sg > pins[pi + 1].sig) pi++;
      const a = pins[pi];
      const b = pins[pi + 1];
      const wa = Wat(a.sig);
      alt[i] = a.alt + ((b.alt - a.alt) * (cumW[i] - wa)) / Math.max(1e-9, Wat(b.sig) - wa);
    }
    // the apron and the run-out, in plan straight on from the ends
    const nA = Math.round(def.apron / STEP);
    const nR = Math.round(def.runout / STEP);
    const N = nA + nPlan + 1 + nR;
    const X = new Float64Array(N);
    const Z = new Float64Array(N);
    const HD = new Float64Array(N);
    const K = new Float64Array(N);
    const A = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const j = i - nA;
      if (j < 0) {
        X[i] = px[0] + Math.cos(ph[0]) * j * STEP;
        Z[i] = pz[0] + Math.sin(ph[0]) * j * STEP;
        HD[i] = ph[0];
        K[i] = 0;
        A[i] = alt[0] - def.apronGrade * j * STEP;
      } else if (j <= nPlan) {
        X[i] = px[j];
        Z[i] = pz[j];
        HD[i] = ph[j];
        K[i] = j < nPlan ? kE[j] : 0;
        A[i] = alt[j];
      } else {
        const e = j - nPlan;
        X[i] = px[nPlan] + Math.cos(ph[nPlan]) * e * STEP;
        Z[i] = pz[nPlan] + Math.sin(ph[nPlan]) * e * STEP;
        HD[i] = ph[nPlan];
        K[i] = 0;
        A[i] = alt[nPlan] - def.runoutGrade * e * STEP;
      }
    }
    // ease the heights (a slope that changes over about 24 m), keeping the pins where they are within a few cm
    const Asm = smooth(A, Math.round((def.gradeEase ?? 12) / STEP));
    // and put the pins back where the easing moved them (the error, straight between pins)
    const errs = pins.map((p) => {
      const i = nA + p.sig / STEP;
      const i0 = Math.min(N - 2, Math.floor(i));
      return { i, e: Asm[i0] + (Asm[i0 + 1] - Asm[i0]) * (i - i0) - p.alt };
    });
    for (let i = 0, q = 0; i < N; i++) {
      while (q < errs.length - 2 && i > errs[q + 1].i) q++;
      const a = errs[q];
      const b = errs[q + 1];
      const f = Math.max(0, Math.min(1, (i - a.i) / (b.i - a.i)));
      Asm[i] -= a.e + (b.e - a.e) * f;
    }
    // s along the snow
    const S = new Float64Array(N);
    S[nA] = 0;
    for (let i = nA + 1; i < N; i++) S[i] = S[i - 1] + Math.hypot(STEP, Asm[i] - Asm[i - 1]);
    for (let i = nA - 1; i >= 0; i--) S[i] = S[i + 1] - Math.hypot(STEP, Asm[i + 1] - Asm[i]);
    const length3d = S[nA + nPlan];
    // resample everything on an even grid of s
    const s0 = -def.apron;
    const sEnd = length3d + def.runout;
    const M = Math.floor((sEnd - s0) / STEP) + 1;
    const t = {
      def,
      id: def.id,
      scale,
      length3d,
      length: length3d,
      s0,
      sEnd,
      step: STEP,
      n: M,
      x: new Float64Array(M),
      z: new Float64Array(M),
      head: new Float64Array(M),
      k: new Float64Array(M),
      y: new Float64Array(M),
      grade: new Float64Array(M), // − dy/ds: + is downhill
      kv: new Float64Array(M), // the vertical curvature, + where a pitch flattens (the sled is pressed down)
      wallL: new Float64Array(M), // rim heights of the left and the right wall
      wallR: new Float64Array(M),
      rhoL: new Float64Array(M), // the radius of the walls' arcs (a curve keeps its arc while its rim comes down)
      rhoR: new Float64Array(M),
      curveAt: new Int8Array(M), // the curve's number where its arc is, 0 elsewhere
      floor: def.floor,
      bankMin: def.bankMin,
      pins: [],
      curves: [],
      bad: pl.bad,
    };
    let j = 0;
    for (let m = 0; m < M; m++) {
      const s = s0 + m * STEP;
      while (j < N - 2 && S[j + 1] < s) j++;
      const f = Math.max(0, Math.min(1, (s - S[j]) / Math.max(1e-9, S[j + 1] - S[j])));
      const lerp = (arr) => arr[j] + (arr[j + 1] - arr[j]) * f;
      t.x[m] = lerp(X);
      t.z[m] = lerp(Z);
      t.head[m] = lerp(HD);
      const dsig = STEP / Math.max(1e-9, S[j + 1] - S[j]); // plan metres per metre of snow
      t.k[m] = lerp(K) * dsig;
      t.y[m] = lerp(Asm);
      t.grade[m] = -(Asm[j + 1] - Asm[j]) / Math.max(1e-9, S[j + 1] - S[j]);
    }
    for (let m = 1; m < M - 1; m++) t.kv[m] = -(t.grade[m + 1] - t.grade[m - 1]) / (2 * STEP);
    t.kv.set(smooth(t.kv, 8));
    // where each σ lies in s
    const sOfSig = (sg) => {
      const i = nA + sg / STEP;
      const i0 = Math.max(0, Math.min(N - 2, Math.floor(i)));
      return S[i0] + (S[i0 + 1] - S[i0]) * (i - i0);
    };
    t.pins = pins.map((p) => ({ ...p, s: sOfSig(p.sig) }));
    // the curves, and their walls
    const wallsL = new Float64Array(M).fill(def.Hs);
    const wallsR = new Float64Array(M).fill(def.Hs);
    const rhoS = def.Hs / (1 - Math.cos(def.rimS * DEG));
    const rhoL = new Float64Array(M).fill(rhoS);
    const rhoR = new Float64Array(M).fill(rhoS);
    def.corners.forEach((c, i) => {
      if (!c.r) return;
      const a = cornerAt[i];
      const sa = sOfSig(Math.max(0, a.sig0 - def.ease / 2));
      const sb = sOfSig(Math.min(sigEnd, a.sig1 + def.ease / 2));
      const outside = a.k > 0 ? -1 : 1; // a left turn throws the sled to the right wall (−u)
      const cv = {
        n: c.n,
        name: c.name || null,
        named: !!c.name,
        reversal: c.reversal ?? !!c.name, // a hairpin of the plan, braked for (Les Écureuils, a lesser dip, is not)
        r: c.r,
        k: a.k,
        outside,
        H: c.H,
        rim: c.rim * DEG,
        rho: c.H / (1 - Math.cos(c.rim * DEG)),
        s0: sOfSig(a.sig0),
        s1: sOfSig(a.sig1),
        sIn: sa,
        sOut: sb,
        apex: sOfSig((a.sig0 + a.sig1) / 2),
        turn: Math.abs(a.k) * (a.sig1 - a.sig0),
      };
      t.curves.push(cv);
      const wall = outside > 0 ? wallsL : wallsR;
      const rho = outside > 0 ? rhoL : rhoR;
      for (let m = 0; m < M; m++) {
        const s = s0 + m * STEP;
        let w = 0;
        if (s >= sa && s <= sb) w = 1;
        else if (s < sa && s > sa - def.ramp) w = 0.5 - 0.5 * Math.cos((Math.PI * (s - (sa - def.ramp))) / def.ramp);
        else if (s > sb && s < sb + (def.rampOut || def.ramp)) w = 0.5 + 0.5 * Math.cos((Math.PI * (s - sb)) / (def.rampOut || def.ramp));
        if (w > 0) {
          const H = def.Hs + (c.H - def.Hs) * w;
          if (H > wall[m]) {
            wall[m] = H;
            rho[m] = rhoS + (cv.rho - rhoS) * Math.min(1, 2.5 * w);
          }
        }
        if (s >= cv.s0 && s <= cv.s1) t.curveAt[m] = c.n;
      }
    });
    t.wallL.set(wallsL);
    t.wallR.set(wallsR);
    t.rhoL.set(rhoL);
    t.rhoR.set(rhoR);
    t.named = t.curves.filter((c) => c.named);
    t.splits = (def.splits || []).map((n) => t.curves.find((c) => c.n === n)).filter(Boolean).map((c) => ({ n: c.n, name: c.name, s: c.apex }));
    return t;
  }

  // ---------- reading a built track ----------
  function idx(t, s) {
    const f = (s - t.s0) / t.step;
    const i = Math.max(0, Math.min(t.n - 2, Math.floor(f)));
    return [i, Math.max(0, Math.min(1, f - i))];
  }
  function at(t, arr, s) {
    const [i, f] = idx(t, s);
    return arr[i] + (arr[i + 1] - arr[i]) * f;
  }
  /** the wall on the side `side` (+1 left, −1 right) at s: { H, rim, rho, bank, uRim } */
  function wall(t, s, side) {
    const H = at(t, side > 0 ? t.wallL : t.wallR, s);
    const rho = at(t, side > 0 ? t.rhoL : t.rhoR, s);
    const rim = Math.acos(Math.max(-1, Math.min(1, 1 - H / rho)));
    return { H, rim, rho, bank: H >= t.bankMin, uRim: t.floor + rho * rim };
  }
  /** The cross-section at (s, u): x (horizontal offset, + left), y (height over the floor), psi (the surface's tilt
   * as u grows, + rising), side (0 on the floor), the wall, and h (y / H, how far up the wall). */
  function profile(t, s, u) {
    const f = t.floor;
    if (Math.abs(u) <= f) return { x: u, y: 0, psi: 0, side: 0, h: 0, theta: 0 };
    const side = u > 0 ? 1 : -1;
    const w = wall(t, s, side);
    const d = Math.abs(u) - f;
    const th = d / w.rho;
    return { x: side * (f + w.rho * Math.sin(th)), y: w.rho * (1 - Math.cos(th)), psi: side * th, side, h: (w.rho * (1 - Math.cos(th))) / w.H, theta: th, wall: w };
  }
  /** the u (on the wall of side `side`) whose height is y */
  function uAtHeight(t, s, side, y) {
    const w = wall(t, s, side);
    const c = Math.max(-1, Math.min(1, 1 - y / w.rho));
    return side * (t.floor + w.rho * Math.acos(c));
  }
  /** world position of the centre line at s (x east, z south, y the altitude) and the heading */
  function centre(t, s) {
    return { x: at(t, t.x, s), z: at(t, t.z, s), y: at(t, t.y, s), head: at(t, t.head, s) };
  }
  /** the curve whose arc (with its eased ends) is at s, or null */
  function curveAt(t, s) {
    for (const c of t.curves) if (s >= c.sIn && s <= c.sOut) return c;
    return null;
  }

  const api = { TRACKS, STEP, makeTrack, at, wall, profile, uAtHeight, centre, curveAt, smooth };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BobTrack = api;
})();
