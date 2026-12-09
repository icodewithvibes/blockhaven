# Blockhaven, Central City: the cutscene shots, built in Blender and baked for js/flash.js.
# Each shot is a real camera rig:
#   - a camera with a Track To constraint on an aim empty (so framing is set by moving the aim, like a camera op),
#   - orbits use a pivot empty the camera is parented to (rotate the pivot, dolly the camera along its local axis),
#   - every key is Bezier with AUTO_CLAMPED handles (no overshoot) and eased in and out,
#   - handheld shots add F-curve NOISE modifiers on the camera's location and the aim (phase-offset per axis),
#   - lens (focal length) is keyframed too: push-ins tighten, the dolly zoom trades distance for focal length.
# Baking: scene.frame_set() for every frame evaluates constraints and parents; we read the camera's world position,
# the aim's world position and the lens -> vertical FOV. Actor tracks (the two blurs) are empties on spiral paths.
# All positions are LOCAL to the shot's anchor (game coords, +Y up): the game rotates by the anchor's yaw and adds it.
# Run: blender -b -P flash_cine_blender.py -- <out.json> <out.blend>
import bpy, json, math, sys
from mathutils import Vector

out_json, out_blend = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
FPS = 30; scn.render.fps = FPS
SENSOR_H = 24.0  # mm: vertical sensor height used for the fov
def T(x, y, z): return (x, -z, y)
def G(v): return [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]

def fcurves(idb):
    act = idb.animation_data.action
    if hasattr(act, 'fcurves') and len(act.fcurves): return list(act.fcurves)
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for slot in act.slots:
                cb = strip.channelbag(slot)
                if cb: out += list(cb.fcurves)
    return out

def key(ob, path, frames_values, interp='BEZIER', ease='EASE_IN_OUT'):
    """frames_values: [(sec, value)] for a whole-vector path (location / scale), or (sec, float) for lens."""
    for t, v in frames_values:
        if path == 'lens': ob.lens = v; ob.keyframe_insert('lens', frame=1 + t * FPS)
        elif path == 'rotz': ob.rotation_euler[2] = v; ob.keyframe_insert('rotation_euler', index=2, frame=1 + t * FPS)
        else: setattr(ob, path, T(*v)); ob.keyframe_insert(path, frame=1 + t * FPS)
def tidy(idb, ease='EASE_IN_OUT', interp='BEZIER'):
    if not idb.animation_data: return
    for fc in fcurves(idb):
        for kp in fc.keyframe_points:
            kp.interpolation = interp; kp.easing = ease; kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
        fc.update()
def shake(ob, strength, scale=18.0, path='location'):
    for fc in fcurves(ob):
        if fc.data_path != path: continue
        m = fc.modifiers.new('NOISE'); m.strength = strength; m.scale = scale; m.phase = 7.3 * (fc.array_index + 1) + len(ob.name)

SHOTS = {}
def rig(name):
    cam_data = bpy.data.cameras.new(name + '_cam'); cam_data.sensor_fit = 'VERTICAL'; cam_data.sensor_height = SENSOR_H
    cam = bpy.data.objects.new(name + '_cam', cam_data); scn.collection.objects.link(cam)
    aim = bpy.data.objects.new(name + '_aim', None); scn.collection.objects.link(aim); aim.empty_display_size = 0.3
    c = cam.constraints.new('TRACK_TO'); c.target = aim; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    return cam, aim
def shot(name, dur, cam, aim, actors=None):
    SHOTS[name] = {'dur': dur, 'cam': cam, 'aim': aim, 'actors': actors or {}}

def lens_for(fov_deg): return SENSOR_H / (2 * math.tan(math.radians(fov_deg) / 2))

# --- establishing crane: high and wide, settling down to eye level in front of the subject (at the origin, facing +z)
cam, aim = rig('est_crane')
key(cam, 'location', [(0, (16, 24, 34)), (6, (3.5, 2.4, 9.5))]); key(aim, 'location', [(0, (0, 9, 0)), (6, (0, 1.5, 0))])
key(cam.data, 'lens', [(0, lens_for(52)), (6, lens_for(44))]); tidy(cam); tidy(aim); tidy(cam.data)
shot('est_crane', 6, cam, aim)

# --- hero orbit: a pivot at the subject's feet turns 110 degrees; the camera dollies in on its arm and rises (low angle)
pivot = bpy.data.objects.new('orbit_pivot', None); scn.collection.objects.link(pivot)
cam, aim = rig('orbit_hero'); cam.parent = pivot
key(pivot, 'rotz', [(0, math.radians(-70)), (5, math.radians(40))]); key(cam, 'location', [(0, (0, 0.5, 7.0)), (5, (0, 1.0, 4.6))])
key(aim, 'location', [(0, (0, 1.9, 0)), (5, (0, 1.6, 0))]); key(cam.data, 'lens', [(0, lens_for(42)), (5, lens_for(34))])
tidy(pivot, 'EASE_IN_OUT'); tidy(cam); tidy(aim); tidy(cam.data)
shot('orbit_hero', 5, cam, aim)

# --- slow push-in for emotional beats, with a whisper of drift
cam, aim = rig('push_in')
key(cam, 'location', [(0, (0.45, 1.72, 6.2)), (6, (0.12, 1.66, 2.5))]); key(aim, 'location', [(0, (0, 1.55, 0)), (6, (0, 1.62, 0))])
key(cam.data, 'lens', [(0, lens_for(44)), (6, lens_for(34))]); tidy(cam); tidy(aim); tidy(cam.data); shake(cam, 0.03, 40)
shot('push_in', 6, cam, aim)

# --- over-the-shoulder pair: A is the subject at the origin, B stands at (0, 0, 3.2) facing A.
cam, aim = rig('ots_a')   # over B's right shoulder, on A
key(cam, 'location', [(0, (0.75, 1.86, 4.3)), (5, (0.62, 1.84, 4.0))]); key(aim, 'location', [(0, (0, 1.58, 0)), (5, (0, 1.6, 0))])
key(cam.data, 'lens', [(0, lens_for(38)), (5, lens_for(35))]); tidy(cam); tidy(aim); tidy(cam.data); shake(cam, 0.02, 30)
shot('ots_a', 5, cam, aim)
cam, aim = rig('ots_b')   # over A's left shoulder, on B
key(cam, 'location', [(0, (-0.75, 1.86, -1.1)), (5, (-0.62, 1.84, -0.8))]); key(aim, 'location', [(0, (0, 1.58, 3.2)), (5, (0, 1.6, 3.2))])
key(cam.data, 'lens', [(0, lens_for(38)), (5, lens_for(35))]); tidy(cam); tidy(aim); tidy(cam.data); shake(cam, 0.02, 30)
shot('ots_b', 5, cam, aim)

# --- two-shot: profile on two people facing each other at x = -1.2 and x = +1.2
cam, aim = rig('two_shot')
key(cam, 'location', [(0, (0.4, 1.62, 5.4)), (5, (0.1, 1.6, 4.3))]); key(aim, 'location', [(0, (0, 1.5, 0)), (5, (0, 1.52, 0))])
key(cam.data, 'lens', [(0, lens_for(44)), (5, lens_for(40))]); tidy(cam); tidy(aim); tidy(cam.data)
shot('two_shot', 5, cam, aim)

# --- handheld chase: the camera runs backwards ahead of a runner moving +z at 3.5 m/s, low, with a lot of shake
cam, aim = rig('chase')
key(cam, 'location', [(0, (0.9, 1.0, 4.0)), (6, (1.1, 1.1, 24.5))]); key(aim, 'location', [(0, (0, 1.0, 0)), (6, (0, 1.0, 21.0))])
key(cam.data, 'lens', [(0, lens_for(58)), (6, lens_for(52))])
tidy(cam, 'EASE_IN_OUT', 'LINEAR'); tidy(aim, 'EASE_IN_OUT', 'LINEAR'); tidy(cam.data); shake(cam, 0.16, 7); shake(aim, 0.1, 9)
runner = bpy.data.objects.new('chase_runner', None); scn.collection.objects.link(runner)
key(runner, 'location', [(0, (0, 0, 0)), (6, (0, 0, 21.0))]); tidy(runner, 'EASE_IN_OUT', 'LINEAR')
shot('chase', 6, cam, aim, {'runner': runner})

# --- drone over the skyline: pivot at the city centre, a wide arc, high, slowly descending
dp = bpy.data.objects.new('drone_pivot', None); scn.collection.objects.link(dp)
cam, aim = rig('drone_city'); cam.parent = dp
key(dp, 'rotz', [(0, math.radians(200)), (9, math.radians(285))]); key(cam, 'location', [(0, (0, 62, 95)), (9, (0, 44, 72))])
key(aim, 'location', [(0, (0, 14, 0)), (9, (0, 10, 0))]); key(cam.data, 'lens', [(0, lens_for(56)), (9, lens_for(50))])
tidy(dp, 'EASE_IN_OUT'); tidy(cam); tidy(aim); tidy(cam.data); shake(cam, 0.25, 60)
shot('drone_city', 9, cam, aim)

# --- dolly zoom (vertigo): the camera pulls back from 2.4 to 7.2 while the lens lengthens to keep the subject's size
cam, aim = rig('dolly_zoom')
for i in range(0, 8):
    t = i / 7 * 3.5; d = 2.4 + (7.2 - 2.4) * (0.5 - 0.5 * math.cos(math.pi * i / 7)); fov0 = 70
    fov = math.degrees(2 * math.atan(math.tan(math.radians(fov0) / 2) * 2.4 / d))
    key(cam, 'location', [(t, (0, 1.55, d))]); key(cam.data, 'lens', [(t, lens_for(fov))])
key(aim, 'location', [(0, (0, 1.5, 0)), (3.5, (0, 1.5, 0))]); tidy(cam, 'EASE_IN_OUT', 'LINEAR'); tidy(cam.data, 'EASE_IN_OUT', 'LINEAR'); tidy(aim)
shot('dolly_zoom', 3.5, cam, aim)

# --- the shockwave: extreme wide on STAR Labs (anchor), a slow push as the wave rolls out
cam, aim = rig('shockwave')
key(cam, 'location', [(0, (-70, 46, 150)), (8, (-52, 36, 118))]); key(aim, 'location', [(0, (0, 12, 0)), (8, (0, 8, 0))])
key(cam.data, 'lens', [(0, lens_for(48)), (8, lens_for(42))]); tidy(cam); tidy(aim); tidy(cam.data); shake(cam, 0.05, 50)
shot('shockwave', 8, cam, aim)

# --- waking up: from lying on the bed looking at the ceiling, rise and tilt down to the people at the foot of it
cam, aim = rig('wake_up')
key(cam, 'location', [(0, (0, 0.9, 0)), (2.0, (0, 1.0, 0.05)), (5, (0.2, 1.55, -0.4))]); key(aim, 'location', [(0, (0, 6, 0.2)), (2.0, (0, 5, 1.2)), (5, (0, 1.6, 3.0))])
key(cam.data, 'lens', [(0, lens_for(70)), (5, lens_for(46))]); tidy(cam); tidy(aim); tidy(cam.data); shake(cam, 0.03, 25)
shot('wake_up', 5, cam, aim)

# --- the night of the storm: two blurs (red and yellow) spiral round the room's centre; the camera circles low
sp = bpy.data.objects.new('swirl_pivot', None); scn.collection.objects.link(sp)
cam, aim = rig('swirl'); cam.parent = sp
key(sp, 'rotz', [(0, 0.0), (6, math.radians(-150))]); key(cam, 'location', [(0, (0, 1.2, 5.6)), (6, (0, 1.6, 4.4))])
key(aim, 'location', [(0, (0, 1.2, 0)), (6, (0, 1.3, 0))]); key(cam.data, 'lens', [(0, lens_for(64)), (6, lens_for(54))])
tidy(sp); tidy(cam); tidy(aim); tidy(cam.data); shake(cam, 0.12, 6)
blurs = {}
for nm, ph, r0, h0 in (('blurY', 0.0, 2.8, 0.15), ('blurR', math.pi, 2.4, 0.05)):
    e = bpy.data.objects.new(nm, None); scn.collection.objects.link(e); blurs[nm] = e
    n = 6 * 12
    for i in range(n + 1):
        t = i / n * 6; a = ph + t * 2 * math.pi * 1.6 * (1 if nm == 'blurY' else -1.15)
        r = r0 + math.sin(t * 2.3 + ph) * 0.5; y = h0 + 0.25 * math.sin(t * 5 + ph)
        key(e, 'location', [(t, (math.cos(a) * r, y, math.sin(a) * r))])
    tidy(e, 'EASE_IN_OUT', 'BEZIER')
shot('swirl', 6, cam, aim, blurs)

# --- the crane-up reveal: low behind the hero, up and over to the skyline ahead
cam, aim = rig('reveal')
key(cam, 'location', [(0, (0.6, 0.9, -3.2)), (7, (0, 16, -12))]); key(aim, 'location', [(0, (0, 1.6, 8)), (7, (0, 6, 40))])
key(cam.data, 'lens', [(0, lens_for(50)), (7, lens_for(56))]); tidy(cam); tidy(aim); tidy(cam.data)
shot('reveal', 7, cam, aim)

# --- a side-on tracking shot for a runner moving +z (first run): ahead and to the side, panning with them
cam, aim = rig('track_side')
key(cam, 'location', [(0, (5.5, 1.3, -2)), (4, (5.0, 1.2, 70))]); key(aim, 'location', [(0, (0, 1.2, 0)), (4, (0, 1.2, 74))])
key(cam.data, 'lens', [(0, lens_for(40)), (4, lens_for(40))]); tidy(cam, 'EASE_IN_OUT', 'LINEAR'); tidy(aim, 'EASE_IN_OUT', 'LINEAR'); shake(cam, 0.08, 5)
runner = bpy.data.objects.new('track_runner', None); scn.collection.objects.link(runner)
key(runner, 'location', [(0, (0, 0, 0)), (4, (0, 0, 74))]); tidy(runner, 'EASE_IN_OUT', 'LINEAR')
shot('track_side', 4, cam, aim, {'runner': runner})

# --- bake --------------------------------------------------------------------------------------------------
out = {'fps': FPS, 'shots': {}}
for name, S in SHOTS.items():
    n = int(round(S['dur'] * FPS)) + 1
    cam, aim = S['cam'], S['aim']; samples = []; acts = {k: [] for k in S['actors']}
    for f in range(n):
        scn.frame_set(1 + f)
        p = cam.matrix_world.translation; a = aim.matrix_world.translation
        fov = math.degrees(2 * math.atan(SENSOR_H / (2 * cam.data.lens)))
        samples.append(G(p) + G(a) + [round(fov, 2)])
        for k, e in S['actors'].items(): acts[k].append(G(e.matrix_world.translation))
    out['shots'][name] = {'dur': S['dur'], 'cam': samples, **({'actors': acts} if acts else {})}
    print(name, n, 'frames')
with open(out_json, 'w') as f: json.dump(out, f, separators=(',', ':'))
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
print('wrote', out_json)
