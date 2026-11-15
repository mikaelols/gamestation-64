import * as THREE from 'three';
import {
  drawFrontLabel,
  drawBackLabel,
  paintRelief,
  loadLabelImage,
  whenLateFonts,
  LABEL_PX,
  BACK_PX,
  MARK_PX,
} from './label.js';

// World-unit dimensions of one cartridge (roughly 116 x 75 x 18 mm proportions).
export const CART = { W: 2.32, H: 1.5, D: 0.36 };
const LABEL = { W: 1.92, H: 0.98, Y0: -0.34 };
const BACK = { W: 1.72, H: 0.74, Y0: -0.1 };
// Bottom front: two finger grips either side of the moulded logo.
const GRIP = { W: 0.4, H: 0.2, X: 0.86, Y: -0.585 };
// The logo is moulded into the shell in the shell's own colour, like the raised logo on a real
// cartridge: on the front between the grips, and on the back in the gap under the sticker.
const MARK = { W: 1.15, FRONT_Y: -0.585, BACK_Y: -0.195 };
const LOGO_URL = '/logo.webp';

/**
 * Paint the shine mask picture into the packed texture the label material reads.
 * Shiny = how white and how opaque a pixel is. Outside the shine the label keeps its normal
 * satin finish (roughness 0.5, no metal), so a label with no mask looks exactly as before.
 */
function paintShineMask(canvas, img) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  // cover, like the label itself: other sizes are cropped to fill
  const s = Math.max(W / img.width, H / img.height);
  ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  const px = ctx.getImageData(0, 0, W, H);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    // The picture was drawn over black, so transparent areas are already black.
    const m = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255;
    d[i] = Math.round(m * 255); // how much foil
    d[i + 1] = Math.round(128 - m * 108); // roughness: 0.5 matte -> ~0.08 mirror
    d[i + 2] = 0;
    d[i + 3] = 255;
  }
  ctx.putImageData(px, 0, 0);
}

/** Seconds, for the glint that sweeps over a shiny label. Moved on by the stage every frame. */
const SHINE_TIME = { value: 0 };
export function tickShine(seconds) {
  SHINE_TIME.value = seconds;
}

/** Adds the foil finish to the label's material, wherever the shine mask (its red channel) says. */
function shineShader(shader, maskTexture) {
  shader.uniforms.uShineMap = { value: maskTexture };
  shader.uniforms.uShineTime = SHINE_TIME;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uShineMap;
uniform float uShineTime;`)
    .replace(
      '#include <opaque_fragment>',
      `float shine = texture2D(uShineMap, vMapUv).r;
if (shine > 0.002) {
  // rainbow that slides with the viewing angle (so it moves as the cartridge tilts) and across the label
  float tilt = dot(normalize(normal), normalize(vViewPosition));
  float hue = tilt * 16.0 + vMapUv.x * 1.4 + vMapUv.y * 0.8 + uShineTime * 0.05;
  vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (hue + vec3(0.0, 0.33, 0.67)));
  // a bright glint sweeping diagonally every few seconds
  float sweep = fract(vMapUv.x * 0.7 + vMapUv.y * 0.45 - uShineTime * 0.16);
  float glint = smoothstep(0.0, 0.05, sweep) * smoothstep(0.2, 0.05, sweep);
  vec3 foil = outgoingLight * (0.75 + 0.6 * rainbow) + (rainbow * 0.16 + glint * 0.7) * diffuse;
  outgoingLight = mix(outgoingLight, foil, shine);
}
#include <opaque_fragment>`,
    );
}

/** Shell presets. In game.json use `"shell": "gold"` or any hex colour. */
export const SHELLS = {
  grey: { color: '#7b7d84' },
  charcoal: { color: '#2b2c31', roughness: 0.5 },
  white: { color: '#e6e3da' },
  red: { color: '#c3262d' },
  blue: { color: '#2456c7' },
  green: { color: '#1f8f4e' },
  yellow: { color: '#f0bf2a' },
  orange: { color: '#ee7a1b' },
  purple: { color: '#6a3fa3' },
  pink: { color: '#e75a9c' },
  gold: { color: '#d9a92b', metalness: 0.92, roughness: 0.3 },
  silver: { color: '#cfd2d6', metalness: 0.92, roughness: 0.26 },
  'clear-purple': { color: '#8a5cf0', clear: true },
  'clear-blue': { color: '#3aa8ff', clear: true },
  'clear-green': { color: '#38d488', clear: true },
  'clear-red': { color: '#ff5050', clear: true },
  'clear-smoke': { color: '#6a707e', clear: true },
};

function shellSpec(name) {
  if (SHELLS[name]) return SHELLS[name];
  if (typeof name === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(name)) return { color: name };
  return SHELLS.grey;
}

function roundedRect(ctx, x, y, w, h, rTop, rBottom = rTop) {
  ctx.moveTo(x + rBottom, y);
  ctx.lineTo(x + w - rBottom, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rBottom);
  ctx.lineTo(x + w, y + h - rTop);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rTop, y + h);
  ctx.lineTo(x + rTop, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rTop);
  ctx.lineTo(x, y + rBottom);
  ctx.quadraticCurveTo(x, y, x + rBottom, y);
  return ctx;
}

/** Map a flat shape's UVs to 0..1 across the given rectangle. */
function fitUV(geo, x0, y0, w, h) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - x0) / w, (pos.getY(i) - y0) / h);
  }
  uv.needsUpdate = true;
}

function ring(x, y, w, h, rTop, rBottom, t, depth) {
  const outer = roundedRect(new THREE.Shape(), x - t, y - t, w + t * 2, h + t * 2, rTop + t, rBottom + t);
  outer.holes.push(roundedRect(new THREE.Path(), x, y, w, h, rTop, rBottom));
  return new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 10 });
}

let GEO = null;
function geometries() {
  if (GEO) return GEO;
  const { W, H, D } = CART;
  const hw = W / 2;
  const hh = H / 2;

  // --- body silhouette: flat base, side notches, arched top ---
  const s = new THREE.Shape();
  const r = 0.07;
  const n0 = -hh + 0.2;
  const n1 = -hh + 0.44;
  const nIn = 0.055;
  const shoulder = hh - 0.34;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, n0);
  s.lineTo(hw - nIn, n0 + 0.045);
  s.lineTo(hw - nIn, n1 - 0.045);
  s.lineTo(hw, n1);
  s.lineTo(hw, shoulder);
  s.bezierCurveTo(hw, hh - 0.04, hw * 0.62, hh, 0, hh);
  s.bezierCurveTo(-hw * 0.62, hh, -hw, hh - 0.04, -hw, shoulder);
  s.lineTo(-hw, n1);
  s.lineTo(-hw + nIn, n1 - 0.045);
  s.lineTo(-hw + nIn, n0 + 0.045);
  s.lineTo(-hw, n0);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const bevel = 0.035;
  const body = new THREE.ExtrudeGeometry(s, {
    depth: D - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 28,
  });
  body.translate(0, 0, -(D - bevel * 2) / 2);

  // --- front label + raised rim around it ---
  const lx = -LABEL.W / 2;
  const label = new THREE.ShapeGeometry(
    roundedRect(new THREE.Shape(), lx, LABEL.Y0, LABEL.W, LABEL.H, 0.2, 0.05),
    10,
  );
  fitUV(label, lx, LABEL.Y0, LABEL.W, LABEL.H);
  const labelRim = ring(lx, LABEL.Y0, LABEL.W, LABEL.H, 0.2, 0.05, 0.028, 0.02);

  // --- back sticker + rim ---
  const bx = -BACK.W / 2;
  const back = new THREE.ShapeGeometry(
    roundedRect(new THREE.Shape(), bx, BACK.Y0, BACK.W, BACK.H, 0.06, 0.06),
    6,
  );
  fitUV(back, bx, BACK.Y0, BACK.W, BACK.H);
  const backRim = ring(bx, BACK.Y0, BACK.W, BACK.H, 0.06, 0.06, 0.024, 0.016);

  // --- small details ---
  const grip = new THREE.ShapeGeometry(
    roundedRect(new THREE.Shape(), -GRIP.W / 2, -GRIP.H / 2, GRIP.W, GRIP.H, 0.1, 0.1),
    8,
  );
  const mark = new THREE.PlaneGeometry(MARK.W, (MARK.W * MARK_PX.h) / MARK_PX.w);
  const seam = new THREE.PlaneGeometry(W - 0.2, 0.014);
  const ridge = new THREE.BoxGeometry(1.9, 0.03, 0.024);
  const screw = new THREE.CircleGeometry(0.05, 20);
  const slot = new THREE.BoxGeometry(1.56, 0.05, D * 0.46);
  const pcb = new THREE.BoxGeometry(1.9, 1.05, 0.04);
  const hit = new THREE.BoxGeometry(W, H, D);
  const shadow = new THREE.PlaneGeometry(3.3, 0.62);

  GEO = { body, label, labelRim, back, backRim, grip, mark, seam, ridge, screw, slot, pcb, hit, shadow };
  return GEO;
}

let SHARED = null;
function sharedMaterials(anisotropy = 4) {
  if (SHARED) return SHARED;
  // Soft elliptical drop shadow.
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 32, 0, 128, 32, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(0, 32);
  ctx.scale(1, 0.25);
  ctx.translate(0, -32);
  ctx.fillStyle = g;
  ctx.fillRect(0, -200, 256, 464);
  ctx.restore();
  const shadowTex = new THREE.CanvasTexture(c);

  // The moulded logo (from public/logo.webp): a mask and a normal map made from the logo, shared
  // by every cartridge. Until the image has loaded the mark is flat and invisible; if it fails to
  // load, it simply stays that way.
  const canvasOf = ({ w, h }) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const markMaskCanvas = canvasOf(MARK_PX);
  const markNormalCanvas = canvasOf(MARK_PX);
  paintRelief(markMaskCanvas, markNormalCanvas, null);
  const textureOf = (canvas, colorSpace) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = colorSpace;
    t.anisotropy = anisotropy;
    return t;
  };
  const markMask = textureOf(markMaskCanvas, THREE.SRGBColorSpace);
  const markNormal = textureOf(markNormalCanvas, THREE.NoColorSpace); // data, not colour
  loadLabelImage(LOGO_URL).then((img) => {
    if (!img) return;
    paintRelief(markMaskCanvas, markNormalCanvas, img);
    markMask.needsUpdate = true;
    markNormal.needsUpdate = true;
  });

  SHARED = {
    slot: new THREE.MeshStandardMaterial({ color: '#0d0d10', roughness: 0.9 }),
    pcb: new THREE.MeshStandardMaterial({ color: '#0f6b3a', roughness: 0.5 }),
    screw: new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.35, metalness: 0.7 }),
    shadowTex,
    markMask,
    markNormal,
  };
  return SHARED;
}

export class Cartridge {
  constructor(game, { anisotropy = 4 } = {}) {
    this.game = game;
    this.anisotropy = anisotropy;
    const geo = geometries();
    const shared = sharedMaterials(anisotropy);
    const spec = shellSpec(game.shell);
    this.clear = !!spec.clear;

    this.group = new THREE.Group(); // placed by the carousel
    this.pivot = new THREE.Group(); // local tilt / flip / wobble
    this.group.add(this.pivot);

    this.baseColor = new THREE.Color(spec.color);
    this.darkColor = this.baseColor.clone().multiplyScalar(0.62);

    const bodyParams = {
      color: this.baseColor.clone(),
      roughness: spec.roughness ?? 0.58,
      metalness: spec.metalness ?? 0,
    };
    this.bodyMat = spec.clear
      ? new THREE.MeshPhysicalMaterial({
          ...bodyParams,
          roughness: 0.12,
          clearcoat: 1,
          clearcoatRoughness: 0.1,
          transparent: true,
          opacity: 0.74,
        })
      : new THREE.MeshStandardMaterial(bodyParams);
    this.detailMat = new THREE.MeshStandardMaterial({
      color: this.darkColor.clone(),
      roughness: 0.75,
      metalness: spec.metalness ? 0.6 : 0,
    });
    this.labelMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.5,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.7,
    });
    this.backMat = new THREE.MeshStandardMaterial({ color: '#d6d5cf', roughness: 0.7 });
    // The moulded logo: the shell's own material, shown only where the logo stands proud (mask)
    // and shaded by the relief (normal map), so it reads as plastic with the logo pressed in.
    this.markMat = this.bodyMat.clone();
    Object.assign(this.markMat, {
      map: shared.markMask,
      normalMap: shared.markNormal,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.markMat.normalScale.set(1.9, 1.9);
    this.markMat.needsUpdate = true;

    const zf = CART.D / 2;
    const add = (geometry, material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      this.pivot.add(m);
      return m;
    };

    if (spec.clear) add(geo.pcb, shared.pcb, 0, 0.02, 0);
    add(geo.body, this.bodyMat);

    // front
    add(geo.labelRim, this.bodyMat, 0, 0, zf - 0.004);
    add(geo.label, this.labelMat, 0, 0, zf + 0.004);
    add(geo.seam, this.detailMat, 0, -0.42, zf + 0.002);
    add(geo.grip, this.detailMat, -GRIP.X, GRIP.Y, zf + 0.002);
    add(geo.grip, this.detailMat, GRIP.X, GRIP.Y, zf + 0.002);
    add(geo.mark, this.markMat, 0, MARK.FRONT_Y, zf + 0.003).renderOrder = 2;

    // back (faces -z)
    const backRim = add(geo.backRim, this.bodyMat, 0, 0, -zf + 0.004);
    backRim.rotation.y = Math.PI;
    const back = add(geo.back, this.backMat, 0, 0, -zf - 0.004);
    back.rotation.y = Math.PI;
    for (let i = 0; i < 5; i++) add(geo.ridge, this.bodyMat, 0, -0.62 + i * 0.085, -zf - 0.004);
    const mark = add(geo.mark, this.markMat, 0, MARK.BACK_Y, -zf - 0.003);
    mark.rotation.y = Math.PI;
    mark.renderOrder = 2;
    for (const sx of [-0.98, 0.98]) {
      const sc = add(geo.screw, shared.screw, sx, 0.27, -zf - 0.002);
      sc.rotation.y = Math.PI;
    }

    // connector slot underneath
    add(geo.slot, shared.slot, 0, -CART.H / 2 + 0.018, 0);

    // invisible pick target
    this.hit = new THREE.Mesh(geo.hit);
    this.hit.visible = false;
    this.hit.userData.cart = this;
    this.pivot.add(this.hit);

    // soft shadow that stays level while the cart tilts
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shared.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    });
    this.shadow = new THREE.Mesh(geo.shadow, this.shadowMat);
    this.shadow.position.set(0, -CART.H / 2 - 0.3, -0.25);
    this.shadow.renderOrder = -1;
    this.group.add(this.shadow);

    // animation state (driven by the stage)
    this.flip = { x: 0, v: 0, target: 0 };
    this.kick = { x: 0, v: 0 };
    this.pop = { x: 0, v: 0 };
    this.hover = { x: 0, v: 0 };
    this._front = null;
    this._back = null;
  }

  get showingBack() {
    return Math.round(this.flip.target / Math.PI) % 2 !== 0;
  }

  _texture(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.anisotropy;
    return tex;
  }

  /** Create the front label texture the first time the cart comes into view. */
  ensureFront() {
    if (this._front) return;
    const canvas = document.createElement('canvas');
    canvas.width = LABEL_PX.w;
    canvas.height = LABEL_PX.h;
    drawFrontLabel(canvas, this.game, null);
    this._frontCanvas = canvas;
    this._front = this._texture(canvas);
    this.labelMat.map = this._front;
    this.labelMat.needsUpdate = true;
    if (this.game.label) {
      loadLabelImage(this.game.label).then((img) => {
        if (!img) return;
        drawFrontLabel(canvas, this.game, img);
        this._front.needsUpdate = true;
      });
    }
    if (this.game.labelMask) this.setMask(this.game.labelMask);
  }

  /**
   * Swap in new label artwork (a URL) after the cartridge exists. Used by the forge preview and
   * by the settings panel. An empty URL goes back to the label the shelf draws itself.
   */
  setLabel(url) {
    this.game.label = url || '';
    if (!this._front) return;
    if (!url) {
      drawFrontLabel(this._frontCanvas, this.game, null);
      this._front.needsUpdate = true;
      return;
    }
    loadLabelImage(url).then((img) => {
      if (!img || this.game.label !== url) return;
      drawFrontLabel(this._frontCanvas, this.game, img);
      this._front.needsUpdate = true;
    });
  }

  /**
   * The shine mask: white (and opaque) where the label should be shiny foil, black or transparent
   * where it stays matte. Pass an empty URL to take the shine away.
   *
   * Where the mask is white the label gets glossy (the mask's green channel is the roughness map)
   * and a foil finish: a rainbow shimmer that shifts as the cartridge tilts, and a glint that
   * sweeps across now and then (see shineShader). The mask's red channel says how much.
   */
  setMask(url) {
    this.game.labelMask = url || '';
    const mat = this.labelMat;
    if (!url) {
      this._maskReady = false;
      mat.roughnessMap = null;
      mat.roughness = 0.5;
      mat.envMapIntensity = 0.7;
      mat.onBeforeCompile = () => {};
      mat.customProgramCacheKey = () => 'plain';
      mat.needsUpdate = true;
      return;
    }
    loadLabelImage(url).then((img) => {
      if (!img || this.game.labelMask !== url) return;
      const canvas = this._maskCanvas || Object.assign(document.createElement('canvas'), { width: LABEL_PX.w, height: LABEL_PX.h });
      this._maskCanvas = canvas;
      paintShineMask(canvas, img);
      if (!this._mask) {
        this._mask = new THREE.CanvasTexture(canvas);
        this._mask.colorSpace = THREE.NoColorSpace; // data, not colour
        this._mask.anisotropy = this.anisotropy;
      }
      this._mask.needsUpdate = true;
      mat.roughnessMap = this._mask; // the map scales this, so 1 hands the whole range to the picture
      mat.roughness = 1;
      mat.envMapIntensity = 1.3;
      mat.onBeforeCompile = (shader) => shineShader(shader, this._mask);
      mat.customProgramCacheKey = () => 'foil';
      this._maskReady = true;
      mat.needsUpdate = true;
    });
  }

  /** Create the back sticker texture the first time it is needed. */
  ensureBack() {
    if (this._back) return;
    const canvas = document.createElement('canvas');
    canvas.width = BACK_PX.w;
    canvas.height = BACK_PX.h;
    drawBackLabel(canvas, this.game);
    this._back = this._texture(canvas);
    this.backMat.map = this._back;
    this.backMat.color.set('#ffffff');
    this.backMat.needsUpdate = true;
    // Drawn before the late fonts arrived? Draw it again once they have.
    whenLateFonts(() => {
      drawBackLabel(canvas, this.game);
      this._back.needsUpdate = true;
    });
  }

  /** 0 = unlit, 1 = fully lit. Used to dim cartridges away from the centre. */
  setDim(k) {
    this.bodyMat.color.copy(this.baseColor).multiplyScalar(k);
    this.detailMat.color.copy(this.darkColor).multiplyScalar(k);
    this.labelMat.color.setScalar(k);
    this.markMat.color.copy(this.baseColor).multiplyScalar(k); // same plastic as the shell
    this.backMat.color.setScalar(this._back ? k : k * 0.84);
  }
}
