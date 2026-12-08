# Blockhaven power effects, made in Blender.
# Renders every effect sprite and hero sigil to textures/fx/*.png (transparent, white so the game can tint
# them in each hero's colour) and saves the scene to models/fx.blend.
# Run: blender -b -P models/fx_blender.py
import bpy, math, os, random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'textures', 'fx')
os.makedirs(OUT, exist_ok=True)
SIZE = 256

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.device = 'CPU'
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
try: scene.cycles.use_denoising = False
except Exception: pass


def clear():
    for o in list(bpy.data.objects):
        if o.name != 'Cam': bpy.data.objects.remove(o, do_unlink=True)


cam_data = bpy.data.cameras.new('Cam'); cam_data.type = 'ORTHO'; cam_data.ortho_scale = 2.2
cam = bpy.data.objects.new('Cam', cam_data); scene.collection.objects.link(cam)
cam.location = (0, 0, 5); scene.camera = cam


def emit_mat(name, strength=1.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mix = nt.nodes.new('ShaderNodeMixShader')
    em.inputs['Strength'].default_value = strength; em.inputs['Color'].default_value = (1, 1, 1, 1)
    mix.inputs['Fac'].default_value = alpha
    nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(em.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs[0])
    return m


CORE = emit_mat('core', 1.0, 1.0)
HALO = emit_mat('halo', 1.0, 0.22)
HALO2 = emit_mat('halo2', 1.0, 0.08)


def curve(points, closed=False, width=0.012, glow=True):
    # A glowing stroke: a crisp core line plus two soft, wider halos around it (the "bloom").
    for w, mat in ((width, CORE), (width * 2.6, HALO), (width * 5.5, HALO2)) if glow else ((width, CORE),):
        cd = bpy.data.curves.new('c', 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = w; cd.bevel_resolution = 2
        sp = cd.splines.new('POLY'); sp.points.add(len(points) - 1)
        for i, (x, y) in enumerate(points): sp.points[i].co = (x, y, -w * 3, 1)
        sp.use_cyclic_u = closed
        ob = bpy.data.objects.new('c', cd); ob.data.materials.append(mat); scene.collection.objects.link(ob)


def circle(r, width=0.012, n=128, glow=True):
    curve([(r * math.cos(i / n * 2 * math.pi), r * math.sin(i / n * 2 * math.pi)) for i in range(n)], True, width, glow)


def poly_fill(pts, mat=CORE, z=0.0):
    me = bpy.data.meshes.new('f'); me.from_pydata([(x, y, z) for x, y in pts], [], [list(range(len(pts)))]); me.update()
    ob = bpy.data.objects.new('f', me); ob.data.materials.append(mat); scene.collection.objects.link(ob)


def shader_plane(build):
    # A 2x2 plane whose emission colour and alpha come from a node graph (for soft, gradient sprites).
    bpy.ops.mesh.primitive_plane_add(size=2.0)
    pl = bpy.context.active_object
    m = bpy.data.materials.new('p'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(em.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs[0])
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
    # radius from the centre (0 centre, 1 edge)
    sq = lambda s: (lambda n: (setattr(n, 'operation', 'POWER'), n.inputs[1].__setattr__('default_value', 2.0), nt.links.new(s, n.inputs[0]), n)[-1])(nt.nodes.new('ShaderNodeMath'))
    ax, ay = sq(sep.outputs['X']), sq(sep.outputs['Y'])
    add = nt.nodes.new('ShaderNodeMath'); add.operation = 'ADD'; nt.links.new(ax.outputs[0], add.inputs[0]); nt.links.new(ay.outputs[0], add.inputs[1])
    r = nt.nodes.new('ShaderNodeMath'); r.operation = 'SQRT'; nt.links.new(add.outputs[0], r.inputs[0])
    alpha = build(nt, r.outputs[0], tc)
    nt.links.new(alpha, mix.inputs['Fac'])
    em.inputs['Color'].default_value = (1, 1, 1, 1)
    pl.data.materials.append(m)


def ramp(nt, src, stops):
    cr = nt.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp
    while len(e.elements) > 1: e.elements.remove(e.elements[-1])
    e.elements[0].position = stops[0][0]; e.elements[0].color = (stops[0][1],) * 3 + (1,)
    for p, v in stops[1:]: el = e.elements.new(p); el.color = (v, v, v, 1)
    nt.links.new(src, cr.inputs[0]); return cr.outputs[0]


def render(name):
    scene.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', name)


random.seed(7)

# ---------- particle sprites ----------
clear(); shader_plane(lambda nt, r, tc: ramp(nt, r, [(0, 1), (0.12, 0.85), (0.35, 0.35), (0.7, 0.06), (1.0, 0)])); render('glow')


def smoke(nt, r, tc):
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.2; nz.inputs['Detail'].default_value = 6
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    fall = ramp(nt, r, [(0, 1), (0.45, 0.7), (0.95, 0)])
    m = nt.nodes.new('ShaderNodeMath'); m.operation = 'MULTIPLY'; nt.links.new(nz.outputs['Fac'], m.inputs[0]); nt.links.new(fall, m.inputs[1])
    return ramp(nt, m.outputs[0], [(0.12, 0), (0.45, 0.85), (0.7, 1)])
clear(); shader_plane(smoke); render('smoke')
# shockwave: a bright thin rim with a soft inner wash
clear(); shader_plane(lambda nt, r, tc: ramp(nt, r, [(0, 0), (0.55, 0.08), (0.84, 0.5), (0.9, 1), (0.95, 0.35), (1.0, 0)])); render('ring')

# slash: a crescent blade-trail, razor-bright on the outer edge, fading inward and toward both tips
clear()
for layer, (w0, mat) in enumerate(((0.0, CORE), (0.06, HALO), (0.16, HALO2))):
    N = 60; pts_o, pts_i = [], []
    for i in range(N + 1):
        t = i / N; a = math.radians(-100 + 200 * t); taper = math.sin(t * math.pi) ** 0.8
        ro = 0.92 + w0 * 0.4; ri = ro - (0.04 + 0.28 * taper) - w0
        pts_o.append((ro * math.cos(a), ro * math.sin(a))); pts_i.append((ri * math.cos(a), ri * math.sin(a)))
    poly_fill(pts_o + pts_i[::-1], mat, -0.01 * layer)
render('slash')

# spark: a long thin streak (speed lines, sparks flying off steel)
clear(); curve([(-0.95, 0), (0.95, 0)], False, 0.02); render('streak')

# ---------- hero sigils (original designs) ----------
# Mystic: a mandala of rings, a doubled square star, ring of small circles and runic ticks
clear(); circle(0.95); circle(0.86, 0.008); circle(0.55); circle(0.2, 0.01)
for k in (0, math.pi / 4):
    curve([(0.86 * math.cos(k + i * math.pi / 2), 0.86 * math.sin(k + i * math.pi / 2)) for i in range(4)], True, 0.01)
for i in range(12):
    a = i / 12 * 2 * math.pi; c = (0.705 * math.cos(a), 0.705 * math.sin(a))
    curve([(c[0] + 0.07 * math.cos(j / 24 * 2 * math.pi), c[1] + 0.07 * math.sin(j / 24 * 2 * math.pi)) for j in range(24)], True, 0.006, False)
for i in range(36):
    a = i / 36 * 2 * math.pi; curve([(0.86 * math.cos(a), 0.86 * math.sin(a)), (0.95 * math.cos(a), 0.95 * math.sin(a))], False, 0.005, False)
render('sigil_mystic')

# Thunder: a double ring of angular runes around a forked bolt cross
clear(); circle(0.95); circle(0.72)
for i in range(16):
    a0 = i / 16 * 2 * math.pi; a1 = a0 + 2 * math.pi / 16 * 0.7
    strokes = random.choice([[(0, 0), (0, 1)], [(0, 0), (0, 1), (0.6, 0.6)], [(0, 1), (0.5, 0.5), (0, 0)], [(0, 0), (0.6, 1), (0.6, 0)]])
    pts = []
    for u, v in strokes:
        a = a0 + (a1 - a0) * u; rr = 0.76 + v * 0.15; pts.append((rr * math.cos(a), rr * math.sin(a)))
    curve(pts, False, 0.012)
for k in range(4):
    a = k * math.pi / 2; d = (math.cos(a), math.sin(a)); n = (-d[1], d[0])
    curve([(0, 0), (d[0] * 0.3 + n[0] * 0.08, d[1] * 0.3 + n[1] * 0.08), (d[0] * 0.42 - n[0] * 0.06, d[1] * 0.42 - n[1] * 0.06), (d[0] * 0.68, d[1] * 0.68)], False, 0.014)
render('sigil_thunder')

# Frost: a six-armed snowflake with branched arms
clear()
for i in range(6):
    a = i / 6 * 2 * math.pi; d = (math.cos(a), math.sin(a))
    curve([(0, 0), (d[0] * 0.95, d[1] * 0.95)], False, 0.016)
    for t, l in ((0.35, 0.22), (0.6, 0.18), (0.8, 0.11)):
        b = (d[0] * t, d[1] * t)
        for s in (-1, 1):
            ba = a + s * math.pi / 3; curve([b, (b[0] + math.cos(ba) * l, b[1] + math.sin(ba) * l)], False, 0.011)
circle(0.22, 0.01)
render('sigil_frost')

# Flame: a ring of licking flame tongues
clear(); circle(0.5, 0.014)
for i in range(14):
    a = i / 14 * 2 * math.pi; w = 2 * math.pi / 14 * 0.5; h = 0.8 + 0.15 * random.random()
    pts = [(0.5 * math.cos(a - w), 0.5 * math.sin(a - w))]
    for j in range(1, 8):
        t = j / 8; aa = a - w + 2 * w * t * 0.5 + math.sin(t * 3) * 0.05; rr = 0.5 + (h - 0.5) * math.sin(t * math.pi / 2)
        pts.append((rr * math.cos(aa), rr * math.sin(aa)))
    pts.append((0.5 * math.cos(a + w), 0.5 * math.sin(a + w)))
    poly_fill(pts, HALO); curve(pts, False, 0.008, False)
render('sigil_flame')

# Vibranium: a hex lattice inside a ring, like a woven suit
clear(); circle(0.95); circle(0.9, 0.006, glow=False)
hx = 0.16
for q in range(-6, 7):
    for r in range(-6, 7):
        cx = hx * 1.5 * q; cy = hx * math.sqrt(3) * (r + q / 2)
        if cx * cx + cy * cy > 0.78 ** 2: continue
        curve([(cx + hx * 0.92 * math.cos(k * math.pi / 3), cy + hx * 0.92 * math.sin(k * math.pi / 3)) for k in range(6)], True, 0.006, k_glow := (abs(cx) + abs(cy) < 0.35))
render('sigil_hex')

# Cosmic: an eight-point star with long rays and a burning core
clear()
pts = []
for i in range(16):
    a = i / 16 * 2 * math.pi; rr = (0.95 if i % 4 == 0 else 0.55) if i % 2 == 0 else 0.16
    pts.append((rr * math.cos(a), rr * math.sin(a)))
poly_fill(pts, HALO); curve(pts, True, 0.01); circle(0.12, 0.03)
render('sigil_star')

# Storm: a spiralling vortex of wind arms
clear()
for arm in range(4):
    a0 = arm * math.pi / 2
    curve([((0.08 + 0.9 * t) * math.cos(a0 + t * 4.2), (0.08 + 0.9 * t) * math.sin(a0 + t * 4.2)) for t in (i / 60 for i in range(61))], False, 0.008 + 0.006 * arm % 2)
render('sigil_vortex')

# Power ring: concentric glowing rings with a hard bright band, like a willpower emitter
clear(); circle(0.95, 0.03); circle(0.7, 0.01); circle(0.45, 0.05); circle(0.18, 0.01)
render('sigil_ring')

# Speed: a lightning-streak wheel, jagged bolts whipping round
clear()
for i in range(6):
    a0 = i / 6 * 2 * math.pi; pts = []
    for j in range(9):
        t = j / 8; a = a0 + t * 1.4; rr = 0.25 + 0.7 * t + (0.06 if j % 2 else -0.06)
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    curve(pts, False, 0.012)
render('sigil_speed')

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'models', 'fx.blend'))
print('done')
