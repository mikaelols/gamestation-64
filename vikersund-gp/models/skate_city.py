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

BUDGET = {'skCity': 2600, 'skCityWindows': 3200, 'skCityLit': 1200, 'skHills': 900}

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


CHURCH = (-172.0, 34.0)  # a church with a copper spire, past the far end of the home straight
CHIMNEY = (64.0, 152.0)  # a works chimney behind the back straight
HILLS = (430.0, 900.0)  # the wooded hills round the town: their foot and their back, from the oval's middle


def far_town(b, dark, lit):
    """A second row of blocks behind the first, plainer (windows on the two top floors only), a church and a works
    chimney: what stands over the first row's roofs from inside the bowl."""
    snow, glass, lamp = S(SNOW), S('#3a4048'), S('#f0d890')
    spots = []
    for side in (-1, 1):
        x = -118.0
        while x < 150.0:
            w = 22.0 + 12.0 * rnd(len(spots), 21)
            spots.append(((x + w / 2, side * (ROW_Z + 36.0 + 8.0 * rnd(len(spots), 22))), (0.0, -side), w))
            x += w + 5.0 * rnd(len(spots), 23)
    for k in range(7):
        a = math.radians(112.0 + 136.0 * (k + 0.5) / 7)
        r = TURN2_R + 40.0 + 8.0 * rnd(k, 24)
        spots.append(((-sv.HALF + r * math.cos(a), r * math.sin(a)), (-math.cos(a), -math.sin(a)), 26.0 + 8.0 * rnd(k, 25)))
    for j, (c, n, w) in enumerate(spots):
        i = 300 + j
        if math.hypot(c[0] - CHURCH[0], c[1] - CHURCH[1]) < 30.0:
            continue
        for bld in (b, dark, lit):
            bld.frame(c, n)
        floors = 5 if rnd(i, 2) < 0.6 else 6
        h, depth = floors * FLOOR + 1.6, 12.0
        b.bx(-depth, 0.0, 0.0, h, -w / 2, w / 2, S(PLASTER[int(rnd(i, 5) * len(PLASTER)) % len(PLASTER)]))
        rh = 3.2 if rnd(i, 6) < 0.6 else 0.5
        base = [b.vert(q) for q in [(-depth - 0.3, h, -w / 2 - 0.3), (0.3, h, -w / 2 - 0.3), (0.3, h, w / 2 + 0.3), (-depth - 0.3, h, w / 2 + 0.3)]]
        ridge = [b.vert((-depth / 2, h + rh, -w / 2 + 4.0)), b.vert((-depth / 2, h + rh, w / 2 - 4.0))]
        for face in ((base[1], base[0], ridge[0]), (base[3], base[2], ridge[1]), (base[0], base[3], ridge[1], ridge[0]), (base[2], base[1], ridge[0], ridge[1])):
            b.face(face, snow)
        b.face(base, snow)
        cols = max(4, int(w / 3.2))
        for f in (floors - 2, floors - 1):
            for k in range(cols):
                z = -w / 2 + w / cols * (k + 0.5)
                on = rnd(i * 97 + f * 13 + k, 8) < 0.24
                (lit if on else dark).qx(0.02, 1.25 + FLOOR * f, 2.9 + FLOOR * f, z - 0.65, z + 0.65, lamp if on else glass)
    # the church: a nave, a square tower, a copper spire
    brick, copper = S('#9a6a55'), S('#7fa394')
    b.frame(CHURCH, (1.0, 0.0))
    b.bx(-34.0, -6.0, 0.0, 13.0, -8.0, 8.0, brick)
    nave = [b.vert(q) for q in [(-34.3, 13.0, -8.3), (-5.7, 13.0, -8.3), (-5.7, 13.0, 8.3), (-34.3, 13.0, 8.3)]]
    top = [b.vert((-34.3, 20.5, 0.0)), b.vert((-5.7, 20.5, 0.0))]
    for face in ((nave[0], nave[1], top[1], top[0]), (nave[2], nave[3], top[0], top[1]), (nave[1], nave[2], top[1]), (nave[3], nave[0], top[0])):
        b.face(face, snow)
    b.face(nave, snow)
    b.bx(-6.0, 1.0, 0.0, 27.0, -3.5, 3.5, brick)
    b.bx(-6.3, 1.3, 27.0, 27.6, -3.8, 3.8, S('#d8d2c4'))
    sv.venue.stack(b, [(-2.5, 27.6, 0.0, 4.6, 4.6), (-2.5, 31.0, 0.0, 2.6, 2.6), (-2.5, 47.0, 0.0, 0.12, 0.12)], 4, [copper, copper], phase=math.pi / 4, top=copper, bottom=copper)
    for z in (-3.52, 3.52):
        dark.frame(CHURCH, (1.0, 0.0))
        dark.qz(z, -4.0, -1.0, 20.0, 24.5, glass, sign=1 if z > 0 else -1)
    dark.qx(1.02, 20.0, 24.5, -1.5, 1.5, glass)
    # the works chimney
    b.world()
    cx, cz = CHIMNEY
    sv.venue.stack(b, [(cx, 0.0, cz, 2.6, 2.6), (cx, 44.0, cz, 1.5, 1.5), (cx, 44.6, cz, 1.75, 1.75), (cx, 46.0, cz, 1.7, 1.7)], 8,
                   [S('#8f6652'), S('#7a5646'), S('#7a5646')], top=S('#2a2624'), bottom=S('#8f6652'))
    b.bx(cx - 30.0, cx + 8.0, 0.0, 11.0, cz + 4.0, cz + 22.0, S('#9c7a66'))
    b.bx(cx - 30.3, cx + 8.3, 11.0, 11.5, cz + 3.7, cz + 22.3, snow)


def build_hills():
    """The wooded hills round Oslo, far behind the town: a ring of ridges, spruce under snow, white fields at
    their feet. Their own part, so the code can leave its cones out and draw these with the fog."""
    b = Builder()
    n = 96
    r0, r1 = HILLS
    tones = [S('#5d6e69'), S('#6b7a75'), S('#566660'), S('#7a8884')]
    field, crest = S('#eef1f4'), S('#a9b4b2')

    def height(a):
        # highest to the north-west (Holmenkollen's ridge is behind the roofed stand and the far end)
        lift = 0.55 + 0.45 * math.cos(a - math.radians(232.0))
        rough = 0.5 + 0.22 * math.sin(5 * a + 0.7) + 0.16 * math.sin(11 * a + 2.1) + 0.12 * math.sin(23 * a + 4.0)
        return 34.0 + 150.0 * max(0.0, lift) * (0.55 + 0.45 * rough) + 26.0 * rough

    rows = []
    for k in range(n + 1):
        a = 2 * math.pi * k / n
        h = height(a)
        ca, sa = math.cos(a), math.sin(a)
        rr = lambda t, w=0.0: r0 + (r1 - r0) * t + 40.0 * w * math.sin(9 * a + 1.3)
        rows.append([(rr(0.0) * ca, -0.03, rr(0.0) * sa), (rr(0.2, 0.5) * ca, h * 0.12, rr(0.2, 0.5) * sa), (rr(0.5, 0.3) * ca, h * 0.62, rr(0.5, 0.3) * sa),
                     (rr(0.78) * ca, h, rr(0.78) * sa), (rr(1.0) * ca, h * 0.8, rr(1.0) * sa)])
    pick = lambda r, c: field if c == 0 else crest if c == 3 else tones[int(rnd(r * 3 + c, 61) * len(tones)) % len(tones)]
    b.grid(rows, pick, closed=False, flip=True)
    return b.to_object('skHills', sharp=50, fix_normals=False)


def build():
    b = sv.Placed()  # the blocks: closed shapes
    o = sv.Placed()  # the streets
    dark, lit = sv.Placed(), sv.Placed()
    snow, glass, lamp, shop = S(SNOW), S('#3a4048'), S('#f0d890'), S('#5a544c')
    sv.sweep(o, sv.stations(), [(sv.OUTER, 0.0), (STREET, 0.0)], S('#dfe2e4'))
    # the street out from the corner building, between the two blocks that face it
    o.qy(0.0, sv.HALF + sv.R0 + STREET - 0.5, sv.HALF + TURN1_R + 46.0, -12.0, 12.0, S('#dfe2e4'))
    # and the snow of the town beyond, as far as the hills
    sv.sweep(o, sv.stations(), [(STREET, 0.0), (STREET + 60.0, -0.03), (720.0, -0.03)], [S('#e6e9ec'), S('#eef1f4')])
    far_town(b, dark, lit)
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
        'skHills': build_hills(),
    }, {'skateCity': {'street': STREET, 'blocks': len(blocks()), 'church': list(CHURCH), 'chimney': list(CHIMNEY),
                      'hills': {'from': HILLS[0], 'to': HILLS[1]}}}


def check_pictures(parts, folder):
    venue_parts, _ = sv.build()
    sv.check_pictures(venue_parts, folder, extra=list(parts.values()))
    for o in venue_parts.values():
        bpy.data.objects.remove(o)
