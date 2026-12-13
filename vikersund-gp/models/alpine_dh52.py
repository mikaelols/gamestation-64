# The men's downhill at Norefjell, Oslo 1952 (vikersund-gp/DOWNHILL.md, section 9): what stands on and beside the
# course, for mods/alpine-world.js. The same rules as the other alpine files (SLALOM.md 7.1): metres, +x down the
# hill, +y up, +z to the right; a part's origin is where the code puts it down; colour is in the corners
# (vgpm.shade); texture coordinates only on the two cloths the game waves or paints.
#
#   dhPole52, dhBanner52      a control gate's flag: two rigid wooden poles and the cloth between them
#   strawBale52, strawStack52 a straw bale, and six of them stacked three, two, one with snow on top
#   snowFence52               3 m of wooden snow fence, leaning back
#   firBranch52               a fir branch laid on the snow to mark the piste's edge above the trees
#   rock52a, rock52b          outcrops of dark rock with snow on their top faces
#   birch52                   a bare dwarf mountain birch
#   finishBanner52, finishCloth52   the finish: two poles with ties, and the cloth strip the game paints
#   timerTable52              a table, a bench and two seated timekeepers
#
# Everything is drawn many times over or far away, so every part is small: BUDGET is the most triangles each may
# have, and the build prints every part against it.

import math
import os
import bpy
from mathutils import Vector
import vgpm
import alpine_venue as venue
from vgpm import Builder, Kit, shade

BUDGET = {'dhPole52': 24, 'dhBanner52': 40, 'strawBale52': 60, 'strawStack52': 220, 'snowFence52': 180, 'firBranch52': 30,
          'rock52a': 120, 'rock52b': 160, 'birch52': 90, 'finishBanner52': 80, 'finishCloth52': 32, 'timerTable52': 320}

S = lambda colour: shade('solid', colour)
SNOW = venue.SNOW
POLE_WOOD = '#d9cba6'

# the control gate's flag (meta.dh52.gate)
POLE_H = 2.6
POLE_DEEP = 0.25  # how far the pole goes into the snow
BANNER = (1.0, 0.7)  # the cloth: across, down
BANNER_TOP = 2.5
BELLY = 0.05  # how far the cloth's middle hangs down the hill of its edges

# a straw bale: along (x), across (z), high
BALE = (0.9, 0.45, 0.35)

# the snow fence
FENCE = (3.0, 1.2)
FENCE_LEAN = 8.0  # degrees, the top towards +z

# the finish (meta.dh52.finish)
FINISH_HALF = 4.5  # the poles stand at z = -4.5 and +4.5
FINISH_POLE = 3.9
FINISH_CLOTH = (8.4, 0.7)  # across, high
FINISH_AT = 3.2  # the height of the cloth's middle at the poles
FINISH_SAG = 0.14  # how far the cloth's middle hangs under its ends


def wob(k, seed=0.0, amount=1.0):
    """A number between -amount and amount that looks like chance and is the same every time."""
    v = math.sin(12.9898 * (k + 1) + 78.233 * seed + 0.5) * 43758.5453
    return (2 * (v - math.floor(v)) - 1) * amount


def rod(b, pts, radii, n, mats, start=None, end=None, ref=(0, 0, 1), phase=0.0):
    """A tube with n sides through points. `mats`: one material for each piece, or one for all. start, end: caps."""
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


# ---------- the control gate ----------

def build_pole():
    """A rigid wooden pole, 2.6 m, 4 cm thick, not quite straight. Its foot is 0.25 m under the snow."""
    b = Builder()
    wood, dark = S(POLE_WOOD), S('#c3b28a')
    venue.stack(b, [(0.0, -POLE_DEEP, 0.0, 0.021, 0.021), (0.012, 1.25, -0.008, 0.02, 0.02), (0.0, POLE_H, 0.0, 0.017, 0.017)], 5,
                [dark, wood], top=wood)
    return b.to_object('dhPole52', sharp=50, fix_normals=False)


def build_banner():
    """The cloth between two poles 1 m apart, 5 x 4 squares. Its origin is on the snow midway between the poles'
    feet; it faces up the hill, and its middle hangs a little down the hill of its edges."""
    b = Builder()
    w, h = BANNER
    nu, nv = 5, 4
    rows = []
    for j in range(nv + 1):
        v = j / nv
        row = []
        for i in range(nu + 1):
            u = i / nu
            belly = BELLY * math.sin(math.pi * u) * (0.55 + 0.45 * math.sin(math.pi * v))
            row.append((belly, BANNER_TOP - h * v - 0.02 * math.sin(math.pi * u) * v, -w / 2 + w * u))
        rows.append(row)
    fold = shade('paint', '#dedede')  # the hem
    b.grid(rows, lambda r, c: fold if r == nv - 1 else shade('paint'), closed=False)
    obj = b.to_object('dhBanner52', sharp=60, fix_normals=False)
    lo = BANNER_TOP - h - 0.02
    vgpm.set_uv(obj, lambda p, n: (p[2] / w + 0.5, (p[1] - lo) / (BANNER_TOP - lo)))
    return obj


# ---------- straw ----------

STRAW = ('#cfae58', '#c29f4a', '#b89544')
STRAW_END = '#a8853a'


def bale_section(x, grow=0.0, corner=0.07, chamfer_low=True):
    """A bale's outline at x: a rectangle with its corners cut, anticlockwise seen from +x, from the bottom."""
    _, w, h = BALE
    z = w / 2 + grow
    c = corner
    pts = [(-z + c, 0.0), (z - c, 0.0), (z, c), (z, h - c), (z - c, h + grow), (-z + c, h + grow), (-z, h - c), (-z, c)] if chamfer_low else \
          [(-z, 0.0), (z, 0.0), (z, h - c), (z - c, h + grow), (-z + c, h + grow), (-z, h - c)]
    return [(x, y, zz) for zz, y in pts]


def put_bale(b, at=(0.0, 0.0, 0.0), yaw=0.0, k=0, full=True):
    """One bale along x with its foot's middle at `at`. `full`: all four long corners cut and the ends rough (the
    single bale); else the cheaper one of the stack."""
    half = BALE[0] / 2
    place = lambda q: tuple(a + c for a, c in zip(vgpm.rotated(q, 'y', yaw), at))
    tone = lambda c: S(STRAW[(c + k) % 3])
    rows = [[place(q) for q in bale_section(x, chamfer_low=full)] for x in (-half, half)]
    ids = b.grid(rows, lambda r, c: tone(c), closed=True)
    end = S(STRAW_END)
    if full:  # rough ends: the straw stands out unevenly
        b.fan(ids[0], place((-half - 0.03, BALE[2] * 0.55, 0.02)), end, flip=True)
        b.fan(ids[1], place((half + 0.025, BALE[2] * 0.45, -0.03)), end)
    else:
        b.cap(ids[0], end)
        b.cap(ids[1], end, flip=True)


def twine(b, x, at=(0.0, 0.0, 0.0), low=True):
    """A turn of twine round a bale at x: a narrow band just outside the straw, over the sides and the top."""
    mat = S('#5f4d2c')
    a = bale_section(x - 0.011, grow=0.004, chamfer_low=low)
    c = bale_section(x + 0.011, grow=0.004, chamfer_low=low)
    order = [1, 2, 3, 4, 5, 6, 7, 0] if low else [1, 2, 3, 4, 5, 0]  # from the bottom up one side, over, down the other
    for i, j in zip(order, order[1:]):
        q = [a[i], c[i], c[j], a[j]]
        b.face([b.vert(tuple(p[n] + at[n] for n in range(3))) for p in q], mat)


def build_bale():
    b = Builder()
    put_bale(b)
    for x in (-0.22, 0.22):
        twine(b, x)
    return b.to_object('strawBale52', sharp=35, fix_normals=False)


def snow_cap(b, x0, x1, y, z0, z1, thick, k):
    """A lump of snow lying on a flat top: a low mound with sloping sides, no underside."""
    snow, shadow = S(SNOW), S('#d9e2ee')
    inset = 0.07
    base = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    top = [(x0 + inset, y + thick * (1 + wob(k, 1, 0.25)), z0 + inset), (x1 - inset, y + thick * (1 + wob(k, 2, 0.25)), z0 + inset),
           (x1 - inset, y + thick * (1 + wob(k, 3, 0.25)), z1 - inset), (x0 + inset, y + thick * (1 + wob(k, 4, 0.25)), z1 - inset)]
    ids = b.grid([base, top], shadow, closed=True)
    b.cap(ids[1], snow, flip=True)


def build_stack():
    """Six bales, three, two, one, 2.7 m long. Each lies a little askew, as bales thrown up by hand do."""
    b = Builder()
    L, W, H = BALE
    places = [(-L, 0, 0.0, 2.0), (0.0, 0, 0.015, -1.5), (L, 0, -0.01, 1.0), (-L / 2, 1, 0.02, -2.5), (L / 2, 1, -0.02, 2.0), (0.0, 2, 0.005, -1.0)]
    for k, (x, level, z, yaw) in enumerate(places):
        put_bale(b, (x, level * H, z), yaw, k, full=False)
    twine(b, -0.22, (0.0, 2 * H, 0.005), low=False)
    twine(b, 0.22, (0.0, 2 * H, 0.005), low=False)
    z = W / 2 - 0.02
    snow_cap(b, -L / 2 + 0.03, L / 2 - 0.03, 3 * H, -z, z, 0.07, 0)
    for s in (-1, 1):
        x0, x1 = sorted((s * (L / 2 + 0.04), s * (L - 0.02)))
        snow_cap(b, x0, x1, 2 * H, -z, z, 0.055, 2 + s)
        x0, x1 = sorted((s * (L + 0.04), s * (1.5 * L - 0.02)))
        snow_cap(b, x0, x1, H, -z, z, 0.05, 5 + s)
    return b.to_object('strawStack52', sharp=35, fix_normals=False)


# ---------- the snow fence ----------

def build_fence():
    """Upright slats on two rails between two posts, 3 m long, leaning 8 degrees back (its top towards +z): the
    course is on its -z side, and the slats are on that side of the rails."""
    b = Builder()
    L, H = FENCE
    lean = lambda q: vgpm.rotated(q, 'x', FENCE_LEAN)
    tones = ('#8f7355', '#7f6448', '#9a7e60', '#74593f')
    n = 22
    pitch = L / n
    for k in range(n):
        z0 = -L / 2 + k * pitch + 0.022
        z1 = z0 + pitch - 0.044
        top = H - 0.02 - 0.05 * abs(wob(k, 7))
        foot = -0.05
        mat = S(tones[(k * 3 + k // 4) % 4])
        # a slat is its two faces, 14 mm apart; its thin edges are left out
        front = [(z0, foot, -0.034), (z0, top, -0.034), (z1, top, -0.034), (z1, foot, -0.034)]
        b.face([b.vert(lean((x, y, z))) for x, y, z in front], mat)
        b.face([b.vert(lean((x, y, z + 0.014))) for x, y, z in front[::-1]], mat)
    rail = S('#6a5038')
    for y in (0.3, 0.92):  # the rails: four long faces, the ends are behind the posts' slats
        rows = [[lean((x, y + dy, dz)) for dy, dz in ((-0.035, -0.02), (0.035, -0.02), (0.035, 0.02), (-0.035, 0.02))] for x in (-L / 2, L / 2)]
        b.grid(rows, rail, closed=True)
    post = S('#5c4430')
    for x in (-L / 2 + 0.35, L / 2 - 0.35):
        venue.stack(b, [lean((x, -0.3, 0.06)) + (0.045, 0.045), lean((x, H + 0.06, 0.06)) + (0.04, 0.04)], 4, post, phase=math.pi / 4, top=post)
        # a prop behind each post, down to the snow
        rod(b, [lean((x, 0.95, 0.09)), (x, -0.1, 0.62)], [0.028, 0.028], 3, post, ref=(1, 0, 0))
    return b.to_object('snowFence52', sharp=35, fix_normals=False)


# ---------- the fir branch ----------

def up_face(b, pts, mat):
    """A flat face that looks up, whichever way round its corners were given."""
    pts = [Vector(q) for q in pts]
    turn = sum((p.z - q.z) * (p.x + q.x) for p, q in zip(pts, pts[1:] + pts[:1]))  # the y of its normal
    ids = [b.vert(tuple(q)) for q in pts]
    b.face(ids if turn > 0 else ids[::-1], mat)


def build_branch():
    """A fir branch laid flat on the snow, 0.8 m, its cut end at x = -0.4 and its tip at +0.4. It is seen from above
    only: every face looks up."""
    b = Builder()
    stem = S('#4a3423')
    greens = (S('#1c4530'), S('#235239'), S('#17392a'))
    # the stem: a low ridge
    for s in (-1, 1):
        up_face(b, [(-0.4, 0.004, s * 0.016), (-0.4, 0.022, 0.0), (0.3, 0.024, 0.0), (0.3, 0.012, s * 0.006)], stem)

    def twig(x, side, length, angle, lift, mat):
        """A flat spray of needles from the stem at x, out to one side and forward, its tip lifted off the snow."""
        a = math.radians(angle)
        root = Vector((x, 0.02, 0.0))
        along = Vector((length * math.cos(a), lift, side * length * math.sin(a)))
        across = Vector((-math.sin(a), 0.0, side * math.cos(a))) * 0.2 * length
        mid = root + along * 0.5 + Vector((0.0, -lift * 0.3, 0.0))
        up_face(b, [root, mid - across, root + along, mid + across], mat)

    for k, (x, length) in enumerate([(-0.3, 0.34), (-0.12, 0.3), (0.05, 0.24)]):
        for side in (-1, 1):
            twig(x + 0.035 * side, side, length * (1 + wob(k, side, 0.1)), 52 + wob(k, 5 + side, 6), 0.05 + wob(k, 3 + side, 0.02), greens[(k + (side > 0)) % 3])
    up_face(b, [(0.2, 0.024, 0.0), (0.3, 0.02, -0.06), (0.4, 0.04, 0.0), (0.3, 0.02, 0.06)], greens[1])  # the tip
    # a second, shorter layer on top, between the others
    for k, (x, length) in enumerate([(-0.2, 0.19), (-0.02, 0.16), (0.13, 0.12)]):
        for side in (-1, 1):
            twig(x, side, length, 28, 0.085, greens[(2 - k) % 3])
    return b.to_object('firBranch52', sharp=30, merge=0, fix_normals=False)


# ---------- rock ----------

def lump(b, at, radius, levels, n, seed, skew=(0.0, 0.0), squash=1.0):
    """A lump of rock round `at`: rings of n corners at `levels` (height, share of the radius), each corner pushed
    in or out, closed with a point on top. A face that looks up carries snow, the rest dark rock."""
    ax, ay, az = at
    rows = []
    for j, (y, share) in enumerate(levels):
        t = j / (len(levels) - 1)
        row = []
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * (j % 2)) / n + 0.3 * seed
            r = radius * share * (1 + wob(k * 7 + j, seed, 0.17))
            row.append((ax + skew[0] * t + r * math.cos(a), ay + y + (0.0 if j == 0 else radius * wob(k + 11 * j, seed + 3, 0.06)),
                        az + skew[1] * t + r * math.sin(a) * squash))
        rows.append(row)
    top_y, top_share = levels[-1]
    peak = (ax + skew[0] * 1.1 + radius * 0.08, ay + top_y + radius * 0.1, az + skew[1] * 1.1)
    rock = (S('#3b3d42'), S('#48494d'), S('#2f3136'), S('#54534f'))
    snow = (S(SNOW), S('#e3eaf3'))

    def mat(pts, k, low=False):
        p0, p1, p2 = (Vector(q) for q in pts[:3])  # round the lump, then up: the normal points in
        nrm = (p1 - p0).cross(p2 - p0)
        if nrm.length > 0:
            nrm.normalize()
        return snow[k % 2] if -nrm.y > 0.5 and not low else rock[(k * 5 + int(abs(wob(k, seed)) * 4)) % 4]

    ids = [[b.vert(q) for q in row] for row in rows]
    for r in range(len(rows) - 1):
        for c in range(n):
            c2 = (c + 1) % n
            quad = (ids[r][c], ids[r + 1][c], ids[r + 1][c2], ids[r][c2])
            b.face(quad, mat([rows[r][c], rows[r][c2], rows[r + 1][c2]], r * n + c, low=r == 0))
    p = b.vert(peak)
    for c in range(n):
        c2 = (c + 1) % n
        b.face((ids[-1][c2], ids[-1][c], p), mat([rows[-1][c], rows[-1][c2], peak], c))


def build_rock_a():
    """An outcrop 2.5 m across and 1.1 m high, with a smaller block against it."""
    b = Builder()
    lump(b, (0.0, 0.0, 0.0), 1.2, [(-0.3, 1.0), (0.22, 0.97), (0.62, 0.8), (0.9, 0.5)], 9, 1.0, skew=(0.25, -0.1), squash=0.85)
    lump(b, (-0.75, 0.0, 0.8), 0.52, [(-0.25, 1.0), (0.2, 0.92), (0.42, 0.5)], 6, 2.0, skew=(-0.05, 0.05))
    return b.to_object('rock52a', sharp=22, fix_normals=False)


def build_rock_b():
    """An outcrop 4 m across and 1.7 m high: a long back with a step, and a block at its foot."""
    b = Builder()
    lump(b, (0.0, 0.0, 0.0), 1.95, [(-0.4, 1.0), (0.3, 0.98), (0.85, 0.86), (1.25, 0.62), (1.5, 0.3)], 10, 4.0, skew=(-0.45, 0.2), squash=0.72)
    lump(b, (1.25, 0.0, -0.75), 0.75, [(-0.3, 1.0), (0.28, 0.9), (0.6, 0.5)], 7, 5.0, skew=(0.1, -0.05))
    return b.to_object('rock52b', sharp=22, fix_normals=False)


# ---------- the dwarf birch ----------

def build_birch():
    """A bare mountain birch, 2 m: a short crooked trunk that soon divides, wind-bent towards +x."""
    b = Builder()
    bark, grey, twig = S('#c9c3b6'), S('#8d857b'), S('#4b3a36')
    trunk = [(0.0, -0.2, 0.0), (0.1, 0.3, 0.06), (-0.04, 0.68, -0.05), (0.16, 1.05, 0.03)]
    rod(b, trunk, [0.075, 0.062, 0.05, 0.036], 3, [grey, bark, bark])
    limbs = [
        ([(0.1, 0.3, 0.06), (0.32, 0.72, 0.5), (0.66, 1.3, 0.62)], [0.042, 0.03, 0.009]),
        ([(-0.04, 0.68, -0.05), (0.1, 1.12, -0.5), (0.52, 1.62, -0.7)], [0.038, 0.026, 0.008]),
        ([(0.16, 1.05, 0.03), (0.3, 1.52, 0.12), (0.72, 2.0, -0.02)], [0.036, 0.024, 0.008]),
    ]
    for pts, radii in limbs:
        rod(b, pts, radii, 3, [bark, twig], ref=(1, 0, 0))
    twigs = [((0.32, 0.72, 0.5), (0.18, 1.25, 0.9)), ((0.1, 1.12, -0.5), (-0.2, 1.55, -0.72)), ((0.3, 1.52, 0.12), (0.22, 1.92, 0.48)),
             ((-0.04, 0.68, -0.05), (-0.42, 1.2, 0.14)), ((0.5, 1.02, 0.56), (0.98, 1.36, 0.4))]
    for a, c in twigs:
        rod(b, [a, c], [0.018, 0.005], 3, twig, ref=(1, 0, 0))
    return b.to_object('birch52', sharp=50, fix_normals=False)


# ---------- the finish ----------

def finish_sag(z):
    half = FINISH_CLOTH[0] / 2
    return FINISH_SAG * (1 - (z / half) ** 2)


def build_finish_banner():
    """Two wooden poles 9 m apart with the ties that hold the cloth. The origin is on the snow midway between
    their feet; the cloth (finishCloth52) has the same origin."""
    b = Builder()
    wood, dark, cord = S(POLE_WOOD), S('#bfae86'), S('#c9b88c')
    w, h = FINISH_CLOTH
    for s in (-1, 1):
        z = s * FINISH_HALF
        venue.stack(b, [(0.0, -0.4, z, 0.05, 0.05), (0.02 * s, 1.9, z + 0.015, 0.045, 0.045), (0.0, FINISH_POLE, z, 0.036, 0.036)], 5,
                    [dark, wood], top=wood)
        for y_cloth, y_pole in ((FINISH_AT + h / 2, FINISH_AT + h / 2 + 0.16), (FINISH_AT - h / 2, FINISH_AT - h / 2 - 0.1)):
            rod(b, [(0.0, y_cloth, s * w / 2), (0.0, y_pole, z)], [0.012, 0.012], 3, cord, ref=(1, 0, 0))
    return b.to_object('finishBanner52', sharp=50, fix_normals=False)


def build_finish_cloth():
    """The cloth strip, 8.4 x 0.7 m, hanging a little in the middle. Two-sided, the sides 3 cm apart, and both read
    the right way round: u runs from the left to the right of whoever looks at that side, v is 1 at the top."""
    b = Builder()
    w, h = FINISH_CLOTH
    cols = 8
    zs = [-w / 2 + w * k / cols for k in range(cols + 1)]
    mat = shade('paint')
    for side in (-1, 1):
        x = side * 0.015
        order = zs if side > 0 else zs[::-1]
        rows = [[(x, FINISH_AT + dy - finish_sag(z), z) for z in order] for dy in (h / 2, -h / 2)]
        b.grid(rows, mat, closed=False, flip=True)
    obj = b.to_object('finishCloth52', sharp=30, merge=0, fix_normals=False)

    def uv(p, n):
        u = (p[2] + w / 2) / w
        return (u if n[0] < 0 else 1 - u, (p[1] + finish_sag(p[2]) - (FINISH_AT - h / 2)) / h)

    vgpm.set_uv(obj, uv)
    return obj


# ---------- the timekeepers ----------

COAT = shade('paint', '#e6e6e6')
COAT_DARK = shade('paint', '#c4c4c4')
HAT = shade('second', '#f0f0f0')
SKIN = '#e2b294'
TABLE_TOP = 0.74
SEAT = 0.45
BENCH_X = -0.62


def open_box(b, lo, hi, mat, bottom=False, top=True):
    """A box without the faces nobody sees."""
    x0, y0, z0 = lo
    x1, y1, z1 = hi
    ring = lambda y: [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    ids = b.grid([ring(y0), ring(y1)], mat, closed=True)
    if top:
        b.cap(ids[1], mat, flip=True)
    if bottom:
        b.cap(ids[0], mat)


def timekeeper(b, z, hat, right, left, lean=10.0):
    """A man seated on the bench at z, facing +x, in a long coat. `hat(b, at, r)` puts something on his head;
    `right`, `left`: the elbow and the hand of each arm, from the shoulder (z outwards)."""
    q6 = math.pi / 6
    trousers, boot, mitten, skin = S('#2b2a2e'), S('#241d18'), S('#3a2c20'), S(SKIN)
    hip = Vector((BENCH_X + 0.02, SEAT + 0.1, z))
    tilt = lambda p: Vector(vgpm.rotated(p, 'z', -lean, about=tuple(hip)))  # the body leans forward from the seat
    # the coat's body, from the seat to the shoulders
    levels = [(hip.x + 0.03, SEAT - 0.01, 0.17, 0.215), (hip.x, SEAT + 0.3, 0.135, 0.19), (hip.x, SEAT + 0.56, 0.115, 0.205)]
    rows = []
    for cx, y, rx, rz in levels:
        rows.append([tuple(tilt((cx + rx * math.cos(2 * math.pi * k / 6 + q6), y, z + rz * math.sin(2 * math.pi * k / 6 + q6)))) for k in range(6)])
    ids = b.grid(rows, lambda r, c: COAT_DARK if r == 0 else COAT, closed=True)
    b.cap(ids[-1], COAT, flip=True)
    # the coat over the thighs, and the legs down to the snow
    lap = lambda x, y0, y1, w: [(x, y0, z - w), (x, y0, z + w), (x, y1, z + w), (x, y1, z - w)]
    ids = b.grid([lap(hip.x + 0.06, SEAT, SEAT + 0.2, 0.2), lap(-0.14, SEAT + 0.01, SEAT + 0.17, 0.18)], COAT_DARK, closed=True)
    b.cap(ids[1], COAT_DARK, flip=True)
    for s in (-1, 1):
        rod(b, [(-0.2, SEAT + 0.06, z + s * 0.1), (-0.13, -0.06, z + s * 0.11)], [0.075, 0.07], 3, trousers, ref=(0, 0, 1), phase=math.pi)
    # the head
    neck = tilt((hip.x, SEAT + 0.56, z))
    r = 0.1
    head = []
    for y, k in ((-0.02, 0.74), (0.2, 1.0)):
        head.append([tuple(neck + Vector((0.018 + r * k * math.cos(2 * math.pi * j / 6 + q6), y, r * 0.95 * k * math.sin(2 * math.pi * j / 6 + q6)))) for j in range(6)])
    b.grid(head, skin, closed=True)
    hat(b, tuple(neck + Vector((0.018, 0.2, 0.0))), r)
    # the arms
    for s, (elbow, hand) in zip((1, -1), (right, left)):
        sh = tilt((hip.x, SEAT + 0.5, z + s * 0.19))
        e = sh + Vector((elbow[0], elbow[1], s * elbow[2]))
        w = sh + Vector((hand[0], hand[1], s * hand[2]))
        tip = w + (w - e).normalized() * 0.09
        rod(b, [sh, e, w, tip], [0.062, 0.052, 0.045, 0.047], 3, [COAT, COAT, mitten], end=mitten, ref=(0, 0, 1), phase=math.pi / 3)


def felt_hat(b, at, r):
    """A felt hat: a brim all round and a crown."""
    x, y, z = at
    ring = lambda yy, rx, rz: [(x + rx * math.cos(2 * math.pi * j / 6 + math.pi / 6), yy, z + rz * math.sin(2 * math.pi * j / 6 + math.pi / 6)) for j in range(6)]
    for flip in (False, True):
        b.cap([b.vert(q) for q in ring(y + (0.004 if flip else 0.0), r * 1.5, r * 1.45)], HAT, flip=flip)
    ids = b.grid([ring(y, r * 1.02, r), ring(y + 0.12, r * 0.84, r * 0.8)], HAT, closed=True)
    b.cap(ids[-1], HAT, flip=True)


def wool_cap(b, at, r):
    """A knitted cap pulled down over the ears."""
    x, y, z = at
    ring = lambda yy, rr: [(x + rr * math.cos(2 * math.pi * j / 6 + math.pi / 6), yy, z + rr * 0.97 * math.sin(2 * math.pi * j / 6 + math.pi / 6)) for j in range(6)]
    ids = b.grid([ring(y - 0.05, r * 1.07), ring(y + 0.06, r * 0.9)], HAT, closed=True)
    b.fan(ids[-1], (x - 0.01, y + 0.13, z), HAT)


def build_timer_table():
    """A small table with a bench behind it and two timekeepers on the bench, facing +x over the table. The origin
    is on the snow under the middle of the table."""
    b = Builder()
    wood, leg = S('#9a7350'), S('#6f5138')
    open_box(b, (-0.3, TABLE_TOP - 0.035, -0.8), (0.3, TABLE_TOP, 0.8), wood, bottom=True)
    for x in (-0.24, 0.24):
        for z in (-0.72, 0.72):
            venue.stack(b, [(x * 1.12, -0.1, z, 0.03, 0.03), (x, TABLE_TOP - 0.035, z, 0.03, 0.03)], 3, leg, phase=math.pi / 2)
    # the bench: a plank on two trestles
    open_box(b, (BENCH_X - 0.14, SEAT - 0.04, -0.85), (BENCH_X + 0.14, SEAT, 0.85), wood, bottom=True)
    for z in (-0.68, 0.68):
        open_box(b, (BENCH_X - 0.11, -0.1, z - 0.03), (BENCH_X + 0.11, SEAT - 0.04, z + 0.03), leg, top=False)
    # on the table: the list, and the clock in its box
    y = TABLE_TOP + 0.003
    b.face([b.vert(q) for q in [(-0.2, y, 0.22), (-0.2, y, 0.5), (0.02, y, 0.52), (0.02, y, 0.24)]], S('#ece6d2'))
    open_box(b, (-0.02, TABLE_TOP, -0.2), (0.12, TABLE_TOP + 0.11, 0.0), S('#3a2b20'))
    # one writes, his left hand on the list; the other holds a stopwatch up in front of him
    timekeeper(b, 0.4, felt_hat, right=((0.1, -0.24, 0.06), (0.34, -0.26, -0.06)), left=((0.12, -0.25, 0.05), (0.36, -0.27, -0.1)), lean=14.0)
    timekeeper(b, -0.4, wool_cap, right=((0.14, -0.26, 0.05), (0.36, -0.27, -0.08)), left=((0.16, -0.24, 0.04), (0.34, -0.06, -0.1)), lean=7.0)
    return b.to_object('timerTable52', sharp=40, fix_normals=False)


def build():
    parts = {
        'dhPole52': build_pole(),
        'dhBanner52': build_banner(),
        'strawBale52': build_bale(),
        'strawStack52': build_stack(),
        'snowFence52': build_fence(),
        'firBranch52': build_branch(),
        'rock52a': build_rock_a(),
        'rock52b': build_rock_b(),
        'birch52': build_birch(),
        'finishBanner52': build_finish_banner(),
        'finishCloth52': build_finish_cloth(),
        'timerTable52': build_timer_table(),
    }
    meta = {'dh52': {
        'gate': {'height': POLE_H, 'apart': BANNER[0], 'top': BANNER_TOP, 'cloth': list(BANNER)},
        'bale': list(BALE),
        'fence': {'length': FENCE[0], 'height': FENCE[1], 'lean': FENCE_LEAN},
        'finish': {'half': FINISH_HALF, 'pole': FINISH_POLE, 'at': FINISH_AT, 'cloth': list(FINISH_CLOTH), 'sag': FINISH_SAG},
    }}
    return parts, meta


# ---------- check pictures ----------

def check_pictures(parts, folder):
    import alpine_body as ab
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        P(f'dh52-part-{name}.png', [parts[name]], (1, 0.35, 0.7), width=900)
        P(f'dh52-part-{name}-back.png', [parts[name]], (-1, 0.3, -0.6), width=900)
    P('dh52-part-firBranch52-top.png', [parts['firBranch52']], (0.01, 1, 0.01), width=900)
    P('dh52-part-snowFence52-end.png', [parts['snowFence52']], (1, 0.05, 0), width=600)
    P('dh52-part-snowFence52-course.png', [parts['snowFence52']], (0.2, 0.15, -1), width=1200)
    P('dh52-part-timerTable52-front.png', [parts['timerTable52']], (1, 0.15, 0.1), width=1000)
    P('dh52-part-timerTable52-side.png', [parts['timerTable52']], (0, 0.05, 1), width=1000)
    P('dh52-part-timerTable52-top.png', [parts['timerTable52']], (0.2, 1, 0.1), width=1000)
    P('dh52-part-rock52a-top.png', [parts['rock52a']], (0.1, 1, 0.1), width=900)
    P('dh52-part-rock52b-top.png', [parts['rock52b']], (0.1, 1, 0.1), width=900)
    P('dh52-part-rock52b-side.png', [parts['rock52b']], (0, 0.1, 1), width=900)
    P('dh52-part-strawStack52-side.png', [parts['strawStack52']], (0.1, 0.15, 1), width=1200)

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

    # a control gate: two flags 10 m apart, each two poles and a cloth
    for z in (-5.0, 5.0):
        put('dhPole52', (0, 0, z - 0.5))
        put('dhPole52', (0, 0, z + 0.5))
        put('dhBanner52', (0, 0, z))
    P('dh52-gate.png', shown, (-1, 0.12, 0.25), width=1600)
    one = shown[:3]
    P('dh52-gate-flag.png', one, (-1, 0.1, 0.3), width=800, show=shown)
    P('dh52-gate-flag-side.png', one, (0, 0.05, 1), width=600, show=shown)
    P('dh52-gate-flag-below.png', one, (1, 0.1, 0.3), width=800, show=shown)
    clear()
    # the outside of a forest bend: stacks and single bales, a fence beyond
    for k in range(3):
        put('strawStack52', (2.9 * k, 0, 0), 4 * (k - 1))
        put('snowFence52', (3.05 * k, 0, 1.6))
    put('strawBale52', (-2.2, 0, 0.1), 20)
    put('strawBale52', (-3.3, 0, -0.1), -8)
    P('dh52-bend.png', shown, (0.5, 0.25, -1), width=1800)
    P('dh52-bend-behind.png', shown, (-0.6, 0.35, 1), width=1800)
    clear()
    # above the trees: rock, birches, branches along the edge
    put('rock52b', (0, 0, 4.5), 20)
    put('rock52a', (5.5, 0, 3.6), 140)
    put('birch52', (3.2, 0, 2.6), 0)
    put('birch52', (8.0, 0, 3.0), 150)
    for k in range(4):
        put('firBranch52', (-1 + 3 * k, 0, 0.0), 15 * (k - 1.5))
    P('dh52-mountain.png', shown, (0.4, 0.3, -1), width=1800)
    P('dh52-mountain-top.png', shown, (0.05, 1, -0.2), width=1800)
    clear()
    # the finish
    put('finishBanner52', (0, 0, 0))
    put('finishCloth52', (0, 0, 0))
    put('timerTable52', (1.5, 0, 6.2), 90)
    for k in range(2):
        put('snowFence52', (-2.5 + 3.05 * k, 0, -5.6), 180)
    P('dh52-finish.png', shown, (-1, 0.15, 0.3), width=1800)
    P('dh52-finish-below.png', shown, (1, 0.2, -0.4), width=1800)
    clear()

    crouch_pictures(folder)


def crouch_pictures(folder):
    """The skier of 1952 in the downhill's crouch (ab.CROUCH52): bent at the waist, knees together, the arms
    forward or out to the sides. Nothing may open at the hips, the waist or the shoulders."""
    import alpine_body as ab
    import alpine_1952 as o52
    import alpine_gear
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    base, _ = ab.build()
    p52, _ = o52.build()
    made = list(base.values()) + list(p52.values())
    for o in made:
        o.hide_render = True
    dressed = dict(base, hips=p52['hips52'], head=p52['head52'], lens=p52['lens52'], chest=p52['chest52'], bib=p52['bib52'],
                   thigh=p52['thigh52'], shin=p52['shin52'], boot=p52['boot52'])
    kit = {'skiSL': p52['ski52'], 'skiGS': p52['ski52'], 'pole': p52['pole52']}
    for name, p in ab.CROUCH52.items():
        shown = ab.pose(dressed, kit, p, guards=False, stand=o52.STAND52)
        figure = [o for o in shown if not o.name.startswith(('pose-ski', 'pose-pole'))]
        for file, d in (('side', (0.05, 0.05, 1)), ('left', (0.2, 0.15, -1)), ('front', (1, 0.15, 0.2)), ('q', (1, 0.5, 0.9)),
                        ('back', (-1, 0.35, -0.4)), ('behind', (-1, 0.1, 0.25)), ('top', (0.2, 1, 0.1)), ('below', (0.6, -0.5, 0.8))):
            P(f'dh52-{name}-{file}.png', figure, d, width=1000, margin=1.2, show=shown)
        # close on the joints: hips and waist from the side and from behind, the shoulders from above and in front
        pelvis = Vector(p['pelvis'])
        vgpm.render(os.path.join(folder, f'dh52-{name}-hips-side.png'), tuple(pelvis + Vector((0.08, 0.05, 0))), (0, 0.05, 1), 0.9, (1000, 1000), figure)
        vgpm.render(os.path.join(folder, f'dh52-{name}-hips-behind.png'), tuple(pelvis + Vector((0.05, 0.05, 0))), (-1, 0.25, 0.35), 0.9, (1000, 1000), figure)
        vgpm.render(os.path.join(folder, f'dh52-{name}-hips-under.png'), tuple(pelvis + Vector((0.1, 0.0, 0))), (0.5, -0.6, 0.7), 0.9, (1000, 1000), figure)
        chest = pelvis + Vector((0.35, 0.3, 0))
        vgpm.render(os.path.join(folder, f'dh52-{name}-shoulders-top.png'), tuple(chest), (0.1, 1, 0.3), 1.2, (1100, 1000), figure)
        vgpm.render(os.path.join(folder, f'dh52-{name}-shoulders-front.png'), tuple(chest), (1, 0.3, 0.5), 1.2, (1100, 1000), figure)
        vgpm.render(os.path.join(folder, f'dh52-{name}-shoulders-back.png'), tuple(chest), (-0.6, 0.8, -0.6), 1.2, (1100, 1000), figure)
        for o in shown:
            bpy.data.objects.remove(o)
    for o in made:
        bpy.data.objects.remove(o)
