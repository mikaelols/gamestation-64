// Gamestation kit: fx. Feedback that makes actions feel good, in one line each.
//
//   import { fx } from './kit/fx.js';
//
//   fx.burst(scene, x, y, { color: 0xffd23f, count: 10, speed: 90, life: 350 })   particles flying out
//   fx.float(scene, x, y, '+10', '#ffd23f')     text that rises and fades
//   fx.shake(scene, 4, 140)                     screen shake in pixels and milliseconds (capped, off under reduced motion)
//   fx.flash(scene, 0xffffff, 80)               a quick full-screen flash (off under reduced motion)
//   fx.hitStop(scene, 60)                       freeze the scene for a few frames on a big hit
//   fx.pop(sprite, 1.3, 140)                    squash and stretch: scale up and settle back
//   fx.blink(sprite, 600)                       flicker, for things about to vanish
//   fx.reducedMotion                            true when the player asked for less motion
/* global Phaser */
import { rng } from './qa.js';
import { ui } from './ui.js';

const MAX_SHAKE = 8;
const pools = new WeakMap(); // scene -> spare particle images

const reduced = () => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

function poolOf(scene) {
  let pool = pools.get(scene);
  if (!pool) {
    pool = [];
    pools.set(scene, pool);
    scene.events.once('shutdown', () => pools.delete(scene));
  }
  return pool;
}

export const fx = {
  get reducedMotion() {
    return reduced();
  },

  burst(scene, x, y, { color = 0xffffff, count = 8, speed = 80, life = 320, size = 1, texture = 'gs64:spark', depth = 90000 } = {}) {
    const pool = poolOf(scene);
    const n = reduced() ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) {
      const p = pool.pop() || scene.add.image(0, 0, texture);
      const a = rng.range(0, Math.PI * 2);
      const v = speed * rng.range(0.45, 1);
      p.setTexture(texture).setPosition(x, y).setTint(color).setAlpha(1).setScale(size).setDepth(depth).setVisible(true).setActive(true);
      scene.tweens.add({
        targets: p,
        x: x + Math.cos(a) * v * (life / 1000),
        y: y + Math.sin(a) * v * (life / 1000),
        alpha: 0,
        scale: size * 0.3,
        duration: life * rng.range(0.7, 1),
        ease: 'Quad.easeOut',
        onComplete: () => {
          p.setVisible(false).setActive(false);
          pool.push(p);
        },
      });
    }
  },

  float(scene, x, y, value, color = '#ffffff') {
    const t = ui.text(scene, x, y, value, { size: 8, color, align: 'center', stroke: '#000000', depth: 90001 });
    t.setScrollFactor(1);
    scene.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 650, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
    return t;
  },

  shake(scene, pixels = 3, ms = 120) {
    if (reduced()) return;
    const cam = scene.cameras.main;
    cam.shake(ms, Math.min(MAX_SHAKE, pixels) / Math.max(cam.width, 1));
  },

  flash(scene, color = 0xffffff, ms = 80) {
    if (reduced()) return;
    scene.cameras.main.flash(ms, (color >> 16) & 255, (color >> 8) & 255, color & 255);
  },

  hitStop(scene, ms = 60) {
    if (scene.sys.isPaused()) return;
    const game = scene.game;
    let left = ms;
    scene.scene.pause();
    const tick = (time, delta) => {
      left -= delta;
      if (left > 0) return;
      game.events.off(Phaser.Core.Events.POST_STEP, tick);
      if (scene.sys.isPaused()) scene.scene.resume();
    };
    game.events.on(Phaser.Core.Events.POST_STEP, tick);
  },

  pop(target, scale = 1.25, ms = 140) {
    const scene = target.scene;
    if (!scene) return;
    const sx = target.scaleX;
    const sy = target.scaleY;
    scene.tweens.add({ targets: target, scaleX: sx * scale, scaleY: sy * (2 - scale), duration: ms / 2, yoyo: true, ease: 'Quad.easeOut', onComplete: () => target.setScale(sx, sy) });
  },

  blink(target, ms = 600) {
    const scene = target.scene;
    if (!scene) return;
    scene.tweens.add({ targets: target, alpha: 0.2, duration: 70, yoyo: true, repeat: Math.max(1, Math.floor(ms / 140)), onComplete: () => target.setAlpha(1) });
  },
};
