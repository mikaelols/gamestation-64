// Painted textures for the jumper of Vikersund GP, in whatever the locker says he wears.
//
// The game builds its jumper from smooth shapes coloured per corner, which gives soft blurry colour areas and no
// detail. This file paints a real texture for every part (suit, bib with the start number, helmet, face, gloves,
// boots, skis) on one big canvas, and makes the jumper's two materials read it. The styles come from the locker
// (cosmetics.js): skis, suit, helmet and bib number.
//
// How a part finds its picture: no UV maps are needed. Each part is roughly a tube along its own Y axis, so the shader
// wraps the picture round it: across = the angle round the axis (front in the middle, the seam at the back),
// up = the height along the part. The skis are flat, so their picture is laid on from above.
//
// The shapes themselves come from jumper-models.js (modelled in Blender). The painters below know both: where a
// detail sits differently on a modelled part than on the game's own, they ask `look.modelled`.
//
// If the jumper is not built the way this file expects (the game was rebuilt), it does nothing and the game looks as
// it did.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  const CELL = 512; // one part's picture
  const GRID = 4; // 4 x 4 pictures on the canvas
  // which picture belongs to which part
  const CELLS = { helmet: 0, face: 1, chest: 2, hips: 3, thighL: 4, thighR: 5, shinL: 6, shinR: 7, armL: 8, armR: 9, foreL: 10, foreR: 11, ski: 12, boot: 13 };
  // the game always builds the jumper's 16 meshes in this order
  const ORDER = ['head', 'lens', 'chest', 'hips', 'thighL', 'thighR', 'shinL', 'shinR', 'armL', 'armR', 'foreL', 'foreR', 'ski', 'boot', 'ski', 'boot'];
  const SKI_WIDTH = 0.105;
  const SPONSOR = 'ADTRACTION';
  const FRONT = CELL / 2;
  // the sponsors' logos, for the patches on the suit (the list is in sponsors.js); they load in their own time
  const SPONSORS = globalThis.__vgpSponsors || [];
  const LOGOS = SPONSORS.map((sp) => Object.assign(new Image(), { src: sp.src }));

  // ---------- colours ----------

  const hexToRgb = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    const n = m ? parseInt(m[1], 16) : 0xd7263d;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const css = ([r, g, b], a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const BLACK = [16, 18, 22];
  const WHITE = [246, 247, 249];
  const NAVY = [23, 44, 92];
  const GRAPHITE = [52, 58, 68];
  const YELLOW = [247, 200, 28];
  const RED = [200, 30, 46];

  /** Everything the painters need to know about the suit: its colours, and which extras it has. */
  function suitOf(style, suitHex) {
    const from = (suit, accent, extra = {}) => ({
      suit,
      accent,
      dark: mix(suit, [0, 0, 0], 0.42),
      shade: mix(suit, [0, 0, 0], 0.2),
      legs: suit,
      stripes: true,
      panels: true,
      zip: true,
      flag: true,
      sponsor: true,
      boot: WHITE,
      bootTrim: RED,
      glove: WHITE,
      gloveBack: RED,
      ...extra,
    });
    switch (style) {
      case 'norway':
        return from([186, 12, 47], [255, 255, 255], { cross: true, bootTrim: [0, 32, 91] });
      case 'knit1952':
        return from([34, 48, 82], [236, 228, 208], {
          knit: true,
          legs: [84, 86, 92],
          stripes: false,
          panels: false,
          zip: false,
          flag: false,
          sponsor: false,
          boot: [104, 68, 40],
          bootTrim: [62, 40, 24],
          glove: [226, 218, 198],
          gloveBack: [186, 12, 47],
        });
      case 'knit1924': {
        // Chamonix 1924: a wool sweater in the nation's first colour, breeches, long stockings, mittens, no bib
        const wool = hexToRgb(suitHex);
        return from(wool, [236, 228, 208], {
          knit: true,
          legs: [96, 84, 66],
          stripes: false,
          panels: false,
          zip: false,
          flag: false,
          sponsor: false,
          bib: false,
          boot: [92, 58, 34],
          bootTrim: [60, 38, 22],
          glove: [226, 218, 198],
          gloveBack: [226, 218, 198],
        });
      }
      case 'stealth':
        return from([27, 29, 34], [198, 255, 48], { weave: true, boot: [30, 32, 36], bootTrim: [198, 255, 48], glove: [30, 32, 36], gloveBack: [198, 255, 48] });
      case 'gold':
        return from([214, 168, 44], [255, 244, 204], { sparkle: true, bootTrim: [214, 168, 44], gloveBack: [214, 168, 44] });
      default: {
        const suit = hexToRgb(suitHex);
        return from(suit, luminance(suit) > 0.6 ? [24, 36, 58] : [244, 246, 249]);
      }
    }
  }

  // ---------- painting helpers ----------

  /** A little cloth grain, so flat colour does not look like plastic. */
  function grain(ctx, amount = 0.05) {
    let seed = 7;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${amount * rnd()})` : `rgba(0,0,0,${amount * rnd()})`;
      ctx.fillRect(rnd() * CELL, rnd() * CELL, 2 + rnd() * 3, 1 + rnd() * 2);
    }
  }
  /** Woven carbon: a fine diagonal check. */
  function weave(ctx, alpha = 0.16) {
    for (let y = 0; y < CELL; y += 8) {
      for (let x = 0; x < CELL; x += 8) {
        ctx.fillStyle = ((x + y) / 8) % 2 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.6})`;
        ctx.fillRect(x, y, 8, 8);
      }
    }
  }
  /** Gold lamé: scattered glints. */
  function sparkle(ctx) {
    let seed = 99;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(255,250,210,${0.25 + 0.6 * rnd()})`;
      ctx.fillRect(rnd() * CELL, rnd() * CELL, 2, 2);
    }
  }
  /** A band of knitted pattern: rows of diamonds and dots, as on a ski sweater. */
  function knitBand(ctx, y, h, light, bright) {
    ctx.fillStyle = css(light);
    ctx.fillRect(0, y, CELL, 5);
    ctx.fillRect(0, y + h - 5, CELL, 5);
    const step = 32;
    for (let x = 0; x < CELL; x += step) {
      ctx.fillStyle = css(light);
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y + 12);
      ctx.lineTo(x + step - 4, y + h / 2);
      ctx.lineTo(x + step / 2, y + h - 12);
      ctx.lineTo(x + 4, y + h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = css(bright);
      ctx.fillRect(x + step / 2 - 4, y + h / 2 - 4, 8, 8);
      ctx.fillRect(x - 3, y + h / 2 - 3, 6, 6);
    }
  }
  /** A stitched seam: a dark line with a faint light edge. */
  function seam(ctx, points, width = 2.5) {
    const path = () => {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = width;
    ctx.save();
    ctx.translate(0, 1.5);
    path();
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
    path();
    ctx.stroke();
  }
  const rounded = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  /** A sponsor's logo as a sewn-on patch, `w` pixels wide, centred on (cx, cy). Nothing until its picture has loaded. */
  function sponsorPatch(ctx, index, cx, cy, w) {
    const sp = SPONSORS[index];
    const im = LOGOS[index];
    if (!sp || !im || !im.complete || !im.naturalWidth) return;
    const h = (w * im.naturalHeight) / im.naturalWidth;
    ctx.fillStyle = sp.bg;
    rounded(ctx, cx - w / 2 - 7, cy - h / 2 - 7, w + 14, h + 14, 8);
    ctx.fill();
    ctx.drawImage(im, cx - w / 2, cy - h / 2, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2.5;
    rounded(ctx, cx - w / 2 - 7, cy - h / 2 - 7, w + 14, h + 14, 8);
    ctx.stroke();
  }
  /** Three stripes down the outside of a limb, at `x` (the middle one). */
  function stripes(ctx, x, y0, y1, colour) {
    ctx.fillStyle = colour;
    for (const dx of [-17, 0, 17]) ctx.fillRect(x + dx - 4.5, y0, 9, y1 - y0);
  }
  const text = (ctx, str, x, y, font, colour, align = 'center') => {
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.fillText(str, x, y);
  };
  /** The base cloth of a suit part, with whatever finish the style has. */
  function cloth(ctx, s, colour) {
    ctx.fillStyle = css(colour);
    ctx.fillRect(0, 0, CELL, CELL);
    if (s.weave) weave(ctx);
    else grain(ctx, s.knit ? 0.12 : 0.05);
    if (s.sparkle) sparkle(ctx);
  }

  /** How far the modelled helmet's shell is from its axis at a height (as vikersund-gp/models/body.py has it). */
  const helmetRadius = (y) => 0.101 * Math.max(0, 1 - Math.min(1, Math.max(0, (y - 0.09) / 0.122)) ** 2.25) ** (1 / 2.25);
  /**
   * A band over the top of the modelled helmet, front to back, `half` metres to each side of the middle. Wrapped
   * round the helmet, a band of even width is a wedge that opens towards the crown: this draws that wedge.
   */
  function overTheTop(ctx, py, half, colour) {
    const rows = [];
    for (let y = 0.214; y >= 0.098; y -= 0.003) {
      const r = helmetRadius(y);
      rows.push([((r > half ? Math.asin(half / r) : Math.PI / 2) / (2 * Math.PI)) * CELL + 0.5, py(y)]);
    }
    ctx.fillStyle = colour;
    for (const x of [0, FRONT, CELL]) {
      ctx.beginPath();
      rows.forEach(([w, y], i) => (i ? ctx.lineTo(x - w, y) : ctx.moveTo(x - w, y)));
      for (let i = rows.length - 1; i >= 0; i--) ctx.lineTo(x + rows[i][0], rows[i][1]);
      ctx.closePath();
      ctx.fill();
    }
  }
  /** Fill between two curves across the picture: rowTop(x) down to rowBottom(x) (or to the lower edge). */
  function fillBelow(ctx, rowTop, rowBottom) {
    ctx.beginPath();
    for (let x = 0; x <= CELL; x += 8) ctx.lineTo(x, rowTop(x));
    if (rowBottom) for (let x = CELL; x >= 0; x -= 8) ctx.lineTo(x, rowBottom(x));
    else {
      ctx.lineTo(CELL, CELL);
      ctx.lineTo(0, CELL);
    }
    ctx.closePath();
    ctx.fill();
  }

  // ---------- the painters ----------
  // Each gets a 512 x 512 square with the part's FRONT in the middle (x = 256) and its back at both edges;
  // `py(y)` turns a height on the part (metres, in the part's own frame) into a row; `side` is the outside of a limb.

  const painters = {
    chest(ctx, s, py, side, look) {
      cloth(ctx, s, s.suit);
      if (s.panels) {
        ctx.fillStyle = css(s.accent);
        for (const x of [128, 384]) {
          ctx.beginPath();
          ctx.moveTo(x - 30, CELL);
          ctx.lineTo(x + 30, CELL);
          ctx.lineTo(x + 18, py(0.17));
          ctx.lineTo(x - 18, py(0.17));
          ctx.closePath();
          ctx.fill();
          seam(ctx, [[x - 20, py(0.17)], [x - 32, CELL]]);
          seam(ctx, [[x + 20, py(0.17)], [x + 32, CELL]]);
        }
      }
      // shoulders and collar
      if (s.knit) {
        knitBand(ctx, py(0.3), py(0.2) - py(0.3), s.accent, RED);
        ctx.fillStyle = css(s.accent);
        ctx.fillRect(0, 0, CELL, py(0.33)); // a rolled collar
        for (let x = 6; x < CELL; x += 12) seam(ctx, [[x, 0], [x, py(0.33)]], 1.5);
      } else {
        ctx.fillStyle = css(s.shade);
        ctx.fillRect(0, 0, CELL, py(0.25));
        ctx.fillStyle = css(s.dark);
        ctx.fillRect(0, 0, CELL, py(0.3));
        seam(ctx, [[0, py(0.25)], [CELL, py(0.25)]]);
        seam(ctx, [[0, py(0.3)], [CELL, py(0.3)]], 3);
      }
      if (s.cross) {
        // the flag's cross, round the chest just under the shoulders
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, py(0.275), CELL, 26);
        ctx.fillStyle = '#00205b';
        ctx.fillRect(0, py(0.275) + 8, CELL, 10);
      }
      if (s.zip) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(FRONT - 2, py(0.3), 4, py(-0.14) - py(0.3));
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(FRONT + 2, py(0.3), 1.5, py(-0.14) - py(0.3));
      }

      if (s.bib === false) return; // 1924: no number on the chest
      // the bib: a white tabard front and back, open at the sides
      const top = py(0.235);
      const bottom = py(0.0);
      const band = s.sponsor ? py(0.045) : bottom;
      ctx.fillStyle = css(WHITE);
      rounded(ctx, FRONT - 112, top, 224, bottom - top, 22); // front
      ctx.fill();
      ctx.fillRect(0, top + 14, 96, bottom - top - 14); // back, in two halves at the seam
      ctx.fillRect(CELL - 96, top + 14, 96, bottom - top - 14);
      ctx.strokeStyle = 'rgba(20,30,50,0.4)';
      ctx.lineWidth = 2;
      rounded(ctx, FRONT - 112, top, 224, bottom - top, 22);
      ctx.stroke();
      const number = String(look.bib);
      if (s.sponsor) {
        ctx.fillStyle = css(NAVY);
        ctx.fillRect(0, band, CELL, bottom - band);
        text(ctx, 'VIKERSUND GP', FRONT, (band + bottom) / 2 + 1, '700 19px Arial, Helvetica, sans-serif', css(WHITE));
        text(ctx, SPONSOR, FRONT, top + 30, '900 26px "Arial Black", Arial, sans-serif', css(NAVY));
        ctx.fillStyle = css(YELLOW);
        rounded(ctx, FRONT - 52, top + 52, 104, band - top - 62, 10);
        ctx.fill();
        text(ctx, number, FRONT, top + 52 + (band - top - 62) / 2 + 2, `900 ${number.length > 1 ? 62 : 70}px "Arial Black", Arial, sans-serif`, css(BLACK));
      } else {
        // 1952: a cloth number, nothing else
        text(ctx, number, FRONT, (top + bottom) / 2 + 4, '900 104px Georgia, "Times New Roman", serif', css(BLACK));
      }
    },

    hips(ctx, s, py, side, look) {
      cloth(ctx, s, s.legs);
      if (s.panels) {
        ctx.fillStyle = css(s.accent);
        for (const x of [128, 384]) {
          ctx.fillRect(x - 31, 0, 62, CELL);
          seam(ctx, [[x - 32, 0], [x - 32, CELL]]);
          seam(ctx, [[x + 32, 0], [x + 32, CELL]]);
        }
      }
      if (s.knit) {
        // the sweater's hem, over the trousers
        ctx.fillStyle = css(s.suit);
        ctx.fillRect(0, 0, CELL, py(0.1));
        for (let x = 6; x < CELL; x += 12) seam(ctx, [[x, py(0.16)], [x, py(0.1)]], 1.5);
        ctx.fillStyle = css(BLACK);
        ctx.fillRect(0, py(0.1), CELL, 10); // a belt
      } else seam(ctx, [[0, py(0.2)], [CELL, py(0.2)]], 3); // waist
      seam(ctx, [[FRONT, py(0.1)], [FRONT, CELL]]);
      // shadow between the legs (the modelled hips are a seat, not a ball: only their underside is in shade)
      if (look.modelled) {
        const g = ctx.createLinearGradient(0, py(-0.085), 0, py(-0.15));
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.24)');
        ctx.fillStyle = g;
        ctx.fillRect(0, py(-0.085), CELL, CELL - py(-0.085));
        return;
      }
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, py(-0.06), CELL, CELL - py(-0.06));
    },

    thigh(ctx, s, py, side) {
      cloth(ctx, s, s.legs);
      if (s.stripes) stripes(ctx, side, 0, CELL, css(s.accent));
      seam(ctx, [[FRONT, 0], [FRONT, CELL]], 2);
      seam(ctx, [[0, py(-0.4)], [CELL, py(-0.4)]], 3); // above the knee
      // a sponsor on the front of each thigh (the third and fourth on the list; the first two have bib and helmet)
      if (s.sponsor) sponsorPatch(ctx, side === 384 ? 2 : 3, FRONT, py(-0.15), 178);
    },

    shin(ctx, s, py, side, look) {
      // where the boot starts: level on the game's own leg; on the modelled one higher at the back than in front
      const tilt = look.modelled ? 0.022 : 0;
      const cuffAt = (x) => py(-0.231 - tilt * Math.cos((x / CELL - 0.5) * 2 * Math.PI));
      const cuff = py(-0.231 - tilt); // its lowest point, at the front
      if (s.knit) {
        // plus-fours end under the knee; long socks below
        cloth(ctx, s, s.accent);
        for (let y = py(-0.06); y < cuff; y += 26) knitBand(ctx, y, 22, s.suit, RED);
        ctx.fillStyle = css(s.legs);
        ctx.fillRect(0, 0, CELL, py(-0.05));
        seam(ctx, [[0, py(-0.05)], [CELL, py(-0.05)]], 4);
      } else {
        cloth(ctx, s, s.legs);
        if (s.stripes) stripes(ctx, side, 0, cuff, css(s.accent));
        seam(ctx, [[FRONT, 0], [FRONT, cuff]], 2);
      }
      // the boot's shaft: a collar, two buckle straps (or laces), a patch on the outside
      ctx.fillStyle = css(s.boot);
      fillBelow(ctx, cuffAt);
      ctx.fillStyle = css(s.bootTrim);
      fillBelow(ctx, cuffAt, (x) => cuffAt(x) + 16);
      ctx.fillStyle = css(BLACK);
      fillBelow(ctx, (x) => cuffAt(x) + 16, (x) => cuffAt(x) + 20);
      // the modelled boot's foot covers the lower part of the shaft, so its straps sit higher
      const straps = look.modelled ? [-0.285, -0.335] : [-0.3, -0.38];
      if (s.knit) {
        for (let y = py(-0.27); y < CELL - 20; y += 22) seam(ctx, [[FRONT - 46, y], [FRONT + 46, y + 10]], 3); // laces
      } else {
        for (const y of straps) {
          ctx.fillStyle = css(GRAPHITE);
          ctx.fillRect(150, py(y) - 7, 260, 14);
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.fillRect(236, py(y) - 9, 40, 18);
        }
        ctx.fillStyle = css(s.bootTrim);
        ctx.fillRect(side - 26, py(-0.44), 52, 30);
      }
    },

    arm(ctx, s, py, side) {
      cloth(ctx, s, s.suit);
      if (s.stripes) stripes(ctx, side, py(-0.12), CELL, css(s.accent));
      if (s.knit) knitBand(ctx, py(-0.04), py(-0.14) - py(-0.04), s.accent, RED);
      seam(ctx, [[0, py(0.0)], [CELL, py(0.0)]], 3); // shoulder
      if (!s.flag) return;
      // a Norwegian flag on the shoulder
      const x = side - 40;
      const y = py(-0.03);
      const w = 80;
      const h = py(-0.1) - y;
      ctx.fillStyle = '#ba0c2f';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + w * 0.27, y, w * 0.2, h);
      ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
      ctx.fillStyle = '#00205b';
      ctx.fillRect(x + w * 0.32, y, w * 0.1, h);
      ctx.fillRect(x, y + h * 0.43, w, h * 0.14);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
    },

    fore(ctx, s, py, side, look) {
      cloth(ctx, s, s.suit);
      const cuff = py(-0.225);
      const glove = py(-0.27);
      if (s.stripes) stripes(ctx, side, 0, cuff, css(s.accent));
      if (look.modelled) {
        // a modelled hand, with fingers: a glove with a band at the wrist, a coloured back and a darker palm
        ctx.fillStyle = css(s.glove);
        ctx.fillRect(0, cuff, CELL, CELL - cuff);
        ctx.fillStyle = css(mix(s.glove, [0, 0, 0], 0.32));
        ctx.fillRect(CELL - side - 100, py(-0.262), 200, CELL); // the palm faces the body
        ctx.fillStyle = css(s.knit ? s.accent : s.gloveBack);
        ctx.fillRect(0, cuff, CELL, py(-0.25) - cuff);
        if (s.knit) for (let x = 6; x < CELL; x += 12) seam(ctx, [[x, cuff], [x, py(-0.25)]], 1.5); // a ribbed cuff
        ctx.fillStyle = css(s.gloveBack);
        rounded(ctx, side - 58, py(-0.284), 116, py(-0.34) - py(-0.284), 16);
        ctx.fill();
        seam(ctx, [[0, py(-0.25)], [CELL, py(-0.25)]], 2);
        return;
      }
      ctx.fillStyle = css(s.knit ? s.accent : s.dark);
      ctx.fillRect(0, cuff, CELL, glove - cuff);
      if (s.knit) for (let x = 6; x < CELL; x += 12) seam(ctx, [[x, cuff], [x, glove]], 1.5); // a ribbed cuff
      // the glove: a coloured back of the hand, darker fingertips
      ctx.fillStyle = css(s.glove);
      ctx.fillRect(0, glove, CELL, CELL - glove);
      ctx.fillStyle = css(s.gloveBack);
      rounded(ctx, side - 70, glove + 10, 140, py(-0.33) - glove - 6, 14);
      ctx.fill();
      ctx.fillStyle = css(mix(s.glove, [0, 0, 0], 0.55));
      ctx.fillRect(0, py(-0.345), CELL, CELL - py(-0.345));
      for (let x = 32; x < CELL; x += 64) seam(ctx, [[x, py(-0.3)], [x, CELL]], 2);
    },

    helmet(ctx, s, py, side, look) {
      const style = look.helmet;
      const strapTop = py(0.09);
      const strapBottom = py(0.05);
      if (style === 'cap1924') {
        // the poster's white knitted cap: ribs up from a turned-up brim, a soft crown, the ears covered
        ctx.fillStyle = css([238, 234, 224]);
        ctx.fillRect(0, 0, CELL, CELL);
        for (let x = 4; x < CELL; x += 10) seam(ctx, [[x, 0], [x, CELL]], 1.2);
        const brim = py(look.modelled ? 0.042 : 0.06);
        ctx.fillStyle = css([226, 220, 206]);
        ctx.fillRect(0, brim - 34, CELL, 34);
        ctx.strokeStyle = 'rgba(120,110,90,0.5)';
        ctx.lineWidth = 2;
        for (const y of [brim - 34, brim]) seam(ctx, [[0, y], [CELL, y]], 2);
        grain(ctx, 0.12);
        return;
      }
      if (style === 'leather1952') {
        // a leather cap: panels sewn from the crown, ear flaps, a buckled strap for the goggles
        ctx.fillStyle = css([118, 76, 44]);
        ctx.fillRect(0, 0, CELL, CELL);
        grain(ctx, 0.14);
        for (let x = 0; x <= CELL; x += CELL / 6) seam(ctx, [[x, 0], [x, strapBottom]], 3);
        ctx.fillStyle = css([84, 52, 30]);
        for (const x of [128, 384]) {
          rounded(ctx, x - 70, strapBottom - 6, 140, CELL, 40);
          ctx.fill();
        }
        ctx.fillStyle = css([52, 34, 22]);
        ctx.fillRect(0, strapTop, CELL, strapBottom - strapTop);
        ctx.fillStyle = css([190, 170, 120]);
        for (const x of [128, 384]) ctx.fillRect(x - 9, strapTop + 2, 18, strapBottom - strapTop - 4); // buckles
        return;
      }
      const metal = style === 'chrome' || style === 'gold';
      const base = style === 'chrome' ? [206, 211, 219] : style === 'gold' ? [226, 184, 60] : WHITE;
      ctx.fillStyle = css(base);
      ctx.fillRect(0, 0, CELL, CELL);
      // a stripe over the top, front to back
      const stripe = (px, colour) => {
        if (look.modelled) return overTheTop(ctx, py, (px / CELL) * 2 * Math.PI * 0.101, colour);
        ctx.fillStyle = colour;
        for (const x of [0, FRONT, CELL]) ctx.fillRect(x - px, 0, px * 2, py(0.1));
      };
      if (metal) {
        // bands of light and dark, as a polished shell picks up the sky and the snow
        const g = ctx.createLinearGradient(0, 0, 0, strapTop);
        g.addColorStop(0, 'rgba(255,255,255,0.55)');
        g.addColorStop(0.45, 'rgba(255,255,255,0)');
        g.addColorStop(0.7, 'rgba(0,0,0,0.22)');
        g.addColorStop(1, 'rgba(255,255,255,0.3)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, CELL, strapTop);
        stripe(7, css(BLACK));
      } else {
        // red, white, blue
        stripe(26, '#ba0c2f');
        stripe(15, '#ffffff');
        stripe(9, '#00205b');
      }
      // decals on the sides
      for (const x of [128, 384]) {
        text(ctx, 'IRIZ', x, py(0.135), '900 34px "Arial Black", Arial, sans-serif', css(BLACK));
        ctx.fillStyle = css(style === 'gold' ? BLACK : NAVY);
        ctx.fillRect(x - 46, py(0.112), 92, 5);
      }
      // the goggle strap (on the modelled head the goggles' frame reaches further back, so its name sits further back too)
      ctx.fillStyle = css(BLACK);
      ctx.fillRect(0, strapTop, CELL, strapBottom - strapTop);
      for (const x of look.modelled ? [100, 412] : [128, 384]) text(ctx, 'VIKERSUND', x, (strapTop + strapBottom) / 2 + 1, '700 17px Arial, Helvetica, sans-serif', 'rgba(255,255,255,0.85)');
      // a dark rim along the lower edge (the modelled shell has a rim of its own)
      if (look.modelled) return;
      ctx.fillStyle = css(GRAPHITE);
      ctx.fillRect(0, py(0.012), CELL, CELL - py(0.012));
    },

    face(ctx, s, py, side, look) {
      ctx.fillStyle = css([226, 178, 148]);
      ctx.fillRect(0, 0, CELL, CELL);
      // warmth in the cheeks, shade under the jaw and on the neck
      for (const x of [FRONT - 62, FRONT + 62]) {
        const g = ctx.createRadialGradient(x, py(0.012), 2, x, py(0.012), 46);
        g.addColorStop(0, 'rgba(214,112,104,0.45)');
        g.addColorStop(1, 'rgba(214,112,104,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, CELL, CELL);
      }
      const under = ctx.createLinearGradient(0, py(-0.035), 0, py(-0.075));
      under.addColorStop(0, 'rgba(120,70,50,0)');
      under.addColorStop(1, 'rgba(120,70,50,0.5)');
      ctx.fillStyle = under;
      ctx.fillRect(0, py(-0.035), CELL, CELL - py(-0.035));
      // the nose's shadow, and a mouth: a thin line, not lips
      ctx.fillStyle = 'rgba(150,90,70,0.35)';
      ctx.fillRect(FRONT - 9, py(0.016), 18, 5);
      ctx.strokeStyle = 'rgba(120,52,48,0.85)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(FRONT - 19, py(-0.006));
      ctx.quadraticCurveTo(FRONT, py(-0.009), FRONT + 19, py(-0.006));
      ctx.stroke();
      // the chin strap, down both cheeks and under the chin
      ctx.strokeStyle = css(look.helmet === 'leather1952' ? [70, 44, 26] : BLACK);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(FRONT - 96, py(0.06));
      ctx.lineTo(FRONT - 62, py(-0.04));
      ctx.lineTo(FRONT + 62, py(-0.04));
      ctx.lineTo(FRONT + 96, py(0.06));
      ctx.stroke();
    },

    boot(ctx, s, py, side, look) {
      ctx.fillStyle = css(s.boot);
      ctx.fillRect(0, 0, CELL, CELL);
      if (s.knit) grain(ctx, 0.12);
      if (look.modelled) {
        // The modelled foot of the boot: a shoe with a sole of its own. The picture is wrapped round the ankle's
        // upright axis, so "across" is the direction from the ankle: the toe in the middle, the heel at the edges.
        // A tongue with laces runs up the instep. The instep's height tells how far forward a row is, and so how
        // wide the tongue has to be drawn there to come out even.
        const instep = [[0.205, 0.03], [0.184, 0.04], [0.152, 0.072], [0.127, 0.108], [0.111, 0.144], [0.099, 0.176], [0.086, 0.2]];
        const forward = (y) => {
          for (let i = 1; i < instep.length; i++) {
            if (y >= instep[i][0]) {
              const [y0, x0] = instep[i - 1];
              const [y1, x1] = instep[i];
              return x0 + ((x1 - x0) * (y0 - Math.min(y0, y))) / (y0 - y1);
            }
          }
          return instep[instep.length - 1][1];
        };
        const half = (y) => (Math.atan(0.02 / forward(y)) / (2 * Math.PI)) * CELL;
        ctx.fillStyle = css(mix(s.boot, [0, 0, 0], s.knit ? 0.3 : 0.13));
        ctx.beginPath();
        for (let y = 0.206; y >= 0.085; y -= 0.004) ctx.lineTo(FRONT - half(y), py(y));
        for (let y = 0.086; y <= 0.207; y += 0.004) ctx.lineTo(FRONT + half(y), py(y));
        ctx.closePath();
        ctx.fill();
        for (const y of [0.186, 0.165, 0.146, 0.13, 0.117, 0.106]) seam(ctx, [[FRONT - half(y) + 2, py(y)], [FRONT + half(y) - 2, py(y)]], 3.5); // laces
        // a heel counter and a band above the sole, in the boot's second colour
        ctx.fillStyle = css(s.bootTrim);
        for (const x of [0, CELL]) {
          rounded(ctx, x - 78, py(0.168), 156, py(0.05) - py(0.168), 30);
          ctx.fill();
        }
        ctx.fillRect(0, py(0.083), CELL, py(0.05) - py(0.083));
        ctx.fillStyle = css(BLACK);
        ctx.fillRect(0, py(0.085), CELL, 3);
        return;
      }
      ctx.fillStyle = css(s.bootTrim);
      ctx.fillRect(0, py(0.19), CELL, py(0.16) - py(0.19)); // collar
      ctx.fillRect(FRONT - 60, py(0.13), 120, py(0.07) - py(0.13)); // toe cap, at the front
      ctx.fillStyle = css(s.knit ? [52, 34, 22] : GRAPHITE);
      for (const y of [0.145, 0.105]) ctx.fillRect(0, py(y) - 5, CELL, 10); // straps
      ctx.fillStyle = css(BLACK);
      ctx.fillRect(0, py(0.05), CELL, CELL - py(0.05)); // sole and binding
    },

    // the ski, seen from above: the tail at the left edge, the tip at the right
    ski(ctx, s, py, side, look) {
      const binding = CELL * (1 / 2.5); // the boot stands 1.0 m from the tail of a 2.5 m ski
      /** Letters along the ski. The picture is stretched thin over a long ski, so they are drawn tall. */
      const along = (str, x, font, colour) => {
        ctx.save();
        ctx.translate(x, CELL / 2);
        ctx.scale(1, 5.2);
        text(ctx, str, 0, 0, font, colour, 'left');
        ctx.restore();
      };
      switch (look.ski) {
        case 'wood1952': {
          ctx.fillStyle = css([156, 102, 54]);
          ctx.fillRect(0, 0, CELL, CELL);
          let seed = 3;
          const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
          for (let i = 0; i < 46; i++) {
            // grain: long streaks, lighter and darker, running the length of the ski
            ctx.fillStyle = rnd() > 0.5 ? `rgba(70,38,14,${0.1 + 0.25 * rnd()})` : `rgba(220,170,110,${0.08 + 0.2 * rnd()})`;
            ctx.fillRect(rnd() * CELL * 0.6, rnd() * CELL, CELL * (0.3 + 0.7 * rnd()), 3 + rnd() * 9);
          }
          ctx.fillStyle = 'rgba(60,34,14,0.55)';
          ctx.fillRect(0, CELL / 2 - 12, CELL, 24); // the groove down the middle
          ctx.fillStyle = css([38, 26, 18]);
          ctx.fillRect(CELL - 34, 0, 34, CELL); // a tarred tip
          ctx.fillRect(binding - 26, 0, 14, CELL); // leather straps
          ctx.fillRect(binding + 30, 0, 14, CELL);
          along('1952', binding + 120, '700 44px Georgia, "Times New Roman", serif', 'rgba(48,26,10,0.85)');
          return;
        }
        case 'wood1924': {
          // ash, oiled, a toe iron and a heel strap (Huitfeldt), three grooves under it
          ctx.fillStyle = css([184, 140, 92]);
          ctx.fillRect(0, 0, CELL, CELL);
          let seed = 5;
          const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
          for (let i = 0; i < 52; i++) {
            ctx.fillStyle = rnd() > 0.5 ? `rgba(90,52,20,${0.1 + 0.22 * rnd()})` : `rgba(235,200,150,${0.08 + 0.18 * rnd()})`;
            ctx.fillRect(rnd() * CELL * 0.6, rnd() * CELL, CELL * (0.3 + 0.7 * rnd()), 3 + rnd() * 8);
          }
          ctx.fillStyle = 'rgba(80,46,18,0.45)';
          ctx.fillRect(0, CELL / 2 - 6, CELL, 12); // the ridge along the top
          ctx.fillStyle = css([70, 70, 74]);
          ctx.fillRect(binding - 4, 0, 30, CELL); // the toe iron
          ctx.fillStyle = css([58, 36, 20]);
          ctx.fillRect(binding + 26, 0, 12, CELL); // the toe strap
          ctx.fillRect(binding - 110, 0, 10, CELL); // the heel strap round the back
          along('1924', binding + 130, 'italic 700 44px Georgia, "Times New Roman", serif', 'rgba(60,32,12,0.8)');
          return;
        }
        case 'retro90': {
          ctx.fillStyle = '#ff3c96';
          ctx.fillRect(0, 0, CELL, CELL);
          ctx.fillStyle = '#00c8be';
          ctx.fillRect(0, 0, binding - 20, CELL);
          // a zigzag across the front, and scattered triangles
          ctx.fillStyle = '#ffe234';
          ctx.beginPath();
          ctx.moveTo(binding, 0);
          for (let i = 0; i <= 12; i++) ctx.lineTo(binding + i * 26, i % 2 ? CELL * 0.72 : CELL * 0.28);
          ctx.lineTo(binding + 12 * 26, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#7b2cff';
          for (const x of [30, 90, 150]) {
            ctx.beginPath();
            ctx.moveTo(x, CELL * 0.2);
            ctx.lineTo(x + 30, CELL * 0.5);
            ctx.lineTo(x, CELL * 0.8);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillRect(CELL - 26, 0, 26, CELL);
          along('TURBO 90', binding + 46, 'italic 900 46px "Arial Black", Arial, sans-serif', '#ffffff');
          return;
        }
        case 'carbon': {
          ctx.fillStyle = css([20, 22, 26]);
          ctx.fillRect(0, 0, CELL, CELL);
          for (let x = -CELL; x < CELL; x += 6) {
            ctx.fillStyle = (x / 6) % 2 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.3)';
            ctx.fillRect(x + CELL, 0, 6, CELL); // weave, read as fine cross-lines at this stretch
          }
          ctx.fillStyle = css(RED);
          ctx.fillRect(0, 36, CELL, 16);
          ctx.fillRect(0, CELL - 52, CELL, 16);
          ctx.fillStyle = css([200, 205, 212]);
          ctx.fillRect(CELL - 20, 0, 20, CELL);
          ctx.fillRect(binding - 30, 0, 6, CELL);
          along('VGP CARBON', binding + 60, '900 38px "Arial Black", Arial, sans-serif', 'rgba(240,242,246,0.92)');
          return;
        }
        default: {
          ctx.fillStyle = css(GRAPHITE);
          ctx.fillRect(0, 0, CELL, CELL);
          ctx.fillStyle = css(YELLOW);
          ctx.fillRect(binding - 24, 0, CELL - binding + 24, CELL);
          ctx.fillStyle = css(BLACK);
          ctx.fillRect(CELL - 22, 0, 22, CELL); // tip
          ctx.fillRect(binding - 30, 0, 8, CELL);
          along('VIKERSUND', binding + 40, '900 54px "Arial Black", Arial, sans-serif', css(BLACK));
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(binding - 24, 30, CELL, 14);
          ctx.fillRect(binding - 24, CELL - 44, CELL, 14);
          ctx.fillStyle = css(WHITE);
          for (let x = 30; x < binding - 60; x += 46) ctx.fillRect(x, CELL / 2 - 70, 14, 140);
          ctx.fillStyle = css(RED);
          ctx.fillRect(0, 0, 12, CELL);
        }
      }
    },
  };

  /** The sides and the running surface of each kind of ski (linear colour, as the shader wants it). */
  const SKI_BODY = {
    vikersund: { edge: [0.012, 0.012, 0.014], base: [0.72, 0.76, 0.8] },
    retro90: { edge: [0.85, 0.85, 0.9], base: [0.9, 0.05, 0.3] },
    wood1952: { edge: [0.16, 0.08, 0.03], base: [0.2, 0.11, 0.05] },
    wood1924: { edge: [0.3, 0.17, 0.07], base: [0.34, 0.2, 0.09] },
    carbon: { edge: [0.01, 0.01, 0.012], base: [0.05, 0.055, 0.065] },
  };
  /** The goggles and the shell's finish for each helmet. */
  const HELMET_FINISH = {
    classic: { lens: 0xff7a1a, lensMetal: 0.55, metalness: 0.05, roughness: 0.28 },
    leather1952: { lens: 0x1f3328, lensMetal: 0.2, metalness: 0, roughness: 0.8 },
    cap1924: { lens: 0xe8e4da, lensMetal: 0, metalness: 0, roughness: 0.95 }, // no goggles: the lens is hidden
    chrome: { lens: 0x2f8cff, lensMetal: 0.7, metalness: 0.62, roughness: 0.2 }, // more than this and it only mirrors the dark sky
    gold: { lens: 0xffb020, lensMetal: 0.7, metalness: 0.9, roughness: 0.2 },
  };

  // ---------- the shader patch ----------

  const VERT_DECL = `
attribute vec3 aRest;
attribute vec4 aKit;
varying vec3 vRest;
varying vec3 vRestN;
varying vec4 vKit;
`;
  const VERT_MAIN = `
vRest = aRest;
vRestN = normal;
vKit = aKit;
`;
  const FRAG_DECL = `
uniform sampler2D uKit;
uniform vec3 uSkiEdge;
uniform vec3 uSkiBase;
varying vec3 vRest;
varying vec3 vRestN;
varying vec4 vKit;
`;
  // vKit = (picture, low, high, kind). kind 0: wrapped round the part's Y axis. 1: a ski, laid on from above.
  // 2: the game's own head, where the skin-coloured shapes take the next picture (the face) and the rest the helmet.
  // 3: no picture, the corner's own colour (a modelled sole, buckle or binding). 4: wrapped like 0, and skin.
  const FRAG_COLOUR = `
float kitCell = floor(vKit.x + 0.5);
vec2 kitUv;
if (vKit.w > 0.5 && vKit.w < 1.5) {
  kitUv = vec2((vRest.x - vKit.y) / (vKit.z - vKit.y), 0.5 - vRest.z / ${SKI_WIDTH.toFixed(3)});
} else {
  kitUv = vec2(0.5 - atan(vRest.z, vRest.x) / 6.2831853, (vRest.y - vKit.y) / (vKit.z - vKit.y));
}
bool kitSkin = vKit.w > 3.5;
bool kitSolid = vKit.w > 2.5 && vKit.w < 3.5;
#ifdef USE_COLOR
  if (vKit.w > 1.5 && vKit.w < 2.5) { kitSkin = vColor.r > vColor.b * 1.35 && vColor.g > 0.15; if (kitSkin) kitCell += 1.0; }
#endif
kitUv = clamp(kitUv, 0.003, 0.997);
vec2 kitAt = vec2((mod(kitCell, ${GRID}.0) + kitUv.x) / ${GRID}.0, 1.0 - (floor(kitCell / ${GRID}.0) + 1.0 - kitUv.y) / ${GRID}.0);
vec3 kitTexel = texture2D(uKit, kitAt).rgb;
if (vKit.w > 0.5 && vKit.w < 1.5) {
  // only the top sheet of the ski carries the picture
  if (vRestN.y < -0.4) kitTexel = uSkiBase;
  else if (vRestN.y < 0.4) kitTexel = uSkiEdge;
}
#ifdef USE_COLOR
  if (kitSolid) kitTexel = vColor.rgb;
#endif
diffuseColor.rgb = kitTexel;
`;
  // skin is never glossy or metallic, whatever the helmet it shares a material with is made of
  const FRAG_ROUGH = `
if (kitSkin) roughnessFactor = 0.78;
if (kitSolid) roughnessFactor = 0.5;
`;
  const FRAG_METAL = `
if (kitSkin || kitSolid) metalnessFactor = 0.0;
`;

  function patchMaterial(material, uniforms) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
        .replace('#include <color_fragment>', FRAG_COLOUR)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${FRAG_METAL}`);
    };
    material.customProgramCacheKey = () => 'vgp-kit-3';
    material.needsUpdate = true;
  }

  // ---------- putting it on the jumper ----------

  vgp.ready((game) => {
    const root = game.scene.getObjectByName('jumperRoot');
    const banners = game.scene.getObjectByName('banners');
    const CanvasTexture = banners?.material?.map?.constructor;
    if (!root || !CanvasTexture) return;

    const meshes = [];
    root.traverse((o) => o.isMesh && meshes.push(o));
    // only the jumper we know: 16 meshes, the second one the lens (no corner colours), the skis over 2 m long
    const known =
      meshes.length === ORDER.length &&
      !meshes[1].geometry.attributes.color &&
      [12, 14].every((i) => {
        meshes[i].geometry.computeBoundingBox();
        const b = meshes[i].geometry.boundingBox;
        return b.max.x - b.min.x > 2;
      });
    if (!known) return;

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = CELL * GRID;
    const ctx = canvas.getContext('2d');
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = 'srgb';
    texture.generateMipmaps = false; // the wrap has a seam at the back, which mipmaps would turn into a visible line
    texture.minFilter = 1006; // LinearFilter
    texture.magFilter = 1006;
    texture.anisotropy = 1;

    const lens = meshes[1].material;
    const helmetMaterial = meshes[0].material;
    const uniforms = {
      uKit: { value: texture },
      uSkiEdge: { value: lens.color.clone() },
      uSkiBase: { value: lens.color.clone() },
    };

    /** Height range (or, for a ski, length range) of each part: what its picture is stretched over. */
    const range = (mesh, role) => {
      mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox;
      return role === 'ski' ? [b.min.x, b.max.x] : [b.min.y, b.max.y];
    };
    const ranges = {}; // by picture name, for the locker's previews
    const modelled = {}; // by picture name: is that part a modelled one (jumper-models.js) or the game's own?

    let wearing = null; // Chamonix 1924: what the event dresses him in, whatever the locker says
    const lookNow = () => wearing || vgp.locker?.current() || { bib: 64, ski: 'vikersund', suit: 'classic', helmet: 'classic' };

    /** Paint one picture into a 512 square at the context's origin. */
    function paintCell(target, name, look) {
      const painter = painters[name.replace(/[LR]$/, '')];
      const [lo, hi] = ranges[name];
      const side = /L$/.test(name) ? 384 : 128; // the outside of a left / right limb, in its picture
      const suit = suitOf(look.suit, look.suitHex || game.settings?.suitColor);
      target.save();
      target.beginPath();
      target.rect(0, 0, CELL, CELL);
      target.clip();
      painter(target, suit, (y) => (1 - (y - lo) / (hi - lo)) * CELL, side, { ...look, modelled: !!modelled[name] });
      target.restore();
    }

    function paint() {
      const look = lookNow();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      meshes.forEach((mesh, i) => {
        const role = ORDER[i];
        if (role === 'lens') return;
        for (const name of role === 'head' ? ['helmet', 'face'] : [role]) {
          ranges[name] = range(mesh, role);
          modelled[name] = !!mesh.geometry.userData.vgpModel;
        }
      });
      for (const [name, cell] of Object.entries(CELLS)) {
        if (!ranges[name]) continue;
        ctx.save();
        ctx.translate((cell % GRID) * CELL, Math.floor(cell / GRID) * CELL);
        paintCell(ctx, name, look);
        ctx.restore();
      }
      texture.needsUpdate = true;

      const body = SKI_BODY[look.ski] || SKI_BODY.vikersund;
      uniforms.uSkiEdge.value.setRGB(...body.edge);
      uniforms.uSkiBase.value.setRGB(...body.base);
      const finish = HELMET_FINISH[look.helmet] || HELMET_FINISH.classic;
      lens.color.setHex(finish.lens);
      lens.roughness = 0.1;
      lens.metalness = finish.lensMetal;
      helmetMaterial.metalness = finish.metalness;
      helmetMaterial.roughness = finish.roughness;
    }

    /**
     * Tell every corner of a geometry which picture it uses, and where it was before the suit's flutter moved it.
     * A modelled part (jumper-models.js) says more with its `aZone`: 0 the part's picture, 1 the corner's own
     * colour, 2 the part's second picture (the face, on the head).
     */
    function tagGeometry(g, role) {
      if (g.attributes.aKit && g.userData.kitFor === role) return;
      const pos = g.attributes.position;
      const Attribute = pos.constructor;
      const [lo, hi] = range({ geometry: g }, role);
      const zone = g.attributes.aZone?.array;
      const kind = role === 'ski' ? 1 : role === 'head' && !zone ? 2 : 0;
      const cell = CELLS[role === 'head' ? 'helmet' : role];
      const kit = new Float32Array(pos.count * 4);
      for (let i = 0; i < pos.count; i++) {
        if (zone?.[i] === 1) kit.set([cell, lo, hi, 3], i * 4);
        else if (zone?.[i] === 2) kit.set([cell + 1, lo, hi, 4], i * 4);
        else kit.set([cell, lo, hi, kind], i * 4);
      }
      g.setAttribute('aRest', new Attribute(Float32Array.from(pos.array), 3));
      g.setAttribute('aKit', new Attribute(kit, 4));
      g.userData.kitFor = role;
    }
    const tagAll = () => meshes.forEach((mesh, i) => ORDER[i] !== 'lens' && tagGeometry(mesh.geometry, ORDER[i]));

    tagAll();
    paint();
    for (const im of LOGOS) if (!im.complete) im.addEventListener('load', () => paint()); // the patches, once their pictures are in
    const materials = new Set(meshes.filter((_, i) => ORDER[i] !== 'lens').map((m) => m.material));
    for (const material of materials) patchMaterial(material, uniforms);

    // The skis lie in the in-run's track, and the game draws the track's dark grooves a little towards the camera
    // (a polygon offset) so they never flicker against the ice: seen from behind that put the grooves over the skis.
    // The skis' material is drawn a little further towards the camera still. (The body shares it: no harm there.)
    const skiMaterial = meshes[ORDER.indexOf('ski')]?.material;
    if (skiMaterial) {
      skiMaterial.polygonOffset = true;
      skiMaterial.polygonOffsetFactor = -6;
      skiMaterial.polygonOffsetUnits = -8;
    }

    // Paint again when the locker's pick or the suit colour changes. The game rebuilds the skis with the suit colour,
    // so they need tagging again then (and every so often, in case that happens some other way).
    vgp.on('locker', paint);
    vgp.on('settings', () => setTimeout(() => { tagAll(); paint(); }, 0));
    setInterval(tagAll, 500);

    /**
     * A small picture of one item, for the locker: the ski from above, the suit's chest, the helmet from the side.
     * Returns a canvas.
     */
    function preview(kind, id) {
      const look = { ...lookNow(), [kind]: id };
      const cell = document.createElement('canvas');
      cell.width = cell.height = CELL;
      const name = kind === 'ski' ? 'ski' : kind === 'suit' ? 'chest' : 'helmet';
      paintCell(cell.getContext('2d'), name, look);
      const out = document.createElement('canvas');
      const c = out.getContext('2d');
      if (kind === 'ski') {
        out.width = 300;
        out.height = 26;
        c.drawImage(cell, 0, 0, CELL, CELL, 0, 0, 300, 26);
      } else if (kind === 'suit') {
        out.width = 150;
        out.height = 150;
        c.drawImage(cell, 96, 60, 320, 320, 0, 0, 150, 150); // the front of the chest
      } else {
        out.width = 150;
        out.height = 110;
        c.drawImage(cell, 228, 0, 284, 330, 0, 0, 150, 110); // front stripe to side decal
      }
      return out;
    }

    vgp.kit = {
      canvas,
      texture,
      paint,
      preview,
      /** The jumper's shapes changed (jumper-models.js swapped them): find the pictures' places again, and repaint. */
      refresh() {
        tagAll();
        paint();
      },
      /** Dress a geometry that is not on the jumper (the skis leaning in the changing room). */
      tagGeometry,
      /**
       * The kit of 1924 on (Chamonix: knitted cap, a sweater in `hex`, wooden skis, no goggles, no bib) or off (the
       * locker's again). Not in the locker's catalogue.
       */
      wear1924(on, hex = '#ba0c2f') {
        wearing = on ? { bib: 0, ski: 'wood1924', suit: 'knit1924', helmet: 'cap1924', suitHex: hex } : null;
        lens.visible = !on;
        paint();
      },
    };
  });
})();
