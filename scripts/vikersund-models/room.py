# The furnishing of the changing room (mods/changing-room.js): lockers, a bench, a shelf with hooks and what hangs
# and lies on them, a boot rack, the poster's frame, skirting boards and the ceiling lamp.
#
# Everything is in the ROOM's frame, which the mod builds its walls in: +x to the right as the camera sees it, +y up,
# +z towards the camera, the jumper standing on the origin. The back wall is at z = BACK.
#
# The room is drawn unlit (its walls have their light painted on), so the light is worked out here and stored in
# every corner's colour: a lamp strip under the ceiling, a little light from all round, and shade in corners and
# under things (`bake`). Three parts are exported, one for each way the mod draws them:
#   room      colour only
#   roomWood  colour times a picture of pine boards the mod paints (each plank takes one painted board)
#   roomGlow  the lamp: its own colours, no light worked out
# and `meta` tells the mod where the lockers' number plates go, and where things stand on the floor and hang on the
# back wall (for the soft shadows it lays under and behind them).

import math
import os
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import vgpm
from vgpm import Builder, Curve, ring, clamp, lerp, smoothstep, material, g2b, b2g
import body

# the room, as mods/changing-room.js has it
HALF_W = 3.4
BACK = -1.6
FRONT = 5.2
HEIGHT = 3.0
LAMP = (0.2, HEIGHT, 0.4)  # the middle of the lamp strip, which runs along x

# the picture of pine boards the mod paints for `roomWood`: this many boards one above the other, each this long
WOOD_BOARDS = 8
WOOD_METRES = 2.4
WOOD_HEX = '#d6a56f'

LOCKER_X0 = -2.95
LOCKER_W = 0.5
LOCKERS = 4
OWN_LOCKER = 2  # the jumper's: it carries his bib number


class Props:
    def __init__(self):
        self.plain = []
        self.wood = []
        self.glow = []
        self.plates = []
        self.shadows = []  # on the floor: [x, z, width, depth]
        self.wall_shadows = []  # on the back wall: [x, y, width, height]


def C(hex_colour):
    return material(f'room-{hex_colour}', 'solid', hex_colour)


def wood(tint=1.0):
    r, g, b = vgpm.hex_rgb(WOOD_HEX)
    m = material(f'wood-{tint}', 'solid', '#%02x%02x%02x' % tuple(int(round(c * tint * 255)) for c in (r, g, b)))
    m['wood'] = tint
    return m


def box(props, lo, hi, hex_colour, name='box', bevel=0.0):
    o = vgpm.cuboid(name, lo, hi, C(hex_colour))
    if bevel:
        vgpm.bevel(o, bevel, segments=2)
        vgpm.finish(o, 60)
    props.plain.append(o)
    return o


def bar(props, a, b, radius, hex_colour, n=8, radius_b=None):
    o = vgpm.tube_between('bar', a, b, radius, C(hex_colour), n=n, radius_b=radius_b)
    props.plain.append(o)
    return o


def plank(props, lo, hi, board, start=0.0, tint=1.0):
    """A board of pine. Its grain runs along its longest side; it takes painted board number `board`, beginning
    `start` of the way along it (so no two planks show the same knots)."""
    o = vgpm.cuboid('plank', lo, hi, wood(tint))
    size = [hi[a] - lo[a] for a in range(3)]
    grain, width, thick = sorted(range(3), key=lambda a: -size[a])
    board %= WOOD_BOARDS
    # each painted board is 1/8 of the picture's height; stay clear of the dark gap along its upper edge
    v_top = 1 - (board + 0.14) / WOOD_BOARDS
    v_bottom = 1 - (board + 0.96) / WOOD_BOARDS

    def uv(p, n):
        across = width if abs(n[width]) < 0.5 else thick
        t = (p[across] - lo[across]) / max(size[across], 1e-9)
        return (clamp(start + (p[grain] - lo[grain]) / WOOD_METRES), lerp(v_bottom, v_top, clamp(t)))

    vgpm.set_uv(o, uv)
    props.wood.append(o)
    return o


# ---------- lockers ----------

def locker_door(props, index, cx, y0, y1, z_carcass, own):
    blue = C('#2b5186')
    z_door = z_carcass + 0.018
    z_panel = z_door - 0.005
    hw = LOCKER_W / 2 - 0.012

    def rect(inset, z):
        return [(cx - hw + inset, y0 + inset, z), (cx + hw - inset, y0 + inset, z), (cx + hw - inset, y1 - inset, z), (cx - hw + inset, y1 - inset, z)]

    # the door: a slab with a pressed-in panel
    b = Builder()
    ids = b.grid([rect(0, z_carcass), rect(0, z_door), rect(0.03, z_door), rect(0.038, z_panel)], blue, closed=True)
    b.cap(ids[0], blue)
    b.cap(ids[-1], blue, flip=True)
    props.plain.append(b.to_object('door', sharp=25))

    # two rows of louvres: wedges that open downwards
    for top in (y1 - 0.13, y0 + 0.33):
        for k in range(6):
            y = top - k * 0.026
            b = Builder()
            ends = [[(x, y, z_panel), (x, y - 0.026, z_panel + 0.012), (x, y - 0.026, z_panel)] for x in (cx - 0.15, cx + 0.15)]
            ids = b.grid(ends, C('#31598f'), closed=True)
            b.cap(ids[0], blue)
            b.cap(ids[1], blue, flip=True)
            props.plain.append(b.to_object('louvre', sharp=25))

    # the handle: a plate, a pivot and a lever; a padlock on the other jumpers' lockers
    hx = cx + 0.15
    box(props, (hx - 0.026, 0.975, z_panel), (hx + 0.026, 1.145, z_panel + 0.004), '#1d2632')
    bar(props, (hx, 1.09, z_panel + 0.004), (hx, 1.09, z_panel + 0.03), 0.012, '#aab3bf')
    box(props, (hx - 0.07, 1.079, z_panel + 0.024), (hx + 0.014, 1.101, z_panel + 0.036), '#b9c1cc')
    if not own:
        box(props, (hx - 0.012, 1.012, z_panel + 0.004), (hx + 0.012, 1.03, z_panel + 0.012), '#8c96a3')
        box(props, (hx - 0.011, 0.999, z_panel + 0.012), (hx + 0.011, 1.02, z_panel + 0.016), '#9aa3ae')
        box(props, (hx - 0.017, 0.972, z_panel + 0.007), (hx + 0.017, 1.0, z_panel + 0.021), '#c9a13a')

    # three hinges down the left edge
    for y in (y0 + 0.2, (y0 + y1) / 2, y1 - 0.2):
        bar(props, (cx - hw - 0.004, y - 0.035, z_door + 0.003), (cx - hw - 0.004, y + 0.035, z_door + 0.003), 0.008, '#7f8996')

    # the number plate's holder (the mod lays the painted number on it), and a name card on the jumper's own
    box(props, (cx - 0.053, 1.468, z_panel), (cx + 0.053, 1.536, z_panel + 0.003), '#8c7226')
    props.plates.append({'kind': 'number', 'locker': index, 'own': own, 'at': [round(cx, 4), 1.502, round(z_panel + 0.0042, 4)], 'size': [0.098, 0.06]})
    if own:
        box(props, (cx - 0.072, 1.392, z_panel), (cx + 0.072, 1.438, z_panel + 0.003), '#9aa3ae')
        props.plates.append({'kind': 'name', 'locker': index, 'own': own, 'at': [round(cx, 4), 1.415, round(z_panel + 0.0042, 4)], 'size': [0.134, 0.036]})


def lockers(props):
    x0, x1 = LOCKER_X0, LOCKER_X0 + LOCKERS * LOCKER_W
    z = BACK + 0.44
    box(props, (x0 - 0.005, 0.0, BACK), (x1 + 0.005, 0.1, z - 0.03), '#0c1016')  # plinth
    box(props, (x0 - 0.012, 0.1, BACK), (x1 + 0.012, 2.03, z), '#152744')  # carcass
    box(props, (x0 - 0.02, 2.03, BACK), (x1 + 0.02, 2.06, z + 0.024), '#1d3358')  # top
    for i in range(LOCKERS):
        locker_door(props, i, x0 + LOCKER_W * (i + 0.5), 0.13, 1.99, z, i == OWN_LOCKER)
    props.wall_shadows.append([x1 + 0.08, 1.0, 0.5, 2.4])


# ---------- bench, with a bag on it ----------

def bench(props):
    x0, x1 = -2.75, -0.95
    for k in range(4):
        z = -1.11 + k * 0.1
        plank(props, (x0, 0.44, z), (x1, 0.468, z + 0.08), k, start=(0.0, 0.14, 0.05, 0.21)[k], tint=(1.0, 0.94, 1.03, 0.97)[k])
    steel = '#1d2026'
    for x in (-2.52, -1.18):
        for z in (-1.075, -0.765):
            box(props, (x - 0.015, 0.0, z - 0.015), (x + 0.015, 0.44, z + 0.015), steel)
        box(props, (x - 0.015, 0.41, -1.09), (x + 0.015, 0.44, -0.75), steel)
        box(props, (x - 0.012, 0.12, -1.075), (x + 0.012, 0.145, -0.765), steel)
    box(props, (-2.52, 0.392, -0.935), (-1.18, 0.422, -0.905), steel)

    # a kit bag: a roll lying along the bench
    cx, cy, cz = -2.3, 0.468 + 0.105, -0.93
    navy, red, white = C('#1d2f5a'), C('#c8102e'), C('#e9e6df')
    keys = [ring(y, f=0.105, o=0.125, p=3.0) for y in (-0.2, 0.0, 0.2)]

    def pick(q):
        return red if abs(q[1]) > 0.155 else white if abs(q[1]) < 0.02 else navy

    lie = lambda q: (cx + q[1], cy + q[0], cz - q[2])
    ys = [-0.2, -0.155, -0.09, -0.02, 0.02, 0.09, 0.155, 0.2]
    bag = body.tube('bag', keys, 14, ys, pick, bottom=0.045, top=0.045, deform=lie, sharp=60)
    props.plain.append(bag)
    for dz in (-0.045, 0.045):  # two handles, lying flat on top
        box(props, (cx - 0.11, cy + 0.1, cz + dz - 0.012), (cx + 0.11, cy + 0.112, cz + dz + 0.012), '#101623')


# ---------- the shelf with hooks, and what is on them ----------

def towel(props, cx, top, bottom):
    """A towel over a hook: gathered at the top, hanging in folds."""
    white, red = C('#f1efe9'), C('#c8102e')
    zc = BACK + 0.07
    width = Curve([(bottom, 0.17), (top - 0.2, 0.155), (top - 0.07, 0.10), (top - 0.012, 0.04)])
    us = [-1 + 2 * k / 12 for k in range(13)]
    fold = lambda u, y: 0.017 * math.sin(u * 5.6 + 0.6) * clamp((top - y) / 0.35)
    ys = [bottom, bottom + 0.04, bottom + 0.065, bottom + 0.09, bottom + 0.115, bottom + 0.2, bottom + 0.3, top - 0.2, top - 0.12, top - 0.06, top - 0.012]
    rows = []
    for y in ys:
        w = width(y)
        rows.append([(cx + u * w, y, zc + 0.009 + fold(u, y)) for u in us] + [(cx + u * w, y, zc - 0.009 + fold(u, y)) for u in reversed(us)])
    b = Builder()
    stripe = lambda r, c: red if r in (1, 3) else white
    ids = b.grid(rows, stripe, closed=True)
    b.cap(ids[0], white)
    b.cap(ids[-1], white, flip=True)
    props.plain.append(b.to_object('towel', sharp=70))


def jacket(props, cx, top):
    """A team jacket on a hanger: navy, with red sleeves and a white band over the chest."""
    navy, red, white, dark = C('#1b2f5e'), C('#c8102e'), C('#ece9e2'), C('#12203f')
    zc = BACK + 0.1
    hang = lambda q: (cx + q[2], q[1], zc + q[0])
    keys = [
        ring(top - 0.62, f=0.055, b=0.045, o=0.215, p=3.2),
        ring(top - 0.56, f=0.058, b=0.047, o=0.222, p=3.2),
        ring(top - 0.3, f=0.062, b=0.05, o=0.226, p=3.0),
        ring(top - 0.08, f=0.058, b=0.05, o=0.236, p=2.8),
        ring(top - 0.02, f=0.044, b=0.04, o=0.2, p=2.5),
    ]
    ys = [top - 0.62, top - 0.585, top - 0.5, top - 0.38, top - 0.26, top - 0.215, top - 0.14, top - 0.08, top - 0.045, top - 0.02]

    def pick(q):
        y = q[1]
        return dark if y < top - 0.585 else white if top - 0.26 <= y < top - 0.215 else navy

    props.plain.append(body.tube('jacket', keys, 20, ys, pick, bottom=0, top=0.03, deform=hang, sharp=60))
    # the collar, and the hanger's hook up to the peg
    collar = [ring(top - 0.03, f=0.05, o=0.07), ring(top + 0.035, f=0.045, o=0.062)]
    props.plain.append(body.tube('collar', collar, 12, 2, navy, bottom=None, top=0, deform=hang, sharp=60))
    bar(props, (cx, top + 0.03, zc), (cx, top + 0.09, zc - 0.005), 0.004, '#9aa3ae', n=6)
    # the sleeves hang at the sides, cuffs at the bottom
    for side in (-1, 1):
        keys = [
            ring(top - 0.6, f=0.04, o=0.043, cz=side * 0.262),
            ring(top - 0.3, f=0.046, o=0.048, cz=side * 0.252),
            ring(top - 0.05, f=0.05, o=0.052, cz=side * 0.225),
        ]
        ys = [top - 0.6, top - 0.565, top - 0.43, top - 0.3, top - 0.17, top - 0.05]
        pick = lambda q: white if q[1] < top - 0.565 else red
        props.plain.append(body.tube('sleeve', keys, 10, ys, pick, bottom=0, top=0.04, deform=hang, sharp=60))


def spare_helmet(props, at, yaw):
    """The jumper's spare helmet, goggles on, standing on the shelf."""
    m = dict(body.M())
    b = Builder()
    body.build_helmet(b, m)
    body.build_strap(b, {'helmet': C('#14171c')})
    body.build_goggles(b, m)
    # its padding: the inside of the shell, seen from below
    n = 24
    thetas = [2 * math.pi * k / n for k in range(n)]
    rows = [[body.on_helmet(t, lerp(body.helmet_rim(t) + 0.03, 0.16, f), -0.017) for t in thetas] for f in (0.0, 0.5, 1.0)]
    liner = C('#2a2d33')
    ids = b.grid(rows, liner, closed=True, flip=True)
    b.fan(ids[-1], (body.HC, 0.19, 0), liner, flip=True)
    helmet = b.to_object('helmet', sharp=48, fix_normals=False)
    lens = body.build_lens(m)
    c, s = math.cos(yaw), math.sin(yaw)
    for o in (helmet, lens):
        vgpm.transform(o, lambda p: (at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c))
        props.plain.append(o)


def shelf(props):
    plank(props, (-0.9, 1.6, BACK), (0.85, 1.72, BACK + 0.02), 4, start=0.1)  # the board the hooks are on
    plank(props, (-0.92, 1.84, BACK), (0.87, 1.865, BACK + 0.26), 5, start=0.02, tint=1.04)  # the shelf
    for x in (-0.78, -0.03, 0.74):  # brackets
        box(props, (x - 0.012, 1.7, BACK + 0.02), (x + 0.012, 1.84, BACK + 0.034), '#2a2e35')
        box(props, (x - 0.012, 1.826, BACK + 0.02), (x + 0.012, 1.84, BACK + 0.24), '#2a2e35')
        bar(props, (x, 1.712, BACK + 0.03), (x, 1.83, BACK + 0.2), 0.008, '#2a2e35', n=6)
    hooks = (-0.75, -0.47, -0.19, 0.09, 0.37, 0.65)
    for x in hooks:
        box(props, (x - 0.014, 1.63, BACK + 0.02), (x + 0.014, 1.69, BACK + 0.026), '#8c96a3')
        bar(props, (x, 1.655, BACK + 0.026), (x, 1.676, BACK + 0.088), 0.007, '#aab3bf')
        bar(props, (x, 1.676, BACK + 0.088), (x, 1.68, BACK + 0.1), 0.011, '#aab3bf')
    towel(props, hooks[5], 1.69, 1.07)
    jacket(props, hooks[3], 1.6)  # (the jumper stands in front of the hooks further left)
    props.wall_shadows += [[-0.02, 1.74, 2.2, 0.46], [hooks[5], 1.34, 0.56, 0.9], [hooks[3], 1.26, 0.84, 1.0]]
    # on the shelf: the spare helmet, a drinking bottle, two folded towels
    top = 1.865
    spare_helmet(props, (0.4, top + 0.036, BACK + 0.13), math.radians(-68))
    x, z = -0.7, BACK + 0.12
    bar(props, (x, top, z), (x, top + 0.17, z), 0.034, '#d7263d', n=12)
    bar(props, (x, top + 0.17, z), (x, top + 0.2, z), 0.034, '#d7263d', n=12, radius_b=0.017)
    bar(props, (x, top + 0.2, z), (x, top + 0.228, z), 0.019, '#ece9e2', n=12)
    box(props, (-0.5, top, BACK + 0.035), (-0.2, top + 0.04, BACK + 0.225), '#f1efe9', bevel=0.012)
    box(props, (-0.49, top + 0.04, BACK + 0.04), (-0.21, top + 0.076, BACK + 0.22), '#c8102e', bevel=0.012)


# ---------- the boot rack ----------

def spare_boot(props, at, left):
    """A jumping boot standing on its own: the foot of the jumper's boot with its shaft, leaning forward as they do."""
    m = body.M()
    white, red, dark = m['boot'], C('#c8102e'), C('#1a1c21')
    ankle = body.ANKLE_H
    keys = [
        ring(ankle, f=0.056, b=0.058, o=0.055, i=0.054),
        ring(0.2, f=0.055, b=0.06, o=0.055, i=0.054),
        ring(0.25, f=0.054, b=0.063, o=0.056, i=0.055),
        ring(0.3, f=0.055, b=0.066, o=0.057, i=0.056),
        ring(0.32, f=0.055, b=0.066, o=0.057, i=0.056),
    ]
    lean = math.radians(13)

    def stand(q):
        x, y, z = q
        y -= body.CUFF_TILT * math.cos(math.atan2(z, x)) * clamp((y - 0.2) / 0.1)
        h = y - ankle
        return (x * math.cos(lean) + h * math.sin(lean), ankle - x * math.sin(lean) + h * math.cos(lean), z)

    pick = lambda q: dark if q[1] > 0.3195 else red if q[1] > 0.299 else white
    shaft = body.tube('shaft', keys, 16, [ankle, 0.2, 0.25, 0.3, 0.32], pick, bottom=None, top=0, deform=stand, sharp=45)
    boot = vgpm.join([body.build_boot(m), shaft], 'spare-boot')
    side = -1 if left else 1
    # toes towards the room: the boot's forward (x) becomes the room's z
    vgpm.transform(boot, lambda p: (at[0] - p[2] * side, at[1] + p[1] - body.SOLE_Y, at[2] + p[0]))
    if left:
        vgpm.fix_normals(boot)
    vgpm.finish(boot, 45)
    props.plain.append(boot)


def boot_rack(props):
    x0, x1 = 1.42, 1.96
    z0 = BACK + 0.05
    steel = '#2a2e35'
    for x in (x0 + 0.02, x1 - 0.02):
        for z in (z0 + 0.02, z0 + 0.32):
            box(props, (x - 0.011, 0.0, z - 0.011), (x + 0.011, 0.2, z + 0.011), steel)
        box(props, (x - 0.011, 0.178, z0 + 0.02), (x + 0.011, 0.2, z0 + 0.32), steel)
    for k in range(3):
        z = z0 + 0.01 + k * 0.118
        plank(props, (x0, 0.2, z), (x1, 0.218, z + 0.09), 6 + k, start=0.3 + 0.1 * k, tint=(0.96, 1.02, 0.93)[k])
    for x, left in ((x0 + 0.15, True), (x1 - 0.15, False)):
        spare_boot(props, (x, 0.218, z0 + 0.1), left)
    props.shadows.append([round((x0 + x1) / 2, 3), round(z0 + 0.2, 3), 0.85, 0.6])
    props.wall_shadows.append([round((x0 + x1) / 2, 3), 0.24, 0.8, 0.6])


# ---------- on the walls and the ceiling ----------

def poster_frame(props):
    # round the poster the mod hangs at x 1.85 to 2.65, y 1.2 to 2.33
    x0, x1, y0, y1 = 1.85, 2.65, 1.2, 2.33
    w, black = 0.034, '#17191e'
    z0, z1 = BACK, BACK + 0.03
    box(props, (x0 - w, y0 - w, z0), (x0 + 0.003, y1 + w, z1), black)
    box(props, (x1 - 0.003, y0 - w, z0), (x1 + w, y1 + w, z1), black)
    box(props, (x0 - w, y0 - w, z0), (x1 + w, y0 + 0.003, z1), black)
    box(props, (x0 - w, y1 - 0.003, z0), (x1 + w, y1 + w, z1), black)


def skirting(props):
    h, d = 0.09, 0.014
    runs = [((-0.93, 0, BACK), (1.2, h, BACK + d)), ((1.2, 0, BACK), (HALF_W, h, BACK + d))]
    step = (FRONT - BACK) / 4
    for k in range(4):
        z = BACK + k * step
        runs.append(((HALF_W - d, 0, z), (HALF_W, h, z + step)))
        runs.append(((-HALF_W, 0, z), (-HALF_W + d, h, z + step)))
    for i, (lo, hi) in enumerate(runs):
        plank(props, lo, hi, i * 3 + 1, start=0.07 * (i % 3), tint=0.8)


def lamp(props):
    """A strip light under the ceiling. It is the light, so its colours are its own."""
    x, y, z = LAMP
    half = 0.87
    housing = vgpm.cuboid('lamp-housing', (x - half, y - 0.05, z - 0.17), (x + half, y, z + 0.17), C('#aeb2b8'))
    props.glow.append(housing)
    for end in (-1, 1):
        props.glow.append(vgpm.cuboid('lamp-end', (x + end * half - 0.012, y - 0.095, z - 0.15), (x + end * half + 0.012, y - 0.05, z + 0.15), C('#7f858d')))
    # the diffuser: half a tube of milky plastic
    glow = C('#fff6e2')
    b = Builder()
    rows = [[(xx, y - 0.05 - 0.045 * math.sin(math.pi * k / 8), z + 0.14 * math.cos(math.pi * k / 8)) for k in range(9)] for xx in (x - half + 0.012, x + half - 0.012)]
    ids = b.grid(rows, glow, closed=False, flip=True)
    props.glow.append(b.to_object('lamp-diffuser', sharp=60, fix_normals=False))


# ---------- the light ----------

def hemisphere(n):
    """n directions over a hemisphere round +z, more of them near the pole (as light falls on a matt surface)."""
    out = []
    for i in range(n):
        u = (i + 0.5) / n
        phi = i * 2.399963229728653  # the golden angle
        r = math.sqrt(u)
        out.append((r * math.cos(phi), r * math.sin(phi), math.sqrt(1 - u)))
    return out


def bake(objs):
    """Work out the light at every corner of the objects and store colour x light in the 'baked' attribute (and in
    'preview', the same with the wood's own colour, for the check pictures)."""
    verts = []
    polys = []
    for o in objs:
        base = len(verts)
        verts += [o.matrix_world @ v.co for v in o.data.vertices]
        polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    # the room itself shades what stands against it
    w, h = HALF_W, HEIGHT
    for quad in ([(-w, 0, FRONT), (w, 0, FRONT), (w, 0, BACK), (-w, 0, BACK)],
                 [(-w, 0, BACK), (w, 0, BACK), (w, h, BACK), (-w, h, BACK)],
                 [(-w, 0, FRONT), (-w, 0, BACK), (-w, h, BACK), (-w, h, FRONT)],
                 [(w, 0, BACK), (w, 0, FRONT), (w, h, FRONT), (w, h, BACK)]):
        base = len(verts)
        verts += [Vector(g2b(p)) for p in quad]
        polys.append([base, base + 1, base + 2, base + 3])
    tree = BVHTree.FromPolygons(verts, polys)
    lamps = [Vector(g2b((LAMP[0] + dx, LAMP[1] - 0.13, LAMP[2]))) for dx in (-0.7, -0.35, 0.0, 0.35, 0.7)]
    dirs = hemisphere(28)
    up = Vector((0, 0, 1))  # Blender's up
    reach = 0.45
    wood_rgb = [vgpm.srgb_to_linear(c) for c in vgpm.hex_rgb(WOOD_HEX)]

    def light(p, n):
        # shade from what is near
        t = n.cross(up if abs(n.z) < 0.9 else Vector((1, 0, 0))).normalized()
        s = n.cross(t)
        shade = 0.0
        for dx, dy, dz in dirs:
            hit = tree.ray_cast(p, t * dx + s * dy + n * dz, reach)
            if hit[0] is not None:
                shade += 1 - hit[3] / reach
        open_ = 1 - 0.9 * shade / len(dirs)
        # the lamp strip
        direct = 0.0
        for lp in lamps:
            to = lp - p
            dist = to.length
            to /= dist
            facing = (n.dot(to) + 0.25) / 1.25
            if facing > 0 and tree.ray_cast(p, to, dist - 0.02)[0] is None:
                direct += facing / (1 + (dist / 2.4) ** 2)
        direct *= 1.55 / len(lamps)
        around = lerp(0.2, 0.3, n.z * 0.5 + 0.5)  # a little more from the pale ceiling than from the floor
        return (around + direct) * (0.25 + 0.75 * open_)

    for o in objs:
        me = o.data
        baked = me.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER')
        preview = me.color_attributes.new('preview', 'FLOAT_COLOR', 'CORNER')
        normals = me.corner_normals
        seen = {}
        for poly in me.polygons:
            m = me.materials[poly.material_index]
            albedo = [vgpm.srgb_to_linear(c / 255) for c in m['srgb']]
            tint = m.get('wood')
            centre = poly.center
            for li in poly.loop_indices:
                vi = me.loops[li].vertex_index
                n = normals[li].vector
                flat = n.dot(poly.normal) > 0.999
                key = (poly.index, vi) if flat else (vi, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if key not in seen:
                    v = me.vertices[vi].co
                    p = (v.lerp(centre, 0.12) if flat else v) + n * 0.003
                    seen[key] = light(o.matrix_world @ p, n)
                lit = seen[key]
                warm = (lit, lit * 0.97, lit * 0.9)
                if tint:
                    baked.data[li].color = (*[min(1.0, tint * c) for c in warm], 1)
                    preview.data[li].color = (*[min(1.0, tint * a * c) for a, c in zip(wood_rgb, warm)], 1)
                else:
                    colour = (*[min(1.0, a * c) for a, c in zip(albedo, warm)], 1)
                    baked.data[li].color = colour
                    preview.data[li].color = colour
        me.color_attributes.active_color = preview
        me.color_attributes.render_color_index = list(me.color_attributes).index(preview)


def unlit(objs):
    """The lamp's parts: the colour is the material's own."""
    for o in objs:
        me = o.data
        baked = me.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER')
        for poly in me.polygons:
            c = [vgpm.srgb_to_linear(v / 255) for v in me.materials[poly.material_index]['srgb']]
            for li in poly.loop_indices:
                baked.data[li].color = (*c, 1)
        me.color_attributes.active_color = baked
        me.color_attributes.render_color_index = 0


# ---------- everything ----------

def build():
    props = Props()
    lockers(props)
    bench(props)
    shelf(props)
    boot_rack(props)
    poster_frame(props)
    skirting(props)
    lamp(props)
    plain = vgpm.join(props.plain, 'room')
    wooden = vgpm.join(props.wood, 'roomWood')
    glow = vgpm.join(props.glow, 'roomGlow')
    bake([plain, wooden])
    unlit([glow])
    meta = {'plates': props.plates, 'shadows': props.shadows, 'wallShadows': props.wall_shadows, 'wood': {'boards': WOOD_BOARDS, 'metres': WOOD_METRES}}
    return {'room': plain, 'roomWood': wooden, 'roomGlow': glow}, meta


def check_pictures(parts, folder):
    """The room as the mod's camera sees it, and close-ups. The walls and floor here are stand-ins (the mod paints
    its own), lit the same way so the props can be judged against them."""
    scene = bpy.context.scene
    sh = scene.display.shading
    sh.light = 'FLAT'
    sh.color_type = 'VERTEX'
    sh.show_cavity = False
    sh.show_backface_culling = True
    w, h = HALF_W, HEIGHT
    b = Builder()

    def sheet(origin, du, dv, nu, nv, mat):
        rows = [[tuple(origin[a] + du[a] * i / nu + dv[a] * j / nv for a in range(3)) for i in range(nu + 1)] for j in range(nv + 1)]
        b.grid(rows, mat, closed=False, flip=True)

    pine, floor = C('#d0a06a'), C('#a97042')
    sheet((-w, 0, BACK), (2 * w, 0, 0), (0, h, 0), 28, 12, pine)
    sheet((-w, 0, FRONT), (2 * w, 0, 0), (0, 0, BACK - FRONT), 28, 28, floor)
    sheet((w, 0, BACK), (0, 0, FRONT - BACK), (0, h, 0), 28, 12, pine)
    sheet((-w, 0, FRONT), (0, 0, BACK - FRONT), (0, h, 0), 28, 12, pine)
    walls = b.to_object('stand-in-walls', sharp=30, fix_normals=False)
    bake([walls])
    shown = list(parts.values()) + [walls]
    R = lambda file, *a: vgpm.render(os.path.join(folder, file), *a, objs=shown)
    R('room.png', (0.3, 1.3, -0.8), (0.12, 0.05, 1), 6.4, (1500, 800))
    R('room-lockers.png', (-1.95, 1.05, -1.2), (0.25, 0.08, 1), 2.6, (1100, 1100))
    R('room-locker-close.png', (-1.7, 1.25, -1.15), (0.3, 0.05, 1), 1.0, (1100, 1100))
    R('room-shelf.png', (0.0, 1.5, -1.45), (0.1, -0.08, 1), 2.1, (1300, 900))
    R('room-rack.png', (1.78, 0.25, -1.35), (0.3, 0.45, 1), 1.1, (1100, 900))
    R('room-bench.png', (-1.85, 0.4, -0.95), (0.4, 0.5, 1), 2.4, (1300, 800))
    bpy.data.objects.remove(walls)
