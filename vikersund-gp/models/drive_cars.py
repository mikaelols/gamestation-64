# The drive to Bislett, Oslo 1952 (vikersund-gp/DRIVE.md, section 10.1): the vehicles, for mods/drive-world.js.
# Writes drive-cars.vgm.
#
# A vehicle's frame: +x forward, +y up, +z to its right, metres; the origin on the road under the middle of the
# wheelbase. Bodies have no wheels: a wheel is a part of its own, its origin at its centre, its axle along z and
# its outer face at +z. `meta.driveCars` says where the wheels go, and the lamps, the outline for collisions, the
# door's hinge, the seats, the plates and the pennant's foot.
#
# Colour is in the corners, and the light is worked into them (drive_kit.bake): the sky in black paint and in
# chrome, the grey of glass, a dusting of snow on canvas. `paint` is a body colour the game tints.
#
#   the court's car   limoBody, limoGlass, limoWheel, limoPlate, limoPennant, limoRider, limoDriver, limoDoor,
#                     limoDoorGlass
#
# The court's car is the King's A-1 as the photographs show it (Oslo Museum's of 7 June 1945; the car itself in
# Dronning Sonjas KunstStall, 2024): a 1939 four-door open car with a boot at the back, black, a spare wheel under
# a cover in each front wing, wide white-walled tyres, its tan canvas top raised for February. No maker's name or
# badge is on it.

import math
import os
import bpy
from mathutils import Vector
import vgpm
import drive_kit as dk
from drive_kit import B, S, P, P2, bake, joined, wob
from vgpm import Curve, clamp, lerp, smoothstep

BUDGET = {
    'limoBody': 4200, 'limoGlass': 60, 'limoWheel': 180, 'limoPlate': 4, 'limoPennant': 48, 'limoRider': 220, 'limoDriver': 240,
    'limoDoor': 160, 'limoDoorGlass': 4,
}

# ---------- the court's car ----------

AXF, AXR = 1.675, -1.675  # the axles: a wheelbase of 3.35
WHEEL_Z = 0.75  # half the track of 1.50
WHEEL_R = 0.37
WHEEL_W = 0.18
LIMO_SIZE = (5.45, 1.95, 1.70)
X_FRONT, X_REAR = 2.50, -2.95

BLACK = S('#0b0c0f', 'gloss')
CHROME = S('#c9ced6', 'chrome')
TRIM = S('#c9ced6', 'trim')  # bright metal seen flat: a strip, a guard, a staff
CANVAS = S('#9c8a70', 'cloth')
GLASS = S('#18202a', 'glass')
LINING = S('#5f5343')
LEATHER = S('#6b452c')
CARPET = S('#2a2622')
RUBBER = S('#151517')
DARK = S('#08080a')
LENS = S('#efe8c9')
FOG = S('#e3b23a')
RED = S('#b3202a')
WHITEWALL = S('#eeeae0')

# The body from the scuttle to the tail, station by station: x, the sill (its height, half its width), the window
# sill (height, half width), the top's side rail or the deck's shoulder (height, half width), the height on the
# centre line.
LIMO_SHELL = [
    (0.62, 0.50, 0.63, 1.095, 0.67, 1.105, 0.655, 1.135),   # where the bonnet ends
    (0.40, 0.39, 0.765, 1.095, 0.765, 1.105, 0.75, 1.14),   # the windscreen's foot
    (0.12, 0.38, 0.785, 1.095, 0.78, 1.52, 0.66, 1.60),     # its top: the canvas begins
    (-0.18, 0.38, 0.79, 1.095, 0.785, 1.545, 0.68, 1.665),
    (-0.48, 0.38, 0.795, 1.095, 0.79, 1.555, 0.685, 1.69),  # the post between the doors
    (-0.50, 0.38, 0.795, 1.095, 0.79, 1.555, 0.685, 1.692),
    (-0.52, 0.38, 0.795, 1.095, 0.79, 1.555, 0.685, 1.694),
    (-0.76, 0.38, 0.795, 1.095, 0.79, 1.555, 0.685, 1.70),
    (-1.00, 0.38, 0.795, 1.095, 0.79, 1.55, 0.683, 1.698),
    (-1.27, 0.38, 0.79, 1.095, 0.785, 1.54, 0.675, 1.685),  # the rear door's window ends
    (-1.33, 0.38, 0.79, 1.095, 0.785, 1.535, 0.67, 1.678),  # its hinges
    (-1.62, 0.39, 0.78, 1.095, 0.775, 1.485, 0.655, 1.62),  # the rear bow
    (-1.72, 0.39, 0.775, 1.095, 0.77, 1.405, 0.65, 1.515),  # the rear window's top
    (-1.86, 0.40, 0.77, 1.09, 0.765, 1.24, 0.655, 1.315),   # and its foot
    (-2.02, 0.40, 0.76, 1.065, 0.755, 1.078, 0.70, 1.105),  # the canvas ends on the deck
    (-2.20, 0.41, 0.74, 0.985, 0.73, 1.0, 0.66, 1.02),
    (-2.42, 0.42, 0.70, 0.87, 0.69, 0.89, 0.60, 0.915),
    (-2.60, 0.43, 0.64, 0.72, 0.62, 0.745, 0.52, 0.775),
    (-2.72, 0.44, 0.57, 0.60, 0.55, 0.625, 0.44, 0.655),
    (-2.79, 0.45, 0.50, 0.52, 0.47, 0.54, 0.36, 0.565),
]
VEE = {1: 0.075, 2: 0.06, 3: 0.02}  # the windscreen is two panes that meet in a point: its middle stands this far forward
DOOR_X = (-0.50, -1.33)  # the right rear door, hung on its rear edge
HINGE = (-1.33, 0.0, 0.785)
DOOR_OPEN = -70.0  # three.js rotation.y, degrees, for the door wide open

SEAT_Y = 0.62
RIDER_SEAT = (-1.48, SEAT_Y, 0.31)
DRIVER_SEAT = (-0.36, SEAT_Y, -0.38)
STEER_HUB = (0.03, 1.00, -0.38)
PENNANT_FOOT = (1.95, 0.905, 0.66)
PENNANT_STAFF = 0.44
PENNANT = (0.30, 0.20)
PLATE = (0.34, 0.11)
PLATE_FRONT = (2.475, 0.47, -0.36)
PLATE_REAR = (-2.815, 0.60, 0.0)
HEADLAMP = (2.085, 0.875, 0.47)
FOGLAMP = (2.455, 0.60, 0.30)
TAILLAMP = (-2.69, 0.60, 0.775)

HOOD_W = Curve([(0.62, 0.67), (1.0, 0.585), (1.4, 0.49), (1.75, 0.39), (2.02, 0.285), (2.2, 0.185), (2.31, 0.105), (2.37, 0.05)])
HOOD_TOP = Curve([(0.62, 1.135), (1.0, 1.13), (1.4, 1.11), (1.75, 1.08), (2.02, 1.04), (2.2, 0.995), (2.31, 0.955), (2.37, 0.925)])
HOOD_STRIP = Curve([(0.62, 1.0125), (1.4, 1.0), (2.02, 0.972), (2.37, 0.90)])
HOOD_X = [2.37, 2.31, 2.2, 2.02, 1.75, 1.4, 1.0, 0.62]

# the front wing over the wheel and down to the running board
FW_TOP = Curve([(0.62, 0.42), (0.85, 0.56), (1.05, 0.70), (1.25, 0.82), (1.45, 0.905), (1.675, 0.935), (1.9, 0.92), (2.12, 0.84), (2.27, 0.68), (2.34, 0.50)])
FW_OUT = Curve([(0.62, 0.95), (1.2, 0.97), (1.675, 0.975), (1.95, 0.965), (2.14, 0.91), (2.27, 0.78), (2.34, 0.60)])
FW_IN = Curve([(0.62, 0.60), (1.0, 0.515), (1.4, 0.42), (1.75, 0.32), (2.0, 0.22), (2.1, 0.30), (2.17, 0.40), (2.27, 0.44), (2.34, 0.45)])
FW_YIN = Curve([(0.62, 0.38), (0.85, 0.46), (1.05, 0.60), (1.25, 0.72), (1.45, 0.775), (1.75, 0.78), (2.0, 0.765), (2.1, 0.72), (2.17, 0.66), (2.27, 0.56), (2.34, 0.47)])
# the rear wing
RW_TOP = Curve([(-0.95, 0.42), (-1.10, 0.60), (-1.30, 0.80), (-1.50, 0.905), (-1.70, 0.935), (-1.95, 0.91), (-2.2, 0.83), (-2.45, 0.69), (-2.62, 0.57), (-2.70, 0.50)])
RW_OUT = Curve([(-0.95, 0.93), (-1.15, 0.965), (-1.675, 0.975), (-2.1, 0.96), (-2.4, 0.91), (-2.6, 0.83), (-2.70, 0.76)])
RW_IN = Curve([(-0.95, 0.77), (-2.02, 0.75), (-2.20, 0.72), (-2.42, 0.68), (-2.60, 0.61), (-2.70, 0.56)])
RW_YIN = Curve([(-0.95, 0.39), (-1.10, 0.52), (-1.30, 0.70), (-1.50, 0.80), (-1.70, 0.83), (-2.0, 0.80), (-2.25, 0.72), (-2.5, 0.58), (-2.70, 0.47)])
ARCH = 0.43  # the wheel openings' radius


def shell_ring(k):
    x, yb, wb, belt, wbelt, yr, wr, yt = LIMO_SHELL[k]
    vee = VEE.get(k, 0.0)
    h = belt - yb  # the bright strip lies just under the window sill; where the side is low (the tail) it keeps its share
    half = [(wb, yb), (max(wb, wbelt) + 0.012, yb + 0.5 * h), (wbelt + 0.004, max(belt - 0.095, yb + 0.72 * h)), (wbelt + 0.004, max(belt - 0.07, yb + 0.82 * h)),
            (wbelt - 0.006, belt), (wr, yr), (0.88 * wr, yr + 0.62 * (yt - yr)), (0.66 * wr, yr + 0.9 * (yt - yr)), (0.0, yt)]
    pts = [(x + (vee * (1 - z / wr) if j >= 5 else 0.0), y, z) for j, (z, y) in enumerate(half)]
    return pts + [(px, y, -z) for px, y, z in pts[-2::-1]]


def limo_cells():
    """The shell's quads, turned outwards: (from x, to x, which strip counted from the sill, which side, the quad)."""
    rings = [shell_ring(k) for k in range(len(LIMO_SHELL))]
    for r in range(len(rings) - 1):
        xa, xb = LIMO_SHELL[r][0], LIMO_SHELL[r + 1][0]
        for c in range(16):
            cc, side = (c, 1) if c < 8 else (15 - c, -1)
            yield xa, xb, cc, side, [rings[r][c], rings[r][c + 1], rings[r + 1][c + 1], rings[r + 1][c]]


def limo_kind(xa, xb, cc, side):
    """What a quad of the shell is, and whether it belongs to the right rear door."""
    within = lambda front, back: xa <= front + 1e-6 and xb >= back - 1e-6
    door = side > 0 and cc <= 4 and within(*DOOR_X) and not (cc == 0 and within(-1.00, DOOR_X[1]))  # the wing covers its low rear corner
    if cc >= 5 and within(0.40, 0.12):
        kind = 'glass'  # the windscreen
    elif cc == 4 and (within(0.40, -0.48) or within(-0.52, -1.27)):
        kind = 'glass'  # the doors' windows
    elif cc == 7 and within(-1.72, -1.86):
        kind = 'glass'  # the rear window in the canvas
    elif cc == 2 and xb >= -2.21:
        kind = 'chrome'  # the strip along the body
    elif cc == 4 and within(-0.48, -0.52):
        kind = 'chrome'  # the post between the doors
    elif (cc >= 5 and within(0.12, -2.02)) or (cc == 4 and within(-1.27, -2.02)):
        kind = 'canvas'
    else:
        kind = 'black'
    return kind, door


def slab(b, quads, depth, inner, rim):
    """Outward faces (points, material) given thickness: the same faces `depth` further in (-z) and turned round,
    in `inner`, and a rim round the outline."""
    key = lambda p: (round(p[0], 5), round(p[1], 5), round(p[2], 5))
    edges = {}
    for q, m in quads:
        b.poly(q, m)
        for i in range(len(q)):
            a, c = q[i], q[(i + 1) % len(q)]
            if key(a) == key(c):
                continue
            if (key(c), key(a)) in edges:
                del edges[(key(c), key(a))]
            else:
                edges[(key(a), key(c))] = (a, c)
    back = lambda p: (p[0], p[1], p[2] - depth)
    for q, m in quads:
        b.poly([back(p) for p in q[::-1]], inner)
    for a, c in edges.values():
        b.poly([c, a, back(a), back(c)], rim)


def arch(ax, x, base):
    """How high a wing's lower edge is at x: the wheel opening round the axle `ax`, `base` beside it."""
    d = abs(x - ax)
    return max(base, WHEEL_R + math.sqrt(ARCH * ARCH - d * d)) if d < ARCH else base


def wing(b, xs, top, zout, zin, yin, low, m, tip=None):
    """A wing as sections across the car at `xs`: from its inner edge up over the crown and down the outside to
    its lower edge. `tip`: a point that closes its last section."""
    rows = []
    for x in xs:
        zi, yi, zo, yt, yl = zin(x), yin(x), zout(x), top(x), low(x)
        h, w = yt - yl, zo - zi
        rows.append([(x, yi, zi), (x, yi + 0.62 * (yt - yi), zi + 0.22 * w), (x, yt, zi + 0.5 * w), (x, yt - 0.035 * h, zo - 0.16 * w),
                     (x, yt - 0.16 * h, zo - 0.03 * w), (x, yt - 0.45 * h, zo), (x, yl, zo - 0.012)])
    ids = b.sheet(rows, m, (0, 1, 0.4))
    if tip:
        b.cone(ids[-1], tip, m, (tip[0] - xs[-2], 0.2, 0.3), closed=False)
    return ids


def well(b, ax, z0, z1, r=0.455):
    """The dark inside of a wheel arch: half a drum over the wheel, and its back wall."""
    n = 6
    rows = [[(ax + r * math.cos(math.pi * k / n), WHEEL_R + r * math.sin(math.pi * k / n), z) for k in range(n + 1)] for z in (z0, z1)]
    b.sheet(rows, DARK, (0, -1, 0))
    b.poly([(ax + r * math.cos(math.pi * k / n), WHEEL_R + r * math.sin(math.pi * k / n), z0) for k in range(n + 1)], DARK, (0, 0, 1))


def bumper(b, x_mid, sweep, half, y, towards):
    """A chromed bar across the car, its ends swept back; `towards`: +1 at the front, -1 at the rear."""
    n = 8
    rows = []
    for k in range(n + 1):
        z = -half + 2 * half * k / n
        x = x_mid - towards * sweep * abs(z / half) ** 2.5
        rows.append([(x - towards * 0.04, y + 0.055, z), (x, y + 0.04, z), (x + towards * 0.012, y, z), (x, y - 0.04, z), (x - towards * 0.04, y - 0.055, z)])
    ids = b.sheet(rows, CHROME, (towards, 0, 0))
    for row, side in ((ids[0], -1), (ids[-1], 1)):
        b.face(row if side * towards < 0 else row[::-1], CHROME)
    return lambda z: x_mid - towards * sweep * abs(z / half) ** 2.5


def build_limo():
    b, lin, g = B(), B(), B()
    d, dg = B(), B()
    to_hinge = lambda p: (p[0] - HINGE[0], p[1] - HINGE[1], p[2] - HINGE[2])
    d.move = dg.move = to_hinge
    rings = [shell_ring(k) for k in range(len(LIMO_SHELL))]
    mats = {'black': BLACK, 'chrome': TRIM, 'canvas': CANVAS, 'glass': GLASS}

    # the shell: body, canvas top, glass, and the door cut out of it
    door_skin = []
    for xa, xb, cc, side, quad in limo_cells():
        kind, door = limo_kind(xa, xb, cc, side)
        if kind == 'glass' and cc == 4 and xa <= -0.52 + 1e-6:
            continue  # the rear doors' panes: below, each as one quad
        if door:
            if kind == 'glass':
                dg.poly(quad, GLASS)
            else:
                door_skin.append((quad, mats[kind]))
        elif kind == 'glass':
            g.poly(quad, GLASS)
        else:
            b.poly(quad, mats[kind])
            if kind == 'canvas' or (kind == 'chrome' and cc == 4):
                lin.poly(quad[::-1], LINING)  # the top's inside, seen through the windows
    b.face([b.vert(q) for q in rings[-1]], BLACK)  # the tail's end
    pane = [rings[6][4], rings[6][5], rings[9][5], rings[9][4]]
    dg.poly(pane, GLASS)
    g.poly([(x, y, -z) for x, y, z in pane[::-1]], GLASS)
    slab(d, door_skin, 0.05, LEATHER, BLACK)

    # the bonnet: a tall narrow prow, a chromed strip along its ridge and one along each side
    def hood_ring(x):
        w, yt, ys = HOOD_W(x), HOOD_TOP(x), HOOD_STRIP(x)
        half = [(max(w - 0.05, 0.0), FW_YIN(x) + 0.015), (w, ys - 0.013), (w, ys + 0.013), (0.93 * w, ys + 0.45 * (yt - ys)), (0.62 * w, ys + 0.88 * (yt - ys)),
                (min(0.016, 0.4 * w), yt)]
        pts = [(x, y, z) for z, y in half]
        return pts + [(px, y, -z) for px, y, z in pts[::-1]]

    def hood_mat(r, c):
        cc = c if c <= 5 else 10 - c
        return CHROME if cc == 5 else TRIM if (cc == 1 and HOOD_X[r] <= 2.03) else BLACK

    b.sheet([hood_ring(x) for x in HOOD_X], hood_mat, lambda mid: (0.0, mid.y - 0.8, mid.z))
    # the nose between the two halves of the grille
    zs = (0.05, 0.016, -0.016, -0.05)
    b.sheet([[(x, y, z) for z in zs] for x, y in ((2.375, 0.925), (2.405, 0.82), (2.41, 0.64), (2.395, 0.45))], lambda r, c: TRIM if c == 1 else BLACK, (1, 0, 0))
    # the mascot: a chromed dart lying along the ridge
    b.tube([(2.35, 0.955, 0.0), (2.30, 0.992, 0.0), (2.19, 1.03, 0.0), (2.06, 1.045, 0.0)], [0.004, 0.026, 0.021, 0.003], 4, CHROME, phase=math.pi / 4)
    # the rear window's bright frame, on the canvas
    rt, rb, lb, lt = (Vector(q) for q in (rings[12][7], rings[13][7], rings[13][9], rings[12][9]))
    up, z, out = (rt - rb).normalized(), Vector((0, 0, 1)), (rt - rb).cross(lt - rt).normalized()
    if out.x > 0:
        out = -out
    inner = [q + out * 0.005 for q in (rt, rb, lb, lt)]
    outer = [q + 0.02 * (sz * z + sv * up) for q, (sz, sv) in zip(inner, ((1, 1), (1, -1), (-1, -1), (-1, 1)))]
    for k in range(4):
        k2 = (k + 1) % 4
        b.poly([tuple(inner[k]), tuple(inner[k2]), tuple(outer[k2]), tuple(outer[k])], TRIM, tuple(out))

    def right(b):
        # the wings, and the dark inside of their arches
        fx = [2.34, 2.27, 2.16, AXF + 0.43, AXF + 0.37, AXF + 0.25, AXF + 0.12, AXF, AXF - 0.12, AXF - 0.25, AXF - 0.37, AXF - 0.43, 1.10, 0.95, 0.80, 0.62][::-1]
        wing(b, fx, FW_TOP, FW_OUT, FW_IN, FW_YIN, lambda x: arch(AXF, x, lerp(0.36, 0.42, smoothstep(2.1, 2.34, x))), BLACK, tip=(2.385, 0.47, 0.52))
        rx = [-0.95, -1.05, -1.15, AXR + 0.43, AXR + 0.37, AXR + 0.25, AXR + 0.12, AXR, AXR - 0.12, AXR - 0.25, AXR - 0.37, AXR - 0.43, -2.3, -2.48, -2.62, -2.70]
        wing(b, rx, RW_TOP, RW_OUT, RW_IN, RW_YIN, lambda x: arch(AXR, x, lerp(0.36, 0.45, smoothstep(-2.25, -2.70, x))), BLACK, tip=(-2.75, 0.52, 0.66))
        well(b, AXF, 0.50, 0.955)
        well(b, AXR, 0.62, 0.955)
        # the running board: ribbed rubber with a bright edge
        b.boxed((-0.98, 0.30, 0.72), (0.62, 0.355, 0.925), RUBBER, bottom=True)
        b.poly([(-0.98, 0.31, 0.927), (0.62, 0.31, 0.927), (0.62, 0.355, 0.927), (-0.98, 0.355, 0.927)], TRIM, (0, 0, 1))
        # the spare wheel under its cover, let into the wing behind the front wheel; a mirror stands on it
        b.lathe([(0.385, 0.76), (0.385, 0.915), (0.355, 0.95), (0.11, 0.968)], 12, [BLACK, BLACK, BLACK], axis='z', at=(0.90, 0.64, 0.0), last=CHROME)
        b.tube([(0.90, 1.02, 0.91), (0.90, 1.085, 0.91)], 0.007, 3, TRIM)
        for s in (1, -1):
            b.poly([(0.9 + s * 0.004, 1.115 + 0.042 * math.sin(a), 0.91 + 0.042 * math.cos(a)) for a in [math.pi / 4 * k for k in range(8)]], TRIM if s > 0 else S('#aab4c0'), (s, 0, 0))
        # a headlamp, faired back into the bonnet's side
        ids = b.tube([(2.07, 0.875, 0.47), (2.0, 0.878, 0.47), (1.8, 0.89, 0.465), (1.55, 0.90, 0.45), (1.32, 0.905, 0.43)], [0.108, 0.116, 0.105, 0.07, 0.015], 10,
                     [CHROME, BLACK, BLACK, BLACK])
        b.cone(ids[0], HEADLAMP, LENS, (1, 0, 0))
        # a fog lamp on the bumper
        b.lathe([(0.075, 2.44), (0.07, 2.40), (0.03, 2.34)], 6, [CHROME, CHROME], axis='x', at=(0.0, FOGLAMP[1], FOGLAMP[2]), first=FOG, last=CHROME)
        # a spot lamp at the windscreen's foot
        ids = b.tube([(0.50, 1.19, 0.815), (0.45, 1.19, 0.815), (0.39, 1.185, 0.815)], [0.042, 0.044, 0.016], 8, CHROME, end=CHROME)
        b.cone(ids[0], (0.506, 1.19, 0.815), LENS, (1, 0, 0))
        b.tube([(0.44, 1.10, 0.775), (0.44, 1.16, 0.805)], 0.009, 3, TRIM)
        # the tail lamp on the wing's end
        ids = b.tube([(-2.58, 0.615, 0.785), (-2.64, 0.605, 0.78), (TAILLAMP[0], 0.60, TAILLAMP[2])], [0.05, 0.048, 0.03], 6, [CHROME, RED])
        b.cone(ids[-1], (TAILLAMP[0] - 0.012, 0.60, TAILLAMP[2]), RED, (-1, 0, 0))
        # the front door's handle, the screen's side post and the rail over the windows
        b.tube([(-0.34, 0.955, 0.806), (-0.46, 0.955, 0.806)], 0.011, 4, CHROME, start=CHROME, end=CHROME)
        b.tube([rings[1][5], rings[2][5]], 0.016, 4, CHROME)
        b.tube([rings[k][5] for k in (2, 3, 4)], 0.011, 4, CHROME)
        # bumper guards and their smaller neighbours
        b.box((2.455, 0.37, 0.165), (2.50, 0.67, 0.215), TRIM)
        b.box((2.43, 0.40, 0.60), (2.47, 0.56, 0.64), TRIM)
        b.box((-2.95, 0.37, 0.235), (-2.90, 0.62, 0.285), TRIM)
        b.poly([(-2.922, 0.445, 0.66), (-2.922, 0.445, 0.82), (-2.922, 0.50, 0.82), (-2.922, 0.50, 0.66)], RED, (-1, 0, 0))

    b.both(right)
    bumper(b, 2.455, 0.11, 0.93, 0.475, 1)
    bumper(b, -2.905, 0.10, 0.92, 0.47, -1)
    # the left doors' rear handle and window rail (the right ones are the door's), the screen's middle post
    b.sz = -1.0
    b.tube([(-0.55, 0.955, 0.806), (-0.67, 0.955, 0.806)], 0.011, 4, CHROME, start=CHROME, end=CHROME)
    b.tube([rings[k][5] for k in (6, 7, 8, 9)], 0.011, 4, CHROME)
    b.sz = 1.0
    b.tube([rings[1][8], rings[2][8]], 0.016, 4, CHROME)
    d.tube([(-0.55, 0.955, 0.806), (-0.67, 0.955, 0.806)], 0.011, 4, CHROME, start=CHROME, end=CHROME)
    d.tube([rings[k][5] for k in (6, 7, 8, 9)], 0.011, 4, CHROME)
    # the staff for the pennant, on the right front wing
    x, y, z = PENNANT_FOOT
    b.tube([(x, y - 0.03, z), (x, y + PENNANT_STAFF, z)], [0.011, 0.007], 4, TRIM, end=TRIM)
    # the boot: its handle with a red lamp at each end, two hinges, the plate's lamp
    b.tube([(-2.635, 0.76, -0.16), (-2.64, 0.757, -0.09), (-2.64, 0.757, 0.09), (-2.635, 0.76, 0.16)], 0.024, 4, [RED, CHROME, RED], start=RED, end=RED, ref=(0, 1, 0))
    for s in (1, -1):
        b.poly([(-2.06, 1.096, s * 0.34), (-2.06, 1.096, s * 0.37), (-2.22, 1.022, s * 0.37), (-2.22, 1.022, s * 0.34)], CHROME, (0, 1, 0))
    b.box((-2.83, 0.665, -0.05), (-2.79, 0.69, 0.05), CHROME)
    # the exhaust
    b.tube([(-2.6, 0.30, -0.44), (-2.93, 0.295, -0.44)], 0.022, 5, S('#3a3c40'), end=DARK)
    # under it all
    b.box((-2.62, 0.26, -0.62), (2.26, 0.40, 0.62), DARK)

    # the grille: two halves of upright bars that fall away to the sides
    def grille(b):
        at = lambda u, v, out=0.0: (2.395 - 0.225 * u ** 1.6 + 0.022 * math.sin(math.pi * v) + out, lerp(0.455 + 0.02 * u, 0.90 - 0.26 * u ** 1.3, v), 0.05 + 0.38 * u)
        b.sheet([[at(u, v) for u in (0.0, 0.25, 0.5, 0.75, 1.0)] for v in (0.0, 0.5, 1.0)], S('#1a1b1e'), (1, 0, 0.4))
        n = 13
        for k in range(n):
            u0, u1 = (k + 0.2) / n, (k + 0.66) / n
            b.sheet([[at(u0, v, 0.014), at(u1, v, 0.014)] for v in (0.02, 0.5, 0.985)], CHROME, (1, 0, 0.4))

    b.both(grille)

    # inside: floor, walls, the scuttle, two benches
    floor = 0.42
    lin.poly([(0.44, floor, -0.745), (0.44, floor, 0.745), (-1.95, floor, 0.745), (-1.95, floor, -0.745)], CARPET, (0, 1, 0))
    for s in (1, -1):
        for x0, x1 in ((0.44, DOOR_X[0]), DOOR_X, (DOOR_X[1], -1.95)):
            if s > 0 and (x0, x1) == DOOR_X:
                continue
            lin.poly([(x0, floor, s * 0.745), (x1, floor, s * 0.745), (x1, 1.095, s * 0.745), (x0, 1.095, s * 0.745)], LEATHER, (0, 0, -s))
    lin.boxed((0.24, 0.82, -0.74), (0.46, 1.10, 0.74), S('#3a2a20'), bottom=True)
    lin.poly([(0.44, floor, -0.745), (0.44, floor, 0.745), (0.44, 0.82, 0.745), (0.44, 0.82, -0.745)], CARPET, (-1, 0, 0))
    lin.boxed((-0.64, floor, -0.70), (-0.08, SEAT_Y, 0.70), LEATHER)
    lin.prism([(-0.48, 0.60), (-0.59, 1.10), (-0.70, 1.08), (-0.66, floor)], -0.70, 0.70, LEATHER, ends=LEATHER)
    lin.boxed((-1.74, floor, -0.70), (-1.12, SEAT_Y, 0.70), LEATHER)
    lin.prism([(-1.61, 0.60), (-1.72, 1.13), (-1.86, 1.11), (-1.80, floor)], -0.70, 0.70, LEATHER, ends=LEATHER)
    lin.poly([(-1.84, 1.11, -0.70), (-1.84, 1.11, 0.70), (-2.02, 1.08, 0.70), (-2.02, 1.08, -0.70)], LINING, (0, 1, 0))

    body = joined([b.obj('shell', sharp=38), lin.obj('inside', sharp=30)], 'limoBody')
    return {'limoBody': body, 'limoGlass': g.obj('limoGlass', sharp=38), 'limoDoor': d.obj('limoDoor', sharp=38), 'limoDoorGlass': dg.obj('limoDoorGlass', sharp=38)}


def build_limo_wheel():
    """A 7.00-16 tyre with a wide white wall, as the photographs show, on a black wheel with five slots and a
    chromed cap. Its colours are the same all the way round (no light is baked into a thing that turns); the
    slots show it turning."""
    b = B()
    n = 15
    disc, slot, cap = S('#17181c'), S('#050506'), S('#c9cdd4')
    profile = [(0.362, -0.08), (0.37, 0.05), (0.315, 0.094), (0.215, 0.09), (0.15, 0.072), (0.125, 0.098)]

    def what(j, c):
        return [RUBBER, RUBBER, WHITEWALL, slot if c % 3 == 0 else disc, cap][j]

    ids = b.lathe(profile, n, what, axis='z', last=cap)
    b.face(ids[0][::-1], RUBBER)  # its inner side, flat
    return b.obj('limoWheel', sharp=35)


def build_limo_plate():
    """Both number plates, where they sit on the car. Each takes the whole picture: u from the reader's left."""
    b = B()
    w, h = PLATE
    x, y, z = PLATE_FRONT
    b.poly([(x, y - h / 2, z + w / 2), (x, y - h / 2, z - w / 2), (x, y + h / 2, z - w / 2), (x, y + h / 2, z + w / 2)], S('#f2f0ea'), (1, 0, 0))
    x, y, z = PLATE_REAR
    b.poly([(x, y - h / 2, z - w / 2), (x, y - h / 2, z + w / 2), (x - 0.012, y + h / 2, z + w / 2), (x - 0.012, y + h / 2, z - w / 2)], S('#f2f0ea'), (-1, 0, 0))
    obj = b.obj('limoPlate')
    front = lambda p: p[0] > 0

    def uv(p, n):
        at = PLATE_FRONT if front(p) else PLATE_REAR
        u = (p[2] - at[2]) / w + 0.5
        return (1 - u if front(p) else u, (p[1] - at[1]) / h + 0.5)

    vgpm.set_uv(obj, uv)
    return obj


def build_limo_pennant():
    """The royal standard's cloth, flat, 6 x 4 squares, flying back from the staff. Its origin is the staff's foot
    on the wing; u is 0 at the staff, v 1 at the top."""
    b = B()
    w, h = PENNANT
    top = PENNANT_STAFF - 0.02
    rows = [[(-w * i / 6, top - h * j / 4, 0.0) for i in range(7)] for j in range(5)]
    b.sheet(rows, P(), (0, 0, 1))
    obj = b.obj('limoPennant', sharp=60)
    vgpm.set_uv(obj, lambda p, n: (-p[0] / w, (p[1] - (top - h)) / h))
    return obj


def seated(b, k, cloth, trim, skin, glove, hat, arms, legs=True, n=6, crown=True, hair=None, collar=0.655):
    """A figure seated, facing +x, the origin on the seat under the hips. `k`: size beside a man of 1.80.
    `arms`: for the right and the left, elbow, wrist and fingertip from the seat. `hair`: the back of the head,
    which is what the camera behind the car sees. Returns the top of the head."""
    q = math.pi / n
    b.stack([(-0.02 * k, 0.0, 0, 0.18 * k, 0.235 * k), (-0.03 * k, 0.26 * k, 0, 0.135 * k, 0.185 * k), (-0.035 * k, 0.44 * k, 0, 0.15 * k, 0.21 * k),
             (-0.04 * k, 0.555 * k, 0, 0.125 * k, 0.215 * k), (-0.04 * k, 0.61 * k, 0, 0.075 * k, 0.1 * k)], n, cloth, phase=q)
    # the lap, and the legs down to the floor
    rect = lambda x, y0, y1, w: [(x, y0, -w), (x, y0, w), (x, y1, w), (x, y1, -w)]
    lap = [rect(0.03 * k, 0.0, 0.17 * k, 0.21 * k), rect(0.43 * k, 0.02 * k, 0.16 * k, 0.17 * k)]
    if legs:
        lap += [rect(0.5 * k, -0.06 * k, 0.07 * k, 0.15 * k), rect(0.53 * k, -0.20, -0.14, 0.13 * k)]
    b.sheet(lap, cloth, lambda mid: (0.2, mid.y - 0.08 * k, mid.z), closed=True)
    # collar, neck and head
    b.stack([(-0.04 * k, 0.585 * k, 0, 0.125 * k, 0.15 * k), (-0.045 * k, collar * k, 0, 0.1 * k, 0.108 * k)], n, trim, phase=q, top=trim)
    h = 0.635 * k
    b.stack([(-0.03 * k, h, 0, 0.055 * k, 0.055 * k), (-0.022 * k, h + 0.05 * k, 0, 0.08 * k, 0.07 * k), (-0.018 * k, h + 0.14 * k, 0, 0.1 * k, 0.088 * k),
             (-0.022 * k, h + 0.225 * k, 0, 0.098 * k, 0.09 * k)] + ([(-0.028 * k, h + 0.285 * k, 0, 0.074 * k, 0.07 * k)] if crown else []), n,
            lambda r, c: hair if hair is not None and r >= 1 and c in (1, 2, 3) else skin, phase=q, top=(hair or skin) if crown else None)
    nx, ny = (-0.018 + 0.094) * k, h + 0.125 * k
    b.poly([(nx, ny, -0.016 * k), (nx + 0.034 * k, ny + 0.006 * k, 0.0), (nx + 0.002, ny + 0.055 * k, 0.0)], skin, (0.5, 0, -1))
    b.poly([(nx, ny, 0.016 * k), (nx + 0.034 * k, ny + 0.006 * k, 0.0), (nx + 0.002, ny + 0.055 * k, 0.0)], skin, (0.5, 0, 1))
    hat(b, h + 0.285 * k, k)
    for s, (elbow, wrist, tip) in zip((1, -1), arms):
        shoulder = (-0.04 * k, 0.535 * k, s * 0.2 * k)
        b.tube([shoulder, elbow, wrist, tip], [0.075 * k, 0.062 * k, 0.048 * k, 0.045 * k], 3, [cloth, cloth, glove], end=glove, phase=math.pi / 3, ref=(0, 0, s))
    return h + 0.285 * k


def fur_hat(b, y, k):
    """A round fur hat, wider than the head (the Princess's, as on skPrincess)."""
    m = S('#5a4a3a')
    b.stack([(-0.024 * k, y - 0.08 * k, 0, 0.122 * k, 0.114 * k), (-0.024 * k, y - 0.01 * k, 0, 0.138 * k, 0.13 * k), (-0.024 * k, y + 0.075 * k, 0, 0.122 * k, 0.114 * k),
             (-0.024 * k, y + 0.11 * k, 0, 0.07 * k, 0.066 * k)], 6, m, phase=math.pi / 6, top=m)


def chauffeur_cap(b, y, k, cloth='#1b1d24'):
    """A peaked uniform cap: a band, a wide flat crown, a black shining peak."""
    m, peak = S(cloth), S('#0a0a0c', 'gloss')
    x = -0.022 * k
    b.stack([(x, y - 0.05 * k, 0, 0.108 * k, 0.098 * k), (x - 0.008 * k, y + 0.055 * k, 0, 0.135 * k, 0.125 * k)], 6, m, phase=math.pi / 6, top=m)
    for s in (1, -1):
        yy = y - 0.04 * k + (0.004 if s > 0 else 0.0)
        b.poly([(x + 0.085 * k, yy + 0.01, -0.075 * k), (x + 0.185 * k, yy - 0.02, -0.05 * k), (x + 0.185 * k, yy - 0.02, 0.05 * k), (x + 0.085 * k, yy + 0.01, 0.075 * k)], peak, (0, s, 0))


def build_limo_rider():
    """Princess Ragnhild seated: the dark blue coat, the fur collar and the round fur hat of skPrincess, her
    gloved hands in her lap. The origin is on the seat under her."""
    b = B()
    coat, fur, skin, glove = S('#2a2f45'), S('#6a5a48'), S(dk.SKIN), S('#1d1a22')
    k = 0.93
    arms = [((0.03, 0.27, 0.235), (0.2, 0.2, 0.1), (0.27, 0.2, 0.05)), ((0.03, 0.27, -0.235), (0.2, 0.2, -0.1), (0.27, 0.2, -0.045))]
    seated(b, k, coat, fur, skin, glove, fur_hat, arms, hair=S('#4a3a28'), collar=0.675)
    return b.obj('limoRider')


def steer_from_seat():
    return tuple(STEER_HUB[i] - DRIVER_SEAT[i] for i in range(3))


def build_limo_driver():
    """The chauffeur at his wheel: a dark uniform, a peaked cap, gloved hands at ten to two on a large thin
    wheel. The origin is on the seat under him; the wheel and its column are part of him."""
    b = B()
    cloth, collar, skin, glove = S('#1d2028'), S('#30343f'), S(dk.SKIN), S('#3a2c20')
    hub = Vector(steer_from_seat())
    axis = Vector((-0.94, 0.34, 0.0)).normalized()  # up the column, towards him
    e1, e2 = Vector((0, 0, 1)), Vector((0.34, 0.94, 0.0)).normalized()
    r = 0.225
    hand = lambda s: hub + r * (s * math.sin(math.radians(52)) * e1 + math.cos(math.radians(52)) * e2)
    arms = []
    for s in (1, -1):
        w = hand(s)
        arms.append(((0.16, 0.34, s * 0.285), tuple(w - Vector((0.07, 0.03, 0.0))), tuple(w + Vector((0.01, 0.012, 0.0)))))
    seated(b, 1.0, cloth, collar, skin, glove, chauffeur_cap, arms, legs=False, crown=False, hair=S('#4d463f'))  # the cap hides his crown
    # the wheel: a thin rim, three spokes, a boss, the column down to the scuttle
    wheel, boss = S('#d8d2c0'), S('#2b2a2c')
    n = 8
    rows = []
    for j in range(n):
        a = 2 * math.pi * j / n
        out = math.cos(a) * e1 + math.sin(a) * e2
        rows.append([tuple(hub + out * r + 0.012 * (math.cos(t) * out + math.sin(t) * axis)) for t in (0.0, 2.1, 4.2)])
    b.sheet(rows + [rows[0]], wheel, lambda mid: mid - hub, closed=True)
    for a in (math.pi / 2, math.pi / 2 + 2.1, math.pi / 2 - 2.1):
        out = math.cos(a) * e1 + math.sin(a) * e2
        side = axis.cross(out)
        pts = [tuple(hub + side * 0.014), tuple(hub + out * r + side * 0.01), tuple(hub + out * r - side * 0.01), tuple(hub - side * 0.014)]
        b.poly(pts, wheel, tuple(axis))
    b.tube([tuple(hub + axis * 0.03), tuple(hub - axis * 0.36)], [0.03, 0.022], 3, boss, start=boss)
    return b.obj('limoDriver')


# ---------- everything ----------

def limo_meta():
    wheels = [[AXF, WHEEL_R, WHEEL_Z], [AXF, WHEEL_R, -WHEEL_Z], [AXR, WHEEL_R, WHEEL_Z], [AXR, WHEEL_R, -WHEEL_Z]]
    hx, hy, hz = HEADLAMP
    tx, ty, tz = TAILLAMP
    return {
        'parts': {'body': 'limoBody', 'glass': 'limoGlass', 'door': 'limoDoor', 'doorGlass': 'limoDoorGlass', 'plate': 'limoPlate', 'pennant': 'limoPennant',
                  'rider': 'limoRider', 'driver': 'limoDriver'},
        'size': list(LIMO_SIZE), 'front': X_FRONT, 'rear': X_REAR, 'wheelbase': AXF - AXR, 'track': 2 * WHEEL_Z,
        'wheel': {'part': 'limoWheel', 'radius': WHEEL_R, 'width': WHEEL_W, 'at': wheels},
        'lamps': {'head': [[hx, hy, hz], [hx, hy, -hz]], 'fog': [list(FOGLAMP), [FOGLAMP[0], FOGLAMP[1], -FOGLAMP[2]]], 'tail': [[tx, ty, tz], [tx, ty, -tz]]},
        'box': [[X_REAR, 0.0, -LIMO_SIZE[1] / 2], [X_FRONT, LIMO_SIZE[2], LIMO_SIZE[1] / 2]],
        'door': {'hinge': list(HINGE), 'open': DOOR_OPEN, 'from': DOOR_X[0], 'to': DOOR_X[1], 'sill': 0.38, 'top': 1.555},
        'seats': {'rider': list(RIDER_SEAT), 'driver': list(DRIVER_SEAT), 'height': SEAT_Y},
        'steer': list(STEER_HUB),
        'plates': {'size': list(PLATE), 'front': list(PLATE_FRONT), 'rear': list(PLATE_REAR)},
        'pennant': {'foot': list(PENNANT_FOOT), 'staff': PENNANT_STAFF, 'cloth': list(PENNANT), 'squares': [6, 4]},  # one sheet: draw both its sides
        'exhaust': [-2.93, 0.295, -0.44],
        'bonnet': {'top': 1.135, 'nose': 2.37},  # for the bonnet camera
        'roof': {'from': 0.12, 'to': -2.02},
    }


def build():
    parts = {
        **build_limo(),
        'limoWheel': build_limo_wheel(),
        'limoPlate': build_limo_plate(),
        'limoPennant': build_limo_pennant(),
        'limoRider': build_limo_rider(),
        'limoDriver': build_limo_driver(),
    }
    dk.bake_all(parts)
    meta = {'driveCars': {'limo': limo_meta()}}
    return parts, meta


# ---------- check pictures ----------

def stand_limo(shown, parts, at=(0.0, 0.0, 0.0), turn=0.0, door=0.0, riders=True, glass=True):
    """The whole car on its wheels, as the game puts it together. `glass=False` leaves the panes out, to see in."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    place = lambda p: (at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c)
    out = [dk.put(shown, parts[n], place((0, 0, 0)), turn) for n in ['limoBody', 'limoPlate'] + (['limoGlass'] if glass else [])]
    out.append(dk.put(shown, parts['limoPennant'], place(PENNANT_FOOT), turn, paint='#c8102e'))
    for n in ['limoDoor'] + (['limoDoorGlass'] if glass else []):
        out.append(dk.put(shown, parts[n], place(HINGE), turn + door))
    for x in (AXF, AXR):
        for sz in (1, -1):
            out.append(dk.put(shown, parts['limoWheel'], place((x, WHEEL_R, sz * WHEEL_Z)), turn + (0 if sz > 0 else 180)))
    if riders:
        out.append(dk.put(shown, parts['limoRider'], place(RIDER_SEAT), turn))
        out.append(dk.put(shown, parts['limoDriver'], place(DRIVER_SEAT), turn))
    return out


def check_pictures(parts, folder):
    Pic = lambda file, objs, d, **kw: dk.shot(os.path.join(folder, file), objs, d, **kw)
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, **kw)
    shown = []
    for name in ('limoWheel', 'limoPlate', 'limoPennant', 'limoRider', 'limoDriver', 'limoDoor'):
        o = dk.put(shown, parts[name])
        Pic(f'cars-part-{name}.png', [o], (1, 0.3, 0.75), width=700)
        Pic(f'cars-part-{name}-back.png', [o], (-1, 0.3, -0.6), width=700)
        dk.clear(shown)
    for glass in (True, False):
        tag = '' if glass else '-open'
        car = stand_limo(shown, parts, glass=glass)
        for file, d in (('front-q', (1, 0.28, 0.7)), ('side', (0, 0.04, 1)), ('rear-q', (-1, 0.3, 0.65)), ('top', (0.01, 1, 0.0)), ('front', (1, 0.08, 0)),
                        ('rear', (-1, 0.12, 0)), ('left-q', (0.8, 0.35, -1)), ('under', (1, -0.25, 0.8))):
            if glass or file in ('front-q', 'rear-q', 'side'):
                Pic(f'cars-limo-{file}{tag}.png', car, d, width=1500)
        dk.ground(shown)
        # where the game's camera sits: 1.35 m up, 3.2 m behind the car (behind its tail, and behind its middle)
        View(f'cars-limo-chase{tag}.png', (X_REAR - 3.2, 1.35, 0.0), (6.0, 0.9, 0.0), show=shown)
        View(f'cars-limo-chase-zoom{tag}.png', (X_REAR - 3.2, 1.35, 0.0), (0.0, 0.85, 0.0), fov=26, show=shown)
        View(f'cars-limo-chase-slide{tag}.png', (-5.2, 1.35, 2.6), (0.0, 0.8, 0.0), fov=30, show=shown)
        if glass:
            View('cars-limo-chase-close.png', (-3.2 - 1.2, 1.35, 0.0), (6.0, 0.6, 0.0), show=shown)
            View('cars-limo-kerb.png', (5.0, 1.5, 4.2), (0.0, 0.8, 0.0), fov=30, show=shown)
            View('cars-limo-kerb-rear.png', (-5.5, 1.6, -3.8), (0.0, 0.8, 0.0), fov=30, show=shown)
            View('cars-limo-bonnet.png', (0.55, 1.42, 0.0), (9.0, 0.7, 0.0), show=shown)
            View('cars-limo-low.png', (4.6, 0.5, 2.6), (0.5, 0.75, 0.0), fov=32, show=shown)
        dk.clear(shown)
    for glass in (True, False):
        car = stand_limo(shown, parts, door=DOOR_OPEN, glass=glass)
        dk.ground(shown)
        View(f"cars-limo-door{'' if glass else '-open'}.png", (-1.2, 1.5, 4.6), (-1.0, 0.85, 0.0), fov=30, show=shown)
        View(f"cars-limo-door-in{'' if glass else '-open'}.png", (1.9, 1.5, 3.4), (-1.3, 0.9, 0.2), fov=30, show=shown)
        dk.clear(shown)
