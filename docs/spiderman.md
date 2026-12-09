# Spider heroes: the shared reference

Read this before touching web-swinging or any spider movement. Keep it updated when you change a number in code.

Code map:

| What | Where | Owner |
|---|---|---|
| Swing, zip, perch, point-launch, wall run, vault, dive, air tricks, camera roll (`SWING` numbers) | `js/spiderkit.js` (`installSpider`) | spider-swing session |
| Hooks: `spiderTick` in `Powers.update`, `spiderPose` in `Powers.pose`, `spiderReset` in `reset`, `webZip` | `js/powers.js` | spider-swing session |
| Spider run speed `[4.6, 8.5]` (`applyToPlayer`) | `js/powers.js` | spider-swing session |
| Poses `swing`, `webfly`, `webfall`, `webdive`, `perch`, `wallup`, `wallrun`, `vault`, `flip`, `corkscrew`, `backflip`, `twist` | `js/skin.js` `applyPose` | spider-swing session |
| Web line (three twisted threads plus a camera-facing ribbon) | `js/fx.js` `web()` / `layoutWeb()` | shared |
| Camera roll hook (`powers.camRoll`) | `js/main.js`, next to `combat.roll` | shared |
| Web Shot, Venom Strike, Gwen's kicks and other abilities | `js/powers.js`, `js/heroes.js` | hero-powers session |

Every kit with `base: 'spider'` (Spider-Man, Miles, Gwen, Venom) gets all of this, because `this.id === 'spider'`.

---

## 1. What the genre does (studied, not copied)

Swinging in modern superhero games and the films comes down to a handful of ideas. Everything here is our own take on them.

- **The web goes to real geometry.** The line sticks to a building face above and ahead of you, usually off to one side, never to the ground. With nothing around, games quietly cheat and let you swing anyway.
- **It's a pendulum, but a friendly one.** You fall, the rope goes taut, gravity swings you through the bottom where you're fastest, and you rise on the far side. Games keep the swing in the street: a web to a building on your left doesn't drag you into that building.
- **Speed at the bottom, height at the top.** You pick up a burst of speed through the low point. Letting go as you rise past the anchor flings you up and forward; letting go too early or too late wastes it.
- **One button.** Holding the swing button chains swings: let go at the top, the next web goes out, and you keep moving. Skilled players time their own releases for extra height.
- **Momentum is kept.** Diving builds speed, and the next web turns that fall into forward swing speed instead of stopping you.
- **Zip and launch.** Zipping to a point (a ledge, a lamp post) pulls you there fast. Arriving on a ledge you can crouch on it (perch) or spring off it (a point-launch) with a burst up and forward.
- **Walls are paths.** Hit a wall fast and you run straight up it; hit it at a glance and you run along it. Reach the top and you vault onto the roof. Low obstacles are vaulted without breaking stride.
- **Air tricks.** Flips and spins between swings, for style.
- **Camera.** Wider field of view the faster you go, a slight roll with the swing, a push in on launches.
- **Poses.** On the way down the body is laid out with legs together; through the bottom the legs sweep forward; climbing out the knees tuck and the free hand reaches for the next web. Falling between swings the arms and legs spread; diving goes head first, arms back.

---

## 2. Anchor selection (`findAnchor`)

- **Travel direction:** your horizontal velocity blended 75% toward the camera's horizontal direction (the camera is the player's intent). Standing still, it's the camera.
- **Rays:** 4 elevations (0.55, 0.8, 1.05, 1.3 rad) by 7 azimuths (0, ±0.18, ±0.45, ±0.8 rad) from the chest, 64 m long: 28 raycasts, once per web.
- **Rejected:** misses, top faces of blocks (`ny > 0`, a floor), anchors under 3 m above the chest, anchors more than 1 m behind you.
- **Ideal rope length:** `min(30, 11 + 0.45 × max(speed, 8))` m: longer, sweeping swings when you're fast.
- **Score:** `−0.5 |L − ideal| − 10 |θ − 0.65| + 0.3 min(rise, 26) − 0.4 |lateral| + 5 (ray · look)`, where θ is the angle off vertical. The best swing has the anchor about 37° ahead of straight up, near the ideal length, not too far to the side, near where you look.
- **The hit point is exact** (`origin + dir × t`) and the block's cell is remembered. Break that block and the line snaps.
- **Sky web:** with no anchor, a web goes to a point 16 m ahead and 14 m up, so you can always swing near the ground. High up (nothing within 14 m below) there is no sky web: you drop until a building comes into reach, and the next try comes 0.1 s later.

---

## 3. Rope physics (`startSwing`, `ropeTick`)

**Virtual pivot.** The web line is drawn to the real anchor, but the swing pivots around a point pulled 70% of the way from the anchor toward your line of travel (`pivot = anchor − right × lateral × 0.7`). That keeps alternating left and right webs swinging you down the street instead of into the buildings.

**Rope length.** It starts as the distance to the pivot (taut at once), then eases at 10 m/s to its working length: `clamp(min(distance, pivotY − floorY − 2.6), 5, 34)`, where the floor is found by a ray straight down from the pivot. The bottom of the arc clears the ground. While falling with the ground less than 2.4 m below, it shortens at 14 m/s so you skim instead of scrape. Sneak reels in at 14 m/s (minimum 3 m) to climb to a roof.

**Attach.** Velocity pulling away from the pivot (radial, `v · n > 0`) is turned along the arc instead of lost: the new direction is the tangential part plus 85% of the radial part laid along your travel direction, at `hypot(|v_t|, 0.85 v_r)` speed. A dive straight down becomes a fast forward swing. Below 11 m/s horizontal you get a push up to 11. On the ground you hop at 9 m/s first.

**Constraint (every frame, while taut, `distance ≥ len − 0.05`):**
1. Move the body back onto the circle with `moveAxis` (so it can't be pushed into a wall).
2. Remove any outward velocity, counting the gravity the player step is about to add: `out = v · n − g dt n_y`; if `out > 0`, `v −= out n`. Gravity is 28 m/s². This keeps the arc clean without a one-frame stretch.

**Pump.** Along the arc's tangent: `(4 + 10 × forward) × (0.3 + 0.7 × depth)` m/s², where depth = `max(0, −n_y)` (1 at the bottom). Hold Forward to build speed; with nothing held a gentle 4 keeps you going.

**Steer.** With Forward held, the tangential velocity turns toward the camera direction (projected onto the arc) at 2.4 /s, keeping its speed. Strafe leans the arc sideways at 10 m/s².

**Bottom boost.** The frame vertical speed crosses from falling to rising, deep in the arc (depth > 0.55) above 9 m/s: +2 to +4 m/s along the arc (the full 4 with Forward held), an FOV kick of 5 and a whoosh.

**Speed cap:** 50 m/s on and off the line (see section 10 for the assists that keep you near it).

**Cost:** no allocations in the per-frame swing (module scratch vectors), one 2.4 m downward ray per frame while falling.

---

## 4. Release timing and chaining (`releaseSwing`)

**Auto-release while holding** (the one-button flow): taut, more than 0.35 s into the swing, rising, past the pivot in your travel direction, and either more than 0.95 rad (54°) off vertical or rising slower than 3 m/s. Also after 5 s on one web. The next web goes out 0.14 s later (0.35 s after touching the ground).

**The release window:** rising (`v_y > 0.5`), past the pivot, faster than 8 m/s.
- Your own release (letting go of the button) in the window: +12% speed along your motion, +6 m/s up, and a random air trick.
- An auto-release in the window: 35% of that (+4.2%, +2.1 m/s up) and a trick 30% of the time, so a held-button run holds its height instead of climbing forever.
- Outside the window: +1.5 m/s up, nothing else.

**Jump on the line** (after 0.12 s): a web-launch. +6 m/s along your heading and vertical speed `max(v_y + 6, 12)`, a trick, FOV kick 12.

**Other endings:** the anchor block is broken (snap), you touch the ground or water, you swing into a wall faster than 8 m/s (it becomes a wall run), or you web-zip.

---

## 5. Zip, perch and point-launch (`spiderZip`, `zipTick`, `pointLaunch`)

Web Zip (the kit's fourth ability) aims where you look, 60 m:
- **A creature:** the original zip and flying kick (6 damage, stun).
- **A ledge:** from the hit block, climb up to 3 blocks to the first open cell with open air above. Zip to the top of that block, coming in 0.7 m above the lip; if you catch the edge, you're hauled up at 12 m/s. Speed ramps `min(40, 12 + 160 t, 12 × distance)`, with gravity cancelled. Arrive within 0.9 m (or after 1.6 s) and you **perch**: stopped, crouched on the edge.
- **A tall wall:** zip to the face and go straight into a wall run up it at 14 m/s.
- **Nothing, mid-air:** a burst: +14 m/s where you look, vertical speed at least `3 + 8 look_y`, and two short webs flicked ahead.

**Perch:** Jump springs off with a point-launch. Holding Jump as you land launches at once. Walking or dropping off ends it.

**Point-launch:** velocity becomes 19 m/s where you look horizontally, and `15 + 6 max(0, look_y)` up, with a front flip, FOV kick 14 and a puff of dust.

---

## 6. Wall run, vault, dive, tricks (`wallHit`, `wallRunTick`, `spiderTick`)

**Hitting a wall** (`p.wallBump`, judged on last frame's horizontal velocity, before the collision zeroed it): the wall normal comes from probing 0.12 m along x and z. Count the solid blocks in the obstacle's column from the feet:
- **1–2 blocks, open above → vault.** A step needs 2 m/s, two blocks 4 m/s. Up at 8 or 11 m/s, carried forward at least 5 m/s, `vault` pose for 0.4 s.
- **Taller, at least 5 m/s, head-on (into-wall share > 55%) or from the ground → run up.** Run speed `min(24, 8 + 0.6 × speed)`. Hold Forward to keep climbing; strafe moves across the face. Let go of Forward and you slide off (or wall crawl takes over if it's on).
- **Taller, at a glance → run along it.** 20 m/s² of the 28 gravity is cancelled for up to 1.6 s; it ends below 4 m/s.
- **Top of the wall:** you leave the face still rising, so you vault onto the roof (+6 up, 6 m/s inward).
- **Jump on the wall:** kick off at 10 m/s out and 11 up, a backflip off a climb or a twist off a run along.

**Off the line (after a swing, zip or launch):**
- Forward turns your horizontal velocity toward the camera at 1.6 rad/s, speed kept.
- **Dive:** looking down (pitch < −0.55) with Forward held while falling adds 16 m/s² of extra fall. You hit the 50 m/s cap in about a second, and the next web turns it into swing speed (section 3).
- **Tap Jump:** an air trick and +2.5 m/s up.

---

## 7. Camera rules

- **FOV:** while swinging, `clamp(0.45 (speed − 12), 0, 16)` degrees on top of the base FOV; diving `clamp(0.4 (fall speed − 10), 0, 14)`; zipping up to 10. Kicks of 5 (bottom of the arc), 8 (release), 12 (web-launch) and 14 (point-launch). All go through `G.fovKick`, which decays by itself.
- **Roll:** `powers.camRoll`, eased at 4 /s toward `clamp(0.12 × (n · cameraRight), ±0.1)` rad while on a line, where n points from the pivot to you. The view leans gently with the swing and levels off between webs. Added in main.js next to `combat.roll`.

---

## 8. Poses (`js/skin.js`)

`swing` reads one smoothed value, `u = clamp(v_y / 12, −1, 1)` (eased at 6 /s): `dn = max(0, −u)`, `up = max(0, u)`, `bot = 1 − |u|`.

| Part | Rule |
|---|---|
| Web arm | locked up the line: `−π + 0.3 − 0.15 up`, out 0.22 |
| Free arm | swept back on the drop (`+0.5 dn`), reaching forward for the next web on the climb (`−1.3 up`), out for balance at the bottom |
| Body | laid out on the drop (+0.45 dn), leaning back on the climb (−0.5 up), hanging 0.16 rad toward the web side |
| Legs | trailing together on the drop (+0.35 dn), swept forward through a fast bottom (−0.55 bot × speed/30), tucked high on the climb (−1.25 up, knees ~1.9) |

The web hand is the one on the anchor's side (if it's more than 2 m off to the side; otherwise hands alternate). `swing2` is the mirrored left-hand version.

| Pose | When | Look |
|---|---|---|
| `webfly` | in the air after a swing/launch, `v_y > −6` | one hand reaching up for the next web, the other out, legs trailing |
| `webfall` | the same, falling faster | skydiver spread, fluttering |
| `webdive` | diving | head first (tilt 1.7), arms swept back, legs together, buffeted |
| `perch` | perched | deep crouch, knees wide, one hand on the edge, head scanning |
| `wallup` | running up a wall | body laid back off the face (tilt −1.2), 3.2 strides/s |
| `wallrun` / `wallrun2` | running along a wall (mirrored by side) | rolled 0.6 toward the wall, running |
| `vault` | vaulting | hands planted ahead, legs tucked and swung through to the side |
| `flip`, `backflip`, `corkscrew`, `twist` | tricks (0.6 s) | front flip, back flip, a spin about the long axis laid at 0.9, a flip with a full twist |

Landing uses the existing `land_spider` crouch.

---

## 9. Web visuals (`js/fx.js`)

- **Threads:** three thin lines twisting around the centre line, radius 3–5.5 cm, with sag when slack (0.35 while the rope is slack, 0 when taut).
- **Ribbon:** a strip down the centre, turned to face the camera every frame (`fx.viewCam`), half-width `1.4 cm + 1.2 cm × sin(πf) + min(5 cm, 0.12% of camera distance)`. It stays visible from far away, where 1-pixel lines vanish.
- **Shoot-out:** a new web grows from the hand over 0.08 s (zip 0.06 s). Letting go fades it over 0.3 s.
- **Splat** where it sticks (6 s). Other players get the line every 0.1 s, plus the splat, through `visQ`.
- **Wind streaks** at swing speeds over 20 m/s; wall-run dust.

## 10. Speed and swing assists (`swingAssist`, `pushOff`, the auto-release rules)

A study of what the big open-city swing games say they do (developer interviews), rebuilt in our own way:
the swing is physics, but the game quietly helps so momentum keeps flowing.

- **Faster tuning:** cap 50 m/s, pump 15, idle pump 6, bottom kick 6, longer lines at speed (ideal length `13 + 0.5·speed`, up to 36 m).
- **Momentum floor:** with Forward held on a taut line you never drop below 17 m/s.
- **One arc per web:** a held swing lets go 0.55 s after the bottom of the arc, at the top of the arc, or once you're level with the anchor, and the next web takes over (chain gap 0.1 s). No hanging off one web and stalling.
- **Forward, not up:** climbing faster than 15 m/s while holding swing turns the extra climb into forward speed (on the line it lets go; off it, the climb is folded forward). A held run stays at street height, roughly 4–25 m up.
- **Arcs bottom out about 8 m up** (the target length leaves 10 m between pivot and floor), and the ground-skim shortening starts at 3.5 m.
- **Anchor height:** anchors above 28 m are scored down, so you don't climb into open sky.
- **Tuck-dive height keeping:** more than 28 m over the ground (or no anchor in reach) with swing held → no web, a tuck-dive (30 m/s² extra fall, `webdive` pose) until you're back in range, then the next web turns the dive into speed.
- **Street centring:** buildings within 3.5 m beside you push you back toward the middle of the street (up to 26 m/s²).
- **Corner push-off:** clipping a facade at a glance (into-wall share < 0.45, ≥ 12 m/s) pushes you off it, keeping 97% of your speed and the line. Head-on hits are still wall runs.
- **Perfect launch:** Jump inside the release window (past the anchor, still rising) gives ×1.18 speed and a higher launch, with a white ring and a chime.
- **Release lift** stops when you're already level with the anchor.
- **Camera:** FOV kick `(speed − 10) × 0.55` up to 22°, speed lines grow with speed, and the third-person camera trails up to 1.6 m behind along your velocity, then catches up (`powers.camLag`, added in `updateCamera` in main.js).

Measured on a straight test street (10 s, Forward + swing held): average about 40 m/s, peak 50 m/s, stays centred in the street.
