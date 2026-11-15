// A small 3D cartridge viewer for the forge preview: the same cartridge model as the shelf, on its
// own canvas. Drag to turn it, hover to tilt it, or press Flip to see the back.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Cartridge, CART } from './cartridge.js';

const FOV = 30;
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);

export class CartViewer {
  /**
   * `game` is a shelf-style game object ({ slug, title, genre, shell, colors, labelStyle, label ... }).
   * `fit` is how many cartridge heights fit in the canvas: lower means a bigger cartridge.
   */
  constructor(host, game, { fit = 1.9 } = {}) {
    this.host = host;
    this.fit = fit;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'f-viewer-canvas';
    host.append(this.canvas);

    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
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
    const key = new THREE.DirectionalLight('#fff0da', 2.3);
    key.position.set(-3, 5, 7);
    const fill = new THREE.DirectionalLight('#9bd0ff', 0.6);
    fill.position.set(5, -1, 4);
    const accentA = new THREE.PointLight(game.colors?.[0] || '#ff3d7f', 40, 0, 2);
    accentA.position.set(-3.6, 1.4, 2.6);
    const accentB = new THREE.PointLight(game.colors?.[1] || '#ffb238', 40, 0, 2);
    accentB.position.set(3.6, -1.2, 2.8);
    scene.add(key, fill, accentA, accentB, new THREE.AmbientLight('#ffffff', 0.25));
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 60);

    this.cart = new Cartridge(game, { anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
    this.cart.ensureFront();
    this.cart.ensureBack();
    this.cart.setDim(1);
    this.cart.shadowMat.opacity = 0.5;
    scene.add(this.cart.group);

    this.yaw = { x: 0, v: 0, target: 0 };
    this.pitch = { x: 0, target: 0 };
    this.flipped = false;
    this.drag = null;
    this.intro = 0;
    this.time = 0;
    this.last = 0;
    this.raf = 0;
    this.dead = false;

    this.bind();
    this.resize();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  bind() {
    const c = this.canvas;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, yaw: this.yaw.target };
      c.setPointerCapture?.(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      this.pitch.target = ((e.clientY - r.top) / r.height - 0.5) * 0.5;
      if (this.drag) this.yaw.target = this.drag.yaw + ((e.clientX - this.drag.x) / r.width) * Math.PI * 1.4;
    });
    const end = () => {
      if (!this.drag) return;
      this.drag = null;
      // settle on the front or the back, whichever is nearer
      this.yaw.target = Math.round(this.yaw.target / Math.PI) * Math.PI;
      this.flipped = Math.round(this.yaw.target / Math.PI) % 2 !== 0;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => (this.pitch.target = 0));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.host);
  }

  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.dist = Math.max((CART.H * this.fit) / (2 * TAN), (CART.W * this.fit * 0.674) / (2 * TAN * aspect));
    this.camera.position.set(0, 0.1, this.dist);
    this.camera.lookAt(0, -0.05, 0);
    this.camera.updateProjectionMatrix();
  }

  setLabel(url) {
    this.cart.game.labelStyle = 'art'; // artwork gets the title and info printed on top
    this.cart.setLabel(url);
  }

  flip() {
    this.flipped = !this.flipped;
    this.yaw.target = this.flipped ? Math.PI : 0;
    this.yaw.target += Math.round((this.yaw.x - this.yaw.target) / (Math.PI * 2)) * Math.PI * 2;
    return this.flipped;
  }

  /** A little hop, e.g. when new artwork arrives. */
  pop() {
    this.cart.pop.v += 7;
  }

  frame(now) {
    if (this.dead) return;
    this.raf = requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.time += dt;
    const k = Math.min(1, dt * 9);
    const sway = !this.drag && !this.flipped ? Math.sin(this.time * 0.7) * 0.28 : 0;
    this.yaw.x += (this.yaw.target + sway - this.yaw.x) * k;
    this.pitch.x += (this.pitch.target - this.pitch.x) * k;
    this.intro = Math.min(1, this.intro + dt * 2.2);
    const rise = 1 - (1 - this.intro) ** 3;
    const pop = this.cart.pop;
    pop.v += (-pop.x * 220 - pop.v * 14) * dt;
    pop.x += pop.v * dt;

    const g = this.cart.group;
    g.position.y = (1 - rise) * -1.6 + Math.sin(this.time * 1.5) * 0.03;
    g.scale.setScalar((0.9 + rise * 0.1) * (1 + pop.x * 0.05));
    this.cart.pivot.rotation.set(this.pitch.x * 0.4, this.yaw.x, 0);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    // only what this viewer created: the geometry and shared materials belong to the shelf too
    this.cart._front?.dispose();
    this.cart._back?.dispose();
    this.cart.labelMat.dispose();
    this.cart.backMat.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
