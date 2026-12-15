# A second set of house fronts for the drive to Bislett, made from two downloaded packs of buildings instead of
# being modelled here: drive-town-b.vgm, and its pictures in assets/models/drive-town-b/. The game can lay a street
# from this set or from drive_town.py's; DRIVE-TOWN-B.md, beside this script, says what is in it and how to draw it.
#
#   the brownstone pack   28 tenement blocks: nbClassic1, nbClassicComplex1-2, nbCommercial1, nbCommercial1C,
#                         nbFlat1-9 and 12 with their B and C, nbFlatComplex1-2, nbHarlem1, nbHarlem1B,
#                         nbLowrise1, nbLowrise1B, nbLowrise1C
#   the old pack          three two-storey brick houses: nbOld1, nbOld2, nbOld3
#
# A building is several parts, because a part has one picture: <building><Picture> for each picture it uses
# (nbFlat1Flr2, nbFlat1First, nbFlat1Masked, ...) and <building>Snow, the snow that lies on it, which has no picture.
# Every building stands in a front's frame (drive_town.py): the origin at the middle of the foot of its street
# wall, it faces +z, x runs along the street, y is up, metres.
#
# The two packs are not in the repository (30 MB, CC-BY-4.0, see CREDITS below). The script looks for them in a
# folder `Assets` beside `models`, in the same place of any checkout above this one (a worktree), or in the folder
# the environment variable VGP_ASSETS names.

import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import vgpm
import drive_kit as dk
from drive_kit import B, S

HERE = os.path.dirname(os.path.abspath(__file__))
PICTURES = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'games', 'vikersund-gp', 'assets', 'models', 'drive-town-b'))
PICTURE_PATH = 'assets/models/drive-town-b'  # as the game asks for them

BROWNSTONE = 'brownstone_building_set_-_low_poly_model.glb'
OLD = 'old_building_pack__lowpoly.glb'
CREDITS = [
    {'title': 'Brownstone Building Set - Low poly model', 'author': 'Daniel Zhabotinsky', 'licence': 'CC-BY-4.0',
     'licenceUrl': 'http://creativecommons.org/licenses/by/4.0/',
     'url': 'https://sketchfab.com/3d-models/brownstone-building-set-low-poly-model-b15e6344acd844eabc823e1cc8332574',
     'changes': 'Each building moved to its own origin and split by picture; base colour pictures halved in size and saved as WebP; '
                'normal, roughness and specular maps left out; the mask of the fire escapes made from the specular map; snow added.'},
    {'title': 'Old Building Pack | Lowpoly', 'author': 'Fridqeir', 'licence': 'CC-BY-4.0',
     'licenceUrl': 'http://creativecommons.org/licenses/by/4.0/',
     'url': 'https://sketchfab.com/3d-models/old-building-pack-lowpoly-081eccb97be8429c83b2e9fb407727e7',
     'changes': 'One of the four walls of each house kept as its front; side walls and a back of brick cut from the same picture, '
                'a roof and snow added; pictures saved as WebP.'},
]

BUDGET = {}  # filled by build(): 4,000 for a building's picture parts together is the brief's line, 150 for its snow
SNOW_MOST = 150
QUALITY = 88  # of the WebP pictures
PICTURE_SIDE = 1024  # the long side of a picture

# which picture a material of the packs draws with
PICTURE_OF = {
    'Brownstone_Facade_Flr_1': 'flr1', 'Brownstone_Facade_Flr_2': 'flr2', 'Brownstone_Facade_Flr_3': 'flr3', 'Brownstone_Facade_Flr_3_Dif': 'flr3',
    'Brownstone_Facade_Flr_4': 'flr4', 'Brownstone_Facade_Flr_5': 'flr5', 'Brownstone_Facade_Flr_6': 'flr6', 'Brownstone_Facade_FLR_7': 'flr7',
    'Midcity_Facade_FLR_1': 'flr7', 'Brownstone_Firstfloor_1': 'first', 'Brownstone_Firstfloor_1_dif': 'first',
    'Brownstone_Maskedstuff_1': 'masked', 'Brownstone_Maskedstuff_1_0': 'masked', 'Brownstone_Wall_1': 'wall',
    'Building_1': 'old1', 'Windows_1': 'old1', 'Building_2': 'old2', 'Windows_2': 'old2', 'Building_3': 'old3', 'Windows_3': 'old3',
}
MASKED = ('masked',)

# the old pack: a patch of plain brick in each house's picture (u0, v0, u1, v1) for its side walls and back, and how deep the house is
OLD_DEPTH = 8.0
OLD_PATCH = {'old1': (0.105, 0.17, 0.195, 0.32), 'old2': (0.14, 0.13, 0.86, 0.195), 'old3': (0.13, 0.06, 0.87, 0.135)}
# what the eye has to tell: sides that are a second front, backs with windows
SIDES = {'nbCommercial1': {'right': 'front'}, 'nbCommercial1C': {'right': 'front'},
         'nbFlat12': {'back': 'windows'}, 'nbFlat12B': {'back': 'windows'}, 'nbFlat12C': {'back': 'windows'}}

WHITE = lambda: vgpm.material('nb-white', 'solid', '#ffffff')
ROOF = lambda: vgpm.material('nb-roof', 'solid', '#4a4c50')
SNOW = lambda: S(dk.SNOW, 'snow')

PICS = {}  # key -> {'image': the Blender image as saved, 'info': its entry in the meta}
META = {}


def find(name):
    """A pack's file: in VGP_ASSETS, in Assets beside models, or in the same place of a checkout above this one."""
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
        p = os.path.join(f, name)
        tried.append(p)
        if os.path.isfile(p):
            return p
    raise RuntimeError(f'drive_town_b: {name} was not found. It is not in the repository: put it in vikersund-gp/Assets/ '
                       f'or name its folder in VGP_ASSETS (DRIVE-TOWN-B.md). Looked in: {tried[0]} and {len(tried) - 1} more places.')


# ---------- pictures ----------

def pixels(image):
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def halved(px):
    """Half the size: every pixel the mean of four (colour weighted by its alpha, so a mask's edge stays clean)."""
    h, w, _ = px.shape
    q = px.reshape(h // 2, 2, w // 2, 2, 4)
    a = q[..., 3:4]
    alpha = a.mean(axis=(1, 3))
    rgb = (q[..., :3] * a).sum(axis=(1, 3)) / np.maximum(a.sum(axis=(1, 3)), 1e-6)
    return np.concatenate([rgb, alpha], axis=2)


def save_picture(key, image, mask=None, wrap='repeat'):
    """Write a pack's base colour picture as assets/models/drive-town-b/nb-<key>.webp, its long side 1024 at most.
    `mask`: the alpha to give it (0 to 1, the picture's size)."""
    if key in PICS:
        return
    px = pixels(image).copy()
    px[..., 3] = 1.0 if mask is None else mask
    while max(px.shape[0], px.shape[1]) > PICTURE_SIDE:
        px = halved(px)
    px = np.round(np.clip(px, 0.0, 1.0) * 255.0) / 255.0  # what a byte holds, so a second build starts from the same numbers
    h, w, _ = px.shape
    out = bpy.data.images.new(f'nb-{key}', w, h, alpha=True)
    out.colorspace_settings.name = 'sRGB'
    out.alpha_mode = 'STRAIGHT'
    out.pixels.foreach_set(px.astype(np.float32).ravel())
    out.file_format = 'WEBP'
    os.makedirs(PICTURES, exist_ok=True)
    path = os.path.join(PICTURES, f'nb-{key}.webp')
    scene = bpy.context.scene
    st = scene.render.image_settings
    before = (st.file_format, st.color_mode, st.quality, scene.view_settings.view_transform)
    st.file_format, st.color_mode, st.quality = 'WEBP', ('RGBA' if mask is not None else 'RGB'), QUALITY
    scene.view_settings.view_transform = 'Standard'
    out.save_render(path, scene=scene)
    st.file_format, st.color_mode, st.quality, scene.view_settings.view_transform = before
    PICS[key] = {'image': out, 'info': {'file': f'{PICTURE_PATH}/nb-{key}.webp', 'size': [w, h], 'wrap': wrap, 'alpha': mask is not None,
                                        'bytes': os.path.getsize(path)}}


def pictures_of(material):
    """(the base colour image, the image whose alpha is the specular map) of a pack's material."""
    base = spec = None
    for n in material.node_tree.nodes:
        if n.type != 'TEX_IMAGE' or not n.image:
            continue
        to = [l.to_node.type + '/' + l.to_socket.name for o in n.outputs for l in o.links]
        if any(t == 'BSDF_PRINCIPLED/Base Color' for t in to):
            base = n.image
        elif any(t.startswith('MATH/') for t in to):
            spec = n.image
    return base, spec


# ---------- reading a pack ----------

def read_pack(path, wrap):
    """Import a .glb and give back { building's name in the pack: [(mesh in the world's frame, picture key)] }; the
    pack's pictures are saved on the way. The imported objects are taken away again."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in before]
    root = next(o for o in new if o.name.startswith('RootNode'))
    groups = {}
    for o in sorted((o for o in new if o.type == 'MESH'), key=lambda o: o.name):
        top = o
        while top.parent is not None and top.parent != root:
            top = top.parent
        mat = o.data.materials[0]
        key = PICTURE_OF[mat.name.split('.')[0]]
        base, spec = pictures_of(mat)
        mask = None
        if key in MASKED:  # the pack lost its mask on the way; the specular map's alpha is bright where there is iron
            a = pixels(spec)[..., 3]
            mask = np.clip((a - 0.06) / 0.22, 0.0, 1.0)
        save_picture(key, base, mask, wrap)
        me = o.data.copy()
        me.transform(o.matrix_world)
        me.update()
        groups.setdefault(top.name.split('.')[0], []).append((me, key))
    for o in new:
        bpy.data.objects.remove(o)
    return groups


def polys(me):
    n = len(me.polygons)
    nor, mid, area = np.empty(n * 3), np.empty(n * 3), np.empty(n)
    me.polygons.foreach_get('normal', nor)
    me.polygons.foreach_get('center', mid)
    me.polygons.foreach_get('area', area)
    return nor.reshape(n, 3), mid.reshape(n, 3), area


def coords(me):
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


def as_object(name, meshes):
    """Meshes joined into one object of the scene."""
    objs = []
    for k, me in enumerate(meshes):
        o = bpy.data.objects.new(f'{name}-{k}', me)
        bpy.context.scene.collection.objects.link(o)
        objs.append(o)
    obj = vgpm.join(objs, name) if len(objs) > 1 else objs[0]
    obj.name = obj.data.name = name
    return obj


def tidy_uv(me):
    """A picture that repeats looks the same a whole number of pictures further on: bring every face back near 0."""
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    start, total = np.empty(len(me.polygons), dtype=np.int32), np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get('loop_start', start)
    me.polygons.foreach_get('loop_total', total)
    for s, t in zip(start, total):
        uv[s:s + t] -= np.floor(uv[s:s + t].min(axis=0) + 1e-4)
    me.uv_layers[0].data.foreach_set('uv', uv.ravel())
    return uv.min(axis=0), uv.max(axis=0)


def short_name(pack_name):
    n = pack_name.replace('Brownstone_', '').replace('FlatFacadeComplex', 'FlatComplex').replace('FlatFacade', 'Flat').replace('Building ', 'Old')
    return 'nb' + n.replace('_', '')


def frame_of(meshes):
    """Where a building's street wall stands (Blender's frame: it looks along -y): the y of the wall, the x of its
    two ends (of the foot of its body, so steps, a sign or a cornice that hangs out do not count). The wall is the foremost plane
    that holds a good part of what looks at the street."""
    ys, areas, xs = [], [], []
    for me, _ in meshes:
        nor, mid, area = polys(me)
        pick = nor[:, 1] < -0.9
        ys.append(mid[pick, 1])
        areas.append(area[pick])
    ys, areas = np.concatenate(ys), np.concatenate(areas)
    bins = np.round(ys / 0.05).astype(int)
    total = {}
    for b, a in zip(bins, areas):
        total[b] = total.get(b, 0.0) + a
    most = max(total.values())
    front = min(b for b, a in total.items() if a >= 0.25 * most)
    pick = np.abs(bins - front) <= 1
    y0 = float((ys[pick] * areas[pick]).sum() / areas[pick].sum())
    lo, hi = [], []
    for me, key in meshes:
        if key in MASKED:
            continue
        co = coords(me)
        near = co[(co[:, 2] < 1.0) & (co[:, 1] > y0 + 0.5)]  # the foot of its body, behind the street wall: no steps, no signs
        if len(near):
            lo.append(near[:, 0].min())
            hi.append(near[:, 0].max())
    return y0, float(min(lo)), float(max(hi))


# ---------- the old pack's houses: one wall of the four, and the rest built ----------

def quads_mesh(name, quads, uv_name='UVMap'):
    """A mesh of quads: [(four points in Blender's frame, four uv, material)]."""
    me = bpy.data.meshes.new(name)
    mats = []
    verts, faces, uvs, index = [], [], [], []
    for pts, uv, mat in quads:
        if mat not in mats:
            mats.append(mat)
        faces.append([len(verts) + k for k in range(4)])
        verts += [tuple(p) for p in pts]
        uvs += list(uv)
        index.append(mats.index(mat))
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', index)
    layer = me.uv_layers.new(name=uv_name)  # the name of the pack's own, or joining them would keep two
    for k, uv in enumerate(uvs):
        layer.data[k].uv = uv
    me.update()
    return me


def brick_wall(quads, a, b, z0, z1, patch, size, mat):
    """A wall from a to b (x, y), seen from the right of that way, tiled with a patch of the picture `size` metres
    big; every other tile is turned over, so that the patch meets itself."""
    u0, v0, u1, v1 = patch
    length = math.hypot(b[0] - a[0], b[1] - a[1])
    cols, rows = math.ceil(length / size[0] - 1e-6), math.ceil((z1 - z0) / size[1] - 1e-6)
    at = lambda t, z: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z)
    for c in range(cols):
        t0, t1 = c * size[0] / length, min((c + 1) * size[0] / length, 1.0)
        fu = (t1 - t0) * length / size[0]
        ua, ub = (u0, u0 + (u1 - u0) * fu) if c % 2 == 0 else (u1, u1 - (u1 - u0) * fu)
        for r in range(rows):
            za, zb = z0 + r * size[1], min(z0 + (r + 1) * size[1], z1)
            fv = (zb - za) / size[1]
            va, vb = (v0, v0 + (v1 - v0) * fv) if r % 2 == 0 else (v1, v1 - (v1 - v0) * fv)
            quads.append(([at(t0, za), at(t1, za), at(t1, zb), at(t0, zb)], [(ua, va), (ub, va), (ub, vb), (ua, vb)], mat))


def old_house(meshes, key):
    """The old pack's house: of its four walls, all the same, the one that looks along -y is the front; behind it
    side walls and a back of the same picture's brick, and a flat roof behind the front's top."""
    def looks_south(me):
        nor, _, area = polys(me)
        return float((nor[:, 1] * area).sum()) / float(area.sum())

    walls = [me for me, _ in meshes]
    spans = [np.ptp(coords(me), axis=0) for me in walls]
    front = [me for me, sp in zip(walls, spans) if sp[1] < sp[0]]  # those that run along x
    south = min(y for me in front for y in [coords(me)[:, 1].mean()])
    kept = [me for me in front if abs(coords(me)[:, 1].mean() - south) < 1.0]
    co = np.concatenate([coords(me) for me in kept])
    x0, x1, top = float(co[:, 0].min()), float(co[:, 0].max()), float(co[:, 2].max())
    back_of_front = float(np.percentile(co[:, 1], 98))
    y0, y1 = back_of_front - 0.02, back_of_front - 0.02 + OLD_DEPTH
    patch = OLD_PATCH[key]
    scale = ((x1 - x0) / 0.84, top / 0.84)  # metres to one picture: the front fills about 0.84 of it each way
    size = ((patch[2] - patch[0]) * scale[0], (patch[3] - patch[1]) * scale[1])
    quads = []
    h = top - 0.12
    brick_wall(quads, (x0, y1), (x0, y0), 0.0, h, patch, size, WHITE())   # the left side, seen from -x
    brick_wall(quads, (x1, y0), (x1, y1), 0.0, h, patch, size, WHITE())   # the right side
    brick_wall(quads, (x1, y1), (x0, y1), 0.0, h, patch, size, WHITE())   # the back
    brick_wall(quads, (x1, y0), (x0, y0), top - 0.5, h, patch, size, WHITE())  # the back of the front's top, over the roof
    mid = ((patch[0] + patch[2]) / 2, (patch[1] + patch[3]) / 2)
    r = top - 0.5
    e = 0.23  # a finger inside the parapets, so the snow's edge does not lie in their faces
    quads.append(([(x0 + e, y0 + 0.01, r), (x1 - e, y0 + 0.01, r), (x1 - e, y1 - e, r), (x0 + e, y1 - e, r)], [mid] * 4, ROOF()))
    for z in (h,):  # the walls' tops
        for a, b in (((x0 - 0.0, y0), (x0 + 0.22, y1)), ((x1 - 0.22, y0), (x1, y1)), ((x0, y1 - 0.22), (x1, y1))):
            quads.append(([(a[0], a[1], z), (b[0], a[1], z), (b[0], b[1], z), (a[0], b[1], z)], [mid] * 4, ROOF()))
    for a, b in (((x0 + 0.22, y0), (x0 + 0.22, y1 - 0.22)), ((x1 - 0.22, y1 - 0.22), (x1 - 0.22, y0)), ((x0 + 0.22, y1 - 0.22), (x1 - 0.22, y1 - 0.22))):
        brick_wall(quads, a, b, r, h, patch, size, WHITE())  # the parapets' inner faces
    return [(me, key) for me in kept] + [(quads_mesh('built', quads, kept[0].uv_layers[0].name), key)]


# ---------- snow ----------

def snow_part(name, objs, top):
    """The snow on a building, from its own shape: every flat that looks up and is big enough to hold snow gets a
    cover, the biggest first, as far as SNOW_MOST triangles go; the roofs get an edge too."""
    bm = bmesh.new()
    for o in objs:
        me = o.data
        both = bool(o.get('bothSides'))
        for p in me.polygons:
            nz = p.normal.z
            if (abs(nz) if both else nz) < 0.92 or p.center.z < 0.3:
                continue
            vs = [bm.verts.new(me.vertices[v].co) for v in (p.vertices if nz > 0 else reversed(p.vertices))]
            try:
                bm.faces.new(vs)
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(2.0), verts=bm.verts, edges=bm.edges, delimit={'NORMAL'})
    flats = []
    for f in bm.faces:
        pts = [v.co.copy() for v in f.verts]
        dx, dy = max(p.x for p in pts) - min(p.x for p in pts), max(p.y for p in pts) - min(p.y for p in pts)
        area = f.calc_area()
        if min(dx, dy) < 0.2 or area < 0.3 or area / max(dx, dy) < 0.16 or len(pts) > 40:
            continue
        flats.append((area, pts))
    bm.free()
    flats.sort(key=lambda fp: (-round(fp[0], 3), round(fp[1][0].x, 3), round(fp[1][0].y, 3), round(fp[1][0].z, 3)))
    b = B()
    used = 0
    seen = []
    for area, pts in flats:
        z = sum(p.z for p in pts) / len(pts)
        mid = sum(pts, Vector()) / len(pts)
        if any(abs(mid.x - m.x) < 0.05 and abs(mid.y - m.y) < 0.05 and abs(z - m.z) < 0.05 for m in seen):
            continue  # the other side of a flat that is drawn from both sides
        roof = z > 0.55 * top and area > 6.0
        lift = 0.16 if roof else 0.06
        cost = len(pts) - 2 + (2 * len(pts) if roof else 0)
        if used + cost > SNOW_MOST:
            if roof:
                cost = len(pts) - 2
                roof = False
            if used + cost > SNOW_MOST:
                continue
        seen.append(Vector((mid.x, mid.y, z)))
        used += cost
        up = [vgpm.b2g((p.x, p.y, p.z + lift)) for p in pts]
        b.poly(up, SNOW(), (0, 1, 0))
        if roof:
            n = len(pts)
            for k in range(n):
                p, q = pts[k], pts[(k + 1) % n]
                out = Vector((q.y - p.y, -(q.x - p.x), 0.0))  # to the right of the way round, seen from above
                g = [vgpm.b2g(v) for v in ((p.x, p.y, p.z), (q.x, q.y, q.z), (q.x, q.y, q.z + lift), (p.x, p.y, p.z + lift))]
                b.poly(g, SNOW(), vgpm.b2g((out.x, out.y, 0.0)))
    obj = b.to_object(name, sharp=40, merge=0.0, fix_normals=False)
    return obj


# ---------- everything ----------

def building(name, meshes, parts, fronts):
    y0, x0, x1 = frame_of(meshes)
    move = Matrix.Translation((-(x0 + x1) / 2, -y0, 0.0))
    by_key = {}
    for me, key in meshes:
        me.transform(move)
        by_key.setdefault(key, []).append(me)
    objs, listed = [], []
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    forward = {'ground': 0.0, 'above': 0.0}
    cornice, tris = 0.0, 0
    for key in sorted(by_key):
        part = name + key[0].upper() + key[1:]
        obj = as_object(part, by_key[key])
        me = obj.data
        # every face white under its picture, but for the roofs built here, which are dark
        dark = [m is not None and m.name == 'nb-roof' for m in me.materials]
        index = np.empty(len(me.polygons), dtype=np.int32)
        me.polygons.foreach_get('material_index', index)
        index = np.array(dark, dtype=np.int32)[np.clip(index, 0, len(dark) - 1)]
        me.materials.clear()
        me.materials.append(WHITE())
        me.materials.append(ROOF())
        me.polygons.foreach_set('material_index', index)
        me.update()
        u0, u1 = tidy_uv(me)
        obj['uvFree'] = 1
        if key in MASKED:
            obj['bothSides'] = 1
        co = coords(me)
        lo, hi = np.minimum(lo, co.min(axis=0)), np.maximum(hi, co.max(axis=0))
        out = co[co[:, 1] < -0.02]
        if len(out):
            low = out[out[:, 2] < 2.6]
            forward['ground'] = max(forward['ground'], float(-low[:, 1].min()) if len(low) else 0.0)
            forward['above'] = max(forward['above'], float(-out[out[:, 2] >= 2.6][:, 1].min()) if (out[:, 2] >= 2.6).any() else 0.0)
        if key not in MASKED:
            nor, mid, area = polys(me)
            pick = (nor[:, 1] < -0.9) & (mid[:, 1] > -1.2) & (mid[:, 1] < 0.4)
            if pick.any():
                cornice = max(cornice, float(mid[pick, 2].max()))
        parts[part] = obj
        objs.append(obj)
        n = vgpm.count(obj)
        tris += n
        BUDGET[part] = 4000
        listed.append({'part': part, 'picture': key, 'masked': key in MASKED, 'bothSides': key in MASKED, 'triangles': n,
                       'uv': [[round(float(v), 3) for v in u0], [round(float(v), 3) for v in u1]]})
    snow = snow_part(name + 'Snow', objs, float(hi[2]))
    parts[name + 'Snow'] = snow
    BUDGET[name + 'Snow'] = SNOW_MOST
    r = lambda v: round(float(v), 2)
    fronts[name] = {
        'width': r(x1 - x0), 'depth': r(hi[1]), 'cornice': r(cornice), 'top': r(hi[2]), 'triangles': tris,
        'box': {'from': [r(lo[0]), r(lo[2]), r(-hi[1])], 'to': [r(hi[0]), r(hi[2]), r(-lo[1])]},
        'forward': {'ground': r(forward['ground']), 'above': r(forward['above'])},
        'beside': {'left': r(max(0.0, -lo[0] - (x1 - x0) / 2)), 'right': r(max(0.0, hi[0] - (x1 - x0) / 2))},
        'sides': {'left': 'blank', 'right': 'blank', 'back': 'blank', **SIDES.get(name, {})},
        'parts': listed, 'snow': name + 'Snow', 'pack': None,
    }
    return fronts[name]


def build():
    parts, fronts = {}, {}
    PICS.clear()
    BUDGET.clear()
    packs = (('brownstone', find(BROWNSTONE), 'repeat', 0), ('old', find(OLD), 'clamp', 1))
    for pack, path, wrap, credit in packs:
        groups = read_pack(path, wrap)
        if pack == 'old':  # 'Building 1', 'Building 1.001', ...: the four walls of one house
            houses = {}
            for gname in sorted(groups):
                houses.setdefault(gname, []).extend(groups[gname])
            groups = {g: old_house(ms, ms[0][1]) for g, ms in houses.items()}
        for gname in sorted(groups):
            entry = building(short_name(gname), groups[gname], parts, fronts)
            entry['pack'] = credit
    for o in parts.values():
        dk.bake(o)
        o.hide_render = True
    order = sorted(fronts, key=lambda n: (fronts[n]['pack'], n))
    META.clear()
    META.update({
        'fronts': {n: fronts[n] for n in order},
        'order': order,
        'pictures': {k: PICS[k]['info'] for k in sorted(PICS)},
        'picturesBytes': sum(p['info']['bytes'] for p in PICS.values()),
        'bothSides': sorted(p['part'] for f in fronts.values() for p in f['parts'] if p['bothSides']),
        'snow': {'colour': dk.SNOW, 'most': SNOW_MOST},
        'alphaTest': 0.5,
        'credits': CREDITS,
    })
    return parts, {'driveTownB': META}


# ---------- check pictures ----------
#
# The kit's pictures show the corners' colours alone. These parts have pictures on them, so here the parts are drawn
# with Eevee and a material that does the game's sum: the picture times the corner's colour with the game's light
# in it (drive_kit.put works that light into the corners), nothing else.

def show_material(key=None):
    name = f'nb-show-{key}'
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    att = nt.nodes.new('ShaderNodeAttribute')
    att.attribute_name = 'baked'
    colour = att.outputs['Color']
    surface = em.outputs[0]
    if key:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = PICS[key]['image']
        tex.extension = 'REPEAT' if PICS[key]['info']['wrap'] == 'repeat' else 'EXTEND'
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        nt.links.new(colour, mix.inputs['A'])
        nt.links.new(tex.outputs['Color'], mix.inputs['B'])
        colour = mix.outputs['Result']
        if key in MASKED:
            cut = nt.nodes.new('ShaderNodeMath')
            cut.operation = 'GREATER_THAN'
            cut.inputs[1].default_value = 0.5
            nt.links.new(tex.outputs['Alpha'], cut.inputs[0])
            clear = nt.nodes.new('ShaderNodeBsdfTransparent')
            both = nt.nodes.new('ShaderNodeMixShader')
            nt.links.new(cut.outputs[0], both.inputs[0])
            nt.links.new(clear.outputs[0], both.inputs[1])
            nt.links.new(em.outputs[0], both.inputs[2])
            surface = both.outputs[0]
    nt.links.new(colour, em.inputs['Color'])
    nt.links.new(surface, out.inputs['Surface'])
    m.use_backface_culling = key not in MASKED
    for prop, value in (('surface_render_method', 'DITHERED'), ('use_transparency_overlap', False)):
        if hasattr(m, prop):
            setattr(m, prop, value)
    return m


def dress(o, key=None):
    """Give a part that stands in a picture the material that draws it as the game does."""
    mat = show_material(key)
    me = o.data
    for k in range(len(me.materials)):
        me.materials[k] = mat
    return o


def stand(shown, parts, name, at=(0.0, 0.0, 0.0), turn=0.0):
    """A building of this set in a picture: all its parts."""
    for p in META['fronts'][name]['parts']:
        dress(dk.put(shown, parts[p['part']], at, turn), p['picture'])
    dress(dk.put(shown, parts[name + 'Snow'], at, turn))


def kit(shown, obj, at=(0.0, 0.0, 0.0), turn=0.0, paint=None, second=None):
    return dress(dk.put(shown, obj, at, turn, paint, second))


def floor(shown, z0=None, z1=None):
    if z0 is not None:
        b = B()
        b.poly([(-80.0, 0.01, z0), (400.0, 0.01, z0), (400.0, 0.01, z1), (-80.0, 0.01, z1)], S('#d3d7dc'), (0, 1, 0))
        shown.append(dress(dk.bake(b.obj('road'))))
    dress(dk.ground(shown))


def with_eevee(fn):
    scene = bpy.context.scene
    before = scene.render.engine
    for engine in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue
    try:
        fn()
    finally:
        scene.render.engine = before


def turned(at, turn, p):
    a = math.radians(turn)
    return (at[0] + p[0] * math.cos(a) + p[2] * math.sin(a), at[1] + p[1], at[2] - p[0] * math.sin(a) + p[2] * math.cos(a))


def pictures_buildings(parts, folder):
    for name in META['order']:
        f = META['fronts'][name]
        shown = []
        stand(shown, parts, name)
        floor(shown)
        objs = shown[:-1]
        for tag, d in (('', (0.55, 0.3, 1.0)), ('-side', (1.0, 0.25, 0.12)), ('-back', (-0.5, 0.35, -1.0)), ('-above', (0.05, 1.0, 0.25))):
            dk.shot(os.path.join(folder, f'townb-{name}{tag}.png'), objs, d, width=1100, show=shown)
        # from the pavement before its door, as a walker sees it
        dk.view(os.path.join(folder, f'townb-{name}-near.png'), (f['width'] * 0.25, 1.7, 13.0), (-f['width'] * 0.05, min(f['top'] * 0.4, 6.0), 0.0), fov=62.0, show=shown)
        dk.clear(shown)


def pictures_street(parts, folder, kit_parts, car_parts, compare):
    """About 80 m of street along +x, ten metres wide with pavements of 3.5: the new buildings on both sides, the
    kit's snow banks and lamp posts, the limousine; `compare`: frontA and frontB stand among them."""
    import drive_town
    shown = []
    zf, kerb = 8.5, 5.0
    left = ['nbFlat4', 'nbOld1', 'nbClassic1', 'nbFlat8', 'nbOld2', 'nbFlat3', 'nbHarlem1']
    right = ['nbFlat12', 'nbCommercial1', 'nbOld3', 'nbFlat5', 'nbFlat12C', 'nbFlat7B']
    if compare:
        left[1:1] = ['frontA']
        left[4:4] = ['frontB']
        right[1:1] = ['frontB']
        right[4:4] = ['frontA']
    tints = drive_town.META['tints']
    for row, z, turn in ((left, -zf, 0.0), (right, zf, 180.0)):
        x = -8.0
        for n, name in enumerate(row):
            if name.startswith('front'):
                w = drive_town.META['fronts'][name]['width']
                kit(shown, kit_parts[name], (x + w / 2, 0.0, z), turn, tints['fronts'][n % 5], tints['blinds'][n % 4])
            else:
                w = META['fronts'][name]['width']
                stand(shown, parts, name, (x + w / 2, 0.0, z), turn)
            x += w + 0.05
    bank = drive_town.META['bank']
    length = bank.get('length', 6.0)
    for side, turn in ((-1, 0.0), (1, 180.0)):  # the bank's street side is its -z
        for k in range(int(100 / length)):
            name = 'snowBankA' if (k + (side > 0)) % 3 else 'snowBankB'
            kit(shown, kit_parts[name], (-8.0 + (k + 0.5) * length, 0.0, side * (kerb + 0.75)) if side < 0 else (-8.0 + (k + 0.5) * length, 0.0, side * (kerb + 0.75)), turn + (180.0 if side < 0 else 0.0))
    for x, side in ((6.0, -1), (30.0, 1), (54.0, -1), (78.0, 1)):
        for n in ('lampPost', 'lampGlobe'):
            kit(shown, kit_parts[n], (x, 0.0, side * (kerb + 0.5)), 0.0 if side > 0 else 180.0)
    car = (22.0, 0.0, 1.8)
    for n in ('limoBody', 'limoGlass'):
        if n in car_parts:
            kit(shown, car_parts[n], car, 0.0, '#101216', '#101216')
    floor(shown, -kerb, kerb)
    tag = 'townb-compare' if compare else 'townb-street'
    View = lambda file, eye, target, **kw: dk.view(os.path.join(folder, file), eye, target, show=shown, **kw)
    View(f'{tag}-chase.png', (car[0] - 6.0, 2.5, car[2]), (car[0] + 14.0, 1.6, car[2]))
    View(f'{tag}-chase-b.png', (48.0 - 6.0, 2.5, 1.8), (48.0 + 14.0, 1.8, 1.8))
    View(f'{tag}-left.png', (20.0, 2.5, 3.0), (34.0, 6.0, -zf))
    View(f'{tag}-right.png', (20.0, 2.5, -3.0), (34.0, 6.0, zf))
    View(f'{tag}-back.png', (84.0, 2.5, -1.8), (60.0, 3.0, -1.0))
    View(f'{tag}-above.png', (-22.0, 30.0, 0.0), (40.0, 4.0, 0.0), fov=50.0)
    View(f'{tag}-pavement.png', (14.0, 1.7, -6.6), (40.0, 3.0, -8.2))
    dk.clear(shown)


def pictures_scale(parts, folder):
    """Three fronts straight on, each with a board the size of a door (0.9 by 2.1 m) and a post banded every 3 m."""
    shown = []
    x = 0.0
    for name in ('nbOld1', 'nbFlat4', 'nbClassic1', 'nbHarlem1', 'nbFlat12'):
        w = META['fronts'][name]['width']
        stand(shown, parts, name, (x + w / 2, 0.0, 0.0))
        b = B()
        fz = META['fronts'][name]['forward']['ground'] + 0.3
        b.poly([(x + 0.3, 0.0, fz), (x + 1.2, 0.0, fz), (x + 1.2, 2.1, fz), (x + 0.3, 2.1, fz)], S('#e0308a'), (0, 0, 1))
        for k in range(8):
            b.poly([(x, 3.0 * k, fz), (x + 0.2, 3.0 * k, fz), (x + 0.2, 3.0 * k + 3.0, fz), (x, 3.0 * k + 3.0, fz)], S('#ffe000' if k % 2 else '#101010'), (0, 0, 1))
        shown.append(dress(dk.bake(b.obj('measure-' + name))))
        x += w + 1.5
    dk.shot(os.path.join(folder, 'townb-scale.png'), shown, (0.0, 0.02, 1.0), width=2400, show=shown)
    dk.clear(shown)


def check_pictures(parts, folder):
    import drive_town
    import drive_cars
    kit_parts = drive_town.build()[0]
    cars = drive_cars.build()
    car_parts = cars[0] if isinstance(cars, tuple) else cars

    def all_pictures():
        pictures_scale(parts, folder)
        pictures_buildings(parts, folder)
        pictures_street(parts, folder, kit_parts, car_parts, False)
        pictures_street(parts, folder, kit_parts, car_parts, True)

    with_eevee(all_pictures)
    for o in list(kit_parts.values()) + list(car_parts.values()):
        o.hide_render = True
