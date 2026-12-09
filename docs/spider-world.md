# The Spider-Man world: New York, swung through

Fan content in the spirit of Spider-Man's comics and films. The city layout, every texture, the skins of the cast
and all dialogue are original. The story follows the hero's well-known arc in our own words: no lines are copied, and
no game's city, missions or UI are recreated.

## How it fits together

| Part | File | What it does |
|---|---|---|
| Blocks | `js/blocks.js` (ids 222–229, 231–238, 192–197) | city blocks: brownstone, city brick, sash windows, cornices, curtain-wall glass and spandrels, limestone, tar roofs, water tanks, girders, fire escapes, lamp posts… |
| Textures | `js/spidertex.js`, merged into `PAINT` from `js/textures.js` | hand-painted 16×16 tiles in the game's style |
| Glazing | `js/world.js` block shader | window glass reflects the sky (see Look below) |
| Terrain | `js/spiderworld.js` | dim `spider`: the street grid, the park, the river and bridges, Queens, every landmark |
| Skins | `js/spiderskins.js` | 64×64 skins painted in code for the whole cast, worn by the game's own `PlayerModel` |
| Runtime | `js/spider.js` | chapters, HUD, the cast, villains, city activities, cutscenes, powers before and after the bite |

Main.js only imports `Spider`, builds it in one block, and calls `spider.update` once a frame. The villains are
reached by powers and punches because `spider.hookPowers(powerCtx)` wraps `mobRay`, `mobsNear`, `hitMobRaw`,
`statusMob` and `pullMob` (no edits to those shared lines).

## Getting there
- Portal gun destination `spider` (code `NYC`), "New York, web-slinger's city". You land in Neon Square, (2, 11).
- Debug: `__bh.spider.go()`, `__bh.spider.stage`, `__bh.spider.advance(n)`, `__bh.spider.play('<scene>')`.

## Map (game coordinates, street level y = 8)
The ground is low (y = 8) so towers can climb to y = 74: 30 to 66 blocks of building to swing from.

Street grid: lots are centred on multiples of 32. Local coordinate `u = v − 32·round(v/32)`:
`|u| ≤ 9` lot (19 wide), `10–11` sidewalk, `12–16` road (10 wide, centre line at |u| = 16, crosswalks at the corners).
Avenue canyons are 14 blocks wall to wall: room to swing, close enough that a web always finds a wall.

| Place | Where | Notes |
|---|---|---|
| Neon Square | lot (0,0) | the landing: plaza, billboards on every side, a clock column |
| Downtown towers | x −240…120 | glass, limestone and brick towers 30–66 tall (taller toward the middle), setbacks, water towers on the roofs, fire escapes on the brick ones |
| The Park | x −112…−48, z −80…48 | lawns, trees, a pond, paths, a bandstand |
| Daily Bugle | lot (1,−1), centre (32, −32) | limestone tower, lobby, the editor's office, a big globe sign on the roof |
| Oscorp Tower | lot (−1,2), centre (−32, 64) | the tallest tower (y 74), green glass, the genetics lab and spider exhibit at street level, a helipad on top (the Goblin fight) |
| Empire State Univ. lab | lot (2,2), centre (64, 64) | low lab with a fusion chamber under a glass dome (Doc Ock) |
| Construction site | lot (3,−2), centre (96, −64) | a half-built tower of girders and a tower crane (Vulture) |
| Old church | lot (−1,−3), centre (−32, −96) | stone church with a bell tower (Venom) |
| Wrestling warehouse | lot (3,1), centre (96, 32) | a ring under work lights, bleachers, the back office |
| The river | x 124…164, every z | two suspension bridges, z = −48 and z = 80, decks at street level (y 8) with towers to y 52 |
| Queens | x > 164 | low houses, lawns, trees, quiet streets |
| Parker house | lot (6,1), centre (192, 32) | two-storey house, Peter's room upstairs with his desk |
| Midtown High | lot (7,−1), centre (224, −32) | brick school, gym, the science room, a bus stop |
| The bay | outside x −272…304 or z −272…272 | open water |

## Chapters (`flags.sp.stage`)

| # | Chapter | Objective | Peter | Reward |
|---|---|---|---|---|
| 0 | Just Peter | Walk to Midtown High | no powers | – |
| 1 | Field trip | Get on the school bus (it takes the class to Oscorp) | no powers | – |
| 2 | The exhibit | Look at the spider exhibit in the Oscorp lab | no powers | – |
| 3 | Something's different | Climb up the wall of your house onto the roof | **spider kit unlocks** | iron |
| 4 | First swing | Swing over the river and land on top of the Bugle | powers | gold |
| 5 | Easy money | Win the match in the warehouse ring | powers | gold |
| 6 | The hardest lesson | Catch the thief at the docks | powers | – |
| 7 | A new hero | Stop 3 crimes in the city (the suit goes on) | Spider-Man | diamonds |
| 8 | Front page | Collect 5 photo spots on the rooftops for the Bugle | Spider-Man | gold |
| 9 | Green Goblin | Beat the Goblin on top of Oscorp Tower | | diamonds |
| 10 | Doctor Octopus | Stop Doc Ock at the university lab | | golden apples |
| 11 | The Vulture | Beat the Vulture at the construction site | | diamonds |
| 12 | Venom | Beat Venom at the old church | | diamonds, golden apples |
| 13 | Friendly neighbourhood | Free roam: crimes, backpacks | | |

Before the bite your kit is forced to `none` and you wear Peter's own clothes (a painted skin); your own hero comes
back when you leave the city. At the bite the spider kit becomes your hero for real (saved); the suit goes on in
chapter 7.

## City activities (any time after chapter 7, and the chapter 7 objective)
- **Crimes in progress**: a red marker on the minimap-style arrow, two to four thugs mugging someone or robbing a
  store. Beat them all; the person thanks you. A new one starts somewhere else a minute later.
- **Rescues** (not built yet): a window cleaner hanging from a rooftop rig, reach them before a timer runs out.
- **Backpacks**: 20 of Peter's old backpacks are stuck to rooftops with web. Each one gives a little loot.
- **Photo spots**: chapter 8, camera icons on five landmarks' roofs.

## Look: each asset and why

- **Curtain-wall glass** (`tower_glass`): one pane per block between a slim aluminium mullion and its shadow, no
  horizontal lines; every third block is **spandrel glass** (`glass_band`): an aluminium cap over a dark panel, so a
  tower reads in storeys. Both are glazed.
- **Lit windows** (`tower_lit`): an office behind the glass (light strip, warm wall, a partition, desks). Glazed and
  glowing: by day the shader shows mostly the sky reflection with a faint warm hint, at dusk the room takes over.
- **Oscorp glass**: a silver diagrid that runs on across blocks over emerald panes, so the tower is recognisable
  from far away.
- **City brick** (`ny_brick`): running bond, three-pixel bricks, each brick its own shade, light mortar.
- **Sash windows**: one pane per block with a white frame; four make an opening so the frames meet as a meeting rail.
  About 40% of the upper sashes have a cream blind half down (`sash_blind`) so a facade isn't a stamp.
- **Cornice**: brick and brownstone fronts are capped with a pressed-stone cornice (lip, dentils, frieze).
- **Brownstone**: long smooth ashlar blocks with soft joints, not bricks.
- **Deco limestone window**: a tall recessed pane between stone piers, bronze mullion and transom, glazed.
- **Fire escapes**: grate landings at every floor (the sides show a railing, not a cage) and a ladder that zig-zags.
- **Lamp posts**: a slim cast-iron shape block (`LAMP_POST`, a pole with a collar) under a lantern.
- **Billboards**: an LED matrix with flowing colour (tileable noise) inside a frame, so a wall of it reads as one screen.
- **Roads, sidewalks, roofs**: low-contrast noise only (no patches or puddles that repeat every block); one sidewalk
  flag per block.
- **Shader** (`world.js`): glazed texels mirror the sky with a fresnel falloff, go dark where they would reflect the
  street and the towers opposite, and catch a tight sun highlight; at night the reflection fades to near black.

## Villains

| Villain | Look | Moves |
|---|---|---|
| Thugs | hoodies, beanies | punches, one with a bat, one with a pistol |
| The wrestler ("Big Brick" Bruno) | mask, singlet | grapples, body slam |
| Green Goblin | green armour, purple hood and tunic, yellow eyes, rides a glider | swoops on the glider, throws pumpkin bombs (warning circle), razor bats |
| Doctor Octopus | green coat, round goggles, four metal arms | arm slams with a shadow first, grabs and throws, arms carry him up walls |
| The Vulture | green flight suit, feathered wings | dives at you from above, wing-blade sweeps, shrieks that knock you back |
| Venom | the black symbiote (the game's Venom skin) | tendril lashes, pounces, webs, phase 2: bigger and faster; hates loud noise (the church bell stuns him) |

## Cinematography
- Every move eases (the cutscene's smoothstep), no snaps except deliberate cuts.
- Every chapter scene opens on an establishing shot (crane down the towers, or a slow drift over the river), then
  two-shots and over-the-shoulder for dialogue, and slow push-ins on emotional beats.
- Letterbox, HUD hidden, speaker-coloured subtitles. Skippable (Esc, Space twice). Each plays once per save
  (`flags.sp.seen[id]`).

## Shot list

| Scene | Shots |
|---|---|
| `arrive` | crane down from above the river to the Queens street; push in on the Parker house; title card |
| `breakfast` | two-shot of May and Ben at the porch; over-the-shoulder Ben → Peter; push-in on Ben's advice |
| `bus` | wide of the bus stop, fade, slow drift along the river, Oscorp establishing tilt up the tower |
| `bite` | push-in on the glass case; macro shot of the spider dropping on its thread; Peter's hand; flash cut; Peter waking in his room |
| `powers` | close on Peter's hand sticking to the wall; tilt up the house |
| `swing` | wide over the river from the Queens shore to the skyline; title "FIRST SWING" |
| `ring` | wide of the warehouse ring under lights; announcer card; low angle on Bruno |
| `robbery` | over-the-shoulder in the back office; the thief runs past Peter; Peter's choice to step aside |
| `loss` | Queens street at dusk, slow push-in on May on the porch; a held silence; Ben's words remembered (paraphrased) |
| `suit` | Peter's desk, push-in on the sewn suit; cut to the suit on, perched on the roof of the house; title "SPIDER-MAN" |
| `bugle` | establishing tilt up the Bugle; the editor shouting across his desk |
| `goblin` | orbit up Oscorp Tower to the helipad; the glider rises into frame; card |
| `ock` | the lab dome, the fusion core flaring; the arms unfold; card |
| `vulture` | the crane against the sky; wings open; card |
| `venom` | the church in the rain-dark; the bell; the black shape on the roof; card |
| `ending` | a long pull-back from the hero on a water tower over the whole skyline at sunset |

## Notes for other sessions
- Block ids 222–229, 231–238 and 192–197 are this world's. 218–221 are the gate's four states and 230 is an item (Void Wyrm Scale). 239, 198–199 and 180–191 are still free.
- Glazing: any solid (non-glowing or glowing) block whose texels have alpha exactly 178 gets the glass reflection in `world.js`. Other worlds can use it by painting glass with that alpha.
- Foes are local `Mob` instances with a `PlayerModel` on them and `m.spFoe = true`.
- Web-swing physics belong to `js/powers.js` (the spider kit); this world only builds a city to swing in.
