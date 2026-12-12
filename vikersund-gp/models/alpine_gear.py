# The alpine skier's skis and poles (vikersund-gp/SLALOM.md, section 7.3), for mods/alpine-skier.js.
#
# Metres, +x to the ski's tip, +y up, +z to the right.
#   skiSL, skiGS  the long, nearly straight skis of 1994, with a plate and a binding. The origin is on the base,
#                 under the boot's origin (which is under the ankle). The boot's sole lies from SOLE_BACK to
#                 SOLE_FRONT, STAND above the base.
#   pole          the origin is the middle of the grip, the shaft runs down -y.
#   poleGuard     the slalom guard over the fist, in the pole's frame: it stands on the +x side of the grip, where
#                 the knuckles are.
# Top sheet and shaft are `paint` (first team colour), the stripe on the ski is `second`, the rest is `solid`.

import math
import os
import vgpm
from vgpm import Builder, Curve, Kit, clamp, shade

BUDGET = {'skiSL': 600, 'skiGS': 600, 'pole': 120, 'poleGuard': 60}

# the boot on the ski (alpine_body.py builds the boot to these)
SOLE_BACK = -0.115
SOLE_FRONT = 0.195
SOLE_MID = (SOLE_BACK + SOLE_FRONT) / 2
PLATE = 0.012  # the plate under the binding
UNDERFOOT = 0.022  # the ski's thickness under the boot
STAND = UNDERFOOT + PLATE  # the height of the boot's sole over the ski's base

POLE_LENGTH = 1.25
GRIP_TOP = 0.07
POLE_TIP = GRIP_TOP - POLE_LENGTH


class Ski:
    def __init__(self, length, shovel, waist, tail, rise, rise_length, back=0.86):
        self.tail = -back
        self.tip = length - back
        self.rise = rise
        self.rise_length = rise_length
        self.widest = self.tip - 0.17
        self.width = Curve([(self.tail, tail * 0.97), (self.tail + 0.08, tail), (SOLE_MID, waist), (self.widest, shovel), (self.tip, shovel)])
        self.thick = Curve([(self.tail, 0.008), (self.tail + 0.25, 0.014), (-0.22, UNDERFOOT), (0.30, UNDERFOOT),
                            (self.tip - 0.5, 0.013), (self.tip - 0.15, 0.007), (self.tip, 0.005)])

    def base_y(self, x):
        """The running surface: flat (the ski is under a skier), the tip turned up, the tail a little."""
        y = 0.0
        start = self.tip - self.rise_length
        if x > start:
            r = (x - start) / self.rise_length
            y += self.rise * r * r
        if x < self.tail + 0.06:
            n = (self.tail + 0.06 - x) / 0.06
            y += 0.006 * n * n
        return y

    def half_width(self, x):
        w = self.width(x) / 2
        s = clamp((x - self.widest) / (self.tip - self.widest))
        w *= max(0.0, 1 - s ** 2.4) ** 0.5  # the tip closes to a rounded point
        t = clamp((x - self.tail) / 0.03)
        w *= 0.8 + 0.2 * math.sin(t * math.pi / 2)  # the tail's corners are rounded
        return max(w, 0.004)

    def stations(self):
        a, b, c, d = self.tail, self.tail + 0.08, self.tip - self.rise_length, self.widest
        xs = [a, a + 0.03, b]
        xs += [b + (c - b) * k / 7 for k in range(1, 8)]
        xs += [c + (d - c) * k / 2 for k in range(1, 3)] if d > c + 0.02 else []
        xs += [d + (self.tip - d) * (1 - (1 - k / 5) ** 1.6) for k in range(1, 6)]
        return xs

    def build(self, name):
        base = shade('solid', '#17181c')
        side = shade('solid', '#b9bfc8')
        top = shade('paint')
        edge = shade('paint', '#c9c9c9')
        stripe = shade('second')
        b = Builder()
        rows = []
        xs = self.stations()
        for x in xs:
            h = self.half_width(x)
            y0 = self.base_y(x)
            y1 = y0 + self.thick(x)
            c = min(0.003, h * 0.4, (y1 - y0) * 0.4)
            hs = h * 0.36
            rows.append([(x, y0, -h), (x, y0, h), (x, y1 - c, h), (x, y1, h - c), (x, y1, hs), (x, y1, -hs), (x, y1, -(h - c)), (x, y1 - c, -h)])

        def mat(r, c):
            x = (xs[r] + xs[r + 1]) / 2
            if c == 4 and (x > SOLE_FRONT + 0.2 or x < SOLE_BACK - 0.25):
                return stripe
            return [base, side, edge, top, top, top, edge, side][c]

        ids = b.grid(rows, mat, closed=True)
        b.cap(ids[0], side)
        b.cap(ids[-1], side, flip=True)
        kit = Kit()
        kit.built(b, sharp=38, fix_normals=False)
        binding(kit)
        return kit.done(name)


def binding(kit):
    """A race binding of the early nineties on its plate: a low toe piece with wings, a tall heel piece with its
    lever, and the brake's arms along the sides. Near enough from a few metres."""
    black = shade('solid', '#1b1d22')
    dark = shade('solid', '#32363e')
    white = shade('solid', '#e4e7eb')
    red = shade('solid', '#c8102e')
    metal = shade('solid', '#aab3bf')
    t = UNDERFOOT
    s = STAND
    kit.box((SOLE_BACK - 0.19, t - 0.002, -0.031), (SOLE_FRONT + 0.14, s, 0.031), black)
    # toe piece: a body that slopes down to the front, two wings that hold the sole's toe
    toe = kit.box((SOLE_FRONT + 0.004, s, -0.031), (SOLE_FRONT + 0.115, s + 0.05, 0.031), white)
    x0, x1 = SOLE_FRONT + 0.004, SOLE_FRONT + 0.115

    def slope(p):
        f = clamp((p[0] - x0) / (x1 - x0))
        return (p[0], s + (p[1] - s) * (1 - 0.55 * f), p[2] * (1 - 0.3 * f))

    vgpm.transform(toe, slope)
    vgpm.bevel(toe, 0.006, segments=1)
    for side in (-1, 1):
        z0, z1 = sorted((side * 0.026, side * 0.047))
        kit.box((SOLE_FRONT - 0.018, s + 0.012, z0), (SOLE_FRONT + 0.02, s + 0.04, z1), dark)
    kit.box((SOLE_FRONT - 0.05, s, -0.027), (SOLE_FRONT + 0.004, s + 0.004, 0.027), metal)  # the plate the toe slides on
    # heel piece: a tall body, the cup over the sole's heel, the lever standing up behind
    heel = kit.box((SOLE_BACK - 0.125, s, -0.032), (SOLE_BACK - 0.004, s + 0.072, 0.032), white)
    h0, h1 = SOLE_BACK - 0.125, SOLE_BACK - 0.004

    def round_back(p):
        f = clamp((h1 - p[0]) / (h1 - h0))
        return (p[0], s + (p[1] - s) * (1 - 0.35 * f * f), p[2])

    vgpm.transform(heel, round_back)
    vgpm.bevel(heel, 0.007, segments=1)
    kit.box((SOLE_BACK - 0.012, s + 0.03, -0.028), (SOLE_BACK + 0.012, s + 0.044, 0.028), dark)
    lever = kit.box((0.0, -0.007, -0.02), (0.11, 0.007, 0.02), red)
    vgpm.transform(lever, lambda p: tuple(a + b for a, b in zip(vgpm.rotated(p, 'z', 158), (SOLE_BACK - 0.06, s + 0.058, 0))))
    kit.box((SOLE_BACK - 0.17, s, -0.024), (SOLE_BACK - 0.125, s + 0.012, 0.024), dark)  # the track the heel slides on
    for side in (-1, 1):
        kit.bar((SOLE_BACK - 0.01, s + 0.004, side * 0.036), (SOLE_BACK - 0.12, s + 0.022, side * 0.038), 0.004, black, n=4, caps=False)


def build_pole():
    grip = shade('solid', '#1c1e22')
    shaft = shade('paint')
    metal = shade('solid', '#aab3bf')
    b = Builder()
    n = 8

    def circle(y, r):
        return [(r * math.cos(2 * math.pi * k / n), y, r * math.sin(2 * math.pi * k / n)) for k in range(n)]

    # the grip: a knob at the top, a waist for the fingers, a flare under the little finger
    rows = [circle(y, r) for y, r in [(-0.068, 0.012), (-0.058, 0.0165), (0.0, 0.0145), (0.052, 0.016), (GRIP_TOP, 0.0175)]]
    ids = b.grid(rows, grip, closed=True)
    b.cap(ids[-1], grip, flip=True)
    b.cap(ids[0], grip)
    basket_y = POLE_TIP + 0.06
    ids = b.grid([circle(basket_y, 0.0065), circle(-0.066, 0.009)], shaft, closed=True)
    # the basket: a small cone, as racers use
    ring = b.grid([circle(basket_y, 0.027)], grip, closed=True)[0]
    b.fan(ring, (0, basket_y + 0.03, 0), grip)
    b.fan(ring, (0, basket_y - 0.006, 0), grip, flip=True)
    tip = b.grid([[(0.005 * math.cos(2 * math.pi * k / 4), basket_y, 0.005 * math.sin(2 * math.pi * k / 4)) for k in range(4)]], metal, closed=True)[0]
    b.fan(tip, (0, POLE_TIP, 0), metal, flip=True)
    return b.to_object('pole', sharp=45, fix_normals=False)


def build_guard():
    """A curved shield in front of the knuckles, a few millimetres thick."""
    mat = shade('solid', '#eceef1')
    b = Builder()
    angles = [-62, -22, 22, 62]
    heights = [-0.068, -0.03, 0.03, 0.072]

    def shell(r, bulge):
        rows = []
        for y in heights:
            row = []
            for a in angles:
                k = 1 - (y / 0.075) ** 2 * bulge  # closer to the hand at the top and the bottom
                rr = r * (0.8 + 0.2 * k)
                row.append((rr * math.cos(math.radians(a)), y, rr * math.sin(math.radians(a))))
            rows.append(row)
        return rows

    outer = b.grid(shell(0.058, 0.9), mat, closed=False)
    inner = b.grid(shell(0.053, 0.9), mat, closed=False, flip=True)
    nr, nc = len(heights), len(angles)
    rim = [(0, c) for c in range(nc)] + [(r, nc - 1) for r in range(1, nr)] + [(nr - 1, c) for c in range(nc - 2, -1, -1)] + [(r, 0) for r in range(nr - 2, 0, -1)]
    for k in range(len(rim)):
        (r0, c0), (r1, c1) = rim[k], rim[(k + 1) % len(rim)]
        b.face((outer[r0][c0], outer[r1][c1], inner[r1][c1], inner[r0][c0]), mat)
    return b.to_object('poleGuard', sharp=50)


def build():
    sl = Ski(2.03, 0.088, 0.062, 0.076, rise=0.06, rise_length=0.20)
    gs = Ski(2.07, 0.092, 0.066, 0.080, rise=0.05, rise_length=0.26)
    parts = {'skiSL': sl.build('skiSL'), 'skiGS': gs.build('skiGS'), 'pole': build_pole(), 'poleGuard': build_guard()}
    meta = {'gear': {
        'stand': STAND,  # the boot's sole over the ski's base
        'sole': [SOLE_BACK, SOLE_FRONT],  # where the sole lies along the ski
        'skiSL': [sl.tail, sl.tip], 'skiGS': [gs.tail, gs.tip],  # tail and tip along x
        'poleTip': POLE_TIP,  # the pole's tip along its y
    }}
    return parts, meta


def check_pictures(parts, folder):
    import bpy
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in ('skiSL', 'skiGS'):
        ski = [parts[name]]
        P(f'gear-{name}-side.png', ski, (0, 0.1, 1), width=1800)
        P(f'gear-{name}-top.png', ski, (0, 1, 0.001), width=1800)
        P(f'gear-{name}-under.png', ski, (0.2, -1, 0.3), width=1800)
    ski = [parts['skiSL']]
    vgpm.render(os.path.join(folder, 'gear-binding.png'), (0.04, 0.05, 0), (0.5, 0.55, 1), 0.75, (1300, 800), ski)
    vgpm.render(os.path.join(folder, 'gear-binding-back.png'), (0.04, 0.05, 0), (-0.6, 0.5, -1), 0.75, (1300, 800), ski)
    vgpm.render(os.path.join(folder, 'gear-tip.png'), (0.98, 0.04, 0), (0.6, 0.6, 1), 0.6, (1300, 800), ski)
    vgpm.render(os.path.join(folder, 'gear-tail.png'), (-0.72, 0.03, 0), (-0.6, 0.6, 1), 0.5, (1300, 800), ski)
    pole = [parts['pole'], parts['poleGuard']]
    P('gear-pole.png', pole, (0.4, 0.1, 1), width=500)
    vgpm.render(os.path.join(folder, 'gear-grip.png'), (0.02, 0.0, 0), (0.5, 0.3, 1), 0.3, (900, 900), pole)
    vgpm.render(os.path.join(folder, 'gear-grip-front.png'), (0.02, 0.0, 0), (1, 0.3, -0.6), 0.3, (900, 900), pole)
    vgpm.render(os.path.join(folder, 'gear-basket.png'), (0, POLE_TIP + 0.06, 0), (0.5, 0.4, 1), 0.2, (900, 900), [parts['pole']])
