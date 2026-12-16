// The chase camera's check (BOBSLEIGH.md 6.2): paste into the browser console on
//   /games/vikersund-gp/index.html?bob=1924&auto=1
// once the heat has loaded (the sled at the start). It steps the driver's whole heat at 30 frames a second with a
// stepped clock (the page's own animation frames are stopped), projects the middle of the sled into the picture
// after every frame and reports how far it strayed. Pass: never outside the middle 40 % of the width
// (|x| <= 0.4 in clip space) or the lower 60 % of the height (y <= 0.2).
(() => {
  window.requestAnimationFrame = () => 0;
  let T = performance.now() + 1000;
  const orig = performance.now.bind(performance);
  const g = __vgp.game, cam = g.camera;
  const step = () => {
    performance.now = () => T;
    try { T += 1000 / 30; g.renderer.render(g.scene, g.camera); } finally { performance.now = orig; }
  };
  const R = __vgp.bob.debug();
  const V = cam.position.constructor;
  const out = { frames: 0, outside: 0, xmin: 9, xmax: -9, ymin: 9, ymax: -9, worst: [] };
  for (let k = 0; R && k < 4000; k++) {
    step();
    const st = R.st;
    if (st.phase === 'finished' || st.phase === 'stopped') break;
    if (st.phase !== 'run' || st.t < 1.3 || R.replaying) continue;
    const v = R.sled.body.localToWorld(new V(-0.5, 0.5, 0)).project(cam);
    out.frames++;
    out.xmin = Math.min(out.xmin, v.x); out.xmax = Math.max(out.xmax, v.x);
    out.ymin = Math.min(out.ymin, v.y); out.ymax = Math.max(out.ymax, v.y);
    if (Math.abs(v.x) > 0.4 || v.y > 0.2) {
      out.outside++;
      if (out.worst.length < 8) out.worst.push({ s: Math.round(st.s), x: +v.x.toFixed(2), y: +v.y.toFixed(2) });
    }
  }
  out.pass = out.frames > 2000 && out.outside === 0;
  console.log('bob camera check', out);
  return out;
})();
