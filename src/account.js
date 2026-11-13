// The player's avatar: a person icon on a coloured disc, with a green "signed in" dot.
// There is no real login yet; this is the local profile from the forge's wallet (see docs/PRICING.md).

export const AVATARS = [
  ['#ff3d7f', '#ffb238'],
  ['#00c2ff', '#7a3cff'],
  ['#19d38a', '#0a6cf1'],
  ['#ffd23f', '#ee4266'],
  ['#ff6b35', '#6a0572'],
  ['#3bceac', '#540d6e'],
  ['#f72585', '#4361ee'],
  ['#a6e22e', '#0b8a6f'],
];

const PERSON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.6" r="4.2"/><path d="M3.6 21.6c.9-5.1 4.6-7.6 8.4-7.6s7.5 2.5 8.4 7.6z"/></svg><i class="avatar-dot" title="Signed in"></i>';

/** Fill (or refill) an element with the avatar for an index. */
export function paintAvatar(el, index = 0) {
  const [a, b] = AVATARS[index] || AVATARS[0];
  el.classList.add('avatar');
  el.style.setProperty('--a1', a);
  el.style.setProperty('--a2', b);
  if (!el.firstChild) el.innerHTML = PERSON;
  return el;
}

export function avatar(index = 0) {
  return paintAvatar(document.createElement('span'), index);
}
