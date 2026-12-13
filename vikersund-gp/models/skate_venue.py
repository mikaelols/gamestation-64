# Bislett stadion, Oslo 1952, round the speed skating oval (vikersund-gp/models/SKATE-MODELS.md): the terraces
# and their packed crowd, the long roofed stand, the small roofed stand opposite, the pale corner building with
# the Olympic rings and the lettering, the speaker's pavilion, floodlight masts, lamp posts, flags.
#
# Every part is in the WORLD's frame, the one mods/skate-world.js lays the oval out in: metres, +y up, the oval's
# middle at the origin, the ice at y = 0. The straights run along x from -50 to 50 at z = -28 (the home straight)
# and z = +28 (the back straight); the turns are half circles of radius 28 round (50, 0) and (-50, 0). A place on
# the oval is a phase p (0 to 400: 0 is the finish line at (50, -28), then turn 1, the back straight, turn 2, the
# home straight) and an offset d outwards from that centre line. `at` is the same function as the code's.
# The ice and its lines are drawn by the code. The snow is here, in skTerraces: the banks along the lanes (rounded,
# uneven, and big enough to hold the flat strips the code used to draw in their place), the snow of the infield,
# and the bank round the inner rink.
#
# The layout, from the owner's photographs: the roofed stand along the home straight, open terraces along the back
# straight with a small roofed stand mid-way, the corner building wrapped round turn 1 (its middle faces +x), open
# terraces and the speaker's pavilion round turn 2.
#
# Colour is in the corners and everything is `solid` (vgpm.shade). skCrowd and skCrowdRim are pictures the code
# paints (a crowd), and carry texture coordinates; they are white, so the picture is the colour.

import math
import os
import bpy
import vgpm
import alpine_venue as venue
from vgpm import Builder, Kit, shade

BUDGET = {'skTerraces': 4200, 'skCrowd': 400, 'skCrowdRim': 280, 'skRoofs': 2400, 'skBuilding': 5200, 'skRings': 660,
          'skLettering': 2200, 'skPavilion': 160, 'skMasts': 500, 'skMastLamps': 140, 'skLamps': 320, 'skLampGlobes': 540,
          'skFlags': 2000}

S = lambda colour: shade('solid', colour)
SNOW = '#f1f4f8'
WALL = '#cfc8bb'
PALE = '#dcd6c9'
DARK = '#3b3936'
GLASS = '#3d4750'
STEEL = '#5d646c'

# the oval (as in mods/skate-world.js)
R0 = 28.0
HALF = 50.0
# the bowl, as offsets from the oval's centre line and heights
APRON = 4.9  # where the trodden snow round the ice starts
FRONT = 8.6  # the wall in front of the crowd
FRONT_H = 1.1
SLOPE = (8.95, 30.6)  # the terraces: from, to
RIM_Y = 9.6  # the walk along the top
RIM = 33.0  # the parapet behind it
OUTER = 33.5  # the outer wall
PARAPET_Y = 10.7
STAND_WALL_Y = 12.6  # the roofed stand's back wall
CROWD_UP = (0.9, 1.3)  # the crowd's heads over the terrace: at the front, at the back
CROWD_FROM = 10.3  # where the crowd's sheet starts: in front of it the code stands two rows of people (skFanA, B, C)
FRONT_ROWS = (9.25, 9.85)  # where those rows stand
FAN_SPACING = 0.6
# the snowbanks along the lanes: (inner edge, outer edge, least height) of the flat strip each must hold
BANKS = {'inner': (-4.72, -4.28, 0.37), 'middle': (-0.22, 0.22, 0.32), 'outer': (4.28, 4.82, 0.42)}
RINK = (28.0, 13.2)  # the inner rink: half its length and width, to the inside of its bank
TURN_SEG = 24  # pieces in a turn
BAYS_TURN, BAYS_STRAIGHT = 6, 5  # the crowd's picture repeats this many times round a turn, along a straight
# the roofed stand along the home straight
ROOF = (17.0, 15.0, 35.0, 12.8)  # the roof's top: front (d, y), back (d, y)
# the corner building, round turn 1
B_CENTRE = (HALF, 0.0)
B_FACETS = [-45.0, -30.0, -15.0, 0.0, 15.0, 30.0, 45.0]  # the middle of each straight front, degrees from +x
B_HALF = 7.5
B_OUT = R0 + 41.5  # the corners of the fronts, from the turn's centre
B_DIST = B_OUT * math.cos(math.radians(B_HALF))  # the fronts, from the turn's centre
B_WIDTH = 2 * B_OUT * math.sin(math.radians(B_HALF))
B_TOP = PARAPET_Y
RINGS_Y = 8.72
RING_R = (0.66, 0.5)
SIGN_Y = 4.4
SIGN_W = 12.6
SIGN = 'DE VI. OLYMPISKE VINTERLEKER, 1952'
OPENING = (7.2, 3.5)  # the entrance: half its width, its height
# the speaker's pavilion, in the crowd at the far end
PAVILION = (-HALF - R0 - 21.0, 0.0)
MAST_H = 30.0
MASTS = [(x, s) for s in (-1, 1) for x in (-45.0, -15.0, 15.0, 45.0)]  # x, and which straight: -1 home, 1 back
MAST_D = 35.0
LAMPS = [-45.0 + 9.0 * k for k in range(11)]  # the lamp posts on the corner building's roof: degrees from +x
LAMP_R = R0 + 34.4
LAMP_Y = RIM_Y + 2.95


def at(p, d=0.0):
    """A place on the oval: ((x, z), (ox, oz)) where o points outwards."""
    p %= 400.0
    r = R0 + d
    if p < 100:
        th = -math.pi / 2 + math.pi * p / 100
        return (HALF + r * math.cos(th), r * math.sin(th)), (math.cos(th), math.sin(th))
    if p < 200:
        return (HALF - (p - 100), r), (0.0, 1.0)
    if p < 300:
        th = math.pi / 2 + math.pi * (p - 200) / 100
        return (-HALF + r * math.cos(th), r * math.sin(th)), (math.cos(th), math.sin(th))
    return (-HALF + (p - 300), -r), (0.0, -1.0)


def pt(p, d, y):
    (x, z), _ = at(p, d)
    return (x, y, z)


def stations(p0=0.0, p1=400.0):
    """The phases where the bowl has an edge: every piece of a turn, every 20 m of a straight."""
    ps = [100.0 * k / TURN_SEG for k in range(TURN_SEG + 1)] + [100.0 + 20 * k for k in range(1, 6)]
    ps += [200.0 + 100.0 * k / TURN_SEG for k in range(1, TURN_SEG + 1)] + [300.0 + 20 * k for k in range(1, 6)]
    return [p for p in ps if p0 - 1e-6 <= p <= p1 + 1e-6]


def bays():
    """The pieces of the crowd, each with the whole picture on it: (from, to) in phase."""
    out = [(100.0 * k / BAYS_TURN, 100.0 * (k + 1) / BAYS_TURN) for k in range(BAYS_TURN)]
    out += [(100.0 + 100.0 * k / BAYS_STRAIGHT, 100.0 + 100.0 * (k + 1) / BAYS_STRAIGHT) for k in range(BAYS_STRAIGHT)]
    out += [(200.0 + a, 200.0 + c) for a, c in out[:BAYS_TURN]]
    out += [(300.0 + 100.0 * k / BAYS_STRAIGHT, 300.0 + 100.0 * (k + 1) / BAYS_STRAIGHT) for k in range(BAYS_STRAIGHT)]
    return out


def sweep(b, ps, profile, mats):
    """A surface along the oval through the phases `ps`: `profile` is (d, y) points. A piece of it faces up when
    the profile runs outwards, towards the ice when it runs up, away from the ice when it runs down."""
    rows = [[pt(p, d, y) for d, y in profile] for p in ps]
    return b.grid(rows, (lambda r, c: mats[c]) if isinstance(mats, (list, tuple)) else mats, closed=False)


def slope_y(d):
    """How high the terrace is at offset d."""
    t = (min(max(d, SLOPE[0]), SLOPE[1]) - SLOPE[0]) / (SLOPE[1] - SLOPE[0])
    return FRONT_H + (RIM_Y - FRONT_H) * t


def roof_y(d, under=False):
    d0, y0, d1, y1 = ROOF
    return y0 + (y1 - y0) * (d - d0) / (d1 - d0) - (0.3 if under else 0.0)


class Placed(Builder):
    """A builder whose points are given in a frame of its own: x out of a front, y up, z along it."""

    def __init__(self):
        super().__init__()
        self.fn = lambda q: q

    def vert(self, q):
        return super().vert(self.fn(q))

    def frame(self, c, n, y=0.0):
        """From now on: the origin at (c[0], y, c[1]), +x along n (a direction on the ground)."""
        l = math.hypot(*n)
        nx, nz = n[0] / l, n[1] / l
        self.fn = lambda q: (c[0] + nx * q[0] - nz * q[2], y + q[1], c[1] + nz * q[0] + nx * q[2])
        return self

    def world(self):
        self.fn = lambda q: q
        return self

    # flat faces: `sign` says which way they look along their axis
    def qx(self, x, y0, y1, z0, z1, mat, sign=1):
        q = [(x, y0, z1), (x, y0, z0), (x, y1, z0), (x, y1, z1)]
        self.face([self.vert(v) for v in (q if sign > 0 else q[::-1])], mat)

    def qy(self, y, x0, x1, z0, z1, mat, sign=1):
        q = [(x0, y, z0), (x0, y, z1), (x1, y, z1), (x1, y, z0)]
        self.face([self.vert(v) for v in (q if sign > 0 else q[::-1])], mat)

    def qz(self, z, x0, x1, y0, y1, mat, sign=1):
        q = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
        self.face([self.vert(v) for v in (q if sign > 0 else q[::-1])], mat)

    def bx(self, x0, x1, y0, y1, z0, z1, mat):
        self.box((min(x0, x1), min(y0, y1), min(z0, z1)), (max(x0, x1), max(y0, y1), max(z0, z1)), mat)

    def loft2(self, a, c, mats):
        """A solid between two outlines of the same number of points."""
        ids = self.grid([a, c], (lambda r, k: mats[k]) if isinstance(mats, (list, tuple)) else mats, closed=True)
        m = mats[-1] if isinstance(mats, (list, tuple)) else mats
        self.cap(ids[0], m)
        self.cap(ids[1], m, flip=True)


def done(name, solid=None, open_=None, sharp=30):
    """One part from a builder of closed shapes (their faces are turned outwards here) and one of open faces."""
    kit = Kit()
    if solid is not None and solid.faces:
        kit.built(solid, sharp=sharp, fix_normals=True)
    if open_ is not None and open_.faces:
        kit.built(open_, sharp=sharp, fix_normals=False)
    return kit.done(name, sharp=sharp)


def straight(side, x, d, y):
    """A point beside a straight: side -1 the home straight, 1 the back straight."""
    return (x, y, side * (R0 + d))


def along(side, xs):
    """x in the order the phase runs along that straight."""
    return sorted(xs) if side < 0 else sorted(xs, reverse=True)


def facet(i):
    """The middle of the corner building's i-th front on the ground, and the way it faces."""
    a = math.radians(B_FACETS[i])
    n = (math.cos(a), math.sin(a))
    return (B_CENTRE[0] + B_DIST * n[0], B_CENTRE[1] + B_DIST * n[1]), n


B_FROM = 100.0 * (B_FACETS[0] - B_HALF + 90) / 180  # the phases the corner building covers
B_TO = 100.0 * (B_FACETS[-1] + B_HALF + 90) / 180


# ---------- the bowl ----------

def wobble(p, k=0.0):
    """0 to 1, slowly changing along the oval, and the same at p and p + 400."""
    t = 2 * math.pi * p / 400
    return 0.5 + 0.2 * math.sin(7 * t + k) + 0.17 * math.sin(17 * t + 2.3 * k + 1.0) + 0.13 * math.sin(41 * t + 4.1 * k + 2.0)


def fine_stations(p0, p1, step=5.0):
    """As `stations`, with an edge every `step` metres of a straight. p1 may be past 400."""
    out = []
    for lap in (0.0, 400.0):
        for q in range(4):
            a = lap + 100.0 * q
            n = TURN_SEG if q % 2 == 0 else int(round(100.0 / step))
            out += [a + 100.0 * k / n for k in range(n)]
    out.append(800.0)
    return [p for p in out if p0 - 1e-6 <= p <= p1 + 1e-6]


def build_snow(b):
    """The snow on and round the ice: the infield, the banks along the lanes, the bank round the inner rink."""
    snow, side, blue = S('#f4f6f9'), S('#e6ebf1'), S('#dbe3ec')
    # the infield, from its middle out to the inner bank (a little under the ice, over the code's ground)
    sweep(b, stations(), [(-R0, -0.02), (BANKS['inner'][0] - 0.2, -0.02)], S('#eef1f5'))

    def bank(ps, d0, d1, low, k, ends=False):
        rows = []
        for j, p in enumerate(ps):
            h = low + 0.02 + 0.12 * wobble(p, k)
            lean = 0.06 * (wobble(p, k + 5.0) - 0.5)
            mid = (d0 + d1) / 2 + lean
            prof = [(d0 - 0.26, -0.02), (d0 - 0.1, h * 0.55), (d0 - 0.01, h), (mid, h + 0.05), (d1 + 0.01, h), (d1 + 0.1, h * 0.55), (d1 + 0.26, -0.02)]
            if ends and j in (0, len(ps) - 1):  # the bank runs out on the ice
                prof = [(d, -0.02) for d, _ in prof]
            rows.append([pt(p, d, y) for d, y in prof])
        b.grid(rows, lambda r, c: (side, snow, snow, snow, snow, blue)[c], closed=False)

    bank(fine_stations(0.0, 400.0), *BANKS['inner'], 1.0)
    bank(fine_stations(0.0, 400.0), *BANKS['outer'], 2.0)
    # between the lanes: not on the back straight, where the skaters change lanes
    bank([198.8] + fine_stations(200.0, 500.0) + [501.2], *BANKS['middle'], 3.0, ends=True)
    # round the inner rink (the corners in the order the oval runs)
    hx, hz = RINK
    prof = [(-0.14, 0.0), (-0.06, 0.3), (-0.01, 0.5), (0.4, 0.56), (0.82, 0.5), (0.92, 0.3), (1.1, -0.02)]
    corners = [(1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1)]
    b.grid([[(sx * (hx + t), y, sz * (hz + t)) for t, y in prof] for sx, sz in corners], lambda r, c: (side, snow, snow, snow, snow, blue)[c], closed=False)


def build_terraces():
    b = Builder()
    wall, snow, step, walk, apron = S(WALL), S(SNOW), S('#d3d1ca'), S('#e9edf1'), S('#e2e6ea')
    front = [(APRON, 0.005), (FRONT, 0.005), (FRONT, FRONT_H), (SLOPE[0], FRONT_H), (SLOPE[1], RIM_Y)]
    mats = [apron, wall, snow, step]
    back = lambda top: [(RIM, RIM_Y), (RIM, top), (OUTER, top), (OUTER, 0.0)]
    # open terraces: before and after the corner building, the back straight, turn 2
    for p0, p1 in ((0.0, B_FROM), (B_TO, 300.0)):
        sweep(b, stations(p0, p1), front + back(PARAPET_Y), mats + [walk, wall, snow, wall])
    # under the corner building's roof the walk runs straight on to the roof
    sweep(b, stations(B_FROM, B_TO), front + [(OUTER, RIM_Y)], mats + [walk])
    # the roofed stand: its back wall goes up to the roof
    sweep(b, stations(300.0, 400.0), front + back(STAND_WALL_Y), mats + [walk, wall, snow, wall])
    soft = Builder()
    build_snow(soft)
    kit = Kit()
    kit.built(b, sharp=30, fix_normals=False)
    kit.built(soft, sharp=62, fix_normals=False)
    return kit.done('skTerraces')


def uv_part(name, quads):
    """Flat pieces with a picture on: (four corners, their four places in the picture) each."""
    b = Builder()
    mat = vgpm.material('crowd-picture', 'solid', '#ffffff')
    mat.diffuse_color = (0.035, 0.032, 0.03, 1)  # in the check pictures: a dark mass of coats
    flat = []
    for corners, uv in quads:
        b.face([b.vert(q) for q in corners], mat)
        flat += uv
    obj = b.to_object(name, sharp=30, merge=0, fix_normals=False)
    layer = obj.data.uv_layers.new(name='uv')
    assert len(layer.data) == len(flat), name
    for i, uv in enumerate(flat):
        layer.data[i].uv = uv
    return obj


CROWD_V = 0.08  # the picture's lowest part is the front row, upright behind the wall


def build_crowd():
    """The crowd on the terraces, all the way round: a sheet over the heads. The picture is on every bay once:
    u from left to right as seen from the ice, v from the front row (0) to the back row (1)."""
    c0 = CROWD_FROM
    profile = [(c0, slope_y(c0), 0.0), (c0, slope_y(c0) + CROWD_UP[0], CROWD_V), (SLOPE[1], RIM_Y + CROWD_UP[1], 1.0), (SLOPE[1], RIM_Y, 1.0)]
    quads = []
    for p0, p1 in bays():
        ps = stations(p0, p1)
        for a, c in zip(ps, ps[1:]):
            ua, uc = (a - p0) / (p1 - p0), (c - p0) / (p1 - p0)
            for (d0, y0, v0), (d1, y1, v1) in zip(profile, profile[1:]):
                quads.append(([pt(a, d0, y0), pt(c, d0, y0), pt(c, d1, y1), pt(a, d1, y1)], [(ua, v0), (uc, v0), (uc, v1), (ua, v1)]))
    return uv_part('skCrowd', quads)


# ---------- people, a few triangles each ----------

COATS = ['#2b2a2c', '#3b3632', '#4d4136', '#24283a', '#5a4a3a', '#38322e', '#6b5b4a', '#1f1f22', '#3a3f48', '#5a5148',
         '#2e3a34', '#7a6a58', '#6a2a2e', '#2f4a5a', '#8a7f6c', '#44403a']
LEGS = ['#1e1e22', '#2a2622', '#33302c']
SKIN = ['#dcb49a', '#cfa588', '#e0bfa6']
HATS = ['#1a1a1a', '#2a2522', '#4a3c30', '#3a3a3e', '#5b4c3e', '#23262e']
CAPS = ['#8e2a22', '#d8d0c0', '#2a4f8a', '#b9a15a', '#e8e2d6']
HAIR = ['#3a2a1c', '#6a5030', '#b9a070', '#1e1a18']


def rnd(i, k=0):
    """A number from 0 to 1 that is the same every time."""
    v = math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return v - math.floor(v)


def shell(b, rings, mats, back=True, top=None):
    """An upright box of four sides through `rings` (y, half depth, half width), in the frame `b` is in: +x the
    way the person faces. `back`: with the side nobody sees. `top`: a lid."""
    ids = [[b.vert(q) for q in ((dp, y, -w), (dp, y, w), (-dp, y, w), (-dp, y, -w))] for y, dp, w in rings]
    for r in range(len(rings) - 1):
        lo, hi = ids[r], ids[r + 1]
        for k, (a, c) in enumerate(((0, 1), (1, 2), (2, 3), (3, 0))):
            if k != 2 or back:
                b.face((lo[a], hi[a], hi[c], lo[c]), mats[r] if isinstance(mats, (list, tuple)) else mats)
    if top is not None:
        b.face(ids[-1][::-1], top)


def person(b, c, n, y, i, legs=True, back=True, fine=True):
    """Someone in a winter coat and a hat at c = (x, z), standing on y, facing n. `b` is a Placed. i picks who."""
    pick = lambda a, k: S(a[int(rnd(i, k) * len(a)) % len(a)])
    turn = (rnd(i, 1) - 0.5) * 0.9
    ca, sa = math.cos(turn), math.sin(turn)
    b.frame(c, (n[0] * ca - n[1] * sa, n[0] * sa + n[1] * ca), y)
    tall = 1.60 + 0.26 * rnd(i, 2) if rnd(i, 3) > 0.05 else 1.18 + 0.22 * rnd(i, 2)
    k = tall / 1.75
    w, dp = (0.2 + 0.05 * rnd(i, 4)) * k, 0.125 * k
    coat = pick(COATS, 5)
    hem = 0.36 * k if rnd(i, 6) < 0.7 else 0.62 * k
    if legs:
        shell(b, [(0.0, dp * 0.75, w * 0.62), (hem + 0.02, dp * 0.75, w * 0.62)], pick(LEGS, 7), back)
    sh = tall - 0.33 * k
    if fine:
        shell(b, [(hem, dp * 1.08, w * 0.95), (sh, dp, w), (sh + 0.07 * k, dp * 0.55, w * 0.42)], coat, back)
    else:
        shell(b, [(hem, dp * 1.05, w * 0.92), (sh + 0.04 * k, dp * 0.95, w * 0.96)], coat, back, top=coat)
    hd = 0.092 * k
    shell(b, [(tall - 0.27 * k, hd, hd * 0.92), (tall - 0.07 * k, hd, hd * 0.92)], pick(SKIN, 8), back)
    r = rnd(i, 9)
    hat = pick(HATS, 10) if r < 0.68 else pick(CAPS, 10) if r < 0.84 else pick(HAIR, 10)
    g = 1.2 if r < 0.68 else 1.1
    shell(b, [(tall - 0.095 * k, hd * g, hd * g), (tall + 0.01 * k, hd * g * 0.92, hd * g * 0.92)], hat, True, top=hat)
    b.world()


RIM_CROWD = (32.0, 1.75)  # the people along the top: where they stand, how tall the picture is


def build_crowd_rim():
    """A row of people standing along the top of the bowl, and along the corner building's parapet. Upright sheets
    with two sides; the picture (one row of people, feet to hats) is on every bay and on every front once."""
    quads = []
    d, h = RIM_CROWD
    y0, y1 = RIM_Y, RIM_Y + h
    for p0, p1 in bays():
        ps = stations(p0, p1)
        for a, c in zip(ps, ps[1:]):
            ua, uc = (a - p0) / (p1 - p0), (c - p0) / (p1 - p0)
            for off, flip in ((-0.02, False), (0.02, True)):
                corners = [pt(a, d + off, y0), pt(c, d + off, y0), pt(c, d + off, y1), pt(a, d + off, y1)]
                uv = [(ua, 0.0), (uc, 0.0), (uc, 1.0), (ua, 1.0)]
                if flip:  # seen from behind: the picture the other way round
                    corners, uv = corners[::-1], [(1 - u, v) for u, v in uv[::-1]]
                quads.append((corners, uv))
    w = B_WIDTH / 2 - 0.2
    for i in range(len(B_FACETS)):
        f = Placed().frame(*facet(i)).fn
        for x, sign in ((-0.62, 1), (-0.66, -1)):
            corners = [f((x, y0, w)), f((x, y0, -w)), f((x, y1, -w)), f((x, y1, w))]
            uv = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
            if sign < 0:
                corners, uv = corners[::-1], [(1 - u, v) for u, v in uv[::-1]]
            quads.append((corners, uv))
    return uv_part('skCrowdRim', quads)


# ---------- the roofed stands ----------

def roof_slab(b, side, x0, x1, loop, mats):
    xs = along(side, [x0, x1])
    b.loft2([straight(side, xs[0], d, y) for d, y in loop], [straight(side, xs[1], d, y) for d, y in loop], mats)


def build_roofs():
    """The long stand's roof along the home straight: boards on beams that reach out from a row of columns, a
    painted fascia, ribs under snow on top, glazed ends, the windows of the boxes at the back; and the small
    roofed stand in the middle of the back straight."""
    b = Placed()
    o = Placed()
    snow, pale, wall, rib, glass = S(SNOW), S(PALE), S(WALL), S('#8d877c'), S(GLASS)
    boards, beam, paint, post = S('#cdc6b6'), S('#9a917f'), S('#ece7da'), S('#d9d3c4')
    d0, y0, d1, y1 = ROOF
    # the slab: snow on top, boards underneath
    roof_slab(b, -1, -HALF - 1.5, HALF + 1.5, [(d0, y0), (d1, y1), (d1, y1 - 0.3), (d0, y0 - 0.3)], [snow, pale, boards, pale, pale])
    # the fascia along the front edge, painted, the snow lying on it
    roof_slab(b, -1, -HALF - 1.7, HALF + 1.7, [(d0 - 0.2, y0 + 0.1), (d0 + 0.12, y0 + 0.1), (d0 + 0.12, y0 - 1.0), (d0 - 0.2, y0 - 1.0)], paint)
    roof_slab(b, -1, -HALF - 1.75, HALF + 1.75, [(d0 - 0.26, y0 + 0.24), (d0 + 0.3, y0 + 0.2), (d0 + 0.3, y0 + 0.1), (d0 - 0.26, y0 + 0.1)], snow)
    for k in range(34):  # the ribs across it
        x = -49.5 + 3.0 * k
        a, c = d0 + 0.45, d1 - 0.25
        roof_slab(b, -1, x - 0.2, x + 0.2, [(a, roof_y(a) + 0.5), (c, roof_y(c) + 0.5), (c, roof_y(c)), (a, roof_y(a))], [snow, rib, rib, rib, rib])
    col = 24.0  # the row of columns, up through the crowd
    for k in range(11):
        x = -HALF + 10.0 * k
        b.bx(x - 0.26, x + 0.26, slope_y(col) - 0.2, roof_y(col, True) - 1.0, -(R0 + col - 0.26), -(R0 + col + 0.26), post)
        # the beam over it: deep at the column, slim at the fascia and at the back wall
        u = lambda d: roof_y(d, True)
        loop = [(d0 + 0.2, u(d0 + 0.2)), (d1 - 0.3, u(d1 - 0.3)), (d1 - 0.3, u(d1 - 0.3) - 0.5), (col + 0.5, u(col + 0.5) - 1.15),
                (col - 0.5, u(col - 0.5) - 1.15), (d0 + 0.2, u(d0 + 0.2) - 0.42)]
        roof_slab(b, -1, x - 0.17, x + 0.17, loop, beam)
        # a strut each way along the stand, from the column up to the purlin
        for sgn in (-1, 1):
            a0 = (x + sgn * 0.2, u(col) - 2.6, -(R0 + col))
            a1 = (x + sgn * 2.2, u(col) - 0.5, -(R0 + col))
            ids = [b.vert(q) for q in ((a0[0], a0[1] - 0.14, a0[2] - 0.1), (a0[0], a0[1] + 0.14, a0[2] - 0.1), (a0[0], a0[1] + 0.14, a0[2] + 0.1), (a0[0], a0[1] - 0.14, a0[2] + 0.1))]
            ids2 = [b.vert(q) for q in ((a1[0], a1[1] - 0.14, a1[2] - 0.1), (a1[0], a1[1] + 0.14, a1[2] - 0.1), (a1[0], a1[1] + 0.14, a1[2] + 0.1), (a1[0], a1[1] - 0.14, a1[2] + 0.1))]
            for j in range(4):
                b.face((ids[j], ids[(j + 1) % 4], ids2[(j + 1) % 4], ids2[j]), beam)
    for d in (19.0, col, 29.0, 33.0):  # the purlins, the length of the stand
        roof_slab(b, -1, -HALF - 1.2, HALF + 1.2, [(d - 0.12, roof_y(d - 0.12, True)), (d + 0.12, roof_y(d + 0.12, True)), (d + 0.12, roof_y(d + 0.12, True) - 0.42), (d - 0.12, roof_y(d - 0.12, True) - 0.42)], beam)
    for x in (-HALF - 0.3, HALF + 0.3):  # the ends: a wall behind, glass in a frame towards the ice
        loop = [(27.0, roof_y(27.0, True)), (OUTER, roof_y(OUTER, True)), (OUTER, RIM_Y), (SLOPE[1], RIM_Y), (27.0, slope_y(27.0))]
        roof_slab(b, -1, x - 0.14, x + 0.14, loop, pale)
        for sgn in (-1, 1):
            g = [straight(-1, x + sgn * 0.03, d, y) for d, y in ((21.0, slope_y(21.0) + 1.2), (27.0, slope_y(27.0) + 1.2), (27.0, roof_y(27.0, True)), (21.0, roof_y(21.0, True)))]
            o.face([o.vert(q) for q in (g if sgn > 0 else g[::-1])], S('#7d8f9c'))
        b.bx(x - 0.1, x + 0.1, slope_y(21.0) - 0.2, roof_y(21.0, True), -(R0 + 20.9), -(R0 + 21.1), paint)
        roof_slab(b, -1, x - 0.1, x + 0.1, [(21.0, slope_y(21.0) + 1.3), (27.0, slope_y(27.0) + 1.3), (27.0, slope_y(27.0) + 1.1), (21.0, slope_y(21.0) + 1.1)], paint)
    # the boxes at the back, under the roof: a band of windows towards the ice, a pale sill
    zi = -(R0 + RIM)
    for k in range(20):
        x = -47.5 + 5.0 * k
        o.qz(zi + 0.03, x - 2.1, x + 2.1, RIM_Y + 1.15, RIM_Y + 2.45, glass)
    b.bx(-HALF, HALF, RIM_Y + 0.98, RIM_Y + 1.12, zi, zi + 0.2, paint)
    # the back, to the street: a band of windows between piers, and doors below
    z = -(R0 + OUTER)
    for k in range(20):
        x = -47.5 + 5.0 * k
        o.qz(z - 0.03, x - 2.1, x + 2.1, 8.6, 10.4, glass, sign=-1)
        b.bx(x - 2.2, x + 2.2, 8.42, 8.56, z, z - 0.22, snow)
        if k % 4 == 1:
            o.qz(z - 0.03, x - 1.3, x + 1.3, 0.0, 3.0, S(DARK), sign=-1)
    b.bx(-HALF, HALF, STAND_WALL_Y, STAND_WALL_Y + 0.1, z + 0.55, z - 0.06, snow)

    # the small roofed stand: a roof on posts, a box with a pale front in the crowd, a wall behind
    half = 11.0
    r0, r1 = (21.5, 13.3), (34.2, 12.3)
    roof_slab(b, 1, -half - 0.6, half + 0.6, [r0, r1, (r1[0], r1[1] - 0.25), (r0[0], r0[1] - 0.25)], [snow, pale, boards, pale, pale])
    for x in (-10.5, -3.5, 3.5, 10.5):
        b.bx(x - 0.14, x + 0.14, slope_y(22.3) - 0.2, r0[1] - 0.3, R0 + 22.15, R0 + 22.45, pale)
    b.bx(-half, half, PARAPET_Y, r1[1] - 0.2, R0 + RIM, R0 + OUTER, wall)
    for x in (-half, half):
        b.bx(x - 0.12, x + 0.12, RIM_Y, 12.25, R0 + 27.5, R0 + RIM, pale)
    b.bx(-9.0, 9.0, slope_y(24.0) - 0.2, slope_y(24.0) + 1.75, R0 + 24.0, R0 + 24.3, pale)  # the box's front
    b.bx(-9.0, 9.0, slope_y(24.0) + 1.75, slope_y(24.0) + 1.83, R0 + 23.9, R0 + 24.4, snow)
    for x in (-9.0, 9.0):
        loop = [(24.0, slope_y(24.0) + 1.75), (SLOPE[1], RIM_Y + 1.75), (SLOPE[1], RIM_Y - 0.2), (24.0, slope_y(24.0) - 0.2)]
        roof_slab(b, 1, x - 0.1, x + 0.1, loop, pale)
    return done('skRoofs', b, o)


# ---------- the corner building ----------

def build_building():
    """Two storeys of pale concrete in seven straight fronts round turn 1: entrances between square columns in
    the three middle fronts, a band of large windows upstairs, a parapet the crowd stands behind."""
    b = Placed()  # closed shapes
    o = Placed()  # open faces
    wall, pale, snow, dark, glass, frame = S('#d9d3c6'), S('#e3ded2'), S(SNOW), S(DARK), S(GLASS), S('#efeadf')
    iron = S('#4c5054')
    w = B_WIDTH / 2
    ow, oh = OPENING
    for i in range(len(B_FACETS)):
        c, n = facet(i)
        b.frame(c, n)
        o.frame(c, n)
        entrance = 2 <= i <= 4
        if entrance:
            o.qx(0.0, 0.0, oh, -w, -ow, wall)
            o.qx(0.0, 0.0, oh, ow, w, wall)
            o.qx(0.0, oh, B_TOP, -w, w, wall)
            # the hall behind the columns
            o.qx(-3.2, 0.0, oh, -ow, ow, dark)
            o.qy(oh, -3.2, 0.0, -ow, ow, S('#55524d'), sign=-1)
            o.qz(-ow, -3.2, 0.0, 0.0, oh, S('#4a4744'))
            o.qz(ow, -3.2, 0.0, 0.0, oh, S('#4a4744'), sign=-1)
            for k in (-1, 0, 1):  # square piers, the dark hall behind them
                b.bx(-0.62, -0.02, 0.0, oh, k * 3.6 - 0.34, k * 3.6 + 0.34, pale)
            for z0, z1 in ((-ow, -3.94), (3.94, ow)):  # two of the four openings are shut with wire gates
                for y in (0.06, 1.3, 2.55):
                    b.bx(-0.4, -0.34, y, y + 0.07, z0, z1, iron)
                bars = 9
                for j in range(1, bars):
                    zb = z0 + (z1 - z0) * j / bars
                    o.qx(-0.36, 0.06, 2.62, zb - 0.03, zb + 0.03, iron)
            b.bx(0.0, 0.5, oh, oh + 0.18, -ow - 0.4, ow + 0.4, pale)  # the ledge over the entrance, snow on it
            b.bx(0.0, 0.52, oh + 0.18, oh + 0.27, -ow - 0.42, ow + 0.42, snow)
        else:
            o.qx(0.0, 0.0, B_TOP, -w, w, wall)
            for z in (-5.2, 0.0, 5.2):  # gates
                o.qx(0.02, 0.0, 2.9, z - 1.4, z + 1.4, S('#4a443c'))
                b.bx(0.0, 0.2, 2.9, 3.02, z - 1.6, z + 1.6, snow)
        # the band of windows upstairs: glass, a cross of bars, snow on the sill
        y0, y1 = 5.3, 7.3
        ww, gap = 2.3, 0.6
        for k in range(6):
            z = (k - 2.5) * (ww + gap)
            o.qx(0.02, y0, y1, z - ww / 2, z + ww / 2, glass)
            o.qx(0.035, y0, y1, z - 0.04, z + 0.04, frame)
            o.qx(0.035, y0 + 1.3, y0 + 1.38, z - ww / 2, z + ww / 2, frame)
            b.bx(0.0, 0.16, y0 - 0.13, y0, z - ww / 2 - 0.08, z + ww / 2 + 0.08, snow)
        # the parapet, and the snow along its top
        b.bx(-0.36, -0.002, RIM_Y, B_TOP, -w, w, wall)
        b.bx(-0.4, 0.04, B_TOP, B_TOP + 0.09, -w, w, snow)
    # the flat roof, between the walk and the parapet
    o.world()
    snowy = S('#e9edf1')
    ps = stations(B_FROM, B_TO)
    rows = []
    for p in ps:
        th = math.radians(-90 + 180 * p / 100)
        i = min(len(B_FACETS) - 1, max(0, int((math.degrees(th) - B_FACETS[0] + B_HALF) // (2 * B_HALF))))
        r = (B_DIST - 0.3) / math.cos(th - math.radians(B_FACETS[i]))
        rows.append([pt(p, OUTER, RIM_Y), (B_CENTRE[0] + r * math.cos(th), RIM_Y, B_CENTRE[1] + r * math.sin(th))])
    o.grid(rows, snowy, closed=False)
    # the two ends
    for th, sign in ((B_FACETS[0] - B_HALF, -1), (B_FACETS[-1] + B_HALF, 1)):
        a = math.radians(th)
        n = (math.cos(a), math.sin(a))
        o.frame((B_CENTRE[0] + (R0 + RIM) * n[0], B_CENTRE[1] + (R0 + RIM) * n[1]), n)
        o.qz(0.0, 0.0, B_OUT - R0 - RIM, 0.0, B_TOP, wall, sign=sign)
    street(b, o)
    return done('skBuilding', b, o)


def street(b, o):
    """What stands in front of the entrance: the people on their way in, a rope on posts, a street lamp with two
    arms, the snow shovelled into heaps."""
    c, n = facet(3)
    t = (-n[1], n[0])
    spot = lambda x, z: (c[0] + n[0] * x + t[0] * z, c[1] + n[1] * x + t[1] * z)
    i = 5000
    # a crowd thickest at the open doors, thinning out into the street; most of them face the doors
    for k in range(46):
        x = 0.9 + 9.5 * rnd(k, 31) ** 1.6
        z = (rnd(k, 32) - 0.5) * (9.0 + 1.2 * x)
        away = rnd(k, 33) < 0.22
        face = (-n[0], -n[1]) if not away else (t[0] if rnd(k, 34) < 0.5 else -t[0], t[1] if rnd(k, 34) < 0.5 else -t[1])
        person(b, spot(x, z), face, 0.0, i + k)
    for fi, zs in ((2, (-4.0, 1.5, 5.0)), (4, (-5.0, -1.0, 3.5))):  # a few at the side doors
        cc, nn = facet(fi)
        tt = (-nn[1], nn[0])
        for j, z in enumerate(zs):
            x = 1.2 + 2.5 * rnd(fi * 7 + j, 35)
            person(b, (cc[0] + nn[0] * x + tt[0] * z, cc[1] + nn[1] * x + tt[1] * z), (-nn[0], -nn[1]), 0.0, i + 100 + fi * 7 + j)
    # the rope on its posts, in front of the gates that are shut
    b.frame(c, n)
    iron, rope = S('#3f4246'), S('#b9a678')
    posts = [(-6.9 + 1.7 * k) for k in range(3)] + [(3.9 + 1.5 * k) for k in range(3)]
    for z in posts:
        b.bx(1.55, 1.65, 0.0, 0.95, z - 0.05, z + 0.05, iron)
    for z0, z1 in list(zip(posts[:2], posts[1:3])) + list(zip(posts[3:5], posts[4:6])):
        zm = (z0 + z1) / 2
        for (za, ya), (zb, yb) in (((z0, 0.9), (zm, 0.7)), ((zm, 0.7), (z1, 0.9))):
            ids = [b.vert(q) for q in ((1.57, ya - 0.025, za), (1.63, ya - 0.025, za), (1.63, ya + 0.025, za), (1.57, ya + 0.025, za))]
            ids2 = [b.vert(q) for q in ((1.57, yb - 0.025, zb), (1.63, yb - 0.025, zb), (1.63, yb + 0.025, zb), (1.57, yb + 0.025, zb))]
            for j in range(4):
                b.face((ids[j], ids[(j + 1) % 4], ids2[(j + 1) % 4], ids2[j]), rope)
    # the street lamp: a tall post, two arms, two lamps
    lx, lz = 7.0, 9.5  # (clear of the walk-up shot's camera, which passes on the other side)
    venue.stack(b, [(lx, 0.0, lz, 0.14, 0.14), (lx, 1.2, lz, 0.1, 0.1), (lx, 7.6, lz, 0.07, 0.07)], 6, iron, top=iron)
    for sgn in (-1, 1):
        b.bx(lx - 0.04, lx + 0.04, 7.3, 7.38, lz, lz + sgn * 1.1, iron)
        b.bx(lx - 0.04, lx + 0.04, 6.95, 7.38, lz + sgn * 1.06, lz + sgn * 1.14, iron)
        b.bx(lx - 0.17, lx + 0.17, 6.62, 6.95, lz + sgn * 1.1 - 0.17, lz + sgn * 1.1 + 0.17, S('#f3ecd2'))
        b.bx(lx - 0.2, lx + 0.2, 6.95, 7.0, lz + sgn * 1.1 - 0.2, lz + sgn * 1.1 + 0.2, S(SNOW))
    b.world()
    # snow shovelled off the pavement: long low heaps along the kerb
    soft = S('#eef1f5')
    for hx, hz, lx_, wz, hh, sd in ((13.5, 6.5, 2.2, 7.5, 0.75, 1), (12.8, -19.0, 1.8, 5.0, 0.6, 2), (15.5, 21.0, 2.0, 6.0, 0.7, 3)):
        rows = []
        for a in range(7):
            u = a / 6
            row = []
            for q in range(9):
                v = q / 8
                bump = math.sin(math.pi * u) ** 0.7 * math.sin(math.pi * v) ** 0.6
                x, z = spot(hx + (u - 0.5) * 2 * lx_, hz + (v - 0.5) * 2 * wz)
                row.append((x, 0.0 + hh * bump * (0.75 + 0.25 * rnd(a * 9 + q, 40 + sd)), z))
            rows.append(row)
        o.world()
        o.grid(rows, soft, closed=False, flip=True)


def build_rings():
    """The five Olympic rings on the wall over the windows of the middle front: three above, two below."""
    b = Placed().frame(*facet(3))
    mat = S('#ecebe4')
    ro, ri = RING_R
    n = 16
    for k, (z, y) in enumerate(((-1.5, 0.31), (0.0, 0.31), (1.5, 0.31), (-0.75, -0.31), (0.75, -0.31))):
        rows = []
        for j in range(n):
            a = 2 * math.pi * j / n
            ca, sa = math.cos(a), math.sin(a)
            x0, x1 = 0.0, 0.1 + 0.02 * (k % 2)  # the lower two lie a little over the upper three
            rows.append([(x0, RINGS_Y + y + ro * sa, z + ro * ca), (x1, RINGS_Y + y + ro * sa, z + ro * ca),
                         (x1, RINGS_Y + y + ri * sa, z + ri * ca), (x0, RINGS_Y + y + ri * sa, z + ri * ca)])
        ids = [[b.vert(q) for q in row] for row in rows]
        for j in range(n):
            j2 = (j + 1) % n
            for c in range(4):
                c2 = (c + 1) % 4
                b.face((ids[j][c], ids[j][c2], ids[j2][c2], ids[j2][c]), mat)
    return b.to_object('skRings', sharp=40, fix_normals=True)


def build_lettering():
    """The lettering under the windows of the middle front, SIGN_W wide: letters of metal, flat on the wall."""
    cu = bpy.data.curves.new('sign', 'FONT')
    cu.body = SIGN
    cu.size = 1.0
    cu.resolution_u = 3
    cu.space_character = 1.12
    text = bpy.data.objects.new('sign', cu)
    bpy.context.scene.collection.objects.link(text)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(text.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    xs = [v.co.x for v in mesh.vertices]
    ys = [v.co.y for v in mesh.vertices]
    k = SIGN_W / (max(xs) - min(xs))
    mx, my = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    b = Placed().frame(*facet(3))
    mat = S('#3a342c')
    ids = [b.vert((0.03, SIGN_Y + (v.co.y - my) * k, -(v.co.x - mx) * k)) for v in mesh.vertices]
    for poly in mesh.polygons:
        b.face([ids[i] for i in poly.vertices], mat)
    bpy.data.objects.remove(text)
    bpy.data.meshes.remove(mesh)
    bpy.data.curves.remove(cu)
    return b.to_object('skLettering', sharp=60, merge=0, fix_normals=False)


# ---------- what stands on the bowl ----------

def build_pavilion():
    """The speaker's pavilion: a small flat-roofed cabin with a window all along its front, on a foot of concrete,
    in the crowd at the far end. It looks down the ice."""
    b = Placed().frame(PAVILION, (1.0, 0.0))
    o = Placed().frame(PAVILION, (1.0, 0.0))
    pale, snow, glass = S(PALE), S(SNOW), S(GLASS)
    y = slope_y(21.0)
    b.bx(-1.5, 1.5, y - 1.0, y + 1.7, -2.1, 2.1, S('#a8a297'))
    b.bx(-1.7, 1.7, y + 1.7, y + 4.1, -2.5, 2.5, pale)
    o.qx(1.72, y + 2.6, y + 3.6, -2.25, 2.25, glass)
    o.qz(2.52, -1.3, 1.3, y + 2.6, y + 3.6, glass)
    o.qz(-2.52, -1.3, 1.3, y + 2.6, y + 3.6, glass, sign=-1)
    b.bx(-2.0, 2.4, y + 4.1, y + 4.3, -2.9, 2.9, pale)
    b.bx(-1.95, 2.35, y + 4.3, y + 4.42, -2.85, 2.85, snow)
    for z in (-1.2, 1.2):  # the loudspeakers' horns
        b.bx(1.2, 2.0, y + 4.42, y + 4.95, z - 0.3, z + 0.3, S(STEEL))
    return done('skPavilion', b, o)


def build_masts():
    """Eight floodlight masts just outside the outer wall, four along each straight: a slim steel mast and a rack
    of lamps at the top, turned to the ice. The lamps' faces are skMastLamps."""
    b = Placed()
    lamps = Placed()
    steel, glow = S(STEEL), S('#fff3cf')
    for x, side in MASTS:
        c = (x, side * (R0 + MAST_D))
        b.world()
        venue.stack(b, [(c[0], 0.0, c[1], 0.62, 0.62), (c[0], MAST_H * 0.5, c[1], 0.42, 0.42), (c[0], MAST_H - 1.0, c[1], 0.28, 0.28)], 4, steel, phase=math.pi / 4, top=steel, bottom=steel)
        b.frame(c, (0.0, -side))
        lamps.frame(c, (0.0, -side))
        b.bx(0.1, 0.5, MAST_H - 2.6, MAST_H, -1.9, 1.9, steel)
        for row in range(2):
            for k in range(4):
                z, y = -1.35 + 0.9 * k, MAST_H - 2.35 + 1.15 * row
                lamps.qx(0.52, y, y + 0.9, z - 0.36, z + 0.36, glow)
    b.world()
    return b.to_object('skMasts', sharp=30, fix_normals=True), lamps.to_object('skMastLamps', sharp=30, merge=0, fix_normals=False)


def lamp_places():
    out = []
    for deg in LAMPS:
        a = math.radians(deg)
        out.append((B_CENTRE[0] + LAMP_R * math.cos(a), B_CENTRE[1] + LAMP_R * math.sin(a)))
    return out


def build_lamps():
    """The row of lamp posts with round globes along the top of turn 1. The globes are skLampGlobes."""
    b = Builder()
    g = Builder()
    post, white = S('#4a4f55'), S('#f6f3e6')
    for x, z in lamp_places():
        venue.stack(b, [(x, RIM_Y, z, 0.07, 0.07), (x, LAMP_Y - 0.3, z, 0.045, 0.045)], 4, post, phase=math.pi / 4)
        venue.stack(b, [(x, LAMP_Y - 0.36, z, 0.12, 0.12), (x, LAMP_Y - 0.26, z, 0.12, 0.12)], 6, post, top=post, bottom=post)
        r = 0.34
        levels = [(x, LAMP_Y + r * math.sin(t), z, r * math.cos(t), r * math.cos(t)) for t in (-0.9, -0.3, 0.3, 0.9)]
        ids = venue.stack(g, levels, 6, white)
        g.fan(ids[0], (x, LAMP_Y - r, z), white, flip=True)
        g.fan(ids[-1], (x, LAMP_Y + r, z), white)
    return b.to_object('skLamps', sharp=40, fix_normals=False), g.to_object('skLampGlobes', sharp=50, fix_normals=False)


FLAG = (2.2, 1.6, 5.2)  # a flag on the rim: how far it flies, how far it hangs, how tall its pole is


def flag_places():
    """Where the flags stand: (x, y, z) of the pole's foot, and the way the cloth flies."""
    out = []
    for p in (110.0, 130.0, 170.0, 190.0, 212.5, 237.5, 262.5, 287.5):
        (x, z), _ = at(p, (RIM + OUTER) / 2)
        (x2, z2), _ = at(p + 0.5, (RIM + OUTER) / 2)
        out.append(((x, PARAPET_Y, z), (x2 - x, z2 - z)))
    for i, s in ((0, -1), (3, -1), (3, 1), (6, 1)):  # on the corner building's parapet
        c, n = facet(i)
        t = (-n[1], n[0])
        out.append(((c[0] - 0.18 * n[0] + s * B_WIDTH / 2 * t[0], B_TOP, c[1] - 0.18 * n[1] + s * B_WIDTH / 2 * t[1]), t))
    return out


def build_flags():
    """Norwegian flags on white poles along the rim and on the corner building, caught in a light wind."""
    b = Placed()
    red, white, blue, pole = S('#ba0c2f'), S('#ffffff'), S('#00205b'), S('#e6e3da')
    w, h, tall = FLAG
    cols = [0, 6, 7, 9, 10, 14, 18, 22]
    rows = [0, 6, 7, 9, 10, 16]
    kind = lambda i, n: 2 if i == 2 else (1 if i in (1, 3) else 0)
    for f, (foot, t) in enumerate(flag_places()):
        b.world()
        venue.stack(b, [(foot[0], foot[1], foot[2], 0.05, 0.05), (foot[0], foot[1] + tall, foot[2], 0.032, 0.032)], 4, pole, top=pole)
        b.frame((foot[0], foot[2]), (t[1], -t[0]), y=foot[1] + tall - 0.1)  # +z along the cloth
        wave = lambda z: 0.16 * math.sin(2.6 * z + 1.7 * f) * min(1.0, z / 0.6)
        for i in range(len(cols) - 1):
            for j in range(len(rows) - 1):
                ki, kj = kind(i, len(cols)), kind(j, len(rows))
                mat = blue if 2 in (ki, kj) else white if 1 in (ki, kj) else red
                z0, z1 = 0.08 + cols[i] * w / 22, 0.08 + cols[i + 1] * w / 22
                y0, y1 = -h + rows[j] * h / 16, -h + rows[j + 1] * h / 16
                for off, sign in ((0.008, 1), (-0.008, -1)):
                    q = [(wave(z1) + off, y0, z1), (wave(z0) + off, y0, z0), (wave(z0) + off, y1, z0), (wave(z1) + off, y1, z1)]
                    b.face([b.vert(v) for v in (q if sign > 0 else q[::-1])], mat)
    b.world()
    return b.to_object('skFlags', sharp=40, fix_normals=False)


META = {'skateVenue': {
    'oval': {'radius': R0, 'half': HALF},
    'bowl': {'apron': APRON, 'front': [FRONT, FRONT_H], 'slope': list(SLOPE), 'rim': [SLOPE[1], RIM, RIM_Y], 'outer': [OUTER, PARAPET_Y]},
    'bays': [[round(a, 4), round(c, 4)] for a, c in bays()],
    'crowd': {'frontV': CROWD_V, 'up': list(CROWD_UP), 'rim': list(RIM_CROWD), 'from': CROWD_FROM,
              'frontRows': [[d, round(slope_y(d), 3)] for d in FRONT_ROWS], 'spacing': FAN_SPACING},
    'snow': {'banks': {k: list(v) for k, v in BANKS.items()}, 'rink': list(RINK)},
    'stand': {'roof': list(ROOF), 'wall': STAND_WALL_Y},
    'building': {'centre': list(B_CENTRE), 'fronts': B_FACETS, 'dist': round(B_DIST, 3), 'width': round(B_WIDTH, 3), 'top': B_TOP,
                 'rings': [round(B_CENTRE[0] + B_DIST, 3), RINGS_Y, 0.0], 'sign': [round(B_CENTRE[0] + B_DIST, 3), SIGN_Y, 0.0]},
    'pavilion': [PAVILION[0], round(slope_y(21.0), 3), PAVILION[1]],
    'masts': [[x, MAST_H, s * (R0 + MAST_D)] for x, s in MASTS],
    'lamps': [[round(x, 3), LAMP_Y, round(z, 3)] for x, z in lamp_places()],
    'flameAt': [-HALF - R0 - 6.6, 0.0, 0.0],
    'outsideShot': {'from': [139.0, 3.6, -27.0], 'look': [118.5, 6.4, 2.0], 'fov': 50},
}}


def build():
    masts, mast_lamps = build_masts()
    lamps, globes = build_lamps()
    parts = {
        'skTerraces': build_terraces(),
        'skCrowd': build_crowd(),
        'skCrowdRim': build_crowd_rim(),
        'skRoofs': build_roofs(),
        'skBuilding': build_building(),
        'skRings': build_rings(),
        'skLettering': build_lettering(),
        'skPavilion': build_pavilion(),
        'skMasts': masts,
        'skMastLamps': mast_lamps,
        'skLamps': lamps,
        'skLampGlobes': globes,
        'skFlags': build_flags(),
    }
    return parts, META


# ---------- check pictures ----------

def scenery():
    """What the code draws itself, roughly, for the check pictures only: the ground, the ice, the snowbanks."""
    b = Builder()
    ground, ice = S('#e8ecef'), S('#bcd3df')
    ids = [b.vert(q) for q in [(-400, -0.06, -400), (-400, -0.06, 400), (400, -0.06, 400), (400, -0.06, -400)]]
    b.face(ids, ground)
    ps = [400.0 * k / 160 for k in range(161)]
    sweep(b, ps, [(-4.4, 0.01), (4.4, 0.01)], ice)
    b.box((-RINK[0], 0.0, -RINK[1]), (RINK[0], 0.015, RINK[1]), S('#c5d9e3'))
    return b.to_object('scenery', sharp=30, fix_normals=False)


# the game's camera places (mods/skate-world.js), and one outside
SHOTS = {
    'race-home': ((-8.0, 1.7, -26.6), (10.0, 1.1, -26.0), 55),
    'race-back': ((14.0, 1.7, 26.6), (-6.0, 1.1, 26.0), 55),
    'race-turn1': ((50.0 + 26.0 * math.cos(-1.2), 1.7, 26.0 * math.sin(-1.2)), (50.0 + 26.5 * math.cos(-0.5), 1.1, 26.5 * math.sin(-0.5)), 55),
    'race-turn2': ((-50.0 + 26.0 * math.cos(2.0), 1.7, 26.0 * math.sin(2.0)), (-50.0 + 26.5 * math.cos(2.7), 1.1, 26.5 * math.sin(2.7)), 55),
    'intro-inside': ((-95.0, 22.0, -50.0), (0.0, 0.0, 0.0), 55),
    'intro-inside-end': ((-30.0, 26.0, -62.0), (30.0, 0.0, 10.0), 50),
    'ceremony': ((10.0, 4.0, 14.0), (-14.0, 2.0, 0.0), 46),
    'closing': ((60.0, 12.0, 30.0), (-86.0, 16.0, 0.0), 50),
    'from-building': ((112.0, 12.5, 6.0), (-60.0, 2.0, 0.0), 55),
    'outside': (tuple(META['skateVenue']['outsideShot']['from']), tuple(META['skateVenue']['outsideShot']['look']), 50),
    'outside-high': ((152.0, 24.0, -30.0), (100.0, 4.0, 0.0), 50),
    'outside-street': ((168.0, 2.2, 3.0), (118.5, 7.0, 0.0), 40),
    'aerial': ((60.0, 150.0, -230.0), (0.0, 0.0, 0.0), 40),
}


def check_pictures(parts, folder, extra=()):
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    ground = scenery()
    shown = list(parts.values()) + [ground] + list(extra)
    for name in ('skBuilding', 'skRoofs', 'skPavilion', 'skFlags'):
        P(f'bislett-part-{name}.png', [parts[name]], (1, 0.5, -0.8), width=1400)
    P('bislett-top.png', shown[:len(parts)], (0, 1, 0.001), width=1800, show=shown)
    front = [parts[k] for k in ('skBuilding', 'skRings', 'skLettering')]
    vgpm.render(os.path.join(folder, 'bislett-front.png'), (B_CENTRE[0] + B_DIST, 5.4, 0), (1, 0, 0), 20.0, (1600, 950), shown)
    for name, (eye, look, fov) in SHOTS.items():
        vgpm.view(os.path.join(folder, f'bislett-{name}.png'), eye, look, fov, objs=shown)
    bpy.data.objects.remove(ground)
