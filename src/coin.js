// The star coin: the achievements icon, as pixel art (15 x 15), a coin with a star stamped in.
// Its colours come from CSS (.px-o outline, .px-s shade, .px-f fill, .px-h highlight), so one drawing
// serves every tier: wrap it with coin(tier). The shelf's star button has the same drawing in index.html.

export const STAR =
  '<svg class="px-star" viewBox="0 0 15 15" shape-rendering="crispEdges" aria-hidden="true"><path class="px-o" d="M5 0h5v1h-5zM3 1h3v1h-3zM9 1h3v1h-3zM2 2h2v1h-2zM11 2h2v1h-2zM1 3h2v1h-2zM12 3h2v1h-2zM1 4h1v1h-1zM13 4h1v1h-1zM0 5h2v1h-2zM13 5h2v1h-2zM0 6h1v1h-1zM14 6h1v1h-1zM0 7h1v1h-1zM14 7h1v1h-1zM0 8h1v1h-1zM14 8h1v1h-1zM0 9h2v1h-2zM13 9h2v1h-2zM1 10h1v1h-1zM13 10h1v1h-1zM1 11h2v1h-2zM12 11h2v1h-2zM2 12h2v1h-2zM11 12h2v1h-2zM3 13h3v1h-3zM9 13h3v1h-3zM5 14h5v1h-5z"/><path class="px-s" d="M6 1h3v1h-3zM4 2h2v1h-2zM9 2h2v1h-2zM3 3h1v1h-1zM7 3h1v1h-1zM11 3h1v1h-1zM2 4h1v1h-1zM6 4h1v1h-1zM8 4h1v1h-1zM12 4h1v1h-1zM2 5h4v1h-4zM9 5h4v1h-4zM1 6h1v1h-1zM3 6h1v1h-1zM11 6h1v1h-1zM13 6h1v1h-1zM1 7h1v1h-1zM4 7h1v1h-1zM10 7h1v1h-1zM13 7h1v1h-1zM1 8h1v1h-1zM5 8h1v1h-1zM9 8h1v1h-1zM13 8h1v1h-1zM2 9h1v1h-1zM4 9h1v1h-1zM7 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM2 10h1v1h-1zM4 10h1v1h-1zM6 10h1v1h-1zM8 10h1v1h-1zM10 10h1v1h-1zM12 10h1v1h-1zM3 11h3v1h-3zM9 11h3v1h-3zM4 12h2v1h-2zM9 12h2v1h-2zM6 13h3v1h-3z"/><path class="px-f" d="M6 2h3v1h-3zM4 3h3v1h-3zM8 3h3v1h-3zM3 4h3v1h-3zM9 4h3v1h-3zM2 6h1v1h-1zM12 6h1v1h-1zM2 7h2v1h-2zM11 7h2v1h-2zM2 8h3v1h-3zM10 8h3v1h-3zM3 9h1v1h-1zM11 9h1v1h-1zM3 10h1v1h-1zM7 10h1v1h-1zM11 10h1v1h-1zM6 11h3v1h-3zM6 12h3v1h-3z"/><path class="px-h" d="M7 4h1v1h-1zM6 5h3v1h-3zM4 6h7v1h-7zM5 7h5v1h-5zM6 8h3v1h-3zM5 9h2v1h-2zM8 9h2v1h-2zM5 10h1v1h-1zM9 10h1v1h-1z"/></svg>';

/** A star coin tinted by tier (bronze, silver, gold or secret), with a pixel question mark for a hidden secret. */
export function coin(tier, { question = false } = {}) {
  const box = document.createElement('span');
  box.className = `coin m-${tier}`;
  box.innerHTML = STAR + (question ? '<i class="q" aria-hidden="true">?</i>' : '');
  return box;
}
