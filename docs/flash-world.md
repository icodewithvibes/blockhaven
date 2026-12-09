# The Flash world: Central City

Fan content in the spirit of the CW's *The Flash*. All art, models, textures and dialogue are original: the story
follows the show's broad arc in our own words, and nothing is copied (no show lines, no ripped assets).

## How it fits together

| Part | File | What it does |
|---|---|---|
| Blocks | `js/blocks.js` (ids 240–254) | city and STAR Labs blocks |
| Textures | `js/flashtex.js` (painters), hooked from `js/textures.js` | hand-painted 16×16 tiles in the game's style |
| Terrain | `js/flashworld.js` | dim `central`: the city grid, river, suburbs, STAR Labs, every landmark |
| Characters | `js/flashskins.js` | 64×64 skins painted in code for everyone in the story, worn by the game's own animated `PlayerModel` |
| Props | `models/flash_props_blender.py` → `models/flash_props.json` | Blender-modelled set pieces (bevelled, smooth-shaded) |
| Street furniture and building details | `models/flash_voxprops_blender.py` → `models/flash_voxprops.json`, drawn by `js/flashprops.js` | voxel models (1/16 block), greedy-meshed, ambient occlusion baked in Cycles into vertex colours |
| Interiors | the same Blender script and `flashprops.js`; placed with `fp()` in `js/flashworld.js` | 42 furniture and equipment models (see below), each with an invisible solid footprint (`CC_PROP`) |
| Cutscene camera and actor tracks | `models/flash_cine_blender.py` → `models/flash_cine.json` | shots built in Blender, baked at 30 fps |
| Faces and acting | `js/flashface.js` | a sharper face over each head (eyes, brows, mouth at 4× the skin's pixels): blinks, glances, moods, lip sync; head turns, nods and arm gestures |
| Shot director | `js/flashcam.js` | picks and moves the camera for every line of dialogue, in conversations and cutscenes |
| Runtime | `js/flash.js` | actors, the dialogue box, clues, objective HUD and beacon, villains and their AI, Blender shot player, props |
| Story | `js/flashstory.js` | the cast list, chapters, every conversation and cutscene script, kid / pre-powers rules, the unlock |

The pirate world (`pirate.js`) is **not** reused: people there are pixel boxes with their own brains. Here every
character is a full `PlayerModel` (two-segment limbs, the same walk/run/fall blending as the player), so the cast
moves like the hero does.

## Getting there
- Portal gun destination `central` (code `CCITY`). Lands at the plaza, (2, 11).
- Debug: `__bh.flash.go()`, `__bh.flash.stage`, `__bh.flash.story.setStage(n)`. Progress lives in `flags.fl` (stage, seen scenes, clues, gates).

## Dialogue (made for this world)
- `F.say(who, text)`, `F.ask(who, prompt, choices) → index`, `F.think(text)` (Barry's thoughts, blue italics). Portraits are cut from each skin.
- Typed text (first press finishes it, the next goes on), numbered choices (1–4, W/S or wheel, click or tap).
- Camera: the shot director (`flashcam.js`) frames each line. A conversation opens on a two-shot in profile, then
  over-the-shoulder, close-up, medium and point-of-view shots, low angles for threats and heroes, high angles for
  someone sad, scared or small. It keeps to one side of the two people (the 180 degree rule), glides on short moves
  and cuts on long ones, pushes in slowly through the line, sways a little like a handheld camera, and skips any shot
  a wall or a bystander would block. Shots aim where the speaker's head actually faces.
- Faces (`flashface.js`): everyone's eyes blink and glance; brows and lids show the mood; the mouth shapes the words
  (open vowels, rounded O/U, closed M/B/P, teeth on F/V). Masked heroes (the Flash, Reverse-Flash) move only the
  mouth; Zoom has no face. Barry's own face (the player's model) talks too when he's on screen.
- Moods come from the line (`moodOf`: sad, scared, surprised, happy, determined, angry, smug, thinking, curious), or
  are set by starting a line with a mood in brackets, e.g. `F.say('joe', '(sad) She'd be proud of you.')` (the tag
  isn't shown), or `F.say(who, text, { mood })`.
- Acting: whoever is talking looks at their listener, and everyone nearby turns to the speaker. Heads nod on the beats
  of a line and drop when sad. Arms gesture by mood: beats while talking, open arms when happy, a shaken fist when
  angry, hands up in surprise, a guard when scared, arms folded when smug, a hand on the chin when thinking.
- Barry turns to face whoever he's talking to and looks up at them.
- You can't walk while talking; the game HUD hides. A conversation started in one chapter is dropped if the chapter changes.

## Interiors (Blender voxel furniture, original designs)
- **Allen house:** fireplace with family photos on the mantel, a rug, sofa and coffee table (mug, magazines, remote),
  armchair, floor lamp, bookcase; a kitchen along the back (cabinets, sink, stove, coffee maker, fridge with drawings
  on it), a dining table with chairs. Upstairs: Barry's room (red quilt, desk with a banker's lamp, science books) and
  his parents' room.
- **Every suburb house** (the Wests' too): living room with TV, kitchen, dining table, bed, bookcase, plants, frames.
- **CCPD:** the bullpen's detective desks (monitor, case files, phone, swivel chair), filing cabinets, a water cooler.
  Barry's crime lab upstairs: two rows of lab benches under the skylight, a twin-screen workstation, microscopes,
  glassware, a centrifuge, the chalkboard of equations, the evidence board with red string, bookcases, files, a desk
  and the old sofa.
- **STAR Labs:** the Cortex's horseshoe of consoles (three lit monitors each) with chairs, server racks, the suit in a
  lit glass case; med bay hospital beds with vitals monitors and IV stands; reception computer and plants.
- **Jitters:** espresso machine, pastry case, menu boards, round café tables and stools, sofas along the wall.
- Indoor props are drawn unlit with their baked shading and block-style face light, so they match the rooms.

## Objectives
- Top left: the chapter, the objective, and where it is (`Joe West · 48 m`).
- A marker floats over the target (a person, the next clue, a gate, a villain or a place) with its name and distance;
  when it's off screen or behind you, an arrow at the edge of the screen points the way (`story.marker()`).
- A new objective also shows big in the middle of the screen for 4 s. The light column stands over the target too.

## Investigations
- Clues are real objects with a marker (`F.clue(id, x, y, z, label, lines)`); `H` moves the camera in close and Barry reads them.
- The case file (top right) fills in as you find them. With all three, Barry has to work out the answer: wrong picks get a nudge, not a fail.
- Case 1, Rourke's Jewellers (the alley at (−48, −48)): a drilled lock on the back door, a boot print with river clay, a torn Pier 4 receipt → the crew works from the docks, and someone inside gave them the alarm code → report to Joe.

## Map (game coordinates, ground y = 34)

Street grid: lots are centred on multiples of 48. Local coordinate `u = v − 48·round(v/48)`:
`|u| ≤ 17` lot, `18–19` sidewalk, `20–24` road (centre line dashed at |u| = 24).

| Place | Where | Notes |
|---|---|---|
| Central City Plaza | lot (0,0), around the landing (2, 11) | fountain with a lightning-bolt basin, trees, benches, a big screen |
| Jitters | lot (1,0), centre (48, 0) | corner café: awning, counter, tables, warm sign |
| CCPD precinct | lot (0,−1), centre (0, −48) | blue-and-brick precinct, Barry's crime lab on the top floor (skylight, chalkboard, chemicals shelf) |
| Downtown towers | other lots west of the river | glass offices 20–46 tall, lit windows; the tallest (Zoom's rooftop) at (−48, 48) |
| STAR Labs campus | x −70…22, z −166…−74, building centre (−24, −120) | round building r 24, glass band, tilted halo ring on the roof, Cortex, Speed Lab treadmill, med bay, pipeline cells below, accelerator ring tunnel r 30 |
| The river | x 76…98, every z | two bridges: z = 24 and z = 120 (Captain Cold's heist is on the z = 120 bridge) |
| Docks and warehouse | (60, 150) | the Rogues' warehouse fight |
| Suburbs | x > 100 | houses, lawns, trees |
| Allen house | (144, 0) | Barry's childhood home |
| West house | (144, 48) | Joe and Iris |
| Midway Elementary | (148, −52) | schoolyard, the bullies, the garden shed to hide in at (129, −38) |
| Big Belly Burger | lot (−1, 0) | chrome-and-red diner with a giant burger on the roof |
| Picture News | lot (1, 1) | old stone newspaper building with a big sign |
| Mercury Labs | lot (−2, −1) | white round tower of glass fins with a dome |
| Central City Park | lots (−3…−2, 1…2), centre (−120, 72) | pond with an island, winding paths, bandstand, woods (Weather Wizard) |
| Iron Heights | (−270, 10), road from the west edge | prison walls, watchtowers, the visiting room with glass and phones (Henry) |

City blocks: every ordinary downtown block has a service alley down the middle (dumpsters, bags, crates, back doors)
and a row of buildings each side, each its own kind: brick walk-ups with shops, awnings and fire escapes on the alley
side, rooftop water towers; concrete offices; low shops; parking decks. Street furniture on every block: lamps, street
trees in grates, hydrants, bins, newspaper boxes, traffic lights on corners, bus shelters, mailboxes in the suburbs.
Parked cars and police cruisers are Blender models placed by `flash.js`.

Street furniture and building details are voxel models from Blender (`flash_voxprops_blender.py`), placed by the map
itself: the generator calls `pr(name, x, y, z, fx, fz)` next to its blocks, and `centralProps(world)` walks every lot
once to collect them. `flashprops.js` draws one InstancedMesh per model, only near the player (small props closer in).
Where a prop should be solid, the map puts an invisible solid block (`CC_PROP`, id 239) under it.
- Sidewalks: street lights with a curved arm over the road and a red Central City banner (wooden ones in the suburbs),
  traffic signals on mast arms, hydrants, litter bins, news boxes, benches, parking meters, tree grates, mailboxes.
- Roads: storm drains at the kerb, manhole covers. Bus shelters with a lit ad panel.
- Brick buildings: stone sills and lintels on every front window, a few window air conditioners, a carved cornice and
  a parapet, striped awnings, fire escapes on the alley side (grated landings you can stand on, stairs between floors),
  a wooden water tower or AC units, vents and dishes on the roof. Tall offices step back for their top three floors.
- Alleys: dumpsters. Parks and plazas: iron lantern posts.
Re-bake: `blender -b -P models/flash_voxprops_blender.py -- models/flash_voxprops.json models/flash_voxprops.blend`.

## Chapters (`flags.fl.stage`)

| # | Chapter | What you do | Mode | Reward |
|---|---|---|---|---|
| 0 | Fifteen years ago | Run from the bullies (they shove you if they catch you); hide in the old shed | kid | – |
| 1 | | Talk to Iris (choices) | kid | – |
| 2 | | Walk home with Iris → dinner, then the night of the blurs (never shown, only light) | kid | – |
| 3 | 1: Late again | Find Joe outside the CCPD; he gives you the case | adult, no powers | – |
| 4 | | Examine 3 clues, work out the answer, report to Joe | adult | iron |
| 5 | 2: Jitters | Talk to Iris at Jitters | adult | bread |
| 6 | | The STAR Labs launch (Wells' speech) | adult | – |
| 7 | 3: The storm | Get back to the lab → explosion, lightning strike, coma, waking at STAR Labs | adult | **speedster kit + Flash suit** |
| 8 | 4: The fastest man alive | Run the 8 lightning gates | Flash | gold |
| 9 | | Hold 40 m/s → Cisco names you | Flash | diamonds |
| 10 | 5: Iron Heights | Run to the prison and talk to your dad | Flash | golden apple |
| 11 | 6: Cold front | Captain Cold on the river bridge (freeze beam: keep moving, hit him while it cools) | Flash | diamonds |
| 12 | 7: Storm warning | Weather Wizard: 5 laps round the twister, dodge the strike rings, again at half health | Flash | gold |
| 13 | 8: Fire and ice | Cold and Heat Wave together at the docks warehouse | Flash | diamonds |
| 14 | 9: The man in the lightning | Wells stands up: Reverse-Flash. Dodge the vibrating hand, punish the miss | Flash | – |
| 15 | 10: Zoom | On the tallest tower's roof (run up the wall); throws lightning below half health | Flash | golden apples, diamonds |
| 16 | Central City | Free roam, friends around the city | | |

Kid Barry: model scaled 0.68, walk 2.4 / run 3.6, no jumping higher than normal, no powers, no flying.
Adult Barry before the strike: normal human speeds, no powers, no flying. The kit is forced to `none` while
in Central City until stage 8, and your own choice comes back when you leave.
At the lightning strike the `speedster` kit and the Flash skin are set as your hero for real (saved).

## Villains

| Villain | Look | Moves |
|---|---|---|
| Captain Cold | parka, goggles, cold gun (Blender prop) | freeze beam (slows you hard, frosts the ground), ice wall |
| Heat Wave | flame-proof coat, heat gun | flame stream, fire ring |
| Weather Wizard | dark coat, storm swirling | twister (unwind it by running laps), aimed lightning with a warning circle, wind push |
| Reverse-Flash | yellow suit, red lightning (`SpeedForce`, `speed:reverseflash`) | blink-dashes, vibrating-hand strike (telegraphed), afterimage feints |
| Zoom | black suit, blue lightning (`speed:zoom`) | fastest dashes, claw combos, lightning throws, phase 2 at half health |

## Cinematography rules
- Every camera move is eased (Blender Bezier F-curves, or smoothstep in code). No snaps except deliberate cuts.
- Each scene opens on an establishing shot (crane, drone orbit or slow dolly), then two-shots and
  over-the-shoulder for dialogue, slow push-ins on emotional beats, a dolly zoom on the lightning strike.
- Every subtitle line (`cs.line`) is spoken by the person on set with that name: their mouth moves, and unless a
  baked Blender shot is playing, the shot director frames them (a scene's own `cs.cut`/`cs.move` takes over again).
- Pacing: a subtitle stays up at least 1.1 s + 1 s per 16 characters (counted from when it appears), so every line
  can be read; Enter, E, a click or a tap moves on to the next line sooner. Esc (or Space twice) skips the scene.
  A baked Blender shot always runs its own length.
- Letterbox bars on, HUD off, subtitles with the speaker's colour.
- Skippable (Esc, or Space twice), and each plays once per save (`flags.fl.seen[id]`).

## Shot list (models/flash_cine_blender.py)
Each track is local to an anchor (position + yaw) that the game places in the world. Samples: `[x, y, z, tx, ty, tz, fov]`.

| Track | Use | Move |
|---|---|---|
| `est_crane` | establishing shots | crane down from high and wide to eye level, slow settle |
| `orbit_hero` | villain and hero intros | low-angle half orbit, 30→24 mm look, rising |
| `push_in` | emotional beats | slow dolly in, slight drift, fov 50→38 |
| `ots_a` / `ots_b` | dialogue | over-the-shoulder, alternate sides, subtle handheld noise |
| `handheld_chase` | bullies | low running camera, F-curve noise |
| `drone_city` | "fifteen years later" | wide orbit over the skyline |
| `dolly_zoom` | lightning strike | camera pulls back while fov narrows (vertigo) |
| `shockwave` | accelerator explosion | extreme wide, slow push as the wave rolls out |
| `wake_up` | coma | rises from the bed, tilts up |
| `swirl` (actor tracks `blurY`, `blurR`) | the night of the storm | two speedster paths spiralling round the room's centre |

## Notes for other sessions
- Block ids 240–254 and 239 (`CC_PROP`) are this world's. The Spider-Man world uses 222–229, 231–238 and 192–197 (218–221 are the gate's states). Still free: 198, 199.
- `flash.js` adds its foes to `powerCtx` (`m.flFoe`), like the pirate foes. In main.js the instance is `cityFlash` (a global `flash` is the screen-flash element).
- Speedster foes dodge most hits unless stunned (after a missed strike) or you hit them at 22 m/s or more.
- Not done yet: the treadmill isn't interactive (the 40 m/s test is anywhere), Heat Wave's fire ring, Zoom's claw combo, day/night for the night scene.
