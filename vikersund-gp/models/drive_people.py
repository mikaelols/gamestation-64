# The drive to Bislett, Oslo 1952 (vikersund-gp/DRIVE.md, section 10.3): the people, for mods/drive-world.js.
# Writes drive-people.vgm. What was built, part by part, is in DRIVE-PEOPLE.md beside this file.
#
# A person's frame: +x the way he faces, +y up, +z to his right, metres; the origin on the ground between the
# feet. Every walker comes in five poses under that origin: ...StepA and ...StepB (the two halves of a walk),
# ...Look (stopped, turned to look over the right shoulder), ...Leap (in the air, sideways to his left, arms
# thrown up, one knee up) and ...Down (sitting in the snow, legs out, one fist raised).
#
# Colour is in the corners. A coat or a jacket is `paint`, and a hat, a headscarf, a scarf or a knitted mitten is
# `second`, both in a light shade, so the game's tint is the colour. Faces, hands, trousers, boots and what is
# carried are `solid`, and so are the uniforms: the constable's, the guardsman's and the chauffeur's.
#
# Forty are drawn at a time and seen from a passing car, so a figure is an outline and a pose: a six-sided coat,
# three-sided arms and legs that end in a point for a hand or a shoe, a six-sided head with a nose. A figure is
# posed from a small skeleton (skeleton(): the hips, the spine, the head and four limbs by their angles), so a
# stride, a leap and a sit are the same clothes on other angles, and a long coat follows the legs under it.
#
#   walkers       pedMan..., pedWoman..., pedYouth..., pedBoy... in the five poses; sledSmall, pedHat
#   the kicksled  kickRider, kickRiderPush, kicksled
#   the police    constable, constableArm, constableArmSalute, constableStand
#   the Guard     guardsman, guardsmanStepA, guardsmanStepB, guardsmanLeap, guardsmanDown
#   the digger    digger, diggerUp
#   the court     chauffeur, chauffeurArm
#
# The clothes are Oslo's in February 1952, from photographs on Wikimedia Commons: the traffic constable outside
# the Storting in 1954 (Riksarkivet: the black winter cap of curled fur with its badge, a double row of bright
# buttons, a white cuff over the glove), the King's Guard at the Palace in 1953 and 1955 (Riksarkivet, Oslo
# Museum: a long dark greatcoat with a flared skirt, the round black hat with its plume of horsehair on the right,
# white gloves), the crowds of the 1952 Games at Bislett and Holmenkollen (dark long coats, snap-brim hats,
# headscarves), children on their sleds in 1952 and the young at Holmenkollen in 1953 (anoraks, knitted caps,
# baggy ski trousers). Nothing carries a maker's name or a badge that can be read.

import math
import os
import bpy
from mathutils import Matrix, Quaternion, Vector
import vgpm
import drive_kit as dk
from drive_kit import B, S, P, P2
from vgpm import hex_rgb, lerp, smoothstep

POSES = ('StepA', 'StepB', 'Look', 'Leap', 'Down')
WALKERS = {'pedMan': 130, 'pedWoman': 130, 'pedYouth': 150, 'pedBoy': 110}
BUDGET = {name + pose: most for name, most in WALKERS.items() for pose in POSES}
BUDGET.update({
    'sledSmall': 30, 'pedHat': 16, 'kickRider': 190, 'kickRiderPush': 190, 'kicksled': 60,
    'constable': 190, 'constableArm': 44, 'constableArmSalute': 44, 'constableStand': 40,
    'guardsman': 160, 'guardsmanStepA': 160, 'guardsmanStepB': 160, 'guardsmanLeap': 160, 'guardsmanDown': 160,
    'digger': 140, 'diggerUp': 140, 'chauffeur': 200, 'chauffeurArm': 40,
})

SHARP = 80.0  # a six-sided coat or head is shaded round; a three- or four-sided limb keeps its edges
LEAP_LIFT = 0.22  # how far off the ground the lowest point of a ...Leap is
SIDES = (('R', 1), ('L', -1))
NOTE = {}  # what the builders found out, for the meta


# ---------- the light in the corners ----------

def finish_wool(base, n, p, zone):
    """A coat, a hat: no shine, a little lighter where it looks up, a dusting of snow on a shoulder or a crown."""
    c = [x * (0.84 + 0.16 * max(n[1], 0.0)) for x in base]
    return [a + (w - a) * 0.22 * smoothstep(0.75, 0.99, n[1]) for a, w in zip(c, hex_rgb(dk.SNOW))]


dk.FINISH['wool'] = finish_wool  # read by drive_kit.bake() from the material's `finish`

COAT = P('#f2f2f2', 'wool')  # the game's tint is the coat's colour
COAT_SHADE = P('#cbcbcb', 'wool')  # a collar, a belt of the coat's own cloth
COAT_IN = P('#6a6a6a')  # the shadow inside a hem
HAT = P2('#f4f4f4', 'wool')
HAT_SHADE = P2('#c2c2c2', 'wool')  # a hat's band, a cap's turned-up flap
SKIN = S(dk.SKIN)
HAIR = S('#4a3a28')
HAIR_GREY = S('#6c6660')
HAIR_FAIR = S('#a58a5a')
TROUSER = S('#2b2a2e', 'wool')
SHOE = S('#1a1614')
GLOVE = S('#2a2422')
FUR = S('#5d4a38', 'wool')
STOCKING = S('#7d6c5c')
SKI_TROUSER = S('#252a38', 'wool')
BOOT = S('#2a211c')
WOOD = S('#b08a55')
STEEL = S('#59606a')

# what the game might tint with (the check pictures use them)
COAT_TINTS = ['#3a3d45', '#4a3a2e', '#2f4038', '#5a2d32', '#27324a', '#6b6258', '#7a6a4f']  # charcoal, brown, bottle green, wine, navy, taupe, camel
HAT_TINTS = ['#4b3d33', '#8f2f2a', '#2d4a6b', '#b9a886', '#3f5a41', '#c9c5bb']  # brown felt, red, blue, beige, green, grey-white


# ---------- small maths ----------

def RX(a):
    return Matrix.Rotation(math.radians(a), 3, 'X')


def RY(a):
    return Matrix.Rotation(math.radians(a), 3, 'Y')


def RZ(a):
    return Matrix.Rotation(math.radians(a), 3, 'Z')


def turned(a):
    """A joint's turn from (bent forward, leant to the right, turned to the left), degrees."""
    return RY(a[2]) @ RX(a[1]) @ RZ(-a[0])


def D(f, o, s):
    """Which way a hanging limb points when it is swung f degrees forward and o degrees out from the body
    (s: 1 on the right, -1 on the left)."""
    f, o = math.radians(f), math.radians(o)
    return Vector((math.sin(f) * math.cos(o), -math.cos(f) * math.cos(o), s * math.sin(o)))


def bone(spec, s):
    """A limb's direction: (forward, out) in degrees, or a vector (x, y, out)."""
    if len(spec) == 3:
        return Vector((spec[0], spec[1], spec[2] * s)).normalized()
    return D(spec[0], spec[1], s)


def half(ma, mb):
    return ma.to_quaternion().slerp(mb.to_quaternion(), 0.5).to_matrix()


def tup(v, n=3):
    return [round(float(c), n) for c in v]


# ---------- the skeleton ----------
#
# Lengths as parts of a person's stature (bare head, bare feet), from the tables of body measures.

PROP = dict(hip=0.530, knee=0.285, ankle=0.045, waist=0.615, shoulder=0.815, neck=0.848,
            hip_w=0.050, sh_w=0.112, thigh=0.245, shin=0.240, upper=0.170, fore=0.150, hand=0.054, foot=0.090)


def skeleton(stature, pose, **over):
    """Where the joints are. `pose`:
      root, spine, head   (bent forward, leant to the right, turned to the left): the hips in the world, the chest
                          on the hips, the head on the chest
      legR, legL          (thigh forward, thigh out, knee bent[, toes pointed[, shin out]])
      armR, armL          (upper arm, forearm[, hand]), each (forward, out) or a vector (x, y, out), in the chest's frame
      fit                 'R' or 'L': that leg's knee is bent until its foot is level with the other's (`step`: or
                          that much above it)
      ground              'feet' (the lower foot stands on the ground, or on `floor`) or 'mesh' (settle() does it)
      at                  (x, z) of the hips"""
    p = dict(PROP, **over)
    L = {key: v * stature for key, v in p.items()}
    k = stature / 1.75
    Mp = turned(pose.get('root', (0, 0, 0)))
    Mc = Mp @ turned(pose.get('spine', (0, 0, 0)))
    Mh = Mc @ turned(pose.get('head', (0, 0, 0)))
    place = pose.get('at', (0.0, 0.0))
    pelvis = Vector((place[0], L['hip'], place[1]))
    fwd = Mp @ Vector((1, 0, 0))

    def leg(side, s, bend=None):
        spec = pose['leg' + side]
        f, o = spec[0], spec[1]
        kb = spec[2] if bend is None else bend
        flex = spec[3] if len(spec) > 3 else 0.0
        o2 = spec[4] if len(spec) > 4 else o
        hip = pelvis + Mp @ Vector((0, 0, s * L['hip_w']))
        th, sh = Mp @ D(f, o, s), Mp @ D(f - kb, o2, s)
        knee = hip + th * L['thigh']
        ankle = knee + sh * L['shin']
        perp = fwd - sh * fwd.dot(sh)  # the foot stands square on the shin, pointing the way the hips face
        if perp.length < 0.08:
            perp = Vector((0, 1, 0)) - sh * sh.y
        perp.normalize()
        a = math.radians(flex)
        sole, toes = sh * math.cos(a) - perp * math.sin(a), perp * math.cos(a) + sh * math.sin(a)
        heel = ankle + sh * (0.5 * L['ankle'])
        toe = ankle + sole * L['ankle'] + toes * L['foot']
        low = min(toe.y, heel.y - 0.05 * k * math.sqrt(max(0.0, 1 - sh.y * sh.y)))
        return dict(hip=hip, knee=knee, ankle=ankle, heel=heel, toe=toe, low=low, thigh=th, shin=sh)

    bends = {}
    fit = pose.get('fit')
    if fit:
        s = 1 if fit == 'R' else -1
        target = leg('L' if fit == 'R' else 'R', -s)['low'] + pose.get('step', 0.0)
        lowest = min(range(0, 121, 2), key=lambda a: leg(fit, s, a)['low'])  # the bend at which that foot is lowest
        if leg(fit, s, lowest)['low'] < target:
            lo, hi = float(lowest), 120.0
            for _ in range(32):
                mid = (lo + hi) / 2
                if leg(fit, s, mid)['low'] < target:
                    lo = mid
                else:
                    hi = mid
            bends[fit] = (lo + hi) / 2
    legs = {side: leg(side, s, bends.get(side)) for side, s in SIDES}
    if pose.get('ground', 'feet') == 'feet':
        pelvis.y -= min(legs['R']['low'], legs['L']['low']) - pose.get('floor', 0.0)
        legs = {side: leg(side, s, bends.get(side)) for side, s in SIDES}

    at = {'pelvis': pelvis.copy()}
    at['waist'] = pelvis + Mp @ Vector((0, L['waist'] - L['hip'], 0))
    at['chest'] = at['waist'] + Mc @ Vector((0, L['shoulder'] - L['waist'], 0))  # the middle between the shoulders
    at['neck'] = at['chest'] + Mc @ Vector((0.012 * k, L['neck'] - L['shoulder'], 0))
    dirs = {}
    for side, s in SIDES:
        for key in ('hip', 'knee', 'ankle', 'heel', 'toe'):
            at[key + side] = legs[side][key]
        dirs['thigh' + side], dirs['shin' + side] = legs[side]['thigh'], legs[side]['shin']
        sh = at['chest'] + Mc @ Vector((0, -0.026 * k, s * L['sh_w']))
        spec = pose['arm' + side]
        up, fo = Mc @ bone(spec[0], s), Mc @ bone(spec[1], s)
        hd = Mc @ bone(spec[2], s) if len(spec) > 2 else fo
        at['sh' + side] = sh
        at['elbow' + side] = sh + up * L['upper']
        at['wrist' + side] = at['elbow' + side] + fo * L['fore']
        at['tip' + side] = at['wrist' + side] + hd * L['hand']
        dirs['hand' + side] = hd
    return dict(S=stature, k=k, L=L, Mp=Mp, Mc=Mc, Mh=Mh, at=at, dir=dirs, pose=pose)


def reach(J, side, target, pole, hand=None):
    """Bend an arm so that its wrist is at `target` (or as near as it gets); the elbow goes towards `pole`."""
    at, L = J['at'], J['L']
    a, d = at['sh' + side], Vector(target) - at['sh' + side]
    dist = max(min(d.length, (L['upper'] + L['fore']) * 0.995), abs(L['upper'] - L['fore']) * 1.01)
    dn = d.normalized()
    x = (L['upper'] ** 2 - L['fore'] ** 2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(L['upper'] ** 2 - x * x, 0.0))
    pv = Vector(pole) - dn * Vector(pole).dot(dn)
    pv.normalize()
    at['elbow' + side] = a + dn * x + pv * h
    at['wrist' + side] = a + dn * dist
    hd = Vector(hand).normalized() if hand is not None else (at['wrist' + side] - at['elbow' + side]).normalized()
    at['tip' + side] = at['wrist' + side] + hd * L['hand']
    J['dir']['hand' + side] = hd
    return at['wrist' + side]


def settle(b, J=None, lift=0.0):
    """Stand what is built on the ground (its lowest point `lift` above it), and the joints with it."""
    dy = lift - min(v[1] for v in b.verts)
    b.verts = [(x, y + dy, z) for x, y, z in b.verts]
    if J:
        for v in J['at'].values():
            v.y += dy
    return dy


def mirrored(pose):
    """The other half of a walk: the same pose with right and left changed."""
    q = dict(pose)
    q['legR'], q['legL'] = pose['legL'], pose['legR']
    q['armR'], q['armL'] = pose['armL'], pose['armR']
    for key in ('root', 'spine', 'head'):
        a = pose.get(key, (0, 0, 0))
        q[key] = (a[0], -a[1], -a[2])
    if pose.get('fit'):
        q['fit'] = 'L' if pose['fit'] == 'R' else 'R'
    return q


# ---------- the poses ----------

WALK = dict(root=(3, 0, 0), spine=(2, 0, -6), head=(-3, 0, 5), legR=(19, 2, 4), legL=(-7, 2, 42), fit='L',
            armR=((-20, 6), (-8, 3)), armL=((22, 6), (40, 2)))
LOOK = dict(root=(0, 0, -12), spine=(0, 0, -32), head=(2, 0, -58), legR=(0, 4, 2), legL=(5, 6, 8), fit='L',
            armR=((-10, 6), (-2, 3)), armL=((8, 6), (22, 2)))
LEAP = dict(root=(4, -24, 8), spine=(-4, -8, 0), head=(-8, 12, 0), legR=(-8, 22, 28, 35), legL=(62, 24, 100, 20), ground='mesh',
            armR=((0.15, 0.80, 0.60), (0.05, 1.0, 0.30)), armL=((0.20, 0.85, 0.55), (0.25, 1.0, 0.10)))
DOWN = dict(root=(-14, 0, 0), spine=(10, 0, 0), head=(-6, 0, 0), at=(-0.12, 0.0), legR=(88, 9, 32), legL=(72, 12, 4), ground='mesh',
            armR=((0.55, 0.50, 0.40), (0.10, 1.0, -0.10)), armL=((-38, 14), (-26, 4)))
BASE = {'StepA': WALK, 'StepB': mirrored(WALK), 'Look': LOOK, 'Leap': LEAP, 'Down': DOWN}


def posed(name, tweaks=None):
    p = dict(BASE[name])
    for key in ('all', name):
        p.update((tweaks or {}).get(key, {}))
    return p


# ---------- shapes ----------

def tube(b, pts, radii, n, mats, ref=(0, 0, 1), phase=0.0, start=None, end=None, tip=None, tip_mat=None):
    """A tube with n sides through points, as drive_kit's, but its sides are carried along it without a twist,
    and it is thicker where it bends, so that an elbow does not pinch. `tip`: a point that closes its far end."""
    pts = [Vector(q) for q in pts]
    m = len(pts)
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * m
    tans = [(pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(m)]
    u = Vector(ref).cross(tans[0])
    for other in ((1, 0, 0), (0, 1, 0)):
        if u.length < 0.2:
            u = Vector(other).cross(tans[0])
    rows = []
    for i in range(m):
        if i:
            u = tans[i - 1].rotation_difference(tans[i]) @ u
        u = (u - tans[i] * u.dot(tans[i])).normalized()
        v = u.cross(tans[i])
        r = radii[i]
        if 0 < i < m - 1:
            cos_bend = (pts[i] - pts[i - 1]).normalized().dot((pts[i + 1] - pts[i]).normalized())
            r /= max(math.sqrt(max(0.0, (1 + cos_bend) / 2)), 0.7)
        rows.append([tuple(pts[i] + r * (math.cos(2 * math.pi * j / n + phase) * u + math.sin(2 * math.pi * j / n + phase) * v)) for j in range(n)])
    ids = b.grid(rows, (lambda r, c: mats[r]) if isinstance(mats, (list, tuple)) else mats, closed=True)
    if start is not None:
        b.cap(ids[0], start)
    if end is not None:
        b.cap(ids[-1], end, flip=True)
    if tip is not None:
        b.fan(ids[-1], tuple(tip), tip_mat or (mats[-1] if isinstance(mats, (list, tuple)) else mats))
    return ids


def ring6(c, M, rx, rz, drop=0.0, fw=0.6, dy=None):
    """Six points round c in the frame M: a flat front and a flat back (0.866 rx out, fw rz to each side) and a
    point at each side (rz out), counted from the front right round by the back. `drop` lowers the two side
    points (a shoulder slopes), `dy` lifts each of the six."""
    out = []
    for j, (x, z) in enumerate(((0.866, fw), (0.0, 1.0), (-0.866, fw), (-0.866, -fw), (0.0, -1.0), (0.866, -fw))):
        y = (dy[j] if dy else 0.0) - (drop if j in (1, 4) else 0.0)
        out.append(tuple(Vector(c) + M @ Vector((x * rx, y, z * rz))))
    return out


FRONT3 = lambda face, back: (lambda r, c: face if c in (5, 0, 4) else back)  # a face and what is behind it
FRONT1 = lambda face, rest: (lambda r, c: face if c == 5 else rest)  # a face framed by a scarf


def front(rows, r, t, u):
    """A point on a coat's flat front: between ring r and the next (t: 0 to 1), from its left edge (u: -1) to
    its right (1). Returns the point and the way the front looks there."""
    ll, lr, hl, hr = (Vector(q) for q in (rows[r][5], rows[r][0], rows[r + 1][5], rows[r + 1][0]))
    lo, hi = ll.lerp(lr, (u + 1) / 2), hl.lerp(hr, (u + 1) / 2)
    n = (hl - ll).cross(lr - ll).normalized()
    return lo.lerp(hi, t), n


def leg_point(J, side, d):
    """The point d metres down a leg from the hip."""
    at, L = J['at'], J['L']
    if d <= L['thigh']:
        return at['hip' + side] + J['dir']['thigh' + side] * d
    return at['knee' + side] + J['dir']['shin' + side] * (d - L['thigh'])


def hem_ring(J, d, rx0, rz0, pad):
    """The hem of a long coat, d metres down the legs: a ring across the two legs, wide enough to hold both
    wherever they have gone. Returns its middle, its frame, its two radii and the turn from the hips to it."""
    pts = [leg_point(J, side, d) for side in 'RL']
    c = (pts[0] + pts[1]) / 2
    Mp = J['Mp']
    Q = (Mp @ Vector((0, -1, 0))).rotation_difference((c - J['at']['pelvis']).normalized())
    M = Q.to_matrix() @ Mp
    f, u = M @ Vector((1, 0, 0)), M @ Vector((0, 0, 1))
    dx, dz = abs((pts[0] - c).dot(f)), abs((pts[0] - c).dot(u))
    rx = max(rx0, (dx + pad) / 0.866)
    rz = max(rz0, (dz + pad) / (1 - 0.5 * min(1.0, dx / (0.866 * rx))))
    return c, M, rx, rz, Q


def long_coat(b, J, hem, r_hem, r_waist, r_sh, m, sit=False, belt=None, hem_cap=None, drop=0.048, pad=0.075, chest=None):
    """A coat to the knee or below, as rings from the hem up: the hem (round the legs), the waist (two rings
    where there is a belt), [the chest,] the shoulders. Seated, the hem is out at the knees and the middle ring
    is the seat, turned half the way. Radii are (front to back, side to side) for a man of 1.75. Returns the
    rings, for what is sewn on."""
    at, k, Mp, Mc = J['at'], J['k'], J['Mp'], J['Mc']
    c, M, rx, rz, Q = hem_ring(J, hem * J['S'], r_hem[0] * k, r_hem[1] * k, pad * k)
    rows, mats = [ring6(c, M, rx, rz)], []
    if sit:
        seat = Quaternion().slerp(Q, 0.5).to_matrix() @ Mp
        deep = r_waist[0] * 1.1 * k / max(math.cos(Q.angle / 2), 0.62)
        rows.append(ring6(at['pelvis'] - Mp @ Vector((0.02 * k, 0, 0)), seat, deep, r_waist[1] * 1.14 * k))
        mats.append(m)
    else:
        Mw = half(Mp, Mc)
        if belt is not None:
            h = Mw @ Vector((0, 0.022 * J['S'], 0))
            rows += [ring6(at['waist'] - h, Mw, r_waist[0] * k, r_waist[1] * k), ring6(at['waist'] + h, Mw, r_waist[0] * k, r_waist[1] * k)]
            mats += [m, belt]
        else:
            rows.append(ring6(at['waist'], Mw, r_waist[0] * k, r_waist[1] * k))
            mats.append(m)
        if chest is not None:
            rows.append(ring6(at['waist'].lerp(at['chest'], 0.62), Mc, chest[0] * k, chest[1] * k))
            mats.append(m)
    rows.append(ring6(at['chest'] + Mc @ Vector((0, 0.02 * k, 0)), Mc, r_sh[0] * k, r_sh[1] * k, drop=drop * k))
    mats.append(m)
    ids = b.grid(rows, lambda r, c: mats[r], closed=True)
    b.cap(ids[-1], m, flip=True)
    if hem_cap is not None:
        b.cap(ids[0], hem_cap)
    return rows


def jacket(b, J, r_hem, r_waist, r_sh, m, hem=0.065, hem_cap=None, drop=0.048, belt=None):
    """A jacket to the hips: the hem, the waist (None: left out), the shoulders."""
    at, k, Mp, Mc = J['at'], J['k'], J['Mp'], J['Mc']
    rows, mats = [ring6(at['pelvis'] - Mp @ Vector((0, hem * J['S'], 0)), Mp, r_hem[0] * k, r_hem[1] * k)], []
    if r_waist is not None:
        Mw = half(Mp, Mc)
        deep = r_waist[0] * k / max(math.cos((Mp @ Vector((0, 1, 0))).angle(Mc @ Vector((0, 1, 0))) / 2), 0.7)
        if belt is not None:
            h = Mw @ Vector((0, 0.02 * J['S'], 0))
            rows += [ring6(at['waist'] - h, Mw, deep, r_waist[1] * k), ring6(at['waist'] + h, Mw, deep, r_waist[1] * k)]
            mats += [m, belt]
        else:
            rows.append(ring6(at['waist'], Mw, deep, r_waist[1] * k))
            mats.append(m)
    rows.append(ring6(at['chest'] + Mc @ Vector((0, 0.02 * k, 0)), Mc, r_sh[0] * k, r_sh[1] * k, drop=drop * k))
    mats.append(m)
    ids = b.grid(rows, lambda r, c: mats[r], closed=True)
    b.cap(ids[-1], m, flip=True)
    if hem_cap is not None:
        b.cap(ids[0], hem_cap)
    return rows


def shin(b, J, side, radii, m, shoe, n=3):
    """What shows of a leg under a long coat: the shin, and a shoe that ends in a point."""
    at = J['at']
    tube(b, [at['knee' + side], at['heel' + side]], radii, n, m, phase=math.pi if n == 3 else math.pi / 4, tip=at['toe' + side], tip_mat=shoe)


def leg(b, J, side, radii, mats, shoe, n=3, flare=None):
    """A whole leg from the hip. `flare`: (how far down the thigh, radius) for breeches."""
    at = J['at']
    pts, rr, mm = [at['hip' + side], at['knee' + side], at['heel' + side]], list(radii), list(mats)
    if flare:
        pts.insert(1, at['hip' + side].lerp(at['knee' + side], flare[0]))
        rr.insert(1, flare[1])
        mm.insert(0, mats[0])
    tube(b, pts, rr, n, mm, phase=math.pi if n == 3 else math.pi / 4, tip=at['toe' + side], tip_mat=shoe)


def arm(b, J, side, radii, m, hand, n=3):
    """An arm from the shoulder: a sleeve to the wrist, and a hand that ends in a point."""
    at = J['at']
    s = 1 if side == 'R' else -1
    tube(b, [at['sh' + side], at['elbow' + side], at['wrist' + side]], radii, n, m, ref=(0, 0, s), phase=math.pi / 2 if n == 3 else math.pi / 4,
         start=m[0] if isinstance(m, (list, tuple)) else m, tip=at['tip' + side], tip_mat=hand)


# A head from the collar up, in its own frame and for a man of 1.75: rings (height, forward, front to back, side
# to side). HEAD1 ends at the brow, where a hat goes on; HEAD2 has the cheeks between.
HEAD1 = [(0.0, 0.018, 0.086, 0.068), (0.19, 0.020, 0.100, 0.082)]
HEAD2 = [(0.0, 0.016, 0.078, 0.062), (0.085, 0.020, 0.100, 0.080), (0.19, 0.020, 0.100, 0.082)]


def head_put(J, hk):
    N, Mh = J['at']['neck'], J['Mh']
    return lambda x, y, z=0.0: tuple(N + Mh @ (Vector((x, y, z)) * hk))


def head(b, J, hk, rings, mats, nose=SKIN, nose_y=(0.106, 0.160)):
    """A six-sided head. Returns the rings' vertex indices: the last is where a hat or a crown goes on."""
    put, Mh = head_put(J, hk), J['Mh']
    ids = b.grid([ring6(put(cx, y), Mh, rx * hk, rz * hk, fw=0.62) for y, cx, rx, rz in rings], mats, closed=True)
    if nose is not None:
        def fx(y):
            for (y0, c0, r0, _), (y1, c1, r1, _) in zip(rings, rings[1:]):
                if y <= y1:
                    return lerp(c0 + 0.866 * r0, c1 + 0.866 * r1, (y - y0) / (y1 - y0))
            return rings[-1][1] + 0.866 * rings[-1][2]
        y0, y1 = nose_y
        tip, top = put(fx(y0) + 0.034, y0 + 0.004), put(fx(y1) + 0.003, y1)
        for s in (1, -1):
            b.poly([put(fx(y0), y0, s * 0.018), tip, top], nose, Mh @ Vector((0.5, 0.0, s)))
    return ids


def crown(b, J, hk, ids, m, y=0.262, x=0.008):
    """The top of a bare head."""
    b.fan(ids[-1], head_put(J, hk)(x, y), m)


def felt_hat(b, J, hk, m=HAT):
    """A snap-brim felt hat: the brim turned down in front, a crown that narrows."""
    put, Mh = head_put(J, hk), J['Mh']
    yb = 0.186
    rows = [ring6(put(0.022, yb - 0.002), Mh, 0.180 * hk, 0.152 * hk, fw=0.56, dy=[-0.022 * hk, -0.010 * hk, -0.004 * hk, -0.004 * hk, -0.010 * hk, -0.022 * hk]),
            ring6(put(0.016, yb), Mh, 0.111 * hk, 0.093 * hk),
            ring6(put(0.006, yb + 0.112), Mh, 0.097 * hk, 0.076 * hk, dy=[0.0, 0.004 * hk, 0.006 * hk, 0.006 * hk, 0.004 * hk, 0.0])]
    ids = b.grid(rows, m, closed=True)
    b.cap(ids[-1], m, flip=True)
    return put(0.016, yb)


def collar(b, J, m, r0=(0.128, 0.148), r1=(0.104, 0.112), h=0.068, y=0.012):
    """A collar that stands round the neck: fur, or a uniform's."""
    at, k, Mc = J['at'], J['k'], J['Mc']
    base = at['chest'] + Mc @ Vector((0.006 * k, (0.02 + y) * k, 0))
    b.grid([ring6(base, Mc, r0[0] * k, r0[1] * k, drop=0.02 * k), ring6(base + Mc @ Vector((0.004 * k, h * k, 0)), Mc, r1[0] * k, r1[1] * k)], m, closed=True)


def scarf(b, rows, m):
    """A scarf showing in the neck of a coat: a V on the chest."""
    a, n = front(rows, len(rows) - 2, 1.0, -0.62)
    c, _ = front(rows, len(rows) - 2, 1.0, 0.62)
    d, _ = front(rows, len(rows) - 2, 0.50, 0.0)
    b.poly([tuple(q + n * 0.006) for q in (a, c, d)], m, n)


def button(b, p, n, across, up, size, m, tri=False):
    """A bright button on a coat: a small square (or a triangle), standing a little off the cloth."""
    p = p + n * 0.006
    corners = ((-1, 0.8), (1, 0.8), (0, -1.1)) if tri else ((-1, -1), (1, -1), (1, 1), (-1, 1))
    b.poly([tuple(p + across * (sx * size) + up * (sy * size)) for sx, sy in corners], m, n)


def frame(y_axis, x_hint):
    """A frame whose y is `y_axis` and whose x is as near `x_hint` as that leaves."""
    y = Vector(y_axis).normalized()
    x = Vector(x_hint) - y * Vector(x_hint).dot(y)
    x.normalize()
    return Matrix((x, y, x.cross(y))).transposed()


def flat(b, pts, m, facing, back=None, gap=0.003):
    """A thin flat thing that is seen from both sides: a face that looks along `facing`, and one a little behind
    it that looks the other way (two faces on the same points are welded into one when the mesh is made)."""
    pts = [Vector(q) for q in pts]
    n = dk._normal([tuple(q) for q in pts]).normalized()
    if n.dot(Vector(facing)) < 0:
        n = -n
    b.poly([tuple(q) for q in pts], m, n)
    b.poly([tuple(q - n * gap) for q in pts], back or m, -n)


def dome(b, ring, quad, m):
    """Close a six-sided ring (vertex indices, as ring6 counts them) with a four-sided top: `quad` its front
    right, back right, back left and front left points. Twelve triangles, and no point on top."""
    q = [b.vert(tuple(pt)) for pt in quad]
    b.face((ring[5], q[3], q[0], ring[0]), m)
    b.face((ring[0], q[0], ring[1]), m)
    b.face((ring[1], q[0], q[1], ring[2]), m)
    b.face((ring[2], q[1], q[2], ring[3]), m)
    b.face((ring[3], q[2], q[3], ring[4]), m)
    b.face((ring[4], q[3], ring[5]), m)
    b.face((q[3], q[2], q[1], q[0]), m)


def buttons(b, rows, r, heights, spread, size, m, tri=False):
    """Two rows of buttons on a front, between ring r and the next: at each height (0 to 1) one on each side,
    `spread` (bottom, top) of the front's half width out from the middle."""
    for t in heights:
        for s in (1, -1):
            p, n = front(rows, r, t, s * lerp(spread[0], spread[1], t))
            across = (Vector(rows[r][0]) - Vector(rows[r][5])).normalized()
            up = n.cross(across) * -1
            button(b, p, n, across, up, size, m, tri)


# ---------- things carried ----------

def briefcase(b, grip, M, m, w=0.40, h=0.29, t=0.085, ends=True):
    """A briefcase hanging under `grip` in the frame M (x along it, y up it): a wedge, thick at its top."""
    g = Vector(grip)
    at = lambda x, y, z: tuple(g + M @ Vector((x, y, z)))
    y0, y1 = -0.045, -0.045 - h
    a, c, d, e = at(-w / 2, y0, t / 2), at(w / 2, y0, t / 2), at(-w / 2, y0, -t / 2), at(w / 2, y0, -t / 2)
    f, g2 = at(-w / 2, y1, 0.0), at(w / 2, y1, 0.0)
    b.poly([a, c, g2, f], m, M @ Vector((0, 0.2, 1)))
    b.poly([d, e, g2, f], m, M @ Vector((0, 0.2, -1)))
    b.poly([a, c, e, d], m, M @ Vector((0, 1, 0)))
    if ends:
        b.poly([a, d, f], m, M @ Vector((-1, 0, 0)))
        b.poly([c, e, g2], m, M @ Vector((1, 0, 0)))


def bag(b, grip, m, M=None, w=0.26, h=0.27, t=0.12, out=0.0, straps=None):
    """A net bag full of parcels, hanging under `grip` in the frame M (x along it, y up it): narrow at its mouth,
    full at its bottom, `out` to the side of the hand. `straps`: a material for its handles."""
    M = M or Matrix.Identity(3)
    g = Vector(grip)
    at = lambda x, y, z: tuple(g + M @ Vector((x, y, z + out)))
    y0, y1 = -0.075, -0.075 - h
    a, c = at(-w * 0.40, y0, 0.0), at(w * 0.40, y0, 0.0)
    lo = [at(-w / 2, y1, t / 2), at(w / 2, y1, t / 2), at(w / 2, y1, -t / 2), at(-w / 2, y1, -t / 2)]
    b.poly([a, c, lo[1], lo[0]], m, M @ Vector((0, 0.3, 1)))
    b.poly([a, c, lo[2], lo[3]], m, M @ Vector((0, 0.3, -1)))
    b.poly(lo, m, M @ Vector((0, -1, 0)))
    b.poly([a, lo[0], lo[3]], m, M @ Vector((-1, 0, 0)))
    b.poly([c, lo[1], lo[2]], m, M @ Vector((1, 0, 0)))
    if straps is not None:
        flat(b, [tuple(g), a, c], straps, M @ Vector((0, 0, 1)))


def slab(b, pts, ups, half_w, half_t, m, caps=True):
    """A flat bar through points: `ups` the way its face looks at each, half_w and half_t half its width and
    thickness at each."""
    pts = [Vector(q) for q in pts]
    rows = []
    for i, q in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = Vector(ups[i]) - t * Vector(ups[i]).dot(t)
        u.normalize()
        v = u.cross(t)
        rows.append([tuple(q + u * (su * half_t[i]) + v * (sv * half_w[i])) for su, sv in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
    ids = b.grid(rows, m, closed=True)
    if caps:
        b.cap(ids[0], m)
        b.cap(ids[-1], m, flip=True)
    return ids


def ski_pair(b, rest, along, up, wood, cane, length=2.05, part=0.40, poles=True):
    """A pair of wooden skis held together, as one bar with its tips turned up, and the two poles along them.
    `rest`: the point that lies on the shoulder (or on the snow), `part` of the way from the tails to the tips;
    `along`: from the tails to the tips; `up`: the way the upper ski's top looks."""
    rest, along = Vector(rest), Vector(along).normalized()
    up = Vector(up) - along * Vector(up).dot(along)
    up.normalize()
    tail, bend = rest - along * (part * length), rest + along * ((1 - part) * length - 0.24)
    tip = bend + along * 0.21 + up * 0.11
    slab(b, [tail, bend, tip], [up, up, up + along * -0.5], [0.046, 0.046, 0.032], [0.022, 0.022, 0.012], wood)
    if poles:
        side = up.cross(along)
        tube(b, [tail + along * 0.30 + up * 0.036 + side * 0.01, tail + along * 1.62 + up * 0.036 - side * 0.012], 0.013, 3, cane)
    return tip


def kicksled(b, seat_bottom=True):
    """A kicksled (spark), standing: two long steel runners turned up in front, a wooden chair on them, two posts
    up to a handle bar. +x the way it goes, the origin on the snow where the rider stands. 1.9 long."""
    for s in (1, -1):
        z = s * RUN_Z
        tube(b, [(-0.85, RUN_TOP / 2, z), (0.80, RUN_TOP / 2, z)], RUN_TOP * 0.62, 3, STEEL)
        flat(b, [(0.80, 0.0, z), (1.05, 0.20, z), (1.03, 0.225, z), (0.80, RUN_TOP, z)], STEEL, (0, 0, s), gap=0.006)  # the runner's turned-up end, a blade
        tube(b, [(0.36, RUN_TOP, z), (0.27, HANDLE_Y, z * 1.04)], [0.024, 0.02], 3, WOOD, ref=(1, 0, 0))
        tube(b, [(0.75, RUN_TOP, z), (0.73, SEAT_Y, z * 0.92)], 0.019, 3, WOOD, ref=(1, 0, 0))
    tube(b, [(0.27, HANDLE_Y, -RUN_Z - 0.05), (0.27, HANDLE_Y, RUN_Z + 0.05)], 0.02, 3, WOOD, ref=(1, 0, 0))
    seat = [(0.33, SEAT_Y, -RUN_Z + 0.01), (0.77, SEAT_Y, -RUN_Z + 0.025), (0.77, SEAT_Y, RUN_Z - 0.025), (0.33, SEAT_Y, RUN_Z - 0.01)]
    b.poly(seat, WOOD, (0, 1, 0))
    if seat_bottom:
        b.poly([(x, y - 0.02, z) for x, y, z in seat], WOOD, (0, -1, 0))
    flat(b, [(0.318, 0.60, -RUN_Z), (0.318, 0.60, RUN_Z), (0.300, 0.76, RUN_Z * 1.02), (0.300, 0.76, -RUN_Z * 1.02)], WOOD, (1, 0, 0), gap=0.012)  # the back's rail


RUN_Z = 0.21  # half the distance between a kicksled's runners
RUN_TOP = 0.03  # how far up a runner the rider's sole is
HANDLE_Y = 0.93
SEAT_Y = 0.44


# ---------- the walkers ----------

MAN, WOMAN, YOUTH, BOY = 1.755, 1.686, 1.72, 1.295
BOY_PROP = dict(hip=0.500, knee=0.268, waist=0.585, shoulder=0.790, neck=0.826, sh_w=0.110, hip_w=0.054, thigh=0.232, shin=0.223)


def dress_man(b, J, name):
    """A man in a long overcoat and a felt hat. Returns the rings of his coat."""
    k, sit, leap = J['k'], name == 'Down', name == 'Leap'
    rows = long_coat(b, J, 0.285, (0.165, 0.235), (0.150, 0.185), (0.142, 0.188), COAT, sit=sit, hem_cap=COAT_IN if (sit or leap) else None)
    for side in 'RL':
        shin(b, J, side, (0.076 * k, 0.064 * k), TROUSER, SHOE)
        arm(b, J, side, (0.062 * k, 0.056 * k, 0.046 * k), COAT, GLOVE)
    ids = head(b, J, 1.0, HEAD1, FRONT3(SKIN, HAIR_GREY))
    if sit:
        crown(b, J, 1.0, ids, HAIR_GREY)  # bareheaded: his hat is the one in the air (pedHat)
        J['at']['hat'] = Vector(head_put(J, 1.0)(0.016, 0.186))
    else:
        J['at']['hat'] = Vector(felt_hat(b, J, 1.0))
    if not leap:
        scarf(b, rows, HAT)
    return rows


def build_man(name):
    pose = posed(name, {'StepA': dict(armR=((-9, 7), (-5, 6))), 'StepB': dict(armR=((9, 7), (13, 6))), 'Look': dict(armR=((-4, 7), (0, 6)))})
    J = skeleton(MAN, pose, sh_w=0.108)
    b = B()
    dress_man(b, J, name)
    leather = S('#5b3a22')
    if name == 'Down':
        settle(b, J)
        briefcase(b, (0.34, 0.045, 0.50), RY(-24) @ RX(-90), leather)  # where it fell
    elif name == 'Leap':
        away = J['dir']['handR']
        briefcase(b, J['at']['tipR'] - away * 0.03, frame(-away, J['Mp'] @ Vector((1, 0, 0))), leather, ends=False)  # flung up with the arm
        settle(b, J, LEAP_LIFT)
    else:
        briefcase(b, J['at']['tipR'], RY(math.degrees(math.atan2(-J['Mp'][2][0], J['Mp'][0][0]))), leather)
    NOTE.setdefault('hat', {})[name] = tup(J['at']['hat'])
    return b.obj('pedMan' + name, sharp=SHARP)


def dress_woman(b, J, name, hem_cap=False):
    """A woman in a long coat with a fur collar and a headscarf."""
    k, sit, leap = J['k'], name == 'Down', name == 'Leap'
    rows = long_coat(b, J, 0.270 if leap else 0.365, (0.170, 0.250), (0.125, 0.152), (0.124, 0.160), COAT, sit=sit, hem_cap=COAT_IN if (sit or leap or hem_cap) else None, drop=0.05, pad=0.062)
    collar(b, J, FUR, r0=(0.126, 0.140))
    for side in 'RL':
        shin(b, J, side, (0.054 * k, 0.044 * k), STOCKING, BOOT)
        arm(b, J, side, (0.054 * k, 0.049 * k, 0.040 * k), COAT, GLOVE)
    hk = 0.95
    ids = head(b, J, hk, [(0.0, 0.018, 0.086, 0.070), (0.19, 0.018, 0.104, 0.088)], FRONT1(SKIN, HAT))
    put = head_put(J, hk)
    dome(b, ids[-1], [put(0.058, 0.262, 0.044), put(-0.044, 0.250, 0.040), put(-0.044, 0.250, -0.040), put(0.058, 0.262, -0.044)], HAT)  # the scarf over her hair
    b.poly([b.verts[ids[0][2]], b.verts[ids[0][3]], put(-0.125, -0.075)], HAT_SHADE, J['Mh'] @ Vector((-1, 0.3, 0)))  # and its corner down her back
    return rows


def build_woman(name):
    pose = posed(name, {'StepA': dict(armL=((10, 8), (16, 7))), 'StepB': dict(armL=((-10, 8), (-6, 7))), 'Look': dict(armL=((6, 8), (14, 7))),
                        'Leap': dict(legR=(-8, 18, 26, 35), legL=(52, 17, 98, 20))})
    J = skeleton(WOMAN, pose, sh_w=0.100)
    b = B()
    dress_woman(b, J, name)
    cloth, strap = S('#a48a5c'), S('#3b2f28')  # string and brown paper
    if name == 'Down':
        settle(b, J)
        bag(b, (0.30, 0.062, -0.78), cloth, M=RY(24) @ RX(-90))  # beside her, on its side
    elif name == 'Leap':
        swing = (J['dir']['handL'] + Vector((0.0, -0.6, 0.0))).normalized()  # it swings out from her hand
        bag(b, J['at']['tipL'], cloth, M=Vector((0, -1, 0)).rotation_difference(swing).to_matrix())
        settle(b, J, LEAP_LIFT)
    else:
        bag(b, J['at']['tipL'], cloth, M=RY(math.degrees(math.atan2(-J['Mp'][2][0], J['Mp'][0][0]))), out=-0.035, straps=strap)
    return b.obj('pedWoman' + name, sharp=SHARP)


def dress_youth(b, J, name):
    """A youth in an anorak and baggy ski trousers, a knitted cap with a tassel."""
    k, leap = J['k'], name == 'Leap'
    jacket(b, J, (0.160, 0.215), (0.150, 0.195), (0.140, 0.200), COAT, hem_cap=COAT_IN if leap else None)
    for side in 'RL':
        leg(b, J, side, (0.090 * k, 0.070 * k, 0.054 * k), (SKI_TROUSER, SKI_TROUSER), BOOT)
        arm(b, J, side, (0.066 * k, 0.058 * k, 0.046 * k), COAT, HAT)
    ids = head(b, J, 1.0, HEAD1, FRONT3(SKIN, HAIR_FAIR))
    put = head_put(J, 1.0)
    tip = Vector(put(-0.050, 0.305, 0.030))
    b.fan(ids[-1], tuple(tip), HAT)  # the cap, pulled to a point that tips over
    ball = tip + J['Mh'] @ Vector((-0.045, -0.040, 0.020))
    tube(b, [tip, ball], [0.006, 0.030], 3, HAT_SHADE, end=HAT_SHADE)  # and its tassel


def build_youth(name):
    stand = name in ('StepA', 'StepB', 'Look')
    pose = posed(name, {'Leap': dict(armR=((0.10, -0.80, 0.60), (0.30, -0.78, 0.55)))})  # leaping, he keeps hold of his skis: they trail from his right hand
    J = skeleton(YOUTH, pose)
    wood, cane = S('#b98445'), S('#cfae62')
    b = B()
    if stand:  # the skis lie on his right shoulder, tips up behind, his hand on them in front
        along = (J['Mc'] @ Vector((-0.77, 0.635, 0.04))).normalized()
        rest = J['at']['shR'] + J['Mc'] @ Vector((0.0, 0.075, -0.03))
        hold = rest - along * 0.36
        reach(J, 'R', hold + J['Mc'] @ Vector((0.0, -0.045, 0.02)), (0.2, -1.0, 0.9), hand=J['Mc'] @ Vector((0.3, 1.0, -0.4)))
    dress_youth(b, J, name)
    if stand:
        tip = ski_pair(b, rest, along, J['Mc'] @ Vector((0.635, 0.77, 0.0)), wood, cane, part=0.43)
        NOTE['skisTop'] = max(NOTE.get('skisTop', 0.0), round(tip.y + 0.02, 3))
    elif name == 'Leap':
        ski_pair(b, J['at']['tipR'] + Vector((0.05, 0.0, 0.01)), (0.10, 0.86, 0.50), (1, 0, 0), wood, cane, part=0.40, poles=False)
        settle(b, J, LEAP_LIFT)
    else:
        settle(b, J)
        ski_pair(b, (0.30, 0.024, 0.52), (0.97, 0.0, 0.24), (0, 1, 0), wood, cane, part=0.40)  # in the snow beside him
    return b.obj('pedYouth' + name, sharp=SHARP)


def dress_boy(b, J, name):
    """A boy in a short jacket and a cap with ear flaps."""
    k, leap = J['k'], name == 'Leap'
    jacket(b, J, (0.170, 0.225), None, (0.150, 0.205), COAT, hem=0.06, hem_cap=COAT_IN if leap else None, drop=0.03)
    for side in 'RL':
        leg(b, J, side, (0.092 * k, 0.074 * k, 0.062 * k), (SKI_TROUSER, SKI_TROUSER), BOOT)
        arm(b, J, side, (0.070 * k, 0.062 * k, 0.052 * k), COAT, HAT)
    hk = 0.87
    flaps = lambda r, c: HAT_SHADE if (r == 1 and c == 5) else HAT if (r == 1 or c in (1, 2, 3)) else SKIN
    ids = head(b, J, hk, [(0.0, 0.016, 0.082, 0.066), (0.128, 0.020, 0.108, 0.094), (0.186, 0.018, 0.108, 0.092)], flaps, nose=None if leap else SKIN, nose_y=(0.060, 0.112))
    if leap:
        b.cap(ids[-1], HAT, flip=True)
    else:
        b.fan(ids[-1], head_put(J, hk)(0.004, 0.262), HAT)


def build_boy(name):
    pull = name in ('StepA', 'StepB', 'Look')
    tweaks = {'all': {}}
    if pull:  # his right hand is behind him, on the sled's string
        tweaks['all'] = dict(armR=((-28, 9), (-36, 6)))
        tweaks['StepA'] = dict(root=(7, 0, 0))
        tweaks['StepB'] = dict(root=(7, 0, 0))
    J = skeleton(BOY, posed(name, tweaks), **BOY_PROP)
    b = B()
    dress_boy(b, J, name)
    if name == 'Leap':
        settle(b, J, LEAP_LIFT)
    elif name == 'Down':
        settle(b, J)
    NOTE.setdefault('string', {})[name] = tup(J['at']['tipR'])
    return b.obj('pedBoy' + name, sharp=SHARP)


def build_sled():
    """A child's wooden sled: two boards on edge with their fronts cut to a horn, slats across, a bar between
    the horns that the string is tied to. +x the way it is pulled, the origin on the snow under its middle."""
    b = B()
    board, deck = S('#8c2a2a'), WOOD
    for s in (1, -1):
        z = s * 0.135
        side = [(-0.44, 0.0, z), (0.26, 0.0, z), (0.455, 0.20, z), (0.40, 0.20, z), (0.30, 0.155, z), (-0.44, 0.155, z)]
        flat(b, side, board, (0, 0, s), gap=0.014)
    b.poly([(-0.43, 0.158, -0.155), (0.30, 0.158, -0.155), (0.30, 0.158, 0.155), (-0.43, 0.158, 0.155)], deck, (0, 1, 0))
    b.poly([(-0.43, 0.158, -0.155), (-0.43, 0.158, 0.155), (-0.43, 0.10, 0.135), (-0.43, 0.10, -0.135)], deck, (-1, 0, 0))
    tube(b, [(0.425, 0.185, -0.15), (0.425, 0.185, 0.15)], 0.016, 3, deck, ref=(1, 0, 0), start=deck, end=deck)
    NOTE['sledTie'] = [0.425, 0.185, 0.0]
    return b.obj('sledSmall', sharp=40)


def build_hat():
    """The man's felt hat alone, for the one that flies: the origin in the middle of its opening."""
    b = B()
    brim = [(0.162, -0.024, 0.085), (0.006, -0.012, 0.152), (-0.150, -0.006, 0.085), (-0.150, -0.006, -0.085), (0.006, -0.012, -0.152), (0.162, -0.024, -0.085)]
    flat(b, brim, HAT, (0, 1, 0), back=HAT_SHADE, gap=0.004)  # as the brim on his head, and its underside
    rows = [[(0.108, -0.004, 0.0), (-0.092, 0.0, 0.090), (-0.092, 0.0, -0.090)],  # the crown: pinched in front, full behind
            [(0.086, 0.108, 0.0), (-0.078, 0.116, 0.064), (-0.078, 0.116, -0.064)]]
    ids = b.grid(rows, HAT, closed=True)
    b.cap(ids[-1], HAT, flip=True)
    return b.obj('pedHat', sharp=SHARP)


# ---------- the kicksled and its rider ----------

def build_kick(name):
    """A woman on a kicksled: both feet on the runners, or pushing off with her right leg. The kicksled is part
    of her, a bag on its seat."""
    push = name == 'kickRiderPush'
    out = math.degrees(math.asin((RUN_Z - PROP['hip_w'] * WOMAN) / ((PROP['thigh'] + PROP['shin']) * WOMAN)))
    if push:
        pose = dict(root=(16, 0, 0), spine=(7, 0, 0), head=(-17, 0, 0), legL=(41, out, 35), legR=(-6, 3, 10, 10), fit='R', step=-RUN_TOP,
                    at=(-0.10, 0.0), armR=((30, 5), (60, 0)), armL=((30, 5), (60, 0)))
    else:
        pose = dict(root=(11, 0, 0), spine=(13, 0, 0), head=(-18, 0, 0), legR=(19, out, 36), legL=(19, out, 36), floor=RUN_TOP,
                    at=(-0.04, 0.0), armR=((30, 5), (60, 0)), armL=((30, 5), (60, 0)))
    J = skeleton(WOMAN, pose, sh_w=0.100)
    for side, s in SIDES:
        reach(J, side, (0.215, HANDLE_Y + 0.035, s * 0.19), (-0.3, -1.0, s * 0.7), hand=(0.75, -0.66, 0.0))
    b = B()
    dress_woman(b, J, name, hem_cap=True)  # she leans, and is passed from behind: the hem is closed
    kicksled(b, seat_bottom=False)
    bag, tie = S('#7a5a3c'), S('#3b2f28')
    b.stack([(0.55, SEAT_Y, 0.0, 0.20, 0.17), (0.55, SEAT_Y + 0.24, 0.0, 0.16, 0.12)], 4, bag, phase=math.pi / 4, top=tie)  # a bag on the seat
    NOTE.setdefault('kick', {})[name] = round(max(v[1] for v in b.verts), 3)
    return b.obj(name, sharp=SHARP)


def build_kicksled():
    """The kicksled alone, tipped on its right side in the snow."""
    b = B()
    kicksled(b)
    tip = lambda p: vgpm.rotated(p, 'x', 84.0, about=(0.0, 0.0, RUN_Z))
    b.verts = [tip(v) for v in b.verts]
    settle(b)
    return b.obj('kicksled', sharp=SHARP)


# ---------- the constable ----------

CONSTABLE = 1.795
POLICE = S('#14161c', 'wool')
POLICE_SHADE = S('#1d2029', 'wool')
BRIGHT = S('#d8cfa6')
WHITE = S('#f0eee8')
LEATHER_BLACK = S('#0c0c0e')
ASTRAKHAN = S('#19191d', 'wool')
STAND_DECK = 0.30
# his signs: which shoulder (0 the right, 1 the left) and the arm's turn there, degrees about x, y, z as three.js turns (order XYZ)
SIGNS = {'pointLeft': (1, (88.0, 0.0, 0.0)), 'pointRight': (0, (-88.0, 0.0, 0.0)), 'stop': (0, (0.0, 90.0, 172.0)), 'ahead': (0, (0.0, 0.0, 80.0))}


def build_constable():
    """A constable of the Oslo police on point duty: a long black greatcoat with two rows of bright buttons, a
    belt, the black winter cap of curled fur with its badge. He has no arms: constableArm goes on each shoulder."""
    pose = dict(legR=(0, 3.5, 1), legL=(0, 3.5, 1), armR=((0, 6), (0, 4)), armL=((0, 6), (0, 4)))
    J = skeleton(CONSTABLE, pose)
    k, at = J['k'], J['at']
    b = B()
    rows = long_coat(b, J, 0.345, (0.185, 0.250), (0.156, 0.180), (0.156, 0.208), POLICE, belt=LEATHER_BLACK, chest=(0.170, 0.205), pad=0.07)
    collar(b, J, POLICE_SHADE, r0=(0.125, 0.140), r1=(0.100, 0.100), h=0.05)
    for side in 'RL':
        shin(b, J, side, (0.080 * k, 0.072 * k), LEATHER_BLACK, LEATHER_BLACK, n=4)
    ids = head(b, J, 1.0, HEAD2, FRONT3(SKIN, HAIR))
    put, Mh = head_put(J, 1.0), J['Mh']
    cap = [ring6(put(0.018, 0.168), Mh, 0.113, 0.097), ring6(put(0.014, 0.250), Mh, 0.121, 0.105), ring6(put(0.008, 0.328), Mh, 0.098, 0.084)]
    cids = b.grid(cap, ASTRAKHAN, closed=True)
    b.cap(cids[-1], ASTRAKHAN, flip=True)
    p, n = front(cap, 0, 0.55, 0.0)
    button(b, p, n, Mh @ Vector((0, 0, 1)), Mh @ Vector((0, 1, 0)), 0.021, S('#d9b441'))  # the badge
    buttons(b, rows, 3, (0.10, 0.50, 0.90), (0.50, 0.66), 0.014, BRIGHT)
    buttons(b, rows, 2, (0.30, 0.80), (0.42, 0.48), 0.014, BRIGHT)
    p, n = front(rows, 1, 0.5, 0.0)
    button(b, p, n, J['Mc'] @ Vector((0, 0, 1)), Vector((0, 1, 0)), 0.024, BRIGHT)  # the buckle
    NOTE['constable'] = {'shoulders': [tup(at['shR'] + Vector((0, 0, 0.012))), tup(at['shL'] - Vector((0, 0, 0.012)))], 'top': round(max(v[1] for v in b.verts), 3)}
    return b.obj('constable', sharp=SHARP)


def arm_part(b, sleeve, cuff, hand, bend=0.0, fold=0.0, k=1.0, wide=1.0):
    """An arm as a part of its own, hanging from the origin at the shoulder, its hand flat (thin from side to
    side, so the palm looks at the body): a sleeve, a cuff or the top of a glove, a hand with a thumb. `bend`:
    how far the elbow is bent forward, degrees. Returns the middle of the hand and its fingertips."""
    U, F, H = 0.305 * k, 0.270 * k, 0.185 * k
    e = Vector((0.0, -U, 0.0))
    fo = D(bend, 0, 1)
    w, tipp = e + fo * F, e + fo * (F + H)
    side = Vector((0, 0, 1))

    def ring(c, t, hx, hz):
        u = side.cross(t).normalized()  # forward of the limb
        return [tuple(c + u * (sx * hx) + side * (sz * hz)) for sx, sz in ((1, 1), (-1, 1), (-1, -1), (1, -1))]

    down = Vector((0, -1, 0))
    mid = (down + fo).normalized()
    rows = [ring(Vector((0, 0, 0)), down, 0.062 * k, 0.060 * k * wide), ring(e, mid, 0.054 * k / max(mid.dot(down), 0.8), 0.052 * k),
            ring(e + fo * (F * 0.50), fo, 0.060 * k, 0.058 * k), ring(w, fo, 0.040 * k, 0.034 * k),
            ring(tipp, fo, 0.034 * k, 0.014 * k)]
    mats = [sleeve, sleeve, cuff, hand]
    ids = b.grid(rows, lambda r, c: mats[r], closed=True, flip=True)
    b.fan(ids[0], (0.0, 0.05 * k, 0.0), sleeve)
    b.cap(ids[-1], hand)
    u = side.cross(fo).normalized()
    flat(b, [w + u * 0.036 * k + fo * 0.02, w + u * 0.075 * k + fo * 0.075 * k, w + u * 0.034 * k + fo * 0.10 * k], hand, (0, 0, 1), gap=0.006)  # the thumb
    return w + fo * (H * 0.5), tipp


def build_constable_arm():
    b = B()
    hand, tip = arm_part(b, POLICE, WHITE, WHITE, bend=5.0)
    NOTE['constableArm'] = {'hand': tup(hand), 'tip': tup(tip), 'length': round(-tip.y, 3)}
    return b.obj('constableArm', sharp=SHARP)


def build_constable_salute():
    """His right arm at the salute, to put on the right shoulder as it is, in place of constableArm: the upper
    arm out to the side, the forearm folded up, the flat hand at the edge of the cap."""
    b = B()
    k = 1.0
    sh = Vector(NOTE['constable']['shoulders'][0])
    cap = Vector((0.085, CONSTABLE * PROP['neck'] + 0.205, 0.118))  # the right edge of the cap, over the eye
    U, F, H = 0.305, 0.270, 0.185
    d = cap - sh
    dist = min(d.length - H * 0.55, (U + F) * 0.99)
    dn = d.normalized()
    x = (U * U - F * F + dist * dist) / (2 * dist)
    pole = Vector((-0.25, -0.35, 1.0))
    pole = (pole - dn * pole.dot(dn)).normalized()
    elbow = dn * x + pole * math.sqrt(max(U * U - x * x, 0.0))
    wrist = dn * dist
    tip = wrist + (d - wrist).normalized() * H
    tube(b, [(0, 0, 0), elbow, elbow.lerp(wrist, 0.5)], [0.066, 0.058, 0.060], 4, POLICE, ref=(0, 0, 1), phase=math.pi / 4)
    b.fan([b.vert(q) for q in ((0.05, 0.012, 0.05), (-0.05, 0.012, 0.05), (-0.05, 0.012, -0.05), (0.05, 0.012, -0.05))], (0.0, 0.05, 0.0), POLICE)
    tube(b, [elbow.lerp(wrist, 0.5), wrist], [0.060, 0.040], 4, WHITE, ref=(0, 0, 1), phase=math.pi / 4)
    fo = (tip - wrist).normalized()
    flat = Vector((0.2, 1.0, 0.1))
    flat = (flat - fo * flat.dot(fo)).normalized()  # the way the back of the hand looks: up
    slab(b, [wrist, tip], [flat, flat], [0.040, 0.032], [0.022, 0.014], WHITE)
    NOTE['constableSalute'] = {'tip': tup(sh + tip)}
    return b.obj('constableArmSalute', sharp=SHARP)


def build_constable_stand():
    """His stand at the crossing: a round wooden tub, painted in black and white panels, its rim a rail round his
    boots. The floor he stands on is STAND_DECK up."""
    b = B()
    n, r = 8, 0.60
    white, black, deck = S('#e9e6dc'), S('#17171a'), S('#8a7a62')
    ring = lambda rr, y: [(rr * math.cos(2 * math.pi * j / n + math.pi / n), y, rr * math.sin(2 * math.pi * j / n + math.pi / n)) for j in range(n)]
    b.grid([ring(r, 0.0), ring(r, 0.50)], lambda rr, c: white if c % 2 else black, closed=True)
    b.grid([ring(r, 0.50), ring(r - 0.07, STAND_DECK)], S('#b9b4a6'), closed=True)
    ids = [b.vert(q) for q in ring(r - 0.07, STAND_DECK)]
    b.cap(ids, deck, flip=True)
    return b.obj('constableStand', sharp=40)


# ---------- the King's Guard ----------

GUARD = 1.80
GUARD_COAT = S('#1b2132', 'wool')
GUARD_HAT = S('#141418', 'wool')
RIFLE_WOOD, RIFLE_STEEL = S('#5f3d24'), S('#34383f')


def guard_hat(b, J):
    """The Guard's round black hat, its brim narrow, a plume of black horsehair falling from its right side."""
    put, Mh = head_put(J, 1.0), J['Mh']
    yb = 0.186
    rows = [ring6(put(0.020, yb - 0.002), Mh, 0.150, 0.130, fw=0.58, dy=[-0.012, -0.008, -0.004, -0.004, -0.008, -0.012]),
            ring6(put(0.016, yb), Mh, 0.111, 0.094),
            ring6(put(0.010, yb + 0.105), Mh, 0.094, 0.078)]
    ids = b.grid(rows, GUARD_HAT, closed=True)
    b.cap(ids[-1], GUARD_HAT, flip=True)
    tube(b, [put(0.015, yb + 0.125, 0.085), put(-0.015, yb + 0.0, 0.165)], [0.040, 0.050], 3, S('#0d0d10'), ref=(1, 0, 0),
         start=S('#0d0d10'), tip=put(-0.035, yb - 0.13, 0.150))


def rifle(b, butt, along, up):
    """A rifle as two lengths: the stock and the barrel."""
    butt, along = Vector(butt), Vector(along).normalized()
    tube(b, [butt, butt + along * 0.62, butt + along * 1.10], [0.040, 0.026, 0.013], 3, [RIFLE_WOOD, RIFLE_STEEL], ref=up)
    return butt + along * 1.10


def build_guard(name):
    """A soldier of the King's Guard in his winter greatcoat, a rifle at his left shoulder. `guardsman` stands
    at his post; StepA and StepB march; Leap and Down as the walkers, the rifle let go."""
    post = name == ''
    if post:
        pose = dict(legR=(0, 2, 1), legL=(0, 2, 1), armR=((0, 5), (2, 3)), armL=((0, 6), (60, 0)))
    else:
        pose = posed(name, {'StepA': dict(spine=(0, 0, -4), root=(1, 0, 0), legL=(-9, 2, 30), armR=((-24, 5), (-18, 3)), armL=((0, 6), (60, 0))),
                            'StepB': dict(spine=(0, 0, 4), root=(1, 0, 0), legR=(-9, 2, 30), armR=((30, 5), (42, 2)), armL=((0, 6), (60, 0)))})
    J = skeleton(GUARD, pose)
    k, at, Mc = J['k'], J['at'], J['Mc']
    sit, leap = name == 'Down', name == 'Leap'
    carry = not (sit or leap)
    if carry:  # the butt in his left hand in front of the hip, the barrel back over the shoulder
        along = (Mc @ Vector((-0.58, 0.81, 0.0))).normalized()
        butt = at['shL'] + Mc @ Vector((0.055, 0.05, -0.02)) - along * 0.47
        reach(J, 'L', butt + along * 0.05 + Mc @ Vector((0.0, 0.0, 0.035)), (-0.3, -0.4, -1.0), hand=along * -1 + Mc @ Vector((0.6, 0.0, 0.0)))
    b = B()
    rows = long_coat(b, J, 0.300, (0.185, 0.265), (0.145, 0.172), (0.142, 0.205), GUARD_COAT, sit=sit, belt=LEATHER_BLACK,
                     hem_cap=S('#10131d') if (sit or leap) else None, drop=0.03)
    for side in 'RL':
        shin(b, J, side, (0.074 * k, 0.064 * k), GUARD_COAT, LEATHER_BLACK)
        arm(b, J, side, (0.066 * k, 0.058 * k, 0.046 * k), GUARD_COAT, WHITE)
    ids = head(b, J, 1.0, HEAD1, FRONT3(SKIN, HAIR))
    guard_hat(b, J)
    own = max(v[1] for v in b.verts)  # his own top, without the rifle
    if carry:
        buttons(b, rows, len(rows) - 2, (0.25, 0.60, 0.92), (0.44, 0.58), 0.017, BRIGHT, tri=True)
        top = rifle(b, butt, along, Mc @ Vector((1, 0, 0)))
        NOTE['rifleTop'] = max(NOTE.get('rifleTop', 0.0), round(top.y, 3))
    elif leap:
        rifle(b, at['tipL'] - Vector((0.08, 0.17, -0.42)), (0.16, 0.36, -0.92), (0, 1, 0))  # still in his left hand, out to the side
        own += settle(b, J, LEAP_LIFT)
    else:
        own += settle(b, J)
        rifle(b, (-0.25, 0.04, -0.50), (0.98, 0.0, 0.16), (0, 1, 0))
    NOTE.setdefault('guardOwn', {})[name or 'post'] = round(own, 3)
    NOTE.setdefault('guard', {})[name or 'post'] = round(max(v[1] for v in b.verts), 3)
    return b.obj('guardsman' + name, sharp=SHARP)


# ---------- the digger ----------

DIGGER = 1.74


def build_digger(up):
    """A man digging out a snowed-in car: bent over his shovel, a load of snow on it; or straightened, the shovel
    stood beside him, looking round at what is coming."""
    canvas, mitt, rubber = S('#3a3630', 'wool'), S('#6e5a44'), S('#1d1d20')
    if up:
        pose = dict(root=(0, 0, 0), spine=(3, 0, -16), head=(-2, 0, -42), legR=(2, 5, 2), legL=(4, 6, 6), fit='L',
                    armR=((10, 12), (40, 0)), armL=((4, 9), (16, 4)))
    else:
        pose = dict(root=(0, 0, 0), spine=(50, 0, 0), head=(-26, 0, 0), legR=(34, 5, 44), legL=(-2, 6, 30), fit='L',
                    armR=((30, 10), (60, 0)), armL=((30, 10), (60, 0)))
    J = skeleton(DIGGER, pose)
    k, at = J['k'], J['at']
    if up:
        grip, foot = Vector((0.20, 1.12, 0.36)), Vector((0.27, 0.02, 0.40))
        reach(J, 'R', grip + Vector((-0.03, 0.03, -0.01)), (-0.4, -0.5, 1.0), hand=(0.45, -0.85, 0.2))
        shaft = (foot - grip).normalized()
    else:
        reach(J, 'L', (0.30, 0.98, -0.04), (-0.2, 0.2, -1.0), hand=(0.6, -0.75, 0.25))
        reach(J, 'R', (0.56, 0.60, 0.06), (0.0, 0.3, 1.0), hand=(0.45, -0.85, -0.25))
        shaft = (at['tipR'] - at['tipL']).normalized()
        grip = at['tipL'] - shaft * 0.07
    b = B()
    jacket(b, J, (0.162, 0.212), (0.150, 0.190), (0.142, 0.202), COAT, hem_cap=COAT_IN if not up else None)
    for side in 'RL':
        leg(b, J, side, (0.086 * k, 0.068 * k, 0.062 * k), (canvas, rubber), rubber)
        arm(b, J, side, (0.066 * k, 0.058 * k, 0.047 * k), COAT, mitt)
    ids = head(b, J, 1.0, HEAD1, FRONT3(SKIN, HAIR_GREY))
    put, Mh = head_put(J, 1.0), J['Mh']
    yb = 0.180  # a flat cloth cap, its crown pulled forward over a short peak
    cap = [ring6(put(0.020, yb), Mh, 0.108, 0.091), ring6(put(0.038, yb + 0.048), Mh, 0.128, 0.102, dy=[-0.016, 0.0, 0.006, 0.006, 0.0, -0.016])]
    cids = b.grid(cap, HAT, closed=True)
    b.cap(cids[-1], HAT, flip=True)
    peak = [put(0.105, yb + 0.008, -0.060), put(0.175, yb - 0.010, -0.038), put(0.175, yb - 0.010, 0.038), put(0.105, yb + 0.008, 0.060)]
    if up:
        flat(b, peak, HAT_SHADE, Mh @ Vector((0, 1, 0)))
    else:  # bent over, nobody sees under it
        b.poly(peak, HAT_SHADE, Mh @ Vector((0, 1, 0)))
    # the shovel: an ash shaft, a broad blade
    length = 1.08 if not up else (Vector((0.27, 0.02, 0.40)) - grip).length - 0.31
    end = grip + shaft * length
    tube(b, [grip, end], 0.019, 3, S('#a98654'))
    side = Vector((0, 0, 1)) if not up else Vector((0.30, 0, 0.95))  # stood beside him, its face to the front
    lie = (shaft + (Vector((0.5, 0.35, 0)) if not up else Vector((0.0, 0.0, 0.0)))).normalized()
    blade = [end - side * 0.13, end + side * 0.13, end + side * 0.15 + lie * 0.30, end - side * 0.15 + lie * 0.30]
    nrm = (blade[1] - blade[0]).cross(blade[3] - blade[0]).normalized()
    if (nrm.y if not up else nrm.x) < 0:
        nrm = -nrm
    flat(b, blade, S('#7d838b'), nrm, gap=0.004)
    if not up:  # the load of snow on it
        peak = (blade[0] + blade[1] + blade[2] + blade[3]) / 4 + nrm * 0.10
        vids = [b.vert(tuple(q + nrm * 0.004)) for q in blade]
        b.cone(vids, tuple(peak), S(dk.SNOW, 'snow'), tuple(nrm))
    NOTE.setdefault('digger', {})['up' if up else 'bent'] = round(max(v[1] for v in b.verts), 3)
    return b.obj('diggerUp' if up else 'digger', sharp=SHARP)


# ---------- the chauffeur ----------

CHAUFFEUR = 1.782
DOOR_ARM = (0.0, 0.0, 60.0)  # his right arm turned out to the door's edge: degrees about x, y, z, as three.js turns (order XYZ)
DOOR_PLACE = ((-1.36, 0.0, 1.97), 45.0)  # where he stands for it in the limousine's frame, and how far he is turned to his left
LIVERY, LIVERY_COLLAR, LIVERY_GLOVE = S('#1d2028', 'wool'), S('#30343f', 'wool'), S('#3a2c20')  # as limoDriver in drive_cars.py


def build_chauffeur():
    """The chauffeur standing, dressed as limoDriver: the dark tunic with two rows of buttons, breeches, high
    boots, the peaked cap. His left arm is at his side; his right is chauffeurArm."""
    pose = dict(legR=(0, 3, 1), legL=(0, 3, 1), armR=((0, 6), (0, 4)), armL=((-2, 7), (6, 4)))
    J = skeleton(CHAUFFEUR, pose)
    k, at = J['k'], J['at']
    b = B()
    rows = jacket(b, J, (0.160, 0.215), (0.142, 0.178), (0.142, 0.205), LIVERY, hem=0.105, hem_cap=S('#12141a'), belt=LEATHER_BLACK)
    collar(b, J, LIVERY_COLLAR, r0=(0.122, 0.136), r1=(0.098, 0.098), h=0.048)
    for side in 'RL':
        leg(b, J, side, (0.094 * k, 0.072 * k, 0.066 * k), (LIVERY, LEATHER_BLACK), LEATHER_BLACK, n=4, flare=(0.42, 0.118 * k))
    arm(b, J, 'L', (0.064 * k, 0.056 * k, 0.046 * k), LIVERY, LIVERY_GLOVE, n=4)
    ids = head(b, J, 1.0, HEAD2, FRONT3(SKIN, S('#4d463f')))
    put, Mh = head_put(J, 1.0), J['Mh']
    yb = 0.172  # the peaked cap: a band, a wide flat crown, a black shining peak (drive_cars.chauffeur_cap)
    cap = [ring6(put(0.020, yb), Mh, 0.110, 0.096), ring6(put(0.014, yb + 0.100), Mh, 0.132, 0.116, dy=[0.012, 0.0, -0.010, -0.010, 0.0, 0.012])]
    cids = b.grid(cap, S('#1b1d24', 'wool'), closed=True)
    b.cap(cids[-1], S('#1b1d24', 'wool'), flip=True)
    flat(b, [put(0.108, yb + 0.012, -0.072), put(0.200, yb - 0.022, -0.048), put(0.200, yb - 0.022, 0.048), put(0.108, yb + 0.012, 0.072)], S('#0a0a0c', 'gloss'), Mh @ Vector((0, 1, 0)))
    buttons(b, rows, 2, (0.10, 0.44, 0.78), (0.44, 0.62), 0.013, BRIGHT)
    buttons(b, rows, 0, (0.70,), (0.42, 0.42), 0.013, BRIGHT)
    NOTE['chauffeur'] = {'shoulder': tup(at['shR'] + Vector((0, 0, 0.010))), 'top': round(max(v[1] for v in b.verts), 3)}
    return b.obj('chauffeur', sharp=SHARP)


def build_chauffeur_arm():
    b = B()
    hand, tip = arm_part(b, LIVERY, LIVERY_GLOVE, LIVERY_GLOVE, bend=12.0, k=0.985)
    NOTE['chauffeurArm'] = {'hand': tup(hand), 'tip': tup(tip), 'length': round(tip.length, 3)}
    return b.obj('chauffeurArm', sharp=SHARP)


# ---------- everything ----------

def people_meta(parts):
    box = lambda name: [tup(b2) for b2 in bounds(parts[name])]
    top = lambda name: round(bounds(parts[name])[1][1], 3)
    walkers = {}
    for name, radius in (('pedMan', 0.28), ('pedWoman', 0.27), ('pedYouth', 0.30), ('pedBoy', 0.22)):
        walkers[name] = {'height': round(max(top(name + p) for p in ('StepA', 'StepB', 'Look')), 2), 'radius': radius,
                         'poses': {p: name + p for p in POSES}, 'tops': {p: top(name + p) for p in POSES}}
    walkers['pedMan']['hat'] = {'part': 'pedHat', 'at': NOTE['hat'], 'bare': 'Down'}  # where pedHat's origin is on his head; in ...Down he has lost it
    walkers['pedYouth']['height'] = 1.76
    walkers['pedYouth']['skis'] = NOTE['skisTop']
    walkers['pedBoy']['string'] = {'hand': NOTE['string'], 'sled': 'sledSmall'}  # his right hand in each pose
    c, ca, cs = NOTE['constable'], NOTE['constableArm'], NOTE['constableSalute']
    return {
        'frame': 'x the way a person faces, y up, z to the right; the origin on the ground between the feet',
        'poses': list(POSES),
        'leap': {'lift': LEAP_LIFT, 'side': 'left', 'to': [0, 0, -1]},  # a ...Leap is in the air, leaning, jumping to his left (-z): turn it or mirror it to where he jumps, do not lift or tip it
        'down': {'seat': [DOWN['at'][0], 0.0, DOWN['at'][1]]},  # a ...Down sits here, its legs out along +x: do not tip it
        'walkers': walkers,
        'sled': {'part': 'sledSmall', 'length': 0.9, 'tie': NOTE['sledTie'], 'behind': 1.25},  # its origin this far behind the boy's; the string from his hand to `tie`
        'hat': {'part': 'pedHat', 'across': 0.33},
        'kick': {'parts': {'ride': 'kickRider', 'push': 'kickRiderPush', 'leap': 'pedWomanLeap', 'down': 'pedWomanDown', 'sled': 'kicksled'},
                 'height': 1.65, 'tops': NOTE['kick'], 'radius': 0.30, 'length': 1.9, 'from': -0.85, 'to': 1.05, 'runners': RUN_Z * 2, 'handle': HANDLE_Y},
        'constable': {'part': 'constable', 'height': 1.85, 'top': c['top'], 'radius': 0.30, 'shoulders': c['shoulders'],
                      'arm': {'part': 'constableArm', 'length': ca['length'], 'hand': ca['hand'], 'tip': ca['tip'],
                              'rest': 'hangs along -y, the elbow a little bent forward (+x); the hand is flat and thin in z',
                              'signs': {key: {'shoulder': sh, 'turn': list(t)} for key, (sh, t) in SIGNS.items()}},
                      'salute': {'part': 'constableArmSalute', 'shoulder': 0, 'tip': cs['tip']},  # in place of the right arm, unturned
                      'stand': {'part': 'constableStand', 'radius': 0.60, 'deck': STAND_DECK, 'top': 0.50}},
        'guard': {'parts': {'post': 'guardsman', 'StepA': 'guardsmanStepA', 'StepB': 'guardsmanStepB', 'Leap': 'guardsmanLeap', 'Down': 'guardsmanDown'},
                  'height': 1.85, 'own': NOTE['guardOwn'], 'tops': NOTE['guard'], 'rifle': NOTE['rifleTop'], 'radius': 0.28},  # own: without the rifle
        'digger': {'parts': {'bent': 'digger', 'up': 'diggerUp'}, 'height': NOTE['digger']['bent'], 'tops': NOTE['digger'], 'radius': 0.35,
                   'box': {'digger': box('digger'), 'diggerUp': box('diggerUp')}},
        'chauffeur': {'part': 'chauffeur', 'height': 1.80, 'top': NOTE['chauffeur']['top'], 'radius': 0.28, 'shoulder': NOTE['chauffeur']['shoulder'],
                      'arm': {'part': 'chauffeurArm', 'length': NOTE['chauffeurArm']['length'], 'hand': NOTE['chauffeurArm']['hand'], 'tip': NOTE['chauffeurArm']['tip'],
                              'rest': 'hangs along -y, the forearm 12 degrees forward (+x); the hand is flat and thin in z',
                              'door': list(DOOR_ARM)},  # the arm's turn out to the door's edge: degrees about x, y, z (three.js rotation, order XYZ)
                      'door': {'at': list(DOOR_PLACE[0]), 'turn': DOOR_PLACE[1]}},  # where he stands to hold limoDoor open, in the limousine's frame; turned this far to his left
        'tints': {'coats': COAT_TINTS, 'hats': HAT_TINTS},
    }


def bounds(obj):
    pts = [vgpm.b2g(v.co) for v in obj.data.vertices]
    return [min(p[a] for p in pts) for a in range(3)], [max(p[a] for p in pts) for a in range(3)]


def build():
    parts = {}
    for name, fn in (('pedMan', build_man), ('pedWoman', build_woman), ('pedYouth', build_youth), ('pedBoy', build_boy)):
        for pose in POSES:
            parts[name + pose] = fn(pose)
    parts['sledSmall'] = build_sled()
    parts['pedHat'] = build_hat()
    parts['kickRider'] = build_kick('kickRider')
    parts['kickRiderPush'] = build_kick('kickRiderPush')
    parts['kicksled'] = build_kicksled()
    parts['constable'] = build_constable()
    parts['constableArm'] = build_constable_arm()
    parts['constableArmSalute'] = build_constable_salute()
    parts['constableStand'] = build_constable_stand()
    for pose in ('', 'StepA', 'StepB', 'Leap', 'Down'):
        parts['guardsman' + pose] = build_guard(pose)
    parts['digger'] = build_digger(False)
    parts['diggerUp'] = build_digger(True)
    parts['chauffeur'] = build_chauffeur()
    parts['chauffeurArm'] = build_chauffeur_arm()
    dk.bake_all(parts)
    return parts, {'drivePeople': people_meta(parts)}


# ---------- check pictures ----------

T_GAME = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # a vector of the game's frame, in Blender's


def tilt_of(rx=0.0, ry=0.0, rz=0.0, turn=0.0):
    """Blender's quaternion for a part turned as three.js turns it (rotation x, y, z in that order of angles,
    degrees), standing on a figure that is itself turned `turn` round y."""
    m = RY(turn) @ RX(rx) @ RY(ry) @ RZ(rz)
    return (T_GAME @ m @ T_GAME.transposed()).to_quaternion()


def stand_constable(shown, parts, at=(0.0, 0.0, 0.0), turn=0.0, right=(0, 0, 0), left=(0, 0, 0), salute=False, stand=True):
    """The constable on his stand, an arm on each shoulder turned as the game would turn it."""
    meta = NOTE['constable']
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    base = STAND_DECK if stand else 0.0
    place = lambda p: (at[0] + p[0] * c + p[2] * s, at[1] + base + p[1], at[2] - p[0] * s + p[2] * c)
    out = [dk.put(shown, parts['constable'], place((0, 0, 0)), turn)]
    if stand:
        out.append(dk.put(shown, parts['constableStand'], at, turn))
    if salute:
        out.append(dk.put(shown, parts['constableArmSalute'], place(meta['shoulders'][0]), turn))
    else:
        out.append(dk.put(shown, parts['constableArm'], place(meta['shoulders'][0]), tilt=tilt_of(*right, turn=turn)))
    out.append(dk.put(shown, parts['constableArm'], place(meta['shoulders'][1]), tilt=tilt_of(*left, turn=turn)))
    return out


def stand_chauffeur(shown, parts, at=(0.0, 0.0, 0.0), turn=0.0, arm=(0, 0, 0)):
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    place = lambda p: (at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c)
    return [dk.put(shown, parts['chauffeur'], at, turn), dk.put(shown, parts['chauffeurArm'], place(NOTE['chauffeur']['shoulder']), tilt=tilt_of(*arm, turn=turn))]


def check_pictures(parts, folder):
    Pic = lambda file, objs, d, **kw: dk.shot(os.path.join(folder, file), objs, d, **kw)
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, **kw)
    shown = []
    tint = lambda i: dict(paint=COAT_TINTS[i % len(COAT_TINTS)], second=HAT_TINTS[i % len(HAT_TINTS)])

    def row(file, names, turn, gap=1.55, first=0, width=None, d=(0.0, 0.07, 1.0)):
        for i, name in enumerate(names):
            dk.put(shown, parts[name], (i * gap, 0.0, 0.0), turn, **tint(first + i))
        Pic(file, list(shown), d, width=width or 380 * len(names))
        dk.clear(shown)

    # every walker in every pose: from the front quarter, from the side, from the back quarter
    families = [(name, [name + p for p in POSES]) for name in WALKERS] + [('guardsman', ['guardsman' + p for p in ('', 'StepA', 'StepB', 'Leap', 'Down')])]
    for n, (name, names) in enumerate(families):
        gap = 2.3 if name == 'pedYouth' else 1.7
        row(f'people-{name}-front.png', names, -55.0, gap=gap, first=n)
        row(f'people-{name}-side.png', names, 0.0, gap=gap + 0.3, first=n)
        row(f'people-{name}-back.png', names, 125.0, gap=gap, first=n)
        row(f'people-{name}-ahead.png', names, -90.0, gap=gap, first=n)
    row('people-kick-front.png', ['kickRider', 'kickRiderPush', 'kicksled'], -55.0, gap=2.6, first=3, width=1500)
    row('people-kick-side.png', ['kickRider', 'kickRiderPush', 'kicksled'], 0.0, gap=2.6, first=3, width=1500)
    row('people-kick-back.png', ['kickRider', 'kickRiderPush', 'kicksled'], 125.0, gap=2.6, first=3, width=1500)
    row('people-digger-front.png', ['digger', 'diggerUp'], -55.0, gap=2.0, first=5, width=1100)
    row('people-digger-side.png', ['digger', 'diggerUp'], 0.0, gap=2.2, first=5, width=1100)
    row('people-digger-back.png', ['digger', 'diggerUp'], 125.0, gap=2.0, first=5, width=1100)
    row('people-small-front.png', ['sledSmall', 'pedHat', 'constableArm', 'constableArmSalute', 'chauffeurArm', 'constableStand'], -55.0, gap=1.3, width=1700, d=(0.0, 0.35, 1.0))
    row('people-small-side.png', ['sledSmall', 'pedHat', 'constableArm', 'constableArmSalute', 'chauffeurArm', 'constableStand'], 0.0, gap=1.3, width=1700)
    row('people-small-top.png', ['sledSmall', 'pedHat', 'kicksled', 'constableStand'], 0.0, gap=1.6, width=1500, d=(0.0, 1.0, 0.25))

    # the constable: at rest, pointing, stopping, waving through, saluting; and the chauffeur with his arm out for the door
    for file, turn in (('front', -55.0), ('side', 0.0), ('ahead', -90.0), ('back', 125.0)):
        objs = stand_constable(shown, parts, (0.0, 0.0, 0.0), turn)
        objs += stand_constable(shown, parts, (2.0, 0.0, 0.0), turn, left=SIGNS['pointLeft'][1])  # pointing the way with his left
        objs += stand_constable(shown, parts, (4.2, 0.0, 0.0), turn, right=SIGNS['stop'][1])  # stop: the arm straight up, the palm to the front
        objs += stand_constable(shown, parts, (6.4, 0.0, 0.0), turn, right=SIGNS['ahead'][1])  # waving the car through
        objs += stand_constable(shown, parts, (8.6, 0.0, 0.0), turn, salute=True)
        objs += stand_chauffeur(shown, parts, (10.8, 0.0, 0.0), turn)
        objs += stand_chauffeur(shown, parts, (12.6, 0.0, 0.0), turn, arm=DOOR_ARM)
        Pic(f'people-constable-{file}.png', objs, (0.0, 0.07, 1.0), width=2600)
        dk.clear(shown)

    # one of each kind, large: the faces, the hats
    kinds = ['pedManLook', 'pedWomanLook', 'pedYouthLook', 'pedBoyLook', 'guardsman', 'diggerUp']
    for file, turn in (('front', -62.0), ('back', 118.0)):
        for i, name in enumerate(kinds):
            dk.put(shown, parts[name], (i * 1.5, 0.0, 0.0), turn, **tint(i))
        objs = list(shown)
        objs += stand_constable(shown, parts, (len(kinds) * 1.5, 0.0, 0.0), turn, stand=False)
        objs += stand_chauffeur(shown, parts, (len(kinds) * 1.5 + 1.6, 0.0, 0.0), turn)
        Pic(f'people-kinds-{file}.png', objs, (0.0, 0.07, 1.0), width=2400)
        dk.clear(shown)

    # as small as they are at 30 m from the car (30 pixels to the metre on a screen 1080 high), and the same four times as large
    # `across`: a walker crossing in front of the car, who leaps on across (the Leap turned so that his jump goes along
    # his walk, as the game must turn it) and one knocked down; `along`: walking away along the kerb, seen from behind
    for n, (name, names) in enumerate(families):
        for view, turns in (('across', (0.0, 0.0, 0.0, -90.0, 35.0)), ('along', (90.0, 90.0, 90.0, 90.0, 125.0))):
            for i, part in enumerate(names):
                dk.put(shown, parts[part], (i * 2.2, 0.0, 0.0), turns[i], **tint(n + i))
            dk.ground(shown, size=30.0)
            people = shown[:-1]
            Pic(f'people-30m-{name}-{view}.png', people, (0.0, 0.04, 1.0), width=330, show=shown)
            Pic(f'people-30m-{name}-{view}-x4.png', people, (0.0, 0.04, 1.0), width=1320, show=shown)
            dk.clear(shown)

    # a street of the kit, the court's car at the kerb with its door open, and the people about it
    import drive_cars
    import drive_town
    cars = drive_cars.build()[0]
    town = drive_town.build()[0]
    drive_town.street(shown, town)
    car = (30.0, 0.0, 2.2)
    drive_cars.stand_limo(shown, cars, at=car, door=drive_cars.DOOR_OPEN)
    P_ = lambda name, x, z, turn, i=0: dk.put(shown, parts[name], (x, 0.0, z), turn, **tint(i))
    stand_chauffeur(shown, parts, (car[0] + DOOR_PLACE[0][0], 0.0, car[2] + DOOR_PLACE[0][2]), DOOR_PLACE[1], arm=DOOR_ARM)
    # on the pavement beside the car
    P_('pedManLook', 31.6, 6.6, 150.0, 0)
    P_('pedWomanLook', 32.5, 6.9, 165.0, 3)
    P_('pedBoyLook', 33.3, 6.4, 170.0, 1)
    P_('sledSmall', 34.4, 6.5, 170.0)
    P_('pedYouthStepA', 36.2, 7.2, 180.0, 4)
    P_('pedManStepA', 27.5, 7.0, 0.0, 5)
    P_('pedWomanStepB', 25.6, 7.4, 0.0, 2)
    P_('guardsman', 29.2, 7.9, 90.0)
    P_('pedManStepB', 39.5, 6.8, 180.0, 1)
    P_('pedWomanStepA', 41.0, 7.3, 180.0, 6)
    # ahead of it: two guardsmen crossing, a kicksled along the kerb, a man who leapt and one who sits, the constable at the crossing
    P_('guardsmanStepA', 37.0, 1.2, 90.0)
    P_('guardsmanStepB', 38.2, -0.4, 90.0)
    P_('kickRiderPush', 40.5, 4.2, 0.0, 3)
    P_('pedManLeap', 35.0, 4.6, 0.0, 0)
    P_('pedHat', 34.6, 2.0, 0.0, 0).location.z += 1.9
    P_('pedYouthDown', 33.5, 0.6, 20.0, 2)
    P_('pedBoyStepA', 43.0, 6.3, 0.0, 5)
    P_('sledSmall', 41.85, 6.3, 0.0)
    stand_constable(shown, parts, (44.5, 0.0, 0.3), 180.0, right=SIGNS['stop'][1])
    P_('digger', 47.5, -4.3, -60.0, 6)
    View('people-street-chase.png', (car[0] - 2.95 - 3.2, 1.35, car[2]), (car[0] + 6.0, 0.9, car[2]), show=shown)
    View('people-street-kerb.png', (car[0] + 3.4, 1.55, car[2] + 7.4), (car[0] - 0.2, 0.9, car[2] + 1.6), fov=38, show=shown)
    View('people-street-door.png', (car[0] + 1.6, 1.5, car[2] + 5.2), (car[0] - 1.2, 0.95, car[2] + 1.2), fov=30, show=shown)
    View('people-street-ahead.png', (car[0] + 1.0, 1.35, car[2] - 0.4), (car[0] + 12.0, 0.9, 1.5), fov=40, show=shown)
    View('people-street-above.png', (car[0] - 4.0, 9.0, car[2] + 12.0), (car[0] + 5.0, 0.6, car[2] + 1.0), fov=40, show=shown)
    View('people-street-far.png', (car[0] - 22.0, 1.35, 2.0), (car[0] + 10.0, 1.0, 3.0), show=shown)
    dk.clear(shown)
    for o in list(cars.values()) + list(town.values()):
        o.hide_render = True
