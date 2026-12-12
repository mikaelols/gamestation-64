# Oslo 1952 (vikersund-gp/SLALOM.md, section 7.6): what the alpine skier wore and skied on then, and what stood on the
# course. The same rules as the 1994 parts, and the same rig: a part here takes the place of the 1994 part of the
# same name without the "52" (head52 for head, ski52 for skiSL and skiGS, and so on). The arms are the 1994 ones: in
# a knitted sweater's sleeves they look the same.
#
#   head52, lens52    a knitted cap with a pompom, round goggles in leather
#   chest52, bib52    a knitted sweater with a band across the chest; the bib is a cloth square front and back
#   hips52, thigh52, shin52   wide gabardine trousers gathered into woollen socks
#   boot52            a low leather boot with laces
#   ski52             a wooden ski, 2.15 m, with a pointed tip and a cable binding
#   pole52            a bamboo pole, 1.35 m, with a wide basket
#   startHut52, rope52, spectator52
#
# For the feel pass (section 12): the course as a corridor of people between walls of forest.
#   crowd52a..d and crowd52aUp..dUp   the crowd along the ropes, arms down and arms up: drawn in the thousands
#   keeper52, keeper52Pole, keeperHead52   the gate keeper on the course; his head turns on its own
#   flagPole52, flagCloth52   the gate pole, 2.2 m, and its cloth as a part of its own so it can flutter
#   spruce52, spruce52Wall   tall dark spruce for the forest wall

import math
import os
import bpy
from mathutils import Vector
import vgpm
import body
import alpine_body as ab
import alpine_gear as gear
import alpine_venue as venue
from vgpm import Builder, Curve, Kit, ring, clamp, lerp, smoothstep, shade
from body import HC

BUDGET = {'hips52': 600, 'head52': 1300, 'lens52': 80, 'chest52': 1000, 'bib52': 160, 'thigh52': 500, 'shin52': 650, 'boot52': 600,
          'ski52': 600, 'pole52': 200, 'flagPole52': 30, 'startHut52': 800, 'rope52': 60, 'spectator52': 140,
          'crowd52a': 160, 'crowd52b': 160, 'crowd52c': 160, 'crowd52d': 160,
          'crowd52aUp': 160, 'crowd52bUp': 160, 'crowd52cUp': 160, 'crowd52dUp': 160,
          'keeper52': 190, 'keeper52Pole': 190, 'keeperHead52': 70, 'flagCloth52': 24, 'spruce52': 70, 'spruce52Wall': 20}

S = lambda colour: shade('solid', colour)
LEATHER = '#6b4326'
WOOD = '#b98445'
BAMBOO = '#cfae62'

STAND52 = 0.031  # the boot's sole over the ski's base: the ski itself and the toe iron's plate
POLE_LENGTH = 1.35
POLE_TIP = gear.GRIP_TOP - POLE_LENGTH


# ---------- the head ----------

SKULL = -0.012  # the cap lies this far inside where the 1994 helmet's shell would be


def on_cap(theta, y, grow=0.0):
    return body.on_helmet(theta, y, SKULL + grow)


def cap_rim(theta):
    """The cap's lower edge: over the forehead, down over the ears, lowest at the neck."""
    d = abs(math.degrees(math.atan2(math.sin(theta), math.cos(theta))))
    return lerp(lerp(0.092, 0.052, smoothstep(30, 95, d)), 0.02, smoothstep(100, 180, d))


def build_head(m):
    b = Builder()
    ab.build_face(b, m)
    n = 20
    thetas = [2 * math.pi * k / n for k in range(n)]
    level = 0.112
    rows = [[on_cap(t, cap_rim(t)) for t in thetas], [on_cap(t, lerp(level, cap_rim(t), 0.5)) for t in thetas]]
    rows += [[on_cap(t, y) for t in thetas] for y in (level, 0.137, 0.162, 0.184, 0.197)]
    ids = b.grid(rows, m['suit'], closed=True)
    b.fan(ids[-1], (HC, 0.2035, 0), m['suit'])
    # the turned-up edge, in the second colour
    edge = [[on_cap(t, cap_rim(t) + dy, g) for t in thetas] for dy, g in ((-0.006, 0.0), (-0.004, 0.008), (0.03, 0.008), (0.034, 0.001))]
    b.grid(edge, m['second'], closed=True)
    # a pompom
    top = (HC, 0.213, 0)
    pom = [(top[0] + 0.024 * math.cos(2 * math.pi * k / 6), top[1], 0.024 * math.sin(2 * math.pi * k / 6)) for k in range(6)]
    pid = [b.vert(p) for p in pom]
    b.fan(pid, (top[0], top[1] + 0.022, 0), m['second'])
    b.fan(pid, (top[0], top[1] - 0.022, 0), m['second'], flip=True)
    # the goggles' strap, round the cap
    span = math.radians(52)
    ns = 12
    around = [span + (2 * math.pi - 2 * span) * k / ns for k in range(ns + 1)]
    b.grid([[on_cap(t, y, g) for t in around] for y, g in ((0.052, 0.009), (0.054, 0.0115), (0.072, 0.0115), (0.074, 0.009))], S(LEATHER), closed=False)
    kit = Kit()
    kit.built(b, sharp=48, fix_normals=False)
    # two round cups of leather, and the bridge over the nose
    for side in (-1, 1):
        a, c = goggle(side)
        kit.bar(a, c, 0.027, S(LEATHER), n=8)
    kit.box((0.088, 0.056, -0.012), (0.098, 0.068, 0.012), S(LEATHER))
    return kit.done('head52')


def goggle(side):
    """One cup of the goggles: where it starts in the face and where its glass is."""
    axis = Vector(vgpm.rotated((1, 0, 0), 'y', -side * 20))
    base = Vector((0.078, 0.062, side * 0.036))
    return tuple(base), tuple(base + axis * 0.03)


def build_lens():
    b = Builder()
    for side in (-1, 1):
        a, c = goggle(side)
        axis = (Vector(c) - Vector(a)).normalized()
        u = axis.cross(Vector((0, 1, 0))).normalized()
        v = axis.cross(u)
        centre = Vector(c) + axis * 0.0012
        ids = [b.vert(tuple(centre + (u * math.cos(2 * math.pi * k / 8) + v * math.sin(2 * math.pi * k / 8)) * 0.0225)) for k in range(8)]
        b.face(ids, S('#3d4a32'))
    return b.to_object('lens52', sharp=60, fix_normals=False)


# ---------- the body ----------

def sweater_keys():
    keys = []
    for r in ab.CHEST_KEYS:
        if r['y'] < 0.40:
            g = 0.012 if r['y'] > 0.0 else 0.02  # loose, and a rolled hem
            keys.append(dict(r, f=r['f'] + g, b=r['b'] + g, o=r['o'] + g * 0.8))
    keys += [ring(0.413, f=0.068, b=0.074, o=0.082, cx=0.002, p=2.1), ring(0.425, f=0.066, b=0.070, o=0.072, cx=0.003),
             ring(0.447, f=0.062, b=0.065, o=0.066, cx=0.005)]  # a roll neck
    return keys


BAND52 = (0.25, 0.31)  # the band across the chest
BIB52 = [0.12, 0.16, 0.22, 0.25, 0.31, 0.33]


def build_chest(m):
    ys = [-0.02, 0.035, 0.105, 0.16, 0.22, BAND52[0], BAND52[1], 0.34, 0.36, 0.378, 0.393, 0.405, 0.415, 0.425, 0.447]

    def mat(c, y):
        if BAND52[0] < y < BAND52[1]:
            return m['second']
        return m['fold'] if y > 0.41 or y < 0.035 else m['suit']

    return ab.tube(sweater_keys(), 24, ys, mat, bottom=0.05, top=0, name='chest52')


def build_thigh(m):
    keys = [
        ring(-ab.THIGH, f=0.082, b=0.076, o=0.078, i=0.074, cx=0.004),  # the knee
        ring(-0.36, f=0.090, b=0.083, o=0.084, i=0.078, cx=0.005),
        ring(-0.25, f=0.101, b=0.094, o=0.093, i=0.084, cx=0.007),
        ring(-0.16, f=0.107, b=0.101, o=0.097, i=0.088, cx=0.007),
        ring(-0.08, f=0.108, b=0.105, o=0.097, i=0.090, cx=0.003),
        ring(0.0, f=0.102, b=0.105, o=0.088, i=0.090),  # the hip
    ]
    return ab.tube(keys, 12, 10, m['second'], bottom=0.07, top=0.09, phase=15, name='thigh52')


SOCK = -0.335  # on the shin: where the trousers are gathered into the sock


def build_shin(m):
    keys = [
        ring(-ab.SHIN, f=0.050, b=0.050, o=0.046, i=0.046),  # the ankle
        ring(-0.365, f=0.047, b=0.050, o=0.045, i=0.045),
        ring(SOCK - 0.004, f=0.049, b=0.052, o=0.047, i=0.047),
        ring(SOCK + 0.012, f=0.066, b=0.070, o=0.063, i=0.062),  # the trousers hang over the sock
        ring(-0.29, f=0.073, b=0.079, o=0.069, i=0.067),
        ring(-0.18, f=0.075, b=0.083, o=0.072, i=0.069),
        ring(-0.07, f=0.071, b=0.075, o=0.068, i=0.065),
        ring(0.0, f=0.066, b=0.064, o=0.064, i=0.061),  # the knee
    ]
    ys = [-ab.SHIN, -0.385, SOCK - 0.004, SOCK + 0.012, -0.29, -0.235, -0.18, -0.125, -0.07, -0.03, 0.0]
    mat = lambda c, y: m['sock'] if y < SOCK + 0.004 else m['second']
    return ab.tube(keys, 12, ys, mat, bottom=0.046, top=0.058, name='shin52')


def build_boot(m):
    """A low boot of brown leather with laces, on a leather sole with a square welt."""
    turn = lambda q: (q[1], q[0], -q[2])
    floor = 0.014
    shape = [
        (-0.105, 0.075, 0.030, 3.0), (-0.09, 0.112, 0.040, 2.8), (-0.05, 0.132, 0.046, 2.7), (0.0, 0.136, 0.047, 2.7),
        (0.04, 0.118, 0.047, 3.0), (0.08, 0.093, 0.047, 3.4), (0.12, 0.076, 0.048, 4.0), (0.155, 0.067, 0.047, 4.5),
        (0.18, 0.059, 0.042, 4.5), (0.192, 0.050, 0.034, 4.5),
    ]
    keys = [ring(x, f=(top - floor) / 2, o=w, cx=(top + floor) / 2, p=2.3, pb=pb) for x, top, w, pb in shape]
    b = Builder()
    ab.tube(keys, 12, 10, S(LEATHER), bottom=0.006, top=0.008, deform=turn, builder=b)
    sole = [ring(x, f=0.008, o=w, cx=0.008, p=8.0)
            for x, w in [(gear.SOLE_BACK, 0.036), (-0.08, 0.045), (0.04, 0.052), (0.15, 0.052), (gear.SOLE_FRONT, 0.044)]]
    ab.tube(sole, 8, [k['y'] for k in sole], S('#3a2616'), bottom=0, top=0, deform=turn, phase=22.5, builder=b)
    kit = Kit()
    kit.add(b.to_object('boot52', sharp=42))
    top = Curve([(x, t) for x, t, _, _ in shape])
    for x in (0.025, 0.055, 0.085, 0.115):
        kit.box((x - 0.004, top(x) - 0.006, -0.02), (x + 0.004, top(x) + 0.003, 0.02), S('#1d1712'))
    return kit.done('boot52')


# ---------- ski and pole ----------

class WoodSki(gear.Ski):
    def __init__(self):
        super().__init__(2.15, 0.090, 0.072, 0.080, rise=0.13, rise_length=0.34, back=0.92)
        self.thick = Curve([(self.tail, 0.010), (self.tail + 0.25, 0.017), (-0.22, 0.028), (0.30, 0.028),
                            (self.tip - 0.5, 0.016), (self.tip - 0.15, 0.010), (self.tip, 0.008)])
        self.widest = self.tip - 0.26

    def half_width(self, x):
        w = self.width(min(x, self.widest)) / 2
        s = clamp((x - self.widest) / (self.tip - self.widest))
        w *= 1 - 0.86 * s ** 1.5  # a long, pointed tip
        t = clamp((x - self.tail) / 0.03)
        w *= 0.85 + 0.15 * math.sin(t * math.pi / 2)
        return max(w, 0.006)

    def build(self, name):
        top, side, base, groove = S(WOOD), S('#8f6230'), S('#5d4020'), S('#9a6c36')
        b = Builder()
        xs = self.stations()
        rows = []
        for x in xs:
            h = self.half_width(x)
            y0 = self.base_y(x)
            y1 = y0 + self.thick(x)
            c = min(0.004, h * 0.4, (y1 - y0) * 0.4)
            hs = h * 0.3
            # the top is ridged: highest along the middle
            rows.append([(x, y0, -h), (x, y0, h), (x, y1 - c, h), (x, y1, h - c), (x, y1 + 0.003, hs), (x, y1 + 0.003, -hs), (x, y1, -(h - c)), (x, y1 - c, -h)])
        ids = b.grid(rows, lambda r, c: [base, side, side, top, groove, top, side, side][c], closed=True)
        b.cap(ids[0], side)
        b.cap(ids[-1], side, flip=True)
        kit = Kit()
        kit.built(b, sharp=38, fix_normals=False)
        # the knob at the tip
        tip_y = self.base_y(self.tip) + 0.004
        kit.box((self.tip - 0.012, tip_y - 0.008, -0.008), (self.tip + 0.014, tip_y + 0.012, 0.008), top)
        cable_binding(kit)
        return kit.done(name)


def cable_binding(kit):
    """A toe iron with a strap, and a cable from the lever in front, along both sides and round the heel."""
    iron, strap, spring = S('#8e949c'), S(LEATHER), S('#b9bec6')
    t = 0.028
    f = gear.SOLE_FRONT
    kit.box((f - 0.1, t, -0.05), (f + 0.012, STAND52, 0.05), iron)
    for side in (-1, 1):
        z0, z1 = sorted((side * 0.05, side * 0.054))
        kit.box((f - 0.085, t, z0), (f - 0.01, t + 0.04, z1), iron)
        kit.box((f - 0.06, t + 0.035, z0), (f - 0.04, STAND52 + 0.062, z1), strap)
        # the cable: lever, side hitch, heel
        pts = [(f + 0.09, t + 0.012, side * 0.012), (f - 0.02, t + 0.012, side * 0.058), (gear.SOLE_BACK + 0.07, t + 0.012, side * 0.058),
               (gear.SOLE_BACK - 0.012, STAND52 + 0.03, side * 0.04)]
        for a, c in zip(pts, pts[1:]):
            kit.bar(a, c, 0.0035, spring, n=3, caps=False)
    kit.box((f - 0.06, STAND52 + 0.058, -0.054), (f - 0.04, STAND52 + 0.064, 0.054), strap)
    kit.bar((gear.SOLE_BACK - 0.012, STAND52 + 0.03, -0.04), (gear.SOLE_BACK - 0.012, STAND52 + 0.03, 0.04), 0.007, spring, n=6)
    kit.box((f + 0.06, t, -0.014), (f + 0.11, t + 0.012, 0.014), iron)
    lever = kit.box((0.0, -0.004, -0.009), (0.09, 0.004, 0.009), iron)
    vgpm.transform(lever, lambda p: tuple(a + c for a, c in zip(vgpm.rotated(p, 'z', 14), (f + 0.09, t + 0.014, 0))))
    kit.box((gear.SOLE_BACK - 0.005, t, -0.036), (gear.SOLE_BACK + 0.07, t + 0.003, 0.036), iron)


def build_pole():
    b = Builder()
    bamboo, node, grip, iron = S(BAMBOO), S('#a8873f'), S(LEATHER), S('#8e949c')
    basket_y = POLE_TIP + 0.09
    levels, mats = [(0, basket_y - 0.05, 0, 0.008, 0.008)], []
    knots = [-0.95, -0.62, -0.3]
    for y in knots:
        levels += [(0, y - 0.008, 0, 0.0095, 0.0095), (0, y + 0.008, 0, 0.0105, 0.0105)]
        mats += [bamboo, node]
    levels.append((0, -0.065, 0, 0.011, 0.011))
    mats.append(bamboo)
    venue.stack(b, levels, 6, mats)
    venue.stack(b, [(0, -0.07, 0, 0.0145, 0.0145), (0, 0.0, 0, 0.0135, 0.0135), (0, gear.GRIP_TOP, 0, 0.0155, 0.0155)], 6, [grip, grip], top=grip, bottom=grip)
    tip = venue.stack(b, [(0, basket_y - 0.05, 0, 0.006, 0.006)], 4, iron)[0]
    b.fan(tip, (0, POLE_TIP, 0), iron, flip=True)
    kit = Kit()
    kit.built(b, sharp=45, fix_normals=False)
    # the basket: a ring of cane, laced to the shaft with two leather straps
    r, n = 0.068, 8
    pts = [(r * math.cos(2 * math.pi * k / n), basket_y, r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    for k in range(n):
        kit.bar(pts[k], pts[(k + 1) % n], 0.005, S('#b08d4a'), n=3, caps=False)
    for k in range(2):
        a = math.pi * k / 2 + math.pi / 4
        ends = [(r * math.cos(a + s), basket_y, r * math.sin(a + s)) for s in (0, math.pi)]
        s = Builder()
        for e in ends:
            side = Vector((-e[2], 0, e[0])).normalized() * 0.006
            quad = [Vector(e) + side, Vector(e) - side, Vector((0, basket_y + 0.012, 0)) - side, Vector((0, basket_y + 0.012, 0)) + side]
            ids = [s.vert(tuple(q)) for q in quad]
            s.face(ids, grip)
            s.face([s.vert(tuple(q + Vector((0, -0.002, 0)))) for q in quad[::-1]], grip)
        kit.add(s.to_object('lace', sharp=40, merge=0, fix_normals=False))
    return kit.done('pole52')


# ---------- on the course ----------

def build_start_hut():
    kit = Kit()
    back, half, front_h, k = -2.1, 1.2, 2.15, 0.17
    tints = ('#8d6040', '#7d5437', '#96694a')
    lean = lambda p: (p[0], p[1] + k * p[0] if p[1] > 1.0 else p[1], p[2])  # the roof falls to the back
    kit.box((back - 0.3, -0.9, -half - 0.3), (0.2, -0.05, half + 0.3), S(venue.SNOW))
    kit.box((back, -0.05, -half), (0.0, 0.0, half), S('#9a7350'))
    boards = 8
    w = 2 * half / boards
    for i in range(boards):  # the back wall, with a door in the middle
        z0 = -half + i * w
        low = 1.75 if i in (3, 4) else 0.0
        vgpm.transform(kit.box((back - 0.03, low, z0 + 0.008), (back + 0.03, front_h, z0 + w - 0.008), S(tints[i % 3])), lean)
    side_boards = 7
    w = -back / side_boards
    for i in range(side_boards):
        x0 = back + i * w
        for z in (-half, half):
            vgpm.transform(kit.box((x0 + 0.008, 0.0, z - 0.03), (x0 + w - 0.008, front_h, z + 0.03), S(tints[(i + (z > 0)) % 3])), lean)
    for z in (-half, half):
        kit.box((-0.06, 0.0, z - 0.06), (0.06, front_h, z + 0.06), S(venue.BEAM))
    kit.box((-0.06, front_h - 0.14, -half), (0.06, front_h, half), S(venue.BEAM))
    vgpm.transform(kit.box((back - 0.3, front_h, -half - 0.25), (0.3, front_h + 0.05, half + 0.25), S(venue.BEAM)), lean)
    vgpm.transform(kit.box((back - 0.26, front_h + 0.05, -half - 0.21), (0.26, front_h + 0.17, half + 0.21), S(venue.SNOW)), lean)
    # no ramp: the hill is different at every venue, and its snow takes over at the opening
    return kit.done('startHut52', sharp=30)


def build_rope():
    """A stake and the rope to the next one, 2 m on, with three small pennants on it."""
    b = Builder()
    venue.stack(b, [(0, -0.2, 0, 0.03, 0.03), (0, 1.0, 0, 0.025, 0.025)], 4, S('#7d5437'), top=S('#7d5437'), phase=math.pi / 4)
    sag = lambda x: 0.95 - 0.14 * 4 * (x / 2) * (1 - x / 2)
    xs = [0, 0.5, 1.0, 1.5, 2.0]
    kit = Kit()
    for x in (0.5, 1.0, 1.5):
        colour = S({0.5: '#c0392b', 1.0: '#e0b62a', 1.5: '#2f5fa8'}[x])
        for flip in (False, True):
            z = 0.001 if flip else -0.001
            ids = [b.vert((x - 0.07, sag(x - 0.07), z)), b.vert((x + 0.07, sag(x + 0.07), z)), b.vert((x, sag(x) - 0.17, z))]
            b.face(ids[::-1] if flip else ids, colour)
    kit.built(b, sharp=40, fix_normals=False)
    for x0, x1 in zip(xs, xs[1:]):
        kit.bar((x0, sag(x0), 0), (x1, sag(x1), 0), 0.009, S('#c9b88c'), n=3, caps=False)
    return kit.done('rope52')


def build_spectator():
    b = Builder()
    m = dict(jacket=shade('paint', '#9a9a9a'), trousers=shade('second', '#8a8a8a'), boots=S('#2a2420'), mitten=S('#3a2c20'), skin=S('#e2b294'), hat=S('#4a4038'))
    venue.person(b, m, coat=True)
    return b.to_object('spectator52', sharp=40, fix_normals=False)


# ---------- the feel pass: crowd, keeper, tall gates, forest ----------
#
# The crowd lines the whole course, five deep, so a figure is a little over a hundred triangles: two legs, a coat,
# two arms, a head and something on it. The coat is `paint` and the hat, cap or scarf `second`, both in a light
# shade, so the code dresses each one: mostly dark wool, a light coat and a red cap here and there. Every figure
# comes twice, arms down and arms up (the same name with "Up"), standing on the same spot: the code swaps them
# as the skier passes.

SKIN = '#e2b294'
COAT = shade('paint', '#ececec')
CAP = shade('second', '#f2f2f2')
MITTEN = '#2a2622'
GATE_H = 2.2
CLOTH = (0.5, 0.4)  # the gate's cloth: how far it flies, how far it hangs down
CLOTH_TOP = 2.15  # where its top corner sits on the pole
KEEPER_NECK = (0.0, 1.47, 0.0)

# an arm, from the right shoulder: where the elbow and the wrist are (z is outwards)
DOWN = ((-0.02, -0.28, 0.05), (0.04, -0.54, 0.045))
UP = ((0.07, 0.2, 0.12), (0.1, 0.47, 0.08))
WAVE = ((0.05, 0.08, 0.21), (0.13, 0.33, 0.3))


def rod(b, pts, radii, n, mats, start=None, end=None, ref=(0, 0, 1), phase=0.0):
    """A tube with n sides through points. `mats`: one material for each piece. start, end: the end caps."""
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


def arm(b, shoulder, side, shape, k, n, sleeve, thick=1.0):
    """An arm from a shoulder through `shape` (elbow, wrist), ending in a mitten. Returns where the hand is."""
    sh = Vector(shoulder)
    e, w = (sh + Vector((q[0] * k, q[1] * k, side * q[2] * k)) for q in shape)
    tip = w + (w - e).normalized() * 0.1 * k
    r = [0.062 * k * thick, 0.052 * k * thick, 0.045 * k * thick, 0.047 * k * thick]
    rod(b, [sh, e, w, tip], r, n, [sleeve, sleeve, S(MITTEN)], end=S(MITTEN), phase=math.pi / n)
    return (w + tip) / 2


def crowd_figure(name, k, legs, coat, head, hat, arms, trousers='#2b2a2e', bare=None):
    """k: the figure's size beside a grown man's. legs: how high they show under the coat. coat: its levels
    (y, half depth, half width). head: (from, to, half width). hat(b, at, r): puts something on the head, or, with
    `bare` (a hair colour), into the right hand. arms: the right and the left, DOWN, UP or WAVE."""
    b = Builder()
    q4 = math.pi / 4
    for s in (-1, 1):
        venue.stack(b, [(0.02 * k, -0.06, s * 0.09 * k, 0.12 * k, 0.085 * k), (0.0, legs + 0.04, s * 0.09 * k, 0.10 * k, 0.095 * k)], 4, S(trousers), phase=q4)
    venue.stack(b, [(0.0, y, 0.0, rx, rz) for y, rx, rz in coat], 6, COAT, phase=math.pi / 6, top=COAT)
    y0, y1, half = head
    r = half / math.cos(math.pi / 6)
    venue.stack(b, [(0.012, y0 - 0.02, 0.0, r * 0.74, r * 0.7), (0.016, y1, 0.0, r, r * 0.95)], 6, S(SKIN), phase=math.pi / 6)
    top_y, _, top_z = coat[-1]
    hands = []
    for s, shape in zip((1, -1), arms):
        hands.append(arm(b, (0.0, top_y - 0.05, s * (top_z - 0.022)), s, shape, k, 3 if shape is DOWN else 4, COAT))
    if bare:  # the hat is in the hand, waved
        hair = S(bare)
        ring = venue.stack(b, [(0.016, y1 - 0.045, 0.0, r * 1.04, r), (0.012, y1 + 0.03, 0.0, r * 0.86, r * 0.82)], 6, hair, phase=math.pi / 6)
        b.cap(ring[-1], hair, flip=True)
        hat(b, (hands[0].x + 0.02, hands[0].y + 0.07 * k, hands[0].z), r, tilt=25)
    else:
        hat(b, (0.016, y1, 0.0), r)
    return b.to_object(name, sharp=40, fix_normals=False)


def tilted(points, at, degrees):
    """Points turned round the x axis through `at`: a hat held at an angle."""
    return [vgpm.rotated(q, 'x', degrees, about=at) for q in points] if degrees else points


def brim_hat(b, at, r, tilt=0):
    """A felt hat: a brim all round and a crown."""
    x, y, z = at
    n = 6
    ring = lambda yy, rx, rz: tilted([(x + rx * math.cos(2 * math.pi * j / n + math.pi / 6), yy, z + rz * math.sin(2 * math.pi * j / n + math.pi / 6)) for j in range(n)], at, tilt)
    for flip in (False, True):
        ids = [b.vert(q) for q in ring(y + (0.004 if flip else 0.0), r * 1.5, r * 1.45)]
        b.cap(ids, CAP, flip=flip)
    ids = b.grid([ring(y, r * 1.02, r), ring(y + 0.12, r * 0.84, r * 0.8)], CAP, closed=True)
    b.cap(ids[-1], CAP, flip=True)


def knitted_cap(b, at, r, tilt=0):
    x, y, z = at
    n = 6
    ring = lambda yy, rr: tilted([(x + rr * math.cos(2 * math.pi * j / n + math.pi / 6), yy, z + rr * 0.97 * math.sin(2 * math.pi * j / n + math.pi / 6)) for j in range(n)], at, tilt)
    ids = b.grid([ring(y - 0.04, r * 1.07), ring(y + 0.06, r * 0.9)], CAP, closed=True)
    b.fan(ids[-1], tilted([(x - 0.01, y + 0.14, z)], at, tilt)[0], CAP)


def headscarf(b, at, r, tilt=0):
    """A scarf over the hair, tied under the chin: wider than the head, and down over the neck at the back."""
    x, y, z = at
    n = 6
    ring = lambda yy, rr, back: [(x - back + rr * math.cos(2 * math.pi * j / n + math.pi / 6), yy, z + rr * math.sin(2 * math.pi * j / n + math.pi / 6)) for j in range(n)]
    ids = b.grid([ring(y - 0.15, r * 1.02, 0.045), ring(y - 0.02, r * 1.1, 0.028)], CAP, closed=True)
    b.fan(ids[-1], (x - 0.02, y + 0.06, z), CAP)


def peaked_cap(b, at, r, tilt=0):
    """A boy's ski cap: a soft crown and a peak over the eyes."""
    x, y, z = at
    n = 6
    ring = lambda yy, rr: [(x + rr * math.cos(2 * math.pi * j / n + math.pi / 6), yy, z + rr * 0.97 * math.sin(2 * math.pi * j / n + math.pi / 6)) for j in range(n)]
    ids = b.grid([ring(y - 0.03, r * 1.07), ring(y + 0.06, r * 0.98)], CAP, closed=True)
    b.cap(ids[-1], CAP, flip=True)
    fx = x + r * 1.07 * math.cos(math.pi / 6)
    w = r * 0.6
    for flip in (False, True):
        y_ = y - 0.028 + (0.003 if flip else 0.0)
        ids = [b.vert((fx - 0.01, y_ + 0.012, z - w)), b.vert((fx + 0.075, y_ - 0.012, z - w * 0.8)), b.vert((fx + 0.075, y_ - 0.012, z + w * 0.8)), b.vert((fx - 0.01, y_ + 0.012, z + w))]
        b.face(ids if flip else ids[::-1], CAP)


def build_crowd():
    man = [(0.46, 0.165, 0.235), (1.08, 0.135, 0.195), (1.43, 0.11, 0.21)]
    anorak = [(0.80, 0.15, 0.215), (1.06, 0.135, 0.2), (1.41, 0.115, 0.21)]
    woman = [(0.36, 0.20, 0.25), (1.0, 0.11, 0.165), (1.32, 0.1, 0.185)]
    boy = [(0.62, 0.125, 0.175), (0.84, 0.11, 0.16), (1.12, 0.095, 0.17)]
    out = {}

    def both(name, k, legs, coat, head, hat, up, trousers, bare=None):
        out[name] = crowd_figure(name, k, legs, coat, head, hat, (DOWN, DOWN), trousers)
        out[name + 'Up'] = crowd_figure(name + 'Up', k, legs, coat, head, hat, up, trousers, bare)

    # a man in a long coat and a felt hat; with his arms up he waves the hat
    both('crowd52a', 1.0, 0.46, man, (1.43, 1.625, 0.088), brim_hat, (UP, DOWN), '#2b2a2e', bare='#4a3524')
    # a man in an anorak and a knitted cap; both arms up
    both('crowd52b', 1.0, 0.80, anorak, (1.41, 1.60, 0.088), knitted_cap, (UP, UP), '#33363d')
    # a woman in a long coat with a waist, and a headscarf; she waves with one hand
    both('crowd52c', 0.9, 0.36, woman, (1.32, 1.545, 0.082), headscarf, (DOWN, WAVE), '#4a3d33')
    # a boy in a jacket and a peaked cap; both arms up
    both('crowd52d', 0.8, 0.62, boy, (1.12, 1.30, 0.078), peaked_cap, (UP, WAVE), '#3a3a40')
    return out


def keeper_body(name, arms, tool):
    """The gate keeper without his head: boots, trousers, a belted coat to the thighs, two arms. `arms`: for the
    right and the left, the elbow and the wrist. `tool(kit)` puts what he holds into the kit."""
    b = Builder()
    coat, belt = shade('paint', '#d9d9d9'), S('#2b1f16')
    trousers, boot, mitten = shade('second', '#cfcfcf'), S('#241d18'), S('#3a2c20')
    for s in (-1, 1):
        z = s * 0.11
        venue.stack(b, [(0.035, -0.04, z, 0.16, 0.085), (0.0, 0.13, z, 0.095, 0.085), (0.0, 0.5, z, 0.09, 0.09), (0.0, 0.86, s * 0.085, 0.085, 0.085)], 4,
                    [boot, trousers, trousers], phase=math.pi / 4)
    venue.stack(b, [(0.0, 0.62, 0, 0.17, 0.245), (0.0, 1.02, 0, 0.142, 0.212), (0.0, 1.07, 0, 0.145, 0.215), (0.005, 1.30, 0, 0.152, 0.235), (0.0, 1.45, 0, 0.11, 0.2)], 6,
                [coat, belt, coat, coat], phase=math.pi / 6, top=coat)
    for s, (elbow, wrist) in zip((1, -1), arms):
        shoulder = Vector((0.0, 1.385, s * 0.2))
        e, w = Vector(elbow), Vector(wrist)
        tip = w + (w - e).normalized() * 0.1
        rod(b, [shoulder, e, w, tip], [0.075, 0.062, 0.052, 0.054], 4, [coat, coat, mitten], start=coat, end=mitten, phase=math.pi / 4)
    kit = Kit()
    kit.built(b, sharp=40, fix_normals=False)
    tool(kit)
    return kit.done(name, sharp=40)


def shovel(kit):
    """Upright beside him, the blade on the snow, his right hand on its grip."""
    wood, steel = S('#a9824f'), S('#7c858f')
    z = 0.34
    top, foot = (0.16, 1.13, z), (0.2, 0.26, z)
    kit.bar(top, foot, 0.017, wood, n=4, caps=False)
    kit.bar((0.16, 1.13, z - 0.07), (0.16, 1.13, z + 0.07), 0.018, wood, n=4)
    b = Builder()
    rows = [[(0.185 + 0.025 * abs(dz) / 0.12, 0.29, z + dz) for dz in (-0.12, 0.0, 0.12)], [(0.215 + 0.02 * abs(dz) / 0.13, -0.03, z + dz) for dz in (-0.13, 0.0, 0.13)]]
    b.grid(rows, steel, closed=False)
    b.grid([[(x - 0.004, y, zz) for x, y, zz in row] for row in rows], steel, closed=False, flip=True)
    kit.built(b, sharp=30, fix_normals=False)


def spare_pole(kit):
    """A spare gate pole held across his body in both hands, its cloth rolled round one end."""
    b = Builder()
    a, c = Vector((0.2, 0.93, -1.0)), Vector((0.2, 1.07, 1.2))
    rod(b, [a, c], [0.016, 0.014], 6, S('#d9cba6'), start=S('#d9cba6'), end=S('#d9cba6'), ref=(0, 1, 0))
    t = (c - a).normalized()
    up = Vector((0, 1, 0))
    for flip in (False, True):
        x = 0.2 + (0.003 if flip else -0.003)
        pts = [c - t * 0.06, c - t * 0.34, c - t * 0.34 - up * 0.12, c - t * 0.1 - up * 0.2]
        ids = [b.vert((x, q.y, q.z)) for q in pts]
        b.face(ids[::-1] if flip else ids, S('#b8232f'))
    kit.built(b, sharp=50, fix_normals=False)


def build_keeper():
    return {
        # a shovel upright beside him under his right hand, the left arm down
        'keeper52': keeper_body('keeper52', [((-0.03, 1.13, 0.3), (0.12, 1.16, 0.335)), ((-0.03, 1.11, -0.265), (0.03, 0.86, -0.26))], shovel),
        # a spare gate pole across his body in both hands
        'keeper52Pole': keeper_body('keeper52Pole', [((-0.02, 1.13, 0.29), (0.16, 1.02, 0.33)), ((-0.02, 1.12, -0.29), (0.16, 0.98, -0.33))], spare_pole),
    }


def build_keeper_head():
    """His head in a cloth cap with a peak. The origin is the neck, so the code turns it round y to follow the skier."""
    b = Builder()
    skin, cap = S(SKIN), S('#33312f')
    venue.stack(b, [(0.0, -0.06, 0, 0.055, 0.055), (0.005, 0.04, 0, 0.055, 0.055)], 5, skin)
    venue.stack(b, [(0.012, 0.025, 0, 0.072, 0.062), (0.016, 0.1, 0, 0.1, 0.086), (0.01, 0.2, 0, 0.102, 0.09)], 6,
                skin, phase=math.pi / 6, bottom=skin)
    venue.stack(b, [(0.008, 0.185, 0, 0.112, 0.102), (0.0, 0.245, 0, 0.118, 0.11)], 6, cap, phase=math.pi / 6, top=cap)
    for flip in (False, True):  # the peak
        y = 0.19 + (0.003 if flip else 0.0)
        ids = [b.vert((0.09, y + 0.008, -0.07)), b.vert((0.19, y - 0.016, -0.05)), b.vert((0.19, y - 0.016, 0.05)), b.vert((0.09, y + 0.008, 0.07))]
        b.face(ids if flip else ids[::-1], cap)
    nose = [b.vert((0.098, 0.095, -0.016)), b.vert((0.098, 0.095, 0.016)), b.vert((0.1, 0.15, 0.0))]
    tip = b.vert((0.132, 0.1, 0.0))
    for i in range(3):
        b.face((nose[i], nose[(i + 1) % 3], tip), skin)
    return b.to_object('keeperHead52', sharp=40, fix_normals=False)


def build_flag_pole():
    """The gate pole of the feel pass: 2.2 m, bare. Its cloth is flagCloth52, so the code can make it flutter."""
    b = Builder()
    venue.stack(b, [(0, -0.25, 0, 0.02, 0.02), (0, GATE_H * 0.5, 0, 0.018, 0.018), (0, GATE_H, 0, 0.015, 0.015)], 6, S('#d9cba6'), top=S('#d9cba6'))
    return b.to_object('flagPole52', sharp=50, fix_normals=False)


def build_flag_cloth():
    """The gate's cloth, flat: 4 x 3 squares. Its origin is the top corner at the pole; it hangs down and flies to
    +z, and faces up the hill."""
    b = Builder()
    w, h = CLOTH
    nu, nv = 4, 3
    rows = [[(0.0, -h * j / nv, 0.02 + w * i / nu) for i in range(nu + 1)] for j in range(nv + 1)]
    b.grid(rows, shade('paint'), closed=False)
    obj = b.to_object('flagCloth52', sharp=60, fix_normals=False)
    vgpm.set_uv(obj, lambda p, n: ((p[2] - 0.02) / w, 1 + p[1] / h))
    return obj


def build_spruce52():
    """A tall spruce of the forest wall: darker than the 1994 ones, with only a dusting of snow near the top."""
    b = Builder()
    greens = (S('#143126'), S('#19392c'))
    tops = (S('#1f4534'), S('#24503d'), S('#5f7d72'), S('#a9b9b6'))
    venue.stack(b, [(0, -0.4, 0, 0.2, 0.2), (0, 2.4, 0, 0.15, 0.15)], 3, S('#3a2a1e'))
    tiers = [(1.5, 2.35, 3.5), (4.1, 1.9, 3.1), (6.4, 1.42, 2.8), (8.4, 0.98, 3.2)]
    n = 5
    for i, (y, r, tall) in enumerate(tiers):
        wob = lambda j: 1 + 0.1 * math.sin(2.4 * j + 1.3 * i)
        lower = [(r * wob(j) * math.cos(2 * math.pi * j / n + 0.7 * i), y - 0.06 * r * math.cos(3 * j + i), r * wob(j) * math.sin(2 * math.pi * j / n + 0.7 * i)) for j in range(n)]
        upper = [(q[0] * 0.7, y + tall * 0.3, q[2] * 0.7) for q in lower]
        ids = b.grid([lower, upper], greens[i % 2], closed=True)
        b.fan(ids[1], (0, y + tall, 0), tops[i])
    return b.to_object('spruce52', sharp=35, fix_normals=False)


def build_spruce_wall():
    """For the rows behind: three cones on a trunk, the same height and the same dark."""
    b = Builder()
    venue.stack(b, [(0, -0.4, 0, 0.2, 0.2), (0, 2.0, 0, 0.15, 0.15)], 3, S('#3a2a1e'))
    for i, (y, r, tall, colour) in enumerate([(1.3, 2.3, 4.6, '#143126'), (4.4, 1.75, 4.0, '#19392c'), (7.3, 1.2, 4.3, '#2c5744')]):
        ring = [b.vert((r * math.cos(2 * math.pi * j / 4 + 0.8 * i), y, r * math.sin(2 * math.pi * j / 4 + 0.8 * i))) for j in range(4)]
        b.fan(ring, (0, y + tall, 0), S(colour))
    return b.to_object('spruce52Wall', sharp=35, fix_normals=False)


def build():
    m = dict(ab.M(), sock=S('#d8d1bd'))
    ski = WoodSki()
    parts = {
        'head52': build_head(m),
        'lens52': build_lens(),
        'chest52': build_chest(m),
        'bib52': ab.build_bib(m, keys=sweater_keys(), ys=BIB52, span=45, half=0.13, name='bib52'),
        'hips52': ab.build_hips(m, plain=m['second'], name='hips52'),
        'thigh52': build_thigh(m),
        'shin52': build_shin(m),
        'boot52': build_boot(m),
        'ski52': ski.build('ski52'),
        'pole52': build_pole(),
        'flagPole52': build_flag_pole(),
        'startHut52': build_start_hut(),
        'rope52': build_rope(),
        'spectator52': build_spectator(),
        **build_crowd(),
        **build_keeper(),
        'keeperHead52': build_keeper_head(),
        'flagCloth52': build_flag_cloth(),
        'spruce52': build_spruce52(),
        'spruce52Wall': build_spruce_wall(),
    }
    meta = {
        'gear52': {'stand': STAND52, 'sole': [gear.SOLE_BACK, gear.SOLE_FRONT], 'ski52': [ski.tail, ski.tip], 'poleTip': POLE_TIP},
        'keeper52': {'neck': list(KEEPER_NECK)},
        'flag52': {'top': CLOTH_TOP, 'height': GATE_H, 'cloth': list(CLOTH)},
    }
    return parts, meta


# Poses for the check pictures only (ab.POSES says what the numbers are). A turn to the right, 1952 style.
ROTATION = {
    'rotate': dict(  # the body turned 40 degrees into the turn, the shoulders 25 more, arms wide and low
        pelvis=(-0.03, 0.86, 0.16), pelvis_r=(16, -40, 10), chest=(14, -25, -6), head=(8, -10),
        skis={1: ((0.06, 0, 0.07), 24, 0), -1: ((0, 0, -0.07), 24, 0)},
        arms={1: (10, 48, 0, 22), -1: (-12, 52, 0, 28)},
    ),
    'hop': dict(  # the tails hopped round on a steep pitch: low, the skis turned under a body that faces the valley
        pelvis=(-0.1, 0.74, 0.0), pelvis_r=(0, 30, 24), chest=(22, 22, 0), head=(20, 8),
        skis={1: ((0.02, 0.1, 0.1), 0, -32), -1: ((0.02, 0.1, -0.06), 0, -32)},
        arms={1: (20, 58, 0, 30), -1: (24, 55, 0, 30)},
    ),
    'air': dict(  # over a knoll: upright, arms thrown out
        pelvis=(0, 1.05, 0), pelvis_r=(0, 0, 6), chest=(10, 0, 0), head=(10, 0),
        skis={1: ((0.05, 0.25, 0.08), 0, 0), -1: ((-0.02, 0.22, -0.08), 0, 0)},
        arms={1: (5, 85, 0, 14), -1: (5, 80, 0, 18)},
    ),
}


def check_pictures(parts, folder):
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        P(f'o52-part-{name}.png', [parts[name]], (1, 0.3, 0.75), width=800)
    ski = [parts['ski52']]
    P('o52-ski-side.png', ski, (0, 0.1, 1), width=1800)
    P('o52-ski-top.png', ski, (0, 1, 0.001), width=1800)
    vgpm.render(os.path.join(folder, 'o52-binding.png'), (0.04, 0.05, 0), (0.5, 0.55, 1), 0.75, (1300, 800), ski)
    vgpm.render(os.path.join(folder, 'o52-basket.png'), (0, POLE_TIP + 0.09, 0), (0.5, 0.5, 1), 0.3, (900, 900), [parts['pole52']])

    # the whole skier of 1952: the 1994 hips and arms, the rest from here
    base, _ = ab.build()
    dressed = dict(base, hips=parts['hips52'], head=parts['head52'], lens=parts['lens52'], chest=parts['chest52'], bib=parts['bib52'],
                   thigh=parts['thigh52'], shin=parts['shin52'], boot=parts['boot52'])
    kit = {'skiSL': parts['ski52'], 'skiGS': parts['ski52'], 'pole': parts['pole52']}
    for o in base.values():
        o.hide_render = True
    shown = ab.pose(dressed, kit, ab.STAND, guards=False, stand=STAND52)
    for file, d in (('front', (1, 0.05, 0)), ('side', (0, 0.05, 1)), ('q', (1, 0.25, 0.8)), ('back', (-1, 0.2, 0.5))):
        vgpm.render(os.path.join(folder, f'o52-stand-{file}.png'), (0, 0.93, 0), d, 2.05, (900, 1500), shown)
    head = Vector(ab.STAND['pelvis']) + Vector((0.02, ab.WAIST_Y + ab.NECK_Y + 0.06, 0))
    vgpm.render(os.path.join(folder, 'o52-head-q.png'), tuple(head), (1, 0.12, 0.7), 0.5, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'o52-head-side.png'), tuple(head), (0, 0, 1), 0.5, (1000, 1000), shown)
    vgpm.render(os.path.join(folder, 'o52-boots.png'), (0.05, 0.22, 0), (0.6, 0.3, 1), 0.9, (1100, 900), shown)
    for o in shown:
        bpy.data.objects.remove(o)
    for name in ('run', 'turn'):
        p = ab.POSES[name]
        shown = ab.pose(dressed, kit, p, guards=False, stand=STAND52)
        figure = [o for o in shown if not o.name.startswith(('pose-ski', 'pose-pole'))]
        for file, d in (('side', (0.1, 0.1, 1)), ('q', (1, 0.5, 0.9)), ('front', (1, 0.15, 0.15))):
            P(f'o52-{name}-{file}.png', figure, d, width=1000, margin=1.25, show=shown)
        for o in shown:
            bpy.data.objects.remove(o)
    for o in base.values():
        bpy.data.objects.remove(o)

    shown = []

    def put(name, at):
        o = bpy.data.objects.new(f'show-{name}', parts[name].data)
        bpy.context.scene.collection.objects.link(o)
        o.location = vgpm.g2b(at)
        shown.append(o)

    put('startHut52', (0, 0, 0))
    for k in range(3):
        put('rope52', (3 + 2 * k, 0, -2.5))
    put('flagPole52', (5, 0, -0.5))
    put('flagPole52', (5, 0, 1.5))
    for k in range(3):
        put('spectator52', (4 + 0.9 * k, 0, -3.3))
    P('o52-course.png', shown, (1, 0.3, 0.6), width=1600)
    P('o52-course-back.png', shown, (-1, 0.4, 0.5), width=1600)
    for o in shown:
        bpy.data.objects.remove(o)
    shown.clear()

    # the feel pass. The crowd: a row arms down, a row arms up behind it
    def hang(name, at, rot):
        return ab.put(shown, parts[name], rot, Vector(at))

    names = ['crowd52a', 'crowd52b', 'crowd52c', 'crowd52d']
    for k in range(8):
        hang(names[k % 4], (0.0, 0.0, 0.7 * k), ab.R('Y', 0))
        hang(names[(k + 1) % 4] + 'Up', (-0.9, 0.3, 0.7 * k + 0.3), ab.R('Y', 0))
    for file, d in (('front', (1, 0.12, 0.25)), ('back', (-1, 0.3, 0.4)), ('side', (0.3, 0.1, 1))):
        P(f'o52-crowd-{file}.png', shown, d, width=1800)
    for o in shown:
        bpy.data.objects.remove(o)
    shown.clear()
    # the keeper in both poses, his head on, turned towards the skier on one of them
    neck = Vector(KEEPER_NECK)
    hang('keeper52', (0, 0, 0), ab.R('Y', 0))
    hang('keeperHead52', neck, ab.R('Y', 0))
    hang('keeper52Pole', (0, 0, 2.0), ab.R('Y', 0))
    hang('keeperHead52', neck + Vector((0, 0, 2.0)), ab.R('Y', 55))
    for file, d in (('front', (1, 0.15, 0.35)), ('side', (0.1, 0.1, 1)), ('back', (-1, 0.3, 0.5)), ('top', (0.3, 1, 0.2))):
        P(f'o52-keeper-{file}.png', shown, d, width=1500)
    vgpm.render(os.path.join(folder, 'o52-keeper-head.png'), (0.02, 1.58, 0.0), (1, 0.1, 0.6), 0.6, (1000, 1000), shown)
    for o in shown:
        bpy.data.objects.remove(o)
    shown.clear()
    # a gate of the tall poles with their cloths, a keeper beside it, and the forest behind
    for z in (-1.5, 1.5):
        put('flagPole52', (0, 0, z))
        hang('flagCloth52', (0, CLOTH_TOP, z), ab.R('Y', 0))
    hang('keeper52Pole', (0.5, 0, 3.6), ab.R('Y', 0))
    hang('keeperHead52', neck + Vector((0.5, 0, 3.6)), ab.R('Y', 0))
    hang('crowd52a', (0.5, 0, -2.6), ab.R('Y', 0))
    P('o52-gate.png', shown, (-1, 0.1, 0.3), width=1500)
    P('o52-gate-below.png', shown, (1, 0.1, 0.3), width=1500)
    for k in range(5):
        put('spruce52', (-6 - (k % 2) * 2.5, 0, -8 + 4.2 * k))
        put('spruce52Wall', (-12 - (k % 2) * 2, 0, -9 + 4.6 * k))
    P('o52-forest.png', shown, (1, 0.12, 0.2), width=1800)
    for o in shown:
        bpy.data.objects.remove(o)
    shown.clear()

    # the 1952 way of turning (12.3, item 5): tall, feet together, hips and shoulders turned into the turn ahead
    # of the skis, arms wide and low. Nothing may tear at the hips, the waist or the shoulders.
    base, _ = ab.build()
    dressed = dict(base, hips=parts['hips52'], head=parts['head52'], lens=parts['lens52'], chest=parts['chest52'], bib=parts['bib52'],
                   thigh=parts['thigh52'], shin=parts['shin52'], boot=parts['boot52'])
    for o in base.values():
        o.hide_render = True
    for name, p in ROTATION.items():
        shown = ab.pose(dressed, kit, p, guards=False, stand=STAND52)
        figure = [o for o in shown if not o.name.startswith(('pose-ski', 'pose-pole'))]
        for file, d in (('front', (1, 0.15, 0.2)), ('back', (-1, 0.35, -0.3)), ('side', (0.1, 0.1, 1)), ('top', (0.2, 1, 0.1)), ('left', (0.3, 0.2, -1))):
            P(f'o52-{name}-{file}.png', figure, d, width=1000, margin=1.25, show=shown)
        for o in shown:
            bpy.data.objects.remove(o)
    for o in base.values():
        bpy.data.objects.remove(o)
