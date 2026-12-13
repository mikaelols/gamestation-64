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
#   Homansbyen       villa, villaB, fencePicket, gatePost
#   trees            treeLinden, treePark
#   in the street    clockBracket, clockFace, tramStop, kiosk, phoneBox, postBox, sandBox, ropePost, runner
#   in a yard        yardWoodpile, washLine
#
# The frames, sizes and meta of the parts after the street kit are in DRIVE-TOWN-KIT.md, beside this script.

import math
import os
import bmesh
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
    'villa': 380, 'villaB': 340, 'fencePicket': 44, 'gatePost': 60, 'treeLinden': 160, 'treePark': 220, 'clockBracket': 90, 'clockFace': 4,
    'tramStop': 40, 'kiosk': 240, 'phoneBox': 110, 'postBox': 30, 'sandBox': 40, 'ropePost': 12, 'runner': 16, 'yardWoodpile': 60, 'washLine': 60,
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


# ---------- Homansbyen: two villas, each in its garden ----------
#
# After photographs of Oscars gate 12, 15 and 17 and Josefines gate 16, 29 and 31 (Wikimedia Commons): plastered
# villas of the 1860s on a high stone foot, two tall storeys, round-headed windows on the upper floor, a tower a
# storey higher than the eaves under its own low roof, a veranda whose roof is the balcony of the floor above, a low
# hipped roof with deep eaves; and gardens behind picket fences of pointed pales on a stone foot.
#
# A villa's frame is a front's, at the house's own wall: the origin at the middle of the foot of its street wall, it
# faces +z, the house reaches back along -z. Its garden, the fence's line and the gate's place are in the meta.

STEP = S('#a5a199')
BOARD = P('#e4e4e4', 'wall')  # a wooden wall, painted: the game's tint is the colour
BOARD_LINE = P('#b9b9b9')
UNDER = S('#aeaa9d')  # the boards of an eave seen from below, white paint in its own shade
BALUSTER = S('#c9c5b9')  # a balustrade of turned wood, painted white: lighter than iron, darker than a board
VILLA_TINTS = ['#e2d2a2', '#dedacb', '#c7cdd0', '#dbb9a1', '#ccd4c2']  # pale yellow, cream, light grey, pink, pale green


def on_wall(b, origin, turn, fn):
    """Build fn(b) in a front's frame stood at `origin` and turned `turn` degrees: a side wall, a back."""
    b.moved(fn, turned(origin, turn))


def arch(x, y, r, z, n=4):
    """A round head: points from its right springing over the top to its left one."""
    return [(x + r * math.cos(math.pi * k / n), y + r * math.sin(math.pi * k / n), z) for k in range(n + 1)]


def win_arch(b, x, y, w, h, k, z=0.0, sur=0.13, frame=None, lit=None, sill=True, n=5, single=False):
    """A round-headed window, its sill at y and the arch springing h above it: a surround, two casements and a
    fanlight in the head (`single`: one pane, head and all). Lit, blind or dark as win() settles it. `n`: the
    sides of the head."""
    x0, x1 = x - w / 2, x + w / 2
    on = (abs(wob(k, 3.1)) < 0.17) if lit is None else lit
    g = LIT if on else GLASS[int(abs(wob(k, 1.7)) * 4.999) % 5]
    b.poly([(x0 - sur, y - 0.05, z + Z1), (x1 + sur, y - 0.05, z + Z1)] + arch(x, y + h, w / 2 + sur, z + Z1, n), frame or TRIM, (0, 0, 1))
    if single:
        b.poly([(x0, y, z + Z2), (x1, y, z + Z2)] + arch(x, y + h, w / 2, z + Z2, n), g, (0, 0, 1))
    else:
        b.poly(arch(x, y + h + 0.035, w / 2, z + Z2, n), CURTAIN if abs(wob(k, 5.3)) < 0.3 else g, (0, 0, 1))
        qz(b, x0, y, x - 0.04, y + h - 0.035, z + Z2, g)
        qz(b, x + 0.04, y, x1, y + h - 0.035, z + Z2, g)
    if sill:
        lip(b, x0 - sur, x1 + sur, y - 0.05, z + Z3 - 0.02)


def eave(b, a, c, out, y, reach=0.55, h=0.2, m=None, ext=(0.0, 0.0), under=None, plain=False):
    """A roof's overhang over the wall from a to c ((x, z) on the wall's face) that looks out along `out` (x, z):
    the soffit, the fascia, and the edge of the snow that lies on it. `ext`: how far it runs on past each end, to
    turn a corner. The roof starts 0.3 over y, `reach` + 0.02 out. `plain`: one cove from the wall to the roof's
    edge, for the side nobody comes close to."""
    (ax, az), (cx, cz), (nx, nz) = a, c, out
    length = math.hypot(cx - ax, cz - az)
    tx, tz = (cx - ax) / length, (cz - az) / length
    a, c = (ax - tx * ext[0], az - tz * ext[0]), (cx + tx * ext[1], cz + tz * ext[1])
    at = lambda p, yy, d=0.0: (p[0] + nx * d, yy, p[1] + nz * d)
    if plain:
        b.poly([at(a, y), at(c, y), at(c, y + h + 0.1, reach + 0.02), at(a, y + h + 0.1, reach + 0.02)], m or TRIM, (nx, -0.6, nz))
        return
    b.poly([at(a, y), at(c, y), at(c, y, reach), at(a, y, reach)], under or SOFFIT, (0, -1, 0))
    b.poly([at(a, y, reach), at(c, y, reach), at(c, y + h, reach), at(a, y + h, reach)], m or TRIM, (nx, 0, nz))
    b.poly([at(a, y + h - 0.02, reach + 0.02), at(c, y + h - 0.02, reach + 0.02), at(c, y + h + 0.1, reach + 0.02), at(a, y + h + 0.1, reach + 0.02)], LIP, (nx, 0, nz))


def verge(b, low, high, out, teeth=4, deep=0.3, snow=0.14, m=None):
    """What a gable's verge shows from its eave end `low` up to the ridge `high`, looking along `out`: a bargeboard
    with a row of carved points under it, and over it the edge of the snow on the roof."""
    lo, hi, n = Vector(low), Vector(high), Vector(out).normalized()
    down = (hi - lo).normalized().cross(n)
    if down.y > 0:
        down = -down
    pt = lambda t, d, proud=0.0: tuple(lo + (hi - lo) * t + down * d + n * proud)
    b.poly([pt(0, 0), pt(1, 0), pt(1, deep), pt(0, deep)], m or FRAME, out)
    b.poly([pt(0, -snow, 0.02), pt(1, -snow, 0.02), pt(1, 0.02, 0.02), pt(0, 0.02, 0.02)], LIP, out)
    for k in range(teeth):
        t0, t1 = (k + 0.14) / teeth, (k + 0.86) / teeth
        b.poly([pt(t0, deep), pt(t1, deep), pt((t0 + t1) / 2, deep + 0.21)], m or FRAME, out)


def steps(b, x, w, z, top, n=4, run=0.38, cheek=0.17):
    """A flight of steps from a sill at height `top` on the plane z down to the ground, out along +z: the treads
    under trodden snow, a low cheek wall at each side with snow along it."""
    rise = top / n
    reach = (n - 1) * run + 0.1
    for k in range(1, n):
        y, zz = top - k * rise, z + k * run
        qy(b, x - w / 2, zz - run, x + w / 2, zz, y, LIP)
        qz(b, x - w / 2, y - rise, x + w / 2, y, zz, STEP)
    for s in (-1, 1):
        x_in, x_out = x + s * w / 2, x + s * (w / 2 + cheek)
        side = lambda xx: [(xx, 0.0, z), (xx, 0.0, z + reach), (xx, rise + 0.14, z + reach), (xx, top + 0.14, z)]
        b.poly(side(x_out), STONE, (s, 0, 0))
        b.poly(side(x_in), STONE, (-s, 0, 0))
        b.poly([(x_in, top + 0.14, z), (x_out, top + 0.14, z), (x_out, rise + 0.14, z + reach), (x_in, rise + 0.14, z + reach)], SNOW, (0, 1, 0.4))
        qz(b, min(x_in, x_out), 0.0, max(x_in, x_out), rise + 0.14, z + reach, STONE)
    return z + reach


VILLA = {'width': 13.0, 'depth': 11.0, 'eaves': 9.5, 'foot': 1.0, 'floors': [1.0, 5.0, 9.5],
         'tower': {'from': [-6.5, -3.3], 'to': [-2.3, 0.9], 'eaves': 12.9},
         'veranda': {'from': [0.9, 0.0], 'to': [6.3, 2.2], 'floor': 1.0, 'balcony': 4.4}}


def build_villa():
    """A Homansbyen villa of the 1860s in plastered brick: two tall storeys on a stone foot, round-headed windows
    upstairs, a tower at one end of the front a storey higher than the eaves, a glazed veranda with the upper
    floor's balcony on its roof and steps down to the garden, a low hipped roof with deep eaves, two chimneys."""
    b = B()
    hw, depth, foot, first, top = VILLA['width'] / 2, VILLA['depth'], VILLA['foot'], 5.0, VILLA['eaves']
    (tx0, tz0), (tx, tz1), ttop = VILLA['tower']['from'], VILLA['tower']['to'], VILLA['tower']['eaves']
    tcx = (tx0 + tx) / 2
    seed = 111.0
    # the walls: the front beside the tower, the tower, both sides and the back
    qz(b, tx, foot, hw, top, 0.0, WALL)
    qz(b, -hw, foot, tx, ttop, tz1, WALL)
    qx(b, tx, foot, 0.0, ttop, tz1, WALL)
    qx(b, tx, top, tz0, ttop, 0.0, WALL)
    b.poly([(-hw, top, tz0), (tx, top, tz0), (tx, ttop, tz0), (-hw, ttop, tz0)], WALL, (0, 0, -1))
    qx(b, -hw, foot, tz0, ttop, tz1, WALL, right=False)
    qx(b, -hw, foot, -depth, top, tz0, WALL, right=False)
    qx(b, hw, foot, -depth, top, 0.0, WALL)
    b.poly([(-hw, 0.0, -depth), (hw, 0.0, -depth), (hw, top, -depth), (-hw, top, -depth)], SIDE, (0, 0, -1))
    # the stone foot, with snow on its ledge
    qz(b, tx, 0.0, hw, foot, 0.05, STONE)
    qz(b, -hw, 0.0, tx, foot, tz1 + 0.05, STONE)
    qx(b, tx + 0.05, 0.0, 0.0, foot, tz1 + 0.05, STONE)
    qx(b, -hw - 0.05, 0.0, -depth, foot, tz1 + 0.05, STONE, right=False)
    qx(b, hw + 0.05, 0.0, -depth, foot, 0.05, STONE)
    lip(b, -hw, tx, foot, tz1 + 0.05)
    # a belt between the floors, a sill under the tower's top storey, a frieze under the eaves
    course(b, tx, hw, first - 0.12, 0.24, 0.12)
    course(b, -hw, tx, first - 0.12, 0.24, 0.12, z=tz1)
    course(b, -hw, tx, top - 0.1, 0.22, 0.12, z=tz1)
    qz(b, tx, top - 0.5, hw, top, 0.04, TRIM)
    qz(b, -hw, ttop - 0.5, tx, ttop, tz1 + 0.04, TRIM)
    # the front: a window beside the veranda, round heads upstairs (the middle one is the balcony's door)
    axes = (-0.65, 2.2, 5.0)
    win(b, axes[0], foot + 1.0, 1.15, 2.25, seed, 't', sill=True)
    for a, x in enumerate(axes):
        low = first + (0.2 if a == 1 else 0.9)
        win_arch(b, x, low, 1.15, first + 2.55 - low, seed + 3 + a, sill=a != 1)
    win(b, tcx, foot + 1.0, 1.7, 2.25, seed + 7, 't', z=tz1, sill=True)
    for s in (-1, 1):
        win_arch(b, tcx + s * 0.74, first + 0.9, 0.95, 1.65, seed + 9 + s, z=tz1)
        win_arch(b, tcx + s * 0.6, top + 1.25, 0.8, 0.85, seed + 12 + s, z=tz1, sill=False, n=3, single=True)

    def right_side(b):  # the wall that looks along +x: its own x runs back along the house
        course(b, -depth / 2, depth / 2, first - 0.12, 0.24, 0.12)
        for a, x in enumerate((-3.3, 0.0, 3.3)):
            win(b, x, foot + 1.0, 1.1, 2.25, seed + 20 + a, '1')
            win(b, x, first + 0.9, 1.1, 2.2, seed + 30 + a, '1')

    def left_side(b):  # the wall that looks along -x: its own x runs forward, to the tower
        half = (depth + tz1) / 2
        course(b, -half, half, first - 0.12, 0.24, 0.12)
        course(b, half - (tz1 - tz0), half, top - 0.1, 0.22, 0.12)
        for a, x in enumerate((-3.9, -0.9)):
            win(b, x, foot + 1.0, 1.1, 2.25, seed + 40 + a, '1')
            win(b, x, first + 0.9, 1.1, 2.2, seed + 50 + a, '1')
        for a, (y, h) in enumerate(((foot + 1.0, 2.25), (first + 0.9, 2.2), (top + 1.25, 1.3))):
            win(b, half - (tz1 - tz0) / 2, y, 1.1, h, seed + 60 + a, '1')

    on_wall(b, (hw, 0.0, -depth / 2), 90.0, right_side)
    on_wall(b, (-hw, 0.0, (tz1 - depth) / 2), -90.0, left_side)
    on_wall(b, (tx, 0.0, (tz0 + tz1) / 2), 90.0, lambda b: win(b, 0.0, top + 1.25, 1.1, 1.3, seed + 80, '1'))
    # the eaves, and the hipped roof under its snow, round the tower
    r = 0.55
    eave(b, (tx, 0.0), (hw, 0.0), (0, 1), top, r, ext=(0.0, r))
    eave(b, (hw, 0.0), (hw, -depth), (1, 0), top, r, ext=(r, r))
    eave(b, (hw, -depth), (-hw, -depth), (0, -1), top, r, ext=(r, r), plain=True)
    eave(b, (-hw, -depth), (-hw, tz0), (-1, 0), top, r, ext=(r, 0.0))
    ye = top + 0.3
    x0, x1, zb, zf = -hw - r - 0.02, hw + r + 0.02, -depth - r - 0.02, r + 0.02
    run, rise = (zf - zb) / 2, 2.2
    yr, zr = ye + rise, (zf + zb) / 2
    hip = lambda t: (x0 + run * t, ye + rise * t, zf - run * t)  # the hip from the front left corner up to the ridge
    g, e = hip((tx - x0) / run), hip((zf - tz0) / run)
    b.poly([(tx, ye, zf), (x1, ye, zf), (x1 - run, yr, zr), (x0 + run, yr, zr), g], SNOW, (0, 1, 0.4))
    b.poly([g, e, (tx, e[1], tz0)], SNOW, (0, 1, 0.4))
    b.poly([(x1, ye, zf), (x1, ye, zb), (x1 - run, yr, zr)], SNOW, (0.4, 1, 0))
    b.poly([(x1, ye, zb), (x0, ye, zb), (x0 + run, yr, zr), (x1 - run, yr, zr)], SNOW, (0, 1, -0.4))
    b.poly([(x0, ye, zb), (x0, ye, tz0), e, (x0 + run, yr, zr)], SNOW, (-0.4, 1, 0))
    # the tower's own eaves and roof
    tr = 0.45
    corners = [(-hw, tz1), (tx, tz1), (tx, tz0), (-hw, tz0)]
    for n, out in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
        eave(b, corners[n], corners[(n + 1) % 4], out, ttop, tr, ext=(tr, tr), plain=n == 2)
    te, d = ttop + 0.3, tr + 0.02
    square = [(-hw - d, te, tz1 + d), (tx + d, te, tz1 + d), (tx + d, te, tz0 - d), (-hw - d, te, tz0 - d)]
    b.cone([b.vert(q) for q in square], (tcx, te + 1.0, (tz0 + tz1) / 2), SNOW, (0, 1, 0))
    chimney(b, 2.6, yr - 0.15, zr, w=1.0, d=0.7, h=2.0)
    chimney(b, -0.4, yr - 0.95, zr - 2.6, w=1.0, d=0.7, h=2.0)
    # the veranda: a stone foot, white woodwork with the panes in it, the balcony on its roof behind a balustrade
    (vx0, _), (vx1, vz), vy0, vy1 = VILLA['veranda']['from'], VILLA['veranda']['to'], VILLA['veranda']['floor'], 4.15
    qz(b, vx0, 0.0, vx1, vy0, vz, STONE)
    qx(b, vx0, 0.0, 0.0, vy0, vz, STONE, right=False)
    qx(b, vx1, 0.0, 0.0, vy0, vz, STONE)
    qz(b, vx0, vy0, vx1, vy1, vz, FRAME)
    qx(b, vx0, vy0, 0.0, vy1, vz, FRAME, right=False)
    qx(b, vx1, vy0, 0.0, vy1, vz, FRAME)
    bay_w = (vx1 - vx0) / 3
    for n in range(3):
        xa, xb = vx0 + n * bay_w + 0.16, vx0 + (n + 1) * bay_w - 0.16
        if n == 1:  # the door to the steps
            qz(b, xa + 0.2, vy0 + 0.05, xb - 0.2, vy1 - 0.2, vz + 0.03, DOOR)
            qz(b, xa + 0.36, vy0 + 1.15, xb - 0.36, vy1 - 0.4, vz + 0.06, GLASS[3])
        else:
            qz(b, xa, vy0 + 0.75, xb, vy1 - 0.2, vz + 0.03, LIT if n == 2 else GLASS[1])
    qx(b, vx0 - 0.03, vy0 + 0.75, 0.25, vy1 - 0.2, vz - 0.2, GLASS[0], right=False)
    qx(b, vx1 + 0.03, vy0 + 0.75, 0.25, vy1 - 0.2, vz - 0.2, GLASS[2])
    o, sy = 0.15, vy1 + 0.25  # the roof slab: how far it stands out, and its top
    qy(b, vx0 - o, 0.0, vx1 + o, vz + o, vy1, SOFFIT, up=False)
    qy(b, vx0 - o, 0.0, vx1 + o, vz + o, sy, SNOW)
    for x, right in ((vx0 - o, False), (vx1 + o, True)):
        qx(b, x, vy1, 0.0, sy - 0.02, vz + o, TRIM, right=right)
        qx(b, x + (0.02 if right else -0.02), sy - 0.04, 0.0, sy + 0.09, vz + o, LIP, right=right)
        qx(b, x, sy, 0.0, sy + 0.9, vz + o, BALUSTER, right=right)
    qz(b, vx0 - o, vy1, vx1 + o, sy - 0.02, vz + o, TRIM)
    lip(b, vx0 - o, vx1 + o, sy - 0.02, vz + o, h=0.11)
    qz(b, vx0 - o, sy, vx1 + o, sy + 0.9, vz + o - 0.01, BALUSTER)
    lip(b, vx0 - o, vx1 + o, sy + 0.9, vz + o, h=0.08)
    door_x = (vx0 + vx1) / 2
    reach = steps(b, door_x, 1.9, vz, vy0, n=4)
    return b.obj('villa', sharp=50), {**VILLA, 'steps': {'at': [door_x, 0.0, round(reach, 2)], 'width': 1.9}}


VILLA_B = {'width': 11.0, 'depth': 10.0, 'eaves': 8.0, 'foot': 0.9, 'floors': [0.9, 4.5, 8.0], 'pitch': 0.62,
           'wing': {'from': [-4.6, 0.0], 'to': [-0.4, 1.4]}, 'porch': {'from': [-0.4, 0.0], 'to': [3.6, 2.0], 'floor': 0.9}}


def build_villa_b():
    """A wooden villa in the Swiss style: board walls on a stone foot, two storeys, a pitched roof with wide
    overhangs and carved bargeboards, a gabled wing forward of the front, a glazed porch in the angle beside it
    with steps down to the garden, white corner boards and window frames."""
    b = B()
    hw, depth, foot, first, top, k = VILLA_B['width'] / 2, VILLA_B['depth'], VILLA_B['foot'], 4.5, VILLA_B['eaves'], VILLA_B['pitch']
    (wx0, _), (wx1, wz) = VILLA_B['wing']['from'], VILLA_B['wing']['to']
    eo, vo, so = 0.6, 0.5, 0.4  # how far the eaves, the verges and the wing's side eaves stand out
    zr, yr, ye, xv = -depth / 2, top + depth / 2 * k, top - eo * k, hw + vo
    wcx, wy, wye, zv = (wx0 + wx1) / 2, top + (wx1 - wx0) / 2 * k, top - so * k, wz + vo
    seed = 222.0
    # the walls, and the stone foot
    qz(b, -hw, foot, hw, top, 0.0, BOARD)
    b.poly([(-hw, 0.0, -depth), (hw, 0.0, -depth), (hw, top, -depth), (-hw, top, -depth)], SIDE, (0, 0, -1))
    for s in (-1, 1):
        b.poly([(s * hw, foot, 0.0), (s * hw, top, 0.0), (s * hw, yr, zr), (s * hw, top, -depth), (s * hw, foot, -depth)], BOARD, (s, 0, 0))
        qx(b, s * (hw + 0.05), 0.0, -depth, foot, 0.05, STONE, right=s > 0)
    b.poly([(wx0, foot, wz), (wx1, foot, wz), (wx1, top, wz), (wcx, wy, wz), (wx0, top, wz)], BOARD, (0, 0, 1))
    qx(b, wx0, foot, 0.0, top, wz, BOARD, right=False)
    qx(b, wx1, foot, 0.0, top, wz, BOARD)
    qz(b, -hw, 0.0, hw, foot, 0.05, STONE)
    qz(b, wx0, 0.0, wx1, foot, wz + 0.05, STONE)
    qx(b, wx0 - 0.05, 0.0, 0.0, foot, wz + 0.05, STONE, right=False)
    # the boards' lines, the belt board between the floors, the corner boards
    for y in (2.05, 3.25, 5.75, 6.9):
        qz(b, -hw, y - 0.022, hw, y + 0.022, 0.03, BOARD_LINE)
        qz(b, wx0, y - 0.022, wx1, y + 0.022, wz + 0.03, BOARD_LINE)
    course(b, wx0, wx1, first - 0.1, 0.2, 0.1, FRAME, z=wz)
    course(b, wx1, hw, first - 0.1, 0.2, 0.1, FRAME)
    for x0, x1, z in ((wx0, wx0 + 0.2, wz), (wx1 - 0.2, wx1, wz), (hw - 0.2, hw, 0.0), (-hw, -hw + 0.2, 0.0)):
        qz(b, x0, foot, x1, top - (0.0 if z else 0.06), z + 0.045, FRAME)
    # windows: two on each floor of the wing, one over the porch, a column beside it
    for s in (-1, 1):
        win(b, wcx + s * 0.95, foot + 1.0, 0.95, 2.0, seed + s, 't', z=wz, frame=FRAME, sill=True)
        win(b, wcx + s * 0.95, first + 0.85, 0.95, 1.95, seed + 4 + s, 't', z=wz, frame=FRAME, sill=True)
    win(b, 1.6, first + 0.85, 1.05, 1.95, seed + 8, 't', frame=FRAME, sill=True)
    win(b, 4.5, foot + 1.0, 1.05, 2.0, seed + 9, 't', frame=FRAME, sill=True)
    win(b, 4.5, first + 0.85, 1.05, 1.95, seed + 10, 't', frame=FRAME, sill=True)

    def end(b, n):  # a gable wall: its own x runs along the house's depth
        for a, x in enumerate((-2.4, 2.4)):
            win(b, x, foot + 1.0, 1.05, 2.0, seed + 20 + 10 * n + a, '1', frame=FRAME)
            win(b, x, first + 0.85, 1.05, 1.95, seed + 24 + 10 * n + a, '1', frame=FRAME)
        win(b, 0.0, top + 0.75, 0.9, 1.2, seed + 28 + 10 * n, '1', frame=FRAME)

    on_wall(b, (hw, 0.0, zr), 90.0, lambda b: end(b, 0))
    on_wall(b, (-hw, 0.0, zr), -90.0, lambda b: end(b, 1))
    # the roof under its snow, what shows of it from below, and the dressed verges of both gables
    b.poly([(-xv, ye, eo), (xv, ye, eo), (xv, yr, zr), (-xv, yr, zr)], SNOW, (0, 1, 0.5))
    b.poly([(-xv, yr, zr), (xv, yr, zr), (xv, ye, -depth - eo), (-xv, ye, -depth - eo)], SNOW, (0, 1, -0.5))
    b.poly([(-xv, ye - 0.03, eo), (xv, ye - 0.03, eo), (xv, top - 0.03, 0.0), (-xv, top - 0.03, 0.0)], UNDER, (0, -1, 0))
    qz(b, -xv, ye - 0.2, xv, ye - 0.02, eo, FRAME)
    qz(b, -xv, ye - 0.04, xv, ye + 0.12, eo + 0.02, LIP)
    b.poly([(-xv, ye - 0.04, -depth - eo), (xv, ye - 0.04, -depth - eo), (xv, ye + 0.12, -depth - eo), (-xv, ye + 0.12, -depth - eo)], LIP, (0, 0, -1))
    b.poly([(-xv, ye - 0.03, -depth - eo), (xv, ye - 0.03, -depth - eo), (xv, top - 0.03, -depth), (-xv, top - 0.03, -depth)], UNDER, (0, -1, 0))
    for s in (-1, 1):
        for z_e in (eo, -depth - eo):
            b.poly([(s * hw, ye - 0.03, z_e), (s * xv, ye - 0.03, z_e), (s * xv, yr - 0.03, zr), (s * hw, yr - 0.03, zr)], UNDER, (0, -1, 0))
            verge(b, (s * xv, ye, z_e), (s * xv, yr, zr), (s, 0, 0))
    meet = lambda y: (top - y) / k  # where the front slope of the main roof is at the height y
    for s in (-1, 1):
        xw, xe = wcx + s * (wx1 - wx0) / 2, wcx + s * ((wx1 - wx0) / 2 + so)
        b.poly([(xe, wye, zv), (wcx, wy, zv), (wcx, wy, meet(wy)), (xe, wye, meet(wye))], SNOW, (s * 0.5, 1, 0))
        b.poly([(xe, wye - 0.03, zv), (wcx, wy - 0.03, zv), (wcx, wy - 0.03, wz), (xe, wye - 0.03, wz)], UNDER, (0, -1, 0))
        b.poly([(xe, wye - 0.03, wz), (xw, top - 0.03, wz), (xw, top - 0.03, 0.0), (xe, wye - 0.03, meet(wye))], UNDER, (0, -1, 0))
        verge(b, (xe, wye, zv), (wcx, wy, zv), (0, 0, 1))
    # the gable's king post and tie, and a spire on its point
    qz(b, wcx - 0.06, wy - 1.0, wcx + 0.06, wy - 0.2, zv - 0.02, FRAME)
    qz(b, wcx - 0.82 / k, wy - 0.94, wcx + 0.82 / k, wy - 0.82, zv - 0.03, FRAME)
    tri = [(wcx + 0.07 * math.cos(a), wy + 0.05, zv - 0.06 + 0.07 * math.sin(a)) for a in (0.5, 2.6, 4.7)]
    b.cone([b.vert(q) for q in tri], (wcx, wy + 0.8, zv - 0.06), FRAME, (0, 0, 1))
    chimney(b, 2.2, yr - 0.1, zr, w=0.9, d=0.7, h=1.9)
    chimney(b, -2.9, yr - 1.15, zr - 2.2, w=0.9, d=0.7, h=1.9)
    # the glazed porch in the angle, under a lean-to roof
    (px0, _), (px1, pz), py1 = VILLA_B['porch']['from'], VILLA_B['porch']['to'], 3.85
    qz(b, px0, 0.0, px1, foot, pz, STONE)
    qx(b, px1, 0.0, 0.0, foot, pz, STONE)
    qz(b, px0, foot, px1, py1, pz, FRAME)
    qx(b, px1, foot, 0.0, py1, pz, FRAME)
    bay_w = (px1 - px0) / 3
    for n in range(3):
        xa, xb = px0 + n * bay_w + 0.13, px0 + (n + 1) * bay_w - 0.13
        if n == 1:
            qz(b, xa + 0.05, foot + 0.05, xb - 0.05, py1 - 0.6, pz + 0.03, DOOR_B)
            qz(b, xa + 0.2, foot + 1.1, xb - 0.2, py1 - 0.8, pz + 0.06, GLASS[1])
        else:
            qz(b, xa, foot + 0.8, xb, py1 - 0.6, pz + 0.03, LIT if n == 0 else GLASS[3])
        qz(b, xa, py1 - 0.48, xb, py1 - 0.14, pz + 0.03, S(('#a8763c', '#7d3a32', '#4f6b52')[n]))  # a row of small coloured panes over them
    qx(b, px1 + 0.03, foot + 0.8, 0.2, py1 - 0.15, pz - 0.2, GLASS[0])
    b.poly([(px0, py1 + 0.08, pz + 0.25), (px1 + 0.2, py1 + 0.08, pz + 0.25), (px1 + 0.2, py1 + 0.85, 0.0), (px0, py1 + 0.85, 0.0)], SNOW, (0, 1, 0.5))
    b.poly([(px1 + 0.2, py1, pz + 0.25), (px1 + 0.2, py1, 0.0), (px1 + 0.2, py1 + 0.85, 0.0), (px1 + 0.2, py1 + 0.08, pz + 0.25)], FRAME, (1, 0, 0))
    qz(b, px0, py1 - 0.06, px1 + 0.2, py1 + 0.06, pz + 0.25, FRAME)
    qz(b, px0, py1 + 0.04, px1 + 0.2, py1 + 0.2, pz + 0.27, LIP)
    qy(b, px0, pz, px1 + 0.2, pz + 0.25, py1 - 0.06, UNDER, up=False)
    door_x = (px0 + px1) / 2
    reach = steps(b, door_x, 1.5, pz, foot, n=3)
    return b.obj('villaB', sharp=50), {**VILLA_B, 'ridge': round(yr, 2), 'steps': {'at': [door_x, 0.0, round(reach, 2)], 'width': 1.5}}


FENCE = {'length': 3.0, 'height': 1.3, 'foot': 0.35, 'pales': 12}
PALES = [P2('#eeeeee'), P2('#d8d8d8')]  # painted wood: the game's tint is the colour (dark green, white, oxblood, brown)
RAIL = P2('#aaaaaa')


def build_fence():
    """Three metres of a garden's picket fence: pointed pales on two rails over a low stone foot, snow lying on the
    foot. It runs along x, the street on its +z side; its pales are single sheets, so it is drawn from both sides."""
    b = B()
    half, foot, top, n = FENCE['length'] / 2, FENCE['foot'], FENCE['height'], FENCE['pales']
    qz(b, -half, 0.0, half, foot, 0.13, STONE)
    b.poly([(-half, foot, 0.13), (half, foot, 0.13), (half, foot + 0.09, -0.13), (-half, foot + 0.09, -0.13)], SNOW, (0, 1, 0))
    for y in (0.56, 1.0):
        qz(b, -half, y, half, y + 0.09, -0.02, RAIL)
    for i in range(n):
        x, w = -half + (i + 0.5) * 2 * half / n, 0.058
        h = top - 0.035 * abs(wob(i, 3.0))
        b.poly([(x - w, foot - 0.03, 0.03), (x + w, foot - 0.03, 0.03), (x + w, h - 0.12, 0.03), (x, h, 0.03), (x - w, h - 0.12, 0.03)], PALES[i % 2], (0, 0, 1))
    return b.obj('fencePicket', sharp=40)


GATE = {'between': 3.4, 'post': 0.55, 'height': 1.9, 'leaf': 1.66, 'open': 96.0}
GRANITE = S('#9d9992')


def build_gate_post():
    """A pair of granite gate posts under caps of snow, and an iron gate in two leaves standing open into the
    garden (-z). The origin is midway between the posts on the fence's line, the street on +z. The leaves are flat
    ironwork, so the part is drawn from both sides."""
    b = B()
    p = GATE['post'] / 2
    for s in (-1, 1):
        cx = s * (GATE['between'] / 2 + p)
        ring = lambda y, r: [(cx - r, y, -r), (cx + r, y, -r), (cx + r, y, r), (cx - r, y, r)]
        ids = b.sheet([ring(0.0, p), ring(1.62, p)], GRANITE, lambda mid: (mid.x - cx, 0.0, mid.z), closed=True)
        b.cone(ids[-1], (cx, GATE['height'], 0.0), SNOW, (0, 1, 0))
        # a leaf, hinged on the post's inner face and swung a little past square
        a = math.radians(GATE['open'] - 90.0)
        hinge, along = Vector((s * GATE['between'] / 2, 0.0, -0.12)), Vector((s * math.sin(a), 0.0, -math.cos(a)))
        at = lambda t, y: tuple(hinge + along * t + Vector((0.0, y, 0.0)))
        bar = lambda t0, t1, y0, y1: b.poly([at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1)], IRON, (-s, 0, 0))
        length = GATE['leaf']
        bar(0.0, length, 0.2, 0.27)
        bar(0.0, length, 1.12, 1.19)
        for i in range(5):
            t = 0.02 + (length - 0.07) * i / 4
            bar(t, t + 0.045, 0.2, 1.3 + 0.28 * (i / 4) ** 2)
    return b.obj('gatePost', sharp=40)


# ---------- trees ----------
#
# After a photograph of Karl Johans gate under snow (Nasjonalbiblioteket on Wikimedia Commons): the old trees carry
# snow along every limb, the young ones of the avenue stand in tall guards of iron bars. A great limb is a ridge,
# four-sided: its two upper sides lie under snow, its two lower ones are bark, so that from the street it is dark
# with a white line along its top. Twigs are slivers and a guard's bars are flat: a tree is drawn from both sides.

BARK = S('#4b443c')
BARK_DARK = S('#3f3934')
TWIG = S('#3a332e')
TREES = {'treeLinden': {'height': 9.0, 'across': 6.0, 'trunk': 0.17, 'crown': 3.0, 'fork': 3.0, 'guard': {'radius': 0.36, 'height': 1.95}},
         'treePark': {'height': 14.0, 'across': 11.0, 'trunk': 0.5, 'crown': 5.5, 'fork': 3.4}}


def limb(b, pts, radii, n=3, white=(0,), bark=None):
    """A limb through points with a ridge along its top; of its two upper sides (0 and n - 1), those in `white`
    lie under snow."""
    bark = bark or BARK
    return b.tube([tuple(q) for q in pts], radii, n, lambda r, c: SNOW if c in white else bark, ref=(0, 1, 0), phase=-math.pi / 2)


def twig(b, at, to, w=0.055, k=0.0):
    """A twig from `at` to its tip: a sliver."""
    p, q = Vector(at), Vector(to)
    d = (q - p).normalized()
    side = d.cross(Vector((wob(k, 1.3), wob(k, 2.9), wob(k, 4.1))))
    if side.length < 0.05:
        side = d.cross(Vector((0.0, 0.0, 1.0)))
    side = side.normalized() * w
    b.face([b.vert(tuple(p - side)), b.vert(tuple(p + side)), b.vert(tuple(q))], TWIG)


def within(p, radius, height):
    """A point drawn back inside a crown of that radius and height."""
    x, y, z = p
    r = math.hypot(x, z)
    k = min(1.0, radius / r) if r > 1e-6 else 1.0
    return (x * k, min(y, height), z * k)


def snow_lump(b, at, r, h, n=3, turn=0.0):
    """Snow in a fork: a small heap."""
    x, y, z = at
    ring = [b.vert((x + r * math.cos(2 * math.pi * k / n + turn), y, z + r * math.sin(2 * math.pi * k / n + turn))) for k in range(n)]
    b.cone(ring, (x, y + h, z), SNOW, (0, 1, 0))


def build_tree_linden():
    """A linden of an avenue in winter: a straight stem in a tall guard of iron bars, five pruned limbs that end
    in knuckles, a broom of long shoots from every knuckle; snow along the limbs and in the fork. Its origin is on
    the ground under the stem."""
    b = B()
    t = TREES['treeLinden']
    fork, R, H, seed = t['fork'], t['crown'], t['height'], 5.0
    up = Vector((0.0, 1.0, 0.0))
    b.stack([(0.0, 0.0, 0.0, t['trunk'], t['trunk']), (0.03, fork + 0.25, 0.02, 0.115, 0.115)], 5, BARK, phase=0.3)
    knuckles = []
    for i in range(5):
        az = 2 * math.pi * (i + 0.2) / 5 + wob(i, seed, 0.2)
        out = Vector((math.cos(az), 0.0, math.sin(az)))
        h0 = fork - 0.3 + 0.45 * (i % 2) + wob(i, seed + 1.0, 0.1)
        mid = out * (1.0 + wob(i, seed + 2.0, 0.12)) + up * (h0 + 1.25)
        end = out * (1.8 + wob(i, seed + 3.0, 0.2)) + up * (5.5 + wob(i, seed + 4.0, 0.4))
        limb(b, [(0.0, h0, 0.0), mid, end], [0.09, 0.07, 0.05], n=4, white=(0, 3))
        knuckles.append((end, out))
    top = Vector((0.08, 6.2, 0.04))
    b.tube([(0.02, fork, 0.01), tuple(top)], [0.1, 0.05], 3, BARK)
    knuckles.append((top, None))
    for i, (end, out) in enumerate(knuckles):
        if out is None:  # the leader's shoots go straight up
            fans = [(Vector((0.1, 1.0, 0.05)), 2.8), (Vector((-0.33, 0.9, 0.2)), 2.4), (Vector((0.25, 0.9, -0.3)), 2.5), (Vector((0.1, 0.85, 0.42)), 2.2), (Vector((-0.2, 0.9, -0.35)), 2.0)]
        else:
            side = Vector((-out.z, 0.0, out.x))
            fans = [(out * 0.8 + up * 0.6, 1.7), (out * 0.3 + side * 0.12 + up * 0.94, 2.8), (out * 0.4 + side * 0.65 + up * 0.75, 2.2), (out * 0.4 - side * 0.65 + up * 0.75, 2.3),
                    (out * 0.1 - side * 0.25 + up, 2.5)]
        for j, (d, length) in enumerate(fans):
            tip = end + d.normalized() * length * (1.0 + wob(10 * i + j, seed + 6.0, 0.14))
            twig(b, end, within(tip, R, H), 0.055, k=10 * i + j)
    snow_lump(b, (0.02, fork + 0.22, 0.01), 0.2, 0.24, n=4)
    # the guard: five flat bars that lean out a little, two hoops
    g, r0 = t['guard'], 0.27
    for k in range(5):
        c, s = math.cos(2 * math.pi * k / 5), math.sin(2 * math.pi * k / 5)
        tx, tz = -s * 0.02, c * 0.02
        b.poly([(c * r0 - tx, 0.0, s * r0 - tz), (c * r0 + tx, 0.0, s * r0 + tz), (c * g['radius'] + tx, g['height'], s * g['radius'] + tz), (c * g['radius'] - tx, g['height'], s * g['radius'] - tz)],
               CAST, (c, 0, s))
    for y in (0.55, 1.5):
        r = r0 + (g['radius'] - r0) * y / g['height'] + 0.005
        b.stack([(0.0, y, 0.0, r, r), (0.0, y + 0.06, 0.0, r, r)], 5, CAST)
    return b.obj('treeLinden', sharp=40)


def build_tree_park():
    """A big old tree of the park in winter: a thick stem that divides into three great limbs and a leader, their
    boughs and twigs, snow along the great limbs and in the fork. Its origin is on the ground under the stem."""
    b = B()
    t = TREES['treePark']
    fork, R, H, seed = t['fork'], t['crown'], t['height'], 9.0
    up = Vector((0.0, 1.0, 0.0))
    b.stack([(0.0, 0.0, 0.0, 0.62, 0.6), (0.0, 0.9, 0.0, 0.46, 0.45), (0.05, fork + 0.3, 0.03, 0.37, 0.36)], 6, BARK_DARK, phase=0.4)
    ends, mids = [], []  # where twigs sprout: the place and the way the wood runs there (at an end, how long they grow too)

    def bough(at, d, length, radius):
        d = d.normalized()
        q = at + d * length
        limb(b, [at, q], [radius, 0.035], white=())
        ends.append((q, d, 1.0))
        mids.extend([(at + d * (0.4 * length), d), (at + d * (0.72 * length), d)])

    for i, deg in enumerate((15.0, 140.0, 255.0)):
        az = math.radians(deg + wob(i, seed, 10.0))
        out = Vector((math.cos(az), 0.0, math.sin(az)))
        side = Vector((-out.z, 0.0, out.x))
        p0 = out * 0.1 + up * (fork - 0.5 + 0.3 * i)
        p1 = out * (1.8 + wob(i, seed + 1.0, 0.2)) + up * (5.6 + wob(i, seed + 2.0, 0.3)) + side * wob(i, seed + 3.0, 0.3)
        p3 = out * (4.3 + wob(i, seed + 7.0, 0.2)) + up * (10.0 + wob(i, seed + 8.0, 0.5)) + side * wob(i, seed + 6.0, 0.4)
        limb(b, [p0, p1, p3], [0.27, 0.19, 0.05], n=4, white=(0, 3), bark=BARK_DARK)
        bough(p1, out * 0.45 + side * 0.8 + up * 0.75, 3.6, 0.1)
        bough(p1 + (p3 - p1) * 0.5, out * 0.5 - side * 0.8 + up * 0.85, 3.0, 0.07)
        run = (p3 - p1).normalized()
        ends.append((p3, run, 1.0))
        mids.extend([(p1 + (p3 - p1) * 0.28, run), (p1 + (p3 - p1) * 0.78, run)])
    l1, l2 = Vector((0.25, 7.4, -0.2)), Vector((0.05, 11.0, 0.15))
    b.tube([(0.05, fork, 0.03), tuple(l1), tuple(l2)], [0.3, 0.2, 0.07], 3, BARK_DARK)
    for j, deg in enumerate((77.0, 197.0, 318.0)):
        az = math.radians(deg)
        bough(l1 + up * (0.5 * j - 0.4), Vector((math.cos(az), 0.0, math.sin(az))) * 0.75 + up * 0.62, 3.8, 0.1)
    ends.append((l2, up, 1.3))
    snow_lump(b, (0.05, fork + 0.3, 0.03), 0.32, 0.4, n=4)
    for i, (q, d, scale) in enumerate(ends):
        ref = d.cross(up)
        ref = ref.normalized() if ref.length > 0.1 else Vector((1.0, 0.0, 0.0))
        ref2 = d.cross(ref)
        for j, (s, t2, lift, length) in enumerate(((0.0, 0.0, 0.25, 2.2), (0.6, 0.2, 0.45, 1.7), (-0.55, -0.25, 0.35, 1.8), (0.12, -0.6, 0.55, 1.4))):
            v = (d + ref * s + ref2 * t2 + up * lift).normalized()
            twig(b, q, within(q + v * length * scale * (1.0 + wob(7 * i + j, seed + 9.0, 0.15)), R, H), 0.06, k=100 + 7 * i + j)
    for i, (q, d) in enumerate(mids):
        ref = d.cross(up)
        ref = ref.normalized() if ref.length > 0.1 else Vector((1.0, 0.0, 0.0))
        v = (d * 0.5 + up * 0.7 + ref * (0.55 if i % 2 else -0.55) + ref * wob(i, seed + 11.0, 0.25)).normalized()
        twig(b, q, within(q + v * (1.3 + 0.4 * abs(wob(i, seed + 12.0))), R, H), 0.05, k=300 + i)
    return b.obj('treePark', sharp=40)


# ---------- the clock ----------
#
# Not after a photograph (none of a watchmaker's clock in Oslo around 1950 was found): a drum clock of the usual
# kind, hung under an arm.

CLOCK = {'across': 0.8, 'out': 1.1, 'radius': 0.28, 'centres': [[0.19, 0.0, 0.7], [-0.19, 0.0, 0.7]], 'looks': ['+x', '-x'], 'paper': '#f1ecdf', 'wall': '+z'}
PAPER = S(CLOCK['paper'])


def build_clock_bracket():
    """A watchmaker's clock on a wall that looks along +z: a drum with a face to each side (up the street and down
    it), hung under an iron arm that a stay and a brace hold; snow on the drum and along the arm. The origin is on
    the wall at the height of the dials' centre. The dials are clockFace, in the same frame; the drum's own faces
    are the dial's colour out to its rim."""
    b = B()
    cz, r, hx = CLOCK['centres'][0][2], CLOCK['across'] / 2, 0.16
    at = lambda x, deg, rr=r: (x, rr * math.sin(math.radians(deg)), cz + rr * math.cos(math.radians(deg)))
    under = [135.0 + 30.0 * k for k in range(10)]  # from one end of the snow round under the drum to the other
    b.sheet([[at(-hx, a) for a in under], [at(hx, a) for a in under]], CAST, lambda mid: (0.0, mid.y, mid.z - cz))
    ring = [at(hx, 15.0 + 30.0 * k) for k in range(12)]
    b.poly(ring, PAPER, (1, 0, 0))
    b.poly([(-x, y, z) for x, y, z in ring], PAPER, (-1, 0, 0))
    cap = [(45.0, r), (75.0, r + 0.05), (105.0, r + 0.05), (135.0, r)]  # the snow: thick over the top, and its edge to each side
    b.sheet([[at(-hx - 0.02, a, rr) for a, rr in cap], [at(hx + 0.02, a, rr) for a, rr in cap]], SNOW, (0, 1, 0))
    for s in (-1, 1):
        x = s * (hx + 0.02)
        b.poly([at(x, 45.0), at(x, 75.0, r + 0.05), at(x, 75.0, r - 0.025)], LIP, (s, 0, 0))
        b.poly([at(x, 75.0, r - 0.025), at(x, 75.0, r + 0.05), at(x, 105.0, r + 0.05), at(x, 105.0, r - 0.025)], LIP, (s, 0, 0))
        b.poly([at(x, 135.0), at(x, 105.0, r + 0.05), at(x, 105.0, r - 0.025)], LIP, (s, 0, 0))
    # the ironwork: the arm with snow along it, and flat pieces in its plane, seen from both sides
    ay = r + 0.24
    b.tube([(0.0, ay, 0.0), (0.0, ay, cz + 0.14)], 0.034, 4, lambda rr, c: SNOW if c in (0, 3) else CAST, ref=(0, 1, 0), phase=-math.pi / 2, end=CAST)

    def flat(pts):  # two faces, 8 mm apart: on the same corners they would be made into one
        for s in (-1, 1):
            b.poly([(s * 0.004, y, z) for y, z in pts], CAST, (s, 0, 0))

    flat([(r + 0.03, cz - 0.03), (r + 0.03, cz + 0.03), (ay, cz + 0.03), (ay, cz - 0.03)])  # what the drum hangs by
    flat([(ay + 0.47, 0.0), (ay + 0.41, 0.0), (ay, cz - 0.07), (ay, cz + 0.01)])  # the stay over the arm
    flat([(0.16, 0.0), (0.22, 0.0), (0.45, 0.085), (0.42, 0.13)])  # the brace under it, in two lengths
    flat([(0.42, 0.13), (0.45, 0.085), (ay, 0.24), (ay, 0.31)])
    flat([(-0.03, 0.0), (0.03, 0.0), (0.03, cz - r + 0.02), (-0.03, cz - r + 0.02)])  # a strut that keeps the drum from swinging
    flat([(-r, cz - 0.05), (-r, cz + 0.05), (-r - 0.17, cz)])  # a drop under the drum
    qz(b, -0.06, -0.14, 0.06, ay + 0.55, 0.015, CAST)  # the plate on the wall
    return b.obj('clockBracket', sharp=40)


def build_clock_face():
    """The clock's two dials, in clockBracket's frame: a square to each side that holds a dial of radius
    `meta.clock.radius` (uv 0 to 1 across and up, read from its own side). The code paints the dial and turns the
    hands."""
    b = B()
    s = CLOCK['radius']
    for cx, cy, cz in CLOCK['centres']:
        b.poly([(cx, cy - s, cz - s), (cx, cy - s, cz + s), (cx, cy + s, cz + s), (cx, cy + s, cz - s)], PAPER, (cx, 0, 0))
    obj = b.obj('clockFace')
    cz = CLOCK['centres'][0][2]
    vgpm.set_uv(obj, lambda p, n: (clamp(0.5 + (cz - p[2]) / (2 * s) * (1 if n[0] > 0 else -1)), clamp(0.5 + p[1] / (2 * s))))
    return obj


# ---------- what stands in the street ----------
#
# The kiosk after a photograph of the newspaper kiosk at Solli plass (Nasjonalbiblioteket on Wikimedia Commons): a
# stone step, a panelled foot, glass all round, slender posts under a wide roof, a low dome. The telephone box
# after the red steel boxes of 1932 (photographs at Bryggen in Bergen and on Bygdoy): flat-roofed, glazed in small
# panes on three sides over panels, a white band for the lettering. The post box after the old red ones with the
# crowned horn. The tram stop is not after a photograph. None of them carries a name.

STOP = {'height': 2.6, 'street': '-z', 'plate': {'from': [2.08, 0.06], 'to': [2.5, 0.62], 'looks': ['+x', '-x']},
        'bench': {'from': [0.5, 0.4], 'to': [1.8, 0.78], 'seat': 0.52}}
ENAMEL = S('#24457a')
BENCH_WOOD = S('#6d5a43')


def build_tram_stop():
    """A tram stop on the kerb, the street on -z: a steel post with an enamel plate set across the pavement, so
    that it is read from both ways along the street (a white strip on it for the stop's name, no words), a frame
    with the timetable on the post, and a short bench under snow behind it."""
    b = B()
    b.stack([(0.0, 0.0, 0.0, 0.05, 0.05), (0.0, STOP['height'], 0.0, 0.04, 0.04)], 4, STEEL, top=SNOW, phase=math.pi / 4)
    (y0, z0), (y1, z1) = STOP['plate']['from'], STOP['plate']['to']
    for s in (-1, 1):
        b.poly([(s * 0.012, y0, z0), (s * 0.012, y0, z1), (s * 0.012, y1, z1), (s * 0.012, y1, z0)], ENAMEL, (s, 0, 0))
        b.poly([(s * 0.022, y0 + 0.06, z0 + 0.04), (s * 0.022, y0 + 0.06, z1 - 0.04), (s * 0.022, y0 + 0.18, z1 - 0.04), (s * 0.022, y0 + 0.18, z0 + 0.04)], PAPER, (s, 0, 0))
    qz(b, -0.14, 1.32, 0.14, 1.74, 0.045, PAPER)
    (bx0, bz0), (bx1, bz1), seat = STOP['bench']['from'], STOP['bench']['to'], STOP['bench']['seat']
    b.boxed((bx0, seat - 0.11, bz0), (bx1, seat, bz1), BENCH_WOOD, top=SNOW)
    for x, s in ((bx0 + 0.14, -1), (bx1 - 0.14, 1)):  # its legs: what the street sees of each, and what its end does
        b.poly([(x - 0.04, 0.0, bz0 + 0.04), (x + 0.04, 0.0, bz0 + 0.04), (x + 0.04, seat - 0.11, bz0 + 0.04), (x - 0.04, seat - 0.11, bz0 + 0.04)], CAST, (0, 0, -1))
        b.poly([(x + s * 0.04, 0.0, bz0 + 0.04), (x + s * 0.04, 0.0, bz1 - 0.04), (x + s * 0.04, seat - 0.11, bz1 - 0.04), (x + s * 0.04, seat - 0.11, bz0 + 0.04)], CAST, (s, 0, 0))
    return b.obj('tramStop', sharp=40)


KIOSK = {'across': 2.4, 'height': 3.6, 'radius': 1.2, 'drum': 0.95, 'sides': 8, 'hatch': {'at': [0.0, 1.32, 0.9], 'looks': '+z'}}
PAPERS = ['#e9e3d2', '#dccfb6', '#a8452f', '#e3d6b0', '#34507a', '#c9c2b4', '#d7a13a', '#3f6a4a']
COPPER = S('#5f8676')


def build_kiosk():
    """A newspaper kiosk, eight-sided: a stone step, a panelled foot, glass all round with the papers hung in it,
    slender posts that carry a wide roof, a low dome under snow with a spike on it. The hatch, lit, looks along
    +z over a shelf; the door is at the back; two placards lean at its foot. Its woodwork is `second`."""
    b = B()
    n, R, d = KIOSK['sides'], KIOSK['radius'], KIOSK['drum']
    ang = lambda k: math.radians(22.5 + 45.0 * k)
    ring = lambda y, r: [(r * math.cos(ang(k)), y, r * math.sin(ang(k))) for k in range(n)]
    out = lambda mid: (mid.x, 0.0, mid.z)
    b.sheet([ring(0.0, R), ring(0.17, R - 0.03), ring(0.2, d)], lambda r, c: [STONE, SNOW][r], lambda mid: (mid.x, 0.4, mid.z), closed=True)
    b.sheet([ring(0.2, d), ring(1.0, d), ring(2.34, d), ring(2.74, d)], lambda r, c: [WOODWORK_DARK, GLASS[(c * 3) % 4], WOODWORK][r], out, closed=True)
    b.sheet([ring(2.74, d), ring(2.78, R), ring(2.93, R + 0.01)], lambda r, c: [WOOD_SHADE, LIP][r], lambda mid: (mid.x, -0.5 if mid.y < 2.77 else 0.0, mid.z), closed=True)
    ids = b.sheet([ring(2.93, R + 0.01), ring(3.22, 0.84), ring(3.4, 0.42)], SNOW, lambda mid: (mid.x, 1.0, mid.z), closed=True)
    b.cone(ids[-1], (0.0, 3.47, 0.0), SNOW, (0, 1, 0))
    b.cone([b.vert((0.06 * math.cos(a), 3.42, 0.06 * math.sin(a))) for a in (0.3, 2.4, 4.5)], (0.0, KIOSK['height'], 0.0), COPPER, (0, 1, 0))
    for k in range(n):  # the posts, one before every corner: the two sides of each that are seen
        c, s = math.cos(ang(k)), math.sin(ang(k))
        rp = R - 0.07
        edge = lambda y: (c * (rp + 0.03), y, s * (rp + 0.03))
        left = lambda y: (c * (rp - 0.03) + s * 0.04, y, s * (rp - 0.03) - c * 0.04)
        right = lambda y: (c * (rp - 0.03) - s * 0.04, y, s * (rp - 0.03) + c * 0.04)
        b.poly([left(0.17), edge(0.17), edge(2.78), left(2.78)], WOODWORK, (c + s, 0, s - c))
        b.poly([edge(0.17), right(0.17), right(2.78), edge(2.78)], WOODWORK, (c - s, 0, s + c))
    ap = d * math.cos(math.radians(22.5))
    paper = lambda j: S(PAPERS[j % len(PAPERS)])
    for k in range(n):  # what is on each side: the hatch, the door, or papers hung in the glass
        theta = 45.0 * (k + 1)

        def face(b, k=k):
            if k == 1:
                qz(b, -0.27, 1.04, 0.27, 1.62, 0.02, LIT)
                qy(b, -0.31, 0.0, 0.31, 0.17, 1.03, WOODWORK)
                qz(b, -0.31, 0.97, 0.31, 1.03, 0.17, WOODWORK_DARK)
                qz(b, -0.27, 1.74, -0.02, 2.2, 0.02, paper(2))
                qz(b, 0.03, 1.7, 0.27, 2.24, 0.02, paper(0))
            elif k == 5:
                qz(b, -0.3, 0.22, 0.3, 2.22, 0.02, WOODWORK)
                qz(b, -0.2, 1.3, 0.2, 2.06, 0.035, GLASS[2])
            else:
                qz(b, -0.29, 1.22 + 0.05 * (k % 3), -0.04, 1.86 + 0.05 * (k % 3), 0.02, paper(k))
                qz(b, 0.02, 1.48 - 0.06 * (k % 2), 0.28, 2.2, 0.02, paper(k + 3))
                if k in (0, 2):
                    qz(b, 0.03, 1.06, 0.27, 1.4 - 0.06 * (k % 2), 0.02, paper(k + 5))

        on_wall(b, (ap * math.cos(math.radians(theta)), 0.0, ap * math.sin(math.radians(theta))), 90.0 - theta, face)
    for x, lean, j in ((-0.62, 0.2, 1), (0.66, 0.24, 3)):  # placards with the day's headlines, leaning at its foot beside the hatch
        z0 = ap + 0.33
        b.poly([(x - 0.2, 0.2, z0), (x + 0.2, 0.2, z0), (x + 0.2, 0.92, z0 - lean), (x - 0.2, 0.92, z0 - lean)], paper(j), (0, 0.3, 1))
        b.poly([(x - 0.16, 0.66, z0 - 0.62 * lean + 0.012), (x + 0.16, 0.66, z0 - 0.62 * lean + 0.012), (x + 0.16, 0.8, z0 - 0.84 * lean + 0.012), (x - 0.16, 0.8, z0 - 0.84 * lean + 0.012)],
               S('#2b2b2b'), (0, 0.3, 1))
    return b.obj('kiosk', sharp=40)


PHONE = {'size': [1.0, 2.3, 1.0], 'footprint': {'from': [-0.5, -0.5], 'to': [0.5, 0.5]}, 'door': '+z'}
RED = S('#a5281f')
RED_DARK = S('#7f1f19')
CONCRETE = S('#9a9891')


def build_phone_box():
    """A red telephone box of the 1930s: steel, narrow, a flat roof that stands out a little under its snow, glass
    in small panes on three sides over panels with louvres, a white band on every side where the lettering is.
    Its door looks along +z; the origin is on the ground under its middle."""
    b = B()
    sq = lambda y, h: [(-h, y, -h), (h, y, -h), (h, y, h), (-h, y, h)]
    w = 0.47
    b.sheet([sq(0.0, 0.5), sq(0.1, w), sq(2.1, w), sq(2.15, 0.5), sq(2.27, 0.5)], lambda r, c: [CONCRETE, RED, RED_DARK, LIP][r], lambda mid: (mid.x, 0.0, mid.z), closed=True)
    b.cone([b.vert(q) for q in sq(2.27, 0.5)], (0.0, PHONE['size'][1], 0.0), SNOW, (0, 1, 0))

    def side(b, k):
        qz(b, -0.3, 1.93, 0.3, 2.06, 0.015, PAPER)
        qz(b, -0.38, 0.2, 0.38, 0.74, 0.015, RED_DARK)
        if k == 2:  # the back is a plain panel: the telephone hangs on it
            qz(b, -0.38, 0.82, 0.38, 1.86, 0.015, RED_DARK)
            return
        qz(b, -0.38, 0.82, 0.38, 1.86, 0.015, GLASS[(1, 3, 0, 0)[k]])
        for x in (-0.127, 0.127):
            qz(b, x - 0.018, 0.82, x + 0.018, 1.86, 0.03, RED)
        for y in (1.08, 1.34, 1.6):
            qz(b, -0.38, y - 0.018, 0.38, y + 0.018, 0.03, RED)
        for y in (0.38, 0.56):
            qz(b, -0.3, y - 0.014, 0.3, y + 0.014, 0.03, RED)
        if k == 0:
            qz(b, 0.3, 1.0, 0.345, 1.16, 0.045, STEEL)  # the door's handle

    for k, (origin, turn) in enumerate((((0.0, 0.0, w), 0.0), ((w, 0.0, 0.0), 90.0), ((0.0, 0.0, -w), 180.0), ((-w, 0.0, 0.0), -90.0))):
        on_wall(b, origin, turn, lambda b, k=k: side(b, k))
    return b.obj('phoneBox', sharp=40)


POSTBOX = {'size': [0.4, 0.6, 0.22], 'hang': 1.35}
POST_RED = S('#b02a22')
GOLD = S('#d8ae45')


def build_post_box():
    """A red post box on a wall that looks along +z, its origin at the middle of its back: a rounded top under
    snow, the slot, a gold horn under a crown, the white plate with the hours."""
    b = B()
    w, h, d = POSTBOX['size'][0] / 2, POSTBOX['size'][1] / 2, POSTBOX['size'][2]
    outline = [(-w, -h), (w, -h), (w, h - 0.1), (w - 0.1, h), (-w + 0.1, h), (-w, h - 0.1)]
    b.prism(outline, 0.0, d, lambda r, c: SNOW if c in (2, 3, 4) else POST_RED)
    b.poly([(x, y, d) for x, y in outline], POST_RED, (0, 0, 1))
    z = d + 0.012
    qz(b, -0.1, h - 0.035, 0.1, h + 0.003, z, LIP)  # the snow's edge over the front
    qz(b, -0.13, 0.11, 0.13, 0.15, z, S('#2a1512'))  # the slot
    b.poly([(-0.02, 0.07, z), (0.02, 0.07, z), (0.045, 0.02, z), (-0.045, 0.02, z)], GOLD, (0, 0, 1))  # the crown
    b.poly([(-0.1, -0.02, z), (-0.07, -0.05, z), (0.1, -0.1, z), (0.1, -0.005, z)], GOLD, (0, 0, 1))  # the horn, its bell to the right
    qz(b, -0.12, -0.25, 0.12, -0.14, z, PAPER)
    return b.obj('postBox', sharp=40)


SANDBOX = {'size': [1.2, 0.8, 0.7], 'footprint': {'from': [-0.6, -0.35], 'to': [0.6, 0.35]}, 'shovel': 1.38}
BOX_WOOD = S('#84694a')
BOX_DARK = S('#614c35')
SAND = S('#b59b6c')


def build_sand_box():
    """A wooden box of sand on the pavement, open, the sand heaped in it with snow on the side the wind came
    from, and a shovel standing in the sand. It lies along x, its low side to the front (+z); the origin is on the
    ground under its middle."""
    b = B()
    x1, z1, lo, hi = 0.6, 0.35, 0.62, SANDBOX['size'][1]
    rim = [(-x1, hi, -z1), (x1, hi, -z1), (x1, lo, z1), (-x1, lo, z1)]
    b.sheet([[(x, 0.0, z) for x, y, z in rim], rim], BOX_WOOD, lambda mid: (mid.x, 0.0, mid.z), closed=True)
    tip = (0.12, 0.86, -0.06)
    for k in range(4):
        b.poly([rim[k], rim[(k + 1) % 4], tip], SNOW if k in (0, 3) else SAND, (0, 1, 0))
    for xa, xb in ((-x1, -x1 + 0.09), (x1 - 0.09, x1)):  # the battens at its corners, a joint between its boards
        qz(b, xa, 0.0, xb, lo, z1 + 0.012, BOX_DARK)
    qz(b, -x1 + 0.09, 0.3, x1 - 0.09, 0.325, z1 + 0.012, BOX_DARK)
    for s in (-1, 1):
        qx(b, s * (x1 + 0.012), 0.33, -z1, 0.355, z1, BOX_DARK, right=s > 0)
        b.poly([(s * (x1 + 0.012), hi - 0.02, -z1), (s * (x1 + 0.012), lo - 0.02, z1), (s * (x1 + 0.012), lo + 0.05, z1), (s * (x1 + 0.012), hi + 0.05, -z1)], LIP, (s, 0, 0))
    # the shovel: its shaft, the grip, and what shows of the blade
    shaft = S('#a58c62')
    foot, top = Vector((-0.26, 0.74, 0.04)), Vector((-0.47, SANDBOX['shovel'], -0.1))
    b.tube([tuple(foot), tuple(top)], 0.02, 3, shaft)
    for s in (-1, 1):  # each with a face to either side, a few millimetres apart
        off = Vector((s * 0.004, 0.0, 0.0))
        b.poly([tuple(top + off + Vector((-0.035, 0.1, -0.075))), tuple(top + off + Vector((-0.035, 0.1, 0.075))), tuple(top + off + Vector((0.01, -0.05, 0.0)))], shaft, (s, 0.2, 0))
        b.poly([tuple(foot + off + Vector((-0.02, 0.12, -0.11))), tuple(foot + off + Vector((-0.02, 0.12, 0.11))), tuple(foot + off + Vector((0.05, -0.1, 0.1))), tuple(foot + off + Vector((0.05, -0.1, -0.1)))],
               STEEL, (s, 0.3, 0))
    return b.obj('sandBox', sharp=40)


ROPE_POST = {'height': 1.1, 'radius': 0.055, 'rope': [0.0, 0.96, 0.0]}


def build_rope_post():
    """A post for the rope that holds the crowd back, painted red, a cap of snow on it. The rope is the code's:
    it goes round the post at `meta.ropePost.rope`."""
    b = B()
    r = ROPE_POST['radius']
    ids = b.stack([(0.0, 0.0, 0.0, r, r), (0.0, ROPE_POST['height'] - 0.08, 0.0, r - 0.008, r - 0.008)], 4, S('#a8322a'), phase=math.pi / 4)
    b.cone(ids[-1], (0.0, ROPE_POST['height'], 0.0), SNOW, (0, 1, 0))
    return b.obj('ropePost', sharp=40)


RUNNER = {'size': [9.0, 1.8], 'top': 0.03}
CARPET = S('#971d24')


def build_runner():
    """The red runner at the stadium's door: nine metres of carpet rolled out on the snow, rucked in two places,
    snow trodden in over its edges. Its origin is at its middle; it lies along x, 3 cm over the ground."""
    b = B()
    hl, hw, y = RUNNER['size'][0] / 2, RUNNER['size'][1] / 2, RUNNER['top']
    line = [(-hl, 0.0, 0.0), (-1.95, 0.0, 0.12), (-1.6, 0.06, 0.1), (-1.28, 0.0, 0.14), (2.25, 0.0, -0.1), (2.62, 0.045, -0.12), (hl, 0.0, 0.0)]  # along it: where, a ruck's height, how the ruck slants
    rows = [[(min(hl, max(-hl, x + s * skew)), y + lift, s * hw) for x, lift, skew in line] for s in (-1, 1)]
    b.sheet(rows, CARPET, (0, 1, 0))
    b.poly([(-3.75, y + 0.02, -hw - 0.12), (-2.45, y + 0.02, -hw - 0.1), (-2.7, y + 0.015, -hw + 0.2), (-3.4, y + 0.015, -hw + 0.13)], SNOW, (0, 1, 0))
    b.poly([(0.5, y + 0.015, hw - 0.16), (1.35, y + 0.015, hw - 0.24), (1.75, y + 0.02, hw + 0.1), (0.3, y + 0.02, hw + 0.12)], SNOW, (0, 1, 0))
    return b.obj('runner', sharp=40)


# ---------- the yard behind frontD's gateway ----------

WOODPILE = {'size': [2.4, 1.3, 0.6], 'footprint': {'from': [-1.2, -0.3], 'to': [1.2, 0.3]}}
LOG_END = [S('#cba76c'), S('#b9945b'), S('#d6b780'), S('#aa8753')]
LOG_BARK = S('#55473a')


def build_woodpile():
    """A winter's wood in a yard: split birch stacked a metre high and 2.4 long, the logs' ends to both its long
    sides, a thick cap of snow on it. It lies along x; the origin is on the ground under its middle."""
    b = B()
    x1, z1, top = WOODPILE['size'][0] / 2, WOODPILE['size'][2] / 2, 1.02
    ring = lambda y: [(-x1, y, -z1), (x1, y, -z1), (x1, y, z1), (-x1, y, z1)]
    b.sheet([ring(0.0), ring(top)], LOG_BARK, lambda mid: (mid.x, 0.0, mid.z), closed=True)
    for s, rows, per in ((1, 4, 6), (-1, 3, 5)):  # the ends of the split logs: wedges, point up and point down by turns
        hgt, wide = top / rows, 2 * x1 / per
        for j in range(rows):
            for i in range(per if j % 2 == 0 else per - 1):
                k = 13 * j + i + (0 if s > 0 else 50)
                cx = -x1 + (i + 0.5 + (0.5 if j % 2 else 0.0)) * wide + wob(k, 2.0, 0.03)
                y0, y1 = j * hgt + 0.02, (j + 1) * hgt - 0.02
                half = wide * (0.36 + 0.08 * abs(wob(k, 3.0)))
                upward = (i + j) % 2 == 0
                z = s * (z1 + 0.015)
                b.poly([(cx - half, y0 if upward else y1, z), (cx + half, y0 if upward else y1, z), (cx + wob(k, 5.0, 0.05), y1 if upward else y0, z)], LOG_END[k % 4], (0, 0, s))
    # the snow on it: its edge to both sides, a rounded top, the ends closed
    prof = [(z1 + 0.04, top - 0.03), (z1 + 0.05, top + 0.11), (0.04, WOODPILE['size'][1]), (-z1 - 0.05, top + 0.13), (-z1 - 0.04, top - 0.03)]
    snow = [[(x, y, z) for z, y in prof] for x in (-x1 - 0.04, x1 + 0.04)]
    b.sheet(snow, lambda r, c: [LIP, SNOW, SNOW, LIP][c], (0, 1, 0))
    for s, row in ((-1, snow[0]), (1, snow[1])):
        b.poly(row, LIP, (s, 0, 0))
    return b.obj('yardWoodpile', sharp=40)


WASH = {'length': 5.0, 'height': 2.0, 'posts': [[-2.5, 0.0, 0.0], [2.5, 0.0, 0.0]], 'lines': [-0.38, 0.38]}
CLOTH = [S('#e9e6dc', 'cloth'), S('#d5dde7', 'cloth'), S('#e3d3bb', 'cloth')]


def build_wash_line():
    """A washing line in a yard: two posts with a crossbar each, two lines between them, a prop under one, and
    three sheets on them that have frozen stiff as the wind left them. It runs along x; the origin is on the
    ground midway between the posts. Posts, lines and sheets are single faces: it is drawn from both sides."""
    b = B()
    wood, rope = S('#857c70'), S('#6f6a62')
    half, top = WASH['length'] / 2, WASH['height']
    za, zb = WASH['lines']
    sag = lambda x: top - 0.1 - 0.2 * (1 - (x / half) ** 2)  # how high a line hangs at x
    for s in (-1, 1):
        x = s * half
        b.poly([(x - 0.05, 0.0, 0.0), (x + 0.05, 0.0, 0.0), (x + 0.05, top, 0.0), (x - 0.05, top, 0.0)], wood, (0, 0, 1))
        b.poly([(x, 0.0, -0.05), (x, 0.0, 0.05), (x, top, 0.05), (x, top, -0.05)], wood, (1, 0, 0))
        b.poly([(x, top - 0.14, za - 0.07), (x, top - 0.14, zb + 0.07), (x, top - 0.05, zb + 0.07), (x, top - 0.05, za - 0.07)], wood, (1, 0, 0))
        b.poly([(x, top - 0.05, za - 0.07), (x, top - 0.05, zb + 0.07), (x, top + 0.02, zb + 0.07), (x, top + 0.02, za - 0.07)], LIP, (1, 0, 0))
    for z in (za, zb):  # the lines, each in two lengths
        for xa, xb in ((-half, 0.0), (0.0, half)):
            b.poly([(xa, sag(xa) - 0.012, z), (xb, sag(xb) - 0.012, z), (xb, sag(xb) + 0.012, z), (xa, sag(xa) + 0.012, z)], rope, (0, 0, 1))
    for x0, x1, z, low, blow, m in ((-2.0, -0.55, zb, 0.72, 0.34, 0), (-0.75, 0.85, za, 0.62, 0.3, 1), (1.05, 2.05, zb, 0.95, 0.22, 2)):
        cols = [x0, x0 + 0.36 * (x1 - x0), x0 + 0.7 * (x1 - x0), x1]
        hang = [(x, sag(x) + 0.02, z) for x in cols]
        foot = [(x + 0.04 * (j - 1.5), low + 0.05 * (j % 2), z + blow * (0.7 + 0.3 * (j % 2)) + 0.05 * math.sin(2.2 * j)) for j, x in enumerate(cols)]
        b.sheet([hang, foot], CLOTH[m], (0, 0, 1))
        b.poly([(x0 - 0.02, sag(x0), z), (x1 + 0.02, sag(x1), z), (x1 + 0.02, sag(x1) + 0.08, z), (x0 - 0.02, sag(x0) + 0.08, z)], LIP, (0, 0, 1))
    b.poly([(0.3, 0.0, zb + 0.5), (0.36, 0.0, zb + 0.5), (0.16, sag(0.1) + 0.1, zb), (0.1, sag(0.1) + 0.1, zb)], wood, (0, 0.2, 1))  # the prop
    b.poly([(0.33, 0.0, zb + 0.47), (0.33, 0.0, zb + 0.53), (0.13, sag(0.1) + 0.1, zb + 0.03), (0.13, sag(0.1) + 0.1, zb - 0.03)], wood, (1, 0.2, 0))
    return b.obj('washLine', sharp=40)


# ---------- everything ----------

FRONT_TINTS = ['#c4a468', '#8c9a86', '#a05c4d', '#ddd2b3', '#8a98a5']  # ochre, grey-green, dull red, cream, grey-blue
BLIND_TINTS = ['#e9e2cf', '#d9c9a0', '#c7d0c4', '#e6e6e6']
WOOD_TINTS = ['#2f4a3a', '#5b2a23', '#26364b', '#3a2e24', '#6b6a62']
META = {}

# The rest of the town (built after the street kit, and written after it in the file, in this order).
NEW_BUILDERS = [('villa', build_villa), ('villaB', build_villa_b), ('fencePicket', build_fence), ('gatePost', build_gate_post),
                ('treeLinden', build_tree_linden), ('treePark', build_tree_park), ('clockBracket', build_clock_bracket), ('clockFace', build_clock_face),
                ('tramStop', build_tram_stop), ('kiosk', build_kiosk), ('phoneBox', build_phone_box), ('postBox', build_post_box), ('sandBox', build_sand_box),
                ('ropePost', build_rope_post), ('runner', build_runner), ('yardWoodpile', build_woodpile), ('washLine', build_wash_line)]
NEW_PARTS = [name for name, fn in NEW_BUILDERS]
BOTH_SIDES = ['fencePicket', 'gatePost', 'treeLinden', 'treePark', 'washLine']  # flat ironwork, pales, twigs and sheets: drawn from both sides
GARDENS = {'villa': {'fence': 7.0, 'behind': 6.0, 'left': 5, 'right': 2}, 'villaB': {'fence': 6.5, 'behind': 6.0, 'left': 4, 'right': 2}}


def garden_meta(info, plot):
    """A villa's footprint and its garden, in the villa's frame: the plot's corners, the fence's line along the
    street (at z = `fence`), where the gate's origin goes (before the steps) and where each fence section's does."""
    half, depth, gate_x = info['width'] / 2, info['depth'], info['steps']['at'][0]
    wide = GATE['between'] + 2 * GATE['post']
    x0, x1 = gate_x - wide / 2 - plot['left'] * FENCE['length'], gate_x + wide / 2 + plot['right'] * FENCE['length']
    z0, z1 = -depth - plot['behind'], plot['fence']
    sections = [x0 + (i + 0.5) * FENCE['length'] for i in range(plot['left'])] + [gate_x + wide / 2 + (i + 0.5) * FENCE['length'] for i in range(plot['right'])]
    rnd = lambda v: round(v, 2) + 0.0
    return {**info, 'footprint': {'from': [-half, -depth], 'to': [half, 0.0]},
            'garden': {'from': [rnd(x0), rnd(z0)], 'to': [rnd(x1), rnd(z1)], 'width': rnd(x1 - x0), 'depth': rnd(z1 - z0), 'fence': z1,
                       'gate': {'at': [rnd(gate_x), 0.0, z1], 'turn': 0.0}, 'sections': [{'at': [rnd(x), 0.0, z1], 'turn': 0.0} for x in sections]}}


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
    villas = {}
    for name, fn in NEW_BUILDERS:
        built = fn()
        parts[name], villas[name] = built if isinstance(built, tuple) else (built, None)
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
    for name in ('villa', 'villaB'):
        villas[name] = garden_meta(villas[name], GARDENS[name])
        villas[name]['top'] = round(max(v.co.z for v in parts[name].data.vertices), 2)
    META['tints'] = {**META['tints'], 'villas': VILLA_TINTS, 'fences': WOOD_TINTS}
    META['bothSides'] = META['bothSides'] + [name for name in BOTH_SIDES if name in parts]
    META.update({
        'villas': {name: villas[name] for name in ('villa', 'villaB')},
        'fence': {**FENCE, 'street': '+z', 'width': 0.26},
        'gate': {**GATE, 'street': '+z', 'wide': GATE['between'] + 2 * GATE['post'], 'posts': [[-(GATE['between'] + GATE['post']) / 2, 0.0, 0.0], [(GATE['between'] + GATE['post']) / 2, 0.0, 0.0]]},
    })
    tree = lambda name: {**TREES[name], 'hit': TREES[name].get('guard', {}).get('radius', TREES[name]['trunk']),  # what the car hits: the guard round a linden's foot, a park tree's stem
                         'top': round(max(v.co.z for v in parts[name].data.vertices), 2)}
    META.update({
        'clock': {**CLOCK, 'drum': CLOCK['across'] / 2, 'parts': ['clockBracket', 'clockFace']},
        'trees': {name: tree(name) for name in TREES},
        'tramStop': STOP, 'kiosk': KIOSK, 'phoneBox': PHONE, 'postBox': {**POSTBOX, 'wall': '+z'}, 'sandBox': SANDBOX,
        'ropePost': ROPE_POST, 'runner': RUNNER, 'yardWoodpile': WOODPILE, 'washLine': WASH,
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


def flipped(obj):
    """A part with every face turned, for the pictures of a part that the game draws from both sides."""
    me = obj.data.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return bpy.data.objects.new(obj.name + '-back', me)


PART_TINTS = {'villa': (VILLA_TINTS[0], BLIND_TINTS[0]), 'villaB': ('#b9bfa6', BLIND_TINTS[2]), 'fencePicket': (None, WOOD_TINTS[0]), 'gatePost': (None, WOOD_TINTS[0]),
              'kiosk': (None, WOOD_TINTS[0])}


def stand(shown, parts, name, at=(0.0, 0.0, 0.0), turn=0.0, paint=None, second=None):
    """Stand a part in a picture as the game draws it: tinted, and seen from both sides where the meta says so."""
    tint = PART_TINTS.get(name, (None, None))
    paint, second = paint or tint[0], second or tint[1]
    o = dk.put(shown, parts[name], at, turn, paint=paint, second=second)
    if name in META['bothSides']:
        back = flipped(parts[name])
        dk.put(shown, back, at, turn, paint=paint, second=second)
        me = back.data
        bpy.data.objects.remove(back)
        bpy.data.meshes.remove(me)
    return o


def pictures_part(parts, folder, name):
    """One part alone, from all round."""
    shown = []
    stand(shown, parts, name)
    if name == 'clockBracket':
        stand(shown, parts, 'clockFace')
    big = name.startswith('villa') or name.startswith('tree')
    views = [('', (0.45, 0.25, 1)), ('-b', (-0.8, 0.5, -1)), ('-c', (1, 0.2, 0.15)), ('-d', (-0.9, 0.9, 0.7))]
    if name.startswith('villa'):
        views += [('-f', (0, 0.02, 1)), ('-l', (-1, 0.15, 0.3))]
    for tag, d in views:
        dk.shot(os.path.join(folder, f'town-part-{name}{tag}.png'), shown[:], d, width=1200 if big else 800)
    dk.clear(shown)


def lay_garden(shown, parts, name, at, turn, tint=0, wood=0, blind=0, sides=(True, True)):
    """A villa stood in its garden as the game would: tinted, the fence along the street with the gate before its
    steps, a fence down the plot's sides (`sides`: its left one, its right one). Returns the villa's frame."""
    g = META['villas'][name]['garden']
    place = turned(at, turn)
    paint = WOOD_TINTS[wood % 5]
    stand(shown, parts, name, at, turn, paint=VILLA_TINTS[tint % 5], second=BLIND_TINTS[blind % 4])
    for spot in g['sections']:
        stand(shown, parts, 'fencePicket', place(spot['at']), turn + spot['turn'], second=paint)
    stand(shown, parts, 'gatePost', place(g['gate']['at']), turn + g['gate']['turn'], second=paint)
    for x, side, on in ((g['from'][0], -90.0, sides[0]), (g['to'][0], 90.0, sides[1])):
        for i in range(int(g['depth'] // FENCE['length']) if on else 0):
            stand(shown, parts, 'fencePicket', place((x, 0.0, g['fence'] - (i + 0.5) * FENCE['length'])), turn + side, second=paint)
    return place


def lay_lamp(shown, parts, x, z, turn):
    for name in ('lampPost', 'lampGlobe'):
        dk.put(shown, parts[name], (x, 0.0, z), turn)


def lay_road(shown, z0, z1, x0=-60.0, x1=400.0):
    """A roadway along x, a little greyer than the snow beside it, and the snow floor under the scene."""
    b = B()
    b.poly([(x0, 0.01, z0), (x1, 0.01, z0), (x1, 0.01, z1), (x0, 0.01, z1)], S('#d3d7dc'), (0, 1, 0))
    shown.append(dk.bake(b.obj('road')))
    dk.ground(shown)


def pictures_homansbyen(parts, folder):
    """A street of Homansbyen along +x, eight metres wide, 100 m of it: villas in their gardens on both sides
    behind their fences and gates, lindens along the kerbs and big trees in the gardens, the banks open at every
    gate, lamps. From the chase camera, 2.5 m up in the right-hand lane, and from where the villas are seen."""
    shown = []
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, show=shown, **kw)
    half, pavement = 4.0, 2.5
    gates = {-1: [], 1: []}
    for side, turn, names, x in ((-1, 0.0, ('villa', 'villaB', 'villa', 'villaB'), 2.0), (1, 180.0, ('villaB', 'villa', 'villaB', 'villa'), 4.0)):
        for n, name in enumerate(names):
            g = META['villas'][name]['garden']
            last = n == len(names) - 1
            # the plot begins at x: with its left end on the left of the street, with its right end on the right, where the villa is turned round
            at = (x - g['from'][0] if side < 0 else x + g['to'][0], 0.0, side * (half + pavement + g['fence']))
            place = lay_garden(shown, parts, name, at, turn, tint=2 * n + (0 if side < 0 else 1), wood=n + (0 if side < 0 else 2), blind=n,
                               sides=(True, last) if side < 0 else (last, True))
            gx = place(g['gate']['at'])[0]
            gates[side].append((gx - 2.6, gx + 2.6))
            x += g['width']
    lay_banks(shown, parts, 0.0, 102.0, half + 0.35, 0.0, gaps=gates[1], seed=3)
    lay_banks(shown, parts, 0.0, 102.0, -(half + 0.35), 180.0, gaps=gates[-1], seed=4)
    for side in (-1, 1):  # lindens every 7.5 m, none before a gate; each turned its own way
        for k in range(13):
            x = 3.0 + 7.5 * k + (0.0 if side < 0 else 3.75)
            if all(not g0 - 1.0 < x < g1 + 1.0 for g0, g1 in gates[side]):
                stand(shown, parts, 'treeLinden', (x, 0.0, side * (half + 1.3)), 37.0 * k + 20.0 * side)
    for i, (x, z) in enumerate(((5.0, -12.0), (30.5, -17.0), (53.0, -13.0), (78.5, -18.0), (23.0, 12.5), (48.5, 14.0), (71.0, 13.0), (96.5, 15.0))):
        stand(shown, parts, 'treePark', (x, 0.0, z), 61.0 * i)
    for x, side in ((29.0, -1), (55.5, 1), (86.0, -1)):
        lay_lamp(shown, parts, x, side * (half + 1.1), 180.0 if side < 0 else 0.0)
    lay_road(shown, -half, half)
    View('town-homansbyen-chase.png', (-10.0, 2.5, 1.6), (50.0, 4.0, 0.0))
    View('town-homansbyen-chase-b.png', (22.0, 2.5, 1.6), (82.0, 4.0, 0.0))
    View('town-homansbyen-fast.png', (-4.0, 2.5, 1.6), (60.0, 3.5, 0.0), fov=84)
    View('town-homansbyen-left.png', (8.0, 1.7, 2.6), (17.0, 4.6, -14.0))
    View('town-homansbyen-right.png', (22.5, 1.7, -2.6), (14.0, 4.0, 14.0))
    View('town-homansbyen-villab.png', (32.0, 1.7, 2.6), (41.0, 4.2, -13.0))
    View('town-homansbyen-villa-right.png', (47.0, 1.7, -2.6), (38.5, 4.6, 14.0))
    View('town-homansbyen-gate.png', (17.4, 1.6, -0.6), (19.6, 2.4, -13.5), fov=50)
    View('town-homansbyen-above.png', (-14.0, 24.0, -1.0), (55.0, 2.0, 0.5), fov=50)
    View('town-homansbyen-back.png', (70.0, 2.5, -1.6), (10.0, 4.0, 0.0))
    dk.clear(shown)


def pictures_avenue(parts, folder):
    """An avenue along +x, twelve metres wide: lindens every nine metres on both kerbs with the banks between
    them, houses on the left, a park with its big trees on the right."""
    shown = []
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, show=shown, **kw)
    half, pavement, length = 6.0, 4.0, 126.0
    x = 0.0
    for n, name in enumerate(('frontB', 'frontE', 'frontA', 'frontD', 'frontC', 'frontFunkB', 'frontA')):
        w = META['fronts'][name]['width']
        lay_front(shown, parts, name, (x + w / 2, 0.0, -(half + pavement)), 0.0, n + 1, blind=n, flags=False)
        x += w
    for k in range(14):  # each turned its own way, so that no two look the same
        for side in (-1, 1):
            stand(shown, parts, 'treeLinden', (4.5 + 9.0 * k, 0.0, side * (half + 1.3)), 47.0 * k + (0.0 if side < 0 else 113.0))
    lay_banks(shown, parts, 0.0, length, half + 0.35, 0.0, seed=5)
    lay_banks(shown, parts, 0.0, length, -(half + 0.35), 180.0, gaps=((69.0, 73.5),), seed=6)
    for i, (x, z) in enumerate(((8.0, 22.0), (24.0, 31.0), (33.0, 17.0), (52.0, 26.0), (61.0, 40.0), (74.0, 19.0), (90.0, 30.0), (104.0, 21.0), (118.0, 36.0),
                                (43.0, 44.0), (15.0, 46.0), (96.0, 48.0))):
        stand(shown, parts, 'treePark', (x, 0.0, z), 61.0 * i)
    for k in range(5):
        lay_lamp(shown, parts, 9.0 + 27.0 * k, -(half + 1.1), 180.0)
    lay_road(shown, -half, half)
    View('town-avenue-chase.png', (-10.0, 2.5, 3.0), (60.0, 4.5, 0.0))
    View('town-avenue-chase-b.png', (30.0, 2.5, 3.0), (100.0, 4.5, 0.0))
    View('town-avenue-fast.png', (-2.0, 2.5, 3.0), (70.0, 4.0, 0.0), fov=84)
    View('town-avenue-tree.png', (9.0, 1.7, -0.5), (13.5, 3.4, -7.3))
    View('town-avenue-park.png', (38.0, 1.7, -3.5), (52.0, 5.5, 26.0))
    View('town-avenue-above.png', (-14.0, 26.0, -2.0), (60.0, 2.0, 2.0), fov=50)
    dk.clear(shown)


def pictures_dressed(parts, folder):
    """The street of the street kit again, with what stands in a street in it: the kiosk, the telephone box, the
    post box and the sand box on the left pavement, the tram stop on the right kerb, a clock on a front of each
    side."""
    shown = []
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, show=shown, **kw)
    street(shown, parts)
    zf, kerb = 8.5, 5.0  # the fronts' line and the kerb in street(): a roadway of 10 m, pavements of 3.5
    stand(shown, parts, 'kiosk', (24.0, 0.0, -7.15))
    stand(shown, parts, 'phoneBox', (11.0, 0.0, -6.85))
    stand(shown, parts, 'postBox', (2.8, POSTBOX['hang'], -zf + 0.07))
    stand(shown, parts, 'sandBox', (6.2, 0.0, -zf + 0.42))
    stand(shown, parts, 'tramStop', (30.0, 0.0, kerb + 1.2))
    clocks = []  # on frontFunkA, the second on the left (its middle at x = 25), and on frontD, the first on the right, turned round (x = 9)
    for name, at, turn in (('frontFunkA', (25.0, 0.0, -zf), 0.0), ('frontD', (9.0, 0.0, zf), 180.0)):
        spot = META['fronts'][name]['clock']
        clocks.append(turned(at, turn)(spot['at']))
        for part in ('clockBracket', 'clockFace'):
            stand(shown, parts, part, clocks[-1], turn + spot['turn'])
    View('town-dressed-chase.png', (-6.0, 2.5, 2.2), (60.0, 5.0, 0.0))
    View('town-dressed-chase-b.png', (8.0, 2.5, 2.2), (70.0, 4.0, 0.0))
    View('town-dressed-left.png', (15.0, 1.7, 0.5), (6.0, 1.3, -8.5))
    View('town-dressed-pavement.png', (-2.5, 1.6, -7.1), (20.0, 1.5, -7.4))
    View('town-dressed-kiosk.png', (17.5, 1.7, -1.5), (24.0, 1.8, -7.2))
    View('town-dressed-stop.png', (23.0, 1.7, 0.5), (30.6, 1.4, 6.6))
    View('town-dressed-clock.png', (22.0, 1.7, -2.0), clocks[0], fov=40)
    View('town-dressed-clock-b.png', (20.0, 1.7, 1.0), clocks[1], fov=40)
    View('town-dressed-above.png', (-10.0, 18.0, 0.0), (30.0, 1.0, 0.0), fov=50)
    dk.clear(shown)


def pictures_yard(parts, folder):
    """The yard behind frontD's gateway, 18 m by 16 between the backs of four houses: the winter's wood stacked
    against two walls, the washing frozen on its line, the snow that was shovelled into a corner. From the street
    through the gateway, as the car comes by, from inside and from above."""
    shown = []
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, show=shown, **kw)
    lay_front(shown, parts, 'frontD', (0.0, 0.0, 0.0), 0.0, 3, blind=1, shops=('shopB',), wood=2)
    lay_front(shown, parts, 'frontA', (-17.0, 0.0, 0.0), 0.0, 0, blind=0, shops=('shopA', 'shopC'), wood=0)
    lay_front(shown, parts, 'frontC', (16.0, 0.0, 0.0), 0.0, 2, blind=2, shops=('shopA',), wood=3)
    lay_front(shown, parts, 'frontB', (0.0, 0.0, -38.0), 180.0, 1, blind=3, flags=False)  # the yard's far side, and its two ends: their backs to it
    lay_front(shown, parts, 'frontA', (-20.0, 0.0, -19.0), -90.0, 4, blind=2, flags=False)
    lay_front(shown, parts, 'frontA', (20.0, 0.0, -19.0), 90.0, 0, blind=1, flags=False)
    stand(shown, parts, 'yardWoodpile', (4.3, 0.0, -26.62))
    stand(shown, parts, 'yardWoodpile', (-8.62, 0.0, -20.0), 90.0)
    stand(shown, parts, 'washLine', (2.6, 0.0, -19.5))
    dk.put(shown, parts['snowHeap'], (-5.2, 0.0, -24.0), 30.0)
    lay_banks(shown, parts, -25.0, 23.0, 3.5 + 0.35, 180.0, gaps=((2.0, 6.8),), seed=7)
    lay_road(shown, 3.5, 13.5)
    View('town-yard-through.png', (4.35, 1.6, 9.5), (4.35, 1.2, -20.0), fov=42)
    View('town-yard-chase.png', (-14.0, 2.5, 6.0), (30.0, 3.0, 5.0))
    View('town-yard-passing.png', (1.5, 2.0, 6.5), (5.5, 1.3, -12.0))
    View('town-yard-inside.png', (-6.5, 1.7, -13.0), (3.0, 1.0, -23.0))
    View('town-yard-inside-b.png', (7.6, 1.7, -25.6), (-1.0, 1.3, -16.0))
    View('town-yard-above.png', (0.0, 46.0, -15.0), (0.0, 0.0, -19.2), fov=50)
    dk.clear(shown)


def check_pictures(parts, folder):
    Pic = lambda file, objs, d, **kw: dk.shot(os.path.join(folder, file), objs, d, **kw)
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, **kw)
    shown = []
    for n, name in enumerate(parts):
        if name in NEW_PARTS:  # they come after the street kit, and have pictures of their own below
            continue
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
    for name in NEW_PARTS:
        pictures_part(parts, folder, name)
    pictures_homansbyen(parts, folder)
    pictures_avenue(parts, folder)
    pictures_dressed(parts, folder)
    pictures_yard(parts, folder)
