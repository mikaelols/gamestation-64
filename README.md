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

### Or let Claude build one

On the local dev server the last cartridge is empty. Press start on it to open the **Cartridge Forge**: describe a game, pick options, and an Opus game director and a Sonnet engineer make it, on a small game kit with Phaser 4 under it. It works without an API key in a free demo mode. See [docs/FORGE.md](docs/FORGE.md) for setup, how it works and what it costs, and [docs/PRICING.md](docs/PRICING.md) for the plan to charge for it.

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
| `style` | The look: `Retro pixel`, `Neon vector`, `Cute cartoon`, `Minimal flat` or `Hand-drawn`. The Cartridge Forge sets it on the games it makes and lists games of the same look as examples on its form. |
| `url` | Launch this address instead of the folder's `index.html`, for a game hosted elsewhere. |
| `launch` | `"navigate"` opens the game as a full page instead of inside the shelf. Use it for games that refuse to run in a frame. |

Folders starting with `_` or `.` are ignored, which is handy for drafts.

### Label art

Add `label.png`, `label.jpg` or `label.webp` to the game folder. The label area is 1024 × 522 pixels; other sizes are cropped to fill. Without a file, a label is generated from the title, colours, genre and player count.

**Shiny parts.** Add `label-mask.png` (or `.jpg`, `.webp`) next to it, the same size as the label. Paint white where the label should be shiny, like foil, and black where it should stay matte; grey is in between. The shiny parts get a rainbow shimmer that moves as the cartridge tilts, and a glint that sweeps across now and then.

**Upload from the shelf.** The gear in the top right opens Settings. Pick a game, then choose a front label and a shine mask. They are kept in your browser only (so you see them, nobody else does) and **Reset** goes back to the folder's files. To give every visitor the same art, use the two files above.

### Achievements

The star coin next to **Press start** opens the achievements of the game that is selected, with how many you have earned on it. Each game has its own; the shelf has none of its own. A game with none yet says so, and the coin is hidden on the empty cartridge. Earn every achievement of a game and the coin gets a gold ring and the list says "Cartridge complete".

A game lists its achievements in `game.json`:

```json
"achievements": [
  { "id": "first-wish", "title": "First Wish", "text": "Catch your first star.", "tier": "bronze" },
  { "id": "stargazer", "title": "Stargazer", "text": "Catch 1,000 stars in all.", "tier": "gold", "goal": 1000 },
  { "id": "last-second", "title": "Last Second", "text": "Catch a star a hair above the grass.", "tier": "bronze", "secret": true }
]
```

- `tier` is `bronze` (10 points), `silver` (25) or `gold` (50). It sets the coin's colour and the points.
- `secret: true` hides the title and text until it is earned.
- `goal` makes it count up over many plays: the list shows a bar, and the shelf awards it when the count reaches the goal.

While it is played, a game tells the page that embeds it:

```js
parent.postMessage({ type: 'gs64:achievement', id: 'first-wish' }, '*');      // earned
parent.postMessage({ type: 'gs64:progress', id: 'stargazer', add: 1 }, '*');   // count up (or value: 742 to set it)
```

The shelf draws the popup over the game (so every game looks the same): an unlock drops in at the top with its coin, a goal passing 25, 50 and 75% gets a smaller note, and the last achievement of a game shows "Cartridge complete". Several at once stack.

The `id` only has to be unique inside that game, and sending it again does nothing. A game can also send `title` and `description` for an achievement it did not list. What a player has earned is kept in their browser. Games that open as a full page (`"launch": "navigate"`) cannot report them.

Where the four games report theirs:

- **Star Catcher** and **Neon Dodge**: in their `index.html`.
- **Globe Courier**: `src/gamestation.ts` in the game's own project, listening to its game events. Rebuild the game and copy `dist/` in as usual.
- **Vikersund GP**: `public/games/monsterhoppet/mods/achievements.js`. Its source is not here, so the built `assets/index-*.js` has a one-line hook: the function that scores a jump (the one returning `{ distance, touchdown, judges, windAvg, bonus, ... }`) calls `__gs64jump(result)`. A new build of the game needs that hook again. See "Vikersund GP's mods" below.

### Vikersund GP's mods

Vikersund GP is in the repository only as a built bundle, so its extra features are plain scripts in `public/games/monsterhoppet/mods/` that hook into the running game. Start with the comment at the top of `mods/vgp.js`.

| File | What it adds |
| --- | --- |
| `vgp.js` | The shared base: finds the game, storage, texts in English and Norwegian, dialogs, keys, a per-frame hook. |
| `achievements.js` | Which achievements a jump earns. Kept in the browser and reported to the shelf. |
| `gate.js` | The starting gate: W / S (or the arrows) before pushing off. Each gate lower pays a gate compensation bonus, scaled to the hill size. |
| `record-replay.js` | A hill record the player can move, and a slow-motion side-camera replay when it is beaten. `?replay=1` plays it after every jump. |
| `cosmetics.js` | The locker's catalogue: bib number, skis, suit and helmet styles, and what unlocks them. |
| `jumper-kit.js` | Paints those onto the jumper. |
| `menu.js` | The Achievements and Locker buttons in the main menu, and their screens. |

The bundle itself carries a few small hooks for them, each noted where it is used: the `__gs64jump(result)` call in the scoring function, and `__vgpHillRecord` where the hill is built and in the menu's record tile. A new build of the game needs those again.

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

## How the page opens fast

- **Splash first.** `index.html` carries a few lines of inline CSS and a logo splash, so the very first paint is a deliberate dark screen, never raw markup. The shelf fades in once the room photo, the fonts and the 3D scene (labels drawn, textures uploaded, shaders compiled) are ready. If anything fails, the page is shown anyway after the splash.
- **Everything loads in parallel.** The stylesheet is linked from `index.html` (not imported from the script), and the build preloads the room photo, the logo and the first-screen fonts, so none of them wait for the script to run.
- **Only the first screen is loaded up front.** The Cartridge Forge (script and styles), the plain game list, the account chip, the fonts used only on the back of a cartridge, and the back-label textures all wait until the page is up. The forge is also a separate file, so the shelf never downloads it.
- **three.js is its own file.** It is most of the script and rarely changes, so returning visitors keep it cached when only the shelf code changes.
- **Caching.** `vercel.json` caches everything under `/assets` for a year (the file names change when the content does) and the logo and room photo for a day.
- **Keep the photo light.** The room photo is the heaviest file on the page: save it as a real WebP at quality ~80 (see `public/bg/README.txt`). The untouched original is in `source-art/` and is not deployed.

## On phones and tablets

- **Layout.** Portrait, landscape and small phones (down to 320 px wide) are covered. The header becomes a bigger logo plus two icon buttons; buttons, arrows and the start button are at least 44 px so a thumb hits them; the centre cartridge fills about two thirds of a narrow screen with a peek of its neighbours. The notch and rounded corners are respected, and heights follow the visible area as the browser bars come and go.
- **Touch.** Swipe to roll, tap the centre cartridge (or Start) to play, tap a side cartridge to bring it forward. No double-tap zoom, no pull-to-refresh, no long-press menu, and no hover effects that stick after a tap.
- **Lighter to draw.** On a touch screen the 3D scene skips anti-aliasing (a dense screen does not need it), uses fewer dust particles, drops the blur behind buttons and the moving film grain, and draws 30 frames a second after a few seconds without a touch, going back to full speed on the next one. This saves battery.
- **Sound.** Phones only allow sound after a tap, so the first tap wakes the audio.
- **Full screen.** The Fullscreen button is hidden where the browser cannot do it (Safari on iPhone). To play without browser bars there, use **Share → Add to Home Screen**: `public/manifest.webmanifest` and the icons in `public/icons/` make Gamestation 64 open as a full-screen app.
- **Orientation.** A web page cannot rotate the phone, so a game should work in both portrait and landscape, as Vikersund GP does (it widens its camera and lifts its panels above the thumb controls in portrait). If a game truly needs landscape, it should ask the player to turn the phone.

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
| `src/forge.js`, `server/forge/` | The Cartridge Forge: dashboard and backend (dev server only) |

The two playable carts (`star-catcher`, `neon-dodge`) and the three coming-soon carts are samples. Delete their folders when your own games are in.
