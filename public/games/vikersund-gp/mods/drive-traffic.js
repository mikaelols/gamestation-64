// Vikersund GP mods: the traffic and the people on the drive to Bislett. See vikersund-gp/DRIVE.md, section 6.
//
// Deterministic from a seed, no graphics, in Node with the rest. Everything that moves is set off when the limousine
// passes a point on the route (a little chance from the seed: ±1 s, another body or colour), so the route can be
// learned and no two attempts are quite the same. Vehicles keep to the right and keep their lanes; trams keep their
// rails and never give way; people in the street jump for a bank when they see the car coming, sooner after the
// horn; the cross traffic at Holbergs plass stops if the horn sounds in time. A hit costs time: a person +5 s (+3 on
// easy), and the car is never wrecked.
//
// Things live in the route's own frame: s along the main line, d across it (+ to the right). x, z, psi are worked
// out from those for the car and the picture.
//
//   const tr = DriveTraffic.create(town, { seed, difficulty })
//   tr.step(dt, run, horn)          after the car's step: moves everything, the car against it, events into run.events
//   tr.advise(car, run, driver)     for the scripted driver: { shift (m, + right), cap (m/s), horn }
//   tr.items                        [{ id, kind, x, z, psi, s, d, len, wid, state, paint, ... }] for the picture
(function () {
  'use strict';

  const Phys = typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./drive-physics.js') : globalThis.DrivePhysics;
  const { CAR, DT, clamp } = Phys;
  const KMH = 1 / 3.6;
  // The street keeps pace with the car. The traffic's speeds and set-off delays were written for the car of the first
  // plan (the scripted driver at 53 km/h on average); the open-road car is 1.4 times as fast, and so is everything it
  // meets, so that each meeting still happens where it was drawn. One number.
  const PACE = 1.4;
  const GONE = 270; // m: where the haze (drive-world.js, exp2 0.0064) leaves 5 % of a thing: out of sight there
  const BRAKE = 6.5; // m/s² the scripted driver counts on when it follows something
  const SIDE = 3.2; // m/s: how fast it moves its line aside to pass

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // the kinds: length, width, mass (kg; Infinity for what never gives), and whether it is a person
  const KINDS = {
    saloon: { len: 4.4, wid: 1.7, m: 1200 },
    small: { len: 3.8, wid: 1.55, m: 850 },
    taxi: { len: 4.7, wid: 1.75, m: 1400 },
    van: { len: 4.6, wid: 1.85, m: 2200 },
    lorry: { len: 6.8, wid: 2.3, m: 6000 },
    bus: { len: 9.5, wid: 2.45, m: 9000 },
    tram: { len: 11.5, wid: 2.3, m: Infinity },
    sledge: { len: 5.4, wid: 1.5, m: 900 }, // horse and sledge, nose to tail
    parked: { len: 4.4, wid: 1.75, m: Infinity }, // under snow at the kerb: as good as a wall
    person: { len: 0.5, wid: 0.5, m: 80, person: true },
    kicksled: { len: 1.5, wid: 0.6, m: 90, person: true },
  };
  const PAINTS = ['#2b3a4a', '#5a1f1f', '#2f4a32', '#6b6255', '#1d1d1d', '#7a6a4a', '#3d4a6b', '#8c8c86'];
  const COATS = ['#3b2f28', '#2a3346', '#5a4a3a', '#6b2a2a', '#2f3a2f', '#4a4a52', '#7a5a3a', '#1f1f24'];

  // The second kit's vehicles (drive-cars-b.vgm, vikersund-gp/models/DRIVE-CARS-B.md): length and width of each one's
  // `box` in meta.driveCarsB (the body, without the mirrors), its wheelbase, and its mass. The traffic runs in Node
  // without the model file, so the figures are here; drive-world.js warns if the meta ever differs from them.
  const KIT_B = {
    bSaloon36: { len: 5.012, wid: 1.787, wb: 3.074, m: 1350 },
    bSaloon33: { len: 4.600, wid: 1.818, wb: 3.162, m: 1300 },
    bSmall30: { len: 3.911, wid: 1.905, wb: 2.682, m: 1000 },
    bSmall30B: { len: 3.912, wid: 1.954, wb: 2.772, m: 1000 },
    bTourer: { len: 3.626, wid: 1.729, wb: 2.696, m: 950 },
    bCoupe: { len: 4.901, wid: 1.999, wb: 3.372, m: 1600 },
    bLimo20: { len: 5.300, wid: 2.236, wb: 3.838, m: 2300 },
    bBus: { len: 10.031, wid: 2.551, wb: 5.792, m: 9000 },
    bTramCream: { len: 12.882, wid: 2.560, m: Infinity },
    bTramGrey: { len: 12.882, wid: 2.560, m: Infinity },
    bTramWorks: { len: 13.877, wid: 2.561, m: Infinity },
  };
  // which of them stands in which of the first kit's places, taken by the thing's number
  const SLOTS_B = {
    saloon: ['bSaloon36', 'bCoupe', 'bLimo20', 'bSaloon33'],
    small: ['bSmall30', 'bTourer', 'bSmall30B'],
    // at the kerb under snow: the narrower cars (2 m and under), so none stands further into the street than before
    parked: ['bSaloon33', 'bSmall30', 'bTourer', 'bSmall30B', 'bSaloon36'],
    bus: ['bBus'],
    tram: ['bTramCream', 'bTramGrey'],
  };
  function kitB(items, wAt) {
    const n = {};
    for (const it of items) {
      const list = SLOTS_B[it.kind];
      if (!list) continue;
      const k = (n[it.kind] = (n[it.kind] || 0) + 1) - 1;
      const name = list[k % list.length];
      const B = KIT_B[name];
      it.kitB = name;
      it.trailer = false; // the new cars run alone
      // the parked keep their inner side where the first kit's had it (0.125 m into the street), whatever their width
      if (it.kind === 'parked') it.d = Math.sign(it.d) * (wAt(it.s) / 2 - 0.125 + B.wid / 2);
      it.len = B.len;
      it.wid = B.wid;
      if (B.wb) it.wb = B.wb;
      if (isFinite(it.m)) it.m = B.m;
    }
    // the works car (bTramWorks) is not stood anywhere: every rail end has a tram starting or ending on its track, a
    // car's lane through it, or the stadium's front behind it (DRIVE.md 10.7)
  }

  function create(T, o = {}) {
    const seed = o.seed == null ? 1 : o.seed;
    const r = rng(seed * 7919 + 13);
    const diff = o.difficulty || 'normal';
    const S = (n) => T.secStart[n - 1];
    const wAt = (s) => T.pointAt(s).w;
    const X1 = T.crossings[0].s, X2 = T.crossings[1].s;
    const items = [];
    let id = 0;
    const jitter = () => (0.4 + r() * 1.2) / PACE; // the set-off delay after the trigger: about 0.7 s, ±0.4

    /**
     * along: a vehicle in a lane. s0 where it starts, trig the car's progress that sets it off, v (km/h, + with the
     * route, − against it), lane 'right' | 'left' | a d, from: a d it pulls out from (the kerb), stop: [s, seconds]
     */
    function along(kind, s0, trig, v, lane, extra = {}) {
      const K = KINDS[kind];
      const w = wAt(s0);
      const d = typeof lane === 'number' ? lane : lane === 'left' ? -w / 4 : w / 4;
      items.push(Object.assign({ id: id++, kind, mode: 'along', s: s0, end: s0 + Math.sign(v || 1) * 280, d: extra.from != null ? extra.from : d, lane: d, laneF: typeof lane === 'number' ? null : d / w, v0: v * KMH * PACE, v: 0, vd: 0, len: K.len, wid: K.wid, m: K.m, person: !!K.person, trig, delay: jitter(), state: 'wait', paint: PAINTS[Math.floor(r() * PAINTS.length)] }, extra));
    }
    /** across: something crossing the route at s, from d0 to d1 at v km/h */
    function across(kind, s, d0, d1, trig, v, extra = {}) {
      const K = KINDS[kind];
      const it = Object.assign({ id: id++, kind, mode: 'across', s, d: d0, d0, d1, v0: v * KMH * PACE, v: 0, vd: 0, len: K.len, wid: K.wid, m: K.m, person: !!K.person, trig, delay: jitter(), state: 'wait', paint: (K.person ? COATS : PAINTS)[Math.floor(r() * 8)] }, extra);
      if (it.path) {
        // on a cross street's way (drive-town.js crossPath): it sets off as far from the road's edge as it did from d0
        const w = wAt(s);
        let uRoad = 0;
        while (uRoad < it.path.len && Math.abs(T.pathAt(it.path, uRoad).b) > w / 2) uRoad += 0.25;
        it.u = Math.max(0, uRoad - (Math.abs(d0) - w / 2));
        it.d = T.pathAt(it.path, it.u).b;
      }
      items.push(it);
    }
    /** the way through crossing n (1 or 2) from side `from`, in from the back street's end endIn, out to endOut */
    const crossWay = (n, from, endIn, endOut) => T.crossPath(T.crossings[n - 1], from, endIn, endOut);
    /** a person crossing the street at s, setting off when the car is `ahead` metres away */
    function walker(s, ahead = 62, extra = {}) {
      const w = wAt(s);
      const side = r() < 0.5 ? -1 : 1;
      across('person', s, side * (w / 2 + 0.6), -side * (w / 2 + 0.6), s - ahead - r() * 10, 4.6 + r() * 1.4, extra);
    }
    const parked = (s, side) => {
      const w = wAt(s);
      items.push({ id: id++, kind: 'parked', mode: 'still', s, d: side * (w / 2 + 0.75), len: 4.4, wid: 1.75, m: Infinity, trig: -1e9, delay: 0, state: 'go', v: 0, vd: 0, paint: PAINTS[Math.floor(r() * PAINTS.length)] });
    };

    // ---------- vehicles (6.1) ----------
    const w2 = wAt(S(2) + 50);
    along('taxi', S(2) + 70, S(2) - 40, 36, 'right', { from: w2 / 2 - 1.1 }); // pulls out from the kerb
    along('bus', S(2) + 125, S(2) + 25, 30, 'right', { from: w2 / 2 - 1.3 }); // from its stop
    along('sledge', S(2) + 195, S(2) + 30, 8, 'right'); // a horse and sledge in the lane
    along('saloon', S(2) + 220, S(2) + 10, -36, 'left');
    along('lorry', S(2) + 220, S(2) + 95, -26, 'left'); // crates on the back
    items.push({ id: id++, kind: 'van', mode: 'still', s: S(3) + 95, d: wAt(S(3) + 95) / 2 - 1.0, len: 4.6, wid: 1.85, m: 2200, trig: -1e9, delay: 0, state: 'go', v: 0, vd: 0, doors: true, paint: '#4a3a2a' }); // double-parked
    along('saloon', S(3) + 260, S(3) + 70, -30, 'left');
    across('tram', X1, 45, -45, X1 - 165, 25, { tramDir: -1, model: 'new', len: 15.4, path: crossWay(1, 1, -1, 1) }); // crossing 1: a tram is due (the new kind)
    along('small', S(4) + 20, S(4) - 90, 20, 2.2, { end: S(4) + 11 + 50 }); // round the ring ahead, slowly, and off by another street
    along('tram', S(6) - 11, S(5) - 25, -25, -1.6, { rails: true, trailer: true, len: 19.2 }); // the lower Pilestredet, coming, with its trailer
    // crossing 2, Holbergs plass: the constable stops these if the horn sounds 60 to 25 m before
    across('van', X2, -32, 32, X2 - 80, 25, { constable: true, path: crossWay(2, -1, 1, -1) });
    across('tram', X2, 46, -46, X2 - 74, 24, { constable: true, tramDir: -1, path: crossWay(2, 1, -1, 1) });
    along('tram', S(7) + 55, S(7) - 60, 25, 1.6, { rails: true, model: 'new', len: 15.4 }); // Welhavens gate: one to pass
    along('tram', S(8) - 14, S(6) - 90, -25, -1.6, { rails: true, trailer: true, len: 19.2 }); // and one coming, with its trailer
    along('sledge', S(7) + 150, S(7) + 35, 8, 'right');
    along('kicksled', S(8) + 60, S(8) - 40, 12, wAt(S(8) + 60) / 2 - 0.9);
    // the brewery's lorry backs out of its gate as the car comes; it stops if the horn sounds in time
    across('lorry', S(9) + 110, wAt(S(9) + 110) / 2 + 6, 0.2, S(9) + 25, 5, { backing: true, stopAt: wAt(S(9) + 110) / 2 + 3.4 - 0.8 }); // its tail 0.8 m in
    // a tram standing at its stop where people step down, on the right track
    items.push({ id: id++, kind: 'tram', mode: 'still', s: S(9) + 152, d: 1.6, len: 11.5, wid: 2.3, m: Infinity, trig: -1e9, delay: 0, state: 'go', v: 0, vd: 0, rails: true, paint: '#2f4f8a' });
    along('saloon', T.finish - 5, S(9) + 166, -30, 'left'); // set off when the car is past the tram: back to the right, quickly
    items.push({ id: id++, kind: 'taxi', mode: 'still', s: T.finish + 24, d: -(wAt(T.finish + 20) / 2 - 1.1), len: 4.7, wid: 1.75, m: 1400, trig: -1e9, delay: 0, state: 'go', v: 0, vd: 0, paint: '#1d1d1d' }); // waits at Bislett
    if (diff === 'hard') {
      along('saloon', S(2) + 225, S(2) + 70, -38, 'left');
      along('saloon', S(8) + 105, S(8) - 15, -32, 'left'); // Parkveien
    }
    // parked under snow at the kerbs: scenery that is hard if the car goes into the bank
    for (const [s, side] of [[S(3) + 178, -1], [S(3) + 186, -1], [S(3) + 196, -1], [S(5) + 40, -1], [S(7) + 30, -1], [S(7) + 100, 1], [S(8) + 30, 1], [S(8) + 48, -1], [S(8) + 85, 1], [S(9) + 70, -1], [S(9) + 190, -1]]) parked(s, side);

    // ---------- people in the street (6.3) ----------
    const P0 = T.porch || 0; // the porch's metres before the square
    across('person', P0 + 30, -15, 15, -1e9, 3.6, { guard: true }); // two guardsmen crossing Slottsplassen
    across('person', P0 + 32, -16.2, 13.8, -1e9, 3.6, { guard: true });
    for (const s of [S(2) + 40, S(2) + 105, S(2) + 205]) walker(s);
    walker(S(2) + 150, 55, { boy: true }); // a boy chasing his cap
    for (const s of [S(3) + 60, S(3) + 150, S(3) + 250]) walker(s);
    walker(S(4) + 120, 50); // past the ring: on it the crescent stands at the kerb
    walker(S(5) + 60);
    walker(X2 + 14, 55);
    walker(X2 + 18, 58);
    for (const s of [S(7) + 40, S(7) + 115, S(7) + 175]) walker(s);
    walker(S(8) + 40, 50, { sled: true });
    walker(S(8) + 78, 50, { sled: true });
    walker(S(8) + 82, 52, { sled: true });
    // skiers on their way to Bislett, along the edge
    for (const s of [S(9) + 60, S(9) + 100, S(9) + 185]) along('person', s, S(9) - 40, 5, wAt(s) / 2 - 0.7, { skis: true, paint: COATS[Math.floor(r() * 8)] });
    // stepping down from the tram at its stop
    across('person', S(9) + 152, 2.9, wAt(S(9) + 152) / 2 + 0.6, S(9) + 75, 4.5, { fromTram: true });
    across('person', S(9) + 155, 2.9, wAt(S(9) + 155) / 2 + 0.6, S(9) + 78, 4.5, { fromTram: true });
    walker(S(9) + 205, 60);
    walker(T.finish - 18, 55);

    // the second traffic kit (DRIVE.md 10.7, ?vehicles=new): the saloons, small cars, parked cars, the bus and the trams
    // are its vehicles, each with its own box; the rest keeps the first kit's
    if (o.vehicles === 'new') kitB(items, wAt);

    // a tram runs on its rails to their end and stands there, its whole length on them, as at the end of its line
    for (const it of items) {
      if (it.kind !== 'tram' || it.mode !== 'along') continue;
      const rl = T.rails.along.find((q) => it.s >= q.s0 && it.s <= q.s1);
      if (!rl) continue;
      it.end = it.v0 > 0 ? rl.s1 - it.len / 2 - 0.5 : rl.s0 + it.len / 2 + 0.5;
      it.terminus = true;
    }
    // easy: two thirds of the moving vehicles (3.5)
    if (diff === 'easy') {
      let k = 0;
      for (const it of items) if (!it.person && it.mode !== 'still' && it.kind !== 'tram' && k++ % 3 === 2) it.state = 'gone';
    }
    for (const it of items) {
      // how long a person takes to see the car when nobody sounds the horn: most are quick, some are not (6.3)
      if (it.person) it.react = 0.3 + r() * r() * 1.0;
      place(it);
    }

    const tr = { items, seed, vehicles: o.vehicles === 'new' ? 'new' : 'old', hornT: -9, hornOn: false, constableStop: false, lorryStop: false, people: 0, near: 0, t: 0 };

    // ---------- where a thing is ----------
    function place(it) {
      if (it.path) {
        const q = T.pathAt(it.path, it.u);
        it.x = q.x;
        it.z = q.z;
        it.h = T.pointAt(it.s).h;
        it.psi = q.head;
        return;
      }
      const s = it.mode === 'across' ? it.s : it.s;
      const p = T.pointAt(s, it.d);
      it.x = p.x;
      it.z = p.z;
      it.h = p.h;
      if (it.mode === 'across') {
        // facing across the street, the way it goes
        const dir = Math.sign(it.d1 - it.d0) || 1;
        it.psi = p.psi + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      } else it.psi = p.psi + (it.v0 < 0 ? Math.PI : 0) + Math.atan2(it.vd || 0, Math.max(1, Math.abs(it.v)));
      if (it.state === 'down' || it.state === 'leap') it.psi += it.spin || 0;
    }

    // ---------- oriented boxes ----------
    const carBox = { x: 0, z: 0, psi: 0, hl: CAR.len / 2, hw: CAR.wid / 2 };
    function setCarBox(c) {
      const off = -0.35; // the outline's middle, behind the centre of mass (drive-physics.js OUTLINE)
      carBox.x = c.x + Math.cos(c.psi) * off;
      carBox.z = c.z + Math.sin(c.psi) * off;
      carBox.psi = c.psi;
    }
    const sep = { gap: 0, nx: 0, nz: 0 };
    /** the largest separation over the four axes (< 0: overlapping by that much), and its normal from b to a */
    function separation(a, b, grow = 0) {
      const dx = a.x - b.x, dz = a.z - b.z;
      let best = -1e9;
      for (const q of [a, b]) {
        for (const ax of [0, 1]) {
          const ang = q.psi + ax * Math.PI / 2;
          const ux = Math.cos(ang), uz = Math.sin(ang);
          const ra = proj(a, ux, uz) + grow, rb = proj(b, ux, uz);
          const dist = dx * ux + dz * uz;
          const g = Math.abs(dist) - ra - rb;
          if (g > best) {
            best = g;
            const sg = dist >= 0 ? 1 : -1;
            sep.nx = ux * sg;
            sep.nz = uz * sg;
          }
        }
      }
      sep.gap = best;
      return sep;
    }
    function proj(q, ux, uz) {
      const c = Math.cos(q.psi), s = Math.sin(q.psi);
      return Math.abs(c * ux + s * uz) * q.hl + Math.abs(-s * ux + c * uz) * q.hw;
    }
    const box = (it) => ({ x: it.x, z: it.z, psi: it.psi, hl: it.len / 2, hw: it.wid / 2 });

    // ---------- every step ----------
    tr.step = (dt, run, horn) => {
      tr.t += dt;
      const c = run.car;
      const sCar = run.best;
      if (horn && !tr.hornOn) {
        tr.hornT = tr.t;
        run.events.push({ type: 'horn' });
      }
      if (horn) {
        // the constable at Holbergs plass (6.1), the brewery's lorry
        if (sCar > X2 - 62 && sCar < X2 - 23 && !tr.constableStop) {
          tr.constableStop = true;
          run.events.push({ type: 'constable' });
        }
        if (sCar > S(9) + 110 - 72 && sCar < S(9) + 110 - 28) tr.lorryStop = true;
      }
      if (horn) tr.hornT = Math.max(tr.hornT, tr.t - 0.01);
      tr.hornOn = horn;
      const hornFresh = tr.t - tr.hornT < 3;
      setCarBox(c);
      const cv = { x: Math.cos(c.psi) * c.u - Math.sin(c.psi) * c.v, z: Math.sin(c.psi) * c.u + Math.cos(c.psi) * c.v };

      for (const it of items) {
        if (it.state === 'gone') continue;
        if (it.state === 'wait') {
          if (sCar >= it.trig) {
            it.delay -= dt;
            if (it.delay <= 0) {
              it.state = 'go';
              it.v = it.mode === 'along' && it.from == null ? it.v0 : 0;
            }
          }
          if (it.state === 'wait') continue;
        }
        if (it.mode === 'still') {
          place(it);
          continue;
        }
        // out of sight: in the haze (a tram at the end of its line, a vehicle that has driven on along its street)
        if (it.mode !== 'still' && !it.person && Math.hypot(it.x - c.x, it.z - c.z) > GONE && (it.passed || it.terminus === 'stood')) {
          it.state = 'gone';
          continue;
        }
        // ----- people -----
        if (it.person) {
          stepPerson(it, dt, c, cv, hornFresh, run);
          continue;
        }
        // ----- vehicles -----
        if (it.state === 'shoved') {
          it.v *= Math.exp(-dt * 1.5);
          it.vd *= Math.exp(-dt * 2.5);
          it.s += it.v * dt;
          it.d += it.vd * dt;
          it.shoveT -= dt;
          if (it.shoveT <= 0) {
            it.state = 'stopped';
            it.vd = 0;
            run.events.push({ type: 'honk', id: it.id });
          }
          place(it);
          continue;
        }
        if (it.state === 'stopped') {
          it.v = 0;
          place(it);
          continue;
        }
        if (it.mode === 'across') {
          // the constable holds the cross traffic short of the street till the car is through; the lorry stops at the edge
          const w = wAt(it.s);
          let want = it.v0;
          const dir = Math.sign(it.d1 - it.d0);
          it.held = false;
          if (it.constable && tr.constableStop && sCar < X2 + 15 && Math.abs(it.d) > w / 2 + it.len / 2 + 0.5 && Math.sign(it.d) === -dir) {
            want = 0;
            it.held = true;
          }
          if (it.backing) {
            want = tr.lorryStop && it.d <= it.stopAt + 0.05 ? 0 : it.v0;
            if (tr.lorryStop && it.d - it.stopAt < 0.05) {
              it.d = Math.max(it.d, it.stopAt);
              want = 0;
              it.held = true;
            }
          }
          it.v += clamp(want - it.v, -4 * dt, 1.5 * dt);
          if (it.path) {
            it.u += it.v * dt;
            it.d = T.pathAt(it.path, it.u).b;
            if (it.u >= it.path.len) it.state = 'gone';
          } else {
            it.d += dir * it.v * dt;
            if ((dir > 0 && it.d > it.d1) || (dir < 0 && it.d < it.d1)) {
              if (it.backing) {
                // out in the street: it drives off down it, away from Bislett, in the far lane, until the haze has it
                Object.assign(it, { mode: 'along', backing: false, v0: -22 * KMH * PACE, v: 0, lane: -wAt(it.s) / 4, laneF: -0.25, end: -1e9, passed: true });
              } else it.state = 'gone';
            }
          }
          place(it);
          if (it.backing) it.psi += Math.PI; // backing out: its tail first
          continue;
        }
        // along: keep to the lane (pulling out from the kerb), follow what is ahead in it, stop at a tram stop
        let want = it.v0;
        const dirS = Math.sign(it.v0) || 1;
        // what is ahead in the same lane (the limousine too)
        let gapAhead = 1e9, vAhead = 0;
        for (const q of items) {
          if (q === it || q.state === 'wait' || q.state === 'gone' || q.mode === 'still' || q.person) continue;
          if (q.mode === 'across' && Math.abs(q.d - it.d) > (q.len + it.wid) / 2 + 1) continue;
          if (q.mode === 'along' && Math.abs(q.d - it.d) > (q.wid + it.wid) / 2 + 0.3) continue;
          const ds = (q.s - it.s) * dirS - (q.len + it.len) / 2;
          if (ds > -1 && ds < gapAhead) {
            gapAhead = ds;
            vAhead = q.mode === 'along' ? q.v * dirS : 0;
          }
        }
        const lc = T.locate(c.x, c.z);
        if (lc && Math.abs(lc.d - it.d) < (CAR.wid + it.wid) / 2 + 0.4) {
          const ds = (lc.s - it.s) * dirS - (CAR.len + it.len) / 2;
          if (ds > -1 && ds < gapAhead) {
            gapAhead = ds;
            vAhead = (c.u * Math.cos(c.psi - (lc.psi + (dirS < 0 ? Math.PI : 0)))) || 0;
          }
        }
        // people in its way: it brakes for them too (not a tram)
        if (it.kind !== 'tram') {
          for (const q of items) {
            if (!q.person || q.state === 'wait' || q.state === 'gone' || q.state === 'safe') continue;
            if (Math.abs(q.d - it.d) > it.wid / 2 + 0.8) continue;
            const ds = (q.s - it.s) * dirS - it.len / 2 - 1;
            if (ds > -0.5 && ds < gapAhead) {
              gapAhead = ds;
              vAhead = 0;
            }
          }
        }
        if (it.kind !== 'tram' || true) {
          const safe = Math.max(0, gapAhead - 4);
          want = Math.min(Math.abs(want), Math.max(0, vAhead) + Math.sqrt(2 * 3.5 * safe)) * Math.sign(want || 1);
        }
        // the horn: vehicles ahead of the car in its lane move over a metre and slow; a horse shies
        if (hornFresh && it.kind !== 'tram' && dirS > 0 && it.s > sCar && it.s - sCar < 45 && !it.shied) {
          it.shied = true;
          it.lane = Math.min(it.lane + 1, wAt(it.s) / 2 - it.wid / 2 - 0.2);
          if (it.kind === 'sledge') {
            it.v = 0;
            it.shyT = 1.2;
            it.d += 0.5;
          } else it.v *= 0.7;
        }
        if (it.shyT > 0) {
          it.shyT -= dt;
          want = 0;
        }
        // a tram slows for the end of its line
        if (it.terminus === true) want = Math.sign(want) * Math.min(Math.abs(want), Math.sqrt(2 * 1.2 * Math.max(0, (it.end - it.s) * dirS)) + 0.2);
        // a tram stops at its stop
        if (it.stop && it.stopLeft == null && Math.abs(it.s - it.stop[0]) < 1) it.stopLeft = it.stop[1];
        if (it.stopLeft > 0) {
          it.stopLeft -= dt;
          want = 0;
        }
        if (it.stop && it.stopLeft == null && (it.stop[0] - it.s) * dirS < 25 && (it.stop[0] - it.s) * dirS > 0) want = Math.sign(want) * Math.min(Math.abs(want), Math.sqrt(2 * 1.2 * Math.max(0, (it.stop[0] - it.s) * dirS)) + 0.3);
        it.v += clamp(want - it.v, -5 * dt, 1.4 * dt);
        // a lane by name keeps its share of the street as the street narrows or widens
        if (it.laneF != null) it.lane = it.laneF * wAt(it.s);
        if (it.from != null && it.state === 'go') it.d += clamp(it.lane - it.d, -0.9 * dt, 0.9 * dt) * (Math.abs(it.v) > 1 ? 1 : 0);
        else it.d += clamp(it.lane - it.d, -0.8 * dt, 0.8 * dt);
        it.s += it.v * dt;
        // a tram at the end of its rails stands there; any other vehicle drives on along the street, and at either end
        // of the route waits there (it would turn out of it), till the haze has it
        if (it.terminus && (it.s - it.end) * dirS >= 0) {
          it.s = it.end;
          it.v = 0;
          it.terminus = 'stood';
        }
        if (it.s < 4 || it.s > T.length - 4) {
          it.s = clamp(it.s, 4, T.length - 4);
          it.v = 0;
        }
        if ((it.s - sCar) * dirS < -20 || (it.s - it.end) * dirS > 0) it.passed = true;
        place(it);
      }

      // ----- the car against the vehicles (3.3: shoved, or hard) -----
      for (const it of items) {
        if (it.state === 'wait' || it.state === 'gone' || it.person) continue;
        if (Math.abs(it.x - c.x) > 16 || Math.abs(it.z - c.z) > 16) continue;
        const b = box(it);
        const g = separation(carBox, b);
        if (g.gap < 0) contact(run, it, g);
        else nearMiss(run, it, g.gap, cv);
      }
    };

    function contact(run, it, g) {
      const c = run.car;
      const nx = g.nx, nz = g.nz; // from the thing to the car
      const depth = -g.gap;
      // the contact point: the car's corner deepest in, roughly; the middle of the car's side towards it is enough
      const cps = Math.cos(c.psi), sps = Math.sin(c.psi);
      const nbx = -(nx * cps + nz * sps), nbz = -(-nx * sps + nz * cps); // towards the thing, in the body's frame
      const px = clamp(nbx * 3, -CAR.len / 2, CAR.len / 2) - 0.35, pz = clamp(nbz * 3, -CAR.wid / 2, CAR.wid / 2);
      const vbx = c.u - c.r * pz, vbz = c.v + c.r * px;
      const vcx = vbx * cps - vbz * sps, vcz = vbx * sps + vbz * cps;
      const p = T.pointAt(it.s);
      const ivx = it.path ? Math.cos(it.psi) * it.v : it.mode === 'across' ? -Math.sin(p.psi) * it.v * Math.sign(it.d1 - it.d0) : Math.cos(p.psi) * it.v - Math.sin(p.psi) * it.vd;
      const ivz = it.path ? Math.sin(it.psi) * it.v : it.mode === 'across' ? Math.cos(p.psi) * it.v * Math.sign(it.d1 - it.d0) : Math.sin(p.psi) * it.v + Math.cos(p.psi) * it.vd;
      const vn = (vcx - ivx) * nx + (vcz - ivz) * nz; // < 0: closing
      const mi = it.m;
      const share = isFinite(mi) ? mi / (mi + CAR.m) : 1; // how much of the push-out is the car's
      c.x += nx * depth * share;
      c.z += nz * depth * share;
      if (isFinite(mi)) {
        it.s += 0;
        const ux = Math.cos(p.psi), uz = Math.sin(p.psi);
        const push = depth * (1 - share);
        it.s += (-nx * ux - nz * uz) * push;
        it.d += (-nx * -uz - nz * ux) * push;
      }
      if (vn >= 0) return;
      const nbx2 = nx * cps + nz * sps, nbz2 = -nx * sps + nz * cps;
      const rxn = px * nbz2 - pz * nbx2;
      const inv = 1 / CAR.m + (rxn * rxn) / CAR.Iz + (isFinite(mi) ? 1 / mi : 0);
      const e = isFinite(mi) ? 0.1 : 0.15;
      const j = (-(1 + e) * vn) / inv;
      c.u += (j * nbx2) / CAR.m;
      c.v += (j * nbz2) / CAR.m;
      c.r += (j * rxn) / CAR.Iz;
      if (isFinite(mi)) {
        // the thing: shoved along the normal, then it slides to a stop and its driver sounds his horn
        const dvx = (-j * nx) / mi, dvz = (-j * nz) / mi;
        const ux = Math.cos(p.psi), uz = Math.sin(p.psi);
        if (it.mode === 'along') {
          it.v += dvx * ux + dvz * uz;
          it.vd += dvx * -uz + dvz * ux;
        } else {
          it.mode = 'along';
          it.v0 = 0;
          it.v = dvx * ux + dvz * uz;
          it.vd = dvx * -uz + dvz * ux;
        }
        if (it.path) {
          // off its way: on in the route's own frame from where it is
          const q = T.pathAt(it.path, it.u);
          it.s += q.a;
          it.d = q.b;
          it.path = null;
        }
        it.state = 'shoved';
        it.shoveT = 1.2;
        it.lane = it.d;
        it.laneF = null;
      }
      if (-vn > 0.5) {
        c.hits++;
        c.lastHit = { speed: -vn, hard: !isFinite(mi), kind: it.kind, t: c.t };
        run.hits++;
        run.touched = true;
        run.events.push({ type: 'bank', speed: -vn, hard: true, kind: it.kind, id: it.id });
      }
    }

    function nearMiss(run, it, gap, cv) {
      if (it.nearDone || gap > 0.6 || run.car.speed < 50 * KMH) return;
      it.nearDone = true;
      tr.near++;
      run.events.push({ type: 'near', id: it.id });
    }

    function stepPerson(it, dt, c, cv, hornFresh, run) {
      const w = wAt(it.s);
      if (it.state === 'go') {
        // walking: across, or along the edge
        if (it.mode === 'across') {
          const dir = Math.sign(it.d1 - it.d0);
          it.v = it.v0 * 0.3; // 4.6 to 6 km/h
          it.d += dir * it.v * dt;
          if ((dir > 0 && it.d > it.d1) || (dir < 0 && it.d < it.d1)) it.state = 'safe';
        } else {
          // along the edge, to the end of their walk (the skiers: Bislett's forecourt, where they stand with the crowd)
          it.v = it.v0;
          it.s += it.v * dt;
          const stop = Math.min(it.end, T.finish + 18);
          if ((it.s - stop) * Math.sign(it.v0 || 1) > 0) {
            it.s = stop;
            it.v = 0;
          }
        }
        // in the street and the car coming: jump for the nearest bank (6.3)
        if (Math.abs(it.d) < w / 2 + 0.2) {
          const rx = it.x - c.x, rz = it.z - c.z;
          // the car's velocity relative to his own walk: where they would meet
          const p = T.pointAt(it.s);
          const dir = it.mode === 'across' ? Math.sign(it.d1 - it.d0) : 0;
          const wx = it.mode === 'across' ? -Math.sin(p.psi) * dir * it.v : Math.cos(p.psi) * it.v;
          const wz = it.mode === 'across' ? Math.cos(p.psi) * dir * it.v : Math.sin(p.psi) * it.v;
          const ux = cv.x - wx, uz = cv.z - wz;
          const v2 = ux * ux + uz * uz;
          if (v2 > 4) {
            const tca = (rx * ux + rz * uz) / v2;
            const mx = rx - ux * tca, mz = rz - uz * tca;
            const miss = Math.hypot(mx, mz);
            const see = hornFresh ? 2.2 : 1.2;
            if (tca > 0 && tca < see && miss < 2.4) {
              it.state = 'leap';
              // to the nearer bank, but not across the car's path
              const lc = T.locate(c.x, c.z);
              let side = Math.sign(it.d) || 1;
              if (lc && Math.abs(it.d) < 1.5) side = it.d > lc.d ? 1 : -1;
              it.leapTo = side * (w / 2 + 0.7);
              // a moment to see it (less after the horn): a car that comes fast and straight can still catch him
              it.leapT = hornFresh ? -0.1 : -it.react;
            }
          }
        }
      } else if (it.state === 'leap') {
        it.leapT += dt;
        if (it.leapT > 0) it.d += clamp(it.leapTo - it.d, -5.2 * dt, 5.2 * dt);
        if (Math.abs(it.d - it.leapTo) < 0.05) it.state = 'safe';
      } else if (it.state === 'down') {
        it.downT += dt;
        if (it.downT < 0.5) it.d += clamp(it.flyTo - it.d, -7 * dt, 7 * dt);
        if (it.downT > 2.5) it.state = 'up';
      } else if (it.state === 'aside') {
        it.d += clamp(it.flyTo - it.d, -1.5 * dt, 1.5 * dt);
        if (Math.abs(it.flyTo - it.d) < 0.05) it.state = 'safe';
      }
      place(it);
      // hit: the car's body reaches him (6.3)
      if (it.state === 'go' || it.state === 'leap') {
        const g = separation(carBox, { x: it.x, z: it.z, psi: 0, hl: 0.22, hw: 0.22 });
        if (g.gap < 0) {
          const side = Math.sign(it.d - (T.locate(c.x, c.z)?.d ?? 0)) || 1;
          if (c.speed > 8 * KMH) {
            it.state = 'down';
            it.downT = 0;
            it.flyTo = side * (w / 2 + 1.2);
            it.spin = (side > 0 ? 1 : -1) * 0.6;
            tr.people++;
            const p = run.diff.penalty;
            run.penalty += p;
            run.hits++;
            run.events.push({ type: 'penalty', s: p, person: true, id: it.id });
          } else {
            it.state = 'aside';
            it.flyTo = it.d + side * 1.2;
          }
        } else if (g.gap < 0.6) nearMiss(run, it, g.gap, cv);
      }
    }

    // ---------- the scripted driver's eyes (4.3): pass in the lane, follow, sound the horn ----------
    tr.advise = (c, run, drv) => {
      const sCar = run.best;
      const v = Math.max(c.speed, 3);
      const out = tr.advice || (tr.advice = { shift: 0, cap: 1e9, horn: false });
      out.cap = 1e9;
      out.horn = false;
      const lineD = drv.lineD, lineS = drv.lineS;
      const dAt = (s) => {
        let j = drv.i;
        while (j < lineS.length - 1 && lineS[j] < s) j++;
        return lineD[j];
      };
      const half = CAR.wid / 2 + 0.5;
      const reach = Math.max(85, v * 3.2, (v * v) / (2 * BRAKE) + 25);
      // what is in the street ahead, where it will be when the car gets there
      const blocks = [];
      const oncoming = [];
      for (const it of items) {
        if (it.state === 'gone' || it.state === 'safe' || it.state === 'up' || it.kind === 'parked') continue;
        if (it.state === 'wait' && it.trig - sCar > 25) continue;
        const ahead = it.s - sCar;
        // as far ahead as the car needs to stop, and further for what comes to meet it
        if (ahead < -14 || ahead > reach + (it.mode === 'along' && it.v < 0 ? -it.v * 3 : 0)) continue;
        if (it.mode === 'along' && it.v0 < 0 && it.state !== 'wait') oncoming.push(it);
        const vRel = it.mode === 'along' ? Math.max(2, v - it.v) : v;
        const tArr = clamp(Math.max(0, ahead - 3) / vRel, 0, 6);
        const d = it.state === 'wait' && it.mode === 'across' ? it.d0 : it.d;
        // something crossing: everywhere it will be while the car is passing its line (from a little before the car
        // gets there to well after), so the car never meets it on the way over
        let dA = d, dB = d;
        if (it.mode === 'across') {
          const sp = it.held ? 0 : it.state === 'go' ? (it.person ? it.v0 * 0.3 : Math.max(it.v, 0.5 * it.v0)) : it.person ? it.v0 * 0.3 : it.v0 * 0.7;
          const dir = Math.sign(it.d1 - it.d0);
          dA = d + dir * sp * Math.max(0, tArr - 0.6);
          dB = d + dir * sp * (tArr + 1.8);
        }
        const sAt = it.mode === 'along' ? it.s + it.v * tArr : it.s;
        const ext = it.mode === 'across' ? it.len / 2 : it.wid / 2;
        // (a person gets a wide berth, and so does a tram: it is long, and it gives nothing)
        const berth = it.person ? 0.6 : it.kind === 'tram' ? 0.4 : 0;
        const lo = Math.min(dA, dB) - ext - berth, hi = Math.max(dA, dB) + ext + berth;
        const w = wAt(sAt);
        if (it.person && ahead > 0 && ahead < 60 && (it.state === 'go' || it.state === 'wait') && Math.abs(it.d) < wAt(it.s) / 2 + 1.5) out.horn = true;
        // a person in the street who has heard the horn jumps for the bank when the car comes (6.3): the driver
        // slows to a pace he can see it from, and does not stop for him
        if (it.person && (it.state === 'leap' || (it.state === 'go' && tr.t - tr.hornT < 3 && ahead > 6))) {
          if (Math.abs(it.d) < wAt(it.s) / 2 + 0.5 && Math.abs(it.d - dAt(it.s) - out.shift) < 3.5 && ahead > 0 && ahead < 40) out.cap = Math.min(out.cap, 12 + ahead * 0.35);
          continue;
        }
        if (it.mode === 'across' && !it.person && ahead > 0 && ahead < 75) out.horn = true;
        if (hi < -w / 2 - 0.3 || lo > w / 2 + 0.3) continue;
        // behind the car's nose already: only what is beside it matters, and that is the physics' business
        if (sAt - sCar < -2) continue;
        // past the finish (the taxi waiting at Bislett): the run is over before it matters, and its place there must
        // not rule out a line across the street here
        if (sAt > T.finish + 12) continue;
        blocks.push({ it, sAt, ahead: sAt - sCar, lo: lo - half, hi: hi + half, w, along: it.mode === 'along' ? it.v : 0 });
      }
      if (sCar > X2 - 62 && sCar < X2 - 30) out.horn = true; // the constable
      if (sCar > S(9) + 40 && sCar < S(9) + 82) out.horn = true; // the brewery's lorry
      blocks.sort((a, b) => a.ahead - b.ahead);
      // the blocks that matter now: near enough that the line must answer them
      const horizon = Math.max(28, v * 2.6, (v * v) / (2 * BRAKE) + 15); // and far enough to stop from this speed
      const near = blocks.filter((b) => b.ahead < horizon);
      const wHere = wAt(sCar);
      const inStreet = (dd, w) => dd > -w / 2 + CAR.wid / 2 + 0.4 && dd < w / 2 - CAR.wid / 2 - 0.4;
      const passTime = (b) => (b.ahead + (b.it.len || 4) + 10) / Math.max(2, Math.max(v, b.along + 5) - b.along);
      /** a shift of the line that is clear of everything near, and of what comes the other way while passing */
      const clear = (sh, sure) => {
        if (!inStreet(dAt(sCar + 2) + sh, wHere)) return false;
        for (const b of near) {
          // `sure`: only what is in the street already, not the people who may yet step out
          if (sure && b.it.person && b.it.state === 'wait') continue;
          const dd = dAt(b.sAt) + sh;
          if (!inStreet(dd, b.w)) return false;
          if (dd > b.lo && dd < b.hi) return false;
          // passing something going our way: nothing may come the other way in this lane before the pass is done
          if (b.along > 0.5) {
            const tp = passTime(b);
            for (const q of oncoming) {
              const tm = (q.s - sCar) / (Math.max(v, b.along + 5) + Math.abs(q.v));
              if (tm < -1 || tm > tp + 1.5) continue;
              const sm = sCar + Math.max(v, b.along + 5) * Math.max(0, tm);
              const dq = dAt(sm) + sh;
              if (dq > q.d - q.wid / 2 - half && dq < q.d + q.wid / 2 + half) return false;
            }
          }
        }
        return true;
      };
      let target = null;
      if (clear(out.shift) && Math.abs(out.shift) < 0.05) target = 0;
      else {
        let best = null, bestCost = 1e9;
        for (let sh = -6; sh <= 6.001; sh += 0.25) {
          if (!clear(sh)) continue;
          const cost = Math.abs(sh) + Math.abs(sh - out.shift) * 0.6;
          if (cost < bestCost) {
            bestCost = cost;
            best = sh;
          }
        }
        target = best;
      }
      if (target == null) {
        // no way past: line up behind the nearest thing going our way (or keep the line), and follow it or stop short
        const b = near[0];
        target = out.shift;
        // but never stay in the way of what is coming: the line that is clear of everything already in the street,
        // slowing for the people who may step into it (below)
        {
          let best = null, bestCost = 1e9;
          for (let sh = -6; sh <= 6.001; sh += 0.25) {
            if (!clear(sh, true)) continue;
            const cost = Math.abs(sh) + Math.abs(sh - out.shift) * 0.6;
            if (cost < bestCost) {
              bestCost = cost;
              best = sh;
            }
          }
          if (best != null) target = best;
        }
        // beside it still: drop back behind it first
        const beside = b && b.along > 0.5 && b.it.s - sCar < CAR.len / 2 + (b.it.len || 4) / 2 + 1.5;
        if (beside) {
          out.cap = Math.min(out.cap, Math.max(0, b.along - 3));
          out.by = b.it.id;
        }
        if (b && b.along > 0.5 && !beside) {
          const sh = b.it.d - dAt(b.sAt);
          let ok = inStreet(dAt(sCar + 2) + sh, wHere);
          for (const q of oncoming) {
            const tm = (q.s - sCar) / (v + Math.abs(q.v));
            if (tm < -1 || tm > 6) continue;
            const dq = dAt(sCar + v * Math.max(0, tm)) + sh;
            if (dq > q.d - q.wid / 2 - half && dq < q.d + q.wid / 2 + half) ok = false;
          }
          if (ok) target = sh;
        }
        for (const q of near) {
          const dd = dAt(q.sAt) + target;
          if (dd <= q.lo || dd >= q.hi) continue;
          // the gap as it is now (not where it will be), and the speed that closes it with a steady brake
          const gap = q.it.s - sCar - CAR.len / 2 - (q.it.mode === 'across' ? q.it.wid / 2 : (q.it.len || 1) / 2) - 3;
          const vq = Math.max(0, q.along);
          const vf = Math.sqrt(vq * vq + 2 * BRAKE * Math.max(0, gap));
          if (vf < out.cap) out.by = q.it.id;
          out.cap = Math.min(out.cap, vf);
        }
      } else {
        // swinging out round something close: not faster than it while the car is still in line with it
        const dNow = (T.locate(c.x, c.z) || { d: 0 }).d;
        for (const q of near) {
          const now = q.it.s - sCar - CAR.len / 2 - (q.it.mode === 'across' ? q.it.wid / 2 : (q.it.len || 1) / 2);
          if (now > Math.max(25, (v * v) / (2 * BRAKE) + 5) || now < -2) continue;
          const lo = q.it.d - (q.it.mode === 'across' ? q.it.len / 2 : q.it.wid / 2) - CAR.wid / 2 - 0.2;
          const hi = q.it.d + (q.it.mode === 'across' ? q.it.len / 2 : q.it.wid / 2) + CAR.wid / 2 + 0.2;
          if (dNow <= lo || dNow >= hi) continue;
          const vq = Math.max(0, q.along);
          const vf = Math.sqrt(vq * vq + 2 * BRAKE * Math.max(0, now - 2.5));
          if (vf < out.cap) out.by = q.it.id;
          out.cap = Math.min(out.cap, vf);
        }
      }
      // the horn in toots, not held
      out.horn = out.horn && tr.t % 1.4 < 0.5;
      out.shift += clamp(target - out.shift, -SIDE * DT, SIDE * DT);
      return out;
    };

    return tr;
  }

  const api = { create, KINDS, KIT_B };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof window !== 'undefined' ? window : globalThis).DriveTraffic = api;
})();
