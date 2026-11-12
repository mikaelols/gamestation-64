import config from './config.js';

// Light sources for the built-in CSS room (positions match the shapes in index.html).
const FALLBACK_GLOWS = [
  { x: '83%', y: '60%', size: '38vmax', color: '#7fd6ff', flicker: true },
  { x: '71%', y: '63%', size: '17vmax', color: '#ff5ad1', pulse: true },
  { x: '16%', y: '28%', size: '34vmax', color: 'var(--sky-glow)' },
];

function timeOfDay() {
  const h = new Date().getHours();
  if (h >= 7 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'dusk';
  return 'night';
}

export function initRoom(roomImage) {
  const root = document.documentElement;
  const bg = config.background || {};
  root.style.setProperty('--room-blur', `${bg.blur ?? 14}px`);
  root.style.setProperty('--room-brightness', String(bg.brightness ?? 0.62));
  document.body.dataset.time = timeOfDay();

  const inner = document.querySelector('.room-inner');
  const photo = document.querySelector('.room-photo');
  const glowLayer = document.querySelector('.room-glows');

  const setGlows = (glows) => {
    glowLayer.replaceChildren(
      ...glows.map((g) => {
        const el = document.createElement('div');
        el.className = `glow${g.flicker ? ' flicker' : ''}${g.pulse ? ' pulse' : ''}`;
        el.style.left = g.x;
        el.style.top = g.y;
        el.style.width = el.style.height = g.size || '30vmax';
        el.style.setProperty('--c', g.color || '#ffffff');
        return el;
      }),
    );
  };

  // The CSS bedroom (and its lights) only appears when there is no photo, or the photo fails to load.
  const useFallback = () => {
    document.body.classList.add('no-photo');
    setGlows(FALLBACK_GLOWS);
  };

  let loaded = Promise.resolve(false);
  if (roomImage) {
    loaded = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        photo.style.backgroundImage = `url("${roomImage}")`;
        document.body.classList.add('has-photo');
        setGlows(bg.glows || []);
        resolve(true);
      };
      img.onerror = () => {
        useFallback();
        resolve(false);
      };
      img.src = roomImage;
    });
  } else {
    useFallback();
  }

  return {
    /** Resolves true once the photo is showing, false if there is none (or it failed). */
    loaded,
    /** Shift the room slightly against the pointer for a sense of depth. */
    update(px, py) {
      inner.style.transform = `translate3d(${(-px * 16).toFixed(2)}px, ${(-py * 10).toFixed(2)}px, 0)`;
    },
  };
}
