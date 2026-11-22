// The hill record, and the replay when it falls.
//
// 1. A moving hill record. The game ships with a fixed record. Here it becomes the player's to beat: a jump that
//    beats it is the new record, kept in the browser, and the next jump has to beat that one.
//    (The bundle reads `__vgpHillRecord` in two places, both one-line hooks: when it builds the hill, so the record
//    line on the snow is right from the start: `record:Math.max(t.record,globalThis.__vgpHillRecord||0)`; and in
//    the menu's record tile: `Math.max(J.hill.record,globalThis.__vgpHillRecord||0)`.)
//
// 2. The broadcast replay. Every jump is recorded as it happens: the pose of each part of the jumper, every frame.
//    When a jump beats the record, the scorecard waits while the take-off and the landing are shown again in slow
//    motion from cameras at the side of the hill, with broadcast captions. Space, Enter, Esc or a tap skips it.
//
// Open the game with `?replay=1` to get the replay after every jump (for trying it out).
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const SPEED = 0.42; // slow motion: replay seconds per real second
  const ALWAYS = new URLSearchParams(location.search).get('replay') === '1';
  const MAX_FRAMES = 9000;

  const TEXT = {
    replay: { en: 'REPLAY', nb: 'REPRISE' },
    slow: { en: 'SLOW MOTION', nb: 'SAKTE FILM' },
    record: { en: 'NEW HILL RECORD', nb: 'NY BAKKEREKORD' },
    jump: { en: 'THE JUMP AGAIN', nb: 'HOPPET EN GANG TIL' },
    previous: { en: 'previous record', nb: 'forrige rekord' },
    skip: { en: 'skip', nb: 'hopp over' },
    tap: { en: 'Tap to skip', nb: 'Trykk for å hoppe over' },
    takeoff: { en: 'TAKE-OFF', nb: 'UTSPRING' },
    landing: { en: 'LANDING', nb: 'LANDING' },
  };

  // the record kept from earlier visits, handed to the game before it builds the hill
  const kept = vgp.store.get('hillRecord.v1', { distance: 0, date: '' });
  if (kept.distance > 0) globalThis.__vgpHillRecord = kept.distance;

  vgp.ready((game) => {
    const { hill, scene, camera } = game;
    const { el } = vgp;
    const root = scene.getObjectByName('jumperRoot');
    if (!root || !hill?.marks) return;

    // ---------- 1. the moving record ----------

    /** The glowing record line across the landing hill: a group and its "curtain", built at the record. Move both. */
    function moveRecordLine(from, to) {
      const dressing = scene.getObjectByName('hillDressing');
      if (!dressing || typeof hill.xAtHillDistance !== 'function') return;
      const x0 = hill.xAtHillDistance(from);
      const x1 = hill.xAtHillDistance(to);
      const y1 = hill.groundY(x1);
      for (const o of dressing.children) {
        if (o.name || Math.abs(o.position.x - x0) > 0.05) continue;
        const lift = o.position.y - hill.groundY(x0); // the curtain hangs a few metres over the line
        o.position.x = x1;
        o.position.y = y1 + lift;
      }
    }

    let pending = null; // a record was just set: { distance, previous }

    vgp.on('result', (r) => {
      if (r.beatsHillRecord) {
        const previous = hill.marks.record;
        hill.marks.record = r.distance;
        globalThis.__vgpHillRecord = r.distance; // the menu's record tile reads this
        vgp.store.set('hillRecord.v1', { distance: r.distance, date: new Date().toISOString() });
        moveRecordLine(previous, r.distance);
        pending = { distance: r.distance, previous, record: true };
      } else if (ALWAYS) {
        pending = { distance: r.distance, previous: hill.marks.record, record: false };
      }
      // the scorecard is about to appear: keep it back until the replay is over
      if (pending) vgp.ui()?.classList.add('vgp-replay');
    });

    // ---------- 2. recording ----------

    // every moving part of the jumper (the meshes themselves never move inside their part)
    const parts = [];
    root.traverse((o) => !o.isMesh && parts.push(o));
    const STRIDE = parts.length * 16;
    let frames = []; // { t, m: Float32Array(STRIDE) }
    let marks = { takeoff: null, touchdown: null };
    let recording = false;

    game.events.on('gate:release', () => {
      frames = [];
      marks = { takeoff: null, touchdown: null };
      recording = true;
    });
    game.events.on('takeoff', () => (marks.takeoff = game.time.sim));
    game.events.on('touchdown', () => (marks.touchdown = game.time.sim));

    function capture() {
      if (frames.length >= MAX_FRAMES) return;
      const m = new Float32Array(STRIDE);
      parts.forEach((o, i) => {
        if (o.matrixAutoUpdate) o.updateMatrix();
        m.set(o.matrix.elements, i * 16);
      });
      frames.push({ t: game.time.sim, m });
    }

    // ---------- 3. playing ----------

    let play = null; // { segments, seg, t, i, release, offKey, flags, overlay, caption }
    const shadow = scene.getObjectByName('blobShadow');
    // the glowing sheets of light across the hill (K-point, hill size, record, best): a camera at the side would
    // look straight through them and turn the whole picture their colour, so they are off while the replay runs
    const curtains = (scene.getObjectByName('hillDressing')?.children || []).filter((o) => o.isMesh && o.geometry?.type === 'PlaneGeometry');

    /**
     * A camera standing beside the hill, `ahead` metres down from a point, `up` metres above it and `out` metres to
     * the side (with `fence`: that far outside the landing hill's fence instead).
     */
    function station(at, ahead, out, up, fence) {
      const x = at.x + ahead;
      const half = fence && typeof hill.halfWidthAt === 'function' ? hill.halfWidthAt(x) : 0;
      const z = -(half + out);
      let ground = at.y - 2;
      try {
        const h = game.world?.heightAt?.(x, z);
        if (Number.isFinite(h)) ground = h;
      } catch {
        /* keep the guess */
      }
      return { x, y: Math.max(at.y + up, ground + 2.5), z };
    }

    const frameAt = (t) => {
      // the last frame at or before t (frames are in time order)
      let lo = 0;
      let hi = frames.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (frames[mid].t <= t) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    };
    const rootAt = (t) => {
      const f = frames[frameAt(t)].m;
      return { x: f[12], y: f[13], z: f[14] }; // the root part comes first: its matrix holds the jumper's place
    };

    function startReplay(info) {
      if (frames.length < 20 || marks.takeoff == null) return finish();
      const first = frames[0].t;
      const last = frames[frames.length - 1].t;
      const clampT = (t) => Math.min(last, Math.max(first, t));
      const touch = marks.touchdown ?? last;
      const a = { from: clampT(marks.takeoff - 1.3), to: clampT(marks.takeoff + 1.9), label: TEXT.takeoff, at: marks.takeoff, ahead: 24, out: 15, up: -2 }; // below the lip, looking up at it
      const b = { from: clampT(touch - 2.6), to: clampT(touch + 1.5), label: TEXT.landing, at: touch, ahead: 10, out: 5, up: 3, fence: true };
      // a short hop: the two overlap, so show it in one piece
      const segments = a.to >= b.from ? [{ ...b, from: a.from, label: TEXT.jump }] : [a, b];
      for (const s of segments) s.cam = station(rootAt(clampT(s.at)), s.ahead, s.out, s.up, s.fence);

      const caption = el('div', 'cap');
      const overlay = el('div', 'vgp-replay-ui', [
        el('div', 'vgp-badge mb-plate', [el('i'), el('span', '', vgp.t(TEXT.replay)), el('small', '', vgp.t(TEXT.slow))]),
        el('div', 'vgp-third', [
          el('div', 'head', vgp.t(info.record ? TEXT.record : TEXT.jump)),
          el('div', 'dist', [el('b', 'mb-num', info.distance.toFixed(1)), el('span', '', 'm')]),
          info.record ? el('div', 'prev', `${vgp.t(TEXT.previous)} ${Number(info.previous).toFixed(1)} m`) : null,
        ]),
        caption,
        el('div', 'vgp-skip', [el('kbd', 'kb-only', 'SPACE'), el('span', 'kb-only', vgp.t(TEXT.skip)), el('span', 'touch-only', vgp.t(TEXT.tap))]),
      ]);
      const sponsor = vgp.sponsorCard?.(); // one sponsor presents each replay, in turn (sponsor-boards.js)
      if (sponsor) overlay.append(sponsor);
      vgp.ui()?.append(overlay);
      overlay.addEventListener('pointerdown', () => finish());

      play = {
        info,
        segments,
        seg: 0,
        t: segments[0].from,
        overlay,
        caption,
        flags: parts.map((o) => o.matrixAutoUpdate),
        curtains: curtains.map((o) => o.visible),
        release: vgp.lockInput(),
        offKey: vgp.onKey((ev) => {
          if (ev.type === 'keydown' && !ev.repeat && ['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(ev.code)) finish();
          return true;
        }),
      };
      for (const o of parts) o.matrixAutoUpdate = false;
      caption.textContent = vgp.t(segments[0].label);
    }

    function finish() {
      if (play) {
        parts.forEach((o, i) => (o.matrixAutoUpdate = play.flags[i]));
        curtains.forEach((o, i) => (o.visible = play.curtains[i]));
        play.overlay.remove();
        play.offKey();
        play.release();
        play = null;
      }
      pending = null;
      vgp.ui()?.classList.remove('vgp-replay'); // now the scorecard
    }

    function step(dt) {
      const s = play.segments[play.seg];
      play.t += dt * SPEED;
      if (play.t >= s.to) {
        if (++play.seg >= play.segments.length) return finish();
        play.t = play.segments[play.seg].from;
        play.caption.textContent = vgp.t(play.segments[play.seg].label);
        return step(0);
      }
      // the pose: between the two recorded frames either side of this moment
      const i = frameAt(play.t);
      const f0 = frames[i];
      const f1 = frames[Math.min(frames.length - 1, i + 1)];
      const k = f1.t > f0.t ? Math.min(1, Math.max(0, (play.t - f0.t) / (f1.t - f0.t))) : 0;
      parts.forEach((o, p) => {
        const e = o.matrix.elements;
        const at = p * 16;
        for (let n = 0; n < 16; n++) e[n] = f0.m[at + n] + (f1.m[at + n] - f0.m[at + n]) * k;
        o.matrixWorldNeedsUpdate = true;
      });
      if (shadow) shadow.visible = false; // the game keeps it where the jumper really is, at the bottom of the hill
      for (const o of curtains) o.visible = false;

      // the camera stands still, turns with the jumper and zooms to keep him the same size
      const e = parts[0].matrix.elements;
      const cam = s.cam;
      const dist = Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z);
      const aspect = camera.aspect || 1.6;
      const fov = Math.min(55, Math.max(6, (2 * Math.atan(3.3 / (dist * Math.min(1, aspect))) * 180) / Math.PI));
      camera.position.set(cam.x, cam.y, cam.z);
      camera.lookAt(e[12] + 0.6, e[13] + 0.7, e[14]);
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    vgp.beforeRender((dt) => {
      const phase = game.game?.phase;
      if (play) return step(dt);
      if (recording && (phase === 'inrun' || phase === 'flight' || phase === 'outrun')) capture();
      if (phase === 'result') {
        recording = false;
        if (pending) startReplay(pending);
      } else if (pending && phase !== 'outrun' && phase !== 'flight') {
        finish(); // the jump was left some other way: never keep the screen hidden
      }
    });

    vgp.replay = { play: () => startReplay({ distance: game.scoring?.lastResult?.()?.distance ?? 0, previous: hill.marks.record, record: false }), stop: finish };
  });
})();
