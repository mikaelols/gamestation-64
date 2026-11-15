// Gamestation kit: assets. Every picture in a game comes from assets/manifest.json, by id.
//
//   import { assets } from './kit/assets.js';
//
//   assets.add(scene, 'gem', x, y)                 an image or sprite with the right origin and first frame
//   assets.add(scene, 'ground', x, y, { frame: 'v2' })   one of a tile's variants (v0, v1, ...)
//   sprite.play(assets.anim('gem', 'spin'))        animation keys are id:animation, or id:animation:DIRECTION
//   sprite.play(assets.anim('hero', 'walk', 'NE')) for characters with facings
//   assets.dirs('hero') -> ['S','SW','W','NW','N','NE','E','SE']   (8), ['S','W','N','E'] (4), ['E','W'] (2)
//   assets.entry('hero') -> the manifest entry;  assets.status -> { id: 'file' | 'placeholder' }
//
// A manifest entry:
//   { "id": "hero", "kind": "character", "size": [16, 16], "anchor": [0.5, 0.9],
//     "directions": 8, "mirror": true,
//     "animations": { "idle": { "frames": 2, "fps": 3, "loop": true }, "walk": { "frames": 4, "fps": 10, "loop": true } },
//     "placeholder": { "shape": "blob", "color": "#ffd23f", "accent": "#1b1f3b" } }
//   kind: character | prop | pickup | tile | icon | ui | background.  "variants": 3 gives frames v0..v2.
//   "file": "assets/hero.png" appears when real art has been made: rows are the drawn facings
//   (S, SW, W, NW, N when mirrored; otherwise all of them), columns are every animation's frames in
//   manifest order, each cell is `size`. Until then the kit draws a placeholder, so the game always runs.
//   Placeholder shapes: blob box ball gem star heart coin tree rock spike flag key diamond block tile
//   pill cloud backdrop.
//
// Kit textures every game has: gs64:pixel (1x1 white), gs64:dot (a small disc), gs64:spark (a diamond).
/* global Phaser */

export const DIRS = {
  1: [''],
  2: ['E', 'W'],
  4: ['S', 'W', 'N', 'E'],
  8: ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'],
};
const MIRROR_OF = { SE: 'SW', E: 'W', NE: 'NW' };
const VECTOR = { S: [0, 1], SW: [-1, 1], W: [-1, 0], NW: [-1, -1], N: [0, -1], NE: [1, -1], E: [1, 0], SE: [1, 1], '': [0, 1] };

const S = { manifest: { assets: [] }, entries: new Map(), status: {}, pixel: true };

// ---------- colour and crisp drawing helpers ----------

function rgb(hex) {
  let h = String(hex || '#888888').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Lighter (amount > 0) or darker (amount < 0) version of a hex colour. */
export function shade(hex, amount) {
  const [r, g, b] = rgb(hex);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

/** Fill a polygon with whole-pixel spans, so pixel art gets no soft edges. */
function poly(ctx, pts, color) {
  ctx.fillStyle = color;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  for (let y = Math.floor(minY); y < Math.ceil(maxY); y++) {
    const sy = y + 0.5;
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const x0 = Math.round(xs[i]);
      const x1 = Math.round(xs[i + 1]);
      if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
    }
  }
}
function disc(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  for (let y = Math.floor(cy - ry); y < Math.ceil(cy + ry); y++) {
    const dy = (y + 0.5 - cy) / ry;
    if (Math.abs(dy) >= 1) continue;
    const half = rx * Math.sqrt(1 - dy * dy);
    const x0 = Math.round(cx - half);
    const x1 = Math.round(cx + half);
    if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
  }
}
function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}
const scalePts = (pts, x, y, w, h) => pts.map(([px, py]) => [x + px * w, y + py * h]);
function hashOf(text) {
  let hsh = 2166136261;
  for (let i = 0; i < text.length; i++) hsh = Math.imul(hsh ^ text.charCodeAt(i), 16777619);
  return hsh >>> 0;
}
/** A small private random sequence: drawing placeholders must not use up the game's random numbers. */
function localRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- placeholder painters: (ctx, x, y, w, h, p) with p = { color, accent, dir, anim, i, n, t, entry, variant } ----------

const STAR = [[0.5, 0.02], [0.62, 0.36], [0.98, 0.38], [0.69, 0.6], [0.8, 0.96], [0.5, 0.75], [0.2, 0.96], [0.31, 0.6], [0.02, 0.38], [0.38, 0.36]];
const HEART = [[0.5, 0.95], [0.05, 0.5], [0.05, 0.25], [0.2, 0.08], [0.38, 0.08], [0.5, 0.25], [0.62, 0.08], [0.8, 0.08], [0.95, 0.25], [0.95, 0.5]];
const ROCK = [[0.1, 0.95], [0.02, 0.6], [0.2, 0.25], [0.5, 0.1], [0.82, 0.22], [0.98, 0.62], [0.88, 0.95]];

const PAINT = {
  blob(ctx, x, y, w, h, p) {
    const u = Math.max(1, Math.round(w / 16));
    const [dx, dy] = VECTOR[p.dir] || VECTOR[''];
    const ay = p.entry.anchor ? p.entry.anchor[1] : 0.9;
    const feet = y + Math.round(h * ay);
    const cx = x + Math.round(w / 2);
    const bw = Math.round(w * 0.56);
    let bh = Math.round(h * 0.5);
    const legH = Math.max(u, Math.round(h * 0.14));
    const phase = (p.i / Math.max(1, p.n)) * Math.PI * 2;
    let bob = 0;
    let stride = 0;
    if (p.anim === 'walk' || p.anim === 'run') {
      stride = Math.round(Math.sin(phase)) * u;
      bob = Math.abs(stride) ? 0 : -u;
    } else if (p.anim === 'idle') bob = p.i % 2 ? -u : 0;
    else if (p.anim === 'jump' || p.anim === 'fall') bob = -u;
    else if (p.anim === 'death') bh = Math.max(2 * u, Math.round(bh * (1 - 0.7 * p.t)));
    let color = p.color;
    if (p.anim === 'hurt') color = p.i % 2 ? '#ffffff' : shade(p.color, 0.4);
    const top = feet - legH - bh + bob;
    const left = cx - Math.round(bw / 2);
    const dark = shade(p.color, -0.45);
    // legs
    const lw = Math.max(u, Math.round(bw * 0.3));
    if (p.anim !== 'death') {
      const side = dx !== 0 && dy === 0;
      rect(ctx, left + u + (side ? stride : 0), feet - legH - (side ? 0 : Math.max(0, stride)), lw, legH + (side ? 0 : Math.max(0, stride)), dark);
      rect(ctx, left + bw - u - lw - (side ? stride : 0), feet - legH - (side ? 0 : Math.max(0, -stride)), lw, legH + (side ? 0 : Math.max(0, -stride)), dark);
    }
    // body with a darker rim and a lighter top
    rect(ctx, left - u, top + u, bw + 2 * u, bh - u, dark);
    rect(ctx, left, top, bw, bh + u, dark);
    rect(ctx, left, top + u, bw, bh - u, color);
    rect(ctx, left + u, top, bw - 2 * u, u, color);
    rect(ctx, left + u, top + u, bw - 2 * u, Math.max(u, Math.round(bh * 0.18)), shade(color, 0.3));
    // the nub that shows the facing, reaching further while attacking
    const reach = p.anim === 'attack' ? u * (1 + Math.round(2 * Math.sin(p.t * Math.PI))) : 0;
    const midY = top + Math.round(bh / 2);
    const nx = cx + dx * (Math.round(bw / 2) + u + reach) - u;
    const ny = midY + dy * (Math.round(bh / 2) + reach) - u;
    rect(ctx, nx, ny, 2 * u, 2 * u, p.accent);
    // eyes when the face can be seen
    if (dy >= 0 && p.anim !== 'death') {
      const ey = top + Math.max(u, Math.round(bh * 0.34));
      const gap = Math.max(u, Math.round(bw * 0.2));
      const shift = dx * Math.max(u, Math.round(bw * 0.16));
      if (dx <= 0 || dy > 0) rect(ctx, cx - gap - u + shift, ey, 2 * u, 2 * u, p.accent);
      if (dx >= 0 || dy > 0) rect(ctx, cx + gap - u + shift, ey, 2 * u, 2 * u, p.accent);
    }
  },
  box(ctx, x, y, w, h, p) {
    const u = Math.max(1, Math.round(Math.min(w, h) / 16));
    rect(ctx, x, y, w, h, shade(p.color, -0.45));
    rect(ctx, x + u, y + u, w - 2 * u, h - 2 * u, p.color);
    rect(ctx, x + u, y + u, w - 2 * u, u, shade(p.color, 0.3));
  },
  tile(ctx, x, y, w, h, p) {
    const u = Math.max(1, Math.round(Math.min(w, h) / 16));
    rect(ctx, x, y, w, h, p.color);
    rect(ctx, x, y + h - u, w, u, shade(p.color, -0.25));
    rect(ctx, x + w - u, y, u, h, shade(p.color, -0.15));
    const rnd = localRandom(hashOf(p.entry.id) + p.variant * 7919);
    for (let k = 0; k < 4 + p.variant; k++) rect(ctx, x + u + rnd() * (w - 3 * u), y + u + rnd() * (h - 3 * u), u, u, shade(p.color, rnd() < 0.5 ? 0.18 : -0.18));
  },
  ball(ctx, x, y, w, h, p) {
    const squash = p.n > 1 ? 1 - 0.08 * Math.abs(Math.sin(p.t * Math.PI * 2)) : 1;
    disc(ctx, x + w / 2, y + h / 2, w / 2, (h / 2) * squash, shade(p.color, -0.45));
    disc(ctx, x + w / 2, y + h / 2, w / 2 - Math.max(1, w / 16), (h / 2) * squash - Math.max(1, h / 16), p.color);
    disc(ctx, x + w * 0.36, y + h * 0.34, w * 0.14, h * 0.12, shade(p.color, 0.45));
  },
  coin(ctx, x, y, w, h, p) {
    const k = p.n > 1 ? Math.max(0.18, Math.abs(Math.cos(p.t * Math.PI))) : 1;
    disc(ctx, x + w / 2, y + h / 2, (w / 2) * k, h / 2, shade(p.color, -0.4));
    disc(ctx, x + w / 2, y + h / 2, Math.max(1, (w / 2 - Math.max(1, w / 12)) * k), h / 2 - Math.max(1, h / 12), p.color);
    if (k > 0.5) rect(ctx, x + w / 2 - Math.max(1, w / 16), y + h * 0.28, Math.max(1, w / 8), h * 0.44, shade(p.color, 0.4));
  },
  gem(ctx, x, y, w, h, p) {
    const pts = [[0.5, 0.04], [0.96, 0.42], [0.5, 0.96], [0.04, 0.42]];
    poly(ctx, scalePts(pts, x, y, w, h), shade(p.color, -0.4));
    poly(ctx, scalePts([[0.5, 0.16], [0.84, 0.43], [0.5, 0.82], [0.16, 0.43]], x, y, w, h), p.color);
    const glint = p.n > 1 ? p.i % p.n : 0;
    poly(ctx, scalePts([[0.5, 0.16], [0.66, 0.43], [0.5, 0.5], [0.34, 0.43]], x + (glint - 1) * w * 0.06, y, w, h), shade(p.color, 0.5));
  },
  star(ctx, x, y, w, h, p) {
    const k = p.n > 1 ? 1 - 0.1 * (p.i % 2) : 1;
    poly(ctx, scalePts(STAR, x + (w * (1 - k)) / 2, y + (h * (1 - k)) / 2, w * k, h * k), shade(p.color, -0.35));
    poly(ctx, scalePts(STAR, x + w * 0.12, y + h * 0.12, w * 0.76 * k, h * 0.76 * k), p.color);
  },
  heart(ctx, x, y, w, h, p) {
    poly(ctx, scalePts(HEART, x, y, w, h), shade(p.color, -0.4));
    poly(ctx, scalePts(HEART, x + w * 0.1, y + h * 0.08, w * 0.8, h * 0.8), p.color);
    rect(ctx, x + w * 0.24, y + h * 0.22, Math.max(1, w * 0.12), Math.max(1, h * 0.12), shade(p.color, 0.6));
  },
  rock(ctx, x, y, w, h, p) {
    poly(ctx, scalePts(ROCK, x, y, w, h), shade(p.color, -0.4));
    poly(ctx, scalePts(ROCK, x + w * 0.08, y + h * 0.1, w * 0.84, h * 0.82), p.color);
    poly(ctx, scalePts([[0.3, 0.3], [0.5, 0.2], [0.62, 0.34], [0.4, 0.44]], x, y, w, h), shade(p.color, 0.3));
  },
  spike(ctx, x, y, w, h, p) {
    const n = Math.max(1, Math.round(w / Math.max(6, h * 0.6)));
    for (let k = 0; k < n; k++) {
      const sx = x + (w / n) * k;
      poly(ctx, [[sx, y + h], [sx + w / n / 2, y], [sx + w / n, y + h]], shade(p.color, -0.4));
      poly(ctx, [[sx + w / n * 0.2, y + h], [sx + w / n / 2, y + h * 0.28], [sx + w / n * 0.8, y + h]], p.color);
    }
  },
  tree(ctx, x, y, w, h, p) {
    const trunkW = Math.max(2, Math.round(w * 0.18));
    rect(ctx, x + w / 2 - trunkW / 2, y + h * 0.55, trunkW, h * 0.45, p.accent || '#6b4226');
    disc(ctx, x + w / 2, y + h * 0.36, w * 0.48, h * 0.36, shade(p.color, -0.4));
    disc(ctx, x + w / 2, y + h * 0.34, w * 0.42, h * 0.3, p.color);
    disc(ctx, x + w * 0.38, y + h * 0.24, w * 0.16, h * 0.1, shade(p.color, 0.3));
  },
  flag(ctx, x, y, w, h, p) {
    const pole = Math.max(1, Math.round(w / 10));
    rect(ctx, x + w * 0.2, y, pole, h, p.accent || '#dddddd');
    const wave = p.n > 1 ? (p.i % 2) * h * 0.04 : 0;
    poly(ctx, [[x + w * 0.2 + pole, y + h * 0.05], [x + w * 0.95, y + h * 0.22 + wave], [x + w * 0.2 + pole, y + h * 0.42]], p.color);
  },
  key(ctx, x, y, w, h, p) {
    disc(ctx, x + w * 0.3, y + h * 0.5, w * 0.26, h * 0.3, p.color);
    disc(ctx, x + w * 0.3, y + h * 0.5, w * 0.1, h * 0.12, shade(p.color, -0.5));
    rect(ctx, x + w * 0.5, y + h * 0.44, w * 0.46, h * 0.14, p.color);
    rect(ctx, x + w * 0.78, y + h * 0.56, w * 0.1, h * 0.2, p.color);
  },
  diamond(ctx, x, y, w, h, p) {
    // the ground tile of a 2:1 isometric map
    const base = p.variant % 2 ? shade(p.color, 0.07) : p.color;
    poly(ctx, [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]], shade(p.color, -0.22));
    poly(ctx, [[x + w / 2, y + 1], [x + w - 2, y + h / 2], [x + w / 2, y + h - 1], [x + 2, y + h / 2]], base);
    const rnd = localRandom(hashOf(p.entry.id) + p.variant * 104729);
    const u = Math.max(1, Math.round(w / 32));
    for (let k = 0; k < 3 + p.variant; k++) {
      const a = rnd() * 0.6 + 0.2;
      const b = (rnd() - 0.5) * 0.5 * (1 - Math.abs(a - 0.5) * 2);
      rect(ctx, x + w * a, y + h / 2 + h * b, 2 * u, u, shade(p.color, rnd() < 0.5 ? 0.2 : -0.14));
    }
  },
  block(ctx, x, y, w, h, p) {
    // an isometric crate or wall: a diamond top with two side faces below it
    const top = w / 2; // the height of the diamond on top
    const side = h - top;
    poly(ctx, [[x, y + top / 2], [x + w / 2, y + top], [x + w / 2, y + h], [x, y + top / 2 + side]], shade(p.color, -0.28));
    poly(ctx, [[x + w, y + top / 2], [x + w / 2, y + top], [x + w / 2, y + h], [x + w, y + top / 2 + side]], shade(p.color, -0.48));
    poly(ctx, [[x + w / 2, y], [x + w, y + top / 2], [x + w / 2, y + top], [x, y + top / 2]], shade(p.color, 0.12));
  },
  pill(ctx, x, y, w, h, p) {
    const r = Math.min(w, h) / 2;
    disc(ctx, x + r, y + h / 2, r, h / 2, p.color);
    disc(ctx, x + w - r, y + h / 2, r, h / 2, p.color);
    rect(ctx, x + r, y, w - 2 * r, h, p.color);
    rect(ctx, x + r, y + Math.max(1, h * 0.15), w - 2 * r, Math.max(1, h * 0.15), shade(p.color, 0.35));
  },
  cloud(ctx, x, y, w, h, p) {
    disc(ctx, x + w * 0.3, y + h * 0.6, w * 0.28, h * 0.36, p.color);
    disc(ctx, x + w * 0.55, y + h * 0.42, w * 0.3, h * 0.4, p.color);
    disc(ctx, x + w * 0.75, y + h * 0.64, w * 0.24, h * 0.3, p.color);
    rect(ctx, x + w * 0.2, y + h * 0.6, w * 0.6, h * 0.34, p.color);
  },
  backdrop(ctx, x, y, w, h, p) {
    const bands = 8;
    const [r1, g1, b1] = rgb(p.color);
    const [r2, g2, b2] = rgb(p.accent || shade(p.color, -0.5));
    for (let k = 0; k < bands; k++) {
      const t = k / (bands - 1);
      rect(ctx, x, y + (h / bands) * k, w, Math.ceil(h / bands), `rgb(${Math.round(r1 + (r2 - r1) * t)},${Math.round(g1 + (g2 - g1) * t)},${Math.round(b1 + (b2 - b1) * t)})`);
    }
    const rnd = localRandom(hashOf(p.entry.id));
    for (let k = 0; k < Math.round((w * h) / 900); k++) rect(ctx, x + rnd() * w, y + rnd() * h * 0.8, 1, 1, 'rgba(255,255,255,0.5)');
  },
};

const DEFAULT_SHAPE = { character: 'blob', pickup: 'gem', prop: 'rock', tile: 'tile', icon: 'star', ui: 'box', background: 'backdrop' };

// ---------- building one asset ----------

function layoutOf(entry) {
  const [w, h] = entry.size || [16, 16];
  const dirs = DIRS[entry.directions] || DIRS[1];
  const anims = Object.entries(entry.animations || {});
  const variants = Math.max(1, entry.variants || 1);
  const cols = anims.length ? anims.reduce((n, [, a]) => n + Math.max(1, a.frames || 1), 0) : variants;
  return { w, h, dirs, anims, variants, cols };
}

function drawnDirs(entry, dirs) {
  if (!entry.mirror) return dirs;
  if (dirs.length === 2) return ['E'];
  return dirs.filter((d) => !MIRROR_OF[d]);
}

function buildCanvas(entry, image) {
  const { w, h, dirs, anims, variants, cols } = layoutOf(entry);
  const canvas = document.createElement('canvas');
  canvas.width = cols * w;
  canvas.height = dirs.length * h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const ph = entry.placeholder || {};
  const paint = PAINT[ph.shape] || PAINT[DEFAULT_SHAPE[entry.kind]] || PAINT.box;
  const color = ph.color || '#9aa0b5';
  const accent = ph.accent || shade(color, -0.6);
  const drawn = drawnDirs(entry, dirs);
  const frames = [];

  dirs.forEach((dir, row) => {
    let col = 0;
    const cell = (anim, i, n, name, variant = 0) => {
      const x = col * w;
      const y = row * h;
      if (image) {
        // real art: copy the cell, flipped when this facing is a mirror of a drawn one
        const src = dirs.length === 2 && entry.mirror && dir === 'W' ? 'E' : MIRROR_OF[dir] && entry.mirror ? MIRROR_OF[dir] : dir;
        const srcRow = Math.max(0, drawn.indexOf(src));
        if (src !== dir) {
          ctx.save();
          ctx.translate(x + w, y);
          ctx.scale(-1, 1);
          ctx.drawImage(image, col * w, srcRow * h, w, h, 0, 0, w, h);
          ctx.restore();
        } else ctx.drawImage(image, col * w, srcRow * h, w, h, x, y, w, h);
      } else {
        paint(ctx, x, y, w, h, { color, accent, dir, anim, i, n, t: n > 1 ? i / n : 0, entry, variant });
        if (ph.label && w >= 20) {
          ctx.fillStyle = accent;
          ctx.font = `${Math.max(8, Math.floor(h / 3 / 8) * 8)}px Silkscreen, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(ph.label).slice(0, 3).toUpperCase(), x + w / 2, y + h / 2 + 1);
        }
      }
      frames.push({ name, x, y, w, h });
      col += 1;
    };
    if (anims.length) {
      for (const [anim, a] of anims) {
        const n = Math.max(1, a.frames || 1);
        for (let i = 0; i < n; i++) cell(anim, i, n, dir ? `${anim}:${dir}:${i}` : `${anim}:${i}`);
      }
    } else {
      for (let v = 0; v < variants; v++) cell('', 0, 1, variants > 1 ? `v${v}` : dir ? `${dir}` : 'v0', v);
    }
  });
  return { canvas, frames };
}

function firstFrame(entry) {
  const { dirs, anims, variants } = layoutOf(entry);
  if (anims.length) return dirs[0] ? `${anims[0][0]}:${dirs[0]}:0` : `${anims[0][0]}:0`;
  return variants > 1 ? 'v0' : dirs[0] ? dirs[0] : 'v0';
}

export const assets = {
  /** Called by kit/boot.js: `source` is a path, an object or false. */
  async init(source, { pixel = true } = {}) {
    S.pixel = pixel;
    S.entries.clear();
    S.status = {};
    let manifest = { assets: [] };
    if (source && typeof source === 'object') manifest = source;
    else if (source) {
      try {
        const res = await fetch(source, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        manifest = await res.json();
      } catch (err) {
        console.error(`assets: could not load ${source}: ${err.message}`);
      }
    }
    S.manifest = manifest;
    for (const entry of manifest.assets || []) {
      if (!entry || !entry.id) continue;
      if (S.entries.has(entry.id)) console.warn(`assets: "${entry.id}" is in the manifest twice. The first one is used.`);
      else S.entries.set(entry.id, entry);
    }
    return manifest;
  },

  /** Called in the kit's loading scene: queue the files that exist. */
  queue(scene) {
    for (const entry of S.entries.values()) if (entry.file) scene.load.image(`file:${entry.id}`, entry.file);
  },

  /** Called in the kit's loading scene: make every texture and animation. */
  build(scene) {
    const tm = scene.textures;
    if (!tm.exists('gs64:pixel')) {
      const make = (key, size, draw) => {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        draw(c.getContext('2d'));
        tm.addCanvas(key, c);
      };
      make('gs64:pixel', 1, (ctx) => rect(ctx, 0, 0, 1, 1, '#ffffff'));
      make('gs64:dot', 8, (ctx) => disc(ctx, 4, 4, 4, 4, '#ffffff'));
      make('gs64:spark', 7, (ctx) => poly(ctx, [[3.5, 0], [7, 3.5], [3.5, 7], [0, 3.5]], '#ffffff'));
    }
    for (const entry of S.entries.values()) {
      if (tm.exists(entry.id)) continue;
      let image = null;
      if (entry.file && tm.exists(`file:${entry.id}`)) image = tm.get(`file:${entry.id}`).getSourceImage();
      S.status[entry.id] = image ? 'file' : 'placeholder';
      const { canvas, frames } = buildCanvas(entry, image);
      const tex = tm.addCanvas(entry.id, canvas);
      for (const f of frames) tex.add(f.name, 0, f.x, f.y, f.w, f.h);
      const { dirs, anims } = layoutOf(entry);
      for (const [anim, a] of anims) {
        for (const dir of dirs) {
          const key = dir ? `${entry.id}:${anim}:${dir}` : `${entry.id}:${anim}`;
          if (scene.anims.exists(key)) continue;
          const n = Math.max(1, a.frames || 1);
          scene.anims.create({
            key,
            frames: Array.from({ length: n }, (_, i) => ({ key: entry.id, frame: dir ? `${anim}:${dir}:${i}` : `${anim}:${i}` })),
            frameRate: a.fps || 8,
            repeat: a.loop === false ? 0 : -1,
          });
        }
      }
    }
  },

  has: (id) => S.entries.has(id),
  entry(id) {
    const e = S.entries.get(id);
    if (!e) throw new Error(`assets: "${id}" is not in assets/manifest.json. Known ids: ${[...S.entries.keys()].join(', ') || 'none'}`);
    return e;
  },
  /** Direction names of a character, in sheet order. */
  dirs: (id) => DIRS[assets.entry(id).directions] || DIRS[1],
  /** The animation key: assets.anim('hero', 'walk', 'NE') -> 'hero:walk:NE'. */
  anim(id, name, dir) {
    return dir ? `${id}:${name}:${dir}` : `${id}:${name}`;
  },
  hasAnim(id, name) {
    const e = S.entries.get(id);
    return !!(e && e.animations && e.animations[name]);
  },
  origin(id) {
    const e = S.entries.get(id);
    return e && e.anchor ? e.anchor : [0.5, 0.5];
  },
  firstFrame: (id) => firstFrame(assets.entry(id)),
  /** Make an image (or a sprite, when the asset has animations) with the right origin and first frame. */
  add(scene, id, x, y, opts = {}) {
    const entry = assets.entry(id);
    const animated = !!(entry.animations && Object.keys(entry.animations).length);
    const frame = opts.frame || firstFrame(entry);
    const obj = animated || opts.sprite ? scene.add.sprite(x, y, id, frame) : scene.add.image(x, y, id, frame);
    const [ox, oy] = assets.origin(id);
    obj.setOrigin(ox, oy);
    if (opts.depth != null) obj.setDepth(opts.depth);
    if (opts.play) obj.play(opts.play.includes(':') ? opts.play : assets.anim(id, opts.play));
    return obj;
  },
  get status() {
    return { ...S.status };
  },
  get manifest() {
    return S.manifest;
  },
  get ids() {
    return [...S.entries.keys()];
  },
};
