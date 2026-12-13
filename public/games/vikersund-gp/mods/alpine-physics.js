// Vikersund GP mods: the physics of a skier on an alpine slope (slalom and giant slalom). See vikersund-gp/SLALOM.md, section 4.
//
// A point mass on a height field, with the skis as a blade that grips sideways up to a limit (the same idea as a tyre
// model in a driving game). Carving, skidding, the speed lost in a skid, light skis over a knoll and heavy legs in a
// hollow all come out of the same few forces; nothing is scripted per turn.
//
// Pure numbers: no DOM, no three.js, no vgp. 1 unit is 1 metre, +y up, the course runs towards +x, +z is the skier's
// right when he faces down the hill. Loadable in Node (module.exports) for vikersund-gp/alpine/check.mjs.
//
//   const s = AlpinePhysics.create({ ground, ski: 'sl1994', snow: 'packed', x, z, psi, speed });
//   AlpinePhysics.step(s, { steer, tuck, pivot }, AlpinePhysics.DT);   // one fixed step
//
// `ground` has `h(x, z)` (height) and `slope(x, z, out)` (writes ∂h/∂x, ∂h/∂z into out[0], out[1]). The same inputs
// always give the same run to the last digit: no Math.random and no frame time inside a step.
(function () {
  'use strict';

  const G = 9.81;
  const RAD = Math.PI / 180;
  const DT = 1 / 120;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Snow: kinetic friction, sideways grip of a flat ski and of a ski well on edge (per unit of load).
  const SNOW = {
    injected: { muK: 0.05, muFlat: 0.3, muEdge: 2.6 },
    packed: { muK: 0.06, muFlat: 0.3, muEdge: 2.2 },
    soft52: { muK: 0.07, muFlat: 0.35, muEdge: 1.7 },
    // the downhill of 1952: the same soft snow packed by foot over 2.6 km, rougher and slower than a slalom hill
    // (DOWNHILL.md 4.4: with the slalom's 0.07 the run is many seconds too fast)
    pack52: { muK: 0.11, muFlat: 0.35, muEdge: 1.7 },
  };

  // Skis (section 4.7). len m, R sidecut radius m, phiMax deg, edgeRate deg/s, omega rad/s (leg steering),
  // fade (how much leg steering is lost at a high edge), omegaPivot rad/s, phiTuck deg.
  const SKIS = {
    sl2020: { disc: 'sl', era: 2020, len: 1.65, R: 12.5, phiMax: 70, edgeRate: 450, omega: 0.6, fade: 0.6, omegaPivot: 2.6, phiTuck: 30 },
    gs2020: { disc: 'gs', era: 2020, len: 1.93, R: 30, phiMax: 68, edgeRate: 300, omega: 0.45, fade: 0.6, omegaPivot: 2.0, phiTuck: 30 },
    sl1994: { disc: 'sl', era: 1994, len: 2.03, R: 40, phiMax: 62, edgeRate: 400, omega: 2.0, fade: 0.35, omegaPivot: 2.8, phiTuck: 30 },
    gs1994: { disc: 'gs', era: 1994, len: 2.07, R: 45, phiMax: 62, edgeRate: 270, omega: 0.9, fade: 0.35, omegaPivot: 2.0, phiTuck: 30 },
    sl1952: { disc: 'sl', era: 1952, len: 2.15, R: 64, phiMax: 50, edgeRate: 300, omega: 2.2, fade: 0.2, omegaPivot: 2.6, phiTuck: 25 },
    gs1952: { disc: 'gs', era: 1952, len: 2.15, R: 64, phiMax: 50, edgeRate: 240, omega: 1.1, fade: 0.2, omegaPivot: 2.0, phiTuck: 25 },
    // The downhill of 1952 (vikersund-gp/DOWNHILL.md, section 3): a long ski, and a crouch that is a bend at the waist,
    // not a tuck. cda: its own drag areas [crouch, turning, standing up]. In the crouch the edge changes at tuckRate of
    // its speed, the legs steer at tuckSteer, the balance zone is tuckBal[0] as wide and the pushes tuckBal[1] as large.
    // landLoss: the share of the speed a stumbled landing costs. prejump: the skier can fold over a crest (3.2).
    dh1952: { disc: 'dh', era: 1952, len: 2.2, R: 80, phiMax: 45, edgeRate: 200, omega: 0.6, fade: 0.2, omegaPivot: 1.8, phiTuck: 16, cda: [0.28, 0.52, 0.65], tuckRate: 0.5, tuckSteer: 0.4, tuckBal: [0.75, 1.5], landLoss: 0.07, prejump: true, edge: 0.6, landJolt: 0.9 },
  };

  // The body. m kg with kit, rho kg/m³, CdA m² by stance. slip: the slip angle (sin) at which the sideways force nears
  // its limit; slipV keeps the step stable at walking speed. lag: how fast the body's lean follows the forces.
  const BODY = {
    m: 85,
    rho: 1.2,
    cdaTuck: 0.2,
    cdaTurn: 0.42,
    cdaUp: 0.6,
    slip: 0.03,
    slipV: 1.5,
    leanLag: 0.1,
    angulation: 28,
    stumble: [10, 0.15], // lean with nothing under it: degrees, seconds
    fall: [20, 0.25],
  };

  // Balance (13.1): the skier's weight fore and aft, as a marker `bal` on a bar (+ forward over the tips, − back on the
  // heels). The hill pushes it, deterministically; the player holds it in a zone that narrows with speed and load.
  // Rates are marker units a second; the zone's half-width is 1 at a walk.
  const BAL = {
    rate: 1.3, // a held key (or a full thumb) moves the marker this fast
    ret: 0.9, // s: the marker drifts back to the middle by itself, slowly
    zoneV: 0.45, // the zone narrows by this share from 20 km/h to the discipline's top speed (vTop)
    vTop: { sl: 15, gs: 22, dh: 27 },
    zoneG: 0.25, // and by this share for each g of load over 1
    zoneMin: 0.26,
    era52: 0.85, // soft snow and long wooden skis: narrower still
    turn: 0.6, // the load of a turn pushes back: per g over 1, at 15 m/s
    kick: 0.5, // the edge change: per radian of edge in the turn before, at 15 m/s; forward, then back
    kickA: 0.1, // s: the forward part
    kickB: 0.28, // s: the back part
    kickBack: 1.3, // the back part, as a share of the forward part (so the kick ends a little back)
    pitch: 1.5, // a pitch getting steeper pushes back: per (1/m of curvature × m/s)
    accel: 5.0, // the skis running away: back, per g of speed gained along the line
    accelT: 0.2, // s: smoothed over
    air: 0.5, // in the air the weight goes forward
    land: 0.09, // a landing pushes back: per m/s into the snow
    skid: 0.35, // a skid pushes forward: per g of speed lost to it
    green: 0.8, // the green ends here (share of the zone); from here to the zone's edge the grip falls to
    gripMin: 0.85,
    stumble: 0.35, // s outside the zone: a stumble
    fall: 0.8, // s outside: a fall
    far: 1.8, // this far outside (in zones): a fall at once
    gs: [1.8, 1.3], // giant slalom: the pushes take this much longer and are this much larger
    dh: [2.2, 1.3], // the downhill (DOWNHILL.md 3.4)
    rattle: 0.5, // rough snow (3.4): ± this a second at 25 m/s, from the place on the hill
  };

  // The pre-jump (DOWNHILL.md 3.2): a press (inp.prejump) folds the skier for PRE.live s; it takes PRE.fold s to be
  // full. While it is live and the snow falls away, he stays on snow whose load is down to PRE.hold g for at most
  // PRE.keep s; if he leaves it all the same, his flight is turned down by up to PRE.turn degrees.
  const PRE = { live: 0.5, fold: 0.15, hold: -1.2, keep: 0.6, turn: 4 };
  const scaleOf = (P) => (P.disc === 'gs' ? BAL.gs : P.disc === 'dh' ? BAL.dh : null);
  /** A deterministic rattle in −1..1 from the place on the hill (rough snow, no Math.random). */
  const hash = (i) => {
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return 2 * (v - Math.floor(v)) - 1;
  };
  function rattle(x, z) {
    const u = x * 0.9 + z * 0.37;
    const i = Math.floor(u), f = u - i;
    const w = f * f * (3 - 2 * f);
    return hash(i) + (hash(i + 1) - hash(i)) * w;
  }

  /** A new skier, standing still unless `speed` is given. */
  function create(o) {
    const ski = typeof o.ski === 'string' ? SKIS[o.ski] : o.ski;
    const snow = typeof o.snow === 'string' ? SNOW[o.snow] : o.snow;
    if (!ski || !snow) throw new Error(`alpine-physics: unknown ski or snow (${o.ski}, ${o.snow})`);
    const psi = o.psi || 0;
    const sp = o.speed || 0;
    const s = {
      ground: o.ground,
      ski,
      snow,
      grip: o.grip || 1, // easy gives a little more
      x: o.x || 0,
      z: o.z || 0,
      y: 0,
      vx: Math.cos(psi) * sp,
      vy: 0,
      vz: Math.sin(psi) * sp,
      psi, // where the skis point on the map, radians (0: down the course, +: towards +z)
      phi: 0, // edge angle, degrees, + turning towards +z
      theta: 0, // body lean, degrees, + towards +z
      stance: 0, // 0 upright, 1 full tuck
      steer: 0,
      pivot: false,
      t: 0,
      air: false,
      airT: 0,
      fallen: false,
      // what the last step found (read by the figure, the HUD, the sound and the checks)
      speed: sp,
      N: G,
      aLat: 0,
      gripMax: 1,
      use: 0, // share of the grip in use, 0..1
      delta: 0, // slip angle, radians, + when the skis point left of the travel
      load: 1, // in g
      slipV: 0, // sideways speed of the skis over the snow, m/s
      deficit: 0, // degrees of lean with nothing to hold it
      defT: 0,
      stumbleT: 0, // > 0 while the edge is forced flat
      stumbles: 0,
      lastStumble: -9,
      landed: 0, // the normal speed of the last landing, m/s (read once, then zeroed by whoever shows it)
      event: null, // 'stumble' | 'fall' | 'takeoff' | 'land', for one step
      // balance (13.1). o.balance: false turns it off (the simple cases of the check); help: the share of each push
      // the game takes away (easy 0.7, normal 0.3, hard 0); zone: a wider zone (easy 1.5)
      balOn: o.balance !== false,
      balHelp: o.help || 0,
      balZoneK: o.zone || 1,
      bal: 0, // the marker
      balZ: 1, // the zone's half-width now
      balPush: 0, // what the hill pushes now (marker units a second)
      balKA: 0, // the edge change's forward kick, decaying
      balKB: 0, // and its back part
      balKL: 0, // a landing
      balOut: 0, // s outside the zone
      balGrip: 1,
      weight: 0, // the input, −1 back .. +1 forward
      phiPrev: 0,
      phiPeak: 0,
      balAcc: 0,
      // the pre-jump (DOWNHILL.md 3.2): s since the press (−1: none), how much of the crest it holds, for how long
      preT: -1,
      absorb: 0,
      absorbT: 0,
      preHit: -9,
      rough: 0, // how much of the snow here is a rough patch, 0..1
    };
    s.y = s.ground.h(s.x, s.z);
    return s;
  }

  const grd = [0, 0];

  /** The snow's unit normal at (x, z), into out[0..2]. */
  function normal(gr, x, z, out) {
    gr.slope(x, z, grd);
    const nx = -grd[0], nz = -grd[1];
    const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
    out[0] = nx * inv;
    out[1] = inv;
    out[2] = nz * inv;
    return out;
  }

  const n = [0, 1, 0];

  /** One fixed step. inp = { steer -1..1, tuck bool, pivot bool, upright bool, phi? (tests: hold the edge) } */
  function step(s, inp, dt) {
    const P = s.ski, S = s.snow, gr = s.ground;
    s.event = null;
    s.t += dt;
    let steer = clamp(+inp.steer || 0, -1, 1);
    const pivot = !!inp.pivot && !s.air;
    s.steer = steer;
    s.pivot = pivot;
    s.stance += clamp((inp.tuck ? 1 : 0) - s.stance, -4 * dt, 4 * dt);
    if (s.stumbleT > 0) s.stumbleT = Math.max(0, s.stumbleT - dt);

    // bends that are skied (DOWNHILL.md 3.3): the course's frame turns under the skier, so in it his velocity and his
    // skis turn the other way, at the centre line's curvature times his speed along it
    const kp = gr.kplan ? gr.kplan(s.x) : 0;
    if (kp) {
      const a = kp * s.vx * dt, ca = Math.cos(a), sa = Math.sin(a);
      const vx = s.vx * ca + s.vz * sa;
      s.vz = -s.vx * sa + s.vz * ca;
      s.vx = vx;
      s.psi -= a;
    }
    // the pre-jump: a press folds him for a moment
    if (P.prejump) {
      if (inp.prejump && !s.air) s.preT = 0;
      else if (s.preT >= 0) {
        s.preT += dt;
        if (s.preT > PRE.live) s.preT = -1;
      }
    }

    const sp0 = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
    const C = P.cda || null;
    // in the air the arms go out: drag as standing up (the downhill)
    const cda = inp.upright || (C && s.air) ? (C ? C[2] : BODY.cdaUp) : C ? C[1] + (C[0] - C[1]) * s.stance : BODY.cdaTurn + (BODY.cdaTuck - BODY.cdaTurn) * s.stance;
    const aAir = (0.5 * BODY.rho * cda * sp0 * sp0) / BODY.m;

    // ---------- fallen: sliding on the side until he stops ----------
    if (s.fallen) {
      normal(gr, s.x, s.z, n);
      const gn = -G * n[1];
      let ax = -gn * n[0], ay = -G - gn * n[1], az = -gn * n[2];
      s.vx += ax * dt;
      s.vy += ay * dt;
      s.vz += az * dt;
      const vn = s.vx * n[0] + s.vy * n[1] + s.vz * n[2];
      s.vx -= vn * n[0];
      s.vy -= vn * n[1];
      s.vz -= vn * n[2];
      const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
      const dec = (0.45 * G * n[1] + aAir) * dt;
      const k = sp > dec ? (sp - dec) / sp : 0;
      s.vx *= k;
      s.vy *= k;
      s.vz *= k;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.y = gr.h(s.x, s.z);
      s.speed = sp * k;
      s.phi += clamp(-s.phi, -200 * dt, 200 * dt);
      s.load = 1;
      s.use = 0;
      s.slipV = s.speed;
      return s;
    }

    // ---------- in the air: gravity and air drag only ----------
    if (s.air) {
      s.airT += dt;
      s.vy -= G * dt;
      const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
      if (sp > 0) {
        const k = Math.max(0, sp - aAir * dt) / sp;
        s.vx *= k;
        s.vy *= k;
        s.vz *= k;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.phi += clamp(steer * 10 - s.phi, -P.edgeRate * dt, P.edgeRate * dt);
      s.theta += (0 - s.theta) * Math.min(1, dt / 0.3);
      const hg = gr.h(s.x, s.z);
      s.speed = sp;
      s.load = 0;
      s.use = 0;
      s.N = 0;
      s.aLat = 0;
      if (s.y <= hg) {
        normal(gr, s.x, s.z, n);
        const vn = s.vx * n[0] + s.vy * n[1] + s.vz * n[2];
        s.vx -= vn * n[0];
        s.vy -= vn * n[1];
        s.vz -= vn * n[2];
        s.y = hg;
        s.air = false;
        s.landed = Math.max(0, -vn);
        // a hard landing is a stumble (counted in s.stumbles; the event of the step stays the landing); on the downhill
        // also a landing with the weight outside the zone, and it costs speed
        const offBal = P.landLoss && s.balOn && Math.abs(s.bal) > s.balZ;
        if (-vn > 3.5 || offBal) {
          const n0 = s.stumbles;
          startStumble(s);
          if (P.landLoss && s.stumbles > n0) knockSpeed(s, P.landLoss);
        }
        s.event = 'land';
        // on the downhill the jolt of the landing on soft snow costs speed by how hard it is (DOWNHILL.md 3.2)
        if (P.landJolt && -vn > 0) knockSpeed(s, Math.min(0.2, (P.landJolt * -vn) / Math.max(5, sp)));
        if (s.balOn) s.balKL += (BAL.land * Math.max(0, -vn)) / 0.15;
      }
      balance(s, inp, dt, BAL.air, sp, 1);
      return s;
    }

    // ---------- on the snow ----------
    normal(gr, s.x, s.z, n);
    // keep the velocity in the plane of the snow, without losing speed to the rounding of the slope
    {
      const vn = s.vx * n[0] + s.vy * n[1] + s.vz * n[2];
      s.vx -= vn * n[0];
      s.vy -= vn * n[1];
      s.vz -= vn * n[2];
      const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
      if (sp > 1e-9) {
        const k = sp0 / sp;
        s.vx *= k;
        s.vy *= k;
        s.vz *= k;
      }
    }
    const v = sp0;

    // the curvature of the snow along the direction of travel (positive in a hollow)
    let dx = s.vx, dz = s.vz;
    let dl = Math.sqrt(dx * dx + dz * dz);
    if (dl < 1e-6) {
      dx = Math.cos(s.psi);
      dz = Math.sin(s.psi);
      dl = 1;
    }
    dx /= dl;
    dz /= dl;
    const h0 = gr.h(s.x, s.z), hp = gr.h(s.x + dx * 0.5, s.z + dz * 0.5), hm = gr.h(s.x - dx * 0.5, s.z - dz * 0.5);
    const ht = hp - hm; // over 1 m
    const htt = (hp - 2 * h0 + hm) / 0.25;
    const kappa = htt / Math.pow(1 + ht * ht, 1.5);
    const Nload = G * n[1] + v * v * kappa;
    s.y = h0;

    // the pre-jump: folded in time, he lets the crest pass under him (DOWNHILL.md 3.2)
    let hold = 0;
    if (P.prejump) {
      if (s.absorbT > 0) {
        s.absorbT -= dt;
        if (Nload > 0) s.absorb = s.absorbT = 0;
      } else if (Nload <= 0 && s.preT >= 0) {
        s.absorb = clamp(s.preT / PRE.fold, 0, 1);
        s.absorbT = PRE.keep;
        s.preT = -1;
        if (s.absorb > 0.99) s.preHit = s.t; // timed: the game shows it
      }
      if (s.absorbT > 0) hold = PRE.hold * G * s.absorb;
    }
    if (Nload <= hold && v > 2) {
      // the snow falls away faster than gravity can bend his path: he leaves it
      if (s.absorbT > 0) {
        // folded: the flight is turned down towards the slope beyond (by up to PRE.turn degrees, and never below the
        // snow a quarter of a second ahead, or he would only land again at once)
        const hz = Math.sqrt(s.vx * s.vx + s.vz * s.vz);
        const pitch = Math.atan2(s.vy, hz);
        // the lowest it may aim: above the line of sight to the snow over the next 0.4 s
        let sight = -Math.PI / 2;
        for (let d = 1; d <= Math.max(2, v * 0.4); d += 1) sight = Math.max(sight, Math.atan2(gr.h(s.x + dx * d, s.z + dz * d) - h0, d));
        const ang = Math.min(PRE.turn * RAD * s.absorb, Math.max(0, pitch - sight));
        const c2 = Math.cos(pitch - ang) / Math.cos(pitch), sp = Math.sqrt(hz * hz + s.vy * s.vy);
        s.vx *= c2;
        s.vz *= c2;
        s.vy = Math.sin(pitch - ang) * sp;
        // (still folded: if he touches the snow again at once, the rest of the crest is held the same way)
      }
      s.air = true;
      s.airT = 0;
      s.event = 'takeoff';
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.N = 0;
      s.load = 0;
      return s;
    }
    const N = Math.max(0, Nload);
    s.N = N;

    // ---------- the edge ----------
    let lim = Math.min(P.phiMax, Math.abs(s.theta) + BODY.angulation);
    if (s.stance > 0.5) lim = Math.min(lim, P.phiTuck);
    let phiT = steer * lim;
    if (pivot) phiT = clamp(phiT, -18, 18);
    if (s.stumbleT > 0) phiT = 0;
    const rate = P.edgeRate * (s.stance > 0.5 ? P.tuckRate || 0.6 : 1);
    if (inp.phi !== undefined) s.phi = inp.phi;
    else s.phi += clamp(phiT - s.phi, -rate * dt, rate * dt);
    const aphi = Math.abs(s.phi);

    // ---------- the direction of the skis ----------
    const e = sstep(3, 14, aphi);
    const c = clamp(N / (0.5 * G), 0, 1);
    let delta = slipAngle(s, n);
    const vs = v * Math.cos(delta);
    let om = (e * c * Math.sign(s.phi) * vs) / (P.R * Math.cos(aphi * RAD));
    // in the downhill's crouch the legs steer less: the stance is stiff (DOWNHILL.md 3.1)
    const legs = pivot ? P.omegaPivot : P.omega * (P.tuckSteer ? 1 - (1 - P.tuckSteer) * s.stance : 1);
    om += steer * legs * c * (1 - P.fade * sstep(20, 60, aphi));
    om += 3.0 * delta * (1 - e);
    s.psi += om * dt;

    // ---------- the forces ----------
    delta = slipAngle(s, n); // with the new direction of the skis
    // (edge: how much of the snow's edge grip the ski can use; the downhill's long wooden ski chatters off at speed)
    const muE = S.muFlat + (S.muEdge * (P.edge || 1) - S.muFlat) * sstep(0, 45, aphi);
    const grip = muE * N * s.grip * s.balGrip;
    const aLat = -grip * Math.tanh((Math.sin(delta) * (v / (v + BODY.slipV))) / BODY.slip);
    // the skis' right-hand unit vector in the plane of the snow (rx, ry, rz)
    const cs = Math.cos(s.psi), sn = Math.sin(s.psi);
    let sx = cs, sy = -(n[0] * cs + n[2] * sn) / n[1], sz = sn;
    const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
    sx /= sl;
    sy /= sl;
    sz /= sl;
    const rx = sy * n[2] - sz * n[1], ry = sz * n[0] - sx * n[2], rz = sx * n[1] - sy * n[0];
    const gn = -G * n[1];
    let ax = -gn * n[0] + aLat * rx;
    let ay = -G - gn * n[1] + aLat * ry;
    let az = -gn * n[2] + aLat * rz;
    s.vx += ax * dt;
    s.vy += ay * dt;
    s.vz += az * dt;
    // a rough, hand-packed patch (DOWNHILL.md 4.1) drags a little more
    s.rough = gr.rough ? gr.rough(s.x, s.z) : 0;
    const aSnow = (S.muK + 0.02 * s.rough) * Math.sqrt(N * N + aLat * aLat);
    const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
    const dec = (aAir + aSnow) * dt;
    const k = sp > dec ? (sp - dec) / sp : 0;
    s.vx *= k;
    s.vy *= k;
    s.vz *= k;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.y = gr.h(s.x, s.z);

    // ---------- what it felt like ----------
    s.speed = sp * k;
    s.aLat = aLat;
    s.gripMax = grip;
    s.use = grip > 0 ? Math.abs(aLat) / grip : 0;
    s.delta = delta;
    s.load = Math.sqrt(N * N + aLat * aLat) / G;
    s.slipV = Math.abs(v * Math.sin(delta));

    // ---------- balance: what the hill pushes (13.1) ----------
    if (s.balOn) {
      const sc = scaleOf(P);
      const v15 = v / 15;
      // the load of a turn: back
      let push = -BAL.turn * Math.max(0, s.load - 1) * v15;
      // a pitch getting steeper (the snow curving away under him): back; a hollow: forward
      push += BAL.pitch * kappa * v;
      // a skid: forward, by the speed lost to it
      const along = (rx * s.vx + ry * s.vy + rz * s.vz) / Math.max(1, v);
      push += BAL.skid * Math.max(0, -aLat * along) / G;
      // the skis running away (speed gained along the line, smoothed): back
      s.balAcc += ((s.speed - v) / dt - s.balAcc) * Math.min(1, dt / BAL.accelT);
      push -= (BAL.accel * Math.max(0, s.balAcc) * Math.min(1, v / 10)) / G; // (at a walk it does not matter)
      // the edge change: when the edge crosses from one side to the other, a kick forward, then back, sized by how far
      // the edge was set in the turn before and by the speed
      if (s.phi * s.phiPrev < 0 || (s.phiPrev !== 0 && s.phi === 0)) {
        const kk = BAL.kick * s.phiPeak * RAD * v15 * (sc ? sc[1] : 1);
        const tA = BAL.kickA * (sc ? sc[0] : 1), tB = BAL.kickB * (sc ? sc[0] : 1);
        s.balKA += kk / tA;
        s.balKB += (kk * BAL.kickBack) / tB;
        s.phiPeak = 0;
      }
      s.phiPeak = Math.max(s.phiPeak, Math.abs(s.phi));
      balance(s, inp, dt, push, v, s.load, s.rough ? BAL.rattle * (v / 25) * s.rough * rattle(s.x, s.z) : 0);
    }
    s.phiPrev = s.phi;

    // ---------- the body: lean, and losing it ----------
    // aLat acts along the skis' right-hand vector: a positive aLat pulls towards +z, and he leans that way
    const sup = Math.atan2(aLat, Math.max(1, N)) / RAD;
    s.theta += (sup - s.theta) * Math.min(1, dt / BODY.leanLag);
    let deficit = 0;
    // only while he is still on an edge on the side he leans to: a deliberate edge change is not losing it
    if (aphi > 10 && Math.sign(s.phi) === Math.sign(s.theta)) deficit = (s.theta - sup) * Math.sign(s.theta);
    s.deficit = deficit;
    if (deficit > BODY.stumble[0]) s.defT += dt;
    else s.defT = 0;
    if (deficit > BODY.fall[0] && s.defT > BODY.fall[1]) fall(s);
    else if (s.defT > BODY.stumble[1] && s.stumbleT === 0) startStumble(s);
    return s;
  }

  /** The angle from the skis to the travel, radians; + when the travel goes right of the skis. */
  function slipAngle(s, nrm) {
    const cs = Math.cos(s.psi), sn = Math.sin(s.psi);
    let sx = cs, sy = -(nrm[0] * cs + nrm[2] * sn) / nrm[1], sz = sn;
    const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
    sx /= sl;
    sy /= sl;
    sz /= sl;
    const rx = sy * nrm[2] - sz * nrm[1], ry = sz * nrm[0] - sx * nrm[2], rz = sx * nrm[1] - sy * nrm[0];
    const along = s.vx * sx + s.vy * sy + s.vz * sz;
    const across = s.vx * rx + s.vy * ry + s.vz * rz;
    if (Math.abs(along) + Math.abs(across) < 1e-6) return 0;
    return Math.atan2(across, along);
  }

  /** Move the marker: the hill's push, the kicks, the player's weight, the drift back; then what being out costs. */
  function balance(s, inp, dt, push, v, load, shake = 0) {
    if (!s.balOn) return;
    const sc = scaleOf(s.ski);
    // the downhill's crouch: a narrower zone and larger pushes (DOWNHILL.md 3.1)
    const tb = s.ski.tuckBal ? s.stance : 0;
    const tZone = tb ? 1 - (1 - s.ski.tuckBal[0]) * tb : 1, tPush = tb ? 1 + (s.ski.tuckBal[1] - 1) * tb : 1;
    const tA = BAL.kickA * (sc ? sc[0] : 1), tB = BAL.kickB * (sc ? sc[0] : 1);
    // the kicks decay: the forward one fast, the back one slower
    const kick = s.balKA - s.balKB - s.balKL;
    s.balKA *= Math.max(0, 1 - dt / tA);
    s.balKB *= Math.max(0, 1 - dt / tB);
    s.balKL *= Math.max(0, 1 - dt / 0.15);
    let total = ((push * (sc ? sc[1] / sc[0] : 1) + kick) * tPush + shake * (1 + 0.5 * tb)) * (1 - s.balHelp);
    s.balPush = total;
    const w = clamp(+inp.weight || 0, -1, 1);
    s.weight = w;
    s.bal += (total + w * BAL.rate - s.bal / BAL.ret) * dt;
    // the zone: wide at 20 km/h, narrower with speed and load
    const era = s.ski.era < 1960 ? BAL.era52 : 1;
    const vt = BAL.vTop[s.ski.disc] || 15;
    s.balZ = s.balZoneK * era * tZone * Math.max(BAL.zoneMin, 1 - BAL.zoneV * clamp((v - 5.5) / (vt - 5.5), 0, 1.3) - BAL.zoneG * Math.max(0, load - 1));
    const a = Math.abs(s.bal) / s.balZ;
    s.balGrip = 1 - (1 - BAL.gripMin) * sstep(BAL.green, 1, a);
    if (s.fallen || s.stumbleT > 0) {
      s.balOut = 0;
      return;
    }
    if (a > 1) s.balOut += dt;
    else s.balOut = 0;
    if (a > BAL.far || s.balOut > BAL.fall) fall(s);
    else if (s.balOut > BAL.stumble) {
      startStumble(s);
      // the skis go flat, speed is lost, and he gets his weight back over them
      const k = 0.93;
      s.vx *= k;
      s.vy *= k;
      s.vz *= k;
      s.bal *= 0.35;
      s.balKA = s.balKB = s.balKL = 0;
      s.balOut = 0;
    }
  }

  function startStumble(s) {
    // twice in a row is a fall
    if (s.t - s.lastStumble < 1.2) return fall(s);
    s.stumbleT = 0.3;
    s.stumbles++;
    s.lastStumble = s.t;
    s.defT = 0;
    s.event = 'stumble';
  }

  function fall(s) {
    if (s.fallen) return;
    s.fallen = true;
    s.event = 'fall';
  }

  function knockSpeed(s, share) {
    const k = 1 - share;
    s.vx *= k;
    s.vy *= k;
    s.vz *= k;
    s.speed *= k;
  }

  /** A knock from a pole or a gate: lose a share of the speed (and maybe stumble). */
  function knock(s, share, stumble) {
    const k = 1 - share;
    s.vx *= k;
    s.vy *= k;
    s.vz *= k;
    s.speed *= k;
    if (stumble && !s.fallen) startStumble(s);
  }

  /** Add speed along the direction of travel (a pole push). */
  function push(s, dv) {
    const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
    if (sp < 0.05) {
      s.vx += Math.cos(s.psi) * dv;
      s.vz += Math.sin(s.psi) * dv;
    } else {
      const k = (sp + dv) / sp;
      s.vx *= k;
      s.vy *= k;
      s.vz *= k;
    }
    s.speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
  }

  /** A copy for looking ahead (the scripted driver tries inputs on copies). */
  function clone(s, into) {
    return Object.assign(into || {}, s);
  }

  const api = { G, DT, RAD, SNOW, SKIS, BODY, BAL, PRE, rattle, create, step, knock, push, clone, clamp, sstep };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof window !== 'undefined' ? window : globalThis).AlpinePhysics = api;
})();
