# Helpers shared by the three files of the drive to Bislett (vikersund-gp/DRIVE.md, section 10): drive_cars.py,
# drive_town.py and drive_people.py. Everything is in the game's frame (vgpm.py): metres, +y up.
#
#   mat(zone, tone, finish)   a material as vgpm.shade makes them, with a `finish` that bake() reads
#   B                         a Builder that can build a piece a second time mirrored (z -> -z), and that turns a
#                             sheet of quads to face the way it is told to
#   bake(obj)                 works the light into the corners' colours: the sky in black paint and chrome, the grey
#                             of glass, snow on what looks up. The export then stores those colours ('baked').
#   shot(), view()            check pictures: orthographic and framed by itself, or from a camera with a lens
#   put(), ground()           stand a part in a check picture, tinted as the game would tint it

import math
import os
import bpy
import numpy as np
from mathutils import Euler, Vector
import vgpm
from vgpm import Builder, Curve, clamp, lerp, smoothstep, hex_rgb, srgb_to_linear, linear_to_srgb, b2g, g2b

SNOW = '#f1f4f8'
SNOW_SHADE = '#c9d5e4'
SKIN = '#e2b294'


def wob(k, seed=0.0, amount=1.0):
    """A number between -amount and amount that looks like chance and is the same every time."""
    v = math.sin(12.9898 * (k + 1) + 78.233 * seed + 0.5) * 43758.5453
    return (2 * (v - math.floor(v)) - 1) * amount


def mat(zone, tone='#ffffff', finish=None):
    """The material of a face in `zone` whose corners carry `tone` (vgpm.shade), and how its surface takes the
    light when the colours are baked: None (as it is), 'gloss', 'chrome', 'trim', 'glass', 'cloth', 'snow', 'wall'."""
    if finish is None:
        return vgpm.shade(zone, tone)
    name = f'{zone}-{tone}-{finish}'
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = vgpm.material(name, zone, tone)
    if zone != 'solid':
        rgb = [a * c for a, c in zip(hex_rgb(vgpm.SHOW[zone]), hex_rgb(tone))]
        m.diffuse_color = (*[srgb_to_linear(c) for c in rgb], 1)
    m['finish'] = finish
    return m


S = lambda colour, finish=None: mat('solid', colour, finish)
P = lambda tone='#ffffff', finish=None: mat('paint', tone, finish)
P2 = lambda tone='#ffffff', finish=None: mat('second', tone, finish)


# ---------- building ----------

class B(Builder):
    """A Builder with a mirror: `both(fn)` builds fn(b) as written and again with z turned, faces and all."""

    def __init__(self):
        super().__init__()
        self.sz = 1.0
        self.move = None

    def vert(self, p):
        if self.move:
            p = self.move(p)
        return super().vert((p[0], p[1], p[2] * self.sz))

    def face(self, idx, m):
        super().face(tuple(idx)[::-1] if self.sz < 0 else tuple(idx), m)

    def both(self, fn):
        fn(self)
        self.sz = -1.0
        fn(self)
        self.sz = 1.0

    def moved(self, fn, move):
        """Build fn(b) with every point passed through `move` first (a pose, a place)."""
        before = self.move
        self.move = (lambda p: before(move(p))) if before else move
        fn(self)
        self.move = before

    def poly(self, pts, m, facing=None):
        """A flat face through points, turned to look along `facing` if one is given."""
        pts = [tuple(q) for q in pts]
        if facing is not None and _normal(pts).dot(Vector(facing)) < 0:
            pts = pts[::-1]
        self.face([self.vert(q) for q in pts], m)

    def sheet(self, rows, m, facing, closed=False):
        """Rows of points joined into quads (Builder.grid), turned so that the sheet looks along `facing`: a
        direction, or a function of a quad's middle that gives one. `m` may be a function (row, column)."""
        flip = False
        n = len(rows[0])
        order = sorted(((r, c) for r in range(len(rows) - 1) for c in range(n - (0 if closed else 1))),
                       key=lambda rc: abs(rc[0] - (len(rows) - 2) / 2) + abs(rc[1] - (n - 2) / 2))
        for r, c in order:
            c2 = (c + 1) % n
            quad = [rows[r][c], rows[r + 1][c], rows[r + 1][c2], rows[r][c2]]
            nrm = _normal(quad)
            if nrm.length > 1e-9:
                mid = sum((Vector(q) for q in quad), Vector()) / 4
                want = Vector(facing(mid)) if callable(facing) else Vector(facing)
                flip = nrm.dot(want) < 0
                break
        return self.grid(rows, m, closed=closed, flip=flip)

    def tube(self, pts, radii, n, mats, start=None, end=None, ref=(0, 0, 1), phase=0.0):
        """A tube with n sides through points. `mats`: one material for each piece, or one for all."""
        pts = [Vector(q) for q in pts]
        if not isinstance(radii, (list, tuple)):
            radii = [radii] * len(pts)
        rows = []
        for k, q in enumerate(pts):
            t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
            u = Vector(ref).cross(t)
            if u.length < 0.05:
                u = Vector((1, 0, 0)).cross(t)
            u.normalize()
            v = u.cross(t)
            rows.append([tuple(q + radii[k] * (math.cos(2 * math.pi * j / n + phase) * u + math.sin(2 * math.pi * j / n + phase) * v)) for j in range(n)])
        ids = self.grid(rows, (lambda r, c: mats[r]) if isinstance(mats, (list, tuple)) else mats, closed=True)
        if start is not None:
            self.cap(ids[0], start)
        if end is not None:
            self.cap(ids[-1], end, flip=True)
        return ids

    def stack(self, levels, n, mats, phase=0.0, top=None, bottom=None):
        """An upright tube through levels (cx, y, cz, rx, rz), from low to high (as alpine_venue.stack)."""
        rows = [[(cx + rx * math.cos(2 * math.pi * k / n + phase), y, cz + rz * math.sin(2 * math.pi * k / n + phase)) for k in range(n)]
                for cx, y, cz, rx, rz in levels]
        ids = self.grid(rows, (lambda r, c: mats[r]) if isinstance(mats, (list, tuple)) else mats, closed=True)
        if top is not None:
            self.cap(ids[-1], top, flip=True)
        if bottom is not None:
            self.cap(ids[0], bottom)
        return ids

    def lathe(self, profile, n, mats, axis='z', at=(0.0, 0.0, 0.0), phase=0.0, first=None, last=None, inside=False):
        """A shape turned round an axis through `at`: profile points (radius, along the axis), in either order.
        The faces look away from the axis, judged on the band that runs most along it (a flat disc alone: give
        the profile from the outside in, and it looks along the axis). `inside=True` turns them, for a bowl.
        `first`, `last`: a material to close that end with, to a point on the axis."""
        def point(r, h, a):
            c, s = math.cos(a) * r, math.sin(a) * r
            if axis == 'z':
                return (at[0] + c, at[1] + s, at[2] + h)
            if axis == 'x':
                return (at[0] + h, at[1] + c, at[2] + s)
            return (at[0] + c, at[1] + h, at[2] + s)

        rows = [[point(r, h, 2 * math.pi * k / n + phase) for k in range(n)] for r, h in profile]
        centre = Vector(point(0.0, (profile[0][1] + profile[-1][1]) / 2, 0.0))
        axis_v = Vector(point(0.0, 1.0, 0.0)) - Vector(point(0.0, 0.0, 0.0))
        a_mid = math.pi / n + phase
        radial = Vector(point(1.0, 0.0, a_mid)) - Vector(point(0.0, 0.0, a_mid))
        bands = range(len(profile) - 1)
        r = max(bands, key=lambda j: abs(profile[j + 1][1] - profile[j][1]) * (profile[j][0] + profile[j + 1][0]))
        if abs(profile[r + 1][1] - profile[r][1]) < 1e-9:  # a flat disc: from the outside in, it looks along the axis
            r, want = 0, axis_v * (profile[0][0] - profile[1][0])
        else:
            want = radial
        flip = _normal([rows[r][0], rows[r + 1][0], rows[r + 1][1], rows[r][1]]).dot(want) < 0
        ids = self.grid(rows, (lambda j, c: mats[j]) if isinstance(mats, (list, tuple)) else mats, closed=True, flip=flip != inside)
        for which, m, row in ((0, first, ids[0]), (-1, last, ids[-1])):
            if m is None:
                continue
            tip = point(0.0, profile[which][1], 0.0)
            pts = rows[which]
            away = (Vector(tip) - centre) * (-1 if inside else 1)
            self.fan(row, tip, m, flip=_normal([pts[0], tip, pts[1]]).dot(away) < 0)
        return ids

    def cone(self, row, tip, m, facing, closed=True):
        """Close a row of vertex indices with a point, the faces turned to look along `facing`."""
        tip_id = self.vert(tip)
        n = len(row)
        pairs = [(row[c], row[(c + 1) % n]) for c in range(n if closed else n - 1)]
        at = lambda i: Vector(self.verts[i])
        want = Vector((facing[0], facing[1], facing[2] * self.sz))  # the stored points are already mirrored
        flip = False
        for a, c in pairs:
            nrm = (at(tip_id) - at(a)).cross(at(c) - at(tip_id))
            if nrm.length > 1e-10:
                flip = (nrm.dot(want) < 0) if self.sz > 0 else (nrm.dot(want) > 0)
                break
        for a, c in pairs:
            self.face((c, tip_id, a) if flip else (a, tip_id, c), m)
        return tip_id

    def prism(self, outline, z0, z1, m, ends=None):
        """An outline of (x, y) points pulled from z0 to z1, faces outwards; `ends`: a material for both ends."""
        area = sum(a[0] * c[1] - c[0] * a[1] for a, c in zip(outline, outline[1:] + outline[:1]))
        pts = outline if area > 0 else outline[::-1]  # anticlockwise seen from +z
        lo, hi = min(z0, z1), max(z0, z1)
        rows = [[(x, y, lo) for x, y in pts], [(x, y, hi) for x, y in pts]]
        ids = self.grid(rows, m, closed=True, flip=True)
        if ends is not None:
            self.face(ids[0][::-1], ends)
            self.face(ids[1], ends)
        return ids

    def boxed(self, lo, hi, m, top=None, bottom=False, sides=None):
        """A box without the faces nobody sees: `top` its top face's material (None: the same), `bottom`: with a
        floor, `sides`: a material for the four walls."""
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        ring = lambda y: [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
        ids = self.grid([ring(y0), ring(y1)], sides or m, closed=True)
        self.cap(ids[1], top or m, flip=True)
        if bottom:
            self.cap(ids[0], m)

    def obj(self, name, sharp=40.0):
        return self.to_object(name, sharp=sharp, fix_normals=False)


def _normal(pts):
    p = [Vector(q) for q in pts]
    n = Vector()
    for i in range(len(p)):  # Newell's method: right for any flat face, and for a quad that is nearly a triangle
        a, c = p[i], p[(i + 1) % len(p)]
        n += Vector(((a.y - c.y) * (a.z + c.z), (a.z - c.z) * (a.x + c.x), (a.x - c.x) * (a.y + c.y)))
    return n


def joined(objs, name, sharp=None):
    kit = vgpm.Kit()
    for o in objs:
        kit.add(o)
    return kit.done(name, sharp=sharp)


# ---------- the light in the corners ----------

SKY = (0.80, 0.86, 0.93)
_gloss = Curve([(-1.0, 0.09), (-0.4, 0.08), (-0.1, 0.035), (0.0, 0.03), (0.2, 0.05), (0.45, 0.13), (0.7, 0.25), (0.9, 0.30), (1.0, 0.31)])
_chrome = Curve([(-1.0, 0.72), (-0.35, 0.60), (-0.1, 0.20), (0.08, 0.16), (0.3, 0.66), (0.6, 0.97), (1.0, 0.9)])
_glass = Curve([(-1.0, 0.0), (0.0, 0.10), (0.3, 0.30), (0.7, 0.52), (1.0, 0.58)])


def _mix(a, c, k):
    return [x + (y - x) * k for x, y in zip(a, c)]


def finish_gloss(base, n, p, zone):
    """Car paint: it mirrors the white sky where it looks up, more the more it does, and the snow where it looks
    down. A tinted zone can only be darkened by its corners, so there the body colour is a mid shade and the
    highlights go up to white."""
    k = _gloss(n[1])
    if zone == 1:
        return _mix(base, SKY, k)
    return [clamp(c * (0.80 + 0.5 * k)) for c in base]


def finish_chrome(base, n, p, zone):
    return _mix((0.10, 0.11, 0.13), (0.95, 0.97, 1.0), _chrome(n[1]))


def finish_trim(base, n, p, zone):
    """A bright strip, a guard, a staff: polished metal whose own roundness is not modelled, so it is light all
    round, with the sky on what looks up."""
    return _mix((0.50, 0.53, 0.58), (0.95, 0.97, 1.0), clamp(0.55 + 0.45 * n[1]))


def finish_glass(base, n, p, zone):
    return _mix(base, (0.62, 0.70, 0.80), _glass(n[1]))


def finish_cloth(base, n, p, zone):
    """Canvas, tarpaulin, a coat: no shine, a little lighter where it looks up, and a dusting of snow on top."""
    c = [x * (0.86 + 0.14 * max(n[1], 0.0)) for x in base]
    return _mix(c, hex_rgb(SNOW), 0.5 * smoothstep(0.80, 0.99, n[1]))


def finish_snow(base, n, p, zone):
    """Snow: white where it looks up, blue-grey in its own shade."""
    return _mix(hex_rgb(SNOW_SHADE), base, smoothstep(-0.15, 0.75, n[1]))


def finish_wall(base, n, p, zone):
    """A house wall: a little darker and dirtier towards the street."""
    return [c * (0.86 + 0.14 * smoothstep(0.0, 4.5, p[1])) for c in base]


FINISH = {'gloss': finish_gloss, 'chrome': finish_chrome, 'trim': finish_trim, 'glass': finish_glass, 'cloth': finish_cloth, 'snow': finish_snow,
          'wall': finish_wall}


def bake(obj):
    """Store every corner's colour in the 'baked' attribute, which the export writes: the material's colour, or
    what its finish makes of it at that corner."""
    me = obj.data
    att = me.color_attributes.get('baked') or me.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER')
    normals = me.corner_normals
    mats = [(m, [c / 255 for c in m['srgb']], FINISH.get(m.get('finish')), int(m['zone'])) for m in me.materials]
    for poly in me.polygons:
        m, base, fn, zone = mats[poly.material_index]
        for li in poly.loop_indices:
            rgb = base
            if fn:
                rgb = fn(base, b2g(normals[li].vector), b2g(me.vertices[me.loops[li].vertex_index].co), zone)
            att.data[li].color = (*[srgb_to_linear(clamp(c)) for c in rgb], 1.0)
    me.color_attributes.active_color = att
    me.color_attributes.render_color_index = me.color_attributes.find('baked')
    return obj


def bake_all(parts):
    for o in parts.values():
        bake(o)
    return parts


# ---------- check pictures ----------
#
# The game draws with a Lambert material: the corner's colour times the light that falls on it. The pictures do
# the same sum on a copy of the mesh (a sky that is lighter than the snow below, a low sun behind the car, 7.3)
# and draw the result flat, so a picture shows what the game will, and not Blender's studio lamps.

TINT = {'paint': '#d7263d', 'second': '#1d3f8f'}
SUN_FROM = Vector((-0.74, 0.26, 0.46)).normalized()  # towards the sun, the game's frame: 15 degrees up, behind and to the right
LIGHT = {'up': 0.92, 'down': 0.62, 'sun': 0.30}


def _to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - 0.055)


def _to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, np.power((c + 0.055) / 1.055, 2.4))


def _dress(me, rot, tints, light=True):
    """On a copy: the game's tints multiplied onto the two tinted zones, then its light onto every corner."""
    att = me.color_attributes.get('baked')
    n = len(me.loops)
    col = np.empty(n * 4, dtype=np.float32)
    att.data.foreach_get('color', col)
    col = col.reshape(n, 4)
    zones = np.array([int(m['zone']) for m in me.materials], dtype=np.int32)
    total = np.empty(len(me.polygons), dtype=np.int32)
    index = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get('loop_total', total)
    me.polygons.foreach_get('material_index', index)
    zone = np.repeat(zones[index], total)
    for z, tint in tints.items():
        pick = zone == z
        if pick.any():  # the game multiplies the tint onto the corner's shade
            col[pick, :3] = _to_linear(_to_srgb(col[pick, :3]) * np.array(hex_rgb(tint), dtype=np.float32))
    if light:
        nor = np.empty(n * 3, dtype=np.float32)
        me.corner_normals.foreach_get('vector', nor)
        nor = nor.reshape(n, 3) @ np.array(rot, dtype=np.float32).T
        sun = np.clip(nor @ np.array(g2b(SUN_FROM), dtype=np.float32), 0.0, None)
        k = LIGHT['down'] + (LIGHT['up'] - LIGHT['down']) * (0.5 + 0.5 * nor[:, 2]) + LIGHT['sun'] * sun
        col[:, :3] = np.clip(col[:, :3] * k[:, None], 0.0, 1.0)
    att.data.foreach_set('color', col.ravel())


def put(shown, obj, at=(0.0, 0.0, 0.0), turn=0.0, paint=None, second=None, tilt=None, light=True):
    """Stand a part in the picture at `at`, turned `turn` degrees round y (as three.js's rotation.y), its two
    tinted zones in `paint` and `second` (hex), lit as the game lights it."""
    me = obj.data.copy()
    me.name = 'lit-' + obj.name
    o = bpy.data.objects.new(f'show-{obj.name}', me)
    bpy.context.scene.collection.objects.link(o)
    o.location = g2b(at)
    if tilt:
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = tilt
        rot = o.rotation_quaternion.to_matrix()
    else:
        o.rotation_euler = (0, 0, math.radians(turn))  # Blender's z is the game's y, and turns the same way
        rot = Euler(o.rotation_euler).to_matrix()
    _dress(me, [list(r) for r in rot], {0: paint or TINT['paint'], 2: second or TINT['second']}, light)
    shown.append(o)
    return o


def ground(shown, size=400.0, colour='#e6eaf0', y=0.0, at=(0.0, 0.0)):
    """A snow floor under a scene."""
    b = B()
    b.poly([(at[0] - size, y, at[1] - size), (at[0] + size, y, at[1] - size), (at[0] + size, y, at[1] + size), (at[0] - size, y, at[1] + size)], S(colour), (0, 1, 0))
    o = bake(b.obj('ground'))
    shown.append(o)
    return o


def clear(shown):
    for o in shown:
        me = o.data
        bpy.data.objects.remove(o)
        if me.users == 0:
            bpy.data.meshes.remove(me)
    shown.clear()


def _look(scene, vertex=True, shadows=False):
    sh = scene.display.shading
    sh.color_type = 'VERTEX' if vertex else 'MATERIAL'
    sh.light = 'FLAT' if vertex else 'STUDIO'
    sh.show_shadows = shadows
    sh.shadow_intensity = 0.28
    scene.display.light_direction = tuple(-Vector(g2b(SUN_FROM)))


def shot(path, objs, direction, width=1400, margin=1.1, show=None, vertex=True):
    """An orthographic check picture that frames `objs` by itself, seen from `direction`. `show`: what is in the
    picture, where that is more than what it is framed on. The corners' colours are shown, as the game draws them."""
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    d = Vector(g2b(direction)).normalized()
    quat = (-d).to_track_quat('-Z', 'Y')
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = [min(p.dot(a) for p in pts) for a in (right, up, d)]
    hi = [max(p.dot(a) for p in pts) for a in (right, up, d)]
    mid = [(a + c) / 2 for a, c in zip(lo, hi)]
    w, h = max(hi[0] - lo[0], 1e-3) * margin, max(hi[1] - lo[1], 1e-3) * margin
    h = max(h, w / 5)
    w = max(w, h / 2)
    res = (width, max(160, int(round(width * h / w))))
    if res[1] > 1400:
        res = (int(round(width * 1400 / res[1])), 1400)
    cam = bpy.data.objects.get('drivecam')
    if not cam:
        cam = bpy.data.objects.new('drivecam', bpy.data.cameras.new('drivecam'))
        scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.sensor_fit = 'AUTO'
    reach = max(hi[2] - lo[2], w, h) * 2 + 50
    cam.data.clip_start, cam.data.clip_end = 0.05, reach * 3
    scene.camera = cam
    centre = right * mid[0] + up * mid[1] + d * mid[2]
    cam.location = centre + d * reach
    cam.rotation_euler = quat.to_euler()
    cam.data.ortho_scale = max(w, h * res[0] / res[1]) if res[0] >= res[1] else max(h, w * res[1] / res[0])
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    vgpm.show_only(show or objs)
    _look(scene, vertex)
    bpy.ops.render.render(write_still=True)
    return path


def view(path, eye, target, fov=62.0, res=(1280, 720), show=None, shadows=True, sky='#c3ccd8'):
    """A picture through a lens: from `eye` towards `target` (the game's frame), `fov` degrees top to bottom, as
    three.js counts it. For seeing a part from where the game's camera is."""
    scene = bpy.context.scene
    cam = bpy.data.objects.get('drivecam')
    if not cam:
        cam = bpy.data.objects.new('drivecam', bpy.data.cameras.new('drivecam'))
        scene.collection.objects.link(cam)
    cam.data.type = 'PERSP'
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle_y = math.radians(fov)
    cam.data.clip_start, cam.data.clip_end = 0.1, 2000.0
    scene.camera = cam
    e, t = Vector(g2b(eye)), Vector(g2b(target))
    cam.location = e
    cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    if show is not None:
        vgpm.show_only(show)
    before = tuple(scene.world.color)
    scene.world.color = [srgb_to_linear(c) for c in hex_rgb(sky)]
    _look(scene, True, shadows)
    bpy.ops.render.render(write_still=True)
    scene.world.color = before
    return path
