// The Olympic arenas: what stood around the two hills when the Games were there.
//
//   Holmenkollbakken, Oslo 1952     the in-run on a timber scaffold tower with a lift tower behind it, plank walls
//                                   along the track, grandstands down both sides of the landing hill and a bowl of
//                                   terraces round the outrun, a judges' tower, the royal stand, the nations' flags
//                                   on the rim. No floodlights, no wind nets, no advertising.
//   Lysgårdsbakken, Lillehammer     two hills side by side, laid on the hillside with no tower: the large hill and
//   1994                            the normal hill (the one not jumped on is drawn beside the other), a stadium of
//                                   stands round the shared outrun, the nations' flags on its rim.
//
// olympic-venue.js calls `vgp.arena.build(...)` when it dresses the hill and hands over its tools (the three.js
// classes it took from the scene, its box and picture helpers). Everything goes into the venue's one group.
// The shapes are drawn from what the two arenas are known to have looked like, not from plans.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const LIGHT = [0.38, 0.82, 0.42]; // where the (painted-on) light comes from
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const rgb = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

  /** Many boxes in one mesh: upright blocks and beams between two points, each with its own colour. */
  function boxes(kit) {
    const pos = [];
    const col = [];
    const idx = [];
    const SIGNS = [
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
      [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
      [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    ];
    /** c: the middle; ax, ay, az: half the box along each of its own three directions */
    function push(c, ax, ay, az, colour) {
      const [r, g, b] = rgb(colour);
      for (const face of SIGNS) {
        const n = pos.length / 3;
        const pts = face.map(([i, j, k]) => [c[0] + i * ax[0] + j * ay[0] + k * az[0], c[1] + i * ax[1] + j * ay[1] + k * az[1], c[2] + i * ax[2] + j * ay[2] + k * az[2]]);
        const nrm = norm(cross(sub(pts[1], pts[0]), sub(pts[3], pts[0])));
        const shade = 0.55 + 0.45 * Math.max(0, nrm[0] * LIGHT[0] + nrm[1] * LIGHT[1] + nrm[2] * LIGHT[2]);
        for (const p of pts) {
          pos.push(p[0], p[1], p[2]);
          col.push(r * shade, g * shade, b * shade);
        }
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    }
    return {
      block: (x, y, z, w, h, d, colour) => push([x, y, z], [w / 2, 0, 0], [0, h / 2, 0], [0, 0, d / 2], colour),
      /** A beam from a to b, `wide` across and `high` up (both `wide` when `high` is left out). */
      beam(a, b, wide, colour, high = wide) {
        const d = sub(b, a);
        const len = Math.hypot(d[0], d[1], d[2]);
        if (len < 0.01) return;
        const dir = mul(d, 1 / len);
        const side = norm(cross(Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], dir));
        const up = cross(dir, side);
        push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], mul(side, wide / 2), mul(up, high / 2), mul(dir, len / 2), colour);
      },
      mesh() {
        const m = new kit.Mesh(kit.geometry(pos, null, idx, col), new kit.Basic({ vertexColors: true }));
        m.frustumCulled = false;
        return m;
      },
    };
  }

  /** A strip of people seen from the stand opposite: the top half is the crowd, the bottom half the stand's front. */
  function paintCrowd(era) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const c = canvas.getContext('2d');
    const old = era === 1952;
    c.fillStyle = old ? '#6b665f' : '#6f7a88';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = old ? '#4a4037' : '#4d5766'; // the front of each step
    c.fillRect(0, 32, 512, 32);
    // 1952: dark coats and hats; 1994: bright anoraks and many small flags
    const coats = old ? ['#2b2622', '#3a3531', '#4b4239', '#27303a', '#5a4a3a', '#1f1f22'] : ['#c8102e', '#1d4fa0', '#f2f2f2', '#f0c020', '#1b7a3d', '#e56a1f', '#7b2fa0', '#111827'];
    let seed = old ? 52 : 94;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let x = 2; x < 512; x += 5) {
      for (let row = 0; row < 2; row++) {
        const px = x + rnd() * 3;
        const py = 6 + row * 13 + rnd() * 3;
        c.fillStyle = coats[Math.floor(rnd() * coats.length)];
        c.fillRect(px - 2, py, 4.4, 9);
        c.fillStyle = old && rnd() < 0.6 ? '#2a2420' : '#e4b592';
        c.fillRect(px - 1.2, py - 3.2, 2.6, 3.2);
        if (!old && rnd() < 0.16) {
          c.fillStyle = '#ba0c2f';
          c.fillRect(px + 2.2, py - 6, 4, 3);
          c.fillStyle = '#ffffff';
          c.fillRect(px + 3.2, py - 6, 0.9, 3);
        }
      }
    }
    return canvas;
  }

  vgp.arena = {
    /**
     * Build the era's arena round the hill that is there now.
     * o = { games, hill (id), group, restore, kit } -> { rimEnd, cauldron, site, hasStands } (places for the venue's
     * own things: the finish board, the cauldron, the ceremony)
     */
    build(o) {
      const { games, group, restore, kit } = o;
      const { game, Mesh, Group, Basic, geometry, texture, plane, groundAt } = kit;
      const { hill, scene } = game;
      const cfg = game.config.hill;
      const old = games.era === 1952;
      const X = (d) => hill.xAtHillDistance(d);

      // ---------- what was not there yet ----------
      // no advertising round an Olympic hill, no wind nets, and no boulders: the game strews them over its own hillside,
      // where the stands and the arena floor now are
      const gone = new Set(['banners', 'windNet', 'rocks']);
      if (old) for (const n of ['lamps', 'lampHalos', 'windows', 'structures', 'cars', 'halls', 'streets', 'valleyWindows', 'embankment', 'pierFront', 'plinth', 'windBarrier', 'windBarrierInner', 'buildingWall', 'buildingBack', 'buildingEnds', 'buildingPanels', 'canopy', 'canopyFins', 'roof', 'startWindows', 'timber']) gone.add(n);
      scene.getObjectByName('world')?.traverse((m) => {
        if (!gone.has(m.name) || !m.visible) return;
        m.visible = false;
        restore.push(() => (m.visible = true));
      });

      // ---------- room among the trees ----------
      /** Take away every tree for which inside(x, z) holds (the forest is the game's: instanced trees). */
      function fell(inside) {
        const forest = scene.getObjectByName('forest');
        const first = forest?.children.find((m) => m.isInstancedMesh);
        if (!first) return;
        const M = new first.matrix.constructor();
        const none = new first.matrix.constructor().makeScale(0, 0, 0);
        for (const m of forest.children) {
          if (!m.isInstancedMesh) continue;
          let changed = false;
          for (let i = 0; i < m.count; i++) {
            m.getMatrixAt(i, M);
            if (M.elements[0] === 0 || !inside(M.elements[12], M.elements[14])) continue;
            m.setMatrixAt(i, none);
            changed = true;
          }
          if (changed) m.instanceMatrix.needsUpdate = true;
        }
      }

      // ---------- the stands: down the sides of the landing hill and round the outrun ----------
      const ROWS = old ? 13 : 10;
      const DEPTH = 3.1;
      const RISE = 1.9;
      const GAP = 5;
      const dTop = old ? cfg.K * 0.72 : cfg.K * 0.82; // where the side stands begin, up the hill
      const dEnd = cfg.end; // where the bowl's middle is: the very end, so its rows stand behind the run-out
      // Lillehammer: the other hill lies on this side (always the jumper's right: the forest stands close on the left.
      // That is where the large hill is seen from the normal hill; from the large hill the pair is mirrored)
      const twinSide = old ? 0 : 1;

      // the line the front row follows: [x, z, outward x, outward z]
      const path = [];
      const xC = X(dEnd);
      const R = hill.halfWidthAt(xC) + GAP;
      const sideNodes = (side) => {
        const nodes = [];
        for (let d = dTop; d < dEnd - 1; d += (dEnd - dTop) / 14) nodes.push([X(d), side * (hill.halfWidthAt(X(d)) + GAP), 0, side]);
        return nodes;
      };
      if (twinSide !== 1) path.push(...sideNodes(1));
      const a0 = twinSide === 1 ? Math.PI * 0.2 : Math.PI / 2;
      const a1 = twinSide === -1 ? -Math.PI * 0.2 : -Math.PI / 2;
      for (let i = 0; i <= 18; i++) {
        const a = a0 + ((a1 - a0) * i) / 18;
        path.push([xC + Math.cos(a) * R, Math.sin(a) * R, Math.cos(a), Math.sin(a)]);
      }
      if (twinSide !== -1) path.push(...sideNodes(-1).reverse());

      const pos = [];
      const uv = [];
      const idx = [];
      const wall = boxes(kit);
      const rim = []; // the top of the last row: [x, y, z]
      let run = 0;
      const base = path.map(([x, z]) => groundAt(x, z) + 0.3);
      path.forEach(([x, z, nx, nz], i) => {
        if (i) run += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]);
        const u = run / 46;
        for (let r = 0; r < ROWS; r++) {
          const y0 = base[i] + r * RISE;
          const inX = x + nx * r * DEPTH;
          const inZ = z + nz * r * DEPTH;
          const outX = x + nx * (r + 1) * DEPTH;
          const outZ = z + nz * (r + 1) * DEPTH;
          // the front of the step, then the step itself with the people on it
          pos.push(inX, y0, inZ, inX, y0 + RISE, inZ, inX, y0 + RISE, inZ, outX, y0 + RISE + 2.6, outZ);
          uv.push(u, 0, u, 0.48, u, 0.52, u, 1);
          if (i) {
            const n = (i * ROWS + r) * 4;
            const p = n - ROWS * 4;
            idx.push(p, n, n + 1, p, n + 1, p + 1, p + 2, n + 2, n + 3, p + 2, n + 3, p + 3);
          }
        }
        const top = [x + nx * ROWS * DEPTH, base[i] + ROWS * RISE + 2.6, z + nz * ROWS * DEPTH];
        if (i) wall.beam([rim[i - 1][0], rim[i - 1][1] - 9, rim[i - 1][2]], [top[0], top[1] - 9, top[2]], 0.8, old ? '#5b4a3a' : '#9aa3ad', 18);
        rim.push(top);
      });
      const reach = ROWS * DEPTH + 14;
      fell((x, z) => path.some(([px, pz, nx, nz]) => {
        const along = (x - px) * nx + (z - pz) * nz; // how far out from the front row
        return along > -6 && along < reach && Math.hypot(x - px - nx * along, z - pz - nz * along) < 30;
      }));
      const crowd = texture(paintCrowd(games.era));
      crowd.wrapS = 1000;
      const stands = new Mesh(geometry(pos, uv, idx), new Basic({ map: crowd, side: 2 }));
      stands.frustumCulled = false;
      group.add(stands, wall.mesh());

      // the nations' flags on the rim, each on its pole
      const nations = vgp.nations.list.filter((n) => !n.barred);
      const poles = boxes(kit);
      nations.forEach((n, k) => {
        const at = rim[Math.round(((k + 0.5) / nations.length) * (rim.length - 1))];
        poles.block(at[0], at[1] + 6, at[2], 0.35, 12, 0.35, '#e8e8e8');
        const flag = new Mesh(plane(7.5, 5), new Basic({ map: texture(vgp.nations.flag(n.code, games.era, 96)), side: 2 }));
        flag.position.set(at[0] + 3.9, at[1] + 9.3, at[2]);
        group.add(flag);
      });

      // ---------- Holmenkollen 1952 ----------
      if (old) {
        const B = boxes(kit);
        const WOOD = '#8a623a';
        const DARK = '#5b4028';
        const PALE = '#a9825a';
        const v = game.jumper.pos.clone();
        const at = (s) => {
          hill.inrunPoint(s, v);
          return [v.x, v.y];
        };
        const topS = hill.gateS + 9;
        const HALF = 7.2;
        const LEVEL = 13;

        // plank walls along the track, and the deck's edge beams
        for (let s = 0; s < topS; s += 6) {
          const [x0, y0] = at(s);
          const [x1, y1] = at(Math.min(topS, s + 6));
          for (const side of [-1, 1]) {
            B.beam([x0, y0 + 0.9, side * HALF], [x1, y1 + 0.9, side * HALF], 0.5, s % 12 ? WOOD : PALE, 3.4);
            B.beam([x0, y0 - 1.4, side * (HALF - 0.6)], [x1, y1 - 1.4, side * (HALF - 0.6)], 1.1, DARK, 1.3);
          }
          B.beam([x0, y0 - 1.1, 0], [x1, y1 - 1.1, 0], HALF * 2, DARK, 0.5); // the deck from below
        }

        // the scaffold: a pair of legs every few metres, tied with ledgers and braces
        const bents = [];
        for (let s = 16; s <= topS; s += 13) {
          const [x, y] = at(s);
          const g = Math.min(groundAt(x, -HALF), groundAt(x, HALF)) - 0.5;
          if (y - g < 4) continue;
          const levels = [];
          for (let L = Math.ceil((g + 5) / LEVEL) * LEVEL; L < y - 4; L += LEVEL) levels.push(L);
          for (const side of [-1, 1]) B.beam([x, g, side * (HALF - 0.6)], [x, y - 1.4, side * (HALF - 0.6)], 1.1, WOOD);
          B.beam([x, y - 1.9, -HALF], [x, y - 1.9, HALF], 0.9, DARK);
          levels.forEach((L, k) => {
            B.beam([x, L, -HALF + 0.6], [x, L, HALF - 0.6], 0.7, DARK);
            const below = k ? levels[k - 1] : g;
            B.beam([x, below, -HALF + 0.6], [x, L, HALF - 0.6], 0.5, PALE);
            B.beam([x, below, HALF - 0.6], [x, L, -HALF + 0.6], 0.5, PALE);
          });
          bents.push({ x, y, g, levels });
        }
        bents.forEach((b, i) => {
          const n = bents[i + 1];
          if (!n) return;
          for (const side of [-1, 1]) {
            const z = side * (HALF - 0.6);
            for (const L of b.levels) if (n.levels.includes(L)) B.beam([b.x, L, z], [n.x, L, z], 0.6, DARK);
            B.beam([b.x, b.g, z], [n.x, n.y - 2, z], 0.5, PALE); // one long brace a bay
          }
        });

        // the start hut on top, and the lift tower behind it with the flag
        const [tx, ty] = at(topS);
        for (const side of [-1, 1]) for (const dx of [0, -11]) B.beam([tx + dx, ty, side * HALF], [tx + dx, ty + 8, side * HALF], 0.7, DARK);
        B.block(tx - 5.5, ty + 8.6, 0, 14, 1, 17, DARK);
        B.block(tx - 5.5, ty + 9.6, 0, 9, 1.2, 12, WOOD);
        B.block(tx - 11.5, ty + 4, 0, 0.6, 8, 14.4, WOOD);
        const lx = tx - 17;
        const lg = groundAt(lx, 0) - 0.5;
        const lTop = ty + 19;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.beam([lx + sx * 3.5, lg, sz * 3.5], [lx + sx * 3.5, lTop, sz * 3.5], 0.9, WOOD);
        for (let L = Math.ceil((lg + 5) / LEVEL) * LEVEL; L < lTop; L += LEVEL) {
          for (const s of [-1, 1]) {
            B.beam([lx - 3.5, L, s * 3.5], [lx + 3.5, L, s * 3.5], 0.6, DARK);
            B.beam([lx + s * 3.5, L, -3.5], [lx + s * 3.5, L, 3.5], 0.6, DARK);
            B.beam([lx - 3.5, L - LEVEL, s * 3.5], [lx + 3.5, L, s * 3.5], 0.45, PALE);
            B.beam([lx + s * 3.5, L - LEVEL, -3.5], [lx + s * 3.5, L, 3.5], 0.45, PALE);
          }
        }
        B.block(lx, lTop + 3, 0, 9, 6, 9, WOOD);
        B.block(lx, lTop + 6.6, 0, 10.5, 1.2, 10.5, DARK);
        B.block(lx, lTop + 14, 0, 0.35, 14, 0.35, '#e8e8e8');
        B.beam([lx, ty + 4, 0], [tx - 11.5, ty + 4, 0], 3, DARK, 0.5); // the gangway to the start
        const topFlag = new Mesh(plane(9, 6.5), new Basic({ map: texture(vgp.nations.flag('NOR', 1952, 128)), side: 2 }));
        topFlag.position.set(lx + 4.7, lTop + 17.5, 0);
        group.add(topFlag);

        // the judges' tower beside the knoll: three open floors under a roof
        const jx = X(cfg.K * 0.45);
        const jz = hill.halfWidthAt(jx) + 16;
        const jg = groundAt(jx, jz) - 0.5;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.beam([jx + sx * 4.5, jg, jz + sz * 4.5], [jx + sx * 4.5, jg + 25, jz + sz * 4.5], 0.8, WOOD);
        for (const h of [7, 13, 19]) {
          B.block(jx, jg + h, jz, 10.6, 0.6, 10.6, DARK);
          B.block(jx, jg + h + 1.6, jz - 5.1, 10.6, 2.6, 0.4, PALE); // the rail facing the hill
        }
        B.block(jx, jg + 25.6, jz, 13, 1, 13, DARK);

        // the royal stand opposite: a covered box, draped in red
        const rz = -(hill.halfWidthAt(jx) + 15);
        const rg = groundAt(jx, rz) - 0.5;
        B.block(jx, rg + 2.5, rz, 16, 5, 9, PALE);
        B.block(jx, rg + 3.6, rz + 4.7, 16, 2.6, 0.4, '#a3182a');
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.beam([jx + sx * 7.5, rg + 5, rz + sz * 4], [jx + sx * 7.5, rg + 12, rz + sz * 4], 0.6, DARK);
        B.block(jx, rg + 12.5, rz, 18, 0.9, 11, '#7a1f1f');
        B.block(jx + 9.5, rg + 11, rz, 0.35, 22, 0.35, '#e8e8e8');
        const royal = new Mesh(plane(8, 5.6), new Basic({ map: texture(vgp.nations.flag('NOR', 1952, 128)), side: 2 }));
        royal.position.set(jx + 13.7, rg + 19, rz);
        group.add(royal);

        group.add(B.mesh(), poles.mesh());
      } else {
        // ---------- Lysgårdsbakken 1994: the other hill of the pair ----------
        const otherId = o.hill === 'k120' ? 'k90' : 'k120';
        const other = vgp.hills?.make(otherId);
        const oc = vgp.hills?.profiles[otherId];
        const B = boxes(kit);
        if (other && oc) {
          const xm = X(cfg.U);
          const xo = other.xAtHillDistance(oc.U);
          const dx = xm - xo;
          const dy = hill.groundY(xm) - other.groundY(xo);
          const D = twinSide * (hill.halfWidthAt(xm) + other.halfWidthAt(xo) + 14);
          const p2 = [];
          const c2 = [];
          const i2 = [];
          const SNOW = rgb('#fdfcf8');
          const EDGE = rgb('#d5dde8');
          const add = (x, y, z, c, k) => p2.push(x, y, z) && c2.push(c[0] * k, c[1] * k, c[2] * k);
          let rows = 0;
          // one line across the hill: it lies on the hillside wherever that is higher than the hill's own shape
          const ACROSS = [-1, -0.5, 0, 0.5, 1];
          const row = (x, y, hw) => {
            // (the game's snow is a coarse net out here, so look a good way up and down the hill too, and stay well clear)
            const ys = ACROSS.map((k) => Math.max(y, Math.max(...[-24, -12, 0, 12, 24].map((off) => groundAt(x + off, D + k * hw * 1.15))) + 4));
            const yy = Math.max(...ys);
            add(x, yy - 30, D - hw - 8, EDGE, 0.8);
            ACROSS.forEach((k) => add(x, yy, D + k * hw, SNOW, 0.96 + 0.04 * Math.abs(k)));
            add(x, yy - 30, D + hw + 8, EDGE, 0.8);
            if (rows) {
              const n = rows * 7;
              for (let k = 0; k < 6; k++) i2.push(n - 7 + k, n + k, n + k + 1, n - 7 + k, n + k + 1, n - 6 + k);
            }
            rows++;
            return yy;
          };
          fell((x, z) => x > dx - other.gateS - 30 && x < dx + other.xMax + 20 && Math.abs(z - D) < oc.halfWidthU + 22);
          // the in-run from the top down, then the landing hill and the way out
          const v = game.jumper.pos.clone();
          for (let s = other.gateS + 8; s > 0; s -= 6) {
            other.inrunPoint(s, v);
            const yy = row(v.x + dx, v.y + dy, 5);
            if (s < other.gateS + 2) for (const side of [-1, 1]) B.block(v.x + dx, yy + 0.9, D + side * 5.4, 6, 1.8, 0.5, '#c9d2dc');
          }
          other.inrunPoint(other.gateS + 4, v);
          B.block(v.x + dx - 3, Math.max(v.y + dy, groundAt(v.x + dx, D)) + 5, D, 14, 10, 16, '#dfe5ec'); // its start house
          B.block(v.x + dx - 3, Math.max(v.y + dy, groundAt(v.x + dx, D)) + 10.6, D, 16, 1.2, 18, '#5a6472');
          for (let d = 0; d <= oc.end - 20; d += 4) {
            const x = other.xAtHillDistance(d);
            const hw = other.halfWidthAt(x);
            const yy = row(x + dx, other.groundY(x) + dy, hw);
            if (d === Math.round(oc.K / 4) * 4) B.block(x + dx, yy + 0.25, D, 1.2, 0.3, hw * 2, '#d6213b'); // its K-line
            if (d > 8 && d < oc.U && d % 8 === 0) for (const side of [-1, 1]) B.block(x + dx, yy + 0.8, D + side * hw, 12.5, 1.5, 0.5, '#1d4fa0');
          }
          const twin = new Mesh(geometry(p2, null, i2, c2), new Basic({ vertexColors: true, side: 2 }));
          twin.frustumCulled = false;
          group.add(twin);
        }
        group.add(B.mesh(), poles.mesh());
      }

      // places for the venue's own things
      const mid = rim[Math.round((rim.length - 1) / 2)]; // the rim straight behind the finish
      const ci = Math.round((rim.length - 1) * (twinSide === -1 ? 0.3 : 0.7));
      fell((x, z) => Math.hypot(x - rim[ci][0] - path[ci][2] * 14, z - rim[ci][2] - path[ci][3] * 14) < 45);
      return {
        hasStands: true,
        rimEnd: { x: mid[0], y: mid[1], z: mid[2] },
        cauldron: { x: rim[ci][0] + path[ci][2] * 14, z: rim[ci][2] + path[ci][3] * 14 },
        site: X(cfg.U + (cfg.flatEnd - cfg.U) * 0.45),
        flagsFrom: cfg.K * 0.18,
        flagsTo: dTop - 4,
      };
    },
  };
})();
