// The pixel-art splat renderer of Globe Courier ("Flight delivery game", src/splat) drawn inside Vikersund GP.
//
// Vikersund GP exists only as a built bundle, so this is an add-on: its own file, with its own copy of three.js,
// that finds the running game through `window.__game` (renderer, scene, camera) and draws the jumper as splats.
// It is loaded only when the page is opened with `?splat=1` (see index.html of the game).
//
// The jumper is not one model but 16 parts, each sampled from a mesh of the game's rig (jumper.ts) and drawn with that
// mesh's world matrix, all into ONE low-resolution picture so they hide each other correctly. The layer itself
// (SplatLayer) is used as it is: its `scene` is public, so the parts are simply added to it.
//
// URL switches (all optional):
//   splat=1            turn it on
//   splatmodel=jumper  jumper (default), or the spike's rigid models: crate, plane2
//   splatmode=overlay  paste over the finished frame instead of sitting in the scene with depth
//   splatpx=2          size of an art pixel in CSS pixels (default 2 for the jumper, 3 for crate / plane2)
//   splatsnap=0        do not snap the model's place to the art-pixel grid
//   splatlook=plain    no contour pass (cheaper)
//   splatedge=hard     contour pixels are there or not, instead of blended
//   splatgap=1         jumper: distance between discs on the body, in centimetres (smaller = more splats)
//   splatcells=0       jumper: draw the body with the renderer's plain overlapping discs (shows as circles)
//   splatsize=1.8      crate / plane2: the model's longest side, in metres
//   splatyaw=0         crate / plane2: extra turn of the model, degrees
//   splatpaint=0       jumper: keep the mesh's own colours (no bib, goggles, yellow skis, white boots)
//   splathide=0        keep the mesh jumper visible too
//
// In the console: `__splatSpike` (options are live; `enabled = false` shows the mesh again; `stats`).
import { DoubleSide, GLSL3, Matrix4, NoBlending, ShaderMaterial, Mesh as SplatMesh, Vector3 } from 'three';
import type { Camera, Material, Mesh, Object3D, Scene, WebGLRenderer } from 'three';
import { SplatLayer, loadSplatWorld, splatBounds, type SplatWorld } from '@splat/SplatLayer';
import type { Vec3 } from '@splat/look';
import { SPLAT_FRAG, SPLAT_VERT } from '@splat/shaders';
import { buildJumperSplats, jumperSignature, type JumperSplats } from './jumper';

interface GameCtx {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: Camera & { near: number };
  settings: Record<string, unknown>;
}

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
const modelParam = q.get('splatmodel');

const options = {
  model: (modelParam === 'plane2' || modelParam === 'crate' ? modelParam : 'jumper') as 'jumper' | 'crate' | 'plane2',
  mode: (q.get('splatmode') === 'overlay' ? 'overlay' : 'scene') as 'overlay' | 'scene',
  px: Math.min(12, Math.max(1, num('splatpx', modelParam === 'plane2' || modelParam === 'crate' ? 3 : 2))),
  snap: q.get('splatsnap') !== '0',
  look: (q.get('splatlook') === 'plain' ? 'plain' : 'colored') as 'colored' | 'plain',
  hardEdge: q.get('splatedge') === 'hard',
  gapCm: Math.min(6, Math.max(0.5, num('splatgap', 1))),
  cells: q.get('splatcells') !== '0',
  size: Math.max(0.2, num('splatsize', 1.8)),
  yawDeg: num('splatyaw', 0),
  hideMesh: q.get('splathide') !== '0',
  repaint: q.get('splatpaint') !== '0',
};

const waitForGame = () =>
  new Promise<GameCtx>((resolve, reject) => {
    const t0 = performance.now();
    const tick = () => {
      const g = (window as unknown as { __game?: GameCtx }).__game;
      if (g?.renderer && g.scene && g.camera) return resolve(g);
      if (performance.now() - t0 > 20000) return reject(new Error('window.__game never appeared'));
      setTimeout(tick, 100);
    };
    tick();
  });

/** A read-out and an on/off button (for comparing on a phone, where there is no console). */
function makePanel() {
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;left:50%;bottom:6px;transform:translateX(-50%);z-index:99999;display:flex;gap:8px;align-items:center;' +
    'padding:4px 8px;border-radius:6px;background:rgba(6,14,28,.82);color:#cfe3ff;font:11px/1.3 ui-monospace,Consolas,monospace;' +
    'pointer-events:auto;white-space:pre';
  const text = document.createElement('span');
  const btn = document.createElement('button');
  btn.textContent = 'splat on';
  btn.style.cssText = 'font:inherit;color:#fff;background:#1b4d9a;border:1px solid #9cc0ff;border-radius:4px;padding:4px 8px';
  el.append(text, btn);
  document.body.append(el);
  return { text, btn };
}

/**
 * The renderer draws every splat as a whole flat disc at the depth of its centre, so where discs overlap the nearer
 * one covers the other completely and its round edge shows: on a curved body that reads as a mass of circles.
 * For the jumper's body each disc is instead pushed back a little towards its rim (about a centimetre). Where two
 * overlap, each then wins only the pixels nearest its own centre, so the surface breaks into small cells the size of
 * the spacing between discs, not circles the size of the discs. Same shaders, one line different; it shares the
 * renderer's uniforms, so the layer drives it exactly like its own material.
 */
function cellMaterial(stock: ShaderMaterial): ShaderMaterial | null {
  const line = 'gl_FragDepth = gl_FragCoord.z * 0.999;';
  if (!SPLAT_FRAG.includes(line) || !SPLAT_FRAG.includes('uniform float uSoftRim;')) return null;
  const fragmentShader = SPLAT_FRAG.replace('uniform float uSoftRim;', 'uniform float uSoftRim; uniform float uRadius;').replace(
    line,
    // pw is 0 at the centre and about -1.8 at the cut; depth 0..1 spans 2 * uRadius metres
    'gl_FragDepth = min(0.9985, gl_FragCoord.z * 0.999 - pw * (0.011 / (3.6 * uRadius)));',
  );
  const m = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: SPLAT_VERT, fragmentShader, blending: NoBlending, depthTest: true, depthWrite: true, side: DoubleSide });
  m.uniforms = stock.uniforms;
  return m;
}

/** Is this object, and everything above it, switched on? */
const visibleInScene = (o: Object3D | null): boolean => {
  for (let x: Object3D | null = o; x; x = x.parent) if (!x.visible) return false;
  return true;
};

async function start() {
  const ctx = await waitForGame();
  const { renderer, scene, camera } = ctx;
  const layer = new SplatLayer(renderer);
  const jumperRoot = scene.getObjectByName('jumperRoot') ?? null;
  const sun = scene.getObjectByName('sun') as (Object3D & { target?: Object3D }) | null;

  const stats = { drawMs: 0, frameMs: 0, fps: 0, grid: '', splats: 0, parts: 0, errors: 0, frames: 0, rebuilds: 0 };

  // ---- the rigid spike models (crate, plane2): one baked world, one matrix ----
  let rigid: { world: SplatWorld; centre: Vec3; height: number; longest: number; extent: number } | null = null;
  // ---- the jumper: many parts in the layer's own scene ----
  let jumper: JumperSplats | null = null;
  let partMeshes: { mesh: SplatMesh; source: Mesh }[] = [];
  let splatMaterial: Material | null = null;
  let bodyMaterial: ShaderMaterial | null = null;
  let ditherAmount = 0.35 * 0.3 * 0.25;

  if (options.model !== 'jumper') {
    const world = await loadSplatWorld(new URL('./splats/', import.meta.url).href, options.model, 'relight-smooth');
    layer.setWorld(world, 1);
    const b = splatBounds(world);
    const height = Math.max(1e-6, b.max[1] - b.min[1]);
    rigid = {
      world,
      centre: [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2],
      height,
      longest: Math.max(b.max[0] - b.min[0], height, b.max[2] - b.min[2]),
      extent: Math.hypot(b.max[0] - b.min[0], height, b.max[2] - b.min[2]),
    };
    ditherAmount = 0.35 * 0.3 * world.meta.dither;
    stats.splats = world.meta.count;
    stats.parts = 1;
  }

  /** (Re)build the jumper's parts from the game's meshes: at the start, and when the suit is repainted. */
  const buildJumper = (signature: string) => {
    if (!jumperRoot) return;
    for (const p of partMeshes) {
      layer.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
    }
    partMeshes = [];
    jumper = buildJumperSplats(jumperRoot, options.gapCm / 100, signature, options.repaint);
    // The layer wants a "world" for its palette, ramps and uniforms. Give it an empty one (a single splat of no
    // density, which the shader throws away), borrow the material it makes, and put the real parts in its scene.
    const empty: SplatWorld = {
      meta: {
        id: 'jumper',
        name: 'Vikersund GP jumper',
        count: 1,
        pal: jumper.pal,
        detail: 14,
        dither: 0.25,
        radius: 2,
        cam: { target: [0, 1, 0], dist: 6, pitch: 0.4, yaw: 0.6 },
        relight: { sun: [0, 1, 0], sunK: jumper.sunK, ramps: jumper.ramps },
      },
      data: new Float32Array(16),
      relight: new Float32Array(8),
    };
    layer.setWorld(empty, 1);
    splatMaterial = (layer.scene.children[0] as SplatMesh).material as Material;
    layer.setCopies(0);
    bodyMaterial?.dispose();
    bodyMaterial = options.cells ? cellMaterial(splatMaterial as ShaderMaterial) : null;
    for (const part of jumper.parts) {
      const mesh = new SplatMesh(part.geometry, part.thin || !bodyMaterial ? splatMaterial : bodyMaterial);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      layer.scene.add(mesh);
      partMeshes.push({ mesh, source: part.source });
    }
    stats.splats = jumper.count;
    stats.parts = jumper.parts.length;
    stats.rebuilds++;
  };
  const signatureNow = () => (jumperRoot ? jumperSignature(jumperRoot, `${String(ctx.settings?.suitColor)}|${options.gapCm}|${options.repaint}|${options.cells}`) : '');
  if (options.model === 'jumper') buildJumper(signatureNow());

  const quad = layer.sceneQuad(4.5, options.hardEdge);
  quad.visible = false;
  // the quad is an object of THIS copy of three.js, added to the game's scene (the other copy)
  (scene as unknown as { add(o: Object3D): void }).add(quad);

  // Hide the mesh jumper without losing its shadow: it still goes through the shadow pass, it just writes no colour.
  let meshHidden = false;
  const hideMesh = (hide: boolean) => {
    if (hide === meshHidden) return;
    meshHidden = hide;
    jumperRoot?.traverse((o) => {
      const m = (o as Mesh).material;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
        mat.colorWrite = !hide;
        mat.depthWrite = !hide;
      }
    });
  };

  const model = new Matrix4();
  const tmp = new Matrix4();
  const pos = new Vector3();
  const camPos = new Vector3();
  const lightDir = new Vector3(0.4, 0.8, 0.4);
  const v = new Vector3();

  const api = { options, layer, enabled: true, stats, ctx, rebuild: () => buildJumper(signatureNow()) };
  (window as unknown as { __splatSpike: typeof api }).__splatSpike = api;

  const panel = makePanel();
  panel.btn.addEventListener('click', () => {
    api.enabled = !api.enabled;
    panel.btn.textContent = api.enabled ? 'splat on' : 'splat off';
  });

  let lastFrame = performance.now();
  let acc = 0;
  let accN = 0;
  let accDraw = 0;
  let checkIn = 0;

  /** Pose the model on the jumper and draw it into the art target. Returns false when there is nothing to show. */
  const drawLayer = (): boolean => {
    if (!jumperRoot || !visibleInScene(jumperRoot)) return false;
    jumperRoot.updateWorldMatrix(true, true);
    camera.updateMatrixWorld();
    pos.setFromMatrixPosition(jumperRoot.matrixWorld as unknown as Matrix4);
    let radius = 2;

    if (rigid) {
      const s = options.size / rigid.longest;
      // world = jumper * RotY(yaw) * S(metres per model unit) * T(-centre)
      model.copy(jumperRoot.matrixWorld as unknown as Matrix4);
      model.multiply(tmp.makeRotationY((options.yawDeg * Math.PI) / 180));
      model.multiply(tmp.makeScale(s, s, s));
      model.multiply(tmp.makeTranslation(-rigid.centre[0], -rigid.centre[1], -rigid.centre[2]));
      layer.setModelMatrix(model, 0);
      pos.y += (rigid.height * s) / 2;
      radius = rigid.extent * s * 0.75 + 0.5;
    } else {
      // the suit was repainted, or the game rebuilt a mesh: sample again (checked a few times a second)
      if (--checkIn <= 0) {
        checkIn = 20;
        const sig = signatureNow();
        if (!jumper || jumper.signature !== sig) buildJumper(sig);
      }
      // every part takes the pose of the mesh it was sampled from
      for (const p of partMeshes) {
        p.mesh.visible = visibleInScene(p.source);
        p.mesh.matrix.copy(p.source.matrixWorld as unknown as Matrix4);
        p.mesh.matrixWorld.copy(p.source.matrixWorld as unknown as Matrix4);
      }
      pos.y += 0.8;
      radius = 2.2; // the skis are 2.5 m long
    }
    camPos.setFromMatrixPosition(camera.matrixWorld as unknown as Matrix4);

    if (sun) {
      lightDir.setFromMatrixPosition(sun.matrixWorld as unknown as Matrix4);
      if (sun.target) lightDir.sub(v.setFromMatrixPosition(sun.target.matrixWorld as unknown as Matrix4));
      lightDir.normalize();
    }
    v.copy(lightDir).transformDirection(camera.matrixWorldInverse as unknown as Matrix4);

    const gl = renderer.getContext();
    const grid = layer.draw({
      camera,
      canvasW: gl.drawingBufferWidth,
      canvasH: gl.drawingBufferHeight,
      px: options.px * renderer.getPixelRatio(),
      look: options.look,
      dither: ditherAmount,
      clean: false,
      overlay: true,
      relight: true,
      light: [v.x, v.y, v.z],
      dist: camPos.distanceTo(pos),
      radius,
      near: camera.near,
      anchor: pos,
      snap: options.snap,
    });
    stats.grid = `${grid.W}x${grid.H} @${grid.px}`;
    return true;
  };

  // The game's frame is one call of renderer.render(scene, camera) to the canvas. Wrap it: the layer is drawn into its
  // own target just before (so the quad in the scene has a picture), or pasted over the frame just after.
  const original = renderer.render.bind(renderer);
  let inside = false;
  renderer.render = ((sc: Scene, cam: Camera) => {
    const main = !inside && sc === scene && cam === camera && renderer.getRenderTarget() === null;
    if (!main) return original(sc, cam);
    inside = true;
    let shown = false;
    const t0 = performance.now();
    try {
      shown = api.enabled && drawLayer();
    } catch (err) {
      if (stats.errors++ === 0) console.error('[splat] draw failed', err);
    }
    const drawMs = performance.now() - t0;
    hideMesh(shown && options.hideMesh);
    quad.visible = shown && options.mode === 'scene';
    try {
      original(sc, cam);
      if (shown && options.mode === 'overlay') layer.composite({ alpha: options.hardEdge ? 'hard' : 'coverage' });
    } finally {
      inside = false;
    }

    const now = performance.now();
    acc += now - lastFrame;
    accDraw += drawMs;
    accN++;
    lastFrame = now;
    stats.frames++;
    if (accN >= 30) {
      stats.frameMs = acc / accN;
      stats.fps = 1000 / stats.frameMs;
      stats.drawMs = accDraw / accN;
      acc = accDraw = accN = 0;
      panel.text.textContent = `${options.model} ${stats.splats} splats in ${stats.parts} · ${options.mode} · ${stats.grid} · ${stats.fps.toFixed(0)} fps · draw ${stats.drawMs.toFixed(2)} ms${stats.errors ? ` · ${stats.errors} errors` : ''}`;
    }
  }) as typeof renderer.render;

  console.info('[splat] running', { model: options.model, splats: stats.splats, parts: stats.parts, mode: options.mode });
}

start().catch((err) => console.error('[splat] could not start', err));
