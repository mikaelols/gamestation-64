// Site-wide settings. Edit freely.
export default {
  title: 'Gamestation',
  titleAccent: '64',

  // The cartridge the shelf opens on (its folder name in public/games).
  // A link such as /#/star-catcher always wins over this.
  defaultGame: 'vikersund-gp',
  // Games whose folder was renamed: old slug -> new. Old links still open the game, and what a
  // player kept under the old slug (achievements, label art, the game picked last) moves over.
  renamedGames: { monsterhoppet: 'vikersund-gp' },
  // true = reopen on the game each visitor picked last, instead of defaultGame.
  rememberLastGame: false,

  // The room photo is picked up automatically from public/bg/room.webp
  // (.jpg, .png and .avif work too). Without one, the built-in CSS room is used.
  background: {
    blur: 1,
    // px. Generate the image sharp and tune the blur here.
    brightness: 0.6, // 0..1, how dark the room is behind the cartridges
    // Optional soft light sources layered over YOUR photo, e.g. where the TV is:
    // { x: '78%', y: '58%', size: '34vmax', color: '#7fd6ff', flicker: true }
    glows: [],
    flicker: true,
  },

  // Seconds without input before the shelf starts rolling on its own. 0 = off.
  attractAfter: 30,
  attractEvery: 0,
};
