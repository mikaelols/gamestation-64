# The jumper's body, one part for each of the game's part groups, each in that group's own frame:
#   +x forward, +y up along the body or bone, +z to the jumper's right. A limb hangs from its joint: the joint is at
#   the origin and the limb runs down to negative y. Limbs and the boot are modelled for the RIGHT side (+z is the
#   outside); the game mirrors them for the left.
#
# The joints must stay where the game's rig has them (the sizes below are the rig's), and both parts that meet in a
# joint end in a ball round it, so every pose closes without a gap.

import math
import os
import bpy
import vgpm
from vgpm import Builder, Curve, ring, loft, loft_rings, clamp, lerp, smoothstep, gauss, material

# the rig (from the game)
THIGH = 0.43
SHIN = 0.42
UPPER_ARM = 0.30
FORE_ARM = 0.27
ANKLE_H = 0.13
HIP_HALF = 0.09
WAIST_Y = 0.14
CHEST_Y = 0.16
SHOULDER_Y = 0.17
SHOULDER_HALF = 0.19
HEAD_Y = 0.39

# heights the locker's painters aim at (mods/jumper-kit.js)
BOOT_CUFF = -0.231  # on the shin: where the boot's shaft starts
GLOVE_CUFF = -0.225  # on the forearm: where the sleeve's cuff starts
SOLE_Y = 0.042  # on the ski: under the boot's sole (the top of the binding plate)


def M():
    return dict(
        suit=material('suit', 'paint', '#d7263d'),
        boot=material('boot-paint', 'paint', '#eceef1'),
        glove=material('glove-paint', 'paint', '#eceef1'),
        sole=material('sole', 'solid', '#15171b'),
        metal=material('buckle', 'solid', '#aab3bf'),
        helmet=material('helmet', 'paint', '#f4f6f8'),
        skin=material('skin', 'second', '#e2b294'),
        frame=material('goggle-frame', 'solid', '#14171c'),
        lens=material('lens', 'paint', '#ff7a1a'),
    )


def heights(y0, y1, n, extra=()):
    """`n` steps from y0 to y1, plus the heights in `extra` (steps closer than 4 mm to one of those are dropped)."""
    ys = [lerp(y0, y1, k / n) for k in range(n + 1)]
    ys = [y for y in ys if all(abs(y - e) > 0.004 for e in extra)] + list(extra)
    return sorted(ys)


def tube(name, keys, n, steps, mat, bottom=None, top=None, deform=None, warp=0.0, extra=(), sharp=40.0, builder=None):
    b = builder or Builder()
    ys = steps if isinstance(steps, (list, tuple)) else heights(keys[0]['y'], keys[-1]['y'], steps, extra)
    loft(b, loft_rings(keys, ys), n, mat, bottom=bottom, top=top, deform=deform, warp=warp)
    return b if builder else b.to_object(name, sharp=sharp)


# ---------- legs ----------

def build_thigh(m):
    keys = [
        ring(-THIGH, f=0.068, b=0.061, o=0.065, i=0.062, cx=0.004),  # the knee
        ring(-0.40, f=0.071, b=0.063, o=0.067, i=0.064, cx=0.004),
        ring(-0.33, f=0.077, b=0.070, o=0.072, i=0.067, cx=0.004),
        ring(-0.25, f=0.086, b=0.079, o=0.080, i=0.073, cx=0.006),
        ring(-0.16, f=0.093, b=0.088, o=0.087, i=0.079, cx=0.006),
        ring(-0.08, f=0.096, b=0.094, o=0.091, i=0.083, cx=0.003),
        ring(0.0, f=0.094, b=0.097, o=0.093, i=0.085),  # the hip
    ]
    return tube('thigh', keys, 16, 12, m['suit'], bottom=0.06, top=0.09)


CUFF_TILT = 0.022  # the boot's collar is this much higher at the back, and lower at the front


def build_shin(m):
    cuff = BOOT_CUFF
    keys = [
        ring(-SHIN, f=0.056, b=0.058, o=0.055, i=0.054),  # the ankle
        ring(-0.37, f=0.055, b=0.060, o=0.055, i=0.054),
        ring(-0.30, f=0.054, b=0.063, o=0.056, i=0.055),
        ring(cuff - 0.004, f=0.055, b=0.066, o=0.057, i=0.056),  # the boot's collar
        ring(cuff + 0.004, f=0.049, b=0.060, o=0.052, i=0.051),  # the suit's leg goes into it
        ring(-0.14, f=0.054, b=0.070, o=0.058, i=0.057),  # the calf
        ring(-0.06, f=0.058, b=0.064, o=0.058, i=0.056),
        ring(0.0, f=0.062, b=0.060, o=0.060, i=0.058),  # the knee
    ]
    mat = lambda q: m['boot'] if q[1] < cuff else m['suit']

    def tilt(q):
        x, y, z = q
        w = max(0.0, 1 - abs(y - cuff) / 0.085)
        return (x, y - CUFF_TILT * math.cos(math.atan2(z, x)) * w, z)

    return tube('shin', keys, 16, 11, mat, bottom=0.052, top=0.056, deform=tilt, extra=(cuff - 0.004, cuff + 0.004))


def build_boot(m):
    """The foot of the boot, standing on the ski: a stiff shoe with a thick sole. Its shaft is on the shin."""
    # built lying down: the loft runs from heel to toe, and `turn` stands it up in the ski's frame
    turn = lambda q: (q[1], q[0], -q[2])
    floor = SOLE_Y + 0.008
    shape = [  # x along the ski, the top of the boot there, half its width, how square its underside is
        (-0.088, 0.165, 0.033, 3.0), (-0.066, 0.198, 0.050, 2.8), (-0.03, 0.208, 0.058, 2.7), (0.009, 0.206, 0.058, 2.7),
        (0.04, 0.184, 0.055, 3.0), (0.072, 0.152, 0.052, 4.0), (0.108, 0.127, 0.051, 5.0), (0.144, 0.111, 0.050, 5.0),
        (0.176, 0.099, 0.046, 5.0), (0.2, 0.088, 0.037, 5.0),
    ]
    keys = [ring(x, f=(top - floor) / 2, o=w, cx=(top + floor) / 2, p=2.4, pb=pb) for x, top, w, pb in shape]
    b = Builder()
    tube('upper', keys, 18, 14, m['boot'], bottom=0.012, top=0.02, deform=turn, builder=b)
    # the sole: a slab a little wider than the boot, with a lip at the toe for the binding's bail
    width = Curve([(x, min(w, 0.047)) for x, _, w, _ in shape])
    sole = [ring(x, f=0.012, o=width(clamp(x, -0.088, 0.2)) * s + 0.003, cx=SOLE_Y + 0.012, p=7.0)
            for x, s in [(-0.095, 0.92), (-0.07, 1.0), (0.0, 1.0), (0.09, 1.0), (0.17, 1.0), (0.2, 1.0), (0.219, 0.95)]]
    tube('sole', sole, 14, 10, m['sole'], bottom=0.005, top=0.006, deform=turn, builder=b)
    return b.to_object('boot', sharp=42)


# ---------- body ----------

def build_hips(m):
    keys = [
        ring(-0.105, f=0.080, b=0.092, o=0.118, p=2.3),
        ring(-0.06, f=0.099, b=0.116, o=0.162, p=2.5),
        ring(0.0, f=0.107, b=0.122, o=0.176, p=2.6),
        ring(0.06, f=0.110, b=0.116, o=0.171, p=2.5),
        ring(0.12, f=0.108, b=0.103, o=0.158, p=2.4),
        ring(0.18, f=0.106, b=0.098, o=0.150, p=2.3),
        ring(0.24, f=0.102, b=0.096, o=0.146, p=2.3),
    ]
    return tube('hips', keys, 24, 9, m['suit'], bottom=0.045, top=0.04)


def build_chest(m):
    keys = [
        ring(-0.10, f=0.104, b=0.097, o=0.148, p=2.3),
        ring(-0.02, f=0.108, b=0.102, o=0.158, p=2.3),
        ring(0.06, f=0.118, b=0.110, o=0.173, p=2.4),
        ring(0.12, f=0.126, b=0.117, o=0.187, p=2.5),
        ring(0.17, f=0.116, b=0.114, o=0.197, p=2.7),  # the shoulder line
        ring(0.215, f=0.100, b=0.104, o=0.190, p=3.0),
        ring(0.25, f=0.080, b=0.090, o=0.160, p=2.8),
        ring(0.277, f=0.064, b=0.074, o=0.115, p=2.4),
        ring(0.298, f=0.055, b=0.061, o=0.072, cx=0.002, p=2.1),
        ring(0.315, f=0.053, b=0.057, o=0.058, cx=0.003),  # the collar
        ring(0.352, f=0.052, b=0.055, o=0.056, cx=0.005),
    ]
    ys = [-0.10, -0.06, -0.02, 0.02, 0.06, 0.10, 0.135, 0.17, 0.195, 0.215, 0.235, 0.255, 0.272, 0.288, 0.302, 0.315, 0.334, 0.352]

    def collar(q):  # lower at the throat than at the neck
        x, y, z = q
        return (x, y - clamp((y - 0.30) / 0.05) * x * 0.3, z) if y > 0.30 else q

    return tube('chest', keys, 24, ys, m['suit'], bottom=0.04, top=0, deform=collar)


# ---------- arms ----------

def build_upper_arm(m):
    keys = [
        ring(-UPPER_ARM, f=0.050, b=0.054, o=0.050, i=0.050),  # the elbow
        ring(-0.24, f=0.052, b=0.054, o=0.051, i=0.050),
        ring(-0.15, f=0.058, b=0.058, o=0.055, i=0.052),
        ring(-0.07, f=0.062, b=0.063, o=0.064, i=0.056),
        ring(0.0, f=0.064, b=0.066, o=0.068, i=0.060),  # the shoulder
    ]
    return tube('upperArm', keys, 14, 9, m['suit'], bottom=0.05, top=0.066)


def curl(q, y0, kappa, zc):
    """Bend what is below y0 inwards (towards -z), with curvature `kappa`: how fingers curl."""
    x, y, z = q
    if y >= y0 or kappa == 0:
        return q
    s = y0 - y
    a = kappa * s
    d = z - zc
    cy = y0 - math.sin(a) / kappa
    cz = zc - (1 - math.cos(a)) / kappa
    return (x, cy + d * math.sin(a), cz + d * math.cos(a))


def build_fore_arm(m):
    b = Builder()
    wrist = -FORE_ARM
    keys = [
        ring(wrist + 0.004, f=0.034, b=0.032, o=0.026, i=0.026),
        ring(GLOVE_CUFF - 0.024, f=0.039, b=0.037, o=0.033, i=0.033),  # the glove's cuff, over the sleeve
        ring(GLOVE_CUFF - 0.004, f=0.041, b=0.039, o=0.037, i=0.037),
        ring(GLOVE_CUFF + 0.004, f=0.038, b=0.036, o=0.034, i=0.034),
        ring(-0.14, f=0.045, b=0.044, o=0.043, i=0.042),
        ring(-0.06, f=0.050, b=0.050, o=0.050, i=0.048),
        ring(0.0, f=0.050, b=0.052, o=0.050, i=0.050),  # the elbow
    ]
    mat = lambda q: m['glove'] if q[1] < GLOVE_CUFF else m['suit']
    tube('arm', keys, 14, 8, mat, bottom=0.004, top=0.05, extra=(GLOVE_CUFF - 0.004, GLOVE_CUFF + 0.004, GLOVE_CUFF - 0.024), builder=b)

    # the hand: flat, the palm towards the body (-z), the thumb forward, the fingers a little curled
    knuckles = wrist - 0.075
    size = 0.92  # modelled at a large glove's size, then brought down a little

    def bend(q):
        x, y, z = curl(q, wrist - 0.02, 2.2, 0.0)
        return (x * size, wrist + (y - wrist) * size, z * size) if y < wrist else (x, y, z)

    palm = [
        ring(knuckles - 0.004, f=0.044, b=0.043, o=0.015, i=0.017, p=2.7),
        ring(wrist - 0.035, f=0.045, b=0.041, o=0.018, i=0.021, p=2.6),
        ring(wrist + 0.008, f=0.033, b=0.031, o=0.022, i=0.022, p=2.4),
    ]
    tube('palm', palm, 12, 5, m['glove'], bottom=0.008, top=None, deform=bend, builder=b)
    for x, length in [(0.032, 0.070), (0.0105, 0.078), (-0.011, 0.073), (-0.032, 0.058)]:
        finger = [
            ring(knuckles - length, f=0.0098, o=0.0092, cx=x),
            ring(knuckles - length * 0.5, f=0.0110, o=0.0100, cx=x),
            ring(knuckles + 0.012, f=0.0115, o=0.0105, cx=x),
        ]
        # fingers curl more than the palm, and each a little more than the one before
        more = 5.0 + (0.031 - x) * 20
        fold = lambda q, more=more: bend(curl(q, knuckles, more, -0.001))
        tube('finger', finger, 8, 4, m['glove'], bottom=0.009, top=None, deform=fold, builder=b)
    # the thumb, from the heel of the hand, forward and down
    a = math.radians(34)
    base = (0.030, wrist - 0.020, -0.006)

    def thumb_at(q):
        x, y, z = q
        return (base[0] + x * math.cos(a) - y * math.sin(a), base[1] + x * math.sin(a) + y * math.cos(a), base[2] + z)

    thumb = [ring(-0.064, f=0.0105, o=0.010), ring(-0.03, f=0.012, o=0.011), ring(0.0, f=0.014, o=0.0125)]
    tube('thumb', thumb, 8, 4, m['glove'], bottom=0.010, top=0.008, deform=lambda q: bend(thumb_at(q)), builder=b)
    return b.to_object('foreArm', sharp=42)


# ---------- head ----------

HC = 0.012  # the middle of the skull and the helmet, in front of the neck joint
HELMET_TOP = 0.212
HELMET_EQ = 0.09


def helmet_radius(theta, y, grow=0.0):
    """How far the helmet's shell is from its axis (x = HC, z = 0), in the direction theta (0 is the front)."""
    c, s = math.cos(theta), math.sin(theta)
    fx = 0.109 if c >= 0 else 0.119
    r = 1 / math.sqrt((c / fx) ** 2 + (s / 0.101) ** 2)
    if y >= HELMET_EQ:
        t = min(1.0, (y - HELMET_EQ) / (HELMET_TOP - HELMET_EQ))
        k = max(0.0, 1 - t ** 2.25) ** (1 / 2.25)
    else:
        t = (HELMET_EQ - y) / 0.11
        k = 1 - 0.075 * t * t
    return r * k + grow


def helmet_rim(theta):
    """The height of the shell's lower edge: high over the goggles, down over the ears, lowest at the neck."""
    a = abs(math.atan2(math.sin(theta), math.cos(theta)))
    d = math.degrees(a)
    return lerp(lerp(0.106, -0.010, smoothstep(46, 80, d)), -0.03, smoothstep(95, 180, d))


def on_helmet(theta, y, grow=0.0):
    r = helmet_radius(theta, y, grow)
    return (HC + r * math.cos(theta), y, r * math.sin(theta))


def build_helmet(b, m):
    n = 36
    thetas = [2 * math.pi * k / n for k in range(n)]
    rows = []
    level = 0.112  # down to here the rings are level; below, they follow the edge
    for y in [0.2045, 0.193, 0.177, 0.157, 0.134, level]:
        rows.append([on_helmet(t, y) for t in thetas])
    for f in [0.3, 0.62, 1.0]:
        rows.append([on_helmet(t, lerp(level, helmet_rim(t), f)) for t in thetas])
    # the edge: rolled in, then up the inside, so the shell has a thickness
    rows.append([on_helmet(t, helmet_rim(t) - 0.007, 0.0012) for t in thetas])
    rows.append([on_helmet(t, helmet_rim(t) - 0.008, -0.012) for t in thetas])
    rows.append([on_helmet(t, helmet_rim(t) + 0.03, -0.017) for t in thetas])
    # (the rows run from the inside out and up, so the first three strips are the edge: a dark rubber rim)
    ids = b.grid(rows[::-1], lambda r, c: m['frame'] if r < 3 else m['helmet'], closed=True)
    b.fan(ids[-1], (HC, HELMET_TOP, 0), m['helmet'])


def build_strap(b, m):
    """The goggles' strap, round the outside of the helmet. It takes the helmet's picture, which paints it."""
    span = math.radians(72)
    n = 26
    thetas = [span + (2 * math.pi - 2 * span) * k / n for k in range(n + 1)]
    rows = [[on_helmet(t, y, g) for t in thetas] for y, g in [(0.049, 0.0), (0.052, 0.0025), (0.088, 0.0025), (0.091, 0.0)]]
    b.grid(rows, m['helmet'], closed=False)


def goggle_shape(theta):
    """The goggles at an angle from straight ahead: (outer radius, bottom, top)."""
    d = abs(math.degrees(theta))
    out = lerp(0.112, helmet_radius(theta, 0.07) + 0.004, smoothstep(20, 72, d))
    bottom = 0.040 + 0.016 * gauss(d, 9) + 0.010 * smoothstep(48, 74, d)
    top = 0.103 - 0.012 * smoothstep(50, 74, d)
    return out, bottom, top


def build_goggles(b, m):
    span = math.radians(74)
    n = 22
    thetas = [-span + 2 * span * k / n for k in range(n + 1)]
    # the frame's section at every angle: back at the face, out to the front, across, and back in
    rows = []
    for k in range(6):
        row = []
        for t in thetas:
            out, lo, hi = goggle_shape(t)
            inner = out - 0.026
            r, y = [(inner, lo + 0.003), (out - 0.003, lo), (out, lo + 0.004), (out, hi - 0.004), (out - 0.003, hi), (inner, hi - 0.003)][k]
            row.append((HC + r * math.cos(t), y, r * math.sin(t)))
        rows.append(row)
    ids = b.grid(rows, m['frame'], closed=False)
    b.cap([row[0] for row in ids], m['frame'])
    b.cap([row[-1] for row in ids], m['frame'], flip=True)


def build_lens(m):
    b = Builder()
    span = math.radians(60)
    n = 20
    thetas = [-span + 2 * span * k / n for k in range(n + 1)]
    rows = []
    for v in [0.0, 0.5, 1.0]:
        row = []
        for t in thetas:
            out, lo, hi = goggle_shape(t)
            edge = 1 - (abs(t) / span) ** 6  # the lens closes to a rounded end at the temples
            mid = (lo + hi) / 2 + 0.002
            half = max(0.002, ((hi - lo) / 2 - 0.007) * max(0.0, edge) ** 0.5)
            y = mid + (v * 2 - 1) * half
            r = out + 0.0012 + 0.0012 * (1 - (v * 2 - 1) ** 2)  # a slight bulge
            row.append((HC + r * math.cos(t), y, r * math.sin(t)))
        rows.append(row)
    b.grid(rows, m['lens'], closed=False)
    return b.to_object('lens', sharp=60)


def build_face(b, m):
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
        dx += 0.004 * gauss(y + 0.006, 0.016) * gauss(z, 0.030)  # the mouth sits a little forward
        dx -= 0.0025 * gauss(y + 0.021, 0.006) * gauss(z, 0.020)  # the dip under the lower lip
        dx += 0.005 * gauss(y + 0.034, 0.011) * gauss(z, 0.021)  # the chin
        dx += 0.003 * gauss(y - 0.028, 0.02) * (gauss(z - 0.05, 0.02) + gauss(z + 0.05, 0.02))  # cheekbones
        return (x + dx * fade, y, z)

    ys = [-0.09, -0.07, -0.058, -0.05, -0.044, -0.038, -0.032, -0.026, -0.02, -0.014, -0.008, -0.002, 0.004, 0.010, 0.016,
          0.022, 0.028, 0.034, 0.04, 0.048, 0.058, 0.07, 0.085, 0.105]
    loft(b, loft_rings(keys, ys), 32, m['skin'], bottom=None, top=None, deform=features, warp=0.55)


def build_head(m):
    b = Builder()
    build_face(b, m)
    build_helmet(b, m)
    build_strap(b, m)
    build_goggles(b, m)
    return b.to_object('head', sharp=48, fix_normals=False)


# ---------- everything ----------

def build():
    m = M()
    return {
        'hips': build_hips(m),
        'chest': build_chest(m),
        'head': build_head(m),
        'lens': build_lens(m),
        'thigh': build_thigh(m),
        'shin': build_shin(m),
        'upperArm': build_upper_arm(m),
        'foreArm': build_fore_arm(m),
        'boot': build_boot(m),
    }


def check_pictures(parts, folder):
    """The whole jumper standing with his arms hanging, put together the way the game's rig does, and close-ups."""
    hip_y = ANKLE_H + SHIN + THIGH
    chest_y = hip_y + WAIST_Y + CHEST_Y
    places = [  # part, where its origin goes, mirrored?
        ('hips', (0, hip_y, 0), False), ('chest', (0, chest_y, 0), False),
        ('head', (0, chest_y + HEAD_Y, 0), False), ('lens', (0, chest_y + HEAD_Y, 0), False),
    ]
    for side in (1, -1):
        z = side * HIP_HALF
        places += [('thigh', (0, hip_y, z), side < 0), ('shin', (0, hip_y - THIGH, z), side < 0), ('boot', (0, 0, z), side < 0)]
        z = side * SHOULDER_HALF
        places += [('upperArm', (0, chest_y + SHOULDER_Y, z), side < 0), ('foreArm', (0, chest_y + SHOULDER_Y - UPPER_ARM, z), side < 0)]
    ski = bpy.data.objects.get('ski')
    if ski:
        for side in (1, -1):
            places.append(('ski', (0, 0, side * HIP_HALF), False))
    shown = []
    everything = dict(parts)
    if ski:
        everything['ski'] = ski
    for name, at, mirror in places:
        src = everything[name]
        o = bpy.data.objects.new(f'pose-{name}', src.data)
        bpy.context.scene.collection.objects.link(o)
        o.location = vgpm.g2b(at)
        if mirror:
            o.scale = (1, -1, 1)
        shown.append(o)
    R = lambda file, *a: vgpm.render(os.path.join(folder, file), *a, objs=shown)
    R('jumper-front.png', (0, 0.95, 0), (1, 0.05, 0.0), 2.05, (900, 1500))
    R('jumper-side.png', (0, 0.95, 0), (0, 0.05, 1), 2.05, (900, 1500))
    R('jumper-q.png', (0, 0.95, 0), (1, 0.25, 0.8), 2.05, (900, 1500))
    R('jumper-back.png', (0, 0.95, 0), (-1, 0.2, 0.5), 2.05, (900, 1500))
    R('head-q.png', (0.02, chest_y + HEAD_Y + 0.06, 0), (1, 0.12, 0.7), 0.5, (1000, 1000))
    R('head-side.png', (0.02, chest_y + HEAD_Y + 0.06, 0), (0, 0, 1), 0.5, (1000, 1000))
    R('head-front.png', (0.02, chest_y + HEAD_Y + 0.06, 0), (1, 0, 0), 0.5, (1000, 1000))
    R('hand.png', (0.0, chest_y + SHOULDER_Y - UPPER_ARM - 0.33, SHOULDER_HALF), (0.5, 0.1, 1), 0.34, (900, 900))
    R('hand-front.png', (0.0, chest_y + SHOULDER_Y - UPPER_ARM - 0.33, SHOULDER_HALF), (1, 0.1, -0.3), 0.34, (900, 900))
    R('boot.png', (0.07, 0.2, HIP_HALF), (0.6, 0.35, 1), 0.75, (1100, 900))
    for o in shown:
        bpy.data.objects.remove(o)
