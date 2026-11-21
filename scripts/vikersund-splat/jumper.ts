// The jumper as splats: every mesh of the game's own jumper rig is turned into a cloud of flat discs lying on its
// surface, in the record format of the pixel-art splat renderer (see "Flight delivery game/tools/splat/README.md").
//
// Why from the meshes, and not sculpted in ink-studio like the freighter: the rig has 16 meshes on 11 moving groups,
// each in its own local frame. Sampling the meshes gives parts that fit the rig exactly, so each part can simply be
// drawn with the world matrix of the mesh it came from. A hand-sculpted jumper could replace the data later; the
// drawing (one layer, one picture, a matrix per part) stays the same.
import { InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, BufferAttribute } from 'three';
import type { BufferGeometry, Mesh } from 'three';

export interface PartData {
  /** the game's mesh this part was sampled from: its matrixWorld is the part's pose */
  source: Mesh;
  /** a ski is thin and flat: it is drawn with the renderer's own discs (see addon.ts) */
  thin: boolean;
  count: number;
  geometry: InstancedBufferGeometry;
}
export interface JumperSplats {
  parts: PartData[];
  count: number;
  /** 0xRRGGBB, entry 0 is the background */
  pal: number[];
  /** palette indices, dark to light, one ramp per base colour */
  ramps: number[][];
  sunK: number;
  /** changes when the meshes or their colours change: time to build again */
  signature: string;
}

const RAMP_STEPS = 4;
const MAX_BASES = 11; // 11 ramps of 4 + the background = 45 of the renderer's 48 palette entries
const SUN_K = 0.5;

/** three.js keeps vertex colours linear; the splat palette is what goes to the screen (sRGB). */
const toSrgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const hex = (r: number, g: number, b: number) =>
  (Math.round(clamp01(r) * 255) << 16) | (Math.round(clamp01(g) * 255) << 8) | Math.round(clamp01(b) * 255);

type Rgb = [number, number, number];
const dist2 = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 * 0.3 + (a[1] - b[1]) ** 2 * 0.55 + (a[2] - b[2]) ** 2 * 0.15;

/** What a mesh of the rig is. The rig is always built in this order (see ROLES); anything else is left as it is. */
export type Role = 'head' | 'lens' | 'chest' | 'hips' | 'thigh' | 'shin' | 'upperArm' | 'foreArm' | 'ski' | 'boot' | 'other';
const ROLES: Role[] = ['head', 'lens', 'chest', 'hips', 'thigh', 'thigh', 'shin', 'shin', 'upperArm', 'upperArm', 'foreArm', 'foreArm', 'ski', 'boot', 'ski', 'boot'];

// The kit painted onto the splat jumper (sRGB). The suit keeps the colour the player chose.
const KIT = {
  bib: [0.96, 0.97, 0.98] as Rgb,
  bibBand: [0.11, 0.24, 0.48] as Rgb,
  number: [0.98, 0.8, 0.12] as Rgb,
  lens: [1, 0.5, 0.1] as Rgb,
  skiTop: [0.97, 0.78, 0.1] as Rgb,
  skiRear: [0.22, 0.25, 0.29] as Rgb,
  boot: [0.93, 0.94, 0.96] as Rgb,
  skin: [0.914, 0.725, 0.604] as Rgb,
  strap: [0.08, 0.1, 0.13] as Rgb,
  collar: [0.5, 0.52, 0.54] as Rgb,
};

/**
 * Repaint a point of a part, in the part's own frame (+x forward, +y up along the body or bone, z to the side).
 * Returns the new colour, or null to keep the mesh's.
 */
function paint(role: Role, x: number, y: number, z: number, ny: number): Rgb | null {
  switch (role) {
    case 'lens':
      return KIT.lens;
    case 'head':
      // drawn by rule, so the helmet's bands are clean lines: face, collar, then a white helmet with the goggle
      // strap round it and a stripe over the top
      if (x > 0.03 && y < 0.035 && Math.abs(z) < 0.07) return KIT.skin;
      if (y < -0.003) return KIT.collar;
      if (y > 0.024 && y < 0.066) return KIT.strap;
      if (Math.abs(z) < 0.03) return KIT.bibBand; // wide enough to stay a line at the size of the discs
      return KIT.bib;
    case 'chest':
      // a bib over chest and back: white, a dark band along its lower edge, a yellow number patch on the front
      if (y > 0.0 && y < 0.3 && Math.abs(z) < 0.175) {
        if (y < 0.045) return KIT.bibBand;
        if (x > 0.04 && y > 0.09 && y < 0.2 && Math.abs(z) < 0.075) return KIT.number;
        return KIT.bib;
      }
      return null;
    case 'ski':
      // the top sheet: yellow from the binding forward, graphite behind it
      if (ny > 0.35) return x > -0.18 ? KIT.skiTop : KIT.skiRear;
      return null;
    case 'boot':
      return y > 0.05 ? KIT.boot : null;
    default:
      return null;
  }
}

interface MeshInfo {
  mesh: Mesh;
  role: Role;
  geometry: BufferGeometry;
  /** flat colour of the material (sRGB), used when the mesh has no vertex colours */
  flat: Rgb;
}

function collect(root: { traverse(fn: (o: unknown) => void): void }, repaint = false): MeshInfo[] {
  const out: MeshInfo[] = [];
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as unknown as { color?: { r: number; g: number; b: number } };
    const c = material?.color ?? { r: 1, g: 1, b: 1 };
    out.push({ mesh, role: 'other', geometry: mesh.geometry, flat: [toSrgb(c.r), toSrgb(c.g), toSrgb(c.b)] });
  });
  // Only when the rig is the one we know: 16 meshes, the second without vertex colours (the lens), skis over 2 m long.
  if (repaint && out.length === ROLES.length && !out[1].geometry.attributes.color) {
    const skiLong = [12, 14].every((i) => {
      const g = out[i].geometry;
      g.computeBoundingBox();
      return !!g.boundingBox && g.boundingBox.max.x - g.boundingBox.min.x > 2;
    });
    if (skiLong) out.forEach((o, i) => (o.role = ROLES[i]));
  }
  return out;
}

export function jumperSignature(root: { traverse(fn: (o: unknown) => void): void }, extra: string): string {
  let s = extra;
  for (const { geometry } of collect(root)) {
    const col = geometry.attributes.color as BufferAttribute | undefined;
    s += `|${geometry.uuid}:${geometry.attributes.position.count}:${col ? col.version : 'x'}`;
  }
  return s;
}

/** The handful of colours the jumper is painted in, most used first. */
function baseColours(infos: MeshInfo[], repaint: boolean): Rgb[] {
  const tally = new Map<number, { c: Rgb; n: number }>();
  const add = (c: Rgb, n: number) => {
    const key = hex(Math.round(c[0] * 24) / 24, Math.round(c[1] * 24) / 24, Math.round(c[2] * 24) / 24);
    const e = tally.get(key);
    if (e) e.n += n;
    else tally.set(key, { c, n });
  };
  for (const { geometry, flat } of infos) {
    const col = geometry.attributes.color as BufferAttribute | undefined;
    if (!col) {
      add(flat, geometry.attributes.position.count);
      continue;
    }
    for (let i = 0; i < col.count; i++) add([toSrgb(col.getX(i)), toSrgb(col.getY(i)), toSrgb(col.getZ(i))], 1);
  }
  const sorted = [...tally.values()].sort((a, b) => b.n - a.n);
  const bases: Rgb[] = [];
  // the kit's colours always get a ramp of their own; the mesh's most used colours fill the rest
  if (repaint && infos.some((i) => i.role !== 'other')) for (const c of Object.values(KIT)) if (bases.every((b) => dist2(b, c) > 0.004)) bases.push(c);
  for (const { c } of sorted) {
    if (bases.length >= MAX_BASES) break;
    if (bases.every((b) => dist2(b, c) > 0.012)) bases.push(c);
  }
  return bases.length ? bases : [[0.8, 0.8, 0.8]];
}

const nearest = (bases: Rgb[], c: Rgb, allowed?: boolean[]) => {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < bases.length; i++) {
    if (allowed && !allowed[i]) continue;
    const d = dist2(bases[i], c);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
};

/** Dark to light: two shadow steps, the colour itself, a highlight. */
function rampOf(c: Rgb): Rgb[] {
  const mul = (k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
  const lift = (k: number): Rgb => [c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k];
  return [mul(0.45), mul(0.72), c, lift(0.28)];
}

/**
 * Sample one mesh into splats. `spacing` is the distance between discs on the surface, in the mesh's own units
 * (the rig is not scaled, so these are metres).
 */
function sampleMesh(info: MeshInfo, bases: Rgb[], spacing: number, counter: { i: number }): { data: Float32Array; relight: Float32Array; count: number } {
  const g = info.geometry;
  const pos = g.attributes.position as BufferAttribute;
  const nor = g.attributes.normal as BufferAttribute | undefined;
  const col = g.attributes.color as BufferAttribute | undefined;
  const index = g.index;
  const triCount = (index ? index.count : pos.count) / 3;
  const cell = spacing * spacing;
  const sigma = spacing * 0.72; // the disc is cut at about 1.9 sigma: wide overlap, so no holes show the far side through
  const s2 = sigma * sigma;
  const thin = (sigma * 0.2) ** 2;

  // A mesh is painted in a few flat colours, with blended vertices where two meet (suit red into white gives a pink
  // that would otherwise be matched to skin). So a mesh may only use the base colours a fair share of its own
  // vertices have.
  let allowed: boolean[] | undefined;
  if (col) {
    const share = new Array<number>(bases.length).fill(0);
    for (let i = 0; i < col.count; i++) share[nearest(bases, [toSrgb(col.getX(i)), toSrgb(col.getY(i)), toSrgb(col.getZ(i))])]++;
    allowed = share.map((n) => n >= col.count * 0.08);
    if (!allowed.some(Boolean)) allowed = undefined;
  }

  const data: number[] = [];
  const relight: number[] = [];
  let acc = cell * 0.5; // so a mesh smaller than one cell still gets a disc
  let count = 0;
  const A = [0, 0, 0];
  const B = [0, 0, 0];
  const C = [0, 0, 0];
  const read = (attr: BufferAttribute, i: number, out: number[]) => {
    out[0] = attr.getX(i);
    out[1] = attr.getY(i);
    out[2] = attr.getZ(i);
  };
  const nA = [0, 0, 0];
  const nB = [0, 0, 0];
  const nC = [0, 0, 0];
  const cA = [0, 0, 0];
  const cB = [0, 0, 0];
  const cC = [0, 0, 0];

  for (let t = 0; t < triCount; t++) {
    const ia = index ? index.getX(t * 3) : t * 3;
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    read(pos, ia, A);
    read(pos, ib, B);
    read(pos, ic, C);
    // face normal and area
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const fl = Math.hypot(fx, fy, fz);
    if (fl < 1e-12) continue;
    const area = fl / 2;
    const before = Math.floor(acc / cell);
    acc += area;
    const n = Math.floor(acc / cell) - before;
    if (n <= 0) continue;
    if (nor) {
      read(nor, ia, nA);
      read(nor, ib, nB);
      read(nor, ic, nC);
    }
    if (col) {
      read(col, ia, cA);
      read(col, ib, cB);
      read(col, ic, cC);
    }
    for (let k = 0; k < n; k++) {
      // a low-discrepancy point in the triangle
      const i = ++counter.i;
      let u = (0.7548776662466927 * i) % 1;
      let v = (0.5698402909980532 * i) % 1;
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const w = 1 - u - v;
      const px = A[0] * w + B[0] * u + C[0] * v;
      const py = A[1] * w + B[1] * u + C[1] * v;
      const pz = A[2] * w + B[2] * u + C[2] * v;
      let nx = fx / fl, ny = fy / fl, nz = fz / fl;
      if (nor) {
        const sx = nA[0] * w + nB[0] * u + nC[0] * v;
        const sy = nA[1] * w + nB[1] * u + nC[1] * v;
        const sz = nA[2] * w + nB[2] * u + nC[2] * v;
        const sl = Math.hypot(sx, sy, sz);
        if (sl > 1e-6) {
          nx = sx / sl;
          ny = sy / sl;
          nz = sz / sl;
        }
      }
      // One of the three corner colours, whichever the blend at this point is nearest to: the mesh is painted in flat
      // areas, and using the blend itself would invent colours (pink between red and white) that are not in the
      // design. This puts the border between two colours straight across the middle of the triangle.
      const bl = [cA[0] * w + cB[0] * u + cC[0] * v, cA[1] * w + cB[1] * u + cC[1] * v, cA[2] * w + cB[2] * u + cC[2] * v];
      const off = (c: number[]) => (c[0] - bl[0]) ** 2 + (c[1] - bl[1]) ** 2 + (c[2] - bl[2]) ** 2;
      const dA = off(cA), dB = off(cB), dC = off(cC);
      const cN = dA <= dB && dA <= dC ? cA : dB <= dC ? cB : cC;
      const painted = paint(info.role, px, py, pz, ny);
      const rgb: Rgb = painted ?? (col ? [toSrgb(cN[0]), toSrgb(cN[1]), toSrgb(cN[2])] : info.flat);
      const ramp = nearest(bases, rgb, painted ? undefined : allowed);
      const base = bases[ramp];
      // covariance of a thin disc lying on the surface: sigma^2 in the surface, almost nothing along the normal
      const d = thin - s2;
      data.push(
        px, py, pz, 3,
        s2 + d * nx * nx, d * nx * ny, d * nx * nz, Math.round(base[0] * 255) + Math.round(base[1] * 255) * 256 + Math.round(base[2] * 255) * 65536,
        s2 + d * ny * ny, d * ny * nz, s2 + d * nz * nz, 0,
        0, 0, 0, 0,
      );
      // brightness without the sun: a little more from above than from below (the sky), so undersides go dark
      const ambient = 0.22 + 0.24 * (0.5 + 0.5 * ny);
      relight.push(nx, ny, nz, ambient, 1, ramp, 0.6, 0);
      count++;
    }
  }
  return { data: new Float32Array(data), relight: new Float32Array(relight), count };
}

function partGeometry(data: Float32Array, relight: Float32Array, count: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const d = new InstancedInterleavedBuffer(data, 16);
  g.setAttribute('iPos', new InterleavedBufferAttribute(d, 4, 0));
  g.setAttribute('iC0', new InterleavedBufferAttribute(d, 4, 4));
  g.setAttribute('iC1', new InterleavedBufferAttribute(d, 4, 8));
  const r = new InstancedInterleavedBuffer(relight, 8);
  g.setAttribute('iR0', new InterleavedBufferAttribute(r, 4, 0));
  g.setAttribute('iR1', new InterleavedBufferAttribute(r, 4, 4));
  g.instanceCount = count;
  return g;
}

/** `repaint`: put the kit on (bib, orange goggles, yellow skis, white boots); false keeps the mesh's own colours. */
export function buildJumperSplats(root: { traverse(fn: (o: unknown) => void): void }, spacing: number, signature: string, repaint = true): JumperSplats {
  const infos = collect(root, repaint);
  const bases = baseColours(infos, repaint);
  const pal: number[] = [0x10141c];
  const ramps: number[][] = [];
  for (const b of bases) {
    const row: number[] = [];
    for (const c of rampOf(b).slice(0, RAMP_STEPS)) {
      row.push(pal.length);
      pal.push(hex(c[0], c[1], c[2]));
    }
    ramps.push(row);
  }
  const counter = { i: 0 };
  const parts: PartData[] = [];
  let total = 0;
  for (const info of infos) {
    // the skis are big flat sheets: they need fewer, larger discs than the body
    const thin = info.role === 'ski';
    const s = sampleMesh(info, bases, thin ? Math.max(spacing, 0.016) : spacing, counter);
    if (!s.count) continue;
    parts.push({ source: info.mesh, thin, count: s.count, geometry: partGeometry(s.data, s.relight, s.count) });
    total += s.count;
  }
  return { parts, count: total, pal, ramps, sunK: SUN_K, signature };
}
