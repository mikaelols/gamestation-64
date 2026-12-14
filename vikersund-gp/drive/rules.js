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
for (const h of plan.halls) buildings.push({ P: h.q, what: h.name });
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

// ---------- 1. the scripted paths: a run of the scripted driver with the traffic, its things every 0.2 s ----------
{
  const run = new Town.Run(T, { difficulty: 'normal', driver: {}, seed: 1 });
  const seen = new Map();
  for (let i = 0; i < 60 * 150 && run.state === 'run'; i++) {
    run.step({});
    if (i % 12) continue;
    for (const it of run.traffic.items) {
      if (it.state === 'wait' || it.state === 'gone' || it.state === 'free' || it.state === 'shoved' || it.state === 'down' || it.x == null) continue;
      const key = `${it.id}`;
      if (seen.get(key) >= 3) continue; // three faults a thing are enough to show it
      const P = shrink(box(it.x, it.z, it.psi, (it.len || 0.6) / 2, (it.wid || 0.6) / 2), 0.15);
      const list = it.person ? near(buildings, P) : [...near(buildings, P), ...near(furniture, P)];
      // people step over the banks where they cross; the parked cars are in the banks
      const hit = list.find((o) => !(o.bank && (it.person || it.kind === 'parked')) && overlaps(P, o.P));
      // the parked and standing things against each other
      const other = it.mode === 'still' || it.person ? null : run.traffic.items.find((q) => q !== it && q.kind === 'parked' && Math.hypot(q.x - it.x, q.z - it.z) < 8 && overlaps(P, box(q.x, q.z, q.psi, q.len / 2, q.wid / 2)));
      if (hit || other) {
        seen.set(key, (seen.get(key) || 0) + 1);
        (it.mode === 'still' ? out.stills : out.paths).push(`${it.kind}#${it.id} at s ${sOf(it.x, it.z)} in ${hit ? hit.what : 'a parked car'}`);
      }
    }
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
      if (h.dressed?.includes(ei)) {
        out.sides.dressed = (out.sides.dressed || 0) + 1;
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
return out;
