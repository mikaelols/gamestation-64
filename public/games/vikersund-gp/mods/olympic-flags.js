// The nations of the Olympic mode and their flags, drawn on a canvas (no picture files).
//
// Each nation has a flag for 1994 and, where it differed, one for 1952: the Canadian Red Ensign, 48 stars for the
// United States, the People's Republic of Bulgaria's emblem, Czechoslovakia for Czechia and Slovakia, the Soviet
// republics' flags for Estonia, Ukraine and Kazakhstan, and Slovenia as a Yugoslav republic. The name follows the era
// too (West Germany in 1952). Everyone can jump in all three Games.
//
// Chamonix 1924 (vikersund-gp/CHAMONIX.md, section 9.2) is a third era: the 48 stars and the Red Ensign as in 1952,
// Czechoslovakia for Czechia and Slovakia, Italy's tricolour with the crowned Savoy shield, the Kingdom of Serbs, Croats
// and Slovenes for Slovenia, the five colours of the Republic of China; Estonia, Bulgaria and Germany as today.
// Ukraine and Kazakhstan keep the flag and name of today until the open question of section 12 is answered.
//
//   vgp.nations.list            every nation, in the order of the grid: { code, strength, name: { en, nb }, name52? }
//   vgp.nations.get(code)
//   vgp.nations.name(code, era) the name in the current language; era is 1924, 1952 or 1994
//   vgp.nations.flag(code, era, width) a new <canvas> with the flag, 3:2
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;

  // strength: how good the nation's jumpers are (0 to 1); the best of each nation jumps at about this skill
  const list = [
    { code: 'NOR', strength: 0.9, name: { en: 'Norway', nb: 'Norge' } },
    { code: 'AUT', strength: 0.9, name: { en: 'Austria', nb: 'Østerrike' } },
    { code: 'GER', strength: 0.88, name: { en: 'Germany', nb: 'Tyskland' }, name52: { en: 'West Germany', nb: 'Vest-Tyskland' } },
    { code: 'JPN', strength: 0.88, name: { en: 'Japan', nb: 'Japan' } },
    { code: 'FIN', strength: 0.88, name: { en: 'Finland', nb: 'Finland' } },
    { code: 'SLO', strength: 0.84, name: { en: 'Slovenia', nb: 'Slovenia' }, name52: { en: 'Slovenia (Yugoslavia)', nb: 'Slovenia (Jugoslavia)' }, name24: { en: 'Slovenia (Kingdom of Serbs, Croats and Slovenes)', nb: 'Slovenia (Kongeriket SKS)' } },
    { code: 'POL', strength: 0.82, name: { en: 'Poland', nb: 'Polen' } },
    { code: 'CZE', strength: 0.8, name: { en: 'Czechia', nb: 'Tsjekkia' }, name52: { en: 'Czechia (Czechoslovakia)', nb: 'Tsjekkia (Tsjekkoslovakia)' }, name24: { en: 'Czechoslovakia', nb: 'Tsjekkoslovakia' } },
    { code: 'SUI', strength: 0.78, name: { en: 'Switzerland', nb: 'Sveits' } },
    { code: 'FRA', strength: 0.72, name: { en: 'France', nb: 'Frankrike' } },
    { code: 'ITA', strength: 0.72, name: { en: 'Italy', nb: 'Italia' } },
    { code: 'USA', strength: 0.7, name: { en: 'United States', nb: 'USA' } },
    { code: 'SWE', strength: 0.7, name: { en: 'Sweden', nb: 'Sverige' } },
    { code: 'CAN', strength: 0.62, name: { en: 'Canada', nb: 'Canada' } },
    { code: 'SVK', strength: 0.62, name: { en: 'Slovakia', nb: 'Slovakia' }, name52: { en: 'Slovakia (Czechoslovakia)', nb: 'Slovakia (Tsjekkoslovakia)' }, name24: { en: 'Slovakia (Czechoslovakia)', nb: 'Slovakia (Tsjekkoslovakia)' } },
    { code: 'KAZ', strength: 0.62, name: { en: 'Kazakhstan', nb: 'Kasakhstan' }, name52: { en: 'Kazakh SSR', nb: 'Kasakhiske SSR' } },
    { code: 'EST', strength: 0.6, name: { en: 'Estonia', nb: 'Estland' }, name52: { en: 'Estonian SSR', nb: 'Estiske SSR' } },
    { code: 'UKR', strength: 0.58, name: { en: 'Ukraine', nb: 'Ukraina' }, name52: { en: 'Ukrainian SSR', nb: 'Ukrainske SSR' } },
    { code: 'BUL', strength: 0.55, name: { en: 'Bulgaria', nb: 'Bulgaria' } },
    { code: 'CHN', strength: 0.5, name: { en: 'China', nb: 'Kina' } },
    // shown in the grid, but cannot be chosen: see the statement in olympics.js
    { code: 'RUS', strength: 0, barred: true, name: { en: 'Russia', nb: 'Russland' } },
    // in the field of the downhill of 1952 only (Antonios Miliordos, DOWNHILL.md 7.1): never picked, never in a field of
    // the jumping or the other alpine events
    { code: 'GRE', strength: 0, barred: true, fieldOnly: true, name: { en: 'Greece', nb: 'Hellas' } },
    // in the field of the four-man bobsleigh of 1924 only (BOBSLEIGH.md 8.1): never picked, never in another field
    { code: 'GBR', strength: 0, barred: true, fieldOnly: true, name: { en: 'Great Britain', nb: 'Storbritannia' } },
    { code: 'BEL', strength: 0, barred: true, fieldOnly: true, name: { en: 'Belgium', nb: 'Belgia' } },
  ];

  // ---------- drawing ----------
  const RED = '#d52b1e';
  const GOLD = '#f6c21c';

  function bandsH(c, w, h, colours, weights) {
    const sum = (weights || colours.map(() => 1)).reduce((a, b) => a + b, 0);
    let y = 0;
    colours.forEach((col, i) => {
      const bh = (h * (weights ? weights[i] : 1)) / sum;
      c.fillStyle = col;
      c.fillRect(0, Math.floor(y), w, Math.ceil(bh) + 1);
      y += bh;
    });
  }
  function bandsV(c, w, h, colours, weights) {
    const sum = (weights || colours.map(() => 1)).reduce((a, b) => a + b, 0);
    let x = 0;
    colours.forEach((col, i) => {
      const bw = (w * (weights ? weights[i] : 1)) / sum;
      c.fillStyle = col;
      c.fillRect(Math.floor(x), 0, Math.ceil(bw) + 1, h);
      x += bw;
    });
  }
  function star(c, cx, cy, r, colour, turn = 0) {
    c.fillStyle = colour;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.4 : r;
      c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
  }
  /** A Nordic cross: fractions of the width and height where the bars start and end. */
  function cross(c, w, h, colour, x0, x1, y0, y1) {
    c.fillStyle = colour;
    c.fillRect(w * x0, 0, w * (x1 - x0), h);
    c.fillRect(0, h * y0, w, h * (y1 - y0));
  }
  function hammerSickle(c, cx, cy, r) {
    c.save();
    c.translate(cx, cy);
    c.strokeStyle = GOLD;
    c.fillStyle = GOLD;
    c.lineCap = 'round';
    c.lineWidth = r * 0.28;
    c.beginPath(); // the sickle's blade
    c.arc(r * 0.05, 0, r * 0.75, -Math.PI * 0.62, Math.PI * 0.62);
    c.stroke();
    c.rotate(-Math.PI / 4); // the hammer
    c.fillRect(-r * 0.12, -r * 0.75, r * 0.24, r * 1.6);
    c.fillRect(-r * 0.42, -r * 0.95, r * 0.84, r * 0.34);
    c.restore();
  }
  function goldText(c, text, x, y, size) {
    c.fillStyle = GOLD;
    c.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(text, x, y);
  }
  function shield(c, cx, cy, s, fill, edge) {
    c.beginPath();
    c.moveTo(cx - s, cy - s);
    c.lineTo(cx + s, cy - s);
    c.lineTo(cx + s, cy + s * 0.3);
    c.quadraticCurveTo(cx + s, cy + s * 1.2, cx, cy + s * 1.5);
    c.quadraticCurveTo(cx - s, cy + s * 1.2, cx - s, cy + s * 0.3);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = Math.max(1, s * 0.14);
      c.stroke();
    }
  }
  function unionJack(c, w, h) {
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    c.fillStyle = '#012169';
    c.fillRect(0, 0, w, h);
    for (const [col, lw] of [['#fff', h * 0.2], ['#c8102e', h * 0.08]]) {
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(w, h);
      c.moveTo(w, 0);
      c.lineTo(0, h);
      c.stroke();
    }
    c.fillStyle = '#fff';
    c.fillRect(w * 0.5 - h * 0.17, 0, h * 0.34, h);
    c.fillRect(0, h * 0.33, w, h * 0.34);
    c.fillStyle = '#c8102e';
    c.fillRect(w * 0.5 - h * 0.1, 0, h * 0.2, h);
    c.fillRect(0, h * 0.4, w, h * 0.2);
    c.restore();
  }
  const LEAF = [[0, -1], [0.18, -0.62], [0.42, -0.74], [0.34, -0.2], [0.62, -0.42], [0.7, -0.24], [0.98, -0.3], [0.86, 0.02], [0.96, 0.12], [0.5, 0.5], [0.56, 0.72], [0.06, 0.64], [0.06, 1]];
  function mapleLeaf(c, cx, cy, s) {
    c.fillStyle = RED;
    c.beginPath();
    for (const [x, y] of LEAF) c.lineTo(cx + x * s, cy + y * s);
    for (const [x, y] of [...LEAF].reverse()) c.lineTo(cx - x * s, cy + y * s);
    c.closePath();
    c.fill();
  }
  function usa(c, w, h, stars48) {
    for (let i = 0; i < 13; i++) {
      c.fillStyle = i % 2 ? '#fff' : '#b22234';
      c.fillRect(0, Math.floor((h * i) / 13), w, Math.ceil(h / 13) + 1);
    }
    const cw = w * 0.42;
    const ch = (h * 7) / 13;
    c.fillStyle = '#3c3b6e';
    c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#fff';
    const dot = (x, y) => {
      c.beginPath();
      c.arc(x, y, Math.max(0.7, h * 0.016), 0, 7);
      c.fill();
    };
    if (stars48) {
      for (let r = 0; r < 6; r++) for (let k = 0; k < 8; k++) dot((cw * (k + 0.5)) / 8, (ch * (r + 0.5)) / 6);
    } else {
      for (let r = 0; r < 9; r++) {
        const n = r % 2 ? 5 : 6;
        for (let k = 0; k < n; k++) dot((cw * (k * 2 + (r % 2 ? 2 : 1))) / 12, (ch * (r + 1)) / 10);
      }
    }
  }
  const sovietRed = (c, w, h) => {
    c.fillStyle = '#cc1010';
    c.fillRect(0, 0, w, h);
  };

  /** One painter per nation: (ctx, w, h, old) where `old` is true for 1952 (and for 1924 where OLD24 says so). */
  const PAINT = {
    // the Netherlands: painted for the 1952 skaters only; not in the list, so it cannot be chosen
    NED(c, w, h) {
      ['#ae1c28', '#ffffff', '#21468b'].forEach((col, i) => {
        c.fillStyle = col;
        c.fillRect(0, (i * h) / 3, w, Math.ceil(h / 3));
      });
    },
    NOR(c, w, h) {
      c.fillStyle = '#ba0c2f';
      c.fillRect(0, 0, w, h);
      cross(c, w, h, '#fff', 6 / 22, 10 / 22, 6 / 16, 10 / 16);
      cross(c, w, h, '#00205b', 7 / 22, 9 / 22, 7 / 16, 9 / 16);
    },
    AUT: (c, w, h) => bandsH(c, w, h, ['#c8102e', '#fff', '#c8102e']),
    GER: (c, w, h) => bandsH(c, w, h, ['#000', '#dd0000', '#ffce00']),
    JPN(c, w, h) {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#bc002d';
      c.beginPath();
      c.arc(w / 2, h / 2, h * 0.3, 0, 7);
      c.fill();
    },
    FIN(c, w, h) {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, w, h);
      cross(c, w, h, '#003580', 5 / 18, 8 / 18, 4 / 11, 7 / 11);
    },
    SLO(c, w, h, old) {
      bandsH(c, w, h, ['#fff', '#0b4ea2', '#e1251b']);
      if (old) {
        star(c, w / 2, h / 2, h * 0.3, GOLD);
        star(c, w / 2, h / 2, h * 0.24, '#e1251b');
      } else {
        shield(c, w * 0.26, h * 0.3, h * 0.13, '#0b4ea2', '#e1251b');
        c.fillStyle = '#fff';
        c.beginPath();
        c.moveTo(w * 0.26 - h * 0.11, h * 0.4);
        c.lineTo(w * 0.26 - h * 0.05, h * 0.3);
        c.lineTo(w * 0.26, h * 0.24);
        c.lineTo(w * 0.26 + h * 0.05, h * 0.3);
        c.lineTo(w * 0.26 + h * 0.11, h * 0.4);
        c.closePath();
        c.fill();
      }
    },
    POL: (c, w, h) => bandsH(c, w, h, ['#fff', '#dc143c']),
    CZE(c, w, h) {
      bandsH(c, w, h, ['#fff', '#d7141a']);
      c.fillStyle = '#11457e';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(w / 2, h / 2);
      c.lineTo(0, h);
      c.closePath();
      c.fill();
    },
    SUI(c, w, h) {
      c.fillStyle = '#da291c';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.fillRect(w / 2 - h * 0.1, h * 0.2, h * 0.2, h * 0.6);
      c.fillRect(w / 2 - h * 0.3, h * 0.4, h * 0.6, h * 0.2);
    },
    FRA: (c, w, h) => bandsV(c, w, h, ['#0055a4', '#fff', '#ef4135']),
    ITA: (c, w, h) => bandsV(c, w, h, ['#009246', '#fff', '#ce2b37']),
    USA: (c, w, h, old) => usa(c, w, h, old),
    SWE(c, w, h) {
      c.fillStyle = '#006aa7';
      c.fillRect(0, 0, w, h);
      cross(c, w, h, '#fecc02', 5 / 16, 7 / 16, 4 / 10, 6 / 10);
    },
    CAN(c, w, h, old) {
      if (old) {
        // the Canadian Red Ensign: the Union Flag in the corner, the arms' shield in the fly
        c.fillStyle = '#c8102e';
        c.fillRect(0, 0, w, h);
        unionJack(c, w / 2, h / 2);
        shield(c, w * 0.75, h * 0.48, h * 0.15, '#fff', GOLD);
        c.fillStyle = '#c8102e';
        c.fillRect(w * 0.75 - h * 0.15, h * 0.33, h * 0.15, h * 0.14);
        c.fillStyle = '#1d3f8f';
        c.fillRect(w * 0.75, h * 0.47, h * 0.15, h * 0.13);
        c.fillStyle = '#2e7d32';
        c.fillRect(w * 0.75 - h * 0.05, h * 0.6, h * 0.1, h * 0.07);
      } else {
        bandsV(c, w, h, ['#d80621', '#fff', '#d80621'], [1, 2, 1]);
        mapleLeaf(c, w / 2, h / 2, h * 0.36);
      }
    },
    SVK(c, w, h, old) {
      if (old) return PAINT.CZE(c, w, h);
      bandsH(c, w, h, ['#fff', '#0b4ea2', '#ee1c25']);
      const cx = w * 0.3;
      shield(c, cx, h * 0.42, h * 0.19, '#ee1c25', '#fff');
      c.fillStyle = '#fff';
      c.fillRect(cx - h * 0.025, h * 0.27, h * 0.05, h * 0.36);
      c.fillRect(cx - h * 0.09, h * 0.33, h * 0.18, h * 0.045);
      c.fillRect(cx - h * 0.12, h * 0.43, h * 0.24, h * 0.045);
      c.fillStyle = '#0b4ea2';
      c.beginPath();
      c.arc(cx, h * 0.68, h * 0.09, Math.PI, 0);
      c.fill();
    },
    KAZ(c, w, h, old) {
      if (old) {
        sovietRed(c, w, h);
        hammerSickle(c, w * 0.16, h * 0.22, h * 0.13);
        goldText(c, 'ҚАЗАҚ ССР', w * 0.08, h * 0.5, h * 0.15);
        return;
      }
      c.fillStyle = '#00afca';
      c.fillRect(0, 0, w, h);
      c.fillStyle = GOLD;
      c.fillRect(w * 0.05, h * 0.06, w * 0.05, h * 0.88);
      c.beginPath();
      c.arc(w * 0.55, h * 0.42, h * 0.15, 0, 7);
      c.fill();
      c.strokeStyle = GOLD;
      c.lineWidth = Math.max(1, h * 0.025);
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        c.beginPath();
        c.moveTo(w * 0.55 + Math.cos(a) * h * 0.19, h * 0.42 + Math.sin(a) * h * 0.19);
        c.lineTo(w * 0.55 + Math.cos(a) * h * 0.26, h * 0.42 + Math.sin(a) * h * 0.26);
        c.stroke();
      }
      c.lineWidth = Math.max(1.5, h * 0.05); // the eagle under the sun
      c.beginPath();
      c.moveTo(w * 0.33, h * 0.7);
      c.quadraticCurveTo(w * 0.45, h * 0.86, w * 0.55, h * 0.74);
      c.quadraticCurveTo(w * 0.65, h * 0.86, w * 0.77, h * 0.7);
      c.stroke();
    },
    EST(c, w, h, old) {
      if (old) {
        sovietRed(c, w, h);
        hammerSickle(c, w * 0.16, h * 0.22, h * 0.13);
        goldText(c, 'ENSV', w * 0.08, h * 0.5, h * 0.17);
        return;
      }
      bandsH(c, w, h, ['#0072ce', '#000', '#fff']);
    },
    UKR(c, w, h, old) {
      if (old) {
        bandsH(c, w, h, ['#cc1010', '#38b6e8'], [2, 1]);
        star(c, w * 0.16, h * 0.1, h * 0.06, GOLD);
        hammerSickle(c, w * 0.16, h * 0.3, h * 0.13);
        return;
      }
      bandsH(c, w, h, ['#0057b7', '#ffd700']);
    },
    BUL(c, w, h, old) {
      bandsH(c, w, h, ['#fff', '#00966e', '#d62612']);
      if (old) {
        // the People's Republic's emblem at the hoist, on the white stripe
        const cx = w * 0.14;
        const cy = h * 0.17;
        c.fillStyle = GOLD;
        c.beginPath();
        c.arc(cx, cy, h * 0.13, 0, 7);
        c.fill();
        c.fillStyle = '#2a6fc9';
        c.beginPath();
        c.arc(cx, cy, h * 0.09, 0, 7);
        c.fill();
        c.fillStyle = GOLD; // the lion, as a small mark
        c.fillRect(cx - h * 0.035, cy - h * 0.03, h * 0.07, h * 0.08);
        star(c, cx, cy - h * 0.115, h * 0.04, '#d62612');
      }
    },
    CHN(c, w, h) {
      c.fillStyle = '#de2910';
      c.fillRect(0, 0, w, h);
      star(c, w * 0.17, h * 0.25, h * 0.15, '#ffde00');
      for (const [x, y] of [[0.33, 0.1], [0.4, 0.2], [0.4, 0.35], [0.33, 0.45]]) star(c, w * x, h * y, h * 0.05, '#ffde00', 0.4);
    },
    GBR(c, w, h) {
      // the Union flag: the blue field, the saltires (white, then red), the cross of St George on white
      c.fillStyle = '#012169';
      c.fillRect(0, 0, w, h);
      c.lineCap = 'butt';
      c.strokeStyle = '#fff';
      c.lineWidth = h * 0.2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(w, h);
      c.moveTo(w, 0);
      c.lineTo(0, h);
      c.stroke();
      c.strokeStyle = '#c8102e';
      c.lineWidth = h * 0.067;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(w, h);
      c.moveTo(w, 0);
      c.lineTo(0, h);
      c.stroke();
      c.fillStyle = '#fff';
      c.fillRect(w / 2 - h / 6, 0, h / 3, h);
      c.fillRect(0, h / 3, w, h / 3);
      c.fillStyle = '#c8102e';
      c.fillRect(w / 2 - h / 10, 0, h / 5, h);
      c.fillRect(0, h * 0.4, w, h * 0.2);
    },
    BEL: (c, w, h) => bandsV(c, w, h, ['#1a1a1a', '#fdda24', '#ef3340']),
    GRE(c, w, h) {
      // the flag of 1952 (as today): nine stripes, blue and white, a white cross in the blue canton
      const blue = '#0d5eaf';
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i % 2 ? '#fff' : blue;
        c.fillRect(0, Math.floor((i * h) / 9), w, Math.ceil(h / 9) + 1);
      }
      const s = (5 * h) / 9;
      c.fillStyle = blue;
      c.fillRect(0, 0, s, s);
      c.fillStyle = '#fff';
      c.fillRect(0, (2 * h) / 9, s, h / 9);
      c.fillRect((2 * h) / 9, 0, h / 9, s);
    },
    RUS(c, w, h, old) {
      if (old) {
        sovietRed(c, w, h);
        goldText(c, 'РСФСР', w * 0.07, h * 0.2, h * 0.17);
        return;
      }
      bandsH(c, w, h, ['#fff', '#0039a6', '#d52b1e']);
    },
  };

  // 1924: these nations fly the flag they had in 1952; PAINT24 has the ones that were different again; the rest as today
  const OLD24 = new Set(['USA', 'CAN', 'CZE', 'SVK']);
  const PAINT24 = {
    ITA(c, w, h) {
      // the Kingdom of Italy: the tricolour with the Savoy shield (a white cross on red, a blue border) and its crown
      bandsV(c, w, h, ['#009246', '#fff', '#ce2b37']);
      const cx = w / 2;
      const s = h * 0.17;
      const cy = h * 0.5;
      shield(c, cx, cy - s * 0.25, s, '#1d4fa0');
      shield(c, cx, cy - s * 0.25, s * 0.82, '#ce2b37');
      c.fillStyle = '#fff';
      c.fillRect(cx - s * 0.16, cy - s * 1.05, s * 0.32, s * 2.05);
      c.fillRect(cx - s * 0.82, cy - s * 0.5, s * 1.64, s * 0.32);
      c.fillStyle = GOLD; // the crown over it
      c.fillRect(cx - s * 0.7, cy - s * 1.62, s * 1.4, s * 0.32);
      for (const k of [-0.6, 0, 0.6]) c.fillRect(cx + k * s - s * 0.12, cy - s * 1.95, s * 0.24, s * 0.4);
    },
    // the Kingdom of Serbs, Croats and Slovenes: blue, white, red
    SLO: (c, w, h) => bandsH(c, w, h, ['#0c4076', '#fff', '#c6363c']),
    // the Republic of China's five colours
    CHN: (c, w, h) => bandsH(c, w, h, ['#de2910', '#ffde00', '#1f5fb4', '#fff', '#111']),
  };

  vgp.nations = {
    list,
    get: (code) => list.find((n) => n.code === code) || null,
    name(code, era) {
      const n = vgp.nations.get(code);
      if (!n && code === 'NED') return vgp.t({ en: 'Netherlands', nb: 'Nederland' }); // the 1952 skaters only
      if (!n) return code;
      if (era === 1924) return vgp.t(n.name24 || n.name);
      return vgp.t(era === 1952 && n.name52 ? n.name52 : n.name);
    },
    flag(code, era, width = 120) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width);
      canvas.height = Math.round((width * 2) / 3);
      canvas.className = 'vgp-flag';
      const ctx = canvas.getContext('2d');
      if (era === 1924 && PAINT24[code]) PAINT24[code](ctx, canvas.width, canvas.height);
      else (PAINT[code] || PAINT.POL)(ctx, canvas.width, canvas.height, era === 1952 || (era === 1924 && OLD24.has(code)));
      return canvas;
    },
  };
})();
