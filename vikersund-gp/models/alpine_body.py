# The alpine skier of 1994 (vikersund-gp/SLALOM.md, section 7.2), for mods/alpine-skier.js: a racer in a tight suit, a
# hard-shell helmet and goggles, plastic boots.
#
# Each part is in its own frame: metres, +x forward, +y up along the body or bone, +z to the skier's right. The
# origin is the joint the code turns the part on. A limb hangs from its joint and runs down to negative y. Limbs and
# the boot are modelled for the RIGHT side; the code mirrors them for the left. Two parts that meet in a joint each
# end in a ball round it, so every pose closes.
#
# RIG below says where the joints are. It goes into the file as `meta.rig`, and the code builds its skeleton from
# it, so the proportions are decided here.
#
# Colour is in the corners (vgpm.shade): `paint` is the first team colour, `second` the second, `solid` is the
# colour itself.

import math
import os
import bpy
from mathutils import Matrix, Vector
import vgpm
import body
import alpine_gear as gear
from vgpm import Builder, Curve, ring, loft_rings, ring_points, clamp, lerp, smoothstep, gauss, shade
from body import heights, HC

BUDGET = {'hips': 600, 'chest': 1000, 'bib': 160, 'head': 1300, 'lens': 80, 'upperArm': 400, 'foreArm': 700,
          'thigh': 500, 'shin': 650, 'shinGuard': 120, 'boot': 600}

HIP_HALF = 0.09
WAIST_Y = 0.14  # the waist joint above the hips' origin
NECK_Y = 0.48  # the neck joint above the waist
SHOULDER_Y = 0.35
SHOULDER_HALF = 0.19
UPPER_ARM = 0.30
FORE_ARM = 0.27
THIGH = 0.44
SHIN = 0.42
ANKLE_H = 0.11
GRIP = (0.02, -0.31, 0.0)  # the middle of the fist, from the elbow

RIG = {
    'hip': [0, 0, HIP_HALF], 'waist': [0, WAIST_Y, 0], 'neck': [0, NECK_Y, 0], 'shoulder': [0, SHOULDER_Y, SHOULDER_HALF],
    'upperArm': UPPER_ARM, 'foreArm': FORE_ARM, 'thigh': THIGH, 'shin': SHIN, 'ankle': ANKLE_H, 'grip': list(GRIP),
}

CUFF_TOP = -0.232  # on the shin: the top of the boot's cuff
GLOVE = -0.211  # on the forearm: where the glove's gauntlet ends


def M():
    return dict(
        suit=shade('paint'), fold=shade('paint', '#d2d2d2'), second=shade('second'), second_dark=shade('second', '#c4c4c4'),
        skin=shade('solid', '#e2b294'), dark=shade('solid', '#15171b'), rubber=shade('solid', '#22252b'),
        glove=shade('solid', '#1c1f25'), metal=shade('solid', '#aab3bf'), sole=shade('solid', '#111216'),
        lens=shade('solid', '#7a4312'), white=shade('solid', '#eef0f3'), strap=shade('solid', '#1a2a55'),
    )


def tube(keys, n, steps, mat, bottom=None, top=None, deform=None, warp=0.0, phase=0.0, extra=(), builder=None,
         name='piece', sharp=40.0):
    """A tube through the key rings, as vgpm.loft makes one, but `mat` may be a function (column, height) ->
    material, so a stripe can follow a column of faces, and `phase` (degrees) turns the columns round the tube."""
    b = builder or Builder()
    ys = steps if isinstance(steps, (list, tuple)) else heights(keys[0]['y'], keys[-1]['y'], steps, extra)
    rings = loft_rings(keys, ys)

    def dome(r, depth, sign):
        out = []
        for k in range(1, 4):
            a = k / 4 * math.pi / 2
            s = math.cos(a)
            out.append(dict(r, y=r['y'] + sign * depth * math.sin(a), f=r['f'] * s, b=r['b'] * s, o=r['o'] * s, i=r['i'] * s))
        return out

    full = [(r, r['y']) for r in rings]
    if bottom:
        full = [(d, rings[0]['y']) for d in dome(rings[0], bottom, -1)[::-1]] + full
    if top:
        full = full + [(d, rings[-1]['y']) for d in dome(rings[-1], top, 1)]
    fn = deform or (lambda q: q)
    rows = [[fn(q) for q in ring_points(r, n, warp, math.radians(phase))] for r, _ in full]
    pick = (lambda r, c: mat(c, (full[r][1] + full[r + 1][1]) / 2)) if callable(mat) else mat
    ids = b.grid(rows, pick, closed=True)
    end = (lambda y: mat(0, y)) if callable(mat) else (lambda y: mat)
    if bottom is not None:
        r0 = rings[0]
        b.fan(ids[0], fn((r0['cx'], r0['y'] - (bottom or 0), r0['cz'])), end(r0['y']), flip=True)
    if top is not None:
        r1 = rings[-1]
        b.fan(ids[-1], fn((r1['cx'], r1['y'] + (top or 0), r1['cz'])), end(r1['y']))
    return b if builder else b.to_object(name, sharp=sharp)


def capsule(b, a, c, ra, rc, n, mat):
    """A round bar from a to c with a ball at each end."""
    a, c = Vector(a), Vector(c)
    axis = (c - a).normalized()
    side = axis.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = axis.cross(Vector((1, 0, 0)))
    side.normalize()
    up = side.cross(axis)
    levels = [(a, -ra * math.sin(t), ra * math.cos(t)) for t in (math.radians(60), math.radians(30))]
    levels += [(a, 0.0, ra), (c, 0.0, rc)]
    levels += [(c, rc * math.sin(t), rc * math.cos(t)) for t in (math.radians(30), math.radians(60))]
    rows = [[tuple(p + axis * off + (side * math.cos(2 * math.pi * k / n) + up * math.sin(2 * math.pi * k / n)) * r) for k in range(n)] for p, off, r in levels]
    ids = b.grid(rows, mat, closed=True)
    b.fan(ids[0], tuple(a - axis * ra), mat, flip=True)
    b.fan(ids[-1], tuple(c + axis * rc), mat)


# ---------- legs ----------

def build_thigh(m):
    keys = [
        ring(-THIGH, f=0.070, b=0.063, o=0.066, i=0.063, cx=0.004),  # the knee
        ring(-0.40, f=0.074, b=0.066, o=0.069, i=0.066, cx=0.004),
        ring(-0.33, f=0.083, b=0.075, o=0.076, i=0.071, cx=0.005),
        ring(-0.25, f=0.094, b=0.086, o=0.086, i=0.078, cx=0.007),
        ring(-0.16, f=0.102, b=0.095, o=0.093, i=0.084, cx=0.007),
        ring(-0.08, f=0.104, b=0.101, o=0.094, i=0.088, cx=0.003),
        ring(0.0, f=0.098, b=0.101, o=0.086, i=0.088),  # the hip
    ]
    # twelve columns turned 15 degrees: column 2 is the strip down the outside of the leg
    mat = lambda c, y: m['second'] if c == 2 else m['suit']
    return tube(keys, 12, 11, mat, bottom=0.06, top=0.09, phase=15, name='thigh')


def cuff_tilt(q):
    """The cuff is higher at the back (the spoiler) than over the instep."""
    x, y, z = q
    w = max(0.0, 1 - abs(y - CUFF_TOP) / 0.07)
    return (x, y - 0.02 * math.cos(math.atan2(z, x)) * w, z)


def build_shin(m):
    b = Builder()
    keys = [
        ring(-0.27, f=0.047, b=0.054, o=0.047, i=0.046),  # inside the cuff
        ring(-0.21, f=0.051, b=0.062, o=0.052, i=0.051),
        ring(-0.14, f=0.056, b=0.072, o=0.060, i=0.058),  # the calf
        ring(-0.06, f=0.059, b=0.065, o=0.059, i=0.056),
        ring(0.0, f=0.060, b=0.057, o=0.058, i=0.055),  # the knee
    ]
    tube(keys, 12, [-0.27, -0.21, -0.165, -0.12, -0.08, -0.04, 0.0], m['suit'], top=0.054, builder=b)
    # the boot's cuff: it turns on the ankle with the shin, and ends in a ball round the ankle
    cuff = [
        ring(-SHIN, f=0.064, b=0.062, o=0.060, i=0.058),
        ring(-0.36, f=0.066, b=0.066, o=0.062, i=0.060, p=2.3),
        ring(-0.29, f=0.067, b=0.071, o=0.063, i=0.061, p=2.3),
        ring(CUFF_TOP - 0.022, f=0.068, b=0.074, o=0.064, i=0.062, p=2.3),
        ring(CUFF_TOP, f=0.067, b=0.074, o=0.063, i=0.061, p=2.3),
        ring(CUFF_TOP + 0.003, f=0.054, b=0.062, o=0.053, i=0.052),  # the liner, in against the leg
    ]
    ys = [-SHIN, -0.385, -0.345, -0.30, CUFF_TOP - 0.022, CUFF_TOP, CUFF_TOP + 0.003]

    def mat(c, y):
        if y > CUFF_TOP:
            return m['dark']
        if y > CUFF_TOP - 0.022:
            return m['rubber']  # the power strap
        return m['second']

    tube(cuff, 14, ys, mat, bottom=0.058, deform=cuff_tilt, builder=b)
    obj = b.to_object('shin', sharp=42)
    # two buckles across the front of the cuff, their levers on the outside
    kit = vgpm.Kit()
    kit.add(obj)
    for y in (-0.275, -0.335):
        buckle(kit, m, y)
    return kit.done('shin')


def buckle(kit, m, y):
    """A strap from the inside of the shin round the front, and its lever on the outside."""
    r = 0.068
    pts = [(r * math.cos(math.radians(a)), y, r * math.sin(math.radians(a)) * 0.95) for a in (-40, 0, 40, 75)]
    for a, c in zip(pts, pts[1:]):
        kit.add(strap(a, c, 0.016, 0.004, m['rubber']))
    lever = kit.box((-0.019, y - 0.008, 0.059), (0.03, y + 0.008, 0.07), m['metal'])
    vgpm.transform(lever, cuff_tilt)


def strap(a, c, width, thick, mat):
    """A flat band from a to c (both at the same height), `width` high, lying on a surface that faces outwards."""
    a, c = Vector(a), Vector(c)
    along = (c - a).normalized()
    out = along.cross(Vector((0, 1, 0)))
    out = -out if out.dot((a + c) / 2) < 0 else out
    b = Builder()
    rows = []
    for p in (a, c):
        rows.append([tuple(p + Vector((0, s * width / 2, 0)) + out * o) for s, o in ((-1, -thick), (1, -thick), (1, thick), (-1, thick))])
    ids = b.grid(rows, mat, closed=True)
    b.cap(ids[0], mat)
    b.cap(ids[1], mat, flip=True)
    return b.to_object('strap', sharp=40)


def build_shin_guard(m):
    """The slalom guard: a hard shell down the front of the shin and over the top of the boot's cuff."""
    front = Curve([(-0.31, 0.083), (-0.235, 0.080), (-0.19, 0.070), (-0.10, 0.068), (-0.012, 0.074)])
    wide = Curve([(-0.31, 0.066), (-0.235, 0.064), (-0.19, 0.058), (-0.10, 0.058), (-0.012, 0.056)])
    heights_ = [-0.31, -0.235, -0.16, -0.085, -0.012]
    angles = [-66, -33, 0, 33, 66]
    b = Builder()

    def shell(grow):
        return [[((front(y) + grow) * math.cos(math.radians(a)), y, (wide(y) + grow) * math.sin(math.radians(a))) for a in angles] for y in heights_]

    outer = b.grid(shell(0.0), m['white'], closed=False)
    inner = b.grid(shell(-0.006), m['white'], closed=False, flip=True)
    nr, nc = len(heights_), len(angles)
    rim = [(0, c) for c in range(nc)] + [(r, nc - 1) for r in range(1, nr)] + [(nr - 1, c) for c in range(nc - 2, -1, -1)] + [(r, 0) for r in range(nr - 2, 0, -1)]
    for k in range(len(rim)):
        (r0, c0), (r1, c1) = rim[k], rim[(k + 1) % len(rim)]
        b.face((outer[r0][c0], outer[r1][c1], inner[r1][c1], inner[r0][c0]), m['white'])
    return b.to_object('shinGuard', sharp=50)


def build_boot(m):
    """The boot below the ankle: the lower shell and the sole. Its origin is on the sole's underside, straight
    under the ankle joint; the sole runs from gear.SOLE_BACK to gear.SOLE_FRONT."""
    turn = lambda q: (q[1], q[0], -q[2])  # built lying down: the loft runs from heel to toe
    floor = 0.02
    shape = [  # x along the sole, the top of the shell there, half its width, how square its underside is
        (-0.107, 0.100, 0.035, 3.0), (-0.09, 0.140, 0.047, 2.8), (-0.05, 0.166, 0.053, 2.7), (0.0, 0.170, 0.055, 2.7),
        (0.04, 0.156, 0.055, 3.0), (0.08, 0.128, 0.054, 3.6), (0.12, 0.106, 0.053, 4.5), (0.155, 0.092, 0.052, 5.0),
        (0.178, 0.080, 0.047, 5.0), (0.19, 0.068, 0.038, 5.0),
    ]
    keys = [ring(x, f=(top - floor) / 2, o=w, cx=(top + floor) / 2, p=2.4, pb=pb) for x, top, w, pb in shape]
    b = Builder()
    tube(keys, 12, 10, m['second'], bottom=0.006, top=0.008, deform=turn, builder=b)
    # the sole: a hard slab with a lug at the toe and at the heel for the binding
    sole = [ring(x, f=0.0125, o=w, cx=0.0125, p=8.0)
            for x, w in [(gear.SOLE_BACK, 0.031), (gear.SOLE_BACK + 0.022, 0.036), (-0.07, 0.046), (0.04, 0.05), (0.15, 0.047),
                         (gear.SOLE_FRONT - 0.022, 0.036), (gear.SOLE_FRONT, 0.032)]]
    tube(sole, 8, [k['y'] for k in sole], m['sole'], bottom=0, top=0, deform=turn, phase=22.5, builder=b)
    kit = vgpm.Kit()
    kit.add(b.to_object('boot', sharp=42))
    top = Curve([(x, t) for x, t, _, _ in shape])
    for x in (0.075, 0.135):
        y = top(x)
        kit.box((x - 0.008, y - 0.02, -0.036), (x + 0.008, y + 0.003, 0.04), m['rubber'])
        kit.box((x - 0.02, y - 0.034, 0.047), (x + 0.02, y - 0.016, 0.06), m['metal'])
    return kit.done('boot')


# ---------- body ----------

def build_hips(m, plain=None, name='hips'):
    keys = [
        ring(-0.11, f=0.086, b=0.096, o=0.124, p=2.3),
        ring(-0.06, f=0.104, b=0.120, o=0.170, p=2.5),
        ring(0.0, f=0.110, b=0.127, o=0.180, p=2.6),
        ring(0.06, f=0.110, b=0.120, o=0.172, p=2.5),
        ring(0.12, f=0.108, b=0.107, o=0.159, p=2.4),
        ring(0.19, f=0.088, b=0.086, o=0.128, p=2.3),
    ]
    # eighteen columns turned 10 degrees: columns 3 and 4, and 12 and 13, are the panels over the hips
    mat = plain or (lambda c, y: m['second'] if c in (3, 4, 12, 13) else m['suit'])
    return tube(keys, 18, 8, mat, bottom=0.045, top=0.045, phase=10, name=name)


CHEST_KEYS = [
    ring(-0.02, f=0.095, b=0.090, o=0.138, p=2.3),
    ring(0.035, f=0.107, b=0.101, o=0.155, p=2.3),
    ring(0.08, f=0.110, b=0.104, o=0.160, p=2.3),
    ring(0.14, f=0.118, b=0.110, o=0.170, p=2.4),
    ring(0.22, f=0.128, b=0.118, o=0.186, p=2.5),
    ring(0.29, f=0.124, b=0.118, o=0.196, p=2.7),
    ring(0.34, f=0.110, b=0.112, o=0.196, p=2.9),  # the shoulder line
    ring(0.375, f=0.092, b=0.100, o=0.174, p=2.8),
    ring(0.398, f=0.070, b=0.082, o=0.130, p=2.4),
    ring(0.413, f=0.058, b=0.064, o=0.074, cx=0.002, p=2.1),
    ring(0.425, f=0.054, b=0.058, o=0.060, cx=0.003),  # the collar
    ring(0.447, f=0.052, b=0.055, o=0.056, cx=0.005),
]
BAND = (0.035, 0.105)  # the second-colour band round the ribs, under the bib


def build_chest(m):
    ys = [-0.02, BAND[0], BAND[1], 0.16, 0.22, 0.27, 0.31, 0.34, 0.36, 0.378, 0.393, 0.405, 0.415, 0.425, 0.447]
    mat = lambda c, y: m['second'] if BAND[0] < y < BAND[1] else m['suit']

    def collar(q):  # lower at the throat than at the neck
        x, y, z = q
        return (x, y - clamp((y - 0.40) / 0.045) * x * 0.3, z) if y > 0.40 else q

    return tube(CHEST_KEYS, 24, ys, mat, bottom=0.05, top=0, deform=collar, name='chest')


BIB = (0.115, 0.34)  # from, to: the bib's lower and upper edge
BIB_HALF = 0.165


def build_bib(m, keys=None, ys=None, span=60, half=BIB_HALF, name='bib'):
    """Two cloths, one over the chest and one over the back, 4 mm off the suit."""
    b = Builder()
    ys = ys or [BIB[0], 0.16, 0.22, 0.27, 0.31, BIB[1]]  # the chest's own rows, so the cloth never cuts into it
    rings = loft_rings(keys or CHEST_KEYS, ys)
    n = 8

    def at(r, t):
        c, s = math.cos(t), math.sin(t)
        e = 2.0 / r['p']
        g = 0.005
        return (r['cx'] + math.copysign(abs(c) ** e, c) * ((r['f'] if c >= 0 else r['b']) + g), r['y'], math.copysign(abs(s) ** e, s) * (r['o'] + g))

    span = math.radians(span)
    for middle in (0.0, math.pi):
        rows = [[at(r, middle - span + 2 * span * k / n) for k in range(n + 1)] for r in rings]
        b.grid(rows, m['white'], closed=False)
    obj = b.to_object(name, sharp=60, fix_normals=False)

    def uv(p, nrm):
        v = (p[1] - ys[0]) / (ys[-1] - ys[0])
        side = clamp(p[2] / half, -1, 1)
        # the front fills the left half of the picture, the back the right half, each the right way round when
        # looked at from outside
        return (0.25 - 0.25 * side, v) if p[0] > 0 else (0.75 + 0.25 * side, v)

    vgpm.set_uv(obj, uv)
    return obj


# ---------- arms ----------

def build_upper_arm(m):
    keys = [
        ring(-UPPER_ARM, f=0.050, b=0.054, o=0.050, i=0.050),  # the elbow
        ring(-0.24, f=0.052, b=0.054, o=0.051, i=0.050),
        ring(-0.15, f=0.059, b=0.059, o=0.056, i=0.053),
        ring(-0.07, f=0.064, b=0.065, o=0.065, i=0.057),
        ring(0.0, f=0.063, b=0.065, o=0.064, i=0.058),  # the shoulder
    ]
    return tube(keys, 10, 8, m['suit'], bottom=0.05, top=0.054, name='upperArm')


def build_fore_arm(m):
    b = Builder()
    keys = [
        ring(-0.272, f=0.031, b=0.030, o=0.027, i=0.027),  # the wrist, inside the glove
        ring(-0.255, f=0.040, b=0.038, o=0.035, i=0.035),  # the glove's gauntlet, over the sleeve
        ring(GLOVE - 0.004, f=0.042, b=0.040, o=0.038, i=0.038),
        ring(GLOVE + 0.004, f=0.037, b=0.035, o=0.033, i=0.033),
        ring(-0.14, f=0.045, b=0.044, o=0.043, i=0.042),
        ring(-0.06, f=0.050, b=0.050, o=0.050, i=0.048),
        ring(0.0, f=0.050, b=0.052, o=0.050, i=0.050),  # the elbow
    ]
    mat = lambda c, y: m['glove'] if y < GLOVE else m['suit']
    tube(keys, 10, [k['y'] for k in keys], mat, bottom=0.004, top=0.05, builder=b)

    # the fist, closed round a pole that lies along x through GRIP. Built along the pole: the loft's own x is the
    # knuckles' side (the forearm's -y), its z the back of the hand (the forearm's +z).
    place = lambda q: (GRIP[0] + q[1], GRIP[1] - q[0], GRIP[2] + q[2])
    fingers = (-0.022, 0.0, 0.022)  # the gaps between the four fingers, along the pole

    def grooves(q):
        x, u, z = q
        w = max(clamp(x / 0.02), clamp(-z / 0.02))
        k = 1 - 0.11 * w * sum(gauss(u - g, 0.0055) for g in fingers)
        return place((x * k, u, z * k))

    fist = [
        ring(-0.043, f=0.029, b=0.031, o=0.026, i=0.027, p=2.4),
        ring(-0.03, f=0.034, b=0.035, o=0.030, i=0.031, p=2.5),
        ring(0.0, f=0.038, b=0.037, o=0.032, i=0.033, p=2.5),
        ring(0.03, f=0.039, b=0.037, o=0.033, i=0.034, p=2.5),
        ring(0.043, f=0.034, b=0.034, o=0.029, i=0.030, p=2.4),
    ]
    tube(fist, 10, [-0.043, -0.033, -0.022, -0.011, 0.0, 0.011, 0.022, 0.033, 0.043], m['glove'], bottom=0.012, top=0.012,
         deform=grooves, builder=b)
    # the thumb: from the heel of the hand, across the front of the fingers
    capsule(b, (GRIP[0] + 0.036, GRIP[1] + 0.03, 0.018), (GRIP[0] + 0.046, GRIP[1] - 0.008, -0.032), 0.0145, 0.012, 6, m['glove'])
    return b.to_object('foreArm', sharp=42)


# ---------- head ----------

HEAD_SCALE = 1.08  # the hard-shell helmet is this much rounder and wider than the jumper's


def big(q):
    x, y, z = q
    return (HC + (x - HC) * HEAD_SCALE, 0.09 + (y - 0.09) * 1.05 if y > 0.09 else y, z * HEAD_SCALE)


def on_helmet(theta, y, grow=0.0):
    return big(body.on_helmet(theta, y, grow))


def build_helmet(b, m):
    n = 24
    thetas = [2 * math.pi * k / n for k in range(n)]
    rim = body.helmet_rim
    level = 0.112
    rows = [[on_helmet(t, y) for t in thetas] for y in [0.2045, 0.19, 0.165, 0.137, level]]
    for f in [0.5, 1.0]:
        rows.append([on_helmet(t, lerp(level, rim(t), f)) for t in thetas])
    rows.append([on_helmet(t, rim(t) - 0.007, 0.0012) for t in thetas])
    rows.append([on_helmet(t, rim(t) - 0.008, -0.012) for t in thetas])
    rows.append([on_helmet(t, rim(t) + 0.03, -0.017) for t in thetas])
    # (from the inside out and up: the first three strips are the edge, a dark rubber rim)
    ids = b.grid(rows[::-1], lambda r, c: m['rubber'] if r < 3 else m['white_paint'], closed=True)
    b.fan(ids[-1], big((HC, body.HELMET_TOP, 0)), m['white_paint'])


def build_strap(b, m):
    span = math.radians(72)
    n = 13
    thetas = [span + (2 * math.pi - 2 * span) * k / n for k in range(n + 1)]
    rows = [[on_helmet(t, y, g) for t in thetas] for y, g in [(0.049, 0.0), (0.052, 0.003), (0.088, 0.003), (0.091, 0.0)]]
    b.grid(rows, m['strap'], closed=False)


def build_goggles(b, m):
    span = math.radians(74)
    n = 14
    thetas = [-span + 2 * span * k / n for k in range(n + 1)]
    rows = []
    for k in range(6):
        row = []
        for t in thetas:
            out, lo, hi = body.goggle_shape(t)
            inner = out - 0.036
            r, y = [(inner, lo + 0.003), (out - 0.003, lo), (out, lo + 0.004), (out, hi - 0.004), (out - 0.003, hi), (inner, hi - 0.003)][k]
            row.append(big((HC + r * math.cos(t), y, r * math.sin(t))))
        rows.append(row)
    ids = b.grid(rows, m['dark'], closed=False)
    b.cap([row[0] for row in ids], m['dark'])
    b.cap([row[-1] for row in ids], m['dark'], flip=True)


def build_lens(m):
    b = Builder()
    span = math.radians(60)
    n = 13
    thetas = [-span + 2 * span * k / n for k in range(n + 1)]
    rows = []
    for v in [0.0, 0.5, 1.0]:
        row = []
        for t in thetas:
            out, lo, hi = body.goggle_shape(t)
            edge = 1 - (abs(t) / span) ** 6
            mid = (lo + hi) / 2 + 0.002
            half = max(0.002, ((hi - lo) / 2 - 0.007) * max(0.0, edge) ** 0.5)
            y = mid + (v * 2 - 1) * half
            r = out + 0.0012 + 0.0012 * (1 - (v * 2 - 1) ** 2)
            row.append(big((HC + r * math.cos(t), y, r * math.sin(t))))
        rows.append(row)
    b.grid(rows, m['lens'], closed=False)
    return b.to_object('lens', sharp=60, fix_normals=False)


def build_face(b, m):
    """The jumper's face (body.py), with fewer faces: most of it is behind goggles and helmet."""
    keys = [
        ring(-0.09, f=0.046, b=0.050, o=0.049, cx=-0.008),  # the neck
        ring(-0.062, f=0.048, b=0.050, o=0.050, cx=-0.006),
        ring(-0.048, f=0.062, b=0.052, o=0.046, cx=-0.004, p=2.2),  # under the chin
        ring(-0.038, f=0.077, b=0.056, o=0.046, cx=0.0, p=2.3),
        ring(-0.02, f=0.083, b=0.066, o=0.059, cx=0.004, p=2.4),  # the jaw
        ring(0.0, f=0.086, b=0.078, o=0.067, cx=0.008, p=2.4),
        ring(0.03, f=0.085, b=0.090, o=0.073, cx=0.012, p=2.3),  # cheeks
        ring(0.07, f=0.085, b=0.094, o=0.077, cx=0.012, p=2.2),
        ring(0.105, f=0.087, b=0.095, o=0.077, cx=0.012, p=2.1),
    ]
    nose = Curve([(0.010, 0.0), (0.016, 0.006), (0.022, 0.022), (0.028, 0.027), (0.036, 0.023), (0.05, 0.012), (0.07, 0.004), (0.085, 0.0)])
    nose_w = Curve([(0.016, 0.013), (0.03, 0.0135), (0.05, 0.009), (0.08, 0.007)])

    def features(q):
        x, y, z = q
        if x <= 0.02:
            return q
        fade = smoothstep(0.02, 0.06, x)
        dx = nose(y) * math.exp(-(abs(z) / nose_w(y)) ** 2.4)
        dx += 0.004 * gauss(y + 0.006, 0.016) * gauss(z, 0.030)
        dx -= 0.0025 * gauss(y + 0.021, 0.006) * gauss(z, 0.020)
        dx += 0.005 * gauss(y + 0.034, 0.011) * gauss(z, 0.021)
        dx += 0.003 * gauss(y - 0.028, 0.02) * (gauss(z - 0.05, 0.02) + gauss(z + 0.05, 0.02))
        return (x + dx * fade, y, z)

    ys = [-0.09, -0.062, -0.048, -0.038, -0.029, -0.02, -0.011, -0.002, 0.007, 0.016, 0.024, 0.032, 0.044, 0.07, 0.105]
    tube(keys, 20, ys, m['skin'], deform=features, warp=0.55, builder=b)


def build_head(m):
    m = dict(m, white_paint=m['suit'])
    b = Builder()
    build_face(b, m)
    build_helmet(b, m)
    build_strap(b, m)
    build_goggles(b, m)
    return b.to_object('head', sharp=48, fix_normals=False)


# ---------- everything ----------

def build():
    m = M()
    parts = {
        'hips': build_hips(m),
        'chest': build_chest(m),
        'bib': build_bib(m),
        'head': build_head(m),
        'lens': build_lens(m),
        'upperArm': build_upper_arm(m),
        'foreArm': build_fore_arm(m),
        'thigh': build_thigh(m),
        'shin': build_shin(m),
        'shinGuard': build_shin_guard(m),
        'boot': build_boot(m),
    }
    return parts, {'rig': RIG}


# ---------- check pictures: the skier put together and posed, the way the code's rig will ----------

def R(axis, degrees):
    return Matrix.Rotation(math.radians(degrees), 3, axis)


MIRROR = Matrix(((1, 0, 0), (0, 1, 0), (0, 0, -1)))
TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
POLE_IN_FIST = Matrix(((0, 1, 0), (-1, 0, 0), (0, 0, 1)))  # the pole's +y along the forearm's +x, its +x along -y


def frame(down, forward):
    """A rotation whose -y points along `down` and whose x is as near `forward` as that allows."""
    y = -Vector(down).normalized()
    z = Vector(forward).cross(y).normalized()
    x = y.cross(z)
    return Matrix((x, y, z)).transposed()


STAND = dict(
    pelvis=(0, ANKLE_H + gear.STAND + SHIN + THIGH - 0.004, 0), pelvis_r=(0, 0, 0), chest=(0, 0, 0), head=(0, 0),
    skis={1: ((0, 0, 0.12), 0, 0), -1: ((0, 0, -0.12), 0, 0)},
    arms={1: (0, 8, 0, 6), -1: (0, 8, 0, 6)},
)
# pelvis_r: lean to the right, turn, bend forward. chest: bend forward, twist, tip to the right (on the pelvis).
# head: nod up, turn. skis: where the ski's origin is, its edge angle, its turn. arms: forward, out, twist, elbow.
POSES = {
    'run': dict(
        pelvis=(-0.07, 0.80, 0), pelvis_r=(0, 0, 22), chest=(30, 0, 0), head=(38, 0),
        skis={1: ((0, 0, 0.15), 0, 0), -1: ((0, 0, -0.15), 0, 0)},
        arms={1: (38, 22, -15, 62), -1: (38, 22, -15, 62)},
    ),
    'turn': dict(  # a deep turn to the right: the body 65 degrees in, the left leg long, the right leg folded
        pelvis=(-0.06, 0.47, 0.50), pelvis_r=(42, 6, 20), chest=(32, -12, -30), head=(30, 10),
        skis={1: ((0.14, 0, 0.14), 62, 0), -1: ((0, 0, -0.34), 62, 0)},
        arms={1: (62, 30, -10, 70), -1: (30, 38, -10, 48)},
    ),
    'tuck': dict(
        pelvis=(-0.24, 0.56, 0), pelvis_r=(0, 0, 62), chest=(26, 0, 0), head=(72, 0),
        skis={1: ((0, 0, 0.13), 0, 0), -1: ((0, 0, -0.13), 0, 0)},
        arms={1: (68, 4, -24, 128), -1: (68, 4, -24, 128)},
    ),
}


# The 1952 downhill's crouch (vikersund-gp/DOWNHILL.md, section 9), for alpine_dh52.py's check pictures on the 1952
# parts: bent at the waist, the knees together, not a modern tuck. The same numbers are the game's `crouch52`.
CROUCH52 = {
    'crouch': dict(  # the arms forward, the hands low in front of the knees
        pelvis=(-0.17, 0.74, 0), pelvis_r=(0, 0, 40), chest=(32, 0, 0), head=(52, 0),
        skis={1: ((0, 0, 0.085), 0, 0), -1: ((0, 0, -0.085), 0, 0)},
        arms={1: (84, 8, -10, 30), -1: (84, 8, -10, 30)},
    ),
    'crouch-wide': dict(  # the same body, the arms out to the sides for balance
        pelvis=(-0.17, 0.74, 0), pelvis_r=(0, 0, 40), chest=(32, 0, 0), head=(52, 0),
        skis={1: ((0, 0, 0.085), 0, 0), -1: ((0, 0, -0.085), 0, 0)},
        arms={1: (20, 72, -80, 18), -1: (20, 72, -80, 18)},
    ),
}


def put(shown, obj, rot, at, mirror=False):
    o = bpy.data.objects.new(f'pose-{obj.name}', obj.data)
    bpy.context.scene.collection.objects.link(o)
    r = rot @ MIRROR if mirror else rot
    mat = (TO_BLENDER @ r @ TO_BLENDER.transposed()).to_4x4()
    mat.translation = Vector(vgpm.g2b(at))
    o.matrix_world = mat
    shown.append(o)
    return o


def pose(parts, kit, p, ski='skiSL', guards=True, stand=gear.STAND):
    """Instances of every part, placed as the pose says. Returns the list of objects."""
    shown = []
    lean, turn, bend = p['pelvis_r']
    pelvis = Vector(p['pelvis'])
    rp = R('Y', turn) @ R('X', lean) @ R('Z', -bend)
    put(shown, parts['hips'], rp, pelvis)
    bend_c, twist, tip = p['chest']
    rc = rp @ R('X', tip) @ R('Y', twist) @ R('Z', -bend_c)
    waist = pelvis + rp @ Vector((0, WAIST_Y, 0))
    put(shown, parts['chest'], rc, waist)
    put(shown, parts['bib'], rc, waist)
    nod, look = p['head']
    rh = rc @ R('Y', look) @ R('Z', nod)
    neck = waist + rc @ Vector((0, NECK_Y, 0))
    put(shown, parts['head'], rh, neck)
    put(shown, parts['lens'], rh, neck)
    for side in (1, -1):
        left = side < 0
        # the leg, from the ski up
        at, edge, yaw = p['skis'][side]
        rb = R('Y', yaw) @ R('X', edge)
        at = Vector(at)
        put(shown, kit[ski], rb, at)
        sole = at + rb @ Vector((0, stand, 0))
        put(shown, parts['boot'], rb, sole, left)
        ankle = sole + rb @ Vector((0, ANKLE_H, 0))
        hip = pelvis + rp @ Vector((0, 0, side * HIP_HALF))
        d = ankle - hip
        dist = min(d.length, THIGH + SHIN - 1e-4)
        along = d.normalized()
        fwd = rb @ Vector((1, 0, 0))
        perp = (fwd - along * fwd.dot(along)).normalized()
        c = (THIGH ** 2 + dist ** 2 - SHIN ** 2) / (2 * THIGH * dist)
        knee = hip + along * (THIGH * c) + perp * (THIGH * math.sqrt(max(0.0, 1 - c * c)))
        put(shown, parts['thigh'], frame(knee - hip, fwd), hip, left)
        rs = frame(ankle - knee, fwd)
        put(shown, parts['shin'], rs, knee, left)
        if guards:
            put(shown, parts['shinGuard'], rs, knee, left)
        # the arm
        forward, out, twist_a, elbow = p['arms'][side]
        ru = R('Z', forward) @ R('X', -out) @ R('Y', twist_a)
        ru = rc @ (MIRROR @ ru @ MIRROR if left else ru)
        shoulder = waist + rc @ Vector((0, SHOULDER_Y, side * SHOULDER_HALF))
        put(shown, parts['upperArm'], ru, shoulder, left)
        rf = ru @ R('Z', elbow)
        at_elbow = shoulder + ru @ Vector((0, -UPPER_ARM, 0))
        put(shown, parts['foreArm'], rf, at_elbow, left)
        grip = at_elbow + rf @ Vector((GRIP[0], GRIP[1], side * GRIP[2]))
        put(shown, kit['pole'], rf @ POLE_IN_FIST, grip)
        if guards:
            put(shown, kit['poleGuard'], rf @ POLE_IN_FIST, grip)
    return shown


def check_pictures(parts, folder):
    kit, _ = gear.build()
    for o in kit.values():
        o.hide_render = True
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        P(f'skier-part-{name}.png', [parts[name]], (1, 0.25, 0.8), width=700)
    P('skier-part-foreArm-in.png', [parts['foreArm']], (0.5, -0.1, -1), width=700)
    P('skier-part-boot-side.png', [parts['boot'], parts['shin']], (0.2, 0.1, 1), width=700)

    shown = pose(parts, kit, STAND, guards=False)
    body_only = [o for o in shown if not o.name.startswith(('pose-ski', 'pose-pole'))]
    for file, d in (('front', (1, 0.05, 0)), ('side', (0, 0.05, 1)), ('q', (1, 0.25, 0.8)), ('back', (-1, 0.2, 0.5))):
        vgpm.render(os.path.join(folder, f'skier-stand-{file}.png'), (0, 0.93, 0), d, 2.05, (900, 1500), shown)
    head = Vector(STAND['pelvis']) + Vector((0.02, WAIST_Y + NECK_Y + 0.06, 0))
    vgpm.render(os.path.join(folder, 'skier-head-q.png'), tuple(head), (1, 0.12, 0.7), 0.5, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'skier-head-side.png'), tuple(head), (0, 0, 1), 0.5, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'skier-head-front.png'), tuple(head), (1, 0, 0), 0.5, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'skier-boots.png'), (0.05, 0.25, 0), (0.6, 0.3, 1), 0.9, (1100, 900), shown)
    for o in shown:
        bpy.data.objects.remove(o)

    for name, p in POSES.items():
        shown = pose(parts, kit, p, ski='skiSL' if name == 'turn' else 'skiGS', guards=name == 'turn')
        figure = [o for o in shown if not o.name.startswith(('pose-ski', 'pose-pole'))]
        for file, d in (('front', (1, 0.15, 0.15)), ('side', (0.1, 0.1, 1)), ('other', (0.2, 0.15, -1)), ('back', (-1, 0.35, -0.5)), ('q', (1, 0.5, 0.9))):
            P(f'skier-{name}-{file}.png', figure, d, width=1000, margin=1.25, show=shown)
        for o in shown:
            bpy.data.objects.remove(o)
    for o in kit.values():
        bpy.data.objects.remove(o)
