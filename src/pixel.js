// Pixel art, drawn in code: sprites on a small grid and 9-slice frames, turned into tiny images that
// the page scales up with `image-rendering: pixelated`. No image files, no anti-aliasing, a fixed
// palette. Used by the slot machine (src/forge-slots.js).

const PAL = {
  k: '#1a1020', // outline
  w: '#ffffff',
  r: '#e8373d', R: '#a31f34', p: '#ff9aa8',
  g: '#3fbf4a', G: '#1f7a3a',
  y: '#ffd23f', Y: '#e09a00', l: '#fff3a3',
  b: '#3a7bd5', B: '#1d3f8f', c: '#8ff0ff', C: '#36b8d8',
  o: '#ff9f43', n: '#8a5a2b',
  s: '#d4d7de', S: '#7a8090',
  v: '#7a3cff',
};

// ---------- a tiny drawing kit ----------

const grid = (w = 16, h = 16) => Array.from({ length: h }, () => Array(w).fill(null));
const put = (g, x, y, c) => {
  if (g[y] && g[y][x] !== undefined) g[y][x] = c;
};
const rect = (g, x, y, w, h, c) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, c);
};
function line(g, x0, y0, x1, y1, c) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    put(g, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) (err += dy, (x0 += sx));
    if (e2 <= dx) (err += dx, (y0 += sy));
  }
}
/** Fill every pixel whose centre passes `inside`, shaded light/dark by its place on the shape. */
function fillShape(g, bounds, inside, base, light, dark, cx, cy, spread) {
  const [x0, y0, x1, y1] = bounds;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      const s = ((x + 0.5 - cx) + (y + 0.5 - cy)) / spread;
      put(g, x, y, light && s <= -0.85 ? light : dark && s >= 0.8 ? dark : base);
    }
  }
}
const disc = (g, cx, cy, r, base, light, dark) =>
  fillShape(g, [Math.floor(cx - r), Math.floor(cy - r), Math.ceil(cx + r), Math.ceil(cy + r)], (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, base, light, dark, cx, cy, r * 1.4);
const ellipse = (g, cx, cy, a, b, base, light, dark) =>
  fillShape(g, [Math.floor(cx - a), Math.floor(cy - b), Math.ceil(cx + a), Math.ceil(cy + b)], (x, y) => ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1, base, light, dark, cx, cy, Math.max(a, b) * 1.4);
function poly(g, pts, base, light, dark) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  fillShape(g, [Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys)), Math.ceil(Math.max(...xs)), Math.ceil(Math.max(...ys))], inside, base, light, dark, cx, cy, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 1.6);
}
/** A dark outline around everything drawn, one pixel wide, on the empty pixels next to it. */
function outline(g, c = 'k') {
  const h = g.length;
  const w = g[0].length;
  const out = g.map((row) => row.slice());
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (g[y][x]) continue;
      if ((g[y - 1] && g[y - 1][x]) || (g[y + 1] && g[y + 1][x]) || g[y][x - 1] || g[y][x + 1]) out[y][x] = c;
    }
  }
  return out;
}

function toUrl(g) {
  const h = g.length;
  const w = g[0].length;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = g[y][x];
      if (!c) continue;
      ctx.fillStyle = PAL[c] || c;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas.toDataURL('image/png');
}

// ---------- the sprites ----------

function cherry() {
  const g = grid();
  line(g, 5, 9, 9, 2, 'n');
  line(g, 11, 8, 9, 2, 'n');
  for (const [x, y] of [[10, 2], [11, 2], [12, 2], [11, 3], [12, 3], [13, 3]]) put(g, x, y, 'g');
  put(g, 12, 2, 'G');
  put(g, 13, 3, 'G');
  disc(g, 5, 11.5, 3.3, 'r', 'p', 'R');
  disc(g, 11, 10.5, 3.3, 'r', 'p', 'R');
  return outline(g);
}

function lemon() {
  const g = grid();
  ellipse(g, 8, 8.5, 5.6, 4.4, 'y', 'l', 'Y');
  rect(g, 13, 8, 2, 1, 'y');
  rect(g, 1, 8, 2, 1, 'y');
  for (const [x, y] of [[9, 3], [10, 2], [11, 2], [11, 3], [10, 3]]) put(g, x, y, 'g');
  put(g, 11, 3, 'G');
  return outline(g);
}

function bell() {
  const g = grid();
  for (let y = 3; y <= 9; y++) {
    const hw = 4.6 * Math.sqrt(Math.max(0, 1 - ((9 - y) / 6.4) ** 2));
    for (let x = Math.round(8 - hw); x < Math.round(8 + hw); x++) put(g, x, y, 'y');
  }
  rect(g, 3, 10, 10, 1, 'y');
  rect(g, 2, 11, 12, 1, 'y');
  rect(g, 1, 12, 14, 1, 'Y');
  rect(g, 7, 13, 2, 2, 'Y');
  rect(g, 7, 2, 2, 1, 'Y');
  for (let y = 5; y <= 10; y++) put(g, 5, y, 'l');
  put(g, 6, 4, 'l');
  for (let y = 4; y <= 11; y++) put(g, 11, y, 'Y');
  return outline(g);
}

function star() {
  const g = grid();
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 3.2 : 7;
    pts.push([8 + Math.cos(a) * r, 8.6 + Math.sin(a) * r]);
  }
  poly(g, pts, 'y', 'l', 'Y');
  put(g, 7, 6, 'w');
  put(g, 6, 7, 'w');
  return outline(g);
}

function diamond() {
  const g = grid();
  poly(g, [[3, 5], [5.5, 2], [10.5, 2], [13, 5], [8, 14.2]], 'C');
  for (let y = 2; y <= 5; y++) for (let x = 3; x <= 13; x++) if (g[y][x]) g[y][x] = 'c';
  line(g, 8, 2, 6, 5, 'b');
  line(g, 8, 2, 10, 5, 'b');
  line(g, 6, 5, 8, 13, 'b');
  line(g, 10, 5, 8, 13, 'b');
  for (const [x, y] of [[6, 3], [7, 3], [5, 4]]) put(g, x, y, 'w');
  return outline(g);
}

function cartridge() {
  const g = grid();
  rect(g, 2, 1, 12, 14, 's');
  put(g, 2, 1, null);
  put(g, 13, 1, null);
  rect(g, 4, 3, 8, 6, 'y');
  rect(g, 5, 4, 6, 4, 'r');
  for (const [x, y] of [[8, 4], [7, 5], [8, 5], [9, 5], [8, 6], [7, 7], [9, 7]]) put(g, x, y, 'w');
  rect(g, 4, 11, 8, 3, 'S');
  for (let x = 5; x < 12; x += 2) rect(g, x, 11, 1, 3, 'k');
  for (let y = 2; y <= 10; y++) put(g, 3, y, 'w');
  for (let y = 2; y <= 14; y++) put(g, 13, y, 'S');
  return outline(g);
}

function coin() {
  const g = grid(12, 12);
  disc(g, 6, 6, 5, 'Y');
  disc(g, 6, 6, 3.6, 'y');
  for (const [x, y] of [[4, 3], [4, 4], [5, 3], [3, 5]]) put(g, x, y, 'l');
  rect(g, 6, 4, 1, 4, 'Y');
  return outline(g);
}

function spark() {
  const g = grid(9, 9);
  rect(g, 4, 1, 1, 7, 'y');
  rect(g, 1, 4, 7, 1, 'y');
  rect(g, 4, 3, 1, 3, 'w');
  rect(g, 3, 4, 3, 1, 'w');
  return g;
}

function slot() {
  const g = grid();
  rect(g, 1, 2, 11, 13, 'r');
  rect(g, 2, 3, 9, 2, 'y');
  rect(g, 3, 6, 7, 5, 'k');
  for (const x of [4, 6, 8]) rect(g, x, 7, 1, 3, 'w');
  rect(g, 3, 12, 7, 1, 'R');
  line(g, 13, 8, 13, 4, 'S');
  disc(g, 13, 3, 1.4, 'r');
  for (let y = 3; y <= 13; y++) put(g, 11, y, 'R');
  return outline(g);
}

const SPRITES = { C: cherry, L: lemon, B: bell, S: star, D: diamond, G: cartridge, coin, spark, slot };
const cache = new Map();

/** The data URL of a sprite ("C", "L", "B", "S", "D", "G", "coin", "spark", "slot"). */
export function spriteUrl(key) {
  if (!cache.has(key)) cache.set(key, toUrl(SPRITES[key]()));
  return cache.get(key);
}

// ---------- 9-slice frames ----------

/**
 * A pixel-art frame for CSS border-image. `thick` pixels wide on every side with stepped corners.
 * rings: the colours from the outside in, after the dark outline: a colour, or { tl, br } for a
 * bevel (light on the top left, dark on the bottom right).
 * Use: border: (thick*4)px solid transparent; border-image: url(...) thick / (thick*4)px stretch.
 */
export function frameUrl({ thick = 3, outline: edge = '#1a1020', rings }) {
  const size = thick * 2 + 4;
  const g = grid(size, size);
  const gone = (x, y) => x + y < 2 || size - 1 - x + y < 2 || x + size - 1 - y < 2 || 2 * (size - 1) - x - y < 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (gone(x, y)) continue;
      const d = Math.min(x, y, size - 1 - x, size - 1 - y);
      if (d >= thick) continue;
      if (d === 0) {
        g[y][x] = edge;
        continue;
      }
      const ring = rings[d - 1] || rings[rings.length - 1];
      const topLeft = Math.min(x, y) <= Math.min(size - 1 - x, size - 1 - y);
      g[y][x] = typeof ring === 'string' ? ring : topLeft ? ring.tl : ring.br;
    }
  }
  // a dark pixel wherever the frame meets the cut corners
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!g[y][x] || g[y][x] === edge) continue;
      const near = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([i, j]) => gone(i, j));
      if (near) g[y][x] = edge;
    }
  }
  return toUrl(g);
}

/** The colour sets the slot machine uses. */
export const FRAMES = {
  cabinet: () => frameUrl({ thick: 4, rings: [{ tl: '#ffe27a', br: '#c47f00' }, { tl: '#ffd23f', br: '#e09a00' }, '#3a1470'] }),
  reels: () => frameUrl({ thick: 3, rings: [{ tl: '#2b2c31', br: '#8a90a0' }, { tl: '#0b0612', br: '#4a4f5c' }] }),
  panel: () => frameUrl({ thick: 3, rings: [{ tl: '#8e7fc4', br: '#3a2d6b' }, '#241846'] }),
  green: () => frameUrl({ thick: 3, rings: [{ tl: '#b8ffd8', br: '#1b8a4c' }, '#3fd17f'] }),
  gold: () => frameUrl({ thick: 3, rings: [{ tl: '#fff3a3', br: '#c47f00' }, '#ffd23f'] }),
  cream: () => frameUrl({ thick: 3, rings: [{ tl: '#ffffff', br: '#8e87a8' }, '#e8e4d6'] }),
  grey: () => frameUrl({ thick: 3, rings: [{ tl: '#8a8fa0', br: '#3a3d4a' }, '#5a5e6e'] }),
};
