// Entry point: boots the canvas, wires input and runs the loop.
import { CONFIG as C } from './config.js';
import { createAudio } from './audio.js';
import { createFx } from './fx.js';
import { createGame } from './game.js';

const canvas = document.getElementById('game');
const audio = createAudio(C.sound);
const fx = createFx(C);
const game = createGame({ canvas, audio, fx });

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  game.resize(w, h, dpr);
}
window.addEventListener('resize', resize);
resize();

const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);
window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (BLOCK.has(e.key)) e.preventDefault();
  game.key(e.key, true, e.repeat);
});
window.addEventListener('keyup', (e) => game.key(e.key, false, false));
window.addEventListener('blur', () => game.blur());

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  canvas.focus();
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* synthetic or already-released pointer */
  }
  game.pointer(e.offsetX, e.offsetY, true);
});
canvas.addEventListener('pointermove', (e) => game.pointer(e.offsetX, e.offsetY, e.buttons > 0));
canvas.addEventListener('pointerup', (e) => game.pointer(e.offsetX, e.offsetY, false));
canvas.addEventListener('pointercancel', (e) => game.pointer(e.offsetX, e.offsetY, false));
canvas.focus();

let last = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0);
  last = t;
  game.update(dt);
  game.draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
