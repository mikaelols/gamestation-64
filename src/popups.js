// The achievement popups the shelf draws over a game while it is played (in #ach-pops, inside the
// player, so they show in fullscreen too). The shelf draws them, not the game, so they look the same
// in every game: an unlock drops in at the top, a goal passing 25 / 50 / 75% gets a smaller note, and
// earning the last achievement of a game shows "Cartridge complete".

import { TIERS } from './achievements.js';
import { coin } from './coin.js';

const HOLD = { unlock: 4200, progress: 3000, complete: 5200 };
const MAX_ON_SCREEN = 3;

let host = null;
const queue = [];

function el(tag, className, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const c of [].concat(children)) node.append(c);
  return node;
}

function pump() {
  if (!host) return;
  while (queue.length && host.querySelectorAll('.pop:not(.leaving)').length < MAX_ON_SCREEN) {
    const { node, hold } = queue.shift();
    host.append(node);
    setTimeout(() => {
      node.classList.add('leaving');
      node.addEventListener('animationend', () => {
        node.remove();
        pump();
      });
      // reduced motion: no animation to wait for
      setTimeout(() => node.isConnected && (node.remove(), pump()), 600);
    }, hold);
  }
}

function push(node, hold) {
  queue.push({ node, hold });
  pump();
}

export function initPopups(container) {
  host = container;
}

/** An achievement was earned. */
export function showUnlock(a) {
  const tier = TIERS[a.tier] || TIERS.bronze;
  const look = a.secret ? 'secret' : a.tier;
  const node = el('div', `pop t-${look}${a.tier === 'gold' ? ' gold' : ''}`, [
    coin(look),
    el('div', 'w', [
      el('span', 'k', a.secret ? 'Secret unlocked' : 'Achievement unlocked'),
      el('span', 't', a.title),
      ...(a.text ? [el('span', 'd', a.text)] : []),
    ]),
    el('div', 'p', [el('b', '', `+${tier.points}`), tier.name]),
  ]);
  node.setAttribute('role', 'status');
  if (a.tier === 'gold') {
    const sparks = el('div', 'sparks');
    for (let i = 0; i < 10; i++) {
      const s = el('i');
      const ang = (i / 10) * Math.PI * 2;
      s.style.setProperty('--dx', `${Math.round(Math.cos(ang) * 46)}px`);
      s.style.setProperty('--dy', `${Math.round(Math.sin(ang) * 30)}px`);
      sparks.append(s);
    }
    node.prepend(sparks);
  }
  push(node, HOLD.unlock);
}

/** A goal passed 25, 50 or 75%. */
export function showProgress(p) {
  const share = p.have / p.goal;
  const bar = el('div', 'mini', el('i'));
  bar.style.setProperty('--p', `${share * 100}%`);
  const node = el('div', `pop progress t-${p.tier}`, [
    coin(p.tier),
    el('div', 'w', [el('span', 'k', `${Math.floor(share * 100)}% · ${p.have.toLocaleString()} / ${p.goal.toLocaleString()}`), el('span', 't', p.title), bar]),
  ]);
  push(node, HOLD.progress);
}

/** Every listed achievement of a game is earned. */
export function showComplete(c) {
  if (!host) return;
  const node = el('div', 'pop-complete', [
    el('div', 'card', [
      el('div', 'seal', el('span', '', '100%')),
      el('span', 'k', 'Cartridge complete'),
      el('h3', '', c.game),
      el('p', '', `All ${c.total} achievements · ${c.points} points`),
    ]),
  ]);
  node.setAttribute('role', 'status');
  // after the unlock popup that caused it has had its moment
  setTimeout(() => {
    host.append(node);
    setTimeout(() => node.remove(), HOLD.complete + 600);
  }, 1400);
}
