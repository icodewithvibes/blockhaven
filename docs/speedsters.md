# Speedsters: the shared reference

Read this before touching any speedster effect. Keep it updated when you change a number in code.

Code map:

| What | Where | Owner |
|---|---|---|
| Lightning, trail, after-images, limb smear, speed lines, foot sparks, dust | `js/speedforce.js` (`SpeedForce`) | speedster session |
| Per-hero look (`SPEEDSTERS` table) | `js/speedforce.js` | speedster session |
| Momentum physics (`speedsterMove`), ground snap | `js/speedforce.js`, hooked from `js/player.js` | speedster session |
| Sprint and skid poses (`'run'`, `'skid'`) | `js/skin.js` `applyPose` | speedster session |
| Flash Time (time slow), stacked hits, wall running | `js/speedkit.js` | hero-powers session |
| Abilities (speed punches, tornado, remnants, sonic rush…) | `js/heroes.js`, `js/powers.js` | hero-powers session |

Speedsters start with Speed Force switched on when the hero is picked (`Powers.setPower`).

How it's wired: `Powers.trailKind()` returns `'speed'` for Flash (kit `speedster`) and `'speed:<hero>'` for the others (`speed:kidflash`, `speed:reverseflash`, `speed:quicksilver`). That string is also sent over the network as `tk`, so remote players get the same look. `PowerTrail.update` hands any `speed*` kind to one `SpeedForce` per runner. When Speed Force turns off, the trail left behind keeps fading out.

---

## 1. What the source material shows

**CW's The Flash (2014–2023):**
- The lightning is the "Speed Force" leaking off the runner. Short jagged arcs crawl over the suit all the time. When the runner moves fast, the arcs stream off behind in long strands that follow the exact path, at chest-to-hip height.
- Strands are broken, not continuous. Pieces flicker on and off, fork, and now and then arc down into the ground.
- The trail is short-lived: about a third to half a second of path. A fast runner leaves a long trail because it's measured in time, not distance.
- The runner leans hard into the sprint, pumps the arms with the elbows locked, and the arms and legs blur. Stopping is a slide: the body leans back, one foot is braced forward, dust and sparks spray ahead.
- Standing still with the power on, a few sparks still crackle (the "charged" look).

**Colours by speedster:**

| Speedster | Main | Core | Second tone | Notes |
|---|---|---|---|---|
| Barry Allen (Flash) | gold-orange `[1, .68, .1]` | pale gold-white | deep orange | the classic yellow-orange crackle |
| Wally West (Kid Flash) | yellow `[1, .86, .2]` | near white | orange | brighter and paler than Barry's |
| Eobard Thawne (Reverse-Flash) | red `[1, .1, .04]` | pink-white | dark crimson | Negative Speed Force: rougher, more forks, faster flicker |
| Zoom (Hunter Zolomon) | electric blue `[.2, .5, 1]` | ice white | navy | slower, heavier flicker |
| Savitar | pale blue-white | white | blue | more strands, longer trail |
| Godspeed | silver-white | white | steel grey | |
| Quicksilver (Marvel) | **no lightning** | | | silver-blue blur, dense after-images, straight streak lines |

Zoom, Savitar and Godspeed are in the `SPEEDSTERS` table and ready. They only need a hero kit with `base: 'speedster'` and `trail: 'speed'`. `trailKind()` then returns `speed:<id>` and the look is picked up automatically.

**Comics:** speed lines (straight streaks along the motion), after-images spaced along the path, and lightning bolts mostly used as accents. The game mixes the two: CW lightning plus comic speed lines and after-images.

---

## 2. Bolt maths

### Midpoint displacement (the shape)
`mpd()` in `speedforce.js`:
1. Start with the two end points A and B.
2. At each level, for every segment, take its midpoint and push it sideways (perpendicular to A→B, two axes) by `rough × segmentLength × random(-1..1)`.
3. Repeat for `levels` levels. That gives 2^levels + 1 points (3 levels = 9 points, 5 = 33).
4. Roughness per level: `rough *= decay × 2` (decay 0.62, so ×1.24), capped at 0.5. Displacement is already relative to the halving segment length, so this keeps small kinks a bit stronger than big ones. Real lightning has a fractal dimension of about 1.3–1.5, so a decay a little above 0.5 looks right.

### Branching (L-system style)
`bolt()`: at each interior point i of a bolt (t = i/(n-1)), fork with probability `pb × (1 − t)`, so forks come mostly near the start.
- Fork direction: the bolt's direction tipped 20°–50° (`0.35–0.87` rad) towards a random side, nudged slightly down.
- Fork length: 25–55% of the distance still left to the end.
- A fork has `levels − 2` levels, 0.6× the width, 0.6× the brightness and half the fork chance. Recursion stops at depth 2.
- Width tapers along a bolt: `w × (1 − 0.55 t)`.

### Flicker and re-strike
- All randomness is **seeded** (mulberry32). The seed is `hash(bolt id, sample id, epoch)`.
- `epoch = floor(time × rate)`. `rate` is re-strikes per second: Flash 22, Kid Flash 24, Reverse-Flash 30, Zoom 18. Within an epoch a bolt holds its shape; at the next epoch it jumps to a new one. Real lightning's return strokes re-strike the same channel 3–4 times in about 0.2 s, which reads like this.
- Each trail stroke picks a random brightness of 0.55–1.15 per epoch, and drops out entirely with probability `0.18 + 0.25 × age`.
- In Flash Time the flicker slows down too: `rate × (0.3 + 0.7 × worldScale)`.

### Glow falloff
One Gaussian texture across the strip's width, `I(u) = min(1, 0.8 e^(−u²/0.08) + 0.35 e^(−u²/0.5)) × (1 − u²)`, with u from −1 to 1. Every segment is drawn twice, additively:
- **core:** width `w`, the near-white `hot` colour × brightness
- **halo:** width `3.5 w`, the main colour × brightness × 0.55

Additive overlap at the joints makes small bright nodes, like real channel kinks.

### Cost
- One mesh per runner. A fixed buffer of 1,600 camera-facing quads is refilled each frame. Draw range = live quads, with partial buffer uploads (`addUpdateRange`).
- No geometry, materials or arrays are created per frame. Scratch buffers are module-level.
- Measured: about 440 quads for Flash at full speed (about 7% of the old cost per bolt, which built new geometry every 45 ms).

---

## 3. The trail (sampling and fade)

**Sampling, by distance and not by frame:**
- A point is laid every `SPACING = 0.35 m` along the real path. At 34 m/s and 60 fps the runner moves about 0.57 m per frame, so points are interpolated between frames. Up to 40 are added per frame; a jump of more than 12 m (a teleport) resets the trail.
- Each point stores its position, the time it was laid, a running id, and the horizontal side vector (perpendicular to the motion).
- Ring buffer of 200 points (70 m). Points older than `life` are dropped.

**Trail life per hero:** Flash 0.5 s, Kid Flash 0.45, Reverse-Flash 0.5, Zoom 0.55, Savitar 0.6, Quicksilver 0.4. At 34 m/s that's a 15–20 m trail.

**Strands:** each speedster has `streams` strands (3 for most, 4 Savitar, 0 Quicksilver). For strand s at trail point i (age a = elapsed / life, 0..1):
- Height: `height × h0 + 0.35 a + 0.12 sin(0.57 id + φ)`, with `h0` spread from about 0.2 to 0.9 of body height across the strands. Older lightning drifts up slightly, like heat.
- Sideways weave: `amp × (0.65 sin(0.31 id + φ) + 0.35 sin(0.83 id + φ2)) × (1 + 1.6 a)`. The weave is keyed to the point's id, so it is **fixed in the world** and doesn't swim, and older lightning spreads wider.
- Convergence: the first 4 points blend onto the body, and point 0 is pinned to the hips, chest or neck. The trail visibly comes out of the runner.
- Jag: each point is pushed `±jag × (0.6 + a)` on every axis each epoch, with one extra jagged midpoint between points.
- **Fade curve:** `I = (1 − a)^1.7`, ×1.3 for the 3 points nearest the runner. Width: `w × (1.15 − 0.6 a)`.
- Strokes: a strand breaks into runs of 3–8 points that flicker together.
- Forks: per point, with chance `branch × 0.22`, a 0.4–1.3 m fork (3 levels). 30% of forks strike the ground, and some throw a spark where they land.
- The last strand of each runner uses the second tone (`alt`).

**Quicksilver's streaks:** 6 straight lines at different heights along the same points, `I = 0.55 (1 − a)²`, silver halo with a white core.

**Flash Time** (`fx.worldScale` from speedkit.js): the trail ages at `worldScale^0.6`, so lightning hangs in slowed air and the trail grows long behind a runner who still moves at full speed.

**For the Flash Time visuals (hero-powers session):** use the same colours (`SPEEDSTERS[id].bolt / hot / alt`), and fade with `(1 − a)^1.7`. Hold each bolt's shape for 1/rate seconds, then re-strike. `bolt()` and `mpd()` can be exported if you want the same shapes.

---

## 4. Body lightning, after-images, smear

**Body anchors:** 17 world points read from the player model every frame: head top and centre, neck, chest, hips, then shoulder, elbow and hand for each arm, and hip, knee and foot for each leg. Positions come from `part.localToWorld`, after `updateMatrixWorld`, so nothing lags a frame behind at 34 m/s.

**Crawling bolts:** chains of anchors, such as shoulder → elbow → hand, hand → chest → hand, or neck → hips.
- Spawn rate: `crawl × (0.12 + 0.88 k)` per second, where k = speed factor, 0 at 7 m/s and 1 at 35 m/s. Flash's `crawl` is 40, so about 5 a second still crackle while standing.
- Each lives 0.1–0.42 s (longer at speed), drawn in 4 pieces lifted ±13 cm off the skin. It re-strikes every epoch.
- 25–60% of them also leap 0.5–1.1 m off the body into the air behind.

**Breaking 30 m/s and again at 46 m/s:** a 0.12 s (then 0.24 s) crack of 6 bolts bursts off the chest, hips, neck, hands and feet. There are no shock rings: rings are the fliers' sonic boom and look wrong on a runner. Hysteresis re-arms it below 24 m/s.

**After-images:** one every `ghost` metres of path when above 12 m/s (Flash 1.7 m, Reverse-Flash 1.5, Quicksilver 1.2). The tint is `ghostCol`. They use the existing `AfterImages` pool (fx.js): 0.35 s life, fade in over 0.06 s, fade out, and fade away near the camera.

**Limb smear (blurred arms and legs):** the last 6 frames of each hand and foot position, joined by 22 cm strips at `0.3 × (1 − f/6)` brightness. Fades in from 12 m/s and is full at 30. Quicksilver's is 1.4×.

**Speed lines:** thin white lines spawned 2–6 m ahead of the runner, 0.8–2.6 m off the line. Each is 1.5 + 3k m long and lives 0.18–0.3 s with a sine fade. They hang in the air as the runner passes them.

**Ground effects:**
- Foot sparks every 1.2 m of path above 9 m/s; dust puffs above k 0.3.
- Braking: when smoothed acceleration is below −22 m/s² and speed is above 6, dust and sparks spray forward.
- Water running is handled in powers.js `envTick`: spray, and a surface lock above 9 m/s.

---

## 5. Run cycle at speed

The `'run'` pose in skin.js is used when Speed Force is on, the runner is on the ground and speed is above 7.

| Part | Rule |
|---|---|
| Stride rate | `2.4 + 0.17 v` cycles/s, capped at 8. Real sprinters reach about 2.3–2.5 strides/s (4.5–5 steps/s). Speedsters go past that until the legs blur, and 8 Hz is the most 60 fps can show. |
| Lean | whole body from the hips: `0.2 + 0.3 k + 0.004 × acceleration` rad (about 11° jogging to 30°+ when launching). The torso adds 0.1. The head counters the lean to look ahead. |
| Bank | lean into turns like a bike: `atan(ω v / g) × 0.45`, clamped ±0.55 rad, with g = 28 (game gravity) and ω from the change in move direction. |
| Legs | hip `−0.45 + 1.05 cos φ` (high knee drive −1.5, push-off +0.6). Knee `0.25 + 1.9 max(0, sin φ)^0.8`, so it folds heel-to-seat on the forward swing. |
| Arms | opposite the legs: shoulder `−0.3 − 1.1 cos φ`, elbow 1.35–1.65 rad (locked near 90°), knife hands, 0.14 rad splay. |
| Bounce | `0.05 |sin φ| − 0.05` m: two bounces per cycle, hips a little low. |

**`'airrun'`** (Speed Force on, in the air above 12 m/s off ramps, ledges and wall tops, and always while flying; a speedster flies at running speed, `flySpeed = [16, 52]`): the legs keep running on air, but slower and longer. Stride rate `1.6 + 0.08 v` cycles/s (max 5); hip swing `−0.35 + 1.35 cos φ`; the reaching leg nearly straight, the trailing one folded (knee `0.15 + 1.4 max(0, sin φ)`); body laid forward `0.65 + 0.004 v` rad (max +0.25); arms swept back like wings at +0.95 rad with a small flutter; 60% of the ground bank. Lightning keeps pouring off because the trail samples horizontal speed, on the ground or not.

**Direction blending** (`'run'` and `'airrun'` share one case): three smoothed values drive everything so nothing snaps. `f` is the cosine of travel direction relative to the body (1 forward, −1 backward). `sd` is the sideways sine. `vv` is vertical speed / 14, clamped to ±1 (air only). A fourth value blends ground and air over about 0.15 s.
- **Backward:** the stride cycle plays in reverse (a back-pedal sprint), strides are 30% shorter, and the body leans back by 0.42.
- **Sideways:** lean 0.18 × speed factor toward the travel.
- **Climbing in the air:** 0.55 more upright, knees driving high (base −0.45 more, bend +0.6), arms pumping instead of swept back.
- **Diving:** lean +0.45, legs trailing (stride −0.75, base +0.35), arms swept further back.

**`'skid'`** (sliding to a stop; p.skid > 0.3): lean back 0.42 rad, hips 16 cm lower, front leg braced (−0.95), back knee bent 1.5, arms out for balance, 47 Hz shudder.

---

## 6. Camera

- FOV: local runner only. `fovKick(16 k²)`, on top of the normal sprint 12% (main.js caps kicks at 24°). It ramps in with the square, so jogging stays calm.
- Shake: a 0.1 nudge when passing 30 m/s; otherwise none. Shake at a steady speed makes people feel sick.
- Blur: no full-screen blur (too costly on the Chromebook target). The motion blur is faked with limb smear, after-images, speed lines and the FOV kick.

---

## 7. Movement physics (`speedsterMove`)

Used on the ground and in the air when `p.speedster` is set (Speed Force on). Not used in water or on walls.

| Rule | Number | Effect |
|---|---|---|
| Top speed | 52 m/s sprint, 12 m/s walk (`runSpeed`) | |
| Thrust | `115 (1 − v / (1.08 × top)) + 6` m/s² | 0 → 30 m/s in about 0.35 s, 52 at about 1 s (measured in the preview) |
| Grip (turning) | 230 m/s² sideways on the ground, 26 in the air | max turn rate = grip / speed: 4.4 rad/s (250°/s) at 52 m/s, 19 rad/s at 12 m/s, so wide arcs at full tilt but still steerable |
| Carve loss | speed × (1 − 0.12 × turn angle per frame) | turning sheds a little speed |
| Release brake | 70 m/s² on the ground | 52 → 0 in 0.75 s, about 19 m of slide |
| Reverse skid | 110 m/s² when pushing more than 126° against the motion above 9 m/s | you skid before you can turn round |
| Easing down | 30 m/s² when above the wanted speed (sprint → walk) | |
| Air | keeps momentum: 0.6 m/s² drag, 8 m/s² thrust, 26 grip | a running jump at 52 m/s flies about 30 m |
| Ground snap | after a frame on the ground, without jumping, drops up to 1.1 m to stay on the ground | stops tiny dips from launching you |

**Wall running** belongs to speedkit.js (hero-powers session). It sets `p.climb` while pushing forward and `p.climbV = clamp(0.8 v + 6, 9, 22)` m/s. speedsterMove stands aside while `p.onWall` is set.

**Water running** stays in `Player.collides`: water counts as solid above 7 m/s. powers.js `envTick` adds the surface lock and spray.

Outputs for animation: `p.skid` (0..1) and `p.turnRate` (rad/s).

---

## 8. Ideas not built yet
- A Zoom / Savitar / Godspeed hero kit: the look is ready in `SPEEDSTERS`.
- Lightning lighting the ground (a pooled point light per runner): left out for cost.
- A slow-motion trail mode for Flash Time (lightning frozen as solid shapes): see section 3.

### After-images with their own lightning (v3)
- Copies are spaced about 1 m apart (`ghost` 0.8 to 1.2 m), last 0.5 s, peak opacity 0.3, and fade on a smoothstep instead of a straight line, so the line of copies reads as one smooth smear. The pool holds 28.
- Each copy keeps the body pose it was made in (an anchor snapshot) and crackles with 2 bolts along its limbs, plus a 35% chance of an arc off it. These re-strike at the flicker rate and fade with the copy: `I = 0.85 (1 − age/0.5)^1.5`.
- Bolts are bigger: about 1.7× strip width (0.08 to 0.1), halo 4.5× the width, body-crawl reach 0.25 to 0.7 m, arcs off the body 0.7 to 2.1 m, fringe 0.8 to 1.8 m. The quad pool is 3600.

### CW colours, suit streaks, the lightning road, and more speed (v4)
- **Colour mix:** CW lightning is never one flat colour. Each hero has a third `tint` colour: Barry's gold with orange-red flecks, Wally's gold with orange, Thawne's red with orange, Zoom's blue with violet. One trail strand and about 25% of the body bolts use it.
- **Suit streaks:** soft ribbons in the *suit's* colour pulled back along the path from the head, shoulders, hips and hands. They are 1 to 4 m long with speed and fade as f². Barry leaves a red blur under the gold lightning, Thawne a yellow one under the red. Speed lines are now about 35% suit-coloured, 25% bolt colour and 15% tint.
- **Lightning road:** while running on air (the `airrun` pose, including in space), each trail sample is tagged as airborne. Under those samples go two jagged rails 0.45 m either side at foot height, a white-hot spine, zig-zag rungs every third sample, and a 1.6 m pad reaching ahead of the feet, with sparks dripping off. It fades as (1 − age)^1.4.
- **Speed:** 90 m/s on the ground and in the air (`runSpeed [14, 90]`, `flySpeed [18, 90]`). Physics: thrust 160, grip 380 (4.2 rad/s at 90), air grip 40, brake 100, skid 160. In space Speed Force triples the voyage speed: cruise 210 m/s, boost 900 m/s. The lightning gets the real space speed (`voyage.spd`), and trail spacing widens to speed / 70 so the trail still spans a good length.

### 10. Control assist, and grab and throw in Flash Time (v5)
**Control assist** (`speedsterMove`): fast, but in full control every instant.
- Turns are never slower than 9 rad/s on the ground and 5 rad/s in the air, at any speed. A 90° turn at 90 m/s takes 0.25 s and keeps 88 m/s. Carving costs at most 30% of speed.
- Letting go stops you in 0.4 s from 90 m/s (brake 230). Pushing back plants and reverses you in 0.3 s (skid 320). In the air, letting go after steering brakes at 30 m/s²; a jump with no input keeps its momentum.
- Precise mode: hold sneak to drop to 16 m/s for fine moves (lining up a grab, doorways). The lightning stays on.
- Measured with a node test of `speedsterMove`: 0 → 89 m/s in 1.3 s.

**Grab and throw** (`js/speedgrab.js`, installed on Powers like speedkit.js).
- In Flash Time, use (right-click) on a foe, or near one within 3.5 m in front of you, to grab it. Players, bosses and NPCs can't be grabbed.
- It rides 0.9 m in front of your hand, stunned and limp, wherever you go, including up into the sky running on air.
- Use again to throw it along your aim at 46 m/s plus 0.8× your own velocity, with a little loft on flat throws.
- The flight is real ballistics (gravity 22) on the world's clock (`fx.worldScale`). In Flash Time it hangs about where you let go (measured 1.3 m of drift in 1 s); when time returns it flies at full speed, tumbling the whole way (`tumbleT`, the mobs' ragdoll tumble).
- Foes it passes through are bowled over (`0.35 × speed` damage).
- On hitting a block: `4 + 0.55 × speed` damage, dust, a shock ring and a shake. It bounces off with the struck axis reversed at 30% and the rest at 45%. Measured: thrown from about 19 m up, it flew 36 m and took 32 damage on landing.
- An impact during Flash Time goes through the stacked-hit system like any blow.

