// Vikersund GP mods: the town of the drive to Bislett as numbers. See vikersund-gp/DRIVE.md, section 4.
//
// The route the user drew on an aerial photograph (DRIVE.md 4.2), drawn at about two thirds of its length: every
// street in its order and every turn at its angle, the straights shortened. A street is a centre line of straights
// and arcs with a width and a height; the banks are its edges. The two shortcuts are corridors of their own that join
// the route. On top: what the wheels stand on (ice, sand, loose snow, rails, cobbles), the turns the HUD names, the
// line, and the scripted driver that gives the check its times.
//
// Pure numbers: no DOM, no three.js, no Math.random. The road's plane is x east, z south (so +z is to the right of a
// car facing east), as drive-physics.js has it. Loadable in Node for vikersund-gp/drive/check.mjs.
//
//   const town = DriveTown.town();                 the route, built once
//   town.world                                    { surface, slope, probe, h } for DrivePhysics.step
//   town.locate(x, z) -> { s, d, k, sec }          where a point is along the route and across it
//   const run = new DriveTown.Run(town, { difficulty, driver, shortcuts }); run.step(inp)   one step, with the clock
(function () {
  'use strict';

  const Phys = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./drive-physics.js') : globalThis.DrivePhysics;
  const { RAD, SURF, CAR, DT, clamp, sstep } = Phys;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------- the route (4.2) ----------
  // Each section: its streets in order, as pieces. { L } a straight; { a, R } an arc turning a degrees (+ left) with
  // radius R. w: the width between the banks at the piece's start (it eases to the next piece's). Heights: the
  // section's start and end above the sea.
  const SECTIONS = [
    {
      n: 1, name: { en: 'Slottsbakken', nb: 'Slottsbakken' }, h: [27, 17],
      pieces: [
        // the start (the user, 2026-12-13): the car waits in the Palace's carriage porch, along its front, the main
        // door on its right; it runs out along the apron and turns left onto the square where the user's line begins
        { L: 10, w: 6, porch: true },
        { a: 90, R: 17, w: 6, porch: true },
        { L: 18, w: 30 }, // Slottsplassen: the statue ahead
        { a: 15, R: 45, w: 30 }, // round the statue's foot
        { a: -15, R: 45, w: 22 },
        { L: 78.4, w: 14 }, // down the hill between the lindens
      ],
    },
    { n: 2, name: { en: 'Karl Johans gate', nb: 'Karl Johans gate' }, h: [17, 12], pieces: [{ L: 220, w: 16 }] },
    {
      n: 3, name: { en: 'Universitetsgata', nb: 'Universitetsgata' }, h: [12, 26],
      turn: { a: 105, street: 'Universitetsgata' },
      pieces: [
        { a: 105, R: 40, w: 13 },
        { L: 48, w: 10 },
        { a: -30, R: 90, w: 9 }, // the first kink, right
        { L: 47, w: 9 },
        { a: 40, R: 80, w: 9 }, // the second, left
        { L: 30.7, w: 9 },
      ],
    },
    {
      n: 4, name: { en: 'St. Olavs plass', nb: 'St. Olavs plass' }, h: [26, 25],
      turn: { a: 99, street: 'St. Olavs plass', ring: true },
      pieces: [
        { a: -45, R: 14, w: 12 }, // onto the ring: it is driven anticlockwise, so first a little right
        { a: 189, R: 17, w: 12 }, // round the heaps
        { a: -45, R: 14, w: 12 }, // off it, west
        { L: 62.3, w: 9 }, // St. Olavs gate
      ],
    },
    {
      n: 5, name: { en: 'Pilestredet', nb: 'Pilestredet' }, h: [25, 24],
      turn: { a: -58, street: 'Pilestredet' },
      pieces: [{ a: -58, R: 45, w: 11 }, { L: 74.5, w: 10 }],
    },
    {
      n: 6, name: { en: 'Holbergs plass', nb: 'Holbergs plass' }, h: [24, 24],
      turn: { a: 55, street: 'Edvard Storms gate' },
      pieces: [
        { a: 55, R: 30, w: 10 },
        { L: 14, w: 9 }, // Edvard Storms gate
        { a: -87, R: 26, w: 24 }, // across the square
        { L: 2.7, w: 20 },
      ],
    },
    {
      n: 7, name: { en: 'Welhavens gate', nb: 'Welhavens gate' }, h: [24, 28],
      turn: { a: 36, street: 'Welhavens gate' },
      pieces: [{ a: 36, R: 60, w: 9 }, { L: 75, w: 9 }, { a: 22, R: 150, w: 9 }, { L: 39.7, w: 9 }],
    },
    {
      n: 8, name: { en: 'Parkveien', nb: 'Parkveien' }, h: [28, 35],
      turn: { a: -107, street: 'Parkveien', hairpin: true },
      pieces: [{ a: -107, R: 13, w: 10 }, { L: 90.7, w: 8 }],
    },
    {
      n: 9, name: { en: 'Pilestredet', nb: 'Pilestredet' }, h: [35, 42],
      turn: { a: 48, street: 'Pilestredet' },
      pieces: [{ a: 48, R: 50, w: 11 }, { L: 138.1, w: 10 }, { L: 60, w: 8 }], // the last 60 m a lane between crowds
    },
  ];
  // The straights' scale: 1 is the two thirds of DRIVE.md 4.2 (about 1,550 m). One number, so the run's length can
  // follow the user's choice of route length or clock (DRIVE.md 12).
  const ROUTE = { scale: 1 };
  const BAY = 35; // past the line: the bay before the stadium's door
  const WAIT = 4; // where the car waits: 4 m along the apron, before the Palace's middle arch (carWaits)
  // the stadium (Bislett, the skating's skate-venue.vgm, in its own frame: SKATE-MODELS.md 3): the bay's end stands at
  // (129, −7.5) of it, between the heaps of shovelled snow before the corner building's middle front, the route's last
  // stretch running along its −x, straight at the middle entrance (x 118.9)
  const STADIUM = { end: [129, -7.5], door: [119.3, -2.6] };
  const START_PSI = 34 * RAD; // south-east down the hill (34° south of east, as the user's line leaves the Palace)
  const STEP = 1; // m between samples of a centre line

  // ---------- a centre line from pieces ----------
  function sampleLine(pieces, x0, z0, psi0) {
    const xs = [], zs = [], ps = [], ks = [], ws = [], pieceAt = [];
    let x = x0, z = z0, psi = psi0;
    // widths ease from one piece's to the next over 12 m
    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi];
      const len = p.L != null ? p.L : (Math.abs(p.a) * RAD) * p.R;
      const k = p.L != null ? 0 : -Math.sign(p.a) / p.R; // psi per metre (left turns lower psi)
      const n = Math.max(1, Math.round(len / STEP));
      const ds = len / n;
      for (let i = 0; i < n; i++) {
        xs.push(x);
        zs.push(z);
        ps.push(psi);
        ks.push(k);
        ws.push(p.w);
        pieceAt.push(pi);
        // exact arc step
        if (k === 0) {
          x += Math.cos(psi) * ds;
          z += Math.sin(psi) * ds;
        } else {
          const p2 = psi + k * ds;
          x += (Math.sin(p2) - Math.sin(psi)) / k;
          z += (-Math.cos(p2) + Math.cos(psi)) / k;
          psi = p2;
        }
      }
    }
    xs.push(x);
    zs.push(z);
    ps.push(psi);
    ks.push(0);
    ws.push(pieces[pieces.length - 1].w);
    pieceAt.push(pieces.length - 1);
    // ease the widths
    const w2 = ws.slice();
    for (let i = 0; i < ws.length; i++) {
      let sum = 0, n = 0;
      for (let j = -6; j <= 6; j++) {
        const q = ws[clamp(i + j, 0, ws.length - 1)];
        sum += q;
        n++;
      }
      w2[i] = sum / n;
    }
    return { x: xs, z: zs, psi: ps, k: ks, w: w2, piece: pieceAt, n: xs.length, len: (xs.length - 1) * STEP };
  }

  /** A corridor that leaves one line and joins it again: a cubic between the two places, sampled. */
  function joinLine(from, to, pull, w) {
    const xs = [], zs = [], ps = [], ks = [], ws = [];
    const a = [from.x, from.z], b = [to.x, to.z];
    const ta = [Math.cos(from.psi) * pull, Math.sin(from.psi) * pull];
    const tb = [Math.cos(to.psi) * pull, Math.sin(to.psi) * pull];
    let at = (t) => {
      const t2 = t * t, t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      return [h00 * a[0] + h10 * ta[0] + h01 * b[0] + h11 * tb[0], h00 * a[1] + h10 * ta[1] + h01 * b[1] + h11 * tb[1]];
    };
    // pull 'arc': straight on, one round arc as wide as the two lines allow, straight on
    if (pull === 'arc') {
      const ca = Math.cos(from.psi), sa = Math.sin(from.psi), cb = Math.cos(to.psi), sb = Math.sin(to.psi);
      const den = ca * sb - sa * cb; // where the two lines cross: a + p*ua = b - q*ub
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const p = (dx * sb - dz * cb) / den, q = (ca * dz - sa * dx) / den;
      const th = Math.abs(wrap(to.psi - from.psi));
      const tl = Math.min(p, q) * 0.98, R = tl / Math.tan(th / 2);
      const p0 = [a[0] + ca * (p - tl), a[1] + sa * (p - tl)];
      const side = Math.sign(den); // + turns right in this frame
      const cx = p0[0] - sa * R * side, cz = p0[1] + ca * R * side;
      const L1 = p - tl, La = R * th, L2 = q - tl, tot = L1 + La + L2;
      at = (t) => {
        const s = t * tot;
        if (s <= L1) return [a[0] + ca * s, a[1] + sa * s];
        if (s <= L1 + La) {
          const ang = from.psi + side * (s - L1) / R;
          return [cx + Math.sin(ang) * R * side, cz - Math.cos(ang) * R * side];
        }
        const r = tot - s;
        return [b[0] - cb * r, b[1] - sb * r];
      };
    }
    // walk it at about STEP
    const fine = [];
    for (let i = 0; i <= 2000; i++) fine.push(at(i / 2000));
    let acc = 0;
    xs.push(fine[0][0]);
    zs.push(fine[0][1]);
    for (let i = 1; i < fine.length; i++) {
      acc += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]);
      if (acc >= STEP || i === fine.length - 1) {
        xs.push(fine[i][0]);
        zs.push(fine[i][1]);
        acc = 0;
      }
    }
    for (let i = 0; i < xs.length; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(xs.length - 1, i + 1);
      ps.push(Math.atan2(zs[i1] - zs[i0], xs[i1] - xs[i0]));
      ws.push(typeof w === 'function' ? w(i / (xs.length - 1)) : w);
    }
    for (let i = 0; i < xs.length; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(xs.length - 1, i + 1);
      ks.push(i1 > i0 ? wrap(ps[i1] - ps[i0]) / ((i1 - i0) * STEP) : 0);
    }
    return { x: xs, z: zs, psi: ps, k: ks, w: ws, n: xs.length, len: (xs.length - 1) * STEP };
  }

  // ---------- the town, built once ----------
  let built = null;
  function town() {
    if (built) return built;
    const all = [];
    const secStart = [];
    let s0 = 0;
    const SCALE = globalThis.__driveScale || ROUTE.scale;
    for (const sec of SECTIONS) {
      secStart.push(s0);
      for (const p0 of sec.pieces) {
        const p = p0.L != null ? Object.assign({}, p0, { L: p0.L * SCALE }) : p0;
        all.push(Object.assign({ sec: sec.n }, p));
        s0 += p.L != null ? p.L : Math.abs(p.a) * RAD * p.R;
      }
    }
    const finish = s0;
    all.push({ L: BAY, w: 10, sec: 9, bay: true });
    // the porch's pieces end where the user's line begins, at (0, 0) along START_PSI: start the line so that they do
    const porch = all.filter((p) => p.porch);
    const PORCH = porch.reduce((a, p) => a + (p.L != null ? p.L : Math.abs(p.a) * RAD * p.R), 0);
    const turn0 = porch.reduce((a, p) => a + (p.L != null ? 0 : p.a), 0) * RAD; // left turns lower psi
    const pe = sampleLine(porch, 0, 0, START_PSI + turn0);
    const main = sampleLine(all, -pe.x[pe.n - 1], -pe.z[pe.n - 1], START_PSI + turn0);
    main.id = 'main';
    // each sample's section and height: the heights ease between the sections' ends
    main.sec = new Int8Array(main.n);
    main.h = new Float64Array(main.n);
    for (let i = 0; i < main.n; i++) {
      const s = i * STEP;
      let j = SECTIONS.length - 1;
      while (j > 0 && s < secStart[j]) j--;
      main.sec[i] = SECTIONS[j].n;
      const a = secStart[j], b = j + 1 < SECTIONS.length ? secStart[j + 1] : finish;
      const t = clamp((s - a) / (b - a), 0, 1);
      const [h0, h1] = SECTIONS[j].h;
      main.h[i] = h0 + (h1 - h0) * (t * t * (3 - 2 * t)) * 0.5 + (h1 - h0) * t * 0.5;
    }

    const T = {
      sections: SECTIONS,
      secStart,
      finish,
      length: main.len,
      main,
      corridors: [main],
      start: { x: main.x[WAIT / STEP], z: main.z[WAIT / STEP], psi: main.psi[WAIT / STEP], s: WAIT },
      porch: PORCH,
    };
    // the stadium's frame: a point of it (lx, lz) to the world; its y 0 at the bay's end; rotation.y for three.js
    {
      const e = main.n - 1, pe2 = main.psi[e];
      const c = Math.cos(pe2), sn = Math.sin(pe2);
      const [ex, ez] = STADIUM.end;
      const world = (lx, lz) => [main.x[e] - (lx - ex) * c + (lz - ez) * sn, main.z[e] - (lx - ex) * sn - (lz - ez) * c];
      const [ox, oz] = world(0, 0);
      T.stadium = { x: ox, z: oz, y: main.h[e], rotY: Math.PI - pe2, world, door: world(...STADIUM.door), end: STADIUM.end };
    }

    // the turns the HUD names, and where they are
    T.turns = [];
    for (let j = 0; j < SECTIONS.length; j++) if (SECTIONS[j].turn) T.turns.push(Object.assign({ s: secStart[j], sec: SECTIONS[j].n }, SECTIONS[j].turn));

    // ---------- the shortcuts (4.2) ----------
    const at = (s) => {
      const i = clamp(Math.round(s / STEP), 0, main.n - 1);
      return { x: main.x[i], z: main.z[i], psi: main.psi[i], s: i * STEP };
    };
    // across St. Olavs plass: from the ring's way in to its way out, straight over the middle between the heaps
    const RG = [5.5, -5, 14]; // the joins past the ring's way in and before its way out, and the pull
    const ringIn = secStart[3] + RG[0], ringOut = secStart[3] + 11 + 56.1 + 11 + RG[1];
    const sc1 = joinLine(at(ringIn), at(ringOut), RG[2], (t) => (t < 0.15 || t > 0.85 ? 8 : 6));
    sc1.id = 'ring';
    sc1.join = [ringIn, ringOut];
    sc1.surf = 'loose';
    // through the yard at the hairpin: a gateway in Welhavens gate, the yard, the back gate onto Parkveien
    const YD = [55, 45, 'arc']; // the gateway before the hairpin, the back gate after it, one round arc between
    const yardIn = secStart[7] - YD[0], yardOut = secStart[7] + 24.3 + YD[1];
    const sc2 = joinLine(at(yardIn), at(yardOut), YD[2], (t) => (t < 0.06 || t > 0.94 ? 8 : t < 0.16 || t > 0.84 ? 4.2 : 11));
    sc2.id = 'yard';
    sc2.join = [yardIn, yardOut];
    sc2.surf = 'cobbles';
    for (const c of [sc1, sc2]) {
      c.h = new Float64Array(c.n);
      const ha = main.h[Math.round(c.join[0] / STEP)], hb = main.h[Math.round(c.join[1] / STEP)];
      for (let i = 0; i < c.n; i++) c.h[i] = ha + ((hb - ha) * i) / (c.n - 1);
      c.sec = new Int8Array(c.n).fill(main.sec[Math.round(c.join[0] / STEP)]);
    }
    T.shortcuts = { ring: sc1, yard: sc2 };
    T.corridors.push(sc1, sc2);

    // ---------- what the wheels stand on (3.4) ----------
    // patches: [s0, s1, d0, d1, surface] on the main line (d across it, + to the right)
    const S = (n) => secStart[n - 1];
    const turnAt = (n) => S(n); // a section starts where its turn does
    T.ice = [
      // 1: Karl Johans gate, in the right lane where the bus pulls out
      { n: 1, s0: S(2) + 95, s1: S(2) + 107, d0: 0, d1: 8 },
      // 2: the braking zone before Universitetsgata, the full width
      { n: 2, s0: turnAt(3) - 44, s1: turnAt(3) - 32, d0: -8, d1: 8 },
      // 3: in Universitetsgata's second kink
      { n: 3, s0: S(3) + 73.3 + 48 + 47.1 + 47 + 20, s1: S(3) + 73.3 + 48 + 47.1 + 47 + 34, d0: -4.5, d1: 1.5 },
      // 4: the ring's inside line
      { n: 4, s0: S(4) + 40, s1: S(4) + 52, d0: -6, d1: -1.5 },
      // 5: the braking zone before the constable in the lower Pilestredet
      { n: 5, s0: turnAt(6) - 30, s1: turnAt(6) - 20, d0: -5, d1: 5 },
      // 6: Welhavens gate, beside the rails where the car pulls out to pass
      { n: 6, s0: S(7) + 70, s1: S(7) + 80, d0: -4.5, d1: 0 },
      // 7: the braking zone at the top of Welhavens gate
      { n: 7, s0: turnAt(8) - 30, s1: turnAt(8) - 19, d0: -4.5, d1: 4.5 },
      // 8: the hairpin's way out, in the shade
      { n: 8, s0: S(8) + 42, s1: S(8) + 54, d0: -4, d1: 4 },
      // 9: forty metres before the line
      { n: 9, s0: finish - 46, s1: finish - 36, d0: -4, d1: 2 },
    ];
    T.sand = [
      { s0: S(1) + PORCH + 104, s1: S(1) + PORCH + 128, d0: -8, d1: 8 }, // Slottsbakken's foot
      { s0: turnAt(3) - 32, s1: turnAt(3) + 6, d0: -8, d1: 8 }, // after ice 2
      { s0: S(3) + 73.3 + 48 + 22, s1: S(3) + 73.3 + 48 + 38, d0: -5, d1: 5 }, // crossing 1, Kristian Augusts gate
      { s0: S(6) + 28.8 + 14 - 4, s1: S(6) + 85, d0: -12, d1: 12 }, // Holbergs plass
    ];
    T.cobbles = [{ s0: S(1) + PORCH + 96, s1: S(1) + PORCH + 106, d0: -7, d1: 7 }];
    // tram rails: lengthwise in the street (two tracks, 1.435 m gauge, centred 1.6 m each side of the middle), or a
    // crossing street's rails across it
    const G2 = 1.435 / 2;
    T.rails = {
      along: [
        { s0: S(5) + 10, s1: S(6), tracks: [-1.6, 1.6] }, // the lower Pilestredet
        { s0: S(7) + 10, s1: S(8) - 4, tracks: [-1.6, 1.6] }, // Welhavens gate
        { s0: S(9) + 12, s1: finish + BAY - 9, tracks: [-1.6, 1.6] }, // the upper Pilestredet, to the stadium's forecourt
      ],
      across: [
        { s: S(3) + 73.3 + 48 + 30, tracks: [-1.6, 1.6] }, // crossing 1, Kristian Augusts gate (past the National Gallery's corner)
        { s: S(6) + 28.8 + 14 + 20, tracks: [-1.6, 1.6] }, // crossing 2, Holbergs plass
      ],
      gauge: G2,
    };
    T.crossings = [
      { n: 1, s: S(3) + 73.3 + 48 + 30, name: 'Kristian Augusts gate' },
      { n: 2, s: S(6) + 28.8 + 14 + 20, name: 'Holbergs plass' },
    ];

    // ---------- finding a point on the corridors: a grid of the samples ----------
    const CELL = 12;
    const grid = new Map();
    const key = (i, j) => i * 100003 + j;
    T.corridors.forEach((c, ci) => {
      for (let i = 0; i < c.n; i++) {
        const k = key(Math.floor(c.x[i] / CELL), Math.floor(c.z[i] / CELL));
        let list = grid.get(k);
        if (!list) grid.set(k, (list = []));
        list.push(ci, i);
      }
    });
    const near = { c: -1, i: -1, s: 0, d: 0, w: 0, margin: -1e9 };
    const best = new Array(T.corridors.length);
    /**
     * Where (x, z) is on each corridor near it: fills `best[ci]` with { i, s, d } for the nearest sample's segment,
     * or null. Returns the corridor the point is most inside (the largest margin to its banks).
     */
    function locateAll(x, z) {
      for (let c = 0; c < best.length; c++) best[c] = null;
      const gi = Math.floor(x / CELL), gj = Math.floor(z / CELL);
      const bestD2 = new Float64Array(best.length).fill(1e18);
      const bestI = new Int32Array(best.length).fill(-1);
      for (let a = -2; a <= 2; a++) {
        for (let b = -2; b <= 2; b++) {
          const list = grid.get(key(gi + a, gj + b));
          if (!list) continue;
          for (let q = 0; q < list.length; q += 2) {
            const c = list[q], i = list[q + 1];
            const C = T.corridors[c];
            const dx = x - C.x[i], dz = z - C.z[i];
            const d2 = dx * dx + dz * dz;
            if (d2 < bestD2[c]) {
              bestD2[c] = d2;
              bestI[c] = i;
            }
          }
        }
      }
      near.c = -1;
      near.margin = -1e9;
      for (let c = 0; c < best.length; c++) {
        const i = bestI[c];
        if (i < 0) continue;
        const C = T.corridors[c];
        // along and across the segment's own heading
        const cp = Math.cos(C.psi[i]), sp = Math.sin(C.psi[i]);
        const dx = x - C.x[i], dz = z - C.z[i];
        let along = dx * cp + dz * sp;
        const across = -dx * sp + dz * cp;
        // off the ends of a shortcut it does not count
        if ((i === 0 && along < -0.5) || (i === C.n - 1 && along > 0.5)) {
          if (c !== 0) continue;
        }
        const s = clamp(i * STEP + along, 0, C.len);
        const w = C.w[i];
        const r = { c, i, s, d: across, w, margin: w / 2 - Math.abs(across) };
        best[c] = r;
        if (r.margin > near.margin) {
          near.c = c;
          near.i = i;
          near.s = s;
          near.d = across;
          near.w = w;
          near.margin = r.margin;
        }
      }
      return near;
    }
    T.locateAll = locateAll;
    /** Where a point is along the main route: { s, d, sec, k, psi, w }. */
    T.locate = (x, z) => {
      locateAll(x, z);
      const m = best[0];
      if (!m) return null;
      return { s: m.s, d: m.d, sec: main.sec[m.i], k: main.k[m.i], psi: main.psi[m.i], w: main.w[m.i], h: main.h[m.i] };
    };
    T.pointAt = (s, d = 0) => {
      const f = clamp(s / STEP, 0, main.n - 1.001);
      const i = Math.floor(f), t = f - i;
      const x = main.x[i] + (main.x[i + 1] - main.x[i]) * t, z = main.z[i] + (main.z[i + 1] - main.z[i]) * t;
      const psi = main.psi[i] + wrap(main.psi[i + 1] - main.psi[i]) * t;
      return { x: x - Math.sin(psi) * d, z: z + Math.cos(psi) * d, psi, h: main.h[i] + (main.h[i + 1] - main.h[i]) * t, w: main.w[i], sec: main.sec[i] };
    };

    // ---------- the cross streets (7.3) ----------
    // Each crossing is a straight street square to the route at the crossing, 10 m between the kerbs, out to a back
    // street that runs beside the route behind the houses: there the cross traffic turns in and out of sight. In the
    // crossing's own frame a runs along the route's heading at the crossing, b across it (+ to the right).
    for (const c of T.crossings) {
      const p = T.pointAt(c.s);
      const cp = Math.cos(p.psi), sp = Math.sin(p.psi);
      c.o = { x: p.x, z: p.z, h: p.h, psi: p.psi, w: p.w };
      c.half = 5; // kerb to kerb, each side of its middle
      c.walk = 4.5; // the pavement, kerb to the corner blocks' fronts
      c.back = p.w / 2 + 4.5 + 16.3 + 1.5 + 3.5; // the back street's middle: past the corner blocks' wings and a pavement
      c.backHalf = 3.5;
      c.reach = 46; // the back street, each way from the cross street
      c.at = (a, b) => ({ x: p.x + a * cp - b * sp, z: p.z + a * sp + b * cp });
      c.frame = (x, z) => ({ a: (x - p.x) * cp + (z - p.z) * sp, b: -(x - p.x) * sp + (z - p.z) * cp });
    }
    /**
     * A way through crossing c for the cross traffic: in along the back street on side `from` (±1) from its end
     * `endIn` (±1, along a), across the route, and out along the back street on the other side to its end `endOut`,
     * keeping `lane` metres to the right of the middle. Corners rounded (radius 8). Points { x, z, a, b }, with their
     * distance along it in `u`, and the whole length in `len`.
     */
    T.crossPath = (c, from, endIn, endOut, lane = 1.6) => {
      const B = c.back, R = 8;
      const mid = [[endIn * c.reach, from * B], [0, from * B], [0, -from * B], [endOut * c.reach, -from * B]];
      // round the two corners
      const pts = [mid[0]];
      for (let k = 1; k <= 2; k++) {
        const [px, py] = mid[k - 1], [cx, cy] = mid[k], [nx, ny] = mid[k + 1];
        const la = Math.hypot(cx - px, cy - py), lb = Math.hypot(nx - cx, ny - cy);
        const ux = (cx - px) / la, uy = (cy - py) / la, vx = (nx - cx) / lb, vy = (ny - cy) / lb;
        const turn = ux * vy - uy * vx; // + to the left in (a, b)
        const ox = -uy * Math.sign(turn), oy = ux * Math.sign(turn); // towards the circle's middle
        const ax = cx - ux * R, ay = cy - uy * R;
        const mx = ax + ox * R, my = ay + oy * R;
        const a0 = Math.atan2(ay - my, ax - mx);
        const sweep = Math.acos(clamp(ux * vx + uy * vy, -1, 1)) * Math.sign(turn);
        for (let q = 0; q <= 8; q++) {
          const an = a0 + (sweep * q) / 8;
          pts.push([mx + Math.cos(an) * R, my + Math.sin(an) * R]);
        }
      }
      pts.push(mid[3]);
      // the lane: to the right of the way it goes; the right of (da, db) is (−db, da) turned... in (a, b) with b to the
      // right of a, the right of a heading (ua, ub) is (−ub, ua)
      const out = [];
      let u = 0;
      for (let i = 0; i < pts.length; i++) {
        const [a, b] = pts[i];
        const [qa, qb] = pts[Math.min(pts.length - 1, i + 1)], [ra, rb] = pts[Math.max(0, i - 1)];
        const ta = qa - ra, tb = qb - rb, tl = Math.hypot(ta, tb) || 1;
        const la = a + (-tb / tl) * lane, lb = b + (ta / tl) * lane;
        if (out.length) u += Math.hypot(la - out[out.length - 1].a, lb - out[out.length - 1].b);
        const w = c.at(la, lb);
        out.push({ x: w.x, z: w.z, a: la, b: lb, u });
      }
      out.len = u;
      return out;
    };
    /** where on a cross path at u: { x, z, a, b, head } (head: the heading in the world) */
    T.pathAt = (P, u) => {
      u = clamp(u, 0, P.len);
      let i = 0;
      while (i < P.length - 2 && P[i + 1].u < u) i++;
      const A = P[i], Bq = P[i + 1];
      const f = Bq.u > A.u ? (u - A.u) / (Bq.u - A.u) : 0;
      return { x: A.x + (Bq.x - A.x) * f, z: A.z + (Bq.z - A.z) * f, a: A.a + (Bq.a - A.a) * f, b: A.b + (Bq.b - A.b) * f, head: Math.atan2(Bq.z - A.z, Bq.x - A.x) };
    };

    // ---------- the world the physics asks ----------
    const inPatch = (list, s, d) => {
      for (const p of list) if (s >= p.s0 && s <= p.s1 && d >= p.d0 && d <= p.d1) return p;
      return null;
    };
    function surfaceAt(x, z) {
      const n = locateAll(x, z);
      if (n.c < 0) return SURF.loose;
      const C = T.corridors[n.c];
      if (n.margin < 0.7) return SURF.loose; // the last bit before a bank
      if (n.c !== 0) {
        // a shortcut: its own surface, ice in the yard's gateway
        if (C.id === 'yard' && n.s > C.len * 0.08 && n.s < C.len * 0.14) return SURF.ice;
        return SURF[C.surf] || SURF.loose;
      }
      const s = n.s, d = n.d;
      if (inPatch(T.ice, s, d)) return SURF.ice;
      // rails
      const g = T.rails.gauge;
      for (const r of T.rails.along) {
        if (s < r.s0 || s > r.s1) continue;
        for (const tc of r.tracks) if (Math.abs(Math.abs(d - tc) - g) < 0.07) return SURF.rail;
      }
      for (const r of T.rails.across) {
        if (Math.abs(s - r.s) > 4) continue;
        for (const tc of r.tracks) if (Math.abs(Math.abs(s - r.s - tc) - g) < 0.07) return SURF.rail;
      }
      if (inPatch(T.sand, s, d)) return SURF.sand;
      if (inPatch(T.cobbles, s, d)) return SURF.cobbles;
      // Slottsplassen off the driven line: loose
      if (s < 45 && Math.abs(d) > 6) return SURF.loose;
      return SURF.packed;
    }
    function heightAt(x, z) {
      const n = locateAll(x, z);
      if (n.c < 0) return main.h[0];
      const C = T.corridors[n.c];
      return C.h[n.i];
    }
    function slopeAt(x, z, out) {
      const n = locateAll(x, z);
      if (n.c < 0) {
        out[0] = out[1] = 0;
        return out;
      }
      const C = T.corridors[n.c];
      const i = clamp(n.i, 1, C.n - 2);
      const g = (C.h[i + 1] - C.h[i - 1]) / (2 * STEP);
      out[0] = g * Math.cos(C.psi[i]);
      out[1] = g * Math.sin(C.psi[i]);
      return out;
    }
    // the banks: soft. Outside every corridor, the depth past the nearest bank and the way back in
    const hit = { d: 0, nx: 0, nz: 0, hard: false, kind: 'bank' };
    function probe(x, z) {
      const n = locateAll(x, z);
      // the end of the bay is the stadium's wall of people and snow: soft, pushing back along the street
      if (n.c === 0 && n.i >= main.n - 1) {
        const ps = main.psi[main.n - 1];
        const past = (x - main.x[main.n - 1]) * Math.cos(ps) + (z - main.z[main.n - 1]) * Math.sin(ps);
        if (past > 0 && (n.margin >= 0 || past > -n.margin)) {
          hit.d = -past;
          hit.nx = -Math.cos(ps);
          hit.nz = -Math.sin(ps);
          hit.hard = false;
          hit.kind = 'bank';
          return hit;
        }
      }
      if (n.c < 0 || n.margin >= 0) return null;
      const C = T.corridors[n.c];
      const psi = C.psi[n.i];
      const side = n.d > 0 ? 1 : -1;
      // the way back in: across the street, towards its middle
      hit.d = n.margin;
      hit.nx = Math.sin(psi) * side;
      hit.nz = -Math.cos(psi) * side;
      hit.hard = false;
      hit.kind = 'bank';
      return hit;
    }
    T.world = { surface: surfaceAt, slope: slopeAt, probe, h: heightAt };
    T.surfaceAt = surfaceAt;
    T.heightAt = heightAt;

    built = T;
    return T;
  }

  // ---------- the scripted driver (4.3) ----------
  // A line through the town (the main route, or with a shortcut), smoothed within the banks for the least bending; a
  // speed plan from the grip under it; and hands that steer the front tyres' slip (from where they would roll, so the
  // opposite lock a slide needs comes by itself), a throttle that holds a slide in the tight turns, and the brakes.
  const DRV = {
    margin: 2.6, // m kept from a bank by the line (the car is 1.95 wide)
    vmax: 40, // m/s: the scripted driver goes no faster than this in town
    gripUse: 0.86, // of g, round a bend at the plan's speed
    brakeA: 7.4, // m/s² the plan brakes with on snow
    share: 0.7, // how much of the throttle a bend at the plan's speed takes away
    look: 0.45, // s of look-ahead for the steering
    kLook: 0.15, // s ahead that the bend is read for the turn-in: the car takes that long to set into it
    kErr: 0.6, // the hands: how hard they answer the way to the line ahead, a yaw too fast or slow, a metre off the line
    kYaw: 1.6,
    kOff: 0.05,
    slideK: 1 / 120, // bends tighter than this, taken slower than slideV, are slid
    slideV: 90 / 3.6,
    slideMin: 42 / 3.6, // (slower than this, in first gear, the throttle is too sharp to hold a slide with)
    slideB: 22 * RAD, // the slide's angle there
    slideT0: 0.45, // and the throttle that holds it: steady, more as it straightens, less as it grows
    slideKb: 1.5,
    slideKd: 2.5,
  };

  function makeLine(T, shortcut) {
    // the path: the main line, or the main line with a shortcut in it
    const xs = [], zs = [], ws = [], cs = [], ss = [];
    const main = T.main;
    const push = (C, i, s) => {
      xs.push(C.x[i]);
      zs.push(C.z[i]);
      ws.push(C.w[i]);
      cs.push(C.psi[i]);
      ss.push(s);
    };
    const sc = shortcut ? T.shortcuts[shortcut] : null;
    for (let i = 0; i < main.n; i++) {
      const s = i * STEP;
      if (sc && s >= sc.join[0] && s < sc.join[1]) {
        if (s < sc.join[0] + STEP) for (let j = 0; j < sc.n; j++) push(sc, j, sc.join[0] + (j / (sc.n - 1)) * (sc.join[1] - sc.join[0]));
        continue;
      }
      push(main, i, s);
    }
    const n = xs.length;
    // every other sample is enough for the smoothing
    const d = new Float64Array(n);
    const lim = new Float64Array(n);
    for (let i = 0; i < n; i++) lim[i] = Math.max(0, ws[i] / 2 - Math.min(DRV.margin, Math.max(1.4, ws[i] / 2 - 0.6)));
    const px = new Float64Array(n), pz = new Float64Array(n);
    const nx = new Float64Array(n), nz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      nx[i] = -Math.sin(cs[i]);
      nz[i] = Math.cos(cs[i]);
    }
    const place = () => {
      for (let i = 0; i < n; i++) {
        px[i] = xs[i] + nx[i] * d[i];
        pz[i] = zs[i] + nz[i] * d[i];
      }
    };
    // least bending: on every third sample, move each point along its normal against the second difference of the
    // second difference, within the banks; the samples between follow
    const E = 3;
    const m = Math.floor((n - 1) / E) + 1;
    const qx = new Float64Array(m), qz = new Float64Array(m), qd = new Float64Array(m), ql = new Float64Array(m);
    const qnx = new Float64Array(m), qnz = new Float64Array(m), bx = new Float64Array(m), bz = new Float64Array(m);
    for (let q = 0; q < m; q++) {
      const i = Math.min(n - 1, q * E);
      let l = lim[i];
      for (let j = Math.max(0, i - E); j <= Math.min(n - 1, i + E); j++) l = Math.min(l, lim[j]);
      ql[q] = l;
      qnx[q] = nx[i];
      qnz[q] = nz[i];
    }
    for (let it = 0; it < 4000; it++) {
      for (let q = 0; q < m; q++) {
        const i = Math.min(n - 1, q * E);
        qx[q] = xs[i] + qnx[q] * qd[q];
        qz[q] = zs[i] + qnz[q] * qd[q];
      }
      for (let q = 1; q < m - 1; q++) {
        bx[q] = qx[q - 1] - 2 * qx[q] + qx[q + 1];
        bz[q] = qz[q - 1] - 2 * qz[q] + qz[q + 1];
      }
      for (let q = 3; q < m - 3; q++) {
        const gx = bx[q - 1] - 2 * bx[q] + bx[q + 1];
        const gz = bz[q - 1] - 2 * bz[q] + bz[q + 1];
        qd[q] = clamp(qd[q] - (gx * qnx[q] + gz * qnz[q]) * 0.12, -ql[q], ql[q]);
      }
    }
    for (let i = 0; i < n; i++) {
      const f = i / E, q = Math.min(m - 2, Math.floor(f)), u = f - q;
      d[i] = qd[q] + (qd[q + 1] - qd[q]) * u;
    }
    place();
    // the line's own heading and bending, and its length
    const lp = new Float64Array(n), lk = new Float64Array(n), ls = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      lp[i] = Math.atan2(pz[i1] - pz[i0], px[i1] - px[i0]);
      if (i > 0) ls[i] = ls[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]);
    }
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 3), i1 = Math.min(n - 1, i + 3);
      lk[i] = i1 > i0 ? wrap(lp[i1] - lp[i0]) / Math.max(0.5, ls[i1] - ls[i0]) : 0;
    }
    return { n, x: px, z: pz, psi: lp, k: lk, ls, s: Float64Array.from(ss), d, shortcut: shortcut || null, len: ls[n - 1] };
  }

  /** The fastest speed at each point of the line: the grip round its bends, and what can be braked before the next. */
  function speedPlan(T, line, o = {}) {
    const n = line.n;
    const v = new Float64Array(n);
    const g = 9.81;
    const mu = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const sf = T.surfaceAt(line.x[i], line.z[i]);
      mu[i] = sf.mu;
    }
    for (let i = 0; i < n; i++) {
      // the grip a little ahead and behind counts (an ice patch in a bend)
      let m = 1;
      for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) m = Math.min(m, mu[j] / SURF.packed.mu);
      let k = 0;
      for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++) k = Math.max(k, Math.abs(line.k[j]));
      const a = (o.gripUse || DRV.gripUse) * g * Math.max(0.3, m);
      v[i] = Math.min(o.vmax || DRV.vmax, Math.sqrt(a / Math.max(k, 1e-4)));
    }
    // braking: from each point back, no faster than can be braked to the next
    for (let i = n - 2; i >= 0; i--) {
      const ds = line.ls[i + 1] - line.ls[i];
      const m = Math.max(0.25, mu[i] / SURF.packed.mu);
      const a = (o.brakeA || DRV.brakeA) * Math.min(1, m * 1.1);
      v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * a * ds));
    }
    return v;
  }

  class Driver {
    constructor(T, o = {}) {
      this.T = T;
      this.o = o;
      this.line = makeLine(T, o.shortcut);
      this.plan = speedPlan(T, this.line, o);
      // where the driver slides (4.3): the tight bends, from a little before the apex to their way out
      const L = this.line;
      this.slideAt = new Uint8Array(L.n);
      if (o.slide !== false) {
        for (let i = 0; i < L.n; i++) {
          let k = 0;
          for (let j = Math.max(0, i - 6); j <= Math.min(L.n - 1, i + 2); j++) k = Math.max(k, Math.abs(L.k[j]));
          if (k > DRV.slideK && this.plan[i] < DRV.slideV && this.plan[i] > DRV.slideMin) this.slideAt[i] = 1;
        }
      }
      this.i = 0;
      this.pb = 0;
      this.horn = 0;
      // where each point of the line is on the route (for the traffic's advice: drive-traffic.js)
      this.lineS = new Float64Array(L.n);
      this.lineD = new Float64Array(L.n);
      for (let j = 0; j < L.n; j++) {
        const at = T.locate(L.x[j], L.z[j]);
        this.lineS[j] = at ? at.s : j * STEP;
        this.lineD[j] = at ? at.d : 0;
      }
      for (let j = 1; j < L.n; j++) this.lineS[j] = Math.max(this.lineS[j], this.lineS[j - 1]);
      this.advice = null; // { shift, cap, horn } from the traffic, set before each input
    }
    /** Where the car is on the line (the nearest point, searched near the last one). */
    find(s) {
      const L = this.line;
      let best = this.i, bd = 1e18;
      for (let j = Math.max(0, this.i - 10); j < Math.min(L.n, this.i + 40); j++) {
        const dx = s.x - L.x[j], dz = s.z - L.z[j];
        const d2 = dx * dx + dz * dz;
        if (d2 < bd) {
          bd = d2;
          best = j;
        }
      }
      this.i = best;
      return best;
    }
    input(s) {
      const L = this.line;
      const i = this.find(s);
      const v = s.speed;
      // where the line is at the look-ahead, and how far the car is off it
      const ahead = Math.min(L.n - 1, i + Math.max(4, Math.round(v * DRV.look + 3)));
      const chi = s.psi + Math.atan2(s.v, Math.max(0.5, s.u));
      const adv = this.advice;
      const sh = adv ? adv.shift : 0; // the traffic moves the line aside to pass
      const ex = s.x - L.x[i], ez = s.z - L.z[i];
      const off = -ex * Math.sin(L.psi[i]) + ez * Math.cos(L.psi[i]) - sh; // + to the right of the (moved) line
      const tx = L.x[ahead] - Math.sin(L.psi[ahead]) * sh, tz = L.z[ahead] + Math.cos(L.psi[ahead]) * sh;
      const want = Math.atan2(tz - s.z, tx - s.x);
      const err = wrap(want - chi);
      const k = L.k[Math.min(L.n - 1, i + Math.round((v * DRV.kLook) / STEP))];
      const rWant = v * k + err * 1.2;
      const fs = clamp(err * DRV.kErr + (rWant - s.r) * DRV.kYaw + Math.atan(CAR.L * k) * 0.5 - clamp(off, -2, 2) * DRV.kOff, -12 * RAD, 9 * RAD);
      const wheel = clamp((v > 2 ? s.align : 0) + fs, -CAR.steerMax, CAR.steerMax); // the front wheels' angle, outright
      // the speed: the plan a little ahead (the car takes time to answer)
      const j = Math.min(L.n - 1, i + Math.round(v * 0.25 + 1));
      const vt = Math.min(this.plan[j], adv ? adv.cap : 1e9);
      let throttle = 0, brake = 0;
      const dv = vt - v;
      if (dv > 0.6) throttle = 1;
      else if (dv > -0.4) throttle = clamp(0.3 + dv * 0.5, 0, 1);
      else brake = clamp(-dv * 0.35, 0, 1);
      // the throttle shares the rear tyres with the bend: the harder the car corners, the less of it
      const use = Math.min(1, Math.abs(s.ay) / (DRV.gripUse * 9.81));
      throttle *= 1 - DRV.share * use * use;
      const b = Math.abs(s.beta);
      const db = (b - this.pb) / DT;
      this.pb = b;
      let tc = true;
      // in a tight bend, on the way out: the throttle swings the tail out and holds it there
      if (this.slideAt[i] && brake === 0 && v > 6) {
        throttle = clamp(DRV.slideT0 + (DRV.slideB - b) * DRV.slideKb - db * DRV.slideKd, 0.15, 1);
        tc = false;
      } else if (b > 25 * RAD) throttle *= 0.4; // a slide that grows past 25° wants less throttle
      return { wheel, throttle, brake, hands: true, tc, abs: true, horn: !!(adv && adv.horn), off };
    }
  }

  // ---------- one run: the car, the town and the clock ----------
  const DIFF = {
    // the clocks are set from the run, one number each: with the open-road car (2026-12-13) the scripted driver takes
    // 1:15 without traffic and 1:21 to 1:23 with it. Normal is 1:30, the "about a minute and a half" first asked for;
    // hard is about the driver's own time in traffic. (With the car of the first plan they were 2:05, 1:55 and 1:47.)
    // help: the game's hand on a slide; tc: how far past the grip's peak the rear wheels may spin (drive-physics.js)
    easy: { clock: 106.5, help: 1, tc: 3, abs: true, penalty: 3 },
    normal: { clock: 91.5, help: 0.75, tc: 4, abs: true, penalty: 5 },
    hard: { clock: 84.5, help: 0.45, tc: 6, abs: true, penalty: 5 },
  };

  class Run {
    constructor(T, o = {}) {
      this.T = T;
      this.o = o;
      this.diff = DIFF[o.difficulty] || DIFF.normal;
      const st = T.start;
      this.car = Phys.create({ x: st.x, z: st.z, psi: st.psi });
      this.t = 0; // since the start
      this.penalty = 0;
      this.state = 'run'; // 'run', 'bay' (past the line, the clock stopped), 'done'
      this.events = [];
      this.s = 0;
      this.sec = 1;
      this.best = 0; // the furthest along the route
      this.slideT = 0;
      this.topV = 0;
      this.minTurnV = { 8: 99 };
      this.secTop = {};
      this.hits = 0;
      this.touched = false;
      this.finishT = null;
      this.still = 0;
      if (o.driver) this.driver = new Driver(T, typeof o.driver === 'object' ? o.driver : {});
      // the traffic and the people (drive-traffic.js), when it is there and not switched off
      const TR = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? (o.traffic === false ? null : require('./drive-traffic.js')) : globalThis.DriveTraffic;
      if (TR && o.traffic !== false) this.traffic = TR.create(T, { seed: o.seed == null ? 1 : o.seed, difficulty: o.difficulty, vehicles: o.vehicles });
    }
    get clock() {
      return this.diff.clock - this.t - this.penalty;
    }
    step(inp) {
      const c = this.car;
      this.events.length = 0;
      if (this.driver) {
        if (this.traffic) this.driver.advice = this.traffic.advise(c, this, this.driver);
        inp = this.driver.input(c);
      }
      const help = this.diff.help;
      const full = Object.assign({ help, tc: this.diff.tc || inp.tc, abs: this.diff.abs || inp.abs }, inp);
      if (this.driver) {
        full.tc = inp.tc;
        full.abs = true;
        full.help = 0;
      }
      const hits0 = c.hits;
      if (c.stuck > 0) {
        // in the bank: the wheels spin, the car goes nowhere
        c.stuck -= DT;
        c.u *= 0.9;
        c.v *= 0.9;
        c.r *= 0.9;
        full.throttle = 0;
      }
      Phys.step(c, full, this.T.world);
      const banked = c.hits > hits0;
      // the traffic counts its own knocks and penalties into this.hits and the events
      this.hornOn = !!inp.horn;
      if (this.traffic) this.traffic.step(DT, this, this.hornOn);
      if (banked) {
        this.hits++;
        this.touched = true;
        this.events.push({ type: 'bank', speed: c.lastHit.speed, hard: c.lastHit.hard });
      }
      if (this.state === 'run') this.t += DT;
      // where the car is
      const at = this.T.locate(c.x, c.z);
      if (at) {
        // progress only counts forwards and near the line (a shortcut is mapped onto the route by its ends)
        if (at.s > this.best && at.s < this.best + 60) this.best = at.s;
        this.s = at.s;
        if (at.sec !== this.sec && at.s >= this.best - 1) {
          this.sec = at.sec;
          this.events.push({ type: 'section', sec: at.sec });
        }
      }
      // a shortcut's far end puts progress past its corridor
      const n = this.T.locateAll(c.x, c.z);
      if (n.c > 0) {
        const C = this.T.corridors[n.c];
        const f = n.s / C.len;
        const s = C.join[0] + f * (C.join[1] - C.join[0]);
        if (s > this.best && s < this.best + 60) this.best = s;
      }
      // figures for the check and the result card
      if (this.state === 'run') {
        if (Math.abs(c.beta) > 10 * RAD && c.speed > 3) this.slideT += DT;
        if (c.speed > this.topV) this.topV = c.speed;
        const sec = this.sec;
        this.secTop[sec] = Math.max(this.secTop[sec] || 0, c.speed);
        // the slowest point of the hairpin (section 8's first 30 m)
        if (sec === 8 && this.best < this.T.secStart[7] + 30) this.minTurnV[8] = Math.min(this.minTurnV[8], c.speed);
        if (this.best >= this.T.finish) {
          this.state = 'bay';
          this.finishT = this.t;
          this.events.push({ type: 'finish', t: this.t, clock: this.clock });
        }
      }
      this.still = c.speed < 0.5 ? this.still + DT : 0;
    }
    /** R: back on the route's line, standing, facing the right way (3.3). Costs 3 s. */
    reset() {
      const p = this.T.pointAt(Math.max(0, this.best - 4));
      Phys.place(this.car, p.x, p.z, p.psi);
      this.penalty += 3;
      this.events.push({ type: 'reset' });
    }
  }

  // ---------- where the landmarks stand (7.3, 10.4) ----------
  /**
   * The modelled landmarks placed along the route: `L` is `meta.driveLandmarks.parts` of drive-landmarks.vgm. Each is
   * set where section 4.2 puts it, turned to its street, and moved along (or back) until its outline is clear of every
   * street by `margin`; one that finds no clear place is left out (the world then draws its stand-in).
   * A place: { part, x, z, y, phi, mirror, poly }: the part's origin, phi the world heading of its +z (atan2 of z over
   * x, as psi), mirror: its x turned over, poly: its outline in the world, for keeping fronts and trees out of it.
   */
  function landmarks(T, L, margin = 0.8) {
    const main = T.main;
    const out = {};
    const groundAt = (x, z) => {
      let best = 1e18, h = main.h[0];
      for (let i = 0; i < main.n; i += 4) {
        const d2 = (x - main.x[i]) ** 2 + (z - main.z[i]) ** 2;
        if (d2 < best) {
          best = d2;
          h = main.h[i];
        }
      }
      return h - 0.12 - Math.min(2, Math.sqrt(best) / 300);
    };
    // the part's frame to the world: +z heads along phi, +x along phi - 90°
    const world = (ox, oz, phi, mirror) => ([lx, lz]) => {
      const x = mirror ? -lx : lx;
      return [ox + x * Math.sin(phi) + lz * Math.cos(phi), oz - x * Math.cos(phi) + lz * Math.sin(phi)];
    };
    const inStreet = (x, z) => {
      const n = T.locateAll(x, z);
      return n.c >= 0 && n.margin > -margin;
    };
    const clearPoly = (poly) => {
      for (let k = 0; k < poly.length; k++) {
        const [ax, az] = poly[k], [bx, bz] = poly[(k + 1) % poly.length];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
        for (let j = 0; j < n; j++) if (inStreet(ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n)) return false;
      }
      return true;
    };
    const box = (P) => [[P.min[0], P.max[1]], [P.max[0], P.max[1]], [P.max[0], P.min[1]], [P.min[0], P.min[1]]];
    const bounds = (name) => {
      const o = L[name]?.outline || [];
      const xs = o.map((p) => p[0]), zs = o.map((p) => p[1]);
      return { min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] };
    };
    const at = (name, ox, oz, phi, mirror = false, outline = null) => {
      const f = world(ox, oz, phi, mirror);
      const poly = (outline || L[name].outline).map(f);
      return { part: name, x: ox, z: oz, phi, mirror, poly, y: Math.min(...poly.map(([x, z]) => groundAt(x, z)), groundAt(ox, oz)) };
    };
    const ok = (...places) => places.every((p) => clearPoly(p.poly));
    // a place beside the street: s along, `back` metres behind the pavement's back line (4.5 m past the kerb), on `side`
    const beside = (s, side, back = 0) => {
      const p = T.pointAt(s);
      const d = side * (p.w / 2 + 4.5 + back);
      return { x: p.x - Math.sin(p.psi) * d, z: p.z + Math.cos(p.psi) * d, psi: p.psi, phi: p.psi - side * (Math.PI / 2) };
    };
    // the first s (from a list in order of preference) and setback where `make` gives places that are all clear
    const search = (list, backs, make) => {
      for (const back of backs) for (const s of list) {
        const ps = make(s, back);
        if (ps && ok(...ps)) return ps;
      }
      return null;
    };
    const near = (s0, span, step = 2) => {
      const l = [s0];
      for (let k = step; k <= span; k += step) l.push(s0 + k, s0 - k);
      return l;
    };
    const S = (n) => T.secStart[n - 1];

    // the Palace: its front to the square, the car waiting 10 m before the middle arch, facing down the hill
    if (L.lmPalace) {
      // the car waits at carWaits (0, 0, 10 in its frame) heading along its −x: the Palace's +z is the car's left
      const st = T.start;
      const cw = L.lmPalace.steps?.carWaits?.at || [0, 0, 10];
      const phi = st.psi - Math.PI / 2;
      const ox = st.x - Math.cos(phi) * cw[2] - Math.sin(phi) * cw[0], oz = st.z - Math.sin(phi) * cw[2] + Math.cos(phi) * cw[0];
      out.palace = at('lmPalace', ox, oz, phi);
      out.palace.y = groundAt(st.x, st.z); // the arcade's floor level with the apron the car waits on (a plinth below)
    }
    // Karl Johan's statue in the half ring of the terrace, the steps down along the route, beside the way down
    if (L.lmPalaceTerrace && L.lmStatue) {
      const tOut = L.lmPalaceTerrace.outline.concat(L.lmPalaceTerrace.outline.slice().reverse().map(([x, z]) => [-x, z]));
      const steps = [[-6, 29.4], [6, 29.4], [6, 34], [-6, 34]];
      const ps = search([40, 50, 35, 60, 30].map((s) => s + (T.porch || 0)), [0], (s) => {
        for (let off = 18; off <= 70; off += 2) {
          for (const side of [-1, 1]) {
            const p = T.pointAt(s);
            const d = side * off;
            const x = p.x - Math.sin(p.psi) * d, z = p.z + Math.cos(p.psi) * d;
            const pl = [at('lmPalaceTerrace', x, z, p.psi, false, tOut), at('lmPalaceTerrace', x, z, p.psi, false, steps), at('lmStatue', x, z, p.psi)];
            if (ok(...pl) && !(out.palace && pl.some((q) => q.poly.some(([a, b]) => inPoly(out.palace.poly, a, b))))) return pl;
          }
        }
        return null;
      });
      if (ps) {
        out.terrace = ps[0];
        out.terrace.poly = ps[0].poly;
        out.statue = ps[2];
        out.statue.y = out.terrace.y;
      }
    }
    // the University on the left of Karl Johans gate: the wings' ends on the pavement, the middle building 49 m back
    if (L.lmUniversity && L.lmUniversityWing) {
      const ps = search(near(S(2) + 150, 40, 4), [0, 2, 4], (s, back) => {
        const b = beside(s, -1, back);
        const f = world(b.x, b.z, b.phi, false);
        const [ux, uz] = f([0, -49]);
        const [wx, wz] = f([-47, 0]), [ex, ez] = f([47, 0]);
        return [at('lmUniversity', ux, uz, b.phi), at('lmUniversityWing', wx, wz, b.phi), at('lmUniversityWing', ex, ez, b.phi, true)];
      });
      if (ps) {
        [out.university, out.wingWest, out.wingEast] = ps;
        const y = Math.min(...ps.map((p) => p.y));
        for (const p of ps) p.y = y;
      }
    }
    // Nationaltheatret on the right: its long side to Karl Johans gate, the columns facing on down the street
    if (L.lmTheatre) {
      const ps = search(near(S(2) + 60, 30), [1, 3, 5, 8], (s, back) => {
        const b = beside(s, 1, back);
        return [at('lmTheatre', b.x, b.z, b.phi, false, box({ min: [-34, -24], max: [23.4, 1.3] }))];
      });
      if (ps) out.theatre = ps[0];
    }
    // the National Gallery on the left of Universitetsgata
    if (L.lmGallery) {
      const ps = search(near(S(3) + 120, 50), [0, 1, 2, 4], (s, back) => {
        const b = beside(s, -1, back);
        return [at('lmGallery', b.x, b.z, b.phi)];
      });
      if (ps) out.gallery = ps[0];
    }
    // the old Rikshospitalet's wall on the right of the lower Pilestredet
    if (L.lmHospital) {
      const ps = search(near(S(5) + 60, 40), [0, 1, 2], (s, back) => {
        const b = beside(s, 1, back);
        return [at('lmHospital', b.x, b.z, b.phi, false, box(bounds('lmHospital')).map(([x, z]) => [x, Math.max(z, -31)]))];
      });
      if (ps) out.hospital = ps[0];
    }
    // the brewery on the right of the upper Pilestredet: its gateway where the lorry backs out (6.1)
    if (L.lmBrewery) {
      const g = L.lmBrewery.gateway?.at?.[0] ?? -6;
      const ps = search(near(S(9) + 110 + g, 6), [0, 1, 2], (s, back) => {
        const b = beside(s, 1, back);
        // its outline open where the gateway goes through it (the lorry stands in the gateway till it backs out)
        return [at('lmBrewery', b.x, b.z, b.phi, false, [[-35, 2.3], [g - 2.2, 2.3], [g - 2.2, -11.5], [g + 2.2, -11.5], [g + 2.2, 2.3], [35, 2.3], [35, -12], [-21, -12], [-21, -23], [-25, -23], [-25, -12], [-35, -12]])];
      });
      if (ps) {
        out.brewery = ps[0];
        // the gateway's way, where the lorry stands and backs out: a way like a street's
        const B = ps[0];
        B.gate = [[g - 2.2, 2.3], [g + 2.2, 2.3], [g + 2.2, -11.5], [g - 2.2, -11.5]].map(world(B.x, B.z, B.phi, B.mirror));
      }
    }
    // St. Olavs plass: six pieces of the ring round its middle, each where no street leaves the place
    if (L.lmSquareRing) {
      const s4 = S(4);
      const mid = T.pointAt(s4 + 45 * (Math.PI / 180) * 14 + (189 / 2) * (Math.PI / 180) * 17, -17);
      const R = (L.lmSquareRing.centre?.[2] ?? 26) + 0.5;
      let best = [];
      for (let a0 = 0; a0 < 60; a0 += 3) {
        const kept = [];
        for (let k = 0; k < 6; k++) {
          const a = ((a0 + k * 60) * Math.PI) / 180;
          const pl = at('lmSquareRing', mid.x + Math.cos(a) * R, mid.z + Math.sin(a) * R, a + Math.PI);
          if (ok(pl)) kept.push(pl);
        }
        if (kept.length > best.length) best = kept;
      }
      for (const p of best) p.y = Math.min(...best.map((q) => q.y));
      out.ring = best;
      out.ringMiddle = { x: mid.x, z: mid.z, y: mid.h };
    }
    out.list = [out.palace, out.terrace, out.statue, out.university, out.wingWest, out.wingEast, out.theatre, out.gallery, out.hospital, out.brewery, ...(out.ring || [])].filter(Boolean);
    out.inside = (x, z, pad = 0) => out.list.some((p) => inPoly(p.poly, x, z, pad));
    return out;
  }
  /** is (x, z) inside the outline (or within `pad` of it)? */
  function inPoly(poly, x, z, pad = 0) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    if (inside || pad <= 0) return inside;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j], [bx, bz] = poly[i];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < pad) return true;
    }
    return false;
  }

  const api = { ROUTE, SECTIONS, BAY, STEP, DRV, DIFF, town, makeLine, speedPlan, Driver, Run, landmarks, inPoly };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof window !== 'undefined' ? window : globalThis).DriveTown = api;
})();
