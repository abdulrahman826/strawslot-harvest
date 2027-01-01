"""Builds and renders every StrawSlot picture from code. No downloaded models or textures.
blender -b --factory-startup -P blender/scene.py -- <map|wheat|region|truck|props|banner|weather> <out_dir> [scale] [samples]
"""
import bpy, sys, math, json
from pathlib import Path
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
STAGE, OUT = args[0], Path(args[1])
SCALE = float(args[2]) if len(args) > 2 else 1.0
SAMPLES = int(args[3]) if len(args) > 3 else 200
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(8)

# ---------- view: orthographic, so one pixel is the same length everywhere ----------
W, H, SPAN = 2400, 1440, 108.0          # pixels, pixels, world units across the picture
EL = math.radians(50)                    # camera height angle
TURN = math.radians(12)                  # fields are turned a little against the picture edge
PX = W / SPAN

def warp(p, q):
    """Farm grid to world. Gentle bends keep roads and fields from looking ruled."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    a, b = p + 1.5 * np.sin(q / 15 + .5), q + 1.4 * np.sin(p / 17 + 1.2)
    return a * math.cos(TURN) - b * math.sin(TURN), a * math.sin(TURN) + b * math.cos(TURN)

def screen(x, y, z=0):
    return W / 2 + x * PX, H / 2 - (y * math.sin(EL) + z * math.cos(EL)) * PX

# ---------- materials ----------
def srgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def material(name, rough=.8, noise=0., scale=3., bump=0., metal=0., coat=0., leaf=False, emit=None):
    """Colour comes from the mesh ('col'), noise adds natural variation."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    N, L = t.nodes, t.links
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    att = N.new('ShaderNodeAttribute'); att.attribute_name = 'col'
    color = att.outputs['Color']
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if coat: bsdf.inputs['Coat Weight'].default_value = coat
    if noise or bump:
        geo = N.new('ShaderNodeNewGeometry')
        tex = N.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = scale
        tex.inputs['Detail'].default_value = 8
        tex.inputs['Roughness'].default_value = .68
        L.new(geo.outputs['Position'], tex.inputs['Vector'])
        fac = next(o for o in tex.outputs if o.type == 'VALUE')
        if noise:
            rmp = N.new('ShaderNodeMapRange')
            rmp.inputs['From Min'].default_value, rmp.inputs['From Max'].default_value = .3, .7
            rmp.inputs['To Min'].default_value, rmp.inputs['To Max'].default_value = 1 - noise, 1 + noise
            L.new(fac, rmp.inputs['Value'])
            mul = N.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'
            L.new(color, mul.inputs[0]); L.new(rmp.outputs['Result'], mul.inputs['Scale'])
            color = mul.outputs['Vector']
        if bump:
            b = N.new('ShaderNodeBump')
            b.inputs['Strength'].default_value = bump
            b.inputs['Distance'].default_value = .08
            L.new(fac, b.inputs['Height']); L.new(b.outputs['Normal'], bsdf.inputs['Normal'])
    L.new(color, bsdf.inputs['Base Color'])
    if emit:
        L.new(color, bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = emit
    if leaf:                                 # light passes through leaves and straw
        tr, mix = N.new('ShaderNodeBsdfTranslucent'), N.new('ShaderNodeMixShader')
        mix.inputs['Fac'].default_value = .35
        L.new(color, tr.inputs['Color'])
        L.new(bsdf.outputs[0], mix.inputs[1]); L.new(tr.outputs[0], mix.inputs[2])
        L.new(mix.outputs[0], out.inputs['Surface'])
    return m

MATS = {}
def mat(name):
    spec = {
        'soil': dict(rough=.95, noise=.28, scale=.9, bump=.5),
        'road': dict(rough=.9, noise=.22, scale=1.1, bump=.25),
        'grass': dict(rough=.7, leaf=True),
        'straw': dict(rough=.65, noise=.3, scale=14, bump=.6),
        'strand': dict(rough=.55, leaf=True),
        'leaf': dict(rough=.55, leaf=True),
        'bark': dict(rough=.9, noise=.3, scale=6, bump=.6),
        'wall': dict(rough=.85, noise=.1, scale=1.5, bump=.1),
        'metal': dict(rough=.42, noise=.1, scale=1.2, metal=.55),
        'paint': dict(rough=.32, coat=.5),
        'rubber': dict(rough=.85),
        'glass': dict(rough=.06, coat=1.),
        'water': dict(rough=.05, noise=.12, scale=.5, bump=.12),
        'compost': dict(rough=.95, noise=.45, scale=5, bump=1.),
        'briq': dict(rough=.8, noise=.25, scale=9, bump=.5),
        'ember': dict(rough=.9, emit=1.5),
    }[name]
    if name not in MATS: MATS[name] = material(name, **spec)
    return MATS[name]

# ---------- mesh building with numpy: many small parts are merged into a few meshes ----------
class Build:
    def __init__(self): self.parts = {}
    def add(self, name, V, F, col, smooth=False):
        V, F = np.asarray(V, np.float32).reshape(-1, 3), np.asarray(F, np.int32)
        col = np.broadcast_to(np.asarray(col, np.float32), (len(V), 3))
        self.parts.setdefault((name, F.shape[1], smooth), []).append((V, F, col))
    def scatter(self, name, V, F, pos, rot, scale, col, smooth=False, tilt=None):
        """Copies a small template to many places. scale: (n,) or (n,3). col: (n,3)."""
        V, F, pos, n = np.asarray(V, float), np.asarray(F), np.asarray(pos, float), len(pos)
        if not n: return
        s = np.asarray(scale, float); s = s.reshape(n, 1, -1) if s.ndim else s
        P = V[None] * s
        if tilt is not None:
            c, k = np.cos(tilt)[:, None], np.sin(tilt)[:, None]
            P = np.stack([P[..., 0] * c + P[..., 2] * k, P[..., 1] * np.ones_like(c), -P[..., 0] * k + P[..., 2] * c], -1)
        c, k = np.cos(rot)[:, None], np.sin(rot)[:, None]
        P = np.stack([P[..., 0] * c - P[..., 1] * k, P[..., 0] * k + P[..., 1] * c, P[..., 2] * np.ones_like(c)], -1) + pos[:, None]
        faces = (F[None] + (np.arange(n) * len(V))[:, None, None]).reshape(-1, F.shape[1])
        self.add(name, P.reshape(-1, 3), faces, np.repeat(np.asarray(col, float), len(V), 0), smooth)
    def finish(self, label):
        objs = []
        for (name, k, smooth), items in self.parts.items():
            base, Vs, Fs, Cs = 0, [], [], []
            for V, F, C in items: Vs.append(V); Fs.append(F + base); Cs.append(C); base += len(V)
            V, F, C = np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Cs)
            me = bpy.data.meshes.new(f'{label}_{name}_{k}')
            me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel())
            me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
            me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32))
            me.update(calc_edges=True)
            me.polygons.foreach_set('use_smooth', np.full(len(F), smooth))
            a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
            a.data.foreach_set('color', np.concatenate([np.clip(C, 0, 1), np.ones((len(C), 1), np.float32)], 1).ravel())
            me.materials.append(mat(name))
            o = bpy.data.objects.new(me.name, me)
            bpy.context.scene.collection.objects.link(o); objs.append(o)
        return objs

def rounded_box(size, r=.08, n=4):
    h = np.asarray(size, float) / 2; r = min(r, h.min() * .98)
    g = np.linspace(-1, 1, n + 1); a, b = np.meshgrid(g, g, indexing='ij'); a, b = a.ravel(), b.ravel()
    V, F, idx = [], [], np.arange((n + 1) ** 2).reshape(n + 1, n + 1)
    quad = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    for ax in range(3):
        for s in (-1, 1):
            P = np.zeros((len(a), 3)); P[:, ax] = s; P[:, (ax + 1) % 3] = a; P[:, (ax + 2) % 3] = b
            F.append((quad if s > 0 else quad[:, ::-1]) + len(V) * len(a)); V.append(P)
    P = np.concatenate(V) * h
    core = np.clip(P, -(h - r), h - r); d = P - core
    ln = np.linalg.norm(d, axis=1, keepdims=True)
    return np.where(ln > 1e-9, core + d / np.maximum(ln, 1e-9) * r, P), np.concatenate(F)

def cylinder(r0, r1, h, n=20, caps=True):
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    ring = lambda r, z: np.stack([r * np.cos(t), r * np.sin(t), np.full(n, z)], 1)
    V = np.concatenate([ring(r0, 0), ring(r1, h), [[0, 0, 0], [0, 0, h]]]); i = np.arange(n); j = (i + 1) % n
    side = np.stack([i, j, j + n, i + n], 1)
    F = [side]
    if caps: F += [np.stack([i + n, j + n, j + n, np.full(n, 2 * n + 1)], 1), np.stack([j, i, i, np.full(n, 2 * n)], 1)]
    return V, np.concatenate(F)

def grid(nx, ny):
    i = np.arange((nx + 1) * (ny + 1)).reshape(nx + 1, ny + 1)
    return np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)

def turn(V, rot, at=(0, 0, 0)):
    V = np.asarray(V, float); c, s = math.cos(rot), math.sin(rot)
    return np.stack([V[:, 0] * c - V[:, 1] * s, V[:, 0] * s + V[:, 1] * c, V[:, 2]], 1) + np.asarray(at, float)

def tint(h, n, spread=.14):
    """n slightly different versions of one colour."""
    return srgb(h) * (1 + rng.normal(0, spread, (n, 1))) * (1 + rng.normal(0, spread / 4, (n, 3)))

def tuft(blades, height, lean, width):
    V, F = [], []
    for i in range(blades):
        a, l = rng.uniform(0, 6.283), rng.uniform(.3, 1) * lean
        d, s = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0]) * width
        h = height * rng.uniform(.7, 1.1); root = d * rng.uniform(0, .06); k = len(V)
        V += [root - s, root + s, root + d * l * .4 + s * .8 + [0, 0, h * .6], root + d * l * .4 - s * .8 + [0, 0, h * .6], root + d * l + [0, 0, h]]
        F += [[k, k + 1, k + 2], [k, k + 2, k + 3], [k + 3, k + 2, k + 4]]
    return np.array(V), np.array(F)

# ---------- straw ----------
BALE = np.array([1.75, .95, .8])
STRAW, STALK = 'd3b678', 'a5946b'
def strands(b, centers, rots, per, color, size=BALE, length=.3, width=.012):
    """Loose straws lying on and sticking out of bale surfaces."""
    n = len(centers) * per
    which = np.repeat(np.arange(len(centers)), per); h = size / 2
    P = rng.uniform(-1, 1, (n, 3)); ax = rng.choice(3, n, p=[.2, .4, .4]); P[np.arange(n), ax] = np.sign(P[np.arange(n), ax]); N = np.zeros((n, 3)); N[np.arange(n), ax] = P[np.arange(n), ax]
    P = P * h * .985
    D = rng.normal(0, 1, (n, 3)) * [1.6, .8, .5]; D -= N * (D * N).sum(1, keepdims=True); D /= np.linalg.norm(D, axis=1, keepdims=True)
    D += N * rng.uniform(.0, .45, (n, 1)); L = length * rng.uniform(.4, 1.2, (n, 1)); S = np.cross(D, N) * width
    quad = np.stack([P - S, P + S, P + D * L + S * .6, P + D * L - S * .6], 1)
    c, s = np.cos(rots[which])[:, None], np.sin(rots[which])[:, None]
    quad = np.stack([quad[..., 0] * c - quad[..., 1] * s, quad[..., 0] * s + quad[..., 1] * c, quad[..., 2]], -1) + centers[which][:, None]
    b.add('strand', quad.reshape(-1, 3), np.arange(n * 4).reshape(-1, 4), np.repeat(tint(color, n, .22), 4, 0))

def bales(b, centers, rots, color=STRAW, per=90, twine=True, detail=5, length=.3, width=.012):
    centers, rots = np.asarray(centers, float), np.asarray(rots, float)
    V, F = rounded_box(BALE, .13, detail)
    V = V + rng.normal(0, .012, V.shape)
    b.scatter('straw', V, F, centers, rots, np.ones(len(centers)), tint(color, len(centers), .08), True)
    if twine:
        for dx in (-.45, .45):
            T, G = rounded_box((.035, BALE[1] + .03, BALE[2] + .03), .13, 5)
            b.scatter('paint', T + [dx, 0, 0], G, centers, rots, np.ones(len(centers)), tint('b5562b', len(centers), .05), True)
    strands(b, centers, rots, per, color, length=length, width=width)

def stack(rows, layers, rot, at, jitter=.05):
    """A stepped heap, wide at the bottom."""
    C, R = [], []
    for z in range(layers):
        for i in range(rows[0] - z):
            for j in range(rows[1]):
                C.append([(j - (rows[1] - 1) / 2) * (BALE[0] + .06), (i - (rows[0] - z - 1) / 2) * (BALE[1] + .05), BALE[2] * (z + .5)])
                R.append(rng.normal(0, jitter))
    C = np.array(C) + rng.normal(0, .03, (len(C), 3)) * [1, 1, 0]
    return turn(C, rot, at), np.array(R) + rot

# ---------- trees ----------
def tree(b, x, y, h, kind):
    r = {'round': .36, 'tall': .15, 'small': .42}[kind] * h
    V, F = cylinder(.035 * h, .018 * h, h * .62, 8); b.add('bark', V + [x, y, 0], F, srgb('6b5641'), True)
    k = {'round': 13, 'tall': 9, 'small': 7}[kind]
    if kind == 'tall': C = np.stack([rng.normal(0, r * .3, k), rng.normal(0, r * .3, k), np.linspace(h * .3, h * .95, k)], 1); R = r * np.linspace(1.15, .5, k)
    else:
        a, d = rng.uniform(0, 6.283, k), r * np.sqrt(rng.uniform(0, 1, k)) * .75
        C = np.stack([d * np.cos(a), d * np.sin(a), h * .66 + rng.uniform(-.14, .2, k) * h], 1); R = r * rng.uniform(.42, .62, k)
    n = int(330 * (h / 5) ** 1.5) + 60; N = n * k
    D = rng.normal(0, 1, (N, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); which = np.repeat(np.arange(k), n)
    P = C[which] + D * (R[which] * rng.uniform(.65, 1.05, N))[:, None] + [x, y, 0]
    A = rng.normal(0, 1, (N, 3)) + D; A /= np.linalg.norm(A, axis=1, keepdims=True)
    T = np.cross(A, rng.normal(0, 1, (N, 3))); T /= np.linalg.norm(T, axis=1, keepdims=True); U = np.cross(A, T); s = (.11 * rng.uniform(.6, 1.3, N))[:, None]
    quad = np.stack([P - T * s * 1.5, P - U * s * .7, P + T * s * 1.5, P + U * s * .7], 1)
    base = {'round': '55703f', 'tall': '6a8150', 'small': '7a8b4f'}[kind]
    shade = (.75 + .35 * (P[:, 2] - P[:, 2].min()) / np.ptp(P[:, 2]))[:, None]
    b.add('leaf', quad.reshape(-1, 3), np.arange(N * 4).reshape(-1, 4), np.repeat(tint(base, N, .16) * shade, 4, 0))

# ---------- vehicles ----------
def truck(loaded):
    """Faces +x, wheels on z=0, about 5.8 units long."""
    b = Build()
    def box(size, at, color, m='paint', r=.06, n=4):
        V, F = rounded_box(size, r, n); b.add(m, V + np.array(at), F, srgb(color), True)
    box((5.5, .9, .22), (-.1, 0, .62), '2b2f31', 'rubber')
    box((1.45, 1.95, 1.0), (2.1, 0, 1.1), '1f62a8', r=.16, n=6)
    box((1.25, 1.85, .85), (2.0, 0, 1.92), '1f62a8', r=.2, n=6)
    box((.1, 1.55, .58), (2.62, 0, 1.92), '16222b', 'glass', .04)
    for s in (-1, 1):
        box((.75, .05, .5), (2.05, .92 * s, 1.95), '16222b', 'glass', .02)
        box((.08, .34, .2), (2.83, .66 * s, .98), 'fff3c4', 'glass', .03)
        box((.12, .1, .3), (2.55, 1.13 * s, 1.7), '20282d', 'rubber', .03)
    box((.06, 1.0, .42), (2.83, 0, 1.12), 'e9edf0', 'metal', .02)
    box((.2, 2.0, .24), (2.88, 0, .66), 'f0f2f2', 'metal', .05)
    box((1.0, 1.7, .1), (1.95, 0, 2.38), 'f2f4f4', r=.04)
    box((4.0, 2.15, .16), (-.85, 0, .98), '7b5a3a', 'bark', .03)
    for s in (-1, 1):
        for z in (1.28, 1.58): box((4.0, .06, .16), (-.85, 1.06 * s, z), 'e8b13a', r=.02, n=2)
        for x in np.linspace(-2.75, 1.05, 6): box((.09, .08, .85), (x, 1.09 * s, 1.38), '7c2f23', r=.02, n=2)
    for z in (1.28, 1.58): box((.06, 2.1, .16), (-2.84, 0, z), 'e8b13a', r=.02, n=2)
    box((.08, 2.1, 1.5), (1.17, 0, 1.75), 'e8b13a', r=.02, n=2)
    V, F = cylinder(.47, .47, .34, 28)
    Hc, G = cylinder(.24, .2, .36, 16)
    for x in (2.05, -1.3, -2.25):
        for s in (-1, 1):
            rot = lambda P: np.stack([P[:, 0], P[:, 2] * s, P[:, 1] * -s], 1)
            b.add('rubber', rot(V) + [x, s * .72, .47], F, srgb('1c1d1e'), True)
            b.add('metal', rot(Hc) + [x, s * .72, .47], G, srgb('c9ccce'), True)
    if loaded:
        C, R = [], []
        for z in range(3):
            for i in range(2):
                for j in range(2):
                    C.append([-.85 + (j - .5) * 1.9 * (1 - .03 * z), (i - .5) * 1.02, 1.08 + BALE[2] * (z + .5)]); R.append(rng.normal(0, .03))
        bales(b, C, R, per=110, detail=5)
        for x in (-1.75, .05):
            V, F = rounded_box((.05, 2.14, 2.5), .16, 6); b.add('rubber', V + [x, 0, 2.27], F, srgb('3b3f3a'), True)
    return b.finish('loaded' if loaded else 'empty')

def tractor():
    """Faces +x, about 3.4 units long, pulling a harrow."""
    b = Build()
    def box(size, at, color, m='paint', r=.06):
        V, F = rounded_box(size, r, 4); b.add(m, V + np.array(at), F, srgb(color), True)
    box((1.7, .72, .6), (.85, 0, 1.05), 'c8321f', r=.14); box((.9, 1.0, .3), (-.45, 0, .95), 'c8321f'); box((.5, .5, .5), (-.5, 0, 1.3), '22262a', 'rubber')
    box((1.35, 1.25, .08), (-.4, 0, 2.3), 'e9e5d8'); box((.05, .6, .4), (1.71, 0, 1.0), '20262a', 'rubber', .02)
    for x in (-1., .2):
        for y in (-.55, .55): box((.06, .06, 1.3), (x, y, 1.65), '2a2e31', 'metal', .02)
    V, F = cylinder(.05, .05, .9, 10); b.add('metal', V + [1.2, .2, 1.3], F, srgb('3a3d3f'), True)
    for x, r, w in ((-.45, .78, .42), (1.35, .46, .28)):
        V, F = cylinder(r, r, w, 32); Hc, G = cylinder(r * .55, r * .5, w + .03, 20)
        for s in (-1, 1):
            rot = lambda P: np.stack([P[:, 0], P[:, 2] * s, P[:, 1] * -s], 1)
            b.add('rubber', rot(V) + [x, s * .42, r], F, srgb('1c1d1e'), True); b.add('paint', rot(Hc) + [x, s * .42, r], G, srgb('e3b33a'), True)
    for x in (-1.7, -2.3): box((.1, 2.8, .1), (x, 0, .45), '3d6b8c', 'metal', .02)
    for y in np.linspace(-1.3, 1.3, 9): box((.06, .06, .45), (-1.7 - .6 * (int(y * 10) % 2), y, .25), '55595c', 'metal', .02)
    return b.finish('tractor')

def park(objs, p, q, turned=0.):
    x0, y0 = warp(p, q); x1, y1 = warp(p + 1, q)
    for o in objs: o.location = (x0, y0, .08); o.rotation_euler = (0, 0, math.atan2(y1 - y0, x1 - x0) + math.radians(turned))

# ---------- hubs ----------
def shed(b, frame, p, q, size, wall, roof, open_sides=False, along='p'):
    """A gabled building with a corrugated roof. frame maps local farm coordinates to the world."""
    w, d, h = size; rise = d * .2
    def put(m, V, F, c, smooth=False):
        V = np.asarray(V, float); b.add(m, frame(V + [p, q, 0]), F, srgb(c), smooth)
    if open_sides:
        for x in np.linspace(-w / 2 + .3, w / 2 - .3, 5):
            for y in (-d / 2 + .3, d / 2 - .3):
                V, F = rounded_box((.24, .24, h), .03, 1); put('metal', V + [x, y, h / 2], F, '8f979a')
    else:
        V, F = rounded_box((w, d, h), .04, 1); put('wall', V + [0, 0, h / 2], F, wall)
        tri = [[-w / 2, -d / 2, h], [-w / 2, d / 2, h], [-w / 2, 0, h + rise], [w / 2, -d / 2, h], [w / 2, d / 2, h], [w / 2, 0, h + rise]]
        put('wall', tri, [[0, 1, 2], [3, 5, 4]], wall)
        V, F = rounded_box((2.6, .12, h * .72), .03, 1); put('metal', V + [w * .22, -d / 2 - .03, h * .36], F, '4d5a5e')
        V, F = rounded_box((1.0, .12, 1.9), .03, 1); put('paint', V + [-w * .34, -d / 2 - .03, .95], F, '3e5a4a')
        for x in (-.18, -.06): V, F = rounded_box((.9, .1, .7), .03, 1); put('glass', V + [w * x, -d / 2 - .03, h * .62], F, '24343b')
    n = 170; x = np.linspace(-w / 2 - .4, w / 2 + .4, n + 1); ripple = .055 * np.sin(x * 2 * math.pi / .42)
    for s in (-1, 1):
        rows = [[x, np.full_like(x, s * (d / 2 + .5) * t), h + rise * (1 - t * (d / 2 + .5) / (d / 2)) + .1 + ripple] for t in (0, .5, 1)]
        V = np.stack([np.stack(r, 1) for r in rows]).reshape(-1, 3)
        put('metal', V, grid(2, n) if s > 0 else grid(2, n)[:, ::-1], roof, True)

def briquettes(b, n, center, spread, height, size=1.):
    V, F = cylinder(.12 * size, .12 * size, .5 * size, 14)
    V = V - [0, 0, .27 * size]
    r = spread * np.sqrt(rng.uniform(0, 1, n)); a = rng.uniform(0, 6.283, n); z = height * np.maximum(0, 1 - r / spread) * rng.uniform(.75, 1.0, n)
    pos = np.stack([center[0] + r * np.cos(a), center[1] + r * np.sin(a), center[2] + z + .12 * size], 1)
    b.scatter('briq', V, F, pos, rng.uniform(0, 6.283, n), np.ones(n), tint('a87b45', n, .14), False, rng.normal(math.pi / 2, .35, n))

def mound(b, frame, p, q, L, wd, h, color='4a3524'):
    nx, ny = int(L / .09), int(wd / .09)
    x, y = np.meshgrid(np.linspace(-L / 2, L / 2, nx + 1), np.linspace(-wd / 2, wd / 2, ny + 1), indexing='ij')
    end = np.clip((np.abs(x) - (L - wd) / 2) / (wd / 2), 0, 1)          # rounded ends
    lump = .1 * np.sin(x * 3.1 + 2 * np.sin(y * 4)) + .07 * np.sin(x * 7.7 + y * 5) + rng.normal(0, .025, x.shape)
    z = h * np.clip(1 - (2 * y / wd) ** 2 - end ** 2, 0, 1) ** .8; z = z * (1 + lump)
    V = np.stack([x.ravel() + p, y.ravel() + q, z.ravel() - .02], 1)
    b.add('compost', frame(V), grid(nx, ny), srgb(color), True)
    n = int(L * wd * 20); i = rng.integers(0, len(V), n)
    S = np.array([[-.16, -.012, 0], [.16, -.012, 0], [.16, .012, 0], [-.16, .012, 0]])
    b.scatter('strand', S, [[0, 1, 2, 3]], frame(V[i]) + [0, 0, .03], rng.uniform(0, 6.283, n), rng.uniform(.5, 1.2, n), tint('9a7b48', n, .3), False, rng.normal(0, .5, n))

# ---------- the farm ----------
ROADS_P, ROADS_Q, ROAD = (-30, 0, 30), (-15, -6, 15), 1.65      # half width of road
SPOTS = {'C': (-38.6, 1), 'F': (-21.8, 1), 'D': (-8.4, 1), 'I': (8.4, 1), 'E': (21.8, 1), 'H': (38.6, 1),
         'L': (-38.6, -1), 'B': (-21.8, -1), 'J': (-8.4, -1), 'K': (8.4, -1), 'G': (21.8, -1), 'A': (38.6, -1)}
MAIZE = 'EHK'
HUB_P = {'X': -15., 'Y': 15.}
LOT_Q, LOT_W, LOT_D = 23.6, 12.2, 11.8

def flat(V):                                   # farm grid coordinates to world, height kept
    V = np.asarray(V, float); x, y = warp(V[:, 0], V[:, 1]); return np.stack([x, y, V[:, 2]], 1)
def local_frame(p, q):                         # rigid placement for buildings, so walls stay straight
    x0, y0 = warp(p, q); x1, y1 = warp(p + 1, q); a = math.atan2(y1 - y0, x1 - x0)
    return lambda V: turn(np.asarray(V, float) - [p, q, 0], a, (x0, y0, 0))

def parcel(b, p0, p1, q0, q1, kind):
    step = .16; nx, ny = max(2, int((p1 - p0) / step)), max(2, int((q1 - q0) / step))
    p, q = np.meshgrid(np.linspace(p0, p1, nx + 1), np.linspace(q0, q1, ny + 1), indexing='ij')
    edge = np.minimum(np.minimum(p - p0, p1 - p), np.minimum(q - q0, q1 - q))
    z = .03 + .2 * np.exp(-((edge - .3) / .22) ** 2) + rng.normal(0, .008, p.shape)
    inside = edge > .6
    if kind == 'plough': z += inside * .09 * np.sin(q * 2 * math.pi / .75)
    base = {'stubble': 'a68d62', 'plough': '735a45', 'crop': '5f5a3c', 'cane': '5f5a3c', 'sprout': '7c6a4c', 'mustard': '5f5a3c', 'wheat': '6f5c43'}[kind]
    col = np.where(inside.ravel()[:, None], srgb(base), srgb('8f8357'))
    b.add('soil', flat(np.stack([p.ravel(), q.ravel(), z.ravel()], 1)), grid(nx, ny), col, True)
    if kind == 'plough': return
    gap, along, tall, spread, color = {'stubble': (.36, .13, .27, .07, 'cdb27a'), 'crop': (.34, .15, .5, .22, '71894c'), 'cane': (.5, .2, 1.25, .42, '84975a'),
        'sprout': (.5, .2, .22, .12, '879a5c'), 'mustard': (.36, .16, .62, .2, '7d9050'), 'wheat': (.42, .1, .34, .12, '9cc653')}[kind]
    P, Q = np.meshgrid(np.arange(p0 + .7, p1 - .6, along), np.arange(q0 + .7, q1 - .6, gap)); P, Q = P.ravel(), Q.ravel(); n = len(P)
    keep = rng.uniform(0, 1, n) < .93; P, Q = P[keep], Q[keep]; n = len(P)
    pos = flat(np.stack([P + rng.normal(0, .04, n), Q + rng.normal(0, .03, n), np.full(n, .03)], 1))
    patch = 1 + .13 * np.sin(P * .8 + 1.3 * np.sin(Q * .5))
    V, F = tuft(7, tall, spread, .016 if kind == 'stubble' else .024)
    b.scatter('grass', V, F, pos, rng.uniform(0, 6.283, n), rng.uniform(.75, 1.2, n), tint(color, n, .13) * patch[:, None])
    if kind == 'mustard':
        S = np.array([[-.07, -.07, 0], [.07, -.07, 0], [.07, .07, 0], [-.07, .07, 0]]); k = n * 2
        b.scatter('leaf', S, [[0, 1, 2, 3]], np.repeat(pos, 2, 0) + np.stack([rng.normal(0, .1, k), rng.normal(0, .1, k), rng.uniform(.5, .72, k)], 1), rng.uniform(0, 6, k), rng.uniform(.6, 1.3, k), tint('dcbf4a', k, .1), False, rng.normal(0, .5, k))
    if kind == 'stubble':                       # loose straw left on the ground
        k = int((p1 - p0) * (q1 - q0) * 26)
        S = np.array([[-.2, -.012, 0], [.2, -.012, 0], [.2, .012, 0], [-.2, .012, 0]])
        at = flat(np.stack([rng.uniform(p0 + .7, p1 - .7, k), rng.uniform(q0 + .7, q1 - .7, k), rng.uniform(.06, .22, k)], 1))
        b.scatter('strand', S, [[0, 1, 2, 3]], at, rng.uniform(0, 6.283, k), rng.uniform(.5, 1.3, k), tint('dcc794', k, .15), False, rng.normal(0, .25, k))

def ribbon(b, name, pts, half, z, color):
    pts = np.asarray(pts, float); T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); S = np.stack([-T[:, 1], T[:, 0]], 1)
    off = np.linspace(-1, 1, 9); rag = half * (1 + rng.normal(0, .035, (len(pts), 1)) * (np.abs(off) > .9))
    P = pts[:, None] + S[:, None] * (off * rag)[..., None]
    V = np.concatenate([P, np.broadcast_to((z - .05 * off ** 2)[None, :, None], P.shape[:2] + (1,))], -1).reshape(-1, 3)
    shade = np.tile(1 + .12 * np.exp(-((np.abs(off) - .45) / .15) ** 2), len(pts))[:, None]
    b.add(name, V, grid(len(pts) - 1, 8), srgb(color) * shade, True)

def line(p0, q0, p1, q1, step=.5):
    n = max(2, int(math.hypot(p1 - p0, q1 - q0) / step)); return np.stack(warp(np.linspace(p0, p1, n + 1), np.linspace(q0, q1, n + 1)), 1)

def farm(sown=False):
    global rng
    b = Build()
    n = 260; x, y = np.meshgrid(np.linspace(-85, 85, n + 1), np.linspace(-75, 75, n + 1), indexing='ij')
    b.add('soil', np.stack([x.ravel(), y.ravel(), np.full(x.size, -.02)], 1), grid(n, n), srgb('7f7d54') * (1 + .16 * np.sin(x.ravel() / 6 + 2 * np.sin(y.ravel() / 9)))[:, None], True)
    roads = [line(p, -75, p, 75) for p in ROADS_P] + [line(-90, q, 90, q) for q in (-15, 15)] + [line(-30, -6, 30, -6)]
    for r in roads: ribbon(b, 'soil', r, ROAD + 1.1, .03, 'a08e6d')
    for i, r in enumerate(roads): ribbon(b, 'road', r, ROAD, .07 + .004 * i, '625f5b')
    for r in roads:                              # broken line in the middle of the road
        T = np.gradient(r, axis=0); S = np.array([[-.55, -.055, 0], [.55, -.055, 0], [.55, .055, 0], [-.55, .055, 0]])
        i = [k for k in range(0, len(r), 6) if not any(o is not r and np.hypot(*(o - r[k]).T).min() < 2.6 for o in roads)]   # none at a crossing
        at, way = r[i], np.arctan2(T[i, 1], T[i, 0]); b.scatter('paint', S, [[0, 1, 2, 3]], np.c_[at, np.full(len(at), .1)], way, np.ones(len(at)), np.tile(srgb('cfc8b4'), (len(at), 1)))
    # harvested fields of the plan
    for k, (p, s) in SPOTS.items():
        lo, hi = sorted((s * (LOT_Q - LOT_D / 2), s * (LOT_Q + LOT_D / 2)))
        parcel(Build() if sown else b, p - LOT_W / 2, p + LOT_W / 2, lo, hi, 'stubble')
        if sown:                                 # own random numbers, so everything around the field stays the same
            shared, rng = rng, np.random.default_rng(ord(k))
            parcel(b, p - LOT_W / 2, p + LOT_W / 2, lo, hi, 'wheat'); rng = shared
    # everything around them
    kinds = ['crop', 'plough', 'crop', 'cane', 'sprout', 'crop', 'mustard', 'plough', 'sprout', 'crop']; i = 0
    def strip(p0, p1, q0, q1):
        nonlocal i
        p = p0
        while p < p1 - 3:
            w = min(rng.uniform(8, 14), p1 - p); w = p1 - p if p1 - p - w < 5 else w
            parcel(b, p + .2, p + w - .2, q0, q1, kinds[i % len(kinds)]); i += 1; p += w
    for s in (1, -1):
        for a, c in ((-68, -45.2), (45.2, 68)): strip(a, c, *sorted((s * 17.8, s * 29.4)))
    for a, c in ((-68, -32.8), (-27.2, -2.8), (2.8, 27.2), (32.8, 68)):
        strip(a, c, -41.5, -30.2); strip(a, c, -54, -42.2); strip(a, c, 41.5, 52)
    strip(34, 68, -12.2, -1); strip(34, 68, -.2, 12.2); strip(-68, -47, -12.2, 12.2)
    # canal behind the top fields
    ribbon(b, 'soil', line(-90, 35, 90, 35), 3.6, .1, '9a8a5c')
    ribbon(b, 'water', line(-90, 35, 90, 35), 2.2, .14, '55716c')
    for p in ROADS_P:
        V, F = rounded_box((2 * ROAD + 1, 6.4, .3), .05, 2); f = local_frame(p, 35); b.add('wall', f(V + [p, 35, .18]), F, srgb('9c968a'))
        for s in (-1, 1): V, F = rounded_box((.25, 6.4, .6), .05, 2); b.add('wall', f(V + [p + s * (ROAD + .4), 35, .5]), F, srgb('b5afa2'))
    # hub yards
    for k, p in HUB_P.items():
        nx = 60; P, Q = np.meshgrid(np.linspace(p - 12, p + 12, nx + 1), np.linspace(-12.2, 12, nx + 1), indexing='ij')
        b.add('road', flat(np.stack([P.ravel(), Q.ravel(), np.full(P.size, .045)], 1)), grid(nx, nx), srgb('998e7a'), True)
    f = local_frame(-15, 4)                      # X: briquette plant
    shed(b, f, -17.5, 4.2, (12, 7, 3.4), 'cfcabb', '74877f'); shed(b, f, -7.6, 5.6, (5, 5, 2.4), 'cfc3a6', '94604a')
    V, F = cylinder(.38, .3, 6.2, 18); b.add('wall', f(V + [-22.6, 7.6, 0]), F, srgb('b9604a'), True)
    V, F = cylinder(1.25, 1.25, 3.4, 28); b.add('metal', f(V + [-10.3, .9, .5]), F, srgb('c7ced0'), True)
    V, F = cylinder(1.3, .15, .9, 28); b.add('metal', f(V + [-10.3, .9, 3.9]), F, srgb('b3bcbf'), True)
    belt, F = rounded_box((6, .7, .16), .04, 2); a = -.42
    belt = np.stack([belt[:, 0] * math.cos(a) + belt[:, 2] * math.sin(a), belt[:, 1], -belt[:, 0] * math.sin(a) + belt[:, 2] * math.cos(a)], 1); b.add('metal', f(belt + [-13.4, -.6, 2.0]), F, srgb('d49a2a'))
    x, y = warp(-22, -10.3); briquettes(b, 900, (x, y, .05), 1.9, 1.35); x, y = warp(-17.6, -10.2); briquettes(b, 650, (x, y, .05), 1.6, 1.15)
    f = local_frame(15, 4)                       # Y: compost yard
    shed(b, f, 19.4, 5.6, (11, 6, 2.9), 'd9d5c8', '8f6150', True)
    mound(b, f, 19.4, 5.6, 8.5, 3.2, 1.3, '5a4229')
    for i, q in enumerate((8.6, 5.4, 2.2)): mound(b, f, 8.3, q, 9.5, 2.1, 1.05, ('3e2c1f', '4e3825', '65492c')[i])
    for p, L in ((8.6, 7), (20.4, 8)): mound(b, f, p, -10.4, L, 2.0, .95, '46321f')
    # village on the left, beyond the road
    for p, q, w, d, h, c in ((-39, 6, 5, 4, 2.6, 'e6d9bf'), (-44, 4.2, 4, 3.6, 2.4, 'c98d64'), (-36.2, 1.2, 3.6, 3.2, 2.3, 'dfe3dc'), (-41.6, -.8, 4.2, 3.4, 2.5, 'e9c9a0'),
                             (-37.2, -5.2, 4, 3.2, 2.4, 'b9785a'), (-43.8, -5.8, 4.4, 3.6, 2.6, 'e2dcc8'), (-35.6, 9.6, 3, 2.6, 2.1, 'c7b48d')):
        f = local_frame(p, q)
        V, F = rounded_box((w, d, h), .04, 1); b.add('wall', f(V + [p, q, h / 2]), F, srgb(c))
        for (sx, sy, ox, oy) in ((w, .16, 0, d / 2 - .08), (w, .16, 0, -d / 2 + .08), (.16, d, w / 2 - .08, 0), (.16, d, -w / 2 + .08, 0)):
            V, F = rounded_box((sx, sy, .4), .02, 1); b.add('wall', f(V + [p + ox, q + oy, h + .2]), F, srgb(c) * .93)
        V, F = rounded_box((.75, .1, 1.5), .02, 1); b.add('paint', f(V + [p - w * .2, q - d / 2 - .02, .75]), F, srgb('2f5d73'))
        V, F = rounded_box((.8, .1, .6), .02, 1); b.add('glass', f(V + [p + w * .2, q - d / 2 - .02, 1.4]), F, srgb('2a3438'))
        V, F = cylinder(.5, .5, .8, 18); b.add('paint', f(V + [p + w * .25, q + d * .2, h]), F, srgb('20262a'), True)
    # power line on the far side of the upper road
    for p in np.arange(-56, 60, 9.5):
        x, y = warp(p, 17.35); V, F = cylinder(.09, .06, 4.2, 8); b.add('wall', V + [x, y, 0], F, srgb('b8b3a6'), True)
        V, F = rounded_box((.09, 1.3, .1), .02, 1); b.add('wall', V + [x, y, 3.95], F, srgb('8d8779'))
    # trees: rejected when they would hide a road, a hub or a field of the plan
    samples = np.concatenate(roads)
    clear = [(flat([[p, s * LOT_Q, 0]])[0][:2], 7.) for p, s in SPOTS.values()] + [(flat([[p, 0, 0]])[0][:2], 12.5) for p in HUB_P.values()]
    placed = []
    def try_tree(p, q, h, kind):
        x, y = warp(p, q); r = .4 * h if kind != 'tall' else .18 * h
        hidden = y + np.linspace(-r * .5, h * math.cos(EL) / math.sin(EL) + r * .3, 8)
        if any((np.hypot(samples[:, 0] - x, samples[:, 1] - v) < ROAD + r * .75).any() for v in hidden): return
        if any(math.hypot(c[0] - x, c[1] - v) < rad for c, rad in clear for v in hidden): return
        if any(math.hypot(a - x, e - y) < (r + s) * .62 for a, e, s in placed): return
        placed.append((x, y, r)); tree(b, x, y, h, kind)
    for p in np.arange(-66, 68, 2.1): try_tree(p + rng.normal(0, .3), 40.6, rng.uniform(4.6, 6.6), 'tall')
    for _ in range(900):
        p, q = rng.uniform(-66, 66), rng.uniform(-53, 53)
        boundary = min(abs(q - v) for v in (-54, -41.8, -29.8, 41.2, -.6, 12.6, 31)) < .8 or (p < -33 and abs(q) < 12)
        if boundary and len(placed) < 190: try_tree(p, q, rng.uniform(2.6, 5.4), rng.choice(['round', 'round', 'small', 'tall']))
    # grass and weeds on verges
    n = 60000; P = np.stack([rng.uniform(-66, 66, n), rng.uniform(-55, 55, n)], 1); xy = np.stack(warp(P[:, 0], P[:, 1]), 1)
    near = np.zeros(n, bool)
    for q in (-15, 15, -29.8, -41.8, 41, 31.2, 38.9): near |= (np.abs(P[:, 1] - q) < 2.75) & (np.abs(P[:, 1] - q) > (2.15 if abs(q) == 15 else 0))
    for p in ROADS_P: near |= (np.abs(P[:, 0] - p) < 2.75) & (np.abs(P[:, 0] - p) > 2.2)
    for p in ROADS_P: near &= np.abs(P[:, 0] - p) > 2.2
    for q in (-15, 15): near &= np.abs(P[:, 1] - q) > 2.2
    near &= (np.abs(P[:, 1] + 6) > 3) | (np.abs(P[:, 0]) > 33)
    near &= ~((np.abs(P[:, 0]) < 27) & (np.abs(P[:, 1]) < 12.4)); near &= np.abs(P[:, 1] - 35) > 3.1
    xy = xy[near]; n = len(xy); V, F = tuft(8, .3, .18, .022)
    b.scatter('grass', V, F, np.concatenate([xy, np.full((n, 1), .02)], 1), rng.uniform(0, 6, n), rng.uniform(.6, 1.6, n), tint('8c9a4a', n, .2))
    return b.finish('farm')

def extras():
    """Things that stand still in the yards and fields. They never touch a road or a field of the plan."""
    park(truck(False), -8.2, -1.6, 180); park(truck(True), 8.4, -2.2, 0); park(tractor(), -47, 25, 0); park(tractor(), 44.5, -36.5, 180)
    b = Build(); x, y = warp(-24.6, -1.6); C, R = stack((4, 2), 3, TURN, (x, y, .05)); bales(b, C, R, STRAW, 90, True, 4, .32, .02); b.finish('yardbales')

def lot_bales(k):
    p, s = SPOTS[k]; b = Build(); color = STALK if k in MAIZE else STRAW
    x0, y0 = warp(p, s * LOT_Q); x1, y1 = warp(p + 1, s * LOT_Q); a = math.atan2(y1 - y0, x1 - x0)
    C, R = stack((4, 3), 3, a, (x0, y0, .05)); C, R = list(C), list(R)
    for dp, dq in ((-4.5, 2.6), (4.3, 3.0), (-4.3, -2.6), (4.6, -2.2), (0, 4.2)):
        x, y = warp(p + dp + rng.normal(0, .3), s * LOT_Q + dq + rng.normal(0, .3)); C.append([x, y, .05 + BALE[2] / 2]); R.append(a + rng.normal(0, .5))
    bales(b, C, R, color, 90, True, 4, .32, .02)
    return b.finish('bales' + k)

# ---------- the real region: one tile for each 0.1 degree square of the fire test ----------
TILE = np.array([3.43, 4.0]); RW, RH, RSPAN = 1600, 1400, 118.0      # a degree of longitude is shorter than one of latitude here
def region(squares, burning):
    b = Build(); g = np.random.default_rng(31); mid = (squares.min(0) + squares.max(0)) / 2
    C = (squares - mid)[:, ::-1] * TILE; V, F = rounded_box((TILE[0] - .1, TILE[1] - .1, .9), .1, 3)
    b.scatter('soil', V, F, np.c_[C, np.full(len(C), .05)], np.zeros(len(C)), np.ones(len(C)), np.tile(srgb('2b2420' if burning else 'c9b78f'), (len(C), 1)), True)
    kinds = ['d8c08c', 'e0cb9a', 'cfb581', 'b9bf86', 'a9b578', 'bfa582']; tuft_v, tuft_f = tuft(6, .26, .1, .03)
    nx, ny = 2, 2; pw, ph = (TILE[0] - .3) / nx, (TILE[1] - .3) / ny
    P = np.array([[(i + .5) * pw - TILE[0] / 2 + .15, (j + .5) * ph - TILE[1] / 2 + .15] for i in range(nx) for j in range(ny)])
    at = (C[:, None] + P[None]).reshape(-1, 2); n = len(at); kind = g.choice(len(kinds), n, p=[.3, .24, .18, .12, .08, .08])
    V, F = rounded_box((pw - .07, ph - .07, .1), .03, 1); col = np.array([srgb(k) for k in kinds])[kind]
    if burning: col = np.tile(srgb('1d1714'), (n, 1)) * (1 + g.normal(0, .15, (n, 1)))
    b.scatter('soil', V, F, np.c_[at, np.full(n, .52)], np.zeros(n), np.ones(n), col)
    k = 110; which = np.repeat(np.arange(n), k); q = at[which] + g.uniform(-.5, .5, (n * k, 2)) * [pw - .16, ph - .16]; q[:, 1] = np.round(q[:, 1] / .15) * .15
    shade = col[which] * (1.15 + g.normal(0, .14, (n * k, 1)))
    if burning:
        hot = g.random(n * k) < .3; heat = np.where(g.random((n * k, 1)) < .5, srgb('ff5a12'), srgb('ff9a2a'))
        b.scatter('ember', tuft_v, tuft_f, np.c_[q, np.full(len(q), .56)][hot], g.uniform(0, 6.28, hot.sum()), g.uniform(.7, 1.9, hot.sum()), heat[hot])
        b.scatter('grass', tuft_v, tuft_f, np.c_[q, np.full(len(q), .56)][~hot], g.uniform(0, 6.28, (~hot).sum()), np.full((~hot).sum(), .7), np.tile(srgb('2a211c'), ((~hot).sum(), 1)))
    else: b.scatter('grass', tuft_v, tuft_f, np.c_[q, np.full(len(q), .56)], g.uniform(0, 6.28, len(q)), g.uniform(.7, 1.2, len(q)), shade)
    if not burning:                              # a few trees along field edges
        for i in g.choice(len(C), len(C) // 7, replace=False): tree(b, C[i, 0] + g.choice([-1, 1]) * 1.55, C[i, 1] + g.uniform(-1.6, 1.6), g.uniform(1.3, 1.6), 'round')
    return b.finish('burning' if burning else 'region')

# ---------- routes: shortest way along the drawn roads ----------
def routes():
    import heapq
    nodes, edges = {}, {}
    def link(a, c):
        d = math.dist(a, c); edges.setdefault(a, []).append((c, d)); edges.setdefault(c, []).append((a, d))
    ends = {k: (p, 15 * s) for k, (p, s) in SPOTS.items()}
    for q in ROADS_Q:
        ps = sorted({*ROADS_P, *[p for p, e in ends.values() if e == q], *([-15., 15.] if q == -6 else [])})
        for a, c in zip(ps, ps[1:]): link((float(a), float(q)), (float(c), float(q)))
    for p in ROADS_P:
        for a, c in zip(ROADS_Q, ROADS_Q[1:]): link((float(p), float(a)), (float(p), float(c)))
    out = {}
    for k, e in ends.items():
        out[k] = {}
        for j, hp in HUB_P.items():
            start, goal = (float(e[0]), float(e[1])), (hp, -6.)
            heap, seen = [(0, start, [start])], set()
            while heap:
                d, at, way = heapq.heappop(heap)
                if at == goal: break
                if at in seen: continue
                seen.add(at)
                for nxt, w in edges[at]: heapq.heappush(heap, (d + w, nxt, way + [nxt]))
            # round the corners, then place on the bent roads
            pts = np.array(way); dense = [pts[0]]
            for a, m, c in zip(pts, pts[1:], pts[2:]):
                u, v = (m - a) / np.linalg.norm(m - a), (c - m) / np.linalg.norm(c - m)
                if abs(u @ v) > .99: continue
                for t in np.linspace(0, 1, 7): s0, s1 = m - u * 1.6, m + v * 1.6; dense.append((1 - t) ** 2 * s0 + 2 * t * (1 - t) * m + t * t * s1)
            dense.append(pts[-1]); fine = []
            for a, c in zip(dense, dense[1:]):
                n = max(1, int(np.linalg.norm(c - a) / 1.2)); fine += [a + (c - a) * i / n for i in range(n)]
            fine.append(dense[-1]); fine = np.array(fine)
            out[k][j] = np.round(np.stack(warp(fine[:, 0], fine[:, 1]), 1), 2).tolist()
    return out

# ---------- rendering ----------
def setup(w, h, transparent=False):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind; prefs.get_devices()
            if any(d.type == kind for d in prefs.devices): break
        except TypeError: pass                                    # this Blender build lacks it
    for d in prefs.devices: d.use = d.type != 'CPU'
    s.cycles.device = 'GPU'; s.cycles.samples = SAMPLES; s.cycles.use_denoising = True; s.cycles.seed = 8
    s.cycles.max_bounces = 6; s.cycles.transparent_max_bounces = 8
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = int(w * SCALE), int(h * SCALE), 100
    s.render.film_transparent = transparent; s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.view_settings.view_transform = 'AgX'
    try: s.view_settings.look = 'AgX - Medium High Contrast'
    except TypeError: pass
    s.view_settings.exposure = .25
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.6; sun.angle = math.radians(1.4); sun.color = (1, .82, .60)
    o = bpy.data.objects.new('sun', sun); s.collection.objects.link(o)
    from mathutils import Vector
    o.rotation_euler = Vector((.80, .34, -.62)).to_track_quat('-Z', 'Y').to_euler()     # light from the front left
    world = s.world or bpy.data.worlds.new('w'); s.world = world; world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (.50, .66, .95, 1); bg.inputs['Strength'].default_value = .58

def ortho(span, w, h, center=(0, 0)):
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = span if w >= h else span * h / w; cam.clip_end = 1000
    o = bpy.data.objects.new('cam', cam); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o
    o.location = (center[0], center[1] - 200 * math.cos(EL), 200 * math.sin(EL)); o.rotation_euler = (math.pi / 2 - EL, 0, 0)

def catcher(size=400):
    b = Build(); b.add('road', np.array([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]]) * [size, size, 0], [[0, 1, 2, 3]], srgb('a89d88'))
    b.finish('floor')[0].is_shadow_catcher = True

def shoot(name):
    bpy.context.scene.render.filepath = str(OUT / name); bpy.ops.render.render(write_still=True); print('SAVED', name, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
HEADINGS, COLS, CELL, LEFT = 36, 6, 14.0, 1.6      # trucks sit left in their cell to leave room for the shadow

if STAGE == 'map':
    farm(); extras(); heaps = [o for k in SPOTS for o in lot_bales(k)]
    setup(W, H); ortho(SPAN, W, H)
    shoot('full.png')
    for o in heaps: o.hide_render = True
    shoot('clear.png')
    lots = {}
    for k, (p, s) in SPOTS.items():
        x, y = warp(p, s * LOT_Q); sx, sy = screen(x, y, 1); lots[k] = [round(float(sx) / W, 5), round(float(sy) / H, 5)]
    hubs = {j: [round(float(v), 5) for v in (lambda a: (a[0] / W, a[1] / H))(screen(*warp(*at), 3.6))] for j, at in {'X': (-17.5, 4.2), 'Y': (19.4, 5.6)}.items()}   # names sit on the roofs
    plots = {}                                   # outline of each field, used to swap bales for bare stubble
    for k, (p, s) in SPOTS.items():
        t = np.linspace(-1, 1, 7); w, d, c = LOT_W / 2, LOT_D / 2, s * LOT_Q
        edge = [(p + v * w, c - d) for v in t] + [(p + w, c + v * d) for v in t] + [(p - v * w, c + d) for v in t] + [(p - w, c - v * d) for v in t]
        x, y = warp(*np.array(edge).T); sx, sy = screen(x, y); plots[k] = np.round(np.stack([sx / W, sy / H], 1), 5).tolist()
    data = dict(plots=plots, width=W, height=H, pxPerUnit=PX, tilt=round(math.sin(EL), 6), lots=lots, hubs=hubs, routes=routes(), headings=HEADINGS, cols=COLS, cell=CELL, left=LEFT)
    (OUT / 'scene.js').write_text('// Written by blender/scene.py\nglobalThis.SCENE=' + json.dumps(data, separators=(',', ':')) + ';\n')

if STAGE == 'wheat':
    farm(True); extras(); setup(W, H); ortho(SPAN, W, H); shoot('wheat.png')

if STAGE == 'region':
    text = (Path(__file__).parent.parent / 'assets/fire.js').read_text()
    squares = np.array(json.loads(text.split('FIRE=')[1].rstrip(';\n'))['squares'])
    setup(RW, RH, True); ortho(RSPAN, RW, RH); catcher()
    for name, burning in (('region', False), ('burning', True)):
        made = region(squares, burning); shoot(name + '.png')
        for o in made: bpy.data.objects.remove(o)
    # where a square sits in the picture: x = x0 + column * dx, y = y0 - row * dy (centre of its top face)
    px, mid = RW / RSPAN, (squares.min(0) + squares.max(0)) / 2; dy = TILE[1] * math.sin(EL) * px / RH; dx = TILE[0] * px / RW
    grid_js = dict(x0=round(.5 - mid[1] * dx, 6), y0=round(.5 + mid[0] * dy - .55 * math.cos(EL) * px / RH, 6), dx=round(dx, 6), dy=round(dy, 6), width=RW, height=RH)
    (OUT / 'region.js').write_text('// Written by blender/scene.py\nglobalThis.REGION=' + json.dumps(grid_js) + ';\n')

if STAGE == 'truck':
    size = COLS * CELL
    setup(size * PX, size * PX, True); ortho(size, 1, 1); catcher()
    for loaded in (True, False):
        proto, copies = truck(loaded), []
        for o in proto: o.hide_render = True
        for i in range(HEADINGS):
            sx, sy = (i % COLS + .5) * CELL - size / 2, size / 2 - (i // COLS + .5) * CELL
            for o in proto:
                c = o.copy(); c.hide_render = False; c.location = (sx - LEFT, sy / math.sin(EL), 0); c.rotation_euler = (0, 0, 2 * math.pi * i / HEADINGS)
                bpy.context.scene.collection.objects.link(c); copies.append(c)
        shoot('truck_loaded.png' if loaded else 'truck_empty.png')
        for c in copies: bpy.data.objects.remove(c)

if STAGE == 'props':
    from mathutils import Vector
    setup(960, 640, True); catcher(60)
    cam = bpy.data.cameras.new('cam'); cam.lens = 58; co = bpy.data.objects.new('cam', cam); bpy.context.scene.collection.objects.link(co); bpy.context.scene.camera = co
    def view(eye, target): co.location = eye; co.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    I = lambda V: np.asarray(V, float)
    def rice(b, color): C, R = stack((3, 2), 2, .5, (0, 0, 0), .04); bales(b, C, R, color, 2600, True, 14, .3, .006)
    def briq(b): briquettes(b, 420, (0, 0, 0), 1.75, 1.15, 1.5)
    def comp(b): mound(b, I, 0, 0, 5.2, 3.2, 1.35, '46321f')
    for name, make, eye, target in (('rice', lambda b: rice(b, STRAW), (4.9, -11.6, 5.9), (.95, .2, .55)), ('maize', lambda b: rice(b, STALK), (4.9, -11.6, 5.9), (.95, .2, .55)),
                                    ('briquettes', briq, (2.6, -7.6, 4.2), (0, 0, .5)), ('compost', comp, (3.2, -12.2, 5.6), (0, 0, .35)), ('truck', None, (9.9, -12.4, 5.2), (.9, .3, 1.25))):
        b = Build(); made = (make(b), b.finish(name))[1] if make else truck(True); view(eye, target); shoot(name + '.png')
        for o in made: bpy.data.objects.remove(o)

if STAGE == 'banner':                            # the same farm seen from low down, late in the day
    from mathutils import Vector
    farm(); extras()
    for k in SPOTS: lot_bales(k)
    b = Build(); b.add('soil', np.array([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]]) * [900, 900, 0] + [0, 0, -.06], [[0, 1, 2, 3]], srgb('7d8a4e'))
    for y, n in ((82, 46), (104, 54)):
        for x in np.linspace(-130, 130, n): tree(b, x + rng.normal(0, 1.5), y + rng.normal(0, 3), rng.uniform(5, 8.5), rng.choice(['round', 'tall']))
    b.finish('far')
    setup(2400, 640); s = bpy.context.scene
    sun = bpy.data.objects['sun']; sun.data.energy = 6.5; sun.data.angle = math.radians(2); sun.data.color = (1, .70, .40); sun.rotation_euler = Vector((.70, .56, -.40)).to_track_quat('-Z', 'Y').to_euler()
    t = s.world.node_tree; bg = next(n for n in t.nodes if n.type == 'BACKGROUND'); co, sep, ramp = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeValToRGB')
    t.links.new(co.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs['Z'], ramp.inputs[0]); t.links.new(ramp.outputs[0], bg.inputs['Color'])
    e = ramp.color_ramp.elements; e[0].position, e[0].color = 0., (1, .66, .36, 1); e[1].position, e[1].color = .30, (.36, .55, .85, 1); bg.inputs['Strength'].default_value = .8
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 60, 11)); haze = bpy.context.object; haze.scale = (520, 420, 24)
    m = bpy.data.materials.new('haze'); m.use_nodes = True; N = m.node_tree.nodes; N.clear(); v, o = N.new('ShaderNodeVolumeScatter'), N.new('ShaderNodeOutputMaterial')
    v.inputs['Density'].default_value = .0013; v.inputs['Anisotropy'].default_value = .5; v.inputs['Color'].default_value = (1, .86, .68, 1); m.node_tree.links.new(v.outputs[0], o.inputs['Volume']); haze.data.materials.append(m)
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); s.collection.objects.link(co); s.camera = co; cam.clip_end = 2000
    for name, eye, target, lens in (('fields', (-3, -47, 8.5), (16, -14, 2.2), 38), ('yard', (-35, -27, 10), (-19, 0, 1.9), 34)):
        co.location = (*[float(v) for v in warp(*eye[:2])], eye[2]); at = (*[float(v) for v in warp(*target[:2])], target[2])
        co.rotation_euler = (Vector(at) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens; shoot(name + '.png')

if STAGE == 'weather':                           # small sun and rain cloud for the rain outlook
    setup(320, 320, True); ortho(4.4, 1, 1)
    def plain(name, color, glow=0.):
        m = bpy.data.materials.new(name); m.use_nodes = True; p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Base Color'].default_value = (*srgb(color), 1); p.inputs['Roughness'].default_value = .5
        if glow: p.inputs['Emission Color'].default_value = (*srgb(color), 1); p.inputs['Emission Strength'].default_value = glow
        return m
    gold, white, blue = plain('gold', 'ffb400', .25), plain('white', 'e8eef4'), plain('blue', '2f86c9', .15)
    from mathutils import Vector
    across, high, near = Vector((1, 0, 0)), Vector((0, math.sin(EL), math.cos(EL))), Vector((0, -math.cos(EL), math.sin(EL)))
    def ball(x, y, z, r, m, tall=1.):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=r, location=across * x + high * y + near * z); o = bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(m)
        o.rotation_euler = (math.pi / 2 - EL, 0, 0); o.scale = (1, tall, 1); return o
    def cloud(x, y):
        m = bpy.data.metaballs.new('cloud'); m.resolution = m.render_resolution = .06; m.threshold = .3; o = bpy.data.objects.new('cloud', m); bpy.context.scene.collection.objects.link(o); m.materials.append(white)
        for dx, dy, r in ((-.95, -.1, .85), (-.3, .35, 1.05), (.55, .2, .95), (1.15, -.15, .75), (.1, -.2, .9)): el = m.elements.new(); el.co = across * (x + dx) + high * (y + dy); el.radius = r
        return [o]
    def sun_(x, y, r):
        made = [ball(x, y, -.6, r, gold)]
        for i in range(10):
            a = 2 * math.pi * i / 10; made.append(ball(x + math.cos(a) * r * 1.55, y + math.sin(a) * r * 1.55, -.6, r * .13, gold, 2.)); made[-1].rotation_euler = (math.pi / 2 - EL, 0, 0); made[-1].rotation_euler.rotate_axis('Z', a - math.pi / 2)
        return made
    for name, make in (('sun', lambda: sun_(0, 0, 1.15)), ('cloudy', lambda: sun_(.65, .6, .8) + cloud(-.15, -.3)), ('rain', lambda: cloud(0, .55) + [ball(x, y, 0, .15, blue, 2.) for x, y in ((-.95, -.85), (-.3, -1.35), (.35, -.85), (1., -1.35))])):
        made = make(); shoot(name + '.png')
        for o in made: bpy.data.objects.remove(o)
