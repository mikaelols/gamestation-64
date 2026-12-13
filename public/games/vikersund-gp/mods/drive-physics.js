// Vikersund GP mods: the court's limousine on snow and ice. See vikersund-gp/DRIVE.md, section 3.
//
// A rigid body in the road's plane with four wheels. Each wheel has its own load (moved about by acceleration, braking
// and cornering), its own patch of road under it and its own spin; each tyre has one force curve for slip angle and
// slip ratio together (a friction circle), so driving or braking force uses up cornering force. The rear axle is
// driven through an open differential by a straight-eight with a heavy flywheel and three gears, shifted by the game.
// Nothing is scripted: the slides, the wheelspin, the locked fronts and the half-catching wheel come out of these few
// forces.
//
// Pure numbers: no DOM, no three.js, no vgp, no Math.random, a fixed step. 1 unit is 1 metre; the road's plane is x, z
// with +y up; a car at heading psi faces (cos psi, sin psi) and its right is (−sin psi, cos psi), so psi grows as the
// car turns right. Loadable in Node (module.exports) for vikersund-gp/drive/check.mjs.
//
//   const s = DrivePhysics.create({ x, z, psi, speed });
//   DrivePhysics.step(s, { steer, throttle, brake, handbrake, hands, help, tc, abs }, world);   // one step of DT
//
// steer −1 (left) to 1 (right) is where the hands want the wheel; `hands: false` means nobody holds it (the keys are
// let go), and the tyres' pull turns it towards the slide. `help` 0..1 is the opposite lock the game adds in a slide
// (3.5), `tc` eases the throttle in wheelspin and `abs` pumps the brakes when a wheel locks. `world` is optional:
// { surface(x, z) -> a SURF entry, slope(x, z, out) -> writes ∂h/∂x, ∂h/∂z, probe(x, z) -> { d, nx, nz, hard } or null }.
(function () {
  'use strict';

  const G = 9.81;
  const RAD = Math.PI / 180;
  const DT = 1 / 120;
  const SUB = 2; // substeps in a step: the tyres are stiff on snow at walking pace
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // The car (3.1): after the 1939 Buick Roadmaster, the court's A-1, with three aboard.
  const CAR = {
    m: 2000,
    L: 3.35, // wheelbase
    track: 1.5,
    front: 0.53, // share of the weight on the front axle
    hcg: 0.62,
    Iz: 4200,
    len: 5.45,
    wid: 1.95,
    r: 0.37, // wheel radius
    Iw: 1.6, // one wheel and its tyre
    Ie: 0.32, // the engine and its heavy flywheel
    gears: [2.39, 1.53, 1.0],
    rev: 2.39,
    final: 4.1,
    idle: 600,
    redline: 3900,
    up: 3750, // the game shifts up when the road's speed would turn the engine this fast (rpm)
    down: 1350, // and down here
    shiftT: 0.2,
    brakeT: 6200, // Nm on the four drums together at full pedal
    brakeFront: 0.66,
    handT: 4400, // Nm on the rear pair from the handbrake
    diffBias: 0.35, // the differential's friction, as a share of the drive (a torque bias of about 2)
    diffPre: 40, // Nm, and a little always
    steerMax: 34 * RAD,
    steerSlow: 110 * RAD, // the wheels turn at this rate at a walk
    steerFast: 45 * RAD, // and at this at 100 km/h
    cda: 1.25,
    rho: 1.25,
    rollStiffFront: 0.66, // the front's share of the roll stiffness (a nose-heavy car that pushes)
    loadSens: 0.22, // a tyre with more load grips a little less for each newton of it
    lag: 0.09, // s: how fast the body's pitch and roll follow the forces (soft springs)
  };
  // distances from the centre of mass to the axles
  CAR.a = CAR.L * (1 - CAR.front);
  CAR.b = CAR.L * CAR.front;

  // What the wheels stand on (3.4). mu: peak grip; ap: the slip angle of the peak (deg); kp: the slip ratio of the
  // peak; roll: rolling resistance per unit load; plough: the snow's drag, per unit load per (m/s)² (it holds the car
  // near 110 km/h on packed snow); drag: a further steady drag in g (loose snow); rattle: how rough it is.
  const SURF = {
    packed: { id: 'packed', mu: 0.55, ap: 9, kp: 0.13, roll: 0.016, plough: 1.1e-4, drag: 0, rattle: 0.15 },
    loose: { id: 'loose', mu: 0.38, ap: 11, kp: 0.18, roll: 0.03, plough: 1.6e-4, drag: 0.08, rattle: 0.3 },
    sand: { id: 'sand', mu: 0.75, ap: 5, kp: 0.1, roll: 0.024, plough: 1.15e-4, drag: 0, rattle: 0.25 },
    ice: { id: 'ice', mu: 0.12, ap: 12, kp: 0.1, roll: 0.02, plough: 0.2e-4, drag: 0, rattle: 0 },
    rail: { id: 'rail', mu: 0.25, ap: 7, kp: 0.1, roll: 0.02, plough: 0.8e-4, drag: 0, rattle: 0.6 },
    cobbles: { id: 'cobbles', mu: 0.5, ap: 8, kp: 0.12, roll: 0.026, plough: 0.9e-4, drag: 0, rattle: 1 },
    bare: { id: 'bare', mu: 0.85, ap: 6, kp: 0.1, roll: 0.015, plough: 0, drag: 0, rattle: 0.1 },
  };

  // The tyre's curve, one for both slips (3.2): s is the combined slip in units of the peak's. It rises to the peak at
  // 1, falls gently to 82 % at the slip of a 30° slide and stays there; a wheel spinning many times faster than the
  // road polishes the snow and lets go further. The gentle fall is what makes a slide holdable.
  function curve(s, ap) {
    if (s <= 1) return Math.sin(s * Math.PI * 0.5);
    const s30 = Math.tan(30 * RAD) / Math.tan(ap * RAD);
    const f = 1 - 0.18 * sstep(1, s30, s);
    return s <= s30 + 1 ? f : f - 0.2 * sstep(s30 + 1, s30 + 9, s);
  }

  /** The torque of the engine at full throttle, Nm (141 hp at about 3,400 rpm). */
  function fullTorque(rpm) {
    if (rpm < 1200) return 250 + (130 * Math.max(0, rpm - 500)) / 700;
    if (rpm < 2400) return 380;
    if (rpm < 3400) return 380 - (80 * (rpm - 2400)) / 1000;
    if (rpm < CAR.redline) return 300 - (50 * (rpm - 3400)) / 500;
    return Math.max(0, 250 - (rpm - CAR.redline) * 2); // the governor
  }
  /** At a given throttle: what it pulls, less what it drags when it is closed. */
  function engineTorque(rpm, thr) {
    const drag = 22 + rpm * 0.014;
    return thr * fullTorque(rpm) - (1 - thr) * drag;
  }

  const WHEELS = [
    // [forward of the centre of mass, to its right, front?]
    [CAR.a, -CAR.track / 2, true],
    [CAR.a, CAR.track / 2, true],
    [-CAR.b, -CAR.track / 2, false],
    [-CAR.b, CAR.track / 2, false],
  ];

  function create(o = {}) {
    const psi = o.psi || 0;
    const speed = o.speed || 0;
    const s = {
      x: o.x || 0,
      z: o.z || 0,
      psi,
      u: speed, // speed along the body
      v: 0, // and across it, to the right
      r: 0, // yaw rate, rad/s (+ turns right)
      delta: 0, // the front wheels' angle (+ right)
      gear: speed > 20 ? 3 : speed > 9 ? 2 : 1,
      shift: 0,
      rpm: CAR.idle,
      clutch: 1,
      revT: 0,
      ax: 0, // the felt accelerations, filtered by the springs (for loads, pitch and roll)
      ay: 0,
      t: 0,
      w: [0, 0, 0, 0], // wheel spin rad/s
      ang: [0, 0, 0, 0], // wheel turn for the picture
      surf: [SURF.packed, SURF.packed, SURF.packed, SURF.packed],
      slip: [0, 0, 0, 0], // each wheel's combined slip in units of the peak (> 1: past the grip)
      kap: [0, 0, 0, 0], // slip ratio
      alpha: [0, 0, 0, 0], // slip angle, rad
      fz: [0, 0, 0, 0],
      spin: 0, // the rear's wheelspin (slip ratio, 0 when gripping)
      locked: 0, // how many fronts are locked
      beta: 0, // body slip angle, rad (+ the car slides to its right)
      speed,
      thr: 0,
      brk: 0,
      hits: 0,
      roll: 0, // for the picture: + heels to the right (outside of a left turn), rad
      pitch: 0, // + nose down
      bump: 0, // the road's roughness under the wheels, 0..1
    };
    for (let i = 0; i < 4; i++) s.w[i] = speed / CAR.r;
    s.rpm = Math.max(CAR.idle, (speed / CAR.r) * ratio(s) * 60 / (2 * Math.PI));
    return s;
  }

  function ratio(s) {
    return s.gear < 0 ? CAR.rev * CAR.final : CAR.gears[s.gear - 1] * CAR.final;
  }

  // scratch
  const out2 = [0, 0];
  const SLOPE = [0, 0];
  const tf = { fl: 0, fs: 0, dfl: 0, s: 0 };

  /**
   * One tyre: forces along (fl) and across (fs, + to the wheel's right) it, from its slip ratio and the tangent of its
   * slip angle, and how fast fl changes with the slip ratio (for the wheel's implicit step).
   */
  function tyre(kappa, tanA, fz, surf, out) {
    const mu = surf.mu * (1 - CAR.loadSens * (fz / (CAR.m * G * 0.25) - 1));
    const sk = kappa / surf.kp;
    const sa = tanA / Math.tan(surf.ap * RAD);
    const s = Math.sqrt(sk * sk + sa * sa);
    const peak = mu * fz;
    if (s < 1e-6) {
      out.fl = 0;
      out.fs = 0;
      out.dfl = (peak * Math.PI * 0.5) / surf.kp;
      out.s = 0;
      return out;
    }
    const f = peak * curve(s, surf.ap);
    out.fl = (f * sk) / s;
    out.fs = (-f * sa) / s;
    // ∂fl/∂κ, by a small difference (never negative: past the peak the wheel spins up as it would anyway)
    const e = 0.002;
    const sk2 = (kappa + e) / surf.kp;
    const s2 = Math.sqrt(sk2 * sk2 + sa * sa);
    const fl2 = (peak * curve(s2, surf.ap) * sk2) / s2;
    out.dfl = Math.max(0, (fl2 - out.fl) / e);
    out.s = s;
    return out;
  }

  const wv = new Float64Array(8); // per wheel: longitudinal and lateral velocity in the wheel's frame
  const wsurf = [null, null, null, null];

  /** One fixed step of DT. */
  function step(s, inp, world) {
    const h = DT / SUB;
    // the hands: where the wheel is wanted, and how fast it can be turned at this speed
    inp = inp || {};
    for (let k = 0; k < SUB; k++) sub(s, inp, world, h);
    s.t += DT;
    // the body's lean and dive for the picture: the same filtered accelerations that move the loads
    const kRoll = 0.075 * RAD; // rad per m/s²: a soft, tall car
    s.roll += (s.ay * kRoll * 1.0 - s.roll) * Math.min(1, DT / 0.12);
    s.pitch += (-s.ax * kRoll * 0.6 - s.pitch) * Math.min(1, DT / 0.12);
  }

  function sub(s, inp, world, h) {
    const C = CAR;
    const cps = Math.cos(s.psi), sps = Math.sin(s.psi);
    const spd = Math.hypot(s.u, s.v);
    s.speed = spd;
    s.beta = spd > 1 ? Math.atan2(s.v, Math.abs(s.u)) : 0;

    // ----- gears: the game shifts; standing on the brake for a moment is reverse -----
    let thr = clamp(inp.throttle || 0, 0, 1);
    let brk = clamp(inp.brake || 0, 0, 1);
    if (s.gear > 0 && spd < 0.6 && brk > 0.5 && thr < 0.1) {
      s.revT += h;
      if (s.revT > 0.35) {
        s.gear = -1;
        s.revT = 0;
      }
    } else if (s.gear > 0) s.revT = 0;
    if (s.gear < 0) {
      if (thr > 0.1 && s.u > -0.6) {
        s.gear = 1;
        s.shift = 0;
      } else {
        const t = thr;
        thr = brk; // in reverse the brake pedal drives and the throttle brakes
        brk = t;
      }
    }
    // traction help (3.5): ease the throttle when the rear spins, the more the further past the grip
    if (inp.tc && s.gear !== 0) {
      // the wheel that spins first (the inside one, light, on the open differential) decides
      // and in a corner, where the tyre is past its grip with the sideways slip already, a little spin is too much
      let over = 0;
      for (let i = 2; i < 4; i++) over = Math.max(over, s.kap[i] / s.surf[i].kp - (Math.abs(s.alpha[i]) > s.surf[i].ap * RAD * 0.6 ? 0.6 : 1.0));
      s.tcCut = clamp((s.tcCut || 0) + (over > 0 ? h * 12 * over : -h * 6), 0, 0.85);
      thr *= 1 - s.tcCut;
    }
    // brake help: pump the brake while a front wheel is locked
    if (inp.abs && brk > 0) {
      const lockish = Math.max(-s.kap[0], -s.kap[1], -s.kap[2] * 0.9, -s.kap[3] * 0.9) / s.surf[0].kp;
      s.absCut = clamp((s.absCut || 0) + (lockish > 1.1 ? h * 14 : -h * 8), 0, 0.9);
      brk *= 1 - s.absCut;
    }
    s.thr = thr;
    s.brk = brk;
    const hand = !!inp.handbrake;

    // ----- steering -----
    const fwdSpd = Math.abs(s.u);
    const rate = C.steerSlow + (C.steerFast - C.steerSlow) * clamp(fwdSpd / 27.8, 0, 1);
    // where the front wheels would point to roll along their own path: no slip, the opposite lock a slide needs
    const vfx = s.u, vfz = s.v + s.r * C.a;
    const align = spd > 1.5 && s.u > 0 ? clamp(Math.atan2(vfz, vfx), -C.steerMax, C.steerMax) : 0;
    s.align = align;
    let want;
    if (inp.hands === false) {
      // nobody holds the wheel: the castor and the tyres' pull turn it towards the slide, about half way
      want = align * 0.85;
    } else want = clamp(inp.steer || 0, -1, 1) * C.steerMax;
    // the game's help (3.5): a share of the opposite lock the slide needs, as the slide grows
    const help = clamp(inp.help || 0, 0, 1);
    if (help > 0 && s.u > 2) {
      const slide = sstep(4 * RAD, 12 * RAD, Math.abs(s.beta));
      // only where the slide needs more lock (towards the slide) than the hands give
      const need = align - want;
      if (Math.sign(need) === Math.sign(s.beta) || Math.abs(s.beta) < 0.02) want += need * help * slide;
    }
    want = clamp(want, -C.steerMax, C.steerMax);
    // the wheel goes back to the middle (and into a slide) faster than it is turned in
    const back = Math.abs(want) < Math.abs(s.delta) || Math.sign(want) !== Math.sign(s.delta) ? 1.6 : 1;
    s.delta += clamp(want - s.delta, -rate * back * h, rate * back * h);

    // ----- the loads -----
    const W = C.m * G;
    const fzF = (W * C.b) / C.L - (C.m * s.ax * C.hcg) / C.L;
    const fzR = W - fzF;
    const latT = (C.m * s.ay * C.hcg) / C.track; // + more load on the right wheels (a left turn's outside)
    const fz = s.fz;
    fz[0] = Math.max(0, fzF / 2 - latT * C.rollStiffFront);
    fz[1] = Math.max(0, fzF / 2 + latT * C.rollStiffFront);
    fz[2] = Math.max(0, fzR / 2 - latT * (1 - C.rollStiffFront));
    fz[3] = Math.max(0, fzR / 2 + latT * (1 - C.rollStiffFront));

    // ----- what each wheel stands on -----
    let rattle = 0;
    for (let i = 0; i < 4; i++) {
      const [px, pz] = WHEELS[i];
      const wx = s.x + px * cps - pz * sps;
      const wz = s.z + px * sps + pz * cps;
      const sf = (world && world.surface && world.surface(wx, wz, i)) || SURF.packed;
      wsurf[i] = sf;
      s.surf[i] = sf;
      rattle += sf.rattle * 0.25;
      // the wheel's velocity, in its own frame
      const vx = s.u - s.r * pz;
      const vz = s.v + s.r * px;
      const d = i < 2 ? s.delta : 0;
      const cd = Math.cos(d), sd = Math.sin(d);
      wv[i * 2] = vx * cd + vz * sd;
      wv[i * 2 + 1] = -vx * sd + vz * cd;
    }
    s.bump = rattle * Math.min(1, spd / 8);

    // ----- the wheels' spin: brakes, the engine through the gears, the tyres' pull, each step implicit -----
    const VMIN = 1.2;
    const kap = s.kap;
    // fronts: free, with their drums
    for (let i = 0; i < 2; i++) {
      const vl = wv[i * 2], vs = wv[i * 2 + 1];
      const den = Math.max(Math.abs(vl), VMIN);
      kap[i] = (s.w[i] * C.r - vl) / den;
      tyre(kap[i], vs / den, fz[i], wsurf[i], tf);
      const dfw = (tf.dfl * C.r) / den; // ∂fl/∂ω
      let w = s.w[i] + (h * (-tf.fl * C.r)) / (C.Iw + h * dfw * C.r);
      w = towardZero(w, (h * brk * C.brakeT * C.brakeFront * 0.5) / C.Iw);
      s.w[i] = w;
    }
    // rears: an open differential (equal torque to both), the engine on the other side of the clutch and the gears
    {
      const gr = ratio(s);
      const dir = s.gear < 0 ? -1 : 1;
      const vl2 = wv[4], vl3 = wv[6];
      const den2 = Math.max(Math.abs(vl2), VMIN), den3 = Math.max(Math.abs(vl3), VMIN);
      kap[2] = (s.w[2] * C.r - vl2) / den2;
      kap[3] = (s.w[3] * C.r - vl3) / den3;
      tyre(kap[2], wv[5] / den2, fz[2], wsurf[2], tf);
      const f2 = tf.fl, d2 = (tf.dfl * C.r) / den2;
      tyre(kap[3], wv[7] / den3, fz[3], wsurf[3], tf);
      const f3 = tf.fl, d3 = (tf.dfl * C.r) / den3;
      // the shift: no drive while it lasts
      if (s.shift > 0) s.shift = Math.max(0, s.shift - h);
      const wMean = (s.w[2] + s.w[3]) / 2;
      const axleRpm = (wMean * gr * dir * 60) / (2 * Math.PI);
      // the game shifts by the road's speed, as a chauffeur would, not by a wheel that spins
      const roadRpm = (Math.max(0, s.u) / C.r) * gr * 60 / (2 * Math.PI);
      if (s.gear > 0 && s.shift === 0) {
        if (s.gear < 3 && roadRpm > C.up && thr > 0.2) {
          s.gear++;
          s.shift = C.shiftT;
        } else if (s.gear > 1 && roadRpm < C.down * (brk > 0.2 ? 1.25 : 1) && axleRpm < C.up * 0.8) {
          s.gear--;
          s.shift = C.shiftT * 0.7;
        }
      }
      // the clutch: out while shifting and on the handbrake; slipping at a crawl, where the engine would stall
      const launch = 1000 + 1100 * thr;
      let engaged = s.shift === 0 && !hand && !(brk > 0.6 && s.gear > 0 && axleRpm < 900);
      const slipping = engaged && axleRpm < launch && (thr > 0.05 || axleRpm < C.idle);
      let tDrive = 0; // at the axle
      let inertia = 2 * C.Iw;
      const G2 = ratio(s);
      if (engaged && !slipping) {
        s.rpm = Math.max(axleRpm, 300);
        tDrive = engineTorque(s.rpm, thr) * G2 * dir;
        inertia += C.Ie * G2 * G2;
      } else if (engaged && slipping) {
        // the engine sits at its launch revs and the clutch passes its torque on
        s.rpm += (Math.max(launch, axleRpm) - s.rpm) * Math.min(1, h * 6);
        tDrive = thr > 0.05 ? fullTorque(s.rpm) * thr * G2 * dir : 0;
      } else {
        // free: the engine revs on its own, towards idle or the throttle's revs
        const target = CAR.idle + thr * 3000;
        s.rpm += (target - s.rpm) * Math.min(1, h * (thr > s.rpm / 4000 ? 3 : 1.5));
      }
      s.clutch = engaged ? (slipping ? 0.5 : 1) : 0;
      // the mean spin: drive less both tyres' pull, implicit in the tyres
      let wm = wMean + (h * (tDrive - (f2 + f3) * C.r)) / (inertia + h * (d2 + d3) * C.r);
      // the difference: each tyre against the other (the open differential)
      let wd = (s.w[2] - s.w[3]) / 2;
      wd = wd + (h * (-(f2 - f3) * C.r) / 2) / (C.Iw + (h * (d2 + d3) * C.r) / 2);
      // the differential's own friction (a worn one, as old ones are): it holds back the wheel that spins away from
      // its partner with a share of the drive. A truly open one lets the light inside wheel take all the power in a
      // slide, and no slide can then be held on the throttle (DRIVE.md 3.2)
      wd = towardZero(wd, (h * (C.diffPre + C.diffBias * Math.abs(tDrive))) / (2 * C.Iw));
      let w2 = wm + wd, w3 = wm - wd;
      // the drums and the handbrake on the rears
      const rb = brk * C.brakeT * (1 - C.brakeFront) * 0.5 + (hand ? C.handT * 0.5 : 0);
      const iEach = inertia / 2;
      w2 = towardZero(w2, (h * rb) / iEach);
      w3 = towardZero(w3, (h * rb) / iEach);
      s.w[2] = w2;
      s.w[3] = w3;
    }

    // ----- the tyres' forces at the new spin, into the body's frame -----
    let fx = 0, fy = 0, mz = 0;
    let slipMax = 0;
    for (let i = 0; i < 4; i++) {
      const vl = wv[i * 2], vs = wv[i * 2 + 1];
      const den = Math.max(Math.abs(vl), VMIN);
      kap[i] = (s.w[i] * C.r - vl) / den;
      tyre(kap[i], vs / den, fz[i], wsurf[i], tf);
      s.slip[i] = tf.s;
      s.alpha[i] = Math.atan2(vs, Math.max(Math.abs(vl), 0.5));
      if (tf.s > slipMax) slipMax = tf.s;
      const d = i < 2 ? s.delta : 0;
      const cd = Math.cos(d), sd = Math.sin(d);
      let bx = tf.fl * cd - tf.fs * sd;
      let bz = tf.fl * sd + tf.fs * cd;
      // the snow's drag and the rolling, against the wheel's own way through the snow
      const [px, pz] = WHEELS[i];
      const vx = s.u - s.r * pz, vz = s.v + s.r * px;
      const vw = Math.hypot(vx, vz);
      if (vw > 0.01) {
        const sf = wsurf[i];
        const resist = fz[i] * (sf.roll + sf.plough * vw * vw) + sf.drag * G * C.m * 0.25;
        const k = (resist * Math.min(1, vw / 0.4)) / vw;
        bx -= vx * k;
        bz -= vz * k;
      }
      fx += bx;
      fy += bz;
      mz += px * bz - pz * bx;
    }
    s.spin = Math.max(0, (kap[2] + kap[3]) / 2);
    s.locked = (s.w[0] === 0 && Math.abs(wv[0]) > 1 ? 1 : 0) + (s.w[1] === 0 && Math.abs(wv[2]) > 1 ? 1 : 0);
    s.slipMax = slipMax;

    // the air
    if (spd > 0.01) {
      const q = 0.5 * C.rho * C.cda * spd;
      fx -= q * s.u;
      fy -= q * s.v;
    }
    // the road's slope: gravity along and across the car
    if (world && world.slope) {
      world.slope(s.x, s.z, SLOPE);
      const gx = -C.m * G * SLOPE[0], gz = -C.m * G * SLOPE[1];
      fx += gx * cps + gz * sps;
      fy += -gx * sps + gz * cps;
    }

    // ----- the body moves -----
    const axb = fx / C.m, ayb = fy / C.m;
    s.u += h * (axb + s.r * s.v);
    s.v += h * (ayb - s.r * s.u);
    s.r += (h * mz) / C.Iz;
    // the springs: the loads follow the forces with a little lag
    const kl = Math.min(1, h / C.lag);
    s.ax += (axb - s.ax) * kl;
    s.ay += (ayb - s.ay) * kl;
    // standing still on its brakes, or barely creeping, the car stays put
    if (spd < 0.15 && thr < 0.05 && (brk > 0.1 || hand)) {
      s.u *= 0.8;
      s.v *= 0.8;
      s.r *= 0.8;
    }
    s.psi += h * s.r;
    const c2 = Math.cos(s.psi), s2 = Math.sin(s.psi);
    s.x += h * (s.u * c2 - s.v * s2);
    s.z += h * (s.u * s2 + s.v * c2);
    for (let i = 0; i < 4; i++) s.ang[i] += s.w[i] * h;

    if (world && world.probe) collide(s, world);
  }

  function towardZero(w, dw) {
    if (w > 0) return Math.max(0, w - dw);
    if (w < 0) return Math.min(0, w + dw);
    return 0;
  }

  // ----- hitting things (3.3) -----
  // The body's outline as eight points; each is asked whether it is in something. A soft bank swallows the speed into
  // it and some of the speed along it; a hard thing gives an impulse with little bounce.
  const OUTLINE = [];
  for (const [fx, fz] of [[0.5, 0.46], [0.5, -0.46], [-0.5, 0.46], [-0.5, -0.46], [0.5, 0], [-0.5, 0], [0.12, 0.5], [0.12, -0.5], [-0.22, 0.5], [-0.22, -0.5]]) OUTLINE.push([fx * CAR.len - 0.35, fz * CAR.wid]);
  const hit = { d: 0, nx: 0, nz: 0, hard: false };
  function collide(s, world) {
    const cps = Math.cos(s.psi), sps = Math.sin(s.psi);
    let worst = null;
    for (const [px, pz] of OUTLINE) {
      const wx = s.x + px * cps - pz * sps;
      const wz = s.z + px * sps + pz * cps;
      const p = world.probe(wx, wz, hit);
      if (!p || p.d >= 0) continue;
      if (!worst || p.d < worst.d) worst = { d: p.d, nx: p.nx, nz: p.nz, hard: p.hard, px, pz, kind: p.kind };
    }
    if (!worst) return;
    impact(s, worst);
  }

  /**
   * Push the car out of what it is in, and take the speed it hit with. c: { d (< 0, how deep), nx, nz (out of it, in
   * the world), hard, px, pz (the point of the body) }.
   */
  function impact(s, c) {
    const cps = Math.cos(s.psi), sps = Math.sin(s.psi);
    // out of it
    s.x -= c.nx * c.d;
    s.z -= c.nz * c.d;
    // the point's velocity in the world
    const vbx = s.u - s.r * c.pz, vbz = s.v + s.r * c.px;
    const vx = vbx * cps - vbz * sps, vz = vbx * sps + vbz * cps;
    const vn = vx * c.nx + vz * c.nz; // < 0 into it
    if (vn >= 0) return;
    // the normal in the body's frame, and the lever about the centre of mass
    const nbx = c.nx * cps + c.nz * sps, nbz = -c.nx * sps + c.nz * cps;
    const rxn = c.px * nbz - c.pz * nbx;
    const inv = 1 / CAR.m + (rxn * rxn) / CAR.Iz;
    const e = c.hard ? 0.15 : 0;
    let j = (-(1 + e) * vn) / inv;
    s.u += (j * nbx) / CAR.m;
    s.v += (j * nbz) / CAR.m;
    s.r += (j * rxn) / CAR.Iz;
    // the speed along it: a bank takes a quarter of it, a wall some by friction
    const tbx = -nbz, tbz = nbx;
    const vt = vbx * tbx + vbz * tbz;
    const lose = c.hard ? Math.min(Math.abs(vt) * 0.25, (0.35 * j) / CAR.m) : Math.abs(vt) * 0.25 * Math.min(1, -vn / 4);
    const dv = -Math.sign(vt) * lose;
    s.u += dv * tbx;
    s.v += dv * tbz;
    // a brush (under 0.5 m/s into it) is pushed out of but is not a knock
    if (-vn > 0.5) {
      s.hits++;
      s.lastHit = { speed: -vn, hard: !!c.hard, kind: c.kind, t: s.t };
    }
    // into a bank hard and square: stuck for a moment, wheels spinning (3.3)
    if (!c.hard && -vn > 50 / 3.6) s.stuck = 1.5;
  }

  /** A copy (the scripted driver tries things on copies). Arrays are copied too. */
  function clone(s, into) {
    const c = Object.assign(into || {}, s);
    c.w = s.w.slice();
    c.ang = s.ang.slice();
    c.surf = s.surf.slice();
    c.slip = s.slip.slice();
    c.kap = s.kap.slice();
    c.alpha = s.alpha.slice();
    c.fz = s.fz.slice();
    return c;
  }

  /** Put the car somewhere, standing, facing psi (the reset of 3.3). */
  function place(s, x, z, psi) {
    s.x = x;
    s.z = z;
    s.psi = psi;
    s.u = s.v = s.r = 0;
    s.delta = 0;
    s.ax = s.ay = 0;
    s.gear = 1;
    s.shift = 0;
    s.stuck = 0;
    for (let i = 0; i < 4; i++) s.w[i] = 0;
    s.roll = s.pitch = 0;
  }

  /** The wheels' places in the world, for the picture: [[x, z], ...] front left, front right, rear left, rear right. */
  function wheelsAt(s, out = [[0, 0], [0, 0], [0, 0], [0, 0]]) {
    const cps = Math.cos(s.psi), sps = Math.sin(s.psi);
    for (let i = 0; i < 4; i++) {
      const [px, pz] = WHEELS[i];
      out[i][0] = s.x + px * cps - pz * sps;
      out[i][1] = s.z + px * sps + pz * cps;
    }
    return out;
  }

  const api = { G, DT, RAD, CAR, SURF, WHEELS, OUTLINE, create, step, impact, clone, place, wheelsAt, ratio, fullTorque, engineTorque, curve, clamp, sstep };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof window !== 'undefined' ? window : globalThis).DrivePhysics = api;
})();
