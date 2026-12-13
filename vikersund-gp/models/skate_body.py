# The speed skater of Oslo 1952 (vikersund-gp/models/SKATE-MODELS.md), for the skating at Bislett: a knitted
# sweater, woollen tights, a knitted cap over the ears, mittens, and low leather boots on long fixed blades.
#
# The same rules as the alpine skier (alpine_body.py), and the same rig: each part is in its own frame (metres, +x
# forward, +y up along the body or bone, +z to the skater's right), its origin is the joint the code turns it on,
# a limb hangs from its joint down to negative y, limbs and the skate are modelled for the RIGHT side and mirrored
# for the left, and two parts that meet in a joint each end in a ball round it.
#
# RIG goes into the file as `meta.skateRig`: the alpine skier's numbers, with the ankle's height over the ICE (the
# skate's origin is on the blade's running edge, under the ankle), where the mitten is, and where the blade ends.
#
# Colour is in the corners (vgpm.shade): `paint` is the first colour (the sweater, and darker, the tights),
# `second` the second (the cap), `solid` the colour itself (skin, mittens, socks, leather, steel).

import math
import os
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import vgpm
import body
import alpine_body as ab
import alpine_gear as gear
import alpine_1952 as a52
from vgpm import Builder, Curve, Kit, ring, lerp, shade
from body import HC

BUDGET = {'skHips': 600, 'skChest': 1000, 'skHead': 1100, 'skUpperArm': 400, 'skForeArm': 500, 'skThigh': 500,
          'skShin': 500, 'skSkate': 700}

S = lambda colour: shade('solid', colour)

SOLE = 0.052  # the boot's sole over the ice: the blade, its tube and the cups
ANKLE = SOLE + ab.ANKLE_H  # the ankle joint over the ice
BLADE = (-0.15, 0.305)  # the blade's tail and tip, from under the ankle
HAND = (0.004, -0.335, 0.0)  # the middle of the mitten, from the elbow
SOCK = -0.335  # on the shin: where the sock is rolled over the tights

RIG = dict(ab.RIG, ankle=ANKLE, hand=list(HAND), sole=SOLE, blade=list(BLADE))
del RIG['grip']


def M():
    return dict(
        suit=shade('paint'), fold=shade('paint', '#d2d2d2'), tights=shade('paint', '#c2c2c2'),
        cap=shade('second'), cap_edge=shade('second', '#c6c6c6'), band=shade('second'), piping=S('#ece6d6'),
        skin=S('#e2b294'), mitten=S('#8a8478'), sock=S('#d8d1bd'), leather=S('#1d1814'), welt=S('#3a2a1c'),
        eye=S('#2a2018'), eye_white=S('#efe6dc'), brow=S('#5a3f28'), lip=S('#b06a5c'),
        lace=S('#b9b2a2'), steel=S('#e6eaf0'), tube=S('#8f969e'),
    )


# ---------- body ----------

BAND = (0.238, 0.302)  # on the chest: the knitted band across it, which goes on round the sleeves
ARM_BAND = (BAND[0] - ab.SHOULDER_Y, BAND[1] - ab.SHOULDER_Y)  # the same band on the upper arm, from the shoulder

def build_chest(m):
    ys = [-0.02, 0.035, 0.105, 0.16, 0.205, BAND[0] - 0.014, BAND[0], BAND[1], BAND[1] + 0.014, 0.34, 0.36, 0.378, 0.393, 0.405,
          0.415, 0.425, 0.447]

    def mat(c, y):
        if y > 0.41 or y < 0.035:
            return m['fold']  # the roll neck and the hem
        if BAND[0] < y < BAND[1]:
            return m['band']  # the band across the chest, in the cap's colour
        if BAND[0] - 0.014 < y < BAND[1] + 0.014:
            return m['piping']  # a pale line over and under it
        return m['suit']

    return ab.tube(a52.sweater_keys(), 24, ys, mat, bottom=0.05, top=0, name='skChest')


def build_head(m):
    """The face with eyes, brows and a mouth, and a knitted cap pulled down over the ears with its edge turned up."""
    b = Builder()
    ab.build_face(b, m)
    n = 20
    thetas = [2 * math.pi * k / n for k in range(n)]
    level = 0.112
    rim = a52.cap_rim
    rows = [[a52.on_cap(t, rim(t)) for t in thetas], [a52.on_cap(t, lerp(level, rim(t), 0.5)) for t in thetas]]
    rows += [[a52.on_cap(t, y) for t in thetas] for y in (level, 0.137, 0.162, 0.184, 0.197)]
    ids = b.grid(rows, m['cap'], closed=True)
    b.fan(ids[-1], (HC, 0.2035, 0), m['cap'])
    edge = [[a52.on_cap(t, rim(t) + dy, g) for t in thetas] for dy, g in ((-0.006, 0.0), (-0.004, 0.007), (0.026, 0.007), (0.03, 0.001))]
    b.grid(edge, m['cap_edge'], closed=True)
    head = b.to_object('skHead', sharp=48, fix_normals=False)
    # the features lie on the face: each a small flat patch just off the skin, found by looking at the face from in
    # front (x is forward, y up, z to his right)
    tree = BVHTree.FromObject(head, bpy.context.evaluated_depsgraph_get())

    def skin(y, z):
        hit = tree.ray_cast(Vector(vgpm.g2b((0.4, y, z))), Vector(vgpm.g2b((-1, 0, 0))))[0]
        return vgpm.b2g(hit)[0] if hit else 0.08

    f = Builder()

    def patch(points, mat, lift=0.0016):
        f.face([f.vert((skin(y, z) + lift, y, z)) for y, z in points], mat)

    def oval(cy, cz, ry, rz, mat, k=6, lift=0.0016):
        patch([(cy + ry * math.sin(2 * math.pi * i / k), cz + rz * math.cos(2 * math.pi * i / k)) for i in range(k)][::-1], mat, lift)

    for sd in (1, -1):
        oval(0.036, sd * 0.031, 0.0065, 0.0115, m['eye_white'])
        oval(0.036, sd * 0.030, 0.0058, 0.0058, m['eye'], lift=0.0024)
        patch([(0.050, sd * 0.016), (0.0535, sd * 0.030), (0.051, sd * 0.046), (0.0465, sd * 0.045), (0.048, sd * 0.030), (0.0455, sd * 0.017)][::sd], m['brow'])
    patch([(-0.0185, 0.021), (-0.0165, 0.0), (-0.0185, -0.021), (-0.0225, -0.012), (-0.0235, 0.0), (-0.0225, 0.012)][::-1], m['lip'])
    kit = Kit()
    kit.add(head)
    kit.built(f, sharp=48, fix_normals=False)
    return kit.done('skHead', sharp=48)


# ---------- arms ----------

def build_upper_arm(m):
    keys = [
        ring(-ab.UPPER_ARM, f=0.054, b=0.058, o=0.054, i=0.054),  # the elbow
        ring(-0.24, f=0.056, b=0.058, o=0.055, i=0.054),
        ring(-0.15, f=0.063, b=0.063, o=0.060, i=0.057),
        ring(-0.07, f=0.066, b=0.067, o=0.065, i=0.061),
        ring(0.0, f=0.063, b=0.065, o=0.060, i=0.062),  # the shoulder
    ]
    a0, a1 = ARM_BAND
    ys = [-ab.UPPER_ARM, -0.24, -0.185, a0 - 0.014, a0, a1, a1 + 0.014, 0.0]
    mat = lambda c, y: m['band'] if a0 < y < a1 else m['piping'] if a0 - 0.014 < y < a1 + 0.014 else m['suit']
    return ab.tube(keys, 10, ys, mat, bottom=0.054, top=0.058, name='skUpperArm')


CUFF = -0.235  # on the forearm: where the sleeve's ribbed cuff starts


def build_fore_arm(m):
    b = Builder()
    keys = [
        ring(-0.268, f=0.036, b=0.035, o=0.032, i=0.032),  # the cuff's edge, over the mitten
        ring(CUFF, f=0.040, b=0.039, o=0.036, i=0.036),
        ring(CUFF + 0.012, f=0.043, b=0.042, o=0.040, i=0.040),
        ring(-0.14, f=0.049, b=0.048, o=0.047, i=0.046),
        ring(-0.06, f=0.054, b=0.054, o=0.054, i=0.052),
        ring(0.0, f=0.054, b=0.056, o=0.054, i=0.054),  # the elbow
    ]
    mat = lambda c, y: m['fold'] if y < CUFF + 0.006 else m['suit']
    ab.tube(keys, 10, [k['y'] for k in keys], mat, bottom=0, top=0.054, builder=b)
    # the mitten: flat, the palm towards the body, the thumb forward
    hand = [
        ring(-0.405, f=0.030, b=0.026, o=0.014, i=0.014, cx=0.004),
        ring(-0.385, f=0.042, b=0.036, o=0.020, i=0.020, cx=0.004),
        ring(-0.34, f=0.046, b=0.040, o=0.023, i=0.023, cx=0.004),
        ring(-0.30, f=0.040, b=0.036, o=0.024, i=0.024, cx=0.002),
        ring(-0.262, f=0.031, b=0.030, o=0.027, i=0.027),
    ]
    ab.tube(hand, 8, [k['y'] for k in hand], m['mitten'], bottom=0.012, top=0, builder=b)
    ab.capsule(b, (0.036, -0.305, -0.004), (0.058, -0.352, -0.008), 0.014, 0.012, 6, m['mitten'])
    return b.to_object('skForeArm', sharp=42)


# ---------- legs ----------

def build_thigh(m):
    keys = [
        ring(-ab.THIGH, f=0.070, b=0.063, o=0.066, i=0.063, cx=0.004),  # the knee
        ring(-0.40, f=0.074, b=0.066, o=0.069, i=0.066, cx=0.004),
        ring(-0.33, f=0.084, b=0.076, o=0.077, i=0.072, cx=0.005),
        ring(-0.25, f=0.097, b=0.088, o=0.088, i=0.080, cx=0.007),  # a skater's thigh
        ring(-0.16, f=0.106, b=0.098, o=0.096, i=0.086, cx=0.007),
        ring(-0.08, f=0.106, b=0.103, o=0.096, i=0.089, cx=0.003),
        ring(0.0, f=0.099, b=0.102, o=0.087, i=0.089),  # the hip
    ]
    return ab.tube(keys, 12, 11, m['tights'], bottom=0.06, top=0.09, phase=15, name='skThigh')


def build_shin(m):
    keys = [
        ring(-ab.SHIN, f=0.047, b=0.048, o=0.044, i=0.044),  # the ankle
        ring(-0.385, f=0.047, b=0.050, o=0.045, i=0.045),
        ring(SOCK - 0.008, f=0.050, b=0.054, o=0.048, i=0.048),  # the sock's roll
        ring(SOCK + 0.006, f=0.044, b=0.050, o=0.043, i=0.042),
        ring(-0.27, f=0.047, b=0.055, o=0.047, i=0.046),
        ring(-0.21, f=0.051, b=0.063, o=0.052, i=0.051),
        ring(-0.14, f=0.056, b=0.073, o=0.060, i=0.058),  # the calf
        ring(-0.06, f=0.059, b=0.065, o=0.059, i=0.056),
        ring(0.0, f=0.060, b=0.057, o=0.058, i=0.055),  # the knee
    ]
    ys = [-ab.SHIN, -0.385, SOCK - 0.008, SOCK + 0.006, -0.27, -0.21, -0.165, -0.12, -0.08, -0.04, 0.0]
    mat = lambda c, y: m['sock'] if y < SOCK else m['tights']
    return ab.tube(keys, 12, ys, mat, bottom=0.044, top=0.054, name='skShin')


def build_skate(m):
    """A low boot of black leather on a long fixed blade: the blade in a tube, the tube on three cups under the
    sole. The origin is on the ice, straight under the ankle joint; the blade runs from BLADE[0] to BLADE[1]."""
    turn = lambda q: (q[1], q[0] + SOLE, -q[2])  # built lying down: the loft runs from heel to toe
    floor = 0.01
    shape = [  # x along the sole, the top of the boot there, half its width, how square its underside is
        (-0.105, 0.078, 0.028, 3.0), (-0.09, 0.114, 0.038, 2.8), (-0.05, 0.132, 0.043, 2.7), (0.0, 0.134, 0.044, 2.7),
        (0.04, 0.112, 0.044, 3.0), (0.08, 0.086, 0.044, 3.4), (0.12, 0.068, 0.044, 4.0), (0.155, 0.058, 0.042, 4.5),
        (0.18, 0.05, 0.037, 4.5), (0.192, 0.042, 0.029, 4.5),
    ]
    keys = [ring(x, f=(top - floor) / 2, o=w, cx=(top + floor) / 2, p=2.3, pb=pb) for x, top, w, pb in shape]
    b = Builder()
    ab.tube(keys, 12, 10, m['leather'], bottom=0.006, top=0.008, deform=turn, builder=b)
    sole = [ring(x, f=0.006, o=w, cx=0.006, p=8.0)
            for x, w in [(gear.SOLE_BACK, 0.031), (-0.08, 0.040), (0.04, 0.046), (0.15, 0.045), (gear.SOLE_FRONT, 0.036)]]
    ab.tube(sole, 8, [k['y'] for k in sole], m['welt'], bottom=0, top=0, deform=turn, phase=22.5, builder=b)
    kit = Kit()
    kit.add(b.to_object('boot', sharp=42))
    top = Curve([(x, t) for x, t, _, _ in shape])
    for x in (0.03, 0.058, 0.086, 0.114):  # laces
        kit.box((x - 0.004, SOLE + top(x) - 0.006, -0.018), (x + 0.004, SOLE + top(x) + 0.003, 0.018), m['lace'])
    # the blade: a thin plate of steel, its tip turned up
    tail, tip = BLADE
    h = 0.021
    outline = [(tail, 0.003), (tail + 0.012, 0.0), (tip - 0.04, 0.0), (tip - 0.014, 0.005), (tip, 0.014), (tip - 0.004, h), (tail, h)]
    p = Builder()
    half = 0.004  # thicker than the steel was: it must show from the race camera
    for z, flip in ((-half, False), (half, True)):
        ids = [p.vert((x, y, z)) for x, y in outline]
        p.face(ids if flip else ids[::-1], m['steel'])
    rows = [[(x, y, z) for x, y in outline] for z in (-half, half)]
    p.grid(rows, m['steel'], closed=True)
    kit.built(p, sharp=30, fix_normals=False)
    # the tube along the blade's back, and the cups up to the sole and the heel
    kit.bar((tail + 0.005, h + 0.004, 0), (tip - 0.012, h + 0.004, 0), 0.0075, m['tube'], n=6)
    for x, r in ((-0.075, 0.016), (0.075, 0.014), (0.15, 0.014)):
        kit.bar((x, h + 0.004, 0), (x, SOLE, 0), 0.007, m['tube'], n=6, radius_b=r, caps=False)
        kit.box((x - 0.024, SOLE - 0.004, -0.022), (x + 0.024, SOLE + 0.001, 0.022), m['tube'])
    return kit.done('skSkate')


def build():
    m = M()
    parts = {
        'skHips': ab.build_hips(m, plain=m['tights'], name='skHips'),
        'skChest': build_chest(m),
        'skHead': build_head(m),
        'skUpperArm': build_upper_arm(m),
        'skForeArm': build_fore_arm(m),
        'skThigh': build_thigh(m),
        'skShin': build_shin(m),
        'skSkate': build_skate(m),
    }
    return parts, {'skateRig': RIG}


# ---------- check pictures: the skater put together and posed, the way the code's rig will ----------
#
# pelvis: where the hips' origin is over the ice. pelvis_r: lean to the right, turn, bend forward. chest: bend
# forward, twist, tip to the right (on the pelvis). head: nod up, turn. skates: for the right (1) and the left (-1),
# where the skate's origin is, its edge angle (the top to the right), its turn (the toe to the left). arms: forward,
# out, twist, elbow. Twisting the upper arm 90 degrees makes the elbow fold the forearm in across the back.

R, put, frame = ab.R, ab.put, ab.frame
THIGH, SHIN = ab.THIGH, ab.SHIN
ON_BACK = (-28, 6, 82, 108)

POSES = {
    'stand': dict(
        pelvis=(0, ANKLE + SHIN + THIGH - 0.004, 0), pelvis_r=(0, 0, 0), chest=(0, 0, 0), head=(0, 0),
        skates={1: ((0, 0, 0.12), 0, -6), -1: ((0, 0, -0.12), 0, 6)}, arms={1: (0, 8, 0, 6), -1: (0, 8, 0, 6)},
    ),
    'glide': dict(  # the deep crouch on both skates, the trunk level, the hands on the back
        pelvis=(-0.2, 0.74, 0), pelvis_r=(0, 0, 50), chest=(26, 0, 0), head=(52, 0),
        skates={1: ((0.04, 0, 0.1), 0, 0), -1: ((0.0, 0, -0.1), 0, 0)}, arms={1: ON_BACK, -1: ON_BACK},
    ),
    'push': dict(  # the right leg pushed out to the side on its inside edge, the body over the left skate
        pelvis=(-0.18, 0.72, -0.1), pelvis_r=(-4, 0, 50), chest=(26, 0, 0), head=(52, 0),
        skates={1: ((-0.3, 0, 0.72), -34, -22), -1: ((0.04, 0, -0.14), 3, 0)}, arms={1: ON_BACK, -1: ON_BACK},
    ),
    'sprint': dict(  # the left leg pushing, the arms swinging: the right forward, the left back and out
        pelvis=(-0.16, 0.76, 0.1), pelvis_r=(4, 0, 46), chest=(24, 6, 0), head=(48, 0),
        skates={1: ((0.06, 0, 0.14), -3, 0), -1: ((-0.32, 0, -0.7), 34, 22)}, arms={1: (95, 4, -20, 70), -1: (-38, 22, 10, 12)},
    ),
    'turn': dict(  # in the turn: the whole body leant in, the outside leg crossing over
        pelvis=(-0.18, 0.68, 0.28), pelvis_r=(24, 0, 50), chest=(26, 0, 0), head=(52, -8),
        skates={1: ((0.02, 0, 0.0), 24, 0), -1: ((-0.2, 0, -0.46), 24, 8)}, arms={1: ON_BACK, -1: (-30, 30, 10, 16)},
    ),
}


def pose(parts, p):
    """Instances of every part, placed as the pose says. Returns the list of objects."""
    shown = []
    lean, turn, bend = p['pelvis_r']
    pelvis = Vector(p['pelvis'])
    rp = R('Y', turn) @ R('X', lean) @ R('Z', -bend)
    put(shown, parts['skHips'], rp, pelvis)
    bend_c, twist, tip = p['chest']
    rc = rp @ R('X', tip) @ R('Y', twist) @ R('Z', -bend_c)
    waist = pelvis + rp @ Vector((0, ab.WAIST_Y, 0))
    put(shown, parts['skChest'], rc, waist)
    nod, look = p['head']
    rh = rc @ R('Y', look) @ R('Z', nod)
    put(shown, parts['skHead'], rh, waist + rc @ Vector((0, ab.NECK_Y, 0)))
    for side in (1, -1):
        left = side < 0
        at, edge, yaw = p['skates'][side]
        rb = R('Y', yaw) @ R('X', edge)
        at = Vector(at)
        put(shown, parts['skSkate'], rb, at, left)
        ankle = at + rb @ Vector((0, ANKLE, 0))
        hip = pelvis + rp @ Vector((0, 0, side * ab.HIP_HALF))
        d = ankle - hip
        dist = min(d.length, THIGH + SHIN - 1e-4)
        along = d.normalized()
        fwd = rb @ Vector((1, 0, 0))
        perp = (fwd - along * fwd.dot(along)).normalized()
        c = (THIGH ** 2 + dist ** 2 - SHIN ** 2) / (2 * THIGH * dist)
        knee = hip + along * (THIGH * c) + perp * (THIGH * math.sqrt(max(0.0, 1 - c * c)))
        put(shown, parts['skThigh'], frame(knee - hip, fwd), hip, left)
        put(shown, parts['skShin'], frame(ankle - knee, fwd), knee, left)
        forward, out, twist_a, elbow = p['arms'][side]
        ru = R('Z', forward) @ R('X', -out) @ R('Y', twist_a)
        ru = rc @ (ab.MIRROR @ ru @ ab.MIRROR if left else ru)
        shoulder = waist + rc @ Vector((0, ab.SHOULDER_Y, side * ab.SHOULDER_HALF))
        put(shown, parts['skUpperArm'], ru, shoulder, left)
        rf = ru @ (ab.MIRROR @ R('Z', elbow) @ ab.MIRROR if left else R('Z', elbow))
        put(shown, parts['skForeArm'], rf, shoulder + ru @ Vector((0, -ab.UPPER_ARM, 0)), left)
    return shown


def check_pictures(parts, folder):
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        P(f'skater-part-{name}.png', [parts[name]], (1, 0.25, 0.8), width=700)
    P('skater-part-skSkate-side.png', [parts['skSkate']], (0, 0.05, 1), width=1000)
    for name, p in POSES.items():
        shown = pose(parts, p)
        for file, d in (('front', (1, 0.15, 0.15)), ('side', (0.1, 0.1, 1)), ('other', (0.2, 0.15, -1)), ('back', (-1, 0.35, -0.5)), ('q', (1, 0.5, 0.9))):
            P(f'skater-{name}-{file}.png', shown, d, width=1000, margin=1.25)
        for o in shown:
            bpy.data.objects.remove(o)
