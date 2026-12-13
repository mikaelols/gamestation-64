// Vikersund GP mods: the court's limousine on snow and ice. See vikersund-gp/DRIVE.md, section 3.
//
// A rigid body with four wheels: it moves in the road's plane (along, across, yaw) and rides on its springs (heave,
// pitch, roll). Each wheel has its own spring, damper and bump stop, its own patch of road under it (with the road's
// bumps), its own load (what its spring carries: the dive, the squat and the lean move it) and its own spin; each
// tyre has one force curve for slip angle and slip ratio together (a friction circle), so driving or braking force
// uses up cornering force. The rear axle is driven through a limited-slip differential by a straight-eight and three
// gears, shifted by the game. Nothing is scripted: the slides, the wheelspin, the handbrake turn, the dive on the
// brakes and the car going light over a bump come out of these forces.
//
// It is tuned as an open-road racer, not as a 1939 saloon (the user, 2026-12-13: "more like a normal racing game"):
// far more grip, power and brake than the car of the first plan, quick steering, and three helps that are the game's
// hand on the car and are named as such: the steering never turns the front wheels past their grip (the limiter),
// opposite lock is added in a slide, and a slide past about 28° is caught by a yaw moment (the catch).
//
// Pure numbers: no DOM, no three.js, no vgp, no Math.random, a fixed step. 1 unit is 1 metre; the road's plane is x, z
// with +y up; a car at heading psi faces (cos psi, sin psi) and its right is (−sin psi, cos psi), so psi grows as the
// car turns right. Loadable in Node (module.exports) for vikersund-gp/drive/check.mjs.
//
//   const s = DrivePhysics.create({ x, z, psi, speed });
//   DrivePhysics.step(s, { steer, throttle, brake, handbrake, hands, help, tc, abs }, world);   // one step of DT
//
// steer −1 (left) to 1 (right) is where the hands want the wheel, as a share of the lock for the speed; `wheel` (rad)
// asks for an angle of the front wheels outright (the scripted driver); `hands: false` means nobody holds it (the
// keys are let go), and the tyres' pull turns it towards the slide. `help` 0..1 is the game's hand: the opposite lock
// it adds in a slide and the strength of the catch (3.5); `tc` eases the throttle in wheelspin (true, or how far past
// the grip's peak the wheels may spin: 1.5 leaves a power slide) and `abs` pumps the brakes when a wheel locks. `world` is optional:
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

  // The car (3.1): the court's A-1 in looks, an open-road racer underneath, with three aboard.
  const CAR = {
    m: 2000,
    L: 3.35, // wheelbase
    track: 1.5,
    front: 0.53, // share of the weight on the front axle
    hcg: 0.58,
    Iz: 3400, // yaw
    Ix: 620, // roll, the sprung body
    Iy: 2900, // pitch
    len: 5.45,
    wid: 1.95,
    r: 0.37, // wheel radius
    Iw: 1.6, // one wheel and its tyre
    Ie: 0.2, // the engine and its flywheel
    gears: [2.6, 1.55, 1.0],
    rev: 2.6,
    final: 3.9,
    idle: 700,
    redline: 5200,
    up: 4900, // the game shifts up when the road's speed would turn the engine this fast (rpm)
    down: 2100, // and down here
    kick: 0.86, // with the throttle down it shifts down while the lower gear stays under this share of `up`
    shiftT: 0.12,
    brakeT: 9000, // Nm on the four brakes together at full pedal
    brakeFront: 0.72, // (the fronts must lock first: at 1 g the rears carry a third)
    handT: 7000, // Nm on the rear pair from the handbrake: it locks them on anything
    diffBias: 0.45, // the differential's friction, as a share of the drive
    diffPre: 60, // Nm, and a little always
    steerMax: 48 * RAD, // a great deal of lock: a slide can be caught as long as the fronts can still point along it
    steerSlow: 200 * RAD, // the wheels turn at this rate at a walk
    steerFast: 70 * RAD, // and at this at 100 km/h
    steerOver: 1.2, // the limiter: the fronts are turned no further past where they roll than this, of the grip's peak
    steerG: 11.5, // m/s²: the lock for the speed is what this cornering asks, and the peak's angle
    cda: 1.6,
    rho: 1.25,
    spinFall: 0.24, // what a locked or wildly spinning wheel loses of its grip, on top of the 12 % of any slide
    loadSens: 0.15, // a tyre with more load grips a little less for each newton of it
    lag: 0.09, // s: the felt accelerations (the passenger, the camera)
    // the springs (3.1): a soft, heavy car, 1.4 Hz at the front, 1.5 at the rear, damped to about 0.4
    kF: 41000, // N/m at each front wheel
    kR: 42000,
    cF: 3400, // Ns/m
    cR: 3300,
    cMax: 5200, // N: a damper blows off past this
    arbF: 18000, // N per metre of difference between the two sides: the front's roll bar (the car pushes)
    arbR: 2000,
    travel: 0.1, // m of bump travel past standing, then the stop
    kStop: 240000,
    tyreT: 0.025, // s: the tyre rounds the road's edges off
    // the catch (3.5): a slide past catch0 is pulled back, fully from catch1; rad, 1/s², 1/s, Nm
    catch0: 28 * RAD,
    catch1: 55 * RAD,
    catchHand0: 46 * RAD, // on the handbrake the slide is the player's own: the hand comes in only out here
    catchHand1: 68 * RAD,
    catchK: 8,
    catchD: 9,
    catchMax: 18000,
    tcTurn: 1, // in a corner the rear wheels may spin this share of what they may on a straight
    tcRein: 0.3, // how much of the wheelspin the throttle help takes back as a slide grows to the catch's edge
    swing: 65 * RAD, // rad/s: a slide's angle grows no faster than this under the game's hand (a handbrake turn swings, it does not snap)
    swingD: 22,
  };
  // distances from the centre of mass to the axles
  CAR.a = CAR.L * (1 - CAR.front);
  CAR.b = CAR.L * CAR.front;
  // how far each spring is pressed when the car stands
  CAR.x0F = (CAR.m * G * CAR.front) / 2 / CAR.kF;
  CAR.x0R = (CAR.m * G * (1 - CAR.front)) / 2 / CAR.kR;

  // What the wheels stand on (3.4). mu: peak grip; ap: the slip angle of the peak (deg); kp: the slip ratio of the
  // peak; roll: rolling resistance per unit load; plough: the snow's drag, per unit load per (m/s)²; drag: a further
  // steady drag in g (loose snow); rattle: how rough it sounds and shakes; rough: the height of its bumps, m; wave:
  // their length, as radians per metre.
  const SURF = {
    packed: { id: 'packed', mu: 1.05, ap: 7.5, kp: 0.11, roll: 0.014, plough: 0.5e-4, drag: 0, rattle: 0.15, rough: 0.011, wave: 0.8 },
    loose: { id: 'loose', mu: 0.75, ap: 9, kp: 0.15, roll: 0.025, plough: 0.9e-4, drag: 0.05, rattle: 0.3, rough: 0.026, wave: 1.1 },
    sand: { id: 'sand', mu: 1.2, ap: 6, kp: 0.1, roll: 0.02, plough: 0.55e-4, drag: 0, rattle: 0.25, rough: 0.008, wave: 0.9 },
    ice: { id: 'ice', mu: 0.32, ap: 9, kp: 0.09, roll: 0.012, plough: 0.1e-4, drag: 0, rattle: 0, rough: 0.002, wave: 0.6 },
    rail: { id: 'rail', mu: 0.55, ap: 7, kp: 0.1, roll: 0.016, plough: 0.4e-4, drag: 0, rattle: 0.6, rough: 0.016, wave: 0.8 },
    cobbles: { id: 'cobbles', mu: 0.96, ap: 7, kp: 0.11, roll: 0.02, plough: 0.45e-4, drag: 0, rattle: 1, rough: 0.012, wave: 2.6 },
    bare: { id: 'bare', mu: 1.25, ap: 6, kp: 0.1, roll: 0.013, plough: 0, drag: 0, rattle: 0.1, rough: 0.004, wave: 0.7 },
  };

  /** The road's bumps under a wheel, m: the same at the same place every time, by what the road is made of. */
  function roughAt(sf, x, z) {
    const a = sf.rough;
    if (!a) return 0;
    const w = sf.wave;
    // long swells the body floats on, the bumps themselves, and a ripple
    return a * (1.5 * Math.sin(x * 0.31 + z * 0.17) * Math.sin(z * 0.29 - x * 0.11) + Math.sin(x * w + z * w * 0.37) * Math.sin(z * w * 0.81 - x * w * 0.26) + 0.45 * Math.sin(x * w * 2.7 - z * w * 2.1 + 1.3));
  }

  // The tyre's curve, one for both slips (3.2): s is the combined slip in units of the peak's. It rises to the peak at
  // 1, falls gently to 88 % at the slip of a 30° slide and stays there (a slide keeps its speed and can be held); a
  // wheel that is locked, or spinning many times faster than the road, polishes the snow and lets go further.
  function curve(s, ap) {
    if (s <= 1) return Math.sin(s * Math.PI * 0.5);
    const s30 = Math.tan(30 * RAD) / Math.tan(ap * RAD);
    const f = 1 - 0.12 * sstep(1, s30, s);
    return s <= s30 + 1 ? f : f - CAR.spinFall * sstep(s30 + 1, s30 + 9, s);
  }

  /** The torque of the engine at full throttle, Nm (about 300 hp at 4,400 rpm). */
  function fullTorque(rpm) {
    if (rpm < 1400) return 380 + (140 * Math.max(0, rpm - 600)) / 800;
    if (rpm < 3400) return 520;
    if (rpm < 4400) return 520 - (40 * (rpm - 3400)) / 1000;
    if (rpm < CAR.redline) return 480 - (80 * (rpm - 4400)) / 800;
    return Math.max(0, 400 - (rpm - CAR.redline) * 3); // the governor
  }
  /** At a given throttle: what it pulls, less what it drags when it is closed. */
  function engineTorque(rpm, thr) {
    const drag = 30 + rpm * 0.016;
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
      align: 0, // where they would point to roll freely
      lock: 0, // the lock for the speed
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
      // the body on its springs: heave (m, + up from where it stands), pitch (rad, + nose down), roll (rad, + the
      // right side down: the outside of a left turn), and how fast each moves
      hz: 0,
      hzV: 0,
      pitch: 0,
      pitchV: 0,
      roll: 0,
      rollV: 0,
      susp: [0, 0, 0, 0], // each spring's travel from standing, m (+ pressed)
      zr: [0, 0, 0, 0], // the road's bump under each wheel, as the tyre feels it
      fxT: 0, // the tyres' forces on the body in the last step (they pitch and roll it)
      fyT: 0,
      air: 0, // how many wheels are off the ground
      betaV: 0, // how fast the slide's angle changes, rad/s
      handOff: 0.15, // s since the handbrake was let go, up to 0.15 (the catch waits for it)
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
    inp = inp || {};
    for (let k = 0; k < SUB; k++) sub(s, inp, world, h);
    s.t += DT;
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
      // the wheel that spins first (the inside one, light) decides; `tc` is how far past the peak it may spin
      // and in a corner, where the tyre is past its grip with the sideways slip already, a little spin is too much
      // (and with the game's hand on the car, less the further the slide has gone)
      const allow = (inp.tc === true ? 1 : +inp.tc || 1) * (1 - C.tcRein * clamp(inp.help || 0, 0, 1) * sstep(C.catch0, C.catch1 + 10 * RAD, Math.abs(s.beta)));
      let over = 0;
      for (let i = 2; i < 4; i++) over = Math.max(over, s.kap[i] / s.surf[i].kp - allow * (Math.abs(s.alpha[i]) > s.surf[i].ap * RAD * 0.6 ? C.tcTurn : 1.0));
      // (a car that stands, or goes backwards after a spin, keeps half its throttle to get going)
      s.tcCut = clamp((s.tcCut || 0) + (over > 0 ? h * 12 * over : -h * 6), 0, s.u < 3 ? 0.5 : 0.85);
      thr *= 1 - s.tcCut;
    }
    // brake help: each wheel's brake is held to what its tyre can take (see `ease` below)
    const abs = !!inp.abs && brk > 0;
    s.absCut = 0;
    s.thr = thr;
    s.brk = brk;
    const hand = !!inp.handbrake;

    // where the game's hand comes in on a slide (3.5): far out while the handbrake is held, and back in 0.15 s
    s.handOff = hand ? 0 : Math.min(0.15, s.handOff + h);
    const hq = s.handOff / 0.15;
    const c0 = C.catchHand0 + (C.catch0 - C.catchHand0) * hq, c1 = C.catchHand1 + (C.catch1 - C.catchHand1) * hq;

    // ----- steering -----
    const fwdSpd = Math.abs(s.u);
    const rate = C.steerSlow + (C.steerFast - C.steerSlow) * clamp(fwdSpd / 27.8, 0, 1);
    // where the front wheels would point to roll along their own path: no slip, the opposite lock a slide needs
    const vfx = s.u, vfz = s.v + s.r * C.a;
    const align = spd > 1.5 && s.u > 0 ? clamp(Math.atan2(vfz, vfx), -C.steerMax, C.steerMax) : 0;
    s.align = align;
    // the peak of the front tyres' grip on what they stand on, and the lock for the speed: what a hard corner asks
    const lim = (s.surf[0].ap + s.surf[1].ap) * 0.5 * RAD * C.steerOver + 0.5 * RAD;
    const lockV = Math.min(C.steerMax, lim + Math.atan((C.L * C.steerG) / Math.max(9, spd * spd)));
    s.lock = lockV;
    let want;
    if (inp.wheel != null) want = +inp.wheel || 0;
    else if (inp.hands === false) {
      // nobody holds the wheel: the castor and the tyres' pull turn it towards the slide
      want = align * 0.85;
    } else want = clamp(inp.steer || 0, -1, 1) * lockV;
    // the game's help (3.5): a share of the opposite lock the slide needs, as the slide grows
    const help = clamp(inp.help || 0, 0, 1);
    if (help > 0 && s.u > 2) {
      const slide = sstep(6 * RAD, 20 * RAD, Math.abs(s.beta));
      // only where the slide needs more lock (towards the slide) than the hands give
      const need = align - want;
      if (Math.sign(need) === Math.sign(s.beta) || Math.abs(s.beta) < 0.02) want += need * help * slide;
    }
    // the limiter (3.5): above a walk the fronts are never turned further past where they roll than their grip's
    // peak, so the wheel always answers and never scrubs
    if (s.u > 0 && inp.limit !== false) {
      // and in a slide the game's hand takes away the side that would turn the nose further in
      const k = help * sstep(c0, c1, Math.abs(s.beta));
      const w2 = clamp(want, align - lim * (s.beta > 0 ? 1 - k : 1), align + lim * (s.beta < 0 ? 1 - k : 1));
      want += (w2 - want) * sstep(2.5, 7, spd);
    }
    want = clamp(want, -C.steerMax, C.steerMax);
    // the wheel goes back to the middle (and into a slide) faster than it is turned in
    const back = Math.abs(want) < Math.abs(s.delta) || Math.sign(want) !== Math.sign(s.delta) ? 1.6 : 1;
    s.delta += clamp(want - s.delta, -rate * back * h, rate * back * h);

    // ----- what each wheel stands on, and what its spring carries -----
    const W = C.m * G;
    const fz = s.fz;
    let rattle = 0, fzSum = 0, mPitch = 0, mRoll = 0, air = 0;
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
      // the road under it (its bumps, and what the world adds: a hump, a rail), rounded off by the tyre
      const road = roughAt(sf, wx, wz) + (world && world.bump ? world.bump(wx, wz) : 0);
      const zr0 = s.zr[i];
      s.zr[i] += (road - zr0) * Math.min(1, h / C.tyreT);
      // the spring: how far it is pressed (the body down on it, or the road up under it) and how fast
      const front = i < 2;
      const x0 = front ? C.x0F : C.x0R;
      const x = x0 + s.zr[i] - (s.hz - s.pitch * px - s.roll * pz);
      const xv = (s.zr[i] - zr0) / h - (s.hzV - s.pitchV * px - s.rollV * pz);
      let f = (front ? C.kF : C.kR) * x + clamp((front ? C.cF : C.cR) * xv, -C.cMax, C.cMax);
      if (x - x0 > C.travel) f += C.kStop * (x - x0 - C.travel);
      fz[i] = f;
      s.susp[i] = x - x0;
    }
    // the roll bars: the side that is pressed more borrows from the other
    {
      const df = C.arbF * (s.susp[0] - s.susp[1]), dr = C.arbR * (s.susp[2] - s.susp[3]);
      fz[0] += df;
      fz[1] -= df;
      fz[2] += dr;
      fz[3] -= dr;
    }
    for (let i = 0; i < 4; i++) {
      if (fz[i] <= 0) {
        fz[i] = 0; // the wheel hangs: it is off the road
        air++;
      }
      fzSum += fz[i];
      mPitch -= fz[i] * WHEELS[i][0];
      mRoll -= fz[i] * WHEELS[i][1];
    }
    s.air = air;
    s.bump = rattle * Math.min(1, spd / 8);
    // the body on its springs: the tyres' forces act at the road, below the centre of mass, and tip it
    {
      s.hzV += ((fzSum - W) / C.m) * h;
      s.pitchV += ((mPitch - s.fxT * C.hcg) / C.Iy) * h;
      s.rollV += ((mRoll - s.fyT * C.hcg) / C.Ix) * h;
      s.hz += s.hzV * h;
      s.pitch += s.pitchV * h;
      s.roll += s.rollV * h;
    }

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
      const bt = brk * C.brakeT * C.brakeFront * 0.5;
      w = towardZero(w, (h * bt * ease(s, i, abs, bt)) / C.Iw);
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
        } else if (s.gear > 1 && axleRpm < C.up * 0.8) {
          // down when the engine has fallen off its pull, sooner on the brakes, and at once with the throttle down
          const lower = (roadRpm * C.gears[s.gear - 2]) / C.gears[s.gear - 1];
          if (roadRpm < C.down * (brk > 0.2 ? 1.25 : 1) || (thr > 0.85 && lower < C.up * C.kick)) {
            s.gear--;
            s.shift = C.shiftT * 0.7;
          }
        }
      }
      // the clutch: out while shifting and on the handbrake; slipping at a crawl, where the engine would stall
      const launch = 1500 + 1700 * thr;
      let engaged = s.shift === 0 && !hand && !(brk > 0.6 && s.gear > 0 && axleRpm < 1000);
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
        const target = CAR.idle + thr * 4000;
        s.rpm += (target - s.rpm) * Math.min(1, h * (thr > s.rpm / 5000 ? 4 : 2));
      }
      s.clutch = engaged ? (slipping ? 0.5 : 1) : 0;
      // the mean spin: drive less both tyres' pull, implicit in the tyres
      let wm = wMean + (h * (tDrive - (f2 + f3) * C.r)) / (inertia + h * (d2 + d3) * C.r);
      // the difference: each tyre against the other (the open differential)
      let wd = (s.w[2] - s.w[3]) / 2;
      wd = wd + (h * (-(f2 - f3) * C.r) / 2) / (C.Iw + (h * (d2 + d3) * C.r) / 2);
      // the differential's own friction: it holds back the wheel that spins away from its partner with a share of
      // the drive. A truly open one lets the light inside wheel take all the power in a slide, and no slide can then
      // be held on the throttle (DRIVE.md 3.2)
      wd = towardZero(wd, (h * (C.diffPre + C.diffBias * Math.abs(tDrive))) / (2 * C.Iw));
      let w2 = wm + wd, w3 = wm - wd;
      // the drums and the handbrake on the rears
      const rb = brk * C.brakeT * (1 - C.brakeFront) * 0.5, hb = hand ? C.handT * 0.5 : 0;
      const iEach = inertia / 2;
      w2 = towardZero(w2, (h * (rb * ease(s, 2, abs, rb) + hb)) / iEach);
      w3 = towardZero(w3, (h * (rb * ease(s, 3, abs, rb) + hb)) / iEach);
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

    // what tips the body on its springs in the next step
    s.fxT = fx;
    s.fyT = fy;

    // the catch (3.5): the game's hand. A slide past catch0 is pulled back towards it and its growth is damped, by a
    // yaw moment no larger than the tyres could give
    if (help > 0 && s.u > 3) {
      const b = s.beta, ab = Math.abs(b);
      const on = help * sstep(3, 8, spd) * Math.min(1, fzSum / W);
      const g8 = sstep(c0, c1, ab) * on;
      let a = 0;
      if (g8 > 0) {
        const grows = Math.sign(s.betaV) === Math.sign(b) ? s.betaV : s.betaV * 0.3;
        a = (C.catchK * (ab - c0) * Math.sign(b) + C.catchD * grows) * g8;
      }
      // and the slide's angle is kept from growing faster than `swing`, wherever it is
      if (Math.sign(s.betaV) === Math.sign(b) && Math.abs(s.betaV) > C.swing) a += C.swingD * (s.betaV - Math.sign(b) * C.swing) * on;
      mz += clamp(C.Iz * a, -C.catchMax * help, C.catchMax * help);
    }

    // ----- the body moves -----
    const axb = fx / C.m, ayb = fy / C.m;
    s.u += h * (axb + s.r * s.v);
    s.v += h * (ayb - s.r * s.u);
    s.r += (h * mz) / C.Iz;
    {
      const sp2 = Math.hypot(s.u, s.v);
      const b2 = sp2 > 1 ? Math.atan2(s.v, Math.abs(s.u)) : 0;
      s.betaV += ((b2 - s.beta) / h - s.betaV) * Math.min(1, h / 0.03);
    }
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

  /**
   * The brake help's hand on one wheel's brake: the share of `want` (Nm) that the tyre can take without passing the
   * peak of its grip, on what it stands on, with the load it carries, less what its cornering already uses.
   */
  function ease(s, i, abs, want) {
    if (!abs || want <= 0) return 1;
    const sf = s.surf[i];
    const mu = sf.mu * (1 - CAR.loadSens * (s.fz[i] / (CAR.m * G * 0.25) - 1));
    const sa = Math.min(1, Math.tan(Math.abs(s.alpha[i])) / Math.tan(sf.ap * RAD));
    const e = Math.min(1, (mu * s.fz[i] * CAR.r * 0.96 * Math.sqrt(Math.max(0.12, 1 - sa * sa))) / want);
    if (1 - e > s.absCut) s.absCut = 1 - e;
    return e;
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
    const e = c.hard ? 0.25 : 0.18; // a bank throws the car back onto the road a little
    let j = (-(1 + e) * vn) / inv;
    s.u += (j * nbx) / CAR.m;
    s.v += (j * nbz) / CAR.m;
    s.r += (j * rxn) / CAR.Iz;
    // the speed along it: a bank takes an eighth of it at most, a wall some by friction
    const tbx = -nbz, tbz = nbx;
    const vt = vbx * tbx + vbz * tbz;
    const lose = c.hard ? Math.min(Math.abs(vt) * 0.25, (0.3 * j) / CAR.m) : Math.abs(vt) * 0.12 * Math.min(1, -vn / 4);
    const dv = -Math.sign(vt) * lose;
    s.u += dv * tbx;
    s.v += dv * tbz;
    // a brush (under 0.5 m/s into it) is pushed out of but is not a knock
    if (-vn > 0.5) {
      s.hits++;
      s.lastHit = { speed: -vn, hard: !!c.hard, kind: c.kind, t: s.t };
    }
    // into a bank hard and square: stuck for a moment, wheels spinning (3.3)
    if (!c.hard && -vn > 70 / 3.6) s.stuck = 0.6;
    // and the body rocks on its springs from the blow
    s.rollV += clamp(-(j * nbz) / CAR.m, -6, 6) * 0.06;
    s.pitchV += clamp(-(j * nbx) / CAR.m, -6, 6) * 0.04;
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
    c.susp = s.susp.slice();
    c.zr = s.zr.slice();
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
    for (let i = 0; i < 4; i++) s.w[i] = s.zr[i] = s.susp[i] = 0;
    s.roll = s.pitch = s.hz = s.rollV = s.pitchV = s.hzV = 0;
    s.fxT = s.fyT = s.betaV = 0;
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

  const api = { G, DT, RAD, CAR, SURF, WHEELS, OUTLINE, roughAt, create, step, impact, clone, place, wheelsAt, ratio, fullTorque, engineTorque, curve, clamp, sstep };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (typeof window !== 'undefined' ? window : globalThis).DrivePhysics = api;
})();
