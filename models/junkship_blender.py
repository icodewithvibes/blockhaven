# Builds Rick's junk saucer in Blender and exports it for the game (js/junkship.js).
# Original design: a garage-built, silver, open-top saucer-car with patched panels, a roll cage, copper exhausts.
# All numbers are written in GAME coordinates (three.js: +Y up, nose toward -Z, hull centre at the origin);
# T() turns them into Blender's (x, -z, y). Each part belongs to a joint; the export stores joint pivots and
# the part's vertices relative to its joint, so the game can animate legs, fins, flames, antenna, yoke, vents.
# Run: blender -b -P junkship_blender.py -- <out.json> <out.blend>
import bpy, json, math, sys
from mathutils import Vector, Matrix

out_json, out_blend = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
PI = math.pi
def T(x, y, z): return (x, -z, y)

PARTS = []  # (object, joint, kind, rgb)
JOINTS = {'body': (None, (0, 0, 0))}  # name -> (parent, pivot in game coords, absolute)
J = 'body'
def joint(name, parent, pivot):
    global J; JOINTS[name] = (parent, pivot); J = name
def mat(name, rgb):
    m = bpy.data.materials.new(name); m.diffuse_color = (*rgb, 1); return m
def add(obj, kind, rgb, bevel=0, seg=2, smooth=True):
    if bevel and max(obj.dimensions) < 0.6: bevel = 0  # tiny parts: no bevel (keeps the file small)
    if bevel:
        b = obj.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = min(seg, 2); b.limit_method = 'ANGLE'; b.harden_normals = True
    obj.data.materials.append(mat(obj.name, rgb))
    for p in obj.data.polygons: p.use_smooth = smooth
    if smooth and bevel: obj.data.shade_auto_smooth if hasattr(obj.data, 'shade_auto_smooth') else None
    PARTS.append((obj, J, kind, rgb)); return obj
def done(o, name, rot=None):
    o.name = name
    if rot: o.rotation_euler = rot
    return o
def cube(name, w, h, d, at, rot=None):  # w along game x, h along game y, d along game z
    bpy.ops.mesh.primitive_cube_add(size=1, location=T(*at)); o = bpy.context.object; o.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True, rotation=False, location=False); return done(o, name, rot)
def cyl(name, rx, depth, at, axis='up', verts=14, rz=None, r2=None, rot=None):
    # axis 'up' = game Y, 'fore' = game Z, 'side' = game X. rz: second radius (ellipse) across.
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=rx, radius2=(r2 if r2 is not None else rx), depth=depth, location=(0, 0, 0)) if r2 is not None else bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=rx, depth=depth, location=(0, 0, 0))
    o = bpy.context.object
    if rz: o.scale = (1, rz / rx, 1); bpy.ops.object.transform_apply(scale=True, rotation=False, location=False)
    o.location = T(*at)
    o.rotation_euler = rot or {'up': (0, 0, 0), 'fore': (PI / 2, 0, 0), 'side': (0, PI / 2, 0)}[axis]
    return done(o, name)
def ball(name, sx, sy, sz, at, seg=12, rings=7):  # semi-axes along game x, y, z
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=T(*at)); o = bpy.context.object
    o.scale = (sx, sz, sy); bpy.ops.object.transform_apply(scale=True, rotation=False, location=False); return done(o, name)
def ring(name, R, r, at, axis='up', sx=1, sz=1, seg=24):  # axis: the ring's normal. sx/sz stretch it
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=4, location=(0, 0, 0)); o = bpy.context.object
    o.scale = (sx, sz, 1); bpy.ops.object.transform_apply(scale=True, rotation=False, location=False)
    o.location = T(*at); o.rotation_euler = {'up': (0, 0, 0), 'fore': (PI / 2, 0, 0), 'side': (0, PI / 2, 0)}[axis]
    return done(o, name)
def lay(o, n):  # turn an object so its local up is along the (game) normal n
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(T(*n)).normalized()); return o

HULL, HULL2, UNDER, DARK, DASH = (0.72, 0.75, 0.78), (0.53, 0.56, 0.6), (0.33, 0.35, 0.39), (0.14, 0.15, 0.17), (0.23, 0.25, 0.28)
PIPE, COPPER, RUST, TEAL, YEL, LILAC = (0.7, 0.22, 0.17), (0.74, 0.46, 0.24), (0.65, 0.34, 0.18), (0.3, 0.55, 0.52), (0.85, 0.69, 0.23), (0.49, 0.42, 0.62)
SEAT, TAPE, GLOW, CYAN, HEAD, CHROME = (0.43, 0.23, 0.15), (0.79, 0.79, 0.76), (0.49, 1.0, 0.64), (0.56, 0.96, 1.0), (1.0, 0.95, 0.72), (0.82, 0.84, 0.87)
RX, RZ, RH = 3.2, 3.7, 0.65
def hullY(x, z):
    u = 1 - (x / RX) ** 2 - (z / RZ) ** 2; return RH * math.sqrt(u) if u > 0 else 0
def hullN(x, z):
    f = max(0.05, math.sqrt(max(0, 1 - (x / RX) ** 2 - (z / RZ) ** 2)))
    return (RH * x / (RX * RX) / f, 1, RH * z / (RZ * RZ) / f)

# ---------------- body ----------------
add(ball('Hull', RX, RH, RZ, (0, 0, 0), seg=32, rings=10), 'solid', HULL)
add(ball('Belly', 2.7, 0.5, 3.1, (0, -0.3, 0), seg=24, rings=7), 'solid', UNDER)
add(cyl('Rim', 3.36, 0.3, (0, 0.02, 0), verts=32, rz=3.86), 'solid', HULL2, bevel=0.06)
add(cyl('RimLip', 3.42, 0.06, (0, 0.17, 0), verts=32, rz=3.92), 'solid', CHROME, bevel=0.02)
for i in range(16):
    a = i / 16 * 2 * PI; x, z = math.cos(a) * 3.4, math.sin(a) * 3.9
    o = add(cube(f'Stud{i}', 0.2, 0.34, 0.2, (x, 0.02, z), rot=(0, 0, -a)), 'solid', HULL2, bevel=0.04)
# welded scrap patches on the waist band, with rivets
for i, (a, c, w) in enumerate([(0.5, RUST, 1.2), (1.9, TEAL, 0.9), (2.7, YEL, 1.0), (3.9, LILAC, 1.3), (4.7, RUST, 0.8), (5.6, TEAL, 1.1)]):
    x, z = math.cos(a) * 3.38, math.sin(a) * 3.88; nx, nz = math.cos(a) / 3.38, math.sin(a) / 3.88; ry = math.atan2(nx, nz)
    o = cube(f'BandPatch{i}', w, 0.26, 0.05, (x, 0.03, z)); o.rotation_euler = (0, 0, ry); add(o, 'solid', c, bevel=0.015)
    for s in (-1, 1):
        add(ball(f'Rivet{i}{s}', 0.05, 0.05, 0.05, (x + math.cos(ry) * s * w * 0.42 + nx * 0.12, 0.03, z - math.sin(ry) * s * w * 0.42 + nz * 0.12), seg=6, rings=4), 'solid', CHROME)
# top patches lying on the hull curve
for i, (x, z, w, d, c) in enumerate([(-2.0, -1.9, 1.0, 0.8, RUST), (2.05, -1.6, 0.8, 1.0, TEAL), (0.0, -2.75, 0.9, 0.7, YEL), (-2.4, 0.5, 0.7, 0.9, LILAC), (1.25, 2.7, 1.1, 0.6, HULL2)]):
    y = hullY(x, z); o = cube(f'TopPatch{i}', w, 0.05, d, (x, y + 0.02, z)); lay(o, hullN(x, z)); add(o, 'solid', c, bevel=0.015)
    for k in (0, 3):
        rx, rz = (w * 0.4) * (1 if k % 2 else -1), (d * 0.4) * (1 if k // 2 else -1)
        add(ball(f'TopRivet{i}{k}', 0.045, 0.045, 0.045, (x + rx, hullY(x + rx, z + rz) + 0.05, z + rz), seg=6, rings=4), 'solid', CHROME)
for s in (-1, 1):  # hazard stripes on the yellow nose plate
    o = cube(f'Stripe{s}', 0.16, 0.06, 0.7, (s * 0.22, hullY(0, -2.75) + 0.04, -2.75)); lay(o, hullN(0, -2.75)); o.rotation_mode = 'XYZ'; o.rotation_euler.z += 0.6; add(o, 'solid', DARK)
# a seam line running round the top of the lens
add(ring('Seam', 2.6, 0.025, (0, hullY(2.6, 0) - 0.03, 0), sx=1, sz=3.0 / 2.6, seg=40), 'solid', DARK)

# cockpit: a rubber-matted deck inside a padded coaming, two bucket seats, dash and screen
add(cyl('Deck', 1.65, 0.16, (0, 0.6, 0.25), verts=32, rz=2.05), 'solid', (0.25, 0.26, 0.28), bevel=0.03)
add(ring('Coaming', 1.72, 0.12, (0, 0.72, 0.25), sx=1, sz=2.12 / 1.72, seg=36), 'solid', (0.11, 0.11, 0.13))
for s in (-1, 1):
    x = s * 0.62
    add(cube(f'Cushion{s}', 0.92, 0.26, 0.85, (x, 0.83, 0.48)), 'solid', SEAT, bevel=0.1, seg=3)
    add(cube(f'Back{s}', 0.92, 1.0, 0.24, (x, 1.32, 1.0), rot=(0.2, 0, 0)), 'solid', SEAT, bevel=0.1, seg=3)
    for b in (-1, 1): add(cube(f'Bolster{s}{b}', 0.16, 0.75, 0.3, (x + b * 0.46, 1.25, 0.95), rot=(0.2, 0, 0)), 'solid', SEAT, bevel=0.06)
    add(cube(f'Headrest{s}', 0.6, 0.26, 0.22, (x, 1.98, 1.12), rot=(0.2, 0, 0)), 'solid', SEAT, bevel=0.09, seg=3)
    add(cyl(f'HeadPost{s}', 0.035, 0.3, (x, 1.8, 1.08), verts=8), 'solid', CHROME)
add(cube('TapeV', 0.22, 1.04, 0.26, (0.82, 1.32, 1.0), rot=(0.2, 0, 0)), 'solid', TAPE, bevel=0.02)
add(cube('TapeH', 0.96, 0.13, 0.26, (0.62, 1.5, 0.96), rot=(0.2, 0, 0)), 'solid', TAPE, bevel=0.02)
add(cube('Console', 0.24, 0.4, 0.8, (0, 0.9, 0.45)), 'solid', DASH, bevel=0.05)
add(cyl('Shifter', 0.03, 0.3, (0, 1.2, 0.3), verts=8), 'solid', CHROME)
add(ball('ShiftKnob', 0.1, 0.1, 0.1, (0, 1.36, 0.3), seg=10, rings=6), 'solid', PIPE)
add(cube('Dash', 2.9, 0.42, 0.6, (0, 0.98, -1.15), rot=(-0.3, 0, 0)), 'solid', DASH, bevel=0.08, seg=3)
add(cube('DashHood', 2.6, 0.08, 0.3, (0, 1.22, -1.25), rot=(-0.3, 0, 0)), 'solid', DARK, bevel=0.03)
add(cube('Screen', 0.62, 0.34, 0.04, (0, 1.14, -0.88), rot=(-0.3, 0, 0)), 'glow', (0.33, 1.0, 0.6))
for i, (x, c) in enumerate([(-1.15, (1, 0.69, 0.25)), (-0.85, GLOW), (0.7, (1, 0.31, 0.25)), (1.0, CYAN), (1.28, (1, 0.69, 0.25))]):
    add(cyl(f'Gauge{i}', 0.08, 0.04, (x, 1.15, -0.9), axis='fore', verts=12), 'glow', c)
    add(ring(f'GaugeRim{i}', 0.09, 0.018, (x, 1.15, -0.88), axis='fore', seg=8), 'solid', CHROME)
# windscreen: tinted glass in a red tube frame, taped where it cracked
add(cube('Glass', 3.0, 0.9, 0.04, (0, 1.36, -1.6), rot=(-0.55, 0, 0)), 'glass', (0.62, 0.85, 1.0), bevel=0.15, seg=3)
add(cyl('FrameTop', 0.055, 3.1, (0, 1.76, -1.4), axis='side', verts=10), 'solid', PIPE)
for s in (-1, 1): add(cyl(f'FrameSide{s}', 0.055, 1.0, (s * 1.52, 1.34, -1.6), verts=10, rot=(-0.55, 0, 0)), 'solid', PIPE)
for s in (-1, 1): add(cube(f'Tape{s}', 0.5, 0.1, 0.05, (0.9, 1.5, -1.52), rot=(-0.55, s * 0.6, 0)), 'solid', TAPE)
# roll-cage hoop behind the seats, with braces down to the engine pod
add(ring('Cage', 1.25, 0.07, (0, 0.72, 1.55), axis='fore', sx=1.2, sz=1, seg=28), 'solid', PIPE)
for s in (-1, 1): add(cyl(f'Brace{s}', 0.05, 1.2, (s * 0.9, 1.45, 2.07), verts=10, rot=(-1.09, 0, 0)), 'solid', PIPE)
# engine pod with vent slats, an oil cap, and two copper exhausts with glowing nozzles
add(cube('Engine', 2.4, 0.9, 1.4, (0, 0.72, 2.5)), 'solid', HULL2, bevel=0.12, seg=3)
for i in range(4): add(cube(f'Slat{i}', 2.0, 0.07, 0.12, (0, 1.19, 2.0 + i * 0.3)), 'solid', DARK, bevel=0.02)
add(cyl('OilCap', 0.18, 0.12, (0.9, 1.22, 2.9), verts=12), 'solid', YEL, bevel=0.03)
for s in (-1, 1):
    x = s * 0.78
    add(cyl(f'Exhaust{s}', 0.45, 1.8, (x, 0.62, 3.35), axis='fore', verts=18), 'solid', COPPER, bevel=0.05)
    add(cyl(f'Bell{s}', 0.45, 0.35, (x, 0.62, 4.35), axis='fore', verts=18, r2=0.56), 'solid', COPPER)
    for z in (2.9, 3.8, 4.24): add(ring(f'Band{s}{z}', 0.47, 0.05, (x, 0.62, z), axis='fore', seg=16), 'solid', DARK)
    add(cyl(f'Nozzle{s}', 0.42, 0.05, (x, 0.62, 4.36), axis='fore', verts=18, r2=0.5), 'glow', GLOW)
# headlights and a strapped-on fuel canister
for s in (-1, 1):
    add(cyl(f'LampCan{s}', 0.28, 0.32, (s * 1.45, 0.05, -3.47), axis='fore', verts=16), 'solid', DARK, bevel=0.04)
    add(ball(f'Lamp{s}', 0.22, 0.22, 0.08, (s * 1.45, 0.05, -3.64), seg=12, rings=6), 'glow', HEAD)
    add(ring(f'LampRim{s}', 0.26, 0.035, (s * 1.45, 0.05, -3.63), axis='fore', seg=16), 'solid', CHROME)
cy = hullY(2.15, 1.0) + 0.24
add(cyl('Canister', 0.26, 1.3, (2.15, cy, 1.0), axis='side', verts=16), 'solid', (0.76, 0.23, 0.17), bevel=0.06)
for x in (1.75, 2.55): add(ring(f'Strap{x}', 0.28, 0.035, (x, cy, 1.0), axis='side', seg=16), 'solid', DARK)
add(cyl('Valve', 0.06, 0.2, (2.15, cy + 0.32, 1.0), verts=8), 'solid', CHROME)
# glowing core underneath
add(ball('Core', 0.6, 0.25, 0.6, (0, -0.78, 0), seg=16, rings=8), 'glow', GLOW)

# ---------------- joints ----------------
joint('yoke', 'body', (-0.62, 1.0, -0.78))
add(cyl('Column', 0.04, 0.5, (-0.62, 1.04, -0.66), verts=8, rot=(1.0, 0, 0)), 'solid', DARK)
add(ring('Wheel', 0.3, 0.035, (-0.62, 1.2, -0.46), axis='fore', seg=20), 'solid', (0.09, 0.1, 0.11))
add(cube('Spoke', 0.5, 0.05, 0.05, (-0.62, 1.2, -0.46)), 'solid', (0.09, 0.1, 0.11))
for k, s in enumerate((-1, 1)):
    joint(f'flame{k}', 'body', (s * 0.78, 0.62, 4.52))
    add(cyl(f'FlameIn{k}', 0.28, 1.0, (s * 0.78, 0.62, 5.02), axis='fore', verts=12, r2=0.0), 'add', (0.85, 1.0, 0.9))
    add(cyl(f'FlameOut{k}', 0.42, 1.5, (s * 0.78, 0.62, 5.27), axis='fore', verts=12, r2=0.0), 'add', (0.25, 0.88, 0.63))
for k, s in enumerate((-1, 1)):
    joint(f'fin{k}', 'body', (s * 3.05, 0.25, 1.9))
    add(cube(f'Fin{k}', 1.5, 0.07, 1.7, (s * 3.67, 0.47, 1.9), rot=(0, -s * 0.35, 0)), 'solid', RUST if s < 0 else TEAL, bevel=0.03)
    add(cyl(f'FinEdge{k}', 0.05, 1.72, (s * 4.4, 0.73, 1.9), axis='fore', verts=8), 'solid', DARK)
    add(ball(f'Nav{k}', 0.11, 0.11, 0.11, (s * 4.43, 0.8, 2.65), seg=10, rings=6), 'glow', (1, 0.28, 0.28) if s < 0 else (0.35, 1, 0.47))
    for z in (1.4, 2.4): add(ball(f'FinBolt{k}{z}', 0.05, 0.05, 0.05, (s * 3.3, 0.38, z), seg=6, rings=4), 'solid', CHROME)
ay = hullY(2.2, 1.9) + 0.02
joint('ant1', 'body', (-2.2, ay, 1.9))
add(cyl('AntBase', 0.07, 0.3, (-2.2, ay + 0.15, 1.9), verts=10), 'solid', DARK, bevel=0.02)
add(cyl('Ant1', 0.025, 1.3, (-2.2, ay + 0.9, 1.9), verts=8), 'solid', CHROME)
joint('ant2', 'ant1', (-2.2, ay + 1.55, 1.9))
add(cyl('Ant2', 0.018, 0.7, (-2.2, ay + 1.9, 1.9), verts=8), 'solid', CHROME)
add(ball('AntBall', 0.12, 0.12, 0.12, (-2.2, ay + 2.33, 1.9), seg=12, rings=8), 'glow', GLOW)
joint('ring', 'body', (0, -0.72, 0))
add(ring('VentRing', 2.3, 0.14, (0, -0.72, 0), seg=40), 'solid', DARK)
for i in range(10):
    a = i / 10 * 2 * PI
    add(cube(f'Vent{i}', 0.5, 0.07, 0.22, (math.cos(a) * 2.0, -0.77, math.sin(a) * 2.0), rot=(0, 0, -a)), 'glow', CYAN, bevel=0.02)
joint('wash', None, (0, -1.5, 0))
add(cyl('Wash', 2.25, 0.02, (0, -1.5, 0), verts=32), 'add', (0.16, 0.42, 0.3))
for k, (sx, sz) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
    hx, hy, hz = sx * 2.05, -0.3, sz * 2.3
    joint(f'hip{k}', 'body', (hx, hy, hz))
    add(cyl(f'HipCap{k}', 0.13, 0.28, (hx, hy, hz), verts=12), 'solid', DARK, bevel=0.03)
    add(cyl(f'Strut{k}', 0.1, 1.0, (hx, hy - 0.5, hz), verts=12), 'solid', HULL2, bevel=0.02)
    add(ring(f'Clamp{k}', 0.11, 0.03, (hx, hy - 0.3, hz), seg=12), 'solid', YEL)
    joint(f'knee{k}', f'hip{k}', (hx, hy - 1.0, hz))
    add(ball(f'Knee{k}', 0.13, 0.13, 0.13, (hx, hy - 1.0, hz), seg=10, rings=6), 'solid', DARK)
    add(cyl(f'Piston{k}', 0.065, 0.75, (hx, hy - 1.38, hz), verts=10), 'solid', CHROME)
    add(cyl(f'Foot{k}', 0.28, 0.18, (hx, hy - 1.8, hz), verts=16, r2=0.22), 'solid', (0.1, 0.1, 0.12), bevel=0.04)

bpy.ops.wm.save_as_mainfile(filepath=out_blend)

# ---------------- export ----------------
dg = bpy.context.evaluated_depsgraph_get()
B2T = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
PAL = {}
groups = {}  # (joint, kind) -> {pos, nor, col, idx, seen}
for obj, jn, kind, rgb in PARTS:
    ev = obj.evaluated_get(dg); m = ev.to_mesh(); m.calc_loop_triangles()
    M = B2T @ obj.matrix_world; N = M.to_3x3().inverted().transposed(); pv = Vector(JOINTS[jn][1])
    g = groups.setdefault((jn, kind), {'pos': [], 'nor': [], 'col': [], 'idx': [], 'seen': {}})
    c = tuple(round(v, 3) for v in rgb)
    if c not in PAL: PAL[c] = len(PAL)
    ci = PAL[c]
    for tri in m.loop_triangles:
        for li in tri.loops:
            v = M @ m.vertices[m.loops[li].vertex_index].co - pv
            n = (N @ m.corner_normals[li].vector).normalized()
            key = (round(v.x, 2), round(v.y, 2), round(v.z, 2), round(n.x, 2), round(n.y, 2), round(n.z, 2), ci)
            if key not in g['seen']:
                g['seen'][key] = len(g['seen']); g['pos'] += key[:3]; g['nor'] += key[3:6]; g['col'].append(ci)
            g['idx'].append(g['seen'][key])
    ev.to_mesh_clear()
joints = [{'name': k, 'parent': p, 'pivot': list(v)} for k, (p, v) in JOINTS.items()]
meshes = [{'joint': jn, 'kind': kind, 'pos': g['pos'], 'nor': g['nor'], 'col': g['col'], 'idx': g['idx']} for (jn, kind), g in groups.items()]
json.dump({'joints': joints, 'pal': [list(c) for c in PAL], 'meshes': meshes}, open(out_json, 'w'), separators=(',', ':'))
print('EXPORTED', len(meshes), 'meshes', sum(len(g['idx']) // 3 for g in groups.values()), 'tris', sum(len(g['pos']) // 3 for g in groups.values()), 'verts')
