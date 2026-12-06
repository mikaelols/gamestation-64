// Loads the alpine mods (plain classic scripts) into Node. Each one ends with `module.exports = ...` when there is a
// `module`; alpine-course.js asks `require` for the physics. (Not node:vm: its global lookups are many times slower.)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../public/games/monsterhoppet/mods/', import.meta.url));

export function loadAlpine() {
  const loaded = {};
  const req = (name) => {
    const f = name.replace(/^\.\//, '');
    if (!(f in loaded)) {
      const module = { exports: {} };
      new Function('module', 'exports', 'require', readFileSync(dir + f, 'utf8'))(module, module.exports, req);
      loaded[f] = module.exports;
    }
    return loaded[f];
  };
  return { Phys: req('alpine-physics.js'), Course: req('alpine-course.js') };
}
