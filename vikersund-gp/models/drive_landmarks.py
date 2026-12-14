# The drive to Bislett, Oslo 1952 (vikersund-gp/DRIVE.md, section 10.2): the landmarks, for mods/drive-world.js.
# Writes drive-landmarks.vgm. What each part is, its frame, the meta's fields, the photographs it was built from and
# every number that differs from the plan are in DRIVE-LANDMARKS.md, beside this file.
#
# A landmark's frame is a front's (drive_town.py): the origin at the middle of its foot on the pavement's back line;
# it faces +z (the street); x runs along the street, to the right of someone who stands in the street and looks at
# it; it has its depth, its roof, both its ends and its back, so that no hole shows from the car or from a camera
# 6 m up. The statue, the terrace and the ring say what their own origins are. Plaster is `paint` in a light shade
# (the game's tint is the colour: the Palace's pale yellow, the University's pale grey); brick, stone, glass,
# woodwork, iron, bronze and snow are `solid`. Snow lies on every ledge, sill, cornice, roof, step and statue.
#
# Nothing on a wall is cut into it: a surround lies 7 cm proud of the wall and its panes 6 cm proud of that (a
# landmark is seen from farther off than a house front, so a little more than the town's). The only real openings
# are the Palace's arcade, the University's porch and the brewery's gateway.
#
#   lmPalace, lmPalaceTerrace, lmStatue, lmUniversity, lmUniversityWing, lmClockFace, lmTheatre, lmGallery,
#   lmHospital, lmBrewery, lmSquareRing

import math
import os
import bpy
from mathutils import Vector
import vgpm
import drive_kit as dk
from drive_kit import B, S, P, wob
from drive_town import qz, qy, qx, lip, turned, SNOW, LIP, IRON, SLATE, GLASS, LIT, SHADOW, SOFFIT

# The plan's rows (10.2) are the ceilings. The Palace's row is spent on two parts: the Palace, and the terrace with
# the steps that the row asks for, which the photographs show round the statue and not at the Palace's foot. The
# ring's row was raised from 420 to 600 when its two ends became fronts onto the streets that leave the place.
BUDGET = {
    'lmPalace': 1140, 'lmPalaceTerrace': 160, 'lmStatue': 360, 'lmUniversity': 900, 'lmUniversityWing': 300, 'lmClockFace': 4,
    'lmTheatre': 800, 'lmGallery': 520, 'lmHospital': 480, 'lmBrewery': 700, 'lmSquareRing': 600,
}

E1, E2 = 0.07, 0.13  # a surround and its panes: how far each stands proud of the wall

# what the game tints the plaster with (the check pictures use these; the game's own are in mods/drive-world.js)
TINTS = {'lmPalace': '#ecd29a', 'lmUniversity': '#d2cfc6', 'lmUniversityWing': '#d2cfc6', 'lmHospital': '#ddd3bd', 'lmSquareRing': '#c4a468'}

CURTAIN = S('#b3b5b1')  # a white curtain drawn behind the glass
GRANITE = S('#8a8781', 'wall')
GRANITE_L = S('#a29e96')
CAST = S('#2b3a33')  # cast iron, painted dark green
GLOBE = S('#ebe6d4')


# ---------- building ----------

class LB(B):
    """drive_kit's builder, and a mirror across the part's middle: `mirror_x(fn)` builds fn(b) as written and
    again with x turned, faces and all. (`cone` judges its faces where they end up, so it is not used here.)"""

    def __init__(self):
        super().__init__()
        self.turned_over = False

    def face(self, idx, m):
        idx = tuple(idx)
        super().face(idx[::-1] if self.turned_over else idx, m)

    def mirror_x(self, fn):
        Part.both_sides([self], lambda: fn(self))


class Part:
    """A landmark is built as two pieces that are joined: `b`, what is flat (every edge stays hard), and `r`, what
    is round (a column, an arch's soffit, a dome, a horse: smooth across its edges)."""

    def __init__(self):
        self.b, self.r = LB(), LB()

    @staticmethod
    def both_sides(pieces, fn):
        fn()
        saved = [(piece, piece.move) for piece in pieces]
        over = lambda p: (-p[0], p[1], p[2])
        for piece, before in saved:
            piece.move = (lambda p, f=before: f(over(p))) if before else over
            piece.turned_over = not piece.turned_over
        fn()
        for piece, before in saved:
            piece.move = before
            piece.turned_over = not piece.turned_over

    def mirror_x(self, fn):
        """fn(b, r) as written, and again with x turned."""
        Part.both_sides([self.b, self.r], lambda: fn(self.b, self.r))

    def moved(self, fn, move):
        """fn(b, r) with both pieces stood somewhere else."""
        saved = [(piece, piece.move) for piece in (self.b, self.r)]
        for piece, before in saved:
            piece.move = (lambda p, f=before: f(move(p))) if before else move
        fn(self.b, self.r)
        for piece, before in saved:
            piece.move = before

    def faced(self, origin, turn, fn):
        """fn(b, r) in a wall's own frame: there the wall looks along +z; it stands at `origin`, turned `turn`
        degrees (three.js's rotation.y: 90 looks along +x, -90 along -x, 180 along -z)."""
        self.moved(fn, turned(origin, turn))

    def obj(self, name):
        objs = [piece.obj(name, sharp=sharp) for piece, sharp in ((self.b, 30.0), (self.r, 80.0)) if piece.faces]
        return dk.joined(objs, name) if len(objs) > 1 else objs[0]


def strip(b, x0, x1, prof, mats, z=0.0):
    """A moulding along x through a profile of (out, y) points, from its foot upwards; it looks out along +z."""
    for i in range(len(prof) - 1):
        (za, ya), (zb, yb) = prof[i], prof[i + 1]
        m = mats[i] if isinstance(mats, (list, tuple)) else mats
        if m is not None:
            b.poly([(x0, ya, z + za), (x1, ya, z + za), (x1, yb, z + zb), (x0, yb, z + zb)], m, (0, za - zb, yb - ya))


def block(b, x0, x1, y0, y1, z0, z1, m, top=None, bottom=None, skip='', taper=0.0):
    """A box's walls (without those named in `skip`: f the one that looks along +z, k its back, l at x0, r at x1),
    a top and a soffit where a material is given. `taper`: how far each wall leans in at the top."""
    t = taper
    if 'f' not in skip:
        b.poly([(x0, y0, z1), (x1, y0, z1), (x1 - t, y1, z1 - t), (x0 + t, y1, z1 - t)], m, (0, 0, 1))
    if 'k' not in skip:
        b.poly([(x0, y0, z0), (x1, y0, z0), (x1 - t, y1, z0 + t), (x0 + t, y1, z0 + t)], m, (0, 0, -1))
    if 'l' not in skip:
        b.poly([(x0, y0, z0), (x0, y0, z1), (x0 + t, y1, z1 - t), (x0 + t, y1, z0 + t)], m, (-1, 0, 0))
    if 'r' not in skip:
        b.poly([(x1, y0, z0), (x1, y0, z1), (x1 - t, y1, z1 - t), (x1 - t, y1, z0 + t)], m, (1, 0, 0))
    if top is not None:
        b.poly([(x0 + t, y1, z0 + t), (x1 - t, y1, z0 + t), (x1 - t, y1, z1 - t), (x0 + t, y1, z1 - t)], top, (0, 1, 0))
    if bottom is not None:
        b.poly([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], bottom, (0, -1, 0))


def spike(b, ring, tip, m):
    """Close a ring of points with a point: every face looks away from the ring's middle."""
    mid = sum((Vector(q) for q in ring), Vector()) / len(ring)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        b.poly([p, tip, q], m, (Vector(p) + Vector(q) + Vector(tip)) / 3 - mid)


def arch_line(cx, ys, r, n):
    """A round arch's points (x, y) from its left springing over the crown to its right one."""
    return [(cx - r * math.cos(math.pi * k / n), ys + r * math.sin(math.pi * k / n)) for k in range(n + 1)]


def arcade(b, x0, x1, top, cx, r, ys, n, z, m, y0=0.0):
    """A wall from x0 to x1 with one round-arched opening in it that reaches the ground."""
    pts = [(x0, y0), (cx - r, y0)] + arch_line(cx, ys, r, n) + [(cx + r, y0), (x1, y0), (x1, top), (x0, top)]
    b.poly([(x, y, z) for x, y in pts], m, (0, 0, 1))


def reveal(r_, cx, r, ys, n, z0, z1, m, y0=0.0):
    """The inside of an arched opening through a wall from z0 back to z1: both jambs and the soffit, one sheet."""
    line = [(cx - r, y0)] + arch_line(cx, ys, r, n) + [(cx + r, y0)]
    r_.sheet([[(x, y, z0) for x, y in line], [(x, y, z1) for x, y in line]], m, lambda mid: (cx - mid.x, min(ys - mid.y, 0.0), 0.0))


def arched(b, x, y, w, h, z, m, n=4):
    """A round-headed pane: its sill at y, its crown at y + h."""
    r = w / 2
    b.poly([(x - r, y, z), (x + r, y, z)] + [(px, py, z) for px, py in arch_line(x, y + h - r, r, n)[::-1]], m, (0, 0, 1))


def pane(k, lit=0.06, drawn=0.1):
    """What a window shows: dark glass in five shades, a lamp behind one in sixteen, a white curtain behind one in ten."""
    if abs(wob(k, 3.1)) < lit:
        return LIT
    if abs(wob(k, 5.3)) < drawn:
        return CURTAIN
    return GLASS[int(abs(wob(k, 1.7)) * 4.999) % 5]


def window(b, x, y, w, h, k, z=0.0, sur=0.0, frame=None, hood=0.0, sill=False, head=0.0, m=None):
    """A window, its glass from y to y + h: a surround `sur` wide round it (and `head` more over it), a flat hood
    with snow on it `hood` above the surround, snow on the sill."""
    if sur:
        qz(b, x - w / 2 - sur, y - 0.6 * sur, x + w / 2 + sur, y + h + sur + head, z + E1, frame)
    qz(b, x - w / 2, y, x + w / 2, y + h, z + E2, m or pane(k))
    if hood:
        qz(b, x - w / 2 - sur - 0.16, y + h + sur + head + hood, x + w / 2 + sur + 0.16, y + h + sur + head + hood + 0.2, z + 0.26, LIP)
    if sill:
        lip(b, x - w / 2 - sur, x + w / 2 + sur, y - 0.6 * sur, z + E2 + 0.05)


def lantern(b, x, y, z, r=0.17, h=0.42, cap=None):
    """A lantern: glass that narrows downwards to a point at (x, y, z), and a cap of snow where it stands in the open."""
    ring = [(x + r * math.cos(2 * math.pi * k / 3 + 0.5), y + h, z + r * math.sin(2 * math.pi * k / 3 + 0.5)) for k in range(3)]
    spike(b, ring, (x, y, z), GLOBE)
    if cap:
        spike(b, [(x + 1.25 * (px - x), py, z + 1.25 * (pz - z)) for px, py, pz in ring], (x, y + h + cap, z), SNOW)


def candelabrum(b, r_, x, z, y=0.0, across=True):
    """A cast-iron lamp standard of the Palace square: a post, two lanterns on arms and one on top, snow on each."""
    r_.tube([(x, y, z), (x, y + 4.5, z)], [0.16, 0.05], 3, CAST)
    ax, az = (0.74, 0.0) if across else (0.0, 0.74)
    for s in (1, -1):  # the arms: an iron scroll, seen from both sides
        arm = [(x - ax, y + 3.76, z - az), (x + ax, y + 3.76, z + az), (x + ax, y + 3.85, z + az), (x - ax, y + 3.85, z - az)]
        b.poly(arm, CAST, (s * az, 0, s * ax))
    for lx, ly, lz in ((x - ax, y + 3.85, z - az), (x + ax, y + 3.85, z + az), (x, y + 4.5, z)):
        lantern(b, lx, ly, lz, cap=0.22)


def outline(pts):
    """A collision outline for the meta: (x, z) corners in the part's frame."""
    return [[round(x, 2) + 0.0, round(z, 2) + 0.0] for x, z in pts]


def box_outline(x0, x1, z0, z1):
    return outline([(x0, z1), (x1, z1), (x1, z0), (x0, z0)])


def at3(p):
    return [round(v, 2) + 0.0 for v in p]


# ---------- the Royal Palace ----------

PAL_WALL = P('#f4f4f4', 'wall')  # the yellow plaster: the tint is the game's
PAL_FRIEZE = P('#ececec')
PAL_GREY = S('#b9b5ab', 'wall')  # the ground floor: grey plaster in bands
PAL_JOINT = S('#9a968c')
PAL_PLINTH = S('#8d8881', 'wall')
PAL_TRIM = S('#dedbd3')  # cornices, surrounds, the columns' order: grey-white
PAL_TRIM_S = S('#b6b3ab')
PAL_BASE = S('#d2cfc7')  # the arcade under the columns
PAL_BASE_S = S('#b0ada5')
PAL_INNER = S('#a7a399')  # inside the arcade, out of the light
PAL_ROOM = S('#7f7a71')
PAL_PIER = S('#959188')
PAL_DOOR = S('#1b2029')
COLUMN = S('#e9e6de')
CREST = S('#8f97a0')  # the iron cresting on the parapet, seen against the sky with snow in it
SENTRY = S('#d8d5cb')
STAFF = S('#e6e3da')
GILT = S('#c9a04a')
RAIL = S('#5d646c')

PALACE = {
    'half': 50.0, 'depth': 18.0, 'pavilion': 0.8, 'junction': 35.1,
    'axes': {'middle': [0.0, 4.5, 8.9], 'stretch': [13.85, 18.6, 23.2, 27.85, 32.55], 'pavilion': [38.1, 42.4, 47.0]},
    'base': {'half': 12.85, 'front': 6.4, 'wall': 1.1, 'top': 8.7}, 'arch': {'half': 1.6, 'springing': 4.3, 'crown': 5.9},
    'arches': [-9.2, -4.6, 0.0, 4.6, 9.2], 'columns': [-11.5, -6.9, -2.3, 2.3, 6.9, 11.5], 'column_z': 5.55,
    'cornice': 21.0, 'parapet': 22.3, 'apex': 26.05, 'staff': (0.0, 34.3, -3.0),
    'sentries': [(-11.2, 0.0, 8.6), (11.2, 0.0, 8.6)], 'lamps': [(-6.9, 0.0, 9.4), (6.9, 0.0, 9.4)],
}


def palace_wall(b, x0, x1, z, c0, c1, p0=None, rich=True):
    """One stretch of the Palace's wall from the ground to the parapet, without its windows: the grey ground floor
    on its plinth, the belt, the sill course, the band under the mezzanine, the cornice from c0 to c1, the parapet."""
    qz(b, x0, 0.0, x1, 6.75, z, PAL_GREY)
    qz(b, x0, 6.75, x1, 20.0, z, PAL_WALL)
    qz(b, x0, 0.0, x1, 1.3, z + 0.1, PAL_PLINTH)
    qz(b, x0, 7.95, x1, 8.12, z + 0.2, PAL_TRIM)
    qz(b, x0, 18.5, x1, 19.1, z + 0.15, PAL_TRIM)
    if rich:
        for y in (1.95, 5.6):
            qz(b, x0, y - 0.045, x1, y + 0.045, z + 0.03, PAL_JOINT)
        qz(b, x0, 6.75, x1, 7.1, z + 0.12, PAL_TRIM)
        lip(b, x0, x1, 8.12, z + 0.2)
        lip(b, x0, x1, 19.1, z + 0.15)
    strip(b, c0, c1, [(0.0, 20.0), (0.9, 20.5), (0.9, 20.95)], [PAL_TRIM_S, PAL_TRIM], z)
    qz(b, c0, 20.93, c1, 21.13, z + 0.92, LIP)
    b.poly([(c0, 21.13, z + 0.92), (c1, 21.13, z + 0.92), (c1, 21.15, z - 0.1), (c0, 21.15, z - 0.1)], SNOW, (0, 1, 0))
    qz(b, x0 if p0 is None else p0, 21.0, x1, 22.3, z - 0.1, PAL_WALL)


def palace_windows(b, axes, z, seed, ground):
    """The windows on a run of axes: the ground floor's ('arch' or 'rect'), the first floor's under their hoods,
    the second floor's, the mezzanine's pairs."""
    for a, x in enumerate(axes):
        k = seed + 7.0 * a
        if ground == 'arch':
            arched(b, x, 2.3, 1.35, 2.75, z + E1, pane(k + 0.3, lit=0.08))
        else:
            window(b, x, 2.3, 1.36, 2.75, k + 0.3, z, sur=0.32, frame=PAL_TRIM)
        window(b, x, 8.2, 1.4, 2.9, k + 1.3, z, sur=0.36, frame=PAL_TRIM, hood=0.16)
        window(b, x, 14.4, 1.4, 2.65, k + 2.3, z, sur=0.36, frame=PAL_TRIM)
        qz(b, x - 0.62, 19.3, x - 0.1, 19.78, z + E1, pane(k + 3.3, drawn=0.0))
        qz(b, x + 0.1, 19.3, x + 0.62, 19.78, z + E1, pane(k + 4.3, drawn=0.0))


def build_palace():
    """The Royal Palace from Slottsplassen: a hundred metres of pale yellow plaster over a grey ground floor,
    twenty-one windows long; in the middle six columns under a pediment, on an arcade that carriages drive
    through to the main door; the flagstaff bare (the King is away)."""
    part = Part()
    b, r = part.b, part.r
    half, depth, pav, jx = PALACE['half'], PALACE['depth'], PALACE['pavilion'], PALACE['junction']
    bx, bz, th, btop = PALACE['base']['half'], PALACE['base']['front'], PALACE['base']['wall'], PALACE['base']['top']
    ar, ys = PALACE['arch']['half'], PALACE['arch']['springing']
    cz = PALACE['column_z']
    ex, ez = 12.1, 6.15  # the entablature's corner
    apex = PALACE['apex']

    def wings(b):
        palace_wall(b, bx, jx, 0.0, ex, jx, p0=ex)  # the stretch between the portico and the pavilion
        palace_wall(b, jx, half, pav, jx, half + 0.9)  # the pavilion, standing a little forward
        qx(b, jx, 0.0, 0.0, 6.75, pav, PAL_GREY, right=False)  # its return
        qx(b, jx, 6.75, 0.0, 22.3, pav, PAL_WALL, right=False)
        b.poly([(jx, 20.0, 0.9), (jx, 20.5, pav + 0.9), (jx, 21.13, pav + 0.92), (jx, 21.13, 0.9)], PAL_TRIM, (-1, 0, 0))
        qz(b, ex, 22.3, jx, 22.95, -0.14, CREST)
        qz(b, jx + 2.1, 22.3, half - 2.1, 22.95, pav - 0.14, CREST)
        for x0, x1, skip in ((jx, jx + 2.1, 'kr'), (half - 2.1, half, 'kl')):  # the blocks at the pavilion's corners
            block(b, x0, x1, 22.3, 23.35, pav - 1.3, pav - 0.1, PAL_WALL, top=SNOW, skip=skip)
        qy(b, jx, -0.1, half, pav - 0.1, 22.3, SNOW)

        def end(b):  # the end: four windows deep, a plainer wall
            ln = (depth + pav) / 2
            palace_wall(b, -ln, ln, 0.0, -ln - 0.9, ln, rich=False)
            for a, x in enumerate((-6.75, -2.25, 2.25, 6.75)):
                for n, (y, h) in enumerate(((2.3, 2.75), (8.2, 2.9), (14.4, 2.65))):
                    qz(b, x - 0.7, y, x + 0.7, y + h, E1, pane(300.0 + 5 * a + n, lit=0.0))
        b.moved(end, turned((half, 0.0, (pav - depth) / 2), 90.0))

    b.mirror_x(wings)
    for s in (1, -1):
        palace_windows(b, [s * x for x in PALACE['axes']['stretch']], 0.0, 40.0 + 30 * s, 'arch')
        palace_windows(b, [s * x for x in PALACE['axes']['pavilion']], pav, 140.0 + 30 * s, 'rect')
    # the back, and the roof under its snow
    b.poly([(-half, 0.0, -depth), (half, 0.0, -depth), (half, 6.75, -depth), (-half, 6.75, -depth)], PAL_GREY, (0, 0, -1))
    b.poly([(-half, 6.75, -depth), (half, 6.75, -depth), (half, 22.3, -depth), (-half, 22.3, -depth)], PAL_WALL, (0, 0, -1))
    qy(b, -half, -depth, half, -0.1, 22.3, SNOW)

    # ----- the middle: the wall behind the columns, and the arcade's room under them -----
    qz(b, -bx, 0.0, bx, 6.9, 0.0, PAL_INNER)
    qz(b, -bx, btop, bx, 20.0, 0.0, PAL_WALL)
    mids = [s * x for x in PALACE['axes']['middle'][1:] for s in (-1, 1)] + [0.0]
    for a, x in enumerate(mids):
        window(b, x, 8.75, 1.4, 2.35, 210.0 + 3 * a, 0.0, sur=0.36, frame=PAL_TRIM)  # the doors to the balcony
        window(b, x, 14.4, 1.4, 2.65, 230.0 + 3 * a, 0.0, sur=0.36, frame=PAL_TRIM)
        if x:
            qz(b, x - 0.65, 1.5, x + 0.65, 4.6, E1, GLASS[a % 4])
    qz(b, -1.75, 0.0, 1.75, 5.5, E1, PAL_TRIM)  # the main door: iron and glass under a round head
    arched(b, 0.0, 0.08, 2.6, 5.0, E2, PAL_DOOR)
    qz(b, -1.3, 3.3, 1.3, 3.42, E2 + 0.05, GILT)
    qy(b, -(bx - th), 0.0, bx - th, bz - th, 6.9, PAL_ROOM, up=False)  # the room's ceiling
    # the arcade: five arches to the front and one at each end, open, with their depth
    edges = [-bx, -6.9, -2.3, 2.3, 6.9, bx]
    for i, cx in enumerate(PALACE['arches']):
        arcade(b, edges[i], edges[i + 1], 7.8, cx, ar, ys, 6, bz, PAL_BASE)
        reveal(r, cx, ar, ys, 6, bz, bz - th, PAL_BASE_S)
        lantern(b, cx, 4.1, bz - 0.55, r=0.2, h=0.62)  # a lantern hangs in each
    for x0, x1 in ((-bx + th, -10.8), (-7.6, -6.2), (-3.0, -1.6), (1.6, 3.0), (6.2, 7.6), (10.8, bx - th)):
        b.poly([(x0, 0.0, bz - th), (x1, 0.0, bz - th), (x1, ys, bz - th), (x0, ys, bz - th)], PAL_PIER, (0, 0, -1))  # the piers' backs

    def base_end(b, r):
        arcade(b, -bz / 2, bz / 2, 7.8, 0.0, ar, ys, 4, 0.0, PAL_BASE)
        reveal(r, 0.0, ar, ys, 4, 0.0, -th, PAL_BASE_S)
        strip(b, -bz / 2 - 0.35, bz / 2, [(0.0, 7.8), (0.35, 8.1), (0.35, btop)], [PAL_TRIM_S, PAL_TRIM])
        qz(b, -bz / 2 - 0.37, btop - 0.02, bz / 2, btop + 0.15, 0.37, LIP)
        b.poly([(ar, 0.0, -th), (bz / 2, 0.0, -th), (bz / 2, ys, -th), (ar, ys, -th)], PAL_PIER, (0, 0, -1))
    part.mirror_x(lambda b, r: part.faced((bx, 0.0, bz / 2), 90.0, base_end))
    strip(b, -bx - 0.35, bx + 0.35, [(0.0, 7.8), (0.35, 8.1), (0.35, btop)], [PAL_TRIM_S, PAL_TRIM], bz)
    qz(b, -bx - 0.37, btop - 0.02, bx + 0.37, btop + 0.15, bz + 0.37, LIP)
    qy(b, -bx - 0.35, 0.0, bx + 0.35, bz + 0.35, btop + 0.03, SNOW)  # the balcony's floor
    qz(b, -ex, btop, ex, btop + 0.8, cz, RAIL)  # its railing, between the columns

    # ----- the columns, their order and the pediment -----
    for x in PALACE['columns']:
        r.stack([(x, btop, cz, 0.62, 0.62), (x, 19.25, cz, 0.53, 0.53)], 6, COLUMN)
        block(b, x - 0.78, x + 0.78, 19.2, 19.7, cz - 0.66, cz + 0.66, PAL_TRIM)
    for s in (1, -1):  # an anta on the wall behind each end column
        qz(b, s * 11.5 - 0.6, btop, s * 11.5 + 0.6, 19.7, E1, PAL_TRIM)
    qz(b, -ex, 19.7, ex, 20.85, ez, PAL_TRIM)  # the architrave, and the yellow frieze
    qz(b, -ex, 20.85, ex, 21.75, ez, PAL_FRIEZE)
    qy(b, -ex, 0.0, ex, ez, 19.7, PAL_TRIM_S, up=False)
    strip(b, -ex - 0.7, ex + 0.7, [(0.0, 21.75), (0.7, 21.95), (0.7, 22.15)], [PAL_TRIM_S, PAL_TRIM], ez)
    qz(b, -ex - 0.72, 22.13, ex + 0.72, 22.3, ez + 0.72, LIP)

    def order_end(b, r):
        qz(b, -ez / 2, 19.7, ez / 2, 21.75, 0.0, PAL_TRIM)
        strip(b, -ez / 2 - 0.7, ez / 2, [(0.0, 21.75), (0.7, 21.95), (0.7, 22.15)], [PAL_TRIM_S, PAL_TRIM])
        qz(b, -ez / 2 - 0.72, 22.13, ez / 2, 22.3, 0.72, LIP)
        qz(b, -ez / 2 + 0.6, btop, ez / 2 - 0.2, btop + 0.8, -0.1, RAIL)
    part.mirror_x(lambda b, r: part.faced((ex, 0.0, ez / 2), 90.0, order_end))
    ox, zf = ex + 0.7, ez + 0.7  # the pediment: a plain yellow field in a raking cornice
    rise = (apex - 22.15) / ox
    inner = ox - 0.5 / rise
    b.poly([(-ex, 22.15, ez), (ex, 22.15, ez), (0.0, 22.15 + (apex - 22.15) * ex / ox - 0.05, ez)], PAL_WALL, (0, 0, 1))
    roof_back = -9.0
    for s in (1, -1):
        b.poly([(s * ox, 22.15, zf), (0.0, apex, zf), (0.0, apex - 0.5, zf), (s * inner, 22.15, zf)], PAL_TRIM, (0, 0, 1))
        b.poly([(s * inner, 22.15, zf), (0.0, apex - 0.5, zf), (0.0, apex - 0.5, ez), (s * inner, 22.15, ez)], PAL_TRIM_S, (0, -1, 0))
        b.poly([(s * (ox + 0.05), 22.13, zf + 0.02), (0.0, apex - 0.02, zf + 0.02), (0.0, apex + 0.16, zf + 0.02), (s * (ox + 0.05), 22.31, zf + 0.02)], LIP, (0, 0, 1))
        b.poly([(s * ox, 22.25, zf + 0.02), (0.0, apex + 0.1, zf + 0.02), (0.0, apex + 0.1, roof_back), (s * ox, 22.25, roof_back)], SNOW, (s * 0.3, 1, 0))
    b.poly([(-ox, 22.25, roof_back), (ox, 22.25, roof_back), (0.0, apex + 0.1, roof_back)], PAL_WALL, (0, 0, -1))
    tri = lambda x, y, z, w: [(x - w, y, z + 0.5 * w), (x + w, y, z + 0.5 * w), (x, y, z - w)]
    spike(b, tri(0.0, apex + 0.1, zf - 0.35, 0.45), (0.0, apex + 1.45, zf - 0.35), PAL_TRIM)  # the acroteria
    for s in (1, -1):
        spike(b, tri(s * (ox - 0.4), 22.25, zf - 0.35, 0.33), (s * (ox - 0.4), 23.1, zf - 0.35), PAL_TRIM)
    sx, sy, sz = PALACE['staff']
    r.tube([(sx, apex - 0.6, sz), (sx, sy - 0.12, sz)], [0.1, 0.055], 3, STAFF)
    spike(b, tri(sx, sy - 0.12, sz, 0.1), (sx, sy, sz), GILT)

    # ----- before the arcade: the Guard's two sentry boxes, two lamp standards -----
    for x, y, z in PALACE['sentries']:
        block(b, x - 0.62, x + 0.62, 0.0, 2.45, z - 0.62, z + 0.62, SENTRY)
        spike(b, [(x - 0.75, 2.45, z - 0.75), (x + 0.75, 2.45, z - 0.75), (x + 0.75, 2.45, z + 0.75), (x - 0.75, 2.45, z + 0.75)], (x, 3.2, z), SNOW)
        qz(b, x - 0.36, 0.05, x + 0.36, 2.0, z + 0.62 + 0.04, SHADOW)
    for x, y, z in PALACE['lamps']:
        candelabrum(b, r, x, z)

    meta = {
        'width': 2 * half, 'depth': depth, 'front': round(bz + 0.72 + 0.7, 2), 'height': apex, 'top': PALACE['staff'][1],
        'cornice': PALACE['cornice'], 'parapet': PALACE['parapet'],
        'outline': outline([(-half, pav), (-jx, pav), (-jx, 0.0), (-bx, 0.0), (-bx, bz), (bx, bz), (bx, 0.0), (jx, 0.0), (jx, pav), (half, pav), (half, -depth), (-half, -depth)]),
        # the arcade under the columns is open: a car passes through an end arch, under cover, and out of the other
        'arcade': {'from': [-bx, 0.0], 'to': [bx, bz], 'wall': th, 'top': btop, 'room': 6.9,
                   'arches': [{'at': [cx, 0.0, bz], 'turn': 0.0} for cx in PALACE['arches']] + [{'at': [s * bx, 0.0, bz / 2], 'turn': 90.0 * s} for s in (1, -1)],
                   'arch': {'width': 2 * ar, 'springing': ys, 'crown': PALACE['arch']['crown']}},
        'columns': {'x': PALACE['columns'], 'z': cz, 'foot': btop, 'top': 19.7, 'radius': 0.62},
        # there are no steps at the Palace (DRIVE-LANDMARKS.md): the Princess starts at the main door inside the
        # arcade and walks out through the middle arch; the car waits on the apron before it, its right side to her
        'door': {'at': [0.0, 0.0, 0.2], 'width': 2.6, 'height': 5.0},
        'steps': {'treads': 0, 'princessStarts': [0.0, 0.0, 0.6], 'through': [0.0, 0.0, bz], 'carWaits': {'at': [0.0, 0.0, bz + 3.6], 'heading': [-1.0, 0.0, 0.0]}},
        'flagstaff': {'foot': at3((sx, apex - 0.6, sz)), 'top': at3(PALACE['staff'])},
        'balcony': {'floor': btop, 'from': [-bx, 0.0], 'to': [bx, bz]},
        'sentries': [at3(p) for p in PALACE['sentries']], 'lamps': [at3(p) for p in PALACE['lamps']],
    }
    return part.obj('lmPalace'), meta


# ---------- the terrace of Slottsplassen ----------

TERRACE = {'radius': 30.0, 'opening': 6.0, 'wall': 0.45, 'height': 1.0, 'steps': 6, 'rise': 0.3, 'tread': 0.7, 'segments': 4}
BALUSTER = S('#9d968e', 'wall')  # balusters and the shade between them, from across the square
BAL_STONE = S('#b3aca3', 'wall')


def build_terrace():
    """The square's eastern end, round the statue: half a ring of stone balustrade on the edge of the terrace, and
    in its middle, on the Palace's axis, the broad steps down towards Karl Johans gate between two lamp standards.
    The origin is the half ring's middle, on the terrace's level (the statue stands there); the steps go down along
    +z, away from the Palace."""
    part = Part()
    b, r = part.b, part.r
    R, op, w, h, n = TERRACE['radius'], TERRACE['opening'], TERRACE['wall'], TERRACE['height'], TERRACE['segments']
    a0 = math.asin(op / R)
    at = lambda a, rr, y: (rr * math.sin(a), y, rr * math.cos(a))
    zs = R * math.cos(a0)
    rise, tread, steps = TERRACE['rise'], TERRACE['tread'], TERRACE['steps']
    fall = rise * steps

    def side(b, r):
        angles = [a0 + (math.pi / 2 - a0) * k / n for k in range(n + 1)]
        for a, c in zip(angles, angles[1:]):
            out = (math.sin((a + c) / 2), 0.0, math.cos((a + c) / 2))
            back = tuple(-v for v in out)
            b.poly([at(a, R, 0.0), at(c, R, 0.0), at(c, R, h), at(a, R, h)], BALUSTER, out)
            b.poly([at(a, R - w, 0.0), at(c, R - w, 0.0), at(c, R - w, h), at(a, R - w, h)], BALUSTER, back)
            b.poly([at(a, R + 0.04, h + 0.1), at(c, R + 0.04, h + 0.1), at(c, R - w - 0.04, h + 0.1), at(a, R - w - 0.04, h + 0.1)], SNOW, (0, 1, 0))
        # the pedestal at the head of the steps, its lamp, and the cheek that goes down beside them
        block(b, op, op + 1.0, 0.0, 1.5, zs - 0.5, zs + 0.5, BAL_STONE, top=SNOW)
        candelabrum(b, r, op + 0.5, zs, y=1.5, across=False)
        run = tread * steps
        b.poly([(op + 0.6, -fall, zs + 0.5), (op + 0.6, -fall, zs + run + 0.4), (op + 0.6, -fall + 0.55, zs + run + 0.4), (op + 0.6, 0.55, zs + 0.5)], BAL_STONE, (1, 0, 0))
        b.poly([(op, -fall, zs + 0.5), (op, -fall, zs + run + 0.4), (op, -fall + 0.55, zs + run + 0.4), (op, 0.55, zs + 0.5)], BAL_STONE, (-1, 0, 0))
        b.poly([(op, 0.57, zs + 0.5), (op + 0.6, 0.57, zs + 0.5), (op + 0.6, -fall + 0.57, zs + run + 0.4), (op, -fall + 0.57, zs + run + 0.4)], SNOW, (0, 1, 0.3))
        b.poly([(op, -fall, zs + run + 0.4), (op + 0.6, -fall, zs + run + 0.4), (op + 0.6, -fall + 0.55, zs + run + 0.4), (op, -fall + 0.55, zs + run + 0.4)], BAL_STONE, (0, 0, 1))

    part.mirror_x(side)
    for i in range(steps):  # the steps: granite risers, the treads under trodden snow
        z, y = zs + tread * i, -rise * i
        qz(b, -op, y - rise, op, y, z, GRANITE_L)
        qy(b, -op, z, op, z + tread, y - rise, SNOW)
    meta = {
        'width': 2 * R, 'depth': round(zs + tread * steps, 2), 'radius': R, 'height': h, 'wall': w, 'arc': [round(math.degrees(a0), 2), 90.0],
        # the wall's line on the +x side, from the steps round to the Palace's side; the other side is its mirror
        'outline': outline([(R * math.sin(a), R * math.cos(a)) for a in [a0 + (math.pi / 2 - a0) * k / n for k in range(n + 1)]]),
        'steps': {'width': 2 * op, 'top': [0.0, 0.0, round(zs, 2)], 'foot': [0.0, round(-fall, 2), round(zs + tread * steps, 2)], 'treads': steps, 'rise': rise, 'tread': tread},
        'lamps': [[s * (op + 0.5), 1.5, round(zs, 2)] for s in (-1, 1)],
    }
    return part.obj('lmPalaceTerrace'), meta


# ---------- Karl Johan ----------

BRONZE = S('#4b6b5b', 'cloth')  # green with a hundred winters; `cloth` dusts what looks up with snow
BRONZE_D = S('#3a5446', 'cloth')
RED_GRANITE = S('#7c5d53', 'wall')
RED_GRANITE_L = S('#8d6f64')
STATUE = {'steps': [(3.55, 4.4, 0.22), (2.85, 3.7, 0.44), (2.1, 2.9, 0.66)], 'base': (1.7, 2.5, 2.4), 'die': (1.45, 2.25, 5.55), 'cap': (1.75, 2.55, 6.1), 'plate': 6.22, 'top': 10.5}


def build_statue():
    """Karl Johan on horseback, the horse walking, the hat held low in the right hand: green bronze on a tall
    plinth of red granite over three low steps, snow on all of it. The origin is the middle of its foot; the
    horse looks along +z (down Karl Johans gate, away from the Palace)."""
    part = Part()
    b, r = part.b, part.r
    y = 0.0
    for hx, hz, top in STATUE['steps']:
        block(b, -hx, hx, y, top, -hz, hz, RED_GRANITE_L, top=SNOW)
        y = top
    hx, hz, top = STATUE['base']
    block(b, -hx, hx, y, top, -hz, hz, RED_GRANITE, top=SNOW)
    dx, dz, dtop = STATUE['die']
    block(b, -dx, dx, top, dtop, -dz, dz, RED_GRANITE, taper=0.1)
    for n in range(2):  # the inscription: two lines of gilt letters on the front
        qz(b, -0.8 + 0.22 * n, 4.42 - 0.36 * n, 0.8 - 0.22 * n, 4.53 - 0.36 * n, dz - 0.03, GILT)
    cx, cz_, ctop = STATUE['cap']
    block(b, -cx, cx, dtop, ctop, -cz_, cz_, RED_GRANITE_L, top=SNOW, bottom=RED_GRANITE)
    y0 = STATUE['plate']
    block(b, -0.8, 0.8, ctop, y0, -2.28, 2.42, BRONZE_D, top=BRONZE)

    # the horse, one and two thirds the size of life: a barrel of five rings from the rump to the chest, snow along
    # its back behind the saddle and down the crest of its arched neck
    barrel = [(-1.7, 2.3, 0.34, 0.42), (-1.3, 2.32, 0.56, 0.64), (-0.2, 2.2, 0.57, 0.62), (0.8, 2.25, 0.54, 0.68), (1.2, 2.35, 0.36, 0.48)]
    ring = lambda z, cy, rx, ry: [(rx * math.cos(math.radians(60 + 60 * k)), y0 + cy + ry * math.sin(math.radians(60 + 60 * k)), z) for k in range(6)]
    rows = [ring(*st) for st in barrel]
    r.sheet(rows, lambda rr, c: SNOW if c == 0 and rr < 2 else BRONZE, lambda mid: (mid.x, mid.y - y0 - 2.25, 0.0), closed=True)
    r.poly(rows[0], BRONZE, (0, 0, -1))
    r.poly(rows[-1], BRONZE, (0, 0, 1))
    up = lambda q: (q[0], y0 + q[1], q[2])
    crest = lambda rr, c: SNOW if c == 0 else BRONZE
    r.tube([up(q) for q in ((0, 2.55, 0.85), (0, 3.25, 1.35), (0, 3.7, 1.8))], [0.5, 0.34, 0.24], 5, crest, phase=math.radians(54))
    r.tube([up(q) for q in ((0, 3.72, 1.72), (0, 3.25, 2.12), (0, 2.88, 2.32))], [0.25, 0.21, 0.13], 4, BRONZE, end=BRONZE_D, phase=math.radians(45))
    for sd in (1, -1):
        b.poly([up((sd * 0.06, 3.82, 1.7)), up((sd * 0.23, 3.84, 1.68)), up((sd * 0.16, 4.1, 1.62))], BRONZE_D, (0, 0.3, 1))  # an ear
    legs = [((0.3, 1.95, 0.9), (0.3, 1.05, 0.96), (0.3, 0.0, 0.92)),  # the left fore, standing
            ((-0.3, 1.95, 0.95), (-0.31, 1.42, 1.62), (-0.31, 0.74, 1.38)),  # the right fore, lifted
            ((0.33, 2.05, -1.25), (0.33, 1.08, -1.3), (0.33, 0.0, -1.05)),  # the left hind, stepping under
            ((-0.33, 2.05, -1.3), (-0.33, 1.08, -1.65), (-0.33, 0.0, -1.48))]
    for n, pts in enumerate(legs):
        r.tube([up(q) for q in pts], [0.32 if n > 1 else 0.26, 0.145, 0.16], 4, BRONZE, end=BRONZE_D if n == 1 else None, phase=math.radians(45))
    r.tube([up(q) for q in ((0, 2.5, -1.64), (0, 2.25, -2.05), (0, 0.9, -2.12))], [0.13, 0.2, 0.07], 3, BRONZE_D, phase=math.radians(30))  # the tail

    # the rider: bare-headed, in uniform, the reins in his left hand and the hat held down at his right side
    r.stack([(0, y0 + 2.72, -0.22, 0.44, 0.36), (0, y0 + 3.45, -0.2, 0.5, 0.32), (0, y0 + 3.82, -0.17, 0.46, 0.24)], 6, BRONZE, top=SNOW)
    r.stack([(0, y0 + 3.82, -0.13, 0.17, 0.18), (0, y0 + 4.3, -0.11, 0.17, 0.19)], 5, BRONZE, top=SNOW)
    for sd in (1, -1):
        r.tube([up(q) for q in ((sd * 0.36, 2.78, -0.1), (sd * 0.72, 2.45, 0.55), (sd * 0.7, 1.6, 0.4))], [0.24, 0.18, 0.12], 3, lambda rr, c: SNOW if rr == 0 and c == 0 else BRONZE,
               end=BRONZE_D, phase=math.radians(30))
    r.tube([up(q) for q in ((0.5, 3.7, -0.14), (0.66, 3.2, 0.1), (0.3, 3.05, 0.6))], [0.16, 0.13, 0.1], 3, BRONZE, end=BRONZE_D, phase=math.radians(30))
    r.tube([up(q) for q in ((-0.5, 3.7, -0.14), (-0.72, 3.15, -0.1), (-0.8, 2.66, 0.14))], [0.16, 0.13, 0.1], 3, BRONZE, end=BRONZE_D, phase=math.radians(30))
    hat = [up(q) for q in ((-0.94, 2.66, -0.3), (-0.94, 2.36, 0.16), (-0.94, 2.6, 0.62), (-0.94, 2.92, 0.18))]
    for sd in (1, -1):
        b.poly(hat, BRONZE_D, (sd, 0, 0))
    for sd in (1, -1):  # the saddle cloth
        b.poly([up((sd * 0.58, 2.7, -0.85)), up((sd * 0.58, 2.7, 0.4)), up((sd * 0.6, 1.95, 0.34)), up((sd * 0.6, 1.85, -0.9))], BRONZE_D, (sd, 0.1, 0))
    sx, sz, st = STATUE['steps'][0]
    meta = {
        'width': 2 * sx, 'depth': 2 * sz, 'height': STATUE['top'], 'looks': '+z',
        'outline': box_outline(-STATUE['base'][0], STATUE['base'][0], -STATUE['base'][1], STATUE['base'][1]),
        'plinth': {'steps': [{'half': [hx, hz], 'top': top} for hx, hz, top in STATUE['steps']], 'base': {'half': list(STATUE['base'][:2]), 'top': STATUE['base'][2]},
                   'die': {'half': list(STATUE['die'][:2]), 'top': STATUE['die'][2]}, 'cap': {'half': list(STATUE['cap'][:2]), 'top': STATUE['cap'][2]}},
        'bronze': {'foot': y0, 'top': STATUE['top'], 'length': 4.6, 'width': 1.9},
    }
    return part.obj('lmStatue'), meta


# ---------- the University ----------

UNI_WALL = P('#e6e6e6', 'wall')  # the plaster: the tint (pale grey) is the game's
UNI_TRIM = P('#ffffff')  # pilaster strips, surrounds, the order's mouldings: a shade lighter
UNI_TRIM_S = P('#bdbdbd')
UNI_BASE = S('#98938a', 'wall')  # the basement course
UNI_STONE = S('#d0c9bb')  # the columns and the antae: stone
UNI_STONE_W = S('#c6bfb1', 'wall')
UNI_PORCH = S('#8d887e')  # inside the porch, out of the light
UNI_FLOOR = S('#a7a298')
UNI_CEIL = S('#565249')
UNI_CAP = S('#4c4d49')  # the capitals: dark
UNI_FIELD = S('#30312f')  # the pediment's field
UNI_BRONZE = S('#5d6f62')  # the figures in it
UNI_DOOR = S('#2b2722')
UNI_STEP = S('#aca79d')
DIAL = S('#efe9d8')

UNIVERSITY = {
    'half': 30.0, 'depth': 18.0,
    'porch': {'half': 10.5, 'front': 5.7, 'anta': 2.3, 'floor': 0.96, 'back': -3.5},
    'columns': [-5.475, -1.825, 1.825, 5.475], 'column_z': 5.0,
    'architrave': 12.85, 'frieze': 14.75, 'eave': 15.15, 'apex': 18.8, 'staff': (0.0, 23.3, 4.4),
    'axes': [12.75, 15.8, 18.85, 21.9, 24.95, 28.0], 'strips': [14.27, 17.32, 20.37, 23.42, 26.47, 29.45],
    'cornice': 13.1, 'ridge': 14.6,
    'steps': {'half': 8.75, 'count': 6, 'rise': 0.16, 'tread': 0.38, 'top': 6.1},
    'lamps': [(-10.3, 0.96, 7.6), (10.3, 0.96, 7.6)], 'statues': [(-26.5, 0.0, 12.0), (26.5, 0.0, 12.0)],
    # where the two side buildings stand in this part's frame (their own origins), by the plan's sizes: the square
    # between them is 64 m wide, and their street fronts are 49 m before this building's wall
    'wings': [{'at': [-47.0, 0.0, 49.0], 'mirrored': False}, {'at': [47.0, 0.0, 49.0], 'mirrored': True}],
}


def build_university():
    """The University's middle building across its square from Karl Johans gate: a temple front of four Ionic
    columns between two piers, dark capitals, bronze figures in the pediment, a deep porch at the top of six broad
    steps; to each side a wing of six windows on two tall storeys over a basement, a low hipped roof."""
    part = Part()
    b, r = part.b, part.r
    U = UNIVERSITY
    half, depth = U['half'], U['depth']
    ph, pf, floor, back = U['porch']['half'], U['porch']['front'], U['porch']['floor'], U['porch']['back']
    ain = ph - U['porch']['anta']
    cz = U['column_z']
    arch, frz, eave, apex = U['architrave'], U['frieze'], U['eave'], U['apex']
    top, ridge = U['cornice'], U['ridge']
    st = U['steps']
    sh = st['half']

    def wing(b):
        qz(b, ph, 0.0, half, 11.3, 0.0, UNI_WALL)
        qz(b, ph, 0.0, half, 1.9, 0.12, UNI_BASE)  # the basement
        lip(b, ph, half, 1.9, 0.12)
        qz(b, ph, 6.55, half, 6.9, 0.1, UNI_TRIM)  # the band under the upper windows
        lip(b, ph, half, 6.9, 0.1)
        for x in U['strips']:
            qz(b, x - 0.55, 1.9, x + 0.55, 11.3, 0.16, UNI_TRIM)
        qz(b, ph, 11.3, half + 0.18, 12.5, 0.18, UNI_TRIM)  # the entablature
        strip(b, ph, half + 0.75, [(0.18, 12.5), (0.75, 12.8), (0.75, top)], [UNI_TRIM_S, UNI_TRIM])
        qz(b, ph, top - 0.02, half + 0.77, top + 0.16, 0.77, LIP)
        e = top + 0.12  # the roof: hipped and low, under snow
        b.poly([(ph, e, 0.75), (half + 0.75, e, 0.75), (half - 8.0, ridge, -depth / 2), (ph, ridge, -depth / 2)], SNOW, (0, 1, 0.3))
        b.poly([(ph, e, -depth), (half + 0.75, e, -depth), (half - 8.0, ridge, -depth / 2), (ph, ridge, -depth / 2)], SNOW, (0, 1, -0.3))
        b.poly([(half + 0.75, e, 0.75), (half + 0.75, e, -depth), (half - 8.0, ridge, -depth / 2)], SNOW, (1, 1, 0))

        def end(b):  # the wing's end: four windows deep
            ln = depth / 2
            qz(b, -ln, 0.0, ln, 11.3, 0.0, UNI_WALL)
            qz(b, -ln, 0.0, ln, 1.9, 0.12, UNI_BASE)
            qz(b, -ln, 6.55, ln, 6.9, 0.1, UNI_TRIM)
            for x in (-ln + 0.55, ln - 0.55):
                qz(b, x - 0.55, 1.9, x + 0.55, 11.3, 0.16, UNI_TRIM)
            qz(b, -ln - 0.18, 11.3, ln, 12.5, 0.18, UNI_TRIM)
            strip(b, -ln - 0.75, ln, [(0.18, 12.5), (0.75, 12.8), (0.75, top)], [UNI_TRIM_S, UNI_TRIM])
            qz(b, -ln - 0.77, top - 0.02, ln, top + 0.16, 0.77, LIP)
            for a, x in enumerate((-5.4, -1.8, 1.8, 5.4)):
                qz(b, x - 0.6, 2.9, x + 0.6, 5.95, E1, pane(500.0 + 3 * a, lit=0.0))
                qz(b, x - 0.6, 7.5, x + 0.6, 10.5, E1, pane(520.0 + 3 * a, lit=0.0))
        b.moved(end, turned((half, 0.0, -depth / 2), 90.0))

    b.mirror_x(wing)
    for s in (1, -1):
        for a, x0 in enumerate(U['axes']):
            x, k = s * x0, 400.0 + 40 * s + 7.0 * a
            qz(b, x - 0.5, 0.62, x + 0.5, 1.34, 0.14, GLASS[(a + (s > 0)) % 5])
            window(b, x, 2.9, 1.2, 3.05, k, 0.0, sur=0.2, frame=UNI_TRIM, sill=True)
            window(b, x, 7.5, 1.2, 3.0, k + 1.3, 0.0, sur=0.2, frame=UNI_TRIM, hood=0.12, sill=True)
        block(b, s * 19.0 - 0.7, s * 19.0 + 0.7, 13.9, 15.5, -depth / 2 - 0.45, -depth / 2 + 0.45, UNI_BASE, top=SNOW)  # a chimney
    b.poly([(-half, 0.0, -depth), (half, 0.0, -depth), (half, top, -depth), (-half, top, -depth)], UNI_WALL, (0, 0, -1))

    # ----- the temple front: its flanks, the piers at their ends, the porch between them -----
    ln = (pf + depth) / 2

    def flank(b, r):  # in the flank's own frame: -ln is its front corner
        qz(b, -ln, 0.0, -ln + pf, arch, 0.0, UNI_STONE_W)  # the porch's outer wall, before the wing
        qz(b, -ln - 0.05, arch - 0.85, -ln + U['porch']['anta'], arch, 0.05, UNI_CAP)
        qz(b, -ln, arch, ln, frz, 0.02, UNI_TRIM)
        strip(b, -ln - 0.6, ln, [(0.02, frz), (0.6, frz + 0.2), (0.6, eave)], [UNI_TRIM_S, UNI_TRIM])
        qz(b, -ln - 0.62, eave - 0.02, ln, eave + 0.15, 0.62, LIP)
    part.mirror_x(lambda b, r: part.faced((ph, 0.0, (pf - depth) / 2), 90.0, flank))

    def pier(b, r):
        qz(b, ain, 0.0, ph, arch, pf, UNI_STONE_W)  # the anta
        qx(b, ain, floor, back, arch, pf, UNI_PORCH, right=False)
        qz(b, ain - 0.05, arch - 0.85, ph + 0.05, arch, pf + 0.05, UNI_CAP)  # its capital
        qx(b, ain - 0.05, arch - 0.85, pf - 1.6, arch, pf + 0.05, UNI_CAP, right=False)
        # the block beside the steps, and the lamp on it
        block(b, sh, sh + 3.1, 0.0, floor, pf - 0.1, 8.6, UNI_STEP, top=SNOW, skip='k')
        lx, ly, lz = U['lamps'][1]
        r.tube([(lx, ly, lz), (lx, 4.3, lz)], [0.13, 0.06], 3, CAST)
        lantern(b, lx, 4.3, lz, r=0.24, h=0.6, cap=0.24)
    part.mirror_x(pier)

    qy(b, -sh, back, sh, st['top'], floor, UNI_FLOOR)  # the porch's floor
    qz(b, -ain, floor, ain, arch, back, UNI_PORCH)
    qy(b, -ain, back, ain, pf, arch, UNI_CEIL, up=False)
    qz(b, -1.6, floor, 1.6, floor + 5.6, back + E1, UNI_STONE)  # the door in its frame
    qz(b, -1.1, floor, 1.1, floor + 4.7, back + E2, UNI_DOOR)
    qz(b, -ain, 7.0, ain, 7.4, back + 0.05, UNI_STONE)
    for a, x in enumerate((-5.2, 5.2)):
        qz(b, x - 0.7, floor + 1.0, x + 0.7, floor + 4.4, back + E1, GLASS[a])
    for a, x in enumerate((-5.2, 0.0, 5.2)):
        qz(b, x - 0.7, 8.3, x + 0.7, 11.2, back + E1, GLASS[2 + a])
    for x in U['columns']:
        r.stack([(x, floor, cz, 0.92, 0.92), (x, floor + 0.4, cz, 0.74, 0.74), (x, 12.42, cz, 0.6, 0.6)], 8, UNI_STONE)
        block(b, x - 1.05, x + 1.05, 12.42, arch, cz - 0.72, cz + 0.72, UNI_CAP, bottom=UNI_CAP)  # its capital: dark, Ionic
        for s in (1, -1):  # the volutes: a roll at each side, from the front to the back
            r.tube([(x + s * 0.76, 12.24, cz - 0.72), (x + s * 0.76, 12.24, cz + 0.74)], [0.34, 0.34], 5, UNI_CAP, end=UNI_CAP)
    for i in range(st['count']):  # the steps: granite risers, snow on the treads
        z, y = st['top'] + st['tread'] * i, floor - st['rise'] * i
        qz(b, -sh, y - st['rise'], sh, y, z, UNI_STEP)
        if i < st['count'] - 1:
            qy(b, -sh, z, sh, z + st['tread'], y - st['rise'], SNOW)

    for x, y, z in U['statues']:  # the two statues before the wings: plain figures on their plinths, under snow
        block(b, x - 0.75, x + 0.75, 0.0, 2.7, z - 0.75, z + 0.75, GRANITE_L, top=SNOW, taper=0.08)
        r.stack([(x, 2.7, z, 0.42, 0.36), (x, 4.5, z, 0.46, 0.32), (x, 4.95, z, 0.2, 0.2), (x, 5.5, z, 0.2, 0.22)], 5, BRONZE, top=SNOW)

    # ----- the order and the pediment -----
    qz(b, -ph, arch, ph, frz, pf + 0.02, UNI_TRIM)
    qz(b, -ph, 13.7, ph, 13.82, pf + 0.05, UNI_TRIM_S)
    strip(b, -ph - 0.6, ph + 0.6, [(0.02, frz), (0.6, frz + 0.2), (0.6, eave)], [UNI_TRIM_S, UNI_TRIM], pf)
    qz(b, -ph - 0.62, eave - 0.02, ph + 0.62, eave + 0.15, pf + 0.62, LIP)
    ox, zf = ph + 0.6, pf + 0.6
    rise = (apex - eave) / ox
    inner = ox - 0.45 / rise
    b.poly([(-ph, eave, pf + 0.02), (ph, eave, pf + 0.02), (0.0, eave + (apex - eave) * ph / ox - 0.05, pf + 0.02)], UNI_FIELD, (0, 0, 1))
    for x, h, w in ((0.0, 2.3, 0.55), (1.5, 1.7, 0.6), (3.1, 1.35, 0.75), (5.0, 0.95, 0.9), (7.2, 0.5, 1.0)):  # the bronze figures
        for s in ((1, -1) if x else (1,)):
            b.poly([(s * x - w, eave + 0.04, pf + 0.14), (s * x + w, eave + 0.04, pf + 0.14), (s * x + 0.45 * w, eave + h, pf + 0.14), (s * x - 0.45 * w, eave + h, pf + 0.14)],
                   UNI_BRONZE, (0, 0, 1))
    for s in (1, -1):
        b.poly([(s * ox, eave, zf), (0.0, apex, zf), (0.0, apex - 0.45, zf), (s * inner, eave, zf)], UNI_TRIM, (0, 0, 1))
        b.poly([(s * inner, eave, zf), (0.0, apex - 0.45, zf), (0.0, apex - 0.45, pf), (s * inner, eave, pf)], UNI_TRIM_S, (0, -1, 0))
        b.poly([(s * (ox + 0.05), eave - 0.02, zf + 0.02), (0.0, apex - 0.02, zf + 0.02), (0.0, apex + 0.16, zf + 0.02), (s * (ox + 0.05), eave + 0.16, zf + 0.02)], LIP, (0, 0, 1))
        b.poly([(s * ox, eave + 0.1, zf + 0.02), (0.0, apex + 0.1, zf + 0.02), (0.0, apex + 0.1, -depth), (s * ox, eave + 0.1, -depth)], SNOW, (s * 0.3, 1, 0))
        spike(b, [(s * (ox - 0.4) - 0.3, eave + 0.1, zf - 0.2), (s * (ox - 0.4) + 0.3, eave + 0.1, zf - 0.2), (s * (ox - 0.4), eave + 0.1, zf - 0.75)], (s * (ox - 0.4), eave + 0.95, zf - 0.4), UNI_TRIM)
    b.poly([(-ox, top, -depth), (ox, top, -depth), (ox, eave + 0.1, -depth), (0.0, apex + 0.1, -depth), (-ox, eave + 0.1, -depth)], UNI_WALL, (0, 0, -1))
    b.poly([(-0.45, apex + 0.1, zf - 0.25), (0.45, apex + 0.1, zf - 0.25), (0.8, apex + 1.0, zf - 0.25), (0.0, apex + 1.45, zf - 0.25), (-0.8, apex + 1.0, zf - 0.25)], UNI_TRIM, (0, 0, 1))  # the palmette
    sx, sy, sz = U['staff']
    r.tube([(sx, apex - 0.4, sz), (sx, sy - 0.1, sz)], [0.08, 0.045], 3, STAFF)
    spike(b, [(sx - 0.09, sy - 0.1, sz + 0.05), (sx + 0.09, sy - 0.1, sz + 0.05), (sx, sy - 0.1, sz - 0.1)], (sx, sy, sz), GILT)

    meta = {
        'width': 2 * half, 'depth': depth, 'front': 8.6, 'height': apex, 'cornice': top,
        'outline': outline([(-half, 0.0), (-ph, 0.0), (-ph, pf), (-sh - 3.1, pf), (-sh - 3.1, 8.6), (-sh, 8.6), (-sh, pf), (sh, pf), (sh, 8.6), (sh + 3.1, 8.6), (sh + 3.1, pf),
                            (ph, pf), (ph, 0.0), (half, 0.0), (half, -depth), (-half, -depth)]),
        'porch': {'from': [-ain, back], 'to': [ain, pf], 'floor': floor, 'ceiling': arch, 'door': {'at': [0.0, floor, round(back + E2, 2)], 'width': 2.2, 'height': 4.7}},
        'columns': {'x': U['columns'], 'z': cz, 'foot': floor, 'top': arch, 'radius': 0.74},
        'steps': {'from': [-sh, st['top']], 'to': [sh, round(st['top'] + st['tread'] * st['count'], 2)], 'treads': st['count'], 'rise': st['rise'], 'tread': st['tread'], 'top': floor},
        'pediment': {'foot': eave, 'apex': apex, 'half': ox},
        'flagstaff': {'foot': at3((sx, apex - 0.4, sz)), 'top': at3(U['staff'])},
        'lamps': [at3(p) for p in U['lamps']], 'statues': [{'at': at3(p), 'half': 0.75, 'height': 5.5} for p in U['statues']],
        'wings': U['wings'],
    }
    return part.obj('lmUniversity'), meta


WING = {
    'half': 15.0, 'depth': 45.0, 'cornice': 13.2, 'ridge': 15.0, 'apex': 15.2,
    'street': [-12.0, -8.0, -4.0, 0.0, 4.0, 8.0, 12.0], 'side': [-18.4, -13.8, -9.2, -4.6, 0.0, 4.6, 9.2, 13.8, 18.4],
    'risalit': 7.2, 'out': 0.8, 'clock': {'centre': (0.0, 7.8, 0.2), 'radius': 0.9},
}


def wing_side(b, x0, x1, axes, pilasters, seed, c0, c1, z=0.0, doors=False, sur=0.0):
    """One side of a side building: the plinth, two storeys of tall windows between pilasters, the band between the
    storeys, the entablature from c0 to c1."""
    top = WING['cornice']
    qz(b, x0, 0.0, x1, 11.1, z, UNI_WALL)
    qz(b, x0, 0.0, x1, 0.6, z + 0.1, UNI_BASE)
    qz(b, x0, 5.0, x1, 5.6, z + 0.06, UNI_TRIM)
    lip(b, x0, x1, 5.6, z + 0.06)
    for x in pilasters:
        qz(b, x - 0.5, 0.6, x + 0.5, 11.1, z + 0.18, UNI_TRIM)
    for a, x in enumerate(axes):
        k = seed + 7.0 * a
        if doors:
            qz(b, x - 0.85, 0.5, x + 0.85, 4.5, z + E1, UNI_DOOR)
        elif sur:
            window(b, x, 1.1, 1.5, 3.5, k, z, sur=sur, frame=UNI_TRIM)
            window(b, x, 6.3, 1.5, 3.0, k + 1.3, z, sur=sur, frame=UNI_TRIM)
        else:
            qz(b, x - 0.75, 1.1, x + 0.75, 4.6, z + E1, pane(k))
            qz(b, x - 0.75, 6.3, x + 0.75, 9.3, z + E1, pane(k + 1.3))
        if doors:
            qz(b, x - 0.75, 6.3, x + 0.75, 9.3, z + E1, pane(k + 1.3))
    qz(b, c0, 11.1, c1, 12.4, z + 0.2, UNI_TRIM)
    strip(b, c0, c1, [(0.2, 12.4), (0.8, 12.75), (0.8, top)], [UNI_TRIM_S, UNI_TRIM], z)
    qz(b, c0, top - 0.02, c1, top + 0.16, z + 0.82, LIP)


def build_university_wing():
    """One of the University's two side buildings, as the west one stands: its end of seven windows to Karl Johans
    gate (+z), the clock in the middle window upstairs; its long side to the square (+x) with three doors under
    a pediment in the middle. The east one is this one mirrored."""
    part = Part()
    b, r = part.b, part.r
    half, depth, top = WING['half'], WING['depth'], WING['cornice']
    rs, out, apx = WING['risalit'], WING['out'], WING['apex']
    ax = WING['side']
    wing_side(b, -half, half, WING['street'], [-14.5, -10.0, -6.0, -2.0, 2.0, 6.0, 10.0, 14.5], 600.0, -half - 0.8, half + 0.8, sur=0.2)
    (cx, cy, cz_), rad = WING['clock']['centre'], WING['clock']['radius']

    def east(b, r):  # the side to the square; -22.5 is the street's corner
        wing_side(b, -depth / 2, depth / 2, ax[:3] + ax[6:], [-22.0, -16.1, -11.5, 11.5, 16.1, 22.0], 700.0, -depth / 2 - 0.8, depth / 2)
        wing_side(b, -rs, rs, ax[3:6], [-6.7, -2.3, 2.3, 6.7], 760.0, -rs - 0.2, rs + 0.2, z=out, doors=True)
        ox, zf = rs + 0.2, out + 0.8
        rise = (apx - top) / ox
        b.poly([(-rs, top, out + 0.2), (rs, top, out + 0.2), (0.0, top + (apx - top) * rs / ox - 0.05, out + 0.2)], UNI_WALL, (0, 0, 1))
        for s in (1, -1):
            qx(b, s * rs, 0.0, 0.0, 11.1, out, UNI_WALL, right=s > 0)
            qx(b, s * ox, 11.1, 0.2, top, zf, UNI_TRIM, right=s > 0)
            b.poly([(s * ox, top, zf), (0.0, apx, zf), (0.0, apx - 0.4, zf), (s * (ox - 0.4 / rise), top, zf)], UNI_TRIM, (0, 0, 1))
            b.poly([(s * (ox - 0.4 / rise), top, zf), (0.0, apx - 0.4, zf), (0.0, apx - 0.4, out + 0.2), (s * (ox - 0.4 / rise), top, out + 0.2)], UNI_TRIM_S, (0, -1, 0))
            b.poly([(s * (ox + 0.04), top - 0.02, zf + 0.02), (0.0, apx - 0.02, zf + 0.02), (0.0, apx + 0.15, zf + 0.02), (s * (ox + 0.04), top + 0.16, zf + 0.02)], LIP, (0, 0, 1))
            b.poly([(s * ox, top + 0.1, zf + 0.02), (0.0, apx + 0.1, zf + 0.02), (0.0, apx + 0.1, -7.0), (s * ox, top + 0.1, -7.0)], SNOW, (s * 0.3, 1, 0))
        for o, h in ((1.5, 0.25), (0.9, 0.5)):  # two steps before the doors
            block(b, -rs + 0.5, rs - 0.5, 0.0, h, out, out + o, UNI_STEP, top=SNOW, skip='k')
    part.faced((half, 0.0, -depth / 2), 90.0, east)
    part.faced((-half, 0.0, -depth / 2), -90.0, lambda b, r: wing_side(
        b, -depth / 2, depth / 2, ax, [-22.0, -16.1, -11.5, -6.9, -2.3, 2.3, 6.9, 11.5, 16.1, 22.0], 800.0, -depth / 2, depth / 2 + 0.8))
    b.poly([(-half, 0.0, -depth), (half, 0.0, -depth), (half, top, -depth), (-half, top, -depth)], UNI_WALL, (0, 0, -1))
    e, rd, c = top + 0.12, WING['ridge'], half + 0.8  # the roof: hipped, under snow
    b.poly([(-c, e, 0.8), (c, e, 0.8), (0.0, rd, -9.5)], SNOW, (0, 1, 0.3))
    b.poly([(-c, e, -depth), (c, e, -depth), (0.0, rd, -depth + 9.5)], SNOW, (0, 1, -0.3))
    for s in (1, -1):
        b.poly([(s * c, e, 0.8), (s * c, e, -depth), (0.0, rd, -depth + 9.5), (0.0, rd, -9.5)], SNOW, (s * 0.3, 1, 0))
    meta = {
        'width': 2 * half, 'depth': depth, 'height': apx, 'cornice': top,
        'outline': outline([(-half, 0.0), (half, 0.0), (half, -depth / 2 + rs), (half + out, -depth / 2 + rs), (half + out, -depth / 2 - rs), (half, -depth / 2 - rs), (half, -depth), (-half, -depth)]),
        # the side with the pediment looks along +x, to the square; mirrored (the east building) it looks along -x
        'pediment': {'looks': '+x', 'middle': [half + out, 0.0, -depth / 2], 'half': rs, 'apex': apx},
        'doors': [at3((half + out, 0.5, -depth / 2 - x)) for x in ax[3:6]],
        'clock': {'centre': at3((cx, cy, cz_)), 'radius': rad, 'looks': '+z'},
    }
    return part.obj('lmUniversityWing'), meta


def build_clock():
    """The University's clock: a dial in the upstairs middle window of the west side building's end, towards Karl
    Johans gate. It is in that part's frame and goes where it goes; the code paints the dial and turns the hands
    (uv: the dial fills the square, twelve o'clock at v = 1)."""
    b = LB()
    (cx, cy, cz_), rad = WING['clock']['centre'], WING['clock']['radius']
    qz(b, cx - rad, cy - rad, cx + rad, cy + rad, cz_, DIAL)
    obj = b.obj('lmClockFace', sharp=30.0)
    vgpm.set_uv(obj, lambda p, n: ((p[0] - cx) / (2 * rad) + 0.5, (p[1] - cy) / (2 * rad) + 0.5))
    return obj, {'on': 'lmUniversityWing', 'centre': at3((cx, cy, cz_)), 'radius': rad, 'looks': '+z', 'width': 2 * rad, 'depth': 0.0, 'height': round(cy + rad, 2), 'outline': []}


# ---------- St. Olavs plass ----------

RING_WALL = P('#f2f2f2', 'wall')  # plaster: the tint is the game's, a piece at a time
RING_GROUND = P('#d6d6d6', 'wall')  # the ground floor, banded and a shade darker
RING_TRIM = P('#ffffff')
RING_TRIM_S = P('#c2c2c2')
RING_BASE = S('#8f8b84', 'wall')
RING_DOOR = S('#3b2e25')
RING = {'inner': 22.0, 'pavement': 4.0, 'arc': 60.0, 'segments': 6, 'back': 40.0, 'cornice': 14.2, 'attic': 15.0, 'ridge': 16.6, 'doors': (1, 4)}


def build_square_ring():
    """One sixth of the ring of houses round St. Olavs plass: three storeys of plaster on a concave front, six
    stretches of two windows, round-headed windows on the first floor, a heavy cornice under a low attic, two
    street doors with a balcony over each. Its frame is a front's: the origin in the middle of its foot, the place's
    middle 26 m before it at (0, 0, 26). Six of them, each turned 60 degrees on, close the ring. A piece is left out
    where a street leaves the place, so both ends, on the ring's radii, are fronts onto a street: the same storeys,
    five windows long with a door in the middle, the belt and the cornice returned along them, the roof hipped."""
    part = Part()
    b, r = part.b, part.r
    R = RING['inner'] + RING['pavement']
    n, arc = RING['segments'], math.radians(RING['arc'])
    step = arc / n
    t, w, Rc = math.tan(step / 2), 2 * R * math.sin(step / 2), R * math.cos(step / 2)
    top, attic, ridge, Rb = RING['cornice'], RING['attic'], RING['ridge'], RING['back']
    pol = lambda a, rad, y: (rad * math.sin(a), y, R - rad * math.cos(a))
    back = lambda a, y: pol(a, Rb * math.cos(arc / 2) / math.cos(a), y)  # the back wall is one straight wall

    def segment(i):
        def seg(b, r):
            band = lambda y0, y1, out, m: qz(b, -w / 2 + out * t, y0, w / 2 - out * t, y1, out, m)
            band(0.0, 4.6, 0.0, RING_GROUND)
            band(4.6, 13.3, 0.0, RING_WALL)
            band(0.0, 0.8, 0.08, RING_BASE)
            band(4.6, 4.95, 0.14, RING_TRIM)  # the belt over the ground floor, snow on it
            band(4.93, 5.06, 0.16, LIP)
            band(5.72, 5.9, 0.1, RING_TRIM)  # the first floor's sill course, snow on it
            band(5.88, 5.99, 0.12, LIP)
            rows = [[(-w / 2 + o * t, y, o), (w / 2 - o * t, y, o)] for o, y in ((0.0, 13.3), (0.7, 13.75), (0.7, top))]
            b.poly(rows[0] + rows[1][::-1], RING_TRIM_S, (0, -0.5, 1))  # the cornice
            b.poly(rows[1] + rows[2][::-1], RING_TRIM, (0, 0, 1))
            band(top - 0.02, top + 0.16, 0.72, LIP)
            b.poly([(-w / 2 + 0.72 * t, top + 0.16, 0.72), (w / 2 - 0.72 * t, top + 0.16, 0.72), (w / 2 + 0.1 * t, top + 0.18, -0.1), (-w / 2 - 0.1 * t, top + 0.18, -0.1)], SNOW, (0, 1, 0))
            band(top, attic, -0.1, RING_WALL)  # the attic
            band(attic - 0.02, attic + 0.14, -0.08, LIP)
            for sd in (-1, 1):
                x, k = sd * w / 4, 900.0 + 20 * i + 5 * sd
                if i in RING['doors'] and sd > 0:  # a street door, and a balcony over it
                    qz(b, x - 0.9, 0.0, x + 0.9, 3.6, E1, RING_TRIM)
                    qz(b, x - 0.62, 0.0, x + 0.62, 3.0, E2, RING_DOOR)
                    qz(b, x - 1.15, 5.5, x + 1.15, 5.72, 0.85, RING_TRIM)
                    qy(b, x - 1.15, 0.0, x + 1.15, 0.85, 5.74, SNOW)
                    qy(b, x - 1.15, 0.0, x + 1.15, 0.85, 5.5, RING_TRIM_S, up=False)
                    qz(b, x - 1.1, 5.72, x + 1.1, 6.6, 0.8, RAIL)
                else:
                    window(b, x, 1.5, 1.15, 2.2, k, 0.0, sur=0.16, frame=RING_TRIM)
                qz(b, x - 0.75, 5.9, x + 0.75, 9.2, E1, RING_TRIM)  # the first floor's: round-headed
                arched(b, x, 6.0, 1.15, 2.95, E2, pane(k + 1.3))
                window(b, x, 10.2, 1.15, 2.2, k + 2.3, 0.0, sur=0.16, frame=RING_TRIM)
        a = -arc / 2 + step * (i + 0.5)
        part.faced((Rc * math.sin(a), 0.0, R - Rc * math.cos(a)), -math.degrees(a), seg)

    eave = attic + 0.1
    for i in range(n):  # the roof: it rises to the back wall, and is hipped down to each end
        segment(i)
        a0, a1 = -arc / 2 + step * i, -arc / 2 + step * (i + 1)
        f0, f1 = pol(a0, R + 0.1, eave), pol(a1, R + 0.1, eave)
        if i == 0:
            b.poly([f0, f1, back(a1, ridge)], SNOW, (0, 1, 0))
            b.poly([f0, back(a1, ridge), back(a0, eave)], SNOW, (0, 1, 0))
        elif i == n - 1:
            b.poly([f0, f1, back(a0, ridge)], SNOW, (0, 1, 0))
            b.poly([f1, back(a1, eave), back(a0, ridge)], SNOW, (0, 1, 0))
        else:
            b.poly([f0, f1, back(a1, ridge), back(a0, ridge)], SNOW, (0, 1, 0))

    def end(s):
        """An end on the ring's radius: a front onto the street that leaves the place there. In its own frame u runs
        from the corner at the place (0) back to the back wall, and the wall looks out along +z."""
        long = Rb - R
        ux = lambda u: s * u

        def wall(b, r):
            band = lambda u0, y0, y1, out, m: qz(b, ux(u0), y0, ux(long), y1, out, m)
            band(0.0, 0.0, 4.6, 0.0, RING_GROUND)
            band(0.0, 4.6, 13.3, 0.0, RING_WALL)
            band(-0.08, 0.0, 0.8, 0.08, RING_BASE)
            band(-0.14, 4.6, 4.95, 0.14, RING_TRIM)  # the belt, the sill course and the cornice come round the corner
            band(-0.16, 4.93, 5.06, 0.16, LIP)
            band(-0.1, 5.72, 5.9, 0.1, RING_TRIM)
            band(-0.12, 5.88, 5.99, 0.12, LIP)
            rows = [[(ux(-o), y, o), (ux(long), y, o)] for o, y in ((0.0, 13.3), (0.7, 13.75), (0.7, top))]
            b.poly(rows[0] + rows[1][::-1], RING_TRIM_S, (0, -0.5, 1))
            b.poly(rows[1] + rows[2][::-1], RING_TRIM, (0, 0, 1))
            band(-0.72, top - 0.02, top + 0.16, 0.72, LIP)
            b.poly([(ux(-0.72), top + 0.17, 0.72), (ux(long), top + 0.17, 0.72), (ux(long), top + 0.17, -0.1), (ux(0.1), top + 0.17, -0.1), (ux(-0.72), top + 0.17, 0.0)], SNOW, (0, 1, 0))
            # the cornice's end towards the place, where the curved front's stops
            b.poly([(ux(-0.7), 13.75, 0.0), (ux(-0.7), 13.75, 0.7), (ux(-0.7), top + 0.16, 0.7), (ux(-0.7), top + 0.16, 0.0)], RING_TRIM, (-s, 0, 0))
            b.poly([(ux(0.0), 13.3, 0.0), (ux(-0.7), 13.75, 0.0), (ux(-0.7), 13.75, 0.7)], RING_TRIM_S, (-s, -1, 0.5))
            band(0.1, top, attic, -0.1, RING_WALL)  # the attic
            band(0.08, attic - 0.02, attic + 0.14, -0.08, LIP)
            for j in range(5):  # five axes in the front's rhythm, the street door in the middle one
                x, k = ux(long / 2 + (j - 2) * w / 2), 960.0 + 30 * (s > 0) + 5 * j
                if j == 2:
                    qz(b, x - 0.9, 0.0, x + 0.9, 3.6, E1, RING_TRIM)
                    qz(b, x - 0.62, 0.0, x + 0.62, 3.0, E2, RING_DOOR)
                else:
                    window(b, x, 1.5, 1.15, 2.2, k, 0.0, sur=0.16, frame=RING_TRIM)
                qz(b, x - 0.75, 5.9, x + 0.75, 9.2, E1, RING_TRIM)
                arched(b, x, 6.0, 1.15, 2.95, E2, pane(k + 1.3))
                window(b, x, 10.2, 1.15, 2.2, k + 2.3, 0.0, sur=0.16, frame=RING_TRIM)
        a = s * arc / 2
        part.faced(pol(a, R, 0.0), s * 90.0 - math.degrees(a), wall)

    for s in (-1, 1):
        end(s)
    a_in = arc / 2 - step
    b.poly([back(-arc / 2, 0.0), back(arc / 2, 0.0), back(arc / 2, eave), back(a_in, ridge), back(-a_in, ridge), back(-arc / 2, eave)], RING_WALL, (0, 0, -1))
    ch = lambda a, rad: pol(a, rad, 0.0)
    for a, rad in ((-0.26, 31.0), (0.4, 31.5)):  # chimneys
        x, _, z = ch(a, rad)
        block(b, x - 0.55, x + 0.55, attic, 17.6, z - 0.4, z + 0.4, RING_BASE, top=SNOW)
    edge = [(-arc / 2 + step * k) for k in range(n + 1)]
    meta = {
        'width': round(2 * R * math.sin(arc / 2), 2), 'depth': round(Rb - R, 2), 'height': attic, 'cornice': top,
        'centre': [0.0, 0.0, R], 'innerRadius': RING['inner'], 'frontRadius': R, 'backRadius': Rb, 'arc': RING['arc'], 'pieces': 6,
        # the piece k of the ring: rotation.y = 60 k degrees about the centre (this piece is k = 0, to the south of it)
        'outline': outline([pol(a, R, 0.0)[::2] for a in edge] + [back(arc / 2, 0.0)[::2], back(-arc / 2, 0.0)[::2]]),
        'doors': [at3(turned((Rc * math.sin(-arc / 2 + step * (i + 0.5)), 0.0, R - Rc * math.cos(-arc / 2 + step * (i + 0.5))), -math.degrees(-arc / 2 + step * (i + 0.5)))((w / 4, 0.0, 0.0)))
                  for i in RING['doors']],
    }
    return part.obj('lmSquareRing'), meta


# ---------- Nationaltheatret ----------

TH_BRICK = S('#c8a56c', 'wall')  # yellow brick
TH_GRANITE = S('#8e8a84', 'wall')  # the base
TH_STONE = S('#c0baae')  # bands, surrounds, the order: pale granite
TH_STONE_S = S('#99948b')
TH_COPPER = S('#6d8d7e')  # the dome's copper where the snow has slid off
TH_DOOR = S('#3a2a20')
THEATRE = {
    'half': 23.0, 'depth': 24.0, 'cornice': 14.0, 'stage': {'from': 6.0, 'eave': 20.0, 'ridge': 23.0},
    'axes': [-21.3 + 3.2 * k for k in range(9)], 'risalit': (-13.3, -3.7, 0.5),
    'dome': {'at': (-5.0, -12.0), 'foot': 14.6, 'levels': [(14.6, 9.0), (17.7, 8.0), (20.4, 4.9), (21.5, 1.35)], 'lantern': 24.3},
    'portal': {'half': 5.5, 'out': 2.2, 'cornice': 16.0, 'apex': 19.0, 'doors': [-3.4, 0.0, 3.4]},
    'statues': [(-32.0, 0.0, -5.0), (-32.0, 0.0, -19.0)],
}


def awindow(b, x, y, w, h, k, z=0.0, sur=0.0, frame=None, n=4, m=None):
    """A round-headed window, its glass from y to its crown at y + h, in a surround `sur` wide."""
    if sur:
        arched(b, x, y - 0.6 * sur, w + 2 * sur, h + 1.6 * sur, z + E1, frame, n)
    arched(b, x, y, w, h, z + E2, m or pane(k), n)


def theatre_wall(b, x0, x1, z=0.0, top=None, c0=None, c1=None, ends=''):
    """A stretch of the theatre's wall without its windows: the granite base, yellow brick, a pale band over the
    ground floor, the cornice and the low parapet (or, with `top`, brick on up to there under a plain band).
    `ends`: 'l', 'r' where the stretch ends at an outer corner: the base runs on there to meet its neighbour's."""
    c0, c1 = x0 if c0 is None else c0, x1 if c1 is None else c1
    cor = THEATRE['cornice']
    g0, g1 = x0 - (0.12 if 'l' in ends else 0.0), x1 + (0.12 if 'r' in ends else 0.0)
    qz(b, g0, 0.0, g1, 2.8, z + 0.12, TH_GRANITE)
    lip(b, g0, g1, 2.8, z + 0.12)
    qz(b, x0, 0.0, x1, top or cor - 0.8, z, TH_BRICK)
    qz(b, x0, 6.3, x1, 6.6, z + 0.1, TH_STONE)
    lip(b, x0, x1, 6.6, z + 0.1)
    if top:
        qz(b, c0, cor - 0.8, c1, cor - 0.3, z + 0.12, TH_STONE)
        lip(b, c0, c1, cor - 0.3, z + 0.12)
    else:
        strip(b, c0, c1, [(0.0, cor - 0.8), (0.7, cor - 0.35), (0.7, cor)], [TH_STONE_S, TH_STONE], z)
        qz(b, c0, cor - 0.02, c1, cor + 0.16, z + 0.72, LIP)
        qz(b, x0, cor, x1, cor + 0.6, z - 0.05, TH_BRICK)
        lip(b, x0, x1, cor + 0.6, z - 0.05)


def theatre_axis(b, x, k, z=0.0, attic=True, plain=False):
    """One axis of windows: the ground floor's in its stone frame, the tall round-headed one over it, the attic's."""
    if plain:
        qz(b, x - 0.65, 3.4, x + 0.65, 5.4, z + E1, pane(k))
        arched(b, x, 7.2, 1.5, 4.2, z + E1, pane(k + 1.3))
    else:
        window(b, x, 3.4, 1.3, 2.0, k, z, sur=0.18, frame=TH_STONE)
        awindow(b, x, 7.2, 1.5, 4.2, k + 1.3, z, sur=0.22, frame=TH_STONE)
    if attic:
        qz(b, x - 0.45, 12.1, x + 0.45, 12.9, z + E1, GLASS[int(k) % 5])


def figure(b, r, x, z, foot, m=None):
    """A statue as a plain shape: a standing figure in a long coat, snow on its head and shoulders."""
    r.stack([(x, foot, z, 0.52, 0.42), (x, foot + 2.0, z, 0.52, 0.38), (x, foot + 2.5, z, 0.23, 0.23), (x, foot + 3.1, z, 0.23, 0.25)], 4, m or BRONZE, top=SNOW, phase=math.radians(45))


def build_theatre():
    """Nationaltheatret as it stands beside Karl Johans gate: its long north side to the street (+z), yellow brick
    over a granite base, nine tall round-headed windows; the curved copper roof of the auditorium with its lantern;
    the stage house at the west end (+x), taller, under a gable with a great half-round window; the main front at
    the east end (-x), three doors under four columns and a pediment, Ibsen and Bjørnson on their plinths before it."""
    part = Part()
    b, r = part.b, part.r
    T = THEATRE
    half, depth, cor = T['half'], T['depth'], T['cornice']
    sx, eave, ridge = T['stage']['from'], T['stage']['eave'], T['stage']['ridge']
    rx0, rx1, rout = T['risalit']

    # ----- the north side: the foyer and the auditorium -----
    theatre_wall(b, -half, rx0, 0.0, c0=-half - 0.7, ends='l')
    theatre_wall(b, rx1, sx, 0.0)
    theatre_wall(b, rx0, rx1, rout, c0=rx0 - 0.1, c1=rx1 + 0.1)  # three axes stand forward under a low pediment
    for s, x in ((-1, rx0), (1, rx1)):
        qx(b, x, 0.0, 0.0, cor + 0.6, rout + 0.12, TH_BRICK, right=s > 0)
        qx(b, x + s * 0.1, cor - 0.8, 0.0, cor, rout + 0.7, TH_STONE, right=s > 0)
    mid, hw = (rx0 + rx1) / 2, (rx1 - rx0) / 2 + 0.1
    b.poly([(mid - hw, cor + 0.6, rout - 0.05), (mid + hw, cor + 0.6, rout - 0.05), (mid, cor + 2.5, rout - 0.05)], TH_BRICK, (0, 0, 1))
    for s in (1, -1):
        b.poly([(mid + s * hw, cor + 0.55, rout), (mid, cor + 2.45, rout), (mid, cor + 2.8, rout), (mid + s * (hw + 0.3), cor + 0.62, rout)], TH_STONE, (0, 0, 1))
        b.poly([(mid + s * (hw + 0.3), cor + 0.62, rout + 0.02), (mid, cor + 2.8, rout + 0.02), (mid, cor + 2.8, -3.0), (mid + s * (hw + 0.3), cor + 0.62, -3.0)], SNOW, (s * 0.3, 1, 0))
    b.poly([(mid - hw - 0.3, cor + 0.55, -3.0), (mid + hw + 0.3, cor + 0.55, -3.0), (mid, cor + 2.8, -3.0)], TH_BRICK, (0, 0, -1))
    for a, x in enumerate(T['axes']):
        inr = rx0 < x < rx1
        if inr and abs(x - mid) < 1.0:  # the side door, in the middle of them
            qz(b, x - 1.1, 0.0, x + 1.1, 5.6, rout + E1, TH_STONE)
            arched(b, x, 0.0, 1.5, 4.9, rout + E2, TH_DOOR)
            awindow(b, x, 7.2, 1.5, 4.2, 1001.3 + 7 * a, rout, sur=0.22, frame=TH_STONE)
            qz(b, x - 0.45, 12.1, x + 0.45, 12.9, rout + E1, GLASS[a % 5])
        else:
            theatre_axis(b, x, 1000.0 + 7 * a, rout if inr else 0.0)

    # ----- the stage house -----
    theatre_wall(b, sx, half, 0.0, top=eave - 0.8, c1=half + 0.12, ends='r')
    qz(b, sx, eave - 0.8, half + 0.3, eave, 0.3, TH_STONE)
    lip(b, sx, half + 0.3, eave, 0.3)
    cxs = (sx + half) / 2
    b.poly([(sx, eave, 0.0), (half, eave, 0.0), (cxs, ridge, 0.0)], TH_BRICK, (0, 0, 1))
    for s in (1, -1):
        hx = (half - sx) / 2
        b.poly([(cxs + s * (hx + 0.3), eave, 0.3), (cxs, ridge + 0.1, 0.3), (cxs, ridge - 0.45, 0.3), (cxs + s * (hx - 1.2), eave, 0.3)], TH_STONE, (0, 0, 1))
        b.poly([(cxs + s * (hx - 1.2), eave, 0.3), (cxs, ridge - 0.45, 0.3), (cxs, ridge - 0.45, 0.0), (cxs + s * (hx - 1.2), eave, 0.0)], TH_STONE_S, (0, -1, 0))
        b.poly([(cxs + s * (hx + 0.34), eave - 0.02, 0.32), (cxs, ridge + 0.08, 0.32), (cxs, ridge + 0.26, 0.32), (cxs + s * (hx + 0.34), eave + 0.16, 0.32)], LIP, (0, 0, 1))
        b.poly([(cxs + s * (hx + 0.3), eave + 0.1, 0.32), (cxs, ridge + 0.2, 0.32), (cxs, ridge + 0.2, -depth), (cxs + s * (hx + 0.3), eave + 0.1, -depth)], SNOW, (s * 0.3, 1, 0))
    arched(b, cxs, 14.9, 6.6, 3.6, E1, TH_STONE, 6)  # the great half-round window
    arched(b, cxs, 15.15, 6.0, 3.15, E2, GLASS[1], 6)
    for a, x in enumerate((cxs - 5.4, cxs, cxs + 5.4)):
        theatre_axis(b, x, 1100.0 + 7 * a, attic=False)
    b.poly([(sx, cor, 0.0), (sx, cor, -depth), (sx, eave, -depth), (sx, eave, 0.0)], TH_BRICK, (-1, 0, 0))  # over the auditorium's roof

    def west(b, r):  # the stage house's end
        theatre_wall(b, -depth / 2, depth / 2, 0.0, top=eave - 0.8, c0=-depth / 2 - 0.12, ends='l')
        qz(b, -depth / 2 - 0.3, eave - 0.8, depth / 2, eave, 0.3, TH_STONE)
        lip(b, -depth / 2 - 0.3, depth / 2, eave, 0.3)
        for a, x in enumerate((-8.4, -4.2, 0.0, 4.2, 8.4)):
            theatre_axis(b, x, 1200.0 + 7 * a, attic=False, plain=True)
    part.faced((half, 0.0, -depth / 2), 90.0, west)

    # ----- the south side, plain; the roofs -----
    b.poly([(-half, 0.0, -depth), (half, 0.0, -depth), (half, cor + 0.6, -depth), (-half, cor + 0.6, -depth)], TH_BRICK, (0, 0, -1))
    b.poly([(sx, cor + 0.6, -depth), (half, cor + 0.6, -depth), (half, eave, -depth), (cxs, ridge, -depth), (sx, eave, -depth)], TH_BRICK, (0, 0, -1))
    qy(b, -half, -depth, sx, -0.05, cor + 0.55, SNOW)
    dx, dz = T['dome']['at']
    lv = T['dome']['levels']
    r.stack([(dx, y, dz, rad, rad * 1.04) for y, rad in lv], 10, lambda row, col: TH_COPPER if row == 0 else SNOW, top=SNOW)
    ly = lv[-1][0]
    r.stack([(dx, ly, dz, 1.0, 1.0), (dx, ly + 1.7, dz, 1.0, 1.0)], 6, TH_COPPER)  # the lantern
    spike(b, [(dx + 1.25 * math.cos(math.radians(60 * k)), ly + 1.7, dz + 1.25 * math.sin(math.radians(60 * k))) for k in range(6)], (dx, T['dome']['lantern'], dz), SNOW)

    # ----- the main front, to the east -----
    Pt = T['portal']
    ph, pout, pcor, papex = Pt['half'], Pt['out'], Pt['cornice'], Pt['apex']

    def east(b, r):  # +12 is the street's corner
        hd = depth / 2
        for x0, x1, c0, c1, axes in ((-hd, -ph, -hd, -ph, (-10.3, -7.3)), (ph, hd, ph, hd + 0.7, (7.3, 10.3))):
            theatre_wall(b, x0, x1, 0.0, c0=c0, c1=c1, ends='r' if x1 > 0 else '')
            for a, x in enumerate(axes):
                qz(b, x - 0.65, 3.4, x + 0.65, 5.4, E1, pane(1300.0 + 7 * a + x))
                awindow(b, x, 7.2, 1.5, 4.2, 1301.3 + 7 * a + x, 0.0, sur=0.22, frame=TH_STONE)
        # the middle stands forward: three round-headed doors in granite, four columns and three tall windows over
        # them, the pediment
        qz(b, -ph, 0.0, ph, 5.6, pout, TH_GRANITE)
        qz(b, -ph, 5.6, ph, pcor - 1.6, pout - 0.55, TH_BRICK)
        for a, x in enumerate(Pt['doors']):
            arched(b, x, 0.25, 2.0, 4.3, pout + E1, TH_DOOR)
            awindow(b, x, 6.7, 1.7, 5.6, 1400.0 + 7 * a, pout - 0.55, sur=0.2, frame=TH_STONE)
        qz(b, -ph - 0.3, 5.6, ph + 0.3, 6.0, pout + 0.3, TH_STONE)  # the ledge the columns stand on
        lip(b, -ph - 0.3, ph + 0.3, 6.0, pout + 0.3)
        qy(b, -ph - 0.3, pout - 0.55, ph + 0.3, pout + 0.3, 6.02, SNOW)
        for x in (-5.0, -1.7, 1.7, 5.0):
            r.stack([(x, 6.0, pout - 0.1, 0.42, 0.42), (x, pcor - 1.6, pout - 0.1, 0.36, 0.36)], 5, TH_STONE, phase=math.radians(90))
        qz(b, -ph, pcor - 1.6, ph, pcor - 0.6, pout + 0.3, TH_STONE)  # the architrave
        qy(b, -ph, pout - 0.55, ph, pout + 0.3, pcor - 1.6, TH_STONE_S, up=False)
        strip(b, -ph - 0.6, ph + 0.6, [(0.3, pcor - 0.6), (0.9, pcor - 0.3), (0.9, pcor)], [TH_STONE_S, TH_STONE], pout)
        qz(b, -ph - 0.62, pcor - 0.02, ph + 0.62, pcor + 0.16, pout + 0.92, LIP)
        ox, zf = ph + 0.6, pout + 0.9
        rise = (papex - pcor) / ox
        b.poly([(-ph, pcor, pout + 0.3), (ph, pcor, pout + 0.3), (0.0, pcor + (papex - pcor) * ph / ox - 0.05, pout + 0.3)], TH_BRICK, (0, 0, 1))
        for s in (1, -1):
            b.poly([(s * ox, pcor, zf), (0.0, papex, zf), (0.0, papex - 0.45, zf), (s * (ox - 0.45 / rise), pcor, zf)], TH_STONE, (0, 0, 1))
            b.poly([(s * (ox - 0.45 / rise), pcor, zf), (0.0, papex - 0.45, zf), (0.0, papex - 0.45, pout + 0.3), (s * (ox - 0.45 / rise), pcor, pout + 0.3)], TH_STONE_S, (0, -1, 0))
            b.poly([(s * (ox + 0.04), pcor - 0.02, zf + 0.02), (0.0, papex - 0.02, zf + 0.02), (0.0, papex + 0.16, zf + 0.02), (s * (ox + 0.04), pcor + 0.16, zf + 0.02)], LIP, (0, 0, 1))
            b.poly([(s * ox, pcor + 0.1, zf + 0.02), (0.0, papex + 0.1, zf + 0.02), (0.0, papex + 0.1, -4.0), (s * ox, pcor + 0.1, -4.0)], SNOW, (s * 0.3, 1, 0))
            # its sides
            qx(b, s * ph, 0.0, 0.0, 5.6, pout, TH_GRANITE, right=s > 0)
            qx(b, s * ph, 5.6, 0.0, pcor, pout + 0.3, TH_BRICK, right=s > 0)
            qx(b, s * ox, pcor - 0.6, 0.0, pcor, zf, TH_STONE, right=s > 0)
            qx(b, s * ph, cor + 0.5, -4.0, pcor + 0.1, 0.0, TH_BRICK, right=s > 0)  # under its roof, over the flat one
        b.poly([(-ox, pcor + 0.1, -4.0), (ox, pcor + 0.1, -4.0), (0.0, papex + 0.1, -4.0)], TH_BRICK, (0, 0, -1))
        for i in range(3):  # three steps to the doors
            block(b, -ph + 0.3, ph - 0.3, 0.0, 0.48 - 0.16 * i, pout + 0.0, pout + 0.9 + 0.4 * i, TH_GRANITE, top=SNOW, skip='klr' if i < 2 else 'k')
    part.faced((-half, 0.0, -depth / 2), -90.0, east)
    for x, y, z in T['statues']:  # Ibsen and Bjørnson: round plinths of granite, the figures plain under their snow
        r.stack([(x, 0.0, z, 0.98, 0.98), (x, 3.7, z, 0.78, 0.78)], 6, GRANITE_L, top=SNOW)
        figure(b, r, x, z, 3.7)

    meta = {
        'width': 2 * half, 'depth': depth, 'height': ridge, 'cornice': cor,
        'outline': outline([(-half, 0.0), (rx0, 0.0), (rx0, rout), (rx1, rout), (rx1, 0.0), (half, 0.0), (half, -depth), (-half, -depth), (-half, -depth / 2 - ph),
                            (-half - pout, -depth / 2 - ph), (-half - pout, -depth / 2 + ph), (-half, -depth / 2 + ph)]),
        # the street is the long north side; the main front looks along -x (east), the stage house is at +x
        'mainFront': {'looks': '-x', 'middle': [-half - pout, 0.0, -depth / 2], 'half': ph, 'apex': papex, 'doors': [at3((-half - pout, 0.0, -depth / 2 + x)) for x in Pt['doors']]},
        'stageHouse': {'from': [sx, -depth], 'to': [half, 0.0], 'eave': eave, 'ridge': ridge},
        'dome': {'at': [dx, lv[0][0], dz], 'radius': lv[0][1], 'top': lv[-1][0], 'lantern': T['dome']['lantern']},
        'sideDoor': at3((mid, 0.0, rout)),
        'statues': [{'at': at3(p), 'radius': 1.05, 'height': 6.8} for p in T['statues']],
    }
    return part.obj('lmTheatre'), meta


# ---------- the National Gallery ----------

GA_BRICK = S('#8f4c3b', 'wall')  # red brick
GA_GRANITE = S('#8b8781', 'wall')
GA_STONE = S('#cbc4b4')  # the pale stone of the bands and the surrounds
GA_STONE_S = S('#a39d90')
GA_OCHRE = S('#c9a45c')  # the main cornice: ochre yellow
GA_OCHRE_S = S('#9c7d3e')
GA_DOOR = S('#33261d')
GALLERY = {
    'half': 25.0, 'depth': 14.0, 'cornice': 17.0, 'base': 3.4, 'axes': [9.6, 13.8, 18.0, 22.2],
    'risalit': {'half': 7.0, 'out': 1.2, 'attic': 20.4, 'axes': [-4.4, 0.0, 4.4]},
    'perron': {'half': 3.2, 'reach': 9.6, 'out': 2.2, 'steps': 5},
}


def gallery_wall(b, x0, x1, z=0.0, c0=None, c1=None, ends=''):
    """A stretch of the gallery's wall without its windows: the granite basement, red brick, the pale band between
    the storeys, the ochre cornice. `ends`: 'l', 'r' where the stretch ends at an outer corner: the basement runs
    on there to meet its neighbour's."""
    c0, c1 = x0 if c0 is None else c0, x1 if c1 is None else c1
    base, cor = GALLERY['base'], GALLERY['cornice']
    g0, g1 = x0 - (0.15 if 'l' in ends else 0.0), x1 + (0.15 if 'r' in ends else 0.0)
    qz(b, g0, 0.0, g1, base, z + 0.15, GA_GRANITE)
    lip(b, g0, g1, base, z + 0.15)
    qz(b, x0, 0.0, x1, cor - 1.0, z, GA_BRICK)
    qz(b, x0, 9.6, x1, 9.9, z + 0.1, GA_STONE)
    lip(b, x0, x1, 9.9, z + 0.1)
    strip(b, c0, c1, [(0.0, cor - 1.0), (0.8, cor - 0.45), (0.8, cor)], [GA_OCHRE_S, GA_OCHRE], z)
    qz(b, c0, cor - 0.02, c1, cor + 0.16, z + 0.82, LIP)


def gallery_axis(b, x, k, z=0.0, rich=True):
    """One axis: a basement window, and a tall round-headed window in pale stone on each of the two storeys."""
    if rich:
        qz(b, x - 0.6, 1.3, x + 0.6, 2.3, z + 0.17, GLASS[int(k) % 5])
        awindow(b, x, 4.6, 1.7, 4.0, k, z, sur=0.26, frame=GA_STONE)
        lip(b, x - 1.1, x + 1.1, 4.44, z + E2 + 0.06)
        awindow(b, x, 10.8, 1.7, 4.2, k + 1.3, z, sur=0.26, frame=GA_STONE)
    else:
        arched(b, x, 4.6, 1.7, 4.0, z + E1, pane(k, lit=0.0))
        arched(b, x, 10.8, 1.7, 4.2, z + E1, pane(k + 1.3, lit=0.0))


def build_gallery():
    """The National Gallery from Universitetsgata: red brick over a granite basement, two tall storeys of
    round-headed windows in pale stone, an ochre cornice; the middle three axes stand forward under a raised attic,
    and the door is in them, a storey up, at the head of two flights of steps that climb along the wall."""
    part = Part()
    b, r = part.b, part.r
    G = GALLERY
    half, depth, cor, base = G['half'], G['depth'], G['cornice'], G['base']
    rh, rout, attic = G['risalit']['half'], G['risalit']['out'], G['risalit']['attic']

    def wing(b):
        gallery_wall(b, rh, half, 0.0, c1=half + 0.8, ends='r')

        def end(b):
            gallery_wall(b, -depth / 2, depth / 2, 0.0, c0=-depth / 2 - 0.8, ends='l')
            for a, x in enumerate((-3.4, 3.4)):
                gallery_axis(b, x, 1560.0 + 9 * a, rich=False)
        b.moved(end, turned((half, 0.0, -depth / 2), 90.0))
        e = cor + 0.12  # the roof: hipped, low
        b.poly([(0.0, e, 0.8), (half + 0.8, e, 0.8), (half - 6.0, cor + 2.0, -depth / 2), (0.0, cor + 2.0, -depth / 2)], SNOW, (0, 1, 0.3))
        b.poly([(0.0, e, -depth), (half + 0.8, e, -depth), (half - 6.0, cor + 2.0, -depth / 2), (0.0, cor + 2.0, -depth / 2)], SNOW, (0, 1, -0.3))
        b.poly([(half + 0.8, e, 0.8), (half + 0.8, e, -depth), (half - 6.0, cor + 2.0, -depth / 2)], SNOW, (1, 1, 0))
        # the middle's side: its return, and the attic's
        qx(b, rh + 0.15, 0.0, 0.0, base, rout + 0.15, GA_GRANITE, right=True)
        qx(b, rh + 0.17, base - 0.02, 0.0, base + 0.11, rout + 0.17, LIP, right=True)
        qx(b, rh, 0.0, 0.0, cor, rout, GA_BRICK, right=True)
        qx(b, rh + 0.8, cor - 1.0, 0.0, cor, rout + 0.8, GA_OCHRE, right=True)
        qx(b, rh, cor, -3.0, attic, rout, GA_BRICK, right=True)

    b.mirror_x(wing)
    for s in (1, -1):
        for a, x in enumerate(G['axes']):
            gallery_axis(b, s * x, 1500.0 + 40 * s + 9 * a)
    b.poly([(-half, 0.0, -depth), (half, 0.0, -depth), (half, cor, -depth), (-half, cor, -depth)], GA_BRICK, (0, 0, -1))

    # ----- the middle -----
    gallery_wall(b, -rh, rh, rout, c0=-rh - 0.8, c1=rh + 0.8, ends='lr')
    for a, x in enumerate(G['risalit']['axes']):
        awindow(b, x, 10.8, 1.7, 4.2, 1600.0 + 9 * a, rout, sur=0.26, frame=GA_STONE)
        if x:
            awindow(b, x, 4.6, 1.7, 4.0, 1620.0 + 9 * a, rout, sur=0.26, frame=GA_STONE)
            lip(b, x - 1.1, x + 1.1, 4.44, rout + E2 + 0.06)
            b.poly([(x + 0.5 * math.cos(math.radians(60 * k)), 15.75 + 0.5 * math.sin(math.radians(60 * k)), rout + E1) for k in range(6)], GA_STONE, (0, 0, 1))  # a medallion
    arched(b, 0.0, base, 2.9, 5.6, rout + E1, GA_STONE, 6)  # the door, a storey up
    arched(b, 0.0, base, 2.1, 5.1, rout + E2, GA_DOOR, 6)
    qz(b, -rh, cor, rh, attic - 0.6, rout, GA_BRICK)  # the attic: brick, a little arcade in ochre across it
    qz(b, -rh + 0.9, cor + 0.9, rh - 0.9, cor + 2.3, rout + E1, GA_OCHRE)
    for k in range(7):
        x = -4.8 + 1.6 * k
        qz(b, x - 0.42, cor + 1.05, x + 0.42, cor + 2.1, rout + E2, GA_OCHRE_S)
    strip(b, -rh - 0.5, rh + 0.5, [(0.0, attic - 0.6), (0.5, attic - 0.3), (0.5, attic)], [GA_STONE_S, GA_STONE], rout)
    qz(b, -rh - 0.52, attic - 0.02, rh + 0.52, attic + 0.16, rout + 0.52, LIP)
    qy(b, -rh - 0.5, -3.0, rh + 0.5, rout + 0.5, attic + 0.12, SNOW)
    b.poly([(-rh, cor, -3.0), (rh, cor, -3.0), (rh, attic, -3.0), (-rh, attic, -3.0)], GA_BRICK, (0, 0, -1))

    # ----- the steps: a landing before the door, a flight up to it along the wall from each side -----
    Pn = G['perron']
    lh, reach, pz, ns = Pn['half'], Pn['reach'], rout + Pn['out'], Pn['steps']
    qz(b, -lh, 0.0, lh, base + 0.9, pz, GA_GRANITE)  # the landing's wall and parapet
    lip(b, -lh, lh, base + 0.9, pz)
    qy(b, -lh, rout, lh, pz, base, SNOW)

    def flight(b):
        run, rise = (reach - lh) / ns, base / ns
        for i in range(ns):
            x, y = lh + run * i, base - rise * i
            qx(b, x, y - rise, rout, y, pz - 0.3, GA_GRANITE, right=True)
            qy(b, x, rout, x + run, pz - 0.3, y - rise, SNOW)
        # the cheek on the street's side, its top sloping with the steps, snow on it
        b.poly([(lh, 0.0, pz), (reach + 0.3, 0.0, pz), (reach + 0.3, 0.9, pz), (lh, base + 0.9, pz)], GA_GRANITE, (0, 0, 1))
        b.poly([(lh, base + 0.92, pz), (reach + 0.3, 0.92, pz), (reach + 0.3, 0.92, pz - 0.3), (lh, base + 0.92, pz - 0.3)], SNOW, (0.3, 1, 0))
        b.poly([(lh, 0.0, pz - 0.3), (reach + 0.3, 0.0, pz - 0.3), (reach + 0.3, 0.9, pz - 0.3), (lh, base + 0.9, pz - 0.3)], GA_GRANITE, (0, 0, -1))
        qx(b, reach + 0.3, 0.0, pz - 0.3, 0.9, pz, GA_GRANITE, right=True)
    b.mirror_x(flight)

    meta = {
        'width': 2 * half, 'depth': depth, 'front': round(pz, 2), 'height': attic, 'cornice': cor,
        'outline': outline([(-half, 0.0), (-reach - 0.3, 0.0), (-reach - 0.3, pz), (reach + 0.3, pz), (reach + 0.3, 0.0), (half, 0.0), (half, -depth), (-half, -depth)]),
        'middle': {'half': rh, 'out': rout, 'top': attic},
        'door': {'at': [0.0, base, round(rout + E2, 2)], 'width': 2.1, 'height': 5.1},
        'steps': {'landing': {'from': [-lh, rout], 'to': [lh, round(pz, 2)], 'floor': base}, 'flights': [{'top': [s * lh, base, rout + 1.0], 'foot': [s * reach, 0.0, rout + 1.0]} for s in (-1, 1)], 'treads': ns},
    }
    return part.obj('lmGallery'), meta


# ---------- the old Rikshospitalet ----------

HO_BRICK = S('#8a4a3a', 'wall')
HO_BRICK_D = S('#6f3c30', 'wall')
HO_STONE = S('#b9b3a7')
HO_WALL = P('#eeeeee', 'wall')  # the pavilion's plaster
HO_TRIM = P('#ffffff')
HO_TRIM_S = P('#c0c0c0')
HO_GATE = S('#34453a')  # the gate's leaves: dark green
HO_GATE_L = S('#4a5d50')
BARK = S('#3d342c')
BARK_L = S('#57493d')
HOSPITAL = {
    'half': 30.0, 'thick': 0.45, 'wall': 2.3, 'rail': 3.45, 'pier': 3.9,
    'gate': {'at': -8.0, 'half': 2.6, 'width': 3.2, 'springing': 2.5, 'top': 5.6},
    'lodge': {'from': -17.6, 'to': -11.4, 'depth': 5.0, 'eave': 3.5, 'top': 5.7},
    'pavilion': {'from': 6.0, 'to': 20.0, 'front': -9.0, 'depth': 22.0, 'eave': 10.4, 'top': 14.0},
    # the piers, and the bays of railing between them and the lodge and the gate: (from, to)
    'piers': [-30.0, -23.8, 0.5, 6.4, 12.3, 18.2, 24.1, 30.0],
    'bays': [(-30.0, -23.8), (-23.8, -17.6), (-5.4, 0.5), (0.5, 6.4), (6.4, 12.3), (12.3, 18.2), (18.2, 24.1), (24.1, 30.0)],
    'trees': [(-24.0, -7.0, 1.0), (0.5, -6.0, 1.12), (25.5, -8.0, 0.92)],
}


def bare_tree(b, r, x, z, size, seed):
    """A bare tree: a trunk, three boughs, thin branches (flat, seen from the street), snow in the fork."""
    up = lambda dx, y, dz: (x + dx * size, y * size, z + dz * size)
    fork = up(wob(seed, 1.1) * 0.25, 4.2, 0.0)
    r.tube([up(0, 0, 0), fork], [0.34 * size, 0.2 * size], 3, BARK)
    for n, (dx, dy, dz) in enumerate(((-2.3, 8.2, 0.5), (0.4, 9.8, -0.6), (2.6, 7.6, 0.3))):
        tip = up(dx + wob(seed + n, 2.3) * 0.5, dy, dz)
        r.tube([fork, tip], [0.16 * size, 0.03 * size], 3, BARK)
        for m in range(3):  # branches off the bough: slivers
            t = 0.35 + 0.25 * m
            at = tuple(a + (c - a) * t for a, c in zip(fork, tip))
            sd = 1 if (m + n) % 2 else -1
            end = (at[0] + sd * (1.5 + 0.4 * wob(seed + n + m, 4.1)) * size, at[1] + (1.5 + 0.5 * m) * size, at[2] + 0.2 * sd)
            b.poly([(at[0], at[1] - 0.07 * size, at[2]), (at[0], at[1] + 0.07 * size, at[2]), end], BARK_L, (0, 0, 1))
    b.poly([(fork[0] - 0.3 * size, fork[1] + 0.02, fork[2] + 0.22 * size), (fork[0] + 0.3 * size, fork[1] + 0.02, fork[2] + 0.22 * size), (fork[0], fork[1] + 0.3 * size, fork[2] + 0.22 * size)], SNOW, (0, 0.5, 1))


def build_hospital():
    """The old Rikshospitalet's side to Pilestredet: a long wall of red brick with iron railings between its
    piers, the gate lodge, the arched gate (it stands shut), and behind the wall the end of a ward pavilion in pale
    plaster under its hipped roof, three bare trees in the yard."""
    part = Part()
    b, r = part.b, part.r
    H = HOSPITAL
    half, th, wall, rail, pier = H['half'], H['thick'], H['wall'], H['rail'], H['pier']
    gx, gh = H['gate']['at'], H['gate']['half']
    L = H['lodge']
    # the wall is seen from the street and from above it, never from the yard: it has a top and no back
    for x0, x1 in ((-half, L['from']), (L['to'], gx - gh), (gx + gh, half)):
        qz(b, x0, 0.0, x1, wall, 0.0, HO_BRICK)
        qz(b, x0, wall - 0.02, x1, wall + 0.2, 0.08, HO_STONE)
        lip(b, x0, x1, wall + 0.2, 0.08)
        qy(b, x0, -th, x1, 0.08, wall + 0.24, SNOW)
    piers = H['piers']
    for x in piers:  # the piers: brick, a stone cap under snow
        block(b, x - 0.42, x + 0.42, 0.0, pier, -th - 0.12, 0.12, HO_BRICK, skip='k')
        spike(b, [(x - 0.52, pier, -th - 0.2), (x + 0.52, pier, -th - 0.2), (x + 0.52, pier, 0.2), (x - 0.52, pier, 0.2)], (x, pier + 0.45, -th / 2), SNOW)
    inset = lambda x: 0.42 if x in piers else 0.0
    for x0, x1 in H['bays']:  # the railings between them
        for y in (wall + 0.42, rail - 0.12):
            qz(b, x0 + inset(x0), y, x1 - inset(x1), y + 0.07, -th / 2, IRON)
        for k in range(1, 4):
            x = x0 + (x1 - x0) * k / 4
            qz(b, x - 0.035, wall + 0.2, x + 0.035, rail + 0.12, -th / 2 + 0.01, IRON)

    # ----- the gate: an arch of brick, its two leaves shut -----
    gt, gw, gs = H['gate']['top'], H['gate']['width'] / 2, H['gate']['springing']
    arcade(b, gx - gh, gx + gh, gt, gx, gw, gs, 6, 0.25, HO_BRICK)
    arched(b, gx, 0.0, 2 * gw, gs + gw, 0.0, HO_GATE, 6)
    qz(b, gx - 0.05, 0.0, gx + 0.05, gs + gw, 0.03, HO_GATE_L)  # where the leaves meet, and their rails
    for y in (0.9, 2.5):
        qz(b, gx - gw, y, gx + gw, y + 0.14, 0.03, HO_GATE_L)
    qz(b, gx - gh - 0.15, gt - 0.02, gx + gh + 0.15, gt + 0.3, 0.4, HO_STONE)
    lip(b, gx - gh - 0.15, gx + gh + 0.15, gt + 0.3, 0.4)
    for s in (1, -1):
        qx(b, gx + s * gh, 0.0, -th - 0.3, gt, 0.25, HO_BRICK, right=s > 0)
    qy(b, gx - gh - 0.15, -th - 0.3, gx + gh + 0.15, 0.4, gt + 0.32, SNOW)

    # ----- the gate lodge -----
    lx0, lx1, ld, le, lt = L['from'], L['to'], L['depth'], L['eave'], L['top']
    block(b, lx0, lx1, 0.0, le, -ld, 0.1, HO_BRICK, skip='k')
    qz(b, lx0, 0.0, lx1, 0.5, 0.16, HO_BRICK_D)
    for a, x in enumerate((lx0 + 1.5, lx1 - 1.5)):
        window(b, x, 1.2, 1.0, 1.5, 1700.0 + 3 * a, 0.1, sur=0.14, frame=HO_STONE, sill=True)
    qx(b, lx1 + 0.03, 0.0, -3.4, 2.2, -2.4, GA_DOOR, right=True)  # its door, to the gateway
    e, mx = le + 0.02, (lx0 + lx1) / 2
    eav = [(lx0 - 0.35, e, 0.45), (lx1 + 0.35, e, 0.45), (lx1 + 0.35, e, -ld - 0.35), (lx0 - 0.35, e, -ld - 0.35)]
    rid = [(mx - 0.9, lt, -ld / 2), (mx + 0.9, lt, -ld / 2)]
    b.poly([eav[0], eav[1], rid[1], rid[0]], SNOW, (0, 1, 0.5))
    b.poly([eav[2], eav[3], rid[0], rid[1]], SNOW, (0, 1, -0.5))
    b.poly([eav[1], eav[2], rid[1]], SNOW, (0.5, 1, 0))
    b.poly([eav[3], eav[0], rid[0]], SNOW, (-0.5, 1, 0))
    qz(b, lx0 - 0.35, e - 0.14, lx1 + 0.35, e + 0.06, 0.46, LIP)
    block(b, mx + 1.0, mx + 1.6, lt - 0.9, lt + 0.9, -ld / 2 - 0.3, -ld / 2 + 0.3, HO_BRICK_D, top=SNOW, skip='k')

    # ----- the ward pavilion's end, behind the wall -----
    Pv = H['pavilion']
    px0, px1, pz, pd, pe, pt = Pv['from'], Pv['to'], Pv['front'], Pv['depth'], Pv['eave'], Pv['top']
    pm, pw = (px0 + px1) / 2, (px1 - px0) / 2

    def face(b, x0, x1, axes, seed, c0, c1, rich):
        qz(b, x0, 0.0, x1, pe - 0.5, 0.0, HO_WALL)
        if rich:
            qz(b, x0 - 0.08, 0.0, x1 + 0.08, 0.9, 0.08, GRANITE)
        qz(b, x0, 4.3, x1, 4.5, 0.08, HO_TRIM)
        strip(b, c0, c1, [(0.0, pe - 0.5), (0.5, pe - 0.2), (0.5, pe)], [HO_TRIM_S, HO_TRIM])
        qz(b, c0, pe - 0.02, c1, pe + 0.16, 0.52, LIP)
        for a, x in enumerate(axes):
            for n, y in enumerate((1.5, 5.0, 7.9)):
                h = 2.0 if n < 2 else 1.7
                if rich:
                    window(b, x, y, 1.15, h, seed + 5 * a + n, 0.0, sur=0.15, frame=HO_TRIM)
                else:
                    qz(b, x - 0.55, y, x + 0.55, y + h, E1, pane(seed + 5 * a + n, lit=0.0))
    part.faced((pm, 0.0, pz), 0.0, lambda b, r: face(b, -pw, pw, (-4.8, -1.6, 1.6, 4.8), 1750.0, -pw - 0.5, pw + 0.5, True))
    part.faced((px1, 0.0, pz - pd / 2), 90.0, lambda b, r: face(b, -pd / 2, pd / 2, (-6.2, 0.0, 6.2), 1800.0, -pd / 2, pd / 2, False))
    part.faced((px0, 0.0, pz - pd / 2), -90.0, lambda b, r: face(b, -pd / 2, pd / 2, (-6.2, 0.0, 6.2), 1850.0, -pd / 2, pd / 2, False))
    e = pe + 0.12
    ev = [(px0 - 0.5, e, pz + 0.5), (px1 + 0.5, e, pz + 0.5), (px1 + 0.5, e, pz - pd), (px0 - 0.5, e, pz - pd)]
    rd = [(pm, pt, pz - pw), (pm, pt, pz - pd + pw)]
    b.poly([ev[0], ev[1], rd[0]], SNOW, (0, 1, 0.5))
    b.poly([ev[1], ev[2], rd[1], rd[0]], SNOW, (0.5, 1, 0))
    b.poly([ev[3], ev[0], rd[0], rd[1]], SNOW, (-0.5, 1, 0))
    b.poly([ev[2], ev[3], rd[1]], SNOW, (0, 1, -0.5))
    for n, (x, z, size) in enumerate(H['trees']):
        bare_tree(b, r, x, z, size, 1900.0 + 13 * n)

    meta = {
        'width': 2 * half, 'depth': round(pd - pz, 2), 'height': pt,
        # what the car can hit is the wall: `outline`; the lodge and the pavilion stand behind it
        'outline': outline([(-half, 0.12), (half, 0.12), (half, -th - 0.12), (-half, -th - 0.12)]),
        'wall': {'top': wall, 'railing': rail, 'piers': {'x': piers, 'top': pier}, 'thick': th},
        # the gate stands shut: nothing drives through it
        'gateway': {'at': [gx, 0.0, 0.0], 'width': 2 * gw, 'springing': gs, 'height': round(gs + gw, 2), 'top': gt, 'shut': True, 'through': False},
        'lodge': {'outline': box_outline(lx0, lx1, -ld, 0.1), 'eave': le, 'top': lt},
        'pavilion': {'outline': box_outline(px0, px1, pz - pd, pz), 'eave': pe, 'top': pt},
        'trees': [{'at': [x, 0.0, z], 'height': round(10.0 * size, 1)} for x, z, size in H['trees']],
    }
    return part.obj('lmHospital'), meta


# ---------- the brewery on Pilestredet ----------

BR_BRICK = S('#8c4b3a', 'wall')
BR_FIELD = S('#733c30', 'wall')  # the blind arches' fields: darker, as if set back
BR_PALE = S('#c4ab8c')  # the paler brick of the bands and the arches
BR_PALE_S = S('#9d8870')
BR_PLINTH = S('#6d6862', 'wall')
BR_DOOR = S('#3f352b')
BR_INSIDE = S('#4a3028')  # the gateway's walls, out of the light
BR_SOOT = S('#2a2522')
BREWERY = {
    'half': 35.0, 'depth': 12.0, 'eave': 9.4, 'ridge': 12.0,
    'gate': {'at': -6.0, 'half': 4.5, 'out': 0.3, 'width': 3.2, 'springing': 2.6, 'top': 12.6, 'turret': 15.8},
    'gable': {'at': 22.0, 'half': 5.0, 'out': 0.6, 'top': 15.2, 'steps': [(5.0, 9.7), (3.7, 11.2), (2.4, 12.7), (1.1, 14.0)]},
    'stretches': [(-35.0, -10.5, 6), (-1.5, 17.0, 4), (27.0, 35.0, 2)],
    'chimney': {'at': (-23.0, -21.0), 'base': 6.0, 'top': 38.0, 'radius': 1.5},
}


def build_brewery():
    """The brewery on Pilestredet: seventy metres of red brick, a blind arch and a round-headed window to every bay
    between its pilaster strips, a corbelled cornice in paler brick; the gate block between two slender turrets,
    its gateway open right through to the yard; a stepped gable with a hoist over the loading door; behind, the tall
    round chimney."""
    part = Part()
    b, r = part.b, part.r
    Bw = BREWERY
    half, depth, eave, ridge = Bw['half'], Bw['depth'], Bw['eave'], Bw['ridge']
    for n, (x0, x1, bays) in enumerate(Bw['stretches']):
        qz(b, x0 - (0.08 if x0 <= -half else 0.0), 0.0, x1 + (0.08 if x1 >= half else 0.0), 0.9, 0.08, BR_PLINTH)
        qz(b, x0, 0.0, x1, eave - 0.55, 0.0, BR_BRICK)
        qz(b, x0, 4.95, x1, 5.2, 0.1, BR_PALE)
        lip(b, x0, x1, 5.2, 0.1)
        strip(b, x0, x1, [(0.0, eave - 0.55), (0.45, eave - 0.2), (0.45, eave)], [BR_PALE_S, BR_PALE])  # the corbelled cornice
        qz(b, x0, eave - 0.02, x1, eave + 0.16, 0.47, LIP)
        b.poly([(x0, eave + 0.1, 0.47), (x1, eave + 0.1, 0.47), (x1, ridge, -depth / 2), (x0, ridge, -depth / 2)], SNOW, (0, 1, 0.5))
        wd = (x1 - x0) / bays
        for k in range(bays + 1):
            x = x0 + wd * k
            qz(b, max(x - 0.3, x0), 0.9, min(x + 0.3, x1), eave - 0.55, 0.12, BR_BRICK)  # a pilaster strip
        for k in range(bays):
            x, key = x0 + wd * (k + 0.5), 2000.0 + 40 * n + 7 * k
            arched(b, x, 0.9, wd - 1.5, 3.6, 0.03, BR_FIELD)  # the blind arch
            qz(b, x - 0.5, 1.9, x + 0.5, 3.0, 0.06, GLASS[int(key) % 5])
            awindow(b, x, 5.75, 1.4, 2.5, key + 1.3, 0.0, sur=0.2, frame=BR_PALE)
            lip(b, x - 0.9, x + 0.9, 5.63, E2 + 0.06)

    # ----- the gate block -----
    Gt = Bw['gate']
    gx, gh, gout, gw, gs, gtop = Gt['at'], Gt['half'], Gt['out'], Gt['width'] / 2, Gt['springing'], Gt['top']
    arcade(b, gx - gh, gx + gh, gtop, gx, gw, gs, 6, gout, BR_BRICK)
    inner, outer = arch_line(gx, gs, gw, 6), arch_line(gx, gs, gw + 0.4, 6)
    for k in range(6):  # the arch's ring, in paler brick
        b.poly([(inner[k][0], inner[k][1], gout + 0.04), (inner[k + 1][0], inner[k + 1][1], gout + 0.04), (outer[k + 1][0], outer[k + 1][1], gout + 0.04), (outer[k][0], outer[k][1], gout + 0.04)], BR_PALE, (0, 0, 1))
    reveal(r, gx, gw, gs, 6, gout, -depth, BR_INSIDE)
    part.faced((gx, 0.0, -depth), 180.0, lambda b, r: arcade(b, -gh, gh, gtop, 0.0, gw, gs, 6, 0.0, BR_BRICK))
    for s in (1, -1):
        awindow(b, gx + s * 1.15, 6.3, 1.3, 3.0, 2200.0 + s, gout, sur=0.2, frame=BR_PALE)
        qx(b, gx + s * gh, 0.0, -depth, gtop, gout, BR_BRICK, right=s > 0)  # its sides
        tx = gx + s * (gh - 0.55)  # a turret at each corner
        block(b, tx - 0.6, tx + 0.6, 0.0, gtop + 1.6, gout - 0.5, gout + 0.25, BR_BRICK)
        qz(b, tx - 0.6, gtop + 1.0, tx + 0.6, gtop + 1.25, gout + 0.27, BR_PALE)
        spike(b, [(tx - 0.72, gtop + 1.6, gout - 0.62), (tx + 0.72, gtop + 1.6, gout - 0.62), (tx + 0.72, gtop + 1.6, gout + 0.37), (tx - 0.72, gtop + 1.6, gout + 0.37)],
              (tx, Gt['turret'], gout - 0.12), SNOW)
    lip(b, gx - 2.0, gx + 2.0, 6.18, gout + E2 + 0.06)  # the pair's one sill
    qz(b, gx - gh, 10.3, gx + gh, 10.55, gout + 0.1, BR_PALE)
    lip(b, gx - gh, gx + gh, 10.55, gout + 0.1)
    strip(b, gx - gh + 1.15, gx + gh - 1.15, [(0.0, gtop - 0.6), (0.28, gtop - 0.25), (0.28, gtop)], [BR_PALE_S, BR_PALE], gout)
    qz(b, gx - gh + 1.15, gtop - 0.02, gx + gh - 1.15, gtop + 0.16, gout + 0.3, LIP)
    qy(b, gx - gh, -depth, gx + gh, gout, gtop + 0.1, SNOW)

    # ----- the stepped gable, the loading door under the hoist -----
    Gb = Bw['gable']
    cx, ch, cout, ctop, steps = Gb['at'], Gb['half'], Gb['out'], Gb['top'], Gb['steps']
    right = [(ch, 0.0), (ch, steps[0][1])]
    for i in range(1, len(steps)):
        right += [(steps[i][0], steps[i - 1][1]), (steps[i][0], steps[i][1])]
    right += [(0.55, steps[-1][1]), (0.55, ctop)]
    shape = right + [(-x, y) for x, y in right[::-1]]
    b.poly([(cx + x, y, cout) for x, y in shape], BR_BRICK, (0, 0, 1))
    edges = [(steps[i][0], steps[i - 1][0], steps[i - 1][1]) for i in range(1, len(steps))] + [(0.55, steps[-1][0], steps[-1][1])]
    for s in (1, -1):
        for xa, xb, y in edges:  # snow on every step
            qz(b, cx + min(s * xa, s * xb), y - 0.02, cx + max(s * xa, s * xb), y + 0.14, cout + 0.02, LIP)
        qx(b, cx + s * ch, 0.0, 0.0, eave + 0.3, cout, BR_BRICK, right=s > 0)
        b.poly([(cx + s * ch, eave + 0.1, cout), (cx, ridge + 1.4, cout), (cx, ridge + 1.4, -depth / 2), (cx + s * ch, eave + 0.1, -depth / 2 + 3.0)], SNOW, (s * 0.5, 1, 0))  # the roof behind it
    qz(b, cx - 0.55, ctop - 0.02, cx + 0.55, ctop + 0.14, cout + 0.02, LIP)
    qz(b, cx - ch, 0.0, cx + ch, 0.9, cout + 0.08, BR_PLINTH)
    qz(b, cx - ch, 4.95, cx + ch, 5.2, cout + 0.1, BR_PALE)
    lip(b, cx - ch, cx + ch, 5.2, cout + 0.1)
    arched(b, cx, 0.0, 2.6, 4.0, cout + E1, BR_PALE)  # the loading door
    arched(b, cx, 0.0, 2.2, 3.75, cout + E2, BR_DOOR)
    for s in (1, -1):
        awindow(b, cx + s * 2.9, 5.75, 1.4, 2.5, 2300.0 + s, cout, sur=0.2, frame=BR_PALE)
        lip(b, cx + s * 2.9 - 0.9, cx + s * 2.9 + 0.9, 5.63, cout + E2 + 0.06)
    qz(b, cx - 0.75, 6.0, cx + 0.75, 8.3, cout + E1, BR_DOOR)  # the loft's hatches, one over the other
    qz(b, cx - 0.6, 10.2, cx + 0.6, 12.0, cout + E1, BR_DOOR)
    block(b, cx - 0.12, cx + 0.12, 12.5, 12.78, cout, cout + 1.7, BR_SOOT, top=SNOW, bottom=BR_SOOT, skip='k')  # the hoist's beam
    for s in (1, -1):
        b.poly([(cx, 12.5, cout + 1.5), (cx, 12.5, cout + 0.1), (cx, 11.4, cout + 0.02)], BR_SOOT, (s, 0, 0))  # its strut
    qz(b, cx - 0.025, 9.4, cx + 0.025, 12.5, cout + 1.5, BR_SOOT)  # the rope, and the hook's block
    qz(b, cx - 0.12, 9.1, cx + 0.12, 9.45, cout + 1.5, BR_SOOT)

    # ----- the ends, the back, the chimney -----
    for s in (1, -1):
        b.poly([(s * half, 0.0, 0.0), (s * half, 0.0, -depth), (s * half, eave, -depth), (s * half, ridge + 0.6, -depth / 2), (s * half, eave, 0.0)], BR_BRICK, (s, 0, 0))
    for x0, x1 in ((-half, gx - gh), (gx + gh, half)):
        b.poly([(x0, 0.0, -depth), (x1, 0.0, -depth), (x1, eave, -depth), (x0, eave, -depth)], BR_BRICK, (0, 0, -1))
        b.poly([(x0, eave + 0.1, -depth), (x1, eave + 0.1, -depth), (x1, ridge, -depth / 2), (x0, ridge, -depth / 2)], SNOW, (0, 1, -0.5))
    Ch = Bw['chimney']
    kx, kz = Ch['at']
    kb, kt, kr = Ch['base'], Ch['top'], Ch['radius']
    block(b, kx - 2.0, kx + 2.0, 0.0, kb, kz - 2.0, kz + 2.0, BR_BRICK, top=SNOW)
    r.stack([(kx, kb, kz, kr, kr), (kx, kt - 2.6, kz, 0.95, 0.95), (kx, kt - 1.9, kz, 1.2, 1.2), (kx, kt - 0.5, kz, 1.2, 1.2), (kx, kt, kz, 1.05, 1.05)], 8,
            [BR_BRICK, BR_PALE_S, BR_PALE, BR_BRICK], top=BR_SOOT)

    meta = {
        'width': 2 * half, 'depth': depth, 'height': ridge, 'eave': eave,
        # the gateway is open between two boxes: `outline` is the whole block, `outlines` the two the car can hit
        'outline': box_outline(-half, half, -depth, 0.0),
        'outlines': [outline([(-half, 0.0), (gx - gw, 0.0), (gx - gw, -depth), (-half, -depth)]),
                     outline([(gx + gw, 0.0), (cx - ch, 0.0), (cx - ch, cout), (cx + ch, cout), (cx + ch, 0.0), (half, 0.0), (half, -depth), (gx + gw, -depth)])],
        # the gateway is open right through: a lorry backs out of it
        'gateway': {'at': [gx, 0.0, 0.0], 'width': 2 * gw, 'springing': gs, 'height': round(gs + gw, 2), 'through': True, 'shut': False,
                    'from': [gx, 0.0, round(gout, 2)], 'to': [gx, 0.0, -depth], 'block': {'half': gh, 'top': gtop, 'turrets': Gt['turret']}},
        'gable': {'at': [cx, 0.0, cout], 'half': ch, 'top': ctop, 'hoist': [cx, 12.5, round(cout + 1.5, 2)]},
        # the smoke is the code's: it leaves the chimney's mouth
        'chimney': {'at': [kx, 0.0, kz], 'top': [kx, kt, kz], 'radius': 1.05, 'base': {'half': 2.0, 'top': kb}},
    }
    return part.obj('lmBrewery'), meta


# ---------- everything ----------

BUILDERS = [('lmPalace', build_palace), ('lmPalaceTerrace', build_terrace), ('lmStatue', build_statue), ('lmUniversity', build_university),
            ('lmUniversityWing', build_university_wing), ('lmClockFace', build_clock), ('lmSquareRing', build_square_ring), ('lmTheatre', build_theatre),
            ('lmGallery', build_gallery), ('lmHospital', build_hospital), ('lmBrewery', build_brewery)]
META = {}


def build():
    parts, info = {}, {}
    for name, fn in BUILDERS:
        parts[name], info[name] = fn()
    dk.bake_all(parts)
    for name, obj in parts.items():
        info[name]['top'] = round(max(v.co.z for v in obj.data.vertices), 2)
    META.clear()
    META.update({'parts': info, 'tints': TINTS})
    return parts, {'driveLandmarks': dict(META)}


# ---------- check pictures ----------

def terraced_ground(shown, at=(0.0, 0.0, 74.0)):
    """Slottsplassen's ground for a picture: level to the balustrade, a bank of snow below it, the lower ground."""
    b = B()
    R, fall = TERRACE['radius'] - 0.5, TERRACE['rise'] * TERRACE['steps']
    a0 = math.asin(TERRACE['opening'] / TERRACE['radius'])
    n = 24
    arc = lambda rr, y, lo, hi: [(at[0] + rr * math.sin(lo + (hi - lo) * k / n), y, at[2] + rr * math.cos(lo + (hi - lo) * k / n)) for k in range(n + 1)]
    b.poly([(-400.0, 0.0, -400.0), (400.0, 0.0, -400.0), (400.0, 0.0, at[2])] + arc(R, 0.0, math.pi / 2, -math.pi / 2) + [(-400.0, 0.0, at[2])], S('#e6eaf0'), (0, 1, 0))
    for lo, hi in ((a0, math.pi / 2), (-math.pi / 2, -a0)):
        b.sheet([arc(R, 0.0, lo, hi), arc(R + 7.0, -fall, lo, hi)], S('#dfe4ec'), (0, 1, 0))
    for s in (1, -1):
        b.poly([(at[0] + s * 400.0, 0.0, at[2]), (at[0] + s * R, 0.0, at[2]), (at[0] + s * (R + 7.0), -fall, at[2]), (at[0] + s * 400.0, -fall, at[2])], S('#dfe4ec'), (0, 0, 1))
    b.poly([(-400.0, -fall, -400.0), (400.0, -fall, -400.0), (400.0, -fall, 600.0), (-400.0, -fall, 600.0)], S('#e6eaf0'), (0, 1, 0))
    shown.append(dk.bake(b.obj('ground')))


def check_pictures(parts, folder):
    Pic = lambda file, objs, d, **kw: dk.shot(os.path.join(folder, file), objs, d, **kw)
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, **kw)
    shown = []
    tint = lambda name: TINTS.get(name, '#d8d0c0')
    for name in parts:  # every part alone, from all round
        o = dk.put(shown, parts[name], paint=tint(name))
        Pic(f'lm-{name}-front.png', [o], (0.0, 0.03, 1.0), width=1800)
        Pic(f'lm-{name}-a.png', [o], (0.55, 0.3, 1.0), width=1500)
        Pic(f'lm-{name}-b.png', [o], (-1.0, 0.35, 0.45), width=1300)
        Pic(f'lm-{name}-c.png', [o], (-0.6, 0.5, -1.0), width=1300)
        Pic(f'lm-{name}-d.png', [o], (1.0, 0.25, -0.5), width=1300)
        dk.clear(shown)
    import drive_cars
    import drive_town

    def mirrored(o):
        """A part's mirrored twin in a picture (its light is the unmirrored one's: near enough for a picture)."""
        o.scale = (-1.0, 1.0, 1.0)
        return o
    cars = drive_cars.build()[0]
    town = drive_town.build()[0]
    for o in list(cars.values()) + list(town.values()):
        o.hide_render = True

    # Slottsplassen: the Palace, the statue 74 m before its wall on the terrace's half ring, the car on the apron
    if 'lmPalace' in parts:
        def square(car_at, car_turn, ground=True):
            dk.put(shown, parts['lmPalace'], paint=tint('lmPalace'))
            dk.put(shown, parts['lmStatue'], (0.0, 0.0, 74.0))
            dk.put(shown, parts['lmPalaceTerrace'], (0.0, 0.0, 74.0))
            drive_cars.stand_limo(shown, cars, car_at, car_turn)
            if ground:
                dk.ground(shown)
        square((0.0, 0.0, 10.2), 180.0)
        View('lm-slottsplassen-chase.png', (7.2, 2.5, 10.2), (-14.0, 2.6, 8.0), show=shown)
        View('lm-slottsplassen-door.png', (5.5, 1.7, 16.5), (-1.5, 2.6, 4.0), show=shown)
        View('lm-slottsplassen-arcade.png', (17.5, 1.7, 5.0), (0.0, 2.6, 3.0), fov=50, show=shown)
        View('lm-slottsplassen-above.png', (-48.0, 62.0, 150.0), (0.0, 6.0, 36.0), fov=44, show=shown)
        View('lm-slottsplassen-square.png', (22.0, 1.7, 58.0), (-4.0, 9.0, 0.0), show=shown)
        dk.clear(shown)
        # the car as the route starts it: on the square, pointing down the hill, the camera behind it
        square((7.0, 0.0, 34.0), -90.0)
        View('lm-slottsplassen-start.png', (7.0, 2.5, 27.5), (5.0, 3.2, 74.0), show=shown)
        View('lm-slottsplassen-back.png', (7.0, 2.5, 40.5), (2.0, 6.0, 0.0), show=shown)
        View('lm-statue-near.png', (10.0, 1.6, 86.0), (0.0, 6.5, 74.0), fov=50, show=shown)
        dk.clear(shown)
        # the opening's first shot: from the foot of the hill, the ground falling away below the terrace
        square((0.0, 0.0, 10.2), 180.0, ground=False)
        terraced_ground(shown)
        View('lm-slottsplassen-hill.png', (5.0, 0.2, 172.0), (0.0, 9.0, 40.0), fov=26, show=shown)
        View('lm-slottsplassen-steps.png', (9.0, -0.2, 116.0), (0.0, 4.0, 74.0), fov=50, show=shown)
        dk.clear(shown)

    # the University from Karl Johans gate: the middle building across its square, a side building at each hand
    if 'lmUniversity' in parts:
        (wx, _, wz) = UNIVERSITY['wings'][1]['at']
        dk.put(shown, parts['lmUniversity'], paint=tint('lmUniversity'))
        dk.put(shown, parts['lmUniversityWing'], (-wx, 0.0, wz), paint=tint('lmUniversityWing'))
        dk.put(shown, parts['lmClockFace'], (-wx, 0.0, wz))
        mirrored(dk.put(shown, parts['lmUniversityWing'], (wx, 0.0, wz), paint=tint('lmUniversityWing')))
        drive_cars.stand_limo(shown, cars, (-30.0, 0.0, wz + 12.0), 90.0)
        dk.ground(shown)
        View('lm-university-street.png', (0.0, 1.7, wz + 12.0), (0.0, 8.0, 0.0), fov=62, show=shown)
        View('lm-university-car.png', (-36.5, 2.5, wz + 12.0), (-4.0, 6.0, wz - 20.0), show=shown)
        View('lm-university-clock.png', (-62.0, 2.5, wz + 12.0), (-47.0, 7.0, wz), fov=50, show=shown)
        View('lm-university-porch.png', (9.0, 1.7, 22.0), (0.0, 7.0, 0.0), fov=55, show=shown)
        View('lm-university-above.png', (-70.0, 60.0, 130.0), (0.0, 5.0, 20.0), fov=40, show=shown)
        View('lm-university-corner.png', (62.0, 2.5, wz + 10.0), (47.0, 6.0, wz - 10.0), fov=60, show=shown)
        dk.clear(shown)

    # St. Olavs plass: one piece from each end, then four pieces where the game stands them (half a metre out from
    # the ring's radius), the places of two left open where streets leave; five heaps of snow in the middle
    if 'lmSquareRing' in parts:
        R = RING['inner'] + RING['pavement']
        dk.put(shown, parts['lmSquareRing'], (0.0, 0.0, 0.0), 0.0, paint='#c4a468')
        dk.ground(shown)
        for sd, tag in ((1, 'a'), (-1, 'b')):
            View('lm-ring-end-%s.png' % tag, (sd * 42.5, 1.5, 12.4), (sd * 16.5, 7.0, -2.6), fov=50, show=shown)
            View('lm-ring-corner-%s.png' % tag, (sd * 30.0, 6.0, 30.0), (sd * 14.0, 7.0, 1.0), fov=50, show=shown)
        dk.clear(shown)
        Rg, gaps = R + 0.5, (0, 2)
        place = lambda k, rad, y=0.0: (-rad * math.sin(math.radians(60.0 * k)), y, R - rad * math.cos(math.radians(60.0 * k)))
        for k in range(6):
            if k not in gaps:
                dk.put(shown, parts['lmSquareRing'], place(k, Rg), 60.0 * k, paint=['#c4a468', '#b9b2a2', '#c9b48c', '#a9a08e', '#cfc0a0', '#b7a57f'][k])
        for k in range(5):
            a = math.radians(72.0 * k + 20.0)
            dk.put(shown, town['snowHeap'], (4.2 * math.sin(a), 0.0, R + 4.2 * math.cos(a)), 72.0 * k)
        drive_cars.stand_limo(shown, cars, (17.0 * math.sin(math.radians(140.0)), 0.0, R - 17.0 * math.cos(math.radians(140.0))), 140.0 + 180.0)
        dk.ground(shown)
        View('lm-ring-above.png', (30.0, 70.0, R + 62.0), (0.0, 4.0, R), fov=44, show=shown)
        for k, tag in zip(gaps, 'ab'):  # from a car's height, 40 m down each street, and from 25 m
            View('lm-ring-street-%s.png' % tag, place(k, Rg + 40.0, 1.5), (0.0, 6.0, R), fov=62, show=shown)
            View('lm-ring-near-%s.png' % tag, place(k, Rg + 25.0, 1.5), (0.0, 6.0, R), fov=62, show=shown)
        View('lm-ring-car.png', (17.0 * math.sin(math.radians(165.0)) + 1.0, 2.5, R - 17.0 * math.cos(math.radians(165.0)) + 2.0), (-6.0, 5.0, R - 26.0), show=shown)
        View('lm-ring-eye.png', (0.0, 1.7, R + 8.0), (0.0, 6.5, 0.0), fov=62, show=shown)
        dk.clear(shown)

    def beside(name, front, eye, target, file, fov=62.0, at=None, tint_front=1):
        """A landmark from the street at the car's height, a house front of the town beside it for scale."""
        o = dk.put(shown, parts[name], paint=tint(name))
        info = META['parts'][name]
        fw = drive_town.META['fronts'][front]['width']
        drive_town.lay_front(shown, town, front, at or (info['width'] / 2 + fw / 2 + 0.2, 0.0, 0.0), 0.0, tint_front)
        dk.ground(shown)
        View(file, eye, target, fov=fov, show=shown)
        return o

    if 'lmTheatre' in parts:
        beside('lmTheatre', 'frontA', (0.0, 1.5, 44.0), (-2.0, 9.0, 0.0), 'lm-theatre-street.png')
        View('lm-theatre-front.png', (-52.0, 1.6, 6.0), (-23.0, 8.0, -12.0), fov=55, show=shown)
        View('lm-theatre-west.png', (44.0, 1.6, 26.0), (10.0, 9.0, -8.0), fov=55, show=shown)
        View('lm-theatre-above.png', (-50.0, 46.0, 50.0), (0.0, 8.0, -10.0), fov=40, show=shown)
        dk.clear(shown)

    if 'lmGallery' in parts:
        beside('lmGallery', 'frontB', (4.0, 1.5, 34.0), (6.0, 8.0, 0.0), 'lm-gallery-street.png', fov=66)
        View('lm-gallery-door.png', (-13.0, 1.5, 13.0), (0.0, 7.0, 0.0), fov=60, show=shown)
        View('lm-gallery-along.png', (-34.0, 1.5, 7.0), (0.0, 8.0, -2.0), fov=55, show=shown)
        View('lm-gallery-above.png', (40.0, 40.0, 44.0), (0.0, 8.0, -5.0), fov=40, show=shown)
        dk.clear(shown)
    if 'lmHospital' in parts:
        beside('lmHospital', 'frontC', (6.0, 1.5, 24.0), (8.0, 5.0, 0.0), 'lm-hospital-street.png', fov=66)
        View('lm-hospital-gate.png', (-2.0, 1.5, 9.0), (-10.0, 2.6, 0.0), fov=60, show=shown)
        View('lm-hospital-along.png', (-36.0, 1.5, 6.0), (0.0, 4.0, -3.0), fov=55, show=shown)
        View('lm-hospital-above.png', (-30.0, 36.0, 44.0), (0.0, 4.0, -8.0), fov=42, show=shown)
        dk.clear(shown)
    if 'lmBrewery' in parts:
        beside('lmBrewery', 'frontD', (-4.0, 1.5, 30.0), (0.0, 9.0, 0.0), 'lm-brewery-street.png', fov=70)
        View('lm-brewery-gate.png', (-1.0, 1.5, 11.0), (-6.0, 4.0, 0.0), fov=62, show=shown)
        View('lm-brewery-gable.png', (12.0, 1.5, 14.0), (22.0, 8.0, 0.0), fov=62, show=shown)
        View('lm-brewery-along.png', (-46.0, 1.5, 9.0), (-10.0, 12.0, -8.0), fov=62, show=shown)
        View('lm-brewery-above.png', (30.0, 50.0, 60.0), (-5.0, 8.0, -10.0), fov=42, show=shown)
        View('lm-brewery-through.png', (-6.0, 1.5, -22.0), (-6.0, 2.0, 0.0), fov=55, show=shown)
        dk.clear(shown)
