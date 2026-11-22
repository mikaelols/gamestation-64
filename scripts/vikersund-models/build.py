# Builds the 3D models of Vikersund GP's ski jumper and writes them where the game loads them from.
#
#   "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" --background --factory-startup ^
#       --python scripts/vikersund-models/build.py -- [--only skis|jumper|room] [--render <folder>]
#
# Writes public/games/monsterhoppet/assets/models/skis.vgm, jumper.vgm and room.vgm (the format is described in
# vgpm.py, the reader is public/games/monsterhoppet/mods/jumper-models.js). `--render` also saves check pictures of
# the parts, of the whole jumper standing and of the changing room, to look at before going near the game.
#
#   skis.py   the ski and its binding
#   body.py   boots, legs, hips, chest, arms with gloves, head with helmet and goggles
#   room.py   the changing room's furnishing: lockers, bench, shelf and hooks, boot rack, lamp
#   vgpm.py   the helpers: shapes, the export, the check pictures

import os
import sys

sys.dont_write_bytecode = True  # no __pycache__ next to the scripts

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import vgpm  # noqa: E402

OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'games', 'monsterhoppet', 'assets', 'models'))


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = args[args.index('--only') + 1] if '--only' in args else None
    shots = args[args.index('--render') + 1] if '--render' in args else None
    vgpm.reset_scene()

    if only in (None, 'skis'):
        import skis
        parts = skis.build()
        print('[models]', vgpm.write(os.path.join(OUT, 'skis.vgm'), parts))
        if shots:
            ski = [parts['ski']]
            vgpm.render(os.path.join(shots, 'ski-side.png'), (0.25, 0.08, 0), (0, 0.12, 1), 2.7, (1800, 360), ski)
            vgpm.render(os.path.join(shots, 'ski-top.png'), (0.25, 0, 0), (0, 1, 0.001), 2.7, (1800, 260), ski)
            vgpm.render(os.path.join(shots, 'ski-binding.png'), (0.08, 0.05, 0), (0.5, 0.55, 1), 0.62, (1300, 800), ski)
            vgpm.render(os.path.join(shots, 'ski-tip.png'), (1.25, 0.1, 0), (0.6, 0.6, 1), 0.75, (1300, 800), ski)
            vgpm.render(os.path.join(shots, 'ski-tail.png'), (-0.85, 0.03, 0), (-0.6, 0.6, 1), 0.5, (1300, 800), ski)
        for o in parts.values():
            o.hide_render = True

    if only in (None, 'jumper'):
        import body
        parts = body.build()
        print('[models]', vgpm.write(os.path.join(OUT, 'jumper.vgm'), parts))
        if shots:
            body.check_pictures(parts, shots)
        for o in parts.values():
            o.hide_render = True

    if only in (None, 'room'):
        import room
        parts, meta = room.build()
        print('[models]', vgpm.write(os.path.join(OUT, 'room.vgm'), parts, meta=meta, normals=False))
        if shots:
            room.check_pictures(parts, shots)


main()
