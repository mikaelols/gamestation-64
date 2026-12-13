# The drive to Bislett, Oslo 1952 (vikersund-gp/DRIVE.md, section 10.2): the town, for mods/drive-world.js.
# Writes drive-town.vgm.
#
# A front's frame: the origin at the middle of its foot on the pavement's back line; it faces +z (the street); x
# runs along the street; the house reaches 11 m back (-z) with its roof, both side walls and its back, so a corner
# shows no hole. Plaster is `paint` in a light shade (the game's tint is the colour: ochre, grey-green, dull red,
# cream, grey-blue), with the ornament lighter and the ground floor darker in the same tint; brick, stone, glass,
# woodwork, iron and snow are `solid`; blinds and curtains are `second`. On a shop, the painted woodwork is `second`.
#
# After photographs of Oslo's streets around 1950 (Oslo Museum and Nasjonalbiblioteket on Wikimedia Commons:
# Pilestredet 4-12, Bogstadveien 11 and 24-28, Bislett, the winter of 1954): plastered blocks of the 1890s with a
# darker ground floor, a belt course, windows in surrounds with a top light over two casements, sill courses, a heavy
# cornice, dormers; bare brick with pale bands; smooth functionalist blocks with wide windows and balconies; a corner
# block with a round bay under a spire. Snow lies on every course, sill, cornice and roof.
#
# Nothing on a wall is cut into it: a surround lies 6 cm proud of the wall, its panes 5 cm proud of that, a sill's
# snow before them. The game's depth buffer has to tell 5 cm apart at 350 m (a near plane of 0.3 m or more does).
#
#   the street kit   frontA .. frontE, frontCorner, frontFunkA, frontFunkB, shopA, shopB, shopC, shopSign,
#                    snowBankA, snowBankB, snowBankEnd, snowBankEndB, snowHeap, lampPost, lampGlobe, lampSpan,
#                    tramPole, trestle, streetBanner, finishBanner, garland, wallFlag

import math
import os
import bpy
from mathutils import Vector
import vgpm
import drive_kit as dk
from drive_kit import B, S, P, P2, wob
from vgpm import clamp, lerp

BUDGET = {
    'frontA': 420, 'frontB': 520, 'frontC': 320, 'frontD': 460, 'frontE': 500, 'frontCorner': 800, 'frontFunkA': 300, 'frontFunkB': 380,
    'shopA': 110, 'shopB': 110, 'shopC': 110, 'shopSign': 2,
    'snowBankA': 44, 'snowBankB': 44, 'snowBankEnd': 28, 'snowBankEndB': 28, 'snowHeap': 70,
    'lampPost': 60, 'lampGlobe': 24, 'lampSpan': 24, 'tramPole': 40, 'trestle': 50,
    'streetBanner': 80, 'finishBanner': 90, 'garland': 60, 'wallFlag': 60,
}

DEPTH = 11.0
Z1, Z2, Z3 = 0.06, 0.11, 0.20  # a surround, its panes, a sill's snow: how far each stands proud of the wall

WALL = P('#dcdcdc', 'wall')
TRIM = P('#ffffff')
BASE = P('#b2b2b2', 'wall')
SIDE = P('#bcbcbc', 'wall')
SOFFIT = P('#a2a2a2')
GROOVE = P('#848484')
BAND = P('#c6c6c6')
STONE = S('#8a8781')
FRAME = S('#e8e5dc')
DOOR = S('#3d2f24')
DOOR_B = S('#4b3a2c')
GLASS = [S('#202a35'), S('#28323f'), S('#1a222c'), S('#2e3945'), S('#5d6c7c')]
LIT = S('#ecc474')
CURTAIN = P2('#f2f2f2')
SNOW = S(dk.SNOW, 'snow')
LIP = S('#f4f6fa')  # the edge of the snow on a ledge, seen from below: it catches the sky
SLATE = S('#3a3f47')
IRON = S('#343940')
BRICK = S('#8e4d3c', 'wall')
BRICK_PALE = S('#d6caae')
CHIMNEY = S('#7b5145')
SHADOW = S('#5c5f63')


def levels(floors):
    return [sum(floors[:i]) for i in range(len(floors) + 1)]


def qz(b, x0, y0, x1, y1, z, m):
    """A rectangle on a wall: in the plane z, looking out at the street."""
    b.poly([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], m, (0, 0, 1))


def qy(b, x0, z0, x1, z1, y, m, up=True):
    """A flat rectangle: a ledge's top, or a soffit."""
    b.poly([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], m, (0, 1 if up else -1, 0))


def qx(b, x, y0, z0, y1, z1, m, right=True):
    """An upright rectangle across the street's line: a bay's side, a reveal."""
    b.poly([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], m, (1 if right else -1, 0, 0))


def turned(origin=(0.0, 0.0, 0.0), turn=0.0):
    """A front's own frame stood at `origin`, turned `turn` degrees round y (three.js's rotation.y)."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    return lambda p: (origin[0] + p[0] * c + p[2] * s, origin[1] + p[1], origin[2] - p[0] * s + p[2] * c)


def placed(points, origin=(0.0, 0.0, 0.0), turn=0.0):
    """Places for the meta: where a thing goes, and the turn (rotation.y, degrees) that lays it on the wall."""
    f = turned(origin, turn)
    return [{'at': [round(v, 2) + 0.0 for v in f(p)], 'turn': turn} for p in points]


# ---------- what a front is made of ----------

def lip(b, x0, x1, y, z, h=0.11):
    """The snow that lies on a ledge whose front edge is at (y, z), as the street sees it: its edge."""
    qz(b, x0, y - 0.02, x1, y + h, z + 0.02, LIP)


def win(b, x, y, w, h, k, style='t', sur=0.14, z=0.0, frame=None, lit=None, sill=False):
    """A window, its sill at y: a surround proud of the wall, and its panes in it. One in six is lit, three in ten
    have a blind down or a curtain drawn (`second`). `k`: a number that settles which."""
    x0, x1 = x - w / 2, x + w / 2
    glass = GLASS[int(abs(wob(k, 1.7)) * 4.999) % 5]
    on = (abs(wob(k, 3.1)) < 0.17) if lit is None else lit
    blind = abs(wob(k, 5.3)) < 0.3
    qz(b, x0 - sur, y - 0.05, x1 + sur, y + h + sur, z + Z1, frame or TRIM)
    g = LIT if on else glass
    if style == 't':  # a top light over two casements
        qz(b, x0, y + 0.70 * h, x1, y + h, z + Z2, CURTAIN if blind else g)
        qz(b, x0, y, x - 0.04, y + 0.665 * h, z + Z2, g)
        qz(b, x + 0.04, y, x1, y + 0.665 * h, z + Z2, g)
    elif style == '2':  # two casements
        qz(b, x0, y, x - 0.04, y + h, z + Z2, g)
        qz(b, x + 0.04, y, x1, y + h, z + Z2, CURTAIN if blind else g)
    elif style == 'wide':  # a large pane and a narrow one that opens
        xm = x0 + 0.64 * w
        qz(b, x0, y, xm - 0.035, y + h, z + Z2, g)
        qz(b, xm + 0.035, y, x1, y + h, z + Z2, CURTAIN if blind else g)
    else:
        qz(b, x0, y, x1, y + h, z + Z2, g)
    if sill:
        lip(b, x0 - sur, x1 + sur, y - 0.05, z + Z3 - 0.02)


def course(b, x0, x1, y, h=0.2, out=0.16, m=None, z=0.0):
    """A band along the wall with snow on it."""
    qz(b, x0, y, x1, y + h, z + out, m or TRIM)
    lip(b, x0, x1, y + h, z + out)


def cornice(b, x0, x1, top, h=0.85, out=0.6, m=None, z=0.0, ends=(True, True)):
    """The main cornice: a soffit in two steps, a fascia, the snow's edge over it, snow on top."""
    m = m or TRIM
    prof = [(z, top - h), (z + 0.55 * out, top - 0.7 * h), (z + out, top - 0.28 * h), (z + out, top - 0.06), (z + out, top + 0.12), (z, top + 0.16)]
    mats = [SOFFIT, m, m, LIP, SNOW]
    b.sheet([[(x0, y, zz) for zz, y in prof], [(x1, y, zz) for zz, y in prof]], lambda r, c: mats[c], lambda mid: (0, -0.3 if mid.y < top - 0.3 * h else 0.3, 1))
    for x, on, s in ((x0, ends[0], -1), (x1, ends[1], 1)):
        if on:
            b.poly([(x, y, zz) for zz, y in prof], m, (s, 0, 0))


def door(b, x, k, w=1.5, h=2.6, z=0.0, light=0.6):
    """A street door: two leaves in a surround, a light over them."""
    qz(b, x - w / 2 - 0.2, 0.0, x + w / 2 + 0.2, h + light + 0.25, z + Z1, TRIM)
    qz(b, x - w / 2, 0.08, x - 0.02, h, z + Z2, DOOR)
    qz(b, x + 0.02, 0.08, x + w / 2, h, z + Z2, DOOR_B)
    qz(b, x - w / 2, h + 0.08, x + w / 2, h + light, z + Z2, LIT if abs(wob(k, 9.1)) < 0.5 else GLASS[1])


def balcony(b, x, w, y, out=0.95, z=0.0, rail=0.95, slab=True, m=None):
    """A balcony: a slab on the wall and an iron rail (drawn as a dark screen), snow on both."""
    x0, x1, zf = x - w / 2, x + w / 2, z + out
    m = m or TRIM
    if slab:
        qz(b, x0, y - 0.2, x1, y, zf, m)
        qx(b, x0, y - 0.2, z, y, zf, m, right=False)
        qx(b, x1, y - 0.2, z, y, zf, m)
        qy(b, x0, z, x1, zf, y - 0.2, SOFFIT, up=False)
    qy(b, x0, z, x1, zf, y + 0.03, SNOW)
    qz(b, x0, y, x1, y + rail, zf, IRON)
    qx(b, x0, y, z, y + rail, zf, IRON, right=False)
    qx(b, x1, y, z, y + rail, zf, IRON)
    lip(b, x0, x1, y + rail, zf, h=0.08)


def bay(b, x, w, y0, y1, out, m):
    """A shallow bay standing out of the wall between two heights."""
    x0, x1 = x - w / 2, x + w / 2
    qz(b, x0, y0, x1, y1, out, m)
    qx(b, x0, y0, 0.0, y1, out, m, right=False)
    qx(b, x1, y0, 0.0, y1, out, m)
    qy(b, x0, 0.0, x1, out, y0, SOFFIT, up=False)
    qy(b, x0, 0.0, x1, out, y1, SNOW)
    lip(b, x0, x1, y1, out, h=0.1)


def facade(b, w, floors, axes, top, seed, *, door_x=None, gate=None, bays=(), balconies=(), risalit=None, style='t', brick=False,
           win_w=1.15, pediments=(), heads=(), grooves=0, ends=(True, True), sills=False):
    """Everything on the street's face of a house, in a front's frame: the wall in two shades, a granite foot, a
    belt course, a window on every axis of every floor, the cornice. Returns the places where things may be hung."""
    half = w / 2
    ys = levels(floors)
    g = floors[0]
    wall = BRICK if brick else WALL
    trim = BRICK_PALE if brick else TRIM
    for x0, x1 in ([(-half, half)] if not gate else [(-half, gate[0]), (gate[1], half)]):
        qz(b, x0, 0.0, x1, g, 0.0, BASE)
        qz(b, x0, 0.0, x1, 0.55, 0.05, STONE)
        for n in range(grooves):  # the joints of a rusticated ground floor
            y = 0.55 + (g - 0.9) * (n + 1) / (grooves + 1)
            qz(b, x0, y - 0.035, x1, y + 0.035, 0.03, GROOVE)
    if gate:
        qz(b, gate[0], gate[2], gate[1], g, 0.0, BASE)
        for x0, x1, y0, y1 in ((gate[0] - 0.3, gate[0], 0.0, gate[2] + 0.3), (gate[1], gate[1] + 0.3, 0.0, gate[2] + 0.3), (gate[0], gate[1], gate[2], gate[2] + 0.3)):
            qz(b, x0, y0, x1, y1, Z1, trim)
    qz(b, -half, g, half, top, 0.0, wall)
    course(b, -half, half, g - 0.14, 0.3, 0.16, trim)
    surface = lambda x, i: next((d for bx, bw, f0, f1, d in bays if abs(x - bx) < bw / 2 and f0 <= i <= f1), 0.0)
    if risalit:  # the middle of the front stands forward, from the ground to the top
        rx0, rx1, proud = risalit
        qz(b, rx0, 0.0, rx1, g, proud, BASE)
        qz(b, rx0, 0.0, rx1, 0.55, proud + 0.05, STONE)
        qz(b, rx0, g, rx1, top, proud, wall)
        for x, right in ((rx0, False), (rx1, True)):
            qx(b, x, 0.0, 0.0, top, proud, wall, right=right)
        course(b, rx0, rx1, g - 0.14, 0.3, 0.16, trim, z=proud)
        inner = surface
        surface = lambda x, i: proud if rx0 < x < rx1 else inner(x, i)
    for bx, bw, f0, f1, d in bays:
        bay(b, bx, bw, ys[f0] - 0.25, ys[f1 + 1] - 0.3, d, wall)
    # the upper floors
    for i in range(1, len(floors)):
        y = ys[i] + 0.95
        h = floors[i] - 1.8
        if not brick:  # a sill course under the floor's windows, on every surface
            course(b, -half, half, y - 0.27, 0.16, 0.12, trim)
            for bx, bw, f0, f1, d in bays:
                if f0 <= i <= f1:
                    course(b, bx - bw / 2, bx + bw / 2, y - 0.27, 0.16, 0.12, trim, z=d)
            if risalit:
                course(b, risalit[0], risalit[1], y - 0.27, 0.16, 0.12, trim, z=risalit[2])
        else:  # a pale band at the windows' heads
            qz(b, -half, y + h + 0.04, half, y + h + 0.34, 0.03, BRICK_PALE)
        for a, x in enumerate(axes):
            z = surface(x, i)
            k = seed + 31.0 * i + a
            st = style[i] if isinstance(style, (list, tuple)) else style
            win(b, x, y, win_w, h, k, st, z=z, frame=FRAME if brick else None, sur=0.1 if brick else 0.14, sill=sills or brick)
            if i in pediments:
                x0, x1, yp = x - win_w / 2 - 0.26, x + win_w / 2 + 0.26, y + h + 0.14
                b.poly([(x0 - 0.05, yp, z + Z1 - 0.02), (x1 + 0.05, yp, z + Z1 - 0.02), (x, yp + 0.6, z + Z1 - 0.02)], LIP, (0, 0, 1))
                b.poly([(x0, yp, z + Z1), (x1, yp, z + Z1), (x, yp + 0.47, z + Z1)], trim, (0, 0, 1))
            elif i in heads:
                x0, x1, yp = x - win_w / 2 - 0.26, x + win_w / 2 + 0.26, y + h + 0.2
                qz(b, x0, yp, x1, yp + 0.17, z + Z2 + 0.04, trim)
                lip(b, x0, x1, yp + 0.17, z + Z2 + 0.04, h=0.08)
    for bx, bw, i, out, *rest in balconies:
        balcony(b, bx, bw, ys[i] + 0.05, out, z=surface(bx, i), slab=not rest or rest[0])
    # the ground floor
    for a, x in enumerate(axes):
        if door_x is not None and abs(x - door_x) < 1.6:
            continue
        if gate and gate[0] - 0.8 < x < gate[1] + 0.8:
            continue
        win(b, x, 1.2, win_w + 0.15, g - 2.45, seed + a + 0.5, '2', z=surface(x, 0), sur=0.12, frame=FRAME if brick else None)
    if door_x is not None:
        door(b, door_x, seed, z=surface(door_x, 0))
    # the cornice, broken where a gable stands in it
    if risalit:
        cornice(b, -half, risalit[0], top, m=trim, ends=(ends[0], False))
        cornice(b, risalit[1], half, top, m=trim, ends=(False, ends[1]))
        cornice(b, risalit[0], risalit[1], top, h=0.6, out=0.4, m=trim, z=risalit[2])
    else:
        cornice(b, -half, half, top, m=trim, ends=ends)
    # where things may be hung: a flag's staff between two windows, a garland over the ground floor, a clock
    mids = [(axes[a] + axes[a + 1]) / 2 for a in range(len(axes) - 1)]
    return {
        'flags': [(x, ys[1] + 2.5, surface(x, 1) + 0.02) for x in (mids[0], mids[-1])],
        'garlands': [(x, g + 0.5, 0.34) for x in ((-half + 4.0, half - 4.0) if w >= 15 else (0.0,))],
        'clock': (mids[len(mids) // 2], g + 0.9, 0.0),
    }


def dormer(b, x, roof_y, slope, k, z_f=-0.15, w=1.25, h=1.45, gabled=True):
    """A dormer on a roof whose height at z is roof_y(z) and which rises `slope` for every metre back."""
    y0 = roof_y(z_f)
    y1 = y0 + h
    x0, x1 = x - w / 2, x + w / 2
    peak = 0.42 if gabled else 0.0
    front = [(x0, y0, z_f), (x1, y0, z_f), (x1, y1, z_f)] + ([(x, y1 + peak, z_f)] if gabled else []) + [(x0, y1, z_f)]
    b.poly(front, TRIM, (0, 0, 1))
    qz(b, x0 + 0.2, y0 + 0.32, x1 - 0.2, y1 - 0.12, z_f + 0.05, LIT if abs(wob(k, 2.2)) < 0.15 else GLASS[int(abs(wob(k, 1.1)) * 3.99)])
    z_b = z_f - h / slope
    for xx, s in ((x0, -1), (x1, 1)):
        b.poly([(xx, y0, z_f), (xx, y1, z_f), (xx, y1, z_b)], SLATE, (s, 0, 0))
    if gabled:
        z_r = z_f - (h + peak) / slope
        for xx, s in ((x0 - 0.08, -1), (x1 + 0.08, 1)):
            b.poly([(xx, y1 - 0.05, z_f + 0.12), (x, y1 + peak + 0.03, z_f + 0.12), (x, y1 + peak + 0.03, z_r), (xx, y1 - 0.05, z_b)], SNOW, (s * 0.5, 1, 0))
    else:
        b.poly([(x0 - 0.08, y1 + 0.03, z_f + 0.12), (x1 + 0.08, y1 + 0.03, z_f + 0.12), (x1 + 0.08, y1 + 0.03, z_b), (x0 - 0.08, y1 + 0.03, z_b)], SNOW, (0, 1, 0))
        lip(b, x0 - 0.08, x1 + 0.08, y1 + 0.03, z_f + 0.1, h=0.1)


def chimney(b, x, y, z, w=1.0, d=0.66, h=2.0):
    b.boxed((x - w / 2, y - 0.5, z - d / 2), (x + w / 2, y - 0.5 + h, z + d / 2), CHIMNEY, top=SNOW)


def house(b, w, top, roof='pitched', ridge=3.6, dormers=(), chimneys=(), depth=DEPTH, eave=0.3, seed=0.0, gate=None, gabled=True):
    """What stands behind the street's face: the roof under its snow, both side walls, the back, dormers, chimneys.
    Returns the height of the top of the roof."""
    half = w / 2
    zr = -depth / 2
    roof_y, slope = None, 0.0
    if roof == 'pitched':
        yr = top + ridge
        slope = ridge / (eave - zr)
        roof_y = lambda z: top + 0.04 + (eave - z) * slope
        b.poly([(-half, roof_y(eave), eave), (half, roof_y(eave), eave), (half, yr, zr), (-half, yr, zr)], SNOW, (0, 1, 0.5))
        b.poly([(-half, yr, zr), (half, yr, zr), (half, top, -depth), (-half, top, -depth)], SNOW, (0, 1, -0.5))
        prof = [(0.0, 0.0), (0.0, top), (zr, yr), (-depth, top), (-depth, 0.0)]
    elif roof == 'mansard':
        zb, yb, yr = -1.55, top + 2.9, top + 3.8
        slope = (yb - top) / (eave - zb)
        roof_y = lambda z: top + 0.04 + (eave - z) * slope
        b.poly([(-half, roof_y(eave), eave), (half, roof_y(eave), eave), (half, yb, zb), (-half, yb, zb)], SLATE, (0, 0.5, 1))
        b.poly([(-half, yb, zb), (half, yb, zb), (half, yr, zr), (-half, yr, zr)], SNOW, (0, 1, 0.2))
        b.poly([(-half, yr, zr), (half, yr, zr), (half, yb, -depth - zb), (-half, yb, -depth - zb)], SNOW, (0, 1, -0.2))
        b.poly([(-half, yb, -depth - zb), (half, yb, -depth - zb), (half, top, -depth), (-half, top, -depth)], SLATE, (0, 0.5, -1))
        lip(b, -half, half, yb - 0.1, zb + 0.1, h=0.2)  # the snow that hangs over the break
        prof = [(0.0, 0.0), (0.0, top), (zb, yb), (zr, yr), (-depth - zb, yb), (-depth, top), (-depth, 0.0)]
    else:  # flat: snow from wall to wall
        yr = top + 0.05
        qy(b, -half, -depth, half, 0.05, yr, SNOW)
        prof = [(0.0, 0.0), (0.0, top), (-depth, top), (-depth, 0.0)]
    for s in (-1, 1):
        b.poly([(s * half, y, z) for z, y in prof], SIDE, (s, 0, 0))
    if gate:  # the back wall has the gateway's far end in it; the passage has walls and a ceiling
        for x0, x1, y0 in ((-half, gate[0], 0.0), (gate[1], half, 0.0), (gate[0], gate[1], gate[2])):
            b.poly([(x0, y0, -depth), (x1, y0, -depth), (x1, top, -depth), (x0, top, -depth)], SIDE, (0, 0, -1))
        for x, right in ((gate[0], True), (gate[1], False)):
            qx(b, x, 0.0, -depth, gate[2], 0.0, SHADOW, right=right)
        qy(b, gate[0], -depth, gate[1], 0.0, gate[2], SHADOW, up=False)
    else:
        b.poly([(-half, 0.0, -depth), (half, 0.0, -depth), (half, top, -depth), (-half, top, -depth)], SIDE, (0, 0, -1))
    for n, x in enumerate(dormers):
        dormer(b, x, roof_y, slope, seed + 3.0 * n, gabled=gabled)
    for n, x in enumerate(chimneys):
        chimney(b, x, yr, zr + (1.5 if roof == 'flat' else 0.0))
    return yr


def shop_places(w, n):
    """Where 8 m shops lie on a front of width w: from the ends inwards."""
    if n == 1:
        return [(-w / 2 + 4.0, 0.0, 0.0)]
    if n == 2:
        return [(-w / 2 + 4.0, 0.0, 0.0), (w / 2 - 4.0, 0.0, 0.0)]
    return [(-w / 2 + 4.0, 0.0, 0.0), (0.0, 0.0, 0.0), (w / 2 - 4.0, 0.0, 0.0)]


def front_meta(w, floors, top, roof_top, hang, shops, door_x=None, gate=None):
    m = {'width': w, 'cornice': top, 'top': round(roof_top, 2), 'depth': DEPTH, 'floors': [round(y, 2) for y in levels(floors)],
         'shops': placed(shops), 'flags': placed(hang['flags']), 'garlands': placed(hang['garlands']), 'clock': placed([hang['clock']])[0]}
    if door_x is not None:
        m['door'] = door_x
    if gate:
        m['gate'] = {'from': gate[0], 'to': gate[1], 'height': gate[2], 'through': DEPTH}
    return m


# ---------- the eight fronts ----------

def build_front_a():
    """An apartment block of the 1890s, four storeys: a rusticated ground floor, pediments over the first floor's
    windows, sill courses, two iron balconies, a heavy cornice, a pitched roof with three dormers."""
    b = B()
    w, floors, top = 16.0, [4.4, 3.8, 3.8, 3.6], 16.5
    axes = [-6.5, -3.9, -1.3, 1.3, 3.9, 6.5]
    hang = facade(b, w, floors, axes, top, 11.0, door_x=1.3, pediments=(1,), heads=(2,), grooves=3, balconies=((-2.6, 3.9, 2, 0.9), (2.6, 3.9, 2, 0.9)))
    roof_top = house(b, w, top, dormers=(-5.2, 0.0, 5.2), chimneys=(-3.2, 4.4), seed=11.0)
    return b.obj('frontA', sharp=50), front_meta(w, floors, top, roof_top, hang, shop_places(w, 2), door_x=1.3)


def build_front_b():
    """The same family, five storeys: two shallow bays through three floors with a balcony on each, balconies
    between them, four dormers."""
    b = B()
    w, floors, top = 20.0, [4.3, 3.7, 3.7, 3.7, 3.5], 19.5
    axes = [-8.25, -5.5, -2.75, 0.0, 2.75, 5.5, 8.25]
    bays = ((-5.5, 3.3, 1, 3, 0.6), (5.5, 3.3, 1, 3, 0.6))
    balc = ((0.0, 3.4, 1, 1.0), (0.0, 3.4, 2, 1.0), (0.0, 3.4, 3, 1.0), (-5.5, 3.3, 4, 0.6, False), (5.5, 3.3, 4, 0.6, False))
    hang = facade(b, w, floors, axes, top, 23.0, door_x=0.0, bays=bays, balconies=balc)
    roof_top = house(b, w, top, ridge=3.4, dormers=(-7.0, -2.4, 2.4, 7.0), chimneys=(-4.6, 4.6), seed=23.0, gabled=False)
    return b.obj('frontB', sharp=50), front_meta(w, floors, top, roof_top, hang, shop_places(w, 2), door_x=0.0)


def build_front_c():
    """Four storeys in bare red brick with pale bands at the windows' heads, white window frames, stone sills
    under snow, a plastered ground floor, a plain cornice."""
    b = B()
    w, floors, top = 14.0, [4.0, 3.6, 3.6, 3.6], 15.5
    axes = [-5.2, -2.6, 0.0, 2.6, 5.2]
    hang = facade(b, w, floors, axes, top, 37.0, door_x=5.2, brick=True, style='2')
    roof_top = house(b, w, top, ridge=3.2, chimneys=(-3.9, 0.0, 3.9), seed=37.0)
    return b.obj('frontC', sharp=50), front_meta(w, floors, top, roof_top, hang, shop_places(w, 1), door_x=5.2)


def build_front_d():
    """Five storeys with a gateway through to the yard, open right through the house, its two leaves standing open."""
    b = B()
    w, floors, top = 18.0, [4.3, 3.6, 3.6, 3.6, 3.3], 19.0
    axes = [-7.25, -4.35, -1.45, 1.45, 4.35, 7.25]
    gate = (2.75, 5.95, 3.6)
    hang = facade(b, w, floors, axes, top, 41.0, door_x=-4.35, gate=gate, pediments=(1,), heads=(2,), balconies=((-1.45, 2.4, 3, 0.85), (1.45, 2.4, 3, 0.85)))
    roof_top = house(b, w, top, dormers=(-6.0, -1.0, 6.0), chimneys=(-3.5, 2.0), seed=41.0, gate=gate)
    for x, right in ((gate[0] + 0.07, True), (gate[1] - 0.07, False)):
        qx(b, x, 0.1, -1.6, 3.3, -0.08, DOOR, right=right)
    return b.obj('frontD', sharp=50), front_meta(w, floors, top, roof_top, hang, shop_places(w, 1), door_x=-4.35, gate=gate)


def build_front_e():
    """Four storeys under a mansard roof, the middle standing forward under a stepped gable with a round window."""
    b = B()
    w, floors, top = 22.0, [4.4, 3.8, 3.8, 3.4], 16.0
    axes = [-9.45, -6.75, -4.05, -1.35, 1.35, 4.05, 6.75, 9.45]
    ris = (-2.95, 2.95, 0.4)
    hang = facade(b, w, floors, axes, top, 53.0, door_x=1.35, risalit=ris, pediments=(2,), balconies=((0.0, 4.6, 1, 0.9),))
    roof_top = house(b, w, top, roof='mansard', dormers=(-8.1, -5.4, 5.4, 8.1), chimneys=(-6.6, 6.6), seed=53.0, gabled=False)
    x1, z = ris[1], ris[2]
    peak, eave, back = top + 4.3, top + 1.5, (0.0, top + 3.6, -4.6)
    b.poly([(-x1, top, z), (x1, top, z), (x1, eave, z), (1.15, top + 3.2, z), (0.5, peak, z), (-0.5, peak, z), (-1.15, top + 3.2, z), (-x1, eave, z)], WALL, (0, 0, 1))
    cy = top + 1.8
    ring = lambda r, zz: [(r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)), zz) for a in range(0, 360, 60)]
    b.poly(ring(0.85, z + Z1), TRIM, (0, 0, 1))
    b.poly(ring(0.6, z + Z2), GLASS[0], (0, 0, 1))
    for s in (1, -1):  # the gable's own roof, running back into the mansard, the cheek under its eave, the snow on its steps
        b.poly([(s * 0.5, peak, z), (s * x1, eave, z), (s * x1, eave, -0.64), back], SNOW, (s * 0.6, 1, 0))
        b.poly([(s * x1, top, z), (s * x1, eave, z), (s * x1, eave, -0.64), (s * x1, top, 0.3)], WALL, (s, 0, 0))
        b.poly([(s * 0.5, peak + 0.1, z + 0.02), (s * 0.5, peak - 0.02, z + 0.02), (s * 1.15, top + 3.18, z + 0.02), (s * 1.15, top + 3.3, z + 0.02)], LIP, (0, 0, 1))
        b.poly([(s * 1.15, top + 3.3, z + 0.02), (s * 1.15, top + 3.18, z + 0.02), (s * x1, eave - 0.02, z + 0.02), (s * x1, eave + 0.1, z + 0.02)], LIP, (0, 0, 1))
    b.poly([(-0.5, peak, z), (0.5, peak, z), back], SNOW, (0, 1, 0))
    qz(b, -0.5, peak - 0.02, 0.5, peak + 0.1, z + 0.02, LIP)
    return b.obj('frontE', sharp=50), front_meta(w, floors, top, max(roof_top, peak), hang, shop_places(w, 2), door_x=1.35)


def funk_wall(b, w, floors, top, seed, units, *, ground=(), door_x=None, win_w=2.4, band=None):
    """A functionalist front: smooth plaster in one shade, wide windows in white frames (joined into a band by a
    darker strip of wall between them, if `band` gives its ends), a coping under snow."""
    half = w / 2
    ys = levels(floors)
    qz(b, -half, 0.0, half, top, 0.0, WALL)
    qz(b, -half, 0.0, half, 0.45, 0.05, STONE)
    for i in range(1, len(floors)):
        y, h = ys[i] + 0.95, floors[i] - 1.65
        if band:
            qz(b, band[0], y - 0.05, band[1], y + h + 0.07, 0.03, BAND)
        for a, x in enumerate(units):
            win(b, x, y, win_w, h, seed + 17.0 * i + a, 'wide', sur=0.07, frame=FRAME, sill=True)
    for a, x in enumerate(ground):
        win(b, x, 1.0, win_w, floors[0] - 1.9, seed + a + 0.5, 'wide', sur=0.07, frame=FRAME)
    if door_x is not None:
        qz(b, door_x - 0.95, 0.0, door_x + 0.95, 2.75, Z1, FRAME)
        qz(b, door_x - 0.8, 0.06, door_x + 0.8, 2.6, Z2, GLASS[3])
        qz(b, door_x - 1.4, 2.85, door_x + 1.4, 3.0, 1.0, TRIM)  # a thin canopy
        qy(b, door_x - 1.4, 0.0, door_x + 1.4, 1.0, 2.85, SOFFIT, up=False)
        lip(b, door_x - 1.4, door_x + 1.4, 3.0, 1.0, h=0.1)
    qz(b, -half, top - 0.14, half, top, 0.05, TRIM)  # the coping
    lip(b, -half, half, top, 0.05, h=0.13)
    return ys


def build_front_funk_a():
    """1930s functionalism, five storeys: smooth and pale, bands of wide windows, a flat roof, a rounded stair
    tower with a strip of glass up it."""
    b = B()
    w, floors, top = 18.0, [3.6, 3.1, 3.1, 3.1, 3.1], 16.0
    units = [-2.6, 0.5, 3.6, 6.7]
    ys = funk_wall(b, w, floors, top, 61.0, units, ground=units, band=(-3.87, 7.97))
    house(b, w, top, roof='flat', chimneys=(4.0,), seed=61.0)
    # the stair tower: half a drum standing out of the wall, a little higher than the roof
    cx, r, t, n = -6.3, 1.75, top + 0.9, 5
    ring = lambda y, proud=0.0: [(cx + (r + proud) * math.cos(math.pi * (1 - k / n)), y, (1.3 + proud) * math.sin(math.pi * k / n)) for k in range(n + 1)]
    b.sheet([ring(0.0), ring(t)], WALL, (0, 0, 1))
    b.poly(ring(t + 0.03), SNOW, (0, 1, 0))
    b.sheet([ring(t - 0.02, 0.02), ring(t + 0.11, 0.02)], LIP, (0, 0, 1))
    b.poly([(cx - r, t, 0.0), (cx + r, t, 0.0), (cx + r, top, 0.0), (cx - r, top, 0.0)], SIDE, (0, 0, -1))
    xa, xb, zt = ring(0.0)[2][0], ring(0.0)[3][0], ring(0.0)[2][2]
    qz(b, xa + 0.12, 0.0, xb - 0.12, 2.6, zt + Z1, FRAME)
    qz(b, xa + 0.2, 0.06, xb - 0.2, 2.5, zt + Z2, DOOR)
    qz(b, xa + 0.16, ys[1] + 0.25, xb - 0.16, t - 0.8, zt + Z1, FRAME)
    for i in range(1, len(floors)):  # the stair's glass, floor by floor
        qz(b, xa + 0.24, ys[i] + 0.35, xb - 0.24, min(ys[i + 1] + 0.23, t - 0.9), zt + Z2, LIT if i == 2 else GLASS[i % 4])
    hang = {'flags': [(-1.05, ys[1] + 2.4, 0.02), (5.15, ys[1] + 2.4, 0.02)], 'garlands': [(2.0, 4.1, 0.34)], 'clock': (8.25, 4.4, 0.0)}
    return b.obj('frontFunkA', sharp=50), front_meta(w, floors, top, t, hang, [(5.0, 0.0, 0.0)], door_x=cx)


def build_front_funk_b():
    """The same, six storeys: two columns of balconies with rounded ends and plastered fronts."""
    b = B()
    w, floors, top = 24.0, [3.6, 3.08, 3.08, 3.08, 3.08, 3.08], 19.0
    units = [-10.2, 0.0, 10.2]
    ys = funk_wall(b, w, floors, top, 73.0, units, ground=(-10.2, -5.4, 5.4, 10.2), door_x=0.0, win_w=2.5)
    roof_top = house(b, w, top, roof='flat', chimneys=(-6.0, 6.0), seed=73.0)
    for i in range(1, len(floors)):
        for s in (1, -1):
            x, y, out = s * 5.2, ys[i] + 0.05, 1.15
            # the balcony's door and window, behind its plastered front with the outer end rounded
            qz(b, x - 1.55, y + 0.05, x + 1.55, y + 2.3, Z1, FRAME)
            qz(b, x - 1.45, y + 0.12, x + 1.45, y + 2.2, Z2, LIT if (i * 3 + s) % 5 == 0 else GLASS[(i + (s > 0)) % 5])
            x_in, x_out = x - s * 2.0, x + s * 1.5
            path = [(x_in, 0.0), (x_in, out), (x_out, out), (x_out + s * 0.5, out * 0.62), (x_out + s * 0.62, 0.0)]
            b.sheet([[(px, y - 0.18, pz) for px, pz in path], [(px, y + 0.95, pz) for px, pz in path]], TRIM, (s * 0.2, 0, 1))
            b.poly([(px, y - 0.18, pz) for px, pz in path], SOFFIT, (0, -1, 0))
            b.poly([(px, y + 0.97, pz) for px, pz in path], SNOW, (0, 1, 0))
    hang = {'flags': [(-7.9, ys[1] + 2.4, 0.02), (7.9, ys[1] + 2.4, 0.02)], 'garlands': [(-8.0, 4.1, 0.34), (8.0, 4.1, 0.34)], 'clock': (2.6, 4.4, 0.0)}
    return b.obj('frontFunkB', sharp=50), front_meta(w, floors, top, roof_top, hang, shop_places(w, 3), door_x=0.0)


CORNER = {'wing': 16.0, 'cut': 2.1, 'bay': (1.35, 1.35, 1.95)}


def build_front_corner():
    """A corner block: two fronts of 16 m at a right angle, the corner cut off at the ground for a shop's door and
    rounded above it into a bay that carries a small dome with a spire. The origin is the foot of the corner; one
    front runs along +x and looks out along -z, the other along +z and looks out along -x; the house is between."""
    b = B()
    wing, cut = CORNER['wing'], CORNER['cut']
    floors, top = [4.4, 3.8, 3.8, 3.8], 17.0
    w = wing - cut
    axes = [-5.56, -2.78, 0.0, 2.78, 5.56]
    ys = levels(floors)
    g = floors[0]
    # the two fronts, each a street face from the cut to the far end
    frames = {'x': ((cut + w / 2, 0.0, 0.0), 180.0), 'z': ((0.0, 0.0, cut + w / 2), -90.0)}
    hang = {}
    for n, (name, (origin, turn)) in enumerate(frames.items()):
        def one(b, name=name, n=n):
            hang[name] = facade(b, w, floors, axes, top, 80.0 + 9 * n, pediments=(1,), grooves=3, balconies=((0.0, 4.0, 2, 0.9),))
        b.moved(one, turned(origin, turn))
    # the corner at the ground: a slanting wall with the shop's door in it
    nrm = Vector((-1.0, 0.0, -1.0)).normalized()
    p0, p1 = Vector((0.0, 0.0, cut)), Vector((cut, 0.0, 0.0))
    at_cut = lambda t, y, out=0.0: tuple(p0 + (p1 - p0) * t + Vector((0, y, 0)) + nrm * out)
    b.poly([at_cut(0, 0), at_cut(1, 0), at_cut(1, g), at_cut(0, g)], BASE, nrm)
    b.poly([at_cut(0.12, 0, Z1), at_cut(0.88, 0, Z1), at_cut(0.88, 3.0, Z1), at_cut(0.12, 3.0, Z1)], TRIM, nrm)
    b.poly([at_cut(0.22, 0.08, Z2), at_cut(0.78, 0.08, Z2), at_cut(0.78, 2.25, Z2), at_cut(0.22, 2.25, Z2)], DOOR, nrm)
    b.poly([at_cut(0.22, 2.35, Z2), at_cut(0.78, 2.35, Z2), at_cut(0.78, 2.88, Z2), at_cut(0.22, 2.88, Z2)], LIT, nrm)
    # the round bay from the first floor up, on a corbel
    cx, cz, r = CORNER['bay']
    n = 5
    a0, a1 = math.radians(131.0), math.radians(319.0)
    ring = lambda y, rr=r: [(cx + rr * math.cos(a0 + (a1 - a0) * k / n), y, cz + rr * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]
    out = lambda mid: (mid.x - cx, 0.0, mid.z - cz)
    y_top = top + 1.3
    b.sheet([ring(g), ring(y_top)], WALL, out)
    b.cone([b.vert(q) for q in ring(g)], (0.9, g - 1.15, 0.9), TRIM, (-0.6, -0.5, -0.6), closed=False)
    for i in range(1, len(floors)):  # a window on each of the three faces that look out
        y, h = ys[i] + 0.95, floors[i] - 1.8
        for k in (1, 2, 3):
            p, q = Vector(ring(0.0)[k]), Vector(ring(0.0)[k + 1])
            away = Vector(out((p + q) / 2)).normalized()
            face = lambda t, yy, proud: tuple(p + (q - p) * t + Vector((0, yy, 0)) + away * proud)
            b.poly([face(0.08, y - 0.05, Z1), face(0.92, y - 0.05, Z1), face(0.92, y + h + 0.12, Z1), face(0.08, y + h + 0.12, Z1)], TRIM, away)
            lit = abs(wob(100 + 7 * i + k, 3.1)) < 0.2
            b.poly([face(0.18, y, Z2), face(0.82, y, Z2), face(0.82, y + h, Z2), face(0.18, y + h, Z2)], LIT if lit else GLASS[(i + k) % 5], away)
        b.sheet([ring(y - 0.2, r + 0.14), ring(y - 0.06, r + 0.14)], LIP, out)  # the snow on the sill course, going round
    # its cornice, the dome and the spire
    b.sheet([ring(y_top - 0.55), ring(y_top - 0.12, r + 0.4), ring(y_top + 0.02, r + 0.4), ring(y_top + 0.16, r + 0.4)], lambda rr, c: [SOFFIT, TRIM, LIP][rr], out)
    full = lambda y, rr, m=10: [(cx + rr * math.cos(2 * math.pi * k / m), y, cz + rr * math.sin(2 * math.pi * k / m)) for k in range(m)]
    dome = [(y_top + 0.16, r + 0.4), (y_top + 0.3, r + 0.02), (y_top + 1.5, r - 0.38), (y_top + 2.4, 0.72), (y_top + 2.95, 0.28)]
    ids = b.sheet([full(y, rr) for y, rr in dome], lambda rr, c: [SNOW, SLATE, SNOW, SLATE][rr], out, closed=True)
    spire_top = 26.0
    b.cone(ids[-1], (cx, spire_top - 0.7, cz), SLATE, (0, 1, 0))
    b.tube([(cx, spire_top - 0.8, cz), (cx, spire_top, cz)], 0.035, 3, IRON, end=IRON)
    # the house behind: an L under one roof, hipped at the corner, a valley to the yard
    ridge, e = 3.6, -0.3
    yr, zr, ye = top + ridge, DEPTH / 2, top + 0.04
    b.poly([(e, ye, e), (wing, ye, e), (wing, yr, zr), (zr, yr, zr)], SNOW, (0, 1, -0.5))
    b.poly([(e, ye, e), (zr, yr, zr), (zr, yr, wing), (e, ye, wing)], SNOW, (-0.5, 1, 0))
    b.poly([(zr, yr, zr), (wing, yr, zr), (wing, top, DEPTH), (DEPTH, top, DEPTH)], SNOW, (0, 1, 0.5))
    b.poly([(zr, yr, zr), (DEPTH, top, DEPTH), (DEPTH, top, wing), (zr, yr, wing)], SNOW, (0.5, 1, 0))
    b.poly([(wing, 0.0, 0.0), (wing, top, 0.0), (wing, yr, zr), (wing, top, DEPTH), (wing, 0.0, DEPTH)], SIDE, (1, 0, 0))
    b.poly([(0.0, 0.0, wing), (0.0, top, wing), (zr, yr, wing), (DEPTH, top, wing), (DEPTH, 0.0, wing)], SIDE, (0, 0, 1))
    b.poly([(DEPTH, 0.0, DEPTH), (wing, 0.0, DEPTH), (wing, top, DEPTH), (DEPTH, top, DEPTH)], SIDE, (0, 0, 1))
    b.poly([(DEPTH, 0.0, DEPTH), (DEPTH, 0.0, wing), (DEPTH, top, wing), (DEPTH, top, DEPTH)], SIDE, (1, 0, 0))
    slope = ridge / (zr - e)
    for along in (6.6, 11.4):  # dormers, the same distance from the corner on both wings
        for name, (origin, turn) in frames.items():
            local = (cut + w / 2 - along) if name == 'x' else (along - cut - w / 2)
            b.moved(lambda b, local=local, along=along: dormer(b, local, lambda z: ye + (0.3 - z) * slope, slope, 90.0 + along), turned(origin, turn))
    for x, z in ((9.0, zr), (14.0, zr), (zr, 9.0), (zr, 14.0)):
        chimney(b, x, yr, z, w=0.9, d=0.9)
    meta = {'wing': wing, 'cornice': top, 'top': spire_top, 'depth': DEPTH, 'floors': [round(y, 2) for y in ys], 'cut': cut,
            'faces': {'x': {'runs': '+x', 'looks': '-z', 'turn': 180.0}, 'z': {'runs': '+z', 'looks': '-x', 'turn': -90.0}},
            'door': {'at': [round(cut / 2, 2), 0.0, round(cut / 2, 2)], 'turn': -135.0}, 'bay': {'centre': [cx, cz], 'radius': r},
            # a shop on each wing beside the corner's door, and what may hang on each wing
            'shops': placed([(w / 2 - 4.0, 0.0, 0.0)], *frames['x']) + placed([(-w / 2 + 4.0, 0.0, 0.0)], *frames['z']),
            'flags': placed(hang['x']['flags'][:1], *frames['x']) + placed(hang['z']['flags'][1:], *frames['z']),
            'garlands': placed(hang['x']['garlands'][:1], *frames['x']) + placed(hang['z']['garlands'][1:], *frames['z']),
            'clock': placed([hang['x']['clock']], *frames['x'])[0]}
    return b.obj('frontCorner', sharp=50), meta


# ---------- shops ----------

SHOP = {'width': 8.0, 'height': 3.8, 'proud': 0.25, 'sign': [0.0, 3.315, 0.27]}
WOODWORK = P2('#ececec')
WOODWORK_DARK = P2('#bdbdbd')
WOOD_SHADE = P2('#8f8f8f')
SHOP_GLASS = S('#2a323c')
SHOP_GLOW = S('#b89a62')
SHOP_DIM = S('#4b5057')
GOODS = ['#e3d6b0', '#a8452f', '#c9c2b4', '#3f6a4a', '#efe9da', '#d7a13a', '#7a5a3c', '#d9d2c0', '#34507a']


def shop_frame(b, openings, awning=False, seed=0.0, lit=True):
    """A shop front, 8 m wide and 3.8 high, standing 0.25 proud of the house: piers, a fascia for the sign under
    a ledge of snow; windows set back in it over a plinth, with goods behind the glass; doors set back.
    `openings`: (from, to, 'w' or 'd'), left to right."""
    wd, ht, z = SHOP['width'] / 2, SHOP['height'], SHOP['proud']
    back, sill, head, fascia = 0.16, 0.5, 2.95, 3.68  # `back`: before everything on the house's own ground floor
    shelf = SHOP_GLOW if lit else SHOP_DIM
    qz(b, -wd, head, wd, fascia, z, WOODWORK)
    qz(b, -wd, fascia, wd, ht, z + 0.14, WOODWORK_DARK)
    qy(b, -wd, z, wd, z + 0.14, fascia, WOOD_SHADE, up=False)
    lip(b, -wd, wd, ht, z + 0.14, h=0.12)
    b.poly([(-wd, ht + 0.12, z + 0.16), (wd, ht + 0.12, z + 0.16), (wd, ht + 0.16, 0.0), (-wd, ht + 0.16, 0.0)], SNOW, (0, 1, 0))
    for s in (-1, 1):
        qx(b, s * wd, 0.0, 0.0, ht, z, WOODWORK_DARK, right=s > 0)
    x = -wd
    for n, (x0, x1, kind) in enumerate(list(openings) + [(wd, wd, None)]):
        if x0 - x > 0.01:  # a pier
            qz(b, x, 0.0, x0, head, z, WOODWORK)
        x = x1
        if kind is None:
            continue
        y0 = sill if kind == 'w' else 0.0
        qx(b, x0, y0, back, head, z, WOODWORK_DARK, right=True)
        qx(b, x1, y0, back, head, z, WOODWORK_DARK, right=False)
        qy(b, x0, back, x1, z, head, WOOD_SHADE, up=False)
        if kind == 'w':
            qz(b, x0, 0.0, x1, sill, z, WOODWORK_DARK)  # the plinth under the window, and its shelf
            qy(b, x0, back, x1, z, sill, WOODWORK)
            qz(b, x0, sill, x1, sill + 0.8, back, shelf)  # the display, lit or not, and the dark glass over it
            qz(b, x0, sill + 0.8, x1, head, back, SHOP_GLASS)
            qz(b, x0, 2.3, x1, 2.37, back + 0.04, WOODWORK)  # a transom
            bars = int((x1 - x0) / 2.2)
            for j in range(bars):
                bx = x0 + (j + 1) * (x1 - x0) / (bars + 1)
                qz(b, bx - 0.035, sill, bx + 0.035, head, back + 0.04, WOODWORK)
            count = max(3, int((x1 - x0) / 0.55))  # goods on the shelf: boxes, loaves, jars, cards, each a small block of its own colour
            for j in range(count):
                gx = x0 + (j + 0.5 + wob(j, seed + n + 7.7, 0.2)) * (x1 - x0) / count
                gw = 0.1 + 0.09 * abs(wob(j, seed + n))
                gh = 0.16 + 0.4 * abs(wob(j, seed + n + 4.2))
                qz(b, gx - gw, sill + 0.04, gx + gw, sill + 0.04 + gh, back + 0.04, S(GOODS[int(abs(wob(j, seed + 2 * n + 1.3)) * 8.99)]))
        else:
            qz(b, x0, 0.0, x1, 0.1, back + 0.12, STONE)  # the step
            qy(b, x0, back, x1, back + 0.12, 0.1, LIP)
            qz(b, x0 + 0.06, 0.1, x1 - 0.06, 2.2, back, DOOR)
            qz(b, x0 + 0.2, 1.0, x1 - 0.2, 2.05, back + 0.04, SHOP_GLASS)
            qz(b, x0 + 0.06, 2.3, x1 - 0.06, 2.9, back, shelf)
    if awning:  # rolled up under the fascia, snow lying on the roll
        n = 5
        cy, cz_, rr = head - 0.1, z + 0.17, 0.14
        ring = lambda xx: [(xx, cy + rr * math.sin(2 * math.pi * k / n + 0.95), cz_ + rr * math.cos(2 * math.pi * k / n + 0.95)) for k in range(n)]
        cloth, cloth_b = P2('#dddddd'), P2('#a9a9a9')
        b.sheet([ring(-wd + 0.25), ring(wd - 0.25)], lambda r, c: [LIP, SNOW, cloth_b, cloth_b, cloth][c], lambda mid: (0, mid.y - cy, mid.z - cz_), closed=True)
        for xx, s in ((-wd + 0.25, -1), (wd - 0.25, 1)):
            b.poly(ring(xx), cloth_b, (s, 0, 0))


def build_shop_a():
    """A large window with goods behind it and a recessed door."""
    b = B()
    shop_frame(b, [(-3.6, 1.75, 'w'), (2.2, 3.5, 'd')], seed=1.0)
    return b.obj('shopA', sharp=50)


def build_shop_b():
    """Two windows with a door between."""
    b = B()
    shop_frame(b, [(-3.6, -0.95, 'w'), (-0.6, 0.6, 'd'), (0.95, 3.6, 'w')], seed=2.0, lit=False)
    return b.obj('shopB', sharp=50)


def build_shop_c():
    """The door at its end, for the house at a corner, and a rolled awning under snow."""
    b = B()
    shop_frame(b, [(-3.6, -0.75, 'w'), (-0.4, 2.2, 'w'), (2.55, 3.75, 'd')], awning=True, seed=3.0)
    return b.obj('shopC', sharp=50)


def build_shop_sign():
    """A sign board, its origin at its middle, looking along +z: the code paints the name on it."""
    b = B()
    qz(b, -3.0, -0.35, 3.0, 0.35, 0.0, S('#f1ecdf'))
    obj = b.obj('shopSign')
    vgpm.set_uv(obj, lambda p, n: (p[0] / 6.0 + 0.5, p[1] / 0.7 + 0.5))
    return obj


# ---------- snow in the street ----------

BANK = {'length': 3.0, 'width': 1.3, 'join': 0.62, 'end': 1.4}
DIRT = [S('#cbc9c1'), S('#d3d1cb'), S('#c4c2b9')]  # sand and soot in the snow the plough threw up
SNOW_B = S('#e4e8ef', 'snow')


def bank_section(x, h, lean=0.0, wide=1.0):
    """A bank's cross-section at x: from its foot on the street's side (-z) over the top to the pavement's."""
    return [(x, 0.0, -0.65 * wide), (x, 0.4 * h, -0.52 * wide + lean), (x, h, -0.14 * wide + lean), (x, 0.8 * h, 0.27 * wide + lean), (x, 0.0, 0.65 * wide)]


def bank_mat(r, c):
    return [DIRT[r % 3], SNOW_B, SNOW, SNOW][c]


def build_bank(name, high, seed):
    """Three metres of hand-shovelled bank: lumps and shovel cuts, grey with sand and soot at its foot towards the
    street (-z). Both its ends are the same on every section, so that they join in any order."""
    b = B()
    n = 5
    rows = []
    for i in range(n + 1):
        x = -BANK['length'] / 2 + BANK['length'] * i / n
        if i in (0, n):
            rows.append(bank_section(x, BANK['join']))
        else:
            h = lerp(BANK['join'], high, math.sin(math.pi * i / n) ** 0.6) * (1.0 + wob(i, seed, 0.12))
            rows.append(bank_section(x, min(h, high), lean=wob(i, seed + 3.3, 0.07)))
    peak = max(range(1, n), key=lambda i: rows[i][2][1])
    rows[peak] = bank_section(rows[peak][0][0], high, lean=wob(peak, seed + 3.3, 0.07))
    b.sheet(rows, bank_mat, (0, 1, 0))
    return b.obj(name, sharp=18)


def build_bank_end(name, s):
    """The rounded end of a bank at a gap: it joins a section at x 0 and runs out 1.4 m along +x (s 1) or -x (-1)."""
    b = B()
    rows = [bank_section(0.0, BANK['join']), bank_section(s * 0.5, 0.56, wide=0.92), bank_section(s * 0.95, 0.4, wide=0.72), bank_section(s * 1.25, 0.2, wide=0.42)]
    ids = b.sheet(rows, bank_mat, (0, 1, 0))
    b.cone(ids[-1], (s * BANK['end'], 0.0, 0.0), SNOW_B, (s, 1, 0), closed=False)
    return b.obj(name, sharp=18)


def build_heap():
    """A heap of cleared snow, five metres across."""
    b = B()
    n = 9
    rings = [(0.0, 2.5), (0.75, 2.0), (1.5, 1.3), (2.0, 0.6)]
    rows = [[(r * (1 + wob(k + 10 * j, 5.0, 0.11)) * math.cos(2 * math.pi * k / n), y * (1 + (wob(k + 10 * j, 7.0, 0.08) if j else 0)), r * (1 + wob(k + 10 * j, 6.0, 0.11)) * math.sin(2 * math.pi * k / n))
             for k in range(n)] for j, (y, r) in enumerate(rings)]
    ids = b.sheet(rows, lambda r, c: DIRT[c % 3] if r == 0 and c % 4 == 0 else SNOW_B if r == 0 else SNOW, lambda mid: (mid.x, 1.0, mid.z), closed=True)
    b.cone(ids[-1], (0.1, 2.2, -0.05), SNOW, (0, 1, 0))
    return b.obj('snowHeap', sharp=18)


# ---------- lamps, poles, barriers ----------

CAST = S('#2b3a33')  # cast iron, painted dark green
STEEL = S('#4a4f55')
GLOBE = S('#ebe6d4')
LAMP = {'height': 5.2, 'globe': [0.0, 4.22, -0.8], 'radius': 0.19}
SPAN = {'height': 7.0, 'globe': [0.0, 6.7, 0.0], 'radius': 0.17}
POLE = {'height': 7.5, 'arm': 3.2, 'wire': [0.0, 6.3, -3.0]}


def globe(b, at, r, m, n=6):
    x, y, z = at
    ring = lambda yy, rr: [(x + rr * math.cos(2 * math.pi * k / n), yy, z + rr * math.sin(2 * math.pi * k / n)) for k in range(n)]
    ids = b.sheet([ring(y - 0.5 * r, 0.87 * r), ring(y + 0.5 * r, 0.87 * r)], m, lambda mid: (mid.x - x, 0, mid.z - z), closed=True)
    b.cone(ids[0], (x, y - r, z), m, (0, -1, 0))
    b.cone(ids[-1], (x, y + r, z), m, (0, 1, 0))


def build_lamp_post():
    """A cast-iron post on the kerb: a fluted foot, a slender shaft, a swan's neck out over the street (-z) with a
    hooded lamp hanging from it, snow on the hood. The globe is lampGlobe, in the same frame."""
    b = B()
    gx, gy, gz = LAMP['globe']
    b.stack([(0, 0.0, 0, 0.17, 0.17), (0, 0.95, 0, 0.12, 0.12), (0, 1.1, 0, 0.07, 0.07), (0, 4.6, 0, 0.05, 0.05)], 4, CAST, phase=math.pi / 4)
    b.tube([(0.0, 4.55, 0.0), (0.0, LAMP['height'] - 0.04, -0.3), (0.0, LAMP['height'] - 0.1, gz + 0.12), (0.0, gy + 0.4, gz)], [0.045, 0.036, 0.03, 0.026], 3, CAST, ref=(1, 0, 0))
    hood = [(gx + 0.31 * math.cos(2 * math.pi * k / 6), gy + 0.19, gz + 0.31 * math.sin(2 * math.pi * k / 6)) for k in range(6)]
    b.cone([b.vert(q) for q in hood], (gx, gy + 0.43, gz), SNOW, (0, 1, 0))
    b.poly(hood, CAST, (0, -1, 0))
    b.poly([(0.0, 4.35, -0.04), (0.0, 4.9, -0.34), (0.0, 4.62, -0.04)], CAST, (1, 0, 0))  # a scroll under the neck, seen from both sides
    b.poly([(0.0, 4.35, -0.04), (0.0, 4.9, -0.34), (0.0, 4.62, -0.04)], CAST, (-1, 0, 0))
    return b.obj('lampPost', sharp=40)


def build_lamp_globe():
    b = B()
    globe(b, LAMP['globe'], LAMP['radius'], GLOBE)
    return b.obj('lampGlobe', sharp=60)


def build_lamp_span():
    """The lamp of a narrow street, hung from a wire across it (the wire is the code's). Its origin is on the road
    under it: a wide enamelled shade with snow on it, the globe under it."""
    b = B()
    y, n = SPAN['globe'][1], 5
    ring = lambda yy, rr: [(rr * math.cos(2 * math.pi * k / n), yy, rr * math.sin(2 * math.pi * k / n)) for k in range(n)]
    b.cone([b.vert(q) for q in ring(y + 0.13, 0.37)], (0.0, SPAN['height'], 0.0), SNOW, (0, 1, 0))
    b.poly(ring(y + 0.13, 0.37), S('#d9d6cc'), (0, -1, 0))
    ids = b.sheet([ring(y + 0.12, SPAN['radius'] * 0.9), ring(y - 0.08, SPAN['radius'])], GLOBE, lambda mid: (mid.x, 0.0, mid.z), closed=True)
    b.cone(ids[-1], (0.0, y - 0.2, 0.0), GLOBE, (0, -1, 0))
    return b.obj('lampSpan', sharp=40)


def build_tram_pole():
    """A steel pole on the kerb with a bracket arm over the track (-z) and a stay to hold it up; the wires are the
    code's. `meta` says where the contact wire hangs."""
    b = B()
    wy, wz = POLE['wire'][1], POLE['wire'][2]
    b.stack([(0, 0.0, 0, 0.13, 0.13), (0, 2.6, 0, 0.1, 0.1), (0, POLE['height'], 0, 0.07, 0.07)], 4, STEEL, top=SNOW, phase=math.pi / 4)
    b.tube([(0.0, wy + 0.28, 0.0), (0.0, wy + 0.28, -POLE['arm'])], 0.035, 3, STEEL, ref=(1, 0, 0), end=STEEL, phase=math.pi / 2)
    b.tube([(0.0, POLE['height'] - 0.15, 0.0), (0.0, wy + 0.33, -POLE['arm'] * 0.75)], 0.014, 3, STEEL, ref=(1, 0, 0))
    b.tube([(0.0, wy + 0.28, wz), (0.0, wy, wz)], 0.03, 3, S('#6b4a2f'), ref=(1, 0, 0), end=S('#6b4a2f'))
    return b.obj('tramPole', sharp=40)


def build_trestle():
    """A wooden trestle barrier: a board in red and white on two pairs of legs, snow on it."""
    b = B()
    red, white, wood = S('#b5352c'), S('#ece8de'), S('#8a7458')
    n = 6
    for k in range(n):
        x0, x1 = -1.2 + 2.4 * k / n, -1.2 + 2.4 * (k + 1) / n
        m = red if k % 2 == 0 else white
        for s in (1, -1):
            b.poly([(x0, 0.74, s * 0.025), (x1, 0.74, s * 0.025), (x1, 0.98, s * 0.025), (x0, 0.98, s * 0.025)], m, (0, 0, s))
    qy(b, -1.2, -0.05, 1.2, 0.05, 1.0, SNOW)
    for x in (-0.9, 0.9):
        for s in (1, -1):
            leg = [(x - 0.045, 0.0, s * 0.34), (x + 0.045, 0.0, s * 0.34), (x + 0.045, 0.95, s * 0.03), (x - 0.045, 0.95, s * 0.03)]
            b.poly(leg, wood, (0, 0.2, s))
            b.poly(leg, wood, (0, -0.2, -s))
    return b.obj('trestle', sharp=40)


# ---------- the Games' dressing ----------

BANNERS = {'streetBanner': {'cloth': [7.0, 1.2], 'foot': 5.6, 'squares': [8, 5]}, 'finishBanner': {'cloth': [10.0, 1.3], 'foot': 5.8, 'squares': [9, 5]}}


def build_banner(name):
    """A banner across the street: one sheet of squares for the code to paint and to move, its origin on the road
    under its middle, the cloth across x and looking along +z (draw both its sides). It bellies a little in the
    wind and sags in the middle. The ropes that hold it are the code's, as the wires are."""
    spec = BANNERS[name]
    w, h = spec['cloth']
    nx, ny = spec['squares']
    b = B()
    sag = lambda u: 0.16 * math.sin(math.pi * u)
    rows = []
    for j in range(ny + 1):
        v = j / ny
        rows.append([((i / nx - 0.5) * w, spec['foot'] + h * (1 - v) - sag(i / nx), 0.14 * math.sin(math.pi * i / nx) * (0.4 + 0.6 * v) + 0.03 * math.sin(7.0 * i / nx + 2.0 * v))
                     for i in range(nx + 1)])
    b.sheet(rows, S('#f3efe4'), (0, 0, 1))
    obj = b.obj(name, sharp=60)
    vgpm.set_uv(obj, lambda p, n: (clamp(p[0] / w + 0.5), clamp((p[1] - spec['foot'] + sag(clamp(p[0] / w + 0.5))) / h)))
    return obj


GARLAND = {'length': 6.0, 'sag': 0.7}


def build_garland():
    """A swag of fir with a red bow, to hang between two points 6 m apart on a wall that looks along +z. Its origin
    is midway between them, at their height; it hangs along x. Snow lies along its top."""
    b = B()
    fir, fir_dark, red = S('#2f4a34'), S('#22382a'), S('#b3262b')
    n = 7
    pts = [((k / n - 0.5) * GARLAND['length'], -GARLAND['sag'] * (1 - (2 * k / n - 1) ** 2), 0.0) for k in range(n + 1)]
    b.tube(pts, [0.09] + [0.16] * (n - 1) + [0.09], 4, lambda r, c: SNOW if c in (0, 3) else (fir if r % 2 else fir_dark), ref=(0, 0, 1))  # its sides: up and back, back and down, down and front, front and up
    y = -GARLAND['sag']
    for s in (1, -1):
        b.poly([(0.0, y - 0.02, 0.13), (s * 0.34, y + 0.2, 0.13), (s * 0.36, y - 0.16, 0.13)], red, (0, 0, 1))
        b.poly([(0.0, y - 0.02, 0.13), (s * 0.1, y - 0.55, 0.13), (s * 0.24, y - 0.5, 0.13)], red, (0, 0, 1))
    return b.obj('garland', sharp=50)


FLAG = {'staff': 2.6, 'lean': 38.0, 'cloth': [1.44, 1.05]}


def build_wall_flag():
    """A Norwegian flag on a staff that slants out from a house wall (+z), frozen in a light wind. Its origin is the
    staff's foot on the wall. The colours are its own; draw both sides of the cloth."""
    b = B()
    red, white, blue, wood = S('#c22a32'), S('#f1efe9'), S('#23386f'), S('#d9d3c2')
    lean = math.radians(FLAG['lean'])
    d = Vector((0.0, math.sin(lean), math.cos(lean)))  # up and out along the staff
    tip = d * FLAG['staff']
    ids = b.tube([(0.0, 0.0, 0.0), tuple(tip)], [0.03, 0.022], 3, wood, ref=(1, 0, 0))
    b.cone(ids[-1], tuple(tip + d * 0.09), S('#d8b04a'), tuple(d))
    # the cloth, 22 parts by 16: the hoist along the staff's outer end, the fly hanging away from it
    cols, rows_ = [0, 6, 7, 9, 10, 22], [0, 6, 7, 9, 10, 16]
    fly, hoist = FLAG['cloth']
    top = tip - d * 0.06
    rows = []
    for v in rows_:
        row = []
        for u in cols:
            a, c = u / 22.0, v / 16.0
            p = top - d * (hoist * c)  # down the staff, then away from it: mostly down, a little along the street, in a wave
            p = p + Vector((0.55 * fly * a + 0.08 * math.sin(5.0 * a + 3.0 * c), -0.80 * fly * a + 0.05 * math.sin(4.0 * a), 0.12 * fly * a + 0.09 * math.sin(6.5 * a + 2.0 * c)))
            row.append(tuple(p))
        rows.append(row)
    cross = lambda r, c: blue if 2 in (r, c) else white if r in (1, 3) or c in (1, 3) else red
    b.sheet(rows, cross, (-0.3, 0.3, 1))
    return b.obj('wallFlag', sharp=60)


# ---------- everything ----------

FRONT_TINTS = ['#c4a468', '#8c9a86', '#a05c4d', '#ddd2b3', '#8a98a5']  # ochre, grey-green, dull red, cream, grey-blue
BLIND_TINTS = ['#e9e2cf', '#d9c9a0', '#c7d0c4', '#e6e6e6']
WOOD_TINTS = ['#2f4a3a', '#5b2a23', '#26364b', '#3a2e24', '#6b6a62']
META = {}


def build():
    parts, fronts = {}, {}
    for name, fn in (('frontA', build_front_a), ('frontB', build_front_b), ('frontC', build_front_c), ('frontD', build_front_d), ('frontE', build_front_e),
                     ('frontCorner', build_front_corner), ('frontFunkA', build_front_funk_a), ('frontFunkB', build_front_funk_b)):
        parts[name], fronts[name] = fn()
        fronts[name]['top'] = round(max(v.co.z for v in parts[name].data.vertices), 2)  # the highest point: a chimney, the spire
    parts.update({
        'shopA': build_shop_a(), 'shopB': build_shop_b(), 'shopC': build_shop_c(), 'shopSign': build_shop_sign(),
        'snowBankA': build_bank('snowBankA', 0.7, 1.0), 'snowBankB': build_bank('snowBankB', 0.9, 2.0),
        'snowBankEnd': build_bank_end('snowBankEnd', 1), 'snowBankEndB': build_bank_end('snowBankEndB', -1), 'snowHeap': build_heap(),
        'lampPost': build_lamp_post(), 'lampGlobe': build_lamp_globe(), 'lampSpan': build_lamp_span(), 'tramPole': build_tram_pole(), 'trestle': build_trestle(),
        'streetBanner': build_banner('streetBanner'), 'finishBanner': build_banner('finishBanner'), 'garland': build_garland(), 'wallFlag': build_wall_flag(),
    })
    dk.bake_all(parts)
    META.clear()
    META.update({
        'fronts': fronts,
        'tints': {'fronts': FRONT_TINTS, 'blinds': BLIND_TINTS, 'woodwork': WOOD_TINTS},
        'shop': {**SHOP, 'parts': ['shopA', 'shopB', 'shopC'], 'signSize': [6.0, 0.7]},
        'bank': {**BANK, 'heights': {'snowBankA': 0.7, 'snowBankB': 0.9}, 'street': '-z', 'ends': {'+x': 'snowBankEnd', '-x': 'snowBankEndB'}},
        'heap': {'across': 5.0, 'height': 2.2},
        'lamp': {'post': {**LAMP, 'street': '-z'}, 'span': SPAN},
        'tramPole': {**POLE, 'street': '-z'},
        'banners': BANNERS, 'garland': GARLAND, 'flag': FLAG,
        'bothSides': ['streetBanner', 'finishBanner', 'wallFlag'],
    })
    return parts, {'driveTown': dict(META)}


# ---------- check pictures ----------

def lay_front(shown, parts, name, at, turn, tint, blind=0, shops=(), wood=0, flags=True, signs=True, garlands=False):
    """A front stood in a street as the game would: tinted, with shops over its ground floor, signs, flags."""
    place = turned(at, turn)
    dk.put(shown, parts[name], at, turn, paint=FRONT_TINTS[tint % 5], second=BLIND_TINTS[blind % 4])
    info = META['fronts'][name]
    for n, kind in enumerate(shops):
        if kind is None or n >= len(info['shops']):
            continue
        spot = info['shops'][n]
        sub, t = turned(place(spot['at']), turn + spot['turn']), turn + spot['turn']
        dk.put(shown, parts[kind], sub((0, 0, 0)), t, second=WOOD_TINTS[(wood + n) % 5])
        if signs:
            dk.put(shown, parts['shopSign'], sub(SHOP['sign']), t)
    for kind, on in (('flags', flags), ('garlands', garlands)):
        if on:
            for f in info[kind]:
                dk.put(shown, parts['wallFlag' if kind == 'flags' else 'garland'], place(f['at']), turn + f['turn'])


def lay_banks(shown, parts, x0, x1, z, turn, gaps=(), seed=0):
    """A run of bank along a kerb at z from x0 to x1, the street on the side `turn` says (0: at -z, 180: at +z),
    open at `gaps` (from, to)."""
    ends = ('snowBankEnd', 'snowBankEndB') if turn == 0.0 else ('snowBankEndB', 'snowBankEnd')  # which closes a run, which opens the next
    runs, x = [], x0
    for g0, g1 in sorted(gaps):
        runs.append((x, g0, True))
        x = g1
    runs.append((x, x1, False))
    for n, (a, c, closes) in enumerate(runs):
        if n:
            dk.put(shown, parts[ends[1]], (a + BANK['end'], 0.0, z), turn)
            a += BANK['end']
        last = c - (BANK['end'] if closes else 0.0)
        k = 0
        while a + BANK['length'] <= last + 1e-6:
            dk.put(shown, parts['snowBankB' if (k * 7 + seed + n) % 3 == 0 else 'snowBankA'], (a + BANK['length'] / 2, 0.0, z), turn)
            a += BANK['length']
            k += 1
        if closes:
            dk.put(shown, parts[ends[0]], (a, 0.0, z), turn)


def street(shown, parts, length=152.0, width=10.0, pavement=3.5):
    """A street along +x built from the kit: fronts on both sides, banks along the kerbs, lamps, tram poles,
    banners, garlands and flags. A side street opens on the right at 40 m."""
    left = [('frontA', (None, 'shopA')), ('frontFunkA', ('shopB',)), ('frontC', ('shopA',)), ('frontB', ('shopB', 'shopC')), ('frontE', ('shopA', 'shopB')),
            ('frontD', ('shopC',)), ('frontFunkB', ('shopA', None, 'shopB')), ('frontA', ('shopB', 'shopA'))]
    right = [('frontD', ('shopA',)), ('frontE', ('shopB', 'shopA')), ('gap', ()), ('frontCorner', ('shopC', 'shopA')), ('frontB', ('shopA', 'shopB')),
             ('frontFunkB', ('shopB', 'shopA', 'shopC')), ('frontC', ('shopB',)), ('frontA', ('shopA', 'shopB'))]
    zf = width / 2 + pavement
    width_of = lambda name: 9.0 if name == 'gap' else META['fronts'][name].get('width', META['fronts'][name].get('wing'))
    x = 0.0
    for n, (name, shops) in enumerate(left):
        w = width_of(name)
        lay_front(shown, parts, name, (x + w / 2, 0.0, -zf), 0.0, n, blind=n, shops=shops, wood=n, garlands=n in (0, 3))
        x += w
    x = 0.0
    for n, (name, shops) in enumerate(right):
        w = width_of(name)
        if name == 'frontCorner':
            lay_front(shown, parts, name, (x, 0.0, zf), 0.0, n + 2, blind=n, shops=shops, wood=n + 2)
        elif name != 'gap':
            lay_front(shown, parts, name, (x + w / 2, 0.0, zf), 180.0, n + 2, blind=n + 1, shops=shops, wood=n + 3, garlands=n == 1)
        x += w
    lay_banks(shown, parts, 0.0, length, width / 2 + 0.35, 0.0, gaps=((38.0, 51.0), (96.0, 100.0)), seed=1)
    lay_banks(shown, parts, 0.0, length, -(width / 2 + 0.35), 180.0, gaps=((70.0, 74.5),), seed=2)
    for x in range(8, int(length), 28):
        dk.put(shown, parts['lampPost'], (x, 0.0, -(width / 2 + 1.1)), 180.0)
        dk.put(shown, parts['lampGlobe'], (x, 0.0, -(width / 2 + 1.1)), 180.0)
        dk.put(shown, parts['tramPole'], (x + 14, 0.0, width / 2 + 1.1), 0.0)
    dk.put(shown, parts['lampSpan'], (44.0, 0.0, 0.0))
    dk.put(shown, parts['streetBanner'], (33.0, 0.0, 0.0), -90.0)
    dk.put(shown, parts['streetBanner'], (33.0, 0.0, 0.0), 90.0)
    dk.put(shown, parts['finishBanner'], (92.0, 0.0, 0.0), -90.0)
    dk.put(shown, parts['trestle'], (43.0, 0.0, zf + 2.0), 0.0)
    dk.put(shown, parts['trestle'], (46.0, 0.0, zf + 2.0), 0.0)
    dk.put(shown, parts['snowHeap'], (44.5, 0.0, zf + 6.5), 20.0)
    b = B()  # the roadway, a little greyer than the snow beside it
    b.poly([(-60.0, 0.01, -width / 2), (length + 200.0, 0.01, -width / 2), (length + 200.0, 0.01, width / 2), (-60.0, 0.01, width / 2)], S('#d3d7dc'), (0, 1, 0))
    shown.append(dk.bake(b.obj('road')))
    dk.ground(shown)


def check_pictures(parts, folder):
    Pic = lambda file, objs, d, **kw: dk.shot(os.path.join(folder, file), objs, d, **kw)
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, **kw)
    shown = []
    for n, name in enumerate(parts):
        front = name.startswith('front')
        corner = name == 'frontCorner'
        o = dk.put(shown, parts[name], paint=FRONT_TINTS[n % 5], second=(WOOD_TINTS[n % 5] if name.startswith('shop') else BLIND_TINTS[n % 4]))
        Pic(f'town-part-{name}.png', [o], (-1, 0.35, -0.75) if corner else (0.45, 0.25, 1), width=1200 if front else 800)
        Pic(f'town-part-{name}-b.png', [o], (1, 0.8, 0.9) if corner else (-0.8, 0.5, -1), width=900 if front else 700)
        if front:
            Pic(f'town-part-{name}-f.png', [o], (-0.02, 0.02, -1) if corner else (0, 0.02, 1), width=1400)
        dk.clear(shown)
    street(shown, parts)
    # from the chase camera's height, in the right-hand lane
    View('town-street-chase.png', (-6.0, 1.35, 2.2), (60.0, 5.0, 0.0), show=shown)
    View('town-street-chase-b.png', (48.0, 1.35, 2.2), (120.0, 5.0, 0.0), show=shown)
    View('town-street-fast.png', (2.0, 1.2, 2.2), (70.0, 3.0, 0.0), fov=84, show=shown)
    View('town-street-left.png', (14.0, 1.6, 3.5), (30.0, 5.0, -9.0), show=shown)
    View('town-street-right.png', (26.0, 1.6, -2.5), (48.0, 6.0, 9.0), show=shown)
    View('town-street-shop.png', (10.0, 1.6, -1.0), (16.0, 2.2, -8.5), fov=50, show=shown)
    View('town-street-above.png', (-14.0, 24.0, -1.0), (60.0, 2.0, 0.5), fov=50, show=shown)
    View('town-street-back.png', (75.0, 1.6, -2.2), (10.0, 5.0, 0.0), show=shown)
    dk.clear(shown)
