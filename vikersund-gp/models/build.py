# Builds the 3D models of Vikersund GP's ski jumper and writes them where the game loads them from.
#
#   "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" --background --factory-startup ^
#       --python vikersund-gp/models/build.py -- [--only <name>] [--render <folder>]
#
# `--only` takes skis, jumper, room, alpine-gates, alpine-gear, alpine-skier, alpine-venue, alpine-1952, alpine-dh52,
# jumper-1924, chamonix-1924, bob-1924, skate-skater, skate-people, skate-venue, skate-city, drive-cars, drive-town,
# drive-people, drive-landmarks, drive-town-b or drive-cars-b.
#
# Writes public/games/vikersund-gp/assets/models/skis.vgm, jumper.vgm and room.vgm (the format is described in
# vgpm.py, the reader is public/games/vikersund-gp/mods/jumper-models.js). `--render` also saves check pictures of
# the parts, of the whole jumper standing and of the changing room, to look at before going near the game.
#
#   skis.py   the ski and its binding
#   body.py   boots, legs, hips, chest, arms with gloves, head with helmet and goggles
#   room.py   the changing room's furnishing: lockers, bench, shelf and hooks, boot rack, lamp
#   vgpm.py   the helpers: shapes, the export, the check pictures
#
# The alpine events (vikersund-gp/SLALOM.md, section 7) have their own files, alpine-*.vgm, read by mods/alpine-skier.js and
# mods/alpine-world.js:
#   alpine_gates.py   slalom poles and giant slalom gates
#   alpine_gear.py    the skis of 1994 with their bindings, the pole and its slalom guard
#   alpine_body.py    the alpine skier, and `meta.rig`: where his joints are
#   alpine_venue.py   start house, finish, nets, the people and trees beside the course
#   alpine_1952.py    Oslo 1952: the skier's clothes, wooden skis, bamboo poles, flag gates, a timber hut
#   alpine_dh52.py    the 1952 downhill (vikersund-gp/DOWNHILL.md, section 9): control gates, straw bales, snow fence,
#                     rock, birch, the finish and its timekeepers
#
# Chamonix 1924 (vikersund-gp/CHAMONIX.md, section 10):
#   jumper_1924.py    the jumper of 1924 on the game's rig, part for part: jumper-1924.vgm
#   chamonix_1924.py  Le Mont and the medal ceremony: tower, crowd, Coubertin, the band, the Mont Blanc range:
#                     chamonix-1924.vgm
#   bob_1924.py       the four-man bobsleigh (vikersund-gp/BOBSLEIGH.md, section 10): the sled and its moving parts,
#                     the crew, the starter and the officials, boards, the stand, the cableway: bob-1924.vgm
#
# The speed skating at Bislett, Oslo 1952 (vikersund-gp/models/SKATE-MODELS.md), has its own files, skate-*.vgm:
#   skate_body.py     the skater of 1952 on long blades, and `meta.skateRig`: where his joints are
#   skate_people.py   the starter, the lap-board man, the bell man, Princess Ragnhild, podium, flag pole, flame tower
#   skate_venue.py    Bislett stadion round the ice: terraces, the roofed stand, the corner building, masts, lamps
#   skate_city.py     the apartment blocks and streets round the stadium
# The drive to Bislett, Oslo 1952 (vikersund-gp/DRIVE.md, section 10), read by mods/drive-world.js:
#   drive_cars.py     the court's car and the traffic: drive-cars.vgm
#   drive_town.py     house fronts, shops, landmarks, street furniture, snow: drive-town.vgm
#   drive_people.py   walkers in five poses, a kicksled, a constable, guardsmen, the chauffeur: drive-people.vgm
#   drive_landmarks.py  the Palace, Karl Johan's statue, the University, the theatre, the National Gallery, the old
#                     Rikshospitalet, the brewery, St. Olavs plass's ring: drive-landmarks.vgm
#   drive_town_b.py   a second set of house fronts, from two downloaded packs, with pictures on them
#                     (vikersund-gp/models/DRIVE-TOWN-B.md): drive-town-b.vgm and the pictures in drive-town-b/
#   drive_cars_b.py   a second traffic kit, from nine downloaded vehicles (vikersund-gp/models/DRIVE-CARS-B.md):
#                     drive-cars-b.vgm
#   drive_kit.py      what the three share: a mirroring builder, the light worked into the corners, check pictures

import os
import sys

sys.dont_write_bytecode = True  # no __pycache__ next to the scripts

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import vgpm  # noqa: E402

OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'games', 'vikersund-gp', 'assets', 'models'))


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

    # the alpine files, Chamonix 1924's two and the skating files: (name, module)
    for name, module in (('alpine-gates', 'alpine_gates'), ('alpine-gear', 'alpine_gear'), ('alpine-skier', 'alpine_body'),
                         ('alpine-venue', 'alpine_venue'), ('alpine-1952', 'alpine_1952'), ('alpine-dh52', 'alpine_dh52'),
                         ('jumper-1924', 'jumper_1924'), ('chamonix-1924', 'chamonix_1924'), ('bob-1924', 'bob_1924'),
                         ('skate-skater', 'skate_body'), ('skate-people', 'skate_people'), ('skate-venue', 'skate_venue'),
                         ('skate-city', 'skate_city'),
                         ('drive-cars', 'drive_cars'), ('drive-town', 'drive_town'), ('drive-people', 'drive_people'),
                         ('drive-landmarks', 'drive_landmarks'), ('drive-town-b', 'drive_town_b'),
                         ('drive-cars-b', 'drive_cars_b')):
        if only not in (None, name):
            continue
        if not os.path.exists(os.path.join(HERE, module + '.py')):
            continue
        mod = __import__(module)
        built = mod.build()
        parts, meta = built if isinstance(built, tuple) else (built, None)
        print('[models]', vgpm.write(os.path.join(OUT, name + '.vgm'), parts, meta=meta))
        print('[models]', vgpm.budget_line(parts, mod.BUDGET))
        if shots:
            mod.check_pictures(parts, shots)
        for o in parts.values():
            o.hide_render = True


main()
