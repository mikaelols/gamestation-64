// Particles, floating score text and screen shake.
export function createFx(C) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || C.access;
  const parts = [];
  const texts = [];
  let shakeT = 0;

  return {
    burst(x, y, color, n = 12) {
      if (!C.juice) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 60 + Math.random() * 190;
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.4, max: 0.9, size: 2 + Math.random() * 4, color });
      }
    },
    text(x, y, str, color = '#fff') {
      texts.push({ x, y, str, color, life: 0.9 });
    },
    shake(amount = 10) {
      if (C.juice && !reduce) shakeT = Math.max(shakeT, amount);
    },
    update(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.life -= dt;
        t.y -= 40 * dt;
        if (t.life <= 0) texts.splice(i, 1);
      }
      shakeT = Math.max(0, shakeT - dt * 40);
    },
    offset() {
      return shakeT > 0 ? [(Math.random() - 0.5) * shakeT, (Math.random() - 0.5) * shakeT] : [0, 0];
    },
    draw(ctx) {
      for (const p of parts) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.font = '700 18px system-ui, sans-serif';
      for (const t of texts) {
        ctx.globalAlpha = Math.min(1, t.life * 2);
        ctx.fillStyle = t.color;
        ctx.fillText(t.str, t.x, t.y);
      }
      ctx.globalAlpha = 1;
    },
  };
}
