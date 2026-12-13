// The Olympic venue: what the hill looks like during the Olympic mode, and the medal ceremony.
//
//   vgp.venue.enter(games)   dress the hill: the five rings on boards, a burning cauldron beside the outrun, Norwegian
//                            flags along the fences, and the look of the era (mist and timber for Oslo 1952; dusk,
//                            northern lights and crystal patterns for Lillehammer 1994). games = { id, era, city }
//   vgp.venue.leave()        take it all away again
//   vgp.venue.ceremony(o)    the podium scene on the outrun; resolves when the player has seen (or skipped) it
//                            o = { title, podium: [{ name, nation, player }] gold silver bronze, presenter, lines }
//   vgp.venue.closing(text)  the flame goes out
//   vgp.venue.grandClosing(o) the closing ceremony for a jumper with every gold: he marches in as flag bearer, at
//                            night, under fireworks. o = { nation, lines: [two captions], out: the last caption }
//
// Everything is built from boxes and painted canvases with the classes of the game's own three.js (taken from live
// scene objects), and added to the scene in one group, so leaving removes it in one go. The hill itself is the game's:
// its shape cannot be changed from here, only what stands on it and how it is lit.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const { el } = vgp;

  const RINGS = ['#0081c8', '#fcb131', '#111111', '#00a651', '#ee334e']; // blue, yellow, black, green, red
  const SUITS = {
    NOR: ['#ba0c2f', '#00205b'], AUT: ['#c8102e', '#f4f4f4'], GER: ['#1c1c1c', '#ffce00'], JPN: ['#f4f4f4', '#bc002d'],
    FIN: ['#f4f4f4', '#003580'], SLO: ['#0b4ea2', '#7bd3a8'], POL: ['#f4f4f4', '#dc143c'], CZE: ['#11457e', '#d7141a'],
    SUI: ['#da291c', '#f4f4f4'], FRA: ['#0055a4', '#ef4135'], ITA: ['#1773c9', '#f4f4f4'], USA: ['#3c3b6e', '#b22234'],
    SWE: ['#fecc02', '#006aa7'], CAN: ['#d80621', '#f4f4f4'], SVK: ['#0b4ea2', '#ee1c25'], KAZ: ['#00afca', '#f6c21c'],
    EST: ['#0072ce', '#1c1c1c'], UKR: ['#0057b7', '#ffd700'], BUL: ['#00966e', '#d62612'], CHN: ['#de2910', '#ffde00'],
  };
  const PEOPLE = {
    // King Haakon VII, 1952: tall and thin, a dark uniform coat and a peaked cap
    haakon: { coat: '#1b2233', long: true, legs: '#1b2233', hair: '#8d8d8d', cap: '#161b29', band: '#c9a227', moustache: '#6f6f6f', tall: 1.08 },
    // King Harald V, 1994: a dark blue winter coat, a red scarf, greying hair
    harald: { coat: '#1d2b4f', long: true, legs: '#20242c', hair: '#b9b9b9', scarf: '#b3182a', tall: 1.02 },
    // President Volodymyr Zelenskyy: olive drab, dark hair and a short beard
    zelensky: { coat: '#5b6236', legs: '#4c5230', hair: '#2b2420', beard: '#2b2420', tall: 0.96 },
    official: { coat: '#6b6f78', long: true, legs: '#2b2e35', hair: '#5a4a3a', cap: '#4b4f58', tall: 1 },
    // Baron Pierre de Coubertin, 1924 (the Chamonix set builds him: olympic-mont.js)
    coubertin: { coat: '#1d1d22', long: true, legs: '#26262b', hair: '#e8e8e8', moustache: '#f0f0f0', tall: 0.92 },
  };

  // ---------- painted canvases ----------

  function paintRings(c, cx, cy, r) {
    const lw = r * 0.2;
    const at = [[-2.2, 0], [-1.1, 1], [0, 0], [1.1, 1], [2.2, 0]].map(([x, y]) => [cx + x * r, cy + y * r * 0.95]);
    const ring = (i, from = 0, to = Math.PI * 2) => {
      c.strokeStyle = RINGS[i];
      c.lineWidth = lw;
      c.beginPath();
      c.arc(at[i][0], at[i][1], r, from, to);
      c.stroke();
    };
    for (const i of [1, 3, 0, 2, 4]) ring(i);
    // the lower rings pass over the upper ones on one side each, so the five interlock
    ring(1, -Math.PI * 0.95, -Math.PI * 0.55);
    ring(1, -Math.PI * 0.2, Math.PI * 0.1);
    ring(3, -Math.PI * 0.95, -Math.PI * 0.55);
    ring(3, -Math.PI * 0.2, Math.PI * 0.1);
  }

  /** The games' board: rings on white, the city and the year, in the colours of the era. */
  function paintBoard(games, w = 512, h = 256, extra = '') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    if (games.era === 1952) {
      c.fillStyle = '#efe6d0';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#7a1f1f';
      c.lineWidth = h * 0.03;
      c.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
    } else {
      // northern lights over a night sky, with ice crystals
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0a1440');
      sky.addColorStop(1, '#16306e');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5; i++) {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(60,255,170,0)');
        g.addColorStop(0.45, i % 2 ? 'rgba(60,255,170,0.5)' : 'rgba(170,110,255,0.42)');
        g.addColorStop(1, 'rgba(60,255,170,0)');
        c.fillStyle = g;
        c.beginPath();
        const x = (w * (i + 0.2)) / 5;
        c.moveTo(x, 0);
        c.bezierCurveTo(x + w * 0.1, h * 0.3, x - w * 0.08, h * 0.6, x + w * 0.05, h);
        c.lineTo(x + w * 0.13, h);
        c.bezierCurveTo(x + w * 0.02, h * 0.6, x + w * 0.2, h * 0.3, x + w * 0.09, 0);
        c.fill();
      }
      c.strokeStyle = 'rgba(255,255,255,0.5)';
      c.lineWidth = 1.5;
      for (let i = 0; i < 26; i++) {
        const x = ((i * 97) % w) + 6;
        const y = ((i * 53) % h) + 4;
        const s = 4 + (i % 4) * 2;
        c.beginPath();
        c.moveTo(x, y - s);
        c.lineTo(x + s * 0.6, y);
        c.lineTo(x, y + s);
        c.lineTo(x - s * 0.6, y);
        c.closePath();
        c.stroke();
      }
      c.fillStyle = '#ffffff';
      c.fillRect(w * 0.2, h * 0.1, w * 0.6, h * 0.52);
    }
    paintRings(c, w / 2, h * 0.3, h * 0.105);
    c.fillStyle = games.era === 1952 ? '#3a2416' : '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = games.era === 1952 ? `bold ${h * 0.2}px Georgia, 'Times New Roman', serif` : `bold ${h * 0.18}px 'Silkscreen', 'Courier New', monospace`;
    c.fillText(`${games.city.toUpperCase()} ${games.era}`, w / 2, h * 0.8, w * 0.9);
    if (extra) {
      c.font = `bold ${h * 0.09}px Georgia, serif`;
      c.fillText(extra, w / 2, h * 0.93, w * 0.9);
    }
    return canvas;
  }

  function paintFlame() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const c = canvas.getContext('2d');
    const g = c.createRadialGradient(32, 96, 2, 32, 80, 60);
    g.addColorStop(0, 'rgba(255,255,220,1)');
    g.addColorStop(0.25, 'rgba(255,200,60,0.95)');
    g.addColorStop(0.6, 'rgba(255,90,20,0.55)');
    g.addColorStop(1, 'rgba(255,40,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(32, 2);
    c.bezierCurveTo(60, 50, 62, 96, 32, 126);
    c.bezierCurveTo(2, 96, 4, 50, 32, 2);
    c.fill();
    return canvas;
  }

  function paintAurora() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const c = canvas.getContext('2d');
    for (let x = 0; x < 256; x += 2) {
      const a = 0.25 + 0.75 * Math.abs(Math.sin(x * 0.11) * Math.sin(x * 0.037 + 1));
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, 'rgba(160,90,255,0)');
      g.addColorStop(0.3, `rgba(150,110,255,${0.35 * a})`);
      g.addColorStop(0.72, `rgba(70,255,160,${0.8 * a})`);
      g.addColorStop(1, 'rgba(70,255,160,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, 2, 128);
    }
    return canvas;
  }

  function paintStep(n, games) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 96;
    const c = canvas.getContext('2d');
    c.fillStyle = games.era === 1952 ? '#efe6d0' : '#ffffff';
    c.fillRect(0, 0, 128, 96);
    paintRings(c, 64, 22, 9);
    c.fillStyle = '#1a2440';
    c.font = 'bold 46px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), 64, 66);
    return canvas;
  }

  // ---------- the scene ----------

  vgp.ready((game) => {
    const { scene, camera, hill, world } = game;
    const root = scene.getObjectByName('jumperRoot');
    const jumperGroup = scene.getObjectByName('jumper');
    const meshes = [];
    root?.traverse((o) => o.isMesh && meshes.push(o));
    let Basic = null;
    scene.traverse((o) => {
      const m = o.material;
      if (!Basic && m && !Array.isArray(m) && m.type === 'MeshBasicMaterial') Basic = m.constructor;
    });
    const CanvasTexture = scene.getObjectByName('banners')?.material?.map?.constructor;
    if (!root || !jumperGroup || meshes.length < 16 || !Basic || !CanvasTexture) return;

    const Mesh = meshes[0].constructor;
    const Geometry = meshes[0].geometry.constructor;
    const Attribute = meshes[0].geometry.attributes.position.constructor;
    const Group = jumperGroup.constructor;
    const Matrix = root.matrix.constructor;
    const Vector = root.position.constructor;
    const Quaternion = root.quaternion.constructor;
    const feetSkis = [meshes[12], meshes[14]];

    const texture = (canvas) => {
      const t = new CanvasTexture(canvas);
      t.colorSpace = 'srgb';
      t.anisotropy = 4;
      return t;
    };
    const geometry = (pos, uv, idx, colour) => {
      const g = new Geometry();
      g.setAttribute('position', new Attribute(new Float32Array(pos), 3));
      if (uv) g.setAttribute('uv', new Attribute(new Float32Array(uv), 2));
      if (colour) g.setAttribute('color', new Attribute(new Float32Array(colour), 3));
      g.setIndex(idx);
      g.computeBoundingSphere();
      return g;
    };
    /** A box one unit on each side, its faces shaded as if lit from above and the front (nothing here is lit). */
    function unitBox() {
      const pos = [];
      const col = [];
      const idx = [];
      const face = (a, b, c, d, shade) => {
        const n = pos.length / 3;
        for (const v of [a, b, c, d]) {
          pos.push(v[0] - 0.5, v[1] - 0.5, v[2] - 0.5);
          col.push(shade, shade, shade);
        }
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      };
      face([1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], 0.95); // +x: the front
      face([0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], 0.6); // -x
      face([0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], 0.78); // +z
      face([1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0], 0.7); // -z
      face([0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0], 1); // top
      face([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], 0.5); // bottom
      return geometry(pos, null, idx, col);
    }
    /** A flat picture w by h, standing up, seen from +z (and mirrored correctly from behind when `back`). */
    function plane(w, h, back = false) {
      const x = w / 2;
      const y = h / 2;
      return back
        ? geometry([x, -y, 0, -x, -y, 0, -x, y, 0, x, y, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3])
        : geometry([-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3]);
    }
    /** A round shape turned from a profile of [radius, height] pairs. */
    function lathe(profile, seg = 12) {
      const pos = [];
      const col = [];
      const idx = [];
      profile.forEach(([r, y], j) => {
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
          const shade = 0.62 + 0.38 * Math.max(0, Math.cos(a - 0.6));
          col.push(shade, shade, shade);
          if (j && i) {
            const n = j * (seg + 1) + i;
            idx.push(n - seg - 2, n - 1, n, n - seg - 2, n, n - seg - 1);
          }
        }
      });
      return geometry(pos, null, idx, col);
    }

    const box = unitBox();
    const keep = new Set([box]); // shared: not thrown away when a venue is left
    const solid = (colour, opts = {}) => new Basic({ color: colour, vertexColors: true, ...opts });
    function part(parent, colour, w, h, d, x, y, z, mat) {
      const m = new Mesh(box, mat || solid(colour));
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    }
    const groundAt = (x, z) => {
      const y = world.heightAt?.(x, z);
      return Number.isFinite(y) ? y : hill.groundY(x);
    };

    // ---------- people ----------

    /** A figure built from boxes, feet at the origin, looking along +x. Returns { group, armR, legL, legR }. */
    function figure(look) {
      const group = new Group();
      const skin = '#e3b48f';
      const legL = new Group();
      const legR = new Group();
      for (const [leg, z] of [[legL, -0.12], [legR, 0.12]]) {
        leg.position.set(0, 0.86, z);
        part(leg, look.legs, 0.2, 0.86, 0.19, 0, -0.43, 0);
        part(leg, '#17181c', 0.3, 0.1, 0.2, 0.04, -0.82, 0);
        group.add(leg);
      }
      part(group, look.coat, 0.3, 0.62, 0.5, 0, 1.16, 0);
      if (look.long) part(group, look.coat, 0.32, 0.42, 0.52, 0, 0.68, 0);
      if (look.trim) part(group, look.trim, 0.31, 0.16, 0.51, 0, 1.2, 0);
      const armL = new Group();
      const armR = new Group();
      for (const [arm, z] of [[armL, -0.32], [armR, 0.32]]) {
        arm.position.set(0, 1.42, z);
        part(arm, look.coat, 0.15, 0.58, 0.14, 0, -0.29, 0);
        part(arm, look.glove || skin, 0.13, 0.12, 0.12, 0, -0.63, 0);
        group.add(arm);
      }
      part(group, skin, 0.24, 0.27, 0.24, 0, 1.63, 0);
      if (look.scarf) part(group, look.scarf, 0.34, 0.1, 0.4, 0, 1.47, 0);
      if (look.hair) {
        part(group, look.hair, 0.25, 0.08, 0.25, -0.01, 1.78, 0);
        part(group, look.hair, 0.07, 0.2, 0.25, -0.1, 1.68, 0);
      }
      if (look.beard) part(group, look.beard, 0.08, 0.1, 0.22, 0.1, 1.54, 0);
      if (look.moustache) part(group, look.moustache, 0.05, 0.04, 0.16, 0.12, 1.59, 0);
      if (look.cap) {
        part(group, look.cap, 0.29, 0.1, 0.29, 0, 1.82, 0);
        part(group, look.cap, 0.14, 0.03, 0.26, 0.19, 1.78, 0);
        if (look.band) part(group, look.band, 0.3, 0.035, 0.3, 0, 1.79, 0);
      }
      if (look.helmet) part(group, look.helmet, 0.28, 0.17, 0.28, -0.01, 1.72, 0);
      group.scale.setScalar(0.9 * (look.tall || 1));
      return { group, armL, armR, legL, legR };
    }

    function medalOn(parent, colour, x, y, z) {
      const g = new Group();
      part(g, '#b3182a', 0.02, 0.2, 0.06, 0, 0.12, 0, new Basic({ color: '#b3182a' }));
      part(g, colour, 0.03, 0.1, 0.1, 0.005, 0, 0, new Basic({ color: colour }));
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    }

    // what olympic-arena.js builds with
    const kit = { game, Mesh, Group, Basic, Vector, geometry, texture, plane, lathe, part, solid, groundAt };

    // ---------- dressing the hill ----------

    let venue = null; // { games, group, flags, flame, aurora, restore: [] }
    let clock = 0;

    /** A board on two posts: `yaw` turns it (0 faces +z, a quarter turn faces +x). */
    function board(parent, canvas, x, z, w, h, lift, yaw) {
      const g = new Group();
      const tex = texture(canvas);
      const mat = new Basic({ map: tex });
      g.add(new Mesh(plane(w, h), mat));
      g.add(new Mesh(plane(w, h, true), mat));
      for (const s of [-1, 1]) part(g, '#5a4632', w * 0.025, h + lift, w * 0.025, s * w * 0.47, -(h + lift) / 2 + h / 2, -0.2);
      g.position.set(x, groundAt(x, z) + lift + h / 2, z);
      g.rotation.y = yaw;
      parent.add(g);
      return g;
    }

    function buildFlags(parent, from = 95, to = 400, step = 23, size = 1) {
      const spots = [];
      for (let d = from; d <= to; d += step) {
        const x = hill.xAtHillDistance(d);
        for (const side of [-1, 1]) {
          const z = side * (hill.halfWidthAt(x) + 7);
          spots.push([x, groundAt(x, z), z]);
        }
      }
      const H = 26 * size;
      const L = 17 * size;
      const FH = 12 * size;
      const SEG = 6;
      const poles = new Group();
      const pos = [];
      const uv = [];
      const idx = [];
      spots.forEach(([x, y, z], f) => {
        part(poles, '#e8e8e8', 0.5, H, 0.5, x, y + H / 2, z, poleMat);
        for (let i = 0; i <= SEG; i++) {
          pos.push(x + (i / SEG) * L, y + H, z, x + (i / SEG) * L, y + H - FH, z);
          uv.push(i / SEG, 1, i / SEG, 0);
          if (i) {
            const n = f * (SEG + 1) * 2 + i * 2;
            idx.push(n - 2, n - 1, n + 1, n - 2, n + 1, n);
          }
        }
      });
      const geo = geometry(pos, uv, idx);
      const flags = new Mesh(geo, new Basic({ map: texture(vgp.nations.flag('NOR', 1994, 192)), side: 2 }));
      flags.frustumCulled = false;
      parent.add(poles, flags);
      return { geo, spots, L, SEG };
    }
    const poleMat = solid('#e8e8e8');

    function buildCauldron(parent, games, place, size = 1) {
      const g = new Group();
      const old = games.era === 1952;
      const x = place ? place.x : hill.xAtHillDistance(345);
      const z = place ? place.z : -(hill.halfWidthAt(x) + 34);
      const top = old ? 42 : 66;
      const profile = old
        ? [[9, 0], [9, 5], [5.5, 6], [4.5, top - 9], [9, top - 5], [11, top], [9.5, top], [8, top - 3]]
        : [[6, 0], [3, 3], [1.6, top - 16], [3, top - 9], [12, top], [10.5, top], [2.5, top - 5]];
      g.add(new Mesh(lathe(profile, 14), solid(old ? '#8a6a3c' : '#e9eef5')));
      // the fire: two crossed sheets, and one that always faces the camera
      const mat = new Basic({ map: texture(paintFlame()), transparent: true, depthWrite: false, fog: false, side: 2 });
      mat.blending = 2; // additive
      const fire = new Group();
      const sheets = [0, Math.PI / 2].map((turn) => {
        const m = new Mesh(plane(20, 34), mat);
        m.rotation.y = turn;
        fire.add(m);
        return m;
      });
      const glow = new Mesh(plane(30, 42), mat);
      fire.add(glow);
      fire.position.set(0, top + 13, 0);
      g.add(fire);
      g.position.set(x, groundAt(x, z), z);
      g.scale.setScalar(size);
      parent.add(g);
      return { group: g, fire, sheets, glow, level: 1, size, top: new Vector(x, groundAt(x, z) + (top + 12) * size, z) };
    }

    function buildAurora(parent) {
      const tex = texture(paintAurora());
      tex.wrapS = 1000; // repeat, so it can drift sideways
      const mat = new Basic({ map: tex, transparent: true, depthWrite: false, fog: false, side: 2, opacity: 0.8 });
      mat.blending = 2;
      const far = Math.min(2600, (camera.far || 4000) * 0.6);
      const ribbons = [];
      // one curtain behind the top of the hill, one over the valley the jumper flies towards
      for (const [cx, cy, radius, height, from, to] of [
        [0, 330, far, 620, Math.PI * 0.72, Math.PI * 1.28],
        [600, 60, far, 560, -Math.PI * 0.3, Math.PI * 0.3],
      ]) {
        const pos = [];
        const uv = [];
        const idx = [];
        const N = 24;
        for (let i = 0; i <= N; i++) {
          const a = from + ((to - from) * i) / N;
          const wob = Math.sin(i * 0.9) * radius * 0.05;
          const x = cx + Math.cos(a) * (radius + wob);
          const z = Math.sin(a) * (radius + wob);
          pos.push(x, cy, z, x, cy + height, z);
          uv.push((i / N) * 2, 0, (i / N) * 2, 1);
          if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
        }
        const m = new Mesh(geometry(pos, uv, idx), mat);
        m.frustumCulled = false;
        m.renderOrder = -1;
        parent.add(m);
        ribbons.push(m);
      }
      return { mat, tex };
    }

    /** Oslo 1952: the in-run and its tower turn to timber, and mist lies over the hill. */
    function timberLook(restore) {
      const inrun = scene.getObjectByName('inrun');
      const wooden = new Set(['embankment', 'pierFront', 'windBarrier', 'windBarrierInner', 'plinth', 'buildingWall', 'buildingBack', 'buildingEnds', 'buildingPanels', 'canopy', 'canopyFins', 'roof', 'kerb', 'topRail', 'barrierPosts', 'railing', 'railPosts']);
      for (const m of inrun?.children || []) {
        if (!m.isMesh || !wooden.has(m.name) || Array.isArray(m.material) || !m.material?.color) continue;
        const original = m.material;
        m.material = original.clone();
        m.material.color.set(m.name.startsWith('rail') || m.name === 'topRail' || m.name === 'barrierPosts' ? '#5b4028' : '#9a7448');
        restore.push(() => {
          m.material.dispose();
          m.material = original;
        });
      }
      const timber = scene.getObjectByName('timber');
      if (timber?.isMesh && timber.material?.color) {
        const was = timber.material.color.getHex();
        timber.material.color.set('#8a623a');
        restore.push(() => timber.material.color.setHex(was));
      }
    }

    function enter(games) {
      leave();
      const group = new Group();
      group.name = 'vgpOlympic';
      const restore = [];
      venue = { games, group, restore };

      // Chamonix 1924: no rings on boards, no cauldron, no northern lights: Le Mont as it was (olympic-mont.js)
      if (games.era === 1924) {
        look('day');
        timberLook(restore);
        try {
          venue.arena = vgp.mont?.dress({ games, group, restore, kit }) || null;
        } catch (err) {
          console.error('[vgp] Le Mont was not dressed', err);
        }
        restore.push(() => look(game.settings?.lighting || 'day'));
        scene.add(group);
        return;
      }

      const picture = () => paintBoard(games);
      const cfg = game.config.hill;
      // on a hill of its own shape (olympic-hills.js), the arena of the time is built round it (olympic-arena.js)
      let arena = null;
      if (games.hill && vgp.hills?.current === games.hill) {
        try {
          arena = vgp.arena?.build({ games, hill: games.hill, group, restore, kit });
        } catch (err) {
          console.error('[vgp] the arena was not built', err);
        }
      }
      venue.arena = arena;
      if (arena) {
        // the rings: on the rim behind the finish, and by the take-off
        const w = hill.halfWidthAt(hill.xAtHillDistance(cfg.U)) * 1.5;
        const end = board(group, picture(), arena.rimEnd.x + 2, arena.rimEnd.z, w, w / 2, 0, -Math.PI / 2);
        end.position.y = arena.rimEnd.y + w / 4 + 13;
        const xT = hill.xAtHillDistance(cfg.K * 0.2);
        board(group, picture(), xT, -(hill.halfWidthAt(xT) + 24), 34, 17, 7, Math.PI / 2 + 0.35);
        venue.flags = buildFlags(group, arena.flagsFrom, arena.flagsTo, cfg.K / 9, 0.6);
        venue.flame = buildCauldron(group, games, arena.cauldron, 0.62);
      } else {
        // the game's own hill: the rings over the finish, beside the K-point on both sides, and by the take-off
        const xEnd = hill.xAtHillDistance(425);
        board(group, picture(), xEnd, 0, 150, 75, 26, -Math.PI / 2);
        const xK = hill.xAtHillDistance(205);
        for (const side of [-1, 1]) board(group, picture(), xK, side * (hill.halfWidthAt(xK) + 34), 64, 32, 10, Math.PI / 2 - side * 0.5);
        const xT = hill.xAtHillDistance(30);
        board(group, picture(), xT, -(hill.halfWidthAt(xT) + 30), 56, 28, 12, Math.PI / 2 + 0.35);
        venue.flags = buildFlags(group);
        venue.flame = buildCauldron(group, games);
      }

      look(games.era === 1952 ? 'day' : 'dusk'); // first: the game sets its own haze with the light
      const fog = scene.fog;
      if (games.era === 1952) {
        timberLook(restore);
        if (fog && typeof fog.density === 'number') {
          const was = fog.density;
          fog.density = arena ? 0.0019 : was * 7; // the smaller hill needs thicker mist to show at all
          restore.push(() => (fog.density = was));
        }
      } else {
        venue.aurora = buildAurora(group);
      }
      restore.push(() => look(game.settings?.lighting || 'day'));
      scene.add(group);
    }
    function look(name) {
      try {
        world.setLighting?.(name);
      } catch {
        /* the hill keeps the light it has */
      }
    }

    function leave() {
      if (!venue) return;
      endCeremony();
      for (const fn of venue.restore.reverse()) fn();
      scene.remove(venue.group);
      venue.group.traverse((o) => {
        if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose();
        if (o.material && o.material !== poleMat) {
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      venue = null;
    }
    // the game sets its own light again when a setting changes: put the venue's back
    vgp.on('settings', () => venue && !show?.fin && look(venue.games.era === 1994 ? 'dusk' : 'day'));

    // ---------- the ceremony ----------

    let show = null; // the running ceremony
    const tweens = [];
    const tween = (obj, key, to, seconds) => {
      const from = obj[key];
      tweens.push({ obj, key, from, to, t: 0, d: Math.max(0.01, seconds) });
    };
    const ease = (t) => t * t * (3 - 2 * t);

    const PODIUM = [
      { z: 0, h: 1.0 },
      { z: -1.75, h: 0.7 },
      { z: 1.75, h: 0.45 },
    ];
    // 1924: no podium; the three stand side by side in the snow, the winner in the middle
    const ROW = [
      { z: 0, h: 0 },
      { z: -1.5, h: 0 },
      { z: 1.5, h: 0 },
    ];
    let STEPS = PODIUM;
    const MEDALS = ['#f2c230', '#cfd6df', '#c57b3c'];

    function buildCeremony(o) {
      const games = venue.games;
      if (games.era === 1924 && vgp.mont) {
        const sx = venue.arena?.site ?? hill.xAtHillDistance(game.config.hill.U + 22);
        return vgp.mont.ceremonySet({ o, kit, figure, sx, row: ROW });
      }
      const g = new Group();
      const sx = venue.arena ? venue.arena.site : hill.xAtHillDistance(352);
      g.position.set(sx, groundAt(sx, 0), 0);
      const white = games.era === 1952 ? '#e9dfc8' : '#f4f7fb';
      // a red carpet, the three steps and the wall behind them
      part(g, '#a3182a', 9, 0.06, 7, 1.5, 0.03, 0);
      const stepFronts = STEPS.map((s, i) => {
        part(g, white, 1.5, s.h, 1.7, 0, s.h / 2, s.z);
        const front = new Mesh(plane(1.1, Math.min(0.82, s.h * 0.9)), new Basic({ map: texture(paintStep(i + 1, games)) }));
        front.rotation.y = Math.PI / 2;
        front.position.set(0.76, s.h / 2, s.z);
        g.add(front);
        return front;
      });
      const wall = new Mesh(plane(9, 3.18), new Basic({ map: texture(paintBoard(games, 1024, 362, o.title)) }));
      wall.rotation.y = Math.PI / 2;
      wall.position.set(-2.6, 2.75, 0);
      g.add(wall);
      part(g, '#3b2d22', 0.2, 4.5, 9.2, -2.72, 2.25, 0);

      // three poles, three flags that go up during the fanfare
      const poles = o.podium.map((p, i) => {
        if (!p) return null;
        const height = i === 0 ? 7.8 : 6.8;
        const z = STEPS[i].z * 1.9;
        part(g, '#dfe3e8', 0.12, height, 0.12, -3.4, height / 2, z, poleMat);
        const flag = new Mesh(plane(2.4, 1.6), new Basic({ map: texture(vgp.nations.flag(p.nation, games.era, 192)), side: 2 }));
        flag.rotation.y = Math.PI / 2;
        flag.position.set(-3.4, 1.4, z + 1.27);
        g.add(flag);
        return { flag, low: 1.4, high: height - 0.9 };
      });

      // the other medallists, and whoever hands out the medals
      const people = o.podium.map((p, i) => {
        if (!p || p.player) return null;
        const suit = SUITS[p.nation] || ['#888', '#444'];
        const f = figure({ coat: suit[0], legs: suit[0], trim: suit[1], helmet: suit[1], glove: suit[1], tall: 0.97 + (i % 2) * 0.04 });
        f.group.position.set(0, STEPS[i].h, STEPS[i].z);
        g.add(f.group);
        return f;
      });
      const presenter = figure(PEOPLE[o.presenter] || PEOPLE.official);
      presenter.group.position.set(2.2, 0, 9);
      presenter.group.rotation.y = Math.PI / 2; // walking in from the side
      g.add(presenter.group);
      // a second speaker who waits at the side until the first has finished (the Clean Sweep)
      let guest = null;
      if (o.guest) {
        guest = figure(PEOPLE[o.guest.presenter] || PEOPLE.official);
        guest.group.position.set(2.2, 0, 9);
        guest.group.rotation.y = Math.PI / 2;
        g.add(guest.group);
      }

      scene.add(g);
      return { g, poles, people, presenter, guest, medals: [], raise: 0, walk: 0, camMix: 0, pan: 0 };
    }

    const at = new Matrix();
    const parentInverse = new Matrix();
    const q = new Quaternion();
    const v = new Vector();
    const target = new Vector();
    const yAxis = new Vector(0, 1, 0);
    const scaleOne = new Vector(1, 1, 1);

    function startCeremonyScene(o) {
      STEPS = venue.games.era === 1924 && vgp.mont ? ROW : PODIUM;
      const set = buildCeremony(o);
      const snow = scene.getObjectByName('snowfall');
      const saved = { skis: feetSkis.map((m) => m.visible), fov: camera.fov };
      for (const m of feetSkis) m.visible = false;
      const J = window.__vgpJumper;
      if (J?.anim) {
        J.anim.forceKey = 'stand';
        J.anim.forceSnap?.();
      }
      return { ...set, o, saved, snow, playerStep: o.podium.findIndex((p) => p?.player) };
    }

    function endCeremony() {
      if (!show) return;
      const s = show;
      show = null;
      tweens.length = 0;
      for (const m of s.medals || []) m.parent?.remove(m); // the player's hangs on the jumper, not in the set
      scene.remove(s.g);
      s.g.traverse((m) => {
        if (m.geometry && !keep.has(m.geometry)) m.geometry.dispose();
        if (m.material && m.material !== poleMat) {
          m.material.map?.dispose();
          m.material.dispose();
        }
      });
      s.unhide?.();
      if (s.fin && venue) look('day');
      feetSkis.forEach((m, i) => (m.visible = s.saved.skis[i] ?? true));
      const J = window.__vgpJumper;
      if (J?.anim) {
        J.anim.forceKey = null;
        J.anim.forceSnap?.();
      }
      camera.fov = s.saved.fov;
      camera.updateProjectionMatrix();
      vgp.director?.release();
      s.ui?.remove();
      vgp.ui()?.classList.remove('vgp-ceremony');
      s.release?.();
      s.offKey?.();
      s.audio?.close?.().catch(() => {});
    }

    vgp.beforeRender((dt) => {
      if (!venue) return;
      clock += dt;

      // the flags fly
      const F = venue.flags;
      if (F) {
        const p = F.geo.attributes.position;
        const a = p.array;
        let k = 0;
        F.spots.forEach(([, , z], f) => {
          for (let i = 0; i <= F.SEG; i++) {
            const sway = Math.sin(clock * 3.2 + i * 0.9 + f * 1.7) * 1.3 * (i / F.SEG);
            a[k + 2] = z + sway;
            a[k + 5] = z + sway * 0.8;
            k += 6;
          }
        });
        p.needsUpdate = true;
      }
      // the fire flickers (and can be turned down)
      const fl = venue.flame;
      if (fl) {
        const lv = Math.max(0, fl.level);
        fl.fire.visible = lv > 0.02;
        fl.sheets.forEach((m, i) => m.scale.set(lv * (0.9 + 0.12 * Math.sin(clock * 9 + i * 2)), lv * (0.88 + 0.16 * Math.sin(clock * 13 + i)), 1));
        fl.glow.quaternion.copy(camera.quaternion);
        fl.glow.scale.setScalar(lv * (0.95 + 0.08 * Math.sin(clock * 7)));
      }
      if (venue.aurora) {
        venue.aurora.tex.offset.x = clock * 0.006;
        venue.aurora.mat.opacity = 0.6 + 0.25 * Math.sin(clock * 0.5);
      }

      for (let i = tweens.length - 1; i >= 0; i--) {
        const t = tweens[i];
        t.t += dt;
        const u = Math.min(1, t.t / t.d);
        t.obj[t.key] = t.from + (t.to - t.from) * ease(u);
        if (u >= 1) tweens.splice(i, 1);
      }

      if (show?.grand) return grandFrame(show, dt);
      if (show?.fin) return finFrame(show, dt);
      if (show?.closing) {
        // the camera looks at the cauldron while the flame goes out
        const top = fl.top;
        const k = fl.size || 1;
        if (venue.arena) {
          // from inside the arena, looking up at it over the stands
          const ax = venue.arena.site - top.x;
          const az = -top.z;
          const al = Math.hypot(ax, az) || 1;
          camera.position.set(top.x + (ax / al) * 120 * k, top.y - 2 * k, top.z + (az / al) * 120 * k);
        } else camera.position.set(top.x + 70, top.y - 14, top.z + 78);
        camera.up.set(0, 1, 0);
        camera.lookAt(target.set(top.x, top.y - 10 * k, top.z));
        camera.fov = 46;
        camera.updateProjectionMatrix();
        return;
      }
      if (!show) return;
      const s = show;

      // the presenter walks: legs swing while he moves
      for (const pr of [s.presenter, s.guest]) {
        if (!pr) continue;
        const moving = tweens.some((t) => t.obj === pr.group.position);
        const swing = moving ? Math.sin(clock * 9) * 0.5 : 0;
        pr.legL.rotation.z = swing;
        pr.legR.rotation.z = -swing;
        pr.armL.rotation.z = -swing * 0.6;
        pr.armR.rotation.z = s.reach != null && pr === s.presenter ? s.reach : swing * 0.6;
      }
      // a simple nod while a speaker has the floor
      for (const pr of [s.presenter, s.guest]) if (pr) pr.group.rotation.x = s.speaker === pr ? Math.sin(clock * 5) * 0.025 : 0;

      // (1924: hoisted by hand, the cloth rising in steps with each pull)
      const up = s.stepped ? (Math.floor(s.raise * 12) + Math.min(1, ((s.raise * 12) % 1) * 2.2)) / 12 : s.raise;
      s.poles.forEach((p) => p && (p.flag.position.y = p.low + (p.high - p.low) * Math.min(1, up)));
      s.tick?.(dt);

      // the player's jumper stands on his step
      if (s.playerStep >= 0) {
        const step = STEPS[s.playerStep];
        v.set(s.g.position.x, s.g.position.y + step.h + (meshes[13].geometry.userData.vgpModel ? -0.042 : -0.012), step.z);
        at.compose(v, q.setFromAxisAngle(yAxis, 0), scaleOne);
        jumperGroup.updateWorldMatrix(true, false);
        parentInverse.copy(jumperGroup.matrixWorld).invert();
        at.premultiply(parentInverse);
        at.decompose(root.position, root.quaternion, root.scale);
      } else {
        root.position.y -= 500; // not on the podium: out of the picture
      }

      // the camera: in front of the podium, drifting; it looks up when the flags rise
      const canvas = game.renderer.domElement;
      const aspect = (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
      const tall = aspect < 1;
      const back = (tall ? 15 : 9.5) + s.camMix * (tall ? 6 : 4.5);
      const gx = s.g.position.x;
      const gy = s.g.position.y;
      camera.position.set(gx + back, gy + 2.3 + s.camMix * 0.6, 3.2 + Math.sin(clock * 0.25) * 1.4 - s.camMix * 2);
      camera.up.set(0, 1, 0);
      // (a phone held upright: aim lower, so the podium sits in the middle of the tall picture)
      camera.lookAt(target.set(gx - 1 - s.camMix * 2, gy + (tall ? 0.7 : 1.9) + s.camMix * 2.1, 0));
      camera.fov = tall ? 52 : 38;
      camera.aspect = aspect;
      camera.clearViewOffset?.();
      camera.updateProjectionMatrix();
    });

    // ---------- the fanfare ----------
    function fanfare() {
      const st = game.settings || {};
      const AC = window.AudioContext || window.webkitAudioContext;
      if (st.muted || !AC) return null;
      let ctx;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
      const out = ctx.createGain();
      out.gain.value = 0.16 * (st.volume ?? 0.7);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1900;
      filter.connect(out).connect(ctx.destination);
      const tune = [[0, 60, 0.22], [0.25, 60, 0.22], [0.5, 64, 0.22], [0.75, 67, 0.45], [1.25, 64, 0.22], [1.5, 67, 0.95], [2.6, 65, 0.22], [2.85, 69, 0.22], [3.1, 72, 0.55], [3.7, 71, 0.28], [4, 72, 1.7]];
      const t0 = ctx.currentTime + 0.05;
      for (const [when, note, len] of tune) {
        for (const [shift, level] of [[0, 1], [-5, 0.55], [-12, 0.5]]) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = 440 * 2 ** ((note + shift - 69) / 12);
          const env = ctx.createGain();
          env.gain.setValueAtTime(0, t0 + when);
          env.gain.linearRampToValueAtTime(level, t0 + when + 0.03);
          env.gain.setValueAtTime(level * 0.8, t0 + when + len * 0.7);
          env.gain.linearRampToValueAtTime(0, t0 + when + len);
          osc.connect(env).connect(filter);
          osc.start(t0 + when);
          osc.stop(t0 + when + len + 0.05);
        }
      }
      return ctx;
    }

    // ---------- the ceremony's captions and its running order ----------

    const TEXT = {
      skip: { en: 'Skip', nb: 'Hopp over' },
      done: { en: 'Continue', nb: 'Fortsett' },
      ceremony: { en: 'Medal ceremony', nb: 'Medaljeseremoni' },
      medal: [{ en: 'Gold', nb: 'Gull' }, { en: 'Silver', nb: 'Sølv' }, { en: 'Bronze', nb: 'Bronse' }],
      you: { en: 'You', nb: 'Du' },
    };

    function stage(className) {
      const ui = vgp.ui();
      const title = el('div', 'vgp-cer-title mb-plate');
      const who = el('b', 'who');
      const words = el('span', 'words');
      const flagSlot = el('span', 'fl');
      const caption = el('div', 'vgp-cer-caption mb-plate mb-hidden', [who, flagSlot, words]);
      const button = el('button', 'mb-btn ghost vgp-cer-skip', [el('span', '', vgp.t(TEXT.skip)), el('kbd', 'kb-only', 'SPACE')], { type: 'button' });
      const layer = el('div', `vgp-cer-ui ${className || ''}`, [title, caption, button]);
      ui?.classList.add('vgp-ceremony');
      ui?.append(layer);
      let skipLine = null;
      const press = () => {
        if (api.speech) api.skipped = true; // in the speeches a press skips them all
        skipLine?.();
      };
      button.addEventListener('click', press);
      const offKey = vgp.onKey((ev) => {
        if (ev.type === 'keydown' && !ev.repeat && ['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(ev.code)) press();
        return true;
      });
      const api = {
        speech: false,
        skipped: false,
        layer,
        title,
        button,
        offKey,
        release: vgp.lockInput(),
        say(speaker, text, flag) {
          flagSlot.replaceChildren(...(flag ? [flag] : []));
          caption.classList.toggle('mb-hidden', !text);
          who.textContent = speaker || '';
          who.classList.toggle('mb-hidden', !speaker);
          words.textContent = text || '';
        },
        /** Wait `seconds`, or until the player presses on. */
        wait: (seconds) =>
          new Promise((resolve) => {
            const timer = setTimeout(done, seconds * 1000);
            function done() {
              clearTimeout(timer);
              skipLine = null;
              resolve();
            }
            skipLine = done;
          }),
        /** Wait for the player. */
        confirm() {
          button.firstChild.textContent = vgp.t(TEXT.done);
          button.classList.remove('ghost');
          return new Promise((resolve) => (skipLine = resolve));
        },
      };
      return api;
    }
    const readTime = (text) => Math.min(11, 1.6 + text.length * 0.055);

    async function ceremony(o) {
      if (!venue) return;
      endCeremony();
      const s = (show = startCeremonyScene(o));
      const st = stage();
      Object.assign(s, { ui: st.layer, release: st.release, offKey: st.offKey });
      const alive = () => show === s;
      const era = venue.games.era;
      st.title.replaceChildren(el('small', '', vgp.t(TEXT.ceremony)), el('b', '', o.title));

      // the producer's shots (olympic-director.js), in the podium's own frame: +x is towards the cameras
      const dir = vgp.director;
      dir?.dress(st.layer);
      const gx = s.g.position.x;
      const gy = s.g.position.y;
      const P = (x, y, z) => [gx + x, gy + y, z];
      const shots = {
        wide: () => dir?.cut({ from: P(14, 3.6, 6), to: P(10.5, 2.5, 3.2), look: P(-0.5, 1.8, 0), fov: 40, seconds: 9 }),
        face: (i, tight) => {
          const st2 = STEPS[i];
          dir?.cut({ from: P(4.8, st2.h + 1.55, st2.z + 1.1), to: P(3.9, st2.h + 1.5, st2.z + 0.4), look: P(0, st2.h + 1.3, st2.z), fov: tight ? 24 : 30, seconds: 4 });
        },
        follow: (who = pr.position) => dir?.cut({ from: P(7.5, 1.5, 3.5), to: P(6.2, 1.7, 1.5), look: () => [gx + who.x, gy + 1.35, who.z], fov: 36, seconds: 4 }),
        // (from the front and a little to the side, so nobody on the next step stands in the way)
        two: (z) => dir?.cut({ from: P(4.4, 2.1, z + 3.1), to: P(3.5, 2.0, z + 2.3), look: P(0.6, 1.7, z), fov: 34, seconds: 12 }),
        flags: () => dir?.cut({ from: P(3.2, 1.0, 3.2), to: P(7.5, 1.6, 4.5), look: P(-3.4, 3.2, 0.6), lookTo: P(-3.4, 6.3, 0.6), fov: 46, seconds: 5.6 }),
        crane: () => dir?.cut({ from: P(9, 2.4, 4.5), to: P(22, 11, 10), look: P(-3, 5, 0), lookTo: P(-2, 3.5, 0), fov: 44, seconds: 14 }),
      };
      const pr = s.presenter.group;
      if (era === 1924 && s.cases) return ceremony1924(o, s, st, P, alive);
      shots.wide();
      await st.wait(2.4);

      // bronze, silver, gold: who stands where
      for (const i of [2, 1, 0]) {
        const p = o.podium[i];
        if (!p || !alive()) continue;
        const nation = vgp.nations.name(p.nation, era);
        shots.face(i);
        st.say(vgp.t(TEXT.medal[i]), p.name === nation ? nation : `${p.name} · ${nation}`, vgp.nations.flag(p.nation, era, 64));
        await st.wait(2.8);
      }
      if (!alive()) return;

      // the presenter walks to the player (or to the winner), and hangs the medal on
      const toStep = s.playerStep >= 0 ? s.playerStep : 0;
      shots.follow();
      st.say('', o.presenterLine || '');
      tween(pr.position, 'z', STEPS[toStep].z, 2.6);
      await st.wait(2.7);
      if (!alive()) return;
      tweens.length = 0;
      pr.position.z = STEPS[toStep].z;
      pr.position.x = 1.25;
      pr.rotation.y = Math.PI; // facing the podium
      s.reach = 0;
      shots.face(toStep, true);
      tween(s, 'reach', -1.9, 0.6);
      await st.wait(0.8);
      if (!alive()) return;
      // every medallist gets a medal; the player's goes on the jumper's chest
      o.podium.forEach((p, i) => {
        if (!p) return;
        if (p.player) {
          const chest = window.__vgpJumper?.rig?.chest;
          if (chest) s.medals.push(medalOn(chest, MEDALS[i], 0.16, 0.02, 0));
        } else if (s.people[i]) s.medals.push(medalOn(s.people[i].group, MEDALS[i], 0.17, 1.2, 0));
      });
      tween(s, 'reach', 0, 0.7);
      await st.wait(1.6);

      // the speech: the two of them side by side; the jumper's own line is his alone
      // (the jumper's reply is caption only: no sound and no speaking animation, he stands still)
      st.speech = !!o.guest; // with a second speaker one press skips all the speeches
      let current = pr; // whoever stands on the podium now
      const speak = async (lines, speaker) => {
        s.speaker = speaker;
        for (const line of lines) {
          if (!alive() || st.skipped) break;
          if (line.pause) {
            st.say('', '');
            s.speaker = null;
            shots.face(toStep, true);
            await st.wait(line.pause);
            if (!alive() || st.skipped) break;
          }
          s.speaker = line.silent ? null : speaker;
          st.say(line.who, line.text);
          await st.wait(readTime(line.text));
        }
        s.speaker = null;
      };
      if ((o.lines || []).length) shots.two(STEPS[toStep].z);
      await speak(o.lines || [], s.presenter);
      if (!alive()) return;

      // the second speaker: the first steps aside, the guest walks on and speaks, and the jumper answers in a caption
      if (o.guest && !st.skipped) {
        const gp = s.guest.group;
        st.say('', '');
        pr.rotation.y = -Math.PI / 2;
        tween(pr.position, 'z', -6.5, 2.4);
        await st.wait(1.2);
        if (!alive()) return;
        if (!st.skipped) {
          shots.follow(gp.position);
          st.say('', o.guest.presenterLine || '');
          tween(gp.position, 'z', STEPS[toStep].z, 2.6);
          await st.wait(2.7);
          if (!alive()) return;
        }
        if (!st.skipped) {
          tweens.length = 0;
          pr.position.z = -6.5;
          gp.position.z = STEPS[toStep].z;
          gp.position.x = 1.25;
          gp.rotation.y = Math.PI;
          current = gp;
          shots.two(STEPS[toStep].z);
          await speak(o.guest.lines || [], s.guest);
          if (!alive()) return;
        }
      }
      if (st.skipped) {
        tweens.length = 0;
        if (o.guest) pr.position.z = -6.5; // whoever is still on the podium leaves below
        if (current === pr && s.guest) s.guest.group.position.z = 9; // the guest never made it on
        if (current !== pr) current.position.x = 1.25;
      }
      st.speech = false;
      st.skipped = false;

      // he steps aside, the flags go up
      st.say('', '');
      current.rotation.y = -Math.PI / 2;
      tween(current.position, 'z', -6.5, 2.4);
      tween(s, 'camMix', 1, 3);
      tween(s, 'raise', 1, 5.4);
      s.audio = fanfare();
      shots.flags();
      await st.wait(6);
      if (!alive()) return;
      tweens.length = 0;
      s.raise = 1;
      s.camMix = 1;
      shots.crane();
      await st.confirm();
      if (alive()) endCeremony();
    }

    // ---------- Chamonix 1924: the stadium's infield, Coubertin, the band, the fireworks (CHAMONIX.md 8.2, 8.3) ----------

    const T24 = {
      fin: { en: 'The first Winter Games are over.', nb: 'De første vinterlekene er over.' },
      closing: { en: 'Closing ceremony', nb: 'Avslutningsseremoni' },
    };
    /** Walk a figure to (x, z) in the set, facing where it goes; resolves when it is there (or the player presses on). */
    async function walkTo(st, f, x, z, speed = 1.25) {
      const p = f.group.position;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < 0.05) return;
      f.group.rotation.y = Math.atan2(-(z - p.z), x - p.x);
      const secs = d / speed;
      tween(p, 'x', x, secs);
      tween(p, 'z', z, secs);
      await st.wait(secs + 0.05);
      for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].obj === p) tweens.splice(i, 1);
      p.x = x;
      p.z = z;
    }

    async function ceremony1924(o, s, st, P, alive) {
      const dir = vgp.director;
      const cut = (c) => dir?.cut(c);
      const era = 1924;
      const pr = s.presenter;
      const TX = s.table.x;
      // the set wide, the range behind the town
      cut({ from: P(17, 4.5, 8), to: P(12.5, 3.2, 4.5), look: P(-3, 2.4, 0), fov: 42, seconds: 8 });
      await st.wait(3);
      if (!alive()) return;
      // the three in a row
      cut({ from: P(6.2, 1.8, 1.2), to: P(5.2, 1.7, -0.6), look: P(0, 1.35, 0), fov: 40, seconds: 6.5 });
      for (const i of [2, 1, 0]) {
        const p = o.podium[i];
        if (!p || !alive()) continue;
        const nation = vgp.nations.name(p.nation, era);
        st.say(vgp.t(TEXT.medal[i]), p.name === nation ? nation : `${p.name} · ${nation}`, vgp.nations.flag(p.nation, era, 64));
        await st.wait(2);
      }
      if (!alive()) return;
      // Coubertin takes a case from the table for each in turn, the third first and the winner last
      for (const i of [2, 1, 0]) {
        const p = o.podium[i];
        if (!p || !alive()) continue;
        st.say(vgp.t(TEXT.medal[i]), '');
        cut({ from: P(5.5, 1.9, 4.5), to: P(4.6, 1.8, 3.2), look: () => [s.g.position.x + pr.group.position.x, s.g.position.y + 1.3, pr.group.position.z], fov: 38, seconds: 6 });
        await walkTo(st, pr, TX - 0.8, s.cases[i].position.z);
        if (!alive()) return;
        s.cases[i].visible = false;
        const held = s.caseMesh(pr.armR, ...(s.presenter.hand || [0.1, -0.68, 0]));
        await walkTo(st, pr, TX - 0.8, 1.15 * (i === 2 ? 1 : -1));
        if (!alive()) return;
        await walkTo(st, pr, 1.0, STEPS[i].z + 0.05);
        if (!alive()) return;
        pr.group.rotation.y = Math.PI; // facing him
        const st2 = STEPS[i];
        cut({ from: P(3.4, 1.75, st2.z + 2.2), to: P(2.9, 1.7, st2.z + 1.7), look: P(0.5, 1.3, st2.z), fov: 30, seconds: 3.5 });
        s.reach = 0;
        tween(s, 'reach', -1.3, 0.5);
        await st.wait(0.7);
        if (!alive()) return;
        // the medal is handed over in its case, then a handshake
        held.parent?.remove(held);
        if (p.player) {
          const chest = window.__vgpJumper?.rig?.chest;
          if (chest) s.medals.push(s.caseMesh(chest, 0.3, -0.36, 0.08));
        } else if (s.people[i]) {
          s.medals.push(s.caseMesh(s.people[i].armR, 0.1, -0.68, 0));
          s.people[i].armR.rotation.z = -0.5;
        }
        await st.wait(0.9);
        tween(s, 'reach', 0, 0.6);
        await st.wait(0.6);
      }
      if (!alive()) return;
      // his words: a card
      st.say('', '');
      await walkTo(st, pr, 1.0, -3.2);
      if (!alive()) return;
      pr.group.rotation.y = Math.PI * 0.75;
      cut({ from: P(4.2, 1.9, -0.4), to: P(3.6, 1.8, -1.6), look: P(0.6, 1.5, -2.4), fov: 34, seconds: 10 });
      if (o.lines?.length) {
        if (vgp.film?.card) {
          st.layer.classList.add('mb-hidden');
          await vgp.film.card({ lines: o.lines, className: 'coubertin' });
          st.layer.classList.remove('mb-hidden');
        } else {
          for (const line of o.lines) {
            if (!alive()) break;
            st.say('Pierre de Coubertin', line);
            await st.wait(readTime(line));
          }
          st.say('', '');
        }
      }
      if (!alive()) return;
      // the flag goes up hand over hand while the band plays the winner's anthem; caps come off
      const winner = o.podium[0];
      const secs = Math.max(6, Math.min(26, vgp.sound24?.band(winner?.nation) || 9));
      s.playing = true;
      s.hoist = true;
      for (const c of s.caps) c.visible = false;
      tween(s, 'raise', 1, secs * 0.92);
      const pole = s.pole;
      cut({ from: P(2.8, 0.7, pole.z + 3.6), to: P(3.6, 0.9, pole.z + 4.6), look: P(pole.x, 3, pole.z + 1), lookTo: P(pole.x, 8.6, pole.z + 1), fov: 50, seconds: secs * 0.55 });
      await st.wait(secs * 0.55);
      if (!alive()) return;
      cut({ from: P(4.2, 1.9, -4.6), to: P(3.4, 1.8, -5.6), look: P(-1.6, 1.4, -7.4), fov: 38, seconds: secs * 0.45 + 1 });
      await st.wait(secs * 0.45 + 0.4);
      if (!alive()) return;
      tweens.length = 0;
      s.raise = 1;
      s.hoist = false;
      s.playing = false;
      for (const c of s.caps) c.visible = true;
      cut({ from: P(12, 3.4, 6), to: P(20, 9, 12), look: P(-3, 4, 0), lookTo: P(-3, 6, 0), fov: 44, seconds: 14 });
      await st.confirm();
      if (alive()) endCeremony();
    }

    /** Evening over the valley: fireworks over the range, the band's last chord, and a card. */
    async function finale1924(text) {
      endCeremony();
      if (!venue) return;
      const set = vgp.mont.stadium({ kit, sx: venue.arena?.site ?? hill.xAtHillDistance(game.config.hill.U + 22) });
      look('dusk');
      const starGeo = burstGeometry();
      const film = !!vgp.film?.on;
      const bursts = SPARKS.map((colour, i) => {
        const mat = new Basic({ color: film ? '#ffffff' : colour, transparent: true, depthWrite: false, fog: false, side: 2 });
        mat.blending = 2;
        const m = new Mesh(starGeo, mat);
        m.frustumCulled = false;
        set.g.add(m);
        return { m, t: 0, life: 1, size: 20, wait: 0.6 + i * 0.35 };
      });
      const st = stage('closing');
      st.layer.classList.add('night');
      const s = (show = { fin: true, g: set.g, unhide: set.unhide, bursts, film, saved: { skis: feetSkis.map((m) => m.visible), fov: camera.fov }, ui: st.layer, release: st.release, offKey: st.offKey });
      st.title.replaceChildren(el('small', '', vgp.t(T24.closing)), el('b', '', `${venue.games.city} ${venue.games.era}`));
      st.say('', text);
      vgp.sound24?.fireworks(16);
      await st.wait(9);
      if (show !== s) return;
      vgp.sound24?.chord();
      await st.wait(2.2);
      if (show !== s) return;
      st.layer.classList.add('mb-hidden');
      if (vgp.film?.card) await vgp.film.card({ lines: ['FIN DES JEUX — Chamonix, 5 février 1924', vgp.t(T24.fin)] });
      else {
        st.layer.classList.remove('mb-hidden');
        st.say('', `FIN DES JEUX — ${vgp.t(T24.fin)}`);
        await st.confirm();
      }
      if (show === s) endCeremony();
    }
    function finFrame(s, dt) {
      const gx = s.g.position.x;
      const gy = s.g.position.y;
      root.position.y -= 500; // the jumper is not in this picture
      camera.position.set(gx + 34, gy + 5, 10 + Math.sin(clock * 0.1) * 3);
      camera.up.set(0, 1, 0);
      camera.lookAt(target.set(gx - 600, gy + 210, -40));
      camera.fov = 50;
      camera.updateProjectionMatrix();
      for (const b of s.bursts) {
        if (b.wait > 0) {
          b.wait -= dt;
          b.m.visible = false;
          if (b.wait <= 0) {
            b.t = 0;
            b.life = 1.4 + Math.random() * 1;
            b.size = 50 + Math.random() * 50;
            b.m.position.set(gx - 500 - Math.random() * 400, gy + 160 + Math.random() * 200, (Math.random() - 0.5) * 700);
            if (!s.film) b.m.material.color.set(SPARKS[Math.floor(Math.random() * SPARKS.length)]);
          }
          continue;
        }
        b.t += dt;
        const u = Math.min(1, b.t / b.life);
        b.m.visible = true;
        b.m.scale.setScalar(b.size * (1 - (1 - u) * (1 - u)));
        b.m.position.y -= dt * 5 * u;
        b.m.material.opacity = 1 - u * u;
        if (u >= 1) b.wait = 0.3 + Math.random() * 1.1;
      }
    }

    async function closing(text) {
      if (venue?.games.era === 1924 && vgp.mont) return finale1924(text);
      if (!venue?.flame) return;
      endCeremony();
      const st = stage('closing');
      vgp.director?.dress(st.layer);
      const s = (show = { closing: true, g: new Group(), saved: { skis: feetSkis.map((m) => m.visible), fov: camera.fov }, ui: st.layer, release: st.release, offKey: st.offKey });
      st.title.replaceChildren(el('small', '', vgp.t({ en: 'Closing ceremony', nb: 'Avslutningsseremoni' })), el('b', '', `${venue.games.city} ${venue.games.era}`));
      st.say('', text);
      await st.wait(2.5);
      if (show !== s) return;
      tween(venue.flame, 'level', 0, 5);
      await st.wait(5.5);
      if (show !== s) return;
      await st.confirm();
      if (show === s) endCeremony();
    }


    // ---------- the closing ceremony for a jumper who won every gold ----------
    // Night in the stadium: the player marches down the outrun as his nation's flag bearer, the flag of the era
    // billowing over him and his team behind, fireworks overhead; then the flame goes out.

    /** One firework: a star of thin rays from a middle point, one unit long (it is scaled up as it opens). */
    function burstGeometry() {
      const pos = [];
      const idx = [];
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * Math.PI * 2;
        const y = Math.random() * 2 - 1;
        const r = Math.sqrt(1 - y * y);
        const d = [Math.cos(a) * r, y, Math.sin(a) * r];
        const side = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        const p1 = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]];
        const p2 = [d[1] * p1[2] - d[2] * p1[1], d[2] * p1[0] - d[0] * p1[2], d[0] * p1[1] - d[1] * p1[0]];
        for (const w of [p1, p2]) {
          const n = pos.length / 3;
          for (const [k, sgn] of [[0.15, -1], [0.15, 1], [1, 0.25], [1, -0.25]]) pos.push(d[0] * k + w[0] * 0.03 * sgn, d[1] * k + w[1] * 0.03 * sgn, d[2] * k + w[2] * 0.03 * sgn);
          idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
        }
      }
      return geometry(pos, null, idx);
    }
    const SPARKS = ['#ffd45a', '#ff5a4a', '#6fd0ff', '#8dff8a', '#ffffff', '#ff8af0', '#ffb347', '#ffd45a', '#ff5a4a', '#6fd0ff'];

    async function grandClosing(o) {
      if (!venue?.flame) return;
      endCeremony();
      const games = venue.games;
      look('dusk'); // the darkest light the hill has
      const g = new Group();
      const sx = venue.arena ? venue.arena.site : hill.xAtHillDistance(352);
      const gy = groundAt(sx, 0);

      // the flag: a cloth of many small squares, moved every frame, on a pole the bearer carries
      const NX = 14;
      const NY = 5;
      const pos = new Array((NX + 1) * (NY + 1) * 3).fill(0);
      const uv = [];
      const idx = [];
      for (let j = 0; j <= NY; j++) {
        for (let i = 0; i <= NX; i++) {
          uv.push(i / NX, 1 - j / NY);
          if (i && j) {
            const n = j * (NX + 1) + i;
            idx.push(n - NX - 2, n - 1, n, n - NX - 2, n, n - NX - 1);
          }
        }
      }
      const cloth = new Mesh(geometry(pos, uv, idx), new Basic({ map: texture(vgp.nations.flag(o.nation, games.era, 384)), side: 2, fog: false }));
      cloth.frustumCulled = false;
      const pole = part(g, '#d9d9d9', 0.07, 5, 0.07, 0, 0, 0, new Basic({ color: '#d9d9d9', fog: false }));
      g.add(cloth);

      // the team marches behind him
      const suit = SUITS[o.nation] || ['#888', '#444'];
      const team = [[-2.4, -0.9], [-2.4, 0.9], [-4, -0.9], [-4, 0.9], [-5.6, 0]].map(([dx, dz], i) => {
        const f = figure({ coat: suit[0], legs: suit[0], trim: suit[1], hair: i % 2 ? '#3a2a1c' : '#c9a35a', glove: suit[1], tall: 0.96 + (i % 3) * 0.03 });
        g.add(f.group);
        return { f, dx, dz };
      });

      // the fireworks
      const starGeo = burstGeometry();
      const bursts = SPARKS.map((colour, i) => {
        const mat = new Basic({ color: colour, transparent: true, depthWrite: false, fog: false, side: 2 });
        mat.blending = 2;
        const m = new Mesh(starGeo, mat);
        m.frustumCulled = false;
        g.add(m);
        return { m, t: 0, life: 1, size: 20, wait: i * 0.3 };
      });

      scene.add(g);
      const st = stage('closing');
      const dir = vgp.director;
      dir?.dress(st.layer);
      st.layer.classList.add('night');
      const saved = { skis: feetSkis.map((m) => m.visible), fov: camera.fov };
      for (const m of feetSkis) m.visible = false;
      const J = window.__vgpJumper;
      if (J?.anim) {
        J.anim.forceKey = 'stand';
        J.anim.forceSnap?.();
      }
      const s = (show = { grand: true, g, saved, ui: st.layer, release: st.release, offKey: st.offKey, cloth, pole, team, bursts, NX, NY, sx, gy, x: sx - 14, pace: 1.5, t: 0 });
      const alive = () => show === s;
      const bearer = () => [s.x, groundAt(s.x, 0) + 1.5, 0];
      st.title.replaceChildren(el('small', '', vgp.t({ en: 'Closing ceremony', nb: 'Avslutningsseremoni' })), el('b', '', `${games.city} ${games.era}`));
      s.audio = dir?.sting?.() || null;

      // 1. the stadium at night, the fireworks over it
      st.say('', o.lines[0] || '', vgp.nations.flag(o.nation, games.era, 64));
      // (from the floor of the arena, between the stands, looking up the hill into the sky)
      dir?.cut({ from: [sx + 75, groundAt(sx + 75, 10) + 15, 10], to: [sx + 48, groundAt(sx + 48, 5) + 9, 5], look: [sx - 60, gy + 60, 0], lookTo: [sx - 30, gy + 34, 0], fov: 56, seconds: 7 });
      await st.wait(6.5);
      if (!alive()) return;
      // 2. beside the flag bearer as he marches
      // (the cameras stand where he is now, not where a clock says he should be)
      const beside = (dx, up, z) => [s.x + dx, groundAt(s.x + dx, z) + up, z];
      dir?.cut({ from: beside(-4, 1.9, 8.5), to: beside(7, 1.7, 6.5), look: () => [s.x - 0.8, groundAt(s.x, 0) + 2.6, 0], fov: 44, seconds: 8 });
      await st.wait(7);
      if (!alive()) return;
      // 3. from low in front of him: the flag fills the sky
      st.say('', o.lines[1] || '');
      dir?.cut({ from: beside(18, 0.9, 6.2), to: beside(15, 1.1, 4.6), look: () => [s.x - 0.8, groundAt(s.x, 0) + 3.2, 0], fov: 46, seconds: 8 });
      await st.wait(7);
      if (!alive()) return;
      // 4. the flame goes out
      const top = venue.flame.top;
      const k = venue.flame.size || 1;
      const ax = sx - top.x;
      const az = -top.z;
      const al = Math.hypot(ax, az) || 1;
      st.say('', o.out || '');
      dir?.cut({ from: [top.x + (ax / al) * 130 * k, top.y - 4 * k, top.z + (az / al) * 130 * k], to: [top.x + (ax / al) * 90 * k, top.y, top.z + (az / al) * 90 * k], look: [top.x, top.y - 10 * k, top.z], fov: 46, seconds: 8 });
      await st.wait(2);
      if (!alive()) return;
      tween(venue.flame, 'level', 0, 5);
      await st.wait(6);
      if (!alive()) return;
      await st.confirm();
      if (alive()) endCeremony();
    }

    /** Every frame of that ceremony: the march, the cloth, the team, the fireworks. */
    function grandFrame(s, dt) {
      s.t += dt;
      s.x += s.pace * dt;
      const y = groundAt(s.x, 0);
      const step = s.t * 6.2;
      // the bearer
      v.set(s.x, y + (meshes[13].geometry.userData.vgpModel ? -0.042 : -0.012) + Math.abs(Math.sin(step)) * 0.035, 0);
      at.compose(v, q.setFromAxisAngle(yAxis, 0), scaleOne);
      jumperGroup.updateWorldMatrix(true, false);
      parentInverse.copy(jumperGroup.matrixWorld).invert();
      at.premultiply(parentInverse);
      at.decompose(root.position, root.quaternion, root.scale);
      // the pole in his hand, leaning a little forward; the cloth streams back from its top
      const px = s.x + 0.28;
      const pz = 0.36;
      const foot = y + 0.75;
      s.pole.position.set(px + 0.12, foot + 2.5, pz);
      s.pole.rotation.z = -0.05;
      const topY = foot + 4.95;
      const W = 3.6;
      const H = 2.3;
      const a = s.cloth.geometry.attributes.position.array;
      let n = 0;
      for (let j = 0; j <= s.NY; j++) {
        for (let i = 0; i <= s.NX; i++) {
          const u = i / s.NX;
          const w = j / s.NY;
          const wave = Math.sin(s.t * 6.5 - u * 7 + w * 1.3) * 0.34 * u + Math.sin(s.t * 11 - u * 13 + w * 3) * 0.1 * u;
          a[n++] = px + 0.24 - u * W + Math.cos(s.t * 6.5 - u * 7) * 0.06 * u;
          a[n++] = topY - w * H - u * u * 0.35 + Math.sin(s.t * 4.2 - u * 5) * 0.08 * u;
          a[n++] = pz + wave;
        }
      }
      s.cloth.geometry.attributes.position.needsUpdate = true;
      // the team
      for (const m of s.team) {
        const x = s.x + m.dx;
        m.f.group.position.set(x, groundAt(x, m.dz), m.dz);
        const swing = Math.sin(step + m.dx) * 0.5;
        m.f.legL.rotation.z = swing;
        m.f.legR.rotation.z = -swing;
        m.f.armL.rotation.z = -swing * 0.6;
        m.f.armR.rotation.z = swing * 0.6;
      }
      // the fireworks: each opens, fades, and goes off again somewhere else
      for (const b of s.bursts) {
        if (b.wait > 0) {
          b.wait -= dt;
          b.m.visible = false;
          if (b.wait <= 0) {
            b.t = 0;
            b.life = 1.3 + Math.random() * 0.9;
            b.size = 24 + Math.random() * 22;
            // over the stands on both sides and up the hill, far enough off to be seen whole
            b.m.position.set(s.sx - 150 + Math.random() * 190, s.gy + 46 + Math.random() * 50, (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 80));
            b.m.material.color.set(SPARKS[Math.floor(Math.random() * SPARKS.length)]);
          }
          continue;
        }
        b.t += dt;
        const u = Math.min(1, b.t / b.life);
        b.m.visible = true;
        b.m.scale.setScalar(b.size * (1 - (1 - u) * (1 - u)));
        b.m.position.y -= dt * 2.2 * u; // the sparks sink as they die
        b.m.material.opacity = 1 - u * u;
        if (u >= 1) b.wait = 0.2 + Math.random() * 0.9;
      }
    }

    vgp.venue = {
      enter,
      leave,
      ceremony,
      closing,
      grandClosing,
      paintRings,
      get current() { return venue?.games || null; },
      /** where the flame burns, and where on the outrun the podium goes (for the producer's shots) */
      get flameTop() { return venue?.flame?.top || null; },
      get site() { return venue?.arena?.site ?? null; },
      /** for the sets of other eras (olympic-mont.js) */
      tools: { kit, figure },
    };
  });
})();
