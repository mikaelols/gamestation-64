// The page every generated game is wrapped in. Written by the forge, never by the AI, so the
// contract is always the same: one <canvas id="game">, then ./main.js as an ES module.
//
// The small inline script reports crashes to the dashboard while the forge playtests the game in a
// hidden frame. When the game runs on its own (no parent window) it does nothing.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * The page of a game built on the Gamestation kit: the same contract, plus the engine, which is a
 * plain script so that `Phaser` is a global before any module runs. The kit sizes the canvas
 * itself (whole-number zoom for pixel art), so the page does not stretch it.
 */
export function kitShell(title, bg = '#0b0a24') {
  return gameShell(title, bg)
    .replace('canvas { display: block; width: 100%; height: 100%; touch-action: none; outline: none; }', 'canvas { display: block; touch-action: none; outline: none; }')
    .replace('    <script type="module" src="./main.js"></script>', '    <script src="./kit/phaser.min.js"></script>\n    <script type="module" src="./main.js"></script>');
}

export function gameShell(title, bg = '#0b0a24') {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no" />
    <title>${esc(title)}</title>
    <style>
      html, body { margin: 0; height: 100%; overflow: hidden; background: ${esc(bg)}; }
      canvas { display: block; width: 100%; height: 100%; touch-action: none; outline: none; }
    </style>
    <script>
      (function () {
        if (parent === window) return;
        var send = function (m) { try { parent.postMessage(Object.assign({ forge: 1 }, m), '*'); } catch (e) {} };
        addEventListener('error', function (e) {
          var t = e.target;
          if (t && t !== window && (t.src || t.href)) return send({ kind: 'error', message: 'Failed to load ' + (t.src || t.href) });
          send({ kind: 'error', message: (e.message || 'Script error') + ' (' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || '?') + ')' });
        }, true);
        addEventListener('unhandledrejection', function (e) {
          send({ kind: 'error', message: 'Unhandled promise rejection: ' + ((e.reason && e.reason.message) || e.reason) });
        });
        var ce = console.error;
        console.error = function () {
          send({ kind: 'console', message: [].slice.call(arguments).map(String).join(' ').slice(0, 300) });
          return ce.apply(console, arguments);
        };
      })();
    </script>
  </head>
  <body>
    <canvas id="game" tabindex="0"></canvas>
    <script type="module" src="./main.js"></script>
  </body>
</html>
`;
}
