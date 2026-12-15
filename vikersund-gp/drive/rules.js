// The town's rules (vikersund-gp/DRIVE.md, 7.3), checked in the page on the street the drive built: check.mjs runs
// this in a headless Edge or Chrome (and stills.mjs's pictures show the same things). The body of an async function:
// it reads window.__vgp.drive.current and returns what breaks each rule.
const R = window.__vgp.drive.current;
const T = R.town, plan = R.street.plan, Town = window.DriveTown;
const LM = R.street.landmarks;
const out = { paths: [], stills: [], ground: { overlaps: [], groundUp: [] }, views: { open: [], points: 0 }, sides: { exposed: [], fronts: 0 } };

// ---------- shapes ----------
const inPoly = (x, z, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
const box = (x, z, psi, hl, hw) => {
  const c = Math.cos(psi), s = Math.sin(psi);
  return [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]);
};
// convex outlines overlapping (separating axes)
const overlaps = (A, B) => {
  for (const P of [A, B])
    for (let i = 0; i < P.length; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length];
      const nx = z1 - z0, nz = x0 - x1;
      let amin = 1e18, amax = -1e18, bmin = 1e18, bmax = -1e18;
      for (const [x, z] of A) {
        const v = x * nx + z * nz;
        amin = Math.min(amin, v);
        amax = Math.max(amax, v);
      }
      for (const [x, z] of B) {
        const v = x * nx + z * nz;
        bmin = Math.min(bmin, v);
        bmax = Math.max(bmax, v);
      }
      if (amax <= bmin || bmax <= amin) return false;
    }
  return true;
};
// any outlines touching, convex or not: a corner of one inside the other, or two sides crossing
const cross = (a, b, c, d) => {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
const touches = (A, B) => {
  if (A.some(([x, z]) => inPoly(x, z, B)) || B.some(([x, z]) => inPoly(x, z, A))) return true;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (cross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  return false;
};
const shrink = (P, by) => {
  const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
  return P.map(([x, z]) => {
    const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1;
    const k = Math.max(0, l - by) / l;
    return [cx + dx * k, cz + dz * k];
  });
};
const sOf = (x, z) => Math.round(T.locate(x, z)?.s ?? -1);

// ---------- what stands ----------
// the buildings: the fronts' and corner blocks' feet, the landmarks' outlines, the stadium's and the villas' boxes
const buildings = [];
for (const h of plan.halls) buildings.push({ P: h.q, W: h.wall, what: h.name }); // W: its walls alone, without its steps and awnings (the second town)
for (const p of LM?.list || []) if (p.poly) buildings.push({ P: p.poly, what: p.part });
for (const it of plan.items) if (it.tag === 'stadium' || /^villa/.test(it.name)) buildings.push({ P: it.poly, what: it.name });
// the street's furniture and its walls: what a vehicle must not go through
const FURN = /^(kiosk|phoneBox|postBox|sandBox|tramStop|trestle|ropePost|yardWoodpile|washLine|snowHeap|gatePost|fencePicket|runner)$/;
const furniture = [];
for (const it of plan.items) {
  if (FURN.test(it.name) || it.name === 'yardWall') furniture.push({ P: shrink(it.poly, 0.1), what: it.name });
  else if (/^(tree|lampPost|tramPole)/.test(it.name) && it.x != null) furniture.push({ P: box(it.x, it.z, 0, 0.3, 0.3), what: it.name }); // the trunk or the post, not the crown or the arm
  else if (/^snowBank/.test(it.name)) furniture.push({ P: shrink(it.poly, 0.35), what: it.name, bank: true });
}
const near = (list, P, pad = 0) => {
  const cx = P[0][0], cz = P[0][1];
  return list.filter((o) => o.P.some(([x, z]) => Math.abs(x - cx) < 80 && Math.abs(z - cz) < 80));
};

// ---------- 1. the paths: every thing at every step of its life, for seeds 1 to 5 on every difficulty ----------
// Nothing is let off: a thing waiting for its trigger, behind the car, far from it, out of the camera's view, shoved
// or knocked down is tested like any other, against every building in the town (the back rows too)
const CELL = 24;
const grid = new Map();
const addTo = (o) => {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of o.P) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = i + ',' + j;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(o);
    }
};
for (const b of buildings) addTo(b);
for (const f of furniture) addTo(f);
const cand = (P) => {
  const set = new Set();
  for (const [x, z] of P) for (const o of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || []) set.add(o);
  return [...set];
};
const inBuilding = (x, z) => cand([[x, z]]).find((o) => !o.F && inPoly(x, z, o.P));
for (const f of furniture) f.F = true;
// on a drawn street: a vehicle's middle on a road (main, a shortcut, a cross street or its back street) or at its kerb,
// a person's on the road or its pavement
const ways = [...plan.cross, ...(LM?.list || []).filter((p) => p.gate).map((p) => p.gate)]; // the cross streets, the brewery's gateway
const onStreet = (x, z, pad) => T.locateAll(x, z).margin > -pad || ways.some((Q) => inPoly(x, z, Q));
out.offStreet = [];
// a vehicle along the route keeps its whole body in the street and, once in its lane, on its own side of the middle:
// every corner of its box, at every step (the bus through every corner of its line; DRIVE.md 10.7)
out.fit = [];
out.fitBus = { steps: 0, worstKerb: -1e9, worstMiddle: -1e9 };
// the second kit's trams: the top of the raised pantograph against the contact wire over it (plan.wires), wherever a
// tram runs along its rails
const MBk = R.street.vehicles === 'new' ? window.__vgp.driveWorld.metaCarsB : null;
const wireTop = (window.__vgp.driveWorld.meta.driveTown?.tramPole?.wire?.[1] ?? 6.3) - 0.03;
out.wire = { samples: 0, under: 0, worst: 0, at: '' };
const wireAbove = (x, z) => {
  let best = null;
  for (const [ax, ay, az, bx, by, bz, what] of plan.wires || []) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    if (L2 < 1 || what !== 'contact') continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const e = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (e < 1.2 && (!best || e < best.e)) best = { e, y: ay + (by - ay) * t };
  }
  return best;
};
out.runs = 0;
out.steps = 0;
for (const seed of [1, 2, 3, 4, 5])
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const run = new Town.Run(T, { difficulty, driver: {}, seed, vehicles: R.street.vehicles });
    const seen = new Map();
    out.runs++;
    for (let i = 0; i < 200 * 120 && run.state !== 'done'; i++) { // 120 steps a second (drive-physics.js DT), to the stadium's bay and on
      run.step({});
      out.steps++;
      for (const it of run.traffic.items) {
        if (it.state === 'gone' || it.x == null) continue;
        const key = `${it.id}`;
        if (seen.get(key) >= 2) continue; // two faults a thing are enough to show it
        // a tram on its rails, its whole length: along, on a track of a stretch of rails; across, on a crossing's way
        if (it.kind === 'tram' && it.mode === 'along' && !T.rails.along.some((rl) => it.s - it.len / 2 >= rl.s0 - 0.5 && it.s + it.len / 2 <= rl.s1 + 0.5 && rl.tracks.some((tk) => Math.abs(tk - it.d) < 0.3))) {
          seen.set(key, (seen.get(key) || 0) + 1);
          out.offStreet.push(`seed ${seed} ${difficulty}: tram#${it.id} (${it.state}) at s ${it.s.toFixed(0)}, d ${it.d.toFixed(1)} off its rails`);
        }
        if (it.kind === 'tram' && it.mode === 'across' && !it.path) out.offStreet.push(`tram#${it.id} across with no rails`);
        const CE = MBk && it.kind === 'tram' && it.mode === 'along' && out.steps % 60 === 0 ? MBk.vehicles[it.kitB] : null;
        if (CE?.collector) {
          const off = CE.collector.at[0] - (CE.box[0][0] + CE.box[1][0]) / 2;
          const cx = it.x + Math.cos(it.psi) * off, cz = it.z + Math.sin(it.psi) * off;
          const w = wireAbove(cx, cz);
          out.wire.samples++;
          if (w) {
            out.wire.under++;
            const dy = Math.abs(w.y - ((it.h || 0) + wireTop));
            if (dy > out.wire.worst) {
              out.wire.worst = dy;
              out.wire.at = `${it.kitB} at s ${it.s.toFixed(0)}`;
            }
          }
        }
        if (it.mode === 'along' && !it.person && it.kind !== 'tram' && it.state !== 'wait' && it.state !== 'shoved' && it.state !== 'stopped') {
          let kerb = -1e9, middle = -1e9;
          const inLane = it.laneF != null && Math.abs(it.d - it.lane) < 0.2;
          for (const [x, z] of box(it.x, it.z, it.psi, it.len / 2, it.wid / 2)) {
            const m = T.locate(x, z);
            if (!m) continue;
            kerb = Math.max(kerb, Math.abs(m.d) - m.w / 2);
            if (inLane) middle = Math.max(middle, -Math.sign(it.lane) * m.d);
          }
          if (it.kind === 'bus') {
            out.fitBus.steps++;
            out.fitBus.worstKerb = Math.max(out.fitBus.worstKerb, kerb);
            out.fitBus.worstMiddle = Math.max(out.fitBus.worstMiddle, middle);
          }
          if ((kerb > 0.05 || middle > 0.05) && (seen.get('fit' + key) || 0) < 1) {
            seen.set('fit' + key, 1);
            out.fit.push(`seed ${seed} ${difficulty}: ${it.kind}#${it.id}${it.kitB ? ` (${it.kitB})` : ''} at s ${it.s.toFixed(0)}: ${kerb > 0.05 ? `${kerb.toFixed(2)} m past the kerb` : `${middle.toFixed(2)} m over the middle`}`);
          }
        }
        if (!onStreet(it.x, it.z, it.person ? 5 : 1.2)) {
          seen.set(key, (seen.get(key) || 0) + 1);
          out.offStreet.push(`seed ${seed} ${difficulty}: ${it.kind}#${it.id} (${it.state}) at s ${sOf(it.x, it.z)} off the streets`);
        }
        const P = shrink(box(it.x, it.z, it.psi, (it.len || 0.6) / 2, (it.wid || 0.6) / 2), 0.15);
        // a building for everything; the furniture and the walls for a vehicle (people step over the banks where they
        // cross; the parked cars are in the banks)
        const hit = cand(P).find((o) => (!o.F || !it.person) && !(o.bank && (it.person || it.kind === 'parked')) && (o.F ? overlaps(P, o.P) : touches(P, o.P)));
        // the parked and standing things against each other
        const other = it.mode === 'still' || it.person ? null : run.traffic.items.find((q) => q !== it && q.kind === 'parked' && Math.abs(q.x - it.x) < 8 && Math.abs(q.z - it.z) < 8 && overlaps(P, box(q.x, q.z, q.psi, q.len / 2, q.wid / 2)));
        if (hit || other) {
          seen.set(key, (seen.get(key) || 0) + 1);
          (it.mode === 'still' ? out.stills : out.paths).push(`seed ${seed} ${difficulty}: ${it.kind}#${it.id} (${it.state}) at s ${sOf(it.x, it.z)} in ${hit ? hit.what : 'a parked car'}`);
        }
      }
    }
  }

// ---------- 1b. what stands in the street: the rails, the wires, the trees, lamps, poles and furniture ----------
// none of it in a building's or a landmark's foot, anywhere in the town
out.rails = [];
out.standing = [];
{
  const G2 = T.rails.gauge;
  for (const rl of T.rails.along)
    for (let s = rl.s0; s <= rl.s1; s += 0.5)
      for (const tk of rl.tracks)
        for (const g of [-G2, G2]) {
          const p = T.pointAt(s, tk + g);
          const b = inBuilding(p.x, p.z);
          if (b && out.rails.length < 40) out.rails.push(`the rails along at s ${Math.round(s)} in ${b.what}`);
        }
  for (const c of T.crossings) {
    if (!T.rails.across.some((rl) => Math.abs(rl.s - c.s) < 1)) continue;
    for (const P0 of [T.crossPath(c, 1, -1, 1), T.crossPath(c, -1, 1, -1)])
      for (let i = 0; i < P0.length; i++) {
        const nx = P0[Math.min(P0.length - 1, i + 1)], pv = P0[Math.max(0, i - 1)];
        const ta = nx.a - pv.a, tb = nx.b - pv.b, tl = Math.hypot(ta, tb) || 1;
        for (const sd of [-1, 1]) {
          const w = c.at(P0[i].a + (-tb / tl) * sd * G2, P0[i].b + (ta / tl) * sd * G2);
          const b = inBuilding(w.x, w.z);
          if (b && out.rails.length < 40) out.rails.push(`the rails across ${c.name} (a ${P0[i].a.toFixed(0)}, b ${P0[i].b.toFixed(0)}) in ${b.what}`);
        }
      }
  }
  for (const [ax, , az, bx, , bz] of plan.wires || [])
    for (let k = 0; k <= 20; k++) {
      // its ends may be on a wall (a lamp's span hangs from the houses): 0.15 m in is in the wall
      const L = Math.hypot(bx - ax, bz - az) || 1, f = Math.min(1 - 0.15 / L, Math.max(0.15 / L, k / 20));
      const x = ax + (bx - ax) * f, z = az + (bz - az) * f;
      // (a wire is tied high on the wall, above the steps and awnings that stand before it)
      const b = cand([[x, z]]).find((o) => !o.F && inPoly(x, z, o.W || o.P));
      if (b) {
        out.rails.push(`a wire at s ${sOf(x, z)} through ${b.what}`);
        break;
      }
    }
  for (const it of plan.items) {
    if (it.x == null) continue;
    // (the runner is the carpet up to the stadium's door, on the ground)
    const post = /^(tree|lampPost|lampGlobe|tramPole)/.test(it.name), furn = FURN.test(it.name) && !/^(gatePost|fencePicket|runner)$/.test(it.name);
    if (!post && !furn) continue;
    // a tree's crown, most of it (its edge may brush a wall, not come through it); a post's foot; a thing's outline
    const P = /^tree/.test(it.name) ? it.poly.map(([x, z]) => [it.x + (x - it.x) * 0.6, it.z + (z - it.z) * 0.6]) : post ? box(it.x, it.z, 0, 0.2, 0.2) : shrink(it.poly, 0.1);
    const b = cand(P).find((o) => !o.F && o.what !== it.name && touches(P, o.P));
    if (b) out.standing.push(`${it.name} at s ${sOf(it.x, it.z)} in ${b.what}`);
  }
}

// ---------- 2. one ground: no two road surfaces in one plane, the ground under them ----------
{
  const meshOf = (name) => {
    let m = null;
    R.street.group.traverse((o) => o.isMesh && o.geometry?.name === name && (m = o));
    return m;
  };
  const tris = (mesh) => {
    const P = mesh.geometry.attributes.position.array, I = mesh.geometry.index.array;
    const grid = new Map();
    const list = [];
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      const t = [P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2], (k / 6) | 0]; // its quad's number
      list.push(t);
      const x0 = Math.floor(Math.min(t[0], t[3], t[6]) / 4), x1 = Math.floor(Math.max(t[0], t[3], t[6]) / 4);
      const z0 = Math.floor(Math.min(t[2], t[5], t[8]) / 4), z1 = Math.floor(Math.max(t[2], t[5], t[8]) / 4);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) (grid.get(i * 65536 + j) || grid.set(i * 65536 + j, []).get(i * 65536 + j)).push(t);
    }
    return (x, z) => {
      const hs = [];
      for (const t of grid.get(Math.floor(x / 4) * 65536 + Math.floor(z / 4)) || []) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz, q] = t;
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(d) < 1e-9) continue;
        const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        hs.push([u * ay + v * by + w * cy, q]);
      }
      return hs;
    };
  };
  const road = meshOf('road'), ground = meshOf('ground');
  const roadAt = tris(road), groundAt = ground ? tris(ground) : () => [];
  const pts = [];
  // between the samples and off the strips' edges: a point on a shared edge is in both its faces
  for (const C of T.corridors)
    for (let i = 0; i + 1 < C.n; i += 2) {
      const x = (C.x[i] + C.x[i + 1]) / 2, z = (C.z[i] + C.z[i + 1]) / 2, ps = C.psi[i];
      for (let d = -C.w[i] / 2 + 0.37; d <= C.w[i] / 2; d += 1.5) pts.push([x - Math.sin(ps) * d, z + Math.cos(ps) * d]);
    }
  for (const A of plan.cross || []) {
    const [p0, p1, , p3] = A;
    for (let u = 0.043; u < 1; u += 0.1) for (let v = 0.057; v < 1; v += 0.1) pts.push([p0[0] + (p1[0] - p0[0]) * u + (p3[0] - p0[0]) * v, p0[1] + (p1[1] - p0[1]) * u + (p3[1] - p0[1]) * v]);
  }
  for (const [x, z] of pts) {
    const hs = roadAt(x, z);
    if (!hs.length) continue;
    // two faces of different quads within 4 cm of each other: they fight
    for (let i = 0; i < hs.length; i++)
      for (let j = i + 1; j < hs.length; j++)
        if (hs[i][1] !== hs[j][1] && Math.abs(hs[i][0] - hs[j][0]) < 0.04 && out.ground.overlaps.length < 400) out.ground.overlaps.push(`s ${sOf(x, z)} (${x.toFixed(0)}, ${z.toFixed(0)})`);
    const top = Math.max(...hs.map((h) => h[0]));
    for (const [g] of groundAt(x, z)) if (g > top - 0.05 && out.ground.groundUp.length < 40) out.ground.groundUp.push(`s ${sOf(x, z)} (${x.toFixed(0)}, ${z.toFixed(0)}) ${(g - top).toFixed(2)} m`);
  }
  out.ground.points = pts.length;
}

// ---------- 3. the views: from every 10 m of each line, all round at the eye, something before the haze's end ----------
{
  const FOG = R.street.fog;
  const reach = Math.sqrt(-Math.log(0.05)) / FOG; // where the haze leaves 5 % of a thing
  const blockers = [...buildings.map((b) => b.P)];
  for (const it of plan.items) {
    if (it.name === 'yardWall' || it.tag === 'front' || it.tag === 'landmark') blockers.push(it.poly);
    // a tree's crown, 2.5 m round, and a villa's garden hedge of trees: they close a view
    if (/^tree/.test(it.name) && it.x != null) blockers.push(box(it.x, it.z, 0, 2.5, 2.5));
  }
  const segs = [];
  for (const P of blockers) for (let i = 0; i < P.length; i++) segs.push([P[i][0], P[i][1], P[(i + 1) % P.length][0], P[(i + 1) % P.length][1]]);
  const cell = 20, grid = new Map();
  segs.forEach((g, k) => {
    const x0 = Math.floor(Math.min(g[0], g[2]) / cell), x1 = Math.floor(Math.max(g[0], g[2]) / cell);
    const z0 = Math.floor(Math.min(g[1], g[3]) / cell), z1 = Math.floor(Math.max(g[1], g[3]) / cell);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) (grid.get(i * 65536 + j) || grid.set(i * 65536 + j, []).get(i * 65536 + j)).push(k);
  });
  const hitAt = (x, z, dx, dz) => {
    // march the grid's cells along the ray, nearest hit
    for (let t = 0; t < reach; t += cell / 2) {
      const cx = x + dx * t, cz = z + dz * t;
      let best = Infinity;
      for (const k of grid.get(Math.floor(cx / cell) * 65536 + Math.floor(cz / cell)) || []) {
        const [ax, az, bx, bz] = segs[k];
        const ex = bx - ax, ez = bz - az;
        const den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const u = ((ax - x) * ez - (az - z) * ex) / den, v = ((ax - x) * dz - (az - z) * dx) / den;
        if (u > 0 && v >= 0 && v <= 1) best = Math.min(best, u);
      }
      if (best < Infinity) return best;
    }
    return Infinity;
  };
  for (const C of T.corridors) {
    for (let i = 0; i < C.n; i += 10) {
      const x = C.x[i], z = C.z[i];
      out.views.points++;
      const open = [];
      for (let a = 0; a < 360; a += 10) {
        const an = (a * Math.PI) / 180;
        // along the street itself, both ways, the view runs on into the haze between its fronts
        const rel = Math.abs(Math.atan2(Math.sin(an - C.psi[i]), Math.cos(an - C.psi[i])));
        if (rel < 0.45 || rel > Math.PI - 0.45) continue;
        const dx = Math.cos(an), dz = Math.sin(an);
        const d = hitAt(x, z, dx, dz);
        if (d === Infinity) open.push(a);
      }
      if (open.length) out.views.open.push(`${C.id} s ${i} (${open.length} of 36 ways: ${open.slice(0, 6).join('°, ')}°)`);
    }
  }
  out.views.reach = Math.round(reach);
}

// ---------- 4. no house shows a blank side: each side wall has a house, a landmark or the corner's other wing beside it ----------
{
  // what covers a side: another house, a landmark, anything else built 6 m high or more
  const tall = plan.items.filter((it) => it.poly && it.y1 - it.y0 >= 6 && ['landmark', 'stadium', 'front', 'model', 'model2'].includes(it.tag));
  const solid = [...plan.halls.map((h) => h.q), ...(LM?.list || []).filter((p) => p.poly).map((p) => p.poly), ...tall.map((it) => it.poly)];
  const walls = plan.items.filter((it) => it.name === 'yardWall' && it.poly);
  /** what is beside a bare side, for the report: a yard wall, a street, or nothing */
  const beside = (x, z) => {
    if (walls.some((it) => inPoly(x, z, it.poly))) return 'yard wall';
    const m = T.locate(x, z);
    if (m && Math.abs(m.d) < T.pointAt(m.s).w / 2 + 6) return 'the street';
    if ((plan.cross || []).some((c) => inPoly(x, z, c))) return 'a cross street';
    return 'nothing';
  };
  for (const h of plan.halls) {
    if (h.back) continue; // the back streets' rows: seen from the back street only
    out.sides.fronts++;
    for (const [ei, [a, b]] of h.ends.entries()) {
      // a fire wall, plastered (and perhaps an advertisement painted on it): dressed, not blank
      // (the second town's: the building's own side wall, whole and fit to be seen)
      if (h.dressed?.includes(ei)) {
        if (h.own) out.sides.own = (out.sides.own || 0) + 1;
        else out.sides.dressed = (out.sides.dressed || 0) + 1;
        continue;
      }
      // 0.8 m out from the wall's middle, square to it
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const ex = b[0] - a[0], ez = b[1] - a[1], el = Math.hypot(ex, ez);
      const [hx, hz] = [h.q.reduce((s, p) => s + p[0], 0) / 4, h.q.reduce((s, p) => s + p[1], 0) / 4];
      let nx = -ez / el, nz = ex / el;
      if ((mx - hx) * nx + (mz - hz) * nz < 0) {
        nx = -nx;
        nz = -nz;
      }
      // a: the end of the side wall at the street. How deep from the street does it show bare, 0.6 m out from it,
      // before a neighbour covers it? A sliver on a bend is not a blank side; more than 1.5 m is
      const el1 = el;
      let bare = 0;
      for (let dd = 0.3; dd <= el1; dd += 0.5) {
        const x = a[0] + (ex / el1) * dd + nx * 0.6, z = a[1] + (ez / el1) * dd + nz * 0.6;
        if (solid.some((P) => P !== h.q && inPoly(x, z, P))) break;
        bare = dd;
      }
      if (bare > 1.5) {
        const what = [2, 4, 6].map((o) => beside(a[0] + (ex / el1) * 2 + nx * o, a[1] + (ez / el1) * 2 + nz * o)).find((w) => w !== 'nothing') || 'nothing';
        out.sides.exposed.push(`${h.name} at s ${Math.round(h.s)} (${bare.toFixed(1)} m bare, beside ${what})`);
        (out.sides.at || (out.sides.at = [])).push({ a, b, n: [nx, nz], bare });
      }
      else if (bare > 0.3) out.sides.slivers = (out.sides.slivers || 0) + 1;
    }
  }
}
// ---------- 5. no two houses in one another; nothing of a house past the kerb ----------
{
  out.overlap = [];
  out.kerb = [];
  const H = plan.halls.filter((h) => h.core);
  for (let i = 0; i < H.length; i++)
    for (let j = i + 1; j < H.length; j++) {
      if (H[i].name === 'frontCorner' && H[j].name === 'frontCorner' && H[i].s === H[j].s) continue; // one corner's two wings
      if (overlaps(H[i].core, H[j].core)) out.overlap.push(`${H[i].name} (s ${Math.round(H[i].s)}) and ${H[j].name} (s ${Math.round(H[j].s)})`);
    }
  // the kerb: no point of a house's foot (with what stands before its wall) on a carriageway
  for (const h of plan.halls) {
    const Q = h.q;
    let worst = 0;
    for (let k = 0; k < Q.length; k++) {
      const [x0, z0] = Q[k], [x1, z1] = Q[(k + 1) % Q.length];
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5));
      for (let m = 0; m <= n; m++) {
        const x = x0 + ((x1 - x0) * m) / n, z = z0 + ((z1 - z0) * m) / n;
        const a = T.locateAll(x, z);
        if (a.c >= 0 && a.margin > worst) worst = a.margin;
      }
    }
    if (worst > 0.05) out.kerb.push(`${h.name} (s ${Math.round(h.s)}) ${worst.toFixed(1)} m on the street`);
  }
  out.houses = plan.halls.length;
}
// ---------- 6. no house cuts a landmark (any point of its model, not only its outline); no bare slab ----------
{
  out.inLandmark = [];
  const pts = window.__vgp.driveWorld.landmarkPoints?.(LM) || [];
  const inQ = (Q, x, z) => {
    let c = false;
    for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
      const [xi, zi] = Q[i], [xj, zj] = Q[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  for (const h of plan.halls) {
    const Q = h.core || h.q;
    const xs = Q.map((q) => q[0]), zs = Q.map((q) => q[1]);
    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
    for (const L of pts) {
      if (L.x1 < bx0 || L.x0 > bx1 || L.z1 < bz0 || L.z0 > bz1) continue;
      const n = L.pts.filter(([x, z]) => x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1 && inQ(Q, x, z)).length;
      if (n) out.inLandmark.push(`${h.name} (s ${Math.round(h.s)}) holds ${n} points of ${L.part}`);
    }
  }
  out.landmarkPoints = pts.reduce((a, L) => a + L.pts.length, 0);
  // a slab: a plain upright box of the town's own (not a modelled part) longer than 3 m along, under 1.5 m thick and
  // over 2.5 m high: a wall with nothing on it
  out.slabs = [];
  for (const it of plan.items) {
    if (!it.poly || it.poly.length !== 4 || it.tag === 'landmark' || it.tag === 'stadium' || /^model/.test(it.tag)) continue;
    const e = [0, 1].map((i) => Math.hypot(it.poly[i + 1][0] - it.poly[i][0], it.poly[i + 1][1] - it.poly[i][1]));
    if (Math.max(...e) > 3 && Math.min(...e) < 1.5 && it.y1 - it.y0 > 2.5) {
      const m = T.locate(it.poly[0][0], it.poly[0][1]);
      out.slabs.push(`${it.name} at s ${m ? Math.round(m.s) : '?'}, ${Math.max(...e).toFixed(1)} m long, ${(it.y1 - it.y0).toFixed(1)} m high`);
    }
  }
}
return out;
