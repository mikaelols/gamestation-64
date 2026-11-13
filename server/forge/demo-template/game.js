// The game itself: a top-down arena. Collect the good things, dodge the bad ones.
import { CONFIG as C } from './config.js';

const KEYS = {
  ArrowLeft: 'l', a: 'l', A: 'l',
  ArrowRight: 'r', d: 'r', D: 'r',
  ArrowUp: 'u', w: 'u', W: 'u',
  ArrowDown: 'd', s: 'd', S: 'd',
};
const rand = (a, b) => a + Math.random() * (b - a);
const BEST_KEY = `gs64:${C.key}:best`;
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", system-ui, sans-serif';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}
function saveBest(v) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* storage unavailable */
  }
}

export function createGame({ canvas, audio, fx }) {
  const ctx = canvas.getContext('2d');
  let W = 640;
  let H = 400;
  let dpr = 1;
  const held = { l: false, r: false, u: false, d: false };
  const ptr = { x: 0, y: 0, down: false };
  const P = { x: 0, y: 0, vx: 0, vy: 0, r: 20, shield: 0, magnet: 0, inv: 0 };
  const S = {
    mode: 'title', t: 0, score: 0, best: C.highscore ? loadBest() : 0, lives: 3, level: 1, combo: 1, comboT: 0,
    timeLeft: C.roundTime, collected: 0, items: [], foes: [], pows: [], spawnT: 0, foeT: 1, powT: 9,
    paused: false, newBest: false, reason: '',
  };
  const stars = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 2 + 0.5, v: Math.random() * 0.02 + 0.005 }));

  function reset() {
    Object.assign(S, { score: 0, lives: 3, level: 1, combo: 1, comboT: 0, timeLeft: C.roundTime, collected: 0, items: [], foes: [], pows: [], spawnT: 0, foeT: 1, powT: 9, paused: false, newBest: false, reason: '' });
    Object.assign(P, { x: W / 2, y: H / 2, vx: 0, vy: 0, shield: 0, magnet: 0, inv: 0 });
  }

  function start() {
    reset();
    S.mode = 'play';
    audio.start();
  }

  function gameOver(reason) {
    S.mode = 'over';
    S.reason = reason;
    audio.over();
    if (C.highscore && S.score > S.best) {
      S.best = S.score;
      S.newBest = true;
      saveBest(S.best);
    }
  }

  function spawnItem() {
    const pad = 40;
    S.items.push({ x: rand(pad, W - pad), y: rand(pad + 50, H - pad), r: 15, life: 9, ph: Math.random() * 6.28 });
  }

  function spawnFoe() {
    const side = Math.floor(Math.random() * 4);
    const x = side === 0 ? -30 : side === 1 ? W + 30 : rand(0, W);
    const y = side === 2 ? -30 : side === 3 ? H + 30 : rand(0, H);
    const speed = (70 + S.level * 14) * C.difficulty;
    const a = Math.atan2(P.y + rand(-120, 120) - y, P.x + rand(-120, 120) - x);
    S.foes.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 17, speed, ph: Math.random() * 6.28 });
  }

  function takeHit() {
    if (P.inv > 0) return;
    if (P.shield > 0) {
      P.shield = 0;
      P.inv = 0.6;
      audio.power();
      return;
    }
    S.lives -= 1;
    S.combo = 1;
    P.inv = 1.6;
    audio.hit();
    fx.shake(14);
    fx.burst(P.x, P.y, C.colors.accent2, 18);
    if (S.lives <= 0) gameOver('OUT OF LIVES');
  }

  function pollPad() {
    const pad = navigator.getGamepads?.()[0];
    if (!pad) return [0, 0];
    if (pad.buttons[0]?.pressed && S.mode !== 'play') start();
    return [Math.abs(pad.axes[0]) > 0.2 ? pad.axes[0] : 0, Math.abs(pad.axes[1]) > 0.2 ? pad.axes[1] : 0];
  }

  function update(dt) {
    S.t += dt;
    for (const s of stars) s.y = (s.y + s.v * dt * 10) % 1;
    fx.update(dt);
    if (S.mode !== 'play' || S.paused) return;

    // movement: keys, pad or dragging a finger / the mouse
    const [gx, gy] = pollPad();
    let ix = (held.r ? 1 : 0) - (held.l ? 1 : 0) + gx;
    let iy = (held.d ? 1 : 0) - (held.u ? 1 : 0) + gy;
    if (ptr.down) {
      const dx = ptr.x - P.x;
      const dy = ptr.y - P.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        ix = dx / Math.max(d, 60);
        iy = dy / Math.max(d, 60);
      }
    }
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    const accel = 1500;
    P.vx += ix * accel * dt;
    P.vy += iy * accel * dt;
    const drag = Math.pow(0.0025, dt);
    P.vx *= drag;
    P.vy *= drag;
    const max = 330;
    const sp = Math.hypot(P.vx, P.vy);
    if (sp > max) {
      P.vx *= max / sp;
      P.vy *= max / sp;
    }
    P.x = Math.min(W - P.r, Math.max(P.r, P.x + P.vx * dt));
    P.y = Math.min(H - P.r, Math.max(P.r + 40, P.y + P.vy * dt));
    P.inv = Math.max(0, P.inv - dt);
    P.shield = Math.max(0, P.shield - dt);
    P.magnet = Math.max(0, P.magnet - dt);

    if (C.roundTime > 0) {
      S.timeLeft -= dt;
      if (S.timeLeft <= 0) {
        S.timeLeft = 0;
        gameOver('TIME UP');
        return;
      }
    }
    S.comboT -= dt;
    if (S.comboT <= 0) S.combo = 1;

    S.spawnT -= dt;
    if (S.spawnT <= 0 && S.items.length < 7) {
      spawnItem();
      S.spawnT = Math.max(0.35, 1.1 - S.level * 0.06);
    }
    S.foeT -= dt;
    if (S.foeT <= 0) {
      spawnFoe();
      S.foeT = Math.max(0.7, (2.6 - S.level * 0.17) / C.difficulty);
    }
    if (C.powerups) {
      S.powT -= dt;
      if (S.powT <= 0 && S.pows.length < 1) {
        S.pows.push({ x: rand(60, W - 60), y: rand(120, H - 60), r: 16, kind: Math.random() < 0.5 ? 'shield' : 'magnet', life: 10 });
        S.powT = rand(11, 16);
      }
    }

    for (let i = S.items.length - 1; i >= 0; i--) {
      const it = S.items[i];
      it.life -= dt;
      if (P.magnet > 0) {
        const d = Math.hypot(P.x - it.x, P.y - it.y);
        if (d < 190) {
          it.x += ((P.x - it.x) / d) * 260 * dt;
          it.y += ((P.y - it.y) / d) * 260 * dt;
        }
      }
      if (Math.hypot(P.x - it.x, P.y - it.y) < P.r + it.r) {
        S.items.splice(i, 1);
        S.score += 10 * S.combo;
        fx.burst(it.x, it.y, C.colors.accent, 10);
        fx.text(it.x, it.y - 10, `+${10 * S.combo}`, C.colors.accent);
        audio.collect(S.combo);
        S.combo = Math.min(8, S.combo + 1);
        S.comboT = 2.2;
        S.collected += 1;
        if (S.collected % 8 === 0) {
          S.level += 1;
          audio.level();
          fx.text(W / 2, H / 2, `LEVEL ${S.level}`, '#fff');
        }
      } else if (it.life <= 0) {
        S.items.splice(i, 1);
      }
    }

    for (let i = S.pows.length - 1; i >= 0; i--) {
      const p = S.pows[i];
      p.life -= dt;
      if (Math.hypot(P.x - p.x, P.y - p.y) < P.r + p.r) {
        S.pows.splice(i, 1);
        if (p.kind === 'shield') P.shield = 6;
        else P.magnet = 7;
        audio.power();
        fx.text(p.x, p.y - 14, p.kind === 'shield' ? 'SHIELD' : 'MAGNET', '#fff');
      } else if (p.life <= 0) S.pows.splice(i, 1);
    }

    for (let i = S.foes.length - 1; i >= 0; i--) {
      const f = S.foes[i];
      if (S.level >= 3) {
        // from level 3 the hazards bend gently toward you
        const a = Math.atan2(P.y - f.y, P.x - f.x);
        const cur = Math.atan2(f.vy, f.vx);
        let diff = a - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const na = cur + Math.max(-1, Math.min(1, diff)) * 0.9 * dt;
        f.vx = Math.cos(na) * f.speed;
        f.vy = Math.sin(na) * f.speed;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.x < -80 || f.x > W + 80 || f.y < -80 || f.y > H + 80) {
        S.foes.splice(i, 1);
        continue;
      }
      if (Math.hypot(P.x - f.x, P.y - f.y) < P.r + f.r - 4) {
        S.foes.splice(i, 1);
        fx.burst(f.x, f.y, '#ff5a5a', 10);
        takeHit();
      }
    }
  }

  function glyph(g, x, y, size) {
    ctx.font = `${size}px ${EMOJI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g, x, y + size * 0.05);
  }

  function panel(lines, y0) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    let y = y0;
    for (const [text, size, color] of lines) {
      ctx.font = `700 ${size}px system-ui, sans-serif`;
      ctx.fillStyle = color || '#fff';
      ctx.fillText(text, W / 2, y);
      y += size * 1.45;
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [ox, oy] = fx.offset();
    ctx.translate(ox, oy);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.colors.bg1);
    g.addColorStop(1, C.colors.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.fillStyle = '#fff';
    for (const s of stars) {
      ctx.globalAlpha = 0.25 + s.s * 0.15;
      ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
    }
    ctx.globalAlpha = 1;

    // play field
    for (const it of S.items) {
      const bob = Math.sin(S.t * 4 + it.ph) * 3;
      ctx.globalAlpha = it.life < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(S.t * 10)) : 1;
      ctx.shadowColor = C.colors.accent;
      ctx.shadowBlur = C.access ? 0 : 16;
      glyph(C.good, it.x, it.y + bob, 30);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    for (const p of S.pows) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 6 + Math.sin(S.t * 6) * 2, 0, 6.28);
      ctx.stroke();
      glyph(p.kind === 'shield' ? C.power : '🧲', p.x, p.y, 26);
    }
    for (const f of S.foes) {
      ctx.save();
      ctx.translate(f.x, f.y);
      if (C.access) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, f.r + 3, 0, 6.28);
        ctx.stroke();
      }
      ctx.rotate(S.t * 2 + f.ph);
      glyph(C.bad, 0, 0, 34);
      ctx.restore();
    }
    if (S.mode !== 'title') {
      ctx.globalAlpha = P.inv > 0 && Math.floor(S.t * 14) % 2 ? 0.35 : 1;
      if (P.shield > 0) {
        ctx.strokeStyle = '#7fe9ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(P.x, P.y, P.r + 10, 0, 6.28);
        ctx.stroke();
      }
      if (P.magnet > 0) {
        ctx.strokeStyle = C.colors.accent;
        ctx.setLineDash([6, 8]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(P.x, P.y, 60 + Math.sin(S.t * 8) * 6, 0, 6.28);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      glyph(C.glyph, P.x, P.y, 42);
      ctx.globalAlpha = 1;
    }
    fx.draw(ctx);

    // HUD
    if (S.mode !== 'title') {
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, W, 38);
      ctx.fillStyle = '#fff';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${S.score}`, 14, 26);
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      if (C.highscore) ctx.fillText(`BEST ${S.best}`, 14 + ctx.measureText(`${S.score}`).width + 26, 25);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(`LEVEL ${S.level}${S.combo > 1 ? `   x${S.combo}` : ''}`, W / 2, 25);
      ctx.textAlign = 'right';
      const right = (C.roundTime > 0 ? `${Math.ceil(S.timeLeft)}s   ` : '') + '♥'.repeat(Math.max(0, S.lives));
      ctx.fillStyle = S.lives === 1 ? '#ff6b6b' : '#fff';
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText(right, W - 14, 26);
    }

    // screens
    const veil = () => {
      ctx.fillStyle = 'rgba(8,6,24,0.66)';
      ctx.fillRect(0, 0, W, H);
    };
    const pulse = Math.floor(S.t * 2) % 2 ? 0.45 : 1;
    if (S.mode === 'title') {
      veil();
      glyph(C.glyph, W / 2, H * 0.2, Math.min(80, H * 0.16));
      const big = Math.min(54, W / Math.max(8, C.title.length * 0.62));
      panel([[C.title.toUpperCase(), big, C.colors.accent]], H * 0.38);
      const lines = [];
      if (C.tutorial) {
        lines.push([`Collect ${C.good}  Dodge ${C.bad}`, 18, '#fff']);
        lines.push(['Move: arrows / WASD, or drag with finger or mouse', 14, 'rgba(255,255,255,0.75)']);
        if (C.powerups) lines.push([`Grab ${C.power} and 🧲 for a boost`, 14, 'rgba(255,255,255,0.75)']);
        if (C.pause) lines.push(['P pauses', 14, 'rgba(255,255,255,0.75)']);
      }
      if (C.highscore && S.best) lines.push([`Best: ${S.best}`, 16, C.colors.accent]);
      panel(lines, H * 0.5);
      ctx.globalAlpha = pulse;
      panel([['PRESS SPACE OR TAP TO START', 20, '#fff']], H * 0.9);
      ctx.globalAlpha = 1;
    } else if (S.mode === 'over') {
      veil();
      panel(
        [
          [S.reason, Math.min(46, W / 9), C.colors.accent2],
          [`Score ${S.score}`, 30, '#fff'],
          [S.newBest ? 'NEW BEST!' : C.highscore ? `Best ${S.best}` : `Level ${S.level}`, 18, C.colors.accent],
        ],
        H * 0.34,
      );
      ctx.globalAlpha = pulse;
      panel([['SPACE OR TAP TO PLAY AGAIN', 20, '#fff']], H * 0.82);
      ctx.globalAlpha = 1;
    } else if (S.paused) {
      veil();
      panel([['PAUSED', 44, '#fff'], ['Press P to continue', 18, 'rgba(255,255,255,0.8)']], H * 0.44);
    }
  }

  return {
    resize(w, h, ratio) {
      W = w;
      H = h;
      dpr = ratio;
      P.x = Math.min(Math.max(P.x || W / 2, P.r), W - P.r);
      P.y = Math.min(Math.max(P.y || H / 2, P.r), H - P.r);
    },
    key(k, down, repeat) {
      const dir = KEYS[k];
      if (dir) held[dir] = down;
      if (!down) return;
      if ((k === ' ' || k === 'Enter') && !repeat && S.mode !== 'play') start();
      if ((k === 'p' || k === 'P') && !repeat && C.pause && S.mode === 'play') S.paused = !S.paused;
    },
    pointer(x, y, down) {
      ptr.x = x;
      ptr.y = y;
      if (down && !ptr.down && S.mode !== 'play') start();
      ptr.down = down;
    },
    blur() {
      held.l = held.r = held.u = held.d = false;
      if (S.mode === 'play' && C.pause) S.paused = true;
    },
    update,
    draw,
  };
}
