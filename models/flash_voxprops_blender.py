# Blockhaven, Central City (the Flash world): street furniture and building details as voxel models, made in Blender
# for js/flash.js. Original designs, built from voxels one sixteenth of a block across, so each one matches the
# 16-pixel block textures around it.
#
# Pipeline (each step in Blender):
#  1. Voxels are laid down with a small box language (V = solid, E = light, G = glass), one grid per prop.
#  2. Only faces that touch air are kept. They are merged into rectangles of one colour (greedy meshing), capped at
#     8x8 voxels so the baked shading below still has enough vertices to vary across a face.
#  3. Each free-standing prop is put in a little scene with a ground plane.
#     Cycles bakes ambient occlusion straight into a colour attribute. The pole darkens where it meets the pavement,
#     the inside of the bus shelter is shaded, the fire escape is dark under its landing.
#  4. Base colour x baked AO (lights keep their full colour), plus a faint per-face tint so flat colours read as
#     painted metal, wood and plastic. Written as triangles: position, normal, colour, one part per kind.
# Coordinates: GAME units (blocks; +Y up), the prop's foot at (0, 0, 0). The side that faces the street is +Z.
# Run: blender -b -P flash_voxprops_blender.py -- <out.json> <out.blend>
import bpy, bmesh, json, math, sys

out_json, out_blend = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = 16.0  # voxels per block

PROPS = {}   # name -> {'vox': {(x,y,z): mat}, 'wall': z of a wall behind it or None}
MATS = []    # (rgb, kind) kind: 0 solid, 1 light, 2 glass
MID = {}
CUR = None
def mat(rgb, kind=0):
    k = (tuple(round(c, 3) for c in rgb), kind)
    if k not in MID: MID[k] = len(MATS); MATS.append(k)
    return MID[k]
def prop(name, wall=None):
    global CUR; CUR = {'vox': {}, 'wall': wall}; PROPS[name] = CUR
def box(x0, y0, z0, x1, y1, z1, rgb, kind=0):
    m = mat(rgb, kind)
    for x in range(min(x0, x1), max(x0, x1)):
        for y in range(min(y0, y1), max(y0, y1)):
            for z in range(min(z0, z1), max(z0, z1)): CUR['vox'][(x, y, z)] = m
def V(*a): box(*a)
def E(x0, y0, z0, x1, y1, z1, rgb): box(x0, y0, z0, x1, y1, z1, rgb, 1)
def Gl(x0, y0, z0, x1, y1, z1, rgb=(0.55, 0.72, 0.8)): box(x0, y0, z0, x1, y1, z1, rgb, 2)
def cut(x0, y0, z0, x1, y1, z1):
    for x in range(x0, x1):
        for y in range(y0, y1):
            for z in range(z0, z1): CUR['vox'].pop((x, y, z), None)
def disc(cx, cz, r, y0, y1, rgb, kind=0, hollow=0):
    m = mat(rgb, kind)
    for x in range(int(cx - r - 1), int(cx + r + 2)):
        for z in range(int(cz - r - 1), int(cz + r + 2)):
            d = math.hypot(x + 0.5 - cx, z + 0.5 - cz)
            if d <= r and d > hollow:
                for y in range(y0, y1): CUR['vox'][(x, y, z)] = m
def line(a, b, w, rgb, kind=0):  # a thick voxel line from a to b (voxel coords), w voxels across
    n = int(max(abs(b[i] - a[i]) for i in range(3))) + 1
    for i in range(n + 1):
        t = i / n; p = [a[k] + (b[k] - a[k]) * t for k in range(3)]
        x, y, z = (int(math.floor(p[0])), int(math.floor(p[1])), int(math.floor(p[2])))
        box(x, y, z, x + w, y + w, z + w, rgb, kind)

# ---------------------------------------------------------------- palette
IRON = (0.10, 0.12, 0.11); IRON2 = (0.17, 0.19, 0.18); STEEL = (0.52, 0.55, 0.58); STEEL2 = (0.40, 0.43, 0.46)
GALV = (0.62, 0.64, 0.64); CONC = (0.60, 0.59, 0.56); BLACK = (0.06, 0.06, 0.07); RUST = (0.35, 0.17, 0.10)
RED = (0.72, 0.09, 0.07); RED2 = (0.55, 0.06, 0.05); YEL = (0.95, 0.74, 0.12); WHITE = (0.92, 0.92, 0.9)
GREEN = (0.10, 0.33, 0.19); GREEN2 = (0.07, 0.25, 0.14); BLUE = (0.10, 0.25, 0.55); WOOD = (0.48, 0.32, 0.18)
WOOD2 = (0.40, 0.26, 0.14); TANK = (0.42, 0.29, 0.18); SIGN = (0.05, 0.42, 0.22)
WARM = (1.0, 0.86, 0.55); LAMPLIT = (1.0, 0.93, 0.72); RLIT = (1.0, 0.16, 0.1); GLIT = (0.25, 1.0, 0.55); ORLIT = (1.0, 0.55, 0.12)

# ---------------------------------------------------------------- 1. Street light (downtown)
# A steel pole on a cast base, an arm that bends out over the road, a cobra head with its lens underneath,
# and a Central City banner (red, with a white bolt) hung off the pole facing the sidewalk.
prop('lamp')
V(-4, 0, -4, 4, 3, 4, IRON2); V(-3, 3, -3, 3, 10, 3, IRON); V(-4, 10, -4, 4, 12, 4, IRON2)  # base and its collar
V(-1, 12, -1, 2, 86, 2, STEEL2); V(-2, 40, -2, 3, 42, 3, STEEL)                       # pole, a band
# the arm: up from the pole top, then a curve out toward +z (the road)
for i, (z, y) in enumerate([(1, 86), (3, 87), (5, 88), (7, 89), (10, 90), (13, 90), (16, 90), (19, 90), (22, 90), (25, 90)]):
    V(-1, y, z, 1, y + 2, z + 3, STEEL2)
V(-1, 84, 2, 1, 86, 4, STEEL2); V(-1, 85, 3, 1, 87, 6, STEEL2)                         # the bracket under the bend
V(-3, 87, 24, 3, 92, 38, STEEL); V(-2, 92, 26, 2, 93, 35, STEEL2)                       # cobra head
V(-3, 86, 25, 3, 87, 37, STEEL2); E(-2, 85, 26, 2, 86, 36, LAMPLIT)                     # lens, lit
# the banner: two arms off the pole toward +x, a red cloth with a white bolt
V(2, 74, 0, 12, 75, 1, IRON); V(2, 48, 0, 12, 49, 1, IRON)
V(3, 49, 0, 11, 74, 1, RED); V(3, 47, 0, 4, 49, 1, RED); V(10, 47, 0, 11, 49, 1, RED)
for (x, y) in [(8, 70), (8, 69), (7, 68), (7, 67), (6, 66), (6, 65), (5, 64), (6, 64), (7, 64), (8, 64), (8, 63), (7, 62), (7, 61), (6, 60), (6, 59), (5, 58), (5, 57)]:
    V(x, y, -1, x + 1, y + 1, 2, WHITE)
V(3, 52, -1, 11, 53, 2, YEL)

# ---------------------------------------------------------------- 2. Suburb lamp: a plain wooden pole and a small hood
prop('lamp_sub')
V(-2, 0, -2, 2, 88, 2, WOOD2); V(-1, 76, 1, 1, 78, 14, STEEL2)
V(-2, 74, 10, 2, 78, 18, STEEL); E(-2, 73, 11, 2, 74, 17, WARM)
V(-3, 60, -3, 3, 61, 3, WOOD)

# ---------------------------------------------------------------- 3. Park and plaza lamp: an iron post with a glass lantern
prop('lamp_park')
V(-4, 0, -4, 4, 2, 4, IRON); V(-3, 2, -3, 3, 8, 3, IRON2); V(-2, 8, -2, 2, 10, 2, IRON)
V(-1, 10, -1, 1, 60, 1, IRON); V(-2, 30, -2, 2, 32, 2, IRON2); V(-2, 58, -2, 2, 61, 2, IRON2)
V(-4, 61, -4, 4, 62, 4, IRON)
for (x, z) in [(-4, -4), (3, -4), (-4, 3), (3, 3)]: V(x, 62, z, x + 1, 72, z + 1, IRON)
Gl(-3, 62, -4, 3, 72, -3, (0.95, 0.85, 0.6)); Gl(-3, 62, 3, 3, 72, 4, (0.95, 0.85, 0.6))
Gl(-4, 62, -3, -3, 72, 3, (0.95, 0.85, 0.6)); Gl(3, 62, -3, 4, 72, 3, (0.95, 0.85, 0.6))
E(-2, 63, -2, 2, 70, 2, WARM)
V(-5, 72, -5, 5, 73, 5, IRON); V(-4, 73, -4, 4, 74, 4, IRON); V(-3, 74, -3, 3, 75, 3, IRON); V(-1, 75, -1, 1, 78, 1, IRON)

# ---------------------------------------------------------------- 4. Traffic signal on a mast arm
# Pole at the corner, the arm out over the road (+z), two signal heads facing the oncoming lane (-x),
# a green street-name sign on the arm, a walk signal and a push button on the pole.
prop('signal')
V(-4, 0, -4, 4, 3, 4, CONC); V(-2, 3, -2, 2, 96, 2, STEEL2); V(-3, 3, -3, 3, 6, 3, STEEL)
V(-1, 88, 2, 1, 91, 62, STEEL2); line((0, 72, 2), (0, 88, 20), 1, STEEL2)               # arm and its tie rod
for zc in (30, 54):
    V(-1, 70, zc - 3, 2, 88, zc + 3, (0.12, 0.12, 0.10))                                 # the head (black)
    V(-2, 71, zc - 4, -1, 87, zc + 4, (0.16, 0.16, 0.14))                                 # back plate edge
    for k, (yc, col, lit) in enumerate([(83, RLIT, False), (78, (1.0, 0.7, 0.1), False), (73, GLIT, True)]):
        if lit: E(-2, yc - 2, zc - 2, -1, yc + 2, zc + 2, col)
        else: V(-2, yc - 2, zc - 2, -1, yc + 2, zc + 2, tuple(c * 0.35 for c in col))
        V(-4, yc + 2, zc - 3, -1, yc + 3, zc + 3, BLACK)                                    # visor
V(-1, 92, 8, 1, 99, 26, WHITE); V(-1, 93, 9, 1, 98, 25, SIGN)                              # street sign
for z in range(11, 24, 3): V(-2, 95, z, 2, 96, z + 1, WHITE)                               # the letters, as dashes
V(-6, 52, -2, -2, 60, 2, (0.12, 0.12, 0.10)); E(-7, 53, -1, -6, 59, 1, ORLIT)              # walk signal
V(-4, 30, -1, -2, 34, 1, YEL); V(-5, 31, 0, -4, 33, 1, BLACK)                              # push button

# ---------------------------------------------------------------- 5. Fire hydrant
prop('hydrant')
V(-4, 0, -4, 4, 1, 4, RED2); V(-3, 1, -3, 3, 10, 3, RED); V(-4, 10, -4, 4, 12, 4, RED2)
V(-3, 12, -3, 3, 13, 3, RED); V(-2, 13, -2, 2, 15, 2, YEL); V(-1, 15, -1, 1, 16, 1, GALV)
V(-5, 5, -1, -3, 8, 1, GALV); V(3, 5, -1, 5, 8, 1, GALV); V(-1, 4, 3, 1, 8, 5, GALV); V(-2, 5, 4, 2, 7, 5, GALV)
V(-4, 2, -4, -3, 3, -3, YEL)

# ---------------------------------------------------------------- 6. Litter bin: slatted green steel with a domed lid
prop('bin')
for y in range(0, 15):
    rgb = GREEN2 if y in (1, 7, 13) else GREEN
    disc(0, 0, 5.2, y, y + 1, rgb)
disc(0, 0, 4.2, 15, 16, IRON2); disc(0, 0, 3, 16, 17, IRON2); V(-1, 17, -1, 1, 18, 1, IRON2)
cut(-2, 11, 3, 2, 14, 6)                                                                    # the mouth on the street side
disc(0, 0, 4.4, 14, 15, BLACK)
V(-2, 4, 4, 2, 8, 6, (0.85, 0.85, 0.8))                                                     # a little city sticker

# ---------------------------------------------------------------- 7. Newspaper box (Picture News blue)
def newsbox(name, body, label):
    prop(name)
    for (x, z) in [(-5, -4), (4, -4), (-5, 3), (4, 3)]: V(x, 0, z, x + 1, 4, z + 1, IRON)
    V(-6, 4, -5, 6, 18, 5, body); V(-6, 18, -5, 6, 19, 5, tuple(c * 0.8 for c in body))
    V(-5, 6, 5, 5, 16, 6, IRON2); Gl(-4, 8, 5, 4, 15, 6, (0.75, 0.8, 0.82))
    V(-3, 9, 4, 3, 14, 5, (0.9, 0.9, 0.86)); V(-3, 12, 4, 3, 14, 5, BLACK)                  # the paper behind the glass
    V(-4, 16, 5, 4, 18, 6, label)                                                           # name band
    V(-2, 19, -2, 2, 22, 2, STEEL); V(-1, 21, 2, 1, 22, 3, BLACK)                            # coin box
newsbox('newsbox', BLUE, WHITE); newsbox('newsbox_red', RED, YEL)

# ---------------------------------------------------------------- 8. Mailbox (suburbs)
prop('mailbox')
V(-1, 0, -1, 2, 16, 2, WOOD2); V(-2, 14, -4, 3, 15, 6, WOOD)
V(-3, 15, -6, 4, 20, 7, (0.22, 0.24, 0.27)); V(-2, 20, -6, 3, 21, 7, (0.22, 0.24, 0.27))
V(-3, 15, 7, 4, 20, 8, (0.18, 0.2, 0.22)); V(4, 16, 0, 5, 22, 1, RED); V(4, 21, 1, 5, 23, 4, RED)

# ---------------------------------------------------------------- 9. Park bench: iron ends, wooden slats
prop('bench')
for x in (-11, 10):
    V(x, 0, -4, x + 1, 7, -3, IRON); V(x, 0, 3, x + 1, 6, 4, IRON); V(x, 6, -4, x + 1, 7, 4, IRON)
    V(x, 7, -4, x + 1, 15, -3, IRON); V(x, 10, -3, x + 1, 11, 4, IRON)                     # back post and armrest
for k, z in enumerate((-3, -1, 1)): V(-12, 7, z, 12, 8, z + 2 - 0, WOOD if k % 2 else WOOD2)
for k, y in enumerate((9, 11, 13)): V(-12, y, -4, 12, y + 1, -3, WOOD if k % 2 else WOOD2)

# ---------------------------------------------------------------- 10. Parking meter
prop('meter')
V(-1, 0, -1, 1, 15, 1, STEEL2); V(-3, 15, -2, 3, 21, 2, (0.25, 0.27, 0.3)); V(-2, 21, -2, 2, 22, 2, STEEL)
V(-2, 17, 2, 2, 20, 3, (0.7, 0.85, 0.75)); V(-1, 16, 2, 1, 17, 3, BLACK)

# ---------------------------------------------------------------- 11. Dumpster (two blocks long)
prop('dumpster')
for (x, z) in [(-14, -7), (12, -7), (-14, 5), (12, 5)]: V(x, 0, z, x + 2, 2, z + 2, BLACK)
V(-15, 2, -8, 15, 17, 8, (0.12, 0.36, 0.22)); V(-16, 14, -9, 16, 15, 9, (0.09, 0.28, 0.17))
V(-16, 5, -9, 16, 6, 9, (0.09, 0.28, 0.17))
V(-15, 17, -8, 0, 18, 8, BLACK); V(0, 17, -8, 15, 19, 8, (0.09, 0.09, 0.1))                 # lids, one propped open a crack
V(-17, 9, -3, -15, 13, 3, (0.09, 0.28, 0.17)); V(15, 9, -3, 17, 13, 3, (0.09, 0.28, 0.17))   # side pockets
V(-6, 8, 8, 6, 12, 9, WHITE); V(-5, 9, 8, 5, 11, 9, (0.12, 0.36, 0.22))                     # stencil plate

# ---------------------------------------------------------------- 12. Bus shelter (four blocks long, the open side to +z)
prop('shelter')
for x in (-31, 30):
    for z in (-11, 9): V(x, 0, z, x + 1, 46, z + 1, STEEL2)
V(-33, 46, -13, 33, 48, 13, STEEL); V(-32, 48, -12, 32, 49, 11, STEEL2)                     # roof
V(-30, 0, -11, 30, 2, -10, STEEL2); V(-30, 44, -11, 30, 46, -10, STEEL2)                    # back rails
Gl(-30, 2, -11, 30, 44, -10, (0.6, 0.78, 0.82))                                              # back glass
Gl(-31, 2, -10, -30, 44, 9, (0.6, 0.78, 0.82))
V(20, 2, -11, 30, 44, -9, (0.2, 0.22, 0.25)); E(21, 6, -9, 29, 40, -8, (0.88, 0.92, 1.0))      # lit ad panel
E(22, 26, -8, 28, 36, -7, (0.95, 0.75, 0.2)); E(22, 12, -8, 28, 22, -7, (0.75, 0.15, 0.1))
V(-24, 7, -9, 14, 8, -4, STEEL); for_x = [V(x, 0, -8, x + 1, 7, -6, STEEL2) for x in (-23, -5, 13)]
V(-20, 49, 11, 20, 52, 12, (0.08, 0.2, 0.42)); E(-18, 50, 12, -6, 51, 13, WHITE)              # route sign on the roof edge

# ---------------------------------------------------------------- 13. Fire escape: one floor (four blocks wide)
# Hangs on a wall at z = 0 (its back), sticking out 1 block toward +z. A grated landing, railings, and a steel stair
# down to the landing below (one storey = 4 blocks = 64 voxels). Brackets slope back to the wall under the landing.
FE = (0.16, 0.15, 0.14); FE2 = (0.24, 0.21, 0.19)
prop('fireesc', wall=0)
for x in range(-32, 32):
    for z in range(0, 15): box(x, 0, z, x + 1, 1, z + 1, FE if z % 3 == 0 else FE2)
V(-32, -2, 14, 32, 1, 15, FE); V(-32, -2, 0, -31, 1, 15, FE); V(31, -2, 0, 32, 1, 15, FE)    # the frame
V(-32, 15, 14, 32, 16, 15, FE); V(-32, 8, 14, 32, 9, 15, FE)                                 # top and mid rail
V(-32, 15, 0, -31, 16, 15, FE); V(31, 15, 0, 32, 16, 15, FE)
for x in range(-32, 32, 4): V(x, 1, 14, x + 1, 15, 15, FE)
for z in range(0, 15, 4): V(-32, 1, z, -31, 15, z + 1, FE); V(31, 1, z, 32, 15, z + 1, FE)
for x in (-24, 0, 24): line((x, -2, 14), (x, -14, 1), 1, FE)                                   # brackets
cut(10, 0, 2, 26, 1, 9)                                                                        # the hatch the stair goes down through
for i in range(13):                                                                            # stair, top at x=26 down to x=-26
    x = 24 - i * 4; y = -5 - i * 5
    V(x - 4, y, 2, x, y + 1, 9, FE2)
line((26, 0, 2), (-26, -64, 2), 1, FE); line((26, 0, 8), (-26, -64, 8), 1, FE)                   # stringers
line((26, 9, 9), (-26, -55, 9), 1, FE)                                                         # handrail
# ---- and the drop ladder that hangs below the lowest landing
prop('fireladder', wall=0)
V(-32, 0, 14, 32, 1, 15, FE)
for x in (-28, -22): V(x, -40, 11, x + 1, 1, 12, FE)
for y in range(-38, 0, 4): V(-28, y, 11, -21, y + 1, 12, FE2)

# ---------------------------------------------------------------- 14. Rooftop water tower
prop('watertower')
for (x, z) in [(-18, -18), (16, -18), (-18, 16), (16, 16)]: V(x, 0, z, x + 2, 34, z + 2, STEEL2)
line((-17, 2, -17), (17, 30, -17), 1, STEEL2); line((17, 2, 17), (-17, 30, 17), 1, STEEL2)
line((-17, 2, 17), (-17, 30, -17), 1, STEEL2); line((17, 2, -17), (17, 30, 17), 1, STEEL2)
V(-20, 32, -20, 20, 34, 20, WOOD2)                                                              # the deck
for y in range(34, 72):
    hoop = y % 12 == 2
    for x in range(-19, 19):
        for z in range(-19, 19):
            d = math.hypot(x + 0.5, z + 0.5)
            if d <= 18.5:
                a = math.atan2(z + 0.5, x + 0.5); stave = int((a + math.pi) / (2 * math.pi) * 16) % 2
                CUR['vox'][(x, y, z)] = mat(IRON if hoop and d > 17 else (TANK if stave else WOOD2))
for y in range(72, 86):
    r = 19.5 - (y - 72) * 1.4
    if r > 0: disc(0, 0, r, y, y + 1, (0.26, 0.24, 0.22))
V(-1, 86, -1, 1, 90, 1, IRON)
for y in range(34, 72, 3): V(18, y, -2, 20, y + 1, 2, STEEL2)                                    # ladder up its side
V(19, 34, -2, 20, 72, -1, STEEL2); V(19, 34, 1, 20, 72, 2, STEEL2)

# ---------------------------------------------------------------- 15. Rooftop AC unit with a fan on top
prop('acunit')
V(-14, 0, -9, 14, 2, 9, IRON2); V(-13, 2, -8, 13, 16, 8, (0.68, 0.68, 0.66))
for y in range(4, 15, 2): V(-13, y, 8, 13, y + 1, 9, (0.45, 0.46, 0.46)); V(-13, y, -9, 13, y + 1, -8, (0.45, 0.46, 0.46))
disc(5, 0, 6, 16, 17, (0.2, 0.2, 0.2)); V(4, 17, -5, 6, 18, 5, STEEL); V(0, 17, -1, 10, 18, 1, STEEL)
V(-11, 16, -5, -3, 18, 5, (0.55, 0.56, 0.55)); line((-12, 2, -9), (-12, 2, -20), 2, STEEL2)

# ---------------------------------------------------------------- 16. Rooftop odds and ends: a vent stack, a dish
prop('vent')
V(-3, 0, -3, 3, 2, 3, IRON2); disc(0, 0, 2.5, 2, 18, GALV); disc(0, 0, 4, 18, 19, GALV); disc(0, 0, 2.5, 20, 21, GALV)
for (x, z) in [(-3, -1), (2, -1)]: V(x, 18, z, x + 1, 20, z + 2, GALV)
prop('dish')
V(-3, 0, -3, 3, 2, 3, IRON2); V(-1, 2, -1, 1, 12, 1, STEEL2)
for y in range(0, 8):
    r = 2 + y * 0.9
    disc(0, 2 + y * 0.0, r, 10 + y, 11 + y, WHITE, hollow=r - 1.5 if y < 7 else 0)
V(-1, 12, 6, 1, 13, 14, STEEL2)

# ---------------------------------------------------------------- 17. Window air conditioner (hangs out of a window)
prop('windowac', wall=0)
V(-5, 0, 0, 5, 7, 6, (0.82, 0.82, 0.78)); V(-4, 1, 6, 4, 6, 7, (0.6, 0.6, 0.58))
for y in range(2, 6, 1): V(-3, y, 6, 3, y + 1, 7, (0.4, 0.4, 0.4) if y % 2 else (0.6, 0.6, 0.58))
line((-4, -1, 5), (-4, -6, 0), 1, STEEL2); line((4, -1, 5), (4, -6, 0), 1, STEEL2)

# ---------------------------------------------------------------- 18. Stone window sill and lintel (one window)
prop('sill', wall=0)  # its foot is 2 voxels under the window; the window is 2 blocks tall
V(-8, 0, 0, 8, 2, 2, (0.74, 0.72, 0.66)); V(-7, -1, 0, -5, 0, 1, (0.66, 0.64, 0.58)); V(5, -1, 0, 7, 0, 1, (0.66, 0.64, 0.58))
V(-8, 34, 0, 8, 37, 1, (0.74, 0.72, 0.66))

# ---------------------------------------------------------------- 19. Cornice: one block of the crown on a brick front
prop('cornice', wall=0)
V(-8, 0, 0, 8, 3, 2, (0.72, 0.7, 0.64)); V(-8, 3, 0, 8, 8, 1, (0.66, 0.64, 0.58))
for x in range(-7, 8, 3): V(x, 4, 1, x + 2, 7, 3, (0.72, 0.7, 0.64))                           # dentils
V(-8, 8, 0, 8, 10, 4, (0.78, 0.76, 0.7)); V(-8, 10, 0, 8, 12, 5, (0.72, 0.7, 0.64))
V(-6, 0, 2, -3, 8, 4, (0.7, 0.68, 0.62)); V(3, 0, 2, 6, 8, 4, (0.7, 0.68, 0.62))                # brackets

# ---------------------------------------------------------------- 20. Tree grate and guard (around a street tree)
prop('treegrate')
for x in range(-8, 8):
    for z in range(-8, 8):
        if max(abs(x + 0.5), abs(z + 0.5)) > 3: box(x, 0, z, x + 1, 1, z + 1, IRON if x % 2 else IRON2)
for (x, z) in [(-7, -7), (6, -7), (-7, 6), (6, 6)]: V(x, 1, z, x + 1, 12, z + 1, IRON)
for y in (6, 11): V(-7, y, -7, 7, y + 1, -6, IRON); V(-7, y, 6, 7, y + 1, 7, IRON); V(-7, y, -7, -6, y + 1, 7, IRON); V(6, y, -7, 7, y + 1, 7, IRON)

# ---------------------------------------------------------------- 21. Manhole cover and storm drain (flat, on the road)
prop('manhole')
disc(0, 0, 6, 0, 1, (0.2, 0.2, 0.21))
for x in range(-5, 6, 2): V(x, 1, -4, x + 1, 2, 4, (0.28, 0.28, 0.29))
prop('drain')
V(-8, 0, -3, 8, 1, 3, (0.45, 0.45, 0.44)); V(-7, 0, -2, 7, 1, 2, BLACK)
for x in range(-7, 7, 2): V(x, 0, -2, x + 1, 1, 2, IRON2)

# ---------------------------------------------------------------- 22. Awning: one block of a striped shop awning
def awning(name, col):
    prop(name, wall=0)
    for z in range(0, 16):
        y = 12 - z // 2
        for x in range(-8, 8): box(x, y, z, x + 1, y + 1, z + 1, col if (x + 8) // 4 % 2 else WHITE)
    for x in range(-8, 8):
        for y in range(1, 4): box(x, y, 15, x + 1, y + 1, 16, col if ((x + 8) // 4 % 2 and y > 1) or (x % 4 in (1, 2)) else col)
    V(-8, 13, 0, 8, 14, 1, IRON)
for n, c in [('awning_red', RED), ('awning_green', GREEN), ('awning_blue', BLUE), ('awning_orange', (0.85, 0.42, 0.1))]: awning(n, c)


# ================================================================== INTERIORS
# Furniture and equipment for the insides: the Allen and West homes, Barry's crime lab and the bullpen at the CCPD,
# the STAR Labs Cortex, med bay and suit room, and Jitters. +Z is the front (the side you sit on or look at).
# Placed by js/flashworld.js with pr(); an invisible CC_PROP block under each piece you can bump into.
FAB_BLUE = (0.20, 0.28, 0.46); FAB_BLUE2 = (0.15, 0.21, 0.36); FAB_BRN = (0.42, 0.28, 0.18); FAB_BRN2 = (0.33, 0.21, 0.13)
FAB_GRN = (0.25, 0.36, 0.24); CREAM = (0.86, 0.82, 0.72); OAK = (0.62, 0.45, 0.27); OAK2 = (0.52, 0.36, 0.21)
WALNUT = (0.32, 0.20, 0.12); LAMIN = (0.80, 0.80, 0.78); LABTOP = (0.10, 0.11, 0.12); LABWHITE = (0.88, 0.89, 0.88)
SCREEN = (0.35, 0.65, 1.0); SCREEN2 = (0.15, 0.35, 0.75); CHALK = (0.12, 0.17, 0.15); CORK = (0.66, 0.48, 0.30)
SKINC = (0.80, 0.62, 0.48); BRASS = (0.78, 0.62, 0.30); POT = (0.62, 0.32, 0.20); LEAF = (0.20, 0.45, 0.20); LEAF2 = (0.13, 0.33, 0.14)
FIRE = (1.0, 0.55, 0.15); FIRE2 = (1.0, 0.82, 0.35); STONE = (0.55, 0.52, 0.48); STONE2 = (0.45, 0.42, 0.39)
def rnd(*a):
    h = 2166136261
    for x in a: h = ((h ^ (int(x) & 0xffffffff)) * 16777619) & 0xffffffff
    return h / 4294967295.0
BOOKS = [(0.55, 0.12, 0.10), (0.12, 0.25, 0.48), (0.18, 0.40, 0.22), (0.75, 0.62, 0.30), (0.30, 0.20, 0.35), (0.85, 0.85, 0.80), (0.10, 0.10, 0.12), (0.62, 0.35, 0.15)]
def books(x0, x1, y, z0, z1, seed, hmax=11):  # a row of books on a shelf at height y, varied heights and spines
    x = x0
    while x < x1:
        w = 1 + int(rnd(x, seed) * 2.2); h = hmax - int(rnd(seed, x, 3) * 4); w = min(w, x1 - x)
        if rnd(x, seed, 9) < 0.08: x += 1; continue
        V(x, y, z0, x + w, y + h, z1, BOOKS[int(rnd(x, seed, 5) * len(BOOKS))]); x += w

# ---- the living room
def sofa(name, A, B, w):  # w: blocks wide
    prop(name); h = w * 8
    for x in (-h + 1, h - 3):
        for z in (-6, 5): V(x, 0, z, x + 2, 3, z + 2, WALNUT)                                   # legs
    V(-h, 3, -7, h, 7, 7, B)                                                                    # base
    cw = (2 * h - 8) // w
    for i in range(w): V(-h + 4 + i * cw, 7, -3, -h + 4 + (i + 1) * cw - (1 if i < w - 1 else 0), 10, 7, A)  # seat cushions, a seam between
    V(-h, 7, -8, h, 21, -3, B); V(-h + 4, 10, -3, h - 4, 20, -1, A)                             # the back and its cushions
    for x in (-h, h - 4): V(x, 7, -8, x + 4, 15, 8, B)                                          # arms
    if w > 1: V(-h + 6, 10, -1, -h + 12, 16, 1, CREAM); V(h - 12, 10, -1, h - 6, 16, 1, (0.65, 0.18, 0.15))  # throw pillows
sofa('sofa', FAB_BLUE, FAB_BLUE2, 3); sofa('sofa_brown', FAB_BRN, FAB_BRN2, 3); sofa('armchair', FAB_GRN, (0.19, 0.28, 0.18), 1)
prop('coffeetable')
V(-14, 7, -7, 14, 9, 7, OAK); V(-12, 2, -5, 12, 3, 5, OAK2)
for x in (-13, 11):
    for z in (-6, 4): V(x, 0, z, x + 2, 7, z + 2, OAK2)
V(-9, 9, -3, -4, 10, 4, (0.85, 0.2, 0.2)); V(-9, 10, -2, -4, 11, 3, (0.9, 0.9, 0.85))          # magazines
V(4, 9, -1, 7, 13, 2, WHITE); V(7, 10, 0, 8, 12, 1, WHITE); V(5, 12, 0, 6, 13, 1, (0.35, 0.2, 0.1))  # a mug of coffee
V(-1, 9, 2, 1, 10, 6, BLACK)                                                                    # the remote
prop('tv')
V(-15, 0, -6, 15, 10, 5, WALNUT); V(-14, 2, 5, -1, 8, 6, (0.38, 0.24, 0.14)); V(1, 2, 5, 14, 8, 6, (0.38, 0.24, 0.14))
V(-2, 10, -2, 2, 12, 2, BLACK); V(-1, 12, -1, 1, 15, 1, BLACK)                                  # stand
V(-14, 14, -2, 14, 31, 0, BLACK); E(-13, 15, 0, 13, 30, 1, (0.30, 0.45, 0.62))                  # the TV, on
E(-9, 19, 1, -3, 25, 1, (0.85, 0.7, 0.35)) if False else None
V(-12, 10, -2, -8, 12, 2, (0.2, 0.2, 0.22))                                                     # a games console
prop('bookcase')
V(-16, 0, -6, 16, 32, -5, WALNUT); V(-16, 0, -6, -15, 32, 6, WALNUT); V(15, 0, -6, 16, 32, 6, WALNUT); V(-16, 31, -6, 16, 32, 6, WALNUT)
for y in (0, 10, 20): V(-15, y, -5, 15, y + 1, 6, WALNUT)
books(-15, 15, 1, -5, 4, 11); books(-15, 9, 11, -5, 4, 12); books(-15, 15, 21, -5, 4, 13, 9)
V(10, 11, -3, 14, 17, 1, BRASS)                                                                 # a trophy
prop('floorlamp')
V(-4, 0, -4, 4, 1, 4, BRASS); V(-1, 1, -1, 1, 26, 1, BRASS)
V(-5, 22, -5, 5, 30, 5, CREAM); cut(-4, 22, -4, 4, 29, 4); E(-2, 23, -2, 2, 26, 2, WARM)
prop('fireplace', wall=0)                                                                        # brick-and-stone, 2 wide
V(-16, 0, 0, 16, 34, 4, STONE2); V(-18, 0, 4, 18, 2, 10, STONE)                                  # chimney breast, hearth
V(-14, 2, 0, 14, 22, 6, STONE); cut(-8, 2, 0, 8, 14, 6); V(-8, 2, 0, 8, 14, 1, (0.08, 0.07, 0.07))
V(-6, 2, 2, 6, 4, 4, WALNUT); E(-5, 4, 2, 5, 8, 4, FIRE); E(-3, 8, 2, 3, 11, 3, FIRE2)            # logs, fire
V(-18, 22, 0, 18, 24, 8, OAK)                                                                   # the mantel
V(-14, 24, 4, -8, 32, 5, BRASS); V(-13, 25, 5, -9, 31, 6, (0.75, 0.6, 0.55))                     # photos: the family
V(-4, 24, 4, 3, 30, 5, WALNUT); V(-3, 25, 5, 2, 29, 6, (0.55, 0.7, 0.85))
V(8, 24, 5, 10, 31, 7, WHITE); V(12, 24, 5, 14, 28, 7, WHITE)                                    # candles
prop('frame', wall=0)
V(-6, 0, 0, 6, 10, 1, WALNUT); V(-5, 1, 1, 5, 9, 2, (0.62, 0.74, 0.86)); V(-5, 1, 1, 5, 4, 2, (0.35, 0.55, 0.3))
V(-2, 3, 2, 0, 7, 3, (0.85, 0.35, 0.3)); V(1, 3, 2, 3, 6, 3, (0.3, 0.35, 0.7))                  # two figures in a park
prop('plant')
V(-4, 0, -4, 4, 9, 4, POT); V(-5, 8, -5, 5, 10, 5, POT); V(-3, 9, -3, 3, 10, 3, (0.3, 0.2, 0.12))
for i in range(14):
    a = i * 2.4; r = 2 + (i % 4); x, z = int(math.cos(a) * r), int(math.sin(a) * r)
    V(x - 1, 10 + i % 5 * 3, z - 1, x + 2, 16 + i % 6 * 3, z + 2, LEAF if i % 3 else LEAF2)
prop('rug')
V(-24, 0, -16, 24, 1, 16, (0.55, 0.16, 0.14))
V(-21, 0, -13, 21, 1, -11, CREAM); V(-21, 0, 11, 21, 1, 13, CREAM); V(-21, 0, -13, -19, 1, 13, CREAM); V(19, 0, -13, 21, 1, 13, CREAM)
for x in range(-14, 15, 7): V(x - 1, 0, -2, x + 2, 1, 2, (0.85, 0.65, 0.3))

# ---- the kitchen and dining room
def counter(name, top=None):
    prop(name)
    V(-8, 0, -8, 8, 2, 6, BLACK); V(-8, 2, -8, 8, 14, 7, CREAM); V(-8, 14, -8, 8, 16, 8, top or (0.35, 0.33, 0.31))
    V(-7, 3, 7, -1, 13, 8, (0.80, 0.76, 0.66)); V(1, 3, 7, 7, 13, 8, (0.80, 0.76, 0.66))
    V(-3, 9, 8, -2, 12, 9, STEEL); V(2, 9, 8, 3, 12, 9, STEEL)
    if name == 'sink':
        cut(-6, 12, -5, 6, 16, 5); V(-6, 12, -5, 6, 13, 5, STEEL); V(-1, 16, -7, 1, 22, -5, STEEL); V(-1, 20, -5, 1, 22, -1, STEEL)
    if name == 'counter_coffee':
        V(-6, 16, -6, 0, 26, 0, BLACK); V(-5, 18, 0, -1, 20, 2, BLACK); V(-4, 16, 1, -2, 19, 3, (0.25, 0.4, 0.6))   # coffee maker
        V(2, 16, -5, 7, 22, 2, (0.75, 0.55, 0.35))                                                             # bread bin
counter('counter'); counter('sink'); counter('counter_coffee')
prop('stove')
V(-8, 0, -8, 8, 16, 7, WHITE); V(-7, 2, 7, 7, 12, 8, BLACK); Gl(-5, 4, 8, 5, 10, 9, (0.3, 0.25, 0.2)); V(-6, 11, 8, 6, 12, 9, STEEL)
V(-8, 16, -8, 8, 17, 7, BLACK)
for (x, z) in [(-4, -3), (4, -3), (-4, 3), (4, 3)]: disc(x, z, 2.6, 17, 18, (0.2, 0.2, 0.2), hollow=1.2)
V(-8, 17, -8, 8, 24, -6, WHITE); V(4, 18, -1, 8, 22, 4, (0.55, 0.12, 0.1))                    # back panel, a kettle
prop('fridge')
V(-8, 0, -7, 8, 30, 8, (0.90, 0.90, 0.88)); V(-7, 21, 8, 7, 22, 9, (0.7, 0.7, 0.7))
V(5, 23, 8, 6, 28, 9, STEEL); V(5, 12, 8, 6, 19, 9, STEEL)
for (x, y, c) in [(-5, 14, (0.9, 0.3, 0.3)), (-1, 16, (0.3, 0.5, 0.9)), (-4, 9, (0.95, 0.85, 0.3)), (0, 25, (0.4, 0.75, 0.4))]: V(x, y, 8, x + 3, y + 3, 9, c)  # magnets, a drawing
prop('table')                                                                                   # dining table, 2 x 1
V(-16, 12, -8, 16, 14, 8, OAK)
for x in (-15, 13):
    for z in (-7, 5): V(x, 0, z, x + 2, 12, z + 2, OAK2)
V(-4, 14, -4, 4, 15, 4, CREAM); V(-1, 15, -1, 1, 20, 1, (0.65, 0.65, 0.7)); disc(0, 0, 2.5, 20, 22, (0.9, 0.3, 0.35))  # a vase of flowers
V(-12, 14, -2, -7, 15, 3, WHITE); V(7, 14, -2, 12, 15, 3, WHITE)                                 # plates
prop('chair')
for x in (-6, 4):
    for z in (-6, 4): V(x, 0, z, x + 2, 8, z + 2, OAK2)
V(-6, 8, -6, 6, 9, 6, OAK); V(-6, 9, -6, 6, 22, -4, OAK2); cut(-4, 12, -6, 4, 19, -4)
for x in (-3, 0, 3): V(x - 1, 12, -6, x + 1, 19, -4, OAK)
prop('stool')
disc(0, 0, 4.5, 12, 14, (0.6, 0.15, 0.12)); V(-1, 0, -1, 1, 12, 1, STEEL); disc(0, 0, 3.5, 0, 1, STEEL); disc(0, 0, 3, 5, 6, STEEL, hollow=2)

# ---- bedrooms and studies
def bed(name, quilt, quilt2):
    prop(name)                                                                                   # 1 wide, 2 long: head at -z
    V(-8, 0, -16, 8, 8, 16, WALNUT); V(-8, 8, -16, 8, 11, 16, WHITE)
    V(-8, 0, -18, 8, 22, -16, WALNUT); V(-8, 0, 16, 8, 12, 18, WALNUT)
    V(-6, 11, -14, 6, 14, -8, WHITE)                                                             # pillow
    V(-9, 9, -6, 9, 13, 17, quilt)
    for z in range(-4, 16, 5): V(-9, 12, z, 9, 13, z + 2, quilt2)
bed('bed', FAB_BLUE, FAB_BLUE2); bed('bed_kid', (0.75, 0.15, 0.12), (0.92, 0.75, 0.15))
def desk(name, top, body, office):
    prop(name)                                                                                   # 2 wide
    V(-16, 13, -8, 16, 15, 8, top); V(-15, 0, -7, -6, 13, 7, body); V(14, 0, -7, 15, 13, 7, body)
    for y in (2, 6, 10): V(-14, y, 7, -7, y + 2, 8, body); V(-11, y + 1, 8, -10, y + 2, 9, STEEL)
    if office:
        V(-2, 15, -6, 10, 16, -4, BLACK); V(1, 16, -6, 3, 21, -4, BLACK); V(-4, 20, -7, 12, 30, -5, BLACK); E(-3, 21, -5, 11, 29, -5 + 1, SCREEN2)
        V(-1, 15, -1, 9, 16, 3, (0.2, 0.2, 0.22))                                               # keyboard
        V(-14, 15, -6, -8, 21, 2, (0.82, 0.78, 0.6)); V(-14, 21, -6, -8, 22, 2, (0.9, 0.86, 0.7))  # case files
        V(11, 15, 0, 15, 17, 5, BLACK)                                                           # phone
    else:
        V(6, 15, -6, 8, 16, -4, BRASS); line((7, 16, -5), (7, 25, -2), 1, BRASS); V(4, 23, -3, 11, 27, 2, (0.15, 0.35, 0.2)); E(5, 22, -2, 10, 23, 1, WARM)  # banker's lamp
        V(-10, 15, -4, 0, 16, 4, WHITE); V(-9, 16, -3, -1, 17, 3, (0.95, 0.95, 0.9))             # papers
        V(-14, 15, -6, -11, 25, -2, BOOKS[1]); V(-11, 15, -6, -8, 23, -2, BOOKS[0])              # books
desk('desk', OAK, OAK2, False); desk('desk_office', LAMIN, (0.42, 0.44, 0.46), True)
prop('chair_desk')
disc(0, 0, 6, 0, 1, BLACK); V(-1, 1, -1, 1, 10, 1, STEEL); V(-6, 10, -6, 6, 13, 6, BLACK); V(-6, 13, -7, 6, 26, -4, BLACK)
for (x, z) in [(-6, 0), (6, 0), (0, -6), (0, 6)]: V(x - 1, 0, z - 1, x + 1, 2, z + 1, (0.2, 0.2, 0.2))
prop('filing')
V(-8, 0, -6, 8, 26, 7, (0.50, 0.53, 0.55))
for y in (2, 8, 14, 20): V(-7, y, 7, 7, y + 5, 8, (0.58, 0.61, 0.63)); V(-2, y + 3, 8, 2, y + 4, 9, STEEL2)
V(-6, 26, -4, 6, 29, 4, (0.82, 0.78, 0.6))

# ---- Barry's crime lab (the top floor of the CCPD)
prop('labbench')                                                                                 # 2 wide, black epoxy top
V(-16, 0, -8, 16, 2, 7, BLACK); V(-16, 2, -8, 16, 14, 7, LABWHITE); V(-16, 14, -8, 16, 16, 8, LABTOP)
for x in (-15, -7, 1, 9): V(x, 3, 7, x + 6, 13, 8, (0.80, 0.81, 0.80)); V(x + 2, 11, 8, x + 4, 12, 9, STEEL)
V(-16, 16, -8, 16, 30, -7, LABWHITE); V(-16, 24, -7, 16, 25, -3, LABWHITE)                       # the shelf at the back
for i, x in enumerate(range(-14, 14, 4)):                                                        # bottles on the shelf
    c = [(0.6, 0.2, 0.15), (0.2, 0.4, 0.7), (0.85, 0.75, 0.3), (0.3, 0.6, 0.35)][i % 4]
    V(x, 25, -6, x + 2, 29 + i % 2, -4, c)
prop('microscope')
V(-4, 0, -4, 4, 2, 4, BLACK); V(-1, 2, -4, 1, 14, -2, (0.88, 0.88, 0.88)); line((0, 14, -3), (0, 9, 2), 1, (0.88, 0.88, 0.88))
V(-3, 6, -2, 3, 7, 3, BLACK); V(-1, 8, 0, 1, 10, 2, STEEL); V(-1, 13, -1, 1, 18, 1, BLACK); V(-2, 18, -2, 2, 19, 2, BLACK)
V(-3, 7, 0, 3, 8, 2, Gl and (0.9, 0.9, 0.95))
prop('glassware')                                                                                # flasks and beakers in a tray
V(-10, 0, -5, 10, 1, 5, STEEL)
Gl(-9, 1, -3, -5, 8, 1); V(-8, 1, -2, -6, 4, 0, (0.15, 0.55, 0.85))                               # beaker, blue
disc(-1, -1, 3, 1, 5, (0.55, 0.72, 0.8), 2); disc(-1, -1, 1.2, 5, 11, (0.55, 0.72, 0.8), 2); disc(-1, -1, 2.4, 1, 3, (0.85, 0.25, 0.2))  # flask, red
for i, x in enumerate((4, 6, 8)):                                                               # test tubes in a rack
    Gl(x, 1, -1, x + 1, 9, 0); V(x, 1, -1, x + 1, 4 + i * 2, 0, [(0.3, 0.8, 0.3), (0.9, 0.8, 0.2), (0.7, 0.3, 0.8)][i])
V(3, 4, -2, 10, 5, 1, WALNUT)
prop('centrifuge')
V(-6, 0, -6, 6, 8, 6, LABWHITE); V(-6, 8, -6, 6, 9, 6, (0.75, 0.76, 0.78)); E(-4, 4, 6, 0, 6, 7, GLIT); V(1, 3, 6, 5, 6, 7, (0.3, 0.3, 0.32))
prop('computer')                                                                                 # a workstation on a bench: two screens
V(-12, 0, -4, 12, 1, 2, (0.2, 0.2, 0.22)); V(-1, 0, -6, 1, 6, -4, BLACK)
for x0 in (-15, 0):
    V(x0, 5, -7, x0 + 15, 16, -5, BLACK); E(x0 + 1, 6, -5, x0 + 14, 15, -4, SCREEN2)
    for y in (8, 10, 12): E(x0 + 2, y, -4, x0 + 2 + int(rnd(x0, y) * 10) + 2, y + 1, -3, (0.8, 0.95, 1.0))
V(4, 0, 2, 7, 2, 6, (0.2, 0.2, 0.22))
prop('chalkboard', wall=0)                                                                       # 3 wide, 2 tall, covered in equations
V(-24, 4, 0, 24, 30, 1, WALNUT); V(-23, 5, 1, 23, 29, 2, CHALK); V(-23, 4, 1, 23, 5, 4, WALNUT)
for row in range(7):
    y = 26 - row * 3; x = -21 + int(rnd(row) * 4)
    while x < 20:
        w = 1 + int(rnd(row, x) * 3)
        if rnd(x, row, 7) < 0.7: V(x, y, 2, x + w, y + 1 + (1 if rnd(x, row) < 0.25 else 0), 3, (0.88, 0.88, 0.84))
        x += w + (2 if rnd(row, x, 2) < 0.3 else 0)
disc(14, 9, 0, 0, 0, WHITE)
line((6, 8, 2), (20, 16, 2), 1, (0.88, 0.88, 0.84)); line((6, 8, 2), (20, 8, 2), 1, (0.88, 0.88, 0.84))   # a sketched graph
V(-18, 5, 3, -14, 6, 4, WHITE); V(-12, 5, 3, -9, 6, 4, (0.9, 0.5, 0.5))                           # chalk on the tray
prop('evidenceboard', wall=0)                                                                    # cork: photos, notes, red string
V(-20, 6, 0, 20, 30, 1, WALNUT); V(-19, 7, 1, 19, 29, 2, CORK)
pins = [(-14, 24), (-3, 25), (9, 23), (15, 15), (-12, 12), (2, 14), (10, 9)]
for i, (x, y) in enumerate(pins):
    w = 7 if i % 2 else 5; V(x - w // 2, y - 3, 2, x + w // 2 + 1, y + 3, 3, WHITE if i % 3 else (0.95, 0.9, 0.55))
    V(x - w // 2 + 1, y - 2, 3, x + w // 2, y + 2, 3 + 1, [(0.35, 0.3, 0.28), (0.5, 0.42, 0.35), (0.3, 0.35, 0.45)][i % 3]) if i % 3 else None
    V(x, y + 2, 3, x + 1, y + 3, 4, RED)
for a, b in [(0, 1), (1, 3), (0, 4), (4, 5), (5, 2), (5, 6)]:
    (x0, y0), (x1, y1) = pins[a], pins[b]; line((x0, y0 + 2, 4), (x1, y1 + 2, 4), 1, (0.8, 0.08, 0.06))
prop('watercooler')
V(-5, 0, -5, 5, 16, 5, LABWHITE); Gl(-4, 16, -4, 4, 28, 4, (0.45, 0.65, 0.9)); V(-2, 10, 5, 2, 12, 6, (0.2, 0.4, 0.8))

# ---- STAR Labs
prop('console')                                                                                  # one segment of the Cortex desk: 2 wide
V(-16, 0, -6, 16, 12, 5, (0.88, 0.9, 0.92)); V(-17, 12, -8, 17, 14, 8, (0.55, 0.58, 0.62)); E(-16, 11, 5, 16, 12, 6, (0.4, 0.75, 1.0))  # the glowing edge
for x0 in (-15, -5, 5):
    V(x0, 14, -6, x0 + 10, 15, -4, BLACK); V(x0 + 4, 15, -6, x0 + 6, 18, -5, BLACK); V(x0, 17, -7, x0 + 10, 26, -5, BLACK)
    E(x0 + 1, 18, -5, x0 + 9, 25, -4, (0.10, 0.18, 0.35))
    for k in range(3): E(x0 + 2, 19 + k * 2, -4, x0 + 3 + int(rnd(x0, k) * 6), 20 + k * 2, -3, (0.45, 0.85, 1.0))
    E(x0 + 6, 23, -4, x0 + 8, 24, -3, (1.0, 0.35, 0.2)) if x0 == 5 else None
V(-8, 14, 0, 8, 15, 4, (0.18, 0.18, 0.2)); V(10, 14, 0, 13, 15, 3, (0.18, 0.18, 0.2))
prop('medbed')                                                                                   # a hospital bed, raised at the head (-z)
V(-8, 0, -16, 8, 2, 16, STEEL2); V(-1, 2, -1, 1, 8, 1, STEEL)
for z in (-15, 13): V(-7, 0, z, -5, 2, z + 2, BLACK); V(5, 0, z, 7, 2, z + 2, BLACK)
V(-8, 8, -16, 8, 10, 16, STEEL); V(-8, 10, -8, 8, 13, 16, WHITE)
for i in range(8): V(-8, 10 + i, -16 + i, 8, 13 + i, -15 + i, WHITE)                              # the raised back
V(-6, 16, -13, 6, 19, -9, (0.95, 0.95, 0.97))                                                    # pillow
V(-9, 12, -4, -8, 17, 10, STEEL); V(8, 12, -4, 9, 17, 10, STEEL)                                  # rails
V(-8, 13, 0, 8, 14, 15, (0.55, 0.72, 0.85))                                                      # a blanket
prop('vitals')                                                                                   # a monitor on a wheeled stand
disc(0, 0, 5, 0, 1, STEEL2); V(-1, 1, -1, 1, 26, 1, STEEL)
V(-7, 26, -3, 7, 38, 2, (0.85, 0.86, 0.88)); E(-6, 27, 2, 6, 37, 3, (0.04, 0.08, 0.06))
for x, y in [(-5, 32), (-4, 32), (-3, 32), (-2, 35), (-1, 29), (0, 32), (1, 32), (2, 32), (3, 34), (4, 32), (5, 32)]: E(x, y, 3, x + 1, y + 1, 4, GLIT)
E(-5, 28, 3, -2, 29, 4, (1.0, 0.85, 0.3)); E(2, 28, 3, 5, 29, 4, (0.4, 0.8, 1.0))
prop('ivstand')
disc(0, 0, 4, 0, 1, STEEL2); V(0, 1, 0, 1, 34, 1, STEEL); V(-4, 33, 0, 5, 34, 1, STEEL)
Gl(-4, 25, -1, 0, 32, 2, (0.8, 0.88, 0.92)); line((-2, 25, 0), (-2, 12, 4), 1, (0.85, 0.85, 0.88))
prop('serverrack')
V(-8, 0, -8, 8, 32, 8, (0.08, 0.08, 0.1))
for y in range(3, 30, 3):
    V(-7, y, 8, 7, y + 2, 9, (0.16, 0.16, 0.18))
    for x in range(-6, 6, 2):
        if rnd(x, y) < 0.55: E(x, y, 9, x + 1, y + 1, 10, [GLIT, (0.4, 0.7, 1.0), ORLIT][int(rnd(y, x) * 3)])
prop('suitcase')                                                                                 # the suit in its glass case
V(-9, 0, -9, 9, 3, 9, (0.85, 0.87, 0.9)); E(-8, 3, -8, 8, 4, 8, (0.85, 0.92, 1.0)); V(-9, 44, -9, 9, 46, 9, (0.85, 0.87, 0.9))
for (x, z) in [(-9, -9), (8, -9), (-9, 8), (8, 8)]: V(x, 3, z, x + 1, 44, z + 1, (0.7, 0.72, 0.75))
Gl(-8, 4, 8, 8, 44, 9, (0.7, 0.85, 0.95)); Gl(-8, 4, -9, 8, 44, -8, (0.7, 0.85, 0.95)); Gl(-9, 4, -8, -8, 44, 8, (0.7, 0.85, 0.95)); Gl(8, 4, -8, 9, 44, 8, (0.7, 0.85, 0.95))
SUIT = (0.62, 0.05, 0.05); SUIT2 = (0.48, 0.03, 0.03); GOLD = (0.95, 0.72, 0.15)
V(-1, 4, -1, 1, 7, 1, STEEL)
V(-4, 7, -2, -1, 19, 2, SUIT2); V(1, 7, -2, 4, 19, 2, SUIT2); V(-4, 7, -2, -1, 9, 2, GOLD); V(1, 7, -2, 4, 9, 2, GOLD)   # legs, boots
V(-4, 19, -2, 4, 31, 2, SUIT); V(-4, 21, -2, 4, 22, 2, GOLD)                                     # body, belt
V(-6, 20, -2, -4, 31, 2, SUIT2); V(4, 20, -2, 6, 31, 2, SUIT2)                                   # arms
disc(0, 0, 0, 0, 0, WHITE)
V(-2, 25, 2, 2, 29, 3, WHITE); V(0, 28, 3, 1, 29, 4, GOLD); V(-1, 27, 3, 1, 28, 4, GOLD); V(-1, 26, 3, 0, 27, 4, GOLD); V(0, 25, 3, 0 + 1, 26, 4, GOLD)  # the emblem
V(-3, 31, -2, 3, 38, 2, SUIT); V(-2, 34, 2, 2, 36, 3, (0.15, 0.1, 0.1))                          # cowl, eye slits
V(-4, 34, -1, -3, 37, 1, GOLD); V(3, 34, -1, 4, 37, 1, GOLD)                                     # the lightning ears
E(-6, 44, -6, 6, 45, 6, (0.95, 0.97, 1.0))

# ---- Jitters
prop('espresso')                                                                                 # sits on the counter
V(-10, 0, -6, 10, 14, 4, STEEL); V(-10, 14, -6, 10, 15, 4, STEEL2); V(-8, 4, 4, 8, 5, 6, STEEL2)
for x in (-6, 4): V(x, 6, 4, x + 3, 9, 6, BLACK); V(x, 2, 4, x + 3, 5, 6, WHITE)
V(-9, 15, -4, -3, 18, 2, WHITE); V(3, 15, -4, 9, 18, 2, WHITE)                                   # cups warming on top
E(-1, 10, 4, 1, 12, 5, (1.0, 0.35, 0.2))
prop('pastrycase')
V(-16, 0, -6, 16, 12, 6, WALNUT); Gl(-15, 12, -5, 15, 22, 6, (0.75, 0.85, 0.9)); V(-16, 22, -6, 16, 23, 6, WALNUT)
for i, x in enumerate(range(-13, 13, 5)):
    V(x, 12, -2, x + 4, 14, 3, [(0.75, 0.5, 0.25), (0.55, 0.3, 0.15), (0.9, 0.75, 0.5), (0.8, 0.35, 0.4), (0.62, 0.42, 0.2)][i % 5])
    V(x + 1, 17, -2, x + 4, 19, 2, [(0.9, 0.7, 0.4), (0.6, 0.35, 0.2), (0.95, 0.85, 0.6)][i % 3])
V(-15, 16, -5, 15, 17, 6, (0.75, 0.85, 0.9))
prop('cafetable')
disc(0, 0, 6, 12, 13, (0.25, 0.18, 0.12)); V(-1, 0, -1, 1, 12, 1, BLACK); disc(0, 0, 4, 0, 1, BLACK)
V(-3, 13, -2, 0, 17, 1, WHITE); V(1, 13, 1, 4, 14, 3, (0.8, 0.6, 0.4))                            # a cup, a cookie
prop('menuboard', wall=0)
V(-24, 0, 0, 24, 20, 1, (0.08, 0.08, 0.08)); V(-24, 0, 1, 24, 1, 2, WALNUT); V(-24, 19, 1, 24, 20, 2, WALNUT)
for row in range(5):
    y = 15 - row * 3
    V(-21, y, 1, -21 + 6 + int(rnd(row) * 8), y + 1, 2, (0.95, 0.92, 0.85)); V(15, y, 1, 19, y + 1, 2, (0.95, 0.8, 0.4))
    V(-1, y, 1, 2 + int(rnd(row, 1) * 8), y + 1, 2, (0.95, 0.92, 0.85))
V(-8, 16, 1, 8, 18, 2, (0.95, 0.75, 0.3))

# ================================================================== build, bake, export
def build_mesh(name, P):
    vox = P['vox']
    kind = {k: MATS[m][1] for k, m in vox.items()}
    quads = []  # (verts[4] in voxel coords, normal, mat)
    for d in range(3):
        u, v = (d + 1) % 3, (d + 2) % 3
        for sgn in (1, -1):
            planes = {}
            for p, m in vox.items():
                q = list(p); q[d] += sgn
                nb = vox.get(tuple(q))
                if nb is not None:
                    a, b = MATS[m][1], MATS[nb][1]
                    if not (b == 2 and a != 2): continue          # hidden, unless it looks out through glass
                planes.setdefault(p[d], {})[(p[u], p[v])] = m
            for s, cells in planes.items():
                done = set()
                for (a, b) in sorted(cells):
                    if (a, b) in done: continue
                    m = cells[(a, b)]; cap = 64 if MATS[m][1] else 8
                    w = 1
                    while w < cap and (a + w, b) in cells and cells[(a + w, b)] == m and (a + w, b) not in done: w += 1
                    h = 1
                    while h < cap and all((a + i, b + h) in cells and cells[(a + i, b + h)] == m and (a + i, b + h) not in done for i in range(w)): h += 1
                    for i in range(w):
                        for j in range(h): done.add((a + i, b + j))
                    off = s + (1 if sgn > 0 else 0)
                    corners = []
                    for (du, dv) in [(0, 0), (w, 0), (w, h), (0, h)]:
                        c = [0, 0, 0]; c[d] = off; c[u] = a + du; c[v] = b + dv; corners.append(c)
                    if sgn < 0: corners.reverse()
                    nrm = [0, 0, 0]; nrm[d] = sgn
                    quads.append((corners, nrm, m))
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    for corners, nrm, m in quads:
        vs = [bm.verts.new((c[0] / S, -c[2] / S, c[1] / S)) for c in corners]
        f = bm.faces.new(vs); f.material_index = m
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob, quads

scene = bpy.context.scene
scene.render.engine = 'CYCLES'; scene.cycles.samples = 64; scene.cycles.device = 'CPU'
bake_mat = bpy.data.materials.new('bake'); bake_mat.use_nodes = True
world = bpy.data.worlds.new('w'); scene.world = world
world.light_settings.distance = 0.7  # AO reach in blocks: contact shading, not a dark room

def occluders(P):  # a ground plane under free-standing props; props that hang on a wall get only their own shading
    if P['wall'] is not None: return []
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.001)); return [bpy.context.object]

def hsh(*a):
    h = 2166136261
    for x in a: h = ((h ^ (int(x) & 0xffffffff)) * 16777619) & 0xffffffff
    return h / 4294967295.0

out = {}
for name, P in PROPS.items():
    ob, quads = build_mesh(name, P)
    me = ob.data; me.materials.append(bake_mat)
    ca = me.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = ca
    occ = occluders(P)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    ao = [tuple(ca.data[i].color[:3]) for i in range(len(ca.data))]
    for o in occ: bpy.data.objects.remove(o, do_unlink=True)
    # rebuild per-kind triangle lists in GAME coordinates
    parts = {}
    for poly in me.polygons:
        cs, nrm, m = quads[poly.index]
        rgb, kind = MATS[m]
        loops = list(poly.loop_indices)
        t = 0.94 + 0.12 * hsh(cs[0][0], cs[0][1], cs[0][2], nrm[0] * 3 + nrm[1] * 5 + nrm[2] * 7) if kind == 0 else 1.0
        pt = parts.setdefault(kind, {'p': [], 'n': [], 'c': []})
        vs = []
        for li in loops:
            vi = me.loops[li].vertex_index; co = me.vertices[vi].co
            a = ao[li][0]
            k = 1.0 if kind == 1 else (0.32 + 0.68 * a)
            vs.append(((round(co.x * S), round(co.z * S), round(-co.y * S)), tuple(int(round(255 * min(1, c * k * t))) for c in rgb)))
        code = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)].index(tuple(nrm))
        for tri in ((0, 1, 2), (0, 2, 3)):
            pt['n'].append(code)
            for i in tri:
                pt['p'].extend(vs[i][0]); pt['c'].extend(vs[i][1])
    out[name] = [{'k': k, **v} for k, v in sorted(parts.items())]
    print(name, sum(len(v['n']) for v in parts.values()), 'tris')

with open(out_json, 'w') as f: json.dump(out, f, separators=(',', ':'))
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
