# The ski and its binding, in the ski group's frame: +x towards the tip, +y up, the boot's ankle above the origin.
# The ski is 1.0 m behind the binding and 1.5 m in front, as in the game (its running surface follows the same curve
# as the game's own ski, so it sits on the snow and in the track as before).

import math
import vgpm
from vgpm import Builder, Curve, clamp, material

TAIL = 1.0
TIP = 1.5
WIDTH = 0.105


def base_y(x):
    """The running surface: a little camber, a long shovel at the tip and a slight lift at the tail."""
    y = 0.012 * math.sin(math.pi * clamp((x + TAIL) / (TAIL + TIP)))
    start = TIP - 0.62
    if x > start:
        r = (x - start) / 0.62
        y += 0.17 * r * r * (0.35 + 0.65 * r)
    lift = -TAIL + 0.35
    if x < lift:
        n = (lift - x) / 0.35
        y += 0.035 * n * n
    return y


# thick under the foot, thin at both ends
thickness = Curve([(-1.0, 0.009), (-0.7, 0.015), (-0.25, 0.024), (0.35, 0.024), (0.9, 0.015), (1.3, 0.009), (1.5, 0.006)])


def top_y(x):
    return base_y(x) + thickness(x)


def half_width(x):
    u = (x + TAIL) / (TAIL + TIP)
    w = WIDTH * (0.92 + 0.12 * (abs(u - 0.5) * 2) ** 3) / 2
    # the tip closes to a blunt point, the tail is cut square with rounded corners
    s = clamp((x - (TIP - 0.15)) / 0.15)
    w *= max(0.0, 1 - s ** 2.6) ** 0.5
    t = clamp((x + TAIL) / 0.035)
    w *= 0.72 + 0.28 * math.sin(t * math.pi / 2)
    return max(w, 0.004)


def stations():
    xs = []
    xs += [-TAIL + 0.035 * k / 5 for k in range(5)]
    xs += [-TAIL + 0.035 + (0.35 - 0.035) * k / 5 for k in range(5)]
    xs += [-TAIL + 0.35 + (TIP - 0.62 + TAIL - 0.35) * k / 12 for k in range(12)]
    xs += [TIP - 0.62 + (0.62 - 0.15) * k / 10 for k in range(10)]
    xs += [TIP - 0.15 + 0.15 * (1 - (1 - k / 9) ** 1.7) for k in range(10)]
    return xs


def build_ski():
    paint = material('ski', 'paint', '#f7c81c')
    b = Builder()
    rows = []
    chamfer = 0.0025
    for x in stations():
        h = half_width(x)
        y0 = base_y(x)
        y1 = y0 + thickness(x)
        c = min(chamfer, h * 0.4, (y1 - y0) * 0.4)
        slant = min(0.003, h * 0.3)
        # round the section: base left to right, up the right side, back across the top, down the left side
        rows.append([
            (x, y0, -(h - slant)), (x, y0, h - slant),
            (x, y1 - c, h), (x, y1, h - c),
            (x, y1, -(h - c)), (x, y1 - c, -h),
        ])
    ids = b.grid(rows, paint, closed=True)
    b.cap(ids[0], paint)
    b.cap(ids[-1], paint, flip=True)
    return b.to_object('ski', sharp=38)


def build_binding():
    """A toe clamp on a plate and a ribbed heel pad with side rails: what a jumping binding looks like from a few
    metres away."""
    black = material('binding-black', 'solid', '#1b1e24')
    dark = material('binding-dark', 'solid', '#30363f')
    metal = material('binding-metal', 'solid', '#aab3bf')
    red = material('binding-red', 'solid', '#c8102e')
    t = top_y(0.08)
    parts = []

    def box(name, lo, hi, mat, bevel=0.0015):
        o = vgpm.cuboid(name, lo, hi, mat)
        if bevel:
            vgpm.bevel(o, bevel, segments=1)
        parts.append(o)
        return o

    # the plate everything is screwed to
    box('plate', (-0.12, t - 0.004, -0.039), (0.25, t + 0.006, 0.039), black, 0.002)
    # toe unit: a base, two cheeks that hold the sole, a bail over the toe and a lever in front
    box('toe-base', (0.144, t + 0.004, -0.045), (0.238, t + 0.013, 0.045), dark)
    for s in (-1, 1):
        z0, z1 = sorted((s * 0.041, s * 0.048))
        cheek = box(f'cheek{s}', (0.152, t + 0.006, z0), (0.226, t + 0.034, z1), metal, 0)
        # the cheeks are lower at the back
        vgpm.transform(cheek, lambda p: (p[0], p[1] - 0.014 * clamp((0.191 - p[0]) / 0.04) if p[1] > t + 0.02 else p[1], p[2]))
        vgpm.bevel(cheek, 0.0015, segments=1)
        rail = box(f'heel-rail{s}', (-0.104, t + 0.004, z0), (-0.038, t + 0.021, z1), metal, 0)
        vgpm.transform(rail, lambda p: (p[0], p[1] - 0.009 * clamp((p[0] + 0.07) / 0.03) if p[1] > t + 0.012 else p[1], p[2]))
        vgpm.bevel(rail, 0.0015, segments=1)
    box('bail', (0.202, t + 0.032, -0.048), (0.216, t + 0.041, 0.048), metal)
    lever = box('lever', (0.0, -0.0035, -0.017), (0.075, 0.0035, 0.017), red, 0.0015)
    a = math.radians(-24)
    vgpm.transform(lever, lambda p: (0.212 + p[0] * math.cos(a) - p[1] * math.sin(a), t + 0.04 + p[0] * math.sin(a) + p[1] * math.cos(a), p[2]))
    # heel: a ribbed pad
    box('heel-pad', (-0.118, t - 0.004, -0.043), (-0.026, t + 0.006, 0.043), dark, 0.002)
    for k in range(5):
        x = -0.108 + k * 0.018
        box(f'rib{k}', (x, t + 0.005, -0.036), (x + 0.008, t + 0.009, 0.036), black, 0.001)
    return vgpm.join(parts, 'binding')


def build():
    ski = build_ski()
    binding = build_binding()
    vgpm.finish(binding, 40)
    obj = vgpm.join([ski, binding], 'ski')
    return {'ski': obj}
