# The people and props of the speed skating at Bislett, Oslo 1952 (vikersund-gp/models/SKATE-MODELS.md): the
# starter with his pistol raised, the lap-board man and his board, the bell man and his bell arm, Princess Ragnhild
# for the medal ceremony, the wooden podium, a flag pole and its cloth, and the flame bowl on its tower.
#
# Metres, +x the way a figure faces, +y up, +z to its right. A part's origin is where the code puts it down: a
# figure's is on the ground between its heels. Nearly everything is `solid` (vgpm.shade): nobody here changes
# colour. Three parts carry texture coordinates: skLapBoard and skFlagCloth, which the code paints, and skFlameCard,
# for the filmed flame.
# META says where the things are that the code needs: the pistol's muzzle, the bell arm's shoulder, the podium's
# steps, the flame.

import math
import os
import bpy
import vgpm
import alpine_venue as venue
import alpine_1952 as a52
import skate_venue as sv
from vgpm import Builder, Kit, shade

BUDGET = {'skStarter': 460, 'skLapMan': 520, 'skLapBoard': 2, 'skBellMan': 380, 'skBellArm': 140, 'skPrincess': 460,
          'skPodium': 800, 'skFlagPole': 90, 'skFlagCloth': 48, 'skFlameTower': 320, 'skFlame': 150, 'skFlameCard': 4,
          'skFanA': 48, 'skFanB': 40, 'skFanC': 44}

S = lambda colour: shade('solid', colour)
SKIN = '#e2b294'
SHOULDER = (0.0, 1.385, 0.205)

MUZZLE = (0.115, 2.2, 0.3)  # the starter's pistol, held up
BOARD = (2.0, 2.7, 0.56, 0.316)  # the lap-board's face: from, to (heights), half its width, how far in front (x)
BELL = (0.045, -0.82, 0.02)  # the bell's mouth, from the bell arm's shoulder
STEP_W, STEP_D = 1.6, 1.3  # a podium step: across (z) and deep (x)
STEPS = {1: (0.0, 0.8), 2: (STEP_W, 0.55), 3: (-STEP_W, 0.35)}  # place: where its middle is (z), how high
POLE_H = 9.0
CLOTH = (1.8, 1.2)  # the flag: how far it flies, how far it hangs down
CLOTH_TOP = POLE_H - 0.25
BOWL_RIM = 12.7
FLAME = (0.0, 12.4, 0.0)  # where the flame stands in the bowl
FLAME_H = 2.6
CARD = 3.4  # the flame's picture: a square this wide and tall
SHEET = {'file': 'assets/oslo1952-flame.webp', 'cols': 8, 'rows': 8, 'frames': 64, 'fps': 12}  # the filmed flame, a loop

META = {'skatePeople': {
    'muzzle': list(MUZZLE), 'board': list(BOARD), 'bellShoulder': list(SHOULDER), 'bell': list(BELL),
    'podium': {'steps': {str(k): [0.0, h, z] for k, (z, h) in STEPS.items()}, 'width': STEP_W, 'depth': STEP_D},
    'flagPole': {'height': POLE_H, 'top': CLOTH_TOP, 'cloth': list(CLOTH)},
    'flame': {'at': list(FLAME), 'height': FLAME_H, 'rim': BOWL_RIM, 'card': CARD, 'sheet': SHEET},
}}

# an overcoat's levels: (height, half its depth, half its width)
OVERCOAT = [(0.44, 0.185, 0.25), (0.80, 0.165, 0.235), (1.06, 0.15, 0.215), (1.30, 0.155, 0.235), (1.42, 0.135, 0.225), (1.47, 0.085, 0.125)]
LADYS_COAT = [(0.30, 0.215, 0.27), (0.62, 0.17, 0.225), (1.02, 0.115, 0.17), (1.25, 0.135, 0.195), (1.37, 0.115, 0.195), (1.42, 0.075, 0.11)]
DOWN = ((-0.02, -0.29, 0.04), (0.04, -0.55, 0.035))  # an arm, from the right shoulder: the elbow, the wrist


def person(b, c, coat=OVERCOAT, hem=0.44, k=1.0, arms=(DOWN, DOWN), belt=None, collar=1.0):
    """A standing figure in a long coat, about 1.75 * k tall without a hat. `c`: the materials (coat, trim,
    trousers, shoe, skin, glove). `arms`: for the right and the left, the elbow and the wrist from the shoulder
    (None leaves the arm out). Returns where the hands are, and the top of the head."""
    q8 = math.pi / 8
    for s in (-1, 1):
        z = s * 0.095 * k
        venue.stack(b, [(0.035 * k, 0.0, z, 0.14 * k, 0.065 * k), (0.03 * k, 0.07 * k, z, 0.13 * k, 0.062 * k), (0.0, 0.11 * k, z, 0.075 * k, 0.07 * k),
                        (0.0, (hem + 0.06) * k, s * 0.09 * k, 0.085 * k, 0.085 * k)], 6, [c['shoe'], c['shoe'], c['trousers']], bottom=c['shoe'])
    levels = [(0.0, y * k, 0.0, rx * k, rz * k) for y, rx, rz in coat]
    mats = [c['coat']] * (len(levels) - 1)
    if belt is not None:
        mats[belt] = c['trim']
    venue.stack(b, levels, 8, mats, phase=q8, top=c['coat'], bottom=c['coat'])
    top = coat[-1][0]
    # the collar (or a scarf), the neck and the head
    venue.stack(b, [(0.0, (top - 0.035) * k, 0.0, 0.1 * k * collar, 0.11 * k * collar), (-0.004 * k, (top + 0.04) * k, 0.0, 0.088 * k * collar, 0.092 * k * collar)], 8,
                c['trim'], phase=q8, top=c['trim'])
    h = top - 0.01
    venue.stack(b, [(0.005 * k, h * k, 0.0, 0.058 * k, 0.056 * k), (0.012 * k, (h + 0.045) * k, 0.0, 0.08 * k, 0.07 * k), (0.016 * k, (h + 0.13) * k, 0.0, 0.1 * k, 0.088 * k),
                    (0.012 * k, (h + 0.215) * k, 0.0, 0.1 * k, 0.09 * k), (0.006 * k, (h + 0.275) * k, 0.0, 0.078 * k, 0.074 * k)], 8, c['skin'], phase=q8, top=c['skin'])
    nx, ny = (0.016 + 0.094) * k, (h + 0.115) * k
    nose = [b.vert((nx, ny, -0.016 * k)), b.vert((nx, ny, 0.016 * k)), b.vert((nx + 0.002, ny + 0.055 * k, 0.0))]
    tip = b.vert((nx + 0.034 * k, ny + 0.006 * k, 0.0))
    for i in range(3):
        b.face((nose[i], nose[(i + 1) % 3], tip), c['skin'])
    hands = []
    for s, shape in zip((1, -1), arms):
        if shape is None:
            hands.append(None)
            continue
        shoulder = (SHOULDER[0] * k, (top - 0.085) * k, s * (coat[-2][2] - 0.02) * k)
        e, w = ((shoulder[0] + q[0] * k, shoulder[1] + q[1] * k, shoulder[2] + s * q[2] * k) for q in shape)
        d = [w[i] - e[i] for i in range(3)]
        n = math.sqrt(sum(v * v for v in d)) or 1.0
        tip_ = tuple(w[i] + d[i] / n * 0.1 * k for i in range(3))
        a52.rod(b, [shoulder, e, w, tip_], [0.078 * k, 0.064 * k, 0.05 * k, 0.05 * k], 6, [c['coat'], c['coat'], c['glove']],
                start=c['coat'], end=c['glove'], phase=math.pi / 6)
        hands.append(tuple((w[i] + tip_[i]) / 2 for i in range(3)))
    return hands, (h + 0.275) * k


def ring_of(x, y, z, rx, rz, n=8, phase=math.pi / 8):
    return [(x + rx * math.cos(2 * math.pi * j / n + phase), y, z + rz * math.sin(2 * math.pi * j / n + phase)) for j in range(n)]


def felt_hat(b, y, mat, band, k=1.0):
    """A felt hat with a brim all round and a band."""
    x = 0.014 * k
    for flip in (False, True):
        ids = [b.vert(q) for q in ring_of(x, y + (0.005 if flip else 0.0), 0.0, 0.175 * k, 0.165 * k)]
        b.cap(ids, mat, flip=flip)
    ids = b.grid([ring_of(x, y, 0.0, 0.106 * k, 0.098 * k), ring_of(x, y + 0.035, 0.0, 0.104 * k, 0.096 * k), ring_of(x, y + 0.125, 0.0, 0.092 * k, 0.082 * k)],
                 lambda r, c: band if r == 0 else mat, closed=True)
    b.cap(ids[-1], mat, flip=True)


def peaked_cap(b, y, mat, k=1.0):
    """A cloth cap with a peak over the eyes."""
    x = 0.01 * k
    ids = b.grid([ring_of(x, y - 0.02, 0.0, 0.112 * k, 0.1 * k), ring_of(x - 0.006, y + 0.05, 0.0, 0.124 * k, 0.112 * k)], mat, closed=True)
    b.cap(ids[-1], mat, flip=True)
    for flip in (False, True):
        yy = y - 0.016 + (0.004 if flip else 0.0)
        ids = [b.vert((0.095 * k, yy + 0.008, -0.07 * k)), b.vert((0.2 * k, yy - 0.018, -0.05 * k)), b.vert((0.2 * k, yy - 0.018, 0.05 * k)), b.vert((0.095 * k, yy + 0.008, 0.07 * k))]
        b.face(ids if flip else ids[::-1], mat)


def fur_hat(b, y, mat, k=1.0):
    """A round fur hat, wider than the head."""
    x = 0.008 * k
    ids = b.grid([ring_of(x, y - 0.045, 0.0, 0.118 * k, 0.11 * k), ring_of(x, y + 0.02, 0.0, 0.132 * k, 0.124 * k), ring_of(x, y + 0.1, 0.0, 0.118 * k, 0.11 * k),
                  ring_of(x, y + 0.135, 0.0, 0.07 * k, 0.066 * k)], mat, closed=True)
    b.cap(ids[-1], mat, flip=True)


def cloth(coat, trim, trousers='#23242a', shoe='#17140f', glove='#2a2622'):
    return dict(coat=S(coat), trim=S(trim), trousers=S(trousers), shoe=S(shoe), skin=S(SKIN), glove=S(glove))


# ---------- the officials ----------

def build_starter():
    """A long dark coat, a felt hat, the right arm straight up with the pistol."""
    b = Builder()
    c = cloth('#262628', '#b9b2a2')
    up = ((0.03, 0.26, 0.07), (0.07, 0.54, 0.095))
    hands, top = person(b, c, arms=(up, DOWN), belt=None)
    felt_hat(b, top - 0.055, S('#2f2c2a'), S('#15130f'))
    kit = Kit()
    kit.built(b, sharp=40, fix_normals=False)
    hx, hy, hz = hands[0]
    steel = S('#3a3d42')
    kit.box((hx - 0.02, hy - 0.05, hz - 0.014), (hx + 0.012, hy + 0.07, hz + 0.014), S('#4a3524'))  # the grip, in the fist
    kit.box((MUZZLE[0] - 0.085, hy + 0.06, hz - 0.016), (MUZZLE[0] - 0.012, hy + 0.1, hz + 0.016), steel)  # the frame
    kit.bar((MUZZLE[0], hy + 0.06, hz), MUZZLE, 0.012, steel, n=6)
    return kit.done('skStarter', sharp=40)


def build_lap_man():
    """A coat and a cloth cap; he holds the lap-board on its pole up in front of him, in both hands. The board's
    face is skLapBoard: the code paints the lap time on it."""
    b = Builder()
    c = cloth('#3a3630', '#6a5a48', glove='#4a3a2a')
    lo, hi, half, x = BOARD
    px = x - 0.03
    right = ((0.1, -0.2, 0.06), (px - 0.03, -0.06, -0.14))
    left = ((0.1, -0.26, 0.06), (px - 0.03, -0.33, -0.15))
    hands, top = person(b, c, arms=(right, left))
    peaked_cap(b, top - 0.05, S('#2c2a26'))
    kit = Kit()
    kit.built(b, sharp=40, fix_normals=False)
    wood, frame = S('#a9824f'), S('#2b2620')
    kit.bar((px, 0.92, 0.0), (px, lo, 0.0), 0.018, wood, n=6)
    kit.box((px - 0.012, lo - 0.04, -half - 0.04), (px + 0.012, hi + 0.04, half + 0.04), frame)
    for y0, y1, z0, z1 in ((lo - 0.04, lo, -half - 0.04, half + 0.04), (hi, hi + 0.04, -half - 0.04, half + 0.04),
                           (lo, hi, -half - 0.04, -half), (lo, hi, half, half + 0.04)):
        kit.box((px + 0.012, y0, z0), (px + 0.03, y1, z1), wood)
    return kit.done('skLapMan', sharp=40)


def build_lap_board():
    lo, hi, half, x = BOARD
    x -= 0.012
    # facing +x; the picture's left is the reader's left
    return venue.sheet('skLapBoard', [(x, lo, half), (x, lo, -half), (x, hi, -half), (x, hi, half)],
                       lambda p, n: ((half - p[2]) / (2 * half), (p[1] - lo) / (hi - lo)))


def build_bell_man():
    """A coat, a scarf and a felt hat. His right arm is skBellArm, put on at SHOULDER."""
    b = Builder()
    c = cloth('#2e2a28', '#8a8478')
    _, top = person(b, c, arms=(None, DOWN))
    felt_hat(b, top - 0.055, S('#4a4038'), S('#1d1a17'))
    return b.to_object('skBellMan', sharp=40, fix_normals=False)


def build_bell_arm():
    """The bell man's right arm, hanging from the shoulder (the origin), a brass hand bell in the fist."""
    b = Builder()
    coat, glove, brass, wood = S('#2e2a28'), S('#2a2622'), S('#c9a23a'), S('#5c3d26')
    e, w = DOWN
    tip = tuple(w[i] + (w[i] - e[i]) / 0.27 * 0.1 for i in range(3))
    a52.rod(b, [(0, 0, 0), e, w, tip], [0.078, 0.064, 0.05, 0.05], 6, [coat, coat, glove], start=coat, end=glove, phase=math.pi / 6)
    x, y, z = BELL
    venue.stack(b, [(x, y, z, 0.085, 0.085), (x, y + 0.025, z, 0.07, 0.07), (x, y + 0.09, z, 0.04, 0.04), (x, y + 0.125, z, 0.018, 0.018)], 8, brass, top=brass)
    venue.stack(b, [(x, y + 0.004, z, 0.074, 0.074), (x, y + 0.08, z, 0.03, 0.03)], 8, S('#6a531c'), top=S('#6a531c'))  # the inside (seen from below)
    venue.stack(b, [(x, y + 0.125, z, 0.014, 0.014), (x, y + 0.24, z, 0.016, 0.016)], 6, wood, top=wood)
    obj = b.to_object('skBellArm', sharp=40, fix_normals=False)
    return obj


def build_princess():
    """Princess Ragnhild: a long coat with a waist, a fur collar and a round fur hat, the hands together in front."""
    b = Builder()
    c = cloth('#2a2f45', '#6a5a48', trousers='#b79a80', shoe='#1b1612', glove='#1d1a22')
    arms = (((0.02, -0.27, 0.05), (0.15, -0.44, -0.1)), ((0.02, -0.27, 0.05), (0.15, -0.45, -0.1)))
    _, top = person(b, c, coat=LADYS_COAT, hem=0.3, k=0.96, arms=arms, belt=None, collar=1.25)
    fur_hat(b, top - 0.02, S('#5a4a3a'), k=0.96)
    return b.to_object('skPrincess', sharp=40, fix_normals=False)


# ---------- the ceremony ----------

DIGITS = {  # which strokes: top, middle, bottom, upper left, upper right, lower left, lower right
    1: 'ur lr', 2: 't m b ur ll', 3: 't m b ur lr',
}


def digit(kit, n, x, y, z, h, mat):
    """A painted number of plain strokes on a face that looks to +x: its middle at (y, z), `h` high."""
    w, t = h * 0.5, h * 0.17
    on = DIGITS[n].split()
    if n == 1:
        kit.box((x, y - h / 2, z - t / 2), (x + 0.008, y + h / 2, z + t / 2), mat)
        return
    strokes = {'t': (h / 2 - t, h / 2, -w / 2, w / 2), 'm': (-t / 2, t / 2, -w / 2, w / 2), 'b': (-h / 2, -h / 2 + t, -w / 2, w / 2),
               'ul': (0, h / 2, w / 2 - t, w / 2), 'ur': (0, h / 2, -w / 2, -w / 2 + t), 'll': (-h / 2, 0, w / 2 - t, w / 2), 'lr': (-h / 2, 0, -w / 2, -w / 2 + t)}
    for name in on:  # the reader stands in front, so his left is +z
        y0, y1, z0, z1 = strokes[name]
        kit.box((x, y + y0, z + z0), (x + 0.008, y + y1, z + z1), mat)


def build_podium():
    """Three steps of pine boards: the winner in the middle, the second on his right (+z), the third on his left.
    The front is +x, with the numbers painted on it. The origin is on the ground under the winner."""
    kit = Kit()
    board, dark, top, paint = ('#9a6a3c', '#8d5f35'), S('#5c3d26'), S('#b38250'), S('#efe6cf')
    d = STEP_D / 2
    for place, (z, h) in STEPS.items():
        z0, z1 = z - STEP_W / 2, z + STEP_W / 2
        n = 5
        for k in range(n):  # upright boards on the front and the back
            a, c = z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n - 0.012
            kit.box((d - 0.03, 0.0, a), (d, h - 0.04, c), S(board[k % 2]))
            kit.box((-d, 0.0, a), (-d + 0.03, h - 0.04, c), S(board[(k + 1) % 2]))
        kit.box((-d + 0.03, 0.0, z0), (d - 0.03, h - 0.04, z0 + 0.03), S(board[0]))
        kit.box((-d + 0.03, 0.0, z1 - 0.03), (d - 0.03, h - 0.04, z1), S(board[1]))
        for k in range(4):  # the planks he stands on
            a, c = -d - 0.03 + (STEP_D + 0.06) * k / 4, -d - 0.03 + (STEP_D + 0.06) * (k + 1) / 4 - 0.012
            kit.box((a, h - 0.04, z0 - 0.02), (c, h, z1 + 0.02), top if k % 2 else S('#a87a4a'))
        for zz in (z0, z1):  # corner posts
            kit.box((d - 0.045, 0.0, zz - 0.03), (d + 0.012, h - 0.04, zz + 0.03), dark)
        digit(kit, place, d, h * 0.5 - 0.02, z, min(0.3, h * 0.62), paint)
    return kit.done('skPodium', sharp=30)


def build_flag_pole():
    """A white pole, POLE_H tall, with a gilt knob, on a block of concrete."""
    b = Builder()
    white, gold = S('#e6e3da'), S('#d9b441')
    venue.stack(b, [(0, 0.3, 0, 0.065, 0.065), (0, POLE_H * 0.5, 0, 0.055, 0.055), (0, POLE_H, 0, 0.038, 0.038)], 8, white)
    ring = venue.stack(b, [(0, POLE_H + 0.06, 0, 0.075, 0.075)], 6, gold)[0]
    b.fan(ring, (0, POLE_H + 0.15, 0), gold)
    b.fan(ring, (0, POLE_H - 0.02, 0), gold, flip=True)
    kit = Kit()
    kit.built(b, sharp=50, fix_normals=False)
    kit.box((-0.28, 0.0, -0.28), (0.28, 0.26, 0.28), S('#b8b0a2'))
    kit.box((-0.31, 0.26, -0.31), (0.31, 0.31, 0.31), S('#f1f4f8'))  # snow on the block
    return kit.done('skFlagPole', sharp=50)


def build_flag_cloth():
    """A flag, flat: 6 x 4 squares. Its origin is the top corner at the pole; it hangs down and flies to +z. The
    code paints the nation's flag on it (u from the pole outwards, v up) and may wave it."""
    b = Builder()
    w, h = CLOTH
    nu, nv = 6, 4
    rows = [[(0.0, -h * j / nv, 0.06 + w * i / nu) for i in range(nu + 1)] for j in range(nv + 1)]
    b.grid(rows, S('#ffffff'), closed=False, flip=True)  # it faces +x
    obj = b.to_object('skFlagCloth', sharp=60, fix_normals=False)
    vgpm.set_uv(obj, lambda p, n: ((p[2] - 0.06) / w, 1 + p[1] / h))
    return obj


# ---------- the flame ----------

def build_flame_tower():
    """The flame's bowl on its tower: a stepped plinth, a square pillar of pale concrete that narrows upwards, and a
    wide bronze bowl. The origin is on the ground in the middle; the flame stands at FLAME."""
    kit = Kit()
    stone, snow = S('#c9c2b4'), S('#f1f4f8')
    for k, half in enumerate((1.7, 1.35, 1.0)):
        kit.box((-half, 0.3 * k, -half), (half, 0.3 * (k + 1), half), stone)
        kit.box((-half, 0.3 * (k + 1), -half), (half, 0.3 * (k + 1) + 0.05, half), snow)
    b = Builder()
    q4 = math.pi / 4
    s2 = math.sqrt(2)
    venue.stack(b, [(0, 0.9, 0, 0.66 * s2, 0.66 * s2), (0, 10.9, 0, 0.42 * s2, 0.42 * s2)], 4, stone, phase=q4)
    venue.stack(b, [(0, 10.9, 0, 0.56 * s2, 0.56 * s2), (0, 11.25, 0, 0.56 * s2, 0.56 * s2)], 4, S('#b3ab9c'), phase=q4, top=S('#b3ab9c'), bottom=S('#b3ab9c'))
    bronze, soot = S('#8a6a3a'), S('#2a2018')
    n = 12
    venue.stack(b, [(0, 11.25, 0, 0.4, 0.4), (0, 11.6, 0, 0.55, 0.55), (0, 12.25, 0, 1.6, 1.6), (0, BOWL_RIM - 0.12, 0, 1.85, 1.85), (0, BOWL_RIM, 0, 1.85, 1.85)],
                n, [bronze, bronze, S('#7a5c30'), bronze])
    # the rim's top and the inside
    rows = [ring_of(0, BOWL_RIM, 0, 1.85, 1.85, n, 0), ring_of(0, BOWL_RIM, 0, 1.7, 1.7, n, 0), ring_of(0, 12.35, 0, 0.9, 0.9, n, 0)]
    ids = b.grid(rows[::-1], lambda r, c: soot if r == 0 else bronze, closed=True)
    b.cap(ids[0], soot, flip=True)
    kit.built(b, sharp=35, fix_normals=False)
    obj = kit.done('skFlameTower', sharp=35)
    vgpm.fix_normals(obj)
    return obj


def build_flame():
    """A flame of five tongues, FLAME_H tall and about 2.4 m across, to stand at FLAME. The origin is at its foot.
    The code draws it unlit, and may stretch and turn it to make it flicker."""
    b = Builder()
    tongues = [  # where its foot is (x, z), its radius, its height, how far its tip leans, colours from the foot up
        (0.0, 0.0, 0.75, FLAME_H, 0.25, ('#ffb52e', '#ffd75a', '#fff0a8')),
        (0.7, 0.2, 0.5, 1.7, 0.35, ('#f2641c', '#ff8a24', '#ffc040')),
        (-0.5, 0.6, 0.48, 1.5, -0.3, ('#e8521a', '#ff7a1c', '#ffb030')),
        (-0.45, -0.65, 0.5, 1.85, -0.2, ('#f2641c', '#ff8a24', '#ffc040')),
        (0.45, -0.7, 0.42, 1.3, 0.3, ('#e8521a', '#ff7a1c', '#ffb030')),
    ]
    for i, (x, z, r, h, lean, cols) in enumerate(tongues):
        ph = 0.8 * i
        levels = [(x, 0.0, z, r * 0.8, r * 0.8), (x + lean * 0.2, h * 0.3, z, r, r), (x + lean * 0.7, h * 0.68, z + lean * 0.3, r * 0.5, r * 0.5)]
        ids = venue.stack(b, levels, 5, [S(cols[0]), S(cols[1])], phase=ph, bottom=S(cols[0]))
        b.fan(ids[-1], (x + lean, h, z + lean * 0.5), S(cols[2]))
    return b.to_object('skFlame', sharp=30, fix_normals=False)


def build_flame_card():
    """Two upright squares crossed on the flame's foot (the origin), for the filmed flame: assets/oslo1952-flame.webp
    holds 64 pictures of it, 8 x 8, on black, 12 a second, the last running into the first. The texture coordinates
    cover one picture; the code steps through them and adds the picture's light to what is behind it."""
    h = CARD / 2
    uv = lambda p, n: ((p[2] if abs(n[0]) > 0.5 else p[0]) / CARD + 0.5, (p[1] + 0.12) / CARD)
    b = Builder()
    for corners in ([(0, -0.12, h), (0, -0.12, -h), (0, CARD - 0.12, -h), (0, CARD - 0.12, h)], [(-h, -0.12, 0), (h, -0.12, 0), (h, CARD - 0.12, 0), (-h, CARD - 0.12, 0)]):
        b.face([b.vert(q) for q in corners], S('#ffffff'))
    obj = b.to_object('skFlameCard', sharp=30, merge=0, fix_normals=False)
    vgpm.set_uv(obj, uv)
    return obj


FANS = {  # the spectators of the front rows: how tall, half the shoulders' width, where the coat's hem is
    'A': (1.78, 0.235, 0.36),  # a man in an overcoat and a felt hat
    'B': (1.66, 0.2, 0.3),  # a woman in a long coat and a knitted cap
    'C': (1.72, 0.215, 0.66),  # a youth in a short jacket, bare-headed, a scarf round the neck
}


def build_fan(kind):
    """One of the crowd's front rows, a few boxes: the code stands some 1,450 of them along the wall (W.merged),
    each with a coat of its own colour (`paint`) and a hat, cap or scarf of its own (`second`). No backs: they are
    seen from the ice. It faces +x; its origin is between its feet."""
    b = sv.Placed()
    coat, hat = shade('paint'), shade('second')
    legs, skin, hair = S('#24221f'), S('#dcb49a'), S('#4a3a28')
    tall, w, hem = FANS[kind]
    k = tall / 1.75
    dp, hd = 0.125 * k, 0.092 * k
    sh = tall - 0.33 * k
    sv.shell(b, [(0.0, dp * 0.75, w * 0.62), (hem + 0.02, dp * 0.75, w * 0.62)], legs, False)
    sv.shell(b, [(hem, dp * 1.08, w * 0.95), (sh, dp, w), (sh + 0.07 * k, dp * 0.55, w * 0.42)], coat, False)
    sv.shell(b, [(tall - 0.27 * k, hd, hd * 0.92), (tall - 0.07 * k, hd, hd * 0.92)], skin, False)
    if kind == 'A':
        sv.shell(b, [(tall - 0.105 * k, hd * 1.55, hd * 1.55), (tall - 0.085 * k, hd * 1.55, hd * 1.55)], hat, True, top=hat)
        sv.shell(b, [(tall - 0.085 * k, hd * 1.14, hd * 1.14), (tall + 0.03 * k, hd * 1.0, hd * 1.0)], hat, True, top=hat)
    elif kind == 'B':
        sv.shell(b, [(tall - 0.115 * k, hd * 1.14, hd * 1.14), (tall + 0.005 * k, hd * 0.96, hd * 0.96)], hat, True, top=hat)
    else:
        sv.shell(b, [(tall - 0.1 * k, hd * 1.07, hd * 1.07), (tall, hd * 0.97, hd * 0.97)], hair, True, top=hair)
        sv.shell(b, [(sh + 0.01 * k, dp * 0.8, w * 0.6), (sh + 0.1 * k, dp * 0.72, w * 0.5)], hat, False)
    return b.to_object('skFan' + kind, sharp=180, merge=0, fix_normals=False)


def build():
    parts = {
        'skStarter': build_starter(),
        'skLapMan': build_lap_man(),
        'skLapBoard': build_lap_board(),
        'skBellMan': build_bell_man(),
        'skBellArm': build_bell_arm(),
        'skPrincess': build_princess(),
        'skPodium': build_podium(),
        'skFlagPole': build_flag_pole(),
        'skFlagCloth': build_flag_cloth(),
        'skFlameTower': build_flame_tower(),
        'skFlame': build_flame(),
        'skFlameCard': build_flame_card(),
        'skFanA': build_fan('A'),
        'skFanB': build_fan('B'),
        'skFanC': build_fan('C'),
    }
    return parts, META


def check_pictures(parts, folder):
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        P(f'people-part-{name}.png', [parts[name]], (1, 0.3, 0.7), width=800)
    shown = []

    def put(name, at, turn=0.0):
        o = bpy.data.objects.new(f'show-{name}', parts[name].data)
        bpy.context.scene.collection.objects.link(o)
        o.location = vgpm.g2b(at)
        o.rotation_euler = (0, 0, -math.radians(turn))  # round the game's y
        shown.append(o)

    def clear():
        for o in shown:
            bpy.data.objects.remove(o)
        shown.clear()

    put('skStarter', (0, 0, -1.2))
    put('skLapMan', (0, 0, 0))
    put('skLapBoard', (0, 0, 0))
    put('skBellMan', (0, 0, 1.2))
    put('skBellArm', (SHOULDER[0], SHOULDER[1], 1.2 + SHOULDER[2]))
    put('skPrincess', (0, 0, 2.4))
    for j, kind in enumerate('ABC'):
        put('skFan' + kind, (0, 0, 3.4 + 0.7 * j))
    P('people-officials.png', shown, (1, 0.15, 0.3), width=1400)
    P('people-officials-back.png', shown, (-1, 0.3, 0.6), width=1400)
    P('people-officials-side.png', shown, (0.15, 0.1, 1), width=1400)
    clear()
    put('skPodium', (0, 0, 0))
    for z in (-3, 0, 3):
        put('skFlagPole', (-4, 0, z))
        put('skFlagCloth', (-4, 4.0 + (1.5 if z == 0 else 0.0), z))
    put('skPrincess', (1.8, 0, 2.6), 160)
    P('people-ceremony.png', shown, (1, 0.3, 0.45), width=1400)
    clear()
    put('skFlameTower', (0, 0, 0))
    put('skFlame', FLAME)
    put('skStarter', (2.6, 0, 0.5))
    P('people-flame.png', shown, (1, 0.25, 0.5), width=900)
    vgpm.render(os.path.join(folder, 'people-flame-bowl.png'), (0, 12.6, 0), (1, 0.6, 0.5), 6.5, (1000, 800), shown)
    clear()
