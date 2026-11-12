// Site-wide settings. Edit freely.
export default {
  title: 'Gamestation',
  titleAccent: '64',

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
