# Chamonix 1924 (vikersund-gp/CHAMONIX.md, section 10.1): what stands at Le Tremplin Olympique du Mont and on the
# infield of the Stade Olympique for the medal ceremony, for mods/olympic-venue.js and mods/olympic-arena.js. The
# rules are those of the other venue files (README, "The alpine models"): metres, +y up, a part's origin is where
# the code puts it down, people face +x with their right side at +z, colour is in the corners (vgpm.shade), texture
# coordinates only on the parts the game paints or waves. `meta.cham24` says where things are.
#
#   the hill      judgeTower24, judge24, ropeStake24, spectator24a..d (and ..Up), skisInSnow24, flagPole24,
#                 flagCloth24, pine24a, pine24b, trestle24, plankWall24, lengthBoard24, lengthFace24, measurer24
#   the ceremony  barrier24, ceremonyPole24, ceremonyTable24, tableCloth24, medalCase24, coubertin24 with
#                 coubertinArm24, coubertinForearm24, coubertinLeg24 and coubertinHat24, official24 with
#                 officialArm24, bandsman24 with cornet24, horn24, tuba24 and drum24
#   the backdrop  massif24 (the Mont Blanc range from the valley floor), village24
#
# Nearly everything is drawn many times over or from far away, so every part is small: BUDGET is the most triangles
# each may have, and the build prints every part against it.

import math
import os
import bpy
from mathutils import Matrix, Vector
import vgpm
import alpine_venue as venue
from vgpm import Builder, Curve, clamp, lerp, smoothstep, shade
from alpine_venue import stack

BUDGET = {
    'judgeTower24': 260, 'judge24': 110, 'ropeStake24': 12, 'barrier24': 40,
    'spectator24a': 120, 'spectator24aUp': 120, 'spectator24b': 120, 'spectator24bUp': 120,
    'spectator24c': 120, 'spectator24cUp': 120, 'spectator24d': 120, 'spectator24dUp': 120,
    'skisInSnow24': 30, 'flagPole24': 20, 'flagCloth24': 24, 'ceremonyPole24': 90, 'ceremonyTable24': 60, 'tableCloth24': 80,
    'medalCase24': 24,
    # Coubertin: 700 in all
    'coubertin24': 380, 'coubertinArm24': 60, 'coubertinForearm24': 100, 'coubertinLeg24': 60, 'coubertinHat24': 100,
    # the official: 260 in all
    'official24': 210, 'officialArm24': 50,
    'bandsman24': 150, 'cornet24': 60, 'horn24': 90, 'tuba24': 90, 'drum24': 70,
    'pine24a': 90, 'pine24b': 90, 'trestle24': 120, 'plankWall24': 16, 'lengthBoard24': 26, 'lengthFace24': 4, 'measurer24': 130,
    'massif24': 1800, 'village24': 300,
}

S = lambda colour: shade('solid', colour)
SNOW = venue.SNOW
SNOW_SHADE = '#d5dfec'
SKIN = '#e2b294'
COAT = shade('paint', '#ececec')
COAT_DARK = shade('paint', '#cdcdcd')
HAT = shade('second', '#f2f2f2')
MITTEN = '#2a2622'
TIMBER = ('#8d6a49', '#7b5a3d', '#987454')
BEAM = '#5c4430'
POLE_WOOD = '#c9b182'
ROPE = '#c9b88c'
BRASS = '#d9b441'
BRASS_DARK = '#b08f2e'

# the judges' tower (meta.cham24.tower)
TOWER_HALF = 1.5
TOWER_FLOORS = (0.4, 2.8, 5.2)
TOWER_EAVE = 7.2
TOWER_RIDGE = 8.0

# flags
FLAG_POLE = 6.0
FLAG_CLOTH = (1.5, 1.0)  # how far it flies, how far it hangs down
CEREMONY_POLE = 9.0
HALYARD_TOP = 8.82
CLEAT = (0.085, 1.2, 0.0)

# the table
TABLE = (0.8, 1.8, 0.78)  # across (x), along (z), high
CLOTH_UP = 0.006  # the cloth lies this far over the table's top
CLOTH_FRONT = 0.20  # how far over the snow its front hem hangs
CLOTH_BACK = 0.50
CLOTH_END = 0.46
CASES = [(0.12, TABLE[2] + CLOTH_UP, -0.5), (0.12, TABLE[2] + CLOTH_UP, 0.0), (0.12, TABLE[2] + CLOTH_UP, 0.5)]

# Coubertin (meta.cham24.coubertin)
C_HEIGHT = 1.62
C_HIP = (0.0, 0.80, 0.085)
C_SHOULDER = (0.0, 1.245, 0.205)
C_UPPER = 0.27
C_FOREARM = 0.215  # elbow to wrist
C_GRIP = (0.012, -0.27, 0.0)  # the middle of the hand, from the elbow
C_LEFT_HAND = (0.075, 0.71, -0.222)
C_HAT_HEAD = (0.004, 1.572, 0.0)
C_HAT_TILT = -100.0  # in the hand: turned this far round z, so the crown points forward

# the official (meta.cham24.official)
O_SHOULDER = (0.0, 1.40, 0.215)
O_HAND = (0.235, -0.585, 0.0)  # the fist, from the shoulder, in the arm's frame

# the bandsman (meta.cham24.band)
B_MOUTH = (0.118, 1.5, 0.0)
B_NECK = (0.0, 1.44, 0.0)

# the massif: wide, high, deep
MASSIF = (1000.0, 330.0, 150.0)
VILLAGE = (300.0, 40.0)


def wob(k, seed=0.0, amount=1.0):
    """A number between -amount and amount that looks like chance and is the same every time."""
    v = math.sin(12.9898 * (k + 1) + 78.233 * seed + 0.5) * 43758.5453
    return (2 * (v - math.floor(v)) - 1) * amount


def noise(x, seed=0.0):
    """Smooth chance along a line, 0 to 1."""
    i = math.floor(x)
    f = x - i
    f = f * f * (3 - 2 * f)
    return lerp(0.5 + 0.5 * wob(i, seed), 0.5 + 0.5 * wob(i + 1, seed), f)


def rod(b, pts, radii, n, mats, start=None, end=None, ref=(0, 0, 1), phase=0.0):
    """A tube with n sides through points. `mats`: one material for each piece, or one for all. start, end: caps."""
    pts = [Vector(q) for q in pts]
    rows = []
    for k, q in enumerate(pts):
        t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
        u = Vector(ref).cross(t)
        if u.length < 0.05:
            u = Vector((1, 0, 0)).cross(t)
        u.normalize()
        v = u.cross(t)
        rows.append([tuple(q + radii[k] * (math.cos(2 * math.pi * j / n + phase) * u + math.sin(2 * math.pi * j / n + phase) * v)) for j in range(n)])
    ids = b.grid(rows, (lambda r, c: mats[r]) if isinstance(mats, (list, tuple)) else mats, closed=True)
    if start is not None:
        b.cap(ids[0], start)
    if end is not None:
        b.cap(ids[-1], end, flip=True)
    return ids


def face_to(b, pts, mat, facing):
    """A flat face that looks towards `facing`, whichever way round its corners were given."""
    v = [Vector(q) for q in pts]
    n = (v[1] - v[0]).cross(v[2] - v[0])
    ids = [b.vert(tuple(q)) for q in v]
    b.face(ids if n.dot(Vector(facing)) > 0 else ids[::-1], mat)


def both(b, pts, mat, back=None):
    """A thin board or cloth: the same face seen from both sides."""
    ids = [b.vert(tuple(q)) for q in pts]
    b.face(ids, mat)
    b.face([b.vert(tuple(q)) for q in pts][::-1], back or mat)


def open_box(b, lo, hi, mat, bottom=False, top=True):
    """A box without the faces nobody sees."""
    x0, y0, z0 = lo
    x1, y1, z1 = hi
    ring = lambda y: [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    ids = b.grid([ring(y0), ring(y1)], mat, closed=True)
    if top:
        b.cap(ids[1], mat, flip=True)
    if bottom:
        b.cap(ids[0], mat)


def beam(b, a, c, wide, high, mat):
    """A squared timber from a to c, without its ends."""
    a, c = Vector(a), Vector(c)
    t = (c - a).normalized()
    up = Vector((0, 1, 0))
    if abs(t.dot(up)) > 0.95:
        up = Vector((1, 0, 0))
    side = t.cross(up).normalized()
    up = side.cross(t)
    rows = [[tuple(q + side * (wide / 2 * sa) + up * (high / 2 * sb)) for sa, sb in ((-1, -1), (-1, 1), (1, 1), (1, -1))] for q in (a, c)]
    b.grid(rows, mat, closed=True)


def done(b, name, sharp=40):
    return b.to_object(name, sharp=sharp, merge=0, fix_normals=False)


# ---------- people of few faces ----------
#
# The crowd is drawn in the thousands, so a figure is about a hundred triangles: two legs, a coat, two arms, a head
# and something on it. The coat is `paint` and the hat `second`, both in a light shade, so the game's tint is the
# colour. Every spectator comes twice, arms down and arms up (the same name with "Up"), on the same spot.

# an arm, from the shoulder: where the elbow and the wrist are (z is outwards), or the wrist alone
DOWN = ((0.03, -0.54, 0.05),)
UP = ((0.07, 0.2, 0.12), (0.1, 0.47, 0.08))
WAVE = ((0.05, 0.08, 0.21), (0.13, 0.33, 0.3))
HOLD = ((0.02, -0.25, 0.07), (0.22, -0.3, 0.09))  # the forearm forward: something upright in the fist
NOTE = ((0.05, -0.26, 0.04), (0.26, -0.33, -0.07))  # both hands in front of the body
PLAY = ((0.09, -0.2, 0.14), (0.3, -0.02, -0.1))  # elbows out, the hands up before the mouth


def arm(b, shoulder, side, shape, k, sleeve, n=3, thick=1.0, mitten=MITTEN):
    """An arm from a shoulder through `shape`, ending in a mitten (`mitten=None`: at the wrist, when what it
    holds hides the hand). Returns where the hand is."""
    sh = Vector(shoulder)
    pts = [sh] + [sh + Vector((q[0] * k, q[1] * k, side * q[2] * k)) for q in shape]
    if mitten is None:
        rod(b, pts, [r * k * thick for r in [0.062] + [0.052] * (len(shape) - 1) + [0.047]], n, sleeve, end=S(MITTEN), phase=math.pi / n)
        return pts[-1]
    tip = pts[-1] + (pts[-1] - pts[-2]).normalized() * 0.1 * k
    radii = [r * k * thick for r in [0.062] + [0.052] * (len(shape) - 1) + [0.045, 0.047]]
    rod(b, pts + [tip], radii, n, [sleeve] * (len(pts) - 1) + [S(mitten)], end=S(mitten), phase=math.pi / n)
    return (pts[-1] + tip) / 2


def figure(b, k, legs, coat, head, arms, trousers='#2b2a2e', leg_n=4, coat_mats=None, sleeve=None, arm_n=3, mitten=MITTEN):
    """k: the figure's size beside a grown man's. legs: how high they show under the coat. coat: its levels
    (y, half depth, half width). head: (from, to, half width). arms: the right and the left (None: no arm).
    Returns where the hands and the top of the head are."""
    for s in (-1, 1):
        stack(b, [(0.02 * k, -0.06, s * 0.09 * k, 0.12 * k, 0.085 * k), (0.0, legs + 0.04, s * 0.09 * k, 0.10 * k, 0.095 * k)], leg_n,
              S(trousers), phase=math.pi / 4 if leg_n == 4 else (0.0 if s > 0 else math.pi))
    mats = coat_mats or COAT
    top = mats[-1] if isinstance(mats, list) else mats
    stack(b, [(0.0, y, 0.0, rx, rz) for y, rx, rz in coat], 6, mats, phase=math.pi / 6, top=top)
    y0, y1, half = head
    r = half / math.cos(math.pi / 6)
    stack(b, [(0.012, y0 - 0.02, 0.0, r * 0.74, r * 0.7), (0.016, y1, 0.0, r, r * 0.95)], 6, S(SKIN), phase=math.pi / 6)
    top_y, _, top_z = coat[-1]
    hands = []
    for s, shape in zip((1, -1), arms):
        hands.append(None if shape is None else arm(b, (0.0, top_y - 0.05, s * (top_z - 0.022)), s, shape, k, sleeve or top, n=arm_n, mitten=mitten))
    return dict(hands=hands, crown=(0.016, y1, 0.0), r=r)


def hex_ring(at, y, rx, rz, n=6, shift=0.0):
    x, _, z = at
    return [(x + shift + rx * math.cos(2 * math.pi * j / n + math.pi / n), y, z + rz * math.sin(2 * math.pi * j / n + math.pi / n)) for j in range(n)]


def flat_cap(b, at, r, mat=None, n=6):
    """A flat cloth cap: a low, wide crown pulled forward over a short peak."""
    mat = mat or HAT
    y = at[1]
    ids = b.grid([hex_ring(at, y - 0.025, r * 1.06, r * 1.02, n), hex_ring(at, y + 0.03, r * 1.2, r * 1.14, n, shift=0.02)], mat, closed=True)
    b.fan(ids[-1], (at[0] + 0.01, y + 0.058, at[2]), mat)
    fx = at[0] + r * 1.0
    w = r * 0.62
    pts = [(fx - 0.01, y - 0.012, at[2] - w), (fx + 0.075, y - 0.03, at[2] - w * 0.75), (fx + 0.075, y - 0.03, at[2] + w * 0.75), (fx - 0.01, y - 0.012, at[2] + w)]
    both(b, pts[::-1], mat)


def cloche(b, at, r):
    """A woman's cloche: a bell pulled down to the eyebrows, its edge turned out."""
    y = at[1]
    ids = b.grid([hex_ring(at, y - 0.085, r * 1.24, r * 1.2), hex_ring(at, y + 0.02, r * 1.03, r * 1.0)], HAT, closed=True)
    b.fan(ids[-1], (at[0] - 0.005, y + 0.1, at[2]), HAT)


def beret(b, at, r):
    """A beret: a wide flat disc, pulled to one side."""
    y = at[1]
    ids = b.grid([hex_ring(at, y - 0.02, r * 1.02, r * 0.98), hex_ring((at[0] - 0.01, y, at[2] + 0.03), y + 0.02, r * 1.32, r * 1.3)], HAT, closed=True)
    b.fan(ids[-1], (at[0] - 0.01, y + 0.05, at[2] + 0.02), HAT)


def knitted_cap(b, at, r):
    y = at[1]
    ids = b.grid([hex_ring(at, y - 0.045, r * 1.08, r * 1.05), hex_ring(at, y + 0.055, r * 0.9, r * 0.88)], HAT, closed=True)
    b.fan(ids[-1], (at[0] - 0.01, y + 0.14, at[2]), HAT)


def brim_hat(b, at, r, mat=None):
    """A felt hat: a brim all round and a crown."""
    mat = mat or HAT
    y = at[1]
    both(b, hex_ring(at, y, r * 1.5, r * 1.45)[::-1], mat)
    ids = b.grid([hex_ring(at, y, r * 1.02, r), hex_ring(at, y + 0.12, r * 0.84, r * 0.8)], mat, closed=True)
    b.cap(ids[-1], mat, flip=True)


def kepi(b, at, r):
    """A French kepi: a short drum that leans forward, a flat top and a peak. It takes the coat's tint."""
    y = at[1]
    ids = b.grid([hex_ring(at, y - 0.02, r * 1.05, r * 1.02), hex_ring(at, y + 0.085, r * 0.94, r * 0.92, shift=0.022)], COAT_DARK, closed=True)
    b.cap(ids[-1], S('#a3312d'), flip=True)  # a red top
    fx = at[0] + r * 1.0
    w = r * 0.6
    pts = [(fx - 0.005, y - 0.012, at[2] - w), (fx + 0.065, y - 0.03, at[2] - w * 0.7), (fx + 0.065, y - 0.03, at[2] + w * 0.7), (fx - 0.005, y - 0.012, at[2] + w)]
    both(b, pts[::-1], S('#17181b'))


MAN = [(0.40, 0.17, 0.24), (1.08, 0.135, 0.195), (1.43, 0.11, 0.21)]
MAN_HEAD = (1.43, 1.625, 0.088)


def build_spectators():
    out = {}

    def make(name, fn):
        for up in (False, True):
            b = Builder()
            fn(b, up)
            out[name + ('Up' if up else '')] = done(b, name + ('Up' if up else ''))

    def a(b, up):  # a man in a long coat and a flat cap
        f = figure(b, 1.0, 0.40, MAN, MAN_HEAD, (UP, UP) if up else (DOWN, DOWN))
        flat_cap(b, f['crown'], f['r'])

    def w(b, up):  # a woman in a long coat with a fur collar, and a cloche hat; she waves with one hand
        f = figure(b, 0.92, 0.28, [(0.28, 0.19, 0.24), (0.98, 0.11, 0.165), (1.31, 0.1, 0.185)], (1.31, 1.535, 0.082), (DOWN, WAVE) if up else (DOWN, DOWN),
                   trousers='#3a3230')
        stack(b, [(0.0, 1.265, 0.0, 0.135, 0.205), (0.012, 1.345, 0.0, 0.105, 0.15)], 6, S('#4f3d2c'), phase=math.pi / 6)
        cloche(b, f['crown'], f['r'])

    def c(b, up):  # a man in a sweater and a beret, his skis held upright beside him
        f = figure(b, 1.0, 0.8, [(0.80, 0.148, 0.212), (1.06, 0.132, 0.197), (1.42, 0.115, 0.21)], (1.42, 1.61, 0.088), (HOLD, UP if up else DOWN),
                   trousers='#4a4338', leg_n=3)
        beret(b, f['crown'], f['r'])
        hand = f['hands'][0]
        wood = (S('#b98445'), S('#a57238'))
        for k, dx in enumerate((-0.02, 0.02)):  # the pair, tails in the snow, tips up
            x, z = hand.x + 0.045 + dx, hand.z + 0.01 + dx
            pts = [(x, -0.05, z - 0.04), (x, -0.05, z + 0.04), (x - 0.03, 1.98, z + 0.04), (x - 0.03, 1.98, z - 0.04)]
            both(b, pts, wood[k])
            both(b, [pts[3], pts[2], (x + 0.06 - 0.03, 2.22, z)], wood[k])

    def d(b, up):  # a child in a knitted cap
        f = figure(b, 0.72, 0.44, [(0.44, 0.125, 0.17), (0.74, 0.105, 0.15), (0.99, 0.09, 0.158)], (0.99, 1.17, 0.078), (UP, UP) if up else (DOWN, DOWN),
                   trousers='#3a3a40')
        knitted_cap(b, f['crown'], f['r'])

    make('spectator24a', a)
    make('spectator24b', w)
    make('spectator24c', c)
    make('spectator24d', d)
    return out


def build_judge():
    """A judge: a long coat, a felt hat, a notebook held in both hands."""
    b = Builder()
    f = figure(b, 1.0, 0.36, [(0.36, 0.18, 0.245), (1.08, 0.14, 0.2), (1.43, 0.115, 0.215)], MAN_HEAD, (NOTE, NOTE), leg_n=3, mitten=None)
    brim_hat(b, f['crown'], f['r'])
    r, l = f['hands']
    pts = [(r.x - 0.04, r.y + 0.03, r.z + 0.04), (r.x + 0.1, r.y + 0.09, r.z + 0.04), (l.x + 0.1, l.y + 0.09, l.z - 0.04), (l.x - 0.04, l.y + 0.03, l.z - 0.04)]
    both(b, pts[::-1], S('#ece6d2'), S('#3a2b20'))
    return done(b, 'judge24')


def build_measurer():
    """A man at the slope's edge with a 3 m measuring pole upright in his right hand."""
    b = Builder()
    f = figure(b, 1.0, 0.5, [(0.5, 0.165, 0.235), (1.08, 0.135, 0.195), (1.43, 0.11, 0.21)], MAN_HEAD, (HOLD, DOWN))
    flat_cap(b, f['crown'], f['r'])
    hand = f['hands'][0]
    wood, mark = S('#d9cba6'), S('#2b2a2e')
    pts = [(hand.x + 0.02, -0.05, hand.z), (hand.x + 0.012, 1.0, hand.z), (hand.x + 0.005, 2.0, hand.z), (hand.x, 3.0, hand.z)]
    rod(b, pts, [0.022, 0.021, 0.02, 0.018], 3, [wood, mark, wood], end=wood, ref=(1, 0, 0))  # a dark metre in the middle
    return done(b, 'measurer24')


def build_bandsman():
    """A bandsman of a French military band: a belted greatcoat and a kepi, both arms raised to play."""
    b = Builder()
    belt = S('#3a2a1c')
    f = figure(b, 1.0, 0.42, [(0.42, 0.18, 0.245), (1.0, 0.14, 0.2), (1.055, 0.142, 0.202), (1.43, 0.12, 0.215)], MAN_HEAD, (PLAY, PLAY),
               trousers='#566373', coat_mats=[COAT, belt, COAT], arm_n=4)
    kepi(b, f['crown'], f['r'])
    return done(b, 'bandsman24')


# ---------- the band's instruments ----------
# Each has its origin at the mouthpiece and points forward (+x), as the bandsman holds it.

def bell(b, at, to, r0, r1, n=6, mat=None, inside=None):
    """A horn's bell: a cone from `at` (radius r0) that flares out at `to` (radius r1), with its dark mouth."""
    mat = mat or S(BRASS)
    a, c = Vector(at), Vector(to)
    mid = a.lerp(c, 0.7)
    ids = rod(b, [a, mid, c], [r0, r0 + (r1 - r0) * 0.35, r1], n, mat)
    # the mouth: a shallow cone back into the bell
    pole = b.vert(tuple(c.lerp(a, 0.3)))
    ring = ids[-1]
    for k in range(n):
        b.face((ring[k], pole, ring[(k + 1) % n]), inside or S('#6a5214'))


def build_cornet():
    b = Builder()
    brass, dark = S(BRASS), S(BRASS_DARK)
    rod(b, [(0.0, 0.0, 0.0), (0.03, 0.0, 0.0)], [0.011, 0.006], 3, dark)  # the mouthpiece, at the lips
    rod(b, [(0.03, 0.0, 0.0), (0.27, 0.0, 0.0)], [0.007, 0.009], 3, brass)
    bell(b, (0.27, 0.0, 0.0), (0.44, 0.0, 0.0), 0.011, 0.062, n=4)
    open_box(b, (0.15, -0.085, -0.02), (0.215, 0.02, 0.02), dark)  # the three valves
    rod(b, [(0.08, -0.012, 0.0), (0.07, -0.07, 0.0), (0.33, -0.07, 0.0), (0.33, -0.012, 0.0)], [0.008] * 4, 3, brass)  # the loop under the bell
    return done(b, 'cornet24')


def build_horn():
    """A French horn: a round coil held before the chest, its wide bell down and back at the player's right."""
    b = Builder()
    brass, dark = S(BRASS), S(BRASS_DARK)
    rod(b, [(0.0, 0.0, 0.0), (0.03, -0.004, 0.0)], [0.01, 0.005], 3, dark, start=dark)
    centre = Vector((0.2, -0.2, 0.05))
    r = 0.14
    ring = [tuple(centre + Vector((r * math.cos(a), r * math.sin(a), 0.03 * math.sin(a * 0.5)))) for a in [math.radians(115 - 58 * k) for k in range(7)]]
    rod(b, [(0.03, -0.004, 0.0), ring[0]], [0.006, 0.009], 3, brass)
    rod(b, ring, [0.012] * 7, 3, brass)
    bell(b, ring[-1], (0.1, -0.44, 0.24), 0.016, 0.135, n=6)
    open_box(b, (0.16, -0.25, 0.0), (0.24, -0.16, 0.035), dark)  # the valves, in the coil
    return done(b, 'horn24')


def build_tuba():
    """A bass tuba: a tall oval of wide tube against the chest, the bell up beside the player's head."""
    b = Builder()
    brass, dark = S(BRASS), S(BRASS_DARK)
    rod(b, [(0.0, 0.0, 0.0), (0.035, -0.005, 0.0)], [0.013, 0.007], 3, dark, start=dark)
    rod(b, [(0.035, -0.005, 0.0), (0.16, -0.2, -0.07)], [0.008, 0.014], 3, brass)
    body = [(0.16, -0.2, -0.07), (0.2, -0.62, -0.08), (0.29, -0.72, 0.03), (0.27, -0.1, 0.12), (0.25, 0.1, 0.13)]
    rod(b, body, [0.02, 0.036, 0.052, 0.06, 0.065], 4, brass)
    bell(b, body[-1], (0.24, 0.36, 0.13), 0.065, 0.2, n=6)
    open_box(b, (0.2, -0.42, -0.04), (0.29, -0.26, 0.02), dark)
    return done(b, 'tuba24')


def build_drum():
    """A side drum on its strap, with the two sticks over it. The origin is the strap at the back of the neck; the
    drum hangs in front of the belt, tilted to the player's left."""
    b = Builder()
    shell, hoop, skin = S('#8a2f2a'), S(BRASS_DARK), S('#ece4cf')
    centre = Vector((0.31, -0.5, -0.06))
    axis = Vector((0.18, 1.0, 0.12)).normalized()
    u = axis.cross(Vector((0, 0, 1))).normalized()
    v = u.cross(axis)
    n = 6
    ring = lambda h, r: [tuple(centre + axis * h + (u * math.cos(2 * math.pi * k / n) + v * math.sin(2 * math.pi * k / n)) * r) for k in range(n)]
    b.grid([ring(-0.085, 0.185), ring(-0.07, 0.192), ring(0.07, 0.192), ring(0.085, 0.185)], lambda r, c: shell if r == 1 else hoop, closed=True)
    face_to(b, ring(0.085, 0.185), skin, axis)
    face_to(b, ring(-0.085, 0.185), skin, -axis)
    for z in (0.11, -0.11):  # the strap, from the hoop up round the neck
        a = centre + axis * 0.085 + Vector((-0.17, 0.0, z))
        both(b, [tuple(a + Vector((0, 0, 0.02))), tuple(a - Vector((0, 0, 0.02))), (0.0, -0.01, z * 0.6 - 0.02), (0.0, -0.01, z * 0.6 + 0.02)], S('#e8e2d2'))
    # the sticks: from the hands, which are up before the chest, down to the skin
    wood = S('#c9a56b')
    head = centre + axis * 0.09
    for side in (1, -1):
        rod(b, [(0.33, -0.06, side * 0.1), tuple(head + Vector((0.02, 0.0, side * 0.03)))], [0.011, 0.007], 3, wood)
    return done(b, 'drum24')


# ---------- the official at the flagpole ----------

def build_official():
    """The man who hoists the flag: an open overcoat over a blazer, a flat cap. His arms are officialArm24."""
    b = Builder()
    coat, blazer, shirt, cap = S('#4a4a52'), S('#1d2741'), S('#f1eee4'), S('#5d5548')
    trousers, boot = S('#b9b29f'), S('#241d18')
    for s in (-1, 1):
        z = s * 0.1
        stack(b, [(0.035, -0.04, z, 0.15, 0.08), (0.0, 0.13, z, 0.092, 0.084), (0.0, 0.62, z, 0.095, 0.09)], 5, [boot, trousers], phase=math.pi / 5)
    levels = [(0.0, 0.5, 0.0, 0.175, 0.24), (0.0, 0.8, 0.0, 0.156, 0.215), (0.0, 1.1, 0.0, 0.142, 0.2), (0.005, 1.32, 0.0, 0.152, 0.226), (0.0, 1.47, 0.0, 0.105, 0.19)]
    stack(b, levels, 8, coat, phase=math.pi / 8, top=coat)
    # the coat hangs open: the blazer, the shirt and a tie show down its front
    x = 0.176
    face_to(b, [(x - 0.03, 0.56, -0.05), (x - 0.03, 0.56, 0.05), (x - 0.028, 1.34, 0.062), (x - 0.028, 1.34, -0.062)], blazer, (1, 0, 0))
    face_to(b, [(x - 0.024, 1.2, 0.0), (x - 0.048, 1.42, 0.05), (x - 0.048, 1.42, -0.05)], shirt, (1, 0, 0))
    face_to(b, [(x - 0.02, 1.22, 0.0), (x - 0.04, 1.4, 0.014), (x - 0.04, 1.4, -0.014)], S('#8a2424'), (1, 0, 0))
    head = [(0.01, 1.45, 0.0, 0.06, 0.058), (0.015, 1.52, 0.0, 0.086, 0.078), (0.018, 1.6, 0.0, 0.096, 0.088), (0.015, 1.665, 0.0, 0.09, 0.084)]
    stack(b, head, 8, S(SKIN), phase=math.pi / 8)
    nose = [(0.103, 1.555, -0.016), (0.103, 1.555, 0.016), (0.104, 1.61, 0.0)]
    tip = (0.135, 1.563, 0.0)
    for i in range(3):
        face_to(b, [nose[i], nose[(i + 1) % 3], tip], S(SKIN), (1, 0.2 if i else -1, 0))
    flat_cap(b, (0.015, 1.665, 0.0), 0.095, mat=cap, n=8)
    return done(b, 'official24')


def build_official_arm():
    """His right arm in the overcoat's sleeve, a little bent, the fist closed round the rope. The origin is the
    shoulder; the game mirrors it for the left and turns each at the shoulder to haul hand over hand."""
    b = Builder()
    coat, glove = S('#4a4a52'), S('#3a2c20')
    hand = Vector(O_HAND)
    pts = [(0.0, 0.05, -0.01), (0.0, 0.0, 0.0), (0.05, -0.29, 0.015), tuple(hand - Vector((0.05, -0.085, 0.0))), tuple(hand + Vector((0.03, -0.045, 0.0)))]
    rod(b, pts, [0.03, 0.074, 0.06, 0.047, 0.05], 5, [coat, coat, coat, glove], start=coat, end=glove)
    return done(b, 'officialArm24')


# ---------- Pierre de Coubertin ----------
#
# Small (1.62 m), about sixty: white hair round a bald crown, a full white moustache, a dark overcoat with a velvet
# collar. He is always himself, so every face is `solid`. The body carries the left arm, whose hand holds the hat at
# his side; the hat, the right arm in two parts and a leg are parts of their own, each with its joint at its origin.

C_COAT = '#2b2c33'
C_VELVET = '#111114'
C_WHITE = '#f2f0ea'
C_SKIN = '#e6bda5'
C_LEVELS = [(0.0, 0.40, 0.0, 0.176, 0.226), (0.0, 0.66, 0.0, 0.160, 0.205), (0.005, 0.94, 0.0, 0.140, 0.180), (0.012, 1.12, 0.0, 0.152, 0.192),
            (0.0, 1.25, 0.0, 0.125, 0.205), (0.0, 1.315, 0.0, 0.075, 0.105)]


def coat_x(y, z):
    """How far forward the coat's front is at a height, z from the middle."""
    for lo, hi in zip(C_LEVELS, C_LEVELS[1:]):
        if lo[1] <= y <= hi[1]:
            t = (y - lo[1]) / (hi[1] - lo[1])
            cx, rx, rz = lerp(lo[0], hi[0], t), lerp(lo[3], hi[3], t), lerp(lo[4], hi[4], t)
            return cx + rx * math.sqrt(max(0.0, 1 - (z / rz) ** 2))
    return 0.0


def build_coubertin():
    b = Builder()
    coat, velvet, white, skin = S(C_COAT), S(C_VELVET), S(C_WHITE), S(C_SKIN)
    ids = stack(b, C_LEVELS, 10, [coat, S('#303139'), coat, S('#303139'), coat], phase=math.pi / 10, top=coat)
    b.cap(ids[0], S('#0c0c0e'))  # under the coat's hem
    # the velvet collar, the lapels, the shirt and the tie in the opening
    stack(b, [(-0.006, 1.295, 0.0, 0.102, 0.128), (-0.012, 1.35, 0.0, 0.076, 0.088)], 8, velvet, phase=math.pi / 8)
    on = lambda y, z, out=0.007: (coat_x(y, z) + out, y, z)
    for s in (-1, 1):
        face_to(b, [on(1.30, s * 0.07), on(1.255, s * 0.085), on(1.13, s * 0.012), on(1.285, s * 0.022)], velvet, (1, 0.3, 0))
    face_to(b, [on(1.14, 0.0, 0.004), on(1.30, 0.045, 0.004), on(1.30, -0.045, 0.004)], white, (1, 0.3, 0))
    face_to(b, [on(1.17, 0.0, 0.009), on(1.292, 0.014, 0.009), on(1.292, -0.014, 0.009)], S('#2b2f45'), (1, 0.3, 0))
    face_to(b, [on(1.225, -0.078, 0.011), on(1.225, -0.062, 0.011), on(1.241, -0.062, 0.011), on(1.241, -0.078, 0.011)], S('#b3261e'), (1, 0, 0))  # a rosette
    button = S('#0d0d10')
    for y in (1.06, 0.93, 0.80):
        for z in (-0.055, 0.055):
            face_to(b, [on(y - 0.012, z - 0.012, 0.005), on(y - 0.012, z + 0.012, 0.005), on(y + 0.012, z + 0.012, 0.005), on(y + 0.012, z - 0.012, 0.005)], button, (1, 0, 0))
    # the head: a bald crown
    head = [(0.0, 1.30, 0.0, 0.052, 0.05), (0.012, 1.385, 0.0, 0.074, 0.066), (0.016, 1.45, 0.0, 0.088, 0.078), (0.014, 1.525, 0.0, 0.090, 0.082),
            (0.004, 1.585, 0.0, 0.074, 0.068)]
    ids = stack(b, head, 8, skin, phase=math.pi / 8)
    b.fan(ids[-1], (0.0, C_HEIGHT, 0.0), skin)
    fx = 0.016 + 0.088 * math.cos(math.pi / 8)  # the face's flat front
    nose = [(fx - 0.003, 1.447, -0.015), (fx - 0.003, 1.447, 0.015), (fx - 0.001, 1.505, 0.0)]
    tip = (fx + 0.032, 1.455, 0.0)
    for i, facing in enumerate(((0, -1, 0), (1, 0.3, 1), (1, 0.3, -1))):
        face_to(b, [nose[i], nose[(i + 1) % 3], tip], skin, facing)
    for s in (-1, 1):
        # the moustache: full, and long past the corners of the mouth
        rod(b, [(fx + 0.006, 1.434, s * 0.003), (fx + 0.002, 1.425, s * 0.036), (fx - 0.018, 1.398, s * 0.064)], [0.012, 0.0145, 0.005], 4, white, start=white, end=white,
            ref=(0, 1, 0))
        z0, z1 = sorted((s * 0.018, s * 0.052))
        face_to(b, [(fx + 0.001, 1.512, z0), (fx - 0.006, 1.512, z1), (fx - 0.005, 1.522, z1), (fx + 0.002, 1.524, z0)], white, (1, 0, 0))  # an eyebrow
        face_to(b, [(fx + 0.001, 1.488, z0 + 0.006), (fx - 0.004, 1.488, z1 - 0.006), (fx - 0.004, 1.5, z1 - 0.006), (fx + 0.001, 1.5, z0 + 0.006)], S('#2a2320'), (1, 0, 0))
    # white hair, from ear to ear round the back
    angles = [math.radians(75 + 210 * k / 6) for k in range(7)]
    rows = []
    for y, grow in ((1.425, 1.05), (1.49, 1.09), (1.555, 1.0)):
        cx, rx, rz = [Curve([(lv[1], lv[i]) for lv in head])(y) for i in (0, 3, 4)]
        rows.append([(cx + rx * grow * math.cos(a), y, rz * grow * math.sin(a)) for a in angles])
    b.grid(rows, white, closed=False)
    # the left arm, hanging; its hand holds the hat by the brim
    sleeve = S(C_COAT)
    hand = Vector(C_LEFT_HAND)
    pts = [(0.0, 1.30, -0.15), (0.0, C_SHOULDER[1], -C_SHOULDER[2]), (-0.02, 0.99, -0.236), (0.045, 0.79, -0.226), tuple(hand - Vector((0.0, 0.03, 0.0)))]
    rod(b, pts, [0.04, 0.068, 0.056, 0.044, 0.036], 6, [sleeve, sleeve, sleeve, skin], start=sleeve, end=skin)
    return done(b, 'coubertin24')


def build_coubertin_arm():
    """The right upper arm in the overcoat's sleeve: the shoulder at the origin, the elbow 0.27 below, a ball at each."""
    b = Builder()
    sleeve = S(C_COAT)
    ids = stack(b, [(0.0, 0.036, 0.0, 0.058, 0.058), (0.0, 0.0, 0.0, 0.069, 0.069), (0.0, -0.13, 0.0, 0.059, 0.058), (0.0, -C_UPPER, 0.0, 0.055, 0.054),
                    (0.0, -C_UPPER - 0.036, 0.0, 0.04, 0.04)][::-1], 6, sleeve)
    b.fan(ids[0], (0.0, -C_UPPER - 0.056, 0.0), sleeve, flip=True)
    b.fan(ids[-1], (0.0, 0.066, 0.0), sleeve)
    return done(b, 'coubertinArm24')


def build_coubertin_forearm():
    """The right forearm and the bare hand, open, the palm towards the body (-z): the elbow at the origin."""
    b = Builder()
    sleeve, skin = S(C_COAT), S(C_SKIN)
    wrist = -C_FOREARM
    ids = stack(b, [(0.0, wrist - 0.012, 0.0, 0.034, 0.034), (0.0, wrist - 0.012, 0.0, 0.041, 0.04), (0.0, wrist, 0.0, 0.043, 0.042), (0.0, 0.0, 0.0, 0.055, 0.054),
                    (0.0, 0.028, 0.0, 0.046, 0.046)], 6, [S(C_WHITE), S(C_WHITE), sleeve, sleeve], bottom=S(C_WHITE))
    b.fan(ids[-1], (0.0, 0.052, 0.0), sleeve)
    palm = stack(b, [(0.014, wrist - 0.098, -0.004, 0.027, 0.013), (0.008, wrist - 0.05, 0.0, 0.04, 0.018), (0.0, wrist - 0.008, 0.0, 0.03, 0.022)], 6, skin)
    b.cap(palm[0], skin)
    rod(b, [(0.03, wrist - 0.022, -0.004), (0.06, wrist - 0.066, -0.012)], [0.012, 0.009], 3, skin, end=skin)  # the thumb
    return done(b, 'coubertinForearm24')


def build_coubertin_leg():
    """The right leg: a trouser leg and a black shoe, the hip joint at the origin, the sole 0.80 below. The game
    mirrors it for the left. Its top is inside the overcoat, whose hem is at the knee."""
    b = Builder()
    cloth, shoe = S('#4c4c53'), S('#111113')
    ids = stack(b, [(0.0, -0.725, 0.0, 0.056, 0.054), (0.005, -0.38, 0.0, 0.064, 0.062), (0.0, 0.0, 0.0, 0.085, 0.08)], 6, cloth, phase=math.pi / 6, top=cloth)
    rod(b, [(-0.058, -0.762, 0.0), (0.05, -0.752, 0.0), (0.178, -0.776, 0.0)], [0.038, 0.048, 0.024], 5, shoe, start=shoe, end=shoe)
    return done(b, 'coubertinLeg24')


def build_coubertin_hat():
    """The bowler: a round crown and a narrow curled brim. The origin is the middle of its opening; +y is up
    through the crown."""
    b = Builder()
    felt, band, lining = S('#17171a'), S('#0b0b0d'), S('#3a2d22')
    n = 8
    ring = lambda y, rx, rz: [(rx * math.cos(2 * math.pi * k / n + math.pi / n), y + 0.014 * abs(math.sin(2 * math.pi * k / n + math.pi / n)) * (rx > 0.12), rz * math.sin(2 * math.pi * k / n + math.pi / n))
                              for k in range(n)]
    under = b.grid([ring(0.0, 0.097, 0.086), ring(0.004, 0.15, 0.134)], felt, closed=True, flip=True)
    rows = [ring(0.008, 0.15, 0.134), ring(0.012, 0.099, 0.088), ring(0.04, 0.1, 0.089), ring(0.09, 0.097, 0.086), ring(0.128, 0.07, 0.062)]
    ids = b.grid(rows[::-1], lambda r, c: band if r == 2 else felt, closed=True, flip=True)
    b.fan(ids[0], (0.0, 0.143, 0.0), felt)
    b.fan(under[0], (0.0, 0.1, 0.0), lining, flip=True)  # the inside, seen when he holds it
    return done(b, 'coubertinHat24')


# ---------- the ceremony's furniture ----------

def build_barrier():
    """A section of low wooden barrier, 3 m: two rails on two posts. It runs along x."""
    b = Builder()
    post, rail = S(BEAM), (S(TIMBER[0]), S(TIMBER[2]))
    for x in (-1.2, 1.2):
        open_box(b, (x - 0.05, -0.3, -0.05), (x + 0.05, 1.0, 0.05), post)
    for k, y in enumerate((0.45, 0.88)):
        beam(b, (-1.5, y, -0.065), (1.5, y, -0.065), 0.03, 0.13, rail[k])
    return done(b, 'barrier24')


def build_ceremony_pole():
    """The ceremonial flagpole: a tapered wooden mast on a stepped foot, a truck and a ball on top, the halyard down
    its front (+x) to a cleat."""
    b = Builder()
    wood, dark, gold, rope = S('#d8c9a3'), S('#8a6d48'), S('#d9b441'), S(ROPE)
    open_box(b, (-0.45, -0.1, -0.45), (0.45, 0.18, 0.45), dark)
    open_box(b, (-0.28, 0.18, -0.28), (0.28, 0.36, 0.28), S('#9a7a52'))
    stack(b, [(0, 0.36, 0, 0.085, 0.085), (0, 4.5, 0, 0.07, 0.07), (0, CEREMONY_POLE - 0.14, 0, 0.045, 0.045)], 5, [wood, wood])
    ids = stack(b, [(0, CEREMONY_POLE - 0.14, 0, 0.1, 0.1), (0, CEREMONY_POLE - 0.09, 0, 0.1, 0.1)], 5, dark, top=dark)  # the truck
    ball = stack(b, [(0, CEREMONY_POLE - 0.02, 0, 0.065, 0.065)], 4, gold)[0]
    b.fan(ball, (0, CEREMONY_POLE + 0.06, 0), gold)
    b.fan(ball, (0, CEREMONY_POLE - 0.09, 0), gold, flip=True)
    for z in (0.06, -0.06):  # the halyard: a loop over the truck's sheave, both parts made fast below
        rod(b, [(0.05, HALYARD_TOP, z), (CLEAT[0] + 0.01, CLEAT[1] + 0.05, z * 0.4)], [0.008, 0.008], 3, rope, ref=(1, 0, 0))
    beam(b, (CLEAT[0], CLEAT[1], -0.09), (CLEAT[0], CLEAT[1], 0.09), 0.03, 0.03, dark)  # the cleat
    open_box(b, (CLEAT[0] - 0.02, CLEAT[1] - 0.035, -0.035), (CLEAT[0] + 0.03, CLEAT[1] + 0.045, 0.035), rope, top=False)  # the rope wound on it
    return done(b, 'ceremonyPole24')


def build_table():
    """A wooden table with turned legs, 1.8 m long (along z) and 0.8 across. The origin is the middle of its foot."""
    b = Builder()
    w, l, h = TABLE
    wood, leg = S('#8a5f3c'), S('#6f4a2e')
    open_box(b, (-w / 2, h - 0.04, -l / 2), (w / 2, h, l / 2), wood, bottom=True)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.07), sz * (l / 2 - 0.08)
            stack(b, [(x, -0.02, z, 0.024, 0.024), (x, 0.36, z, 0.042, 0.042), (x, h - 0.04, z, 0.03, 0.03)], 3, leg, phase=math.pi / 6 * (sx + sz))
    return done(b, 'ceremonyTable24')


def cloth_point(u, v):
    """The table's cloth: u along the table (0 at +z, the left of whoever stands before it; 1 at -z), v across it
    (0 at the front hem, 1 at the back hem). Returns the point."""
    w, l, h = TABLE
    top = h + CLOTH_UP
    front, back, end = top - CLOTH_FRONT, top - CLOTH_BACK, top - CLOTH_END
    across = front + w + back
    along = l + 2 * end
    s = v * across  # from the front hem
    a = u * along - end  # along the table's top, from its +z end
    z = l / 2 - clamp(a, 0.0, l)
    over = -a if a < 0 else (a - l if a > l else 0.0)  # how far down an end
    if s < front:
        d = front - s  # how far down the front
        fold = 0.035 * math.sin(u * along * 9.5) * smoothstep(0.0, 0.3, d)  # the folds grow towards the hem
        x, y = w / 2 + 0.012 + 0.03 * smoothstep(0.0, 0.25, d) + fold, top - d
    elif s > front + w:
        d = s - front - w
        x, y = -w / 2 - 0.012 - 0.02 * smoothstep(0.0, 0.25, d), top - d
    else:
        x, y = w / 2 - (s - front), top
    if over:
        zz = math.copysign(l / 2 + 0.012 + 0.025 * smoothstep(0.0, 0.25, over), l / 2 - a)
        return (clamp(x, -w / 2, w / 2), top - over, zz)
    return (x, y, z)


def build_table_cloth():
    """The tricolour cloth: over the top, down the front in folds to 20 cm over the snow, a shorter fall at the back
    and at both ends. One layer, seen from outside. Its picture is the whole cloth laid flat."""
    b = Builder()
    w, l, h = TABLE
    top = h + CLOTH_UP
    front, back, end = top - CLOTH_FRONT, top - CLOTH_BACK, top - CLOTH_END
    across, along = front + w + back, l + 2 * end
    us = [(end + l * k / 8) / along for k in range(9)]
    vs = [0.0, front * 0.5 / across, front / across, (front + w) / across, 1.0]
    mats = [shade('paint', '#e2e2e2'), shade('paint', '#f4f4f4'), shade('paint'), shade('paint', '#dcdcdc')]
    uv = {}

    def put(u, v):
        p = cloth_point(u, v)
        uv[tuple(round(c, 5) for c in p)] = (u, v)
        return p

    rows = [[put(u, v) for u in us] for v in vs]
    b.grid(rows, lambda r, c: mats[r], closed=False, flip=True)
    # the ends: each a flap from the table's edge down, a little narrower than the table is deep
    v0, v1 = (front + 0.04) / across, (front + w - 0.04) / across
    for u_edge, u_hem, flip in ((us[0], 0.0, False), (us[-1], 1.0, True)):
        flap = [[put(u_edge, v0), put(u_edge, (v0 + v1) / 2), put(u_edge, v1)], [put(u_hem, v0), put(u_hem, (v0 + v1) / 2), put(u_hem, v1)]]
        b.grid(flap, mats[3], closed=False, flip=flip)
    obj = b.to_object('tableCloth24', sharp=50, merge=1e-6, fix_normals=False)
    vgpm.set_uv(obj, lambda p, n: uv[min(uv, key=lambda q: (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2)])
    return obj


def build_medal_case():
    """A small flat case, 9 x 9 cm, open, its lid standing at the back (-x), a medal lying in it."""
    b = Builder()
    leather, lining, bronze = S('#5a1f24'), S('#e9e1cc'), S('#b07a3c')
    open_box(b, (-0.045, 0.0, -0.045), (0.045, 0.014, 0.045), leather)
    face_to(b, [(-0.039, 0.0155, -0.039), (0.039, 0.0155, -0.039), (0.039, 0.0155, 0.039), (-0.039, 0.0155, 0.039)], lining, (0, 1, 0))
    lid = [(-0.045, 0.014, -0.045), (-0.045, 0.014, 0.045), (-0.075, 0.098, 0.045), (-0.075, 0.098, -0.045)]
    face_to(b, lid, lining, (1, 0.2, 0))
    face_to(b, [tuple(Vector(q) + Vector((-0.004, -0.001, 0))) for q in lid], leather, (-1, 0, 0))
    disc = [(0.029 * math.cos(2 * math.pi * k / 8), 0.0185, 0.029 * math.sin(2 * math.pi * k / 8)) for k in range(8)]
    face_to(b, disc, bronze, (0, 1, 0))
    return done(b, 'medalCase24')


# ---------- the hill ----------

def build_tower():
    """The timber judges' tower: three floors on four posts, planked at the back and the sides, open to the front
    (+x), a pitched roof with snow, a ladder up its right side (+z). The origin is the middle of its foot."""
    b = Builder()
    h = TOWER_HALF
    post, deck, rail = S(BEAM), S('#9a7858'), S(TIMBER[2])
    for x in (-1.4, 1.4):
        for z in (-1.4, 1.4):
            open_box(b, (x - 0.09, -0.4, z - 0.09), (x + 0.09, TOWER_EAVE, z + 0.09), post, top=False)
    for y in TOWER_FLOORS:
        open_box(b, (-h, y - 0.09, -h), (h, y, h), deck, bottom=True)
        both(b, [(h - 0.03, y + 0.84, -h), (h - 0.03, y + 0.84, h), (h - 0.03, y + 1.0, h), (h - 0.03, y + 1.0, -h)], rail)  # the rail the judges lean on
    # planks: the back wall and both sides, each seen from outside and from inside
    lo = TOWER_FLOORS[0]
    for k, (a, c) in enumerate((((-h + 0.05, -h + 0.05), (-h + 0.05, h - 0.05)), ((-h + 0.05, -h + 0.05), (h - 0.3, -h + 0.05)), ((h - 0.3, h - 0.05), (-h + 0.05, h - 0.05)))):
        for y0, y1, tone in ((lo, 3.9, TIMBER[k % 3]), (3.9, TOWER_EAVE, TIMBER[(k + 1) % 3])):
            both(b, [(a[0], y0, a[1]), (c[0], y0, c[1]), (c[0], y1, c[1]), (a[0], y1, a[1])], S(tone), S('#6b4f36'))
    # the roof: its ridge runs along z, so it falls to the front and to the back; snow lies on it
    e, zr = 1.95, 1.85
    snow, shadow, under = S(SNOW), S(SNOW_SHADE), S('#6b4f36')
    for s in (-1, 1):
        eave, ridge = (s * e, TOWER_EAVE - 0.12), (0.0, TOWER_RIDGE)
        face_to(b, [(eave[0], eave[1], -zr), (eave[0], eave[1], zr), (ridge[0], ridge[1], zr), (ridge[0], ridge[1], -zr)], under, (s * 0.1, -1, 0))
        up = 0.16
        top = [(eave[0], eave[1] + up * 0.7, -zr), (eave[0], eave[1] + up * 0.7, zr), (ridge[0], ridge[1] + up, zr), (ridge[0], ridge[1] + up, -zr)]
        face_to(b, top, snow, (s * 0.3, 1, 0))
        face_to(b, [(eave[0], eave[1], -zr), (eave[0], eave[1], zr), top[1], top[0]], shadow, (s, 0, 0))
        for z in (-zr, zr):
            face_to(b, [(eave[0], eave[1], z), (ridge[0], ridge[1], z), (ridge[0], ridge[1] + up, z), (eave[0], eave[1] + up * 0.7, z)], shadow, (0, 0, z))
    for z in (-h + 0.05, h - 0.05):  # the gables
        both(b, [(-1.45, TOWER_EAVE, z), (1.45, TOWER_EAVE, z), (0.0, TOWER_RIDGE - 0.05, z)], S(TIMBER[0]), S('#6b4f36'))
    # the ladder, up the right side to the top floor
    foot, head = Vector((-1.25, -0.2, h + 0.75)), Vector((-0.75, TOWER_FLOORS[2] + 0.9, h + 0.12))
    across = Vector((0.5, 0.0, 0.0))
    for k in (0, 1):
        rod(b, [tuple(foot + across * k), tuple(head + across * k)], [0.035, 0.035], 3, post, ref=(1, 0, 0))
    for k in range(1, 10):
        q = foot.lerp(head, k / 10.5 + 0.04)
        both(b, [tuple(q + Vector((0, -0.025, 0))), tuple(q + across + Vector((0, -0.025, 0))), tuple(q + across + Vector((0, 0.025, 0))), tuple(q + Vector((0, 0.025, 0)))], rail)
    rod(b, [(0.0, TOWER_RIDGE, 0.0), (0.0, TOWER_RIDGE + 1.6, 0.0)], [0.03, 0.022], 3, S(POLE_WOOD), end=S(POLE_WOOD), ref=(1, 0, 0))  # the staff for the tricolour
    return done(b, 'judgeTower24', sharp=30)


def build_rope_stake():
    """A wooden stake for the rope: 1.2 m above the snow, 0.3 m in it. The game strings the rope."""
    b = Builder()
    wood = S('#7d5a3c')
    stack(b, [(0.0, -0.3, 0.0, 0.034, 0.034), (0.008, 1.2, 0.0, 0.027, 0.027)], 4, wood, phase=math.pi / 4, top=S('#96704c'))
    return done(b, 'ropeStake24')


def build_skis_in_snow():
    """A pair of skis and two poles stuck upright in the snow, as on the poster: 2.3 m high."""
    b = Builder()
    wood, bamboo = (S('#b98445'), S('#a57238')), S('#cfae62')
    for k, (x, z, lean) in enumerate(((0.0, -0.07, 0.05), (0.03, 0.07, -0.03))):
        foot = [(x, -0.1, z - 0.042), (x, -0.1, z + 0.042)]
        mid = [(x + lean, 1.92, z - 0.045 + lean), (x + lean, 1.92, z + 0.045 + lean)]
        tip = (x + lean + 0.11, 2.3 - 0.04 * k, z + lean)
        both(b, [foot[0], foot[1], mid[1], mid[0]], wood[k])
        both(b, [mid[0], mid[1], tip], wood[k])
    for x, z, dx, dz in ((0.16, -0.16, 0.05, 0.1), (0.2, 0.2, -0.04, -0.12)):
        rod(b, [(x, -0.1, z), (x + dx, 1.36, z + dz)], [0.012, 0.01], 3, bamboo, ref=(1, 0, 0))
    return done(b, 'skisInSnow24')


def build_flag_pole():
    """A wooden flagpole for the hill's rim, 6 m, a ball on top."""
    b = Builder()
    wood, ball = S(POLE_WOOD), S('#d9b441')
    stack(b, [(0, -0.4, 0, 0.05, 0.05), (0, FLAG_POLE, 0, 0.03, 0.03)], 5, wood)
    ring = stack(b, [(0, FLAG_POLE + 0.04, 0, 0.055, 0.055)], 4, ball)[0]
    b.fan(ring, (0, FLAG_POLE + 0.11, 0), ball)
    b.fan(ring, (0, FLAG_POLE - 0.03, 0), ball, flip=True)
    return done(b, 'flagPole24', sharp=50)


def build_flag_cloth():
    """The flag's cloth, flat: 4 x 3 squares, 1.5 x 1.0 m. As flagCloth52: its origin is the top corner at the pole,
    it hangs down and flies to +z, and u says how far a corner is from the pole."""
    b = Builder()
    w, h = FLAG_CLOTH
    nu, nv = 4, 3
    rows = [[(0.0, -h * j / nv, 0.035 + w * i / nu) for i in range(nu + 1)] for j in range(nv + 1)]
    b.grid(rows, shade('paint'), closed=False)
    obj = b.to_object('flagCloth24', sharp=60, fix_normals=False)
    vgpm.set_uv(obj, lambda p, n: ((p[2] - 0.035) / w, 1 + p[1] / h))
    return obj


def conifer(b, tiers, n, trunk, greens, seed):
    """Tiers of drooping boughs with snow on their upper sides: (height of the lower edge, radius, how tall)."""
    bark, snow, shadow = S('#3f2d20'), S('#eef2f7'), S('#c9d6e6')
    stack(b, [(0, -0.5, 0, trunk, trunk), (0, tiers[0][0] + 0.8, 0, trunk * 0.8, trunk * 0.8)], 3, bark)
    for i, (y, r, tall) in enumerate(tiers):
        phase = 0.7 * i + seed
        rr = lambda k: r * (1 + wob(k + 7 * i, seed, 0.12))
        lower = [(rr(k) * math.cos(2 * math.pi * k / n + phase), y - 0.07 * r * math.cos(3 * k + i), rr(k) * math.sin(2 * math.pi * k / n + phase)) for k in range(n)]
        upper = [(q[0] * 0.72, y + tall * 0.27, q[2] * 0.72) for q in lower]
        ids = b.grid([lower, upper], S(greens[i % len(greens)]), closed=True)
        p = b.vert((0.0, y + tall, 0.0))
        for k in range(n):
            b.face((ids[1][k], p, ids[1][(k + 1) % n]), snow if k % 2 == 0 else shadow)


def build_pine_a():
    """A tall mountain spruce, 14 m: five tiers of dark boughs, snow on each."""
    b = Builder()
    conifer(b, [(1.7, 2.7, 3.7), (4.2, 2.25, 3.5), (6.6, 1.75, 3.3), (8.8, 1.25, 3.1), (10.7, 0.8, 3.3)], 5, 0.24, ('#16332a', '#1b3d30'), 1.0)
    return done(b, 'pine24a', sharp=35)


def build_pine_b():
    """A sparser pine, 18 m: a long bare trunk, a broken crown of flat pads of needles with snow on them."""
    b = Builder()
    bark, limb = S('#5a3b28'), S('#3f2d20')
    stack(b, [(0, -0.5, 0, 0.3, 0.3), (0.15, 8.0, 0.1, 0.2, 0.2), (0.0, 15.5, 0.0, 0.09, 0.09)], 4, [bark, S('#7a4a30')], phase=0.4)
    snow, shadow = S('#eef2f7'), S('#c9d6e6')
    greens = (S('#1d3a2c'), S('#16302a'), S('#24463a'))
    pads = [(1.7, 8.6, 0.6, 2.2, 1.5), (-1.5, 10.2, -0.9, 2.4, 1.6), (0.9, 11.8, -1.3, 2.1, 1.5), (-0.7, 13.2, 1.1, 2.0, 1.5), (0.5, 14.7, 0.2, 1.7, 1.6), (0.0, 16.6, 0.0, 1.1, 2.8)]
    n = 5
    for i, (x, y, z, r, tall) in enumerate(pads):
        ring = [b.vert((x + r * (1 + wob(k + 5 * i, 3, 0.18)) * math.cos(2 * math.pi * k / n + i), y + 0.25 * wob(k + i, 4), z + r * (1 + wob(k + 5 * i, 5, 0.18)) * math.sin(2 * math.pi * k / n + i)))
                for k in range(n)]
        low = b.vert((x * 0.4, y - tall * 0.95, z * 0.4))
        high = b.vert((x * 0.8, y + tall * 0.5, z * 0.8))
        for k in range(n):
            b.face((ring[(k + 1) % n], low, ring[k]), greens[(i + k) % 3])
            b.face((ring[k], high, ring[(k + 1) % n]), snow if (k + i) % 3 else shadow)
    for a, c in (((0.12, 7.2, 0.1), (1.5, 8.5, 0.5)), ((0.08, 9.0, 0.0), (-1.3, 10.1, -0.8))):
        rod(b, [a, c], [0.07, 0.04], 3, limb, ref=(1, 0, 0))
    return done(b, 'pine24b', sharp=35)


def build_trestle():
    """A section of the timber trestle under the take-off: three bents of two posts, cap beams, cross braces and
    a plank deck. 4 m long (along x), 3 m wide, 3 m high; the origin is the middle of its foot."""
    b = Builder()
    post, brace, deck = S(BEAM), S(TIMBER[1]), S('#9a7858')
    for x in (-1.8, 0.0, 1.8):
        for z in (-1.3, 1.3):
            open_box(b, (x - 0.08, -0.4, z - 0.08), (x + 0.08, 2.78, z + 0.08), post, top=False)
        beam(b, (x, 2.86, -1.5), (x, 2.86, 1.5), 0.16, 0.16, S(TIMBER[0]))
    open_box(b, (-2.0, 2.94, -1.5), (2.0, 3.0, 1.5), deck, bottom=True)
    plank = lambda a, c, w: both(b, [tuple(Vector(a) - Vector((0, w, 0))), tuple(Vector(c) - Vector((0, w, 0))), tuple(Vector(c) + Vector((0, w, 0))), tuple(Vector(a) + Vector((0, w, 0)))], brace)
    for z in (-1.39, 1.39):
        plank((-1.8, 0.2, z), (0.0, 2.6, z), 0.07)
        plank((0.0, 0.2, z), (1.8, 2.6, z), 0.07)
    for x, flip in ((-1.89, 1), (1.89, -1)):
        plank((x, 0.2, -1.3 * flip), (x, 2.6, 1.3 * flip), 0.07)
    return done(b, 'trestle24', sharp=30)


def build_plank_wall():
    """A section of the in-run's plank side wall: two boards on edge, 4 m long (along x), 0.6 m high, and a post
    behind them (+z). The track is on its -z side."""
    b = Builder()
    for k, (y0, y1) in enumerate(((0.0, 0.29), (0.31, 0.6))):
        both(b, [(-2.0, y0, 0.0), (2.0, y0, 0.0), (2.0, y1, 0.0), (-2.0, y1, 0.0)], S(TIMBER[k]), S(TIMBER[k + 1]))
    face_to(b, [(-2.0, 0.6, -0.02), (2.0, 0.6, -0.02), (2.0, 0.6, 0.02), (-2.0, 0.6, 0.02)], S(SNOW), (0, 1, 0))  # snow on its edge
    stack(b, [(0.0, -0.3, 0.06, 0.05, 0.05), (0.0, 0.66, 0.06, 0.045, 0.045)], 3, S(BEAM), phase=math.pi / 2)
    return done(b, 'plankWall24', sharp=30)


LENGTH_FACE = (0.5, 0.35, 1.2)  # wide, high, the height of its middle


def build_length_board():
    """A small wooden board on a stake, for a length ("40", "50"). Its face is lengthFace24."""
    b = Builder()
    w, h, at = LENGTH_FACE
    open_box(b, (-0.025, -0.3, -0.025), (0.025, at + 0.1, 0.025), S(BEAM))
    open_box(b, (-0.018, at - h / 2 - 0.02, -w / 2 - 0.02), (0.018, at + h / 2 + 0.02, w / 2 + 0.02), S('#e9e2cf'), bottom=True)
    return done(b, 'lengthBoard24', sharp=30)


def build_length_face():
    """The board's face, on both sides, each reading the right way round: the game paints the number."""
    b = Builder()
    w, h, at = LENGTH_FACE
    mat = shade('paint')
    for side in (1, -1):
        x = side * 0.0195
        pts = [(x, at - h / 2, side * w / 2), (x, at - h / 2, -side * w / 2), (x, at + h / 2, -side * w / 2), (x, at + h / 2, side * w / 2)]
        face_to(b, pts, mat, (side, 0, 0))
    obj = done(b, 'lengthFace24', sharp=30)
    vgpm.set_uv(obj, lambda p, n: ((w / 2 - p[2]) / w if n[0] > 0 else (p[2] + w / 2) / w, (p[1] - (at - h / 2)) / h))
    return obj


# ---------- the Mont Blanc range ----------
#
# As it stands over the valley floor at Chamonix, looking south: from the left the Chamonix needles (Charmoz, Grepon,
# Blaitiere, Plan) rising to the Aiguille du Midi, the highest of them; the gap of the Col du Midi; Mont Blanc du
# Tacul and Mont Maudit as steps up to the dome of Mont Blanc; the wide white Dome du Gouter before it and the rock
# step of the Aiguille du Gouter falling to the Aiguille de Bionnassay on the right. The Bossons glacier comes down
# from under Mont Blanc as a broken white tongue, through the forest almost to the valley; the smaller Taconnaz
# beside it. Dark forest to the tree line, snow above it, bare granite where it is too steep for snow to hold.
#
# One sheet of triangles from the foot (y 0, z 0) back and up to the skyline (z -150): it is only ever seen from
# the front (+z). The colours are worked out here, with the light low and from the right, and stored in the corners.

PEAKS = [  # x, height, half width, shape (under 1 a needle, 2 a dome), how much bare rock
    (-468, 204, 56, 0.9, 0.80),  # Grands Charmoz
    (-402, 222, 36, 0.75, 0.90),  # Grepon
    (-330, 233, 40, 0.75, 0.90),  # Blaitiere
    (-246, 247, 44, 0.75, 0.85),  # Aiguille du Plan
    (-152, 293, 48, 0.62, 0.90),  # Aiguille du Midi
    (-34, 270, 82, 1.7, 0.62),  # Mont Blanc du Tacul
    (52, 291, 62, 1.5, 0.58),  # Mont Maudit
    (140, 330, 100, 2.0, 0.10),  # Mont Blanc
    (258, 309, 104, 2.1, 0.08),  # Dome du Gouter
    (356, 256, 46, 0.95, 0.65),  # Aiguille du Gouter
    (444, 236, 62, 0.9, 0.45),  # Aiguille de Bionnassay
]
ROWS = [0.0, 0.07, 0.15, 0.22, 0.285, 0.35, 0.44, 0.53, 0.64, 0.75, 0.86, 0.94, 1.0]
RISE = Curve([(0.0, 0.0), (0.3, 0.33), (0.45, 0.45), (0.75, 0.76), (1.0, 1.0)])
LIGHT = Vector((0.74, 0.36, 0.56)).normalized()


def ridge(x):
    """The crest between the summits."""
    return 176 + 26 * noise(x / 95, 3.0) - 46 * smoothstep(400, 520, abs(x))


def ends(x):
    """The range falls away to the valley at both ends of the sheet."""
    return 1 - 0.7 * smoothstep(440, 500, abs(x))


def ribs(x, t):
    """The spurs and gullies that run down the face, -1 a gully to 1 a rib: they wander, and come and go."""
    u = x + 24 * math.sin(t * 6.5 + x / 80) + 9 * math.sin(t * 17 + x / 23)
    wide = abs(noise(u / 34, 7.0) - 0.5) * 2 - 0.5
    fine = abs(noise(u / 13, 8.0) - 0.5) * 2 - 0.5
    return (wide + 0.6 * fine) * (0.45 + 1.1 * noise(x / 120 + t * 3.1, 15.0)) * (0.3 + 0.9 * rockiness(x))  # snow domes are smooth


def rockiness(x):
    total = weight = 0.0
    for px, _, w, _, rock in PEAKS:
        k = math.exp(-((x - px) / (w * 1.1)) ** 2)
        total += rock * k
        weight += k
    return total / max(weight, 1e-6) if weight > 0.02 else 0.5


def skyline(x):
    base = ridge(x)
    y = base
    for px, h, w, shape, _ in PEAKS:
        d = abs(x - px) / w
        if d < 1:
            y = max(y, base + (h - base) * (1 - d ** shape))
    return y + 7 * (noise(x / 11, 5.0) - 0.5) * rockiness(x)  # granite is jagged


def smooth_sky(x):
    return sum(skyline(x + d) for d in (-60, -30, 0, 30, 60)) / 5


def glacier(x, t):
    """How far inside a glacier's tongue a point is: 0 outside, 1 on its middle. The Bossons, and the Taconnaz."""
    best = 0.0
    for x0, x1, t0, t1, w0, w1, wave in ((106, 84, 0.10, 0.8, 30, 48, 10), (270, 252, 0.24, 0.7, 9, 20, 6)):
        if t0 <= t <= t1 + 0.1:
            s = smoothstep(t0, t1, t)
            mid = lerp(x0, x1, s) + wave * math.sin(t * 11)
            half = lerp(w0, w1, smoothstep(t0, t0 + 0.35, t)) * (1 + 1.5 * smoothstep(t1 - 0.05, t1 + 0.1, t))
            snout = smoothstep(t0, t0 + 0.035, t)
            best = max(best, clamp(1 - abs(x - mid) / half) * snout)
    return best


def tree_line(x):
    return 92 + 16 * noise(x / 70, 9.0)


def terrain(x, t):
    sky, wide = skyline(x), smooth_sky(x)
    top = smoothstep(0.5, 1.0, t) ** 1.3
    y = wide * RISE(t) * (1 - top) + sky * RISE(t) * top
    spur = ribs(x, t)
    swell = math.sin(math.pi * clamp(t / 0.95)) * (1 - 0.6 * top)
    g = glacier(x, t)
    y += (9 * spur * swell) * (1 - g) + 5 * g * math.sin(math.pi * g)
    z = -MASSIF[2] * t + (20 * spur * swell) * (1 - g) + 10 * g
    z += 26 * math.exp(-((x - 258) / 95) ** 2) * smoothstep(0.45, 0.9, t)  # the Dome du Gouter stands before Mont Blanc
    if 0 < t < 1:
        y += 2.5 * wob(int(x * 3.1) + int(t * 97), 2.0) * (0.4 + g)
    return (x, max(y * ends(x), 0.0) if t > 0 else 0.0, z)


def massif_columns():
    half = MASSIF[0] / 2
    xs = [-half + MASSIF[0] * k / 58 for k in range(59)]
    for px, _, w, shape, _ in PEAKS:  # every summit gets a column of its own, the needles one each side as well
        near = min(range(len(xs)), key=lambda i: abs(xs[i] - px))
        xs[near] = px
        if shape < 1:
            xs += [px - w * 0.22, px + w * 0.22]
    xs += [70, 78, 87, 95, 104, 112, 121, 130, 258, 270]  # the glaciers
    xs = sorted(set(round(x, 2) for x in xs))
    return [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > 4.0]


def massif_colour(p, n, k):
    """The colour of a facet: its middle, its normal, a number for chance. sRGB, 0 to 1."""
    x, y, z = p
    t = clamp(-z / MASSIF[2])
    g = glacier(x, t)
    lam = clamp(n.dot(LIGHT))
    lit = lam ** 0.8
    chance = 0.5 + 0.5 * wob(k, 6.0)
    mix = lambda a, c, f: tuple(lerp(a[i], c[i], f) for i in range(3))
    snow = mix((0.68, 0.75, 0.89), (1.0, 1.0, 0.99), lit)
    line = tree_line(x) * ends(x)
    if g > 0.25 and t < 0.66:  # ice: white, broken by a few blue seracs and crevasses
        ice = mix((0.62, 0.74, 0.86), (0.93, 0.98, 1.0), lit)
        fade = smoothstep(0.5, 0.66, t)  # the icefall goes over into the snow of the upper basin
        ice = mix(ice, snow, fade)
        return mix(ice, (0.42, 0.62, 0.78), 0.6) if chance < 0.17 * (1 - fade) else ice
    if y < line and t < 0.5:  # forest, dark, snow on it where it thins out under the tree line
        wood = mix((0.07, 0.11, 0.11), (0.16, 0.24, 0.20), lit)
        wood = mix(wood, (0.20, 0.27, 0.27), 0.5 * noise(x / 45 + t * 9, 16.0))
        edge = smoothstep(line - 20, line, y)
        return mix(wood, snow, 0.5) if chance < 0.75 * edge * edge else wood
    rock = mix((0.19, 0.20, 0.25), (0.52, 0.49, 0.46), lit)
    steep = 1 - abs(n.y)
    rib = ribs(x, t)
    patch = noise(x / 55 + t * 4.3, 17.0) - 0.5
    score = rockiness(x) * smoothstep(0.30 + 0.25 * patch, 0.72, t) * 1.3 + 0.45 * smoothstep(0.8, 0.97, steep)
    score += 0.32 * rib + 0.3 * patch + 0.25 * (chance - 0.5)  # granite on the ribs, snow in the couloirs between
    score -= 0.35 * clamp(n.dot(Vector((0.3, 0.9, 0.3))))  # snow lies where it is less steep
    score += 0.22 * smoothstep(0.0, 22.0, y - line) * smoothstep(0.42, 0.28, t)  # scree and slabs over the trees
    if score > 0.5:
        return mix(rock, snow, 0.3) if chance > 0.78 else rock
    return mix(snow, rock, 0.35) if score > 0.4 else snow


def build_massif():
    b = Builder()
    white = S('#ffffff')
    xs = massif_columns()
    rows = [[terrain(x, t) for x in xs] for t in ROWS]
    ids = [[b.vert(p) for p in row] for row in rows]
    for r in range(len(ROWS) - 1):
        for c in range(len(xs) - 1):
            q = (ids[r][c], ids[r][c + 1], ids[r + 1][c + 1], ids[r + 1][c])
            if (r + c) % 2:
                b.face((q[0], q[1], q[2]), white)
                b.face((q[0], q[2], q[3]), white)
            else:
                b.face((q[0], q[1], q[3]), white)
                b.face((q[1], q[2], q[3]), white)
    # seracs: blocks of ice standing on the Bossons' tongue
    count = 0
    for k in range(200):
        t = 0.14 + 0.5 * (0.5 + 0.5 * wob(k, 11.0))
        x = 95 + 34 * wob(k, 12.0)
        if glacier(x, t) < 0.45 or count >= 14:
            continue
        count += 1
        base = Vector(terrain(x, t))
        s = 4.0 + 2.5 * (0.5 + 0.5 * wob(k, 13.0))
        foot = [base + Vector((s * math.cos(a + k), -1.0, 4.0 + s * 0.6 * math.sin(a + k))) for a in (0.0, 2.1, 4.2)]
        tip = b.vert(tuple(base + Vector((s * 0.3 * wob(k, 14.0), s * 1.5, 5.0))))
        fid = [b.vert(tuple(q)) for q in foot]
        for i in range(3):
            tri = (fid[i], fid[(i + 1) % 3], tip)
            pts = [foot[i], foot[(i + 1) % 3], base + Vector((0, s * 1.5, 5.0))]
            nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            b.face(tri if nrm.z > 0 else tri[::-1], white)
    obj = b.to_object('massif24', sharp=20, merge=0, fix_normals=False)
    mesh = obj.data
    baked = mesh.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER')
    for poly in mesh.polygons:
        p = vgpm.b2g(poly.center)
        n = Vector(vgpm.b2g(poly.normal))
        if n.z < 0:
            n = -n
        rgb = massif_colour(p, n, poly.index)
        colour = (*[vgpm.srgb_to_linear(clamp(c)) for c in rgb], 1.0)
        for li in poly.loop_indices:
            baked.data[li].color = colour
    mesh.color_attributes.active_color = baked
    mesh.color_attributes.render_color_index = 0
    for poly in mesh.polygons:
        poly.use_smooth = False
    return obj


# ---------- the village ----------

def build_village():
    """A strip of valley roofs under snow, 300 wide and 40 high, with the church of Saint-Michel and its bulb spire
    left of the middle. Seen from the front (+z) only: houses have a front, two sides and a roof."""
    b = Builder()
    snow, shadow = S('#eef2f7'), S('#c5d3e4')
    walls = (S('#5b4333'), S('#6d5140'), S('#b8b0a2'), S('#cfc7b6'), S('#4c392c'))
    dark = S('#2a2623')

    def house(x, z, w, h, roof, tone, gable):
        """x: its middle; w wide, h to the eaves, roof: the ridge above them. gable: the ridge points at us."""
        d = w * 0.8
        x0, x1, z0, z1 = x - w / 2, x + w / 2, z, z - d
        wall, side = walls[tone], walls[(tone + 1) % 5]
        face_to(b, [(x0, 0, z0), (x1, 0, z0), (x1, h, z0), (x0, h, z0)], wall, (0, 0, 1))
        face_to(b, [(x1, 0, z0), (x1, 0, z1), (x1, h, z1), (x1, h, z0)], side, (1, 0, 0))
        face_to(b, [(x0, 0, z0), (x0, 0, z1), (x0, h, z1), (x0, h, z0)], side, (-1, 0, 0))
        o = 0.7  # the eaves stand out
        if gable:
            face_to(b, [(x0, h, z0), (x1, h, z0), (x, h + roof, z0)], wall, (0, 0, 1))
            face_to(b, [(x1 + o, h - 0.3, z0 + o), (x1 + o, h - 0.3, z1), (x, h + roof + 0.4, z1), (x, h + roof + 0.4, z0 + o)], snow, (1, 1, 0))
            face_to(b, [(x0 - o, h - 0.3, z0 + o), (x0 - o, h - 0.3, z1), (x, h + roof + 0.4, z1), (x, h + roof + 0.4, z0 + o)], shadow, (-1, 1, 0))
        else:
            zm = (z0 + z1) / 2
            face_to(b, [(x0 - o, h - 0.3, z0 + o), (x1 + o, h - 0.3, z0 + o), (x1 + o, h + roof + 0.4, zm), (x0 - o, h + roof + 0.4, zm)], snow, (0, 1, 1))
            face_to(b, [(x1, h, z0), (x1, h, z1), (x1, h + roof, zm)], side, (1, 0, 0))
            face_to(b, [(x0, h, z0), (x0, h, z1), (x0, h + roof, zm)], side, (-1, 0, 0))
        if w > 9:  # a dark window or door
            wx = x + w * 0.18 * wob(int(x), 2.0)
            face_to(b, [(wx - 0.7, h * 0.3, z0 + 0.05), (wx + 0.7, h * 0.3, z0 + 0.05), (wx + 0.7, h * 0.62, z0 + 0.05), (wx - 0.7, h * 0.62, z0 + 0.05)], dark, (0, 0, 1))

    half = VILLAGE[0] / 2
    x = -half + 6
    k = 0
    while x < half - 6:
        w = 8.5 + 4.5 * (0.5 + 0.5 * wob(k, 1.0))
        if abs(x + w / 2 + 40) > 15:  # the church stands at x -40
            house(x + w / 2, -2.0 - 9.0 * (0.5 + 0.5 * wob(k, 2.0)), w, 4.2 + 2.6 * (0.5 + 0.5 * wob(k, 3.0)), 2.2 + 1.6 * (0.5 + 0.5 * wob(k, 4.0)), k % 5, k % 3 != 1)
        x += w + 3.5 + 7.5 * (0.5 + 0.5 * wob(k, 5.0))
        k += 1
    # the church of Saint-Michel: a nave, a square tower, a bulb spire with a lantern and a point
    cx, cz = -40.0, -12.0
    stone, roof = S('#d9d2c4'), S('#56616d')
    face_to(b, [(cx - 3, 0, cz + 6), (cx + 15, 0, cz + 6), (cx + 15, 9, cz + 6), (cx - 3, 9, cz + 6)], stone, (0, 0, 1))
    face_to(b, [(cx + 15, 0, cz + 6), (cx + 15, 0, cz - 4), (cx + 15, 9, cz - 4), (cx + 15, 9, cz + 6)], S('#c3bbab'), (1, 0, 0))
    face_to(b, [(cx - 3.6, 8.7, cz + 6.6), (cx + 15.6, 8.7, cz + 6.6), (cx + 15.6, 13.5, cz + 1), (cx - 3.6, 13.5, cz + 1)], snow, (0, 1, 1))
    face_to(b, [(cx + 15, 9, cz + 6), (cx + 15, 9, cz - 4), (cx + 15, 13.2, cz + 1)], S('#c3bbab'), (1, 0, 0))
    ids = stack(b, [(cx - 5, 0, cz + 5, 3.6, 3.6), (cx - 5, 20, cz + 5, 3.5, 3.5)], 4, [stone], phase=math.pi / 4)
    face_to(b, [(cx - 5.7, 15, cz + 7.52), (cx - 4.3, 15, cz + 7.52), (cx - 4.3, 18, cz + 7.52), (cx - 5.7, 18, cz + 7.52)], dark, (0, 0, 1))  # the belfry's opening
    bulb = [(cx - 5, 20, cz + 5, 3.3, 3.3), (cx - 5, 21.6, cz + 5, 3.9, 3.9), (cx - 5, 24.0, cz + 5, 3.4, 3.4), (cx - 5, 26.2, cz + 5, 1.4, 1.4), (cx - 5, 28.2, cz + 5, 1.0, 1.0),
            (cx - 5, 29.4, cz + 5, 1.5, 1.5), (cx - 5, 31.0, cz + 5, 0.9, 0.9)]
    ids = stack(b, bulb, 6, [snow, roof, roof, S('#8d949c'), roof, roof], phase=math.pi / 6)
    b.fan(ids[-1], (cx - 5, VILLAGE[1], cz + 5), roof)
    return done(b, 'village24', sharp=30)


# ---------- everything ----------

def build():
    parts = {
        'judgeTower24': build_tower(),
        'judge24': build_judge(),
        'ropeStake24': build_rope_stake(),
        'barrier24': build_barrier(),
        **build_spectators(),
        'skisInSnow24': build_skis_in_snow(),
        'flagPole24': build_flag_pole(),
        'flagCloth24': build_flag_cloth(),
        'ceremonyPole24': build_ceremony_pole(),
        'ceremonyTable24': build_table(),
        'tableCloth24': build_table_cloth(),
        'medalCase24': build_medal_case(),
        'coubertin24': build_coubertin(),
        'coubertinArm24': build_coubertin_arm(),
        'coubertinForearm24': build_coubertin_forearm(),
        'coubertinLeg24': build_coubertin_leg(),
        'coubertinHat24': build_coubertin_hat(),
        'official24': build_official(),
        'officialArm24': build_official_arm(),
        'bandsman24': build_bandsman(),
        'cornet24': build_cornet(),
        'horn24': build_horn(),
        'tuba24': build_tuba(),
        'drum24': build_drum(),
        'pine24a': build_pine_a(),
        'pine24b': build_pine_b(),
        'trestle24': build_trestle(),
        'plankWall24': build_plank_wall(),
        'lengthBoard24': build_length_board(),
        'lengthFace24': build_length_face(),
        'measurer24': build_measurer(),
        'massif24': build_massif(),
        'village24': build_village(),
    }
    w, l, h = TABLE
    meta = {'cham24': {
        'tower': {'half': TOWER_HALF, 'floors': list(TOWER_FLOORS), 'rail': 1.0, 'eave': TOWER_EAVE, 'ridge': TOWER_RIDGE, 'flag': [0.0, TOWER_RIDGE + 1.6, 0.0],
                  'judges': [[0.95, -0.8], [0.95, 0.0], [0.95, 0.8]]},
        'stake': {'height': 1.2, 'rope': 1.1},
        'barrier': {'length': 3.0, 'height': 0.95},
        'flag': {'pole': FLAG_POLE, 'top': FLAG_POLE - 0.1, 'cloth': list(FLAG_CLOTH)},
        'pole': {'height': CEREMONY_POLE, 'top': HALYARD_TOP, 'halyard': [[0.05, HALYARD_TOP, 0.06], [0.05, HALYARD_TOP, -0.06]], 'cleat': list(CLEAT), 'hands': [1.25, 1.95],
                 'foot': 0.36},
        'table': {'size': [w, l, h], 'top': h + CLOTH_UP, 'cases': [list(c) for c in CASES], 'hem': [CLOTH_FRONT, CLOTH_BACK, CLOTH_END]},
        'coubertin': {'height': C_HEIGHT, 'hips': [list(C_HIP), [C_HIP[0], C_HIP[1], -C_HIP[2]]], 'leg': C_HIP[1], 'hem': 0.40,
                      'shoulder': list(C_SHOULDER), 'upperArm': C_UPPER, 'forearm': C_FOREARM, 'grip': list(C_GRIP),
                      'leftHand': list(C_LEFT_HAND), 'hatInHand': {'at': hat_in_hand(), 'turn': C_HAT_TILT}, 'hatOnHead': list(C_HAT_HEAD)},
        'official': {'shoulders': [list(O_SHOULDER), [O_SHOULDER[0], O_SHOULDER[1], -O_SHOULDER[2]]], 'hand': list(O_HAND), 'height': 1.75},
        'band': {'mouth': list(B_MOUTH), 'neck': list(B_NECK), 'instruments': {'cornet24': 'mouth', 'horn24': 'mouth', 'tuba24': 'mouth', 'drum24': 'neck'}},
        'lengthBoard': {'face': list(LENGTH_FACE)},
        'pines': {'pine24a': 14.0, 'pine24b': 18.0},
        'trestle': [4.0, 3.0, 3.0], 'plankWall': [4.0, 0.6],
        'massif': {'size': list(MASSIF), 'foot': 0.0, 'front': '+z', 'treeLine': 100.0,
                   'summits': {'aiguilleDuMidi': [-152, 293], 'montBlanc': [140, 330], 'domeDuGouter': [258, 309]}, 'bossons': [106, 30]},
        'village': {'size': list(VILLAGE), 'front': '+z', 'church': [-45.0, 40.0]},
    }}
    return parts, meta


def hat_in_hand():
    """Where the hat's origin is when the left hand holds it by the brim, the crown forward."""
    a = math.radians(C_HAT_TILT)
    edge = Vector((math.cos(a), math.sin(a), 0.0)) * -0.14  # from the opening's middle up to the brim's top edge
    at = Vector(C_LEFT_HAND) + Vector((0.0, -0.035, 0.0)) - edge
    return [round(c, 4) for c in at]


# ---------- check pictures ----------

R = lambda axis, degrees: Matrix.Rotation(math.radians(degrees), 3, axis)
MIRROR = Matrix(((1, 0, 0), (0, 1, 0), (0, 0, -1)))
TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))


def shot(path, objs, direction, width=1400, margin=1.1, show=None, vertex=False):
    """A check picture that frames `objs`, from as far away as their size asks for (vgpm.picture stands 10 m off).
    `vertex`: show the colours stored in the corners, unlit, as the game draws the backdrop."""
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    d = Vector(vgpm.g2b(direction)).normalized()
    quat = (-d).to_track_quat('-Z', 'Y')
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = [min(p.dot(a) for p in pts) for a in (right, up, d)]
    hi = [max(p.dot(a) for p in pts) for a in (right, up, d)]
    mid = [(a + c) / 2 for a, c in zip(lo, hi)]
    w, h = max(hi[0] - lo[0], 1e-3) * margin, max(hi[1] - lo[1], 1e-3) * margin
    res = (width, max(200, int(round(width * h / w))))
    if res[1] > 1400:
        res = (int(round(width * 1400 / res[1])), 1400)
    cam = bpy.data.objects.get('farcam')
    if not cam:
        cam = bpy.data.objects.new('farcam', bpy.data.cameras.new('farcam'))
        scene.collection.objects.link(cam)
        cam.data.type = 'ORTHO'
    reach = max(hi[2] - lo[2], w, h) * 2 + 50
    cam.data.clip_start, cam.data.clip_end = 0.05, reach * 3
    scene.camera = cam
    centre = right * mid[0] + up * mid[1] + d * mid[2]
    cam.location = centre + d * reach
    cam.rotation_euler = quat.to_euler()
    cam.data.ortho_scale = w if res[0] >= res[1] else h
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    vgpm.show_only(show or objs)
    sh = scene.display.shading
    before = (sh.color_type, sh.light)
    if vertex:
        sh.color_type, sh.light = 'VERTEX', 'FLAT'
    bpy.ops.render.render(write_still=True)
    sh.color_type, sh.light = before


def check_pictures(parts, folder):
    P = lambda file, objs, d, **kw: shot(os.path.join(folder, file), objs, d, **kw)
    backdrop = ('massif24', 'village24')
    for name in parts:
        if name not in backdrop:
            P(f'c24-part-{name}.png', [parts[name]], (1, 0.3, 0.75), width=800)
            P(f'c24-part-{name}-back.png', [parts[name]], (-1, 0.3, -0.6), width=800)
    P('c24-massif.png', [parts['massif24']], (0, 0, 1), width=2000, margin=1.04, vertex=True)
    P('c24-massif-lit.png', [parts['massif24']], (0, 0, 1), width=2000, margin=1.04)
    P('c24-massif-left.png', [parts['massif24']], (-0.5, 0.15, 1), width=1800, vertex=True)
    P('c24-massif-top.png', [parts['massif24']], (0, 1, 0.3), width=1800, vertex=True)
    P('c24-village.png', [parts['village24']], (0, 0.05, 1), width=2000)
    P('c24-village-q.png', [parts['village24']], (0.4, 0.3, 1), width=2000)
    P('c24-part-tableCloth24-top.png', [parts['tableCloth24'], parts['ceremonyTable24']], (0.3, 1, 0.2), width=900)
    P('c24-part-tableCloth24-front.png', [parts['tableCloth24'], parts['ceremonyTable24']], (1, 0.1, 0.0), width=900)
    P('c24-part-tableCloth24-under.png', [parts['tableCloth24'], parts['ceremonyTable24']], (-0.6, 0.2, 1), width=900)
    P('c24-part-medalCase24-top.png', [parts['medalCase24']], (0.4, 1, 0.3), width=700)
    P('c24-part-judgeTower24-front.png', [parts['judgeTower24']], (1, 0.1, 0.05), width=800)
    P('c24-part-judgeTower24-side.png', [parts['judgeTower24']], (0.1, 0.1, 1), width=800)

    shown = []

    def put(name, at, turn=0.0, rot=None, mirror=False, scale=1.0):
        """`turn`: round the game's y. `rot`: a rotation on top of that, in the part's own frame."""
        o = bpy.data.objects.new(f'show-{name}', parts[name].data)
        bpy.context.scene.collection.objects.link(o)
        r = R('Y', turn) @ (rot or Matrix.Identity(3))
        if mirror:
            r = r @ MIRROR
        mat = (TO_BLENDER @ (r * scale) @ TO_BLENDER.transposed()).to_4x4()
        mat.translation = Vector(vgpm.g2b(at))
        o.matrix_world = mat
        shown.append(o)
        return o

    def clear():
        for o in shown:
            bpy.data.objects.remove(o)
        shown.clear()

    def coubertin(at, turn=0.0, arm=(0, 0), stride=0.0, hat='hand'):
        """Him, put together as the game will: `arm` is the shoulder's swing forward and the elbow's bend."""
        base = Vector(at)
        ry = R('Y', turn)
        put('coubertin24', at, turn)
        for s in (1, -1):
            hip = Vector((C_HIP[0], C_HIP[1], s * C_HIP[2]))
            put('coubertinLeg24', tuple(base + ry @ hip), turn, rot=R('Z', s * stride), mirror=s < 0)
        ru = R('Z', arm[0])
        sh = Vector(C_SHOULDER)
        put('coubertinArm24', tuple(base + ry @ sh), turn, rot=ru)
        elbow = sh + ru @ Vector((0, -C_UPPER, 0))
        rf = ru @ R('Z', arm[1])
        put('coubertinForearm24', tuple(base + ry @ elbow), turn, rot=rf)
        if hat == 'hand':
            put('coubertinHat24', tuple(base + ry @ Vector(hat_in_hand())), turn, rot=R('Z', C_HAT_TILT))
        else:
            put('coubertinHat24', tuple(base + ry @ Vector(C_HAT_HEAD)), turn)
        return base + ry @ (elbow + rf @ Vector(C_GRIP))

    def official(at, turn=0.0, arms=(150, 95)):
        base = Vector(at)
        ry = R('Y', turn)
        put('official24', at, turn)
        for s, swing in zip((1, -1), arms):
            sh = Vector((O_SHOULDER[0], O_SHOULDER[1], s * O_SHOULDER[2]))
            put('officialArm24', tuple(base + ry @ sh), turn, rot=R('Z', swing) @ R('X', s * 14), mirror=s < 0)

    def bandsman(at, turn, instrument):
        base = Vector(at)
        ry = R('Y', turn)
        put('bandsman24', at, turn)
        put(instrument, tuple(base + ry @ Vector(B_NECK if instrument == 'drum24' else B_MOUTH)), turn)

    # Coubertin: standing with the hat in his hand; handing over a case; walking with the hat on
    coubertin((0, 0, 0))
    hand = coubertin((0, 0, 1.0), arm=(62, 28))
    put('medalCase24', tuple(hand + Vector((0.05, 0.0, 0.0))))
    coubertin((0, 0, 2.0), arm=(-18, 12), stride=20.0, hat='head')
    for file, d in (('front', (1, 0.12, 0.3)), ('side', (0.05, 0.05, 1)), ('back', (-1, 0.25, 0.45)), ('left', (0.4, 0.15, -1)), ('top', (0.3, 1, 0.2))):
        P(f'c24-coubertin-{file}.png', shown, d, width=1600)
    one = shown[:6]
    P('c24-coubertin-close.png', one, (1, 0.1, 0.45), width=900, show=shown)
    head = [o for o in shown[:1]]
    vgpm.render(os.path.join(folder, 'c24-coubertin-head.png'), (0.02, 1.46, 0.0), (1, 0.1, 0.5), 0.5, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'c24-coubertin-head-side.png'), (0.02, 1.46, 0.0), (0.05, 0.0, 1), 0.5, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'c24-coubertin-shoulder.png'), (0.1, 1.15, 1.2), (0.6, 0.3, 1), 0.8, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'c24-coubertin-shoulder-back.png'), (0.1, 1.15, 1.2), (-0.8, 0.5, 0.8), 0.8, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'c24-coubertin-hat.png'), (0.1, 0.62, -0.2), (0.6, 0.2, -1), 0.7, (1000, 1000), shown)
    clear()

    # the people of the hill, in a row; then the row with arms up
    names = ['spectator24a', 'spectator24b', 'spectator24c', 'spectator24d']
    for k, name in enumerate(names + ['judge24', 'measurer24']):
        put(name, (0, 0, 0.85 * k))
    for k, name in enumerate(names):
        put(name + 'Up', (-1.2, 0, 0.85 * k))
    for file, d in (('front', (1, 0.12, 0.25)), ('back', (-1, 0.3, 0.4)), ('side', (0.3, 0.1, 1)), ('top', (0.5, 1, 0.3))):
        P(f'c24-people-{file}.png', shown, d, width=1800)
    clear()

    # the band: twelve in two ranks, and one of each instrument close
    kinds = ['cornet24', 'cornet24', 'cornet24', 'horn24', 'horn24', 'tuba24', 'cornet24', 'cornet24', 'horn24', 'horn24', 'tuba24', 'drum24']
    for k, kind in enumerate(kinds):
        bandsman((-1.1 * (k // 6), 0, 0.85 * (k % 6)), 0.0, kind)
    for file, d in (('front', (1, 0.15, 0.3)), ('back', (-1, 0.3, 0.5)), ('side', (0.1, 0.1, 1))):
        P(f'c24-band-{file}.png', shown, d, width=1800)
    clear()
    for k, kind in enumerate(('cornet24', 'horn24', 'tuba24', 'drum24')):
        bandsman((0, 0, 1.1 * k), 0.0, kind)
    for file, d in (('front', (1, 0.15, 0.5)), ('left', (0.6, 0.2, -1)), ('side', (0.02, 0.05, 1)), ('top', (0.4, 1, 0.1))):
        P(f'c24-instruments-{file}.png', shown, d, width=1800)
    clear()

    # the official hauling at the pole
    put('ceremonyPole24', (0, 0, 0))
    put('flagCloth24', (0.0, 5.0, 0.0), scale=1.6)
    official((0.62, 0, 0.0), 180.0)
    P('c24-pole.png', shown, (0.5, 0.1, 1), width=700)
    vgpm.render(os.path.join(folder, 'c24-pole-official.png'), (0.3, 1.1, 0.0), (0.4, 0.15, 1), 2.6, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'c24-pole-official-back.png'), (0.3, 1.1, 0.0), (1, 0.3, -0.6), 2.6, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'c24-pole-top.png'), (0.0, 8.6, 0.0), (0.5, 0.1, 1), 1.4, (900, 900), shown)
    clear()

    # the hill's set: the tower with its three judges, the ropes' stakes and the crowd behind them, flags, the
    # length boards, the measurer, skis in the snow, the trestle and the plank wall, the forest
    put('judgeTower24', (0, 0, -6.0), -90.0)
    for k in range(3):
        put('judge24', (-0.8 + 0.8 * k, TOWER_FLOORS[2], -6.0 + 0.95), -90.0)
    for k in range(9):
        put('ropeStake24', (-9 + 2.5 * k, 0, -2.2))
    for k in range(16):
        put(names[(k * 3) % 4] + ('Up' if k % 3 == 0 else ''), (-8.5 + 1.05 * k + 0.2 * wob(k, 1), 0, -3.0 - 0.7 * (k % 2)), -90.0)
    put('skisInSnow24', (-6.0, 0, -4.4))
    put('skisInSnow24', (5.5, 0, -4.6), 70.0)
    for k, x in enumerate((-10.0, -8.6, 9.0)):
        put('flagPole24', (x, 0, -5.0))
        put('flagCloth24', (x, FLAG_POLE - 0.1, -5.0), -90.0)
    for x in (-4.0, 4.0):
        put('lengthBoard24', (x, 0, -1.6), -90.0)
        put('lengthFace24', (x, 0, -1.6), -90.0)
    put('measurer24', (1.0, 0, -1.3), -90.0)
    put('trestle24', (14.0, 0, 3.0))
    put('plankWall24', (14.0, 3.0, 1.5))
    put('plankWall24', (14.0, 3.0, 4.5), 180.0)
    for k in range(7):
        put('pine24a' if k % 2 else 'pine24b', (-12 + 5.2 * k, 0, -12.0 - 3.0 * (k % 3)), 40.0 * k)
    P('c24-hill.png', shown, (0.25, 0.2, 1), width=2000)
    P('c24-hill-q.png', shown, (-0.8, 0.45, 1), width=2000)
    vgpm.render(os.path.join(folder, 'c24-hill-crowd.png'), (-2.0, 1.4, -3.0), (0.2, 0.15, 1), 9.0, (1600, 900), shown)
    vgpm.render(os.path.join(folder, 'c24-hill-tower.png'), (0.0, 4.2, -6.0), (0.5, 0.15, 1), 9.5, (1000, 1200), shown)
    clear()

    # the whole ceremony, as section 8.2 has it: the infield of the stadium, seen from where the crowd stands (+x)
    import jumper_1924 as j24
    jparts, _ = j24.build()
    for o in jparts.values():
        o.hide_render = True
    put('ceremonyTable24', (0, 0, 0))
    put('tableCloth24', (0, 0, 0))
    for c in CASES:
        put('medalCase24', c)
    hand = coubertin((0.95, 0, 0.5), 0.0, arm=(58, 30))
    put('medalCase24', tuple(hand + Vector((0.06, -0.01, 0.0))))
    for k, z in enumerate((1.1, 0.0, -1.1)):  # the three, before the table, facing it
        figure_objs, _ = j24.pose(jparts, j24.POSES['stand'])
        for o in figure_objs:
            if o.name.startswith('pose-ski'):
                bpy.data.objects.remove(o)
                continue
            m = o.matrix_world.copy()
            o.matrix_world = Matrix.Translation(Vector(vgpm.g2b((2.2, 0.0, z)))) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation(Vector((0, 0, -j24.SOLE_Y))) @ m
            shown.append(o)
    put('ceremonyPole24', (0.4, 0, -4.2))
    put('flagCloth24', (0.4, 6.4, -4.2), 0.0, scale=1.7)
    official((1.02, 0, -4.2), 180.0, arms=(150, 95))
    for k, kind in enumerate(kinds):
        bandsman((-0.6 - 1.0 * (k // 6), 0, 3.4 + 0.85 * (k % 6)), 20.0, kind)
    for k in range(7):
        put('barrier24', (-4.2, 0, -9.0 + 3.0 * k), 90.0)
    for k in range(34):
        put(names[(k * 3 + k // 5) % 4] + ('Up' if k % 4 == 1 else ''), (-5.0 - 0.75 * (k % 3) + 0.1 * wob(k, 2), 0, -9.6 + 0.6 * k + 0.15 * wob(k, 3)), 0.0)
    put('village24', (-60.0, 0, 5.0), 90.0, scale=0.5)
    put('massif24', (-90.0, 0, 0.0), 90.0, scale=0.2)
    set_objs = [o for o in shown if not o.name.startswith(('show-massif', 'show-village'))]
    P('c24-ceremony.png', shown, (1, 0.12, 0.08), width=2000)
    P('c24-ceremony-set.png', set_objs, (1, 0.3, 0.45), width=2000, show=shown)
    P('c24-ceremony-above.png', set_objs, (0.6, 1, 0.3), width=1800, show=shown)
    vgpm.render(os.path.join(folder, 'c24-ceremony-table.png'), (1.0, 1.0, 0.0), (1, 0.35, 0.8), 5.0, (1500, 1000), shown)
    vgpm.render(os.path.join(folder, 'c24-ceremony-hand.png'), (1.4, 1.1, 0.5), (0.3, 0.2, 1), 2.6, (1300, 1000), shown)
    clear()
    for o in jparts.values():
        bpy.data.objects.remove(o)
