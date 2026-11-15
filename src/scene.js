import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Cartridge, CART, tickShine } from './cartridge.js';

const FOV = 30;
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);

// Carousel layout: how far the first neighbour sits from the centre cart,
// and how far each further cart is from the one before it.
const SIDE_X = 2.4;
const STEP_X = 1.72;
const SIDE_Z = 1.2;
const STEP_Z = 0.3;
const SIDE_ROT = 0.6;
const VISIBLE = 4.4;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;

/** Damped spring, integrated in small fixed steps so it stays stable. */
function spring(s, target, k, c, dt) {
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.v += ((target - s.x) * k - s.v * c) * h;
    s.x += s.v * h;
  }
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Stage {
  constructor(canvas, games, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.games = games;
    this.n = games.length;
    this.reduced = reducedMotion;
    this.wrap = this.n >= 5; // endless roll once there are enough carts to hide the seam

    // A phone or tablet: its screen is dense enough that edges look smooth without anti-aliasing
    // (which costs a lot at 2x or 3x), and it should not push the GPU harder than it must.
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.coarse = coarse;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !(coarse && (window.devicePixelRatio || 1) >= 2),
      alpha: true,
      powerPreference: coarse ? 'default' : 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80);

    // lighting: warm key, cool fill, and two accent lights tinted by the selected game
    const key = new THREE.DirectionalLight('#fff0da', 2.3);
    key.position.set(-3, 5, 7);
    const fill = new THREE.DirectionalLight('#9bd0ff', 0.6);
    fill.position.set(5, -1, 4);
    this.accentA = new THREE.PointLight('#ff3d7f', 55, 0, 2);
    this.accentA.position.set(-4.2, 1.6, 2.6);
    this.accentB = new THREE.PointLight('#ffb238', 55, 0, 2);
    this.accentB.position.set(4.2, -1.3, 2.8);
    this.accentTargetA = new THREE.Color('#ff3d7f');
    this.accentTargetB = new THREE.Color('#ffb238');
    scene.add(key, fill, this.accentA, this.accentB, new THREE.AmbientLight('#ffffff', 0.22));

    // cartridges
    const anisotropy = Math.min(coarse ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
    this.carts = games.map((game) => new Cartridge(game, { anisotropy }));
    this.hitList = this.carts.map((c) => c.hit);
    this.root = new THREE.Group();
    for (const cart of this.carts) this.root.add(cart.group);
    scene.add(this.root);

    // floating dust in the light
    this.dust = null;
    if (!reducedMotion) {
      const N = coarse ? 70 : 160;
      const pos = new Float32Array(N * 3);
      this.dustSeed = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 22;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 11;
        pos[i * 3 + 2] = -7 + Math.random() * 11;
        this.dustSeed[i * 2] = Math.random() * Math.PI * 2;
        this.dustSeed[i * 2 + 1] = 0.04 + Math.random() * 0.1;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        map: dotTexture(),
        size: 0.075,
        color: '#ffe3b0',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.dust = new THREE.Points(geo, mat);
      this.dust.frustumCulled = false;
      scene.add(this.dust);
    }

    // animation state
    this.pos = { x: 0, v: 0 };
    this.target = 0;
    this.dragging = false;
    this.dragStart = 0;
    this.lean = 0;
    this.pointer = { x: 0, y: 0, active: false };
    this.tiltX = { x: 0, v: 0 };
    this.tiltY = { x: 0, v: 0 };
    this.launch = { x: 0, v: 0, target: 0 };
    this.intro = { x: reducedMotion ? 0 : 1, v: 0 }; // carts rise into view on load
    this.press = { x: 0, v: 0, target: 0 };
    this.hoverIndex = -1;
    this.dropY = -1.6;
    this.time = 0;
    this.last = 0;
    this.paused = false;
    this.onSelect = null;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.resize();
  }

  // ---------- selection ----------

  get index() {
    return mod(this.target, this.n);
  }

  get current() {
    return this.carts[this.index];
  }

  /** Signed distance (in carts) from the centre of the roll to cart i. */
  delta(i) {
    let d = i - this.pos.x;
    if (this.wrap) d = mod(d + this.n / 2, this.n) - this.n / 2;
    return d;
  }

  setTarget(t) {
    if (!this.wrap) {
      const c = clamp(t, 0, this.n - 1);
      if (c !== t && !this.dragging) this.pos.v += (t > c ? 1 : -1) * 3.2; // bump against the end
      t = c;
    }
    if (t === this.target) return false;
    const dir = Math.sign(t - this.target);
    const prev = this.current;
    this.target = t;
    prev.flip.target = Math.round(prev.flip.target / (Math.PI * 2)) * Math.PI * 2;
    this.current.pop.v += 5;
    this.onSelect?.(this.index, dir);
    return true;
  }

  step(dir) {
    return this.setTarget(this.target + dir);
  }

  select(i, instant = false) {
    i = clamp(i, 0, this.n - 1);
    let t = i;
    if (this.wrap) {
      const diff = mod(i - this.index + this.n / 2, this.n) - this.n / 2;
      t = this.target + diff;
    }
    const changed = this.setTarget(t);
    if (instant) {
      this.pos.x = this.target;
      this.pos.v = 0;
    }
    return changed;
  }

  /**
   * Make the first frame cheap. Lay the carts out where they will start, build the labels that are
   * in view, upload their textures and compile the shaders, so none of that happens in the middle
   * of the opening animation. Call it before the shelf is shown.
   */
  async prepare() {
    this.update(0.0001);
    for (const cart of this.carts) if (cart._front) this.renderer.initTexture(cart._front);
    try {
      const compiled = this.renderer.compileAsync(this.scene, this.camera);
      await Promise.race([compiled, new Promise((r) => setTimeout(r, 2000))]);
    } catch {
      /* compiling on the first frame instead is fine */
    }
  }

  flip() {
    const cart = this.current;
    cart.ensureBack();
    cart.flip.target += Math.PI;
    return cart.showingBack;
  }

  /** "Nope" wobble, e.g. for a game that isn't playable yet. */
  deny() {
    this.current.kick.v += 10;
  }

  /** Every cart does a full spin. */
  spinAll() {
    this.carts.forEach((cart, i) => {
      cart.flip.target += Math.PI * 2;
      cart.kick.v += (i % 2 ? 1 : -1) * 4;
    });
  }

  setLaunch(on) {
    this.launch.target = on ? 1 : 0;
    if (on) {
      const cart = this.current;
      cart.flip.target = Math.round(cart.flip.target / (Math.PI * 2)) * Math.PI * 2;
    }
  }

  setPress(on) {
    this.press.target = on ? 1 : 0;
  }

  setHover(i) {
    this.hoverIndex = i;
  }

  setPointer(x, y, active = true) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = active;
  }

  setAccent(c1, c2) {
    this.accentTargetA.set(c1);
    this.accentTargetB.set(c2);
  }

  // ---------- dragging ----------

  beginDrag() {
    this.dragging = true;
    this.dragStart = this.pos.x;
    this.pos.v = 0;
  }

  dragBy(items) {
    let x = this.dragStart + items;
    if (!this.wrap) {
      const max = this.n - 1;
      if (x < 0) x *= 0.35;
      else if (x > max) x = max + (x - max) * 0.35;
    }
    this.pos.x = x;
    this.setTarget(Math.round(x));
  }

  endDrag(velocity) {
    this.dragging = false;
    this.pos.v = clamp(velocity, -14, 14);
    this.setTarget(Math.round(this.pos.x + this.pos.v * 0.16));
  }

  // ---------- geometry helpers ----------

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Far enough that the centre cart fits narrow (portrait) screens.
    // On a tall, narrow screen the centre cartridge takes about two thirds of the width, with a
    // peek of its neighbours so it is clear that you can swipe.
    this.dist = Math.max(8.7, (aspect < 0.8 ? 3.4 : 3.8) / (2 * TAN * aspect));
    this.visH = 2 * this.dist * TAN;
    this.visW = this.visH * aspect;
    this.anchor = aspect < 0.8 ? 0.36 : 0.4; // where the roll sits, as a fraction from the top
    this.camY = (this.anchor - 0.5) * this.visH;
    this.camera.updateProjectionMatrix();
  }

  /** Pixels of drag that equal one step of the roll. */
  itemPx() {
    return (SIDE_X / this.visW) * this.width;
  }

  /** On-screen width of the centre cartridge, in CSS pixels. */
  cartPx() {
    return (CART.W / this.visW) * this.width;
  }

  /** World-space y (on the cart plane) for a CSS pixel y. */
  screenYToWorld(py) {
    return this.camY + (0.5 - py / this.height) * this.visH;
  }

  /** Where the centre of an inserted cart should end up. */
  setDropTarget(worldY) {
    this.dropY = worldY;
  }

  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    for (const hit of this.raycaster.intersectObjects(this.hitList, false)) {
      const cart = hit.object.userData.cart;
      if (cart.group.visible) return this.carts.indexOf(cart);
    }
    return -1;
  }

  // ---------- frame ----------

  frame(now) {
    const dt = clamp((now - this.last) / 1000 || 0.016, 0.001, 0.05);
    this.last = now;
    if (this.paused) return;
    this.time += dt;
    tickShine(this.time);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    const t = this.time;

    if (!this.dragging) spring(this.pos, this.target, 150, 19, dt);
    const vel = this.dragging ? 0 : this.pos.v;
    this.lean += (clamp(-vel * 0.035, -0.26, 0.26) - this.lean) * Math.min(1, dt * 10);

    // The centre cart looks toward the pointer; with no pointer it sways gently.
    let px = 0;
    let py = 0;
    if (this.pointer.active) {
      px = this.pointer.x;
      py = this.pointer.y;
    } else if (!this.reduced) {
      px = Math.sin(t * 0.55) * 0.4;
      py = Math.cos(t * 0.4) * 0.28;
    }
    spring(this.tiltY, px, 55, 11, dt);
    spring(this.tiltX, py, 55, 11, dt);
    spring(this.launch, this.launch.target, 95, 12.5, dt);
    spring(this.press, this.press.target, 420, 30, dt);
    spring(this.intro, 0, 46, 9.5, dt);
    this.root.position.y = -this.intro.x * 3.4;
    const L = clamp(this.launch.x, -0.25, 1.25);

    const sel = this.index;
    for (let i = 0; i < this.n; i++) {
      const cart = this.carts[i];
      const d = this.delta(i);
      const a = Math.abs(d);
      const edge = this.wrap ? clamp((this.n / 2 - a) / 0.5, 0, 1) : 1;
      const fade = smooth(Math.min(edge, clamp((VISIBLE - a) / 0.8, 0, 1)));

      spring(cart.flip, cart.flip.target, 70, 11.5, dt);
      spring(cart.kick, 0, 260, 9, dt);
      spring(cart.pop, 0, 220, 14, dt);
      spring(cart.hover, i === this.hoverIndex && !this.dragging ? 1 : 0, 180, 22, dt);

      if (fade <= 0.001) {
        cart.group.visible = false;
        continue;
      }
      cart.group.visible = true;
      cart.ensureFront();

      const s = Math.sign(d);
      const near = Math.min(a, 1);
      const e = smooth(near);
      const extra = Math.max(a - 1, 0);
      const w = 1 - near; // 1 at the centre, 0 from the first neighbour outwards
      const isSel = i === sel;
      const selL = isSel ? L : 0;
      const away = isSel ? 0 : clamp(L, 0, 1); // the others step back during launch

      const bob = this.reduced ? 0 : Math.sin(t * 1.5 + i * 1.7) * 0.03 * (0.4 + w * 0.6) * (1 - clamp(selL, 0, 1));
      cart.group.position.set(
        s * (near * SIDE_X + extra * STEP_X) * (1 + away * 0.22),
        bob + selL * this.dropY,
        -e * SIDE_Z - extra * STEP_Z - away * 1.4,
      );

      const scale =
        (1 - e * 0.1 - extra * 0.03) *
        fade *
        (1 + cart.pop.x * 0.05 + cart.hover.x * 0.035 - (isSel ? this.press.x * 0.05 : 0));
      cart.group.scale.setScalar(Math.max(scale, 0.0001));
      cart.group.rotation.set(0, -s * e * SIDE_ROT, this.lean * (0.45 + 0.55 * near));

      const live = w * (1 - clamp(selL, 0, 1));
      cart.pivot.rotation.set(
        this.tiltX.x * 0.2 * live,
        this.tiltY.x * 0.32 * live + cart.flip.x,
        cart.kick.x * 0.1,
      );

      cart.setDim((1 - e * 0.42 - Math.min(extra, 2) * 0.1) * (1 - away * 0.55));
      cart.shadowMat.opacity = 0.5 * fade * (1 - clamp(selL, 0, 1)) * (1 - away * 0.6);
    }

    // accent lights ease toward the selected game's colours
    const k = Math.min(1, dt * 4);
    this.accentA.color.lerp(this.accentTargetA, k);
    this.accentB.color.lerp(this.accentTargetB, k);

    // camera drifts a little with the pointer for depth
    const cam = this.camera;
    cam.position.set(this.tiltY.x * 0.32, this.camY - this.tiltX.x * 0.16, this.dist);
    cam.lookAt(this.tiltY.x * 0.06, this.camY, 0);

    if (this.dust) {
      const p = this.dust.geometry.attributes.position;
      const arr = p.array;
      for (let i = 0; i < p.count; i++) {
        const phase = this.dustSeed[i * 2];
        const speed = this.dustSeed[i * 2 + 1];
        arr[i * 3] += Math.sin(t * 0.3 + phase) * 0.0016;
        arr[i * 3 + 1] += speed * dt;
        if (arr[i * 3 + 1] > 5.5) arr[i * 3 + 1] = -5.5;
      }
      p.needsUpdate = true;
    }
  }
}
