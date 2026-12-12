# The gates of the alpine events (vikersund-gp/SLALOM.md, section 7.4), for mods/alpine-world.js.
#
# Metres, +x down the hill, +y up, +z to the right. A part's origin is where the code holds it: a pole turns on its
# hinge, the cloth hangs from the middle of its top edge. Poles and cloth are `paint`: the code makes them red or
# blue. The cloth carries texture coordinates over its whole face.

import math
import os
import vgpm
from vgpm import Builder, shade

BUDGET = {'slBase': 24, 'slShaft': 56, 'gsPole': 40, 'gsPanel': 48}

POLE_R = 0.015
POLE_H = 1.80
PANEL_W = 0.75
PANEL_H = 0.50


def round_bar(levels, n, mat, name, top=True):
    """An upright bar through (height, radius) levels, open underneath."""
    b = Builder()
    rows = [[(r * math.cos(2 * math.pi * k / n), y, r * math.sin(2 * math.pi * k / n)) for k in range(n)] for y, r in levels]
    ids = b.grid(rows, mat, closed=True)
    if top:
        b.cap(ids[-1], mat, flip=True)
    return b.to_object(name, sharp=50, fix_normals=False)


def build_panel():
    b = Builder()
    nu, nv = 6, 4
    rows = [[(0.0, -PANEL_H * j / nv, -PANEL_W / 2 + PANEL_W * i / nu) for i in range(nu + 1)] for j in range(nv + 1)]
    b.grid(rows, shade('paint'), closed=False)
    obj = b.to_object('gsPanel', sharp=60, fix_normals=False)
    # the cloth faces up the hill (-x), towards the skier coming down: a picture reads the right way round from there
    vgpm.set_uv(obj, lambda p, n: ((p[2] + PANEL_W / 2) / PANEL_W, 1 + p[1] / PANEL_H))
    return obj


def build():
    paint = shade('paint')
    return {
        'slBase': round_bar([(0.0, 0.025), (0.06, 0.021)], 8, shade('solid', '#23262c'), 'slBase'),
        'slShaft': round_bar([(0.0, POLE_R), (0.6, POLE_R), (1.2, POLE_R), (POLE_H, POLE_R)], 8, paint, 'slShaft'),
        'gsPole': round_bar([(0.0, POLE_R), (0.9, POLE_R), (POLE_H, POLE_R)], 8, paint, 'gsPole'),
        'gsPanel': build_panel(),
    }


def check_pictures(parts, folder):
    import bpy
    P = lambda file, objs, d, **kw: vgpm.picture(os.path.join(folder, file), objs, d, **kw)
    P('gates-slBase.png', [parts['slBase']], (1, 0.6, 0.5), width=700)
    P('gates-gsPanel.png', [parts['gsPanel']], (-1, 0.15, 0.3), width=900)  # from up the hill, the side it faces
    # a slalom pole on its base, and half a giant slalom gate, put together the way the code will
    shown = []

    def put(name, at):
        o = bpy.data.objects.new(f'show-{name}', parts[name].data)
        bpy.context.scene.collection.objects.link(o)
        o.location = vgpm.g2b(at)
        shown.append(o)

    put('slBase', (0, 0, -1.2))
    put('slShaft', (0, 0, -1.2))
    put('gsPole', (0, 0, 0))
    put('gsPole', (0, 0, PANEL_W))
    put('gsPanel', (0, POLE_H - 0.05, PANEL_W / 2))
    P('gates-set.png', shown, (1, 0.12, 0.25), width=1000)
    P('gates-set-back.png', shown, (-1, 0.12, 0.25), width=1000)
    for o in shown:
        bpy.data.objects.remove(o)
