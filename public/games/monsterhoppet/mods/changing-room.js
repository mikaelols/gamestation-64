// The changing room: where the jumper stands while the player picks his kit in the locker.
//
// A small wood-panelled room with lockers, a bench, a shelf with hooks, a boot rack, a poster and a lamp, built once
// (the first time the locker opens) somewhere high above the hill where nothing else is. The walls, floor and poster
// are painted here. The furnishing is modelled in Blender (assets/models/room.vgm, made by
// scripts/vikersund-models/room.py, read when the room is built); if that file does not load, the room gets the
// plain lockers, bench and lamp this file can build from boxes. While the locker is open the jumper stands in it, the camera
// looks at him, and his skis lean against the wall behind him in the picked design (they come off his feet, so they
// can be seen). Dragging across the room turns him round.
//
// No three.js of our own: the classes come from objects the game already has (a mesh, a material, a texture), and the
// lighting of the room is painted into its pictures (and worked into the colours of the modelled furnishing), so it
// looks the same whatever the weather outside.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const ROOM = { halfW: 3.4, back: -1.6, front: 5.2, height: 3.0 };
  const HOME = { x: 0, y: 2600, z: 0 }; // far above the hill, where nothing else is
  const SKI = { length: 2.5, width: 0.105, tip: 0.34, rise: 0.12, lean: 0.4 }; // lean: how far the tail stands out from the wall
  const SKI_X = [0.98, 1.27]; // where the two skis lean, to the jumper's right as seen from the camera
  const CAMERA = { x: 0.95, y: 1.45, z: 4.4 };
  /** What has to be in the picture: the jumper and the skis, in room metres. */
  const SHOW = { x0: -0.5, x1: 1.45, y0: -0.05, y1: 2.6 };

  // ---------- painting ----------

  const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const css = ([r, g, b], a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
  const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  /** Pine boards, with grain, knots and dark gaps. `across`: how many boards fit across the picture. */
  function pine(ctx, w, h, { across, horizontal = false, base = [214, 166, 110], seed = 1 }) {
    const rnd = rng(seed);
    const size = (horizontal ? h : w) / across;
    const long = horizontal ? w : h;
    for (let i = 0; i < across; i++) {
      const tint = 0.88 + 0.22 * rnd();
      const c = base.map((v) => Math.min(255, v * tint));
      const o = i * size;
      ctx.fillStyle = css(c);
      if (horizontal) ctx.fillRect(0, o, w, size);
      else ctx.fillRect(o, 0, size, h);
      // grain: long wavy lines along the board
      for (let k = 0; k < 18; k++) {
        const off = rnd() * size;
        const freq = 0.004 + rnd() * 0.012;
        const amp = 1 + rnd() * 4;
        const phase = rnd() * 6.28;
        ctx.strokeStyle = `rgba(120,64,22,${0.07 + 0.16 * rnd()})`;
        ctx.lineWidth = 0.8 + rnd() * 2;
        ctx.beginPath();
        for (let t = 0; t <= long; t += 16) {
          const across_ = o + off + Math.sin(t * freq + phase) * amp;
          if (horizontal) t ? ctx.lineTo(t, across_) : ctx.moveTo(t, across_);
          else t ? ctx.lineTo(across_, t) : ctx.moveTo(across_, t);
        }
        ctx.stroke();
      }
      // a knot or two
      for (let k = 0, n = rnd() > 0.45 ? 1 + (rnd() > 0.7) : 0; k < n; k++) {
        const a = o + size * (0.25 + 0.5 * rnd());
        const b = long * rnd();
        const [x, y] = horizontal ? [b, a] : [a, b];
        const r = 5 + rnd() * 9;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8);
        g.addColorStop(0, 'rgba(80,38,12,0.85)');
        g.addColorStop(0.45, 'rgba(120,62,24,0.5)');
        g.addColorStop(1, 'rgba(120,62,24,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        if (horizontal) ctx.ellipse(x, y, r * 2.4, r, 0, 0, 6.29);
        else ctx.ellipse(x, y, r, r * 2.4, 0, 0, 6.29);
        ctx.fill();
      }
      // the gap to the next board, and a lit edge
      ctx.fillStyle = 'rgba(60,30,10,0.55)';
      if (horizontal) ctx.fillRect(0, o, w, 3);
      else ctx.fillRect(o, 0, 3, h);
      ctx.fillStyle = 'rgba(255,236,200,0.25)';
      if (horizontal) ctx.fillRect(0, o + 3, w, 1.5);
      else ctx.fillRect(o + 3, 0, 1.5, h);
    }
  }

  /** Light painted on: everything is multiplied by `shade` (a gradient or a colour). */
  function light(ctx, w, h, shade) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  function radial(ctx, x, y, r0, r1, inner, outer) {
    const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    return g;
  }
  function linear(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([t, c]) => g.addColorStop(t, c));
    return g;
  }
  /** Darker along an edge, where wall meets floor or wall: `side` is 'bottom' | 'top' | 'left' | 'right'. */
  function edgeShade(ctx, w, h, side, depth, dark = 'rgb(120,112,104)') {
    const g =
      side === 'bottom' ? linear(ctx, 0, h, 0, h - depth, [[0, dark], [1, '#fff']])
      : side === 'top' ? linear(ctx, 0, 0, 0, depth, [[0, dark], [1, '#fff']])
      : side === 'left' ? linear(ctx, 0, 0, depth, 0, [[0, dark], [1, '#fff']])
      : linear(ctx, w, 0, w - depth, 0, [[0, dark], [1, '#fff']]);
    light(ctx, w, h, g);
  }

  function text(ctx, str, x, y, font, colour, align = 'center') {
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.fillText(str, x, y);
  }

  // ---------- the room ----------

  vgp.ready((game) => {
    const { scene, camera } = game;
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
    // the skis on his feet are meshes 12 and 14 (13 and 15 are the boots, which stay)
    const feetSkis = [meshes[12], meshes[14]];

    /** Quads into one geometry. Corners in order bottom-left, bottom-right, top-right, top-left, seen from the front. */
    function builder() {
      const p = [];
      const u = [];
      const idx = [];
      return {
        quad(a, b, c, d, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const n = p.length / 3;
          for (const v of [a, b, c, d]) p.push(v[0], v[1], v[2]);
          for (const t of uv) u.push(t[0], t[1]);
          idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
        },
        /** A box; `uvFront` maps the front face (+z), the other faces take the whole picture. */
        box(cx, cy, cz, w, h, d, uvFront) {
          const [x0, x1, y0, y1, z0, z1] = [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, cz - d / 2, cz + d / 2];
          this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uvFront); // front
          this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); // back
          this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); // left
          this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); // right
          this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); // top
          this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); // bottom
        },
        build() {
          const g = new Geometry();
          g.setAttribute('position', new Attribute(new Float32Array(p), 3));
          g.setAttribute('uv', new Attribute(new Float32Array(u), 2));
          g.setIndex(idx);
          g.computeBoundingSphere();
          return g;
        },
      };
    }
    const texture = (canvas) => {
      const t = new CanvasTexture(canvas);
      t.colorSpace = 'srgb';
      t.anisotropy = 4;
      return t;
    };
    const material = (opts) => new Basic({ fog: false, ...opts });

    let room = null;
    let lockerCanvas = null;
    let lockerTexture = null;
    let paintLockers = null;

    /** The furnishing built from boxes, as it was before it was modelled: what the room gets if room.vgm does not load. */
    function boxProps({ add }) {
      const { halfW: hw, back, front, height: H } = ROOM;
      // --- the lamp ---
      const lamp = builder();
      lamp.box(0.2, H - 0.03, 0.4, 1.7, 0.05, 0.3);
      add(lamp.build(), material({ color: 0xfffaf0, toneMapped: false }));

      // --- lockers along the back wall, left of the jumper: painted steel, vents, handles, number plates ---
      lockerCanvas = canvasOf(1024, 1024); // four doors side by side
      lockerTexture = texture(lockerCanvas);
      paintLockers = (bib) => {
        const c = lockerCanvas.getContext('2d');
        const numbers = [11, 12, bib, 14];
        for (let i = 0; i < 4; i++) {
          const x = i * 256;
          c.fillStyle = '#284a78';
          c.fillRect(x, 0, 256, 1024);
          c.fillStyle = linear(c, x, 0, x + 256, 0, [[0, 'rgba(255,255,255,0.10)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.18)']]);
          c.fillRect(x, 0, 256, 1024);
          c.strokeStyle = 'rgba(8,16,30,0.9)';
          c.lineWidth = 8;
          c.strokeRect(x + 4, 4, 248, 1016);
          for (const top of [70, 830]) {
            for (let s = 0; s < 6; s++) {
              c.fillStyle = 'rgba(6,12,24,0.85)';
              c.fillRect(x + 56, top + s * 18, 144, 8);
              c.fillStyle = 'rgba(160,190,230,0.35)';
              c.fillRect(x + 56, top + s * 18 + 8, 144, 2);
            }
          }
          // the handle
          c.fillStyle = '#b9c1cc';
          c.fillRect(x + 196, 440, 16, 150);
          c.fillStyle = 'rgba(255,255,255,0.7)';
          c.fillRect(x + 198, 444, 4, 142);
          // a brass number plate (the jumper's locker carries his bib number)
          c.fillStyle = i === 2 ? '#e6b93a' : '#b89846';
          c.fillRect(x + 78, 230, 100, 62);
          text(c, String(numbers[i]), x + 128, 262, '900 44px Arial, Helvetica, sans-serif', '#2a1d08');
          // floor's bounce light along the bottom, shade at the top
          c.fillStyle = linear(c, 0, 0, 0, 1024, [[0, 'rgba(0,0,0,0.25)'], [0.15, 'rgba(0,0,0,0)'], [0.92, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.4)']]);
          c.fillRect(x, 0, 256, 1024);
        }
        // the name on the jumper's own locker
        text(c, 'VGP', 2 * 256 + 128, 360, '700 34px Silkscreen, "Courier New", monospace', 'rgba(255,255,255,0.85)');
        lockerTexture.needsUpdate = true;
      };
      paintLockers(vgp.locker?.current().bib ?? 64);
      const lockers = builder();
      const lockerShell = builder();
      const LW = 0.5;
      for (let i = 0; i < 4; i++) {
        const cx = -2.95 + LW / 2 + i * LW;
        const u0 = i / 4;
        // the front carries a door; the shell (sides, top) is a plain colour
        lockers.quad([cx - LW / 2 + 0.01, 0.1, back + 0.46], [cx + LW / 2 - 0.01, 0.1, back + 0.46], [cx + LW / 2 - 0.01, 1.98, back + 0.46], [cx - LW / 2 + 0.01, 1.98, back + 0.46], [[u0, 0], [u0 + 0.25, 0], [u0 + 0.25, 1], [u0, 1]]);
      }
      lockerShell.box(-2.95 + LW * 2, 1.04, back + 0.225, LW * 4 + 0.04, 2.08, 0.45);
      add(lockers.build(), material({ map: lockerTexture }), 1);
      add(lockerShell.build(), material({ color: 0x14243d }));
      const plinth = builder();
      plinth.box(-2.95 + LW * 2, 0.05, back + 0.24, LW * 4 + 0.04, 0.1, 0.44);
      add(plinth.build(), material({ color: 0x0b0f17 }));

      // --- a bench in front of them ---
      const benchC = canvasOf(512, 128);
      pine(benchC.getContext('2d'), 512, 128, { across: 3, horizontal: true, base: [222, 172, 112], seed: 9 });
      const seat = builder();
      seat.box(-1.85, 0.46, -0.92, 1.8, 0.05, 0.38);
      add(seat.build(), material({ map: texture(benchC) }));
      const legs = builder();
      for (const x of [-2.6, -1.1]) {
        legs.box(x, 0.22, -1.06, 0.05, 0.44, 0.05);
        legs.box(x, 0.22, -0.78, 0.05, 0.44, 0.05);
        legs.box(x, 0.05, -0.92, 0.05, 0.04, 0.32);
      }
      add(legs.build(), material({ color: 0x1b1e24 }));
    }

    /**
     * The furnishing modelled in Blender. `parts` are drawn unlit like the rest of the room: their colours carry the
     * light. `roomWood` also takes a picture of pine boards (each plank is laid on one painted board), `roomGlow` is
     * the lamp. `meta.plates` says where the lockers' number plates and the jumper's name card go: those are painted
     * here, so his locker can carry his bib number.
     */
    function modelProps({ group, blobMat }, { parts, meta }) {
      if (!parts.room) throw new Error('no room in the file');
      const props = new Group();
      const put = (geometry, mat, order) => {
        const m = new Mesh(geometry, mat);
        m.frustumCulled = false;
        if (order != null) m.renderOrder = order;
        props.add(m);
      };
      const geometryOf = (part) => {
        const g = new Geometry();
        g.setAttribute('position', new Attribute(part.position, 3));
        g.setAttribute('color', new Attribute(part.colour, 3));
        if (part.uv) g.setAttribute('uv', new Attribute(part.uv, 2));
        g.setIndex(new Attribute(part.index, 1));
        g.computeBoundingSphere();
        return g;
      };
      put(geometryOf(parts.room), material({ vertexColors: true }));
      if (parts.roomWood) {
        const boards = meta.wood?.boards || 8;
        const woodC = canvasOf(1024, 512);
        pine(woodC.getContext('2d'), 1024, 512, { across: boards, horizontal: true, base: [226, 176, 116], seed: 9 });
        put(geometryOf(parts.roomWood), material({ vertexColors: true, map: texture(woodC) }));
      }
      if (parts.roomGlow) put(geometryOf(parts.roomGlow), material({ vertexColors: true, toneMapped: false }));

      // the number plates and the name card: one strip of little pictures, a cell for each
      const plates = meta.plates || [];
      const CELL_H = 80;
      const widths = plates.map((p) => Math.round((CELL_H * p.size[0]) / p.size[1]));
      const total = widths.reduce((a, b) => a + b, 0) || 1;
      lockerCanvas = canvasOf(total, CELL_H);
      lockerTexture = texture(lockerCanvas);
      const quads = builder();
      let x0 = 0;
      const cells = plates.map((p, i) => {
        const [x, y, z] = p.at;
        const [w, h] = p.size;
        const u0 = x0 / total;
        const u1 = (x0 + widths[i]) / total;
        quads.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]]);
        const cell = { ...p, x: x0, w: widths[i] };
        x0 += widths[i];
        return cell;
      });
      if (plates.length) put(quads.build(), material({ map: lockerTexture }), 1);
      paintLockers = (bib) => {
        const c = lockerCanvas.getContext('2d');
        for (const cell of cells) {
          const mid = cell.x + cell.w / 2;
          if (cell.kind === 'name') {
            c.fillStyle = '#cfcdc4';
            c.fillRect(cell.x, 0, cell.w, CELL_H);
            c.strokeStyle = 'rgba(40,44,52,0.7)';
            c.lineWidth = 6;
            c.strokeRect(cell.x + 3, 3, cell.w - 6, CELL_H - 6);
            text(c, 'VGP', mid, CELL_H / 2 + 3, '700 50px Silkscreen, "Courier New", monospace', '#16233d');
            continue;
          }
          // a brass plate; the jumper's own is polished and carries his bib number
          c.fillStyle = cell.own ? '#d9ae36' : '#a58a3f';
          c.fillRect(cell.x, 0, cell.w, CELL_H);
          c.fillStyle = linear(c, 0, 0, 0, CELL_H, [[0, 'rgba(255,255,255,0.28)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.25)']]);
          c.fillRect(cell.x, 0, cell.w, CELL_H);
          c.strokeStyle = 'rgba(60,40,8,0.6)';
          c.lineWidth = 4;
          c.strokeRect(cell.x + 2, 2, cell.w - 4, CELL_H - 4);
          for (const dx of [10, cell.w - 10]) {
            c.fillStyle = 'rgba(50,34,8,0.75)'; // screws
            c.beginPath();
            c.arc(cell.x + dx, CELL_H / 2, 3.5, 0, 6.29);
            c.fill();
          }
          text(c, String(cell.own ? bib : 11 + cell.locker), mid, CELL_H / 2 + 4, '900 56px Arial, Helvetica, sans-serif', '#2a1d08');
        }
        lockerTexture.needsUpdate = true;
      };

      // soft shadows: on the floor under what the file says stands there, on the back wall behind what hangs there
      if (meta.shadows?.length) {
        const blobs = builder();
        for (const [cx, cz, w, d] of meta.shadows) blobs.quad([cx - w / 2, 0.004, cz + d / 2], [cx + w / 2, 0.004, cz + d / 2], [cx + w / 2, 0.004, cz - d / 2], [cx - w / 2, 0.004, cz - d / 2]);
        put(blobs.build(), blobMat, 2);
      }
      if (meta.wallShadows?.length) {
        const blobs = builder();
        const z = ROOM.back + 0.004;
        for (const [cx, cy, w, h] of meta.wallShadows) blobs.quad([cx - w / 2, cy - h / 2, z], [cx + w / 2, cy - h / 2, z], [cx + w / 2, cy + h / 2, z], [cx - w / 2, cy + h / 2, z]);
        put(blobs.build(), material({ map: blobMat.map, transparent: true, depthWrite: false, opacity: 0.6 }), 2);
      }
      group.add(props);
    }

    /** Furnish a new room: with the modelled props, or with the box-built ones if those cannot be had. */
    function furnish(room) {
      const repaint = () => paintLockers?.(vgp.locker?.current().bib ?? 64);
      const boxes = () => {
        boxProps(room);
        repaint();
      };
      if (!vgp.modelFile) return boxes(); // jumper-models.js is off (?models=0) or missing
      vgp.modelFile
        .load('./assets/models/room.vgm')
        .then((file) => {
          modelProps(room, file);
          repaint();
        })
        .catch((err) => {
          console.warn('[vgp] the changing room\'s models could not be used: building its furnishing from boxes', err);
          boxes();
        });
    }

    function build() {
      const group = new Group();
      group.name = 'vgpChangingRoom';
      const { halfW: hw, back, front, height: H } = ROOM;
      const add = (geometry, mat, order) => {
        const m = new Mesh(geometry, mat);
        m.frustumCulled = false;
        if (order != null) m.renderOrder = order;
        group.add(m);
        return m;
      };

      // --- walls: pine boards, lit by a lamp over the middle of the room ---
      const backC = canvasOf(2048, 1024);
      {
        const c = backC.getContext('2d');
        pine(c, 2048, 1024, { across: 26, seed: 3 });
        light(c, 2048, 1024, radial(c, 1100, 40, 60, 1500, '#ffffff', 'rgb(118,104,92)'));
        edgeShade(c, 2048, 1024, 'bottom', 110);
        edgeShade(c, 2048, 1024, 'top', 70, 'rgb(170,160,150)');
        edgeShade(c, 2048, 1024, 'left', 140);
        edgeShade(c, 2048, 1024, 'right', 140);
      }
      const sideC = canvasOf(2048, 1024);
      {
        const c = sideC.getContext('2d');
        pine(c, 2048, 1024, { across: 30, seed: 5 });
        // the back corner (right of this picture) is further from the lamp's pool and in the corner's shade
        light(c, 2048, 1024, linear(c, 0, 0, 2048, 0, [[0, 'rgb(150,140,130)'], [0.55, 'rgb(205,196,186)'], [0.85, 'rgb(170,160,150)'], [1, 'rgb(110,102,96)']]));
        edgeShade(c, 2048, 1024, 'bottom', 110);
        edgeShade(c, 2048, 1024, 'top', 70, 'rgb(170,160,150)');
      }
      const ceilC = canvasOf(1024, 1024);
      {
        const c = ceilC.getContext('2d');
        c.fillStyle = '#e9e4dc';
        c.fillRect(0, 0, 1024, 1024);
        for (let y = 0; y < 1024; y += 64) {
          c.fillStyle = 'rgba(0,0,0,0.06)';
          c.fillRect(0, y, 1024, 2);
        }
        // the lamp's glow round where it hangs (x 0.2 m, z 0.4 m from the jumper)
        const lx = ((0.2 + hw) / (2 * hw)) * 1024;
        const ly = (1 - (0.4 - back) / (front - back)) * 1024;
        light(c, 1024, 1024, radial(c, lx, ly, 30, 700, '#ffffff', 'rgb(120,116,110)'));
      }
      const floorC = canvasOf(2048, 2048);
      {
        const c = floorC.getContext('2d');
        // planks along the room's width, ends staggered
        const rnd = rng(11);
        const rows = 18;
        const rowH = 2048 / rows;
        for (let r = 0; r < rows; r++) {
          let x = -rnd() * 600;
          while (x < 2048) {
            const len = 500 + rnd() * 700;
            const tint = 0.85 + 0.25 * rnd();
            c.save();
            c.beginPath();
            c.rect(x, r * rowH, len, rowH);
            c.clip();
            c.fillStyle = css([170 * tint, 112 * tint, 66 * tint]);
            c.fillRect(x, r * rowH, len, rowH);
            for (let k = 0; k < 9; k++) {
              c.strokeStyle = `rgba(90,44,14,${0.08 + 0.15 * rnd()})`;
              c.lineWidth = 1 + rnd() * 2;
              const y = r * rowH + rnd() * rowH;
              c.beginPath();
              c.moveTo(x, y);
              c.bezierCurveTo(x + len * 0.3, y + (rnd() - 0.5) * 10, x + len * 0.6, y + (rnd() - 0.5) * 10, x + len, y + (rnd() - 0.5) * 6);
              c.stroke();
            }
            c.restore();
            c.fillStyle = 'rgba(40,18,6,0.6)';
            c.fillRect(x, r * rowH, 3, rowH); // the joint
            x += len;
          }
          c.fillStyle = 'rgba(40,18,6,0.55)';
          c.fillRect(0, r * rowH, 2048, 3);
          c.fillStyle = 'rgba(255,220,170,0.18)';
          c.fillRect(0, r * rowH + 3, 2048, 2);
        }
        // a varnish sheen and the lamp's pool of light round the jumper
        const at = (x, z) => [((x + hw) / (2 * hw)) * 2048, ((z - back) / (front - back)) * 2048];
        const [jx, jz] = at(0, 0);
        light(c, 2048, 2048, radial(c, jx, jz, 120, 1500, '#ffffff', 'rgb(92,84,78)'));
        edgeShade(c, 2048, 2048, 'top', 160, 'rgb(90,84,80)');
        edgeShade(c, 2048, 2048, 'left', 160, 'rgb(110,102,96)');
        edgeShade(c, 2048, 2048, 'right', 160, 'rgb(110,102,96)');
        // a rubber mat where he stands, with the event's name on it
        const [mx0, mz0] = at(-0.9, -0.62);
        const [mx1, mz1] = at(0.9, 0.62);
        c.fillStyle = '#16233d';
        c.fillRect(mx0, mz0, mx1 - mx0, mz1 - mz0);
        c.strokeStyle = '#d9a72c';
        c.lineWidth = 6;
        c.strokeRect(mx0 + 14, mz0 + 14, mx1 - mx0 - 28, mz1 - mz0 - 28);
        for (let y = mz0 + 26; y < mz1 - 26; y += 10) {
          c.fillStyle = 'rgba(255,255,255,0.025)';
          c.fillRect(mx0 + 20, y, mx1 - mx0 - 40, 4);
        }
        text(c, 'VIKERSUND GP', (mx0 + mx1) / 2, mz1 - 54, '700 44px Silkscreen, "Courier New", monospace', 'rgba(232,236,244,0.85)');
        light(c, 2048, 2048, radial(c, (mx0 + mx1) / 2, (mz0 + mz1) / 2, 60, 520, '#ffffff', 'rgb(170,166,160)'));
      }

      const walls = builder();
      walls.quad([-hw, 0, back], [hw, 0, back], [hw, H, back], [-hw, H, back]);
      const wallMat = material({ map: texture(backC) });
      add(walls.build(), wallMat);
      // the side walls face into the room; the right one's picture is mirrored so the back corner's shade is at the back
      const rightWall = builder();
      rightWall.quad([hw, 0, back], [hw, 0, front], [hw, H, front], [hw, H, back], [[1, 0], [0, 0], [0, 1], [1, 1]]);
      const leftWall = builder();
      leftWall.quad([-hw, 0, front], [-hw, 0, back], [-hw, H, back], [-hw, H, front]);
      const sideMat = material({ map: texture(sideC) });
      add(leftWall.build(), sideMat);
      add(rightWall.build(), sideMat);
      const frontWall = builder();
      frontWall.quad([hw, 0, front], [-hw, 0, front], [-hw, H, front], [hw, H, front]);
      add(frontWall.build(), sideMat);
      const ceiling = builder();
      ceiling.quad([-hw, H, back], [hw, H, back], [hw, H, front], [-hw, H, front]);
      add(ceiling.build(), material({ map: texture(ceilC) }));
      const floor = builder();
      floor.quad([-hw, 0, front], [hw, 0, front], [hw, 0, back], [-hw, 0, back]);
      add(floor.build(), material({ map: texture(floorC) }));

      // --- a poster on the wall above the skis ---
      const posterC = canvasOf(512, 720);
      {
        const c = posterC.getContext('2d');
        c.fillStyle = linear(c, 0, 0, 0, 720, [[0, '#0c1b33'], [1, '#1f4f8a']]);
        c.fillRect(0, 0, 512, 720);
        // the hill: a white curve, a red take-off, a little jumper in flight
        c.fillStyle = '#eef3fa';
        c.beginPath();
        c.moveTo(0, 430);
        c.bezierCurveTo(140, 460, 260, 560, 512, 610);
        c.lineTo(512, 720);
        c.lineTo(0, 720);
        c.closePath();
        c.fill();
        c.fillStyle = '#c8102e';
        c.beginPath();
        c.moveTo(0, 360);
        c.lineTo(120, 410);
        c.lineTo(120, 430);
        c.lineTo(0, 382);
        c.closePath();
        c.fill();
        c.save();
        c.translate(300, 380);
        c.rotate(0.28);
        c.fillStyle = '#ffffff';
        c.fillRect(-40, -6, 80, 12); // body
        c.beginPath();
        c.arc(48, -2, 10, 0, 6.29);
        c.fill();
        c.fillStyle = '#f2c230';
        c.save();
        c.rotate(-0.25);
        c.fillRect(-60, 10, 130, 5);
        c.restore();
        c.save();
        c.rotate(0.25);
        c.fillRect(-60, 4, 130, 5);
        c.restore();
        c.restore();
        text(c, 'VIKERSUND', 256, 100, '700 64px Silkscreen, "Courier New", monospace', '#ffffff');
        text(c, 'GP', 256, 178, '700 86px Silkscreen, "Courier New", monospace', '#e4163c');
        text(c, '2026', 256, 660, '700 40px Silkscreen, "Courier New", monospace', '#16233d');
        c.strokeStyle = 'rgba(255,255,255,0.85)';
        c.lineWidth = 10;
        c.strokeRect(5, 5, 502, 710);
      }
      const poster = builder();
      poster.quad([1.85, 1.2, back + 0.01], [2.65, 1.2, back + 0.01], [2.65, 2.33, back + 0.01], [1.85, 2.33, back + 0.01]);
      add(poster.build(), material({ map: texture(posterC) }));

      // --- soft shadows on the floor: under the jumper, the bench and the lockers ---
      const blobC = canvasOf(256, 256);
      {
        const c = blobC.getContext('2d');
        const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
        g.addColorStop(0, 'rgba(0,0,0,0.6)');
        g.addColorStop(0.5, 'rgba(0,0,0,0.3)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 256);
      }
      const blobMat = material({ map: texture(blobC), transparent: true, depthWrite: false });
      const blobs = builder();
      const blob = (cx, cz, w, d, y = 0.004) => blobs.quad([cx - w / 2, y, cz + d / 2], [cx + w / 2, y, cz + d / 2], [cx + w / 2, y, cz - d / 2], [cx - w / 2, y, cz - d / 2]);
      blob(0, 0, 0.95, 0.75);
      blob(-1.85, -0.92, 2.2, 0.7);
      blob(-1.95, back + 0.5, 2.5, 0.5);
      for (const x of SKI_X) blob(x, back + SKI.lean * 0.55, 0.32, 0.55);
      add(blobs.build(), blobMat, 2);

      // --- the skis, leaning on the wall ---
      const skis = [];
      for (let i = 0; i < 2; i++) {
        const ski = new Group();
        const angle = Math.asin(SKI.lean / SKI.length);
        ski.position.set(SKI_X[i], 0, back + SKI.lean + 0.02);
        ski.rotation.set(-angle, (i ? 0.06 : -0.05), i ? 0.025 : -0.02);
        group.add(ski);
        skis.push(ski);
      }
      return { group, skis, wallMat, add, blobMat };
    }

    /**
     * One ski standing on its tail: the top sheet facing the room, the tip bending out from the wall.
     * This flat one is only used when the modelled ski is not there (see dressSkis).
     */
    function skiGeometry() {
      const { length: L, width: W, tip, rise } = SKI;
      const N = 30;
      const z = (s) => (s > L - tip ? rise * ((s - (L - tip)) / tip) ** 2 : 0);
      const half = (s) => {
        // a rounded tip and tail
        const t = Math.min(1, (L - s) / 0.09, s / 0.03 + 0.55);
        return (W / 2) * Math.max(0.3, Math.sqrt(Math.max(0, t)));
      };
      const top = builder();
      const edge = builder();
      // the ski's picture in the jumper kit: cell 12 = column 0, bottom row (u 0..0.25, v 0..0.25)
      const u0 = 0;
      const v0 = 0;
      for (let i = 0; i < N; i++) {
        const s0 = (L * i) / N;
        const s1 = (L * (i + 1)) / N;
        const a = u0 + 0.25 * (s0 / L);
        const b = u0 + 0.25 * (s1 / L);
        const h0 = half(s0);
        const h1 = half(s1);
        // tail at the bottom, tip at the top, read without a mirror: the picture's top edge is the ski's left
        top.quad([-h0, s0, z(s0)], [h0, s0, z(s0)], [h1, s1, z(s1)], [-h1, s1, z(s1)], [
          [a, v0 + 0.25],
          [a, v0],
          [b, v0],
          [b, v0 + 0.25],
        ]);
        const e0 = h0 + 0.006;
        const e1 = h1 + 0.006;
        edge.quad([-e0, s0 - 0.004, z(s0) - 0.006], [e0, s0 - 0.004, z(s0) - 0.006], [e1, s1 + 0.004, z(s1) - 0.006], [-e1, s1 + 0.004, z(s1) - 0.006]);
      }
      const binding = builder();
      binding.box(0, 1.16, 0.018, 0.074, 0.3, 0.026);
      binding.box(0, 0.9, 0.016, 0.07, 0.1, 0.022);
      return { top: top.build(), edge: edge.build(), binding: binding.build() };
    }

    let skiParts = null;
    let skiPartsModelled = false;
    function dressSkis() {
      const modelled = !!vgp.models?.on;
      if (!room || (skiParts && skiPartsModelled === modelled)) return;
      const kitTexture = vgp.kit?.texture;
      if (!kitTexture) return;
      for (const mesh of skiParts || []) {
        mesh.parent?.remove(mesh);
        mesh.geometry.dispose();
      }
      skiParts = [];
      skiPartsModelled = modelled;
      // The modelled ski (jumper-models.js), binding and all, in the jumper's own material so it takes the picked
      // design the same way. It lies along x with its top sheet up: stand it on its tail, the top sheet to the room.
      const model = modelled ? vgp.models.geometry('ski') : null;
      if (model && vgp.kit.tagGeometry) {
        vgp.kit.tagGeometry(model, 'ski');
        for (const ski of room.skis) {
          const mesh = new Mesh(model, feetSkis[0].material);
          mesh.frustumCulled = false;
          mesh.matrixAutoUpdate = false;
          mesh.matrix.makeBasis(new Vector(0, 1, 0), new Vector(0, 0, 1), new Vector(1, 0, 0)).setPosition(0, SKI.length * 0.4, 0);
          ski.add(mesh);
          skiParts.push(mesh);
        }
        return;
      }
      const geo = skiGeometry();
      const topMat = material({ map: kitTexture });
      const edgeMat = material({ color: 0x0d0f12 });
      const bindingMat = material({ color: 0x2b3038 });
      for (const ski of room.skis) {
        for (const [g, m] of [[geo.edge, edgeMat], [geo.top, topMat], [geo.binding, bindingMat]]) {
          const mesh = new Mesh(g, m);
          mesh.frustumCulled = false;
          ski.add(mesh);
          skiParts.push(mesh);
        }
      }
    }

    // ---------- being in it ----------

    let inside = false;
    let turn = 0; // the player's own turn of the jumper, radians
    let saved = null;
    const at = new Matrix();
    const local = new Matrix();
    const parentInverse = new Matrix();
    const q = new Quaternion();
    const yAxis = new Vector(0, 1, 0);
    const v = new Vector();
    const target = new Vector();
    const scaleOne = new Vector(1, 1, 1);

    function enter() {
      if (inside) return;
      if (!room) {
        room = build();
        scene.add(room.group);
        furnish(room);
      }
      dressSkis();
      paintLockers?.(vgp.locker?.current().bib ?? 64);
      inside = true;
      turn = 0;

      // Turn the whole room so the sun lights the jumper from the camera's side, like a studio light.
      const sun = scene.getObjectByName('sun');
      let yaw = 0;
      if (sun) {
        v.setFromMatrixPosition(sun.matrixWorld);
        if (sun.target) v.sub(target.setFromMatrixPosition(sun.target.matrixWorld));
        // the room's +z (towards the camera) should point 35 degrees off the sun's direction
        yaw = Math.atan2(v.x, v.z) + 0.6;
      }
      room.group.position.set(HOME.x, HOME.y, HOME.z);
      room.group.rotation.set(0, yaw, 0);
      room.group.visible = true;
      room.group.updateMatrixWorld(true);

      const snow = scene.getObjectByName('snowfall');
      saved = {
        snow: snow ? snow.visible : null,
        skis: feetSkis.map((m) => m.visible),
      };
      if (snow) snow.visible = false;
      for (const m of feetSkis) m.visible = false;
      const J = window.__vgpJumper;
      if (J?.anim) {
        J.anim.forceKey = 'stand';
        J.anim.forceSnap?.();
      }
    }

    function leave() {
      if (!inside) return;
      inside = false;
      room.group.visible = false;
      const snow = scene.getObjectByName('snowfall');
      if (snow && saved?.snow != null) snow.visible = saved.snow;
      feetSkis.forEach((m, i) => (m.visible = saved?.skis?.[i] ?? true));
      const J = window.__vgpJumper;
      if (J?.anim) {
        J.anim.forceKey = null;
        J.anim.forceSnap?.();
      }
      camera.clearViewOffset?.();
      camera.updateProjectionMatrix();
    }

    /**
     * Where the picture has room for the jumper: the part of the screen the locker's panel leaves free.
     * Returns { cx, cy, w, h } in CSS pixels of the canvas.
     */
    function freeArea(W, H) {
      const sheet = document.querySelector('.mb-sheet.vgp-locker');
      const r = sheet?.getBoundingClientRect();
      if (!r || !r.width) return { cx: W / 2, cy: H / 2, w: W, h: H };
      if (r.top > H * 0.25) return { cx: W / 2, cy: r.top / 2, w: W, h: r.top }; // panel at the bottom
      return { cx: (r.right + W) / 2, cy: H / 2, w: W - r.right, h: H }; // panel at the left
    }

    vgp.beforeRender(() => {
      if (!inside) return;
      // the jumper: standing on the mat, facing the camera, turned a little (and as far as the player drags him)
      const toCam = Math.atan2(-(CAMERA.z - 0), CAMERA.x - 0); // the rig looks along its own +x
      // (off his skis he stands on his soles: the modelled boot's sole is higher up in the ski's frame than the game's)
      local.compose(v.set(0, meshes[13].geometry.userData.vgpModel ? -0.042 : -0.012, 0), q.setFromAxisAngle(yAxis, toCam + 0.42 + turn), scaleOne);
      at.multiplyMatrices(room.group.matrixWorld, local);
      jumperGroup.updateWorldMatrix(true, false);
      parentInverse.copy(jumperGroup.matrixWorld).invert();
      at.premultiply(parentInverse);
      at.decompose(root.position, root.quaternion, root.scale);

      // the camera: inside the room, aimed at the middle of what has to be seen, zoomed to fit it into the free area
      const canvas = game.renderer.domElement;
      const W = canvas.clientWidth || 1;
      const H = canvas.clientHeight || 1;
      const free = freeArea(W, H);
      const cx = (SHOW.x0 + SHOW.x1) / 2;
      const cy = (SHOW.y0 + SHOW.y1) / 2;
      camera.position.set(CAMERA.x, CAMERA.y, CAMERA.z).applyMatrix4(room.group.matrixWorld);
      target.set(cx, cy, -0.25).applyMatrix4(room.group.matrixWorld);
      camera.up.set(0, 1, 0);
      camera.lookAt(target);
      const dist = Math.hypot(CAMERA.x - cx, CAMERA.y - cy, CAMERA.z + 0.25);
      const aspect = W / H;
      const needH = ((SHOW.y1 - SHOW.y0) * 1.12) / (free.h / H);
      const needW = ((SHOW.x1 - SHOW.x0) * 1.25) / (free.w / W) / aspect;
      const span = Math.max(needH, needW);
      camera.fov = Math.min(80, (2 * Math.atan(span / 2 / dist) * 180) / Math.PI);
      camera.aspect = aspect;
      // move the picture so its middle lands in the middle of the free area
      camera.setViewOffset(W, H, -(free.cx - W / 2), -(free.cy - H / 2), W, H);
    });

    vgp.on('locker', () => {
      if (inside) paintLockers?.(vgp.locker.current().bib);
    });
    vgp.on('models', () => {
      if (inside) dressSkis();
    });

    vgp.room = {
      enter,
      leave,
      /** Turn the jumper by dragging: pixels across the screen. */
      turnBy(px) {
        turn += px * 0.012;
      },
      get inside() {
        return inside;
      },
    };
  });
})();
