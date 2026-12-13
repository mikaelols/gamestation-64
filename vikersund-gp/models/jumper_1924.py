# The ski jumper of Chamonix 1924 (vikersund-gp/CHAMONIX.md, section 10.2), on the game's own rig: every part has
# the name, the frame and the joints of the part it replaces in jumper.vgm and skis.vgm (body.py, skis.py), so
# mods/jumper-models.js can swap them in for the event and back.
#
#   head      a bare face under a white knitted cap with a turned-up brim, the ears covered
#   lens      nothing to see: a sliver inside the head, so a swap by name leaves no goggles in the air
#   chest     a thick wool sweater with a roll collar and a ribbed hem, a little loose at the waist
#   hips, thigh   wool breeches, full at the thigh, gathered at the knee
#   shin      a long knitted stocking, a sock turned down over the boot
#   upperArm, foreArm   the sweater's sleeves; a wool mitten with a gauntlet
#   boot      a low leather lace-up boot with a square toe and a welted sole
#   ski       a wooden ski, 2.40 m by 9 cm: a long upturned tip with a small point, a ridge along the top, three
#             grooves under it, and a Huitfeldt binding (a toe iron, a toe strap, a heel strap with a buckle)
#
# The rules are the jumper's (README, "The models"): limbs and the boot once, for the right side; a ball at every
# joint; `paint` takes the part's picture from mods/jumper-kit.js, `solid` keeps its own colour, `second` is the
# face; no texture coordinates. What is `solid` here is what is the same whatever the nation: the leather, the
# irons, the mitten, the turned-down sock.

import math
import os
import bpy
from mathutils import Matrix, Vector
import vgpm
import body
from vgpm import Builder, Curve, Kit, ring, clamp, lerp, smoothstep, material
from body import THIGH, SHIN, UPPER_ARM, FORE_ARM, ANKLE_H, HIP_HALF, WAIST_Y, CHEST_Y, SHOULDER_Y, SHOULDER_HALF, HEAD_Y, HC, tube, curl

# no part may have more than the part it replaces by a quarter (jumper.vgm and skis.vgm as they are built)
BUDGET = {'hips': 960, 'chest': 1260, 'head': 3355, 'lens': 100, 'thigh': 760, 'shin': 760, 'upperArm': 560, 'foreArm': 1670,
          'boot': 1540, 'ski': 1395}

# the ski, in the ski group's frame: the ankle is above the origin
TAIL = -1.0
TIP = 1.4
SKI_WIDTH = 0.09
SHOVEL = 0.52  # how much of the front is the upturned tip
RISE = 0.21  # how high the tip stands
GROOVES = (-0.024, 0.0, 0.024)

# heights a painter may want (mods/jumper-kit.js)
MITTEN_CUFF = -0.195  # on the forearm: the top of the mitten's gauntlet, over the sleeve
SOCK = (-0.392, -0.332)  # on the shin: the turned-down sock, from and to
CAP_BRIM = 0.042  # how high the cap's turned-up brim is


def M():
    P = lambda name, colour: material('j24-' + name, 'paint', colour)
    S = lambda name, colour: material('j24-' + name, 'solid', colour)
    return dict(
        sweater=P('sweater', '#e0762a'), rib=P('rib', '#cf6a22'), breeches=P('breeches', '#3b3f4b'), stocking=P('stocking', '#8d9199'),
        cap=P('cap', '#f1efe8'), brim=P('brim', '#e2dfd4'), wood=P('wood', '#b98445'), wood_side=P('wood-side', '#9a6c36'),
        skin=material('j24-skin', 'second', '#e2b294'),
        sock=S('sock', '#e4ddc8'), mitten=S('mitten', '#d9d3c2'), gauntlet=S('gauntlet', '#c4bca6'),
        leather=S('leather', '#6b4326'), strap=S('strap', '#553419'), sole=S('sole', '#3a2616'), lace=S('lace', '#1d1712'),
        iron=S('iron', '#8e949c'), groove=S('groove', '#5d4020'),
    )


# ---------- the ski ----------

def base_y(x):
    """The running surface: a little camber, a long shovel, a slight lift at the tail."""
    y = 0.012 * math.sin(math.pi * clamp((x - TAIL) / (TIP - TAIL)))
    start = TIP - SHOVEL
    if x > start:
        r = (x - start) / SHOVEL
        y += RISE * r * r * (0.3 + 0.7 * r)
    lift = TAIL + 0.3
    if x < lift:
        n = (lift - x) / 0.3
        y += 0.02 * n * n
    return y


thickness = Curve([(TAIL, 0.010), (TAIL + 0.3, 0.017), (-0.25, 0.026), (0.30, 0.026), (TIP - 0.55, 0.016), (TIP - 0.2, 0.010), (TIP, 0.007)])


def top_y(x):
    return base_y(x) + thickness(x)


def half_width(x):
    u = (x - TAIL) / (TIP - TAIL)
    w = SKI_WIDTH * (0.93 + 0.1 * (abs(u - 0.5) * 2) ** 3) / 2
    widest = TIP - 0.30
    s = clamp((x - widest) / (TIP - widest))
    w *= 1 - 0.88 * s ** 1.6  # a long tip that closes to a small point
    t = clamp((x - TAIL) / 0.03)
    w *= 0.82 + 0.18 * math.sin(t * math.pi / 2)
    return max(w, 0.005)


SOLE_Y = round(top_y(0.05) + 0.005, 4)  # under the boot's sole: the ski and the toe iron's plate


def stations():
    xs = [TAIL + 0.03 * k / 2 for k in range(2)]
    xs += [TAIL + 0.03 + (0.3 - 0.03) * k / 3 for k in range(3)]
    flat_end = TIP - SHOVEL
    xs += [TAIL + 0.3 + (flat_end - TAIL - 0.3) * k / 10 for k in range(10)]
    xs += [flat_end + (SHOVEL - 0.30) * k / 5 for k in range(5)]
    xs += [TIP - 0.30 + 0.30 * (1 - (1 - k / 9) ** 1.5) for k in range(10)]
    return xs


def band(b, pts, wide, thick, mat, across=(0, 1, 0)):
    """A flat strap through points: `wide` along `across` (as nearly as its run allows), `thick` the other way."""
    pts = [Vector(q) for q in pts]
    rows = []
    for k, q in enumerate(pts):
        t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
        a = Vector(across)
        a = (a - t * a.dot(t)).normalized()
        n = t.cross(a)
        rows.append([tuple(q + a * (wide / 2 * sa) + n * (thick / 2 * sn)) for sa, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    ids = b.grid(rows, mat, closed=True)
    b.cap(ids[0], mat)
    b.cap(ids[-1], mat, flip=True)


def build_ski(m):
    b = Builder()
    rows = []
    for x in stations():
        h = half_width(x)
        y0 = base_y(x)
        y1 = y0 + thickness(x)
        c = min(0.004, h * 0.4, (y1 - y0) * 0.4)
        hs = h * 0.3
        ridge = 0.003 * clamp(h / 0.02)
        # round the section: the base, up the right side, over the ridged top, down the left side
        rows.append([(x, y0, -h), (x, y0, h), (x, y1 - c, h), (x, y1, h - c), (x, y1 + ridge, hs), (x, y1 + ridge, -hs), (x, y1, -(h - c)), (x, y1 - c, -h)])
    side = m['wood_side']
    ids = b.grid(rows, lambda r, c: [side, side, m['wood'], m['wood'], m['wood'], m['wood'], m['wood'], side][c], closed=True)
    b.cap(ids[0], side)
    b.cap(ids[-1], side, flip=True)
    # three grooves under it: dark lines just under the running surface, along the part that lies on the snow
    xs = [x for x in stations() if TAIL + 0.1 < x < TIP - SHOVEL + 0.01]  # at the ski's own sections, so they follow it
    for z in GROOVES:
        g = [[(x, base_y(x) - 0.0012, z + dz) for dz in (-0.0035, 0.0035)] for x in xs]
        b.grid(g, m['groove'], closed=False)
    kit = Kit()
    kit.built(b, sharp=38, fix_normals=False)
    # the small point at the tip
    y = base_y(TIP) + 0.004
    kit.box((TIP - 0.012, y - 0.006, -0.006), (TIP + 0.016, y + 0.01, 0.006), m['wood'], 0.002)
    huitfeldt(kit, m)
    return kit.done('ski')


def huitfeldt(kit, m):
    """The Huitfeldt binding: an iron through the ski with an ear up each side of the boot's toe, a leather strap
    over the toe between the ears, and a long strap from the ears round the heel, buckled on the outside."""
    iron, strap = m['iron'], m['strap']
    t = SOLE_Y - 0.005
    s = SOLE_Y
    kit.box((0.085, t - 0.001, -0.054), (0.185, s, 0.054), iron, 0.001)
    kit.box((-0.1, t - 0.001, -0.04), (-0.02, s, 0.04), iron, 0.001)  # the heel plate
    for side in (-1, 1):
        z0, z1 = sorted((side * 0.053, side * 0.057))
        ear = kit.box((0.1, t, z0), (0.176, s + 0.046, z1), iron, 0)
        # the ears are lower towards the heel, and rounded at the front
        vgpm.transform(ear, lambda p: (p[0], p[1] - 0.02 * clamp((0.14 - p[0]) / 0.04) - 0.012 * clamp((p[0] - 0.16) / 0.016) if p[1] > s + 0.02 else p[1], p[2]))
        vgpm.bevel(ear, 0.001, segments=1)
    b = Builder()
    # the toe strap, over the boot's toe from ear to ear
    band(b, [(0.15, s + 0.03, -0.059), (0.15, s + 0.052, -0.052), (0.15, s + 0.058, -0.03), (0.15, s + 0.059, 0.03), (0.15, s + 0.052, 0.052), (0.15, s + 0.03, 0.059)],
         0.022, 0.004, strap, across=(1, 0, 0))
    # the heel strap: from each ear back along the boot and round its heel
    side_run = lambda z: [(0.135, s + 0.026, z * 0.059), (0.06, s + 0.036, z * 0.057), (-0.02, s + 0.047, z * 0.056), (-0.075, s + 0.054, z * 0.047),
                          (-0.102, s + 0.056, z * 0.03)]
    run = side_run(1) + [(-0.112, s + 0.056, 0.0)] + side_run(-1)[::-1]
    band(b, run, 0.018, 0.004, strap)
    piece = b.to_object('straps', sharp=40)
    kit.add(piece)
    kit.box((0.0, s + 0.031, 0.057), (0.03, s + 0.055, 0.062), iron, 0.001)  # the buckle


# ---------- legs ----------

def build_thigh(m):
    keys = [
        ring(-THIGH, f=0.076, b=0.070, o=0.073, i=0.069, cx=0.004),  # the knee: the breeches are gathered here
        ring(-0.40, f=0.086, b=0.076, o=0.080, i=0.073, cx=0.006),
        ring(-0.33, f=0.096, b=0.086, o=0.088, i=0.079, cx=0.007),
        ring(-0.25, f=0.104, b=0.096, o=0.095, i=0.083, cx=0.008),
        ring(-0.16, f=0.108, b=0.102, o=0.098, i=0.086, cx=0.007),
        ring(-0.08, f=0.106, b=0.104, o=0.098, i=0.088, cx=0.003),
        ring(0.0, f=0.098, b=0.102, o=0.094, i=0.088),  # the hip
    ]
    return tube('thigh', keys, 16, 12, m['breeches'], bottom=0.066, top=0.09)


def build_shin(m):
    lo, hi = SOCK
    keys = [
        ring(-SHIN, f=0.050, b=0.052, o=0.049, i=0.048),  # the ankle
        ring(lo - 0.004, f=0.049, b=0.052, o=0.048, i=0.047),
        ring(lo + 0.004, f=0.060, b=0.064, o=0.059, i=0.058),  # the sock, turned down in a roll
        ring((lo + hi) / 2, f=0.063, b=0.067, o=0.062, i=0.061),
        ring(hi - 0.004, f=0.060, b=0.065, o=0.059, i=0.058),
        ring(hi + 0.004, f=0.050, b=0.057, o=0.050, i=0.049),
        ring(-0.25, f=0.053, b=0.068, o=0.056, i=0.055),
        ring(-0.16, f=0.056, b=0.074, o=0.060, i=0.059),  # the calf
        ring(-0.07, f=0.059, b=0.066, o=0.059, i=0.057),
        ring(0.0, f=0.062, b=0.060, o=0.060, i=0.058),  # the knee
    ]
    ys = [-SHIN, lo - 0.004, lo + 0.004, (lo + hi) / 2, hi - 0.004, hi + 0.004, -0.29, -0.25, -0.205, -0.16, -0.115, -0.07, -0.035, 0.0]
    mat = lambda q: m['sock'] if lo - 0.006 < q[1] < hi + 0.002 else m['stocking']
    return tube('shin', keys, 16, ys, mat, bottom=0.05, top=0.056)


def build_boot(m):
    """The low leather boot, standing on the ski: laced over the instep, a square toe, a welted sole."""
    turn = lambda q: (q[1], q[0], -q[2])  # built lying down, from heel to toe
    floor = SOLE_Y + 0.012
    shape = [  # x along the ski, the top of the boot there, half its width, how square its underside is
        (-0.098, 0.108, 0.030, 3.0), (-0.084, 0.150, 0.043, 2.8), (-0.05, 0.168, 0.051, 2.7), (-0.005, 0.168, 0.052, 2.7),
        (0.03, 0.150, 0.051, 3.0), (0.07, 0.122, 0.050, 3.4), (0.11, 0.104, 0.050, 4.0), (0.15, 0.094, 0.050, 4.5),
        (0.182, 0.088, 0.049, 5.5), (0.2, 0.083, 0.046, 6.0),
    ]
    keys = [ring(x, f=(top - floor) / 2, o=w, cx=(top + floor) / 2, p=2.4, pb=pb) for x, top, w, pb in shape]
    b = Builder()
    tube('upper', keys, 18, 13, m['leather'], bottom=0.008, top=0.006, deform=turn, builder=b)
    # the sole: a welt that stands out all round, square at the toe
    sole = [ring(x, f=0.008, o=w, cx=SOLE_Y + 0.008, p=8.0)
            for x, w in [(-0.106, 0.034), (-0.085, 0.046), (0.0, 0.054), (0.1, 0.055), (0.185, 0.054), (0.208, 0.051)]]
    tube('sole', sole, 12, 8, m['sole'], bottom=0.002, top=0.002, deform=turn, builder=b)
    kit = Kit()
    kit.add(b.to_object('boot', sharp=42))
    top = Curve([(x, t) for x, t, _, _ in shape])
    for x in (0.028, 0.052, 0.076, 0.1, 0.124):  # the laces
        kit.box((x - 0.004, top(x) - 0.006, -0.019), (x + 0.004, top(x) + 0.0025, 0.019), m['lace'])
    return kit.done('boot')


# ---------- body ----------

def build_hips(m):
    keys = [
        ring(-0.105, f=0.084, b=0.096, o=0.120, p=2.3),
        ring(-0.06, f=0.104, b=0.120, o=0.166, p=2.5),
        ring(0.0, f=0.112, b=0.126, o=0.180, p=2.6),
        ring(0.06, f=0.113, b=0.120, o=0.174, p=2.5),
        ring(0.12, f=0.110, b=0.106, o=0.160, p=2.4),
        ring(0.18, f=0.106, b=0.099, o=0.151, p=2.3),
        ring(0.27, f=0.100, b=0.095, o=0.144, p=2.3),  # up under the sweater
    ]
    return tube('hips', keys, 24, 10, m['breeches'], bottom=0.045, top=0.04)


HEM = -0.15  # the sweater's lower edge, on the chest


def build_chest(m):
    keys = [
        ring(HEM, f=0.113, b=0.107, o=0.161, p=2.3),  # the ribbed hem
        ring(-0.118, f=0.115, b=0.108, o=0.163, p=2.3),
        ring(-0.100, f=0.123, b=0.115, o=0.171, p=2.3),  # the sweater blouses over it
        ring(-0.04, f=0.124, b=0.116, o=0.173, p=2.3),
        ring(0.06, f=0.130, b=0.121, o=0.185, p=2.4),
        ring(0.12, f=0.136, b=0.127, o=0.197, p=2.5),
        ring(0.17, f=0.126, b=0.124, o=0.206, p=2.7),  # the shoulder line
        ring(0.215, f=0.108, b=0.112, o=0.197, p=3.0),
        ring(0.25, f=0.088, b=0.098, o=0.166, p=2.8),
        ring(0.275, f=0.074, b=0.084, o=0.122, p=2.4),
        ring(0.290, f=0.069, b=0.076, o=0.088, cx=0.002, p=2.1),
        ring(0.300, f=0.079, b=0.084, o=0.090, cx=0.003),  # the roll collar
        ring(0.326, f=0.084, b=0.088, o=0.093, cx=0.004),
        ring(0.352, f=0.079, b=0.083, o=0.087, cx=0.005),
        ring(0.364, f=0.066, b=0.071, o=0.073, cx=0.005),
    ]
    ys = [HEM, -0.134, -0.118, -0.100, -0.07, -0.03, 0.02, 0.07, 0.12, 0.17, 0.195, 0.215, 0.235, 0.255, 0.272, 0.286, 0.294, 0.302,
          0.314, 0.326, 0.340, 0.352, 0.364]

    def collar(q):  # lower at the throat than at the neck
        x, y, z = q
        return (x, y - clamp((y - 0.29) / 0.05) * x * 0.4, z) if y > 0.29 else q

    mat = lambda q: m['rib'] if q[1] < -0.119 or q[1] > 0.295 else m['sweater']
    return tube('chest', keys, 24, ys, mat, bottom=0.04, top=0, deform=collar)


# ---------- arms ----------

def build_upper_arm(m):
    keys = [
        ring(-UPPER_ARM, f=0.054, b=0.057, o=0.054, i=0.053),  # the elbow
        ring(-0.24, f=0.057, b=0.058, o=0.056, i=0.054),
        ring(-0.15, f=0.063, b=0.063, o=0.060, i=0.056),
        ring(-0.07, f=0.066, b=0.067, o=0.068, i=0.059),
        ring(0.0, f=0.067, b=0.069, o=0.071, i=0.062),  # the shoulder
    ]
    return tube('upperArm', keys, 14, 9, m['sweater'], bottom=0.054, top=0.068)


def build_fore_arm(m):
    b = Builder()
    wrist = -FORE_ARM
    cuff = MITTEN_CUFF
    keys = [
        ring(wrist + 0.004, f=0.036, b=0.034, o=0.030, i=0.030),
        ring(cuff - 0.03, f=0.042, b=0.040, o=0.037, i=0.037),  # the mitten's gauntlet, over the sleeve
        ring(cuff - 0.004, f=0.047, b=0.045, o=0.043, i=0.043),
        ring(cuff + 0.004, f=0.042, b=0.041, o=0.039, i=0.039),
        ring(-0.12, f=0.049, b=0.048, o=0.047, i=0.046),
        ring(-0.05, f=0.053, b=0.054, o=0.053, i=0.051),
        ring(0.0, f=0.054, b=0.056, o=0.054, i=0.053),  # the elbow
    ]
    mat = lambda q: m['gauntlet'] if q[1] < cuff else m['sweater']
    tube('arm', keys, 14, 7, mat, bottom=0.004, top=0.054, extra=(cuff - 0.004, cuff + 0.004, cuff - 0.03), builder=b)

    # the mitten: the four fingers in one, a little curled, the palm towards the body (-z), the thumb forward
    def bend(q):
        return curl(curl(q, wrist - 0.075, 3.2, 0.0), wrist - 0.02, 2.0, 0.0)

    hand = [
        ring(wrist - 0.150, f=0.031, b=0.030, o=0.014, i=0.015, p=2.4),
        ring(wrist - 0.120, f=0.042, b=0.040, o=0.017, i=0.019, p=2.6),
        ring(wrist - 0.075, f=0.046, b=0.043, o=0.019, i=0.022, p=2.6),
        ring(wrist - 0.035, f=0.044, b=0.040, o=0.021, i=0.023, p=2.5),
        ring(wrist + 0.01, f=0.034, b=0.032, o=0.026, i=0.026, p=2.3),
    ]
    tube('hand', hand, 12, 9, m['mitten'], bottom=0.016, top=None, deform=bend, builder=b)
    a = math.radians(36)
    base = (0.03, wrist - 0.022, -0.006)

    def thumb_at(q):
        x, y, z = q
        return (base[0] + x * math.cos(a) - y * math.sin(a), base[1] + x * math.sin(a) + y * math.cos(a), base[2] + z)

    thumb = [ring(-0.066, f=0.0125, o=0.012), ring(-0.03, f=0.015, o=0.014), ring(0.0, f=0.017, o=0.0155)]
    tube('thumb', thumb, 8, 4, m['mitten'], bottom=0.012, top=0.008, deform=lambda q: bend(thumb_at(q)), builder=b)
    return b.to_object('foreArm', sharp=42)


# ---------- head ----------

SKULL = -0.011  # the cap lies this far inside where the modern helmet's shell is


def cap_rim(theta):
    """The cap's lower edge: over the brow, down over the ears, lowest at the neck."""
    d = abs(math.degrees(math.atan2(math.sin(theta), math.cos(theta))))
    return lerp(lerp(0.082, 0.03, smoothstep(28, 92, d)), 0.008, smoothstep(100, 180, d))


def on_cap(theta, y, grow=0.0):
    x, yy, z = body.on_helmet(theta, y, SKULL + grow)
    soft = max(0.0, y - 0.14)  # the crown is soft: it sits a little back
    return (x - soft * 0.3, yy + soft * 0.1, z)


def build_cap(b, m):
    n = 28
    thetas = [2 * math.pi * k / n for k in range(n)]
    level = 0.116
    rows = [[on_cap(t, cap_rim(t)) for t in thetas], [on_cap(t, lerp(level, cap_rim(t), 0.5)) for t in thetas]]
    rows += [[on_cap(t, y) for t in thetas] for y in (level, 0.14, 0.163, 0.183, 0.196)]
    ids = b.grid(rows, m['cap'], closed=True)
    b.fan(ids[-1], (HC - 0.019, 0.21, 0.0), m['cap'])
    # the turned-up brim: from under the cap's edge, out, up its outside and back in over its top
    profile = [(-0.007, -0.022), (-0.007, 0.0), (-0.005, 0.008), (0.004, 0.0115), (CAP_BRIM - 0.008, 0.0115), (CAP_BRIM - 0.002, 0.008), (CAP_BRIM, 0.0015)]
    brim = [[on_cap(t, cap_rim(t) + dy, g) for t in thetas] for dy, g in profile]
    b.grid(brim, m['brim'], closed=True)


def build_head(m):
    b = Builder()
    body.build_face(b, m)
    build_cap(b, m)
    return b.to_object('head', sharp=48, fix_normals=False)


def build_lens(m):
    """No goggles in 1924. The part is a sliver inside the skull, where nothing shows it."""
    b = Builder()
    for flip in (False, True):
        ids = [b.vert(q) for q in [(HC - 0.002, 0.05, -0.002), (HC + 0.002, 0.05, -0.002), (HC + 0.002, 0.05, 0.002), (HC - 0.002, 0.05, 0.002)]]
        b.face(ids[::-1] if flip else ids, m['skin'])
    return b.to_object('lens', sharp=60, merge=0, fix_normals=False)


# ---------- everything ----------

def build():
    m = M()
    parts = {
        'hips': build_hips(m),
        'chest': build_chest(m),
        'head': build_head(m),
        'lens': build_lens(m),
        'thigh': build_thigh(m),
        'shin': build_shin(m),
        'upperArm': build_upper_arm(m),
        'foreArm': build_fore_arm(m),
        'boot': build_boot(m),
        'ski': build_ski(m),
    }
    meta = {'jumper1924': {
        'lens': 'hidden',  # the part is a sliver inside the head: hide the lens mesh or swap it, either works
        'ski': [TAIL, TIP], 'skiWidth': SKI_WIDTH, 'sole': SOLE_Y, 'grooves': list(GROOVES),
        'mittenCuff': MITTEN_CUFF, 'sock': list(SOCK), 'hem': HEM, 'capBrim': CAP_BRIM,
        'poses': {name: POSES[name] for name in POSES},
    }}
    return parts, meta


# ---------- check pictures: the jumper put together the way the game's rig does it ----------
#
# The game's rig (function `apply` in the bundle): the pelvis has a place and a pitch; the waist joint sits WAIST_Y
# above it and takes 0.45 of the chest's bend, the chest joint CHEST_Y above that takes the rest; the head sits HEAD_Y
# above the chest. A ski has a place and a pitch, the ankle is ANKLE_H above its origin, and the leg is solved from
# hip to ankle with the knee forward. An arm hangs from its shoulder.
#
# A pose: pelvis (x, y), pelv and chest (degrees forward), head (degrees up), skis: for the right and the left
# (x, y, pitch up in degrees), z: each ski's distance from the middle, arms: for the right and the left (degrees
# round the shoulder from hanging: 90 is forward, 180 up; degrees out to the side; the elbow's bend).

R = lambda axis, degrees: Matrix.Rotation(math.radians(degrees), 3, axis)
MIRROR = Matrix(((1, 0, 0), (0, 1, 0), (0, 0, -1)))
TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
STAND_Y = ANKLE_H + SHIN + THIGH - 0.004
FLIGHT = dict(pelvis=(0.215, 0.955), pelv=10, chest=8, head=12, skis=((0, 0, 0), (0, 0, 0)), z=0.105)

POSES = {
    'stand': dict(pelvis=(0.0, STAND_Y), pelv=0, chest=0, head=0, skis=((0, 0, 0), (0, 0, 0)), z=0.1, arms=((0, 7, 6), (0, 7, 6))),
    # the upright flight (4.4): the body 75 degrees from the skis, a lean from the ankles, the knees bent 15 degrees
    'flight-up': dict(FLIGHT, arms=((168, 10, 4), (168, 10, 4))),
    'flight-down': dict(FLIGHT, arms=((-28, 12, 4), (-28, 12, 4))),
    # the 1920s crouch: bent at the knees and the waist, the back at 45 degrees, the hands at the knees
    'crouch': dict(pelvis=(-0.12, 0.75), pelv=27, chest=18, head=34, skis=((0, 0, 0), (0, 0, 0)), z=0.1, arms=((38, 6, 22), (38, 6, 22))),
    # the telemark: the right ski a boot and a half ahead, the left knee low, the arms out
    'telemark': dict(pelvis=(0.03, 0.74), pelv=8, chest=6, head=6, skis=((0.33, 0, 0), (-0.27, 0, 0)), z=0.1, arms=((12, 74, 8), (-6, 78, 8))),
}


def frame(down, forward):
    """A rotation whose -y points along `down` and whose x is as near `forward` as that allows."""
    y = -Vector(down).normalized()
    z = Vector(forward).cross(y).normalized()
    x = y.cross(z)
    return Matrix((x, y, z)).transposed()


def put(shown, obj, rot, at, mirror=False):
    o = bpy.data.objects.new(f'pose-{obj.name}', obj.data)
    bpy.context.scene.collection.objects.link(o)
    r = rot @ MIRROR if mirror else rot
    mat = (TO_BLENDER @ r @ TO_BLENDER.transposed()).to_4x4()
    mat.translation = Vector(vgpm.g2b(at))
    o.matrix_world = mat
    shown.append(o)
    return o


def pose(parts, p):
    """Instances of every part, placed as the pose says. Returns (the objects, where the joints are)."""
    shown = []
    pelvis = Vector((p['pelvis'][0], p['pelvis'][1], 0))
    rp = R('Z', -p['pelv'])
    put(shown, parts['hips'], rp, pelvis)
    rw = rp @ R('Z', -p['chest'] * 0.45)
    rc = rw @ R('Z', -p['chest'] * 0.55)
    waist = pelvis + rp @ Vector((0, WAIST_Y, 0))
    chest = waist + rw @ Vector((0, CHEST_Y, 0))
    put(shown, parts['chest'], rc, chest)
    rh = rc @ R('Z', p['head'])
    neck = chest + rc @ Vector((0, HEAD_Y, 0))
    put(shown, parts['head'], rh, neck)
    put(shown, parts['lens'], rh, neck)
    joints = {'pelvis': pelvis, 'waist': waist, 'chest': chest, 'neck': neck}
    for k, side in enumerate((1, -1)):
        left = side < 0
        x, y, pitch = p['skis'][k]
        rs = R('Z', pitch)
        at = Vector((x, y, side * p['z']))
        put(shown, parts['ski'], rs, at)
        put(shown, parts['boot'], rs, at, left)
        ankle = at + rs @ Vector((0, ANKLE_H, 0))
        hip = pelvis + rp @ Vector((0, 0, side * HIP_HALF))
        d = ankle - hip
        dist = min(d.length, (THIGH + SHIN) * 0.985)
        along = d.normalized()
        ankle = hip + along * dist
        fwd = Vector((1, 0, 0))
        perp = (fwd - along * fwd.dot(along)).normalized()
        c = (THIGH ** 2 + dist ** 2 - SHIN ** 2) / (2 * THIGH * dist)
        knee = hip + along * (THIGH * c) + perp * (THIGH * math.sqrt(max(0.0, 1 - c * c)))
        put(shown, parts['thigh'], frame(knee - hip, fwd), hip, left)
        put(shown, parts['shin'], frame(ankle - knee, fwd), knee, left)
        swing, out, elbow = p['arms'][k]
        ru = R('Z', swing) @ R('X', -out)
        ru = rc @ (MIRROR @ ru @ MIRROR if left else ru)
        shoulder = chest + rc @ Vector((0, SHOULDER_Y, side * SHOULDER_HALF))
        put(shown, parts['upperArm'], ru, shoulder, left)
        elbow_at = shoulder + ru @ Vector((0, -UPPER_ARM, 0))
        put(shown, parts['foreArm'], ru @ R('Z', elbow), elbow_at, left)
        tag = 'L' if left else 'R'
        joints.update({'hip' + tag: hip, 'knee' + tag: knee, 'ankle' + tag: ankle, 'shoulder' + tag: shoulder, 'elbow' + tag: elbow_at})
    return shown, joints


def check_pictures(parts, folder):
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        if name != 'lens':
            P(f'j24-part-{name}.png', [parts[name]], (1, 0.3, 0.75), width=800)
    ski = [parts['ski']]
    P('j24-ski-side.png', ski, (0, 0.1, 1), width=1800)
    P('j24-ski-top.png', ski, (0, 1, 0.001), width=1800)
    P('j24-ski-under.png', ski, (0, -1, 0.001), width=1800)
    vgpm.render(os.path.join(folder, 'j24-binding.png'), (0.05, 0.07, 0), (0.5, 0.55, 1), 0.6, (1300, 800), ski + [parts['boot']])
    vgpm.render(os.path.join(folder, 'j24-binding-in.png'), (0.05, 0.07, 0), (-0.5, 0.45, -1), 0.6, (1300, 800), ski + [parts['boot']])
    vgpm.render(os.path.join(folder, 'j24-ski-tip.png'), (TIP - 0.22, 0.1, 0), (0.6, 0.6, 1), 0.7, (1300, 800), ski)
    P('j24-part-foreArm-in.png', [parts['foreArm']], (0.5, -0.1, -1), width=700)

    close = 0.62
    for name, p in POSES.items():
        shown, j = pose(parts, p)
        figure = [o for o in shown if not o.name.startswith('pose-ski')]
        for file, d in (('side', (0.02, 0.05, 1)), ('front', (1, 0.1, 0.12)), ('q', (1, 0.3, 0.8)), ('back', (-1, 0.25, 0.5)), ('left', (0.3, 0.15, -1))):
            P(f'j24-{name}-{file}.png', figure, d, width=1000, margin=1.15, show=shown)
        # close on every joint, from two sides each
        mid = lambda a, c: tuple((j[a] + j[c]) / 2)
        shots = [
            ('hips-side', mid('pelvis', 'waist'), (0, 0.05, 1)), ('hips-back', mid('pelvis', 'waist'), (-1, 0.3, 0.45)),
            ('hips-under', tuple(j['pelvis']), (0.5, -0.6, 0.7)), ('hips-front', mid('pelvis', 'waist'), (1, 0.2, -0.5)),
            ('shoulder-front', tuple(j['shoulderR']), (1, 0.3, 0.6)), ('shoulder-back', tuple(j['shoulderR']), (-0.7, 0.6, 0.6)),
            ('shoulder-under', tuple(j['shoulderR']), (0.4, -0.7, 0.8)), ('neck', tuple(j['neck']), (0.6, 0.1, 1)), ('neck-back', tuple(j['neck']), (-1, 0.2, 0.4)),
            ('knee-side', tuple(j['kneeR']), (0.1, 0.0, 1)), ('knee-back', tuple(j['kneeR']), (-1, 0.1, 0.5)),
            ('knee-left', tuple(j['kneeL']), (0.3, 0.1, -1)), ('ankle', tuple(j['ankleR']), (0.2, 0.2, 1)), ('ankle-back', tuple(j['ankleR']), (-1, 0.3, 0.5)),
            ('ankle-left', tuple(j['ankleL']), (-0.6, 0.3, -1)), ('elbow', tuple(j['elbowR']), (0.3, 0.1, 1)),
        ]
        for file, at, d in shots:
            vgpm.render(os.path.join(folder, f'j24-{name}-x-{file}.png'), at, d, close, (800, 800), shown)
        if name == 'stand':
            head = j['neck'] + Vector((0.02, 0.06, 0))
            for file, d in (('q', (1, 0.12, 0.7)), ('side', (0, 0, 1)), ('front', (1, 0, 0)), ('back', (-1, 0.1, 0.5)), ('under', (0.7, -0.6, 0.6))):
                vgpm.render(os.path.join(folder, f'j24-head-{file}.png'), tuple(head), d, 0.5, (1000, 1000), shown)
            hand = j['elbowR'] + Vector((0.02, -0.33, 0.03))
            vgpm.render(os.path.join(folder, 'j24-hand.png'), tuple(hand), (0.5, 0.1, 1), 0.34, (900, 900), shown)
            vgpm.render(os.path.join(folder, 'j24-hand-front.png'), tuple(hand), (1, 0.1, -0.3), 0.34, (900, 900), shown)
            vgpm.render(os.path.join(folder, 'j24-boots.png'), (0.05, 0.16, 0), (0.6, 0.35, 1), 0.8, (1100, 900), shown)
        for o in shown:
            bpy.data.objects.remove(o)
