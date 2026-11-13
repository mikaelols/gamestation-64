// Label artwork helpers for the forge.
//
//   drawStandIn(theme, colors, seed)  a painted stand-in picture, used when there is no OpenAI key
//   fitToLabel(source)                crop any picture to the label's shape and compress it
//
// Both return a canvas the size of the cartridge label (1024 x 522).

const W = 1024;
const H = 522;
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", system-ui, sans-serif';

function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mix = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

const norm = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#7a3cff');

function glyph(ctx, g, x, y, size, rot = 0, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.font = `${size}px ${EMOJI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(g, 0, size * 0.05);
  ctx.restore();
}

/** A painted stand-in: sunburst sky, layered hills, the hero big in the middle, goodies and hazards around it. */
export function drawStandIn(theme, colors, seed = 1) {
  const c1 = norm(colors?.[0]);
  const c2 = norm(colors?.[1]);
  const bg1 = norm(theme?.bg?.[0] || '#14103a');
  const bg2 = norm(theme?.bg?.[1] || '#2a0f4a');
  const rnd = rng(seed);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d');

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, bg1);
  sky.addColorStop(0.6, bg2);
  sky.addColorStop(1, mix(bg2, c1, 0.45));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // sunburst behind the hero
  const cx = W * (0.46 + rnd() * 0.1);
  const cy = H * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  const rays = 22;
  for (let i = 0; i < rays; i++) {
    ctx.rotate((Math.PI * 2) / rays);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1400, -60);
    ctx.lineTo(1400, 60);
    ctx.fill();
  }
  ctx.restore();
  const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 260);
  halo.addColorStop(0, mix('#ffffff', c1, 0.35));
  halo.addColorStop(0.35, 'rgba(255,255,255,0.18)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // stars
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.6;
    ctx.fillStyle = '#fff';
    const s = 1 + rnd() * 2.4;
    ctx.fillRect(rnd() * W, rnd() * H * 0.7, s, s);
  }
  ctx.globalAlpha = 1;

  // hills
  const hill = (y, amp, col, phase) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) ctx.lineTo(x, y + Math.sin(x / 130 + phase) * amp + Math.sin(x / 47 + phase * 2) * amp * 0.25);
    ctx.lineTo(W, H);
    ctx.fill();
  };
  hill(H * 0.74, 22, mix(bg2, c2, 0.28), rnd() * 6);
  hill(H * 0.84, 18, mix(bg1, c2, 0.16), rnd() * 6);
  hill(H * 0.93, 12, mix('#000000', bg1, 0.7), rnd() * 6);

  // goodies and hazards
  const scatter = (g, n, minS, maxS, alpha) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 150 + rnd() * 420;
      const x = cx + Math.cos(a) * r * 1.35;
      const y = cy + Math.sin(a) * r * 0.62;
      if (x < 20 || x > W - 20 || y < 20 || y > H - 20) continue;
      ctx.shadowColor = c1;
      ctx.shadowBlur = 18;
      glyph(ctx, g, x, y, minS + rnd() * (maxS - minS), (rnd() - 0.5) * 1.2, alpha);
    }
    ctx.shadowBlur = 0;
  };
  scatter(theme?.good || '💎', 11, 34, 66, 1);
  scatter(theme?.bad || '🔥', 6, 44, 84, 0.92);

  // the hero
  ctx.shadowColor = c2;
  ctx.shadowBlur = 40;
  glyph(ctx, theme?.glyph || '🛸', cx, cy - 8, 250, -0.06);
  ctx.shadowBlur = 0;

  // vignette
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.7);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
  return canvas;
}

/** Crop any picture (an Image or canvas) to the label's proportions, centred. */
export function fitToLabel(source) {
  const sw = source.naturalWidth || source.width;
  const sh = source.naturalHeight || source.height;
  const scale = Math.max(W / sw, H / sh);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, (W - sw * scale) / 2, (H - sh * scale) / 2, sw * scale, sh * scale);
  return canvas;
}

export const toDataUrl = (canvas) => canvas.toDataURL('image/webp', 0.9);

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The artwork could not be loaded.'));
    img.src = url;
  });
}
