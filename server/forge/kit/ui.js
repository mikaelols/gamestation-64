// Gamestation kit: ui. Text, the HUD and the screens every game needs.
//
//   import { ui } from './kit/ui.js';
//
//   ui.text(scene, x, y, 'SCORE 0', { size: 8, color: '#ffffff', align: 'left' })
//       Pixel games: size is 8, 16, 24 or 32 (the pixel font is drawn on an 8-pixel grid).
//       align: 'left' | 'center' | 'right' sets the origin. Returns a Phaser Text; use setText() to change it.
//   const hud = ui.hud(scene);                 a HUD that stays inside the safe area and above the game
//   hud.add('score', 'top-left', 'SCORE 0');   anchors: top-left top top-right bottom-left bottom bottom-right
//   hud.set('score', `SCORE ${n}`);
//   ui.titleScreen(scene, { title, tagline, how: ['Collect the sparks', 'Avoid the drones'], prompt })
//       Title, a short how-to and a blinking "PRESS START" line. `prompt` defaults to that text.
//       The band from 36% to 48% of the height is left free for a picture of the hero.
//   ui.gameOverScreen(scene, { title: 'GAME OVER', lines: ['SCORE 120', 'BEST 300'], prompt })
//   ui.banner(scene, 'LEVEL 2', 1200)          a line in the middle of the screen that fades out
//   ui.panel(scene, x, y, w, h, color, alpha)  a filled box behind text
//   ui.width, ui.height, ui.margin             the design size and the safe margin
/* global Phaser */
import { view } from './boot.js';

const SMOOTH_FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
const UI_DEPTH = 100000;

export const ui = {
  get width() {
    return view.width;
  },
  get height() {
    return view.height;
  },
  /** Keep HUD text this far from the edge. */
  get margin() {
    return Math.max(4, Math.round(Math.min(view.width, view.height) * 0.04));
  },
  get font() {
    return view.pixel ? 'Silkscreen, monospace' : SMOOTH_FONT;
  },

  text(scene, x, y, value, opts = {}) {
    const pixel = view.pixel;
    const size = pixel ? Math.max(8, Math.round((opts.size || 8) / 8) * 8) : opts.size || 22;
    const t = scene.add.text(Math.round(x), Math.round(y), String(value), {
      fontFamily: ui.font,
      fontSize: `${size}px`,
      fontStyle: opts.bold ? 'bold' : 'normal',
      color: opts.color || '#ffffff',
      align: opts.align || 'left',
      stroke: opts.stroke || undefined,
      strokeThickness: opts.stroke ? (pixel ? 2 : 4) : 0,
      wordWrap: opts.wrap ? { width: opts.wrap } : undefined,
      lineSpacing: opts.lineSpacing == null ? (pixel ? 2 : 4) : opts.lineSpacing,
    });
    const align = opts.align || 'left';
    t.setOrigin(align === 'center' ? 0.5 : align === 'right' ? 1 : 0, opts.originY == null ? 0 : opts.originY);
    t.setDepth(opts.depth == null ? UI_DEPTH : opts.depth);
    t.setScrollFactor(0);
    return t;
  },

  panel(scene, x, y, w, h, color = 0x000000, alpha = 0.55) {
    return scene.add.rectangle(Math.round(x), Math.round(y), Math.round(w), Math.round(h), color, alpha).setOrigin(0).setScrollFactor(0).setDepth(UI_DEPTH - 1);
  },

  hud(scene) {
    const items = new Map();
    const m = ui.margin;
    const place = {
      'top-left': [m, m, 'left', 0],
      top: [view.width / 2, m, 'center', 0],
      'top-right': [view.width - m, m, 'right', 0],
      'bottom-left': [m, view.height - m, 'left', 1],
      bottom: [view.width / 2, view.height - m, 'center', 1],
      'bottom-right': [view.width - m, view.height - m, 'right', 1],
    };
    return {
      add(name, anchor, value, opts = {}) {
        const [x, y, align, originY] = place[anchor] || place['top-left'];
        const t = ui.text(scene, x, y, value, { size: opts.size || (view.pixel ? 8 : 20), color: opts.color, align, originY, stroke: opts.stroke === undefined ? '#000000' : opts.stroke });
        items.set(name, t);
        return t;
      },
      set(name, value) {
        const t = items.get(name);
        const next = String(value);
        if (t && t.text !== next) t.setText(next);
      },
      get: (name) => items.get(name),
      setVisible(on) {
        for (const t of items.values()) t.setVisible(on);
      },
    };
  },

  titleScreen(scene, { title, tagline = '', how = [], prompt = 'PRESS START', color = '#ffffff', accent = '#ffd23f' } = {}) {
    const w = view.width;
    const h = view.height;
    const big = view.pixel ? (String(title).length > 12 ? 16 : 24) : 54;
    const small = view.pixel ? 8 : 20;
    const out = [];
    // top to bottom: title (12%), tagline, a free band for a picture (36% to 48%), how-to (from 52%), prompt (88%)
    out.push(ui.text(scene, w / 2, h * 0.1, String(title).toUpperCase(), { size: big, color: accent, align: 'center', stroke: '#000000', wrap: w - 2 * ui.margin }));
    if (tagline) out.push(ui.text(scene, w / 2, h * 0.1 + big * 1.4, tagline, { size: small, color, align: 'center', wrap: w - 4 * ui.margin }));
    how.slice(0, 4).forEach((line, i) => out.push(ui.text(scene, w / 2, h * 0.52 + i * small * 1.5, line, { size: small, color, align: 'center', wrap: w - 4 * ui.margin })));
    const p = ui.text(scene, w / 2, h * 0.88, prompt, { size: small, color: accent, align: 'center' });
    scene.tweens.add({ targets: p, alpha: 0.25, duration: 500, yoyo: true, repeat: -1 });
    out.push(p);
    return out;
  },

  gameOverScreen(scene, { title = 'GAME OVER', lines = [], prompt = 'PRESS START TO PLAY AGAIN', color = '#ffffff', accent = '#ff5a6e' } = {}) {
    const w = view.width;
    const h = view.height;
    const big = view.pixel ? 24 : 54;
    const small = view.pixel ? 8 : 20;
    const out = [ui.panel(scene, 0, 0, w, h, 0x000000, 0.6)];
    out.push(ui.text(scene, w / 2, h * 0.22, title, { size: big, color: accent, align: 'center', stroke: '#000000' }));
    lines.slice(0, 4).forEach((line, i) => out.push(ui.text(scene, w / 2, h * 0.5 + i * small * 1.8, line, { size: small, color, align: 'center' })));
    const p = ui.text(scene, w / 2, h * 0.86, prompt, { size: small, color, align: 'center' });
    scene.tweens.add({ targets: p, alpha: 0.25, duration: 500, yoyo: true, repeat: -1 });
    out.push(p);
    return out;
  },

  banner(scene, value, ms = 1200, opts = {}) {
    const t = ui.text(scene, view.width / 2, view.height * 0.4, value, { size: view.pixel ? 16 : 40, align: 'center', stroke: '#000000', color: opts.color || '#ffffff' });
    scene.tweens.add({ targets: t, alpha: 0, delay: ms * 0.6, duration: ms * 0.4, onComplete: () => t.destroy() });
    return t;
  },
};
