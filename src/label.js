// Draws cartridge labels onto 2D canvases (used as textures on the 3D carts).
// A game with a label image uses it as-is; otherwise a label is generated
// from the title and colours so every game looks finished out of the box.

export const LABEL_PX = { w: 1024, h: 522 };
export const BACK_PX = { w: 1024, h: 440 };
// The site logo moulded into the shell (front and back): size of its relief maps.
export const MARK_PX = { w: 1100, h: 110 };

const DISPLAY = '"Titan One", "Arial Black", sans-serif';
const PIXEL = '"Silkscreen", "Courier New", monospace';
const BODY = '"Rubik", system-ui, sans-serif';
const MARKER = '"Permanent Marker", "Comic Sans MS", cursive';

const PALETTES = [
  ['#ff3d7f', '#ffb238'],
  ['#00c2ff', '#7a3cff'],
  ['#19d38a', '#0a6cf1'],
  ['#ffd23f', '#ee4266'],
  ['#ff6b35', '#6a0572'],
  ['#3bceac', '#540d6e'],
  ['#f72585', '#4361ee'],
  ['#a6e22e', '#0b8a6f'],
];
const POPS = ['#ffe14d', '#00e5ff', '#ff5ad1', '#b6ff3b'];

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The two accent colours of a game (from game.json, or derived from its name). */
export function gameColors(game) {
  const p = PALETTES[hash(game.slug) % PALETTES.length];
  return [game.colors?.[0] || p[0], game.colors?.[1] || p[1]];
}

/**
 * Fonts needed for the first screen: the title (Lilita One), the tagline (Rubik 500), the labels
 * on the front of the cartridges (Titan One, Silkscreen) and, only if a game has a handwritten
 * "prototype" label, Permanent Marker. Everything else loads later (see loadLateFonts).
 * Waits at most 2.5 s, so a slow font never holds the page up.
 */
export async function ensureFonts(games = []) {
  if (!document.fonts?.load) return;
  const wanted = [
    `400 64px ${DISPLAY}`,
    `400 48px "Lilita One"`,
    `400 32px ${PIXEL}`,
    `700 32px ${PIXEL}`,
    `500 32px ${BODY}`,
  ];
  if (games.some((g) => g.labelStyle === 'prototype')) wanted.push(`400 48px ${MARKER}`);
  const timeout = new Promise((r) => setTimeout(r, 2500));
  await Promise.race([Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => {}))), timeout]);
}

// The back of a cartridge uses Rubik 400 and 700, which nothing on the first screen needs. They
// load once the page is up; a back label drawn before they arrive is redrawn when they do.
const lateWaiters = new Set();
let lateFontsLoaded = false;

export function loadLateFonts() {
  if (lateFontsLoaded || !document.fonts?.load) return Promise.resolve();
  return Promise.all([`400 32px ${BODY}`, `700 32px ${BODY}`].map((f) => document.fonts.load(f).catch(() => {}))).then(() => {
    lateFontsLoaded = true;
    for (const redraw of lateWaiters) redraw();
    lateWaiters.clear();
  });
}

/** Run `redraw` once the late fonts have arrived (or never, if they already have). */
export function whenLateFonts(redraw) {
  if (!lateFontsLoaded) lateWaiters.add(redraw);
}

export function loadLabelImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function playersText(players) {
  if (!players) return '';
  const p = String(players).trim();
  if (/[a-z]/i.test(p)) return p.toUpperCase();
  return p === '1' ? '1 PLAYER' : `${p} PLAYERS`;
}

// ---------- helpers ----------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

/** Pick the line breaks (1-3 lines) that let the title be set as large as possible. */
function fitTitle(ctx, text, maxW, maxH, font, cap) {
  const words = text.split(/\s+/).filter(Boolean);
  const layouts = [[words.join(' ')]];
  for (let i = 1; i < words.length; i++) {
    layouts.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    for (let j = i + 1; j < words.length; j++) {
      layouts.push([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')]);
    }
  }
  let best = null;
  ctx.font = `100px ${font}`;
  for (const lines of layouts) {
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const size = Math.min((maxW / widest) * 100, maxH / lines.length, cap);
    if (!best || size > best.size + 0.5) best = { lines, size };
  }
  return best;
}

function drawCover(ctx, img, W, H) {
  const scale = Math.max(W / img.width, H / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}

// ---------- front label styles ----------

function drawConfetti(ctx, rnd, W, H, pop) {
  const inks = ['#ffffff', '#141226', pop];
  for (let i = 0; i < 20; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const size = 16 + rnd() * 30;
    const kind = Math.floor(rnd() * 6);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI * 2);
    ctx.globalAlpha = 0.55 + rnd() * 0.4;
    ctx.fillStyle = ctx.strokeStyle = inks[Math.floor(rnd() * inks.length)];
    ctx.lineWidth = 7;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    if (kind === 0) {
      ctx.arc(0, 0, size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 1) {
      ctx.arc(0, 0, size * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 2) {
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.9, size * 0.6);
      ctx.lineTo(-size * 0.9, size * 0.6);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 3) {
      for (let k = 0; k < 5; k++) ctx.lineTo((k - 2) * size * 0.6, k % 2 ? -size * 0.4 : size * 0.4);
      ctx.stroke();
    } else if (kind === 4) {
      ctx.moveTo(-size * 0.7, 0);
      ctx.lineTo(size * 0.7, 0);
      ctx.moveTo(0, -size * 0.7);
      ctx.lineTo(0, size * 0.7);
      ctx.stroke();
    } else {
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          ctx.moveTo((a - 1) * 16 + 4, (b - 1) * 16);
          ctx.arc((a - 1) * 16, (b - 1) * 16, 4, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Title, info strip and GS·64 tag: the printed parts of a label, shared by generated and artwork labels. */
function drawLabelText(ctx, game, W, H, pop, o = { cy: 0.44, maxH: 0.56, cap: 178 }) {
  // title
  const title = game.title.toUpperCase();
  const fit = fitTitle(ctx, title, W * 0.84, H * o.maxH, DISPLAY, o.cap);
  const size = fit.size;
  ctx.save();
  ctx.translate(W / 2, H * o.cy);
  ctx.rotate(-0.045);
  ctx.font = `${size}px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const ink = '#16112e';
  const depth = Math.max(6, Math.round(size * 0.09));
  fit.lines.forEach((line, i) => {
    const y = (i - (fit.lines.length - 1) / 2) * size * 0.98;
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = size * 0.17;
    for (let k = depth; k >= 0; k -= 2) ctx.strokeText(line, k, y + k);
    const fill = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    fill.addColorStop(0, '#ffffff');
    fill.addColorStop(0.55, '#fff6c9');
    fill.addColorStop(1, pop);
    ctx.fillStyle = fill;
    ctx.fillText(line, 0, y);
  });
  ctx.restore();

  // bottom info strip
  const stripH = 64;
  ctx.fillStyle = 'rgba(14,11,30,0.9)';
  ctx.fillRect(0, H - stripH, W, stripH);
  ctx.fillStyle = pop;
  ctx.fillRect(0, H - stripH - 6, W, 6);
  ctx.textBaseline = 'middle';
  ctx.font = `700 26px ${PIXEL}`;
  const genre = (game.genre || '').toUpperCase();
  const players = playersText(game.players);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  if (genre) ctx.fillText(genre, 34, H - stripH / 2 + 1);
  ctx.fillStyle = pop;
  ctx.textAlign = 'right';
  if (players) ctx.fillText(players, W - 34, H - stripH / 2 + 1);
  if (!genre && !players) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textAlign = 'center';
    ctx.fillText('GAMESTATION 64', W / 2, H - stripH / 2 + 1);
  }

  // brand tag
  ctx.save();
  ctx.translate(30, 26);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 0, 0, 118, 40, 10);
  ctx.fill();
  ctx.fillStyle = '#16112e';
  ctx.font = `700 22px ${PIXEL}`;
  ctx.textAlign = 'center';
  ctx.fillText('GS·64', 59, 22);
  ctx.restore();

}

function drawAuto(ctx, game, W, H) {
  const [c1, c2] = gameColors(game);
  const rnd = mulberry32(hash(game.slug));
  const pop = POPS[Math.floor(rnd() * POPS.length)];

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, c1);
  bg.addColorStop(1, c2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // sunburst
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#ffffff';
  const cx = W * (0.3 + rnd() * 0.4);
  const cy = H * (0.9 + rnd() * 0.4);
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2;
    const a1 = a0 + Math.PI / rays;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * 1600, cy + Math.sin(a0) * 1600);
    ctx.lineTo(cx + Math.cos(a1) * 1600, cy + Math.sin(a1) * 1600);
    ctx.fill();
  }
  ctx.restore();

  drawConfetti(ctx, rnd, W, H, pop);

  // darken slightly behind the title so it always reads
  const shade = ctx.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.45, W * 0.55);
  shade.addColorStop(0, 'rgba(10,8,30,0.34)');
  shade.addColorStop(1, 'rgba(10,8,30,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  drawLabelText(ctx, game, W, H, pop);

  if (game.badge) drawBadge(ctx, W, game.badge, pop);
}

function drawBadge(ctx, W, text, pop) {
  const cx = W - 104;
  const cy = 98;
  const spikes = 14;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.2);
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const rad = i % 2 ? 58 : 80;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = pop === '#ffe14d' ? '#ff3d7f' : '#ffe14d';
  ctx.strokeStyle = '#16112e';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.fill();
  ctx.stroke();
  const label = String(text).toUpperCase().slice(0, 8);
  let size = 34;
  ctx.font = `${size}px ${DISPLAY}`;
  const w = ctx.measureText(label).width;
  if (w > 96) size *= 96 / w;
  ctx.font = `${size}px ${DISPLAY}`;
  ctx.fillStyle = '#16112e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 2);
  ctx.restore();
}

function drawTape(ctx, W, H, text) {
  ctx.save();
  ctx.translate(W / 2, H * 0.83);
  ctx.rotate(-0.07);
  const bw = W * 1.2;
  const bh = 76;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#ffd400';
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.shadowColor = 'transparent';
  // hazard stripes along both edges
  ctx.fillStyle = '#16112e';
  for (let x = -bw / 2; x < bw / 2; x += 34) {
    for (const y of [-bh / 2, bh / 2 - 12]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 17, y);
      ctx.lineTo(x + 5, y + 12);
      ctx.lineTo(x - 12, y + 12);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.font = `700 38px ${PIXEL}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const unit = `${text}   ★   `;
  const uw = ctx.measureText(unit).width;
  for (let x = -uw * 2; x <= uw * 2; x += uw) ctx.fillText(unit, x, 2);
  ctx.restore();
}

function drawPrototype(ctx, game, W, H) {
  const rnd = mulberry32(hash(game.slug) ^ 0x9e3779b9);
  ctx.fillStyle = '#ece5cf';
  ctx.fillRect(0, 0, W, H);

  // paper speckle
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(90,70,40,${0.03 + rnd() * 0.06})`;
    ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  // ruled lines
  ctx.strokeStyle = 'rgba(60,110,190,0.28)';
  ctx.lineWidth = 2;
  for (let y = 120; y < H - 40; y += 52) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(210,50,50,0.4)';
  ctx.beginPath();
  ctx.moveTo(96, 0);
  ctx.lineTo(96, H);
  ctx.stroke();

  ctx.fillStyle = '#23202e';
  ctx.textBaseline = 'middle';
  ctx.font = `700 26px ${PIXEL}`;
  ctx.textAlign = 'left';
  ctx.fillText('DEV CARTRIDGE', 120, 54);
  ctx.textAlign = 'right';
  ctx.font = `400 22px ${PIXEL}`;
  ctx.fillText(`BUILD 0.${1 + Math.floor(rnd() * 8)}.${Math.floor(rnd() * 90)}`, W - 40, 54);

  // handwritten title
  const fit = fitTitle(ctx, game.title, W * 0.74, H * 0.46, MARKER, 150);
  ctx.save();
  ctx.translate(W / 2 + 30, H * 0.5);
  ctx.rotate(-0.05);
  ctx.font = `${fit.size}px ${MARKER}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1b1830';
  fit.lines.forEach((line, i) => {
    ctx.fillText(line, 0, (i - (fit.lines.length - 1) / 2) * fit.size * 1.02);
  });
  ctx.restore();

  // stamp
  ctx.save();
  ctx.translate(W - 190, H - 96);
  ctx.rotate(0.14);
  ctx.globalAlpha = 0.72;
  ctx.strokeStyle = ctx.fillStyle = '#c8232c';
  ctx.lineWidth = 6;
  roundRect(ctx, -150, -36, 300, 72, 8);
  ctx.stroke();
  ctx.font = `700 34px ${PIXEL}`;
  ctx.textAlign = 'center';
  ctx.fillText('PROTOTYPE', 0, 3);
  ctx.restore();

  ctx.fillStyle = 'rgba(35,32,46,0.75)';
  ctx.font = `400 18px ${PIXEL}`;
  ctx.textAlign = 'left';
  ctx.fillText('PROPERTY OF GAMESTATION LABS · DO NOT REMOVE', 120, H - 30);

  // masking tape
  ctx.save();
  ctx.translate(W * 0.36, 8);
  ctx.rotate(-0.06);
  ctx.fillStyle = 'rgba(232,205,140,0.82)';
  ctx.fillRect(-110, -22, 220, 48);
  ctx.restore();
}

/** A label made of artwork (from the forge): the picture, then the title and info printed on top. */
function drawArtOverlay(ctx, game, W, H) {
  const rnd = mulberry32(hash(game.slug));
  const pop = POPS[Math.floor(rnd() * POPS.length)];
  const shade = ctx.createLinearGradient(0, H * 0.3, 0, H);
  shade.addColorStop(0, 'rgba(10,8,30,0)');
  shade.addColorStop(1, 'rgba(10,8,30,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  drawLabelText(ctx, game, W, H, pop, { cy: 0.6, maxH: 0.36, cap: 150 });
  if (game.badge) drawBadge(ctx, W, game.badge, pop);
}

/** The empty cartridge: a blank write-in label with a big plus, waiting for an idea. */
function drawBlank(ctx, game, W, H) {
  const [c1, c2] = gameColors(game);
  const rnd = mulberry32(hash('blank-cartridge'));
  const ink = '#16112e';
  ctx.fillStyle = '#efe9d6';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = `rgba(90,70,40,${0.03 + rnd() * 0.06})`;
    ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
  }

  // dashed cut-out border
  ctx.save();
  ctx.setLineDash([24, 14]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(22,17,46,0.45)';
  ctx.lineWidth = 5;
  roundRect(ctx, 26, 26, W - 52, H - 52, 28);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  ctx.font = `700 24px ${PIXEL}`;
  ctx.textAlign = 'left';
  ctx.fillText('EMPTY CARTRIDGE', 60, 62);
  ctx.textAlign = 'right';
  ctx.font = `400 20px ${PIXEL}`;
  ctx.fillText('NO. 000 · GS·64', W - 60, 62);

  // plus in a dashed circle
  const cx = W / 2;
  const cy = H * 0.4;
  const r = 98;
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.globalAlpha = 0.16;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.setLineDash([16, 12]);
  ctx.lineWidth = 6;
  ctx.strokeStyle = grad;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineWidth = 22;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(cx - 46, cy);
  ctx.lineTo(cx + 46, cy);
  ctx.moveTo(cx, cy - 46);
  ctx.lineTo(cx, cy + 46);
  ctx.stroke();
  ctx.lineWidth = 12;
  ctx.strokeStyle = grad;
  ctx.stroke();
  ctx.restore();

  // headline
  ctx.save();
  ctx.translate(cx, H * 0.7);
  ctx.rotate(-0.03);
  ctx.font = `64px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = c1;
  ctx.fillText('YOUR GAME HERE', 5, 6);
  ctx.fillStyle = ink;
  ctx.fillText('YOUR GAME HERE', 0, 0);
  ctx.restore();

  // write-in line
  ctx.textAlign = 'left';
  ctx.font = `400 22px ${PIXEL}`;
  ctx.fillStyle = 'rgba(22,17,46,0.7)';
  ctx.fillText('IDEA:', 74, H - 62);
  ctx.fillStyle = 'rgba(22,17,46,0.45)';
  ctx.fillRect(170, H - 52, W - 170 - 74, 3);
  ctx.textAlign = 'right';
  ctx.font = `400 18px ${PIXEL}`;
  ctx.fillText('PRESS START TO FILL IT IN', W - 74, H - 80);
}

/** Front label. Pass `img` (a loaded Image) to use the game's own label art. */
export function drawFrontLabel(canvas, game, img) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);

  if (img) {
    drawCover(ctx, img, W, H);
    if (game.labelStyle === 'art') drawArtOverlay(ctx, game, W, H);
  } else if (game.labelStyle === 'blank') drawBlank(ctx, game, W, H);
  else if (game.labelStyle === 'prototype') drawPrototype(ctx, game, W, H);
  else drawAuto(ctx, game, W, H);

  if (game.status === 'coming-soon' && game.labelStyle !== 'prototype') drawTape(ctx, W, H, 'COMING SOON');

  // print finish: soft sheen + hairline edge
  const sheen = ctx.createLinearGradient(0, 0, W * 0.6, H);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, W, H);
}

// ---------- logo marks ----------

/** Draw `logo` centred and scaled to fit inside the canvas, keeping its proportions. */
function drawContained(ctx, logo, W, H, maxW, maxH) {
  const s = Math.min((W * maxW) / logo.width, (H * maxH) / logo.height);
  const w = logo.width * s;
  const h = logo.height * s;
  ctx.drawImage(logo, (W - w) / 2, (H - h) / 2, w, h);
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Separable Gaussian blur of a W x H float field, in place. */
function blurField(field, W, H, sigma) {
  const r = Math.ceil(sigma * 3);
  const kernel = new Float32Array(r * 2 + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += kernel[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
  const tmp = new Float32Array(field.length);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += field[y * W + Math.min(W - 1, Math.max(0, x + k))] * kernel[k + r];
      tmp[y * W + x] = acc;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x] * kernel[k + r];
      field[y * W + x] = acc;
    }
  }
}

/**
 * Turn the logo into a moulded relief, like the raised logo on a real cartridge shell.
 *
 * Paints two canvases that are used together on a decal in the shell's own colour:
 *  - `maskCanvas`:   white, with alpha covering the raised area (and its sloped edges)
 *  - `normalCanvas`: a tangent-space normal map of the relief, so light catches the edges
 *
 * Height comes from the logo itself: its silhouette stands proud of the surface, with the dark
 * outline sitting one step lower than the silver letters and the white "64" digits.
 * Pass `logo = null` for a flat, invisible mark (used until the image has loaded).
 */
export function paintRelief(maskCanvas, normalCanvas, logo, { strength = 2.6, soften = 1.1 } = {}) {
  const W = maskCanvas.width;
  const H = maskCanvas.height;
  const mctx = maskCanvas.getContext('2d');
  const nctx = normalCanvas.getContext('2d');
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.clearRect(0, 0, W, H);
  nctx.setTransform(1, 0, 0, 1, 0, 0);
  nctx.fillStyle = 'rgb(128,128,255)'; // flat
  nctx.fillRect(0, 0, W, H);
  if (!logo) return;

  const work = document.createElement('canvas');
  work.width = W;
  work.height = H;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  drawContained(wctx, logo, W, H, 0.97, 0.88);
  const px = wctx.getImageData(0, 0, W, H).data;

  const n = W * H;
  const silhouette = new Float32Array(n);
  const height = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = px[i * 4 + 3] / 255;
    const lum = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    silhouette[i] = a;
    height[i] = a * (0.4 + 0.6 * smoothstep(0.36, 0.6, lum)); // outline low, silver and digits high
  }
  blurField(silhouette, W, H, soften);
  blurField(height, W, H, soften);

  const mask = mctx.createImageData(W, H);
  const normal = nctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const hx = height[y * W + Math.min(W - 1, x + 1)] - height[y * W + Math.max(0, x - 1)];
      const hy = height[Math.min(H - 1, y + 1) * W + x] - height[Math.max(0, y - 1) * W + x];
      // Tangent space: +x right, +y up. Canvas y runs downwards, hence the sign on ny.
      let nx = -hx * 0.5 * strength;
      let ny = hy * 0.5 * strength;
      const len = Math.hypot(nx, ny, 1);
      nx /= len;
      ny /= len;
      normal.data[i * 4] = (nx * 0.5 + 0.5) * 255;
      normal.data[i * 4 + 1] = (ny * 0.5 + 0.5) * 255;
      normal.data[i * 4 + 2] = (1 / len * 0.5 + 0.5) * 255;
      normal.data[i * 4 + 3] = 255;
      mask.data[i * 4] = mask.data[i * 4 + 1] = mask.data[i * 4 + 2] = 255;
      mask.data[i * 4 + 3] = Math.min(1, silhouette[i] * 10) * 255; // include the sloped skirt
    }
  }
  nctx.putImageData(normal, 0, 0);
  mctx.putImageData(mask, 0, 0);
}

// ---------- back sticker ----------

export function drawBackLabel(canvas, game) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const rnd = mulberry32(hash(game.slug) ^ 0x51ed270b);
  const ink = '#1d1c26';

  ctx.fillStyle = '#dcdad2';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  roundRect(ctx, 16, 16, W - 32, H - 32, 14);
  ctx.stroke();

  const left = 44;
  const colW = 610;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // title
  let size = 46;
  ctx.font = `${size}px ${DISPLAY}`;
  const tw = ctx.measureText(game.title).width;
  if (tw > colW) size *= colW / tw;
  ctx.font = `${size}px ${DISPLAY}`;
  ctx.fillStyle = ink;
  ctx.fillText(game.title, left, 82);

  let y = 118;
  if (game.tagline) {
    ctx.font = `500 23px ${BODY}`;
    ctx.fillStyle = '#4a4858';
    ctx.fillText(wrapLines(ctx, game.tagline, colW, 1)[0], left, y);
    y += 14;
  }
  ctx.fillStyle = ink;
  ctx.fillRect(left, y, colW, 3);
  y += 38;

  ctx.font = `400 23px ${BODY}`;
  ctx.fillStyle = '#2a2836';
  const desc = game.description || 'No description yet. Add one in game.json.';
  const hasControls = !!game.controls;
  for (const line of wrapLines(ctx, desc, colW, hasControls ? 4 : 7)) {
    ctx.fillText(line, left, y);
    y += 31;
  }

  if (hasControls) {
    const cy = H - 108;
    ctx.font = `700 17px ${PIXEL}`;
    ctx.fillStyle = '#6a6878';
    ctx.fillText('CONTROLS', left, cy);
    ctx.font = `500 22px ${BODY}`;
    ctx.fillStyle = ink;
    wrapLines(ctx, game.controls, colW, 2).forEach((line, i) => ctx.fillText(line, left, cy + 32 + i * 29));
  }

  // spec boxes
  const bx = 700;
  const bw = W - bx - 44;
  const specs = [
    ['GENRE', game.genre || '—'],
    ['PLAYERS', game.players || '—'],
    ['YEAR', game.year || '—'],
  ];
  specs.forEach(([k, v], i) => {
    const by = 44 + i * 82;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by, bw, 68, 8);
    ctx.stroke();
    ctx.font = `700 15px ${PIXEL}`;
    ctx.fillStyle = '#6a6878';
    ctx.fillText(k, bx + 14, by + 24);
    let vs = 25;
    ctx.font = `700 ${vs}px ${BODY}`;
    const vw = ctx.measureText(String(v)).width;
    if (vw > bw - 28) vs *= (bw - 28) / vw;
    ctx.font = `700 ${vs}px ${BODY}`;
    ctx.fillStyle = ink;
    ctx.fillText(String(v), bx + 14, by + 54);
  });

  // barcode + serial
  const barY = 44 + 3 * 82 + 6;
  let x = bx;
  ctx.fillStyle = ink;
  while (x < bx + bw - 4) {
    const w = 2 + Math.floor(rnd() * 3) * 2;
    if (rnd() > 0.35) ctx.fillRect(x, barY, Math.min(w, bx + bw - x), 62);
    x += w + 2;
  }
  ctx.font = `400 16px ${PIXEL}`;
  ctx.fillStyle = '#4a4858';
  const serial = `GS64-${(hash(game.slug) % 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
  ctx.fillText(serial, bx, barY + 86);
  ctx.textAlign = 'right';
  ctx.fillText(game.status === 'playable' ? 'READY' : 'IN DEV', bx + bw, barY + 86);
}
