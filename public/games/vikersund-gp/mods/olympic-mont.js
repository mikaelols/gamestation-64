// Chamonix 1924 in Vikersund GP's Olympic mode: Le Mont dressed as it was, and the sets of the stadium (vikersund-gp/
// CHAMONIX.md, section 8).
//
//   vgp.mont.dress(o)        dress the hill (olympic-venue.js calls it for era 1924): a wooden in-run on a trestle, the
//                            judges' tower, hemp ropes on stakes and the crowd standing behind them with skis in the
//                            snow, the nations' flags on wooden poles round the outrun, fir twigs along the landing
//                            slope every 5 m with boards at 40 and 50, men with a measuring pole, the village and the
//                            Mont Blanc range. o = { games, group, restore, kit } -> { site }
//   vgp.mont.ceremonySet(o)  the stadium's infield for the medal ceremony, the jumping world hidden meanwhile: the
//                            table with the tricolour and three cases, the flagpole, the band, the crowd behind the
//                            barriers, Coubertin and the official. o = { podium, kit, figure, sx } -> the venue's set
//   vgp.mont.stadium(o)      the same infield at dusk with nobody on it, for the finale's fireworks
//   vgp.mont.shots()         places for the opening's establishing shot (olympic-1924.js), or {} for its own
//
// Everything is built from plain boxes merged into a few meshes (stand-ins), or, when assets/models/chamonix-1924.vgm
// is there (written by vikersund-gp/models/, CHAMONIX.md 10.1), from its parts. `?models=0` keeps the stand-ins.
// The people who move (Coubertin, the official at the pole) are jointed from the file's parts when it has them, the venue's
// box figures when not.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const useModels = new URLSearchParams(location.search).get('models') !== '0';
  const FILE = './assets/models/chamonix-1924.vgm';
  const parts = {};
  let meta = {};
  let loading = null;
  /** Read the model file once; resolves whether it is there or not. */
  function models() {
    if (loading) return loading;
    loading = (async () => {
      if (!useModels || !vgp.modelFile) return;
      try {
        const file = await vgp.modelFile.load(FILE);
        Object.assign(parts, file.parts || {});
        meta = file.meta?.cham24 || file.meta || {};
      } catch (err) {
        // a missing file is answered with the page itself: not a model file. Quietly keep the stand-ins.
        if (!/not a model file|404/.test(String(err?.message))) console.warn('[vgp] chamonix-1924.vgm could not be read, stand-ins instead', err);
      }
    })();
    return loading;
  }
  const P = (name) => parts[name] || null;

  // ---------- colours ----------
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

  // a little random that is the same every time (the crowd stands where it stood)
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

  // ---------- many boxes in one mesh ----------
  const FACES = [
    [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], 0.95], // +x
    [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], 0.6], // -x
    [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], 0.8], // +z
    [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0], 0.72], // -z
    [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0], 1], // top
    [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], 0.5], // bottom
  ];
  function batch() {
    const pos = [];
    const col = [];
    const idx = [];
    /** A box w x h x d, its middle at (x, y, z), tilted by `tilt` about z and then turned by `yaw` about y. */
    function box(x, y, z, w, h, d, hex, yaw = 0, tilt = 0) {
      const c = lin(hex);
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      for (const [a, b, cc, dd, shade] of FACES) {
        const n = pos.length / 3;
        for (const v of [a, b, cc, dd]) {
          const lx = (v[0] - 0.5) * w;
          const ly = (v[1] - 0.5) * h;
          const lz = (v[2] - 0.5) * d;
          const tx = lx * ct - ly * st;
          const ty = lx * st + ly * ct;
          pos.push(x + tx * cy + lz * sy, y + ty, z - tx * sy + lz * cy);
          col.push(c[0] * shade, c[1] * shade, c[2] * shade);
        }
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    }
    /** A box placed in the frame of something at (ox, oy, oz) turned by `yaw`: (lx, ly, lz) in that frame. */
    function at(ox, oy, oz, yaw, lx, ly, lz, w, h, d, hex, tilt = 0) {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      box(ox + lx * c + lz * s, oy + ly, oz - lx * s + lz * c, w, h, d, hex, yaw, tilt);
    }
    /** A box from point a to point b, `t` thick (a beam, a rope, a plank). */
    function beam(a, b, t, hex, h = t) {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const dz = b[2] - a[2];
      const flat = Math.hypot(dx, dz);
      const len = Math.hypot(flat, dy);
      box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, len, h, t, hex, Math.atan2(-dz, dx), Math.atan2(dy, flat));
    }
    /** A part of the model file, its foot at (x, y, z), turned by yaw, scaled by k, its zones tinted. */
    function part(p, x, y, z, yaw = 0, k = 1, paint = WHITE, second = WHITE, tilt = 0) {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const n0 = pos.length / 3;
      const n = p.position.length / 3;
      for (let i = 0; i < n; i++) {
        const px = p.position[i * 3] * k;
        const py = p.position[i * 3 + 1] * k;
        const lz = p.position[i * 3 + 2] * k;
        const lx = px * ct - py * st;
        const ly = px * st + py * ct;
        pos.push(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
        const zn = p.zone ? p.zone[i] : 1;
        const t = zn === 0 ? paint : zn === 2 ? second : WHITE;
        // the files carry no light: shade by the normal as the boxes are (lit from above and the front)
        let shade = 1;
        if (p.normal) {
          const nx = p.normal[i * 3] * c + p.normal[i * 3 + 2] * s;
          const ny = p.normal[i * 3 + 1];
          shade = 0.62 + 0.25 * Math.max(0, ny) + 0.15 * Math.max(0, nx);
        }
        for (let a = 0; a < 3; a++) col.push(p.colour[i * 3 + a] * t[a] * shade);
      }
      for (let i = 0; i < p.index.length; i++) idx.push(p.index[i] + n0);
    }
    function mesh(kit, name, opts = {}) {
      if (!idx.length) return null;
      const m = new kit.Mesh(kit.geometry(pos, null, idx, col), new kit.Basic({ color: '#ffffff', vertexColors: true, ...opts }));
      m.name = name;
      return m;
    }
    return { box, at, beam, part, mesh, get size() { return pos.length / 3; } };
  }

  /** A part turned into a mesh of its own (for the people who move). */
  function partMesh(kit, p, name, paint, second) {
    const b = batch();
    b.part(p, 0, 0, 0, 0, 1, paint, second);
    return b.mesh(kit, name);
  }
  /** The same part for the other side of the body: z turned round. */
  function mirrorZ(p) {
    const flip = (src) => {
      if (!src) return src;
      const out = Float32Array.from(src);
      for (let i = 2; i < out.length; i += 3) out[i] = -out[i];
      return out;
    };
    const index = Array.from(p.index);
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    return { ...p, position: flip(p.position), normal: flip(p.normal), index };
  }
  /**
   * Coubertin or the official from the model file's parts, jointed as the venue's box figures are: { group, armL,
   * armR, legL, legR, hand } (arms and legs turn about z at the shoulder and the hip; `hand` is where a held thing goes
   * in the right arm's frame). Null if the file does not have them.
   */
  function modelFigure(kit, who) {
    const M = meta;
    const group = new kit.Group();
    const add = (parent, mesh, at = [0, 0, 0]) => {
      if (!mesh) return null;
      mesh.position.set(...at);
      parent.add(mesh);
      return mesh;
    };
    if (who === 'coubertin') {
      const body = P('coubertin24');
      const arm = P('coubertinArm24');
      const fore = P('coubertinForearm24');
      const leg = P('coubertinLeg24');
      const c = M.coubertin;
      if (!body || !arm || !fore || !leg || !c) return null;
      add(group, partMesh(kit, body, 'coubertin24'));
      const legs = c.hips.map((hip, i) => {
        const g = new kit.Group();
        g.position.set(...hip);
        add(g, partMesh(kit, i ? mirrorZ(leg) : leg, 'leg24'));
        group.add(g);
        return g;
      });
      const arms = [1, -1].map((side) => {
        const g = new kit.Group();
        g.position.set(c.shoulder[0], c.shoulder[1], c.shoulder[2] * side);
        add(g, partMesh(kit, side > 0 ? arm : mirrorZ(arm), 'arm24'));
        const elbow = new kit.Group();
        elbow.position.set(0, -c.upperArm, 0);
        elbow.rotation.z = 0.15; // a little bent
        add(elbow, partMesh(kit, side > 0 ? fore : mirrorZ(fore), 'forearm24'));
        g.add(elbow);
        group.add(g);
        return { g, elbow };
      });
      const hat = P('coubertinHat24');
      if (hat && c.hatInHand) {
        const h = partMesh(kit, hat, 'hat24');
        h.position.set(...c.hatInHand.at);
        h.rotation.z = (c.hatInHand.turn * Math.PI) / 180;
        group.add(h);
      }
      // the grip, in the upper arm's frame with the elbow a little bent
      const e = 0.15;
      const [gx, gy] = c.grip;
      const hand = [gx * Math.cos(e) - gy * Math.sin(e), -c.upperArm + gx * Math.sin(e) + gy * Math.cos(e), 0];
      return { group, armR: arms[0].g, armL: arms[1].g, legR: legs[0], legL: legs[1], hand, model: true };
    }
    if (who === 'official') {
      const body = P('official24');
      const arm = P('officialArm24');
      const o = M.official;
      if (!body || !arm || !o) return null;
      add(group, partMesh(kit, body, 'official24'));
      const arms = o.shoulders.map((sh, i) => {
        const g = new kit.Group();
        g.position.set(...sh);
        add(g, partMesh(kit, i ? mirrorZ(arm) : arm, 'arm24'));
        group.add(g);
        return g;
      });
      const leg = new kit.Group(); // he has no legs of his own to swing: the coat comes down to the shoes
      return { group, armR: arms[0], armL: arms[1], legL: leg, legR: leg, hand: o.hand, model: true };
    }
    return null;
  }

  // ---------- people of 1924, as boxes ----------
  const COATS = ['#2b2b30', '#3d3328', '#4a4440', '#1f2a3a', '#5a4a3a', '#3a3a3a', '#6b5a48', '#262b33', '#7a6a58', '#433a52'];
  const HATS = ['#1c1c1c', '#3a3029', '#5b5b5b', '#2e2a26', '#8a7a64', '#c8c2b6', '#6a2a24'];
  const SKIN = '#e3b48f';
  /** A standing figure into a batch: feet at (x, y, z), looking along yaw (0 = +x). */
  function person(b, x, y, z, yaw, look) {
    const k = look.h || 1;
    const A = (lx, ly, lz, w, h, d, c, tilt) => b.at(x, y, z, yaw, lx * k, ly * k, lz * k, w * k, h * k, d * k, c, tilt);
    A(0, 0.42, -0.1, 0.18, 0.84, 0.17, look.legs || '#2a2622');
    A(0, 0.42, 0.1, 0.18, 0.84, 0.17, look.legs || '#2a2622');
    A(0.03, 0.04, -0.1, 0.28, 0.09, 0.17, '#141414');
    A(0.03, 0.04, 0.1, 0.28, 0.09, 0.17, '#141414');
    A(0, 1.18, 0, 0.3, 0.66, 0.48, look.coat);
    if (look.long) A(0, 0.72, 0, 0.34, 0.44, 0.5, look.coat);
    if (look.collar) A(0, 1.48, 0, 0.32, 0.08, 0.44, look.collar);
    if (look.up) {
      A(0, 1.78, -0.3, 0.13, 0.62, 0.13, look.coat, 0.15);
      A(0, 1.78, 0.3, 0.13, 0.62, 0.13, look.coat, -0.1);
    } else {
      A(0, 1.17, -0.3, 0.13, 0.6, 0.13, look.coat);
      A(0, 1.17, 0.3, 0.13, 0.6, 0.13, look.coat);
    }
    A(0, 1.64, 0, 0.23, 0.26, 0.23, look.skin || SKIN);
    if (look.hat) {
      A(0, 1.79, 0, 0.32, 0.04, 0.32, look.hat); // the brim
      A(0, 1.85, 0, 0.22, 0.12, 0.22, look.hat);
    } else if (look.cap) {
      A(0.02, 1.8, 0, 0.27, 0.09, 0.27, look.cap);
      A(0.16, 1.77, 0, 0.12, 0.03, 0.24, look.cap);
    } else if (look.knit) A(0, 1.8, 0, 0.25, 0.14, 0.25, look.knit);
  }
  /** One of the crowd, random but the same every time: a part of the file when it has one. */
  function onlooker(b, r, x, y, z, yaw, up = false) {
    const kinds = ['a', 'b', 'c', 'd'];
    const kind = kinds[Math.floor(r() * 4)];
    const coat = lin(COATS[Math.floor(r() * COATS.length)]);
    const hat = lin(HATS[Math.floor(r() * HATS.length)]);
    const model = P(`spectator24${kind}${up ? 'Up' : ''}`) || P(`spectator24${kind}`);
    if (model) {
      b.part(model, x, y, z, yaw, 0.95 + r() * 0.1, coat, hat);
      return;
    }
    const c = COATS[Math.floor(r() * COATS.length)];
    const h = HATS[Math.floor(r() * HATS.length)];
    const which = r();
    person(b, x, y, z, yaw, {
      coat: c,
      legs: r() < 0.5 ? '#2a2622' : c,
      long: r() < 0.6,
      collar: r() < 0.25 ? '#6b5440' : null,
      hat: which < 0.45 ? h : null,
      cap: which >= 0.45 && which < 0.8 ? h : null,
      knit: which >= 0.8 ? (r() < 0.5 ? '#e8e4da' : '#9a2a22') : null,
      h: kind === 'd' ? 0.74 : 0.92 + r() * 0.12,
      up,
    });
  }
  function skisInSnow(b, x, y, z, yaw) {
    const m = P('skisInSnow24');
    if (m) return b.part(m, x, y, z, yaw);
    b.at(x, y, z, yaw, 0, 1.15, -0.06, 0.08, 2.3, 0.04, '#8a6a44', 0.05);
    b.at(x, y, z, yaw, 0, 1.15, 0.06, 0.08, 2.3, 0.04, '#7e5f3c', -0.04);
    b.at(x, y, z, yaw, 0.3, 0.7, -0.2, 0.03, 1.4, 0.03, '#5b4028', 0.12);
    b.at(x, y, z, yaw, 0.3, 0.7, 0.2, 0.03, 1.4, 0.03, '#5b4028', -0.12);
  }

  // ---------- painted pictures ----------
  /** The Mont Blanc range from the valley: needles on the left, the dome, the Bossons glacier coming down. */
  function paintMassif() {
    const W = 2048;
    const H = 640;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext('2d');
    const r = rng(1924);
    // a ridge as points [x 0..1, height 0..1]
    const ridge = (pts, fill, snow) => {
      c.beginPath();
      c.moveTo(0, H);
      for (const [x, y] of pts) c.lineTo(x * W, H - y * H);
      c.lineTo(W, H);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      if (!snow) return;
      // snow on the upper slopes, granite showing in streaks where it is steep
      c.save();
      c.clip();
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        if (y1 <= y0) continue; // the light is from the right: only the flanks that rise to the right are in shade
        c.fillStyle = snow;
        c.beginPath();
        c.moveTo(x0 * W, H - y0 * H);
        c.lineTo(x1 * W, H - y1 * H);
        c.lineTo(x1 * W, H - (y1 - 0.12 - r() * 0.1) * H);
        c.lineTo(x0 * W, H - (y0 - 0.15 - r() * 0.1) * H);
        c.fill();
      }
      c.restore();
    };
    // the far range, pale
    ridge([[0, 0.32], [0.08, 0.4], [0.16, 0.36], [0.3, 0.46], [0.42, 0.4], [0.55, 0.5], [0.7, 0.42], [0.82, 0.48], [1, 0.36]], '#c9d3df', 'rgba(150,165,185,0.35)');
    // the needles (the Aiguilles), sharp and dark
    const needles = [[0, 0.22]];
    let x = 0.02;
    while (x < 0.46) {
      const top = 0.5 + r() * 0.32 + (x > 0.3 && x < 0.38 ? 0.12 : 0); // the Aiguille du Midi the highest
      needles.push([x, 0.3 + r() * 0.08], [x + 0.012, top], [x + 0.026, top - 0.05 - r() * 0.1], [x + 0.034, 0.3 + r() * 0.1]);
      x += 0.04 + r() * 0.025;
    }
    needles.push([0.5, 0.42]);
    // the Dôme du Goûter and the broad dome of Mont Blanc, then down to the right
    const dome = [[0.5, 0.42], [0.56, 0.58], [0.6, 0.62], [0.64, 0.7], [0.68, 0.82], [0.72, 0.9], [0.76, 0.91], [0.8, 0.86], [0.86, 0.7], [0.92, 0.55], [1, 0.4]];
    ridge([...needles, [0.54, 0.3], [1, 0.2]], '#8e94a0', 'rgba(52,58,70,0.6)'); // granite: too steep for snow to hold
    ridge([[0, 0.18], [0.46, 0.3], ...dome], '#eef2f6', 'rgba(150,165,190,0.5)'); // the snow of the dome
    // the Bossons glacier: a broken white tongue down the middle of the dome's face
    c.fillStyle = '#eef3f8';
    c.beginPath();
    c.moveTo(0.69 * W, H - 0.72 * H);
    c.bezierCurveTo(0.67 * W, H - 0.5 * H, 0.66 * W, H - 0.3 * H, 0.63 * W, H);
    c.lineTo(0.68 * W, H);
    c.bezierCurveTo(0.7 * W, H - 0.3 * H, 0.72 * W, H - 0.5 * H, 0.74 * W, H - 0.74 * H);
    c.fill();
    c.strokeStyle = 'rgba(120,140,165,0.6)';
    c.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const y = H - (0.7 - t * 0.7) * H;
      c.beginPath();
      c.moveTo((0.67 - t * 0.04) * W, y);
      c.lineTo((0.73 - t * 0.05) * W, y + 3 + r() * 6);
      c.stroke();
    }
    // forest at the foot
    c.fillStyle = '#26332c';
    c.beginPath();
    c.moveTo(0, H);
    for (let i = 0; i <= 120; i++) c.lineTo((i / 120) * W, H - (0.1 + 0.05 * Math.sin(i * 0.4) + r() * 0.05) * H);
    c.lineTo(W, H);
    c.fill();
    return canvas;
  }
  function paintNumber(n) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 96;
    const c = canvas.getContext('2d');
    c.fillStyle = '#efe9da';
    c.fillRect(0, 0, 128, 96);
    c.strokeStyle = '#2a2420';
    c.lineWidth = 6;
    c.strokeRect(3, 3, 122, 90);
    c.fillStyle = '#1a1612';
    c.font = 'bold 66px Georgia, "Times New Roman", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), 64, 52);
    return canvas;
  }
  function paintTricolour() {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    const c = canvas.getContext('2d');
    ['#0055a4', '#ffffff', '#ef4135'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(i * 32, 0, 32, 64);
    });
    return canvas;
  }

  // ---------- the scene ----------

  vgp.ready((game) => {
    const { scene, hill } = game;
    const cfg = () => game.config.hill;
    const X = (d) => hill.xAtHillDistance(d);
    let dressed = null; // { o, group, built: [] }

    function flagMesh(kit, code, w = 1.5, h = 1) {
      const canvas = code === 'FRA' ? paintTricolour() : vgp.nations?.flag(code, 1924, 128);
      if (!canvas) return null;
      return new kit.Mesh(kit.plane(w, h), new kit.Basic({ map: kit.texture(canvas), side: 2 }));
    }
    function hideNamed(root, names, restore) {
      root?.traverse((m) => {
        if (!names.has(m.name) || !m.visible) return;
        m.visible = false;
        restore.push(() => (m.visible = true));
      });
    }

    /** Le Mont: built into the group the venue gives, taken away with it. */
    function dress(o) {
      const { group, restore, kit } = o;
      const world = scene.getObjectByName('world');
      // what was not there in 1924: advertising, the wind nets, the start house, lamps and the modern town
      hideNamed(world, new Set(['banners', 'windNet', 'rocks', 'lamps', 'lampHalos', 'windows', 'structures', 'cars', 'halls', 'streets', 'valleyWindows', 'valleyBuildings', 'valleyDecals', 'windBarrier', 'windBarrierInner', 'buildingWall', 'buildingBack', 'buildingEnds', 'buildingPanels', 'canopy', 'canopyFins', 'roof', 'startWindows', 'startBar', 'railing', 'railPosts', 'topRail', 'barrierPosts', 'kerbStripe', 'fenceL', 'fenceR', 'fencePosts', 'distanceBoards', 'markings', 'crowd']), restore);
      // the start light's two lamps beside the gate (the game's unnamed spheres in the in-run)
      for (const m of scene.getObjectByName('inrun')?.children || []) {
        if (!m.isMesh || m.name || m.geometry?.type !== 'SphereGeometry' || !m.visible) continue;
        m.visible = false;
        restore.push(() => (m.visible = true));
      }
      // and the camera drone over the course
      hideNamed(scene.getObjectByName('course'), new Set(['uav-bodies', 'uav-rotors', 'uav-discs', 'uav-lights']), restore);
      const own = new kit.Group();
      own.name = 'vgpMont';
      group.add(own);
      dressed = { o, group: own };
      restore.push(() => {
        if (dressed?.group === own) dressed = null;
      });
      build();
      // the model file may come in later: then the hill is built again from its parts
      models().then(() => {
        if (dressed?.group === own && Object.keys(parts).length) build();
      });
      const site = X(cfg().U + 22);
      return { site };
    }

    function build() {
      const { o, group } = dressed;
      const { kit } = o;
      for (const m of [...group.children]) {
        group.remove(m);
        m.geometry?.dispose();
        m.material?.map?.dispose();
        m.material?.dispose();
      }
      const ground = kit.groundAt;
      const C = cfg();
      const hw = (x) => hill.halfWidthAt(x);
      const b = batch(); // timber, people, ropes
      const r = rng(24);
      const v = game.jumper.pos.clone();
      const inrun = (s) => (hill.inrunPoint(s, v), [v.x, v.y]);

      // ---- the in-run: plank side walls all the way up, a timber trestle under the table ----
      const wall = P('plankWall24');
      for (let s = 0; s < hill.gateS + 6; s += 4) {
        const [x0, y0] = inrun(s);
        const [x1, y1] = inrun(Math.min(s + 4, hill.gateS + 6));
        for (const side of [-1, 1]) {
          const z = side * 2.9;
          if (wall) {
            // (its boards are on the -z side of the post: turned round on the left, so they face the track)
            const tilt = Math.atan2(y0 - y1, x0 - x1);
            const len = Math.hypot(x0 - x1, y0 - y1) / 4;
            b.part(wall, (x0 + x1) / 2, (y0 + y1) / 2 - 0.1, z, side > 0 ? 0 : Math.PI, 1, WHITE, WHITE, side > 0 ? tilt : -tilt);
            void len;
            continue;
          }
          b.beam([x0, y0 + 0.35, z], [x1, y1 + 0.35, z], 0.08, '#8a6a44', 0.6);
          if (s % 8 === 0) b.box(x0, y0 + 0.1, z + side * 0.06, 0.12, 1.1, 0.12, '#5b4028');
        }
      }
      const trestle = P('trestle24');
      for (let s = 0; s <= 24; s += 4) {
        const [x, y] = inrun(s);
        const foot = Math.min(ground(x, -2.6), ground(x, 2.6));
        const h = y - foot;
        if (h < 0.4) continue;
        if (trestle) {
          b.part(trestle, x, foot, 0, 0, Math.max(0.5, h / 3)); // modelled 3 m high: scaled to the height under the table
          continue;
        }
        for (const z of [-2.6, 2.6]) b.box(x, foot + h / 2, z, 0.3, h, 0.3, '#6b4c2e');
        for (let k = 1.2; k < h - 0.3; k += 2.4) {
          b.box(x, foot + k, 0, 0.18, 0.18, 5.4, '#7a5836');
          b.beam([x, foot + k, -2.6], [x, Math.min(y - 0.3, foot + k + 2.2), 2.6], 0.12, '#7a5836');
        }
      }

      // ---- the judges' tower at about 45 m, beside the landing slope (where the opening's shot looks) ----
      const xj = X(C.K * 0.63);
      const zj = -(hw(xj) + 9);
      const gj = ground(xj, zj);
      const S = 1.6;
      const tower = P('judgeTower24');
      const yaw = -Math.PI / 2; // open to the slope (+z)
      if (tower) b.part(tower, xj, gj, zj, yaw, S);
      else {
        for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) b.box(xj + dx * S, gj + 4 * S, zj + dz * S, 0.25 * S, 8 * S, 0.25 * S, '#5e4329');
        for (const fy of [2.7, 5.4]) {
          b.box(xj, gj + fy * S, zj, 3.3 * S, 0.15 * S, 3.3 * S, '#8a6a44');
          b.box(xj, gj + (fy + 0.55) * S, zj + 1.6 * S, 3.3 * S, 0.08 * S, 0.08 * S, '#5e4329'); // the rail at the front
          b.box(xj, gj + (fy - 1) * S, zj - 1.6 * S, 3.3 * S, 2 * S, 0.06 * S, '#7a5836'); // planks at the back
        }
        for (const side of [-1, 1]) b.box(xj + side * 0.95 * S, gj + 8.35 * S, zj, 2.1 * S, 0.12 * S, 3.8 * S, '#3a2a1c', 0, side * 0.5);
        for (const side of [-1, 1]) b.box(xj + side * 0.95 * S, gj + 8.45 * S, zj, 2.1 * S, 0.05 * S, 3.8 * S, '#f4f6f8', 0, side * 0.5); // snow on the roof
        b.beam([xj + 2.4 * S, gj, zj + 0.6 * S], [xj + 1.6 * S, gj + 5.4 * S, zj + 0.6 * S], 0.12 * S, '#5e4329', 0.5 * S); // the ladder
      }
      const judge = P('judge24');
      for (let i = 0; i < 3; i++) {
        const jx = xj + (i - 1) * 0.95 * S;
        const jy = gj + (tower ? meta.tower?.floors?.[2] ?? 5.2 : 5.48) * S;
        if (judge) b.part(judge, jx, jy, zj + 0.6 * S, yaw, 1, lin('#2b2b30'), lin('#1c1c1c'));
        else person(b, jx, jy, zj + 0.6 * S, yaw, { coat: ['#2b2b30', '#3d3328', '#1f2a3a'][i], long: true, hat: '#1c1c1c' });
      }

      // ---- ropes on stakes along both edges and round the outrun; the crowd behind them ----
      const stake = P('ropeStake24');
      const dEnd = Math.min(C.end - 12, C.U + 75);
      const rope = { '-1': [], 1: [] };
      for (let d = 6; d <= dEnd; d += 2.5) {
        const x = X(d);
        for (const side of [-1, 1]) {
          const z = side * (hw(x) + 3);
          const y = ground(x, z);
          if (stake) b.part(stake, x, y, z);
          else b.box(x, y + 0.6, z, 0.1, 1.2, 0.1, '#6b4c2e');
          rope[side].push([x, y + 1.05, z]);
        }
      }
      for (const side of [-1, 1]) {
        const line = rope[side];
        for (let i = 1; i < line.length; i++) b.beam(line[i - 1], line[i], 0.035, '#b8a27c');
      }
      // across the end of the outrun
      const xe = X(dEnd);
      const zEnd = hw(xe) + 3;
      for (let z = -zEnd; z < zEnd; z += 4) {
        const y0 = ground(xe, z) + 1.05;
        const y1 = ground(xe, z + 4) + 1.05;
        b.beam([xe, y0, z], [xe, y1, Math.min(zEnd, z + 4)], 0.035, '#b8a27c');
        b.box(xe, y0 - 0.45, z, 0.1, 1.2, 0.1, '#6b4c2e');
      }
      // the crowd: thin up the slope, thicker at the outrun, skis and poles stuck in the snow among them
      let people = 0;
      for (let d = 22; d <= dEnd; d += 1.6) {
        const x = X(d);
        const rows = d < C.K * 0.8 ? 1 : d < C.U ? 2 : 4;
        for (const side of [-1, 1]) {
          for (let row = 0; row < rows; row++) {
            if (r() < (d < C.K ? 0.45 : 0.15)) continue;
            const z = side * (hw(x) + 4.2 + row * 1.1 + r() * 0.6);
            const px = x + (r() - 0.5) * 2;
            const y = ground(px, z);
            if (r() < 0.07) skisInSnow(b, px, y, z + side * 0.6, -side * Math.PI / 2 + (r() - 0.5));
            else {
              onlooker(b, r, px, y, z, side > 0 ? Math.PI / 2 : -Math.PI / 2, r() < 0.08); // facing the slope
              people++;
            }
          }
        }
      }
      for (let z = -zEnd + 1; z < zEnd - 1; z += 0.9) {
        for (let row = 0; row < 4; row++) {
          if (r() < 0.2) continue;
          const px = xe + 1.4 + row * 1.1 + r() * 0.5;
          onlooker(b, r, px, ground(px, z), z + (r() - 0.5) * 0.4, Math.PI, r() < 0.1); // facing up the hill
          people++;
        }
      }

      // ---- fir twigs every 5 m along both edges, boards at 40 and 50, men with a measuring pole ----
      for (let d = 10; d <= C.HS + 5; d += 5) {
        const x = X(d);
        for (const side of [-1, 1]) {
          const z = side * (hw(x) - 0.6);
          const y = ground(x, z);
          b.box(x, y + 0.35, z, 0.08, 0.7, 0.08, '#3a2a1c');
          b.box(x, y + 0.55, z, 0.32, 0.5, 0.32, '#1f3a26', 0.7);
          b.box(x, y + 0.45, z, 0.4, 0.3, 0.4, '#234a2d', 0.2);
        }
      }
      const boards = [];
      for (const d of [40, 50]) {
        const x = X(d);
        for (const side of [-1, 1]) {
          const z = side * (hw(x) + 1.2);
          const y = ground(x, z);
          b.box(x, y + 0.75, z, 0.08, 1.5, 0.08, '#5e4329');
          const face = new kit.Mesh(kit.plane(1.1, 0.8), new kit.Basic({ map: kit.texture(paintNumber(d)), side: 2 }));
          face.position.set(x, y + 1.7, z);
          face.rotation.y = side > 0 ? -Math.PI / 2 + 0.6 : Math.PI / 2 - 0.6; // turned up the hill, to the jumper
          group.add(face);
          boards.push(face);
        }
      }
      const measurer = P('measurer24');
      for (const [d, side] of [[36, 1], [44, -1], [51, 1], [57, -1]]) {
        const x = X(d);
        const z = side * (hw(x) + 0.8);
        const y = ground(x, z);
        const yawM = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (measurer) b.part(measurer, x, y, z, yawM, 1, lin('#3d3328'));
        else {
          person(b, x, y, z, yawM, { coat: '#3d3328', long: true, cap: '#2a2a2a' });
          b.beam([x - 1.3, y + 2.6, z - side * 0.2], [x + 1, y + 0.1, z - side * 0.25], 0.05, '#c9b48a');
        }
      }

      // ---- the nations' flags of 1924 on wooden poles round the outrun, in bunches; the tricolour on the tower ----
      const field = new Set((vgp.cham24?.FIELD || []).map((j) => j.nation));
      field.add('FRA');
      const player = vgp.olympics?.state?.nation;
      if (player) field.add(player);
      const codes = [...field];
      const pole = P('flagPole24');
      const spots = [];
      const xa = X(C.U - 8);
      const xb = X(dEnd - 4);
      for (let i = 0; i < codes.length; i++) {
        const bunch = Math.floor(i / 3);
        const side = bunch % 2 ? 1 : -1;
        const t = Math.floor(bunch / 2) / Math.max(1, Math.ceil(codes.length / 6) - 1);
        const x = xa + (xb - xa) * t + (i % 3) * 2.6;
        const z = side * (hw(x) + 3.6 + (i % 3) * 0.4);
        spots.push([codes[i], x, ground(x, z), z]);
      }
      spots.push(['FRA', xj, gj + 8.6 * S, zj]);
      for (const [code, x, y, z] of spots) {
        const tall = 6;
        if (pole) b.part(pole, x, y, z);
        else {
          b.box(x, y + tall / 2, z, 0.12, tall, 0.12, '#7a5836');
          b.box(x, y + tall + 0.08, z, 0.18, 0.16, 0.18, '#c9a227');
        }
        const f = flagMesh(kit, code);
        if (!f) continue;
        f.position.set(x + 0.8, y + tall - 0.6, z);
        f.userData.sway = Math.random() * 6;
        group.add(f);
      }

      // ---- the village down the valley, and the range over everything ----
      const village = P('village24');
      const xv = X(C.end) + 200;
      if (village) b.part(village, xv + 300, ground(xv + 300, 0), 0, -Math.PI / 2, 3);
      else {
        for (let i = 0; i < 70; i++) {
          const x = xv + r() * 520;
          const z = (r() - 0.5) * 700;
          const y = ground(x, z);
          const w = 8 + r() * 8;
          const d = 7 + r() * 6;
          const h = 6 + r() * 5;
          const yawH = (r() - 0.5) * 0.6;
          b.box(x, y + h / 2, z, w, h, d, r() < 0.5 ? '#d8cdb8' : '#b9a888', yawH);
          b.at(x, y + h, z, yawH, 0, 0.6, 0, w * 1.08, 1.2, d * 1.1, '#f2f4f6'); // snow on the roof
        }
        // Saint-Michel, its bulb spire
        const cx = xv + 160;
        const cy = ground(cx, 40);
        b.box(cx, cy + 9, 40, 30, 18, 14, '#e2d8c4');
        b.box(cx - 18, cy + 17, 40, 7, 34, 7, '#e2d8c4');
        b.box(cx - 18, cy + 37, 40, 5, 6, 5, '#4a4a52');
        b.box(cx - 18, cy + 43, 40, 1.2, 8, 1.2, '#4a4a52');
      }
      const timber = b.mesh(kit, 'mont24');
      if (timber) group.add(timber);

      const tex = kit.texture(paintMassif());
      const massif = P('massif24');
      for (const [x, face] of [[X(C.end) + 6200, -Math.PI / 2], [-5200, Math.PI / 2]]) {
        let m;
        if (massif) {
          // Two copies, drawn unlit with the light baked in their corners, front (+z) turned to the hill. Both must stay
          // inside the sky's dome (8.8 km round the camera), which hides whatever stands behind it: so they are shallow
          // (900 deep) and about 7 km out.
          const mb = batch();
          mb.part(massif, 0, 0, 0, face, 1);
          m = mb.mesh(kit, 'massif24', { fog: false });
          if (face < 0) {
            // In front of the gate, the one the player sits looking at before every jump. The game's camera there looks
            // down the in-run: the frame's top edge is only about 6 degrees over the horizon. So the range is sunk
            // until only its upper half shows (snow, ice and the needles; the forest and the lower granite are under
            // the valley floor), and that half sits between the valley floor, at about -3 degrees, and 5 degrees,
            // with a strip of sky over the summits. 11 km wide, 1.7 km high, a little over half of it showing.
            m.scale.set(6, 5.2, 11); // after the turn: x its depth, y its height, z its width
            m.position.set(7400, -1000, 0);
          } else {
            // Behind the hill: from the outrun it clears the wooded crest above the in-run, as Mont Blanc stands over
            // Le Mont (3.3 km high at 7 km, about 23 degrees), 16 km wide.
            m.scale.set(6, 10, 16);
            m.position.set(-6800, -60, 0);
          }
          m.renderOrder = -1;
          group.add(m);
          continue;
        } else {
          m = new kit.Mesh(kit.plane(7200, 1500), new kit.Basic({ map: tex, transparent: true, fog: false, depthWrite: false }));
          m.rotation.y = face;
          m.renderOrder = -1;
        }
        m.position.set(x, -260 + (massif ? 0 : 750), 0);
        group.add(m);
      }
      dressed.flags = group.children.filter((m) => m.userData.sway != null);
      dressed.count = { people, corners: b.size };
    }

    // ---------- the stadium: the infield for the medal ceremony and for the finale ----------
    const BAND = ['cornet24', 'cornet24', 'cornet24', 'horn24', 'horn24', 'horn24', 'tuba24', 'tuba24', 'cornet24', 'horn24', 'drum24', 'drum24'];
    const HORIZON = '#7d8fa6';

    /** Hide the jumping world (as the alpine events do), build the infield; unhide() gives it back. */
    function stadium({ kit, sx, night = false }) {
      const g = new kit.Group();
      g.name = 'cham24Stadium';
      const gy = kit.groundAt(sx, 0);
      g.position.set(sx, gy, 0);
      const hidden = [];
      const keep = new Set(['sky', 'hemi', 'sun', 'snowfall']);
      for (const c of scene.getObjectByName('world')?.children || []) {
        if (keep.has(c.name) || c.isLight || !c.visible) continue;
        c.visible = false;
        hidden.push(c);
      }
      for (const c of scene.children) {
        if (!c.visible || c === g) continue;
        if (c.name === 'course' || /^vgp/.test(c.name)) {
          c.visible = false;
          hidden.push(c);
        }
      }
      const b = batch();
      const r = rng(1924 + (night ? 1 : 0));
      // the snow of the infield, far out to the foot of the range
      b.box(0, -0.1, 0, 7000, 0.2, 7000, night ? '#9aa4b4' : '#eef1f5');
      // the low barriers round three sides, and the crowd behind them
      const barrier = P('barrier24');
      const line = [];
      for (let z = -21; z <= 21; z += 3) line.push([-10, z, 0]);
      for (let x = -7; x <= 8; x += 3) {
        line.push([x, -21, -Math.PI / 2]);
        line.push([x, 21, Math.PI / 2]);
      }
      for (const [x, z, yaw] of line) {
        if (barrier) b.part(barrier, x, 0, z, yaw === 0 ? Math.PI / 2 : 0);
        else {
          const along = yaw === 0;
          b.box(x, 0.5, z, along ? 0.12 : 0.12, 1, 0.12, '#5e4329');
          b.box(x + (along ? 0 : 1.5), 0.9, z + (along ? 1.5 : 0), along ? 0.08 : 3, 0.1, along ? 3 : 0.08, '#8a6a44');
          b.box(x + (along ? 0 : 1.5), 0.45, z + (along ? 1.5 : 0), along ? 0.08 : 3, 0.1, along ? 3 : 0.08, '#8a6a44');
        }
        for (let row = 0; row < 4; row++) {
          for (let k = 0; k < 3; k++) {
            if (r() < 0.12) continue;
            const out = 1 + row * 1.05 + r() * 0.4;
            const px = yaw === 0 ? x - out : x + k + r() * 0.5;
            const pz = yaw === 0 ? z + k + r() * 0.5 : z + Math.sign(z) * out;
            if (r() < 0.05) skisInSnow(b, px, 0, pz, r() * 3);
            else onlooker(b, r, px, 0, pz, yaw === 0 ? 0 : z > 0 ? Math.PI / 2 : -Math.PI / 2, night && r() < 0.3);
          }
        }
      }
      // the town between the stadium and the range
      for (let i = 0; i < 60; i++) {
        const x = -60 - r() * 700;
        const z = (r() - 0.5) * 1100;
        const w = 9 + r() * 9;
        const h = 6 + r() * 6;
        b.box(x, h / 2, z, w, h, 8 + r() * 6, r() < 0.5 ? '#d8cdb8' : '#b9a888', (r() - 0.5) * 0.5);
        b.box(x, h + 0.6, z, w * 1.05, 1.2, 9 + r() * 4, '#f2f4f6');
      }
      b.box(-160, 9, 120, 30, 18, 14, '#e2d8c4');
      b.box(-160, 20, 105, 7, 40, 7, '#e2d8c4');
      b.box(-160, 43, 105, 1.2, 8, 1.2, '#4a4a52');
      const tex = kit.texture(paintMassif());
      const massif = P('massif24');
      let backdrop;
      if (massif) {
        const mb = batch();
        mb.part(massif, 0, 0, 0, Math.PI / 2, 1); // its front (+z) to the stadium
        backdrop = mb.mesh(kit, 'massif24', { fog: false });
        backdrop.scale.set(6, 5, 12); // x its depth, y its height, z its width (as on the hill: inside the sky's dome)
        backdrop.position.set(-5200, -60, 0);
        backdrop.renderOrder = -1;
      } else {
        backdrop = new kit.Mesh(kit.plane(5200, 1300), new kit.Basic({ map: tex, transparent: true, fog: false, depthWrite: false }));
        backdrop.rotation.y = Math.PI / 2;
        backdrop.position.set(-3000, 600, 0);
        backdrop.renderOrder = -1;
      }
      if (night) backdrop.material.color?.set('#56607a');
      g.add(backdrop);
      return {
        g,
        b,
        gy,
        unhide() {
          for (const c of hidden) c.visible = true;
          hidden.length = 0;
        },
      };
    }

    /** The medal ceremony's set. Returns what the venue's ceremony works with (olympic-venue.js). */
    function ceremonySet({ o, kit, figure, sx, row }) {
      const st = stadium({ kit, sx });
      const { g, b } = st;
      // the table with the tricolour, three cases on it
      const TX = -2.1;
      const table = P('ceremonyTable24');
      if (table) b.part(table, TX, 0, 0, 0);
      else {
        b.box(TX, 0.74, 0, 0.8, 0.06, 1.8, '#6b4c2e');
        for (const [dx, dz] of [[-0.33, -0.8], [0.33, -0.8], [-0.33, 0.8], [0.33, 0.8]]) b.box(TX + dx, 0.37, dz, 0.07, 0.74, 0.07, '#5e4329');
      }
      const clothTex = kit.texture(paintTricolour());
      const cloth = new kit.Mesh(kit.plane(1.86, 0.6), new kit.Basic({ map: clothTex, side: 2 }));
      cloth.rotation.y = Math.PI / 2;
      cloth.position.set(TX + 0.42, 0.47, 0);
      g.add(cloth);
      const top = new kit.Mesh(kit.plane(1.86, 0.84), new kit.Basic({ map: clothTex, side: 2 }));
      top.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      top.position.set(TX, 0.775, 0);
      g.add(top);
      const caseColour = '#3b2418';
      const caseMesh = (parent, x, y, z) => {
        const cg = new kit.Group();
        const m = P('medalCase24');
        if (m) {
          const cb = batch();
          cb.part(m, 0, 0, 0, 0, 1.4);
          cg.add(cb.mesh(kit, 'case24'));
        } else {
          kit.part(cg, caseColour, 0.12, 0.04, 0.14, 0, 0, 0);
          kit.part(cg, '#c8a24a', 0.08, 0.012, 0.08, 0, 0.026, 0);
        }
        cg.position.set(x, y, z);
        parent.add(cg);
        return cg;
      };
      const cases = [0, 1, 2].map((i) => caseMesh(g, TX, 0.8, [0, -0.5, 0.5][i]));

      // the tall pole with the winner's flag, and the official who hoists it
      const PX = -3.4;
      const PZ = 3.6;
      const mast = P('ceremonyPole24');
      if (mast) b.part(mast, PX, 0, PZ);
      else {
        b.box(PX, 0.25, PZ, 0.7, 0.5, 0.7, '#5e4329');
        b.box(PX, 4.75, PZ, 0.16, 9, 0.16, '#a88a62');
        b.box(PX, 9.3, PZ, 0.22, 0.22, 0.22, '#c9a227');
        b.box(PX + 0.12, 4.6, PZ, 0.015, 9, 0.015, '#d8ccb0');
        b.box(PX + 0.14, 1.1, PZ, 0.08, 0.06, 0.2, '#3a2a1c'); // the cleat
      }
      const winner = o.podium[0];
      const flag = winner ? flagMesh(kit, winner.nation, 2.1, 1.4) : null;
      const poles = [null, null, null];
      if (flag) {
        flag.rotation.y = Math.PI / 2;
        flag.position.set(PX + 0.1, 1.6, PZ + 1.08);
        g.add(flag);
        poles[0] = { flag, low: 1.6, high: 8.4 };
      }
      const official = modelFigure(kit, 'official') || figure({ coat: '#2a2a30', long: true, legs: '#26262b', cap: '#3a3a3a', hair: '#5a4a3a', tall: 1 });
      official.group.position.set(PX + 0.7, 0, PZ);
      official.group.rotation.y = Math.PI; // facing the pole
      g.add(official.group);

      // the band at one side: horizon blue greatcoats, kepis, brass
      const band = [];
      const bandsman = P('bandsman24');
      BAND.forEach((kind, i) => {
        if (bandsman && P(kind)) {
          // the modelled bandsman with his instrument at his mouth or on his neck; he sways as a whole
          const one = batch();
          one.part(bandsman, 0, 0, 0, 0, 1, lin(HORIZON), lin(HORIZON));
          const at = meta.band?.[meta.band?.instruments?.[kind] || 'mouth'] || [0.118, 1.5, 0];
          one.part(P(kind), ...at);
          const group = new kit.Group();
          group.add(one.mesh(kit, 'bandsman24'));
          group.position.set(-0.6 - (i % 3) * 1.1, 0, -6.2 - Math.floor(i / 3) * 1.1);
          group.rotation.y = Math.PI / 4;
          g.add(group);
          const still = new kit.Group();
          band.push({ f: { group, armL: still, armR: still }, kind });
          return;
        }
        const f = figure({ coat: HORIZON, long: true, legs: '#5c6b80', cap: HORIZON, band: '#b3182a', glove: '#d8d0c0', tall: 0.96 });
        const bx = -0.6 - (i % 3) * 1.1;
        const bz = -6.2 - Math.floor(i / 3) * 1.1;
        f.group.position.set(bx, 0, bz);
        f.group.rotation.y = Math.PI / 4; // towards the middle and the cameras
        const brass = kind === 'drum24' ? '#c8c2b6' : '#d8b04a';
        const shape = kind === 'tuba24' ? [0.3, 0.42, 0.3] : kind === 'horn24' ? [0.26, 0.26, 0.12] : kind === 'drum24' ? [0.36, 0.3, 0.36] : [0.3, 0.07, 0.07];
        kit.part(f.group, brass, ...shape, kind === 'drum24' ? 0.25 : 0.32, kind === 'drum24' ? 0.95 : 1.48, 0);
        if (kind !== 'drum24') {
          f.armL.rotation.z = -1.1;
          f.armR.rotation.z = -1.1;
        }
        g.add(f.group);
        band.push({ f, kind });
      });

      // the three in their knitted caps (the player is the game's own jumper)
      const caps = [];
      const people = o.podium.map((p, i) => {
        if (!p || p.player) return null;
        const suit = { NOR: '#ba0c2f', USA: '#1f2f6e', SWE: '#0b4e8a', FIN: '#e9e6dc', SUI: '#b81d1d', FRA: '#1d3f8a' }[p.nation] || '#4a4440';
        const f = figure({ coat: suit, legs: '#3a3028', trim: '#e8e4da', cap: '#e8e4da', glove: '#e8e4da', tall: 0.97 + (i % 2) * 0.04 });
        f.group.position.set(0, row[i].h, row[i].z);
        g.add(f.group);
        // the cap is the figure's last box but one or two: found by colour and height
        f.group.children.forEach((m) => m.isMesh && m.position.y > 1.75 && caps.push(m));
        return f;
      });

      // Coubertin, behind the table to begin with
      const modelled = modelFigure(kit, 'coubertin');
      const presenter = modelled || figure({ coat: '#1d1d22', long: true, legs: '#26262b', hair: '#e8e8e8', moustache: '#f0f0f0', tall: 0.92 });
      if (!modelled) kit.part(presenter.armL, '#151515', 0.3, 0.12, 0.3, 0.08, -0.62, 0); // the bowler hat in his left hand
      presenter.group.position.set(TX - 0.9, 0, 0);
      presenter.group.rotation.y = 0;
      g.add(presenter.group);

      const timber = b.mesh(kit, 'stadium24');
      if (timber) g.add(timber);
      kit.game.scene.add(g);

      let t = 0;
      return {
        g,
        poles,
        people,
        presenter,
        guest: null,
        medals: [],
        raise: 0,
        walk: 0,
        camMix: 0,
        pan: 0,
        cases,
        caseMesh,
        caps,
        band,
        official,
        table: { x: TX },
        pole: { x: PX, z: PZ },
        stepped: true,
        hoist: false,
        playing: false,
        unhide: st.unhide,
        /** the band sways while it plays, the official hauls hand over hand */
        tick(dt) {
          t += dt;
          for (const { f, kind } of band) {
            f.group.position.y = this.playing ? Math.abs(Math.sin(t * 4 + f.group.position.z)) * 0.02 : 0;
            if (kind === 'drum24') f.armR.rotation.z = this.playing ? -0.6 - Math.abs(Math.sin(t * 8)) * 0.6 : 0;
          }
          const haul = this.hoist ? Math.sin(t * 5.2) : 0;
          official.armL.rotation.z = this.hoist ? -2.2 + haul * 0.5 : 0;
          official.armR.rotation.z = this.hoist ? -2.2 - haul * 0.5 : 0;
        },
      };
    }

    /** The finale's set: the infield at dusk. */
    function finaleSet({ kit, sx }) {
      const st = stadium({ kit, sx, night: true });
      const timber = st.b.mesh(kit, 'stadium24');
      if (timber) st.g.add(timber);
      kit.game.scene.add(st.g);
      return st;
    }

    // the flags stir a little
    let clock = 0;
    vgp.beforeRender((dt) => {
      if (!dressed?.flags) return;
      clock += dt;
      for (const f of dressed.flags) f.rotation.y = Math.sin(clock * 1.3 + f.userData.sway) * 0.25;
    });

    vgp.mont = {
      dress,
      ceremonySet,
      stadium: finaleSet,
      shots: () => ({}),
      leave() {
        dressed = null;
      },
      get models() {
        return Object.keys(parts);
      },
      get count() {
        return dressed?.count || null;
      },
    };
    models();
  });
})();
