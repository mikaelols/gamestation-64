// Gamestation kit: iso. The maths of a 2:1 isometric map: tiles are diamonds twice as wide as tall.
//
//   import { createIso } from './kit/iso.js';
//
//   const iso = createIso({ tileW: 64, tileH: 32, originX: 320, originY: 60 });
//       originX, originY: where the top corner of tile (0, 0) sits on screen.
//       Positions are in tiles: (2.5, 3.5) is the middle of tile column 2, row 3.
//
//   iso.toScreen(wx, wy, wz = 0)  -> { x, y }   where a point on the map is drawn (wz lifts it, in pixels)
//   iso.toWorld(sx, sy)           -> { x, y }   the map position under a screen point
//   iso.pick(sx, sy)              -> { col, row }  the tile under a screen point
//   iso.depth(wx, wy, wz = 0)     -> number     set as the sprite's depth: things further down the screen draw on top
//   iso.dirToWorld(dx, dy)        -> { x, y }   a screen direction turned into a map direction of length 1,
//                                               so "right" walks right on screen and every direction has the same map speed
//   iso.tileW, iso.tileH
//   Pass `iso` as `space` to createActor() and the actor does all of this by itself.
//
// The returned { x, y } objects are reused: read them before the next call.

export function createIso({ tileW = 64, tileH = 32, originX = 0, originY = 0 } = {}) {
  const hw = tileW / 2;
  const hh = tileH / 2;
  const screen = { x: 0, y: 0 };
  const world = { x: 0, y: 0 };
  const dir = { x: 0, y: 0 };
  const tile = { col: 0, row: 0 };

  return {
    tileW,
    tileH,
    originX,
    originY,
    toScreen(wx, wy, wz = 0) {
      screen.x = originX + (wx - wy) * hw;
      screen.y = originY + (wx + wy) * hh - wz;
      return screen;
    },
    toWorld(sx, sy) {
      const a = (sx - originX) / hw;
      const b = (sy - originY) / hh;
      world.x = (a + b) / 2;
      world.y = (b - a) / 2;
      return world;
    },
    pick(sx, sy) {
      const w = this.toWorld(sx, sy);
      tile.col = Math.floor(w.x);
      tile.row = Math.floor(w.y);
      return tile;
    },
    depth(wx, wy, wz = 0) {
      return (wx + wy) * 100 + wz * 0.01;
    },
    dirToWorld(dx, dy) {
      if (!dx && !dy) {
        dir.x = 0;
        dir.y = 0;
        return dir;
      }
      const scale = Math.min(1, Math.hypot(dx, dy)); // an analog stick pushed half way walks at half speed
      const x = dx / hw + dy / hh;
      const y = dy / hh - dx / hw;
      const len = Math.hypot(x, y) || 1;
      dir.x = (x / len) * scale;
      dir.y = (y / len) * scale;
      return dir;
    },
  };
}
