# Helpers for building Vikersund GP's jumper models in Blender, headless.
#
# Everything here works in the GAME's frame, the one the jumper's part groups use:
#   +x forward, +y up (along the body or bone), +z to the jumper's right, metres.
# Blender is Z up, so points are turned on the way in (g2b) and back on the way out (b2g).
#
# A model part is a Blender object whose faces carry materials. A material says how the game colours those faces
# (its "zone"):
#   paint   the part's painted picture from the locker (mods/jumper-kit.js wraps it round the part)
#   solid   this colour, whatever the locker says (soles, buckles, bindings)
#   second  the part's second picture (on the head: the face; the first is the helmet)
#
# The export is one small binary file per set of parts, read by mods/jumper-models.js:
#   'VGPM', uint32 version, uint32 length of the JSON header, the header (padded with spaces to 4 bytes), the data.
#   Header: { parts: { name: { verts, tris, min, max, pos, nrm, col, uv, idx } }, meta } where pos, nrm, col, uv
#   and idx are byte offsets into the data:
#     pos  uint16 x 3 per corner: the position between min and max
#     nrm  int8 x 3 + 1 unused byte per corner: the normal x 127 (left out for parts that are drawn unlit)
#     col  uint8 x 3 colour (sRGB) + uint8 zone per corner
#     uv   uint16 x 2 per corner: where the corner is in a picture, 0 to 1 (only parts that have a picture).
#          A part with `uvMin` and `uvMax` in its header (a picture that repeats: its corners reach outside 0 to 1)
#          stores each number between those two instead, as pos is stored between min and max:
#          u = uvMin[0] + stored / 65535 * (uvMax[0] - uvMin[0]), and v the same with [1]. An object asks for this
#          with the custom property 'uvFree'; no other part's bytes change.
#     idx  uint16 x 3 per triangle
#   `meta` is whatever else the reader needs to know (the changing room: where the number plates go).
#
# The jumper is lit by the game, so his colours are plain. The changing room is drawn unlit, so its colours carry
# the light: room.py works out the light at every corner and stores it in a colour attribute called 'baked', which
# the export then uses instead of the material's colour.

import bpy
import bmesh
import json
import math
import os
import struct

ZONES = {'paint': 0, 'solid': 1, 'second': 2}
VERSION = 1


def g2b(p):
    return (p[0], -p[2], p[1])


def b2g(p):
    return (p[0], p[2], -p[1])


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c):
    c = max(0.0, min(1.0, c))
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def material(name, zone='paint', colour='#c8ccd2'):
    """A material by name. `colour` (sRGB hex) is what a solid zone looks like in the game, and what every zone
    looks like in the check renders."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    rgb = hex_rgb(colour)
    m.diffuse_color = (*[srgb_to_linear(c) for c in rgb], 1)
    m.roughness = 0.6
    m['zone'] = ZONES[zone]
    m['srgb'] = [int(round(c * 255)) for c in rgb]
    return m


# ---------- small maths ----------

def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def gauss(d, width):
    return math.exp(-(d / width) ** 2)


class Curve:
    """A smooth curve through (x, y) points that never overshoots them (a monotone cubic)."""

    def __init__(self, points):
        pts = sorted(points)
        self.x = [p[0] for p in pts]
        self.y = [p[1] for p in pts]
        n = len(pts)
        h = [self.x[i + 1] - self.x[i] for i in range(n - 1)]
        d = [(self.y[i + 1] - self.y[i]) / h[i] for i in range(n - 1)]
        m = [0.0] * n
        if n > 1:
            m[0], m[-1] = d[0], d[-1]
        for i in range(1, n - 1):
            if d[i - 1] * d[i] <= 0:
                m[i] = 0.0
            else:
                w1 = 2 * h[i] + h[i - 1]
                w2 = h[i] + 2 * h[i - 1]
                m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
        self.m = m

    def __call__(self, x):
        xs, ys, m = self.x, self.y, self.m
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = 0
        while x > xs[i + 1]:
            i += 1
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        t2, t3 = t * t, t * t * t
        return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i]
                + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1])


# ---------- building meshes, in the game's frame ----------

class Builder:
    def __init__(self):
        self.verts = []
        self.faces = []
        self.face_mats = []
        self.mats = []

    def _mat(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def vert(self, p):
        self.verts.append((float(p[0]), float(p[1]), float(p[2])))
        return len(self.verts) - 1

    def face(self, idx, mat):
        self.faces.append(tuple(idx))
        self.face_mats.append(self._mat(mat))

    def grid(self, rows, mat, closed=True, flip=False):
        """Rows of points (each row the same length) joined into quads. `mat` is a material or a function
        (row, column) -> material. `closed`: the last column joins the first. Returns the rows of vertex indices."""
        ids = [[self.vert(p) for p in row] for row in rows]
        n = len(rows[0])
        cols = n if closed else n - 1
        for r in range(len(rows) - 1):
            for c in range(cols):
                c2 = (c + 1) % n
                quad = (ids[r][c], ids[r + 1][c], ids[r + 1][c2], ids[r][c2])
                if flip:
                    quad = quad[::-1]
                self.face(quad, mat(r, c) if callable(mat) else mat)
        return ids

    def fan(self, ring, point, mat, flip=False):
        """Close a ring of vertex indices with a point (a pole)."""
        p = self.vert(point)
        n = len(ring)
        for c in range(n):
            tri = (ring[c], p, ring[(c + 1) % n])
            self.face(tri[::-1] if flip else tri, mat)
        return p

    def cap(self, ring, mat, flip=False):
        self.face(ring[::-1] if flip else ring, mat)

    def box(self, lo, hi, mat):
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        v = [self.vert(p) for p in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                                    (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
        for q in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3)]:
            self.face([v[i] for i in q], mat)

    def to_object(self, name, sharp=40.0, merge=1e-6, fix_normals=True):
        """Make the Blender object: smooth shading, with edges sharper than `sharp` degrees kept hard."""
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([g2b(p) for p in self.verts], [], self.faces)
        for m in self.mats:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index', self.face_mats)
        mesh.update()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        if merge:
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge)
        if fix_normals:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        finish(obj, sharp)
        return obj


def finish(obj, sharp=40.0):
    mesh = obj.data
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.set_sharp_from_angle(angle=math.radians(sharp))
    mesh.update()
    return obj


def ring(y, f, b=None, o=None, i=None, cx=0.0, cz=0.0, p=2.0, pb=None):
    """One cross-section of a part that runs along Y: how far it reaches forward (f), back (b), to the outside (o,
    +z) and to the inside (i, -z) of its centre (cx, cz). `p` squares it off: 2 is an ellipse, more is boxier;
    `pb` is the same for the back half alone."""
    b = f if b is None else b
    o = f if o is None else o
    i = o if i is None else i
    return dict(y=y, f=f, b=b, o=o, i=i, cx=cx, cz=cz, p=p, pb=p if pb is None else pb)


def ring_points(r, n, warp=0.0, phase=0.0):
    """`warp` (0 to 0.8) crowds the points towards the front, where a face needs them. `phase` (radians) turns the
    points round the ring, so an edge can be put where a stripe needs one."""
    pts = []
    for k in range(n):
        t = 2 * math.pi * k / n + phase
        t -= warp * math.sin(t)
        c, s = math.cos(t), math.sin(t)
        e = 2.0 / (r['p'] if c >= 0 else r['pb'])
        ux = math.copysign(abs(c) ** e, c)
        uz = math.copysign(abs(s) ** e, s)
        pts.append((r['cx'] + ux * (r['f'] if c >= 0 else r['b']), r['y'], r['cz'] + uz * (r['o'] if s >= 0 else r['i'])))
    return pts


def loft_rings(keys, ys):
    """Rings at the heights `ys`, read off smooth curves through the key rings."""
    curves = {k: Curve([(r['y'], r[k]) for r in keys]) for k in ('f', 'b', 'o', 'i', 'cx', 'cz', 'p', 'pb')}
    return [dict(y=y, **{k: c(y) for k, c in curves.items()}) for y in ys]


def spread(y0, y1, n):
    return [lerp(y0, y1, k / n) for k in range(n + 1)]


def loft(builder, rings, n, mat, bottom=None, top=None, deform=None, warp=0.0):
    """A tube through `rings` (from low y to high y), `n` points round. `bottom` / `top`: None leaves the end open,
    a number closes it with a dome that many metres deep, 0 closes it flat. `deform(point) -> point` moves every
    point afterwards. `mat` may be a function (point) -> material, asked for each face's first corner."""
    rows = []
    dome_steps = 4

    def dome(r, depth, sign):
        out = []
        for k in range(1, dome_steps):
            a = k / dome_steps * math.pi / 2
            s = math.cos(a)
            out.append(dict(r, y=r['y'] + sign * depth * math.sin(a), f=r['f'] * s, b=r['b'] * s, o=r['o'] * s, i=r['i'] * s))
        return out

    full = list(rings)
    if bottom:
        full = dome(rings[0], bottom, -1)[::-1] + full
    if top:
        full = full + dome(rings[-1], top, 1)
    for r in full:
        rows.append(ring_points(r, n, warp))
    fn = deform or (lambda q: q)
    raw = rows
    rows = [[fn(q) for q in row] for row in rows]
    if callable(mat):
        pick = lambda r, c: mat(raw[r][c])  # asked where the point was before `deform` moved it
    else:
        pick = mat
    ids = builder.grid(rows, pick, closed=True)
    mat_of = (lambda q: mat(q)) if callable(mat) else (lambda q: mat)
    if bottom is not None:
        r0 = rings[0]
        pole = (r0['cx'], r0['y'] - (bottom or 0), r0['cz'])
        builder.fan(ids[0], fn(pole), mat_of(pole), flip=True)
    if top is not None:
        r1 = rings[-1]
        pole = (r1['cx'], r1['y'] + (top or 0), r1['cz'])
        builder.fan(ids[-1], fn(pole), mat_of(pole))
    return ids


def join(objs, name):
    """Join objects into one (the first one's data is kept)."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = objs[0]
    obj.name = name
    obj.data.name = name
    return obj


def apply_modifiers(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


def bevel(obj, width, segments=2, angle=35.0):
    m = obj.modifiers.new('bevel', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.harden_normals = False
    apply_modifiers(obj)
    return obj


def subsurf(obj, levels=1):
    m = obj.modifiers.new('subsurf', 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    apply_modifiers(obj)
    return obj


def set_material(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def transform(obj, fn):
    """Move every vertex: fn(point in the game's frame) -> point."""
    for v in obj.data.vertices:
        v.co = g2b(fn(b2g(v.co)))
    obj.data.update()
    return obj


def tube_between(name, a, b, radius, mat, n=8, radius_b=None, caps=True):
    """A round bar from point a to point b (the game's frame)."""
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.cross(Vector((0, 1, 0)))
    if side.length < 1e-4:
        side = axis.cross(Vector((1, 0, 0)))
    side.normalize()
    up = side.cross(axis)
    bld = Builder()
    rows = []
    for centre, r in ((a, radius), (b, radius if radius_b is None else radius_b)):
        rows.append([tuple(centre + (side * math.cos(2 * math.pi * k / n) + up * math.sin(2 * math.pi * k / n)) * r) for k in range(n)])
    ids = bld.grid(rows, mat, closed=True)
    if caps:
        bld.cap(ids[0], mat)
        bld.cap(ids[1], mat, flip=True)
    return bld.to_object(name, sharp=50)


def fix_normals(obj):
    """Turn every face outwards again (after a mirror)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj


def set_uv(obj, fn):
    """Give every face corner a place in a picture: fn(point, face normal), both in the game's frame -> (u, v)."""
    mesh = obj.data
    layer = mesh.uv_layers[0] if mesh.uv_layers else mesh.uv_layers.new(name='uv')
    for poly in mesh.polygons:
        n = b2g(poly.normal)
        for li in poly.loop_indices:
            layer.data[li].uv = fn(b2g(mesh.vertices[mesh.loops[li].vertex_index].co), n)
    return obj


def primitive(kind, name, mat, **kw):
    """A Blender primitive, as an object at the origin with one material. Sizes are given to Blender, so the
    result is in BLENDER's frame until it is placed with `place`."""
    getattr(bpy.ops.mesh, f'primitive_{kind}_add')(**kw)
    obj = bpy.context.active_object
    obj.name = name
    set_material(obj, mat)
    return obj


def cuboid(name, lo, hi, mat):
    """A box between two corners, in the game's frame."""
    b = Builder()
    b.box(lo, hi, mat)
    return b.to_object(name, sharp=30)


# ---------- export ----------

def triangles(obj, normals=True):
    """Corners and triangles of an object, in the game's frame: ([(pos, normal, rgb, zone, uv)], [(a, b, c)]).
    The colour is the material's, or the 'baked' colour attribute where the object has one. `uv` is None without a
    UV map. `normals=False`: corners that only differ in their normal are one corner (for parts drawn unlit)."""
    dg = bpy.context.evaluated_depsgraph_get()
    mesh = obj.evaluated_get(dg).to_mesh()
    mesh.calc_loop_triangles()
    corner_normals = mesh.corner_normals
    baked = mesh.color_attributes.get('baked')
    uvs = mesh.uv_layers[0] if mesh.uv_layers else None
    free = bool(obj.get('uvFree'))  # a picture that repeats: the corners' places are not held to 0..1
    mats = [(tuple(m['srgb']), int(m['zone'])) if m else ((200, 200, 200), 0) for m in mesh.materials] or [((200, 200, 200), 0)]
    world = obj.matrix_world
    rot = world.to_3x3().inverted().transposed()
    corners = {}
    out = []
    tris = []
    for t in mesh.loop_triangles:
        rgb, zone = mats[min(t.material_index, len(mats) - 1)]
        tri = []
        for li in t.loops:
            v = mesh.vertices[mesh.loops[li].vertex_index]
            pos = b2g(world @ v.co)
            nrm = b2g((rot @ corner_normals[li].vector).normalized()) if normals else (0.0, 1.0, 0.0)
            if baked:
                c = baked.data[li].color
                rgb = tuple(int(round(linear_to_srgb(c[k]) * 255)) for k in range(3))
            if uvs and free:
                uv = tuple(round(x, 5) for x in uvs.data[li].uv)
            else:
                uv = tuple(round(clamp(x), 5) for x in uvs.data[li].uv) if uvs else None
            key = (round(pos[0], 5), round(pos[1], 5), round(pos[2], 5),
                   round(nrm[0], 2), round(nrm[1], 2), round(nrm[2], 2), rgb, zone, uv)
            if key not in corners:
                corners[key] = len(out)
                out.append((pos, nrm, rgb, zone, uv))
            tri.append(corners[key])
        if len(set(tri)) == 3:
            tris.append(tuple(tri))
    return out, tris


def write(path, parts, meta=None, normals=True):
    """`parts`: { name: object }. Writes the file and returns a line of numbers for the log."""
    header = {'parts': {}}
    if meta is not None:
        header['meta'] = meta
    data = bytearray()
    total = 0

    def pad():
        while len(data) % 4:
            data.append(0)

    for name, obj in parts.items():
        corners, tris = triangles(obj, normals)
        if len(corners) > 65535:
            raise RuntimeError(f'{name}: {len(corners)} corners is more than a 16-bit index reaches')
        lo = [min(c[0][a] for c in corners) for a in range(3)]
        hi = [max(c[0][a] for c in corners) for a in range(3)]
        span = [max(hi[a] - lo[a], 1e-9) for a in range(3)]
        entry = {'verts': len(corners), 'tris': len(tris), 'min': [round(v, 6) for v in lo], 'max': [round(v, 6) for v in hi]}
        entry['pos'] = len(data)
        for c in corners:
            data += struct.pack('<3H', *[int(round((c[0][a] - lo[a]) / span[a] * 65535)) for a in range(3)])
        pad()
        if normals:
            entry['nrm'] = len(data)
            for c in corners:
                data += struct.pack('<3bB', *[int(round(clamp(c[1][a], -1, 1) * 127)) for a in range(3)], 0)
        entry['col'] = len(data)
        for c in corners:
            data += struct.pack('<4B', c[2][0], c[2][1], c[2][2], c[3])
        if all(c[4] is not None for c in corners):
            entry['uv'] = len(data)
            if obj.get('uvFree'):
                u0 = [min(c[4][a] for c in corners) for a in range(2)]
                u1 = [max(c[4][a] for c in corners) for a in range(2)]
                us = [max(u1[a] - u0[a], 1e-9) for a in range(2)]
                entry['uvMin'], entry['uvMax'] = [round(v, 6) for v in u0], [round(v, 6) for v in u1]
                for c in corners:
                    data += struct.pack('<2H', *[int(round((c[4][a] - u0[a]) / us[a] * 65535)) for a in range(2)])
            else:
                for c in corners:
                    data += struct.pack('<2H', *[int(round(x * 65535)) for x in c[4]])
        entry['idx'] = len(data)
        for t in tris:
            data += struct.pack('<3H', *t)
        pad()
        header['parts'][name] = entry
        total += len(tris)
    text = json.dumps(header, separators=(',', ':')).encode('utf8')
    text += b' ' * (-len(text) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(b'VGPM' + struct.pack('<2I', VERSION, len(text)) + text + data)
    sizes = ', '.join(f"{n} {e['tris']}" for n, e in header['parts'].items())
    return f'{os.path.basename(path)}: {total} triangles ({sizes}), {os.path.getsize(path) / 1024:.1f} kB'


# ---------- check pictures ----------

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'MATERIAL'
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.show_shadows = False
    sh.show_backface_culling = True
    sh.show_specular_highlight = True
    scene.display.render_aa = '8'
    scene.render.film_transparent = False
    world = bpy.data.worlds.new('w')
    world.color = (0.32, 0.36, 0.42)
    scene.world = world
    scene.view_settings.view_transform = 'Standard'
    return scene


def show_only(objs):
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            o.hide_render = o not in objs


def render(path, target, direction, span, res=(1100, 800), objs=None):
    """An orthographic picture: looking at `target` from `direction` (both in the game's frame), `span` metres
    across the picture."""
    from mathutils import Vector
    scene = bpy.context.scene
    cam = bpy.data.objects.get('checkcam')
    if not cam:
        cam = bpy.data.objects.new('checkcam', bpy.data.cameras.new('checkcam'))
        scene.collection.objects.link(cam)
        cam.data.type = 'ORTHO'
        cam.data.clip_start = 0.01
        cam.data.clip_end = 100
    scene.camera = cam
    t = Vector(g2b(target))
    d = Vector(g2b(direction)).normalized()
    cam.location = t + d * 10
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.data.ortho_scale = span
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    if objs is not None:
        show_only(objs)
    bpy.ops.render.render(write_still=True)
    return path


# ---------- for the alpine models (alpine_*.py) ----------
# Their faces are coloured in the corners: a `paint` or `second` face carries a shade that the game multiplies onto
# the team's (or the gate's) colour, a `solid` face carries its own colour.

SHOW = {'paint': '#d7263d', 'second': '#1d3f8f'}  # what the two team colours look like in the check pictures


def shade(zone, tone='#ffffff'):
    """The material of a face in `zone` whose corners carry `tone`: white for the pure team colour, grey to darken
    it; for `solid` the colour itself."""
    name = f'{zone}-{tone}'
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = material(name, zone, tone)
    if zone != 'solid':
        rgb = [a * b for a, b in zip(hex_rgb(SHOW[zone]), hex_rgb(tone))]
        m.diffuse_color = (*[srgb_to_linear(c) for c in rgb], 1)
    return m


class Kit:
    """Collects the pieces of one part and joins them into one object."""

    def __init__(self):
        self.objs = []

    def add(self, obj):
        self.objs.append(obj)
        return obj

    def box(self, lo, hi, mat, bevel_width=0.0, segments=1):
        o = cuboid('box', lo, hi, mat)
        if bevel_width:
            bevel(o, bevel_width, segments=segments)
        return self.add(o)

    def bar(self, a, b, radius, mat, n=8, radius_b=None, caps=True):
        return self.add(tube_between('bar', a, b, radius, mat, n=n, radius_b=radius_b, caps=caps))

    def built(self, builder, sharp=40.0, fix_normals=True):
        return self.add(builder.to_object('piece', sharp=sharp, fix_normals=fix_normals))

    def done(self, name, sharp=None):
        obj = join(self.objs, name) if len(self.objs) > 1 else self.objs[0]
        obj.name = name
        obj.data.name = name
        if sharp is not None:
            finish(obj, sharp)
        return obj


def count(obj):
    """How many triangles the export makes of an object."""
    return len(triangles(obj)[1])


def budget_line(parts, budget):
    """A line for the log: each part's triangles against its budget, and OVER where one is passed."""
    out = []
    for name, obj in parts.items():
        n = count(obj)
        most = budget.get(name)
        out.append(f"{name} {n}/{most}{' OVER' if most and n > most else ''}")
    return 'budget: ' + ', '.join(out)


def rotated(p, axis, degrees, about=(0.0, 0.0, 0.0)):
    """A point turned round an axis ('x', 'y' or 'z') through `about`, right-handed, in the game's frame."""
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    x, y, z = (p[k] - about[k] for k in range(3))
    if axis == 'x':
        y, z = y * c - z * s, y * s + z * c
    elif axis == 'y':
        x, z = x * c + z * s, -x * s + z * c
    else:
        x, y = x * c - y * s, x * s + y * c
    return (x + about[0], y + about[1], z + about[2])


def picture(path, objs, direction, width=1200, margin=1.12, show=None):
    """A check picture that frames `objs` by itself, seen from `direction` (the game's frame). `show`: what is in
    the picture, where that is more than what it is framed on."""
    from mathutils import Vector
    bpy.context.view_layer.update()
    d = Vector(g2b(direction)).normalized()
    quat = (-d).to_track_quat('-Z', 'Y')
    right, up = quat @ Vector((1, 0, 0)), quat @ Vector((0, 1, 0))
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = [min(p.dot(a) for p in pts) for a in (right, up, d)]
    hi = [max(p.dot(a) for p in pts) for a in (right, up, d)]
    mid = [(a + b) / 2 for a, b in zip(lo, hi)]
    w = max(hi[0] - lo[0], 1e-3) * margin
    h = max(hi[1] - lo[1], 1e-3) * margin
    h = max(h, w / 6)
    w = max(w, h / 2)
    res = (width, int(round(width * h / w)))
    if res[1] > 1400:
        res = (int(round(width * 1400 / res[1])), 1400)
    centre = right * mid[0] + up * mid[1] + d * mid[2]
    return render(path, b2g(centre), direction, max(w, h), res, show or objs)


def view(path, eye, look, fov=55.0, res=(1280, 720), objs=None, far=3000.0):
    """A check picture as the game's camera sees it: from `eye` towards `look` (the game's frame), `fov` degrees
    from top to bottom."""
    from mathutils import Vector
    scene = bpy.context.scene
    cam = bpy.data.objects.get('viewcam')
    if not cam:
        cam = bpy.data.objects.new('viewcam', bpy.data.cameras.new('viewcam'))
        scene.collection.objects.link(cam)
        cam.data.type = 'PERSP'
        cam.data.sensor_fit = 'VERTICAL'
        cam.data.clip_start = 0.1
    cam.data.clip_end = far
    cam.data.angle_y = math.radians(fov)
    scene.camera = cam
    e = Vector(g2b(eye))
    d = (Vector(g2b(look)) - e).normalized()
    cam.location = e
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    if objs is not None:
        show_only(objs)
    bpy.ops.render.render(write_still=True)
    return path
