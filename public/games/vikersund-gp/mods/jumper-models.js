// Modelled shapes for the jumper of Vikersund GP: skis with bindings, boots, legs, body, arms with gloves, and a head
// with a helmet and goggles.
//
// The game builds its jumper from stretched balls and tubes. This file swaps the geometry of those 16 meshes for
// models made in Blender (vikersund-gp/models/, see the README). The meshes themselves stay, with their
// materials and their places in the rig, so everything that moves or paints the jumper works as before: the poses,
// the replay, the locker's pictures (jumper-kit.js).
//
// This file also reads model files for the others (`__vgp.modelFile.load`): the changing room's furnishing is one.
//
// The models come from two small files, assets/models/skis.vgm and jumper.vgm. Each holds a few named parts; a part
// is corners (position, normal, colour, zone) and triangles. Limbs and boots are modelled once, for the right side,
// and mirrored here for the left. The zone says how jumper-kit.js colours a corner: 0 the part's painted picture,
// 1 the corner's own colour (soles, buckles, bindings), 2 the part's second picture (the face).
//
// If a file does not load, or the jumper is not built the way this file expects (the game was rebuilt), the meshes
// keep the shapes the game gave them. `?models=0` turns this file off; `__vgp.models.set(false)` swaps back while
// the game runs.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  if (new URLSearchParams(location.search).get('models') === '0') return;

  const FILES = ['./assets/models/skis.vgm', './assets/models/jumper.vgm'];
  const SKI_TAIL = 1.0;
  const SKI_TIP = 1.5;
  const SKI_HALF_WIDTH = 0.0525;

  // ---------- reading a model file ----------

  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const LINEAR = Float32Array.from({ length: 256 }, (_, i) => srgbToLinear(i / 255));

  /**
   * A .vgm file's bytes -> { parts: { name: { position, normal, colour, zone, uv, index, min, max } }, meta }.
   * The arrays are typed arrays; `normal` and `uv` are null where the file leaves them out; `meta` is whatever else
   * the file's maker wanted its reader to know.
   */
  function parse(buffer) {
    const view = new DataView(buffer);
    if (buffer.byteLength < 12 || view.getUint32(0, true) !== 0x4d504756) throw new Error('not a model file');
    if (view.getUint32(4, true) !== 1) throw new Error('a model file of another version');
    const headerLength = view.getUint32(8, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 12, headerLength)));
    const base = 12 + headerLength;
    const parts = {};
    for (const [name, e] of Object.entries(header.parts)) {
      const n = e.verts;
      const at = (offset, bytes) => buffer.slice(base + offset, base + offset + bytes);
      const pos = new Uint16Array(at(e.pos, n * 6));
      const nrm = e.nrm == null ? null : new Int8Array(at(e.nrm, n * 4));
      const col = new Uint8Array(at(e.col, n * 4));
      const uvs = e.uv == null ? null : new Uint16Array(at(e.uv, n * 4));
      const index = new Uint16Array(at(e.idx, e.tris * 6));
      if (pos.length !== n * 3 || index.length !== e.tris * 3) throw new Error(`${name}: the file is cut short`);
      const position = new Float32Array(n * 3);
      const normal = nrm && new Float32Array(n * 3);
      const colour = new Float32Array(n * 3);
      const zone = new Float32Array(n);
      // uv between 0 and 1, or between the part's uvMin and uvMax when it has them (a picture repeated across a wall)
      const uv = uvs && (e.uvMin
        ? Float32Array.from(uvs, (v, i) => e.uvMin[i & 1] + (v / 65535) * (e.uvMax[i & 1] - e.uvMin[i & 1]))
        : Float32Array.from(uvs, (v) => v / 65535));
      for (let i = 0; i < n; i++) {
        for (let a = 0; a < 3; a++) {
          position[i * 3 + a] = e.min[a] + (pos[i * 3 + a] / 65535) * (e.max[a] - e.min[a]);
          if (normal) normal[i * 3 + a] = nrm[i * 4 + a] / 127;
          colour[i * 3 + a] = LINEAR[col[i * 4 + a]];
        }
        if (normal) {
          const len = Math.hypot(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]) || 1;
          for (let a = 0; a < 3; a++) normal[i * 3 + a] /= len;
        }
        zone[i] = col[i * 4 + 3];
      }
      for (const v of index) if (v >= n) throw new Error(`${name}: a triangle points outside the part`);
      parts[name] = { name, position, normal, colour, zone, uv, index, min: e.min, max: e.max };
    }
    return { parts, meta: header.meta || {} };
  }

  /** Fetch and read one model file. Rejects if it is missing or is not a model file. */
  async function loadFile(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return parse(await res.arrayBuffer());
  }
  vgp.modelFile = { load: loadFile };

  /** The same part for the other side of the body: z turned round. */
  function mirrored(part) {
    const flip = (src) => {
      const out = Float32Array.from(src);
      for (let i = 2; i < out.length; i += 3) out[i] = -out[i];
      return out;
    };
    const index = Uint16Array.from(part.index);
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    return { ...part, position: flip(part.position), normal: flip(part.normal), index };
  }

  const loaded = {}; // every part read so far, by name
  async function load(bust = '') {
    await Promise.all(
      FILES.map(async (url) => {
        try {
          Object.assign(loaded, (await loadFile(url + bust)).parts);
        } catch (err) {
          console.warn(`[vgp] ${url} did not load, the jumper keeps the game's own shapes there`, err);
        }
      }),
    );
  }
  const firstLoad = load(); // starts at once, while the game itself is still loading

  // Chamonix 1924 (vikersund-gp/CHAMONIX.md 4.5): the jumper of 1924 on the same rig, read when the event first asks
  const FILE_1924 = './assets/models/jumper-1924.vgm';
  const loaded24 = {};
  let loading24 = null;
  const load24 = () =>
    (loading24 ||= loadFile(FILE_1924)
      .then((file) => Object.assign(loaded24, file.parts))
      .catch((err) => {
        if (!/not a model file|404/.test(String(err?.message))) console.warn(`[vgp] ${FILE_1924} did not load: the 1924 jumper wears the modern shapes`, err);
      }));

  // ---------- putting the parts on the jumper ----------

  vgp.ready(async (game) => {
    await firstLoad;
    const rig = window.__vgpJumper?.rig;
    const meshOf = (group, skip = []) => group?.children?.filter((c) => c.isMesh && !skip.includes(c)) || [];
    // the jumper we know: 16 meshes, each where the game's own builder puts it
    const slots = rig && {
      hips: [meshOf(rig.pelvis)[0]],
      chest: [meshOf(rig.chest)[0]],
      head: [meshOf(rig.head)[0]],
      lens: [meshOf(rig.head)[1]],
      thigh: rig.thigh?.map((g) => meshOf(g)[0]),
      shin: rig.shin?.map((g) => meshOf(g)[0]),
      upperArm: rig.upperArm?.map((g) => meshOf(g)[0]),
      foreArm: rig.foreArm?.map((g) => meshOf(g)[0]),
      ski: rig.skiMesh,
      boot: rig.ski?.map((g) => meshOf(g, rig.skiMesh)[0]),
    };
    const known =
      rig &&
      rig.meshes?.length === 16 &&
      Array.isArray(rig.skiGeo) &&
      typeof rig.skiGeo[0]?.setBend === 'function' &&
      Object.values(slots).every((list) => Array.isArray(list) && list.length && list.every((m) => m?.isMesh && rig.meshes.includes(m)));
    if (!known) {
      console.warn('[vgp] the jumper is not built as jumper-models.js expects: keeping the game\'s own shapes');
      return;
    }

    const Geometry = slots.hips[0].geometry.constructor;
    const Attribute = slots.hips[0].geometry.attributes.position.constructor;

    /** A part as a geometry the game's materials can draw (and jumper-kit.js can paint). */
    function geometryOf(part) {
      const g = new Geometry();
      g.setAttribute('position', new Attribute(Float32Array.from(part.position), 3));
      g.setAttribute('normal', new Attribute(part.normal, 3));
      if (part.name !== 'lens') {
        g.setAttribute('color', new Attribute(part.colour, 3));
        g.setAttribute('aZone', new Attribute(part.zone, 1));
      }
      g.setIndex(new Attribute(part.index, 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      g.userData.vgpModel = part.name;
      return g;
    }

    // ----- the skis bend and tremble as the game's own do -----
    // The game bends its ski geometry every frame (setBend on rig.skiGeo). We listen in on the numbers and bend ours
    // the same way: up or down along the length, growing towards tip and tail, plus a twist of the front half.
    const skiProto = Object.getPrototypeOf(rig.skiGeo[0]);
    if (!skiProto.vgpWrapped) {
      const setBend = skiProto.setBend;
      skiProto.setBend = function (...args) {
        this.vgpBend = args;
        return setBend.apply(this, args);
      };
      skiProto.vgpWrapped = true;
    }
    function bendSki(ski, [front, back, wave, shake, twist]) {
      const last = ski.bend;
      if (last && last[0] === front && last[1] === back && last[2] === wave && last[3] === shake && last[4] === twist) return;
      ski.bend = [front, back, wave, shake, twist];
      const pos = ski.geometry.attributes.position;
      const a = pos.array;
      const { rest, hold } = ski;
      for (let i = 0; i < pos.count; i++) {
        const x = rest[i * 3];
        let d;
        let turn = 0;
        if (x > 0) {
          const t = x / SKI_TIP;
          d = front * t * t + wave * t * t * t + shake * Math.sin(t * 5.2) * t;
          turn = twist * t * t * Math.max(-1, Math.min(1, rest[i * 3 + 2] / SKI_HALF_WIDTH));
        } else {
          const t = -x / SKI_TAIL;
          d = back * t * t + wave * 0.4 * t * t * t - shake * 0.5 * Math.sin(t * 4.1) * t;
        }
        a[i * 3 + 1] = rest[i * 3 + 1] + (d + turn) * hold[i];
      }
      pos.needsUpdate = true;
    }

    // ----- the suit flutters in the wind as the game's own does -----
    // The game moves the corners of its suit meshes in and out along their normals (rig.flutterables). Ours get the
    // same treatment, with the game's own weights: most in the middle of a limb, on the back and the belly.
    const FLUTTER = {
      hips: (x, y, z, nx, ny, nz) => Math.min(1, Math.max(0, (y + 0.05) / 0.3)) * (0.4 + 0.6 * Math.abs(nx + nz * 0.3)),
      chest: (x, y, z, nx) => Math.min(1, Math.max(0, 1 - Math.abs(y - 0.02) / 0.22)) * (0.4 + 0.6 * Math.max(0, -nx)),
      thigh: (x, y) => Math.max(0, Math.sin((Math.min(0, Math.max(-0.43, y)) / -0.43) * Math.PI)),
      upperArm: (x, y) => Math.max(0, Math.sin((Math.min(0, Math.max(-0.3, y)) / -0.3) * Math.PI)) * 0.8,
    };
    function flutterOf(name, geometry) {
      const weigh = FLUTTER[name];
      if (!weigh) return null;
      const pos = geometry.attributes.position;
      const nrm = geometry.attributes.normal;
      const zone = geometry.attributes.aZone.array;
      const n = pos.count;
      // corners that share a place must move together, or the cloth would tear along its hard edges
      const sum = new Map();
      const keyOf = (i) => `${Math.round(pos.getX(i) * 2e4)},${Math.round(pos.getY(i) * 2e4)},${Math.round(pos.getZ(i) * 2e4)}`;
      for (let i = 0; i < n; i++) {
        const k = keyOf(i);
        const s = sum.get(k) || sum.set(k, [0, 0, 0, false]).get(k);
        s[0] += nrm.getX(i);
        s[1] += nrm.getY(i);
        s[2] += nrm.getZ(i);
        if (zone[i] !== 0) s[3] = true; // anything that is not cloth holds its place
      }
      const dir = new Float32Array(n * 3);
      const weight = new Float32Array(n);
      const phase = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const s = sum.get(keyOf(i));
        const len = Math.hypot(s[0], s[1], s[2]) || 1;
        dir.set([s[0] / len, s[1] / len, s[2] / len], i * 3);
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        weight[i] = s[3] ? 0 : weigh(x, y, z, dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2]);
        phase[i] = x * 9.1 + y * 13.7 + z * 7.3;
      }
      const direction = new Attribute(dir, 3);
      // the game asks its entry's `geo` for 'position' and 'normal': it gets our position and the shared directions
      return { geo: { getAttribute: (what) => (what === 'position' ? pos : direction) }, base: Float32Array.from(pos.array), weight, phase };
    }

    // ----- swapping -----
    let on = false;
    let swaps = []; // { mesh, name, ours, theirs }
    let skis = []; // { geometry, rest, hold, bend }
    let flutter = [];
    const gameFlutter = rig.flutterables;

    let source = loaded; // the modern parts, or those of 1924
    function build() {
      swaps = [];
      skis = [];
      flutter = [];
      for (const [name, meshes] of Object.entries(slots)) {
        const part = source[name];
        if (!part) continue;
        meshes.forEach((mesh, side) => {
          // side 0 is the jumper's left (-z), 1 his right; single parts and the skis are the same either way
          const ours = geometryOf(meshes.length === 2 && side === 0 && name !== 'ski' ? mirrored(part) : part);
          swaps.push({ mesh, name, ours, theirs: mesh.geometry });
          if (name === 'ski') {
            const rest = Float32Array.from(ours.attributes.position.array);
            // under the boot and the binding the ski stays stiff
            const hold = Float32Array.from({ length: rest.length / 3 }, (_, i) => {
              const t = Math.min(1, Math.max(0, (Math.abs(rest[i * 3] - 0.07) - 0.24) / 0.2));
              return t * t * (3 - 2 * t);
            });
            skis[side] = { geometry: ours, rest, hold, bend: null };
          }
          const f = flutterOf(name, ours);
          if (f) flutter.push(f);
        });
      }
    }

    function set(want) {
      want = !!want && swaps.length > 0;
      for (const s of swaps) {
        if (want) {
          if (s.mesh.geometry !== s.ours) s.theirs = s.mesh.geometry;
          s.mesh.geometry = s.ours;
        } else if (s.mesh.geometry === s.ours) {
          // the game may have made itself a new ski meanwhile (it does when the suit colour changes)
          const i = rig.skiMesh.indexOf(s.mesh);
          s.mesh.geometry = i >= 0 && rig.skiGeo[i]?.geometry ? rig.skiGeo[i].geometry : s.theirs;
        }
      }
      // our suit parts flutter instead of the game's (which are not drawn while ours are on)
      rig.flutterables = want && flutter.length ? flutter : gameFlutter;
      on = want;
      vgp.kit?.refresh?.();
      vgp.emit('models', on);
    }

    function start() {
      try {
        build();
        set(true);
      } catch (err) {
        console.warn('[vgp] the jumper models could not be put on: keeping the game\'s own shapes', err);
        try {
          set(false);
        } catch {
          /* nothing more to undo */
        }
        swaps = [];
      }
    }
    vgp.models = {
      get on() {
        return on;
      },
      /** Models on or off while the game runs (off: the shapes the game built). */
      set,
      /** A fresh, unbent geometry of a part ('ski', 'boot', ...), or null if that part is not loaded or models are off. */
      geometry: (name) => (on && source[name] ? geometryOf(source[name]) : null),
      /** The 1924 jumper's shapes on (Chamonix) or the modern ones back; resolves when done. */
      async era1924(want) {
        if (want) await load24();
        const next = want && Object.keys(loaded24).length ? loaded24 : loaded;
        if (next === source) return source === loaded24;
        const was = on;
        set(false);
        source = next;
        try {
          build();
          if (was) set(true);
        } catch (err) {
          console.warn('[vgp] the 1924 shapes could not be put on', err);
          source = loaded;
          build();
          if (was) set(true);
        }
        return source === loaded24;
      },
      /** Read the files again and put the parts on again: for trying out a new export without loading the page again. */
      async reload() {
        set(false);
        await load(`?t=${Date.now()}`);
        start();
        return Object.fromEntries(Object.entries(loaded).map(([k, p]) => [k, p.index.length / 3]));
      },
    };
    start();

    vgp.beforeRender(() => {
      if (!on) return;
      for (let i = 0; i < 2; i++) {
        const ski = skis[i];
        if (!ski) continue;
        // the game gives itself new skis when the suit colour changes: put ours back
        if (rig.skiMesh[i].geometry !== ski.geometry) rig.skiMesh[i].geometry = ski.geometry;
        const bend = rig.skiGeo[i]?.vgpBend;
        if (bend) bendSki(ski, bend);
      }
    });
  });
})();
