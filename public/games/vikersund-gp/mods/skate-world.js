// Vikersund GP mods: Bislett stadion, Oslo 1952, for the speed skating. See vikersund-gp/SKATING.md, steps S2 and S6.
//
// The stadium, the town, the skater and the people are models (assets/models/skate-*.vgm, made by
// vikersund-gp/models/, described in vikersund-gp/models/SKATE-MODELS.md); the ice, its lines and snowbanks, the
// crowd's pictures and the lap-board are drawn here. A model file that does not load (or `?models=0`) leaves the
// stand-in shapes in its place: boxes, a painted crowd band, painted bygård fronts. The whole goes up through
// vgp.alpineWorld.enter(), which hides the jumping world and gives it back on leave().
//   vgp.skateWorld.models()                   -> Promise: the model files are read (or found missing)
//   vgp.skateWorld.filmedFlame = true         the closing's flame from the owner's film (a flipbook), not the model
//   vgp.skateWorld.enter() / leave()          the bowl up and down
//   vgp.skateWorld.place(s, D, s, lane, off)  (internal) where a skater is on the oval
//   vgp.skateWorld.figure(colours)            a skater figure: { group, pose(o) }
//   vgp.skateWorld.intro({ D })               -> Promise: exterior, weather card, interior
//   vgp.skateWorld.ceremony({ title, podium })-> Promise: the medals on the infield
//   vgp.skateWorld.closing({ lines })         -> Promise: dusk, the flame, the emblem
//   vgp.skateWorld.shot({ from, look, fov })  the camera while the world is up (the race sets it every frame)
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const S = (vgp.skateWorld = { active: false, filmedFlame: false });
  const EMBLEM = './assets/oslo1952-emblem.webp';
  S.EMBLEM = EMBLEM;

  // the oval: straights from x = −50 to 50, turn centres at x = ±50, R the centre line between the lanes. It is
  // skated anticlockwise seen from above, left turns, as every oval: the home straight runs along z = −28 (in front
  // of the roofed stand) towards −x, the finish line is at (−50, −28), turn 1 goes round (−50, 0) at the speaker's
  // pavilion's end, the back (crossing) straight runs along z = 28 towards +x, turn 2 goes round the corner building.
  const R = 28;
  const LANE = { inner: -2, outer: 2 };
  /** a point on the oval at phase p (0..400, see skate-physics.js) and offset d outwards: [x, z, tx, tz, inX, inZ] */
  function at(p, d = 0) {
    p = ((p % 400) + 400) % 400;
    const r = R + d;
    // worked out clockwise round the other end, then mirrored in x
    let q;
    if (p < 100) {
      const th = -Math.PI / 2 + (Math.PI * p) / 100;
      q = [50 + r * Math.cos(th), r * Math.sin(th), -Math.sin(th), Math.cos(th), -Math.cos(th), -Math.sin(th)];
    } else if (p < 200) q = [50 - (p - 100), r, -1, 0, 0, -1];
    else if (p < 300) {
      const th = Math.PI / 2 + (Math.PI * (p - 200)) / 100;
      q = [-50 + r * Math.cos(th), r * Math.sin(th), -Math.sin(th), Math.cos(th), -Math.cos(th), -Math.sin(th)];
    } else q = [-50 + (p - 300), -r, 1, 0, 0, 1];
    return [-q[0], q[1], -q[2], q[3], -q[4], q[5]];
  }
  S.at = at;
  S.LANE = LANE;
  /** the offset of a skater: his lane, drawn across the crossing straight, plus his drift */
  S.offset = (phase, lane, off = 0) => {
    const other = lane === 'inner' ? 'outer' : 'inner';
    let d = LANE[lane];
    if (phase >= 100 && phase < 200) {
      const u = Math.min(1, Math.max(0, (phase - 130) / 50));
      d = LANE[lane] + (LANE[other] - LANE[lane]) * u * u * (3 - 2 * u);
    }
    return d + off;
  };

  vgp.ready((game) => {
    const W = vgp.alpineWorld;
    if (!W?.T || !W.enter) return;
    const { camera, scene } = game;
    const { Mesh, Geometry, Attribute, Lambert, Basic, CanvasTexture, Group } = W.T;
    const el = vgp.el;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // ---------- the model files (vikersund-gp/models/SKATE-MODELS.md) ----------
    // Read once; a file that is missing (or `?models=0`, which leaves vgp.modelFile out) keeps the box shapes below.
    const SK = { parts: {}, meta: {}, mirror: {} };
    let loading = null;
    S.models = () => (loading ||= Promise.all(
      ['skate-skater', 'skate-people', 'skate-venue', 'skate-city'].map(async (f) => {
        if (!vgp.modelFile) return;
        try {
          const file = await vgp.modelFile.load(`./assets/models/${f}.vgm`);
          Object.assign(SK.parts, file.parts);
          Object.assign(SK.meta, file.meta || {});
        } catch (err) {
          if (!/not a model file|404/.test(String(err?.message))) console.warn(`[vgp] ${f}.vgm could not be read, boxes instead`, err);
        }
      }),
    ));
    S.models();
    S.has = (...names) => names.every((n) => !!SK.parts[n]);
    S.SK = SK;
    /** a part's geometry (mirrored for the left side), coloured: paint and second are '#rrggbb' or linear [r, g, b] */
    const lin = (c) => (typeof c === 'string' ? W.lin(c) : c);
    const partGeo = (name, paint, second, mirror = false) => {
      let p = SK.parts[name];
      if (mirror) p = SK.mirror[name] ||= W.mirrored(p);
      return W.partGeometry(p, paint ? lin(paint) : undefined, second ? lin(second) : undefined);
    };
    const solid = (name, mat) => {
      const m = new Mesh(partGeo(name), mat || W.lambert());
      m.frustumCulled = false;
      return m;
    };

    // ---------- geometry ----------
    const hex = (c) => {
      const n = parseInt(c.slice(1), 16);
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => Math.pow(v, 2.2));
    };
    /** many coloured boxes and quads in one mesh */
    function Builder() {
      const pos = [], nor = [], col = [], idx = [];
      const quad = (a, b, c, d, color) => {
        const n0 = pos.length / 3;
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        const c3 = typeof color === 'string' ? hex(color) : color;
        for (const q of [a, b, c, d]) pos.push(q[0], q[1], q[2]), nor.push(nx, ny, nz), col.push(c3[0], c3[1], c3[2]);
        idx.push(n0, n0 + 2, n0 + 1, n0, n0 + 3, n0 + 2);
      };
      /** a box: centre x, bottom y, centre z, size, colour, turned by yaw about y */
      const box = (x, y, z, sx, sy, sz, color, yaw = 0) => {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const P = (dx, dy, dz) => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
        const hx = sx / 2, hz = sz / 2;
        const v = [P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), P(-hx, sy, -hz), P(hx, sy, -hz), P(hx, sy, hz), P(-hx, sy, hz)];
        quad(v[4], v[5], v[6], v[7], color); // top
        quad(v[0], v[3], v[2], v[1], color);
        quad(v[0], v[1], v[5], v[4], color);
        quad(v[1], v[2], v[6], v[5], color);
        quad(v[2], v[3], v[7], v[6], color);
        quad(v[3], v[0], v[4], v[7], color);
      };
      const mesh = (opts = {}) => {
        const g = new Geometry();
        g.setAttribute('position', new Attribute(new Float32Array(pos), 3));
        g.setAttribute('normal', new Attribute(new Float32Array(nor), 3));
        g.setAttribute('color', new Attribute(new Float32Array(col), 3));
        g.setIndex(idx);
        const m = new Mesh(g, opts.basic ? new Basic({ vertexColors: true, side: 2 }) : new Lambert({ vertexColors: true, side: 2 }));
        m.frustumCulled = false;
        return m;
      };
      return { quad, box, mesh };
    }
    /** a flat picture: a quad with a canvas (or image) on it */
    function picture(source, w, h, opts = {}) {
      const g = new Geometry();
      g.setAttribute('position', new Attribute(new Float32Array([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0]), 3));
      g.setAttribute('uv', new Attribute(new Float32Array([0, 0, opts.rep || 1, 0, opts.rep || 1, opts.repY || 1, 0, opts.repY || 1]), 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const tex = new CanvasTexture(source);
      if (opts.rep) tex.wrapS = tex.wrapT = 1000; // RepeatWrapping
      const m = new Mesh(g, new Basic({ map: tex, side: 2, transparent: !!opts.transparent, fog: opts.fog !== false }));
      m.frustumCulled = false;
      m.userData.tex = tex;
      return m;
    }
    /** a strip along the oval between offsets d0 and d1, at heights y0 and y1 (a terrace, the ice, a bank) */
    function strip(d0, d1, y0, y1, color, from = 0, to = 400, seg = 120, opts = {}) {
      const g = new Geometry();
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= seg; i++) {
        const p = from + ((to - from) * i) / seg;
        const a = at(p, d0), b = at(p, d1);
        pos.push(a[0], y0, a[1], b[0], y1, b[1]);
        uv.push((p / 400) * (opts.rep || 1), 0, (p / 400) * (opts.rep || 1), 1);
        if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
      }
      g.setAttribute('position', new Attribute(new Float32Array(pos), 3));
      g.setAttribute('uv', new Attribute(new Float32Array(uv), 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      let mat;
      if (opts.map) {
        const tex = new CanvasTexture(opts.map);
        tex.wrapS = tex.wrapT = 1000;
        mat = new Basic({ map: tex, side: 2 });
      } else mat = new Lambert({ color, side: 2 });
      const m = new Mesh(g, mat);
      m.frustumCulled = false;
      return m;
    }
    const canvas = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      return c;
    };
    // painted crowd: thousands of bundled-up heads and coats in dark wool, hats, a few scarves
    const crowdCanvas = () => canvas(512, 256, (c, w, h) => {
      c.fillStyle = '#4a4540';
      c.fillRect(0, 0, w, h);
      const coats = ['#2b2a2c', '#3b3632', '#4d4136', '#24283a', '#5a4a3a', '#38322e', '#6b5b4a', '#1f1f22'];
      for (let row = 0; row < 32; row++) for (let i = 0; i < 90; i++) {
        const x = (i + (row % 2) * 0.5) * (w / 90) + (Math.random() - 0.5) * 3, y = h - row * 8 - 4;
        c.fillStyle = coats[(Math.random() * coats.length) | 0];
        c.fillRect(x - 2.5, y - 3, 5, 7);
        c.fillStyle = Math.random() < 0.85 ? '#d9b49a' : '#c99a80';
        c.fillRect(x - 1.5, y - 6, 3, 3);
        if (Math.random() < 0.55) { c.fillStyle = Math.random() < 0.5 ? '#222' : '#5b4c3e'; c.fillRect(x - 2, y - 7.5, 4, 2); }
        if (Math.random() < 0.06) { c.fillStyle = ['#a83228', '#e8e0d0', '#2a4f8a'][(Math.random() * 3) | 0]; c.fillRect(x - 2.5, y - 3, 5, 1.6); }
      }
    });
    const bygCanvas = (tone) => canvas(256, 256, (c, w, h) => {
      c.fillStyle = tone;
      c.fillRect(0, 0, w, h);
      for (let f = 0; f < 5; f++) for (let k = 0; k < 6; k++) {
        c.fillStyle = Math.random() < 0.3 ? '#e9d79a' : '#3a4048';
        c.fillRect(14 + k * 40, 20 + f * 46, 20, 28);
        c.fillStyle = '#f2efe8';
        c.fillRect(12 + k * 40, 47 + f * 46, 24, 3);
      }
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.fillRect(0, 0, w, 8);
    });
    // the modelled bowl's crowd: one bay (about 20 m across at the front), packed from the front row (the bottom of the
    // picture) to the back, about 55 rows; the lowest 8 % is the front row's coats, upright behind the wall
    const COATS = ['#232224', '#2e2b29', '#3a332d', '#1f2330', '#463a30', '#2a2724', '#54493d', '#19191b', '#30343a'];
    const HATS = ['#1a1a1a', '#2a2522', '#4a3c30', '#3a3a3e', '#5b4c3e'];
    const FACE = ['#d9b49a', '#cfa588', '#e0bfa6', '#c4977c'];
    const pick = (a) => a[(Math.random() * a.length) | 0];
    const crowdSheet = () => canvas(1024, 512, (c, w, h) => {
      c.fillStyle = '#26231f';
      c.fillRect(0, 0, w, h);
      const front = h * 0.08;
      // the slope: rows of heads and shoulders, the far rows smaller
      const rows = 54;
      for (let row = rows - 1; row >= 0; row--) {
        const y = h - front - ((row + 0.7) / rows) * (h - front);
        const n = 42 + ((row * 7) % 5);
        const s = 1 - row / (rows * 2.2);
        for (let i = 0; i < n; i++) {
          const x = ((i + (row % 2) * 0.5 + (Math.random() - 0.5) * 0.35) / n) * w;
          c.fillStyle = pick(COATS);
          c.fillRect(x - 9 * s, y - 2, 18 * s, 9);
          c.fillStyle = pick(FACE);
          c.fillRect(x - 3.5 * s, y - 6, 7 * s, 5);
          if (Math.random() < 0.7) {
            c.fillStyle = pick(HATS);
            c.fillRect(x - 5 * s, y - 8, 10 * s, 3);
          }
          if (Math.random() < 0.05) {
            c.fillStyle = pick(['#8e2a22', '#d8d0c0', '#2a4f8a', '#6a5a2a']);
            c.fillRect(x - 6 * s, y - 1.5, 12 * s, 2.2);
          }
        }
      }
      // the front row, nearer and upright: coats, collars, faces, hats
      c.fillStyle = '#1c1a18';
      c.fillRect(0, h - front, w, front);
      for (let i = 0; i < 44; i++) {
        const x = ((i + 0.5 + (Math.random() - 0.5) * 0.3) / 44) * w;
        c.fillStyle = pick(COATS);
        c.fillRect(x - 10, h - front + 14, 20, front - 14);
        c.fillStyle = pick(FACE);
        c.fillRect(x - 5, h - front + 4, 10, 11);
        c.fillStyle = pick(HATS);
        c.fillRect(x - 7, h - front + 1, 14, 5);
      }
    });
    // the row standing along the rim: feet (bottom) to hats (top), 1.75 m, on a clear ground; the code draws it with
    // alphaTest so only the people show
    const rimSheet = () => canvas(1024, 96, (c, w, h) => {
      for (let i = 0; i < 38; i++) {
        if (Math.random() < 0.12) continue;
        const x = ((i + 0.5 + (Math.random() - 0.5) * 0.4) / 38) * w;
        const t = h * (0.92 + Math.random() * 0.08);
        const coat = pick(COATS);
        c.fillStyle = '#1b1b1d';
        c.fillRect(x - 6, h - t * 0.45, 5, t * 0.45);
        c.fillRect(x + 1, h - t * 0.45, 5, t * 0.45);
        c.fillStyle = coat;
        c.fillRect(x - 10, h - t * 0.84, 20, t * 0.5);
        c.fillStyle = pick(FACE);
        c.fillRect(x - 4, h - t * 0.95, 8, t * 0.12);
        c.fillStyle = pick(HATS);
        c.fillRect(x - 6, h - t, 12, t * 0.06);
      }
    });
    /** a soft round puff for the pistol's smoke */
    const puffCanvas = () => canvas(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.6, 'rgba(240,240,240,0.5)');
      g.addColorStop(1, 'rgba(230,230,230,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });

    // ---------- figures ----------
    function part(sx, sy, sz, color, y0 = 0) {
      const b = Builder();
      b.box(0, y0, 0, sx, sy, sz, color);
      return b.mesh();
    }
    /** a skater: the modelled one when skate-skater.vgm is read, else boxes. { group, pose(o), dispose() } */
    S.figure = (o = {}) => (!o.boxes && S.has('skHips', 'skChest', 'skHead', 'skUpperArm', 'skForeArm', 'skThigh', 'skShin', 'skSkate') && SK.meta.skateRig ? modelFigure(o) : boxFigure(o));

    // ---------- the modelled skater on his rig (SKATE-MODELS.md, section 1; pose() in skate_body.py) ----------
    // Every part is its own mesh under one group, placed each frame in the skater's own frame (+x forward, +y up, +z his
    // right) from a pelvis, a chest on it, a head on that, each skate set on the ice and the leg solved from hip to
    // ankle with the knee forward, each arm from the shoulder. The group stands on the oval and leans into the turn
    // (S.put), so the blades go on edge with him.
    const D2R = Math.PI / 180;
    const Rx = (a) => { const c = Math.cos(a * D2R), s = Math.sin(a * D2R); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
    const Ry = (a) => { const c = Math.cos(a * D2R), s = Math.sin(a * D2R); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
    const Rz = (a) => { const c = Math.cos(a * D2R), s = Math.sin(a * D2R); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
    const mm = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
    const mv = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    /** M a M, M the mirror in z: the same turn for the left side */
    const mir = (a) => [[a[0][0], a[0][1], -a[0][2]], [a[1][0], a[1][1], -a[1][2]], [-a[2][0], -a[2][1], a[2][2]]];
    const vadd = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
    const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
    const vnorm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    /** a turn whose −y points along `down` and whose x is as near `fwd` as that allows */
    const frameDown = (down, fwd) => {
      const y = vnorm(down).map((v) => -v);
      const z = vnorm(vcross(fwd, y));
      const x = vcross(y, z);
      return [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]];
    };
    const setM = (mesh, r, p) => {
      const e = mesh.matrix.elements;
      e[0] = r[0][0]; e[1] = r[1][0]; e[2] = r[2][0]; e[3] = 0;
      e[4] = r[0][1]; e[5] = r[1][1]; e[6] = r[2][1]; e[7] = 0;
      e[8] = r[0][2]; e[9] = r[1][2]; e[10] = r[2][2]; e[11] = 0;
      e[12] = p[0]; e[13] = p[1]; e[14] = p[2]; e[15] = 1;
      mesh.matrixWorldNeedsUpdate = true;
    };
    // the arms: [forward, out, twist, elbow] in degrees. Twisting the upper arm folds the forearm in across the back.
    const ARMS = { back: [-28, 6, 82, 108], down: [0, 8, 0, 6], fwd: [95, 4, -20, 70], aft: [-38, 22, 10, 12], wave: [165, 14, 0, 18] };
    const lerpA = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    function modelFigure(o) {
      const rig = SK.meta.skateRig;
      const suit = o.suit || '#2a3550', cap = o.cap || '#1c1c1c', legs = o.legs || suit;
      const root = new Group();
      root.rotation.order = 'YXZ';
      const mat = W.lambert();
      const mk = (name, paint, mirror = false) => {
        const m = new Mesh(partGeo(name, paint, cap, mirror), mat);
        m.matrixAutoUpdate = false;
        m.frustumCulled = false;
        root.add(m);
        return m;
      };
      const two = (name, paint) => ({ 1: mk(name, paint), [-1]: mk(name, paint, true) });
      const P = {
        hips: mk('skHips', legs), chest: mk('skChest', suit), head: mk('skHead', suit),
        upper: two('skUpperArm', suit), fore: two('skForeArm', suit), thigh: two('skThigh', legs), shin: two('skShin', legs), skate: two('skSkate', suit),
      };
      if (o.scale) root.scale.setScalar(o.scale);
      const stand = rig.ankle + rig.shin + rig.thigh - 0.004;
      const fig = { group: root, inside: 0 };
      let lastT = null, swingK = 0;
      /**
       * pose: { crouch 0..1 (0.85 is the race's crouch), stroke 0..1 (how far through the push), foot 'L' | 'R' (the
       * leg pushing), arms 'back' | 'swing' | 'down' | 'wave', t (seconds, for the blends) }. fig.inside (set by
       * S.put) is −1 or +1 in a turn: the side the turn goes to.
       */
      fig.pose = (p = {}) => {
        const dt = lastT == null || p.t == null ? 1 : Math.min(0.1, Math.max(0, p.t - lastT));
        lastT = p.t ?? null;
        const k = clamp01((p.crouch ?? 0) / 0.85);
        const side = p.foot === 'R' ? 1 : p.foot === 'L' ? -1 : 0;
        const e = side && p.stroke != null ? Math.sin(clamp01(p.stroke) * Math.PI) * k : 0;
        const inside = fig.inside || 0;
        // the pelvis: from standing to the deep crouch, shifted over the gliding skate
        const pel = [-0.2 * k, stand + (0.74 - stand) * k, -side * 0.1 * e];
        const rp = mm(mm(Ry(0), Rx(-side * 4 * e)), Rz(-50 * k));
        setM(P.hips, rp, pel);
        const rc = mm(rp, Rz(-26 * k));
        const waist = vadd(pel, mv(rp, rig.waist));
        setM(P.chest, rc, waist);
        const rh = mm(rc, mm(Ry(inside * -8 * k), Rz(52 * k)));
        setM(P.head, rh, vadd(waist, mv(rc, rig.neck)));
        // the skates: the pushing one out to the side and back on its inside edge, toe out; in a turn both legs push to
        // the outside, the inside one under the body, and the outside one crosses over in front
        for (const sd of [1, -1]) {
          let at = [0.02 - 0.02 * sd, 0, sd * (0.12 - 0.02 * k)], edge = 0, yaw = sd * -6 * (1 - k);
          if (sd === side && e > 0) {
            if (inside && sd === inside) {
              at = [-0.22 * e, 0, sd * (0.1 - 0.5 * e)];
              edge = -sd * 20 * e;
            } else {
              at = [-0.3 * e, 0, sd * (0.1 + 0.62 * e)];
              edge = -sd * 34 * e;
              yaw = -sd * 22 * e;
            }
          } else if (side && sd !== side) {
            edge = sd * 3 * e;
            if (inside && sd === -inside) at = [0.06 + 0.1 * e, 0, sd * (0.12 - 0.3 * e)];
          }
          let rb = mm(Ry(yaw), Rx(edge));
          const hip = vadd(pel, mv(rp, [rig.hip[0], rig.hip[1], sd * rig.hip[2]]));
          let ankle = vadd(at, mv(rb, [0, rig.ankle, 0]));
          // a leg can only stretch so far: past that the skate comes up off the ice at the end of the push
          const reach = (rig.thigh + rig.shin) * 0.995;
          let d = vsub(ankle, hip);
          if (vlen(d) > reach) {
            ankle = vadd(hip, vnorm(d), reach);
            at = vsub(ankle, mv(rb, [0, rig.ankle, 0]));
            d = vsub(ankle, hip);
          }
          setM(P.skate[sd], rb, at);
          const dist = Math.max(vlen(d), Math.abs(rig.thigh - rig.shin) + 1e-3);
          const along = vnorm(d);
          const fwd = mv(rb, [1, 0, 0]);
          const perp = vnorm(vadd(fwd, along, -vdot(fwd, along)));
          const c = Math.max(-1, Math.min(1, (rig.thigh ** 2 + dist ** 2 - rig.shin ** 2) / (2 * rig.thigh * dist)));
          const knee = vadd(vadd(hip, along, rig.thigh * c), perp, rig.thigh * Math.sqrt(1 - c * c));
          setM(P.thigh[sd], frameDown(vsub(knee, hip), fwd), hip);
          setM(P.shin[sd], frameDown(vsub(ankle, knee), fwd), knee);
        }
        // the arms: on the back, or swinging in time with the legs (the pushing side's arm goes back)
        const want = p.arms === 'swing' ? 1 : 0;
        swingK += (want - swingK) * Math.min(1, dt * 6);
        const q = side && p.stroke != null ? side * Math.cos(clamp01(p.stroke) * Math.PI) : Math.sin((p.t || 0) * 7);
        for (const sd of [1, -1]) {
          let a;
          if (p.arms === 'down') a = ARMS.down;
          else if (p.arms === 'wave') a = sd === 1 ? lerpA(ARMS.wave, [175, 10, 0, 10], 0.5 + 0.5 * Math.sin((p.t || 0) * 5)) : ARMS.down;
          else {
            const swing = lerpA(ARMS.aft, ARMS.fwd, clamp01((1 + sd * q) / 2));
            const rest = k > 0.3 ? ARMS.back : ARMS.down;
            a = lerpA(rest, swing, swingK);
          }
          const ru0 = mm(mm(Rz(a[0]), Rx(-a[1])), Ry(a[2]));
          const ru = mm(rc, sd > 0 ? ru0 : mir(ru0));
          const shoulder = vadd(waist, mv(rc, [rig.shoulder[0], rig.shoulder[1], sd * rig.shoulder[2]]));
          setM(P.upper[sd], ru, shoulder);
          const rf = mm(ru, sd > 0 ? Rz(a[3]) : mir(Rz(a[3])));
          setM(P.fore[sd], rf, vadd(shoulder, mv(ru, [0, -rig.upperArm, 0])));
        }
      };
      fig.dispose = () => {
        root.traverse((m) => m.geometry?.dispose());
        mat.dispose();
      };
      fig.pose({});
      return fig;
    }

    /** a skater (or an official) from boxes in groups that can be posed: the stand-in when the model is missing */
    function boxFigure(o = {}) {
      const suit = o.suit || '#2a3550', skin = '#e2b896', cap = o.cap || '#1c1c1c', legs = o.legs || suit;
      const root = new Group();
      root.rotation.order = 'YXZ';
      const hip = new Group();
      hip.position.y = 0.95;
      root.add(hip);
      const body = new Group();
      hip.add(body);
      const torso = part(0.3, 0.62, 0.38, suit);
      body.add(torso);
      const head = part(0.2, 0.24, 0.2, skin, 0.66);
      body.add(head);
      body.add(part(0.22, 0.08, 0.22, cap, 0.86));
      if (o.coat) body.add(part(0.36, 0.9, 0.44, o.coat, -0.55));
      const arm = (side) => {
        const g = new Group();
        g.position.set(0, 0.58, side * 0.24);
        g.add(part(0.1, 0.6, 0.1, suit, -0.6));
        body.add(g);
        return g;
      };
      const leg = (side) => {
        const g = new Group();
        g.position.set(0, 0, side * 0.11);
        g.add(part(0.13, 0.95, 0.13, legs, -0.95));
        // the long fixed blade
        g.add(part(0.46, 0.03, 0.02, '#c8ccd2', -0.99));
        hip.add(g);
        return g;
      };
      const armL = arm(-1), armR = arm(1), legL = leg(-1), legR = leg(1);
      if (o.scale) root.scale.setScalar(o.scale);
      /** pose: { crouch 0..1, stroke 0..1 phase, foot 'L'|'R', arms 'back'|'swing'|'down'|'wave', t } */
      const pose = (p = {}) => {
        const crouch = p.crouch ?? 0;
        body.rotation.z = -1.05 * crouch; // the trunk forward, nearly flat on the straights
        hip.position.y = 0.95 - 0.22 * crouch;
        const k = Math.sin((p.stroke || 0) * Math.PI);
        const push = 0.5 * crouch * k;
        legL.rotation.x = p.foot === 'L' ? -push : 0.05;
        legR.rotation.x = p.foot === 'R' ? push : -0.05;
        legL.rotation.z = legR.rotation.z = 0.35 * crouch;
        if (p.arms === 'back') {
          armL.rotation.set(-0.35, 0, 2.3);
          armR.rotation.set(0.35, 0, 2.3);
        } else if (p.arms === 'swing') {
          const sw = Math.sin((p.t || 0) * 7);
          armL.rotation.set(-0.5 * sw - 0.3, 0, 1.2 * sw);
          armR.rotation.set(-0.5 * sw + 0.3, 0, -1.2 * sw);
        } else if (p.arms === 'wave') {
          armL.rotation.set(0, 0, 0.1);
          armR.rotation.set(2.6 + 0.2 * Math.sin((p.t || 0) * 5), 0, 0);
        } else {
          armL.rotation.set(-0.08, 0, 0);
          armR.rotation.set(0.08, 0, 0);
        }
      };
      pose({});
      return { group: root, pose, armR, dispose() {} };
    }
    /** put a figure on the oval facing along the track, leaning into the turn by lean degrees */
    S.put = (fig, phase, d, lean = 0) => {
      const [x, z, tx, tz, ix, iz] = at(phase, d);
      const yaw = Math.atan2(-tz, tx);
      const side = ix * Math.sin(yaw) + iz * Math.cos(yaw) > 0 ? 1 : -1;
      const turn = phase < 100 || (phase >= 200 && phase < 300);
      fig.group.position.set(x, 0.02, z);
      fig.group.rotation.set(turn ? (side * lean * Math.PI) / 180 : 0, yaw, 0);
      fig.inside = turn ? side : 0;
    };

    // ---------- the bowl ----------
    let world = null;
    function build() {
      const group = new Group();
      group.name = 'vgpSkateWorld';
      const B = Builder();
      // the snow round about, the infield, and the ground outside the stadium
      B.quad([-400, -0.06, -400], [400, -0.06, -400], [400, -0.06, 400], [-400, -0.06, 400], '#e8ecef');
      // the ice: both lanes, all the way round
      group.add(strip(-4.4, 4.4, 0.01, 0.01, '#bcd3df', 0, 400, 160));
      // the inner rink behind its snowbank, where the figure skaters practise
      B.box(0, 0, 0, 56, 0.015, 26, '#c5d9e3');
      for (const [x, z, sx, sz] of [[0, -13.6, 57, 0.8], [0, 13.6, 57, 0.8], [-28.4, 0, 0.8, 28], [28.4, 0, 0.8, 28]]) B.box(x, 0, z, sx, 0.45, sz, '#f4f6f8');
      group.add(B.mesh());
      // the low snowbanks: inside the inner lane, between the lanes (not on the crossing straight), outside the outer
      group.add(strip(-4.7, -4.3, 0.35, 0.35, '#f6f8fa', 0, 400, 160));
      group.add(strip(-0.2, 0.2, 0.3, 0.3, '#f6f8fa', 200, 500, 120));
      group.add(strip(4.3, 4.8, 0.4, 0.4, '#f6f8fa', 0, 400, 160));
      // a white finish line and a start line for each distance (painted across the ice)
      const F = Builder();
      for (const p of [0, 100, 200, 300]) {
        const a = at(p, -4.3), b = at(p, 4.3);
        F.quad([a[0] - 0.08, 0.03, a[1]], [a[0] + 0.08, 0.03, a[1]], [b[0] + 0.08, 0.03, b[1]], [b[0] - 0.08, 0.03, b[1]], p === 0 ? '#202020' : '#8a3030');
      }
      group.add(F.mesh());
      // the modelled stadium and town (SKATE-MODELS.md, sections 3 and 4), in the oval's own frame: add at (0, 0, 0)
      const venue = S.has('skTerraces', 'skCrowd', 'skRoofs', 'skBuilding');
      const town = venue && S.has('skCity');
      const glows = [];
      const lam = W.lambert();
      /** a part drawn lit by day and unlit and bright at dusk (lamps, lit windows) */
      const glow = (name, k) => {
        const m = solid(name, lam);
        m.userData.glow = { day: lam, dusk: new Basic({ vertexColors: true, color: new W.T.Color(k[0], k[1], k[2]), fog: false }) };
        glows.push(m);
        group.add(m);
      };
      if (venue) {
        for (const n of ['skTerraces', 'skRoofs', 'skBuilding', 'skRings', 'skLettering', 'skPavilion', 'skMasts', 'skLamps', 'skFlags']) if (SK.parts[n]) group.add(solid(n, lam));
        // the crowd's two sheets take the painted winter crowd, once to a bay
        group.add(solid('skCrowd', W.lambert({ map: W.texture(crowdSheet()) })));
        if (SK.parts.skCrowdRim) group.add(solid('skCrowdRim', W.lambert({ map: W.texture(rimSheet()), alphaTest: 0.5, side: 2 })));
        if (SK.parts.skMastLamps) glow('skMastLamps', [1.8, 1.7, 1.5]);
        if (SK.parts.skLampGlobes) glow('skLampGlobes', [1.9, 1.6, 1.1]);
      }
      if (town) {
        group.add(solid('skCity', lam));
        if (SK.parts.skCityWindows) group.add(solid('skCityWindows', lam));
        if (SK.parts.skCityLit) glow('skCityLit', [1.9, 1.5, 0.9]);
      }
      if (!venue) buildBowl(group);
      if (!town) buildTown(group);

      // the snowy hills behind (Holmenkollen's ridge), and others round the bowl
      const H = Builder();
      const hill = (cx, cz, r, h) => {
        const n = 10;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
          H.quad([cx + r * Math.cos(a0), 0, cz + r * Math.sin(a0)], [cx + r * Math.cos(a1), 0, cz + r * Math.sin(a1)], [cx, h, cz], [cx, h, cz], '#f0f2f4');
        }
      };
      hill(-160, -420, 260, 120);
      hill(140, -460, 300, 150);
      hill(420, 120, 260, 90);
      hill(-420, 200, 300, 110);
      hill(60, 420, 280, 95);
      group.add(H.mesh());
      const dispose = () => group.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.map?.dispose?.();
        o.material?.dispose?.();
        o.userData.glow?.dusk.dispose();
      });
      return { group, glows, venue, town, dispose, light: LIGHT.day, ...buildPeople(group) };
    }

    /** the box bowl, when the stadium's model file is missing: painted terraces, the roof, the front on Sofies gate */
    function buildBowl(group) {
      // the terraces: steep, packed, a painted crowd, with a concrete rim on top
      const crowd = crowdCanvas();
      group.add(strip(9, 34, 0.6, 15, null, 0, 400, 120, { map: crowd, rep: 12 }));
      group.add(strip(5.5, 9, 0.5, 0.6, '#d8d4cc', 0, 400, 120));
      group.add(strip(34, 36, 15, 15.5, '#bfb8ad', 0, 400, 120));
      // the main stand along the home straight, under a roof, and the flags along the rim
      const M = Builder();
      M.box(0, 15, -66, 110, 0.6, 14, '#8a8478');
      for (let x = -50; x <= 50; x += 10) M.box(x, 0, -72, 0.5, 15, 0.5, '#9b958a');
      const flagCols = ['#ba0c2f', '#ffffff', '#00205b', '#ba0c2f', '#006aa7', '#fecc02', '#ffffff', '#ba0c2f'];
      for (let p = 0, i = 0; p < 400; p += 20, i++) {
        const [x, z] = at(p, 36);
        M.box(x, 15.5, z, 0.12, 6, 0.12, '#dcdcdc');
        M.box(x + 0.6, 19.8, z, 1.2, 0.8, 0.05, flagCols[i % flagCols.length]);
      }
      group.add(M.mesh());
      // the outside: the functionalist front on Sofies gate, its arches, the queues
      const X = Builder();
      const fz = -82;
      X.box(0, 0, fz, 160, 13, 3, '#c9c2b4');
      for (let x = -72; x <= 72; x += 8) {
        X.box(x, 0, fz - 1.55, 5.2, 7.5, 0.2, '#3b3936'); // the dark of the arch
        X.box(x - 2.9, 0, fz - 1.7, 0.6, 9, 0.5, '#d7d0c2'); // the pier
      }
      X.box(0, 13, fz, 160, 0.7, 3.6, '#e0dad0');
      for (let x = -76, i = 0; x <= 76; x += 6, i++) {
        X.box(x, 13.7, fz, 0.1, 5, 0.1, '#e8e8e8');
        X.box(x + 0.55, 17.6, fz - 0.05, 1.1, 0.7, 0.04, flagCols[i % flagCols.length]);
      }
      // the gates, and long queues of bundled-up people
      for (const gx of [-24, 0, 24]) {
        X.box(gx, 0, fz - 1.8, 6, 8.5, 0.3, '#5a4a3a');
        for (let k = 0; k < 40; k++) {
          const qx = gx + Math.sin(k * 0.5) * 0.6 + (k % 2) * 0.5, qz = fz - 3 - k * 0.75;
          X.box(qx, 0, qz, 0.45, 1.55 + (k % 3) * 0.08, 0.4, ['#2b2a2c', '#3b3632', '#4d4136', '#24283a'][k % 4]);
        }
      }
      group.add(X.mesh());
    }

    /** the box town, when the town's model file is missing: the street, the tramlines, the bygårder across it */
    function buildTown(group) {
      const X = Builder();
      X.box(0, 0, -112, 260, 0.02, 30, '#d4d6d6');
      group.add(X.mesh());
      for (let i = 0; i < 9; i++) {
        const tone = ['#b8866a', '#c9b48e', '#a9735a', '#d1c09a', '#b49a7a'][i % 5];
        const front = picture(bygCanvas(tone), 26, 22);
        front.position.set(-104 + i * 26, 0, -128);
        group.add(front);
        const back = Builder();
        back.box(-104 + i * 26, 0, -140, 26, 22, 24, tone);
        back.box(-104 + i * 26, 22, -140, 26, 2.5, 24, '#eef0f2'); // snow on the roof
        group.add(back.mesh());
      }
    }

    /** the yaw that turns a figure's +x at (x, z) towards (tx, tz) */
    const facing = (x, z, tx, tz) => Math.atan2(-(tz - z), tx - x);
    /** the officials (modelled, or boxes), the pistol's smoke and the inner rink's skaters */
    function buildPeople(group) {
      const meta = SK.meta.skatePeople || {};
      const models = S.has('skStarter', 'skLapMan', 'skLapBoard', 'skBellMan', 'skBellArm') && !!meta.board;
      const lam = W.lambert();
      const boardCanvas = canvas(256, 160, () => {});
      // the lap-board man just past the finish line, inside the oval, and the bell man just before it: both face the
      // skaters coming down the home straight
      const [lx, lz] = at(3, -6.5), [bx, bz] = at(394, -6.5), [ax, az] = at(-30, 0);
      const lap = new Group(), bell = new Group(), starter = { group: new Group() };
      lap.position.set(lx, 0, lz);
      lap.rotation.y = facing(lx, lz, ax, az);
      bell.position.set(bx, 0, bz);
      bell.rotation.y = facing(bx, bz, ax, az);
      group.add(lap, bell, starter.group);
      let board, bellArm = null, bellMan = null;
      if (models) {
        lap.add(solid('skLapMan', lam));
        const tex = W.texture(boardCanvas);
        board = new Mesh(partGeo('skLapBoard'), W.lambert({ map: tex, side: 2 }));
        board.frustumCulled = false;
        board.userData.tex = tex;
        lap.add(board);
        bell.add(solid('skBellMan', lam));
        bellArm = new Group();
        bellArm.position.fromArray(meta.bellShoulder || [0, 1.385, 0.205]);
        bellArm.add(solid('skBellArm', lam));
        bell.add(bellArm);
        starter.group.add(solid('skStarter', lam));
        starter.muzzle = meta.muzzle || [0.115, 2.2, 0.3];
      } else {
        const lapMan = S.figure({ suit: '#3a3630', coat: '#3a3630', cap: '#2c2a26', boxes: true });
        lapMan.group.position.y = 0.35;
        lapMan.pose({ arms: 'down' });
        lapMan.armR.rotation.set(2.4, 0, 0);
        lap.add(lapMan.group);
        board = picture(boardCanvas, 1.5, 0.95);
        board.position.set(0.35, 2.2, 0);
        board.rotation.y = Math.PI / 2;
        lap.add(board);
        bellMan = S.figure({ suit: '#2e2a28', coat: '#2e2a28', boxes: true });
        bellMan.group.position.y = 0.35;
        bellMan.pose({ arms: 'down' });
        bell.add(bellMan.group);
        const st = S.figure({ suit: '#262626', coat: '#262626', boxes: true });
        st.group.position.y = 0.4;
        st.pose({ arms: 'down' });
        st.armR.rotation.set(2.9, 0, 0);
        starter.group.add(st.group);
        starter.muzzle = [0, 2.5, 0.24];
      }
      const smoke = [];
      const puffTex = W.texture(puffCanvas());
      for (let i = 0; i < 7; i++) {
        const g = new Geometry();
        g.setAttribute('position', new Attribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
        g.setAttribute('uv', new Attribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        const m = new Mesh(g, new Basic({ map: puffTex, transparent: true, opacity: 0, depthWrite: false, side: 2 }));
        m.frustumCulled = false;
        group.add(m);
        smoke.push(m);
      }
      const rink = [];
      for (let i = 0; i < 5; i++) {
        const f = S.figure({ suit: ['#7a2a3a', '#2a4a6a', '#5a5a2a', '#6a3a6a', '#2a5a4a'][i], cap: ['#e8e2d6', '#1c1c1c', '#a83228', '#1c1c1c', '#e8e2d6'][i], scale: 0.95 });
        f.pose({ arms: 'down' });
        group.add(f.group);
        rink.push({ f, r: 4 + i * 2.1, w: 0.25 + i * 0.05, a: i * 1.3 });
      }
      return { board, boardCanvas, starter, smoke, rink, bellMan, bellArm };
    }
    const LIGHT = {
      day: { dir: [0.4, 0.45, -0.8], sunColor: '#fff1dc', sunInt: 4.6, hemiSky: '#b3c6e0', hemiGround: '#e8e2d6', hemiInt: 1.4, top: '#7d9cc4', mid: '#b5c6da', horizon: '#e6e3da', fog: '#dfe2e4', bg: '#dfe2e4' },
      grey: { dir: [0.3, 0.6, -0.7], sunColor: '#e9e4dc', sunInt: 2.6, hemiSky: '#c2c8d0', hemiGround: '#dcd8d0', hemiInt: 1.8, top: '#9aa4b0', mid: '#bcc2c8', horizon: '#d6d6d2', fog: '#d4d6d6', bg: '#d4d6d6' },
      dusk: { dir: [-0.6, 0.08, -0.8], sunColor: '#ff9a5a', sunInt: 1.6, hemiSky: '#4b4a78', hemiGround: '#6a5a6a', hemiInt: 0.9, top: '#1d2548', mid: '#5a4a72', horizon: '#e0866a', fog: '#5a5068', bg: '#3a3550' },
    };

    S.enter = (opts = {}) => {
      if (S.active) S.light(opts.light);
      else {
        world = build();
        world.light = LIGHT[opts.light || 'day'];
        lamps(opts.light);
        W.enter(world);
        W.setFog(0.0012);
        camera.far = Math.max(camera.far, 3000);
        camera.updateProjectionMatrix();
        S.active = true;
        S.world = world;
      }
    };
    S.light = (name) => {
      if (!world || !name || !LIGHT[name]) return;
      world.light = LIGHT[name];
      lamps(name);
      W.swap?.(world);
    };
    /** the lamps, the floodlights and the lit windows: unlit and bright at dusk, plain parts by day */
    function lamps(name) {
      for (const m of world?.glows || []) m.material = name === 'dusk' ? m.userData.glow.dusk : m.userData.glow.day;
    }
    S.leave = () => {
      if (!S.active) return;
      S.active = false;
      clearExtras();
      W.leave();
      world = null;
      S.world = null;
      S.cam = null;
      cardOff();
      vgp.alpine?.film?.off?.();
      S.filmFull = false;
    };
    /** the lap-board: the last lap in seconds, and + or − against the gold schedule */
    S.lapBoard = (lap, diff) => {
      if (!world) return;
      const c = world.boardCanvas.getContext('2d');
      c.fillStyle = '#2b2620';
      c.fillRect(0, 0, 256, 160);
      c.fillStyle = '#1d2a22';
      c.fillRect(10, 10, 236, 140);
      c.fillStyle = '#f1efe6';
      c.font = 'bold 72px Georgia, serif';
      c.textAlign = 'center';
      c.fillText(lap == null ? '' : lap.toFixed(1), 128, 86);
      c.font = 'bold 44px Georgia, serif';
      c.fillStyle = diff == null ? '#f1efe6' : diff <= 0 ? '#bfe3a8' : '#f0b0a0';
      c.fillText(diff == null ? '' : `${diff <= 0 ? '−' : '+'}${Math.abs(diff).toFixed(1)}`, 128, 138);
      world.board.userData.tex.needsUpdate = true;
    };
    /** the starter by the start line for a race starting at phase p */
    S.starterAt = (p) => {
      if (!world) return;
      // outside the oval, a step behind the line, facing the pair across the ice
      const [x, z, , , ix, iz] = at(p - 2, 6.5);
      world.starter.group.position.set(x, 0, z);
      world.starter.group.rotation.y = facing(x, z, x + ix, z + iz);
    };
    /** the pistol: a puff of white smoke from the muzzle of the starter's raised pistol */
    S.puff = () => {
      if (!world) return;
      const g = world.starter.group;
      g.updateMatrixWorld(true);
      const mz = new W.T.Vector3().fromArray(world.starter.muzzle).applyMatrix4(g.matrixWorld);
      world.smoke.forEach((m, i) => {
        m.position.set(mz.x + (Math.random() - 0.5) * 0.12, mz.y + i * 0.03, mz.z + (Math.random() - 0.5) * 0.12);
        m.userData = { t: -i * 0.03, vx: (Math.random() - 0.5) * 0.5, vy: 0.3 + Math.random() * 0.35, vz: (Math.random() - 0.5) * 0.5 };
        m.material.opacity = 0.9;
        m.scale.setScalar(0.25);
      });
    };
    S.ringBell = () => {
      if (world) world.bellT = 1.6;
    };

    // ---------- the camera, and the bowl's own motion ----------
    S.shot = (o) => (S.cam = o);
    let extras = [], extrasOwned = [];
    const clearExtras = () => {
      for (const o of extras) {
        o.parent?.remove(o);
        o.traverse((m) => {
          m.geometry?.dispose?.();
          m.material?.map?.dispose?.();
          m.material?.dispose?.();
        });
      }
      for (const f of extrasOwned) f.dispose?.();
      extras = [];
      extrasOwned = [];
      rinkOn(true);
    };
    /** the inner rink's skaters, off the ice while the podium or the flame is up there */
    const rinkOn = (on) => world?.rink.forEach((k) => (k.f.group.visible = on));
    let clock = 0;
    vgp.beforeRender((dt) => {
      if (!S.active || !world) return;
      clock += dt;
      // the figure skaters on the inner rink
      for (const k of world.rink) {
        // anticlockwise too, as everyone on the ice
        k.a += k.w * dt;
        k.f.group.position.set(Math.cos(k.a) * k.r * 2, 0.02, -Math.sin(k.a) * k.r * 0.9);
        k.f.group.rotation.y = Math.atan2(0.9 * Math.cos(k.a), -2 * Math.sin(k.a));
        k.f.pose({ arms: 'down', crouch: 0.15, t: clock });
        k.f.armR?.rotation.set(1.3, 0, 0);
      }
      for (const m of world.smoke) {
        if (m.material.opacity <= 0) continue;
        const u = m.userData;
        u.t += dt;
        if (u.t < 0) continue;
        m.position.x += u.vx * dt;
        m.position.y += u.vy * dt;
        m.position.z += u.vz * dt;
        m.quaternion.copy(camera.quaternion);
        m.scale.setScalar(0.25 + u.t * 1.6);
        m.material.opacity = Math.max(0, 0.9 - u.t * 0.4);
      }
      // the bell: the arm swung forward and up, about 70°, and shaken
      const ringing = world.bellT > 0;
      if (ringing) world.bellT -= dt;
      if (world.bellArm) world.bellArm.rotation.z = ringing ? 1.22 + Math.sin(clock * 22) * 0.28 : 0;
      else if (world.bellMan) world.bellMan.armR.rotation.set(ringing ? 2.2 + Math.sin(clock * 22) * 0.5 : 0.08, 0, 0);
      for (const f of extras) f.userData.tick?.(dt, clock);
      const c = S.cam;
      if (c && !vgp.director?.busy) {
        camera.position.set(c.from[0], c.from[1], c.from[2]);
        camera.lookAt(c.look[0], c.look[1], c.look[2]);
        if (camera.fov !== (c.fov || 55)) {
          camera.fov = c.fov || 55;
          camera.updateProjectionMatrix();
        }
      }
      // (the film look itself runs in alpine.js, which reads S.filmFull)
    });
    // the broadcast cards and the race HUD (skate.js), in the 1952 newsreel style
    const css = document.createElement('style');
    css.textContent = `
.vgp-skt-card{position:fixed;left:50%;transform:translateX(-50%);z-index:60;pointer-events:none;color:#f3ead6;font-family:Georgia,'Times New Roman',serif;text-align:center;display:flex;flex-direction:column;gap:4px;text-shadow:0 2px 6px #000a}
.vgp-skt-card.low{bottom:9vh;background:#140f0acc;border:1px solid #c9b78f;padding:12px 26px}
.vgp-skt-card.side{left:4vw;top:50%;transform:translateY(-50%);text-align:left;max-width:min(34vw,360px);background:#140f0acc;border:1px solid #c9b78f;padding:12px 20px}
.vgp-skt-card.weather{top:50%;transform:translate(-50%,-50%);background:#1b150ee8;border:3px double #d9c69c;padding:26px 44px;min-width:min(520px,86vw);filter:sepia(.5)}
.vgp-skt-card.weather.side{left:4vw;transform:translateY(-50%);min-width:0;max-width:min(36vw,380px);padding:20px 28px;text-align:center}
.vgp-skt-card img{width:110px;height:110px;margin:0 auto 8px}
.vgp-skt-card small{letter-spacing:.2em;text-transform:uppercase;font-size:12px;opacity:.85}
.vgp-skt-card b{font-size:clamp(22px,4vw,34px)}
.vgp-skt-card i{opacity:.9}.vgp-skt-card span{font-size:18px}
.vgp-skt-card em{font-style:normal;font-size:clamp(30px,6vw,52px);font-weight:bold}
.vgp-skt-hud{position:fixed;inset:0;z-index:55;pointer-events:none;font-family:'Barlow Condensed',system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000c}
.vgp-skt-hud .top{position:absolute;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.vgp-skt-hud .clock{font-size:44px;font-weight:700;line-height:1}
.vgp-skt-hud .rec{font-size:15px;text-align:right;line-height:1.35;background:#0008;padding:6px 10px}
.vgp-skt-hud .bot{position:absolute;bottom:22px;left:50%;transform:translateX(-50%);display:flex;gap:18px;align-items:flex-end;background:#0007;padding:8px 14px}
.vgp-skt-hud .stride{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);width:min(640px,96vw);height:96px}
.vgp-skt-hud .stride .track{position:absolute;left:6%;right:6%;top:26px;height:2px;background:linear-gradient(90deg,#ffffff70,#ffffff18 30%,#ffffff18 70%,#ffffff70)}
.vgp-skt-hud .ring{position:absolute;top:27px;width:58px;height:58px;margin:-29px 0 0 -29px;border:3px solid #ffffffb0;border-radius:50%;background:#0006;display:grid;place-items:center;font-size:20px;font-weight:700;transition:background .12s,border-color .12s,transform .12s}
.vgp-skt-hud .ring.rL{left:6%}.vgp-skt-hud .ring.rR{left:94%}
.vgp-skt-hud .ring.due{border-color:#ffd34d;transform:scale(1.08)}
.vgp-skt-hud .ring.perfect{background:#4fc46acc;border-color:#c8ffd0;transform:scale(1.18)}.vgp-skt-hud .ring.good{background:#d9b23acc;border-color:#ffeaa0}.vgp-skt-hud .ring.miss{background:#d0503fcc;border-color:#ffb0a0}
.vgp-skt-hud .ring em{position:absolute;bottom:64px;left:50%;transform:translateX(-50%);font-style:normal;font-size:22px;white-space:nowrap;letter-spacing:.04em}
.vgp-skt-hud .ring em.perfect{color:#9cf5ac}.vgp-skt-hud .ring em.good{color:#ffe07a}.vgp-skt-hud .ring em.miss{color:#ff9a8a}
.vgp-skt-hud .mk{position:absolute;top:27px;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:#ffd34d;box-shadow:0 0 8px #ffd34daa,inset 0 0 0 2px #fff8}
.vgp-skt-hud .mk.fast{background:#ff9d3d;box-shadow:0 0 10px #ff9d3dcc,inset 0 0 0 2px #fff8}
.vgp-skt-hud .mk.gone{background:#d0503f;box-shadow:none}
.vgp-skt-hud .stride .bot{position:absolute;bottom:0;padding:6px 14px}
.vgp-skt-hud .bar{width:130px;height:10px;background:#fff3;position:relative}.vgp-skt-hud .bar i{position:absolute;inset:0 auto 0 0;background:#7fc0ff}
.vgp-skt-hud .lab{font-size:12px;opacity:.8;text-transform:uppercase;letter-spacing:.08em}
.vgp-skt-hud .msg{position:absolute;top:32%;left:50%;transform:translateX(-50%);font-size:34px;font-weight:700;text-align:center}
.vgp-skt-hud .help{position:absolute;bottom:134px;left:50%;transform:translateX(-50%);font-size:15px;opacity:.9;text-align:center;white-space:nowrap}`;
    document.head.append(css);

    // ---------- the broadcast: shots and cards ----------
    let skipT = null, skipFlag = false;
    const wait = (s) => new Promise((res) => {
      const end = performance.now() + s * 1000;
      const tick = () => (skipFlag || performance.now() >= end || !S.active ? res() : requestAnimationFrame(tick));
      tick();
    });
    /** move the camera from one place to another over the shot */
    async function move(a, b, seconds) {
      const t0 = performance.now();
      return new Promise((res) => {
        const tick = () => {
          const u = Math.min(1, (performance.now() - t0) / (seconds * 1000));
          const e = u * u * (3 - 2 * u);
          const L = (x, y) => x.map((v, i) => v + (y[i] - v) * e);
          S.cam = { from: L(a.from, b.from), look: L(a.look, b.look), fov: (a.fov || 55) + ((b.fov || a.fov || 55) - (a.fov || 55)) * e };
          if (u >= 1 || skipFlag || !S.active) res();
          else requestAnimationFrame(tick);
        };
        tick();
      });
    }
    let card = null;
    function cardOff() {
      card?.remove();
      card = null;
    }
    function caption(html, cls = '') {
      cardOff();
      card = el('div', `vgp-skt-card ${cls}`);
      card.innerHTML = html;
      document.body.append(card);
      return card;
    }
    const skipper = () => {
      skipFlag = false;
      const unlock = vgp.lockInput(); // the game's own keys rest while the broadcast runs
      const key = (e) => {
        if (['Space', 'Enter', 'Escape'].includes(e.code)) skipFlag = true;
      };
      window.addEventListener('keydown', key, true);
      const tap = () => (skipFlag = true);
      window.addEventListener('pointerdown', tap, true);
      skipT = () => {
        skipT = null;
        unlock?.();
        window.removeEventListener('keydown', key, true);
        window.removeEventListener('pointerdown', tap, true);
      };
    };
    const DAYS = {
      500: { date: { en: 'Saturday 16 February 1952', nb: 'Lørdag 16. februar 1952' }, weather: { en: 'Crisp, sunny winter morning', nb: 'Klar, solrik vintermorgen' }, temp: '−6 °C', light: 'day' },
      5000: { date: { en: 'Sunday 17 February 1952', nb: 'Søndag 17. februar 1952' }, weather: { en: 'Bright, clear winter afternoon', nb: 'Lys og klar vinterettermiddag' }, temp: '−4 °C', light: 'day' },
      1500: { date: { en: 'Monday 18 February 1952', nb: 'Mandag 18. februar 1952' }, weather: { en: 'Crisp, partly sunny afternoon', nb: 'Klar, delvis solrik ettermiddag' }, temp: '−3 °C', light: 'day' },
      10000: { date: { en: 'Tuesday 19 February 1952', nb: 'Tirsdag 19. februar 1952' }, weather: { en: 'Milder, sun and cloud: soft ice for the later pairs', nb: 'Mildere, sol og skyer: bløt is for de siste parene' }, temp: '+1 °C', light: 'grey' },
    };
    S.DAYS = DAYS;
    const T = vgp.t;
    /** The pre-race broadcast: the outside, the weather card, the inside. Space or a tap skips. */
    S.intro = async ({ D, event }) => {
      const day = DAYS[D];
      await S.models();
      S.enter({ light: day.light });
      S.filmFull = true;
      skipper();
      caption(`<small>${T({ en: 'The VI Olympic Winter Games', nb: 'De VI. Olympiske Vinterleker' })}</small><b>Bislett stadion</b><i>Sofies gate · Bislettgata, Oslo</i>`, 'low');
      // the walk up the street to the corner building, its rings and its lettering (the box bowl: the front on Sofies gate)
      if (world.venue) {
        const o = SK.meta.skateVenue?.outsideShot || { from: [139, 3.6, -27], look: [118.5, 6.4, 2], fov: 50 };
        await move(o, { from: [134, 3.4, -12], look: [118.5, 7.2, 0], fov: 44 }, 6);
      } else await move({ from: [-40, 3, -122], look: [-10, 9, -82], fov: 50 }, { from: [20, 4, -118], look: [6, 10, -82], fov: 46 }, 6);
      if (!skipFlag) {
        caption(`<img src="${EMBLEM}" alt=""><small>${T({ en: 'Speed skating · men', nb: 'Skøyter · menn' })}</small><b>${event}</b><span>Bislett stadion, Oslo</span><span>${T(day.date)}</span><span>${T(day.weather)}</span><em>${day.temp}</em>`, 'weather');
        await wait(5);
      }
      if (!skipFlag) {
        caption(`<b>${T({ en: 'A full house at Bislett', nb: 'Fullt hus på Bislett' })}</b><i>${T({ en: 'Natural ice, 400 m, two lanes', nb: 'Natur-is, 400 m, to baner' })}</i>`, 'low');
        // (it ends in front of the roofed stand's roof, not in it)
        await move({ from: [-95, 22, -50], look: [0, 0, 0], fov: 55 }, { from: [-30, 25, -40], look: [30, 0, 10], fov: 50 }, 6);
      }
      skipT?.();
      cardOff();
      S.filmFull = false;
    };

    /** The medal ceremony on the infield: a wooden podium, Princess Ragnhild, three flags rising. Ties share a step. */
    S.ceremony = async ({ title, podium, era = 1952 }) => {
      await S.models();
      if (!S.active) S.enter({});
      clearExtras();
      rinkOn(false);
      S.filmFull = true;
      skipper();
      const g = new Group();
      const pm = SK.meta.skatePeople || {};
      const model = S.has('skPodium', 'skFlagPole', 'skFlagCloth', 'skPrincess') && pm.podium;
      // the podium faces +z (the camera's side); the second's step is to the winner's right (−x), the third's to his left.
      // step[k] = [x, top, z] in the ceremony's group
      let step;
      if (model) {
        const pod = solid('skPodium');
        pod.rotation.y = -Math.PI / 2;
        g.add(pod);
        step = {};
        for (const k of [1, 2, 3]) {
          const [x, y, z] = pm.podium.steps[k];
          step[k] = [-z, y, x];
        }
      } else {
        const B = Builder();
        step = { 1: [0, 1.0, 0], 2: [-2.2, 0.7, 0], 3: [2.2, 0.45, 0] };
        for (const k of [1, 2, 3]) B.box(step[k][0], 0, 0, 2.2, step[k][1], 1.6, '#8a5a32');
        for (const k of [1, 2, 3]) B.box(step[k][0], step[k][1], 0.81, 0.5, 0.01, 0.02, '#d8c8a0');
        g.add(B.mesh());
      }
      g.position.set(-14, 0.02, 0);
      // the medallists: by place, two side by side on a shared step
      const byPlace = { 1: [], 2: [], 3: [] };
      for (const p of podium) if (byPlace[p.place]) byPlace[p.place].push(p);
      const flags = [];
      const poleX = { 1: 0, 2: -3.4, 3: 3.4 };
      const fp = pm.flagPole || { top: 8.75, cloth: [1.8, 1.2] };
      for (const k of [1, 2, 3]) {
        const list = byPlace[k];
        list.forEach((p, i) => {
          const f = S.figure({ suit: p.player ? '#7a1e2a' : '#2a3550', cap: p.player ? '#1a1a1a' : '#d8d8d8' });
          const spread = list.length > 1 ? (i - (list.length - 1) / 2) * (model ? 0.76 : 0.75) : 0;
          f.group.position.set(step[k][0] + spread, step[k][1], step[k][2]);
          f.group.rotation.y = -Math.PI / 2;
          f.pose({ arms: 'down' });
          g.add(f.group);
          extrasOwned.push(f);
          if (i === 0 || p.nation !== list[0].nation) {
            // a pole for each flag behind the podium; the cloth flies from it towards −x and faces the camera
            const n = flags.filter((q) => q.k === k).length;
            const x = poleX[k] + n * (k === 2 ? -2.2 : 2.2);
            const tex = W.texture(vgp.nations.flag(p.nation, era, 192));
            let fl;
            if (model) {
              const pole = solid('skFlagPole');
              pole.position.set(x, 0, -4);
              g.add(pole);
              // the cloth's u runs from the pole outwards and it faces +x, which shows the picture the wrong way round
              // on that face (the hoist away from the pole): turned round here, it reads right from the camera's side
              tex.repeat.x = -1;
              tex.offset.x = 1;
              fl = new Mesh(partGeo('skFlagCloth'), new Basic({ map: tex, side: 2, vertexColors: true }));
              fl.frustumCulled = false;
              fl.rotation.y = -Math.PI / 2;
              fl.position.set(x, 2.4, -3.95);
            } else {
              fl = picture(vgp.nations.flag(p.nation, era, 192), 1.8, 1.2, { fog: false });
              fl.position.set(x + 0.95, 1, -4);
              tex.dispose();
            }
            g.add(fl);
            flags.push({ fl, k, top: model ? (k === 1 ? fp.top : fp.top - 0.5) : k === 1 ? 7.7 : 7.2 });
          }
        });
      }
      if (!model) for (const x of [-3, 0, 3]) {
        const B = Builder();
        B.box(x, 0, -4, 0.14, 9, 0.14, '#d8d2c4');
        g.add(B.mesh());
      }
      // Princess Ragnhild, in a long coat and a fur hat, beside the podium, turned to it and to the camera
      if (model) {
        const pr = solid('skPrincess');
        // (on the second's side, the far side from the cameras, so she does not stand in front of the podium)
        pr.position.set(-3.6, 0, 1.3);
        pr.rotation.y = facing(-3.6, 1.3, 0, 3);
        g.add(pr);
      } else {
        const princess = S.figure({ suit: '#2a2f45', coat: '#2a2f45', cap: '#6a5a48', legs: '#2a2f45', boxes: true });
        princess.group.position.set(-3.6, 0.02, 1.3);
        princess.group.rotation.y = facing(-3.6, 1.3, 0, 3);
        princess.pose({ arms: 'down' });
        g.add(princess.group);
      }
      g.userData.tick = (dt) => {
        for (const f of flags) if (f.fl.position.y < f.top) f.fl.position.y = Math.min(f.top, f.fl.position.y + dt * 0.55);
      };
      S.world.group.add(g);
      extras.push(g);
      const names = (k) => byPlace[k].map((p) => `${p.name} (${vgp.nations.name(p.nation, era)})`).join(' · ');
      const tie = Object.values(byPlace).some((l) => l.length > 1);
      caption(`<small>${title}</small><b>${T({ en: 'Medal ceremony at Bislett', nb: 'Premieutdeling på Bislett' })}</b><i>${T({ en: 'H.R.H. Princess Ragnhild presents the medals', nb: 'H.K.H. Prinsesse Ragnhild deler ut medaljene' })}</i>`, 'low');
      await move({ from: [10, 4, 14], look: [-14, 2, 0], fov: 46 }, { from: [2, 3, 8], look: [-14, 2.5, -1], fov: 40 }, 5);
      if (!skipFlag) {
        caption(`<span>🥇 ${names(1)}</span><span>🥈 ${names(2)}</span><span>🥉 ${names(3)}</span>${tie ? `<i>${T({ en: 'Equal to the tenth: they share the step', nb: 'Likt på tidelen: de deler trinnet' })}</i>` : ''}`, 'side');
        // the card on the left, the podium and the rising flags to the right of it
        await move({ from: [2, 3, 8], look: [-16.5, 2.8, 1], fov: 46 }, { from: [-2, 2.5, 5], look: [-16, 4.6, -1], fov: 54 }, 7);
      }
      skipT?.();
      cardOff();
      S.filmFull = false;
    };

    /** The closing of the Oslo 1952 Games at Bislett, 25 February 1952: dusk, the flame, the emblem. */
    S.closing = async ({ lines = [] } = {}) => {
      await S.models();
      if (!S.active) S.enter({ light: 'dusk' });
      else S.light('dusk');
      clearExtras();
      rinkOn(false);
      S.filmFull = true;
      skipper();
      const g = new Group();
      // the flame on its tower at the end of the bowl, between the ice and the crowd
      const fa = SK.meta.skateVenue?.flameAt || [-86, 0, 0];
      const pm = SK.meta.skatePeople?.flame || { at: [0, 12.4, 0], sheet: { cols: 8, rows: 8, frames: 64, fps: 12 } };
      const flame = [];
      let flick = null;
      if (S.has('skFlameTower', 'skFlame')) {
        const tower = solid('skFlameTower');
        tower.position.fromArray(fa);
        g.add(tower);
        const top = vadd(fa, pm.at);
        // the filmed flame (the owner's film, as a flipbook) only when switched on; the modelled one otherwise
        let card = null;
        if (S.filmedFlame && S.has('skFlameCard')) {
          const img = new Image();
          img.src = `./${pm.sheet?.file || 'assets/oslo1952-flame.webp'}`;
          const ok = await new Promise((res) => {
            img.onload = () => res(true);
            img.onerror = () => res(false);
          });
          if (ok) {
            const tex = new CanvasTexture(img);
            tex.colorSpace = 'srgb';
            tex.repeat.set(1 / (pm.sheet?.cols || 8), 1 / (pm.sheet?.rows || 8));
            card = new Mesh(partGeo('skFlameCard'), new Basic({ map: tex, transparent: true, blending: 2, depthWrite: false, side: 2, fog: false, toneMapped: false }));
            card.frustumCulled = false;
            card.position.fromArray(top);
            g.add(card);
            const sh = { cols: 8, rows: 8, frames: 64, fps: 12, ...(pm.sheet || {}) };
            flick = (t) => {
              const i = Math.floor(t * sh.fps) % sh.frames;
              tex.offset.set((i % sh.cols) / sh.cols, 1 - (Math.floor(i / sh.cols) + 1) / sh.rows);
            };
          }
        }
        if (!card) {
          const f = new Mesh(partGeo('skFlame'), new Basic({ vertexColors: true, fog: false, toneMapped: false }));
          f.frustumCulled = false;
          f.position.fromArray(top);
          g.add(f);
          flick = (t) => {
            f.scale.set(1 + 0.05 * Math.sin(t * 9.1), 1 + 0.1 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 17.9), 1 + 0.05 * Math.cos(t * 8.3));
            f.rotation.y = 0.15 * Math.sin(t * 2.1);
          };
        }
      } else {
        const B = Builder();
        B.box(fa[0], 0, fa[2], 3, 14, 3, '#b8b0a2');
        B.box(fa[0], 14, fa[2], 4.2, 0.8, 4.2, '#6a625a');
        g.add(B.mesh());
        for (let i = 0; i < 5; i++) {
          const m = new Mesh(part(1, 1, 1, '#ffffff').geometry, new Basic({ color: i % 2 ? '#ffb040' : '#ff6a20', transparent: true, opacity: 0.85, fog: false }));
          m.position.set(fa[0] + (Math.random() - 0.5), 14.8, fa[2] + (Math.random() - 0.5));
          m.frustumCulled = false;
          g.add(m);
          flame.push(m);
        }
        flick = (t) => flame.forEach((m, i) => {
          const k = 1.2 + 0.5 * Math.sin(t * (7 + i) + i * 2);
          m.scale.set(1.3 * k, 2.2 * k * (1 - i * 0.12), 1.3 * k);
          m.position.y = 14.8 + i * 0.35;
        });
      }
      // the emblem on a great board over the roofed stand's front edge, and the flag of Norway beside it
      const img = new Image();
      img.src = EMBLEM;
      await new Promise((res) => {
        img.onload = img.onerror = res;
      });
      const em = canvas(512, 512, (c) => img.naturalWidth && c.drawImage(img, 0, 0, 512, 512));
      const emblem = picture(em, 12, 12, { transparent: true, fog: false });
      emblem.position.set(0, 16.5, -45);
      g.add(emblem);
      const nor = picture(vgp.nations.flag('NOR', 1952, 256), 9, 6, { fog: false });
      nor.position.set(-16, 19, -45);
      g.add(nor);
      g.userData.tick = (dt, t) => flick?.(t);
      S.world.group.add(g);
      extras.push(g);
      caption(`<img src="${EMBLEM}" alt=""><small>${T({ en: '25 February 1952 · Bislett stadion', nb: '25. februar 1952 · Bislett stadion' })}</small><b>${T({ en: 'The closing of the VI Olympic Winter Games', nb: 'Avslutningen av De VI. Olympiske Vinterleker' })}</b>${lines.map((l) => `<i>${l}</i>`).join('')}`, 'weather side');
      // the card on the left, the flame tower in the right half of the picture
      // (it ends 55 m from the tower, which stands at three quarters of the width)
      await move({ from: [60, 12, 30], look: [-94, 16, 39], fov: 50 }, { from: [-30, 8, 18], look: [-90, 15, 14], fov: 40 }, 7);
      if (!skipFlag) await move({ from: [-30, 8, 18], look: [-20, 16, -45], fov: 50 }, { from: [0, 6, 10], look: [0, 22.5, -45], fov: 44 }, 6);
      skipT?.();
      cardOff();
      S.filmFull = false;
    };
  });
})();
