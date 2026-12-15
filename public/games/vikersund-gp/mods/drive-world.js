// Vikersund GP mods: what is drawn on the drive to Bislett. See vikersund-gp/DRIVE.md, sections 7.3, 7.4 and 10.
//
// The streets of the route (drive-town.js) with their banks, ice, sand, rails and cobbles; the fronts of the houses,
// lamps, trees and the landmarks in the order they pass; the finish; and the court's limousine. Everything has a
// stand-in made of plain shapes; the modelled parts of section 10 replace them when their files are there
// (assets/models/drive-*.vgm), `?models=0` keeps the stand-ins. The jumping world is hidden and given back through
// the alpine world's `enter` and `leave` (alpine-world.js), which also lends the three.js classes.
//
// The road's plane is drive-town.js's: x east, z south; y is the height above the sea. 1 unit is 1 metre.
//
//   vgp.driveWorld.build(town, { era })  -> a street: { group, fog, light, car, update(dt, run, cam), dispose }
//   vgp.driveWorld.car()                  -> the limousine: { group, set(carState, dt), dispose }
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const Town = globalThis.DriveTown;
  const Phys = globalThis.DrivePhysics;
  if (!Town || !Phys) return;
  const useModels = new URLSearchParams(location.search).get('models') !== '0';
  const FILES = ['drive-cars', 'drive-town', 'drive-landmarks', 'drive-people'];
  const SKATE = ['skate-venue', 'skate-people'];
  const RAD = Math.PI / 180;
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

  const D = (vgp.driveWorld = { ready: false, meta: {} });

  // a small random from a seed, so the town is the same every time
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  vgp.ready(() => {
    const W = vgp.alpineWorld;
    if (!W?.T) return;
    const { Mesh, Geometry, Attribute, Lambert, Basic, Group } = W.T;
    const lin = W.lin;

    // ---------- the model files: read when there, stand-ins when not ----------
    const loaded = {};
    let loading = null;
    D.models = (fresh = false) => {
      if (loading && !fresh) return loading;
      if (fresh) for (const k of Object.keys(loaded)) delete loaded[k];
      loading = Promise.all(
        FILES.concat(SKATE).map(async (f) => {
          if (!useModels || !vgp.modelFile) return;
          try {
            const file = await vgp.modelFile.load(`./assets/models/${f}.vgm${fresh ? `?t=${Date.now()}` : ''}`);
            Object.assign(loaded, file.parts);
            Object.assign(D.meta, file.meta || {});
          } catch (err) {
            if (!/not a model file|404/.test(String(err?.message))) console.warn(`[vgp] ${f}.vgm could not be read, stand-ins instead`, err);
          }
        }),
      ).then(() => {
        D.ready = true;
      });
      return loading;
    };
    // the second town's kit (drive-town-b.vgm and its pictures, vikersund-gp/models/DRIVE-TOWN-B.md): read only when
    // that town is chosen; its parts apart from the first kit's
    const loadedB = {};
    let loadingB = null;
    D.townB = () => {
      if (loadingB) return loadingB;
      loadingB = (async () => {
        if (!useModels || !vgp.modelFile) return false;
        try {
          const file = await vgp.modelFile.load('./assets/models/drive-town-b.vgm');
          const M = file.meta?.driveTownB;
          if (!M) return false;
          const pics = {};
          await Promise.all(
            Object.entries(M.pictures || {}).map(
              ([k, p]) =>
                new Promise((done) => {
                  const img = new Image();
                  img.onload = () => {
                    const tx = new W.T.CanvasTexture(img);
                    tx.colorSpace = 'srgb';
                    tx.anisotropy = 8;
                    tx.wrapS = tx.wrapT = p.wrap === 'repeat' ? 1000 : 1001; // RepeatWrapping, ClampToEdgeWrapping
                    tx.needsUpdate = true;
                    pics[k] = tx;
                    done();
                  };
                  img.onerror = () => done();
                  img.src = `./${p.file}`;
                }),
            ),
          );
          Object.assign(loadedB, file.parts);
          D.metaB = M;
          D.picsB = pics;
          return true;
        } catch (err) {
          console.warn('[vgp] drive-town-b.vgm could not be read: the first town instead', err);
          loadingB = null;
          return false;
        }
      })();
      return loadingB;
    };
    D.partB = (name) => {
      const pt = loadedB[name] || null;
      if (pt && !nameOf.has(pt)) nameOf.set(pt, name);
      return pt;
    };
    // the traffic's second kit (drive-cars-b.vgm, vikersund-gp/models/DRIVE-CARS-B.md): read only when New vehicles is
    // chosen; its parts apart from the other kits'. false when it cannot be read: the first kit's traffic then
    const loadedC = {};
    let loadingC = null;
    D.carsB = () => {
      if (loadingC) return loadingC;
      loadingC = (async () => {
        if (!useModels || !vgp.modelFile) return false;
        try {
          const file = await vgp.modelFile.load('./assets/models/drive-cars-b.vgm');
          const M = file.meta?.driveCarsB;
          if (!M?.vehicles) return false;
          Object.assign(loadedC, file.parts);
          D.metaCarsB = M;
          // the traffic's own figures (drive-traffic.js KIT_B, for Node) against the meta's boxes
          const KB = globalThis.DriveTraffic?.KIT_B || {};
          for (const [n, E] of Object.entries(M.vehicles)) {
            const k = KB[n], L = E.box[1][0] - E.box[0][0], Wd = E.box[1][2] - E.box[0][2];
            if (!k || Math.abs(k.len - L) > 0.01 || Math.abs(k.wid - Wd) > 0.01) console.warn(`[vgp] drive-traffic.js KIT_B.${n} is not the meta's box (${L.toFixed(3)} × ${Wd.toFixed(3)})`);
          }
          return true;
        } catch (err) {
          if (!/not a model file|404/.test(String(err?.message))) console.warn('[vgp] drive-cars-b.vgm could not be read: the first kit\'s traffic instead', err);
          loadingC = null;
          return false;
        }
      })();
      return loadingC;
    };
    D.partC = (name) => loadedC[name] || null;
    D.has = (name) => !!loaded[name];
    /**
     * Every point of the placed landmarks' models above their ground (their corners, and along their edges every 1.5 m),
     * in the world, with each landmark's bounds: the landmarks' outlines keep only what stands at the street (the
     * hospital's wall and lodge, not its pavilion behind), and no house may hold one of these points (DRIVE.md 10.6)
     */
    D.landmarkPoints = (LM) => {
      const out = [];
      for (const p of LM?.list || []) {
        const pt = D.part(p.part);
        if (!pt) continue;
        const P = pt.position, I = pt.index, sp = Math.sin(p.phi), cp = Math.cos(p.phi);
        const w = (i) => {
          const lx = p.mirror ? -P[i * 3] : P[i * 3], lz = P[i * 3 + 2];
          return [p.x + lx * sp + lz * cp, p.z - lx * cp + lz * sp];
        };
        const pts = [];
        for (let i = 0; i < P.length / 3; i++) if (P[i * 3 + 1] > 0.5) pts.push(w(i));
        if (I)
          for (let t = 0; t < I.length; t += 3)
            for (const [a, b] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) {
              if (P[a * 3 + 1] <= 0.5 && P[b * 3 + 1] <= 0.5) continue;
              const A = w(a), B = w(b), n = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 1.5);
              for (let k = 1; k < n; k++) pts.push([A[0] + ((B[0] - A[0]) * k) / n, A[1] + ((B[1] - A[1]) * k) / n]);
            }
        if (!pts.length) continue;
        const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
        out.push({ part: p.part, pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
      }
      return out;
    };
    const nameOf = new WeakMap();
    D.part = (name) => {
      const pt = loaded[name] || null;
      if (pt && !nameOf.has(pt)) nameOf.set(pt, name);
      return pt;
    };

    // ---------- the plan: what the street put where (vikersund-gp/drive/stills.mjs draws it, check.mjs checks it) ----------
    // every part and box a tagged builder takes: its footprint (four corners on the ground) and heights
    let plan = null;
    const boundsOf = new WeakMap();
    const ptBounds = (pt) => {
      let b = boundsOf.get(pt);
      if (!b) {
        const P = pt.position;
        b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
        for (let i = 0; i < P.length; i += 3) {
          b[0] = Math.min(b[0], P[i]);
          b[1] = Math.max(b[1], P[i]);
          b[2] = Math.min(b[2], P[i + 2]);
          b[3] = Math.max(b[3], P[i + 2]);
          b[4] = Math.min(b[4], P[i + 1]);
          b[5] = Math.max(b[5], P[i + 1]);
        }
        boundsOf.set(pt, b);
      }
      return b;
    };

    const ONE = [1, 1, 1];
    // ---------- a builder of plain shapes, merged, with colours (and uv where a picture goes on) ----------
    function builder(tag = '') {
      const pos = [], nrm = [], col = [], uv = [], idx = [];
      const vert = (p, n, c, t) => {
        pos.push(p[0], p[1], p[2]);
        nrm.push(n[0], n[1], n[2]);
        col.push(c[0], c[1], c[2]);
        uv.push(t ? t[0] : 0, t ? t[1] : 0);
        return pos.length / 3 - 1;
      };
      const B = {
        /** a flat four-cornered face a b c d (anticlockwise seen from its front) */
        quad(a, b, c, d, colr, uvs) {
          const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
          const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          const l = Math.hypot(n[0], n[1], n[2]) || 1;
          const nn = [n[0] / l, n[1] / l, n[2] / l];
          const per = Array.isArray(colr[0]); // a colour for each corner
          const i = [a, b, c, d].map((p, k) => vert(p, nn, per ? colr[k] : colr, uvs && uvs[k]));
          idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
          return B;
        },
        /**
         * A box standing on (x, y, z), turned by psi in the road's plane (its +x along psi), `l` along, `w` across,
         * `h` high. Corners in the box's own frame from (x0, z0) to (x1, z1). uv in metres / (ux, uy) on the sides.
         */
        box(x, y, z, psi, x0, x1, z0, z1, y0, y1, colr, top = colr, ux = 0, uy = 0) {
          const c = Math.cos(psi), s = Math.sin(psi);
          const P = (a, b, h) => [x + a * c - b * s, y + h, z + a * s + b * c];
          if (tag && plan) plan.items.push({ tag, name: 'box', poly: [P(x0, z0, 0), P(x1, z0, 0), P(x1, z1, 0), P(x0, z1, 0)].map((q) => [q[0], q[2]]), y0: y + y0, y1: y + y1 });
          const sideUv = (len, h0, h1) => (ux ? [[0, h0 / uy], [len / ux, h0 / uy], [len / ux, h1 / uy], [0, h1 / uy]] : null);
          const L = x1 - x0, Wd = z1 - z0;
          // the four sides, each anticlockwise from outside
          B.quad(P(x1, z0, y0), P(x0, z0, y0), P(x0, z0, y1), P(x1, z0, y1), colr, sideUv(L, y0, y1)); // −z side
          B.quad(P(x0, z1, y0), P(x1, z1, y0), P(x1, z1, y1), P(x0, z1, y1), colr, sideUv(L, y0, y1)); // +z side
          B.quad(P(x1, z1, y0), P(x1, z0, y0), P(x1, z0, y1), P(x1, z1, y1), colr, sideUv(Wd, y0, y1)); // +x end
          B.quad(P(x0, z0, y0), P(x0, z1, y0), P(x0, z1, y1), P(x0, z0, y1), colr, sideUv(Wd, y0, y1)); // −x end
          B.quad(P(x0, z1, y1), P(x1, z1, y1), P(x1, z0, y1), P(x0, z0, y1), top); // top
          return B;
        },
        /** an upright tube from y0 to y1 at (x, z), radius r0 to r1 */
        tube(x, y, z, y0, y1, r0, r1, colr, sides = 6) {
          for (let i = 0; i < sides; i++) {
            const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
            const p = (a, r, h) => [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r];
            B.quad(p(a1, r0, y0), p(a0, r0, y0), p(a0, r1, y1), p(a1, r1, y1), colr);
            if (r1 > 0) B.quad(p(a1, r1, y1), p(a0, r1, y1), [x, y + y1, z], [x, y + y1, z], colr);
          }
          return B;
        },
        /**
         * A modelled part merged in: its +z heads along phi in the road's plane (as psi: atan2 of z over x), its +x
         * along phi − 90°; `mirror` turns its x over. Zones tinted: paint and second are linear [r, g, b].
         */
        part(pt, x, y, z, phi, paint = ONE, second = ONE, mirror = false) {
          const P = pt.position, N = pt.normal, Cc = pt.colour, Z = pt.zone, I = pt.index, U = pt.uv;
          const sp = Math.sin(phi), cp = Math.cos(phi);
          if (tag && plan) {
            const b = ptBounds(pt);
            const w = (lx, lz) => [x + (mirror ? -lx : lx) * sp + lz * cp, z - (mirror ? -lx : lx) * cp + lz * sp];
            plan.items.push({ tag, name: nameOf.get(pt) || 'part', poly: [w(b[0], b[2]), w(b[1], b[2]), w(b[1], b[3]), w(b[0], b[3])], y0: y + b[4], y1: y + b[5], x, z, phi });
          }
          const n = P.length / 3, base = pos.length / 3;
          for (let i = 0; i < n; i++) {
            const lx = mirror ? -P[i * 3] : P[i * 3], lz = P[i * 3 + 2];
            pos.push(x + lx * sp + lz * cp, y + P[i * 3 + 1], z - lx * cp + lz * sp);
            if (N) {
              const nx = mirror ? -N[i * 3] : N[i * 3], nz = N[i * 3 + 2];
              nrm.push(nx * sp + nz * cp, N[i * 3 + 1], -nx * cp + nz * sp);
            } else nrm.push(0, 1, 0);
            const k = Z[i] === 0 ? paint : Z[i] === 2 ? second : ONE;
            col.push(Cc[i * 3] * k[0], Cc[i * 3 + 1] * k[1], Cc[i * 3 + 2] * k[2]);
            uv.push(U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0);
          }
          for (let k = 0; k < I.length; k += 3) {
            if (mirror) idx.push(base + I[k], base + I[k + 2], base + I[k + 1]);
            else idx.push(base + I[k], base + I[k + 1], base + I[k + 2]);
          }
          return B;
        },
        size: () => pos.length / 3,
        geometry() {
          const g = new Geometry();
          const n = pos.length / 3;
          g.setAttribute('position', new Attribute(new Float32Array(pos), 3));
          g.setAttribute('normal', new Attribute(new Float32Array(nrm), 3));
          g.setAttribute('color', new Attribute(new Float32Array(col), 3));
          g.setAttribute('uv', new Attribute(new Float32Array(uv), 2));
          g.setIndex(new Attribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
          g.computeBoundingSphere();
          g.name = tag;
          return g;
        },
      };
      return B;
    }

    // ---------- pictures painted by the code ----------
    function paint(w, h, draw) {
      const cv = W.canvas(w, h);
      draw(cv.getContext('2d'), w, h);
      return cv;
    }
    /** four advertisements painted on fire walls, faded into the plaster, in a 2 by 2 atlas (u 0/0.5, v 0/0.5) */
    function gableAds() {
      const ADS = [
        ['#7a2a1e', '#efe2c4', 'SJOKOLADE', 'KAKAO  ·  KONFEKT'],
        ['#1f3b5a', '#f1e6cc', 'KAFFE', 'BRENT I OSLO'],
        ['#e8dcbc', '#5a2418', 'SKI-SMØRING', 'FOR KALDT FØRE'],
        ['#3d4a2a', '#efe4c8', 'SÅPE', 'REN SOM SNØ'],
      ];
      return paint(1024, 1024, (c, w, h) => {
        ADS.forEach(([bg, fg, big, small], k) => {
          const x = (k % 2) * 512, y = (k < 2 ? 0 : 512);
          c.save();
          c.translate(x, y);
          c.fillStyle = bg;
          c.fillRect(0, 0, 512, 512);
          c.strokeStyle = fg;
          c.lineWidth = 10;
          c.strokeRect(22, 22, 468, 468);
          c.fillStyle = fg;
          c.textAlign = 'center';
          c.font = `bold ${big.length > 8 ? 74 : 110}px Georgia, serif`;
          c.fillText(big, 256, 250);
          c.font = 'italic 40px Georgia, serif';
          c.fillText(small, 256, 340);
          // faded: plaster showing through
          for (let i = 0; i < 2200; i++) {
            c.fillStyle = `rgba(190,176,150,${Math.random() * 0.35})`;
            c.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 10, 1 + Math.random() * 4);
          }
          c.restore();
        });
      });
    }
    let pics = null;
    function pictures() {
      if (pics) return pics;
      const r = rng(7);
      // the street: packed snow, two polished wheel tracks each way, grit (u across 0..1, v along, repeating)
      const road = paint(256, 512, (c, w, h) => {
        c.fillStyle = '#e9edf1';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          const v = 200 + r() * 55;
          c.fillStyle = `rgba(${v - 20},${v - 10},${v},${0.25 + r() * 0.3})`;
          c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 3);
        }
        // the polished tracks: about 1.6 m apart for each lane, in the middle of each half
        for (const u of [0.2, 0.33, 0.67, 0.8]) {
          const g = c.createLinearGradient((u - 0.04) * w, 0, (u + 0.04) * w, 0);
          g.addColorStop(0, 'rgba(160,175,190,0)');
          g.addColorStop(0.5, 'rgba(150,168,188,0.55)');
          g.addColorStop(1, 'rgba(160,175,190,0)');
          c.fillStyle = g;
          c.fillRect((u - 0.04) * w, 0, 0.08 * w, h);
        }
        for (let i = 0; i < 500; i++) {
          c.fillStyle = `rgba(90,80,70,${0.15 + r() * 0.3})`;
          c.fillRect(r() * w, r() * h, 1, 1);
        }
      });
      // a front of a house of about 1900: four floors of windows, a cornice; tinted by the vertex colour
      const front = paint(256, 256, (c, w, h) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) {
          c.fillStyle = `rgba(0,0,0,${r() * 0.06})`;
          c.fillRect(r() * w, r() * h, 2 + r() * 6, 1 + r() * 3);
        }
        // one window bay (u 0..1 is 3.5 m) and one floor (v 0..1 is 3.2 m): the window in the middle
        c.fillStyle = '#2b3138';
        c.fillRect(w * 0.3, h * 0.22, w * 0.4, h * 0.52);
        c.fillStyle = '#5a6672';
        c.fillRect(w * 0.32, h * 0.24, w * 0.36, h * 0.2);
        c.fillStyle = '#efe9df';
        c.fillRect(w * 0.48, h * 0.22, w * 0.04, h * 0.52);
        c.fillRect(w * 0.3, h * 0.45, w * 0.4, h * 0.03);
        // snow on the sill
        c.fillStyle = '#ffffff';
        c.fillRect(w * 0.27, h * 0.72, w * 0.46, h * 0.06);
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(w * 0.27, h * 0.78, w * 0.46, h * 0.03);
      });
      const banner = (text, wide, tall = 128) =>
        paint(1024, tall, (c, w, h) => {
          c.fillStyle = '#f4efe2';
          c.fillRect(0, 0, w, h);
          c.strokeStyle = '#7a1f22';
          c.lineWidth = 6;
          c.strokeRect(6, 6, w - 12, h - 12);
          c.translate(0, (h - 128) / 2);
          // the five rings, small, on the left
          const cols = ['#1d5fb4', '#111111', '#c8102e', '#f2c014', '#1f8a3b'];
          for (let i = 0; i < 5; i++) {
            c.strokeStyle = cols[i];
            c.lineWidth = 5;
            c.beginPath();
            c.arc(70 + i * 26 + 0, 52 + (i % 2) * 16, 15, 0, Math.PI * 2);
            c.stroke();
          }
          c.fillStyle = '#1b2a4a';
          c.font = `bold ${wide ? 74 : 54}px Georgia, serif`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(text, w / 2 + 80, h / 2 + 4);
        });
      pics = {
        road: W.texture(road, true),
        front: W.texture(front, true),
        finish: W.texture(banner('BISLETT', true)),
        welcome: W.texture(banner('VELKOMMEN TIL OSLO')),
        welcomeKit: W.texture(banner('VELKOMMEN TIL OSLO', false, 176)), // streetBanner's cloth, 7.0 by 1.2
        gableAds: gableAds(),
      };
      return pics;
    }

    // colours
    const C = {
      snow: lin('#f3f6f9'),
      bank: lin('#e8edf2'),
      bankFoot: lin('#b9b4aa'),
      ice: lin('#9fb3c6'),
      sand: lin('#d6c6ae'),
      cobbles: lin('#8d8c88'),
      rail: lin('#3c3a38'),
      roof: lin('#f6f8fb'),
      dark: lin('#25272b'),
      trunk: lin('#3a3028'),
      crown: lin('#5b4e44'),
      spruce: lin('#24402c'),
      lamp: lin('#2c2e30'),
      glass: lin('#ffe8b0'),
      cream: lin('#e7dcc3'),
      brick: lin('#9a4a36'),
      stone: lin('#c9c3b5'),
      fronts: ['#d8b56c', '#9fae95', '#a5594a', '#e7dcc0', '#8f9fb2', '#c9a27a', '#b9b2a4', '#d2c49a'].map(lin),
      grey: lin('#7d8288'),
    };

    // ---------- the street ----------
    /**
     * A ribbon along a corridor from s0 to s1, from d0 to d1 across it (+ right), `lift` above the road. uv: u across
     * 0..1 over d0..d1 (or the street's whole width with `full`), v along in units of `vScale` metres.
     */
    function ribbon(B, Cr, s0, s1, d0, d1, lift, colr, vScale = 8, profile = null) {
      const i0 = Math.max(0, Math.floor(s0 / Town.STEP)), i1 = Math.min(Cr.n - 1, Math.ceil(s1 / Town.STEP));
      const step = 2;
      for (let i = i0; i < i1; i += step) {
        const j = Math.min(i1, i + step);
        const pt = (k, d, y) => {
          const ps = Cr.psi[k];
          return [Cr.x[k] - Math.sin(ps) * d, Cr.h[k] + y, Cr.z[k] + Math.cos(ps) * d];
        };
        const da = typeof d0 === 'function' ? d0(i) : d0, db = typeof d1 === 'function' ? d1(i) : d1;
        const ea = typeof d0 === 'function' ? d0(j) : d0, eb = typeof d1 === 'function' ? d1(j) : d1;
        if (profile) {
          // a bank: a cross-section of points [d, y] from the street out
          for (let p = 0; p + 1 < profile.length; p++) {
            const [pa, ya] = profile[p], [pb, yb] = profile[p + 1];
            const side = Math.sign(da || 1);
            const ci = profile[p][2] || colr, cj = profile[p + 1][2] || colr;
            const a = pt(i, da + pa * side, ya), b = pt(j, ea + pa * side, ya), c = pt(j, ea + pb * side, yb), d = pt(i, da + pb * side, yb);
            if (side > 0) B.quad(a, b, c, d, ci);
            else B.quad(b, a, d, c, cj);
          }
        } else {
          const v0 = (i * Town.STEP) / vScale, v1 = (j * Town.STEP) / vScale;
          // wound to face up: across from left (−d) to right (+d), along +s
          B.quad(pt(i, da, lift), pt(i, db, lift), pt(j, eb, lift), pt(j, ea, lift), colr, [[0, v0], [1, v0], [1, v1], [0, v1]]);
        }
      }
    }

    // ---------- the court's limousine (stand-in: section 10.1's sizes; +x forward, +z right, origin on the ground
    // under the middle of the wheelbase) ----------
    D.car = (o = {}) => {
      const body = lin(o.paint || '#0d0e10'), chrome = lin('#c9ccd0'), tyre = lin('#151515'), glass = lin('#3b4652'), red = lin('#c8102e'), skin = lin('#d9a27f'), fur = lin('#5a4535'), cap = lin('#1b1f2a');
      const group = new Group();
      group.name = 'driveCar';
      const tilt = new Group(); // pitch and roll about the middle
      group.add(tilt);
      const mat = W.lambert();
      const owned = [mat];
      const part = D.part('limoBody');
      const L = D.meta.driveCars?.limo || {};
      const extras = { door: null, rider: null, pennant: null, driver: null };
      let bodyMesh;
      if (part) {
        // the model (drive-cars.vgm, M1): the A-1 with its top up; black, chrome, canvas and leather take no tint
        bodyMesh = new Mesh(W.partGeometry(part), mat);
        const glassMat = new Lambert({ vertexColors: true, transparent: true, opacity: 0.35, side: 2, depthWrite: false });
        owned.push(glassMat);
        const add = (name, parent, at, glassy) => {
          const pt = D.part(name);
          if (!pt) return null;
          const geo = W.partGeometry(pt);
          owned.push(geo);
          const m = new Mesh(geo, glassy ? glassMat : mat);
          if (at) m.position.set(at[0], at[1], at[2]);
          if (!glassy) m.castShadow = true;
          parent.add(m);
          return m;
        };
        add('limoGlass', tilt, null, true);
        // the plates, painted "A-1"
        const plate = D.part('limoPlate');
        if (plate) {
          const cv = paint(128, 40, (c) => {
            c.fillStyle = '#f2efe6';
            c.fillRect(0, 0, 128, 40);
            c.strokeStyle = '#111';
            c.lineWidth = 3;
            c.strokeRect(2, 2, 124, 36);
            c.fillStyle = '#111';
            c.font = 'bold 30px Arial, sans-serif';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('A-1', 64, 22);
          });
          const tex = W.texture(cv);
          const pm = new Lambert({ map: tex });
          const geo = W.partGeometry(plate);
          owned.push(tex, pm, geo);
          tilt.add(new Mesh(geo, pm));
        }
        // the royal standard on the right wing: the gold lion on red, both sides drawn
        if (D.part('limoPennant')) {
          const cv = paint(96, 64, (c) => {
            c.fillStyle = '#c8102e';
            c.fillRect(0, 0, 96, 64);
            c.fillStyle = '#e8b830';
            c.beginPath();
            c.ellipse(48, 34, 16, 20, 0, 0, Math.PI * 2);
            c.fill();
            c.fillRect(40, 8, 16, 10);
          });
          const tex = W.texture(cv);
          const pm = new Lambert({ map: tex, side: 2 });
          const geo = W.partGeometry(D.part('limoPennant'));
          owned.push(tex, pm, geo);
          const m = new Mesh(geo, pm);
          const f = L.pennant?.foot || [1.95, 0.905, 0.66];
          m.position.set(f[0], f[1], f[2]);
          tilt.add(m);
          extras.pennant = m;
        }
        const seats = L.seats || {};
        extras.rider = add('limoRider', tilt, seats.rider || [-1.48, 0.62, 0.31]);
        extras.driver = add('limoDriver', tilt, seats.driver || [-0.36, 0.62, -0.38]);
        // the right rear door on its hinge, with its pane, shut until the arrival
        const door = new Group();
        const hinge = L.door?.hinge || [-1.33, 0, 0.785];
        door.position.set(hinge[0], hinge[1], hinge[2]);
        tilt.add(door);
        add('limoDoor', door, null);
        add('limoDoorGlass', door, null, true);
        extras.door = door;
      } else {
        const B = builder();
        const Lf = 2.55, Lr = -2.75; // the nose and the tail, from the middle of the wheelbase
        B.box(0, 0.32, 0, 0, Lr + 0.2, Lf - 0.25, -0.86, 0.86, 0, 0.62, body); // the body's lower half
        B.box(0, 0.32, 0, 0, Lf - 1.85, Lf - 0.15, -0.55, 0.55, 0.55, 0.78, body); // the long bonnet
        B.box(0, 0.32, 0, 0, Lf - 0.28, Lf - 0.08, -0.4, 0.4, 0.05, 0.72, chrome); // the grille
        B.box(0, 0.32, 0, 0, Lr + 0.4, Lf - 1.9, -0.8, 0.8, 0.62, 1.45, glass, body); // the cabin, its glass
        B.box(0, 0.32, 0, 0, Lr + 0.45, Lf - 1.95, -0.81, 0.81, 0.62, 0.78, body); // the waist under the glass
        B.box(0, 0.32, 0, 0, Lr + 0.4, Lf - 1.9, -0.82, 0.82, 1.38, 1.47, body); // the roof
        B.box(0, 0.32, 0, 0, -0.15, 0.05, -0.82, 0.82, 0.62, 1.4, body); // the pillar between the doors
        // the wings: over the wheels, with running boards between
        for (const z of [-1, 1]) {
          B.box(0, 0.28, 0, 0, 1.2, 2.35, z < 0 ? -0.98 : 0.7, z < 0 ? -0.7 : 0.98, 0.12, 0.55, body);
          B.box(0, 0.28, 0, 0, -2.1, -0.95, z < 0 ? -0.98 : 0.7, z < 0 ? -0.7 : 0.98, 0.12, 0.55, body);
          B.box(0, 0.25, 0, 0, -0.95, 1.2, z < 0 ? -0.98 : 0.86, z < 0 ? -0.86 : 0.98, 0.05, 0.1, chrome);
          B.box(0, 0.32, 0, 0, Lf - 0.3, Lf - 0.05, z * 0.6 - 0.12, z * 0.6 + 0.12, 0.36, 0.56, chrome); // a headlamp
        }
        B.box(0, 0.25, 0, 0, Lf - 0.08, Lf + 0.08, -0.95, 0.95, 0.05, 0.16, chrome); // the bumpers
        B.box(0, 0.25, 0, 0, Lr - 0.05, Lr + 0.2, -0.95, 0.95, 0.05, 0.16, chrome);
        // the pennant's staff and the pennant on the right wing; the mascot
        B.box(0, 0.32, 0, 0, 1.95, 1.98, 0.84, 0.87, 0.2, 0.85, chrome);
        B.box(0, 0.32, 0, 0, 1.6, 1.96, 0.85, 0.86, 0.6, 0.84, red);
        B.box(0, 0.32, 0, 0, Lf - 0.2, Lf - 0.1, -0.03, 0.03, 0.78, 0.9, chrome);
        // the chauffeur (front left: Norway drove on the right) and the Princess behind on the right
        B.box(0, 0.32, 0, 0, 0.3, 0.55, -0.5, -0.2, 0.75, 1.2, cap).box(0, 0.32, 0, 0, 0.35, 0.55, -0.45, -0.25, 1.2, 1.32, skin).box(0, 0.32, 0, 0, 0.32, 0.58, -0.47, -0.23, 1.32, 1.38, cap);
        B.box(0, 0.32, 0, 0, -1.4, -1.1, 0.15, 0.5, 0.75, 1.18, fur).box(0, 0.32, 0, 0, -1.35, -1.15, 0.22, 0.42, 1.18, 1.3, skin).box(0, 0.32, 0, 0, -1.38, -1.12, 0.18, 0.46, 1.3, 1.42, fur);
        bodyMesh = new Mesh(B.geometry(), mat);
      }
      bodyMesh.castShadow = true;
      tilt.add(bodyMesh);
      // the wheels, each its own mesh to turn and steer
      const wheels = [];
      const wb = builder();
      const R = Phys.CAR.r;
      for (let i = 0; i < 10; i++) {
        const a0 = (i / 10) * Math.PI * 2, a1 = ((i + 1) / 10) * Math.PI * 2;
        const p = (a, z) => [Math.cos(a) * R, Math.sin(a) * R, z];
        wb.quad(p(a0, -0.11), p(a1, -0.11), p(a1, 0.11), p(a0, 0.11), tyre);
        wb.quad(p(a1, 0.11), p(a1, 0.11), [0, 0, 0.11], p(a0, 0.11), i % 2 ? chrome : tyre);
        wb.quad(p(a0, -0.11), [0, 0, -0.11], p(a1, -0.11), p(a1, -0.11), i % 2 ? chrome : tyre);
      }
      const wheelPart = part && D.part(L.wheel?.part || 'limoWheel');
      const wg = wheelPart ? W.partGeometry(wheelPart) : wb.geometry();
      owned.push(wg);
      Phys.WHEELS.forEach(([fx, fz]) => {
        const steer = new Group();
        // the model's centre on the same corner, when there is one; otherwise the physics' wheel
        const at = wheelPart && (L.wheel?.at || []).find((a) => Math.sign(a[2]) === Math.sign(fz) && Math.sign(a[0]) === Math.sign(fx));
        if (at) steer.position.set(at[0], at[1], at[2]);
        else steer.position.set(fx - (Phys.CAR.a - Phys.CAR.b) / 2, R, fz * 1.02);
        // the model's wheel has its outer face at +z: on the left it is turned half round, and so turns the other way
        const flip = new Group();
        if (wheelPart && fz < 0) flip.rotation.y = Math.PI;
        steer.add(flip);
        const m = new Mesh(wg, mat);
        m.castShadow = true;
        flip.add(m);
        group.add(steer);
        wheels.push({ steer, m, sign: wheelPart && fz < 0 ? 1 : -1 });
      });
      // a soft dark patch under the car
      const shadeCv = paint(64, 64, (c) => {
        const g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
        g.addColorStop(0, 'rgba(0,0,0,0.55)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 64, 64);
      });
      const shadeTex = W.texture(shadeCv);
      const shadeMat = new Basic({ map: shadeTex, transparent: true, depthWrite: false });
      const sg = builder().quad([-3.1, 0.03, 1.15], [3.0, 0.03, 1.15], [3.0, 0.03, -1.15], [-3.1, 0.03, -1.15], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]).geometry();
      group.add(new Mesh(sg, shadeMat));
      owned.push(shadeTex, shadeMat, sg, bodyMesh.geometry);
      const offA = (Phys.CAR.a - Phys.CAR.b) / 2; // the drawing's origin is the wheelbase's middle; the state's is the mass's
      // ---------- the cameras on the car: the bonnet's and the driver's eye (drive.js), in the body's own frame ----------
      bodyMesh.geometry.computeBoundingBox();
      const bb = bodyMesh.geometry.boundingBox;
      const seatD = L.seats?.driver || [-0.36, 0.62, -0.38];
      const top = bb.max.y, nose = bb.max.x;
      const eyes = {
        // on the bonnet, a little ahead of the windscreen, low over it: the road, the bonnet's end and the mascot
        bonnet: { at: [seatD[0] + 1.25, top - 0.38, 0], down: 0.03 },
        // the chauffeur's eyes, on the left (the driver's side), under the roof
        inside: { at: [seatD[0] + 0.05, Math.min(top - 0.2, seatD[1] + 0.82), seatD[2]], down: 0.06 },
      };
      if (eyes.bonnet.at[0] > nose - 0.6) eyes.bonnet.at[0] = nose - 0.6;
      // the inside: the dashboard and the steering wheel (drawn here: the model has no inside), seen only from in it
      const cabin = new Group();
      cabin.visible = false;
      tilt.add(cabin);
      {
        const B = builder();
        const wood = lin('#5a3a22'), dark = lin('#16181c'), ivory = lin('#e8dfc8'), brass = lin('#b8964a');
        const dx = seatD[0] + 0.78, dy = seatD[1];
        B.box(dx, dy, 0, 0, 0, 0.22, -0.78, 0.78, 0.18, 0.5, wood, dark); // the dashboard, walnut
        B.box(dx - 0.02, dy, 0, 0, 0, 0.04, -0.78, 0.78, 0.48, 0.52, dark); // its top edge
        for (const z of [-0.55, -0.22]) B.box(dx - 0.012, dy, seatD[2] - 0.38 - z, 0, -0.012, 0, -0.06, 0.06, 0.3, 0.42, ivory); // two dials
        B.box(dx - 0.02, dy, 0.1, 0, -0.01, 0, -0.08, 0.08, 0.3, 0.36, brass); // the clock
        // the steering wheel: a ring of short pieces before the driver, leaning back; its column to the dashboard
        const cx = seatD[0] + 0.5, cy = dy + 0.5, cz = seatD[2], R = 0.2, lean = 0.45;
        for (let k = 0; k < 16; k++) {
          const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2;
          const p = (a) => [cx + Math.sin(a) * R * Math.sin(lean), cy + Math.sin(a) * R * Math.cos(lean), cz + Math.cos(a) * R];
          const A = p(a0), Bp = p(a1);
          const mx = (A[0] + Bp[0]) / 2, my = (A[1] + Bp[1]) / 2, mz = (A[2] + Bp[2]) / 2;
          const len = Math.hypot(Bp[0] - A[0], Bp[1] - A[1], Bp[2] - A[2]);
          // a short bar along the ring (in the plane across the car, near enough for a wheel leaning back)
          const ang = Math.atan2(Bp[1] - A[1], Bp[2] - A[2]);
          const c = Math.cos(ang), s = Math.sin(ang), hl = len / 2 + 0.01, r = 0.014;
          const P = (u, v, w) => [mx + w, my + u * s + v * c, mz + u * c - v * s];
          B.quad(P(-hl, -r, -r), P(hl, -r, -r), P(hl, r, -r), P(-hl, r, -r), dark);
          B.quad(P(hl, -r, r), P(-hl, -r, r), P(-hl, r, r), P(hl, r, r), dark);
          B.quad(P(-hl, r, -r), P(hl, r, -r), P(hl, r, r), P(-hl, r, r), dark);
          B.quad(P(hl, -r, -r), P(-hl, -r, -r), P(-hl, -r, r), P(hl, -r, r), dark);
        }
        B.box(cx, cy - 0.015, cz, 0, 0, dx - cx, -0.02, 0.02, 0, 0.03, dark); // the column
        B.box(cx, cy - 0.015, cz, 0, -0.01, 0.01, -R, R, 0, 0.025, dark); // a spoke across
        const g = B.geometry();
        const m = W.lambert({ side: 2 });
        cabin.add(new Mesh(g, m));
        owned.push(g, m);
      }
      return {
        group,
        tilt,
        eyes,
        /** what the car shows for the camera `view`: from inside, the body's inside faces, the dashboard and the
         * wheel, and no chauffeur (the camera is in his head) */
        view(v) {
          const inside = v === 'inside';
          if (cabin.visible === inside) return;
          cabin.visible = inside;
          mat.side = inside ? 2 : 0;
          mat.needsUpdate = true;
          if (extras.driver) extras.driver.visible = !inside;
        },
        /** put it where the state is: x, z, psi; h the road's height; the body heels and pitches */
        set(s, h) {
          const c = Math.cos(s.psi), sn = Math.sin(s.psi);
          group.position.set(s.x + c * offA, h, s.z + sn * offA);
          group.rotation.set(0, -s.psi, 0);
          // the body on its springs (drive-physics.js): it leans out of the turn, dives and squats, and floats on the
          // road's swells; drawn a little larger than it is
          tilt.rotation.set(s.roll * 1.3, 0, -s.pitch * 1.7);
          tilt.position.y = (s.hz || 0) * 1.4 + (s.bump || 0) * 0.012 * Math.sin(s.t * 60);
          // the Princess sways with the turns and the braking; the standard flutters with the speed
          if (extras.rider) extras.rider.rotation.set(clampN((s.ay || 0) * 0.018, -0.18, 0.18), 0, clampN(-(s.ax || 0) * 0.012, -0.12, 0.12));
          if (extras.pennant) extras.pennant.rotation.y = Math.sin(s.t * (6 + s.speed * 0.4)) * Math.min(0.35, 0.05 + s.speed * 0.012);
          for (let i = 0; i < 4; i++) {
            const w = wheels[i];
            w.steer.rotation.y = i < 2 ? -s.delta : 0;
            w.m.rotation.z = w.sign * s.ang[i];
          }
        },
        extras,
        /** the right rear door: 0 shut, 1 wide open (the arrival, 8.2) */
        door(open) {
          if (extras.door) extras.door.rotation.y = open * (L.door?.open ?? -70) * RAD; // the meta's is signed, in degrees
        },
        dispose() {
          for (const o of owned) o.dispose?.();
          group.removeFromParent();
        },
      };
    };

    // ---------- the traffic and the people (drive-traffic.js): stand-ins, or the model's parts when there ----------
    /** one thing's picture, its origin at its middle on the road, +x its front, +z its right */
    function thingGeometry(it) {
      const B = builder();
      const paintC = lin(it.paint || '#2b3a4a');
      const tyre = lin('#151515'), glass = lin('#3b4652'), chrome = lin('#b9bcc0'), snow = lin('#f2f5f8');
      const cream = lin('#e8dcc0'), skin = lin('#d9a27f'), dark = lin('#1d1f24'), wood = lin('#7a5a3a'), horse = lin('#5b3b24');
      const L = it.len, Wd = it.wid, hl = L / 2, hw = Wd / 2;
      const wheels = (xs, r = 0.36) => {
        for (const x of xs) for (const z of [-1, 1]) B.box(0, 0, 0, 0, x - r, x + r, z * hw - (z > 0 ? 0.22 : 0), z * hw + (z < 0 ? 0.22 : 0), 0, r * 2, tyre);
      };
      const motorCar = (roofTo = 1.5, cabin = [-0.35, 0.25]) => {
        B.box(0, 0, 0, 0, -hl, hl, -hw, hw, 0.3, 0.95, paintC); // the body
        B.box(0, 0, 0, 0, -hl * 0.75 + cabin[0], hl * cabin[1], -hw + 0.08, hw - 0.08, 0.95, roofTo - 0.06, glass, paintC); // the cabin
        B.box(0, 0, 0, 0, -hl * 0.75 + cabin[0], hl * cabin[1], -hw + 0.06, hw - 0.06, roofTo - 0.08, roofTo, paintC); // the roof
        B.box(0, 0, 0, 0, hl - 0.06, hl + 0.06, -hw, hw, 0.32, 0.45, chrome).box(0, 0, 0, 0, -hl - 0.06, -hl + 0.06, -hw, hw, 0.32, 0.45, chrome);
        wheels([hl * 0.62, -hl * 0.62]);
      };
      const person = (coat, o2 = {}) => {
        const hgt = o2.small ? 0.7 : 1;
        B.box(0, 0, 0, 0, -0.1, 0.1, -0.17, -0.03, 0, 0.8 * hgt, dark).box(0, 0, 0, 0, -0.1, 0.1, 0.03, 0.17, 0, 0.8 * hgt, dark); // legs
        B.box(0, 0, 0, 0, -0.15, 0.15, -0.23, 0.23, 0.75 * hgt, 1.45 * hgt, coat); // the coat
        B.box(0, 0, 0, 0, -0.1, 0.1, -0.1, 0.1, 1.45 * hgt, 1.67 * hgt, skin); // the head
        if (o2.guard) B.box(0, 0, 0, 0, -0.12, 0.12, -0.12, 0.12, 1.62, 1.95, dark); // the guard's tall cap
        else B.box(0, 0, 0, 0, -0.13, 0.13, -0.13, 0.13, 1.64 * hgt, 1.74 * hgt, o2.hat || dark); // a hat
      };
      switch (it.kind) {
        case 'saloon':
        case 'taxi':
          motorCar(1.5);
          if (it.kind === 'taxi') B.box(0, 0, 0, 0, -0.15, 0.15, -0.3, 0.3, 1.5, 1.68, lin('#e8c84a'));
          break;
        case 'small':
          motorCar(1.42, [-0.2, 0.35]);
          break;
        case 'parked':
          motorCar(1.45);
          B.box(0, 0, 0, 0, -hl * 0.8, hl * 0.6, -hw + 0.05, hw - 0.05, 1.45, 1.75, snow).box(0, 0, 0, 0, hl * 0.3, hl + 0.1, -hw, hw, 0.95, 1.12, snow);
          break;
        case 'van':
          B.box(0, 0, 0, 0, -hl, hl, -hw, hw, 0.3, 1.0, paintC);
          B.box(0, 0, 0, 0, -hl, hl * 0.35, -hw, hw, 1.0, 2.15, paintC);
          B.box(0, 0, 0, 0, hl * 0.35, hl * 0.75, -hw + 0.1, hw - 0.1, 1.0, 1.75, glass, paintC);
          wheels([hl * 0.6, -hl * 0.6]);
          break;
        case 'lorry':
          B.box(0, 0, 0, 0, hl - 1.9, hl, -hw, hw, 0.45, 1.4, paintC); // the cab
          B.box(0, 0, 0, 0, hl - 1.6, hl - 0.4, -hw + 0.1, hw - 0.1, 1.4, 2.35, paintC).box(0, 0, 0, 0, hl - 0.6, hl - 0.38, -hw + 0.2, hw - 0.2, 1.5, 2.15, glass);
          B.box(0, 0, 0, 0, -hl, hl - 2.0, -hw, hw, 0.9, 1.15, wood); // the flatbed
          for (let x = -hl + 0.5; x < hl - 2.4; x += 0.8) for (const z of [-0.6, 0, 0.6]) B.tube(x, 1.15, z * hw * 1.4, 0, 0.85, 0.3, 0.3, wood, 6); // barrels
          wheels([hl - 1.0, -hl + 1.3, -hl + 2.2], 0.48);
          break;
        case 'bus':
          B.box(0, 0, 0, 0, -hl, hl, -hw, hw, 0.35, 1.45, paintC);
          B.box(0, 0, 0, 0, -hl + 0.2, hl - 0.4, -hw, hw, 1.45, 2.4, glass, cream);
          B.box(0, 0, 0, 0, -hl + 0.2, hl - 0.4, -hw - 0.01, hw + 0.01, 2.4, 2.9, cream);
          wheels([hl - 1.6, -hl + 2.0], 0.5);
          break;
        case 'tram': {
          // Oslo's trams: blue, with a cream band; the pole up to the wire
          const blue = lin('#2f4f8a');
          B.box(0, 0, 0, 0, -hl, hl, -hw, hw, 0.35, 1.2, blue);
          B.box(0, 0, 0, 0, -hl + 0.3, hl - 0.3, -hw, hw, 1.2, 2.35, glass, blue);
          for (let x = -hl + 1.2; x < hl - 1.0; x += 1.6) B.box(0, 0, 0, 0, x - 0.08, x + 0.08, -hw - 0.01, hw + 0.01, 1.2, 2.35, blue); // window posts
          B.box(0, 0, 0, 0, -hl, hl, -hw - 0.01, hw + 0.01, 2.35, 2.75, cream);
          B.box(0, 0, 0, 0, -hl + 0.6, hl - 0.6, -hw + 0.3, hw - 0.3, 2.75, 3.0, blue);
          B.box(0, 0, 0, 0, -0.06, 0.06, -0.06, 0.06, 3.0, 5.4, dark);
          B.box(0, 0, 0, 0, -hl, -hl + 0.1, -hw, hw, 0.1, 0.35, dark).box(0, 0, 0, 0, hl - 0.1, hl, -hw, hw, 0.1, 0.35, dark);
          break;
        }
        case 'sledge':
          // the horse in front, the sledge behind, its driver
          B.box(0, 0, 0, 0, hl - 2.2, hl - 0.6, -0.3, 0.3, 0.95, 1.6, horse);
          B.box(0, 0, 0, 0, hl - 0.75, hl - 0.05, -0.15, 0.15, 1.45, 2.1, horse); // the neck and head
          for (const x of [hl - 2.05, hl - 0.75]) for (const z of [-0.2, 0.2]) B.box(0, 0, 0, 0, x - 0.07, x + 0.07, z - 0.07, z + 0.07, 0, 0.98, horse);
          B.box(0, 0, 0, 0, -hl, hl - 2.4, -hw, hw, 0.25, 0.85, wood);
          for (const z of [-1, 1]) B.box(0, 0, 0, 0, -hl - 0.1, hl - 2.2, z * hw - 0.06, z * hw + 0.06, 0, 0.12, dark);
          B.box(0, 0, 0, 0, -hl + 0.6, -hl + 1.2, -0.3, 0.3, 0.85, 1.6, lin('#3b2f28')).box(0, 0, 0, 0, -hl + 0.75, -hl + 1.05, -0.12, 0.12, 1.6, 1.85, skin);
          break;
        case 'kicksled':
          B.box(0, 0, 0, 0, 0.2, 0.75, -0.25, 0.25, 0.45, 0.55, wood).box(0, 0, 0, 0, 0.2, 0.3, -0.25, 0.25, 0.55, 1.05, wood);
          for (const z of [-0.22, 0.22]) B.box(0, 0, 0, 0, -0.75, 0.8, z - 0.03, z + 0.03, 0, 0.05, dark);
          B.box(0, 0, 0, 0, -0.25, 0.25, -0.22, 0.22, 0, 0, dark);
          person(lin(it.paint || '#3b2f28'));
          break;
        default: {
          const coat = lin(it.guard ? '#1d2540' : it.paint || '#3b2f28');
          person(coat, { guard: it.guard, small: it.boy || it.sled, hat: it.boy ? lin('#8c2a2a') : null });
          if (it.skis) for (const z of [-0.12, 0.12]) B.box(0, 0, 0, 0, -0.95, 1.05, z - 0.04, z + 0.04, 0, 0.04, wood);
          if (it.sled) B.box(0, 0, 0, 0, -0.9, -0.2, -0.22, 0.22, 0.05, 0.25, lin('#8c2a2a'));
        }
      }
      return B.geometry();
    }

    // a sign painted by the code: light letters on a dark board (no names of makers or firms anywhere)
    const signTex = (text, bg = '#1c2230', fg = '#f1ecdf', w = 256, h = 64) =>
      W.texture(
        paint(w, h, (c) => {
          c.fillStyle = bg;
          c.fillRect(0, 0, w, h);
          c.fillStyle = fg;
          c.font = `bold ${Math.round(h * 0.62)}px Arial, sans-serif`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(text, w / 2, h / 2 + 2);
        }),
      );

    D.traffic = (tr, town = null) => {
      const group = new Group();
      group.name = 'driveTraffic';
      const mat = W.lambert();
      const owned = [mat];
      const K = D.meta.driveCars || {}, PP = D.meta.drivePeople || {};
      const T = town;
      // the modelled parts' geometry, one per part and tint
      const cache = new Map();
      const geo = (name, paintC = ONE, second = ONE) => {
        const part = D.part(name);
        if (!part) return null;
        const key = `${name}|${paintC.join()}|${second.join()}`;
        let g = cache.get(key);
        if (!g) {
          g = W.partGeometry(part, paintC, second);
          cache.set(key, g);
          owned.push(g);
        }
        return g;
      };
      const signs = {};
      const signMat = (key, text, bg, fg) => {
        if (!signs[key]) {
          const tex = signTex(text, bg, fg);
          signs[key] = new Lambert({ map: tex });
          owned.push(tex, signs[key]);
        }
        return signs[key];
      };
      const mesh = (g, parent, at, m = mat) => {
        if (!g) return null;
        const x = new Mesh(g, m);
        if (at) x.position.set(at[0], at[1], at[2]);
        parent.add(x);
        return x;
      };

      /** a vehicle from drive-cars.vgm (10.1), centred on the traffic's box; null when its parts are not there */
      function vehicle(it, parent) {
        const tints = K.tints || {};
        const pickT = (list, f) => lin(list?.length ? list[it.id % list.length] : f || it.paint || '#2b3a4a');
        let name, pc, sc = ONE;
        switch (it.kind) {
          case 'saloon':
            name = ['carSaloon', 'carRound', 'carUpright'][it.id % 3];
            pc = pickT(tints.cars);
            break;
          case 'small':
            name = ['carRound', 'carUpright'][it.id % 2];
            pc = pickT(tints.cars);
            break;
          case 'taxi':
            name = 'carPrewar';
            pc = lin('#15161a');
            break;
          case 'van':
            name = 'van';
            pc = pickT(tints.van);
            break;
          case 'lorry':
            name = 'lorry';
            pc = pickT(tints.lorry);
            break;
          case 'bus':
            name = 'bus';
            pc = lin(tints.bus?.paint || '#8a2a26');
            sc = lin(tints.bus?.second || '#e9dfc2');
            break;
          case 'tram':
            // the old motor car (9.8 m, with its trailer 19.1 m) or the new one (15.4 m): the traffic's box is their length
            name = it.model === 'new' && D.part('tramNew') ? 'tramNew' : 'tramOld';
            pc = lin(tints.tram?.paint || '#86aed0');
            sc = lin(tints.tram?.second || '#efe6c8');
            break;
          case 'sledge':
            name = 'sledge';
            pc = ONE;
            break;
          case 'parked':
            name = it.id % 3 === 2 ? 'carSnowedB' : 'carSnowed';
            pc = pickT(tints.cars);
            break;
          default:
            return null;
        }
        const E = K[name];
        const body = geo(name, pc, sc);
        if (!E || !body) return null;
        const root = new Group();
        parent.add(root);
        // the model's origin is under the middle of its wheelbase: the traffic's box is centred on the whole length
        const boxes = (E.boxes || [E.box]).slice();
        // the old tram's trailer, hitched behind it
        const TT = K.tramTrailer;
        const trailer = name === 'tramOld' && it.trailer && TT && geo('tramTrailer', pc, sc);
        const tx = trailer ? (E.hitch?.rear?.[0] ?? -5.05) - (TT.hitch?.front?.[0] ?? 4.65) : 0;
        if (trailer) boxes.push(TT.box.map((b) => [b[0] + tx, b[1], b[2]]));
        const x0 = Math.min(...boxes.map((b) => b[0][0])), x1 = Math.max(...boxes.map((b) => b[1][0]));
        root.position.x = -(x0 + x1) / 2;
        mesh(body, root).castShadow = true;
        if (trailer) mesh(trailer, root, [tx, 0, 0]).castShadow = true;
        if (name === 'tramNew' && D.part(E.parts?.sign || 'tramSign')) mesh(geo(E.parts?.sign || 'tramSign'), root, null, signMat('tram', '11  BISLETT'));
        const v = { root, wheels: [], horse: null, dist: 0, lastX: null, lastZ: 0 };
        const wp = E.wheel?.part && geo(E.wheel.part);
        if (wp)
          for (const at of E.wheel.at || []) {
            const hub = new Group();
            hub.position.set(at[0], at[1], at[2]);
            if (at[2] < 0) hub.rotation.y = Math.PI; // the outer face is at +z
            root.add(hub);
            v.wheels.push({ m: mesh(wp, hub), r: E.wheel.radius || 0.35, sign: at[2] < 0 ? 1 : -1 });
          }
        if (it.kind === 'taxi' && E.taxiSign && D.part('taxiSign')) mesh(geo('taxiSign'), root, E.taxiSign.at, signMat('taxi', 'TAXI', '#e8c84a', '#15161a'));
        if (it.kind === 'van') mesh(geo(it.doors ? E.parts?.doorsOpen || 'vanDoorsOpen' : E.parts?.doors || 'vanDoors'), root);
        if (it.kind === 'lorry' && E.bed) {
          const loads = E.bed.loads || ['loadCrates', 'loadBarrels', 'loadSacks'];
          mesh(geo(it.backing ? 'loadBarrels' : loads[it.id % loads.length]), root, E.bed.at);
        }
        if (it.kind === 'bus' && D.part('busSign')) mesh(geo('busSign'), root, null, signMat('bus', '11  BISLETT'));
        if (it.kind === 'sledge') {
          if (E.floor && D.part(E.load || 'sledgeBarrels')) mesh(geo(E.load || 'sledgeBarrels'), root, E.floor.at);
          const H = E.horse || {};
          if (D.part('horse')) {
            const hg = new Group();
            hg.position.set(...(H.at || [3.45, 0, 0]));
            root.add(hg);
            const steps = H.steps || ['horseStepA', 'horseStepB'];
            v.horse = { stand: mesh(geo('horse'), hg), a: mesh(geo(steps[0]), hg), b: mesh(geo(steps[1]), hg), step: K.horse?.step || 0.85 };
          }
        }
        return v;
      }

      // ---------- the second kit (drive-cars-b.vgm, DRIVE.md 10.7) ----------
      // Each part's triangles come sorted by zone (meta groups); here they are put in the order of four materials, so a
      // body is four draw calls: lacquer (paint, second, tail lamps: a little of the sky and the street in them),
      // matt (frames, rubber, wood, cloth, plates, snow), chrome and lamp glass (mostly reflection), panes (tinted, a
      // reflection, the seats behind them showing). All Lambert, as the town is: the same sun, haze and shadows.
      const MB = tr.vehicles === 'new' ? D.metaCarsB : null;
      const CLASS = [0, 1, 0, 2, 3, 2, 0, 1, 1, 1, 1, 1, 1]; // zone 0..12 -> lacquer 0, matt 1, chrome 2, glass 3
      let envTex = null;
      /** the street as a polished surface sees it: the February sky above, the houses' dark band, the snow below */
      const streetEnv = () => {
        if (envTex) return envTex;
        const cv = paint(256, 128, (c) => {
          const g = c.createLinearGradient(0, 0, 0, 128);
          g.addColorStop(0, '#8ea8c8');
          g.addColorStop(0.36, '#c3cfdc');
          g.addColorStop(0.47, '#dcdfe2');
          g.addColorStop(0.5, '#6d6863');
          g.addColorStop(0.6, '#4b4743');
          g.addColorStop(0.66, '#9a9890');
          g.addColorStop(0.72, '#e4e8ec');
          g.addColorStop(1, '#f2f5f8');
          c.fillStyle = g;
          c.fillRect(0, 0, 256, 128);
          // the windows and roofs along the band
          for (let x = 0; x < 256; x += 9) {
            c.fillStyle = x % 27 ? '#3a3633' : '#5a5650';
            c.fillRect(x, 54 + ((x * 7) % 5), 5, 10);
          }
        });
        envTex = W.texture(cv);
        envTex.mapping = 303; // EquirectangularReflectionMapping
        owned.push(envTex);
        return envTex;
      };
      const matsB = new Map();
      /** the four materials of one vehicle, from its zones' roughness and metalness and its panes' opacity */
      const materialsB = (name, E) => {
        if (matsB.has(name)) return matsB.get(name);
        const Z = E.zones || {};
        const rough = (k, f) => (Z[k]?.roughness != null ? Z[k].roughness : f);
        const env = streetEnv();
        const lacq = 0.07 + 0.16 * (1 - (rough('paint', 0.5) + rough('second', rough('paint', 0.5))) / 2);
        const chrome = 0.62 + 0.25 * (1 - rough('chrome', 0.4));
        const op = Math.min(0.85, Math.max(0.5, Z.glass?.opacity != null ? 0.45 + Z.glass.opacity * 0.4 : 0.7));
        const list = [
          W.lambert({ envMap: env, combine: 1, reflectivity: lacq }),
          W.lambert(),
          W.lambert({ envMap: env, combine: 1, reflectivity: chrome }),
          W.lambert({ envMap: env, combine: 1, reflectivity: 0.32, transparent: true, opacity: op }),
        ];
        owned.push(...list);
        matsB.set(name, list);
        return list;
      };
      // the trams' pantographs, raised from their folded height (4.9 m) to the contact wire the poles hold
      const WIRE_Y = (D.meta.driveTown?.tramPole?.wire?.[1] ?? 6.3) - 0.03;
      const raised = new Map();
      const raisePantograph = (part, E) => {
        const C = E.collector;
        if (!C) return part.position;
        if (raised.has(part)) return raised.get(part);
        const P = part.position, n = P.length / 3, cx = C.at[0];
        let roof = 0;
        for (let i = 0; i < n; i++) if (Math.abs(P[i * 3] - cx) > 2.2) roof = Math.max(roof, P[i * 3 + 1]);
        const Q = new Float32Array(P);
        const k = (WIRE_Y - roof) / Math.max(0.1, C.top - roof);
        for (let i = 0; i < n; i++) {
          const y = P[i * 3 + 1];
          if (y > roof + 0.01 && Math.abs(P[i * 3] - cx) < 1.6) Q[i * 3 + 1] = roof + (y - roof) * k;
        }
        raised.set(part, Q);
        return Q;
      };
      const geosB = new Map();
      /** a part of the kit tinted, its triangles in the materials' order, with its groups; null when not there */
      const geoB = (pname, groups, E, pc = ONE, sc = ONE) => {
        const part = D.partC(pname);
        if (!part) return null;
        const key = `${pname}|${pc.join()}|${sc.join()}`;
        if (geosB.has(key)) return geosB.get(key);
        const g = W.partGeometry(part, pc, sc);
        if (E?.collector && pname !== E.parts?.snow) g.setAttribute('position', new Attribute(raisePantograph(part, E), 3));
        const idx = part.index, out = new (idx.constructor)(idx.length);
        const runs = [[], [], [], []];
        for (const [zone, first, count] of groups || [[1, 0, idx.length / 3]]) runs[CLASS[zone] ?? 1].push([first, count]);
        let k = 0;
        runs.forEach((list, m) => {
          const start = k;
          for (const [first, count] of list) {
            out.set(idx.subarray(first * 3, (first + count) * 3), k);
            k += count * 3;
          }
          if (k > start) g.addGroup(start, k - start, m);
        });
        g.setIndex(new Attribute(out, 1));
        g.computeBoundingSphere();
        geosB.set(key, g);
        owned.push(g);
        return g;
      };
      // a few paints for each car, as such cars were sold and repainted; the two Model A-like cars never share one
      const PAINTS_B = {
        bSaloon36: [['#3b0605'], ['#1d2433'], ['#2c3a2e'], ['#4a463f']],
        bSaloon33: [['#567f59', '#000000'], ['#1e2a3c', '#000000'], ['#5e1c1a', '#000000'], ['#3a3a38', '#000000']],
        bSmall30: [['#2f532b', '#000000'], ['#243149', '#000000'], ['#1b1b1b', '#000000']],
        bSmall30B: [['#bbb360', '#191919'], ['#7a2a24', '#191919'], ['#8d867a', '#191919']],
        bTourer: [['#000000'], ['#1f2a3a'], ['#2e2a24']],
        bCoupe: [['#461213'], ['#1c2430'], ['#55575b']],
        bLimo20: [['#87afcd', '#1e2a4b'], ['#9a8a6a', '#3a2a1a'], ['#2b3540', '#15181c']],
      };
      const NEAR_MAX = 8; // vehicles drawn at the near level at once, the nearest; the rest at the far level

      /** a vehicle of the second kit, centred on the traffic's box: a near level, a far one, its snow on both */
      function vehicleB(it, parent) {
        const name = it.kitB, E = MB.vehicles[name];
        if (!E || !D.partC(E.part)) return null;
        const tint = PAINTS_B[name];
        const pick = tint ? tint[(it.id * 7 + (it.kind === 'parked' ? 1 : 0)) % tint.length] : null;
        const pc = lin(pick?.[0] || E.paint || '#ffffff');
        const sc = lin(pick?.[1] || E.second || '#ffffff');
        const mats = materialsB(name, E);
        const root = new Group();
        parent.add(root);
        root.position.x = -(E.box[0][0] + E.box[1][0]) / 2;
        const near = new Group();
        root.add(near);
        const body = mesh(geoB(E.part, E.groups?.near, E, pc, sc), near, null, mats);
        body.castShadow = true;
        const far = mesh(geoB(E.far, E.groups?.far, E, pc, sc), root, null, mats);
        if (far) {
          far.castShadow = true;
          far.visible = false;
        }
        const snowG = E.parts?.snow && geoB(E.parts.snow, null, null);
        if (snowG) mesh(snowG, root, null, mats);
        if (E.parts?.sign && D.partC(E.parts.sign)) {
          // the kit's boards are wound to face in: drawn from both sides
          const sm = signMat('busB', '11  BISLETT');
          sm.side = 2;
          mesh(geoB(E.parts.sign, null, null), near, null, sm);
        }
        const v = { root, wheels: [], horse: null, dist: 0, lastX: null, lastZ: 0, near, far, isNear: true };
        const wg = E.wheel?.part && geoB(E.wheel.part, E.groups?.wheel, null, pc, sc);
        if (wg)
          for (const at of E.wheel.at || []) {
            const hub = new Group();
            hub.position.set(at[0], at[1], at[2]);
            if (at[2] < 0) hub.rotation.y = Math.PI; // the outer face is at +z
            near.add(hub);
            v.wheels.push({ m: mesh(wg, hub, null, mats), r: E.wheel.radius || 0.35, sign: at[2] < 0 ? 1 : -1 });
          }
        return v;
      }

      /** a person from drive-people.vgm (10.3): five poses, the tints of 6.3; null when the parts are not there */
      function person(it, parent) {
        const coats = PP.tints?.coats, hats = PP.tints?.hats;
        const coat = lin(it.paint || (coats?.length ? coats[it.id % coats.length] : '#3b2f28'));
        const hat = lin(hats?.length ? hats[(it.id * 5) % hats.length] : '#4b3d33');
        let set, pc = coat, sc = hat, who;
        if (it.kind === 'kicksled') {
          set = { stand: 'kickRider', A: 'kickRider', B: 'kickRiderPush', leap: 'pedWomanLeap', down: 'pedWomanDown' };
          who = 'kick';
        } else if (it.guard) {
          set = { stand: 'guardsman', A: 'guardsmanStepA', B: 'guardsmanStepB', leap: 'guardsmanLeap', down: 'guardsmanDown' };
          pc = sc = ONE; // the uniforms are not tinted
          who = 'guard';
        } else {
          who = it.skis ? 'pedYouth' : it.boy || it.sled ? 'pedBoy' : it.id % 2 ? 'pedMan' : 'pedWoman';
          set = { stand: `${who}Look`, A: `${who}StepA`, B: `${who}StepB`, leap: `${who}Leap`, down: `${who}Down` };
        }
        const geos = {};
        for (const k of Object.keys(set)) {
          geos[k] = geo(set[k], pc, sc);
          if (!geos[k]) return null;
        }
        const body = mesh(geos.stand, parent);
        body.castShadow = true;
        const v = { body, geos, who, pose: 'stand', dist: 0, lastX: null, lastZ: 0, hat: null, sled: null, kick: null };
        if (who === 'pedMan' && D.part('pedHat')) v.hat = mesh(geo('pedHat', sc, sc), parent);
        if (it.sled && D.part('sledSmall')) v.sled = mesh(geo('sledSmall'), parent, [-(PP.sled?.behind || 1.25), 0, 0]);
        // its string, from his hand (as the pose holds it) to the sled's tie
        const STR = PP.walkers?.pedBoy?.string;
        if (v.sled && STR?.hand) {
          const sg = builder().box(0, 0, 0, 0, 0, 1, -0.007, 0.007, -0.007, 0.007, lin('#5a4a36')).geometry();
          owned.push(sg);
          v.string = mesh(sg, parent);
          v.string.rotation.order = 'YZX';
          const tie = PP.sled?.tie || [0.425, 0.185, 0];
          v.tie = [-(PP.sled?.behind || 1.25) + tie[0], tie[1], tie[2]];
          v.hands = STR.hand;
        }
        if (who === 'kick' && D.part('kicksled')) {
          v.kick = mesh(geo('kicksled'), parent);
          v.kick.visible = false;
        }
        return v;
      }

      const views = tr.items.map((it) => {
        const g = new Group();
        const tilt = new Group();
        g.add(tilt);
        const mv = it.person ? person(it, tilt) : (MB && it.kitB && vehicleB(it, tilt)) || vehicle(it, tilt);
        if (!mv) {
          const sg = thingGeometry(it);
          owned.push(sg);
          const m = new Mesh(sg, mat);
          m.castShadow = !it.person;
          tilt.add(m);
        }
        g.visible = false;
        group.add(g);
        return { it, g, tilt, mv };
      });
      const leapPsi = (it) => (T ? T.pointAt(it.s).psi : it.psi);
      return {
        group,
        tr,
        update(c, dt = 0) {
          const cam = vgp.game?.camera?.position;
          const levels = [];
          for (const v of views) {
            const it = v.it;
            const show = it.state !== 'gone' && Math.abs(it.x - c.x) < 260 && Math.abs(it.z - c.z) < 260;
            v.g.visible = show;
            if (!show) continue;
            v.g.position.set(it.x, it.h != null ? it.h : 0, it.z);
            // the second kit's levels: near within farFrom of the camera (2 m either way before it changes), far beyond
            if (v.mv?.far && cam) {
              const d = Math.hypot(it.x - cam.x, it.z - cam.z);
              const ff = MB.vehicles[it.kitB]?.farFrom || MB.farFrom || 40;
              levels.push({ mv: v.mv, d, want: d < ff + (v.mv.isNear ? 2 : -2) });
            }
            v.g.rotation.set(0, -it.psi, 0);
            const mv = v.mv;
            // how far it went this frame: the wheels turn by it, the feet step by it
            let moved = 0;
            if (mv) {
              if (mv.lastX != null) moved = Math.hypot(it.x - mv.lastX, it.z - mv.lastZ);
              if (moved > 5) moved = 0;
              mv.lastX = it.x;
              mv.lastZ = it.z;
              mv.dist += moved;
            }
            if (it.person) {
              if (!mv) {
                // the stand-ins: down in the snow, or leaping
                const down = it.state === 'down' ? 1 : it.state === 'leap' ? 0.35 : 0;
                v.tilt.rotation.set(down * (Math.PI / 2) * (it.side || 1), 0, 0);
                v.tilt.position.y = it.state === 'leap' ? 0.25 : 0;
                continue;
              }
              // the models carry their own lift and lean: a leap is turned so that its left (−z) points where he goes
              let pose = 'stand';
              if (it.state === 'leap') pose = 'leap';
              else if (it.state === 'down') pose = 'down';
              else if (moved > 0.0015 || (mv.who === 'kick' && it.state === 'go' && Math.abs(it.v) > 0.3)) pose = Math.floor(mv.dist / (mv.who === 'kick' ? 1.6 : 0.75)) % 2 ? 'B' : 'A';
              if (pose !== mv.pose) {
                mv.body.geometry = mv.geos[pose] || mv.geos.stand;
                mv.pose = pose;
              }
              if (pose === 'leap') {
                const ps = leapPsi(it);
                v.g.rotation.set(0, Math.sign((it.leapTo ?? 0) - it.d) >= 0 ? -Math.PI - ps : -ps, 0);
              }
              if (mv.hat) {
                const H = PP.walkers?.pedMan?.hat?.at || {};
                const key = pose === 'A' ? 'StepA' : pose === 'B' ? 'StepB' : pose === 'leap' ? 'Leap' : pose === 'down' ? 'Down' : 'Look';
                if (pose === 'down') mv.hat.position.set(0.95, 0.02, 0.55); // it flew: on the snow beside him
                else if (H[key]) mv.hat.position.set(H[key][0], H[key][1], H[key][2]);
              }
              if (mv.string) {
                const key = pose === 'A' ? 'StepA' : pose === 'B' ? 'StepB' : pose === 'leap' ? 'Leap' : pose === 'down' ? 'Down' : 'Look';
                const h = mv.hands[key] || mv.hands.Look, tp = mv.tie;
                const dx = tp[0] - h[0], dy = tp[1] - h[1], dz = tp[2] - h[2];
                mv.string.position.set(h[0], h[1], h[2]);
                mv.string.scale.x = Math.hypot(dx, dy, dz);
                mv.string.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)));
                mv.string.visible = pose !== 'leap';
              }
              if (mv.kick) mv.kick.visible = pose === 'leap' || pose === 'down';
              if (mv.sled) mv.sled.visible = pose !== 'leap';
            } else {
              v.tilt.rotation.set(it.state === 'shoved' ? 0.06 : 0, 0, 0);
              if (!mv) continue;
              for (const w of mv.wheels) w.m.rotation.z += (w.sign * moved) / w.r;
              if (mv.horse) {
                const walking = moved > 0.002;
                const k = Math.floor(mv.dist / mv.horse.step) % 2;
                mv.horse.stand.visible = !walking;
                if (mv.horse.a) mv.horse.a.visible = walking && !k;
                if (mv.horse.b) mv.horse.b.visible = walking && !!k;
              }
            }
          }
          if (levels.length) {
            // no more than NEAR_MAX at the near level: the nearest
            levels.sort((a, b) => a.d - b.d);
            let n = 0;
            for (const L of levels) {
              const nearNow = L.want && n < NEAR_MAX;
              if (nearNow) n++;
              if (nearNow !== L.mv.isNear) {
                L.mv.isNear = nearNow;
                L.mv.near.visible = nearNow;
                L.mv.far.visible = !nearNow;
              }
            }
          }
        },
        dispose() {
          for (const o2 of owned) o2.dispose?.();
          group.removeFromParent();
        },
      };
    };

    // ---------- snow thrown by the wheels, and the tracks they leave (7.2) ----------
    const SPRAY_V = `attribute float size; attribute float alpha; uniform float scale; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z);
      gl_Position = projectionMatrix * mv; vA = alpha; }`;
    const SPRAY_F = `varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard;
      gl_FragColor = vec4(0.95, 0.965, 0.99, vA * (1.0 - d * 3.2)); }`;
    function spray(group, owned) {
      const TT = W.T;
      if (!TT.Points || !TT.Shader) return { emit() {}, update() {} };
      const N = 1400;
      const pos = new Float32Array(N * 3), alpha = new Float32Array(N), size = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N);
      const g = new Geometry();
      g.setAttribute('position', new Attribute(pos, 3));
      g.setAttribute('alpha', new Attribute(alpha, 1));
      g.setAttribute('size', new Attribute(size, 1));
      const m = new TT.Shader({ uniforms: { scale: { value: 500 } }, vertexShader: SPRAY_V, fragmentShader: SPRAY_F, transparent: true, depthWrite: false });
      const pts = new TT.Points(g, m);
      pts.frustumCulled = false;
      pts.renderOrder = 5;
      group.add(pts);
      owned.push(g, m);
      let next = 0;
      return {
        emit(n, x, y, z, vx, vy, vz, spread, sz, lifeS) {
          for (let k = 0; k < n; k++) {
            const i = next;
            next = (next + 1) % N;
            pos[i * 3] = x + (Math.random() - 0.5) * 0.25;
            pos[i * 3 + 1] = y + Math.random() * 0.1;
            pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.25;
            vel[i * 3] = vx + (Math.random() - 0.5) * spread * 2;
            vel[i * 3 + 1] = vy + Math.random() * spread;
            vel[i * 3 + 2] = vz + (Math.random() - 0.5) * spread * 2;
            max[i] = life[i] = lifeS * (0.6 + Math.random() * 0.8);
            size[i] = sz * (0.6 + Math.random() * 0.9);
          }
        },
        update(dt) {
          const cam = vgp.game.camera, r = vgp.game.renderer;
          m.uniforms.scale.value = (r.domElement.height || 600) / (2 * Math.tan((cam.fov * Math.PI) / 360));
          const drag = Math.max(0, 1 - 2.4 * dt);
          for (let i = 0; i < N; i++) {
            if (life[i] <= 0) {
              alpha[i] = 0;
              continue;
            }
            life[i] -= dt;
            vel[i * 3] *= drag;
            vel[i * 3 + 2] *= drag;
            vel[i * 3 + 1] = vel[i * 3 + 1] * drag - 6 * dt;
            for (let a = 0; a < 3; a++) pos[i * 3 + a] += vel[i * 3 + a] * dt;
            size[i] *= 1 + 0.9 * dt;
            alpha[i] = Math.max(0, life[i] / max[i]) * 0.8;
          }
          g.attributes.position.needsUpdate = g.attributes.alpha.needsUpdate = g.attributes.size.needsUpdate = true;
        },
      };
    }
    /** the tracks: a ring of quads behind each wheel, narrow when it rolls, wide when it slides */
    function tracks(group, owned) {
      const N = 900; // quads per wheel
      const ws = [0, 1, 2, 3].map(() => {
        const pos = new Float32Array(N * 12), col = new Float32Array(N * 12), idx = new Uint32Array(N * 6);
        for (let i = 0; i < N; i++) idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2], i * 6);
        const g = new Geometry();
        g.setAttribute('position', new Attribute(pos, 3));
        g.setAttribute('color', new Attribute(col, 3));
        g.setIndex(new Attribute(idx, 1));
        const m = new Basic({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
        const mesh = new Mesh(g, m);
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        group.add(mesh);
        owned.push(g, m);
        return { pos, col, g, next: 0, last: null };
      });
      return {
        /** wheel i at (x, y, z) heading psi, `wide` 0 rolling to 1 sliding; nothing drawn when off */
        at(i, x, y, z, psi, wide, on) {
          const w = ws[i];
          if (!on) {
            w.last = null;
            return;
          }
          const hw = 0.08 + wide * 0.16;
          const nx = -Math.sin(psi) * hw, nz = Math.cos(psi) * hw;
          const cur = [x - nx, y + 0.035, z - nz, x + nx, y + 0.035, z + nz];
          if (w.last && Math.hypot(x - w.last.x, z - w.last.z) < 0.5) return;
          if (w.last && Math.hypot(x - w.last.x, z - w.last.z) < 3) {
            const k = w.next;
            w.next = (w.next + 1) % N;
            const L = w.last.p;
            w.pos.set([L[0], L[1], L[2], L[3], L[4], L[5], cur[3], cur[4], cur[5], cur[0], cur[1], cur[2]], k * 12);
            const sh = 0.55 + (1 - wide) * 0.15;
            for (let v = 0; v < 4; v++) w.col.set([sh * 0.82, sh * 0.86, sh * 0.92], k * 12 + v * 3);
            w.g.attributes.position.needsUpdate = w.g.attributes.color.needsUpdate = true;
          }
          w.last = { x, z, p: cur };
        },
        clear() {
          for (const w of ws) {
            w.pos.fill(0);
            w.next = 0;
            w.last = null;
            w.g.attributes.position.needsUpdate = true;
          }
        },
      };
    }

    // ---------- the town ----------
    D.build = (T, o = {}) => {
      pictures();
      plan = { items: [], halls: [] };
      const group = new Group();
      group.name = 'vgpDrive';
      const owned = [];
      const r = rng(1952);
      const main = T.main;
      const insideAny = (x, z, m = 0) => {
        const n = T.locateAll(x, z);
        return n.c >= 0 && n.margin > -m;
      };

      // the modelled kit (10.2) and landmarks (10.4) where their files are there, the stand-ins where not
      const KT = D.meta.driveTown || {};
      const kit = (n) => D.part(n);
      // the second town (DRIVE.md 10.6): its buildings where the first stands its fronts, corner blocks and fire walls
      const TB = o.town === 'new' && !!D.metaB && !!D.partB(D.metaB.order?.[0] + 'Snow') ? D.metaB : null;
      // the traffic's kit (DRIVE.md 10.7): the second when it is chosen and its file was read
      const VEH = o.vehicles === 'new' && !!D.metaCarsB ? 'new' : 'old';
      const LM = D.part('lmPalace') && D.meta.driveLandmarks?.parts ? Town.landmarks(T, D.meta.driveLandmarks.parts) : null;
      const blocked = (x, z, pad = 0) => !!LM && LM.inside(x, z, pad);
      // the opening's shot (b) is taken from the apron before the porch (drive.js: at(0.5 to 2.5, 4.1, 17.5 to 16) in
      // the Palace's frame, which the car's start sets): no tree stands within 6 m of that camera's path, or the wide
      // pictures look through its crown
      const opCam = (() => {
        const ph = T.start.psi - Math.PI / 2, o = [T.start.x - Math.cos(ph) * 10, T.start.z - Math.sin(ph) * 10];
        const at = (lx, lz) => [o[0] + lx * Math.sin(ph) + lz * Math.cos(ph), o[1] - lx * Math.cos(ph) + lz * Math.sin(ph)];
        return [at(0.5, 17.5), at(2.5, 16)];
      })();
      const nearOpening = (x, z, m = 6) => {
        const [[ax, az], [bx, bz]] = opCam;
        const L2 = (bx - ax) ** 2 + (bz - az) ** 2;
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2));
        return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < m;
      };
      let lmPts = null;
      /** does the convex quad Q hold a point of a landmark's model? */
      const holdsLandmark = (Q) => {
        lmPts = lmPts || D.landmarkPoints(LM);
        const xs = Q.map((q) => q[0]), zs = Q.map((q) => q[1]);
        const bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
        for (const L of lmPts) {
          if (L.x1 < bx0 || L.x0 > bx1 || L.z1 < bz0 || L.z0 > bz1) continue;
          for (const [x, z] of L.pts) if (x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1 && inQuadList([Q], x, z)) return true;
        }
        return false;
      };
      const pick = (list, f = '#ffffff') => lin(list?.length ? list[Math.floor(r() * list.length)] : f);
      const clocks = []; // the watchmaker's clocks hung on fronts: { x, y, z, phi }

      // chunks along the route, shown near the car only (7.3)
      const CH = 60;
      const chunks = [];
      // the free-standing things (trees, lamps, poles, kiosks, heaps, trestles, fences, people): set down when the
      // whole town stands (flushed before the chunks are made), and not where a house, a landmark or a cross street is,
      // whatever was placed first
      const STANDING = /^(tree|lampPost|lampGlobe|tramPole|tramStop|kiosk|phoneBox|sandBox|snowHeap|trestle|ropePost|ped|yard|washLine|fencePicket|gatePost|bench|heap)/;
      const deferred = [];
      const deferring = (B) => {
        const p0 = B.part;
        B.part = (pt, x, y, z, ...rest) => {
          const nm = nameOf.get(pt) || '';
          // how far round it must be clear: a tree most of its crown (it must not come through a wall), a post 0.4 m
          const b = ptBounds(pt);
          // (in the second town a kiosk, a telephone box or a tram stop is kept out of the houses by its whole size: its
          // shallow old houses leave less room behind the pavement)
          const rad = /^tree/.test(nm) ? Math.max(1.2, 0.88 * Math.max(-b[0], b[1], -b[2], b[3])) : TB && /^(kiosk|phoneBox|sandBox|tramStop|trestle|bench)/.test(nm) ? Math.max(0.4, Math.max(-b[0], b[1], -b[2], b[3])) : 0.4;
          if (STANDING.test(nm)) deferred.push({ nm, x, z, rad, put: () => p0(pt, x, y, z, ...rest) });
          else p0(pt, x, y, z, ...rest);
          return B;
        };
        return B;
      };
      const chunkOf = (s) => {
        const k = Math.max(0, Math.floor(s / CH));
        while (chunks.length <= k) chunks.push({ fronts: builder('front'), roofs: builder('roof'), things: builder('thing'), models: deferring(builder('model')), models2: deferring(builder('model2')), tex: {}, group: null });
        return chunks[k];
      };
      /** a point d to the right of the route at s */
      const P = (s, d) => {
        const q = T.pointAt(s);
        return { x: q.x - Math.sin(q.psi) * d, z: q.z + Math.cos(q.psi) * d, h: q.h, psi: q.psi, w: q.w };
      };
      // the cross streets (7.3): an open mouth at each crossing (the cross traffic comes out of it), and two side
      // streets shut by the bank and trestles
      const MOUTHS = T.crossings.map((c) => ({ s: c.s, half: 5, sides: [-1, 1], open: true }));
      MOUTHS.push({ s: T.secStart[2] + 206, half: 4.5, sides: [1], open: false }, { s: T.secStart[6] + 100, half: 4.5, sides: [-1], open: false });
      // the Palace's porch: open to the arcade on the right, nothing on its pavements
      const PORCH = T.porch || 0;
      if (PORCH) MOUTHS.push({ s: PORCH / 2 - 6, half: PORCH / 2 + 4, sides: [1], open: true, corners: false });
      const inMouth = (s, side, pad = 0) => MOUTHS.some((m) => m.sides.includes(side) && Math.abs(s - m.s) < m.half + pad);
      // what already stands on the pavements: lamps, poles, kiosks (a point and its radius)
      const spots = [];
      const free = (x, z, rad) => spots.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + rad);
      const take = (x, z, rad) => spots.push({ x, z, r: rad });
      /** a wire or a rope from a to b ({ x, y, z }): two thin strips, crossed, seen from either side */
      const wire = (B, a, b, rad = 0.012, colr = C.lamp, what = '') => {
        const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
        if (L < 0.05) return;
        (plan.wires || (plan.wires = [])).push([a.x, a.y, a.z, b.x, b.y, b.z, what]); // what: 'contact' for the trams' wire
        const ox = (-dz / L) * rad, oz = (dx / L) * rad;
        const A = [a.x, a.y, a.z], Bv = [b.x, b.y, b.z];
        const at = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
        B.quad(at(A, 0, -rad, 0), at(Bv, 0, -rad, 0), at(Bv, 0, rad, 0), at(A, 0, rad, 0), colr);
        B.quad(at(A, 0, rad, 0), at(Bv, 0, rad, 0), at(Bv, 0, -rad, 0), at(A, 0, -rad, 0), colr);
        B.quad(at(A, -ox, 0, -oz), at(A, ox, 0, oz), at(Bv, ox, 0, oz), at(Bv, -ox, 0, -oz), colr);
        B.quad(at(Bv, -ox, 0, -oz), at(Bv, ox, 0, oz), at(A, ox, 0, oz), at(A, -ox, 0, -oz), colr);
      };
      /** the kit's banks (snowBankA and B, 3 m sections) along a run of corridor Cr on `side`, closed by their ends */
      const BK = KT.bank || {};
      function kitBank(Cr, side, s0, s1) {
        const L = BK.length || 3, n = Math.floor((s1 - s0) / L);
        if (n < 1) return;
        const off = (s1 - s0 - n * L) / 2;
        const at = (s) => {
          const k = Math.max(0, Math.min(Cr.n - 1, Math.round(s / Town.STEP)));
          const ps = Cr.psi[k], d = side * (Cr.w[k] / 2 + (BK.width || 1.3) / 2);
          return { x: Cr.x[k] - Math.sin(ps) * d, z: Cr.z[k] + Math.cos(ps) * d, h: Cr.h[k], psi: ps };
        };
        const chOf = (s, q) => chunkOf(Cr === main ? s : T.locate(q.x, q.z)?.s ?? 0);
        // its −z (the sand at its foot) to the street: +x is along the route on the right, against it on the left
        const turn = side * (Math.PI / 2);
        for (let a = 0; a < n; a++) {
          const s = s0 + off + (a + 0.5) * L;
          const q = at(s);
          const name = r() < 0.5 && kit('snowBankB') ? 'snowBankB' : 'snowBankA';
          chOf(s, q).models.part(kit(name), q.x, q.h - 0.02, q.z, q.psi + turn);
        }
        const ends = BK.ends || { '+x': 'snowBankEnd', '-x': 'snowBankEndB' };
        for (const [s, dir] of [[s0 + off, -1], [s0 + off + n * L, 1]]) {
          const nm = dir * side > 0 ? ends['+x'] : ends['-x'];
          if (!kit(nm)) continue;
          const q = at(s - dir * 0.01);
          // the end joins the section's face: put its origin there, on the section's own line
          const k = Math.max(0, Math.min(Cr.n - 1, Math.round((s - dir * L / 2) / Town.STEP)));
          const ps = Cr.psi[k];
          const fx = Math.cos(ps) * dir * (L / 2), fz = Math.sin(ps) * dir * (L / 2);
          const m = at(s - dir * (L / 2));
          chOf(s, q).models.part(kit(nm), m.x + fx, m.h - 0.02, m.z + fz, ps + turn);
        }
      }

      // the streets: one surface. Each corridor's road is laid in strips across, the ice, the sand and the cobbles are
      // colours of it (feathered over a metre and a half), never a second surface on top; a shortcut sinks under the main
      // road where it runs into it; the rails are thin bars standing on the road
      const roadB = builder('road'), patchB = builder('rails'), bankB = builder('bank');
      {
        const FE = 1.5;
        const ramp = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
        /** a side road's height at (x, z): its own (h), sunk out of sight under the main road, and over the last 3 m
         * before the main road's edge brought to the main road's height, so that the two meet without a step */
        const joinY = (x, z, h) => {
          const m = T.locate(x, z);
          if (!m) return h;
          const out = Math.abs(m.d) - (main.w[Math.min(main.n - 1, Math.round(m.s / Town.STEP))] / 2 + 0.6);
          const mh = T.pointAt(m.s).h;
          if (out < 0) return mh - 0.12;
          if (out < 3) return mh + (h - mh) * (out / 3) - 0.03 * (1 - out / 3);
          return h;
        };
        const mixC = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
        // the packed snow keeps showing through: ice is a glaze, sand is grit on snow
        const PAT = [
          ...T.ice.map((q) => ({ ...q, c: C.ice, a: 0.7 })),
          ...T.sand.map((q) => ({ ...q, c: C.sand, a: 0.55 })),
          ...T.cobbles.map((q) => ({ ...q, c: C.cobbles, a: 0.7 })),
        ];
        const cover = (q, s, d) => ramp((s - q.s0) / FE + 0.5) * ramp((q.s1 - s) / FE + 0.5) * ramp((d - q.d0) / FE + 0.5) * ramp((q.d1 - d) / FE + 0.5);
        const near = (s0, s1) => PAT.some((q) => q.s1 + FE > s0 && q.s0 - FE < s1);
        const colourAt = (s, d) => {
          let c = C.snow;
          for (const q of PAT) {
            if (s < q.s0 - FE || s > q.s1 + FE) continue;
            const f = cover(q, s, d);
            if (f > 0) c = mixC(c, q.c, f * q.a);
          }
          return c;
        };
        plan.ground = [];
        for (const Cr of T.corridors) {
          const isMain = Cr === main;
          const base = isMain ? C.snow : Cr.surf === 'cobbles' ? mixC(C.snow, C.cobbles, 0.7) : lin('#f7f9fb');
          const half = (i) => Cr.w[i] / 2 + 0.6;
          const at = (k, d) => {
            const ps = Cr.psi[k];
            const x = Cr.x[k] - Math.sin(ps) * d, z = Cr.z[k] + Math.cos(ps) * d;
            return [x, isMain ? Cr.h[k] : joinY(x, z, Cr.h[k]), z];
          };
          let i = 0;
          while (i < Cr.n - 1) {
            // fine where a patch's colours change, and on the side roads everywhere (they sink under the main road)
            const fine = isMain && near(i * Town.STEP, (i + 2) * Town.STEP);
            const j = Math.min(Cr.n - 1, i + (fine || !isMain ? 1 : 2));
            const n = fine ? Math.max(4, Math.round((half(i) * 2) / 0.75)) : isMain ? 1 : Math.ceil((half(i) * 2) / 1.5);
            for (let q = 0; q < n; q++) {
              const ua = q / n, ub = (q + 1) / n;
              const dI = (u) => -half(i) + 2 * half(i) * u, dJ = (u) => -half(j) + 2 * half(j) * u;
              const v0 = (i * Town.STEP) / 10, v1 = (j * Town.STEP) / 10;
              const col = isMain
                ? [colourAt(i * Town.STEP, dI(ua)), colourAt(i * Town.STEP, dI(ub)), colourAt(j * Town.STEP, dJ(ub)), colourAt(j * Town.STEP, dJ(ua))]
                : base;
              roadB.quad(at(i, dI(ua)), at(i, dI(ub)), at(j, dJ(ub)), at(j, dJ(ua)), col, [[ua, v0], [ub, v0], [ub, v1], [ua, v1]]);
            }
            i = j;
          }
        }
        // the rails: two thin bars a track, 7 cm wide, 3 cm proud of the road
        const railBar = (pts) => {
          for (let k = 0; k + 1 < pts.length; k++) {
            const [ax, ay, az] = pts[k], [bx, by, bz] = pts[k + 1];
            const L = Math.hypot(bx - ax, bz - az);
            if (L < 1e-3) continue;
            const nx = (-(bz - az) / L) * 0.035, nz = ((bx - ax) / L) * 0.035;
            const top = 0.03;
            patchB.quad([ax - nx, ay + top, az - nz], [ax + nx, ay + top, az + nz], [bx + nx, by + top, bz + nz], [bx - nx, by + top, bz - nz], C.rail);
            patchB.quad([ax + nx, ay - 0.02, az + nz], [bx + nx, by - 0.02, bz + nz], [bx + nx, by + top, bz + nz], [ax + nx, ay + top, az + nz], C.rail);
            patchB.quad([bx - nx, by - 0.02, bz - nz], [ax - nx, ay - 0.02, az - nz], [ax - nx, ay + top, az - nz], [bx - nx, by + top, bz - nz], C.rail);
          }
          (plan.rails || (plan.rails = [])).push(pts.map((q) => [q[0], q[2]]));
        };
        const onRoad = (s, d) => {
          const q = T.pointAt(s, d);
          return [q.x, q.h, q.z];
        };
        for (const rl of T.rails.along) {
          for (const tc of rl.tracks) {
            for (const sd of [-1, 1]) {
              const pts = [];
              for (let s = rl.s0; s < rl.s1; s += 2) pts.push(onRoad(s, tc + sd * T.rails.gauge));
              pts.push(onRoad(rl.s1, tc + sd * T.rails.gauge));
              railBar(pts);
            }
          }
        }
        // the cross streets (drive-town.js): from the main road's edge out to the back street, and the back street with
        // its pavements, level with the route at the crossing; under the main road where they meet it
        const crossY = (c, x, z) => joinY(x, z, c.o.h);
        plan.cross = [];
        for (const c of T.crossings) {
          const q = (a, b) => {
            const w = c.at(a, b);
            return [w.x, crossY(c, w.x, w.z), w.z];
          };
          const area = (a0, a1, b0, b1, colr) => {
            plan.cross.push([c.at(a0, b0), c.at(a1, b0), c.at(a1, b1), c.at(a0, b1)].map((w) => [w.x, w.z]));
            for (let a = a0; a < a1 - 1e-6; a += 1.5)
              for (let b = b0; b < b1 - 1e-6; b += 1.5) {
                const ea = Math.min(a1, a + 1.5), eb = Math.min(b1, b + 1.5);
                roadB.quad(q(a, b), q(a, eb), q(ea, eb), q(ea, b), colr, [[(b - b0) / 10, a / 10], [(eb - b0) / 10, a / 10], [(eb - b0) / 10, ea / 10], [(b - b0) / 10, ea / 10]]);
              }
          };
          const AW = c.half + c.walk, Bi = c.back - c.backHalf, Bo = c.back + c.backHalf + 2.5;
          for (const side of [-1, 1]) {
            const lo = (x, y) => (side > 0 ? [x, y] : [-y, -x]);
            // the cross street, kerb to kerb and its pavements, from the main road's edge to the back street
            area(-AW, AW, ...lo(c.o.w / 2 + 0.6, Bi), C.snow);
            // the back street and its far pavement, and its near pavement each side of the cross street
            area(-c.reach - 6, c.reach + 6, ...lo(Bi, Bo), C.snow);
            area(-c.reach - 6, -AW, ...lo(Bi - 2.5, Bi), C.snow);
            area(AW, c.reach + 6, ...lo(Bi - 2.5, Bi), C.snow);
          }
          // the rails of the trams' ways through it, both tracks, on into the back streets
          if (T.rails.across.some((rl) => Math.abs(rl.s - c.s) < 1))
            for (const P0 of [T.crossPath(c, 1, -1, 1), T.crossPath(c, -1, 1, -1)])
              for (const sd of [-1, 1]) {
                const pts = P0.map((p, i) => {
                  const nx = P0[Math.min(P0.length - 1, i + 1)], pv = P0[Math.max(0, i - 1)];
                  const ta = nx.a - pv.a, tb = nx.b - pv.b, tl = Math.hypot(ta, tb) || 1;
                  const w = c.at(p.a + (-tb / tl) * sd * T.rails.gauge, p.b + (ta / tl) * sd * T.rails.gauge);
                  // on the main road the rails lie on it; off it, on the cross street
                  const m = T.locate(w.x, w.z);
                  const onMain = m && Math.abs(m.d) < main.w[Math.min(main.n - 1, Math.round(m.s / Town.STEP))] / 2 + 0.6;
                  return [w.x, onMain ? T.pointAt(m.s).h : crossY(c, w.x, w.z), w.z];
                });
                railBar(pts);
              }
        }
      }
      // the banks: where nothing drivable is behind them (a gateway or a join stays open; the brewery's gateway too,
      // where its lorry backs out)
      // (drive-traffic.js: the lorry backs out at s S(9) + 110 on the right, 2.3 m wide)
      const atGate = (s, side) => side > 0 && Math.abs(s - (T.secStart[8] + 110)) < 3.2;
      // and where the cross traffic's ways cross the kerb (drive-town.js crossPath: the tram and the van at each crossing)
      const wayPts = [];
      for (const c of T.crossings)
        for (const P0 of [T.crossPath(c, 1, -1, 1), T.crossPath(c, -1, 1, -1)])
          for (let u = 0; u <= P0.len; u += 0.5) wayPts.push(T.pathAt(P0, u));
      const onWay = (x, z) => wayPts.some((q) => Math.abs(q.x - x) < 4.5 && Math.abs(q.z - z) < 4.5 && Math.hypot(q.x - x, q.z - z) < 4.5);
      for (const Cr of T.corridors) {
        for (const side of [-1, 1]) {
          let i = 0;
          while (i < Cr.n - 1) {
            // a run of samples whose bank point is not inside another corridor
            const open = (k) => {
              const ps = Cr.psi[k], d = side * (Cr.w[k] / 2 + 0.7);
              return insideAny(Cr.x[k] - Math.sin(ps) * d, Cr.z[k] + Math.cos(ps) * d, 0) || onWay(Cr.x[k] - Math.sin(ps) * d, Cr.z[k] + Math.cos(ps) * d) || (Cr === main && (atGate(k * Town.STEP, side) || MOUTHS.some((m) => m.open && m.sides.includes(side) && Math.abs(k * Town.STEP - m.s) < m.half)));
            };
            while (i < Cr.n - 1 && open(i)) i++;
            let j = i;
            while (j < Cr.n - 1 && !open(j)) j++;
            if (j - i >= 2 && kit('snowBankA')) kitBank(Cr, side, i * Town.STEP, j * Town.STEP);
            else if (j - i >= 2) {
              const hgt = 0.55 + r() * 0.3;
              ribbon(bankB, Cr, i * Town.STEP, j * Town.STEP, (k) => side * (Cr.w[k] / 2), (k) => side * (Cr.w[k] / 2), 0, C.bank, 8, [
                [0, 0, C.bankFoot],
                [0.25, hgt * 0.7, C.bank],
                [0.7, hgt, C.bank],
                [1.4, hgt * 0.5, C.bank],
                [2.4, 0, C.bank],
              ]);
            }
            i = j + 1;
          }
        }
      }
      const roadMat = W.lambert({ map: pics.road });
      const patchMat = W.lambert();
      const bankMat = W.lambert();
      for (const [b, m] of [[roadB, roadMat], [patchB, patchMat], [bankB, bankMat]]) {
        const g = b.geometry();
        const mesh = new Mesh(g, m);
        mesh.receiveShadow = true;
        group.add(mesh);
        owned.push(g, m);
      }

      // the ground between the streets: a grid at the height of the nearest street, a little under it
      {
        let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
        for (let i = 0; i < main.n; i++) {
          minX = Math.min(minX, main.x[i]);
          maxX = Math.max(maxX, main.x[i]);
          minZ = Math.min(minZ, main.z[i]);
          maxZ = Math.max(maxZ, main.z[i]);
        }
        const pad = 400, cell = 10;
        const x0 = minX - pad, z0 = minZ - pad, nx = Math.ceil((maxX - minX + 2 * pad) / cell), nz = Math.ceil((maxZ - minZ + 2 * pad) / cell);
        const B = builder('ground');
        const hAt = new Float32Array((nx + 1) * (nz + 1));
        for (let a = 0; a <= nx; a++) {
          for (let b = 0; b <= nz; b++) {
            const x = x0 + a * cell, z = z0 + b * cell;
            // a smooth mean of the streets' heights round it (no steps where the nearest street changes), and never
            // above a street within a cell and a half: the grid's flat triangles stay under every road
            let best = 1e18, sw = 0, sh = 0, low = 1e9;
            for (const c of T.crossings) {
              const f = c.frame(x, z);
              if (Math.abs(f.a) < c.reach + 25 && Math.abs(f.b) < c.back + 25 && c.o.h < low) low = c.o.h;
            }
            for (const Cr of T.corridors) {
              for (let i = 0; i < Cr.n; i += 2) {
                const d2 = (x - Cr.x[i]) ** 2 + (z - Cr.z[i]) ** 2;
                if (d2 < best) best = d2;
                const wgt = 1 / (d2 + 400) ** 2;
                sw += wgt;
                sh += wgt * Cr.h[i];
                if (d2 < 15 * 15 && Cr.h[i] < low) low = Cr.h[i];
              }
            }
            const h = sh / sw;
            hAt[a * (nz + 1) + b] = Math.min(h, low) - 0.15 - Math.min(2, Math.sqrt(best) / 300);
          }
        }
        for (let a = 0; a < nx; a++) {
          for (let b = 0; b < nz; b++) {
            const P = (i, j) => [x0 + i * cell, hAt[i * (nz + 1) + j], z0 + j * cell];
            B.quad(P(a, b + 1), P(a + 1, b + 1), P(a + 1, b), P(a, b), C.snow);
          }
        }
        const g = B.geometry();
        const m = W.lambert();
        const mesh = new Mesh(g, m);
        mesh.receiveShadow = true;
        group.add(mesh);
        owned.push(g, m);
      }

      // the fronts of the street kit: each picked at random, placed with its foot on the pavement's back line
      const FRONTS = TB ? TB.order.filter((n) => TB.fronts[n] && (TB.fronts[n].parts || []).every((p) => D.partB(p.part))) : ['frontA', 'frontB', 'frontC', 'frontD', 'frontE', 'frontFunkA', 'frontFunkB'].filter((n) => kit(n) && KT.fronts?.[n]);
      const KF = TB ? TB.fronts : KT.fronts || {};
      // the length of street a front takes: the second town's buildings with what hangs past their ends, and a gap
      const wOf = (n) => (TB ? KF[n].width + (KF[n].beside?.left || 0) + (KF[n].beside?.right || 0) + 0.3 : KF[n].width);
      const SHOPS = { 2: 1, 3: 1, 6: 1, 7: 1, 9: 1 };
      const sectionAt = (s) => main.sec[Math.min(main.n - 1, Math.max(0, Math.round(s / Town.STEP)))];
      // the Games' dressing on a front (7.3): its flags and garlands at the places its meta gives, on the busy streets
      const GAMES = { 2: 1, 3: 1, 6: 1, 7: 1, 9: 1 };
      function dress(F, fw, y, phi, sec, ch) {
        if (!GAMES[sec]) return;
        if (kit('wallFlag'))
          for (const fl of F.flags || []) {
            if (r() > 0.5) continue;
            const [x, z] = fw(fl.at[0], fl.at[2]);
            ch.models2.part(kit('wallFlag'), x, y + fl.at[1], z, phi - (fl.turn || 0) * RAD);
          }
        if (kit('garland'))
          for (const g of F.garlands || []) {
            if (r() > 0.4) continue;
            const [x, z] = fw(g.at[0], g.at[2]);
            ch.models.part(kit('garland'), x, y + g.at[1], z, phi - (g.turn || 0) * RAD);
          }
      }
      // the feet of the buildings placed (four corners each): no house stands in another
      const halls = [];
      const overlaps = (A, B) => {
        for (const Pq of [A, B])
          for (let i = 0; i < Pq.length; i++) {
            const [x0, z0] = Pq[i], [x1, z1] = Pq[(i + 1) % Pq.length];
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
      // the second town's walls without what stands before them (steps, awnings): where a wire is tied
      const wallsB = [];
      const inHalls = (x, z, L = halls) =>
        L.some((H) => {
          let c = false;
          for (let i = 0, j = H.length - 1; i < H.length; j = i++) {
            const [xi, zi] = H[i], [xj, zj] = H[j];
            if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
          }
          return c;
        });
      const quadOf = (fw, a0, a1, b0, b1) => [fw(a0, b0), fw(a1, b0), fw(a1, b1), fw(a0, b1)];
      const hallFree = (Q) => !halls.some((H) => overlaps(Q, H));
      // the cross streets and their back streets (as drawn in the road, 7.3), kerb to kerb with the cross street's
      // pavements: no house stands in them, and nothing else does either
      const crossQ = [];
      for (const c of T.crossings) {
        const AW = c.half + c.walk, Bi = c.back - c.backHalf, Bb = c.back + c.backHalf;
        const cq = (a0, a1, b0, b1) => [c.at(a0, b0), c.at(a1, b0), c.at(a1, b1), c.at(a0, b1)].map((w) => [w.x, w.z]);
        for (const side of [-1, 1]) {
          const lo = (x, y) => (side > 0 ? [x, y] : [-y, -x]);
          crossQ.push(cq(-AW, AW, ...lo(c.o.w / 2 + 0.6, Bi - 2.5)), cq(-c.reach - 6, c.reach + 6, ...lo(Bi, Bb)));
        }
      }
      const crossFree = (Q) => !crossQ.some((X) => overlaps(Q, X));
      const inQuadList = (L, x, z) =>
        L.some((H) => {
          let c = false;
          for (let i = 0, j = H.length - 1; i < H.length; j = i++) {
            const [xi, zi] = H[i], [xj, zj] = H[j];
            if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
          }
          return c;
        });
      /** the modelled front `name` on `side` over the route from s to s + sLen (its face's length along a bend):
       * false where it would stand in a street or a landmark */
      function modelFront(s, side, sec, set, name, sLen) {
        const q = T.pointAt(s + sLen / 2);
        const cx = q.x - Math.sin(q.psi) * side * set, cz = q.z + Math.cos(q.psi) * side * set;
        const phi = q.psi - side * (Math.PI / 2); // its +z to the street
        return standFront(name, cx, cz, q.h, phi, sec, s);
      }
      /** the modelled front `name` with the middle of its foot at (cx, cz), its street (+z) along phi: false where it
       * would stand in a street or a landmark */
      function standFront(name, cx, cz, h, phi, sec, s, back = false) {
        if (TB) return standB(name, cx, cz, h, phi, s, back);
        const F = KT.fronts[name];
        const len = F.width;
        const fw = (lx, lz) => [cx + lx * Math.sin(phi) + lz * Math.cos(phi), cz - lx * Math.cos(phi) + lz * Math.sin(phi)];
        const pts = [];
        for (const a of [-len / 2, -len / 4, 0, len / 4, len / 2]) for (const b of [1.4, -5, -11]) pts.push([a, b]);
        const ok = pts.every(([a, b]) => {
          const [x, z] = fw(a, b);
          return !insideAny(x, z, 1.5) && !blocked(x, z, 1);
        });
        // (on the inside of a bend the backs of two houses may meet: what must be clear is the front half)
        if (!ok || !hallFree(quadOf(fw, -len / 2 + 0.4, len / 2 - 0.4, -5, -0.4)) || !crossFree(quadOf(fw, -len / 2 + 0.3, len / 2 - 0.3, -10.7, -0.3)) || holdsLandmark(quadOf(fw, -len / 2, len / 2, -11, 0))) return false;
        halls.push(quadOf(fw, -len / 2, len / 2, -11, 0));
        // for check.mjs: its foot, and its two side walls (from the street's line to the back)
        plan.halls.push({ q: halls[halls.length - 1], core: quadOf(fw, -len / 2 + 0.4, len / 2 - 0.4, -5, -0.4), ends: [[fw(-len / 2, 0), fw(-len / 2, -11)], [fw(len / 2, 0), fw(len / 2, -11)]], s, back, name, y: h - 0.3, top: F.cornice || 16 });
        {
          const ch = chunkOf(s);
          const y = h - 0.3;
          ch.models.part(kit(name), cx, y, cz, phi, pick(KT.tints?.fronts), pick(KT.tints?.blinds));
          // shops on the ground floors of the busy streets
          if (SHOPS[sec])
            for (const sp of F.shops || []) {
              const sn = ['shopA', 'shopB', 'shopC'][Math.floor(r() * 3)];
              if (r() < 0.35 || !kit(sn)) continue;
              const [x, z] = fw(sp.at[0], sp.at[2]);
              ch.models.part(kit(sn), x, y + sp.at[1], z, phi - (sp.turn || 0) * RAD, ONE, pick(KT.tints?.woodwork));
            }
          // a watchmaker's clock now and then (not on frontB and frontE: a balcony is in the way of their places)
          if (F.clock && name !== 'frontB' && name !== 'frontE' && kit('clockBracket') && SHOPS[sec] && clocks.length < 5 && r() < 0.3) {
            const [x, z] = fw(F.clock.at[0], F.clock.at[2]);
            const c = { x, y: y + F.clock.at[1], z, phi: phi - (F.clock.turn || 0) * RAD };
            clocks.push(c);
            ch.models.part(kit('clockBracket'), c.x, c.y, c.z, c.phi);
          }
          dress(F, fw, y, phi, sec, ch);
          // a post box on the wall, clear of the shops and the door (7 cm before the wall: the courses stand proud)
          if (kit('postBox') && SHOPS[sec] && r() < 0.2) {
            const half = (KT.shop?.width || 8) / 2 + 0.4;
            const cand = [-len / 2 + 1.4, len / 2 - 1.4, 0].filter((x) => (F.shops || []).every((sp) => Math.abs(sp.at[0] - x) > half) && Math.abs((F.door ?? 99) - x) > 1.4 && !(F.gate && x > F.gate.from - 0.6 && x < F.gate.to + 0.6));
            if (cand.length) {
              const [x, z] = fw(cand[Math.floor(r() * cand.length)], 0.07);
              ch.models.part(kit('postBox'), x, h + (KT.postBox?.hang || 1.35), z, phi);
            }
          }
        }
        return true;
      }
      /** the second town's building `name`, the middle of its length of street (wOf) at (cx, cz), its street (+z) along
       * phi: its whole foot clear of the streets, the landmarks, the cross and back streets and the other houses. Its
       * side walls are whole and fit to be seen (meta.driveTownB.sides): no fire wall, no corner block; nothing hung on
       * it (no shops, clocks, flags, garlands or post boxes: they have no places on these fronts) */
      // the cross traffic's ways (drive-town.js crossPath: the tram and the van at each crossing): a long tram's box
      // swept along each, every metre from where it sets off, 0.3 m bigger all round (drive-traffic.js: the new tram at the first
      // crossing is 15.4 m long, the old one at the second 11.5, both 2.3 wide; the van is shorter), which the second
      // town's deep buildings keep out of (on a turn a tram's ends swing well past its rails)
      let crossWays = null;
      const nearWay = (Q) => {
        if (!crossWays) {
          crossWays = [];
          for (const [ci, c] of T.crossings.entries())
            for (const P0 of [T.crossPath(c, 1, -1, 1), T.crossPath(c, -1, 1, -1)]) {
              const hl = (ci === 0 ? 15.4 : 11.5) / 2 + 0.3, hw = 2.3 / 2 + 0.3;
              // from where the traffic sets off on it (drive-traffic.js across: at most 46 m out from the road's edge)
              let u0 = 0;
              while (u0 < P0.len && Math.abs(T.pathAt(P0, u0).b) > c.o.w / 2) u0 += 0.25;
              for (let u = Math.max(0, u0 - 47); u <= P0.len; u += 1) {
                const q = T.pathAt(P0, u);
                const ch = Math.cos(q.head), sh = Math.sin(q.head);
                crossWays.push([[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([a, b]) => [q.x + a * ch - b * sh, q.z + a * sh + b * ch]));
              }
            }
        }
        return crossWays.some((B) => overlaps(Q, B));
      };
      function standB(name, cx, cz, h, phi, s, back) {
        const F = TB.fronts[name];
        const bl = F.beside?.left || 0, br = F.beside?.right || 0;
        const x0 = F.box.from[0], x1 = F.box.to[0], depth = -F.box.from[2];
        const ox = (bl - br) / 2; // its origin from the middle of its length of street
        const fw = (lx, lz) => [cx + (lx + ox) * Math.sin(phi) + lz * Math.cos(phi), cz - (lx + ox) * Math.cos(phi) + lz * Math.sin(phi)];
        const pts = [];
        for (const a of [x0, (3 * x0 + x1) / 4, (x0 + x1) / 2, (x0 + 3 * x1) / 4, x1]) for (const b of [1.4, -5, -depth / 2, -depth]) pts.push([a, b]);
        const ok = pts.every(([a, b]) => {
          const [x, z] = fw(a, b);
          return !insideAny(x, z, 1.5) && !blocked(x, z, 1);
        });
        const fwd = F.box.to[2]; // steps, awnings, cornices and fire escapes before the wall
        const foot = quadOf(fw, x0, x1, -depth, fwd);
        const core = quadOf(fw, x0 + 0.4, x1 - 0.4, -depth + 0.4, -0.4);
        if (!ok || !hallFree(core) || !crossFree(quadOf(fw, x0 + 0.3, x1 - 0.3, -depth + 0.3, fwd - 0.3)) || nearWay(foot) || holdsLandmark(foot)) return false;
        halls.push(foot);
        const wall = quadOf(fw, x0, x1, -depth, 0);
        wallsB.push(wall);
        // its side walls are its own, whole and fit to be seen (meta.driveTownB: sides): dressed, no fire wall on them
        const hw = F.width / 2;
        plan.halls.push({ q: foot, core, ends: [[fw(-hw, 0), fw(-hw, -depth)], [fw(hw, 0), fw(hw, -depth)]], s, back, name, y: h - 0.3, top: F.cornice || 16, dressed: [0, 1], own: true, wall });
        const y = h - 0.3;
        const ch = chunkOf(s);
        const [px, pz] = fw(0, 0);
        plan.items.push({ tag: 'front', name, poly: foot, y0: y, y1: y + (F.top || F.cornice || 16), x: px, z: pz, phi });
        for (const p of F.parts || []) {
          const key = p.picture + (p.masked ? '#m' : '');
          (ch.tex[key] || (ch.tex[key] = builder())).part(D.partB(p.part), px, y, pz, phi);
        }
        if (F.snow && D.partB(F.snow)) ch.models.part(D.partB(F.snow), px, y, pz, phi);
        return true;
      }
      /** a villa in its garden behind a picket fence on the pavement's back line: returns the length used */
      function modelVilla(s, side, set) {
        const name = r() < 0.5 || !kit('villaB') ? 'villa' : 'villaB';
        const V = KT.villas[name];
        const G = V?.garden;
        if (!G) return 12;
        const len = G.width;
        const q = T.pointAt(s + len / 2);
        const phi = q.psi - side * (Math.PI / 2);
        const back = set + G.fence; // the house's wall stands `fence` metres behind the fence
        const mx = (G.from[0] + G.to[0]) / 2; // the plot's middle, along
        const ox = q.x - Math.sin(q.psi) * side * back - mx * Math.sin(phi), oz = q.z + Math.cos(q.psi) * side * back + mx * Math.cos(phi);
        const fw = (lx, lz) => [ox + lx * Math.sin(phi) + lz * Math.cos(phi), oz - lx * Math.cos(phi) + lz * Math.sin(phi)];
        const pts = [];
        for (const a of [G.from[0], mx, G.to[0]]) for (const b of [G.to[1], -5, G.from[1]]) pts.push([a, b]);
        const ok = pts.every(([a, b]) => {
          const [x, z] = fw(a, b);
          return !insideAny(x, z, 1) && !blocked(x, z, 1);
        });
        if (ok) {
          const ch = chunkOf(s);
          const y = q.h - 0.25;
          ch.models.part(kit(name), ox, y, oz, phi, pick(KT.tints?.villas), pick(KT.tints?.blinds));
          const fence = pick(KT.tints?.fences);
          if (kit('fencePicket'))
            for (const f of G.sections || []) {
              const [x, z] = fw(f.at[0], f.at[2]);
              ch.models2.part(kit('fencePicket'), x, y, z, phi - (f.turn || 0) * RAD, ONE, fence);
            }
          if (kit('gatePost') && G.gate) {
            const [x, z] = fw(G.gate.at[0], G.gate.at[2]);
            ch.models2.part(kit('gatePost'), x, y, z, phi - (G.gate.turn || 0) * RAD);
          }
          // a park tree in the garden behind
          if (kit('treePark') && r() < 0.6) {
            const [x, z] = fw(G.from[0] + 4 + r() * 4, G.from[1] + 4);
            ch.models2.part(kit('treePark'), x, y, z, r() * Math.PI * 2);
          }
        }
        return len + 0.5 + r() * 3;
      }

      // the corner blocks (frontCorner) at both sides of every mouth, where the L of their two fronts is clear of
      // the streets; the fronts keep out of the mouths and the corners. A row of fronts that ends without a street
      // corner, a landmark or another row ends in one too: no house shows a blank side
      const reserved = { '-1': [], 1: [] };
      const corners = { '-1': [], 1: [] }; // where corner blocks stand: [s0, s1]
      const CF = KT.fronts?.frontCorner;
      const WING = (CF?.corner?.wing || 16) - 0.5;
      /** a corner block at sc on `side`, its street wing running from sc along dir (±1): the s it ends at, or null */
      function cornerAt(sc, side, dir, fr = null) {
        if (TB || !kit('frontCorner') || !CF) return null;
        const q = T.pointAt(sc);
        // fr: a cross street's own frame (its corner foot o, u along the route, v away from it)
        const o = fr ? fr.o : P(sc, side * (q.w / 2 + 4.5));
        // its wing along the route runs on the chord of the fronts' line, so that its end meets the row's next house
        // on a bend too; the other wing square to it, away from the route
        let se = sc + dir * (WING + 0.5);
        let e = P(se, side * (T.pointAt(se).w / 2 + 4.5));
        for (let it = 0; it < 4; it++) {
          const L = Math.hypot(e.x - o.x, e.z - o.z) || 1;
          se = sc + ((se - sc) * (WING + 0.5)) / L;
          e = P(se, side * (T.pointAt(se).w / 2 + 4.5));
        }
        const eL = Math.hypot(e.x - o.x, e.z - o.z) || 1;
        const u = [(e.x - o.x) / eL, (e.z - o.z) / eL]; // along the route, into the row
        const out = [-Math.sin(q.psi) * side, Math.cos(q.psi) * side];
        const v = -u[1] * out[0] + u[0] * out[1] >= 0 ? [-u[1], u[0]] : [u[1], -u[0]]; // away from the route
        // its +x and +z are the two fronts' runs; +z is +x turned a quarter to the right (x, z) -> (−z, x)
        const [X, Z] = -u[1] * v[0] + u[0] * v[1] > 0 ? [u, v] : [v, u];
        const phi = Math.atan2(Z[1], Z[0]);
        const fw = (a, b) => [o.x + a * X[0] + b * Z[0], o.z + a * X[1] + b * Z[1]];
        const ok = [[1.5, 1], [8, 1], [WING, 1], [WING, 10.5], [8, 10.5], [1, 8], [1, WING], [10.5, WING], [10.5, 8], [10.5, 10.5]].every(([a, b]) => {
          const [x, z] = fw(a, b);
          return !insideAny(x, z, 0.8) && !blocked(x, z, 1);
        });
        const wings = [quadOf(fw, 0, WING + 0.5, 0, 11), quadOf(fw, 0, 11, 0, WING + 0.5)];
        if (!ok || !hallFree(quadOf(fw, 0.4, WING, 0.4, 10.6)) || !hallFree(quadOf(fw, 0.4, 10.6, 0.4, WING)) || !crossFree(quadOf(fw, 0.4, WING, 0.4, 10.6)) || !crossFree(quadOf(fw, 0.4, 10.6, 0.4, WING)) || wings.some(holdsLandmark)) {
          const why = [[1.5, 1], [8, 1], [WING, 1], [WING, 10.5], [8, 10.5], [1, 8], [1, WING], [10.5, WING], [10.5, 8], [10.5, 10.5]].filter(([a, b]) => {
            const [x, z] = fw(a, b);
            return insideAny(x, z, 0.8) || blocked(x, z, 1);
          }).map(([a, b]) => `${X === u ? 'along' : 'away'}:${a},${b}`);
          (plan.cornerFails || (plan.cornerFails = [])).push({ s: Math.round(sc), side, dir, why: why.join(' ') || 'hall' });
          return null;
        }
        halls.push(...wings);
        // the wing along the route must close against its row; the one away from it ends at the yards, seen from behind
        const alongX = X === u;
        // (far: the end of the wing away from the route, seen down the side street: dressed, not checked)
        const ex = [[fw(WING + 0.5, 0), fw(WING + 0.5, 11)]], ez = [[fw(0, WING + 0.5), fw(11, WING + 0.5)]];
        const cy = o.h - 0.3, ct = CF.cornice || 17;
        plan.halls.push({ q: wings[0], core: quadOf(fw, 0.4, WING, 0.4, 10.6), ends: alongX ? ex : [], far: alongX ? [] : ex, s: sc, name: 'frontCorner', y: cy, top: ct }, { q: wings[1], core: quadOf(fw, 0.4, 10.6, 0.4, WING), ends: alongX ? [] : ez, far: alongX ? ez : [], s: sc, name: 'frontCorner', y: cy, top: ct });
        const ch = chunkOf(sc);
        const y = o.h - 0.3;
        ch.models.part(kit('frontCorner'), o.x, y, o.z, phi, pick(KT.tints?.fronts), pick(KT.tints?.blinds));
        dress(CF, fw, y, phi, sectionAt(sc), ch);
        // where its wing along the route ends, at the line of the fronts
        const we = T.locate(o.x + u[0] * (WING + 0.5), o.z + u[1] * (WING + 0.5));
        const a1 = we ? we.s : sc + dir * (WING + 0.5);
        const rg = [Math.min(sc, a1), Math.max(sc, a1)];
        reserved[side].push(rg);
        corners[side].push(rg);
        return a1;
      }
      for (const m of MOUTHS) {
        for (const side of m.sides) {
          reserved[side].push([m.s - m.half - 4.5, m.s + m.half + 4.5]);
          if (m.corners === false) continue; // the Palace's porch: no town at the Palace
          const c = T.crossings.find((x) => Math.abs(x.s - m.s) < 0.5);
          for (const dir of [-1, 1]) {
            // at a crossing: square to the cross street
            const fr = c && {
              o: Object.assign(c.at(dir * (c.half + c.walk), side * (c.o.w / 2 + 4.5)), { h: c.o.h }),
              u: [Math.cos(c.o.psi) * dir, Math.sin(c.o.psi) * dir],
              v: [-Math.sin(c.o.psi) * side, Math.cos(c.o.psi) * side],
            };
            cornerAt(m.s + dir * (m.half + 4.5), side, dir, fr);
          }
        }
      }
      // what stands beside each section: 'fronts', 'park' (bare trees), 'villas', 'open'
      const SIDES = {
        1: ['park', 'park'],
        2: ['fronts', 'park'], // the University on the left, Studenterlunden on the right
        3: ['fronts', 'fronts'],
        4: ['fronts', 'fronts'],
        5: ['fronts', 'fronts'],
        6: ['fronts', 'fronts'],
        7: ['fronts', 'fronts'],
        8: ['villas', 'villas'],
        9: ['fronts', 'fronts'], // the brewery on the right, the fronts closing up to it
      };
      // the rows of modelled fronts: where a front's whole depth is clear of the streets, the landmarks and the
      // corners, from end to end. An open end gets a corner block; the row between is filled with fronts measured
      // along their faces (wider apart on the outside of a bend, closer on the inside), and what is left over, less
      // than a front, is a board fence (yardWall) between two of them
      // a board fence of stained boards between posts, capped, and on its street face posters pasted up (the four of
      // the fire walls' advertisements): never a bare slab
      const boards = ['#5d4a36', '#544231', '#665240', '#4e3d2d'].map((c) => lin(c));
      const fencePost = lin('#3b2d21'), fenceCap = lin('#30251b');
      const posters = []; // [P0, P1, y0, y1, k]: pasted on the fences, drawn with the fire walls' advertisements
      let nPoster = 0;
      /** a board fence on `side` along the face line from s0 to s1: boards to 3.6 m, posts every 2.4 m */
      function yardWall(s0, s1, side) {
        if (s1 - s0 < 0.05) return;
        const n = Math.max(1, Math.ceil((s1 - s0) / 2.4));
        const at = [];
        for (let i = 0; i <= n; i++) {
          const s = s0 + ((s1 - s0) * i) / n;
          at.push({ s, ...P(s, side * (T.pointAt(s).w / 2 + 4.5)) });
        }
        const run = Math.hypot(at[n].x - at[0].x, at[n].z - at[0].z);
        for (let i = 0; i < n; i++) {
          const a = at[i], b = at[i + 1];
          const L = Math.hypot(b.x - a.x, b.z - a.z);
          if (L < 0.02) continue;
          const ps = Math.atan2(b.z - a.z, b.x - a.x);
          const ch = chunkOf(a.s);
          const y = Math.min(a.h, b.h) - 0.3, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
          // the boards, each a little proud or back of the next
          const nb = Math.max(1, Math.round(L / 0.55));
          for (let k = 0; k < nb; k++) {
            const x0 = -L / 2 + (L * k) / nb, x1 = -L / 2 + (L * (k + 1)) / nb;
            const j = ((k * 7 + i * 3) % 4);
            const dz = (j - 1.5) * 0.008;
            ch.fronts.box(mx, y, mz, ps, x0, x1, -0.05 + dz, 0.05 + dz, 0, 3.6 - (j % 2) * 0.04, boards[j], fenceCap);
            plan.items[plan.items.length - 1].name = 'yardWall';
          }
          // the cap along the top, and a post at its start (and its end, for the last)
          ch.fronts.box(mx, y, mz, ps, -L / 2, L / 2, -0.09, 0.09, 3.56, 3.68, fenceCap);
          plan.items[plan.items.length - 1].name = 'yardWall';
          for (const [q, e] of i === n - 1 ? [[a, -L / 2], [b, L / 2]] : [[a, -L / 2]]) {
            ch.fronts.box(mx, y, mz, ps, e - 0.09, e + 0.09, -0.11, 0.11, 0, 3.8, fencePost, fenceCap);
            plan.items[plan.items.length - 1].name = 'yardWall';
          }
          // a poster on every third bay of a fence long enough, on the face toward the street
          if (run >= 5 && L > 1.8 && i % 3 === (n > 2 ? 1 : 0)) {
            const c = P((a.s + b.s) / 2, 0);
            let nx = -Math.sin(ps), nz = Math.cos(ps);
            if ((c.x - mx) * nx + (c.z - mz) * nz < 0) [nx, nz] = [-nx, -nz];
            const w = Math.min(L - 0.4, 2.0) / 2, ux = Math.cos(ps), uz = Math.sin(ps), o = 0.075;
            const A = [mx - ux * w + nx * o, mz - uz * w + nz * o], B = [mx + ux * w + nx * o, mz + uz * w + nz * o];
            const [P0, P1] = (B[0] - A[0]) * nz - (B[1] - A[1]) * nx > 0 ? [A, B] : [B, A];
            posters.push([P0, P1, y + 1.0, y + 3.0, nPoster++ % 4]);
          }
        }
      }
      const faceK = (s, side) => 1 - side * (T.pointAt(s).w / 2 + 4.5) * (main.k[Math.min(main.n - 1, Math.max(0, Math.round(s / Town.STEP)))] || 0);
      /** the s at which a face of length L starting at s ends */
      const faceEnd = (s, side, L) => {
        let e = s, got = 0;
        for (;;) {
          const k = 0.25 * Math.max(0.3, faceK(e, side));
          if (got + k >= L) return e + (0.25 * (L - got)) / k;
          got += k;
          e += 0.25;
        }
      };
      const faceLen = (s0, s1, side) => {
        let got = 0;
        for (let s = s0; s < s1; s += 0.25) got += Math.min(0.25, s1 - s) * Math.max(0.3, faceK(s, side));
        return got;
      };
      const kindAt = (s, side) => SIDES[sectionAt(s)][side < 0 ? 0 : 1];
      const clearAt = (s, side) => {
        const set = T.pointAt(s).w / 2 + 4.5;
        return [1.4, -5, -11].every((b) => {
          const q = P(s, side * (set - b));
          return !insideAny(q.x, q.z, 1.5) && !blocked(q.x, q.z, 1);
        });
      };
      const shut = (s, side) => corners[side].some(([a, b]) => s >= a - 1.5 && s <= b + 1.5) || [-1, -3, -5].some((b) => {
        const q = P(s, side * (T.pointAt(s).w / 2 + 4.5 - b));
        return blocked(q.x, q.z, 1.5);
      });
      if (FRONTS.length) {
        const widths = FRONTS.map((n) => wOf(n));
        const minW = Math.min(...widths);
        for (const side of [-1, 1]) {
          // the runs of s where a front can stand
          const runs = [];
          let a = null;
          for (let s = 2; s <= T.finish + 30; s += 1) {
            const ok = kindAt(s, side) === 'fronts' && !reserved[side].some(([x, y]) => s >= x && s <= y) && clearAt(s, side);
            if (ok && a === null) a = s;
            if (!ok && a !== null) {
              runs.push([a, s - 1]);
              a = null;
            }
          }
          if (a !== null) runs.push([a, T.finish + 30]);
          for (let [a0, a1] of runs) {
            // a run that begins or ends at a corner block begins or ends at its wing's very end: the two touch
            for (const [x, y] of corners[side]) {
              if (y <= a0 + 0.01 && a0 - y < 2.5) a0 = y + 0.05;
              if (x >= a1 - 0.01 && x - a1 < 2.5) a1 = x - 0.05;
            }
            if (a1 - a0 < 4) continue;
            const sec = sectionAt((a0 + a1) / 2);
            // its ends: closed by a corner block or a landmark beside them, else a corner block of its own
            if (!shut(a0 - 2, side) && a1 - a0 > WING + 2) {
              const e = cornerAt(a0, side, 1);
              if (e !== null) a0 = e + 0.05;
            }
            if (!shut(a1 + 2, side) && a1 - a0 > WING + 2) {
              const e = cornerAt(a1, side, -1);
              if (e !== null) a1 = e - 0.05;
            }
            // the fronts in between: each picked so that what then remains is nothing or room for another; where none
            // stands (a street or a house in the way), a metre on, and a board fence over what was passed
            let s = a0, wallFrom = null;
            while (s < a1 - 0.5) {
              const left = faceLen(s, a1, side);
              if (left < minW) break;
              let fit = FRONTS.filter((n) => {
                const rest = left - wOf(n) - 0.05;
                return rest >= -0.1 && (rest < 1.8 || rest >= minW);
              });
              if (!fit.length) fit = FRONTS.filter((n) => wOf(n) <= left);
              // the second town mixed by street: the tall blocks on the wide streets, the low ones and the small
              // houses in the narrow ones
              const isOld = (n) => /^nbOld/.test(n);
              if (TB) {
                const wide = T.pointAt(s).w >= 12;
                const pref = fit.filter((n) => (wide ? KF[n].cornice >= 15 && !isOld(n) : KF[n].cornice < 17 || KF[n].width <= 12));
                if (pref.length) fit = pref;
              }
              // on a bend a straight front stands out of the curved line of its row by L² / 8R at its ends: keep that
              // under 0.6 m, or take the narrowest
              {
                const k = Math.abs(main.k[Math.min(main.n - 1, Math.round((s + 8) / Town.STEP))] || 0) / Math.max(0.3, faceK(s + 8, side));
                const maxL = k > 1e-4 ? Math.sqrt((8 * 0.6) / k) : 99;
                const flat = fit.filter((n) => wOf(n) <= maxL);
                if (flat.length) fit = flat;
                else if (fit.length) {
                  const w = Math.min(...fit.map((n) => wOf(n)));
                  fit = fit.filter((n) => wOf(n) === w);
                }
              }
              for (let i = fit.length - 1; i > 0; i--) {
                const j = Math.floor(r() * (i + 1));
                [fit[i], fit[j]] = [fit[j], fit[i]];
              }
              // the three small old houses now and then, between the blocks: tried last unless their turn comes up
              if (TB && r() > 0.25) fit = [...fit.filter((n) => !isOld(n)), ...fit.filter(isOld)];
              let put = false;
              for (const n of fit) {
                const e = faceEnd(s, side, wOf(n));
                if (!modelFront(s, side, sectionAt(s), T.pointAt(s).w / 2 + 4.5, n, e - s)) continue;
                if (wallFrom !== null) yardWall(wallFrom, s, side);
                wallFrom = null;
                s = faceEnd(e, side, 0.05);
                put = true;
                break;
              }
              if (!put) {
                if (wallFrom === null) wallFrom = s;
                s += 1;
              }
            }
            if (wallFrom !== null) yardWall(wallFrom, s, side);
            if (a1 - s > 0.6) yardWall(s, a1, side);
          }
        }
      }
      // the fronts: blocks of houses along each side, each 14 to 22 m wide, set back past the pavement
      for (const side of [-1, 1]) {
        let s = 2;
        while (s < T.finish - 8) {
          const sec = sectionAt(s);
          const rv = reserved[side].find(([a, b]) => s >= a - 0.01 && s < b);
          if (rv) {
            s = rv[1] + 0.2;
            continue;
          }
          const nextR = Math.min(1e9, ...reserved[side].filter(([a]) => a > s).map(([a]) => a));
          const room = nextR - s;
          const kind = SIDES[sec][side < 0 ? 0 : 1];
          const p = T.pointAt(s);
          const set = p.w / 2 + 4.5;
          // the modelled fronts, villas and trees (10.2)
          if (kind === 'fronts' && FRONTS.length) {
            s += 1; // the rows above
            continue;
          }
          if (kind === 'villas' && kit('villa') && KT.villas) {
            const used = modelVilla(s, side, set);
            // the gardens' trees behind the villas, three deep: what the views between the villas end in
            if (kit('treePark'))
              for (let a = 0; a < used; a += 9)
                for (const extra of [30, 42, 56]) {
                  const q = T.pointAt(s + a + r() * 4);
                  const d = set + extra + (r() - 0.5) * 5;
                  const x = q.x - Math.sin(q.psi) * side * d, z = q.z + Math.cos(q.psi) * side * d;
                  if (insideAny(x, z, 3) || blocked(x, z, 3) || inHalls(x, z) || nearOpening(x, z)) continue;
                  chunkOf(s).models2.part(kit('treePark'), x, q.h - 0.15, z, r() * Math.PI * 2);
                }
            s += used;
            continue;
          }
          if (kind === 'park' && kit('treeLinden')) {
            const ch = chunkOf(s);
            // the avenue's two rows at the street, and the park behind them, deep enough to close its views
            for (const extra of [0, 7, 16, 26, 37, 49, 62, 76]) {
              const q = T.pointAt(s + extra * 0.4 + (extra > 7 ? (r() - 0.5) * 6 : 0));
              const d = set + extra + (extra > 7 ? (r() - 0.5) * 4 : 0);
              const x = q.x - Math.sin(q.psi) * side * d, z = q.z + Math.cos(q.psi) * side * d;
              if (insideAny(x, z, 2) || blocked(x, z, 3) || inHalls(x, z) || nearOpening(x, z)) continue;
              const name = extra && sec !== 1 && kit('treePark') ? 'treePark' : 'treeLinden';
              ch.models2.part(kit(name), x, q.h - 0.15, z, r() * Math.PI * 2); // each turned its own way
            }
            s += 11;
            continue;
          }
          if (kind === 'fronts' || kind === 'villas' || kind === 'wall') {
            const villa = kind === 'villas';
            const len = villa ? 11 + r() * 4 : kind === 'wall' ? 24 : 14 + r() * 8;
            if (s + len > nextR) {
              s = nextR;
              continue;
            }
            const q = T.pointAt(s + len / 2);
            const back = villa ? set + 6 : set;
            const cx = q.x - Math.sin(q.psi) * side * back, cz = q.z + Math.cos(q.psi) * side * back;
            // the front's corners must stay out of every street
            const c = Math.cos(q.psi), sn = Math.sin(q.psi);
            const corner = (a, b) => [cx + a * c - b * sn * side, cz + a * sn + b * c * side];
            const ok = [[-len / 2, 0], [len / 2, 0], [-len / 2, 12], [len / 2, 12]].every(([a, b]) => {
              const [x, z] = corner(a, b);
              return !insideAny(x, z, 1.5) && !blocked(x, z, 1);
            });
            if (ok) {
              const ch = chunkOf(s);
              if (kind === 'wall') {
                ch.fronts.box(cx, q.h - 0.3, cz, q.psi, -len / 2, len / 2, side < 0 ? -1 : 0, side < 0 ? 0 : 1, 0, 3.4, C.brick, C.roof, 3.5, 3.2);
              } else {
                const floors = villa ? 2 : 4 + Math.floor(r() * 2);
                const h = floors * 3.2 + (villa ? 0.5 : 1.2);
                const depth = villa ? 9 : 14;
                const colr = villa ? lin(['#c9a27a', '#d8cbb0', '#8c6e52', '#b84f3b'][Math.floor(r() * 4)]) : C.fronts[Math.floor(r() * C.fronts.length)];
                ch.fronts.box(cx, q.h - 0.3, cz, q.psi, -len / 2, len / 2, side < 0 ? -depth : 0, side < 0 ? 0 : depth, 0, h, colr, colr, 3.5, 3.2);
                // the roof: snow, a little proud of the walls
                ch.roofs.box(cx, q.h - 0.3, cz, q.psi, -len / 2 - 0.2, len / 2 + 0.2, side < 0 ? -depth - 0.3 : -0.3, side < 0 ? 0.3 : depth + 0.3, h, h + (villa ? 2.2 : 0.6), C.roof);
              }
            }
            s += len + (villa ? 6 + r() * 6 : kind === 'wall' ? 0.5 : 0.2);
          } else if (kind === 'park') {
            // bare lindens in a row, two rows deep
            const ch = chunkOf(s);
            for (const extra of [0, 7]) {
              const q = T.pointAt(s + extra * 0.4);
              const d = set + extra;
              const x = q.x - Math.sin(q.psi) * side * d, z = q.z + Math.cos(q.psi) * side * d;
              if (insideAny(x, z, 2)) continue;
              ch.things.tube(x, q.h, z, -0.3, 3.2, 0.22, 0.16, C.trunk).tube(x, q.h, z, 2.6, 8.5, 2.6, 0.6, C.crown, 7);
            }
            s += 11;
          } else s += 10;
        }
      }
      // the back streets behind the crossings: a row of fronts on their far sides, looking back at the route; what the
      // cross street's view ends in
      for (const c of T.crossings) {
        for (const side of [-1, 1]) {
          const bf = side * (c.back + c.backHalf + 2.5); // the fronts' feet
          const phi = c.o.psi - side * (Math.PI / 2); // their +z towards the route
          // on past the back street's ends, so that the views along the route's side streets end in them too; where a
          // front cannot stand (a street, a landmark, a house), the next a metre on
          let a = -c.reach - 26;
          while (a < c.reach + 26) {
            const fit = FRONTS.filter((n) => a + wOf(n) <= c.reach + 28);
            if (!fit.length) break;
            if (TB) {
              // the second town: each of its buildings tried in turn (a deep one may not fit where a shallow one does)
              for (let i = fit.length - 1; i > 0; i--) {
                const j = Math.floor(r() * (i + 1));
                [fit[i], fit[j]] = [fit[j], fit[i]];
              }
              const n = fit.find((n) => {
                const m = c.at(a + wOf(n) / 2, bf);
                return standFront(n, m.x, m.z, c.o.h, phi, sectionAt(c.s), c.s, true);
              });
              a += n ? wOf(n) + 0.2 : 1;
              continue;
            }
            const n = fit[Math.floor(r() * fit.length)];
            const L = wOf(n);
            const m = c.at(a + L / 2, bf);
            if (standFront(n, m.x, m.z, c.o.h, phi, sectionAt(c.s), c.s, true)) a += L + 0.2;
            else a += 1;
          }
        }
      }

      // the second town has no corner blocks: along each cross street, between the route's rows and the back street,
      // its buildings face the cross street where there is room (behind a row's shallow house, beside a deep one)
      if (TB)
        for (const c of T.crossings) {
          const AW = c.half + c.walk;
          for (const side of [-1, 1])
            for (const dir of [-1, 1]) {
              const phi = c.o.psi + (dir > 0 ? Math.PI : 0); // its street (+z) towards the cross street's middle
              let b = c.o.w / 2 + 4.5;
              const end = c.back - c.backHalf - 2.5;
              while (b < end - 4) {
                const fit = FRONTS.filter((n) => b + wOf(n) <= end);
                if (!fit.length) break;
                for (let i = fit.length - 1; i > 0; i--) {
                  const j = Math.floor(r() * (i + 1));
                  [fit[i], fit[j]] = [fit[j], fit[i]];
                }
                // (its length of street runs away from the route: its left end at b when it faces back along the route)
                const n = fit.find((n) => {
                  const m = c.at(dir * AW, side * (b + wOf(n) / 2));
                  return standFront(n, m.x, m.z, c.o.h, phi, sectionAt(c.s), c.s, true);
                });
                b += n ? wOf(n) + 0.2 : 1;
              }
            }
        }

      // the shut side streets end, past their corner blocks, in a house across them, looking back at the route
      for (const m of MOUTHS) {
        if (m.open) continue;
        for (const side of m.sides) {
          const q = T.pointAt(m.s);
          const set = q.w / 2 + 4.5 + WING + 1.5; // the fronts' line, beyond the corners' wings
          const phi = q.psi - side * (Math.PI / 2);
          for (const n of TB ? FRONTS.filter((n) => wOf(n) >= 10 && wOf(n) <= 13) : ['frontB', 'frontD', 'frontA'].filter((n) => KT.fronts?.[n] && kit(n))) {
            const f = T.pointAt(m.s, side * set);
            if (standFront(n, f.x, f.z, q.h, phi, sectionAt(m.s), m.s, true)) break;
          }
        }
      }

      // the fire walls: where a house's side wall has no neighbour against it (the end of a row, a gap of a yard, the
      // far end of a corner block down its side street), the side wall is a plastered fire wall, weathered, and on
      // some of them an advertisement painted on the plaster, as on the gables of Oslo
      {
        const all = plan.halls.map((h) => h.q);
        const inQ = (x, z, P) => {
          let c = false;
          for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
            const [xi, zi] = P[i], [xj, zj] = P[j];
            if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
          }
          return c;
        };
        const LMP = (LM?.list || []).filter((p) => p.poly).map((p) => p.poly);
        const plaster = ['#b9a98d', '#aa9c86', '#c1b192', '#a29482', '#b5a184'].map((c) => lin(c));
        const fire = builder('gable');
        const ads = builder('gable');
        let nAds = 0;
        for (const H of plan.halls) {
          if (H.y == null || H.own) continue;
          const [hx, hz] = [H.q.reduce((s, p) => s + p[0], 0) / 4, H.q.reduce((s, p) => s + p[1], 0) / 4];
          for (const [ei, [a, b]] of [...H.ends, ...(H.far || [])].entries()) {
            const ex = b[0] - a[0], ez = b[1] - a[1], el = Math.hypot(ex, ez);
            let nx = -ez / el, nz = ex / el;
            if (((a[0] + b[0]) / 2 - hx) * nx + ((a[1] + b[1]) / 2 - hz) * nz < 0) [nx, nz] = [-nx, -nz];
            // how far from the street end is it bare (0.6 m out)?
            let bare = 0;
            for (let dd = 0.3; dd <= el; dd += 0.5) {
              const x = a[0] + (ex / el) * dd + nx * 0.6, z = a[1] + (ez / el) * dd + nz * 0.6;
              if (all.some((P) => P !== H.q && inQ(x, z, P)) || LMP.some((P) => inQ(x, z, P))) break;
              bare = dd;
            }
            if (bare < 1.5) continue;
            if (ei < H.ends.length) (H.dressed || (H.dressed = [])).push(ei);
            const y0 = H.y - 0.4, y1 = H.y + H.top + 0.1, o = 0.05;
            const A = [a[0] + nx * o, a[1] + nz * o], B = [b[0] + nx * o, b[1] + nz * o];
            // facing out (nx, nz): its corners counter-clockwise seen from outside
            const [P0, P1] = (B[0] - A[0]) * nz - (B[1] - A[1]) * nx > 0 ? [A, B] : [B, A];
            const col = plaster[Math.floor(r() * plaster.length)];
            const dark = col.map((v) => v * 0.78);
            fire.quad([P0[0], y0, P0[1]], [P1[0], y0, P1[1]], [P1[0], y1, P1[1]], [P0[0], y1, P0[1]], [dark, dark, col, col]);
            // the coping along its top, a little proud and darker
            const cp = col.map((v) => v * 0.62);
            const Q0 = [P0[0] + nx * 0.12, P0[1] + nz * 0.12], Q1 = [P1[0] + nx * 0.12, P1[1] + nz * 0.12];
            fire.quad([Q0[0], y1 - 0.5, Q0[1]], [Q1[0], y1 - 0.5, Q1[1]], [Q1[0], y1, Q1[1]], [Q0[0], y1, Q0[1]], cp);
            // an advertisement on each one that is bare enough to carry it, between the second and fourth floors
            if (el > 7 && bare > 6) {
              const k = nAds++ % 4;
              const u0 = (k % 2) * 0.5, v0 = k < 2 ? 0.5 : 0;
              const m0 = 1.2, m1 = el - 1.2, ya = H.y + 5.2, yb = H.y + Math.min(H.top - 2, 11.5);
              const at = (d) => [P0[0] + ((P1[0] - P0[0]) / el) * d + nx * 0.03, P0[1] + ((P1[1] - P0[1]) / el) * d + nz * 0.03];
              const L0 = at(m0), L1 = at(m1);
              ads.quad([L0[0], ya, L0[1]], [L1[0], ya, L1[1]], [L1[0], yb, L1[1]], [L0[0], yb, L0[1]], [1, 1, 1], [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v0 + 0.5], [u0, v0 + 0.5]]);
            }
          }
        }
        const fg = fire.geometry();
        const fm = W.lambert();
        group.add(new Mesh(fg, fm));
        owned.push(fg, fm);
        // the posters on the board fences
        for (const [P0, P1, ya, yb, k] of posters) {
          const u0 = (k % 2) * 0.5, v0 = k < 2 ? 0.5 : 0;
          ads.quad([P0[0], ya, P0[1]], [P1[0], ya, P1[1]], [P1[0], yb, P1[1]], [P0[0], yb, P0[1]], [1, 1, 1], [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v0 + 0.5], [u0, v0 + 0.5]]);
          nAds++;
        }
        if (nAds) {
          const ag = ads.geometry();
          const am = W.lambert({ map: W.texture(pictures().gableAds) });
          group.add(new Mesh(ag, am));
          owned.push(ag, am);
        }
      }

      // the gardens of the villas' quarter run on into a wood of bare trees behind them, out to where the haze takes
      // them: what the views between the villas and over the hairpin's outside end in
      // (its own numbers: the wood stays the same whatever is drawn before it)
      if (kit('treePark')) {
        const rw = rng(4471);
        for (let s = T.secStart[7] - 10; s < T.secStart[8] + 10; s += 4)
          for (const side of [-1, 1])
            for (const extra of [24, 32, 40, 49, 58, 68, 79, 91, 104, 118, 133]) {
              const q = T.pointAt(s + (rw() - 0.5) * 4);
              const d = side * (q.w / 2 + 4.5 + extra + (rw() - 0.5) * 4);
              const x = q.x - Math.sin(q.psi) * d, z = q.z + Math.cos(q.psi) * d;
              if (insideAny(x, z, 3) || blocked(x, z, 2.5) || inHalls(x, z) || !free(x, z, 2.5)) continue;
              take(x, z, 2.5);
              chunkOf(s).models2.part(kit('treePark'), x, q.h - 0.15 - Math.min(1.5, extra / 60), z, rw() * Math.PI * 2);
            }
      }

      // lamp posts on both pavements, staggered, every 32 m
      for (let s = PORCH + 10, k = 0; s < T.finish; s += 16, k++) {
        const side = k % 2 ? 1 : -1;
        const p = T.pointAt(s);
        const d = side * (p.w / 2 + 2.4);
        const x = p.x - Math.sin(p.psi) * d, z = p.z + Math.cos(p.psi) * d;
        if (insideAny(x, z, 0.6) || blocked(x, z, 0.5) || inMouth(s, side, 1)) continue;
        const ch = chunkOf(s);
        take(x, z, 0.5);
        if (kit('lampPost')) {
          // its neck over the street (−z to the street)
          const phi = p.psi + side * (Math.PI / 2);
          ch.models.part(kit('lampPost'), x, p.h, z, phi);
          if (kit('lampGlobe')) ch.models.part(kit('lampGlobe'), x, p.h, z, phi);
          continue;
        }
        ch.things.tube(x, p.h, z, 0, 5.0, 0.09, 0.06, C.lamp).box(x, p.h, z, p.psi, -0.25, 0.25, -0.25, 0.25, 5.0, 5.5, C.lamp).box(x, p.h, z, p.psi, -0.15, 0.15, -0.15, 0.15, 4.75, 5.0, C.glass);
      }
      // St. Olavs plass: the heaps of cleared snow in the middle of the ring, beside the way across
      {
        const s4 = T.secStart[3];
        const mid = T.pointAt(s4 + 45 * RAD * 14 + (189 / 2) * RAD * 17, -17);
        const ch = chunkOf(s4 + 40);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.3;
          const x = mid.x + Math.cos(a) * 7, z = mid.z + Math.sin(a) * 7;
          if (insideAny(x, z, 1.5)) continue;
          if (kit('snowHeap')) ch.models.part(kit('snowHeap'), x, mid.h - 0.2, z, r() * Math.PI * 2);
          else ch.things.tube(x, mid.h - 0.2, z, 0, 2.2, 2.6, 0.4, C.bank, 7);
        }
      }

      // ---------- the street furniture (7.3): on the pavements behind the banks, where the car never reaches ----------
      // (the people crossing the street keep their way: nothing within 3.5 m of where they cross)
      let crossS = [];
      try {
        const tr0 = globalThis.DriveTraffic?.create(T, { seed: 1, difficulty: 'hard' });
        crossS = (tr0?.items || []).filter((it) => it.person && it.mode === 'across').map((it) => it.s);
        // the parked and standing cars keep their places at the kerb: no pole or box in them (with the second kit, its
        // cars' places as well: a street is built for the traffic it will have)
        const tr1 = VEH === 'new' ? globalThis.DriveTraffic?.create(T, { seed: 1, difficulty: 'hard', vehicles: 'new' }) : null;
        for (const it of [...(tr0?.items || []), ...(tr1?.items || [])]) if (it.mode === 'still' && !it.person && it.x != null) take(it.x, it.z, (it.len || 4.4) / 2 + 0.3);
      } catch (e) {
        crossS = [];
      }
      const pathFree = (s) => crossS.every((k) => Math.abs(k - s) > 3.5);
      /** a free spot on the pavement near s on `side`, `out` past the kerb: null if none within 12 m */
      const pavement = (s, side, out, rad) => {
        for (let k = 0; k <= 12; k += 1.5)
          for (const sg of k ? [1, -1] : [1]) {
            const ss = s + sg * k;
            if (ss < PORCH + 5 || ss > T.finish + 20 || inMouth(ss, side, rad + 1) || !pathFree(ss)) continue;
            const q = P(ss, side * (T.pointAt(ss).w / 2 + out));
            if (insideAny(q.x, q.z, rad + 0.3) || blocked(q.x, q.z, rad + 0.5) || !free(q.x, q.z, rad)) continue;
            take(q.x, q.z, rad);
            return Object.assign(q, { s: ss });
          }
        return null;
      };
      const S = (n) => T.secStart[n - 1];
      /** a part on the pavement: its +z to the street, or (kerb) its −z to the street */
      const put = (name, s, side, out, rad, o2 = {}) => {
        if (!kit(name)) return null;
        const q = pavement(s, side, out, rad);
        if (!q) return null;
        const phi = o2.kerb ? q.psi + side * (Math.PI / 2) : q.psi - side * (Math.PI / 2);
        chunkOf(q.s)[o2.both ? 'models2' : 'models'].part(kit(name), q.x, q.h, q.z, phi, o2.paint || ONE, o2.second || ONE);
        return q;
      };
      // kiosks and telephone boxes where people are about
      for (const [s, side] of [[S(2) + 85, 1], [S(5) + 40, -1], [T.crossings[1].s + 26, 1], [T.finish - 45, -1]]) put('kiosk', s, side, 3.3, 1.25, { second: pick(KT.tints?.woodwork) });
      for (const [s, side] of [[S(2) + 120, 1], [S(3) + 120, 1], [S(6) + 60, -1], [S(9) + 85, -1]]) put('phoneBox', s, side, 3.4, 0.6);
      // a box of sand before every patch of ice and every strewn hill
      [...T.ice, ...T.sand].forEach((pt, i) => put('sandBox', pt.s0 - 4, i % 2 ? -1 : 1, 3.0, 0.7));
      // the trams' stops: by the tram that stands at Bislett, on the lower Pilestredet and on Welhavens gate
      for (const [s, side] of [[S(9) + 159, 1], [S(5) + 70, -1], [S(7) + 60, 1]]) put('tramStop', s, side, 1.9, 0.5, { kerb: true });
      // a pole on each kerb every 25 m where there are rails, its arm over the street, the contact wire hung from it
      if (kit('tramPole')) {
        const WR = KT.tramPole?.wire || [0, 6.3, -3];
        for (const rl of T.rails.along)
          for (const side of [-1, 1]) {
            let last = null;
            for (let s = rl.s0 + 5; s < rl.s1 - 2; s += 25) {
              const q = P(s, side * (T.pointAt(s).w / 2 + 0.35));
              if (inMouth(s, side, 2) || insideAny(q.x, q.z, 0.15) || blocked(q.x, q.z, 0.5) || !free(q.x, q.z, 0.3)) {
                last = null;
                continue;
              }
              take(q.x, q.z, 0.3);
              const ph = q.psi + side * (Math.PI / 2); // its arm (−z) over the street
              const ch = chunkOf(s);
              ch.models.part(kit('tramPole'), q.x, q.h, q.z, ph);
              const hang = { x: q.x - WR[2] * -Math.cos(ph), y: q.h + WR[1], z: q.z - WR[2] * -Math.sin(ph) };
              if (last) wire(ch.things, last, hang, undefined, undefined, 'contact');
              last = hang;
            }
          }
      }
      // lamps hung on a wire across the streets that have houses on both sides
      if (kit('lampSpan'))
        for (let s = S(3) + 25; s < T.finish - 20; s += 45) {
          const sec = sectionAt(s);
          if (SIDES[sec]?.[0] !== 'fronts' || SIDES[sec]?.[1] !== 'fronts' || inMouth(s, 1, 3) || inMouth(s, -1, 3)) continue;
          const q = T.pointAt(s);
          // each end on the wall of the house it hangs from: the first wall out from the kerb (none within 7 m: no lamp)
          const wallAt = (side) => {
            for (let d = q.w / 2 + 1; d < q.w / 2 + 7; d += 0.1) {
              const p = P(s, side * d);
              if ((TB ? inHalls(p.x, p.z, wallsB) : inHalls(p.x, p.z)) || blocked(p.x, p.z)) return P(s, side * (d - 0.1));
            }
            return null;
          };
          const a = wallAt(-1), b = wallAt(1);
          if (!a || !b) continue;
          const ch = chunkOf(s);
          const hy = (KT.lamp?.span?.height || 7) + 0.02;
          ch.models.part(kit('lampSpan'), q.x, q.h, q.z, q.psi);
          wire(ch.things, { x: a.x, y: q.h + hy + 0.7, z: a.z }, { x: q.x, y: q.h + hy, z: q.z });
          wire(ch.things, { x: q.x, y: q.h + hy, z: q.z }, { x: b.x, y: q.h + hy + 0.7, z: b.z });
        }
      // the shut side streets: trestles across their mouths behind the bank
      if (kit('trestle'))
        for (const m of MOUTHS) {
          if (m.open) continue;
          for (const side of m.sides)
            for (const a of [-2.5, 0, 2.5]) {
              const q = P(m.s + a, side * (T.pointAt(m.s).w / 2 + 3.2));
              chunkOf(m.s).models.part(kit('trestle'), q.x, q.h, q.z, q.psi + Math.PI / 2 + (r() - 0.5) * 0.12);
            }
        }
      // the crowd's lane on the last stretch to Bislett: rope posts every 3 m, the rope, people two deep behind it
      if (kit('ropePost')) {
        const RY = KT.ropePost?.rope?.[1] ?? 0.96;
        const PPm = D.meta.drivePeople || {};
        const coats = PPm.tints?.coats, hats = PPm.tints?.hats;
        const folk = ['pedManLook', 'pedWomanLook', 'pedYouthLook', 'pedWomanLook', 'pedManLook'].filter((n) => kit(n));
        for (const side of [-1, 1]) {
          let last = null;
          for (let s = T.finish - 120; s <= T.finish + 4; s += 3) {
            const q = P(s, side * (T.pointAt(s).w / 2 + 1.9));
            if (inMouth(s, side, 1) || !pathFree(s) || insideAny(q.x, q.z, 0.2) || blocked(q.x, q.z, 0.4)) {
              last = null;
              continue;
            }
            const ch = chunkOf(s);
            ch.models.part(kit('ropePost'), q.x, q.h, q.z, q.psi);
            const top = { x: q.x, y: q.h + RY, z: q.z };
            if (last) wire(ch.things, last, top, 0.016, lin('#e6dcc4'));
            last = top;
            if (!folk.length) continue;
            for (const [out, chance] of [[2.6, 0.8], [3.4, 0.45]])
              for (const k of [0, 1.5]) {
                if (r() > chance) continue;
                const f = P(s + k + (r() - 0.5) * 0.5, side * (T.pointAt(s).w / 2 + out + (r() - 0.5) * 0.3));
                if (insideAny(f.x, f.z, 0.3) || blocked(f.x, f.z, 0.3)) continue;
                const coat = lin(coats?.length ? coats[Math.floor(r() * coats.length)] : '#3b2f28');
                const hat = lin(hats?.length ? hats[Math.floor(r() * hats.length)] : '#4b3d33');
                // facing the street (a person's +x is the way he faces), each a little his own way
                ch.models.part(kit(folk[Math.floor(r() * folk.length)]), f.x, f.h, f.z, f.psi + (side < 0 ? Math.PI : 0) + (r() - 0.5) * 0.8, coat, hat);
              }
          }
        }
      }
      // the yard (4.2): woodpiles and washing lines beside the way through it
      const YD = T.shortcuts?.yard;
      if (YD)
        for (const [t, side, name, out] of [[0.3, 1, 'yardWoodpile', 1.4], [0.42, -1, 'washLine', 3.2], [0.55, 1, 'washLine', 3.0], [0.62, 1, 'yardWoodpile', 1.4], [0.7, -1, 'yardWoodpile', 1.4]]) {
          if (!kit(name)) continue;
          const k = Math.round(t * (YD.n - 1));
          const d = side * (YD.w[k] / 2 + out);
          const x = YD.x[k] - Math.sin(YD.psi[k]) * d, z = YD.z[k] + Math.cos(YD.psi[k]) * d;
          if (insideAny(x, z, name === 'washLine' ? 1.2 : 0.6) || blocked(x, z, 1)) continue;
          chunkOf(T.locate(x, z)?.s ?? YD.join[0])[name === 'washLine' ? 'models2' : 'models'].part(kit(name), x, YD.h[k], z, YD.psi[k] + Math.PI / 2);
        }

      // ---------- the landmarks: stand-ins of the right size in the right place (7.3) ----------
      const lm = builder('landmark'), lmRoof = builder();
      const mark = (s, d, len, depth, h, colr, roofColr = C.roof, along = 0) => {
        const p = T.pointAt(s + along);
        const x = p.x - Math.sin(p.psi) * d, z = p.z + Math.cos(p.psi) * d;
        lm.box(x, p.h - 0.5, z, p.psi, -len / 2, len / 2, -depth / 2, depth / 2, 0, h, colr, colr, 3.5, 3.2);
        lmRoof.box(x, p.h - 0.5, z, p.psi, -len / 2 - 0.3, len / 2 + 0.3, -depth / 2 - 0.3, depth / 2 + 0.3, h, h + 0.8, roofColr);
        return { x, z, h: p.h - 0.5 + h, psi: p.psi };
      };
      // the Palace's two sentry boxes and two lamp standards stand in its part before the arcade, where the car now
      // waits and turns out (drive_landmarks.py puts them at z 8.6 and 9.4, in the porch's lane): the drive moves them
      // against the main wall beyond the arcade's ends, clear of the lane, the cameras and the Princess's walk. Nothing
      // else of the part comes past z 7, so every vertex beyond it is one of the four, moved whole with its nearest place.
      const PAL_MOVE = { sentries: [[-14.3, 0.9], [14.3, 0.9]], lamps: [[-17.2, 1.3], [17.2, 1.3]] };
      const palaceMoved = (pt) => {
        const Lp = D.meta.driveLandmarks?.parts?.lmPalace || {};
        const from = [], to = [];
        (Lp.sentries || []).forEach((s, i) => (from.push([s[0], s[2]]), to.push(PAL_MOVE.sentries[i] || [s[0], s[2]])));
        (Lp.lamps || []).forEach((s, i) => (from.push([s[0], s[2]]), to.push(PAL_MOVE.lamps[i] || [s[0], s[2]])));
        if (!from.length) return pt;
        const P = Float32Array.from(pt.position);
        for (let i = 0; i < P.length; i += 3) {
          if (P[i + 2] <= 7) continue;
          let k = 0;
          for (let j = 1; j < from.length; j++) if (Math.hypot(P[i] - from[j][0], P[i + 2] - from[j][1]) < Math.hypot(P[i] - from[k][0], P[i + 2] - from[k][1])) k = j;
          P[i] += to[k][0] - from[k][0];
          P[i + 2] += to[k][1] - from[k][1];
        }
        return { ...pt, position: P };
      };
      // the modelled landmarks (drive-landmarks.vgm), placed by drive-town.js's landmarks(): one mesh
      if (LM) {
        const lmB = builder('landmark');
        const tintsL = D.meta.driveLandmarks.tints || {};
        for (const pl of LM.list) {
          const pt = pl.part === 'lmPalace' && D.part('lmPalace') ? palaceMoved(D.part('lmPalace')) : D.part(pl.part);
          if (pt) lmB.part(pt, pl.x, pl.y, pl.z, pl.phi, tintsL[pl.part] ? lin(tintsL[pl.part]) : ONE, ONE, pl.mirror);
        }
        if (lmB.size()) {
          const g = lmB.geometry();
          const m = W.lambert();
          const mesh = new Mesh(g, m);
          mesh.castShadow = mesh.receiveShadow = true;
          group.add(mesh);
          owned.push(g, m);
        }
      }
      // the Palace's frame: the car waits at its carWaits (0, 0, 10) heading along its −x, the main door on its right
      const palPhi = T.start.psi - Math.PI / 2;
      const palO = [T.start.x - Math.cos(palPhi) * 10, T.start.z - Math.sin(palPhi) * 10];
      /** a point of the Palace's frame in the world: [x, y, z] */
      const palY = LM?.palace ? LM.palace.y : main.h[0];
      const palaceAt = (lx, ly, lz) => [palO[0] + lx * Math.sin(palPhi) + lz * Math.cos(palPhi), palY + ly, palO[1] - lx * Math.cos(palPhi) + lz * Math.sin(palPhi)];
      // the Palace stands level with the apron: its plinth, down to where the park falls away behind it
      if (LM?.palace) lm.box(palO[0], palY - 4, palO[1], palPhi - Math.PI / 2, -50.6, 50.6, -18.6, 0.8, 0, 4.02, C.stone);
      // the Palace behind the car: long, cream, three floors, the porch under the columns (the stand-in)
      if (!LM?.palace) {
        const h0 = main.h[0] - 0.3;
        const bp = palPhi - Math.PI / 2; // a box's x along the Palace's x, its z along the Palace's +z
        lm.box(palO[0], h0, palO[1], bp, -50, 50, -18, 0, 0, 21, C.cream, C.cream, 3.5, 3.2);
        lmRoof.box(palO[0], h0, palO[1], bp, -50.4, 50.4, -18.4, 0.4, 21, 22.2, C.roof);
        // the porch: its roof on two walls, the middle arch open
        lm.box(palO[0], h0, palO[1], bp, -12.85, 12.85, 0, 6.4, 5.9, 8.7, C.stone, C.roof);
        for (const a of [-12.85, 12.45]) lm.box(palO[0], h0, palO[1], bp, a, a + 0.4, 0, 6.4, 0, 5.9, C.stone);
      }
      // Slottsparken: the Palace stands alone on its hill. Park trees in loose groups round the square and behind the
      // wings, never before the Palace's front, nor within 45 m of Karl Johans gate, where the town begins
      {
        const sP = Math.sin(palPhi), cP = Math.cos(palPhi);
        const palL = (x, z) => [(x - palO[0]) * sP - (z - palO[1]) * cP, (x - palO[0]) * cP + (z - palO[1]) * sP];
        const foot = T.secStart[1];
        const sq = T.pointAt(PORCH + 18);
        const town = [];
        for (let s = foot - 15; s < foot + 260; s += 8) town.push(T.pointAt(s));
        const ok = (x, z) => {
          const [lx, lz] = palL(x, z);
          if (lx > -60 && lx < 60 && lz > -24 && lz < 44) return false; // the Palace, its porch and the square before it
          return !insideAny(x, z, 5) && !blocked(x, z, 3) && town.every((p) => Math.hypot(p.x - x, p.z - z) > 45) && free(x, z, 3);
        };
        const ch = chunkOf(0);
        const plant = (x, z) => {
          take(x, z, 3);
          const y = T.world.h(x, z) - 0.15;
          if (kit('treePark')) ch.models2.part(kit('treePark'), x, y, z, r() * Math.PI * 2);
          else ch.things.tube(x, y, z, -0.3, 3.4, 0.26, 0.18, C.trunk).tube(x, y, z, 2.8, 10 + r() * 3, 3.4, 0.7, C.crown, 7);
        };
        // the park closing the view behind the Palace and round both its ends: a loose belt, 30 to 90 m deep
        for (let lx = -130; lx <= 130; lx += 8)
          for (let lz = -95; lz <= 60; lz += 8) {
            if (lz > -28 && Math.abs(lx) < 66) continue; // the Palace and the square before it
            if (r() > 0.7) continue;
            const jx = lx + (r() - 0.5) * 8, jz = lz + (r() - 0.5) * 8;
            const x = palO[0] + jx * sP + jz * cP, z = palO[1] - jx * cP + jz * sP;
            if (ok(x, z)) plant(x, z);
          }
        let groups = 0;
        for (let k = 0; k < 1200 && groups < 60; k++) {
          const a = r() * Math.PI * 2, d = 40 + r() * 230; // out to the fog, so no bare horizon shows
          const gx = sq.x + Math.cos(a) * d, gz = sq.z + Math.sin(a) * d;
          if (!ok(gx, gz)) continue;
          groups++;
          const n = 3 + Math.floor(r() * 4);
          for (let j = 0; j < n; j++) {
            const x = gx + (r() - 0.5) * 20, z = gz + (r() - 0.5) * 20;
            if (ok(x, z)) plant(x, z);
          }
        }
      }
      // Karl Johan's statue on the square: a plinth and the rider (the stand-in, beside the way out of the porch)
      if (!LM?.statue) {
        const q = T.pointAt((T.porch || 0) + 34, -16);
        const sx = q.x - Math.sin(q.psi) * -16, sz = q.z + Math.cos(q.psi) * -16;
        if (!insideAny(sx, sz, 2)) lm.box(sx, q.h - 0.3, sz, q.psi, -3, 3, -1.5, 1.5, 0, 5, C.stone).box(sx, q.h - 0.3, sz, q.psi, -1.8, 1.8, -0.5, 0.5, 5, 8.5, lin('#3f4a44'));
      }
      // the University's three buildings on the left of Karl Johans gate, Nationaltheatret on the right
      const s2 = T.secStart[1];
      let uni = null;
      if (!LM?.university) {
        uni = mark(s2 + 150, -(T.pointAt(s2 + 150).w / 2 + 14), 54, 18, 16, C.cream);
        mark(s2 + 95, -(T.pointAt(s2 + 95).w / 2 + 16), 30, 20, 14, C.cream);
        mark(s2 + 205, -(T.pointAt(s2 + 205).w / 2 + 16), 30, 20, 14, C.cream);
      }
      if (!LM?.theatre) mark(s2 + 60, T.pointAt(s2 + 60).w / 2 + 40, 40, 26, 18, lin('#d9c9a3'));
      // the National Gallery, red brick, on the left of Universitetsgata; Rikshospitalet's wall, the brewery's chimney
      if (!LM?.gallery) mark(T.secStart[2] + 120, -(9 / 2 + 16), 40, 22, 13, C.brick);
      const brew = T.pointAt(T.secStart[8] + 110);
      if (!LM?.brewery) lm.tube(brew.x - Math.sin(brew.psi) * 22, brew.h, brew.z + Math.cos(brew.psi) * 22, 0, 34, 1.6, 1.0, C.brick, 10);
      // the University's clock over its middle building (every clock tells the game's time: drawn by update)
      const clockFace = paint(128, 128, () => {});
      const clockTex = W.texture(clockFace);
      const clockMat = new Basic({ map: clockTex });
      owned.push(clockTex, clockMat);
      if (LM?.wingWest && D.part('lmClockFace')) {
        // the University's clock in a window of the west building's end (DRIVE-LANDMARKS.md)
        const w = LM.wingWest;
        const g = W.partGeometry(D.part('lmClockFace'));
        const m = new Mesh(g, clockMat);
        m.position.set(w.x, w.y, w.z);
        m.rotation.y = Math.PI / 2 - w.phi;
        group.add(m);
        owned.push(g);
      } else if (uni) {
        const clockG = builder().quad([0, 0, -1.2], [0, 0, 1.2], [0, 2.4, 1.2], [0, 2.4, -1.2], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]).geometry();
        const clock = new Mesh(clockG, clockMat);
        clock.position.set(uni.x, uni.h - 4.5, uni.z);
        // on the street's side of the front (to the right of the route, the building being on its left), facing it
        clock.position.x -= Math.sin(uni.psi) * 9.1;
        clock.position.z += Math.cos(uni.psi) * 9.1;
        clock.rotation.y = Math.PI / 2 - uni.psi;
        group.add(clock);
        owned.push(clockG);
      }
      function drawClock(sec) {
        const c = clockFace.getContext('2d');
        c.fillStyle = '#f1ecdf'; // the paper out to the square's corners (the bracket clock's drum is that colour)
        c.fillRect(0, 0, 128, 128);
        c.fillStyle = '#f4efe2';
        c.beginPath();
        c.arc(64, 64, 60, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#222';
        c.lineWidth = 4;
        c.stroke();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          c.fillStyle = '#222';
          c.fillRect(64 + Math.sin(a) * 50 - 2, 64 - Math.cos(a) * 50 - 2, 4, 4);
        }
        const hand = (a, l, w) => {
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(64, 64);
          c.lineTo(64 + Math.sin(a) * l, 64 - Math.cos(a) * l);
          c.stroke();
        };
        // the hour (noon), the minute just before it, the second hand running up to it
        const m = 60 - Math.max(0, sec) / 60;
        hand(((11 + m / 60) / 12) * Math.PI * 2, 30, 5);
        hand((m / 60) * Math.PI * 2, 46, 3);
        c.strokeStyle = '#a01010';
        hand(((60 - (Math.max(0, sec) % 60)) / 60) * Math.PI * 2, 50, 1.5);
        clockTex.needsUpdate = true;
      }
      drawClock(90);

      // Bislett at the end: the corner building of the skating's sizes (seven fronts of 18.1 m, 10.7 m high, round the
      // corner, SKATE-MODELS.md), the finish banner over the line, the runner at the door
      let runnerAt = null;
      const fin = T.pointAt(T.finish);
      const bay = T.pointAt(T.finish + Town.BAY - 2);
      const St = T.stadium;
      const STADIUM = ['skTerraces', 'skRoofs', 'skBuilding', 'skRings', 'skLettering', 'skMasts', 'skMastLamps', 'skLamps', 'skLampGlobes', 'skFlags'];
      if (St && D.part('skBuilding')) {
        // the stadium as the street sees it (SKATE-MODELS.md 3): the corner building with its rings, lettering and
        // flags, the people and the heaps before it, the outer wall, the roofs, the masts and lamps over them; the
        // crowd's sheets (they want the skating's picture), the pavilion and the town round it (skate-city.vgm: it
        // would stand on the drive's own streets) are left out
        const sb = builder('stadium');
        const phiS = Math.PI / 2 - St.rotY; // the stadium's +x is the route's last heading turned about
        for (const n of STADIUM) if (D.part(n)) sb.part(D.part(n), St.x, St.y - 0.02, St.z, phiS);
        const g = sb.geometry();
        const m = W.lambert({ side: 2 });
        const mesh = new Mesh(g, m);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
        owned.push(g, m);
      } else if (St) {
        // its stand-in: the corner building's three middle fronts square to the street, the stands' back, four masts
        const bp = Math.PI - St.rotY + Math.PI; // a box's x along the stadium's x
        const box = (lx, lz, a0, a1, b0, b1, h, colr) => {
          const [x, z] = St.world(lx, lz);
          lm.box(x, St.y - 0.02, z, bp, a0, a1, b0, b1, 0, h, colr, C.roof, 3.5, 3.2);
        };
        box(111.5, 0, -7.4, 7.4, -27, 27, 10.7, lin('#d7cfbd'));
        box(0, 0, -111, 104, -61, 61, 10.7, lin('#bdb5a5'));
        box(119.2, -2.6, -0.4, 0.4, -1.6, 1.6, 4, C.stone); // the middle entrance
        for (const [a, b] of [[-46.9, -63.4], [46.9, -63.4], [-46.9, 63.4], [46.9, 63.4]]) {
          const [x, z] = St.world(a, b);
          lm.tube(x, St.y, z, 0, 30, 0.5, 0.3, C.grey, 6);
        }
      }
      {
        // the runner, red, along the bay's right kerb towards the middle entrance
        const rx = bay.x - Math.sin(bay.psi) * (bay.w / 2 - 1.2), rz = bay.z + Math.cos(bay.psi) * (bay.w / 2 - 1.2);
        if (kit('runner')) runnerAt = { x: rx, y: bay.h, z: rz, phi: bay.psi + Math.PI / 2 };
        else lm.box(rx, bay.h, rz, bay.psi, -4.5, 4.5, -0.9, 0.9, 0.01, 0.04, lin('#a3141c'));
      }
      const lmG = lm.geometry(), lmRG = lmRoof.geometry();
      const frontMat = W.lambert({ map: pics.front });
      const roofMat = W.lambert();
      const lmMesh = new Mesh(lmG, frontMat);
      lmMesh.castShadow = lmMesh.receiveShadow = true;
      group.add(lmMesh, new Mesh(lmRG, roofMat));
      owned.push(lmG, lmRG, frontMat, roofMat);

      // banners across the street: the finish, and the rings over Karl Johans gate and the upper Pilestredet
      const bannerAt = (s, tex, foot) => {
        const p = T.pointAt(s);
        const half = p.w / 2 + 1;
        const B = builder();
        const nx = -Math.sin(p.psi), nz = Math.cos(p.psi);
        const L = [p.x - nx * half, p.z - nz * half], Rr = [p.x + nx * half, p.z + nz * half];
        const top = p.h + foot + Math.min(1.4, half * 0.14);
        // the cloth: both faces
        B.quad([L[0], p.h + foot, L[1]], [Rr[0], p.h + foot, Rr[1]], [Rr[0], top, Rr[1]], [L[0], top, L[1]], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        B.quad([Rr[0], p.h + foot, Rr[1]], [L[0], p.h + foot, L[1]], [L[0], top, L[1]], [Rr[0], top, Rr[1]], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        const g = B.geometry();
        const m = W.lambert({ map: tex });
        group.add(new Mesh(g, m));
        const poles = builder().tube(L[0], p.h, L[1], 0, top + 0.4 - p.h, 0.1, 0.08, C.lamp).tube(Rr[0], p.h, Rr[1], 0, top + 0.4 - p.h, 0.1, 0.08, C.lamp);
        const pg = poles.geometry();
        group.add(new Mesh(pg, roofMat));
        owned.push(g, m, pg);
      };
      /** the kit's banner (streetBanner, finishBanner) across the street at s, its ropes to a pole on each pavement */
      const kitBanner = (s, name, tex) => {
        const pt = kit(name);
        if (!pt) return false;
        const p = T.pointAt(s);
        const BN = KT.banners?.[name] || {};
        const cl = BN.cloth || [7, 1.2], foot = BN.foot || 5.6;
        const g = W.partGeometry(pt);
        // the cloth's face to the coming car; its back the same words the right way round (the picture turned over),
        // not the face seen through the cloth
        const m = W.lambert({ map: tex });
        const back = tex.clone();
        back.repeat.x = -1;
        back.offset.x = 1;
        back.needsUpdate = true;
        const mb = W.lambert({ map: back, side: 1 });
        for (const mat of [m, mb]) {
          const mesh = new Mesh(g, mat);
          mesh.position.set(p.x, p.h, p.z);
          mesh.rotation.y = Math.PI / 2 - (p.psi + Math.PI); // its x across the street, its face to the coming car
          group.add(mesh);
        }
        owned.push(mb, back);
        const half = p.w / 2 + 1;
        const nx = -Math.sin(p.psi), nz = Math.cos(p.psi);
        const R = builder();
        for (const sd of [-1, 1]) {
          const px = p.x + nx * sd * half, pz = p.z + nz * sd * half;
          const cx = p.x + nx * sd * (cl[0] / 2), cz = p.z + nz * sd * (cl[0] / 2);
          for (const y of [foot + 0.05, foot + cl[1] - 0.05]) wire(R, { x: px, y: p.h + y + 0.25, z: pz }, { x: cx, y: p.h + y, z: cz }, 0.015, lin('#8a7a5a'));
          R.tube(px, p.h, pz, 0, foot + cl[1] + 0.6, 0.1, 0.08, C.lamp);
        }
        const rg = R.geometry();
        group.add(new Mesh(rg, roofMat));
        owned.push(g, m, rg);
        return true;
      };
      if (!kitBanner(T.finish, 'finishBanner', pics.finish)) bannerAt(T.finish, pics.finish, 5.8);
      for (const s of [s2 + 40, s2 + 170, T.secStart[8] + 60]) if (!kitBanner(s, 'streetBanner', pics.welcomeKit)) bannerAt(s, pics.welcome, 5.6);

      // the free-standing things down, where nothing built stands (a tree with most of its crown clear of a wall, so it
      // does not come through it; a post or a person 0.4 m)
      plan.dropped = [];
      const solids = plan.items.filter((it) => it.tag === 'stadium' || /^(villa|lm)/.test(it.name)).map((it) => it.poly);
      for (const D0 of deferred) {
        const pts = [[0, 0]];
        for (let k = 0; k < 16; k++) pts.push([Math.cos(k * Math.PI / 8) * D0.rad, Math.sin(k * Math.PI / 8) * D0.rad], [Math.cos(k * Math.PI / 8) * D0.rad * 0.5, Math.sin(k * Math.PI / 8) * D0.rad * 0.5]);
        for (const p of pts) (p[0] += D0.x), (p[1] += D0.z);
        const inside = pts.some(([x, z]) => inHalls(x, z) || (LM && LM.inside(x, z, 0)) || inQuadList(solids, x, z) || (/^(tree|yard|washLine|fencePicket|gatePost)/.test(D0.nm) && inQuadList(crossQ, x, z)));
        if (inside) plan.dropped.push(D0.nm);
        else D0.put();
      }

      // the chunks to meshes
      const thingMat = W.lambert();
      const modelMat = W.lambert();
      const bothMat = W.lambert({ side: 2 }); // the kit's flat pieces (meta.driveTown.bothSides)
      owned.push(thingMat, modelMat, bothMat);
      // the bracket clocks' dials, the runner: in the first chunk that is near
      if (clocks.length && kit('clockFace')) {
        const cb = builder();
        for (const c of clocks) cb.part(kit('clockFace'), c.x, c.y, c.z, c.phi);
        const g = cb.geometry();
        group.add(new Mesh(g, clockMat));
        owned.push(g);
      }
      if (runnerAt) chunkOf(T.finish).models.part(kit('runner'), runnerAt.x, runnerAt.y, runnerAt.z, runnerAt.phi);
      const matsB = {};
      const matB = (key) => {
        if (matsB[key]) return matsB[key];
        const [pic, m] = key.split('#');
        const masked = m === 'm';
        const mat = W.lambert({ map: D.picsB?.[pic] || null, ...(masked ? { alphaTest: TB?.alphaTest ?? 0.5, side: 2 } : {}) });
        owned.push(mat);
        return (matsB[key] = mat);
      };
      for (let k = 0; k < chunks.length; k++) {
        const ch = chunks[k];
        const g = new Group();
        for (const [b, m, shadow] of [[ch.fronts, frontMat, true], [ch.roofs, roofMat, false], [ch.things, thingMat, true], [ch.models, modelMat, true], [ch.models2, bothMat, true]]) {
          if (!b.size()) continue;
          const geo = b.geometry();
          const mesh = new Mesh(geo, m);
          mesh.castShadow = shadow;
          mesh.receiveShadow = true;
          g.add(mesh);
          owned.push(geo);
        }
        // the second town's buildings: a mesh for each picture (DRIVE-TOWN-B.md: the picture times the corner colour
        // times the light; the masked ones cut at half and seen from both sides)
        for (const [key, b] of Object.entries(ch.tex)) {
          if (!b.size()) continue;
          const geo = b.geometry();
          const mesh = new Mesh(geo, matB(key));
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          g.add(mesh);
          owned.push(geo);
        }
        ch.group = g;
        group.add(g);
      }

      const car = D.car(o);
      group.add(car.group);

      // ---------- the figures that are not traffic (10.3): two constables, the chauffeur at the door, the Princess ----------
      const PP = D.meta.drivePeople || {};
      const figMat = W.lambert();
      owned.push(figMat);
      const fig = (name, parent, at) => {
        const pt = D.part(name);
        if (!pt) return null;
        const g = W.partGeometry(pt);
        owned.push(g);
        const m = new Mesh(g, figMat);
        m.castShadow = true;
        if (at) m.position.set(at[0], at[1], at[2]);
        parent.add(m);
        return m;
      };
      /** a constable on his stand (or standing), facing along `head`: his arms on their shoulders, the salute hidden */
      function constable(x, y, z, head, onStand) {
        const Cn = PP.constable || {};
        if (!D.part('constable')) return null;
        const g = new Group();
        g.position.set(x, y, z);
        g.rotation.y = -head;
        group.add(g);
        const deck = onStand && D.part('constableStand') ? (fig('constableStand', g), Cn.stand?.deck ?? 0.3) : 0;
        const body = new Group();
        body.position.y = deck;
        g.add(body);
        fig('constable', body);
        const sh = Cn.shoulders || [[0, 1.437, 0.213], [0, 1.437, -0.213]];
        const arm = (i) => {
          const a = new Group();
          a.position.set(sh[i][0], sh[i][1], sh[i][2]);
          body.add(a);
          fig('constableArm', a);
          return a;
        };
        const right = arm(0), left = arm(1);
        const salute = D.part('constableArmSalute') ? new Group() : null;
        if (salute) {
          salute.position.set(sh[0][0], sh[0][1], sh[0][2]);
          body.add(salute);
          fig('constableArmSalute', salute);
          salute.visible = false;
        }
        const sign = (a, name) => {
          const s = Cn.arm?.signs?.[name]?.turn || [0, 0, 0];
          a.rotation.set(s[0] * RAD, s[1] * RAD, s[2] * RAD);
        };
        return { g, right, left, salute, sign };
      }
      /** within `pad` of a snow bank (his stand is not set in one) */
      const banks = plan.items.filter((it) => /^snowBank/.test(it.name) && it.poly);
      const nearBank = (x, z, pad) =>
        banks.some(({ poly: P }) => {
          let inside = false, dmin = Infinity;
          for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
            const [xi, zi] = P[i], [xj, zj] = P[j];
            if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
            const ex = xj - xi, ez = zj - zi, L2 = ex * ex + ez * ez || 1;
            const u = Math.max(0, Math.min(1, ((x - xi) * ex + (z - zi) * ez) / L2));
            dmin = Math.min(dmin, Math.hypot(xi + ex * u - x, zi + ez * u - z));
          }
          return inside || dmin < pad;
        });
      // Holbergs plass (6.1): on his stand at the corner, facing the car as it comes
      const X2 = T.crossings[1]?.s;
      let copX = null;
      if (X2 != null) {
        // the corner pavement nearest the crossing that is clear of every street (the square's paving reaches wide)
        // (first the corner at the cross street's mouth, where the snow banks stop; then further back, clear of them)
        search: for (const back of [6.5, 7.5, 8.5, 16, 20, 12, 25, 30])
          for (const side of [1, -1])
            for (const out of [1.4, 1.9, 2.4, 3]) {
              const q = T.pointAt(X2 - back);
              const d = side * (q.w / 2 + out);
              const x = q.x - Math.sin(q.psi) * d, z = q.z + Math.cos(q.psi) * d;
              if (insideAny(x, z, 0.8) || LM?.inside(x, z, 0.8) || nearBank(x, z, 1.1)) continue;
              copX = constable(x, q.h, z, q.psi + Math.PI, true);
              plan.constable = { x, z, back, side, out };
              break search;
            }
      }
      // Bislett: by the stadium's door at the runner's far end, facing the kerb; he salutes as the Princess steps out
      let copB = null;
      {
        const bay2 = T.pointAt(T.finish + Town.BAY - 2);
        const along = 5.6, d = bay2.w / 2 - 0.2;
        const x = bay2.x + Math.cos(bay2.psi) * along - Math.sin(bay2.psi) * d, z = bay2.z + Math.sin(bay2.psi) * along + Math.cos(bay2.psi) * d;
        copB = constable(x, bay2.h, z, bay2.psi - Math.PI / 2, false);
      }
      // the chauffeur at the rear door (in the limousine's frame), and the Princess when the skating's model of her is
      // there (skPrincess, skate-people.vgm): without it she stays in her seat
      const Ch = PP.chauffeur || {};
      let chauffeur = null;
      if (D.part('chauffeur') && car.extras?.door) {
        const g = new Group();
        const at = Ch.door?.at || [-1.36, 0, 1.97];
        g.position.set(at[0], at[1], at[2]);
        g.rotation.y = (Ch.door?.turn ?? 45) * RAD; // turned to his left
        fig('chauffeur', g);
        const a = new Group();
        const sh = Ch.shoulder || [0, 1.427, 0.21];
        a.position.set(sh[0], sh[1], sh[2]);
        const turn = Ch.arm?.door || [0, 0, 60];
        a.rotation.set(turn[0] * RAD, turn[1] * RAD, turn[2] * RAD);
        g.add(a);
        fig('chauffeurArm', a);
        g.visible = false;
        car.group.add(g);
        chauffeur = g;
      }
      // two guardsmen at their posts, each before his sentry box against the wall beyond the arcade, facing the square
      for (const [gx, gz] of PAL_MOVE.sentries) {
        const g = new Group();
        const [x, y, z] = palaceAt(gx, 0, gz + 1.25);
        g.position.set(x, y, z);
        g.rotation.y = -palPhi;
        if (fig('guardsman', g)) group.add(g);
      }
      let princess = null;
      if (D.part('skPrincess') && car.extras?.rider) {
        princess = new Group();
        fig('skPrincess', princess);
        princess.visible = false;
        car.group.add(princess);
      }
      const V3 = car.group.position.constructor;
      /** a walk through points (the car's frame) at `speed`: where she is t seconds on, and which way she faces */
      const walk = (pts, t, speed = 1.25) => {
        let d = Math.max(0, t) * speed;
        for (let i = 1; i < pts.length; i++) {
          const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
          const L = Math.hypot(bx - ax, bz - az);
          const face = Math.atan2(-(bz - az), bx - ax);
          if (d <= L || i === pts.length - 1) {
            const k = L ? Math.min(1, d / L) : 1;
            return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, face, done: d >= L && i === pts.length - 1 };
          }
          d -= L;
        }
        return { x: pts[0][0], z: pts[0][1], face: 0, done: true };
      };
      /** a world point in the car's frame, [x, z] */
      const carLocal = (x, z) => {
        car.group.updateMatrixWorld(true);
        const v = car.group.worldToLocal(new V3(x, car.group.position.y, z));
        return [v.x, v.z];
      };
      let path = null; // her way in at the stadium, in the car's frame (made when she first walks it)
      let pace = 1.3;
      let inside = false;
      /** the arrival (8.2): t seconds since the car stood at the door; below 0, everything as it was */
      function arrive(tA) {
        const on = tA >= 0;
        if (chauffeur) chauffeur.visible = on && tA > 0.4;
        if (car.extras?.driver && chauffeur) car.extras.driver.visible = !(on && tA > 0.4);
        if (princess) {
          const k = clampN((tA - 1.9) / 1.4, 0, 1);
          princess.visible = on && tA > 1.9;
          if (car.extras.rider) car.extras.rider.visible = !(on && tA > 1.9);
          // out of the door and onto the runner, turned to the stadium
          princess.position.set(-1.5 + k * 0.6, 0, 1.05 + k * 1.4);
          princess.rotation.y = -Math.PI / 2 + k * (Math.PI / 2 - 0.2);
          if (!on) {
            path = null;
            inside = false;
          }
          // then along the runner and in at the middle entrance under the rings
          if (on && tA > 3.3 && St) {
            if (!path) {
              const far = T.pointAt(T.finish + Town.BAY - 2 + 4.2, bay.w / 2 - 1.2);
              path = [[-0.9, 2.45], carLocal(far.x, far.z), carLocal(St.door[0], St.door[1])];
              // a stately walk, but in at the door within about seven seconds wherever the car stopped
              let len = 0;
              for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
              pace = Math.max(1.3, len / 7);
            }
            const w = walk(path, tA - 3.3, pace);
            princess.position.set(w.x, 0, w.z);
            princess.rotation.y = w.face;
            if (w.done) princess.visible = false;
            inside = w.done;
          }
        }
        if (copB) {
          const sal = on && tA > 1.6 && !!copB.salute;
          if (copB.salute) copB.salute.visible = sal;
          copB.right.visible = !sal;
        }
        // whether the arrival has played out: she is in at the door, or (without her model) the door is open
        return princess && St ? inside : tA > 3.4;
      }
      arrive(-1);
      /** the opening's second shot (7.2): t seconds into it, the Princess from the Palace's door through the middle arch
       * to the car, the chauffeur holding the rear door, which shuts on her seated; below 0, everything as it was */
      function intro(t) {
        if (t < 0) {
          car.door?.(0);
          arrive(-1);
          return;
        }
        const walkIn = [[0, 9.4], [0, 3.6], [-1.5, 1.05]]; // the door, the arch, the car's step (the car's frame)
        const w = walk(walkIn, t - 0.8, 1.2);
        const inT = 0.8 + 8.7 / 1.2; // when she is in
        car.door?.(t < 0.6 ? t / 0.6 : t < inT + 0.3 ? 1 : clampN(1 - (t - inT - 0.3) / 0.5, 0, 1));
        if (chauffeur) chauffeur.visible = t < inT + 1.2;
        if (car.extras?.driver && chauffeur) car.extras.driver.visible = !chauffeur.visible;
        if (princess) {
          princess.visible = t > 0.8 && !w.done;
          princess.position.set(w.x, 0, w.z);
          princess.rotation.y = w.face;
          if (car.extras?.rider) car.extras.rider.visible = w.done || t <= 0.8 ? w.done : false;
        }
        return { inT };
      }
      intro(-1);

      let clockT = -1;
      let traffic = null;
      const snowAir = spray(group, owned);
      const trk = tracks(group, owned);
      let lastRun = null;
      return {
        group,
        car,
        chunks,
        landmarks: LM,
        arrive,
        intro,
        palaceAt,
        plan,
        town: TB ? 'new' : 'old',
        vehicles: VEH,
        stadium: St,
        hasPrincess: !!princess,
        /** where the Princess is in the world while she walks, or null */
        princessAt() {
          if (!princess?.visible) return null;
          const v = new V3();
          princess.getWorldPosition(v);
          return v;
        },
        // February midday at 60° north: the sun 15° up in the south, thin cloud, haze closing the views by 300 m (half
        // gone at 130 m): the ground's edge, 400 m out, is never seen; the sky meets the haze at the horizon
        fog: 0.0064,
        light: { dir: [0.18, 0.27, 0.95], sunColor: '#ffe6c4', sunInt: 4.6, hemiSky: '#b4c4dc', hemiGround: '#e2dccf', hemiInt: 1.45, top: '#8ea8c8', mid: '#c3cfdc', horizon: '#dcdfe2', fog: '#dcdfe2', bg: '#dcdfe2' },
        /** every frame: the car, which blocks are near, the town's clocks */
        update(dt, run) {
          const s = run.best;
          for (let k = 0; k < chunks.length; k++) {
            const a = k * CH, b = a + CH;
            chunks[k].group.visible = b > s - 120 && a < s + 420;
          }
          const c = run.car;
          const h = T.world.h ? T.world.h(c.x, c.z) : main.h[0];
          car.set(c, h);
          // the run's traffic, drawn; a new run brings new traffic
          if ((traffic && traffic.tr) !== (run.traffic || null)) {
            traffic?.dispose();
            traffic = run.traffic ? D.traffic(run.traffic, T) : null;
            if (traffic) group.add(traffic.group);
          }
          traffic?.update(c, dt);
          // a new run: the old tracks go, the figures of the last arrival go back
          if (lastRun !== run) {
            lastRun = run;
            trk.clear();
            arrive(-1);
          }
          // the constable at Holbergs plass: a hand up to the cross traffic when the horn has asked him, then he waves
          // the car through
          if (copX) {
            const trf = run.traffic;
            if (trf?.constableStop) {
              copX.stopT = (copX.stopT || 0) + dt;
              if (copX.stopT < 2.5) copX.sign(copX.right, 'stop');
              else {
                copX.sign(copX.right, 'ahead');
                copX.right.rotation.z += Math.sin(copX.stopT * 7) * 0.25;
              }
              copX.sign(copX.left, 'pointLeft');
            } else {
              copX.stopT = 0;
              copX.right.rotation.set(0, 0, 0);
              copX.left.rotation.set(0, 0, 0);
            }
          }
          // the wheels: tracks in the snow, and snow thrown up behind in two plumes that fan out in a slide
          const cs = Math.cos(c.psi), sn = Math.sin(c.psi);
          const slide = Math.min(1, Math.abs(c.beta || 0) / (14 * RAD));
          for (let i = 0; i < 4; i++) {
            const [fx, fz] = Phys.WHEELS[i];
            const wx = c.x + cs * fx - sn * fz, wz = c.z + sn * fx + cs * fz;
            const surf = c.surf[i]?.id || 'packed';
            const soft = surf === 'packed' || surf === 'loose' || surf === 'sand';
            const wide = Math.min(1, Math.max(slide, (c.slip?.[i] || 0) - 0.8));
            trk.at(i, wx, h, wz, c.psi + (c.beta || 0), wide, soft && c.speed > 0.5 && (i >= 2 || wide > 0.3));
            if (i >= 2 && soft && dt > 0) {
              const rate = (c.speed * 1.2 + wide * 70 + Math.abs(c.kap?.[i] || 0) * 60) * dt;
              const n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
              if (n) {
                // thrown back off the tyre, and out to the side the tail swings
                const side = Math.sign(fz);
                const vx = cs * (c.u * 0.55) - sn * (c.v * 0.6 + side * (0.4 + wide * 1.8));
                const vz = sn * (c.u * 0.55) + cs * (c.v * 0.6 + side * (0.4 + wide * 1.8));
                snowAir.emit(Math.min(n, 12), wx - cs * 0.4, h + 0.15, wz - sn * 0.4, vx * 0.6, 0.8 + wide * 1.2, vz * 0.6, 0.5 + wide * 0.8, 0.14 + wide * 0.12, 0.6 + wide * 0.5);
              }
            }
          }
          snowAir.update(dt);
          const left = Math.ceil(run.clock);
          if (left !== clockT) {
            clockT = left;
            drawClock(left);
          }
          W.sunOn?.(c.x, h, c.z);
        },
        dispose() {
          traffic?.dispose();
          car.dispose();
          for (const o2 of owned) o2.dispose?.();
          group.removeFromParent();
        },
      };
    };
    D.models();
  });
})();
