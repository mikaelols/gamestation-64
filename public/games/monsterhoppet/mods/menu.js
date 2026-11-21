// The main menu's extra row: ACHIEVEMENTS (with the count, e.g. 19/20) and LOCKER, and the two screens they open.
(() => {
  'use strict';
  const vgp = window.__vgp;
  if (!vgp) return;
  const { el } = vgp;

  const TEXT = {
    achievements: { en: 'Achievements', nb: 'Prestasjoner' },
    locker: { en: 'Locker', nb: 'Garderobe' },
    points: { en: 'points', nb: 'poeng' },
    secret: { en: 'Secret', nb: 'Hemmelig' },
    secretText: { en: 'Keep jumping to find this one.', nb: 'Fortsett å hoppe for å finne denne.' },
    earned: { en: 'Earned', nb: 'Oppnådd' },
    yourPoints: { en: 'Achievement points', nb: 'Prestasjonspoeng' },
    bib: { en: 'Bib number', nb: 'Startnummer' },
    ski: { en: 'Skis', nb: 'Ski' },
    suit: { en: 'Suit', nb: 'Dress' },
    helmet: { en: 'Helmet', nb: 'Hjelm' },
    wearing: { en: 'Wearing', nb: 'I bruk' },
    lockerHint: { en: 'Unlock more by earning achievements.', nb: 'Lås opp mer ved å oppnå prestasjoner.' },
    turn: { en: 'Drag to turn him', nb: 'Dra for å snu ham' },
    tier: { bronze: { en: 'Bronze', nb: 'Bronse' }, silver: { en: 'Silver', nb: 'Sølv' }, gold: { en: 'Gold', nb: 'Gull' } },
  };
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.7 6.2.8-4.6 4.3 1.2 6.2L12 16.7 6.5 19.8l1.2-6.2L3.1 9.3l6.2-.8z"/></svg>';
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.5a5 5 0 0 1 10 0V10h1.5v10h-13V10zm2 0h6V7.5a3 3 0 0 0-6 0z"/></svg>';
  const icon = (svg, className) => {
    const span = el('span', className);
    span.innerHTML = svg;
    return span;
  };
  const number = (n) => n.toLocaleString(vgp.lang() === 'nb' ? 'nb-NO' : 'en-GB');

  // ---------- the achievements screen ----------

  function openAchievements() {
    const a = vgp.achievements;
    const all = a.all();
    const order = { gold: 0, silver: 1, bronze: 2 };
    all.sort((x, y) => (y.at ? 1 : 0) - (x.at ? 1 : 0) || (order[x.tier] ?? 3) - (order[y.tier] ?? 3));

    const bar = el('div', 'vgp-bar', el('i'));
    bar.firstChild.style.width = `${Math.round((a.count() / Math.max(1, a.total())) * 100)}%`;

    const item = (x) => {
      const hidden = x.secret && !x.at;
      const words = el('div', 'words', [
        el('b', '', hidden ? vgp.t(TEXT.secret) : x.title),
        el('span', '', hidden ? vgp.t(TEXT.secretText) : x.text),
      ]);
      if (x.goal && !x.at) {
        const p = el('div', 'vgp-bar small', el('i'));
        p.firstChild.style.width = `${Math.round((x.have / x.goal) * 100)}%`;
        words.append(p, el('small', '', `${number(x.have)} / ${number(x.goal)}`));
      }
      if (x.at) words.append(el('small', 'when', `${vgp.t(TEXT.earned)} ${new Date(x.at).toLocaleDateString(vgp.lang() === 'nb' ? 'nb-NO' : 'en-GB')}`));
      return el('li', `vgp-ach tier-${x.tier || 'bronze'}${x.at ? ' done' : ''}`, [
        icon(STAR, 'star'),
        words,
        el('div', 'pts', [el('b', 'mb-num', `${x.points}`), el('span', '', vgp.t(TEXT.tier[x.tier] || TEXT.tier.bronze))]),
      ]);
    };

    vgp.sheet({
      title: vgp.t(TEXT.achievements),
      sub: `${a.count()} / ${a.total()} · ${a.points()} / ${a.maxPoints()} ${vgp.t(TEXT.points)}`,
      className: 'vgp-ach-sheet',
      body: [bar, el('ul', 'vgp-ach-list', all.map(item))],
    });
  }

  // ---------- the locker ----------

  function openLocker() {
    const locker = vgp.locker;
    const ui = vgp.ui();
    const body = el('div', 'vgp-locker-body');

    /** The bib number: a plain number field (1 to 99), taken when it is left or Enter is pressed. */
    function bibField(now) {
      const input = el('input', 'vgp-bib-input', [], {
        type: 'number',
        min: '1',
        max: '99',
        step: '1',
        inputmode: 'numeric',
        value: String(now.bib),
        'aria-label': vgp.t(TEXT.bib),
      });
      input.addEventListener('change', () => {
        locker.setBib(input.value);
        render(); // the suit pictures carry the number too
      });
      input.addEventListener('keydown', (ev) => ev.key === 'Enter' && input.blur());
      return el('label', 'vgp-bib', [el('span', '', vgp.t(TEXT.bib)), input, el('small', '', '1–99')]);
    }

    function render() {
      const now = locker.current();
      const pts = vgp.achievements.points();
      body.replaceChildren();
      body.append(el('p', 'vgp-points', [icon(STAR, 'star'), el('b', 'mb-num', String(pts)), el('span', '', vgp.t(TEXT.yourPoints).toLowerCase())]));
      body.append(bibField(now));

      for (const kind of locker.kinds) {
        const cards = locker.catalogue[kind].map((it) => {
          const open = locker.isUnlocked(it);
          const selected = now[kind] === it.id;
          const picture = vgp.kit?.preview ? vgp.kit.preview(kind, it.id) : el('span');
          picture.classList?.add('pic');
          const card = el(
            'button',
            `vgp-item kind-${kind}${selected ? ' sel' : ''}${open ? '' : ' locked'}`,
            [picture, el('b', '', vgp.t(it.name)), open ? null : el('span', 'req', [icon(LOCK, 'lock'), locker.requirement(it)])],
            { type: 'button', 'aria-pressed': String(selected), title: open ? vgp.t(it.note) : locker.requirement(it) },
          );
          if (!open) card.disabled = true;
          card.addEventListener('click', () => locker.pick(kind, it.id) && render());
          return card;
        });
        body.append(el('h3', '', vgp.t(TEXT[kind])), el('div', `vgp-items kind-${kind}`, cards));
      }
      body.append(el('p', 'vgp-hint', vgp.t(TEXT.lockerHint)));
    }

    const offAchievement = vgp.on('achievement', () => render()); // something new may have unlocked
    vgp.room?.enter(); // the jumper stands in the changing room while the locker is open
    ui?.classList.add('vgp-locker-open');
    render();
    const { el: modal } = vgp.sheet({
      title: vgp.t(TEXT.locker),
      className: 'vgp-locker',
      body: [body],
      backdrop: false, // the room behind is for turning the jumper round, not for closing
      onClose: () => {
        offAchievement();
        vgp.room?.leave();
        ui?.classList.remove('vgp-locker-open');
      },
    });

    // drag across the room to turn him
    let from = null;
    modal.addEventListener('pointerdown', (ev) => {
      if (ev.target !== modal) return;
      from = ev.clientX;
      modal.setPointerCapture?.(ev.pointerId);
      modal.classList.add('turning');
    });
    modal.addEventListener('pointermove', (ev) => {
      if (from == null) return;
      vgp.room?.turnBy(ev.clientX - from);
      from = ev.clientX;
    });
    const stop = () => {
      from = null;
      modal.classList.remove('turning');
    };
    modal.addEventListener('pointerup', stop);
    modal.addEventListener('pointercancel', stop);
    modal.append(el('div', 'vgp-turn-hint', vgp.t(TEXT.turn)));
  }

  // ---------- the menu row ----------

  vgp.ready(() => {
    let tries = 0;
    const wait = setInterval(() => {
      const buttons = document.querySelector('.menu-buttons');
      if (!buttons) {
        if (++tries > 100) clearInterval(wait);
        return;
      }
      clearInterval(wait);

      const achLabel = el('span');
      const achCount = el('b', 'vgp-count mb-num');
      const lockerLabel = el('span');
      const ach = el('button', 'mb-btn sec vgp-ach-btn', [achLabel, achCount], { type: 'button' });
      const lockerBtn = el('button', 'mb-btn sec', [lockerLabel], { type: 'button' });
      buttons.append(el('div', 'menu-row vgp-row', [ach, lockerBtn]));

      const paint = () => {
        const a = vgp.achievements;
        achLabel.textContent = vgp.t(TEXT.achievements);
        lockerLabel.textContent = vgp.t(TEXT.locker);
        achCount.textContent = a && a.total() ? `${a.count()}/${a.total()}` : '';
      };
      ach.addEventListener('click', () => vgp.achievements && openAchievements());
      lockerBtn.addEventListener('click', () => vgp.locker && openLocker());
      vgp.on('achievement', paint);
      vgp.on('lang', paint);
      paint();
    }, 100);
  });
})();
