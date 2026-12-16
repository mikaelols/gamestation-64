// Vikersund GP mods: what is drawn on the bobsleigh track of Chamonix 1924. See vikersund-gp/BOBSLEIGH.md, section 7.1.
//
// The track swept along its centre line from BobTrack.profile() (packed snow, the groove the earlier sleds cut, rake
// cuts before the hairpins, lumpy rims), the mountainside round it, the forest, and along the track what the eight
// stills show: telephone poles with the timing wire, notice boards, name boards on trees, plank walls, bell men,
// officials, knots of spectators, the start with the starter and his hook, the finish with its banner, flags, stand,
// fence and soldier, the cableway overhead, the valley. It goes in through vgp.alpineWorld.enter(), as the skating
// does: no new hook in the bundle.
//
// Parts come from assets/models/bob-1924.vgm (the modelling session's, section 10) and chamonix-1924.vgm (trees,
// people, plank wall, flag pole, the range and the village). Every part has a stand-in of the same size and origin,
// so nothing waits for a file; `?models=0` uses the stand-ins only.
//
//   vgp.bobWorld.enter() / leave()       the track up and down (the jumping world hidden meanwhile)
//   vgp.bobWorld.track                   the BobTrack it shows (pelerins24)
//   vgp.bobWorld.sled                    the player's sled: { group, put(st), pose(o), number(n), dispose() }
//   vgp.bobWorld.pusher(on, phase)       the brakeman running behind the sled at the start
//   vgp.bobWorld.point(s, u, lift)       a world point on the snow (lift: metres along the surface's normal)
//   vgp.bobWorld.frame(s, u)             { p, f, l, n }: the point, the forward, left and normal directions there
//   vgp.bobWorld.view(o)                 the camera: { from, look, up?, fov } (bob.js sets it every frame)
//   vgp.bobWorld.near(s)                 which stretch of the track to draw round (the camera's s)
//   vgp.bobWorld.bell(n)                 the bell man of curve n rings
//   vgp.bobWorld.SHOTS                   the newsreel's tripods (6.3) and the opening's places
(() => {
  'use strict';
  const vgp = window.__vgp;
  const BT = window.BobTrack;
  if (!vgp || !BT) return;
  const useModels = new URLSearchParams(location.search).get('models') !== '0';
  const B = (vgp.bobWorld = { active: false });

  // ---------- small helpers ----------
  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const linCache = new Map();
  function lin(hex) {
    let v = linCache.get(hex);
    if (!v) {
      const n = parseInt(hex.slice(1), 16);
      v = [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255)];
      linCache.set(hex, v);
    }
    return v;
  }
  const WHITE = [1, 1, 1];
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (i, seed) => {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  /** smooth value noise in one dimension, −1..1 */
  const noise1 = (x, seed) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return (hash(i, seed) * (1 - u) + hash(i + 1, seed) * u) * 2 - 1;
  };

  // ---------- the model files ----------
  const parts = {};
  let meta = {};
  let loading = null;
  B.models = () => (loading ||= Promise.all(
    ['bob-1924', 'chamonix-1924'].map(async (f) => {
      if (!useModels || !vgp.modelFile) return;
      try {
        const file = await vgp.modelFile.load(`./assets/models/${f}.vgm`);
        Object.assign(parts, file.parts || {});
        if (file.meta?.bob24) meta = file.meta.bob24;
      } catch (err) {
        if (!/not a model file|404/.test(String(err?.message))) console.warn(`[vgp] ${f}.vgm could not be read, stand-ins instead`, err);
      }
    }),
  ));
  B.has = (...names) => names.every((n) => !!parts[n]);

  // ---------- stand-ins: shapes with each part's size and origin, as parts (position, normal, colour, zone, index) ----------
  function Shapes() {
    const pos = [], nor = [], col = [], zone = [], idx = [];
    const api = {
      quad(a, b, c, d, color, z = 1) {
        const n0 = pos.length / 3;
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        const k = lin(color);
        for (const p of [a, b, c, d]) {
          pos.push(p[0], p[1], p[2]);
          nor.push(nx, ny, nz);
          col.push(k[0], k[1], k[2]);
          zone.push(z);
        }
        idx.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
        return api;
      },
      /** an axis-aligned box from corner a to corner b */
      box(a, b, color, z = 1) {
        const [x0, y0, z0] = a, [x1, y1, z1] = b;
        api.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], color, z); // top
        api.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, z); // bottom
        api.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color, z); // +x
        api.quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], color, z); // −x
        api.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, z); // +z
        api.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, z); // −z
        return api;
      },
      /** a cone (or a cylinder, r1 > 0) standing at (x, z) from y0 to y1 */
      cone(x, z, r0, r1, y0, y1, color, sides = 7, zn = 1) {
        for (let i = 0; i < sides; i++) {
          const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
          const p0 = [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], p1 = [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0];
          const q0 = [x + Math.cos(a0) * r1, y1, z + Math.sin(a0) * r1], q1 = [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1];
          api.quad(p1, p0, q0, q1, color, zn);
        }
        return api;
      },
      part(name) {
        return { name, position: Float32Array.from(pos), normal: Float32Array.from(nor), colour: Float32Array.from(col), zone: Float32Array.from(zone), uv: null, index: Uint16Array.from(idx) };
      },
    };
    return api;
  }
  const COAT = '#2a2622', DARK = '#1c1a18', SKIN = '#c8a088', WOOD = '#6a5236', ASH = '#a8875a', IRON = '#3a3a3c', SNOWC = '#eef0f2', KNIT = '#e9e6de', GREEN = '#24332a', BARK = '#4a3a2c';
  /** a seated man: hips at the origin, +x forward, knees up */
  const seated = (s, sweater = KNIT, cap = DARK) => s
    .box([-0.16, 0.02, -0.17], [0.1, 0.52, 0.17], sweater, 0)
    .box([-0.08, 0.52, -0.08], [0.08, 0.7, 0.08], SKIN)
    .box([-0.09, 0.68, -0.09], [0.09, 0.78, 0.09], cap, 2);
  const STAND = {
    bobSled24: (s) => s
      .box([-1.68, 0.24, -0.36], [1.5, 0.3, -0.28], ASH).box([-1.68, 0.24, 0.28], [1.5, 0.3, 0.36], ASH)
      .box([-1.6, 0.26, -0.28], [1.2, 0.29, 0.28], WOOD)
      .box([-1.6, 0, -0.36], [-0.2, 0.04, -0.32], IRON).box([-1.6, 0, 0.32], [-0.2, 0.04, 0.36], IRON)
      .box([-1.6, 0.04, -0.35], [-1.5, 0.26, -0.33], IRON).box([-1.6, 0.04, 0.33], [-1.5, 0.26, 0.35], IRON)
      .box([-0.3, 0.04, -0.35], [-0.2, 0.26, -0.33], IRON).box([-0.3, 0.04, 0.33], [-0.2, 0.26, 0.35], IRON)
      .box([1.5, 0.18, -0.34], [1.72, 0.32, 0.34], IRON),
    bobBogie24: (s) => s.box([-0.55, 0, -0.37], [0.5, 0.04, -0.33], IRON).box([-0.55, 0, 0.33], [0.5, 0.04, 0.37], IRON).box([-0.08, 0.04, -0.36], [0.08, 0.22, 0.36], WOOD),
    bobWheel24: (s) => s.box([-0.3, 0, -0.02], [-0.26, 0.5, 0.02], IRON).box([-0.36, 0.5, -0.17], [-0.32, 0.55, 0.17], DARK),
    bobRake24: (s) => s.box([-0.34, -0.12, -0.3], [-0.3, 0.0, 0.3], IRON).box([-0.32, -0.02, -0.26], [0.1, 0.02, -0.22], IRON).box([-0.32, -0.02, 0.22], [0.1, 0.02, 0.26], IRON),
    bobLegs24: (s) => s.box([-0.04, 0, -0.17], [0.42, 0.3, 0.17], '#2c2a2a', 1).box([0.42, 0, -0.17], [0.8, 0.27, 0.17], '#3a3634', 1),
    bobPilot24: (s) => seated(s),
    bobManB24: (s) => seated(s, KNIT, KNIT),
    bobMan24: (s) => seated(s),
    bobBrakeman24: (s) => seated(s),
    bobPilotArm24: (s) => s.box([0, -0.05, -0.05], [0.31, 0.05, 0.05], KNIT, 0),
    bobPilotForearm24: (s) => s.box([0, -0.045, -0.045], [0.26, 0.045, 0.045], KNIT, 0).box([0.24, -0.06, -0.06], [0.36, 0.06, 0.06], DARK),
    bobTrestle24: (s) => s.box([-1.2, 0, -1.2], [-0.95, 6.9, -0.95], WOOD).box([0.95, 0, -1.2], [1.2, 6.9, -0.95], WOOD).box([-1.2, 0, 0.95], [-0.95, 6.9, 1.2], WOOD).box([0.95, 0, 0.95], [1.2, 6.9, 1.2], WOOD).box([-0.4, 6.6, -1.3], [0.4, 7, 1.3], WOOD),
    // a crewman after a crash or waiting at the start: standing, a little bent, a hand brushing his front
    bobManUp24: (s) => s
      .box([-0.13, 0, -0.16], [0.13, 0.86, 0.16], '#2c2a2a', 1)
      .box([-0.1, 0.84, -0.18], [0.24, 1.38, 0.18], KNIT, 0)
      .box([0.12, 1.36, -0.09], [0.3, 1.56, 0.09], SKIN)
      .box([0.1, 1.54, -0.11], [0.32, 1.66, 0.11], DARK, 2)
      .box([0.2, 0.95, -0.24], [0.42, 1.05, -0.14], KNIT, 0),
    // a crewman down in the snow: sitting, legs out in front, leaning back on his hands
    bobManDown24: (s) => s
      .box([0, 0, -0.17], [0.85, 0.2, 0.17], '#2c2a2a', 1)
      .box([-0.3, 0, -0.18], [0.05, 0.55, 0.18], KNIT, 0)
      .box([-0.3, 0.53, -0.08], [-0.12, 0.72, 0.08], SKIN)
      .box([-0.32, 0.7, -0.1], [-0.1, 0.8, 0.1], DARK, 2)
      .box([-0.5, 0, -0.26], [-0.3, 0.35, -0.18], KNIT, 0).box([-0.5, 0, 0.18], [-0.3, 0.35, 0.26], KNIT, 0),
    // the start's working things (7.1, still 4): no models of these in bob-1924.vgm, so these boxes are what is seen
    bobStartPlank24: (s) => s.box([-0.09, 0, -0.92], [0.09, 0.045, 0.92], '#7a6248').box([-0.02, 0.045, -0.9], [0.02, 0.05, 0.9], '#efe9dc'),
    bobStartPost24: (s) => s.cone(0, 0, 0.055, 0.045, -0.2, 1.25, WOOD, 6).box([-0.07, 1.25, -0.07], [0.07, 1.33, 0.07], '#efe9dc'),
    bobShovel24: (s) => s.box([-0.13, -0.28, -0.015], [0.13, 0.06, 0.015], IRON).cone(0, 0, 0.022, 0.02, 0.06, 1.05, ASH, 5).box([-0.08, 1.02, -0.02], [0.08, 1.07, 0.02], ASH),
    bobBroom24: (s) => s.cone(0, 0, 0.022, 0.02, -0.25, 1.05, ASH, 5).box([-0.16, 1.02, -0.05], [0.16, 1.4, 0.05], '#8a7c58'),
    bobSacks24: (s) => s.box([-0.45, 0, -0.32], [0.45, 0.34, 0.32], '#8a8070').box([-0.38, 0.34, -0.28], [0.4, 0.62, 0.26], '#7c7262').box([0.5, 0, -0.25], [1.25, 0.3, 0.3], '#948a78'),
    bobCrate24: (s) => s.box([-0.42, 0, -0.3], [0.42, 0.52, 0.3], '#7a6248').box([-0.44, 0.24, -0.32], [0.44, 0.29, 0.32], '#5a4632'),
    bobStake24: (s) => s.cone(0, 0, 0.035, 0.03, -0.15, 0.85, WOOD, 5),
    bobPennant24: (s) => s.cone(0, 0, 0.05, 0.035, -0.3, 4.6, '#d8d4c8', 5).box([0.05, 3.95, -0.012], [0.95, 4.4, 0.012], '#e8e2d2'),
    bobTwig24: (s) => s.box([-0.11, 0, -0.008], [0.11, 0.012, 0.008], '#5a6450'),
    bobPusher24: (s) => s.box([-0.15, 0.0, -0.18], [0.15, 0.84, 0.18], '#2c2a2a').box([-0.1, 0.84, -0.2], [0.45, 1.2, 0.2], KNIT, 0).box([0.4, 1.1, -0.09], [0.6, 1.3, 0.09], SKIN).box([0.4, 0.55, -0.16], [0.79, 0.65, 0.16], KNIT, 0),
    bobSledIdle24: (s) => STAND.bobSled24(s).box([-1.2, 0.3, -0.25], [1.0, 0.5, 0.25], '#9a9a94'),
    bobStarter24: (s) => s.box([-0.2, 0, -0.22], [0.2, 1.25, 0.22], COAT, 0).box([-0.1, 1.25, -0.12], [0.12, 1.5, 0.12], SKIN).box([-0.16, 1.48, -0.18], [0.16, 1.6, 0.18], DARK, 2),
    bobHook24: (s) => s.box([0, -0.02, -0.02], [1.9, 0.02, 0.02], WOOD).box([1.85, -0.12, -0.02], [1.9, 0.02, 0.02], IRON),
    bobBellMan24: (s) => s.box([-0.18, 0, -0.2], [0.18, 1.3, 0.2], COAT, 0).box([-0.09, 1.3, -0.09], [0.09, 1.52, 0.09], SKIN).box([-0.11, 1.5, -0.11], [0.11, 1.6, 0.11], DARK, 2),
    bobBellArm24: (s) => s.box([-0.05, -0.55, -0.05], [0.05, 0, 0.05], COAT, 0).box([-0.06, -0.68, -0.06], [0.06, -0.55, 0.06], '#b08a3a'),
    bobSoldier24: (s) => s.box([-0.2, 0, -0.22], [0.2, 1.4, 0.22], '#5c6f86').box([-0.09, 1.4, -0.09], [0.09, 1.6, 0.09], SKIN).box([-0.11, 1.58, -0.11], [0.11, 1.72, 0.11], '#4a5c72').box([-0.25, 0.7, 0.2], [-0.21, 1.9, 0.24], DARK),
    bobTimers24: (s) => seated(seated(s.box([-0.35, 0.7, -0.85], [0.35, 0.76, 0.85], WOOD).box([-0.33, 0, -0.83], [-0.28, 0.7, -0.78], WOOD).box([0.28, 0, 0.78], [0.33, 0.7, 0.83], WOOD).box([-0.1, 0.76, -0.2], [0.1, 0.9, 0.1], DARK), COAT, DARK), COAT, DARK),
    bobTelPole24: (s) => s.cone(0, 0, 0.12, 0.09, 0, 7.5, BARK, 6).box([-0.04, 6.9, -0.7], [0.04, 7.0, 0.7], WOOD).box([-0.04, 6.4, -0.55], [0.04, 6.5, 0.55], WOOD)
      .box([-0.05, 7.0, -0.65], [0.05, 7.1, -0.55], '#f4f4f0').box([-0.05, 7.0, 0.55], [0.05, 7.1, 0.65], '#f4f4f0').box([-0.05, 6.5, -0.5], [0.05, 6.6, -0.4], '#f4f4f0').box([-0.05, 6.5, 0.4], [0.05, 6.6, 0.5], '#f4f4f0'),
    bobStand24: (s) => {
      for (let i = 0; i < 4; i++) s.box([-2, 0, -0.3 - i * 0.6], [2, 0.4 + i * 0.4, 0.3 - i * 0.6], WOOD);
      return s.box([-2, 0, -2.4], [2, 0.12, 0.3], SNOWC);
    },
    bobFence24: (s) => s.box([-1.5, 0.6, -0.03], [1.5, 0.66, 0.03], WOOD).box([-1.5, 0.3, -0.03], [1.5, 0.35, 0.03], WOOD).box([-1.5, 0, -0.04], [-1.42, 0.9, 0.04], WOOD).box([1.42, 0, -0.04], [1.5, 0.9, 0.04], WOOD),
    bobCross24: (s) => s.box([-0.08, 0, -0.08], [0.08, 2.5, 0.08], '#5a4a3a').box([-0.06, 1.7, -0.4], [0.06, 1.82, 0.4], '#5a4a3a').box([-0.14, 2.5, -0.14], [0.14, 2.6, 0.14], '#3a3028'),
    bobShed24: (s) => s.box([-3.5, 0, -2.5], [3.5, 2.6, 2.5], WOOD).box([-3.9, 2.6, -2.9], [3.9, 3.6, 2.9], SNOWC).box([2, 3.6, 1], [2.4, 4.4, 1.4], '#4a4440'),
    bobStraw24: (s) => s.box([-1.5, 0, -0.75], [1.5, 0.6, 0.75], '#c8b078').box([-1.3, 0.6, -0.6], [1.3, 0.8, 0.6], SNOWC),
    bobPylon24: (s) => s.box([-1.4, 0, -1.4], [1.4, 1.2, 1.4], '#8a8a86').box([-1.1, 1.2, -1.1], [-0.8, 13, -0.8], IRON).box([0.8, 1.2, -1.1], [1.1, 13, -0.8], IRON).box([-1.1, 1.2, 0.8], [-0.8, 13, 1.1], IRON).box([0.8, 1.2, 0.8], [1.1, 13, 1.1], IRON).box([-0.4, 13, -2.6], [0.4, 14, 2.6], IRON),
    bobGoodsCar24: (s) => s.box([-0.05, -2.2, -0.05], [0.05, 0, 0.05], IRON).box([-1.8, -2.6, -0.7], [1.8, -2.2, 0.7], WOOD).box([-1.4, -2.2, -0.35], [1.4, -1.9, 0.35], '#9a9a94'),
    bobStation24: (s) => s.box([-4.5, 0, -3], [4.5, 1.2, 3], '#8a8680').box([-4.5, 1.2, -3], [-4.2, 5, 3], WOOD).box([4.2, 1.2, -3], [4.5, 5, 3], WOOD).box([-4.5, 1.2, 2.7], [4.5, 5, 3], WOOD).box([-4.9, 5, -3.4], [4.9, 6, 3.4], SNOWC).box([-1, 3, -0.2], [1, 5, 0.2], IRON),
    plankWall24: (s) => s.box([-2, -0.3, -0.02], [2, 0.66, 0.11], WOOD),
    pine24a: (s) => s.cone(0, 0, 0.25, 0.2, -0.5, 3, BARK, 5).cone(0, 0, 2.4, 0.1, 2, 14, GREEN, 7).cone(0, 0, 2.2, 0.05, 2.4, 8, '#e8ecee', 7),
    pine24b: (s) => s.cone(0, 0, 0.3, 0.25, -0.5, 4, BARK, 5).cone(0, 0, 3.2, 0.1, 2.6, 18, GREEN, 7).cone(0, 0, 3, 0.05, 3, 10, '#e8ecee', 7),
    spectator24a: (s) => s.box([-0.15, 0, -0.22], [0.15, 1.4, 0.22], COAT, 0).box([-0.09, 1.4, -0.09], [0.09, 1.58, 0.09], SKIN).box([-0.11, 1.56, -0.11], [0.11, 1.68, 0.11], DARK, 2),
    official24: (s) => s.box([-0.16, 0, -0.22], [0.16, 1.45, 0.22], DARK).box([-0.09, 1.45, -0.09], [0.09, 1.62, 0.09], SKIN).box([-0.12, 1.6, -0.12], [0.12, 1.72, 0.12], DARK),
    flagPole24: (s) => s.cone(0, 0, 0.06, 0.04, -0.4, 6.1, '#d8d4c8', 5),
  };
  STAND.spectator24b = STAND.spectator24c = STAND.spectator24d = STAND.spectator24aUp = STAND.spectator24bUp = STAND.spectator24cUp = STAND.spectator24dUp = STAND.spectator24a;
  STAND.bobNotice24 = (s) => s.box([-0.05, 0, -0.05], [0.05, 2.3, 0.05], WOOD);
  STAND.bobNameBoard24 = (s) => s.box([-0.01, -0.11, -0.45], [0.02, 0.11, 0.45], WOOD);
  const standCache = {};
  /** a part by name: from the files, else its stand-in */
  function part(name) {
    if (parts[name]) return parts[name];
    if (!standCache[name]) {
      const make = STAND[name];
      if (!make) throw new Error(`bob-world: no stand-in for ${name}`);
      standCache[name] = make(Shapes()).part(name);
    }
    return standCache[name];
  }
  B.part = part;

  // the track: built once, in Node too (bob-physics.js's groove is its line)
  let TR = null;
  B.trackOf = () => (TR ||= BT.makeTrack('pelerins24'));

  vgp.ready((game) => {
    const W = vgp.alpineWorld;
    if (!W) return;
    const { camera } = game;
    B.models();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia?.('(pointer: coarse)').matches;

    // ---------- the world's frame: metres, the finish's altitude near 0 ----------
    let OX = 0, OZ = 0;
    const Y0 = 1050;
    const tr = () => B.trackOf();
    function setOrigin() {
      const t = tr();
      let ax = Infinity, bx = -Infinity, az = Infinity, bz = -Infinity;
      for (let i = 0; i < t.n; i += 20) {
        ax = Math.min(ax, t.x[i]); bx = Math.max(bx, t.x[i]);
        az = Math.min(az, t.z[i]); bz = Math.max(bz, t.z[i]);
      }
      OX = (ax + bx) / 2;
      OZ = (az + bz) / 2;
      B.box = { ax: ax - OX, bx: bx - OX, az: az - OZ, bz: bz - OZ };
    }
    /** the frame at (s, u): p the point on the snow, f forward (along the centre line, with its slope), l left
     * (across the surface), n the surface's normal, flat left `L` (horizontal) */
    function frame(s, u = 0, out = {}) {
      const t = tr();
      const x = BT.at(t, t.x, s) - OX, z = BT.at(t, t.z, s) - OZ, y = BT.at(t, t.y, s) - Y0, h = BT.at(t, t.head, s);
      const g = BT.at(t, t.grade, s);
      const pr = BT.profile(t, s, u);
      const Lx = Math.sin(h), Lz = -Math.cos(h); // left, flat
      const cg = 1 / Math.sqrt(1 + g * g);
      const fx = Math.cos(h) * cg, fy = -g * cg, fz = Math.sin(h) * cg;
      const cp = Math.cos(pr.psi), sp = Math.sin(pr.psi);
      out.p = [x + Lx * pr.x, y + pr.y, z + Lz * pr.x];
      out.f = [fx, fy, fz];
      out.L = [Lx, 0, Lz];
      out.l = [Lx * cp, sp, Lz * cp];
      out.n = [-Lx * sp, cp, -Lz * sp];
      out.psi = pr.psi;
      out.pr = pr;
      return out;
    }
    B.frame = frame;
    B.point = (s, u = 0, lift = 0) => {
      const f = frame(s, u);
      return [f.p[0] + f.n[0] * lift, f.p[1] + f.n[1] * lift, f.p[2] + f.n[2] * lift];
    };

    // ---------- pictures ----------
    const T = () => W.T;
    function snowCanvas() {
      const cv = W.canvas(512, 512), c = cv.getContext('2d');
      c.fillStyle = '#f2f2ef';
      c.fillRect(0, 0, 512, 512);
      const r = rng(11);
      // packed by boards and shovels: flat patches a little grey, their edges
      for (let i = 0; i < 90; i++) {
        const x = r() * 512, y = r() * 512, w = 30 + r() * 90, h = 8 + r() * 26;
        c.fillStyle = `rgba(${150 + r() * 40},${150 + r() * 40},${160 + r() * 40},${0.06 + r() * 0.08})`;
        c.fillRect(x, y, w, h);
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(x, y, w, 1.5);
      }
      // grain and lumps
      for (let i = 0; i < 5000; i++) {
        const v = r() < 0.5 ? 255 : 120 + r() * 60;
        c.fillStyle = `rgba(${v},${v},${v + 8},${0.12 + r() * 0.2})`;
        c.fillRect(r() * 512, r() * 512, 1 + r() * 2.5, 1 + r() * 2.5);
      }
      return cv;
    }
    /** the start's apron (7.1): trampled, dirty snow; the dark path from the station; the drag tracks of sleds from
     * the quay to the line; boot prints everywhere; shovel scrapes; fir twigs and straw on the brakeman's runway.
     * u across (+ left) is the picture's x from the left edge at −uMax, s along the track its y from the top at sBack */
    function apronCanvas(AP) {
      const Wc = 1024, Hc = 1024;
      const cv = W.canvas(Wc, Hc), c = cv.getContext('2d');
      const X = (u) => ((u + AP.uMax) / (2 * AP.uMax)) * Wc;
      const Y = (s) => ((s - AP.sBack) / (AP.sFront - AP.sBack)) * Hc;
      const mx = Wc / (2 * AP.uMax), my = Hc / (AP.sFront - AP.sBack); // px a metre
      const r = rng(77);
      c.fillStyle = '#efeee9';
      c.fillRect(0, 0, Wc, Hc);
      // trodden grey where people have stood: along the runway, by the crews, round the station and the table
      const blob = (s, u, rad, a) => {
        const g = c.createRadialGradient(X(u), Y(s), 0, X(u), Y(s), rad * mx);
        g.addColorStop(0, `rgba(120,116,108,${a})`);
        g.addColorStop(1, 'rgba(120,116,108,0)');
        c.fillStyle = g;
        c.fillRect(X(u) - rad * mx, Y(s) - rad * my * (mx / my), rad * 2 * mx, rad * 2 * mx);
      };
      for (let i = 0; i < 60; i++) blob(-14 + r() * 22, (r() < 0.5 ? 1 : -1) * (2 + r() * 4), 1.2 + r() * 2.2, 0.08 + r() * 0.08);
      for (const [s, u, rad] of [[-19, -6.5, 4], [-11, 3.5, 2.5], [-15, -3.6, 2.6], [-19.5, 3.5, 2.4], [0.5, 4.2, 2.2], [-5, 0, 3]]) blob(s, u, rad, 0.16);
      // the path from the station's quay to the line, trodden dark
      const path = (pts, width, colour) => {
        c.strokeStyle = colour;
        c.lineWidth = width * mx;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        pts.forEach(([s, u], i) => (i ? c.lineTo(X(u), Y(s)) : c.moveTo(X(u), Y(s))));
        c.stroke();
      };
      const walk = [[-27, -8], [-22, -7.4], [-19, -6], [-15, -4.6], [-11, -3.2], [-7, -2.2], [-4.5, -1.6]];
      path(walk, 2.4, 'rgba(110,104,96,0.22)');
      path(walk, 1.2, 'rgba(90,84,76,0.22)');
      path([[-20, 6], [-15, 4.8], [-10, 3.8], [-5, 3.2], [0, 4.6], [6, 6.5]], 1.6, 'rgba(110,104,96,0.18)');
      // the drag tracks: two runners 0.68 m apart from the quay to the line, more than one sled's worth
      for (let k = 0; k < 3; k++) {
        const off = (k - 1) * 0.22;
        for (const side of [-0.34, 0.34]) {
          const pts = [];
          for (let i = 0; i <= 20; i++) {
            const a = i / 20;
            const sv = -18.5 + a * (AP.s0 + 0.5 + 18.5);
            const u = -4.6 * (1 - a) * (1 - a) + side + off * (1 - a);
            pts.push([sv, u]);
          }
          path(pts, 0.07, `rgba(70,70,74,${0.32 - k * 0.07})`);
          path(pts.map(([sv, u]) => [sv, u + 0.04]), 0.03, 'rgba(255,255,255,0.35)');
        }
      }
      // shovel scrapes: flat light strips with a grey lip
      for (let i = 0; i < 70; i++) {
        const s = AP.sBack + r() * (AP.sFront - AP.sBack), u = (r() - 0.5) * 2 * AP.uMax;
        if (Math.abs(u) < 2 && s > AP.s0) continue;
        c.save();
        c.translate(X(u), Y(s));
        c.rotate(r() * Math.PI);
        c.fillStyle = 'rgba(255,255,255,0.45)';
        c.fillRect(-0.15 * mx, -0.6 * my, 0.3 * mx, 1.2 * my);
        c.fillStyle = 'rgba(110,108,104,0.25)';
        c.fillRect(-0.17 * mx, -0.6 * my, 0.03 * mx, 1.2 * my);
        c.restore();
      }
      // boot prints everywhere, thickest on the paths and where the crowd stands
      const print = (s, u, a, alpha) => {
        c.save();
        c.translate(X(u), Y(s));
        c.rotate(a);
        c.fillStyle = `rgba(78,76,74,${alpha})`;
        c.beginPath();
        c.ellipse(0, 0, 0.055 * mx, 0.14 * my, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      };
      for (let i = 0; i < 2600; i++) {
        let s, u;
        const pick = r();
        if (pick < 0.35) { const k = (r() * (walk.length - 1)) | 0, a = r(); s = walk[k][0] + (walk[k + 1][0] - walk[k][0]) * a; u = walk[k][1] + (walk[k + 1][1] - walk[k][1]) * a + (r() - 0.5) * 1.6; }
        else if (pick < 0.7) { s = -14 + r() * 20; u = (r() < 0.5 ? 1 : -1) * (1.8 + r() * 5); }
        else { s = AP.sBack + r() * (AP.sFront - AP.sBack); u = (r() - 0.5) * 2 * AP.uMax; }
        if (s > AP.s0 && Math.abs(u) < 2.7) continue;
        const a = (r() - 0.5) * 1.2 + (r() < 0.5 ? 0 : Math.PI);
        print(s, u, a, 0.08 + r() * 0.13);
        print(s + Math.cos(a) * 0.05, u + 0.18, a, 0.06 + r() * 0.12);
      }
      // the brakeman's runway behind the line: packed hard, fir twigs and straw strewn for grip
      c.fillStyle = 'rgba(150,146,138,0.22)';
      c.fillRect(X(-0.9), Y(AP.s0 - 9), 1.8 * mx, 9 * my);
      for (let i = 0; i < 240; i++) {
        const s = AP.s0 - 8 + r() * 8, u = (r() - 0.5) * 1.8;
        c.save();
        c.translate(X(u), Y(s));
        c.rotate(r() * Math.PI);
        c.fillStyle = r() < 0.5 ? `rgba(80,92,72,${0.22 + r() * 0.25})` : `rgba(190,170,120,${0.3 + r() * 0.3})`;
        c.fillRect(-0.08 * mx, -0.008 * my, 0.16 * mx, 0.02 * my + 1);
        c.restore();
      }
      // grain
      for (let i = 0; i < 9000; i++) {
        const v = r() < 0.5 ? 255 : 110 + r() * 60;
        c.fillStyle = `rgba(${v},${v},${v + 6},${0.1 + r() * 0.15})`;
        c.fillRect(r() * Wc, r() * Hc, 1 + r() * 2, 1 + r() * 2);
      }
      return cv;
    }
    function boardCanvas(lines, w = 512, h = 380, o = {}) {
      const cv = W.canvas(w, h), c = cv.getContext('2d');
      c.fillStyle = o.bg || '#f0ece0';
      c.fillRect(0, 0, w, h);
      // weathered planks
      const r = rng(lines.join('').length + 3);
      for (let y = 0; y < h; y += h / (o.planks || 4)) {
        c.fillStyle = `rgba(80,60,40,${0.15 + r() * 0.1})`;
        c.fillRect(0, y, w, 3);
      }
      c.fillStyle = o.ink || '#1d1a16';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        c.font = `${ln.weight || 700} ${ln.size}px ${ln.face || 'Georgia, "Times New Roman", serif'}`;
        c.fillText(ln.text, w / 2, ln.y, w - 30);
      });
      return cv;
    }
    function quadMesh(cv, wd, ht, opts = {}) {
      const { Mesh, Geometry, Attribute, Lambert } = T();
      const g = new Geometry();
      const hw = wd / 2, hh = ht / 2;
      // a board seen from both sides the right way round: two quads back to back
      const P = [-hw, -hh, 0.01, hw, -hh, 0.01, hw, hh, 0.01, -hw, hh, 0.01, hw, -hh, -0.01, -hw, -hh, -0.01, -hw, hh, -0.01, hw, hh, -0.01];
      const N = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
      const UV = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
      g.setAttribute('position', new Attribute(new Float32Array(P), 3));
      g.setAttribute('normal', new Attribute(new Float32Array(N), 3));
      g.setAttribute('uv', new Attribute(new Float32Array(UV), 2));
      g.setIndex(new Attribute(new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]), 1));
      g.computeBoundingSphere();
      const m = new Mesh(g, new Lambert({ map: W.texture(cv), ...(opts.mat || {}) }));
      m.castShadow = !!opts.shadow;
      return m;
    }

    // ---------- the build ----------
    let world = null;
    const CH = 40; // metres of track in a block
    function build() {
      const t = tr();
      setOrigin();
      const { Mesh, Geometry, Attribute, Group, Matrix4, Vector3, Quaternion } = T();
      const group = new Group();
      group.name = 'vgpBobWorld';
      const owned = [];
      const nBlocks = Math.ceil((t.sEnd - t.s0) / CH);
      const blocks = Array.from({ length: nBlocks }, (_, i) => {
        const g = new Group();
        g.name = `bobBlock${i}`;
        group.add(g);
        return { g, s0: t.s0 + i * CH, s1: t.s0 + (i + 1) * CH, items: [] };
      });
      const blockOf = (s) => blocks[Math.max(0, Math.min(nBlocks - 1, Math.floor((s - t.s0) / CH)))];
      const snowTex = W.texture(snowCanvas(), true);
      const groove = window.BobPhysics?.groove(t, 'bob1924', BT);
      const grooveAt = (s) => (groove ? groove[Math.max(0, Math.min(groove.length - 1, Math.round(s - t.s0)))] : 0);
      const rimWob = (s, side) => 0.15 * noise1(s / 2.3, side > 0 ? 3 : 4) + 0.05 * noise1(s / 0.7, side > 0 ? 5 : 6);
      // the rake cuts: before each reversal, where the sleds braked
      const raking = (s) => {
        for (const c of t.curves) if (c.reversal && s > c.sIn - 45 && s < c.sIn - 4) return 1 - Math.abs(s - (c.sIn - 22)) / 22;
        return 0;
      };

      // --- the track's snow, swept ---
      const NW = 9; // corners up each wall
      const FL = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75];
      // the cross-section at s: [x across (+ left, flat), y, u (on the surface, for the groove), a (arc length, for uv), shade]
      function section(s) {
        const out = [];
        const sideRow = (side) => {
          const w = BT.wall(t, s, side);
          const rows = [];
          for (let k = 0; k <= NW; k++) {
            const th = (w.rim * k) / NW;
            const u = side * (t.floor + w.rho * th);
            const yk = w.rho * (1 - Math.cos(th));
            rows.push([side * (t.floor + w.rho * Math.sin(th)), yk, u, Math.abs(u), 0.92 - 0.1 * Math.min(1, yk / 3.5)]);
          }
          // the rim: a soft lumpy lip, then the snow outside falling a little to the forest
          const top = rows[rows.length - 1];
          const wob = rimWob(s, side);
          const xr = top[0], yr = top[1];
          const a0 = Math.abs(top[2]);
          rows.push([xr + side * 0.25, yr + 0.12 + wob, side * 99, a0 + 0.3, 1]);
          rows.push([xr + side * 0.8, yr + 0.08 + wob * 0.8, side * 99, a0 + 0.9, 1]);
          rows.push([xr + side * 2.2, yr - 0.1 + wob * 0.4, side * 99, a0 + 2.3, 0.97]);
          rows.push([xr + side * 3.6, yr - 0.35, side * 99, a0 + 3.7, 0.95]);
          return rows;
        };
        const L = sideRow(1), R = sideRow(-1);
        for (let i = L.length - 1; i >= 1; i--) out.push(L[i]);
        // the floor from left (+) to right, as the walls run: the other way folded the floor under itself, its faces
        // turned down and culled, and the mountainside 3 m below showed through the track
        for (let i = FL.length - 1; i >= 0; i--) out.push([FL[i], 0, FL[i], Math.abs(FL[i]), 0.92]);
        for (let i = 1; i < R.length; i++) out.push(R[i]);
        return out;
      }
      const NSEC = section(0).length;
      const STEPS = 0.75;
      for (const b of blocks) {
        const sA = b.s0, sB = Math.min(t.sEnd, b.s1);
        const rows = Math.max(2, Math.round((sB - sA) / STEPS) + 1);
        const pos = new Float32Array(rows * NSEC * 3), col = new Float32Array(rows * NSEC * 3), uv = new Float32Array(rows * NSEC * 2);
        const idx = new Uint32Array((rows - 1) * (NSEC - 1) * 6);
        let k = 0;
        for (let r = 0; r < rows; r++) {
          const s = sA + ((sB - sA) * r) / (rows - 1);
          const x0 = BT.at(t, t.x, s) - OX, z0 = BT.at(t, t.z, s) - OZ, y0 = BT.at(t, t.y, s) - Y0, h = BT.at(t, t.head, s);
          const Lx = Math.sin(h), Lz = -Math.cos(h);
          const g = grooveAt(s);
          const cut = raking(s);
          const sec = section(s);
          for (let c = 0; c < NSEC; c++) {
            const [xa, ya, u, a, shade] = sec[c];
            const i = r * NSEC + c;
            pos[i * 3] = x0 + Lx * xa;
            pos[i * 3 + 1] = y0 + ya;
            pos[i * 3 + 2] = z0 + Lz * xa;
            // the groove: a grey sheen 0.5 m wide where the sleds ran; rake cuts darken the floor before the hairpins
            const dg = Math.abs(u - g);
            const sheen = dg < 0.35 ? 1 - dg / 0.35 : 0;
            const floorCut = Math.abs(u) < 0.9 ? cut * (0.5 + 0.5 * noise1(s * 3 + u * 7, 9)) : 0;
            let v = shade * (1 - 0.16 * sheen - 0.12 * Math.max(0, floorCut));
            // swept and iced where the sleds stand, at the start (7.1)
            const ice = s < 4 && Math.abs(u) < 1.0 ? Math.min(1, (4 - s) / 3) * (1 - Math.abs(u)) : 0;
            v *= 1 - 0.12 * ice;
            v *= 0.97 + 0.03 * noise1(s / 1.7 + a, 12);
            col[i * 3] = v * 0.97;
            col[i * 3 + 1] = v * 0.98;
            col[i * 3 + 2] = v * (1 + 0.03 * sheen + 0.05 * ice);
            uv[i * 2] = (a * Math.sign(u || 1)) / 2.2;
            uv[i * 2 + 1] = s / 3;
          }
          if (r < rows - 1) {
            for (let c = 0; c < NSEC - 1; c++) {
              const a = r * NSEC + c, b2 = a + 1, d = a + NSEC, e = d + 1;
              // columns run left to right, rows down the track: (a, b2, d) faces up, into the trough
              idx[k++] = a; idx[k++] = b2; idx[k++] = d;
              idx[k++] = b2; idx[k++] = e; idx[k++] = d;
            }
          }
        }
        const g = new Geometry();
        g.setAttribute('position', new Attribute(pos, 3));
        g.setAttribute('color', new Attribute(col, 3));
        g.setAttribute('uv', new Attribute(uv, 2));
        g.setIndex(new Attribute(idx, 1));
        g.computeVertexNormals();
        g.computeBoundingSphere();
        const m = new Mesh(g, W.lambert({ map: snowTex }));
        m.receiveShadow = true;
        m.name = 'bobSnow';
        b.g.add(m);
      }

      // --- the groove: the two runners' tracks where the driver's sled ran (bob-physics.js groove(), the same line
      // whose clean μ the physics uses), laid 1 cm over the snow along the surface's normal
      if (groove) {
        const RUN = meta.sled?.runner ?? 0.34, HALF = 0.07;
        for (const b of blocks) {
          const sA = Math.max(t.s0, b.s0), sB = Math.min(t.length + 2, b.s1);
          if (sB <= sA) continue;
          const rows = Math.max(2, Math.round((sB - sA) / 0.5) + 1);
          const pos = new Float32Array(rows * 4 * 3), col = new Float32Array(rows * 4 * 3);
          const idx = [];
          for (let r = 0; r < rows; r++) {
            const sr = sA + ((sB - sA) * r) / (rows - 1);
            const g = grooveAt(sr);
            // fades in over the first 30 m: every sled starts on the same snow
            const v = 0.92 - 0.2 * Math.max(0, Math.min(1, (sr - 2) / 28));
            [-RUN - HALF, -RUN + HALF, RUN - HALF, RUN + HALF].forEach((du, j) => {
              const f = frame(sr, g + du);
              const i = (r * 4 + j) * 3;
              pos[i] = f.p[0] + f.n[0] * 0.012;
              pos[i + 1] = f.p[1] + f.n[1] * 0.012;
              pos[i + 2] = f.p[2] + f.n[2] * 0.012;
              col[i] = v;
              col[i + 1] = v;
              col[i + 2] = v * 1.02;
            });
            if (r < rows - 1) for (const [j0, j1] of [[0, 1], [2, 3]]) {
              const a = r * 4 + j0, c = r * 4 + j1, d = a + 4, e = c + 4;
              idx.push(a, d, c, c, d, e); // u grows to the left, the snow's columns the other way: faces up
            }
          }
          const gg = new Geometry();
          gg.setAttribute('position', new Attribute(pos, 3));
          gg.setAttribute('color', new Attribute(col, 3));
          gg.setIndex(idx);
          gg.computeVertexNormals();
          gg.computeBoundingSphere();
          const gm = new Mesh(gg, W.lambert());
          gm.receiveShadow = true;
          gm.name = 'bobGroove';
          b.g.add(gm);
        }
      }

      // --- the mountainside: a grid whose height near the track follows the rims, far off a plane through the track ---
      // the nearest track place of a point, from a hash of the centre line every metre
      const HC = 30;
      const hashT = new Map();
      for (let s = t.s0; s <= t.sEnd; s += 1) {
        const x = BT.at(t, t.x, s) - OX, z = BT.at(t, t.z, s) - OZ;
        const key = `${Math.floor(x / HC)},${Math.floor(z / HC)}`;
        if (!hashT.has(key)) hashT.set(key, []);
        hashT.get(key).push([s, x, z]);
      }
      function nearest(x, z) {
        const cx = Math.floor(x / HC), cz = Math.floor(z / HC);
        let best = null, bd = Infinity;
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
          const L = hashT.get(`${cx + i},${cz + j}`);
          if (!L) continue;
          for (const q of L) {
            const d = (q[1] - x) ** 2 + (q[2] - z) ** 2;
            if (d < bd) { bd = d; best = q; }
          }
        }
        return best ? { s: best[0], d: Math.sqrt(bd) } : null;
      }
      // the plane through the track's heights: y = a + b x + c z (least squares)
      let Sx = 0, Sz = 0, Sy = 0, Sxx = 0, Szz = 0, Sxz = 0, Sxy = 0, Szy = 0, N = 0;
      for (let s = 0; s <= t.length; s += 2) {
        const x = BT.at(t, t.x, s) - OX, z = BT.at(t, t.z, s) - OZ, y = BT.at(t, t.y, s) - Y0;
        Sx += x; Sz += z; Sy += y; Sxx += x * x; Szz += z * z; Sxz += x * z; Sxy += x * y; Szy += z * y; N++;
      }
      const solve3 = (A, b) => {
        const M = A.map((r, i) => [...r, b[i]]);
        for (let i = 0; i < 3; i++) {
          let p = i;
          for (let j = i + 1; j < 3; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
          [M[i], M[p]] = [M[p], M[i]];
          for (let j = 0; j < 3; j++) if (j !== i) {
            const f = M[j][i] / M[i][i];
            for (let k2 = i; k2 < 4; k2++) M[j][k2] -= f * M[i][k2];
          }
        }
        return M.map((r, i) => r[3] / r[i]);
      };
      const [pa, pb, pc] = solve3([[N, Sx, Sz], [Sx, Sxx, Sxz], [Sz, Sxz, Szz]], [Sy, Sxy, Szy]);
      const plane = (x, z) => pa + pb * x + pc * z + 3 * noise1(x / 60 + 7, 21) * noise1(z / 55 + 3, 22);
      B.plane = plane;
      const outerEdge = (s, side) => {
        const w = BT.wall(t, s, side);
        return t.floor + w.rho * Math.sin(w.rim) + 3.6;
      };
      /** the ground's height at (x, z), and how far it is from the track's outer edge (− inside) */
      function ground(x, z) {
        const q = nearest(x, z);
        if (!q) return { y: plane(x, z), d: 999, s: null };
        const f = frame(q.s, 0);
        const dx = x - (f.p[0]), dz = z - (f.p[2]);
        const side = dx * f.L[0] + dz * f.L[2] >= 0 ? 1 : -1;
        const w = BT.wall(t, q.s, side);
        const edge = outerEdge(q.s, side);
        const base = f.p[1] + w.H - 0.45;
        const dOut = q.d - edge;
        if (dOut < -0.5) return { y: f.p[1] - 3, d: dOut, s: q.s, side };
        const k = Math.max(0, Math.min(1, dOut / 45));
        const sm = k * k * (3 - 2 * k);
        return { y: base * (1 - sm) + plane(x, z) * sm + 0.25 * noise1(x / 3.1, 31) * Math.min(1, dOut / 4), d: dOut, s: q.s, side };
      }
      B.ground = ground;

      // --- the start's apron (7.1, still 4): a fine mesh of its own over 40 × 28 m round the start, the coarse ground
      // lowered under it. Behind the line the trough's walls grow out of the trampled snow over 7 m, hand-shovelled and
      // lumpy; heaps of shovelled snow at the edges; at its edges it meets the mountainside. In the start's own
      // coordinates: s along the track (behind the trough's beginning, straight on from it) and u across (+ left).
      const AP = { s0: t.s0, sBack: -28, sFront: 12, uMax: 14, grow: 7 };
      {
        const c0 = frame(t.s0, 0);
        AP.c = [BT.at(t, t.x, t.s0) - OX, BT.at(t, t.y, t.s0) - Y0, BT.at(t, t.z, t.s0) - OZ];
        const h0 = BT.at(t, t.head, t.s0);
        AP.F = [Math.cos(h0), Math.sin(h0)];
        AP.L = [c0.L[0], c0.L[2]];
        const sec = section(t.s0);
        AP.secX = sec.map((q) => q[0]); // left (+) to right
        AP.secY = sec.map((q) => q[1]);
        AP.edge = Math.abs(sec[0][0]); // the cross-section's half width (the lip's end)
      }
      // heaps of shovelled snow: [s, u, radius, height]
      AP.heaps = [[-6.5, 7.4, 1.7, 0.62], [-9.5, -7.6, 2.0, 0.7], [-4.2, -8.6, 1.3, 0.42], [-13, 8.8, 2.2, 0.55], [2.5, 8.6, 1.6, 0.5], [5, -9.3, 1.8, 0.58], [-22, 4.5, 1.5, 0.4], [-17.5, 9.5, 1.4, 0.45], [8.5, 8.2, 1.2, 0.35], [-25, -3, 1.6, 0.35]];
      const smooth01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
      /** s, u of a world point in the start's coordinates */
      AP.local = (x, z) => {
        const dx = x - AP.c[0], dz = z - AP.c[2];
        return [t.s0 + dx * AP.F[0] + dz * AP.F[1], dx * AP.L[0] + dz * AP.L[1]];
      };
      /** the world point (x, z) of the start's (s, u): the track's own centre from its beginning, straight on behind it */
      AP.world = (s, u) => {
        if (s >= t.s0) {
          const h = BT.at(t, t.head, s);
          return [BT.at(t, t.x, s) - OX + Math.sin(h) * u, BT.at(t, t.z, s) - OZ - Math.cos(h) * u];
        }
        return [AP.c[0] + AP.F[0] * (s - t.s0) + AP.L[0] * u, AP.c[2] + AP.F[1] * (s - t.s0) + AP.L[1] * u];
      };
      const secAt = (u) => {
        const X = AP.secX, Y = AP.secY;
        if (u >= X[0]) return Y[0];
        if (u <= X[X.length - 1]) return Y[Y.length - 1];
        for (let i = 1; i < X.length; i++) if (u >= X[i]) return Y[i] + ((Y[i - 1] - Y[i]) * (u - X[i])) / (X[i - 1] - X[i] || 1);
        return 0;
      };
      /** the apron's height at the start's (s, u): { y, w (the mountainside's share, 0 inside), track (the trough's own
       * snow is there) } or null outside it; heaps: with the shovelled heaps (the mesh, the people) or without */
      AP.at = (s, u, heaps = true) => {
        if (s < AP.sBack || s > AP.sFront || Math.abs(u) > AP.uMax) return null;
        const au = Math.abs(u);
        if (s >= t.s0 && au < AP.edge - 1e-6) {
          // over the trough's lips, its own snow's height (1.5 cm over it), so the trampled picture covers them too
          const side = u > 0 ? 1 : -1, wl = BT.wall(t, s, side);
          if (au > wl.uRim + 0.12) {
            const sec = section(s);
            let y = null;
            for (let i = 1; i < sec.length; i++) {
              const xa = sec[i - 1][0], xb = sec[i][0];
              if ((u <= xa && u >= xb) || (u >= xa && u <= xb)) { y = sec[i - 1][1] + ((sec[i][1] - sec[i - 1][1]) * (u - xa)) / (xb - xa || 1); break; }
            }
            if (y != null) return { y: BT.at(t, t.y, s) - Y0 + y + 0.015, w: 0, track: false, lip: true };
          }
          return { y: null, w: 0, track: true };
        }
        const w = smooth01(Math.max((AP.sBack + 7 - s) / 7, (s - (AP.sFront - 6)) / 6, (au - (AP.uMax - 5)) / 5));
        let y;
        if (s >= t.s0) y = BT.at(t, t.y, s) - Y0 + BT.wall(t, s, u > 0 ? 1 : -1).H - 0.35;
        else {
          const k = smooth01((s - (t.s0 - AP.grow)) / AP.grow);
          y = AP.c[1] + k * secAt(u);
          // the shovelled walls: lumps where they grow out of the snow
          if (au > 0.8 && au < AP.edge) y += 0.11 * noise1(s * 1.4 + u * 0.8, 61) * k * (1 - k) * 4;
        }
        // trampled snow: small lumps everywhere but on the trough's own edge and the runway behind the line
        let fade;
        if (s >= t.s0) fade = Math.min(1, (au - AP.edge) / 1.5);
        else {
          fade = Math.min(1, (t.s0 - s) / 2 + Math.max(0, au - AP.edge) / 1.5);
          // the brakeman's runway behind the line is level
          if (au < 1.3) fade *= Math.min(1, Math.max(0, (t.s0 - AP.grow - 3 - s) / 3));
        }
        y += 0.05 * noise1(s * 0.9 + 3, 63) * noise1(u * 1.1 + 7, 64) * fade;
        if (heaps) for (const [hs, hu, r, hh] of AP.heaps) {
          const d2 = ((s - hs) ** 2 + (u - hu) ** 2) / (r * r);
          if (d2 < 1) y += hh * (1 - d2) ** 2 * (0.85 + 0.15 * noise1(s * 3 + u * 2, 65));
        }
        if (w > 0) {
          const [x, z] = AP.world(s, u);
          y = y * (1 - w) + ground(x, z).y * w;
        }
        return { y, w, track: false };
      };
      B.apron = AP;
      /** the apron's height at a world point, or null where it is not (or where the trough's own snow is) */
      const apronY = (x, z, heaps = true) => {
        const [s, u] = AP.local(x, z);
        const a = AP.at(s, u, heaps);
        return a && !a.track ? a : null;
      };
      {
        const SP = touch ? 5 : 4;
        const ext = 110;
        const x0 = B.box.ax - ext, x1 = B.box.bx + ext, z0 = B.box.az - ext, z1 = B.box.bz + ext;
        const nx = Math.ceil((x1 - x0) / SP) + 1, nz = Math.ceil((z1 - z0) / SP) + 1;
        // the grid in tiles of 16 × 16 cells, each a mesh in the block of its nearest track place (or always on)
        const G = new Array(nx * nz);
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
          const x = x0 + i * SP, z = z0 + j * SP;
          const q = ground(x, z);
          // under the start's apron the coarse ground lies 0.6 m lower (nothing of it pokes through the fine mesh)
          const ap = apronY(x, z, false);
          G[j * nx + i] = ap ? { ...q, y: ap.y - 0.6 * (1 - ap.w) } : q;
        }
        const TL = 16;
        for (let tj = 0; tj < nz - 1; tj += TL) for (let ti = 0; ti < nx - 1; ti += TL) {
          const ci = Math.min(TL, nx - 1 - ti), cj = Math.min(TL, nz - 1 - tj);
          const pos = new Float32Array((ci + 1) * (cj + 1) * 3), col = new Float32Array((ci + 1) * (cj + 1) * 3), uv = new Float32Array((ci + 1) * (cj + 1) * 2);
          let sSum = 0, sN = 0, any = false;
          for (let j = 0; j <= cj; j++) for (let i = 0; i <= ci; i++) {
            const q = G[(tj + j) * nx + ti + i];
            const v = j * (ci + 1) + i;
            pos[v * 3] = x0 + (ti + i) * SP;
            pos[v * 3 + 1] = q.y;
            pos[v * 3 + 2] = z0 + (tj + j) * SP;
            const shade = 0.93 + 0.05 * noise1((ti + i) * 0.37, 41);
            col[v * 3] = shade * 0.97; col[v * 3 + 1] = shade * 0.98; col[v * 3 + 2] = shade;
            uv[v * 2] = pos[v * 3] / 6;
            uv[v * 2 + 1] = pos[v * 3 + 2] / 6;
            if (q.s != null && q.d < 120) { sSum += q.s; sN++; any = true; }
          }
          const idx = new Uint16Array(ci * cj * 6);
          let k = 0;
          for (let j = 0; j < cj; j++) for (let i = 0; i < ci; i++) {
            const a = j * (ci + 1) + i, b2 = a + 1, d = a + ci + 1, e = d + 1;
            idx[k++] = a; idx[k++] = d; idx[k++] = b2;
            idx[k++] = b2; idx[k++] = d; idx[k++] = e;
          }
          const g = new Geometry();
          g.setAttribute('position', new Attribute(pos, 3));
          g.setAttribute('color', new Attribute(col, 3));
          g.setAttribute('uv', new Attribute(uv, 2));
          g.setIndex(new Attribute(idx, 1));
          g.computeVertexNormals();
          g.computeBoundingSphere();
          const m = new Mesh(g, W.lambert({ map: snowTex }));
          m.receiveShadow = true;
          m.name = 'bobGround';
          // far tiles stay on (the valley side seen from the start); near ones go with their block
          if (any) blockOf(sSum / sN).g.add(m);
          else group.add(m);
        }
      }

      // --- placing parts: merged per block ---
      const tmpQ = new Quaternion(), tmpV = new Vector3(), tmpS = new Vector3(), up = new Vector3(0, 1, 0);
      const at = (x, y, z, yaw = 0, sc = 1, sy = sc) => {
        tmpQ.setFromAxisAngle(up, yaw);
        return new Matrix4().compose(tmpV.set(x, y, z), tmpQ, tmpS.set(sc, sy, sc));
      };
      /** a thin square line from a to b (a rope, a wire), merged into the block of s */
      const line3 = (sKey, a, b, colour, r) => {
        const L3 = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        if (L3 < 1e-3) return;
        const ln = Shapes().box([0, -r, -r], [L3, r, r], colour).part('line');
        const m = new Matrix4().lookAt(new Vector3(0, 0, 0), new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), up);
        m.multiply(new Matrix4().makeRotationY(Math.PI / 2));
        m.setPosition(a[0], a[1], a[2]);
        blockOf(sKey).items.push({ part: ln, m });
      };
      const treesAt = new Map(); // the trunks, for a sled off the track (bob-physics.js): 10 m squares
      const put = (s, name, m, paint, second) => {
        if (name.startsWith('pine')) {
          const e = m.elements, key = `${Math.floor(e[12] / 10)},${Math.floor(e[14] / 10)}`;
          if (!treesAt.has(key)) treesAt.set(key, []);
          treesAt.get(key).push([e[12], e[14]]);
        }
        const it = { part: part(name), m, paint, second };
        // people and the plank walls are tagged: a person may run off (B.gather), a plank may break (B.breakPlanks)
        if (/^(spectator|official)/.test(name)) {
          it.tag = { kind: 'person', name, paint, second, m, x: m.elements[12], y: m.elements[13], z: m.elements[14] };
          tagged.people.push(it.tag);
        } else if (name === 'plankWall24') {
          it.tag = { kind: 'plank', s, x: m.elements[12], y: m.elements[13], z: m.elements[14] };
          tagged.planks.push(it.tag);
        }
        blockOf(s).items.push(it);
      };
      const tagged = { people: [], planks: [] };
      B.tagged = tagged;
      const yawOf = (dx, dz) => Math.atan2(-dz, dx); // a part's +x towards (dx, dz)
      /** a place beside the track: s, the side (+1 left), metres out from the outer edge; and its ground */
      const beside = (s, side, out) => {
        const f = frame(s, 0);
        const e = outerEdge(s, side) + out;
        const x = f.p[0] + f.L[0] * e * side, z = f.p[2] + f.L[2] * e * side;
        const gq = ground(x, z);
        const ap = gq.d >= 0 ? apronY(x, z) : null;
        return { x, z, y: gq.d < 0 ? f.p[1] + BT.wall(t, s, side).H + 0.02 : ap ? ap.y : gq.y, f, face: yawOf(-f.L[0] * side, -f.L[2] * side) };
      };
      B.beside = beside;
      const R = rng(1924);
      // the forest: thick from 3 m behind the rims, thinner further out
      {
        const fewer = touch ? 0.55 : 1;
        const SP = 4;
        const x0 = B.box.ax - 100, x1 = B.box.bx + 100, z0 = B.box.az - 100, z1 = B.box.bz + 100;
        for (let z = z0; z < z1; z += SP) for (let x = x0; x < x1; x += SP) {
          const px = x + R() * SP, pz = z + R() * SP;
          const q = ground(px, pz);
          if (q.s == null || q.d < 2.5) continue;
          // the start's apron and the finish's area are clear
          if (q.s < 18 || q.s > t.length - 30) { if (q.d < 14) continue; }
          const p = (q.d < 16 ? 0.5 : q.d < 40 ? 0.2 : q.d < 95 ? 0.07 : 0) * fewer;
          if (R() > p) continue;
          const big = R() < 0.4;
          put(q.s, big ? 'pine24b' : 'pine24a', at(px, q.y, pz, R() * 6.3, 0.7 + R() * 0.5));
        }
      }
      // telephone poles with the timing wire, every 60 m, on the inside of the bends
      const poles = [];
      for (let s = 20; s < t.length + 60; s += 60) {
        const c = BT.curveAt(t, s);
        const side = c ? -c.outside : 1;
        const p = beside(s, side, 0.8);
        put(s, 'bobTelPole24', at(p.x, p.y, p.z, p.face));
        poles.push([s, p.x, p.y + 6.95, p.z]);
      }
      // the wire: thin boxes from pole to pole
      for (let i = 1; i < poles.length; i++) {
        const [sA, ax, ay, az] = poles[i - 1], [, bx, by, bz] = poles[i];
        const L = Math.hypot(bx - ax, by - ay, bz - az);
        const wire = Shapes().box([0, -0.01, -0.01], [L, 0.01, 0.01], '#2a2a2a').part('wire');
        const m = new Matrix4().lookAt(new Vector3(0, 0, 0), new Vector3(bx - ax, by - ay, bz - az), up);
        // lookAt points −z at the target: turn the box's +x onto it
        const turn = new Matrix4().makeRotationY(Math.PI / 2);
        m.multiply(turn);
        m.setPosition(ax, ay, az);
        blockOf(sA).items.push({ part: wire, m });
      }
      // at the named curves: a plank wall behind the bank, a name board on a tree, a bell man, a knot of people at the
      // exit; notice boards before the open hairpins; officials here and there
      const boards = [];
      const people = ['spectator24a', 'spectator24b', 'spectator24c', 'spectator24d', 'spectator24aUp', 'spectator24bUp'];
      const coats = ['#2a2622', '#3a3028', '#1f2428', '#4a3c30', '#2e2a30', '#55483a', '#262a22'];
      const crowdAt = (s, side, n, spread, out0 = 0.6) => {
        for (let i = 0; i < n; i++) {
          const sp = s + (R() - 0.5) * spread;
          const p = beside(sp, side, out0 + R() * 2.2);
          const who = people[(R() * people.length) | 0];
          put(sp, who, at(p.x, p.y, p.z, p.face + (R() - 0.5) * 0.8), lin(coats[(R() * coats.length) | 0]), lin(coats[(R() * coats.length) | 0]));
        }
      };
      B.bells = [];
      for (const c of t.curves) {
        const side = c.outside;
        if (c.named) {
          // the plank wall where bob-physics.js planks() says it stands (1 m beyond the rim), so a flight meets it
          const pw = window.BobPhysics?.planks(t).find((q) => q.n === c.n);
          for (const s of pw ? pw.at : []) {
            const p = beside(s, side, -2.6);
            const f = frame(s, 0);
            put(s, 'plankWall24', at(p.x, p.y + 0.3, p.z, yawOf(f.f[0], f.f[2]), 1, 2.1));
          }
          // the name on a board nailed to a tree beyond the rim, before the apex
          const nb = beside(c.s0 + 2, side, 1.8);
          put(c.s0, 'pine24a', at(nb.x + nb.f.L[0] * side * 0.6, nb.y, nb.z + nb.f.L[2] * side * 0.6, R() * 6, 0.8));
          boards.push({ s: c.s0, x: nb.x, y: nb.y + 2.1, z: nb.z, face: nb.face, w: 1.1, h: 0.28, cv: boardCanvas([{ text: c.name.toUpperCase(), size: 64, y: 64 }], 512, 128, { planks: 2 }) });
          // the bell man, at the curve's start, outside
          const bm = beside(c.sIn - 8, -side, 1.4);
          B.bells.push({ n: c.n, s: c.sIn - 8, x: bm.x, y: bm.y, z: bm.z, face: bm.face });
          crowdAt(c.sOut + 8, -side, 9 + ((R() * 6) | 0), 18);
          crowdAt(c.apex, side, 4, 10, 1.2);
          // J. Balmat (still 5): people on the outside rim where the plank walls end, in the newsreel's picture
          if (c.n === 13) crowdAt(c.s1 + 13, side, 8, 8, 0.3);
        }
        if (c.reversal) {
          const p = beside(c.sIn - 14, -side, 0.9);
          boards.push({ s: c.sIn - 14, x: p.x, y: p.y + 1.9, z: p.z, face: p.face, w: 1.1, h: 0.8, notice: true, part: 'bobNoticeFace24', m: at(p.x, p.y, p.z, p.face), cv: boardCanvas([{ text: 'DÉFENSE ABSOLUE', size: 52, y: 90 }, { text: 'DE FRANCHIR', size: 52, y: 160 }, { text: 'LA PISTE', size: 52, y: 230 }, { text: 'GROS DANGER', size: 58, y: 315, weight: 900 }], 512, 380) });
          put(c.sIn - 14, 'bobNotice24', at(p.x, p.y, p.z, p.face));
        }
      }
      for (let s = 90; s < t.length - 250; s += 150) {
        const p = beside(s + R() * 40, R() < 0.5 ? 1 : -1, 0.5);
        put(s, 'official24', at(p.x, p.y, p.z, p.face + (R() - 0.5)), lin(DARK), lin(DARK));
      }
      // the last 250 m: people along both sides, close
      for (let s = t.length - 250; s < t.length - 8; s += 2.2) for (const side of [1, -1]) if (R() < (touch ? 0.35 : 0.6)) {
        const p = beside(s, side, 0.4 + R() * 1.6);
        put(s, people[(R() * people.length) | 0], at(p.x, p.y, p.z, p.face + (R() - 0.5) * 0.6), lin(coats[(R() * coats.length) | 0]), lin(coats[(R() * coats.length) | 0]));
      }

      // --- the start: the levelled apron, the station and the pylon, the crowd close, sleds waiting, the timekeepers ---
      // (7.1, still 4: a place where people have worked all morning: trampled snow, the drag tracks from the station's
      // quay, shovelled heaps, the start line's plank and posts, waiting crews, tools stuck in the snow, a rope)
      {
        const f = frame(-2, 0);
        /** the world point of the start's (s, u), on its snow (the apron's, the lip's or the trough's), lifted */
        const AW = (s, u, lift = 0) => {
          const [x, z] = AP.world(s, u);
          const a = AP.at(s, u);
          let y;
          if (a && !a.track) y = a.y;
          else {
            const side = u >= 0 ? 1 : -1, w = BT.wall(t, Math.max(t.s0, s), side);
            y = Math.abs(u) <= w.uRim ? frame(Math.max(t.s0, s), u).p[1] : frame(Math.max(t.s0, s), 0).p[1] + w.H + 0.08;
          }
          return [x, y + lift, z];
        };
        const back = (d, side, out) => AW(-2 - d, side * out);
        const yawF = yawOf(f.f[0], f.f[2]);
        // the apron's mesh: rows along s, columns across (the trough's own cross-section in the middle, so its walls
        // meet the trough's first row exactly); behind the trough's beginning all of it, beside the trough the outside
        const us = [];
        for (let u = -AP.uMax; u < -AP.edge - 0.25; u += 0.5) us.push(u);
        for (let i = AP.secX.length - 1; i >= 0; i--) us.push(AP.secX[i]);
        for (let u = AP.edge + 0.5; u <= AP.uMax + 1e-6; u += 0.5) us.push(u);
        us.sort((a, b) => a - b);
        const ss = [];
        for (let sv = AP.sBack; sv <= AP.sFront + 1e-6; sv += 0.5) ss.push(+sv.toFixed(3));
        if (!ss.includes(t.s0)) ss.push(t.s0);
        ss.sort((a, b) => a - b);
        const NU = us.length, NS = ss.length;
        const pos = new Float32Array(NU * NS * 3), col = new Float32Array(NU * NS * 3), uvA = new Float32Array(NU * NS * 2);
        const keep = new Uint8Array(NU * NS);
        for (let j = 0; j < NS; j++) for (let i = 0; i < NU; i++) {
          const v = j * NU + i, sv = ss[j], u = us[i];
          const a = AP.at(sv, u);
          if (!a || a.track) continue;
          keep[v] = 1;
          const [x, z] = AP.world(sv, u);
          pos[v * 3] = x;
          pos[v * 3 + 1] = a.y + (a.lip ? 0 : 0.03 * (1 - a.w));
          pos[v * 3 + 2] = z;
          const sh = 0.94 + 0.04 * noise1(sv * 0.5 + u * 0.3, 66);
          col[v * 3] = sh * 0.98; col[v * 3 + 1] = sh * 0.98; col[v * 3 + 2] = sh;
          uvA[v * 2] = (u + AP.uMax) / (2 * AP.uMax);
          uvA[v * 2 + 1] = 1 - (sv - AP.sBack) / (AP.sFront - AP.sBack);
        }
        const idxA = [];
        for (let j = 0; j < NS - 1; j++) for (let i = 0; i < NU - 1; i++) {
          const a = j * NU + i, b2 = a + 1, d = a + NU, e = d + 1;
          // columns run with u (+ left), rows with s (down the track): (a, d, b2) faces up
          if (keep[a] && keep[d] && keep[b2]) idxA.push(a, d, b2);
          if (keep[b2] && keep[d] && keep[e]) idxA.push(b2, d, e);
        }
        const ga = new Geometry();
        ga.setAttribute('position', new Attribute(pos, 3));
        ga.setAttribute('color', new Attribute(col, 3));
        ga.setAttribute('uv', new Attribute(uvA, 2));
        ga.setIndex(idxA);
        ga.computeVertexNormals();
        ga.computeBoundingSphere();
        const ma = new Mesh(ga, W.lambert({ map: W.texture(apronCanvas(AP)) }));
        ma.receiveShadow = true;
        ma.name = 'bobApron';
        group.add(ma);
        B.apronMesh = ma;

        // waiting sleds, each with its crew beside it in their sweaters
        const crews = [[-11, 2.6, '#1d3f8a', 1], [-15, -2.4, '#2a2a2a', -1], [-19.5, 2.4, '#6a2a22', 1]];
        for (const [cs, cu, paint, side] of crews) {
          const q = AW(cs, cu);
          put(0, 'bobSledIdle24', at(q[0], q[1], q[2], yawF + (R() - 0.5) * 0.15));
          for (let i = 0; i < 4; i++) {
            const m2 = AW(cs - 1.2 + i * 0.85 + R() * 0.2, cu + side * (1.1 + (i % 2) * 0.35 + R() * 0.2));
            put(0, 'bobManUp24', at(m2[0], m2[1], m2[2], yawOf(-f.L[0] * side, -f.L[2] * side) + (R() - 0.5) * 1.2), lin(paint), lin(KNIT));
          }
        }
        const st = back(-2.5, 1, 3.1);
        put(0, 'bobTimers24', at(st[0], f.p[1] + 0.56, st[2], yawOf(-f.L[0], -f.L[2])), lin(COAT), lin(DARK));
        const sta = back(18, -1, 7);
        put(0, 'bobStation24', at(sta[0], f.p[1] + 0.5, sta[2], yawF));
        B.startPlace = { p: f.p, f: f.f, L: f.L };
        // the start line, where the clock starts: a plank across the floor, a post on each rim, the wire to the table
        {
          const fl = frame(0, 0);
          put(0, 'bobStartPlank24', at(fl.p[0], fl.p[1] - 0.02, fl.p[2], yawOf(fl.f[0], fl.f[2])));
          const posts = [1, -1].map((side) => {
            const q = AW(0, side * (BT.wall(t, 0, side).uRim + 0.35));
            put(0, 'bobStartPost24', at(q[0], q[1], q[2], 0));
            return [q[0], q[1] + 1.2, q[2]];
          });
          const tb = [st[0], f.p[1] + 1.25, st[2]];
          line3(0, posts[0], tb, '#2a2a2a', 0.006);
        }
        // fir twigs strewn for grip where the brakeman runs, on the apron and the trough's first metres
        for (let i = 0; i < 40; i++) {
          const sv = t.s0 - 6 + R() * 11, u = (R() - 0.5) * 1.5;
          const q = sv < t.s0 ? AW(sv, u, 0.005) : (() => { const fr = frame(sv, u); return [fr.p[0], fr.p[1] + 0.004, fr.p[2]]; })();
          put(0, 'bobTwig24', at(q[0], q[1], q[2], R() * 6.3, 0.6 + R() * 0.4));
        }
        // shovels and brooms stuck in the snow by the heaps; sacks and a crate by the station's quay
        for (const [sv, u, name] of [[-6.5, 6.0, 'bobShovel24'], [-7.4, 6.3, 'bobBroom24'], [-9.5, -6.0, 'bobShovel24'], [-4.5, -7.2, 'bobBroom24'], [2.2, 7.1, 'bobShovel24'], [-13.2, 7.0, 'bobBroom24'], [5.2, -7.8, 'bobShovel24']]) {
          const q = AW(sv, u);
          put(0, name, at(q[0], q[1], q[2], R() * 6.3));
        }
        { const q = AW(-19.5, -3.4); put(0, 'bobSacks24', at(q[0], q[1], q[2], yawF + 0.4)); }
        { const q = AW(-18.2, -4.4); put(0, 'bobCrate24', at(q[0], q[1], q[2], yawF - 0.2)); }
        // a rope on stakes each side of the runway, keeping the crowd back
        for (const side of [1, -1]) {
          let prev = null;
          for (let sv = -11; sv <= t.s0 - 0.4; sv += 2.4) {
            const q = AW(sv, side * 1.75);
            put(0, 'bobStake24', at(q[0], q[1], q[2], 0));
            const top = [q[0], q[1] + 0.78, q[2]];
            if (prev) line3(0, prev, top, '#cfc8b4', 0.012);
            prev = top;
          }
        }
        // two pennant poles behind the line
        for (const side of [1, -1]) {
          const q = AW(-7.5, side * 9.6);
          put(0, 'bobPennant24', at(q[0], q[1], q[2], yawF + Math.PI / 2));
        }

        // the crowd close on both sides (still 4), but none within 1.5 m of a camera's line to the sled, from the
        // view while the track is cleared, the push camera behind the brakeman, and the newsreel's tripod
        const segs = [];
        const P3 = (sv, u, h) => { const q = AW(sv, u); return [q[0], f.p[1] + h, q[2]]; };
        segs.push([P3(-1.0, -4.2, 1.7), P3(-3.4, 0, 0.5)]);
        for (let sl = -2.8; sl <= 5; sl += 0.8) segs.push([P3(sl - 5.4, 0.8, 1.95), P3(sl, 0, 0.6)]);
        const tri = B.tripod([9, -1, 3.5, 2.6]);
        for (let sl = -3; sl <= 22; sl += 1) segs.push([tri, P3(sl, 0, 0.6)]);
        const segD = (a, b, p) => {
          const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
          const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
          const k = Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / L2));
          return Math.hypot(ap[0] - ab[0] * k, ap[1] - ab[1] * k, ap[2] - ab[2] * k);
        };
        const clear = (q) => segs.every(([a, b]) => [0.3, 1, 1.7].every((h) => segD(a, b, [q[0], q[1] + h, q[2]]) >= 1.5));
        B.startCamSegs = segs;
        let moved = 0;
        for (let i = 0; i < 22; i++) {
          const side = i % 2 ? 1 : -1;
          let q = null;
          for (let tries = 0; tries < 12 && !q; tries++) {
            const sp = -9 + R() * 15;
            const out = 0.3 + R() * 2.5 + tries * 0.35;
            const p = sp > -2.5 ? beside(sp, side, out - 2.6) : null;
            const c = p ? [p.x, p.y, p.z] : back(-2 - sp, side, 1.9 + out);
            if (clear(c)) q = c;
            else moved++;
          }
          if (!q) continue;
          put(0, people[(R() * 4) | 0], at(q[0], q[1], q[2], yawOf(-f.L[0] * side, -f.L[2] * side) + (R() - 0.5)), lin(coats[(R() * coats.length) | 0]), lin(coats[(R() * coats.length) | 0]));
        }
        B.startCrowdMoved = moved;
      }
      // --- the finish: the banner, the masts, the stand, the fence, the soldier, the run-out, straw at its end ---
      {
        const s = t.length;
        const f = frame(s, 0);
        const L = beside(s, 1, -0.6), Rt = beside(s, -1, -0.6);
        // the banner hangs across the track from two trees; the modelled one's ropes end 4.6 m out (meta.banner)
        const treeOut = parts.bobBanner24 ? 4.75 : null;
        const treeAt = (b, sd) => (treeOut ? [f.p[0] + f.L[0] * sd * treeOut, f.p[2] + f.L[2] * sd * treeOut] : [b.x + b.f.L[0] * sd * 1.5, b.z + b.f.L[2] * sd * 1.5]);
        const tL = treeAt(L, 1), tR = treeAt(Rt, -1);
        put(s, 'pine24b', at(tL[0], L.y, tL[1], 1, 0.9));
        put(s, 'pine24b', at(tR[0], Rt.y, tR[1], 2, 0.9));
        const bm = at(f.p[0], f.p[1] + 4.2, f.p[2], yawOf(f.f[0], f.f[2]));
        if (parts.bobBannerFrame24) put(s, 'bobBannerFrame24', bm);
        boards.push({ s, x: f.p[0], y: f.p[1] + 4.2, z: f.p[2], face: yawOf(-f.f[0], -f.f[2]) + Math.PI / 2, w: 6.5, h: 0.9, banner: true, part: 'bobBanner24', m: bm, cv: boardCanvas([{ text: 'PISTE DE BOBSLEIGH', size: 70, y: 52 }, { text: '· ARRIVÉE ·', size: 50, y: 118 }], 1024, 150, { planks: 1, bg: '#f4f2ea' }) });
        // the ropes from the trees
        for (let i = 0; i < 6; i++) {
          const p = beside(s + 12 + i * 7, -1, 2.5);
          put(s, 'flagPole24', at(p.x, p.y, p.z, 0, 1.6));
          B.masts = B.masts || [];
          B.masts.push({ x: p.x, y: p.y + 9.4, z: p.z, s: s + 12 + i * 7, face: p.face });
        }
        for (let i = 0; i < 4; i++) {
          const p = beside(s + 8 + i * 4.1, 1, 2.5);
          put(s, 'bobStand24', at(p.x, p.y, p.z, p.face));
          for (let r = 0; r < 4; r++) for (let k2 = 0; k2 < 5; k2++) if (R() < 0.8) {
            const q = beside(s + 8 + i * 4.1 - 1.6 + k2 * 0.8, 1, 2.5 + r * 0.6);
            put(s, people[(R() * people.length) | 0], at(q.x, p.y + 0.4 + r * 0.4, q.z, p.face + (R() - 0.5) * 0.4), lin(coats[(R() * coats.length) | 0]), lin(coats[(R() * coats.length) | 0]));
          }
        }
        for (let sf = s - 60; sf < t.sEnd - 4; sf += 3) for (const side of [1, -1]) {
          const p = beside(sf, side, 0.15);
          put(sf, 'bobFence24', at(p.x, p.y, p.z, yawOf(p.f.f[0], p.f.f[2])));
        }
        const so = beside(s + 3, -1, 0.6);
        put(s, 'bobSoldier24', at(so.x, so.y, so.z, so.face));
        const end = frame(t.sEnd - 1.5, 0);
        put(t.sEnd, 'bobStraw24', at(end.p[0], end.p[1], end.p[2], yawOf(end.L[0], end.L[2])));
        B.finishPlace = { p: f.p, f: f.f, L: f.L };
      }
      // --- the cableway: the line from the station by the start to the lower station by the finish, pylons on it ---
      {
        const sc = t.scale;
        // the stations where the plan has them, moved out from the track until a 9 x 6 station stands clear of it
        // (the plan's lower station falls on the run-out's bank)
        const clear = (q, min = 12) => {
          for (let i = 0; i < 60; i++) {
            const nr = nearest(q[0], q[1]);
            if (!nr || nr.d >= min) break;
            const c = frame(nr.s, 0).p;
            let dx = q[0] - c[0], dz = q[1] - c[2];
            const l = Math.hypot(dx, dz) || 1;
            q = [q[0] + (dx / l) * 0.5, q[1] + (dz / l) * 0.5];
          }
          return q;
        };
        const A = clear([675 * sc - OX, 44 * sc - OZ]), Bp = clear([22 * sc - OX, 22 * sc - OZ]);
        const py = (q) => {
          const g = ground(q[0], q[1]);
          return g.d < 0 ? plane(q[0], q[1]) : g.y;
        };
        // meta.pylon.carry: the two carrying cables' points, [[0, 13.62, 2], [0, 13.62, -2]] (or one of them)
        const carry = Array.isArray(meta.pylon?.carry?.[0]) ? meta.pylon.carry[0] : meta.pylon?.carry || [0, 13.62, 2.0];
        const tops = [];
        const n = 7;
        for (let i = 0; i <= n; i++) {
          const k = i / n;
          const x = A[0] + (Bp[0] - A[0]) * k, z = A[1] + (Bp[1] - A[1]) * k;
          const y = py([x, z]);
          const name = i === 0 || i === n ? 'bobStation24' : 'bobPylon24';
          const nearS = nearest(x, z)?.s ?? 0;
          blockOf(nearS).items.push({ part: part(name), m: at(x, y, z, yawOf(Bp[0] - A[0], Bp[1] - A[1]) + Math.PI / 2) });
          tops.push([x, y + (name === 'bobPylon24' ? carry[1] : meta.station?.cable?.[1] ?? 3.65), z, nearS]);
        }
        // the service line that carried the sleds up: 14 m to the side, on timber trestles (meta.trestle)
        const ux = Bp[0] - A[0], uz = Bp[1] - A[1], ul = Math.hypot(ux, uz);
        const ox = (-uz / ul) * 14, oz = (ux / ul) * 14;
        const svc = [];
        const nt = 14;
        for (let i = 0; i <= nt; i++) {
          const k = i / nt;
          // 14 m to the side, or further where that would stand a trestle on the track
          let x = A[0] + ux * k, z = A[1] + uz * k;
          if (i > 0 && i < nt) {
            for (const o of [1, 1.5, 2, 0.5, -1, -1.6]) {
              const cx = x + ox * o, cz = z + oz * o;
              if ((nearest(cx, cz)?.d ?? 99) >= 7 || o === -1.6) {
                x = cx;
                z = cz;
                break;
              }
            }
          }
          const y = py([x, z]);
          const nearS = nearest(x, z)?.s ?? 0;
          if (i > 0 && i < nt) blockOf(nearS).items.push({ part: part('bobTrestle24'), m: at(x, y, z, yawOf(ux, uz)) });
          svc.push([x, y + (i === 0 || i === nt ? meta.station?.cable?.[1] ?? 3.65 : meta.trestle?.cable?.[1] ?? 6.78), z, nearS]);
        }
        const half = Math.abs(carry[2]);
        const lines = [];
        for (let i = 1; i < tops.length; i++) for (const side of [-half, half]) lines.push([tops[i - 1], tops[i], side]);
        for (let i = 1; i < svc.length; i++) lines.push([svc[i - 1], svc[i], 0]);
        for (const [a, b, side] of lines) {
          const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
          const L = Math.hypot(dx, dy, dz);
          const cable = Shapes().box([0, -0.02, -0.02], [L, 0.02, 0.02], '#202020').part('cable');
          const m = new Matrix4().lookAt(new Vector3(0, 0, 0), new Vector3(dx, dy, dz), up).multiply(new Matrix4().makeRotationY(Math.PI / 2));
          const nx = -dz / Math.hypot(dx, dz), nz = dx / Math.hypot(dx, dz);
          m.setPosition(a[0] + nx * side, a[1], a[2] + nz * side);
          group.add(new Mesh(W.partGeometry(cable), W.lambert()));
          group.children[group.children.length - 1].geometry.applyMatrix4(m);
        }
        B.cable = svc;
        const car = new Group();
        const carM = new Mesh(W.partGeometry(part('bobGoodsCar24')), W.lambert());
        carM.castShadow = true;
        // a sled on its deck, as the service line carried them up (meta.car.drop under the cable)
        const onIt = new Mesh(W.partGeometry(part('bobSledIdle24'), lin('#6a2a22')), W.lambert());
        onIt.position.set(0, -(meta.car?.drop ?? 1.52), 0);
        car.add(carM, onIt);
        group.add(car);
        B.car = car;
      }
      // --- the valley: the village below the finish, the range above the start, a shed and the wayside cross ---
      {
        const fin = B.finishPlace.p, sta = B.startPlace.p;
        if (parts.village24) {
          const m = new Mesh(W.partGeometry(parts.village24), W.lambert());
          m.position.set(fin[0] - 520, fin[1] - 70, fin[2] + 260);
          m.rotation.y = -Math.PI * 0.35;
          group.add(m);
        }
        if (parts.massif24) {
          const m = new Mesh(W.partGeometry(parts.massif24), W.lambert());
          m.position.set(sta[0] + 1100, sta[1] - 60, sta[2] + 380);
          m.rotation.y = Math.PI / 2 + 0.25;
          m.scale.setScalar(1.6);
          group.add(m);
        }
        const p = beside(t.length - 120, 1, 6);
        put(t.length - 120, 'bobShed24', at(p.x + p.f.L[0] * 4, p.y, p.z + p.f.L[2] * 4, p.face));
        const c = beside(t.length - 40, -1, 3);
        put(t.length - 40, 'bobCross24', at(c.x, c.y, c.z, c.face));
      }
      // the merged parts, one mesh a block
      // the ground and the trunks for a sled off the track, in the world's coordinates (groundW) and in BobTrack's
      // (env, what bob-physics.js asks): over the lip beyond a rim the lip's own snow, over the track nothing (null)
      const LIP = [[0, 0.1], [0.25, 0.12], [0.8, 0.08], [2.2, -0.1], [3.6, -0.35]];
      const groundW = (x, z) => {
        const ap = apronY(x, z);
        if (ap) return ap.y;
        const g = ground(x, z);
        if (g.s == null || g.d >= 0) return g.y;
        const e = g.d + 3.6; // beyond the rim (the lip is 3.6 m wide)
        if (e < 0) return null;
        let k = 1;
        while (k < LIP.length - 1 && LIP[k][0] < e) k++;
        const [a0, y0] = LIP[k - 1], [a1, y1] = LIP[k];
        const y = y0 + ((y1 - y0) * Math.max(0, Math.min(1, (e - a0) / (a1 - a0))));
        return frame(g.s, 0).p[1] + BT.wall(t, g.s, g.side).H + y;
      };
      B.groundW = groundW;
      const treeW = (x, z, r) => {
        const cx = Math.floor(x / 10), cz = Math.floor(z / 10);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          for (const q of treesAt.get(`${cx + i},${cz + j}`) || []) if (Math.hypot(q[0] - x, q[1] - z) < r) return true;
        }
        return false;
      };
      B.env = {
        ground: (x, z) => {
          const y = groundW(x - OX, z - OZ);
          return y == null ? null : y + Y0;
        },
        tree: (x, z, r) => treeW(x - OX, z - OZ, r),
        // the plank walls, as the physics has them, with the modelled planks' height over the rim
        planks: (() => {
          const pp = part('plankWall24').position;
          let top = -Infinity;
          for (let i = 1; i < pp.length; i += 3) top = Math.max(top, pp[i]);
          const h = top * 2.1 + 0.3 + 0.02;
          return (window.BobPhysics?.planks(t) || []).map((q) => ({ ...q, h }));
        })(),
      };
      B.toWorld = (p) => [p[0] - OX, p[1] - Y0, p[2] - OZ];
      // a part whose foot is inside the track's walls is a mistake (vgp.bobWorld.inTrack lists them, for checking)
      B.inTrack = [];
      for (const b of blocks) for (const it of b.items) {
        const e = it.m.elements, g = ground(e[12], e[14]);
        if (g && g.d < -0.3) B.inTrack.push({ part: it.part?.name || '?', s: Math.round(g.s), d: +g.d.toFixed(2) });
      }
      for (const b of blocks) {
        if (!b.items.length) continue;
        const { geometry, ranges } = W.merged(b.items);
        const m = new Mesh(geometry, W.lambert());
        m.castShadow = true;
        m.receiveShadow = true;
        m.name = 'bobProps';
        b.g.add(m);
        b.items.forEach((it, i) => {
          if (!it.tag) return;
          it.tag.mesh = m;
          it.tag.start = ranges[i];
          it.tag.n = it.part.position.length / 3;
        });
        b.items = null;
      }
      // the boards with pictures
      for (const bd of boards) {
        if (bd.part && parts[bd.part]) {
          // a modelled face with uv: the picture painted on it, in the part's own place
          const pm = new Mesh(W.partGeometry(parts[bd.part]), W.lambert({ map: W.texture(bd.cv) }));
          pm.applyMatrix4(bd.m);
          pm.castShadow = !!bd.banner;
          blockOf(bd.s).g.add(pm);
          continue;
        }
        const m = quadMesh(bd.cv, bd.w, bd.h, { shadow: bd.banner });
        m.position.set(bd.x, bd.y, bd.z);
        m.rotation.y = bd.face + Math.PI / 2;
        blockOf(bd.s).g.add(m);
      }
      // the bell men: a part each, the arm a part of its own that swings
      for (const b of B.bells) {
        const g = new Group();
        const body = new Mesh(W.partGeometry(part('bobBellMan24'), lin(COAT), lin(DARK)), W.lambert());
        const arm = new Mesh(W.partGeometry(part('bobBellArm24'), lin(COAT)), W.lambert());
        arm.position.set(0, 1.32, 0.22);
        g.add(body, arm);
        g.position.set(b.x, b.y, b.z);
        g.rotation.y = b.face;
        b.arm = arm;
        b.g = g;
        b.t = 0;
        blockOf(b.s).g.add(g);
      }
      // the flags on the masts: the nations of the field
      B.flagMeshes = [];
      for (const [i, mst] of (B.masts || []).entries()) {
        const code = ['SUI', 'GBR', 'BEL', 'FRA', 'ITA', 'USA'][i];
        const cv = vgp.nations?.flag ? vgp.nations.flag(code, 1924, 96) : W.canvas(96, 64);
        const m = quadMesh(cv, 1.5, 1.0);
        m.position.set(mst.x, mst.y - 0.6, mst.z);
        m.rotation.y = mst.face;
        m.userData.code = code;
        blockOf(mst.s).g.add(m);
        B.flagMeshes.push(m);
      }
      return { group, blocks, owned, light: LIGHT, fog: 0.0016, dispose: () => dispose(group) };
    }
    function dispose(group) {
      group.traverse((m) => {
        m.geometry?.dispose?.();
        if (m.material) {
          m.material.map?.dispose?.();
          m.material.dispose?.();
        }
      });
      group.parent?.remove(group);
    }

    // early afternoon in February, clear, −6 °C: a low sun through the trees
    const LIGHT = { dir: [-0.55, 0.42, 0.62], sunColor: '#fff3e0', sunInt: 2.7, hemiSky: '#b4c4d8', hemiGround: '#e8e8ea', hemiInt: 1.45, top: '#6f8fb8', mid: '#a9bdd4', horizon: '#dde4ea', fog: '#d8dde2', bg: '#d8dde2' };

    // ---------- the sled and its crew ----------
    const M = () => ({
      seats: meta.sled?.seats || [[0.4, 0.305, 0], [-0.09, 0.305, 0], [-0.54, 0.305, 0], [-0.99, 0.305, 0], [-1.44, 0.305, 0]],
      kingPin: meta.sled?.kingPin || [1.15, 0, 0],
      turn: meta.sled?.turn || 20,
      wheelAt: meta.sled?.wheel?.at || [1.16, 0.28, 0],
      wheelAxis: meta.sled?.wheel?.axis || [-0.5736, 0.8192, 0],
      rakePivot: meta.sled?.rake?.pivot || [-1.38, 0.2, 0],
      rakeDrop: meta.sled?.rake?.drop?.[1] ?? 22,
      order: meta.crew?.order || ['bobPilot24', 'bobMan24', 'bobManB24', 'bobMan24', 'bobBrakeman24'],
      back: meta.crew?.back || { bobPilot24: 8, bobMan24: 24, bobManB24: 24, bobBrakeman24: 10 },
      lean: { forward: 30, back: 8, side: 25, pilotForward: 22, pilotSide: 12, ...(meta.crew?.lean || {}) },
      shoulder: meta.crew?.pilot?.shoulder || [-0.0654, 0.4654, 0.2],
      wheelRatio: meta.sled?.wheelRatio ?? 2,
      hub: meta.sled?.wheel?.hub || [0.8503, 0.7223, 0],
      upper: meta.crew?.pilot?.upper ?? 0.31,
      fore: meta.crew?.pilot?.fore ?? 0.34,
      elbow: meta.crew?.pilot?.elbow || [0, -0.8, 0.6],
      follow: meta.crew?.pilot?.follow ?? 15,
      rim: meta.crew?.pilot?.rim || null,
      plate: meta.sled?.plate || { at: [-1.4, 0.4, 0.372], size: [0.24, 0.18] },
      behind: meta.pusher?.behind ?? -2.41,
    });
    function numberCanvas(n, w = 128, h = 96) {
      const cv = W.canvas(w, h), c = cv.getContext('2d');
      c.fillStyle = '#f4f2ec';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#141414';
      c.font = `900 ${h * 0.8}px Georgia, serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(n), w / 2, h * 0.55);
      return cv;
    }
    /** the sled: { group, put(st, BP), pose(o), number(n), dispose() } — colours: the badge's paint */
    function makeSled(o = {}) {
      const { Mesh, Group, Vector3, Quaternion, Matrix4 } = T();
      const m = M();
      const paint = lin(o.paint || '#b02020');
      const mat = W.lambert();
      const mesh = (name, p = paint, s = lin(DARK)) => {
        const x = new Mesh(W.partGeometry(part(name), p, s), mat);
        x.castShadow = true;
        x.receiveShadow = true;
        return x;
      };
      const root = new Group(); // placed on the snow
      const body = new Group(); // the sled's own frame: +x forward
      root.add(body);
      body.add(mesh('bobSled24'));
      const bogie = new Group();
      bogie.position.fromArray(m.kingPin);
      bogie.add(mesh('bobBogie24'));
      body.add(bogie);
      const wheelG = new Group();
      wheelG.position.fromArray(m.wheelAt);
      wheelG.add(mesh('bobWheel24'));
      body.add(wheelG);
      const rake = new Group();
      rake.position.fromArray(m.rakePivot);
      rake.add(mesh('bobRake24'));
      body.add(rake);
      // the number plates (uv over each: painted here)
      let plateTex = null;
      if (parts.bobPlate24) {
        plateTex = W.texture(numberCanvas(o.number ?? 10));
        const pm = new Mesh(W.partGeometry(parts.bobPlate24), W.lambert({ map: plateTex }));
        body.add(pm);
      } else {
        for (const side of [1, -1]) {
          const q = quadMesh(numberCanvas(o.number ?? 10), m.plate.size[0], m.plate.size[1]);
          q.position.set(m.plate.at[0], m.plate.at[1], side * (m.plate.at[2] + 0.005));
          q.rotation.y = side > 0 ? 0 : Math.PI;
          body.add(q);
          plateTex = q.material.map;
        }
      }
      // the crew: each seated man a group at his seat, leaning from there
      const men = m.order.map((name, i) => {
        const g = new Group();
        g.position.fromArray(m.seats[i]);
        const legs = mesh(parts.bobLegs24 ? 'bobLegs24' : 'bobLegs24', lin('#2c2a2a'), lin('#2c2a2a'));
        g.add(legs);
        const torso = new Group();
        torso.add(mesh(name, paint, lin(name === 'bobManB24' ? KNIT : DARK)));
        g.add(torso);
        body.add(g);
        return { g, torso, name, back: (m.back[name] || 10) * (Math.PI / 180) };
      });
      // the pilot's arms to the wheel: an upper arm and a forearm each, both along +x, the same for both sides
      // (BOBSLEIGH.md 10, "The pilot's arms"); placed in the sled's frame every pose()
      const rimAt = (side) => {
        if (Array.isArray(m.rim) && m.rim.length === 2) return [...m.rim].sort((a, b) => a[2] - b[2])[side > 0 ? 1 : 0];
        return [m.hub[0], m.hub[1], side * 0.17];
      };
      const arms = [-1, 1].map((side) => {
        const upper = mesh('bobPilotArm24', paint, lin(DARK));
        const fore = mesh('bobPilotForearm24', paint, lin(DARK));
        body.add(upper, fore);
        return { side, upper, fore, rim: new Vector3().fromArray(rimAt(side)) };
      });
      const hubV = new Vector3().fromArray(m.hub);
      const eul = new (T().Euler)();
      const X = new Vector3(1, 0, 0), vS = new Vector3(), vH = new Vector3(), vD = new Vector3(), vN = new Vector3(), vE = new Vector3(), vT = new Vector3(), qa = new Quaternion();
      // the number on the pilot's chest and the brakeman's back
      const cloths = [];
      for (const [pn, who] of [['bobBib24', 0], ['bobCloth24', 4]]) {
        if (!parts[pn]) continue;
        const tex = W.texture(numberCanvas(o.number ?? 10, 96, 96));
        const cm = new Mesh(W.partGeometry(parts[pn]), W.lambert({ map: tex }));
        men[who].torso.add(cm);
        cloths.push(tex);
      }
      const axis = new Vector3().fromArray(m.wheelAxis).normalize();
      const q = new Quaternion();
      const mx = new Matrix4(), vX = new Vector3(), vY = new Vector3(), vZ = new Vector3();
      let jolt = 0;
      const sled = {
        group: root,
        body,
        men,
        /** on the snow where the state says: s, u, the slip of w against v, the bank */
        put(st) {
          // off the track (bob-physics.js 3.3): where the body is, turned by its tumble about the heading it left on
          if (st.fly) {
            const F = st.fly;
            const p = B.toWorld(F.p);
            const [roll, pitch, yaw] = F.rot;
            // lifted so that on its side or its back it lies on the snow and not in it
            const lift = 0.45 * (1 - Math.cos(roll)) + 0.35 * Math.abs(Math.sin(roll));
            vX.set(Math.cos(F.head), 0, Math.sin(F.head));
            vY.set(0, 1, 0);
            vZ.crossVectors(vX, vY).normalize();
            mx.makeBasis(vX, vY, vZ);
            root.quaternion.setFromRotationMatrix(mx);
            eul.set(roll, yaw, pitch, 'YZX');
            qa.setFromEuler(eul);
            root.quaternion.multiply(qa);
            root.position.set(p[0], p[1] + lift, p[2]);
            return { p: [p[0], p[1], p[2]], f: [vX.x, 0, vX.z], L: [-vZ.x, 0, -vZ.z], l: [-vZ.x, 0, -vZ.z], n: [0, 1, 0], psi: 0 };
          }
          // over the rim (going out): on the lip and beyond it, not on up round the wall's circle
          const side = st.u >= 0 ? 1 : -1;
          const wl = BT.wall(tr(), st.s, side);
          const over = Math.abs(st.u) - wl.uRim;
          const f = frame(st.s, over > 0 ? side * wl.uRim : st.u);
          if (over > 0) {
            const k = Math.min(1, over / 0.6);
            f.p = [f.p[0] + f.L[0] * side * over, f.p[1] + 0.12, f.p[2] + f.L[2] * side * over];
            f.n = [f.n[0] * (1 - k), f.n[1] * (1 - k) + k, f.n[2] * (1 - k)];
            const ln = Math.hypot(...f.n);
            f.n = f.n.map((x) => x / ln);
            f.l = [f.L[0], 0, f.L[2]];
          }
          if (st.onSide) {
            // overturned: on its side, slid down into the track
            const nx = -f.L[0] * st.onSide, nz = -f.L[2] * st.onSide;
            vX.set(f.f[0], 0, f.f[2]).normalize();
            vY.set(nx, 0, nz).normalize();
            vZ.crossVectors(vX, vY).normalize();
            vY.crossVectors(vZ, vX).normalize();
            mx.makeBasis(vX, vY, vZ);
            root.quaternion.setFromRotationMatrix(mx);
            root.position.set(f.p[0], f.p[1] + 0.38, f.p[2]);
            return f;
          }
          const a = Math.atan2(st.w || 0, Math.max(3, st.v || 0)) * 0.8;
          const ca = Math.cos(a), sa = Math.sin(a);
          vX.set(f.f[0] * ca + f.l[0] * sa, f.f[1] * ca + f.l[1] * sa, f.f[2] * ca + f.l[2] * sa).normalize();
          vY.fromArray(f.n);
          vZ.crossVectors(vX, vY).normalize();
          vY.crossVectors(vZ, vX).normalize();
          mx.makeBasis(vX, vY, vZ);
          root.quaternion.setFromRotationMatrix(mx);
          root.position.set(f.p[0], f.p[1], f.p[2]);
          return f;
        },
        /** o: wheel −1..1 (+ left), rake 0..1, lean −1..1 (+ into a left bend), bob 0..1 (thrown forward), duck 0..1,
         * shake (a jolt), t (the clock) */
        pose(o) {
          const wheel = o.wheel || 0;
          // to the right (+z) by a: the bogie −a about y, the wheel −a × wheelRatio about its axis; wheel + is left
          const turnDeg = wheel * m.turn;
          bogie.rotation.y = turnDeg * (Math.PI / 180);
          q.setFromAxisAngle(axis, turnDeg * m.wheelRatio * (Math.PI / 180));
          wheelG.quaternion.copy(q);
          rake.rotation.z = (o.rake || 0) * m.rakeDrop * (Math.PI / 180);
          jolt = o.shake || 0;
          // a man's upper body turns about his seat point by Rx(side) · Rz(−forward), inside his limits
          const leanK = Math.max(-1, Math.min(1, o.lean || 0));
          men.forEach((man, i) => {
            const deg = Math.PI / 180;
            const lean = leanK * (i === 0 ? m.lean.pilotSide : m.lean.side) * deg;
            const fwdMax = (i === 0 ? m.lean.pilotForward : m.lean.forward) * deg;
            const fwd = Math.min(fwdMax, (o.bob || 0) * fwdMax + (o.duck || 0) * 0.25 * (i ? 1 : 0.4));
            man.torso.rotation.set(-lean + (o.t != null ? Math.sin(o.t * 37 + i * 1.7) * 0.03 * jolt : 0), 0, -fwd, 'XYZ');
          });
          // the arms: the hand on its rim point, turned with the wheel up to ±follow; the elbow from the two lengths
          const pilot = men[0];
          const follow = Math.max(-m.follow, Math.min(m.follow, turnDeg * m.wheelRatio)) * (Math.PI / 180);
          qa.setFromAxisAngle(axis, follow);
          for (const A of arms) {
            vS.set(m.shoulder[0], m.shoulder[1], A.side * Math.abs(m.shoulder[2])).applyEuler(pilot.torso.rotation).add(pilot.g.position);
            vH.copy(A.rim).sub(hubV).applyQuaternion(qa).add(hubV);
            vD.subVectors(vH, vS);
            const D = Math.min(m.upper + m.fore - 0.001, Math.max(0.05, vD.length()));
            vD.normalize();
            vH.copy(vS).addScaledVector(vD, D);
            const a = (m.upper * m.upper - m.fore * m.fore + D * D) / (2 * D);
            const h = Math.sqrt(Math.max(0, m.upper * m.upper - a * a));
            vN.set(m.elbow[0], m.elbow[1], A.side * Math.abs(m.elbow[2])).applyEuler(pilot.torso.rotation);
            vN.addScaledVector(vD, -vN.dot(vD));
            if (vN.lengthSq() < 1e-8) vN.set(0, -1, 0);
            vN.normalize();
            vE.copy(vS).addScaledVector(vD, a).addScaledVector(vN, h);
            A.upper.position.copy(vS);
            A.upper.quaternion.setFromUnitVectors(X, vT.subVectors(vE, vS).normalize());
            A.fore.position.copy(vE);
            A.fore.quaternion.setFromUnitVectors(X, vT.subVectors(vH, vE).normalize());
          }
        },
        /** the five men thrown off: each a loose body from where he sits, with the sled's velocity (world m/s) and
         * a push of his own (from the seed: the same every time) */
        loose: null,
        throwMen(vel, seed = 1) {
          if (sled.loose) return;
          const world = root.parent;
          if (!world) return;
          root.updateMatrixWorld(true);
          const h = (k) => Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453 % 1;
          sled.loose = men.map((man, i) => {
            world.attach(man.g);
            const side = h(i * 3) * 2;
            return {
              man,
              v: [vel[0] * (0.75 + 0.1 * h(i * 3 + 1)) + side * Math.sin(i), vel[1] + 2 + 1.5 * Math.abs(h(i * 3 + 2)), vel[2] * (0.75 + 0.1 * h(i * 3 + 1)) + side * Math.cos(i)],
              spin: [3 * h(i * 5 + 1), 2 * h(i * 5 + 2), 4 * h(i * 5 + 3)],
              down: false,
              upAt: 1 + 1.5 * Math.abs(h(i * 7 + 4)),
              stays: i === 2,
            };
          });
          for (const A of arms) A.upper.visible = A.fore.visible = false;
          return sled.loose;
        },
        /** the loose men's tumble: in the air until the snow (groundW), then lying; returns the impacts this frame */
        stepLoose(dt, groundW) {
          const hits = [];
          for (const L of sled.loose || []) {
            if (L.down) continue;
            const g = L.man.g;
            L.v[1] -= 9.81 * dt;
            g.position.x += L.v[0] * dt;
            g.position.y += L.v[1] * dt;
            g.position.z += L.v[2] * dt;
            g.rotation.x += L.spin[0] * dt;
            g.rotation.y += L.spin[1] * dt;
            g.rotation.z += L.spin[2] * dt;
            const gy = groundW(g.position.x, g.position.z);
            if (gy != null && g.position.y <= gy + 0.15) {
              L.down = true;
              hits.push([g.position.x, gy, g.position.z, Math.hypot(...L.v)]);
              sled.lieDown(L, gy);
            }
          }
          for (const L of sled.loose || []) {
            if (!L.down || L.up || L.stays) continue;
            L.clock = (L.clock || 0) + dt;
            if (L.clock >= L.upAt) sled.getUp(L, groundW);
          }
          return hits;
        },
        /** a man where his tumble ended: sitting in the snow (bobManDown24) */
        lieDown(L, gy) {
          const g = L.man.g;
          for (const c of g.children) c.visible = false;
          if (!L.downMesh) {
            L.downMesh = new Mesh(W.partGeometry(part('bobManDown24'), paint, lin(KNIT)), mat);
            L.downMesh.castShadow = true;
            g.add(L.downMesh);
          }
          L.downMesh.visible = true;
          g.rotation.set(0, g.rotation.y, 0, 'YXZ');
          g.position.y = gy;
          L.clock = 0;
        },
        /** on his feet (bobManUp24), a little bent, brushing off the snow */
        getUp(L, groundW) {
          const g = L.man.g;
          L.up = true;
          if (L.downMesh) L.downMesh.visible = false;
          if (!L.upMesh) {
            L.upMesh = new Mesh(W.partGeometry(part('bobManUp24'), paint, lin(KNIT)), mat);
            L.upMesh.castShadow = true;
            g.add(L.upMesh);
          }
          L.upMesh.visible = true;
          const gy = groundW(g.position.x, g.position.z);
          if (gy != null) g.position.y = gy;
        },
        /** on their feet beside the sled for the shot from the bank */
        standUp(groundW) {
          for (const L of sled.loose || []) {
            if (L.down) continue;
            const g = L.man.g;
            const gy = groundW(g.position.x, g.position.z);
            L.down = true;
            sled.lieDown(L, gy ?? g.position.y);
          }
        },
        number(n) {
          const tex = plateTex;
          if (tex?.image) {
            const c = tex.image.getContext('2d');
            const fresh = numberCanvas(n, tex.image.width, tex.image.height);
            c.drawImage(fresh, 0, 0);
            tex.needsUpdate = true;
          }
          for (const t2 of cloths) {
            const c = t2.image.getContext('2d');
            c.drawImage(numberCanvas(n, t2.image.width, t2.image.height), 0, 0);
            t2.needsUpdate = true;
          }
        },
        dispose() {
          root.traverse((x) => {
            x.geometry?.dispose?.();
            if (x.material && x.material !== mat) {
              x.material.map?.dispose?.();
              x.material.dispose?.();
            }
          });
          mat.dispose();
          for (const L of sled.loose || []) {
            L.man.g.traverse((x) => x.geometry?.dispose?.());
            L.man.g.parent?.remove(L.man.g);
          }
          root.parent?.remove(root);
        },
      };
      return sled;
    }
    B.makeSled = makeSled;

    // the brakeman running behind at the start: two frames of the stride
    let pusherG = null;
    function pusherMesh(paint) {
      const { Mesh, Group } = T();
      const g = new Group();
      const a = new Mesh(W.partGeometry(part('bobPusher24'), lin(paint || '#b02020'), lin(DARK)), W.lambert());
      const b = new Mesh(W.partGeometry(part(parts.bobPusher24B ? 'bobPusher24B' : 'bobPusher24'), lin(paint || '#b02020'), lin(DARK)), W.lambert());
      a.castShadow = b.castShadow = true;
      g.add(a, b);
      g.userData = { a, b };
      return g;
    }
    /** the pusher behind the sled (on), the stride's phase 0..1 */
    /** where the brakeman pushing is, in the world (null when he is aboard) */
    B.pusherPos = () => {
      if (!pusherG || !pusherG.visible) return null;
      const v = new (T().Vector3)();
      pusherG.getWorldPosition(v);
      return [v.x, v.y, v.z];
    };
    B.pusher = (sled, on, phase = 0, paint) => {
      if (!sled) return;
      if (!pusherG && on) {
        pusherG = pusherMesh(paint);
        sled.body.add(pusherG);
      }
      if (!pusherG) return;
      pusherG.visible = !!on;
      pusherG.position.set(M().behind + 2.41 - 2.41, 0, 0);
      pusherG.userData.a.visible = phase % 1 < 0.5;
      pusherG.userData.b.visible = phase % 1 >= 0.5;
      // the brakeman's seat is empty until he is on
      const bm = sled.men[4];
      if (bm) bm.g.visible = !on;
    };

    // the starter and his hook, at the front of the sled until the horn
    let starter = null;
    function makeStarter() {
      const { Mesh, Group } = T();
      const g = new Group();
      g.add(new Mesh(W.partGeometry(part('bobStarter24'), lin(COAT), lin(DARK)), W.lambert()));
      const hook = new Mesh(W.partGeometry(part('bobHook24')), W.lambert());
      hook.position.set(0.2, 1.05, 0.1);
      hook.rotation.z = -0.5;
      g.add(hook);
      g.userData.hook = hook;
      g.traverse((m) => (m.castShadow = true));
      return g;
    }
    /** the starter stands by the sled's bow; lifted: the hook up, he steps back */
    B.starter = (lifted) => {
      if (!world) return;
      if (!starter) {
        starter = makeStarter();
        world.group.add(starter);
      }
      // (lifted, he steps back and out of the push camera's line, 3 m behind the brakeman)
      const f = lifted ? frame(-1.0, 1.95) : frame(-0.4, 1.35);
      const st = B.startPlace;
      starter.position.set(f.p[0], f.p[1], f.p[2]);
      starter.rotation.y = Math.atan2(st.L[2], -st.L[0]) + Math.PI;
      starter.userData.hook.rotation.z = lifted ? 0.9 : -0.55;
      starter.userData.hook.rotation.y = lifted ? 0.5 : -0.9;
    };

    // ---------- in and out ----------
    B.enter = async () => {
      await B.models();
      if (B.active) return;
      world = build();
      W.enter(world);
      W.setFog(world.fog);
      camera.far = Math.max(camera.far, 4000);
      camera.updateProjectionMatrix();
      B.active = true;
      B.world = world;
      B.near(0);
    };
    B.leave = () => {
      if (!B.active) return;
      B.active = false;
      starter = null;
      pusherG = null;
      W.leave();
      world = null;
      B.world = null;
      B.cam = null;
      camera.up.set(0, 1, 0);
    };
    /** draw the stretch round s (and the far ground) */
    let nearS = null;
    B.near = (s, back = 60, ahead = 380) => {
      if (!world) return;
      const key = Math.round(s / 10);
      if (key === nearS) return;
      nearS = key;
      for (const b of world.blocks) b.g.visible = b.s1 >= s - back && b.s0 <= s + ahead;
    };
    B.all = () => {
      if (!world) return;
      nearS = null;
      for (const b of world.blocks) b.g.visible = true;
    };
    B.bell = (n) => {
      const b = B.bells?.find((x) => x.n === n);
      if (b) b.t = 2.2;
    };
    B.view = (o) => (B.cam = o);

    // ---------- the shots: the newsreel's tripods (6.3) and the opening ----------
    // each { s (where the sled is when it is framed), at: [s, side, out, height] the tripod, look: s the place it
    // looks at, pan: how far it follows }
    B.shots = () => {
      const t = tr();
      const c3 = t.curves.find((c) => c.n === 3), c13 = t.curves.find((c) => c.n === 13);
      const L = t.length;
      return [
        { name: 'start', from: [9, -1, 3.5, 2.6], s0: -3, s1: 22, look: 0 },
        { name: 'myrtilles', from: [c3.apex + 8, -c3.outside, 3, 2.2], s0: c3.sIn - 25, s1: c3.sOut + 5, look: c3.apex },
        // from behind the people at the exit, on the inside, back up at the high outside bank the sled rides (still 5)
        { name: 'balmat', from: [c13.sOut + 7, -c13.outside, 3.2, 2.3], s0: c13.sIn - 10, s1: c13.sOut + 4, look: c13.apex - 4, lookU: c13.outside * 2.5, fov: 50 },
        { name: 'forest', from: [L - 300, 1, 0.8, 3.4], s0: L - 420, s1: L - 290, look: L - 380 },
        { name: 'finish', from: [L + 14, -1, 9, 2.4], s0: L - 70, s1: L + 30, look: L - 8 },
      ];
    };
    /** a tripod's place: [s, side, out from the edge, height] -> world point */
    B.tripod = (a) => {
      const p = B.beside(a[0], a[1], a[2]);
      return [p.x, p.y + a[3], p.z];
    };

    // ---------- snow thrown up where something comes down (a sled, a man, a trunk) ----------
    const bursts = [];
    let lumpGeo = null, lumpMat = null, woodMat = null;
    /** p: a world point, k: 0..1 how hard; wood: splinters instead of snow */
    B.burst = (p, k = 1, wood = false) => {
      if (!world) return;
      const { Mesh, Geometry, Attribute } = T();
      if (!lumpGeo) {
        // a lump: an octahedron 0.24 m across
        const r = 0.12;
        const v = [r, 0, 0, -r, 0, 0, 0, r, 0, 0, -r, 0, 0, 0, r, 0, 0, -r];
        lumpGeo = new Geometry();
        lumpGeo.setAttribute('position', new Attribute(new Float32Array(v), 3));
        lumpGeo.setIndex(new Attribute(new Uint16Array([0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5]), 1));
        lumpGeo.computeVertexNormals();
        lumpMat = W.lambert({ vertexColors: false, color: 0xf4f6f8 });
        woodMat = W.lambert({ vertexColors: false, color: 0x6a5236 });
      }
      const n = Math.round(10 + 26 * k);
      for (let i = 0; i < n; i++) {
        const m = new Mesh(lumpGeo, wood ? woodMat : lumpMat);
        const a = (i / n) * Math.PI * 2 + i * 0.37, r = (0.6 + ((i * 7919) % 13) / 13) * (1.5 + 3 * k);
        m.position.set(p[0], p[1] + (wood ? 0.8 : 0.2), p[2]);
        if (wood) {
          m.scale.set(0.35, 0.35, 2.5 + ((i * 31) % 5) / 2);
          m.rotation.set(i, i * 1.7, 0);
        } else m.scale.setScalar(0.6 + ((i * 104729) % 11) / 8);
        world.group.add(m);
        bursts.push({ m, v: [Math.cos(a) * r, 2 + 4 * k * (0.5 + ((i * 31) % 7) / 7), Math.sin(a) * r], t: 0 });
      }
    };

    // ---------- the crowd running to a crash, the planks breaking (taken out of the merged blocks, put back) ----------
    const hidden = [];
    const collapse = (tag) => {
      if (!tag.mesh || tag.gone) return;
      const a = tag.mesh.geometry.attributes.position;
      tag.keep = a.array.slice(tag.start * 3, (tag.start + tag.n) * 3);
      for (let i = 1; i < tag.n; i++) for (let k = 0; k < 3; k++) a.array[(tag.start + i) * 3 + k] = a.array[tag.start * 3 + k];
      a.needsUpdate = true;
      tag.gone = true;
      hidden.push(tag);
    };
    const runners = [];
    /** everything back as it was before a heat: the people in their places, the planks whole */
    B.resetCrowd = () => {
      for (const tag of hidden.splice(0)) {
        const a = tag.mesh.geometry.attributes.position;
        a.array.set(tag.keep, tag.start * 3);
        a.needsUpdate = true;
        tag.gone = false;
      }
      for (const r of runners.splice(0)) {
        if (r.own) r.obj.parent?.remove(r.obj);
        else if (r.home) {
          r.obj.position.copy(r.home.p);
          r.obj.rotation.y = r.home.yaw;
        }
      }
    };
    /** after a crash: those within `radius` m of the place run there and gather round; the others near turn to look */
    B.gather = (at, radius = 40, avoid = null) => {
      if (!world) return;
      const { Mesh } = T();
      const near = [];
      for (const tag of B.tagged?.people || []) {
        const d = Math.hypot(tag.x - at[0], tag.z - at[2]);
        if (d < radius * 2 && !tag.gone) near.push([d, tag]);
      }
      near.sort((a, b) => a[0] - b[0]);
      let ring = 0;
      // (a straight run there must not cross the track: the trough has no ground, groundW is null over it)
      // where to stand: round the place, or, where that is over the trough (a sled lying in the track), on the
      // rim on his own side, looking down at it
      // (the side of the ring the camera looks from, `avoid` a direction, is left open)
      const open = avoid ? Math.atan2(avoid[1], avoid[0]) : null;
      const standAt = (x, z, a, rr) => {
        if (open != null && Math.cos(a - open) > 0.55) a += Math.PI * 0.6 * (Math.sin(a - open) >= 0 ? 1 : -1);
        let tx = at[0] + Math.cos(a) * rr, tz = at[2] + Math.sin(a) * rr;
        for (let k = 0; k < 24 && B.groundW(tx, tz) == null; k++) {
          tx += (x - tx) * 0.12;
          tz += (z - tz) * 0.12;
        }
        return [tx, tz];
      };
      const crossesTo = (x, z, to) => {
        for (let k = 1; k <= 8; k++) if (B.groundW(x + ((to[0] - x) * k) / 8, z + ((to[1] - z) * k) / 8) == null) return true;
        return false;
      };
      for (const [d, tag] of near.slice(0, 70)) {
        const a = ring * 2.4 + 0.5, rr = 2.6 + (ring % 3) * 1.1;
        const to = standAt(tag.x, tag.z, a, rr);
        const runs = d < radius && !crossesTo(tag.x, tag.z, to);
        collapse(tag);
        const m = new Mesh(W.partGeometry(part(tag.name), tag.paint, tag.second), W.lambert());
        m.applyMatrix4(tag.m);
        m.castShadow = true;
        world.group.add(m);
        const face = Math.atan2(-(at[2] - tag.z), at[0] - tag.x);
        if (runs) {
          ring++;
          runners.push({ obj: m, own: true, at: [at[0], at[2]], to, v: 4.6 + (ring % 4) * 0.45, wait: 0.15 + (ring % 5) * 0.2 });
        } else {
          runners.push({ obj: m, own: true, look: face, wait: 0.1 + (d % 1) * 0.5 });
        }
      }
      // the bell man or official nearest, if within the radius
      for (const b of B.bells || []) {
        if (!b.g) continue;
        const d = Math.hypot(b.x - at[0], b.z - at[2]);
        const to = standAt(b.x, b.z, ring * 2.4, 3.2);
        if (d < radius && !crossesTo(b.x, b.z, to)) {
          ring++;
          runners.push({ obj: b.g, at: [at[0], at[2]], home: { p: b.g.position.clone(), yaw: b.g.rotation.y }, to, v: 5, wait: 0.4 });
        }
      }
      return { run: runners.filter((r) => r.to).length, look: runners.filter((r) => r.look != null).length };
    };
    /** a plank wall broken at s on `side`: the planks there gone, splinters */
    B.breakPlanks = (p) => {
      let best = null, bd = 4;
      for (const tag of B.tagged?.planks || []) {
        const d = Math.hypot(tag.x - p[0], tag.z - p[2]);
        if (d < bd) {
          bd = d;
          best = tag;
        }
      }
      if (best) collapse(best);
      B.burst(p, 1, true);
      return !!best;
    };

    // ---------- every frame: the camera, the sun, the bell men, the goods car ----------
    let clock = 0;
    vgp.beforeRender((dt) => {
      if (!B.active || !world) return;
      dt = Math.max(0, dt);
      clock += dt;
      for (const r of runners) {
        if (r.wait > 0) {
          r.wait -= dt;
          continue;
        }
        const o = r.obj;
        if (r.look != null) {
          o.rotation.y += (r.look - o.rotation.y) * Math.min(1, dt * 4);
          continue;
        }
        if (!r.to) continue;
        const dx = r.to[0] - o.position.x, dz = r.to[1] - o.position.z, d = Math.hypot(dx, dz);
        if (d < 0.1) {
          if (r.at) o.rotation.y = Math.atan2(-(r.at[1] - o.position.z), r.at[0] - o.position.x);
          continue;
        }
        const stepL = Math.min(d, r.v * dt);
        o.position.x += (dx / d) * stepL;
        o.position.z += (dz / d) * stepL;
        const gy = B.groundW(o.position.x, o.position.z);
        if (gy != null) o.position.y = gy;
        // facing the way he runs; at the end, the sled (the middle of the ring)
        o.rotation.y = Math.atan2(-dz, dx);
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.t += dt;
        b.v[1] -= 9.81 * dt;
        b.m.position.x += b.v[0] * dt;
        b.m.position.y += b.v[1] * dt;
        b.m.position.z += b.v[2] * dt;
        if (b.t > 1.5) {
          b.m.parent?.remove(b.m);
          bursts.splice(i, 1);
        }
      }
      for (const b of B.bells || []) {
        if (b.t > 0) b.t -= dt;
        if (b.arm) b.arm.rotation.z = b.t > 0 ? 1.9 + Math.sin(clock * 20) * 0.5 : 0.1;
      }
      // the goods car going up the service line, slowly, with a sled on it
      if (B.car && B.cable?.length > 1) {
        const n = B.cable.length - 1;
        const k = ((clock * 1.2) / (n * 160)) % 1;
        const seg = Math.min(n - 1, Math.floor((1 - k) * n)), f = (1 - k) * n - seg;
        const a = B.cable[seg], b = B.cable[seg + 1];
        B.car.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
        // +x up the line (towards the start), pitched with the cable
        B.car.rotation.set(0, Math.atan2(-(a[2] - b[2]), a[0] - b[0]), Math.atan2(a[1] - b[1], Math.hypot(a[0] - b[0], a[2] - b[2])), 'YXZ');
      }
      const c = B.cam;
      if (c && !vgp.director?.busy) {
        camera.position.set(c.from[0], c.from[1], c.from[2]);
        if (c.up) camera.up.set(c.up[0], c.up[1], c.up[2]);
        else camera.up.set(0, 1, 0);
        camera.lookAt(c.look[0], c.look[1], c.look[2]);
        const fov = c.fov || 60;
        if (Math.abs(camera.fov - fov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        W.sunOn(c.look[0], c.look[1], c.look[2]);
      }
    });
    B.reduced = reduced;
    B.touch = touch;
    B.numberCanvas = numberCanvas;
  });
})();
