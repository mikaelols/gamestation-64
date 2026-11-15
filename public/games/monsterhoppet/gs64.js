// Achievements for Vikersund GP on Gamestation 64. The game's built code calls __gs64jump(result)
// once for each of the player's jumps (a one-line hook in assets/index-*.js, function Sm), and this
// file tells the shelf what was earned. The list is in game.json. If the game is rebuilt, add the
// hook again: wrap the function that returns { distance, touchdown, judges, windAvg, bonus, ... }.
(() => {
  const K = 200; // K-point, m
  const HS = 240; // hill size, m
  const send = (msg) => parent !== window && parent.postMessage(msg, '*');
  const achieve = (id) => send({ type: 'gs64:achievement', id });
  let fallsInARow = 0;

  globalThis.__gs64jump = (r) => {
    if (!r || typeof r.distance !== 'number') return;
    const fell = r.touchdown?.kind === 'fall';
    fallsInARow = fell ? fallsInARow + 1 : 0;
    if (fallsInARow >= 3) achieve('snow-angel');
    if (r.distance > 0) send({ type: 'gs64:progress', id: 'hill-collector', add: Math.round(r.distance) });
    if (r.bonus?.bells > 0) achieve('golden-bell');
    if (fell) return;
    achieve('first-flight');
    if (r.touchdown?.kind === 'telemark') achieve('telemark');
    if (r.distance >= K) achieve('k-point');
    if (r.distance >= HS) achieve('hill-size');
    if (r.beatsHillRecord) achieve('hill-record');
    if (Array.isArray(r.judges) && r.judges.some((j) => j >= 20)) achieve('perfect-20');
    if (r.distance >= K && r.windAvg < -0.5) achieve('tailwind');
  };
})();
