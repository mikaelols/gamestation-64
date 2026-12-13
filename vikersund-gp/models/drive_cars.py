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
#   cars              carSaloon, carRound, carUpright, carPrewar (the taxi, with taxiSign), wheelSmall, wheelMid
#   goods             van (vanPanel, vanDoors or vanDoorsOpen), lorry (loadCrates, loadBarrels, loadSacks), wheelLorry
#   the town's own    bus (busSign), tramNew (tramSign), tramOld, tramTrailer: the trams have no wheel parts
#   horse and sledge  horse, horseStepA, horseStepB, sledge (its drayman on it), sledgeBarrels
#   parked            carSnowed, carSnowedB
#
# A vehicle is put together from its entry in `meta.driveCars`, as stand() does it for the check pictures.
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
    'carSaloon': 650, 'carRound': 600, 'carUpright': 550, 'carPrewar': 750, 'taxiSign': 20, 'wheelSmall': 100, 'wheelMid': 100,
    'van': 600, 'vanPanel': 4, 'vanDoors': 40, 'vanDoorsOpen': 40, 'lorry': 750, 'loadCrates': 160, 'loadBarrels': 160, 'loadSacks': 160, 'wheelLorry': 120,
    'bus': 850, 'busSign': 4, 'tramNew': 950, 'tramSign': 4, 'tramOld': 700, 'tramTrailer': 500,
    'horse': 420, 'horseStepA': 420, 'horseStepB': 420, 'sledge': 420, 'sledgeBarrels': 160, 'carSnowed': 140, 'carSnowedB': 160,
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


# ---------- the traffic ----------
#
# The town's own vehicles are far lighter than the court's car. A body is one skin lofted through a dozen sections
# across the car; its windows are dark panes in that skin; below the skin's lower edge a skirt is cut out round the
# wheels; and what stands proud of it (wings, lamps, bumpers, posts) is laid on. Snow lies on roofs and bonnets.
# No maker's badge or name is on any of them.

PAINT = P('#e4e4e4', 'gloss')   # the body colour: the game's tint times this
SECOND = P2('#f2f2f2')          # a second colour: a tram's cream band, a blind
PANE = S('#1a222c', 'glass')
SNOW = S(dk.SNOW, 'snow')
TYRE = S('#17171a')
PLATE_M = S('#e6e3d8')
WOOD = S('#8a6a48')
IRON = S('#2b2d31')


def ring_of(x, half, lean=0.0, belt=2):
    """A section across a body at x from its right half: (z, y) points from the lower edge up to the centre line.
    `lean`: how far the points from the belt up stand forward at the centre line (a screen in two panes)."""
    zb = half[belt][0] or 1.0
    pts = [(x + (lean * (1 - z / zb) if j >= belt else 0.0), y, z) for j, (z, y) in enumerate(half)]
    return pts + [(px, y, -z) for px, y, z in pts[-2::-1]]


def skin(b, stations, what, lean=None, belt=2):
    """A body lofted through `stations` (x, half section), nose first. `what(r, c, side)`: the material of the
    quad between stations r and r + 1 in strip c counted from the lower edge, on side +1 (right) or -1."""
    rings = [ring_of(x, half, (lean or {}).get(k, 0.0), belt) for k, (x, half) in enumerate(stations)]
    n = len(stations[0][1]) - 1
    b.sheet(rings, lambda r, c: what(r, c, 1) if c < n else what(r, 2 * n - 1 - c, -1), lambda mid: (0.0, mid.y - 0.6, mid.z))
    return rings


def cells(glass=(), snow=(), other=None, base=None):
    """A `what` for skin(): sets of (gap, strip) that are glass and snow, {(gap, strip) or (gap, strip, side): material}."""
    other = other or {}

    def what(r, c, side):
        if (r, c, side) in other:
            return other[(r, c, side)]
        if (r, c) in other:
            return other[(r, c)]
        return PANE if (r, c) in glass else SNOW if (r, c) in snow else (base or PAINT)

    return what


def lin(line, x):
    """(y, z) at x on a line of (x, y, z) points that runs from the nose back."""
    if x >= line[0][0]:
        return line[0][1], line[0][2]
    for a, c in zip(line, line[1:]):
        if a[0] >= x >= c[0]:
            t = (a[0] - x) / (a[0] - c[0]) if a[0] > c[0] else 0.0
            return lerp(a[1], c[1], t), lerp(a[2], c[2], t)
    return line[-1][1], line[-1][2]


def arch_low(x, ax, r, base, gap=0.065):
    """How high a side's lower edge is at x: the opening round a wheel of radius r on the axle `ax`, `base` beside it."""
    d, ra = abs(x - ax), r + gap
    return max(base, r + math.sqrt(ra * ra - d * d)) if d < ra else base


ARCH_AT = (1.0, 0.86, 0.55, 0.0, -0.55, -0.86, -1.0)


def skirt(b, rings, axles, r, sill, wheel_z, span=None, m=None, tuck=0.025, gap=0.065, wheel_w=0.14):
    """One side of a body below the skin's lower edge, cut out in an arch round each wheel, with the dark wall
    behind the wheel. For B.both()."""
    m = m or PAINT
    line = [ring[0] for ring in rings]
    x1, x0 = span or (line[0][0], line[-1][0])
    xs = {round(p[0], 4) for p in line} | {round(x0, 4), round(x1, 4)}
    for ax in axles:
        xs |= {round(ax + d * (r + gap), 4) for d in ARCH_AT}
    xs = sorted((x for x in xs if x0 - 1e-6 <= x <= x1 + 1e-6), reverse=True)
    top, low = [], []
    for x in xs:
        y, z = lin(line, x)
        yl = sill(x) if callable(sill) else sill
        for ax in axles:
            yl = arch_low(x, ax, r, yl, gap)
        yl = min(yl, y - 0.01)
        top.append((x, y, z))
        low.append((x, yl, z - tuck * clamp((y - yl) / 0.3)))
    b.sheet([top, low], m, (0, 0, 1))
    for ax in axles:
        y, z = lin(line, ax)
        zb = wheel_z - wheel_w / 2 - 0.035
        yl = (sill(ax) if callable(sill) else sill)
        b.poly([(ax - r - gap - 0.05, yl, zb), (ax + r + gap + 0.05, yl, zb), (ax + r + gap + 0.05, y, zb), (ax - r - gap - 0.05, y, zb)], DARK, (0, 0, 1))
    return top, low


def valance(b, ring, low, towards, m=None, tuck=0.025, back=0.03):
    """The panel under a body's nose or tail, between the two skirts."""
    a, c = ring[0], ring[-1]
    b.poly([a, c, (c[0] - towards * back, low, c[2] + tuck), (a[0] - towards * back, low, a[2] - tuck)], m or PAINT, (towards, 0, 0))


WING_AT = (1.0, 0.7, 0.0, -0.7, -1.0)


def mudguard(b, xs, top, zin, zout, low, m=None, yin=None, tip=None, crown=0.5, drop=0.25, plain=False):
    """A wing as sections across the car at `xs`: from its inner edge on the body up over its crown and down the
    outside to its lower edge (`plain`: without the crown). `tip`: a point that closes its last section."""
    fn = lambda v: v if callable(v) else (lambda x: v)
    top, zin, zout, low = fn(top), fn(zin), fn(zout), fn(low)
    rows = []
    for x in xs:
        zi, zo, yt, yl = zin(x), zout(x), top(x), low(x)
        yi = yin(x) if yin else yt - 0.05
        if plain:
            rows.append([(x, yi, zi), (x, yt, zo - 0.3 * (zo - zi)), (x, yl, zo - 0.015)])
        else:
            rows.append([(x, yi, zi), (x, yt, zi + crown * (zo - zi)), (x, yt - drop * (yt - yl), zo), (x, yl, zo - 0.015)])
    ids = b.sheet(rows, m or PAINT, (0, 1, 0.4))
    if tip:
        b.cone(ids[-1], tip, m or PAINT, (tip[0] - xs[-2], 0.2, 0.3), closed=False)
    return ids


def bar(b, x, y, half, sweep, towards, h=0.05, depth=0.05, m=None, stops=(-1.0, -0.72, 0.72, 1.0), blade=False):
    """A bumper across the car, its ends swept back; `towards`: +1 at the front, -1 at the rear. `blade`: a thin one."""
    m = m or CHROME
    rows = []
    inner = min(abs(k) for k in stops) ** 3
    for k in stops:
        z = half * k
        xx = x - towards * sweep * (abs(k) ** 3 - inner) / (1 - inner)     # the middle piece is straight, at x
        if blade:
            rows.append([(xx - towards * depth, y + h, z), (xx, y, z), (xx - towards * depth, y - h, z)])
        else:
            rows.append([(xx - towards * depth, y + h, z), (xx, y + 0.45 * h, z), (xx, y - 0.45 * h, z), (xx - towards * depth, y - h, z)])
    ids = b.sheet(rows, m, (towards, 0, 0))
    b.poly(rows[0], m, (0, 0, -1))
    b.poly(rows[-1], m, (0, 0, 1))


def lamp(b, at, r, depth, towards=1, rim=None, lens=None, n=6, tilt=0.0, bulge=0.3, back=0.72):
    """A round lamp: a short drum and its lens, looking along +x (or -x) and up by `tilt` (rise over run)."""
    d = Vector((towards, tilt, 0.0)).normalized()
    p = Vector(at)
    ids = b.tube([tuple(p - d * depth), tuple(p)], [back * r, r], n, rim or CHROME, ref=(0, 0, 1))
    b.cone(ids[-1], tuple(p + d * bulge * r), lens or LENS, tuple(d))


def post(b, a, c, w, m=None, out=(0.0, 0.004, 0.009), along=(1.0, 0.0, 0.0)):
    """A strip `w` wide laid on the skin from a to c, proud of it by `out`: a pillar between two windows."""
    h = [w / 2 * v for v in along]
    q = lambda p, s: (p[0] + s * h[0] + out[0], p[1] + s * h[1] + out[1], p[2] + s * h[2] + out[2])
    b.poly([q(a, 1), q(a, -1), q(c, -1), q(c, 1)], m or PAINT, out)


def on_skin(rings, r, c, u, v, lift=0.008):
    """A point on the skin's quad between stations r and r + 1 in strip c: u along the car, v up the strip, lifted
    off it."""
    a, d, e, f = Vector(rings[r][c]), Vector(rings[r][c + 1]), Vector(rings[r + 1][c]), Vector(rings[r + 1][c + 1])
    p = (a.lerp(d, v)).lerp(e.lerp(f, v), u)
    n = (e - a).cross(d - a)
    if n.length > 1e-9:
        n.normalize()
        if n.y < 0 and abs(n.y) > 0.2 or (abs(n.y) <= 0.2 and n.z < 0):
            n = -n
        p += n * lift
    return tuple(p)


def pane(b, rings, r, c, u0, u1, v0, v1, m=None):
    """A window laid on the skin: smaller than the quad it lies on."""
    pts = [on_skin(rings, r, c, u, v) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
    q = Vector(pts[0])
    b.poly(pts, m or PANE, (0.0, q.y - 0.6, q.z + 0.01))


def plate(b, x, y, z, towards, w=0.30, h=0.10):
    b.poly([(x, y - h / 2, z - w / 2), (x, y - h / 2, z + w / 2), (x, y + h / 2, z + w / 2), (x, y + h / 2, z - w / 2)], PLATE_M, (towards, 0, 0))


def running_board(b, x1, x0, z0, z1, y, m=None):
    b.boxed((x0, y - 0.04, z0), (x1, y, z1), m or RUBBER, bottom=True)


def build_wheel(name, r, w, n, disc='#34373d'):
    """A wheel for the traffic: a tyre, a painted disc with dark slots (they show it turning), a bright cap. Its
    origin is its centre, its axle along z, its outer face at +z. The colours are the same all round."""
    b = B()
    paint, slot, cap = S(disc), S('#09090b'), S('#c4c9d0')
    profile = [(0.975 * r, -w / 2), (r, 0.15 * w), (0.66 * r, 0.5 * w), (0.30 * r, 0.36 * w), (0.22 * r, 0.56 * w)]
    ids = b.lathe(profile, n, lambda j, c: [TYRE, TYRE, slot if c % 2 else paint, cap][j], axis='z', last=cap)
    b.face(ids[0][::-1], TYRE)
    return b.obj(name, sharp=35)


def car_meta(part, c, wheel, **more):
    """What the code needs to stand a vehicle on its wheels: where they go, the lamps, the outline."""
    zs = c['track'] / 2
    head, tail, size = c['head'], c['tail'], c['size']
    out = {'part': part, 'size': list(size), 'front': c['front'], 'rear': c['rear'], 'wheelbase': round(c['axles'][0] - c['axles'][-1], 3), 'track': c['track'],
           'wheel': {'part': wheel, 'radius': c['r'], 'width': c['w'], 'at': [[ax, c['r'], s * zs] for ax in c['axles'] for s in (1, -1)]},
           'lamps': {'head': [list(head), [head[0], head[1], -head[2]]], 'tail': [list(tail), [tail[0], tail[1], -tail[2]]]},
           'box': [[c['rear'], 0.0, -size[1] / 2], [c['front'], size[2], size[1] / 2]]}
    out.update(more)
    return out


# ---- a small rounded post-war saloon: a fastback tail, a screen in two panes ----

SALOON = {'size': (4.40, 1.60, 1.55), 'front': 2.02, 'rear': -2.38, 'axles': (1.20, -1.20), 'track': 1.30, 'r': 0.31, 'w': 0.14,
          'head': (1.90, 0.775, 0.555), 'tail': (-2.19, 0.67, 0.55)}


def build_car_saloon():
    b = B()
    c = SALOON
    st = [  # x; the lower edge, the flank, [wing crown | belt], [valley | rail], the shoulder, the centre line
        (1.94, [(0.44, 0.50), (0.52, 0.68), (0.40, 0.73), (0.23, 0.78), (0.15, 0.855), (0.0, 0.875)]),
        (1.80, [(0.70, 0.56), (0.745, 0.80), (0.50, 0.835), (0.37, 0.885), (0.22, 0.95), (0.0, 0.97)]),
        (1.575, [(0.785, 0.70), (0.79, 0.85), (0.52, 0.875), (0.43, 0.94), (0.26, 1.0), (0.0, 1.02)]),
        (0.825, [(0.80, 0.70), (0.80, 0.885), (0.58, 0.925), (0.51, 0.99), (0.30, 1.04), (0.0, 1.055)]),
        (0.62, [(0.80, 0.70), (0.80, 0.93), (0.755, 1.01), (0.70, 1.03), (0.50, 1.045), (0.0, 1.06)]),      # the screen's foot
        (0.30, [(0.80, 0.70), (0.80, 0.94), (0.765, 1.01), (0.62, 1.40), (0.48, 1.47), (0.0, 1.51)]),     # its top
        (-0.25, [(0.80, 0.70), (0.80, 0.94), (0.765, 1.005), (0.63, 1.42), (0.42, 1.52), (0.0, 1.55)]),
        (-0.85, [(0.80, 0.70), (0.80, 0.93), (0.76, 0.995), (0.60, 1.37), (0.40, 1.465), (0.0, 1.495)]),   # the rear window's top
        (-1.32, [(0.785, 0.70), (0.785, 0.92), (0.735, 0.98), (0.55, 1.15), (0.36, 1.23), (0.0, 1.26)]),   # and its foot
        (-1.575, [(0.755, 0.70), (0.755, 0.90), (0.70, 0.955), (0.50, 1.03), (0.32, 1.085), (0.0, 1.105)]),
        (-2.0, [(0.62, 0.56), (0.635, 0.74), (0.58, 0.80), (0.42, 0.84), (0.26, 0.875), (0.0, 0.89)]),
        (-2.28, [(0.40, 0.48), (0.43, 0.57), (0.39, 0.61), (0.28, 0.63), (0.16, 0.645), (0.0, 0.655)]),
    ]
    glass = {(4, 2), (5, 2), (6, 2), (4, 4)}
    snow = {(5, 4), (6, 4), (1, 4), (2, 4), (3, 4)}
    rings = skin(b, st, cells(glass, snow), lean={4: 0.10, 5: 0.07})
    b.poly(rings[0], PAINT, (1, 0, 0))
    b.poly(rings[-1], PAINT, (-1, 0, 0))
    valance(b, rings[0], 0.38, 1)
    valance(b, rings[-1], 0.38, -1)

    def right(b):
        skirt(b, rings, c['axles'], c['r'], lambda x: lerp(0.30, 0.38, smoothstep(1.6, 1.94, x) + smoothstep(-1.7, -2.28, x)), c['track'] / 2)
        lamp(b, c['head'], 0.09, 0.14, n=8)
        pane(b, rings, 7, 4, 0.12, 0.9, 0.12, 1.0)                                            # the rear window
        post(b, rings[6][2], rings[6][3], 0.05)                                               # the post behind the door
        lamp(b, c['tail'], 0.042, 0.07, towards=-1, lens=RED, n=5)
        b.poly([(-0.36, 0.93, 0.806), (-0.50, 0.93, 0.806), (-0.50, 0.955, 0.806), (-0.36, 0.955, 0.806)], TRIM, (0, 0, 1))  # the door's handle
        # the rear wing: a swelling over the wheel
        xs = [-0.70] + [c['axles'][1] + d * 0.375 for d in WING_AT] + [-1.80, -2.0]
        top = Curve([(-0.70, 0.60), (-0.85, 0.80), (-1.05, 0.875), (-1.30, 0.885), (-1.60, 0.845), (-1.80, 0.79), (-2.0, 0.72)])
        mudguard(b, xs, top, lambda x: lin([r_[1] for r_ in rings], x)[1] - 0.012, lambda x: 0.80 - 0.10 * smoothstep(-1.6, -2.0, x) - 0.03 * smoothstep(-0.9, -0.70, x),
                 lambda x: arch_low(x, c['axles'][1], c['r'], lerp(0.32, 0.50, smoothstep(-1.6, -2.0, x))), yin=lambda x: top(x) + 0.03, crown=0.35, tip=(-2.14, 0.64, 0.56))

    b.both(right)
    # the grille: a tall narrow opening in the prow, bright bars across it
    b.poly([(1.945, 0.52, -0.15), (1.945, 0.52, 0.15), (1.945, 0.80, 0.11), (1.945, 0.80, -0.11)], S('#111215'), (1, 0, 0))
    for k in range(5):
        y = 0.55 + 0.055 * k
        w = lerp(0.15, 0.115, k / 4)
        b.poly([(1.953, y, -w), (1.953, y, w), (1.953, y + 0.022, w), (1.953, y + 0.022, -w)], TRIM, (1, 0, 0))
    bar(b, 2.02, 0.44, 0.78, 0.16, 1)
    bar(b, -2.38, 0.46, 0.72, 0.14, -1)
    plate(b, 2.026, 0.44, 0.0, 1)
    plate(b, -2.288, 0.565, 0.0, -1)
    a, t = rings[4][5], rings[5][5]
    post(b, a, t, 0.035, out=(0.012, 0.01, 0.0), along=(0.0, 0.0, 1.0))   # the bar between the screen's panes
    return b.obj('carSaloon', sharp=38)


def wing_cars(b, c, rings, front, rear, boards, sill, span, lamp_stalk=None):
    """What the three cars with wings of their own share: the skirts with the rear arch, the four wings, the
    running boards, the panel that closes the body's side behind the front wheel. For B.both()."""
    skirt(b, rings, [c['axles'][1]], c['r'], sill, c['track'] / 2, span=span, wheel_w=c['w'])
    side = [ring[1] for ring in rings]
    zin = lambda x: lin(side, x)[1] - 0.012
    ra = c['r'] + 0.065
    for (xs_far, top, zout, base, tip), ax, plain in ((front, c['axles'][0], False), (rear, c['axles'][1], True)):
        fwd = 1 if ax > 0 else -1
        xs = sorted({round(x, 4) for x in list(xs_far) + [ax + d * ra for d in WING_AT]}, reverse=fwd < 0)
        mudguard(b, xs, Curve(top), zin, zout, (lambda x, ax=ax, base=base: arch_low(x, ax, c['r'], base(x))), tip=tip, plain=plain)
    x1, x0, z0, z1, y = boards
    b.poly([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], RUBBER, (0, 1, 0))
    b.poly([(x0, y - 0.035, z1), (x1, y - 0.035, z1), (x1, y, z1), (x0, y, z1)], TRIM, (0, 0, 1))
    # behind the front wheel the body steps out to its full width
    k = next(i for i, ring in enumerate(rings) if abs(ring[0][0] - span[0]) < 1e-6)
    a, f = rings[k], rings[k - 1]
    b.poly([a[0], (a[0][0], sill(a[0][0]), a[0][2] - 0.025), f[0]], PAINT, (1, 0, 0.4))


# ---- a small rear-engined car: one curve from the screen to the tail, a rear window in two panes ----

ROUND = {'size': (4.05, 1.54, 1.50), 'front': 1.92, 'rear': -2.13, 'axles': (1.20, -1.20), 'track': 1.29, 'r': 0.31, 'w': 0.14,
         'head': (1.60, 0.70, 0.585), 'tail': (-1.94, 0.60, 0.585)}


def build_car_round():
    b = B()
    c = ROUND
    st = [
        (1.82, [(0.28, 0.42), (0.34, 0.50), (0.33, 0.56), (0.27, 0.60), (0.16, 0.63), (0.0, 0.64)]),
        (1.62, [(0.42, 0.40), (0.48, 0.58), (0.46, 0.68), (0.38, 0.75), (0.22, 0.80), (0.0, 0.815)]),
        (1.20, [(0.48, 0.38), (0.53, 0.66), (0.52, 0.80), (0.44, 0.89), (0.26, 0.935), (0.0, 0.95)]),
        (0.74, [(0.70, 0.72), (0.715, 0.86), (0.68, 0.985), (0.64, 0.995), (0.45, 1.0), (0.0, 1.01)]),    # the screen's foot
        (0.47, [(0.72, 0.72), (0.735, 0.86), (0.70, 0.985), (0.565, 1.36), (0.42, 1.42), (0.0, 1.455)]),    # its top
        (-0.15, [(0.73, 0.72), (0.745, 0.86), (0.71, 0.98), (0.575, 1.385), (0.38, 1.47), (0.0, 1.50)]),
        (-0.80, [(0.72, 0.72), (0.735, 0.86), (0.69, 0.97), (0.53, 1.27), (0.33, 1.36), (0.0, 1.39)]),      # the rear window's top
        (-1.18, [(0.66, 0.72), (0.67, 0.84), (0.61, 0.93), (0.46, 1.06), (0.28, 1.13), (0.0, 1.155)]),      # and its foot
        (-1.575, [(0.54, 0.70), (0.56, 0.74), (0.50, 0.80), (0.38, 0.87), (0.22, 0.905), (0.0, 0.92)]),
        (-1.93, [(0.38, 0.44), (0.42, 0.56), (0.38, 0.62), (0.28, 0.655), (0.16, 0.675), (0.0, 0.685)]),
        (-2.05, [(0.28, 0.44), (0.30, 0.50), (0.28, 0.54), (0.20, 0.56), (0.12, 0.57), (0.0, 0.575)]),
    ]
    glass = {(3, 2), (3, 4), (4, 2), (5, 2)}
    snow = {(4, 4), (5, 4), (1, 4), (2, 4)}
    rings = skin(b, st, cells(glass, snow), lean={3: 0.03})
    b.poly(rings[0], PAINT, (1, 0, 0))
    b.poly(rings[-1], PAINT, (-1, 0, 0))
    valance(b, rings[-1], 0.40, -1)

    def right(b):
        front = ([0.70, 0.80, 1.68, 1.78], [(0.70, 0.36), (0.80, 0.50), (0.9375, 0.70), (1.2, 0.80), (1.4625, 0.745), (1.575, 0.66), (1.68, 0.56), (1.78, 0.45)],
                 lambda x: 0.77 - 0.08 * smoothstep(1.4, 1.80, x), lambda x: lerp(0.33, 0.40, smoothstep(1.575, 1.78, x)), (1.84, 0.43, 0.55))
        rear = ([-0.72, -1.75, -1.92], [(-0.72, 0.36), (-0.825, 0.56), (-0.9375, 0.72), (-1.2, 0.82), (-1.4625, 0.80), (-1.575, 0.76), (-1.75, 0.66), (-1.92, 0.52)],
                lambda x: 0.77 - 0.10 * smoothstep(-1.45, -1.95, x), lambda x: lerp(0.33, 0.44, smoothstep(-1.575, -1.92, x)), (-2.0, 0.50, 0.50))
        wing_cars(b, c, rings, front, rear, (0.72, -0.74, 0.70, 0.77, 0.335), lambda x: 0.33, (0.74, -1.575))
        lamp(b, c['head'], 0.085, 0.10, tilt=0.6, n=6)
        lamp(b, c['tail'], 0.038, 0.06, towards=-1, lens=RED, n=5)
        pane(b, rings, 6, 4, 0.2, 0.86, 0.22, 0.9)                                            # half the rear window
        post(b, rings[5][2], rings[5][3], 0.05)
        b.poly([(-0.28, 0.90, 0.75), (-0.40, 0.90, 0.75), (-0.40, 0.922, 0.75), (-0.28, 0.922, 0.75)], TRIM, (0, 0, 1))
        # the cooling slots under the rear window
        for k in range(2):
            x = -1.27 - 0.085 * k
            y = 1.085 - 0.052 * k
            b.poly([(x, y, 0.05), (x, y, 0.24), (x - 0.05, y - 0.03, 0.235), (x - 0.05, y - 0.03, 0.05)], S('#141518'), (-0.5, 1, 0))

    b.both(right)
    bar(b, 1.92, 0.45, 0.73, 0.14, 1, h=0.042)
    bar(b, -2.13, 0.45, 0.70, 0.14, -1, h=0.042)
    plate(b, 1.926, 0.45, 0.0, 1)
    plate(b, -2.056, 0.51, 0.0, -1, w=0.26, h=0.085)
    return b.obj('carRound', sharp=38)


# ---- a small upright saloon: a tall narrow body, a short bonnet, an upright grille ----

UPRIGHT = {'size': (3.90, 1.45, 1.60), 'front': 1.765, 'rear': -2.135, 'axles': (1.145, -1.145), 'track': 1.14, 'r': 0.31, 'w': 0.14,
           'head': (1.57, 0.80, 0.42), 'tail': (-1.99, 0.60, 0.50)}


def build_car_upright():
    b = B()
    c = UPRIGHT
    st = [
        (1.64, [(0.20, 0.45), (0.24, 0.70), (0.245, 0.92), (0.22, 0.99), (0.12, 1.02), (0.0, 1.03)]),
        (1.55, [(0.22, 0.42), (0.27, 0.70), (0.275, 0.93), (0.25, 1.01), (0.14, 1.045), (0.0, 1.055)]),
        (0.60, [(0.45, 0.40), (0.51, 0.72), (0.52, 0.99), (0.47, 1.05), (0.28, 1.085), (0.0, 1.095)]),
        (0.54, [(0.60, 0.74), (0.615, 0.90), (0.585, 1.06), (0.56, 1.075), (0.46, 1.085), (0.0, 1.10)]),     # the screen's foot
        (0.40, [(0.61, 0.74), (0.63, 0.90), (0.60, 1.06), (0.52, 1.47), (0.44, 1.53), (0.0, 1.57)]),       # its top
        (-0.30, [(0.62, 0.74), (0.64, 0.90), (0.61, 1.05), (0.53, 1.49), (0.37, 1.575), (0.0, 1.60)]),
        (-1.00, [(0.62, 0.74), (0.64, 0.90), (0.605, 1.04), (0.51, 1.44), (0.35, 1.52), (0.0, 1.545)]),
        (-1.30, [(0.60, 0.74), (0.62, 0.90), (0.585, 1.03), (0.48, 1.36), (0.33, 1.43), (0.0, 1.45)]),      # the rear window's top
        (-1.52, [(0.58, 0.74), (0.60, 0.88), (0.565, 1.00), (0.46, 1.10), (0.30, 1.15), (0.0, 1.17)]),      # and its foot
        (-1.90, [(0.48, 0.46), (0.53, 0.64), (0.50, 0.80), (0.40, 0.86), (0.26, 0.90), (0.0, 0.91)]),
        (-2.04, [(0.38, 0.46), (0.43, 0.56), (0.41, 0.66), (0.34, 0.70), (0.20, 0.72), (0.0, 0.73)]),
    ]
    glass = {(3, 2), (3, 4), (4, 2), (5, 2)}
    snow = {(4, 4), (5, 4), (6, 4), (1, 4)}
    rings = skin(b, st, cells(glass, snow))
    b.poly(rings[0], TRIM, (1, 0, 0))   # the grille: bright, with dark slots
    for k in range(4):
        z = -0.135 + 0.09 * k
        b.poly([(1.648, 0.50, z - 0.024), (1.648, 0.50, z + 0.024), (1.648, 0.95, z + 0.024), (1.648, 0.95, z - 0.024)], S('#141518'), (1, 0, 0))
    b.poly(rings[-1], PAINT, (-1, 0, 0))
    valance(b, rings[-1], 0.40, -1)

    def right(b):
        front = ([0.42, 1.62, 1.72], [(0.42, 0.40), (0.56, 0.48), (0.77, 0.62), (0.8825, 0.72), (1.145, 0.80), (1.4075, 0.76), (1.52, 0.69), (1.62, 0.58), (1.72, 0.46)],
                 lambda x: 0.725 - 0.07 * smoothstep(1.40, 1.72, x), lambda x: lerp(0.36, 0.42, smoothstep(1.52, 1.72, x)), (1.76, 0.43, 0.48))
        rear = ([-0.72, -1.92], [(-0.72, 0.40), (-0.77, 0.50), (-0.8825, 0.70), (-1.145, 0.80), (-1.4075, 0.78), (-1.52, 0.74), (-1.72, 0.64), (-1.92, 0.50)],
                lambda x: 0.725 - 0.11 * smoothstep(-1.45, -1.92, x), lambda x: lerp(0.36, 0.46, smoothstep(-1.52, -1.92, x)), (-2.0, 0.50, 0.44))
        wing_cars(b, c, rings, front, rear, (0.42, -0.74, 0.60, 0.72, 0.375), lambda x: 0.36, (0.54, -1.52))
        lamp(b, c['head'], 0.088, 0.15, n=6, back=0.45)
        pane(b, rings, 7, 4, 0.15, 0.88, 0.2, 1.0)
        lamp(b, c['tail'], 0.036, 0.06, towards=-1, lens=RED, n=5)
        post(b, rings[5][2], rings[5][3], 0.05)
        b.poly([(-0.36, 0.95, 0.645), (-0.47, 0.95, 0.645), (-0.47, 0.972, 0.645), (-0.36, 0.972, 0.645)], TRIM, (0, 0, 1))

    b.both(right)
    bar(b, 1.765, 0.45, 0.66, 0.07, 1, h=0.036, depth=0.035, blade=True)
    bar(b, -2.135, 0.47, 0.60, 0.07, -1, h=0.036, depth=0.035, blade=True)
    plate(b, 1.771, 0.45, 0.0, 1)
    plate(b, -2.046, 0.60, 0.0, -1, w=0.28, h=0.09)
    return b.obj('carUpright', sharp=38)


# ---- a large saloon of the 1930s: an upright grille, lamps that stand free, long wings, a trunk on the back ----

PREWAR = {'size': (4.90, 1.80, 1.70), 'front': 2.23, 'rear': -2.67, 'axles': (1.425, -1.425), 'track': 1.46, 'r': 0.35, 'w': 0.16,
          'head': (1.95, 0.99, 0.46), 'tail': (-2.50, 0.66, 0.62)}
TAXI_SIGN = (0.05, 1.70, 0.0)


def build_car_prewar():
    b = B()
    c = PREWAR
    st = [
        (2.10, [(0.19, 0.50), (0.24, 0.75), (0.24, 0.98), (0.20, 1.06), (0.10, 1.09), (0.0, 1.10)]),
        (1.95, [(0.25, 0.46), (0.32, 0.75), (0.31, 1.00), (0.27, 1.09), (0.15, 1.125), (0.0, 1.135)]),
        (0.82, [(0.56, 0.44), (0.64, 0.80), (0.65, 1.08), (0.56, 1.14), (0.32, 1.18), (0.0, 1.19)]),
        (0.74, [(0.74, 0.80), (0.755, 0.98), (0.715, 1.15), (0.68, 1.17), (0.54, 1.18), (0.0, 1.195)]),    # the screen's foot
        (0.45, [(0.76, 0.80), (0.775, 0.98), (0.74, 1.15), (0.64, 1.56), (0.52, 1.625), (0.0, 1.665)]),      # its top
        (-0.35, [(0.77, 0.80), (0.785, 0.98), (0.755, 1.14), (0.66, 1.59), (0.46, 1.675), (0.0, 1.70)]),
        (-1.25, [(0.77, 0.80), (0.785, 0.98), (0.75, 1.13), (0.63, 1.54), (0.44, 1.62), (0.0, 1.645)]),
        (-1.72, [(0.75, 0.80), (0.765, 0.97), (0.72, 1.12), (0.58, 1.44), (0.40, 1.52), (0.0, 1.545)]),     # the rear window's top
        (-1.98, [(0.70, 0.76), (0.72, 0.92), (0.68, 1.09), (0.54, 1.21), (0.36, 1.27), (0.0, 1.29)]),       # and its foot
        (-2.12, [(0.64, 0.52), (0.69, 0.76), (0.63, 1.00), (0.50, 1.06), (0.32, 1.10), (0.0, 1.11)]),       # the trunk
        (-2.45, [(0.52, 0.50), (0.58, 0.72), (0.54, 0.90), (0.44, 0.96), (0.28, 0.99), (0.0, 1.0)]),
        (-2.56, [(0.46, 0.52), (0.50, 0.66), (0.47, 0.80), (0.38, 0.86), (0.24, 0.88), (0.0, 0.89)]),
    ]
    glass = {(3, 2), (3, 4), (4, 2), (5, 2), (6, 2)}
    snow = {(4, 4), (5, 4), (6, 4), (1, 4), (9, 4)}
    rings = skin(b, st, cells(glass, snow), lean={3: 0.09, 4: 0.06})
    b.poly(rings[0], TRIM, (1, 0, 0))
    for k in range(6):
        z = -0.175 + 0.07 * k
        b.poly([(2.108, 0.55, z - 0.02), (2.108, 0.55, z + 0.02), (2.108, 1.03, z + 0.02), (2.108, 1.03, z - 0.02)], S('#141518'), (1, 0, 0))
    b.poly(rings[-1], PAINT, (-1, 0, 0))
    valance(b, rings[-1], 0.44, -1)

    def right(b):
        front = ([0.42, 0.60, 0.80, 1.98, 2.12], [(0.42, 0.46), (0.60, 0.52), (0.80, 0.62), (1.01, 0.76), (1.1345, 0.84), (1.425, 0.905), (1.7155, 0.87), (1.84, 0.80), (1.98, 0.66), (2.12, 0.50)],
                 lambda x: 0.90 - 0.11 * smoothstep(1.7, 2.12, x), lambda x: lerp(0.42, 0.47, smoothstep(1.84, 2.12, x)), (2.17, 0.47, 0.58))
        rear = ([-0.95, -2.1, -2.4], [(-0.95, 0.46), (-1.01, 0.58), (-1.1345, 0.80), (-1.425, 0.905), (-1.7155, 0.885), (-1.84, 0.85), (-2.1, 0.74), (-2.4, 0.58)],
                lambda x: 0.90 - 0.15 * smoothstep(-1.75, -2.4, x), lambda x: lerp(0.42, 0.50, smoothstep(-1.84, -2.4, x)), (-2.50, 0.56, 0.58))
        wing_cars(b, c, rings, front, rear, (0.42, -1.0, 0.74, 0.88, 0.43), lambda x: 0.41, (0.74, -1.98))
        lamp(b, c['head'], 0.105, 0.27, n=8, back=0.3)
        pane(b, rings, 7, 4, 0.15, 0.9, 0.2, 1.0)
        b.tube([(1.80, 0.80, 0.46), (1.80, 0.895, 0.46)], 0.022, 3, PAINT)
        lamp(b, c['tail'], 0.042, 0.07, towards=-1, lens=RED, n=5)
        post(b, rings[5][2], rings[5][3], 0.055)
        post(b, rings[6][2], rings[6][3], 0.055)
        for x in (-0.20, -0.52):
            b.poly([(x, 1.05, 0.79), (x - 0.12, 1.05, 0.79), (x - 0.12, 1.074, 0.79), (x, 1.074, 0.79)], TRIM, (0, 0, 1))
        b.poly([(2.235, 0.42, 0.26), (2.235, 0.42, 0.31), (2.235, 0.60, 0.31), (2.235, 0.60, 0.26)], TRIM, (1, 0, 0))     # the bumper's guards
        b.poly([(-2.675, 0.44, 0.26), (-2.675, 0.44, 0.31), (-2.675, 0.62, 0.31), (-2.675, 0.62, 0.26)], TRIM, (-1, 0, 0))

    b.both(right)
    bar(b, 2.23, 0.50, 0.86, 0.13, 1, h=0.055)
    bar(b, -2.67, 0.52, 0.84, 0.13, -1, h=0.055)
    plate(b, 2.236, 0.50, 0.0, 1)
    plate(b, -2.568, 0.70, 0.0, -1)
    post(b, rings[3][5], rings[4][5], 0.04, out=(0.012, 0.01, 0.0), along=(0.0, 0.0, 1.0))
    return b.obj('carPrewar', sharp=38)


def build_taxi_sign():
    """The lit sign on a taxi's roof: a small box across the car, its origin under its middle on the roof. The
    faces that look forward and back take the whole picture (the code paints DROSJE); the others its corner."""
    b = B()
    lit = S('#fff3cf')
    b.boxed((-0.06, 0.02, -0.20), (0.06, 0.14, 0.20), lit)
    b.boxed((-0.03, 0.0, -0.12), (0.03, 0.02, 0.12), S('#2a2b2f'))
    obj = b.obj('taxiSign', sharp=30)

    def uv(p, n):
        if abs(n[0]) < 0.7 or p[1] < 0.019:
            return (0.02, 0.02)
        u = p[2] / 0.40 + 0.5
        return (1 - u if n[0] > 0 else u, (p[1] - 0.02) / 0.12)

    vgpm.set_uv(obj, uv)
    return obj


# ---- a delivery van: a short bonnet, a tall box, two doors at the back ----

VAN = {'size': (4.60, 1.75, 2.05), 'front': 2.15, 'rear': -2.45, 'axles': (1.35, -1.35), 'track': 1.42, 'r': 0.35, 'w': 0.16,
       'head': (2.02, 0.865, 0.665), 'tail': (-2.392, 0.98, 0.76)}
VAN_DOOR = {'x': -2.38, 'half': 0.62, 'foot': 0.62, 'top': 1.78, 'open': 100.0, 'leaf': 0.61}
VAN_PANEL = {'from': 0.10, 'to': -2.20, 'foot': 1.02, 'top': 1.74, 'z': (0.887, 0.842)}
VAN_SILL = 0.45


def build_van():
    b = B()
    c = VAN
    box = [(0.875, 0.78), (0.875, 1.05), (0.865, 1.22), (0.82, 1.86), (0.60, 1.99), (0.0, 2.05)]
    st = [
        (2.06, [(0.50, 0.55), (0.60, 0.74), (0.42, 0.80), (0.30, 0.98), (0.18, 1.07), (0.0, 1.09)]),
        (1.92, [(0.80, 0.62), (0.84, 0.88), (0.56, 0.92), (0.44, 1.06), (0.26, 1.14), (0.0, 1.16)]),
        (1.765, [(0.865, 0.78), (0.87, 0.93), (0.60, 0.96), (0.48, 1.10), (0.28, 1.18), (0.0, 1.20)]),
        (1.30, [(0.875, 0.78), (0.875, 0.98), (0.66, 1.02), (0.56, 1.17), (0.32, 1.235), (0.0, 1.25)]),
        (1.22, [(0.875, 0.78), (0.875, 1.05), (0.845, 1.22), (0.80, 1.24), (0.62, 1.25), (0.0, 1.26)]),     # the screen's foot
        (0.98, [(0.875, 0.78), (0.875, 1.05), (0.855, 1.22), (0.80, 1.80), (0.62, 1.92), (0.0, 1.99)]),     # its top
        (0.30, box),
        (c['rear'] + 0.07, box),
    ]
    glass = {(4, 2), (4, 4), (5, 2)}
    snow = {(5, 4), (6, 4), (1, 4), (2, 4), (3, 4)}
    rings = skin(b, st, cells(glass, snow), lean={4: 0.07, 5: 0.045})
    b.poly(rings[0], PAINT, (1, 0, 0))
    valance(b, rings[0], VAN_SILL, 1)
    d = VAN_DOOR
    xr, hw, y0, y1 = d['x'], d['half'], d['foot'], d['top']
    R = rings[-1]
    b.poly([R[3], R[4], R[5], R[6], R[7], (xr, y1, -hw), (xr, y1, hw)], PAINT, (-1, 0, 0))          # over the doors
    b.poly([(xr, VAN_SILL, -hw), (xr, VAN_SILL, hw), (xr, y0, hw), (xr, y0, -hw)], PAINT, (-1, 0, 0))  # and under them
    # inside the box: seen when the doors stand open
    wall, floor = S('#4a4640'), S('#6a5a44')
    xf, iw, iy = 0.34, 0.80, 1.82
    b.poly([(xr, y0, -hw), (xr, y0, hw), (xf, y0, iw), (xf, y0, -iw)], floor, (0, 1, 0))
    b.poly([(xr, y1, -hw), (xr, y1, hw), (xf, iy, iw), (xf, iy, -iw)], wall, (0, -1, 0))
    b.poly([(xf, y0, -iw), (xf, y0, iw), (xf, iy, iw), (xf, iy, -iw)], S('#3a3732'), (-1, 0, 0))
    b.boxed((-2.26, y0, -0.56), (-1.66, 0.90, -0.04), WOOD, top=S('#c9b48a'))    # a tray of loaves
    b.boxed((-2.30, y0, 0.08), (-1.80, 1.02, 0.56), S('#b9a27c'), top=S('#e9e2d0'))  # a basket of linen

    def right(b):
        skirt(b, rings, c['axles'], c['r'], lambda x: lerp(VAN_SILL, 0.52, smoothstep(1.8, 2.06, x)), c['track'] / 2, wheel_w=c['w'])
        b.poly([(xr, VAN_SILL, hw), (xr, VAN_SILL, 0.85), R[0], R[1], R[2], R[3], (xr, y1, hw)], PAINT, (-1, 0, 0))     # the door's post
        b.poly([(xr, y0, hw), (xr, y1, hw), (xf, iy, iw), (xf, y0, iw)], wall, (0, 0, -1))
        lamp(b, c['head'], 0.095, 0.15, n=8)
        post(b, rings[5][2], rings[5][3], 0.06)
        b.poly([(0.52, 1.10, 0.882), (0.40, 1.10, 0.882), (0.40, 1.125, 0.882), (0.52, 1.125, 0.882)], TRIM, (0, 0, 1))   # the cab door's handle
        b.poly([(xr - 0.012, 0.92, 0.72), (xr - 0.012, 0.92, 0.80), (xr - 0.012, 1.04, 0.80), (xr - 0.012, 1.04, 0.72)], RED, (-1, 0, 0))

    b.both(right)
    # the grille between the wings: bright bars across a dark opening
    b.poly([(2.065, 0.60, -0.26), (2.065, 0.60, 0.26), (2.065, 0.96, 0.21), (2.065, 0.96, -0.21)], S('#111215'), (1, 0, 0))
    for k in range(5):
        y = 0.63 + 0.068 * k
        w = lerp(0.25, 0.21, k / 4)
        b.poly([(2.073, y, -w), (2.073, y, w), (2.073, y + 0.028, w), (2.073, y + 0.028, -w)], TRIM, (1, 0, 0))
    bar(b, c['front'], 0.56, 0.86, 0.12, 1, h=0.055)
    plate(b, c['front'] + 0.006, 0.56, 0.0, 1)
    b.box((xr - 0.07, 0.40, -0.84), (xr, 0.47, 0.84), IRON)            # the step under the doors
    post(b, rings[4][5], rings[5][5], 0.04, out=(0.012, 0.008, 0.0), along=(0.0, 0.0, 1.0))
    return b.obj('van', sharp=38)


def build_van_doors(name, angle):
    """The van's two rear doors in the van's own frame: shut (`vanDoors`), or standing open (`vanDoorsOpen`), each
    swung `angle` degrees out round its outer edge. The game draws one or the other with the van."""
    b = B()
    d = VAN_DOOR
    a = math.radians(angle)
    ux, uz = -math.sin(a), -math.cos(a)          # along the leaf from its hinge, in plan
    nx, nz = -math.cos(a), math.sin(a)           # out of its outer face
    inner, edge = P('#c8c8c8'), P('#9a9a9a')

    def at(s, y, out=0.0):
        return (d['x'] - 0.012 + ux * s + nx * out, y, d['half'] + uz * s + nz * out)

    def leaf(b):
        w, y0, y1, t = d['leaf'], d['foot'] + 0.01, d['top'] - 0.01, 0.035
        b.poly([at(0, y0), at(w, y0), at(w, y1), at(0, y1)], PAINT, (nx, 0, nz))
        b.poly([at(0.12, 1.30, 0.006), at(0.50, 1.30, 0.006), at(0.50, 1.66, 0.006), at(0.12, 1.66, 0.006)], PANE, (nx, 0, nz))
        b.poly([at(w - 0.10, 1.12, 0.008), at(w - 0.03, 1.12, 0.008), at(w - 0.03, 1.15, 0.008), at(w - 0.10, 1.15, 0.008)], TRIM, (nx, 0, nz))
        if angle > 1:
            b.poly([at(0, y0, -t), at(w, y0, -t), at(w, y1, -t), at(0, y1, -t)], inner, (-nx, 0, -nz))
            b.poly([at(0.12, 1.30, -t - 0.006), at(0.50, 1.30, -t - 0.006), at(0.50, 1.66, -t - 0.006), at(0.12, 1.66, -t - 0.006)], PANE, (-nx, 0, -nz))
            b.poly([at(w, y0), at(w, y0, -t), at(w, y1, -t), at(w, y1)], edge, (ux, 0, uz))
            b.poly([at(0, y1), at(w, y1), at(w, y1, -t), at(0, y1, -t)], edge, (0, 1, 0))

    b.both(leaf)
    if angle <= 1:
        b.poly([(d['x'] - 0.014, d['foot'], -0.012), (d['x'] - 0.014, d['foot'], 0.012), (d['x'] - 0.014, d['top'], 0.012), (d['x'] - 0.014, d['top'], -0.012)], S('#141518'), (-1, 0, 0))
    return b.obj(name, sharp=30)


def build_van_panel():
    """The board on each side of the van's box, in the van's frame: each side takes the whole picture, u from the
    reader's left (the code paints a baker's or a laundry's name)."""
    b = B()
    p = VAN_PANEL
    z0, z1 = p['z']
    for s in (1, -1):
        b.poly([(p['from'], p['foot'], s * z0), (p['to'], p['foot'], s * z0), (p['to'], p['top'], s * z1), (p['from'], p['top'], s * z1)], S('#f4f2ec'), (0, 0, s))
    obj = b.obj('vanPanel')
    span = p['from'] - p['to']
    vgpm.set_uv(obj, lambda q, n: ((q[0] - p['to']) / span if q[2] > 0 else (p['from'] - q[0]) / span, (q[1] - p['foot']) / (p['top'] - p['foot'])))
    return obj


# ---- a bonneted lorry: cab, long bonnet, a flat bed with low boards ----

LORRY = {'size': (6.40, 2.20, 2.30), 'front': 3.05, 'rear': -3.35, 'axles': (1.90, -1.90), 'track': 1.70, 'r': 0.46, 'w': 0.22,
         'head': (2.64, 1.24, 0.60), 'tail': (-3.352, 0.92, 0.80)}
BED = {'from': 0.05, 'to': -3.35, 'half': 1.10, 'floor': 1.12, 'boards': 0.40, 'thick': 0.04}
TWIN = (0.74, 0.985)   # the rear wheels stand in pairs: the centres of the inner and the outer one


def build_lorry():
    b = B()
    c = LORRY
    st = [
        (2.86, [(0.30, 0.80), (0.36, 1.10), (0.36, 1.38), (0.32, 1.50), (0.18, 1.545), (0.0, 1.555)]),
        (2.74, [(0.34, 0.78), (0.42, 1.10), (0.42, 1.40), (0.37, 1.53), (0.20, 1.58), (0.0, 1.59)]),
        (1.32, [(0.56, 0.78), (0.64, 1.12), (0.64, 1.46), (0.56, 1.58), (0.32, 1.635), (0.0, 1.645)]),
        (1.24, [(0.95, 0.85), (0.955, 1.20), (0.94, 1.56), (0.90, 1.585), (0.70, 1.60), (0.0, 1.615)]),     # the screen's foot
        (1.02, [(0.95, 0.85), (0.955, 1.20), (0.945, 1.56), (0.88, 2.10), (0.68, 2.22), (0.0, 2.275)]),     # its top
        (0.22, [(0.95, 0.85), (0.955, 1.20), (0.945, 1.56), (0.88, 2.12), (0.66, 2.255), (0.0, 2.30)]),
    ]
    glass = {(3, 2), (3, 4), (4, 2)}
    snow = {(4, 4), (1, 4)}
    rings = skin(b, st, cells(glass, snow), lean={3: 0.06, 4: 0.04})
    b.poly(rings[0], S('#1a1b1e'), (1, 0, 0))     # the radiator: dark, bright bars up it
    for k in range(5):
        z = -0.24 + 0.12 * k
        b.poly([(2.868, 0.86, z - 0.022), (2.868, 0.86, z + 0.022), (2.868, 1.50, z + 0.022), (2.868, 1.50, z - 0.022)], TRIM, (1, 0, 0))
    b.poly(rings[-1], PAINT, (-1, 0, 0))
    b.poly([(0.212, 1.72, -0.34), (0.212, 1.72, 0.34), (0.212, 2.0, 0.34), (0.212, 2.0, -0.34)], PANE, (-1, 0, 0))    # the window in the cab's back

    def right(b):
        side = [ring[1] for ring in rings]
        ax, ra = c['axles'][0], c['r'] + 0.065
        xs = sorted({round(x, 4) for x in [1.0, 1.2, 2.60, 2.74] + [ax + d * ra for d in WING_AT]})
        top = Curve([(1.0, 0.62), (1.20, 0.80), (1.375, 0.99), (1.5325, 1.10), (1.9, 1.16), (2.2675, 1.10), (2.425, 1.0), (2.60, 0.84), (2.74, 0.66)])
        mudguard(b, xs, top, lambda x: lin(side, x)[1] - 0.012, lambda x: 1.06 - 0.12 * smoothstep(2.25, 2.74, x),
                 lambda x: arch_low(x, ax, c['r'], lerp(0.58, 0.62, smoothstep(2.4, 2.74, x))), tip=(2.80, 0.62, 0.66))
        # the cab's side below the door, and its step
        k = 3
        a, f = rings[k], rings[k - 1]
        b.poly([a[0], rings[-1][0], (0.22, 0.66, 0.93), (1.24, 0.66, 0.93)], PAINT, (0, 0, 1))
        b.poly([a[0], (1.24, 0.66, 0.93), f[0]], PAINT, (1, 0, 0.4))
        b.boxed((0.30, 0.52, 0.80), (1.05, 0.58, 1.04), IRON, bottom=True)
        lamp(b, c['head'], 0.125, 0.28, n=8, back=0.3)
        b.tube([(2.46, 1.0, 0.60), (2.46, 1.125, 0.60)], 0.026, 3, PAINT)
        post(b, rings[4][2], rings[4][3], 0.06)
        b.poly([(0.50, 1.42, 0.962), (0.38, 1.42, 0.962), (0.38, 1.446, 0.962), (0.50, 1.446, 0.962)], TRIM, (0, 0, 1))
        # the guard over the rear wheels, under the bed
        rx, rr = c['axles'][1], c['r'] + 0.10
        arc = [(rx + rr * math.cos(t), c['r'] + rr * math.sin(t)) for t in [math.radians(v) for v in (-8, 40, 90, 140, 188)]]
        b.sheet([[(x, y, 0.60) for x, y in arc], [(x, y, 1.10) for x, y in arc]], IRON, lambda mid: (mid.x - rx, mid.y - c['r'], 0.0))
        b.sheet([[(x, y, 1.10) for x, y in arc], [(rx + 0.9 * (x - rx), c['r'] + 0.9 * (y - c['r']), 1.10) for x, y in arc]], IRON, (0, 0, 1))
        # the bed's side board, its stakes, a red lamp at the tail
        t, y0, y1 = BED['thick'], BED['floor'], BED['floor'] + BED['boards']
        b.boxed((BED['to'], y0 - 0.10, BED['half'] - t), (BED['from'], y1, BED['half']), WOOD)
        for x in (-0.55, -1.70, -2.85):
            b.poly([(x - 0.04, y0 - 0.10, BED['half'] + 0.008), (x + 0.04, y0 - 0.10, BED['half'] + 0.008), (x + 0.04, y1, BED['half'] + 0.008), (x - 0.04, y1, BED['half'] + 0.008)], IRON, (0, 0, 1))
        b.poly([(c['rear'] - 0.004, 0.86, 0.74), (c['rear'] - 0.004, 0.86, 0.86), (c['rear'] - 0.004, 0.98, 0.86), (c['rear'] - 0.004, 0.98, 0.74)], RED, (-1, 0, 0))

    b.both(right)
    bar(b, c['front'], 0.74, 1.02, 0.05, 1, h=0.075, depth=0.04, m=S('#d9d7cf'), blade=True)
    plate(b, c['front'] + 0.006, 0.74, 0.0, 1)
    # the frame, the bed's floor and its end boards, the tank
    b.boxed((-3.30, 0.66, -0.44), (2.78, 0.88, 0.44), IRON, bottom=True)
    t, y0, y1 = BED['thick'], BED['floor'], BED['floor'] + BED['boards']
    hw = BED['half']
    b.poly([(BED['to'], y0, -hw), (BED['to'], y0, hw), (BED['from'], y0, hw), (BED['from'], y0, -hw)], S('#93744f'), (0, 1, 0))
    b.poly([(BED['to'], y0 - 0.10, -hw), (BED['to'], y0 - 0.10, hw), (BED['from'], y0 - 0.10, hw), (BED['from'], y0 - 0.10, -hw)], S('#3a3026'), (0, -1, 0))
    for x0, x1, top in ((BED['to'], BED['to'] + t, y1), (BED['from'] - t, BED['from'], y1 + 0.42)):
        b.boxed((x0, y0 - 0.10, -hw + t), (x1, top, hw - t), WOOD)
    b.tube([(-0.25, 0.74, 0.74), (-1.05, 0.74, 0.74)], 0.19, 6, S('#3d4046'), start=S('#3d4046'), end=S('#3d4046'), ref=(0, 1, 0))
    b.boxed((-1.0, 0.56, -0.92), (-0.30, 0.90, -0.58), S('#4a3c2e'), bottom=True)
    b.boxed((c['rear'] + 0.0, 0.80, -0.92), (c['rear'] + 0.08, 1.02, 0.92), IRON)
    plate(b, c['rear'] - 0.006, 0.91, -0.45, -1)
    post(b, rings[3][5], rings[4][5], 0.04, out=(0.012, 0.008, 0.0), along=(0.0, 0.0, 1.0))
    return b.obj('lorry', sharp=38)


def lorry_meta():
    c = LORRY
    out = car_meta('lorry', c, 'wheelLorry')
    r = c['r']
    out['wheel']['at'] = [[c['axles'][0], r, s * c['track'] / 2] for s in (1, -1)] + [[c['axles'][1], r, s * z] for s in (1, -1) for z in TWIN]
    out['boxes'] = [[[0.05, 0.0, -1.0], [c['front'], c['size'][2], 1.0]], [[c['rear'], 0.0, -1.1], [0.05, BED['floor'] + BED['boards'], 1.1]]]
    out['bed'] = {'at': [(BED['from'] + BED['to']) / 2, BED['floor'], 0.0], 'size': [BED['from'] - BED['to'] - 2 * BED['thick'], 2 * (BED['half'] - BED['thick'])],
                  'boards': BED['boards'], 'loads': ['loadCrates', 'loadBarrels', 'loadSacks']}
    return out


# ---- what a lorry carries: the origin is the middle of the bed's floor ----

STAVE, HOOP, HEAD = S('#8a6238'), S('#3a3229'), S('#5e4428')


def barrel(b, at, r, h, n=6, phase=0.0):
    """A barrel standing at `at` (its foot): staves, a dark hoop at each end, snow on its head."""
    x, y, z = at
    b.stack([(x, y, z, 0.80 * r, 0.80 * r), (x, y + 0.22 * h, z, r, r), (x, y + 0.78 * h, z, r, r), (x, y + h, z, 0.80 * r, 0.80 * r)], n, [HOOP, STAVE, HOOP],
            phase=phase, top=SNOW)


def barrel_down(b, at, r, length, heads=(True, True), skip=(), tuck=(), snow=True, tone=None):
    """A barrel lying along x, `at` the middle of its underside: staves between a dark hoop at each end, in six
    faces round (0 the upper one on the right, then down the right side and on round), less those in `skip`, and
    less those in `tuck` but on a hoop that has a head. A dark head at the ends asked for, snow along its top."""
    x, y, z = at
    m = tone or STAVE
    ring = lambda xx, k: [(xx, y + r + k * r * math.cos(math.pi / 3 * j), z + k * r * math.sin(math.pi / 3 * j)) for j in range(7)]
    hoop = 0.20 * length
    rows = [ring(x + length / 2, 0.80), ring(x + length / 2 - hoop, 1.0), ring(x - length / 2 + hoop, 1.0), ring(x - length / 2, 0.80)]
    for a in range(3):
        ended = a != 1 and heads[0 if a == 0 else 1]
        for j in range(6):
            if j in skip or (j in tuck and not ended):
                continue
            quad = [rows[a][j], rows[a][j + 1], rows[a + 1][j + 1], rows[a + 1][j]]
            mid_y = sum(q[1] for q in quad) / 4 - (y + r)
            mid_z = sum(q[2] for q in quad) / 4 - z
            b.poly(quad, HOOP if a != 1 else SNOW if (snow and j in (0, 5)) else m, (0.0, mid_y, mid_z))
    for end, towards in ((0, 1), (3, -1)):
        if heads[0 if towards > 0 else 1]:
            b.poly(rows[end][:6], HEAD, (towards, 0, 0))


def crate(b, lo, hi, tone, snow=True):
    b.boxed(lo, hi, S(tone), top=SNOW if snow else S(tone))


def build_load_crates():
    """Crates in two layers, some askew, snow on them."""
    b = B()
    dark = S('#4a3a28')
    b.boxed((-1.62, 0.0, -0.98), (1.62, 0.46, 0.98), S('#a07c50'), top=S('#8d6d47'))     # the lower layer: eight crates as one block
    for x in (-0.81, 0.0, 0.81):
        for s in (1, -1):
            b.poly([(x - 0.012, 0.0, s * 0.985), (x + 0.012, 0.0, s * 0.985), (x + 0.012, 0.46, s * 0.985), (x - 0.012, 0.46, s * 0.985)], dark, (0, 0, s))
    for s in (1, -1):
        b.poly([(s * 1.625, 0.0, -0.012), (s * 1.625, 0.0, 0.012), (s * 1.625, 0.46, 0.012), (s * 1.625, 0.46, -0.012)], dark, (s, 0, 0))
        b.poly([(-1.62, 0.21, s * 0.986), (1.62, 0.21, s * 0.986), (1.62, 0.25, s * 0.986), (-1.62, 0.25, s * 0.986)], dark, (0, 0, s))
    for k, (x, z, w, d, h, turn) in enumerate(((-1.12, -0.46, 0.84, 0.86, 0.44, 4), (-0.20, -0.50, 0.80, 0.84, 0.46, -3), (1.06, -0.42, 0.86, 0.90, 0.44, 7),
                                               (-1.02, 0.50, 0.90, 0.80, 0.42, -6), (0.42, 0.44, 0.84, 0.92, 0.46, 2), (0.18, -0.06, 0.60, 0.58, 0.28, 18))):
        a = math.radians(turn)
        y = 0.46 if k < 5 else 0.92
        b.moved(lambda b: crate(b, (-w / 2, y, -d / 2), (w / 2, y + h, d / 2), ('#a8845a', '#96744c', '#b08c60')[k % 3]),
                lambda p, x=x, z=z, a=a: (x + p[0] * math.cos(a) + p[2] * math.sin(a), p[1], z - p[0] * math.sin(a) + p[2] * math.cos(a)))
    return b.obj('loadCrates', sharp=30)


def build_load_barrels():
    """Four big barrels standing at the cab's end of the bed: hoops, snow on their heads."""
    b = B()
    for k, (x, z) in enumerate(((1.02, -0.50), (0.98, 0.52), (-0.08, -0.48), (-0.12, 0.54))):      # up against the cab
        barrel(b, (x, 0.0, z), 0.47, 1.06, phase=0.4 * k)
    return b.obj('loadBarrels', sharp=35)


def sack(b, at, turn, length=1.05, w=0.32, h=0.17, tone='#b7a27c'):
    """A filled sack lying down: fat in the middle, pinched at both ends, snow along its back."""
    x, y, z = at
    a = math.radians(turn)
    place = lambda p: (x + p[0] * math.cos(a) + p[2] * math.sin(a), y + p[1], z - p[0] * math.sin(a) + p[2] * math.cos(a))

    def make(b):
        m = S(tone)
        rows = [[(t * length / 2, h + k * h * math.sin(q), k * w * math.cos(q)) for q in [math.pi / 4 + math.pi / 2 * j for j in range(4)]]
                for t, k in ((-1.0, 0.5), (-0.5, 1.0), (0.5, 1.0), (1.0, 0.5))]
        ids = b.grid(rows, lambda r, col: SNOW if (r == 1 and col == 0) else m, closed=True)
        b.cap(ids[0], m)
        b.cap(ids[-1], m, flip=True)

    b.moved(make, place)


def build_load_sacks():
    """Sacks in a heap: the lower layers seen as one block, five more lying on it, snow along their backs."""
    b = B()
    b.boxed((-1.55, 0.0, -0.92), (1.55, 0.42, 0.92), S('#a8946e'), top=S('#b7a27c'))
    seam = S('#857352')                       # where the sacks of the layer below meet
    for x in (-0.78, 0.0, 0.78):
        b.poly([(x - 0.015, 0.432, -0.92), (x + 0.015, 0.432, -0.92), (x + 0.015, 0.432, 0.92), (x - 0.015, 0.432, 0.92)], seam, (0, 1, 0))
    b.poly([(-1.55, 0.432, -0.015), (1.55, 0.432, -0.015), (1.55, 0.432, 0.015), (-1.55, 0.432, 0.015)], seam, (0, 1, 0))
    for k, (x, z, y, turn) in enumerate(((-0.95, -0.46, 0.36, 4), (-0.90, 0.46, 0.36, -6), (0.30, -0.44, 0.36, -3), (0.36, 0.48, 0.36, 7), (-0.30, 0.02, 0.62, 84))):
        sack(b, (x, y, z), turn, length=1.15, w=0.40, h=0.20, tone=('#b7a27c', '#a8946e', '#c2ad86')[k % 3])
    return b.obj('loadSacks', sharp=45)


# ---- a town bus: its engine in front under a short bonnet, a row of windows, a door at the front ----

BUS = {'size': (9.40, 2.45, 2.90), 'front': 3.75, 'rear': -5.65, 'axles': (2.75, -2.75), 'track': 1.95, 'r': 0.46, 'w': 0.22,
       'head': (3.70, 0.88, 0.93), 'tail': (-5.63, 1.12, 0.80)}
BUS_SIGN = {'x': 2.53, 'y': (2.64, 2.86), 'half': 0.56, 'rear': (-5.632, (2.29, 2.47), 0.30)}
BUS_DOOR = (2.30, 1.50)   # the door on the right, from x to x
BUS_SILL = 0.50


def build_bus():
    b = B()
    c = BUS
    body = [(1.225, 1.0), (1.225, 1.30), (1.215, 1.55), (1.15, 2.40), (0.86, 2.76), (0.0, 2.90)]
    st = [
        (3.72, [(0.70, 0.70), (0.80, 0.95), (0.60, 1.05), (0.42, 1.35), (0.24, 1.46), (0.0, 1.48)]),
        (3.55, [(1.10, 0.80), (1.16, 1.12), (0.80, 1.18), (0.56, 1.46), (0.30, 1.56), (0.0, 1.58)]),
        (3.275, [(1.21, 1.0), (1.22, 1.20), (0.86, 1.25), (0.64, 1.52), (0.34, 1.62), (0.0, 1.64)]),
        (2.85, [(1.225, 1.0), (1.225, 1.28), (0.92, 1.33), (0.72, 1.58), (0.38, 1.67), (0.0, 1.69)]),
        (2.75, [(1.225, 1.0), (1.225, 1.35), (1.20, 1.66), (1.12, 1.69), (1.0, 1.70), (0.0, 1.71)]),        # the screen's foot
        (2.45, [(1.225, 1.0), (1.225, 1.32), (1.21, 1.58), (1.14, 2.40), (0.98, 2.62), (0.0, 2.82)]),       # its top
        (1.60, body),
        (-4.90, body),
        (-5.40, [(1.12, 1.0), (1.13, 1.30), (1.12, 1.55), (1.04, 2.38), (0.76, 2.70), (0.0, 2.84)]),
        (-5.62, [(0.92, 1.0), (0.94, 1.30), (0.93, 1.55), (0.86, 2.30), (0.62, 2.58), (0.0, 2.70)]),
    ]
    glass = {(4, 2), (4, 4), (5, 2), (6, 2), (7, 2), (8, 2)}
    snow = {(5, 4), (6, 4), (7, 4), (1, 4), (2, 4)}
    band = {(r, 3): SECOND for r in range(4, 9)}     # over the windows the second colour, and the roof's end
    band[(8, 4)] = SECOND
    rings = skin(b, st, cells(glass, snow, other=band), lean={4: 0.10, 5: 0.06})
    b.poly(rings[0], PAINT, (1, 0, 0))
    R = rings[-1]
    b.poly([R[0], R[1], R[2], R[8], R[9], R[10]], PAINT, (-1, 0, 0))          # the back: the body colour to the waist, the second over it
    b.poly([R[2], R[3], R[4], R[5], R[6], R[7], R[8]], SECOND, (-1, 0, 0))
    valance(b, rings[0], 0.62, 1)
    valance(b, rings[-1], 0.62, -1)
    # the back: two windows, the plate
    for s in (1, -1):
        b.poly([(-5.628, 1.62, s * 0.08), (-5.628, 1.62, s * 0.80), (-5.628, 2.22, s * 0.76), (-5.628, 2.22, s * 0.08)], PANE, (-1, 0, 0))
    plate(b, -5.628, 1.12, 0.0, -1)
    # the box for the destination over the screen
    g = BUS_SIGN
    b.boxed((g['x'] - 0.42, g['y'][0] - 0.04, -g['half'] - 0.05), (g['x'] - 0.008, g['y'][1] + 0.04, g['half'] + 0.05), SECOND, top=SNOW)

    def right(b):
        skirt(b, rings, c['axles'], c['r'], lambda x: lerp(BUS_SILL, 0.62, smoothstep(3.3, 3.72, x) + smoothstep(-4.9, -5.62, x)), c['track'] / 2, wheel_w=0.50)
        lamp(b, c['head'], 0.11, 0.16, n=8)
        b.poly([(-5.635, 1.06, 0.74), (-5.635, 1.06, 0.86), (-5.635, 1.18, 0.86), (-5.635, 1.18, 0.74)], RED, (-1, 0, 0))
        # the posts between the windows
        line2, line3 = [ring[2] for ring in rings], [ring[3] for ring in rings]
        for x in (2.45, 1.50, 0.45, -0.60, -1.65, -2.70, -3.75, -4.90):
            (y2, z2), (y3, z3) = lin(line2, x), lin(line3, x)
            post(b, (x, y2, z2), (x, y3, z3), 0.09, m=SECOND, out=(0.0, 0.006, 0.02))

    b.both(right)
    # the door: two folding leaves with a pane each
    x1, x0 = BUS_DOOR
    up = ((0.66, 1.238), (1.55, 1.230), (2.36, 1.168))      # the side of the bus, from the step up
    for (ya, za), (yb, zb) in zip(up, up[1:]):
        b.poly([(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], S('#15161a'), (0, 0, 1))
        for xa, xb in ((x0 + 0.03, (x0 + x1) / 2 - 0.012), ((x0 + x1) / 2 + 0.012, x1 - 0.03)):
            lo, hi = max(ya, 0.70), min(yb, 2.32)
            f = lambda y: za + (zb - za) * (y - ya) / (yb - ya) + 0.012
            b.poly([(xa, lo, f(lo)), (xb, lo, f(lo)), (xb, hi, f(hi)), (xa, hi, f(hi))], PAINT, (0, 0, 1))
            if ya > 1.0:
                g2 = lambda y: f(y) + 0.012
                b.poly([(xa + 0.05, 1.62, g2(1.62)), (xb - 0.05, 1.62, g2(1.62)), (xb - 0.05, 2.22, g2(2.22)), (xa + 0.05, 2.22, g2(2.22))], PANE, (0, 0, 1))
    # the radiator between the wings
    b.poly([(3.725, 0.78, -0.36), (3.725, 0.78, 0.36), (3.725, 1.40, 0.30), (3.725, 1.40, -0.30)], S('#111215'), (1, 0, 0))
    for k in range(6):
        y = 0.82 + 0.095 * k
        w = lerp(0.35, 0.30, k / 5)
        b.poly([(3.733, y, -w), (3.733, y, w), (3.733, y + 0.04, w), (3.733, y + 0.04, -w)], TRIM, (1, 0, 0))
    bar(b, c['front'], 0.70, 1.20, 0.10, 1, h=0.07)
    bar(b, c['rear'], 0.72, 1.0, 0.16, -1, h=0.07)
    plate(b, c['front'] + 0.006, 0.70, 0.0, 1)
    post(b, rings[4][5], rings[5][5], 0.05, out=(0.014, 0.008, 0.0), along=(0.0, 0.0, 1.0))
    # ventilators along the roof, snow on them
    for x in (0.6, -1.4, -3.4):
        b.boxed((x - 0.22, 2.86, -0.20), (x + 0.22, 2.98, 0.20), S('#8d9299'), top=SNOW)
    return b.obj('bus', sharp=38)


def build_bus_sign():
    """The bus's destination: the board over the screen and the small one at the back, in the bus's frame. Each
    takes the whole picture."""
    b = B()
    g = BUS_SIGN
    lit = S('#f4f0e2')
    y0, y1 = g['y']
    b.poly([(g['x'], y0, g['half']), (g['x'], y0, -g['half']), (g['x'], y1, -g['half']), (g['x'], y1, g['half'])], lit, (1, 0, 0))
    xr, (ry0, ry1), rh = g['rear']
    b.poly([(xr, ry0, -rh), (xr, ry0, rh), (xr, ry1, rh), (xr, ry1, -rh)], lit, (-1, 0, 0))
    obj = b.obj('busSign')

    def uv(p, n):
        if p[0] > 0:
            return (0.5 - p[2] / (2 * g['half']), (p[1] - y0) / (y1 - y0))
        return (0.5 + p[2] / (2 * rh), (p[1] - ry0) / (ry1 - ry0))

    vgpm.set_uv(obj, uv)
    return obj


def bus_meta():
    c = BUS
    out = car_meta('bus', c, 'wheelLorry', parts={'sign': 'busSign'})
    r = c['r']
    out['wheel']['at'] = [[c['axles'][0], r, s * c['track'] / 2] for s in (1, -1)] + [[c['axles'][1], r, s * z] for s in (1, -1) for z in (0.80, 1.045)]
    out['door'] = {'from': BUS_DOOR[0], 'to': BUS_DOOR[1], 'side': 1, 'step': BUS_SILL}
    return out


def van_meta():
    d, q = VAN_DOOR, VAN_PANEL
    out = car_meta('van', VAN, 'wheelMid', parts={'panel': 'vanPanel', 'doors': 'vanDoors', 'doorsOpen': 'vanDoorsOpen'})
    out['doors'] = {'at': d['x'], 'half': d['half'], 'foot': d['foot'], 'top': d['top'], 'open': d['open'],
                    'reach': round(d['leaf'] * math.sin(math.radians(d['open'])), 3)}   # how far the open doors stand out behind the van
    out['panel'] = {'from': q['from'], 'to': q['to'], 'foot': q['foot'], 'top': q['top']}
    return out


# ---- trams: they stand on their rails and have no wheels of their own ----

ROOF = S('#8b9098')
TRUCK = S('#1f2125')
STEEL = S('#17181b')
NO_WHEELS = {'part': None, 'radius': 0.0, 'width': 0.0, 'at': []}


def post_on(b, rings, x, w, m=None, strip=2, lift=0.02):
    """A post up strip `strip` of a skin at x, lying on the skin whichever way that turns. For B.both()."""
    lo, hi = [ring[strip] for ring in rings], [ring[strip + 1] for ring in rings]
    q = []
    for dx in (w / 2, -w / 2):
        (ya, za), (yb, zb) = lin(lo, x + dx), lin(hi, x + dx)
        q += [Vector((x + dx, ya, za)), Vector((x + dx, yb, zb))]
    n = (q[2] - q[0]).cross(q[1] - q[0])
    n.normalize()
    if n.z < 0:
        n = -n
    b.poly([tuple(p + n * lift) for p in (q[0], q[2], q[3], q[1])], m or PAINT, tuple(n))


def leaf_door(b, x1, x0, up, pane=(1.55, 2.25), m=None, lift=0.012):
    """A door of two leaves on a body's right side from x0 to x1. `up`: the side's (y, z) from the step to the
    door's head. Dark round the leaves, a pane in each."""
    mid = (x0 + x1) / 2
    for (ya, za), (yb, zb) in zip(up, up[1:]):
        f = lambda y, o: za + (zb - za) * (y - ya) / (yb - ya) + o
        b.poly([(x0, ya, f(ya, lift)), (x1, ya, f(ya, lift)), (x1, yb, f(yb, lift)), (x0, yb, f(yb, lift))], S('#15161a'), (0, 0, 1))
        lo, hi = max(ya, up[0][0] + 0.04), min(yb, up[-1][0] - 0.04)
        for xa, xb in ((x0 + 0.03, mid - 0.012), (mid + 0.012, x1 - 0.03)):
            b.poly([(xa, lo, f(lo, 2 * lift)), (xb, lo, f(lo, 2 * lift)), (xb, hi, f(hi, 2 * lift)), (xa, hi, f(hi, 2 * lift))], m or PAINT, (0, 0, 1))
            p0, p1 = max(lo, pane[0]), min(hi, pane[1])
            if p1 - p0 > 0.15:
                b.poly([(xa + 0.05, p0, f(p0, 3 * lift)), (xb - 0.05, p0, f(p0, 3 * lift)), (xb - 0.05, p1, f(p1, 3 * lift)), (xa + 0.05, p1, f(p1, 3 * lift))],
                       PANE, (0, 0, 1))


def bow_collector(b, x, y, top, reach=0.95):
    """A bow collector on its frame, trailing behind its foot: the foot at x on a roof at y, the bow's top at `top`."""
    frame, bow = S('#2e3136'), S('#6a5f4a')
    b.boxed((x - 0.42, y - 0.03, -0.40), (x + 0.42, y + 0.09, 0.40), S('#5a5f67'), top=SNOW)
    foot, head = Vector((x + 0.25, y + 0.09, 0.34)), Vector((x - reach, top - 0.05, 0.40))
    for s in (1, -1):
        b.tube([(foot.x, foot.y, s * foot.z), (head.x, head.y, s * head.z)], 0.022, 3, frame)
    mid = (foot + head) / 2
    b.tube([(mid.x, mid.y, -mid.z), (mid.x, mid.y, mid.z)], 0.018, 3, frame, ref=(1, 0, 0))
    b.tube([(head.x, top - 0.24, -0.60), (head.x, top - 0.01, -0.44), (head.x, top - 0.01, 0.44), (head.x, top - 0.24, 0.60)], 0.024, 3, bow, ref=(1, 0, 0))


# the streamlined tram of 1937: a long body pointed at both ends, its bogies under skirts

TRAM = {'size': (15.4, 2.5, 3.3), 'front': 7.70, 'rear': -7.70, 'bogies': (3.6, -3.6), 'top': 4.9, 'bow': (1.4, 3.30),
        'head': (7.64, 1.0, 0.0), 'tail': (-7.632, 0.98, 0.17)}
TRAM_DOORS = ((4.95, 3.95), (0.75, -0.75))      # on the right side only, each from x to x
TRAM_STEP = 0.36
TRAM_SIGN = {'front': (7.672, (2.49, 2.71), 0.40), 'rear': (-7.632, (2.45, 2.63), 0.21)}
TRAM_POSTS = (7.25, 6.85, 6.30, 5.62, 5.02, 3.95, 2.90, 1.85, 0.80, -0.25, -1.30, -2.35, -3.42, -4.42, -5.32, -6.12, -6.77)


def tram_section(w, drop=0.0, low=0.32):
    """Half a section across the tram where it is 2 w wide at the waist: skirt, floor line, sill, window head,
    the roof's edge, the roof, the ridge."""
    k = w / 1.25
    return [(1.21 * k, low), (1.25 * k, 0.95), (1.25 * k, 1.50), (1.215 * k, 2.42), (1.02 * k, 2.96 - 0.6 * drop), (0.56 * k, 3.24 - 0.9 * drop), (0.0, 3.30 - drop)]


def tram_stations():
    out = []
    for d in (0.0, 0.12, 0.37, 0.77, 1.32, 2.0, 2.6):        # from the nose back
        t = 1 - d / 2.6
        out.append((7.62 - d, tram_section(0.34 + 0.91 * (1 - t ** 2.2), 0.40 * t * t, 0.32 + 0.16 * t * t)))
    for d in (4.2, 3.2, 2.3, 1.5, 0.85, 0.35, 0.0):          # and on to the tail, which is longer and finer
        t = 1 - d / 4.2
        out.append((-7.62 + d, tram_section(0.24 + 1.01 * (1 - t * t), 0.50 * t * t, 0.32 + 0.16 * t * t)))
    return out


def build_tram_new():
    b = B()
    c = TRAM
    st = tram_stations()
    gaps = len(st) - 1
    other = {}
    for r in range(gaps):
        other[(r, 3)] = SECOND
        other[(r, 4)] = ROOF
        if not 2 <= r <= gaps - 3:
            other[(r, 5)] = ROOF
    rings = skin(b, st, cells({(r, 2) for r in range(gaps)}, {(r, 5) for r in range(gaps)}, other))
    for R, towards in ((rings[0], 1), (rings[-1], -1)):
        b.poly([R[0], R[1], R[2], R[10], R[11], R[12]], PAINT, (towards, 0, 0))
        b.poly([R[2], R[3], R[9], R[10]], PANE, (towards, 0, 0))
        b.poly([R[3], R[4], R[5], R[6], R[7], R[8], R[9]], SECOND, (towards, 0, 0))

    def side(b):
        right = b.sz > 0
        for x in TRAM_POSTS:
            if right and any(x0 - 0.2 <= x <= x1 + 0.2 for x1, x0 in TRAM_DOORS):
                continue
            post_on(b, rings, x, 0.07 if abs(x) > 5.5 else 0.10, SECOND)
        for bx in c['bogies']:            # what shows of the wheels under the skirts
            for ax in (bx + 0.85, bx - 0.85):
                b.poly([(ax + 0.35 * math.cos(math.radians(a)), 0.35 + 0.35 * math.sin(math.radians(a)), 0.80) for a in (180, 225, 270, 315, 360)], STEEL, (0, 0, 1))

    b.both(side)
    up = [(TRAM_STEP, 1.2125), (0.95, 1.25), (1.50, 1.25), (2.36, 1.2173)]
    for x1, x0 in TRAM_DOORS:
        leaf_door(b, x1, x0, up, lift=0.02)
    for bx in c['bogies']:
        b.boxed((bx - 1.2, 0.10, -0.78), (bx + 1.2, 0.42, 0.78), TRUCK, bottom=True)
    b.boxed((6.80, 0.16, -0.62), (7.40, 0.36, 0.62), TRUCK, bottom=True)        # the guard under the nose
    bar(b, c['front'], 0.56, 0.62, 0.30, 1, h=0.07, depth=0.10, m=TRUCK, stops=(-1.0, -0.55, 0.55, 1.0))
    bar(b, c['rear'], 0.56, 0.46, 0.22, -1, h=0.07, depth=0.10, m=TRUCK, stops=(-1.0, -0.55, 0.55, 1.0))
    lamp(b, c['head'], 0.14, 0.12, n=8)
    for s in (1, -1):
        x, y, z = c['tail'][0], c['tail'][1], s * c['tail'][2]
        b.poly([(x, y - 0.06, z - 0.06), (x, y - 0.06, z + 0.06), (x, y + 0.06, z + 0.06), (x, y + 0.06, z - 0.06)], RED, (-1, 0, 0))
    x, (y0, y1), hw = TRAM_SIGN['front']
    b.boxed((x - 0.30, y0 - 0.03, -hw - 0.04), (x - 0.008, y1 + 0.03, hw + 0.04), SECOND, top=SNOW)     # the box for the line and the destination
    bow_collector(b, c['bow'][0], c['bow'][1], c['top'])
    return b.obj('tramNew', sharp=38)


def build_tram_sign():
    """The streamlined tram's number and line: the board in the box over its screen and a small one at its tail,
    in the tram's frame. Each takes the whole picture."""
    b = B()
    g = TRAM_SIGN
    for (x, (y0, y1), hw), towards in ((g['front'], 1), (g['rear'], -1)):
        b.poly([(x, y0, -hw), (x, y0, hw), (x, y1, hw), (x, y1, -hw)], S('#f4f0e2'), (towards, 0, 0))
    obj = b.obj('tramSign')

    def uv(p, n):
        x, (y0, y1), hw = g['front'] if p[0] > 0 else g['rear']
        return (0.5 - p[2] / (2 * hw) if p[0] > 0 else 0.5 + p[2] / (2 * hw), (p[1] - y0) / (y1 - y0))

    vgpm.set_uv(obj, uv)
    return obj


def tram_meta():
    c = TRAM
    tx, ty, tz = c['tail']
    return {'part': 'tramNew', 'parts': {'sign': 'tramSign'}, 'size': list(c['size']), 'front': c['front'], 'rear': c['rear'], 'bogies': list(c['bogies']),
            'gauge': 1.435, 'wheel': dict(NO_WHEELS), 'collector': {'at': [c['bow'][0] - 0.95, c['top'], 0.0], 'top': c['top'], 'width': 1.2},
            'lamps': {'head': [list(c['head'])], 'tail': [[tx, ty, tz], [tx, ty, -tz]]},
            'doors': [{'from': x1, 'to': x0, 'side': 1, 'step': TRAM_STEP} for x1, x0 in TRAM_DOORS],
            'box': [[c['rear'], 0.0, -1.25], [c['front'], c['size'][2], 1.25]],
            'boxes': [[[-3.6, 0.0, -1.25], [5.4, c['size'][2], 1.25]], [[c['rear'], 0.0, -0.80], [c['front'], c['size'][2], 0.80]]]}


# the older kind: two axles, a platform at each end, a lantern roof; and its trailer

OLD = {'part': 'tramOld', 'size': (9.8, 2.2, 3.4), 'front': 4.90, 'rear': -4.90, 'saloon': 2.60, 'dash': 4.75, 'roof': 3.40, 'axles': (1.6, -1.6), 'r': 0.42,
       'motor': True, 'top': 4.9, 'bow': (0.3, 3.40)}
TRAILER = {'part': 'tramTrailer', 'size': (9.0, 2.2, 3.2), 'front': 4.50, 'rear': -4.50, 'saloon': 2.40, 'dash': 4.35, 'roof': 3.20, 'axles': (1.5, -1.5), 'r': 0.38,
           'motor': False}
PLATFORM = 0.74      # a platform's floor over the road
HITCH = 0.15         # a coupling's pin stands this far beyond the buffer


def dash_line(c, e):
    """A platform's edge in plan at the end e (+1 the front), from the right entrance's post round the front to
    the left one's: (x, z)."""
    s, d = c['saloon'], c['dash']
    half = [(s + 0.85, 1.02), (d - 0.50, 0.92), (d - 0.10, 0.58), (d, 0.0)]
    return [(e * x, z) for x, z in half] + [(e * x, -z) for x, z in half[-2::-1]]


def standing_man(b, at, k=0.95, coat='#22252e'):
    """A man standing, facing +x, in a long uniform coat and a peaked cap, his hands forward: `at` under his feet."""
    x, y, z = at
    cloth, skin, glove = S(coat), S(dk.SKIN), S('#2a211b')
    q = math.pi / 5
    b.stack([(x, y, z, 0.15 * k, 0.19 * k), (x, y + 0.98 * k, z, 0.12 * k, 0.18 * k), (x, y + 1.40 * k, z, 0.125 * k, 0.215 * k), (x, y + 1.52 * k, z, 0.06 * k, 0.09 * k)],
            5, cloth, phase=q)
    h = y + 1.52 * k
    b.stack([(x, h, z, 0.05 * k, 0.05 * k), (x + 0.012, h + 0.10 * k, z, 0.092 * k, 0.082 * k), (x + 0.008, h + 0.215 * k, z, 0.09 * k, 0.084 * k)], 5, skin, phase=q)
    b.moved(lambda b: chauffeur_cap(b, 0.0, k), lambda p: (p[0] + x + 0.03, p[1] + h + 0.255 * k, p[2] + z))
    for s in (1, -1):
        b.tube([(x, y + 1.40 * k, z + s * 0.20 * k), (x + 0.16, y + 1.12 * k, z + s * 0.21 * k), (x + 0.36, y + 1.10 * k, z + s * 0.13)], [0.055, 0.045, 0.04], 3,
               [cloth, glove], end=glove)


def old_platform(b, c, e):
    """One end of an old tram: the platform's floor, its dash, the posts that carry the roof over it, the saloon's
    end wall with its door, the steps, the buffer."""
    s, d, motor = c['saloon'], c['dash'], c['motor']
    eave = c['roof'] - 0.55
    line = dash_line(c, e)
    floor, inner, cream = S('#4b4138'), S('#39404c'), SECOND
    at = lambda y: [(x, y, z) for x, z in line]
    b.poly([(e * s, PLATFORM, 1.02)] + at(PLATFORM) + [(e * s, PLATFORM, -1.02)], floor, (0, 1, 0))
    for z in (1.02, -1.02):
        b.poly([(e * s, PLATFORM - 0.10, z), (e * (s + 0.85), PLATFORM - 0.10, z), (e * (s + 0.85), PLATFORM, z), (e * s, PLATFORM, z)], TRUCK, (0, 0, z))
    b.sheet([at(PLATFORM - 0.10), at(1.55)], PAINT, (e, 0, 0))          # the dash, and its inside
    b.sheet([at(PLATFORM), at(1.55)], inner, (-e, 0, 0))
    b.sheet([at(eave - 0.12), at(eave)], cream, (e, 0, 0))             # the roof's edge over the platform
    if motor:
        b.sheet([at(1.55), at(eave - 0.12)], PANE, (e, 0, 0))          # the motor car's platforms are glazed in front
    for k in (0, 2, -3, -1):
        x, z = line[k]
        b.tube([(x, 1.55, z), (x, eave - 0.10, z)], 0.032, 3, cream)
    # the saloon's end: a door in the middle, a window each side
    x = e * s
    b.poly([(x, PLATFORM, -1.10), (x, PLATFORM, 1.10), (x, eave, 1.10), (x, eave, -1.10)], cream, (e, 0, 0))
    xo, head = x + e * 0.02, min(PLATFORM + 1.90, eave - 0.08)
    b.poly([(xo, PLATFORM, -0.36), (xo, PLATFORM, 0.36), (xo, head, 0.36), (xo, head, -0.36)], S('#5b4630'), (e, 0, 0))
    b.poly([(xo + e * 0.02, 1.55, -0.25), (xo + e * 0.02, 1.55, 0.25), (xo + e * 0.02, head - 0.25, 0.25), (xo + e * 0.02, head - 0.25, -0.25)], PANE, (e, 0, 0))
    for z in (0.72, -0.72):
        b.poly([(xo, 1.55, z - 0.26), (xo, 1.55, z + 0.26), (xo, eave - 0.30, z + 0.26), (xo, eave - 0.30, z - 0.26)], PANE, (e, 0, 0))
    # a step under each entrance
    xa, xb = sorted((e * (s + 0.06), e * (s + 0.80)))
    for z in (1, -1):
        b.poly([(xa, 0.40, z * 0.80), (xb, 0.40, z * 0.80), (xb, 0.40, z * 1.10), (xa, 0.40, z * 1.10)], TRUCK, (0, 1, 0))
        b.poly([(xa, 0.35, z * 1.10), (xb, 0.35, z * 1.10), (xb, 0.40, z * 1.10), (xa, 0.40, z * 1.10)], TRUCK, (0, 0, z))
    # the buffer, the guard under the platform
    xa, xb = sorted((e * (d - 0.25), e * c['front']))
    b.boxed((xa, 0.44, -0.60), (xb, 0.60, 0.60), TRUCK)
    xa, xb = sorted((e * (d - 1.00), e * (d - 0.40)))
    b.boxed((xa, 0.16, -0.68), (xb, 0.34, 0.68), S('#3a352c'))
    if motor:
        xa, xb = sorted((e * (d - 0.66), e * (d - 0.40)))
        b.boxed((xa, PLATFORM, -0.15), (xb, 1.70, 0.15), S('#2a2c31'), top=S('#8a7a4a'))      # the controller
        lamp(b, (e * (d + 0.03), 1.10, 0.0), 0.13, 0.035, towards=e, n=6, lens=LENS if e > 0 else RED)


def build_tram_old(c):
    b = B()
    s, d, top, motor = c['saloon'], c['dash'], c['roof'], c['motor']
    eave = top - 0.55
    cream = SECOND
    # the roof: a lantern down its middle, carried out over both platforms
    full = [(1.10, eave), (0.62, eave + 0.16), (0.60, top - 0.12), (0.0, top)]
    ends = [(d + 0.04, [(0.12, eave), (0.07, eave + 0.015), (0.06, eave + 0.025), (0.0, eave + 0.035)]),
            (d - 0.10, [(0.58, eave), (0.34, eave + 0.06), (0.32, eave + 0.10), (0.0, eave + 0.15)]),
            (d - 0.50, [(0.92, eave), (0.52, eave + 0.11), (0.50, eave + 0.22), (0.0, eave + 0.32)]),
            (s + 0.85, [(1.02, eave), (0.60, eave + 0.14), (0.58, top - 0.20), (0.0, top - 0.08)])]
    st = ends + [(s, full), (-s, full)] + [(-x, half) for x, half in ends[::-1]]
    other = {}
    for r in range(len(st) - 1):
        mid = 2 <= r <= len(st) - 4
        other[(r, 0)] = SNOW if mid else ROOF
        other[(r, 1)] = PANE if r == 4 else cream if mid else ROOF
        other[(r, 2)] = SNOW if mid else ROOF
    rings = skin(b, st, cells(other=other), belt=1)
    b.poly(rings[0], ROOF, (1, 0, 0))
    b.poly(rings[-1], ROOF, (-1, 0, 0))
    for e in (1, -1):
        edge = [ring[0] for ring in (rings[:5] if e > 0 else rings[:4:-1])]          # the roof's edge over the platform, on the right
        b.poly(edge + [(x, y, -z) for x, y, z in edge[::-1]], S('#d9d4c4'), (0, -1, 0))
        old_platform(b, c, e)

    def side(b):
        up = [(0.97, 0.58), (1.08, 0.84), (1.10, 1.10), (1.10, 1.55), (1.085, eave - 0.30), (1.10, eave)]       # the saloon's side: rocker, waist, windows, board
        b.sheet([[(x, y, z) for z, y in up] for x in (s, -s)], lambda r, col: (PAINT, PAINT, PAINT, PANE, cream)[col], (0, 0, 1))
        for x, w in [(s - 0.09, 0.18), (-s + 0.09, 0.18)] + [(s - 2 * s * k / 4, 0.10) for k in (1, 2, 3)]:
            b.poly([(x - w / 2, 1.55, 1.12), (x + w / 2, 1.55, 1.12), (x + w / 2, eave - 0.30, 1.105), (x - w / 2, eave - 0.30, 1.105)], cream, (0, 0, 1))
        # the truck: a frame outside the wheels, an axle box at each
        a0, a1 = c['axles']
        b.boxed((a1 - 0.62, 0.26, 0.80), (a0 + 0.62, 0.52, 0.90), TRUCK, bottom=True)
        for ax in c['axles']:
            b.poly([(ax + c['r'] * math.cos(math.pi / 4 * j), c['r'] + c['r'] * math.sin(math.pi / 4 * j), 0.79) for j in range(8)], STEEL, (0, 0, 1))
            b.poly([(ax - 0.11, c['r'] - 0.10, 0.905), (ax + 0.11, c['r'] - 0.10, 0.905), (ax + 0.11, c['r'] + 0.10, 0.905), (ax - 0.11, c['r'] + 0.10, 0.905)], S('#3a3d44'), (0, 0, 1))

    b.both(side)
    a0, a1 = c['axles']
    b.boxed((a1 + 0.2, 0.24 if motor else 0.40, -0.72), (a0 - 0.2, 0.58, 0.72), TRUCK, bottom=True)     # the motors, or the trailer's brake gear
    if motor:
        bow_collector(b, c['bow'][0], c['bow'][1], c['top'])
        standing_man(b, (d - 1.02, PLATFORM, 0.0))                                                    # the motorman at his controller
    else:
        b.tube([(d + 0.10, 0.52, 0.0), (c['front'] + 2 * HITCH, 0.52, 0.0)], 0.03, 3, TRUCK, end=TRUCK)   # the bar to the car in front
    return b.obj(c['part'], sharp=38)


def tram_old_meta(c):
    d, s = c['dash'], c['saloon']
    out = {'part': c['part'], 'size': list(c['size']), 'front': c['front'], 'rear': c['rear'], 'axles': list(c['axles']), 'gauge': 1.435, 'wheel': dict(NO_WHEELS),
           'platform': PLATFORM,
           'doors': [{'from': max(e * (s + 0.80), e * (s + 0.06)), 'to': min(e * (s + 0.80), e * (s + 0.06)), 'side': z, 'step': 0.40} for e in (1, -1) for z in (1, -1)],
           'hitch': {'front': [c['front'] + HITCH, 0.52, 0.0], 'rear': [c['rear'] - HITCH, 0.52, 0.0]},
           'lamps': {'head': [[d + 0.03, 1.10, 0.0]] if c['motor'] else [], 'tail': [[-d - 0.03, 1.10, 0.0]] if c['motor'] else []},
           'box': [[c['rear'], 0.0, -1.10], [c['front'], c['roof'], 1.10]]}
    if c['motor']:
        out['collector'] = {'at': [c['bow'][0] - 0.95, c['top'], 0.0], 'top': c['top'], 'width': 1.2}
        out['trailer'] = 'tramTrailer'
    return out


# ---- the dray horse and its sledge ----

COAT, POINTS, FEATHER, HOOF = S('#6b4630'), S('#231c18'), S('#d9d2c4'), S('#2a2420')
BLANKET, BORDER, HARNESS, CANVAS_BAG = S('#7a2a26'), S('#d8cfb4'), S('#2e2119'), S('#b3a584')
HORSE_AT = 3.45      # the horse's origin before the sledge's
HORSE_POSES = {
    'horse': {'neck': [(0.68, 1.36, 30, 0.20, 0.29), (0.86, 1.48, 28, 0.14, 0.20), (1.04, 1.56, -15, 0.11, 0.14), (1.13, 1.32, -70, 0.10, 0.12), (1.19, 1.10, -72, 0.075, 0.085)],
              'fore': (0.0, 0.0), 'hind': (0.0, 0.0), 'bag': 'muzzle'},
    'horseStepA': {'neck': [(0.68, 1.38, 40, 0.20, 0.29), (0.86, 1.56, 42, 0.14, 0.20), (1.03, 1.66, -8, 0.11, 0.14), (1.15, 1.45, -58, 0.10, 0.12), (1.27, 1.26, -58, 0.075, 0.085)],
                   'fore': (0.9, -0.8), 'hind': (-0.8, 0.9), 'bag': 'collar'},
}
HORSE_POSES['horseStepB'] = dict(HORSE_POSES['horseStepA'], fore=(-0.8, 0.9), hind=(0.9, -0.8))


def oval(cx, cy, lean, w, h, n=8):
    """A ring of n points across a body at (cx, cy): `lean` degrees is how steeply the body rises there (a neck),
    w its half width, h its half height. From the top, round by the right."""
    a = math.radians(lean)
    return [(cx - math.sin(a) * h * math.cos(t), cy + math.cos(a) * h * math.cos(t), w * math.sin(t)) for t in [2 * math.pi * j / n for j in range(n)]]


def build_horse(name):
    """A heavy draught horse in harness, a blanket over its back: standing with its nosebag on, or one half of a
    walk with the bag slung from its collar. It faces +x; the origin is the ground under its middle."""
    b = B()
    pose = HORSE_POSES[name]
    body = [(-0.96, 1.20, 0, 0.21, 0.27), (-0.68, 1.24, 0, 0.33, 0.36), (-0.24, 1.17, 0, 0.36, 0.37), (0.18, 1.17, 0, 0.35, 0.39), (0.48, 1.23, 12, 0.30, 0.38)]
    stations = body + pose['neck']
    rings = [oval(*st) for st in stations]

    def coat(r, col):
        if 1 <= r <= 3 and col not in (3, 4):
            return BLANKET
        if r in (5, 6) and col in (0, 7):
            return POINTS                     # the mane
        if r in (7, 8) and col in (0, 7):
            return FEATHER                    # a blaze down the face
        return COAT

    b.sheet(rings, coat, lambda mid: (0.0, mid.y - 1.2, mid.z), closed=True)
    b.poly(rings[0], COAT, (-1, 0, 0))
    b.poly(rings[-1], POINTS, (1, -0.5, 0))
    poll, face, muzzle = (Vector((st[0], st[1], 0.0)) for st in stations[-3:])
    along = (muzzle - face).normalized()
    # the legs: each a swing forward or back from where it stands
    for (top, knee, shin, foot, zl, thick), swings in ((((0.42, 1.04), (0.45, 0.52), (0.44, 0.17), (0.47, 0.0), 0.19, 0.14), pose['fore']),
                                                      (((-0.66, 1.12), (-0.84, 0.58), (-0.78, 0.17), (-0.75, 0.0), 0.15, 0.15), pose['hind'])):
        fore = top[0] > 0
        reach = (0.12, 0.21, 0.24) if fore else (0.17, 0.24, 0.26)
        out = 0.0 if fore else 0.04                   # the hind feet stand a little wider than the hips
        caps = {} if fore else {'start': COAT}
        for s, g in zip((1, -1), swings):
            pts = [(top[0], top[1], s * zl), (knee[0] + reach[0] * g, knee[1] + 0.03 * max(g, 0.0), s * (zl + out)),
                   (shin[0] + reach[1] * g, shin[1] + 0.02 * abs(g), s * (zl + out)), (foot[0] + reach[2] * g, foot[1], s * (zl + out))]
            b.tube(pts, [thick, 0.07, 0.078, 0.11], 5, [COAT, POINTS, FEATHER], end=HOOF, phase=0.3, **caps)
    b.tube([(-0.95, 1.40, 0.0), (-1.07, 1.10, 0.0), (-1.05, 0.58, 0.0)], [0.045, 0.085, 0.03], 4, POINTS, end=POINTS)        # the tail
    # the ears, the blinkers
    top = Vector(rings[-3][0])
    up = Vector((-along.y, along.x, 0.0))
    eye = poll.lerp(face, 0.42)
    for s in (1, -1):
        ear = [(top.x - 0.05, top.y - 0.03, s * 0.045), (top.x + 0.01, top.y - 0.04, s * 0.09), (top.x - 0.03, top.y + 0.11, s * 0.078)]
        b.poly(ear, COAT, (1, 0, 0))
        b.poly(ear, POINTS, (-1, 0, 0))
        q = [eye + along * a + up * u for a, u in ((-0.05, -0.03), (0.06, -0.03), (0.06, 0.07), (-0.05, 0.07))]
        b.poly([(p.x, p.y, s * 0.135) for p in q], HARNESS, (0, 0, s))
    # the collar round the neck's foot
    cc, lean = Vector((0.62, 1.30, 0.0)), math.radians(38)
    spine = Vector((math.cos(lean), math.sin(lean), 0.0))
    rows = []
    for p in oval(cc.x, cc.y, 38, 0.27, 0.37, 6):
        out = (Vector(p) - cc).normalized()
        rows.append([tuple(Vector(p) + out * 0.06), tuple(Vector(p) - out * 0.03 + spine * 0.055), tuple(Vector(p) - out * 0.03 - spine * 0.055)])
    b.sheet(rows + [rows[0]], HARNESS, lambda mid: mid - cc, closed=True)
    # the blanket's border, hanging under its edge; the breeching round the quarters
    for s in (1, -1):
        hem = [Vector(rings[k][3 if s > 0 else 5]) for k in (1, 2, 3, 4)]
        b.sheet([[tuple(p + Vector((0, 0.02, s * 0.012))) for p in hem], [tuple(p + Vector((0, -0.11, s * 0.03))) for p in hem]], BORDER, (0, 0, s))
    strap = [Vector(rings[1][2]), Vector(rings[0][2]), Vector(rings[0][6]), Vector(rings[1][6])]
    grow = lambda p: Vector((p.x - 0.012, p.y, p.z * 1.05))
    b.sheet([[tuple(grow(p) + Vector((0, 0.03, 0))) for p in strap], [tuple(grow(p) + Vector((0, -0.03, 0))) for p in strap]], HARNESS, (-1, 0, 0))
    # the nosebag: on its muzzle while it stands, slung from the collar while it walks
    if pose['bag'] == 'muzzle':
        a, c2 = face.lerp(muzzle, 0.55), muzzle + along * 0.12
        b.tube([tuple(a), tuple(c2)], [0.105, 0.118], 6, CANVAS_BAG, end=CANVAS_BAG)
        for s in (1, -1):
            b.poly([(a.x - 0.015, a.y, s * 0.112), (a.x + 0.02, a.y, s * 0.112), (poll.x + 0.02, poll.y + 0.05, s * 0.118), (poll.x - 0.015, poll.y + 0.05, s * 0.118)], HARNESS, (0, 0, s))
    else:
        b.tube([(0.63, 1.24, 0.37), (0.61, 0.94, 0.38)], [0.085, 0.115], 6, CANVAS_BAG, end=CANVAS_BAG)
        loop = [(0.615, 1.22, 0.31), (0.645, 1.22, 0.31), (0.645, 1.24, 0.46), (0.615, 1.24, 0.46)]
        b.poly(loop, HARNESS, (0, 1, 0))
        b.poly(loop, HARNESS, (0, -1, 0))
    return b.obj(name, sharp=50)


def horse_meta():
    return {'part': 'horse', 'steps': ['horseStepA', 'horseStepB'], 'step': 0.85, 'size': [2.5, 0.72, 1.9], 'wheel': dict(NO_WHEELS),
            'lamps': {'head': [], 'tail': []}, 'box': [[-1.15, 0.0, -0.36], [1.34, 1.91, 0.36]]}


SLEDGE = {'size': (3.56, 1.28, 1.71), 'front': 1.80, 'rear': -1.76, 'shafts': 4.20, 'floor': (-0.50, 0.47, 0.0), 'seat': (0.95, 0.66, 0.0)}


def bell(b, at, r, m):
    x, y, z = at
    ids = [b.vert((x + r * dx, y, z + r * dz)) for dx, dz in ((1, 0), (0, 1), (-1, 0), (0, -1))]
    b.cone(ids, (x, y + r, z), m, (0, 1, 0))
    b.cone(ids, (x, y - r, z), m, (0, -1, 0))


def build_sledge():
    """A long goods sledge: runners, three bunks, a floor with a board along each edge, a seat for the drayman
    (he is part of it: a cap, a leather apron, the reins in his hands), shafts to the horse's shoulders, a bell
    on each."""
    b = B()
    wood, dark = S('#8a6a48'), S('#5d4630')
    c = SLEDGE

    def side(b):
        b.tube([(-1.76, 0.05, 0.52), (1.10, 0.05, 0.52), (1.48, 0.15, 0.52), (1.70, 0.36, 0.52), (1.78, 0.58, 0.52)], 0.05, 3, dark, start=dark, end=dark, phase=math.pi / 2)
        for x in (-1.35, -0.15, 1.02):
            for facing in (1, -1):
                b.poly([(x - 0.045, 0.07, 0.52), (x + 0.045, 0.07, 0.52), (x + 0.045, 0.37, 0.52), (x - 0.045, 0.37, 0.52)], dark, (0, 0, facing))
        b.boxed((-1.70, 0.47, 0.60), (0.70, 0.70, 0.64), wood)
        b.tube([(1.60, 0.40, 0.52), (c['shafts'], 1.10, 0.41)], 0.03, 3, wood, end=wood)
        bell(b, (2.95, 0.685, 0.455), 0.05, S('#c9a23f'))

    b.both(side)
    for x in (-1.35, -0.15, 1.02):
        b.boxed((x - 0.05, 0.36, -0.62), (x + 0.05, 0.43, 0.62), dark)
    b.boxed((-1.72, 0.43, -0.62), (1.32, 0.47, 0.62), wood)
    b.boxed((0.70, 0.47, -0.46), (1.16, c['seat'][1], 0.46), dark, top=S('#6b5a44'))
    board = [(1.32, 0.47, -0.56), (1.32, 0.47, 0.56), (1.62, 0.84, 0.56), (1.62, 0.84, -0.56)]
    b.poly(board, wood, (1, 0.5, 0))
    b.poly(board, dark, (-1, -0.5, 0))
    # the drayman
    seat = c['seat']
    cloth, scarf, skin, mitt, apron = S('#3a3630'), S('#7a2e2a'), S(dk.SKIN), S('#b9ad92'), S('#6b4a2c')
    hands = (0.34, 0.31, 0.055)

    def man(b):
        arms = [((0.10, 0.30, s * 0.27), (0.26, 0.27, s * 0.10), (hands[0], hands[1], s * hands[2])) for s in (1, -1)]
        seated(b, 0.98, cloth, scarf, skin, mitt, lambda b, y, k: chauffeur_cap(b, y, k, cloth='#3d3a34'), arms, legs=False, crown=False, hair=S('#5a4e42'))
        rect = lambda x, y0, y1, w: [(x, y0, -w), (x, y0, w), (x, y1, w), (x, y1, -w)]
        lap = [rect(0.04, 0.0, 0.18, 0.22), rect(0.44, 0.02, 0.17, 0.20), rect(0.54, -0.09, 0.06, 0.19), rect(0.60, -0.19, -0.11, 0.18)]
        b.sheet(lap, apron, lambda mid: (0.2, mid.y - 0.06, mid.z), closed=True)
        b.poly(lap[-1], S('#1d1b19'), (1, -0.3, 0))
        b.poly([(0.125, 0.16, -0.13), (0.125, 0.16, 0.13), (0.14, 0.50, 0.11), (0.14, 0.50, -0.11)], apron, (1, 0, 0))

    b.moved(man, lambda p: (p[0] + seat[0], p[1] + seat[1], p[2] + seat[2]))
    # the reins: from his hands up over the horse's back to its collar
    for s in (1, -1):
        b.tube([(seat[0] + hands[0], seat[1] + hands[1], s * hands[2]), (HORSE_AT - 0.70, 1.63, s * 0.11), (HORSE_AT + 0.42, 1.70, s * 0.10)], 0.009, 3, S('#2a1f18'))
    return b.obj('sledge', sharp=40)


def build_sledge_barrels():
    """Six barrels on their sides, two abreast, roped down, snow on them. The origin is the middle of the
    sledge's floor. What the sledge's side boards hide of them is left out."""
    b = B()
    r, length = 0.33, 0.80
    dz = r * math.sin(math.pi / 3)            # they lie flat against each other
    for k, x in enumerate((0.80, 0.0, -0.80)):
        for s in (1, -1):
            barrel_down(b, (x, 0.0, s * dz), r, length, heads=(k == 0, k == 2), skip=(3, 4) if s > 0 else (1, 2), tuck=(2,) if s > 0 else (3,))
    e = 0.015
    for x in (0.80, -0.80):
        path = [(2 * dz + e, 0.0), (2 * dz + e, 1.5 * r + e), (dz, 2 * r + e), (0.0, 1.5 * r + e), (-dz, 2 * r + e), (-2 * dz - e, 1.5 * r + e), (-2 * dz - e, 0.0)]
        b.sheet([[(x + 0.02, y, z) for z, y in path], [(x - 0.02, y, z) for z, y in path]], S('#c2b08a'), lambda mid: (0.0, mid.y - 0.3, mid.z))
    return b.obj('sledgeBarrels', sharp=35)


def sledge_meta():
    c = SLEDGE
    box = [[c['rear'], 0.0, -c['size'][1] / 2], [c['front'], c['size'][2], c['size'][1] / 2]]
    return {'part': 'sledge', 'size': list(c['size']), 'front': c['front'], 'rear': c['rear'], 'shafts': c['shafts'], 'wheel': dict(NO_WHEELS),
            'runners': {'track': 1.04, 'from': 1.10, 'to': -1.76},
            'floor': {'at': list(c['floor']), 'size': [2.4, 1.2]}, 'load': 'sledgeBarrels',
            'horse': {'at': [HORSE_AT, 0.0, 0.0], 'part': 'horse', 'steps': ['horseStepA', 'horseStepB']},
            'lamps': {'head': [], 'tail': []}, 'box': box,
            'boxes': [box, [[HORSE_AT - 1.15, 0.0, -0.40], [HORSE_AT + 1.34, 1.91, 0.40]]]}


# ---- parked under a night's snow ----

def snowed(name, st, paint, glass, tyres):
    """A car under snow: a rounded heap with its sides showing. Sections of five points: the foot of the drift, its
    top, the belt, the roof's edge, the centre line."""
    b = B()
    what = cells(glass, other={k: PAINT for k in paint}, base=SNOW)
    rings = skin(b, st, what)
    b.poly(rings[0], SNOW, (1, 0, 0))
    b.poly(rings[-1], SNOW, (-1, 0, 0))

    def right(b):
        for x, z, r in tyres:
            b.poly([(x - r, 0.2, z + 0.012), (x + r, 0.2, z + 0.012), (x + 0.8 * r, 0.2 + 0.72 * r, z), (x, 0.2 + 1.08 * r, z - 0.008), (x - 0.8 * r, 0.2 + 0.72 * r, z)],
                   S('#0c0c0e'), (0, 0, 1))

    b.both(right)
    return b.obj(name, sharp=42)


def build_car_snowed():
    st = [
        (2.15, [(0.60, 0.0), (0.50, 0.30), (0.38, 0.52), (0.24, 0.60), (0.0, 0.65)]),
        (1.80, [(0.93, 0.0), (0.84, 0.44), (0.83, 0.74), (0.56, 1.0), (0.0, 1.09)]),
        (0.62, [(0.94, 0.0), (0.845, 0.22), (0.81, 1.02), (0.66, 1.12), (0.0, 1.19)]),
        (0.26, [(0.93, 0.0), (0.845, 0.26), (0.80, 1.04), (0.62, 1.47), (0.0, 1.66)]),
        (-0.85, [(0.94, 0.0), (0.845, 0.20), (0.79, 1.03), (0.60, 1.43), (0.0, 1.64)]),
        (-1.45, [(0.92, 0.0), (0.835, 0.30), (0.78, 0.92), (0.54, 1.17), (0.0, 1.32)]),
        (-2.05, [(0.84, 0.0), (0.74, 0.46), (0.66, 0.70), (0.42, 0.88), (0.0, 0.96)]),
        (-2.42, [(0.54, 0.0), (0.44, 0.24), (0.30, 0.44), (0.20, 0.50), (0.0, 0.54)]),
    ]
    paint = {(1, 1), (2, 1), (3, 1), (4, 1), (5, 1)}
    glass = {(2, 2), (3, 2)}
    return snowed('carSnowed', st, paint, glass, [(1.20, 0.85, 0.36), (-1.20, 0.85, 0.36)])


def build_car_snowed_b():
    st = [
        (2.36, [(0.54, 0.0), (0.44, 0.30), (0.30, 0.58), (0.20, 0.68), (0.0, 0.74)]),
        (2.02, [(1.0, 0.0), (0.93, 0.50), (0.92, 0.76), (0.40, 1.14), (0.0, 1.24)]),
        (0.84, [(1.03, 0.0), (0.94, 0.24), (0.80, 1.10), (0.62, 1.24), (0.0, 1.31)]),
        (0.74, [(1.03, 0.0), (0.94, 0.26), (0.80, 1.17), (0.70, 1.20), (0.0, 1.22)]),
        (0.45, [(1.03, 0.0), (0.94, 0.30), (0.80, 1.17), (0.66, 1.60), (0.0, 1.79)]),
        (-1.25, [(1.03, 0.0), (0.94, 0.22), (0.80, 1.15), (0.65, 1.58), (0.0, 1.78)]),
        (-1.95, [(1.01, 0.0), (0.93, 0.34), (0.80, 1.04), (0.56, 1.30), (0.0, 1.45)]),
        (-2.45, [(0.94, 0.0), (0.84, 0.50), (0.66, 0.80), (0.44, 1.02), (0.0, 1.10)]),
        (-2.82, [(0.58, 0.0), (0.48, 0.26), (0.32, 0.52), (0.22, 0.60), (0.0, 0.65)]),
    ]
    paint = {(1, 1), (2, 1), (3, 1), (4, 1), (5, 1), (6, 1)}
    glass = {(3, 2), (3, 3), (4, 2)}   # the screen is swept clear
    return snowed('carSnowedB', st, paint, glass, [(1.425, 0.945, 0.40), (-1.425, 0.945, 0.40)])


def heap_meta(part, of, lo, hi):
    """A car under snow: nothing turns on it, but it stands in the way."""
    return {'part': part, 'of': of, 'size': [round(hi[0] - lo[0], 3), round(hi[2] - lo[2], 3), hi[1]], 'front': hi[0], 'rear': lo[0], 'wheel': dict(NO_WHEELS),
            'lamps': {'head': [], 'tail': []}, 'box': [list(lo), list(hi)]}


def tidy(v):
    """A meta entry with its numbers rounded to a tenth of a millimetre."""
    if isinstance(v, float):
        return round(v, 4)
    if isinstance(v, dict):
        return {k: tidy(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [tidy(x) for x in v]
    return v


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


META = {}
TINTS = {  # what the code may tint the two zones with: suggestions, as the plan names them
    'cars': ['#15161a', '#22382c', '#4a1c20', '#6f747a', '#b7a98a', '#1c2742'],
    'van': ['#d8d2bf', '#2c4a3a', '#5a1f22', '#28364a'],
    'lorry': ['#2f4a3a', '#5a2a22', '#33465a', '#6a6a62'],
    'bus': {'paint': '#8a2a26', 'second': '#e9dfc2'},
    'tram': {'paint': '#86aed0', 'second': '#efe6c8'},
}


def build():
    parts = {
        **build_limo(),
        'limoWheel': build_limo_wheel(),
        'limoPlate': build_limo_plate(),
        'limoPennant': build_limo_pennant(),
        'limoRider': build_limo_rider(),
        'limoDriver': build_limo_driver(),
        'carSaloon': build_car_saloon(),
        'carRound': build_car_round(),
        'carUpright': build_car_upright(),
        'carPrewar': build_car_prewar(),
        'taxiSign': build_taxi_sign(),
        'wheelSmall': build_wheel('wheelSmall', 0.31, 0.14, 10),
        'wheelMid': build_wheel('wheelMid', 0.35, 0.16, 10),
        'van': build_van(),
        'vanPanel': build_van_panel(),
        'vanDoors': build_van_doors('vanDoors', 0.0),
        'vanDoorsOpen': build_van_doors('vanDoorsOpen', VAN_DOOR['open']),
        'lorry': build_lorry(),
        'loadCrates': build_load_crates(),
        'loadBarrels': build_load_barrels(),
        'loadSacks': build_load_sacks(),
        'wheelLorry': build_wheel('wheelLorry', 0.46, 0.22, 12, disc='#4a2a24'),
        'bus': build_bus(),
        'busSign': build_bus_sign(),
        'tramNew': build_tram_new(),
        'tramSign': build_tram_sign(),
        'tramOld': build_tram_old(OLD),
        'tramTrailer': build_tram_old(TRAILER),
        'horse': build_horse('horse'),
        'horseStepA': build_horse('horseStepA'),
        'horseStepB': build_horse('horseStepB'),
        'sledge': build_sledge(),
        'sledgeBarrels': build_sledge_barrels(),
        'carSnowed': build_car_snowed(),
        'carSnowedB': build_car_snowed_b(),
    }
    dk.bake_all(parts)
    meta = {'driveCars': {
        'limo': limo_meta(),
        'carSaloon': car_meta('carSaloon', SALOON, 'wheelSmall'),
        'carRound': car_meta('carRound', ROUND, 'wheelSmall'),
        'carUpright': car_meta('carUpright', UPRIGHT, 'wheelSmall'),
        'carPrewar': car_meta('carPrewar', PREWAR, 'wheelMid', taxiSign={'part': 'taxiSign', 'at': list(TAXI_SIGN), 'size': [0.12, 0.40, 0.14]}),
        'van': van_meta(),
        'lorry': lorry_meta(),
        'bus': bus_meta(),
        'tramNew': tram_meta(),
        'tramOld': tram_old_meta(OLD),
        'tramTrailer': tram_old_meta(TRAILER),
        'horse': horse_meta(),
        'sledge': sledge_meta(),
        'carSnowed': heap_meta('carSnowed', 'carSaloon', (-2.42, 0.0, -0.94), (2.15, 1.66, 0.94)),
        'carSnowedB': heap_meta('carSnowedB', 'carPrewar', (-2.82, 0.0, -1.03), (2.36, 1.79, 1.03)),
        'tints': TINTS,
    }}
    meta['driveCars'] = {name: (entry if name == 'limo' else tidy(entry)) for name, entry in meta['driveCars'].items()}
    META.clear()
    META.update(meta)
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


def stand(shown, parts, info, at=(0.0, 0.0, 0.0), turn=0.0, paint=None, second=None, more=()):
    """A vehicle of the traffic on its wheels, put together from its meta as the game does it."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    place = lambda p: (at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c)
    out = [dk.put(shown, parts[n], place((0, 0, 0)), turn, paint=paint, second=second) for n in [info['part'], *more]]
    w = info.get('wheel')
    for x, y, z in (w['at'] if w else []):
        out.append(dk.put(shown, parts[w['part']], place((x, y, z)), turn + (0 if z > 0 else 180)))
    return out


def scale_man():
    """A man of 1.80 for scale in the check pictures: he is not written to the file."""
    b = B()
    coat, skin, hat, cloth = S('#3b3f4a'), S(dk.SKIN), S('#2a2622'), S('#26282d')
    for s in (1, -1):
        b.tube([(0, 0.0, s * 0.10), (0, 0.85, s * 0.10)], [0.07, 0.09], 5, cloth, start=cloth)
        b.tube([(0, 1.44, s * 0.24), (0, 0.85, s * 0.27)], [0.06, 0.05], 4, coat, end=skin)
    b.stack([(0, 0.80, 0, 0.17, 0.22), (0, 1.25, 0, 0.14, 0.21), (0, 1.50, 0, 0.11, 0.20)], 6, coat, top=coat)
    b.stack([(0, 1.50, 0, 0.06, 0.06), (0, 1.60, 0, 0.095, 0.085), (0, 1.74, 0, 0.09, 0.08)], 6, skin, top=skin)
    b.stack([(0, 1.72, 0, 0.14, 0.14), (0, 1.74, 0, 0.10, 0.10), (0, 1.84, 0, 0.09, 0.09)], 6, hat, top=hat)
    return bake(b.obj('scaleMan'))


ROUND_ABOUT = (('front-q', (1, 0.28, 0.7)), ('side', (0, 0.04, 1)), ('rear-q', (-1, 0.3, 0.65)), ('top', (0.01, 1, 0.0)), ('front', (1, 0.08, 0)), ('rear', (-1, 0.12, 0)))


def check_pictures(parts, folder):
    Pic = lambda file, objs, d, **kw: dk.shot(os.path.join(folder, file), objs, d, **kw)
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, **kw)
    only = os.environ.get('DRIVE_PICS')   # to render some groups while working: limo, scale, cars, big, rail, horse, scene
    want = lambda group: not only or group in only.split(',')
    meta = META['driveCars']
    shown = []
    if want('cars'):
        for name, tint in (('carSaloon', '#22382c'), ('carRound', '#8f958f'), ('carUpright', '#4a1c20'), ('carPrewar', '#15161a')):
            car = stand(shown, parts, meta[name], paint=tint)
            if name == 'carPrewar':
                x, y, z = TAXI_SIGN
                car.append(dk.put(shown, parts['taxiSign'], (x, y, z)))
            for file, d in ROUND_ABOUT:
                Pic(f'cars-{name}-{file}.png', car, d, width=1000)
            dk.clear(shown)
        for name, tint in (('carSnowed', '#22382c'), ('carSnowedB', '#4a1c20')):
            o = dk.put(shown, parts[name], paint=tint)
            for file, d in ROUND_ABOUT[:4]:
                Pic(f'cars-{name}-{file}.png', [o], d, width=1000)
            dk.clear(shown)
        for name in ('wheelSmall', 'wheelMid', 'taxiSign'):
            o = dk.put(shown, parts[name])
            Pic(f'cars-part-{name}.png', [o], (1, 0.3, 0.75), width=500)
            Pic(f'cars-part-{name}-back.png', [o], (-1, 0.3, -0.6), width=500)
            dk.clear(shown)
    if want('big'):
        van = stand(shown, parts, meta['van'], paint='#d8d2bf', more=('vanPanel', 'vanDoors'))
        for file, d in ROUND_ABOUT:
            Pic(f'cars-van-{file}.png', van, d, width=1000)
        dk.clear(shown)
        van = stand(shown, parts, meta['van'], paint='#2c4a3a', more=('vanPanel', 'vanDoorsOpen'))
        Pic('cars-van-open-rear-q.png', van, (-1, 0.3, 0.65), width=1000)
        Pic('cars-van-open-rear.png', van, (-1, 0.15, 0.1), width=1000)
        Pic('cars-van-open-top.png', van, (0.01, 1, 0.0), width=1000)
        dk.clear(shown)
        for k, load in enumerate((None, 'loadCrates', 'loadBarrels', 'loadSacks')):
            lorry = stand(shown, parts, meta['lorry'], paint=TINTS['lorry'][k])
            if load:
                lorry.append(dk.put(shown, parts[load], tuple(meta['lorry']['bed']['at'])))
            for file, d in (ROUND_ABOUT if not load else ROUND_ABOUT[:4]):
                Pic(f"cars-lorry{'-' + load if load else ''}-{file}.png", lorry, d, width=1000)
            dk.clear(shown)
        bus = stand(shown, parts, meta['bus'], paint=TINTS['bus']['paint'], second=TINTS['bus']['second'], more=('busSign',))
        for file, d in ROUND_ABOUT + (('left-q', (0.8, 0.3, -1)),):
            Pic(f'cars-bus-{file}.png', bus, d, width=1200)
        dk.clear(shown)
        for name in ('wheelLorry', 'vanDoors', 'vanDoorsOpen', 'vanPanel', 'busSign', 'loadCrates', 'loadBarrels', 'loadSacks'):
            o = dk.put(shown, parts[name])
            Pic(f'cars-part-{name}.png', [o], (1, 0.4, 0.75), width=600)
            Pic(f'cars-part-{name}-back.png', [o], (-1, 0.4, -0.6), width=600)
            dk.clear(shown)
        # behind them, where the game's camera sits
        stand(shown, parts, meta['van'], (9.5, 0, 0.0), 0, paint='#d8d2bf', more=('vanPanel', 'vanDoors'))
        lorry = stand(shown, parts, meta['lorry'], (20.0, 0, 0.2), 0, paint='#2f4a3a')
        dk.put(shown, parts['loadBarrels'], (20.0 + meta['lorry']['bed']['at'][0], meta['lorry']['bed']['at'][1], 0.2))
        stand(shown, parts, meta['bus'], (16.0, 0, -3.6), 180, paint=TINTS['bus']['paint'], second=TINTS['bus']['second'], more=('busSign',))
        stand(shown, parts, meta['van'], (7.0, 0, 3.6), 0, paint='#2c4a3a', more=('vanPanel', 'vanDoorsOpen'))
        dk.put(shown, scale_man(), (4.2, 0, 3.0), 90)
        dk.ground(shown)
        View('cars-big-chase.png', (-3.2, 1.35, 0.0), (20.0, 0.9, 0.0), show=shown)
        View('cars-big-near.png', (3.5, 1.35, -0.4), (12.0, 1.0, 0.4), fov=50, show=shown)
        View('cars-big-oncoming.png', (4.0, 1.35, -1.2), (16.0, 1.3, -3.6), fov=46, show=shown)
        View('cars-big-kerb.png', (0.5, 1.5, 0.8), (7.5, 0.9, 3.6), fov=50, show=shown)
        dk.clear(shown)
    if want('rail'):
        blue, cream = TINTS['tram']['paint'], TINTS['tram']['second']
        more_round = ROUND_ABOUT + (('left-q', (0.8, 0.3, -1)), ('low', (1, 0.05, 0.9)))
        tram = stand(shown, parts, meta['tramNew'], paint=blue, second=cream, more=('tramSign',))
        for file, d in more_round:
            Pic(f'cars-tramNew-{file}.png', tram, d, width=1500)
        dk.clear(shown)
        for name in ('tramOld', 'tramTrailer'):
            tram = stand(shown, parts, meta[name], paint=blue, second=cream)
            for file, d in more_round:
                Pic(f'cars-{name}-{file}.png', tram, d, width=1300)
            dk.clear(shown)
        # the old tram with its trailer coupled
        old, tr = meta['tramOld'], meta['tramTrailer']
        gap = old['hitch']['rear'][0] - tr['hitch']['front'][0]
        pair = stand(shown, parts, old, paint=blue, second=cream) + stand(shown, parts, tr, (gap, 0, 0), paint=blue, second=cream)
        Pic('cars-tramOld-pair-side.png', pair, (0, 0.04, 1), width=1800)
        Pic('cars-tramOld-pair-q.png', pair, (1, 0.3, 0.8), width=1500)
        dk.clear(shown)
        # in the street, from the car: the streamlined one ahead, to pass on its right
        stand(shown, parts, meta['tramNew'], (14.0, 0, -2.6), 0, paint=blue, second=cream, more=('tramSign',))
        dk.put(shown, scale_man(), (9.0, 0, 1.6), 90)
        dk.ground(shown)
        View('cars-rail-chase.png', (-3.2, 1.35, 0.0), (20.0, 1.2, -1.5), show=shown)
        View('cars-rail-beside.png', (4.0, 1.35, 0.0), (12.0, 1.4, -2.6), show=shown)
        View('cars-rail-doors.png', (16.0, 1.5, 3.5), (15.0, 1.3, -2.6), fov=50, show=shown)
        dk.clear(shown)
        # the old one and its trailer ahead
        stand(shown, parts, old, (20.0, 0, -2.6), 0, paint=blue, second=cream)
        stand(shown, parts, tr, (20.0 + gap, 0, -2.6), 0, paint=blue, second=cream)
        dk.ground(shown)
        View('cars-rail-old-chase.png', (-3.2, 1.35, 0.0), (14.0, 1.4, -2.0), show=shown)
        View('cars-rail-old-pass.png', (21.0, 1.35, 0.3), (23.6, 1.6, -2.4), fov=55, show=shown)
        dk.clear(shown)
        # and coming the other way
        stand(shown, parts, old, (26.0, 0, -3.0), 180, paint=blue, second=cream)
        stand(shown, parts, tr, (26.0 - gap, 0, -3.0), 180, paint=blue, second=cream)
        dk.ground(shown)
        View('cars-rail-old-oncoming.png', (-3.2, 1.35, 0.0), (22.0, 1.5, -3.0), show=shown)
        View('cars-rail-old-oncoming-near.png', (10.0, 1.35, 0.0), (21.5, 1.6, -3.0), fov=50, show=shown)
        dk.clear(shown)
    if want('horse'):
        for name in ('horse', 'horseStepA', 'horseStepB'):
            o = dk.put(shown, parts[name])
            for file, d in ROUND_ABOUT:
                Pic(f'cars-{name}-{file}.png', [o], d, width=900)
            dk.clear(shown)
        sl = meta['sledge']
        for tag, horse, load in (('', 'horseStepA', True), ('-standing', 'horse', False)):
            rig = [dk.put(shown, parts['sledge']), dk.put(shown, parts[horse], tuple(sl['horse']['at']))]
            if load:
                rig.append(dk.put(shown, parts['sledgeBarrels'], tuple(sl['floor']['at'])))
            for file, d in ROUND_ABOUT:
                Pic(f'cars-sledge{tag}-{file}.png', rig, d, width=1300)
            dk.clear(shown)
        for name in ('sledge', 'sledgeBarrels'):
            o = dk.put(shown, parts[name])
            Pic(f'cars-part-{name}.png', [o], (1, 0.4, 0.75), width=1000)
            Pic(f'cars-part-{name}-back.png', [o], (-1, 0.4, -0.6), width=1000)
            dk.clear(shown)
        # in the lane ahead of the car, and one waiting at the kerb
        for x, z, horse in ((8.0, 0.3, 'horseStepA'), (9.0, 3.6, 'horse')):
            dk.put(shown, parts['sledge'], (x, 0, z))
            dk.put(shown, parts[horse], (x + sl['horse']['at'][0], 0, z))
            dk.put(shown, parts['sledgeBarrels'], (x + sl['floor']['at'][0], sl['floor']['at'][1], z))
        dk.put(shown, scale_man(), (6.5, 0, 2.2), 90)
        dk.ground(shown)
        View('cars-sledge-chase.png', (-3.2, 1.35, 0.0), (12.0, 0.9, 0.3), show=shown)
        View('cars-sledge-near.png', (4.0, 1.35, -1.0), (10.0, 0.9, 0.3), fov=50, show=shown)
        View('cars-sledge-pass.png', (13.5, 1.35, -2.2), (10.5, 1.0, 0.3), fov=50, show=shown)
        dk.clear(shown)
    if want('scale'):
        # the court's car beside a small saloon and a man
        objs = stand_limo(shown, parts) + stand(shown, parts, meta['carSaloon'], (0.4, 0, 2.7), 0, paint='#22382c') + [dk.put(shown, scale_man(), (0.6, 0, 1.35), 90)]
        Pic('cars-limo-scale-q.png', objs, (1, 0.3, 0.9), width=1500)
        Pic('cars-limo-scale-front.png', objs, (1, 0.08, 0), width=1300)
        Pic('cars-limo-scale-top.png', objs, (0.01, 1, 0), width=1300)
        dk.clear(shown)
    if want('scene'):
        # a street of traffic from where the game's camera sits
        stand(shown, parts, meta['carSaloon'], (9.0, 0, 0.0), 0, paint='#22382c')
        stand(shown, parts, meta['carRound'], (17.0, 0, 0.2), 0, paint='#b7a98a')
        stand(shown, parts, meta['carPrewar'], (27.0, 0, -0.1), 0, paint='#15161a', more=())
        stand(shown, parts, meta['carUpright'], (12.0, 0, -3.4), 180, paint='#4a1c20')
        stand(shown, parts, meta['carPrewar'], (24.0, 0, -3.5), 180, paint='#1c2742')
        dk.put(shown, parts['carSnowed'], (6.0, 0, 3.3), 0, paint='#6f747a')
        dk.put(shown, parts['carSnowedB'], (13.0, 0, 3.4), 0, paint='#4a1c20')
        dk.ground(shown)
        View('cars-traffic-chase.png', (-3.2, 1.35, 0.0), (20.0, 0.9, 0.0), show=shown)
        View('cars-traffic-near.png', (3.0, 1.35, -1.2), (12.0, 0.8, 0.3), fov=40, show=shown)
        View('cars-traffic-oncoming.png', (4.0, 1.35, -1.6), (14.0, 0.8, -3.4), fov=40, show=shown)
        View('cars-traffic-kerb.png', (2.0, 1.5, 0.6), (9.0, 0.7, 3.4), fov=46, show=shown)
        dk.clear(shown)
    if not want('limo'):
        return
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
