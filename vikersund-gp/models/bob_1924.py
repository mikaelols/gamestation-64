# The four-man bobsleigh of Chamonix 1924 (vikersund-gp/BOBSLEIGH.md, section 10): the sled and its crew, the people
# and the things along the Piste des Pelerins, and the cableway it was laid beside, for mods/bob-world.js. The rules
# are those of the other 1924 file (README, "The alpine models"): metres, +x forward, +y up, +z to the right; a
# part's origin is where the code puts it down or turns it; colour is in the corners (vgpm.shade); texture
# coordinates only on the parts the game paints (the number plates, the cloth, the bib, the boards' faces).
# `meta.bob24` says where things are. The owner's eight stills of the Olympic film (models/reference/bob-1924) are
# the authority for how things look; the cableway is from the photographs of 1911 to 1924 in the history of the
# telepherique des Glaciers at remontees-mecaniques.net (reportage 3869).
#
#   the sled      bobSled24 (frame, rear runners, deck, five seats, foot rests, bow, back rail), bobBogie24 (the
#                 front runners, turning on the king pin), bobWheel24 (turning about its raked column), bobRake24
#                 (the brake, dropping on its pivot), bobPlate24 (two number plates), bobSledIdle24
#   the crew      bobLegs24 (a seated pair of legs, fixed on the sled: one for every man), and the upper bodies that
#                 lean from the seat: bobPilot24 with bobPilotArm24, bobPilotForearm24 and bobBib24, bobMan24, bobManB24,
#                 bobBrakeman24 with bobCloth24; the brakeman running: bobPusher24, bobPusher24B; a crewman after a
#                 crash, on his feet and sitting in the snow: bobManUp24, bobManDown24
#   the people    bobStarter24 and bobHook24, bobBellMan24 and bobBellArm24, bobSoldier24, bobTimers24
#   the boards    bobNotice24 and bobNoticeFace24, bobNameBoard24, bobBanner24 and bobBannerFrame24
#   the track     bobStand24, bobFence24, bobTelPole24, bobPlankWall24, bobCross24, bobShed24, bobStraw24
#   the cableway  bobPylon24, bobTrestle24 (the service line's timber trestle), bobGoodsCar24, bobStation24
#
# The trees, the crowd, the barrier, the flag pole, the range and the village are chamonix-1924.vgm's.

import math
import os
import bpy
from mathutils import Matrix, Vector
import vgpm
import alpine_venue as venue
import chamonix_1924 as c24
from vgpm import Builder, clamp, lerp, shade, rotated
from alpine_venue import stack
from chamonix_1924 import rod, face_to, both, open_box, beam, done, wob

BUDGET = {
    'bobSled24': 620, 'bobBogie24': 140, 'bobWheel24': 90, 'bobRake24': 60, 'bobPlate24': 8,
    'bobLegs24': 200, 'bobPilot24': 380, 'bobPilotArm24': 40, 'bobPilotForearm24': 64, 'bobBib24': 4, 'bobMan24': 380, 'bobManB24': 380,
    'bobBrakeman24': 380, 'bobCloth24': 2, 'bobPusher24': 500, 'bobPusher24B': 500,
    'bobStarter24': 420, 'bobHook24': 28, 'bobBellMan24': 240, 'bobBellArm24': 52, 'bobSoldier24': 280, 'bobTimers24': 320,
    'bobNotice24': 30, 'bobNoticeFace24': 2, 'bobNameBoard24': 12, 'bobBanner24': 4, 'bobBannerFrame24': 40,
    'bobStand24': 180, 'bobFence24': 48, 'bobTelPole24': 60, 'bobPlankWall24': 60, 'bobCross24': 56, 'bobShed24': 120,
    'bobStraw24': 60, 'bobSledIdle24': 160, 'bobPylon24': 240, 'bobTrestle24': 124, 'bobGoodsCar24': 110, 'bobStation24': 260,
    'bobManUp24': 420, 'bobManDown24': 420,
}

S = lambda colour: shade('solid', colour)
SNOW = venue.SNOW
SNOW_SHADE = '#d5dfec'
SKIN = '#e2b294'
ASH = ('#dcc594', '#d2b983', '#e4d0a4')  # the sled's pale wood
ASH_DARK = '#b58f5c'
IRON = '#34373c'
IRON_LIGHT = '#585d66'
SEAT = '#5a4634'
WOOL = '#efebe0'  # the white sweater
WOOL_SHADE = '#ddd7c8'
BREECHES = '#2c2a2f'
STOCKING = '#6c675f'
TURNOVER = '#a8a092'
BOOT = '#2a211b'
SOLE = '#9a968e'  # hobnails
MITT = '#3a342e'
BELT = '#7c5b3b'
TIMBER = c24.TIMBER
BEAM = c24.BEAM
GRANITE = ('#8f9094', '#7f8186', '#9c9da0')

# ---------- the sled (meta.bob24.sled) ----------
SLED = (3.4, 0.72)  # long, over the runners
GAUGE = 0.34  # a runner's middle from the sled's
RAIL_Z = 0.33  # a side rail's middle
RAIL_Y = (0.215, 0.285)
DECK_TOP = 0.28
SEAT_TOP = 0.305
SEATS = (0.40, -0.09, -0.54, -0.99, -1.44)  # where the five men sit, from the pilot back
PIN = (1.15, 0.0, 0.0)  # the king pin, on the snow
PIN_TOP = 0.19  # where the bogie's plate meets the frame
TURN = 20.0  # degrees the bogie turns either way
WHEEL_RATIO = 2.0  # degrees of the wheel for one of the bogie
COLUMN_FOOT = (1.16, 0.28, 0.0)
COLUMN_RAKE = 35.0  # degrees back from upright
COLUMN = 0.54  # from the foot to the wheel's middle
WHEEL_R = 0.17
PIVOT = (-1.38, 0.20, 0.0)  # the rake's axle
RAKE_ARM = 0.31
RAKE_DROP = 22.0
RAKE_Z = 0.285  # its arms and levers, from the middle
LEVER = (0.08, 0.42)  # a lever's grip, from the pivot
PUSH = (-1.67, 0.55, 0.14)  # where a hand pushes on the back rail (and at -z)
PLATE = (0.24, 0.18)  # a number plate
PLATE_AT = (-1.40, 0.40, 0.372)

# ---------- a seated man (meta.bob24.crew), in his seat's frame ----------
HIP = (0.0, 0.09, 0.09)
KNEE = (0.40, 0.27, 0.275)
ANKLE = (0.735, 0.058, 0.327)
HEEL = (0.722, 0.012)
TOE = (0.812, 0.2)
SHOULDER = (0.0, 0.47, 0.2)  # upright; the man's lean turns it about the seat
LEAN = {'bobPilot24': 8.0, 'bobMan24': 24.0, 'bobManB24': 24.0, 'bobBrakeman24': 10.0}  # degrees back, as modelled
HAND_ANGLE = 15.0  # where the pilot's mittens hold the rim, degrees above its middle
ARM = (0.31, 0.34)  # the pilot's upper arm, and his forearm to the middle of the fist
ELBOW = (0.0, -0.8, 0.6)  # where his elbows point: down and out (z for the right arm)
FOLLOW = 15.0  # degrees his hands go round with the wheel before it slips through the mittens
LIMITS = {'forward': 30.0, 'back': 8.0, 'side': 25.0, 'pilotForward': 22.0, 'pilotSide': 12.0}  # how far the game may lean a man from how he is modelled

# the brakeman running (meta.bob24.pusher)
PUSHER_HIP = 0.84
PUSHER_LEAN = -62.0
PUSHER_HANDS = (0.74, 0.55, 0.14)

# the starter and his hook (meta.bob24.starter)
HOOK = 1.9
HOOK_GRIP = 0.865  # from the hook's tip up to the grip
STARTER_GRIP = (0.527, 0.82, 0.16)  # his lower hand on the pole, in his frame
STARTER_HIGH = 1.18  # the height of his upper hand
STARTER_POLE = 18.4  # the pole's lean, degrees about z


def turn(b, i0, axis, degrees, about=(0.0, 0.0, 0.0)):
    """Turn every point made since `i0`."""
    for i in range(i0, len(b.verts)):
        b.verts[i] = rotated(b.verts[i], axis, degrees, about)


def shift(b, i0, d):
    for i in range(i0, len(b.verts)):
        p = b.verts[i]
        b.verts[i] = (p[0] + d[0], p[1] + d[1], p[2] + d[2])


def mirror(b, i0, f0):
    """Mirror in z what was made since point i0 and face f0."""
    for i in range(i0, len(b.verts)):
        p = b.verts[i]
        b.verts[i] = (p[0], p[1], -p[2])
    for k in range(f0, len(b.faces)):
        b.faces[k] = b.faces[k][::-1]


def lean(p, degrees, about=(0.0, 0.0, 0.0)):
    """A point turned back (+) about z."""
    return rotated(p, 'z', degrees, about)


def column_axis():
    a = math.radians(COLUMN_RAKE)
    return (-math.sin(a), math.cos(a), 0.0)


def hub():
    c = column_axis()
    return tuple(COLUMN_FOOT[k] + COLUMN * c[k] for k in range(3))


def rim_point(side, angle=HAND_ANGLE):
    """A point on the wheel's rim with the wheel straight: `side` +1 right, `angle` degrees above its middle."""
    a = math.radians(COLUMN_RAKE)
    up = (math.cos(a), math.sin(a), 0.0)  # in the wheel's plane, forward and up
    h = hub()
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    return (h[0] + WHEEL_R * s * up[0], h[1] + WHEEL_R * s * up[1], side * WHEEL_R * c)


def skid(b, x0, x1, z, wood, iron, tip=0.16, tail=0.025, spans=4):
    """A runner: a wooden skid 4 cm wide shod with iron, turned up at the front (x1)."""
    xs = [x0, x0 + 0.07, x1 - 0.3, x1 - 0.1, x1] if spans == 4 else [x0, x1 - 0.26, x1]
    ys = [tail, 0.0, 0.0, 0.045, tip] if spans == 4 else [0.0, 0.0, tip]
    rows = [[(x, y, z - 0.02), (x, y, z + 0.02), (x, y + 0.075, z + 0.02), (x, y + 0.075, z - 0.02)] for x, y in zip(xs, ys)]
    ids = b.grid(rows, lambda r, c: iron if c == 0 else wood, closed=True)
    b.cap(ids[0], wood)
    b.cap(ids[-1], iron, flip=True)


def ring_tube(b, centre, radius, r, seg, n, mat):
    """A ring lying in the plane y = centre's: `seg` pieces round, a tube of `n` sides."""
    rows = []
    for k in range(seg + 1):
        t = 2 * math.pi * k / seg
        u = (math.cos(t), 0.0, math.sin(t))
        rows.append([(centre[0] + u[0] * (radius + r * math.cos(2 * math.pi * j / n)), centre[1] - r * math.sin(2 * math.pi * j / n),
                      centre[2] + u[2] * (radius + r * math.cos(2 * math.pi * j / n))) for j in range(n)])
    b.grid(rows, mat, closed=True)


def build_sled():
    """The frame of still 4: two ash side rails on iron standards over the fixed rear runners, cross-pieces, a
    plank deck with five slatted seats one behind the other, an iron foot rest for every boot, the bumper bow, a
    low back rail, the bracket of the steering column, the stays of the number plates."""
    b = Builder()
    ash, dark, iron, light = [S(c) for c in ASH], S(ASH_DARK), S(IRON), S(IRON_LIGHT)
    for s in (-1, 1):
        skid(b, -1.56, -0.25, s * GAUGE, dark, iron)
        for x in (-1.42, -0.95, -0.48):  # the standards, and a stay to each
            both(b, [(x - 0.028, 0.07, s * GAUGE), (x + 0.028, 0.07, s * GAUGE), (x + 0.028, RAIL_Y[0], s * RAIL_Z), (x - 0.028, RAIL_Y[0], s * RAIL_Z)], iron)
            both(b, [(x + 0.03, 0.075, s * GAUGE), (x + 0.2, RAIL_Y[0], s * RAIL_Z), (x + 0.17, RAIL_Y[0], s * RAIL_Z), (x + 0.03, 0.1, s * GAUGE)], light)
        a, c = (-1.6, 0.25, s * RAIL_Z), (1.32, 0.25, s * RAIL_Z)
        beam(b, a, c, 0.045, 0.07, ash[0] if s > 0 else ash[2])
        for q, d in ((a, -1), (c, 1)):
            face_to(b, [(q[0], RAIL_Y[0], q[2] - 0.0225), (q[0], RAIL_Y[0], q[2] + 0.0225), (q[0], RAIL_Y[1], q[2] + 0.0225), (q[0], RAIL_Y[1], q[2] - 0.0225)], dark, (d, 0, 0))
    for x in (-1.57, -0.76, 0.05, 0.63):  # the cross-pieces
        beam(b, (x, 0.24, -RAIL_Z), (x, 0.24, RAIL_Z), 0.05, 0.05, ash[1])
    beam(b, (PIN[0], 0.235, -RAIL_Z - 0.0225), (PIN[0], 0.235, RAIL_Z + 0.0225), 0.11, 0.09, dark)  # the king pin's beam
    open_box(b, (-1.6, 0.255, -0.17), (0.66, DECK_TOP, 0.17), ash[1], bottom=True)
    for z0, z1, tone in ((-0.17, -0.058, ash[2]), (0.056, 0.17, ash[0])):  # three planks
        face_to(b, [(-1.6, DECK_TOP + 0.001, z0), (0.66, DECK_TOP + 0.001, z0), (0.66, DECK_TOP + 0.001, z1), (-1.6, DECK_TOP + 0.001, z1)], tone, (0, 1, 0))
    seat, gap = S(SEAT), S('#2b2119')
    for x in SEATS:
        open_box(b, (x - 0.17, DECK_TOP, -0.15), (x + 0.19, SEAT_TOP, 0.15), seat)
        for dx in (-0.055, 0.07):  # the gaps between the slats
            face_to(b, [(x + dx - 0.007, SEAT_TOP + 0.001, -0.15), (x + dx + 0.007, SEAT_TOP + 0.001, -0.15), (x + dx + 0.007, SEAT_TOP + 0.001, 0.15), (x + dx - 0.007, SEAT_TOP + 0.001, 0.15)],
                    gap, (0, 1, 0))
        # a foot rest for each boot: an iron plate the sole is braced on, and its stay down to the rail
        d = Vector((TOE[0] - HEEL[0], TOE[1] - HEEL[1], 0.0)).normalized()
        n = Vector((d.y, -d.x, 0.0))
        heel = Vector((x + HEEL[0], SEAT_TOP + HEEL[1], 0.0))
        p0, p1 = heel + n * 0.06 - d * 0.035, heel + n * 0.06 + d * 0.13
        for s in (-1, 1):
            z = s * ANKLE[2]
            both(b, [(p0.x, p0.y, z - 0.05), (p0.x, p0.y, z + 0.05), (p1.x, p1.y, z + 0.05), (p1.x, p1.y, z - 0.05)], iron)
            both(b, [(p1.x, p1.y, z - 0.012), (p1.x, p1.y, z + 0.012), (p1.x + 0.1, RAIL_Y[1], s * RAIL_Z + 0.012), (p1.x + 0.1, RAIL_Y[1], s * RAIL_Z - 0.012)], light)
    bow = [(1.32, 0.25, -RAIL_Z), (1.52, 0.25, -0.3), (1.65, 0.25, -0.17), (1.7, 0.25, 0.0), (1.65, 0.25, 0.17), (1.52, 0.25, 0.3), (1.32, 0.25, RAIL_Z)]
    rod(b, bow, [0.017] * 7, 3, iron, ref=(0, 1, 0))
    back = [(-1.6, RAIL_Y[1], -0.26), (-1.66, 0.5, -0.245), (PUSH[0], PUSH[1], -0.13), (PUSH[0], PUSH[1], 0.13), (-1.66, 0.5, 0.245), (-1.6, RAIL_Y[1], 0.26)]
    rod(b, back, [0.013] * 6, 3, iron, ref=(1, 0, 0))
    c = column_axis()
    collar = tuple(COLUMN_FOOT[k] + 0.3 * c[k] for k in range(3))
    for s in (-1, 1):  # the column's bracket
        rod(b, [(PIN[0] - 0.03, DECK_TOP, s * 0.2), (collar[0], collar[1], s * 0.012)], [0.01, 0.01], 3, iron, ref=(1, 0, 0))
        x, y, z = PLATE_AT  # a number plate's two stays
        for dx in (-0.08, 0.08):
            both(b, [(x + dx - 0.01, RAIL_Y[1], s * RAIL_Z), (x + dx + 0.01, RAIL_Y[1], s * RAIL_Z), (x + dx + 0.01, y + 0.06, s * (z - 0.004)), (x + dx - 0.01, y + 0.06, s * (z - 0.004))], iron)
        w, h = PLATE
        face_to(b, [(x - w / 2, y - h / 2, s * (z - 0.003)), (x + w / 2, y - h / 2, s * (z - 0.003)), (x + w / 2, y + h / 2, s * (z - 0.003)), (x - w / 2, y + h / 2, s * (z - 0.003))],
                S('#b9b4a6'), (0, 0, -s))  # the plate's back
    return done(b, 'bobSled24', sharp=35)


def build_plate():
    """The two number plates, each facing out. u runs from the reader's left."""
    b = Builder()
    x, y, z = PLATE_AT
    w, h = PLATE
    for s in (-1, 1):
        face_to(b, [(x - w / 2, y - h / 2, s * z), (x + w / 2, y - h / 2, s * z), (x + w / 2, y + h / 2, s * z), (x - w / 2, y + h / 2, s * z)], shade('paint'), (0, 0, s))
    obj = done(b, 'bobPlate24', sharp=30)
    vgpm.set_uv(obj, lambda p, n: ((p[0] - (x - w / 2)) / w if n[2] > 0 else ((x + w / 2) - p[0]) / w, (p[1] - (y - h / 2)) / h))
    return obj


def build_bogie():
    """The front runners on their bolster, turning on the king pin. The origin is on the pin's axis, on the snow."""
    b = Builder()
    dark, iron, light = S(ASH_DARK), S(IRON), S(IRON_LIGHT)
    for s in (-1, 1):
        skid(b, -0.55, 0.5, s * GAUGE, dark, iron, tip=0.17)
        both(b, [(0.05, 0.11, s * 0.2), (0.34, 0.075, s * GAUGE), (0.3, 0.075, s * GAUGE), (0.02, 0.11, s * 0.16)], light)  # a brace
    beam(b, (0.0, 0.1125, -GAUGE - 0.03), (0.0, 0.1125, GAUGE + 0.03), 0.09, 0.075, S(ASH[1]))
    for s in (-1, 1):
        z = s * (GAUGE + 0.03)
        face_to(b, [(-0.045, 0.075, z), (0.045, 0.075, z), (0.045, 0.15, z), (-0.045, 0.15, z)], dark, (0, 0, s))
    stack(b, [(0, 0.15, 0, 0.11, 0.11), (0, PIN_TOP, 0, 0.11, 0.11)], 6, iron, top=light)  # the turning plate
    rod(b, [(-0.5, 0.05, -GAUGE), (-0.5, 0.05, GAUGE)], [0.011, 0.011], 3, iron, ref=(1, 0, 0))
    rod(b, [(0.4, 0.1, -GAUGE), (0.4, 0.1, GAUGE)], [0.011, 0.011], 3, iron, ref=(1, 0, 0))
    return done(b, 'bobBogie24', sharp=35)


def build_wheel():
    """The steering wheel on its raked column, with the drum at its foot. The origin is where the column meets
    the frame; it turns about the column."""
    b = Builder()
    iron, light, wood = S(IRON), S(IRON_LIGHT), S('#6b4a2e')
    ids = stack(b, [(0, 0.02, 0, 0.065, 0.065), (0, 0.15, 0, 0.065, 0.065)], 5, light, top=iron, bottom=iron)
    rod(b, [(0, 0.0, 0), (0, COLUMN, 0)], [0.014, 0.012], 3, iron, ref=(1, 0, 0))
    ring_tube(b, (0, COLUMN, 0), WHEEL_R, 0.015, 8, 3, wood)
    for k in range(4):
        t = math.pi / 4 + math.pi / 2 * k
        u, v = (math.cos(t), math.sin(t)), (-math.sin(t), math.cos(t))
        both(b, [(v[0] * 0.012, COLUMN, v[1] * 0.012), (-v[0] * 0.012, COLUMN, -v[1] * 0.012),
                 (u[0] * WHEEL_R - v[0] * 0.01, COLUMN, u[1] * WHEEL_R - v[1] * 0.01), (u[0] * WHEEL_R + v[0] * 0.01, COLUMN, u[1] * WHEEL_R + v[1] * 0.01)], light)
    turn(b, 0, 'z', COLUMN_RAKE)
    return done(b, 'bobWheel24', sharp=40)


def build_rake():
    """The brake: a toothed iron bar on two arms behind the last seat, a lever up each side of the brakeman. The
    origin is the middle of its axle; turned + about z the teeth go down into the snow."""
    b = Builder()
    iron, light, wood = S(IRON), S(IRON_LIGHT), S('#6b4a2e')
    rod(b, [(0, 0, -RAKE_Z), (0, 0, RAKE_Z)], [0.012, 0.012], 3, iron, ref=(1, 0, 0))
    for s in (-1, 1):
        rod(b, [(0, 0, s * RAKE_Z), (-RAKE_ARM, 0, s * RAKE_Z)], [0.012, 0.012], 3, iron)
        lx, ly = LEVER
        rod(b, [(0, 0, s * RAKE_Z), (lx * 0.74, ly * 0.74, s * RAKE_Z), (lx * 1.12, ly * 1.12, s * RAKE_Z)], [0.011, 0.011, 0.017], 3, [iron, wood])
    beam(b, (-RAKE_ARM, 0, -0.3), (-RAKE_ARM, 0, 0.3), 0.032, 0.032, light)
    for k in range(5):
        z = -0.24 + 0.12 * k
        both(b, [(-RAKE_ARM - 0.005, -0.012, z - 0.035), (-RAKE_ARM - 0.005, -0.012, z + 0.035), (-RAKE_ARM - 0.025, -0.12, z)], iron)
    return done(b, 'bobRake24', sharp=40)


def build_sled_idle():
    """A waiting sled, whole and simple: rails, four runners, deck and seat, bow, wheel."""
    b = Builder()
    ash, dark, iron = S(ASH[0]), S(ASH_DARK), S(IRON)
    for s in (-1, 1):
        for x0, x1 in ((-1.56, -0.25), (0.6, 1.65)):
            xs, ys = [x0, x1 - 0.26, x1], [0.0, 0.0, 0.16]
            rows = [[(x, y, s * GAUGE - 0.02), (x, y, s * GAUGE + 0.02), (x, y + 0.075, s * GAUGE + 0.02), (x, y + 0.075, s * GAUGE - 0.02)] for x, y in zip(xs, ys)]
            b.grid(rows, lambda r, c: iron if c == 0 else dark, closed=True)
            xm = (x0 + x1) / 2 - 0.1
            both(b, [(xm - 0.03, 0.07, s * GAUGE), (xm + 0.03, 0.07, s * GAUGE), (xm + 0.03, RAIL_Y[0], s * RAIL_Z), (xm - 0.03, RAIL_Y[0], s * RAIL_Z)], iron)
        beam(b, (-1.6, 0.25, s * RAIL_Z), (1.32, 0.25, s * RAIL_Z), 0.045, 0.07, ash)
    open_box(b, (-1.6, 0.255, -0.17), (0.66, DECK_TOP, 0.17), S(ASH[1]))
    open_box(b, (-1.6, DECK_TOP, -0.15), (0.58, SEAT_TOP, 0.15), S(SEAT))
    for a, c in (((1.32, 0.25, -RAIL_Z), (1.62, 0.25, -0.2)), ((1.62, 0.25, -0.2), (1.62, 0.25, 0.2)), ((1.62, 0.25, 0.2), (1.32, 0.25, RAIL_Z))):
        both(b, [(a[0], 0.235, a[2]), (c[0], 0.235, c[2]), (c[0], 0.265, c[2]), (a[0], 0.265, a[2])], iron)
    i0 = len(b.verts)
    rod(b, [(0, 0.0, 0), (0, COLUMN, 0)], [0.016, 0.013], 3, iron, ref=(1, 0, 0))
    r0, r1 = WHEEL_R - 0.018, WHEEL_R + 0.012
    for k in range(6):
        t0, t1 = math.pi / 3 * k, math.pi / 3 * (k + 1)
        both(b, [(r0 * math.cos(t0), COLUMN, r0 * math.sin(t0)), (r1 * math.cos(t0), COLUMN, r1 * math.sin(t0)),
                 (r1 * math.cos(t1), COLUMN, r1 * math.sin(t1)), (r0 * math.cos(t1), COLUMN, r0 * math.sin(t1))], S('#6b4a2e'))
    turn(b, i0, 'z', COLUMN_RAKE)
    shift(b, i0, COLUMN_FOOT)
    return done(b, 'bobSledIdle24', sharp=35)


# ---------- the crew ----------
#
# A man is two parts. His legs (bobLegs24) are braced on the sled and do not move: thighs out and up to the
# knees, shins down to the boots, the hobnailed soles against the foot rests. His upper body leans as one piece from
# the seat: hips, sweater, head, and (but for the pilot) the arms, hands on his own knees. Both have their origin
# on the seat under the hips; the thighs begin inside the hips, so the joint is closed however he leans.

def build_legs():
    b = Builder()
    br, stock, turnover, boot, sole = S(BREECHES), S(STOCKING), S(TURNOVER), S(BOOT), S(SOLE)
    f0 = len(b.faces)
    pts = [HIP, (0.2, 0.185, 0.185), (0.37, 0.275, 0.262), (0.435, 0.262, 0.283), (0.52, 0.2, 0.295), (0.69, 0.09, 0.32), ANKLE]
    rod(b, pts, [0.075, 0.086, 0.067, 0.06, 0.056, 0.047, 0.05], 6, [br, br, br, turnover, stock, boot])
    d = Vector((TOE[0] - HEEL[0], TOE[1] - HEEL[1], 0.0)).normalized()
    n = Vector((d.y, -d.x, 0.0))
    z = ANKLE[2]
    foot = [(HEEL[0], HEEL[1], z), ((HEEL[0] + TOE[0]) / 2 - 0.004, (HEEL[1] + TOE[1]) / 2, z), (TOE[0], TOE[1], z)]
    rod(b, foot, [0.046, 0.052, 0.042], 4, boot, start=boot, end=boot, ref=(0, 0, 1), phase=math.pi / 4)
    h, t = Vector((HEEL[0], HEEL[1], z)) + n * 0.041 - d * 0.03, Vector((TOE[0], TOE[1], z)) + n * 0.039 + d * 0.02
    face_to(b, [(h.x, h.y, z - 0.04), (h.x, h.y, z + 0.04), (t.x, t.y, z + 0.046), (t.x, t.y, z - 0.046)], sole, tuple(n))
    n_v, n_f = len(b.verts), len(b.faces)
    for i in range(n_v):  # the left leg
        b.vert((b.verts[i][0], b.verts[i][1], -b.verts[i][2]))
    for k in range(f0, n_f):
        b.face([i + n_v for i in b.faces[k]][::-1], b.mats[b.face_mats[k]])
    return done(b, 'bobLegs24', sharp=50)


TORSO = [  # upright, from the seat: x, y, half depth, half width
    (0.0, -0.03, 0.07, 0.1), (0.0, 0.0, 0.118, 0.16), (0.0, 0.1, 0.14, 0.18),
    (0.0, 0.1, 0.152, 0.192), (0.0, 0.2, 0.137, 0.166), (0.0, 0.235, 0.137, 0.166),
    (0.008, 0.36, 0.137, 0.186), (0.004, 0.47, 0.125, 0.205), (0.0, 0.535, 0.08, 0.12),
]
HEAD = [(0.004, 0.585, 0.052, 0.052), (0.02, 0.622, 0.08, 0.07), (0.026, 0.665, 0.096, 0.084), (0.022, 0.722, 0.099, 0.09), (0.014, 0.775, 0.094, 0.086)]
NECK = (0.0, 0.56, 0.0)
C8 = math.cos(math.pi / 8)


def chest_x(y, wide=1.0):
    """How far forward the flat front of the upright chest is at a height."""
    for lo, hi in zip(TORSO[3:], TORSO[4:]):
        if lo[1] <= y <= hi[1]:
            t = (y - lo[1]) / max(hi[1] - lo[1], 1e-6)
            return lerp(lo[0], hi[0], t) + lerp(lo[2], hi[2], t) * C8
    return 0.0


def back_x(y):
    """Where the flat back of the upright chest is at a height."""
    for lo, hi in zip(TORSO[3:], TORSO[4:]):
        if lo[1] <= y <= hi[1]:
            t = (y - lo[1]) / max(hi[1] - lo[1], 1e-6)
            return lerp(lo[0], hi[0], t) - lerp(lo[2], hi[2], t) * C8
    return 0.0


def ski_cap(b, at, r, mat):
    """The crews' cap of stills 4 and 8: a soft dark crown, its flap turned up all round as a band, a short peak."""
    y = at[1]
    ids = b.grid([c24.hex_ring(at, y - 0.028, r * 1.09, r * 1.05), c24.hex_ring(at, y + 0.024, r * 1.15, r * 1.1), c24.hex_ring(at, y + 0.05, r * 0.9, r * 0.88)],
                 lambda rr, cc: mat[rr], closed=True)
    b.fan(ids[-1], (at[0] - 0.005, y + 0.06, at[2]), mat[1])
    fx, w = at[0] + r * 1.02, r * 0.62
    pts = [(fx - 0.012, y - 0.022, at[2] - w), (fx + 0.06, y - 0.04, at[2] - w * 0.72), (fx + 0.06, y - 0.04, at[2] + w * 0.72), (fx - 0.012, y - 0.022, at[2] + w)]
    both(b, pts[::-1], mat[1])


def head(b, hat='cap', glasses=False, moustache=True, cap=None, n=8, lift=0.0, hair='#5a4636', skin_tone=SKIN):
    """A head, upright on a neck that begins at y 0.585 (+ `lift`): a nose, eyes or round glasses, a moustache,
    and what is on it. Returns the index of its first point, for turning it."""
    ih = len(b.verts)
    wool, skin = S(WOOL), S(skin_tone)
    white = hat == 'balaclava'
    hv = [(x, y, 0.0, rx, rz) for x, y, rx, rz in HEAD]
    if white:  # the knitted hood of still 8: only the face shows
        hv = [(x, y, 0.0, rx + 0.008, rz + 0.008) for x, y, rx, rz in HEAD] + [(0.006, 0.83, 0.0, 0.07, 0.066)]
        rows = [[(cx + rx * math.cos(2 * math.pi * k / n + math.pi / n), y, cz + rz * math.sin(2 * math.pi * k / n + math.pi / n)) for k in range(n)] for cx, y, cz, rx, rz in hv]
        hid = b.grid(rows, lambda r, c: skin if (c == n - 1 and r in (1, 2, 3)) else wool, closed=True)
        b.fan(hid[-1], (0.0, 0.862, 0.0), wool)
    else:
        hid = stack(b, hv, n, skin, phase=math.pi / n)
    fx = HEAD[3][0] + HEAD[3][2] * math.cos(math.pi / n) + (0.008 if white else 0.0)
    nose = [(fx - 0.002, 0.662, -0.016), (fx - 0.002, 0.662, 0.016), (fx - 0.002, 0.716, 0.0)]
    tip = (fx + 0.031, 0.669, 0.0)
    for i, facing in enumerate(((0, -1, 0), (1, 0.3, 1), (1, 0.3, -1))):
        face_to(b, [nose[i], nose[(i + 1) % 3], tip], skin, facing)
    dark = S('#2a2320')
    if moustache:
        face_to(b, [(fx - 0.008, 0.644, -0.032), (fx - 0.008, 0.644, 0.032), (fx + 0.003, 0.659, 0.02), (fx + 0.003, 0.659, -0.02)], S(moustache if isinstance(moustache, str) else '#4a3a2c'), (1, 0, 0))
    for s in (-1, 1):
        z0, z1 = sorted((s * 0.017, s * 0.05))
        if glasses:  # round, in a thin dark rim
            c = (fx + 0.006, 0.703, s * 0.034)
            rim = [(c[0] - 0.004 * abs(math.sin(2 * math.pi * k / 6)), c[1] + 0.021 * math.cos(2 * math.pi * k / 6), c[2] + 0.021 * math.sin(2 * math.pi * k / 6)) for k in range(6)]
            face_to(b, rim, dark, (1, 0, 0))
            face_to(b, [(q[0] + 0.002, c[1] + (q[1] - c[1]) * 0.68, c[2] + (q[2] - c[2]) * 0.68) for q in rim], S('#c9d3d8'), (1, 0, 0))
        else:
            face_to(b, [(fx + 0.002, 0.698, z0), (fx - 0.002, 0.698, z1), (fx - 0.002, 0.71, z1), (fx + 0.002, 0.71, z0)], dark, (1, 0, 0))
    crown = (HEAD[4][0], HEAD[4][1], 0.0)
    if hat == 'cap':
        ski_cap(b, crown, 0.094, cap)
    elif hat == 'none':
        b.fan(hid[-1], (0.0, 0.83, 0.0), S(hair))
    elif hat == 'brim':
        homburg(b, crown, 0.094, cap)
    elif hat == 'flat':
        c24.flat_cap(b, crown, 0.094, mat=cap, n=n)
    elif hat == 'beret':
        alpine_beret(b, crown, 0.094, cap)
    shift(b, ih, (0.0, lift, 0.0))
    return ih


def upper(b, back, wide=1.0, hat='cap', scarf=False, tail=True, glasses=False, moustache=True, arms=(None, None), head_back=0.0, badge=True, at=(0.0, 0.0, 0.0), arm_n=4):
    """A man from the seat up, upright and then leant `back` degrees about the seat. arms: for the right and the
    left, where the elbow and the mitten are once he leans, or None. Returns his shoulders (right, left)."""
    i0 = len(b.verts)
    wool, under, br, belt, skin = S(WOOL), S(WOOL_SHADE), S(BREECHES), S(BELT), S(SKIN)
    cap = (shade('second', '#d9d9d9'), shade('second', '#f2f2f2'))
    lv = [(x, y, 0.0, rx, rz * (wide if 0.15 < y < 0.5 else (1 + (wide - 1) * 0.5))) for x, y, rx, rz in TORSO]
    ids = stack(b, lv, 8, [br, br, under, wool, belt, wool, wool, wool], phase=math.pi / 8, bottom=br)
    white = hat == 'balaclava'
    stack(b, [(0.0, 0.515, 0.0, 0.08 + 0.012 * white, 0.084 + 0.012 * white), (0.006, 0.6, 0.0, 0.072 + 0.014 * white, 0.074 + 0.014 * white)], 8, under, phase=math.pi / 8, top=under)
    if badge:  # a shield on the left of the chest
        f = lambda y, z, out=0.004: (chest_x(y) + out, y, z)
        face_to(b, [f(0.37, -0.066), f(0.37, -0.012), f(0.435, -0.012), f(0.435, -0.066)], shade('paint'), (1, 0, 0))
        face_to(b, [f(0.37, -0.066), f(0.342, -0.039), f(0.37, -0.012)], shade('paint'), (1, 0, 0))
    if scarf:  # wound once round the collar, an end tucked down the chest
        tone = S('#cfc6b0')
        stack(b, [(0.004, 0.53, 0.0, 0.098, 0.104), (0.008, 0.585, 0.0, 0.092, 0.096)], 8, tone, phase=math.pi / 8, top=tone)
        f = lambda y, z, out=0.006: (chest_x(max(y, 0.24)) + out, y, z)
        if tail:
            face_to(b, [f(0.33, 0.0), f(0.33, 0.066), (0.085, 0.535, 0.06), (0.085, 0.535, 0.0)], tone, (1, 0.2, 0))
    ih = head(b, hat, glasses=glasses, moustache=moustache, cap=cap)
    if head_back:
        turn(b, ih, 'z', head_back, NECK)
    turn(b, i0, 'z', back)
    shift(b, i0, at)
    mitt = S(MITT)
    out = []
    for s, shape in zip((1, -1), arms):
        sh = Vector(lean((SHOULDER[0], SHOULDER[1], s * SHOULDER[2] * (1 + (wide - 1) * 0.6)), back)) + Vector(at)
        out.append(tuple(sh))
        if shape is None:
            continue
        elbow, hand = Vector(shape[0]), Vector(shape[1])
        d = (hand - elbow).normalized()
        pts = [sh + Vector((0.0, 0.02, -s * 0.05)), sh, elbow, elbow.lerp(hand, 0.52), hand - d * 0.05, hand + d * 0.075]
        rod(b, pts, [0.035, 0.06, 0.052, 0.062, 0.055, 0.04], arm_n, [wool, wool, wool, mitt, mitt], end=mitt, phase=math.pi / arm_n)
    return out


def knee_hand(s, back):
    """A crewman's arm: the mitten on his own knee, the arm clear of the knees of the man behind him."""
    sh = lean((0.0, SHOULDER[1], s * SHOULDER[2]), back)
    hand = (KNEE[0] - 0.045, KNEE[1] + 0.088, s * (KNEE[2] - 0.012))
    elbow = (lerp(sh[0], hand[0], 0.47), lerp(sh[1], hand[1], 0.47) - 0.035, s * 0.262)
    return (elbow, hand)


def build_pilot():
    """The pilot of still 4: a dark cap, round glasses, a moustache, a scarf, the white sweater. Without arms."""
    b = Builder()
    upper(b, LEAN['bobPilot24'], scarf=True, tail=False, glasses=True)
    return done(b, 'bobPilot24', sharp=50)


def pilot_shoulder(s=1):
    return lean((0.0, SHOULDER[1], s * SHOULDER[2]), LEAN['bobPilot24'])


def pilot_reach(side, forward=0.0, lean_side=0.0, spin=0.0):
    """The pilot's shoulder and the place on the rim his mitten holds, in the sled's frame: `side` +1 the right arm;
    his lean forward and sideways in degrees; `spin` how far his hands have gone round with the wheel."""
    seat = Vector((SEATS[0], SEAT_TOP, 0.0))
    body = R('X', lean_side) @ R('Z', -forward)
    sh = seat + body @ Vector(pilot_shoulder(side))
    foot = Vector(COLUMN_FOOT)
    turn_ = Matrix.Rotation(math.radians(clamp(spin, -FOLLOW, FOLLOW)), 3, Vector(column_axis()))
    return sh, foot + turn_ @ (Vector(rim_point(side)) - foot)


def elbow_of(sh, hand, side):
    """Where the elbow is between a shoulder and a hand: below and outside the line between them. A hand out of
    reach is brought in along that line. Returns the elbow and the hand."""
    l1, l2 = ARM
    d = hand - sh
    far = min(d.length, (l1 + l2) * 0.999)
    d.normalize()
    hand = sh + d * far
    a = (l1 * l1 - l2 * l2 + far * far) / (2 * far)
    pole = Vector((ELBOW[0], ELBOW[1], side * ELBOW[2]))
    out = (pole - d * pole.dot(d)).normalized()
    return sh + d * a + out * math.sqrt(max(l1 * l1 - a * a, 0.0)), hand


def build_pilot_arm():
    """An upper arm of the pilot, the same for both sides: the origin is the shoulder and it runs along +x to the
    elbow. The game turns +x to where the elbow is."""
    b = Builder()
    wool = S(WOOL)
    rod(b, [(-0.035, 0, 0), (0.0, 0, 0), (ARM[0] * 0.5, 0, 0), (ARM[0], 0, 0)], [0.035, 0.062, 0.056, 0.052], 5, wool, start=wool, end=wool, ref=(0, 0, 1))
    return done(b, 'bobPilotArm24', sharp=50)


def build_pilot_forearm():
    """A forearm with its gauntlet mitten, the same for both sides: the origin is the elbow, it runs along +x, and
    the middle of the fist is ARM[1] along it. A ball closes the elbow however it bends."""
    b = Builder()
    wool, mitt = S(WOOL), S(MITT)
    r, n = 0.056, 5
    rings = [[(dx, 0.9 * r * math.cos(2 * math.pi * (j + ph) / n), 0.9 * r * math.sin(2 * math.pi * (j + ph) / n)) for j in range(n)] for dx, ph in ((-0.45 * r, 0.0), (0.45 * r, 0.5))]
    ids = [[b.vert(q) for q in ring] for ring in rings]
    lo, hi = b.vert((-r, 0, 0)), b.vert((r, 0, 0))
    for j in range(n):
        k = (j + 1) % n
        b.face((ids[0][k], ids[0][j], lo), wool)
        b.face((ids[0][j], ids[0][k], ids[1][j]), wool)
        b.face((ids[1][j], ids[0][k], ids[1][k]), wool)
        b.face((ids[1][j], ids[1][k], hi), wool)
    l2 = ARM[1]
    rod(b, [(0.0, 0, 0), (l2 * 0.48, 0, 0), (l2 * 0.5, 0, 0), (l2 - 0.06, 0, 0), (l2 + 0.065, 0, 0)], [0.05, 0.053, 0.062, 0.056, 0.042], 5, [wool, mitt, mitt, mitt], end=mitt, ref=(0, 0, 1))
    return done(b, 'bobPilotForearm24', sharp=50)


BIB = (0.25, 0.44, 0.07)  # from, to (up the upright chest), half its width


def build_bib():
    """The number on the pilot's chest, as the 4 of still 4. In the pilot's frame."""
    b = Builder()
    back = LEAN['bobPilot24']
    y0, y1, half = BIB
    rows = [y0, TORSO[6][1], y1]  # it bends where the chest does
    uv = {}
    for ya, yb in zip(rows, rows[1:]):
        pts = [(chest_x(y) + 0.007, y, z) for y, z in ((ya, half), (ya, -half), (yb, -half), (yb, half))]
        for q in pts:
            uv[tuple(round(c, 4) for c in lean(q, back))] = (0.5 - q[2] / (2 * half), (q[1] - y0) / (y1 - y0))
        face_to(b, [lean(q, back) for q in pts], shade('paint'), lean((1, 0, 0), back))
    obj = done(b, 'bobBib24', sharp=30)
    vgpm.set_uv(obj, lambda p, n: uv[min(uv, key=lambda q: sum((q[k] - p[k]) ** 2 for k in range(3)))])
    return obj


def lap_hand(s, back):
    """A crewman's arm: the upper arm lying over the knee of the man behind, the mitten in his own lap."""
    sh = lean((0.0, SHOULDER[1], s * SHOULDER[2]), back)
    return ((sh[0] + 0.24, 0.395, s * 0.268), (0.285, 0.235, s * 0.1))


def build_man(name, wide=1.0, hat='cap', scarf=False, moustache=True, hands=knee_hand):
    b = Builder()
    back = LEAN[name]
    upper(b, back, wide=wide, hat=hat, scarf=scarf, moustache=moustache, arms=(hands(1, back), hands(-1, back)))
    return done(b, name, sharp=50)


def lever_hand():
    """The brakeman's right mitten on the rake's lever, in his seat's frame."""
    grip = rotated((LEVER[0], LEVER[1], 0.0), 'z', RAKE_DROP / 2)  # where the grip is with the rake half down: it moves 8 cm either way
    return (PIVOT[0] + grip[0] - SEATS[4], PIVOT[1] + grip[1] - SEAT_TOP, RAKE_Z)


def build_brakeman():
    """The last man: more upright, his right mitten on the rake's lever, the left on his knee."""
    b = Builder()
    back = LEAN['bobBrakeman24']
    hand = lever_hand()
    sh = lean((0.0, SHOULDER[1], SHOULDER[2]), back)
    elbow = (sh[0] - 0.02, lerp(sh[1], hand[1], 0.55) - 0.03, 0.29)
    upper(b, back, arms=((elbow, hand), lap_hand(-1, back)), moustache=False)
    return done(b, 'bobBrakeman24', sharp=50)


CLOTH = (0.27, 0.23, 0.245)  # wide, high, its foot's height up the back


def build_cloth():
    """The number cloth on the last man's back. In the brakeman's frame."""
    b = Builder()
    back = LEAN['bobBrakeman24']
    w, h, y0 = CLOTH
    bx = lambda y: back_x(y) - 0.007
    pts = [(bx(y), y, z) for y, z in ((y0, -w / 2), (y0, w / 2), (y0 + h, w / 2), (y0 + h, -w / 2))]
    uv = {}
    for q, t in zip(pts, ((0, 0), (1, 0), (1, 1), (0, 1))):
        uv[tuple(round(c, 4) for c in lean(q, back))] = t
    face_to(b, [lean(q, back) for q in pts], shade('paint'), lean((-1, 0, 0), back))
    obj = done(b, 'bobCloth24', sharp=30)
    vgpm.set_uv(obj, lambda p, n: uv[min(uv, key=lambda q: sum((q[k] - p[k]) ** 2 for k in range(3)))])
    return obj


def build_pusher(name, s):
    """The brakeman running behind the sled, bent low, both mittens on the back rail. `s` +1: the right leg drives
    and the left knee is forward; -1 the other stride. The origin is on the snow under his hips."""
    b = Builder()
    br, stock, turnover, boot, sole = S(BREECHES), S(STOCKING), S(TURNOVER), S(BOOT), S(SOLE)
    hip = (0.0, PUSHER_HIP, 0.0)
    arms = []
    for side in (1, -1):
        sh = Vector(lean((0.0, SHOULDER[1], side * SHOULDER[2]), PUSHER_LEAN)) + Vector(hip)
        hand = Vector((PUSHER_HANDS[0], PUSHER_HANDS[1], side * PUSHER_HANDS[2]))
        elbow = sh.lerp(hand, 0.47) + Vector((-0.03, -0.035, side * 0.03))
        arms.append((tuple(elbow), tuple(hand - (hand - elbow).normalized() * 0.03)))
    upper(b, PUSHER_LEAN, arms=arms, head_back=47.0, moustache=False, at=hip)
    legs = {  # knee, ankle, toe: the leg that drives, the leg that swings forward
        'drive': ((-0.22, 0.47), (-0.55, 0.2), (-0.47, 0.02)),
        'swing': ((0.36, 0.64), (0.27, 0.24), (0.44, 0.15)),
    }
    for side, kind in ((s, 'drive'), (-s, 'swing')):
        z = side * 0.095
        k, a, t = legs[kind]
        kd = Vector((a[0] - k[0], a[1] - k[1], 0.0)).normalized()
        knee = Vector((k[0], k[1], z))
        pts = [Vector((0.0, PUSHER_HIP + 0.02, z * 0.9)), Vector((k[0] * 0.5, lerp(PUSHER_HIP, k[1], 0.5), z)) + Vector((0.02, 0.0, 0.0)), knee, knee + kd * 0.07,
               Vector((a[0], a[1], z)) - kd * 0.1, Vector((a[0], a[1], z))]
        rod(b, pts, [0.08, 0.086, 0.064, 0.056, 0.046, 0.05], 5, [br, br, turnover, stock, boot], ref=(0, 0, 1))
        heel = Vector((a[0], a[1], z)) - Vector((t[0] - a[0], t[1] - a[1], 0.0)).normalized() * 0.03
        rod(b, [tuple(heel), ((a[0] + t[0]) / 2, (a[1] + t[1]) / 2, z), (t[0], t[1], z)], [0.046, 0.05, 0.04], 4, boot, start=boot, end=sole, ref=(0, 0, 1), phase=math.pi / 4)
    return done(b, name, sharp=50)


# ---------- the people beside the track ----------
#
# Standing people face +x, their origin between the feet on the snow. A coat is `paint` and a hat `second`, both in a
# light shade, so the game's tint is the colour (as the crowd's of chamonix-1924.vgm). The soldier is `solid`.

COAT = c24.COAT
COAT_DARK = c24.COAT_DARK
HAT = c24.HAT
WAIST = 0.98  # where a standing man bends
STAND_SHOULDER = (0.0, 1.4, 0.215)
NECK_LIFT = 0.9  # a standing man's head, over the seated man's


def homburg(b, at, r, mat=None):
    """The starter's felt hat of still 4: a curled brim, a tall crown, a wide dark band."""
    mat = mat or HAT
    y, n = at[1], 8
    ring = lambda yy, k, lift=0.0: [(q[0], q[1] + lift * abs(math.sin(2 * math.pi * j / n + math.pi / n)), q[2]) for j, q in enumerate(c24.hex_ring(at, yy, r * k, r * k * 0.95, n))]
    b.grid([ring(y, 1.0), ring(y + 0.004, 1.52, 0.018)], shade('second', '#c4c4c4'), closed=True)
    rows = [ring(y + 0.01, 1.52, 0.018), ring(y + 0.012, 1.03), ring(y + 0.05, 1.01), ring(y + 0.125, 0.9)]
    ids = b.grid(rows, lambda rr, cc: (mat, S('#26262b'), mat)[rr], closed=True)
    b.fan(ids[-1], (at[0], y + 0.108, at[2]), mat)


def alpine_beret(b, at, r, mat=None):
    """The wide dark beret of the chasseurs alpins, pulled down to one side."""
    mat = mat or S('#1d2530')
    y = at[1]
    ids = b.grid([c24.hex_ring(at, y - 0.02, r * 1.04, r * 1.0), c24.hex_ring((at[0] - 0.015, y, at[2] + 0.045), y + 0.025, r * 1.5, r * 1.5),
                  c24.hex_ring((at[0] - 0.015, y, at[2] + 0.05), y + 0.06, r * 1.25, r * 1.25)], mat, closed=True)
    b.fan(ids[-1], (at[0] - 0.015, y + 0.075, at[2] + 0.04), mat)


def person(b, hem=0.42, bend=0.0, coat=None, n=8, hat='brim', arms=(None, None), trousers='#2b2a2e', belt=None, collar=None, moustache=False, glasses=False,
           head_back=0.0, sleeve=None, hat_mat=None, mitt=MITT, flare=1.0, arm_n=4):
    """A standing man in a long coat, bent `bend` degrees forward at the waist. arms: for the right and the left, the
    points the arm goes through after the shoulder (the last is the mitten), or None. Returns his shoulders."""
    coat = coat or (COAT, COAT_DARK)
    boot = S(BOOT)
    ph = math.pi / n
    for s in (-1, 1):
        z = s * 0.095
        stack(b, [(0.035, -0.05, z, 0.14, 0.07), (0.0, 0.13, z, 0.085, 0.078), (0.0, hem + 0.06, z, 0.092, 0.088)], 4, [boot, S(trousers)], phase=math.pi / 4)
    skirt = [(0.0, hem, 0.0, 0.188 * flare, 0.25 * flare), (0.0, 0.72, 0.0, 0.17, 0.225), (0.0, WAIST, 0.0, 0.152, 0.2)]
    mats = [coat[1], coat[0]]
    if bend:  # the small of the back, where the bent body opens
        skirt.append((0.02, WAIST + 0.09, 0.0, 0.118, 0.17))
        mats.append(coat[0])
    ids = stack(b, skirt, n, mats, phase=ph, top=coat[0] if bend else None)
    b.cap(ids[0], S('#151517'))
    iu = len(b.verts)
    up = [(0.0, WAIST - 0.03, 0.0, 0.15, 0.198), (0.004, 1.1, 0.0, 0.146, 0.196), (0.004, 1.14, 0.0, 0.146, 0.196), (0.008, 1.3, 0.0, 0.152, 0.215),
          (0.0, 1.43, 0.0, 0.122, 0.215), (0.0, 1.478, 0.0, 0.08, 0.11)]
    stack(b, up, n, [coat[0], belt or coat[0], coat[0], coat[0], coat[1]], phase=ph)
    col = collar or coat[1]
    stack(b, [(0.0, 1.45, 0.0, 0.082, 0.088), (0.004, 1.515, 0.0, 0.072, 0.075)], n, col, phase=ph, top=col)
    ih = head(b, hat, glasses=glasses, moustache=moustache, cap=hat_mat, n=n, lift=NECK_LIFT)
    if head_back:
        turn(b, ih, 'z', head_back, (0.0, 1.49, 0.0))
    turn(b, iu, 'z', -bend, (0.0, WAIST, 0.0))
    out = []
    sleeve = sleeve or coat[0]
    for s, pts in zip((1, -1), arms):
        sh = Vector(rotated((0.0, STAND_SHOULDER[1], s * STAND_SHOULDER[2]), 'z', -bend, (0.0, WAIST, 0.0)))
        out.append(tuple(sh))
        if pts is None:
            continue
        pts = [Vector(q) for q in pts]
        d = (pts[-1] - pts[-2]).normalized()
        line = [sh + Vector((0.0, 0.02, -s * 0.05)), sh] + pts[:-1] + [pts[-1] - d * 0.05, pts[-1] + d * 0.07]
        radii = [0.035, 0.068] + [0.056] * (len(pts) - 1) + [0.05, 0.04]
        rod(b, line, radii, arm_n, [sleeve] * (len(pts) + 1) + [S(mitt)], end=S(mitt), phase=math.pi / arm_n)
    return out


def hang(s):
    """An arm hanging at the side."""
    return [(0.02, 1.12, s * 0.255), (0.06, 0.86, s * 0.25)]


def pole_point(y):
    """Where the starter's pole is at a height, in his frame."""
    t = math.tan(math.radians(STARTER_POLE))
    return (STARTER_GRIP[0] + (STARTER_GRIP[1] - y) * t, y, STARTER_GRIP[2])


def build_starter():
    """The official of still 4: a long dark overcoat with a velvet collar, a felt hat with a wide band, a grey
    moustache, bent forward over the hooked pole he holds the sled with: one hand at his hip, one at his chest.
    The pole is bobHook24."""
    b = Builder()
    grip, high = Vector(STARTER_GRIP), Vector(pole_point(STARTER_HIGH))
    right = [(0.30, 1.05, 0.26), tuple(grip + Vector((-0.02, 0.0, 0.02)))]
    left = [(0.33, 1.07, -0.2), tuple(high + Vector((-0.01, 0.0, -0.03)))]
    person(b, hem=0.38, bend=32.0, hat='brim', arms=(right, left), collar=S('#1b1b1f'), moustache='#b9b4aa', head_back=16.0, trousers='#33333a', mitt='#77736b')
    return done(b, 'bobStarter24', sharp=50)


def hook_tip():
    return (0.125, -HOOK_GRIP + 0.1, 0.0)


def build_hook():
    """His pole: 1.9 m of ash, an iron spike and a hook at its foot. The origin is the lower grip, the pole runs up
    +y and the hook points to +x."""
    b = Builder()
    wood, iron = S('#c9b182'), S(IRON)
    lo, hi = -HOOK_GRIP, HOOK - HOOK_GRIP
    stack(b, [(0, lo + 0.2, 0, 0.018, 0.018), (0, hi, 0, 0.014, 0.014)], 3, wood, top=wood)
    stack(b, [(0, lo, 0, 0.003, 0.003), (0, lo + 0.09, 0, 0.02, 0.02), (0, lo + 0.24, 0, 0.022, 0.022)], 3, iron)
    tip = hook_tip()
    both(b, [(0.015, lo + 0.2, 0.0), (0.015, lo + 0.14, 0.0), (0.11, lo + 0.2, 0.0), (0.1, lo + 0.25, 0.0)], iron)
    both(b, [(0.11, lo + 0.2, 0.0), (0.1, lo + 0.25, 0.0), (0.15, lo + 0.19, 0.0), tip], iron)
    return done(b, 'bobHook24', sharp=50)


def build_bell_man():
    """The man with the bell at a named curve: a coat and a flat cap. His right arm is bobBellArm24."""
    b = Builder()
    person(b, hem=0.5, n=6, hat='flat', arms=(None, hang(-1)), moustache=True, trousers='#3a352e', arm_n=3)
    return done(b, 'bobBellMan24', sharp=50)


BELL = (0.3, -0.34, 0.0)  # the bell's mouth, from the shoulder


def build_bell_arm():
    """His right arm, the forearm forward, a brass hand bell hanging from the fist. The origin is the shoulder; it
    swings about z."""
    b = Builder()
    mitt = S(MITT)
    rod(b, [(0.0, 0.02, -0.04), (0, 0, 0), (0.03, -0.27, 0.02), (0.24, -0.2, 0.0), (0.33, -0.17, 0.0)], [0.035, 0.066, 0.055, 0.05, 0.04], 3, [COAT, COAT, COAT, mitt], end=mitt,
        phase=math.pi / 3)
    x, y, _ = BELL
    stack(b, [(x, y, 0, 0.062, 0.062), (x, y + 0.07, 0, 0.034, 0.034), (x, y + 0.105, 0, 0.012, 0.012), (x, y + 0.17, 0, 0.012, 0.012)], 4, [S(c24.BRASS), S(c24.BRASS_DARK), S('#5a4030')],
          bottom=S('#6a5214'))
    return done(b, 'bobBellArm24', sharp=50)


def build_soldier():
    """The soldier of still 6: a long greatcoat that flares to the calf, a belt, a wide dark beret, a dark strap
    down his back, dark puttees. Horizon blue, and always so."""
    b = Builder()
    blue = (S('#8493a8'), S('#77869b'))
    strap = S('#2c241c')
    person(b, hem=0.3, n=6, hat='beret', coat=blue, belt=strap, arms=(hang(1), hang(-1)), trousers='#2f3138', arm_n=3, mitt='#3a2c20', flare=1.12)
    back = [(-0.1305, 1.14), (-0.128, 1.3), (-0.11, 1.43)]  # down the middle of his back, as in the still
    for (xa, ya), (xb, yb) in zip(back, back[1:]):
        face_to(b, [(xa, ya, -0.022), (xa, ya, 0.022), (xb, yb, 0.022), (xb, yb, -0.022)], strap, (-1, 0, 0))
    return done(b, 'bobSoldier24', sharp=50)


TIMER_TABLE = (0.7, 1.6, 0.76)  # across (x), along (z), high
TIMERS_BACK = 0.62  # how far behind the table's middle the two men stand


def build_timers():
    """The timekeepers: a trestle table with the chronometer in its case, a field telephone and the list; two men
    standing behind it, one with a watch in his hand, one writing. They face +x; the origin is under the table."""
    b = Builder()
    w, l, h = TIMER_TABLE
    wood, leg = S('#8a6a48'), S(BEAM)
    open_box(b, (-w / 2, h - 0.035, -l / 2), (w / 2, h, l / 2), wood, bottom=True)
    for z in (-0.62, 0.62):
        for sx in (-1, 1):
            both(b, [(sx * 0.33, -0.05, z - 0.03), (sx * 0.33, -0.05, z + 0.03), (sx * 0.06, h - 0.035, z + 0.03), (sx * 0.06, h - 0.035, z - 0.03)], leg)
    # the chronometer in its case, the lid open behind it
    box, dial = S('#6b4a2e'), S('#ece6d2')
    open_box(b, (-0.1, h, 0.2), (0.12, h + 0.1, 0.48), box)
    face_to(b, [(-0.07, h + 0.101, 0.23), (0.09, h + 0.101, 0.23), (0.09, h + 0.101, 0.45), (-0.07, h + 0.101, 0.45)], dial, (0, 1, 0))
    both(b, [(-0.1, h + 0.1, 0.2), (-0.1, h + 0.1, 0.48), (-0.16, h + 0.3, 0.48), (-0.16, h + 0.3, 0.2)], box, S('#3c2a1c'))
    # the field telephone: a leather box, the handset across it
    open_box(b, (-0.08, h, -0.5), (0.1, h + 0.13, -0.26), S('#3a2c20'))
    rod(b, [(0.01, h + 0.15, -0.49), (0.01, h + 0.17, -0.27)], [0.02, 0.02], 3, S('#17181b'), start=S('#17181b'), end=S('#17181b'), ref=(1, 0, 0))
    face_to(b, [(0.14, h + 0.002, -0.14), (0.3, h + 0.002, -0.14), (0.3, h + 0.002, 0.1), (0.14, h + 0.002, 0.1)], dial, (0, 1, 0))  # the list
    for k, (z, hat, arms) in enumerate(((0.42, c24.brim_hat, (c24.HOLD, c24.DOWN)), (-0.4, c24.flat_cap, (c24.NOTE, c24.NOTE)))):
        i0 = len(b.verts)
        f = c24.figure(b, 1.0 - 0.03 * k, 0.4, c24.MAN, c24.MAN_HEAD, arms, mitten=MITT)
        hat(b, f['crown'], f['r'])
        if k == 0:  # the watch in his fist
            q = f['hands'][0]
            face_to(b, [(q.x + 0.03, q.y + 0.055, q.z - 0.03), (q.x + 0.09, q.y + 0.055, q.z - 0.03), (q.x + 0.09, q.y + 0.055, q.z + 0.03), (q.x + 0.03, q.y + 0.055, q.z + 0.03)],
                    S('#d9d9d9'), (0, 1, 0))
        shift(b, i0, (-TIMERS_BACK, 0.0, z))
    return done(b, 'bobTimers24', sharp=40)


# ---------- boards ----------

NOTICE = (1.1, 0.8, 1.9)  # wide, high, the height of its middle
NOTICE_EDGE = 0.012
NAME_BOARD = (0.9, 0.22, 0.022)  # wide, high, thick
BANNER = (6.5, 0.9)
BANNER_ROPES = [(0.0, 2.0, 4.6), (0.0, -1.3, 4.3)]  # where the two ropes of the +z end go, from the board's middle


def build_notice():
    """The notice board of still 5: a white board on a post. Its face is bobNoticeFace24."""
    b = Builder()
    w, h, at = NOTICE
    open_box(b, (-0.075, -0.4, -0.035), (-0.012, at + h / 2 + 0.05, 0.035), S('#8d8473'))
    open_box(b, (-0.012, at - h / 2, -w / 2), (0.012, at + h / 2, w / 2), S('#e4dfd0'), bottom=True)
    return done(b, 'bobNotice24', sharp=30)


def build_notice_face():
    """The board's face, on the +x side: the game paints DEFENSE ABSOLUE DE FRANCHIR LA PISTE, GROS DANGER."""
    b = Builder()
    w, h, at = NOTICE
    e = NOTICE_EDGE
    face_to(b, [(0.0126, at - h / 2 + e, w / 2 - e), (0.0126, at - h / 2 + e, -w / 2 + e), (0.0126, at + h / 2 - e, -w / 2 + e), (0.0126, at + h / 2 - e, w / 2 - e)], shade('paint'), (1, 0, 0))
    obj = done(b, 'bobNoticeFace24', sharp=30)
    vgpm.set_uv(obj, lambda p, n: ((w / 2 - e - p[2]) / (w - 2 * e), (p[1] - (at - h / 2 + e)) / (h - 2 * e)))
    return obj


def build_name_board():
    """A plank for a curve's name, nailed to a trunk: its back is at x 0 and it reads from +x. The origin is its
    middle. The game paints the whole plank; the edges take the picture's edge."""
    b = Builder()
    w, h, t = NAME_BOARD
    face_to(b, [(t, -h / 2, w / 2), (t, -h / 2, -w / 2), (t, h / 2, -w / 2), (t, h / 2, w / 2)], shade('paint'), (1, 0, 0))
    edge = shade('paint', '#d8d8d8')
    for sy in (-1, 1):
        face_to(b, [(0, sy * h / 2, -w / 2), (t, sy * h / 2, -w / 2), (t, sy * h / 2, w / 2), (0, sy * h / 2, w / 2)], edge, (0, sy, 0))
    for sz in (-1, 1):
        face_to(b, [(0, -h / 2, sz * w / 2), (t, -h / 2, sz * w / 2), (t, h / 2, sz * w / 2), (0, h / 2, sz * w / 2)], edge, (0, 0, sz))
    obj = done(b, 'bobNameBoard24', sharp=30)
    vgpm.set_uv(obj, lambda p, n: (clamp((w / 2 - p[2]) / w), clamp((p[1] + h / 2) / h)))
    return obj


def build_banner():
    """The finish board of still 6, PISTE DE BOBSLEIGH over ARRIVEE: both faces, each reading the right way round.
    It hangs across the track (along z); the origin is its middle."""
    b = Builder()
    w, h = BANNER
    for s in (1, -1):
        x = s * 0.016
        face_to(b, [(x, -h / 2, w / 2), (x, -h / 2, -w / 2), (x, h / 2, -w / 2), (x, h / 2, w / 2)], shade('paint'), (s, 0, 0))
    obj = done(b, 'bobBanner24', sharp=30)
    vgpm.set_uv(obj, lambda p, n: ((w / 2 - p[2]) / w if n[0] > 0 else (p[2] + w / 2) / w, (p[1] + h / 2) / h))
    return obj


def build_banner_frame():
    """The board's edge, and the ropes that hold each end to a tree: one up, one down."""
    b = Builder()
    w, h = BANNER
    edge, rope = S('#b8b09c'), S(c24.ROPE)
    for sy in (-1, 1):
        face_to(b, [(-0.0155, sy * h / 2, -w / 2), (0.0155, sy * h / 2, -w / 2), (0.0155, sy * h / 2, w / 2), (-0.0155, sy * h / 2, w / 2)], edge, (0, sy, 0))
    for s in (-1, 1):
        face_to(b, [(-0.0155, -h / 2, s * w / 2), (0.0155, -h / 2, s * w / 2), (0.0155, h / 2, s * w / 2), (-0.0155, h / 2, s * w / 2)], edge, (0, 0, s))
        for k, to in enumerate(BANNER_ROPES):
            rod(b, [(0.0, (h / 2 - 0.03) * (1 - 2 * k), s * w / 2), (to[0], to[1], s * to[2])], [0.012, 0.012], 3, rope, ref=(1, 0, 0))
    return done(b, 'bobBannerFrame24', sharp=30)


# ---------- beside the track ----------

STAND = (4.0, 2.4, 1.6)  # long (x), deep (z), high
STEPS = 4
STAND_RAIL = 0.95
FENCE = (3.0, 0.9)
TEL_POLE = 7.5
INSULATORS = [(7.22, -1), (6.92, 1), (6.62, -1)]  # height, side
INSULATOR_OUT = 0.15
PLANK_WALL = (4.0, 1.4, 10.0)  # long, high, its lean in degrees: the top towards +z
CROSS = 2.6
SHED = (7.0, 5.0, 3.6)
SHED_DOOR = (1.85, 2.5)  # its middle along x, on the +z wall
STRAW = (3.0, 1.5, 0.8)


def build_stand():
    """A section of the stepped stand of still 6: four terraces of packed snow held by boards on posts, a rail
    behind the top one. It runs along x; the track is on its -z side and the steps rise towards +z. The origin is
    the middle of its front foot."""
    b = Builder()
    L, deep, high = STAND
    rise, tread = high / STEPS, deep / STEPS
    snow, shadow, post = S(SNOW), S(SNOW_SHADE), S(BEAM)
    for k in range(STEPS):
        z0, y0, y1 = k * tread, k * rise, (k + 1) * rise
        lo = y0 - (0.35 if k == 0 else 0.0)
        mid = (y0 + y1) / 2
        face_to(b, [(-L / 2, lo, z0), (L / 2, lo, z0), (L / 2, mid - 0.008, z0), (-L / 2, mid - 0.008, z0)], S(TIMBER[k % 3]), (0, 0, -1))
        face_to(b, [(-L / 2, mid + 0.008, z0), (L / 2, mid + 0.008, z0), (L / 2, y1, z0), (-L / 2, y1, z0)], S(TIMBER[(k + 1) % 3]), (0, 0, -1))
        face_to(b, [(-L / 2, y1 - 0.03, z0), (L / 2, y1 - 0.03, z0), (L / 2, y1 - 0.03, z0 + tread), (-L / 2, y1 - 0.03, z0 + tread)], snow if k % 2 else S('#e6ebf2'), (0, 1, 0))
        for x in (-1.25 - 0.2 * (k % 2), 1.25 + 0.2 * (k % 2)):
            open_box(b, (x - 0.05, lo - 0.1, z0 - 0.09), (x + 0.05, y1 + 0.06, z0), post)
        for s in (-1, 1):  # the ends, boarded
            face_to(b, [(s * L / 2, lo, z0), (s * L / 2, lo, deep), (s * L / 2, y1, deep), (s * L / 2, y1, z0)], S(TIMBER[(k + s) % 3]), (s, 0, 0))
    face_to(b, [(-L / 2, -0.35, deep), (L / 2, -0.35, deep), (L / 2, high, deep), (-L / 2, high, deep)], S(TIMBER[1]), (0, 0, 1))
    for x in (-1.8, 0.0, 1.8):  # the rail behind the top terrace
        open_box(b, (x - 0.04, high - 0.03, deep - 0.08), (x + 0.04, high + STAND_RAIL + 0.05, deep), post)
    beam(b, (-L / 2, high + STAND_RAIL, deep - 0.1), (L / 2, high + STAND_RAIL, deep - 0.1), 0.035, 0.11, S(TIMBER[2]))
    return done(b, 'bobStand24', sharp=30)


def build_fence():
    """The low fence of thin poles along the run-in of still 6: three stakes, two rails, none of it straight. It
    runs along x."""
    b = Builder()
    pole = (S('#6f5a45'), S('#7d6750'))
    for k, x in enumerate((-1.3, 0.05, 1.32)):
        stack(b, [(x, -0.3, 0.0, 0.03, 0.03), (x + 0.03 * wob(k, 1), FENCE[1] + 0.05 * wob(k, 2), 0.04 * wob(k, 3), 0.022, 0.022)], 3, pole[k % 2], top=pole[k % 2])
    rod(b, [(-1.5, 0.8, -0.035), (0.0, 0.84, -0.03), (1.5, 0.78, -0.035)], [0.02, 0.018, 0.016], 3, pole[1])
    rod(b, [(-1.5, 0.45, -0.035), (0.1, 0.4, -0.035), (1.5, 0.47, -0.03)], [0.016, 0.018, 0.02], 3, pole[0])
    return done(b, 'bobFence24', sharp=50)


def build_tel_pole():
    """The telephone pole of still 7: a peeled trunk with three white insulators on iron pins, a side each in
    turn, snow on its head. The timing wire runs along x."""
    b = Builder()
    wood, iron, china = S('#7a6652'), S(IRON), S('#f2f2ee')
    stack(b, [(0, -0.5, 0, 0.1, 0.1), (0.02, 3.6, 0.0, 0.085, 0.085), (0, TEL_POLE, 0, 0.065, 0.065)], 5, [S('#6c5947'), wood])
    ids = stack(b, [(0, TEL_POLE, 0, 0.075, 0.075)], 5, wood)
    b.fan(ids[0], (0, TEL_POLE + 0.08, 0), S(SNOW))
    for y, s in INSULATORS:
        z = s * INSULATOR_OUT
        both(b, [(0, y - 0.1, s * 0.06), (0, y - 0.02, z), (0, y - 0.045, z)], iron)
        ring = stack(b, [(0, y - 0.02, z, 0.036, 0.036), (0, y + 0.05, z, 0.036, 0.036)], 3, china)
        b.fan(ring[-1], (0, y + 0.1, z), china)
    return done(b, 'bobTelPole24', sharp=50)


def build_plank_wall():
    """Planks on posts behind a bank: 4 m along x, leaning out 10 degrees (the top towards +z), props behind it,
    the bank's snow heaped against its track side (-z)."""
    b = Builder()
    L, h, tilt = PLANK_WALL
    for k in range(5):
        y0, y1 = 0.02 + k * 0.28, 0.02 + k * 0.28 + 0.255
        both(b, [(-L / 2, y0, 0.0), (L / 2, y0, 0.0), (L / 2, y1, 0.0), (-L / 2, y1, 0.0)], S(TIMBER[(k * 2) % 3]), S(TIMBER[(k + 1) % 3]))
    for x in (-1.5, 0.0, 1.5):
        open_box(b, (x - 0.055, -0.4, 0.0), (x + 0.055, h + 0.08, 0.11), S(BEAM))
    turn(b, 0, 'x', tilt)
    for x in (-1.5, 1.5):  # a prop behind
        q = rotated((x, h * 0.72, 0.11), 'x', tilt)
        both(b, [(x - 0.05, q[1], q[2]), (x + 0.05, q[1], q[2]), (x + 0.05, -0.1, q[2] + 0.75), (x - 0.05, -0.1, q[2] + 0.75)], S(TIMBER[1]))
    top = rotated((0.0, h * 0.78, 0.0), 'x', tilt)
    face_to(b, [(-L / 2, top[1], top[2] - 0.01), (L / 2, top[1], top[2] - 0.01), (L / 2, -0.1, -1.15), (-L / 2, -0.1, -1.15)], S(SNOW), (0, 1, -1))
    return done(b, 'bobPlankWall24', sharp=30)


def build_cross():
    """The wayside cross of still 3: a weathered post cut in at the neck under a rounded head, a small cross-piece
    low on it, snow on the head."""
    b = Builder()
    wood, dark = S('#8a8274'), S('#6f685c')
    stack(b, [(0, -0.4, 0, 0.1, 0.1), (0, 2.2, 0, 0.082, 0.082), (0, 2.26, 0, 0.055, 0.055), (0, 2.32, 0, 0.098, 0.098), (0, 2.5, 0, 0.102, 0.102), (0, CROSS - 0.02, 0, 0.06, 0.06)], 4,
          [wood, dark, dark, wood, S(SNOW)], phase=math.pi / 4, top=S(SNOW))
    open_box(b, (-0.035, 1.43, -0.27), (0.035, 1.58, 0.27), dark, bottom=True)
    return done(b, 'bobCross24', sharp=40)


def build_shed():
    """The shed of still 3: boarded walls, a deep roof of snow with wide eaves, a stone chimney with a cap, a dark
    doorway with stacked wood, a ladder hung along the wall. Its ridge runs along x; the origin is the middle of
    its foot and the door is on the +z side."""
    b = Builder()
    L, W, top = SHED
    x, z, eave, ridge = L / 2, W / 2, 2.2, 3.15
    walls = [S(c) for c in ('#6b5644', '#5e4a3a', '#75604c')]
    snow, shadow, under, dark = S(SNOW), S(SNOW_SHADE), S('#4a3a2c'), S('#1c1815')
    o, e, t = 0.55, 0.5, top - ridge  # how far the roof stands out at the eave and at the gables, the snow on it
    for s in (-1, 1):
        for k, (x0, x1) in enumerate(((-x, 0.0), (0.0, x))):
            face_to(b, [(x0, -0.3, s * z), (x1, -0.3, s * z), (x1, eave, s * z), (x0, eave, s * z)], walls[(k + (s > 0)) % 3], (0, 0, s))
        face_to(b, [(s * x, -0.3, -z), (s * x, -0.3, z), (s * x, eave, z), (s * x, eave, -z)], walls[1 + (s > 0)], (s, 0, 0))
        face_to(b, [(s * x, eave, -z), (s * x, eave, z), (s * x, ridge, 0.0)], walls[0], (s, 0, 0))
        ey, ez = eave - 0.2, s * (z + o)
        sy, sz = ey + t * 0.75, ez - s * 0.12
        face_to(b, [(-x - e, ey, ez), (x + e, ey, ez), (x + e, ridge, 0.0), (-x - e, ridge, 0.0)], under, (0, -1, s * 0.2))
        face_to(b, [(-x - e, sy, sz), (x + e, sy, sz), (x + e, top, 0.0), (-x - e, top, 0.0)], snow if s > 0 else S('#e3e9f1'), (0, 1, s * 0.4))
        face_to(b, [(-x - e, ey, ez), (x + e, ey, ez), (x + e, sy, sz), (-x - e, sy, sz)], shadow, (0, 0, s))
        for g in (-1, 1):
            gx = g * (x + e)
            face_to(b, [(gx, ey, ez), (gx, ridge, 0.0), (gx, top, 0.0), (gx, sy, sz)], shadow, (g, 0, 0))
    # the chimney, through the +z slope
    open_box(b, (-1.9, 2.6, 0.55), (-1.45, top + 0.55, 1.0), S('#9a958c'))
    open_box(b, (-1.96, top + 0.55, 0.49), (-1.39, top + 0.68, 1.06), snow, bottom=True)
    d0, d1 = SHED_DOOR[0] - 0.65, SHED_DOOR[0] + 0.65
    face_to(b, [(d0, -0.3, z + 0.01), (d1, -0.3, z + 0.01), (d1, 1.75, z + 0.01), (d0, 1.75, z + 0.01)], dark, (0, 0, 1))  # the doorway
    face_to(b, [(d0 + 0.05, -0.3, z + 0.02), (d1 - 0.05, -0.3, z + 0.02), (d1 - 0.05, 0.95, z + 0.02), (d0 + 0.05, 0.95, z + 0.02)], S('#8a6f52'), (0, 0, 1))  # stacked wood
    rail = S('#a08a6c')
    for y in (1.0, 1.32):  # the ladder, hung flat on the wall
        face_to(b, [(-2.9, y, z + 0.04), (0.6, y, z + 0.04), (0.6, y + 0.05, z + 0.04), (-2.9, y + 0.05, z + 0.04)], rail, (0, 0, 1))
    for k in range(6):
        rx = -2.7 + 0.62 * k
        face_to(b, [(rx, 1.05, z + 0.035), (rx + 0.04, 1.05, z + 0.035), (rx + 0.04, 1.32, z + 0.035), (rx, 1.32, z + 0.035)], rail, (0, 0, 1))
    # the drift against the wall
    face_to(b, [(-x - 0.6, -0.1, z + 1.3), (1.0, -0.1, z + 1.5), (0.9, 0.7, z), (-x, 0.9, z)], snow, (0, 1, 1))
    face_to(b, [(-x - 0.6, -0.1, z + 1.3), (-x, 0.9, z), (-x, 0.5, -z * 0.2), (-x - 1.1, -0.1, 0.0)], shadow, (-1, 1, 0.2))
    return done(b, 'bobShed24', sharp=30)


def build_straw():
    """A heap of straw with snow on it, for the end of the run-out."""
    b = Builder()
    L, W, h = STRAW
    straw = [S(c) for c in ('#cfae58', '#c29f4a', '#b89544')]
    snow = S(SNOW)
    n = 8
    ring = lambda k, y: [((L / 2) * k * (1 + wob(j, y * 10 + 1, 0.1)) * math.cos(2 * math.pi * j / n), y + 0.06 * wob(j, 5 + y),
                          (W / 2) * k * (1 + wob(j, y * 10 + 2, 0.1)) * math.sin(2 * math.pi * j / n)) for j in range(n)]
    ids = b.grid([ring(1.0, -0.08), ring(0.86, 0.3), ring(0.5, 0.66)], lambda r, c: straw[(r + c) % 3] if (r == 0 or c % 3) else snow, closed=True)
    p = b.vert((0.1, h, 0.05))
    for j in range(n):
        b.face((ids[-1][j], p, ids[-1][(j + 1) % n]), snow if j % 3 != 1 else straw[0])
    return done(b, 'bobStraw24', sharp=35)


# ---------- the cableway ----------
#
# The telepherique des Glaciers (Ceretti & Tanfani, built by Dyle & Bacalan), as it stood half built in the winter
# of 1923-24: tapering towers of riveted lattice on feet of dressed granite, a carrying cable each side 4 m apart
# and the haul ropes under them. Beside it the service line of 1911 that built it and that carried the bobs up:
# one cable on timber trestles, an open plank car slung from a beam on two pairs of wheels, a timber shed over the
# great wheel at its end.

PYLON = 13.62  # to the carrying cables
PYLON_FOOT = 1.2
PYLON_HEAD = 12.7  # where the cross-head sits
CABLE = (PYLON, 2.0)  # a carrying cable's height on its saddle, and its distance from the middle
HAUL = 12.6
TRESTLE = 7.0
SERVICE_CABLE = 6.78
CAR = (3.6, 0.95, 1.52)  # the platform: long, wide, how far its deck hangs under the cable
STATION = (9.0, 6.0, 6.0)
QUAY = 1.1
STATION_WHEEL = ((-1.2, 2.55, 0.0), 1.1)
STATION_SHED = (-4.0, 1.4, 2.5)  # the shed's posts: from x, to x, their z


def strip(b, a, c, w, mat, facing, two=False):
    """A flat bar from a to c, w wide, lying in the plane that faces `facing`."""
    a, c, f = Vector(a), Vector(c), Vector(facing).normalized()
    side = (c - a).cross(f).normalized() * (w / 2)
    pts = [tuple(a - side), tuple(c - side), tuple(c + side), tuple(a + side)]
    if two:
        both(b, pts, mat)
    else:
        face_to(b, pts, mat, tuple(f))


def disc(x, y, z, r, n=6):
    """A wheel seen from the side: n corners in the plane z."""
    return [(x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n), z) for k in range(n)]


def build_pylon():
    """A line pylon: a foot of dressed granite, a tapering tower of four angle irons braced with crossed flats (each
    face seen from outside), a cross-head with a saddle for each carrying cable and a roller under it for the
    haul rope. The line runs along x."""
    b = Builder()
    iron, dark = S('#5d6169'), S('#4a4e55')
    f = PYLON_FOOT
    ids = stack(b, [(0, -0.4, 0, 2.5, 2.5), (0, f * 0.5, 0, 2.38, 2.38), (0, f * 0.5, 0, 2.3, 2.3), (0, f, 0, 2.2, 2.2)], 4, [S(GRANITE[1]), S(GRANITE[0]), S(GRANITE[2])], phase=math.pi / 4)
    b.cap(ids[-1], S(SNOW), flip=True)
    y0, y1, h0, h1 = f, PYLON_HEAD, 1.3, 0.42
    half = lambda y: lerp(h0, h1, (y - y0) / (y1 - y0))
    levels = [y0, 3.9, 6.3, 8.4, 10.2, 11.6, y1]
    for sx in (-1, 1):
        for sz in (-1, 1):
            rod(b, [(sx * h0, y0 - 0.05, sz * h0), (sx * h1, y1, sz * h1)], [0.06, 0.045], 3, iron)
    for n in ((1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1)):
        t = (-n[2], 0, n[0])  # along the face
        at = lambda y, s: (n[0] * half(y) + t[0] * s * half(y), y, n[2] * half(y) + t[2] * s * half(y))
        for k, (ya, yb) in enumerate(zip(levels, levels[1:])):
            strip(b, at(ya, -1), at(yb, 1), 0.07, dark, n)
            strip(b, at(ya, 1), at(yb, -1), 0.07, dark, n)
            if k % 2 == 1:
                strip(b, at(yb, -1), at(yb, 1), 0.09, iron, n)
    cy, cz = CABLE
    open_box(b, (-0.22, y1 - 0.05, -cz - 0.35), (0.22, y1 + 0.42, cz + 0.35), iron, bottom=True)  # the cross-head
    for s in (-1, 1):
        strip(b, (0.0, y1 - 0.9, s * h1), (0.0, y1, s * (cz - 0.1)), 0.1, dark, (1, 0, 0), two=True)  # its knee
        open_box(b, (-0.55, y1 + 0.42, s * cz - 0.07), (0.55, cy - 0.02, s * cz + 0.07), dark)  # the saddle
        both(b, disc(0.0, HAUL - 0.25, s * cz, 0.25), S(IRON))  # the haul rope's roller
    return done(b, 'bobPylon24', sharp=30)


def build_trestle():
    """A trestle of the service line (a "cabrette"), built of trunks felled on the spot: four splayed legs tied
    and braced, a cap beam with the cable's sheave, stones heaped on its foot. The line runs along x."""
    b = Builder()
    log, tie = (S('#6f5a45'), S('#7d6750')), S('#86705a')
    foot, head, top = (1.15, 0.95), (0.34, 0.3), TRESTLE - 0.55
    at = lambda y, sx, sz: (sx * lerp(foot[0], head[0], y / top), y, sz * lerp(foot[1], head[1], y / top))
    for k, (sx, sz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        rod(b, [at(-0.3, sx, sz), at(top, sx, sz)], [0.1, 0.075], 4, log[k % 2])
    faces = [((-1, -1), (1, -1), (0, 0, -1)), ((1, -1), (1, 1), (1, 0, 0)), ((1, 1), (-1, 1), (0, 0, 1)), ((-1, 1), (-1, -1), (-1, 0, 0))]
    for y in (2.1, 4.3):
        for a, c, n in faces:
            strip(b, at(y, *a), at(y, *c), 0.13, tie, n, two=True)
    for k, (a, c, n) in enumerate(faces):
        strip(b, at(0.2, *a), at(2.1, *c), 0.11, log[1], n, two=True)
        if k % 2 == 0:
            strip(b, at(2.1, *c), at(4.3, *a), 0.11, log[1], n, two=True)
    open_box(b, (-0.5, top, -0.45), (0.5, top + 0.16, 0.45), tie, bottom=True)
    both(b, disc(0.0, SERVICE_CABLE - 0.26, 0.0, 0.26), S(IRON))
    ids = stack(b, [(0, -0.3, 0, 1.75, 1.5), (0.05, 0.35, 0, 1.2, 1.0)], 5, S(GRANITE[1]), phase=0.3)
    b.cap(ids[-1], S(SNOW), flip=True)
    return done(b, 'bobTrestle24', sharp=35)


def build_goods_car():
    """The service line's open car, from the photograph of 1911: an iron beam that rides the cable on two pairs
    of wheels, and slung under it by two hangers a plank platform with a low board along one side, long enough for
    a bobsleigh. The origin is the cable, at the middle of the beam; +x is up the line. The platform hangs
    parallel to the cable."""
    b = Builder()
    iron, dark, plank = S('#4a4e55'), S(IRON), [S(c) for c in ('#9a7d58', '#8a6f4c', '#a58965')]
    L, W, drop = CAR
    open_box(b, (-1.95, -0.3, -0.045), (1.95, -0.16, 0.045), iron, bottom=True)
    for x in (-1.72, -1.34, 1.34, 1.72):
        both(b, disc(x, 0.16, 0.0, 0.16), dark)
    for x in (-1.53, 1.53):
        both(b, [(x - 0.24, 0.2, 0.05), (x + 0.24, 0.2, 0.05), (x + 0.16, -0.2, 0.05), (x - 0.16, -0.2, 0.05)], iron)  # a wheel pair's cheek
    for x in (-1.2, 1.2):
        rod(b, [(x, -0.3, 0.0), (x, -drop + 0.05, 0.0)], [0.022, 0.022], 3, dark, ref=(1, 0, 0))
        beam(b, (x, -drop - 0.11, -W / 2), (x, -drop - 0.11, W / 2), 0.09, 0.1, plank[1])  # a bearer under the deck
    open_box(b, (-L / 2, -drop - 0.06, -W / 2), (L / 2, -drop, W / 2), plank[0], bottom=True)
    face_to(b, [(-L / 2, -drop + 0.001, -0.15), (L / 2, -drop + 0.001, -0.15), (L / 2, -drop + 0.001, 0.17), (-L / 2, -drop + 0.001, 0.17)], plank[2], (0, 1, 0))
    both(b, [(-L / 2, -drop, -W / 2), (L / 2, -drop, -W / 2), (L / 2, -drop + 0.22, -W / 2), (-L / 2, -drop + 0.22, -W / 2)], plank[1], plank[2])
    rod(b, [(-0.1, -0.3, 0.0), (0.0, -0.52, 0.0), (0.1, -0.3, 0.0)], [0.02, 0.03, 0.02], 3, dark, ref=(0, 0, 1))  # the haul rope's clamp
    return done(b, 'bobGoodsCar24', sharp=35)


def build_station():
    """The service line's station at the start, from the photograph of 1911: a quay of dry granite, and on it an
    open timber shed (posts with knee braces, a boarded gable at the back, a pitched roof under snow) over the great
    cable wheel on its timber frame. The cable leaves through the open end (+x); the sleds are lifted off on the
    open part of the quay before it. The origin is the middle of its foot."""
    b = Builder()
    L, W, top = STATION
    x, z = L / 2, W / 2
    post, wood, snow, shadow, iron = S(BEAM), [S(c) for c in TIMBER], S(SNOW), S(SNOW_SHADE), S(IRON)
    r2 = math.sqrt(2.0)
    ids = stack(b, [(0, -0.4, 0, (x + 0.25) * r2, (z + 0.25) * r2), (0, QUAY * 0.5, 0, (x + 0.1) * r2, (z + 0.1) * r2), (0, QUAY * 0.5, 0, (x + 0.06) * r2, (z + 0.06) * r2), (0, QUAY, 0, x * r2, z * r2)], 4,
                [S(GRANITE[1]), S(GRANITE[0]), S(GRANITE[2])], phase=math.pi / 4)
    b.cap(ids[-1], S('#e6ebf2'), flip=True)
    for k in range(2):  # steps up to the quay on the +z side
        open_box(b, (2.2, -0.3, z), (3.6, QUAY - 0.37 * (k + 1) + 0.02, z + 0.45 * (k + 1)), S(GRANITE[k % 3]))
    x0, x1, zz = STATION_SHED
    eave, ridge = 4.1, 5.45
    for px in (x0, (x0 + x1) / 2, x1):
        for s in (-1, 1):
            open_box(b, (px - 0.1, QUAY, s * zz - 0.1), (px + 0.1, eave, s * zz + 0.1), post, top=False)
            if px > x0:
                strip(b, (px, eave - 0.9, s * (zz - 0.1)), (px, eave - 0.02, s * (zz - 1.0)), 0.13, wood[1], (1, 0, 0), two=True)  # a knee brace
        beam(b, (px, eave - 0.1, -zz - 0.3), (px, eave - 0.1, zz + 0.3), 0.16, 0.2, wood[0])
    for s in (-1, 1):
        ey, ez = eave - 0.32, s * (zz + 0.75)
        sy, sz = ey + 0.34, ez - s * 0.1
        face_to(b, [(x0 - 0.5, ey, ez), (x1 + 0.6, ey, ez), (x1 + 0.6, ridge, 0.0), (x0 - 0.5, ridge, 0.0)], S('#5c4a3a'), (0, -1, s * 0.2))
        face_to(b, [(x0 - 0.5, sy, sz), (x1 + 0.6, sy, sz), (x1 + 0.6, top, 0.0), (x0 - 0.5, top, 0.0)], snow if s > 0 else S('#e3e9f1'), (0, 1, s * 0.4))
        face_to(b, [(x0 - 0.5, ey, ez), (x1 + 0.6, ey, ez), (x1 + 0.6, sy, sz), (x0 - 0.5, sy, sz)], shadow, (0, 0, s))
        for gx, g in ((x0 - 0.5, -1), (x1 + 0.6, 1)):
            face_to(b, [(gx, ey, ez), (gx, ridge, 0.0), (gx, top, 0.0), (gx, sy, sz)], shadow, (g, 0, 0))
        both(b, [(x0, QUAY, s * zz), ((x0 + x1) / 2, QUAY, s * zz), ((x0 + x1) / 2, QUAY + 1.5, s * zz), (x0, QUAY + 1.5, s * zz)], wood[1 + (s > 0)], wood[0])  # a low side wall, at the back
    both(b, [(x0, QUAY, -zz), (x0, QUAY, zz), (x0, eave, zz), (x0, eave, -zz)], wood[2], wood[1])  # the back, boarded
    both(b, [(x0, eave, -zz - 0.3), (x0, eave, zz + 0.3), (x0, ridge - 0.05, 0.0)], wood[0], wood[1])
    # the great wheel, upright in the line of the cable, on an A-frame
    (wx, wy, wz), r = STATION_WHEEL
    n = 8
    inner, outer = disc(wx, wy, wz, r - 0.14, n), disc(wx, wy, wz, r, n)
    for k in range(n):
        both(b, [inner[k], outer[k], outer[(k + 1) % n], inner[(k + 1) % n]], iron)
    for k in range(3):
        a = math.pi / 3 * k + 0.3
        strip(b, (wx - (r - 0.1) * math.cos(a), wy - (r - 0.1) * math.sin(a), wz), (wx + (r - 0.1) * math.cos(a), wy + (r - 0.1) * math.sin(a), wz), 0.07, S(IRON_LIGHT), (0, 0, 1), two=True)
    for s in (-1, 1):
        for dx in (-0.8, 0.8):
            rod(b, [(wx + dx, QUAY, s * 0.42), (wx, wy, s * 0.32)], [0.08, 0.07], 3, wood[1])
    rod(b, [(wx, wy, -0.4), (wx, wy, 0.4)], [0.05, 0.05], 4, iron, ref=(1, 0, 0))
    open_box(b, (x0 + 0.5, QUAY, 1.0), (x0 + 1.5, QUAY + 0.9, 2.0), S('#4a4038'))  # the winch
    return done(b, 'bobStation24', sharp=30)


# ---------- the men after a crash ----------
#
# A crewman on his feet again and one still sitting in the snow, each one part, dressed as bobMan24. The origin is
# on the snow under the middle of the hips; they face +x.

UP_HIP = 0.905  # the standing man's hips over the snow
UP_LEAN = -12.0  # he leans forward
DOWN_SEAT = 0.035  # the sitting man's seat over the snow
DOWN_LEAN = 18.0  # he leans back on his arm


def whole_leg(b, hip, knee, ankle, toe, ref=(0, 0, 1)):
    """A leg from the hip through the knee and the ankle to the toe: breeches, the stocking's turn-over, the
    stocking, the boot."""
    br, stock, turnover, boot, sole = S(BREECHES), S(STOCKING), S(TURNOVER), S(BOOT), S(SOLE)
    hip, knee, ankle, toe = Vector(hip), Vector(knee), Vector(ankle), Vector(toe)
    d = (ankle - knee).normalized()
    rod(b, [hip, knee, knee + d * 0.07, ankle - d * 0.1, ankle], [0.094, 0.068, 0.058, 0.046, 0.05], 4, [br, turnover, stock, boot], ref=ref, phase=math.pi / 4)
    f = (toe - ankle).normalized()
    rod(b, [ankle - f * 0.04, toe], [0.05, 0.04], 3, boot, start=boot, end=sole, ref=(0, 0, 1) if abs(f.z) < 0.9 else (1, 0, 0))


def build_man_up():
    """A crewman on his feet after a crash: knees a little bent, leaning forward, his right mitten brushing the
    snow off his thigh, his left arm half raised for balance, his head down to look."""
    b = Builder()
    hip = Vector((0.0, UP_HIP, 0.0))
    left = Vector(lean((0.0, SHOULDER[1], -SHOULDER[2]), UP_LEAN)) + hip
    arms = (((0.05, 1.06, 0.28), (0.13, 0.76, 0.18)),
            (tuple(left + Vector((0.04, -0.17, -0.2))), tuple(left + Vector((0.18, -0.05, -0.42)))))
    upper(b, UP_LEAN, arms=arms, head_back=-8.0, at=tuple(hip), arm_n=3)
    whole_leg(b, (0.0, UP_HIP + 0.02, 0.095), (0.13, 0.49, 0.125), (0.0, 0.035, 0.14), (0.2, 0.022, 0.16))
    whole_leg(b, (0.0, UP_HIP + 0.02, -0.095), (0.10, 0.49, -0.125), (-0.07, 0.035, -0.145), (0.13, 0.022, -0.18))
    return done(b, 'bobManUp24', sharp=50)


def build_man_down():
    """A crewman sitting in the snow after a crash: his legs out before him and apart, his right arm propping him
    up behind, his left mitten to his head, snow on his shoulders and in his lap."""
    b = Builder()
    at = (0.0, DOWN_SEAT, 0.0)
    arms = (((-0.30, 0.27, 0.27), (-0.40, 0.05, 0.30)), ((0.05, 0.60, -0.34), (-0.12, 0.72, -0.15)))
    upper(b, DOWN_LEAN, arms=arms, head_back=-14.0, at=at, arm_n=3)
    for s in (1, -1):
        whole_leg(b, (0.0, DOWN_SEAT + 0.075, s * 0.09), (0.42, 0.15, s * 0.2), (0.80, 0.075, s * 0.33), (0.84, 0.27, s * 0.36), ref=(0, 1, 0))
    snow = S(SNOW)
    put = lambda q: tuple(Vector(lean(q, DOWN_LEAN)) + Vector(at))
    for s in (1, -1):  # on his shoulders
        face_to(b, [put((-0.055, 0.526, s * 0.16)), put((0.055, 0.526, s * 0.16)), put((0.04, 0.549, s * 0.118)), put((-0.04, 0.549, s * 0.118))], snow, lean((0.0, 1.0, s * 0.7), DOWN_LEAN))
    ring = [(0.1, 0.205, -0.15), (0.1, 0.205, 0.15), (0.3, 0.22, 0.2), (0.38, 0.16, 0.0), (0.3, 0.22, -0.2)]  # in his lap
    for k in range(5):
        face_to(b, [ring[k], ring[(k + 1) % 5], (0.2, 0.268, 0.0)], snow if k % 2 else S('#e6ebf2'), (0, 1, 0))
    return done(b, 'bobManDown24', sharp=50)


# ---------- everything ----------

def build():
    parts = {
        'bobSled24': build_sled(),
        'bobBogie24': build_bogie(),
        'bobWheel24': build_wheel(),
        'bobRake24': build_rake(),
        'bobPlate24': build_plate(),
        'bobLegs24': build_legs(),
        'bobPilot24': build_pilot(),
        'bobPilotArm24': build_pilot_arm(),
        'bobPilotForearm24': build_pilot_forearm(),
        'bobBib24': build_bib(),
        'bobMan24': build_man('bobMan24', scarf=True, hands=lap_hand),
        'bobManB24': build_man('bobManB24', wide=1.07, hat='balaclava'),
        'bobBrakeman24': build_brakeman(),
        'bobCloth24': build_cloth(),
        'bobPusher24': build_pusher('bobPusher24', 1),
        'bobPusher24B': build_pusher('bobPusher24B', -1),
        'bobStarter24': build_starter(),
        'bobHook24': build_hook(),
        'bobBellMan24': build_bell_man(),
        'bobBellArm24': build_bell_arm(),
        'bobSoldier24': build_soldier(),
        'bobTimers24': build_timers(),
        'bobNotice24': build_notice(),
        'bobNoticeFace24': build_notice_face(),
        'bobNameBoard24': build_name_board(),
        'bobBanner24': build_banner(),
        'bobBannerFrame24': build_banner_frame(),
        'bobStand24': build_stand(),
        'bobFence24': build_fence(),
        'bobTelPole24': build_tel_pole(),
        'bobPlankWall24': build_plank_wall(),
        'bobCross24': build_cross(),
        'bobShed24': build_shed(),
        'bobStraw24': build_straw(),
        'bobSledIdle24': build_sled_idle(),
        'bobPylon24': build_pylon(),
        'bobTrestle24': build_trestle(),
        'bobGoodsCar24': build_goods_car(),
        'bobStation24': build_station(),
        'bobManUp24': build_man_up(),
        'bobManDown24': build_man_down(),
    }
    r4 = lambda p: [round(float(c), 4) for c in p]
    tooth = (PIVOT[0] - RAKE_ARM - 0.025, PIVOT[1] - 0.12)
    meta = {'bob24': {
        'sled': {'size': list(SLED), 'deck': DECK_TOP, 'seatTop': SEAT_TOP, 'seats': [[x, SEAT_TOP, 0.0] for x in SEATS],
                 'kingPin': list(PIN), 'pinTop': PIN_TOP, 'turn': TURN, 'wheelRatio': WHEEL_RATIO,
                 'wheel': {'at': list(COLUMN_FOOT), 'axis': r4(column_axis()), 'rake': COLUMN_RAKE, 'hub': r4(hub()), 'radius': WHEEL_R},
                 'rake': {'pivot': list(PIVOT), 'drop': [0.0, RAKE_DROP], 'arm': RAKE_ARM, 'teeth': r4((tooth[0], tooth[1], 0.0)), 'half': 0.3,
                          'grip': r4((PIVOT[0] + LEVER[0], PIVOT[1] + LEVER[1], RAKE_Z))},
                 'push': [list(PUSH), [PUSH[0], PUSH[1], -PUSH[2]]], 'bow': [1.7, 0.25, 0.0],
                 'plate': {'at': list(PLATE_AT), 'size': list(PLATE)}, 'runner': GAUGE},
        'crew': {'order': ['bobPilot24', 'bobMan24', 'bobManB24', 'bobMan24', 'bobBrakeman24'], 'legs': 'bobLegs24',
                 'back': LEAN, 'lean': LIMITS,
                 'shoulder': list(SHOULDER), 'knee': list(KNEE), 'ankle': list(ANKLE), 'head': 0.86,
                 'pilot': {'shoulder': r4(pilot_shoulder()), 'upper': ARM[0], 'fore': ARM[1], 'elbow': list(ELBOW), 'handAngle': HAND_ANGLE, 'follow': FOLLOW,
                           'rim': [r4(rim_point(1)), r4(rim_point(-1))]},
                 'bib': {'on': 'bobPilot24', 'size': [2 * BIB[2], BIB[1] - BIB[0]]}, 'cloth': {'on': 'bobBrakeman24', 'size': [CLOTH[0], CLOTH[1]]}},
        'pusher': {'hip': PUSHER_HIP, 'hands': [list(PUSHER_HANDS), [PUSHER_HANDS[0], PUSHER_HANDS[1], -PUSHER_HANDS[2]]],
                   'behind': round(PUSH[0] - PUSHER_HANDS[0], 4), 'cloth': {'at': [0.0, PUSHER_HIP, 0.0], 'turn': PUSHER_LEAN - LEAN['bobBrakeman24']}},
        'starter': {'grip': list(STARTER_GRIP), 'high': r4(pole_point(STARTER_HIGH)), 'foot': r4(pole_point(0.0)), 'pole': STARTER_POLE,
                    'hook': {'length': HOOK, 'grip': HOOK_GRIP, 'tip': r4(hook_tip())}},
        'bell': {'shoulder': list(STAND_SHOULDER), 'mouth': list(BELL), 'swing': [-20.0, 40.0]},
        'timers': {'table': list(TIMER_TABLE), 'back': TIMERS_BACK},
        'notice': {'size': [NOTICE[0], NOTICE[1]], 'middle': NOTICE[2], 'edge': NOTICE_EDGE},
        'nameBoard': {'size': list(NAME_BOARD)},
        'banner': {'size': list(BANNER), 'ropes': [list(q) for q in BANNER_ROPES]},
        'stand': {'size': list(STAND), 'steps': STEPS, 'rise': STAND[2] / STEPS, 'tread': STAND[1] / STEPS, 'rail': STAND_RAIL},
        'fence': {'size': list(FENCE)},
        'telPole': {'height': TEL_POLE, 'wires': [[0.0, y + 0.05, s * INSULATOR_OUT] for y, s in INSULATORS]},
        'plankWall': {'size': [PLANK_WALL[0], PLANK_WALL[1]], 'lean': PLANK_WALL[2]},
        'cross': {'height': CROSS},
        'shed': {'size': list(SHED), 'door': [SHED_DOOR[0], 0.0, SHED_DOOR[1]]},
        'straw': {'size': list(STRAW)},
        'pylon': {'height': PYLON, 'foot': PYLON_FOOT, 'footHalf': 1.77, 'carry': [[0.0, CABLE[0], CABLE[1]], [0.0, CABLE[0], -CABLE[1]]],
                  'haul': [[0.0, HAUL, CABLE[1]], [0.0, HAUL, -CABLE[1]]]},
        'trestle': {'height': TRESTLE, 'cable': [0.0, SERVICE_CABLE, 0.0]},
        'car': {'deck': [CAR[0], CAR[1]], 'drop': CAR[2], 'beam': 3.9, 'board': -1},
        'station': {'size': list(STATION), 'quay': QUAY, 'wheel': {'at': list(STATION_WHEEL[0]), 'radius': STATION_WHEEL[1]},
                    'cable': [STATION_WHEEL[0][0], STATION_WHEEL[0][1] + STATION_WHEEL[1], 0.0], 'shed': list(STATION_SHED)},
    }}
    return parts, meta


# ---------- check pictures ----------

R = c24.R
MIRROR = c24.MIRROR
TO_BLENDER = c24.TO_BLENDER
shot = c24.shot


class Stage:
    """Copies of parts put where the game would put them."""

    def __init__(self, parts):
        self.parts = parts
        self.shown = []
        self.reach = (9.0, 0.0)  # the nearest and the farthest the pilot's hands were from his shoulders

    def put(self, name, at=(0, 0, 0), turn=0.0, rot=None, mirror=False, scale=1.0, base=None):
        """`base`: a (rotation, place) the part's own place and turn are inside of."""
        o = bpy.data.objects.new(f'show-{name}', self.parts[name].data)
        bpy.context.scene.collection.objects.link(o)
        r = R('Y', turn) @ (rot or Matrix.Identity(3))
        if mirror:
            r = r @ MIRROR
        p = Vector(at)
        if base:
            r = base[0] @ r
            p = base[0] @ p + Vector(base[1])
        m = (TO_BLENDER @ (r * scale) @ TO_BLENDER.transposed()).to_4x4()
        m.translation = Vector(vgpm.g2b(tuple(p)))
        o.matrix_world = m
        self.shown.append(o)
        return o

    def mesh(self, name, b, colour=None):
        o = done(b, f'show-{name}')
        self.shown.append(o)
        return o

    def clear(self):
        for o in self.shown:
            bpy.data.objects.remove(o)
        self.shown.clear()

    def sled(self, at=(0, 0, 0), turn=0.0, bank=0.0, pitch=0.0, steer=0.0, side=0.0, forward=0.0, rake=0.0, crew=True, pusher=None, wheel=None):
        """The sled as the game builds it. bank: rolled about its own x; steer: the bogie, degrees; side, forward:
        the men's lean; rake: the brake's drop."""
        base = (R('Y', turn) @ R('Z', pitch) @ R('X', bank), at)
        P = lambda name, p=(0, 0, 0), **kw: self.put(name, p, base=base, **kw)
        P('bobSled24')
        P('bobPlate24')
        P('bobBogie24', PIN, rot=R('Y', -steer))
        axis = Vector(column_axis())
        spin = Matrix.Rotation(math.radians((wheel if wheel is not None else -steer * WHEEL_RATIO)), 3, axis)  # with the bogie
        P('bobWheel24', COLUMN_FOOT, rot=spin)
        P('bobRake24', PIVOT, rot=R('Z', rake))
        if not crew:
            return base
        order = ['bobPilot24', 'bobMan24', 'bobManB24', 'bobMan24', 'bobBrakeman24']
        for k, (name, x) in enumerate(zip(order, SEATS)):
            if pusher and k == 4:
                continue
            seat = (x, SEAT_TOP, 0.0)
            P('bobLegs24', seat)
            fwd, lean_side = forward, side
            if k == 0:  # the wheel is before the pilot's chest, and he steers: he leans less than his crew
                fwd, lean_side = min(forward, LIMITS['pilotForward']), clamp(side, -LIMITS['pilotSide'], LIMITS['pilotSide'])
            body = R('X', lean_side) @ R('Z', -fwd)
            P(name, seat, rot=body)
            if k == 0:
                P('bobBib24', seat, rot=body)
                along = Vector((1, 0, 0))
                for s in (1, -1):
                    sh, rim = pilot_reach(s, fwd, lean_side, wheel if wheel is not None else -steer * WHEEL_RATIO)
                    self.reach = (min(self.reach[0], (rim - sh).length), max(self.reach[1], (rim - sh).length))
                    elbow, hand = elbow_of(sh, rim, s)
                    P('bobPilotArm24', tuple(sh), rot=along.rotation_difference(elbow - sh).to_matrix())
                    P('bobPilotForearm24', tuple(elbow), rot=along.rotation_difference(hand - elbow).to_matrix())
            if k == 4:
                P('bobCloth24', seat, rot=body)
        if pusher:
            P(pusher, (PUSH[0] - PUSHER_HANDS[0], 0, 0))
        return base


def check_pictures(parts, folder):
    P = lambda file, objs, d, **kw: shot(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        P(f'bob24-part-{name}.png', [parts[name]], (1, 0.35, 0.8), width=700)
        P(f'bob24-part-{name}-back.png', [parts[name]], (-1, 0.3, -0.6), width=700)
    st = Stage(parts)

    # the sled bare, from all round
    st.sled(crew=False)
    for file, d in (('side', (0.02, 0.05, 1)), ('top', (0.02, 1, 0.02)), ('q', (1, 0.5, 0.9)), ('back', (-1, 0.4, 0.5)), ('under', (0.6, -0.7, 0.8))):
        P(f'bob24-sled-{file}.png', st.shown, d, width=1500)
    st.clear()
    st.sled(crew=False, steer=TURN, rake=RAKE_DROP)
    P('bob24-sled-turned.png', st.shown, (0.3, 1, 0.3), width=1500)
    P('bob24-sled-turned-side.png', st.shown, (0.02, 0.03, 1), width=1500)
    st.clear()

    # the sled with its five men: straight, leant into a curve, bobbing forward, under the brake
    poses = {'straight': dict(), 'curve': dict(side=25.0, steer=12.0, bank=0.0), 'curve-left': dict(side=-25.0, steer=-12.0),
             'bob': dict(forward=30.0), 'back': dict(forward=-8.0), 'brake': dict(rake=RAKE_DROP, forward=-5.0)}
    for pose, kw in poses.items():
        st.sled(**kw)
        for file, d in (('side', (0.02, 0.04, 1)), ('q', (1, 0.45, 0.9)), ('front', (1, 0.2, 0.05)), ('back', (-1, 0.5, 0.45)), ('top', (0.02, 1, 0.02))):
            P(f'bob24-crew-{pose}-{file}.png', st.shown, d, width=1500)
        st.clear()
    st.sled(pusher='bobPusher24')
    P('bob24-push-a.png', st.shown, (0.02, 0.04, 1), width=1500)
    P('bob24-push-q.png', st.shown, (-1, 0.5, 0.9), width=1500)
    st.clear()
    st.sled(pusher='bobPusher24B')
    P('bob24-push-b.png', st.shown, (0.02, 0.04, 1), width=1500)
    st.clear()

    # the joints, close: the hips of leaning men, the pilot over his wheel, the bogie on its pin, the rake down
    for file, kw, pick, d in (('hips-curve', dict(side=25.0, steer=12.0), ('Legs', 'Man', 'Brakeman'), (-1, 0.25, -0.5)),
                              ('hips-bob', dict(forward=30.0), ('Legs', 'Man', 'Brakeman'), (0.02, 0.1, 1)),
                              ('pilot-bob', dict(forward=30.0, steer=TURN), ('Pilot', 'Wheel', 'Bib'), (0.4, 0.5, 1)),
                              ('pilot-bob-side', dict(forward=30.0), ('Pilot', 'Wheel', 'Bib'), (0.02, 0.05, 1)),
                              ('pilot-back', dict(forward=-8.0, steer=-TURN, side=25.0), ('Pilot', 'Wheel', 'Bib'), (0.6, 0.5, -1)),
                              ('pilot-turn', dict(steer=-TURN, side=-25.0), ('Pilot', 'Wheel', 'Bib'), (1, 0.6, 0.5)),
                              ('pilot-top', dict(steer=TURN, side=25.0), ('Pilot', 'Wheel', 'Bib'), (0.3, 1, 0.05)),
                              ('pin', dict(steer=TURN, crew=False), ('Bogie',), (0.5, 0.25, 1)),
                              ('rake', dict(rake=RAKE_DROP, forward=-8.0), ('Rake', 'Brakeman', 'Cloth'), (-0.6, 0.2, 1))):
        st.sled(**kw)
        P(f'bob24-close-{file}.png', [o for o in st.shown if any(k in o.name for k in pick)], d, width=1300, show=st.shown)
        st.clear()

    print('[models] the pilot\'s hands were %.3f to %.3f m from his shoulders; his arms reach %.2f' % (st.reach + (ARM[0] + ARM[1],)))

    # ---------- the film's stills, set up again ----------
    extra = dict(c24.build_spectators(), pine24a=c24.build_pine_a(), pine24b=c24.build_pine_b(), flagPole24=c24.build_flag_pole())
    st = Stage(dict(parts, **extra))
    facing = lambda dx, dz: math.degrees(math.atan2(-dz, dx))  # the turn that makes a part look that way
    crowd = ['spectator24a', 'spectator24b', 'spectator24c', 'spectator24a', 'spectator24d', 'spectator24aUp', 'spectator24b', 'spectator24a']
    some = lambda k: crowd[int((wob(k, 3.0) * 0.5 + 0.5) * 7.99)]

    def snow(name, quads):
        b = Builder()
        for pts, tone, up in quads:
            face_to(b, pts, S(tone), up)
        return st.mesh(name, b)

    def flat(x0, x1, z0, z1, y=0.0, tone=SNOW):
        return ([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], tone, (0, 1, 0))

    def dress(on):
        """Show the game's two colour zones as the game might tint them here: dark coats and hats, white boards."""
        for m in bpy.data.materials:
            zone, _, tone = m.name.partition('-')
            if zone not in ('paint', 'second'):
                continue
            tint = vgpm.SHOW[zone] if not on else ('#ffffff' if (zone == 'paint' and tone in ('#ffffff', '#d8d8d8')) else ('#3c3f48' if zone == 'paint' else '#34353c'))
            rgb = [a * c for a, c in zip(vgpm.hex_rgb(tint), vgpm.hex_rgb(tone))]
            m.diffuse_color = (*[vgpm.srgb_to_linear(c) for c in rgb], 1)

    def see(file, eye, look, fov, res=(1280, 960)):
        vgpm.view(os.path.join(folder, file), eye, look, fov=fov, res=res, objs=st.shown)

    def starter(at, turn):
        st.put('bobStarter24', at, turn)
        grip = Vector(at) + R('Y', turn) @ Vector(STARTER_GRIP)
        st.put('bobHook24', tuple(grip), turn, rot=R('Z', STARTER_POLE))

    def bell_man(at, turn, swing=0.0):
        st.put('bobBellMan24', at, turn)
        st.put('bobBellArm24', tuple(Vector(at) + R('Y', turn) @ Vector(STAND_SHOULDER)), turn, rot=R('Z', swing))

    dress(True)

    # still 4: the start. The sled held by the starter's hook, the crowd a metre behind it
    snow('ground', [flat(-30, 30, -30, 30)])
    st.sled(forward=-6.0)
    starter((2.72, 0.0, -0.38), facing(-1, 0.25))
    for k in range(9):
        st.put(some(k), (-2.4 + 0.62 * k + 0.1 * wob(k, 1), 0.0, -1.5 - 0.35 * (k % 2) + 0.1 * wob(k, 2)), facing(0.1 * wob(k, 4), 1))
    for k in range(7):
        st.put(some(k + 11), (-2.2 + 0.75 * k, 0.0, -2.6 + 0.15 * wob(k, 5)), facing(0, 1))
    see('bob24-scene-start.png', (4.2, 2.3, 2.9), (1.25, 0.6, -0.2), 37)
    see('bob24-scene-start-b.png', (4.6, 1.5, 0.9), (1.2, 0.75, -0.2), 30)
    P('bob24-scene-start-side.png', [o for o in st.shown if 'ground' not in o.name and 'spectator' not in o.name], (0.02, 0.05, 1), width=1500)
    st.clear()

    # still 6: the finish. The stepped stand on the left, the fence along the run-in, the board between two trees
    snow('ground', [flat(-80, 40, -40, 40)])
    for k, x in enumerate((6.0, 10.0, 14.0)):
        st.put('bobStand24', (x, 0.0, 4.0))
        for j in range(12):
            step = 1 + (j + k) % 3
            st.put(some(k * 12 + j), (x - 1.8 + 0.33 * j + 0.05 * wob(j, k), (step + 1) * STAND[2] / STEPS - 0.03, 4.0 + (step + 0.5) * STAND[1] / STEPS), facing(-0.6, -1))
    for k in range(5):
        st.put('bobFence24', (-10.0 + 3.0 * k, 0.0, 3.3), mirror=k % 2 == 1)
    for k in range(14):
        st.put(some(k + 40), (-9.5 + 0.9 * k + 0.2 * wob(k, 6), 0.0, 4.2 + 0.5 * (k % 2)), facing(-0.5, -1))
    st.put('bobSoldier24', (16.5, 0.0, 1.6), facing(-1, -0.1))
    st.put('bobBanner24', (-14.0, 5.2, 0.6))
    st.put('bobBannerFrame24', (-14.0, 5.2, 0.6))
    for s in (-1, 1):
        st.put('pine24a', (-14.3, 0.0, 0.6 + s * 4.9), 40.0 * s)
    for k in range(12):
        st.put('pine24a' if k % 3 else 'pine24b', (-24.0 - 4.0 * (k % 3), 0.0, -17.0 + 3.2 * k), 50.0 * k, scale=1.0 + 0.15 * wob(k, 7))
    for k in range(9):
        st.put('pine24a', (-18.0 + 5.0 * k, 0.0, -7.0 - 1.5 * (k % 2)), 70.0 * k)
    for k in range(3):
        st.put('flagPole24', (1.0 + 1.6 * k, 0.0, 9.0 + 0.4 * k))
    st.put('bobTelPole24', (9.0, 0.0, -4.4))
    st.put('bobTimers24', (2.0, 0.0, -3.6), facing(0, 1))
    st.put('bobNotice24', (4.5, 0.0, 8.2))
    st.put('bobNoticeFace24', (4.5, 0.0, 8.2))
    st.put('bobStraw24', (27.0, 0.0, -3.0), 20.0)
    st.sled(at=(-4.0, 0.0, -0.8), forward=-4.0)
    see('bob24-scene-finish.png', (22.5, 2.9, -0.5), (0.0, 2.3, 1.3), 36)
    see('bob24-scene-finish-b.png', (-2.0, 2.2, -6.0), (9.0, 1.2, 4.5), 45)
    st.clear()

    # stills 1 and 5: a sled high on a bank; the notice board, the people in the snow, the forest
    rad, lip = 4.0, 80.0
    prof = [(rad * math.sin(math.radians(a)), rad * (1 - math.cos(math.radians(a)))) for a in range(0, int(lip) + 1, 10)]
    rim = prof[-1]
    quads = [flat(-16, 16, -18, 0)]
    for k, (p, q) in enumerate(zip(prof, prof[1:])):
        a = math.radians(10 * k + 5)
        quads.append(([(-16, p[1], p[0]), (16, p[1], p[0]), (16, q[1], q[0]), (-16, q[1], q[0])], SNOW if k % 2 else '#e9eef5', (0, math.cos(a), -math.sin(a))))
    quads.append(flat(-16, 16, rim[0], rim[0] + 30, y=rim[1], tone='#e9eef5'))
    snow('bank', quads)
    on = lambda a: (rad * (1 - math.cos(math.radians(a))), rad * math.sin(math.radians(a)))
    y, z = on(52.0)
    st.sled(at=(0.0, y, z), turn=180.0, bank=52.0, side=10.0, steer=5.0)  # it runs towards -x, the bank on its left
    for k in range(3):
        st.put('bobPlankWall24', (-14.0 + 4.0 * k, rim[1], rim[0] + 0.02))
    for k in range(14):
        st.put('pine24a' if k % 4 else 'pine24b', (-15.0 + 2.4 * k, rim[1], rim[0] + 3.0 + 2.5 * (k % 3)), 60.0 * k)
    st.put('bobNameBoard24', (-0.6, rim[1] + 2.3, rim[0] + 3.0 - 0.26), facing(0, -1))
    bell_man((5.0, rim[1], rim[0] + 0.9), facing(-0.3, -1), swing=25.0)
    st.put('bobCross24', (9.5, rim[1], rim[0] + 1.6), facing(0, -1))
    st.put('bobTelPole24', (-4.5, rim[1], rim[0] + 1.4))
    st.put('bobNotice24', (1.3, 0.0, -8.0), facing(0, -1))
    st.put('bobNoticeFace24', (1.3, 0.0, -8.0), facing(0, -1))
    for k in range(6):
        st.put(some(k + 60), (-1.4 - 0.62 * k, 0.0, -7.6 - 0.45 * k + 0.3 * (k % 2)), facing(0.5, 1))
    see('bob24-scene-bank-1.png', (6.5, 4.0, -2.2), (-0.6, 1.5, 3.0), 38)
    see('bob24-scene-bank-5.png', (-0.6, 1.7, -16.0), (-0.3, 1.9, 2.0), 30)
    see('bob24-scene-bank-near.png', (-3.2, 2.6, 0.6), (0.0, y + 0.4, z), 40)
    st.clear()

    # the cableway at the start: the service line's station, a car with a sled on it, a trestle; a pylon of the big line
    snow('ground', [flat(-30, 50, -30, 30, y=-3.0), flat(-9, 9, -7, 7, y=-0.02, tone='#e9eef5')])
    st.put('bobStation24')
    (wx, wy, _), wr = STATION_WHEEL
    cable_y = wy + wr
    st.put('bobTrestle24', (17.0, cable_y - SERVICE_CABLE, 0.0))
    st.put('bobGoodsCar24', (7.0, cable_y, 0.0))
    st.put('bobSledIdle24', (7.0, cable_y - CAR[2], 0.0))
    st.put('bobPylon24', (12.0, -3.0, 9.0))
    st.put('bobShed24', (2.0, -3.0, -13.0), 20.0)
    b = Builder()
    rod(b, [(wx, cable_y, 0.0), (40.0, cable_y, 0.0)], [0.02, 0.02], 3, S(IRON), ref=(0, 1, 0))
    for s in (-1, 1):
        rod(b, [(-20.0, -3.0 + CABLE[0], 9.0 + s * CABLE[1]), (45.0, -3.0 + CABLE[0], 9.0 + s * CABLE[1])], [0.032, 0.032], 3, S(IRON), ref=(0, 1, 0))
        rod(b, [(-20.0, -3.0 + HAUL, 9.0 + s * CABLE[1]), (45.0, -3.0 + HAUL, 9.0 + s * CABLE[1])], [0.015, 0.015], 3, S(IRON), ref=(0, 1, 0))
    st.mesh('cables', b)
    for k in range(4):
        st.put(some(k + 80), (3.0 + 0.8 * k, QUAY, 1.6 + 0.3 * (k % 2)), facing(0.3, -1))
    see('bob24-scene-cableway.png', (24.0, 4.5, -15.0), (6.0, 2.5, 2.0), 42)
    see('bob24-scene-station.png', (13.0, 3.6, -8.5), (1.0, 2.4, 0.0), 40)
    see('bob24-scene-pylon.png', (30.0, 3.0, -6.0), (12.0, 4.2, 9.0), 42, res=(960, 1280))
    st.clear()

    # the men after a crash: from the front, the side and behind; and five of them beside a sled on its side
    for name in ('bobManUp24', 'bobManDown24'):
        for file, d in (('front', (1, 0.12, 0.06)), ('side', (0.02, 0.06, 1)), ('behind', (-1, 0.15, -0.08)), ('q', (1, 0.5, -0.9))):
            P(f'bob24-crash-{name}-{file}.png', [parts[name]], d, width=900)
    snow('ground', [flat(-30, 30, -30, 30)])
    st.sled(at=(0.0, 0.375, 0.0), bank=90.0, steer=14.0, rake=8.0, crew=False)  # on its right side
    for name, at, to in (('bobManDown24', (0.9, 0.0, 1.5), (1, 0.5)), ('bobManUp24', (-0.6, 0.0, 1.7), (0.3, -1)), ('bobManDown24', (-1.9, 0.0, 1.1), (-0.4, 1)),
                         ('bobManUp24', (1.6, 0.0, -1.5), (-1, 0.8)), ('bobManDown24', (-1.2, 0.0, -1.6), (1, 0.2))):
        st.put(name, at, facing(*to))
    see('bob24-scene-crash.png', (4.6, 2.6, 4.4), (-0.1, 0.5, 0.0), 36)
    see('bob24-scene-crash-b.png', (-4.2, 1.5, 3.6), (0.0, 0.6, 0.2), 36)
    st.clear()
    dress(False)
    for o in extra.values():
        o.hide_render = True
