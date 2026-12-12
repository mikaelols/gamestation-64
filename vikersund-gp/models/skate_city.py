# The town round Bislett stadion, Oslo 1952 (vikersund-gp/models/SKATE-MODELS.md): a ring of four- and five-storey
# apartment blocks with snow on their roofs, and the trodden snow of the streets between them and the stadium.
# They close the view from inside the bowl and dress the shot of the corner building from outside.
#
# The world's frame, as skate_venue.py: metres, +y up, the oval's middle at the origin. The blocks stand along the
# two straights at z = -80 and z = 80, round turn 2 at 80 m from its centre, and round turn 1 at 92 m from its
# centre, where a street is left open in front of the corner building's middle (the outside shot stands in it).
#
# Everything is `solid`. The windows are parts of their own: skCityWindows the dark ones, skCityLit the ones with
# the lamp on, so the code can make those glow at dusk. Only the fronts that face the stadium have windows.

import math
import os
import bpy
import vgpm
import skate_venue as sv
from vgpm import Builder, shade

BUDGET = {'skCity': 1500, 'skCityWindows': 2400, 'skCityLit': 1000}

S = lambda colour: shade('solid', colour)
SNOW = '#f1f4f8'
PLASTER = ['#c9b48e', '#b8866a', '#d1c09a', '#a9735a', '#cfc6b4', '#b49a7a', '#9a8f84', '#c4a47c', '#d8d2c4']
STREET = 62.0  # the streets' snow reaches this far out from the oval's centre line
ROW_Z = 80.0
TURN2_R = 80.0
TURN1_R = 92.0
PLAZA = 21.0  # round turn 1, no block within this many degrees of +x
FLOOR = 3.1


def rnd(i, k=0):
    """A number from 0 to 1 that is the same every time."""
    v = math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return v - math.floor(v)


def blocks():
    """Every block: (where the middle of its front is, the way the front faces, its width, depth, floors, kind)."""
    out = []
    i = 0

    def add(c, n, w):
        nonlocal i
        out.append((c, n, w, 11.0 + 3.0 * rnd(i, 1), 4 if rnd(i, 2) < 0.45 else 5, i))
        i += 1

    for side in (-1, 1):  # along the straights
        x = -64.0
        while x < 60.0:
            w = 19.0 + 9.0 * rnd(i, 3)
            add((x + w / 2, side * ROW_Z), (0.0, -side), w)
            x += w + (0.0 if rnd(i, 4) < 0.5 else 3.5)
    n2 = 9
    for k in range(n2):  # round turn 2
        a = math.radians(100.0 + 160.0 * (k + 0.5) / n2)
        add((-sv.HALF + TURN2_R * math.cos(a), TURN2_R * math.sin(a)), (-math.cos(a), -math.sin(a)), 2 * TURN2_R * math.tan(math.radians(80.0 / n2)) * 0.93)
    for s in (-1, 1):  # round turn 1, either side of the street in front of the corner building
        n1 = 3
        span = (80.0 - PLAZA) / n1
        for k in range(n1):
            a = math.radians(s * (PLAZA + span * (k + 0.5)))
            add((sv.HALF + TURN1_R * math.cos(a), TURN1_R * math.sin(a)), (-math.cos(a), -math.sin(a)), 2 * TURN1_R * math.tan(math.radians(span / 2)) * 0.9)
        # and one each side of that street, further out, facing it
        add((sv.HALF + TURN1_R + 24.0, s * 17.0), (0.0, -s), 30.0)
    return out


def build():
    b = sv.Placed()  # the blocks: closed shapes
    o = sv.Placed()  # the streets
    dark, lit = sv.Placed(), sv.Placed()
    snow, glass, lamp, shop = S(SNOW), S('#3a4048'), S('#f0d890'), S('#5a544c')
    sv.sweep(o, sv.stations(), [(sv.OUTER, 0.0), (STREET, 0.0)], S('#dfe2e4'))
    # the street out from the corner building, between the two blocks that face it
    o.qy(0.0, sv.HALF + sv.R0 + STREET - 0.5, sv.HALF + TURN1_R + 46.0, -12.0, 12.0, S('#dfe2e4'))
    for c, n, w, depth, floors, i in blocks():
        for bld in (b, dark, lit):
            bld.frame(c, n)
        h = floors * FLOOR + 1.6
        tone = PLASTER[int(rnd(i, 5) * len(PLASTER)) % len(PLASTER)]
        b.bx(-depth, 0.0, 0.0, h, -w / 2, w / 2, S(tone))
        if rnd(i, 6) < 0.5:  # a flat roof with a cornice, the snow lying on it
            b.bx(-depth - 0.3, 0.35, h, h + 0.22, -w / 2 - 0.3, w / 2 + 0.3, S('#e3ded2'))
            b.bx(-depth - 0.25, 0.3, h + 0.22, h + 0.5, -w / 2 - 0.25, w / 2 + 0.25, snow)
        else:  # a hipped roof under snow, and two chimneys
            b.bx(-depth - 0.3, 0.35, h, h + 0.16, -w / 2 - 0.3, w / 2 + 0.3, S('#6f6a62'))
            rh = depth * 0.36
            e0, e1, y0 = (-depth - 0.3, 0.35), (-w / 2 - 0.3, w / 2 + 0.3), h + 0.16
            base = [b.vert(q) for q in [(e0[0], y0, e1[0]), (e0[1], y0, e1[0]), (e0[1], y0, e1[1]), (e0[0], y0, e1[1])]]
            mid = (e0[0] + e0[1]) / 2
            ridge = [b.vert((mid, y0 + rh, e1[0] + depth / 2)), b.vert((mid, y0 + rh, e1[1] - depth / 2))]
            for face in ((base[1], base[0], ridge[0]), (base[3], base[2], ridge[1]), (base[0], base[3], ridge[1], ridge[0]), (base[2], base[1], ridge[0], ridge[1])):
                b.face(face, snow)
            b.face(base, snow)
            for z in (-w * 0.25, w * 0.22):
                b.bx(mid - 0.45, mid + 0.45, y0 + rh * 0.4, y0 + rh + 0.9, z - 0.35, z + 0.35, S('#8a6a5a'))
        # the front's windows, floor by floor
        cols = max(3, int(w / 2.7))
        step = w / cols
        shops = rnd(i, 7) < 0.4
        for f in range(floors):
            y = 1.25 + FLOOR * f
            for k in range(cols):
                z = -w / 2 + step * (k + 0.5)
                if f == 0 and shops:
                    dark.qx(0.02, 0.35, 2.75, z - step * 0.4, z + step * 0.4, shop)
                    continue
                on = rnd(i * 97 + f * 13 + k, 8) < 0.26
                (lit if on else dark).qx(0.02, y, y + 1.65, z - 0.6, z + 0.6, lamp if on else glass)
    return {
        'skCity': sv.done('skCity', b, o),
        'skCityWindows': dark.to_object('skCityWindows', sharp=30, merge=0, fix_normals=False),
        'skCityLit': lit.to_object('skCityLit', sharp=30, merge=0, fix_normals=False),
    }, {'skateCity': {'street': STREET, 'blocks': len(blocks())}}


def check_pictures(parts, folder):
    venue_parts, _ = sv.build()
    sv.check_pictures(venue_parts, folder, extra=list(parts.values()))
    for o in venue_parts.values():
        bpy.data.objects.remove(o)
