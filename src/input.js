// Keyboard, mouse, touch, wheel and gamepad input, translated into a small
// set of actions for main.js.

const KONAMI = [
  'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a',
];

export function bindInput({ canvas, stage, actions, isLocked, isPlaying }) {
  const { left, right, launch, flip, mute, back, activity, konami, selectIndex, ejectHold } = actions;

  // ---------- keyboard ----------
  let konamiAt = 0;
  window.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (isPlaying()) {
      if (ev.key === 'Escape') back();
      return;
    }
    activity();

    const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    konamiAt = k === KONAMI[konamiAt] ? konamiAt + 1 : k === KONAMI[0] ? 1 : 0;
    if (konamiAt === KONAMI.length) {
      konamiAt = 0;
      konami();
      ev.preventDefault();
      return;
    }
    if (isLocked()) return;

    // Let buttons handle their own Enter/Space.
    const onButton = ev.target instanceof HTMLElement && ev.target.closest('button, a');
    switch (k) {
      case 'ArrowLeft':
        left();
        break;
      case 'ArrowRight':
        right();
        break;
      case 'Home':
        selectIndex(0);
        break;
      case 'End':
        selectIndex(-1);
        break;
      case 'Enter':
      case ' ':
        if (onButton) return;
        if (!ev.repeat) launch();
        break;
      case 'f':
        if (!ev.repeat) flip();
        break;
      case 'm':
        if (!ev.repeat) mute();
        break;
      default:
        return;
    }
    ev.preventDefault();
  });

  // ---------- pointer: tilt, hover, drag to roll, click to pick ----------
  let drag = null;

  const toNorm = (ev) => {
    const r = canvas.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * 2 - 1, ((ev.clientY - r.top) / r.height) * 2 - 1];
  };

  window.addEventListener('pointermove', (ev) => {
    if (isPlaying()) return;
    if (ev.pointerType === 'mouse') {
      const [x, y] = toNorm(ev);
      stage.setPointer(x, y, true);
    }
    if (!drag) {
      if (ev.pointerType === 'mouse' && ev.target === canvas) {
        const hit = isLocked() ? -1 : stage.pick(ev.clientX, ev.clientY);
        stage.setHover(hit);
        canvas.style.cursor = hit >= 0 ? 'pointer' : 'grab';
      }
      return;
    }
    if (ev.pointerId !== drag.id) return;
    const dx = ev.clientX - drag.x0;
    if (!drag.moved && Math.abs(dx) > 8) {
      drag.moved = true;
      stage.beginDrag();
      stage.setPress(false);
      stage.setHover(-1);
      canvas.style.cursor = 'grabbing';
    }
    if (drag.moved) {
      stage.dragBy(-dx / stage.itemPx());
      const now = performance.now();
      const dtp = Math.max(1, now - drag.t);
      drag.vx = drag.vx * 0.6 + ((ev.clientX - drag.x) / dtp) * 0.4;
      drag.x = ev.clientX;
      drag.t = now;
    }
  });

  canvas.addEventListener('pointerdown', (ev) => {
    if (isLocked() || isPlaying() || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    activity();
    drag = {
      id: ev.pointerId,
      x0: ev.clientX,
      x: ev.clientX,
      t: performance.now(),
      vx: 0,
      moved: false,
      hit: stage.pick(ev.clientX, ev.clientY),
    };
    if (drag.hit === stage.index) stage.setPress(true);
    canvas.setPointerCapture?.(ev.pointerId);
  });

  const release = (ev, cancelled) => {
    if (!drag || ev.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    stage.setPress(false);
    canvas.style.cursor = '';
    activity(); // a long swipe still counts as "someone is here" (keeps the full frame rate)
    if (d.moved) {
      const stale = performance.now() - d.t > 90;
      const v = stale ? 0 : (-d.vx * 1000) / stage.itemPx();
      stage.endDrag(v);
      return;
    }
    if (cancelled || isLocked()) return;
    if (d.hit < 0) return;
    if (d.hit === stage.index) launch();
    else selectIndex(d.hit);
  };
  canvas.addEventListener('pointerup', (ev) => release(ev, false));
  canvas.addEventListener('pointercancel', (ev) => release(ev, true));

  document.documentElement.addEventListener('pointerleave', () => {
    stage.setPointer(0, 0, false);
    stage.setHover(-1);
  });
  window.addEventListener('blur', () => stage.setPointer(0, 0, false));

  // ---------- wheel / trackpad ----------
  let wheelAcc = 0;
  let wheelAt = 0;
  window.addEventListener(
    'wheel',
    (ev) => {
      if (isLocked() || isPlaying()) return;
      activity();
      const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      const now = performance.now();
      if (now - wheelAt > 400) wheelAcc = 0;
      wheelAcc += delta;
      if (Math.abs(wheelAcc) > 60 && now - wheelAt > 140) {
        (wheelAcc > 0 ? right : left)();
        wheelAcc = 0;
        wheelAt = now;
      }
    },
    { passive: true },
  );

  // ---------- gamepad (polled every frame) ----------
  const pad = { dir: 0, nextAt: 0, buttons: [], ejectSince: 0 };
  const pressed = (gp, i) => !!gp.buttons[i]?.pressed;

  function pollGamepad(now) {
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    let gp = null;
    for (const p of pads) {
      if (p && p.connected) {
        gp = p;
        break;
      }
    }
    if (!gp) return;

    if (isPlaying()) {
      // The game owns the pad. Hold Start + Select for a second to eject.
      if (pressed(gp, 8) && pressed(gp, 9)) {
        if (!pad.ejectSince) pad.ejectSince = now;
        ejectHold(Math.min(1, (now - pad.ejectSince) / 900));
        if (now - pad.ejectSince > 900) {
          pad.ejectSince = 0;
          ejectHold(0);
          back();
        }
      } else if (pad.ejectSince) {
        pad.ejectSince = 0;
        ejectHold(0);
      }
      pad.buttons = gp.buttons.map((b) => b.pressed);
      return;
    }

    const ax = gp.axes[0] || 0;
    const dir = pressed(gp, 14) || ax < -0.55 ? -1 : pressed(gp, 15) || ax > 0.55 ? 1 : 0;
    if (dir !== pad.dir) {
      pad.dir = dir;
      pad.nextAt = 0;
    }
    if (dir && now >= pad.nextAt && !isLocked()) {
      activity();
      (dir < 0 ? left : right)();
      pad.nextAt = now + (pad.nextAt ? 150 : 360);
    }

    const edge = (i) => pressed(gp, i) && !pad.buttons[i];
    if (!isLocked()) {
      if (edge(0) || edge(9)) {
        activity();
        launch();
      }
      if (edge(3) || edge(2)) {
        activity();
        flip();
      }
    }
    pad.buttons = gp.buttons.map((b) => b.pressed);
  }

  return { pollGamepad };
}
