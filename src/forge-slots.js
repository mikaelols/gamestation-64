// The slot machine screen of the forge. The dice are rolled by the server (server/forge/slots.js);
// this file only draws the cabinet, spins the reels to where the server says they stop, and shows the
// odds and the player's limits honestly. Nothing here decides a result.

import { spriteUrl, FRAMES } from './pixel.js';

const CELL = 76; // px, same as --cell in forge.css
const SPEED = 24; // cells a second while the reels spin
const easeOut = (t) => 1 - (1 - t) ** 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * ctx: { h, mount, ui, getWallet, setWallet, refreshWallet, back, coinText }
 * h is forge.js's element helper, mount puts content in the forge panel, back returns to the wallet.
 */
export async function renderSlots(ctx) {
  const { h, mount, ui, getWallet, setWallet, refreshWallet, back, coinText } = ctx;

  let st;
  try {
    const res = await fetch('/api/forge/slots', { cache: 'no-store' });
    st = await res.json();
    if (!res.ok) throw new Error(st.error || `HTTP ${res.status}`);
  } catch (err) {
    ui?.toast?.(String(err.message || err));
    return;
  }

  await refreshWallet?.(); // the balance may have changed since the wallet screen was drawn

  const N = st.strip.length;
  const sprite = (key, small = false) => h('img', { class: `f-sprite${small ? ' sm' : ''}`, src: spriteUrl(key), alt: '', draggable: 'false' });
  let bet = st.bets[0];
  let busy = false;
  let raf = 0;
  let last = 0;
  const session = { spins: 0, net: 0 };

  // ---------- the cabinet ----------

  const reels = [3, 9, 14].map((start) => {
    const strip = h('div', { class: 'f-strip' }, Array.from({ length: N * 3 }, (_, k) => h('div', { class: 'f-cell' }, sprite(st.strip[k % N]))));
    return { el: h('div', { class: 'f-reel' }, strip), strip, pos: start, mode: 'rest' };
  });
  const place = (r) => {
    const p = ((r.pos % N) + N) % N;
    r.strip.style.transform = `translateY(${-(N + p - 1) * CELL}px)`;
  };
  reels.forEach(place);

  const banner = h('div', { class: 'f-slotbanner', 'aria-live': 'polite' }, 'Pull the lever.');
  const spinBtn = h('button', { class: 'f-go f-spinbtn', type: 'button', onclick: spin }, h('span', {}, 'Spin'));
  const betBox = h('div', { class: 'f-bets', role: 'radiogroup', 'aria-label': 'Bet' });
  const safe = h('div', { class: 'f-safe' });
  const welcome = h('div', { class: 'f-welcome' });
  const confetti = h('div', { class: 'f-conf', 'aria-hidden': 'true' });
  const note = h('div', { class: 'f-slotnote', hidden: true });

  const bulbs = h('div', { class: 'f-bulbs', 'aria-hidden': 'true' }, Array.from({ length: 16 }, (_, i) => h('i', { style: `--i:${i}` })));

  const cabinet = h(
    'div',
    { class: 'f-cabinet' },
    bulbs,
    h('div', { class: 'f-marquee' }, 'Lucky Cartridge'),
    welcome,
    h('div', { class: 'f-reelbox' }, ...reels.map((r) => r.el), h('div', { class: 'f-payline', 'aria-hidden': 'true' }), confetti),
    banner,
    h('div', { class: 'f-slotrow' }, betBox, spinBtn),
    note,
  );

  const oddsRows = st.paytable.map((r) => h('div', { class: 'f-odd', title: r.glyphs }, h('span', { class: 'f-oddg' }, r.combo === 'CC' ? [sprite('C', true), sprite('C', true), h('small', { class: 'f-any' }, '+ any')] : [...r.combo].map((k) => sprite(k, true))), h('b', {}, `×${r.mult}`), h('small', {}, `1 in ${r.odds.toLocaleString()}`)));
  const odds = h(
    'details',
    { class: 'f-odds' },
    h('summary', {}, 'Odds and paytable'),
    h('p', {}, 'One payline: the middle row of the three reels. Three of a kind pays the multiple of your bet shown below. Any two cherries pay ×2. Everything else pays nothing.'),
    h('div', { class: 'f-oddlist' }, oddsRows),
    h(
      'p',
      {},
      `A spin wins about ${Math.round(st.hitRate * 100)} times in 100 and every win pays at least twice the bet. Over many spins the machine pays back ${(st.rtp * 100).toFixed(1)}% of what is bet, so ${(100 - st.rtp * 100).toFixed(1)}% stays with the house: ` +
        'the house wins in the long run, and you should expect to lose coins. The jackpot is ' +
        `1 in ${st.jackpotOdds.toLocaleString()}. The reels are real: the symbols above and below the line are the real neighbours on each reel, and nothing is staged.`,
    ),
  );

  const view = h(
    'div',
    { class: 'f-body f-slotview f-pixel' },
    h('button', { class: 'f-ghost f-back', type: 'button', onclick: back }, '← Back to the wallet'),
    cabinet,
    odds,
    safe,
  );
  for (const [name, make] of Object.entries(FRAMES)) view.style.setProperty(`--frame-${name}`, `url(${make()})`);
  mount(view);

  // ---------- painting ----------

  const wallet = () => getWallet();
  function paintControls() {
    const w = wallet();
    const free = st.welcomeLeft > 0;
    const locked = st.lockedUntil > Date.now();
    const dailyOver = st.daily.left <= 0;
    const broke = !free && w.balance < bet;
    spinBtn.disabled = busy || locked || dailyOver || broke;
    spinBtn.firstChild.textContent = busy ? 'Spinning…' : free ? `Free spin · ${st.welcomeLeft} left` : locked ? 'Closed' : dailyOver ? 'Closed for today' : broke ? `Need ${bet - w.balance} more coins` : `Spin · ${coinText(bet)}`;

    betBox.replaceChildren(
      ...st.bets.map((b) =>
        h('button', {
          type: 'button',
          class: 'f-chip',
          'aria-pressed': String(free ? b === 1 : b === bet),
          disabled: free || busy,
          onclick: () => {
            bet = b;
            ui?.sfx?.tick?.();
            paintControls();
          },
        }, `${b}`),
      ),
      h('span', { class: 'f-betlabel' }, free ? 'Welcome spins are free' : 'coins a spin'),
    );

    welcome.hidden = !free;
    welcome.replaceChildren(
      h('b', {}, `${st.welcomeLeft} of ${st.welcomeSpins} free welcome spins left`),
      h('small', {}, 'Every welcome spin pays something. After that it is a normal machine with the odds below.'),
    );

    const until = st.lockedUntil ? new Date(st.lockedUntil).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const pauseBtn = (label, hours) =>
      h('button', {
        class: 'f-ghost',
        type: 'button',
        onclick: async () => {
          const res = await fetch('/api/forge/slots/pause', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hours }) });
          const data = await res.json();
          if (res.ok) {
            st = data.slots;
            banner.textContent = 'The machine is closed for you. You can come back when the pause ends.';
            banner.className = 'f-slotbanner';
            paintControls();
          }
        },
      }, label);
    safe.replaceChildren(
      h('div', { class: 'f-label' }, 'Play it safe'),
      h(
        'div',
        { class: 'f-safegrid' },
        h('div', {}, h('small', {}, 'Last 24 hours'), h('b', { class: st.daily.net < 0 ? 'minus' : 'plus' }, `${st.daily.net > 0 ? '+' : ''}${st.daily.net} coins`), h('small', {}, `${st.daily.left} left before the daily limit of ${st.daily.limit}`)),
        h('div', {}, h('small', {}, 'This visit'), h('b', { class: session.net < 0 ? 'minus' : session.net > 0 ? 'plus' : '' }, `${session.net > 0 ? '+' : ''}${session.net} coins`), h('small', {}, `${session.spins} spin${session.spins === 1 ? '' : 's'}`)),
        h('div', {}, h('small', {}, 'All paid spins'), h('b', { class: st.lifetime.net < 0 ? 'minus' : st.lifetime.net > 0 ? 'plus' : '' }, `${st.lifetime.net > 0 ? '+' : ''}${st.lifetime.net} coins`), h('small', {}, `${st.lifetime.spins} spins`)),
      ),
      h('p', { class: 'f-hint f-left' }, st.lockedUntil ? `Paused until ${until}. A pause cannot be shortened.` : 'Coins won here are play coins: no cash value, no cash out. If it stops being fun, close the machine for a while:'),
      h('div', { class: 'f-safebtns' }, pauseBtn('Pause 1 hour', 1), pauseBtn('Pause 24 hours', 24), pauseBtn('Pause 7 days', 24 * 7)),
    );
  }
  paintControls();

  // ---------- the reels ----------

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    let active = false;
    for (const r of reels) {
      if (r.mode === 'spin') {
        r.pos += SPEED * dt;
        active = true;
      } else if (r.mode === 'stop') {
        const t = Math.min(1, (now - r.t0) / r.dur);
        r.pos = r.p0 + (r.target - r.p0) * easeOut(t);
        if (t >= 1) {
          r.mode = 'rest';
          r.pos = r.target;
          r.strip.classList.remove('blur');
          r.onStop?.();
        } else active = true;
      }
      place(r);
    }
    raf = active && view.isConnected ? requestAnimationFrame(loop) : 0;
  }
  const startLoop = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };

  function stopReel(r, stop, onStop) {
    const dur = 700;
    r.p0 = r.pos;
    const raw = r.p0 + (SPEED * dur) / 3000;
    r.target = stop + N * Math.ceil((raw - stop) / N);
    r.t0 = performance.now();
    r.dur = dur;
    r.onStop = onStop;
    r.mode = 'stop';
    startLoop();
  }

  function bigConfetti(level) {
    confetti.replaceChildren(
      ...Array.from({ length: level === 3 ? 44 : level === 2 ? 26 : 12 }, () =>
        h('img', { class: 'f-fall', alt: '', src: spriteUrl(Math.random() < 0.7 ? 'coin' : 'spark'), style: `left:${Math.round(Math.random() * 92)}%;animation-delay:${(Math.random() * 0.6).toFixed(2)}s;width:${(Math.random() < 0.5 ? 2 : 3) * (Math.random() < 0.7 ? 12 : 9)}px` }),
      ),
    );
    setTimeout(() => confetti.replaceChildren(), 3200);
  }

  // ---------- a spin ----------

  async function refresh() {
    try {
      const res = await fetch('/api/forge/slots', { cache: 'no-store' });
      if (res.ok) st = await res.json();
    } catch {
      /* keep what we have */
    }
  }

  async function spin() {
    if (busy) return;
    busy = true;
    paintControls();
    banner.className = 'f-slotbanner';
    banner.textContent = '…';
    note.hidden = true;
    for (const r of reels) r.strip.querySelectorAll('.win').forEach((c) => c.classList.remove('win'));
    ui?.sfx?.spinStart?.();
    const t0 = performance.now();
    for (const r of reels) {
      r.mode = 'spin';
      r.strip.classList.add('blur');
    }
    startLoop();

    let data;
    try {
      const res = await fetch('/api/forge/slots/spin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bet }) });
      data = await res.json();
      if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
    } catch (err) {
      // the server said no: stop where we are and say why
      for (const r of reels) {
        r.mode = 'rest';
        r.pos = Math.round(r.pos);
        r.strip.classList.remove('blur');
        place(r);
      }
      banner.className = 'f-slotbanner error';
      banner.textContent = String(err.message || err);
      ui?.sfx?.deny?.();
      busy = false;
      await refresh();
      paintControls();
      return;
    }

    await sleep(Math.max(0, 900 - (performance.now() - t0)));
    await Promise.all(
      reels.map(
        (r, i) =>
          new Promise((resolve) =>
            setTimeout(() => stopReel(r, data.stops[i], () => {
              ui?.sfx?.reelStop?.();
              resolve();
            }), i * 450),
          ),
      ),
    );

    // all three have landed
    if (data.wallet) setWallet(data.wallet);
    st = data.slots;
    session.spins += 1;
    session.net += data.net;
    if (data.payout > 0) {
      reels.forEach((r, i) => r.strip.children[N + data.stops[i]].classList.add('win'));
      const level = data.mult >= 250 ? 3 : data.mult >= 25 ? 2 : 1;
      ui?.sfx?.win?.(level);
      if (level > 1) bigConfetti(level);
      else if (data.mult >= 5) bigConfetti(1);
      banner.className = `f-slotbanner win l${level}`;
      banner.textContent = (level === 3 ? 'JACKPOT! ' : level === 2 ? 'BIG WIN! ' : '') + `+${data.payout} coins` + (data.free ? ' · welcome spin' : ` · ×${data.mult}`);
    } else {
      banner.className = 'f-slotbanner';
      banner.textContent = 'No win this time.';
    }
    if (st.reminderEvery && session.spins % st.reminderEvery === 0) {
      note.hidden = false;
      note.textContent = `You have spun ${session.spins} times this visit and you are ${session.net >= 0 ? `${session.net} coins up` : `${-session.net} coins down`}. Maybe take a break?`;
    }
    busy = false;
    paintControls();
  }
}
