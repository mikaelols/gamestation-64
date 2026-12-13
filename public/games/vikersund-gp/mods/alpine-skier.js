// Vikersund GP mods: the alpine skier figure. See vikersund-gp/SLALOM.md, sections 7.2, 7.3 and 7.6.
//
// One mesh per part (hips, chest, bib, head, lens, the arms, legs, boots, skis and poles), each placed in the world
// every frame from the simulation's state: no bones, no skinning. The legs and arms are solved as two bones each
// (hip, knee, ankle; shoulder, elbow, fist); the skis lie on the snow, pointed along the skis' heading and tipped to
// the edge angle; the boots stand on them, the poles sit in the fists. Joint positions and lengths come from the
// model file's meta.rig and meta.gear, so the proportions belong to the model.
//
// The pose is blended from a handful of key poses (in the gate, push, run, turn, edge change, tuck, pivot, stumble,
// fall, finish, out) by what the simulation says: stance, lean, edge, pivot, stumble, fallen.
//
//   const s = vgp.alpineSkier.create({ disc, era, paint, second, bib })
//   s.group                                  add it to the slope
//   s.pose(phys, { phase, ground, dt, push, block })   every frame
//   s.dispose()
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const RAD = Math.PI / 180;

  const RIG = { hip: [0, 0, 0.09], waist: [0, 0.14, 0], neck: [0, 0.48, 0], shoulder: [0, 0.35, 0.19], upperArm: 0.3, foreArm: 0.27, thigh: 0.44, shin: 0.42, ankle: 0.11, grip: [0.02, -0.31, 0] };
  const GEAR = { stand: 0.034, poleTip: -1.18 };
  const GEAR52 = { stand: 0.03, poleTip: -1.28 };

  // ---------- small vector helpers on arrays ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const madd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  /** `hint` with its part along `axis` taken out, made unit length (or `fallback` if nothing is left) */
  const orth = (hint, axis, fallback) => {
    const v = madd(hint, axis, -dot(hint, axis));
    return len(v) < 1e-5 ? orth(fallback || [0, 1, 0.3], axis) : norm(v);
  };
  /** a point in a frame: origin p, axes X Y Z, offset o */
  const at = (F, o) => [F.p[0] + F.X[0] * o[0] + F.Y[0] * o[1] + F.Z[0] * o[2], F.p[1] + F.X[1] * o[0] + F.Y[1] * o[1] + F.Z[1] * o[2], F.p[2] + F.X[2] * o[0] + F.Y[2] * o[1] + F.Z[2] * o[2]];
  /** a right-handed frame from a Y axis and a hint for X */
  const frame = (p, Y, xHint) => {
    const y = norm(Y);
    const X = orth(xHint, y);
    return { p, X, Y: y, Z: cross(X, y) };
  };
  /** Two bones from `a` to `c` with lengths la and lb: where the middle joint goes, bending towards `hint`. */
  function twoBone(a, c, la, lb, hint) {
    let d = sub(c, a);
    let dl = len(d);
    const maxL = (la + lb) * 0.999;
    if (dl > maxL) {
      d = mul(d, maxL / dl);
      dl = maxL;
    }
    dl = Math.max(dl, Math.abs(la - lb) + 1e-3);
    const u = norm(d);
    const cosA = Math.max(-1, Math.min(1, (la * la + dl * dl - lb * lb) / (2 * la * dl)));
    const sinA = Math.sqrt(1 - cosA * cosA);
    const w = orth(hint, u);
    return { mid: add(a, add(mul(u, la * cosA), mul(w, la * sinA))), end: add(a, d) };
  }

  // ---------- key poses ----------
  // hipH: the pelvis above the feet along the body's up; back: along the skis (− behind the boots); pitch: the pelvis
  // bent forward, deg; chest: the chest bent forward from the pelvis, deg; hands: [forward, up, out] from the pelvis
  // centre in the body's frame; poles: which way the pole tips point from the fists [forward, up, out].
  const POSES = {
    gate: { hipH: 0.76, back: -0.1, pitch: 25, chest: 30, hand: [0.55, 0.25, 0.36], pole: [0.25, -1, 0.05] },
    push: { hipH: 0.72, back: -0.05, pitch: 35, chest: 40, hand: [0.05, -0.05, 0.3], pole: [-0.6, -1, 0.05] },
    run: { hipH: 0.8, back: -0.08, pitch: 22, chest: 28, hand: [0.42, 0.12, 0.33], pole: [-0.8, -0.6, 0.12] },
    // (the fists low in front of the chin, the poles back under the arms and past the hips, the tips a little apart)
    tuck: { hipH: 0.6, back: -0.1, pitch: 45, chest: 45, hand: [0.5, 0.1, 0.2], pole: [-1, 0.04, 0.07] },
    pivot: { hipH: 0.84, back: -0.04, pitch: 12, chest: 15, hand: [0.32, 0.22, 0.5], pole: [-0.3, -1, 0.35] },
    stumble: { hipH: 0.74, back: -0.15, pitch: 10, chest: 0, hand: [0.05, 0.62, 0.6], pole: [0, -0.3, 1] },
    fall: { hipH: 0.32, back: -0.1, pitch: 10, chest: -10, hand: [0.1, 0.55, 0.45], pole: [0.2, 0.3, 1] },
    lunge: { hipH: 0.62, back: -0.28, pitch: 34, chest: 50, hand: [0.62, 0.05, 0.3], pole: [-0.9, -0.3, 0.2] },
    finish: { hipH: 0.86, back: -0.02, pitch: 8, chest: 10, hand: [0.32, 0.05, 0.36], pole: [-0.3, -1, 0.2] },
    // the 1994 kick start (5.1): both poles planted ahead over the wand, the body thrown forward over them
    kick: { hipH: 0.66, back: 0.05, pitch: 55, chest: 35, hand: [0.75, 0.3, 0.28], pole: [0.55, -1, 0.05] },
    // a skating stroke: upright-ish, the arms swinging, no poles
    skate: { hipH: 0.74, back: -0.04, pitch: 30, chest: 30, hand: [0.35, 0.05, 0.4], pole: [-0.9, -0.5, 0.2] },
    // 1952 (section 12.3, item 5): tall, upright, the arms wide and low and the poles trailing; and the arms thrown out
    // in the air
    run52: { hipH: 0.87, back: -0.04, pitch: 12, chest: 14, hand: [0.22, -0.08, 0.56], pole: [-1, -0.5, 0.3] },
    tuck52: { hipH: 0.74, back: -0.08, pitch: 30, chest: 30, hand: [0.4, 0.0, 0.3], pole: [-1, -0.12, 0.1] },
    air52: { hipH: 0.8, back: -0.06, pitch: 16, chest: 10, hand: [0.12, 0.3, 0.78], pole: [-0.5, -0.35, 0.8] },
    // the downhill's crouch of 1952 (DOWNHILL.md 5.2 and 9): bent at the waist, knees pressed together, the fists low in
    // front of the knees and the poles trailing back and down; and the same with the arms out for balance
    crouch52: { hipH: 0.74, back: -0.17, pitch: 40, chest: 32, hand: [0.5, -0.22, 0.14], pole: [-1, -0.3, 0.08] },
    crouch52wide: { hipH: 0.74, back: -0.17, pitch: 40, chest: 32, hand: [0.18, 0.34, 0.72], pole: [-1, -0.45, 0.35] },
  };
  const KEYS = ['hipH', 'back', 'pitch', 'chest'];
  function blendPose(out, a, b, k) {
    for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
    out.hand = a.hand.map((v, i) => v + (b.hand[i] - v) * k);
    out.pole = a.pole.map((v, i) => v + (b.pole[i] - v) * k);
    return out;
  }
  const copyPose = (p) => ({ ...p, hand: p.hand.slice(), pole: p.pole.slice() });

  /** The bib's picture: number front and back, the rings, the nation's code. */
  function bibPicture(W, bib, nation, old) {
    const cv = W.canvas(256, 128), c = cv.getContext('2d');
    for (let half = 0; half < 2; half++) {
      const x0 = half * 128;
      c.fillStyle = old ? '#f2ecdc' : '#ffffff';
      c.fillRect(x0, 0, 128, 128);
      c.fillStyle = old ? '#2b2b2b' : '#101820';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 64px Arial, Helvetica, sans-serif';
      c.fillText(String(bib ?? ''), x0 + 64, 62);
      if (!old) {
        c.font = '700 16px Arial, Helvetica, sans-serif';
        c.fillText(nation || '', x0 + 64, 112);
        W.rings(c, x0 + 64, 16, 5);
      }
    }
    return W.texture(cv);
  }

  function create(opts = {}) {
    const W = vgp.alpineWorld;
    const T = W.T;
    const old = (opts.era || 1994) < 1960;
    const disc = opts.disc || 'gs';
    const rig = { ...RIG, ...(W.meta.rig || {}) };
    const gear = old ? { ...GEAR52, ...(W.meta.gear52 || {}) } : { ...GEAR, ...(W.meta.gear || {}) };
    const paint = W.lin(opts.paint || '#c8102e');
    const second = W.lin(opts.second || '#1b1b1b');
    const helmet = W.lin(opts.helmet || opts.paint || '#ffffff');
    const group = new T.Group();
    group.name = 'alpineSkier';
    const owned = [];
    const name52 = (n) => (old && (W.has(`${n}52`) || !W.has(n)) ? `${n}52` : n);
    const mat = T.Lambert ? W.lambert() : null;
    owned.push(mat);
    const mesh = (part, colour = paint, sec = second, material = mat) => {
      const g = W.partGeometry(part, colour, sec);
      const m = new T.Mesh(g, material);
      m.matrixAutoUpdate = false;
      m.castShadow = true;
      m.frustumCulled = false;
      owned.push(g);
      group.add(m);
      return m;
    };
    const P = (n) => W.part(n);
    const M = (n) => W.mirrored(W.part(n));

    const bibTex = bibPicture(W, opts.bib, opts.nation, old);
    const bibMat = W.lambert({ map: bibTex, polygonOffset: true, polygonOffsetFactor: -1 });
    owned.push(bibTex, bibMat);

    const parts = {
      hips: mesh(P(name52('hips')), paint, second),
      chest: mesh(P(name52('chest')), paint, second),
      bib: mesh(P(name52('bib')), [1, 1, 1], [1, 1, 1], bibMat),
      head: mesh(P(name52('head')), old ? paint : helmet, second),
      lens: mesh(P(name52('lens'))),
      upperArm: [mesh(M('upperArm')), mesh(P('upperArm'))],
      foreArm: [mesh(M('foreArm')), mesh(P('foreArm'))],
      thigh: [mesh(M(name52('thigh'))), mesh(P(name52('thigh')))],
      shin: [mesh(M(name52('shin'))), mesh(P(name52('shin')))],
      boot: [mesh(M(name52('boot')), paint, second), mesh(P(name52('boot')), paint, second)],
    };
    const skiName = old ? 'ski52' : disc === 'sl' ? 'skiSL' : 'skiGS';
    const skiPaint = W.lin(old ? '#9b6b3a' : opts.skiPaint || '#e8e8e8');
    parts.ski = [mesh(P(skiName), skiPaint, W.lin('#c8102e')), mesh(P(skiName), skiPaint, W.lin('#c8102e'))];
    const polePart = P(old ? 'pole52' : 'pole');
    parts.pole = [mesh(polePart, W.lin('#d8d8d8')), mesh(polePart, W.lin('#d8d8d8'))];
    if (!old && disc === 'sl') {
      parts.shinGuard = [mesh(M('shinGuard')), mesh(P('shinGuard'))];
      parts.poleGuard = [mesh(M('poleGuard')), mesh(P('poleGuard'))];
    }

    const put = (m, F) => {
      const e = m.matrix.elements;
      e[0] = F.X[0]; e[1] = F.X[1]; e[2] = F.X[2]; e[3] = 0;
      e[4] = F.Y[0]; e[5] = F.Y[1]; e[6] = F.Y[2]; e[7] = 0;
      e[8] = F.Z[0]; e[9] = F.Z[1]; e[10] = F.Z[2]; e[11] = 0;
      e[12] = F.p[0]; e[13] = F.p[1]; e[14] = F.p[2]; e[15] = 1;
      m.matrixWorldNeedsUpdate = true;
    };

    const cur = copyPose(POSES.gate);
    let lean = 0, chestLean = 0, edge = 0, crouch = 0;
    // 1952: the turn of hips and shoulders ahead of the skis, the tail hop, the arms out in the air
    let twist = 0, hopT = 0, peakLean = 0, lastPhi = 0, airK = 0, balS = 0, outK = 0;
    const HOP = 0.3;
    const slope = [0, 0];
    const tmp = {}, tmp2 = {};
    let wideK = 0;

    /**
     * Put the figure where the simulation says. info: { phase: 'gate' | 'run' | 'finished' | 'out', ground (the
     * hill: h and slope), dt, push (0..1, how far through a pole push), lunge (0..1, the lunge at the finish line), block (-1, 0, +1: the arm that clears a pole) }.
     */
    function pose(s, info) {
      const dt = Math.min(0.05, info.dt || 0.016);
      const ground = info.ground;
      ground.slope(s.x, s.z, slope);
      const n = norm([-slope[0], 1, -slope[1]]);
      const cp = Math.cos(s.psi), sp = Math.sin(s.psi);
      const f = norm([cp, slope[0] * cp + slope[1] * sp, sp]); // along the skis, in the snow
      const r = cross(f, n); // to the right, in the snow

      // which pose, from the state
      let target;
      const moving = info.phase === 'run' || info.phase === 'finished' || info.phase === 'out';
      if (s.fallen) target = POSES.fall;
      else if (info.phase === 'gate') target = POSES.gate;
      else if (s.stumbleT > 0) target = POSES.stumble;
      else if (info.phase === 'finished' || (info.phase === 'out' && s.speed < 6)) target = POSES.finish;
      else if (s.pivot) target = POSES.pivot;
      else if (old && disc === 'dh') {
        // the downhill: the crouch, the arms out when the balance is near the zone's edge or the snow is rough
        const wide = Math.max(0, Math.min(1, Math.abs(s.bal || 0) / (s.balZ || 1) - 0.4)) + Math.min(1, (s.rough || 0) * 0.6);
        wideK += (Math.min(1, wide) - wideK) * Math.min(1, dt * 6);
        const crouchPose = wideK > 0.02 ? blendPose(tmp2, POSES.crouch52, POSES.crouch52wide, wideK) : POSES.crouch52;
        target = blendPose(tmp, POSES.run52, crouchPose, Math.max(0, Math.min(1, s.stance || 0)));
      } else if (old) target = blendPose(tmp, POSES.run52, POSES.tuck52, Math.max(0, Math.min(1, s.stance || 0)));
      else target = blendPose(tmp, POSES.run, POSES.tuck, Math.max(0, Math.min(1, s.stance || 0)));
      // 1952: the arms go out the moment he leaves the snow, and come back a moment after he lands
      airK += ((old && s.air && !s.fallen ? 1 : 0) - airK) * Math.min(1, dt * (s.air ? 18 : 5));
      if (airK > 0.01) target = blendPose({}, target, POSES.air52, airK);
      if (info.lunge > 0 && !s.fallen) target = blendPose({}, target, POSES.lunge, Math.min(1, info.lunge));
      // the start (5.1): a pole push, the kick over the wand (1994), or a skating stroke
      const mv = info.move && !s.fallen ? info.move : null;
      if (info.push > 0 && !s.fallen && (!mv || mv.kind !== 'skate')) target = blendPose({}, target, POSES.push, Math.sin(Math.min(1, info.push) * Math.PI));
      if (mv && mv.kind === 'kick') target = blendPose({}, target, POSES.kick, mv.k < 0.3 ? 1 : Math.max(0, 1 - (mv.k - 0.3) / 0.3));
      if (mv && mv.kind === 'skate') target = blendPose({}, target, POSES.skate, Math.sin(Math.min(1, mv.k) * Math.PI));
      blendPose(cur, cur, target, Math.min(1, dt * (s.stumbleT > 0 || s.fallen || mv ? 14 : 9)));
      // the kick: the heels thrown up behind (the tails rise, 25° at most); the skate: one ski set out at 22° and pushed
      const kickUp = mv && mv.kind === 'kick' ? 25 * Math.sin(Math.min(1, mv.k / 0.55) * Math.PI) : 0;
      const skateK = mv && mv.kind === 'skate' ? Math.sin(Math.min(1, mv.k) * Math.PI) : 0;

      // the balance (13.1): the marker in zones, smoothed; back is a back seat with the arms forward, forward is over the
      // tips; outside the zone the arms fly out
      const bz = s.balZ || 1;
      const bTarget = moving && !s.fallen && s.balOn !== false ? Math.max(-1.6, Math.min(1.6, (s.bal || 0) / bz)) : 0;
      balS += (bTarget - balS) * Math.min(1, dt * 12);
      outK += ((Math.abs(bTarget) > 1 ? 1 : 0) - outK) * Math.min(1, dt * 10);
      const bBack = Math.max(0, -balS), bFwd = Math.max(0, balS);

      // the body leans with the simulation; in a fall it lies on its side
      const leanT = s.fallen ? Math.sign(s.theta || s.phi || 1) * 72 : s.air ? s.theta * 0.5 : s.theta;
      lean += (leanT - lean) * Math.min(1, dt * 12);
      // angulation: the hips lean further than the shoulders
      const ang = Math.min(Math.abs(lean), 30) * 0.55 * Math.sign(lean);
      chestLean += (lean - ang - chestLean) * Math.min(1, dt * 10);
      edge += (s.phi - edge) * Math.min(1, dt * 20);
      // the knees fold deep as the skis cross under the body (the edge change), and the load presses the body down
      const change = moving && !s.fallen ? Math.max(0, 1 - Math.abs(s.phi) / 10) * Math.min(1, s.speed / 8) : 0;
      const loadDrop = moving && !s.fallen ? Math.min(0.12, Math.max(0, (s.load || 1) - 1) * 0.06) : 0;
      // 1952: down in the turn, up through the edge change (the unweighting of the time), down again
      const turnK = Math.min(1, Math.abs(lean) / 35);
      const crouchT = old && moving && !s.fallen ? turnK * 0.13 - change * 0.06 + loadDrop : change * 0.08 + loadDrop;
      crouch += (crouchT - crouch) * Math.min(1, dt * (old ? 7 : 10));
      // 1952: a hop of the tails where the edges change after a hard turn on a steep pitch, both skis off the snow
      if (old && moving && !s.fallen && !s.air) {
        peakLean = Math.max(peakLean * (1 - dt * 0.5), Math.abs(lean));
        const steep = Math.atan(Math.hypot(slope[0], slope[1])) / RAD;
        if (Math.sign(s.phi) !== Math.sign(lastPhi) && lastPhi !== 0 && hopT <= 0 && peakLean > 30 && steep > 24 && s.speed > 6) {
          hopT = HOP;
          peakLean = 0;
        }
      }
      lastPhi = s.phi || 0;
      hopT = Math.max(0, hopT - dt);
      const hop = hopT > 0 ? Math.sin((1 - hopT / HOP) * Math.PI) : 0;
      // the hips turn into the turn ahead of the skis, the shoulders further (7.6: up to 40° and 25° more)
      const twistT = old && moving && !s.fallen && !s.pivot ? Math.sign(lean) * turnK * 28 : 0;
      twist += (twistT - twist) * Math.min(1, dt * 8);

      const L = lean * RAD;
      const uL = norm(madd(mul(n, Math.cos(L)), r, Math.sin(L)));
      const rL = norm(madd(mul(r, Math.cos(L)), n, -Math.sin(L)));
      const base = s.fallen ? [s.x, s.y + 0.0, s.z] : [s.x, s.y, s.z];

      // the feet: a little apart across the skis, the inside one a touch ahead; both skis on the snow
      const stance = old ? 0.17 + 0.05 * Math.min(1, Math.abs(lean) / 60) : 0.25 + 0.35 * Math.min(1, Math.abs(lean) / 60);
      const inside = Math.sign(lean);
      const feet = [-1, 1].map((side) => {
        // at the finish line he shoves one boot ahead (the lunge for the beam), the right one
        const ahead = (side === inside ? 0.12 * Math.min(1, Math.abs(lean) / 30) : 0) + (side === 1 && !s.fallen ? 0.5 * Math.min(1, info.lunge || 0) : 0);
        // a skating stroke: the pushing foot goes out to the side and back, and comes off the snow at the end
        const sk = mv && side === mv.side ? skateK : 0;
        const lift = mv && side === mv.side && mv.k > 0.6 ? Math.sin(((mv.k - 0.6) / 0.4) * Math.PI) * 0.12 : 0;
        return madd(madd(madd(base, r, (side * stance) / 2 + side * 0.32 * sk), f, ahead - 0.25 * sk), n, hop * 0.17 + lift);
      });
      const E = edge * RAD;
      const skiUp = norm(madd(mul(n, Math.cos(E)), r, Math.sin(E)));
      // in a hop the tails come up more than the tips
      const skiF = s.fallen ? frame(base, n, f) : frame(base, hop ? norm(madd(skiUp, f, hop * 0.2)) : skiUp, f);
      const ankles = [];
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        // in a fall the skis lie flat beside the body
        let X = skiF.X, Y = skiF.Y, Z = skiF.Z;
        // the kick: tips down, tails up, round the boot
        if (kickUp && !s.fallen) {
          const b = kickUp * RAD, cb = Math.cos(b), sb = Math.sin(b);
          const X2 = norm(madd(mul(X, cb), Y, -sb));
          Y = norm(madd(mul(Y, cb), X, sb));
          X = X2;
        }
        // the skating ski points out to its side
        if (mv && mv.kind === 'skate' && side === mv.side && !s.fallen) {
          const a = 22 * RAD * skateK, ca = Math.cos(a), sa = Math.sin(a);
          const zr = Math.sign(dot(Z, r)) || 1;
          const X2 = norm(madd(mul(X, ca), r, side * sa));
          Z = norm(madd(mul(Z, ca), X, -zr * side * sa));
          X = X2;
        }
        const skiFrame = { p: feet[i], X, Y, Z };
        put(parts.ski[i], skiFrame);
        const bootF = { p: madd(feet[i], Y, gear.stand), X, Y, Z };
        put(parts.boot[i], bootF);
        ankles.push(madd(bootF.p, Y, rig.ankle));
        void side;
      }

      // the pelvis: above the feet along the leaning up, back a little along the skis
      const hipH = cur.hipH - crouch;
      let pc = madd(madd(base, uL, hipH - 0.08 * bBack), f, cur.back - 0.16 * bBack + 0.07 * bFwd);
      const pitch = (cur.pitch - 10 * bBack + 12 * bFwd) * RAD;
      // the way the hips face: the skis' way, turned into the turn in 1952
      const tw = twist * RAD;
      const fH = tw ? norm(madd(mul(f, Math.cos(tw)), rL, Math.sin(tw))) : f;
      const rH = tw ? cross(fH, uL) : rL;
      const pelvis = { p: pc, X: norm(madd(mul(fH, Math.cos(pitch)), uL, -Math.sin(pitch))), Y: norm(madd(mul(uL, Math.cos(pitch)), fH, Math.sin(pitch))), Z: rH };
      // keep both legs able to reach: pull the pelvis down towards a foot that is too far
      const legL = (rig.thigh + rig.shin) * 0.985;
      for (let k = 0; k < 2; k++) {
        for (let i = 0; i < 2; i++) {
          const hip = at(pelvis, [rig.hip[0], rig.hip[1], (i === 0 ? -1 : 1) * rig.hip[2]]);
          const d = len(sub(ankles[i], hip));
          if (d > legL) pelvis.p = madd(pelvis.p, norm(sub(ankles[i], hip)), d - legL);
        }
      }
      pc = pelvis.p;
      put(parts.hips, pelvis);

      // the legs: hip, knee, ankle; the knees point along the skis and a little into the turn
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const hip = at(pelvis, [rig.hip[0], rig.hip[1], side * rig.hip[2]]);
        const kneeHint = madd(madd(f, r, 0.35 * Math.sin(L)), r, side * 0.08);
        const { mid: knee, end: ankle } = twoBone(hip, ankles[i], rig.thigh, rig.shin, kneeHint);
        const thighF = frame(hip, sub(hip, knee), kneeHint);
        put(parts.thigh[i], thighF);
        const shinF = frame(knee, sub(knee, ankle), f);
        put(parts.shin[i], shinF);
        if (parts.shinGuard) put(parts.shinGuard[i], shinF);
      }

      // the chest: on the pelvis, bent forward, leaning less than the hips
      const CL = chestLean * RAD;
      const uC = norm(madd(mul(n, Math.cos(CL)), r, Math.sin(CL)));
      const rC = norm(madd(mul(r, Math.cos(CL)), n, -Math.sin(CL)));
      const cpitch = (cur.pitch + cur.chest + 6 * bBack + 10 * bFwd) * RAD;
      const waist = at(pelvis, rig.waist);
      // the shoulders turn further than the hips (1952)
      const tc = tw * 1.6;
      const fC = tw ? norm(madd(mul(f, Math.cos(tc)), rC, Math.sin(tc))) : f;
      const chestY = norm(madd(mul(uC, Math.cos(cpitch)), fC, Math.sin(cpitch)));
      const chest = frame(waist, chestY, fC);
      put(parts.chest, chest);
      put(parts.bib, chest);

      // the head: looks ahead, whatever the chest does
      const neck = at(chest, rig.neck);
      const headY = norm(add(mul(chestY, 0.35), mul(uC, 0.65)));
      const head = frame(neck, s.fallen ? chestY : headY, tw ? norm(add(f, fC)) : f);
      put(parts.head, head);
      put(parts.lens, head);

      // the arms: shoulder, elbow, fist; the pole fixed in the fist
      const body = tw ? { p: pc, X: fC, Y: uL, Z: cross(fC, uL) } : { p: pc, X: f, Y: uL, Z: rL };
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const shoulder = at(chest, [rig.shoulder[0], rig.shoulder[1], side * rig.shoulder[2]]);
        let h = [cur.hand[0], cur.hand[1], side * cur.hand[2]];
        let pd = [cur.pole[0], cur.pole[1], side * cur.pole[2]];
        // in a turn the outside hand is lower, the inside hand forward and up
        if (moving && !s.fallen && !s.pivot) {
          const isInside = side === inside;
          const k = Math.min(1, Math.abs(lean) / 45);
          h = [h[0] + (isInside ? 0.08 : -0.02) * k, h[1] + (isInside ? 0.1 : -0.12) * k, h[2]];
        }
        // in a back seat the arms reach forward; out of balance they fly out to the sides
        if (moving && !s.fallen && (bBack > 0.2 || outK > 0.02)) {
          const kb = Math.min(1, Math.max(0, bBack - 0.2) * 1.2);
          h = [h[0] + 0.25 * kb - 0.1 * outK, h[1] + 0.12 * kb + 0.45 * outK, h[2] + side * 0.4 * outK];
        }
        // the cross-block: the outside forearm punched forward and across at the pole
        if (info.block === side) {
          h = [0.62, 0.38, side * 0.05];
          pd = [-0.4, -1, side * 0.25];
        }
        // a hand raised after a run that went wrong
        if (info.phase === 'out' && s.speed < 4 && !s.fallen && side === 1) {
          h = [0.15, 0.85, 0.3];
          pd = [0, -1, 0.2];
        }
        const grip = at(body, h);
        const gripL = Math.hypot(rig.grip[0], rig.grip[1]);
        const elbowHint = add(add(mul(f, -0.4), mul(rL, side)), mul(uL, -0.6));
        const { mid: elbow, end: fist } = twoBone(shoulder, grip, rig.upperArm, gripL, elbowHint);
        put(parts.upperArm[i], frame(shoulder, sub(shoulder, elbow), f));
        const poleDir = norm(add(add(mul(f, pd[0]), mul(uL, pd[1])), mul(rL, pd[2])));
        const fore = frame(elbow, sub(elbow, fist), mul(poleDir, -1));
        put(parts.foreArm[i], fore);
        // the pole: origin at the fist, its +y along the forearm's +x, its +x along the forearm's −y
        const gp = at(fore, [rig.grip[0], rig.grip[1], side * rig.grip[2]]);
        let poleF = { p: gp, X: mul(fore.Y, -1), Y: fore.X, Z: fore.Z };
        // in a tuck the pole lies back along the forearm, under the arm. The forearm's frame can only hold a pole
        // square to it, which stood the poles straight up over his head: there the pole takes its own direction.
        const tk = moving && !s.fallen && info.block !== side ? Math.max(0, Math.min(1, s.stance || 0)) : 0;
        if (tk > 0.01) {
          const y = norm(add(mul(fore.X, 1 - tk), mul(poleDir, -tk)));
          const x = orth(mul(fore.Y, -1), y);
          poleF = { p: gp, X: x, Y: y, Z: cross(x, y) };
        }
        put(parts.pole[i], poleF);
        if (parts.poleGuard) put(parts.poleGuard[i], poleF);
      }
    }

    return {
      group,
      pose,
      dispose() {
        for (const o of owned) o?.dispose?.();
        group.removeFromParent();
      },
    };
  }

  vgp.alpineSkier = { create, POSES };
})();
