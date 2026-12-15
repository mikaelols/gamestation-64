# The second traffic kit for the drive to Bislett (DRIVE.md): downloaded vehicles turned into parts the game can
# draw, in the frames of the first kit (drive_cars.py), so that the traffic code can stand one of these wherever it
# stands one of those.  DRIVE-CARS-B.md beside this file says what each vehicle is, what was changed from the
# download, and what the meta holds.
#
# The downloads are NOT in the repository.  They lie in `vikersund-gp/Assets/<folder>/source/` of a checkout (see
# `find`), are read as data only (FBX and OBJ import; the one .blend through bpy.data.libraries.load with scripts
# off: nothing of a download is ever run), and nothing of them is copied anywhere but into the model file.
#
# What is made of a download, in this order:
#   1. its objects are read with their own smooth and hard edges (the corners' normals), turned into the game's
#      frame (+x forward, +y up, +z to the right, metres, the origin on the road under the middle of the
#      wheelbase) and brought to real size;
#   2. what is not the vehicle goes: the ground, the author's text, flags, adverts, foreign plates, makers' badges
#      and lettering (each recipe below names them), and the engine where there is one;
#   3. every source material is given a class (CLASS): paint, second paint, chrome, glass, lamps, tyres, white
#      walls, wood, cloth, the rest as it is.  Pictures of the source are read at the corners and become corner
#      colours;
#   4. the mesh is decimated (Blender's collapse) and every triangle that cannot be seen from outside, from
#      5 degrees over the horizon and up, is taken out; through glass one sees in.  A triangle that is seen from
#      its back is turned, one seen from both sides is doubled.  This is repeated until the part is at its budget;
#   5. each corner takes its normal from the source's surface nearest to it, so a panel with a quarter of its
#      triangles still shades like the source, and a hard edge stays hard;
#   6. one wheel becomes the wheel part (origin at its centre, axle along z, outer face at +z), a far level is
#      made the same way with the wheels in place and the glass closed, a thin cover of snow is laid on what
#      looks up, and Norwegian plates are put on as the first kit does them.
# The corners carry the first kit's light for paint, chrome, glass and snow (drive_kit's finishes), so these
# vehicles look right beside those under the same Lambert material; the meta also names every zone with the
# source's colour, roughness and metalness for a reader that wants to give them materials of their own.

import math
import os
import re
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
import vgpm
import drive_kit as dk
from vgpm import hex_rgb

HERE = os.path.dirname(os.path.abspath(__file__))
BUDGET = {}
META = {}
NOTES = {}  # what the build found out about each vehicle, for the log and DRIVE-CARS-B.md

# The zone byte of a corner.  0, 1 and 2 are the first kit's (the reader tints 0 with `paint` and 2 with `second`
# and draws every other number as it is); the rest say what the surface is.
ZONE = {'paint': 0, 'solid': 1, 'second': 2, 'chrome': 3, 'glass': 4, 'lamp': 5, 'tail': 6, 'tyre': 7, 'white': 8, 'wood': 9, 'cloth': 10,
        'plate': 11, 'snow': 12}
# class: (zone, finish of drive_kit, fixed colour or None for the source's own)
CLASS = {
    'paint': ('paint', 'gloss', '#ffffff'),    # the body's colour: the game's tint, the source's as the default
    'second': ('second', 'gloss', '#ffffff'),  # wings, roof or band in a second colour
    'gloss': ('solid', 'gloss', None),         # enamel that is not recoloured
    'matt': ('solid', None, None),
    'chrome': ('chrome', 'chrome', '#c9ced6'),
    'glass': ('glass', 'glass', '#18202a'),
    'lamp': ('lamp', None, None),
    'tail': ('tail', None, None),
    'tyre': ('tyre', None, None),
    'white': ('white', None, None),
    'wood': ('wood', None, None),
    'cloth': ('cloth', None, None),
    'plate': ('plate', None, '#e6e3d8'),
    'snow': ('snow', 'snow', dk.SNOW),
}
ORDER = list(CLASS)  # a part's triangles lie in this order, so each zone is one run (`groups` in the meta)
SNOW_ON = ('paint', 'second', 'gloss', 'matt', 'cloth', 'chrome')
PLATE = (0.30, 0.10)  # a plate's width and height, as the first kit's
FAR_FROM = 40.0  # metres: beyond this the far level is meant
SNOW_DEEP, SNOW_EDGE = 0.022, 0.004

ELEVATIONS = (5, 12, 22, 35, 50, 70)


def directions():
    """From where a vehicle is looked at: all round, from 5 degrees over the horizon up to straight above."""
    out = []
    for k, e in enumerate(ELEVATIONS):
        for j in range(12):
            a = math.radians(30 * j + 15 * (k % 2))
            c = math.cos(math.radians(e))
            out.append((c * math.cos(a), math.sin(math.radians(e)), c * math.sin(a)))
    out.append((0.0, 1.0, 0.0))
    return np.array(out)


def wheel_directions():
    """A wheel turns, so it is looked at from every side but from well behind it."""
    out = []
    for i in range(14):
        e = math.asin(-1 + (2 * i + 1) / 14)
        for j in range(12):
            a = math.radians(30 * j + 15 * (i % 2))
            out.append((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    return np.array([d for d in out if d[2] > -0.3])


# ---------- the sources ----------

def find(name):
    tried = []
    folders = [os.environ['VGP_ASSETS']] if os.environ.get('VGP_ASSETS') else []
    d = HERE
    while True:
        folders += [os.path.join(d, 'Assets'), os.path.join(d, 'vikersund-gp', 'Assets')]
        up = os.path.dirname(d)
        if up == d:
            break
        d = up
    for f in folders:
        p = os.path.join(f, *name.split('/'))
        tried.append(p)
        if os.path.isfile(p):
            return p
    raise RuntimeError(f'drive_cars_b: {name} was not found. The downloads are not in the repository: put them in vikersund-gp/Assets/ '
                       f'(see DRIVE-CARS-B.md) or set VGP_ASSETS to the folder that holds them. Looked in: ' + '; '.join(tried[:4]) + ' ...')


def base(name):
    return re.sub(r'\.\d{3}$', '', name)


def norm(name):
    return re.sub(r'[^a-z0-9]', '', os.path.splitext(base(name))[0].lower())


DATA = ('objects', 'meshes', 'materials', 'images', 'textures', 'cameras', 'lights', 'curves', 'armatures', 'actions', 'collections', 'node_groups',
        'fonts', 'worlds')


def image_array(img, folder):
    """A picture of the source as numbers, at most 512 across: [row from the bottom][column] = r, g, b, a."""
    if img is None:
        return None
    if img.size[0] == 0 and os.path.isdir(folder):  # the file points into the author's own folders
        want = norm(img.name)
        for f in sorted(os.listdir(folder)):
            if norm(f) == want or norm(f).replace('dirty', '') == want:
                img.filepath = os.path.join(folder, f)
                img.reload()
                break
    w, h = img.size
    if not w:
        return None
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4).astype(np.float64)
    a = px[:, :, 3:4].copy()
    rgb = px[:, :, :3] * a
    while rgb.shape[0] > 512 and rgb.shape[0] % 2 == 0 and rgb.shape[1] % 2 == 0:
        rgb = rgb[0::2, 0::2] + rgb[1::2, 0::2] + rgb[0::2, 1::2] + rgb[1::2, 1::2]
        a = a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]
    n = (w // rgb.shape[1]) ** 2
    return np.concatenate((rgb / np.maximum(a, 1e-6), a / n), axis=2)


def material_info(m, folder, pictures):
    info = {'rgb': tuple(vgpm.linear_to_srgb(c) for c in m.diffuse_color[:3]), 'alpha': 1.0, 'metal': 0.0, 'rough': 0.5, 'image': None, 'cut': False}
    bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.use_nodes and m.node_tree else None
    if bsdf:
        def read(name):
            s = bsdf.inputs.get(name)
            if s is None:
                return None, None
            if s.is_linked:
                n = s.links[0].from_node
                return None, (n.image if n.type == 'TEX_IMAGE' else None)
            return s.default_value, None
        c, img = read('Base Color')
        if c is not None:
            info['rgb'] = tuple(vgpm.linear_to_srgb(x) for x in c[:3])
        info['image'] = image_array(img, folder)
        for key, name in (('alpha', 'Alpha'), ('metal', 'Metallic'), ('rough', 'Roughness')):
            x, i2 = read(name)
            if x is not None:
                info[key] = float(x)
            elif key == 'alpha' and i2 is not None:
                info['cut'] = True  # the picture's own alpha cuts the surface
            elif key == 'metal':
                info[key] = 1.0
    for part, file in pictures.items():  # a source whose material file is missing: the pictures by the material's name
        if part in m.name:
            info['image'] = image_array(bpy.data.images.load(os.path.join(folder, file)), folder)
    return info


def read_source(v):
    """The download as data: corners and triangles of every mesh object in the source's own frame (but world
    space), the triangles' objects and materials, and what each material is."""
    path = find(v['src'])
    folder = os.path.join(os.path.dirname(os.path.dirname(path)), 'textures')
    bpy.context.preferences.filepaths.use_scripts_auto_execute = False
    before = {c: set(getattr(bpy.data, c)) for c in DATA}
    kind = os.path.splitext(path)[1].lower()
    if kind == '.fbx':
        bpy.ops.import_scene.fbx(filepath=path, use_anim=False, use_custom_props=False)
    elif kind == '.obj':
        bpy.ops.wm.obj_import(filepath=path)
    else:
        with bpy.data.libraries.load(path, link=False) as (src, dst):
            dst.objects = list(src.objects)
        for o in dst.objects:
            if o is not None:
                bpy.context.scene.collection.objects.link(o)
    new = sorted((o for o in bpy.data.objects if o not in before['objects']), key=lambda o: o.name)
    for o in new:
        o.animation_data_clear()
        if o.data and hasattr(o.data, 'animation_data_clear'):
            o.data.animation_data_clear()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    V, T, N, UV, tobj, tmat, names, mnames = [], [], [], [], [], [], [], []
    at = 0
    nm = (lambda n: n) if v.get('exact') else base  # a file whose materials differ only in their number
    window = v.get('window')  # a file with several vehicles side by side: the one between these two x
    for o in new:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        nt = len(me.loop_triangles)
        if nt:
            co = np.empty(len(me.vertices) * 3)
            me.vertices.foreach_get('co', co)
            tv = np.empty(nt * 3, dtype=np.int32)
            me.loop_triangles.foreach_get('vertices', tv)
            tl = np.empty(nt * 3, dtype=np.int32)
            me.loop_triangles.foreach_get('loops', tl)
            tm = np.empty(nt, dtype=np.int32)
            me.loop_triangles.foreach_get('material_index', tm)
            cn = np.empty(len(me.loops) * 3, dtype=np.float32)
            me.corner_normals.foreach_get('vector', cn)
            M = np.array(o.matrix_world)
            R = M[:3, :3]
            world = co.reshape(-1, 3) @ R.T + M[:3, 3]
            if window and not window[0] <= (world[:, 0].min() + world[:, 0].max()) / 2 <= window[1]:
                ev.to_mesh_clear()
                continue
            tv, tl = tv.reshape(nt, 3), tl.reshape(nt, 3)
            if np.linalg.det(R) < 0:  # a mirrored object: its triangles turn the other way
                tv, tl = tv[:, ::-1], tl[:, ::-1]
            nrm = cn.reshape(-1, 3).astype(np.float64) @ np.linalg.inv(R)
            nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
            V.append(world)
            T.append(tv + at)
            N.append(nrm[tl])
            if me.uv_layers.active:
                uv = np.empty(len(me.loops) * 2, dtype=np.float32)
                me.uv_layers.active.data.foreach_get('uv', uv)
                UV.append(uv.reshape(-1, 2).astype(np.float64)[tl])
            else:
                UV.append(np.zeros((nt, 3, 2)))
            slots = [nm(m.name) if m else '-' for m in me.materials] or ['-']
            for s in slots:
                if s not in mnames:
                    mnames.append(s)
            tmat.append(np.array([mnames.index(slots[min(i, len(slots) - 1)]) for i in tm], dtype=np.int32))
            tobj.append(np.full(nt, len(names), dtype=np.int32))
            names.append(o.name)
            at += len(me.vertices)
        ev.to_mesh_clear()
    mats = {}
    for m in bpy.data.materials:
        if m not in before['materials'] and nm(m.name) not in mats:
            mats[nm(m.name)] = material_info(m, folder, v.get('pictures', {}))
    for c in DATA:  # nothing of the download stays in the scene
        for d in [d for d in getattr(bpy.data, c) if d not in before[c]]:
            getattr(bpy.data, c).remove(d)
    V = np.concatenate(V)
    yaw = math.radians(v.get('yaw', 0.0))  # round the source's z, to bring its front to -y
    if yaw:
        c, s = math.cos(yaw), math.sin(yaw)
        Rz = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        V = V @ Rz.T
        N = [n @ Rz.T for n in N]
    game = lambda p: np.stack((-p[..., 1], p[..., 2], -p[..., 0]), axis=-1)  # front -y, z up, right -x: the game's frame
    return {'V': game(V), 'T': np.concatenate(T), 'N': game(np.concatenate(N)), 'UV': np.concatenate(UV), 'obj': np.concatenate(tobj),
            'mat': np.concatenate(tmat), 'names': names, 'mnames': mnames, 'mats': mats}


# ---------- triangles ----------

def face_normals(P):
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    area = np.linalg.norm(n, axis=1)
    return n / np.maximum(area, 1e-20)[:, None], area / 2


def compact(V, T):
    used = np.unique(T)
    remap = np.full(len(V), -1, dtype=np.int64)
    remap[used] = np.arange(len(used))
    return V[used], remap[T]


def decimate(V, T, slot, UV, ratio):
    """Blender's collapse on a mesh with the triangles' materials and their places in the pictures."""
    V, T = compact(V, T)
    if ratio >= 0.999:
        return V, T, slot, UV
    me = bpy.data.meshes.new('b-work')
    me.from_pydata(np.stack((V[:, 0], -V[:, 2], V[:, 1]), axis=1).tolist(), [], T.tolist())
    me.update(calc_edges=True)
    me.polygons.foreach_set('material_index', slot.astype(np.int32))
    me.uv_layers.new(name='uv').data.foreach_set('uv', UV.reshape(-1).astype(np.float32))
    o = bpy.data.objects.new('b-work', me)
    bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE')
    d.decimate_type = 'COLLAPSE'
    d.ratio = ratio
    d.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m2 = ev.to_mesh()
    m2.calc_loop_triangles()
    nt = len(m2.loop_triangles)
    co = np.empty(len(m2.vertices) * 3)
    m2.vertices.foreach_get('co', co)
    tv = np.empty(nt * 3, dtype=np.int32)
    m2.loop_triangles.foreach_get('vertices', tv)
    tl = np.empty(nt * 3, dtype=np.int32)
    m2.loop_triangles.foreach_get('loops', tl)
    tm = np.empty(nt, dtype=np.int32)
    m2.loop_triangles.foreach_get('material_index', tm)
    uv = np.empty(len(m2.loops) * 2, dtype=np.float32)
    m2.uv_layers[0].data.foreach_get('uv', uv)
    co = co.reshape(-1, 3)
    out = (np.stack((co[:, 0], co[:, 2], -co[:, 1]), axis=1), tv.reshape(nt, 3).astype(np.int64), tm.astype(np.int64),
           uv.reshape(-1, 2).astype(np.float64)[tl.reshape(nt, 3)])
    ev.to_mesh_clear()
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    return out


def tree(V, T, more=None):
    verts, polys = V.tolist(), T.tolist()
    if more is not None:
        P = more.reshape(-1, 3)
        polys += (np.arange(len(P)).reshape(-1, 3) + len(verts)).tolist()
        verts += P.tolist()
    return BVHTree.FromPolygons(verts, polys, all_triangles=True)


def seen(V, T, solid, dirs, more=None):
    """For every triangle: can its front be seen from one of the directions, and its back?  `solid`: the
    triangles that hide what is behind them; `more`: other things in the way, as (n, 3, 3)."""
    P = V[T]
    fn, _ = face_normals(P)
    bvh = tree(V, T[solid], more)
    cen = P.mean(axis=1)
    S = np.concatenate((cen[:, None], 0.6 * P + 0.4 * cen[:, None], 0.42 * P + 0.42 * P[:, [1, 2, 0]] + 0.16 * P[:, [2, 0, 1]],
                        0.9 * P + 0.1 * cen[:, None]), axis=1).tolist()
    dots = (fn @ dirs.T).tolist()
    D = [tuple(d) for d in dirs.tolist()]
    F = fn.tolist()
    ray = bvh.ray_cast
    front, back = np.zeros(len(T), dtype=bool), np.zeros(len(T), dtype=bool)
    for i in range(len(T)):
        nx, ny, nz = F[i]
        dd = dots[i]
        fd = [D[j] for j in range(len(D)) if dd[j] > 0.03]
        bd = [D[j] for j in range(len(D)) if dd[j] < -0.03]
        for k, (x, y, z) in enumerate(S[i]):
            o = (x + nx * 1e-3, y + ny * 1e-3, z + nz * 1e-3)
            for d in fd:
                if ray(o, d)[0] is None:
                    front[i] = True
                    break
            if front[i]:
                break
        for x, y, z in S[i][:2]:
            o = (x - nx * 1e-3, y - ny * 1e-3, z - nz * 1e-3)
            for d in bd:
                if ray(o, d)[0] is None:
                    back[i] = True
                    break
            if back[i]:
                break
    return front, back


def normals_from(src, V, T):
    """Each corner's normal: the source's, where its surface is nearest (asked a little inside the corner's own
    triangle, so that a hard edge keeps its two sides)."""
    P = V[T]
    fn, _ = face_normals(P)
    Q = (0.86 * P + 0.14 * P.mean(axis=1, keepdims=True)).reshape(-1, 3)
    near = src['bvh'].find_nearest
    idx, loc = np.zeros(len(Q), dtype=np.int64), Q.copy()
    for i, q in enumerate(Q.tolist()):
        hit = near(q)
        if hit[0] is not None:
            idx[i] = hit[2]
            loc[i] = hit[0]
    tri = src['V'][src['T'][idx]]
    v0, v1, v2 = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0], loc - tri[:, 0]
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-20)
    w1 = np.clip((d11 * d20 - d01 * d21) / den, 0, 1)
    w2 = np.clip((d00 * d21 - d01 * d20) / den, 0, 1)
    w0 = np.clip(1 - w1 - w2, 0, 1)
    sn = src['N'][idx]
    n = w0[:, None] * sn[:, 0] + w1[:, None] * sn[:, 1] + w2[:, None] * sn[:, 2]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    flat = np.repeat(fn, 3, axis=0)
    bad = (n * flat).sum(1) < 0.2  # the source's inner skin, or a face the collapse has turned: the triangle's own
    n[bad] = flat[bad]
    return n.reshape(-1, 3, 3)


def shared_normals(T, N, cos=0.93):
    """Corners that meet at a point and look nearly the same way get one normal, so the file can share them."""
    N = N.copy()
    flat_t, flat_n = T.reshape(-1), N.reshape(-1, 3)
    order = np.argsort(flat_t, kind='stable')
    starts = np.flatnonzero(np.r_[True, flat_t[order][1:] != flat_t[order][:-1], True])
    for a, b in zip(starts[:-1], starts[1:]):
        ids = order[a:b]
        if len(ids) < 2:
            continue
        left = list(ids)
        while left:
            seed = flat_n[left[0]]
            group = [i for i in left if float(flat_n[i] @ seed) > cos]
            mean = flat_n[group].sum(axis=0)
            mean /= max(float(np.linalg.norm(mean)), 1e-12)
            flat_n[group] = mean
            left = [i for i in left if i not in group]
    return N


def sample(img, uv):
    h, w = img.shape[:2]
    x = np.floor(uv[..., 0] * w).astype(np.int64) % w
    y = np.floor(uv[..., 1] * h).astype(np.int64) % h
    return img[y, x]


def hex_of(rgb):
    return '#' + ''.join(f'{int(round(max(0.0, min(1.0, c)) * 255)):02x}' for c in rgb)


# ---------- one vehicle ----------

def prepare(v):
    """The source in the game's frame and at real size, without what is not the vehicle, each triangle with its
    class rule; the wheels found."""
    src = read_source(v)
    V, T = src['V'], src['T']
    names, mnames, mats = list(src['names']), src['mnames'], src['mats']
    if v.get('wheel_mat'):  # one object with its wheels in it: what hangs together of the wheels' material and stands on the road is a wheel
        pick = np.flatnonzero(np.isin(src['mat'], [i for i, m in enumerate(mnames) if v['wheel_mat'] in m]))
        parent = {}

        def root(i):
            while parent.setdefault(i, i) != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i
        key = {}
        for i, pnt in enumerate(np.round(V, 3).tolist()):
            key.setdefault(tuple(pnt), i)
        weld = np.array([key[tuple(pnt)] for pnt in np.round(V, 3).tolist()])
        for a, b, c in weld[T[pick]].tolist():
            ra = root(a)
            parent[root(b)] = ra
            parent[root(c)] = ra
        roots = np.array([root(a) for a in weld[T[pick, 0]].tolist()])
        ground = V[np.unique(T[pick])][:, 1].min()
        mid = (V[:, 0].min() + V[:, 0].max()) / 2
        size = V[:, 1].max() - V[:, 1].min()
        pieces = {}
        for r in np.unique(roots):
            pts = V[np.unique(T[pick[roots == r]])]
            pieces[r] = ((pts.min(axis=0) + pts.max(axis=0)) / 2, pts.min(axis=0), pts.max(axis=0))
        tyres = [r for r, (c, lo, hi) in pieces.items() if lo[1] < ground + 0.02 * size and hi[1] - lo[1] > 0.2 * size]
        obj = src['obj'].copy()
        v = dict(v, wheels=[])
        for r in tyres:  # a tyre and what lies inside its circle
            c, lo, hi = pieces[r]
            rad = (hi[1] - lo[1]) / 2
            inside = [q for q, (cq, _, _) in pieces.items() if abs(cq[0] - c[0]) < rad and abs(cq[1] - c[1]) < rad and abs(cq[2] - c[2]) < rad]
            names.append(f'wheel{len(v["wheels"])}')
            obj[pick[np.isin(roots, inside)]] = len(names) - 1
            v['wheels'].append(names[-1])
        v['wheels'].sort(key=lambda n: (pieces[tyres[int(n[5:])]][0][0], -pieces[tyres[int(n[5:])]][0][2]))
        src['obj'] = obj
    rules = []  # per (object, material): what its triangles become
    keys = {}
    slot = np.zeros(len(T), dtype=np.int64)
    pair = src['obj'] * len(mnames) + src['mat']
    drop = np.zeros(len(T), dtype=bool)
    unknown = set()
    for p in np.unique(pair):
        o, m = names[p // len(mnames)], mnames[p % len(mnames)]
        rule = v.get('objects', {}).get(o)
        if rule is None:
            rule = v.get('objects', {}).get(base(o))
        if rule is None:
            rule = v['mats'].get((o, m), v['mats'].get(m))
        if rule is None and 'default' in v:
            rule = v['default'](m)
        if rule is None:
            unknown.add(m)
            rule = 'matt'
        if rule == 'drop':
            drop |= pair == p
            continue
        key = (m, rule if isinstance(rule, (str, tuple)) else id(rule))
        if key not in keys:
            keys[key] = len(rules)
            rules.append((m, rule))
        slot[pair == p] = keys[key]
    if unknown:
        print(f"[drive-cars-b] {v['name']}: materials without a rule, taken as they are: {sorted(unknown)}")
    P = V[T]
    _, area = face_normals(P)
    keep = ~drop & (area > 1e-12)
    wheel_objs = [names.index(n) for n in v.get('wheels', [])]
    is_wheel = np.isin(src['obj'], wheel_objs)
    body = keep & ~is_wheel
    lo, hi = V[np.unique(T[keep])].min(axis=0), V[np.unique(T[keep])].max(axis=0)
    blo, bhi = V[np.unique(T[body])].min(axis=0), V[np.unique(T[body])].max(axis=0)
    scale = v['scale'] if 'scale' in v else v['length'] / (bhi[0] - blo[0])
    wheels = []
    for k in wheel_objs + [names.index(n) for n in v.get('rear_fixed', [])]:
        pts = V[np.unique(T[src['obj'] == k])]
        wheels.append(((pts.min(axis=0) + pts.max(axis=0)) / 2, pts.max(axis=0) - pts.min(axis=0)))
    if wheels:
        xs = sorted(c[0] for c, _ in wheels)
        mid = (np.mean(xs[:2]) + np.mean(xs[-2:])) / 2 if len(xs) >= 4 else np.mean(xs)
        origin = np.array([mid, min(c[1] - s[1] / 2 for c, s in wheels), np.mean([c[2] for c, _ in wheels])])
    else:
        origin = np.array([(blo[0] + bhi[0]) / 2, lo[1], (blo[2] + bhi[2]) / 2])
    origin += np.array(v.get('shift', (0.0, 0.0, 0.0))) / scale
    V = (V - origin) * scale
    for prefix, k in v.get('narrow', []):  # bogies brought to the game's gauge
        ids = np.unique(T[np.isin(src['obj'], [i for i, n in enumerate(names) if n.startswith(prefix)])])
        V[ids, 2] *= k
    if 'squash' in v:  # a collector folded down to the game's wire
        y0, top = v['squash']
        up = V[:, 1] > y0
        V[up, 1] = y0 + (V[up, 1] - y0) * (top - y0) / (V[np.unique(T[keep]), 1].max() - y0)
    signs = []
    for n in v.get('signs', []):
        pts = V[np.unique(T[src['obj'] == names.index(n)])]
        signs.append((pts.min(axis=0), pts.max(axis=0)))
    out = {'V': V, 'T': T, 'N': src['N'], 'UV': src['UV'], 'slot': slot, 'obj': src['obj'], 'keep': keep, 'body': body, 'rules': rules, 'mats': mats,
           'names': names, 'scale': scale, 'wheels': [((c - origin) * scale, s * scale) for c, s in wheels[:len(wheel_objs)]], 'wheel_objs': wheel_objs, 'signs': signs,
           'axles': sorted({round(float((c[0] - origin[0]) * scale), 3) for c, _ in wheels}, reverse=True)}
    return out


def colours(src, slot, UV):
    """Per triangle its class, per corner its colour (0 to 1, sRGB), from the rules and the source's materials."""
    cls = np.empty(len(slot), dtype=object)
    col = np.zeros((len(slot), 3, 3))
    for k, (m, rule) in enumerate(src['rules']):
        pick = np.flatnonzero(slot == k)
        if not len(pick):
            continue
        info = src['mats'].get(m, {'rgb': (0.5, 0.5, 0.5), 'image': None})
        fixed = None
        if isinstance(rule, tuple):
            rule, fixed = rule
        if info.get('image') is not None and fixed is None:
            uv = UV[pick]
            uv = 0.7 * uv + 0.3 * uv.mean(axis=1, keepdims=True)
            px = sample(info['image'], uv)
            col[pick] = px[..., :3]
            if callable(rule):
                mean = px[..., :3].mean(axis=1)
                cls[pick] = [rule(tuple(c)) for c in mean.tolist()]
            else:
                cls[pick] = rule
            if info.get('cut'):
                gone = pick[px[..., 3].mean(axis=1) < 0.5]
                cls[gone] = 'drop'
        else:
            name = rule(info['rgb']) if callable(rule) else rule
            cls[pick] = name
            col[pick] = hex_rgb(fixed) if fixed else info['rgb']
    for name, (_, _, fixed) in CLASS.items():
        if fixed:
            col[cls == name] = hex_rgb(fixed)
    return cls, col


def level(src, pick, target, dirs, more=None, closed=False, tag=''):
    """The picked triangles decimated and without what cannot be seen, at about `target` triangles: their
    corners, normals, classes and colours as loose triangles."""
    slot, UV = src['slot'][pick], src['UV'][pick]
    whole = np.isin(slot, [k for k, (m, rule) in enumerate(src['rules']) if (rule[0] if isinstance(rule, tuple) else rule) in ('glass', 'lamp', 'tail')])
    if whole.sum() > 0.2 * len(slot) or whole.sum() > 0.4 * target:
        whole[:] = False
    Vw, Tw = compact(src['V'], src['T'][pick][whole])  # panes and lamps are few and flat: the collapse would only lose them
    V, T = compact(src['V'], src['T'][pick][~whole])
    sw, uvw, slot, UV = slot[whole], UV[whole], slot[~whole], UV[~whole]
    target -= len(Tw)
    ratio = min(1.0, 1.7 * target / len(T))
    for step in range(5):
        v2, t2, s2, uv2 = decimate(V, T, slot, UV, ratio)
        t2, s2, uv2 = np.concatenate((t2, Tw + len(v2))), np.concatenate((s2, sw)), np.concatenate((uv2, uvw))
        v2 = np.concatenate((v2, Vw))
        fn, area = face_normals(v2[t2])
        ok = area > 1e-10
        t2, s2, uv2 = t2[ok], s2[ok], uv2[ok]
        cls, col = colours(src, s2, uv2)
        mid = v2[t2].mean(axis=1)
        for names, lo, hi in src.get('cut', []):  # lettering that is part of a larger object: what lies in a box
            cls[np.isin(cls, names) & (mid > np.array(lo)).all(axis=1) & (mid < np.array(hi)).all(axis=1)] = 'drop'
        live = cls != 'drop'
        t2, s2, uv2, cls, col = t2[live], s2[live], uv2[live], cls[live], col[live]
        glass = cls == 'glass'
        front, back = seen(v2, t2, np.ones(len(t2), dtype=bool) if closed else ~glass, dirs, more)
        both = glass & front & back  # a pane is drawn once: from the side that looks out of the vehicle
        tri = v2[t2[both]]
        out = tri.mean(axis=1) * np.array([1.0, 0.0, 1.0])
        out[:, 0] -= v2[:, 0].mean()
        inward = (face_normals(tri)[0] * out).sum(axis=1) < 0
        front[np.flatnonzero(both)[inward]] = False
        back[np.flatnonzero(both)[~inward]] = False
        n = int(front.sum() + back.sum())
        print(f'[drive-cars-b]   {tag} ratio {ratio:.3f}: {len(t2)} triangles, {n} seen')
        if abs(n - target - len(Tw)) <= 0.04 * target or (ratio >= 0.999 and n <= target + len(Tw)):
            break
        ratio = min(1.0, ratio * target / max(n - len(Tw), 1))
    N = normals_from(src, v2, t2)
    P = v2[t2]
    f, b = np.flatnonzero(front), np.flatnonzero(back)
    Tn = np.concatenate((t2[f], t2[b][:, ::-1] + len(v2)))  # a doubled triangle gets corners of its own
    Nn = shared_normals(Tn, np.concatenate((N[f], -N[b][:, ::-1])))
    return {'P': np.concatenate((P[f], P[b][:, ::-1])), 'N': Nn, 'cls': np.concatenate((cls[f], cls[b])),
            'col': np.concatenate((col[f], col[b][:, ::-1])), 'ratio': ratio}


def join_levels(*parts):
    parts = [p for p in parts if p is not None and len(p['P'])]
    return {k: np.concatenate([p[k] for p in parts]) for k in ('P', 'N', 'cls', 'col')}


def moved(L, at=(0.0, 0.0, 0.0), turned=False):
    """A level's triangles at another place; `turned`: half a turn round y (a wheel for the other side)."""
    s = np.array([-1.0, 1.0, -1.0]) if turned else np.ones(3)
    return {'P': L['P'] * s + np.array(at), 'N': L['N'] * s, 'cls': L['cls'], 'col': L['col']}


def quad(corners, normal, name, colour=None):
    c = np.array(corners, dtype=float)
    if np.cross(c[1] - c[0], c[2] - c[0]) @ np.array(normal, dtype=float) < 0:
        c = c[::-1]
    P = np.array([[c[0], c[1], c[2]], [c[0], c[2], c[3]]])
    rgb = hex_rgb(colour or CLASS[name][2])
    return {'P': P, 'N': np.tile(np.array(normal, dtype=float), (2, 3, 1)), 'cls': np.array([name, name], dtype=object), 'col': np.tile(np.array(rgb), (2, 3, 1))}


def snow_cover(L, most):
    """A thin cover of snow on what looks up and has the sky over it: thinner still at its edges."""
    P, cls = L['P'], L['cls']
    fn, area = face_normals(P)
    solid = tree(P.reshape(-1, 3), np.arange(len(P) * 3).reshape(-1, 3))
    cen = P.mean(axis=1)
    top = np.flatnonzero((fn[:, 1] > 0.87) & np.isin(cls, SNOW_ON))
    pts = np.concatenate((cen[:, None], 0.6 * P + 0.4 * cen[:, None]), axis=1)

    def sky(x, y, z):  # free sky over a point; ribs, rails and doubled skins a hand's width above do not count
        top_y = y + 0.14
        for _ in range(6):
            hit = solid.ray_cast((x, y + 2e-3, z), (0.0, 1.0, 0.0))
            if hit[0] is None:
                return True
            if hit[0][1] > top_y:
                return False
            y = hit[0][1]
        return False
    top = np.array([i for i in top if any(sky(*q) for q in pts[i].tolist())], dtype=np.int64)
    if not len(top):
        return None
    pts = P[top].reshape(-1, 3)
    uniq, inv = np.unique(np.round(pts, 4), axis=0, return_inverse=True)
    T = inv.reshape(-1, 3)
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    # patches: what hangs together; the small ones are left bare
    parent = np.arange(len(uniq))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a, b, c in T.tolist():
        ra, rb, rc = root(a), root(b), root(c)
        parent[rb] = ra
        parent[root(rc)] = ra
    roots = np.array([root(i) for i in T[:, 0].tolist()])
    _, ar = face_normals(uniq[T])
    big = [r for r in np.unique(roots) if ar[roots == r].sum() > 0.12]
    T = T[np.isin(roots, big)]
    if not len(T):
        return None
    ratio = min(1.0, most / len(T))
    v2, t2, _, _ = decimate(uniq, T, np.zeros(len(T), dtype=np.int64), np.zeros((len(T), 3, 2)), ratio)
    fn, area = face_normals(v2[t2])
    t2, fn, area = t2[area > 1e-9], fn[area > 1e-9], area[area > 1e-9]
    vn = np.zeros_like(v2)
    for k in range(3):
        np.add.at(vn, t2[:, k], fn * area[:, None])
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    edges = np.sort(np.concatenate((t2[:, [0, 1]], t2[:, [1, 2]], t2[:, [2, 0]])), axis=1)
    ue, count = np.unique(edges, axis=0, return_counts=True)
    rim = np.zeros(len(v2), dtype=bool)
    rim[ue[count == 1].reshape(-1)] = True
    v2 = v2 + vn * np.where(rim, SNOW_EDGE, SNOW_DEEP)[:, None]
    P2 = v2[t2]
    fn, _ = face_normals(P2)
    N = shared_normals(t2, np.repeat(fn[:, None], 3, axis=1), cos=0.5)
    return {'P': P2, 'N': N, 'cls': np.full(len(t2), 'snow', dtype=object), 'col': np.tile(np.array(hex_rgb(dk.SNOW)), (len(t2), 3, 1))}


def plain_wheel(W, r, w, n=12):
    """A wheel for the far level: a tyre and a disc in the near wheel's colours, 60 triangles."""
    cen = W['P'].mean(axis=1)
    rad = np.hypot(cen[:, 0], cen[:, 1])
    _, area = face_normals(W['P'])
    col = W['col'].mean(axis=1)
    mean = lambda pick: (col[pick] * area[pick, None]).sum(axis=0) / max(area[pick].sum(), 1e-9)
    inner = (rad < 0.62 * r) & (cen[:, 2] > 0)
    kinds = sorted(set(W['cls'][inner].tolist()), key=lambda c: -area[inner & (W['cls'] == c)].sum())
    kind = kinds[0] if kinds else 'matt'  # what most of the disc is: a painted disc takes the game's tint at this level too
    tyre, disc = mean(rad > 0.8 * r), mean(inner & (W['cls'] == kind))
    ring = [(math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)) for k in range(n + 1)]
    P, C, cls = [], [], []
    for (c0, s0), (c1, s1) in zip(ring[:-1], ring[1:]):
        a, b = (r * c0, r * s0), (r * c1, r * s1)
        ai, bi = (0.68 * r * c0, 0.68 * r * s0), (0.68 * r * c1, 0.68 * r * s1)
        for tri, colour, name in (([(*a, -w / 2), (*b, -w / 2), (*b, w / 2)], tyre, 'tyre'), ([(*a, -w / 2), (*b, w / 2), (*a, w / 2)], tyre, 'tyre'),
                                  ([(*a, w / 2), (*b, w / 2), (*bi, w / 2)], tyre, 'tyre'), ([(*a, w / 2), (*bi, w / 2), (*ai, w / 2)], tyre, 'tyre'),
                                  ([(*ai, w / 2), (*bi, w / 2), (0.0, 0.0, w / 2)], disc, kind)):
            P.append(tri)
            C.append([colour] * 3)
            cls.append(name)
    P = np.array(P)
    fn, _ = face_normals(P)
    N = np.repeat(fn[:, None], 3, axis=1)
    side = np.abs(fn[:, 2]) < 0.5
    N[side] = P[side] * np.array([1.0, 1.0, 0.0])
    N[side] /= np.linalg.norm(N[side], axis=2, keepdims=True)
    return {'P': P, 'N': N, 'cls': np.array(cls, dtype=object), 'col': np.array(C)}


def blobs(P):
    """What hangs together of some triangles: (area, middle, lowest corner, highest corner) of each piece."""
    if not len(P):
        return []
    uniq, inv = np.unique(np.round(P.reshape(-1, 3), 3), axis=0, return_inverse=True)
    T = inv.reshape(-1, 3)
    parent = list(range(len(uniq)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a, b, c in T.tolist():
        ra = root(a)
        parent[root(b)] = ra
        parent[root(c)] = ra
    roots = np.array([root(i) for i in T[:, 0].tolist()])
    _, area = face_normals(P)
    out = []
    for r in np.unique(roots):
        pts = P[roots == r].reshape(-1, 3)
        out.append((float(area[roots == r].sum()), (pts.min(axis=0) + pts.max(axis=0)) / 2, pts.min(axis=0), pts.max(axis=0)))
    return sorted(out, key=lambda b: -b[0])


def part(name, L):
    """A part of the file from loose triangles in the game's frame, its triangles in the order of the zones and
    its corners lit as the first kit lights them."""
    order = np.argsort(np.array([ORDER.index(c) for c in L['cls']]), kind='stable')
    P, N, cls, col = L['P'][order], L['N'][order], L['cls'][order], L['col'][order]
    uv = L['uv'][order] if 'uv' in L else None
    m = len(P)
    me = bpy.data.meshes.new(name)
    flat = P.reshape(-1, 3)
    me.from_pydata(np.stack((flat[:, 0], -flat[:, 2], flat[:, 1]), axis=1).tolist(), [], np.arange(m * 3).reshape(m, 3).tolist())
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(m, dtype=bool))
    present = [c for c in ORDER if c in set(cls.tolist())]
    for c in present:
        zone, finish, _ = CLASS[c]
        mat = vgpm.material(f'drive-b-{c}', 'solid', '#808080')
        mat['zone'] = ZONE[zone]
        if finish:
            mat['finish'] = finish
        me.materials.append(mat)
    me.polygons.foreach_set('material_index', np.array([present.index(c) for c in cls], dtype=np.int32))
    if uv is not None:
        me.uv_layers.new(name='uv').data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
    nf = N.reshape(-1, 3)
    me.normals_split_custom_set(np.stack((nf[:, 0], -nf[:, 2], nf[:, 1]), axis=1).tolist())
    att = me.color_attributes.new('baked', 'FLOAT_COLOR', 'CORNER')
    out = np.ones((m * 3, 4), dtype=np.float32)
    rgb = col.reshape(-1, 3).tolist()
    pos, nor = flat.tolist(), nf.tolist()
    for i in range(m):
        zone, finish, _ = CLASS[cls[i]]
        fn = dk.FINISH.get(finish)
        if fn:
            for k in range(3 * i, 3 * i + 3):
                rgb[k] = fn(rgb[k], nor[k], pos[k], ZONE[zone])
    c = np.clip(np.array(rgb, dtype=np.float64), 0.0, 1.0)
    out[:, :3] = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    att.data.foreach_set('color', out.ravel())
    me.color_attributes.active_color = att
    me.color_attributes.render_color_index = me.color_attributes.find('baked')
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def groups(o):
    """The runs of triangles of one zone, as the file has them: [[zone, first triangle, count], ...]."""
    corners, tris = vgpm.triangles(o)
    out = []
    for i, t in enumerate(tris):
        z = corners[t[0]][3]
        if out and out[-1][0] == z:
            out[-1][2] += 1
        else:
            out.append([z, i, 1])
    return out, len(tris)


def zone_table(src, L):
    """What each zone of a vehicle is made of in the source: colour, roughness, metalness (and how clear)."""
    out = {}
    for name in ORDER:
        if name not in set(L['cls'].tolist()):
            continue
        zone, finish, fixed = CLASS[name]
        best = None
        for m, rule in src['rules']:
            r = rule[0] if isinstance(rule, tuple) else rule
            if r == name or (callable(r) and name in ('tyre', 'white', 'wood', 'lamp', 'tail', 'matt', 'cloth')):
                info = src['mats'].get(m)
                if info and (best is None or r == name):
                    best = (m, info, rule)
                    if r == name:
                        break
        e = {'zone': ZONE[zone]}
        if best:
            m, info, rule = best
            rgb = hex_rgb(rule[1]) if isinstance(rule, tuple) else info['rgb']
            if info.get('image') is None or isinstance(rule, tuple):
                e['colour'] = hex_of(rgb)
            e['roughness'] = round(info['rough'], 3)
            e['metalness'] = round(info['metal'], 3)
            if name in ('glass', 'lamp'):
                e['opacity'] = round(info['alpha'], 3)
        out[name] = e
    return out


def build_vehicle(v):
    name = v['name']
    print(f"[drive-cars-b] {name}: {v['src']}")
    src = prepare(v)
    src['bvh'] = tree(src['V'], src['T'])
    src['cut'] = v.get('cut', [])
    dirs = directions()
    parts, note = {}, {'scale': round(src['scale'], 4)}
    # the wheel: the first one named is the pattern
    wheel, places, wheel_far = None, [], None
    if src['wheels']:
        c0, s0 = src['wheels'][0]
        pick = src['keep'] & (src['obj'] == src['wheel_objs'][0])
        one = dict(src, V=src['V'] - c0, N=src['N'])
        ids = np.unique(src['T'][pick])
        xz = one['V'][ids][:, [0, 2]]
        w, vec = np.linalg.eigh(np.cov((xz - xz.mean(axis=0)).T))
        ax = vec[:, 0] * (1 if vec[1, 0] > 0 else -1)  # the axle: where the wheel is thinnest
        if abs(ax[0]) > 0.02:  # a steered wheel: turned straight
            R = np.array([[ax[1], 0.0, -ax[0]], [0.0, 1.0, 0.0], [ax[0], 0.0, ax[1]]])
            one['V'], one['N'] = one['V'] @ R.T, one['N'] @ R.T
            pts = one['V'][ids]
            s0 = pts.max(axis=0) - pts.min(axis=0)
        left = c0[2] < 0
        if left:
            one['V'] = one['V'] * np.array([-1.0, 1.0, -1.0])
            one['N'] = one['N'] * np.array([-1.0, 1.0, -1.0])
        one['bvh'] = tree(one['V'], one['T'])
        wheel = level(one, pick, v['wheel'], wheel_directions(), tag='wheel')
        radius = float(s0[1] / 2)
        wheel_far = plain_wheel(wheel, radius, float(s0[2]))
        places = sorted(([float(c[0]), radius, float(c[2])] for c, _ in src['wheels']), key=lambda p: (-p[0], -p[2]))
        axles = sorted({round(p[0], 2) for p in places}, reverse=True)
        places = [[float(np.mean([q[0] for q in places if abs(q[0] - p[0]) < 0.3])), p[1], p[2]] for p in places]  # one x for an axle
        zs = float(np.mean([abs(p[2]) for p in places]))
        for p in places:
            p[2] = math.copysign(float(np.mean([abs(q[2]) for q in places if abs(q[0] - p[0]) < 0.3])), p[2])
        parts[name + 'Wheel'] = part(name + 'Wheel', wheel)
    stood = [moved(wheel, p, p[2] < 0) for p in places] if wheel else []
    in_way = np.concatenate([w['P'] for w in stood]) if stood else None
    near = level(src, src['body'], v['near'], dirs, more=in_way, tag='near')
    far = level(src, src['body'], v['far'], dirs, more=in_way, closed=True, tag='far')
    # plates: where a ray from in front (or behind) meets the vehicle
    solid = tree(near['P'].reshape(-1, 3), np.arange(len(near['P']) * 3).reshape(-1, 3))
    plates, extra = [], []
    for towards, y, z in v.get('plates', []):
        hit = solid.ray_cast((towards * 60.0, y, z), (-float(towards), 0.0, 0.0))
        if hit[0] is None:
            continue
        x = hit[0][0] + towards * 0.012
        w, h = PLATE
        extra.append(quad([(x, y - h / 2, z - w / 2), (x, y - h / 2, z + w / 2), (x, y + h / 2, z + w / 2), (x, y + h / 2, z - w / 2)], (towards, 0, 0), 'plate'))
        plates.append({'at': [x, y, z], 'towards': towards, 'size': [w, h]})
    for towards, y0, y1, z0, z1, kind in v.get('cover', []):  # a plain plate over lettering that is pressed into the body
        hit = solid.ray_cast((towards * 60.0, (y0 + y1) / 2, (z0 + z1) / 2), (-float(towards), 0.0, 0.0))
        x = hit[0][0] + towards * 0.015
        extra.append(quad([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], (towards, 0, 0), kind))
    near = join_levels(near, *extra)
    far = join_levels(far, *extra, *[moved(wheel_far, p, p[2] < 0) for p in places])
    snow = snow_cover(near, v.get('snow', 320))
    if os.environ.get('VGP_B_LOOK'):  # for finding lettering: the pieces of a class in a box, 'class,x0,y0,z0,x1,y1,z1'
        q = os.environ['VGP_B_LOOK'].split(',')
        lo, hi = np.array(q[1:4], dtype=float), np.array(q[4:7], dtype=float)
        for a, mid, blo, bhi, kind in [b for c in ORDER if q[0] in ('*', c) for b in [x + (c,) for x in blobs(near['P'][near['cls'] == c])]]:
            if (mid > lo).all() and (mid < hi).all():
                print(f'[drive-cars-b]   piece {kind} {a:.4f} m2 at {np.round(mid, 3).tolist()} from {np.round(blo, 3).tolist()} to {np.round(bhi, 3).tolist()}')
    boards = []
    for lo, hi in src['signs']:  # a blank board the game letters: the whole picture on each
        k = int(np.argmin(hi - lo)) if hi[0] - lo[0] > 0.02 else 0
        k = 0 if k == 1 else k
        mid = (lo + hi) / 2
        n = np.zeros(3)
        n[k] = 1.0 if mid[k] > 0 else -1.0
        right = np.cross((0.0, 1.0, 0.0), n)
        w = float(abs(right @ (hi - lo)))
        c = mid + n * ((hi - lo)[k] / 2 + 0.01)
        a, b = c - right * w / 2, c + right * w / 2
        q = quad([(a[0], lo[1], a[2]), (b[0], lo[1], b[2]), (b[0], hi[1], b[2]), (a[0], hi[1], a[2])], n, 'matt', '#f4f0e2')
        q['uv'] = np.array([[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]], dtype=float)
        if not np.allclose(q['P'][0, 1], (b[0], lo[1], b[2])):
            q['uv'] = np.array([[[0, 1], [1, 1], [1, 0]], [[0, 1], [1, 0], [0, 0]]], dtype=float)
        boards.append((q, {'at': [float(x) for x in c], 'size': [w, float(hi[1] - lo[1])], 'normal': [float(x) for x in n]}))
    if boards:
        sign = {k: np.concatenate([q[k] for q, _ in boards]) for k in ('P', 'N', 'cls', 'col', 'uv')}
        parts[name + 'Sign'] = part(name + 'Sign', sign)
    parts[name] = part(name, near)
    parts[name + 'Far'] = part(name + 'Far', far)
    if snow:
        parts[name + 'Snow'] = part(name + 'Snow', snow)
    # the meta
    pts = np.concatenate([near['P'].reshape(-1, 3)] + [w['P'].reshape(-1, 3) for w in stood])
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    reach = max(abs(lo[2]), abs(hi[2]))  # with the mirrors
    _, ar = face_normals(near['P'])
    az = np.abs(near['P'][:, :, 2]).max(axis=1)
    order = np.argsort(az)
    half = float(az[order][np.searchsorted(np.cumsum(ar[order]), 0.997 * ar.sum())])  # the body: mirrors and door handles are next to no surface
    half = max(half, max([float(np.abs(w['P'][:, :, 2]).max()) for w in stood] or [0.0]))
    e = {'what': v['what'], 'part': name, 'far': name + 'Far', 'farFrom': FAR_FROM, 'parts': {'snow': name + 'Snow'} if snow else {},
         'size': [hi[0] - lo[0], 2 * half, hi[1]], 'front': hi[0], 'rear': lo[0], 'widthOver': 2 * reach}
    if boards:
        e['parts']['sign'] = name + 'Sign'
        e['signs'] = [b for _, b in boards]
    if places:
        xs = src['axles']
        e.update({'axles': xs, 'wheelbase': xs[0] - xs[-1], 'track': 2 * float(np.mean([abs(p[2]) for p in places])),
                  'wheel': {'part': name + 'Wheel', 'radius': places[0][1], 'width': float(src['wheels'][0][1][2]), 'at': places}})
    lamps = {}
    for key, cname, sign in (('head', 'lamp', 1), ('tail', 'tail', -1)):
        found = [b for b in blobs(near['P'][near['cls'] == cname]) if b[1][0] * sign > 0 and b[1][2] > 0.15]
        if key in v:
            lamps[key] = [list(v[key]), [v[key][0], v[key][1], -v[key][2]]]
        elif found:
            a, mid, blo, bhi = found[0]
            x = bhi[0] if sign > 0 else blo[0]
            lamps[key] = [[x, mid[1], mid[2]], [x, mid[1], -mid[2]]]
    e['lamps'] = lamps
    if v.get('tram'):
        up = near['P'].reshape(-1, 3)
        up = up[up[:, 1] > hi[1] - 0.25]
        e.update({'gauge': 1.435, 'wheel': {'part': None, 'radius': 0.0, 'width': 0.0, 'at': []},
                  'collector': {'at': [float(up[:, 0].mean()), float(hi[1]), 0.0], 'top': float(hi[1]), 'width': float(up[:, 2].max() - up[:, 2].min())}})
        e.update(v['tram'])
    e['plates'] = plates
    e['box'] = [[lo[0], 0.0, -half], [hi[0], hi[1], half]]
    zt = zone_table(src, join_levels(near, wheel))
    for key in ('paint', 'second'):
        if key in zt:
            e[key] = v.get(key + 'Colour', zt[key].get('colour'))
            zt[key]['colour'] = e[key]
    e['zones'] = zt
    tris = {}
    for pname, key in ((name, 'near'), (name + 'Wheel', 'wheel'), (name + 'Snow', 'snow'), (name + 'Far', 'far')):
        if pname in parts:
            g, n = groups(parts[pname])
            tris[key] = n
            if key in ('near', 'far', 'wheel'):
                e.setdefault('groups', {})[key] = g
            BUDGET[pname] = int(v.get(key, 320) * 1.12 + (len(places) * 60 + 8 if key == 'far' else 60))
    tris['drawn'] = tris.get('near', 0) + len(places) * tris.get('wheel', 0)
    e['tris'] = tris
    e['credit'] = v['credit']
    note.update({'tris': tris, 'size': [round(float(x), 3) for x in e['size']]})
    NOTES[name] = note
    print(f"[drive-cars-b] {name}: {e['size'][0]:.2f} x {e['size'][1]:.2f} x {e['size'][2]:.2f} m, scale {src['scale']:.4f}, triangles {tris}")
    return parts, e


# ---------- the vehicles ----------
#
# `mats`: what each of the source's materials becomes (a class, a class with a colour of its own, 'drop', or a
# function of the colour read from the source's picture); `objects`: the same for whole objects, which goes first.

def tyre(rgb):
    return 'white' if min(rgb) > 0.45 else 'tyre'


def pictured(c, wheel=False):
    """The limousine is all picture: what a colour of it is."""
    r, g, b = c
    most = max(c)
    if b > r + 0.12 and most > 0.5:
        return 'paint'
    if b > r + 0.04:
        return 'second'
    if r > b + 0.12:
        return 'wood' if g > 0.35 else 'cloth'
    if most > 0.6:
        return 'white' if wheel else 'chrome'
    if most < 0.27:
        return 'tyre' if wheel else 'gloss'
    return 'matt'


TRAM_DROP = ('тележка каток болты', 'тележка тормоз болты', 'тележка тормоз пружина', 'тережка тормоз держатель пружин', 'тережка тормоз держатель пружины',
             'тележка коленвал', 'пантограф пружина', 'Circle', 'Spiral', 'тележка тормох пружина СПИРАЛЬ')


def tram_rule(m):
    if m.startswith('glass'):
        return 'glass'
    if 'белая краска' in m:
        return 'paint'
    if 'красная краска' in m:
        return 'second'
    if 'полированный' in m:
        return 'chrome'
    if 'габарит' in m:
        return ('tail', '#9a1c12')
    if 'поворотник' in m:
        return ('tail', '#d9821e')
    return 'matt'


def wooden(rgb):
    return 'wood' if rgb[0] > 0.25 and rgb[0] > 1.25 * rgb[2] else 'tyre'


VEHICLES = [
    dict(name='bSaloon36', what='a streamlined saloon of 1936', credit=0, length=5.0,
         src='volvo-pv36-carioca-1936/source/Volvo PV36 ready.fbx',
         objects={'Circle.001': 'drop', 'Cube.027': 'drop', 'Cube.019': 'drop', 'Circle': 'drop'},
         wheels=['Cylinder.004', 'Cylinder.006', 'Cylinder.007', 'Cylinder.008'],
         mats={'Paint main': 'paint', 'black': 'matt', 'dark shiny': 'gloss', 'glass': 'glass', 'gray metal': 'chrome', 'headlight glass': ('lamp', '#efe9cf'),
               'metal': 'chrome', 'seat': 'cloth', 'texture': 'matt', 'texture emission': 'tail', 'tyre': tyre, 'white': 'matt', 'engine green': 'drop',
               'grund': 'drop'},
         plates=[(1, 0.50, 0.0), (-1, 0.62, 0.0)], near=9400, wheel=800, far=2000, snow=300),
    dict(name='bSaloon33', what='an upright saloon of 1933 with its spare wheels on the wings', credit=1, length=4.6,
         src='volvo-pv654-sedan-free-v2/source/Volvo pv654 export.fbx',
         objects={'Text': 'drop', 'Plane.002': 'drop', 'Plane.003': 'drop', 'Cylinder.010': 'drop', 'Cylinder.011': 'drop', 'Circle.005': 'drop'},
         wheels=['Cylinder.009', 'Cylinder.017', 'Cylinder.015', 'Cylinder.016'],
         mats={'paint 2': 'paint', 'paint main': 'second', 'metal': 'chrome', 'black': 'matt', 'chassis': 'matt', 'glass': 'glass', 'grille': 'matt',
               'leather wood': 'cloth', 'light': ('lamp', '#efe9cf'), 'lite': ('lamp', '#efe9cf'), 'red': 'matt', 'tyre texture bake': tyre, 'white wall': 'white',
               'blue': 'drop', 'flag': 'drop', 'real dark': 'drop'},
         plates=[(1, 0.45, 0.0), (-1, 0.55, 0.0)], near=9400, wheel=800, far=2000, snow=300),
    dict(name='bSmall30', what='a small two-door saloon of about 1930', credit=2, length=3.9,
         src='ford-model-a-v2-downloadable/source/Ford Model A.fbx',
         objects={'Text': 'drop'},
         wheels=['Circle.001', 'Circle.004', 'Circle.002', 'Circle.003'],
         mats={'body 1': 'paint', 'body 2': 'second', 'metal': 'chrome', 'glass': 'glass', 'chassis': 'matt', 'tyre': 'tyre', 'spokes': 'gloss',
               'white wall': 'tyre', 'tail llight red': 'tail', 'tail light orange': 'tail', 'headlight glass': ('lamp', '#efe9cf'), 'headlight metal': 'chrome',
               'light': ('lamp', '#efe9cf'), 'interior color': 'cloth', 'texture': 'drop', 'real dark': 'drop'},
         plates=[(1, 0.42, 0.0), (-1, 0.50, 0.0)], near=9000, wheel=800, far=1900, snow=260),
    dict(name='bSmall30B', what='a small open two-seater of about 1930, its spare wheel at the back', credit=3, length=3.9,
         src='ford-model-a-downloadable/source/Model A.fbx',
         wheels=['wheel back left', 'wheel back  right', 'wheel front left', 'wheel front right'],
         mats={'body 2': 'paint', 'body 1': 'second', 'metal': 'chrome', 'mirror': 'chrome', 'Glass': 'glass', 'interior': 'cloth', 'grille': 'matt', 'body': 'matt',
               'rear glass': ('tail', '#8a1a10'), 'tail light': ('tail', '#8a1a10'), 'light': ('lamp', '#efe9cf'), 'rims': 'gloss', 'white wall': 'white',
               'Material': 'drop', 'number plate': 'drop', ('light left', 'Glass'): ('lamp', '#efe9cf'), ('light right', 'Glass'): ('lamp', '#efe9cf')},
         plates=[(1, 0.40, 0.0), (-1, 0.45, 0.35)], near=9000, wheel=800, far=1900, snow=260),
    dict(name='bTourer', what='a tall black car of the early 1920s on wooden wheels', credit=4, length=3.6,
         src='ford-model-t-v2-downloadable/source/Model Tt big.fbx',
         objects={'Text': 'drop', 'Text.001': 'drop', 'Cylinder.002': 'drop'},
         wheels=['Cylinder.014', 'Cylinder.016', 'Cylinder.004', 'Cylinder.015'],
         mats={'body 1': 'paint', 'black metal': 'gloss', 'Grille': 'matt', 'glass': 'glass', 'interior ': 'cloth', 'metal': 'chrome',
               'Headlight glass': ('lamp', '#efe9cf'), 'tail light': 'tail', 'wheel': wooden, 'real dark': 'drop'},
         plates=[(1, 0.45, 0.0), (-1, 0.55, 0.0)], near=8600, wheel=800, far=1900, snow=260),
    dict(name='bCoupe', what='a low streamlined coupe of 1936 with its lamps folded into the wings', credit=5, length=4.9,
         src='1936-cord-812-look-alike-3d-model/source/Cord_812_export.fbx',
         objects={'Text': 'drop'},
         wheels=['wheel_rear_r', 'wheel_rear_l', 'wheel_front_l', 'wheel_frot_r'],
         mats={'red_paint': 'paint', 'chrome_main': 'chrome', 'tube': 'chrome', 'Glass': 'glass', 'black': 'matt', 'mesh': 'matt', 'leather': 'cloth',
               'BAKELITE': 'matt', 'seat': 'cloth', 'tail light': 'tail', 'tyre': tyre},
         plates=[(1, 0.40, 0.0), (-1, 0.50, 0.0)], near=9400, wheel=800, far=2000, snow=300),
    dict(name='bLimo20', what='a large limousine of the 1920s, its lamps on the wings', credit=6, length=5.3, yaw=90.0,
         src='1920s-pierce-arrow/source/81c1c0164d6946faacc0b91f37a4aa5d.obj', wheel_mat='TYRE',
         pictures={'TYRE': 'Mobcar_tyres_albedo.png', 'BODY': 'MobCar_Body_albedo.png', 'polySurface': 'Car_Pieces_albedo.png'},
         mats={'MOBCAR_TYRE_GEOSG': lambda c: pictured(c, True), 'MOBCAR_BODY_GEOSG': pictured, 'polySurface39SG': pictured, 'polySurface40SG': pictured},
         paintColour='#87afcd', secondColour='#1e2a4b',
         plates=[(1, 0.45, 0.0), (-1, 0.55, 0.0)], near=9400, wheel=800, far=2000, snow=300),
    dict(name='bBus', what='a town bus of about 1950, the engine at the back', credit=7, scale=1.0,
         src='free-1950s-american-bus-based-on-gmc/source/BusVintageAnimated.blend',
         objects={'bus stop': 'drop', 'grass': 'drop', 'destinations1': 'drop', 'destinations2': 'drop'}, signs=['destinations1', 'destinations2'],
         wheels=['wheel_front_left', 'wheel_front_right'], rear_fixed=['wheel_rear_left', 'wheel_rear_right'],
         mats={'paint_green': 'paint', 'paint_whitee': 'second', 'Metallic': 'chrome', 'rubber': 'matt', 'ads': 'second', 'bus_text': 'drop', 'numberplate': 'drop',
               'orange light': 'tail', 'tail light': 'tail', 'headlight glass': ('lamp', '#efe9cf'), 'paint_gray_dark': 'gloss', 'bars': 'matt', 'lorrymetal': 'matt',
               'Glass': 'glass', 'grooves': 'matt', 'leather': 'cloth', 'CHASSIS': ('matt', '#2a2624'), 'SPEEDO': ('matt', '#202020'), 'textureford': ('matt', '#202020'),
               'Metal_painted': 'gloss', 'bulb': 'lamp', 'paint2': 'gloss', 'lorrywheel': lambda c: 'gloss', 'tyre texture bake': lambda c: 'tyre'},
         paintColour='#8a2a26', secondColour='#e9dfc2', cover=[(1, 1.47, 1.61, -0.5, 0.5, 'chrome')],
         plates=[(1, 0.62, 0.0), (-1, 0.715, -0.33)], near=17000, wheel=1100, far=3400, snow=520),
] + [
    dict(name=name, what=what, credit=8, scale=2.5 / 39.6, exact=True, window=window, default=tram_rule,
         src='ktm5-versions-all/source/ktm5_versions_all.fbx',
         objects={k: 'drop' for k in TRAM_DROP} | {'фара линза': ('lamp', '#efe9cf')}, mats={},
         narrow=[('тележка', 1.435 / 1.64)], squash=(3.50, 4.9), tram=dict({'doorsSide': 1}, **more),
         near=15000, far=3200, snow=520)
    for name, what, window, more in (('bTramCream', 'a boxy tram car, pale cream with a red band', (-60, 60), {}),
                               ('bTramGrey', 'the same tram car in grey and dark red', (66, 186), {}),
                               ('bTramWorks', 'a works car for the snow: brown, its windows plated, a plough and a stove pipe', (192, 312), {'collector': None}))
]

# The credits are the one place the downloads' own titles stand, because the licence asks for them; no part, label
# or text of the game carries a maker's name.  `licence`: only what the parent session could confirm.
CC = 'CC Attribution (CC BY 4.0)'
CC_URL = 'https://creativecommons.org/licenses/by/4.0/'
ASK = 'to be confirmed by the user'
CHANGED = ('brought to real size and the game\'s frame; decimated and what cannot be seen from outside removed; materials turned into zones with '
           'corner colours; one wheel made a part of its own (straightened where it was steered); a far level, a thin cover of snow and blank plates added; ')
CREDITS = [
    {'vehicle': 'bSaloon36', 'title': 'Volvo PV36 Carioca 1936', 'author': 'Libau Media (Sketchfab)', 'licence': ASK, 'licenceUrl': None, 'url': None,
     'changes': CHANGED + 'the ground, the engine, the emblem on the grille and the foreign plate taken off.'},
    {'vehicle': 'bSaloon33', 'title': 'Volvo PV654 Sedan Free v2', 'author': 'Libau Media (Sketchfab)', 'licence': CC, 'licenceUrl': CC_URL,
     'url': 'https://sketchfab.com/3d-models/volvo-pv654-sedan-free-v2-65f8f21ef0824e62b9fe36d17ebd8b99',
     'changes': CHANGED + 'the author\'s text, the two flags, the badge on the radiator and the foreign plate taken off.'},
    {'vehicle': 'bSmall30', 'title': 'Ford Model A V2 Downloadable', 'author': 'Libau Media (Sketchfab)', 'licence': CC, 'licenceUrl': CC_URL,
     'url': 'https://sketchfab.com/3d-models/ford-model-a-v2-downloadable-7c5b1727026b407baa67a10ba9e2be23',
     'changes': CHANGED + 'the author\'s text and the badge on the radiator taken off.'},
    {'vehicle': 'bSmall30B', 'title': 'Ford Model A Downloadable (folder "ford-model-a-downloadable")', 'author': 'not given in the files', 'licence': ASK,
     'licenceUrl': None, 'url': None, 'changes': CHANGED + 'the badge on the radiator and the foreign plate taken off.'},
    {'vehicle': 'bTourer', 'title': 'Ford Model T V2 Downloadable (folder "ford-model-t-v2-downloadable")', 'author': 'not given in the files', 'licence': ASK,
     'licenceUrl': None, 'url': None, 'changes': CHANGED + 'the lettering on the radiator, the author\'s text and a doubled wheel taken off.'},
    {'vehicle': 'bCoupe', 'title': '1936 Cord 812 look-alike 3D model (folder "1936-cord-812-look-alike-3d-model")',
     'author': 'not given; the file carries the words "ROBIN MIKKELSSON"', 'licence': ASK, 'licenceUrl': None, 'url': None,
     'changes': CHANGED + 'the text object beside the car taken off.'},
    {'vehicle': 'bLimo20', 'title': '1920s Pierce Arrow (folder "1920s-pierce-arrow")', 'author': 'not given in the files', 'licence': ASK, 'licenceUrl': None,
     'url': None, 'changes': CHANGED + 'its three colour pictures read into the corners\' colours (no picture is shipped).'},
    {'vehicle': 'bBus', 'title': 'FREE 1950s American Bus (Based on GMC)', 'author': 'Libau Media (Sketchfab)', 'licence': CC, 'licenceUrl': CC_URL,
     'url': 'https://sketchfab.com/3d-models/free-1950s-american-bus-based-on-gmc-1d25256110b3457cb6b611e28e22674b',
     'changes': CHANGED + 'the bus stop, the grass, the company\'s names, the fleet number, the adverts, the destination and the foreign plates taken off; the letters pressed into the front covered by a plain strip; '
                          'repainted in the first kit\'s red and cream; blank destination boards added; its animation not used.'},
    {'vehicle': 'bTramCream, bTramGrey, bTramWorks', 'title': 'KTM-5 versions all (folder "ktm5-versions-all")', 'author': 'not given in the files', 'licence': ASK,
     'licenceUrl': None, 'url': None,
     'changes': CHANGED + 'three of the file\'s five cars taken; bolts and springs of the bogies left out; the bogies narrowed to 1.435 m and the collector '
                          'folded down to a wire at 4.9 m.'},
]


def tidy(v):
    if isinstance(v, (float, np.floating)):
        return round(float(v), 4)
    if isinstance(v, (int, np.integer)) and not isinstance(v, bool):
        return int(v)
    if isinstance(v, dict):
        return {k: tidy(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [tidy(x) for x in v]
    return v


def build():
    parts, entries = {}, {}
    BUDGET.clear()
    only = [n for n in os.environ.get('VGP_B_ONLY', '').split(',') if n]  # for trying one vehicle; the file is then not the whole kit
    for v in VEHICLES:
        if only and v['name'] not in only:
            continue
        p, e = build_vehicle(v)
        parts.update(p)
        entries[v['name']] = tidy(e)
    for o in parts.values():
        o.hide_render = True
    META.clear()
    META.update({'vehicles': entries, 'order': list(entries), 'zones': {name: number for name, number in ZONE.items()},
                 'farFrom': FAR_FROM, 'snow': {'colour': dk.SNOW, 'deep': SNOW_DEEP}, 'credits': CREDITS})
    return parts, {'driveCarsB': META}


# ---------- check pictures ----------

def stand(shown, parts, e, at=(0.0, 0.0, 0.0), turn=0.0, far=False, snow=True, paint=None, second=None):
    """A vehicle of this kit as the game puts it together: the body, a wheel at each place, the snow."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    place = lambda p: (at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c)
    tint = dict(paint=paint or e.get('paint') or '#808080', second=second or e.get('second') or '#808080')
    out = [dk.put(shown, parts[e['far'] if far else e['part']], place((0, 0, 0)), turn, **tint)]
    w = e.get('wheel')
    if w and not far:
        for x, y, z in w['at']:
            out.append(dk.put(shown, parts[w['part']], place((x, y, z)), turn + (0 if z > 0 else 180), **tint))
    if snow and e['parts'].get('snow'):
        out.append(dk.put(shown, parts[e['parts']['snow']], place((0, 0, 0)), turn))
    return out


def check_pictures(parts, shots):
    import drive_cars as dc
    import drive_people as dp
    os.makedirs(shots, exist_ok=True)
    shown = []
    V = META['vehicles']
    views = (('front', (1.0, 0.42, 0.75)), ('side', (0.0, 0.12, 1.0)), ('rear', (-1.0, 0.42, -0.75)), ('above', (0.25, 1.0, 0.2)), ('nose', (1.0, 0.06, 0.0)),
             ('tail', (-1.0, 0.06, 0.0)))
    for name, e in V.items():
        for level_name, far in (('near', False), ('far', True)):
            for snow in ((True, False) if not far else (True,)):
                objs = stand(shown, parts, e, far=far, snow=snow)
                dk.ground(shown)
                for vname, d in views:
                    if (snow and vname in ('nose', 'tail')) or (not snow and vname not in ('front', 'rear', 'nose', 'tail')):
                        continue
                    dk.shot(os.path.join(shots, f"b-{name}-{level_name}{'' if snow else '-bare'}-{vname}.png"), objs, d, width=1500, show=shown)
                dk.clear(shown)
    # beside the first kit's saloon, the limousine and a walker, for size
    built = dc.build()
    cparts, cm = built[0], built[1]['driveCars']
    people = dp.build()
    people = people[0] if isinstance(people, tuple) else people
    man = lambda at, turn=0.0: dk.put(shown, people['pedManLook'], at, turn, paint='#3a3d45', second='#4b3d33')
    for name, e in V.items():
        objs = stand(shown, parts, e)
        objs += dc.stand(shown, cparts, cm['carSaloon'], (e['front'] + 3.2, 0, 0), paint='#22382c')
        objs += dc.stand_limo(shown, cparts, (e['rear'] - 3.6, 0, 0))
        objs.append(man((e['front'] + 0.7, 0, 1.3), 90))
        dk.ground(shown)
        dk.shot(os.path.join(shots, f'b-{name}-size.png'), objs, (0.12, 0.16, 1.0), width=2200, show=shown)
        dk.clear(shown)
    # a street from the chase camera: 6 m behind the limousine and 2.5 m up; right-hand traffic, snow on everything
    if all(n in V for n in ('bSaloon36', 'bBus', 'bCoupe', 'bTramCream')):
        dc.stand_limo(shown, cparts)
        for name, x, z, turn in (('bSaloon36', 13, 0, 0), ('bBus', 30, 0, 0), ('bCoupe', 12, -3.6, 180), ('bSmall30B', 24, -3.6, 180), ('bTramCream', 20, -7.4, 180),
                                 ('bTramGrey', 46, -7.4, 180), ('bTramWorks', 70, -7.4, 180), ('bSaloon33', 5, 3.5, 0), ('bTourer', 11, 3.5, 0),
                                 ('bLimo20', 17.5, 3.5, 0), ('bSmall30', 24.5, 3.5, 0), ('bSaloon36', 52, -3.6, 180), ('bCoupe', 60, 0, 0)):
            if name in V:
                stand(shown, parts, V[name], (x, 0, z), turn, far=x > FAR_FROM)
        man((8.0, 0, 5.2), 180)
        dk.ground(shown)
        dk.view(os.path.join(shots, 'b-street-chase.png'), (-6.0, 2.5, 0.0), (12.0, 1.0, 0.0), show=shown)
        dk.view(os.path.join(shots, 'b-street-above.png'), (-10.0, 9.0, 6.0), (22.0, 0.5, -2.0), show=shown)
        dk.view(os.path.join(shots, 'b-street-far.png'), (36.0, 2.0, -2.0), (70.0, 1.0, -5.0), show=shown)
        dk.clear(shown)
