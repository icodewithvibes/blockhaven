# Blockhaven, Central City (the Flash world): set pieces modelled in Blender and exported for js/flash.js.
# Original designs. Modelling: primitives shaped with Bevel (angle-limited, 2 segments, harden normals) and
# Subdivision where a surface should read as smooth; Weighted Normal for clean shading on bevelled hard surfaces;
# Array + Curve deform for the halo's struts and panels. Everything is evaluated (modifiers applied) and written as
# triangles with per-vertex normals, one part per material.
# Coordinates: GAME units (blocks; +Y up). T() maps them to Blender (x, -z, y).
# Run: blender -b -P flash_props_blender.py -- <out.json> <out.blend>
import bpy, bmesh, json, math, sys
from mathutils import Vector, Matrix

out_json, out_blend = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
PI = math.pi
def T(x, y, z): return (x, -z, y)

PROPS = {}      # name -> list of (object, rgb, emissive, metal)
CUR = None
def prop(name): global CUR; CUR = name; PROPS[name] = []
def finish(o, rgb, emit=0, metal=0.0, bevel=0.0, seg=2, subd=0, smooth=True, wn=True):
    if bevel:
        b = o.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); b.harden_normals = True
    if subd:
        s = o.modifiers.new('sub', 'SUBSURF'); s.levels = subd; s.render_levels = subd
    for p in o.data.polygons: p.use_smooth = smooth
    if wn and bevel:
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    PROPS[CUR].append((o, rgb, emit, metal)); return o
def sel(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def cube(w, h, d, at, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=T(*at)); o = bpy.context.object; o.scale = (w, d, h)
    o.rotation_euler = (rot[0], -rot[2], rot[1]); bpy.ops.object.transform_apply(scale=True, rotation=True, location=False); return o
def cyl(r, depth, at, axis='y', verts=24, r2=None, rot=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth)
    else: bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=depth)
    o = bpy.context.object
    if axis == 'x': o.rotation_euler = (0, PI / 2, 0)
    elif axis == 'z': o.rotation_euler = (PI / 2, 0, 0)
    if rot: o.rotation_euler = rot
    o.location = T(*at); bpy.ops.object.transform_apply(scale=True, rotation=True, location=False); return o
def torus(R, r, at, maj=64, mino=12, tilt=0.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mino)
    o = bpy.context.object; o.rotation_euler = (tilt, 0, 0); o.location = T(*at); bpy.ops.object.transform_apply(scale=True, rotation=True, location=False); return o
def sphere(r, at, seg=20, ring=12, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=seg, ring_count=ring); o = bpy.context.object
    o.scale = (scale[0], scale[2], scale[1]); o.location = T(*at); bpy.ops.object.transform_apply(scale=True, rotation=True, location=False); return o

STEEL, DARK, GLASS = (0.72, 0.75, 0.80), (0.16, 0.17, 0.2), (0.35, 0.62, 0.68)

# ---- 1. The STAR Labs halo: the tilted ring over the roof on six raked struts, with a light strip inside it.
prop('halo')
TILT = math.radians(9)
ring = torus(19.0, 0.9, (0, 7.0, 0), 96, 14, TILT); ring.scale = (1, 1, 0.55); finish(ring, STEEL, metal=0.8, subd=0)
lip = torus(18.1, 0.28, (0, 7.0, 0), 96, 8, TILT); finish(lip, (1.0, 0.86, 0.55), emit=1)
for i in range(6):
    a = i / 6 * 2 * PI + PI / 6
    top = Vector((math.cos(a) * 18.5, 7.0 + math.sin(a) * 18.5 * math.sin(TILT) * -1, math.sin(a) * 18.5 * math.cos(TILT)))
    base = Vector((math.cos(a) * 21.5, 0.0, math.sin(a) * 21.5))
    mid = (top + base) / 2; d = top - base
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (0.7, 0.7, d.length)
    bd = Vector(T(*d)).normalized(); o.rotation_euler = bd.to_track_quat('Z', 'Y').to_euler(); o.location = T(*mid)
    bpy.ops.object.transform_apply(scale=True, rotation=True, location=False); finish(o, DARK, metal=0.6, bevel=0.12)
    foot = cube(1.6, 0.6, 1.6, (base.x, 0.3, base.z)); finish(foot, STEEL, metal=0.7, bevel=0.15)
for i in range(24):  # panel joints on the ring
    a = i / 24 * 2 * PI
    p = Vector((math.cos(a) * 19.0, 7.0 - math.sin(a) * 19.0 * math.sin(TILT), math.sin(a) * 19.0 * math.cos(TILT)))
    b = cyl(1.0, 0.25, (p.x, p.y, p.z), verts=12); b.rotation_euler = (0, 0, 0)
    bd = Vector(T(-math.sin(a), 0, math.cos(a))).normalized(); b.rotation_euler = bd.to_track_quat('Z', 'Y').to_euler(); bpy.ops.object.transform_apply(rotation=True)
    finish(b, DARK, metal=0.5)

# ---- 2. The Speed Lab treadmill rig: a long belt deck, side rails, a sensor arch with light strips, a console.
prop('treadmill')
finish(cube(2.6, 0.5, 7.4, (0, 0.25, 0)), DARK, metal=0.4, bevel=0.08)
finish(cube(2.0, 0.06, 6.6, (0, 0.52, 0)), (0.06, 0.06, 0.07))
for x in (-1.25, 1.25):
    finish(cube(0.16, 0.16, 6.2, (x, 1.25, 0)), STEEL, metal=0.9, bevel=0.05)
    for z in (-2.8, 2.8): finish(cyl(0.07, 0.8, (x, 0.85, z), verts=10), STEEL, metal=0.9)
    finish(cube(0.12, 0.08, 7.0, (x * 1.06, 0.52, 0)), (1.0, 0.78, 0.15), emit=1)
for z in (-2.2, 2.2):
    arch = torus(1.7, 0.14, (0, 1.4, z), 32, 8, PI / 2); arch.rotation_euler = (0, 0, 0)
    bm = bmesh.new(); bm.from_mesh(arch.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.6), plane_no=(0, 0, -1), clear_inner=True); bm.to_mesh(arch.data); bm.free()
    finish(arch, STEEL, metal=0.8)
    glow = torus(1.55, 0.05, (0, 1.4, z), 32, 6, PI / 2)
    bm = bmesh.new(); bm.from_mesh(glow.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.6), plane_no=(0, 0, -1), clear_inner=True); bm.to_mesh(glow.data); bm.free()
    finish(glow, (0.45, 0.8, 1.0), emit=1)
finish(cube(1.0, 1.1, 0.3, (0, 1.05, -3.7), (0.35, 0, 0)), DARK, bevel=0.06)
finish(cube(0.8, 0.5, 0.05, (0, 1.25, -3.56), (0.35, 0, 0)), (0.2, 0.55, 0.95), emit=1)

# ---- 3. Captain Cold's cold gun: a chunky rifle with a frosted coolant cylinder, fins and a glowing blue muzzle.
#      Held in the right hand: grip at the origin, barrel pointing -Y (down the arm).
prop('coldgun')
finish(cube(0.16, 0.2, 0.7, (0, 0, -0.3)), (0.22, 0.24, 0.3), metal=0.5, bevel=0.03)
finish(cyl(0.11, 0.55, (0, 0.08, -0.75), axis='z', verts=16), (0.75, 0.8, 0.86), metal=0.9, bevel=0.02)
for i in range(4): finish(cyl(0.14, 0.03, (0, 0.08, -0.6 - i * 0.09), axis='z', verts=16), (0.55, 0.6, 0.68), metal=0.9)
finish(cyl(0.07, 0.25, (0, 0.08, -1.1), axis='z', verts=12, r2=0.09), (0.3, 0.32, 0.38), metal=0.8)
finish(cyl(0.075, 0.03, (0, 0.08, -1.23), axis='z', verts=12), (0.55, 0.9, 1.0), emit=1)
finish(cyl(0.08, 0.35, (0, 0.26, -0.25), axis='z', verts=12), (0.7, 0.88, 1.0), emit=1)
finish(cube(0.1, 0.26, 0.12, (0, -0.16, 0.0), (0.3, 0, 0)), (0.1, 0.1, 0.12), bevel=0.02)

# ---- 4. Heat Wave's heat gun: a squat flamethrower, orange tank on top, a flared nozzle glowing hot.
prop('heatgun')
finish(cube(0.18, 0.22, 0.75, (0, 0, -0.32)), (0.18, 0.16, 0.15), metal=0.4, bevel=0.03)
finish(cyl(0.13, 0.5, (0, 0.24, -0.3), axis='z', verts=16), (0.9, 0.42, 0.1), metal=0.5, bevel=0.03, subd=0)
finish(cyl(0.06, 0.4, (0, 0.04, -0.85), axis='z', verts=12), (0.35, 0.33, 0.3), metal=0.8)
finish(cyl(0.07, 0.15, (0, 0.04, -1.1), axis='z', verts=12, r2=0.13), (0.4, 0.36, 0.32), metal=0.8)
finish(cyl(0.11, 0.03, (0, 0.04, -1.18), axis='z', verts=12), (1.0, 0.55, 0.15), emit=1)
finish(cube(0.1, 0.26, 0.12, (0, -0.17, 0.0), (0.3, 0, 0)), (0.1, 0.1, 0.12), bevel=0.02)

# ---- 5. A CCPD cruiser: bevelled body, a glass cabin, wheels with hubs, a light bar.
prop('cruiser')
body = cube(2.0, 0.7, 4.6, (0, 0.75, 0)); finish(body, (0.92, 0.93, 0.95), metal=0.3, bevel=0.18, seg=3)
finish(cube(1.98, 0.08, 4.62, (0, 0.62, 0)), (0.1, 0.2, 0.55), metal=0.3)
cab = cube(1.7, 0.55, 2.2, (0, 1.37, -0.2)); finish(cab, (0.1, 0.12, 0.15), metal=0.2, bevel=0.2, seg=3)
finish(cube(1.72, 0.4, 2.0, (0, 1.38, -0.2)), (0.32, 0.45, 0.55), metal=0.6)
for x in (-0.95, 0.95):
    for z in (-1.45, 1.45):
        finish(cyl(0.38, 0.3, (x, 0.38, z), axis='x', verts=18), (0.07, 0.07, 0.08), bevel=0.05)
        finish(cyl(0.2, 0.32, (x, 0.38, z), axis='x', verts=12), (0.7, 0.72, 0.75), metal=0.9)
finish(cube(1.1, 0.14, 0.3, (-0.0, 1.72, -0.2)), (0.15, 0.15, 0.17), bevel=0.04)
finish(cube(0.5, 0.12, 0.26, (-0.28, 1.8, -0.2)), (1.0, 0.12, 0.1), emit=1)
finish(cube(0.5, 0.12, 0.26, (0.28, 1.8, -0.2)), (0.15, 0.35, 1.0), emit=1)
for x in (-0.7, 0.7): finish(cube(0.35, 0.16, 0.06, (x, 0.85, -2.3)), (1.0, 0.95, 0.8), emit=1)
for x in (-0.7, 0.7): finish(cube(0.35, 0.14, 0.06, (x, 0.85, 2.3)), (0.9, 0.1, 0.08), emit=1)

# ---- 6. The armoured truck (Cold's heist): a boxy cab and a steel strongbox with rivets and rear doors.
prop('truck')
finish(cube(2.3, 2.1, 4.2, (0, 1.65, 0.8)), (0.32, 0.36, 0.3), metal=0.5, bevel=0.12)
finish(cube(2.2, 1.4, 1.6, (0, 1.3, -2.2)), (0.32, 0.36, 0.3), metal=0.5, bevel=0.2, seg=3)
finish(cube(2.0, 0.6, 0.1, (0, 1.75, -3.0), (0.2, 0, 0)), (0.3, 0.42, 0.5), metal=0.6)
finish(cube(2.32, 0.12, 4.22, (0, 2.0, 0.8)), (0.75, 0.62, 0.2), metal=0.4)
for x in (-1.05, 1.05):
    for z in (-2.2, 0.0, 2.2):
        finish(cyl(0.48, 0.36, (x, 0.48, z), axis='x', verts=18), (0.07, 0.07, 0.08), bevel=0.05)
        finish(cyl(0.24, 0.38, (x, 0.48, z), axis='x', verts=12), (0.6, 0.62, 0.65), metal=0.9)
finish(cube(0.04, 1.6, 1.0, (-0.52, 1.6, 2.92)), (0.28, 0.3, 0.26), metal=0.6, bevel=0.03)
finish(cube(0.04, 1.6, 1.0, (0.52, 1.6, 2.92)), (0.28, 0.3, 0.26), metal=0.6, bevel=0.03)

# ---- 7. The Cortex console: a curved desk of glass and steel with three monitors and a keyboard tray.
prop('console')
for i in range(7):
    a = -0.6 + i * 0.2
    x, z = math.sin(a) * 2.6, -math.cos(a) * 2.6 + 2.6
    seg_ = cube(0.78, 0.08, 0.8, (x, 0.95, z), (0, -a, 0)); finish(seg_, (0.85, 0.88, 0.92), metal=0.3, bevel=0.03)
    finish(cube(0.7, 0.9, 0.06, (x * 0.98, 0.5, z - 0.25), (0, -a, 0)), DARK, metal=0.5)
for i, a in enumerate((-0.4, 0.0, 0.4)):
    x, z = math.sin(a) * 2.2, -math.cos(a) * 2.2 + 2.6
    finish(cube(0.9, 0.55, 0.05, (x, 1.45, z), (-0.12, -a, 0)), (0.08, 0.08, 0.1), bevel=0.02)
    finish(cube(0.82, 0.47, 0.02, (x, 1.45, z + 0.03), (-0.12, -a, 0)), (0.2, 0.55, 0.95) if i != 1 else (0.95, 0.7, 0.25), emit=1)
    finish(cyl(0.04, 0.35, (x, 1.12, z), verts=8), STEEL, metal=0.9)

# ---- export -------------------------------------------------------------------------------------------------
dg = bpy.context.evaluated_depsgraph_get()
out = {}
for name, parts in PROPS.items():
    groups = {}
    for o, rgb, emit, metal in parts:
        key = (round(rgb[0], 3), round(rgb[1], 3), round(rgb[2], 3), emit, round(metal, 2))
        g = groups.setdefault(key, {'p': [], 'n': [], 'i': []})
        ev = o.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
        try: normals = [Vector(n.vector) for n in me.corner_normals]
        except AttributeError: me.calc_normals_split(); normals = [Vector(l.normal) for l in me.loops]
        mw = o.matrix_world; nm = mw.to_3x3().inverted().transposed()
        base = len(g['p']) // 3
        for tri in me.loop_triangles:
            for li in tri.loops:
                v = mw @ me.vertices[me.loops[li].vertex_index].co; n = (nm @ normals[li]).normalized()
                g['p'] += [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]; g['n'] += [round(n.x, 2), round(n.z, 2), round(-n.y, 2)]
        cnt = len(g['p']) // 3 - base
        g['i'] += list(range(base, base + cnt))
        ev.to_mesh_clear()
    out[name] = [{'c': list(k[:3]), 'e': k[3], 'm': k[4], 'p': g['p'], 'n': g['n']} for k, g in groups.items()]
    print(name, sum(len(x['p']) // 9 for x in out[name]), 'triangles')
with open(out_json, 'w') as f: json.dump(out, f, separators=(',', ':'))
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
print('wrote', out_json)
