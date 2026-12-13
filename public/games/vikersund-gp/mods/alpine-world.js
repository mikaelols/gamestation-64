// Vikersund GP mods: what is drawn on an alpine slope. See vikersund-gp/SLALOM.md, sections 3.3, 5.5, 7 and 8.
//
// The terrain mesh (from the course's height function), the gates (poles that fold and whip back up, panels that
// snap), nets, start house, finish, crowd, trees, the blue dye lines and the snow's grain; fog and light. It hides the
// jumping world on the way in and brings it back on the way out (`enter`, `leave`).
//
// Model parts come from assets/models/alpine-*.vgm (made in Blender by vikersund-gp/models/). Every part has a
// stand-in of the same size, origin and direction, so nothing waits for a model: a part missing from the files keeps
// its stand-in, and `?models=0` uses stand-ins only. `__vgp.alpine.reloadModels()` reads the files again.
//
// Colour is in the corners: zone 0 is multiplied by the paint (a team or gate colour), zone 1 is the corner's own
// colour, zone 2 is multiplied by the second colour. 1 unit is 1 metre here (the jumping world is drawn 3 times too
// big; the alpine world is not).
//
//   vgp.alpineWorld.models()                     -> Promise: the parts are read (or found missing)
//   vgp.alpineWorld.build(course, { disc, era })  -> a slope: { group, gates, setBoard, setScore, update, dispose }
//   vgp.alpineWorld.enter(slope) / leave()        hide the jumping world and show the slope, and the other way
//   vgp.alpineWorld.part(name), .meta, .T          for alpine-skier.js: a part, the files' meta, the three.js classes
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const useModels = new URLSearchParams(location.search).get('models') !== '0';
  const FILES = ['alpine-gates', 'alpine-gear', 'alpine-skier', 'alpine-venue', 'alpine-1952', 'alpine-dh52'];
  const RAD = Math.PI / 180;
  const Course = globalThis.AlpineCourse;

  const W = (vgp.alpineWorld = { ready: false, meta: {}, active: false });

  // ---------- colours ----------
  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  /** '#rrggbb' (sRGB) -> [r, g, b] linear, as the files' corner colours are */
  function lin(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255)];
  }
  W.lin = lin;
  const GATE = { red: lin('#d01c1f'), blue: lin('#1f4fd0'), yellow: lin('#f0c419') };

  // ---------- stand-ins: plain shapes with each part's size, origin and direction ----------
  function shapes() {
    const pos = [], nrm = [], col = [], zone = [], uv = [], idx = [];
    let hasUv = false;
    const vert = (p, n, c, z, t) => {
      pos.push(p[0], p[1], p[2]);
      nrm.push(n[0], n[1], n[2]);
      col.push(c[0], c[1], c[2]);
      zone.push(z);
      uv.push(t ? t[0] : 0, t ? t[1] : 0);
      return pos.length / 3 - 1;
    };
    const quad = (a, b, c, d, colr, z, uvs) => {
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(...n) || 1;
      const nn = [n[0] / l, n[1] / l, n[2] / l];
      if (uvs) hasUv = true;
      const i = [a, b, c, d].map((p, k) => vert(p, nn, colr, z, uvs && uvs[k]));
      idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    };
    const api = {
      /** a box from min to max */
      box(min, max, c, z = 0) {
        const [x0, y0, z0] = min, [x1, y1, z1] = max;
        quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, z);
        quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, z);
        quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, z);
        quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, z);
        quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, z);
        quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, z);
        return api;
      },
      /** an eight-sided tube along y from y0 (radius r0) to y1 (radius r1), centred on (cx, cz) */
      tube(y0, y1, r0, r1, c, z = 0, cx = 0, cz = 0, sides = 8) {
        for (let i = 0; i < sides; i++) {
          const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
          const p = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
          // wound so the faces (and their normals) look outwards; the top cap up, the bottom cap down
          quad(p(a1, r0, y0), p(a0, r0, y0), p(a0, r1, y1), p(a1, r1, y1), c, z);
          if (r1 > 0) quad(p(a1, r1, y1), p(a0, r1, y1), [cx, y1, cz], [cx, y1, cz], c, z);
          if (r0 > 0) quad(p(a0, r0, y0), p(a1, r0, y0), [cx, y0, cz], [cx, y0, cz], c, z);
        }
        return api;
      },
      /** a sheet from a, spanning u (to b) and v (to d) in nu × nv squares, uv over the whole (for cloth that waves) */
      grid(a, b, d, nu, nv, colr, z = 1) {
        const at = (u, v) => [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v, a[2] + (b[2] - a[2]) * u + (d[2] - a[2]) * v];
        for (let i = 0; i < nu; i++) {
          for (let j = 0; j < nv; j++) {
            const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
            quad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), colr, z, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
          }
        }
        return api;
      },
      /** a flat picture: corners a b c d, uv over it */
      sheet(a, b, c, d, colr, z = 1) {
        quad(a, b, c, d, colr, z, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        return api;
      },
      part(name) {
        return {
          name,
          standIn: true,
          position: new Float32Array(pos),
          normal: new Float32Array(nrm),
          colour: new Float32Array(col),
          zone: new Float32Array(zone),
          uv: hasUv ? new Float32Array(uv) : null,
          index: new Uint16Array(idx),
        };
      },
    };
    return api;
  }

  const WHITE = [1, 1, 1];
  const GREY = lin('#9aa2ab');
  const DARK = lin('#26282c');
  const SKIN = lin('#d9a27f');
  const WOOD = lin('#7a5532');
  const STEEL = lin('#8d9399');
  const AMBER = lin('#5a3a10');
  const SPRUCE = lin('#1f3d2a');

  const STAND_INS = {
    // the skier (7.2): origins at the joints, limbs down −y, right side (+z)
    hips: (s) => s.box([-0.11, -0.12, -0.17], [0.11, 0.16, 0.17], WHITE, 0),
    chest: (s) => s.box([-0.12, 0, -0.2], [0.13, 0.42, 0.2], WHITE, 0).box([-0.06, 0.42, -0.06], [0.06, 0.48, 0.06], WHITE, 0),
    bib: (s) => s.sheet([0.135, 0.12, -0.15], [0.135, 0.12, 0.15], [0.135, 0.34, 0.15], [0.135, 0.34, -0.15], WHITE),
    head: (s) => s.tube(-0.05, 0.13, 0.11, 0.12, WHITE, 0).tube(0.13, 0.23, 0.12, 0.04, WHITE, 0),
    lens: (s) => s.box([0.1, 0.05, -0.09], [0.135, 0.1, 0.09], AMBER, 1),
    upperArm: (s) => s.tube(-0.3, 0.03, 0.045, 0.055, WHITE, 0),
    foreArm: (s) => s.tube(-0.27, 0.02, 0.04, 0.045, WHITE, 0).box([-0.03, -0.35, -0.04], [0.07, -0.27, 0.04], DARK, 1),
    thigh: (s) => s.tube(-0.45, 0.04, 0.065, 0.09, WHITE, 0),
    shin: (s) => s.tube(-0.43, 0.03, 0.055, 0.06, WHITE, 0),
    shinGuard: (s) => s.box([0.05, -0.31, -0.05], [0.08, -0.02, 0.05], WHITE, 1),
    boot: (s) => s.box([-0.115, 0, -0.055], [0.195, 0.17, 0.055], WHITE, 2).box([-0.115, 0, -0.056], [0.195, 0.025, 0.056], DARK, 1),
    // gear (7.3)
    skiSL: (s) => s.box([-0.86, 0, -0.033], [1.05, 0.022, 0.033], WHITE, 0).box([1.05, 0, -0.04], [1.17, 0.06, 0.04], WHITE, 0).box([-0.15, 0.022, -0.03], [0.25, 0.034, 0.03], STEEL, 1),
    skiGS: (s) => s.box([-0.86, 0, -0.035], [1.09, 0.022, 0.035], WHITE, 0).box([1.09, 0, -0.04], [1.21, 0.06, 0.04], WHITE, 0).box([-0.15, 0.022, -0.03], [0.25, 0.034, 0.03], STEEL, 1),
    pole: (s) => s.tube(-1.18, 0.06, 0.008, 0.014, WHITE, 0).tube(-1.1, -1.08, 0.04, 0.04, DARK, 1),
    poleGuard: (s) => s.box([0.02, -0.06, -0.045], [0.05, 0.06, 0.045], DARK, 1),
    // gates (7.4)
    slBase: (s) => s.tube(0, 0.06, 0.025, 0.02, DARK, 1),
    slShaft: (s) => s.tube(0, 1.8, 0.014, 0.012, WHITE, 0, 0, 0, 6),
    gsPole: (s) => s.tube(0, 1.8, 0.014, 0.012, WHITE, 0, 0, 0, 6),
    gsPanel: (s) => s.sheet([0, -0.5, -0.375], [0, -0.5, 0.375], [0, 0, 0.375], [0, 0, -0.375], WHITE, 0), // faces up the hill (−x), u from −z to +z
    // the venue (7.5)
    startHouse: (s) =>
      s
        .box([-3.2, -0.9, -1.6], [0.0, 0.0, 1.6], lin('#e8ecf0'), 1)
        .box([-3.2, 0, -1.6], [-2.9, 2.4, 1.6], WOOD, 1)
        .box([-3.2, 0, -1.6], [0.1, 2.4, -1.4], WOOD, 1)
        .box([-3.2, 0, 1.4], [0.1, 2.4, 1.6], WOOD, 1)
        .box([-3.4, 2.4, -1.8], [0.5, 2.65, 1.8], lin('#f4f6f8'), 1),
    startBoard: (s) => s.sheet([0.12, 1.9, 0.85], [0.12, 1.9, -0.85], [0.12, 2.16, -0.85], [0.12, 2.16, 0.85], WHITE),
    startWand: (s) => s.tube(-0.4, 0.05, 0.025, 0.025, DARK, 1).box([-0.015, -0.015, 0], [0.015, 0.015, 0.75], lin('#f2d21b'), 1),
    startClock: (s) => s.tube(0, 0.9, 0.03, 0.03, DARK, 1).box([-0.08, 0.9, -0.15], [0.07, 1.2, 0.15], DARK, 1),
    finishPost: (s) => s.box([-0.14, 0, -0.14], [0.14, 2.56, 0.14], lin('#e6e9ec'), 1),
    finishBanner: (s) => s.sheet([0, 0, 6], [0, 0, -6], [0, 1.2, -6], [0, 1.2, 6], WHITE),
    scoreboard: (s) => s.box([-0.1, 0, -1.9], [0.1, 2.1, -1.7], DARK, 1).box([-0.1, 0, 1.7], [0.1, 2.1, 1.9], DARK, 1).box([-0.12, 2.0, -2.05], [0.12, 5.0, 2.05], DARK, 1),
    scoreFace: (s) => s.sheet([-0.13, 2.1, 1.9], [-0.13, 2.1, -1.9], [-0.13, 4.9, -1.9], [-0.13, 4.9, 1.9], WHITE),
    netPost: (s) => s.box([-0.025, 0, -0.02], [0.025, 1.6, 0.02], lin('#d21f1f'), 1),
    netPanel: (s) => s.sheet([0, 0, 0], [2, 0, 0], [2, 1.3, 0], [0, 1.3, 0], WHITE),
    padFence: (s) => s.box([-1, 0, -0.15], [1, 1.1, 0.15], WHITE, 0),
    tvTower: (s) => s.box([-1, 0, -1], [1, 0.15, 1], STEEL, 1).box([-0.95, 0, -0.95], [-0.85, 3.6, -0.85], STEEL, 1).box([0.85, 0, -0.95], [0.95, 3.6, -0.85], STEEL, 1).box([-0.95, 0, 0.85], [-0.85, 3.6, 0.95], STEEL, 1).box([0.85, 0, 0.85], [0.95, 3.6, 0.95], STEEL, 1).box([-1, 3.6, -1], [1, 3.75, 1], STEEL, 1).box([-0.25, 3.75, -0.25], [0.25, 4.6, 0.25], DARK, 1),
    spectator: (s) => s.box([-0.12, 0, -0.18], [0.12, 0.85, 0.18], WHITE, 2).box([-0.15, 0.85, -0.22], [0.15, 1.5, 0.22], WHITE, 0).box([-0.1, 1.5, -0.1], [0.1, 1.75, 0.1], SKIN, 1),
    spectatorCheer: (s) => s.box([-0.12, 0, -0.18], [0.12, 0.85, 0.18], WHITE, 2).box([-0.15, 0.85, -0.22], [0.15, 1.5, 0.22], WHITE, 0).box([-0.1, 1.5, -0.1], [0.1, 1.75, 0.1], SKIN, 1).box([-0.05, 1.4, -0.36], [0.05, 1.95, -0.26], WHITE, 0).box([-0.05, 1.4, 0.26], [0.05, 1.95, 0.36], WHITE, 0),
    official: (s) => s.box([-0.12, 0, -0.18], [0.12, 0.85, 0.18], DARK, 1).box([-0.15, 0.85, -0.22], [0.15, 1.5, 0.22], lin('#e85d1c'), 1).box([-0.1, 1.5, -0.1], [0.1, 1.75, 0.1], SKIN, 1),
    spruce: (s) => s.tube(-0.3, 1.2, 0.18, 0.15, WOOD, 1).tube(0.8, 4.5, 1.75, 1.0, SPRUCE, 1).tube(3.5, 7.0, 1.25, 0.55, SPRUCE, 1).tube(6.2, 9.0, 0.75, 0, SPRUCE, 1),
    spruceSmall: (s) => s.tube(-0.3, 0.6, 0.1, 0.08, WOOD, 1).tube(0.4, 2.6, 0.95, 0.5, SPRUCE, 1).tube(2.2, 4.5, 0.6, 0, SPRUCE, 1),
    flagPole: (s) => s.tube(0, 6, 0.05, 0.03, STEEL, 1),
    // 1952 (7.6): the same shapes in the clothes of the time
    head52: (s) => s.tube(-0.05, 0.13, 0.1, 0.11, SKIN, 1).tube(0.13, 0.22, 0.11, 0.05, WHITE, 0),
    lens52: (s) => s.box([0.1, 0.05, -0.07], [0.12, 0.08, 0.07], AMBER, 1),
    chest52: (s) => s.box([-0.13, 0, -0.21], [0.14, 0.44, 0.21], WHITE, 0),
    bib52: (s) => s.sheet([0.145, 0.12, -0.15], [0.145, 0.12, 0.15], [0.145, 0.33, 0.15], [0.145, 0.33, -0.15], WHITE),
    hips52: (s) => s.box([-0.13, -0.15, -0.18], [0.11, 0.23, 0.18], WHITE, 2),
    thigh52: (s) => s.tube(-0.5, 0.06, 0.09, 0.1, WHITE, 2),
    shin52: (s) => s.tube(-0.45, 0.04, 0.065, 0.08, WHITE, 2),
    boot52: (s) => s.box([-0.115, 0, -0.05], [0.195, 0.14, 0.05], lin('#3b2414'), 1),
    ski52: (s) => s.box([-0.92, 0, -0.04], [1.1, 0.025, 0.04], lin('#9b6b3a'), 1).box([1.1, 0, -0.03], [1.24, 0.08, 0.03], lin('#9b6b3a'), 1),
    pole52: (s) => s.tube(-1.28, 0.06, 0.01, 0.014, lin('#c9b27a'), 1).tube(-1.2, -1.18, 0.07, 0.07, DARK, 1),
    // the gate of the feel pass (7.6, F5): a 2.2 m pole, and its flag on its own so it can wave
    flagPole52: (s) => s.tube(0, 2.2, 0.022, 0.018, WOOD, 1),
    flagCloth52: (s) => s.grid([0, 0, 0.02], [0, 0, 0.52], [0, -0.4, 0.02], 4, 3, WHITE, 0),
    startHut52: (s) => s.box([-2.4, -0.9, -1.5], [1.1, 0, 1.5], lin('#e8ecf0'), 1).box([-2.4, 0, -1.5], [-2.1, 2.2, 1.5], WOOD, 1).box([-2.4, 0, -1.5], [0.6, 2.2, -1.3], WOOD, 1).box([-2.4, 0, 1.3], [0.6, 2.2, 1.5], WOOD, 1).box([-2.6, 2.2, -1.7], [0.8, 2.36, 1.7], WOOD, 1),
    rope52: (s) => s.box([-0.02, 0, -0.02], [0.02, 1.0, 0.02], WOOD, 1).box([0, 0.85, -0.01], [2, 0.87, 0.01], lin('#b39a6b'), 1),
    // the crowd of 1952 (7.6, F5): coat paint (0), trousers second (2); arms up as the skier passes
    crowd52a: (s) => s.box([-0.1, 0, -0.16], [0.1, 0.5, 0.16], WHITE, 2).box([-0.16, 0.35, -0.22], [0.16, 1.45, 0.22], WHITE, 0).box([-0.09, 1.45, -0.09], [0.11, 1.66, 0.09], SKIN, 1).box([-0.2, 1.64, -0.2], [0.2, 1.67, 0.2], DARK, 1).box([-0.12, 1.66, -0.12], [0.12, 1.77, 0.12], DARK, 1),
    crowd52b: (s) => s.box([-0.1, 0, -0.16], [0.1, 0.82, 0.16], WHITE, 2).box([-0.15, 0.8, -0.21], [0.15, 1.42, 0.21], WHITE, 0).box([-0.09, 1.42, -0.09], [0.11, 1.63, 0.09], SKIN, 1).box([-0.11, 1.6, -0.11], [0.16, 1.7, 0.11], lin('#3a3f48'), 1),
    crowd52c: (s) => s.box([-0.08, 0, -0.13], [0.08, 0.4, 0.13], lin('#2a2420'), 1).box([-0.17, 0.38, -0.22], [0.17, 1.36, 0.22], WHITE, 0).box([-0.09, 1.36, -0.09], [0.11, 1.56, 0.09], SKIN, 1).box([-0.12, 1.48, -0.12], [0.1, 1.64, 0.12], WHITE, 2),
    crowd52aUp: (s) => STAND_INS.crowd52a(s).box([-0.05, 1.35, 0.2], [0.05, 1.95, 0.3], WHITE, 0),
    crowd52bUp: (s) => STAND_INS.crowd52b(s).box([-0.05, 1.3, -0.3], [0.05, 1.9, -0.2], WHITE, 0).box([-0.05, 1.3, 0.2], [0.05, 1.9, 0.3], WHITE, 0),
    crowd52cUp: (s) => STAND_INS.crowd52c(s).box([-0.05, 1.25, 0.2], [0.05, 1.8, 0.3], WHITE, 0),
    // a gate keeper on the course: a headless body with a shovel or a spare pole; the head apart, origin at the neck
    keeper52: (s) => s.box([-0.1, 0, -0.16], [0.1, 0.8, 0.16], WHITE, 2).box([-0.16, 0.78, -0.22], [0.16, 1.5, 0.22], WHITE, 0).box([0.12, 0, 0.3], [0.16, 1.15, 0.34], WOOD, 1).box([0.05, 0, 0.24], [0.25, 0.3, 0.4], STEEL, 1),
    keeper52Pole: (s) => s.box([-0.1, 0, -0.16], [0.1, 0.8, 0.16], WHITE, 2).box([-0.16, 0.78, -0.22], [0.16, 1.5, 0.22], WHITE, 0).box([0.2, 1.05, -1.0], [0.24, 1.09, 1.0], WOOD, 1),
    keeperHead52: (s) => s.box([-0.09, 0, -0.09], [0.11, 0.21, 0.09], SKIN, 1).box([-0.11, 0.17, -0.11], [0.17, 0.27, 0.11], DARK, 1),
    spectator52: (s) => s.box([-0.14, 0, -0.2], [0.14, 1.45, 0.2], WHITE, 0).box([-0.1, 1.45, -0.1], [0.1, 1.68, 0.1], SKIN, 1).box([-0.13, 1.66, -0.13], [0.13, 1.75, 0.13], DARK, 1),
    // the downhill of 1952 (DOWNHILL.md, section 9): every part's size, origin and direction as alpine-dh52.vgm has it
    dhPole52: (s) => s.tube(-0.25, 2.6, 0.022, 0.018, WOOD, 1, 0, 0, 6),
    // the cloth between two poles 1.0 m apart: z −0.5 to +0.5, its top at y 2.5, facing up the hill; u from pole to pole
    dhBanner52: (s) => s.grid([0, 1.8, -0.5], [0, 1.8, 0.5], [0, 2.5, -0.5], 5, 4, WHITE, 0),
    strawBale52: (s) => s.box([-0.45, 0, -0.225], [0.45, 0.35, 0.225], lin('#c8a24e'), 1),
    strawStack52: (s) => {
      const straw = lin('#c8a24e'), snow = lin('#f2f5f8');
      for (let i = 0; i < 3; i++) s.box([-1.35 + i * 0.9, 0, -0.225], [-0.45 + i * 0.9, 0.35, 0.225], straw, 1);
      for (let i = 0; i < 2; i++) s.box([-0.9 + i * 0.9, 0.35, -0.21], [i * 0.9, 0.7, 0.21], straw, 1);
      s.box([-0.45, 0.7, -0.2], [0.45, 1.05, 0.2], straw, 1);
      return s.box([-0.4, 1.05, -0.18], [0.4, 1.1, 0.18], snow, 1);
    },
    // 3 m of wooden snow fence, 1.2 m high, leaning back 8° with its top towards +z; posts and props behind (+z)
    snowFence52: (s) => {
      const wood = lin('#6b4a2c'), lean = Math.tan(8 * RAD);
      for (let i = 0; i < 22; i++) {
        const x0 = -1.48 + i * (2.96 / 22), x1 = x0 + 0.07;
        s.sheet([x0, 0, 0], [x1, 0, 0], [x1, 1.2, 1.2 * lean], [x0, 1.2, 1.2 * lean], wood, 1);
        s.sheet([x1, 0, 0.02], [x0, 0, 0.02], [x0, 1.2, 1.2 * lean + 0.02], [x1, 1.2, 1.2 * lean + 0.02], wood, 1);
      }
      for (const y of [0.3, 0.95]) s.box([-1.5, y, y * lean + 0.02], [1.5, y + 0.08, y * lean + 0.06], wood, 1);
      for (const x of [-1.45, 1.45]) s.box([x - 0.04, 0, 0.03], [x + 0.04, 1.25, 0.11], wood, 1).box([x - 0.03, 0, 0.11], [x + 0.03, 0.9, 0.65], wood, 1);
      return s;
    },
    firBranch52: (s) => s.box([-0.4, 0, -0.12], [0.4, 0.05, 0.12], lin('#2c4a30'), 1).box([-0.1, 0, -0.26], [0.3, 0.1, 0.26], lin('#2f5234'), 1),
    rock52a: (s) => s.tube(-0.3, 0.75, 1.25, 0.75, lin('#4d4a47'), 1, 0, 0, 6).tube(0.75, 1.0, 0.75, 0.3, lin('#eef2f6'), 1, 0, 0, 6).tube(-0.3, 0.5, 0.6, 0.4, lin('#45423f'), 1, 1.0, 0.5, 5),
    rock52b: (s) => s.tube(-0.4, 1.3, 2.1, 1.2, lin('#4a4744'), 1, 0, 0, 7).tube(1.3, 1.7, 1.2, 0.4, lin('#eef2f6'), 1, 0, 0, 7).tube(-0.4, 0.8, 0.9, 0.6, lin('#43403d'), 1, 1.6, -0.9, 5),
    birch52: (s) =>
      s
        .tube(-0.2, 1.1, 0.07, 0.05, lin('#d8d3c6'), 1, 0, 0, 5)
        .tube(1.0, 2.0, 0.05, 0.015, lin('#cfc9ba'), 1, 0.25, 0, 5)
        .tube(0.9, 1.9, 0.62, 0.05, lin('#6e5a4b'), 1, 0.35, 0, 6),
    finishBanner52: (s) => s.tube(-0.4, 3.5, 0.06, 0.05, WOOD, 1, 0, -4.5, 6).tube(-0.4, 3.5, 0.06, 0.05, WOOD, 1, 0, 4.5, 6).box([-0.01, 3.2, -4.5], [0.01, 3.24, -4.2], lin('#3a3026'), 1).box([-0.01, 3.2, 4.2], [0.01, 3.24, 4.5], lin('#3a3026'), 1),
    finishCloth52: (s) => s.grid([0, 2.85, 4.2], [0, 2.85, -4.2], [0, 3.55, 4.2], 8, 1, WHITE, 0),
    timerTable52: (s) =>
      s
        .box([-0.3, 0.7, -0.8], [0.3, 0.74, 0.8], WOOD, 1)
        .box([-0.28, 0, -0.75], [-0.24, 0.7, -0.71], WOOD, 1)
        .box([-0.28, 0, 0.71], [-0.24, 0.7, 0.75], WOOD, 1)
        .box([0.24, 0, -0.75], [0.28, 0.7, -0.71], WOOD, 1)
        .box([0.24, 0, 0.71], [0.28, 0.7, 0.75], WOOD, 1)
        .box([-0.1, 0.74, 0.2], [0.1, 0.9, 0.4], DARK, 1)
        .box([-0.76, 0, -0.85], [-0.5, 0.45, 0.85], WOOD, 1)
        .box([-0.7, 0.45, -0.6], [-0.4, 1.1, -0.2], WHITE, 0)
        .box([-0.62, 1.1, -0.5], [-0.42, 1.32, -0.3], SKIN, 1)
        .box([-0.7, 0.45, 0.2], [-0.4, 1.1, 0.6], WHITE, 0)
        .box([-0.62, 1.1, 0.3], [-0.42, 1.32, 0.5], SKIN, 1)
        .box([-0.66, 1.28, -0.54], [-0.38, 1.34, -0.26], WHITE, 2),
  };

  function standIn(name) {
    const make = STAND_INS[name];
    if (!make) throw new Error(`alpine-world: no stand-in for ${name}`);
    const s = shapes();
    make(s);
    return s.part(name);
  }
  W.standIn = standIn;

  // ---------- the model files ----------
  const loaded = {};
  let loading = null;
  /** Read the model files (again, with `fresh`). Missing files are normal: their parts keep their stand-ins. */
  W.models = (fresh = false) => {
    if (loading && !fresh) return loading;
    if (fresh) for (const k of Object.keys(loaded)) delete loaded[k];
    const bust = fresh ? `?t=${Date.now()}` : '';
    loading = Promise.all(
      FILES.map(async (f) => {
        if (!useModels || !vgp.modelFile) return;
        try {
          const file = await vgp.modelFile.load(`./assets/models/${f}.vgm${bust}`);
          Object.assign(loaded, file.parts);
          Object.assign(W.meta, file.meta || {});
        } catch (err) {
          // a missing file is answered with the page itself: not a model file. Quietly keep the stand-ins.
          if (!/not a model file|404/.test(String(err?.message))) console.warn(`[vgp] ${f}.vgm could not be read, stand-ins instead`, err);
        }
      }),
    ).then(() => {
      W.ready = true;
    });
    return loading;
  };
  /** A part by name: from the files if it is there, else its stand-in. */
  W.part = (name) => loaded[name] || standIn(name);
  W.has = (name) => !!loaded[name];

  /** The same part for the other side of the body: z turned round. */
  W.mirrored = (part) => {
    const flip = (src) => {
      if (!src) return src;
      const out = Float32Array.from(src);
      for (let i = 2; i < out.length; i += 3) out[i] = -out[i];
      return out;
    };
    const index = Uint16Array.from(part.index);
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    return { ...part, position: flip(part.position), normal: flip(part.normal), index };
  };

  vgp.ready((game) => {
    const { scene, camera } = game;
    const world = scene.getObjectByName('world');
    const terrainMesh = world?.getObjectByName('terrain');
    const root = scene.getObjectByName('jumperRoot');
    const jumperGroup = scene.getObjectByName('jumper');
    let Basic = null;
    scene.traverse((o) => {
      const m = o.material;
      if (!Basic && m && !Array.isArray(m) && m.type === 'MeshBasicMaterial') Basic = m.constructor;
    });
    const CanvasTexture = scene.getObjectByName('banners')?.material?.map?.constructor;
    let PointsCls = null, Shader = null;
    world?.getObjectByName('snowfall')?.traverse((o) => {
      if (o.isPoints && !PointsCls) {
        PointsCls = o.constructor;
        Shader = o.material?.constructor;
      }
    });
    if (!world || !terrainMesh || !root || !jumperGroup || !Basic || !CanvasTexture) {
      console.warn('[vgp] the alpine world cannot find what it needs in the game: alpine events are off');
      return;
    }
    const T = {
      Mesh: terrainMesh.constructor,
      Geometry: terrainMesh.geometry.constructor,
      Attribute: terrainMesh.geometry.attributes.position.constructor,
      Lambert: terrainMesh.material.constructor,
      Basic,
      CanvasTexture,
      Group: jumperGroup.constructor,
      Vector3: root.position.constructor,
      Quaternion: root.quaternion.constructor,
      Matrix4: root.matrix.constructor,
      Euler: root.rotation.constructor,
      Color: terrainMesh.material.color.constructor,
      Points: PointsCls,
      Shader,
    };
    W.T = T;
    const { Mesh, Geometry, Attribute, Lambert, Group, Vector3, Matrix4, Quaternion } = T;
    W.models();

    // ---------- geometry from parts ----------
    /** A part's geometry, coloured by zone: paint and second are linear [r, g, b]. */
    function partGeometry(part, paint = WHITE, second = WHITE) {
      const n = part.position.length / 3;
      const colour = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const z = part.zone[i];
        const k = z === 0 ? paint : z === 2 ? second : WHITE;
        for (let a = 0; a < 3; a++) colour[i * 3 + a] = part.colour[i * 3 + a] * k[a];
      }
      const g = new Geometry();
      g.setAttribute('position', new Attribute(part.position, 3));
      g.setAttribute('color', new Attribute(colour, 3));
      if (part.normal) g.setAttribute('normal', new Attribute(part.normal, 3));
      if (part.uv) g.setAttribute('uv', new Attribute(part.uv, 2));
      g.setIndex(new Attribute(part.index, 1));
      if (!part.normal) g.computeVertexNormals();
      g.computeBoundingSphere();
      return g;
    }
    W.partGeometry = partGeometry;

    /**
     * Many placed copies of parts as one geometry (one draw call). items: [{ part, m: Matrix4, paint, second }].
     * Returns the geometry and where each item's corners start (for the gates that move).
     */
    function merged(items, withUv = false) {
      let nv = 0, ni = 0;
      for (const it of items) {
        nv += it.part.position.length / 3;
        ni += it.part.index.length;
      }
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
      const uv = withUv ? new Float32Array(nv * 2) : null;
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let v = 0, k = 0;
      const ranges = [];
      for (const it of items) {
        const p = it.part, e = it.m.elements, n = p.position.length / 3;
        const paint = it.paint || WHITE, second = it.second || WHITE;
        ranges.push(v);
        for (let i = 0; i < n; i++) {
          const x = p.position[i * 3], y = p.position[i * 3 + 1], z = p.position[i * 3 + 2];
          pos[(v + i) * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
          pos[(v + i) * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          pos[(v + i) * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          if (p.normal) {
            const a = p.normal[i * 3], b = p.normal[i * 3 + 1], c = p.normal[i * 3 + 2];
            let nx = e[0] * a + e[4] * b + e[8] * c, ny = e[1] * a + e[5] * b + e[9] * c, nz = e[2] * a + e[6] * b + e[10] * c;
            const l = Math.hypot(nx, ny, nz) || 1;
            nrm[(v + i) * 3] = nx / l;
            nrm[(v + i) * 3 + 1] = ny / l;
            nrm[(v + i) * 3 + 2] = nz / l;
          }
          const zn = p.zone[i];
          const kc = zn === 0 ? paint : zn === 2 ? second : WHITE;
          for (let a = 0; a < 3; a++) col[(v + i) * 3 + a] = p.colour[i * 3 + a] * kc[a];
          if (uv && p.uv) {
            uv[(v + i) * 2] = p.uv[i * 2];
            uv[(v + i) * 2 + 1] = p.uv[i * 2 + 1];
          }
        }
        for (let i = 0; i < p.index.length; i++) idx[k + i] = p.index[i] + v;
        v += n;
        k += p.index.length;
      }
      const g = new Geometry();
      g.setAttribute('position', new Attribute(pos, 3));
      g.setAttribute('normal', new Attribute(nrm, 3));
      g.setAttribute('color', new Attribute(col, 3));
      if (uv) g.setAttribute('uv', new Attribute(uv, 2));
      g.setIndex(new Attribute(idx, 1));
      g.computeBoundingSphere();
      return { geometry: g, ranges };
    }
    W.merged = merged;

    const tmpM = new Matrix4(), tmpQ = new Quaternion(), tmpV = new Vector3(), tmpS = new Vector3(), upV = new Vector3(0, 1, 0);
    /** A placing matrix: at (x, y, z), turned `yaw` about y (+ turns +x towards −z, as three.js does), scaled. */
    function place(x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) {
      const m = new Matrix4();
      tmpQ.setFromAxisAngle(upV, yaw);
      return m.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(sx, sy, sz));
    }
    W.place = place;

    // ---------- materials and pictures ----------
    const canvas = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    function texture(cv, repeat = false) {
      const t = new CanvasTexture(cv);
      t.colorSpace = 'srgb';
      t.anisotropy = 8;
      if (repeat) t.wrapS = t.wrapT = 1000; // RepeatWrapping
      return t;
    }
    W.texture = texture;
    W.canvas = canvas;
    const lambert = (o = {}) => new Lambert({ vertexColors: true, ...o });
    W.lambert = lambert;

    /** The snow: fine grain and the groomer's corduroy running down the hill. Repeats every 6 m. */
    function snowTexture(old = false) {
      const cv = canvas(512, 512), c = cv.getContext('2d');
      c.fillStyle = '#f4f7fb';
      c.fillRect(0, 0, 512, 512);
      let s = 7;
      const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      if (old) {
        // 1952: trodden and shovelled by hand (12.1, item 5): patches, boot and shovel marks, side-slipped smears, grain
        for (let i = 0; i < 160; i++) {
          const x = r() * 512, y = r() * 512, rad = 12 + r() * 40;
          const g = c.createRadialGradient(x, y, 0, x, y, rad);
          const dark = r() < 0.55;
          g.addColorStop(0, dark ? `rgba(120,130,150,${0.06 + 0.08 * r()})` : `rgba(255,255,255,${0.3 + 0.3 * r()})`);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = g;
          c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
        for (let i = 0; i < 260; i++) {
          // boot prints and shovel cuts: short dark dashes with a bright edge
          const x = r() * 512, y = r() * 512, a = r() * Math.PI, l = 4 + r() * 12;
          c.save();
          c.translate(x, y);
          c.rotate(a);
          c.fillStyle = `rgba(95,105,125,${0.12 + 0.14 * r()})`;
          c.fillRect(-l / 2, -1.5, l, 3);
          c.fillStyle = `rgba(255,255,255,${0.4 + 0.3 * r()})`;
          c.fillRect(-l / 2, 1.5, l, 1.5);
          c.restore();
        }
        for (let i = 0; i < 70; i++) {
          // side-slipped smears down the hill
          c.fillStyle = `rgba(105,118,140,${0.05 + 0.06 * r()})`;
          c.fillRect(r() * 512, r() * 512, 6 + 20 * r(), 40 + 90 * r());
        }
        for (let i = 0; i < 12000; i++) {
          const v = r();
          c.fillStyle = v < 0.5 ? `rgba(100,115,145,${0.1 + 0.16 * r()})` : `rgba(255,255,255,${0.25 + 0.45 * r()})`;
          c.fillRect(r() * 512, r() * 512, 1 + (r() < 0.3), 1 + (r() < 0.3));
        }
        return texture(cv, true);
      }
      // corduroy: ridges 2.5 cm apart from the groomer's comb, in bands where the machine went
      for (let x = 0; x < 512; x += 3) {
        const a = 0.06 + 0.04 * Math.sin(x * 0.07) + 0.03 * r();
        c.fillStyle = `rgba(90,110,140,${a})`;
        c.fillRect(x, 0, 1, 512);
      }
      for (let i = 0; i < 9000; i++) {
        const v = r();
        c.fillStyle = v < 0.5 ? `rgba(110,130,165,${0.1 + 0.14 * r()})` : `rgba(255,255,255,${0.25 + 0.4 * r()})`;
        c.fillRect(r() * 512, r() * 512, 1 + (r() < 0.2), 1 + (r() < 0.2));
      }
      // a little ice shine here and there
      for (let i = 0; i < 40; i++) {
        c.fillStyle = `rgba(255,255,255,${0.2 + 0.2 * r()})`;
        c.fillRect(r() * 512, r() * 512, 3 + 6 * r(), 20 + 40 * r());
      }
      return texture(cv, true);
    }

    /** The safety net: red mesh with holes. */
    function netTexture() {
      const cv = canvas(128, 128), c = cv.getContext('2d');
      c.clearRect(0, 0, 128, 128);
      c.strokeStyle = 'rgba(214,40,32,0.95)';
      c.lineWidth = 3;
      for (let i = -128; i < 256; i += 16) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + 128, 128);
        c.moveTo(i + 128, 0);
        c.lineTo(i, 128);
        c.stroke();
      }
      c.fillStyle = 'rgba(214,40,32,1)';
      c.fillRect(0, 0, 128, 6);
      const t = texture(cv, true);
      return t;
    }

    /** Olympic rings on a canvas, centred at (x, y), each ring r across. */
    function rings(c, x, y, r) {
      const cols = ['#0081c8', '#000000', '#ee334e', '#fcb131', '#00a651'];
      const dx = r * 2.2;
      c.lineWidth = r * 0.28;
      cols.forEach((col, i) => {
        const cx = x + (i % 3) * dx - dx + (i > 2 ? dx / 2 : 0) + (i > 2 ? 0 : 0);
        const cy = y + (i > 2 ? r : 0);
        c.strokeStyle = col;
        c.beginPath();
        c.arc(i > 2 ? x - dx / 2 + (i - 3) * dx : cx, cy, r, 0, Math.PI * 2);
        c.stroke();
      });
    }
    W.rings = rings;


    // ---------- snow in the air, and tracks in the snow ----------
    const SPRAY_V = `attribute float size; attribute float alpha; uniform float scale; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z);
      gl_Position = projectionMatrix * mv; vA = alpha; }`;
    const SPRAY_F = `varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float d = dot(c, c); if (d > 0.25) discard;
      gl_FragColor = vec4(0.96, 0.975, 1.0, vA * (1.0 - d * 3.2)); }`;
    /** Spray from the edges: a pool of soft dots that fly, fall and fade. */
    function makeSpray(group, owned, big = false) {
      if (!T.Points || !T.Shader) return { emit() {}, update() {} };
      const N = big ? 2200 : 900;
      const pos = new Float32Array(N * 3), alpha = new Float32Array(N), size = new Float32Array(N);
      const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N), grow = new Float32Array(N);
      const g = new Geometry();
      g.setAttribute('position', new Attribute(pos, 3));
      g.setAttribute('alpha', new Attribute(alpha, 1));
      g.setAttribute('size', new Attribute(size, 1));
      const m = new T.Shader({ uniforms: { scale: { value: 500 } }, vertexShader: SPRAY_V, fragmentShader: SPRAY_F, transparent: true, depthWrite: false });
      const pts = new T.Points(g, m);
      pts.frustumCulled = false;
      pts.renderOrder = 5;
      group.add(pts);
      owned.push(g, m);
      let next = 0, live = 0;
      return {
        /** n dots at (x, y, z), thrown with (vx, vy, vz) and a scatter `spread`, each `sz` metres across */
        emit(n, x, y, z, vx, vy, vz, spread = 1, sz = 0.12, lifeS = 0.7, gravity = 6, growth = 0.8) {
          for (let k = 0; k < n; k++) {
            const i = next;
            next = (next + 1) % N;
            pos[i * 3] = x + (Math.random() - 0.5) * 0.3;
            pos[i * 3 + 1] = y + Math.random() * 0.1;
            pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.3;
            vel[i * 3] = vx + (Math.random() - 0.5) * spread * 2;
            vel[i * 3 + 1] = vy + Math.random() * spread;
            vel[i * 3 + 2] = vz + (Math.random() - 0.5) * spread * 2;
            max[i] = life[i] = lifeS * (0.6 + Math.random() * 0.8);
            size[i] = sz * (0.6 + Math.random() * 0.9);
            grav[i] = gravity;
            grow[i] = growth;
          }
          live = N;
        },
        update(dt) {
          const cam = vgp.game.camera, r = vgp.game.renderer;
          m.uniforms.scale.value = (r.domElement.height || 600) / (2 * Math.tan((cam.fov * Math.PI) / 360));
          if (!live) return;
          let any = 0;
          for (let i = 0; i < N; i++) {
            if (life[i] <= 0) {
              alpha[i] = 0;
              continue;
            }
            any++;
            life[i] -= dt;
            const drag = Math.max(0, 1 - 2.2 * dt);
            vel[i * 3] *= drag;
            vel[i * 3 + 2] *= drag;
            vel[i * 3 + 1] = vel[i * 3 + 1] * drag - grav[i] * dt;
            pos[i * 3] += vel[i * 3] * dt;
            pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
            pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
            size[i] *= 1 + grow[i] * dt;
            alpha[i] = Math.max(0, life[i] / max[i]) * 0.85;
          }
          if (!any) live = 0;
          g.attributes.position.needsUpdate = g.attributes.alpha.needsUpdate = g.attributes.size.needsUpdate = true;
        },
      };
    }

    /** Two tracks behind the skis: thin lines when carving, a wide smear when skidding. */
    function makeTracks(group, owned, heightAt, map, bend) {
      const N = 1400; // quads per ski
      const make = () => {
        const pos = new Float32Array(N * 4 * 3), col = new Float32Array(N * 4 * 3), nrm = new Float32Array(N * 4 * 3), uv = new Float32Array(N * 4 * 2);
        const idx = new Uint32Array(N * 6);
        for (let i = 0; i < N; i++) {
          const v = i * 4;
          idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i * 6); // wound to face up, or the two-sided material lights it from below
          for (let k = 0; k < 4; k++) nrm[(v + k) * 3 + 1] = 1;
        }
        const g = new Geometry();
        g.setAttribute('position', new Attribute(pos, 3));
        g.setAttribute('color', new Attribute(col, 3));
        g.setAttribute('normal', new Attribute(nrm, 3));
        g.setAttribute('uv', new Attribute(uv, 2));
        g.setIndex(new Attribute(idx, 1));
        g.setDrawRange(0, 0);
        // with the snow's own picture (1952), so a smear reads as disturbed snow, not as a strip laid on it
        const m = new Mesh(g, lambert({ polygonOffset: true, polygonOffsetFactor: -3, side: 2, ...(map ? { map } : {}) }));
        m.frustumCulled = false;
        m.receiveShadow = true;
        group.add(m);
        owned.push(g, m.material);
        return { g, pos, col, nrm, uv, n: 0, last: null };
      };
      const skis = [make(), make()];
      return {
        /** the ski `i` is at (x, y, z) heading (fx, fz); width w (m), shade 0..1 (0 the snow, 1 a deep rut) */
        mark(i, x, y, z, fx, fz, w, shade) {
          const t = skis[i];
          const L = t.last;
          let rx = -fz * w * 0.5, rz = fx * w * 0.5;
          let n = [0, 1, 0];
          // the slope's own normal, so the track takes the same light as the snow round it
          if (heightAt) {
            const e = 0.5, nx = heightAt(x - e, z) - heightAt(x + e, z), nz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(nx, 2 * e, nz);
            n = [nx / l, (2 * e) / l, nz / l];
          }
          // a bending course: from its own frame into the world
          if (bend) {
            const t = bend.theta(x), c = Math.cos(t), sn = Math.sin(t);
            n = [n[0] * c - n[2] * sn, n[1], n[0] * sn + n[2] * c];
            [rx, rz] = [rx * c - rz * sn, rx * sn + rz * c];
            bend.warp(x, z, wv);
            x = wv[0];
            z = wv[1];
          }
          if (L && Math.hypot(x - L.x, z - L.z) < 0.35) return;
          const cur = { x, y: y + 0.015, z, rx, rz, c: 1 - 0.13 * shade, b: 1 - 0.06 * shade, n };
          if (L && Math.hypot(x - L.x, z - L.z) < 3) {
            const q = t.n % N, v = q * 4;
            const set = (k, P, sgn) => {
              t.pos[(v + k) * 3] = P.x + sgn * P.rx;
              t.pos[(v + k) * 3 + 1] = P.y;
              t.pos[(v + k) * 3 + 2] = P.z + sgn * P.rz;
              t.col[(v + k) * 3] = P.c;
              t.col[(v + k) * 3 + 1] = (P.c + P.b) / 2;
              t.col[(v + k) * 3 + 2] = P.b;
              t.nrm.set(P.n, (v + k) * 3);
              t.uv[(v + k) * 2] = (P.z + sgn * P.rz) / 6;
              t.uv[(v + k) * 2 + 1] = (P.x + sgn * P.rx) / 6;
            };
            set(0, L, -1);
            set(1, L, 1);
            set(2, cur, -1);
            set(3, cur, 1);
            t.n++;
            t.g.setDrawRange(0, Math.min(t.n, N) * 6);
            t.g.attributes.position.needsUpdate = t.g.attributes.color.needsUpdate = t.g.attributes.normal.needsUpdate = t.g.attributes.uv.needsUpdate = true;
          }
          t.last = cur;
        },
        clear() {
          for (const t of skis) {
            t.n = 0;
            t.last = null;
            t.g.setDrawRange(0, 0);
          }
        },
      };
    }

    // ---------- the bends (13.2) ----------
    // Everything is built in the course's own frame (x along the centre line, z across it), as the physics and the
    // setter see it. A course that bends is then laid along its centre line by hill.warp: a mesh built in that frame
    // has its points moved one by one; an object placed by position is moved and turned as a whole.
    const wv = [0, 0];
    const bentHill = (hill) => !!(hill && hill.bends && hill.bends.length);
    function warpGeometry(g, hill) {
      if (!bentHill(hill)) return;
      const pos = g.attributes.position, nrm = g.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        hill.warp(x, z, wv);
        pos.setX(i, wv[0]);
        pos.setZ(i, wv[1]);
        if (nrm) {
          const t = hill.theta(x), c = Math.cos(t), sn = Math.sin(t);
          const nx = nrm.getX(i), nz = nrm.getZ(i);
          nrm.setX(i, nx * c - nz * sn);
          nrm.setZ(i, nx * sn + nz * c);
        }
      }
      pos.needsUpdate = true;
      if (nrm) nrm.needsUpdate = true;
      g.computeBoundingSphere();
    }
    let qBend = null;
    function warpRigid(o, hill) {
      if (!bentHill(hill)) return;
      const x = o.position.x, t = hill.theta(x);
      hill.warp(x, o.position.z, wv);
      o.position.x = wv[0];
      o.position.z = wv[1];
      if (!qBend) qBend = o.quaternion.clone();
      qBend.setFromAxisAngle(new Vector3(0, 1, 0), -t);
      o.quaternion.premultiply(qBend);
    }
    W.warpGeometry = warpGeometry;
    W.warpRigid = warpRigid;
    /** A point of the course's frame in the world: [x, z]. */
    W.bend = (hill, x, z, out = [0, 0]) => (bentHill(hill) ? hill.warp(x, z, out) : ((out[0] = x), (out[1] = z), out));

    // ---------- the slope ----------
    /**
     * Build everything for a course. opts: { disc, era (1994 | 1952), title (text on the start board) }.
     */
    function build(course, opts = {}) {
      if (course.disc === 'dh') return buildDH(course, opts);
      const disc = course.disc;
      const era = opts.era || course.year || 1994;
      const old = era < 1960;
      const corridor = old && disc === 'sl'; // Rødkleiva: the feel pass of section 12
      const crowdBlocks = []; // { x, down, up }: a stretch of the crowd, arms down or up
      const keepers = []; // { x, z, head, yaw, look }
      const hill = course.hill;
      const Wd = course.width;
      const fx = course.finishX;
      const group = new Group();
      group.name = 'alpineWorld';
      const owned = []; // geometries, materials and textures to dispose of
      const add = (geometry, material, { shadow = false, cast = false, order, warp = false } = {}) => {
        if (warp) warpGeometry(geometry, hill);
        const m = new Mesh(geometry, material);
        if (warp) m.userData.bent = true;
        m.receiveShadow = shadow;
        m.castShadow = cast;
        if (order != null) m.renderOrder = order;
        owned.push(geometry, material);
        if (material.map) owned.push(material.map);
        group.add(m);
        return m;
      };

      // the ground off the piste rises into the trees; the piste itself is the course's own height. Gentler since
      // the courses bend (13.2): the valley side is now seen ahead of the skier, not only at the edges of the view
      const edge = Wd / 2;
      const groundY = (x, z) => {
        const d = Math.abs(z) - edge - 1.5;
        let y = hill.h(x, clampZ(z));
        if (d > 0) y += 0.2 * d + 0.0025 * d * d - (Math.abs(z) - Math.abs(clampZ(z))) * slopeSide(x) * Math.sign(z);
        return y;
      };
      const clampZ = (z) => Math.max(-edge - 1.5, Math.min(edge + 1.5, z));
      const slopeSide = (x) => {
        const o = [0, 0];
        hill.slope(x, edge, o);
        return o[1];
      };
      // the side slope continues beyond the piste (its z-derivative is −tan of the side angle)
      let snowMap = null;
      const heightAt = (x, z) => {
        const zc = clampZ(z);
        const d = Math.abs(z) - edge - 1.5;
        let y = hill.h(x, zc);
        if (d > 0) {
          const o = [0, 0];
          hill.slope(x, zc, o);
          y += o[1] * (z - zc) + 0.2 * d + 0.0025 * d * d;
        }
        return y;
      };
      W.heightAt = heightAt;

      // --- terrain ---
      {
        const x0 = -60, x1 = fx + 125;
        const dx = disc === 'gs' ? 2.5 : 2;
        const rows = Math.ceil((x1 - x0) / dx) + 1;
        const zs = [];
        const inner = Math.ceil((edge + 1.5) / 2.5);
        const outs = [4, 8, 13, 20, 30, 44, 62, 85, 115];
        for (let i = outs.length - 1; i >= 0; i--) zs.push(-(edge + 1.5 + outs[i]));
        for (let i = -inner; i <= inner; i++) zs.push((i / inner) * (edge + 1.5));
        for (const o of outs) zs.push(edge + 1.5 + o);
        const cols = zs.length;
        const pos = new Float32Array(rows * cols * 3), nrm = new Float32Array(rows * cols * 3), col = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2);
        const piste = lin('#f3f6fa'), off = lin('#e3e9f1'), wood = lin('#c9d1db');
        for (let r = 0; r < rows; r++) {
          const x = x0 + r * dx;
          for (let c = 0; c < cols; c++) {
            const z = zs[c];
            const i = r * cols + c;
            let y = heightAt(x, z);
            // the start house stands on a levelled floor: the shelf behind it would rise through its floor
            if (x >= -4 && x <= 0 && Math.abs(z) <= 2.6) y = Math.min(y, hill.h(0, 0) - 0.03);
            pos[i * 3] = x;
            pos[i * 3 + 1] = y;
            pos[i * 3 + 2] = z;
            const e = 0.25;
            const hx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), hz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
            const l = Math.hypot(hx, 1, hz);
            nrm[i * 3] = -hx / l;
            nrm[i * 3 + 1] = 1 / l;
            nrm[i * 3 + 2] = -hz / l;
            const d = Math.abs(z) - edge;
            const k = Math.max(0, Math.min(1, (d - 1) / 6)), k2 = Math.max(0, Math.min(1, (d - 20) / 40));
            for (let a = 0; a < 3; a++) col[i * 3 + a] = piste[a] + (off[a] - piste[a]) * k + (wood[a] - off[a]) * k2;
            uv[i * 2] = z / 6;
            uv[i * 2 + 1] = x / 6;
          }
        }
        const idx = new Uint32Array((rows - 1) * (cols - 1) * 6);
        let k = 0;
        for (let r = 0; r < rows - 1; r++)
          for (let c = 0; c < cols - 1; c++) {
            const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
            idx[k++] = a;
            idx[k++] = b;
            idx[k++] = e;
            idx[k++] = a;
            idx[k++] = e;
            idx[k++] = d;
          }
        const g = new Geometry();
        g.setAttribute('position', new Attribute(pos, 3));
        g.setAttribute('normal', new Attribute(nrm, 3));
        g.setAttribute('color', new Attribute(col, 3));
        g.setAttribute('uv', new Attribute(uv, 2));
        g.setIndex(new Attribute(idx, 1));
        g.computeBoundingSphere();
        const t = snowTexture(old);
        snowMap = t;
        add(g, lambert({ map: t }), { shadow: true });
      }

      // --- the blue dye lines: along both edges of the course, and across it every 25 m ---
      {
        const strips = shapes();
        const blue = lin(old ? '#7d6a52' : '#2850c8');
        const lift = 0.03;
        const lineAlong = (z) => {
          for (let x = 4; x < fx - 2; x += 3) {
            if (Math.floor(x / 3) % 3 === 2) continue; // dashed
            const a = [x, heightAt(x, z - 0.12) + lift, z - 0.12], b = [x + 2, heightAt(x + 2, z - 0.12) + lift, z - 0.12];
            const c = [x + 2, heightAt(x + 2, z + 0.12) + lift, z + 0.12], d = [x, heightAt(x, z + 0.12) + lift, z + 0.12];
            strips.sheet(d, c, b, a, blue, 1);
          }
        };
        if (!old) {
          lineAlong(-edge + 2.5);
          lineAlong(edge - 2.5);
          for (let x = 25; x < fx - 10; x += 25) {
            for (let z = -edge + 3; z < edge - 3; z += 2) {
              const w = 0.1;
              const a = [x - w, heightAt(x - w, z) + lift, z], b = [x + w, heightAt(x + w, z) + lift, z];
              const c = [x + w, heightAt(x + w, z + 2) + lift, z + 2], d = [x - w, heightAt(x - w, z + 2) + lift, z + 2];
              strips.sheet(a, d, c, b, blue, 1);
            }
          }
          // the finish line itself
          for (let z = -edge; z < edge; z += 2) {
            const w = 0.15;
            strips.sheet([fx - w, heightAt(fx - w, z) + lift, z], [fx - w, heightAt(fx - w, z + 2) + lift, z + 2], [fx + w, heightAt(fx + w, z + 2) + lift, z + 2], [fx + w, heightAt(fx + w, z) + lift, z], lin('#c81e1e'), 1);
          }
        }

        // the shiny ruts of earlier racers round each gate, along the line most of them took
        if (Course?.makeLine) {
          const D = Course.DRIVE[disc];
          const line = Course.makeLine(course, D.clear + (old ? 0.3 : 0), D.lead);
          const o = [0, 0, 0];
          const rut = old ? lin('#dde2ea') : lin('#a9b6cc'); // 1952: soft grooves in loose snow, a cool shade barely darker than it
          for (const g of course.gates) {
            for (const off of [-0.13, 0.13]) {
              for (let x = g.x - (disc === 'sl' ? 7 : 14); x < g.x + 3; x += 0.6) {
                line.at(x, o);
                const za = o[0] + off;
                line.at(x + 0.6, o);
                const zb = o[0] + off;
                const w = old ? 0.11 : 0.07;
                strips.sheet([x, heightAt(x, za - w) + lift * 1.5, za - w], [x, heightAt(x, za + w) + lift * 1.5, za + w], [x + 0.6, heightAt(x + 0.6, zb + w) + lift * 1.5, zb + w], [x + 0.6, heightAt(x + 0.6, zb - w) + lift * 1.5, zb - w], rut, 1);
              }
            }
          }
        }
        // on easy: the driver's line, a dashed orange guide from the start to the finish (vikersund-gp/SLALOM.md, 5.2)
        if (opts.line && Course?.makeLine) {
          const D = Course.DRIVE[disc];
          const line = Course.makeLine(course, D.clear + (old ? 0.3 : 0), D.lead);
          const o = [0, 0, 0];
          const guide = lin('#ff8a1e');
          const w = 0.09, step = 0.8;
          for (let x = course.start.x + 2; x < fx; x += step) {
            if (Math.floor(x / step) % 4 === 3) continue; // dashed
            line.at(x, o);
            const za = o[0];
            line.at(x + step, o);
            const zb = o[0];
            strips.sheet([x, heightAt(x, za - w) + lift * 2, za - w], [x, heightAt(x, za + w) + lift * 2, za + w], [x + step, heightAt(x + step, zb + w) + lift * 2, zb + w], [x + step, heightAt(x + step, zb - w) + lift * 2, zb - w], guide, 1);
          }
        }
        const p = strips.part('dye');
        if (p.index.length) add(partGeometry(p), lambert({ polygonOffset: true, polygonOffsetFactor: -2 }), { shadow: true });
      }

      // --- gates ---
      const gates = buildGates(course, era, add);

      // --- 1952: loose lumps of snow round the gates and beside the track, thrown up by shovels and skis ---
      if (old) {
        // its foot well under the snow, so no underside shows on a slope
        const lump = shapes().tube(-0.4, 0.05, 0.2, 0.15, lin('#f4f6fa'), 1, 0, 0, 7).tube(0.05, 0.1, 0.15, 0.0, lin('#f4f6fa'), 1, 0, 0, 7).part('lump');
        const items = [];
        let ls = (course.seed || 1) * 131 + 7;
        const lr = () => ((ls = (Math.imul(ls, 1664525) + 1013904223) >>> 0) / 4294967296);
        for (const g of course.gates) {
          for (let k = 0; k < 9; k++) {
            const x = g.x - 6 + lr() * 9, z = g.z + (lr() - 0.5) * 7;
            if (Math.abs(z - g.z) < 0.5 && Math.abs(x - g.x) < 0.5) continue;
            const sc = 0.35 + lr() * 0.8;
            items.push({ part: lump, m: place(x, heightAt(x, z), z, lr() * 6.28, sc, sc * (0.5 + lr() * 0.6), sc * (0.7 + lr() * 0.6)) });
          }
        }
        for (let x = 6; x < fx; x += 1.3) {
          // beside the track, along both ropes, where the snow was thrown
          const side = lr() < 0.5 ? -1 : 1;
          const z = side * (edge - 0.5 - lr() * 3);
          const sc = 0.45 + lr() * 0.9;
          items.push({ part: lump, m: place(x, heightAt(x, z), z, lr() * 6.28, sc, sc * (0.5 + lr() * 0.7), sc) });
        }
        add(merged(items).geometry, lambert(), { cast: true, shadow: true });
      }
      const spray = makeSpray(group, owned, old);
      const tracks = makeTracks(group, owned, heightAt, old ? snowMap : null, bentHill(hill) ? hill : null);
      // the spray is thrown in the course's frame and flies in the world's
      if (bentHill(hill)) {
        const emit0 = spray.emit;
        spray.emit = (n, x, y, z, vx, vy, vz, ...rest) => {
          const t = hill.theta(x), c = Math.cos(t), sn = Math.sin(t);
          hill.warp(x, z, wv);
          emit0(n, wv[0], y, wv[1], vx * c - vz * sn, vy, vx * sn + vz * c, ...rest);
        };
      }

      // --- nets (posts every 4 m), then pads into the finish ---
      {
        const items = [], panels = [];
        const post = W.part(old ? 'rope52' : 'netPost');
        const net = W.part('netPanel');
        const fenceStart = fx - 45;
        for (const side of [-1, 1]) {
          for (let x = 6; x < fenceStart; x += 4) {
            const z = side * (edge + 0.3);
            const y = heightAt(x, z);
            if (old) {
              // a rope on short posts: the part runs 2 m along +x
              const y2 = heightAt(x + 4, z);
              items.push({ part: post, m: sheared(x, y, z, x + 4, y2, z, 2) });
              continue;
            }
            items.push({ part: post, m: place(x, y, z) });
            const y2 = heightAt(x + 4, z);
            panels.push({ part: net, m: tilted(x, y + 0.05, z, x + 4, y2 + 0.05, z, 2) });
          }
        }
        // pads from the nets into the finish gate
        const pad = W.part('padFence');
        for (const side of [-1, 1]) {
          for (let i = 0; i < 24; i++) {
            const t0 = i / 24, t1 = (i + 1) / 24;
            const xa = fenceStart + 45 * t0, xb = fenceStart + 45 * t1;
            const za = side * (edge + 0.3 - (edge - 6.5) * t0 * t0), zb = side * (edge + 0.3 - (edge - 6.5) * t1 * t1);
            const xm = (xa + xb) / 2, zm = (za + zb) / 2;
            const len = Math.hypot(xb - xa, zb - za);
            const yaw = -Math.atan2(zb - za, xb - xa);
            if (old) {
              // 1952: ropes on stakes into the finish, as along the course
              items.push({ part: post, m: sheared(xa, heightAt(xa, za), za, xb, heightAt(xb, zb), zb, 2) });
              continue;
            }
            items.push({ part: pad, m: place(xm, heightAt(xm, zm), zm, yaw, len / 2, 1, 1), paint: i % 2 ? lin('#1d3f8f') : lin('#e2e6ea') });
          }
          // and along the finish area
          for (let x = fx + 1; x < fx + 40; x += old ? 4 : 2) {
            if (old) items.push({ part: post, m: sheared(x, heightAt(x, side * 7), side * 7, x + 4, heightAt(x + 4, side * 7), side * 7, 2) });
            else items.push({ part: pad, m: place(x + 1, heightAt(x + 1, side * 7), side * 7), paint: lin('#1d3f8f') });
          }
        }
        if (items.length) add(merged(items).geometry, lambert(), { shadow: true, cast: true });
        if (panels.length) {
          const g = merged(panels, true).geometry;
          add(g, lambert({ map: netTexture(), transparent: true, alphaTest: 0.35, side: 2, depthWrite: true }), {});
        }
      }

      // --- start house, wand and clock ---
      const start = {};
      {
        const y0 = hill.h(0, 0);
        const houseName = old ? 'startHut52' : 'startHouse';
        add(partGeometry(W.part(houseName)), lambert(), { shadow: true, cast: true }).position.set(0, y0, 0);
        if (!old) {
          const board = boardTexture(opts.title || '');
          const bm = add(partGeometry(W.part('startBoard')), lambert({ map: board.texture }));
          bm.position.set(0, y0, 0);
          start.board = board;
          const clock = add(partGeometry(W.part('startClock')), lambert(), { cast: true });
          clock.position.set(-0.4, y0, 1.05);
        }
        const wand = add(partGeometry(W.part('startWand')), lambert(), { cast: true });
        wand.position.set(0.05, y0 + 0.42, -0.375);
        start.wand = wand;
        start.y = y0;
      }

      // --- the finish: two posts, a banner, a scoreboard ---
      const finish = {};
      {
        const yl = heightAt(fx, -6), yr = heightAt(fx, 6);
        add(partGeometry(W.part('finishPost')), lambert(), { cast: true, shadow: true }).position.set(fx, yl, -6.2);
        add(partGeometry(W.part('finishPost')), lambert(), { cast: true, shadow: true }).position.set(fx, yr, 6.2);
        const banner = bannerTexture(old);
        const b = add(partGeometry(W.part('finishBanner')), lambert({ map: banner, side: 2 }), { cast: true });
        b.position.set(fx, (yl + yr) / 2 + 1.36, 0);
        const sx = fx + 32, sz = 13;
        const sy = heightAt(sx, sz);
        finish.board = [sx, sy + 3.5, sz];
        if (!old) {
          // 1952 was timed by hand: no scoreboard
          add(partGeometry(W.part('scoreboard')), lambert(), { cast: true, shadow: true }).position.set(sx, sy, sz);
          const score = scoreTexture();
          const face = add(partGeometry(W.part('scoreFace')), new Basic({ map: score.texture, vertexColors: true, toneMapped: false }));
          face.position.set(sx, sy, sz);
          finish.score = score;
        }
      }

      // --- trees, crowd, officials, TV towers ---
      {
        let s = (course.seed || 1) * 977 + 13;
        const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
        const trees = [];
        const big = W.part('spruce'), small = W.part('spruceSmall');
        // Rødkleiva: the dark spruces of the film when the models have them (7.6), the cheap one for the rows behind
        const dark = corridor && W.has('spruce52'), darkWall = dark && W.has('spruce52Wall') ? W.part('spruce52Wall') : null;
        const dark52 = dark ? W.part('spruce52') : null;
        // Rødkleiva 1952 is a cut through the forest (12.1): a dense, dark wall from behind the crowd back
        const count = corridor ? 1700 : disc === 'gs' ? 820 : 640;
        for (let i = 0; i < count; i++) {
          const side = r() < 0.5 ? -1 : 1;
          // at Rødkleiva most of them in a close belt behind the crowd, a thinner forest further back
          const d = corridor ? (i % 3 ? 6.5 + r() * 18 : 24 + r() * 55) : 7 + Math.pow(r(), 1.6) * 95;
          const x = -50 + r() * (fx + 160);
          if (x > fx - 10 && x < fx + 60 && d < 40) continue; // the finish area is open
          if (x < 8 && d < 12) continue;
          const z = side * (edge + d);
          const sc = corridor ? 1.05 + r() * 0.7 : 0.75 + r() * 0.55;
          if (dark) {
            // 11.6 m as built; the near belt full trees, those behind the cheap wall tree
            const k = 0.75 + (sc - 1.05) * 0.7;
            trees.push({ part: d > 16 && darkWall ? darkWall : dark52, m: place(x, heightAt(x, z) - 0.1, z, r() * 6.28, k, k * (0.9 + r() * 0.25), k) });
            continue;
          }
          trees.push({ part: r() < 0.35 ? small : big, m: place(x, heightAt(x, z) - 0.2, z, r() * 6.28, sc, sc * (0.9 + r() * 0.25), sc) });
        }
        // in blocks of 40 m down the hill, so those behind the camera are not drawn
        const treeBlocks = new Map();
        for (const it of trees) {
          const k = Math.floor(it.m.elements[12] / 40);
          if (!treeBlocks.has(k)) treeBlocks.set(k, []);
          treeBlocks.get(k).push(it);
        }
        // at Rødkleiva the near belt casts the long shadows across the track; those further back need not
        for (const list of treeBlocks.values()) {
          const near = corridor ? list.filter((it) => Math.abs(it.m.elements[14]) < edge + 16) : [];
          const far = corridor ? list.filter((it) => Math.abs(it.m.elements[14]) >= edge + 16) : list;
          if (near.length) add(merged(near).geometry, lambert(), { cast: true, shadow: false });
          if (far.length) add(merged(far).geometry, lambert(), { cast: false, shadow: false });
        }

        const people = [];
        const sp = W.part(old ? 'spectator52' : 'spectator'), cheer = W.part(old ? 'spectator52' : 'spectatorCheer');
        const jackets = ['#c8102e', '#1d4fa0', '#f2c014', '#2c8a3e', '#e8e8e8', '#1b1b1b', '#e2601c', '#6a2c91', '#0d8fb0'].map(lin);
        const trousers = ['#1b1b1b', '#2a3550', '#3b3b3b', '#5a4632', '#1d2a44'].map(lin);
        const person = (x, z, face) => {
          // not between the scoreboard's legs, nor among the flag poles
          if (!old && x > fx + 28.5 && x < fx + 35.5 && Math.abs(z - 13) < 2.8) return;
          if (!old && x > fx + 16.5 && x < fx + 34.5 && Math.abs(z + 14) < 1.4) return;
          const y = heightAt(x, z);
          people.push({ part: r() < 0.45 ? cheer : sp, m: place(x, y, z, face + (r() - 0.5) * 0.6), paint: jackets[(r() * jackets.length) | 0], second: trousers[(r() * trousers.length) | 0] });
        };
        // the finish area: behind the pads on both sides, and a bank at the end
        for (let i = 0; i < 190; i++) {
          const side = r() < 0.5 ? -1 : 1;
          const x = fx - 30 + r() * 62;
          const z = side * (x < fx ? edge - (edge - 7) * Math.min(1, ((x - (fx - 45)) / 45) ** 2) + 1.6 + r() * 6 : 8.6 + r() * 8);
          person(x, z, side < 0 ? -Math.PI / 2 : Math.PI / 2);
        }
        // little groups along the course, behind the nets (not at Rødkleiva: there the crowd lines the whole course)
        for (let gx = 40; !corridor && gx < fx - 60; gx += disc === 'gs' ? 70 : 55) {
          const side = r() < 0.5 ? -1 : 1;
          for (let i = 0; i < 14; i++) person(gx + r() * 14, side * (edge + 1.6 + r() * 3.5), side < 0 ? -Math.PI / 2 : Math.PI / 2);
        }
        if (people.length) add(merged(people).geometry, lambert(), { cast: false, shadow: false });

        // Rødkleiva: the crowd up to eight deep along both ropes the whole way, thinning up the bank, in blocks of 24 m so a
        // block can lift its arms as the skier passes (12.3, item 1)
        if (corridor) {
          // the boy (crowd52d) only when the models have him; one in eight
          const kinds = ['crowd52a', 'crowd52b', 'crowd52c'].concat(W.has('crowd52d') ? ['crowd52d'] : []);
          const down = kinds.map((k) => W.part(k)), up = kinds.map((k) => W.part(`${k}Up`));
          const pick = () => (kinds.length > 3 && r() < 0.125 ? 3 : (r() * 3) | 0);
          const coats = ['#2b2a2e', '#3a3328', '#24303f', '#3d2b26', '#4a4a48', '#2f3a2c', '#1d1d22', '#c9c2b2', '#8a1f1f', '#5b4a3a'].map(lin);
          // the second zone: hats, caps and scarves in the models (7.6), mostly dark, a red or a white among them
          const legs = ['#1c1c20', '#2b2620', '#3a3a3e', '#202836', '#1c1c20', '#2b2620', '#a3241f', '#c23a2a', '#e6e1d6', '#2a4a7a'].map(lin);
          // eight rows, thick at the rope and thinning back (the film's crowd stands five to ten deep, G1)
          const ROW = [1, 0.95, 0.9, 0.8, 0.7, 0.55, 0.45, 0.35];
          const BLOCK = 24;
          for (const side of [-1, 1]) {
            for (let bx = 8; bx < fx - 4; bx += BLOCK) {
              const a = [], b = [];
              for (let j = 0; j < ROW.length; j++) {
                for (let x = bx + r() * 0.5; x < Math.min(bx + BLOCK, fx - 4); x += 0.65 + r() * 0.25) {
                  if (r() > ROW[j]) continue;
                  const z = side * (edge + 1.0 + j * 0.6 + r() * 0.25);
                  const k = pick();
                  const sc = 0.92 + r() * 0.16;
                  const m = place(x, heightAt(x, z) - 0.02, z, (side < 0 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 0.7, sc);
                  const paint = coats[(r() * coats.length) | 0], second = legs[(r() * legs.length) | 0];
                  a.push({ part: down[k], m, paint, second });
                  b.push({ part: up[k], m, paint, second });
                }
              }
              if (!a.length) continue;
              const meshDown = add(merged(a).geometry, lambert(), { cast: true, shadow: false });
              const meshUp = add(merged(b).geometry, lambert(), { cast: true, shadow: false });
              meshUp.visible = false;
              // far away: the front row and every other one behind it is enough
              const meshFar = add(merged(a.filter((it, i) => i % 3 === 0)).geometry, lambert(), { cast: false, shadow: false });
              meshFar.visible = false;
              crowdBlocks.push({ x: bx + BLOCK / 2, down: meshDown, up: meshUp, far: meshFar, side, state: 'down' });
            }
          }
          // gate keepers on the course, one for every three gates, 3 to 5 m off the line beyond the outside pole
          const bodies = [];
          const head = W.part('keeperHead52');
          const neck = W.meta.keeper52?.neck || [0, 1.5, 0];
          course.gates.forEach((g, i) => {
            if (i % 3 !== 1) return;
            let z = g.z + g.side * (g.width + 2.5 + r() * 2);
            if (Math.abs(z) > edge - 1.2) z = g.z - g.side * (3 + r() * 1.5);
            z = Math.max(-edge + 1.2, Math.min(edge - 1.2, z));
            const x = g.x + (r() - 0.5) * 3;
            const y = heightAt(x, z);
            const yaw = Math.atan2(-(0 - z), -4); // facing up the hill, a little towards the middle
            const paint = coats[(r() * 7) | 0], second = legs[(r() * 4) | 0];
            bodies.push({ part: W.part(r() < 0.5 ? 'keeper52' : 'keeper52Pole'), m: place(x, y, z, yaw), paint, second });
            const hm = add(partGeometry(head), lambert(), { cast: true });
            hm.position.set(x + neck[0], y + neck[1], z + neck[2]);
            hm.rotation.y = yaw;
            keepers.push({ x, z, head: hm, yaw, look: yaw, th: bentHill(hill) ? hill.theta(x) : 0 });
          });
          if (bodies.length) add(merged(bodies).geometry, lambert(), { cast: true, shadow: true });
        }

        const extra = [];
        // gate judges, one for every few gates, inside the nets
        if (!old) {
          const off = W.part('official');
          course.gates.forEach((g, i) => {
            if (i % 4 !== 1) return;
            const z = Math.sign(g.z || 1) * (edge - 1.2);
            extra.push({ part: off, m: place(g.x, heightAt(g.x, z), z, z > 0 ? Math.PI / 2 : -Math.PI / 2) });
          });
          const tv = W.part('tvTower');
          for (const [tx, side] of [[fx * 0.3, 1], [fx * 0.62, -1], [fx - 25, 1]]) {
            const z = side * (edge + 4);
            extra.push({ part: tv, m: place(tx, heightAt(tx, z), z, side > 0 ? Math.PI / 2 : -Math.PI / 2) });
          }
          const fp = W.part('flagPole');
          const flagCodes = ['NOR', 'AUT', 'SUI', 'ITA', 'FRA', 'GER'];
          for (let i = 0; i < 6; i++) {
            const x = fx + 18 + i * 3, y = heightAt(x, -14);
            extra.push({ part: fp, m: place(x, y, -14) });
            // a flag on each, flying away from the course
            const cv = vgp.nations?.flag?.(flagCodes[i], 1994, 96);
            if (!cv) continue;
            const sheet = shapes().sheet([0, 4.85, -0.06], [0, 4.85, -1.56], [0, 5.85, -1.56], [0, 5.85, -0.06], WHITE).part('flag');
            add(partGeometry(sheet), lambert({ map: texture(cv), side: 2 }), { cast: true }).position.set(x, y, -14);
          }
        }
        if (extra.length) add(merged(extra).geometry, lambert(), { cast: true, shadow: true });
      }

      function sheared(xa, ya, za, xb, yb, zb, partLen) {
        // like tilted, but up stays up: the part's +x runs from a to b and its posts keep standing straight
        const m = new Matrix4();
        m.makeBasis(new Vector3((xb - xa) / partLen, (yb - ya) / partLen, (zb - za) / partLen), new Vector3(0, 1, 0), new Vector3(0, 0, 1));
        m.setPosition(xa, ya, za);
        return m;
      }
      function tilted(xa, ya, za, xb, yb, zb, partLen) {
        // a part running along +x for partLen metres, stretched from a to b
        const dx = xb - xa, dy = yb - ya, dz = zb - za;
        const len = Math.hypot(dx, dy, dz);
        const m = new Matrix4();
        const xAxis = new Vector3(dx / len, dy / len, dz / len);
        const zAxis = new Vector3(0, 0, 1).cross(xAxis).cross(xAxis).negate().normalize();
        const yAxis = new Vector3().crossVectors(zAxis, xAxis).normalize();
        m.makeBasis(xAxis.multiplyScalar(len / partLen), yAxis, zAxis);
        m.setPosition(xa, ya, za);
        return m;
      }

      const slope = {
        course,
        group,
        gates,
        start,
        finish,
        heightAt,
        spray,
        tracks,
        update(dt, skier) {
          gates.update(dt, skier);
          spray.update(dt);
          clock.value += dt;
          if (skier) {
            // the crowd lifts its arms as the skier comes by; the keepers' heads follow him
            for (const b of crowdBlocks) {
              const ahead = b.x - skier.x;
              const state = ahead < 20 && ahead > -26 ? 'up' : ahead > 110 ? 'far' : 'down';
              if (state !== b.state) {
                b.state = state;
                b.up.visible = state === 'up';
                b.down.visible = state === 'down';
                b.far.visible = state === 'far';
              }
            }
            for (const k of keepers) {
              const dx = skier.x - k.x, dz = skier.z - k.z;
              const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
              const want = Math.hypot(dx, dz) < 60 ? Math.atan2(-dz, dx) : k.yaw;
              const target = k.yaw + Math.max(-1.6, Math.min(1.6, turn(want - k.yaw))); // a neck turns only so far
              k.look += turn(target - k.look) * Math.min(1, dt * 6);
              k.head.rotation.y = k.look - (k.th || 0);
            }
          }
        },
        crowd: crowdBlocks,
        keepers,
        // 1952: a low winter sun from the side, warm; shade cool blue; a pale sky (12.3, item 3)
        light: old
          ? { dir: [0.55, 0.3, -0.78], sunColor: '#ffd3a0', sunInt: 5.4, hemiSky: '#a8bde0', hemiGround: '#e0d4c0', hemiInt: 1.3, top: '#86a6cc', mid: '#bccbdc', horizon: '#efe2cc', fog: '#e0ddd6', bg: '#dfe2e4' }
          : null,
        setScore(lines) {
          finish.score?.draw(lines);
        },
        dispose() {
          for (const o of owned) o.dispose?.();
          gates.dispose();
          group.removeFromParent();
        },
      };
      // lay the course along its bends: what was built in the course's frame goes into the world
      if (bentHill(hill)) {
        for (const o of group.children) {
          if (o.userData.bent || o.userData.noBend) continue;
          const placed = o.position.lengthSq() > 0 || o.rotation.x || o.rotation.y || o.rotation.z || o.isGroup || o.children.length;
          if (placed) warpRigid(o, hill);
          else if (o.geometry && !o.isPoints && o.geometry.attributes.position) {
            if (o.frustumCulled === false && o.geometry.drawRange.count === 0) continue; // the tracks: laid as they are made
            warpGeometry(o.geometry, hill);
          }
          o.userData.bent = true;
        }
      }
      return slope;
    }
    W.build = build;

    // ---------- the downhill of 1952 (vikersund-gp/DOWNHILL.md, section 6) ----------
    // Its own builder: 2.6 km of hill in two halves (the open mountain above the treeline, a corridor through the forest
    // below it), a width that changes along the hill, control gates, fir branches along the edges, bales on the outside
    // of the forest bends, snow fences, rocks and dwarf birches, the lake below, a crowd that thickens towards the
    // finish. Things are built in blocks along the hill, and a block far ahead or behind is not drawn (the frame rate).
    function buildDH(course, opts = {}) {
      const era = 1952;
      const hill = course.hill;
      const fx = course.finishX;
      const treeX = hill.treeX || fx * 0.47;
      const halfW = (x) => (hill.widthAt ? hill.widthAt(x) : course.width) / 2;
      const group = new Group();
      group.name = 'alpineWorld';
      const owned = [];
      const add = (geometry, material, { shadow = false, cast = false, order, warp = false } = {}) => {
        if (warp) warpGeometry(geometry, hill);
        const m = new Mesh(geometry, material);
        if (warp) m.userData.bent = true;
        m.receiveShadow = shadow;
        m.castShadow = cast;
        if (order != null) m.renderOrder = order;
        owned.push(geometry, material);
        if (material.map) owned.push(material.map);
        group.add(m);
        return m;
      };
      let rs = 52 * 977 + 13;
      const r = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296);
      // what is drawn along the hill, in blocks of 60 m: { x, meshes, near } (near: only drawn within 250 m)
      const blocks = [];
      const BLOCK = 60;
      const blockOf = new Map();
      const addBlocked = (list, opts2 = {}) => {
        // split a list of placed items by their x into the blocks, one mesh each
        const by = new Map();
        for (const it of list) {
          const k = Math.floor(it.m.elements[12] / BLOCK);
          if (!by.has(k)) by.set(k, []);
          by.get(k).push(it);
        }
        for (const [k, items] of by) {
          const m = add(merged(items, !!opts2.uv).geometry, opts2.material ? opts2.material() : lambert(), { cast: !!opts2.cast, shadow: !!opts2.shadow });
          if (!blockOf.has(k)) {
            const b = { x: (k + 0.5) * BLOCK, meshes: [], near: [] };
            blockOf.set(k, b);
            blocks.push(b);
          }
          (opts2.near ? blockOf.get(k).near : blockOf.get(k).meshes).push(m);
        }
      };

      // the ground: the piste is the course's own height; beside it the side slope carries on, rising gently on the open
      // mountain and more steeply into the forest
      const sideOf = (x, z) => {
        const o = [0, 0];
        hill.slope(x, z, o);
        return o[1];
      };
      const heightAt = (x, z) => {
        const e = halfW(x) + 1.5;
        const zc = Math.max(-e, Math.min(e, z));
        const d = Math.abs(z) - e;
        let y = hill.h(x, zc);
        if (d > 0) {
          const k = x < treeX - 40 ? 0.1 : x < treeX + 40 ? 0.1 + 0.1 * ((x - treeX + 40) / 80) : 0.2;
          // (gently: far out on the inside of a bend the frame is squeezed, and a steep rise there would stand as a wall)
          y += sideOf(x, zc) * (z - zc) + k * Math.min(d, 60) + 0.04 * Math.max(0, Math.min(d, 160) - 60);
        }
        return y;
      };
      W.heightAt = heightAt;

      // --- terrain: columns that follow the width, rows every 3 m ---
      let snowMap = null;
      {
        const x0 = -60, x1 = fx + 160, dx = 3;
        const rows = Math.ceil((x1 - x0) / dx) + 1;
        const inner = 10;
        const outs = [2, 5, 9, 14, 21, 30, 42, 58, 80, 110, 150];
        const cols = 2 * outs.length + 2 * inner + 1;
        const pos = new Float32Array(rows * cols * 3), nrm = new Float32Array(rows * cols * 3), col = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2);
        const piste = lin('#f4f7fa'), rough = lin('#d9dee6'), open = lin('#eef2f8'), floor = lin('#b9c1c8'), deep = lin('#7d8a86');
        const zsAt = (x) => {
          const e = halfW(x) + 1.5, zs = [];
          for (let i = outs.length - 1; i >= 0; i--) zs.push(-(e + outs[i]));
          for (let i = -inner; i <= inner; i++) zs.push((i / inner) * e);
          for (const o of outs) zs.push(e + o);
          return zs;
        };
        for (let rr = 0; rr < rows; rr++) {
          const x = x0 + rr * dx;
          const zs = zsAt(x), e = halfW(x);
          const forest = Math.max(0, Math.min(1, (x - treeX + 30) / 60));
          for (let c = 0; c < cols; c++) {
            const z = zs[c], i = rr * cols + c;
            let y = heightAt(x, z);
            if (x >= -4 && x <= 0 && Math.abs(z) <= 2.6) y = Math.min(y, hill.h(0, 0) - 0.03);
            pos[i * 3] = x;
            pos[i * 3 + 1] = y;
            pos[i * 3 + 2] = z;
            const h = 0.3, hx = (heightAt(x + h, z) - heightAt(x - h, z)) / (2 * h), hz = (heightAt(x, z + h) - heightAt(x, z - h)) / (2 * h);
            const l = Math.hypot(hx, 1, hz);
            nrm[i * 3] = -hx / l;
            nrm[i * 3 + 1] = 1 / l;
            nrm[i * 3 + 2] = -hz / l;
            const d = Math.abs(z) - e;
            const rk = hill.rough ? Math.min(1, hill.rough(x, z)) : 0;
            // off the piste: wind-packed snow above the trees; under them the darker floor, and dark far back, so from
            // the top the forest reads as a forest even where its far trees are not drawn
            const k = Math.max(0, Math.min(1, (d - 0.5) / 4)), k2 = Math.max(0, Math.min(1, (d - 14) / 40)) * forest;
            for (let a = 0; a < 3; a++) {
              const on = piste[a] + (rough[a] - piste[a]) * rk;
              const offc = open[a] + (floor[a] - open[a]) * forest;
              col[i * 3 + a] = on + (offc - on) * k + (deep[a] - offc) * k2;
            }
            uv[i * 2] = z / 6;
            uv[i * 2 + 1] = x / 6;
          }
        }
        const idx = new Uint32Array((rows - 1) * (cols - 1) * 6);
        let k = 0;
        for (let rr = 0; rr < rows - 1; rr++)
          for (let c = 0; c < cols - 1; c++) {
            const a = rr * cols + c, b = a + 1, d = a + cols, e = d + 1;
            idx[k++] = a;
            idx[k++] = b;
            idx[k++] = e;
            idx[k++] = a;
            idx[k++] = e;
            idx[k++] = d;
          }
        const g = new Geometry();
        g.setAttribute('position', new Attribute(pos, 3));
        g.setAttribute('normal', new Attribute(nrm, 3));
        g.setAttribute('color', new Attribute(col, 3));
        g.setAttribute('uv', new Attribute(uv, 2));
        g.setIndex(new Attribute(idx, 1));
        g.computeBoundingSphere();
        snowMap = snowTexture(true);
        add(g, lambert({ map: snowMap }), { shadow: true });
      }

      // --- the gates ---
      const gates = buildGates(course, era, add);

      // --- fir branches laid along both edges every 6 to 8 m (no ropes on the mountain) ---
      {
        const items = [];
        const br = W.part('firBranch52');
        for (const side of [-1, 1]) {
          for (let x = 6; x < fx - 2; x += 6 + r() * 2) {
            const z = side * (halfW(x) - 0.2 + r() * 0.5);
            items.push({ part: br, m: place(x, heightAt(x, z) + 0.01, z, (r() - 0.5) * 1.2 + (side < 0 ? Math.PI : 0), 0.9 + r() * 0.3) });
          }
        }
        addBlocked(items, { cast: false, shadow: true });
      }

      // --- straw: stacks on the outside of every forest bend, and round the trees nearest the line ---
      {
        const items = [];
        const stack = W.part('strawStack52'), bale = W.part('strawBale52');
        for (const b of hill.bends || []) {
          if (b.a < treeX - 20) continue;
          const out = -Math.sign(b.d) || 1;
          for (let x = b.a - 8; x < b.a + b.L + 18; x += 2.8) {
            const z = out * (halfW(x) + 0.6);
            items.push({ part: stack, m: place(x, heightAt(x, z) - 0.02, z, (r() - 0.5) * 0.08) });
          }
        }
        // single bales round the trunks at the edge, here and there along the corridor
        for (let x = treeX + 20; x < fx - 60; x += 35 + r() * 30) {
          const side = r() < 0.5 ? -1 : 1, z = side * (halfW(x) + 1.6);
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2;
            items.push({ part: bale, m: place(x + Math.cos(a) * 0.6, heightAt(x, z), z + Math.sin(a) * 0.6, a + Math.PI / 2) });
          }
        }
        addBlocked(items, { cast: true, shadow: true });
      }

      // --- snow fences: along the outside of the crests and the last 300 m ---
      const fenceAt = [];
      {
        const items = [];
        const fence = W.part('snowFence52');
        const run = (xa, xb, sides, off = 2.2) => {
          for (const side of sides) {
            for (let x = xa; x < xb; x += 3) {
              const z = side * (halfW(x) + off);
              // the course is on the part's −z side: turned half round on the left
              items.push({ part: fence, m: sheared3(x, heightAt(x, z), z, side) });
              fenceAt.push([x, z]);
            }
          }
        };
        for (const c of hill.crests || []) run(c.x - 25, c.to + 45, [-1, 1]);
        run(fx - 300, fx + 30, [-1, 1], 3.0);
        addBlocked(items, { cast: true, shadow: true });
      }
      function sheared3(x, y, z, side) {
        // a fence section along +x, standing on the snow at both ends
        const ya = heightAt(x - 1.5, z), yb = heightAt(x + 1.5, z);
        const m = new Matrix4();
        m.makeBasis(new Vector3(1, (yb - ya) / 3, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1));
        if (side < 0) m.premultiply(new Matrix4().makeRotationY(Math.PI)).setPosition(x, Math.min(ya, yb) - 0.05, z);
        else m.setPosition(x, Math.min(ya, yb) - 0.05, z);
        return m;
      }

      // --- the open mountain: rocks beside the course and far off, dwarf birches near the treeline ---
      {
        const items = [];
        const ra = W.part('rock52a'), rb = W.part('rock52b'), birch = W.part('birch52');
        for (let x = 30; x < treeX + 40; x += 18 + r() * 30) {
          const side = r() < 0.5 ? -1 : 1;
          const d = 4 + Math.pow(r(), 1.5) * 60, z = side * (halfW(x) + d);
          const sc = 0.7 + r() * (d > 30 ? 2.2 : 0.8);
          items.push({ part: r() < 0.5 ? ra : rb, m: place(x, heightAt(x, z) - 0.1, z, r() * 6.28, sc, sc * (0.8 + r() * 0.4), sc) });
        }
        for (let i = 0; i < 26; i++) {
          // big outcrops far up the sides, seen across the ridge
          const x = r() * (treeX + 100), side = r() < 0.5 ? -1 : 1, z = side * (halfW(x) + 70 + r() * 130);
          const sc = 2.5 + r() * 3.5;
          items.push({ part: rb, m: place(x, heightAt(x, z) - 0.6 * sc, z, r() * 6.28, sc, sc * 0.6, sc) });
        }
        for (let x = treeX - 170; x < treeX + 40; x += 6 + r() * 9) {
          const side = r() < 0.5 ? -1 : 1, z = side * (halfW(x) + 3 + r() * 35);
          const sc = 0.8 + r() * 0.6;
          items.push({ part: birch, m: place(x, heightAt(x, z) - 0.15, z, r() * 0.6 - 0.3, sc) });
        }
        addBlocked(items, { cast: true, shadow: true });
      }

      // --- the forest: from the treeline down, dense from the rope back, the cheap tree further back ---
      {
        const near = [], far = [];
        const dark = W.has('spruce52');
        const tNear = dark ? W.part('spruce52') : W.part('spruce'), tFar = dark && W.has('spruce52Wall') ? W.part('spruce52Wall') : W.part('spruceSmall');
        for (const side of [-1, 1]) {
          for (let x = treeX - 25; x < fx + 120; x += 0.9 + r() * 0.9) {
            if (x > fx - 40 && x < fx + 60) continue; // the finish area is open
            const fade = Math.max(0, Math.min(1, (x - treeX + 25) / 50));
            if (r() > fade) continue;
            const d = 3 + Math.pow(r(), 1.4) * 14;
            const z = side * (halfW(x) + d);
            const sc = (dark ? 0.75 : 1.0) * (0.85 + r() * 0.45);
            near.push({ part: tNear, m: place(x, heightAt(x, z) - 0.1, z, r() * 6.28, sc, sc * (0.9 + r() * 0.25), sc) });
          }
          for (let x = treeX - 10; x < fx + 160; x += 2.2 + r() * 2.5) {
            if (x > fx - 30 && x < fx + 70) continue;
            const d = 17 + Math.pow(r(), 1.2) * 55;
            const z = side * (halfW(x) + d);
            const sc = (dark ? 0.8 : 1.1) * (0.85 + r() * 0.5);
            far.push({ part: tFar, m: place(x, heightAt(x, z) - 0.15, z, r() * 6.28, sc, sc * (0.9 + r() * 0.3), sc) });
          }
        }
        addBlocked(near, { cast: true, shadow: false });
        addBlocked(far, { cast: false, shadow: false, near: false });
      }

      // --- people: small groups at the crests above the trees, a line along one side of the corridor, and from 80 % of
      // the length a crowd behind the fences on both sides, eight deep at the finish. In blocks of 24 m that lift their
      // arms as the skier passes ---
      const crowdBlocks = [];
      {
        const kinds = ['crowd52a', 'crowd52b', 'crowd52c'].concat(W.has('crowd52d') ? ['crowd52d'] : []);
        const down = kinds.map((k) => W.part(k)), up = kinds.map((k) => W.part(`${k}Up`));
        const pick = () => (kinds.length > 3 && r() < 0.125 ? 3 : (r() * 3) | 0);
        const coats = ['#2b2a2e', '#3a3328', '#24303f', '#3d2b26', '#4a4a48', '#2f3a2c', '#1d1d22', '#c9c2b2', '#8a1f1f', '#5b4a3a'].map(lin);
        const legs = ['#1c1c20', '#2b2620', '#3a3a3e', '#202836', '#1c1c20', '#2b2620', '#a3241f', '#c23a2a', '#e6e1d6', '#2a4a7a'].map(lin);
        const CB = 24;
        const block = (xa, xb, side, rows, off) => {
          const a = [], b = [];
          for (let j = 0; j < rows.length; j++) {
            for (let x = xa + r() * 0.5; x < xb; x += 0.65 + r() * 0.3) {
              if (r() > rows[j]) continue;
              const z = side * (halfW(x) + off + j * 0.6 + r() * 0.25);
              const k = pick(), sc = 0.92 + r() * 0.16;
              const m = place(x, heightAt(x, z) - 0.02, z, (side < 0 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 0.7, sc);
              const paint = coats[(r() * coats.length) | 0], second = legs[(r() * legs.length) | 0];
              a.push({ part: down[k], m, paint, second });
              b.push({ part: up[k], m, paint, second });
            }
          }
          if (!a.length) return;
          const meshDown = add(merged(a).geometry, lambert(), { cast: true, shadow: false });
          const meshUp = add(merged(b).geometry, lambert(), { cast: true, shadow: false });
          meshUp.visible = false;
          const meshFar = add(merged(a.filter((it, i) => i % 3 === 0)).geometry, lambert(), { cast: false, shadow: false });
          meshFar.visible = false;
          meshDown.visible = false;
          crowdBlocks.push({ x: (xa + xb) / 2, down: meshDown, up: meshUp, far: meshFar, side, state: 'off' });
        };
        // at the crests above the trees: a few at the rope's place, behind the fence
        for (const c of hill.crests || []) {
          if (c.x > treeX) continue;
          block(c.to + 2, c.to + 14, r() < 0.5 ? -1 : 1, [0.8, 0.5], 3.4);
        }
        // the corridor: one line along the left, a thinner one on the right
        const dense = fx * 0.8;
        for (let bx = treeX + 10; bx < dense; bx += CB) {
          block(bx, bx + CB, -1, [0.75, 0.35], 1.4);
          if (r() < 0.4) block(bx, bx + CB, 1, [0.5], 1.4);
        }
        // the last fifth: deep behind the fences, deepest at the finish
        for (let bx = dense; bx < fx - 4; bx += CB) {
          const k = (bx - dense) / (fx - dense);
          const ROW = [1, 0.95, 0.9, 0.8, 0.7, 0.55, 0.45, 0.35].map((v, j) => (j < 3 + 5 * k ? v : 0));
          for (const side of [-1, 1]) block(bx, Math.min(bx + CB, fx - 4), side, ROW, bx > fx - 300 ? 3.6 : 1.4);
        }
        // the finish area: along its ropes
        for (const side of [-1, 1]) block(fx + 2, fx + 30, side, [1, 0.9, 0.8, 0.6, 0.4], 5);
      }

      // --- officials in dark coats, beside a few gates ---
      {
        const bodies = [];
        const keeper = W.part('keeper52Pole'), keeper2 = W.part('keeper52'), head = W.part('keeperHead52');
        const neck = W.meta.keeper52?.neck || [0, 1.5, 0];
        course.gates.forEach((g, i) => {
          if (i % 4 !== 2) return;
          const side = g.mid >= 0 ? -1 : 1;
          const z = side * (halfW(g.x) - 2.5);
          const x = g.x + 3 + r() * 3, y = heightAt(x, z);
          const yaw = Math.atan2(z, -4);
          const coat = lin(['#1d1d22', '#2b2a2e', '#24303f'][i % 3]);
          bodies.push({ part: r() < 0.5 ? keeper : keeper2, m: place(x, y, z, yaw), paint: coat, second: lin('#1c1c20') });
          bodies.push({ part: head, m: place(x + neck[0], y + neck[1], z + neck[2], yaw) });
        });
        if (bodies.length) addBlocked(bodies, { cast: true, shadow: true });
      }

      const spray = makeSpray(group, owned, true);
      const tracks = makeTracks(group, owned, heightAt, snowMap, bentHill(hill) ? hill : null);
      if (bentHill(hill)) {
        const emit0 = spray.emit;
        spray.emit = (n, x, y, z, vx, vy, vz, ...rest) => {
          const t = hill.theta(x), c = Math.cos(t), sn = Math.sin(t);
          hill.warp(x, z, wv);
          emit0(n, wv[0], y, wv[1], vx * c - vz * sn, vy, vx * sn + vz * c, ...rest);
        };
      }

      // --- the start hut on the summit, and its wand ---
      const start = {};
      {
        const y0 = hill.h(0, 0);
        add(partGeometry(W.part('startHut52')), lambert(), { shadow: true, cast: true }).position.set(0, y0, 0);
        const wand = add(partGeometry(W.part('startWand')), lambert(), { cast: true });
        wand.position.set(0.05, y0 + 0.42, -0.375);
        start.wand = wand;
        start.y = y0;
      }

      // --- the finish: poles and the cloth, a boarded hut, the timekeepers at their table, ropes ---
      const finish = {};
      {
        const y = heightAt(fx, 0);
        add(partGeometry(W.part('finishBanner52')), lambert(), { cast: true, shadow: true }).position.set(fx, y, 0);
        const cloth = add(partGeometry(W.part('finishCloth52')), lambert({ map: bannerTexture(true), side: 2 }), { cast: true });
        cloth.position.set(fx, y, 0);
        const hut = shapes()
          .box([-2, 0, -1.6], [2, 2.3, 1.6], lin('#6e4c2e'), 1)
          .box([-2.2, 2.3, -1.8], [2.2, 2.5, 1.8], lin('#4f3620'), 1)
          .box([-2.25, 2.5, -1.5], [2.25, 2.65, 1.5], lin('#f2f5f8'), 1)
          .box([2.0, 0.9, -0.6], [2.03, 1.6, 0.6], lin('#2a2420'), 1)
          .part('hut52');
        const hx = fx + 14, hz = 13;
        add(partGeometry(hut), lambert(), { cast: true, shadow: true }).position.set(hx, heightAt(hx, hz) - 0.1, hz);
        const tx = fx + 4, tz = -9;
        const table = add(partGeometry(W.part('timerTable52'), lin('#2b2a2e'), lin('#c9c2b2')), lambert(), { cast: true, shadow: true });
        table.position.set(tx, heightAt(tx, tz), tz);
        table.rotation.y = -Math.PI / 2; // the timekeepers face the course
        const rope = W.part('rope52'), items = [];
        for (const side of [-1, 1]) for (let x = fx - 4; x < fx + 40; x += 4) items.push({ part: rope, m: sheared(x, heightAt(x, side * 7), side * 7, x + 4, heightAt(x + 4, side * 7), side * 7, 2) });
        add(merged(items).geometry, lambert(), { cast: true, shadow: true });
        finish.board = [fx + 30, heightAt(fx + 30, 10) + 3, 10];
      }
      function sheared(xa, ya, za, xb, yb, zb, partLen) {
        const m = new Matrix4();
        m.makeBasis(new Vector3((xb - xa) / partLen, (yb - ya) / partLen, (zb - za) / partLen), new Vector3(0, 1, 0), new Vector3(0, 0, 1));
        m.setPosition(xa, ya, za);
        return m;
      }

      // --- far off: the frozen lake below the finish and the dark forested hills beyond it (in the world's frame) ---
      {
        const end = W.bend(hill, fx + 120, 0, [0, 0]);
        const th = bentHill(hill) ? hill.theta(fx) : 0;
        const ly = hill.h(fx, 0) - 14;
        const lake = shapes();
        const L = 2600, Wl = 2200;
        lake.sheet([0, 0, Wl], [L, 0, Wl], [L, 0, -Wl], [0, 0, -Wl], lin('#dfe6ec'), 1);
        const lm = add(partGeometry(lake.part('lake')), lambert(), { shadow: false });
        lm.position.set(end[0] + Math.cos(th) * 60, ly, end[1] + Math.sin(th) * 60);
        lm.rotation.y = -th;
        lm.userData.noBend = true;
        const hills = shapes();
        for (let i = 0; i < 14; i++) {
          const a = (i / 14 - 0.5) * 2.2, dist = 2200 + r() * 900;
          const cx = Math.cos(a) * dist, cz = Math.sin(a) * dist;
          const rad = 500 + r() * 500, hh = 90 + r() * 140;
          hills.tube(-20, hh * 0.6, rad, rad * 0.55, lin('#33413a'), 1, cx, cz, 10).tube(hh * 0.6, hh, rad * 0.55, rad * 0.12, lin('#2f3d36'), 1, cx, cz, 10);
        }
        const hm = add(partGeometry(hills.part('hills')), lambert(), {});
        hm.position.set(end[0], ly - 5, end[1]);
        hm.rotation.y = -th;
        hm.userData.noBend = true;
      }

      const slope = {
        course,
        group,
        gates,
        start,
        finish,
        heightAt,
        spray,
        tracks,
        blocks,
        fences: fenceAt,
        update(dt, skier) {
          gates.update(dt, skier);
          spray.update(dt);
          clock.value += dt;
          const sx = skier ? skier.x : slope.viewX ?? fx;
          // only what is within sight: 520 m ahead (the fog takes the rest), 80 m behind; small things nearer
          for (const b of blocks) {
            const ahead = b.x - sx;
            const on = ahead < 520 && ahead > -80, onNear = ahead < 260 && ahead > -60;
            if (b.on !== on) {
              b.on = on;
              for (const m of b.meshes) m.visible = on;
            }
            if (b.onNear !== onNear) {
              b.onNear = onNear;
              for (const m of b.near) m.visible = onNear;
            }
          }
          for (const c of crowdBlocks) {
            const ahead = c.x - sx;
            const state = skier && ahead < 20 && ahead > -26 ? 'up' : ahead > 140 && ahead < 520 ? 'far' : ahead >= -80 && ahead <= 140 ? 'down' : 'off';
            if (state !== c.state) {
              c.state = state;
              c.up.visible = state === 'up';
              c.down.visible = state === 'down';
              c.far.visible = state === 'far';
            }
          }
        },
        crowd: crowdBlocks,
        keepers: [],
        // thinner air than the slalom's: from the summit the lake and the forest far below must show (6)
        fog: 0.00032,
        // 13:00 in February at 60° north: the sun 17° up, from the side and a little ahead; crisp and cold, long blue
        // shadows, a pale clear sky (6, Light)
        light: { dir: [0.32, 0.3, -0.9], sunColor: '#fff0dc', sunInt: 5.8, hemiSky: '#9fb9e0', hemiGround: '#cfd8e6', hemiInt: 1.25, top: '#6f9bd2', mid: '#a9c4e4', horizon: '#e6edf3', fog: '#dde5ec', bg: '#dde5ec' },
        setScore() {},
        dispose() {
          for (const o of owned) o.dispose?.();
          gates.dispose();
          group.removeFromParent();
        },
      };
      if (bentHill(hill)) {
        for (const o of group.children) {
          if (o.userData.bent || o.userData.noBend) continue;
          const placed = o.position.lengthSq() > 0 || o.rotation.x || o.rotation.y || o.rotation.z || o.isGroup || o.children.length;
          if (placed) warpRigid(o, hill);
          else if (o.geometry && !o.isPoints && o.geometry.attributes.position) {
            if (o.frustumCulled === false && o.geometry.drawRange.count === 0) continue;
            warpGeometry(o.geometry, hill);
          }
          o.userData.bent = true;
        }
      }
      slope.update(0, null);
      return slope;
    }

    // ---------- the gates ----------
    function buildGates(course, era, add) {
      const old = era < 1960;
      const disc = course.disc;
      const hill = course.hill;
      const items = [];
      const units = []; // each pole (slalom) or half-gate (giant slalom) that can be knocked
      const unitParts = [];
      const dh = disc === 'dh';
      // the downhill: each gate red or blue in turn (DOWNHILL.md 4.2)
      const colourOf = (i) => (dh ? (i % 2 ? GATE.blue : GATE.red) : old ? [GATE.red, GATE.blue, GATE.yellow][i % 3] : i % 2 ? GATE.blue : GATE.red);
      const pole52 = old ? (W.has('flagCloth52') ? W.part('flagPole52') : standIn('flagPole52')) : null;
      course.gates.forEach((g, i) => {
        const paint = colourOf(i);
        if (g.kind === 'control') {
          // a control gate: two flags, each a banner between two rigid poles 1 m apart, outside the gap g.z .. g.z + width
          for (const [k, zc] of [[0, g.z - 0.5], [1, g.z + g.width + 0.5]]) {
            const y = hill.h(g.x, zc);
            const unit = { gate: i, kind: k ? 'out' : 'turn', x: g.x, y, z: zc, first: items.length, n: 0, tilt: 0, vel: 0, ax: 0, az: 0, side: k ? 1 : -1 };
            items.push({ part: W.part('dhPole52'), m: place(g.x, hill.h(g.x, zc - 0.5), zc - 0.5), paint: lin('#6b4a2c') });
            items.push({ part: W.part('dhPole52'), m: place(g.x, hill.h(g.x, zc + 0.5), zc + 0.5), paint: lin('#6b4a2c') });
            items.push({ part: W.part('dhBanner52'), m: place(g.x, y, zc), paint, uv: true });
            unit.n = items.length - unit.first;
            units.push(unit);
          }
          return;
        }
        const halves = [
          { kind: 'turn', z: g.z, away: -g.side },
          { kind: 'out', z: g.z + g.side * g.width, away: g.side },
        ];
        for (const hf of halves) {
          const y = hill.h(g.x, hf.z);
          const unit = { gate: i, kind: hf.kind, x: g.x, y, z: hf.z, first: items.length, n: 0, tilt: 0, vel: 0, ax: 0, az: 0, side: g.side };
          if (old) {
            // the pole, and its flag flying away from the gap; the file's own pair once it has the flag apart (F5)
            const yaw = hf.away > 0 ? 0 : Math.PI;
            items.push({ part: pole52, m: place(g.x, y, hf.z, yaw), paint });
            items.push({ part: W.part('flagCloth52'), m: place(g.x, y + (W.meta.flag52?.top ?? 2.15), hf.z, yaw), paint, uv: true });
          } else if (disc === 'sl') {
            items.push({ part: W.part('slBase'), m: place(g.x, y, hf.z), paint, fixed: true });
            items.push({ part: W.part('slShaft'), m: place(g.x, y + 0.05, hf.z), paint });
          } else {
            // two poles and the cloth between them; the panel reaches away from the gap between the two halves
            const z2 = hf.z + hf.away * 0.75;
            const y2 = hill.h(g.x, z2);
            items.push({ part: W.part('gsPole'), m: place(g.x, y, hf.z), paint });
            items.push({ part: W.part('gsPole'), m: place(g.x, y2, z2), paint });
            items.push({ part: W.part('gsPanel'), m: place(g.x, (y + y2) / 2 + 1.72, (hf.z + z2) / 2), paint, uv: true });
          }
          unit.n = items.length - unit.first;
          units.push(unit);
        }
      });
      // the panels carry a picture (cloth with a fold); everything else is plain
      const solid = items.filter((it) => !it.uv);
      const cloth = items.filter((it) => it.uv);
      const a = merged(solid);
      // the gates glow a little in their own colour, so they read in shade and far up the hill at their real size
      const meshA = add(a.geometry, glowing(lambert(), 0.35), { cast: true, shadow: true, warp: true });
      let meshB = null, b = null;
      if (cloth.length) {
        b = merged(cloth, true);
        meshB = add(b.geometry, glowing(old ? waving(lambert({ map: plainTexture(), side: 2 }), dh) : lambert({ map: clothTexture(), side: 2 }), 0.5), { cast: true, warp: true });
      }
      // where each unit's corners are, and where they stand when upright
      let ia = 0, ib = 0;
      const startA = [...a.ranges, a.geometry.attributes.position.count];
      const startB = b ? [...b.ranges, b.geometry.attributes.position.count] : [];
      for (const u of units) {
        u.spans = [];
        for (let k = 0; k < u.n; k++) {
          const it = items[u.first + k];
          if (it.uv) {
            u.spans.push({ geo: b.geometry, from: startB[ib], to: startB[ib + 1] });
            ib++;
          } else {
            if (!it.fixed) u.spans.push({ geo: a.geometry, from: startA[ia], to: startA[ia + 1] });
            ia++;
          }
        }
        u.rest = u.spans.map((sp) => sp.geo.attributes.position.array.slice(sp.from * 3, sp.to * 3));
        // the foot it turns round, in the world (13.2)
        u.th = bentHill(hill) ? hill.theta(u.x) : 0;
        if (u.th || bentHill(hill)) {
          hill.warp(u.x, u.z, wv);
          u.x = wv[0];
          u.z = wv[1];
        }
      }
      const live = new Set();
      const SL = disc === 'sl' && !old;
      // a small marker over the next gate's turning pole and a smaller one over the gate after: a point hanging in
      // the air in the gate's colour, so the eye finds the gate without the gate itself being made bigger or brighter
      const markTop = dh ? 3.3 : old ? 3.2 : disc === 'sl' ? 2.6 : 3.0;
      const marks = [2.4, 1.5].map((size, k) => {
        const geo = partGeometry(shapes().tube(0, 0.3, 0, 0.13, WHITE, 1, 0, 0, 4).tube(0.3, 0.34, 0.13, 0, WHITE, 1, 0, 0, 4).part('gateMark'));
        const m = add(geo, lambert({ transparent: true, opacity: k ? 0.25 : 0.42, depthWrite: false }), {});
        m.scale.setScalar(size);
        m.visible = false;
        return m;
      });
      let markT = 0;
      return {
        units,
        /** Show the markers over gate `next` and the one after it (none when the course is done). */
        mark(next, dt = 0) {
          markT += dt;
          marks.forEach((m, k) => {
            const u = units[(next + k) * 2];
            m.visible = !!u && next >= 0;
            if (!u) return;
            const c = colourOf(next + k);
            m.material.color.setRGB(c[0], c[1], c[2]);
            m.material.emissive.setRGB(c[0] * 0.7, c[1] * 0.7, c[2] * 0.7);
            // floating: a slow rise and fall, a slow turn; over the middle of a control gate
            const g = dh ? course.gates[next + k] : null;
            if (g) {
              W.bend(hill, g.x, g.mid, wv);
              m.position.set(wv[0], hill.h(g.x, g.mid) + markTop + 0.18 * Math.sin(markT * 1.8 + k * 1.7), wv[1]);
            } else m.position.set(u.x, u.y + markTop + 0.18 * Math.sin(markT * 1.8 + k * 1.7), u.z);
            m.rotation.y = markT * 0.7;
          });
        },
        meshes: [meshA, meshB].filter(Boolean),
        /** Knock unit `i` over towards (dx, dz) with some strength (0..1). */
        hit(i, dx, dz, strength = 1) {
          const u = units[i];
          if (!u) return;
          const l = Math.hypot(dx, dz) || 1;
          const c = Math.cos(u.th || 0), sn = Math.sin(u.th || 0);
          u.ax = (dx * c - dz * sn) / l;
          u.az = (dx * sn + dz * c) / l;
          // a slalom pole folds flat on its hinge; a giant slalom gate leans back and snaps up again; 1952's do not give
          u.vel = (SL ? 14 : old ? 1.2 : 4.5) * strength;
          live.add(u);
        },
        units_of(gate) {
          return units.filter((u) => u.gate === gate);
        },
        update(dt) {
          for (const u of live) {
            const max = SL ? 1.45 : old ? 0.08 : 0.45;
            const k = SL ? 55 : 80, c = SL ? 5 : 7;
            u.vel += (-k * u.tilt - c * u.vel) * dt;
            u.tilt += u.vel * dt;
            if (u.tilt > max) {
              u.tilt = max;
              u.vel = -Math.abs(u.vel) * 0.3;
            }
            if (u.tilt < -0.25) u.tilt = -0.25;
            // rotate the unit's corners about its foot, round the axis across the knock
            const ang = u.tilt, ca = Math.cos(ang), sa = Math.sin(ang);
            const kx = -u.az, kz = u.ax; // the hinge axis: horizontal, across the direction of the knock
            u.spans.forEach((sp, si) => {
              const arr = sp.geo.attributes.position.array, rest = u.rest[si];
              for (let v = 0; v < rest.length; v += 3) {
                const px = rest[v] - u.x, py = rest[v + 1] - u.y, pz = rest[v + 2] - u.z;
                // Rodrigues' rotation about (kx, 0, kz)
                const dot = kx * px + kz * pz;
                const cx = 0 * pz - kz * py, cy = kz * px - kx * pz, cz = kx * py - 0 * px;
                arr[sp.from * 3 + v] = u.x + px * ca + cx * sa + kx * dot * (1 - ca);
                arr[sp.from * 3 + v + 1] = u.y + py * ca + cy * sa;
                arr[sp.from * 3 + v + 2] = u.z + pz * ca + cz * sa + kz * dot * (1 - ca);
              }
              sp.geo.attributes.position.needsUpdate = true;
            });
            if (Math.abs(u.tilt) < 0.002 && Math.abs(u.vel) < 0.02) {
              u.tilt = 0;
              live.delete(u);
            }
          }
        },
        dispose() {
          live.clear();
        },
      };
    }

    // ---------- pictures painted by the code ----------
    /** A white texture: so a material has uv (the flags of 1952 wave by their u). */
    function plainTexture() {
      const cv = canvas(4, 4), c = cv.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 4, 4);
      return texture(cv);
    }
    /** Cloth that flutters: each vertex swings by how far it is from the pole (u), in the vertex shader. */
    const clock = { value: 0 };
    W.clock = clock;
    /** A material that also gives off a share `k` of its own corner colour: a light glow. */
    function glowing(mat, k) {
      const before = mat.onBeforeCompile;
      mat.onBeforeCompile = (sh, renderer) => {
        before?.call(mat, sh, renderer);
        sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vColor.rgb * ${k.toFixed(2)};`);
      };
      return mat;
    }

    /** `held`: the cloth is held at both edges (the downhill's banners), so it waves most in its middle. */
    function waving(mat, held = false) {
      // (its own program: the shader text differs from the flags' that wave from the pole)
      if (held) mat.customProgramCacheKey = () => 'vgp-wave-held';
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = clock;
        sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float uTime;' + String.fromCharCode(10) + 'void main() {').replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wu = ${held ? 'sin(uv.x * 3.14159) * 0.55' : 'uv.x'};
          float wph = uTime * 7.0 + wu * 4.0 + position.x * 0.37 + position.z * 0.53;
          transformed.x += sin(wph) * 0.07 * wu;
          transformed.y += sin(wph * 1.3 + 1.0) * 0.03 * wu;`,
        );
      };
      return mat;
    }

    function clothTexture() {
      const cv = canvas(128, 128), c = cv.getContext('2d');
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#d8d8d8');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
      // a fold where the cloth hangs between the poles, and a white band with a small logo
      for (let x = 0; x < 128; x += 2) {
        c.fillStyle = `rgba(0,0,0,${0.06 + 0.06 * Math.sin((x / 128) * Math.PI * 3)})`;
        c.fillRect(x, 0, 2, 128);
      }
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.fillRect(0, 38, 128, 22);
      c.fillStyle = 'rgba(30,30,30,0.7)';
      c.font = 'bold 15px Arial';
      c.textAlign = 'center';
      c.fillText('HAFJELL', 64, 55);
      return texture(cv);
    }
    function bannerTexture(old) {
      const cv = canvas(1024, 102), c = cv.getContext('2d');
      c.fillStyle = old ? '#efe6d2' : '#ffffff';
      c.fillRect(0, 0, 1024, 102);
      c.fillStyle = old ? '#3a2a1a' : '#c8102e';
      c.font = '900 64px Arial, Helvetica, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(vgp.lang() === 'nb' ? 'MÅL' : 'FINISH', 512, 54);
      rings(c, 180, 40, 15);
      rings(c, 860, 40, 15);
      return texture(cv);
    }
    function boardTexture(title) {
      const cv = canvas(512, 80), c = cv.getContext('2d');
      const t = texture(cv);
      const draw = (text) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, 512, 80);
        c.fillStyle = '#123a7a';
        c.font = '800 34px Arial, Helvetica, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, 256, 42, 490);
        t.needsUpdate = true;
      };
      draw(title);
      return { texture: t, draw };
    }
    function scoreTexture() {
      const cv = canvas(512, 384), c = cv.getContext('2d');
      const t = texture(cv);
      const draw = (lines = []) => {
        c.fillStyle = '#0b0f14';
        c.fillRect(0, 0, 512, 384);
        c.fillStyle = '#f2c014';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        lines.slice(0, 3).forEach((line, i) => {
          c.font = i === 0 ? '700 120px "Courier New", monospace' : '700 54px "Courier New", monospace';
          c.fillStyle = i === 0 ? '#f2c014' : '#e8e8e8';
          c.fillText(line, 256, i === 0 ? 120 : 230 + (i - 1) * 80, 490);
        });
        t.needsUpdate = true;
      };
      draw(['--.--']);
      return { texture: t, draw };
    }

    // ---------- taking over the game's world, and giving it back ----------
    const HIDE = ['terrain', 'hillDressing', 'inrun', 'rocks', 'structures', 'crowd', 'valley', 'forest'];
    let saved = null;
    let current = null;
    function hideJumping() {
      const was = saved.visible;
      for (const name of HIDE) {
        const o = world.getObjectByName(name);
        if (o && !was.has(o)) was.set(o, o.visible);
        if (o) o.visible = false;
      }
      // anything else of the jumping world the game added without a name we know (not the sky, lights or snow)
      for (const o of world.children) {
        if (['sky', 'hemi', 'sun', 'snowfall'].includes(o.name) || o.isLight) continue;
        if (!was.has(o)) was.set(o, o.visible);
        o.visible = false;
      }
      for (const name of ['course', 'jumper']) {
        const o = scene.getObjectByName(name);
        if (o && o.parent === scene) {
          if (!was.has(o)) was.set(o, o.visible);
          o.visible = false;
        }
      }
      for (const o of scene.children) {
        if (o.name === 'vgpOlympicVenue' || /^vgp/.test(o.name || '')) {
          if (!was.has(o)) was.set(o, o.visible);
          o.visible = false;
        }
      }
    }

    /** Hide the jumping world and put up the slope. */
    W.enter = (slope) => {
      if (current) W.leave();
      vgp.venue?.leave?.();
      saved = { visible: new Map(), fog: scene.fog?.density, fov: camera.fov, near: camera.near, far: camera.far, sun: null };
      const sun = world.getObjectByName('sun');
      if (sun) saved.sun = { pos: sun.position.clone(), target: sun.target.position.clone() };
      saved.light = grabLight();
      hideJumping();
      scene.add(slope.group);
      current = slope;
      W.active = true;
      W.setFog(slope.fog);
      setLight(slope.light);
      camera.near = 0.1;
      camera.updateProjectionMatrix();
      vgp.ui()?.classList.add('vgp-alp');
    };
    W.setFog = (density) => {
      if (density == null) density = 0.0009;
      if (scene.fog && 'density' in scene.fog) scene.fog.density = density;
    };
    /** Another slope in place of the one up (a new course while the alpine world stays). */
    W.swap = (slope) => {
      if (!current) return;
      if (slope.group.parent !== scene) scene.add(slope.group);
      current = slope;
      W.setFog(slope.fog);
      setLight(slope.light);
    };
    // the game's own light, kept on the way in and given back on the way out
    function grabLight() {
      const sun = world.getObjectByName('sun'), hemi = world.getObjectByName('hemi'), sky = world.getObjectByName('sky');
      const u = sky?.material?.uniforms;
      const c = (v) => (v?.clone ? v.clone() : v);
      return {
        sunColor: sun && c(sun.color), sunInt: sun?.intensity,
        hemiSky: hemi && c(hemi.color), hemiGround: hemi && c(hemi.groundColor), hemiInt: hemi?.intensity,
        uni: u ? Object.fromEntries(['uTop', 'uMid', 'uHorizon', 'uSunDir', 'uSunColor'].filter((k) => u[k]).map((k) => [k, c(u[k].value)])) : null,
        fog: scene.fog && c(scene.fog.color),
        bg: scene.background?.isColor ? c(scene.background) : null,
      };
    }
    function setLight(p) {
      const sun = world.getObjectByName('sun'), hemi = world.getObjectByName('hemi'), sky = world.getObjectByName('sky');
      const u = sky?.material?.uniforms;
      const g = saved?.light;
      if (!g) return;
      const set = (col, hex) => col && hex && (typeof hex === 'string' ? col.set(hex) : col.copy(hex));
      if (sun) {
        set(sun.color, p ? p.sunColor : g.sunColor);
        sun.intensity = p ? p.sunInt : g.sunInt;
      }
      if (hemi) {
        set(hemi.color, p ? p.hemiSky : g.hemiSky);
        set(hemi.groundColor, p ? p.hemiGround : g.hemiGround);
        hemi.intensity = p ? p.hemiInt : g.hemiInt;
      }
      if (u && g.uni) {
        for (const [k, v] of Object.entries(g.uni)) if (u[k]?.value?.copy && v?.copy) u[k].value.copy(v);
        if (p) {
          set(u.uTop?.value, p.top);
          set(u.uMid?.value, p.mid);
          set(u.uHorizon?.value, p.horizon);
          set(u.uSunColor?.value, p.sunColor);
          if (u.uSunDir?.value?.set) u.uSunDir.value.set(p.dir[0], p.dir[1], p.dir[2]).normalize();
        }
      }
      if (scene.fog) set(scene.fog.color, p ? p.fog : g.fog);
      if (scene.background?.isColor) set(scene.background, p ? p.bg : g.bg);
      lightDir = p ? p.dir : null;
    }
    let lightDir = null;
    /** Take the slope away and give the jumping world back, as it was. */
    W.leave = () => {
      if (!current) return;
      current.dispose();
      current = null;
      W.active = false;
      for (const [o, v] of saved.visible) o.visible = v;
      if (scene.fog && saved.fog != null) scene.fog.density = saved.fog;
      camera.fov = saved.fov;
      camera.near = saved.near;
      camera.far = saved.far;
      camera.updateProjectionMatrix();
      setLight(null);
      const sun = world.getObjectByName('sun');
      if (sun && saved.sun) {
        sun.position.copy(saved.sun.pos);
        sun.target.position.copy(saved.sun.target);
        sun.target.updateMatrixWorld();
      }
      saved = null;
      vgp.ui()?.classList.remove('vgp-alp');
    };
    // the jumping world rebuilt while the slope is up (vgp.hills.set): hide its new children too
    vgp.on('hill', () => {
      if (current && saved) hideJumping();
    });

    /** The sun's shadow follows the skier (the game aims it at the jumper otherwise). Call every frame. */
    W.sunOn = (x, y, z) => {
      const sun = world.getObjectByName('sun');
      if (!sun || !saved?.sun) return;
      // a point of the course's frame: into the world
      const h = current?.course?.hill;
      if (bentHill(h)) {
        h.warp(x, z, wv);
        x = wv[0];
        z = wv[1];
      }
      const d = lightDir ? new Vector3(lightDir[0], lightDir[1], lightDir[2]).normalize().multiplyScalar(120) : saved.sun.pos.clone().sub(saved.sun.target).normalize().multiplyScalar(120);
      sun.position.set(x + d.x, y + d.y, z + d.z);
      sun.target.position.set(x, y, z);
      sun.target.updateMatrixWorld();
    };
  });
})();
