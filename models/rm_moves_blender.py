# Blockhaven: Rick and Morty's fight moves, keyframed in Blender on a little rig of empties
# (inner > body, head, arms, legs; the same joints as their in-game model).
# Run: blender -b -P rm_moves_blender.py -- rm_moves.json rm_moves.blend
# Every move is its own Action on the rig. Each channel is an F-curve with Blender's own easing
# (BACK for wind-ups and recoils, ELASTIC for wobbly landings, SINE / QUAD for the rest).
# The curves are sampled at 60 fps and written to JSON; the game plays them over the normal walk cycle.
# Angles are radians in the game's convention (arm rotation x = -1.57 points the arm straight ahead).
import bpy, json, sys

argv = sys.argv[sys.argv.index('--') + 1:]
OUT_JSON, OUT_BLEND = argv[0], argv[1]
FPS = 60
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.fps = FPS

# The rig: empties placed where the joints are (blocks, Rick's size), so the moves can be scrubbed in Blender.
JOINTS = {'root': (0, 0, 0), 'inner': (0, 0, 0), 'body': (0, 0.75, 0), 'head': (0, 1.5, 0), 'armL': (0.37, 1.37, 0), 'armR': (-0.37, 1.37, 0),
          'legL': (0.12, 0.75, 0), 'legR': (-0.12, 0.75, 0)}
rig = {}
for n, p in JOINTS.items():
    ob = bpy.data.objects.new(n, None); ob.empty_display_type = 'ARROWS' if n != 'inner' else 'CUBE'; ob.empty_display_size = 0.18
    scn.collection.objects.link(ob); rig[n] = ob
    ob.location = (p[0], -p[2], p[1])  # Blender is z-up
    if n == 'inner': ob.parent = rig['root']
    elif n != 'root': ob.parent = rig['inner']
    ob.rotation_mode = 'XYZ'
    for c in ('fwd', 'side', 'lift', 'pitch', 'spin', 'roll', 'sy'): ob[c] = 0.0

AX = {'x': 0, 'y': 1, 'z': 2}


def fcurves_of(ob):
    act = ob.animation_data.action
    if hasattr(act, 'fcurves') and len(act.fcurves):
        return list(act.fcurves)
    return list(act.layers[0].strips[0].channelbag(act.slots[0]).fcurves)  # Blender 5 layered actions


def move(name, dur, hits, tracks, ev=None, portal=None):
    """tracks: { 'armR.x': [(sec, value, interp, easing), ...], 'inner.fwd': [...] }"""
    out = {'dur': dur, 'hits': hits, 'ch': {}}
    if ev: out['ev'] = ev
    if portal: out['portal'] = portal
    for chan, keys in tracks.items():
        part, comp = chan.split('.')
        ob = rig[part]
        ob.animation_data_clear()
        for t, v, interp, ease in keys:
            if comp in AX:
                r = list(ob.rotation_euler); r[AX[comp]] = v; ob.rotation_euler = r
                ob.keyframe_insert(data_path='rotation_euler', index=AX[comp], frame=1 + t * FPS)
            else:
                ob[comp] = float(v); ob.keyframe_insert(data_path='["%s"]' % comp, frame=1 + t * FPS)
        fc = fcurves_of(ob)[0]
        for kp, (t, v, interp, ease) in zip(fc.keyframe_points, keys):
            kp.interpolation = interp
            if ease: kp.easing = ease
            kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
        n = int(round(dur * FPS)) + 1
        out['ch'][chan] = [round(fc.evaluate(1 + i), 4) for i in range(n)]
        ob.animation_data.action.name = '%s:%s' % (name, chan)
        ob.animation_data.action.use_fake_user = True  # keep every move's curves in the .blend
    return name, out


S, Q, B, E, C = 'SINE', 'QUAD', 'BACK', 'ELASTIC', 'CUBIC'
IO, O, I = 'EASE_IN_OUT', 'EASE_OUT', 'EASE_IN'
M = {}

# ---------------- RICK ----------------
# Portal Blast: a lazy one-handed draw, a sharp aim, the shot kicks his arm up and rocks him back a step.
M.update([move('rick_blast', 0.95, [0.4], {
    'armR.x': [(0, 0, S, IO), (0.16, -1.25, B, O), (0.32, -1.62, Q, O), (0.4, -1.62, E, O), (0.47, -2.25, Q, IO), (0.7, -1.6, S, IO), (0.95, 0, S, IO)],
    'armR.z': [(0, 0, S, IO), (0.3, 0.12, S, IO), (0.7, 0.1, S, IO), (0.95, 0, S, IO)],
    'body.y': [(0, 0, S, IO), (0.3, 0.22, B, O), (0.7, 0.18, S, IO), (0.95, 0, S, IO)],
    'body.x': [(0, 0, S, IO), (0.4, 0, Q, O), (0.47, -0.14, S, IO), (0.75, 0.02, S, IO), (0.95, 0, S, IO)],
    'head.x': [(0, 0, S, IO), (0.32, 0.08, S, IO), (0.47, -0.1, S, IO), (0.95, 0, S, IO)],
    'armL.x': [(0, 0, S, IO), (0.3, 0.25, S, IO), (0.95, 0, S, IO)],
    'inner.fwd': [(0, 0, S, IO), (0.4, 0, Q, O), (0.5, -0.22, S, IO), (0.95, 0, S, IO)],
})])
# Portal Drop (signature): gun straight up, a portal tears open over the enemy, then he slams his free arm down
# like a conductor and a load of junk falls through it. Big hit.
M.update([move('rick_drop', 1.7, [0.5, 1.05], {
    'armR.x': [(0, 0, S, IO), (0.3, -2.95, B, O), (0.5, -2.95, E, O), (0.62, -3.15, S, IO), (1.0, -2.6, S, IO), (1.7, 0, S, IO)],
    'armL.x': [(0, 0, S, IO), (0.45, 0.35, S, IO), (0.75, -2.75, B, O), (1.05, 0.45, Q, I), (1.25, 0.2, S, IO), (1.7, 0, S, IO)],
    'armL.z': [(0, 0, S, IO), (0.75, 0.25, S, IO), (1.05, -0.2, S, IO), (1.7, 0, S, IO)],
    'head.x': [(0, 0, S, IO), (0.4, -0.45, S, IO), (0.85, -0.2, S, IO), (1.1, 0.25, B, O), (1.7, 0, S, IO)],
    'body.x': [(0, 0, S, IO), (0.4, -0.12, S, IO), (0.8, -0.16, S, IO), (1.05, 0.28, Q, I), (1.3, 0.1, S, IO), (1.7, 0, S, IO)],
    'legL.x': [(0, 0, S, IO), (0.8, 0, S, IO), (1.05, -0.45, Q, O), (1.4, -0.2, S, IO), (1.7, 0, S, IO)],
    'legR.x': [(0, 0, S, IO), (0.8, 0, S, IO), (1.05, 0.3, Q, O), (1.7, 0, S, IO)],
    'inner.lift': [(0, 0, S, IO), (0.8, 0.0, S, IO), (0.95, 0.18, Q, O), (1.05, -0.1, S, IO), (1.7, 0, S, IO)],
    'inner.fwd': [(0, 0, S, IO), (0.95, 0, S, IO), (1.05, 0.3, Q, O), (1.7, 0, S, IO)],
})])
# Flask Toss: a long swig, head thrown back, a burp, then he winds up and lobs the flask; it explodes.
M.update([move('rick_flask', 1.5, [0.95], {
    'armL.x': [(0, 0, S, IO), (0.25, -2.45, B, O), (0.5, -2.55, S, IO), (0.72, 0.9, Q, IO), (0.95, -2.35, B, O), (1.2, -1.2, S, IO), (1.5, 0, S, IO)],
    'armL.z': [(0, 0, S, IO), (0.25, 0.62, S, IO), (0.55, 0.6, S, IO), (0.72, 0.1, S, IO), (1.5, 0, S, IO)],
    'head.x': [(0, 0, S, IO), (0.3, -0.5, S, IO), (0.5, -0.55, S, IO), (0.6, 0.12, B, O), (0.95, -0.05, S, IO), (1.5, 0, S, IO)],
    'body.x': [(0, 0, S, IO), (0.3, -0.15, S, IO), (0.6, 0.06, S, IO), (0.72, -0.2, S, IO), (0.95, 0.3, Q, O), (1.5, 0, S, IO)],
    'body.y': [(0, 0, S, IO), (0.72, -0.45, Q, IO), (0.95, 0.35, B, O), (1.5, 0, S, IO)],
    'legR.x': [(0, 0, S, IO), (0.72, 0.35, S, IO), (0.95, -0.35, Q, O), (1.5, 0, S, IO)],
    'inner.lift': [(0, 0, S, IO), (0.58, 0, S, IO), (0.62, 0.05, Q, O), (0.68, 0, S, IO), (1.5, 0, S, IO)],
})])

# ---------------- MORTY ----------------
# Laser Shot: two hands on the gun, arms shaking, he squeezes his eyes shut and the kick knocks him back.
M.update([move('morty_shot', 1.05, [0.48], {
    'armL.x': [(0, 0, S, IO), (0.25, -1.5, B, O), (0.48, -1.5, E, O), (0.56, -2.05, Q, IO), (0.8, -1.4, S, IO), (1.05, 0, S, IO)],
    'armR.x': [(0, 0, S, IO), (0.25, -1.5, B, O), (0.48, -1.5, E, O), (0.56, -2.05, Q, IO), (0.8, -1.4, S, IO), (1.05, 0, S, IO)],
    'armL.z': [(0, 0, S, IO), (0.25, -0.32, S, IO), (0.8, -0.3, S, IO), (1.05, 0, S, IO)],
    'armR.z': [(0, 0, S, IO), (0.25, 0.32, S, IO), (0.8, 0.3, S, IO), (1.05, 0, S, IO)],
    'head.x': [(0, 0, S, IO), (0.3, 0.05, S, IO), (0.48, 0.3, Q, O), (0.75, 0.25, S, IO), (1.05, 0, S, IO)],
    'head.y': [(0, 0, S, IO), (0.4, 0, S, IO), (0.5, 0.35, Q, O), (0.8, 0.3, S, IO), (1.05, 0, S, IO)],
    'body.x': [(0, 0, S, IO), (0.48, 0.08, S, IO), (0.56, -0.2, Q, O), (0.85, 0, S, IO), (1.05, 0, S, IO)],
    'inner.fwd': [(0, 0, S, IO), (0.48, 0, S, IO), (0.6, -0.35, Q, O), (1.05, 0, S, IO)],
    'inner.lift': [(0, 0, S, IO), (0.48, 0, S, IO), (0.55, 0.1, Q, O), (0.68, 0, S, IO), (1.05, 0, S, IO)],
})])
# Panic Flurry (signature): eyes shut, head turned away, windmilling punches while he stumbles forward screaming.
flurry_t = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.98, 1.12, 1.35]
M.update([move('morty_flurry', 1.35, [0.3, 0.58, 0.86, 1.12], {
    'armL.x': [(t, (-1.8 if i % 2 else -0.3) if 0 < i < 9 else 0, Q, IO) for i, t in enumerate(flurry_t)],
    'armR.x': [(t, (-0.3 if i % 2 else -1.8) if 0 < i < 9 else 0, Q, IO) for i, t in enumerate(flurry_t)],
    'armL.z': [(0, 0, S, IO), (0.15, -0.35, S, IO), (1.12, -0.35, S, IO), (1.35, 0, S, IO)],
    'armR.z': [(0, 0, S, IO), (0.15, 0.35, S, IO), (1.12, 0.35, S, IO), (1.35, 0, S, IO)],
    'head.y': [(0, 0, S, IO), (0.15, 0.5, B, O), (1.12, 0.45, S, IO), (1.35, 0, S, IO)],
    'head.x': [(0, 0, S, IO), (0.15, 0.3, S, IO), (1.12, 0.3, S, IO), (1.35, 0, S, IO)],
    'body.y': [(t, (0.18 if i % 2 else -0.18) if 0 < i < 9 else 0, S, IO) for i, t in enumerate(flurry_t)],
    'body.x': [(0, 0, S, IO), (0.15, 0.18, S, IO), (1.12, 0.15, S, IO), (1.35, 0, S, IO)],
    'inner.fwd': [(0, 0, S, IO), (1.12, 0.55, S, IO), (1.35, 0.55, S, IO)],
    'inner.lift': [(t, (0.06 if i % 2 else 0) if 0 < i < 9 else 0, Q, O) for i, t in enumerate(flurry_t)],
})])
# Dodge Hop: crouch, a panicky sideways leap with arms flung up, an elastic wobbly landing.
M.update([move('morty_dodge', 0.8, [], {
    'inner.lift': [(0, 0, S, IO), (0.12, -0.14, Q, O), (0.36, 0.5, Q, O), (0.56, 0, Q, I), (0.64, -0.1, S, IO), (0.8, 0, S, IO)],
    'inner.side': [(0, 0, S, IO), (0.12, 0, Q, I), (0.56, 1.4, S, IO), (0.8, 1.4, S, IO)],
    'armL.x': [(0, 0, S, IO), (0.12, 0.3, S, IO), (0.36, -2.8, B, O), (0.6, -0.5, S, IO), (0.8, 0, S, IO)],
    'armR.x': [(0, 0, S, IO), (0.12, 0.3, S, IO), (0.36, -2.6, B, O), (0.6, -0.4, S, IO), (0.8, 0, S, IO)],
    'legL.x': [(0, 0, S, IO), (0.12, -0.5, S, IO), (0.36, 0.4, S, IO), (0.6, -0.3, S, IO), (0.8, 0, S, IO)],
    'legR.x': [(0, 0, S, IO), (0.12, -0.5, S, IO), (0.36, -0.6, S, IO), (0.6, -0.3, S, IO), (0.8, 0, S, IO)],
    'body.z': [(0, 0, S, IO), (0.36, -0.3, S, IO), (0.64, 0.08, B, O), (0.8, 0, S, IO)],
})])
# Rick: Dash Step (dodges sideways with a portal blink, coat flaring).
M.update([move('rick_blink', 0.7, [], {
    'inner.side': [(0, 0, S, IO), (0.18, 0, Q, I), (0.3, -1.6, Q, O), (0.7, -1.6, S, IO)],
    'inner.lift': [(0, 0, S, IO), (0.18, -0.08, S, IO), (0.3, 0.12, Q, O), (0.45, 0, S, IO), (0.7, 0, S, IO)],
    'body.z': [(0, 0, S, IO), (0.18, 0.18, S, IO), (0.32, -0.12, B, O), (0.7, 0, S, IO)],
    'armL.z': [(0, 0, S, IO), (0.3, 0.8, B, O), (0.7, 0, S, IO)],
    'armR.x': [(0, 0, S, IO), (0.15, -1.4, S, IO), (0.45, -1.2, S, IO), (0.7, 0, S, IO)],
})])
# Victory poses: Rick takes a swig, Morty jumps and pumps both fists.
M.update([move('rick_win', 1.6, [], {
    'armL.x': [(0, 0, S, IO), (0.35, -2.5, B, O), (1.1, -2.55, S, IO), (1.6, 0, S, IO)],
    'armL.z': [(0, 0, S, IO), (0.35, 0.6, S, IO), (1.1, 0.6, S, IO), (1.6, 0, S, IO)],
    'head.x': [(0, 0, S, IO), (0.4, -0.5, S, IO), (1.0, -0.55, S, IO), (1.2, 0.1, B, O), (1.6, 0, S, IO)],
    'armR.x': [(0, 0, S, IO), (0.3, -0.6, S, IO), (1.3, -0.6, S, IO), (1.6, 0, S, IO)],
})])
M.update([move('morty_win', 1.4, [], {
    'inner.lift': [(0, 0, S, IO), (0.15, -0.12, Q, O), (0.4, 0.55, Q, O), (0.65, 0, Q, I), (0.75, -0.08, S, IO), (1.0, 0, S, IO), (1.4, 0, S, IO)],
    'armL.x': [(0, 0, S, IO), (0.4, -3.0, B, O), (0.55, -2.4, S, IO), (0.7, -3.0, S, IO), (0.85, -2.4, S, IO), (1.4, 0, S, IO)],
    'armR.x': [(0, 0, S, IO), (0.4, -3.0, B, O), (0.55, -2.4, S, IO), (0.7, -3.0, S, IO), (0.85, -2.4, S, IO), (1.4, 0, S, IO)],
    'head.x': [(0, 0, S, IO), (0.4, -0.35, S, IO), (1.0, -0.2, S, IO), (1.4, 0, S, IO)],
})])

# ---------------- PORTAL ENTRANCES ----------------
# root.fwd: where their feet are, in blocks in front of the portal (negative = still behind it; the game clips
# whatever is behind the portal, so an arm or a head can poke through on its own). root.lift / pitch (tip forward) /
# spin (turn, radians) / sy (squash). ev: things that happen on cue (shots, the portal snapping shut, a tentacle...).
def k(*pts, i=S, e=IO):
    return [(p[0], p[1], p[2] if len(p) > 2 else i, p[3] if len(p) > 3 else e) for p in pts]
def walk(leg, t0, t1, step=0.25, amp=0.5, phase=0):
    pts, t, n = [(t0, 0)], t0 + step / 2, phase
    while t < t1: pts.append((t, amp if n % 2 == 0 else -amp)); t += step; n += 1
    pts.append((t1, 0)); return k(*pts)
PI, TAU = 3.14159, 6.28318

# Rick strolls out like he owns the place, mid-swig.
M.update([move('in_stroll', 2.1, [], {
    'root.fwd': k((0, -0.9), (0.25, -0.9), (1.25, 1.4), (2.1, 1.4)),
    'root.lift': k((0, 0), (0.3, 0), (0.55, 0.1), (0.85, 0), (2.1, 0)),
    'root.pitch': k((0, 0.3), (0.3, 0.3), (0.7, -0.08), (1.0, 0), (2.1, 0)),
    'legL.x': walk('L', 0.3, 1.25, 0.3, 0.45), 'legR.x': walk('R', 0.3, 1.25, 0.3, 0.45, 1),
    'armL.x': k((0, 0), (1.15, 0), (1.45, -2.5, B, O), (1.8, -2.55), (2.1, 0)),
    'armL.z': k((0, 0), (1.15, 0), (1.45, 0.6), (1.8, 0.6), (2.1, 0)),
    'head.x': k((0, 0), (1.2, 0), (1.5, -0.45), (1.8, -0.5), (1.95, 0.1, B, O), (2.1, 0)),
}, ev=[[1.95, 'burp']])])
# An arm comes through first and gropes around (Rick: thumbs up), goes back in... then the rest of them follows.
M.update([move('in_arm', 3.0, [], {
    'root.fwd': k((0, -0.85), (1.9, -0.85), (2.6, 1.2), (3.0, 1.2)),
    'root.pitch': k((0, 0), (0.5, 0.2), (1.55, 0.2), (1.85, 0), (2.15, 0.15), (2.6, 0), (3.0, 0)),
    'armR.x': k((0, 0), (0.4, -1.6, B, O), (1.45, -1.55), (1.75, 0), (3.0, 0)),
    'armR.z': k((0, 0), (0.45, 0), (0.62, 0.5), (0.8, -0.35), (0.98, 0.5), (1.16, -0.35), (1.34, 0.1), (1.45, 0), (3.0, 0)),
    'armR.y': k((0, 0), (1.15, 0), (1.25, 1.4, B, O), (1.45, 1.4), (1.6, 0), (3.0, 0)),
    'legL.x': walk('L', 1.95, 2.6, 0.3, 0.45), 'legR.x': walk('R', 1.95, 2.6, 0.3, 0.45, 1),
    'head.x': k((0, 0), (2.55, 0), (2.75, 0.15), (3.0, 0)),
})])
# Morty sticks just his head out first, looks left, looks right... ducks back in, then tiptoes out.
M.update([move('in_peek', 3.2, [], {
    'root.fwd': k((0, -0.5), (1.85, -0.5), (2.75, 1.0), (3.2, 1.0)),
    'root.pitch': k((0, 0), (0.45, 0.8, B, O), (1.45, 0.8), (1.65, -0.05), (1.9, 0), (3.2, 0)),
    'head.x': k((0, 0), (0.45, -0.65), (1.45, -0.65), (1.65, 0), (3.2, 0)),
    'head.y': k((0, 0), (0.55, 0), (0.75, 0.75), (1.0, 0.75), (1.2, -0.75), (1.4, -0.75), (1.55, 0), (3.2, 0)),
    'armL.x': k((0, 0), (1.9, 0), (2.1, -0.9), (2.75, -0.9), (3.2, 0)), 'armR.x': k((0, 0), (1.9, 0), (2.1, -0.9), (2.75, -0.9), (3.2, 0)),
    'legL.x': walk('L', 1.95, 2.75, 0.22, 0.3), 'legR.x': walk('R', 1.95, 2.75, 0.22, 0.3, 1),
})])
# Morty gets SHOT out of it face first, skids along the ground, lies there kicking, peels himself up.
M.update([move('in_faceplant', 2.7, [], {
    'root.fwd': k((0, -1.0), (0.12, -1.0), (0.5, 1.8, Q, O), (0.85, 2.6, Q, O), (2.7, 2.6)),
    'root.lift': k((0, 0.3), (0.12, 0.3), (0.3, 0.55), (0.52, 0.12, Q, I), (1.65, 0.12), (2.05, 0), (2.7, 0)),
    'root.pitch': k((0, 1.2), (0.12, 1.2), (0.5, 1.5), (1.6, 1.5), (2.05, 0, B, O), (2.7, 0)),
    'legL.x': k((0, 0), (0.9, 0), (1.02, 0.6), (1.14, -0.2), (1.26, 0.6), (1.38, -0.2), (1.5, 0), (2.7, 0)),
    'legR.x': k((0, 0), (0.9, 0), (1.02, -0.2), (1.14, 0.6), (1.26, -0.2), (1.38, 0.6), (1.5, 0), (2.7, 0)),
    'armL.x': k((0, 0), (0.2, -2.8), (0.5, -2.8), (0.7, -2.2), (1.6, -2.2), (1.9, -0.6), (2.2, 0), (2.7, 0)),
    'armR.x': k((0, 0), (0.2, -2.8), (0.5, -2.8), (0.7, -2.2), (1.6, -2.2), (1.9, -0.6), (2.2, 0), (2.7, 0)),
    'head.y': k((0, 0), (2.05, 0), (2.2, 0.45), (2.35, -0.45), (2.5, 0.3), (2.7, 0)),
}, ev=[[0.52, 'thud']])])
# Rick backs out of it, shooting at something on the other side. The portal snaps shut on a tentacle.
# He turns round, takes a swig, burps.
M.update([move('in_backout', 2.9, [0.35, 0.7, 1.05], {
    'root.spin': k((0, PI), (1.6, PI), (2.0, 0, B, O), (2.9, 0)),
    'root.fwd': k((0, -0.7), (1.3, 1.6), (2.9, 1.6)),
    'legL.x': walk('L', 0.05, 1.3, 0.3, 0.4), 'legR.x': walk('R', 0.05, 1.3, 0.3, 0.4, 1),
    'armR.x': k((0, -1.6), (0.35, -1.6), (0.42, -2.15, Q, O), (0.7, -1.6), (0.77, -2.15, Q, O), (1.05, -1.6), (1.12, -2.15, Q, O), (1.45, -1.6), (1.8, 0), (2.9, 0)),
    'body.x': k((0, 0), (0.35, 0), (0.42, -0.12), (0.7, 0), (0.77, -0.12), (1.05, 0), (1.12, -0.12), (1.4, 0), (2.9, 0)),
    'armL.x': k((0, 0), (2.05, 0), (2.3, -2.5, B, O), (2.6, -2.55), (2.9, 0)), 'armL.z': k((0, 0), (2.05, 0), (2.3, 0.6), (2.6, 0.6), (2.9, 0)),
    'head.x': k((0, 0), (2.2, 0), (2.4, -0.45), (2.62, 0.12, B, O), (2.9, 0)),
}, ev=[[0.35, 'shot'], [0.7, 'shot'], [1.0, 'tentacle'], [1.05, 'shot'], [1.35, 'close'], [2.62, 'burp']])])
# Morty sprints out screaming, looking back over his shoulder; the portal slams shut behind him; he skids and pants.
M.update([move('in_run', 2.5, [], {
    'root.fwd': k((0, -1.0), (0.9, 3.0, 'LINEAR', None), (1.45, 4.0, Q, O), (2.5, 4.0)),
    'root.pitch': k((0, 0.28), (0.88, 0.28), (1.0, -0.38), (1.45, -0.1), (1.75, 0), (2.5, 0)),
    'legL.x': walk('L', 0, 0.9, 0.13, 0.85) [:-1] + k((0.95, -0.55), (1.45, -0.5), (1.7, 0), (2.5, 0)),
    'legR.x': walk('R', 0, 0.9, 0.13, 0.85, 1) [:-1] + k((0.95, 0.35), (1.45, 0.3), (1.7, 0), (2.5, 0)),
    'armL.x': k((0, -2.6), (0.13, -1.5), (0.26, -2.6), (0.39, -1.5), (0.52, -2.6), (0.65, -1.5), (0.78, -2.6), (1.0, -1.6), (1.6, -0.4), (2.5, 0)),
    'armR.x': k((0, -1.5), (0.13, -2.6), (0.26, -1.5), (0.39, -2.6), (0.52, -1.5), (0.65, -2.6), (0.78, -1.5), (1.0, -1.6), (1.6, -0.4), (2.5, 0)),
    'head.y': k((0, 0), (0.2, 1.25), (0.65, 1.25), (0.9, 0), (2.5, 0)),
    'body.x': k((0, 0), (1.55, 0), (1.7, 0.28), (1.9, 0.1), (2.1, 0.28), (2.3, 0.1), (2.5, 0)),
}, ev=[[0.72, 'close'], [0.75, 'goo']])])
# A clumsy cartwheel out of it, a squashy landing, then a dizzy wobble.
M.update([move('in_tumble', 2.3, [], {
    'root.fwd': k((0, -0.8), (0.15, -0.8), (0.75, 2.0, Q, O), (2.3, 2.0)),
    'root.lift': k((0, 0.4), (0.15, 0.4), (0.45, 0.95), (0.75, 0.02, Q, I), (2.3, 0)),
    'root.pitch': k((0, 0), (0.15, 0.3), (0.75, TAU, 'LINEAR', None), (2.3, TAU)),
    'root.sy': k((0, 1), (0.72, 1), (0.82, 0.74, Q, O), (1.0, 1.08), (1.15, 1), (2.3, 1)),
    'head.z': k((0, 0), (0.95, 0), (1.2, 0.32), (1.45, -0.32), (1.7, 0.3), (1.95, -0.22), (2.3, 0)),
    'body.z': k((0, 0), (0.95, 0), (1.25, 0.15), (1.55, -0.15), (1.85, 0.12), (2.3, 0)),
    'armL.z': k((0, 0), (0.8, 0), (1.0, 1.15), (1.9, 1.0), (2.3, 0)), 'armR.z': k((0, 0), (0.8, 0), (1.0, -1.15), (1.9, -1.0), (2.3, 0)),
}, ev=[[0.78, 'thud']])])
# A portal opens in the sky. Rick drops through and lands like a superhero, one knee down, then stands up cool.
M.update([move('in_drop', 2.2, [], {
    'root.lift': k((0, 3.8), (0.15, 3.8), (0.58, 0, Q, I), (0.62, -0.32, Q, O), (1.45, -0.32), (1.85, 0), (2.2, 0)),
    'legL.x': k((0, 0), (0.2, -0.3), (0.58, -0.3), (0.64, -1.25), (1.45, -1.2), (1.85, 0), (2.2, 0)),
    'legR.x': k((0, 0), (0.2, 0.3), (0.58, 0.3), (0.64, 0.95), (1.45, 0.9), (1.85, 0), (2.2, 0)),
    'body.x': k((0, 0), (0.58, 0), (0.64, 0.5), (1.45, 0.45), (1.85, 0), (2.2, 0)),
    'armR.x': k((0, -2.9), (0.5, -2.9), (0.64, -0.5), (1.45, -0.45), (1.85, 0), (2.2, 0)),
    'armL.x': k((0, -2.9), (0.5, -2.9), (0.64, 0.4), (1.45, 0.4), (1.85, 0), (2.2, 0)),
    'head.x': k((0, 0), (0.64, 0.35), (1.0, 0.35), (1.3, -0.3), (1.6, -0.2), (2.2, 0)),
}, ev=[[0.6, 'thud']], portal='sky')])
# Morty drops out of a sky portal face first, splats flat, then peels himself off the ground.
M.update([move('in_splat', 2.5, [], {
    'root.lift': k((0, 3.8), (0.15, 3.8), (0.6, 0.12, Q, I), (1.7, 0.12), (2.1, 0), (2.5, 0)),
    'root.pitch': k((0, 0.3), (0.15, 0.3), (0.6, 1.55), (1.6, 1.55), (2.1, 0, B, O), (2.5, 0)),
    'root.sy': k((0, 1), (0.58, 1), (0.66, 0.6, Q, O), (0.9, 1.05), (1.05, 1), (2.5, 1)),
    'armL.x': k((0, -2.8), (0.55, -2.9), (0.7, -2.6), (1.6, -2.5), (2.0, -0.4), (2.5, 0)), 'armL.z': k((0, 0.6), (0.55, 0.6), (0.7, 0.9), (1.6, 0.9), (2.0, 0), (2.5, 0)),
    'armR.x': k((0, -2.8), (0.55, -2.9), (0.7, -2.6), (1.6, -2.5), (2.0, -0.4), (2.5, 0)), 'armR.z': k((0, -0.6), (0.55, -0.6), (0.7, -0.9), (1.6, -0.9), (2.0, 0), (2.5, 0)),
    'legL.x': k((0, 0.4), (0.3, -0.4), (0.6, 0.3), (1.6, 0.3), (2.0, 0), (2.5, 0)), 'legR.x': k((0, -0.4), (0.3, 0.4), (0.6, -0.1), (1.6, -0.1), (2.0, 0), (2.5, 0)),
    'head.y': k((0, 0), (2.1, 0), (2.22, 0.4), (2.36, -0.4), (2.5, 0)),
}, ev=[[0.62, 'thud']], portal='sky')])

out = {'fps': FPS, 'moves': M}
scn.frame_end = 1 + int(3.2 * FPS)
json.dump(out, open(OUT_JSON, 'w'), separators=(',', ':'))
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print('wrote', OUT_JSON, {k: (v['dur'], len(v['ch'])) for k, v in M.items()})
