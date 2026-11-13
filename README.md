# Gamestation 64

A 3D shelf of cartridges for your browser games. Each game is a folder; the site builds itself from whatever folders exist.

```bash
npm install
```

```bash
npm run dev
```

## Add a game

```bash
npm run new-game "My Game"
```

That creates `public/games/my-game/` with a `game.json`. Then:

1. Copy your game build into the folder. It must contain an `index.html`.
2. Edit `game.json` and remove the `"status": "coming-soon"` line.
3. Optional: add `label.png` for your own cartridge art.
4. `git push`. Vercel redeploys on its own.

While `npm run dev` is running, the shelf reloads whenever you add or edit a game.

### Game folders must use relative paths

Games are served from `/games/my-game/`, not from the site root. Inside your game, load files as `./main.js` or `assets/sprite.png`, never `/main.js`.

| Built with | Setting |
| --- | --- |
| Vite | `base: './'` in `vite.config.js`, then copy `dist/*` |
| Godot, Unity, Construct | Copy the HTML5 / WebGL export as-is |
| Plain HTML | Nothing to change |

### game.json

Only `title` is required.

```json
{
  "title": "My Game",
  "tagline": "One line shown under the title.",
  "description": "Longer text, printed on the back of the cartridge.",
  "genre": "Platformer",
  "players": "1-2",
  "year": 2026,
  "controls": "Arrows to move, Space to jump.",
  "shell": "grey",
  "colors": ["#ff3d7f", "#ffb238"],
  "badge": "New",
  "order": 1
}
```

| Field | What it does |
| --- | --- |
| `shell` | Cartridge plastic. `grey`, `charcoal`, `white`, `red`, `blue`, `green`, `yellow`, `orange`, `purple`, `pink`, `gold`, `silver`, `clear-purple`, `clear-blue`, `clear-green`, `clear-red`, `clear-smoke`, or any hex colour. |
| `colors` | Two colours for the generated label, the title glow and the room light. Picked from the name if left out. |
| `badge` | Short starburst text on the generated label, such as `New`. |
| `order` | Position on the shelf, lowest first. Games without it come last, alphabetically. |
| `status` | `"coming-soon"` shows the cart but blocks launching. A folder with no `index.html` is treated the same way. |
| `labelStyle` | `"prototype"` gives a dev cartridge with a handwritten name. |
| `url` | Launch this address instead of the folder's `index.html`, for a game hosted elsewhere. |
| `launch` | `"navigate"` opens the game as a full page instead of inside the shelf. Use it for games that refuse to run in a frame. |

Folders starting with `_` or `.` are ignored, which is handy for drafts.

### Label art

Add `label.png`, `label.jpg` or `label.webp` to the game folder. The label area is 1024 × 522 pixels; other sizes are cropped to fill. Without a file, a label is generated from the title, colours, genre and player count.

## The room background

Drop your image at `public/bg/room.webp` (`.jpg`, `.png` and `.avif` also work). Until then the site uses a built-in CSS bedroom.

- 16:9, at least 2560 × 1440.
- Generate it sharp. Blur and darkness are set in `src/config.js`, so you can tune them without regenerating.
- Keep the middle calm and fairly dark. The cartridges sit there.
- Avoid real logos, branded consoles and posters of real characters.

Prompt to start from:

> A 1990s boy's bedroom at dusk, wide shot from the doorway, bunk bed with plaid blanket, CRT television glowing on a wooden desk, lava lamp, generic sports and space posters, glow-in-the-dark stars on the ceiling, toys on shelves, warm lamp light mixed with blue TV glow, 35mm film photo, no people, no text, no logos.

`src/config.js` also takes `glows`: soft lights placed over your photo, for example a flickering one where the TV is.

## Deploy to Vercel

1. Put the project on GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Accept the defaults. Vercel detects Vite (`npm run build`, output `dist`).

Every push to the main branch redeploys. `vercel.json` only makes sure game folders are served with a trailing slash.

## Controls

| Action | Keyboard | Mouse / touch | Gamepad |
| --- | --- | --- | --- |
| Browse | ← → (Home, End) | Drag, swipe, scroll, arrows | D-pad or left stick |
| Play | Enter or Space | Click the centre cartridge | A or Start |
| Flip the cartridge | F | Flip button | X or Y |
| Sound on/off | M | Sound button | |
| Back to the shelf | Hold Esc | Eject button, browser Back | Hold Start + Select |

Holding Esc only works for games in this project's `public/games` folder. Games loaded from another site through `url` use the Eject button.

## Where things live

| Path | What |
| --- | --- |
| `public/games/<slug>/` | One game per folder |
| `public/bg/` | The room photo |
| `public/logo.webp` | The logo: shown in the header and moulded into every cartridge, front and back, in the shell's own colour. Transparent background, about 1100 px wide. Its outline and its lighter parts become the raised relief. |
| `src/config.js` | Site name, default game, background blur, attract mode timing |
| `src/cartridge.js` | The 3D cartridge model and shell presets |
| `src/label.js` | Generated front and back labels |
| `src/scene.js` | Carousel layout, lighting and animation |
| `src/main.js` | Page logic: selection, launch, eject |
| `src/audio.js` | Synthesised sound effects |
| `vite.config.js` | Scans the games folder at build time |

The two playable carts (`star-catcher`, `neon-dodge`) and the three coming-soon carts are samples. Delete their folders when your own games are in.
