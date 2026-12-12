# What stands on and beside an alpine course at Lillehammer 1994 (vikersund-gp/SLALOM.md, section 7.5), for
# mods/alpine-world.js: the start house, the finish, nets and fences, a TV tower, people and trees.
#
# Metres, +x down the hill, +y up, +z to the right. A part's origin is where the code puts it down: mostly its foot
# on the snow. People, trees, nets and fences are drawn many times over, so they are small.
#
# Colour is in the corners (vgpm.shade): nearly everything is `solid`. A spectator's jacket is `paint` and his
# trousers `second`, so the code can dress a crowd in many colours; the padded fence is `paint`.
# Four parts are pictures the code paints, and carry texture coordinates: startBoard, finishBanner, scoreFace and
# netPanel. Each is a part of its own, so no other face needs a place in the picture.

import math
import os
import bpy
import vgpm
from vgpm import Builder, Kit, shade

BUDGET = {'startHouse': 1200, 'startBoard': 4, 'startWand': 40, 'startClock': 60, 'finishPost': 80, 'finishBanner': 16,
          'scoreboard': 200, 'scoreFace': 4, 'netPost': 16, 'netPanel': 4, 'padFence': 24, 'tvTower': 500,
          'spectator': 120, 'spectatorCheer': 130, 'official': 150, 'spruce': 90, 'spruceSmall': 60, 'flagPole': 24}

S = lambda colour: shade('solid', colour)
SNOW = '#f1f4f8'
TIMBER = ('#8d6040', '#7d5437')
BEAM = '#5c3d26'
STEEL = '#8b949e'
DARK = '#24272d'
RED = '#b8232f'

# the start house
HUT_BACK = -2.9
HUT_HALF = 1.6
WALL_H = 1.9
RIDGE = 2.45
BOARD = (1.9, 2.16, 0.85)  # the name board over the opening: from, to (heights), half its width
# the scoreboard
SCORE = (2.0, 5.0, 2.0)  # from, to (heights), half its width
# the finish banner
BANNER = (12.0, 1.2)


def stack(b, levels, n, mats, phase=0.0, top=None, bottom=None):
    """An upright tube through levels (cx, y, cz, rx, rz), from low to high. `mats`: one material for each step."""
    rows = []
    for cx, y, cz, rx, rz in levels:
        rows.append([(cx + rx * math.cos(2 * math.pi * k / n + phase), y, cz + rz * math.sin(2 * math.pi * k / n + phase)) for k in range(n)])
    ids = b.grid(rows, (lambda r, c: mats[r]) if isinstance(mats, (list, tuple)) else mats, closed=True)
    if top is not None:
        b.cap(ids[-1], top, flip=True)
    if bottom is not None:
        b.cap(ids[0], bottom)
    return ids


def prism(b, outline, x0, x1, mat):
    """A shape in the (z, y) plane, drawn anticlockwise as seen from +x, pushed out from x0 to x1."""
    rows = [[(x, y, z) for z, y in outline] for x in (x0, x1)]
    ids = b.grid(rows, mat, closed=True, flip=True)
    b.cap(ids[0], mat, flip=True)
    b.cap(ids[1], mat)


def sheet(name, corners, uv, mat=None, both=False):
    """A flat picture: four corners (anticlockwise as seen from the side it faces), and uv(point, normal)."""
    b = Builder()
    ids = [b.vert(p) for p in corners]
    mat = mat or S('#ffffff')
    b.face(ids, mat)
    if both:
        b.face([b.vert(p) for p in corners[::-1]], mat)
    obj = b.to_object(name, sharp=30, merge=0, fix_normals=False)
    vgpm.set_uv(obj, uv)
    return obj


def strip(name, z0, z1, y0, y1, x, cols, facing, uv, both=True, gap=0.0):
    """An upright sheet across the hill, in `cols` pieces, facing -x or +x (or both)."""
    b = Builder()
    mat = S('#ffffff')
    zs = [z0 + (z1 - z0) * k / cols for k in range(cols + 1)]
    sides = (-1, 1) if both else (facing,)
    for side in sides:
        # the two sides stand `gap` apart, so each is in front of the other from its own side however it is drawn
        rows = [[(x + side * gap / 2, y, z) for z in (zs if side > 0 else zs[::-1])] for y in (y1, y0)]
        b.grid(rows, mat, closed=False, flip=True)
    obj = b.to_object(name, sharp=30, merge=0, fix_normals=False)
    vgpm.set_uv(obj, uv)
    return obj


# ---------- start ----------

def build_start_house():
    kit = Kit()
    back, half = HUT_BACK, HUT_HALF
    # a deck to stand on, and a bank of packed snow under it so the hut can stand on a slope
    kit.box((back - 0.3, -0.9, -half - 0.35), (0.25, -0.06, half + 0.35), S(SNOW))
    kit.box((back, -0.06, -half), (0.0, 0.0, half), S('#9a7350'))
    # the ramp out of the gate
    b = Builder()
    prism(b, [(-1.1, -0.9), (1.1, -0.9), (1.1, 0.0), (-1.1, 0.0)], 0.0, 0.05, S(SNOW))
    ramp = b.to_object('ramp', sharp=30)
    kit.add(ramp)
    r = Builder()
    rows = [[(0.0, 0.0, -1.1), (0.0, 0.0, 1.1)], [(0.85, -0.24, -1.1), (0.85, -0.24, 1.1)], [(0.85, -0.9, -1.1), (0.85, -0.9, 1.1)]]
    r.grid(rows, S(SNOW), closed=False, flip=True)
    for z, flip in ((-1.1, False), (1.1, True)):
        tri = [r.vert((0.0, 0.0, z)), r.vert((0.85, -0.24, z)), r.vert((0.85, -0.9, z)), r.vert((0.0, -0.9, z))]
        r.face(tri[::-1] if flip else tri, S(SNOW))
    kit.add(r.to_object('ramp-top', sharp=30))
    # corner posts
    for x in (back, 0.0):
        for z in (-half, half):
            kit.box((x - 0.08, 0.0, z - 0.08), (x + 0.08, WALL_H, z + 0.08), S(BEAM))
    # log walls: both sides, and the back with a door in it
    logs = 8
    h = WALL_H / logs
    for k in range(logs):
        colour = S(TIMBER[k % 2])
        y0, y1 = k * h, (k + 1) * h - 0.012
        t = 0.06 + 0.008 * (k % 2)
        for z in (-half, half):
            kit.box((back, y0, z - t), (0.0, y1, z + t), colour)
        if k < logs - 1:
            kit.box((back - t, y0, -half), (back + t, y1, -0.55), colour)
            kit.box((back - t, y0, 0.55), (back + t, y1, half), colour)
        else:
            kit.box((back - t, y0, -half), (back + t, y1, half), colour)
    # the beam over the opening, and the gables
    kit.box((-0.07, WALL_H - 0.16, -half), (0.07, WALL_H, half), S(BEAM))
    g = Builder()
    for x in (back, 0.0):
        prism(g, [(-half, WALL_H), (half, WALL_H), (0.0, RIDGE)], x - 0.05, x + 0.05, S(TIMBER[0]))
    kit.add(g.to_object('gables', sharp=30))
    # the roof and the snow on it
    eave, over = half + 0.3, 0.3
    drop = (RIDGE - WALL_H) / half * 0.3
    roof = Builder()
    prism(roof, [(-eave, WALL_H - drop), (0.0, RIDGE), (eave, WALL_H - drop), (eave, WALL_H - drop + 0.07), (0.0, RIDGE + 0.07), (-eave, WALL_H - drop + 0.07)][::-1],
          back - over, over, S(BEAM))
    kit.add(roof.to_object('roof', sharp=30))
    snow = Builder()
    e = eave - 0.04
    prism(snow, [(-e, WALL_H - drop + 0.07), (0.0, RIDGE + 0.07), (e, WALL_H - drop + 0.07), (e, WALL_H - drop + 0.2), (0.0, RIDGE + 0.2), (-e, WALL_H - drop + 0.2)][::-1],
          back - over + 0.04, over - 0.04, S(SNOW))
    kit.add(snow.to_object('roof-snow', sharp=30))
    # a rail each side of the ramp
    for z in (-1.35, 1.35):
        kit.box((0.78, -0.5, z - 0.04), (0.86, 0.7, z + 0.04), S(BEAM))
        kit.bar((0.0, 1.0, z), (0.84, 0.72, z), 0.035, S(RED), n=6)
        kit.bar((0.0, 0.55, z), (0.84, 0.28, z), 0.025, S(RED), n=4, caps=False)
    # a bench along one wall, and the timing box with its cable
    kit.box((back + 0.3, 0.42, half - 0.5), (-0.9, 0.48, half - 0.1), S(TIMBER[1]))
    for x in (back + 0.4, -1.0):
        kit.box((x - 0.04, 0.0, half - 0.45), (x + 0.04, 0.42, half - 0.15), S(BEAM))
    kit.box((-0.5, 0.0, -half + 0.12), (-0.2, 0.5, -half + 0.4), S('#d8dce2'))
    return kit.done('startHouse', sharp=30)


def build_start_board():
    lo, hi, half = BOARD
    # over the opening, facing down the hill
    return sheet('startBoard', [(0.075, lo, half), (0.075, lo, -half), (0.075, hi, -half), (0.075, hi, half)],
                 lambda p, n: ((half - p[2]) / (2 * half), (p[1] - lo) / (hi - lo)))


def build_wand():
    kit = Kit()
    kit.box((-0.03, -0.4, -0.03), (0.03, 0.05, 0.03), S(DARK))
    kit.bar((0, 0, 0), (0, 0, 0.75), 0.011, S('#f2c230'), n=6)
    return kit.done('startWand', sharp=40)


def build_clock():
    kit = Kit()
    kit.box((-0.03, 0.0, -0.03), (0.03, 0.9, 0.03), S(STEEL))
    kit.box((-0.07, 0.9, -0.15), (0.07, 1.2, 0.15), S(DARK))
    for k, colour in enumerate(('#d42a2a', '#d42a2a', '#2fbf4a')):
        z = -0.09 + 0.09 * k
        kit.box((-0.078, 1.02, z - 0.03), (-0.07, 1.08, z + 0.03), S(colour))  # the lights face the racer
    return kit.done('startClock', sharp=40)


# ---------- finish ----------

def build_finish_post():
    kit = Kit()
    b = Builder()
    stack(b, [(0, 0, 0, 0.045, 0.045), (0, 2.5, 0, 0.04, 0.04)], 8, S(RED), top=S(RED))
    kit.built(b, sharp=50, fix_normals=False)
    kit.box((-0.14, 0.0, -0.14), (0.14, 0.05, 0.14), S(DARK))
    kit.box((-0.07, 0.42, -0.2), (0.07, 0.58, -0.04), S(DARK))  # the photo cell, looking across the line
    kit.box((-0.03, 0.47, -0.215), (0.03, 0.53, -0.2), S('#7fb2d9'))
    kit.box((-0.1, 2.5, -0.1), (0.1, 2.56, 0.1), S(SNOW))
    return kit.done('finishPost')


def build_finish_banner():
    w, h = BANNER
    # both sides read the right way round
    return strip('finishBanner', -w / 2, w / 2, 0.0, h, 0.0, 4, -1,
                 lambda p, n: ((p[2] + w / 2) / w if n[0] < 0 else (w / 2 - p[2]) / w, p[1] / h), gap=0.03)


def build_scoreboard():
    lo, hi, half = SCORE
    kit = Kit()
    kit.box((-0.12, lo, -half), (0.14, hi, half), S(DARK))
    f = 0.1
    for y0, y1, z0, z1 in ((lo, lo + f, -half, half), (hi - f, hi, -half, half), (lo + f, hi - f, -half, -half + f), (lo + f, hi - f, half - f, half)):
        kit.box((-0.16, y0, z0), (-0.12, y1, z1), S(STEEL))
    for z in (-half + 0.5, half - 0.5):
        kit.box((-0.08, -0.4, z - 0.08), (0.08, lo, z + 0.08), S(STEEL))
        kit.box((-0.5, -0.02, z - 0.1), (0.5, 0.08, z + 0.1), S(DARK))
        kit.bar((0.45, 0.05, z), (0.08, 1.3, z), 0.03, S(STEEL), n=4, caps=False)
    kit.bar((0, 0.4, -half + 0.5), (0, lo - 0.1, half - 0.5), 0.03, S(STEEL), n=4, caps=False)
    kit.bar((0, 0.4, half - 0.5), (0, lo - 0.1, -half + 0.5), 0.03, S(STEEL), n=4, caps=False)
    kit.box((-0.2, hi, -half - 0.05), (0.2, hi + 0.08, half + 0.05), S(SNOW))
    return kit.done('scoreboard', sharp=30)


def build_score_face():
    lo, hi, half = SCORE
    f = 0.1
    lo, hi, half = lo + f, hi - f, half - f
    x = -0.125
    return sheet('scoreFace', [(x, lo, -half), (x, lo, half), (x, hi, half), (x, hi, -half)],
                 lambda p, n: ((p[2] + half) / (2 * half), (p[1] - lo) / (hi - lo)))


# ---------- along the course ----------

def build_net_post():
    b = Builder()
    stack(b, [(0, 0, 0, 0.025, 0.025), (0, 1.6, 0, 0.02, 0.02)], 6, S(RED), top=S(RED))
    return b.to_object('netPost', sharp=50, fix_normals=False)


def build_net_panel():
    # the mesh repeats along the net: u is metres / 2, v from the snow (0) to the top (1)
    return sheet('netPanel', [(0, 0, 0), (2.0, 0, 0), (2.0, 1.3, 0), (0, 1.3, 0)], lambda p, n: (p[0] / 2.0, p[1] / 1.3), both=True)


def build_pad_fence():
    b = Builder()
    t = 0.15
    paint, fold = shade('paint'), shade('paint', '#cfcfcf')
    outline = [(-t, 0.0), (t, 0.0), (t, 0.98), (t * 0.55, 1.1), (-t * 0.55, 1.1), (-t, 0.98)]
    rows = [[(x, y, z) for z, y in outline] for x in (-1.0, 1.0)]
    ids = b.grid(rows, lambda r, c: fold if c in (2, 4) else paint, closed=True, flip=True)
    b.cap(ids[0], fold, flip=True)
    b.cap(ids[1], fold)
    return b.to_object('padFence', sharp=30, fix_normals=False)


def person(b, m, at=(0.0, 0.0, 0.0), arms='down', hood=False, coat=False):
    """A standing person of few faces, 1.75 tall, facing +x. `m`: jacket, trousers, boots, mitten, skin, hat.
    `coat`: the jacket is a long coat, and the hat has a brim."""
    ox, oy, oz = at
    L = lambda rows: [(ox + cx, oy + y, oz + cz, rx, rz) for cx, y, cz, rx, rz in rows]
    for s in (-1, 1):
        stack(b, L([(0.03, 0.0, s * 0.10, 0.17, 0.075), (0.0, 0.13, s * 0.10, 0.095, 0.08), (0.0, 0.86, s * 0.095, 0.115, 0.115)]), 4,
              [m['boots'], m['trousers']], phase=math.pi / 4)
    hem = (0, 0.46, 0, 0.19, 0.25) if coat else (0, 0.78, 0, 0.15, 0.215)
    stack(b, L([hem, (0, 1.14, 0, 0.14, 0.2), (0, 1.42, 0, 0.125, 0.225)]), 6, [m['jacket'], m['jacket']],
          phase=math.pi / 6, top=m['jacket'])
    hat = m['jacket'] if hood else m['hat']
    stack(b, L([(0.01, 1.42, 0, 0.085, 0.08), (0.015, 1.6, 0, 0.105, 0.1), (0.0, 1.75, 0, 0.075, 0.075)]), 6,
          [m['skin'], hat] if not hood else [hat, hat], phase=math.pi / 6, top=hat)
    if coat:
        b.cap(stack(b, L([(0.015, 1.62, 0, 0.17, 0.165)]), 6, hat, phase=math.pi / 6)[0], hat, flip=True)
        b.cap(stack(b, L([(0.015, 1.618, 0, 0.17, 0.165)]), 6, hat, phase=math.pi / 6)[0], hat)
    if hood:  # only the face shows
        x = ox + 0.015 + 0.105 * math.cos(math.pi / 6) + 0.002
        ids = [b.vert((x - 0.012, oy + 1.46, oz - 0.04)), b.vert((x - 0.012, oy + 1.46, oz + 0.04)), b.vert((x, oy + 1.59, oz + 0.05)), b.vert((x, oy + 1.59, oz - 0.05))]
        b.face(ids, m['skin'])
    for s in (-1, 1):
        if arms == 'down':
            rows = [(0.03, 0.80, s * 0.285, 0.05, 0.05), (0.02, 0.91, s * 0.28, 0.05, 0.05), (0.0, 1.40, s * 0.245, 0.065, 0.065)]
            mats = [m['mitten'], m['jacket']]
        else:
            rows = [(0.0, 1.34, s * 0.235, 0.065, 0.065), (0.04, 1.83, s * 0.33, 0.05, 0.05), (0.05, 1.95, s * 0.345, 0.05, 0.05)]
            mats = [m['jacket'], m['mitten']]
        stack(b, L(rows), 3, mats, phase=0.0 if s > 0 else math.pi, top=mats[1], bottom=mats[0])


def build_spectator(name, arms):
    b = Builder()
    m = dict(jacket=shade('paint'), trousers=shade('second', '#b8b8b8'), boots=S('#2a2420'), mitten=S('#2b2e35'), skin=S('#e2b294'), hat=S('#e9e4d8'))
    person(b, m, arms=arms)
    return b.to_object(name, sharp=40, fix_normals=False)


def build_official():
    b = Builder()
    m = dict(jacket=S('#1f3a6b'), trousers=S('#22252b'), boots=S('#2a2420'), mitten=S('#15171b'), skin=S('#e2b294'), hat=S('#b8232f'))
    person(b, m)
    # a bib front and back, and a clipboard in the right hand
    x = 0.14 * math.cos(math.pi / 6) + 0.006
    for side in (1, -1):
        ids = [b.vert((side * x, 0.96, -0.1)), b.vert((side * x, 0.96, 0.1)), b.vert((side * (x - 0.012), 1.36, 0.1)), b.vert((side * (x - 0.012), 1.36, -0.1))]
        b.face(ids if side > 0 else ids[::-1], S('#f2c230'))
    kit = Kit()
    kit.built(b, sharp=40, fix_normals=False)
    kit.box((-0.06, 0.6, 0.325), (0.17, 0.9, 0.34), S('#d9cfb8'))
    return kit.done('official')


def build_tv_tower():
    kit = Kit()
    steel, dark = S(STEEL), S(DARK)
    h = 3.2
    for x in (-1, 1):
        for z in (-1, 1):
            kit.bar((x, -0.9, z), (x, h + 1.05, z), 0.035, steel, n=4, caps=False)  # down into the snow: it stands on a slope
    for y in (0.5, 1.85, h - 0.08):
        for a, c in (((-1, y, -1), (1, y, -1)), ((1, y, -1), (1, y, 1)), ((1, y, 1), (-1, y, 1)), ((-1, y, 1), (-1, y, -1))):
            kit.bar(a, c, 0.028, steel, n=4, caps=False)
    for y0, y1 in ((0.5, 1.85), (1.85, h - 0.08)):
        for a, c in (((-1, y0, -1), (1, y1, -1)), ((1, y0, 1), (-1, y1, 1)), ((1, y0, -1), (1, y1, 1)), ((-1, y0, 1), (-1, y1, -1))):
            kit.bar(a, c, 0.022, steel, n=4, caps=False)
    kit.box((-1.08, h - 0.05, -1.08), (1.08, h + 0.02, 1.08), S('#a9824f'))
    for y in (h + 0.55, h + 1.05):
        for a, c in (((-1, y, -1), (1, y, -1)), ((1, y, -1), (1, y, 1)), ((1, y, 1), (-1, y, 1)), ((-1, y, 1), (-1, y, -1))):
            kit.bar(a, c, 0.025, steel, n=4, caps=False)
    # the camera on its tripod, looking up the hill, and the operator behind it
    top = (-0.45, h + 1.3, 0.1)
    for foot in ((-0.8, h, 0.1), (-0.25, h, -0.3), (-0.25, h, 0.5)):
        kit.bar(foot, top, 0.02, dark, n=4, caps=False)
    kit.box((-0.75, h + 1.3, -0.04), (-0.2, h + 1.56, 0.24), S('#3a3f47'))
    kit.bar((-0.75, h + 1.43, 0.1), (-1.0, h + 1.43, 0.1), 0.09, dark, n=6, radius_b=0.11)
    b = Builder()
    m = dict(jacket=S('#2c5f8a'), trousers=S('#22252b'), boots=S('#2a2420'), mitten=S('#15171b'), skin=S('#e2b294'), hat=S('#2c5f8a'))
    person(b, m, at=(0.25, h + 0.02, 0.1), hood=True)
    man = b.to_object('operator', sharp=40, fix_normals=False)
    vgpm.transform(man, lambda p: vgpm.rotated(p, 'y', 180, about=(0.25, 0, 0.1)))
    kit.add(man)
    return kit.done('tvTower', sharp=40)


def build_spruce(name, tiers, trunk, sides, top_sides=None):
    """Tiers of drooping boughs: (height of the lower edge, its radius, how tall the tier is). The snow lies on the
    upper side of every tier; the tips of the boughs stay green."""
    b = Builder()
    green, deep, white, bark = S('#1f4a35'), S('#183b2b'), S('#eef2f7'), S('#4b3524')
    stack(b, [(0, -0.3, 0, trunk, trunk), (0, tiers[0][0] + 0.6, 0, trunk * 0.8, trunk * 0.8)], 4 if sides > 6 else 3, bark)
    for i, (y, r, tall) in enumerate(tiers):
        n = top_sides if (top_sides and i == len(tiers) - 1) else sides
        phase = 0.7 * i
        wob = lambda k: 1 + 0.09 * math.sin(2.4 * k + 1.3 * i)
        lower = [(r * wob(k) * math.cos(2 * math.pi * k / n + phase), y - 0.05 * r * math.cos(3 * k + i), r * wob(k) * math.sin(2 * math.pi * k / n + phase)) for k in range(n)]
        f = 0.74
        upper = [(p[0] * f, y + tall * (1 - f) * 0.9, p[2] * f) for p in lower]
        ids = b.grid([lower, upper], green if i % 2 == 0 else deep, closed=True)
        b.fan(ids[1], (0, y + tall, 0), white)
    return b.to_object(name, sharp=35, fix_normals=False)


def build_flag_pole():
    b = Builder()
    stack(b, [(0, 0, 0, 0.045, 0.045), (0, 6.0, 0, 0.028, 0.028)], 6, S('#e6e9ee'))
    ring = stack(b, [(0, 6.0, 0, 0.05, 0.05)], 4, S('#d9b441'))[0]
    b.fan(ring, (0, 6.09, 0), S('#d9b441'))
    b.fan(ring, (0, 5.94, 0), S('#d9b441'), flip=True)
    return b.to_object('flagPole', sharp=50, fix_normals=False)


def build():
    return {
        'startHouse': build_start_house(),
        'startBoard': build_start_board(),
        'startWand': build_wand(),
        'startClock': build_clock(),
        'finishPost': build_finish_post(),
        'finishBanner': build_finish_banner(),
        'scoreboard': build_scoreboard(),
        'scoreFace': build_score_face(),
        'netPost': build_net_post(),
        'netPanel': build_net_panel(),
        'padFence': build_pad_fence(),
        'tvTower': build_tv_tower(),
        'spectator': build_spectator('spectator', 'down'),
        'spectatorCheer': build_spectator('spectatorCheer', 'up'),
        'official': build_official(),
        'spruce': build_spruce('spruce', [(1.0, 1.75, 3.6), (2.7, 1.35, 3.2), (4.3, 0.98, 2.8), (5.8, 0.62, 3.2)], 0.15, 7, 5),
        'spruceSmall': build_spruce('spruceSmall', [(0.5, 0.95, 2.0), (1.5, 0.68, 1.8), (2.5, 0.42, 2.0)], 0.08, 6),
        'flagPole': build_flag_pole(),
    }


def check_pictures(parts, folder):
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    for name in parts:
        P(f'venue-part-{name}.png', [parts[name]], (1, 0.35, 0.7), width=800)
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

    put('startHouse', (0, 0, 0))
    put('startBoard', (0, 0, 0))
    put('startWand', (0, 0.4, -0.4))
    put('startClock', (0.3, 0, 1.2))
    P('venue-start.png', shown, (1, 0.3, 0.6), width=1300)
    P('venue-start-back.png', shown, (-1, 0.45, 0.5), width=1300)
    P('venue-start-side.png', shown, (0.15, 0.1, 1), width=1300)
    clear()
    for z in (-6, 6):
        put('finishPost', (0, 0, z))
    put('finishBanner', (0, 2.5, 0))
    put('scoreboard', (14, 0, 9), 25)
    put('scoreFace', (14, 0, 9), 25)
    for k in range(5):
        put('padFence', (6 + 2 * k, 0, -8))
        put('netPost', (-10 + 2 * k, 0, -8))
        put('netPanel', (-10 + 2 * k, 0, -8))
    for k, name in enumerate(('spectator', 'spectatorCheer', 'spectator', 'official', 'spectatorCheer')):
        put(name, (5.5 + 1.1 * k, 0, -8.8), 90)
    put('tvTower', (4, 0, 10))
    put('flagPole', (10, 0, -10))
    put('spruce', (-4, 0, -12))
    put('spruceSmall', (0, 0, -11))
    put('spruce', (16, 0, -13))
    P('venue-finish.png', shown, (-1, 0.35, 0.5), width=1600)
    P('venue-finish-below.png', shown, (1, 0.3, 0.8), width=1600)
    clear()
    for k, name in enumerate(('spectator', 'spectatorCheer', 'official')):
        put(name, (0, 0, 0.9 * k), 0)
    P('venue-people.png', shown, (1, 0.15, 0.4), width=1200)
    P('venue-people-back.png', shown, (-1, 0.3, 0.6), width=1200)
    clear()
